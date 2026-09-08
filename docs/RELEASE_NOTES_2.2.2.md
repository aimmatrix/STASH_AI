# Stash 2.2.2 — release notes (build from main @ f71c0379, 2026-09-08)

## What's New (App Store, ≤4000 chars — paste as-is)
A place for your overdraft. Add a credit card, loan or student overdraft under Profile › Money tools › Debts & overdraft and Stash shows what it costs you each month and the order to clear it.

Bills & Subscriptions, tidied. Every subscription shows its name, tap one to change or remove it, and the list refreshes on its own.

Friends, where you'd look for them. Split a bill or save towards a goal together — it's now one tap from your Money card.

Answers in the app. A new FAQ under Profile covers subscriptions, debts and overdrafts, sharing with friends, Stash Pro and your data.

Plus: a simpler paywall with a one-time Lifetime option, a fresher Profile, quieter home cards, and dozens of fixes.

## Reviewer notes (App Review "Notes" field)
- Demo account: use the one on file. Pro features are free for all users until 30 Sept 2026 (in-app promo); a countdown banner appears from 24 Sept.
- No new permissions. No native module changes since build 121 (JS-only release).

## Ship checklist (user-fired)
1. `eas build --platform ios --profile production` (autoIncrement → build 122). Native diff since 121: none.
2. `eas submit --platform ios --profile production` → App Store Connect.
3. ASC: paste What's New above; add reviewer notes; confirm lifetime IAP 6809570827 is attached to the version if not already ("Add for Review").
4. Screenshots: only if reshooting per docs/APP_STORE_LISTING_2026-09-05.md — not a blocker.
5. Must be live before 24 Sept 2026 (promo countdown is client code). Today is 8 Sept — submit today, expect review inside 48h.

## Verified 2026-09-08
tsc 0 · lint 0 errors · jest 5898/5898 · check:env production OK · anonymous sign-ins ENABLED on prod · analyze-bank-statement v55, promo-expiry v5, gemini-proxy v130 deployed from the committed source · obligations INSERT policy permissive in prod · pay_debt_from_source OMR fix live · both HIGH review findings on the plan flow resolved (one-off payments now persist to planned_cashflows).

## Known, not blocking
- Runway: a subscription auto-billed today still counts as everyday spend (billReserves only recognises planned_cashflows 'recorded'). Pre-existing.
- expo-doctor: app.json+app.config.js warning is a false positive (config spreads app.json); expo-build-properties@57 already shipped in builds 120/121.
- Referral invite code has no entry field in the new onboarding.
- Bills are written with currency_code 'GBP' regardless of display currency.
