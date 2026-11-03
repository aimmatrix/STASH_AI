# AI and feature usage: how real people use Stash (analyst 3 of 5)

Run 2 Nov 2026. Read-only: Supabase SELECTs and PostHog HogQL only. Raw outputs are in
`/private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/28c5cca3-68ad-4fcb-b1b8-086e08231654/scratchpad/behaviour/features/`
(`raw_sql_results.md`, `ph_*.json`, `ph_real_event_reach_30d.tsv`, `touch_24h.json`, `cohort_d7.json`).

## 0. Filters and the size of the thing (read first)

- **Real people** = 273 accounts: `auth.users` not anonymous; `profiles.is_internal` not true; email not matching
  `(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com|demo@testing\.com)`; name not "Alex Carter"; every term wrapped in `coalesce(...,false)`.
- **Active in the last 30 days = 49 people**: real accounts with an app-open or screen event in PostHog (3 Oct to 2 Nov). The database's `last_active_at` gives 45, all inside the 49. PostHog was matched to accounts through `distinct_id` = user id; people who never signed in on a PostHog install are not visible there.
- With 49 actives, **1 person = 2%**. Almost every number below is "a handful of people". Treat all rates as direction, not proof.
- PostHog coverage is thin before about 3 Sep (rows per 10 days: 24, 13, 11, 22 for late Jul to Aug, versus 40 to 80 from Sep), so any retention work uses only Sep onward.
- Solon text/voice figures come from `ai_calls` (one row per model call) and `chat_history`. `chat_history` holds typed turns only; voice turns show in `ai_calls.meta.voice` and `voice_usage`.
- Windows: "30d" = 3 Oct to 2 Nov. "14d" = 19 Oct to 2 Nov.

## 1. Solon (text chat and voice calls)

### 1.1 Who used it

| Measure (real people, 30d) | Value | Filter / source |
|---|---|---|
| People who sent Solon/Atlas text or voice turns | **16** (33% of 49 actives) | `ai_calls.action='atlas_chat'`; matches PostHog `atlas_message_sent` = 16 people |
| Turns | 79 (median 2.5 per person, range 1 to 18) | same |
| Typed messages / conversations | 60 messages in 27 conversations | `chat_history` role=user |
| Used on 2 or more different days | **5 of 16 (31%)** | distinct dates per person in `ai_calls` |
| Used on one day only | 11 of 16 (69%) | same |
| Voice-call people | **3** (6% of actives), 11 voice turns, all on 7, 13, 14 Oct | `ai_calls.meta.voice='true'`; PostHog `solon_call_started` = 3 people, 5 calls |
| Voice people who came back on a second day | **0 of 3** | |
| Typed with the "Solon" persona vs "Atlas" persona | 13 turns / 4 people vs 66 turns | `meta.persona` |
| Free-call badge shown | 21 people (38 events) | PostHog `solon_free_call_badge_shown` |
| Tapped the call button | 4 people (6 taps) | `coach_call_tapped` |
| Free call actually taken | 1 person (7 Oct) | `solon_free_call_taken`, `profiles.solon_free_call_used` |
| Solon whisper card on Home (`chat` action) | 21 people, 115 calls, 0 failures | `ai_calls.action='chat'` |
| Thumbs up/down on replies | 1 person, 1 rating | `ai_feedback` |

**Trend: Solon use has stopped.** People opening the chat per week (PostHog `atlas_chat_opened`): 4 (week of 28 Sep), 6, 9 (week of 12 Oct), 2 (19 Oct), **0 (26 Oct)**. The last real Solon turn in the database is 22 Oct, 11 days ago. In the same three weeks (12, 19, 26 Oct) people viewing the dashboard were 15, 17 and 12, so the app is still opened and Solon is not. The cause is **not measurable** from these tables. The day-14 lock is an unlikely cause (the existing-accounts clock only started on 28 Oct), but I did not verify it. Everyone who used Solon was on a build 2.3.3 or older (58 of 79 turns on 2.3.3), so nobody has used the 1 Nov cards yet.

### 1.2 What people ask (60 typed messages, 16 people; classified by reading the text, paraphrased)

