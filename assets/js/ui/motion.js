// Shared motion layer for every page: Lenis smooth scroll wired to GSAP ScrollTrigger,
// a reading-progress bar, reveal-on-scroll, masked headline rises, parallax and magnetic buttons.
// Pages work without it: every effect starts from a visible resting state.

const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const G = window.gsap; const ST = window.ScrollTrigger; const LenisCtor = window.Lenis;
export const HAS_GSAP = Boolean(G && ST);
export let lenis = null;

const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initMotion({ smooth = true } = {}) {
  if (HAS_GSAP) G.registerPlugin(ST);
  if (HAS_GSAP && smooth && !RM && LenisCtor) {
    lenis = new LenisCtor({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 0.95 });
    lenis.on('scroll', ST.update);
    G.ticker.add((t) => lenis.raf(t * 1000));
    G.ticker.lagSmoothing(0);
    // In-page anchors glide instead of jumping (hash routes in the app are left alone).
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || a.hasAttribute('data-route')) return;
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      let target = null;
      try { target = document.querySelector(id); } catch { return; }
      if (!target || target.closest('#view')) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -80, duration: 1.3 });
      history.replaceState(null, '', id);
    });
  }
  progressBar();
  magnetic();
  refresh();
}

// Re-scan the page for motion hooks (the app calls this after each view render).
export function refresh(root = document) {
  reveal(root);
  splitRise(root);
  parallax(root);
  countUps(root);
  if (HAS_GSAP) ST.refresh();
}

export function scrollTop(immediate = true) {
  if (lenis) lenis.scrollTo(0, { immediate });
  else window.scrollTo(0, 0);
}

function progressBar() {
  const bar = document.createElement('div');
  bar.className = 'read-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);
  const set = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
  };
  if (lenis) lenis.on('scroll', set); else window.addEventListener('scroll', set, { passive: true });
  window.addEventListener('resize', set, { passive: true });
  set();
}

const revealIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
}), { threshold: 0.12, rootMargin: '0px 0px -5% 0px' }) : null;

function reveal(root) {
  $$('[data-reveal]:not([data-reveal-bound])', root).forEach((el) => {
    el.setAttribute('data-reveal-bound', '');
    if (el.dataset.d) el.style.setProperty('--d', el.dataset.d);
    if (RM || !revealIO) { el.classList.add('in'); return; }
    revealIO.observe(el);
  });
}

// Headlines marked data-split rise word by word from a mask when they enter the viewport.
function splitRise(root) {
  $$('[data-split]:not([data-split-bound])', root).forEach((h) => {
    h.setAttribute('data-split-bound', '');
    if (RM || !HAS_GSAP) return;
    const text = h.textContent.trim();
    h.setAttribute('aria-label', text);
    h.innerHTML = text.split(/\s+/).map((w) => `<span class="mask" aria-hidden="true"><span class="mw">${esc(w)}</span></span>`).join(' ');
    G.from($$('.mw', h), { yPercent: 115, rotate: 3, duration: 1.1, ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: h, start: 'top 90%' } });
  });
}

// Elements with data-parallax="0.15" drift against the scroll.
function parallax(root) {
  if (RM || !HAS_GSAP) return;
  $$('[data-parallax]:not([data-parallax-bound])', root).forEach((el) => {
    el.setAttribute('data-parallax-bound', '');
    const amt = Number(el.dataset.parallax) || 0.12;
    G.fromTo(el, { yPercent: -amt * 100 }, { yPercent: amt * 100, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
}

// Numbers marked data-count="1234" (optionally data-prefix="£") count up when seen.
const countIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  countIO.unobserve(e.target);
  runCount(e.target);
}), { threshold: 0.4 }) : null;
function runCount(el) {
  const to = Number(el.dataset.count); const pre = el.dataset.prefix || '';
  const fmt = (n) => `${pre}${Math.round(n).toLocaleString('en-GB')}`;
  if (RM) { el.textContent = fmt(to); return; }
  const t0 = performance.now(); const ms = Number(el.dataset.ms) || 1100;
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(to * (1 - (1 - t) ** 4));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function countUps(root) {
  $$('[data-count]:not([data-count-bound])', root).forEach((el) => {
    el.setAttribute('data-count-bound', '');
    if (!countIO) { runCount(el); return; }
    countIO.observe(el);
  });
}

// Primary buttons lean towards the pointer.
function magnetic() {
  if (!FINE || RM || !HAS_GSAP) return;
  document.addEventListener('pointermove', (e) => {
    const b = e.target.closest('.btn-primary, .btn-lg');
    if (!b) return;
    const r = b.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) * 0.18;
    const y = (e.clientY - r.top - r.height / 2) * 0.28;
    G.to(b, { x, y, duration: 0.5, ease: 'power3.out', overwrite: 'auto' });
  });
  document.addEventListener('pointerout', (e) => {
    const b = e.target.closest('.btn-primary, .btn-lg');
    if (b && !b.contains(e.relatedTarget)) G.to(b, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.5)' });
  });
}
