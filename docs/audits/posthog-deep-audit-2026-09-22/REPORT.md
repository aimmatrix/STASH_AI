# STASH AI: what users do, what they don't, and the plan (22 Sep 2026)

Sources: every PostHog event since tracking began (15 Apr–22 Sep, 159,775 events), joined to Supabase prod by user ID (auth.users, profiles, transactions, chat_history, goals, push_tokens, lifecycle_messages, surveys, 30+ feature tables), plus git history (1,136 commits since April). I only ran read queries and changed nothing in production. This builds on yesterday's 28-day audit (`docs/audits/user-behavior-2026-09-21/`) and corrects one of its conclusions (§4).

Supporting files in this folder: `events-inventory.tsv` (all 224 events: reach, repeat use, first and last seen) and `routes-usage.tsv` (all 119 screens: reach, repeat use). Neither contains emails.

---

## The short version

1. **There are about 9 habitual users.** Only 9 people were active on 3 or more of the last 14 days. Over five months, 15 of 202 sign-ups (7%) became habitual, meaning 3 or more active days in weeks 2–5, and 11% were still around in month two. 37% of real sign-ups used the app on one day only.
2. **One behaviour separates stayers from leavers: putting spending in.** 80% of sign-ups never logged a single expense. People who logged even one in week 1 formed a habit at **19% vs 5%**. People who logged on 2 or more separate days stayed into month two at **56% vs 11%**. Messaging Atlas in week 1 (18% vs 6%) and having notifications on in week 1 (23% vs 4%) show the same pattern. Everything else in the app has no measurable pull.
3. **The app never asks for spending.** Every version of onboarding since June asks set-up questions (income, pay dates and bills; older versions also asked age, living situation and a nickname) and saves a starting-balance entry, but none asks what you spent. 224 of 267 real accounts have never had a single expense logged. On day 1, users get up to 8 overlays. The only one that leads to data is ignored: the "aha" CTA was tapped **2 times in 127 showings**. Every Roast that was opened (16 of 16) said "too thin", because there is no data to roast.
4. **There is no daily trigger.** The daily logging reminder is opt-in and buried in settings; 2 real users ever opened that screen. Only 58 of 267 real users (22%) can receive a push at all.
5. **So far, the people who stay are Nigerian; the target is UK students.** Nigeria is 53% of real sign-ups and produced 10 of the 15 habitual users. They came from your own Snapchat and Instagram, used as a test audience. The target market is UK university students, reached through UK creators and campus sharing. UK evidence so far is thin and poor: 1 of 46 UK users formed a habit, and 1 of 100 UK accounts logged spending on 2+ days in week one. The creator and campus wave is the real test, so it has to land in a fixed first week (`PLAN.md`).
6. **Most of what we build goes unused.** 53 of 119 screens have never been opened by a real user and 24 more by only 1–2. That is ~26,600 lines of screen code. 71 of 224 tracked events have never fired for a real person, and 38 of 123 database tables are empty (per Postgres stats). From July to September, ~185 of ~565 feature commits (a third) went to family, giveaway/summer/promo, Solon voice, split bill and bank linking. Together those have 0–5 real users. Bank linking has synced **zero** transactions, ever.
7. **The analytics can't see the business.** 52% of PostHog events are ours (owner accounts, App Review, the owner's own devices). The email-based internal filter stopped working on 6 Jul, when email was removed from `identify` for privacy. PostHog can't see the core action either: `transaction_logged` has fired for 7 real people, while the database shows 43 real people logging expenses. Push taps aren't tracked, and 65% of AI calls come from us.

**The plan in one line:** turn the product into *log → know what's left → ask before you buy*. Make the first session end with real spending in the account and a nightly reminder switched on. Then remove everything that competes with that. The metric to watch is **% of new sign-ups who log spending on 2+ days in their first week** (baseline 2%: 5 of 259 sign-ups since April; target 20% by 3 Nov). §8 has the plan, §9 the cut list, and §10 the one decision only you can make.

---

## 0. How the numbers were cleaned (read this before quoting anything)

