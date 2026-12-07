// Landing page motion. One authored opening (the NE|ST hairline opening into a home), then
// scroll scenes whose progress is smoothed (lerped) every frame so motion stays fluid.
// Everything has a visible resting state: if this script fails, the page still reads.

import './core/live-listings.js';
import { LISTINGS, KIND, AREAS } from './data/listings.js';
import { evaluate, rankAll, SAMPLE_PROFILE, DEFAULT_WEIGHTS, matchLabel } from './core/engine.js';
import { esc, gbp, reducedMotion, $, $$ } from './ui/dom.js';
import { initMotion, refresh, HAS_GSAP } from './ui/motion.js';
import { mountChat } from './ui/chat.js';
import { mapSVG, animateMap, mountMap } from './ui/map.js';
import { costs, commuteMinutes } from './core/engine.js';

const RM = reducedMotion();
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - (1 - t) ** 3;
const span = (p, a, b) => clamp((p - a) / (b - a));
const mobile = () => window.matchMedia('(max-width: 720px)').matches;

// ---------------- header ----------------
const header = $('.site-header');
const onScrollHeader = () => header.classList.toggle('scrolled', window.scrollY > 12);
window.addEventListener('scroll', onScrollHeader, { passive: true });
onScrollHeader();

// ---------------- hero: paper lines ----------------
(function drawLines() {
  const svg = $('#wild-lines');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  let out = '';
  for (let i = 0; i < 15; i++) {
    const y0 = 980 - i * 62 + rnd() * 40;
    const x0 = -120 + rnd() * 120;
    const c1x = 380 + rnd() * 200; const c1y = y0 - 160 - rnd() * 120;
    const c2x = 900 + rnd() * 220; const c2y = y0 - 80 + rnd() * 160;
    const x1 = 1580; const y1 = y0 - 380 - rnd() * 160;
    const w = (1.2 + rnd() * 2.7).toFixed(2); const o = (0.55 + rnd() * 0.3).toFixed(2);
    out += `<path d="M${x0.toFixed(0)} ${y0.toFixed(0)} C${c1x.toFixed(0)} ${c1y.toFixed(0)} ${c2x.toFixed(0)} ${c2y.toFixed(0)} ${x1} ${y1.toFixed(0)}" stroke-width="${w}" stroke-opacity="${o}"/>`;
  }
  svg.innerHTML = out;
})();

// ---------------- hero: the reveal ----------------
const pill = $('#pill');
const hair = $('#hair');
const word = $('#word');
const foot = $('#wild-foot');
const rule = $('#rule');
const pause = $('#pill-pause');
const video = $('#pill-video');
const heroEl = $('#hero');
let heroAnims = [];

function finishHero() {
  header.classList.add('dropped');
  heroAnims.forEach((a) => { try { a.finish(); } catch { /* ignore */ } });
}

