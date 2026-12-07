# SEO audit: NestMatch

Audited 4 December 2026 against the local build (`npm start`, http://localhost:8787). Checks were run in the browser (DOM, Performance API) plus manual review of the files.

## Summary

| Area | Result |
|---|---|
| Indexability (robots, sitemap, canonical, status codes) | Pass |
| Titles and meta descriptions | Pass (1 fixed) |
| Headings and semantic HTML | Pass |
| Structured data (JSON-LD) | Pass |
| Social sharing (Open Graph, Twitter) | Pass |
| Mobile and accessibility signals | Pass |
| Core Web Vitals (lab) | Pass |
| Content discoverability of the app | Known limitation |

## Findings

### Indexability
- `robots.txt` allows everything except `/api/` and links the sitemap. ✅
- `sitemap.xml` lists `/`, `/app.html`, `/privacy.html` with `lastmod`. ✅
- Every page has a `rel="canonical"`. ✅
- Unknown URLs return a real **HTTP 404** with a branded page marked `noindex` (no soft 404s). ✅
- **Action before launch:** canonical, sitemap, robots and Open Graph URLs use the placeholder domain `nestmatch.example`. Replace it with the real domain everywhere (search the repo for `nestmatch.example`).

### Titles and descriptions
| Page | Title (chars) | Description (chars) |
|---|---|---|
| `/` | NestMatch \| London rentals matched to your real budget (55) | 143 |
| `/app.html` | Find my matches \| NestMatch (27) | 139 |
| `/privacy.html` | Privacy notice \| NestMatch (26) | 91 |

- **Fixed:** the home page description was 177 characters and would be truncated in results. It is now 143.
- The app updates `document.title` per view (for example "Money (step 2 of 5) | NestMatch"), which helps history, tabs and screen readers.

### Headings and semantics
- Exactly one `<h1>` per page; no skipped levels (H1 → H2 → H3). ✅
- Landmarks: `header`, `nav` (labelled), `main`, `footer`; skip link to main content. ✅
- `lang="en-GB"`, UTF-8, responsive viewport. ✅
- All links have text or an `aria-label`; no images without `alt` (icons are inline SVG with `aria-hidden`). ✅

### Structured data
`index.html` has one JSON-LD `@graph` (parsed without errors) with `Organization`, `WebSite`, `WebApplication` (free, area served London) and `FAQPage`. The FAQ text matches the visible FAQ on the page, as Google requires.

### Social sharing
- `og:title`, `og:description`, `og:url`, `og:image` (1200×630 PNG, 200 OK), `og:image:alt`, `og:locale`. ✅
- `twitter:card = summary_large_image`. ✅
- Web app manifest with 192px, 512px and SVG icons; `apple-touch-icon`; light and dark `theme-color`. ✅

### Performance (lab, local server, desktop Chrome)
| Metric | Home page |
|---|---|
| Largest Contentful Paint | 0.71 s (good < 2.5 s) |
| Cumulative Layout Shift | 0.000 (good < 0.1) |
| DOMContentLoaded | 35 ms |
| Requests / transfer | 11 / 131 KB |

No framework or build step, no third-party scripts, images are SVG except the share image. Fonts load from Google Fonts with `preconnect` and `display=swap`.

### Accessibility signals that also help SEO
- Colour contrast checked for every text/background token pair in both themes: lowest is 4.74:1 (light, green on green tint), so all pass WCAG AA.
- `prefers-reduced-motion` is respected everywhere.

## Known limitations and recommendations

1. **The app is client-rendered.** Search engines see the welcome screen's `<noscript>` text and the meta tags, not the matching results. That is fine because results are personal; the landing page carries the indexable content.
2. **Self-host the fonts** for a small LCP gain and to remove the third-party request (also a privacy win).
3. **Add area landing pages** (for example "Renting in Selly Oak: all-in costs") generated from the area data. This is the main organic-growth opportunity for a live service.
4. **Submit the sitemap** in Google Search Console and Bing Webmaster Tools after deploying to the real domain.

---

## Re-audit after the redesign (4 December 2026, London version)

Checked every page as served (`/`, `/app.html`, `/privacy.html`, `/admin.html`, a missing URL) plus `robots.txt`, `sitemap.xml` and the share image.

| Check | `/` | `/app.html` | `/privacy.html` | `/admin.html` | 404 |
|---|---|---|---|---|---|
| Status | 200 | 200 | 200 | 200 | **404** |
| Title (chars) | 54 | 27 | 26 | 17 | 26 |
| Description (chars) | 139 | 135 | 136 (fixed) | none (noindex) | none (noindex) |
| One `<h1>` | ✅ | ✅ (fixed) | ✅ | rendered by script | ✅ |
| Canonical | ✅ | ✅ | ✅ | n/a | n/a |
| Open Graph / Twitter | ✅ | ✅ | ✅ (fixed) | n/a | n/a |
| Robots | index | index | index | **noindex, nofollow** | **noindex** |
| JSON-LD | Organization, WebSite, WebApplication (areaServed London), FAQPage | none | none | none | none |

- FAQ structured data matches the visible FAQ questions and answers exactly.
- No skipped heading levels; every image has `alt`; `lang="en-GB"` everywhere.
- Landing page (local, cached): LCP 72 ms, CLS 0.018, 21 requests, 575 KB plus footage.

**Fixed in this pass**
1. `/app.html` had no `<h1>` until JavaScript ran. It now ships a real heading and intro that the app replaces on load.
2. Privacy description was 91 characters; now 136. Added `og:type`, `og:url`, `og:site_name` and `twitter:card`.
3. `robots.txt` blocked `/admin.html`, which stops crawlers from reading its `noindex`. The block is removed so `noindex` is honoured.
4. The hero footage is 7.9 MB. It now loads metadata only, starts after the page has loaded, pauses off screen, and does not play at all when the visitor has Data Saver on or a 2G connection.

**Still to do before launch:** replace `nestmatch.example` with the real domain; consider a lighter (under 2 MB) cut of the hero footage for phones.
