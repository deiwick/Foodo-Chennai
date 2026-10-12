import { Pool } from 'pg';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CONFIG } from '../config';
import { User, FoodDonation, RescueAssignment, AuditLog, NearbyRecipientMatch } from '../types';
import { MOCK_USERS, MOCK_DONATIONS } from '../utils/mock_data';
import { calculateHaversineDistance } from '../services/fssai';

let pgPool: Pool | null = null;
let supabaseClient: SupabaseClient | null = null;

// Initialize Postgres Pool if DATABASE_URL is provided
if (CONFIG.DATABASE_URL) {
  try {
    pgPool = new Pool({
      connectionString: CONFIG.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined
    });
  } catch (err) {
    console.warn('[DB] Failed to initialize PostgreSQL pool:', err);
  }
}

// Initialize Supabase Client if URL and Key are provided
if (CONFIG.SUPABASE_URL && CONFIG.SUPABASE_SERVICE_ROLE_KEY) {
  try {
    supabaseClient = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_SERVICE_ROLE_KEY);
  } catch (err) {
    console.warn('[DB] Failed to initialize Supabase client:', err);
  }
}

/**
 * In-Memory Database store for development, test environments, and standalone demo
 */
class MemoryDatabase {
  users: Map<string, User> = new Map();
  donations: Map<string, FoodDonation> = new Map();
  assignments: Map<string, RescueAssignment> = new Map();
  auditLogs: AuditLog[] = [];
  private lockTable: Set<string> = new Set(); // For atomic lock simulation

  constructor() {
    this.seedDefaults();
  }

  seedDefaults() {
    this.users.clear();
    this.donations.clear();
    this.assignments.clear();
    this.auditLogs = [];

    for (const u of MOCK_USERS) {
      this.users.set(u.id, { ...u });
    }
    for (const d of MOCK_DONATIONS) {
      this.donations.set(d.id, { ...d });
    }
  }

  async findUserByPhone(phone: string): Promise<User | null> {
    const cleanPhone = phone.replace(/\s+/g, '');
    for (const u of this.users.values()) {
      if (u.phone_number.replace(/\s+/g, '') === cleanPhone) {
        return u;
      }
    }
    return null;
  }

  async saveUser(user: User): Promise<User> {
    this.users.set(user.id, user);
    return user;
  }

  async saveDonation(donation: FoodDonation): Promise<FoodDonation> {
    this.donations.set(donation.id, donation);
    return donation;
  }

  async getDonationById(id: string): Promise<FoodDonation | null> {
    return this.donations.get(id) || null;
  }

  async updateDonationStatus(
    id: string, 
    status: FoodDonation['status'], 
    compostHubAssigned?: string
  ): Promise<FoodDonation | null> {
    const donation = this.donations.get(id);
    if (!donation) return null;
    donation.status = status;
    if (compostHubAssigned) {
      donation.compost_hub_assigned = compostHubAssigned;
    }
    return donation;
  }

  async findNearbyRecipients(
    lat: number,
    lng: number,
    radiusMeters: number = 5000,
    maxCount: number = 5
  ): Promise<NearbyRecipientMatch[]> {
    const results: NearbyRecipientMatch[] = [];

    for (const u of this.users.values()) {
      if ((u.role === 'NGO' || u.role === 'VOLUNTEER') && u.is_verified) {
        const distKm = calculateHaversineDistance({ latitude: lat, longitude: lng }, u.location);
        const distMeters = distKm * 1000;

        if (distMeters <= radiusMeters) {
          results.push({
            id: u.id,
            phone_number: u.phone_number,
            name: u.name,
            role: u.role,
            organization_name: u.organization_name,
            distance_meters: Math.round(distMeters),
            distance_km: parseFloat(distKm.toFixed(2))
          });
        }
      }
    }

    results.sort((a, b) => a.distance_meters - b.distance_meters);
    return results.slice(0, maxCount);
  }

  /**
   * Atomic claim simulation replicating PostgreSQL 'SELECT ... FOR UPDATE' row lock
   */
  async claimDonationAtomic(
    donationId: string,
    recipientId: string
  ): Promise<{
    success: boolean;
    error?: string;
    current_status?: string;
    donation?: FoodDonation;
    assignment?: RescueAssignment;
  }> {
    // Acquire exclusive in-memory lock on this donation row
    while (this.lockTable.has(donationId)) {
      await new Promise(resolve => setTimeout(resolve, 10)); // wait for lock release
    }

    this.lockTable.add(donationId);

    try {
      const donation = this.donations.get(donationId);
      if (!donation) {
        return { success: false, error: 'Donation not found' };
      }

      if (donation.status !== 'PENDING') {
        return {
          success: false,
          error: 'Already claimed or no longer available',
          current_status: donation.status
        };
      }

      // Check FSSAI Expiry
      if (new Date() >= new Date(donation.safety_expiry_timestamp)) {
        donation.status = 'EXPIRED';
        return { success: false, error: 'Donation has expired under FSSAI safety policy' };
      }

      // Mark donation accepted
      donation.status = 'ACCEPTED';

      // Create Assignment
      const assignment: RescueAssignment = {
        id: `asg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        donation_id: donationId,
        recipient_id: recipientId,
        assigned_at: new Date().toISOString()
      };
      this.assignments.set(assignment.id, assignment);

      // Audit Log
      this.auditLogs.push({
        id: `audit-${Date.now()}`,
        event_type: 'DONATION_CLAIMED',
        payload: { donation_id: donationId, recipient_id: recipientId, assignment_id: assignment.id },
        created_at: new Date().toISOString()
      });

      return {
        success: true,
        donation,
        assignment
      };
    } finally {
      this.lockTable.delete(donationId);
    }
  }

  async verifyOtpAndDeliver(
    donationId: string,
    enteredOtp: string
  ): Promise<{ success: boolean; error?: string; donation?: FoodDonation }> {
    const donation = this.donations.get(donationId);
    if (!donation) {
      return { success: false, error: 'Donation not found' };
    }

    if (donation.status !== 'ACCEPTED') {
      return {
        success: false,
        error: `Invalid status for delivery verification: ${donation.status}`
      };
    }

    if (donation.verification_otp.trim() !== enteredOtp.trim()) {
      return { success: false, error: 'Incorrect 4-digit OTP' };
    }

    donation.status = 'DELIVERED';

    // Find and update assignment
    for (const asg of this.assignments.values()) {
      if (asg.donation_id === donationId) {
        asg.delivered_at = new Date().toISOString();
      }
    }

    this.auditLogs.push({
      id: `audit-${Date.now()}`,
      event_type: 'DONATION_DELIVERED',
      payload: { donation_id: donationId, verified_at: new Date().toISOString() },
      created_at: new Date().toISOString()
    });

    return { success: true, donation };
  }
}

export const memoryDb = new MemoryDatabase();

export const db = {
  isPostgresConnected: () => !!pgPool,
  isSupabaseConnected: () => !!supabaseClient,
  getPgPool: () => pgPool,
  getSupabase: () => supabaseClient,
  memory: memoryDb
};
