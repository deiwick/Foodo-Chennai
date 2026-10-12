import { User, FoodDonation, GeoLocation } from '../types';

export interface ChennaiLocationSeed {
  name: string;
  pincode: string;
  coordinates: GeoLocation;
  landmark: string;
}

export const CHENNAI_LOCATIONS: Record<string, ChennaiLocationSeed> = {
  TNAGAR: {
    name: 'T. Nagar (Thyagaraya Nagar)',
    pincode: '600017',
    coordinates: { latitude: 13.0418, longitude: 80.2341 },
    landmark: 'Near Panagal Park / Pondy Bazaar'
  },
  GUINDY: {
    name: 'Guindy Industrial Estate',
    pincode: '600032',
    coordinates: { latitude: 13.0067, longitude: 80.2026 },
    landmark: 'Near Guindy Race Course / Metro Station'
  },
  VELACHERY: {
    name: 'Velachery',
    pincode: '600042',
    coordinates: { latitude: 12.9815, longitude: 80.2180 },
    landmark: 'Near Phoenix MarketCity / 100ft Bypass Rd'
  },
  ADYAR: {
    name: 'Adyar',
    pincode: '600020',
    coordinates: { latitude: 13.0064, longitude: 80.2575 },
    landmark: 'Near Adyar Depot / LB Road'
  },
  KOYAMBEDU: {
    name: 'Koyambedu',
    pincode: '600107',
    coordinates: { latitude: 13.0732, longitude: 80.1937 },
    landmark: 'Near Koyambedu Wholesale Market & CMBT'
  },
  ANNANAGAR: {
    name: 'Anna Nagar',
    pincode: '600040',
    coordinates: { latitude: 13.0850, longitude: 80.2101 },
    landmark: 'Near Anna Nagar Roundtana / 2nd Avenue'
  },
  KODAMBAKKAM: {
    name: 'Kodambakkam',
    pincode: '600024',
    coordinates: { latitude: 13.0519, longitude: 80.2227 },
    landmark: 'Near Liberty Theatre / Station Road'
  },
  OMR_SHOLINGANALLUR: {
    name: 'OMR Sholinganallur',
    pincode: '600119',
    coordinates: { latitude: 12.9010, longitude: 80.2279 },
    landmark: 'Near Sholinganallur IT Junction'
  },
  SAIDAPET: {
    name: 'Saidapet',
    pincode: '600015',
    coordinates: { latitude: 13.0213, longitude: 80.2231 },
    landmark: 'Near Saidapet Court / Maraimalai Adigal Bridge'
  },
  ECR_NEELANKARAI: {
    name: 'ECR Neelankarai',
    pincode: '600115',
    coordinates: { latitude: 12.9492, longitude: 80.2547 },
    landmark: 'Near East Coast Road / Kapaleeswarar Nagar'
  }
};

