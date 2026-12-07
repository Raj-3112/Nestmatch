// Small DOM helpers shared by the landing page and the app.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const gbp = (n) => `£${Math.round(Number(n) || 0).toLocaleString('en-GB')}`;
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Count a number up with an ease-out curve. Text is final immediately under reduced motion.
export function countTo(el, to, { from = 0, ms = 700, fmt = (n) => String(Math.round(n)) } = {}) {
  if (!el) return Promise.resolve();
  if (reducedMotion() || ms <= 0) { el.textContent = fmt(to); return Promise.resolve(); }
  return new Promise((resolve) => {
    const t0 = performance.now();
    const ease = (t) => 1 - (1 - t) ** 4;
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      el.textContent = fmt(from + (to - from) * ease(t));
      if (t < 1) requestAnimationFrame(tick); else resolve();
    };
    requestAnimationFrame(tick);
  });
}

// Fill a .ring element (uses the registered --p custom property).
export function fillRing(el, value, ms = 800) {
  if (!el) return;
  if (reducedMotion() || !el.animate) { el.style.setProperty('--p', value); return; }
  el.animate([{ '--p': 0 }, { '--p': value }], { duration: ms, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' });
  el.style.setProperty('--p', value);
}

let region;
export function toast(message, ms = 3200) {
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  const t = document.createElement('div');
  t.className = 'toast enter';
  t.textContent = message;
  region.append(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.remove('enter')));
  setTimeout(() => {
    t.classList.add('leave');
    t.addEventListener('transitionend', () => t.remove(), { once: true });
    setTimeout(() => t.remove(), 400);
  }, ms);
}

export function headerShadow() {
  const h = document.querySelector('.site-header');
  if (!h) return;
  const on = () => h.classList.toggle('scrolled', window.scrollY > 4);
  on();
  window.addEventListener('scroll', on, { passive: true });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));

export const ICON = {
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m9 12 2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v4M12 17v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  starFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 0h11l-2 4 2 4H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
