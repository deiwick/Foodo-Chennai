import { db } from '../db/client';
import { CONFIG } from '../config';
import { GeoLocation, NearbyRecipientMatch, FoodDonation, RescueAssignment } from '../types';

export class MatchingService {
  /**
   * Finds nearby active NGOs/Volunteers within radius (default 5000m / 5km)
   * Uses PostGIS ST_DWithin query if connected to PostgreSQL/Supabase, or Haversine fallback.
   */
  static async findNearbyRecipients(
    location: GeoLocation,
    radiusMeters: number = CONFIG.MATCHING_RADIUS_METERS,
    maxRecipients: number = CONFIG.MATCHING_MAX_RECIPIENTS
  ): Promise<NearbyRecipientMatch[]> {
    const pgPool = db.getPgPool();

    if (pgPool) {
      try {
        const query = `
          SELECT 
            u.id,
            u.phone_number,
            u.name,
            u.role,
            u.organization_name,
            ROUND(ST_Distance(u.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)) AS distance_meters,
            ROUND((ST_Distance(u.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0)::numeric, 2) AS distance_km
          FROM users u
          WHERE 
            u.role IN ('NGO', 'VOLUNTEER')
            AND u.is_verified = TRUE
            AND ST_DWithin(
              u.location,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
              $3
            )
          ORDER BY distance_meters ASC
          LIMIT $4;
        `;
        const res = await pgPool.query(query, [location.longitude, location.latitude, radiusMeters, maxRecipients]);
        return res.rows.map(r => ({
          id: r.id,
          phone_number: r.phone_number,
          name: r.name,
          role: r.role,
          organization_name: r.organization_name,
          distance_meters: Number(r.distance_meters),
          distance_km: Number(r.distance_km)
        }));
      } catch (err) {
        console.warn('[MatchingService] PostgreSQL query failed, using memory fallback:', err);
      }
    }

    // Supabase RPC fallback
    const supabase = db.getSupabase();
    if (supabase) {
      try {
        const { data, error } = await supabase.rpc('find_nearby_recipients', {
          donation_lng: location.longitude,
          donation_lat: location.latitude,
          radius_meters: radiusMeters,
          max_recipients: maxRecipients
        });
        if (!error && data) {
          return data.map((r: any) => ({
            ...r,
            distance_km: parseFloat((r.distance_meters / 1000).toFixed(2))
          }));
        }
      } catch (err) {
        console.warn('[MatchingService] Supabase RPC failed:', err);
      }
    }

    // Default fast in-memory PostGIS/Haversine implementation
    return await db.memory.findNearbyRecipients(location.latitude, location.longitude, radiusMeters, maxRecipients);
  }

  /**
   * Atomic Claim with SELECT FOR UPDATE Row-Level Lock
   * Ensures zero race conditions or double-booking when multiple NGOs reply simultaneously.
   */
  static async claimDonationAtomic(
    donationId: string,
    recipientId: string
  ): Promise<{
    success: boolean;
    error?: string;
    current_status?: string;
    donation?: FoodDonation;
    assignment?: RescueAssignment;
  }> {
    const pgPool = db.getPgPool();

    if (pgPool) {
      const client = await pgPool.connect();
      try {
        await client.query('BEGIN');

        // Row-Level Lock with FOR UPDATE
        const donationRes = await client.query(
          `SELECT * FROM food_donations WHERE id = $1 FOR UPDATE;`,
          [donationId]
        );

        if (donationRes.rowCount === 0) {
          await client.query('ROLLBACK');
          return { success: false, error: 'Donation not found' };
        }

        const donation = donationRes.rows[0];

        if (donation.status !== 'PENDING') {
          await client.query('ROLLBACK');
          return {
            success: false,
            error: 'Already claimed or no longer available',
            current_status: donation.status
          };
        }

        // FSSAI Expiry check
        if (new Date() >= new Date(donation.safety_expiry_timestamp)) {
          await client.query(
            `UPDATE food_donations SET status = 'EXPIRED' WHERE id = $1;`,
            [donationId]
          );
          await client.query('COMMIT');
          return { success: false, error: 'Donation has expired under FSSAI safety policy' };
        }

        // Update status to ACCEPTED
        await client.query(
          `UPDATE food_donations SET status = 'ACCEPTED' WHERE id = $1;`,
          [donationId]
        );

        // Insert assignment
        const asgRes = await client.query(
          `INSERT INTO rescue_assignments (donation_id, recipient_id, assigned_at)
           VALUES ($1, $2, NOW())
           RETURNING *;`,
          [donationId, recipientId]
        );

        // Audit Log
        await client.query(
          `INSERT INTO audit_logs (event_type, payload)
           VALUES ('DONATION_CLAIMED', $1);`,
          [JSON.stringify({ donation_id: donationId, recipient_id: recipientId, assignment_id: asgRes.rows[0].id })]
        );

        await client.query('COMMIT');

        return {
          success: true,
          donation: donationRes.rows[0],
          assignment: asgRes.rows[0]
        };
      } catch (err: any) {
        await client.query('ROLLBACK');
        console.error('[MatchingService] Error in claim transaction:', err);
        return { success: false, error: err.message || 'Transaction error' };
      } finally {
        client.release();
      }
    }

    // Memory DB atomic lock
    return await db.memory.claimDonationAtomic(donationId, recipientId);
  }

  /**
   * Verifies OTP and transitions status to DELIVERED
   */
  static async verifyDeliveryOtp(
    donationId: string,
    otp: string
  ): Promise<{ success: boolean; error?: string; donation?: FoodDonation }> {
    const pgPool = db.getPgPool();

    if (pgPool) {
      try {
        const donationRes = await pgPool.query(
          `SELECT * FROM food_donations WHERE id = $1;`,
          [donationId]
        );

        if (donationRes.rowCount === 0) {
          return { success: false, error: 'Donation not found' };
        }

        const donation = donationRes.rows[0];

        if (donation.status !== 'ACCEPTED') {
          return {
            success: false,
            error: `Invalid status for delivery verification: ${donation.status}`
          };
        }

        if (donation.verification_otp.trim() !== otp.trim()) {
          return { success: false, error: 'Incorrect 4-digit OTP' };
        }

        await pgPool.query(
          `UPDATE food_donations SET status = 'DELIVERED' WHERE id = $1;`,
          [donationId]
        );

        await pgPool.query(
          `UPDATE rescue_assignments SET delivered_at = NOW() WHERE donation_id = $1;`,
          [donationId]
        );

        return { success: true, donation };
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }

    return await db.memory.verifyOtpAndDeliver(donationId, otp);
  }
}
