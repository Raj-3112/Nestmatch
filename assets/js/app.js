// NestMatch app controller: hash routing, events, motion between views.

import './core/live-listings.js';
import { SAMPLE_PROFILE, DEFAULT_WEIGHTS } from './core/engine.js';
import { LISTINGS } from './data/listings.js';
import { state, load, save, adoptUser, signedOut, resetGuest, exportData, refreshReports, MAX_SHORTLIST } from './core/store.js';
import * as api from './core/api.js';
import { validEmail, strength } from './core/validation.js';
import { welcome, step, review, sidePanel, validateStep, STEPS } from './ui/onboarding.js';
import { results, listHTML, feedbackHTML, reportForm, trayHTML, compare, plan, weightShares } from './ui/results.js';
import { account, feedbackList } from './ui/account.js';
import { mountBooking, viewingsListHTML } from './ui/booking.js';
import { $, $$, gbp, toast, fillRing, reducedMotion, headerShadow, ICON } from './ui/dom.js';
import { initMotion, refresh as refreshMotion, scrollTop, lenis } from './ui/motion.js';
import { mountMap } from './ui/map.js';
import { mountChat } from './ui/chat.js';
import { budgetView, budgetResult, moveView, updateBills } from './ui/planner.js';
import { SPEND_TYPICAL } from './core/budget.js';
import { checklist } from './core/move.js';

const view = $('#view');
const ctx = { state, open: null, authMode: 'signin', firstResults: true };
let current = '';
let saveTimer;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 250); };
const announce = (msg) => { const a = $('#announcer'); a.textContent = ''; setTimeout(() => { a.textContent = msg; }, 30); };

// ---------- rendering helpers ----------

function applyVars(root = view) {
  $$('[data-w]', root).forEach((el) => el.style.setProperty('--w', el.dataset.w));
  $$('.ring[data-score]', root).forEach((el) => el.style.setProperty('--p', el.dataset.score));
  $$('img[data-crop]', root).forEach((img) => { img.style.objectPosition = img.dataset.crop; });
}

// Cards rise into view as you scroll the results.
const cardIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); cardIO.unobserve(e.target); }
}), { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }) : null;
function observeCards() {
  if (!cardIO || reducedMotion()) return;
  $$('.card:not(.in), .check-group:not(.in), .acc-block:not(.in)', view).forEach((c) => { c.classList.add('rise'); cardIO.observe(c); });
}

// A short, honest "matching" moment: it counts through the real listings the engine checks.
function matchingInterstitial() {
  return new Promise((resolve) => {
    if (reducedMotion()) { resolve(); return; }
    const titles = LISTINGS.map((l) => l.title);
    const ov = document.createElement('div');
    ov.className = 'matching';
    ov.setAttribute('role', 'status');
    ov.innerHTML = `<div class="matching-in"><div class="m-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="m-arc" cx="60" cy="60" r="52"/></svg><b class="num" id="m-n">0</b></div><p class="m-title">Checking London homes against your answers</p><p class="m-item muted" id="m-item"></p></div>`;
    document.body.append(ov);
    void ov.offsetWidth; ov.classList.add('show');
    const n = $('#m-n', ov); const item = $('#m-item', ov);
    let i = 0;
    const step = setInterval(() => {
      i += 1; n.textContent = String(i); item.textContent = titles[(i - 1) % titles.length];
      if (i >= titles.length) {
        clearInterval(step);
        setTimeout(() => { ov.classList.add('hide'); resolve(); setTimeout(() => ov.remove(), 600); }, 260);
      }
    }, 95);
  });
}

function updateHeader() {
  const a = $('#nav-account');
  if (state.user) {
    a.textContent = state.user.name || 'Account';
    a.setAttribute('aria-label', `Account for ${state.user.email}`);
  } else {
    a.textContent = state.online ? 'Sign in' : 'Account';
    a.removeAttribute('aria-label');
  }
  $('#nav-matches').hidden = !state.data.done;
  const mv = $('#nav-move'); if (mv) mv.hidden = !state.data.consent;
  const bu = $('#nav-budget'); if (bu) bu.hidden = !state.data.consent;
}

