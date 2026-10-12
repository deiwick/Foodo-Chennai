import { describe, it, expect, beforeEach } from 'vitest';
import { MatchingService } from '../src/services/matching';
import { db } from '../src/db/client';
import { CHENNAI_LOCATIONS } from '../src/utils/mock_data';

describe('Spatial Matching Engine (PostGIS 5km Radius)', () => {
  beforeEach(() => {
    db.memory.seedDefaults();
  });

  it('should find verified NGOs within 5km from T. Nagar', async () => {
    const tNagarCoord = CHENNAI_LOCATIONS.TNAGAR.coordinates;
    const matches = await MatchingService.findNearbyRecipients(tNagarCoord, 5000, 5);

    expect(matches.length).toBeGreaterThan(0);
    expect(matches.length).toBeLessThanOrEqual(5);

    // All matches must be within 5000 meters (5km)
    for (const match of matches) {
      expect(match.distance_meters).toBeLessThanOrEqual(5000);
      expect(match.distance_km).toBeLessThanOrEqual(5.0);
    }

    // Results must be sorted ascending by distance
    for (let i = 0; i < matches.length - 1; i++) {
      expect(matches[i].distance_meters).toBeLessThanOrEqual(matches[i + 1].distance_meters);
    }

    // T. Nagar NGO should be closest (~0-500m)
    expect(matches[0].organization_name).toContain('T. Nagar');
  });

  it('should exclude NGOs located beyond 5km', async () => {
    // Anna Nagar is ~8.5km away from Velachery
    const annaNagarCoord = CHENNAI_LOCATIONS.ANNANAGAR.coordinates;
    const matches = await MatchingService.findNearbyRecipients(annaNagarCoord, 5000, 5);

    // OMR Sholinganallur is ~20km away and should NOT be in the results
    const omrMatch = matches.find(m => m.organization_name?.includes('OMR Tech Corridor'));
    expect(omrMatch).toBeUndefined();
  });

  it('should only return verified NGOs or Volunteers', async () => {
    // Add an unverified NGO in T. Nagar
    await db.memory.saveUser({
      id: 'unverified-ngo-test',
      phone_number: '+919999999999',
      name: 'Unverified Fake Org',
      role: 'NGO',
      organization_name: 'Unverified Org',
      location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
      is_verified: false,
      created_at: new Date().toISOString()
    });

    const matches = await MatchingService.findNearbyRecipients(CHENNAI_LOCATIONS.TNAGAR.coordinates, 5000, 10);
    const unverifiedMatch = matches.find(m => m.id === 'unverified-ngo-test');
    expect(unverifiedMatch).toBeUndefined();
  });
});