- **Removed:** owner and test accounts (email and Supabase-ID based), the App Store review and demo account, US-geolocated anonymous installs (Cupertino, Los Angeles and Shanghai time zones = App Review and test farms), and anonymous installs from Harrow/Stanmore (your own devices). Together that is **52% of all events** and 2,400 of 3,900 sessions.
- **Left:** 357 real people. 235 of them signed up and were matched to Supabase users through the PostHog distinct_id, because email is no longer on PostHog persons after 6 Jul. The other 122 have no matching account: they never finished signing up, or they deleted the account. Supabase has 267 real accounts; 238 of the 261 created since 15 Apr match PostHog.
- **Habit** means active on at least 3 separate days between day 8 and day 35 after sign-up. **Month-2** means active on at least 2 days between day 31 and day 60. Both are only computed for people who signed up at least 36 days ago (n=202).
- **Small numbers.** 15 habitual users is a small sample. Every "X% vs Y%" below is a correlation among motivated people, not proof of cause. The direction repeats across every cut, though, and it matches what users typed into Atlas (§5).
- **Not checked:** RevenueCat (no key in `.env`), Sentry (fixed on 18 Sep, no history), AppsFlyer attribution, and email opens/clicks. The research agent also found about 10 more accounts that look internal (company/test domains, founder aliases), so the real counts may be slightly high.

---

## 1. Where the app stands

| | |
|---|---|
| Real accounts, all time | 267 (Supabase), 357 real people seen in PostHog |
| Lifetime active days per signed-up user | 1 day: 37% · 2: 21% · 3–4: 23% · 5–9: 14% · 10+: 5% |
| Habitual (3+ days in weeks 2–5) | 15 of 202 = **7%** |
| Still active in month 2 | 22 of 202 = **11%** |
| Active on 3+ of the last 14 days | **9 people** |
| Average DAU, last 7 days | 10.9, lifted by the 17–22 Sep emails (update, win-back, crash apology); 55 of 77 people active in the last 14 days came on one day only |
| DAU history (7-day average) | 22 (10 May, launch) → 21 (20 Jun, Nigeria burst) → **1.7** (23 Aug) → 5–11 (September, a burst plus emails) |
| Median real session | 79 seconds, 3 screens |

Each DAU peak came from a sign-up burst (29 Apr–7 May launch, 14–17 Jun and 3 Sep, mostly Nigerian group shares) or an email blast. None of them lasted. The base doesn't compound because almost nobody forms a habit.

---

## 2. What users actually do

**Ground truth from the database (real users, all time):**

| What they created | Rows | Users | Users, last 30 days |
|---|---|---|---|
| Expenses logged (not the onboarding income entry) | 307 | **43** | — (two users wrote 50% of all expenses) |
| Income entry made by onboarding | 199 | 195 | — |
| Income-category entries after day 1 (likely automatic paydays) | 127 | 52 | — |
| Atlas messages (after deduplication) | 126 | **46** | 13 |
| Savings goals | 37 | 31 | 6 |
| Bank accounts added by hand (no real user has ever connected one through Open Banking) | 12 | 11 | 5 (**0 transactions ever synced**) |
| Pots | 12 | 9 | 3 |
| Runways | 5 | 5 | 5 |
| Split bills created | 3 | 2 | 1 |
| Friend requests to another real user | 20 | — | — (another 42 went to your own test account, suggested at sign-up) |
| Family links / invites | 1 / 1 | 1 | 0 |
| Complaints, auto-save rules, obligations, transaction rules, check-ins, shopping lists, payment handles, AI feedback | 0 | **0** | 0 |

**What the 19 users with 8+ active days do on their active days:** home 99%, goals tab 46%, Atlas 43%, profile 40%, spending/budgets 36%, friends tab 27%. Calendar, audit, coach, bank linking, split bill, Solon, tax, scanner and Roast each appear on ≤12% of their days. The two heaviest real users are manual loggers: 91 expenses over 20 days, and 61 over 29 days.

**Tab visits overstate use.** Goals, Atlas and Friends are tabs, so people tap into them. Of the 108 people who opened the Friends tab, almost none did anything there. Of the 151 who opened the Atlas tab, 46 ever sent a message.

---

## 3. What predicts staying

Signed up 15 Apr–17 Aug, n=202, baseline habit 7%, month-2 11%:

