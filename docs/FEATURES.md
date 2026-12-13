# NestMatch: feature list and priorities

NestMatch is a user-first rental matching prototype for early-career renters moving to London (mock data). This file lists every feature and sub-feature, its priority, why it is there, and its status in the prototype.

Priority key:

- **P0 (must have)**: required by the WM9N6 brief. The prototype fails the brief without it.
- **P1 (should have)**: lifts the mark against the rubric (trust, Innovation 2.0, iteration evidence).
- **P2 (could have)**: shows scalability and future direction. Built where cheap, otherwise documented as next steps.

Status: ✅ built and tested · ⏭ next step (not built, discuss in Section G). All listings, landlords and prices are mock data.

## P0: required by the brief

| # | Feature | Sub-features | Brief / rubric link | Status |
|---|---|---|---|---|
| 1 | Renter onboarding flow | 5 short steps (You, Money, Getting around, What matters, Deal-breakers); progress bar; Back/Next; per-step "why we ask" panel; live renter profile; review screen with Edit links; sample renter for a fast demo | "Must begin with a new user onboarding experience" | ✅ |
| 2 | Clearly defined target user | Renter types (student, graduate, young professional, relocating); copy written for first-time renters | "A clearly defined target user" | ✅ |
| 3 | All-in cost calculator | Rent + energy (by EPC) + water + broadband + council tax (student exemption, 25% single person discount, shared split) + commute fares; upfront cost (5-week deposit cap, first month); income stress check (40% / 50%); guarantor check (30x rent rule) | Minimum journey: budget and affordability | ✅ |
| 4 | Commute estimate | Destination, mode (public transport, cycle, walk), days per week, max minutes; minutes and monthly fares per home | Minimum journey: commute needs | ✅ |
| 5 | Lifestyle matching | Up to 3 ranked priorities (weights 3/2/1); furnished preference; move-in date fit | Minimum journey: lifestyle priorities | ✅ |
| 6 | Deal-breakers | Hard filters (budget +10%, EPC C+, step-free, bills included, own bathroom, parking, furnished); automatic rules (pets, couples and single-let rooms) | Minimum journey: deal-breakers | ✅ |
| 7 | Personalised output | Ranked shortlist with match score out of 100; match label; top reasons as chips | "Personalised output: recommendation, match, shortlist" | ✅ |
| 8 | Transparency feature | "Why this score" breakdown per factor and weight; "How NestMatch ranks homes" panel; hidden-homes list with reasons; no paid ranking | "Trust, safety, transparency or ethical feature" | ✅ |
| 9 | Scam and trust checks | Rent far below local average; payment before viewing; off-platform contact; holding deposit above 1 week (Tenant Fees Act 2019); no deposit protection scheme; unverified landlord; renter reports. High-risk homes are moved out of the ranking into "Check before you view" | Issues to consider: scams, trust | ✅ |
| 10 | Fair housing safeguards | Ranking never uses protected characteristics or benefits status; listings with "No DSS" wording are removed, with the reason shown | Issues to consider: discrimination, bias | ✅ |
| 11 | Privacy and consent | Consent gate before onboarding; plain-language "what we use / never use"; data stays in the browser; delete-my-data control | Issues to consider: data privacy | ✅ |

## P1: should have

| # | Feature | Sub-features | Why | Status |
|---|---|---|---|---|
| 12 | Tune my priorities | Four weight sliders; live re-rank with animated reordering; reset | User control over the algorithm (Innovation 2.0, user-driven design) | ✅ |
| 13 | Shortlist and compare | Save up to 3 homes; side-by-side compare table | Decision support | ✅ |
| 14 | Viewing plan | Personalised checklist (before, at, before paying); legal step timeline; documents to bring; tick-off state | "Next-step journey" output | ✅ |
| 15 | Community reports (co-creation) | Signed-in renters report a listing (fixed reasons, one per person); counts are shared with every renter from the database; 3+ reports pause the listing | Open innovation, co-creation, ecosystem | ✅ |
| 16 | Feedback capture for testing | "Was this useful?" rating + comment saved to the database; `npm run export-feedback` prints all responses for the portfolio | Section E evidence (3+ testers) | ✅ |
| 17 | Accounts | Sign up, sign in, sign out; server sessions (httpOnly cookie, 30 min idle); saved answers, shortlist and checklists in SQLite; show my data; delete account | Return visits, saved searches | ✅ |
| 18 | Accessibility | Keyboard navigation, visible focus, labels on every control, reduced-motion support, colour contrast, screen-reader live regions | Inclusion (rubric LO5) | ✅ |
| 19 | Motion design | Hero match demo; step transitions; score ring count-up; FLIP re-rank; expanding details; toasts | Clarity of state changes | ✅ |
| 19a | What can I afford? (added after pitch feedback) | Take-home pay or salary (take-home estimated); monthly spending and saving goal; comfortable 40% / stretch 50% share; typical bills, council tax and travel taken off; landlord 30x-rent income check; homes and areas that fit; "Use as my budget" | DTI feedback: help people budget from income | ✅ |
| 19b | Where are you moving from? (added after pitch feedback) | Abroad / another UK city / already in London; tailored viewing-plan documents | DTI feedback: focus on people moving to London | ✅ |
| 19c | My move hub (added after pitch feedback) | Staged moving checklist tailored by origin; key tenancy dates (deposit protection, break clause, renewal, end); bills check against estimates with tips | DTI feedback: continued use after the search | ✅ |
| 19d | Design feedback by renter group (added after pitch feedback) | "How does NestMatch look and feel?" rating sent with renter group; admin table per group | DTI feedback: test design with every target group | ✅ |

## P2: could have (scalability)

| # | Feature | Sub-features | Status |
|---|---|---|---|
| 20 | Modular code structure | Pure logic modules (costs, trust, scoring) with unit tests, separated from UI | ✅ |
| 21 | SEO foundation | Meta tags, Open Graph, JSON-LD, sitemap, robots, canonical, 404 page | ✅ |
| 22 | Security headers | CSP, referrer policy, frame protection, permissions policy (sent by the server; `_headers` for static hosts) | ✅ |
| 22a | Backend and database | Node server with no dependencies, SQLite, JSON API, CSRF protection, rate limits, input allow-lists, 20 API tests | ✅ |
| 22b | Offline mode | Static hosting without the server still runs matching; accounts and shared reports switch off with a clear message | ✅ |
| 23 | Production auth extras | Email verification, password reset, MFA / passkeys | ⏭ |
| 24 | Live listings | Partner feeds or a listings API, landlord verification (ID + Land Registry title check) | ⏭ |
| 25 | Real commute data | Transit API (e.g. TfWM journey planner) | ⏭ |
| 26 | Landlord / agent portal | Verified listings, viewing calendar, response-time badges | ⏭ |
| 27 | Housemate matching | Compatibility quiz for shared houses | ⏭ |
| 28 | Multi-city | Area data per city, city picker | ⏭ |
