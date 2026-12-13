// Results, compare and viewing plan views.

import { KIND, DESTINATIONS, DEST_SHORT, PRIORITIES, MONTHS, MODES, AREAS } from '../data/listings.js';
import { rankAll, evaluate, matchLabel, needsGuarantor, DEFAULT_WEIGHTS } from '../core/engine.js';
import { LISTINGS } from '../data/listings.js';
import { esc, gbp, ICON } from './dom.js';
import { MAX_SHORTLIST, reportCounts } from '../core/store.js';
import { mapSVG } from './map.js';
import { statusPill } from './booking.js';

function viewingBadge(ctx, id) {
  const v = (ctx.state.viewings || []).find((x) => x.listingId === id && (x.status === 'requested' || x.status === 'confirmed'));
  return v ? statusPill(v.status).replace('</span>', ' viewing</span>') : '';
}
import { REPORT_REASONS, DESIGN_RATINGS, segmentLabel } from '../core/validation.js';

const FACTORS = [
  ['afford', 'Affordability'],
  ['commute', 'Commute'],
  ['life', 'Lifestyle'],
  ['fit', 'Home fit'],
];


export function weightShares(w) {
  const sum = Object.values(w).reduce((a, b) => a + Number(b), 0);
  return Object.fromEntries(Object.keys(w).map((k) => [k, sum ? Math.round((Number(w[k]) / sum) * 100) : 25]));
}

function trustPill(t) {
  if (t.level === 'high') return `<span class="pill pill-bad">${ICON.alert} Check before you view</span>`;
  if (t.level === 'medium') return `<span class="pill pill-warn">${ICON.alert} ${t.flags.length} thing${t.flags.length > 1 ? 's' : ''} to check</span>`;
  return `<span class="pill pill-good">${ICON.shield} Trust checks passed</span>`;
}

function partNote(k, r, p) {
  if (k === 'afford') {
    const diff = Number(p.budget) - r.c.total;
    let s = diff >= 0 ? `${gbp(diff)} under your ${gbp(p.budget)} budget.` : `${gbp(-diff)} over your ${gbp(p.budget)} budget.`;
    if (r.stress && r.stress.lvl !== 'ok') s += ` Housing would take ${Math.round(r.stress.share * 100)}% of your take-home pay.`;
    return s;
  }
  if (k === 'commute') return p.dest === 'none' ? 'You work from home, so commute does not count.' : `${r.mins} min by ${MODES[p.mode].toLowerCase()} to ${DEST_SHORT[p.dest]}; your limit is ${p.maxCommute} min.`;
  if (k === 'life') {
    if (!p.priorities.length) return 'You did not choose priorities, so this is neutral.';
    const m = r.life.matched.map((x) => PRIORITIES[x]); const x = r.life.missed.map((y) => PRIORITIES[y]);
    return `${m.length ? `Has: ${m.join(', ')}.` : ''}${x.length ? ` Missing: ${x.join(', ')}.` : ''}`.trim();
  }
  return r.fit.notes.map((n) => n.text).join('. ') + '.';
}

