// NestMatch matching engine. Pure functions only: no DOM, no storage.
// Every number the UI shows comes from here, so it can be unit tested.

import {
  AREAS, LISTINGS, KIND, ENERGY, SIZE, COUNCIL_BAND, FARES, MONTHS, PRIORITIES, DEST_SHORT,
} from '../data/listings.js';

export const DEFAULT_WEIGHTS = Object.freeze({ afford: 4, commute: 3, life: 2, fit: 1 });

export const DEFAULT_PROFILE = Object.freeze({
  name: '', type: 'graduate', from: 'uk', household: 'solo', pet: false, moveIn: 0,
  income: '', budget: 1600, savings: '',
  dest: 'city', mode: 'public', days: 5, maxCommute: 40,
  priorities: [], furnished: 'either',
  deal: { hardBudget: true, epc: false, stepFree: false, bills: false, ownBath: false, parking: false, furnished: false },
});

export const SAMPLE_PROFILE = Object.freeze({
  name: 'Sam', type: 'graduate', from: 'uk', household: 'solo', pet: false, moveIn: 0,
  income: 2700, budget: 1900, savings: 4000,
  dest: 'city', mode: 'public', days: 5, maxCommute: 35,
  priorities: ['quiet', 'shops', 'green'], furnished: 'yes',
  deal: { hardBudget: true, epc: false, stepFree: false, bills: false, ownBath: false, parking: false, furnished: false },
});

export const WEEKS_PER_MONTH = 52 / 12;
export const round = (n) => Math.round(n);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));

export function weeklyRent(rent) { return (rent * 12) / 52; }

export function commuteMinutes(listing, profile) {
  if (profile.dest === 'none') return 0;
  const baseMins = AREAS[listing.area].commute[profile.dest];
  if (profile.mode === 'cycle') return round(baseMins * 0.9);
  if (profile.mode === 'walk') return round(baseMins * 2.4);
  return baseMins;
}

export function travelCost(listing, profile) {
  if (profile.dest === 'none') return 0;
  const fare = FARES[profile.mode] || FARES.public;
  if (!fare.perTrip) return 0;
  const cap = fare.caps[AREAS[listing.area].zone] ?? fare.caps[4];
  return round(Math.min(profile.days * WEEKS_PER_MONTH * 2 * fare.perTrip, cap));
}

export function costs(listing, profile) {
  const occupants = profile.household === 'couple' ? 2 : 1;
  const c = { rent: listing.rent };
  if (listing.bills) {
    c.energy = 0; c.water = 0; c.broadband = 0;
    c.billsNote = 'Included in rent';
  } else {
    c.energy = round(ENERGY[listing.epc] * SIZE[listing.kind]);
    c.water = occupants === 2 ? 42 : 32;
    c.broadband = 28;
    c.billsNote = `Energy estimated from EPC ${listing.epc}`;
  }
  const bandYear = COUNCIL_BAND[listing.band];
  if (profile.type === 'student') {
    c.council = 0; c.councilNote = 'Full-time students are exempt';
  } else if (listing.kind === 'room') {
    c.council = listing.bills ? 0 : round(bandYear / 12 / 4);
    c.councilNote = listing.bills ? 'Included in rent' : 'Split across 4 sharers';
  } else if (occupants === 1) {
    c.council = round((bandYear / 12) * 0.75); c.councilNote = `Band ${listing.band}, with 25% single person discount`;
  } else {
    c.council = round(bandYear / 12); c.councilNote = `Band ${listing.band}`;
  }
  c.travel = travelCost(listing, profile);
  c.total = c.rent + c.energy + c.water + c.broadband + c.council + c.travel;
  c.holding = round(weeklyRent(listing.rent));
  c.deposit = round(weeklyRent(listing.rent) * 5);
  c.upfront = c.deposit + listing.rent;
  return c;
}

