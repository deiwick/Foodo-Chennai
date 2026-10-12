import { describe, it, expect, beforeEach } from 'vitest';
import { MatchingService } from '../src/services/matching';
import { db } from '../src/db/client';
import { FoodDonation } from '../src/types';
import { CHENNAI_LOCATIONS } from '../src/utils/mock_data';

describe('Atomic Row-Locking & Race Condition Prevention', () => {
  beforeEach(() => {
    db.memory.seedDefaults();
  });

  it('should handle simultaneous claims atomically and prevent double-booking', async () => {
    const testDonationId = 'don-race-test-001';
    const testDonation: FoodDonation = {
      id: testDonationId,
      donor_id: 'usr-donor-tnagar-11',
      food_type: 'VEG',
      meal_category: 'COOKED_GRAVY',
      quantity_servings: 60,
      prep_timestamp: new Date().toISOString(),
      safety_expiry_timestamp: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      status: 'PENDING',
      pickup_address: 'T. Nagar, Chennai',
      location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
      verification_otp: '7733',
      created_at: new Date().toISOString()
    };

    await db.memory.saveDonation(testDonation);

    // Simulate 5 different NGOs clicking [ACCEPT] or replying "1" at the exact same millisecond
    const claimers = [
      'usr-ngo-tnagar-01',
      'usr-ngo-saidapet-02',
      'usr-ngo-kodambakkam-03',
      'usr-vol-guindy-04',
      'usr-ngo-velachery-05'
    ];

    const results = await Promise.all(
      claimers.map(recipientId => MatchingService.claimDonationAtomic(testDonationId, recipientId))
    );

    const successfulClaims = results.filter(r => r.success);
    const failedClaims = results.filter(r => !r.success);

    // EXACTLY ONE recipient must succeed
    expect(successfulClaims.length).toBe(1);
    // ALL OTHER 4 recipients must fail gracefully with race condition prevention
    expect(failedClaims.length).toBe(4);

    for (const failed of failedClaims) {
      expect(failed.error).toContain('Already claimed');
    }

    // Verify donation in DB is now ACCEPTED
    const finalDonation = await db.memory.getDonationById(testDonationId);
    expect(finalDonation?.status).toBe('ACCEPTED');
  });

  it('should reject claim if donation has expired past safety window', async () => {
    const expiredDonationId = 'don-expired-test-002';
    const expiredDonation: FoodDonation = {
      id: expiredDonationId,
      donor_id: 'usr-donor-tnagar-11',
      food_type: 'VEG',
      meal_category: 'COOKED_GRAVY',
      quantity_servings: 40,
      prep_timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
      safety_expiry_timestamp: new Date(Date.now() - 10 * 60 * 1000).toISOString(), // expired 10m ago
      status: 'PENDING',
      pickup_address: 'T. Nagar, Chennai',
      location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
      verification_otp: '1234',
      created_at: new Date().toISOString()
    };

    await db.memory.saveDonation(expiredDonation);

    const claimResult = await MatchingService.claimDonationAtomic(expiredDonationId, 'usr-ngo-tnagar-01');
    expect(claimResult.success).toBe(false);
    expect(claimResult.error).toContain('expired under FSSAI safety policy');

    const updated = await db.memory.getDonationById(expiredDonationId);
    expect(updated?.status).toBe('EXPIRED');
  });

  it('should verify OTP and mark status as DELIVERED upon handoff', async () => {
    const donId = 'don-otp-test-003';
    const donation: FoodDonation = {
      id: donId,
      donor_id: 'usr-donor-tnagar-11',
      food_type: 'VEG',
      meal_category: 'COOKED_GRAVY',
      quantity_servings: 50,
      prep_timestamp: new Date().toISOString(),
      safety_expiry_timestamp: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      status: 'ACCEPTED',
      pickup_address: 'T. Nagar, Chennai',
      location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
      verification_otp: '9821',
      created_at: new Date().toISOString()
    };

    await db.memory.saveDonation(donation);

    // Wrong OTP
    const wrongRes = await MatchingService.verifyDeliveryOtp(donId, '0000');
    expect(wrongRes.success).toBe(false);
    expect(wrongRes.error).toContain('Incorrect 4-digit OTP');

    // Correct OTP
    const correctRes = await MatchingService.verifyDeliveryOtp(donId, '9821');
    expect(correctRes.success).toBe(true);

    const updated = await db.memory.getDonationById(donId);
    expect(updated?.status).toBe('DELIVERED');
  });
});
