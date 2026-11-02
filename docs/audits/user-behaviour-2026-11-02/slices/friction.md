# FRICTION: where real people hit errors, dead ends and slow spots (2 Nov 2026)

Read-only analysis. Sources: Sentry (astra-ai-t0 / react-native-ga), Supabase prod `inilmwnucqhxdnznlidt` (edge, auth, postgres tables), PostHog 156279. Raw outputs and the exact query scripts (`ph.py` holds the filter definition) are in `scratchpad/behaviour/friction/`. Edge/Sentry raw: `raw_sentry.txt`, `raw_edge_functions.txt`.

## 0. Read this first: the sample is tiny and partly contaminated

- Real accounts: **273** (314 auth users, minus 20 anonymous, minus 21 internal/test by `is_internal`, the email regex and persona "Alex Carter"). Real sign-ups per week: 4 (w/c 12 Oct), 3 (19 Oct), 1 (26 Oct).
- PostHog raw people (14 days): **85**. After my exclusions: **34** people / 86 sessions (14d), **110** people / 296 sessions (30d). So every rate below is "n of a few dozen". Treat percentages as direction, not measurement.
- Exclusions applied to all PostHog numbers: the 41 internal/anonymous ids as distinct_id; any session containing an event from those ids (this catches their pre-login device ids); geo city Harrow/Stanmore/Cupertino and country US (owner, App Review, Google/Apple test devices); `$is_emulator`; owner iOS test onboarding on 27 Oct 19:55-23:30 UTC (auth log shows his logout at 20:04:41 and a `+stashtest1` sign-up at 22:46).
- **Automation cluster found:** an internal test account (prefix `647b28e0`) was signed in on 10 Android devices in Lincoln/Lewisham/Abuja on 25 Oct 06:58-07:32 UTC, and the same pattern (Android, 1 welcome view then gone in 30-50 s, or a metronomic login to forgot-password ping-pong with taps every ~1.7 s) repeats on 26 Oct and 28 Oct, 06:30-08:30 UTC. That is ~14 "people" of scripted Android traffic (Play pre-launch / store-test style), and it also produced every `push_no_fcm` event after 24 Oct. I excluded it by day+hour+Android. Anyone counting "Android users in Nigeria/UK" from raw PostHog is counting this.
- Heavy-use iOS people in TR/EG/NG (Istanbul 3, Cairo 1, Abuja 4) are kept as real; there is no way to prove it either way.
- Not measurable at all: crash-free users/sessions (Sentry release health returns nothing, no tracing), client-side purchase start/fail (no such events), bank-link failures (no real account has a TrueLayer/EB link, all 13 connections are `manual`), PostHog `$exception` (none captured).

## 1. Sentry, last 14 days

| Issue | Users | Events | Level | Platform | Release | First / last | Verdict |
|---|---|---|---|---|---|---|---|
| GA-8 `Cannot read property 'supabase' of undefined` | 1 | 35 | error (handled) | iOS | 2.2.5+130 | 1 Nov 19:26 / 19:27 | Developer build, not a user |
| GA-9 `Missing EXPO_PUBLIC_SUPABASE_ANON_KEY ... git worktree` | 1 | 6 | **fatal**, unhandled | iOS | 2.2.5+130 | same | Developer build; the message itself names the worktree |
| GA-2 `[envCheck] Missing REQUIRED environment variables` | 1 | 5 | error | iOS | 2.2.5+130 | same | Same event burst |

- **Real-user error events in the last 14 days: zero.** All 46 events are one id, release 2.2.5+130 (a build from before the Sentry simulator-tagging fix, device model empty), tagged `production`, 45 seconds long, on 1 Nov evening. Not counted as users.
- Nothing at all is recorded for 2.3.4, 2.3.5 or the OTAs (b1a469d4 iOS, d3c8c68d Android). **I cannot tell "healthy" from "not reporting"**: there are no spans, no release-health sessions, and the last real-user event was 16 Oct. A single deliberate test event from a 2.3.5 device (`lib/sentryDebug.ts` has `verifySentryNow`) would settle it.
- Last 30-90 days for context (people, events): GA-F SecureStore `getValueWithKeyAsync` failed on 2.3.1+143, **7 people / 53 events in 6.5 hours on 5 Oct** (ignored in Sentry, never seen since); GA-M iOS native crash `EXC_BAD_ACCESS` in `RuntimeScheduler_Modern::updateRendering` on 2.3.3+145, iPhone18,1 / iOS 27.0.1, background, 1 person, 16 Oct (unresolved); GA-G Android `non-2xx` in `mapProxyHttpError` (2 people, 5-9 Oct, unresolved); GA-J the Android `crypto.getRandomValues` onboarding crash, 1 person, 6 Oct, resolved (not seen in the 14d window).
- Still happening after the latest OTAs? Nothing is recorded after 16 Oct apart from the dev build.

