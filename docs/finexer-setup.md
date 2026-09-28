# Finexer bank linking — setup and API notes

Finexer (finexer.com) is a UK open-banking provider: FCA-authorised payment
institution, FRN 925695, AIS + PIS. This integration is a **sandbox trial**,
built 2026-09-28 on the same shape as Enable Banking. Finexer's own docs sit
behind a dashboard login (`finexer.com/docs`, `finexer.com/api`), so the parts
this code depends on are summarised here.

## Status

| Piece | State |
|---|---|
| Sandbox account "Stash AI Sandbox" | Created. App name, website, logo set. Return URL `stashai://finexer-callback` (default). |
| Production account "Stash AI" | Trial, limited mode. Onboarding application not yet submitted. |
| Edge functions | `finexer-connect`, `finexer-callback`, `finexer-sync`, `finexer-disconnect` (all `verify_jwt = true`). Deployed 2026-09-28, v1. |
| Migration | `20260928140000_finexer_provider.sql`: `'finexer'` provider + `finexer_customers` (per user **per environment**). Applied live 2026-09-28 as `finexer_provider`. |
| Secret | `FINEXER_SECRET_KEY` = the **sandbox** key while testing. |
| App | `isFinexerEnabled()`: on in `__DEV__`, off in prod, and the `openBanking` master switch still wins. |

## Regulatory gate (read before going live)

Finexer's docs: *if you display bank account data to users you must be FCA
authorised for AIS, or be appointed as Finexer's agent.* Stash displays balances
and transactions, so production needs the **Finexer Agent** route: onboarding
application, contract, then extended due diligence plus a PSD filing with the FCA
(Finexer quotes 2–6 weeks). Non-agent clients go live in about a week, but that
route only works if the data is never shown to the user.

While onboarding is pending, the production account runs in "development mode":
AIS works against real banks, but only for a few of your own accounts.

## Test in the sandbox

1. Dashboard → account menu (top right) → **Stash AI Sandbox**.
2. Settings → API keys → copy the secret (starts `sksb_`). Then set it:
   `supabase secrets set FINEXER_SECRET_KEY='sksb_…' --project-ref inilmwnucqhxdnznlidt`
3. Test bank logins are under Settings → App → **Sandbox Banks** (Orion, American
   Express, Lloyds, NatWest). Orion is Finexer's emulator, preloaded with data;
   reset it from its ⋯ menu if the data looks stale.
4. From the terminal, no app needed:
   ```
   export FINEXER_SECRET_KEY='sksb_…'
   node scripts/finexer-sandbox-smoke.mjs start      # prints a consent URL
   node scripts/finexer-sandbox-smoke.mjs accounts bc_…
   node scripts/finexer-sandbox-smoke.mjs transactions ba_…
   ```
5. In the simulator: set `openBanking: true` in `app.config.js` **locally only**
   (never commit it), open Connected Accounts, tap "Connect a bank (Finexer ·
   beta)". The account must be Pro, because all three functions call `requireProUser`.

Going to production = swap in the production key. The host and endpoints stay the same.

## How the flow works

```
app ── finexer-connect ──▶ ensure finexer_customers row (POST /customers once per user)
                           POST /consents {customer, return_url, expiry_date=+89d, scopes}
    ◀── { consentId, consentUrl }
app opens consentUrl (expo-web-browser auth session) → user picks bank on Finexer's page
Finexer 302 → stashai://finexer-callback?fx_consent=bc_…&fx_timestamp&fx_signature
app ── finexer-callback {consentId} ──▶ GET /consents/{id}: customer must equal the
                           caller's mapping, status must be 'authorized'
                           insert bank_connections + bank_accounts (+ balances)
app ── finexer-sync ──▶    consent status check, bank refresh (≤ every 6h), balances,
                           booked transactions → `transactions` (external_id fx_trn_…)
```

Design choices:
- **No `state` HMAC.** Ownership is proved server-side: each Stash user has one
  Finexer customer, and the consent's `customer` must match it. A forged or
  someone-else's `fx_consent` fails with a 403.
- **No redirect bounce function.** Finexer accepts a custom-scheme deep link as
  `return_url` (the dashboard has a dedicated "Deep Link" type).
- **Pseudonymous customers.** Finexer requires name + email but does not verify
  them. We send `Stash AI user` and `u-<user id>@customers.stashai.co.uk`, so no
  real personal data leaves Stash.