| Topic | Messages | People | Example (paraphrased) |
|---|---|---|---|
| Savings goals and plans | 20 | 8 | "is this goal date realistic", "how much should I put in a pot" |
| "Can I afford X" / should I buy | 15 | 6 | afford a trip, a game, a gym membership, a big purchase |
| Nearby food ("where should I eat tonight", cheap spots) | 7 | 4 | wants a cheap place to eat near them |
| Budgeting help: "what can I spend today / this week", "one money win" | 6 | 4 | |
| Spending review and what-if | 5 | 2 | "what stands out", "what will I have at month end if I cut supermarkets" |
| Logging an expense by chat | 3 | 2 | "I spent on food and transport", then amounts |
| App how-to | 3 | 3 | "can you do the receipt thing", "do you remember my last chat" |
| Greeting / other | 1 | 1 | |
| Venting or emotional | 0 | 0 | |
| Off-topic (strictly) | 0 | 0 | |

- **7 of the 60 messages (12%), from 5 people, were not typed by the person.** They are the prompt the app sends after a goal is created ("I just set a target... is that realistic").
- Money questions dominate. The three biggest uses (goals, afford, spend-today) are 41 of 60 messages (68%). Nobody used Solon to vent in this window.

### 1.3 Where Solon fails people (30d, real people)

| Failure | Count | Detail |
|---|---|---|
| Timeouts | 2 turns, 1 person (11 Oct, 12 s) | both were retried and succeeded within a second; a third timeout on 23 Oct was a non-real account |
| Flagged replies (`parse_ok=false` or fallback used) | 9 of 79 turns (11%) | |
| Empty or null reply shape | 5 turns, 3 people (6%) | |
| Slow: over 8 s | 4 turns; median 2.4 s, 90th percentile 5.6 s | |
| **Answers built on no data** (`thin_data`) | **38 of 79 turns (48%), 13 of 16 people** | replies say "based on your balance alone" because few or no expenses are logged; 38 turns had under 5 expenses in the last 30 days |
| Afford question with no price | 8 of 24 afford turns (33%), 7 people | Solon asks "how much is it?" and the thread often ends |
| Wrong answer type | 2 replies, 1 person (17 Oct) | a what-if about cutting supermarket spend got a "nearby cheap eats" card, twice |
| Nearby search dead end | 4 replies, 3 people | "I can't search without your location, tap the pin"; 3 of 7 nearby asks ended there |
| Pushing against a "no" | 1 person, 12 messages in one thread (11 Oct) | asked five different ways to make an impossible goal work; Solon refused each time and said it "could not check" capacity three times |
| Same message sent twice | 1 person (3 Oct) | identical goal-plan prompt one minute apart |
| Conversations with only 1 user message | **12 of 27 (44%)**; 4 people never sent a second message in any conversation | |

Server-side errors are rare (2 failed of 79). The weakness is **not breakdown, it is thin and shallow answers**: half of replies run on almost no logged spending, and a third of "can I afford" questions end at "what's the price?". Edge function logs only cover 24 hours here, so `ai_calls` is the record.
Today (2 Nov 14:41 UTC) two Home-card (`chat`) calls failed with `provider` errors 3 ms apart from a non-real account. Worth a look but not user-facing evidence yet.

## 2. Scanner (screenshot and statement scan; receipt photo)

Entry points: Add-spend sheet "Scan" (`log_sheet_scan_tapped`, 7 people, 19 taps) and `/scan-expenses` (8 people). The free-scan gift card was shown to 19 people (20 events), dismissed by 15, used by 3 (16%).

| Funnel, real people, 30d | Result |
|---|---|
| People with at least one scan attempt reaching the model or a gate | **5** (10% of actives) |
| Capture results (PostHog `expense_capture_result`, 3 people, 19 events) | 13 extracted rows (68%), 3 cancelled at the photo picker (16%), 2 `receipt_unreadable` errors (11%), 1 blocked `pro_required` (5%) |
| Statement/screenshot scan flow (`statement_scan_*`) | started 11 (4 people), completed 9 (3 people), failed 2 (1 person: one `unknown`, one `PRO_REQUIRED`) |
| Server calls (`ai_calls`) | `scan_transactions` 12 calls / 3 people, 0 errors; statement itemize/analysis 16 calls / 4 people, 0 errors but 3 truncated (`MAX_TOKENS`, 38 to 40 s, 21 Oct, 1 person); receipt items 3 calls / 2 people |
| Saved as expenses | **89 rows from scan (3 people) + 23 rows from statement import (1 person)** (`transactions.source` in `statement_scan`, `statement_import`) |
| People who attempted and ended with saved rows | 4 of 5 (the one who did not: statement upload that failed) |

