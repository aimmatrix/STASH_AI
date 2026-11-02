# Engagement and the core loop: who is active, what they do, who went quiet

Analyst slice 1 of 5. Read-only. Pulled 2 Nov 2026 about 15:00 UTC (PostHog data to 14:41 UTC; "30 days" = 4 Oct to 2 Nov, 2 Nov is partial).
Raw outputs: `/private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/28c5cca3-68ad-4fcb-b1b8-086e08231654/scratchpad/behaviour/engagement/` (series_dau_wau_mau.tsv, retention_cohorts.tsv, reach_by_feature.txt, C_screens_14d.tsv, C_events_30d.tsv, C_screen_time_14d.tsv, journey_breakdown.txt, gone_quiet_summary.txt, quiet_raw.txt, E_versions_14d.json, A_day_id_event.json, D_id_event_screen_30d.json, scripts *.mjs).

## Filters used (everywhere)
- **Real people** = 268 accounts in `auth.users` that are not anonymous, `profiles.is_internal` not true, email not matching `(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com|demo@testing\.com)`, and name not the "Alex Carter" demo persona. Every term wrapped in coalesce(...,false). Deleted accounts are not in the 268.
- **PostHog**: events whose `distinct_id` is one of those 268 user ids (so anonymous installs, App Review, US devices, owner devices are all excluded by construction). Project timezone is UTC. Events fired before a person signs in sit under an anonymous id and are not counted (a check on 19 Oct to 2 Nov found 26 persons either way, so the effect is small).
- **Active** = at least one foreground event: `$screen`, `$autocapture`, `Application Opened`, `Application Became Active`, `screen_time` or `dashboard_viewed`. Backgrounding, OTA-update, `$set`, attribution and similar system events do not count. WAU = people active in the trailing 7 days, MAU = trailing 30 days.
- **Expenses** = Supabase `transactions` through `public.is_real_expense()` (live), timed by `recorded_at`. I split "deliberate" rows (typed, scanned, statement-imported) from "auto" rows (external_id starting `subs` = subscription auto-posts, `spli` = split-bill), because auto rows are not a person logging anything.
- Individuals are 8-character id prefixes only.

## 1. DAU / WAU / MAU (real people, 30 days)

Cross-check: the DB's own `profiles.last_active_at` says 45 real accounts active in 30 days and 12 in 7 days; PostHog says 47 and 13. They agree, so this is not a tracking gap.

| Measure | Value |
|---|---|
| MAU (4 Oct to 2 Nov) | **47** (17.5% of 268 real accounts) |
| WAU (27 Oct to 2 Nov) | **11** (Nov 1: 13) |
| DAU, mean of 5 Oct to 1 Nov | **4.3**; range 0 to 9 (peaks 8 Oct and 13 Oct; **zero on 23 Oct and 30 Oct**) |
| DAU/MAU stickiness | about 7 to 9% |
| Last full day (1 Nov) | DAU 2 |

WAU / MAU at four Sundays: 11 Oct 25 / 63; 18 Oct 15 / 61; 25 Oct 18 / 53; 1 Nov 13 / 49. Every number is falling. Full daily series in `series_dau_wau_mau.tsv`; daily DAU for the last 14 days: 19 Oct 6, 20 Oct 5, 21 Oct 6, 22 Oct 4, 23 Oct 0, 24 Oct 4, 25 Oct 4, 26 Oct 4, 27 Oct 3, 28 Oct 8, 29 Oct 2, 30 Oct 0, 31 Oct 1, 1 Nov 2, 2 Nov 1 (partial).

**A cliff on 28 to 29 Oct.** Real people active on 28 Oct: 8. In the five days from 29 Oct to 2 Nov only **3 people** (`627af587`, `a4fc2d64`, `a47a78a6`) have been active, per both PostHog and `last_active_at`. All PostHog app events (any person, any version) fall from about 1,000 to 1,250 a day up to 28 Oct to 15 to 270 a day after. AI-call and expense activity in the DB show the same drop. I cannot say why from this data. It coincides with the 28 Oct "Stash Free is ending" email to 233 accounts, the 14-day clock go-live, and several OTAs on 28 and 29 Oct; none of those is proven as the cause. Worth a dedicated look (see "What we could do", item 6).

