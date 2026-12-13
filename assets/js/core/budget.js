// "What can I afford?" budget planner. Pure functions only, shared by the app, the server and the tests.
//
// It answers the question from the DTI pitch feedback: if someone earns £3,000 a month, how much can they
// actually spend on a home once bills and everyday costs are paid, and will a landlord accept them?
//
// Three limits, and the lowest one wins:
//   1. What is left:   take-home pay - everyday spending - monthly saving goal
//   2. A safe share:   housing all-in at most 40% of take-home pay (the same line NestMatch warns at),
//                      or 50% if the renter chooses "stretch" (where NestMatch's affordability score drops further)
//   3. Landlord check: most agents want yearly gross income of at least 30 x the monthly rent
// Bills, council tax and travel are then taken off the all-in figure to give a maximum rent.

import { LISTINGS } from '../data/listings.js';
import { costs, trust } from './engine.js';

export const HOUSING_SHARE = { comfortable: 0.4, stretch: 0.5 };
export const LANDLORD_MULTIPLE = 30;
export const SPEND_FIELDS = [
  ['food', 'Food and household shopping', 'Groceries, toiletries, cleaning'],
  ['phone', 'Phone and subscriptions', 'Mobile, streaming, gym'],
  ['debt', 'Debt and loan repayments', 'Credit cards, car, buy-now-pay-later'],
  ['social', 'Going out and personal', 'Eating out, clothes, hobbies'],
  ['other', 'Anything else each month', 'Childcare, family, insurance'],
];
// Typical monthly figures for a single renter in London, offered as a starting point only.
export const SPEND_TYPICAL = { food: 260, phone: 45, debt: 0, social: 200, other: 50 };

const money = (v, hi) => { if (v === '' || v === null || v === undefined) return ''; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= hi ? Math.round(n) : ''; };
const n0 = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? 0 : Number(v));

// Planner answers saved with the account. Unknown keys are dropped.
export function cleanPlanner(p) {
  const src = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  const out = { gross: money(src.gross, 500000), saving: money(src.saving, 20000), level: src.level === 'stretch' ? 'stretch' : 'comfortable' };
  for (const [k] of SPEND_FIELDS) out[k] = money(src[k], 20000);
  return out;
}

// Rough yearly take-home for an employee in England (income tax and National Insurance only;
// no pension, student loan or tax code changes). Thresholds frozen at 2025/26 levels.
export function takeHomeFromGross(annual) {
  const g = n0(annual);
  if (g <= 0) return 0;
  const allowance = Math.max(0, 12570 - Math.max(0, g - 100000) / 2);
  const taxable = Math.max(0, g - allowance);
  const basic = Math.min(taxable, 37700);
  const higher = Math.min(Math.max(0, taxable - 37700), 125140 - 37700);
  const additional = Math.max(0, taxable - basic - higher);
  const tax = basic * 0.2 + higher * 0.4 + additional * 0.45;
  const ni = Math.max(0, Math.min(g, 50270) - 12570) * 0.08 + Math.max(0, g - 50270) * 0.02;
  return Math.round((g - tax - ni) / 12);
}

const median = (arr) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

// Typical bills, council tax and travel on top of rent for this renter, taken from the real listings.
export function typicalExtras(profile, listings = LISTINGS) {
  const pool = listings.filter((l) => !l.policyBlock && !l.bills);
  const cs = pool.map((l) => costs(l, profile));
  const pick = (k) => median(cs.map((c) => c[k]));
  const parts = { energy: pick('energy'), water: pick('water'), broadband: pick('broadband'), council: pick('council'), travel: pick('travel') };
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

export function planBudget(planner, profile, listings = LISTINGS) {
  const pl = cleanPlanner(planner);
  const grossGiven = pl.gross !== '' && pl.gross > 0;
  const takeHomeGiven = profile.income !== '' && Number(profile.income) > 0;
  const takeHome = takeHomeGiven ? Number(profile.income) : grossGiven ? takeHomeFromGross(pl.gross) : 0;
  if (!takeHome) return { ready: false };

  const spend = SPEND_FIELDS.reduce((a, [k]) => a + n0(pl[k]), 0);
  const saving = n0(pl.saving);
  const left = takeHome - spend - saving;
  const share = Math.round(takeHome * HOUSING_SHARE[pl.level]);
  const shares = { comfortable: Math.round(takeHome * HOUSING_SHARE.comfortable), stretch: Math.round(takeHome * HOUSING_SHARE.stretch) };
  const allIn = Math.max(0, Math.min(left, share));
  const allInLimit = left <= share ? 'left' : 'share';

  const yearly = grossGiven ? pl.gross : takeHome * 12;
  const landlordRent = Math.floor(yearly / LANDLORD_MULTIPLE);
  const extras = typicalExtras(profile, listings);
  const rentFromBudget = Math.max(0, allIn - extras.total);
  const maxRent = Math.min(rentFromBudget, landlordRent);
  const rentLimit = rentFromBudget <= landlordRent ? 'budget' : 'landlord';

  // Which real homes fit both the all-in budget and the landlord check.
  const pool = listings.filter((l) => !l.policyBlock && trust(l).level !== 'high');
  const fits = []; const guarantor = [];
  for (const l of pool) {
    const c = costs(l, profile);
    if (c.total > allIn) continue;
    if (l.rent <= landlordRent) fits.push({ l, c }); else guarantor.push({ l, c });
  }
  const byArea = {};
  for (const { l, c } of fits) {
    const a = byArea[l.area] || (byArea[l.area] = { area: l.area, n: 0, cheapest: c.total, kinds: new Set() });
    a.n += 1; a.cheapest = Math.min(a.cheapest, c.total); a.kinds.add(l.kind);
  }
  const areas = Object.values(byArea).map((a) => ({ ...a, kinds: [...a.kinds] })).sort((x, y) => y.n - x.n || x.cheapest - y.cheapest);

  return {
    ready: true,
    takeHome, takeHomeEstimated: !takeHomeGiven, grossGiven, yearly,
    level: pl.level, spend, saving, left, share, shares, allIn, allInLimit,
    extras, rentFromBudget, landlordRent, maxRent, rentLimit,
    fits: fits.length, guarantor: guarantor.length, total: pool.length, areas,
    // The value that goes into the matching budget slider (600 to 4000, in steps of 50).
    budget: Math.min(4000, Math.max(600, Math.floor(allIn / 50) * 50)),
    tight: allIn < 900,
  };
}