- **One person is most of the volume**: 75 of the 89 scanned rows, 12 separate days, ten scans (Egypt time zone). The other two scanners did one session each (9 and 5 rows).
- **Failure reasons seen:** receipt photo unreadable (2, same person, who immediately retried through the screenshot path and succeeded); Pro required (2: one receipt scan, one statement upload); large statement output truncated at ~40 s (3 calls, 1 person); cancellations at the picker (3).
- **Not measurable:** per-scan "saved" rate. There is no completion event for the Save step, so I can only compare people (above) and rows saved, not scans to saves. The last scan attempt by anyone was 27 Oct.

## 3. Everything else: reach and return (49 active people)

### 3.1 Reach, last 30 days

| Feature | Distinct real people | % of 49 | How measured |
|---|---|---|---|
| Home / safe-to-spend (dashboard viewed) | 47 | 96% | PostHog `dashboard_viewed` |
| Category budgets exist (set at sign-up or build-from-spending) | 34 | 69% | `category_budgets` has no date; "ever", not 30d |
| Budgets screen (`/spending`) viewed | 9 | 18% | screen views |
| Budget rebalance card shown | 3 | 6% | and 0 people reviewed it |
| Weekly plan saved (plan week) | 11 | 22% | `weekly_plans.saved_at` |
| Weekly safe-to-spend intro shown | 16 | 33% | 1 time each; 0 people saw it on 2 days |
| Planned cashflows (dated income/bills) | 8 | 16% | |
| Goals screen viewed | 23 | 47% | |
| Goal created / money added to goal | 7 / 6 | 14% / 12% | `goals`, `goal_contributions` |
| Shared goal chat | 3 | 6% | |
| Pots created | 2 | 4% | |
| Split bill: created | **0** | 0% | `split_bills`; 5 people (10%) opened the screen |
| Bank linking: new connection | 1 | 2% | all 13 connections ever are provider "manual"; no live bank links |
| Connected-accounts screen viewed | 9 | 18% | |
| Push permission full / quiet / none / unknown (45 DB-active) | 22 / 4 / 16 / 3 | 49% / 9% / 36% / 7% | `profiles.notification_state` |
| Push token seen in last 30d | 26 | 53% | iOS only (26 of 26) |
| Opened the app from a push | 11 | 22% | `notification_opened` |
| Balance check-in opened / saved | 13 / 11 | 27% / 22% | in-app check-in |
| Runway | 3 | 6% | |
| Bills (obligations) | 2 | 4% | |
| Weekly report / recap | **not measurable** | | local-storage only; 0 people reached Add-spend from the recap |
| Solon text / voice | 16 / 3 | 33% / 6% | section 1 |
| Scanner | 5 | 10% | section 2 |

### 3.2 Do users of a feature come back more? (correlation only)

**Population:** the 265 real accounts that signed up before 12 Oct. **Outcome ("came back"):** active at any time from 19 Oct to 2 Nov (database `last_active_at` or any PostHog app event); 20 of 265 did (7.5%). **Feature:** used before 19 Oct (so the feature came before the outcome).

| Feature (used before 19 Oct) | Users: came back | Non-users: came back |
|---|---|---|
| Logged 5+ expenses | 9 / 44 (20%) | 11 / 221 (5%) |
| Category budgets | 16 / 108 (15%) | 4 / 157 (2.5%) |
| Solon/Atlas typed chat | 9 / 52 (17%) | 11 / 213 (5%) |
| Goal created | 6 / 35 (17%) | 14 / 230 (6%) |
| Friend request sent/received | 9 / 56 (16%) | 11 / 209 (5%) |
| Push token registered | 8 / 60 (13%) | 12 / 205 (6%) |
| Weekly plan saved | 2 / 12 (17%) | 18 / 253 (7%) |
| Bank account (manual) | 4 / 11 (36%) | 16 / 254 (6%) |
| Scan or statement import | 4 / 5 (80%) | 16 / 260 (6%) |
| Recurring payment | 2 / 9 (22%) | 18 / 256 (7%) |
| Pots 1/10; split bill 0/4; bills 0/2 | too few to read | |

**New-signup D7 (Sep 3 to Oct 19 signups, n = 36):** strict D7 (an app open on days 7 to 13 after sign-up, PostHog) = **3 of 36 (8%)**; still seen on or after day 7 (`last_active_at`) = 11 of 36 (31%). Of the 36, 31 logged an expense in week one, 29 had budgets, 15 saved a weekly plan, 8 chatted to Solon, 3 made a goal, 2 made a pot, 1 linked a bank. Splitting 36 people by feature gives groups of 2 to 15 and swings of one or two people, so **the new-signup comparison shows nothing usable** (Solon in week one: 3 of 8 later seen vs 8 of 28; push token: 2 of 10 vs 9 of 26).