const ORDER = ['welcome', 'budget', 'step-1', 'step-2', 'step-3', 'step-4', 'step-5', 'review', 'results', 'compare', 'plan', 'move', 'account'];
const rank = (r) => { const i = ORDER.indexOf(r.startsWith('plan-') ? 'plan' : r); return i < 0 ? 0 : i; };

function swap(html, after, routeName) {
  const dir = rank(routeName) >= rank(current) ? 'forward' : 'back';
  const first = !current;
  const apply = () => {
    view.innerHTML = html;
    applyVars();
    if (after) after();
    observeCards();
    $$('.table-scroll, .data-pre', view).forEach((el) => el.setAttribute('data-lenis-prevent', ''));
    refreshMotion(view);
    updateHeader();
    scrollTop(true);
    const h = $('#v-title', view);
    if (h && !first) h.focus({ preventScroll: true });
  };
  current = routeName;
  if (!first && document.startViewTransition && !reducedMotion()) {
    document.documentElement.dataset.dir = dir;
    document.startViewTransition(apply);
  } else apply();
}

// ---------- routes ----------

function route() {
  let h = decodeURIComponent(location.hash.slice(1)) || 'welcome';
  const d = state.data;

  if (h === 'sample') {
    d.consent = true; d.profile = structuredClone(SAMPLE_PROFILE); d.weights = { ...DEFAULT_WEIGHTS }; d.done = true;
    ctx.firstResults = true;
    save();
    history.replaceState(null, '', '#results');
    h = 'results';
    toast('Loaded a sample renter: a graduate starting a city-centre job.');
  }
  const needsConsent = h.startsWith('step-') || ['review', 'results', 'compare', 'budget', 'move'].includes(h) || h.startsWith('plan-');
  if (needsConsent && !d.consent) { history.replaceState(null, '', '#welcome'); h = 'welcome'; }
  if ((['results', 'compare'].includes(h) || h.startsWith('plan-')) && !d.done) { history.replaceState(null, '', '#review'); h = 'review'; }

  if (h === 'welcome') { document.title = 'Find my matches | NestMatch'; return swap(welcome(ctx), null, h); }
  const sm = /^step-([1-5])$/.exec(h);
  if (sm) {
    const i = Number(sm[1]) - 1;
    document.title = `${STEPS[i].title} (step ${i + 1} of 5) | NestMatch`;
    return swap(step(ctx, i), null, h);
  }
  if (h === 'review') { document.title = 'Check your answers | NestMatch'; return swap(review(ctx), null, h); }
  if (h === 'results') { ctx.wide = window.matchMedia('(min-width: 961px)').matches; document.title = 'Your matches | NestMatch'; return swap(results(ctx), mountResults, h); }
  if (h === 'budget') { document.title = 'What can I afford? | NestMatch'; return swap(budgetView(ctx), null, h); }
  if (h === 'move') { document.title = 'My move | NestMatch'; return swap(moveView(ctx), () => updateBills(ctx, view), h); }
  if (h === 'compare') { document.title = 'Compare homes | NestMatch'; return swap(compare(ctx), null, h); }
  if (h.startsWith('plan-')) {
    document.title = 'Viewing plan | NestMatch';
    return swap(plan(ctx, h.slice(5)), () => {
      const box = $('#book', view);
      const listing = box && LISTINGS.find((x) => x.id === box.dataset.id);
      if (listing) mountBooking(box, { listing, state, onChange: () => {} });
    }, h);
  }
  if (h === 'account') {
    document.title = `${!state.online ? 'Account' : state.user ? 'Your account' : ctx.authMode === 'signup' ? 'Create an account' : 'Sign in'} | NestMatch`;
    return swap(account(ctx), mountAccount, h);
  }
  document.title = 'Page not found | NestMatch';
  return swap(`<section class="narrow"><h1 id="v-title" tabindex="-1" class="h-view">We could not find that page</h1><p class="muted">The link may be out of date.</p><a class="btn btn-primary" href="#welcome">Start again</a></section>`, null, h);
}