**Sessions and time** (47 people active in the 30 days):
- 212 PostHog sessions: mean 4.5 per person, **median 2**, p90 10, max 48.
- Active days per person: **23 of 47 (49%) were active on exactly one day** in the 30 days; median 2; only 3 people had 14 or more active days.
- `screen_time` exists, but only builds that send it report it (38 of 47 people have any). Those 38 spent **342 minutes in total** in 30 days (about 5.7 hours across the whole real user base): median 3.3 minutes per person, mean 9.0, p90 25.4. Treat as a lower bound.
- Concentration: 3 people (`d01b3ebc`, `a47a78a6`, `a4fc2d64`) account for 44 of 125 active-days (35%), 96 of 212 sessions (45%) and 190 of 342 screen minutes (56%).

## 2. What active people do (last 14 days, 19 Oct to 2 Nov; 24 active people)

| Feature (event definition) | People | Share of 24 |
|---|---|---|
| Home (`dashboard_viewed` or screen `/`) | 23 | 96% |
| Profile screen | 11 | 46% |
| Goals screens / goal_created / goal_savings_added | 9 | 38% |
| Expense add (log sheet, journey, `transaction_logged`, quick-suggest) | 7 | 29% |
| of which a `transaction_logged` event | 3 | 13% |
| Weekly safe-to-spend card intro (`weekly_sts_intro_shown`) | 6 | 25% |
| Chat / Solon / Atlas (opened, message sent, calls) | 6 | 25% |
| of which sent a message | 1 | 4% |
| Budgets screens (`/spending`, `/simulator`, rebalance, runway) | 5 | 21% |
| Bank linking screens | 5 | 21% |
| Scan (scan button, statement scan, `/scan-expenses`, scan gift) | 4 | 17% |
| Paywall or Pro gate viewed | 4 | 17% |
| Stash pet | 3 | 13% |

Over 30 days (47 people): Home 45 (96%), Profile 25 (53%), Chat/Atlas any 25 (53%) of whom 14 sent a message (30%), Goals 23 (49%), paywall or Pro gate 17 (36%), safe-to-spend intro 16 (34%), expense add 14 (30%), budgets screens 10 (21%), bank linking 8 (17%), scan 8 (17%).
Last 7 days (13 people): Home 13, expense add 3, budgets 3, goals 3, bank 2, Stash pet 2, chat 1, scan 1, safe-to-spend intro 0, paywall 0.

Top screens by people (14 days): `/` 23, `/profile` 11, `/goals` 9, `/chat` 6, `/connected-accounts` 5, `/goals/:id` 4, `/onboarding` 4, `/profile/income` 4, `/stash` 3, `/scan-expenses` 3, `/calendar` 3, `/spending` 3.
Time on screen (14 days, about 85 minutes in total): Home 49 min (58%), Stash pet 12, Profile 4.6, bank screens 5.2 combined, onboarding 3.3, scanner 2.7, Atlas chat 2.4.
Top custom events by people (30 days): `dashboard_viewed` 44, `copy_mode_active` 40 (a system exposure event, not a choice), `solon_free_call_badge_shown` 20, `scan_gift_shown` 19, `weekly_sts_intro_shown` 16, `atlas_chat_opened` 15, `paywall_viewed` 15, `atlas_message_sent` 14, `log_sheet_opened` 12, `balance_checkin_opened` 12, `expense_journey_started` 8, `transaction_logged` 7.

Not measurable: the weekly safe-to-spend card has only an intro event (shown once), no view or tap event, so ongoing use of the card cannot be seen. The weekly plan and "Monday line" have no event at all. A Home visit does not tell us whether the card was read.

