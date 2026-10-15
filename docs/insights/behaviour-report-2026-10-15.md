# STASH AI user behaviour report — 15 Oct 2026

**Purpose:** hand-off for a planning session (Opus) to decide what to work on next.
**Source:** PostHog project 156279 (eu.posthog.com), pulled 15 Oct 2026 with the read-only weekly digest (`scripts/posthog/digest.mjs` in `STASH_AI-monitoring`, queries in `launchQueries.cjs`). Raw rows were also dumped for this report.
**Population:** real people only. Internal/test accounts are excluded via the `is_internal` person flag. "Small sample" = fewer than 10 people behind a number.
**Not checked:** Supabase, RevenueCat, Sentry, store reviews. This is behaviour only, not revenue or crash truth. Do not quote figures here as revenue.

> Windows differ by table: headline/sessions = last 7 days vs the 7 before; top screens/events = last 14 days vs the 14 before; feature reach, onboarding and exits = 30 days; week-one return lift = cohort of 193 new people.

> **Read §0 first.** A planning pass on 15 Oct re-queried PostHog and found that store test devices (App Review and Play pre-launch) and the onboarding-lab web testers are counted as real people. Removing them changes several headline findings below. §0.3 replaces the work list in §10. The digest now removes them too (§0.4).

---

## 0. Planner's verification pass (15 Oct 2026)

Read-only HogQL against PostHog 156279 on 15 Oct, using the same `is_internal` exclusion as the digest, app events only (`$lib = posthog-react-native`). Code was read at `origin/main` 22ad40a7. Queries are in the appendix at the end of this file.

### 0.1 Corrections to the report

**1. Test devices are inflating the counts.** Most US entrants are never identified and arrive in bursts on release days. For example, 6 US people started onboarding on 2.3.3 between 16:15 and 19:26 UTC on 9 Oct, the day the build went to review. That matches the 11 Oct audit, which said Play alpha 2.3.2 showed 7 non-internal persons, all US (`docs/metrics/behaviour/06-improvement-backlog.md`, items G1 and H7). The `is_internal` flag does not catch these devices.

Weekly active people, on the digest's definition of "active" (custom events and screen views), before and after the §0.4 cleanup:

| Weekly active people | UK before → after | Nigeria | US before → after | Other before → after |
|---|---|---|---|---|
| This week | 25 → 17 | 18 | 8 → 1 | 6 |
| 1 week ago | 40 → 30 | 18 → 17 | **26 → 3** | 8 |
| 2 weeks ago | **41 → 10** | 17 → 9 | 12 → 2 | 21 → 4 |
| 3 weeks ago | 20 | 21 | 17 → 3 | 19 |

- **The drop is smaller but real.** All real people: 42 this week against 58 the week before (-28%), not 57 against 93 (-39%). Most of the gap was test devices in the earlier week.
- **The UK trend is noisy.** Real UK app people over the four weeks read 20, 10, 30, 17. Two weeks ago looked like 41 only because the onboarding-lab web testers (UK, 24 Sep–8 Oct) were counted as app users.
- **Nigeria is between a third and 40% of real weekly activity** (17–18 people a week) and has the best return rate (see point 4). The report never mentions it. Its source is unknown, and it matters for a GBP-priced UK student plan.

**2. Onboarding is not the biggest leak for real people.** The welcome → swipe drop in the current flow (v8_swipe3) is almost entirely US devices:

| v8_swipe3, 30 days | Entrants | welcome | swipe | money | save |
|---|---|---|---|---|---|
| GB | 21 | 19 | 15 | 15 | 13 |
| Nigeria | 13 | 10 | 7 | 6 | 3 |
| US | 15 | 15 | **1** | 0 | 0 |

UK people go from welcome to save at 68% (13 of 19). Do not redesign the swipe step on this data.

**3. "14% onboarding completion" undercounts.** Of the 28 non-US people who reached the save step, 19 reached the dashboard within a day, but only 11 fired `onboarding_completed`. The other 70+ entrants in the denominator are US devices, old 2.2.6 builds (v5_deferred_auth, or no flow version at all) and resumed drafts. Note: v6_uk_spend is not a live arm. Swipe is the default for fresh drafts (`components/onboarding/plan/PlanOnboardingFlow.tsx:5`), so v6 traffic comes from older builds and resumed drafts, and it will fade without action.

