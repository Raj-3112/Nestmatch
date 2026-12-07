# Security audit: NestMatch (authentication, backend, database)

Audited 4 December 2026. Evidence: `npm test` (40 automated tests, all passing, 20 of them against the running server), manual browser testing, and code review of `server/`, `assets/js/core/` and the views.

## Architecture

- **Server:** Node.js built-in `http` module. **No third-party dependencies**, so there is no npm supply-chain risk and nothing for `npm audit` to report.
- **Database:** SQLite through Node's built-in `node:sqlite`, file at `data/nestmatch.db` (git-ignored). Tables: `users`, `sessions`, `user_data`, `reports`, `feedback`, `login_attempts`. Foreign keys with `ON DELETE CASCADE`.
- **Front end:** static HTML, CSS and ES modules served by the same server (same origin, so no CORS).

## Authentication

| Control | Implementation | Tested |
|---|---|---|
| Password hashing | scrypt (N=2^15, r=8, p=1, 64-byte key) with a 16-byte random salt per user; passwords are NFKC-normalised | ✅ hash stored, never plain text |
| Password policy | 10–128 characters, blocks common passwords and passwords containing the email name, live strength meter | ✅ |
| Constant-time comparison | `crypto.timingSafeEqual` for password hashes and CSRF tokens | code review |
| User enumeration on sign-in | Same error for unknown email and wrong password; a hash is computed even for unknown emails so timing matches | ✅ |
| Brute force | Per-email lockout after 5 failures (1 min, doubling, capped at 1 hour) and 20 auth requests per IP per minute | ✅ both |
| Sessions | 256-bit random token in an `HttpOnly`, `SameSite=Lax` cookie; only its SHA-256 hash is stored, so a database leak does not leak live sessions | ✅ cookie not readable by JS |
| Session lifetime | 30 minutes idle, 7 days absolute; expired rows purged every minute | ✅ idle expiry |
| Session fixation | A new token is issued on every sign-in and sign-up | code review |
| Sign-out | Deletes the session row on the server and clears the cookie | ✅ |
| Production cookies | With `TRUST_PROXY=1` behind HTTPS the cookie becomes `__Host-nm_sid` with `Secure`, and HSTS is sent | code review |
| Account deletion | Requires the current password; deletes user, sessions, saved data and reports | ✅ |

## Request handling

| Risk | Control | Tested |
|---|---|---|
| CSRF | Every state-changing request must send `X-NM-CSRF` (cross-site pages cannot add custom headers without a CORS preflight, which is never approved). Signed-in requests must match the session's own token. `Origin` must match the host when present. JSON content type required. | ✅ missing header, wrong token and foreign origin all get 403 |
| SQL injection | Prepared statements only; no string-built SQL | ✅ injection strings treated as data |
| XSS | All user text is escaped before rendering; strict CSP `script-src 'self'` with no inline scripts; `textContent` for raw data | ✅ HTML in a name renders as text |
| Stored data tampering | Saved data is rebuilt from an allow-list: profile fields are type- and range-checked (`cleanProfile`), weights clamped 0–10, shortlist limited to real listing IDs, unknown keys dropped | ✅ |
| Path traversal | Only named files and `/assets/` are served; paths are resolved and must stay inside the project; `..`, null bytes and bad encodings return 404 | ✅ `/server/`, `/data/`, `package.json`, encoded `../` all 404 |
| Oversized bodies / slow clients | Body limits (2–64 KB per route), 413 response; very large uploads are cut off early; header timeout 15 s, request timeout 30 s | ✅ |
| Abuse of reports | Reports need an account, one per user per listing, fixed reason list, 10 per hour | ✅ |
| Rate limiting | 300 API requests per IP per minute, plus the auth, report and feedback limits above | ✅ |
| Error leakage | Generic error messages to clients; stack traces only in server logs; logs record method, path, status and time, never bodies or emails | code review |

## Security headers (every response)

`Content-Security-Policy` (default-src 'self', no inline script, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment, USB off), `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: no-store` on API responses, HSTS when served over HTTPS. A `_headers` file applies the same set on Netlify or Cloudflare Pages when hosted statically.

## Privacy

- Guests: answers stay in `sessionStorage` and are gone when the tab closes.
- Accounts: answers are stored server-side; users can view all stored data ("Show my data") and delete their account.
- No analytics, advertising or tracking cookies. One strictly necessary session cookie.
- Matching never uses protected characteristics; "No DSS" listings are removed.

## Known limitations (acceptable for a prototype, fix before going live)

1. **No email verification or password reset.** A live service needs both (signed, single-use, short-lived tokens sent by email).
2. **Sign-up reveals whether an email is registered** (409 "account already exists"). Common trade-off for usability; rate limiting reduces the risk. A live service could send a "you already have an account" email instead.
3. **Rate limits are in memory**, so they reset on restart and do not work across several server instances. Use Redis or the database for a multi-instance deployment.
4. **SQLite suits one server.** For scale, move to Postgres (the SQL is standard and uses prepared statements, so the change is contained in `server/db.js` and the query list).
5. **No multi-factor authentication.** Add TOTP or passkeys for a live service.
6. **The database file is not encrypted at rest.** Rely on the host's disk encryption, and restrict file permissions.
7. **Google Fonts** is the only third-party request. Self-hosting the fonts would remove it.

---

## Re-audit after the redesign (4 December 2026)

New since the first audit: admin page and API, NestBot chat API (optional Claude via the official SDK), London data, 32 listings. Evidence: `npm test` (58 tests, all passing) plus live requests against the running server.

| Check | Result |
|---|---|
| Security headers on every route (pages, API, assets, 404) | ✅ CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP on all 7 routes tested |
| Private files over HTTP (`server/demo-account.json`, `data/nestmatch.db`, `server/*.js`, `package*.json`, `node_modules/`, `tests/`, `docs/`, `.claude/`, encoded `../`) | ✅ all 14 return 404 |
| Admin API without a session / without CSRF header | ✅ 401 / 403 |
| Admin API as a renter | ✅ 403 (automated test) |
| Admin output | ✅ no password hashes or salts (automated test) |
| CORS | ✅ no `Access-Control-*` headers, so other sites cannot read API responses |
| Session cookie | ✅ `HttpOnly; SameSite=Lax; Path=/`, plus `Secure` and `__Host-` prefix behind HTTPS |
| Dependencies | ✅ `npm audit`: 0 vulnerabilities (`@anthropic-ai/sdk` 1.17.0 and 6 sub-packages) |
| XSS review | ✅ every `innerHTML` either inserts fixed markup or escapes user and API text; chat replies are escaped before formatting (automated injection test) |
| Chat API | ✅ CSRF header required, 20 messages a minute per IP, 1,500 characters per message, last 12 turns only, profile cleaned before use |
| CSP violations in the browser | ✅ none on any page |

**Fixed in this pass:** `HEAD` requests to the API returned 401; they now behave like `GET`.

**Demo credentials:** `server/demo-account.json` holds test-only passwords for the local demo accounts and is never served over HTTP. The PDF user guide includes them, so share the PDF only with people who should be able to sign in. Change both passwords (edit the file, then `npm run seed`) before any public deployment.

**Open items (unchanged):** email verification and password reset, MFA, shared rate limits for multi-instance hosting, Postgres for scale, encrypted disk at rest.