export function trust(listing, extraReports = 0) {
  const flags = [];
  const avg = AREAS[listing.area].avg[listing.kind];
  const below = (avg - listing.rent) / avg;
  if (below > 0.3) {
    flags.push({ lvl: 'high', text: `Rent is ${round(below * 100)}% below the local average (£${avg.toLocaleString('en-GB')} for a ${KIND[listing.kind]} in ${listing.area}).`, why: 'Unusually cheap listings are a common sign of a rental scam.' });
  }
  if (listing.payBeforeViewing) flags.push({ lvl: 'high', text: 'Asks for a holding deposit before any viewing.', why: 'Never pay before you have seen the home in person or on a live video call with the agent.' });
  if (listing.offPlatform) flags.push({ lvl: 'high', text: 'Asked to move the conversation to WhatsApp.', why: 'Scammers move off-platform so messages cannot be reviewed.' });
  if (listing.holdingWeeks > 1) flags.push({ lvl: 'medium', text: `Holding deposit of ${listing.holdingWeeks} weeks’ rent requested.`, why: 'The Tenant Fees Act 2019 caps holding deposits at 1 week’s rent in England.' });
  if (!listing.scheme) flags.push({ lvl: 'medium', text: 'No deposit protection scheme named.', why: 'Your deposit must be protected in a government-approved scheme (DPS, TDS or mydeposits) within 30 days.' });
  if (!listing.verified) flags.push({ lvl: 'medium', text: 'Landlord identity not yet verified by NestMatch.', why: 'Ask for photo ID and proof they own or manage the property.' });
  const reports = listing.reports + extraReports;
  if (reports >= 3) flags.push({ lvl: 'high', text: `${reports} renters reported a problem with this listing. It is paused for review.`, why: 'Listings with 3 or more reports are checked by the NestMatch team.' });
  else if (reports > 0) flags.push({ lvl: 'medium', text: `${reports} renter${reports > 1 ? 's' : ''} reported a problem with this listing.`, why: 'Read the trust checks before you contact the landlord.' });

  const ok = [];
  if (listing.verified) ok.push('Landlord identity verified');
  if (listing.scheme) ok.push(`Deposit protected with ${listing.scheme}`);
  if (listing.holdingWeeks <= 1) ok.push('Holding deposit within the legal 1-week cap');
  ok.push(`Energy rating EPC ${listing.epc}`);

  const level = flags.some((f) => f.lvl === 'high') ? 'high' : flags.some((f) => f.lvl === 'medium') ? 'medium' : 'low';
  return { level, flags, ok, reports };
}

export function affordScore(total, profile) {
  const budget = Number(profile.budget) || 1;
  const r = total / budget;
  let s;
  if (r <= 0.85) s = 100;
  else if (r <= 1) s = 100 - ((r - 0.85) / 0.15) * 30;
  else if (r <= 1.15) s = 70 - ((r - 1) / 0.15) * 70;
  else s = 0;
  const income = num(profile.income);
  let stress = null;
  if (income && income > 0) {
    const share = total / income;
    if (share > 0.5) { s -= 20; stress = { lvl: 'high', share }; }
    else if (share > 0.4) { s -= 10; stress = { lvl: 'medium', share }; }
    else stress = { lvl: 'ok', share };
  }
  return { score: clamp(round(s), 0, 100), stress };
}

export function commuteScore(mins, profile) {
  if (profile.dest === 'none') return 100;
  const max = Number(profile.maxCommute) || 30;
  let s;
  if (mins <= max) s = 100 - (mins / max) * 30;
  else if (mins <= max * 1.5) s = 70 - ((mins - max) / (max * 0.5)) * 70;
  else s = 0;
  return clamp(round(s), 0, 100);
}

export function tagsFor(listing) {
  const t = new Set([...AREAS[listing.area].tags, ...listing.tags]);
  if (listing.parking) t.add('parking');
  return t;
}

export function lifestyleScore(listing, profile) {
  const pr = profile.priorities || [];
  if (!pr.length) return { score: 70, matched: [], missed: [] };
  const tags = tagsFor(listing);
  const w = [3, 2, 1];
  let got = 0; let all = 0; const matched = []; const missed = [];
  pr.forEach((k, i) => { all += w[i]; if (tags.has(k)) { got += w[i]; matched.push(k); } else missed.push(k); });
  return { score: round((got / all) * 100), matched, missed };
}

export function fitScore(listing, profile) {
  let s = 100; const notes = [];
  if (profile.household === 'couple' && listing.kind === 'studio') { s -= 25; notes.push({ bad: true, text: 'Studios can feel tight for two people' }); }
  if (profile.furnished === 'yes' && !listing.furnished) { s -= 30; notes.push({ bad: true, text: 'Unfurnished, and you said you need furniture' }); }
  if (profile.furnished === 'no' && listing.furnished) { s -= 10; notes.push({ bad: true, text: 'Comes furnished, and you have your own furniture' }); }
  if (listing.kind === 'room' && !listing.ownBath) { s -= 10; notes.push({ bad: true, text: 'Shared bathroom' }); }
  const gap = listing.avail - Number(profile.moveIn || 0);
  if (gap > 0) { s -= 20 * gap; notes.push({ bad: true, text: `Available from ${MONTHS[listing.avail]}, after your move date` }); }
  else notes.push({ bad: false, text: `Available from ${MONTHS[listing.avail]}, in time for your move` });
  return { score: clamp(round(s), 0, 100), notes };
}

