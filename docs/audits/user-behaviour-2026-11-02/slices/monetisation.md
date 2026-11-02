# Monetisation: the pilot, the free-ending lock and the paywall
Read-only analysis, 2 Nov 2026 ~15:00 UTC. Supabase prod (SELECT only) + PostHog 156279 (HogQL) + code at origin/main. Raw outputs: `.../scratchpad/behaviour/monetisation/` (`raw_sql_outputs.md` plus PostHog JSON).

**Filters used everywhere ("real people"):** `auth.users` not anonymous, `profiles.is_internal` false, email not matching `(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com|demo@testing\.com)`, name not "Alex Carter"; every term coalesced. People are named by the first 8 characters of their id only. "Active" = `profiles.last_active_at`. PostHog internal/anonymous (UUIDv7 `01a...`) ids dropped. Payer numbers are PROXIES (RevenueCat webhook rows, `store_subscription_evidence`, `recurring_payments source='stash_pro'`); RevenueCat itself was not readable.

## Headline
**Nobody is on a clock. The pilot has 0 members, 0 grants, 0 locked people, 5 days after the switch-on, and no real person has ever seen the start notice.** The cause is measurable and fixable (section 1b). Separately, the paywall is barely being reached (0 real views since 24 Oct), and there are 0 new cash payers since 1 Oct.

---

## 1. Pilot and existing-account clock

### 1a. Numbers
- Live config (`access_pilot_config`): `fourteen_day_v1`, enrollment ON, starts ON, **enforcement ON**, experiment OFF, 336 h, `eligible_after` 2026-10-27 23:47:37 UTC, `include_existing_accounts` ON (set 28 Oct 12:01:30 UTC), GBP / GBR only, no member cap.
- `access_pilot_members` = **0**, `access_grants` = **0**, `access_grant_events` = **0**, `access_admissions` = **0** (counted with `count(*)`, not table stats).
- So: people on a clock now = **0** (new sign-ups 0, existing accounts 0). Days-left distribution: none to show. People who have hit the lock = **0**. Earliest possible lock for anyone = 14 days after they first start, so **16 Nov at the earliest** (if someone started today).
- PostHog has **zero** `access_*` events (offer viewed, start result, gate shown, subscribe result) for any user since 15 Oct. Consistent with the DB.
- New real sign-ups since the cutoff (27 Oct 23:47): **1** (50e5d133, created 29 Oct 03:57, GBP, onboarding not completed, never active, not a member). Real accounts created in the last 30 days: 13. The "new sign-up" arm of the pilot is effectively empty.

### 1b. Why zero (this is the important finding)
The store binary does not carry the pilot flag. `accessPilot` comes from `STASH_ACCESS_PILOT=1` at build time (app.config.js); build 154 shipped with it off, and the pilot only exists in the OTA bundle. A user who updates from the App Store runs the **embedded** bundle on first launch, the OTA downloads in the background, and it applies on a **later cold launch**. PostHog events carry `ota_embedded` and `ota_update_id`, so this is checkable:

| Real UK-eligible person on 2.3.5 b154 | Updated | Sessions since | Bundle seen | Seen start notice |
|---|---|---|---|---|
| 9b1e542f | 28 Oct 10:30 | 1 (13 s) | embedded | no |
| d7d45d1e | 28 Oct 13:04 | 1 (2 min) | embedded | no (a scan-gift popup showed) |
| f8a7b811 | 28 Oct 16:26 | 1 (1 s) | embedded | no |
| 627af587 | 2 Nov 12:48 | 1 (10 s, sent to /onboarding, dropped off) | embedded | no |

- All 4 of the UK-eligible people on 2.3.5 have had **exactly one launch** on the embedded bundle. None has had the chance to see the pilot.
- The only real people who relaunched on 2.3.5 are a4fc2d64 and a47a78a6 (both already have Pro, so not eligible); both ran `ota_embedded=false` on the second launch. 2e53f784 (USD, non-UK) opened on 28 and 29 Oct and was still embedded (sessions of seconds may not finish the OTA download).
- Internal devices (9dd6c1e2 and others) show OTA bundles from their second launch onward, so the OTA path works when someone relaunches.
- The "Free is ending" email says "update Stash from the App Store, then open it. Your 14 days start right away." For the first launch that is not true.
- Unverified alternatives I could not rule out from data: store country not GBR for some of the four (geoip says GB for all four, which is only a hint); 627af587 landing on `/onboarding` (profile `has_completed_onboarding=false`, a dormant May account) so Home never ran the arrival hook.