**The save-an-expense funnel (PostHog `expense_journey_*`, 30 days, 8 people).** 61 journeys started: 43 saved (4 people), 18 abandoned (7 people). So 7 of the 8 people who started a log abandoned at least once. Of the 18 abandonments, 13 happened at the form stage (6 people) and 3 at the first screen; 10 came from the Home "+" button; by surface 11 quick-expense and 7 scanner; exits were close button 7, screen unmount 5, switched task 4; only 2 had typed an amount, 8 had not, 8 unknown. Error count was 0 on all 18. The 4 savers did it repeatedly (43 saves).

## 3. Core loop truth from the DB (30 days to 2 Nov)

| Measure | People | Notes |
|---|---|---|
| Real accounts, ever logged any real expense | **25 of 268 (9.3%)** | lifetime; 21 of those have typed entries |
| Logged 1 or more real expense row, last 30 days | **9** | 8 if auto-posted subscription rows are removed |
| 3 or more rows | **6** | |
| 10 or more rows | **3** | `d01b3ebc` 45 rows, `a47a78a6` 62, `a4fc2d64` 123 |
| Logged on 2 or more different days | 5 | |
| Logged in the last 14 days (deliberate) | 3 | |
| **Logged in the last 7 days (deliberate)** | **0** | no real person has saved a typed, scanned or imported expense since about 25 Oct |

Weekly deliberate-logging people (rows): w/c 31 Aug 2 (17), 7 Sep 2 (8), 14 Sep 1 (15), 21 Sep 2 (106), 28 Sep 3 (4), 5 Oct 4 (125), 12 Oct 4 (70), 19 Oct 3 (36), 26 Oct **0**. The row counts are driven by 3 people using bulk entry.

**How expenses were created (30 days, 255 rows)**:
- Statement import: 108 rows, **1 person**.
- Scan: 71 rows, 3 people (`transactions.source = statement_scan`).
- Typed manually: 43 rows, 8 people (plus 12 typed rows against a linked debit-card account, 1 person).
- Subscription auto-posts: 21 rows, 4 people (not a person logging).
- Bank-sync rows: **none**. The `source` column only allows `manual`, `statement_import`, `statement_scan` and no row has a bank-feed origin. Only 14 rows ever (2 people) carry a `bank_account_id`.
- Voice, Atlas and quick-add all write `manual`, so they cannot be separated in the DB.

**Budgets**: 114 of 268 real accounts (43%) have category budget rows; among the 47 active in 30 days, 34 (72%); among the 24 active in 14 days, 19 (79%). Caveat: almost every account created since September has exactly 9 or 10 budget rows, which looks like an onboarding default rather than a user choice (inference, not verified in code).

**Bank-linked**: 11 real people have a bank connection (4.1% of 268), all status `active`. 4 of the 24 14-day actives are bank-linked; 3 of the 11 saved a deliberate expense in the last 30 days. Linking a bank does not by itself create expense rows (above).

**Cross-check, active vs logging**: of 24 people active in the last 14 days, **19 have never logged any real expense**. Of 47 active in 30 days, 10 ever have, 7 in the 30 days.

## 4. Retention

Cohorts = real accounts by sign-up week (Monday start, UTC), from the week of 31 Aug (the Sept 3 launch spike) to the week of 26 Oct. Return = any non-system app event on that calendar day after sign-up. Only matured cohorts are counted (day N must be on or before 1 Nov).

