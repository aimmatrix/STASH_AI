# Stash organic growth — agent briefs A–D

Written 2 Nov 2026 for agents running in separate sessions. Each section is self-contained: give an agent this file plus its stream letter. Paste-ready prompts are at the bottom.

File: `/Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/organic-growth-2026-11/BRIEFS-A-D.md`

---

## 0. Context every agent needs

**The product:** Stash, an AI money app for UK students and young adults.
- iOS App Store id `6760971684`; Android package `com.ammadd04.stashai`.
- Live version 2.3.5 (App Store, released 27 Oct 2026; minimum iOS 16.4).
- Company: STASH AI LTD (incorporated 29 Aug 2026). Founder: Ammad, a UK student.

**What the app really does** (show only this):
- Scan a bank screenshot or statement, and Stash pulls the spending out.
- See a safe-to-spend figure until next payday, plus a weekly plan.
- Budgets and goals.
- Ask Solon, the AI assistant, "Can I afford this?" by text or voice.
- **There is no automatic bank sync.** Never claim it until stream A says it's live.

**Pricing** (verify in the App Store before quoting):
- Stash Pro monthly £6.99 (with a £3.99 first-month intro);
- yearly £44.99;
- student plans;
- a no-card 14-day free Pro clock for eligible UK users.

**Where we are** (2 Nov behaviour report, `/Users/ammad/Downloads/Projects/STASH_AI-main/docs/audits/user-behaviour-2026-11-02/REPORT.md`, plus the owner's store numbers):
- Last 28 days: **19 new installs, 12 sign-ups**. No real sign-ups since 21 Oct.
- About 3 real paying customers, about £19 real MRR.
- D7 retention about 7%. Only 25 of 268 accounts have ever logged a real expense.
- The people who stay log in bulk (screenshot scan or statement import).
- The early-October install bump came from creator codes. Nothing else has moved installs.

**Constraint (owner + mentor, 2 Nov):** all cash goes to **bank linking**. Growth is **organic only**: the founder's posts, friends posting, X/Twitter, Reddit, creators paid in free Pro, and App Store search. **No ad spend.**

**Goal:** £5K RevenueCat MRR by 31 Dec 2026, which needs about 20K installs. Organic-only reaches that only with a viral hit or an App Store feature. So the job is to maximise the number of good attempts.

## 1. Rules for every agent

1. **Write only your own deliverable file(s)** in `/Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/organic-growth-2026-11/`. Don't edit, checkout, reset, stash or stage anything else in that repo. Other sessions are changing code there.
2. **Read code from `origin/main`**, not the working tree, which is stale: run `git -C /Users/ammad/Downloads/Projects/STASH_AI-main fetch origin`, then `git -C ... show origin/main:<path>`.
3. **Draft only. Never contact anyone.** That means no posts, comments, DMs, emails, account creation or provider sign-ups. The owner sends everything.
4. **No writes** to App Store Connect, Play Console, RevenueCat, Supabase, PostHog or Vercel.
5. **Cite and date** every external fact (URL + "checked 2 Nov 2026"). Mark anything unverified as **UNVERIFIED**.
6. **Never include real user data.** Use synthetic examples only.
7. **Plain English, UK spelling.** Short sentences, no hype words, no invented statistics.
8. **Start your deliverable with a handoff box:**
   - Done
   - Verified (and how)
   - Owner must do (numbered, with time estimates)
   - Open questions

Useful memory (read-only, background only; re-verify anything dated): `/Users/ammad/.claude/projects/-Users-ammad-Downloads-Projects-STASH-AI-main/memory/`.

---

## A — Bank-linking due diligence

**Deliverable:** `A-bank-linking.md`

**Why:** the mentor wants the budget spent on bank linking. Before money is committed, the owner needs to know whether it can go live, for which banks, at what cost, and when.

**Known from August 2026 notes (may be stale — confirm or correct each):**
- The UK agent route under someone else's FCA licence (TrueLayer, Salt Edge, Yapily, Tink) reportedly needs a legal entity operating ≥1 year. Salt Edge told us this on 17 Jul 2026. Before incorporation the founder traded as a sole trader from about Feb 2026.
- Enable Banking's "default infrastructure" (riding Enable Banking's own Finnish authorisation) needed no licence of our own. But it covered only 6 UK banks: ABN AMRO, Barclays, Coutts, HSBC UK, NatWest and RBS. No Monzo, Starling, Revolut, Lloyds/Halifax, Santander or Nationwide.
- GoCardless Bank Account Data closed to new sign-ups (~July 2025).
- US: Stripe Financial Connections is self-serve and already scaffolded in the repo. Canada: Plaid.
- Notes to read: `project_bank_linking_2026-05-30.md`, `project_enablebanking_sandbox_2026-07-12.md`, `project_saltedge_bank_linking_2026-08-31.md`, `project_bank_syncing_dossier_2026-08-25.md`, `project_bank_linking_custody_research_2026-08-11.md`.

