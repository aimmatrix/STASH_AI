# Organic growth sprint — agent workstreams (drafted 2 Nov 2026)

Owner: Ammad. Status: **2 Nov: A–D run by the owner's own sessions from `BRIEFS-A-D.md`; F, G, I, K delegated from the planning thread.**

## Why this exists

The 2 Nov behaviour report (`docs/audits/user-behaviour-2026-11-02/REPORT.md`) shows almost no new people arriving: 12 real sign-ups in October, none since 21 Oct, 3 real installers last week. D7 retention is about 7%, and there were no new payers in October.

Constraint set 2 Nov (owner + mentor): **all cash goes to bank linking. Growth is organic only**: owner content, friends posting, X/Twitter, Reddit, creators paid in free Pro, App Store search. No ad spend.

Goal for every stream: more installs from free channels, and fewer of those installs wasted (first use, attribution, conversion). The North Star is still £5K RevenueCat MRR by 31 Dec. Each stream names the lever it moves: installs, conversion or ARPU.

## Rules for every agent (read before starting)

1. Read `AGENTS.md`, `CLAUDE.md` and `~/.claude/stash-ai-workflow.md`. For UI, also read `docs/design/PRINCIPLES.md`.
2. The primary checkout `~/Downloads/Projects/STASH_AI-main` is dirty and far behind. **Read code from `origin/main`** (`git show origin/main:<path>`). It was at 97c0302a on 2 Nov; re-fetch first.
3. **Code streams work in their own git worktree** off a freshly fetched `origin/main`, one branch per stream (names below). Commit locally only. **No push, no PR, no OTA, no store build, no edge-function deploy, no migration** without the owner's explicit go.
4. **Write-only streams** (research, copy, scripts) put their output in this folder as `<stream-id>-<name>.md`, and touch nothing else in the repo.
5. **Do not contact anyone.** That means no posts, emails, DMs, Reddit/X accounts, creator outreach, or provider sign-ups. Draft only; the owner sends.
6. **No writes** to App Store Connect, Play Console, RevenueCat, Supabase prod or PostHog. Read-only queries are fine where a brief asks for them.
7. No dependency changes (`git diff package.json` must be empty). No touching other streams' files.
8. Never put real user data in deliverables. People are named by 8-character id prefix only, and only where needed.
9. Finish with a short handoff at the top of your deliverable covering:
   - what was done,
   - what was verified, and how,
   - what the owner must do,
   - open questions.

## Stream map

| ID | Stream | Lever | Type | Can start | Branch / output |
|---|---|---|---|---|---|
| A | Bank-linking provider due diligence | conversion/retention | research | now | `A-bank-linking.md` |
| B | App Store search (ASO) pack | installs | copy | now | `B-aso.md` |
| C | Short-video content engine (2 weeks) | installs | scripts + assets | now | `C-content.md` (+ `content/`) |
| D | Community kit: Reddit, X, friends, creators | installs | copy | now | `D-community.md` |
| E | Launch-moment kit for bank linking | installs | copy | now (dates TBC) | `E-launch.md` |
| F | First use: scan-first empty Home + Welcome fix | conversion | code | now | `feat/scan-first-home` |
| G | Attribution + purchase funnel events | measurement | code | now | `feat/attribution-funnel-events` |
| H | Share card with download link + review prompt timing | installs | code | now | `feat/share-card-growth` |
| I | Make the 14-day clock reach people | conversion | code | now | `feat/pilot-reach` |
| J | Native build 2.3.6 prep (Android push, embedded flags, new screenshots) | conversion/retention | code + config | after F–I, K merge; needs Firebase access | — |
| K | Force old versions to update (iOS floor + Android wall) | reach | code + prep | now | `feat/force-update-android` |

F, G and H all touch app code. Keep them in separate worktrees and stay inside the files you own; if you must touch a shared file (e.g. `app/(tabs)/index.tsx`), say so in the handoff so the merges can be ordered.

---

## A — Bank-linking provider due diligence (research, no contact)

**Goal:** before the mentor's money is committed, give the owner a one-page answer: which provider, which UK banks, what it costs, when it can go live, and what blocks it.

**Read first:**
- memory notes `project_bank_linking_2026-05-30.md`, `project_saltedge_bank_linking_2026-08-31.md`, `project_enablebanking_sandbox_2026-07-12.md` and `project_bank_syncing_dossier_2026-08-25.md` (in `~/.claude/projects/-Users-ammad-Downloads-Projects-STASH-AI-main/memory/`)
- `BANK_SYNCING_WALLETS_DOSSIER_2026-08-25.md`, if present
- `lib/featureFlags.ts` (`bankLinking`, off)
- the existing edge functions for TrueLayer, Enable Banking, Salt Edge and Stripe FC on origin/main