**4. Retention really is the problem, above all in the UK.** On the cleaned population the digest's baseline rises from 9.3% (194 people) to 18% (100 people), because test devices and lab testers never return. By region, for people new 14–60 days ago (the digest's cohort):

| Region | New people | Back in days 7–14 | Back in days 7–30 |
|---|---|---|---|
| UK | 41 | **1** | 6 (15%) |
| Nigeria | 34 | 3 | 7 (21%) |
| Other | 23 | 0 | 4 (17%) |
| US | 2 | 0 | 1 |

Only 1 new UK person in 41 came back during their second week.

**The week-one "lift" figures in §5 shrink to 1.4–1.6x.** The return rates of feature users do not change (budgets still 25.5%, nudges 27.3%, Atlas chat 28.6%, goals 28.0%), because those people were real already. Only the baseline was polluted. Against 18%, no feature with 20 or more users clears 2x. Coach shows 2.8x, but on 16 people. Scanner users came back less than average (8.3% of 12 people).

**5. The "unlabelled control" on Home is not a control.** Its tap path ends at `DashboardScreen` (via `BottomSheetModalProviderWrapper < PortalProvider`) with no pressable in between: 280 taps from 20 people in 14 days. People are tapping dashboard cards or text that do not respond. That fits the 29 Sep finding, and tap labels cannot name it because only pressables carry labels. Find it on a device: tap every dashboard card and list the ones that look tappable but do nothing.

**6. The feature tour repeat taps have a clear cause.** 109 taps from 13 people land on the slide area (`Animated-View < FeatureTourModal`), not on a button. The tour has a stories-style segmented progress bar (`components/FeatureTourModal.tsx:422`), but the slides only move by swipe or the Next button. People tap the picture to advance and nothing happens. Of 9 people shown the tour in 30 days, 4 completed it, 3 skipped and 4 were interrupted.

**7. Minor points.**
- `GoalDetailDispatcher` taps are background taps on `PersonalGoalDetailScreen` by 4 people. Too small to act on.
- `lab_session_started` comes from the separate onboarding-lab web prototype (`../stash-onboarding-lab`), not the app. Its fall from 59 to 13 people means the lab test is winding down. Lab persons share the PostHog project and count toward "30-day active" (the 11 Oct audit found 72 of 275).
- The measurement v1 instrumentation (84e8ce87, schema 2) is in the iOS OTA chain (287dc5bb) but not in the Android chain (77f6963d). Android has no newer tap labels or schema-2 events yet.
- `$os` is null on most events, so platform cannot be split with that property.

### 0.2 What this changes

- **Highest-value problem:** new UK people almost never come back (1 of 41 in their second week, 6 of 41 by day 30). That is the north-star blocker, not onboarding.
- **Measurement:** before the §0.4 cleanup, every weekly digest showed false drops and false funnel leaks around releases.
- **Cheap UX fixes exist:** tap-to-advance on the tour, and dashboard cards that invite taps but do nothing.

### 0.3 Revised work list (replaces §10)

| # | Work | Why | Type | First step |
|---|---|---|---|---|
| 1 | **Exclude test devices from all reporting** | Every headline above moved once they were removed | Script change (done for the digest, §0.4); dashboards pending | Done 16 Oct: the digest and the launch dashboard tiles. The 11 Oct G1 filter alone would not work (see §0.4). |
| 2 | **Week-one return for new UK people** | 1 of 41 back in week 2; this is the north-star blocker | Product experiment (OTA) | Write one brief: in the first session, steer people to set one budget or one nudge (the best repeat use, and about 1.5x return). Success = UK day 7–30 return above 30% on the next 40 new UK people. The link is weak and correlation-based, so it is a test, not a fix. |
| 3 | **Tour tap-to-advance** | 13 people tapping a slide that ignores them | JS fix (OTA) | In `FeatureTourModal`, tapping the right part of a slide goes to the next slide and the left part goes back, matching the stories pattern the progress bar already suggests. |
| 4 | **Dashboard cards that look tappable but do nothing** | 280 taps from 20 people | Device review, then JS fix (OTA) | On a spare simulator, tap every Home card and list the dead ones. Either make each one open its detail screen or remove the tappable look (`docs/design/PRINCIPLES.md`: tappable things look tappable). |
| 5 | **Find out where Nigeria comes from** | A third to 40% of real activity and the best retention | Owner question | Ask: is there a Nigerian creator, campus or ad? Is NG a target market at GBP prices? It changes how to read every number here. |
| 6 | **Make `onboarding_completed` trustworthy** | Fires for 11 of 19 people who reach the dashboard | JS fix (OTA) | Find which path into the dashboard skips the event (sign-in to an existing account is the likely one) and either fire it there or report "reached dashboard" as the funnel end. |
| 7 | **Ship measurement v1 to Android** | Android has no schema-2 events or tap labels | OTA (Android) | Include 84e8ce87's analytics changes in the next Android OTA, which must descend from 77f6963d. |

