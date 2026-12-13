# NestMatch user guide

NestMatch is a prototype that matches early-career renters to London homes. It starts with the renter (budget, commute, lifestyle, deal-breakers), shows what each home really costs every month, explains every match score, and checks listings for scam signs. All listings, landlords and prices are fictional.

## 1. Start it

```bash
cd ~/Desktop/raj/nestmatch
npm start
```

Open **http://localhost:8787**. First time only, run `npm run seed` to create the demo account (it also resets it if a demo went wrong).

| Command | What it does |
|---|---|
| `npm start` | Runs the website, API and database on port 8787 |
| `npm run seed` | Creates or resets the demo account, with answers already filled in |
| `npm test` | Runs 72 automated tests (matching engine, budget planner, moving checklist, chat, API, admin, security) |
| `npm run export-feedback` | Prints all tester feedback and listing reports, for Section E of the portfolio |

## 2. Logging in

| Account | Email | Password | Where to sign in |
|---|---|---|---|
| Client (renter) "Sam" | `sam.renter@nestmatch.example` | `Shoreditch-Studio-1550` | `/app.html` → **Sign in** (top right). Opens "Your matches, Sam" with 2 homes shortlisted. |
| Admin | `admin@nestmatch.example` | `Moderator-Desk-2027` | Sign in the same way, then open `/admin.html`. |

These are test logins for your local copy only (stored in `server/demo-account.json`); never reuse them anywhere real. If one stops working, run `npm run seed` to reset both.

**No account needed:** everything except saving between visits and reporting listings works as a guest.

### Create a new account

1. Start the site and open **http://localhost:8787/app.html#account**, or click **Sign in** at the top right of the app.
2. Choose the **Create account** tab.
3. Enter a first name (optional), an email and a password of at least 10 characters. A meter shows how strong it is.
4. Click **Create account**. You are signed in straight away, and any answers you gave as a guest are saved to the new account.

New accounts are renter accounts. To make one an admin, add its email under `admin` in `server/demo-account.json` and run `npm run seed`.

Accounts are stored on this computer only (SQLite at `data/nestmatch.db`). You are signed out after 30 minutes without activity. Five wrong passwords lock the account for a minute.

## 3. Pages and what they do

### Home page (`/`)
The landing page. Scroll through it; each section animates with the scroll.

| Section | What it shows |
|---|---|
| **Hero (NE▢ST)** | A hairline between NE and ST opens into a window onto a home. **Find my nest** starts the app. The round button pauses the video. |
| **Real cost** | As you scroll, a £1,550 Shoreditch studio's bill builds line by line (energy, water, broadband, council tax, Tube fares) to £1,891 a month all-in. |
| **Homes** | The section pins and a row of ranked homes slides sideways. Click any card to open the app with the sample renter. |
| **Map** | A schematic London map draws itself: the Thames, zones 1 and 2, then each area with a studio's all-in cost and minutes to Bank. Blue fits a £1,900 budget, grey goes over. |
| **How it works** | Three cards stack as you scroll, each with a small animation of that step. |
| **Scam checks** | A scanner sweeps a suspicious listing, its warnings appear one by one, and a "Check before you view" stamp lands. |
| **Fair by design** | A statement fills in word by word: what matching never uses, and that landlords can't pay to rank higher. |
| **FAQ** | Four common questions. |
| **Finale** | A small window of footage widens to fill the screen, with a last **Find my nest** button. |

### The app (`/app.html`)

**Welcome:** explains what is used and never used. Tick the consent box, then **Start** (your own answers) or **Use a sample renter** (instant demo).