### 1c. Who is outside the clock because of platform/version
Active real people (`last_active_at`), by build recorded on the profile:

| Group | Active 30 d | Active 14 d | Active since 28 Oct |
|---|---|---|---|
| iOS 2.3.5 (pilot-capable once OTA lands) | 7 | 7 | 5 |
| iOS older (2.3.0 to 2.3.4) | 34 | 11 | 1 |
| Android (profile build 2.3.3/2.3.4; the 2.3.5 OTA went out 1 Nov) | 4 | 2 | 0 |
| **Total** | **45** | **20** | **6** |

- **38 of 45 (84%) active-30d people, and 13 of 20 (65%) active-14d, are on a build that cannot show the pilot.** The 7 on 2.3.5 include 2 who already have Pro, leaving 5 who could enrol.
- Currency matters more than platform: only **19 of the 45** active-30d people have a GBP profile (99 GBP of 268 accounts). **26 of 45 are non-GBP** (NGN, USD, TRY, EGP, AED, EUR, CAD...). They are outside the pilot by design (GBR/GBP only) whatever build they run. Storefront country is not in the DB, so "GBP profile" is a proxy.
- If every real account were on a pilot build with a UK store, `access_eligibility` would say eligible for 260 of 268 (6 already have independent access, 2 unverified); active-30d eligible: 41. In practice the reachable group is the 19 GBP-profile active-30d people.
- Profile `platform/app_version` is null for 202 of 268 accounts (dormant since before version logging), so build splits cover only recently active people.

---

## 2. Reaction since 28 Oct (email, Terms sheet, clock)

**The emailed group:** `promo:oct2026_free_ending`, 234 rows (233 real + 1 internal), sent 28 Oct 12:58 to 13:05 UTC. Of the 233: 182 have no platform/version on file (dormant), 51 are iOS; **31 were active in the last 30 days**; 81 have GBP profiles.

| Signal | Before (23 Oct 12:00 to 28 Oct 12:00) | After (28 Oct 13:05 to 2 Nov) |
|---|---|---|
| Cohort people active (profiles.last_active_at) | 7 | 2 (f8a7b811, 627af587); +1 (d7d45d1e) opened during the send window |
| Paywall opened by a cohort member | 1 real view in the whole product (0be2d83d, 24 Oct) | 0 |
| Email opened (Resend `opened_at`) | | 70 of 234 (30%); of the 70, 2 were active afterwards |
| Email link clicked (`clicked_at`) | | **0 of 234** (click tracking may be off; not provable) |
| Unsubscribed / suppressed | | **0** (`email_suppressions` 0 rows since 28 Oct; `notify_lifecycle_email=false` for 0 of the cohort) |
| Account deleted | | **0** of 234 still exist |

- None of the 7 people active before returned after the email. The three who did open the app after it were people who updated 149 to 154 on 28 Oct 13:03, 28 Oct 16:26 and 2 Nov, i.e. about 1.3% of the cohort. All three then had a single launch (section 1b).
- 56 of the 70 openers are from the 182 dormant accounts: they read it and did not come back. Apple Mail privacy opens inflate this; treat "opened" as an upper bound.
- **Account deletions, last 30 days** (`account_deletion_*` events + `exit_surveys kind=account_delete`): **4** (4 Oct, 5 Oct, 8 Oct, 28 Oct). Only the 28 Oct one is after the pilot went on: 1c7cfbe2 at 00:16 UTC, 29 minutes after enrollment was switched on, 12 hours before the email, reason "other"; it ran in the same minute as an internal test device, so likely a test account (not provable). **Zero deletions after the 28 Oct 12:01 switch-on.**
- **Terms-updated sheet:** no PostHog event for it exists (no `terms`/`consent` events at all since 28 Oct); not measurable. It is OTA-delivered, so it has the same second-launch dependency.
- **Net:** the email/Terms/clock produced no measurable behaviour change in either direction: no churn signal, no unsubscribes, no deletions, and no lift. That is not evidence the message "worked"; the clock never started for anyone.
- Caveat: the whole product has only 6 real active people since 28 Oct 12:00 (12 in 7 days). Any before/after comparison here is single-digit.