## 2. Edge functions, 26 Oct 12:00 to 2 Nov 12:00 UTC (7 daily windows)

- **No 5xx anywhere and no timeouts** (slowest user-facing call 6.6 s; Gemini budget is 25 s, vision 55 s).
- gemini-proxy: 51 calls = 43 x 200, **6 x 401, 2 x 402**, 0 x 5xx. The 6 x 401 (5 on 26 Oct, 1 on 2 Nov) log "invalid claim: missing sub claim": the anon key was sent as a user token, i.e. a signed-out call got through to the proxy. The 2 x 402 are quota/Pro gates (26 Oct). Median traffic is 1-4 calls per day outside 26-28 Oct; the AI features are barely used.
- sync-entitlement: 172 calls, all 200, max 1.2 s. revenuecat-webhook: 4 calls, all 200, max 3.8 s. truelayer: 1 cron 200, 1 x 401 `truelayer-sync` (31 Oct 22:20, same missing-sub-claim cause).
- **net-worth: 12 x 402 "Pro subscription required" on 27-28 Oct** (last 28 Oct 21:55 UTC), none since. Free people were opening a Pro-gated screen and getting an error response; the feature cut on 28 Oct stopped it.
- Other non-200 are operator/admin invocations, not users: free-ending-email 2 x 401, promo-announce / review-ask / tips-announce 4 x 401, giveaway 3 x 401 (all callers without the secret), splitbill-create 1 x 400 and whisper-stt 1 x 400 (26 Oct, one each, reason not logged), stash-bot-mind 1 x 409 (31 Oct).
- Invisible side effect: on 28 Oct 00:16 an email send succeeded but its log row hit `lifecycle_messages_user_id_fkey` (same minute as a test-account deletion). Harmless to users.
- What reaches users from this list: the 402 on net-worth (an error screen for free people on 27-28 Oct) and, in principle, the 401s on the AI proxy (a signed-out call that should be blocked client-side). That is all.
- Cron health: 8 `cron_failure` ops alerts since 11 Oct (latest 1 Nov); `cron_sql_failures` empty for the last 14 days.

## 3. PostHog, last 14 days (clean = 34 people, 86 sessions)

**Rage taps** (3+ taps on the same screen+element within 2 s, per person): home `/` 60 bursts by **14 people**, `/stash` 28 by 3 (the pet, mostly intended tapping), `/onboarding` 16 by 6, `/goals/:id` 5 by 2, `/connected-accounts` 4 by 2, `/login` 5 by 1. Almost all are **unlabelled** (the element resolves to `View`, `Text` or `ScrollView`, no `ph-label`): home 296 View + 159 Text + 138 ScrollView taps in 14 days. The 138 taps (11 people) whose target is the bare home ScrollView landed on nothing tappable: these are the best "dead tap" proxy we have. I cannot say which card they were aiming at, because those elements carry no label and no text. Labelled rage: only single bursts (`home.balance-card`, `home.pots-card`, `expense.account-row`, `onboarding.swipe-no`).

**Exit ratio** (share of sessions ending on a screen / share of views): `/assistant/atlas` 2.9 (3 views, 2 people), `/stash` 1.7, `/onboarding` 1.6 (33 views, 14 people, 12 sessions ended), `/` 1.3 (62% of all session ends, 170 views). Home is where sessions normally end; `/onboarding` and the Atlas assistant are the screens people leave from disproportionately. `/chat` 0.29, `/profile` 0.2, `/goals` 0.19 are not exit points.

**Quick bounces** (`screen_time`): `/goals` median 1.5 s and 73% of views under 3 s (22 views, 8 people), `/chat` median 1.8 s, 67% under 3 s (15 views, 5 people, max 4 s). These screens are opened and left at once: either a redirect/empty state with nothing to do, or a tab people pass through. No slow-load outliers: no screen_time over 300 s, longest 218 s on `/onboarding`. There is no load-time event, so slowness is not measurable beyond this.

**Error/empty events** (clean, 14d): `onboarding_drop_off` (see caveat below), `statement_scan_failed` 2 events / 1 person (21 Oct: `PRO_REQUIRED` and `unknown`), `receipt_scan` capture results 2 `error` + 1 `blocked` / 1 person, `coach_empty_prompt_tapped` 10 / 5 people (14-16 Oct, the empty coach screen chips), `chat_retry_tapped` 4 / 1 person (11 Oct). `push_token_register_failed`: 11 events / 1 person on 7 Oct (the rest of the 70 raw events are the Android automation).

