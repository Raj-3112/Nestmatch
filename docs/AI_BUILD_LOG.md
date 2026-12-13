# NestMatch: AI build log (appendix)

WM9N6-15 Individual AI-Assisted Innovation Prototype · Case study 1: NestMatch
Live prototype: https://nestmatch-tb3h.onrender.com · Backup (no accounts): https://nestmatch-inru.netlify.app · Code: https://github.com/Raj-3112/Nestmatch

This log shows how AI tools were used and what I decided myself. It covers the main build (7 Dec 2026) and the iteration after the DTI Roadshow pitch feedback (13 Dec 2026).

## 1. Tools and what each was used for

| Tool | Used for | Not used for |
|---|---|---|
| Claude Code (Claude Opus, desktop app) | Writing and testing the code (matching engine, server, database, pages), fixing deploy errors, writing the user guide and tests, deploying to Render and Netlify | Choosing the problem, the target user or the scoring priorities: I set these |
| AI image generation | Illustrative property photos (four images reused across listings, labelled as AI-generated on the site) | Real property photos |
| Render / Netlify / GitHub | Hosting the live prototype, a static backup, and version history | (not AI tools) |

## 2. Development stages

| Stage | Date | What happened | Evidence |
|---|---|---|---|
| 1. Core prototype | 7 Dec | Onboarding (5 steps), all-in cost engine, ranking, trust checks, viewing plan, accounts, NestBot chat | Commit f417324 · [Screenshot: onboarding step 1] |
| 2. Go live | 7 Dec | Pushed to GitHub, deployed on Render, fixed two failed deploys | Commits ce5980e, 6f06454 · [Screenshot: Render "Live"] |
| 3. Admin properties | 7 Dec | Admin can add, edit and delete homes with photo upload, shown to renters straight away | Commit adb1aec · [Screenshot: admin Properties form with live preview] |
| 4. Backup hosting | 7 Dec | Static build on Netlify so the demo works if Render is asleep | Commit b09f5a9 |
| 5. Pitch | Before 13 Dec | 5-minute investor pitch, 3-minute Q&A. Audience 3.9/5, panel 3.3/5 | [Screenshot: DTI feedback email] |
| 6. Iteration on feedback | 13 Dec | Budget planner, "moving from" question, My move hub, design feedback by renter group | Commit 247105f · [Screenshots: Budget page, My move page, admin design table] |

## 3. Example prompts and outputs

| # | My prompt (verbatim) | What the AI produced | My decision |
|---|---|---|---|
| 1 | "add that feature even if it restarts i will be able to add and show" (admin adding properties) | Add / edit / delete form with photo upload, live score preview, server validation; ids nm-201 upwards | Accepted. I asked for it to deploy straight away. Accepted the limit that Render's free plan wipes added homes on restart, and planned to re-add them before demos |
| 2 | "also deploy it on netlify or vercel so that i have a backup link to open" | Static build script that copies only public files; Netlify site; check that server files and secrets return 404 | Accepted. The backup has no accounts or shared reports, which is fine for a fallback |
| 3 | "on what basis are we ranking and how do we know if the home is a scam" | Explanation from the code: 40/30/20/10 weights; serious scam flags move a home to "Check before you view" | Accepted, but the AI first said an unverified landlord lowers the score. Checking the code showed medium warnings do not change the score, and the answer was corrected before I used it in the pitch |
| 4 | "based on this i need to make some changes in my project" (with the DTI feedback screenshot) | A plan mapping each feedback point to a feature, then the code, 12 new tests and updated guides | Accepted the plan. See section 4 for what changed in the detail |

## 4. Iteration after the DTI feedback

| Feedback point | What I changed | Why |
|---|---|---|
| "Helping people budget may be more useful than showing spending… if someone earns £3,000 a month, how much can they afford? Landlords require rent within a share of income" | New **What can I afford?** page: pay, minus everyday spending and saving, capped at a share of pay, minus typical bills, council tax and travel, then the landlord check (yearly income at least 30x monthly rent). Shows homes and areas that fit, and "Use £X as my budget" | Starts from the renter's money, not listings. £3,000 take-home gives £1,200 all-in, rent up to about £830 |
| "Moving to London could be a strong focus (from abroad or another city)" | New onboarding question **Where are you moving from?** The viewing-plan documents change for people from abroad (share code, guarantor services) | Newcomers face different paperwork, so the advice should differ |
| "Think about continued use" | New **My move** hub: moving checklist by stage and by where you come from, key tenancy dates (deposit protection, break clause, renewal), and a bills check against NestMatch's estimate | Gives a reason to come back after the search ends, and the renewal date brings people back when they next move |
| "Test how customers perceive the design so it attracts all target groups" | Feedback now asks **How does NestMatch look and feel to you?** and records the renter group. Admin shows the design rating per group | Turns design testing into evidence I can compare across groups |