function playHero() {
  heroAnims.forEach((a) => a.cancel());
  heroAnims = [];
  if (RM) { header.classList.add('dropped'); return; }
  const T = 2100;
  const E1 = 'cubic-bezier(.5,0,.3,1)'; const E2 = 'cubic-bezier(.45,0,.3,1)'; const E3 = 'cubic-bezier(.4,0,.2,1)';
  const opts = { duration: T, fill: 'both' };
  if (mobile()) {
    const W = Math.min(window.innerWidth - 40, 680); const H = W / 1.85;
    heroAnims.push(pill.animate([
      { height: '1.5px', clipPath: 'inset(0 50% round 999px)', offset: 0, easing: 'linear' },
      { height: '1.5px', clipPath: 'inset(0 0% round 999px)', offset: 0.14, easing: E1 },
      { height: `${H * 0.1}px`, offset: 0.3, easing: E2 },
      { height: `${H * 0.55}px`, offset: 0.58, easing: E3 },
      { height: `${H}px`, clipPath: 'inset(0 0% round 999px)', offset: 1 },
    ], opts));
    heroAnims.push(word.animate([{ gap: '0.03em', offset: 0 }, { gap: '0.03em', offset: 0.14 }, { gap: '0.1em', offset: 1 }], { ...opts, easing: E3 }));
  } else {
    heroAnims.push(pill.animate([
      { width: '0.012em', clipPath: 'inset(50% 0 round 999px)', offset: 0, easing: 'linear' },
      { width: '0.012em', clipPath: 'inset(0% 0 round 999px)', offset: 0.14, easing: E1 },
      { width: '0.16em', offset: 0.3, easing: E2 },
      { width: '1.81em', offset: 0.58, easing: E3 },
      { width: '3.62em', clipPath: 'inset(0% 0 round 999px)', offset: 1 },
    ], opts));
    heroAnims.push(word.animate([
      { gap: '0.026em', offset: 0 }, { gap: '0.026em', offset: 0.14 }, { gap: '0.05em', offset: 0.58, easing: E3 }, { gap: '0.085em', offset: 1 },
    ], opts));
  }
  heroAnims.push(hair.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 0, offset: 0.3 }, { opacity: 0, offset: 1 }], opts));
  heroAnims.push(heroEl.animate([{ backgroundColor: '#ffffff', offset: 0 }, { backgroundColor: '#ffffff', offset: 0.45 }, { backgroundColor: '#f2f2f1', offset: 0.78 }, { backgroundColor: '#f2f2f1', offset: 1 }], opts));
  heroAnims.push($('#wild-lines').animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1, offset: 0.78 }, { opacity: 1, offset: 1 }], opts));
  heroAnims.push(foot.animate([{ transform: 'translateY(160%)', offset: 0 }, { transform: 'translateY(160%)', offset: 0.52, easing: 'cubic-bezier(.2,.8,.2,1)' }, { transform: 'none', offset: 0.9 }, { transform: 'none', offset: 1 }], opts));
  heroAnims.push(rule.animate([{ transform: 'scaleX(0)', offset: 0 }, { transform: 'scaleX(0)', offset: 0.4, easing: 'cubic-bezier(.2,.8,.2,1)' }, { transform: 'scaleX(1)', offset: 0.95 }, { transform: 'scaleX(1)', offset: 1 }], opts));
  heroAnims.push(pause.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1, offset: 1 }], opts));
  setTimeout(() => header.classList.add('dropped'), T * 0.5);
}

// Start once fonts are ready (the pill is measured in em), but never wait more than 1.2 s.
Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]).then(playHero);
window.addEventListener('resize', () => { finishHero(); pill.style.width = ''; pill.style.height = ''; }, { passive: true });

