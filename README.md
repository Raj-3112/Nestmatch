# NestMatch

A user-first rental matching prototype for early-career renters moving to London (WM9N6 coursework, case study 1). Renters answer five short questions and get homes ranked by fit, with the all-in monthly cost, an explainable match score, scam checks and a viewing plan.

All listings, landlords and prices are fictional.

AI build log (coursework appendix): [docs/AI_BUILD_LOG.md](docs/AI_BUILD_LOG.md)

## Run it

Needs **Node.js 22.13 or newer** (it uses the built-in SQLite driver). There is nothing to install.

```bash
npm start
```

Open http://localhost:8787. The database is created at `data/nestmatch.db` on first run.

```bash
npm test
```

Runs 77 tests: matching engine, budget planner, moving checklist, profile cleaning, and the API (auth, CSRF, sessions, reports, feedback, file serving).

```bash
npm run export-feedback
```

Prints every tester's feedback and the listing reports, for Section E of the portfolio.

## What's where

```
index.html, app.html, privacy.html, 404.html   pages
assets/css/        base (tokens, components), landing, app, doc
assets/js/data/    listings.js: mock listings and area data
assets/js/core/    engine.js (costs, trust, scoring), budget.js (what can I afford), move.js (moving checklist, key dates, bills check), profile.js, validation.js, api.js, store.js
assets/js/ui/      onboarding, results (results, compare, plan), planner (budget and My move), account, dom helpers
server/            server.js (HTTP + API), db.js (SQLite schema), export-feedback.js
tests/             engine.test.mjs, server.test.mjs
docs/              FEATURES.md, SEO_AUDIT.md, SECURITY_AUDIT.md
```

The matching logic, input rules and listing data are plain ES modules shared by the browser and the server, so both always agree.

## Deploy (Render, free)

1. Create a **private** GitHub repository called `nestmatch` (no README), then from this folder:
   ```bash
   git remote add origin https://github.com/YOUR-NAME/nestmatch.git
   git push -u origin main
   ```
2. On [render.com](https://render.com) sign in with GitHub, choose **New › Blueprint**, pick the repository. Render reads `render.yaml`.
3. When asked, enter `DEMO_RENTER_PASSWORD` and `DEMO_ADMIN_PASSWORD` (10+ characters each; these become the hosted demo logins). Leave `ANTHROPIC_API_KEY` empty unless you want Claude in NestBot. Click **Apply**.
4. After the first deploy your site is at `https://nestmatch.onrender.com` (or similar).

Free-tier notes: the service sleeps after 15 minutes without visitors (the next visit takes about a minute to wake), and the SQLite database is reset on every restart or deploy, so accounts, bookings and feedback do not persist. For lasting data use a paid instance with a persistent disk mounted at `data/`.

Static only (no accounts): any static host works (Netlify, Cloudflare Pages); matching and NestBot run, sign-in, booking and admin show as offline. `_headers` applies the security headers.

Before a public launch, replace the placeholder domain `nestmatch.example` in the HTML, `robots.txt` and `sitemap.xml`.

## Why no framework

Next.js or React would work, but they add a build step, hundreds of npm packages and a heavier page for no gain at this size. Plain modules keep the prototype fast (131 KB home page, LCP 0.7 s), dependency-free and easy to explain at the demo. The code is already split the way a React app would be (data, logic, views, API), so moving to a framework later is a contained change.

## Design and motion

- Built from the MotionSites "Wild Pil" reference: the hero's hairline between NE and ST opens into a window onto a home (footage from the MotionSites media library, loaded from its CDN).
- Scroll scenes use **GSAP 3.12.5 + ScrollTrigger** and **Lenis 1.1.13** smooth scrolling, vendored in `assets/vendor/` so the site has no runtime third-party scripts. Every scene has a reduced-motion fallback.
- Listing photos in `assets/img/listings/` are AI-generated illustrations (Gamma), shared across listings by home type.

## NestBot (chat)

- Works with no setup: the built-in assistant answers from the live matching engine (best matches, cheapest homes, areas, commutes, scam checks, deposits, council tax, guarantors, documents, comparisons).
- To use Claude for open-ended questions, set a key before starting the server:

  ```bash
  ANTHROPIC_API_KEY=your-key npm start
  ```

  It calls `claude-opus-5-5` through the official `@anthropic-ai/sdk` (the only dependency, `npm install` once), grounded in the listing data and the renter's own matches, with server-side refusal fallbacks enabled. Any API error falls back to the built-in assistant. Set `NESTBOT_MODEL` to use another model.
- Without the server (static hosting) the chat still works, using the built-in assistant in the browser.
