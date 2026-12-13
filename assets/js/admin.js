// NestMatch admin dashboard. Every request is checked on the server (session + admin flag);
// this page only decides what to show.

import './core/live-listings.js';
import * as api from './core/api.js';
import { LISTINGS, KIND, AREAS } from './data/listings.js';
import { esc, toast, reducedMotion, $, $$ } from './ui/dom.js';
import { initMotion, refresh } from './ui/motion.js';
import { longDay, MODE_LABEL, statusPill } from './ui/booking.js';
import { setCustomListings } from './core/property.js';
import { EMPTY, formHTML, readForm, previewHTML, shrinkPhoto } from './ui/property-form.js';

const main = $('#main');
const announce = (m) => { const a = $('#announcer'); a.textContent = ''; setTimeout(() => { a.textContent = m; }, 30); };
let byId = Object.fromEntries(LISTINGS.map((l) => [l.id, l]));
let editing = null; // null = form closed, '' = adding, 'nm-2xx' = editing
let uploadData = ''; // resized photo waiting to be sent
const armedDelete = new Map();
import { RATINGS, DESIGN_RATINGS, segmentLabel } from './core/validation.js';
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
let data = null;
let filter = 'review';
const armed = new Map(); // listing id -> timeout for "confirm clear"

initMotion();

function gate(title, body, action) {
  main.innerHTML = `<section class="gate" data-reveal><h1>${esc(title)}</h1><p class="muted">${body}</p>${action || ''}</section>`;
  refresh(main);
}

async function boot() {
  if (!(await api.available())) return gate('The admin server is offline', 'The admin dashboard needs the NestMatch server. Run <code>npm start</code> and open this page from the address it prints.');
  const me = await api.me();
  if (!me.user) return gate('Sign in to continue', 'Sign in with an admin account, then come back to this page.', '<a class="btn btn-primary" href="app.html#account">Go to sign in</a>');
  $('#admin-who').textContent = me.user.name || me.user.email;
  if (!me.user.isAdmin) return gate('Admins only', `You are signed in as <b>${esc(me.user.email)}</b>, which is not an admin account.`, '<a class="btn" href="app.html">Back to NestMatch</a>');
  await load(true);
}

async function load(first = false, { flip = false } = {}) {
  const r = await api.adminOverview();
  if (!r.ok) {
    if (r.status === 401) return gate('Your session ended', 'Sign in again to keep using the admin dashboard.', '<a class="btn btn-primary" href="app.html#account">Go to sign in</a>');
    if (r.status === 403) return gate('Admins only', 'This account is not an admin account.');
    toast(r.error || 'Could not load the dashboard.');
    return;
  }
  data = r;
  setCustomListings(r.custom || []);
  byId = Object.fromEntries(LISTINGS.map((l) => [l.id, l]));
  if (first) renderAll(); else { renderStats(false); renderViewings(); renderProperties(); renderModeration({ flip }); renderFeedback(false); renderUsers(); }
}

