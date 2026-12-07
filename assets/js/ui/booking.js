// "Book a viewing" panel on a home's viewing plan, and the shared viewing-status helpers.

import * as api from '../core/api.js';
import { esc, toast, reducedMotion, $, $$ } from './dom.js';

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const LONG = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const dayLabel = (iso) => DAY.format(new Date(`${iso}T12:00`));
export const longDay = (iso) => LONG.format(new Date(`${iso}T12:00`));
export const MODE_LABEL = { 'in-person': 'In person', video: 'Live video' };
export const STATUS = {
  requested: { pill: 'pill-warn', label: 'Requested', text: 'Waiting for the landlord to confirm.' },
  confirmed: { pill: 'pill-good', label: 'Confirmed', text: 'Your viewing is booked.' },
  declined: { pill: 'pill-bad', label: 'Declined', text: 'The landlord could not do this time.' },
  cancelled: { pill: 'pill-plain', label: 'Cancelled', text: 'You cancelled this viewing.' },
};
export const statusPill = (s) => `<span class="pill ${STATUS[s].pill}">${STATUS[s].label}</span>`;
const CHECK = '<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="m15 27 7 7 15-16"/></svg>';

/** Renders and runs the panel inside `box`. ctx: { listing, state, onChange } */
export function mountBooking(box, { listing, state, onChange }) {
  const s = { days: [], date: null, time: null, mode: 'in-person', message: '', active: null, armed: false, busy: false };

  async function load() {
    if (!state.online) { box.innerHTML = shell('<p class="muted small">Booking a viewing needs the NestMatch server. Run <code>npm start</code> and open the address it prints.</p>'); return; }
    if (!state.user) {
      box.innerHTML = shell(`<p class="muted small">Sign in so the landlord knows who is coming. Your answers and shortlist come with you.</p><a class="btn btn-primary" href="#account">Sign in to book</a>`);
      return;
    }
    box.innerHTML = shell('<p class="muted small">Loading available times…</p>');
    const [slots, mine] = await Promise.all([api.viewingSlots(listing.id), api.myViewings()]);
    if (!slots.ok) { box.innerHTML = shell(`<p class="error">${esc(slots.error || 'Could not load times.')}</p>`); return; }
    s.days = slots.days;
    const all = mine.ok ? mine.viewings : [];
    state.viewings = all;
    s.active = all.find((v) => v.listingId === listing.id && (v.status === 'requested' || v.status === 'confirmed')) || null;
    const firstFree = s.days.find((d) => d.times.some((t) => t.free));
    if (!s.date || !s.days.some((d) => d.date === s.date)) s.date = firstFree ? firstFree.date : null;
    render(true);
  }

  function shell(inner) {
    return `<div class="book-head"><h2 class="h-side" id="book-title">Book a viewing</h2><span class="small muted">Free · no payment taken</span></div>${inner}`;
  }

  function render(first = false) {
    if (s.active) { box.innerHTML = shell(activeHTML()); return; }
    const day = s.days.find((d) => d.date === s.date);
    const dates = s.days.map((d) => {
      const free = d.times.filter((t) => t.free).length;
      return `<button type="button" class="date-chip" data-b="date" data-date="${d.date}" aria-pressed="${d.date === s.date}" ${free ? '' : 'disabled'}><b>${esc(dayLabel(d.date).split(' ')[0])}</b><span>${esc(dayLabel(d.date).split(' ').slice(1).join(' '))}</span><i>${free ? `${free} free` : 'Full'}</i></button>`;
    }).join('');
    const times = day ? day.times.map((t) => `<button type="button" class="time-chip" data-b="time" data-time="${t.time}" aria-pressed="${t.time === s.time}" ${t.free ? '' : 'disabled aria-label="' + t.time + ' taken"'}>${t.time}${t.free ? '' : '<small>Taken</small>'}</button>`).join('') : '<p class="muted small">No times left in the next two weeks.</p>';
    box.innerHTML = shell(`
      <form class="book-form" data-b="form" novalidate>
        <fieldset><legend class="small">How would you like to view it?</legend>
          <div class="seg book-seg${s.mode === 'video' ? ' is-map' : ''}" role="radiogroup" aria-label="Viewing type">
            <button type="button" role="radio" aria-checked="${s.mode === 'in-person'}" data-b="mode" data-mode="in-person">In person</button>
            <button type="button" role="radio" aria-checked="${s.mode === 'video'}" data-b="mode" data-mode="video">Live video</button>
            <i class="seg-thumb" aria-hidden="true"></i>
          </div>
        </fieldset>
        <fieldset><legend class="small">Day</legend><div class="date-strip" data-lenis-prevent>${dates}</div></fieldset>
        <fieldset><legend class="small">Time${day ? ` on ${esc(longDay(day.date))}` : ''}</legend><div class="time-grid${first ? '' : ' swap'}">${times}</div></fieldset>
        <label class="field"><span class="small">Message to the landlord <em>(optional)</em></span><textarea id="book-msg" maxlength="500" rows="2" placeholder="e.g. Could I see the garden too?">${esc(s.message)}</textarea></label>
        <p class="book-safe small">${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'}NestMatch never charges to book a viewing. Never pay a holding deposit before you have seen the home.</p>
        <p class="error" id="book-err" role="alert" hidden></p>
        <button class="btn btn-primary" type="submit" ${s.time && !s.busy ? '' : 'disabled'}>${s.busy ? 'Sending request…' : s.time ? `Request ${esc(dayLabel(s.date))} at ${s.time}` : 'Choose a time'}</button>
      </form>`);
    const sel = $('.date-chip[aria-pressed="true"]', box);
    if (sel && first) sel.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function activeHTML(fresh = false) {
    const v = s.active; const st = STATUS[v.status];
    return `<div class="book-status${fresh ? ' fresh' : ''}">
      ${fresh ? `<span class="book-check">${CHECK}</span>` : ''}
      <div class="book-when"><span class="small muted">${esc(MODE_LABEL[v.mode])} viewing</span><b>${esc(longDay(v.date))}</b><b class="num">${esc(v.time)}</b></div>
      <div class="book-meta">${statusPill(v.status)}<p class="small muted">${st.text}${v.note ? ` Landlord's note: “${esc(v.note)}”` : ''}</p>${v.message ? `<p class="small">Your message: “${esc(v.message)}”</p>` : ''}</div>
      <div class="row-actions"><button type="button" class="btn btn-sm${s.armed ? ' btn-danger armed' : ''}" data-b="cancel">${s.armed ? 'Confirm: cancel viewing' : 'Cancel viewing'}</button><a class="btn btn-sm btn-ghost" href="#account">All my viewings</a></div>
    </div>`;
  }

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-b]');
    if (!b || b.disabled) return;
    const k = b.dataset.b;
    if (k === 'date') { s.date = b.dataset.date; s.time = null; render(); }
    else if (k === 'time') { s.time = b.dataset.time; s.message = ($('#book-msg', box) || {}).value || s.message; render(); }
    else if (k === 'mode') { s.mode = b.dataset.mode; s.message = ($('#book-msg', box) || {}).value || s.message; render(); }
    else if (k === 'cancel') {
      if (!s.armed) { s.armed = true; box.innerHTML = shell(activeHTML()); setTimeout(() => { if (s.armed) { s.armed = false; if (s.active) box.innerHTML = shell(activeHTML()); } }, 4000); return; }
      s.armed = false; b.disabled = true;
      const r = await api.cancelViewing(s.active.id);
      if (!r.ok) { toast(r.error || 'Could not cancel. Try again.'); b.disabled = false; return; }
      toast('Viewing cancelled. The time is free for others again.');
      s.active = null; s.time = null;
      await load(); onChange && onChange();
    }
  });
  box.addEventListener('input', (e) => { if (e.target.id === 'book-msg') s.message = e.target.value; });
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!s.time || s.busy) return;
    s.busy = true; render();
    const r = await api.requestViewing({ listingId: listing.id, date: s.date, time: s.time, mode: s.mode, message: s.message });
    s.busy = false;
    if (!r.ok) {
      if (r.status === 409 && r.field === 'slot') { toast(r.error); s.time = null; await load(); return; }
      render();
      const err = $('#book-err', box); err.textContent = r.error || 'Could not send the request. Try again.'; err.hidden = false;
      return;
    }
    s.active = r.viewing; s.message = '';
    box.innerHTML = shell(activeHTML(!reducedMotion()));
    toast(`Viewing requested for ${dayLabel(r.viewing.date)} at ${r.viewing.time}.`);
    const all = await api.myViewings(); if (all.ok) state.viewings = all.viewings;
    onChange && onChange();
  });

  load();
}

/** Account page list. */
export function viewingsListHTML(viewings, titleOf) {
  if (!viewings.length) return '<p class="small muted">No viewings yet. Open a home\'s viewing plan to book one.</p>';
  return `<ul class="viewing-list">${viewings.map((v) => `
    <li class="viewing ${v.status}">
      <div><b>${esc(titleOf(v.listingId))}</b><p class="small muted">${esc(longDay(v.date))} at ${esc(v.time)} · ${esc(MODE_LABEL[v.mode])}</p>${v.note ? `<p class="small">Landlord: “${esc(v.note)}”</p>` : ''}</div>
      <div class="viewing-side">${statusPill(v.status)}<a class="btn btn-sm btn-ghost" href="#plan-${esc(v.listingId)}">Open</a></div>
    </li>`).join('')}</ul>`;
}