| Week starting | Sign-ups | D1 | D7 | D14 | Any return days 1 to 7 |
|---|---|---|---|---|---|
| 31 Aug | 24 | 8/24 (33%) | 1/24 (4%) | 1/24 (4%) | 11/24 (46%) |
| 14 Sep | 6 | 2/6 (33%) | 0/6 | 0/6 | 3/6 |
| 21 Sep | 1 | 0/1 | 0/1 | 0/1 | 0/1 |
| 28 Sep | 1 | 1/1 | 0/1 | 0/1 | 1/1 |
| 5 Oct | 4 | 1/4 | 0/4 | 0/4 | 2/4 |
| 12 Oct | 4 | 2/4 | 1/4 | 0/4 | 2/4 |
| 19 Oct | 3 | 0/3 | 1/3 | n/a | 1/3 |
| 26 Oct | 1 | 0/1 | n/a | n/a | n/a |
| **Pooled (matured)** | 44 | **14/44 (32%)** | **3/43 (7%)** | **1/40 (2.5%)** | 20/43 (47%) |

(The week of 7 Sep had no sign-ups. Cohorts are tiny: read counts, not percentages. The one sign-up since the 27 Oct bot-led onboarding and pilot, `50e5d133` on 29 Oct, has no app activity recorded at all in `last_active_at`.)

**New sign-ups have almost stopped**: 13 real sign-ups in the last 30 days, weeks of 5, 12, 19, 26 Oct = 4, 4, 3, 1. Last two weeks: one sign-up (29 Oct).

**Gone quiet** = foreground-active somewhere in 18 Sep to 18 Oct, but nothing since 19 Oct. **50 people.**
- Last seen: w/c 14 Sep 3, 21 Sep 16, 28 Sep 8, 5 Oct 15, 12 Oct 8. Most are old drops (19 last seen by 27 Sep).
- **Version at last seen: 2.2.6 = 16, 2.3.0 = 11, 2.3.3 = 9, 2.3.2 = 8, 2.3.1 = 3, 2.0.4 / 2.0.8 / 2.1.9 = 1 each. None were on 2.3.4 or 2.3.5.** 30 of 50 (60%) were on 2.3.0 or older, so they never saw the recent fixes. This could be cause or just age (the older the account, the older the build): 31 of the 50 were created before September.
- Depth: **31 of 50 were active on only one day** in the 18 Sep to 18 Oct window; 5 were last seen within 1 day of sign-up, 4 within 2 to 7 days, 9 within 8 to 30 days; 32 were accounts older than 30 days at last visit.
- What they last did (only where the build sent screen events, 16 of 50): Home 10, Profile 4, Chat 1, split-bill settle 1. Last custom events include `dashboard_viewed`, `first_wins_row_completed` (3 people), `onboarding_offer` (1 person, whose last event was the onboarding offer screen), `paywall_viewed`, `goal_created`, `atlas_message_sent`. Only 4 of 50 had a last day of pure open/browse; most did something.
- 33 of 50 fired a core-action event at least once since 17 Aug (log sheet, scan, goal, Atlas message, balance check-in, first-wins row), yet only **7 of 50 have a real expense saved in the DB**. They tried things; nothing became a habit.
- 24 of 50 have budget rows set (most of the Sep to Oct sign-ups have 5 to 10); 3 have an active bank link; about 25 still have a push token (hand-counted).

## 5. Power users (top by active days, 30 days)

| Person | Active days | Sessions | Screen min | Platform / build | Notes |
|---|---|---|---|---|---|
| `d01b3ebc` | 15 | 48 | 88 | iOS 2.3.4 | 45 rows (38 typed), 2 bank links, 10 budgets, Atlas, scan, safe-to-spend, balance check-in; DB Pro flag monthly; created 30 Apr |
| `a47a78a6` | 15 | 25 | 55 | iOS 2.3.5 | 62 rows (61 scanned), 1 bank link, 10 budgets, 2 goals, Atlas + a Solon call, runway, check-in; Pro flag monthly; created 7 May |
| `a4fc2d64` | 14 | 23 | 47 | iOS 2.3.5 | 123 rows (108 from one statement import), 1 bank link, 10 budgets, 61 Atlas messages lifetime, runway, check-in; Pro flag monthly; created 15 Jun |
| `c47c5f78` | 7 | 10 | 25 | iOS 2.3.3 | 7 rows (6 scanned), 10 budgets, Atlas, goal, safe-to-spend, hit the paywall; **quiet since 16 Oct**; free |
| `2e53f784` | 6 | 6 | 5 | iOS 2.3.5 | opened log sheet, Atlas, paywall, safe-to-spend, **but 0 saved expenses ever**; free |
| `b44d76be` | 4 | 4 | 4 | iOS 2.3.3 | new in Oct, no feature use beyond Home; free |
| `e7b7366e`, `22f8cc57`, `3aeae39b`, `c96a9db9`, `c09377ca` | 3 each | 3 to 10 | 2 to 15 | iOS (one Android) | mostly Atlas + log sheet + paywall; 22f8cc57 and c96a9db9 saved 1 to 4 expenses; all gone quiet or low |