Dropped from the original list: the welcome → swipe redesign (test-device artefact), the `GoalDetailDispatcher` investigation (4 people) and "retire older flow versions" (already happening by default). Scanner and referral reach (original item 5) and the low-reach features (item 7) stand, but should be re-pulled with the cleaned digest.

### 0.4 Digest cleanup (done 15 Oct, branch `feat/digest-test-device-filter`)

`scripts/posthog/digest.mjs` now counts only:

- **App events.** Drops the onboarding-lab web prototype, which shares the project.
- **Production builds.** Drops events stamped `development` or emulator. About 11 development-simulator people were not flagged internal.
- **Non-internal people**, as before.
- **People who are not store test devices.** A store test device is a person whose app events all come from US IP addresses, who was active on a single day, and who never signed in (no `$identify` and no `$set`). That matched 88 persons in 180 days: 66 on Android builds 15–21 and 22 on iOS builds 140–145. A US person who signs in or returns on a second day always counts.

The headline now adds a region line (UK / Nigeria / US / other, week over week) and the number of test devices left out. The 11 Oct G1 filter (`app_environment = production AND $is_emulator != true`) could not do this alone: those properties arrive with the schema-2 bundle, which reached iOS users on 15 Oct and is not on Android yet, so they are empty on nearly every event. The rule reads event GeoIP, so it stops matching if GeoIP is dropped at ingestion (11 Oct backlog item A5). The launch dashboard (982022) was switched to the same population with `setup.mjs --apply` on 16 Oct; the other dashboards still filter on `is_internal` only.

---

## 1. Executive summary

1. **Fewer people are showing up.** 57 active people in the last 7 days, versus 93 the week before (-39%). Sessions are down 25% (120 vs 160). The 30-day active count is 281.
2. **Those who show up are slightly more engaged.** 2.11 sessions per person (up from 1.82) and a 1.08-minute median session (up from 0.71).
3. **Onboarding is the biggest leak.** Only 18 people finished onboarding in 30 days, which is 14% of those who entered it. `/onboarding` is also the largest time sink (32% of all time in the app) and where 45% of all sessions end.
4. **Retention is the core problem.** Only 9.3% of new people came back after their first week (193 measured). The dashboard is the most used feature, but 79% of its users only used it on one day.
5. **Some tap targets look broken.** Several controls get rapid repeat taps, which usually means something looks tappable and does nothing or responds slowly. The worst is an unlabelled control on Home (570 taps, 23 people).
6. **A few week-one habits are strongly associated with coming back** (budgets, nudges, goals, Atlas chat, friends/challenges, roast). These are correlations, not proof of cause.
7. **Most secondary features have almost no reach.** 23 features reached under 5% of active people in 30 days, and 10 reached nobody.

---

## 2. Headline numbers

| Period | Active people | Sessions | Sessions per person | Median session |
|---|---|---|---|---|
| Last 7 days | 57 | 120 | 2.11 | 1.08 min |
| 7–14 days ago | 88 | 160 | 1.82 | 0.71 min |
| 14–21 days ago | 83 | 102 | 1.23 | 0.98 min |
| 21–28 days ago | 76 | 147 | 1.93 | 0.82 min |

