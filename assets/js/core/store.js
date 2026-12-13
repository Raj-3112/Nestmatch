// App state.
// Guests: answers live in sessionStorage and are cleared when the tab closes.
// Signed in: answers are saved to the NestMatch server (SQLite) and cached for this tab.

import { read, write, remove } from './storage.js';
import { DEFAULT_PROFILE, DEFAULT_WEIGHTS } from './engine.js';
import * as api from './api.js';
import { cleanProfile } from './profile.js';
import { cleanPlanner } from './budget.js';
import { cleanMove } from './move.js';

const GUEST = 'nm.guest';
export const MAX_SHORTLIST = 3;

const fresh = () => ({
  consent: false, done: false,
  profile: structuredClone(DEFAULT_PROFILE),
  weights: { ...DEFAULT_WEIGHTS },
  shortlist: [], checks: {},
  planner: cleanPlanner({}), move: cleanMove({}),
  // Offline mode only (no server): local reports and feedback.
  localReports: {}, feedback: [],
});

// Merge saved data over defaults so older saves gain new fields safely.
export function hydrate(saved) {
  const base = fresh();
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base, ...saved,
    consent: saved.consent === true,
    done: saved.done === true,
    profile: cleanProfile(saved.profile),
    weights: Object.fromEntries(Object.entries(base.weights).map(([k, v]) => { const n = Number(saved.weights?.[k]); return [k, Number.isFinite(n) ? Math.min(10, Math.max(0, Math.round(n))) : v]; })),
    shortlist: Array.isArray(saved.shortlist) ? saved.shortlist.filter((id) => typeof id === 'string' && /^nm-\d{3}$/.test(id)).slice(0, MAX_SHORTLIST) : [],
    checks: saved.checks && typeof saved.checks === 'object' ? saved.checks : {},
    planner: cleanPlanner(saved.planner),
    move: cleanMove(saved.move),
  };
}

export const state = {
  data: fresh(),
  user: null,            // { email, name } when signed in
  online: false,         // API reachable
  community: {},         // listingId -> report count from all renters
  myReports: [],         // listing ids this user reported
  paused: [],            // listing ids paused by an admin
  viewings: [],          // the signed-in user's viewing requests
};

export async function load() {
  state.online = await api.available();
  if (state.online) {
    const r = await api.me();
    state.user = r.ok && r.user ? r.user : null;
    await refreshReports();
  }
  if (state.user) {
    const v = await api.myViewings(); state.viewings = v.ok ? v.viewings : [];
    const cached = read(`nm.cache.${state.user.email}`, null, 'session');
    const r = await api.loadData();
    state.data = hydrate(r.ok && r.data ? r.data : cached);
  } else {
    state.data = hydrate(read(GUEST, null, 'session'));
  }
  return state;
}

export async function refreshReports() {
  if (!state.online) return;
  const r = await api.reports();
  if (r.ok) { state.community = r.counts || {}; state.myReports = r.mine || []; state.paused = Array.isArray(r.paused) ? r.paused : []; }
}

// Report counts used for ranking: community counts when online, local ones offline.
export function reportCounts() {
  return state.online ? state.community : state.data.localReports;
}

let syncTimer;
export function save() {
  if (state.user) {
    write(`nm.cache.${state.user.email}`, state.data, 'session');
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      const r = await api.saveData(state.data);
      if (r.status === 401) window.dispatchEvent(new CustomEvent('nm:session-lost'));
    }, 400);
  } else {
    write(GUEST, state.data, 'session');
  }
}

// After sign-in: restore the account's saved answers if it has some, otherwise keep this guest session's.
export async function adoptUser(user) {
  state.user = user;
  const guest = hydrate(read(GUEST, null, 'session'));
  const r = await api.loadData();
  let outcome;
  if (r.ok && r.data && r.data.done) { state.data = hydrate(r.data); outcome = 'restored'; }
  else { state.data = guest; outcome = 'moved'; await api.saveData(state.data); }
  remove(GUEST, 'session');
  write(`nm.cache.${user.email}`, state.data, 'session');
  const v = await api.myViewings(); state.viewings = v.ok ? v.viewings : [];
  await refreshReports();
  return outcome;
}

export function signedOut() {
  if (state.user) remove(`nm.cache.${state.user.email}`, 'session');
  state.user = null;
  state.viewings = [];
  state.myReports = [];
  state.data = fresh();
}

export function resetGuest() {
  remove(GUEST, 'session');
  state.data = fresh();
}

export function exportData() {
  return JSON.stringify({ account: state.user ? state.user.email : 'guest', ...state.data }, null, 2);
}