---

## 3. Paywall funnel (3 Oct to 2 Nov = 30 days; and since 28 Oct)

**Instrumentation gap:** the app emits only `paywall_viewed`. There are **no** plan-selected, purchase-started, purchase-cancelled or purchase-failed events for the main paywall (none exist in PostHog in any window). The only step-level events are on the onboarding offer (`onboarding_offer` action: viewed / start_tapped / cancelled / not_now / skipped / failed). Purchase outcomes can only be seen through RevenueCat webhook rows. So the steps plan-selected to purchase-started to cancelled/failed are **not measurable**, and purchase errors cannot be counted (0 recorded, but nothing records them).

**30 days (real, excl. internal/anonymous/deleted):**
- `paywall_viewed`: **28 views, 17 people**. 6 people viewed 2+ times. Timing: 20 of the 28 views were 3 to 14 Oct; 4 views after 20 Oct; last real view **24 Oct** (0be2d83d). Anonymous dev or lab ids and internal accounts account for 16 more events, excluded.
- Offer state on the event: arm `default` (annual preselected) 20 views, arm `monthly_only` 2 views, 6 older events with no arm. `has_student_package` was **false on every event that carries it (22 of 22)**: the student plan was not shown to anyone in the window.
- Entry point, by the screen the paywall opened on (28 views; `trigger` shown where present, 14 of 28 carry none):

| Screen | Views | Triggers seen |
|---|---|---|
| `/profile` | 8 | `profile_plan` 3 |
| `/assistant/atlas` | 6 | `value_moment` 6 |
| `/` (Home) | 6 | `scanReceipt` 1, `weeklyPlan` 1 |
| `/manual-bank/new` | 2 | none |
| `/chat`, `/solon-call` | 1 each | `solon_call` 1 |
| `/split-bill`, `/goals`, `/simulator`, `/friends` | 1 each | `scanReceipt` 1, `simulator` 1 |

  Chat and call screens together (atlas + chat + solon-call) = 8 of 28.
- `pro_gate_viewed` (a locked feature tapped): **15 events, 7 people**: simulator 8 (4 people), runwayHistory 3 (2), scanReceipt 3 (2), statementScan 1 (1).
- `onboarding_offer`: 9 people; 8 viewed, 6 "not now", 1 tapped start then cancelled in 10 s (28ffd3d1, GBP), 2 "skipped" after a trial had already started.
- **Outcome of the 17 viewers:** 0 paid. 3 are on free promotional grants (a47a78a6, d01b3ebc, 2bbaa1bf: `NON_RENEWING_PURCHASE` / `PROMOTIONAL`, price 0, ending 13 to 14 Nov). Both trial starts (b44d76be, 3aeae39b) came through the onboarding offer, not the paywall.
- Only 5 of the 17 paywall viewers had a GBP profile.

**Since 28 Oct 12:00:** real `paywall_viewed` = **0**, `pro_gate_viewed` = 0, `onboarding_offer` = 0, `promo_offer_shown` = 0. The only paywall events were internal/test (27 Oct 22:46 `stash_bot_asleep` on the since-deleted 1c7cfbe2, which also made a `monthly_only` subscription on the TRANSFER row; treated as a test).

---

## 4. Payer proxies

New payers since 1 Oct: **0** (no `INITIAL_PURCHASE` with price above 0 in the webhook table, which starts 10 Oct; PostHog `subscription_started` 1 to 9 Oct: none). Webhook table is empty of purchase events after 21 Oct 18:26 apart from enrollments and one TRANSFER.