- 30-day active people: **281**.
- The digest headline compares 57 against 93, while the session table shows 88 for the prior week. The two queries use slightly different definitions of "active". Both show a drop of roughly 35–39%, so treat the size as soft.
- This week is the lowest of the four weeks. Two weeks ago was the previous low.

---

## 3. What people are doing

### 3.1 Most visited screens (14 days, vs the 14 days before)

| Screen | People | Views | Change in people |
|---|---|---|---|
| Home `/` | 106 | 511 | +27 (+34%) |
| `/onboarding` | 95 | 216 | +40 (+73%) |
| `/login` | 26 | 61 | +6 (+30%) |
| `/chat` | 25 | 150 | +3 |
| `/profile` | 22 | 148 | +1 |
| `/goals` | 19 | 149 | -2 |
| `/assistant/atlas` | 16 | 63 | +4 (+33%) |
| `/friends` | 11 | 18 | **-10 (-48%)** |
| `/goals/new` | 8 | 23 | +4 |
| `/profile/income` | 8 | 23 | -1 |
| `/goals/:id` | 7 | 54 | +2 |
| `/shopping-lists` | 7 | 12 | +5 (new) |

Onboarding is the second most visited screen, which suggests most visitors are new or lapsed people entering the app rather than established users.

### 3.2 Where the time goes (total minutes)

| Screen | Total min | Share | Median per view |
|---|---|---|---|
| `/onboarding` | 149.2 | 32.3% | 30.2 s |
| Home `/` | 127.7 | 27.6% | 7 s |
| `/assistant/atlas` | 33.1 | 7.2% | 15 s |
| `/profile` | 19.6 | 4.2% | 3.7 s |
| `/login` | 16.8 | 3.6% | 9.3 s |
| `/goals/new` | 12.3 | 2.7% | 31.4 s |
| `/goals/:id` | 12.2 | 2.6% | 8.2 s |
| `/goals` | 9.2 | 2.0% | 2.3 s |

Note: `screen_time` is a new event, only recently shipped. It was seen for 2 people in the prior window and 91 in this one, so it cannot be trended yet.

### 3.3 Most used features (30 days, share of active people)

- dashboard 63% · onboarding 58% · platform 33% · auth 22% · **budgets 21%** · **nudges 19%** · profile 18% · pro_paywall 16% · atlas_chat 15% · goals 13% · friends_challenges 11% · coach 9%.

### 3.4 Top events

`dashboard_viewed` (107 people), `screen_time` (91), `onboarding_step_viewed` (91), `onboarding_started` (81), `onboarding_drop_off` (36), `copy_mode_active` (32), `onboarding_step_completed` (27), `onboarding_reveal_viewed` (26), `signup_prompt_viewed` (25), `onboarding_swipe_answered` (23), `solon_free_call_badge_shown` (18), `promo_expiry_banner_shown` (17), `atlas_chat_opened` (16), `paywall_viewed` (16), `atlas_message_sent` (15).

Observations:
- `paywall_viewed`: 16 people, versus 1 in the prior fortnight. `promo_expiry_banner_shown`: 17 people (up from 12). Paywall and promo exposure rose while active people fell.
- `atlas_message_sent` (15 people) matches `atlas_reply_received` (15), so Atlas replies are being delivered.
- `lab_session_started` fell from 59 people to 13. I do not know what "lab" is, so check whether this is a change or a tracking difference.

---

## 4. Onboarding in detail (the largest problem)

**Completion:** 18 people triggered `onboarding_completed` in 30 days = **14% of people who entered a flow**.

Three flow versions are still being seen, so entrants are split across them.

### v8_swipe3 (current flow, 50 entrants)

| Step | People | % of entrants |
|---|---|---|
| welcome | 45 | 90% |
| swipe | 24 | **48%** |
| currency | 23 | 46% |
| money | 22 | 44% |
| date | 18 | 36% |
| reveal | 17 | 34% |
| save | 17 | 34% |

- The biggest single loss is **welcome → swipe**: about 21 of 45 people (47%) go no further. After the swipe step the flow holds up well (24 → 17 over five steps).
- Check first whether this is real abandonment or a tracking gap (for example, `onboarding_step_viewed` not firing for some people on the swipe step). A drop this clean at one step is worth validating before redesigning.

