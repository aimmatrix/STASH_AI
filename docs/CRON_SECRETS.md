# Cron Edge Function Secrets

Each pg_cron–invoked Edge Function has its own secret env var. During migration,
every function falls back to `TRUELAYER_CRON_SECRET` when its dedicated secret is
unset, so existing cron jobs keep working until you rotate them.

## Per-function secrets

| Edge Function | Secret env var | pg_cron GUC (if any) |
|---|---|---|
| `truelayer-cron-sync` | `TRUELAYER_CRON_SECRET` | `app.truelayer_cron_secret` |
| `lifecycle-push` | `LIFECYCLE_CRON_SECRET` | — |
| `lifecycle-unsubscribe` (HMAC links) | `LIFECYCLE_UNSUB_SECRET` | — |
| `payday-autosave` | `PAYDAY_CRON_SECRET` | — |
| `personality-engine` | `PERSONALITY_CRON_SECRET` | — |
| `notify-card-alerts` | `NOTIFY_CARD_ALERTS_CRON_SECRET` | — |
| `notify-card-payments` | `NOTIFY_CARD_PAYMENTS_CRON_SECRET` | — |
| `notify-large-transaction` | `NOTIFY_LARGE_TXN_CRON_SECRET` | — |
| `notify-merchant-nudge` | `NOTIFY_MERCHANT_NUDGE_CRON_SECRET` | — |

`lifecycle-unsubscribe` uses `LIFECYCLE_UNSUB_SECRET` for signed unsubscribe
links (not Bearer cron auth). It also falls back to `TRUELAYER_CRON_SECRET`.

## Generate and set secrets

```sh
supabase secrets set TRUELAYER_CRON_SECRET=$(openssl rand -hex 32)
supabase secrets set LIFECYCLE_CRON_SECRET=$(openssl rand -hex 32)
supabase secrets set LIFECYCLE_UNSUB_SECRET=$(openssl rand -hex 32)
supabase secrets set PAYDAY_CRON_SECRET=$(openssl rand -hex 32)
supabase secrets set PERSONALITY_CRON_SECRET=$(openssl rand -hex 32)
supabase secrets set NOTIFY_CARD_ALERTS_CRON_SECRET=$(openssl rand -hex 32)
supabase secrets set NOTIFY_CARD_PAYMENTS_CRON_SECRET=$(openssl rand -hex 32)
supabase secrets set NOTIFY_LARGE_TXN_CRON_SECRET=$(openssl rand -hex 32)
supabase secrets set NOTIFY_MERCHANT_NUDGE_CRON_SECRET=$(openssl rand -hex 32)
```

Each cron job sends:

```http
Authorization: Bearer <that function's secret>
```

## Migration plan

1. **Set dedicated secrets** — run the commands above (or set only the functions
   you are ready to rotate).
2. **Redeploy Edge Functions** — the shared `assertCronAuth` helper reads the
   dedicated env var first and falls back to `TRUELAYER_CRON_SECRET`.
3. **Update pg_cron jobs** — when ready, change each job's `Authorization`
   header (and Postgres GUC where applicable) to use the new secret.
4. **Retire the shared secret** — once every job uses its own secret, you can
   remove `TRUELAYER_CRON_SECRET` from Supabase secrets.

Until step 3, all jobs can keep sending the existing `TRUELAYER_CRON_SECRET`
value and auth will succeed via the fallback.
