// NestMatch server: static files + JSON API + SQLite. Node 22.5+ only, no dependencies.
//
//   npm start                  -> http://localhost:8787
//   PORT=3000 npm start        -> another port
//   DB_FILE=./data/x.db        -> another database file
//   TRUST_PROXY=1              -> behind an HTTPS proxy (Render, Fly, Railway): Secure cookies + HSTS

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scrypt as scryptCb, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { openDb } from './db.js';
import { validEmail, normEmail, cleanName, passwordIssues, REPORT_REASONS, RATINGS, DESIGN_RATINGS, cleanSegment } from '../assets/js/core/validation.js';
import { LISTINGS } from '../assets/js/data/listings.js';
import { cleanProfile } from '../assets/js/core/profile.js';
import { cleanPlanner } from '../assets/js/core/budget.js';
import { cleanMove } from '../assets/js/core/move.js';
import { chatReply, chatStatus, parseChatBody } from './chat.js';
import { slotsFor, validSlot, MODES as VIEW_MODES } from './viewings.js';
import { cleanProperty, setCustomListings, parsePhoto, FIRST_CUSTOM } from '../assets/js/core/property.js';

const scrypt = promisify(scryptCb);
const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(HERE, '..');

export const IDLE_MS = 30 * 60 * 1000;
export const ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_FAILS = 5;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password, salt) {
  const key = await scrypt(password.normalize('NFKC'), salt, 64, SCRYPT);
  return key.toString('base64');
}
// Built-in homes plus any an admin has added (LISTINGS is updated in place when they change).
const LISTING_IDS = { has: (id) => typeof id === 'string' && LISTINGS.some((l) => l.id === id) };

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src https://d8j0ntlcm91z4.cloudfront.net https://d2ol7oe51mr4n9.cloudfront.net; connect-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'";

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json',
};
const PUBLIC_FILES = new Set(['/index.html', '/app.html', '/admin.html', '/privacy.html', '/404.html', '/robots.txt', '/sitemap.xml', '/manifest.webmanifest']);

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