### v6_uk_spend (older, still seen, ~46 entrants)

welcome 91% → money 41% → date 28% → spend 22% → reveal 24% → save 22%. Roughly a quarter reach the end.

### v5_deferred_auth (oldest, ~37 entrants)

date 89% → payments 78% → money 54% → save 51% → reveal 24% → budget 16%. One person reached `signup`.

### Related onboarding signals

- 36 people fired `onboarding_drop_off` (70 events, so some people drop off more than once). Prior window: 0, but the event may be new.
- `signup_prompt_viewed`: 25 people. `onboarding_reveal_viewed`: 26 people.
- The most tapped onboarding controls are `PlanButton` (323 taps, 39 people), `InternalTextInput` (163, 35), `Frame` (122, 18), `Disclosure` (121, 11) and `Chip` (107, 17). `Disclosure` also drew rapid repeat taps (7 bursts, 4 people), and so did `StepHeader` (4 bursts, 3 people).
- Onboarding averages 7.9 taps per view, the highest of any busy screen.
- 90% of people who used onboarding did so on only one day, so a person who leaves rarely returns to finish it.

### Where sessions end

| Screen | Sessions ended here | Share of all exits | Exit ratio (1.0 = as expected from traffic) |
|---|---|---|---|
| `/onboarding` | 121 | 45.1% | **3.61** |
| Home `/` | 78 | 29.1% | 0.98 |
| `/login` | 14 | 5.2% | 1.48 |
| `/goals` | 11 | 4.1% | 0.48 |
| `/profile` | 9 | 3.4% | 0.39 |
| `/assistant/atlas` | 7 | 2.6% | 0.72 |
| `/chat` | 3 | 1.1% | 0.13 |

Reading: Home exits are in line with its traffic. Onboarding exits are 3.6x what its traffic predicts. `/chat` has very few exits (0.13), so people who reach it stay and navigate onward.

---

## 5. Retention and what predicts it

**Baseline:** 9.3% of 193 new people returned after their first week.

**Week-one features and return rate** (all are correlations):

| Feature used in week one | People | Returned | Lift vs baseline |
|---|---|---|---|
| atlas_chat | 28 | 28.6% | 3.08x |
| goals | 25 | 28.0% | 3.01x |
| nudges | 44 | 27.3% | 2.94x |
| friends_challenges | 30 | 26.7% | 2.87x |
| profile | 31 | 25.8% | 2.77x |
| pro_paywall | 39 | 25.6% | 2.75x |
| budgets | 47 | 25.5% | 2.74x |
| roast | 28 | 25.0% | 2.69x |
| auth | 89 | 16.9% | 1.82x |
| onboarding | 114 | 13.2% | 1.42x |
| dashboard | 116 | 12.9% | 1.39x |
| platform | 130 | 13.8% | 1.48x |
| other | 94 | 7.4% | 0.80x |

Caveats for the planner:
- Samples are small (25–47 people per row).
- People who use more features are probably more motivated anyway. This does not show that pushing a feature raises retention.
- `pro_paywall` appears as a "habit" mainly because engaged people are the ones who reach it. Do not read it as "show the paywall earlier".

**One-and-done rate** (people who used the feature on only one day):

| Feature | People | One day only | Repeat users |
|---|---|---|---|
| auth | 62 | 95% | 3 |
| onboarding | 162 | 90% | 16 |
| platform | 93 | 84% | 15 |
| friends_challenges | 31 | 84% | 5 |
| dashboard | 178 | **79%** | 38 |
| pro_paywall | 46 | 74% | 12 |
| coach | 26 | 73% | 7 |
| profile | 50 | 70% | 15 |
| atlas_chat | 43 | 67% | 14 |
| goals | 36 | 61% | 14 |
| nudges | 53 | 60% | 21 |
| budgets | 59 | 59% | 24 |

Budgets and nudges have the best repeat rates among larger features, and the dashboard has the worst for something so widely used.

