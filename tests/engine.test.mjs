import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  costs, trust, affordScore, commuteScore, lifestyleScore, fitScore, evaluate, rankAll,
  hiddenReasons, needsGuarantor, travelCost, commuteMinutes, SAMPLE_PROFILE, DEFAULT_PROFILE, DEFAULT_WEIGHTS,
} from '../assets/js/core/engine.js';
import { LISTINGS } from '../assets/js/data/listings.js';

const byId = (id) => LISTINGS.find((l) => l.id === id);
const P = (o = {}) => ({ ...structuredClone(SAMPLE_PROFILE), ...o });

test('all-in cost adds bills, council tax and fares to rent', () => {
  const c = costs(byId('nm-101'), P());
  // 1,550 rent + 64 energy (EPC C x 0.8) + 32 water + 28 broadband + 91 council (B, 25% off) + 126 Tube fares (5 days, under the zone 1 cap)
  assert.equal(c.energy, 64);
  assert.equal(c.council, 91);
  assert.equal(c.travel, 126);
  assert.equal(c.total, 1550 + 64 + 32 + 28 + 91 + 126);
});

test('students pay no council tax', () => {
  assert.equal(costs(byId('nm-101'), P({ type: 'student' })).council, 0);
});

test('bills-included rooms add no utility costs', () => {
  const c = costs(byId('nm-103'), P());
  assert.equal(c.energy + c.water + c.broadband + c.council, 0);
});

test('deposit is 5 weeks of rent and holding deposit 1 week', () => {
  const c = costs(byId('nm-101'), P());
  assert.equal(c.holding, Math.round((1550 * 12) / 52));
  assert.equal(c.deposit, Math.round(((1550 * 12) / 52) * 5));
});

test('fares are capped by zone and zero for cycling or remote work', () => {
  const z1 = byId('nm-101'); const z4 = byId('nm-111');
  assert.equal(travelCost(z1, P({ days: 5 })), 126);
  assert.equal(travelCost(z1, P({ days: 7 })), 170, 'zone 1 monthly cap');
  assert.equal(travelCost(z4, P({ days: 7 })), 176, 'zone 4 cap is higher than the fares');
  assert.equal(travelCost(z1, P({ days: 1 })), Math.round(1 * (52 / 12) * 2 * 2.9));
  assert.equal(travelCost(z1, P({ mode: 'cycle' })), 0);
  assert.equal(travelCost(z1, P({ dest: 'none' })), 0);
});

test('commute minutes change by mode', () => {
  const l = byId('nm-104'); // Clapham: 20 min to Bank
  assert.equal(commuteMinutes(l, P()), 20);
  assert.equal(commuteMinutes(l, P({ mode: 'walk' })), 48);
  assert.equal(commuteMinutes(l, P({ dest: 'none' })), 0);
});

test('affordability score bands', () => {
  assert.equal(affordScore(850, P({ budget: 1000, income: '' })).score, 100);
  assert.equal(affordScore(1000, P({ budget: 1000, income: '' })).score, 70);
  assert.equal(affordScore(1150, P({ budget: 1000, income: '' })).score, 0);
  const s = affordScore(1100, P({ budget: 1200, income: 2000 }));
  assert.equal(s.stress.lvl, 'high');
});

test('commute score falls to zero at 1.5x the limit', () => {
  assert.equal(commuteScore(0, P()), 100);
  assert.equal(commuteScore(30, P({ maxCommute: 30 })), 70);
  assert.equal(commuteScore(45, P({ maxCommute: 30 })), 0);
  assert.equal(commuteScore(99, P({ dest: 'none' })), 100);
});

test('lifestyle weights the first priority most', () => {
  const l = byId('nm-110'); // Greenwich: green, quiet, lighting (+ parking)
  const r = lifestyleScore(l, P({ priorities: ['quiet', 'shops', 'green'] }));
  assert.equal(r.score, Math.round((4 / 6) * 100));
  assert.deepEqual(r.matched, ['quiet', 'green']);
});

test('fit penalises unfurnished homes when furniture is needed', () => {
  assert.equal(fitScore(byId('nm-104'), P({ furnished: 'yes' })).score, 70);
  assert.equal(fitScore(byId('nm-104'), P({ furnished: 'either' })).score, 100);
});

test('scam signals mark a listing high risk', () => {
  const t = trust(byId('nm-108'));
  assert.equal(t.level, 'high');
  assert.ok(t.flags.some((f) => f.text.includes('below the local average')));
  assert.ok(t.flags.some((f) => f.text.includes('1 week') || f.why.includes('1 week')));
});