function details(r, ctx) {
  const p = ctx.state.data.profile;
  const w = weightShares(ctx.state.data.weights);
  const l = r.l;
  const reported = ctx.state.online ? ctx.state.myReports.includes(l.id) : Boolean(ctx.state.data.localReports[l.id]);
  const canReport = !ctx.state.online || ctx.state.user;
  const bars = FACTORS.map(([k, label]) => `
    <li>
      <div class="bar-head"><span>${label}</span><span class="num">${r.parts[k]}<span class="muted">/100 · counts ${w[k]}%</span></span></div>
      <div class="bar" aria-hidden="true"><i data-w="${r.parts[k]}"></i></div>
      <p class="small muted">${esc(partNote(k, r, p))}</p>
    </li>`).join('');
  const costRows = [
    ['Rent', r.c.rent, ''],
    ['Energy', r.c.energy, r.c.billsNote],
    ['Water', r.c.water, r.c.water === 0 && r.l.bills ? 'Included in rent' : ''],
    ['Broadband', r.c.broadband, r.c.broadband === 0 && r.l.bills ? 'Included in rent' : ''],
    ['Council tax', r.c.council, r.c.councilNote],
    ['Travel', r.c.travel, p.dest === 'none' ? 'No commute' : `${p.days} days a week`],
  ].map(([k, v, note]) => `<tr><th scope="row">${k}${note ? `<span class="small muted">${esc(note)}</span>` : ''}</th><td class="num">${gbp(v)}</td></tr>`).join('');
  const savings = p.savings === '' ? null : Number(p.savings);
  const upfrontNote = savings === null ? '' : savings >= r.c.upfront
    ? `<p class="small ok-text">Your savings of ${gbp(savings)} cover this.</p>`
    : `<p class="small bad-text">${gbp(r.c.upfront - savings)} more than your savings of ${gbp(savings)}.</p>`;
  const flags = r.t.flags.map((f) => `<li class="${f.lvl}"><b>${esc(f.text)}</b><span>${esc(f.why)}</span></li>`).join('');
  const oks = r.t.ok.map((o) => `<li>${ICON.shield}<span>${esc(o)}</span></li>`).join('');
  return `
  <div class="details" id="d-${l.id}" ${ctx.open === l.id ? '' : 'inert'}>
    <div class="details-inner">
      <div class="d-col">
        <h4>Why this score</h4>
        <ol class="bars">${bars}</ol>
        <p class="small muted">Score = each factor × how much it counts. Change the weights in "Tune your priorities".</p>
      </div>
      <div class="d-col">
        <h4>Real monthly cost</h4>
        <table class="cost-table"><tbody>${costRows}</tbody>
          <tfoot><tr><th scope="row">All-in each month</th><td class="num">${gbp(r.c.total)}</td></tr></tfoot></table>
        <div class="upfront"><p><b>Up front:</b> <span class="num">${gbp(r.c.upfront)}</span></p>
          <p class="small muted">Deposit ${gbp(r.c.deposit)} (5 weeks, the legal maximum) + first month's rent. Any holding deposit (max ${gbp(r.c.holding)}) is taken off this.</p>${upfrontNote}</div>
      </div>
      <div class="d-col">
        <h4>Trust checks</h4>
        ${flags ? `<ul class="flag-list">${flags}</ul>` : ''}
        <ul class="ok-list">${oks}</ul>
        <div class="report" data-report="${l.id}">
          ${reported
            ? '<p class="small muted">You reported this listing. Thank you.</p>'
            : canReport
              ? `<button class="btn btn-sm btn-danger" data-act="report-open" data-id="${l.id}">${ICON.flag} Report a problem</button>`
              : '<p class="small muted"><a href="#account">Sign in</a> to report a problem with this listing.</p>'}
        </div>
      </div>
    </div>
  </div>`;
}

export function card(r, ctx, rank) {
  const l = r.l;
  const open = ctx.open === l.id;
  const sl = ctx.state.data.shortlist.includes(l.id);
  const chips = r.chips.map((c) => `<li class="chip ${c.good ? 'good' : 'bad'}">${esc(c.text)}</li>`).join('');
  return `
  <li class="card${open ? ' open' : ''}${r.t.level === 'high' ? ' risky' : ''}" data-id="${l.id}">
    <div class="card-top">
      <div class="card-photo">${l.img ? `<img src="${esc(l.img)}" alt="" loading="lazy" decoding="async" width="1600" height="893" data-crop="${esc(l.crop)}" data-flip="${l.flip ? 1 : 0}">` : ''}${r.t.level === 'high' ? '' : `<div class="ring" data-score="${r.score}" role="img" aria-label="Match score ${r.score} out of 100"><b class="num">${r.score}</b></div>`}</div>
      <div class="card-main">
        <h3>${rank ? `<span class="rank num">${rank}.</span> ` : ''}${esc(l.title)}</h3>
        <p class="muted small">${esc(l.area)} · zone ${AREAS[l.area].zone} · ${KIND[l.kind]} · ${esc(l.landlord)}</p>
        <p class="cost"><b class="num">${gbp(r.c.total)}</b> a month all-in <span class="muted">(${gbp(l.rent)} rent)</span></p>
        <ul class="chips" aria-label="Highlights">${chips}</ul>
      </div>
      <div class="card-side">${trustPill(r.t)}${viewingBadge(ctx, l.id)}<span class="match-label">${r.t.level === 'high' ? 'Not ranked' : matchLabel(r.score)}</span></div>
    </div>
    <div class="card-actions">
      <button class="btn btn-sm btn-ghost toggle" data-act="toggle" data-id="${l.id}" aria-expanded="${open}" aria-controls="d-${l.id}">${r.t.level === 'high' ? 'See the warnings' : 'Why this score'} ${ICON.chevron}</button>
      ${r.t.level === 'high' ? '' : `<button class="btn btn-sm" data-act="shortlist" data-id="${l.id}" aria-pressed="${sl}">${sl ? ICON.starFill : ICON.star} ${sl ? 'Shortlisted' : 'Shortlist'}</button>
      <a class="btn btn-sm" href="#plan-${l.id}">Plan a viewing</a>`}
      <button class="btn btn-sm btn-ghost" data-act="ask-bot" data-id="${l.id}">Ask NestBot</button>
    </div>
    ${details(r, ctx)}
  </li>`;
}