**Do:**
- Re-verify from primary sources (provider docs and pricing pages, the FCA register) as of today. The August notes say:
  - the UK agent route (TrueLayer, Salt Edge, Yapily, Tink) needs an entity at least 1 year old;
  - Enable Banking's default infrastructure covered only 6 UK banks, with no Monzo, Starling, Revolut, Lloyds, Santander or Nationwide.

  Confirm or correct both. STASH AI LTD was incorporated 29 Aug 2026. Before that the owner traded as a sole trader from about Feb 2026.
- Compare at least: Enable Banking, TrueLayer, Yapily, Salt Edge, Tink, Plaid UK, GoCardless and any newer UK aggregators. For each give:
  - UK bank coverage, especially student banks (Monzo, Starling, Revolut, Lloyds, Barclays, HSBC, Santander, Nationwide);
  - eligibility rules;
  - pricing model and minimums;
  - time to production;
  - what of our existing code is reusable.
- Inventory what is already built in the repo, and its state.
- Recommend one path and a fallback, with a realistic go-live date.
- List the exact questions the owner should ask each provider. Draft the emails, but don't send them.

**Done when:** the recommendation table, code inventory and question list are in `A-bank-linking.md`, with every claim cited and dated.

---

## B — ASO pack (copy, no ASC writes)

**Goal:** more installs from App Store and Play search.

**Read:**
- the current listing via `https://itunes.apple.com/lookup?id=6760971684&country=gb`, plus the public App Store page;
- `marketing-site/`;
- the plan promise: "scan a bank screenshot → see what you can spend until payday".

**Do:**
- Research UK student and budgeting search terms from public sources (competitor listings, App Store autocomplete-style suggestions).
- Write:
  - **App Store:** name variants (≤30 chars), subtitle (≤30), keyword field (≤100 chars, no repeats of name or subtitle words), promotional text (≤170) and description;
  - **Play:** short description (≤80) and full description.
- Storyboard the first 3–5 screenshots: headline per frame, which app screen it shows, and the demo data to use. Only show behaviour that exists. **No automatic bank-sync claims** until A says it's live.
- Plan two variants for ASC's free Product Page Optimisation test.
- Draft review-reply templates.
- Write step-by-step owner instructions for applying each item. Note that keyword and subtitle changes go out with the next version submission.

**Done when:** `B-aso.md` has the final copy with character counts, the screenshot storyboard, the test plan and owner steps.

---

## C — Short-video content engine, first two weeks (scripts + assets; owner posts)

**Goal:** 14 post-ready short videos' worth of material for TikTok, Reels and Shorts, one a day, cross-posted.

**Read:**
- `~/Downloads/Projects/PROMO-VIDEO-PLAYBOOK.md` (mandatory);
- `../stash-bot-promo` (the engine and look the owner approved);
- memory `feedback_promo_videos_use_opus_style.md`;
- the report's Solon question themes: savings goals, "can I afford X", what can I spend.

**Do:**
- Write 14 scripts across three formats:
  1. "I scanned my bank screenshot and it told me what I can spend until payday."
  2. "Asking my app if I can afford this."
  3. "Roast my spending" / student money reality.

  For each script give: a 2-second hook, beats, on-screen text, voiceover lines, caption, hashtags per platform, CTA, and which campaign link to use (from G/D).
- Write a shot list for screen recordings using **synthetic demo data only**. The simulator's logged-in demo account writes to the prod database, so don't create real-looking user data and never sign out on a shared sim.
- Optional, if time allows: render 2 pilot videos with the existing engine, as files in `docs/strategy/organic-growth-2026-11/content/`. Never upload them anywhere.
- Add a posting calendar (dates 4–17 Nov) and a simple tracker template: post, platform, views, link clicks, installs.

**Done when:** `C-content.md` has 14 scripts, the shot list and the calendar, with any renders in `content/`.

---

## D — Community kit: Reddit, X, friends, creators (drafts only)

**Goal:** free reach without getting banned or sounding like an ad.

**Read:**
- memory `project_tiktok_creator_ledger_2026-09-11.md` (49 creators; 22 still on topic as of September);
- creator-code notes `project_creator_code_hamzizi_7day_2026-10-07.md` (no-cost gift codes) and `project_creator_code_quiet_store_2026-10-07.md` (card-backed codes);
- `lib/referral.ts` on origin/main, to see how a friend's referral link works today.

