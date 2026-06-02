# Subscription state reconciliation — review before running

**Status:** Parts 1 & 2 **APPLIED 2026-06-02** — backfill downgraded 9 stale users
(8 `stash_pro` recurring rows removed); cron `reconcile-stale-pro` (jobid 7) is
active, 03:00 UTC daily, 2-day grace, internal accounts excluded. `is_pro` is now
5 (all valid future-period; ~3 real external payers + 2 internal test accounts).
Part 3 (PostHog filter) is still **manual** — there is no API for project test
filters. The SQL below is kept as the record of what was run / how to re-run.

## The finding (2026-06-02)

`profiles.is_pro` over-counts active Pro by ~2.8×:

- 14 rows have `is_pro = true`.
- Only **5** have `subscription_current_period_end` in the future (genuinely active).
- **9 are stale** — their period ended but `is_pro` is still `true`, status still
  `'active'`, and 8 still carry the `stash_pro` row in `recurring_payments`.

**Root cause:** the `EXPIRATION` event from RevenueCat never landed for those 9
(typical of sandbox / TestFlight subscriptions, which don't fire EXPIRATION
reliably). The webhook (`supabase/functions/revenuecat-webhook`) only flips
`is_pro → false` when an EXPIRATION arrives; there is no time-based safety net.

**Already fixed (client, shipped in commit `fe5a008`):**
`lib/subscription.ts` now gates `isPro` on `subscription_current_period_end`, so a
stale flag no longer unlocks Pro on the client. The edge functions
(`_shared/auth.ts`, `process-csv`, `analyze-bank-statement`) already had this
guard. **What remains is cleaning the data + preventing recurrence.**

> Column note: the webhook writes `subscription_current_period_end` (the live
> expiry). `subscription_expires_at` and `subscription_tier` are **dead columns**
> (always `NULL` / always `'free'`). Don't key logic off them. Optional later
> cleanup: drop them, or have the webhook also set `subscription_tier = 'pro'`.

---

## Part 1 — One-time backfill (run once, after review)

Known internal/test accounts are **excluded** so you keep Pro for testing:
`ammadatu@gmail.com`, `matrixm.u123@gmail.com`, `greenlanter432423342@gmail.com`.

```sql
-- 1a. PREVIEW: who will be downgraded? (run this first, expect ~7-9 rows)
SELECT u.email, p.subscription_current_period_end, p.subscription_status
FROM profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.is_pro = true
  AND p.subscription_current_period_end IS NOT NULL
  AND p.subscription_current_period_end < now()
  AND u.email NOT IN (
    'ammadatu@gmail.com','matrixm.u123@gmail.com','greenlanter432423342@gmail.com'
  );

-- 1b. APPLY: downgrade stale Pro.
UPDATE profiles p
SET is_pro = false,
    subscription_status = 'inactive'
WHERE p.is_pro = true
  AND p.subscription_current_period_end IS NOT NULL
  AND p.subscription_current_period_end < now()
  AND p.id NOT IN (
    SELECT id FROM auth.users
    WHERE email IN (
      'ammadatu@gmail.com','matrixm.u123@gmail.com','greenlanter432423342@gmail.com'
    )
  );

-- 1c. Clean up orphaned "Stash AI Pro" recurring entries for non-Pro users.
DELETE FROM recurring_payments rp
WHERE rp.source = 'stash_pro'
  AND rp.user_id IN (SELECT id FROM profiles WHERE is_pro = false);
```

---

## Part 2 — Nightly reconciliation (the durable fix, no edge function needed)

Pure SQL on `pg_cron`. A 2-day grace window absorbs renewal-webhook delay so you
never downgrade someone whose renewal is merely a few hours late.

```sql
-- Enable pg_cron once: Supabase Dashboard → Database → Extensions → enable "pg_cron".

select cron.schedule(
  'reconcile-stale-pro',
  '0 3 * * *',  -- 03:00 UTC daily
  $$
    UPDATE profiles
    SET is_pro = false, subscription_status = 'inactive'
    WHERE is_pro = true
      AND subscription_current_period_end IS NOT NULL
      AND subscription_current_period_end < now() - interval '2 days'
      -- keep internal test accounts Pro (optional — remove to sweep them too):
      AND id NOT IN (
        SELECT id FROM auth.users WHERE email IN (
          'ammadatu@gmail.com','matrixm.u123@gmail.com','greenlanter432423342@gmail.com'
        )
      );
  $$
);

-- To inspect / remove later:
--   select * from cron.job where jobname = 'reconcile-stale-pro';
--   select cron.unschedule('reconcile-stale-pro');
```

---

## Part 3 — Make PostHog metrics honest (manual, ~1 min, no API)

There's no MCP/API tool for project test-account filters, so do this in the UI:

1. **Settings → Project → "Filter out internal and test users."**
2. Add a person-property condition that *defines* a test user:
   `email` · `regex` · `(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)`
3. Save. Then on each insight/dashboard, toggle **"Filter test accounts"** on
   (the wizard's existing insights default it off).

Until this is set, DAU / retention / the "bright spot" are inflated by your own
dev accounts (the two heaviest "power users" on 2026-06-02 were both internal).
