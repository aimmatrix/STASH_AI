# Monthly paid introductory offer — 4 October 2026

> Port note: this report was written on `feat/monthly-paid-intro-399` (base `00398130`). The feature was re-implemented on origin/main `9e5f4276` (runtime 2.3.0) in `ota/monthly-paid-intro-399-on-main`; commit hashes, test counts and file lists below describe the original base, not this branch.

Branch: `feat/monthly-paid-intro-399`. Original offer implementation: `3a1e5f58`, base `00398130`. No push, merge, store mutation, deployment or OTA publication was performed in this continuation.

## A — Google Play: done, verified read-only

The correct existing Chrome session was already open at `/console/u/2/developers/7754401490806629254`, app `4972737071816187396` (package `com.ammadd04.stashai`). Project memory identifies this as STASH AI LTD / muhammad.u@astraai.co.uk; no profile switch or login was needed.

[Monthly product](https://play.google.com/console/u/2/developers/7754401490806629254/app/4972737071816187396/subscriptions/s/stash_ai_pro_monthly):

- Base plan `monthly`: monthly, auto-renewing, Active, 175 countries/regions.
- Offer `monthly-paid-intro-399`: **Active**, last updated 4 October, available in 175/175 regions.
- Eligibility: **New customer acquisition → Never had this subscription** (`stash_ai_pro_monthly`), not “never had any subscription”.
- Tag: `monthly-paid-intro`.
- Exactly one phase: **Single payment**, duration **1 month**, price override **Fixed amount**. Google represents this as a non-recurring month, not a recurring discount with one cycle.
- UK: **GBP 3.99**, followed by base **GBP 6.99/month**. Persisted regional samples: US USD 4.39 (base 6.99), Spain EUR 4.69 (base 7.99), Australia AUD 6.99 (base 9.99), UAE AED 16.99 (base 24.99). Existing regional prices were inspected; conversion was not rerun.
- Monthly `free-trial-7d`: **Inactive**. No change was needed.
- Yearly `annual` base plan and `free-trial-7d` remain **Active**, trial last updated 19 September; `student-annual` remains Active, last updated 28 September. Neither was edited.

Apple read-only re-verification: [monthly introductory offers](https://appstoreconnect.apple.com/apps/6760971684/distribution/subscriptions/6760988673/pricing/intro-offers) has one current offer: **Pay as you go for the first month**, **4 Oct 2026 → No End Date**, **175 regions**. UK £3.99, US $3.99; EUR examples Spain/Netherlands €4.99, with Montenegro €3.99. Thus “all EUR regions €4.99” has an existing exception. No Apple offers/codes were modified.

## B — RevenueCat: mapping done; device verification needs owner

[Default offering](https://app.revenuecat.com/projects/92af8652/product-catalog/offerings/ofrng9e027ce4d5) `$rc_monthly` maps:

- iOS `stash_ai_pro_monthly`, RevenueCat `prod8534704e87`, store status Approved.
- Android `stash_ai_pro_monthly:monthly`, RevenueCat `prod2b343858af`, store status Published, base plan `monthly`.
- Both carry entitlement `stash_ai_pro` and are also associated with `monthly_only`.

The dashboard does **not** expose the actual on-device `PurchasesPackage` intro fields. Store configuration agrees with a single paid month, but a live SDK response was **not captured**. iOS must return `introPrice.periodUnit=MONTH`, `periodNumberOfUnits=1`, `cycles=1` and confirmed eligibility. Android deliberately uses the tagged `defaultOption.pricingPhases`: a one-month NON_RECURRING phase (recurrenceMode 3, count 0/null) followed by monthly INFINITE_RECURRING (1). Requiring `introPrice.cycles=1` on Android would incorrectly reject the actual Single payment configuration. Existing tests cover both accepted shapes. Test both storefront responses and actual purchase sheets on compatible release devices before claiming end-to-end verification.

[Experiment expb3c1743cdc](https://app.revenuecat.com/projects/92af8652/experiments/expb3c1743cdc) is Running, started 28 September, 100% of new customers, A=`default`, B=`monthly_only`. Its state, offerings and metadata were not edited. The 4 October switch changes monthly purchases in both arms from a delayed paid conversion after a trial to an immediate discounted payment, while annual still has its trial. That changes conversion timing and early revenue, particularly in the monthly-only arm; pooled pre/post results no longer measure the same offer. The owner should note the store-change date and eventual app-release date, compare monthly cohorts within each arm before/after, and use equally mature revenue/retention windows for the 31 October decision. The console currently reports no paywall viewers, so also check custom-paywall analytics before relying on that funnel.

`default.promo_offer` remains STAYWITHSTASH, ending `2026-10-15T23:59:59+01:00`, 13 currencies including USD and EGP. The older promo runbook's 11-currency/no-USD description is stale; nothing was “corrected” here.

## C — Code quality: done; native visual/device check outstanding

Further code changes isolate store-formatted prices from surrounding Arabic prose in the monthly CTA, card and renewal disclosure. Seven new component tests cover English/Arabic copy, three ineligible/unknown statuses, missing local intro, and Android purchase selection with multiple offers. No eligibility or purchasing behavior was changed in this continuation.

Validation (machine-readable counts in `checks.json`):

- Full Jest, initial: exit **1**, **457 passed / 3 failed suites**, **8,990 passed / 5 failed tests**.
- Full Jest, final: exit **1**, **457 passed / 3 failed suites**, **8,997 passed / 5 failed tests**. Used `--runInBand --forceExit` in final run because the initial run reported open handles after finishing.
- Base `00398130`, affected suites: exit **1**, the same **3 suites / 5 tests** fail. Isolated `git archive` copy at `/tmp/stash-monthly-base-00398130`, same installed dependencies and copies of the two untracked Finexer routes. This preserves the relevant dirty-tree condition without stashing/changing the shared Metro source. An initial run from the wrong cwd had extra module-resolution errors and was discarded; the comparison reported here was rerun from the archive cwd.
- Unrelated failures: `analyticsFeatures` sees unmapped `/finexer-callback` and `/finexer-test`; `giveawayHubScreen` has four date-sensitive “Setup quests” expectations; `planWelcomeRearm` fails during native Expo mock import (`ExponentGLObjectManager`). Left unchanged.
- Offer/trial/paywall/lifecycle focused run: exit **0**, **66 tests / 4 suites**.
- `tsc --noEmit`: exit **0**. ESLint of all offer-branch/continuation TS files using `xargs -0`: exit **0**, 0 errors, 13 test import/require warnings.
- Dependency diff against `00398130`: exit **0**, no `package.json` or `package-lock.json` changes. Task diff whitespace check: exit **0**.

Eligibility review: iOS ineligible, used-intro and unknown responses show regular pricing; Android copy reads only the option `purchasePackage` actually buys, never an arbitrary alternative offer. Missing price/duration/eligibility falls back. Existing subscribers rely on store eligibility and purchase handling; no real subscription transaction was performed. Trial-ending pushes are scheduled only after a purchase returns an actual trial end, so a paid introductory month does not create a false free-trial reminder.

UI review: existing one-primary-purchase-action hierarchy remains. Loading/error/retry/fallback paths retain regular-price behavior; intro copy appears only after eligibility resolves. The card can wrap and the body scrolls, but the existing 56-point fixed CTA and narrow multi-card row still need large-text/native Arabic inspection. No simulator login/logout, Metro reload, native screenshot, or release-device test was performed. Render tests verify text/state, not pixels or store SDK behavior.

Adversarial review: **approve**, one completed pass against `00398130`, no material findings. The first launch failed to initialize its sandboxed Codex state; an authorized execution with normal state access completed. Its own Jest attempt was blocked by cache permissions; the independently completed full/focused runs above supply test evidence. Native RTL/large-text purchase verification remains outstanding.

## D — Copy: done locally; owner deployment needed

`supabase/functions/_shared/lifecycleTouches.ts` `email_d3_trial`: subject, body and CTA updated in **English plus all seven translations** (es/fr/de/it/nl/tr/ar). “Start free trial” is replaced with “See Pro plans”; the body directs the reader to the app for their first-month offer, eligibility and renewal price. This avoids hardcoding GBP or promising a discount to every email recipient. The touch key/scheduling are unchanged.

Owner deploy target: **`lifecycle-push`**, which renders this shared email copy. Not deployed. Unrelated dirty promo/review/tips email functions were not touched.

Onboarding and lifecycle push copy contain no blanket new-user trial promise in this checkout. `PlanProCard`'s “7 days free” branch requires `isPro && isTrial`; its new-user branch already says “See plans” and “see plans for offer terms”. Both stay unchanged. Existing trial-ending reminders stay unchanged.

Protected-flow recommendations:

- **Referral:** leave unchanged, but verify the shipped card-backed 7-day path independently; if it uses the ordinary monthly store intro it now conflicts and needs a dedicated referral offer or annual selection. This checkout's `lib/referral.ts` instead documents a separate 14-day server grant, further evidence that it is not the current release source.
- **Creator promo:** keep its separate code/entitlement trial and audience-specific wording; do not present it as the ordinary monthly intro. Verify redemption independently.
- **STAYWITHSTASH:** keep it unchanged, but test stacking with the new paid intro; the historical Apple setting permits both, so do not promise “7 days free then £3.99”.

## E — OTA: blocked, NOT prepared

Live ASC: **2.3.0/build 140 Ready for Distribution**; **2.3.1 Waiting for Review**, verified this session. This branch's `app.json` is **2.2.6/build 131**, `runtimeVersion.policy=appVersion`; any export here would target **2.2.6**, not live iOS 2.3.0.

Compared with shipped-source ref `097f23a2`, this tree differs in `app.json`, `app.config.js` and `plugins/siri/StashAppIntents.swift`, including reintroduced ATT/tracking configuration. Dependencies match, but that alone does not establish native compatibility. Do not merely bump the version and publish this checkout. It also contains unrelated dirty app/auth/Finexer/eas work which must not enter a release candidate.

- `npm run test:release`: exit **0**, 20/20.
- `npm run ota:prepare`: exit **1** before export while fetching EAS production environment: `getaddrinfo ENOTFOUND api.expo.dev`.
- **Dist path: none. Update ID: none. No verified receipt/candidate. No publication.** No `.env` fallback, bare `eas update`, second export, or gate bypass.

Owner next release steps: port only the offer commits to the verified release source for the intended shipped runtime, preserve its native config, resolve EAS connectivity, run `npm run test:release` then `npm run ota:prepare -- --platform ios` (Android separately against its verified shipped runtime, or `all` only when both are compatible). Test that exact candidate on a compatible release device, including cold launch, foreground, sign-in/onboarding, eligible/returning monthly purchase sheet, yearly trial, Arabic and large text. Then, only when publishing is authorized, run the exact `npm run ota:publish -- '<verified directory printed by preparation>' 'Monthly paid introductory offer'` command from that preparation checkout. There is no valid concrete publish command for this blocked attempt.

## F — Housekeeping

Only the paywall RTL change, its component tests, lifecycle copy, and this new verification report/check record are staged for the continuation commit. Original `3a1e5f58` remains on the requested branch. Unrelated tracked edits and untracked Finexer/video/Premiere/handoff work remain untouched. Memory gets one new task note and a pointer in `MEMORY.md`. No push, merge or deployment.