function renderAll() {
  main.innerHTML = `
    <header class="admin-head">
      <div><h1 data-split>Moderation desk</h1><p class="muted" id="refreshed"></p></div>
      <button class="btn btn-sm" data-act="refresh">Refresh</button>
    </header>
    <section class="stats" id="stats" aria-label="Overview"></section>
    <section class="panel" id="viewings" aria-labelledby="view-title" data-reveal>
      <div class="panel-head"><div><h2 id="view-title">Viewing requests</h2><p class="muted small">Confirm or decline each request. The renter sees the status and your note on their viewing plan and account page.</p></div></div>
      <ul class="rows" id="view-rows"></ul>
    </section>
    <section class="panel" id="properties" aria-labelledby="prop-title" data-reveal>
      <div class="panel-head">
        <div><h2 id="prop-title">Properties</h2><p class="muted small">Add homes to NestMatch. They are ranked, costed and scam-checked like every other home, and renters see them straight away.</p></div>
        <button class="btn btn-sm btn-primary" data-act="pf-new">Add property</button>
      </div>
      <div id="pf-wrap"></div>
      <ul class="rows" id="prop-rows"></ul>
    </section>
    <section class="panel" id="moderation" aria-labelledby="mod-title" data-reveal>
      <div class="panel-head">
        <div><h2 id="mod-title">Listings and reports</h2><p class="muted small">Pausing a listing hides it from every renter's matches and from NestBot until you restore it.</p></div>
        <div class="seg" role="tablist" aria-label="Show">
          <button role="tab" data-act="filter" data-f="review" aria-selected="true">Needs review</button>
          <button role="tab" data-act="filter" data-f="all" aria-selected="false">All listings</button>
          <i class="seg-thumb" aria-hidden="true"></i>
        </div>
      </div>
      <ul class="rows" id="rows"></ul>
    </section>
    <section class="panel" id="feedback" aria-labelledby="fb-title" data-reveal>
      <div class="panel-head">
        <div><h2 id="fb-title">Tester feedback</h2><p class="muted small">Answers to "Was this shortlist useful?". Use these for Section E of the portfolio.</p></div>
        <button class="btn btn-sm" data-act="copy-feedback">Copy as text</button>
      </div>
      <div class="fb-grid"><div class="fb-bars" id="fb-bars"></div><ol class="fb-list" id="fb-list"></ol></div>
      <div class="design-by">
        <h3>How each renter group sees the design</h3>
        <p class="muted small">From "How does NestMatch look and feel to you?". If one group finds it confusing, test a change with that group before the next release.</p>
        <div class="table-wrap" data-lenis-prevent><table class="users"><thead><tr><th scope="col">Renter group</th><th scope="col">Answers</th>${DESIGN_RATINGS.map((d) => `<th scope="col">${esc(d)}</th>`).join('')}</tr></thead><tbody id="design-rows"></tbody></table></div>
      </div>
    </section>
    <section class="panel" id="users" aria-labelledby="users-title" data-reveal>
      <div class="panel-head"><div><h2 id="users-title">Accounts</h2><p class="muted small">Newest first. Passwords are stored only as scrypt hashes and are never shown.</p></div></div>
      <div class="table-wrap" data-lenis-prevent><table class="users"><thead><tr><th scope="col">Email</th><th scope="col">Name</th><th scope="col">Joined</th><th scope="col">Search done</th><th scope="col">Reports sent</th><th scope="col">Role</th></tr></thead><tbody id="user-rows"></tbody></table></div>
    </section>`;
  renderStats(true); renderViewings(); renderProperties(); renderModeration(); renderFeedback(true); renderUsers();
  refresh(main);
}

