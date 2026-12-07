// Creates (or resets) the demo account in server/demo-account.json, with the sample renter's
// answers already filled in and two homes shortlisted, so a demo can start from "My matches".
//   npm run seed
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { openDb } from './db.js';
import { hashPassword } from './server.js';
import { SAMPLE_PROFILE, DEFAULT_WEIGHTS } from '../assets/js/core/engine.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const demo = JSON.parse(readFileSync(join(here, 'demo-account.json'), 'utf8'));

// On a hosted server, passwords come from environment variables, never from the file in the code.
// If they are not set there, no demo accounts are created, so the test passwords never go live.
const hosted = Boolean(process.env.RENDER || process.env.NODE_ENV === 'production');
if (process.env.DEMO_RENTER_PASSWORD) demo.password = process.env.DEMO_RENTER_PASSWORD;
if (process.env.DEMO_ADMIN_PASSWORD && demo.admin) demo.admin.password = process.env.DEMO_ADMIN_PASSWORD;
if (hosted && (!process.env.DEMO_RENTER_PASSWORD || !process.env.DEMO_ADMIN_PASSWORD)) {
  console.log('Hosted server: set DEMO_RENTER_PASSWORD and DEMO_ADMIN_PASSWORD to create the demo accounts. Skipping.');
  process.exit(0);
}
for (const pw of [demo.password, demo.admin && demo.admin.password]) {
  // Never block the site from starting: skip the demo accounts and say why.
  if (pw && pw.length < 10) { console.error('Demo passwords must be at least 10 characters. Demo accounts not created; the site still starts.'); process.exit(0); }
}
const db = openDb(process.env.DB_FILE || join(here, '..', 'data', 'nestmatch.db'));

const email = demo.email.toLowerCase();
const salt = randomBytes(16).toString('base64');
const hash = await hashPassword(demo.password, salt);
const now = Date.now();

const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
let id;
if (existing) {
  id = existing.id;
  db.prepare('UPDATE users SET pw_hash = ?, pw_salt = ?, name = ? WHERE id = ?').run(hash, salt, demo.name, id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
} else {
  id = Number(db.prepare('INSERT INTO users (email, name, pw_hash, pw_salt, created_at) VALUES (?, ?, ?, ?, ?)').run(email, demo.name, hash, salt, now).lastInsertRowid);
}
db.prepare('DELETE FROM login_attempts WHERE key = ?').run(`login:${email}`);
db.prepare('DELETE FROM viewings WHERE user_id = ?').run(id); // demos start with no bookings

const data = {
  consent: true, done: true,
  profile: { ...structuredClone(SAMPLE_PROFILE), name: demo.name },
  weights: { ...DEFAULT_WEIGHTS },
  shortlist: ['nm-103', 'nm-109'],
  checks: {},
};
db.prepare('INSERT INTO user_data (user_id, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at').run(id, JSON.stringify(data), now);

// Admin account (opens admin.html). No made-up feedback or reports are seeded: the dashboard shows real activity only.
if (demo.admin) {
  const aEmail = demo.admin.email.toLowerCase();
  const aSalt = randomBytes(16).toString('base64');
  const aHash = await hashPassword(demo.admin.password, aSalt);
  const a = db.prepare('SELECT id FROM users WHERE email = ?').get(aEmail);
  if (a) {
    db.prepare('UPDATE users SET pw_hash = ?, pw_salt = ?, name = ?, is_admin = 1 WHERE id = ?').run(aHash, aSalt, demo.admin.name, a.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(a.id);
  } else {
    db.prepare('INSERT INTO users (email, name, pw_hash, pw_salt, created_at, is_admin) VALUES (?, ?, ?, ?, ?, 1)').run(aEmail, demo.admin.name, aHash, aSalt, now);
  }
  db.prepare('DELETE FROM login_attempts WHERE key = ?').run(`login:${aEmail}`);
  console.log(`Admin account ready: ${aEmail} (password in server/demo-account.json)`);
}
db.close();
console.log(`Demo account ready: ${email} (password in server/demo-account.json)`);