## 5. Suggestions accepted, rejected and corrected

**Accepted**
- Keep scoring as plain, tested functions so every number on screen can be explained and tested.
- Serious scam signals take a home out of the ranking rather than just lowering its score.
- A static backup site in case the main site is asleep during the demo.

**Rejected or changed**
- **Housing at 40% of pay only.** The first version of the budget planner used one 40% cap. With £3,000 take-home this showed only rooms in shared houses, which felt discouraging and unrealistic for London. I added a **Stretch (50%)** choice and kept 40% as the default, so the renter sees the trade-off.
- **Using a GitHub token pasted into chat.** The AI refused to use it and told me to revoke it. I gave access by adding a collaborator instead.

**Corrected**
- The ranking explanation (section 3, row 3).
- My own wrong arithmetic in a test for the budget planner, found when the test failed and fixed.

## 6. Problems and how they were solved

| Problem | Cause | Fix |
|---|---|---|
| Push to GitHub refused (403) | This Mac was signed in to a different GitHub account | Added that account as a collaborator, then pushed |
| First Render deploy failed: module not found | A `.gitignore` rule `data/` also excluded `assets/js/data/listings.js` | Changed it to `/data/`; tested with a fresh clone |
| Second Render deploy failed | Demo passwords in Render settings were too short, and the seed script stopped the start-up | Seed now logs a warning and the site still starts |
| Netlify backup showed 401 | New Netlify projects are private by default | Set Visitor access to Public |
| Admin form photos showed very tall | Image height attribute applied in CSS | Added `height: auto` |
| Added homes disappear | Render's free plan resets the database on restart | Documented; re-add homes before demos |

## 7. Reflection on AI assistance

**Quality.** The AI wrote working code quickly and added automated tests (72 now), which made it safe to change things late. It also caught security problems I would have missed (for example, it refused the pasted token and checked that server files are not public on the backup site).

**Limits.** The AI does not know London renting the way a renter does. Its first budget rule was correct but too strict to be useful, and I only saw that by trying the £3,000 example myself. It also stated one fact about the ranking that the code did not support. I learned to ask it to check against the code before using an answer in the pitch.

**Risks.** All listings and prices are mock data. The take-home pay estimate is simplified (England, income tax and National Insurance only). The tips about deposits and tenancy dates are general guidance, not legal advice. Relying on AI-written code means I must understand what it does, so I read and tested each feature in the browser before presenting it.

**My role.** I chose the case, the target user, the problem (the real monthly cost of renting in London), which features mattered, how to respond to the pitch feedback, and what to accept or reject. The AI built what I decided and explained the trade-offs.

## 8. AI assistance with the evidence portfolio

| Tool | Purpose | Example instruction | My review and decisions |
|---|---|---|---|
| ChatGPT in Codex (OpenAI) | Review the project materials, compare the prototype with the DTI Roadshow feedback and coursework brief, check external evidence, and draft the evidence portfolio | “Scan the whole file and check if there is any mistake and correct it. Also check against this feedback … make me a report and humanize it” | The workspace did not contain an existing portfolio, so the AI drafted a new one from the coursework brief, rubric, source code, user guide, pitch script, build log and feedback screenshot. I should check the final draft against what I actually built and learned before submission. |

**Accepted and changed.** I used the suggested A–G portfolio structure and incorporated official ONS, government and ICO sources. I kept the feedback scores and the four post-pitch changes, but clarified that the scores are pitch feedback rather than usability results. I also included the missing testing requirement as an evidence gap instead of inventing three tester accounts.

**Rejected or qualified.** The draft did not claim that NestMatch has already disrupted the rental market, that the budget percentages are universal affordability rules, or that a warning proves a listing is fraudulent. These claims are not supported by the prototype or available evidence. The report states that the figures and listings are simulated and that the 30-times-rent check is a screening heuristic.

**Limits and next step.** AI helped organise and phrase the evidence, but it cannot verify my personal experience or supply missing user research. Before submission I need to confirm that each first-person statement reflects my work, check the citations and current guidance, and complete and document the three task-based user sessions required by the brief. No usability-test results were generated by AI.