| Week-1 behaviour | n | Habit | Month-2 |
|---|---|---|---|
| Logged 0 expenses | 171 | 5% | 9% |
| **Logged 1+ expense** | 31 | **19%** | 19% |
| Logged 3+ expenses | 11 | 27% | 27% |
| **Logged expenses on 2+ separate days (any time)** | 18 | **33%** | **56%** |
| Sent an Atlas message | 28 | 18% | 29% |
| Had notifications on | 35 | **23%** | 20% |
| Didn't finish onboarding | 29 | — | 14% any return after day 30 |
| Neither an expense nor an Atlas message in week 1 | 153 | 5% | 8% |

Opening other features in week 1 shows little or no lift: goals 1.7×, budgets 1.4×, friends 1.9× (tab-hopping), and bank linking 0 of 8. The retention engine is **data in + a reason to come back tomorrow**.

---

## 4. Who stays (a correction to yesterday's audit, plus the market context)

**Context from you (22 Sep):** the Nigerian users came from your own Snapchat and Instagram audience, used as a test audience to gather data. The target market is UK university students, reached through UK creators and campus sharing. The numbers below describe the test audience; they don't make it the target.

| Country (PostHog) | Real sign-ups | Came back on a later day | Habit | Active in last 30 days |
|---|---|---|---|---|
| **Nigeria** | 123 (53%) | 60% | **10 of 103 = 10%** | 35 |
| UK | 53 | 70% | **1 of 46 = 2%** | 16 |
| US | 15 | 53% | 1 of 14 | 5 |
| Egypt | 14 | 64% | 0 of 11 | 6 |
| Other | 33 | — | 3 of 26 | 16 |

- **Nigerian users:** 66 of 106 NGN profiles are aged 18–22 and 13 are under 18. 58 live with family and 23 in student housing. "Saving money" is the goal for 75 of 106. In Atlas they say they have no fixed income, live on money from parents, or are saving for university.
- **Platform:** ~95% of real users are on iPhone, going by screen sizes; the Android app isn't on Play. So the Nigerian users we have are the iPhone-owning minority of a mostly-Android market.
- **UK users** open the app at least as often (70% came back once) but almost never form a habit. The likely reason is the one users gave in Atlas: typing everything in takes too long, and UK students already see their spending in Monzo or Revolut. For UK users, bank sync *is* the product, and it has never worked in production.
- **Yesterday's report** said Nigeria produces "~0% of retention" and suggested pulling back from that channel. That was based on the 3 Sep burst alone. Over five months, Nigeria is where the app retains best. It's still a small sample (10 vs 1), but it is the only signal there is.
- Anomaly worth knowing about: on 22–26 Jul, 13 Nigerian accounts on build 2.0.6 signed up, imported a statement and deleted their accounts the same day, with reason "other" or skipped. It looks like one group trying the app together. There's no free text to say why.

---

## 5. What users asked for, in their own words (Atlas + surveys)

46 real users ever wrote to Atlas. The median user sent 1 message and only 10 chatted on more than one day. 28% of chatters only ever tapped suggested chips and never typed. All 181 messages are in English: no Hausa, Arabic or Turkish, so translation is not a need.

| Job | Users | Notes |
|---|---|---|
| **"Can I afford X / what's safe to spend?"** | **16** | The biggest job by far. The "safe to spend before payday" chip is the single most-sent message. |
| Greetings / testing / off-topic | 12 | 9 of them did nothing else |
| "How does the app work / where is X?" | 9 | Atlas is standing in for onboarding |
| Budget on a small or irregular income | 7 | Allowances, no payday. The payday picker forces a date that doesn't apply. |
| "Read my money / my balance" | 7 | Mostly through chips |
| Cheap places nearby within budget | 3 | Longest threads. Food only. Nobody could find the location pin. |
| Log an expense by chat · halal · tax · crypto · split | **0** | |

**Every "do it for me" request failed.** Create a grocery budget (declined 4 times to one user), delete a wrong transaction, set my balance, import photos instead of typing ("typing it all takes ages"), the refund-email card (looped 3 times, nothing saved), and bank linking (stuck on "not confirmed", with "sandbox/production" wording shown to the user). 6 messages never got a reply.

**Surveys:** 30 account-deletion surveys, but none gave a usable reason (14 skipped, 10 "other", 4 privacy, 2 duplicate account). The PMF survey has n=4: 3 "very disappointed", all promo-Pro power users. The one written answer named subscription reminders as the thing they'd miss.