async function mountAccount() {
  const pre = $('#data-pre');
  if (pre) pre.textContent = exportData();
  const vbox = $('#my-viewings');
  if (vbox) {
    const r = await api.myViewings();
    if (r.ok) state.viewings = r.viewings;
    const title = (id) => (LISTINGS.find((l) => l.id === id) || { title: id }).title;
    if ($('#my-viewings') === vbox) vbox.innerHTML = r.ok ? viewingsListHTML(r.viewings, title) : '<p class="small muted">Could not load your viewings.</p>';
  }
  const box = $('#fb-mine');
  if (box) {
    const r = await api.myFeedback();
    if ($('#fb-mine') === box) box.innerHTML = r.ok ? feedbackList(r.feedback || []) : '<p class="small muted">Could not load your feedback.</p>';
  }
}

// A signed-in request came back 401: the server ended the session (idle or deleted).
function sessionLost() {
  if (!state.user) return;
  signedOut();
  updateHeader();
  toast('You were signed out after 30 minutes without activity. Sign in again to keep saving.');
}

// Re-draw only the planner's answer panel, so typing in the form keeps focus.
function refreshPlanner() {
  const out = $('#pl-out', view);
  if (out) { out.innerHTML = budgetResult(ctx); applyVars(out); }
}

// ---------- results ----------

function mountResults() {
  renderList({ animate: ctx.firstResults });
  ctx.firstResults = false;
  $('#feedback').innerHTML = feedbackHTML(ctx);
  renderTray();
}

function renderTray() {
  const t = $('#tray');
  if (!t) return;
  const html = trayHTML(ctx);
  t.innerHTML = html;
  t.hidden = !html;
}