export function results(ctx) {
  const d = ctx.state.data; const p = d.profile;
  const shares = weightShares(d.weights);
  const guest = ctx.state.online && !ctx.state.user;
  return `
  <section class="res-head" aria-labelledby="v-title">
    <div>
      <h1 id="v-title" tabindex="-1" class="h-view">Your matches${p.name ? `, ${esc(p.name)}` : ''}</h1>
      <p class="muted">For up to <b class="num">${gbp(p.budget)}</b> a month all-in${p.dest === 'none' ? '' : `, ideally ${p.maxCommute} min or less to ${esc(DESTINATIONS[p.dest])} (longer journeys score lower)`}. <a href="#review">Edit answers</a></p>
      <p class="res-links small"><a href="#budget">Check what I can afford</a><span aria-hidden="true">·</span><a href="#move">Plan my move</a></p>
    </div>
    <p class="tally" id="tally" aria-live="polite"></p>
  </section>
  ${guest ? `<div class="notice">${ICON.user}<p>You are browsing as a guest. <a href="#account">Create an account</a> to keep your shortlist after you close this tab.</p></div>` : ''}
  <div class="res-grid">
    <details class="tune" id="tune" ${ctx.wide ? 'open' : ''}>
      <summary><h2 class="h-side" id="tune-title">Tune your priorities</h2></summary>
      <div class="tune-body">
      <p class="hint">Move a slider and the list re-ranks.</p>
      ${FACTORS.map(([k, label]) => `
        <label class="tune-row" for="w-${k}"><span>${label}<output class="num" id="o-w-${k}" for="w-${k}">${shares[k]}%</output></span>
        <input type="range" id="w-${k}" min="0" max="10" step="1" value="${d.weights[k]}" data-weight="${k}"></label>`).join('')}
      <button class="btn btn-sm btn-ghost" data-act="reset-weights">Reset to default</button>
      <details class="how">
        <summary>How NestMatch ranks homes</summary>
        <p class="small">Each home gets four scores out of 100: affordability (all-in cost against your budget and income), commute (time against your limit), lifestyle (your priorities, first choice counts most) and home fit (furniture, size, move date). Your weights decide how much each counts.</p>
        <p class="small">Deal-breakers hide homes. Homes with serious scam warnings are never ranked; they are listed under "Check before you view". Landlords cannot pay for placement.</p>
      </details>
      </div>
    </details>
    <section class="res-list" aria-label="Homes ranked by fit">
      <div class="res-tools">
        <div class="seg" role="tablist" aria-label="Show matches as">
          <button role="tab" id="mode-list" aria-selected="${ctx.mode !== 'map'}" tabindex="${ctx.mode !== 'map' ? 0 : -1}" aria-controls="cards" data-act="view-mode" data-mode="list">List</button>
          <button role="tab" id="mode-map" aria-selected="${ctx.mode === 'map'}" tabindex="${ctx.mode === 'map' ? 0 : -1}" aria-controls="map-panel" data-act="view-mode" data-mode="map">Map</button>
          <i class="seg-thumb" aria-hidden="true"></i>
        </div>
        <div id="area-chip" aria-live="polite"></div>
      </div>
      <div class="map-panel" id="map-panel" role="tabpanel" aria-labelledby="mode-map" hidden></div>
      <ol class="cards" id="cards" role="tabpanel" aria-labelledby="mode-list"></ol>
      <div id="extra"></div>
      <section class="feedback" aria-labelledby="fb-title" id="feedback"></section>
    </section>
  </div>
  <div class="tray" id="tray" hidden></div>`;
}