**Five questions:**
1. **About you:** name (optional), renter type, where you are moving from (abroad, another UK city, or already in London), who's moving in, pet, move month.
2. **Money:** all-in monthly budget, take-home pay (optional), savings (optional). Not sure of your budget? The **Work out what you can afford** link opens the budget planner.
3. **Getting around:** where you travel (Bank, Canary Wharf, King's Cross or home), how, days a week, longest journey.
4. **What matters:** up to 3 area priorities in order, and furniture preference.
5. **Deal-breakers:** anything that rules a home out (over budget, unfurnished, EPC below C, no step-free access, and more).

The side panel shows why each question is asked and your profile so far. **Check your answers** lets you change anything, then **Show my matches**.

**Your matches:**
- **Tally:** how many homes were checked, ranked, flagged and hidden.
- **Tune your priorities:** sliders for affordability, commute, lifestyle and fit. The list re-ranks live.
- **List / Map:** switch to the map and tap an area to show only homes there. **Show all areas** clears it.
- **Each card:** photo, score out of 100, all-in monthly cost, highlights and a trust badge.
  - **Why this score:** opens the four factor scores and weights, the full monthly cost breakdown, the money needed up front, and every trust check. Signed-in users can **Report a problem** here.
  - **Shortlist:** saves up to 3 homes. A bar appears at the bottom with **Compare**.
  - **Plan a viewing:** opens the viewing plan.
  - **Ask NestBot:** asks the chat about that home.
- **Check before you view:** homes with serious scam warnings, kept out of the ranking.
- **Hidden homes:** what was ruled out and why.
- **Was this shortlist useful?:** tester feedback, saved for the portfolio. It also asks **How does NestMatch look and feel to you?** and sends the renter group (for example "Graduate, from abroad") so design can be checked with every target group.

**What can I afford? (`#budget`, "Budget" in the header):** a budget planner. Enter take-home pay (or your yearly salary, and it estimates take-home pay), what you spend each month (food, phone, debts, going out, anything else; **Fill the empty boxes with typical London amounts** helps) and a saving goal, then choose **Comfortable (40%)** or **Stretch (50%)**. It shows:
- the most you can spend on a home each month, all-in, and which limit set it (what is left after spending and saving, or the share of pay);
- the rent to look for once typical bills, council tax and travel are taken off;
- a **landlord income check** (most agents want yearly income of 30 times the monthly rent), with a guarantor note if this is the tighter limit;
- how many NestMatch homes fit and in which areas. **Use £X as my budget** carries it into your answers and re-ranks your matches.

**My move (`#move`):** for after you have found a home, so NestMatch stays useful.
- A moving checklist in four stages (before you sign, moving week, first month, and "New to the UK" or "New to London"). It changes with where you said you are moving from: for example, people from abroad get the Right to Rent share code, a UK bank account, a National Insurance number and GP registration.
- Choose your new home, move-in date and tenancy length to get **key dates**: deposit protection deadline (30 days), a common break clause date, when to decide whether to stay (2 months before the end) and the end date.
- A **bills check**: type what you actually pay and compare it with NestMatch's estimate line by line, with tips if energy, council tax or travel is higher than expected.

**Compare:** your shortlisted homes side by side, with the best value in each row highlighted.

**Viewing plan:** a checklist for that home (before the viewing, at the viewing, before paying anything), what you need up front, whether you'll likely need a guarantor, trust warnings and documents to bring (tailored for people moving from abroad). Ticks are saved.

**Account:** sign in or create an account; when signed in, show all your stored data, see your feedback, sign out or delete the account.

### Booking a viewing
Free, and you need to be signed in. NestMatch never takes payment to book a viewing.

1. In **Your matches**, tap **Plan a viewing** on the home you want.
2. In **Book a viewing**, choose **In person** or **Live video**.
3. Pick a day (the next two weeks, Monday to Saturday) and a free time. Taken times are crossed out.
4. Add a message for the landlord if you like, then tap **Request**.

| Status | What it means |
|---|---|
| Requested | Waiting for the landlord. The home shows a "Requested viewing" badge in your matches. |
| Confirmed | Booked. Any note from the landlord shows on the viewing plan and under **Account › Your viewings**. |
| Declined | The landlord could not do that time. Book another one. |
| Cancelled | You cancelled it (tap **Cancel viewing**, then confirm). The time is free for others again. |

You can have one active request per home. The admin confirms or declines requests on the admin page.

### NestBot (every page)
The **Ask NestBot** button (bottom right) opens a chat. It answers from the real listing data and, once you've answered the questions, your own matches. Things to try:
- "Show my best matches", "Cheapest homes under £1,300"
- "What is Brixton like?", "Compare Clapham vs Peckham"
- "Is the Shoreditch bargain a scam?", "Tell me about nm-109"
- "How much deposit will I pay?", "Do I need a guarantor?", "What documents do I need?"
- "How long is the commute to Canary Wharf?"

Suggested questions appear as buttons, and answers link to the right page. The conversation lasts until you close the tab; the circular-arrow button starts a new one.

### Admin (`/admin.html`)
For the NestMatch team only. Sign in with the **admin account** (email and password under `admin` in `server/demo-account.json`, created by `npm run seed`), then open **http://localhost:8787/admin.html** (also linked as "Admin" in the app footer). Other accounts see "Admins only"; the server checks the admin flag on every admin request.

- **Overview:** viewing requests waiting, homes added, accounts, searches completed, people signed in now, listing reports, feedback responses and paused listings.
- **Viewing requests:** confirm or decline each request with an optional note the renter sees; a confirmed booking can still be cancelled.
- **Properties:** add your own homes.
  1. Click **Add property**.
  2. Fill in the title, area, type, monthly rent, month available and a short description.
  3. Pick a photo from the library, or **Upload your own** (JPEG, PNG or WebP; it is resized in the browser).
  4. Tick features (bills, furnished, pets, step-free, own bathroom) and what is nearby; set EPC, council tax band, landlord and deposit. Under **Scam signals** you can tick warning signs to demo the trust checks.
  5. Watch the live preview: the match score, all-in monthly cost and trust checks the sample renter would see.
  6. Click **Add property**. It gets an id (nm-201, nm-202, ...) and renters see it straight away in their matches, on the map, in Compare, in bookings and in NestBot.
  - **Edit** changes a home you added; **Delete** asks you to confirm, removes it and declines any open viewing requests for it. The 32 built-in homes cannot be edited or deleted (use **Pause** instead).
  - On Render's free plan the database resets when the site restarts or redeploys, so added homes are removed then; add them again before a demo.
- **Listings and reports:** "Needs review" shows reported or paused listings; "All listings" shows every home. For each one you see the reasons renters gave and how many times.
  - **Pause** (optionally with a reason) hides the listing from every renter's matches and from NestBot straight away, with "Paused by the NestMatch team" shown in their hidden-homes list.
  - **Restore** makes it live again.
  - **Clear reports** (click twice to confirm) removes the reports once they are dealt with.
- **Tester feedback:** rating breakdown and every comment, newest first, with the design rating and renter group. **How each renter group sees the design** shows, per group, the share who found it clear, fine or confusing. **Copy as text** for Section E of the portfolio.
- **Accounts:** who has signed up, whether they finished a search, how many reports they sent, and who is an admin. Passwords are never shown.

To make another account an admin, set `is_admin = 1` for it in `data/nestmatch.db`, or add it under `admin` in `server/demo-account.json` and run `npm run seed`.

### Privacy (`/privacy.html`)
What is collected, what is never used, where it's kept, cookies and your rights. The contents list highlights the section you're reading.

## 4. A three-minute demo fair script

1. **Home page (40 s):** let the hero open, then scroll through **Real cost** and the **Map**: "listings show rent; renters pay this".
2. **Sign in with the demo account (20 s):** lands on Sam's matches.
3. **Open "Why this score" on the top home (40 s):** factor scores, cost breakdown, trust checks. Move the **Affordability** slider and watch the list re-rank.
4. **Scroll to "Check before you view" (30 s):** the Shoreditch bargain and why it was pulled.
5. **Ask NestBot (30 s):** "Is the Shoreditch bargain a scam?" or "Compare Brixton and Stratford".
6. **Plan a viewing (20 s):** the checklist and the legal deposit limits.

## 5. Good to know

- The hero and finale footage stream from MotionSites, so they need an internet connection; without one a plain stone colour shows instead.
- If the site is hosted without the server (for example on Netlify), matching and NestBot still work, but accounts and shared reports switch off.
- Property photos are AI-generated illustrations; four images are reused across listings of the same type.