**Failed flows**
- Add expense: 25 journeys, 19 saved (76%), 6 abandoned (all closed within ~3-9 s from the empty form or the picker), **0 journeys with an error, 0 with save retries**. The core logging path works. Only ~6 people used it.
- Scan: 14 `screenshot_scan` results (12 rows returned in ~7 s average, 14 s worst), 2 cancelled at the picker; receipt scan 1 rows / 2 error / 1 blocked / 1 cancelled. Statement scan: 11 starts by 4 people in 30 days, 2 failures by 1 person.
- Onboarding (30d, clean): 45 started, 20 saw the reveal (44%), 16 saw the sign-up prompt (36%), **12 signed up (27%)**, 11 reached first home visit. Swipe flow (v8_swipe3, 27 people): welcome 27, swipe 21, currency 20, money 19, **date 12**, reveal 11, save 9. The biggest single step loss is money to date (19 to 12). The 2.3.5 `vnext` flow (live since 27 Oct) has only 2 people in 30 days, so there is no signal yet. Median time on `/onboarding` before backgrounding is 30 s.
- Purchase: 16 people saw the paywall in 30 days, 0 started a subscription in the clean set, and there is no purchase-attempt or purchase-failed event, so I cannot separate "didn't want it" from "couldn't buy". Not measurable.
- Bank link: not measurable (no real link exists).

**Caveat on `onboarding_drop_off`:** it fires on any app background during onboarding (`PlanOnboardingFlow.tsx` AppState listener), so it counts a pause as a drop. Welcome shows 5 people "dropped" of 11, the others only backgrounded.

## 4. "Hit an error, then left" (30 days)

Of 109 clean people with a session in the last 30 days: 93 not seen for over 7 days, 11 for 3-7 days, 5 active in the last 3 days. Error events in a person's **last** session (push failure, scan failure, capture error/blocked, chat retry, expense journey error, analytics delivery issue): **2 people** (both `push_token_register_failed` on 7 Oct, which the person never sees). Nobody left directly after a visible error or crash. The real loss is silent:
- 67 of the 93 who left had exactly one session. Of those: 44 got into the app (median 48 s, 26 of them saw 2 screens or fewer), 19 opened and left at once (median 12 s, 2 screens or fewer), 4 stopped on login/forgot-password (median 34 s), 4 stopped inside onboarding (steps welcome, currency, date, save).
- So the 30-day cost is not errors. It is people who open the app once and never return, and the main visible place they leave is onboarding.
- Sentry adds none (no real-user error in 14 days).

## 5. Auth friction

