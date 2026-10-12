import { Router, Request, Response } from 'express';
import { db } from '../db/client';
import { evaluateFSSAISafety, findNearestCompostHub } from '../services/fssai';
import { MatchingService } from '../services/matching';
import { CHENNAI_COMPOST_HUBS, CONFIG } from '../config';
import { CHENNAI_LOCATIONS } from '../utils/mock_data';
import { ImpactService } from '../services/impact';
import { RoutingService } from '../services/routing';

export const apiRouter = Router();

// 1. List or search donations
apiRouter.get('/donations', async (req: Request, res: Response) => {
  const donations = Array.from(db.memory.donations.values());
  res.json({ success: true, count: donations.length, data: donations });
});

// 2. Get single donation
apiRouter.get('/donations/:id', async (req: Request, res: Response) => {
  const donation = await db.memory.getDonationById(req.params.id as string);
  if (!donation) {
    res.status(404).json({ success: false, error: 'Donation not found' });
    return;
  }
  res.json({ success: true, data: donation });
});

// 3. Create food donation with FSSAI check
apiRouter.post('/donations', async (req: Request, res: Response) => {
  try {
    const { donor_id, food_type, meal_category, quantity_servings, prep_timestamp, pickup_address, location } = req.body;

    const prepDate = new Date(prep_timestamp || Date.now());
    const coords = location || CHENNAI_LOCATIONS.TNAGAR.coordinates;

    const fssaiCheck = evaluateFSSAISafety(prepDate, coords, new Date(), meal_category);

    if (!fssaiCheck.isSafeForDonation) {
      res.status(400).json({
        success: false,
        error: 'FSSAI Safety Rejection',
        details: fssaiCheck
      });
      return;
    }

    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    const newDonation = {
      id: `don-${Date.now()}`,
      donor_id: donor_id || '+919840200011',
      food_type: food_type || 'VEG',
      meal_category: meal_category || 'COOKED_GRAVY',
      quantity_servings: quantity_servings || 50,
      prep_timestamp: prepDate.toISOString(),
      safety_expiry_timestamp: fssaiCheck.safetyExpiryTimestamp.toISOString(),
      status: 'PENDING' as const,
      pickup_address: pickup_address || 'T. Nagar, Chennai',
      location: coords,
      verification_otp: otp,
      created_at: new Date().toISOString()
    };

    await db.memory.saveDonation(newDonation);

    // Nearby match
    const recipients = await MatchingService.findNearbyRecipients(coords, CONFIG.MATCHING_RADIUS_METERS, 5);

    res.status(201).json({
      success: true,
      donation: newDonation,
      matchedRecipients: recipients,
      fssai: fssaiCheck
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Atomic Claim Endpoint
apiRouter.post('/donations/:id/claim', async (req: Request, res: Response) => {
  const { recipient_id } = req.body;
  if (!recipient_id) {
    res.status(400).json({ success: false, error: 'recipient_id is required' });
    return;
  }

  const result = await MatchingService.claimDonationAtomic(req.params.id as string, recipient_id);
  if (!result.success) {
    res.status(409).json(result);
    return;
  }

  res.json(result);
});

// 5. OTP Delivery Verification
apiRouter.post('/donations/:id/verify-otp', async (req: Request, res: Response) => {
  const { otp } = req.body;
  if (!otp) {
    res.status(400).json({ success: false, error: 'otp is required' });
    return;
  }

  const result = await MatchingService.verifyDeliveryOtp(req.params.id as string, otp);
  if (!result.success) {
    res.status(400).json(result);
    return;
  }

  res.json(result);
});

// 6. Test FSSAI safety computation
apiRouter.post('/fssai/validate', (req: Request, res: Response) => {
  const { prep_timestamp, location, meal_category } = req.body;
  const coords = location || CHENNAI_LOCATIONS.TNAGAR.coordinates;
  const result = evaluateFSSAISafety(prep_timestamp, coords, new Date(), meal_category);
  res.json(result);
});

// 7. Find Nearby Recipients within 5km radius
apiRouter.post('/matching/find-recipients', async (req: Request, res: Response) => {
  const { latitude, longitude, radius_meters } = req.body;
  const recipients = await MatchingService.findNearbyRecipients(
    { latitude, longitude },
    radius_meters || CONFIG.MATCHING_RADIUS_METERS
  );
  res.json({ success: true, count: recipients.length, recipients });
});

// 8. List Chennai Compost & Biogas Hubs
apiRouter.get('/compost-hubs', (req: Request, res: Response) => {
  res.json({ success: true, hubs: CHENNAI_COMPOST_HUBS });
});

// 9. List Users / NGOs
apiRouter.get('/users', (req: Request, res: Response) => {
  res.json({ success: true, users: Array.from(db.memory.users.values()) });
});

// 10. Automated FSSAI Safety Timeout Sweeper (Cron / GitHub Action)
apiRouter.post('/cron/safety-timeout', async (req: Request, res: Response) => {
  const now = new Date();
  let expiredCount = 0;

  for (const [id, donation] of db.memory.donations.entries()) {
    if (donation.status === 'PENDING' && now >= new Date(donation.safety_expiry_timestamp)) {
      const nearestHub = findNearestCompostHub(donation.location);
      await db.memory.updateDonationStatus(id, 'COMPOST_REROUTED', nearestHub.name);
      expiredCount++;
    }
  }

  // Also sweep in PostgreSQL if connected
  const pgPool = db.getPgPool();
  if (pgPool) {
    try {
      const resPg = await pgPool.query(
        `UPDATE food_donations 
         SET status = 'COMPOST_REROUTED' 
         WHERE status = 'PENDING' AND NOW() >= safety_expiry_timestamp;`
      );
      expiredCount += resPg.rowCount || 0;
    } catch (err) {
      console.warn('[Cron] PG sweep error:', err);
    }
  }

  res.json({
    success: true,
    message: `FSSAI safety sweep completed at ${now.toISOString()}`,
    expiredReroutedCount: expiredCount
  });
});

// 11. Environmental Impact & Carbon Metrics
apiRouter.get('/analytics/impact', (req: Request, res: Response) => {
  const donations = Array.from(db.memory.donations.values());
  const metrics = ImpactService.calculateMetrics(donations);
  res.json({ success: true, metrics });
});

// 12. Routing & Navigation ETA Endpoint
apiRouter.post('/routing/estimate', (req: Request, res: Response) => {
  const { origin, destination } = req.body;
  if (!origin || !destination) {
    res.status(400).json({ success: false, error: 'Origin and destination coordinates are required' });
    return;
  }
  const estimate = RoutingService.getRouteEstimate(origin, destination);
  res.json({ success: true, estimate });
});

// 13. Service Readiness Probe (for Kubernetes / Render / Cloud)
apiRouter.get('/ready', (req: Request, res: Response) => {
  res.json({
    status: 'READY',
    db_connected: db.isPostgresConnected(),
    supabase_connected: db.isSupabaseConnected(),
    active_donations: db.memory.donations.size,
    verified_users: db.memory.users.size
  });
});