What the three real power users share: iOS, on the newest two builds, joined in the original April to June cohort, bank-linked (4 linked accounts between 3 people), 10 budgets, use Atlas and check-ins, have the DB Pro flag with a monthly plan (not verified against RevenueCat, which I did not query), and each logs a lot through **one bulk method** (typing / receipt scan / one statement import). They are 12.5% of the 24 14-day actives but produce 35% of active days. **No account created since 2 Sep resembles them**: none has more than 4 active days in the 30 days.

## 6. App-version spread (people active in the last 7 days, 13 people; PostHog `$app_version`)

| Version (build) | 7-day actives (13) | 14-day actives (24) |
|---|---|---|
| 2.3.5 (iOS 154) | **7** (54%) | 7 (29%) |
| 2.3.4 (iOS 149; Android 24) | 5 (38%) | 9 |
| 2.3.3 | 0 | 4 |
| 2.3.0 (iOS 140) | 1 (8%) | 2 |
| 2.0.6 (build 9) | 0 | 2 |

- App Store (GB lookup) shows 2.3.5 live since 27 Oct 15:55 UTC. Six days later **6 of 13 weekly actives (46%) and 17 of 24 fortnightly actives (71%)** are still on a pre-2.3.5 binary. Because OTA delivery is tied to the binary version (runtime policy appVersion, per project notes), those people receive none of the 2.3.5 OTA fixes (safe-to-spend card, build-from-spending budgets, fixes of 28 Oct to 2 Nov).
- Of the 7 weekly actives on 2.3.5, 5 were still running the embedded store bundle (their last events pre-date the 29 Oct to 2 Nov OTAs), 2 were on an OTA bundle. I could not map OTA ids to publish groups, so I cannot say how many have the newest OTA.
- One person (`e0dab689`) on 2.3.0 was active on 28 Oct; 2 on 2.0.6.

## What this tells us
1. **The app has about 5 active people on a normal day and 11 in a week.** 47 in 30 days out of 268 accounts. The base is small enough that three people matter: they are 35% of active days.
2. **Nobody is currently logging expenses.** 0 of 13 weekly actives saved a typed, scanned or imported expense in the last 7 days; only 3 in 14 days; 19 of 24 fortnightly actives have never saved one. People still open Home (96%) and browse goals, profile, Atlas, but the loop that makes a budgeting app sticky (record spend, see the number move) is not running. Home is 58% of all screen time.
3. **Intent exists, completion does not.** 61 log attempts, 18 abandoned, 13 at the form stage, and 7 of the 8 people who tried abandoned at least once. Atlas chat (14 people sent a message) and goals (23 people) get used in the same period, but not turning into saved expenses.
4. **The few who log do it in bulk, once.** 108 of 255 rows came from one statement import by one person; 71 from scans by three. Typed logging is 43 rows from 8 people. The retained power users each found a bulk path.
5. **Bank link does not feed the loop.** 11 people linked a bank, 0 rows originate from a bank feed, 3 of 11 logged anything in 30 days.
6. **Week-1 retention is the leak, as before.** Pooled D1 32%, D7 7%, D14 2.5% (3 of 43 and 1 of 40). Acquisition has also dried up: 1 sign-up since 22 Oct.
7. **Older builds hold most of the audience.** 71% of fortnightly actives and 30 of 50 gone-quiet were on a version that misses recent work.
8. **Something changed on 28 to 29 Oct.** 8 people were active on 28 Oct and only 3 distinct people in the following five days; cause unproven.

