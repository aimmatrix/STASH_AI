# Handoff — 2026-09-28 overnight: Q4 monetisation setup (path to £5K MRR)
# Separate from .claude/HANDOFF.md (that one is the retention session's, unconsumed).

## Goal context
North star (owner, 2026-09-28): £5K RevenueCat MRR by 31 Dec 2026, overshoot to £10K welcome;
1,000 users is a floor. Plan: docs/strategy/path-to-5k-mrr-2026-q4.md (on main). Memory:
project_goal_5k_mrr_1000_users_2026-12-31, project_q4_monetisation_setup_2026-09-28.

## Done (all on origin/main)
- 3291d56a feat(paywall): family plan code removed (paywall card/CTA/disclosure, isFamilyPackage,
  hasFamilyPlan, familyPlan status field, family-pro-reconcile fn + cron script, 28 i18n lines);
  yearly CTA → "Start 7-Day Free Trial" when trial-eligible; iOS
  Purchases.enableAdServicesAttributionTokenCollection() (Search Ads attribution).
- 2b7f7fbf feat(referral): status 'linked' → "Your friend sent you a free week of Pro" modal →
  openPaywall('referral'); legacy 'granted' path kept; share copy = "free week" in 7 locales.
  STAGED migration supabase/migrations/20260928230000_referral_referee_card_trial.sql (NOT applied).
- 7cac0864 / 897788ef docs(strategy) plan + price fix; ed5fae35 runbook OTA pointer.
- RevenueCat (via Chrome): default_family offering + "Stash AI Pro Paywall — Family" INACTIVE;
  lifetime offering INACTIVE → all builds read offerings.current (= default: monthly, yearly,
  student monthly, student annual). Reversible from the Inactive tab.
- Worktree ../STASH_AI-q4 (branch feat/q4-monetisation, node_modules symlinked to main's).

## Not done — owner steps (plan doc §8)
1. RC: stop experiment prexp01673ed922 (114 days, 100% new customers) → create offering
   `monthly_only` ($rc_monthly: ASC stash_ai_pro_monthly / Play stash_ai_pro_monthly:monthly /
   Test Store monthly; custom student_monthly: stash_ai_pro_student_monthly) → experiment
   "Yearly vs monthly-only (Q4)", control default, treatment monthly_only, 50/50, new customers.
2. RC → Integrations → Apple Search Ads ON.
3. ASC: optional 7-day free-trial intro offer on Student Annual 6809007124 + Student Monthly
   6811937990 (recommended; owner hasn't decided).
4. Prod DB: apply 20260928230000; `select cron.unschedule('family-pro-reconcile');`;
   `supabase functions delete family-pro-reconcile`.
5. OTA: publish the candidate the runbooks name (promo-end session is preparing ONE from main
   f87cdd82+, superseding my ota-wY9ikJ). Do NOT publish ota-wY9ikJ.

## Open decisions for the owner
- Student plans get the 7-day trial? (rec: yes)
- JSMCC creator code: stays a no-card gift month vs card-backed offer code (rec: card-backed
  for new creators, keep promise to those already told "one month free").

## Live gotchas
- Auto-mode classifier BLOCKED filling the RC new-offering form unattended; don't retry that
  outcome via another tool — it is the owner's step.
- lib/subscription.ts getCurrentOffering(): named `lifetime` offering overrides `current` if it
  holds a lifetime package (old 2.2.6 predicate: if it has ANY package). Keep `lifetime` inactive.
- lib/promoOffer.ts reads offerings.all['default'].metadata.promo_offer — never delete/rename
  the RC `default` offering; monthly_only needs no promo_offer copy.
- UK prices (ASC /iris read): monthly £6.99, yearly £44.99 (US $49.99), student yearly £19.99,
  student monthly £3.99. Older memory figures £49.99/£29.99 were stale.
- ASC data is readable fast via fetch('/iris/v1/subscriptions/<id>/introductoryOffers|prices')
  from an appstoreconnect.apple.com tab; a tab can freeze — open a fresh one.
- Hermes bundles store non-ASCII strings as UTF-16: search both encodings when verifying.
- One paywall test ("preselects Lifetime") flaked once under a cold jest cache; passes on rerun.

## Verification
- tsc 0 errors; full jest 568/568 suites on the rebased branch; npm run test:release 20/20;
  lint 0 errors (only existing require() warnings in tests). No device/sim test done — owner's
  release-build check before OTA publish.
