export type UserRole = 'DONOR' | 'NGO' | 'VOLUNTEER' | 'ADMIN';

export type FoodType = 'VEG' | 'NON_VEG' | 'MIXED';

export type MealCategory = 'COOKED_GRAVY' | 'COOKED_DRY' | 'PACKAGED' | 'RAW_PRODUCE';

export type DonationStatus = 
  | 'PENDING' 
  | 'ACCEPTED' 
  | 'PICKED_UP' 
  | 'DELIVERED' 
  | 'EXPIRED' 
  | 'COMPOST_REROUTED';

export interface GeoLocation {
  latitude: number;
  longitude: number;
}

export interface User {
  id: string;
  phone_number: string;
  name: string;
  role: UserRole;
  organization_name?: string;
  fssai_license_no?: string;
  address?: string;
  location: GeoLocation;
  is_verified: boolean;
  created_at: string;
}

export interface FoodDonation {
  id: string;
  donor_id: string;
  food_type: FoodType;
  meal_category: MealCategory;
  quantity_servings: number;
  prep_timestamp: string;
  safety_expiry_timestamp: string;
  status: DonationStatus;
  pickup_address: string;
  location: GeoLocation;
  verification_otp: string;
  compost_hub_assigned?: string;
  dietary_tags?: string[];
  allergen_warnings?: string[];
  created_at: string;
}

export interface RescueAssignment {
  id: string;
  donation_id: string;
  recipient_id: string;
  assigned_at: string;
  picked_up_at?: string;
  delivered_at?: string;
  proof_of_delivery_url?: string;
}

export interface AuditLog {
  id: string;
  event_type: string;
  payload: Record<string, any>;
  created_at: string;
}

export interface NearbyRecipientMatch {
  id: string;
  phone_number: string;
  name: string;
  role: UserRole;
  organization_name?: string;
  distance_meters: number;
  distance_km: number;
}

export interface FSSAICheckResult {
  isSafeForDonation: boolean;
  prepTimestamp: Date;
  safetyExpiryTimestamp: Date;
  minutesRemaining: number;
  rejectionReason?: string;
  compostHubRecommendation?: CompostHub;
}

export interface CompostHub {
  name: string;
  area: string;
  type: 'BIO_METHANATION' | 'DECENTRALIZED_COMPOST' | 'SOLID_WASTE_RESOURCE';
  coordinates: GeoLocation;
  contactNumber: string;
  distance_km?: number;
}

export interface WhatsAppMessagePayload {
  to: string;
  type: 'text' | 'interactive' | 'template';
  text?: { body: string };
  interactive?: any;
  template?: any;
}
