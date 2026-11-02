# Acquisition and onboarding — analyst write-up (2026-11-02)

Read-only. Supabase prod (SELECT) + PostHog 156279 (HogQL, windows <=10 days). Raw outputs: `.../scratchpad/behaviour/acquisition/` (onb2_*.json, persons_new*.json, android_devices.json, starters.json, supabase_raw_notes.txt, scripts an*.py). People are named by first 8 chars of id only.

## Filters used (everywhere)
- Supabase "real sign-up": auth.users, `not is_anonymous`, `not profiles.is_internal`, email not matching the internal regex (also excluded `@stashai.app`), full_name not "Alex Carter", every term coalesced.
- PostHog "real person": person not `is_internal=true`; geo not US-only (App Review / Play pre-launch); city not Harrow/Stanmore (owner); and NOT the 13 Android-11 "pre-launch-like" persons (see Surprises). Window starts 3 Oct 2026 (30 days) unless stated.
- PostHog identify test: a person counts as "identified/signed up" if it has a distinct_id that is not a UUIDv7 (i.e. an auth user id).

## 1. Sign-ups (Supabase, 3 Oct - 2 Nov)
- **12 real sign-ups in 30 days.** By week (Mon): w/c 28 Sep (3-4 Oct) 1, w/c 5 Oct 4, w/c 12 Oct 4, w/c 19 Oct 3, **w/c 26 Oct 0**. Previous 30 days (3 Sep - 2 Oct): 27 (largest week 24 on w/c 31 Aug, the promo week). 12-week table in the raw notes.
- By day (UTC): 4 Oct 1, 7 Oct 1, 8 Oct 2, 9 Oct 1, 13 Oct 3, 14 Oct 1, 20 Oct 1, 21 Oct 2. Every other day 0.
- **Last real sign-up: 21 Oct 11:41 UTC. Since 27 Oct: 0.** The only auth.users row created in that period (29 Oct 03:57) is `50e5d133`, a `@stashai.app` "Stash Business Demo" account (`is_business_demo`), 0 transactions, absent from PostHog. Excluded. No anonymous sessions since 6 Oct either.
- Platform: iOS 10, Android 2 (`7616c20e`, `2ba42f32`). Provider: Apple 7, Google 4, email 1. App version at sign-up: 2.3.0 x1, 2.3.2 x3, 2.3.3 x5 (incl. 1 Android), 2.3.4 x2, none on 2.3.5.
- Where (profile timezone / currency; no country column is reliable): Africa/* timezone 5 of 12 (Lagos; currencies NGN x3, AED x1, GBP x1), Europe/London 3, Istanbul 1, Brussels 1, Edmonton 1, New York 1. GBP currency 5 of 12. **At most 3 of 12 look like UK students** (London tz); the pilot gate (GBP + GBR storefront) would cover roughly those.
- Burst: 3 sign-ups 13 Oct between 18:40 and 19:52 UTC, all Lagos timezone (Apple/Google), all on 2.3.3.
- Attribution: `profiles.acquisition_*` is populated for only 17 of 288 non-internal profiles (first written 10 Oct): 16 "unknown", 1 `google_play`/play_install_referrer (low confidence). iOS has no install-source capture; the first-use "how did you hear" chip (`acquisition_source_answered`) fired once in 30 days (`friend`). **Attribution is effectively unmeasured.**
- Baseline context: 10 Oct baseline was ~5 sign-ups in two weeks; this month is 12 in 30 days, but it is falling: 4, 4, 3, 0.

## 2. Onboarding funnel (PostHog, real people who fired `onboarding_started`)
44 real starters, 3 Oct - 2 Nov. Flow versions seen: v8_swipe3 (the live default in 2.3.1-2.3.4 binaries) 25 people, v6_uk_spend 14 (older/Questions), v5_deferred_auth 2, **v9_vnext 2** (2.3.5, first real user 1 Nov). All earlier `v9_vnext` events are owner/Harrow devices (23 Oct onwards).

Pooled funnel, people who started before 27 Oct (n=41, any flow):
| Step | People | % of starters |
|---|---|---|
| Welcome viewed | 38 | 93% |
| Money step | 26 | 63% |
| Date step | 18 | 44% |
| Reveal (plan shown) | 16 | 39% |
| Save/sign-up screen | 13 | 32% |
| `sign_up` event | 7 | 17% (undercount, email path never fired it) |
| `onboarding_completed` | 9 | 22% |
| `activated` | 5 | 12% |
- **22 of 41 (54%) never got past the Welcome screen** (last step viewed = welcome or none). `onboarding_drop_off` (counted per backgrounding, 20 Oct - 2 Nov, real+owner mixed): welcome 35 events/26 people, save 11/2 people, reveal 6, money 6, date 4, swipe 4.
- Biggest later leak: Reveal -> Save (16 -> 13) is small; Save -> completed is 13 -> 9. Money -> Date loses 8 of 26.
- Swipe flow only (n=25): welcome 25, money 15, swipe 15, currency 15, date 9, reveal 9, save 7; completed 4 (16%), signed up 4.
- Time to finish (first `onboarding_started` to `onboarding_completed`): swipe flow 4.0, 4.0, 4.4 and 163 minutes (3 people finish in ~4 min); older flow 1.2, 2.5, 2.5, 20 min. Median ~4 min when people finish.
- By geography of starters: NG 20 (6 reached reveal, 3 completed, 10 bounced at welcome); GB 15 (6 reveal, 3 completed, 9 bounced at welcome).
- Supabase cross-check: of the 12 accounts, 10 have `has_completed_onboarding` (83%); 2 abandoned after creating the account (`5e6875d0`, `7616c20e`: no transactions, no budgets, no push token for the Android one).
- **Did the bot/vNext onboarding change completion? Cannot be measured.** Only 2 real people have run `v9_vnext` (`826b186d` iOS NG, reached the reveal then left; `18fcdac4` Android AE, left at step 1). Since 27 Oct there are 3 real starters in total (those two + `bdb79865`, TR on 2.3.3). The pre-27 Oct bounce at welcome is 54%; no comparison is possible. I did not verify whether the build the 2 people ran had `botOnboarding` on (separate flag from vNext).

## 3. Pilot enrollment and first 24h / 3 days
- **Enrolled in the 14-day pilot: 0.** `access_pilot_members` 0, `access_grants` 0, `access_admissions` 0, `profiles.access_pro_until` non-null 0. Config is live: enrollment/starts/enforcement true, eligible after 27 Oct 23:47 UTC, GBP + GBR only. There were simply no eligible new sign-ups (0 real since 21 Oct). I did not trace the enrollment code, so whether it would have fired for a qualifying sign-up is unverified.
- The 2.3.5 build has been live in the UK/NG App Store since 27 Oct 15:55 UTC (iTunes lookup), so the gate is not a store-availability problem.
- `include_existing_accounts=true` has also created no member/grant rows, so the existing-user 14-day clock is not visible in these tables (not my slice; flagging so the retention analyst does not look there).
- Substitute: first-day/3-day behaviour of the 12 sign-ups before the pilot (Supabase + PostHog by user id):
  - Logged >=1 non-sample expense within 24h: 10 of 12 (exactly 1 expense for 7, 2 for 2, 5 for 1). All were `manual` source. 2 had none (the two who abandoned).
  - Expenses after day 1: only 1 of 12 added more rows on a later day (`22f8cc57`: 1 extra day). 11 of 12 have <=2 expenses ever.
  - Budget set: 10 of 12 have 9-10 category budgets (written by onboarding), 2 have 0.
  - Scan: 1 used statement upload (`c09377ca`, statement_analysis in the first 72h). No receipt scans. AI calls (chat/Atlas/voice/statement) in first 72h: 6 of 12 (`2bbaa1bf` 26 AI calls).
  - Push token registered: 9 of 12.
  - Came back: any PostHog event on the calendar day after sign-up 4 of 12; within 3 days 5 of 12; **6 of 12 never returned after sign-up day**. Only 5 of 12 had 3+ separate active days in the month (max 5, `b44d76be`).

## 4. Installs that never signed up (PostHog)
- New PostHog persons since 3 Oct: 142. Excluded: US 55 (51 + 4 also Android-11), owner-geo 33, Android-11 pre-launch-like 12, internal-flagged 1. **41 real new people, 8 identified, 33 (80%) never identified.** By country of the 33: Nigeria 17, UK 11, Canada 2, Turkey 2, UAE 1.
- Using `Application Installed` (37 real installers excluding pre-launch-like): 11 identified, **26 never signed up (70%)**. Installers by country: NG 18, GB 11, TR 4, AE 2, BE 1, CA 1. Weekly installers (partial first week): 9 (3-5 Oct), 13 (w/c 5 Oct), 5, 7, **3 (w/c 26 Oct)**. Of the 37, 33 started onboarding and 13 reached the reveal.
- Per country: NG 18 installed, 3 identified (17%); GB 11 installed, 4 identified (36%).
- Since 27 Oct: only 3 real new persons (1 Nov iOS NG Abuja 2.3.5, 1 Nov Android AE 2.3.5, 28 Oct TR 2.3.3), none identified. Zero real UK new persons in 6 days.
- Not measurable: App Store / Play download counts, impressions, product-page conversion (needs ASC / Play Console; no access). PostHog `Application Installed` also depends on first launch and analytics opt-in, so true installs are higher.

## 5. Surprises / data caveats
1. **New real user flow has dried up**: 0 real UK/any sign-ups, 3 real new PostHog persons, 6 days after the 27 Oct pilot went live. Weekly real installers dropped 13 -> 5 -> 7 -> 3.
2. **Nigeria is the largest install geography** (NG 18 of 37 installers; 17 of the 33 anonymous people) in a UK student app; 5 of 12 sign-ups carry an Africa timezone. UK is the pilot/offer market, so most acquired traffic cannot see the pilot (GBP + GBR gate).
3. **Android Play pre-launch-like traffic**: 12 persons on Android 11 builds 24 and 27 (25-28 Oct, ~07:00 UTC bursts, identical 16-event scripts, rotating cities/timezones; one with 1,330 events). I excluded them as probable automated testing (inference, not proven). If included, "Android installs" and "welcome bounces" would look worse. Real Android 2.3.5 so far: 1 person.
4. Bounce at Welcome (54%) is the dominant leak, but it includes many 5-event sessions from Abuja devices that look like install-and-leave; some could still be automated or one-off.
5. Version stuck: sign-ups arrive on 2.3.0-2.3.4; none have signed up on 2.3.5, so no real person has met the vNext/bot onboarding or the pilot. Of 288 non-internal profiles only 7 report 2.3.5.
6. PostHog `sign_up` undercounts (7 vs 10 completed onboardings) because the email path does not fire it consistently.
7. Mismatch: PostHog identified real new persons (8) vs Supabase real sign-ups (12); some sign-ups have no `onboarding_started` event (analytics opt-out or older binaries).

## What this tells us
- Acquisition, not onboarding, is the bottleneck right now: 0 new real accounts in 12 days and 3 real new installs in 6 days. With so few starters (44 in a month) no onboarding conclusion about the bot flow is statistically meaningful.
- Of the few that do arrive, ~54% leave on the first screen and ~78% never finish, but those who finish do so in ~4 minutes and 83% of accounts reach a budget + first expense. After that 50% never come back.
- The traffic that exists is not the traffic the pilot and pricing are built for (Nigeria ~half of installers; ~3 of 12 sign-ups UK).

## What we could do to help these users (ranked, each tied to a number)
1. **Find out where UK installs went**: pull App Store Connect / Play Console impressions->downloads for 20 Oct - 2 Nov. PostHog shows 3 real installers in the week of 26 Oct vs 13 in the week of 5 Oct; without store numbers we cannot tell a traffic drop from tracking loss. (Cheap, unblocks everything.)
2. **Cut the Welcome screen leak**: 22 of 41 starters (54%) never leave Welcome. Show value on screen 1 (the plan number, or one question) and test it on the live default flow. Needs enough traffic; pair with #1.
3. **Make the day-0 expense the start of a habit**: 6 of 12 sign-ups never return and 11 of 12 log <=2 expenses ever. Ask for the next-day reminder permission and schedule a day-1 nudge at the time they logged their first expense (9 of 12 already have a push token).
4. **Decide what to do with Nigerian and other non-UK installers**: NG is 18 of 37 installers but converts 17% (3 of 18) to accounts vs 36% for UK, and they never see the pilot. Either geo-target UK acquisition channels or give non-GBP users a clear local-currency path.
5. **Fix attribution before spending on channels**: 271 of 288 profiles have no source and the in-app "how did you hear" chip fired once in 30 days. Make the source question part of the account step (one tap) so TikTok/Instagram/friend can be compared once traffic returns.
6. **Fix measurement**: fire `sign_up` on the email onboarding path (PostHog 7 vs 10 completions), and tag Play pre-launch devices as internal so Android numbers are readable.
7. Re-run this analysis once there are >=30 real starters on `v9_vnext` before judging the bot onboarding.