| Event since 1 Oct | Count | Who |
|---|---|---|
| Paid renewals (£6.99 GBP monthly) | 2 | 5e6875d0 (10 Oct), 04ba256c (18 Oct) |
| Free trial starts | 2 | b44d76be (13 Oct, AED profile), 3aeae39b (14 Oct, NGN profile) |
| Trial to paid conversions | **0** | both cancelled/billing-failed, expired 20 and 21 Oct |
| Cancellations (trials) | 2 | 17 and 21 Oct |
| Paid expiry | 1 | 3a3f88be (monthly, 21 Oct; GBP profile, last active 6 Jul) |
| Billing issue then expiry then renewal | 1 | 5e6875d0 (9 Oct expiry, renewed next day) |
| Promotional grants (comps, not payers) | 3 | a47a78a6, d01b3ebc (13 Oct), 2bbaa1bf (14 Oct), all end 13 to 14 Nov |

- **Best proxy for paying people now: 2 verified (04ba256c and a4fc2d64: both in `store_subscription_evidence` paid=true and `recurring_payments`), up to 4** counting 5e6875d0 (renewed 10 Oct but profile shows inactive, pro_plan null, last active 8 Oct) and a36af6f2 (yearly £44.99 row in `recurring_payments` only, no webhook, NGN profile, last active 28 Sep). Last RevenueCat truth was 5 subs / £32 MRR (Sep). `profiles.is_pro` says 7 real accounts; 3 of them are free promo grants, so the flag overstates.
- **Paying people who barely use the app:** 04ba256c last active 9 Sep (54 days) and a36af6f2 last active 28 Sep; 3a3f88be paid until 21 Oct while inactive since July. Lapsing risk, and a case for a "here is what you're paying for" touch.
- **Entitlement mismatch to check in RevenueCat:** 5e6875d0 had a paid RENEWAL on 10 Oct but the profile says not Pro. If real, a paying person is being treated as free (and `previous_subscriber` would exclude them from the pilot).
- **Cliff on 13 to 14 Nov:** all three promo comps expire, including two of the few active non-UK users.
- Both trial starts were non-UK profiles (AED, NGN); no UK person has started a trial or a paid plan since 1 Oct.

---

## 5. What free people reach for (Pro-gated taps)

- **No 402/quota errors to count.** gemini-proxy edge logs, six 24-hour windows (27 Oct to 2 Nov): about 30 requests total, 200 x27, 401 x3, **402 x0, 429 x0**. Earlier windows are above the retention I could query. The `ai_calls` table only logs successful calls. Volume is too low for the proxy to tell us what people hit.
- Free chat allowance: `free_action_usage` chat: 30 people have used 1, 4 used 2, **2 used 3 (the cap)**; scan free-lifetime used by 1, nearby by 1. Only about 6% of the 36 free chat users have reached the wall.
- Last 30 d AI use by real people (`ai_calls`): chat 115 calls / 21 people, atlas_chat 79 / 16, tts 32 / 3, statement itemisation 12 / 4, scan transactions 12 / 3, voice (STT) 11 / 3, statement analysis 4 / 4, find-money 4 / 4. Chat/Atlas is where free people spend.
- **Ranked by what free people actually tapped:** (1) Atlas/Solon chat and call (paywall entry 8 of 28 views, `value_moment` the biggest single trigger, 6 people); (2) the Profile plan card (8 of 28); (3) simulator (gate 8 taps / 4 people, plus 1 paywall) and scan receipt (gate 3, paywall 2); (4) run-way history (gate 3 / 2 people); statement scan (1).
- Not measurable: which locked feature each person wanted at the moment they left, whether they had hit the allowance first, and anything after 28 Oct (no events).

---

## What this tells us
1. **The pilot is not running, and the lock cannot hit anyone before 16 Nov.** 0 members, 0 start notices ever shown. The mechanism is a build/OTA dependency that none of the 4 reachable UK people has crossed (4 of 4 on one launch).
2. **The email asked people to do something that cannot work first time.** 233 emailed; about 3 updated (1.3%); each opened once and left. 0 clicks, 0 unsubscribes, 0 deletions: neither a backlash nor a response.
3. **Reach is the real limit, not reaction.** Only 19 of 45 active-30d people have a GBP profile and only 5 of the 45 are on 2.3.5 with a chance to enrol. 84% of active people sit outside the clock by build, and 58% of active people (26 of 45) by currency.
4. **Almost nobody is hitting a wall.** 17 people saw the paywall in 30 days, 0 since 24 Oct; 2 of 36 free chat users reached the cap; 0 gateway 402s in six days. At this volume, a lock on day 15 will first affect a handful of people.
5. **There is no cash conversion to learn from yet.** 0 new payers since 1 Oct, 0 of 2 trials converted (both non-UK), 2 verified payers (one of them barely uses the app). The student plan was shown to nobody. The main paywall has no funnel events, so we could not diagnose a drop-off even if we had traffic.