**Steps:**
1. **Existing code inventory** from origin/main:
   - `lib/featureFlags.ts` (`bankLinking`, currently false);
   - `supabase/functions/*` matching truelayer, enable, saltedge, stripe-bank, bank;
   - bank-related migrations;
   - `components/BankImportScreen.tsx`;
   - the `bank_connections` table (clients have SELECT-only access; the Enable Banking Disconnect is known broken).

   For each piece: what it does, its state, and whether it's reusable.
2. **Provider comparison**, from primary sources checked today. Cover Enable Banking (both products), TrueLayer, Yapily, Salt Edge, Tink, Plaid (UK), GoCardless, Moneyhub, Token.io, Finexer and any credible newer UK aggregator. Columns:
   - UK bank coverage, ticking Monzo / Starling / Revolut / Lloyds-Halifax / Barclays / HSBC / NatWest / Santander / Nationwide / Chase UK;
   - licence model and eligibility (entity age? KYC?);
   - pricing model, minimums and setup fees (or "sales only");
   - realistic time to production;
   - how much of our existing code it reuses.
3. **The entity-age rule:** find the actual FCA rule or guidance behind it, and whether incorporating a Ltd on 29 Aug 2026 resets the clock or the sole-trader history counts.
4. **Cost model:** at 100, 500 and 2,000 linked users a month, what would the top two options cost?
5. **Recommendation:** one primary path and one fallback, with a realistic go-live month and the student-bank coverage it gives. If no UK path is viable before 2027, say so plainly. Then say what the money is better spent on meanwhile (e.g. making screenshot/statement import excellent), with the trade-off.
6. **Owner pack:** draft emails to the top 3 providers, with the exact questions (coverage list, entity eligibility, price, contract length, time to live, sandbox access). Drafts only.

**Done when** the handoff box, code inventory, comparison table, entity-rule finding, cost model, recommendation and email drafts are all in the file.

---

## B — App Store search (ASO) pack

**Deliverable:** `B-aso.md`

**Why:** with no ads, store search is the largest free install source. 19 installs in 28 days means the listing is barely being found.

**Inputs:**
- the current listing: `https://itunes.apple.com/lookup?id=6760971684&country=gb` (name, subtitle where shown, description, screenshots, rating, category) and the public page `https://apps.apple.com/gb/app/id6760971684`;
- the Play listing `https://play.google.com/store/apps/details?id=com.ammadd04.stashai`;
- the real features (section 0);
- `marketing-site/` on origin/main for the current messaging.

