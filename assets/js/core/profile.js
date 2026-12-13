// Strict profile cleaning, shared by the browser (when loading saved data) and the server
// (before storing it). Unknown keys are dropped; every value is coerced to its expected type and range.

import { PRIORITIES, DESTINATIONS, MODES, MONTHS } from '../data/listings.js';
import { DEFAULT_PROFILE } from './engine.js';
import { cleanName } from './validation.js';

const oneOf = (v, allowed, dflt) => (allowed.includes(v) ? v : dflt);
const intIn = (v, lo, hi, dflt) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt; };
const optMoney = (v, hi) => { if (v === '' || v === null || v === undefined) return ''; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= hi ? Math.round(n) : ''; };
const DEAL_KEYS = Object.keys(DEFAULT_PROFILE.deal);

export function cleanProfile(p) {
  const d = DEFAULT_PROFILE;
  const src = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  const deal = {};
  for (const k of DEAL_KEYS) deal[k] = typeof src.deal?.[k] === 'boolean' ? src.deal[k] : d.deal[k];
  const pr = Array.isArray(src.priorities) ? src.priorities.filter((k, i, a) => k in PRIORITIES && a.indexOf(k) === i).slice(0, 3) : [];
  return {
    name: cleanName(src.name),
    type: oneOf(src.type, ['student', 'graduate', 'professional', 'relocating'], d.type),
    from: oneOf(src.from, ['abroad', 'uk', 'london'], d.from),
    household: oneOf(src.household, ['solo', 'couple'], d.household),
    pet: typeof src.pet === 'boolean' ? src.pet : d.pet,
    moveIn: intIn(src.moveIn, 0, MONTHS.length - 1, d.moveIn),
    income: optMoney(src.income, 20000),
    budget: intIn(src.budget, 600, 4000, d.budget),
    savings: optMoney(src.savings, 100000),
    dest: oneOf(src.dest, Object.keys(DESTINATIONS), d.dest),
    mode: oneOf(src.mode, Object.keys(MODES), d.mode),
    days: intIn(src.days, 1, 7, d.days),
    maxCommute: intIn(src.maxCommute, 10, 75, d.maxCommute),
    priorities: pr,
    furnished: oneOf(src.furnished, ['yes', 'no', 'either'], d.furnished),
    deal,
  };
}