export function createApp({ dbFile = process.env.DB_FILE || join(ROOT, 'data', 'nestmatch.db'), trustProxy = process.env.TRUST_PROXY === '1', log = true, authPerMinute = 20, chatPerMinute = 20 } = {}) {
  const db = openDb(dbFile);
  const q = {
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userById: db.prepare('SELECT id, email, name, created_at, is_admin FROM users WHERE id = ?'),
    paused: db.prepare("SELECT listing_id FROM listing_status WHERE status = 'paused'"),
    setStatus: db.prepare('INSERT INTO listing_status (listing_id, status, note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(listing_id) DO UPDATE SET status = excluded.status, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at'),
    clearReports: db.prepare('DELETE FROM reports WHERE listing_id = ?'),
    customAll: db.prepare('SELECT id, json, updated_at, photo_type FROM custom_listings ORDER BY seq'),
    customById: db.prepare('SELECT id, json, photo_type, updated_at FROM custom_listings WHERE id = ?'),
    customPhoto: db.prepare('SELECT photo, photo_type, updated_at FROM custom_listings WHERE id = ? AND photo IS NOT NULL'),
    customInsert: db.prepare('INSERT INTO custom_listings (id, json, photo, photo_type, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    customNextSeq: db.prepare("SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'custom_listings'), 0) + 1 AS n"),
    customUpdate: db.prepare('UPDATE custom_listings SET json = ?, updated_at = ? WHERE id = ?'),
    customSetPhoto: db.prepare('UPDATE custom_listings SET photo = ?, photo_type = ?, updated_at = ? WHERE id = ?'),
    customDelete: db.prepare('DELETE FROM custom_listings WHERE id = ?'),
    deleteStatus: db.prepare('DELETE FROM listing_status WHERE listing_id = ?'),
    closeViewings: db.prepare("UPDATE viewings SET status = 'declined', admin_note = 'This home was removed from NestMatch.', updated_at = ? WHERE listing_id = ? AND status IN ('requested', 'confirmed')"),
    adminCounts: db.prepare(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM users WHERE is_admin = 1) AS admins,
      (SELECT COUNT(*) FROM sessions WHERE expires_at > ?) AS sessions,
      (SELECT COUNT(*) FROM user_data WHERE json LIKE '%"done":true%') AS searches,
      (SELECT COUNT(*) FROM reports) AS reports,
      (SELECT COUNT(*) FROM feedback) AS feedback`),
    reportReasons: db.prepare('SELECT listing_id, reason, COUNT(*) AS n, MAX(created_at) AS last FROM reports GROUP BY listing_id, reason'),
    statuses: db.prepare('SELECT s.listing_id, s.status, s.note, s.updated_at, u.email AS by_email FROM listing_status s LEFT JOIN users u ON u.id = s.updated_by'),
    feedbackAll: db.prepare('SELECT f.rating, f.comment, f.design, f.segment, f.created_at, CASE WHEN f.user_id IS NULL THEN 0 ELSE 1 END AS account FROM feedback f ORDER BY f.id DESC LIMIT 200'),
    usersAll: db.prepare(`SELECT u.email, u.name, u.created_at, u.is_admin,
      (SELECT COUNT(*) FROM reports r WHERE r.user_id = u.id) AS reports,
      (SELECT COUNT(*) FROM user_data d WHERE d.user_id = u.id AND d.json LIKE '%"done":true%') AS searched
      FROM users u ORDER BY u.id DESC LIMIT 200`),
    insertUser: db.prepare('INSERT INTO users (email, name, pw_hash, pw_salt, created_at) VALUES (?, ?, ?, ?, ?)'),
    deleteUser: db.prepare('DELETE FROM users WHERE id = ?'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, csrf, created_at, last_seen, expires_at) VALUES (?, ?, ?, ?, ?, ?)'),
    session: db.prepare('SELECT * FROM sessions WHERE token_hash = ?'),
    touchSession: db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?'),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ? OR last_seen < ?'),
    getData: db.prepare('SELECT json, updated_at FROM user_data WHERE user_id = ?'),
    putData: db.prepare('INSERT INTO user_data (user_id, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at'),
    reportCounts: db.prepare('SELECT listing_id, COUNT(*) AS n FROM reports GROUP BY listing_id'),
    myReports: db.prepare('SELECT listing_id FROM reports WHERE user_id = ?'),
    insertReport: db.prepare('INSERT OR IGNORE INTO reports (listing_id, user_id, reason, created_at) VALUES (?, ?, ?, ?)'),
    insertFeedback: db.prepare('INSERT INTO feedback (user_id, rating, comment, design, segment, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    myFeedback: db.prepare('SELECT rating, comment, created_at FROM feedback WHERE user_id = ? ORDER BY id'),
    takenSlots: db.prepare("SELECT slot_date, slot_time FROM viewings WHERE listing_id = ? AND status IN ('requested', 'confirmed')"),
    activeViewing: db.prepare("SELECT id FROM viewings WHERE listing_id = ? AND user_id = ? AND status IN ('requested', 'confirmed')"),
    insertViewing: db.prepare("INSERT INTO viewings (listing_id, user_id, slot_date, slot_time, mode, message, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'requested', ?, ?)"),
    myViewings: db.prepare('SELECT id, listing_id, slot_date, slot_time, mode, message, status, admin_note, created_at, updated_at FROM viewings WHERE user_id = ? ORDER BY slot_date, slot_time'),
    viewingById: db.prepare('SELECT * FROM viewings WHERE id = ?'),
    setViewingStatus: db.prepare('UPDATE viewings SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?'),
    allViewings: db.prepare('SELECT v.*, u.email, u.name FROM viewings v JOIN users u ON u.id = v.user_id ORDER BY CASE v.status WHEN \'requested\' THEN 0 WHEN \'confirmed\' THEN 1 ELSE 2 END, v.slot_date, v.slot_time LIMIT 300'),
    isPaused: db.prepare("SELECT 1 AS p FROM listing_status WHERE listing_id = ? AND status = 'paused'"),
    attempts: db.prepare('SELECT * FROM login_attempts WHERE key = ?'),
    setAttempts: db.prepare('INSERT INTO login_attempts (key, count, lock_until) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET count = excluded.count, lock_until = excluded.lock_until'),
    clearAttempts: db.prepare('DELETE FROM login_attempts WHERE key = ?'),
  };

  // Admin-added homes: stored as JSON, merged into LISTINGS at start-up and after every change.
  const customOut = (r) => ({ ...JSON.parse(r.json), id: r.id, v: r.updated_at, photo: r.photo_type ? 'upload' : JSON.parse(r.json).photo });
  const customList = () => q.customAll.all().map(customOut);
  const syncCustom = () => setCustomListings(customList());
  syncCustom();

  // ---------- per-IP rate limits (in memory, fixed window) ----------
  const buckets = new Map();
  function limited(key, max, windowMs) {
    const now = Date.now();
    const b = buckets.get(key);
    if (!b || now > b.reset) { buckets.set(key, { n: 1, reset: now + windowMs }); return false; }
    b.n += 1;
    return b.n > max;
  }
  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k);
    q.purgeSessions.run(now, now - IDLE_MS);
  }, 60_000);
  sweeper.unref();

  // ---------- helpers ----------
  const isSecure = (req) => trustProxy && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  const clientIp = (req) => (trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress || 'unknown';
  const cookieName = (req) => (isSecure(req) ? '__Host-nm_sid' : 'nm_sid');

  function headers(req, res, extra = {}) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (isSecure(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  }

  function json(req, res, status, body, extra = {}) {
    headers(req, res, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
    res.writeHead(status);
    res.end(JSON.stringify(body));
  }

  function readBody(req, limit) {
    return new Promise((ok, fail) => {
      let size = 0; let done = false; const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size <= limit) chunks.push(c);
        else if (size > limit * 4 && !done) {
          // Hostile stream: answer now and close the connection instead of reading it all.
          done = true; req.pause();
          fail(Object.assign(new Error('too large'), { status: 413, close: true }));
        }
      });
      req.on('end', () => {
        if (done) return;
        if (size > limit) return fail(Object.assign(new Error('too large'), { status: 413 }));
        if (!chunks.length) return ok({});
        try {
          const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('shape');
          ok(v);
        } catch { fail(Object.assign(new Error('bad json'), { status: 400 })); }
      });
      req.on('error', fail);
    });
  }

  function cookies(req) {
    const out = {};
    String(req.headers.cookie || '').split(';').forEach((p) => {
      const i = p.indexOf('=');
      if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
    });
    return out;
  }

  function sessionCookie(req, token, maxAgeSec) {
    const secure = isSecure(req) ? '; Secure' : '';
    return `${cookieName(req)}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
  }

  function currentSession(req) {
    const token = cookies(req)[cookieName(req)];
    if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
    const hash = sha256(token);
    const s = q.session.get(hash);
    const now = Date.now();
    if (!s) return null;
    if (s.expires_at < now || now - s.last_seen > IDLE_MS) { q.deleteSession.run(hash); return null; }
    if (now - s.last_seen > 30_000) q.touchSession.run(now, hash);
    const user = q.userById.get(s.user_id);
    return user ? { ...s, hash, user } : null;
  }


  function createSession(req, userId) {
    const token = randomBytes(32).toString('base64url');
    const csrf = randomBytes(24).toString('base64url');
    const now = Date.now();
    q.insertSession.run(sha256(token), userId, csrf, now, now, now + ABSOLUTE_MS);
    return { cookie: sessionCookie(req, token, ABSOLUTE_MS / 1000), csrf };
  }

  const publicUser = (u) => ({ email: u.email, name: u.name, createdAt: new Date(u.created_at).toISOString(), isAdmin: u.is_admin === 1 });

  // State-changing requests must carry the CSRF header. Cross-site pages cannot add custom
  // headers without a CORS preflight, which this server never approves. Signed-in requests
  // must also match the session's own token.
  function csrfOk(req, session) {
    const sent = String(req.headers['x-nm-csrf'] || '');
    if (!sent) return false;
    const origin = req.headers.origin;
    if (origin) {
      try { if (new URL(origin).host !== req.headers.host) return false; } catch { return false; }
    }
    if (!session) return true;
    const a = Buffer.from(sent); const b = Buffer.from(session.csrf);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  function sanitizeData(d) {
    const out = {};
    if (typeof d.consent === 'boolean') out.consent = d.consent;
    if (typeof d.done === 'boolean') out.done = d.done;
    if (d.profile && typeof d.profile === 'object' && !Array.isArray(d.profile)) out.profile = cleanProfile(d.profile);
    if (d.weights && typeof d.weights === 'object') {
      out.weights = {};
      for (const k of ['afford', 'commute', 'life', 'fit']) {
        const v = Number(d.weights[k]);
        out.weights[k] = Number.isFinite(v) ? Math.min(10, Math.max(0, Math.round(v))) : 0;
      }
    }
    if (Array.isArray(d.shortlist)) out.shortlist = d.shortlist.filter((id) => LISTING_IDS.has(id)).slice(0, 3);
    if (d.checks && typeof d.checks === 'object') {
      out.checks = {};
      for (const [id, arr] of Object.entries(d.checks)) {
        if (LISTING_IDS.has(id) && Array.isArray(arr)) out.checks[id] = arr.filter((n) => Number.isInteger(n) && n >= 0 && n < 50).slice(0, 50);
      }
    }
    if (d.planner && typeof d.planner === 'object') out.planner = cleanPlanner(d.planner);
    if (d.move && typeof d.move === 'object') out.move = cleanMove(d.move, (id) => LISTING_IDS.has(id));
    return out;
  }

  // ---------- API ----------
  async function api(req, res, path) {
    const ip = clientIp(req);
    if (limited(`api:${ip}`, 300, 60_000)) return json(req, res, 429, { error: 'Too many requests. Wait a minute and try again.' }, { 'Retry-After': '60' });

    const method = req.method === 'HEAD' ? 'GET' : req.method;
    const mutating = method !== 'GET';
    if (mutating && !String(req.headers['content-type'] || '').startsWith('application/json')) {
      return json(req, res, 415, { error: 'Send JSON.' });
    }
    const session = currentSession(req);
    if (mutating && !csrfOk(req, session)) return json(req, res, 403, { error: 'Request blocked. Reload the page and try again.' });

    if (path === '/api/health' && method === 'GET') return json(req, res, 200, { ok: true });

    if (path === '/api/auth/me' && method === 'GET') {
      if (!session) return json(req, res, 200, { user: null });
      return json(req, res, 200, { user: publicUser(session.user), csrf: session.csrf });
    }

    if (path === '/api/auth/signup' && method === 'POST') {
      if (limited(`auth:${ip}`, authPerMinute, 60_000)) return json(req, res, 429, { error: 'Too many attempts. Wait a minute and try again.' });
      const body = await readBody(req, 4096);
      const email = normEmail(body.email); const password = typeof body.password === 'string' ? body.password : '';
      if (!validEmail(email)) return json(req, res, 400, { field: 'email', error: 'Enter an email address like name@example.com.' });
      const issues = passwordIssues(password, email);
      if (issues.length) return json(req, res, 400, { field: 'password', error: issues[0] });
      if (q.userByEmail.get(email)) return json(req, res, 409, { field: 'email', error: 'An account already exists for this email. Sign in instead.' });
      const salt = randomBytes(16).toString('base64');
      const hash = await hashPassword(password, salt);
      const info = q.insertUser.run(email, cleanName(body.name), hash, salt, Date.now());
      const s = createSession(req, Number(info.lastInsertRowid));
      const user = q.userById.get(Number(info.lastInsertRowid));
      return json(req, res, 201, { user: publicUser(user), csrf: s.csrf }, { 'Set-Cookie': s.cookie });
    }

    if (path === '/api/auth/signin' && method === 'POST') {
      if (limited(`auth:${ip}`, authPerMinute, 60_000)) return json(req, res, 429, { error: 'Too many attempts. Wait a minute and try again.' });
      const body = await readBody(req, 4096);
      const email = normEmail(body.email); const password = typeof body.password === 'string' ? body.password.slice(0, 256) : '';
      const key = `login:${email}`;
      const a = q.attempts.get(key);
      const now = Date.now();
      if (a && a.lock_until > now) {
        const sec = Math.ceil((a.lock_until - now) / 1000);
        return json(req, res, 429, { locked: true, error: `Too many attempts. Try again in ${sec} seconds.` }, { 'Retry-After': String(sec) });
      }
      const u = q.userByEmail.get(email);
      // Hash even when the account does not exist, so timing does not reveal registered emails.
      const got = await hashPassword(password, u ? u.pw_salt : 'not-a-real-salt-000');
      const match = u && timingSafeEqual(Buffer.from(got, 'base64'), Buffer.from(u.pw_hash, 'base64'));
      if (!match) {
        const count = (a ? a.count : 0) + 1;
        const lock = count >= MAX_FAILS ? now + Math.min(3_600_000, 60_000 * 2 ** (count - MAX_FAILS)) : 0;
        q.setAttempts.run(key, count, lock);
        return json(req, res, 401, { error: 'That email and password do not match an account.' });
      }
      q.clearAttempts.run(key);
      const s = createSession(req, u.id);
      return json(req, res, 200, { user: publicUser(u), csrf: s.csrf }, { 'Set-Cookie': s.cookie });
    }

    if (path === '/api/auth/signout' && method === 'POST') {
      if (session) q.deleteSession.run(session.hash);
      return json(req, res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
    }

    // Public: homes added by admins, merged into the built-in list by every page.
    if (path === '/api/listings' && method === 'GET') return json(req, res, 200, { custom: customList() });
    const photoMatch = /^\/api\/photos\/(nm-\d{3})$/.exec(path);
    if (photoMatch && method === 'GET') {
      const p = q.customPhoto.get(photoMatch[1]);
      if (!p) return json(req, res, 404, { error: 'No photo.' });
      headers(req, res, { 'Content-Type': p.photo_type, 'Cache-Control': 'public, max-age=86400', 'Content-Disposition': 'inline' });
      res.writeHead(200);
      return res.end(req.method === 'HEAD' ? undefined : Buffer.from(p.photo));
    }

    if (path === '/api/reports' && method === 'GET') {
      const counts = Object.fromEntries(q.reportCounts.all().map((r) => [r.listing_id, r.n]));
      const mine = session ? q.myReports.all(session.user.id).map((r) => r.listing_id) : [];
      const paused = q.paused.all().map((r) => r.listing_id);
      return json(req, res, 200, { counts, mine, paused });
    }

    if (path === '/api/reports' && method === 'POST') {
      if (!session) return json(req, res, 401, { error: 'Sign in to report a listing, so reports cannot be faked in bulk.' });
      if (limited(`report:${session.user.id}`, 10, 3_600_000)) return json(req, res, 429, { error: 'You have sent a lot of reports. Try again later.' });
      const body = await readBody(req, 2048);
      if (!LISTING_IDS.has(body.listingId)) return json(req, res, 400, { error: 'Unknown listing.' });
      if (!REPORT_REASONS.includes(body.reason)) return json(req, res, 400, { error: 'Choose a reason from the list.' });
      const r = q.insertReport.run(body.listingId, session.user.id, body.reason, Date.now());
      return json(req, res, r.changes ? 201 : 200, { ok: true, duplicate: !r.changes });
    }

    if (path === '/api/feedback' && method === 'POST') {
      if (limited(`fb:${ip}`, 10, 3_600_000)) return json(req, res, 429, { error: 'Thanks, we have plenty of feedback from you for now.' });
      const body = await readBody(req, 4096);
      if (!RATINGS.includes(body.rating)) return json(req, res, 400, { error: 'Choose a rating.' });
      const comment = String(body.comment ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 600);
      const design = DESIGN_RATINGS.includes(body.design) ? body.design : '';
      q.insertFeedback.run(session ? session.user.id : null, body.rating, comment, design, cleanSegment(body.segment), Date.now());
      return json(req, res, 201, { ok: true });
    }

    if (path === '/api/chat' && method === 'GET') return json(req, res, 200, await chatStatus());
    if (path === '/api/chat' && method === 'POST') {
      if (limited(`chat:${ip}`, chatPerMinute, 60_000)) return json(req, res, 429, { error: 'You are sending messages quickly. Wait a moment and try again.' }, { 'Retry-After': '30' });
      const parsed = parseChatBody(await readBody(req, 24 * 1024));
      if (!parsed) return json(req, res, 400, { error: 'Type a question first.' });
      const reports = Object.fromEntries(q.reportCounts.all().map((r) => [r.listing_id, r.n]));
      const paused = q.paused.all().map((r) => r.listing_id);
      return json(req, res, 200, await chatReply({ ...parsed, reports, paused }));
    }

    // Viewing slots for a listing are public (no personal data): free/taken per slot.
    if (path === '/api/viewings/slots' && method === 'GET') {
      const id = new URL(req.url, 'http://x').searchParams.get('listingId');
      if (!LISTING_IDS.has(id)) return json(req, res, 400, { error: 'Unknown listing.' });
      const taken = new Set(q.takenSlots.all(id).map((r) => `${r.slot_date} ${r.slot_time}`));
      return json(req, res, 200, { listingId: id, days: slotsFor(taken) });
    }

    // Everything below needs a signed-in user.
    if (!session) return json(req, res, 401, { error: 'Sign in to continue.' });

    if (path === '/api/me/data' && method === 'GET') {
      const row = q.getData.get(session.user.id);
      return json(req, res, 200, { data: row ? JSON.parse(row.json) : null, updatedAt: row ? row.updated_at : null });
    }
    if (path === '/api/me/data' && method === 'PUT') {
      const body = await readBody(req, 64 * 1024);
      const clean = sanitizeData(body.data || {});
      q.putData.run(session.user.id, JSON.stringify(clean), Date.now());
      return json(req, res, 200, { ok: true });
    }
    const viewOut = (v) => ({ id: v.id, listingId: v.listing_id, date: v.slot_date, time: v.slot_time, mode: v.mode, message: v.message, status: v.status, note: v.admin_note, createdAt: new Date(v.created_at).toISOString(), updatedAt: new Date(v.updated_at).toISOString() });
    if (path === '/api/me/viewings' && method === 'GET') {
      return json(req, res, 200, { viewings: q.myViewings.all(session.user.id).map(viewOut) });
    }
    if (path === '/api/viewings' && method === 'POST') {
      if (limited(`view:${session.user.id}`, 10, 3_600_000)) return json(req, res, 429, { error: 'You have sent a lot of viewing requests. Try again later.' });
      const body = await readBody(req, 4096);
      const listing = LISTINGS.find((l) => l.id === body.listingId);
      if (!listing) return json(req, res, 400, { error: 'Unknown listing.' });
      if (listing.policyBlock || q.isPaused.get(listing.id)) return json(req, res, 409, { error: 'This listing is not taking viewings right now.' });
      if (!VIEW_MODES.includes(body.mode)) return json(req, res, 400, { field: 'mode', error: 'Choose an in-person or video viewing.' });
      if (typeof body.date !== 'string' || typeof body.time !== 'string' || !validSlot(body.date, body.time)) return json(req, res, 400, { field: 'slot', error: 'Choose one of the available times.' });
      if (q.activeViewing.get(listing.id, session.user.id)) return json(req, res, 409, { error: 'You already have a viewing request for this home. Cancel it first to choose another time.' });
      const message = String(body.message ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 500);
      const now = Date.now();
      try {
        db.exec('BEGIN IMMEDIATE');
        const taken = q.takenSlots.all(listing.id).some((r) => r.slot_date === body.date && r.slot_time === body.time);
        if (taken) { db.exec('ROLLBACK'); return json(req, res, 409, { field: 'slot', error: 'Someone has just taken that time. Choose another.' }); }
        const info = q.insertViewing.run(listing.id, session.user.id, body.date, body.time, body.mode, message, now, now);
        db.exec('COMMIT');
        return json(req, res, 201, { viewing: viewOut(q.viewingById.get(Number(info.lastInsertRowid))) });
      } catch (err) { try { db.exec('ROLLBACK'); } catch { /* already closed */ } throw err; }
    }
    const cancelMatch = /^\/api\/viewings\/(\d+)\/cancel$/.exec(path);
    if (cancelMatch && method === 'POST') {
      const v = q.viewingById.get(Number(cancelMatch[1]));
      if (!v || v.user_id !== session.user.id) return json(req, res, 404, { error: 'Viewing not found.' });
      if (!['requested', 'confirmed'].includes(v.status)) return json(req, res, 409, { error: 'This viewing is already closed.' });
      q.setViewingStatus.run('cancelled', v.admin_note, Date.now(), v.id);
      return json(req, res, 200, { viewing: viewOut(q.viewingById.get(v.id)) });
    }

    if (path === '/api/me/feedback' && method === 'GET') {
      return json(req, res, 200, { feedback: q.myFeedback.all(session.user.id).map((f) => ({ rating: f.rating, comment: f.comment, at: new Date(f.created_at).toISOString() })) });
    }
    // ---------- admin (server-checked on every request) ----------
    if (path.startsWith('/api/admin/')) {
      if (session.user.is_admin !== 1) return json(req, res, 403, { error: 'This area is for NestMatch admins only.' });
      if (path === '/api/admin/overview' && method === 'GET') {
        const c = q.adminCounts.get(Date.now());
        const counts = Object.fromEntries(q.reportCounts.all().map((r) => [r.listing_id, r.n]));
        const reasons = {};
        q.reportReasons.all().forEach((r) => { (reasons[r.listing_id] ||= []).push({ reason: r.reason, n: r.n, last: new Date(r.last).toISOString() }); });
        const statuses = Object.fromEntries(q.statuses.all().map((r) => [r.listing_id, { status: r.status, note: r.note, at: new Date(r.updated_at).toISOString(), by: r.by_email || null }]));
        const listings = LISTINGS.map((l) => ({ id: l.id, reports: counts[l.id] || 0, reasons: reasons[l.id] || [], status: statuses[l.id] ? statuses[l.id] : { status: 'active', note: '', at: null, by: null } }));
        const feedback = q.feedbackAll.all().map((f) => ({ rating: f.rating, comment: f.comment, design: f.design || '', segment: f.segment || '', at: new Date(f.created_at).toISOString(), account: f.account === 1 }));
        const users = q.usersAll.all().map((u) => ({ email: u.email, name: u.name, createdAt: new Date(u.created_at).toISOString(), isAdmin: u.is_admin === 1, reports: u.reports, searched: u.searched > 0 }));
        const viewings = q.allViewings.all().map((v) => ({ ...viewOut(v), email: v.email, name: v.name }));
        const custom = customList();
        return json(req, res, 200, { custom, counts: { users: c.users, admins: c.admins, sessions: c.sessions, searches: c.searches, reports: c.reports, feedback: c.feedback, viewings: viewings.filter((v) => v.status === 'requested').length }, listings, feedback, users, viewings });
      }
      if (path === '/api/admin/viewing' && method === 'POST') {
        const body = await readBody(req, 2048);
        const v = q.viewingById.get(Number(body.id));
        if (!v) return json(req, res, 404, { error: 'Viewing not found.' });
        if (!['confirm', 'decline'].includes(body.action)) return json(req, res, 400, { error: 'Choose confirm or decline.' });
        if (v.status !== 'requested' && !(v.status === 'confirmed' && body.action === 'decline')) return json(req, res, 409, { error: `This viewing is already ${v.status}.` });
        const note = String(body.note ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 300);
        q.setViewingStatus.run(body.action === 'confirm' ? 'confirmed' : 'declined', note, Date.now(), v.id);
        return json(req, res, 200, { ok: true });
      }
      if (path === '/api/admin/listing' && method === 'POST') {
        const body = await readBody(req, 2048);
        if (!LISTING_IDS.has(body.listingId)) return json(req, res, 400, { error: 'Unknown listing.' });
        const note = String(body.note ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 200);
        if (body.action === 'pause' || body.action === 'restore') {
          q.setStatus.run(body.listingId, body.action === 'pause' ? 'paused' : 'active', note, session.user.id, Date.now());
          return json(req, res, 200, { ok: true });
        }
        if (body.action === 'clear-reports') {
          const r = q.clearReports.run(body.listingId);
          return json(req, res, 200, { ok: true, cleared: Number(r.changes) });
        }
        return json(req, res, 400, { error: 'Choose pause, restore or clear-reports.' });
      }
      // Add, edit or delete a home. Photos arrive as a data: URL, are checked by their bytes and kept in the database.
      if (path === '/api/admin/property' && method === 'POST') {
        const body = await readBody(req, 1024 * 1024);
        const now = Date.now();
        const existing = typeof body.id === 'string' ? q.customById.get(body.id) : null;
        if (body.action === 'delete') {
          if (!existing) return json(req, res, 404, { error: 'Only homes added here can be deleted.' });
          q.customDelete.run(existing.id); q.clearReports.run(existing.id); q.deleteStatus.run(existing.id); q.closeViewings.run(now, existing.id);
          syncCustom();
          return json(req, res, 200, { ok: true });
        }
        if (body.action !== 'create' && body.action !== 'update') return json(req, res, 400, { error: 'Choose create, update or delete.' });
        if (body.action === 'update' && !existing) return json(req, res, 404, { error: 'Only homes added here can be edited.' });
        const wantsUpload = body.property && body.property.photo === 'upload';
        let photo = null;
        if (body.photoData) {
          photo = parsePhoto(body.photoData);
          if (!photo) return json(req, res, 400, { field: 'photo', error: 'Use a JPEG, PNG or WebP photo under 700 KB.' });
        }
        const hasStoredPhoto = existing && existing.photo_type;
        if (wantsUpload && !photo && !hasStoredPhoto) return json(req, res, 400, { field: 'photo', error: 'Choose a photo to upload, or pick one from the library.' });
        const clean = cleanProperty(body.property || {});
        if (!clean.ok) return json(req, res, 400, { error: 'Check the highlighted fields.', fields: clean.errors });
        const stored = JSON.stringify({ ...clean.value, photo: wantsUpload ? 'upload' : clean.value.photo });
        let id;
        if (body.action === 'create') {
          const n = q.customNextSeq.get().n;
          if (FIRST_CUSTOM + n - 1 > 999) return json(req, res, 409, { error: 'The prototype holds up to 799 added homes.' });
          id = `nm-${FIRST_CUSTOM + n - 1}`;
          q.customInsert.run(id, stored, photo ? photo.bytes : null, photo ? photo.type : null, session.user.id, now, now);
        } else {
          id = existing.id;
          q.customUpdate.run(stored, now, id);
          if (photo) q.customSetPhoto.run(photo.bytes, photo.type, now, id);
          else if (!wantsUpload && hasStoredPhoto) q.customSetPhoto.run(null, null, now, id);
        }
        syncCustom();
        return json(req, res, body.action === 'create' ? 201 : 200, { ok: true, property: customOut(q.customById.get(id)) });
      }
      return json(req, res, 404, { error: 'Not found.' });
    }

    if (path === '/api/me' && method === 'DELETE') {
      const body = await readBody(req, 1024);
      const u = q.userByEmail.get(session.user.email);
      const got = await hashPassword(typeof body.password === 'string' ? body.password : '', u.pw_salt);
      if (!timingSafeEqual(Buffer.from(got, 'base64'), Buffer.from(u.pw_hash, 'base64'))) return json(req, res, 401, { error: 'Password is incorrect.' });
      q.deleteUser.run(u.id);
      return json(req, res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
    }

    return json(req, res, 404, { error: 'Not found.' });
  }

  // ---------- static files ----------
  async function serveStatic(req, res, pathname) {
    let p = pathname === '/' ? '/index.html' : pathname;
    if (!PUBLIC_FILES.has(p) && !p.startsWith('/assets/')) return notFound(req, res);
    const file = resolve(ROOT, `.${p}`);
    if (!file.startsWith(ROOT + sep)) return notFound(req, res);
    try {
      const st = await stat(file);
      if (!st.isFile()) return notFound(req, res);
      const type = MIME[extname(file)] || 'application/octet-stream';
      headers(req, res, { 'Content-Type': type, 'Cache-Control': /\.(png|svg|ico)$/.test(file) ? 'public, max-age=86400' : 'no-cache' });
      res.writeHead(200);
      if (req.method === 'HEAD') return res.end();
      res.end(await readFile(file));
    } catch { notFound(req, res); }
  }

  async function notFound(req, res) {
    headers(req, res, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.writeHead(404);
    try { res.end(await readFile(join(ROOT, '404.html'))); } catch { res.end('Not found'); }
  }

  const server = createServer(async (req, res) => {
    const t0 = Date.now();
    let pathname = '/';
    try {
      const u = new URL(req.url, 'http://localhost');
      try { pathname = decodeURIComponent(u.pathname); } catch { await notFound(req, res); return; }
      if (pathname.includes('\0') || pathname.includes('..')) { await notFound(req, res); return; }
      if (pathname.startsWith('/api/')) await api(req, res, pathname);
      else if (req.method === 'GET' || req.method === 'HEAD') await serveStatic(req, res, pathname);
      else json(req, res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, HEAD' });
    } catch (err) {
      if (err && err.status) json(req, res, err.status, { error: err.status === 413 ? 'Request too large.' : 'Request could not be read.' }, err.close ? { Connection: 'close' } : {});
      else {
        console.error(err);
        if (!res.headersSent) json(req, res, 500, { error: 'Something went wrong on our side. Try again.' });
      }
    } finally {
      if (log) console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - t0}ms`);
    }
  });
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.on('close', () => { clearInterval(sweeper); db.close(); });
  return { server, db };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8787);
  const { server } = createApp();
  server.listen(port, () => console.log(`NestMatch running at http://localhost:${port}`));
}
