# Stash Pro Lifetime (pay once) — plan and runbook, September 2026

Decision (founder, 7 Sept 2026): Pro is sold as **Monthly £6.99 (7-day free trial)** or **Lifetime, paid once**. Lifetime is the preselected card. Annual stays live in App Store Connect for existing subscribers but leaves the RevenueCat offering. The unreleased student annual is shelved.

| | Product id | Type | Price (GBP anchor) |
|---|---|---|---|
| Monthly | `stash_ai_pro_monthly` (ASC 6760988673) | auto-renewable, 7-day free trial | £6.99 |
| Lifetime | `stash_ai_pro_lifetime` (ASC 6809570827, created 7 Sept 2026: all territories, en-US localisation, Family Sharing off, price schedule set) | **non-consumable**, no trial, Family Sharing OFF | **£39.99 founding until 15 Oct 2026**, then **£59.99** (scheduled ASC price change) |
| Annual (kept, hidden) | `stash_ai_pro_yearly` (ASC 6761076442) | auto-renewable | £49.99 |

Why: 263 users lose promo Pro on 1 Oct and 39 of them are active; a one-time price with a real deadline is the only urgency lever a non-consumable allows (no intro offers). AI cost per active Pro user is roughly £0.20–£0.45 a month, so £39.99 (about £28 net after VAT and the 15% Small Business rate) covers years of typical use once the 30-day fair-use buckets exist.

## How a lifetime owner is represented

`profiles`: `is_pro = true`, `subscription_status = 'active'`, `subscription_current_period_end IS NULL`, `pro_plan = 'lifetime'`, `subscription_tier = 'pro'`. No `recurring_payments` / `subscriptions` "Stash AI Pro" row (paid once, nothing to bookkeep). RevenueCat: entitlement `stash_ai_pro` with `expires_date = null`, `product_identifier` containing `lifetime`.

Payer definition for reporting from now on: RevenueCat active subscriptions **plus** RevenueCat non-subscription purchases of `stash_ai_pro_lifetime`. MRR alone under-reads.

## What changed in code (commits of 7 Sept 2026)

- `lib/subscription.ts` — `isLifetimePackage`, `isLifetimeEntitlement`, `detectCycle → 'lifetime'`, `SubscriptionStatus.lifetime`; the recurring-row sync writes nothing for lifetime and clears old Stash Pro rows.
- `components/ProPaywallModal.tsx` — lifetime card (`{price} once`, "Pay once" / "Founding price until {date}" from `offering.metadata.founding_ends_at`, "Pays for itself in N months"), lifetime preselected, CTA "Get Lifetime — Pay Once", one-time-purchase disclosure instead of the auto-renew paragraph.
- `app/upgrade.tsx` — no longer presents the RevenueCat-hosted paywall (that template cannot describe a non-consumable correctly); routes into the in-app paywall.
- `app/customer-center.tsx`, `components/pro/ProWelcomeModal.tsx` — lifetime owners see "Yours for good", Restore purchases, and no manage / cancel / exit-survey flow.
- `lib/analytics.ts` — `subscription_started.plan`, `paywall_viewed.default_package = 'lifetime'`, AppsFlyer `af_purchase` (not `af_subscribe`) for lifetime.
- `supabase/functions/revenuecat-webhook` — handles `NON_RENEWING_PURCHASE` (and any active event whose product carries `lifetime`): writes the row above and clears recurring rows; a refund arrives as `CANCELLATION` with no expiry and revokes; `pro_plan` written for every plan.
- `supabase/functions/_shared/auth.ts` — the RevenueCat backfill persists `pro_plan = 'lifetime'` when RC reports an open-ended lifetime entitlement.
- `supabase/functions/promo-expiry`, `scripts/send_promo_ending_email.sql` — lifetime owners excluded from the "your free Pro ends" pushes and email.
- `supabase/functions/gemini-proxy`, `analyze-bank-statement` — 30-day fair-use buckets: 2,500 Gemini calls and 100 statement scans per user per rolling 30 days (about 40× a typical active month).
- `supabase/migrations/20260908010010_lifetime_pro_plan.sql` — `profiles.pro_plan`; both guard triggers protect it; the four `protect_*_pro_window` triggers return early for a lifetime row (otherwise any profile update during the promo turned the NULL period end back into a dated one); `rate_limit_hit` keeps rows 31 days so the monthly buckets can count.

## Deploy order (each step waits for the previous)

1. **Migration** `20260908010010_lifetime_pro_plan.sql` (pull live definitions first if anything touched those triggers after 7 Sept). Confirm with `select pro_plan from profiles limit 1` and that `rate_limit_hit`'s prune interval reads `31 days`.
2. **Edge functions**: `revenuecat-webhook`, `sync-entitlement` (pulls `_shared/auth.ts`), `promo-expiry`, `gemini-proxy`, `analyze-bank-statement`. Probe each with a wrong bearer/JWT and expect 401.
3. **App Store Connect** (founder-approved steps): create non-consumable `stash_ai_pro_lifetime`, reference name "Stash Pro Lifetime", display name "Stash Pro Lifetime", description "Pay once. Keep Stash Pro for as long as it is offered.", GBP £39.99 with a scheduled price change to £59.99 effective 16 Oct 2026, Family Sharing OFF, review screenshot of the lifetime card, then Add for Review together with the next binary.
4. **RevenueCat** — DONE 7 Sept 2026: product `stash_ai_pro_lifetime` (prod2d1d0d896d, App Store app app1f33d84b62, Non-consumable) attached to entitlement `stash_ai_pro`; new offering **`lifetime`** (ofrng53ab9ea2bc, "Monthly + Lifetime (pay once)") holding `$rc_monthly` → stash_ai_pro_monthly and `$rc_lifetime` → stash_ai_pro_lifetime, metadata `{"founding_ends_at": "2026-10-15T23:59:59+01:00"}`. It is NOT the current offering; `default` (ofrng9e027ce4d5) stays current so no existing build can see the lifetime package.
5. **EAS build + App Store release** (needed before 24 Sept anyway for the promo-expiry sequence). Once the build is live in the store: in RevenueCat set offering `lifetime` as **Current** (existing annual subscribers keep renewing regardless). **Before changing Current, verify older builds can handle the new offering or target it by app version.** The client reads `offerings.current`; merely retaining an offering named `default` does not keep older versions on it. Add the ASC review screenshot of the lifetime card to product 6809570827 and press Add for Review with that binary.
6. **Verify** with a sandbox account: purchase → webhook `NON_RENEWING_PURCHASE` → profile row as above and no Stash Pro recurring row; restore on a second device; refund in sandbox → `CANCELLATION` → `is_pro=false`, `pro_plan=null`; a profile update while the promo runs leaves `subscription_current_period_end` NULL.
7. On 16 Oct: confirm the ASC price change applied and clear `founding_ends_at` from the offering metadata (or leave it, the client only shows the badge while the date is in the future).

## Reversing

Set `default` back as the current offering (no build needed); existing buyers keep the entitlement permanently, which is the deal they paid for. The ASC product can be set to "Removed from Sale" but never deleted (restores must keep working).

## 8 September audit update

The webhook now reconciles current RevenueCat ownership on every relevant event, including both sides of transfers, and requires `REVENUECAT_SECRET_API_KEY`. It returns 503 on lookup/write failure. The [release audit](reviews/release-audit-2026-09-08.md) lists the migration, coordinated function deploys and sandbox checks still required. Earlier live-state entries above were not reverified in this audit.