function renderList({ animate = false, flip = false } = {}) {
  const list = $('#cards');
  if (!list) return null;
  const before = new Map();
  if (flip && !reducedMotion()) $$('.card[data-id]', view).forEach((el) => before.set(el.dataset.id, el.getBoundingClientRect().top));
  const { cards, extra, tally, R, map, chip } = listHTML(ctx);
  list.innerHTML = cards;
  $('#extra').innerHTML = extra;
  $('#tally').innerHTML = tally;
  applyVars(list); applyVars($('#extra'));
  const mp = $('#map-panel');
  mp.innerHTML = map; mountMap(mp);
  $('#area-chip').innerHTML = chip;
  const isMap = ctx.mode === 'map';
  mp.hidden = !isMap; list.hidden = isMap; $('#extra').hidden = isMap;
  $$('.seg [role="tab"]', view).forEach((t) => { const on = t.dataset.mode === (isMap ? 'map' : 'list'); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
  $('.seg', view).classList.toggle('is-map', isMap);
  $$('[data-w]', view).forEach((el) => el.style.setProperty('--w', el.dataset.w));
  const rings = $$('.ring[data-score]', view);
  if (animate) {
    rings.forEach((el) => el.style.setProperty('--p', 0));
    const ringIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      ringIO.unobserve(e.target);
      fillRing(e.target, Number(e.target.dataset.score), 1100);
    }), { threshold: 0.6 }) : null;
    rings.forEach((el, i) => { if (ringIO) ringIO.observe(el); else setTimeout(() => fillRing(el, Number(el.dataset.score), 900), i * 60); });
    $$('#tally b', view).forEach((b) => { b.dataset.count = b.textContent; b.textContent = '0'; });
    refreshMotion($('#tally'));
    if (!reducedMotion()) {
      $$('#cards > .card', view).slice(0, 4).forEach((el, i) => {
        el.classList.add('in');
        el.animate(
          [{ opacity: 0, transform: 'translateY(40px) scale(.98)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
          { duration: 800, delay: 120 + i * 90, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
        );
      });
    }
  } else rings.forEach((el) => el.style.setProperty('--p', el.dataset.score));
  observeCards();
  if (flip && before.size) {
    $$('.card[data-id]', view).forEach((el) => {
      const was = before.get(el.dataset.id);
      if (was === undefined) return;
      const dy = was - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) return;
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' });
    });
  }
  return R;
}

function setOpen(cardEl, open) {
  cardEl.classList.toggle('open', open);
  const det = $('.details', cardEl);
  if (open) det.removeAttribute('inert'); else det.setAttribute('inert', '');
  $('.toggle', cardEl).setAttribute('aria-expanded', String(open));
}

function toggleDetails(id) {
  const cardEl = $(`.card[data-id="${id}"]`, view);
  if (!cardEl) return;
  const open = !cardEl.classList.contains('open');
  $$('.card.open', view).forEach((c) => { if (c !== cardEl) setOpen(c, false); });
  setOpen(cardEl, open);
  ctx.open = open ? id : null;
}

function updateShares() {
  const sh = weightShares(state.data.weights);
  Object.entries(sh).forEach(([k, v]) => { const o = $(`#o-w-${k}`); if (o) o.textContent = `${v}%`; });
}

const STAR = (on) => (on ? ICON.starFill : ICON.star);

// ---------- events ----------

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.getAttribute('aria-disabled') === 'true') return;
  const act = el.dataset.act;
  const d = state.data;

  if (act === 'start') { location.hash = '#step-1'; }
  else if (act === 'sample') { location.hash = '#sample'; }
  else if (act === 'prio') {
    const k = el.dataset.k; const pr = d.profile.priorities;
    const i = pr.indexOf(k);
    if (i >= 0) pr.splice(i, 1); else if (pr.length < 3) pr.push(k); else return;
    saveSoon();
    const scroll = window.scrollY;
    view.innerHTML = step(ctx, 3); applyVars();
    const sf = $('.step-fields', view); if (sf) sf.classList.add('no-anim');
    window.scrollTo(0, scroll);
    const again = $(`[data-k="${k}"]`, view); if (again) again.focus();
  }
  else if (act === 'match') { ctx.area = null; ctx.mode = 'list'; el.disabled = true; d.done = true; save(); ctx.firstResults = true; await matchingInterstitial(); location.hash = '#results'; }
  else if (act === 'toggle') { toggleDetails(el.dataset.id); }
  else if (act === 'ask-bot') { if (window.NestBot) window.NestBot.ask(`Tell me about ${el.dataset.id}`); }
  else if (act === 'view-mode') {
    ctx.mode = el.dataset.mode;
    renderList();
    if (ctx.mode === 'map') { const mp = $('#map-panel'); mp.classList.remove('pop'); void mp.offsetWidth; mp.classList.add('pop'); }
  }
  else if (act === 'map-area') {
    ctx.area = el.dataset.area; ctx.mode = 'list';
    renderList({ animate: true });
    const top = $('.res-tools');
    if (top) { if (lenis) lenis.scrollTo(top, { offset: -90, duration: 1 }); else top.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' }); }
    announce(`Showing homes in ${ctx.area}`);
  }
  else if (act === 'clear-area') { ctx.area = null; renderList({ flip: true }); announce('Showing all areas'); }
  else if (act === 'shortlist') {
    const id = el.dataset.id; const sl = d.shortlist; const i = sl.indexOf(id);
    if (i >= 0) sl.splice(i, 1);
    else if (sl.length >= MAX_SHORTLIST) { toast(`You can compare up to ${MAX_SHORTLIST} homes. Remove one first.`); return; }
    else sl.push(id);
    save();
    const on = sl.includes(id);
    $$(`[data-act="shortlist"][data-id="${id}"]`, view).forEach((b) => {
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `${STAR(on)} ${on ? 'Shortlisted' : 'Shortlist'}`;
    });
    renderTray();
    announce(on ? 'Added to shortlist' : 'Removed from shortlist');
  }
  else if (act === 'reset-weights') {
    d.weights = { ...DEFAULT_WEIGHTS }; save();
    Object.entries(d.weights).forEach(([k, v]) => { const inp = $(`#w-${k}`); if (inp) inp.value = v; });
    updateShares(); renderList({ flip: true });
    announce('Weights reset. List re-ranked.');
  }
  else if (act === 'report-open') {
    const box = $(`[data-report="${el.dataset.id}"]`, view);
    box.innerHTML = reportForm(el.dataset.id);
    $('input', box).focus();
  }
  else if (act === 'report-cancel') {
    const box = $(`[data-report="${el.dataset.id}"]`, view);
    box.innerHTML = `<button class="btn btn-sm btn-danger" data-act="report-open" data-id="${el.dataset.id}">${ICON.flag} Report a problem</button>`;
    $('button', box).focus();
  }
  else if (act === 'plan-typical') {
    let n = 0;
    for (const [k, v] of Object.entries(SPEND_TYPICAL)) { if (d.planner[k] === '') { d.planner[k] = v; const inp = $(`#pl-${k}`); if (inp) inp.value = v; n += 1; } }
    save(); refreshPlanner();
    announce(n ? `Filled ${n} boxes with typical amounts. Change any that are different for you.` : 'Every box already has an amount.');
  }
  else if (act === 'plan-use') {
    d.profile.budget = Number(el.dataset.budget);
    if (d.profile.income === '') d.profile.income = Number(el.dataset.income);
    save();
    toast(`Budget set to ${gbp(d.profile.budget)} a month all-in.`);
    if (d.done) { ctx.firstResults = true; location.hash = '#results'; } else location.hash = '#step-2';
  }
  else if (act === 'auth-mode') { ctx.authMode = el.dataset.mode; route(); }
  else if (act === 'pw-toggle') {
    const inp = $('#a-pw'); const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    el.textContent = show ? 'Hide' : 'Show';
    el.setAttribute('aria-pressed', String(show));
  }
  else if (act === 'signout') {
    el.disabled = true;
    await api.signOut();
    signedOut(); ctx.firstResults = true; ctx.authMode = 'signin';
    toast('Signed out.');
    location.hash = '#welcome';
    if (current === 'welcome') route();
  }
  else if (act === 'clear-guest') {
    resetGuest(); ctx.firstResults = true;
    toast('Your answers were deleted.');
    if (location.hash === '#welcome') route(); else location.hash = '#welcome';
  }
});

