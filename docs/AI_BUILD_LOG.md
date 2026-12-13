# NestMatch: AI build log (Appendix B)

WM9N6-15 Individual AI-Assisted Innovation Prototype · Case Study 1: NestMatch · Student ID 5834473

Live: https://nestmatch-tb3h.onrender.com · Backup: https://nestmatch-inru.netlify.app · Code: https://github.com/Raj-3112/Nestmatch

This log records how I used AI tools and what I decided myself, from the first build on 7 December 2026 to the final fixes on 13 December 2026.

## 1. Tools used

| Tool | What I used it for | What I did not use it for |
| --- | --- | --- |
| Claude Code (Claude Opus, desktop app) | Writing and testing the code, fixing deploy errors, writing the user guide, security checks, screenshots, and reviewing the evidence portfolio and suggesting revisions | Choosing the problem, target user, scoring priorities or which feedback to act on |
| ChatGPT in Codex (OpenAI) | Suggesting an initial report structure and wording, and a review of the live site that found five accuracy problems | Final wording or factual claims without my checking |
| AI image generator | Four illustrative property photos, reused across the fictional listings and labelled on the site as AI-generated | Real property photos |

GitHub, Render and Netlify hosted the code and the live sites; they are not AI tools.

## 2. Development stages

| Stage | Date | What happened | Evidence |
| --- | --- | --- | --- |
| 1. Core prototype | 7 Dec | Five-step onboarding, all-in cost engine, ranking, trust checks, viewing plan, accounts, NestBot | Commit f417324; Figures 1–6 |
| 2. Go live | 7 Dec | Deployed on Render; fixed two failed deploys | Commits ce5980e, 6f06454 |
| 3. Admin and backup | 7 Dec | Admin can add, edit and delete homes; static Netlify backup | Commits adb1aec, b09f5a9 |
| 4. Pitch | Before 13 Dec | DTI Roadshow pitch: audience 3.9/5 (11 votes), panel 3.3/5 | Feedback email, 13 Dec |
| 5. Feedback changes | 13 Dec | Budget planner, 'Where are you moving from?', My move, design rating by renter group | Commit 247105f; Figures 7–8 |
| 6. Review fixes | 13 Dec | Deposit deadline, month-end dates, landlord check wording, disclosures, keyboard access; security re-check | Commit ae8a448; Appendix D |

## 3. Example prompts and what I did with the output

| My prompt (as typed) | What the AI produced | My decision |
| --- | --- | --- |
| "add that feature even if it restarts i will be able to add and show" | Admin form to add, edit and delete homes, with photo upload and a live score preview | Accepted. I accepted that Render's free plan wipes added homes on restart, and planned to re-add them before demos |
| "on what basis are we ranking and how do we know if the home is a scam" | An explanation of the 40/30/20/10 weights and the scam rules | Corrected. It said an unverified landlord lowers the score; the code showed it does not. I fixed the answer before using it in the pitch |
| "based on this i need to make some changes in my project" (with the DTI feedback) | A plan mapping each feedback point to a feature, then the code and tests | Accepted the plan, but changed the budget rule (section 4) |
| A review of the live site (Codex) | Five accuracy problems, including a wrong deposit deadline | Accepted all five, checked each against the code and GOV.UK guidance, then fixed them with Claude Code |

## 4. Accepted, rejected and corrected

**Accepted.** Scoring as plain, tested functions, so every number can be explained. Serious scam signs remove a home from the ranking rather than just lowering its score. A static backup site in case the main site is asleep during the demo.

**Rejected or changed.** The first budget planner used a single 40% cap on take-home pay. When I tried £3,000 a month, only rooms in shared houses fitted, which felt discouraging, so I added a 50% 'stretch' option and kept 40% as the default. I also rejected wording that told users they 'pass' the landlord income check, because the planner only estimates it.

**Corrected.** The ranking explanation above. The deposit reminder, which counted 30 days from move-in instead of from when the landlord receives the deposit. Date maths that turned 31 August plus six months into March. My own wrong arithmetic in one budget test.

**Safety.** When I pasted a GitHub token into the chat, the AI refused to use it and told me to revoke it. I gave access by adding a collaborator instead.

## 5. Problems and fixes

| Problem | Cause | Fix |
| --- | --- | --- |
| First Render deploy failed | A .gitignore rule hid the listings data file | Anchored the rule to the project root; tested with a fresh clone |
| Second Render deploy failed | Demo passwords in Render settings were too short | The site now starts and logs a warning |
| Netlify backup showed 401 | New Netlify sites are private by default | Set visitor access to public |
| Added homes disappeared | The free plan resets the database on restart | Documented; demo accounts are recreated at start-up |

## 6. AI help with the evidence portfolio

I used AI tools to help review the report's structure, clarity and alignment with the DTI feedback and the marking rubric, and to suggest revisions, including suggested wording. Codex suggested an initial structure and text from the brief, rubric, code and feedback. Claude Code suggested revisions against the rubric, checked statistics against the original ONS, GOV.UK and ICO pages, formatted the Harvard references, captured the screenshots and helped prepare the security appendix.

I reviewed the suggestions and checked the report against my project evidence. Suggested text twice included things that had not happened, an invented 'what did not work' point and an invented rejected suggestion, and I removed both. No tester results were generated: the report says plainly that the three individual sessions are still to be recorded. The final submission reflects my own understanding and must comply with the course's rules on AI assistance.

## 7. Reflection

**What worked.** AI let one person build, test and deploy a working product in about a week. The 75 automated tests made late changes safe, and the AI caught security issues I would have missed.

**What did not.** The AI does not know renting in London the way a renter does. Its first budget rule was correct but unhelpful, and I only noticed by trying a real example. It stated one fact about the ranking that the code did not support, and both tools wrote some confident sentences that the evidence did not back. I learned to check answers against the code and the original source before using them.

**My role.** I chose the case, the user, the problem and the features, decided how to respond to feedback, and accepted or rejected every suggestion. The AI built and drafted what I decided, and I tested each feature in the browser before presenting it.
