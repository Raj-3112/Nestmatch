// Welcome, five onboarding steps and the review screen.

import { DESTINATIONS, MODES, PRIORITIES, MONTHS } from '../data/listings.js';
import { esc, gbp, ICON } from './dom.js';
import { FROM } from '../core/move.js';

export const STEPS = [
  { id: 'you', title: 'About you', why: 'Your situation changes the real cost. Full-time students do not pay council tax, people living alone get 25% off, and a partner or pet changes which homes suit you. Where you are moving from changes the documents you need and your moving checklist. We never ask your age, gender or nationality.' },
  { id: 'money', title: 'Money', why: 'Listings show rent, but you pay rent plus energy, water, broadband, council tax and travel. NestMatch compares homes on that all-in figure. Income is optional. If you add it, we warn you when housing would take more than 40% of it.' },
  { id: 'travel', title: 'Getting around', why: 'A cheaper flat with a long commute can cost more in fares and time. We estimate journey time and monthly fares from every home to where you go most.' },
  { id: 'matters', title: 'What matters', why: 'Pick up to three. Your first choice counts most. After you see your matches you can change how much affordability, commute, lifestyle and fit each count.' },
  { id: 'deal', title: 'Deal-breakers', why: 'Deal-breakers hide homes completely. Your results always list what was hidden and why, so nothing disappears without an explanation.' },
];

const RENTER_TYPES = [['student', 'Student'], ['graduate', 'Graduate, first job'], ['professional', 'Young professional'], ['relocating', 'Relocating for work']];
const HOUSEHOLDS = [['solo', 'Just me'], ['couple', 'Me and a partner']];
const FURNISHED = [['yes', 'I need furniture'], ['no', 'I have my own'], ['either', 'Either is fine']];
const DEALS = [
  ['hardBudget', 'Hide homes more than 10% over my budget'],
  ['furnished', 'Must be furnished'],
  ['epc', 'Energy rating C or better (lower bills)'],
  ['stepFree', 'Step-free access'],
  ['bills', 'Bills included in rent'],
  ['ownBath', 'My own bathroom'],
  ['parking', 'Parking space'],
];

