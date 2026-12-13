// "What can I afford?" budget planner and the "My move" hub.

import { LISTINGS, KIND } from '../data/listings.js';
import { costs, trust } from '../core/engine.js';
import { planBudget, SPEND_FIELDS, SPEND_TYPICAL, HOUSING_SHARE, LANDLORD_MULTIPLE } from '../core/budget.js';
import { FROM, TENANCY_MONTHS, BILL_LINES, checklist, keyDates, compareBills } from '../core/move.js';
import { esc, gbp, ICON } from './dom.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const fromLabel = (k) => (FROM.find((f) => f[0] === k) || FROM[1])[1];
const fmtDay = (s) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// ---------- budget planner ----------

export function budgetView(ctx) {
  const d = ctx.state.data; const p = d.profile; const pl = d.planner;
  const num = (id, field, value, ph, hint, attrs = '') => `
    <label class="field"><span>${field}</span>
      <span class="money-in"><i aria-hidden="true">£</i><input type="number" id="${id}" inputmode="numeric" min="0" step="10" value="${esc(value)}" placeholder="${esc(ph)}" ${attrs}></span>
      ${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  return `
  <section class="planner" aria-labelledby="v-title">
    <div class="res-head"><div>
      <h1 id="v-title" tabindex="-1" class="h-view">What can I afford?</h1>
      <p class="muted">Start from your pay, take off what you spend and save each month, and see what is really left for a home. Then check it against what landlords ask for.</p>
    </div>${d.done ? `<a class="btn btn-sm" href="#results">${ICON.back} Back to matches</a>` : ''}</div>
    <div class="plan-grid">
      <form class="pl-form" data-form="planner" novalidate>
        <fieldset class="check-group"><legend>1. Your pay</legend>
          ${num('pl-income', 'Take-home pay each month', p.income, 'e.g. 2,700', 'What reaches your bank account after tax.', 'data-field="income" data-num max="20000"')}
          ${num('pl-gross', 'Or your yearly salary before tax <em>(optional)</em>', pl.gross, 'e.g. 36,000', 'Landlords check this figure. If you only give your salary we estimate take-home pay (England, income tax and National Insurance only).', 'data-plan="gross" max="500000"')}
        </fieldset>
        <fieldset class="check-group"><legend>2. What you spend each month</legend>
          ${SPEND_FIELDS.map(([k, label, hint]) => num(`pl-${k}`, label, pl[k], `typical ${SPEND_TYPICAL[k]}`, hint, `data-plan="${k}" max="20000"`)).join('')}
          <button type="button" class="btn btn-sm btn-ghost" data-act="plan-typical">Fill the empty boxes with typical London amounts</button>
        </fieldset>
        <fieldset class="check-group"><legend>3. What you want to save</legend>
          ${num('pl-saving', 'Saving goal each month <em>(optional)</em>', pl.saving, 'e.g. 200', 'For emergencies, a holiday or your next deposit.', 'data-plan="saving" max="20000"')}
        </fieldset>
        <fieldset class="check-group"><legend>4. How much of your pay can go on housing?</legend>
          <div class="opts">
            <label class="opt"><input type="radio" name="pl-level" value="comfortable" data-plan="level" ${pl.level !== 'stretch' ? 'checked' : ''}><span>Comfortable: up to ${pct(HOUSING_SHARE.comfortable)}</span></label>
            <label class="opt"><input type="radio" name="pl-level" value="stretch" data-plan="level" ${pl.level === 'stretch' ? 'checked' : ''}><span>Stretch: up to ${pct(HOUSING_SHARE.stretch)}</span></label>
          </div>
          <p class="hint">"Housing" means rent plus bills, council tax and travel. Above ${pct(HOUSING_SHARE.comfortable)} of take-home pay, an unexpected bill can quickly become debt.</p>
        </fieldset>
      </form>
      <aside class="pl-out" id="pl-out" aria-live="polite">${budgetResult(ctx)}</aside>
    </div>
  </section>`;
}

export function budgetResult(ctx) {
  const d = ctx.state.data;
  const r = planBudget(d.planner, d.profile);
  if (!r.ready) return `<div class="sum-box pl-empty"><p><b>Add your take-home pay or salary</b></p><p class="small muted">We will show what is left for a home after your everyday spending and savings.</p></div>`;
  const parts = [['house', 'Housing', r.allIn], ['spend', 'Everyday spending', r.spend], ['save', 'Saving', r.saving], ['free', 'Left over', Math.max(0, r.takeHome - r.allIn - r.spend - r.saving)]];
  const bar = parts.filter(([, , v]) => v > 0).map(([k, label, v]) => `<i class="pl-${k}" data-w="${(v / r.takeHome) * 100}" title="${label}: ${gbp(v)}"></i>`).join('');
  const over = r.left < 0;
  const limitText = r.allInLimit === 'left'
    ? `This is what is left after spending and saving. It is less than ${pct(HOUSING_SHARE[r.level])} of your pay (${gbp(r.share)}).`
    : `What is left (${gbp(r.left)}) is more, but we cap housing at ${pct(HOUSING_SHARE[r.level])} of your take-home pay${r.level === 'comfortable' ? `. Stretching to ${pct(HOUSING_SHARE.stretch)} would allow ${gbp(Math.min(r.left, r.shares.stretch))}` : ''}.`;
  const lord = r.rentLimit === 'landlord';
  const areas = r.areas.slice(0, 5);
  return `
    <div class="sum-box pl-sum">
      <p class="small muted">You can spend up to</p>
      <p class="pl-big num">${gbp(r.allIn)}<span> a month on a home, all-in</span></p>
      <div class="pl-bar" role="img" aria-label="${parts.map(([, l, v]) => `${l} ${gbp(v)}`).join(', ')}">${bar}</div>
      <ul class="pl-key small">${parts.map(([k, l, v]) => `<li><i class="pl-${k}" aria-hidden="true"></i>${l} <b class="num">${gbp(v)}</b></li>`).join('')}</ul>
      <dl class="pl-steps">
        <div><dt>Take-home pay${r.takeHomeEstimated ? ' (estimated)' : ''}</dt><dd class="num">${gbp(r.takeHome)}</dd></div>
        <div><dt>Minus everyday spending</dt><dd class="num">−${gbp(r.spend)}</dd></div>
        <div><dt>Minus saving</dt><dd class="num">−${gbp(r.saving)}</dd></div>
        <div class="tot"><dt>Left for a home</dt><dd class="num ${over ? 'bad-text' : ''}">${gbp(r.left)}</dd></div>
      </dl>
      <p class="small">${over ? `<b class="bad-text">Your spending and saving are more than your pay.</b> Lower them to make room for rent.` : esc(limitText)}</p>
    </div>
    <div class="sum-box pl-rent">
      <h2 class="h-side">So look for rent up to <span class="num">${gbp(r.maxRent)}</span></h2>
      <p class="small">About <b class="num">${gbp(r.extras.total)}</b> of your budget goes on top of rent: energy ${gbp(r.extras.energy)}, water ${gbp(r.extras.water)}, broadband ${gbp(r.extras.broadband)}, council tax ${gbp(r.extras.council)} and travel ${gbp(r.extras.travel)}. These are typical figures for your answers across NestMatch homes.</p>
    </div>
    <div class="sum-box pl-lord ${lord ? 'warn' : ''}">
      <h2 class="h-side">${ICON.shield} Landlord income check</h2>
      <p class="small">Many agents look for yearly income of at least ${LANDLORD_MULTIPLE} times the monthly rent. ${r.grossGiven ? `With a salary of <b class="num">${gbp(r.yearly)}</b>, that points to rent up to <b class="num">${gbp(r.landlordRent)}</b>.` : `<b>Rough estimate only:</b> using your take-home pay (<b class="num">${gbp(r.yearly)}</b> a year), that points to rent up to <b class="num">${gbp(r.landlordRent)}</b>. Agents use pay before tax, so add your salary for a closer figure.`} This is a guide, not a decision: each agent sets its own rules.</p>
      ${lord ? `<p class="small"><b>This is lower than your budget allows</b>, so it sets your rent limit. For a dearer home you may need a UK guarantor or a guarantor service.</p>` : ''}
    </div>
    <div class="sum-box pl-fit">
      <h2 class="h-side">${r.fits} of the ${r.total} homes NestMatch can recommend fit</h2>
      ${areas.length ? `<ul class="pl-areas">${areas.map((a) => `<li><b>${esc(a.area)}</b><span class="small muted">${a.n} home${a.n > 1 ? 's' : ''} from <span class="num">${gbp(a.cheapest)}</span> · ${a.kinds.map((k) => esc(KIND[k])).join(', ')}</span></li>`).join('')}</ul>` : '<p class="small">None yet at this budget.</p>'}
      ${r.guarantor ? `<p class="small muted">${r.guarantor} more fit your budget but would need a guarantor.</p>` : ''}
      ${r.tight ? `<p class="small">At this budget, rooms in shared homes and zones 3 and 4 are the realistic options. Bills-included rooms make costs predictable.</p>` : ''}
      <button class="btn btn-primary" data-act="plan-use" data-budget="${r.budget}" data-income="${r.takeHome}">Use ${gbp(r.budget)} as my budget</button>
      <p class="hint">${r.budget > r.allIn ? `NestMatch's lowest budget setting is ${gbp(r.budget)}, which is more than this plan allows. ` : ''}${d.done ? 'Your matches will re-rank with this budget.' : 'We will carry it into your answers.'}</p>
    </div>`;
}

// ---------- my move ----------

function homeOptions(d) {
  const ok = LISTINGS.filter((l) => !l.policyBlock);
  const short = d.shortlist.map((id) => ok.find((l) => l.id === id)).filter(Boolean);
  const risky = (l) => trust(l).level === 'high';
  const rest = ok.filter((l) => !d.shortlist.includes(l.id) && !risky(l)).sort((a, b) => a.title.localeCompare(b.title));
  const warn = ok.filter((l) => !d.shortlist.includes(l.id) && risky(l));
  const opt = (l) => `<option value="${l.id}" ${d.move.home === l.id ? 'selected' : ''}>${esc(l.title)} (${gbp(l.rent)})</option>`;
  return `<option value="">Not chosen yet</option>${short.length ? `<optgroup label="Your shortlist">${short.map(opt).join('')}</optgroup>` : ''}<optgroup label="Other homes">${rest.map(opt).join('')}</optgroup>${warn.length ? `<optgroup label="Warning signs: check before you view">${warn.map(opt).join('')}</optgroup>` : ''}`;
}

export function moveView(ctx) {
  const d = ctx.state.data; const p = d.profile; const m = d.move;
  const groups = checklist(p.from);
  const keys = groups.flatMap((g) => g.items.map((i) => i.k));
  const doneN = keys.filter((k) => m.done.includes(k)).length;
  const home = LISTINGS.find((l) => l.id === m.home && !l.policyBlock);
  const dates = keyDates(m.start, m.months, m.paid);
  const today = new Date().toISOString().slice(0, 10);
  const next = dates.find((x) => x.at >= today);
  return `
  <section class="move" aria-labelledby="v-title">
    <div class="res-head"><div>
      <h1 id="v-title" tabindex="-1" class="h-view">My move</h1>
      <p class="muted">Everything to do once you have found a home, in order, with your key dates and a check on your real bills. Your progress is saved${ctx.state.user ? ' to your account' : ' in this tab. <a href="#account">Create an account</a> to keep it'}.</p>
    </div><span class="pill">${esc(fromLabel(p.from))} · <a href="#step-1">change</a></span></div>
    <div class="plan-grid">
      <div class="plan-main">
        <div class="mv-progress"><div class="mv-track"><i data-w="${keys.length ? (doneN / keys.length) * 100 : 0}"></i></div><p class="small" id="mv-count" aria-live="polite">${doneN} of ${keys.length} done</p></div>
        ${groups.map((g) => `
          <fieldset class="check-group"><legend>${esc(g.title)}</legend>
            ${g.items.map((i) => `<label class="check"><input type="checkbox" data-move-check="${i.k}" ${m.done.includes(i.k) ? 'checked' : ''}> <span>${esc(i.text)}</span></label>`).join('')}
          </fieldset>`).join('')}
      </div>
      <aside class="plan-side">
        <div class="sum-box mv-setup">
          <label class="field"><span>Your new home</span><select id="mv-home" data-move="home">${homeOptions(d)}</select></label>
          <div class="mv-row">
            <label class="field"><span>Move-in date</span><input type="date" id="mv-start" data-move="start" value="${esc(m.start)}"></label>
            <label class="field"><span>Deposit paid on <span class="muted">(optional)</span></span><input type="date" id="mv-paid" data-move="paid" value="${esc(m.paid || '')}"></label>
            <label class="field"><span>Tenancy length</span><select id="mv-months" data-move="months">${TENANCY_MONTHS.map((n) => `<option value="${n}" ${m.months === n ? 'selected' : ''}>${n} months</option>`).join('')}</select></label>
          </div>
          ${home ? `<a class="small" href="#plan-${home.id}">Open the viewing plan for this home</a>` : ''}
        </div>
        <div><h2 class="h-side">${ICON.info} Key dates</h2>
          ${dates.length ? `<ol class="mv-dates">${dates.map((x) => `<li class="${x === next ? 'next' : x.at < today ? 'past' : ''}"><span class="num small">${fmtDay(x.at)}</span><b>${esc(x.title)}</b><span class="small muted">${esc(x.text)}</span></li>`).join('')}</ol>` : '<p class="small muted">Add your move-in date to see when your deposit must be protected, any break clause, and when to decide whether to stay.</p>'}
        </div>
        <div><h2 class="h-side">Bills check</h2>${home ? billsTable(ctx, home) : '<p class="small muted">Choose your new home and we will show the monthly costs NestMatch estimated, so you can check your real bills against them.</p>'}</div>
      </aside>
    </div>
  </section>`;
}

function billsTable(ctx, home) {
  const c = costs(home, ctx.state.data.profile);
  const a = ctx.state.data.move.actual;
  return `
    <table class="mv-bills"><caption class="small muted">Enter what you actually pay each month.</caption>
      <thead><tr><th scope="col">Cost</th><th scope="col">Estimate</th><th scope="col">You pay</th><th scope="col">Difference</th></tr></thead>
      <tbody>${BILL_LINES.map(([k, label]) => `<tr><th scope="row">${label}</th><td class="num">${gbp(c[k])}</td>
        <td><input type="number" min="0" max="20000" step="1" inputmode="numeric" data-bill="${k}" value="${esc(a[k])}" aria-label="${label} you pay each month"></td>
        <td class="num" id="bd-${k}"></td></tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Total</th><td class="num">${gbp(c.total)}</td><td></td><td class="num" id="bd-total"></td></tr></tfoot>
    </table>
    <div id="mv-tips" aria-live="polite"></div>`;
}

// Fill the difference column and tips without re-rendering the inputs (keeps focus while typing).
export function updateBills(ctx, root) {
  const m = ctx.state.data.move;
  const home = LISTINGS.find((l) => l.id === m.home);
  if (!home || !root.querySelector('.mv-bills')) return;
  const r = compareBills(costs(home, ctx.state.data.profile), m.actual);
  const fmt = (v) => (v === null ? '' : v === 0 ? 'Same' : `${v > 0 ? '+' : '−'}${gbp(Math.abs(v))}`);
  for (const row of r.rows) {
    const cell = root.querySelector(`#bd-${row.k}`);
    cell.textContent = fmt(row.diff);
    cell.className = `num ${row.diff > 0 ? 'bad-text' : row.diff < 0 ? 'ok-text' : ''}`;
  }
  const t = root.querySelector('#bd-total');
  t.textContent = r.entered ? fmt(r.diff) : '';
  t.className = `num ${r.diff > 0 ? 'bad-text' : r.diff < 0 ? 'ok-text' : ''}`;
  root.querySelector('#mv-tips').innerHTML = r.tips.map((x) => `<p class="small notice-sm">${esc(x)}</p>`).join('')
    || (r.entered ? `<p class="small ok-text">${r.diff > 0 ? `You are paying ${gbp(r.diff)} a month more than planned on the lines you filled in.` : 'Your costs are on or under the estimate.'}</p>` : '');
}
