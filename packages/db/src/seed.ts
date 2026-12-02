import { createDb, createPool } from './client.js';
import { loadDbEnv } from './env.js';
import { parseEmailBase } from './seed/emails.js';
import { runSeed } from './seed/run.js';
import { DEMO_USERS } from './seed/users.js';

// `pnpm db:seed`: the demo users and events (DatabaseDesign "Seed data"). Safe to run again.
const { DATABASE_URL } = loadDbEnv();
const emailBase = parseEmailBase(process.env.DEMO_EMAIL_BASE);
const today = process.env.SEED_TODAY?.trim() || undefined;
if (today && !/^\d{4}-\d{2}-\d{2}$/.test(today)) {
  throw new Error('SEED_TODAY must be a date like 2026-12-02');
}

const pool = createPool({ connectionString: DATABASE_URL, max: 1, applicationName: 'pme-seed' });
try {
  const summary = await runSeed(createDb(pool), { emailBase, today });
  console.log('Demo users (sign in with their email):');
  for (const { key, name } of DEMO_USERS) {
    console.log(`  ${name} <${summary.users[key]}>`);
  }
  if (!emailBase) {
    console.log('Sign-in codes arrive in Mailpit: http://localhost:8025');
  }
} finally {
  await pool.end();
}