**AI traffic:** 65% of AI calls (2–22 Sep) are ours. Only 16 real users started an AI feature themselves. For Solon, 3 users made 32 of the 36 voice calls.

---

## 6. Day one: onboarding and the overlay stack

**Onboarding completion by month started:** Jun 87% · Jul 77% · Aug 89% · **Sep 45%**. Since 7 Sep (2f4ced12), new installs get a shorter flow: welcome → money → date → payments → (budget) → reveal → save, with sign-up on the save screen. It saves a starting balance and upcoming payments, but still asks nothing about spending. Where people quit can't be read reliably, for two reasons. The flow still tags its events `v5_deferred_auth`, so old and new builds mix. And it only logs a step when someone goes *back* to it, never on forward moves. The 32 people who dropped since 20 Aug show up mostly on the first two screens, which may just be this gap. Some are probably 17–18 Sep crash victims. Onboarding has been rewritten several times since June. Every version collects profile answers, and none gets spending in.

**Overlays shown on day 1 (every real person, all time):**

| Overlay | Shown | Acted on |
|---|---|---|
| "Aha" CTA | 127 | **2 tapped** |
| Coach walkthrough | 107 | 73 skipped, 12 completed |
| First-wins card | 105 | 6 row taps, 7 completed |
| Feature nudges (stopped 30 Aug) | 123 people | 4 dismissed, no action event |
| Feature tour | 81 | 70 closed |
| First-run hero | 76 | 76 completed (single tap) |
| Pro welcome | 53 | 50 dismissed |
| Review ask | 43 | 23 skipped. 11 people were asked on day 0, per yesterday's audit |
| Roast prompt | 42 | 24 dismissed, 16 opened, **16 of 16 "too thin", 0 completed** |
| What's new | 28 | 25 closed |
| PMF survey | 10 | 3 answered |

A new user who reaches home sees 4–8 of these. The data can't show that the overlays *cause* churn, since people who stay longer see more of them. But none of them correlates with coming back, and none of them puts data in the account. They fail the design bar in `docs/design/PRINCIPLES.md`: one primary action, delete before you add.

---

## 7. Mistakes we're making

1. **Breadth before a working core.** In Jul–Sep there were 780 commits (~10 a day) while DAU was 2–11. By area, Jul–Sep:

| Area | Commits Jul–Sep | Real users it reached |
|---|---|---|
| Atlas / chat / coach / nearby | 80 | 46 ever messaged, 13 in the last 30 days |
| Giveaway / summer / promo / creator / student | 55 | Giveaway 0, summer 0, student verification 0 |
| Family | 47 | 1 real user, ever |
| Onboarding / auth | 44 | Completion fell to 45% in September |
| Email / push / lifecycle | 44 | Push reaches 22%; email brings one-day returns |
| Dashboard / widgets | 42 | Everyone (home) |
| Logging / quick expense / scan / Siri / shopping | 42 | 43 real people ever logged an expense |
| Goals / pots / runway | 36 | 31 users with goals |
| Solon voice / characters | 34 | 10 people ever called; 3 make ~90% of calls |
| Bank linking | 25 | No real Open Banking connection ever; the 11 "connections" are accounts typed in by hand |
| Split bill | 24 | 3 bills by 2 users in 5 months |
| Infra / release / security / i18n / docs | 188 | — |