const radios = (name, opts, cur) => opts.map(([v, label]) => `
  <label class="opt"><input type="radio" name="${name}" value="${v}" data-field="${name}" ${String(cur) === String(v) ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('');

export function welcome(ctx) {
  const d = ctx.state.data;
  const resume = d.done
    ? `<a class="btn btn-primary" href="#results">Back to my matches</a><a class="btn" href="#step-1">Start again</a>`
    : `<button class="btn btn-primary" data-act="start" ${d.consent ? '' : 'disabled'} data-needs-consent>Start (about 3 to 5 minutes)</button>
       <button class="btn" data-act="sample" ${d.consent ? '' : 'disabled'} data-needs-consent>Use a sample renter</button>`;
  return `
  <section class="welcome" aria-labelledby="v-title">
    <div class="welcome-copy">
      <h1 id="v-title" tabindex="-1">Let's find homes that fit how you live</h1>
      <p class="lede">Answer five short steps about your money, travel and priorities. You will get London homes ranked by fit, the real monthly cost of each, and a plan for a safe viewing.</p>
      <ol class="mini-steps">
        <li><b>Your needs</b><span class="muted">Budget, commute, priorities, deal-breakers</span></li>
        <li><b>Your matches</b><span class="muted">Scored out of 100, with the working shown</span></li>
        <li><b>Your viewing plan</b><span class="muted">Questions, documents and legal limits</span></li>
      </ol>
    </div>
    <div class="privacy-box">
      <h2 class="h-side">${ICON.shield} Before you start</h2>
      <div class="privacy-cols">
        <div><h3>We use</h3><p class="muted small">Budget and income, where you travel to, household, move date, priorities and deal-breakers.</p></div>
        <div><h3>We never use</h3><p class="muted small">Age, gender, ethnicity, nationality, religion or benefits status. Landlords cannot pay to rank higher.</p></div>
      </div>
      <p class="small">As a guest, your answers stay in this tab and are cleared when you close it. If you create an account they are saved to it so you can come back. You can delete them at any time from <a href="#account">Account</a>.</p>
      <label class="check"><input type="checkbox" id="consent" data-field="consent" ${d.consent ? 'checked' : ''}> <span>I understand how NestMatch uses my answers</span></label>
      <div class="row-actions">${resume}</div>
    </div>
  </section>`;
}

function stepBody(i, p) {
  switch (STEPS[i].id) {
    case 'you': return `
      <label class="field"><span>First name <em>(optional)</em></span><input type="text" id="f-name" data-field="name" value="${esc(p.name)}" maxlength="40" autocomplete="given-name"></label>
      <fieldset><legend>Which describes you best?</legend><div class="opts">${radios('type', RENTER_TYPES, p.type)}</div></fieldset>
      <fieldset><legend>Where are you moving from?</legend><div class="opts">${radios('from', FROM, p.from)}</div></fieldset>
      <fieldset><legend>Who is moving in?</legend><div class="opts">${radios('household', HOUSEHOLDS, p.household)}</div></fieldset>
      <label class="check"><input type="checkbox" id="f-pet" data-field="pet" ${p.pet ? 'checked' : ''}> <span>I have a pet</span></label>
      <label class="field"><span>When do you want to move?</span>
        <select id="f-move" data-field="moveIn">${MONTHS.map((m, k) => `<option value="${k}" ${Number(p.moveIn) === k ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`;
    case 'money': return `
      <label class="field"><span>Most you can spend on housing each month, all-in</span>
        <div class="range-row"><input type="range" id="f-budget" min="600" max="4000" step="50" value="${p.budget}" data-field="budget" data-num aria-describedby="h-budget"><output class="num big-out" id="o-budget" for="f-budget">${gbp(p.budget)}</output></div>
        <span class="hint" id="h-budget">Rent plus bills, council tax and travel. Not sure? <a href="#budget">Work out what you can afford</a> from your pay and spending.</span></label>
      <label class="field"><span>Monthly take-home pay <em>(optional)</em></span>
        <input type="number" id="f-income" inputmode="numeric" min="0" max="20000" step="50" value="${esc(p.income)}" data-field="income" data-num placeholder="e.g. 2,700" aria-describedby="e-income"><span class="error" id="e-income" hidden></span></label>
      <label class="field"><span>Savings for moving costs <em>(optional)</em></span>
        <input type="number" id="f-savings" inputmode="numeric" min="0" max="100000" step="50" value="${esc(p.savings)}" data-field="savings" data-num placeholder="e.g. 4,000" aria-describedby="h-savings e-savings">
        <span class="hint" id="h-savings">We compare this with the deposit and first month's rent for each home.</span><span class="error" id="e-savings" hidden></span></label>`;
    case 'travel': return `
      <fieldset><legend>Where do you travel to most?</legend><div class="opts">${radios('dest', Object.entries(DESTINATIONS), p.dest)}</div></fieldset>
      <div class="travel-detail" ${p.dest === 'none' ? 'hidden' : ''}>
        <fieldset><legend>How do you get there?</legend><div class="opts">${radios('mode', Object.entries(MODES), p.mode)}</div></fieldset>
        <label class="field"><span>Days a week</span><div class="range-row"><input type="range" id="f-days" min="1" max="7" step="1" value="${p.days}" data-field="days" data-num><output class="num big-out" id="o-days" for="f-days">${p.days} days</output></div></label>
        <label class="field"><span>Longest journey you'd accept, one way</span><div class="range-row"><input type="range" id="f-max" min="10" max="75" step="5" value="${p.maxCommute}" data-field="maxCommute" data-num><output class="num big-out" id="o-maxCommute" for="f-max">${p.maxCommute} min</output></div></label>
      </div>`;
    case 'matters': return `
      <fieldset><legend>What matters most about the area? <em>Pick up to 3, in order</em></legend>
        <div class="chips-pick" role="group">${Object.entries(PRIORITIES).map(([k, label]) => {
          const n = p.priorities.indexOf(k);
          const full = n < 0 && p.priorities.length >= 3;
          return `<button type="button" class="chip-btn" data-act="prio" data-k="${k}" aria-pressed="${n >= 0}" ${full ? 'aria-disabled="true"' : ''}>${n >= 0 ? `<span class="chip-n num">${n + 1}</span>` : ''}${esc(label)}</button>`;
        }).join('')}</div>
        <p class="hint" id="prio-hint">${p.priorities.length}/3 chosen${p.priorities.length >= 3 ? '. Tap a chosen one to remove it.' : ''}</p>
      </fieldset>
      <fieldset><legend>Furniture</legend><div class="opts">${radios('furnished', FURNISHED, p.furnished)}</div></fieldset>`;
    case 'deal': return `
      <fieldset><legend>Rule out homes that are…</legend>
        <div class="checks">${DEALS.map(([k, label]) => `<label class="check"><input type="checkbox" id="d-${k}" data-field="deal.${k}" ${p.deal[k] ? 'checked' : ''}> <span>${esc(label)}</span></label>`).join('')}</div>
      </fieldset>
      <p class="hint">${p.pet ? 'Homes that do not allow pets are hidden automatically. ' : ''}${p.household === 'couple' ? 'Rooms let to one person are hidden automatically.' : ''}</p>`;
    default: return '';
  }
}

export function profileSummary(p) {
  const rows = [
    ['Renter', `${RENTER_TYPES.find((t) => t[0] === p.type)[1]}, ${p.household === 'couple' ? 'with a partner' : 'living alone'}${p.pet ? ', with a pet' : ''}`],
    ['Moving from', (FROM.find((f) => f[0] === p.from) || FROM[1])[1]],
    ['Move', MONTHS[p.moveIn]],
    ['Budget', `${gbp(p.budget)} a month all-in`],
    ['Income', p.income ? `${gbp(p.income)} take-home` : 'Not given'],
    ['Travel', p.dest === 'none' ? 'Works from home' : `${MODES[p.mode]} to ${DESTINATIONS[p.dest]}, ${p.days} days, max ${p.maxCommute} min`],
    ['Priorities', p.priorities.length ? p.priorities.map((k, i) => `${i + 1}. ${PRIORITIES[k]}`).join(', ') : 'None chosen'],
    ['Deal-breakers', DEALS.filter(([k]) => p.deal[k]).map(([, l]) => l).join('; ') || 'None'],
  ];
  return rows;
}

export function sidePanel(i, p) {
  return `
    <div class="why"><h2 class="h-side">${ICON.info} Why we ask</h2><p class="small">${esc(STEPS[i].why)}</p></div>
    <div class="profile"><h2 class="h-side">Your renter profile</h2>
      <dl>${profileSummary(p).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </div>`;
}

export function step(ctx, i) {
  const p = ctx.state.data.profile;
  const s = STEPS[i];
  return `
  <div class="progress" role="progressbar" aria-label="Onboarding progress" aria-valuemin="1" aria-valuemax="${STEPS.length}" aria-valuenow="${i + 1}" aria-valuetext="Step ${i + 1} of ${STEPS.length}: ${s.title}">
    <div class="progress-bar" data-w="${((i + 1) / STEPS.length) * 100}"></div>
  </div>
  <div class="step-grid">
    <form class="step-card" data-step="${i}" novalidate>
      <p class="step-count num">Step ${i + 1} of ${STEPS.length}</p>
      <h1 id="v-title" tabindex="-1" class="h-view">${s.title}</h1>
      <div class="step-fields">${stepBody(i, p)}</div>
      <div class="row-actions step-nav">
        ${i > 0 ? `<a class="btn" href="#step-${i}">${ICON.back} Back</a>` : '<a class="btn" href="#welcome">Back</a>'}
        <button class="btn btn-primary" type="submit">${i === STEPS.length - 1 ? 'Review my answers' : 'Next'}</button>
      </div>
    </form>
    <aside class="step-side" id="side" aria-label="Your answers so far">${sidePanel(i, p)}</aside>
  </div>`;
}

export function validateStep(i, p) {
  const errors = {};
  if (STEPS[i].id === 'money') {
    if (p.income !== '' && (Number(p.income) < 0 || Number(p.income) > 20000)) errors.income = 'Enter a monthly amount between £0 and £20,000, or leave it blank.';
    if (p.savings !== '' && (Number(p.savings) < 0 || Number(p.savings) > 100000)) errors.savings = 'Enter an amount between £0 and £100,000, or leave it blank.';
  }
  return errors;
}

export function review(ctx) {
  const p = ctx.state.data.profile;
  const map = { Renter: 1, 'Moving from': 1, Move: 1, Budget: 2, Income: 2, Travel: 3, Priorities: 4, 'Deal-breakers': 5 };
  return `
  <section class="review" aria-labelledby="v-title">
    <h1 id="v-title" tabindex="-1" class="h-view">Check your answers</h1>
    <p class="muted">Change anything before we match. You can also change it later.</p>
    <dl class="review-list">
      ${profileSummary(p).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd><dd><a href="#step-${map[k]}" aria-label="Change ${k.toLowerCase()}">Change</a></dd></div>`).join('')}
    </dl>
    <div class="row-actions"><a class="btn" href="#step-5">${ICON.back} Back</a><button class="btn btn-primary" data-act="match">Show my matches</button></div>
  </section>`;
}
