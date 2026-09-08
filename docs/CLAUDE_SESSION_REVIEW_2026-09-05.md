# Review of the September monetisation and marketing session

Reviewed 5 September 2026 against committed HEAD `b6a0273a`. The direction is reasonable: defer the giveaway, stop selling unavailable features, and measure the promo ending. The release and measurement claims are stronger than the evidence supports.

This was a source and test review. I did not independently inspect App Store Connect, RevenueCat configuration, the live PostHog dashboard, or deployed function source. No product code, production configuration, messages, or migrations were changed. Existing uncommitted work was preserved. Tests ran against a temporary export of HEAD using the installed dependencies.

## Findings, in priority order

### 1. P1: the committed application cannot be reproduced from tracked source

The committed `app/(tabs)/index.tsx:1` imports `../../lib/withDeadline`, but `git ls-tree HEAD lib/withDeadline.ts` returns no entry. That file exists only as untracked local work. The import originated in `04a0b108`, before the monetisation commits.

The current working directory passes `tsc --noEmit`; the exported committed tree fails with TS2307 for this missing module. It also reports four `hovered` typing errors in the committed Pressable/CreditCardDashboardCard code with the installed dependencies. Therefore a passing check in this mixed working directory does not establish that the pushed commit passes. This does not establish whether an already uploaded EAS bundle included the local file.

Fix: include the required helper and resolve the committed typing errors, then validate an isolated checkout before the next app build. Keep this separate from applying the planned-cashflows migration, which remains correctly deferred.

### 2. P1: “What sells” does not measure actual paid conversions

Evidence:

- `components/ProPaywallModal.tsx:316` emits `subscription_started` for a successful purchase, including free trials, then emits `free_trial_started` at line 325.
- `supabase/functions/revenuecat-webhook/index.ts:120` also emits `subscription_started` for INITIAL_PURCHASE, including TRIAL. The event is not deduplicated against the client event.
- `scripts/posthog/setup.mjs:532` defines the funnel as paywall → free trial → subscription started. That reverses the client emission order and makes the final step dependent on a later event, such as the webhook, rather than payment.
- The paid-products chart at line 541 counts total `subscription_started` events, so app and webhook can count one acquisition twice.
- The webhook already emits `trial_converted` for RENEWAL with `is_trial_conversion=true`; this dashboard ignores it. Its event properties also omit the originating paywall trigger.
- `scripts/posthog/lib.cjs:208` joins the feature table only by feature. It counts separate populations within a date range, without requiring the same person to complete steps in order. It is a reach table, not a conversion funnel.

Fix: separate client checkout completion from server-confirmed trial and payment events. Deduplicate webhook events by RevenueCat event ID, carry environment and product data, and persist/join purchase attribution to the actual paid event. Count non-trial initial purchases and trial conversions separately, excluding sandbox. Build conversion denominators from the same users in the correct order and a defined conversion window. Keep the current feature table only if relabelled as reach.

RevenueCat documents the distinction between `period_type` and renewal `is_trial_conversion`: [event field reference](https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields).

### 3. P1: introductory offer metadata is treated as a guaranteed free trial

`components/ProPaywallModal.tsx:370` derives trial days from the offer period without checking `introPrice.price === 0` or store eligibility. The same logic appears on the plan cards and in trial analytics/reminder scheduling. A returning buyer who already used a trial can therefore see free-trial language although Apple will charge immediately. If the paid introductory offer suggested by the runbook is configured, its paid introductory period will also be described as a free trial.

