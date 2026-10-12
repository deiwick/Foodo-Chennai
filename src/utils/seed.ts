import { db } from '../db/client';
import { MOCK_USERS, MOCK_DONATIONS } from './mock_data';

export async function runSeed() {
  console.log('[Seed] Seeding Chennai Mock Data...');

  const pgPool = db.getPgPool();
  if (pgPool) {
    try {
      console.log('[Seed] Seeding PostgreSQL database...');
      for (const u of MOCK_USERS) {
        await pgPool.query(
          `INSERT INTO users (id, phone_number, name, role, organization_name, fssai_license_no, address, location, is_verified)
           VALUES ($1, $2, $3, $4, $5, $6, $7, ST_SetSRID(ST_MakePoint($8, $9), 4326)::geography, $10)
           ON CONFLICT (phone_number) DO UPDATE SET is_verified = $10;`,
          [
            u.id,
            u.phone_number,
            u.name,
            u.role,
            u.organization_name || null,
            u.fssai_license_no || null,
            u.address || null,
            u.location.longitude,
            u.location.latitude,
            u.is_verified
          ]
        );
      }
      console.log(`[Seed] Seeded ${MOCK_USERS.length} users into PostgreSQL.`);
    } catch (err) {
      console.error('[Seed] PostgreSQL seeding error:', err);
    }
  } else {
    db.memory.seedDefaults();
    console.log(`[Seed] Loaded ${MOCK_USERS.length} users and ${MOCK_DONATIONS.length} donations into memory.`);
  }

  console.log('[Seed] Complete! Chennai hubs ready.');
}

if (require.main === module) {
  runSeed().then(() => process.exit(0)).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