export function listHTML(ctx) {
  const d = ctx.state.data;
  const R = rankAll(d.profile, d.weights, reportCounts(), undefined, ctx.state.paused || []);
  const all = R.ranked;
  if (ctx.area) { R.ranked = R.ranked.filter((r) => r.l.area === ctx.area); R.risky = R.risky.filter((r) => r.l.area === ctx.area); }
  const cards = R.ranked.map((r, i) => card(r, ctx, i + 1)).join('')
    || '<li class="empty"><h3>No homes match every answer</h3><p class="muted">Try raising your budget, allowing a longer commute or removing a deal-breaker. The hidden homes below show what ruled each one out.</p><a class="btn btn-sm" href="#review">Edit answers</a></li>';
  const risky = R.risky.length ? `
    <section class="risky-block" aria-labelledby="risky-title">
      <h2 class="h-side" id="risky-title">${ICON.alert} Check before you view (${R.risky.length})</h2>
      <p class="small muted">These homes have serious warning signs, so they are never ranked. We show them even when your answers would hide them, because scams often target people on tight budgets. Do not pay anything before checking.</p>
      <ol class="cards">${R.risky.map((r) => card(r, ctx, 0)).join('')}</ol>
    </section>` : '';
  const hidden = R.hidden.length ? `
    <details class="hidden-block">
      <summary>${R.hidden.length} home${R.hidden.length > 1 ? 's' : ''} hidden by your deal-breakers and our rules</summary>
      <ul>${R.hidden.map((r) => `<li><b>${esc(r.l.title)}</b><span class="small muted">${r.hidden.map(esc).join(' · ')}</span></li>`).join('')}</ul>
    </details>` : '';
  const tally = `<b class="num">${R.total}</b> homes checked · <b class="num">${all.length}</b> ranked · <b class="num">${R.risky.length}</b> to check · <b class="num">${R.hidden.length}</b> hidden`;
  // Map: one pin per area, sized by matches, labelled with the cheapest all-in match.
  const items = Object.keys(AREAS).map((area) => {
    const m = all.filter((r) => r.l.area === area);
    const best = m.length ? Math.min(...m.map((r) => r.c.total)) : 0;
    return { area, title: area, sub: m.length ? `${m.length} match${m.length > 1 ? 'es' : ''} · from ${gbp(best)}` : 'No matches', tone: m.length ? 'good' : 'none', count: m.length };
  });
  const map = mapSVG(items, { hub: d.profile.dest, interactive: true, active: ctx.area });
  const chip = ctx.area ? `<span class="area-chip">Showing homes in <b>${esc(ctx.area)}</b><button class="btn btn-sm btn-ghost" data-act="clear-area">Show all areas</button></span>` : '';
  return { cards, extra: risky + hidden, tally, R, map, chip };
}

export function feedbackHTML(ctx) {
  const fb = ctx.state.data.feedback;
  return `
    <h2 class="h-side" id="fb-title">Was this shortlist useful?</h2>
    <form class="fb-form" data-form="feedback">
      <div class="opts" role="radiogroup" aria-label="Rating">
        ${['Very useful', 'Somewhat', 'Not really'].map((v, i) => `<label class="opt"><input type="radio" name="fb-rating" value="${v}" ${i === 0 ? 'required' : ''}><span>${v}</span></label>`).join('')}
      </div>
      <fieldset><legend>How does NestMatch look and feel to you? <em>(optional)</em></legend>
        <div class="opts">${DESIGN_RATINGS.map((v) => `<label class="opt"><input type="radio" name="fb-design" value="${v}"><span>${v}</span></label>`).join('')}</div>
      </fieldset>
      <label class="field"><span>What would you change? <em>(optional)</em></span><textarea id="fb-comment" name="comment" maxlength="600"></textarea></label>
      <p class="hint">We send your renter group (${esc(segmentLabel(`${ctx.state.data.profile.type}/${ctx.state.data.profile.from}`))}) with it so we can check the design works for every kind of renter. Nothing else.</p>
      <button class="btn btn-sm" type="submit">Send feedback</button>
      ${!ctx.state.online && fb.length ? `<p class="small muted">${fb.length} response${fb.length > 1 ? 's' : ''} saved in this browser.</p>` : ''}
    </form>`;
}

export function reportForm(id) {
  return `
  <form class="report-form" data-form="report" data-id="${id}">
    <fieldset><legend class="small">What is wrong with this listing?</legend>
      ${REPORT_REASONS.map((r, i) => `<label class="check small"><input type="radio" name="reason" value="${esc(r)}" ${i === 0 ? 'checked' : ''}> <span>${esc(r)}</span></label>`).join('')}
    </fieldset>
    <div class="row-actions"><button class="btn btn-sm btn-danger" type="submit">Send report</button><button class="btn btn-sm btn-ghost" type="button" data-act="report-cancel" data-id="${id}">Cancel</button></div>
  </form>`;
}

