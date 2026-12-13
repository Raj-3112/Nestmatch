import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planBudget, takeHomeFromGross, typicalExtras, cleanPlanner } from '../assets/js/core/budget.js';
import { checklist, keyDates, cleanMove, compareBills, ALL_KEYS, addMonths } from '../assets/js/core/move.js';
import { SAMPLE_PROFILE, costs } from '../assets/js/core/engine.js';
import { LISTINGS } from '../assets/js/data/listings.js';

const P = (o = {}) => ({ ...structuredClone(SAMPLE_PROFILE), ...o });
const SPEND = { food: 260, phone: 45, debt: 0, social: 200, other: 50, saving: 200 };

test('the £3,000 example: housing is capped at 40% of take-home pay', () => {
  const r = planBudget(SPEND, P({ income: 3000 }));
  assert.equal(r.ready, true);
  assert.equal(r.spend, 555);
  assert.equal(r.left, 3000 - 555 - 200);
  assert.equal(r.allIn, 1200);
  assert.equal(r.allInLimit, 'share');
  assert.equal(r.maxRent, r.allIn - r.extras.total);
  assert.equal(r.budget, 1200);
});

test('stretch allows 50%, and heavy spending makes what is left the limit', () => {
  assert.equal(planBudget({ ...SPEND, level: 'stretch' }, P({ income: 3000 })).allIn, 1500);
  const r = planBudget({ ...SPEND, other: 1300 }, P({ income: 3000 }));
  assert.equal(r.allInLimit, 'left');
  assert.equal(r.allIn, 3000 - 1805 - 200);
});

test('landlord check: yearly income must be 30 times the rent', () => {
  const r = planBudget({ gross: 30000, level: 'stretch' }, P({ income: 4000 }));
  assert.equal(r.landlordRent, 1000);
  assert.equal(r.rentLimit, 'landlord');
  assert.equal(r.maxRent, 1000);
  for (const a of r.areas) assert.ok(a.n > 0);
});

test('every home counted as fitting is within budget and passes the landlord check', () => {
  const p = P({ income: 3200 });
  const r = planBudget(SPEND, p);
  const manual = LISTINGS.filter((l) => !l.policyBlock && costs(l, p).total <= r.allIn && l.rent <= r.landlordRent).length;
  assert.equal(r.fits, manual);
});

test('take-home is estimated from salary when pay is missing', () => {
  assert.equal(takeHomeFromGross(0), 0);
  const th = takeHomeFromGross(36000);
  assert.ok(th > 2350 && th < 2550, `got ${th}`);
  assert.ok(takeHomeFromGross(130000) > takeHomeFromGross(60000));
  const r = planBudget({ gross: 36000 }, P({ income: '' }));
  assert.equal(r.takeHomeEstimated, true);
  assert.equal(r.takeHome, th);
  assert.equal(planBudget({}, P({ income: '' })).ready, false);
});

test('students pay no council tax in the typical extras', () => {
  assert.equal(typicalExtras(P({ type: 'student' })).council, 0);
  assert.ok(typicalExtras(P()).council > 0);
});

test('planner cleaning drops unknown keys and bad numbers', () => {
  const c = cleanPlanner({ food: '120', debt: -3, level: 'yolo', hack: 1 });
  assert.deepEqual(c, { gross: '', saving: '', level: 'comfortable', food: 120, phone: '', debt: '', social: '', other: '' });
});

test('moving checklist is tailored to where the renter is moving from', () => {
  const keys = (f) => checklist(f).flatMap((g) => g.items.map((i) => i.k));
  assert.ok(keys('abroad').includes('share'));
  assert.ok(keys('abroad').includes('bank'));
  assert.ok(!keys('london').includes('bank'));
  assert.ok(keys('london').includes('notice'));
  assert.ok(!keys('abroad').includes('notice'));
  assert.equal(checklist('uk').find((g) => g.id === 'new').title, 'New to London');
  assert.ok(!checklist('london').some((g) => g.id === 'new'));
  for (const f of ['abroad', 'uk', 'london']) for (const k of keys(f)) assert.ok(ALL_KEYS.includes(k));
});