2. **Building for the UK student while the stayers are Nigerian students.** UK tax, UK bank rails, UK complaints, student-loan runway and `.ac.uk` student verification serve a segment with a 2% habit rate. The segment that retains lives on allowances with no payday, and the app forces a payday date.
3. **Onboarding learns about the user instead of getting their spending.** Set-up questions (and in older versions age, living situation, nickname and score screens) all come before the account holds a single expense. The app's own numbers show that spending data is the only thing linked to staying.
4. **Day one is a stack of overlays** (§6). None of them are the primary action.
5. **No daily reason to open the app.** The logging reminder is opt-in (`lib/loggingReminder.ts`, 2 users ever saw the screen). The notification permission pre-prompt only arrived on 12 Sep and has shown to 10 people. There are no bank feeds, so nothing happens in the app unless the user makes it happen.
6. **Features that promise automation don't deliver.** Bank linking (0 synced transactions), Atlas actions (every "do it for me" request declined), Roast (always "too thin"), the refund email (loops). Each failure teaches the user that the app can't help.
7. **The instruments are broken or pointed at us.** Half of all events are ours. The email-based internal filter died on 6 Jul (7be947f5 removed email from `identify` for privacy, which was the right call, but nothing replaced the filter). The core action is barely tracked. Push taps aren't tracked (`lifecycle_push_tapped` fired once). Autocapture adds 37k unlabelled taps.
8. **Carried over from yesterday:** re-engagement emails aimed at one-session users, 70% of actives on builds that can't receive OTAs, and the 17–18 Sep crash that hit exactly the users an email had just brought back.
9. **Monetisation hasn't been tested since June.** The paywall has had 1 real view since 1 Aug (all-Pro promo). 16 subscriptions were started in Apr–Jun from 182 paywall viewers (14 monthly, 2 yearly). RevenueCat shows ~5 active (£32 MRR at 5 Sep, needs re-checking). None of that will say anything until the promo ends on 1 Oct.

---

## 8. The plan (Algorithm order: requirements → delete → simplify → accelerate → automate)

> **Superseded by `PLAN.md` (v3, UK students, checked against the code).** This section is kept for the reasoning; where the two differ, `PLAN.md` wins.

### Step 1: Make the requirement less dumb
"Fix DAU" is the wrong target at this size. DAU = new users × activation × habit, and today activation is 2% and habit is 7%. Buying or emailing more users into that bucket gives the one-day spikes seen in May, June and September. **The one metric: % of new sign-ups who log spending on 2+ separate days in their first 7 days.** Baseline 2% (5 of 259 sign-ups since April), target 20%. Secondary metrics: notification opt-in (22% → 60%), week-1 habit (7% → 20%), onboarding completion (45% → 80%). Don't spend on acquisition until the first metric passes 15%.

### Step 0 (this week): fix the instruments, otherwise none of this can be measured
1. **Internal flag, not email.** Set `is_internal: true` as a PostHog person property for internal user IDs (a server-side allowlist or `app_config`). Switch `scripts/posthog/lib.cjs` `INTERNAL_EMAIL_REGEX` and the project's test-account filter to use it. Keep email out of PostHog.
2. **Measure the core action from the source.** Either fire `expense_logged` server-side on insert, or add the metric to the dashboard straight from Supabase. Also fix the client paths that skip `transaction_logged`.
3. **Track every notification tap** (`notification_opened` with type and touch_key) in the one handler in `app/_layout.tsx` (~line 804).
4. Add a single **"Activation" dashboard**: day-0 expense %, 2-day-logger %, opt-in %, week-1 habit, split by country.
5. Turn off autocapture, or label it. It's 24% of events and says nothing.

### Step 2: Delete (weeks 1–2)
- **Day 1 gets zero overlays.** Remove from days 0–2: coach walkthrough, feature tour, first-wins card, aha CTA, Pro welcome, Roast prompt, what's new, feature nudges and the coach-style prompt. Show the review ask only after 5+ active days and 20+ expenses, and the PMF survey only after 5+ active days. After day 3, allow at most one contextual prompt per session.
- **Remove what nobody uses** (§9 "Remove"). Hide behind the existing `lib/featureGates.ts` flags for one release, then delete the code, routes and empty tables. The 5 Sep rule was "don't cut by usage at 86 actives". This list is different: five months, 267 real accounts, zero use, and much of it off-thesis anyway.
- **Take Friends off the tab bar and put Spending there** (`app/(tabs)/_layout.tsx`). Spending is the core loop and is currently hidden (`href: null`). Friends is visited but nothing happens there.