export function trayHTML(ctx) {
  const n = ctx.state.data.shortlist.length;
  if (!n) return '';
  return `<p><b class="num">${n}</b> of ${MAX_SHORTLIST} shortlisted</p>${n >= 2 ? '<a class="btn btn-primary btn-sm" href="#compare">Compare</a>' : '<span class="small muted">Shortlist one more to compare</span>'}`;
}

export function compare(ctx) {
  const d = ctx.state.data;
  const rows = d.shortlist.map((id) => LISTINGS.find((l) => l.id === id)).filter(Boolean).map((l) => evaluate(l, d.profile, d.weights, reportCounts()[l.id] || 0));
  if (rows.length < 2) {
    return `<section class="narrow"><h1 id="v-title" tabindex="-1" class="h-view">Compare homes</h1><p class="muted">Shortlist at least two homes to compare them side by side.</p><a class="btn btn-primary" href="#results">Back to my matches</a></section>`;
  }
  const best = (fn, hi = true) => { const vals = rows.map(fn); const b = hi ? Math.max(...vals) : Math.min(...vals); return vals.map((v) => v === b); };
  const bScore = best((r) => r.score); const bCost = best((r) => r.c.total, false); const bUp = best((r) => r.c.upfront, false); const bMins = best((r) => r.mins, false);
  const line = (label, fn, mark) => `<tr><th scope="row">${label}</th>${rows.map((r, i) => `<td class="${mark && mark[i] ? 'best' : ''}">${fn(r)}</td>`).join('')}</tr>`;
  return `
  <section aria-labelledby="v-title">
    <div class="res-head"><h1 id="v-title" tabindex="-1" class="h-view">Compare your shortlist</h1><a class="btn btn-sm" href="#results">${ICON.back} Back to matches</a></div>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Comparison table">
      <table class="compare-table">
        <thead><tr><td></td>${rows.map((r) => `<th scope="col">${esc(r.l.title)}<span class="small muted">${esc(r.l.area)}</span></th>`).join('')}</tr></thead>
        <tbody>
          ${line('', (r) => (r.l.img ? `<img class="cmp-img" src="${esc(r.l.img)}" alt="" data-crop="${esc(r.l.crop)}" data-flip="${r.l.flip ? 1 : 0}" width="1600" height="893">` : ''))}
          ${line('Match score', (r) => `<span class="num">${r.score}</span> · ${matchLabel(r.score)}`, bScore)}
          ${line('All-in each month', (r) => `<span class="num">${gbp(r.c.total)}</span>`, bCost)}
          ${line('Rent', (r) => `<span class="num">${gbp(r.c.rent)}</span>`)}
          ${line('Up front', (r) => `<span class="num">${gbp(r.c.upfront)}</span>`, bUp)}
          ${line('Commute', (r) => (d.profile.dest === 'none' ? 'None' : `<span class="num">${r.mins}</span> min`), bMins)}
          ${line('Trust', (r) => trustPill(r.t))}
          ${line('Energy rating', (r) => `EPC ${r.l.epc}`)}
          ${line('Furnished', (r) => (r.l.furnished ? 'Yes' : 'No'))}
          ${line('Pets allowed', (r) => (r.l.pets ? 'Yes' : 'No'))}
          ${line('Available', (r) => MONTHS[r.l.avail])}
          ${line('', (r) => `<a class="btn btn-sm" href="#plan-${r.l.id}">Plan a viewing</a>`)}
        </tbody>
      </table>
    </div>
    <p class="small muted">Highlighted cells are the best in each row.</p>
  </section>`;
}