// Video: play when allowed; pause control for WCAG 2.2.2; stop when off screen.
let userPaused = false;
function tryPlay(v) { if (!v) return; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
if (RM) { video.removeAttribute('autoplay'); video.preload = 'metadata'; userPaused = true; pause.setAttribute('aria-pressed', 'true'); pause.setAttribute('aria-label', 'Play background video'); }
else {
  const saveData = Boolean(navigator.connection && (navigator.connection.saveData || /(^|-)2g$/.test(navigator.connection.effectiveType || '')));
  if (saveData) { userPaused = true; pause.setAttribute('aria-pressed', 'true'); pause.setAttribute('aria-label', 'Play background video'); }
  else if (document.readyState === 'complete') tryPlay(video);
  else window.addEventListener('load', () => { if (!userPaused) tryPlay(video); }, { once: true });
}
pause.addEventListener('click', () => {
  userPaused = !userPaused;
  if (userPaused) video.pause(); else tryPlay(video);
  pause.setAttribute('aria-pressed', String(userPaused));
  pause.setAttribute('aria-label', userPaused ? 'Play background video' : 'Pause background video');
});
let pageLoaded = document.readyState === 'complete';
window.addEventListener('load', () => { pageLoaded = true; }, { once: true });
new IntersectionObserver(([e]) => { if (e.isIntersecting && !userPaused && pageLoaded) tryPlay(video); else if (!e.isIntersecting) video.pause(); }).observe(heroEl);

// ---------------- scroll engine: Lenis smooth scroll + GSAP ScrollTrigger scrub ----------------
// Each scene exposes update(progress). ScrollTrigger scrubs a proxy value with a catch-up delay, so
// progress glides behind the scroll instead of jumping. Without GSAP the scenes fall back to a lerp loop.
const G = window.gsap; const ST = window.ScrollTrigger;
initMotion();
mountChat();
// On the landing page the chat launcher waits until the hero (and its own call to action) scrolls away.
const nb = document.getElementById('nestbot');
const nbAway = () => { if (nb) nb.classList.toggle('nb-away', window.scrollY < window.innerHeight * 0.6 && !nb.classList.contains('open')); };
window.addEventListener('scroll', nbAway, { passive: true });
nbAway();
const scenes = [];
function addScene(el, update, { scrub = 1, start = 'top top', end = 'bottom bottom' } = {}) {
  if (!el) return;
  if (HAS_GSAP) {
    const proxy = { p: 0 };
    G.to(proxy, { p: 1, ease: 'none', onUpdate: () => update(proxy.p), scrollTrigger: { trigger: el, start, end, scrub, invalidateOnRefresh: true } });
    update(0);
  } else scenes.push({ el, update, cur: -1, start });
}
function progressOf(el, start) {
  const r = el.getBoundingClientRect();
  if (start && start !== 'top top') return clamp((window.innerHeight * 0.85 - r.top) / (window.innerHeight * 1.3));
  const total = el.offsetHeight - window.innerHeight;
  return total > 0 ? clamp(-r.top / total) : 0;
}
let running = false;
function frame() {
  let busy = false;
  for (const s of scenes) {
    const tgt = progressOf(s.el, s.start);
    if (s.cur < 0) s.cur = tgt;
    const d = tgt - s.cur;
    s.cur = Math.abs(d) < 0.0004 ? tgt : s.cur + d * 0.12;
    if (s.cur !== tgt) busy = true;
    s.update(s.cur);
  }
  stackFrame();
  if (busy) requestAnimationFrame(frame); else running = false;
}
function kick() { if (!running) { running = true; requestAnimationFrame(frame); } }
if (!RM) {
  if (HAS_GSAP) G.ticker.add(() => stackFrame());
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick, { passive: true });
}

// ---------------- 2. cost ledger ----------------
const sample = SAMPLE_PROFILE;
const costListing = LISTINGS.find((l) => l.id === 'nm-101');
const cr = evaluate(costListing, sample, DEFAULT_WEIGHTS);
const zone = AREAS[costListing.area].zone;
const lines = [
  ['Advertised rent', cr.c.rent],
  [`Energy (EPC ${costListing.epc})`, cr.c.energy],
  ['Water', cr.c.water],
  ['Broadband', cr.c.broadband],
  ['Council tax, single person', cr.c.council],
  [`Tube fares, zone ${zone}, 5 days`, cr.c.travel],
];
$('#cost-rent').textContent = cr.c.rent.toLocaleString('en-GB');
$('#cost-all').textContent = cr.c.total.toLocaleString('en-GB');
$('#cost-meta').textContent = `${costListing.area} · zone ${zone} · ${KIND[costListing.kind]}`;
const ledger = $('#ledger');
ledger.innerHTML = lines.map(([k, v], i) => `<li><span>${esc(k)}</span><span>${i ? '+' : ''}${gbp(v)}</span></li>`).join('');
const ledgerItems = $$('li', ledger);
const costCard = $('.cost-card');
const costImg = $('#cost-img');
const costTotal = $('#cost-total');
const costBar = $('#cost-bar');
function costUpdate(p) {
  costCard.style.setProperty('--ci', `${(1 - ease(span(p, 0, 0.16))) * 10}%`);
  costImg.style.setProperty('--zoom', lerp(1.22, 1, ease(p)).toFixed(4));
  let total = 0;
  ledgerItems.forEach((li, i) => {
    const o = i === 0 ? ease(span(p, 0.02, 0.1)) : ease(span(p, 0.14 + (i - 1) * 0.14, 0.24 + (i - 1) * 0.14));
    li.style.setProperty('--o', o.toFixed(3));
    total += lines[i][1] * (i === 0 ? 1 : o);
  });
  costTotal.textContent = gbp(total);
  costBar.style.setProperty('--p', p.toFixed(4));
}
if (RM) { ledgerItems.forEach((li) => li.style.setProperty('--o', 1)); costTotal.textContent = gbp(cr.c.total); }
else addScene($('#cost'), costUpdate, { scrub: 1 });