test('three reports pause a listing', () => {
  const t = trust(byId('nm-101'), 3);
  assert.equal(t.level, 'high');
  assert.equal(trust(byId('nm-101')).level, 'low');
});

test('discriminatory listings are always hidden', () => {
  const r = hiddenReasons(byId('nm-114'), P(), costs(byId('nm-114'), P()));
  assert.ok(r[0].includes('No DSS'));
});

test('pets and couples rules hide unsuitable homes', () => {
  const p = P({ pet: true });
  assert.ok(hiddenReasons(byId('nm-101'), p, costs(byId('nm-101'), p)).includes('Does not allow pets'));
  const c = P({ household: 'couple' });
  assert.ok(hiddenReasons(byId('nm-103'), c, costs(byId('nm-103'), c)).includes('Room is let to one person only'));
});

test('ranking: sample renter sees ranked, risky and hidden groups', () => {
  const r = rankAll(P());
  assert.equal(r.total, LISTINGS.length);
  assert.equal(r.ranked.length + r.risky.length + r.hidden.length, LISTINGS.length);
  assert.ok(r.risky.some((x) => x.l.id === 'nm-108'));
  assert.ok(r.hidden.some((x) => x.l.id === 'nm-114'));
  for (let i = 1; i < r.ranked.length; i++) assert.ok(r.ranked[i - 1].score >= r.ranked[i].score);
});

test('weights change the order', () => {
  const a = rankAll(P(), { afford: 10, commute: 0, life: 0, fit: 0 }).ranked.map((x) => x.l.id);
  const b = rankAll(P(), { afford: 0, commute: 10, life: 0, fit: 0 }).ranked.map((x) => x.l.id);
  assert.notDeepEqual(a, b);
});

test('all-zero weights fall back to an equal average', () => {
  const r = evaluate(byId('nm-101'), P(), { afford: 0, commute: 0, life: 0, fit: 0 });
  assert.ok(Number.isFinite(r.score));
});

test('scores stay within 0 to 100 for every listing and profile variant', () => {
  const variants = [P(), P({ budget: 400 }), P({ budget: 2000, income: 800 }), P({ household: 'couple', pet: true }), structuredClone(DEFAULT_PROFILE)];
  for (const v of variants) for (const l of LISTINGS) {
    const r = evaluate(l, v, DEFAULT_WEIGHTS);
    assert.ok(r.score >= 0 && r.score <= 100, `${l.id} ${r.score}`);
  }
});

test('guarantor check uses 30x monthly rent', () => {
  assert.equal(needsGuarantor(1000, 2400), true); // 28,800 < 30,000
  assert.equal(needsGuarantor(900, 2400), false);
  assert.equal(needsGuarantor(900, ''), null);
});

test('cleanProfile drops unknown keys and coerces every field', async () => {
  const { cleanProfile } = await import('../assets/js/core/profile.js');
  const p = cleanProfile({ name: '<img src=x>', budget: '9999', maxCommute: '<b>', days: -3, type: 'admin', priorities: ['quiet', 'quiet', 'hack', 'green', 'shops', 'gym'], deal: { epc: 'yes', bills: true }, evil: 1 });
  assert.equal(p.name, 'img src=x');
  assert.equal(p.budget, 4000);
  assert.equal(p.maxCommute, 40);
  assert.equal(p.days, 1);
  assert.equal(p.type, 'graduate');
  assert.deepEqual(p.priorities, ['quiet', 'green', 'shops']);
  assert.equal(p.deal.epc, false);
  assert.equal(p.deal.bills, true);
  assert.equal(p.evil, undefined);
  assert.equal(cleanProfile(null).budget, 1600);
});

test('admin-paused listings are hidden with a reason', () => {
  const r = rankAll(P(), DEFAULT_WEIGHTS, {}, undefined, ['nm-103']);
  const h = r.hidden.find((x) => x.l.id === 'nm-103');
  assert.ok(h);
  assert.ok(h.hidden.some((t) => t.includes('Paused by the NestMatch team')));
  assert.ok(!r.ranked.some((x) => x.l.id === 'nm-103'));
});

test('every filter, priority, budget band and area has at least 3 homes', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['--no-warnings', new URL('./coverage.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout.split('\n').filter((l) => l.includes('needs more')).join('\n'));
});