**Notifications and email:**
- Push opens recorded: 17 (8 untyped, 5 `goal_chat_message`, 2 `app_update`, 1 `friend_request`, 1 `inactive_2d`). Every one led to some action within 30 minutes, but the sample is tiny.
- The 8 "unknown" opens have no touch key. Untyped push sources cannot be attributed.
- Email open and click tracking is not recorded (known gap: Resend click and open tracking is deliberately off). Email-to-app is measurable only through `deep_link_opened`, which needs the newest client.

---

## 6. Tap behaviour: possible dead or slow controls

**Most tapped controls (taps, people):**
- Home, **unlabelled control**: 570 taps, 23 people (24.8 taps per person).
- `/onboarding` `PlanButton`: 323, 39.
- `/onboarding` `InternalTextInput`: 163, 35.
- `/goals/:id` `GoalDetailDispatcher`: 150, 5 (30 taps per person).
- Home `FeatureTourModal`: 134, 15.
- Home `InternalTextInput`: 124, 14.

**Rapid repeat taps** (3 or more within 2 seconds) are the strongest "this isn't responding" signal:

| Screen | Control | Bursts | People |
|---|---|---|---|
| Home | unlabelled control | 28 | 10 |
| `/goals/:id` | GoalDetailDispatcher | 16 | 5 |
| Home | FeatureTourModal | 15 | 10 |
| `/onboarding` | Disclosure | 7 | 4 |
| `/goals/new` | unlabelled | 6 | 4 |
| Home | Modal | 4 | 4 |
| Home | SafeToSpendColorPicker | 4 | 3 |
| `/onboarding` | StepHeader | 4 | 3 |

**Busiest screens per visit:** `/obligations` 18.2 taps per view (4 people), `/goals/new` 9.7, `/runway` 9.7, `/onboarding` 7.9, `/assistant/atlas` 5.9. Quietest: `/solon-call` 0.7.

**Likely noise from internal testers:** `/dev-bank-invite-preview` (357 taps over 5 views by 2 people) and `/dev-paywall` (3 people) are dev routes. They are probably internal or QA accounts that the `is_internal` flag missed. They inflate "busiest screen" and "time on screen" slightly (10.7 minutes on the bank preview alone). Confirm and exclude.

**Labels:** tap labels (`ph-label`) shipped in the newest client, so unlabelled taps are mostly from people on builds that predate them. The Home unlabelled control may identify itself once more users are on the newer build.

---

## 7. Features with little or no reach (30 days)

**Zero real users:** auto_save, credit_health, giveaway, summer_challenge, checkins (never used), and money_form, family, complaints, debt_help, tax (each used by a few people in the prior 30 days and then none).

**Under 5% of active people:**

| Feature | People | % of active | Trend |
|---|---|---|---|
| pots | 1 | 0.4% | -2 |
| debts | 3 | 1.1% | +3 |
| referral | 3 | 1.1% | -4 |
| runway | 7 | 2.5% | +2 |
| solon_character | 7 | 2.5% | +7 (new) |
| split_bill | 7 | 2.5% | +4 |
| get_money | 7 | 2.5% | +1 |
| audit | 8 | 2.8% | -4 |
| shopping_lists | 8 | 2.8% | +8 (new) |
| subscriptions | 10 | 3.6% | +6 |
| surveys | 10 | 3.6% | -2 |
| calendar | 12 | 4.3% | +5 |
| scanner | 12 | 4.3% | -1 |

The scanner (the expense fast path) reaching only 4.3% of active people is notable given the product positioning. Referral is low and falling.

33 registered screens had no real visit in 30 days (for example `/enablebanking-`, `/net-worth`, `/plaid-`, `/truelayer-callback`, `/reset-password`). Many of these are callbacks that should not show up as visits, so this list needs filtering before anything is removed.

"Never used" can mean the feature has no reachable entry point or is not instrumented, not only that nobody wants it. Verify each one before removing it.

---

## 8. Positives

- Home and the dashboard are the entry point for most people (106 people, up 34%).
- Engaged people stay longer (median session +52%, sessions per person +16%).
- Budgets, nudges, goals and Atlas chat show roughly 3x week-one return, and have the best repeat-use rates.
- Atlas is a sticky screen: 7% of all time with a median of 15 seconds per view, and 15 people sent messages that all received replies.
- The `/chat` screen retains people (exit ratio 0.13).
- Several newer features are gaining users from zero: shopping_lists (+8), solon_character (+7), subscriptions (+6), calendar (+5), split_bill (+4).
- Once people get past the swipe step in the current onboarding flow, most carry on to the save step.
- Push opens, though few, all led to action.

