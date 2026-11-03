# What users are doing — 2 Nov 2026

Five read-only Sonnet analysts covered one slice each: sign-ups, engagement, pilot and paywall, Solon and features, and friction. Their full write-ups are in `slices/`. I re-checked the headline claims against the live database myself, and they are marked **verified**.

**How people are counted:** 268–273 real accounts. That excludes anonymous sessions, internal and test accounts, the Alex Carter demo persona, the `@stashai.app` business demo, App Review devices and the owner's devices. Internal account `647b28e0` ran about 10 scripted Android devices on 25, 26 and 28 Oct; that traffic is excluded too. Individuals appear only by 8-character id prefixes.

**Read every number as direction, not measurement.** Weekly actives are now single digits, so one person moves a percentage by 5–10 points.

## The short version

1. **No new people are arriving.** There have been **0 real sign-ups since 21 Oct** (verified). Real new installers per week went 13 → 5 → 7 → 3. Auth errors are negligible and every server function is healthy, so this looks like traffic drying up rather than sign-up breaking. We cannot be sure without App Store Connect and Play Console download numbers.
2. **The 14-day pilot and clock have reached nobody.** `access_pilot_members`, `access_grants`, `access_grant_events` and `access_admissions` all have 0 rows (verified). The flag is off in store build 2.3.5 (154) and switched on only by an OTA. An OTA applies on the *second* launch, and all 4 eligible UK people on 2.3.5 have launched just once since. 84% of 30-day actives are on a build that cannot show the clock at all. The "Free is ending" email told people their 14 days start "right away".
3. **Activity has fallen off a cliff since 28 Oct.** 7 people were last seen on 28 Oct (verified) across 2.3.0, 2.3.4 and 2.3.5, spread through the day. Since then only 3–4 people have opened the app, all long-time power users. The email got 70 opens and 0 clicks. The cause is unproven. People on 2.3.4 stopped as well, and they don't receive 2.3.5 OTAs, so a broken OTA is unlikely.
4. **People don't log spending, and logging is the whole product.** 25 of 268 people have ever saved a real expense. **No deliberate expense has been saved in the last 7 days.** 18 of 61 attempts to log something were abandoned, 13 of them at the form. The three people who stay all use a bulk method (statement import or screenshot scan) and have a bank linked.
5. **Android push has never worked.** There are 0 Android push tokens ever (verified), against 79 iOS people. There is no `google-services.json` or `googleServicesFile` on origin/main (verified). Android registration fails with `push_no_fcm`. Fixing it needs a native build.

## What people do

| | Number |
|---|---|
| Monthly / weekly / average daily actives | 47 / 11 / 4.3 (zero days on 23 and 30 Oct) |
| Active on one day only (30d) | 49% of actives; median 2 sessions, 3.3 min screen time |
| Retention, pooled D1 / D7 / D14 | 32% / 7% / 2.5% |
| Ever logged a real expense | 25 of 268 |
| Logged ≥1 / ≥3 / ≥10 expenses (30d) | 9 / 6 / 3 people |
| How 255 rows were made (30d) | statement import 108 (1 person), scan 71 (3), typed 43 (8), subscription auto-posts 21, bank feed 0 |
| Have budgets | 114 people. Most recent sign-ups have 9–10, which looks like an onboarding default |
| Solon (text or voice), 30d | 16 people, 79 turns. 5 came back on a second day. Last real turn was 22 Oct |
| What they ask Solon | savings goals 20, "can I afford X" 15, nearby food 7, what can I spend 6, spending review 5 |
| Scanner, 30d | 5 people, 13 of 19 captures read. 112 rows saved by 4 people, 75 of them by one person |
| Paywall, 30d | 28 views by 17 people, none since 24 Oct. Student plan never shown |
| New payers since 1 Oct (proxy) | 0. 2 paid renewals; 3 promo comps expire 13–14 Nov |
| Unused | split bill 0, shopping lists 0, new bank connections 1 (all connections are manual), cut-feature routes 0 |
| Gone quiet (active 15–45d ago, not in 14d) | 50 people. 31 were active on one day only; 30 are on 2.3.0 or older |
| On old builds | 6 of 13 weekly actives and 17 of 24 fortnightly actives are pre-2.3.5, so they miss every 2.3.5 OTA fix |