**Caveat for the whole table:** people who use any feature are people who use everything. Engaged people try more features and return more; the features may add nothing. These are cohort markers, not causes. A 36%/80% line is 4 of 11 and 4 of 5 people.

## 4. Features reached by under 3% of active people (0 or 1 of 49), and dead links

| Feature | Real people, 30d |
|---|---|
| Split bill created / joined | 0 / 0 (4 people ever joined one, 2 ever created) |
| Shopping lists created | 0 (7 people opened the screen) |
| Transaction rules created | 0 ever (4 opened the screen) |
| Atlas weekly check-in rows | 0 ever for real people (1 row in total) |
| Friend requests sent | 0 in 30d (10 people opened Friends) |
| Net worth, money personality, log-today, student support, referrals page | 0 screen views |
| New bank connection, manual bank account, recurring payment, statement import, goal journal, Atlas memory, notification preferences | 1 each |

**Cut features (28 Oct): no one hits them.**
- PostHog screen names matching tax, complaints, credit health, summer, debt help, giveaway, challenges, compare, family in the last 30 days: **0 real people**. Only internal/test accounts touched `dev-*` routes, and a few people still open `/debts` (a different, live screen), `/split-bill/iou` and `/split-bill/debts`.
- Real people with data in the cut features: **0** (auto-save rules, challenge members, active family links all zero).
- A dead link is handled well: `app/+not-found.tsx` redirects Home with no error screen. That also makes a dead-link hit **not measurable** (the redirect is silent). No push or email in the server code points at a cut route.
- Loose end: the schedules for cut features are still running. `challenge-daily-eval` is called hourly (334 calls in 14 days) and `summer-week-close` weekly; `payday-autosave` and `notify-family-limits` last ran 26 Oct. Cost only, no user impact; 2 old challenges (July) remain "active" and have no real members.

## 5. Notifications: touches in the last 14 days vs app opened within 24 hours

Method: for each touch, did the person have any app-open, screen or notification-open event within 24 hours of the send (PostHog, timestamp level)? Real people, 19 Oct to 2 Nov.

| Touch | Sent | People | Opened app within 24h |
|---|---|---|---|
| Lifecycle push: inactive 2d / 7d / 21d / day-1 log | 5 / 4 / 3 / 2 = **14** | 14 | **0 of 14** |
| Win-back email day 14 | 5 | 5 | 0 (provider shows 0 opens) |
| Email "no log by day 3" | 2 | 2 | 0 |
| Welcome email | 4 | 4 | 3 (but they had just signed up; not a response) |
| "Stash Free is ending" email (28 Oct 13:05 UTC) | 233 | 233 | provider opens 69 (30%, mail-privacy inflated), clicks 0 recorded; 4 people opened the app in the next 24h versus 7 in the previous 24h and 1 in the following 24h |
| App-update push (21 and 28 Oct, 10:30 UTC) | 64 | 34 | 5 of 64 (all in the 28 Oct batch, 15% of that batch; 0 of 30 on 21 to 23 Oct); 24 of the 34 had no app event at all in the 14 days |