## What we could do to help these users (ranked)
1. **Make the first launch after update the one that works (4 of 4 eligible people stuck on the embedded bundle).** Options, safest first: have the start notice and Terms sheet checked on the server rather than the bundle flag (the server already decides who is a member), or ship a new store build with the pilot flag on, or at minimum fetch-and-apply the OTA before first paint on a first launch after a version change. Until then, reword the email so it does not promise the clock starts on the first open ("open it twice", or "give it a minute, then reopen"). Tied to: 0 members, 4 of 4 embedded.
2. **Re-reach the 4 UK people who already updated and left (627af587, f8a7b811, d7d45d1e, 9b1e542f).** A reminder to reopen the app now that the bundle is cached, framed as "your 14 days of Pro are waiting", before anyone is surprised. Tied to: 4 stuck eligible people; one of them (627af587) also hit `/onboarding` and should be shown a way back to Home.
3. **Fix the dead-end for 627af587-type returners.** A dormant account that updates and lands on onboarding dropped within 10 seconds (7 opens over 2 days, no onboarding step finished). Offer "pick up where you left off" or skip to Home for existing accounts. Tied to: 1 of 4 eligible people lost on arrival; 14 real accounts never recorded activity.
4. **Tell non-UK and older-build active people the truth about what changes for them.** 26 of 45 active people are non-GBP and 38 of 45 are on builds that cannot show the clock. The email's audience filter now excludes non-GBP (good), but there is no equivalent in-app message for them; decide whether they keep free Pro-gated features and say so. Tied to: 26 + 38.
5. **Get value in front of people before day 15, at the places they already try.** Chat/Atlas is the top entry (8 of 28 paywall views; 115 chat calls from 21 people). During the 14 days, surface a proactive "your weekly recap / your safe-to-spend answer" there rather than only after a lock. Tied to: top gate and top usage are the same surface.
6. **Rescue the paying people who have gone quiet.** 04ba256c (54 days inactive, £6.99/month, renews ~18 Nov) and a36af6f2 (inactive since 28 Sep): a short "here's what Stash found for you" email or push before the next renewal. Tied to: 2 of 2 to 4 payers are inactive.
7. **Prepare the 13 to 14 Nov cliff.** Three comp grants end; two are active people. Give them a clear heads-up and the plan they would choose (no dark patterns: price, end date and what stays free). Tied to: 3 promo grants.
8. **Add the missing funnel events before the first lock lands.** `paywall_plan_selected`, `purchase_started`, `purchase_cancelled`, `purchase_failed` (with `error_code`), and `terms_notice_shown`. Today we cannot see where a person stops, which matters most once the lock produces real traffic. Tied to: 28 paywall views with no step data; 0 recordable errors.
9. **Verify the entitlement mismatch.** Check 5e6875d0 in RevenueCat (paid renewal 10 Oct, profile not Pro). If it is real, a paying UK person is being treated as free and would also be excluded from the pilot as a "previous subscriber". Tied to: 1 of at most 4 payers.
10. **Show the student plan.** `has_student_package=false` on 22 of 22 events; if students are the audience, they have not been offered their price. Tied to: 17 viewers, 0 student offers.

## Not measurable / caveats
- RevenueCat itself (true payers, MRR, trial status), App Store storefront country of each user, and email click-through (Resend shows 0 clicks; tracking may be disabled).
- Per-feature quota/402 rates (gemini-proxy logs hold about 30 calls in 6 days; `ai_calls` logs successes only).
- Why a given person saw or did not see the notice beyond the OTA evidence in section 1b; I could not rule out store-country or onboarding-state causes for individuals.
- PostHog volume is very small (about 13 distinct real people a week), so every before/after here is single-digit and should be read as a description, not a trend.
- The `1c7cfbe2` account (deleted 28 Oct 00:16, with a `monthly_only` subscription event on 27 Oct) is treated as an internal test; I could not verify that.
