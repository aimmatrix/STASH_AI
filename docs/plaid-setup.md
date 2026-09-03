# Plaid setup (Hosted Link)

Runbook for the Plaid bank-linking provider. Sibling of `M1-truelayer-setup.md`.

## Why Hosted Link, not the React Native SDK

`react-native-plaid-link-sdk` is a **native module**: it cannot ship over OTA and
needs an EAS/dev-client rebuild before it runs on device. That is the exact trap
currently blocking Stripe Financial Connections (see the comment on
`isStripeFcEnabled()` in `lib/featureFlags.ts`).

Hosted Link instead returns a plain `https://` URL that we open with
`expo-web-browser`, identical to TrueLayer and Enable Banking. So Plaid ships
**OTA, with no native rebuild**, and `isPlaidEnabled()` can safely force-on in
`__DEV__` like the other browser-redirect providers.

The `public_token` never reaches the client. After Hosted Link finishes, the app
re-presents its `link_token` to `plaid-exchange`, which looks the session up
server-side via `/link/token/get`. A deep link is not a confidential channel.

## Architecture

```
app/plaid-connect.tsx
  └─ lib/banking/plaid.ts  connectPlaid()
       ├─ POST plaid-link-token   → { linkToken, hostedLinkUrl }
       │    └─ Plaid /link/token/create  (hosted_link)
       ├─ WebBrowser.openAuthSessionAsync(hostedLinkUrl, 'stashai://plaid-callback')
       │    └─ Plaid → https .../plaid-redirect → 302 → stashai://plaid-callback
       └─ POST plaid-exchange { linkToken }
            ├─ Plaid /link/token/get            → public_token
            ├─ Plaid /item/public_token/exchange → access_token + item_id
            ├─ Plaid /accounts/get
            └─ INSERT bank_connections + bank_accounts

Plaid → POST .../plaid-webhook   (ES256 Plaid-Verification JWT)
```

Storage maps onto the existing provider-agnostic schema — **no migration is
needed**, `'plaid'` has been in the `bank_connections_provider_check` constraint
since `20260510000000_bank_connections.sql`.

| Plaid concept  | Column                                    |
| -------------- | ----------------------------------------- |
| `item_id`      | `bank_connections.provider_connection_id` |
| `access_token` | `bank_connections.access_token_ciphertext` (AES-GCM) |
| sync cursor    | `bank_connections.last_sync_cursor`        |
| `account_id`   | `bank_accounts.external_account_id`         |

Plaid access tokens do not expire and there is no refresh token, so
`token_expires_at` / `refresh_token_ciphertext` / `consent_expires_at` stay NULL.
Re-auth happens via `ITEM_LOGIN_REQUIRED` → Link update mode.

## 1. Dashboard configuration

**Allowed redirect URIs** (Developers → API → Allowed redirect URIs) — required.
`hosted_link.completion_redirect_uri` must be allow-listed or
`/link/token/create` fails with `INVALID_FIELD`:

```
https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/plaid-redirect
```

Saving this prompts a Google identity re-verification.

**Webhooks** (Developers → Webhooks) — optional. The webhook that matters is set
per-Item by `plaid-link-token` (the `webhook` field in `/link/token/create`), so
transaction events already route to `plaid-webhook` without any dashboard entry.
The dashboard-level webhook only adds account-wide notifications.

## 2. Supabase secrets

Server-only — these live in Supabase project secrets, never in `.env`, and are
never exposed to the client. Fill in your own values:

```bash
supabase secrets set --project-ref inilmwnucqhxdnznlidt \
  PLAID_CLIENT_ID=<client id from Developers → Keys> \
  PLAID_SECRET=<SANDBOX secret from Developers → Keys> \
  PLAID_ENV=sandbox
```

Optional overrides (all have working defaults):

| Secret                 | Default                                    |
| ---------------------- | ------------------------------------------ |
| `PLAID_ENV`            | `sandbox` (never defaults to production)    |
| `PLAID_COUNTRY_CODES`  | `US` in sandbox, `GB` in production         |
| `PLAID_PRODUCTS`       | `transactions`                              |
| `PLAID_REDIRECT_URI`   | `$SUPABASE_URL/functions/v1/plaid-redirect` |
| `PLAID_WEBHOOK_URL`    | `$SUPABASE_URL/functions/v1/plaid-webhook`  |

Sandbox institutions are US-only, so `country_codes` defaults to `['US']` in
sandbox — linking anything at all fails with `GB` there.

Token encryption reuses the existing `TRUELAYER_TOKEN_ENC_KEY` (shared across
all providers), so no new key is required.

## 3. Deploy

`_shared/plaidClient.ts` is a **new shared module — `git add` it before
deploying**, or the remote build will fail on a missing import.

```bash
supabase functions deploy plaid-link-token --project-ref inilmwnucqhxdnznlidt
supabase functions deploy plaid-exchange   --project-ref inilmwnucqhxdnznlidt
supabase functions deploy plaid-redirect   --project-ref inilmwnucqhxdnznlidt --no-verify-jwt
supabase functions deploy plaid-webhook    --project-ref inilmwnucqhxdnznlidt --no-verify-jwt
```

`plaid-redirect` and `plaid-webhook` MUST be `--no-verify-jwt`: the caller is
Plaid's browser / Plaid's servers, neither of which carries a Supabase JWT. Both
are declared `verify_jwt = false` in `config.toml`; an undeclared function
defaults to `true` and would 401 every real call.

## 4. Verify

Probe the config without linking anything (needs a Pro user's JWT):

```
POST /functions/v1/plaid-link-token   { "probe": true }
→ { env, missing_env: [], client_id, redirect_uri, webhook, country_codes, products }
```

`missing_env` must be empty. Then link in-app with Plaid's sandbox credentials:

| Field    | Value                            |
| -------- | -------------------------------- |
| Username | `user_good`                      |
| Password | `pass_good`                      |
| MFA code | `1234`                           |

Institution: any (`First Platypus Bank` is the usual test one).

## Not built yet

- **`plaid-sync`** — pulling transactions via `/transactions/sync` into the
  `transactions` table. `plaid-webhook` currently only *records* that data is
  available (`TRANSACTIONS/SYNC_UPDATES_AVAILABLE`); nothing pulls it yet. The
  cursor column (`last_sync_cursor`) is already there for it.
- **Disconnect** — no `plaid-disconnect` (`/item/remove`) yet, so removing a
  connection in-app leaves the Item live at Plaid.
- **Update mode** — `ITEM_LOGIN_REQUIRED` sets `status = 'expired'`, but there is
  no re-auth flow to clear it.

## Production gaps (as of 2026-08-31)

Sandbox is fully usable today. Production is **not**:

- The account has **Limited Production** access — live data from *non-OAuth*
  institutions only. UK open banking mandates OAuth, so effectively **no UK
  high-street bank works** until full production access is granted.
- **Transactions is `Requested`, not approved** (0/200) — as are Balance,
  Recurring Transactions, and Transactions Refresh.
- Repo research (`BANK_LINKING_CUSTODY_RESEARCH_2026-08-11.md`) found Plaid UK
  requires FCA **agent appointment**, which is sales-gated rather than
  self-serve. Plaid US/Canada is self-serve.

Keep `plaid: false` in `app.config.js` until those clear. `isPlaidEnabled()`
forces on in `__DEV__` so the flow stays testable in the simulator meanwhile.
