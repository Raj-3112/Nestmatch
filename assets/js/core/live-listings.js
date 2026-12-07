// Loads homes added on the admin page and merges them into LISTINGS before any page renders.
// Imported first by every page script; top-level await holds the page until this finishes
// (at most 3 seconds). With no server (static hosting) only the built-in homes show.
import { setCustomListings } from './property.js';

if (typeof location !== 'undefined' && location.protocol.startsWith('http')) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const r = await fetch('api/listings', { credentials: 'same-origin', cache: 'no-cache', signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) setCustomListings((await r.json()).custom);
  } catch { /* offline or static hosting: built-in homes only */ }
  clearTimeout(timer);
}
