# Launch review: why nobody pays, why nobody logs, what to fix first (27 Sep 2026)

**Status 28 Sep:** sections 5.1–5.4, 7.6, 7.7 and 2.1 are built and on origin/main (10061eb9, on top of the retention plan's 1953ec76). What shipped, what was left out on purpose, and the owner-fired OTA steps are in `docs/deploy/logging-pass-2026-09-28.md`.

Read-only. Nothing in prod was changed. Sources: live Supabase (266 real accounts, `is_internal` excluded where the row says so), PostHog project 156279 (30-day figures include internal persons unless stated, so real numbers are lower), the served OTA manifest, the App Store lookup, and `origin/main` (68661133). The local checkout is 107 commits behind `origin/main` and carries another session's uncommitted expense-form redesign, so every code claim below was checked against `origin/main` or the served commit `2cd42fee`, not the working tree.

Builds on the three earlier audits in `docs/audits/` (22 Sep, 27 Sep x2). Their conclusions still hold; this file adds fresh numbers, the code state today, the logging redesign, time estimates and the launch checklist.

---

## 1. Where we are today

| Fact | Number | Source |
|---|---|---|
| Real accounts | 266 | profiles, is_internal=false |
| Accounts that are Pro right now | 266 of 266 (the all-Pro promo) | profiles.is_pro |
| Accounts with a real payer marker | 8 | recurring_payments source='stash_pro' |
| Accounts that lose Pro on 1 Oct | 258 | 266 minus 8 |
| RevenueCat truth (last checked 5 Sep) | 5 subs, GBP 32 MRR | memory; re-check in RC after 1 Oct |
| Paywall views, people per month | Apr 29, May 111, Jun 80, Jul 26, Aug 2, Sep 2 | PostHog paywall_viewed |
| Subscriptions started, people per month | Apr 14, May 8, Jun 6, Jul to Sep 0 | PostHog subscription_started |
| Real people who typed a purchase, last 3 weeks | 0, 0, 0 | transactions, typed-purchase definition |
| Real people who fixed their balance, last 3 weeks | 2, 3, 4 | transactions, Manual Balance Adjustment |
| Real people who scanned or imported, last 3 weeks | 3, 3, 4 (about 35 rows a week, 1 or 2 heavy users) | transactions.source |
| Sign-ups, last 6 weeks | 1, 7, 24, 3, 7, 4 | profiles.created_at |
| Of those 46, logged spending on 2+ days in week 1 | 1 | transactions joined to sign-up date |
| Onboarding started vs completed, 30 days | 102 people started, 37 completed | PostHog |
| Installs vs sign-ups, 30 days | 94 installs, 35 sign-ups | PostHog |
| Active people by build since 20 Sep | 2.2.6: 48, unknown: 18, 2.3.0: 9 | PostHog $app_version |
| App Store | 2.3.0 live 25 Sep, rating 5.0 from 6 | iTunes lookup, gb |
| Served OTA on runtime 2.3.0 | group 74f40be9, 26 Sep 01:10 UTC, from main 2cd42fee | u.expo.dev manifest |
| Push tokens | 55 of 262 people | earlier audit; unchanged |
| Creator code JSMCC | active, starts 1 Oct, 0 redemptions ever; no Apple offer code attached | creator_promo_codes |

The one-line read: the base is 34 active people and 2 habitual ones. Nobody has typed a purchase in September. Nobody could pay in August or September. The September fixes (quiet first session, default-on reminder, free scan, balance check-in) have reached 9 people at most, and the balance check-in has reached none because it is not in the served OTA.

---

## 2. Why users don't spend money

1. **Since August, paying has been impossible and pointless.** The all-Pro promo set every one of the 266 real accounts to Pro. Paywall views fell from 111 people in May to 2 in August and 2 in September. Subscriptions started went 14, 8, 6, then zero for three months. Revenue did not fall because the paywall broke. It fell because we removed the thing that asks for money.
2. **When the paywall was live it converted acceptably.** April to June: 28 people started a subscription out of about 220 who saw the paywall in PostHog (the cleaned 22 Sep number is 16 of 182 real viewers, about 9%). For a consumer money app that is not the bottleneck. Volume is: 220 viewers in three months.
3. **Nobody pays for an app they do not open.** 7% of sign-ups become habitual. 2 people were active on 10+ of the last 30 days. Paying follows habit, and there is no habit yet. That is the whole answer, and it is the same answer as section 3.
4. **Pro sells the features people use least.** The retention loop (logging, safe to spend, goals) is free, which is right. Pro sells Atlas beyond the quota, Solon voice and statement import. In the last 30 days Atlas messages came from 18 people, Solon calls from 11, statement import from 8 (all incl. internal). On 1 Oct, 258 people lose access to features most of them never touched. There is nothing there to convert.
5. **The paywall was an obstacle, not a value moment.** 72% of people who finished onboarding saw a paywall (22 Sep audit), and 195 of 201 views carry no `source`, so we cannot say which gate they hit. It was hit while exploring, not while getting value.

### 2.1 What 258 people lose on 1 Oct (origin/main, verified)
- `promo-end-reconcile` checks RevenueCat per user and restores the pre-promo snapshot: `is_pro=false`, tier `free`. A 14-day "expired" banner follows (`lib/promo.ts`).
- Free tier after that: Atlas 5 messages a day; one Solon call in the first 7 days; screenshot scanner limited to the lifetime free-scan cap (`consume_free_scan` in gemini-proxy, live in the served build too); 3 lifetime onboarding statement scans; no net worth, simulator, debt planner, tax chat, runway history, personality, score breakdown, sub-goals, weekly-plan card, bank linking. Server enforces all of it with 402s (`PRO_ACTIONS` plus `requireProUser`), so the client gates are UX only.
- Logging, the check-in, safe to spend and goals stay free. Correct: that is the retention loop.
- Conversion bugs found (small, fix later): the "How STASH compares" screen opens the paywall without checking Pro (`app/compare.tsx:68`), and the paywall modal has no guard of its own, so every caller must remember to check. Restore Purchases fires no analytics event anywhere, so lapsed-user reinstalls are invisible. The all-Pro end date lives in four places (client `lib/promo.ts`, the grant migration, cron guards, `promo-end-reconcile`) with no test keeping them aligned.

What follows: expect no meaningful revenue in October. The JSMCC cohort is on a free month anyway. The first real monetisation read is November: how many of the 8 payer-marker accounts renew (watch RevenueCat 1 to 7 Oct), and the student price test after the creator month ends. Do not touch the paywall before then; touch the habit.

---

## 3. Why users don't log spending

The numbers: 12 of 266 have ever typed a purchase. Zero real people typed one in any of the last three weeks. 27 people have fixed their balance instead. 1 of the last 46 sign-ups logged on 2+ days in week 1.

The reasons, each with the code or data behind it (served build = OTA 74f40be9, main 2cd42fee):

1. **Most people never reach Home.** 102 people started onboarding in 30 days, 37 finished. That is the largest leak before logging even matters. `onboarding_step_viewed` fires only on back-moves, so the drop-off step is unreadable today.
2. **The build most people run never asks for spending.** 48 of 75 active persons are on 2.2.6. In 30 days that build showed the first-wins card to 59 people, Pro welcome to 55, the "aha" CTA to 52, the roast prompt to 47, the walkthrough to 45, the hero to 44. `transaction_logged` fired for 2 people since 25 Sep. 2.3.0 gates all of that behind a quiet first 72 hours and asks "what did you spend today", and has reached 9 people.
3. **Home's main button opens the slower of two forms.** Both Home "Add expense" buttons open `TransactionBottomSheet` (863 lines on origin/main). It needs an amount and a merchant name, takes 3 taps plus typing a name, and awaits the insert and a balance RPC before closing. The fast form `QuickExpenseModal` (recent-merchant chips, saves offline, Return saves, closes at once) opens only from shake, Siri, the widget and push taps. Nobody has found it: `quick_expense_recent_chip_tapped` fired for 1 person since 25 Sep.
4. **The name is required.** A student logging GBP 3.20 has to think of what to call it. Category already defaults to Food. Amount alone should be enough to save.
5. **Logging is punished.** "Over your tracked balance. Log it anyway?" still alerts on origin/main (`components/TransactionBottomSheet.tsx`). After every log, `lib/afterExpenseLogged.ts` runs the Solon impulse check with no first-days or free gating, and a "Heads up" push can follow. The "Enable shake to add?" overlay still sits on the log sheet 30% of the time from day 3 (`app/(tabs)/index.tsx`).
6. **The daily trigger reaches almost nobody, and lands in the wrong place.** Push tokens: 55 of 262. `notification_state` is set for 0 of the last three weeks' sign-ups. In the served build a reminder tap opens the scanner for anyone who is Pro or has a free scan (`lib/logEntryTarget.ts` exists in 2cd42fee), and that scanner has no "type it instead" (added later on origin/main, not served). The 1 Oct creator cohort is Pro for a month, so every one of them lands on a screenshot-only screen at 20:30.
7. **The number people care about is the balance, and that path is not shipped.** 27 balance-fixers vs 12 typers. The balance check-in (merged 25bd4e68, "What's in your account now?") is built and gate-green, and is not in the served OTA. `BalanceCheckInModal.tsx` is absent from 2cd42fee.
8. **There is no way to catch up.** No date field on either form, so yesterday's spending cannot be entered by hand.
9. **Every cold start costs 3.8 seconds.** `SPLASH_TOTAL_MS = 3800` on origin/main, including reminder taps.
10. **Nothing rewards the log.** A log can only make "GBP X a day" go down. Nothing on the plan card says "logged today".
11. **We cannot see the funnel.** There is no "log sheet opened" event, so "never tried" and "opened and gave up" look the same. `transactions.source` allows only manual, statement_import, statement_scan, so typed, check-in and goal rows are indistinguishable in the database without merchant-string rules.

---

## 4. What people use and don't use (last 30 days, distinct persons, incl. internal)

| Screen | People | Read |
|---|---|---|
| Home | 147 | everyone |
| Onboarding | 113 | everyone new |
| Profile, Friends | 51, 51 | tabs, visited because they are tabs |
| Chat, Goals | 47, 47 | tabs |
| Atlas thread | 30 (18 sent a message) | the one feature with pull besides logging |
| Connected accounts | 19 | dead end: no real Open Banking connection has ever synced |
| Audit, Spending, Calendar, Solon call, Income | 13, 12, 11, 11, 11 | long tail |
| Scanner, Simulator, Personal details, Manual bank | 9 each | long tail |
| Obligations, Runway, Solon transcripts, Challenges, Get money, Achievements | 6 to 7 | near zero |
| Split bill, Shopping lists, Money personality, Widget reveal, Logging reminder settings, Payment methods | 4 to 5 | near zero |
| Family, Summer, Giveaway, Complaints, Credit health, Net worth, Debts, Auto-save, Tax | 0 to 3 | zero |

53 of 119 routes have never been opened by a real person (22 Sep). Roughly a third of Jul to Sep feature commits went to features with 0 to 5 users. The 22 Sep verdicts stand: double down on logging, safe to spend, Atlas "can I afford", one simple goal, the nightly reminder. Freeze budgets, calendar, audit, Solon, split bill. Hide bank linking, the Friends tab, the day-one prompt stack, roast, review and PMF asks. Remove giveaway, summer, challenges, family (settle live money first), complaints, credit health, net worth, debts, auto-save, personality, get-money, tax, shopping lists, separate pots, dev routes.

Nothing new should be built until the week-1 logging number moves. The base is too small for a new surface to register.

---

## 5. Logging: make it the best thing in the app

Held to `docs/design/PRINCIPLES.md`: one form, one primary action, amount first, delete before add. The habit is the balance check-in (decided 27 Sep). Itemising is the optional second step. Both must be two taps.

### 5.1 Delete (half a day, JS only)
- The "Over your tracked balance. Log it anyway?" alert.
- The "Heads up" impulse push after a log, for free users and for anyone under 14 active days. Keep the in-app flag.
- The "Enable shake to add?" overlay on the log sheet.
- The 3.8 s splash for signed-in warm starts: 400 ms or none.

### 5.2 One form, two taps (2 days, JS only)
- Both Home "Add expense" buttons open `QuickExpenseModal`. Retire the expense path inside `TransactionBottomSheet` (863 lines out, the shared `ExpenseEntry` stays). Net-negative diff.
- **Amount is the only required field.** Keyboard open on arrival. Return saves. Name and category are optional chips under the amount: the 6 most recent merchants, then "add a name". Untitled saves as "Spend" with the auto-suggested or last category.
- **Optimistic save.** Close on tap, write through the existing offline queue, and show a one-line toast with undo: "GBP 3.20 logged. GBP 14 a day left." The dashboard ring already moves on log (8227015d).
- Today / Yesterday chip for catching up. No calendar picker.
- "Screenshot it" as a tile inside the form for anyone who has scan access; "Type it instead" on the scanner (already on origin/main, ship it).

### 5.3 One trigger, one place (1 day, JS only)
- Every reminder tap, lifecycle "log" link, plan card button and widget opens the check-in. Already true on origin/main (25bd4e68); needs the OTA.
- One reminder a day, skipped on days already checked in or logged, cancelled on save. Today `lib/loggingReminder.ts` repeats regardless, and a second mechanism (`scheduleDailyCheckInReminder`) does skip. Merge them into one.
- After a log or check-in the plan card says "Checked in today. 3 days this week." That is the reward.

### 5.4 Measure (half a day, plus one migration you fire)
- `log_sheet_opened` with `entry` = home, plan_card, reminder, widget, siri, shake.
- `paywall_viewed` gets a `source`.
- `transactions.source` gains `quick_add` and `check_in` (CHECK constraint migration in the same commit as the client change). The week-1 metric = check-in or typed purchase on 2+ days.
- `onboarding_step_viewed` fires on forward moves too, so the 102 to 37 leak can be read by step.

### 5.5 Later, native only (after the 13 Oct read)
- Widget and Siri are built and wait for a native build with a build number above 135.
- Apple Pay auto-log: an App Intent that takes amount and merchant and logs without opening the app, driven by an iOS Shortcuts "Transaction" automation. Zero-effort logging for students who pay with Apple Pay. 3 to 4 days.

---

## 6. How long

Estimates assume one focused day = you plus Claude for a working day, at this month's measured pace (the balance check-in was a 572-line modal plus lib, tests and review in one day; the first-session change was one day).

| Pass | Days | Ships by | Reaches |
|---|---|---|---|
| 5.1 delete list + splash | 0.5 | OTA to 2.3.0 | second launch of every 2.3.0 user |
| 5.2 one form, amount-only, optimistic | 2 | OTA to 2.3.0 | same |
| 5.3 reminder merge + reward line | 1 | OTA to 2.3.0 | same |
| 5.4 measurement + source migration | 0.5 | OTA + you fire the migration | needed before 13 Oct |
| **Logging pass total** | **4 working days** | **OTA-ready 2 Oct if started 28 Sep** | creators' users from their second open |
| Native 2.3.1 carrying all of it + widget + Siri | +2 to 3 days build and review | about 7 to 9 Oct | first launches too |
| Apple Pay auto-log | 3 to 4 days | native, after 13 Oct | |

Two facts shape the calendar. Fresh installs run the embedded 2.3.0 bundle on first launch, so nothing in an OTA reaches a creator's new user on day one; it reaches them on their second open. And 48 of 75 active people are on 2.2.6, which cannot receive any of this; they need the App Store update, helped by one push on 4 Oct.

---

## 7. The app in general: what keeps people

The 27 Sep retention plan stands and does not need adding to. In priority order:

1. **Ship what is built.** The balance check-in and the first-session change are on origin/main and in no served build. One OTA to 2.3.0, tested cold on TestFlight first (`npm run ota:prepare`, `npm run ota:publish`; you fire).
2. **Apply the lifecycle migration** (runbook section 3.3), so the day-1 push and day-3 email for "nothing logged" exist. Today they do not.
3. **Fix the onboarding leak** once it can be read by step. 36% completion means two thirds of the creator cohort will never see Home.
4. **One update push on 4 Oct** to the 55 token holders if 2.2.6 is still over half of actives.
5. **Email: one marketing send per person per 30 days.** September had 5 to 6 per person for a same-day blip each. The `winback-monthly` cron still fires **1 Oct 10:00 UTC**, four days after `pro_ending` went to 192 people. Either hold it to 7 Oct or accept two mass emails in four days.
6. **Hide the long tail** from the main surfaces (section 4). Friends tab out, Spending in. No new features until 13 Oct.
7. **Atlas stays focused on "can I afford X"**, the one question people actually ask it.

---

## 8. Launch readiness for 1 Oct

**Green (verified today)**
- App Store 2.3.0 live since 25 Sep, rating 5.0 from 6.
- Served OTA on runtime 2.3.0 is group 74f40be9 (26 Sep) and its manifest carries the PostHog key.
- Migrations live: free_scan_allowance, profiles_notification_state, profiles_is_internal (18 accounts flagged), currency stamp trigger, spending forecasts.
- gemini-proxy v165 deployed and the anonymous onboarding-scan probe passed (24 Sep).
- JSMCC is active from 1 Oct with the gift path verified on prod (19 Sep). `promo-end-reconcile-aug2026` is scheduled for 1 Oct 00:05 to 03:55 UTC. `pro_ending` email went to 192 people on 27 Sep.

**Owed before the first creator post**
- The check-in OTA (25bd4e68 plus cd97759f are not served). Until then a reminder tap sends every Pro (JSMCC) user to a screenshot-only scanner.
- Lifecycle migration (runbook 3.3) so the "nothing logged" push and email can send.
- A real creator-code redemption on prod. Zero have ever happened, so the redeem path is untested. JSMCC has no Apple offer code attached; confirm the in-app grant (`creator_pro_until`) is the intended path.
- Cold launch of build 140 on a real device, and one Sentry event from it. Owed since 24 Sep.
- Decide the `winback-monthly` cron (1 Oct vs 7 Oct).
- Source on every creator link so sign-ups split by creator.

**Known and accepted**
- Two thirds of the active base is on 2.2.6 and will see none of this until they update.
- Anonymous onboarding users are never deleted (5 live).
- The local checkout is 107 commits behind and holds uncommitted expense-form work from another session. Build in a fresh worktree off origin/main.

---

## Method
Supabase via MCP `execute_sql`, read-only, real users = `profiles.is_internal` false. Typed purchase = `type='expense'` excluding Manual Balance Adjustment, Balance check-in, Goal, Manual Stash, Savings, Initial Setup, auto-billed rows, and `source` in statement_import, statement_scan, scan, import. PostHog HogQL grouped aggregates (no per-person scans), 30-day windows, `eu.posthog.com` project 156279. Code from `git show origin/main:<path>` and `git show 2cd42fee:<path>` (the served OTA commit). OTA manifest from `u.expo.dev` with runtime 2.3.0 headers. Store version from the iTunes lookup with `country=gb`.
