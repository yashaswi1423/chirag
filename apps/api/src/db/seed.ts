/**
 * Seed script: synthetic species, collection zones, and demo users.
 *
 * DATA DISCLAIMER: All species conservation data, harvest windows, and
 * collection zones are SYNTHETIC for academic prototype purposes only.
 *
 * Run: pnpm --filter @ayuverify/api db:seed
 */
import { sqlite } from './client';
import { runMigrations } from './migrate';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { generateKeyPair } from '@ayuverify/crypto';

const now = new Date().toISOString();

const SPECIES_SEED = [
  { id: 'sp-ashwagandha', name: 'Withania somnifera',   commonName: 'Ashwagandha',      status: 'LC', start: 10, end: 2 },
  { id: 'sp-tulsi',       name: 'Ocimum tenuiflorum',   commonName: 'Holy Basil/Tulsi', status: 'LC', start: 6,  end: 10 },
  { id: 'sp-shatavari',   name: 'Asparagus racemosus',  commonName: 'Shatavari',        status: 'VU', start: 11, end: 3 },
  { id: 'sp-brahmi',      name: 'Bacopa monnieri',      commonName: 'Brahmi',           status: 'NT', start: 7,  end: 11 },
  { id: 'sp-neem',        name: 'Azadirachta indica',   commonName: 'Neem',             status: 'LC', start: 3,  end: 6 },
];

const ZONE_SEED = [
  {
    id: 'zone-rajasthan-ashwagandha', speciesId: 'sp-ashwagandha',
    name: 'Rajasthan Ashwagandha Zone [SYNTHETIC]', quota: 5000,
    coords: [[73.5,26.5],[75.5,26.5],[75.5,28.0],[73.5,28.0],[73.5,26.5]],
  },
  {
    id: 'zone-mp-ashwagandha', speciesId: 'sp-ashwagandha',
    name: 'Madhya Pradesh Ashwagandha Zone [SYNTHETIC]', quota: 3000,
    coords: [[76.0,22.0],[78.5,22.0],[78.5,24.0],[76.0,24.0],[76.0,22.0]],
  },
  {
    id: 'zone-kerala-tulsi', speciesId: 'sp-tulsi',
    name: 'Kerala Tulsi Zone [SYNTHETIC]', quota: 2000,
    coords: [[76.0,9.5],[77.5,9.5],[77.5,11.5],[76.0,11.5],[76.0,9.5]],
  },
  {
    id: 'zone-uttarakhand-shatavari', speciesId: 'sp-shatavari',
    name: 'Uttarakhand Shatavari Zone [SYNTHETIC]', quota: 800,
    coords: [[78.5,29.5],[80.5,29.5],[80.5,31.0],[78.5,31.0],[78.5,29.5]],
  },
  {
    id: 'zone-westbengal-brahmi', speciesId: 'sp-brahmi',
    name: 'West Bengal Brahmi Zone [SYNTHETIC]', quota: 1500,
    coords: [[87.5,22.0],[89.0,22.0],[89.0,23.5],[87.5,23.5],[87.5,22.0]],
  },
];

const DEMO_USERS = [
  { username: 'farmer_ravi',      role: 'FARMER',       display: 'Ravi Kumar (Farmer)' },
  { username: 'processor_priya',  role: 'PROCESSOR',    display: 'Priya Patel (Processor)' },
  { username: 'lab_analyst',      role: 'QC_LAB',       display: 'Dr. Singh (QC Lab)' },
  { username: 'manufacturer_amv', role: 'MANUFACTURER', display: 'AyuMed Pvt Ltd' },
  { username: 'admin',            role: 'ADMIN',        display: 'System Admin' },
  { username: 'regulator',        role: 'REGULATOR',    display: 'AYUSH Regulator' },
];

async function main() {
  console.log('Running migrations...');
  runMigrations();
  console.log('✓ Tables ready\n');

  console.log('Seeding species [SYNTHETIC DATA]...');
  for (const sp of SPECIES_SEED) {
    sqlite.prepare(`
      INSERT OR IGNORE INTO species (id, name, common_name, conservation_status, season_start, season_end, note, data_synthetic)
      VALUES (?,?,?,?,?,?,?,1)
    `).run(sp.id, sp.name, sp.commonName, sp.status, sp.start, sp.end, '[SYNTHETIC DATA]');
    console.log(`  ✓ ${sp.name} (${sp.status})`);
  }

  console.log('\nSeeding collection zones [SYNTHETIC DATA]...');
  for (const z of ZONE_SEED) {
    const geojson = JSON.stringify({
      type: 'Feature', properties: { name: z.name },
      geometry: { type: 'Polygon', coordinates: [z.coords] },
    });
    sqlite.prepare(`
      INSERT OR IGNORE INTO collection_zones (id, species_id, name, geojson, quota_kg_per_season, data_synthetic)
      VALUES (?,?,?,?,?,1)
    `).run(z.id, z.speciesId, z.name, geojson, z.quota);
    console.log(`  ✓ ${z.name}`);
  }

  console.log('\nSeeding demo users (password: Password1!)...');
  const passwordHash = await bcrypt.hash('Password1!', 12);
  for (const u of DEMO_USERS) {
    const userId = uuid();
    sqlite.prepare(`
      INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name, created_at)
      VALUES (?,?,?,?,?,?)
    `).run(userId, u.username, passwordHash, u.role, u.display, now);

    const existing = sqlite.prepare('SELECT id FROM users WHERE username = ?').get(u.username) as { id: string };
    const hasKey = sqlite.prepare('SELECT id FROM public_keys WHERE user_id = ?').get(existing.id);
    if (!hasKey) {
      const kp = await generateKeyPair();
      sqlite.prepare(`
        INSERT INTO public_keys (id, user_id, public_key, created_at) VALUES (?,?,?,?)
      `).run(uuid(), existing.id, kp.publicKey, now);
      console.log(`  ✓ ${u.username} (${u.role})`);
    } else {
      console.log(`  ~ ${u.username} already has a key`);
    }
  }

  console.log('\n✅ Seed complete. All conservation/zone data is SYNTHETIC.');
}

main().catch((e) => { console.error(e); process.exit(1); });
