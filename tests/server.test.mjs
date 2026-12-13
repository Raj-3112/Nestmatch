import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, MAX_FAILS } from '../server/server.js';
import { LISTINGS } from '../assets/js/data/listings.js';
import { REPORT_REASONS } from '../assets/js/core/validation.js';
const REPORT_REASON = REPORT_REASONS[0];

let base; let app; let dir;
const PW = 'correct horse battery 9';

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'nm-test-'));
  app = createApp({ dbFile: join(dir, 'test.db'), log: false, authPerMinute: 1000 });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => {
  await new Promise((r) => app.server.close(r));
  rmSync(dir, { recursive: true, force: true });
});

// Tiny client that keeps a cookie and CSRF token, like a browser tab.
function client() {
  let cookie = ''; let csrf = '';
  return async (method, path, body, { headers = {}, raw = false } = {}) => {
    const h = { Accept: 'application/json', ...headers };
    if (cookie) h.Cookie = cookie;
    if (method !== 'GET') { h['Content-Type'] ??= 'application/json'; h['X-NM-CSRF'] ??= csrf || 'anon'; }
    const res = await fetch(base + path, { method, headers: h, body: method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body || {})) });
    const set = res.headers.get('set-cookie');
    if (set) { const v = set.split(';')[0]; cookie = v.endsWith('=') ? '' : v; }
    if (raw) return res;
    const data = await res.json().catch(() => ({}));
    if (data.csrf) csrf = data.csrf;
    return { status: res.status, headers: res.headers, ...data };
  };
}