// ---------------- 3. homes gallery ----------------
const ranked = rankAll(sample, DEFAULT_WEIGHTS).ranked.slice(0, 6);
const track = $('#track');
const trustTag = (t) => (t.level === 'low' ? '<span class="pill pill-good home-tag">Trust checks passed</span>' : '<span class="pill pill-warn home-tag">Things to check</span>');
track.innerHTML = ranked.map((r) => `
  <a class="home" role="listitem" href="app.html#sample" aria-label="${esc(r.l.title)}: ${gbp(r.c.total)} a month all-in, match ${r.score} out of 100">
    <div class="home-photo"><img src="${esc(r.l.img)}" alt="" loading="lazy" decoding="async" width="1600" height="893" data-crop="${esc(r.l.crop)}" data-flip="${r.l.flip ? 1 : 0}">${trustTag(r.t)}<span class="home-score num" data-s="${r.score}">${r.score}</span></div>
    <div class="home-body"><h3>${esc(r.l.title)}</h3><p class="muted small">${esc(r.l.area)} · zone ${AREAS[r.l.area].zone} · ${esc(matchLabel(r.score))}</p>
      <p class="home-cost"><b>${gbp(r.c.total)}</b><span class="muted small">a month all-in · ${gbp(r.l.rent)} rent</span></p></div>
  </a>`).join('') + `
  <div class="home home-end" role="listitem"><h3>See every match, and why</h3><p>Answer five questions and get your own ranking.</p><a class="btn" href="app.html">Find my nest</a></div>`;
$$('img[data-crop]', track).forEach((img) => { img.style.objectPosition = img.dataset.crop; });
$$('.home-score', track).forEach((s) => s.style.setProperty('--s', s.dataset.s));
function homesUpdate(p) {
  const max = Math.max(0, track.scrollWidth - window.innerWidth);
  track.style.setProperty('--tx', `${(-max * ease(span(p, 0.06, 0.94))).toFixed(1)}px`);
}
if (!RM) addScene($('#homes'), homesUpdate, { scrub: 1.2 });

// ---------------- 4. stacked steps ----------------
const stackCards = $$('[data-stack]');
stackCards.forEach((c, i) => c.style.setProperty('--i', i));
function stackFrame() {
  if (RM) return;
  stackCards.forEach((card, i) => {
    const next = stackCards[i + 1];
    if (!next) return;
    const h = card.offsetHeight;
    const d = next.getBoundingClientRect().top - card.getBoundingClientRect().top;
    const t = 1 - clamp((d - 18) / Math.max(1, h - 18));
    card.style.setProperty('--sc', (1 - t * 0.06).toFixed(4));
    card.style.setProperty('--br', (1 - t * 0.1).toFixed(4));
  });
}
const minis = $$('.mini');
const miniIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('play'); miniIO.unobserve(e.target); } }), { threshold: 0.5 });
minis.forEach((m) => miniIO.observe(m));
$$('.mini-bars i').forEach((i) => i.style.setProperty('--v', i.dataset.v));

// ---------------- 5. scam scanner ----------------
const scamListing = LISTINGS.find((l) => l.id === 'nm-108');
const sr = evaluate(scamListing, sample, DEFAULT_WEIGHTS);
$('#scan-title').textContent = scamListing.title;
$('#scan-meta').textContent = `${scamListing.area} · ${gbp(scamListing.rent)} a month · listed by "${scamListing.landlord}"`;
const scanImg = $('#scan-img');
scanImg.src = scamListing.img; scanImg.style.objectPosition = scamListing.crop; scanImg.dataset.flip = scamListing.flip ? '1' : '0';
$('#scan-flags').innerHTML = sr.t.flags.slice(0, 4).map((f) => `<li class="${f.lvl}"><b>${esc(f.text)}</b><span>${esc(f.why)}</span></li>`).join('');
const scan = $('#scan');
function runScan() {
  const flags = $$('#scan-flags li');
  if (RM) { flags.forEach((f) => f.classList.add('on')); scan.classList.add('done'); return; }
  scan.classList.add('run');
  flags.forEach((f, i) => setTimeout(() => f.classList.add('on'), 350 + i * 300));
  setTimeout(() => scan.classList.add('done'), 1500);
}
const scanIO = new IntersectionObserver(([e]) => { if (e.isIntersecting) { scanIO.disconnect(); runScan(); } }, { threshold: 0.45 });
scanIO.observe(scan);

