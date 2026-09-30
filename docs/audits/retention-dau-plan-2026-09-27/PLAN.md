# Retention and daily actives: the plan (27 Sep 2026)

Read-only pass over PostHog (project 156279) and the live database, 29 Jul–27 Sep, real users only (internal accounts, the owner's devices and App Review geos removed). Builds on `../posthog-deep-audit-2026-09-22/PLAN.md` (v3, UK students) and `../logging-deep-dive-2026-09-27/REPORT.md` (the balance check-in). Nothing in prod was changed.

## 1. What the numbers say today

| Fact | Number |
|---|---|
| Real people active per day (DAU) | 3–8. Sep average 5.8, but 25 of those came on one day (the 3 Sep burst). Last 14 days: 4.4. August: 1.4 |
| Active in the last 14 days | 34 people. 18 signed up in Apr–May (your own audience), 11 in the Sep burst, 5 others |
| Sign-ups per week (real) | 24 → 0 → 6 → 1 (weeks of 31 Aug, 7, 14, 21 Sep) |
| Back the next week | 9/31, 9/29, 8/21 (about a third) |
| Active days in the last 30 | 69 people: 36 once, 23 on 2–3 days, 8 on 4–9 days, **2 on 10+ days** |
| App version of the 21 people active last week | **16 on 2.2.6**, 3 on 2.3.0, 2 older |
| OTAs since 24 Sep | 5, all to runtime 2.3.0 only |
| Marketing emails sent in September | tips 252, pro_ending 192, winback 166, giveaway teaser 114, review ask 56, finish signup 49, finish setup 47, update iOS 32 (≈5–6 per emailable person) |
| What a mass email does | Same-day blip of 5–10 opens (3–6% of recipients), gone within 48 hours |
| People a push can reach | 55 of 262 have a token (21%). `notification_state` is null for 259 (only 2.3.0 writes it) |
| Logging per week (database) | typed purchases 1–5 people, balance adjustments 2–3, statement imports 1–2 |
| Installs that never signed up (PostHog anonymous persons) | 62 in 60 days (17 GB, 19 US, 13 NG); 6 opened the app a second day |
| Creator code redemptions / referral redemptions | 0 (starts 1 Oct) / 1 ever |
| First-day prompt stack | Welcome hero and coach walkthrough deleted in cd97759f (27 Sep, on origin/main, ships with the next native build). Still in main: first-wins card, what's new, roast, feature tour, Pro welcome, review ask, PMF survey. The 2.2.6 base gets the full old stack until it updates |

Three things follow.

1. **DAU is an acquisition problem first.** 262 accounts and 2 habitual people can produce at most about 5 opens a day. Retention work multiplies new users; it cannot create daily actives out of a base this small. Sign-ups have to be running (creators from 1 Oct) for anything below to show up in DAU.
2. **The retention work built in September has reached about 3 people.** Sixteen of the 21 people active last week are on 2.2.6, and every OTA since 24 Sep went to runtime 2.3.0. The UK first session, the free scan, the default-on reminder and the balance check-in are untested by real users, not failing.
3. **Email is not a retention channel here.** Six mass sends in a month bought a handful of opens each and 27 suppressions. The people who stayed are the ones with a reason to open the app, not the ones we emailed.

## 2. The requirement, made less dumb

"Better retention and more DAU" becomes two numbers, read on the 13 Oct and 3 Nov dates already in v3:

| Number | Today | 3 Nov target |
|---|---|---|
| Real DAU (internal excluded) | 5 | 20 |
| New UK sign-ups who check in or log on 2+ days in week 1 | ~1–2% | 20% (unchanged from v3) |
| People active one week who are back the next | ~33% | 50% |

The daily reason to open is already decided (27 Sep): **"What's in your account now?"** plus **"£X a day until your loan."** The plan below does not add a feature. It removes noise, ships what is built, gets the base onto the build that has it, and starts acquisition with measurement attached.

## 3. Delete (this week, before creators post)

| # | Delete | Why |
|---|---|---|
| D1 | Mass marketing emails beyond **one per person per 30 days**. Ad-hoc campaigns go through the same cap as lifecycle sends (`_shared/email.ts` has a cap; September shows it is not binding, so check `CAP_WINDOW_DAYS` and which senders bypass it) | 5–6 a month, 3–6% same-day opens, no lasting DAU |
| D2 | The **1 Oct win-back email** for anyone who received `pro_ending` on 27 Sep. Send it 7 Oct or skip October | Two mass emails four days apart |
| D3 | What is left of the first-day prompt stack for accounts under 5 active days: first-wins card, what's new, roast prompt, feature tour, Pro welcome, review ask, PMF survey, Atlas coach mark (cd97759f already removed the welcome hero and walkthrough) | Competes with the one action; verify each is gated by active days, not just still present |
| D4 | `inactive_2d` and `inactive_7d` pushes for anyone whose daily reminder is on | Otherwise two pushes a day once reminders are default-on |
| D5 | Don't build: new referral mechanics, Android, Open Banking, any new "engagement" surface | Zero users are waiting for them; the base is 34 people |

## 4. Ship what is built (28–29 Sep)

| # | Ship | State |
|---|---|---|
| S1 | **Balance check-in OTA to runtime 2.3.0** via `npm run ota:prepare` / `ota:publish` (you fire it) | Merged to origin/main 25bd4e68, gate green, OTA not published |
| S2 | Lifecycle migrations so the day-1 push and day-3 email use the check-in definition (`docs/deploy/uk-activation-2026-09.md` §3) | Not applied |
| S3 | Reminder skips a day that already has a check-in; one reminder per person per day, cancelled on save | `lib/loggingReminder.ts` cancels only on disable today |
| S4 | Home shows one primary action for anyone who has not checked in today: the check-in. Everything else below it | Plan card exists; make it the only button until checked in |

## 5. Get the base onto 2.3.0 (accelerate)

- App Store auto-update should carry most of the 2.2.6 base across within 7–10 days of 25 Sep.
- **4 Oct: re-run the version mix** (method in §Method). If more than half of active users are still on 2.2.6, send **one** push to the 55 token holders on old versions: "Update for the 5-second daily check-in." Push, not email.
- **Do not publish JS to the 2.2.6 runtime.** The 17–18 Sep crash was that runtime (`docs/deploy/ota-safety.md`).

## 6. Acquisition, with measurement attached (the DAU lever)

| # | Action | Done when |
|---|---|---|
| A1 | Creators from 1 Oct with JSMCC. Before the first post: a cold launch of 2.3.0 on a real device (still owed), the anonymous onboarding-scan probe, and one **real redemption of a creator code in prod** (0 so far, so the redeem path is untested) | Three green checks in the deploy runbook |
| A2 | Every creator link and video carries a source (creator code or `?src=`), so sign-ups split by source and market (v3 item 0.6; verify it landed) | Sign-ups chart has a source column |
| A3 | Your own short videos (the London Food Hunt and Food Mission cuts in the repo root): one CTA, the on-screen promise "£X a day until your loan", three posts a week through October | 12 posts, each with a source |
| A4 | Campus sharing uses the existing referral (1 redemption ever). No new feature; the creator's video carries the code | — |
| A5 | App Store listing: first screenshot and subtitle state the promise. Cannot be checked from here (ASC needs your login) | You confirm |
| A6 | Fresh installs already get the 2.3.0 first session (embedded bundle on first launch), so creator traffic lands in the new flow without waiting for the OTA | Nothing to do; noted so nobody blocks launch on S1 |

## 7. Measure (before the 13 Oct read)

| # | Fix | Why |
|---|---|---|
| M1 | Real-DAU chart excluding internal accounts: set an `is_internal` PostHog person property from `profiles.is_internal` at identify time. The email regex filter has been dead since July | Every dashboard number above needed a manual join |
| M2 | Week-1 metric = check-in (`merchant = 'Balance check-in'`) **or** typed purchase on 2+ days; never raw `type='expense'` | Balance fixers retain like loggers |
| M3 | Funnel: reminder delivered → `balance_checkin_opened` → `balance_checkin_saved` (events exist in `lib/analytics.ts`) | Tells "never tried" from "opened and gave up" |
| M4 | Weekly version mix (2.2.6 vs 2.3.0) of active users | Gates the 4 Oct push |
| M5 | `$screen` under-fires (8 of 34 active people registered a Home screen in 14 days) and `onboarding_step_viewed` only fires on back-navigation. Fix both | Drop-off by screen is unreadable today |

## 8. Calendar

| Date | What |
|---|---|
| 28 Sep | S1 check-in OTA (you fire), D1 email cap, D2 hold the win-back |
| 29 Sep | S2 lifecycle migrations, S3–S4, D3–D4 (JS-only, OTA through the gate) |
| 30 Sep | All-Pro promo ends; `pro_ending` already sent (192) |
| 1 Oct | Creators post. A1 checks done before the first post |
| 4 Oct | Version mix (M4). One update push if 2.2.6 > 50% |
| 13 Oct | First read: DAU, week-1 2+ day rate by source, reminder funnel |
| 3 Nov | Targets in §2 |

## 9. Decisions for you

1. **Email cap at one marketing send per person per 30 days** (D1). Recommended yes.
2. **Win-back email: 7 Oct instead of 1 Oct** for the 192 who got `pro_ending` on 27 Sep (D2). Recommended yes.
3. **One update push on 4 Oct** if most active users are still on 2.2.6 (§5). Recommended yes; it is the only way the base sees the check-in before creators' users arrive.
4. **OTA or native for the check-in (S1).** On 27 Sep you chose "next native release, no OTA, no rushed 2.3.1 for 1 Oct" for the first-session change cd97759f. The check-in (25bd4e68) is JS-only and could go by OTA to 2.3.0 through the release gate, but it is the same call. Recommended: one OTA to 2.3.0 carrying both, tested cold on TestFlight first; otherwise everything in §4 waits for the native build and the 13 Oct read measures the old app.

## Method

PostHog HogQL in 10-day windows (`person_id, toDate(timestamp), groupUniqArray(distinct_id), geo, $app_version, count()`), joined locally to `auth.users` by distinct_id prefix; internal = `profiles.is_internal` or the known internal email regex; anonymous persons in Cupertino/LA/Shanghai = review, Harrow/Stanmore = owner. Database counts via the Supabase SQL tool with the typed-purchase definition from the 27 Sep report. Scripts lived in the session scratchpad; the only thing worth keeping is the query shape, which is in `posthog-project-reference` memory.