test('health and security headers', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('static files are served, private files are not', async () => {
  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/app.html`)).status, 200);
  assert.equal((await fetch(`${base}/assets/js/app.js`)).headers.get('content-type'), 'text/javascript; charset=utf-8');
  for (const p of ['/server/server.js', '/package.json', '/data/nestmatch.db', '/tests/server.test.mjs', '/assets/../server/db.js', '/%2e%2e/server/db.js', '/assets/%2e%2e/%2e%2e/package.json', '/%E0%A4%A']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 404, p);
  }
});

test('sign up validates input', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/auth/signup', { email: 'nope', password: PW })).status, 400);
  const weak = await c('POST', '/api/auth/signup', { email: 'a@example.com', password: 'short' });
  assert.equal(weak.status, 400); assert.equal(weak.field, 'password');
  assert.equal((await c('POST', '/api/auth/signup', { email: 'a@example.com', password: 'password123' })).status, 400);
});

test('sign up creates a session cookie that is HttpOnly and SameSite', async () => {
  const c = client();
  const r = await c('POST', '/api/auth/signup', { name: 'Sam <b>', email: 'Sam@Example.com', password: PW });
  assert.equal(r.status, 201);
  assert.equal(r.user.email, 'sam@example.com');
  assert.equal(r.user.name, 'Sam b', 'angle brackets stripped from name');
  const cookie = r.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Lax/);
  const me = await c('GET', '/api/auth/me');
  assert.equal(me.user.email, 'sam@example.com');
  assert.equal((await c('POST', '/api/auth/signup', { email: 'sam@example.com', password: PW })).status, 409);
});

test('passwords are hashed, never stored in plain text', () => {
  const row = app.db.prepare('SELECT * FROM users WHERE email = ?').get('sam@example.com');
  assert.ok(row.pw_hash && row.pw_salt);
  assert.ok(!row.pw_hash.includes(PW));
  assert.equal(Buffer.from(row.pw_hash, 'base64').length, 64);
});

test('wrong password and unknown email give the same error', async () => {
  const c = client();
  const a = await c('POST', '/api/auth/signin', { email: 'sam@example.com', password: 'wrong password 1' });
  const b = await c('POST', '/api/auth/signin', { email: 'nobody@example.com', password: PW });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal(a.error, b.error);
  const ok = await c('POST', '/api/auth/signin', { email: 'SAM@example.com', password: PW });
  assert.equal(ok.status, 200);
});

test('account locks after repeated failures', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'lock@example.com', password: PW });
  const d = client();
  for (let i = 0; i < MAX_FAILS; i++) await d('POST', '/api/auth/signin', { email: 'lock@example.com', password: 'bad password 00' });
  const r = await d('POST', '/api/auth/signin', { email: 'lock@example.com', password: PW });
  assert.equal(r.status, 429); assert.equal(r.locked, true);
});

test('CSRF: missing header, wrong token and foreign origin are refused', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'csrf@example.com', password: PW });
  const noHeader = await c('PUT', '/api/me/data', { data: {} }, { headers: { 'X-NM-CSRF': '' } });
  assert.equal(noHeader.status, 403);
  const wrong = await c('PUT', '/api/me/data', { data: {} }, { headers: { 'X-NM-CSRF': 'forged-token-value-123' } });
  assert.equal(wrong.status, 403);
  const foreign = await c('PUT', '/api/me/data', { data: {} }, { headers: { Origin: 'https://evil.example' } });
  assert.equal(foreign.status, 403);
  const ok = await c('PUT', '/api/me/data', { data: { done: true } });
  assert.equal(ok.status, 200);
});

test('non-JSON bodies and oversized bodies are refused', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/feedback', 'rating=x', { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status, 415);
  assert.equal((await c('POST', '/api/feedback', '{bad json')).status, 400);
  assert.equal((await c('POST', '/api/feedback', { rating: 'Very useful', comment: 'x'.repeat(10000) })).status, 413);
});

test('saved data round-trips and is sanitised', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'data@example.com', password: PW });
  const put = await c('PUT', '/api/me/data', { data: {
    consent: true, done: true, profile: { budget: 1100 }, weights: { afford: 99, commute: -4, life: 'x', fit: 2 },
    shortlist: ['nm-101', 'nm-999', 'nm-102', 'nm-103', 'nm-104'], evil: '<script>',
  } });
  assert.equal(put.status, 200);
  const got = await c('GET', '/api/me/data');
  assert.equal(got.data.done, true);
  assert.deepEqual(got.data.weights, { afford: 10, commute: 0, life: 0, fit: 2 });
  assert.deepEqual(got.data.shortlist, ['nm-101', 'nm-102', 'nm-103']);
  assert.equal(got.data.evil, undefined);
  assert.equal(got.data.profile.budget, 1100);
  assert.equal(got.data.profile.type, 'graduate', 'missing fields filled with safe defaults');
});

test('stored profile values are type-checked', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'xss@example.com', password: PW });
  await c('PUT', '/api/me/data', { data: { profile: { maxCommute: '<img src=x onerror=alert(1)>', name: '<script>', income: 'lots' } } });
  const got = await c('GET', '/api/me/data');
  assert.equal(got.data.profile.maxCommute, 40);
  assert.equal(got.data.profile.name, 'script');
  assert.equal(got.data.profile.income, '');
});

test('protected routes need a session', async () => {
  const c = client();
  assert.equal((await c('GET', '/api/me/data')).status, 401);
  assert.equal((await c('POST', '/api/reports', { listingId: 'nm-101', reason: 'Something else' })).status, 401);
});

test('reports: signed in only, valid reasons, one per user per listing, counted for everyone', async () => {
  const users = [client(), client(), client()];
  for (const [i, u] of users.entries()) await u('POST', '/api/auth/signup', { email: `rep${i}@example.com`, password: PW });
  assert.equal((await users[0]('POST', '/api/reports', { listingId: 'nm-999', reason: 'Something else' })).status, 400);
  assert.equal((await users[0]('POST', '/api/reports', { listingId: 'nm-105', reason: 'made up' })).status, 400);
  assert.equal((await users[0]('POST', '/api/reports', { listingId: 'nm-105', reason: 'Something else' })).status, 201);
  const dup = await users[0]('POST', '/api/reports', { listingId: 'nm-105', reason: 'Something else' });
  assert.equal(dup.duplicate, true);
  await users[1]('POST', '/api/reports', { listingId: 'nm-105', reason: 'Photos do not match the property' });
  await users[2]('POST', '/api/reports', { listingId: 'nm-105', reason: 'Asked for money before a viewing' });
  const anon = client();
  const r = await anon('GET', '/api/reports');
  assert.equal(r.counts['nm-105'], 3);
  const mine = await users[0]('GET', '/api/reports');
  assert.deepEqual(mine.mine, ['nm-105']);
});

test('feedback works for guests and is validated', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/feedback', { rating: 'Amazing' })).status, 400);
  assert.equal((await c('POST', '/api/feedback', { rating: 'Somewhat', comment: 'Commute estimate felt low' })).status, 201);
  const n = app.db.prepare('SELECT COUNT(*) n FROM feedback').get().n;
  assert.ok(n >= 1);
});

test('feedback keeps a design rating and renter group, and drops bad values', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/feedback', { rating: 'Very useful', design: 'Clear and appealing', segment: 'graduate/abroad' })).status, 201);
  assert.equal((await c('POST', '/api/feedback', { rating: 'Somewhat', design: '<b>wow</b>', segment: 'hacker/mars' })).status, 201);
  const rows = app.db.prepare('SELECT design, segment FROM feedback ORDER BY id DESC LIMIT 2').all().map((r) => ({ ...r }));
  assert.deepEqual(rows[1], { design: 'Clear and appealing', segment: 'graduate/abroad' });
  assert.deepEqual(rows[0], { design: '', segment: '' });
});

test('budget planner and moving checklist are saved and cleaned', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'mover@example.com', password: PW });
  await c('PUT', '/api/me/data', { data: {
    profile: { from: 'abroad', income: 3000 },
    planner: { food: 260, saving: '200', level: 'stretch', gross: -5, evil: 'x' },
    move: { home: 'nm-101', start: '2027-01-15', months: 12, done: ['bank', 'meters', 'nope'], actual: { energy: 95, rent: 'lots' } },
  } });
  const got = (await c('GET', '/api/me/data')).data;
  assert.equal(got.profile.from, 'abroad');
  assert.equal(got.planner.food, 260); assert.equal(got.planner.saving, 200); assert.equal(got.planner.level, 'stretch');
  assert.equal(got.planner.gross, ''); assert.equal(got.planner.evil, undefined);
  assert.equal(got.move.home, 'nm-101'); assert.equal(got.move.start, '2027-01-15');
  assert.deepEqual(got.move.done, ['bank', 'meters']);
  assert.equal(got.move.actual.energy, 95); assert.equal(got.move.actual.rent, '');
  await c('PUT', '/api/me/data', { data: { move: { home: 'nm-999', start: '2027-02-30' } } });
  const again = (await c('GET', '/api/me/data')).data;
  assert.equal(again.move.home, ''); assert.equal(again.move.start, '');
});

test('sign out ends the session on the server', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'out@example.com', password: PW });
  assert.ok((await c('GET', '/api/auth/me')).user);
  await c('POST', '/api/auth/signout', {});
  assert.equal((await c('GET', '/api/auth/me')).user, null);
});

test('idle sessions expire', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'idle@example.com', password: PW });
  app.db.prepare("UPDATE sessions SET last_seen = last_seen - 31*60*1000 WHERE user_id = (SELECT id FROM users WHERE email = 'idle@example.com')").run();
  assert.equal((await c('GET', '/api/auth/me')).user, null);
});

test('delete account needs the password and removes data', async () => {
  const c = client();
  await c('POST', '/api/auth/signup', { email: 'gone@example.com', password: PW });
  await c('PUT', '/api/me/data', { data: { done: true } });
  assert.equal((await c('DELETE', '/api/me', { password: 'not the password' })).status, 401);
  assert.equal((await c('DELETE', '/api/me', { password: PW })).status, 200);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM users WHERE email = ?').get('gone@example.com').n, 0);
  assert.equal((await c('GET', '/api/auth/me')).user, null);
});

test('SQL injection attempts are treated as plain data', async () => {
  const c = client();
  const r = await c('POST', '/api/auth/signin', { email: "' OR 1=1 --@example.com", password: "' OR '1'='1" });
  assert.equal(r.status, 401);
  assert.ok(app.db.prepare('SELECT COUNT(*) n FROM users').get().n > 0, 'users table intact');
});

test('per-IP limit on sign-in attempts', async () => {
  const strict = createApp({ dbFile: join(dir, 'strict.db'), log: false, authPerMinute: 3 });
  await new Promise((r) => strict.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${strict.server.address().port}/api/auth/signin`;
  const statuses = [];
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NM-CSRF': 'anon' }, body: JSON.stringify({ email: `x${i}@example.com`, password: 'whatever pass 1' }) });
    statuses.push(r.status);
  }
  await new Promise((r) => strict.server.close(r));
  assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
});

