// "My move" hub: what to do after you find a home, so NestMatch stays useful once the search is over.
// Pure functions only, shared by the app, the server (to clean saved data) and the tests.

export const FROM = [
  ['abroad', 'Moving from abroad'],
  ['uk', 'From another UK city or town'],
  ['london', 'Already in London'],
];
export const TENANCY_MONTHS = [6, 12, 18, 24, 36];
export const BILL_LINES = [
  ['rent', 'Rent'], ['energy', 'Energy'], ['water', 'Water'], ['broadband', 'Broadband'], ['council', 'Council tax'], ['travel', 'Travel'],
];

// who: which renters see the item. 'all', or a list of FROM keys.
const ITEMS = [
  ['sign', 'Before you sign', [
    ['read', 'all', 'Read the whole tenancy agreement, including any break clause and rent review terms'],
    ['howto', 'all', 'Get the government "How to rent" guide, the EPC and the gas safety certificate from the landlord'],
    ['share', ['abroad'], 'Get your Right to Rent share code on GOV.UK (from your eVisa) to give the landlord'],
    ['guar', ['abroad'], 'No UK guarantor? Ask about a rent guarantor service before agreeing to pay months of rent up front'],
    ['refs', 'all', 'Have references ready: your employer or university, and a previous landlord if you have one'],
    ['notice', ['uk', 'london'], 'Give notice on your current home in writing and agree a date for the check-out'],
  ]],
  ['week', 'Moving week', [
    ['inventory', 'all', 'Check the inventory and take dated photos of every room, including marks and damp'],
    ['meters', 'all', 'Take photos of the gas, electricity and water meter readings on move-in day'],
    ['alarms', 'all', 'Test every key, the smoke alarms and the carbon monoxide alarm'],
    ['deposit', 'all', 'Get the deposit protection certificate (the landlord must send it within 30 days)'],
    ['insurance', 'all', 'Get contents insurance for your belongings'],
    ['oldmeters', ['uk', 'london'], 'Give final meter readings at your old home and ask for your old deposit back'],
  ]],
  ['month', 'First month', [
    ['council', 'all', 'Register for council tax with the borough, and claim the student exemption or single person discount'],
    ['energy', 'all', 'Put the energy account in your name and check you are on a fair tariff'],
    ['broadband', 'all', 'Order broadband early: installation can take two weeks'],
    ['vote', 'all', 'Register to vote at your new address. It helps your credit score'],
    ['address', 'all', 'Update your address with your bank, employer, university and GP'],
  ]],
  ['new', 'New to the UK', [
    ['bank', ['abroad'], 'Open a UK bank account. Many app-based banks accept a passport and share code'],
    ['ni', ['abroad'], 'Apply for a National Insurance number if you do not have one'],
    ['gp', ['abroad', 'uk'], 'Register with a GP surgery near your new home. It is free and you do not need proof of address'],
    ['sim', ['abroad'], 'Get a UK SIM so landlords, banks and your GP can reach you'],
    ['travel', ['abroad', 'uk'], 'Use contactless or Oyster (fares are capped), and add a 16-25 or 26-30 Railcard for a third off off-peak'],
  ]],
];

export const ALL_KEYS = ITEMS.flatMap(([, , list]) => list.map(([k]) => k));

export function checklist(from) {
  return ITEMS.map(([id, title, list]) => ({
    id, title: id === 'new' && from === 'uk' ? 'New to London' : title,
    items: list.filter(([, who]) => who === 'all' || who.includes(from)).map(([k, , text]) => ({ k, text })),
  })).filter((g) => g.items.length);
}

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
// Adds months, keeping month-end dates in range (31 Aug + 6 months = 28/29 Feb, not 3 Mar).
export const addMonths = (d, n) => {
  const y = d.getUTCFullYear(); const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last)));
};
export function parseDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || iso(d) !== s ? null : d;
}

// Key dates for a tenancy that starts on `start` and runs for `months`.
// `paid` is when the landlord or agent received the deposit; the 30-day protection deadline runs from then.
export function keyDates(start, months, paid = '') {
  const d = parseDate(start);
  if (!d) return [];
  const p = parseDate(paid);
  const end = addMonths(d, months);
  const out = [
    { at: iso(d), title: 'Move-in day', text: 'Photograph the meters and every room. Check the inventory before you sign it.' },
    p
      ? { at: iso(new Date(p.getTime() + 30 * DAY)), title: 'Deposit must be protected', text: 'The landlord must put your deposit in a government scheme and send you the details within 30 days of receiving it. If not, ask in writing.' }
      : { at: iso(d), title: 'Check your deposit is protected', text: 'The landlord must protect your deposit within 30 days of receiving it, not of move-in. Add the date you paid it to see the exact deadline.' },
  ];
  if (months >= 12) out.push({ at: iso(addMonths(d, 6)), title: 'Common break clause date', text: 'Many 12-month tenancies let either side end it after 6 months with 2 months\' notice. Check your contract.' });
  out.push({ at: iso(addMonths(end, -2)), title: 'Decide: stay or move', text: 'Talk to the landlord about renewing, and any rent increase, about 2 months before the end. Come back to NestMatch if you want to move.' });
  out.push({ at: iso(end), title: 'Tenancy ends', text: 'Agree any deposit deductions. The scheme must return your deposit within 10 days of you both agreeing.' });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

const money = (v) => { if (v === '' || v === null || v === undefined) return ''; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 20000 ? Math.round(n) : ''; };

// Saved "My move" answers. The server passes a check for listing ids it knows.
export function cleanMove(m, validId = (id) => /^nm-\d{3}$/.test(id)) {
  const src = m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  const actual = {};
  for (const [k] of BILL_LINES) actual[k] = money(src.actual?.[k]);
  return {
    home: typeof src.home === 'string' && validId(src.home) ? src.home : '',
    start: parseDate(src.start) ? src.start : '',
    paid: parseDate(src.paid) ? src.paid : '',
    months: TENANCY_MONTHS.includes(Number(src.months)) ? Number(src.months) : 12,
    done: Array.isArray(src.done) ? src.done.filter((k, i, a) => ALL_KEYS.includes(k) && a.indexOf(k) === i) : [],
    actual,
  };
}

// Actual bills against NestMatch's estimate for the chosen home.
export function compareBills(estimate, actual) {
  const rows = BILL_LINES.map(([k, label]) => {
    const est = estimate[k] || 0;
    const act = actual[k] === '' || actual[k] === undefined ? null : Number(actual[k]);
    return { k, label, est, act, diff: act === null ? null : act - est };
  });
  const entered = rows.filter((r) => r.act !== null);
  const diff = entered.reduce((a, r) => a + r.diff, 0);
  const tips = [];
  const e = rows.find((r) => r.k === 'energy');
  if (e.act !== null && e.est && e.act > e.est * 1.15) tips.push('Energy is well above the estimate. Send meter readings so you are not billed on a guess, and compare tariffs.');
  const c = rows.find((r) => r.k === 'council');
  if (c.act !== null && c.est === 0 && c.act > 0) tips.push('You expected no council tax. Students should send the council a student certificate from their university.');
  else if (c.act !== null && c.est && c.act > c.est * 1.1) tips.push('Council tax is higher than expected. If you live alone, ask the borough for the 25% single person discount.');
  const t = rows.find((r) => r.k === 'travel');
  if (t.act !== null && t.est && t.act > t.est * 1.15) tips.push('Travel costs more than planned. Check that one card is used for every journey so the daily and weekly caps apply.');
  return { rows, entered: entered.length, diff, tips };
}
