// Safe wrappers around Web Storage. Storage can be blocked (private mode, strict settings),
// so every call is guarded and the app keeps working in memory.

const memory = { local: new Map(), session: new Map() };

function area(kind) {
  try {
    const s = kind === 'session' ? window.sessionStorage : window.localStorage;
    const probe = '__nm_probe__';
    s.setItem(probe, '1'); s.removeItem(probe);
    return s;
  } catch { return null; }
}

export function read(key, fallback = null, kind = 'local') {
  try {
    const s = area(kind);
    const raw = s ? s.getItem(key) : memory[kind].get(key);
    if (raw === null || raw === undefined) return fallback;
    return JSON.parse(raw);
  } catch { return fallback; }
}

export function write(key, value, kind = 'local') {
  const raw = JSON.stringify(value);
  try {
    const s = area(kind);
    if (s) s.setItem(key, raw); else memory[kind].set(key, raw);
    return true;
  } catch { memory[kind].set(key, raw); return false; }
}

export function remove(key, kind = 'local') {
  try { const s = area(kind); if (s) s.removeItem(key); } catch { /* ignore */ }
  memory[kind].delete(key);
}
