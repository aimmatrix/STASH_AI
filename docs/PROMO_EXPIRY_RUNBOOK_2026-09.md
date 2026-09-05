# Promo-expiry sequence — runbook (promo ends 2026-10-01 00:00 UTC)

Built 2026-09-05. Client half ships in the next EAS build; server half is one edge function, human-fired twice.

## What the client does on its own (no action needed)

`components/PromoBanner.tsx` reads the clock via `lib/promo.ts`:

| Window (UTC) | Phase | Banner |
|---|---|---|
| until 24 Sept 00:00 | quiet | existing green announcement |
| 24 Sept 00:00 → 1 Oct 00:00 | countdown | amber "Your free Pro ends in N days" (→ "tomorrow" for the whole of 30 Sept, since 00:00 UTC is 01:00 BST), the user's own numbers (Atlas chats this month ≥ 2, screenshot-imported transactions > 0), **Keep Pro** → paywall, intro price line if ASC has one |
| 1 Oct 00:00 → 15 Oct 00:00 | expired | amber "Your free Pro has ended", soft landing, **Keep Pro**; only accounts created before 1 Oct |
| after 15 Oct | over | nothing |

Hidden for real RevenueCat subscribers and for open-ended comped accounts (is_pro with no period end) in every phase. Dismissals are per phase (countdown, final day, expired) so an early dismiss never hides the final day.

Analytics: `promo_expiry_banner_shown` / `promo_expiry_keep_pro_tapped` with `{ phase, has_intro_price }`, feature `pro_paywall`. Paywall trigger string: `promo_expiry`.

## Before 24 Sept (user-owned)

1. **ASC intro offer.** Create the introductory price on the individual monthly (and/or annual) product in App Store Connect. The paywall and the banner read `product.introPrice` from RevenueCat automatically; nothing to change in code. Verify on a device with the demo account signed out (comped accounts never see the banner).
2. **EAS build + release** containing this commit — the countdown is client code; the live store build will otherwise keep showing the green banner until 1 Oct and nothing after.
3. **Deploy the edge function** (does nothing until fired):
   ```bash
   supabase functions deploy promo-expiry --use-api
   ```
   `verify_jwt = false` is declared in `supabase/config.toml`; a plain deploy keeps it.

## Fire the pushes (user-owned)

Fire from SQL exactly like promo-announce: the secret is pulled from `cron.job`, never pasted.

**Dry run first** (reports recipients, excluded subscribers, per-language counts; sends nothing):
```sql
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/promo-expiry',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (select substring(command from 'Bearer ([^'']+)') from cron.job where jobname = 'lifecycle-push' limit 1)
  ),
  body := '{"phase":"t3","dry_run":true}'::jsonb
);
-- then read the response: select status_code, content from net._http_response order by id desc limit 1;
```

**Preview on your own phone** (bypasses the guard, sends only to you): body `{"phase":"t3","only_user_id":"<your uuid>"}`.

**Broadcast:**

| When (UK) | Body |
|---|---|
| Mon 28 Sept, ~10:00 | `{"phase":"t3"}` |
| Wed 30 Sept, ~10:00 | `{"phase":"t1"}` |

Each phase refuses to send twice (`promo_announce_log` ids `promo_expiry_t3_sep2026`, `promo_expiry_t1_sep2026`); `{"force":true}` overrides. Recipients with a `recurring_payments` row where `source = 'stash_pro'` (real payers) and open-ended comped profiles are excluded; the dry run reports both counts and whether the phase was already sent. If the response says `log_failed: true`, the pushes went out but the guard row did not land: do not re-fire without checking `promo_announce_log`.

Tapping the push lands on the dashboard and opens the paywall (`app/_layout.tsx`, `data.type = 'promo_expiry'`).

## After 1 Oct

- `promo-end-reconcile` restores real entitlement from RevenueCat as before; nothing here changes that.
- Read the baseline: `promo_expiry_keep_pro_tapped` → `subscription_started` in PostHog, and RevenueCat new subscribers 24 Sept → 15 Oct. This is the zero-marketing conversion number the Neo-vs-UGC decision doc asks for.
- Cleanup (any time after 15 Oct): the banner is inert; the edge function can be deleted or left.