let rerankTimer;
document.addEventListener('input', (e) => {
  const el = e.target;
  const d = state.data; const p = d.profile;
  if (el.dataset.weight) {
    d.weights[el.dataset.weight] = Number(el.value);
    updateShares(); saveSoon();
    clearTimeout(rerankTimer);
    rerankTimer = setTimeout(() => renderList({ flip: true }), 60);
    return;
  }
  if (el.id === 'a-pw' && $('.meter i')) {
    const s = strength(el.value);
    $('.meter i').dataset.level = String(s.level);
    $('#a-pw-strength').textContent = el.value ? `Strength: ${s.label}.` : '';
    return;
  }
  if (el.dataset.plan) {
    const k = el.dataset.plan;
    d.planner[k] = k === 'level' ? el.value : el.value === '' ? '' : Math.max(0, Math.round(Number(el.value)) || 0);
    saveSoon(); refreshPlanner();
    return;
  }
  if (el.dataset.bill) {
    d.move.actual[el.dataset.bill] = el.value === '' ? '' : Math.max(0, Math.round(Number(el.value)) || 0);
    saveSoon(); updateBills(ctx, view);
    return;
  }
  const f = el.dataset.field;
  if (!f) return;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if ('num' in el.dataset && v !== '') v = Number(v);
  if (f === 'consent') {
    d.consent = v; save();
    $$('[data-needs-consent]').forEach((b) => { b.disabled = !v; });
    return;
  }
  if (f.startsWith('deal.')) p.deal[f.slice(5)] = v;
  else if (f === 'moveIn') p.moveIn = Number(v);
  else if (f === 'name') p.name = String(v).slice(0, 40);
  else p[f] = v;
  saveSoon();
  const out = $(`#o-${f}`);
  if (out) out.textContent = f === 'budget' ? gbp(v) : f === 'days' ? `${v} day${v > 1 ? 's' : ''}` : f === 'maxCommute' ? `${v} min` : String(v);
  if (f === 'dest') { const t = $('.travel-detail', view); if (t) t.hidden = v === 'none'; }
  const form = $('.step-card', view);
  if (form) $('#side').innerHTML = sidePanel(Number(form.dataset.step), p);
  if (f === 'income') refreshPlanner();
});

