# M5 Cron Sync Setup

This release adds two public Supabase Edge Functions protected by a shared
secret header:

- `truelayer-cron-sync` runs every 6 hours and syncs all active/error
  TrueLayer bank connections.
- `notify-large-transaction` runs every 5 minutes and sends Expo push
  notifications for newly inserted large outflow transactions.

## 1. Generate The Shared Secret

```sh
openssl rand -base64 32
```

Set the same value in Supabase Edge Function secrets:

```sh
supabase secrets set TRUELAYER_CRON_SECRET=<generated>
```

Both functions expect:

```http
Authorization: Bearer <generated>
```

## 2. Configure Postgres Runtime Settings

The schedule migration uses Postgres GUCs so staging and production can use the
same migration with different runtime values.

```sql
ALTER DATABASE postgres SET app.supabase_functions_base_url =
    'https://<project>.supabase.co/functions/v1';

ALTER DATABASE postgres SET app.truelayer_cron_secret =
    '<generated>';
```

Run these before or immediately after applying the migration, then reconnect
database sessions so `current_setting(...)` sees the new values.

## 3. Deploy Public Functions

These endpoints use their own shared-secret authorization and are intended to
be callable by `pg_net`, not by a user JWT. Deploy them with JWT verification
disabled in the Supabase Edge Function gateway:

```sh
supabase functions deploy truelayer-cron-sync --no-verify-jwt
supabase functions deploy notify-large-transaction --no-verify-jwt
```

Required Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `TRUELAYER_CLIENT_ID`
- `TRUELAYER_CLIENT_SECRET`
- `TRUELAYER_REDIRECT_URI`
- `TRUELAYER_ENV`
- `TRUELAYER_TOKEN_ENC_KEY`
- `TRUELAYER_CRON_SECRET`

## 4. Schedules

The migration enables `pg_cron` and `pg_net`, then schedules:

- `truelayer-sync-all`: `0 */6 * * *`
- `notify-large-transaction`: `*/5 * * * *`

Disable the TrueLayer sync schedule with:

```sql
SELECT cron.unschedule('truelayer-sync-all');
```

Disable the notification schedule with:

```sql
SELECT cron.unschedule('notify-large-transaction');
```

Supabase scheduling reference:
https://supabase.com/docs/guides/functions/schedule-functions
