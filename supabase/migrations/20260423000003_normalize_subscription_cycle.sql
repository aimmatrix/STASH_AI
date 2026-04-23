-- FIX E — BUG-7: existing rows in the `subscriptions` table may store the
-- legacy billing-cycle literal `'annual'` (or other legacy spellings) while
-- the UI readers in components/SubscriptionCarousel.tsx only understand
-- `'yearly'`. Because the writers wrote `'annual'` and the readers
-- filtered on `'yearly'`, yearly Stash Pro rows were invisible in the
-- tracked-subscriptions UI. This one-shot migration rewrites all legacy
-- spellings to the canonical `'yearly'`.
--
-- Actual column name is `cycle` (not `billing_cycle`) — confirmed from
-- client code. Matching code fixes in:
--   • lib/subscription.ts (writer + detection + cache key)
--   • components/onboarding/OnboardingFlow.tsx (writer)
--   • components/BankImportScreen.tsx (writer)
--   • supabase/functions/revenuecat-webhook/index.ts (recurring_payments)

UPDATE public.subscriptions
SET cycle = 'yearly'
WHERE cycle IN ('annual', 'yr', 'year');