## 9. Negatives

- Active people fell 39% week on week and the 4-week trend is not growing.
- 14% onboarding completion; 3.6x exit ratio on `/onboarding`; about half of people drop between welcome and swipe in the current flow.
- Only 9.3% return after week one, and 79% of dashboard users use it on a single day.
- Possible unresponsive controls on Home, the feature tour modal and goal detail.
- Paywall views are rising (16 people) while engagement is falling, so monetisation exposure is reaching people before they are retained.
- Friends screen traffic is down 48%, referral is down, and the scanner reaches only 4.3%.
- Low-reach features and unlabelled push/email attribution leave little to learn from.
- Three onboarding versions are all producing data, which muddies the funnel.

---

## 10. Suggested work for the planner (ranked by expected impact)

> **Superseded by §0.3.** Kept for the record. Items 1 and 2 rest on test-device data.

Each item says what to check first, because several rest on data that needs a sanity check.

1. **Onboarding welcome → swipe loss.** First confirm whether the event fires reliably on the swipe step. If real, test a faster or lighter first step. Success measure: onboarding completion above 14%, and v8 `swipe` reaching 70% or more of `welcome`.
2. **Identify and fix the Home unlabelled control and `FeatureTourModal`.** Use tap labels on the newest build, or inspect the Home screen on a device for controls that look tappable but do nothing. Also investigate `GoalDetailDispatcher` on `/goals/:id` (30 taps per person).
3. **Day-two return for new people.** The 79% one-day dashboard rate and 9.3% week-one return are the biggest levers. Candidate directions: steer new people to budgets, goals or a nudge in their first session. This relies on correlation, so run it as an experiment with a clear success measure.
4. **Check why `/onboarding` is where sessions end** (121 session ends against 95 people): are people finishing, stuck, or killing the app? Add a clear next step if stuck.
5. **Scanner and referral reach.** Both are core to the product and growth plan, yet low and falling. Check their entry points on Home.
6. **Data hygiene before the next report:** exclude the dev routes (`/dev-bank-invite-preview`, `/dev-paywall`) and their users; reconcile the 57 vs 93 vs 88 active-people definitions; type the 8 "unknown" push opens; retire the older onboarding flow versions so the funnel is clean; filter callback routes from the unused-screens list.
7. **Low-reach features:** decide per feature whether it needs a better entry point or removal, after confirming it is live and reachable. Do not remove on this data alone.

## 11. Limitations

- Small numbers throughout (57 active people this week, 25–47 per retention row).
- The return rate and lift figures are associations.
- The new `screen_time` and `onboarding_drop_off` events have no history, so their changes versus the prior window are not trends.
- Not verified against Supabase (accounts, expenses logged), RevenueCat (payers, MRR) or Sentry (crashes).
- Previous findings (29 Sep) that need re-checking against this pull: 36 of 37 accounts aged 14–60 days never logged an expense, and rage taps on an unlabelled Home control (15 people then, 10 now).


## Appendix: §0 queries (HogQL, project 156279, run 15 Oct 2026)

Run each with the PostHog personal API key from `STASH_AI-monitoring/.env` (`POST /api/projects/156279/query/`, kind `HogQLQuery`). Read-only.

**Weekly active app people by region (§0.1 point 1)**

```sql
SELECT intDiv(dateDiff('day', timestamp, now()), 7) AS weeks_ago,
  multiIf(properties.$geoip_country_code='GB','GB',properties.$geoip_country_code='US','US',properties.$geoip_country_code='NG','NG','other') AS region,
  count(DISTINCT person_id) AS people,
  count(DISTINCT if(person.properties.email IS NOT NULL OR person.properties.$user_id IS NOT NULL, person_id, NULL)) AS identified
FROM events
WHERE timestamp > now() - INTERVAL 28 DAY AND properties.$lib = 'posthog-react-native'
  AND coalesce(person.properties.is_internal, false) != true
GROUP BY weeks_ago, region ORDER BY weeks_ago, region
```

