// Shared entry for reading pages (privacy notice, 404): motion layer, NestBot, contents highlighting.
import './core/live-listings.js';
import { initMotion } from './ui/motion.js';
import { mountChat } from './ui/chat.js';

initMotion();
mountChat();

const header = document.querySelector('.site-header');
if (header) {
  const on = () => header.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', on, { passive: true }); on();
}

// Contents list: highlight the section being read, with a sliding marker.
const toc = document.querySelector('.toc');
if (toc && 'IntersectionObserver' in window) {
  const links = [...toc.querySelectorAll('a[href^="#"]')];
  const marker = toc.querySelector('.toc-marker');
  const setActive = (id) => {
    links.forEach((a) => {
      const on = a.getAttribute('href') === `#${id}`;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      if (on && marker) { marker.style.transform = `translateY(${a.offsetTop}px)`; marker.style.height = `${a.offsetHeight}px`; }
    });
  };
  const io = new IntersectionObserver((es) => {
    const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    if (vis[0]) setActive(vis[0].target.id);
  }, { rootMargin: '-20% 0px -65% 0px' });
  links.forEach((a) => { const s = document.querySelector(a.getAttribute('href')); if (s) io.observe(s); });
  if (links[0]) setActive(links[0].getAttribute('href').slice(1));
}

// 404: the window opens onto a home, then plays.
const v = document.getElementById('nf-video');
if (v) {
  const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!rm) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
}
