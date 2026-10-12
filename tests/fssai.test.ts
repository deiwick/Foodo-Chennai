import { describe, it, expect } from 'vitest';
import { evaluateFSSAISafety, computeSafetyExpiry, findNearestCompostHub, calculateHaversineDistance } from '../src/services/fssai';
import { CHENNAI_LOCATIONS } from '../src/utils/mock_data';

describe('FSSAI 2-3 Hour Safety Rule Engine', () => {
  it('should compute safety expiry as exactly prep timestamp + 3 hours for cooked gravy food', () => {
    const prepTime = new Date('2026-10-12T12:00:00Z');
    const expiry = computeSafetyExpiry(prepTime, 'COOKED_GRAVY');

    const expectedExpiry = new Date('2026-10-12T15:00:00Z');
    expect(expiry.getTime()).toBe(expectedExpiry.getTime());
  });

  it('should approve food prepared 45 minutes ago with safe remaining window (>60 mins)', () => {
    const currentTime = new Date('2026-10-12T12:45:00Z');
    const prepTime = new Date('2026-10-12T12:00:00Z'); // 45m ago
    const donorLocation = CHENNAI_LOCATIONS.TNAGAR.coordinates;

    const result = evaluateFSSAISafety(prepTime, donorLocation, currentTime, 'COOKED_GRAVY');

    expect(result.isSafeForDonation).toBe(true);
    expect(result.minutesRemaining).toBe(135); // 3h (180m) - 45m = 135m
    expect(result.rejectionReason).toBeUndefined();
  });

  it('should automatically REJECT food when remaining window is less than 60 minutes and reroute to Chennai compost hub', () => {
    const currentTime = new Date('2026-10-12T14:15:00Z');
    const prepTime = new Date('2026-10-12T12:00:00Z'); // 2 hours 15 mins ago (45 mins remaining)
    const donorLocation = CHENNAI_LOCATIONS.TNAGAR.coordinates;

    const result = evaluateFSSAISafety(prepTime, donorLocation, currentTime, 'COOKED_GRAVY');

    expect(result.isSafeForDonation).toBe(false);
    expect(result.minutesRemaining).toBe(45);
    expect(result.rejectionReason).toContain('Only 45 minutes remaining before safety cutoff');
    expect(result.compostHubRecommendation).toBeDefined();
    expect(result.compostHubRecommendation?.name).toBeDefined();
  });

  it('should automatically REJECT food prepared over 3 hours ago', () => {
    const currentTime = new Date('2026-10-12T15:30:00Z');
    const prepTime = new Date('2026-10-12T12:00:00Z'); // 3 hours 30 mins ago
    const donorLocation = CHENNAI_LOCATIONS.KOYAMBEDU.coordinates;

    const result = evaluateFSSAISafety(prepTime, donorLocation, currentTime);

    expect(result.isSafeForDonation).toBe(false);
    expect(result.minutesRemaining).toBeLessThanOrEqual(0);
    expect(result.rejectionReason).toContain('exceeded safe consumption limits');
  });

  it('should find the closest GCC composting/bio-gas hub based on donor coordinates', () => {
    // Koyambedu location should route to Koyambedu Wholesale Market Bio-Methanation Plant
    const koyambeduDonor = CHENNAI_LOCATIONS.KOYAMBEDU.coordinates;
    const hub = findNearestCompostHub(koyambeduDonor);

    expect(hub.name).toContain('Koyambedu Wholesale Market Bio-Methanation Plant');
    expect(hub.distance_km).toBeLessThan(1.0);
  });

  it('should accurately calculate Haversine distance between Chennai landmarks', () => {
    const tNagar = CHENNAI_LOCATIONS.TNAGAR.coordinates;
    const saidapet = CHENNAI_LOCATIONS.SAIDAPET.coordinates;

    const distanceKm = calculateHaversineDistance(tNagar, saidapet);
    // T. Nagar to Saidapet is approx 2.5 - 3.0 km
    expect(distanceKm).toBeGreaterThan(1.8);
    expect(distanceKm).toBeLessThan(3.5);
  });
});
