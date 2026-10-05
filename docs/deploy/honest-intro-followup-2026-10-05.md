# Honest introductory offers and referral recovery — 5 October 2026

Worktree `/Users/ammad/Downloads/Projects/STASH_AI-monthly-intro`, branch `ota/monthly-paid-intro-399-on-main`. Local implementation commits `9c0e00f0`, `86a8fdf3`, `e3cd9b64` and `9e45a2c8`. No push, OTA publication, edge deployment or RevenueCat/store-console changes.

## Status update — 5 October 2026, ~09:30 UTC (read this first)

- **iOS OTA: already published, do NOT prepare or publish again.** Served production manifest for iOS runtime 2.3.0 is update `01a109d0-c500-7b26-84c4-3b7f2ed06051`, group `7d310140-1d1c-4334-aab3-474ab0cce496`, created 2026-10-05T02:07:19Z, message "Honest monthly intro copy and referral offer code", `gitCommitHash` `ae501b76` (this branch's HEAD). Its launch-asset hash (`2ljqsAGoUCtyLBUykRw7f7KeE33S7KtgaLwbR7CsCCQ`) equals the SHA-256 of the launch bundle in both `dist/ota-5MBezp` and `dist/ota-bFwe7m` (byte-identical, identical `ota-verified.json`), so the live bytes are the sealed candidate. Previous group `0ed3547c-e5d7-4b05-81b4-88a1836e1dcc` ("Monthly paid intro £3.99") is the rollback target. Verified by fetching the served manifest and `eas update:list`; nothing was re-exported or re-published. No record of the real-device acceptance in "Owner steps" 1 exists.
- **`lifecycle-push` edge function: DEPLOYED by the owner at 2026-10-05 09:32 UTC (v47) and verified:** `supabase functions list` shows v47; a fresh `--use-api` download of all nine bundled files is byte-identical to this worktree; an unauthenticated POST returns 401. The dry-run preview was not run. The remainder of this bullet is the pre-deploy record. Originally: not deployed (blocked for Claude by the auto-mode classifier). Live was v46 (2026-09-29 12:19:21 UTC). A fresh `supabase functions download` compared with this worktree shows 8 of 9 bundled files identical; only `_shared/lifecycleTouches.ts` differs, and that diff is exactly this copy fix (English `email_d3_trial` and `email_d7_invite` in all eight languages). So live still sends "Start free trial" (d3) and "you both get two weeks of Pro / 14 days" (d7). Owner command (run from THIS worktree, never from `STASH_AI-main`, whose `lifecycleTouches.ts` lacks the d7 fix):

  ```sh
  cd /Users/ammad/Downloads/Projects/STASH_AI-monthly-intro && supabase functions deploy lifecycle-push --project-ref inilmwnucqhxdnznlidt --use-api --no-verify-jwt
  ```

  Then verify: `supabase functions list` shows lifecycle-push v47; re-download and diff, `lifecycleTouches.ts` must now match this worktree; an unauthenticated POST returns 401 (boots, `_shared` imports resolve). Do not deploy `promo-announce-email`, `review-ask-email` or `tips-announce-email` from the dirty `STASH_AI-main` checkout (stale base, would regress the Resend 2/s fix).

## Urgent: the signup promise is already live

`components/onboarding/plan/screens/SavePlanScreen.tsx:409` unconditionally said **“Create an account to keep it. Then try Pro free for 7 days.”** This screen appears before a store product or eligibility has been read. `git show origin/main:...` (9e5f4276) and `git show 1e9e6d02:...` both contain that exact line. It predates the referral work and is in the source of owner-published OTA `01a108aa-9e30-7475-b2c1-0cca469ec322`, group `0ed3547c`, runtime 2.3.0. The earlier simulator candidate also visibly reproduces it. This is an urgent live-copy correction for the owner. The embedded App Store binary was not independently extracted: the shipped-source comparison is not a fresh binary inspection.

The fix says **“Create an account to keep your plan.”**, translated into ar/de/es/fr/it/nl/tr, with English as source. Store-specific terms remain on the actual offer and purchase buttons.

Trace and ruled-out causes:

- `lib/onboardingOffer.ts` filters to monthly products, distinguishes regular/student, and passes that exact product to `freeTrialDays`. Annual being first in the catalogue cannot supply the monthly trial. Student pricing only appears when the server switch and student product exist, and requires verification before purchase.
- `lib/trialEligibility.ts` requires confirmed iOS eligibility and `introPrice.price === 0`. The £3.99 intro period is not a free-trial fallback, in either inspected historical version or the candidate. Monthly paid-intro terms already show store-formatted £3.99 first month, then £6.99/month in the UK when confirmed eligible; unknown/ineligible states show regular pricing. An eligible annual product with a real trial still advertises its own trial.
- `components/onboarding/OfferStep.tsx` uses the selected offer's days and package. Post-purchase trial duration now requires `isTrial` and a future entitlement expiration; missing expiration cannot reuse the pre-purchase offer's duration.
- `components/ProPaywallModal.tsx` computes trial/paid-intro terms from the selected package (or selected Play student option), and schedules reminders only from a confirmed running purchased trial.
- `lib/proWelcome.ts` is the event/persistence layer; `components/pro/ProWelcomeModal.tsx` says “Your personal AI financial team is ready.” It does not promise free days. No welcome copy change was needed.
- `lib/notificationService.ts` no longer schedules a “2 days left” push for missing/invalid/short trial duration. The valid seven-day trial remains covered. `ReminderStep` receives a confirmed trial only; skipping or buying paid monthly does not create a trial reminder.
- `components/plan/PlanProCard.tsx` previously labelled every active trial “7 days free”; it now says “Pro trial active” or “Pro trial · ends {date}”, without inventing a length. Other seven-day matches are nickname cooldowns, expense lookback windows, or user-entered merchant subscription tracking. Promotional Pro windows remain conditional on actual eligibility.

## Referral flow: fixed versus documented

Fixed: a small local `{userId, openedAt, wasPro}` record, keyed by user id, is written before opening Apple. It expires after ten minutes; sign-out removes pending records, and success/link-open failure clears the relevant record. A headless root host resumes a bounded watch on cold launch after auth resolves, including when Home is the launch route. The existing invitation host owns live App Store returns. Account changes/unmount cancel in-flight follow-ups; identity is checked before receipt synchronization and again before events/welcome. A Pro baseline does not generate a new-trial celebration. Both trial and legacy server Pro grant payloads now carry the recipient user id; unscoped legacy blobs are retired. Stored invitations survive transient auth failures and are consumed only after the ready host and authenticated account match; live listeners can reject delivery so the flag remains replayable. No new global state machine, native module or dependency.

The watcher checks at 0/3/8/15/30/60 seconds, with a 75-second absolute stop and individual 4–8 second deadlines on auth, receipt sync, cache invalidation and subscription reads. A cancelled, rejected or capped redemption produces no alarm. After exhaustion the open invitation becomes the normal **View Pro plans** action; Exhaustion retains the flag until its ten-minute TTL so a cold relaunch can retry after a slow/offline receipt read; cold recovery refreshes entitlement quietly and leaves the ordinary dashboard paywall entry available. Restore purchases remains the recovery path for receipts that arrive later.

Outgoing referral and campaign shares and the referral-page note no longer promise a free week to recipients whose store eligibility is unknown.

Obsolete “both get 14 days” copy was also removed from the add-friend banner and both goal-invitation prompts, with a translated statement directing users to actual rewards and eligibility in the app.

The iOS button remains reachable only from the server `redeem_referral` result `linked`, with an account-scoped payload. Negative-result and cross-account tests remain in place. `buildOfferCodeRedeemUrl` has one production caller, the referral invitation modal. The URL, code and referrer identity are absent from this flow's analytics properties, logs and pending flag. Reconciliation reports only `referred_by_linked: true | false | null` and observes a running trial, not proof of redemption of this specific code.

Owner-confirmed App Store configuration: `STASHFRIENDWEEK`, `stash_ai_pro_monthly`, one week free, new subscribers only, 500 redemptions, no end date. No console changes were made. Apple remains authoritative for eligibility and the displayed renewal terms.

**Documented only — unique one-time codes:** replace the bundled shared code with an authenticated issuance endpoint that verifies `profiles.referred_by`, atomically reserves a code from a private imported inventory, returns the same reservation on retries, and rate-limits requests. Keep inventory/issuance history private; replenish codes through owner-controlled App Store operations; reconcile receipts and support cancelled/unused claims. A unique code limits the damage from sharing; it does not bind Apple's redemption to a Stash identity. Engineering planning estimate: 3–5 implementation days plus 1–2 QA/operations days (4–7 person-days total), subject to an API/inventory spike. Cash cost equals the owner's engineering rate times that effort, plus existing backend/monitoring usage and ongoing inventory/support work; this is an estimate, not a vendor quote. Not built here.

## Files and automated verification

Changed production areas: signup and active-trial copy; supplemental/onboarding translations; OfferStep confirmed-trial result; notification scheduling guard; referral invitation host/modal and redemption watcher; new `lib/pendingReferralRedemption.ts` and `components/referral/PendingReferralRedemptionHost.tsx`; root mount and AuthContext sign-out cleanup; lifecycle email catalogue. Added/updated tests cover selection/eligibility, paid intro, trial absence, annual trial retention, persistence/expiry/relaunch/sign-out, quiet rejection fallback, reminder guards and translated copy. `git diff --stat 58af5ab6..9e45a2c8` lists the complete implementation/test delta, including review fixes.

- `npx tsc --noEmit`: exit 0.
- ESLint on all changed and untracked JS/TS files: exit 0, 0 errors, 34 warnings (existing test import/require conventions and one pre-existing unused catch binding).
- `npx jest referral paywall OfferStep onboarding introOffer trialEligibility i18n lifecycle notificationQuietAmounts --runInBand`: exit 0, 55 suites, 4,285 passing / 2 skipped tests.
- `npm run test:release`: exit 0, 3 suites / 20 tests.
- `git diff package.json package-lock.json`: empty. Also no native/plugin/dependency/runtime delta against `9e5f4276` in app.json, ios, android or plugins.
- Initial run: exit 1, 14 assertions failed (asynchronous callback expectations, duplicate translation ownership, stale informal-register allowlists); corrected. Second run: exit 1, one new paywall assertion missed existing Unicode price-isolation characters; corrected. Third run passes; the post-review run also passes with one additional auth-retry regression. TypeScript initially caught two test callbacks returning Array.push’s number after delivery acknowledgments were made explicit; both fixtures now return void, and the final typecheck exits 0. The first and final broad runs emitted Jest’s async-handle warning despite completing; a focused `npx jest referral --runInBand --detectOpenHandles` exited 0 with all 95 tests passing and no open handle reported. No referral leak was identified. A final full run with `--detectOpenHandles` also exited 0 with all 4,285 tests passing (2 skipped) and no open handle reported.
- Adversarial pass 1: `needs-attention`; fixed lost invitations on auth failure and premature recovery retirement. The shared-code bypass is the owner-accepted, documented scope constraint. Pass 2 also returned `needs-attention`: stale 14-day banners and unscoped legacy grants are now fixed and tested. Pass 3 returned `needs-attention` for unconditional free-week wording in outgoing shares. The generic referral share, Summer Challenge share, back-to-school share and referral-page note now use eligibility-neutral copy in every language, with regression coverage. All genuine findings from the three passes were fixed. **The last external verdict predates the final share fix; no fourth pass was run**, respecting the limit. Review wrappers exited 0; that indicates successful review execution, not an approval verdict.
- **No new `dist/` artifact exists.** Automatic approval review rejected `npm run ota:prepare -- --platform ios` before execution because it exports application source maps to the configured Sentry destination. Explicit source-map-upload approval has been requested and remains pending. This was not bypassed with a bare export, dotenv fallback or publication. Every existing candidate, including `dist/ota-KN4NUK`, is stale for this fix.

Implementation and test files changed:

- `__tests__/i18nInformalRegisterOutsideTables.test.ts`
- `__tests__/notificationQuietAmounts.test.ts`
- `__tests__/onboardingOfferStep.test.tsx`
- `__tests__/onboardingPaidIntroRegression.test.ts`
- `__tests__/paywallLifetime.test.tsx`
- `__tests__/referral.test.ts`
- `__tests__/referralDeepLink.test.tsx`
- `__tests__/referralGrantedModal.test.tsx`
- `__tests__/referralI18n.test.ts`
- `__tests__/referralOfferRedeem.test.ts`
- `__tests__/referralPendingRedemption.test.tsx`
- `app/(tabs)/goals/[id].tsx`
- `app/_layout.tsx`
- `app/add-friend/[username].tsx`
- `app/profile/referrals.tsx`
- `components/onboarding/OfferStep.tsx`
- `components/onboarding/plan/screens/SavePlanScreen.tsx`
- `components/plan/PlanProCard.tsx`
- `components/referral/PendingReferralRedemptionHost.tsx`
- `components/referral/ReferralGrantedHost.tsx`
- `components/referral/ReferralGrantedModal.tsx`
- `constants/i18n/onboardingSpendStrings.ts`
- `constants/i18n/supplementalStrings.ts`
- `context/AuthContext.tsx`
- `lib/notificationService.ts`
- `lib/pendingReferralRedemption.ts`
- `lib/referral.ts`
- `lib/referralOfferRedeem.ts`
- `supabase/functions/_shared/lifecycleTouches.ts`

The new report and the superseded prior handoff are the documentation changes.

## Simulator evidence and limitations

Before-fix screenshot: `/tmp/stash-before.png`.

The existing booted **STASH OTA EeiIPU QA** simulator (iOS 26.4, id `15419D23-04C5-4EF2-8B55-21DC2CB77698`) visibly reproduced the old signup line. It is on the account-creation screen. No sign-out or real account creation was performed. The corrected candidate was not installed because preparation is blocked, so there are no new-candidate simulator screenshots and no claim of simulator acceptance. A fresh authenticated non-referred OfferStep/paywall/after-skip flow and Apple redemption require owner test accounts; unit tests cover those states. A simulator cannot establish Apple's successful offer-code redemption or real billing.

Default/empty/loading/error states retain honest copy and one primary action. The fallback invitation has one **View Pro plans** CTA and a quiet dismiss button. The signup code disclosure remains secondary. Arabic, largest text sizes, VoiceOver, and the existing referral card's no-scroll layout need device verification; these are remaining layout/accessibility checks, not claimed passes.

## Owner steps — in required order

1. **Real-device acceptance first.** Use a compatible iOS 2.3.0 release binary and the exact newest sealed candidate. Record build/runtime/artifact. With a fresh normal Stash account and eligible Apple account, verify signup makes no free-day promise; monthly shows and charges **£3.99 for the first month, then £6.99/month**, with no free-trial welcome/reminder. Confirm annual still shows its real trial only when eligible. With a separate referred account, link the referral server-side, redeem **STASHFRIENDWEEK**, verify Apple's sheet shows **one free week then £6.99/month**, with no extra £3.99 period, return and confirm a future `TRIAL` entitlement, Pro refresh, one welcome/reminder and `referred_by_linked=true`. Repeat kill-in-App-Store/relaunch within ten minutes on Home, cancellation, cap/rejection, link failure, offline/Restore and account switch. Check cold launch/background/return and Sentry delivery. The simulator cannot verify Apple's redemption sheet or billing.
2. **Owner publication — DONE (superseded by the status update above):** the sealed `dist/ota-5MBezp` bytes are live as update `01a109d0-c500-7b26-84c4-3b7f2ed06051`, group `7d310140-1d1c-4334-aab3-474ab0cce496`, iOS runtime 2.3.0, from `ae501b76`. There is nothing to prepare or publish. All other dist directories, including `dist/ota-KN4NUK`, are stale. Rollback target: group `0ed3547c`; the older `74f40be9` must be reconfirmed applicable before use. Step 1's real-device acceptance still has to happen against the live update.
3. **Lifecycle deployment:** deploy `supabase/functions/lifecycle-push` using the corrected shared `lifecycleTouches.ts`; that one function sends both lifecycle push and email. The earlier paid-intro change already replaced `email_d3_trial`'s unconditional free-trial subject/body/CTA locally, while this change also removes `email_d7_invite`'s obsolete two-week promise in all languages. An iOS OTA cannot deploy edge code. **Still pending as of 5 Oct ~09:30 UTC: live is v46; see the exact command and checks in the status update above.** Optionally run the function's dry-run preview afterwards (needs the cron bearer, which must never be pasted into a transcript or committed). No mail/push send was performed.
4. **Android delivery:** the Android invitation fix from `58af5ab6` remains verified by regression tests: quote only the actual default purchase's eligible trial and renewal terms; paid/unknown offers use **View Pro plans**. This export is iOS only and cannot deliver it. The configured Android binary is **versionCode 17 / runtime 2.3.0**. An installed compatible vc17/runtime-2.3.0 binary needs a separately prepared/tested **Android OTA** on its actual channel, containing this branch. A replacement Play build must include these changes and use a versionCode higher than the current Play maximum (**at least 18 if 17 is the latest**); runtime follows the new build's appVersion. This is not permission to ship another vc17 binary. Installed Play/channel state was not verified, and no Android export/build was produced here.