export function plan(ctx, id) {
  const d = ctx.state.data; const p = d.profile;
  const l = LISTINGS.find((x) => x.id === id);
  if (!l || l.policyBlock) return `<section class="narrow"><h1 id="v-title" tabindex="-1" class="h-view">Home not found</h1><p class="muted">This listing is not available.</p><a class="btn btn-primary" href="#results">Back to my matches</a></section>`;
  const r = evaluate(l, p, d.weights || DEFAULT_WEIGHTS, reportCounts()[l.id] || 0);
  const g = needsGuarantor(l.rent, p.income);
  const savings = p.savings === '' ? null : Number(p.savings);
  const checks = d.checks[id] || [];
  const groups = [
    ['Before the viewing', [
      'Book through NestMatch messages so there is a record',
      r.t.level !== 'low' ? 'Ask the landlord about each trust warning listed below' : 'Confirm the viewing time and the address of the meeting point',
      `Try the journey to ${p.dest === 'none' ? 'the shops you use most' : DESTINATIONS[p.dest]} at the time you would travel`,
      p.priorities.includes('quiet') ? 'Walk past in the evening to hear how noisy the street is' : 'Look up the area on the council website',
    ]],
    ['At the viewing', [
      'Ask to see the gas safety certificate and the EPC',
      `Ask which deposit scheme will protect your deposit${l.scheme ? ` (listing says ${l.scheme})` : ''}`,
      'Check for damp, mould and window seals; run the taps and shower',
      'Check mobile signal in each room',
      l.bills ? 'Ask what the bills-included price covers and any fair-use limits' : 'Ask for recent energy and water bills',
    ]],
    ['Before you pay anything', [
      'Never pay before you have seen the home in person or on a live video call with the agent',
      `Holding deposit must be no more than 1 week's rent (${gbp(r.c.holding)}) and you should get it in writing`,
      'Read the tenancy agreement and ask for the "How to rent" guide',
      'Pay by bank transfer to a business account, never cash or money transfer apps',
    ]],
  ];
  let n = 0;
  const list = groups.map(([title, items]) => `
    <fieldset class="check-group"><legend>${title}</legend>
      ${items.map((t) => { const k = n++; return `<label class="check"><input type="checkbox" data-check="${id}" data-k="${k}" ${checks.includes(k) ? 'checked' : ''}> <span>${esc(t)}</span></label>`; }).join('')}
    </fieldset>`).join('');
  const abroad = p.from === 'abroad';
  const docs = [
    abroad ? 'Passport and your Right to Rent share code from GOV.UK (from your eVisa)' : 'Photo ID or share code for the Right to Rent check',
    p.type === 'student' ? 'Proof of student status (for council tax exemption)' : abroad ? 'UK job offer or contract, or your university acceptance letter' : 'Proof of employment or an offer letter',
    abroad ? 'Last 3 months of bank statements (from home is fine; translate them if needed)' : 'Last 3 months of bank statements or payslips',
  ];
  if (g) docs.push(abroad ? 'A UK guarantor, or a quote from a rent guarantor service (many accept international renters)' : 'Details of a UK guarantor');
  if (abroad) docs.push('A UK phone number and, if you have one, a UK bank account');
  const flagList = r.t.flags.length ? `<ul class="flag-list">${r.t.flags.map((f) => `<li class="${f.lvl}"><b>${esc(f.text)}</b><span>${esc(f.why)}</span></li>`).join('')}</ul>` : '<p class="small ok-text">No warnings on this listing.</p>';
  return `
  <section aria-labelledby="v-title" class="plan">
    <div class="res-head"><div><h1 id="v-title" tabindex="-1" class="h-view">Viewing plan</h1><p class="muted">${esc(l.title)} · ${esc(l.area)}</p></div><a class="btn btn-sm" href="#results">${ICON.back} Back to matches</a></div>
    ${l.img ? `<div class="plan-hero"><img src="${esc(l.img)}" alt="Illustrative photo for ${esc(l.title)}" width="1600" height="893" data-crop="${esc(l.crop)}" data-flip="${l.flip ? 1 : 0}"></div>` : ''}
    <div class="plan-grid">
      <div class="plan-main">
        <section class="book" id="book" aria-labelledby="book-title" data-id="${esc(l.id)}"></section>
        <p class="progress-text small" id="plan-progress" aria-live="polite">${checks.length} of ${n} done</p>
        ${list}
      </div>
      <aside class="plan-side">
        <div class="sum-box">
          <div class="ring" data-score="${r.score}" role="img" aria-label="Match score ${r.score} out of 100"><b class="num">${r.score}</b></div>
          <dl>
            <div><dt>All-in each month</dt><dd class="num">${gbp(r.c.total)}</dd></div>
            <div><dt>Up front</dt><dd class="num">${gbp(r.c.upfront)}${savings !== null ? `<span class="small ${savings >= r.c.upfront ? 'ok-text' : 'bad-text'}">${savings >= r.c.upfront ? 'Covered by your savings' : `${gbp(r.c.upfront - savings)} short`}</span>` : ''}</dd></div>
            <div><dt>Guarantor</dt><dd>${g === null ? 'Add your income to check' : g ? 'Likely needed. Many agents ask for annual income of 30 times the monthly rent.' : 'Probably not needed'}</dd></div>
          </dl>
        </div>
        <div><h2 class="h-side">Trust warnings</h2>${flagList}</div>
        <div><h2 class="h-side">Documents to have ready</h2><ul class="doc-list">${docs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      </aside>
    </div>
  </section>`;
}