## What we could do to help these users (ranked)
1. **Make the first save a 5-second job and recover the abandoned ones.** Tied to: 18 of 61 attempts abandoned, 13 of them at the form, 10 from the Home "+" (the only entry most people use), 0 saved in the last 7 days, 19 of 24 actives never saved. Ideas: open the form with the amount keypad and last category pre-selected, keep a draft when closed (7 of 18 exits were the close button, 5 unmount), and a next-day nudge ("you started logging yesterday") for people whose journey ended unsaved. Measure with `expense_journey_ended` saved rate (now 43/61).
2. **Offer the bulk path to everyone who has a budget but no expense.** Tied to: 3 power users log about 230 of 255 rows through scan or import or typing in volume; 34 of 47 monthly actives have budgets and only 10 ever logged. Put "import last month's statement / scan a stack of receipts" on the empty Home state and in onboarding step after budget set; this is what the retained users already do.
3. **Re-open the 50 gone-quiet, in two groups.** Tied to: 50 quiet, 24 with a budget set, about 25 with a push token, 33 of 50 had tried a core action but only 7 saved an expense. Group A (the 24 with budgets and no logged expense): one message naming the setup they already did and asking for one spend. Group B (30 on 2.3.0 or older): an update prompt first, since they cannot receive OTA fixes. Be careful with volume: the 28 Oct email to 233 accounts is the same day the cliff starts (coincidence only, not shown to be the cause).
4. **Give day 1 to day 3 a reason to return.** Tied to: D1 32%, D7 7%. 9 of the 14 people who saw the notification pre-prompt in 30 days acted on it; since the 27 Oct bot onboarding and pilot go-live there is only 1 sign-up, so its effect cannot be read yet. A same-day first-expense prompt (after budget build), a day-2 "log yesterday" reminder, and a day-6 recap of what they have already built.
5. **Move the 17 of 24 fortnightly actives off pre-2.3.5 builds.** Tied to: 6 of 13 weekly actives and 17 of 24 fortnightly actives on older binaries. Use the existing update nudge on exactly this group; prioritise the 9 on 2.3.4 and 4 on 2.3.3.
6. **Investigate the 28 to 29 Oct drop before building more.** Tied to: 8 active on 28 Oct, 3 people across the next five days, 0 on 30 Oct, 1 sign-up since 22 Oct. Compare against email open/paywall events of the 233; check the 14-day clock messaging for users who are active at that time.
7. **Protect the three power users.** Tied to: 35% of active days, all with a monthly Pro flag. Check their renewals in RevenueCat (not queried here), and consider reaching out personally for feedback; they are the pattern to replicate. `c47c5f78` (7 active days, went quiet 16 Oct after viewing the paywall) is the clearest near-power-user to win back.
8. **Fix measurement gaps** (cheap): add a view/tap event for the weekly safe-to-spend card and plan week; add a bank-sync source (or confirm bank rows never land in `transactions`); record `platform`/`app_version` on every profile (null for 4 of the 47 active).

## What I could not measure
- Pro/payer status: used only the DB Pro flags as a description of power users; RevenueCat not queried (project rule: payers come from RevenueCat only).
- Whether people who never sign in use the app (anonymous installs excluded by design).
- Use of the weekly safe-to-spend card and plan-week after the intro (no event).
- Voice, Atlas and quick-add as separate logging routes (all write `manual`).
- Time in app for builds that do not send `screen_time` (9 of 47 people).
- Which OTA group each person runs; whether the 28 to 29 Oct cliff is behaviour or a mix of behaviour and tracking (DB `last_active_at` and AI-call activity move the same way, so it is mostly real).
- Retention cohorts before the week of 31 Aug (PostHog window started 17 Aug).