Fix: check product-specific introductory eligibility, distinguish free trial from paid introductory pricing, and generate the card, CTA, disclosure and reminders from one resolved offer model. Confirm the purchased entitlement actually has a trial before scheduling a trial reminder. The store applies eligibility independently; see [RevenueCat offer guidance](https://www.revenuecat.com/docs/subscription-guidance/subscription-offers).

### 4. P2: annual default is not honoured while packages load

The CTA is enabled until a purchase is in progress (`components/ProPaywallModal.tsx:593`). Before offerings resolve, it says “Get Annual — Best Value”, but `handleSubscribe` at line 304 chooses the first non-family package when `selectedPkg` is null. If monthly or student comes first, the tap opens checkout for that product. The normal selection logic prefers regular annual, but the purchase fallback does not.

Fix: disable checkout until a displayed, explicit selection exists; use one selection policy for all paths. Test slow offering loads and an offering ordered student/monthly/annual. The Apple confirmation sheet remains a confirmation step, but opening it for a different plan is still a conversion and trust defect.

### 5. P2: promo banner stays stale across expiry and purchases

`components/PromoBanner.tsx` evaluates the date, dismissal and entitlement in a mount-only effect. It has no foreground, day-boundary or subscription-change refresh. A dashboard that stays mounted across sessions can retain an old phase or show “Keep Pro” after a successful purchase. Its quiet phase also skips the comped-account lookup, contrary to the runbook's “hidden in every phase” claim.

Reproduction: mount two days before expiry, advance the clock past expiry, simulate foreground without remounting, and expect the expired headline. A temporary regression test fails because the expired headline is absent. The existing phase tests remount, so they do not cover this behaviour.

Fix: refresh on foreground and relevant entitlement/account changes, schedule the next date boundary while active, clear stale state when no longer eligible, and retain the separate dismissal keys. Verify a purchase hides the banner and a final-day dismissal does not suppress the expired phase.

### 6. P2: broadcast guard is not atomic and failed sends consume the phase

`supabase/functions/promo-expiry/index.ts:235` checks whether the phase was sent; delivery happens at line 307; only afterwards does line 313 upsert the guard. Concurrent requests can both observe no row and both broadcast. Separately, the shared sender returns failure counts for transport failures; this function still records the phase even if no pushes were accepted, causing a normal retry to receive `already_sent`.

Fix: claim a phase atomically before sending, record per-recipient attempt/outcome information, and allow targeted retry of known failures. Do not blindly resend recipients whose delivery is uncertain. A phase lock alone prevents overlapping sends but does not solve crash/retry handling.

## Marketing and product improvements

### Treat £1.28 as an assumption-driven scenario

The arithmetic is correct for 2.7% × £5.94 × eight months, but the inputs do not establish measured lifetime value:

- Subscriber/MRR observations are from June/July, while activity is from September. The table lists six payers plus one trial next to seven paid conversions; reconcile these counts before using the rate.
- Eight months of subscriber life is assumed from a very small sample.
- The model assumes monthly pricing, although regular annual is now the default and student annual is available. At the same 2.7% conversion and assumed 15% commission, a single £49.99 annual payment contributes about £1.15 per install; a £29.99 student annual contributes about £0.69, before taxes, refunds, service costs or later renewals. These are first-payment scenarios, not replacement LTV estimates.
- Store proceeds must include applicable taxes; 85% of the sticker price alone is not a verified net receipt. Use actual financial reports and variable AI/voice costs to model contribution. [Apple proceeds guidance](https://developer.apple.com/help/app-store-connect/manage-subscriptions/offer-auto-renewable-subscriptions/).

Retain the decision to defer the giveaway, but replace “neither pays for itself” with “neither is supported by the current evidence at the modelled costs”. September purchases are technically possible: promo users can buy through Keep Pro. The promo affects motivation and measurement; it does not prohibit purchasing.

### Separate transaction activity from product retention

“Three of 194 users active” means three with the measured transaction activity, not necessarily three app users. Historical imports and automatically created transactions can also distort a transaction-only retention definition. The document does not preserve enough query detail to assess transaction date versus insertion date, source exclusions, internal users, or exact D7/D30 windows.

Save reproducible cohort queries and measure intentional activity such as viewing the runway, reviewing spending or making a plan on a later day. Report cohort size, date window and event definition beside each percentage. Speak to both retained and lapsed students before tightening gates; this review does not authorise contacting them.

### Make October a learning milestone, not an automatic spending trigger

With about 41 active users, one conversion moves the headline rate by 2.44 percentage points. Per-feature samples are smaller still. Thresholds such as 2% and 5% are too brittle to justify changing free caps or forcing a hard paywall on their own.

Freeze an eligible September cohort, exclude existing payers/comped accounts, and measure exposure, trial starts, first payments and subsequent retention. Separate people who received the new app build. Allow every trial to mature: an October 14 seven-day trial cannot count as a paid conversion by October 15. Promo conversion is useful evidence from an existing cohort, not an unbiased forecast for newly acquired users.

For the pilot, record creative fees, rights, media spend, attributed paid installs and organic installs separately. £300 media at £3 CPI buys 100 paid installs; the document's 200-install base needs another 100 organic installs, which should be explicit. The stated £300 stop line also excludes £700 already allocated to assets/rights. Start with fewer creatives and release the next spend only after attribution and activation are verified. Do not scale solely because CPI and D7 pass while contribution remains below acquisition cost.

### Simplify the paywall around the feature that prompted it

The paywall renders the entire filtered catalogue and a comparison table before the plan selector. Lead with the actual trigger and two or three relevant benefits, then present price, eligible trial terms and checkout together; move the full list behind expansion. The annual trial currently appears in disclosure but is omitted from the annual card and regular annual CTA. Surface it consistently when eligible. The comparison currently receives a bare annual total while competitors show monthly prices; include the billing period or compare equivalent monthly amounts with annual billing clearly stated.

## Verification and next actions

All six existing promo/catalogue/score/PostHog suites passed: 68 tests. These checks do not validate payment semantics, a live purchase, the delivered binary, or broadcast concurrency. The additional temporary foreground/expiry regression fails as described above. The working-directory type check passes; the committed export fails as documented.

Recommended order: make the committed build reproducible; correct actual-payment analytics and purchase terms; fix banner refresh and push retry handling; then validate the release on a device with eligible, ineligible and paid accounts. Verify App Store product approval/availability and the binary containing these changes independently from edge-function deployment. Use the resulting cohort evidence to decide whether to fund a small acquisition experiment.
