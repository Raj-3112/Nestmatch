// Browser client for the NestMatch API. Session lives in an httpOnly cookie the page cannot read;
// the CSRF token comes back in JSON and is sent as a header on every change.

let csrf = '';
let online = null;

async function call(method, url, body) {
  const opts = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.headers['X-NM-CSRF'] = csrf || 'anon';
    opts.body = JSON.stringify(body || {});
  }
  let res;
  try { res = await fetch(url, opts); } catch { return { ok: false, status: 0, error: 'Could not reach NestMatch. Check your connection and try again.' }; }
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (data.csrf) csrf = data.csrf;
  return { ok: res.ok, status: res.status, ...data };
}

// Is the API running? Static hosting (no server) puts the app into offline mode.
export async function available() {
  if (online !== null) return online;
  try {
    const r = await fetch('api/health', { credentials: 'same-origin' });
    online = r.ok && (r.headers.get('content-type') || '').includes('application/json');
  } catch { online = false; }
  return online;
}

export const me = () => call('GET', 'api/auth/me');
export const signUp = (b) => call('POST', 'api/auth/signup', b);
export const signIn = (b) => call('POST', 'api/auth/signin', b);
export async function signOut() { const r = await call('POST', 'api/auth/signout', {}); csrf = ''; return r; }
export async function deleteAccount(password) { const r = await call('DELETE', 'api/me', { password }); if (r.ok) csrf = ''; return r; }
export const loadData = () => call('GET', 'api/me/data');
export const saveData = (data) => call('PUT', 'api/me/data', { data });
export const reports = () => call('GET', 'api/reports');
export const report = (listingId, reason) => call('POST', 'api/reports', { listingId, reason });
export const feedback = (rating, comment, design = '', segment = '') => call('POST', 'api/feedback', { rating, comment, design, segment });
export const myFeedback = () => call('GET', 'api/me/feedback');
export const adminOverview = () => call('GET', 'api/admin/overview');
export const adminListing = (listingId, action, note = '') => call('POST', 'api/admin/listing', { listingId, action, note });
export const viewingSlots = (listingId) => call('GET', `api/viewings/slots?listingId=${encodeURIComponent(listingId)}`);
export const myViewings = () => call('GET', 'api/me/viewings');
export const requestViewing = (b) => call('POST', 'api/viewings', b);
export const cancelViewing = (id) => call('POST', `api/viewings/${Number(id)}/cancel`, {});
export const adminProperty = (b) => call('POST', 'api/admin/property', b);
export const adminViewing = (id, action, note = '') => call('POST', 'api/admin/viewing', { id, action, note });