function renderStats(animate) {
  const c = data.counts;
  const paused = data.listings.filter((l) => l.status.status === 'paused').length;
  const tiles = [
    ['Viewing requests', c.viewings || 0], ['Homes added', (data.custom || []).length], ['Accounts', c.users], ['Searches completed', c.searches], ['Signed in now', c.sessions],
    ['Listing reports', c.reports], ['Feedback responses', c.feedback], ['Paused listings', paused],
  ];
  $('#stats').innerHTML = tiles.map(([k, v], i) => `<div class="stat" data-reveal data-d="${i * 60}"><span class="stat-n num" ${animate ? `data-count="${v}"` : ''}>${animate ? 0 : v}</span><span class="stat-k">${k}</span></div>`).join('');
  $('#refreshed').textContent = `Updated ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  if (animate) refresh($('#stats'));
  else $$('#stats [data-reveal]').forEach((el) => el.classList.add('in'));
}

function rowHTML(item) {
  const l = byId[item.id];
  const paused = item.status.status === 'paused';
  const armedClear = armed.has(item.id);
  const reasons = item.reasons.map((r) => `<li><span>${esc(r.reason)}</span><b class="num">×${r.n}</b></li>`).join('');
  return `<li class="row${paused ? ' is-paused' : ''}" data-id="${item.id}">
    <div class="row-photo">${l.img ? `<img src="${esc(l.img)}" alt="" width="1600" height="893" loading="lazy" data-crop="${esc(l.crop)}" data-flip="${l.flip ? 1 : 0}">` : '<span class="no-img">No photo</span>'}</div>
    <div class="row-main">
      <h3>${esc(l.title)}${l.custom ? ' <span class="pill pill-plain">Added</span>' : ''}</h3>
      <p class="muted small">${esc(l.id)} · ${esc(l.area)} · zone ${AREAS[l.area].zone} · ${KIND[l.kind]} · £${l.rent.toLocaleString('en-GB')} rent · ${esc(l.landlord)}</p>
      ${l.policyBlock ? `<p class="small policy">Removed automatically: ${esc(l.policyBlock)}</p>` : ''}
      ${reasons ? `<ul class="reasons">${reasons}</ul>` : '<p class="small muted">No reports from renters.</p>'}
      ${paused ? `<p class="small muted">Paused${item.status.by ? ` by ${esc(item.status.by)}` : ''} · ${esc(fmtDate(item.status.at))}${item.status.note ? ` · "${esc(item.status.note)}"` : ''}</p>` : ''}
    </div>
    <div class="row-side">
      <span class="pill ${paused ? 'pill-bad' : 'pill-good'}">${paused ? 'Paused' : 'Live'}</span>
      <span class="count${item.reports ? ' has' : ''}"><b class="num">${item.reports}</b> report${item.reports === 1 ? '' : 's'}</span>
      <div class="row-actions">
        ${paused
          ? `<button class="btn btn-sm btn-primary" data-act="restore" data-id="${item.id}">Restore</button>`
          : `<input class="note" type="text" maxlength="200" placeholder="Reason (optional)" aria-label="Reason for pausing ${esc(l.title)}" data-note="${item.id}"><button class="btn btn-sm btn-danger" data-act="pause" data-id="${item.id}">Pause</button>`}
        ${item.reports ? `<button class="btn btn-sm btn-ghost${armedClear ? ' armed' : ''}" data-act="clear" data-id="${item.id}">${armedClear ? 'Confirm: clear reports' : 'Clear reports'}</button>` : ''}
      </div>
    </div>
  </li>`;
}

function visibleListings() {
  const list = [...data.listings].sort((a, b) => (b.status.status === 'paused') - (a.status.status === 'paused') || b.reports - a.reports || a.id.localeCompare(b.id));
  return filter === 'all' ? list : list.filter((l) => l.reports > 0 || l.status.status === 'paused');
}

function renderModeration({ flip = false } = {}) {
  const ul = $('#rows');
  const before = new Map();
  if (flip && !reducedMotion()) $$('.row', ul).forEach((r) => before.set(r.dataset.id, r.getBoundingClientRect().top));
  const items = visibleListings();
  ul.innerHTML = items.length ? items.map(rowHTML).join('') : `<li class="empty"><h3>Nothing needs review</h3><p class="muted small">No renter has reported a listing and nothing is paused. Switch to "All listings" to pause one manually.</p></li>`;
  $$('img[data-crop]', ul).forEach((img) => { img.style.objectPosition = img.dataset.crop; });
  $$('.seg [role="tab"]', main).forEach((t) => t.setAttribute('aria-selected', String(t.dataset.f === filter)));
  $('.seg', main).classList.toggle('is-map', filter === 'all');
  if (!reducedMotion()) {
    $$('.row', ul).forEach((r, i) => {
      const was = before.get(r.dataset.id);
      if (was !== undefined) {
        const dy = was - r.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
      } else if (!flip) {
        r.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: Math.min(i, 8) * 50, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
      }
    });
  }
}

function renderFeedback(animate) {
  const fb = data.feedback;
  const total = fb.length;
  $('#fb-bars').innerHTML = RATINGS.map((r) => {
    const n = fb.filter((f) => f.rating === r).length;
    const pct = total ? Math.round((n / total) * 100) : 0;
    return `<div class="bar-row"><div class="bar-top"><span>${r}</span><span class="num">${n} · ${pct}%</span></div><div class="track"><i data-pct="${pct}"></i></div></div>`;
  }).join('') + `<p class="small muted">${total} response${total === 1 ? '' : 's'} in total.</p>`;
  const bars = $$('#fb-bars i');
  bars.forEach((b) => b.style.setProperty('--pct', animate && !reducedMotion() ? 0 : b.dataset.pct));
  if (animate && !reducedMotion()) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { bars.forEach((b) => b.style.setProperty('--pct', b.dataset.pct)); io.disconnect(); } }), { threshold: 0.4 });
    io.observe($('#fb-bars'));
  }
  const groups = {};
  for (const f of fb) { if (!f.design) continue; const g = groups[f.segment || ''] || (groups[f.segment || ''] = { n: 0 }); g.n += 1; g[f.design] = (g[f.design] || 0) + 1; }
  const segs = Object.entries(groups).sort((a, b) => b[1].n - a[1].n);
  $('#design-rows').innerHTML = segs.length
    ? segs.map(([s, g]) => `<tr><th scope="row">${esc(segmentLabel(s))}</th><td class="num">${g.n}</td>${DESIGN_RATINGS.map((d) => `<td class="num">${Math.round(((g[d] || 0) / g.n) * 100)}%</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${2 + DESIGN_RATINGS.length}" class="muted small">No design ratings yet. Testers answer it under their matches.</td></tr>`;
  $('#fb-list').innerHTML = total
    ? fb.map((f) => `<li><div class="fb-meta"><b>${esc(f.rating)}</b><span class="muted small">${esc(fmtDate(f.at))} · ${f.account ? 'account' : 'guest'}${f.segment ? ` · ${esc(segmentLabel(f.segment))}` : ''}</span></div>${f.design ? `<p class="small">Design: ${esc(f.design)}</p>` : ''}${f.comment ? `<p>${esc(f.comment)}</p>` : '<p class="muted small">No comment.</p>'}</li>`).join('')
    : '<li class="empty"><h3>No feedback yet</h3><p class="muted small">Ask testers to use "Was this shortlist useful?" under their matches.</p></li>';
}

function renderViewings() {
  const list = data.viewings || [];
  $('#view-rows').innerHTML = list.length ? list.map((v) => {
    const l = byId[v.listingId];
    const open = v.status === 'requested';
    return `<li class="row vrow ${v.status}" data-vid="${v.id}">
      <div class="row-photo">${l && l.img ? `<img src="${esc(l.img)}" alt="" width="1600" height="893" loading="lazy" data-crop="${esc(l.crop)}" data-flip="${l.flip ? 1 : 0}">` : ''}</div>
      <div class="row-main">
        <h3>${esc(l ? l.title : v.listingId)}</h3>
        <p class="small"><b>${esc(longDay(v.date))} at ${esc(v.time)}</b> · ${esc(MODE_LABEL[v.mode])}</p>
        <p class="muted small">${esc(v.name || 'Renter')} · ${esc(v.email)} · requested ${esc(fmtDate(v.createdAt))}</p>
        ${v.message ? `<p class="small">“${esc(v.message)}”</p>` : ''}
        ${v.note ? `<p class="small muted">Your note: “${esc(v.note)}”</p>` : ''}
      </div>
      <div class="row-side">
        ${statusPill(v.status)}
        <div class="row-actions">
          ${open ? `<input class="note" type="text" maxlength="300" placeholder="Note to renter (optional)" aria-label="Note to the renter" data-vnote="${v.id}"><button class="btn btn-sm btn-primary" data-act="v-confirm" data-vid="${v.id}">Confirm</button><button class="btn btn-sm btn-danger" data-act="v-decline" data-vid="${v.id}">Decline</button>` : ''}
          ${v.status === 'confirmed' ? `<button class="btn btn-sm btn-danger" data-act="v-decline" data-vid="${v.id}">Cancel booking</button>` : ''}
        </div>
      </div>
    </li>`;
  }).join('') : '<li class="empty"><h3>No viewing requests yet</h3><p class="muted small">Renters book from a home\'s viewing plan. Requests appear here to confirm or decline.</p></li>';
  $$('#view-rows img[data-crop]').forEach((img) => { img.style.objectPosition = img.dataset.crop; });
}

function renderProperties() {
  const list = data.custom || [];
  $('#prop-rows').innerHTML = list.length ? list.map((p) => {
    const l = byId[p.id];
    if (!l) return '';
    const armedDel = armedDelete.has(p.id);
    return `<li class="row" data-pid="${p.id}">
      <div class="row-photo">${l.img ? `<img src="${esc(l.img)}" alt="" width="1600" height="893" loading="lazy" data-crop="${esc(l.crop)}" data-flip="0">` : ''}</div>
      <div class="row-main">
        <h3>${esc(l.title)}</h3>
        <p class="muted small">${esc(l.id)} · ${esc(l.area)} · ${KIND[l.kind]} · £${l.rent.toLocaleString('en-GB')} rent · ${esc(l.landlord)}</p>
        <p class="small">${esc(l.blurb)}</p>
        <p class="small muted">Updated ${esc(fmtDate(new Date(p.v).toISOString()))}</p>
      </div>
      <div class="row-side">
        <span class="pill pill-good">Live</span>
        <div class="row-actions">
          <a class="btn btn-sm" href="app.html#plan-${p.id}">View</a>
          <button class="btn btn-sm" data-act="pf-edit" data-id="${p.id}">Edit</button>
          <button class="btn btn-sm btn-danger${armedDel ? ' armed' : ''}" data-act="pf-delete" data-id="${p.id}">${armedDel ? 'Confirm: delete' : 'Delete'}</button>
        </div>
      </div>
    </li>`;
  }).join('') : '<li class="empty"><h3>No added homes yet</h3><p class="muted small">Use "Add property" to list a new home. It appears in renters\' matches, on the map and in NestBot as soon as you save it.</p></li>';
  $$('#prop-rows img[data-crop]').forEach((img) => { img.style.objectPosition = img.dataset.crop; });
}

function openForm(id) {
  editing = id;
  uploadData = '';
  const stored = id ? (data.custom || []).find((p) => p.id === id) : null;
  const l = id ? byId[id] : null;
  const p = stored ? { ...EMPTY, ...stored, scheme: stored.scheme || '', img: l && l.img } : { ...EMPTY };
  $('#pf-wrap').innerHTML = formHTML(p, id);
  updatePreview();
  const form = $('#pf');
  if (!reducedMotion()) form.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  $('[name="title"]', form).focus({ preventScroll: true });
  form.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

function closeForm() { editing = null; uploadData = ''; $('#pf-wrap').innerHTML = ''; }

function currentUploadSrc() {
  if (uploadData) return uploadData;
  const l = editing ? byId[editing] : null;
  return l && l.custom && String(l.img).startsWith('/api/photos/') ? l.img : '';
}

function updatePreview() {
  const form = $('#pf');
  if (!form) return;
  $('#pf-preview').innerHTML = previewHTML(readForm(form), currentUploadSrc());
}

function showErrors(fields = {}) {
  $$('#pf [data-err]').forEach((e) => { const m = fields[e.dataset.err]; e.hidden = !m; e.textContent = m || ''; });
  $$('#pf [name]').forEach((i) => i.removeAttribute('aria-invalid'));
  Object.keys(fields).forEach((k) => { const i = $(`#pf [name="${k}"]`); if (i) i.setAttribute('aria-invalid', 'true'); });
  const first = Object.keys(fields)[0];
  const el = first && $(`#pf [name="${first}"]`);
  if (el) el.focus();
}

async function saveForm() {
  const form = $('#pf');
  const btn = $('#pf-save');
  const property = readForm(form);
  btn.disabled = true;
  const r = await api.adminProperty({ action: editing ? 'update' : 'create', id: editing || undefined, property, photoData: uploadData || undefined });
  btn.disabled = false;
  if (!r.ok) { showErrors(r.fields || (r.field ? { [r.field]: r.error } : {})); toast(r.error || 'Could not save the property.'); return; }
  const msg = editing ? `Saved ${r.property.title}.` : `Added ${r.property.title} as ${r.property.id}. Renters can see it now.`;
  closeForm();
  toast(msg); announce(msg);
  await load();
  const row = $(`[data-pid="${r.property.id}"]`);
  if (row && !reducedMotion()) row.animate([{ background: 'var(--good-bg)' }, { background: 'var(--paper)' }], { duration: 1600, easing: 'ease-out' });
}

async function deleteProperty(id, button) {
  if (!armedDelete.has(id)) {
    armedDelete.set(id, setTimeout(() => { armedDelete.delete(id); renderProperties(); }, 4000));
    renderProperties();
    const again = $(`[data-act="pf-delete"][data-id="${id}"]`); if (again) again.focus();
    return;
  }
  clearTimeout(armedDelete.get(id)); armedDelete.delete(id);
  const title = byId[id] ? byId[id].title : id;
  if (button) button.disabled = true;
  const r = await api.adminProperty({ action: 'delete', id });
  if (!r.ok) { if (button) button.disabled = false; toast(r.error || 'Could not delete it.'); return; }
  if (editing === id) closeForm();
  const msg = `Deleted ${title}. Open viewing requests for it were declined.`;
  toast(msg); announce(msg);
  await load();
}

function renderUsers() {
  $('#user-rows').innerHTML = data.users.map((u) => `<tr><td>${esc(u.email)}</td><td>${esc(u.name || '')}</td><td class="num">${esc(fmtDate(u.createdAt))}</td><td>${u.searched ? 'Yes' : 'No'}</td><td class="num">${u.reports}</td><td>${u.isAdmin ? '<span class="pill pill-plain">Admin</span>' : 'Renter'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No accounts yet.</td></tr>';
}

async function act(action, id, button) {
  const title = byId[id].title;
  if (action === 'clear' && !armed.has(id)) {
    armed.set(id, setTimeout(() => { armed.delete(id); renderModeration(); }, 4000));
    renderModeration();
    const again = $(`[data-act="clear"][data-id="${id}"]`); if (again) again.focus();
    return;
  }
  if (action === 'clear') { clearTimeout(armed.get(id)); armed.delete(id); }
  const note = action === 'pause' ? (($(`[data-note="${id}"]`) || {}).value || '') : '';
  if (button) button.disabled = true;
  const r = await api.adminListing(id, action === 'clear' ? 'clear-reports' : action, note);
  if (!r.ok) { if (button) button.disabled = false; toast(r.error || 'That did not work. Try again.'); return; }
  const msg = action === 'pause' ? `Paused ${title}. Renters no longer see it.` : action === 'restore' ? `Restored ${title}.` : `Cleared ${r.cleared} report${r.cleared === 1 ? '' : 's'} on ${title}.`;
  toast(msg); announce(msg);
  await load(false, { flip: true });
}

document.addEventListener('click', async (e) => {
  if (e.target.closest('.pf-up-img') && currentUploadSrc()) { $('#pf-file').click(); }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'refresh') { b.disabled = true; await load(); b.disabled = false; toast('Dashboard updated.'); }
  else if (a === 'filter') { filter = b.dataset.f; renderModeration(); }
  else if (a === 'pf-new') openForm('');
  else if (a === 'pf-edit') openForm(b.dataset.id);
  else if (a === 'pf-cancel') closeForm();
  else if (a === 'pf-delete') deleteProperty(b.dataset.id, b);
  else if (a === 'pause' || a === 'restore' || a === 'clear') act(a, b.dataset.id, b);
  else if (a === 'v-confirm' || a === 'v-decline') {
    const id = Number(b.dataset.vid);
    const note = ($(`[data-vnote="${id}"]`) || {}).value || '';
    b.disabled = true;
    const r = await api.adminViewing(id, a === 'v-confirm' ? 'confirm' : 'decline', note);
    if (!r.ok) { b.disabled = false; toast(r.error || 'That did not work. Try again.'); return; }
    const msg = a === 'v-confirm' ? 'Viewing confirmed. The renter can see it now.' : 'Viewing declined. The time is free again.';
    toast(msg); announce(msg);
    const row = $(`.vrow[data-vid="${id}"]`);
    if (row && !reducedMotion()) row.animate([{ transform: 'scale(1)' }, { transform: 'scale(.985)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    await load();
  }
  else if (a === 'copy-feedback') {
    const text = data.feedback.map((f, i) => `${i + 1}. ${f.rating}${f.design ? ` | design: ${f.design}` : ''} | ${segmentLabel(f.segment)} (${fmtDate(f.at)}, ${f.account ? 'account' : 'guest'})${f.comment ? `\n   ${f.comment}` : ''}`).join('\n') || 'No feedback yet.';
    try { await navigator.clipboard.writeText(text); toast('Feedback copied.'); }
    catch { toast('Copy failed. Select the feedback list and copy it instead.'); }
  }
});
document.addEventListener('submit', (e) => { if (e.target.id === 'pf') { e.preventDefault(); saveForm(); } });
document.addEventListener('input', (e) => { if (e.target.closest('#pf')) updatePreview(); });
document.addEventListener('change', async (e) => {
  if (e.target.name === 'photo' && e.target.value === 'upload' && !currentUploadSrc()) { $('#pf-file').click(); return; }
  if (e.target.id !== 'pf-file' || !e.target.files[0]) return;
  try {
    uploadData = await shrinkPhoto(e.target.files[0]);
    $('#pf-up-img').innerHTML = `<img src="${uploadData}" alt="" width="1600" height="893">`;
    $('#pf [name="photo"][value="upload"]').checked = true;
    showErrors({});
    updatePreview();
  } catch (err) { toast(err.message); }
  e.target.value = '';
});
document.addEventListener('keydown', (e) => {
  const n = e.target.closest && e.target.closest('[data-note]');
  if (n && e.key === 'Enter') { e.preventDefault(); const b = $(`[data-act="pause"][data-id="${n.dataset.note}"]`); if (b) b.click(); }
});

boot();
