import { FoodDonation } from '../types';

export interface ImpactMetrics {
  totalDonations: number;
  totalServings: number;
  foodSavedKg: number;
  co2OffsetKg: number;
  waterSavedLiters: number;
  activeRescues: number;
  completedRescues: number;
  compostReroutedCount: number;
}

// Global environmental coefficients (UN FAO & WRI standards):
// - Average cooked meal serving = 0.4 kg
// - 1 kg food waste diverted from landfill prevents ~2.5 kg CO2e emissions (methane avoidance)
// - 1 kg food represents ~1,000 liters of embedded agricultural freshwater usage
const KG_PER_SERVING = 0.4;
const CO2_KG_PER_FOOD_KG = 2.5;
const WATER_LITERS_PER_FOOD_KG = 1000;

export class ImpactService {
  /**
   * Calculates real-time environmental impact metrics from donation records
   */
  static calculateMetrics(donations: FoodDonation[]): ImpactMetrics {
    let totalServings = 0;
    let completedRescues = 0;
    let activeRescues = 0;
    let compostReroutedCount = 0;

    for (const d of donations) {
      if (d.status === 'DELIVERED') {
        completedRescues++;
        totalServings += d.quantity_servings;
      } else if (d.status === 'PENDING' || d.status === 'ACCEPTED') {
        activeRescues++;
      } else if (d.status === 'COMPOST_REROUTED') {
        compostReroutedCount++;
      }
    }

    const foodSavedKg = parseFloat((totalServings * KG_PER_SERVING).toFixed(1));
    const co2OffsetKg = parseFloat((foodSavedKg * CO2_KG_PER_FOOD_KG).toFixed(1));
    const waterSavedLiters = Math.round(foodSavedKg * WATER_LITERS_PER_FOOD_KG);

    return {
      totalDonations: donations.length,
      totalServings,
      foodSavedKg,
      co2OffsetKg,
      waterSavedLiters,
      activeRescues,
      completedRescues,
      compostReroutedCount
    };
  }
}