**Do:**
- **Reddit:**
  - list 10–15 relevant subreddits (UK students, UK budgeting, app and side-project communities);
  - **quote each one's current self-promotion rule** from its sidebar or wiki, with the date checked;
  - mark each go, comment-only or no-go;
  - draft 3 launch posts for subreddits that allow them;
  - write 10 example helpful answers that don't link the app unless rules allow.
- **X:** a 2-week build-in-public plan of 3–5 posts a week, drafted: founder story, honest weekly numbers, before/after screens.
- **Friends:**
  - a one-page "how to help" kit: what to post, a story template, group-chat messages for course and society chats;
  - how to get their personal referral link;
  - the thank-you (free Pro).
- **Creators:**
  - follow-up messages to the on-topic creators from the ledger, offering free Pro for their audience via a gift code (no cash), plus optional revenue share if the owner approves;
  - the exact code-setup steps the owner must click.

**Done when:** `D-community.md` has every draft, the subreddit rules table and the owner checklist. Nothing is posted or sent.

---

## E — Launch-moment kit for bank linking (drafts; dates depend on A)

**Goal:** turn the bank-linking release into one concentrated week of free attention.

**Do:**
- A Product Hunt launch plan: tagline, description, maker comment, gallery storyboard, and launch-day checklist.
- The App Store **featuring nomination** text (ASC → Featuring Nominations), with the owner's submission steps.
- A press pitch for UK student newspapers and local or tech press. Build a target list from public sources, with the date checked.
- A Reddit and X launch-day post set, consistent with D.
- An in-app "what's new" copy draft. It must say exactly which banks work, per A.
- Keep all bank-linking claims conditional on A's findings. Use placeholders where facts aren't known yet.

**Done when:** `E-launch.md` is complete, with placeholders clearly marked.

---

## F — First use: scan-first empty Home + Welcome fix (code)

**Lever:** conversion. Data:
- 54% of starters never leave Welcome;
- 0 deliberate expense saves in the last 7 days;
- 18 of 61 logging attempts were abandoned, 13 of them at the form;
- everyone who stays logs in bulk (scan or import).

**Read:**
- `docs/strategy/2026-11-02-ux-growth-retention-plan.md` §2 (the Home state table);
- `lib/homeFocused.ts`, `app/(tabs)/index.tsx` and the onboarding flow components on origin/main;
- the friction slice of the report.

Before designing, find which onboarding flow and Home the **current 2.3.5 OTA** actually serves to a new user (v9 vNext / bot onboarding). Don't fix an old screen.

**Do:**
- **Empty Home** (no confirmed spending): one primary action, "Scan a bank screenshot", with "Add one manually" as the quieter option.
- **Expense form:** keep a draft through closing or interruption. Key loaders on `user?.id`, not the user object.
- **Welcome:** show the outcome on screen 1 and cut the step count, if the live flow still shows a high bounce. Additive for existing users (memory `feedback_protect_existing_layout.md`).
- Keep the Pro/expiry CTA near the top of Home.
- Strings go through the translation system, including RTL.
- Add targeted Jest tests, plus tsc and lint on the changed files. Get simulator screenshots on a **spare** simulator, never the shared demo one.

**Done when:** the work is committed on `feat/scan-first-home` in its own worktree, and the handoff includes screenshots of the empty, loading, error, offline and large-text states. Not pushed.

---

## G — Attribution + purchase funnel events (code)

**Lever:** measurement for every other stream. Without it we can't tell which post worked or why nobody pays.

**Read:**
- `lib/installAttributionCapture.ts`, `lib/analytics.ts`, `lib/analyticsCatalogue.ts`, `components/ProPaywallModal.tsx`, `app/upgrade.tsx`;
- the monetisation and acquisition slices of the report.

**Do:**
- **Paywall and purchase events:**
  - `paywall_plan_selected`;
  - `purchase_started`;
  - `purchase_cancelled`;
  - `purchase_failed` (with `error_code`);
  - `purchase_succeeded`;
  - `restore_*`.

  Include offering, arm, build and the OTA id. No payment details.
- **"Where did you hear about us?"** as one optional tap at the account step:
  - options TikTok, Instagram, YouTube, Reddit, X, Friend, Creator code, App Store search, Other, plus "Prefer not to say";
  - store it in the existing `acquisition_*` fields.
