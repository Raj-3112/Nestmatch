// NestBot chat widget, mounted on every page. Talks to /api/chat (Claude when the server has
// credentials, the built-in assistant otherwise) and falls back to the built-in assistant in the
// browser when there is no server at all. All text is escaped before it is rendered.

import { answer, STARTER_CHIPS } from '../core/assistant.js';
import { read, write, remove } from '../core/storage.js';

const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ENDPOINT = new URL('../../../api/chat', import.meta.url).href;
const STORE = 'nm.chat';
const MAX_KEEP = 30;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Minimal, safe formatting: escape everything, then **bold** and "- " / "  - " bullet lines.
export function format(text) {
  const lines = esc(text).split('\n');
  let html = ''; let inList = false;
  for (const raw of lines) {
    const bullet = /^(\s*)-\s+(.*)$/.exec(raw);
    if (bullet) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li${bullet[1].length ? ' class="sub"' : ''}>${bullet[2]}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      if (raw.trim()) html += `<p>${raw}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

const safeHref = (h) => (typeof h === 'string' && /^(app\.html|#|privacy\.html|\.\/)/.test(h) ? h : null);

function profileContext() {
  try {
    if (typeof window.NestBotContext === 'function') return window.NestBotContext();
    const g = read('nm.guest', null, 'session');
    return g && g.done ? g.profile : null;
  } catch { return null; }
}

let status = null;
async function getStatus() {
  if (status) return status;
  try {
    const r = await fetch(ENDPOINT, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    status = r.ok && (r.headers.get('content-type') || '').includes('json') ? { online: true, ...(await r.json()) } : { online: false, ai: false };
  } catch { status = { online: false, ai: false }; }
  return status;
}

async function ask(history) {
  const profile = profileContext();
  const s = await getStatus();
  if (s.online) {
    try {
      const r = await fetch(ENDPOINT, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-NM-CSRF': 'chat' },
        body: JSON.stringify({ messages: history.map((m) => ({ role: m.role, content: m.text })), profile }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.text) return data;
      if (r.status === 429) return { mode: 'local', text: data.error || 'You are sending messages quickly. Wait a moment and try again.' };
    } catch { /* fall through to the built-in assistant */ }
  }
  return { mode: 'local', ...answer(history[history.length - 1].text, { profile }) };
}

export function mountChat() {
  if (document.getElementById('nestbot')) return;
  const root = document.createElement('div');
  root.id = 'nestbot';
  root.innerHTML = `
    <button class="nb-launch" id="nb-launch" type="button" aria-expanded="false" aria-controls="nb-panel">
      <span class="nb-orb" aria-hidden="true"><i></i><i></i><i></i></span><span class="nb-launch-t">Ask NestBot</span>
    </button>
    <section class="nb-panel" id="nb-panel" role="dialog" aria-modal="false" aria-labelledby="nb-title" hidden>
      <header class="nb-head">
        <span class="nb-orb" aria-hidden="true"><i></i><i></i><i></i></span>
        <div><h2 id="nb-title">NestBot</h2><p class="nb-status" id="nb-status">Rental assistant</p></div>
        <button class="nb-icon" type="button" data-nb="clear" aria-label="Start a new conversation"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="nb-icon" type="button" data-nb="close" aria-label="Close NestBot"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      </header>
      <div class="nb-log" id="nb-log" role="log" aria-live="polite" aria-relevant="additions" data-lenis-prevent></div>
      <form class="nb-form" id="nb-form" autocomplete="off">
        <label class="sr-only" for="nb-input">Ask NestBot a question</label>
        <textarea id="nb-input" rows="1" maxlength="1000" placeholder="Ask about homes, costs or areas"></textarea>
        <button class="nb-send" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </form>
      <p class="nb-foot">Fictional listings. General information, not legal or financial advice.</p>
    </section>`;
  document.body.append(root);

  const launch = root.querySelector('#nb-launch');
  const panel = root.querySelector('#nb-panel');
  const log = root.querySelector('#nb-log');
  const form = root.querySelector('#nb-form');
  const input = root.querySelector('#nb-input');
  const statusEl = root.querySelector('#nb-status');
  let history = read(STORE, [], 'session') || [];
  let busy = false;

  const save = () => write(STORE, history.slice(-MAX_KEEP), 'session');
  const scrollDown = (smooth = true) => log.scrollTo({ top: log.scrollHeight, behavior: smooth && !RM ? 'smooth' : 'auto' });

  function bubble(m, { animate = true } = {}) {
    const el = document.createElement('div');
    el.className = `nb-msg ${m.role === 'user' ? 'me' : 'bot'}${animate && !RM ? ' enter' : ''}`;
    const body = document.createElement('div');
    body.className = 'nb-bubble';
    if (m.role === 'user') body.textContent = m.text; else body.innerHTML = format(m.text);
    el.append(body);
    const acts = (m.actions || []).map((a) => ({ ...a, href: safeHref(a.href) })).filter((a) => a.href);
    if (acts.length) {
      const row = document.createElement('div');
      row.className = 'nb-actions';
      row.innerHTML = acts.map((a) => `<a class="nb-act" href="${esc(a.href)}">${esc(a.label)} <span aria-hidden="true">→</span></a>`).join('');
      el.append(row);
    }
    log.append(el);
    if (animate && !RM) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('enter')));
    return { el, body };
  }

  function chips(list) {
    log.querySelectorAll('.nb-chips').forEach((c) => c.remove());
    if (!list || !list.length) return;
    const row = document.createElement('div');
    row.className = 'nb-chips';
    row.innerHTML = list.map((c, i) => `<button type="button" class="nb-chip" data-nb-chip="${esc(c)}" data-i="${i}">${esc(c)}</button>`).join('');
    row.querySelectorAll('.nb-chip').forEach((b) => b.style.setProperty('--i', b.dataset.i));
    log.append(row);
  }

  // Bot replies appear word by word, like they are being written.
  function typeIn(body, html) {
    if (RM) { body.innerHTML = html; return Promise.resolve(); }
    body.innerHTML = html;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    const words = [];
    nodes.forEach((n) => {
      const parts = n.textContent.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      parts.forEach((p) => {
        if (!p) return;
        if (/^\s+$/.test(p)) { frag.append(p); return; }
        const s = document.createElement('span'); s.className = 'nb-w'; s.textContent = p; frag.append(s); words.push(s);
      });
      n.replaceWith(frag);
    });
    const per = Math.max(12, Math.min(28, 1400 / Math.max(1, words.length)));
    return new Promise((resolve) => {
      let i = 0;
      const tick = () => {
        const end = Math.min(words.length, i + 2);
        for (; i < end; i++) words[i].classList.add('on');
        if (i % 6 === 0) scrollDown(false);
        if (i < words.length) setTimeout(tick, per); else { scrollDown(); resolve(); }
      };
      tick();
    });
  }

  function typing() {
    const el = document.createElement('div');
    el.className = 'nb-msg bot nb-typing';
    el.innerHTML = '<div class="nb-bubble" aria-label="NestBot is typing"><i></i><i></i><i></i></div>';
    log.append(el); scrollDown();
    return el;
  }

  function renderAll() {
    log.innerHTML = '';
    if (!history.length) {
      bubble({ role: 'bot', text: 'Hi, I\'m **NestBot**. Ask me about your matches, London areas, what a home really costs, deposits or scam checks.' }, { animate: false });
      chips(STARTER_CHIPS);
    } else {
      history.forEach((m) => bubble(m, { animate: false }));
      const lastBot = [...history].reverse().find((m) => m.role === 'bot');
      if (lastBot && lastBot.chips) chips(lastBot.chips);
    }
    scrollDown(false);
  }

  async function send(text) {
    const t = String(text || '').trim();
    if (!t || busy) return;
    busy = true; form.classList.add('busy');
    log.querySelectorAll('.nb-chips').forEach((c) => c.remove());
    const mine = { role: 'user', text: t.slice(0, 1000) };
    history.push(mine); save();
    bubble(mine); scrollDown();
    input.value = ''; autosize();
    const dots = typing();
    const started = performance.now();
    const apiHistory = history.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text }));
    const reply = await ask(apiHistory);
    const wait = Math.max(0, (RM ? 0 : 450) - (performance.now() - started));
    await new Promise((r) => setTimeout(r, wait));
    dots.remove();
    const m = { role: 'bot', text: reply.text, actions: reply.actions, chips: reply.chips };
    history.push(m); save();
    const { body } = bubble({ role: 'bot', text: '' });
    await typeIn(body, format(m.text));
    if (m.actions && m.actions.length) {
      const row = document.createElement('div'); row.className = 'nb-actions';
      row.innerHTML = m.actions.map((a) => ({ ...a, href: safeHref(a.href) })).filter((a) => a.href).map((a) => `<a class="nb-act" href="${esc(a.href)}">${esc(a.label)} <span aria-hidden="true">→</span></a>`).join('');
      body.parentElement.append(row);
    }
    if (m.chips) chips(m.chips);
    if (reply.mode) statusEl.textContent = reply.mode === 'ai' ? 'Powered by Claude' : 'Built-in assistant';
    scrollDown();
    busy = false; form.classList.remove('busy');
    input.focus();
  }

  function autosize() { input.style.height = 'auto'; input.style.height = `${Math.min(140, input.scrollHeight)}px`; }

  function open() {
    if (!panel.hidden) return;
    panel.hidden = false;
    launch.setAttribute('aria-expanded', 'true');
    root.classList.add('open');
    renderAll();
    getStatus().then((s) => { statusEl.textContent = s.ai ? 'Powered by Claude' : s.online ? 'Built-in assistant' : 'Built-in assistant · offline'; });
    if (!RM) { panel.classList.add('opening'); requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.remove('opening'))); }
    setTimeout(() => input.focus(), RM ? 0 : 220);
  }
  function close() {
    if (panel.hidden) return;
    launch.setAttribute('aria-expanded', 'false');
    root.classList.remove('open');
    if (RM) { panel.hidden = true; launch.focus(); return; }
    panel.classList.add('closing');
    setTimeout(() => { panel.hidden = true; panel.classList.remove('closing'); launch.focus(); }, 260);
  }

  launch.addEventListener('click', () => (panel.hidden ? open() : close()));
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-nb]');
    if (b && b.dataset.nb === 'close') close();
    if (b && b.dataset.nb === 'clear') { history = []; remove(STORE, 'session'); renderAll(); input.focus(); }
    const chip = e.target.closest('[data-nb-chip]');
    if (chip) send(chip.dataset.nbChip);
    if (e.target.closest('.nb-act') && window.matchMedia('(max-width: 640px)').matches) close();
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });
  input.addEventListener('input', autosize);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });

  // Let other parts of the page open the chat with a question.
  window.NestBot = { open, ask: (q) => { open(); setTimeout(() => send(q), 260); } };
}
