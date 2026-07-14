# Enable Banking edge functions

PSD2 open-banking (AIS) via [Enable Banking](https://enablebanking.com), trialled
alongside TrueLayer. Provider-agnostic — reuses the `bank_connections` /
`bank_accounts` tables. Behind the same Pro gate as TrueLayer.

## Functions

| Function | Purpose |
|----------|---------|
| `enablebanking-auth-url` | `probe` (config check), `mode:'aspsps'` (list banks for a country), default (start consent → returns `authUrl`) |
| `enablebanking-callback` | exchange `code`→session, persist connection + accounts + balances |

Shared client: `_shared/enableBankingClient.ts` (RS256 JWT signing + API calls + field mapping).

## Auth model (differs from TrueLayer)

No per-connection OAuth tokens. Every request is authorised by an **app-level
RS256 JWT** signed with the private key. Once the user consents, the account
`uid`s carry the consent until `access.valid_until`. So for `enable_banking`
rows: `provider_connection_id` = session_id, token ciphertext columns are NULL,
`consent_expires_at` = the session's `valid_until`.

## Required Supabase secrets

```
ENABLEBANKING_APP_ID             65a18fda-fe34-4fba-8ab0-3bae03b62664
ENABLEBANKING_PRIVATE_KEY        <PKCS#8 PEM, or that PEM base64-encoded>
ENABLEBANKING_REDIRECT_URL       https://<project>.supabase.co/functions/v1/enablebanking-redirect
ENABLEBANKING_STATE_SIGNING_KEY  <base64 of 32 random bytes>
ENABLEBANKING_ENV                sandbox            # informational
```

> **Why an https redirect, not a `stashai://` deep link?** Enable Banking's
> Control Panel rejects custom app schemes ("unsupported scheme") — only
> http/https are accepted (differs from TrueLayer). So `ENABLEBANKING_REDIRECT_URL`
> points at the public `enablebanking-redirect` edge function, which 302-bounces
> the browser into `stashai://enablebanking-callback?code=…&state=…`. That deep
> link is what `expo-web-browser`'s auth session (or the `app/enablebanking-callback`
> route) intercepts. Deploy that bounce function unauthenticated:
> `supabase functions deploy enablebanking-redirect --no-verify-jwt`.

Generate the state signing key:

```bash
openssl rand -base64 32
```

Encode the private key as a single-line secret (avoids multiline-secret issues):

```bash
base64 -i ~/Downloads/65a18fda-fe34-4fba-8ab0-3bae03b62664.pem | tr -d '\n'
```

Set them:

```bash
supabase secrets set ENABLEBANKING_APP_ID=65a18fda-fe34-4fba-8ab0-3bae03b62664 \
  ENABLEBANKING_PRIVATE_KEY="$(base64 -i ~/Downloads/65a18fda-...pem | tr -d '\n')" \
  ENABLEBANKING_REDIRECT_URL=https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/enablebanking-redirect \
  ENABLEBANKING_STATE_SIGNING_KEY="$(openssl rand -base64 32)" \
  ENABLEBANKING_ENV=sandbox
```

> **Whitelist the redirect URL** in the Enable Banking Control Panel → API
> applications → Edit. The sandbox app whitelists
> `https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/enablebanking-redirect`
> + `http://localhost:8080/redirect` (done 2026-07-12). Custom schemes are
> rejected — see the note above.

## Deploy

```bash
supabase functions deploy enablebanking-auth-url
supabase functions deploy enablebanking-callback
supabase functions deploy enablebanking-sync
supabase functions deploy enablebanking-redirect --no-verify-jwt
```

Apply the migration first (`20260712000000_enablebanking_provider.sql`) — it
widens the `bank_connections.provider` CHECK to include `enable_banking`.

## Client flow

1. `POST enablebanking-auth-url { mode:'aspsps', country:'GB' }` → pick a bank.
2. `POST enablebanking-auth-url { aspsp:{ name, country } }` → open `authUrl`.
3. Bank redirects to `ENABLEBANKING_REDIRECT_URL?code=…&state=…`.
4. Client extracts `code`+`state`, `POST enablebanking-callback { code, state }`.
