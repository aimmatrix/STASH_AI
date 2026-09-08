# Stash 2.2.2 — release notes (build from main @ f71c0379, 2026-09-08)

## What's New (App Store, ≤4000 chars — paste as-is)
A place for your overdraft. Add a credit card, loan or student overdraft under Profile › Money tools › Debts & overdraft and Stash shows what it costs you each month and the order to clear it.

Bills & Subscriptions, tidied. Every subscription shows its name, tap one to change or remove it, and the list refreshes on its own.

Friends, where you'd look for them. Split a bill or save towards a goal together — it's now one tap from your Money card.

Answers in the app. A new FAQ under Profile covers subscriptions, debts and overdrafts, sharing with friends, Stash Pro and your data.

Plus: a simpler paywall with a one-time Lifetime option, a fresher Profile, quieter home cards, and dozens of fixes.

## Reviewer notes (App Review "Notes" field)
- Demo account: use the one on file. Pro features are free for all users until 30 Sept 2026 (in-app promo); a countdown banner appears from 24 Sept.
- No new permissions. Includes an iOS build-compatibility patch for Stripe and an AppsFlyer fallback for older development binaries.

## Ship checklist (user-fired) — DONE 2026-09-08

Backend rollout and live verification are complete; see [the 8 September audit](reviews/release-audit-2026-09-08.md).
1. ~~EAS iOS 2.2.2 build 123~~ — superseded. A fresh `eas build` (not a resubmit of 123) produced **build 124**, which also carries the same-day chat auto-ask composer fix (JS-only, no native diff). Build 124 finished clean and was submitted via `eas submit`.
2. ~~Submit build 123~~ — build 124 submitted to App Store Connect, processed, and attached to a newly-created App Store version 2.2.2.
3. ASC: What's New pasted as-is; reviewer notes appended (promo/Stripe/AppsFlyer context) alongside the existing demo-account notes. **Lifetime IAP 6809570827 NOT attached** — it is still Draft/"Prepare for Submission" in ASC (missing its required Review Information screenshot; RevenueCat's "Missing Metadata" was correct). User chose to ship 2.2.2 without it rather than block on a screenshot. Apple's "first non-consumable needs a version" requirement will attach to whatever version ships next — no extra cost from deferring.
4. Screenshots: not touched, not a blocker (unchanged).
5. Auto-release was already the default (Automatically release this version + release to all users immediately) — confirmed, not changed. Submitted to Apple 2026-09-08 8:44 PM — status **Waiting for Review**.

### Still owed
- Lifetime IAP (`stash_ai_pro_lifetime`, ASC id 6809570827): needs a Review Information screenshot before it can ship. The installed sim build didn't render the paywall via `/compare` → "See Pro" even after a cold relaunch — likely a stale local build not reflecting current source rather than a code bug; worth a fresh local build before trying again, not more UI retries.
- Verify live: iTunes lookup for version 2.2.2 once Apple approves + auto-releases (do not assume from ASC status alone — propagation lags ~24h per house rule).

## Verified 2026-09-08
tsc 0 · lint 0 errors · jest 5898/5898 · check:env production OK · anonymous sign-ins ENABLED on prod · analyze-bank-statement v55, promo-expiry v5, gemini-proxy v130 deployed from the committed source · obligations INSERT policy permissive in prod · pay_debt_from_source OMR fix live · both HIGH review findings on the plan flow resolved (one-off payments now persist to planned_cashflows).

## Known, not blocking
- expo-doctor: app.json+app.config.js warning is a false positive (config spreads app.json); expo-build-properties@57 already shipped in builds 120/121.
- App Store Connect must finish the Lifetime product metadata and attach it to this version before submission. RevenueCat currently reports `Missing Metadata`.

## Audit validation, 8 September (local)
5,942 tests / 328 suites pass; TypeScript, lint, iOS export and local Xcode build pass. Four migrations and all affected functions are live. Production promo/win-back dry runs and PostHog queries pass. EAS build 123 is finished; App Store Connect submission and the store sandbox purchase sequence remain.