- Fire `sign_up` on the email path. It undercounts today: 7 vs 10 completions.
- **Campaign links:** produce the full set of App Store campaign links (`pt`/`ct` per platform/creator) and the matching Play `referrer` links, as a table in the handoff for C, D and E to use.
- Write a short PostHog funnel spec (install → account → first scan/expense → paywall → purchase) for the owner to build. Don't create anything in PostHog.
- Tests for the new events and the source question.

**Done when:** committed on `feat/attribution-funnel-events`, and the campaign-link table and funnel spec are in the handoff.

---

## H — Share card + review timing (code)

**Lever:** installs, through people sharing a result.

**Read:**
- the existing share code paths on origin/main (`app/(tabs)/index.tsx`, `app/(tabs)/spending.tsx`, `components/GoalProgressCard.tsx`; grep `share`);
- `lib/reviewPrompt.ts`, `lib/reviewMoments.ts`;
- the "Roast me" and Solon roast-style memory notes.

**Do:**
- One shareable image from a real result (e.g. safe-to-spend "until payday" or a roast line). It must hide amounts by default with an option to show them, and carry a "Made with Stash" mark plus the download link (campaign link from G).
- An entry point that appears only after a win, not on first open.
- Make the review prompt fire only after a genuine repeat win (e.g. a second scan or a third check-in). Respect Apple's limits.
- i18n, accessibility and tests as in F.

**Done when:** committed on `feat/share-card-growth`, with screenshots of the share image. Not pushed.

---

## I — Make the 14-day clock actually reach people (code; decision made: KEEP the no-card 14 days)

**Lever:** conversion. Today `access_pilot_members`, `access_grants` and `access_admissions` are all 0. `accessPilot` is set at build time (`STASH_ACCESS_PILOT`, `app.config.js`), and store build 2.3.5 (154) shipped with it off. So the notice exists only in the OTA, which applies on a *later* cold launch. All 4 eligible UK people opened the app once on the embedded bundle. See `docs/audits/user-behaviour-2026-11-02/slices/monetisation.md` §1b.

**Read:**
- that slice;
- `app.config.js` (the `updates` block and `accessPilot`);
- the access/pilot client code (grep `accessPilot`, `access_eligibility`, `access_pilot`);
- `lib/authRoute.ts`;
- `docs/deploy/ota-safety.md`.

**Do (design first, then build what is safe):**
1. **Next native build (2.3.6):** prepare the config so the flag is on inside the build. Also make the first launch after a store update apply a waiting OTA safely, or explain why not, weighing a reload against someone mid-entry. Prepare only; don't build.
2. **Today's 2.3.5 users (OTA-deliverable):**
   - make sure the start notice shows on the first OTA launch even when Home isn't the landing screen;
   - fix returning dormant accounts that get sent to `/onboarding` (case `627af587`): offer "pick up where you left off" or go to Home.
3. **Copy:** correct the "Free is ending" email wording ("your 14 days start right away" is false on first open), for future sends only. Draft a short "reopen Stash to start your 14 days" push or email for the 4 stuck people. **Drafts only, nothing sent.**
4. Existing users keep exactly the 14 days they were promised. Never start a clock silently.
5. Tests for the routing and notice logic.

**Done when:** committed on `feat/pilot-reach` in its own worktree. The handoff covers the native-build config diff (unbuilt), the OTA-side changes and the drafts.

## K — Force old versions to update (decision made: YES, force update)

**What exists:** iOS has a server-set blocking wall (`lib/appUpdate.ts`, `app_config.min_supported_ios_build`, migration `20260921120000_app_config_min_supported_build.sql`; first set to 129). The wall only exists in binaries **2.2.7 and later** (see `docs/ops/build-runtime-map.md`). People on 2.2.6 and older can only be reached by the dashboard banner, the `app_update` push and the `update_ios` email. **Android has no blocking wall**, only a soft prompt keyed on `app_config.latest_android_version`.

Live App Store build: 2.3.5, released 27 Oct 2026, minimum iOS 16.4 (iTunes lookup, 2 Nov).

**Do:**
1. **iOS readiness check (read-only):**
   - confirm 2.3.5's build number (154 per notes) and the current `min_supported_ios_build` value in prod;
   - check PostHog for active-90-day iOS users on older builds whose iOS is **below 16.4** (`$os_version`). They could never update, and the wall would lock them out permanently;
   - count how many people each floor value would wall.
2. **Prepare, don't run:**
   - the one-line SQL to raise the floor;
   - the exact rollback value;
   - a pre/post verification query.

   Write them as prose, not a runnable rollback block (memory `feedback_no_runnable_rollback_blocks.md`). **The owner gives the final go; you do not write to prod.**