// ---------------- 6. manifesto ----------------
const man = $('#manifesto');
man.setAttribute('aria-label', man.textContent);
man.innerHTML = man.textContent.split(/\s+/).map((w) => `<span class="w" aria-hidden="true">${esc(w)}</span>`).join(' ');
const words = $$('.w', man);
function manUpdate(p) {
  const n = Math.round(span(p, 0.05, 0.8) * words.length);
  words.forEach((w, i) => w.classList.toggle('on', i < n));
}
if (!RM) addScene(man.closest('.manifesto'), manUpdate, { scrub: 0.6 });

// ---------------- 8. finale ----------------
const finale = $('.finale');
const win = $('#finale-window');
const fvid = $('#finale-video');
function finaleUpdate(p) {
  const e = ease(span(p, 0.05, 0.7));
  const vw = window.innerWidth; const vh = window.innerHeight;
  const w0 = mobile() ? vw * 0.62 : vw * 0.38; const h0 = mobile() ? vh * 0.2 : vh * 0.26;
  win.style.setProperty('--fw', `${lerp(w0, vw, e).toFixed(1)}px`);
  win.style.setProperty('--fh', `${lerp(h0, vh, e).toFixed(1)}px`);
  win.style.setProperty('--fr', `${lerp(Math.min(w0, h0) / 2, 0, e).toFixed(1)}px`);
  win.style.setProperty('--fz', lerp(1.18, 1, e).toFixed(4));
  win.style.setProperty('--fo', ease(span(p, 0.45, 0.8)).toFixed(3));
}
if (!RM) addScene(finale, finaleUpdate, { scrub: 1 });
new IntersectionObserver(([e]) => {
  if (e.isIntersecting) {
    if (!fvid.src) { fvid.src = fvid.dataset.src; fvid.preload = 'auto'; }
    if (!RM) tryPlay(fvid);
  } else if (fvid.src) fvid.pause();
}, { rootMargin: '50% 0px' }).observe(finale);

// ---------------- 3b. London map ----------------
const mapBox = $('#map-art');
if (mapBox) {
  const budget = Number(sample.budget);
  const items = Object.entries(AREAS).map(([area, a]) => {
    const pseudo = { area, kind: 'studio', rent: a.avg.studio, epc: 'C', band: 'B', bills: false };
    const c = costs(pseudo, sample);
    const mins = commuteMinutes(pseudo, sample);
    return { area, title: area, sub: `${gbp(c.total)} · ${mins} min`, tone: c.total <= budget ? 'good' : 'over', count: 0 };
  });
  mapBox.innerHTML = mapSVG(items, { hub: sample.dest });
  mountMap(mapBox);
  const svg = $('svg', mapBox);
  if (RM) animateMap(svg, 1);
  // Draws while the map scrolls into view, so the card is never shown empty.
  else addScene($('#map'), (p) => animateMap(svg, p), { scrub: 0.8, start: 'top 85%', end: 'top -45%' });
}

// ---------------- section headlines: masked word rise ----------------
['#how-title', '#trust-title', '#faq-title', '#homes-title', '#map-title'].forEach((id) => { const h = $(id); if (h) { h.removeAttribute('data-reveal'); h.setAttribute('data-split', ''); } });
if (HAS_GSAP && !RM) {
  G.from('#cost-title > span', { yPercent: 40, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: 0.15, scrollTrigger: { trigger: '#cost', start: 'top 70%' } });
  $$('[data-stack]').forEach((c) => G.from(c.children, { y: 60, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: 0.12, scrollTrigger: { trigger: c, start: 'top 90%' } }));
  window.addEventListener('load', () => ST.refresh());
}
refresh();

kick();