**Onboarding funnel by flow and region (§0.1 point 2)**

```sql
WITH p AS (
  SELECT person_id, any(properties.$geoip_country_code) AS cc, any(properties.flow_version) AS fv,
    max(properties.step = 'welcome') AS w, max(properties.step = 'swipe') AS sw, max(properties.step='money') AS m, max(properties.step = 'save') AS sv
  FROM events
  WHERE event = 'onboarding_step_viewed' AND properties.flow_version IN ('v8_swipe3','v6_uk_spend')
    AND timestamp > now() - INTERVAL 30 DAY AND coalesce(person.properties.is_internal, false) != true
  GROUP BY person_id
), c AS (
  SELECT DISTINCT person_id FROM events WHERE event='onboarding_completed' AND timestamp > now() - INTERVAL 30 DAY
)
SELECT fv, multiIf(cc='GB','GB',cc='US','US',cc='NG','NG','other') AS region, count() AS entrants, sum(w) AS welcome, sum(sw) AS swipe, sum(m) AS money, sum(sv) AS save,
  countIf(person_id IN (SELECT person_id FROM c)) AS completed
FROM p GROUP BY fv, region ORDER BY fv, entrants DESC
```

**Events within a day of reaching save (§0.1 point 3)**

```sql
WITH savers AS (
  SELECT person_id, min(timestamp) AS t0 FROM events
  WHERE event='onboarding_step_viewed' AND properties.step='save' AND properties.flow_version IN ('v8_swipe3','v6_uk_spend')
    AND properties.$geoip_country_code != 'US'
    AND timestamp > now() - INTERVAL 30 DAY AND coalesce(person.properties.is_internal, false) != true
  GROUP BY person_id
)
SELECT e.event AS event, count(DISTINCT e.person_id) AS people, count() AS ev
FROM events e INNER JOIN savers s ON e.person_id = s.person_id
WHERE e.timestamp >= s.t0 AND e.timestamp < s.t0 + INTERVAL 1 DAY AND e.event NOT IN ('$screen','screen_time','$autocapture')
GROUP BY event ORDER BY people DESC LIMIT 45
```

**Week-two return by region (§0.1 point 4)**

```sql
WITH f AS (
  SELECT person_id, min(timestamp) AS t0, any(properties.$geoip_country_code) AS cc
  FROM events WHERE properties.$lib='posthog-react-native' AND timestamp > now() - INTERVAL 60 DAY AND coalesce(person.properties.is_internal, false) != true
  GROUP BY person_id HAVING t0 < now() - INTERVAL 14 DAY AND t0 > now() - INTERVAL 45 DAY
), r AS (
  SELECT DISTINCT e.person_id FROM events e INNER JOIN f ON e.person_id=f.person_id
  WHERE e.timestamp >= f.t0 + INTERVAL 7 DAY AND e.timestamp < f.t0 + INTERVAL 14 DAY AND e.event IN ('Application Opened','Application Became Active','dashboard_viewed','$screen')
)
SELECT multiIf(cc='GB','GB',cc='US','US',cc='NG','NG','other') AS region, count() AS new_people, countIf(person_id IN (SELECT person_id FROM r)) AS returned_wk2
FROM f GROUP BY region ORDER BY new_people DESC
```

**Component path of unlabelled Home taps (§0.1 points 5 and 6)**

```sql
SELECT arrayStringConcat(arrayFilter(x -> NOT startsWith(x,'CssInterop') AND x NOT IN ('View','Text','ScrollView','Pressable','Animated(View)'), arrayMap(x -> splitByChar(':', x)[1], splitByChar(';', elements_chain))), ' < ') AS path,
  count() AS taps, count(DISTINCT person_id) AS people
FROM events
WHERE event = '$autocapture' AND properties.$screen_name = '/'
  AND timestamp > now() - INTERVAL 14 DAY AND coalesce(person.properties.is_internal, false) != true
  AND NOT match(elements_chain, 'ph-label')
GROUP BY path ORDER BY taps DESC LIMIT 12
```