- **89-day consents.** Consents over 90 days need an in-app reconfirmation every
  90 days (`renewed_at`) or Finexer pauses the feed. We have no such UX, so users
  re-link on expiry, same as Enable Banking.
- **Bank refresh throttle.** `POST /bank_accounts/{id}/sync` is allowed once an
  hour per account, and banks allow about 4 background accesses a day. The dashboard
  syncs on every pull-to-refresh, so a bank refresh is only requested when the
  last one (`bank_connections.last_sync_cursor`, ISO timestamp) is ≥ 6 h old.
  Reads of already-stored data run every time and cost no bank access.
- **Re-linking the same bank.** Finexer keeps one `ba_` object per physical
  account and moves it to the newest consent. `_shared/finexerAccounts.ts`
  MOVES the user's existing `bank_accounts` row to the new connection (so the
  account's transaction history stays on its screen) and marks a connection
  left empty as revoked. Sync re-lists the consent's accounts every run, so an
  account Finexer hadn't listed at callback time still attaches.
- **Transaction paging.** Booked `trn_` ids are stable and Finexer lists
  newest-created first, so after the first import sync pages until it meets an
  id it already holds. There is no date filter, so late-booking payments and
  backfills are never skipped. Only the first import is capped at 90 days.
- **Disconnect revokes at Finexer.** `finexer-disconnect` calls
  `POST /consents/{id}/revoke` before marking our row revoked. It needs sign-in
  but not Pro, so a lapsed user can always withdraw consent.
- **Rate limits.** 429s are retried with short backoff. A 429/5xx during sync
  skips that account for this run without flipping the connection to `error`.
  Stored `last_error` values are short codes (`finexer_rate_limited`,
  `finexer_unavailable`, …).

## API cheat sheet

- Auth: HTTP Basic, key as username, empty password (`-u "KEY:"`). HTTPS only.
- Bodies: form-encoded (`scopes[]=accounts`, `metadata[k]=v`).
- Errors: `{ "error": { "type", "message", "code?", "param?" } }`. 402 = valid
  request that failed, 429 = rate limited (40 req / 5 s, burst 12 / s).
- Lists: `limit` (1–100, default 20) + `offset`; response has `paging.total`.
- Consent statuses: `new`, `pending`, `authorized`, `failed`, `expired`,
  `canceled`. Pending consents auto-cancel after 7 days.
- Amounts are **decimal numbers**, already signed; `type` is `debit`/`credit`;
  currency codes are lowercase. Balances come as a list of `actual` / `interim`.
- Transactions default to `status=booked`. A pending transaction and its booked
  version have different `trn_` ids, so only booked ones are imported.
- Redirect signature: `fx_signature` = HMAC-SHA256 hex of the full return URL
  minus that param, keyed with the API secret key. It isn't needed here because
  the consent is re-fetched server-side.
- Webhooks (not wired up): header `fx-signature: t=<iso>;s=<hex>`, HMAC-SHA256 of
  `"<t>.<raw body>"` with the webhook's own secret. Useful events:
  `bank_account.synced`, `consent.canceled`, `consent.expired`,
  `reminder.consent_expiry.sent`.

## Switching sandbox → production (runbook)

1. Set `FINEXER_SECRET_KEY` to the live key. `finexer_customers` is keyed per
   environment (`sksb_` prefix = sandbox), so live customers are created fresh
   and sandbox `cus_` ids are never sent to the live API.
2. Retire sandbox connections so they don't show as errored:
   `update bank_connections set status='revoked', last_error='sandbox_retired' where provider='finexer';`
   (run BEFORE any real user links a live bank).
3. Add the live return URL (`stashai://finexer-callback`) in the production
   account's Settings → App → Return URLs, plus app name, website and logo.
4. Flip `finexer: true` (and `openBanking: true`) in `app.config.js` only after
   Agent approval. Ship it via an OTA, following `docs/deploy/ota-safety.md`.

## Not done yet

- Account deletion (`delete-user`) removes the user and cascades
  `finexer_customers`, but does not revoke their consents at Finexer. They lapse
  within 89 days. Revoke them in `delete-user` before production.
- Credit-card balance sign is not yet confirmed: `abs()` is applied so a card
  shows "amount owed" like TrueLayer, which means a card in credit would show as
  owed. Check with the American Express sandbox bank.
- Webhooks, automatic sync (`auto_sync_interval`, production only), and
  categorisation (beta, must be enabled by Finexer) are not used.
- Production onboarding application (Agent route) has not been submitted.
