# M1 — TrueLayer Multi-Bank Linking — Setup

## What's shipped (this PR)

- **Migration** `20260510000000_bank_connections.sql` — provider-agnostic `bank_connections` + `bank_accounts` tables, RLS, token-column REVOKE, `bank_account_id` FK on `transactions`.
- **Edge functions** (Deno):
  - `_shared/cryptoTokens.ts` — AES-GCM encrypt/decrypt for OAuth tokens
  - `_shared/trueLayerClient.ts` — TrueLayer Data API v1 client
  - `truelayer-auth-url` — issues signed OAuth URL + state
  - `truelayer-callback` — exchanges code, persists encrypted tokens, initial account list
  - `truelayer-sync` — refreshes token, pulls balances + last-90d transactions
  - `truelayer-disconnect` — revokes provider, marks row revoked
- **Client**:
  - `lib/banking/trueLayer.ts` — wraps the 4 edge functions, handles browser OAuth handoff
  - `hooks/useBankConnections.ts` — Supabase realtime subscription for live UI
  - `app/connected-accounts.tsx` — settings screen (list / connect / sync / disconnect)
- **Pro gate** — all 4 edge functions enforce `requireProUser`.

## TrueLayer account setup (Ammad — required before live deploy)

1. Sign up at <https://console.truelayer.com/> as **STASH AI Ltd** once incorporated. Sandbox is free + immediate.
2. Create a Data API client. Note `client_id` + `client_secret`.
3. Add redirect URI: `stashai://truelayer-callback` (production) and `exp://...` for Expo Go dev if needed.
4. Confirm scopes are enabled: `info accounts balance transactions cards offline_access`.
5. For live accounts (post-sandbox): TrueLayer requires PSD2-related KYB (~2-4 weeks). Not blocking for sandbox dev.

## Supabase env vars (set in project secrets)

```bash
# In Supabase Dashboard → Edge Functions → Secrets, or via CLI:
supabase secrets set TRUELAYER_CLIENT_ID=your_client_id
supabase secrets set TRUELAYER_CLIENT_SECRET=your_client_secret
supabase secrets set TRUELAYER_REDIRECT_URI=stashai://truelayer-callback
supabase secrets set TRUELAYER_ENV=sandbox        # 'live' for production

# Generate strong random keys (run locally, never reuse):
supabase secrets set TRUELAYER_TOKEN_ENC_KEY=$(openssl rand -base64 32)
supabase secrets set TRUELAYER_STATE_SIGNING_KEY=$(openssl rand -base64 32)
```

WARNING: NEVER rotate `TRUELAYER_TOKEN_ENC_KEY` without a re-encrypt migration — existing stored tokens become unreadable. If rotation is needed, write a migration that decrypts with the old key + re-encrypts with the new one in a transaction.

## Deploy edge functions

```bash
supabase functions deploy truelayer-auth-url --no-verify-jwt
supabase functions deploy truelayer-callback --no-verify-jwt
supabase functions deploy truelayer-sync --no-verify-jwt
supabase functions deploy truelayer-disconnect --no-verify-jwt
```

(`--no-verify-jwt` is required because the functions verify the JWT internally via `requireProUser`. Supabase's automatic JWT-verify rejects callers without an `aud` claim that matches the project, which RN clients can hit intermittently.)

## Smoke test (sandbox)

1. Run app, log in as a Pro user.
2. Navigate to **Settings → Connected Accounts** (route: `/connected-accounts`).
3. Tap "Connect a bank". TrueLayer sandbox UI opens.
4. Pick "Mock Bank (uk-ob-mock)". Use sandbox creds: `mock_user / mock_password`.
5. Approve. App returns to Connected Accounts with the linked institution + account list.
6. Tap the refresh icon on the connection row → confirm balances + transactions populate.
7. Pull-to-refresh → confirm realtime subscription updates.
8. Tap Disconnect → confirm row disappears, transactions remain.

## Periodic background sync

**Not in this PR.** A pg_cron job calling `truelayer-sync` per active connection every N hours is the right next step. To enable:

```sql
-- Schedule (e.g. every 6h) — wire up after smoke test passes
SELECT cron.schedule(
    'truelayer-sync-all',
    '0 */6 * * *',
    $$ SELECT net.http_post(
        url := 'https://<project>.supabase.co/functions/v1/truelayer-sync',
        headers := '{"Authorization": "Bearer <service-role-key>"}'::jsonb,
        body := '{}'::jsonb
    ) $$
);
```

(Service-role-key call to truelayer-sync would need a small change to allow service-role-as-system rather than user — flagged for follow-up.)

## What's NOT in this PR (deferred)

- **Periodic background sync** — see above.
- **Multi-region**: only UK providers (`uk-ob-all uk-oauth-all`). EU + non-UK in a later milestone.
- **Subscription-detection re-run** on imported transactions — existing `subscriptionDetector.ts` runs against the unified `transactions` table and will pick up TrueLayer txns naturally on the next dashboard load.
- **Dashboard "Connected" badge** on BalanceHeader — handled in the integration pass after the agent PRs land.
- **Onboarding bank-connect step** — handled in the integration pass.

## Provider-agnostic foundation

The schema supports `provider IN ('truelayer', 'plaid', 'stripe_fc', 'mono', 'flutterwave')`. When Flutterwave money-in lands later, it reuses the same `bank_accounts` table for Nigerian NUBAN virtual accounts (each NUBAN = one `bank_accounts` row, `provider='flutterwave'`).