- Logins/sign-ups are rare: 2 `sign_in`, 3 `sign_up` in 14 days (clean). Real accounts created: 4 / 3 / 1 per week. 8 of the 12 real accounts created since 5 Oct (Apple/Google/email mix) show no `last_active_at` beyond their first day; none had an unconfirmed email.
- Auth logs 26 Oct to 2 Nov: GET `/auth/v1/user` **403 x10** (`bad_jwt` "missing sub claim" = anon key used as a user token; `user_not_found`), POST `/logout` 403 x2 (session or user already gone), `/token` **429 x1** on a refresh-token grant (28 Oct 07:01 UTC, inside the automation window), `/signup` **422 x1** "Password is known to be weak and easy to guess" (27 Oct 21:22 UTC, the owner's test sign-up the same evening). No failed OTP/email-code, no failed password login, no password-reset errors in the log window.
- Sign-up attempts with no account created: not measurable from auth logs (they only show the one 422). From PostHog, 3 clean people reached `/login` or `/forgot-password` in 14 days; one (UK, app 2.1.7) tapped inside the login form 29 times and reached the dashboard; two never signed in.
- The scripted Android ping-pong between `/login` and `/forgot-password` is automation, not a real loop; but it does show nothing blocks or rate-limits that ping-pong.

## What this tells us

1. **The app has almost no visible errors, and almost no users to have them.** 5xx = 0, timeouts = 0, Sentry real-user errors in 14 days = 0, expense saves 100% error-free. The earlier problem classes (402 quotas, Gemini timeouts, bank writes, crypto.getRandomValues) are not appearing in this window.
2. **The big friction is not a bug. It is onboarding and a single visit.** 73% of people who start onboarding (45 to 12) never create an account; 67 of 93 people gone in 30 days never opened the app twice. This is worth far more than any error fix.
3. **Android push cannot work.** 0 of 66 real push tokens are Android, and Android registration fails with `push_no_fcm`; `app.json` / `app.config.js` on origin/main reference no `googleServicesFile`. Any real Android person gets no reminders, win-back or daily push.
4. **Home has dead and rage taps we can't name.** 14 of the 34 clean people produced rage bursts on `/`; 11 tapped bare ScrollView space 138 times. Unlabelled elements make this unfixable until labelled.
5. **Observability is the real hole.** Sentry shows nothing from any 2.3.4/2.3.5 device and has no release health, so we have no crash-free rate and cannot tell silent from healthy. PostHog's `onboarding_drop_off` over-counts, and there is no purchase-attempt event.
6. **Signed-out calls reach the server.** 6 x 401 gemini-proxy, 1 x 401 truelayer-sync, 10 x 403 on auth `/user` all say "missing sub claim". Small, but it is a client path that should never fire.
7. **Test traffic is polluting product analytics** (the Android 06:30-08:30 cluster and the Harrow/Cupertino/US devices). The other four analysts need this filter or their Android and Nigeria numbers are wrong.

## What we could do to help these users (ranked by people affected)

1. **Onboarding leak: 33 of 45 starters in 30 days.** Highest value. (a) Watch the 2.3.5 `vnext` flow: only 2 people so far, so first collect ~30 starters before judging. (b) In the swipe flow the money to date step loses 7 of 19: look at `components/onboarding/plan/screens/DateToReachScreen.tsx` and the money step (`MoneyTodayScreen.tsx`) for a field people can't fill or a unclear question (cause not visible in the data). (c) Make drop-off measurable: change the `AppState` listener in `components/onboarding/plan/PlanOnboardingFlow.tsx` (around line 490) so it records "returned" vs "never came back", or add a step-level `exited` on unmount. Also add a recoverable "pick up where you left off" on cold start; 4 people stopped mid-onboarding and never returned.
2. **One-visit churn: 67 of 93 people gone.** 19 opened and left within ~12 s on 2 screens or fewer. Cheapest lever is the first 10 seconds after the first home visit: a single obvious action. `/goals` and `/chat` (73% / 67% under 3 s) look like pass-through or empty states: check `app/(tabs)/goals/index.tsx` and the chat screen for a first-run empty state with one primary button. The coach empty chips (`coach_empty_prompt_tapped`, 10 taps / 5 people) suggest people reach an empty coach and try suggestions.
3. **Android push (every real Android user).** Ship `google-services.json` via EAS and set `android.googleServicesFile` in `app.config.js`, add FCM v1 credentials to Expo. Needs a native build, an OTA won't fix it. Failure surfaces in `lib/notificationService.ts` `registerPushToken`, classified in `lib/analyticsPolicy.ts` as `push_no_fcm`. While it's broken, suppress the notification pre-prompt on Android so people aren't asked for a permission that can't pay off.
4. **Home dead/rage taps (14 people).** Add `ph-label`s (or `accessibilityLabel`s) to every home card and every non-button `Pressable`/`View` in the dashboard so the next rage-tap query names the element; consider making cards that look tappable actually respond. Start with `DashboardScreen` (the ScrollView child list shown in the autocapture chain).
5. **Signed-out calls (≈17 events/7 days).** In `invokeAuthedFunction` (used by `lib/gemini_v2.ts`) refuse to call when `getSession()` has no user, instead of sending the anon key. Cuts the 401s and the auth `/user` 403s.
6. **Net-worth 402 (12 events, 27-28 Oct).** Already stopped by the 28 Oct cut; confirm no remaining entry points still call `net-worth` for free people (grep `net-worth` invocations).
7. **Observability (fixes the blind spot for everyone else).** Fire one `verifySentryNow` test event from a 2.3.5 device and confirm it lands; enable Sentry release health/session tracking so crash-free users exists; add a `purchase_started` / `purchase_failed` PostHog event around the RevenueCat purchase call; capture caught exceptions to PostHog `$exception` or keep Sentry as the only source; tag test/automation sessions (`is_internal`-style super-property) so analytics can exclude them without guesswork.
8. **Low priority:** ignore GA-8/9/2 (dev build); keep GA-F (SecureStore read failure, 7 people in one afternoon on 5 Oct) in mind if it recurs; GA-M native crash only once.

## Method notes
- Windows: edge/auth logs 26 Oct 12:00 to 2 Nov 12:00 UTC in 24h chunks (the log tool's max); PostHog 14/30 days from 2 Nov; one query = one person (person_id) unless stated.
- Rage taps: a burst is 3+ taps on the same screen+element by the same person within 2 s (same definition as `scripts/posthog/launchQueries.cjs`); element = `ph-label` if sent, else first component name in the chain.
- Exit ratio: share of sessions whose last `$screen` is X / share of all `$screen` views that are X.
- Raw JSON next to this file include some earlier unfiltered runs (e.g. `geo_ver.json`); the `out_run*.txt` files and `ph.py` are the final, filtered set.
