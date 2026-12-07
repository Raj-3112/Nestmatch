// Schematic London map (not to scale): the Thames, Travelcard zones 1 and 2, work hubs and area pins.
// Used as a scroll-scrubbed motion graphic on the landing page and as an area filter in the app.

import { esc } from './dom.js';

export const AREA_POS = {
  Wembley: [140, 175], Walthamstow: [700, 110], Islington: [520, 205], Shoreditch: [612, 250], Stratford: [770, 215],
  'Canada Water': [655, 372], Greenwich: [780, 412], Peckham: [598, 462], Brixton: [488, 462], Clapham: [392, 438],
};
export const HUBS = { city: [566, 298, 'Bank'], wharf: [722, 335, 'Canary Wharf'], kx: [484, 228, "King's Cross"] };
const THAMES = 'M-10 352 C 90 318 170 392 262 372 S 380 300 452 332 S 540 362 590 330 S 650 300 690 338 S 708 410 742 378 S 790 300 842 340 S 930 372 1010 336';

/**
 * items: [{ area, title, sub, tone: 'good'|'over'|'none', count }]
 * opts.hub: destination key to mark; opts.interactive: render pins as buttons.
 */
export function mapSVG(items, { hub = 'city', interactive = false, active = null } = {}) {
  const pins = items.map((it, i) => {
    const [x, y] = AREA_POS[it.area];
    const left = x > 820;
    const tx = left ? -16 : 16;
    const anchor = left ? 'end' : 'start';
    const r = it.count ? Math.min(14, 8 + it.count * 2) : 8;
    const attrs = interactive
      ? `role="button" tabindex="0" data-act="map-area" data-area="${esc(it.area)}" aria-pressed="${active === it.area}" aria-label="${esc(it.area)}: ${esc(it.sub)}"`
      : 'aria-hidden="true"';
    return `<g class="pin tone-${it.tone}${active === it.area ? ' is-active' : ''}" data-i="${i}" transform="translate(${x} ${y})" ${attrs}><g class="pin-in">
      <circle class="pin-halo" r="${r + 10}"></circle><circle class="pin-dot" r="${r}"></circle>
      <g class="pin-label"><text x="${tx}" y="-4" text-anchor="${anchor}" class="pin-t">${esc(it.title)}</text><text x="${tx}" y="14" text-anchor="${anchor}" class="pin-s">${esc(it.sub)}</text></g>
    </g></g>`;
  }).join('');
  const h = HUBS[hub];
  const hubMark = h ? `<g class="hub" transform="translate(${h[0]} ${h[1]})" aria-hidden="true"><rect x="-7" y="-7" width="14" height="14" rx="3"></rect><text x="0" y="-14" text-anchor="middle">${esc(h[2])}</text></g>` : '';
  return `<svg class="lmap" viewBox="0 0 1000 560" role="${interactive ? 'group' : 'img'}" aria-label="Schematic map of London areas">
    <ellipse class="zone z2" cx="570" cy="300" rx="330" ry="215"></ellipse>
    <ellipse class="zone z1" cx="570" cy="300" rx="150" ry="100"></ellipse>
    <text class="zone-t" x="570" y="196" text-anchor="middle">Zone 1</text>
    <text class="zone-t" x="570" y="80" text-anchor="middle">Zone 2</text>
    <path class="thames" d="${THAMES}"></path>
    ${hubMark}
    ${pins}
  </svg>`;
}

// Scroll-scrubbed reveal: river draws, zones trace, pins pop in sequence. p in [0, 1].
export function animateMap(svg, p) {
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ease = (t) => 1 - (1 - t) ** 3;
  const back = (t) => { const c1 = 1.70158; const c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
  const river = svg.querySelector('.thames');
  if (river) {
    const len = river.__len || (river.__len = river.getTotalLength());
    river.style.strokeDasharray = len;
    river.style.strokeDashoffset = (len * (1 - ease(clamp(p / 0.35)))).toFixed(1);
  }
  svg.querySelectorAll('.zone').forEach((z, i) => {
    const len = z.__len || (z.__len = z.getTotalLength());
    z.style.strokeDasharray = `${len}`;
    z.style.strokeDashoffset = (len * (1 - ease(clamp((p - 0.08 - i * 0.08) / 0.35)))).toFixed(1);
  });
  svg.querySelectorAll('.zone-t, .hub').forEach((t) => { t.style.opacity = ease(clamp((p - 0.3) / 0.15)).toFixed(3); });
  const pins = [...svg.querySelectorAll('.pin')];
  pins.forEach((pin, i) => {
    const start = 0.35 + (i / pins.length) * 0.45;
    const t = clamp((p - start) / 0.12);
    pin.style.setProperty('--s', Math.max(0, back(t)).toFixed(3));
    pin.style.setProperty('--o', ease(t).toFixed(3));
  });
}

// CSP forbids inline style attributes, so per-pin delays are set here after insertion.
export function mountMap(root) {
  root.querySelectorAll('.pin[data-i]').forEach((pin) => pin.style.setProperty('--i', pin.dataset.i));
}
