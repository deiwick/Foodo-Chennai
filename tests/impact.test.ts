import { describe, it, expect } from 'vitest';
import { ImpactService } from '../src/services/impact';
import { FoodDonation } from '../src/types';
import { CHENNAI_LOCATIONS } from '../src/utils/mock_data';

describe('Environmental Impact & Carbon Savings Engine', () => {
  it('should accurately calculate food rescued, CO2 offset, and water savings', () => {
    const mockDonations: FoodDonation[] = [
      {
        id: 'don-1',
        donor_id: 'donor-1',
        food_type: 'VEG',
        meal_category: 'COOKED_GRAVY',
        quantity_servings: 100, // 100 * 0.4kg = 40kg food
        prep_timestamp: new Date().toISOString(),
        safety_expiry_timestamp: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        status: 'DELIVERED',
        pickup_address: 'T. Nagar',
        location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
        verification_otp: '1234',
        created_at: new Date().toISOString()
      },
      {
        id: 'don-2',
        donor_id: 'donor-2',
        food_type: 'NON_VEG',
        meal_category: 'COOKED_DRY',
        quantity_servings: 50, // 50 * 0.4kg = 20kg food
        prep_timestamp: new Date().toISOString(),
        safety_expiry_timestamp: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        status: 'DELIVERED',
        pickup_address: 'Saidapet',
        location: CHENNAI_LOCATIONS.SAIDAPET.coordinates,
        verification_otp: '5678',
        created_at: new Date().toISOString()
      },
      {
        id: 'don-3',
        donor_id: 'donor-3',
        food_type: 'VEG',
        meal_category: 'COOKED_GRAVY',
        quantity_servings: 60,
        prep_timestamp: new Date().toISOString(),
        safety_expiry_timestamp: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        status: 'PENDING',
        pickup_address: 'Guindy',
        location: CHENNAI_LOCATIONS.GUINDY.coordinates,
        verification_otp: '9999',
        created_at: new Date().toISOString()
      }
    ];

    const metrics = ImpactService.calculateMetrics(mockDonations);

    // Total delivered servings: 100 + 50 = 150 servings
    expect(metrics.totalServings).toBe(150);
    // Food saved: 150 * 0.4kg = 60 kg
    expect(metrics.foodSavedKg).toBe(60);
    // CO2 offset: 60kg * 2.5 = 150 kg CO2e
    expect(metrics.co2OffsetKg).toBe(150);
    // Water saved: 60kg * 1000 = 60,000 liters
    expect(metrics.waterSavedLiters).toBe(60000);
    expect(metrics.completedRescues).toBe(2);
    expect(metrics.activeRescues).toBe(1);
  });
});