document.addEventListener('keydown', (e) => {
  const pin = e.target.closest && e.target.closest('[data-act="map-area"]');
  if (pin && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pin.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  // List / Map tabs: arrow keys, Home and End move between tabs (WAI-ARIA tabs pattern).
  const tab = e.target.closest && e.target.closest('[role="tab"][data-act="view-mode"]');
  if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    const tabs = [...tab.parentElement.querySelectorAll('[role="tab"]')];
    const i = tabs.indexOf(tab);
    const next = e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    next.click(); const again = document.getElementById(next.id); if (again) again.focus();
  }
});

document.addEventListener('change', (e) => {
  // Some browsers fire only change for radios.
  if (e.target.type === 'radio' && e.target.dataset.field) e.target.dispatchEvent(new Event('input', { bubbles: true }));
  const mvf = e.target.dataset && e.target.dataset.move;
  if (mvf) {
    const m = state.data.move;
    m[mvf] = mvf === 'months' ? Number(e.target.value) : e.target.value;
    save();
    const id = e.target.id; const y = window.scrollY;
    view.innerHTML = moveView(ctx); applyVars(); updateBills(ctx, view);
    window.scrollTo(0, y); const again = $(`#${id}`, view); if (again) again.focus();
    return;
  }
  const mc = e.target.closest('[data-move-check]');
  if (mc) {
    const m = state.data.move; const k = mc.dataset.moveCheck; const i = m.done.indexOf(k);
    if (mc.checked && i < 0) m.done.push(k);
    if (!mc.checked && i >= 0) m.done.splice(i, 1);
    save();
    const keys = checklist(state.data.profile.from).flatMap((g) => g.items.map((x) => x.k));
    const n = keys.filter((x) => m.done.includes(x)).length;
    $('#mv-count').textContent = `${n} of ${keys.length} done`;
    const bar = $('.mv-track i', view); if (bar) bar.style.setProperty('--w', keys.length ? (n / keys.length) * 100 : 0);
    if (n === keys.length) toast('Everything on your moving list is done. Enjoy your new home.');
    return;
  }
  const c = e.target.closest('[data-check]');
  if (c) {
    const id = c.dataset.check; const k = Number(c.dataset.k);
    const list = state.data.checks[id] || (state.data.checks[id] = []);
    const i = list.indexOf(k);
    if (c.checked && i < 0) list.push(k);
    if (!c.checked && i >= 0) list.splice(i, 1);
    save();
    const total = $$('[data-check]', view).length;
    $('#plan-progress').textContent = `${list.length} of ${total} done`;
    if (list.length === total) toast('Checklist complete. Good luck with the viewing.');
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target;
  e.preventDefault();
  const d = state.data;

  if (form.classList.contains('step-card')) {
    const i = Number(form.dataset.step);
    const errs = validateStep(i, d.profile);
    $$('.error', form).forEach((x) => { x.hidden = true; });
    $$('[aria-invalid]', form).forEach((x) => x.removeAttribute('aria-invalid'));
    const keys = Object.keys(errs);
    if (keys.length) {
      keys.forEach((k) => { const m = $(`#e-${k}`); m.textContent = errs[k]; m.hidden = false; $(`#f-${k}`).setAttribute('aria-invalid', 'true'); });
      $(`#f-${keys[0]}`).focus();
      return;
    }
    save();
    location.hash = i < STEPS.length - 1 ? `#step-${i + 2}` : '#review';
    return;
  }

  if (form.dataset.form === 'report') {
    const id = form.dataset.id;
    const reason = String(new FormData(form).get('reason') || '');
    const btn = $('button[type="submit"]', form); btn.disabled = true;
    if (state.online) {
      const r = await api.report(id, reason);
      if (!r.ok) {
        btn.disabled = false;
        if (r.status === 401) { sessionLost(); }
        toast(r.error || 'Could not send the report. Try again.');
        return;
      }
      await refreshReports();
    } else {
      d.localReports[id] = (d.localReports[id] || 0) + 1;
      save();
    }
    toast('Report sent. Listings with 3 or more reports are paused for review.');
    announce(`Reported: ${reason}`);
    ctx.open = id;
    renderList({ flip: true });
    return;
  }

  if (form.dataset.form === 'feedback') {
    const fd = new FormData(form);
    const rating = String(fd.get('fb-rating') || '');
    const comment = String(fd.get('comment') || '').slice(0, 600);
    const design = String(fd.get('fb-design') || '');
    const segment = `${d.profile.type}/${d.profile.from}`;
    if (!rating) { toast('Choose how useful the shortlist was.'); return; }
    const btn = $('button[type="submit"]', form); btn.disabled = true;
    if (state.online) {
      const r = await api.feedback(rating, comment, design, segment);
      if (!r.ok) { btn.disabled = false; toast(r.error || 'Could not send feedback. Try again.'); return; }
    } else {
      d.feedback.push({ rating, comment, design, segment, at: new Date().toISOString() });
      save();
    }
    $('#feedback').innerHTML = `<h2 class="h-side" id="fb-title">Thanks for the feedback</h2><p class="small muted">${state.online ? 'It helps us improve the matching.' : 'Saved in this browser.'}</p>`;
    toast('Feedback sent.');
    return;
  }

  if (form.dataset.form === 'signin' || form.dataset.form === 'signup') {
    const fd = new FormData(form);
    const btn = $('button[type="submit"]', form);
    const err = $('#a-form-err');
    err.hidden = true;
    $$('.error', form).forEach((x) => { x.hidden = true; });
    $$('[aria-invalid]', form).forEach((x) => x.removeAttribute('aria-invalid'));
    const email = String(fd.get('email') || '');
    const password = String(fd.get('password') || '');
    if (!validEmail(email)) return fieldError('a-email', 'Enter an email address like name@example.com.');
    if (!password) return fieldError('a-pw', 'Enter your password.');
    const signup = form.dataset.form === 'signup';
    btn.disabled = true; const label = btn.textContent; btn.textContent = signup ? 'Creating account…' : 'Signing in…';
    const res = signup ? await api.signUp({ email, password, name: fd.get('name') }) : await api.signIn({ email, password });
    btn.disabled = false; btn.textContent = label;
    if (!res.ok) {
      if (res.field === 'email') return fieldError('a-email', res.error);
      if (res.field === 'password') return fieldError('a-pw', res.error);
      err.textContent = res.error || 'Something went wrong. Try again.'; err.hidden = false;
      return;
    }
    $('#a-pw').value = '';
    ctx.authMode = 'signin';
    const outcome = await adoptUser(res.user);
    ctx.firstResults = true;
    toast(outcome === 'restored' ? 'Signed in. Your saved matches are back.' : signup ? 'Account created. Your answers are saved to it.' : 'Signed in. Your answers are saved to your account.');
    if (state.data.done) location.hash = '#results'; else route();
    return;
  }

  if (form.dataset.form === 'delete') {
    const pw = String(new FormData(form).get('password') || '');
    const err = $('#del-err');
    err.hidden = true;
    if (!pw) { err.textContent = 'Enter your password.'; err.hidden = false; return; }
    const btn = $('button[type="submit"]', form); btn.disabled = true;
    const r = await api.deleteAccount(pw);
    btn.disabled = false;
    if (!r.ok) {
      if (r.status === 401 && !r.error?.includes('Password')) { sessionLost(); route(); return; }
      err.textContent = r.error || 'Could not delete the account.'; err.hidden = false; return;
    }
    signedOut(); ctx.firstResults = true; ctx.authMode = 'signin';
    toast('Account deleted.');
    location.hash = '#welcome';
  }
});

function fieldError(id, msg) {
  const inp = $(`#${id}`); const m = $(`#${id}-err`);
  inp.setAttribute('aria-invalid', 'true');
  m.textContent = msg; m.hidden = false;
  inp.focus();
}

window.addEventListener('nm:session-lost', () => { sessionLost(); if (current === 'account') route(); });

// Re-check the session when the tab comes back into view.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !state.user) return;
  const r = await api.me();
  if (r.ok && !r.user) sessionLost();
});

// ---------- boot ----------
headerShadow();
initMotion();
// NestBot reads the renter's answers so its replies use their own matches.
window.NestBotContext = () => (state.data.done ? state.data.profile : null);
mountChat();
view.innerHTML = '<p class="loading muted">Loading NestMatch…</p>';
load().then(() => {
  window.addEventListener('hashchange', route);
  route();
});