test('very large uploads get a 413 without the server reading them all', async () => {
  const res = await fetch(`${base}/api/feedback`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NM-CSRF': 'anon' }, body: JSON.stringify({ rating: 'Somewhat', comment: 'y'.repeat(200000) }) }).catch((e) => e);
  // Either a clean 413 or the server closing the socket mid-upload is acceptable.
  if (res instanceof Error) assert.match(String(res.cause || res), /closed|reset|terminated|socket/i);
  else assert.equal(res.status, 413);
  assert.equal((await fetch(`${base}/api/health`)).status, 200, 'server still healthy');
});

test('chat endpoint answers with the built-in assistant when no API key is set', async () => {
  const c = client();
  const status = await c('GET', '/api/chat');
  assert.equal(status.status, 200);
  assert.equal(typeof status.ai, 'boolean');
  const bad = await c('POST', '/api/chat', { messages: [] });
  assert.equal(bad.status, 400);
  const noCsrf = await c('POST', '/api/chat', { messages: [{ role: 'user', content: 'hi' }] }, { headers: { 'X-NM-CSRF': '' } });
  assert.equal(noCsrf.status, 403);
  if (!status.ai) {
    const r = await c('POST', '/api/chat', { messages: [{ role: 'user', content: 'is the shoreditch bargain a scam?' }], profile: { budget: 1900, maxCommute: 35, evil: '<x>' } });
    assert.equal(r.status, 200);
    assert.equal(r.mode, 'local');
    assert.match(r.text, /Serious warning signs/);
  }
});

test('admin: guests and renters are refused, admins can moderate', async () => {
  const guest = client();
  assert.equal((await guest('GET', '/api/admin/overview')).status, 401);

  const renter = client();
  await renter('POST', '/api/auth/signup', { email: 'renter.adm@example.com', password: PW });
  assert.equal((await renter('GET', '/api/admin/overview')).status, 403);
  assert.equal((await renter('POST', '/api/admin/listing', { listingId: 'nm-101', action: 'pause' })).status, 403);

  const admin = client();
  await admin('POST', '/api/auth/signup', { email: 'boss@example.com', password: PW });
  app.db.prepare('UPDATE users SET is_admin = 1 WHERE email = ?').run('boss@example.com');
  const me = await admin('GET', '/api/auth/me');
  assert.equal(me.user.isAdmin, true);

  const ov = await admin('GET', '/api/admin/overview');
  assert.equal(ov.status, 200);
  assert.ok(ov.counts.users >= 2);
  assert.equal(ov.listings.length, LISTINGS.length);
  assert.ok(ov.users.every((u) => !('pw_hash' in u) && !('password' in u)), 'no password data in admin output');

  assert.equal((await admin('POST', '/api/admin/listing', { listingId: 'nm-999', action: 'pause' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/listing', { listingId: 'nm-101', action: 'delete' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/listing', { listingId: 'nm-101', action: 'pause', note: 'Photos look copied' })).status, 200);
  const pub = await guest('GET', '/api/reports');
  assert.ok(pub.paused.includes('nm-101'), 'paused listing is public to renters');

  await admin('POST', '/api/admin/listing', { listingId: 'nm-101', action: 'restore' });
  assert.ok(!(await guest('GET', '/api/reports')).paused.includes('nm-101'));

  // reports on nm-105 came from an earlier test; clearing removes them
  const cleared = await admin('POST', '/api/admin/listing', { listingId: 'nm-105', action: 'clear-reports' });
  assert.equal(cleared.status, 200);
  assert.equal((await guest('GET', '/api/reports')).counts['nm-105'], undefined);
});

test('viewing bookings: sign-in, valid slots, no double booking, cancel, admin confirm', async () => {
  const { allSlots } = await import('../server/viewings.js');
  const slot = allSlots()[0];
  const [date, time] = [slot.date, slot.times[0]];

  const guest = client();
  const slots = await guest('GET', '/api/viewings/slots?listingId=nm-103');
  assert.equal(slots.status, 200);
  assert.ok(slots.days.length >= 10);
  assert.ok(!slots.days.some((d) => new Date(`${d.date}T12:00`).getDay() === 0), 'no Sunday viewings');
  assert.equal((await guest('POST', '/api/viewings', { listingId: 'nm-103', date, time, mode: 'video' })).status, 401);

  const a = client(); await a('POST', '/api/auth/signup', { email: 'viewer.a@example.com', password: PW });
  const b = client(); await b('POST', '/api/auth/signup', { email: 'viewer.b@example.com', password: PW });
  assert.equal((await a('POST', '/api/viewings', { listingId: 'nm-103', date: '2020-01-01', time, mode: 'video' })).status, 400, 'past date refused');
  assert.equal((await a('POST', '/api/viewings', { listingId: 'nm-103', date, time: '03:00', mode: 'video' })).status, 400, 'odd time refused');
  assert.equal((await a('POST', '/api/viewings', { listingId: 'nm-103', date, time, mode: 'teleport' })).status, 400);
  assert.equal((await a('POST', '/api/viewings', { listingId: 'nm-114', date, time, mode: 'video' })).status, 409, 'removed listing refused');

  const made = await a('POST', '/api/viewings', { listingId: 'nm-103', date, time, mode: 'in-person', message: '<b>hi</b> can I bring a friend?' });
  assert.equal(made.status, 201);
  assert.equal(made.viewing.status, 'requested');
  assert.equal((await b('POST', '/api/viewings', { listingId: 'nm-103', date, time, mode: 'video' })).status, 409, 'slot already taken');
  assert.equal((await a('POST', '/api/viewings', { listingId: 'nm-103', date, time: slot.times[1], mode: 'video' })).status, 409, 'one active request per home');
  const after = await guest('GET', '/api/viewings/slots?listingId=nm-103');
  assert.equal(after.days[0].times.find((t) => t.time === time).free, false);

  assert.equal((await b('POST', `/api/viewings/${made.viewing.id}/cancel`, {})).status, 404, 'cannot cancel someone else');
  const renterConfirm = await a('POST', '/api/admin/viewing', { id: made.viewing.id, action: 'confirm' });
  assert.equal(renterConfirm.status, 403);

  const admin = client(); await admin('POST', '/api/auth/signup', { email: 'boss2@example.com', password: PW });
  app.db.prepare('UPDATE users SET is_admin = 1 WHERE email = ?').run('boss2@example.com');
  const ov = await admin('GET', '/api/admin/overview');
  assert.ok(ov.viewings.some((v) => v.id === made.viewing.id && v.email === 'viewer.a@example.com'));
  assert.ok(ov.counts.viewings >= 1);
  assert.equal((await admin('POST', '/api/admin/viewing', { id: made.viewing.id, action: 'confirm', note: 'See you at the front door' })).status, 200);
  const mine = await a('GET', '/api/me/viewings');
  assert.equal(mine.viewings[0].status, 'confirmed');
  assert.equal(mine.viewings[0].note, 'See you at the front door');

  assert.equal((await a('POST', `/api/viewings/${made.viewing.id}/cancel`, {})).status, 200);
  assert.equal((await a('GET', '/api/me/viewings')).viewings[0].status, 'cancelled');
  const freed = await guest('GET', '/api/viewings/slots?listingId=nm-103');
  assert.equal(freed.days[0].times.find((t) => t.time === time).free, true, 'cancelling frees the slot');
});

test('admin properties: add, show everywhere, edit, upload a photo, delete', async () => {
  const renter = client(); await renter('POST', '/api/auth/signup', { email: 'prop-renter@example.com', password: PW });
  const good = { title: 'Canal-side studio, Islington', area: 'Islington', kind: 'studio', rent: 1500, avail: 1, landlord: 'Regent Lets', blurb: 'Quiet studio overlooking the canal.', epc: 'B', band: 'C', scheme: 'TDS', holdingWeeks: 1, furnished: true, verified: true, tags: ['quiet', 'nope'], photo: 'studio' };
  assert.equal((await client()('POST', '/api/admin/property', { action: 'create', property: good })).status, 401);
  assert.equal((await renter('POST', '/api/admin/property', { action: 'create', property: good })).status, 403);

  const admin = client(); await admin('POST', '/api/auth/signup', { email: 'prop-boss@example.com', password: PW });
  app.db.prepare('UPDATE users SET is_admin = 1 WHERE email = ?').run('prop-boss@example.com');

  const bad = await admin('POST', '/api/admin/property', { action: 'create', property: { ...good, title: '<b>', rent: 50, area: 'Mars' } });
  assert.equal(bad.status, 400);
  assert.ok(bad.fields.title && bad.fields.rent && bad.fields.area);

  const made = await admin('POST', '/api/admin/property', { action: 'create', property: { ...good, title: 'Canal-side <script>studio</script>, Islington' } });
  assert.equal(made.status, 201);
  const id = made.property.id;
  assert.match(id, /^nm-2\d\d$/);
  assert.doesNotMatch(made.property.title, /[<>]/, 'markup stripped');
  assert.deepEqual(made.property.tags, ['quiet'], 'unknown tags dropped');

  // Public list, matching engine (server side), reports, viewings and NestBot all see it.
  const pub = await client()('GET', '/api/listings');
  assert.ok(pub.custom.some((p) => p.id === id));
  assert.ok(LISTINGS.some((l) => l.id === id && l.custom));
  assert.equal((await renter('POST', '/api/reports', { listingId: id, reason: REPORT_REASON })).status, 201);
  assert.equal((await client()('GET', `/api/viewings/slots?listingId=${id}`)).status, 200);
  const bot = await client()('POST', '/api/chat', { messages: [{ role: 'user', content: `Tell me about ${id}` }] });
  assert.equal(bot.status, 200);
  if (bot.source !== 'claude') assert.match(JSON.stringify(bot), /Canal-side/);

  // Edit, then upload a photo (a real 1x1 PNG); a fake "photo" is refused.
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  assert.equal((await admin('POST', '/api/admin/property', { action: 'update', id, property: { ...good, photo: 'upload' }, photoData: 'data:image/png;base64,PHN2Zz4=' })).status, 400);
  assert.equal((await admin('POST', '/api/admin/property', { action: 'update', id, property: { ...good, photo: 'upload' } })).status, 400, 'upload chosen without a photo');
  const edited = await admin('POST', '/api/admin/property', { action: 'update', id, property: { ...good, rent: 1450, photo: 'upload' }, photoData: png });
  assert.equal(edited.status, 200);
  assert.equal(edited.property.rent, 1450);
  assert.equal(edited.property.photo, 'upload');
  const img = await fetch(`${base}/api/photos/${id}`);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal(img.headers.get('x-content-type-options'), 'nosniff');

  // Built-in homes cannot be edited or deleted here.
  assert.equal((await admin('POST', '/api/admin/property', { action: 'update', id: 'nm-101', property: good })).status, 404);
  assert.equal((await admin('POST', '/api/admin/property', { action: 'delete', id: 'nm-101' })).status, 404);

  // Delete: gone from every list, photo gone, its id is never reused.
  assert.equal((await admin('POST', '/api/admin/property', { action: 'delete', id })).status, 200);
  assert.ok(!LISTINGS.some((l) => l.id === id));
  assert.equal((await fetch(`${base}/api/photos/${id}`)).status, 404);
  assert.equal((await renter('POST', '/api/reports', { listingId: id, reason: REPORT_REASON })).status, 400);
  const next = await admin('POST', '/api/admin/property', { action: 'create', property: good });
  assert.notEqual(next.property.id, id);
  await admin('POST', '/api/admin/property', { action: 'delete', id: next.property.id });
});