**Steps:**
1. **Audit the current listings:** what each says, what's weak, and which search terms it likely ranks for.
2. **Keyword research** from public evidence:
   - the names, subtitles and descriptions of 10 competing UK budgeting apps (e.g. Emma, Snoop, Plum, Chip, Monzo, Moneyhub, YNAB, Cleo, Money Dashboard successors, student money apps);
   - App Store / Google search suggestions;
   - student-money vocabulary (student loan, maintenance loan, allowance, payday, overdraft, budget planner, spending tracker, money manager).

   Build a table of each term with its relevance, guessed competition (say it's a guess) and where it's used.
3. **App Store copy:**
   - 3 app-name options (≤30 chars) and 3 subtitles (≤30), with exact counts;
   - a keyword field (≤100 chars, comma-separated, no spaces after commas, none of the words already in the name or subtitle, no plurals duplicating singulars, no competitor trademarks);
   - promotional text (≤170) and a full description (first 3 lines carry the promise).
4. **Play copy:** title (≤30), short description (≤80) and full description, with keywords placed naturally.
5. **Screenshots:** a 5-frame storyboard per platform. For each frame: headline (≤6 words), sub-line, which real app screen, and what synthetic demo data to show. Frame 1 is "Scan your bank screenshot → see what you can spend until payday".
6. **Free A/B test:** two variants for App Store Connect Product Page Optimisation (what differs, the hypothesis, how long to run).
7. **Ratings:** 5 review-reply templates, plus advice on when the app should ask for a review (after a repeat win).
8. **Owner steps:** click-by-click for App Store Connect and Play Console. Note that the subtitle and keyword field only change with a new app version submission, while promotional text can change any time.
9. **No bank-sync claims**, no invented awards or user counts.

**Done when** all copy is final with character counts, plus the keyword table, storyboard, test plan and owner steps.

---

## C — Short-video content engine (first two weeks)

**Deliverable:** `C-content.md`, plus optional renders in `content/`

**Why:** organic video is a numbers game. The founder posts one video a day, 4–17 Nov, the same clip on TikTok, Instagram Reels and YouTube Shorts.

**Mandatory reading first:**
- `/Users/ammad/Downloads/Projects/PROMO-VIDEO-PLAYBOOK.md`;
- the approved engine and look in `/Users/ammad/Downloads/Projects/stash-bot-promo` (read only; copy to scratch if rendering);
- memory note `feedback_promo_videos_use_opus_style.md`. The owner rejected a pastel Stash-bot intro; use the launch film's engine and look.

**Steps:**
1. **14 scripts** across three formats, mixed through the fortnight:
   - **Scan:** "I screenshotted my bank app and it told me what I can actually spend until payday."
   - **Can I afford it:** asking Solon about a real-feeling purchase (concert ticket, takeaway, trainers), using its real answer style.
   - **Student money reality / roast:** a relatable money moment, then Stash's take.

   Per script:
   - a hook (first 2 seconds, on-screen text and spoken);
   - beats with timings (15–35 s total);
   - on-screen captions;
   - voiceover lines in the founder's natural voice;
   - the platform caption;
   - 3–5 hashtags per platform;
   - one CTA ("link in bio" / "search Stash AI on the App Store");
   - which campaign link to use (`tiktok`, `instagram`, `youtube`; stream G is producing the actual links).
2. **Founder-on-camera vs screen-only:** say which each script needs. Keep at least half doable as screen-recording plus voiceover, so they're quick to make.
3. **Shot list:** every app screen to record and the **synthetic** data it needs (names, amounts, a fake bank screenshot). Mark any screen that may not exist on the live app as UNVERIFIED. Note: never record on, or sign out of, a shared simulator; its demo account writes to the production database. Use a spare simulator or a fresh test account.
4. **Calendar:** dates 4–17 Nov, script per day, best posting time (cite the source or call it a guess), and what to reply in comments.
5. **Tracker template:** a table with date, platform, script, views at 24 h / 7 d, profile visits, link clicks, and installs (from App Store campaign data, which only shows with ≥5 installs).
6. **Learning rule:** after 7 posts, double down on the format with the best installs-per-view, not views.
7. **Optional:** render 2 pilot videos with the existing engine into `content/`. Never upload them.

**Done when** the 14 scripts, shot list, calendar, tracker and learning rule are in the file.

---

## D — Community kit: Reddit, X, friends, creators

**Deliverable:** `D-community.md`

**Why:** free reach without getting banned or sounding like an ad. Creators are the only channel that has ever moved installs.

**Inputs:**
- memory notes `project_tiktok_creator_ledger_2026-09-11.md` (49 UK student creators; 22 confirmed on-topic in Sep), `project_creator_code_hamzizi_7day_2026-10-07.md` (no-cost, no-card gift codes), `project_creator_code_quiet_store_2026-10-07.md` and `project_creator_codes_juju_nurry_2026-10-10.md` (card-backed App Store offer codes);
- the referral code on origin/main (`lib/referral.ts`; grep origin/main for where a user finds and shares their invite link). The current rule is reportedly that a friend gets a 7-day store trial and the referrer earns Pro days after the friend's first expense; confirm it.

**Steps:**
1. **Reddit:**
   - **Subreddit table:** 12–15 subs (e.g. r/UniUK, r/UKPersonalFinance, r/StudentFinanceUK, r/budget, r/povertyfinance, r/Frugal, r/SideProject, r/iOSapps, r/apps, r/AndroidApps, r/AppHookup, r/IMadeThis, r/startups_uk). For each:
     - members;
     - **the self-promotion rule quoted verbatim** from the sidebar or wiki, with the date checked (if you can't load it, say so; never guess);
     - a verdict: **go** / **comment-only** / **no-go**.
   - 3 launch posts for "go" subs, each written for that sub's culture. Founder voice, honest numbers, asks for feedback, gives free Pro codes where allowed.
   - 10 helpful answer templates for common student-money questions that are useful without the app and mention it only where rules allow.
   - Account-health guidance: account age and karma requirements, the 9:1 rule, no vote manipulation, no sock puppets.
2. **X/Twitter:**
   - 2 weeks of build-in-public posts, 3–5 a week, fully drafted: founder story, honest weekly numbers, before/after screens, lessons, asking for feedback.
   - Who to follow and engage with (UK fintech and student founders); describe them, don't name private people.
3. **Friends kit (one page the owner can forward):**
   - why it matters, in 2 lines;
   - how to get your personal invite link (exact taps, verified against code);
   - a story template;
   - 3 group-chat messages (course chat, society chat, family);
   - what not to do (no spam, no fake reviews);
   - the thank-you: free Pro.
4. **Creators:**
   - a follow-up DM/email for the on-topic creators from the September ledger (the owner fills in names): free Pro for them, a gift code for their audience (no card, costs nothing), optional revenue share only if the owner approves (mark as OWNER DECISION);
   - a one-paragraph brief for creators: the hook, what to show, what not to claim (no bank sync);
   - the **exact steps for the owner to create each code type** (in-app gift code vs App Store offer code), from the notes and code. Mark anything unverified.
5. **Weekly rhythm:** a realistic founder-time plan (e.g. 30 min a day) covering Reddit, X, friends and creators, and which numbers to check each Monday.

**Done when** the subreddit table (with quoted rules), all drafts, the friends kit, creator pack and weekly rhythm are in the file. Nothing is posted or sent.

---

## Paste-ready prompts

**Agent A**
> Read `/Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/organic-growth-2026-11/BRIEFS-A-D.md` sections 0, 1 and **A**, and do stream A exactly as written. Write only `A-bank-linking.md` in that folder. Draft only; contact no one.

**Agent B**
> Read `/Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/organic-growth-2026-11/BRIEFS-A-D.md` sections 0, 1 and **B**, and do stream B exactly as written. Write only `B-aso.md` in that folder. No App Store Connect or Play Console changes.

**Agent C**
> Read `/Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/organic-growth-2026-11/BRIEFS-A-D.md` sections 0, 1 and **C**, and do stream C exactly as written. Write only `C-content.md` (and optional renders in `content/`) in that folder. Upload nothing.

**Agent D**
> Read `/Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/organic-growth-2026-11/BRIEFS-A-D.md` sections 0, 1 and **D**, and do stream D exactly as written. Write only `D-community.md` in that folder. Draft only; post or send nothing.