### Step 3: Simplify the first session to one job (weeks 2–4)
The first session ends when **the account holds real spending and the nightly reminder is on**:
1. Country and currency, then "How does money reach you?" with **allowance / irregular** as first-class answers. No forced payday.
2. **"What did you spend today?"**: 3–6 one-tap category chips plus amount, *or* "Screenshot your bank app" (the scan path already exists and users asked for photos over typing, but it's Pro-only today; see `PLAN.md`).
3. Show the payoff straight away: **"Safe to spend today: ₦X"**. This is the #1 Atlas job, now on the home screen.
4. **"Remind me at 9pm to log today?"** asks for notification permission at the value moment, with the reminder **on by default** (flip `lib/loggingReminder.ts` from opt-in).
5. Home. Pay dates, upcoming bills and budget set-up become optional ("add later"). The step-by-step version, checked against the code, is in `PLAN.md`.

Home screen: **one number** (safe to spend today, or runway days for lump-sum users, not both), **one button** ("+ Log spending"), recent expenses, and one "Ask Atlas: can I afford…?" entry. Everything else goes one tap deeper. The design bar applies: a child could use it.

### Step 4: Accelerate the daily loop (weeks 3–6), the DAU lever
- A **nightly reminder** ("What did you spend today?") with a notification action that opens quick expense directly. `data.action === 'quick_expense'` is already handled in `app/_layout.tsx`.
- A **morning "safe to spend today"** push for users who opt in.
- A **Sunday recap** (spent this week vs last, goal progress).
- **Atlas does the three things users asked for:** create a budget, edit or delete a transaction, set a balance. Until it can, stop inviting open-ended chat and lead with the "can I afford…" chip.
- **Force-update gate** for builds that can't receive OTAs (≤2.2.3 iOS, June Android test builds). Yesterday's audit has the details.

### Step 5: Automate (only after the metric passes 15%)
Statement and screenshot import as the "catch up" path, then bank feeds for whichever market wins §10 (Open Banking for the UK, Mono/Okra-type aggregators for Nigeria). Automation comes last, because right now it would automate a loop nobody runs.

### Monetisation (from 1 Oct)
Logging, safe-to-spend and goals stay free, because they are the retention loop. Pro gets Atlas beyond N messages a month, Solon voice, and statement import. With UK students as the target, test a student price after the JSMCC free months end (from 1 Nov).

---

## 9. Feature verdicts, every feature

"Users" = real people who used it on purpose (visited the screen or did the action), all time; "2+d" = used on 2+ separate days; "30d" = last 30 days.

### Double down (the spine)
| Feature | Evidence |
|---|---|
| **Expense logging** (quick add, screenshot or statement scan) | 43 users ever; the strongest retention signal (§3). Make it the first thing a user does, the main button and the reminder target. |
| **Safe to spend / "can I afford X?"** | #1 Atlas job (16 users). Daily reason to open. One number on home. |
| **Atlas, focused** | 46 users; week-1 users 18% habit and 29% month-2. Lead with "can I afford…", and fix the 3 actions users requested. |
| **Savings goals (single, simple)** | 31 users; "Saving money" is the stated goal of ~70%. Merge pots into goals. |
| **Irregular / allowance income** | 5 of 24 real Atlas askers said they have no fixed income, and it's the dominant profile of the users who stay. |
| **Nightly reminder + notifications** | Opt-in users 23% vs 4% habit. Turn it on by default at the value moment. |

### Keep, but freeze (no new work; keep it reachable but not in the main navigation)
| Feature | Evidence |
|---|---|
| Budgets / spending screen | 79 users, 26 on 2+ days. Move it into the tab bar (replacing Friends). |
| Calendar | 63 users, 8 on 2+ days. Fold into Spending. |
| Audit / insights, subscriptions / obligations, simulator, cashflow | 47 / 8 / 21 / 2 users. Keep reachable, build nothing new. |
| Solon voice + characters | 10 users ever; 3 make ~90% of calls; 34 commits in Jul–Sep; paid TTS. Make it Pro-only and stop feature work. |
| Split bill | 13 visitors, 3 bills by 2 users in 5 months, 24 commits in Jul–Sep. Nav-hide. |
| Atlas Nearby | 3 users (longest threads). Only fix the location-pin discoverability. |
| Runway hero | 5 runways, all in the last 30 days. Keep only as the lump-sum version of "one number". |
| Referral | 1–3 redemptions ever (PostHog shows 3, the database 1). Leave as is. |
| Widget, Siri | Waiting on a native build; no users yet, too early to judge. |

### Cut back (off day 1 and out of the main surfaces)
| Feature | Evidence |
|---|---|
| Coach walkthrough, feature tour, first-wins card, aha CTA, Pro welcome, what's new, feature nudges | §6. Shown to 28–127 people each; acted on by 0–12. |
| Roast | 16 opened, 16 "too thin", 0 completed. Unlock only after ~20 expenses. |
| Review ask, PMF survey | Only after 5+ active days. |
| Bank linking | 30 visited. No real user has ever connected through Open Banking; the 11 "connections" are accounts typed in by hand, and the only live Open Banking link is your own. Confusing "sandbox" wording in Atlas. Hide the entry points until sync works for real users (`PLAN.md` question 3). |
| Friends tab / usernames / social | Visited because it's a tab; 42 of 62 friend requests went to your own test account. Keep add-friend only where a goal needs it. |
| Goal group chat, journals, invites | 9 messages by 4 users, mostly "hello"; 1 journal; 1 invite. |

### Remove (0 real users over ≥4 weeks live, or off the spine)
| Feature | Evidence |
|---|---|
| Giveaway (4 routes) | 0 users; already pulled |
| Summer challenge (7 routes, 8 empty tables) | 0 users |
| Challenges (4 routes, 2 empty tables) | 4 people opened the list; 0 real challenges created |
| Family (chores, monitor, limits) | 1 real family ever. There is live money in 3 links, so settle those before removing. |
| Complaints / refund emails | 1 visitor, 0 real rows, and the Atlas flow loops |
| Credit health, net worth, money plan, debts + debt help | 0–2 users each |
| Auto-save / round-ups | 0 users |
| Money personality, compare, money form | 9 visitors, 0 repeat |
| Check-ins | 0 users |
| Get money / affiliates / product discovery / merchant nudges | 6 visitors, 0 clicks |
| UK tax + region-tax chat | 14 visitors, 3 repeat; off-thesis since 5 Sep |
| Student verification / support | 0 users; the pricing flag is a no-op. Keep only if §10 picks the UK. |
| Shopping lists | 2 users; off the spine (new, but it's a list app inside a money app) |
| Pots (separate from goals) | 9 users. Merge into goals rather than keeping two savings concepts. |
| Legacy and dev routes in production | `/two`, `/import`, `/billing`, `/dev-*`, `/solon-bench`, `/pro-welcome-preview`, `/__orb-preview`, and the Plaid/TrueLayer/Enable Banking callbacks if bank linking is hidden |

Before any removal: `git log --all --grep` for in-flight work, and settle live money (family, goal wallets). Drop the 38 empty tables only in a migration you fire yourself.

---

## 10. Market: decided, UK students (22 Sep)

You confirmed that the target is **UK university students**, through UK creators (JSMCC month from 1 Oct) and campus sharing. The Nigerian users are your own social test audience. They're still welcome in the app, but they are not the design target, and every target in `PLAN.md` is measured on UK sign-ups only.

What that changes:
- **The one number on screen** is the loan runway, *"£X a day until your next loan"*, which matches the 5 Sep "loan just landed" positioning.
- **The screenshot step** is tested on UK student bank apps (Monzo, Starling, Revolut, Santander, HSBC, NatWest, Lloyds, Barclays, Nationwide).
- **Bank sync** is the obvious UK expectation, but no real user has ever connected one. Screenshot-first is recommended, and it's an open question in `PLAN.md`.
- **Android** isn't on Play (about a quarter to a third of UK students). Also an open question in `PLAN.md`.
- **Risk:** the only UK evidence so far is weak (1 of 46 formed a habit). The first creator and campus weeks are the real test, which is why the new first session must be live before creators post.

---

## 11. How we'll know (review 3 Nov 2026)

| Metric | Baseline | Target |
|---|---|---|
| New **UK** sign-ups logging spending on 2+ days in week 1 | 1% (1 of 100 UK accounts); 2% across all markets | 20% |
| New **UK** sign-ups with ≥1 expense on day 0 | 2% (2 of 100); 2% across all markets since July | 50% |
| New sign-ups with ≥1 expense in week 1 | 15% (31 of 202) | 60% |
| Notification opt-in in week 1 | 17% (35 of 202) | 60% |
| Week-1 → habit (3+ days in weeks 2–5) | 7% | 20% |
| Onboarding completion | 45% (Sep) | 80% |
| Habitual users (3+ of the last 14 days) | 9 | 30 |
| Events from internal accounts | 52% | excluded by flag |

If the first metric passes 15%, spend on acquisition in the chosen market. If it doesn't move after the overlay deletion and the new first session, the problem is the job itself, and the next step is 10 user calls with the 9 regulars, not more features.