export function hiddenReasons(listing, profile, c, paused = false) {
  const r = []; const d = profile.deal || {};
  if (listing.policyBlock) r.push(listing.policyBlock);
  if (paused) r.push('Paused by the NestMatch team while reports about it are reviewed');
  if (profile.pet && !listing.pets) r.push('Does not allow pets');
  if (profile.household === 'couple' && listing.kind === 'room') r.push('Room is let to one person only');
  if (d.hardBudget && c.total > Number(profile.budget) * 1.1) r.push(`All-in cost £${c.total.toLocaleString('en-GB')} is more than 10% over your £${Number(profile.budget).toLocaleString('en-GB')} budget`);
  if (d.epc && !['A', 'B', 'C'].includes(listing.epc)) r.push(`EPC ${listing.epc} (you asked for C or better)`);
  if (d.stepFree && !listing.stepFree) r.push('No step-free access');
  if (d.bills && !listing.bills) r.push('Bills not included');
  if (d.ownBath && !listing.ownBath) r.push('Shared bathroom');
  if (d.parking && !tagsFor(listing).has('parking')) r.push('No parking');
  if (d.furnished && !listing.furnished) r.push('Unfurnished');
  return r;
}

export function matchLabel(score) {
  if (score >= 80) return 'Strong match';
  if (score >= 65) return 'Good match';
  if (score >= 50) return 'Possible match';
  return 'Weak match';
}

export function evaluate(listing, profile, weights = DEFAULT_WEIGHTS, extraReports = 0, paused = false) {
  const c = costs(listing, profile);
  const mins = commuteMinutes(listing, profile);
  const a = affordScore(c.total, profile);
  const cm = commuteScore(mins, profile);
  const life = lifestyleScore(listing, profile);
  const fit = fitScore(listing, profile);
  const t = trust(listing, extraReports);
  const parts = { afford: a.score, commute: cm, life: life.score, fit: fit.score };
  const wSum = Object.values(weights).reduce((x, y) => x + Number(y), 0);
  const score = wSum === 0
    ? round((parts.afford + parts.commute + parts.life + parts.fit) / 4)
    : round(Object.keys(parts).reduce((acc, k) => acc + parts[k] * Number(weights[k]), 0) / wSum);

  const budget = Number(profile.budget);
  const chips = [];
  chips.push(c.total <= budget
    ? { good: true, text: `£${(budget - c.total).toLocaleString('en-GB')} under budget` }
    : { good: false, text: `£${(c.total - budget).toLocaleString('en-GB')} over budget` });
  if (profile.dest !== 'none') chips.push({ good: mins <= profile.maxCommute, text: `${mins} min to ${DEST_SHORT[profile.dest]}` });
  if (a.stress && a.stress.lvl !== 'ok') chips.push({ good: false, text: `${Math.round(a.stress.share * 100)}% of your take-home pay` });
  life.matched.slice(0, 2).forEach((k) => chips.push({ good: true, text: PRIORITIES[k] }));

  return {
    l: listing, c, mins, parts, score, chips, life, fit, t, stress: a.stress,
    hidden: hiddenReasons(listing, profile, c, paused),
  };
}

export function rankAll(profile, weights = DEFAULT_WEIGHTS, reports = {}, listings = LISTINGS, paused = []) {
  const stop = new Set(paused);
  const all = listings.map((l) => evaluate(l, profile, weights, reports[l.id] || 0, stop.has(l.id)));
  // Homes with serious scam signs are always shown under "Check before you view", even when budget or
  // other deal-breakers would hide them: people on tight budgets are the ones these listings target.
  const risky = all.filter((r) => r.t.level === 'high' && !r.l.policyBlock && !stop.has(r.l.id));
  const isRisky = new Set(risky.map((r) => r.l.id));
  const hidden = all.filter((r) => r.hidden.length && !isRisky.has(r.l.id));
  const visible = all.filter((r) => !r.hidden.length);
  const ranked = visible.filter((r) => r.t.level !== 'high').sort((x, y) => y.score - x.score || x.c.total - y.c.total);
  return { ranked, risky, hidden, total: all.length };
}

export function needsGuarantor(rent, income) {
  const i = num(income);
  if (!i) return null;
  return i * 12 < rent * 30;
}