test('key dates: deposit protection 30 days after payment, decision 2 months before the end', () => {
  const d = keyDates('2027-01-15', 12, '2027-01-15');
  const at = (t) => d.find((x) => x.title === t).at;
  assert.equal(at('Move-in day'), '2027-01-15');
  assert.equal(at('Deposit must be protected'), '2027-02-14');
  assert.equal(at('Common break clause date'), '2027-07-15');
  assert.equal(at('Decide: stay or move'), '2027-11-15');
  assert.equal(at('Tenancy ends'), '2028-01-15');
  assert.ok(!keyDates('2027-01-15', 6).some((x) => x.title === 'Common break clause date'));
  assert.deepEqual(keyDates('not a date', 12), []);
});

test('move data is cleaned and bills are compared with the estimate', () => {
  const m = cleanMove({ home: 'nm-101', start: '2027-02-29', months: 7, done: ['bank', 'bank', 'x'], actual: { energy: '120' } });
  assert.equal(m.start, ''); assert.equal(m.months, 12); assert.deepEqual(m.done, ['bank']); assert.equal(m.actual.energy, 120);
  const r = compareBills({ rent: 1000, energy: 80, water: 32, broadband: 28, council: 0, travel: 100 }, { rent: 1000, energy: 120, council: 90, water: '', broadband: '', travel: '' });
  assert.equal(r.entered, 3);
  assert.equal(r.diff, 40 + 90);
  assert.equal(r.tips.length, 2);
});


test('addMonths keeps month-end dates in range', () => {
  const d = (s) => new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10);
  assert.equal(addMonths(new Date('2026-08-31T00:00:00Z'), 6).toISOString().slice(0, 10), '2027-02-28');
  assert.equal(addMonths(new Date('2027-08-31T00:00:00Z'), 6).toISOString().slice(0, 10), '2028-02-29');
  assert.equal(addMonths(new Date('2026-01-31T00:00:00Z'), 1).toISOString().slice(0, 10), '2026-02-28');
  assert.equal(addMonths(new Date('2026-03-15T00:00:00Z'), 12).toISOString().slice(0, 10), d('2027-03-15'));
});

test('deposit deadline runs from the date the deposit was paid', () => {
  const withPaid = keyDates('2026-09-01', 12, '2026-08-10');
  const dep = withPaid.find((x) => /protected/.test(x.title));
  assert.equal(dep.at, '2026-09-09');
  const noPaid = keyDates('2026-09-01', 12);
  const chk = noPaid.find((x) => /deposit/i.test(x.title));
  assert.equal(chk.at, '2026-09-01');
  assert.match(chk.text, /receiving it/);
  const end = keyDates('2026-08-31', 6).find((x) => x.title === 'Tenancy ends');
  assert.equal(end.at, '2027-02-28');
});

test('cleanMove keeps a valid deposit date and drops a bad one', () => {
  assert.equal(cleanMove({ paid: '2026-08-10' }).paid, '2026-08-10');
  assert.equal(cleanMove({ paid: '2026-02-30' }).paid, '');
});

import { rankAll as rankAllForScam, trust as trustOf } from '../assets/js/core/engine.js';
import { LISTINGS as ALL_LISTINGS } from '../assets/js/data/listings.js';

test('scam-flagged homes are shown even when the budget or pets would hide them', () => {
  const scam = ALL_LISTINGS.find((l) => trustOf(l).level === 'high' && !l.policyBlock);
  assert.ok(scam, 'sample data has a scam-flagged listing');
  const tight = { ...SAMPLE_PROFILE, budget: 700, pet: true, deal: { ...SAMPLE_PROFILE.deal, hardBudget: true } };
  const R = rankAllForScam(tight);
  assert.ok(R.risky.some((r) => r.l.id === scam.id));
  assert.ok(!R.hidden.some((r) => r.l.id === scam.id));
  assert.ok(!R.ranked.some((r) => r.l.id === scam.id));
});

test('budget planner never counts scam-flagged homes as a fit', () => {
  const r = planBudget({ ...cleanPlanner({}), level: 'stretch' }, { ...SAMPLE_PROFILE, income: 5000 });
  assert.ok(r.total < ALL_LISTINGS.filter((l) => !l.policyBlock).length);
});