## Where they get stuck

- **Onboarding (before 27 Oct): 54% never leave Welcome.** 63% reach the money step, 39% see the plan reveal, 22% finish. Finishers take about 4 minutes. The step from money to target date loses 7 of 19. The new bot onboarding has had only 2 real people, so we can't judge it yet.
- **Expense form:** 13 abandons at the form stage, and 7 of the 8 people who tried abandoned at least once.
- **Solon gives weak answers on little data.** 48% of turns ran with under 5 expenses logged. 33% of "can I afford" questions had no price. 44% of conversations are one message. A spending what-if got a "nearby cheap eats" card twice. Four replies dead-ended at "share your location".
- **Home:** 14 people rage-tapped `/`, and 11 tapped bare scroll space 138 times. The elements are unlabelled, so we can't say which.
- **Nudges don't bring people back.** 0 of 14 lifecycle pushes and 0 of 7 email nudges were followed by an app open within 24h. 36% of actives have push off.
- **Errors are not the problem.** There were 0 real-user Sentry errors in 14 days, 0 edge-function 5xx or timeouts in 7 days, and 19 of 25 expense journeys saved cleanly. Caveat: Sentry has *nothing* from 2.3.4 or 2.3.5, which may mean it isn't reporting from those builds.

## How we could help them (ranked)

| # | Action | Why (number) | Needs |
|---|---|---|---|
| 1 | Pull App Store Connect and Play Console downloads for 13 Oct – 2 Nov | 0 sign-ups since 21 Oct; installers 13 → 3/week. This shows whether traffic dropped or the store funnel broke | Owner, 5 min, read-only |
| 2 | Make the pilot reach people. Decide membership on the server at sign-in (or reload once after the OTA downloads), and fix the "starts right away" wording | 0 members; 4 of 4 eligible people stuck on the embedded bundle | Code + OTA; server change |
| 3 | Make bulk logging the first thing on an empty Home: "scan one screenshot" or "import a statement", and keep a draft on the expense form | 0 deliberate saves in 7 days; 18 of 61 attempts abandoned; every retained person uses a bulk method | Code + OTA |
| 4 | Prompt the people on old builds to update | 17 of 24 fortnightly actives are pre-2.3.5 and miss every fix | Existing update push/sheet |
| 5 | Shorten onboarding's front door: fix the Welcome screen and merge the money and date steps | 54% never leave Welcome; money to date loses 7 of 19 | Code + OTA |
| 6 | Give Solon a thin-data mode: lead with "log yesterday / scan one screenshot", show price chips for "can I afford", and state a range instead of guessing | 48% of turns on thin data; 33% of affordability asks have no price | gemini-proxy prompt + client |
| 7 | Add Android FCM (google-services.json plus FCM v1 key), and hide the Android notification prompt until it works | 0 Android push tokens ever | Native build |
| 8 | Fill the measurement gaps before the first lock lands: purchase started/failed/cancelled events, chat opened → first message, `ph-label` on Home cards, and a Sentry test event from a 2.3.5 device | We can't see purchase failures, why Solon stopped, Home rage-tap targets, or whether Sentry works | Code + OTA |
| 9 | Pause win-back pushes and emails until #3 lands, then ask for push permission after a first win | 0 of 21 nudges led to an app open | Config |

## Can't measure yet

- RevenueCat payers (all payer numbers are DB proxies)
- Store impressions and downloads
- The cause of the 28 Oct cliff
- Which OTA each person is running
- Crash-free rate (Sentry has no release health)
- Push open rates for most push types (no per-send log)
- Bank-link failures (all connections are manual)