- The lifecycle nudges are going to people who are already gone (the recipients' last app activity was typically 7 to 21 days before the send). Zero of 14 pushes and zero of 7 email nudges brought anyone back within a day.
- Context: 36% of active people have notifications off ("none"), and the permission pre-prompt was shown to 15 people, dismissed by 8, and accepted by 2.
- **Not measurable:** large-transaction, card, runway, check-in, split-reminder and goal-chat pushes. There is no per-send log by user (`push_tickets` is empty; `notified_transactions` has 36 rows with no user link here). Only 24 `notification_opened` events exist in 30d (11 people), by type: goal chat 5, app-update 4, logging reminder 2, check-in 2, weekly summary 1, lifecycle 2, unknown 8.

## What this tells us

1. **Solon is a small, fading feature, and the lone strong signal is that half its answers are guesses.** 16 of 49 actives used it, 5 came back on another day, voice reached 3 and nobody repeated it, and no real person has used it for 11 days. Almost half the replies (38 of 79) were built on under 5 logged expenses, and a third of "can I afford X" asks stalled at "what's the price?".
2. **People ask about their own money, not for company.** 68% of messages are goals, afford, or what-can-I-spend. A tenth of messages are the app's own post-goal prompt. Zero venting.
3. **The scanner has a tiny but loyal user base and works when reached.** 5 people tried it, 4 saved rows (112 rows in total). One person made 75 of the 89 scanned rows. Failures are few (unreadable receipt photo, Pro gate, large statement truncated at about 40 s). Only 16% of people shown the free-scan gift used it.
4. **Return tracks "logged and set up" more than any single feature.** Users with 5 or more logged expenses, budgets, goals, Solon use came back about 3x to 6x as often as non-users (15% to 20% versus 2.5% to 6%), but that is the same engaged people showing up everywhere; there is no clean feature effect. Strict D7 for new sign-ups is 8% (3 of 36).
5. **Several core "plan" features are almost unused beyond setup.** Weekly intro shown to 16 people, never twice; rebalance card reviewed by 0; split bill created by 0; shopping lists by 0; pots by 2; bank linking by 1 (and live bank links are off).
6. **The 28 Oct cuts touched nobody real**, and dead links just land Home. Safe to keep cut.
7. **Re-engagement messages are not landing.** 0 of 14 lifecycle pushes and 0 of 7 email nudges got an open within a day; the free-ending email got 30% mail opens, 0 clicks, no visible app uplift. The recipients are mostly people who have already left, and 36% of actives cannot be pushed at all.

## What we could do to help these users (ranked, each tied to a number)

1. **Make Solon's first answer worth having when there is no data (48% of turns thin, 13 of 16 people).** When the last 30 days hold under 5 expenses, lead with one low-effort fix (log yesterday, confirm balance, scan one screenshot) and answer the question with a stated range, not "based on balance alone". Cheap: a server prompt/card change in `gemini-proxy`, no app build for the text part. Success: share of turns marked thin, and second-day Solon use (now 31%).
2. **Fix the "can I afford" dead end (8 of 24 afford turns, 33%, had no price).** Ask for the price with tappable amount chips and a one-tap "estimate for me", and keep the answer in the same thread. Also stop the places card firing on spending what-ifs (2 replies, 1 person) and make the nearby search ask for location once, in the reply, not as a dead end (4 replies, 3 people).
3. **Find out why Solon went to zero on 22 Oct before building more.** 9 people opened it in the week of 12 Oct and 0 in the week of 26 Oct while Home still had 12 viewers. Check whether the 28 Oct OTAs moved or hid the chat entry, then add a funnel event for "chat opened, first message sent". It is the cheapest large question in this report.
4. **Turn the goal-created prompt (12% of messages, 5 people) into a visible, one-tap answer card on the goal screen**, not a chat that opens after the fact. People who created goals came back at 17% vs 6%. Then measure goal-created to goal-money-added (7 to 6 people).
5. **Raise the scanner from 5 people to the 19 who saw the free-scan gift (16% used).** Put the gift's action on the card itself (open picker directly) and keep the cancel-at-picker rate (3 of 19 captures) in view. Keep statement upload from silently failing: raise the output limit or chunk the large statement that truncated at about 40 s, and show "Pro needed" before the file is chosen (2 gated attempts).
6. **Stop sending inactive-user pushes and win-back emails that nobody opens (0 of 14, 0 of 7).** Pause them or swap for one timed to the person's usual log hour, and spend that effort on the 16 active people with notifications off: show the permission ask after a first win (a logged expense or a saved goal), not on a pre-prompt that 8 of 15 dismiss.
7. **Cut cost and noise: retire the cron schedules for cut features** (`challenge-daily-eval` hourly, `summer-week-close` weekly), and retire the unused flows with 0 creations (shopping list creation, split-bill creation, transaction rules) from main navigation until someone asks for them; keep the screens reachable from Profile.
8. **Add the missing measurement** so next month's version of this report can answer what this one cannot: a save-complete event for scans, a weekly-recap opened event, a Solon "reply shown" event with the reply type, and a per-send push log keyed by user. Without them, scan save rate, weekly recap reach and most push response stay unmeasurable.

## Not measurable (summary)
Weekly recap reach; scan-to-save per scan; dead-link hits (silent redirect); push response for large-transaction, card, runway, check-in and split-reminder pushes; budget edits in the last 30 days (`category_budgets` has no date); why Solon use stopped; individual feature effects on retention.