3. **Android blocking mode (code):**
   - add a server-set floor (e.g. `app_config.min_supported_android_version_code`) mirroring iOS. It must **fail open** on missing or bad config, the same rules as `isBuildBlocked`;
   - add a Play Store link and tests;
   - list which Android runtimes would receive it by OTA, and which only through 2.3.6. Any migration is written as a file only, not applied.
4. **Comms for 2.2.6 and older** (no wall possible): draft the update push and email copy. Don't send.

**Done when:**
- committed on `feat/force-update-android` in its own worktree;
- the handoff has the iOS readiness numbers, the prepared SQL and rollback value, and the drafts.

## J — Native build 2.3.6 prep (after F, G, H, I and K merge)

This build carries:
- Android FCM (`google-services.json` and an FCM v1 key; needs the owner's Firebase project access);
- the pilot flag inside the build, plus I's first-launch fix;
- K's Android wall;
- B's screenshots and keywords;
- a check that Sentry crash reporting arrives from release builds.

It needs `docs/deploy/ota-safety.md` and the ship skill. The owner tests on TestFlight first.

---

## Owner decisions (made 2 Nov)

1. **Keep the no-card 14-day clock** for new and existing users, and make it reach people (stream I).
2. **Force old versions to update** (stream K). The owner gives the final go on the prod floor change.

## Store and RevenueCat numbers (owner, 2 Nov; last 28 days, 5 Oct – 1 Nov)

- Installs: **19 new** (13 iOS, 6 Android), plus 6 iOS redownloads.
- Sign-ups: **12** new accounts. That is about 63% of installs, so sign-up works and the problem is how few people install.
- Paying: **4 subscribers** (3 monthly, 1 yearly), **£26 MRR**, down from 5 subscribers and £32 in September.
- Account `5e6875d0` no longer has a subscription. On 27 Oct, RevenueCat moved it to `1c7cfbe2`, which renews in about 7 days.

  Per memory `project_device_test_fixes_2026-10-27.md`, `1c7cfbe2` is the **owner's own test account** (`matrixm.u123+stashtest1`). It "bought" monthly on the owner's test phone at 22:46 UTC on 27 Oct and was deleted on 28 Oct. A transfer means the Apple ID on that phone already owned the subscription. So this payer is very likely the owner, or whoever's Apple ID is on the test phone, not a customer. **Real customer MRR is probably about £19 from 3 subscribers.**

  Owner check: on the test phone, open Settings → Apple ID → Subscriptions. If the subscription is yours, cancel it before renewal and leave it out of MRR. If it belongs to someone else, they should sign in to Stash on that phone and tap Restore Purchases.

## Owner actions (the agents can't do these)

- Check the test-phone subscription before it renews (around 9 Nov).
- The 3 promo grants ending 13–14 Nov.
- The final go on raising the iOS update floor (from K).
- Send or post everything the drafts produce. Contact bank-linking providers using A's questions.

## Launch order

Wave 1 (now): A, B, C, D, F, G, I, K. Wave 2: E after A, H after G's campaign links. J after the code streams merge.

## Status, 2 Nov ~17:25 UTC (code streams)

Delegated agents hit API rate limits twice. F, G and I were finished, checked and committed by the planning
thread; K was committed by its resumed run and re-checked. All are committed locally on their branches, off
origin/main 97c0302a. None is pushed, and nothing has gone out in an OTA or build, or been written to prod.
All four branches merge pairwise without conflicts.

| Stream | Branch @ commit | Checks | Owner gates |
|---|---|---|---|
| F | `feat/scan-first-home` @ 43e3ce18 | tsc 0; eslint 0 errors; jest 116 suites / 13,342 tests | Widen the card to existing empty accounts later (one date in `lib/scanFirstHome.ts`) |
| G | `feat/attribution-funnel-events` @ 50d284de | tsc 0; eslint 0 errors; jest 202 suites / 15,015 tests | Apply migration `acquisition_self_reported` by name; create App Store campaign links; build the PostHog funnel (`docs/growth/attribution-links-2026-11.md`) |
| I | `feat/pilot-reach` @ 0ca47564 | tsc 0; eslint 0 errors (app code); jest 117 suites / 6,434 tests | Device test before OTA; send the reopen drafts only after the OTA is live (`I-pilot-reach.md` on the branch) |
| K | `feat/force-update-android` @ 64983542 | tsc 0; jest appUpdate + banner 61 tests | **iOS floor RAISED 129 → 154 in prod 2 Nov 17:31 UTC** (rollback 129); Android floor only after 2.3.6 |
