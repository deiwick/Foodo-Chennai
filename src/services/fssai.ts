import { CONFIG, CHENNAI_COMPOST_HUBS } from '../config';
import { FSSAICheckResult, CompostHub, GeoLocation, MealCategory } from '../types';

/**
 * Calculates Great-Circle distance in kilometers between two geo-coordinates using Haversine formula
 */
export function calculateHaversineDistance(
  coord1: GeoLocation,
  coord2: GeoLocation
): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = ((coord2.latitude - coord1.latitude) * Math.PI) / 180;
  const dLon = ((coord2.longitude - coord1.longitude) * Math.PI) / 180;
  const lat1 = (coord1.latitude * Math.PI) / 180;
  const lat2 = (coord2.latitude * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Identifies the nearest Greater Chennai Corporation composting/bio-methanation hub
 */
export function findNearestCompostHub(donorLocation: GeoLocation): CompostHub {
  let nearestHub: CompostHub = CHENNAI_COMPOST_HUBS[0];
  let minDistance = Infinity;

  for (const hub of CHENNAI_COMPOST_HUBS) {
    const dist = calculateHaversineDistance(donorLocation, hub.coordinates);
    if (dist < minDistance) {
      minDistance = dist;
      nearestHub = {
        ...hub,
        distance_km: parseFloat(dist.toFixed(2))
      };
    }
  }

  return nearestHub;
}

/**
 * Computes safety expiry timestamp based on prep time and category
 * Defaults to 3 hours under FSSAI cooked food distribution norms
 */
export function computeSafetyExpiry(
  prepTimestamp: Date | string,
  category: MealCategory = 'COOKED_GRAVY'
): Date {
  const prepDate = new Date(prepTimestamp);
  
  // Standard FSSAI cooked food safety window is 3 hours
  let lifespanHours = CONFIG.FSSAI_MAX_LIFESPAN_HOURS; // 3 hours

  // Raw produce or packaged goods have longer shelf lives, but for surplus rescue cooked foods are prioritized
  if (category === 'PACKAGED') {
    lifespanHours = 24; // 24 hours window for immediate dispatch packaged items
  } else if (category === 'RAW_PRODUCE') {
    lifespanHours = 12; // 12 hours for raw surplus veggies/fruits
  }

  const expiryMs = prepDate.getTime() + lifespanHours * 60 * 60 * 1000;
  return new Date(expiryMs);
}

/**
 * Core FSSAI Compliance Validator:
 * - Checks if Safety Expiry - currentTime >= 60 minutes
 * - If less than 60 minutes, automatically REJECTS and recommends Chennai compost/biogas hubs
 */
export function evaluateFSSAISafety(
  prepTimestamp: Date | string,
  donorLocation: GeoLocation,
  currentTime: Date = new Date(),
  category: MealCategory = 'COOKED_GRAVY'
): FSSAICheckResult {
  const prepDate = new Date(prepTimestamp);
  const expiryDate = computeSafetyExpiry(prepDate, category);
  
  const diffMs = expiryDate.getTime() - currentTime.getTime();
  const minutesRemaining = Math.floor(diffMs / (60 * 1000));

  // Condition 1: Prep time is in the future
  if (prepDate.getTime() > currentTime.getTime() + 5 * 60 * 1000) { // allow 5m clock drift
    return {
      isSafeForDonation: false,
      prepTimestamp: prepDate,
      safetyExpiryTimestamp: expiryDate,
      minutesRemaining,
      rejectionReason: 'Prep timestamp cannot be in the future. Please specify when the food was prepared.'
    };
  }

  // Condition 2: Food is already expired or less than 60 minutes remaining for transit & consumption
  if (minutesRemaining < CONFIG.FSSAI_MIN_EXPIRY_THRESHOLD_MINUTES) {
    const nearestHub = findNearestCompostHub(donorLocation);
    const reason = minutesRemaining <= 0
      ? `Food was prepared more than 3 hours ago and has exceeded safe consumption limits.`
      : `Only ${minutesRemaining} minutes remaining before safety cutoff. FSSAI requires minimum 60 minutes transit & consumption buffer.`;

    return {
      isSafeForDonation: false,
      prepTimestamp: prepDate,
      safetyExpiryTimestamp: expiryDate,
      minutesRemaining,
      rejectionReason: reason,
      compostHubRecommendation: nearestHub
    };
  }

  // Valid and safe for immediate broadcast
  return {
    isSafeForDonation: true,
    prepTimestamp: prepDate,
    safetyExpiryTimestamp: expiryDate,
    minutesRemaining
  };
}

/**
 * Formats a user-friendly WhatsApp response for FSSAI rejection & composting guidance
 */
export function formatCompostRerouteMessage(fssaiResult: FSSAICheckResult): string {
  const hub = fssaiResult.compostHubRecommendation;
  return `⚠️ *FSSAI Food Safety Notice*\n\n` +
    `Your food listing cannot be broadcasted for human consumption:\n` +
    `_${fssaiResult.rejectionReason}_\n\n` +
    `♻️ *Zero-Waste Composting & Bio-Gas Reroute*\n` +
    `To prevent food from heading to open dumps, please divert this surplus to our nearest GCC Bio-Resource Facility:\n\n` +
    `📍 *${hub?.name}*\n` +
    `📌 Area: ${hub?.area}\n` +
    `📏 Distance: ~${hub?.distance_km} km away\n` +
    `📞 Contact: ${hub?.contactNumber}\n\n` +
    `Thank you for keeping Chennai clean, green, and sustainable!`;
}
