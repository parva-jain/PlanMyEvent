import { defineEnv, devDefault } from '@pme/config';
import { z } from 'zod';

import { createDb, createPool } from './client.js';
import { loadDbEnv } from './env.js';
import { parseEmailBase } from './seed/emails.js';
import { runSeed } from './seed/run.js';
import { DEMO_USERS } from './seed/users.js';

// `pnpm db:seed`: the demo users and events (DatabaseDesign "Seed data"). Safe to run again.
const { DATABASE_URL } = loadDbEnv();
// The API's link key, so seeded invitation links open; the same local default as the API.
const { INVITATION_LINK_KEY } = defineEnv(
  {
    INVITATION_LINK_KEY: devDefault(
      z.string().min(32),
      'local-development-invitation-key-not-for-production',
      process.env.NODE_ENV,
    ),
  },
  process.env,
);
const emailBase = parseEmailBase(process.env.DEMO_EMAIL_BASE);
const today = process.env.SEED_TODAY?.trim() || undefined;
if (today && !/^\d{4}-\d{2}-\d{2}$/.test(today)) {
  throw new Error('SEED_TODAY must be a date like 2026-12-02');
}

const pool = createPool({ connectionString: DATABASE_URL, max: 1, applicationName: 'pme-seed' });
try {
  const summary = await runSeed(createDb(pool), { emailBase, today, linkKey: INVITATION_LINK_KEY });
  console.log('Demo users (sign in with their email):');
  for (const { key, name } of DEMO_USERS) {
    console.log(`  ${name} <${summary.users[key]}>`);
  }
  const { wedding } = summary;
  console.log(
    `Sharma Wedding: ${wedding.households} households (${wedding.guests} guests), ` +
      `${wedding.tasks} tasks, ${wedding.expenses} expenses · public slug ${wedding.slug}`,
  );
  const web = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  console.log(`A guest's invitation: ${web}/i/${wedding.sampleInvitationToken}`);
  if (!emailBase) {
    console.log('Sign-in codes arrive in Mailpit: http://localhost:8025');
  }
} finally {
  await pool.end();
}
