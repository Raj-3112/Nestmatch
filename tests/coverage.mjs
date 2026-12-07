// Filter coverage report: how many homes satisfy each filter, alone and in common combinations.
//   node tests/coverage.mjs
import { LISTINGS, AREAS, PRIORITIES, MONTHS } from '../assets/js/data/listings.js';
import { tagsFor } from '../assets/js/core/engine.js';

const live = LISTINGS.filter((l) => !l.policyBlock && !l.payBeforeViewing);
const has = (l, t) => tagsFor(l).has(t);
const checks = {
  // deal-breakers
  'furnished': (l) => l.furnished,
  'unfurnished': (l) => !l.furnished,
  'EPC C or better': (l) => ['A', 'B', 'C'].includes(l.epc),
  'step-free': (l) => l.stepFree,
  'bills included': (l) => l.bills,
  'own bathroom': (l) => l.ownBath,
  'parking': (l) => has(l, 'parking'),
  // household
  'pets allowed': (l) => l.pets,
  'couple-friendly (not a room)': (l) => l.kind !== 'room',
  // types
  'studio': (l) => l.kind === 'studio', '1-bed': (l) => l.kind === 'one', '2-bed': (l) => l.kind === 'two', 'room': (l) => l.kind === 'room',
  // budget bands (rent)
  'rent under £1,000': (l) => l.rent < 1000, 'rent £1,000-1,499': (l) => l.rent >= 1000 && l.rent < 1500,
  'rent £1,500-1,999': (l) => l.rent >= 1500 && l.rent < 2000, 'rent £2,000+': (l) => l.rent >= 2000,
  // combos people will actually pick
  'pets + furnished': (l) => l.pets && l.furnished,
  'pets + EPC C+': (l) => l.pets && ['A', 'B', 'C'].includes(l.epc),
  'couple + bills included': (l) => l.kind !== 'room' && l.bills,
  'couple + pets': (l) => l.kind !== 'room' && l.pets,
  'step-free + furnished': (l) => l.stepFree && l.furnished,
  'room + own bathroom': (l) => l.kind === 'room' && l.ownBath,
  'parking + step-free': (l) => has(l, 'parking') && l.stepFree,
  'bills + EPC C+': (l) => l.bills && ['A', 'B', 'C'].includes(l.epc),
};
for (const k of Object.keys(PRIORITIES)) checks[`priority: ${k}`] = (l) => has(l, k);
MONTHS.forEach((m, i) => { checks[`available by ${m}`] = (l) => l.avail <= i; });
for (const a of Object.keys(AREAS)) checks[`area: ${a}`] = (l) => l.area === a;

const rows = Object.entries(checks).map(([k, f]) => [k, live.filter(f).length]);
const width = Math.max(...rows.map((r) => r[0].length));
console.log(`${live.length} live listings (excluding removed and scam examples)\n`);
for (const [k, n] of rows) console.log(`${k.padEnd(width)}  ${String(n).padStart(2)}${n < 3 ? '   <-- needs more' : ''}`);
const weak = rows.filter((r) => r[1] < 3);
console.log(`\n${weak.length} filters with fewer than 3 homes`);
process.exitCode = weak.length ? 1 : 0;