export const MOCK_USERS: User[] = [
  // 1. NGO in T. Nagar
  {
    id: 'usr-ngo-tnagar-01',
    phone_number: '+919840100001',
    name: 'Suresh Kumar',
    role: 'NGO',
    organization_name: 'Annam Hunger Relief (T. Nagar)',
    fssai_license_no: 'FSSAI-12423001000121',
    address: 'No. 14, Usman Road, T. Nagar, Chennai - 600017',
    location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
    is_verified: true,
    created_at: new Date('2026-01-01').toISOString()
  },
  // 2. NGO in Saidapet (Near T. Nagar & Guindy ~ 2.4km)
  {
    id: 'usr-ngo-saidapet-02',
    phone_number: '+919840100002',
    name: 'Kavitha Raman',
    role: 'NGO',
    organization_name: 'Karunai Shelter Foundation',
    fssai_license_no: 'FSSAI-12423001000188',
    address: 'No. 33, Jeenis Road, Saidapet, Chennai - 600015',
    location: CHENNAI_LOCATIONS.SAIDAPET.coordinates,
    is_verified: true,
    created_at: new Date('2026-01-05').toISOString()
  },
  // 3. NGO in Kodambakkam (Near T. Nagar ~ 1.8km)
  {
    id: 'usr-ngo-kodambakkam-03',
    phone_number: '+919840100003',
    name: 'Arun Vijay',
    role: 'NGO',
    organization_name: 'Chennai Food Rescue Squad',
    fssai_license_no: 'FSSAI-12423001000201',
    address: 'No. 88, Arcot Road, Kodambakkam, Chennai - 600024',
    location: CHENNAI_LOCATIONS.KODAMBAKKAM.coordinates,
    is_verified: true,
    created_at: new Date('2026-01-10').toISOString()
  },
  // 4. Volunteer in Guindy (Near Saidapet/T. Nagar)
  {
    id: 'usr-vol-guindy-04',
    phone_number: '+919840100004',
    name: 'Dinesh Balaji',
    role: 'VOLUNTEER',
    organization_name: 'Youth Brigade Food Runners',
    address: '5th Cross, Guindy Industrial Estate, Chennai - 600032',
    location: CHENNAI_LOCATIONS.GUINDY.coordinates,
    is_verified: true,
    created_at: new Date('2026-02-01').toISOString()
  },
  // 5. NGO in Velachery (~5.5km from T.Nagar, 3km from Guindy)
  {
    id: 'usr-ngo-velachery-05',
    phone_number: '+919840100005',
    name: 'Meena Sundaram',
    role: 'NGO',
    organization_name: 'Akshaya Patram Velachery Trust',
    fssai_license_no: 'FSSAI-12423001000311',
    address: '100ft Bypass Road, Velachery, Chennai - 600042',
    location: CHENNAI_LOCATIONS.VELACHERY.coordinates,
    is_verified: true,
    created_at: new Date('2026-02-15').toISOString()
  },
  // 6. NGO in Adyar
  {
    id: 'usr-ngo-adyar-06',
    phone_number: '+919840100006',
    name: 'Rajeshwari Natarajan',
    role: 'NGO',
    organization_name: 'Adyar Child & Community Care',
    fssai_license_no: 'FSSAI-12423001000445',
    address: 'LB Road, Adyar, Chennai - 600020',
    location: CHENNAI_LOCATIONS.ADYAR.coordinates,
    is_verified: true,
    created_at: new Date('2026-03-01').toISOString()
  },
  // 7. NGO in Anna Nagar
  {
    id: 'usr-ngo-annanagar-07',
    phone_number: '+919840100007',
    name: 'Manoj Chettiar',
    role: 'NGO',
    organization_name: 'Uthavum Karangal Anna Nagar',
    fssai_license_no: 'FSSAI-12423001000512',
    address: '2nd Avenue, Anna Nagar West, Chennai - 600040',
    location: CHENNAI_LOCATIONS.ANNANAGAR.coordinates,
    is_verified: true,
    created_at: new Date('2026-03-10').toISOString()
  },
  // 8. NGO in Koyambedu
  {
    id: 'usr-ngo-koyambedu-08',
    phone_number: '+919840100008',
    name: 'Praveen Chandran',
    role: 'NGO',
    organization_name: 'Koyambedu Daily Bread Mission',
    fssai_license_no: 'FSSAI-12423001000619',
    address: 'Near Flower Market, Koyambedu, Chennai - 600107',
    location: CHENNAI_LOCATIONS.KOYAMBEDU.coordinates,
    is_verified: true,
    created_at: new Date('2026-03-15').toISOString()
  },
  // 9. NGO in OMR Sholinganallur
  {
    id: 'usr-ngo-omr-09',
    phone_number: '+919840100009',
    name: 'Deepa Varma',
    role: 'NGO',
    organization_name: 'OMR Tech Corridor Food Network',
    fssai_license_no: 'FSSAI-12423001000732',
    address: 'IT Expressway, Sholinganallur, Chennai - 600119',
    location: CHENNAI_LOCATIONS.OMR_SHOLINGANALLUR.coordinates,
    is_verified: true,
    created_at: new Date('2026-03-20').toISOString()
  },
  // 10. NGO in ECR Neelankarai
  {
    id: 'usr-ngo-ecr-10',
    phone_number: '+919840100010',
    name: 'Anand Krishnamoorthy',
    role: 'NGO',
    organization_name: 'Coastal Hope Mission ECR',
    fssai_license_no: 'FSSAI-12423001000854',
    address: 'East Coast Road, Neelankarai, Chennai - 600115',
    location: CHENNAI_LOCATIONS.ECR_NEELANKARAI.coordinates,
    is_verified: true,
    created_at: new Date('2026-03-25').toISOString()
  },
  // 11. Sample Donor: Wedding Hall / Caterer in T. Nagar
  {
    id: 'usr-donor-tnagar-11',
    phone_number: '+919840200011',
    name: 'Murugan Caterers',
    role: 'DONOR',
    organization_name: 'Sri Murugan Grand Kalyana Mandapam',
    fssai_license_no: 'FSSAI-12422001000999',
    address: 'GN Chetty Road, T. Nagar, Chennai - 600017',
    location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
    is_verified: true,
    created_at: new Date('2026-04-01').toISOString()
  }
];

export const MOCK_DONATIONS: FoodDonation[] = [
  {
    id: 'don-tnagar-001',
    donor_id: 'usr-donor-tnagar-11',
    food_type: 'VEG',
    meal_category: 'COOKED_GRAVY',
    quantity_servings: 120,
    prep_timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(), // Prepared 45m ago
    safety_expiry_timestamp: new Date(Date.now() + 135 * 60 * 1000).toISOString(), // 2h 15m remaining
    status: 'PENDING',
    pickup_address: 'Sri Murugan Kalyana Mandapam, GN Chetty Rd, T. Nagar, Chennai',
    location: CHENNAI_LOCATIONS.TNAGAR.coordinates,
    verification_otp: '4821',
    created_at: new Date().toISOString()
  }
];
