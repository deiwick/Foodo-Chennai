import dotenv from 'dotenv';
import { CompostHub } from '../types';

dotenv.config();

export const CONFIG = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  
  // Database Configuration
  DATABASE_URL: process.env.DATABASE_URL || '',
  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',

  // WhatsApp Meta Cloud API
  WHATSAPP_TOKEN: process.env.WHATSAPP_TOKEN || 'MOCK_TOKEN',
  WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || 'MOCK_PHONE_ID',
  WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN || 'feedchennai_verify_token_2026',

  // Redis / Upstash
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL || '',
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN || '',

  // FSSAI Safety Config
  FSSAI_MAX_LIFESPAN_HOURS: 3, // Prepared food must be distributed within 3 hours
  FSSAI_MIN_EXPIRY_THRESHOLD_MINUTES: 60, // If less than 60 minutes remaining, reject and reroute to compost
  MATCHING_RADIUS_METERS: 5000, // 5km search radius for PostGIS
  MATCHING_MAX_RECIPIENTS: 5, // Top 5 recipients
};

// Official & Prominent Greater Chennai Corporation (GCC) Biogas & Waste-to-Energy Resource Hubs
export const CHENNAI_COMPOST_HUBS: CompostHub[] = [
  {
    name: 'Madhavaram Bio-CNG & Resource Recovery Facility',
    area: 'Madhavaram, North Chennai',
    type: 'BIO_METHANATION',
    coordinates: { latitude: 13.1488, longitude: 80.2306 },
    contactNumber: '+91 44 2555 4120'
  },
  {
    name: 'Koyambedu Wholesale Market Bio-Methanation Plant',
    area: 'Koyambedu, West Chennai',
    type: 'BIO_METHANATION',
    coordinates: { latitude: 13.0732, longitude: 80.1937 },
    contactNumber: '+91 44 2479 1234'
  },
  {
    name: 'Kodungaiyur Solid Waste Processing & Compost Facility',
    area: 'Kodungaiyur, North-East Chennai',
    type: 'SOLID_WASTE_RESOURCE',
    coordinates: { latitude: 13.1360, longitude: 80.2670 },
    contactNumber: '+91 44 2598 7654'
  },
  {
    name: 'Perungudi Decentralized Composting & Bio-Energy Plant',
    area: 'Perungudi / OMR, South Chennai',
    type: 'DECENTRALIZED_COMPOST',
    coordinates: { latitude: 12.9654, longitude: 80.2462 },
    contactNumber: '+91 44 2496 3322'
  }
];
