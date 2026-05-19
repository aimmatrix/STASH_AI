# TrueLayer Sandbox → Live Migration Runbook

**Status (2026-05-19, ~03:15 UTC):** ✅ **EXECUTED.** Live env is active in production. Steps 1–5 below were performed live; steps 6–10 remain operational guidance for verification + ongoing monitoring.

Original doc retained as the runbook of record. Updates below each section reflect post-execution state.

Last verified: 2026-05-19. Sandbox sync end-to-end PASSING (mock provider returns 0 txns — known limitation, seed test data validated pipeline before the cutover).

---

## 0. Prerequisites (do these BEFORE flipping anything)

### 0.1 TrueLayer Live Access
TrueLayer Live is gated by their approval process — NOT just a config flag.

1. Log in to https://console.truelayer.com → Settings → Live Access
2. Submit the application:
   - Company details (registered name, address, FCA AISP status)
   - Production redirect URI: `stashai://truelayer-callback` (and `https://stashai.app/truelayer-callback` if you wire universal links)
   - Webhook URLs if used
3. Wait for TL approval (typically 1–5 business days)
4. Once approved, you get a separate Live `client_id` + `client_secret` — these are DIFFERENT from sandbox creds

### 0.2 FCA Compliance Verification
You/your operating entity must be one of:
- An FCA-authorised AISP (Account Information Services Provider) under PSD2
- Registered as TrueLayer's AISP agent (most early-stage apps go this route — TL acts as the regulated entity, you act as their agent)

Confirm with TrueLayer which arrangement applies. Without it, going live = regulatory exposure.

### 0.3 Privacy Policy + Terms Updates
- Mention TrueLayer as the data provider
- Disclose: AISP consent term (default 90 days, requires re-auth)
- Disclose: what data we read (accounts, balances, 90 days of transactions, cards)
- Disclose: data retention policy
- Update https://stashai.app/privacy if it exists

---

## 1. App-Side Code Audit (already complete — verify before flipping)

These are already implemented in this repo. Run the verification commands below to confirm before launch.

| Item | Path | Status | Verification |
|---|---|---|---|
| `TRUELAYER_ENV` switching | `supabase/functions/_shared/trueLayerClient.ts:18-27` | ✅ | `grep "IS_LIVE" supabase/functions/_shared/trueLayerClient.ts` |
| Live providers list (no `uk-cs-mock`) | same file, `buildAuthUrl()` line 287-303 | ✅ | code branches on IS_LIVE |
| `enable_mock=false` for live | same file, line 299 | ✅ | already correct |
| AES-GCM at-rest token encryption | `supabase/functions/_shared/cryptoTokens.ts` | ✅ | `cerebrum 2026-04-23` |
| HMAC state-signing on OAuth | `supabase/functions/truelayer-callback/index.ts` | ✅ | `TRUELAYER_STATE_SIGNING_KEY` env |
| `error.context` drain on edge errors | `lib/banking/trueLayer.ts::readEdgeErrorMessage` | ✅ | `cerebrum 2026-05-18` |
| Fallback `/truelayer-callback` route | `app/truelayer-callback.tsx` | ✅ | `cerebrum 2026-05-18` |
| Transaction write uses correct columns | `supabase/functions/truelayer-sync/index.ts` (`insertNewTransactions`) | ✅ (deployed v24, 2026-05-19) | sync ran with 0 errors |

If any item shows ❌, fix BEFORE flipping live.

---

## 2. Supabase Secrets — Live Cutover

You'll be replacing 3 secrets atomically. Run these as a single batched session, in this exact order:

```bash
# Step 1: stage the live creds (do NOT flip env yet)
supabase secrets set \
  TRUELAYER_CLIENT_ID="<LIVE_CLIENT_ID_FROM_CONSOLE>" \
  TRUELAYER_CLIENT_SECRET="<LIVE_CLIENT_SECRET_FROM_CONSOLE>" \
  --project-ref inilmwnucqhxdnznlidt

# Step 2: smoke-test with a sandbox call to confirm secrets are reachable
# (the env is still 'sandbox' so this should still work)
curl -X POST https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/truelayer-auth-url \
  -H "Authorization: Bearer <SUPABASE_ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{}'
# Expect: 401 or 400 (auth required) — NOT 500 "env var not set"

# Step 3: flip the env to live
supabase secrets set TRUELAYER_ENV="live" --project-ref inilmwnucqhxdnznlidt

# Step 4: redeploy ALL TL edge functions so the new env is picked up
# (env changes do NOT auto-restart workers — explicit redeploy is required)
supabase functions deploy truelayer-auth-url --project-ref inilmwnucqhxdnznlidt
supabase functions deploy truelayer-callback --project-ref inilmwnucqhxdnznlidt
supabase functions deploy truelayer-sync --project-ref inilmwnucqhxdnznlidt
supabase functions deploy truelayer-cron-sync --no-verify-jwt --project-ref inilmwnucqhxdnznlidt
supabase functions deploy truelayer-disconnect --project-ref inilmwnucqhxdnznlidt
# If PIS endpoints are in use:
supabase functions deploy truelayer-pis-create --project-ref inilmwnucqhxdnznlidt
supabase functions deploy truelayer-pis-status --project-ref inilmwnucqhxdnznlidt
supabase functions deploy truelayer-pis-webhook --no-verify-jwt --project-ref inilmwnucqhxdnznlidt
```

**`TRUELAYER_REDIRECT_URI`** stays the same value (`stashai://truelayer-callback`) — only the providers list and base URLs flip.

---

## 3. TrueLayer Console — Live Project Setup

Inside the LIVE project (separate from sandbox):

1. **Redirect URIs allowlist** — add `stashai://truelayer-callback`. EXACTLY. No trailing slash, exact scheme. This is the #1 reason live cutover fails (cerebrum 2026-05-18).
2. **Webhook URL** — if you use webhooks: `https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/truelayer-pis-webhook`
3. **Allowed scopes**: `info accounts balance transactions cards offline_access` (matches `TL_SCOPES` in trueLayerClient.ts)
4. **Categories**: ensure Open Banking + OAuth providers are enabled. Credentials-sharing should be OFF for live (already enforced in code).

---

## 4. Existing Sandbox Connections — Decision

Every user who linked a bank during sandbox testing has a `bank_connections` row with sandbox tokens. After cutover, those tokens become invalid (sandbox token vs live API).

**Recommended approach**: invalidate sandbox connections so users re-link cleanly.

```sql
-- Mark all existing TL connections as expired so the app prompts re-link.
-- Skip if no sandbox connections exist (production launch).
UPDATE public.bank_connections
SET status = 'expired',
    last_error = 'TrueLayer migrated to live — please re-link your bank',
    last_error_at = NOW()
WHERE provider = 'truelayer' AND status != 'expired';
```

Pair with a client-side banner ("We've upgraded our bank-link infrastructure. Please reconnect.") — already supported by the `status='expired'` branch in `connected-accounts.tsx`.

---

## 5. Universal Links — Optional but Recommended

Currently the OAuth redirect uses `stashai://truelayer-callback` (custom scheme). For a more polished UX + iOS 17+ resilience:

1. Host `https://stashai.app/.well-known/apple-app-site-association` with the AASA contents (see `LAUNCH_CHECKLIST.md`)
2. Host `https://stashai.app/.well-known/assetlinks.json` for Android
3. Add `https://stashai.app/truelayer-callback` to the TL Console redirect allowlist
4. Update `TRUELAYER_REDIRECT_URI` secret to `https://stashai.app/truelayer-callback`
5. Update `app.json` `associatedDomains` (already wired for the join flow — extend it)
6. Redeploy truelayer-auth-url and truelayer-callback

**Trade-off**: nicer UX, but the custom scheme path is already battle-tested. Defer until v2.1 if launch timing matters.

---

## 6. Pre-Launch Smoke Test (DO NOT SKIP)

Run this on a test device with the LIVE Supabase project, BEFORE submitting to App Store review:

1. Fresh install → onboarding
2. Tap "Connect a bank" → Monzo / Chase / a real bank you own
3. Complete the TrueLayer hosted consent screen
4. Confirm redirect lands back in app with NO error banner
5. Wait for first sync (manual trigger via pull-to-refresh on `/connected-accounts`)
6. Confirm:
   - [ ] Real account names appear (not "TRANSACTION ACCOUNT 1")
   - [ ] Real balances populate
   - [ ] Real transactions populate (≥10 from last 90 days)
   - [ ] Dashboard "Pay cycle spent" updates with real spend
   - [ ] Subscription detector picks up at least one recurring merchant
   - [ ] Card insights tile shows real categories on credit card screen
7. Disconnect → verify TL revoke succeeded (check TL Console activity log)

If any item fails, ROLLBACK before further investigation.

---

## 7. Rollback Plan

Single-command rollback if anything breaks post-launch:

```bash
supabase secrets set TRUELAYER_ENV="sandbox" --project-ref inilmwnucqhxdnznlidt
# Then redeploy the 8 edge functions from §2 step 4
```

Users with existing live connections will see `status='expired'` errors until re-linked under sandbox (you probably don't want that). So the actual rollback path is: keep live, fix forward.

The ONLY pure-rollback scenario is "live config was wrong from the start, no real users connected yet". After even one real user links, it's fix-forward.

---

## 8. Known Differences: Sandbox vs Live

| Behaviour | Sandbox | Live |
|---|---|---|
| Bank list | `uk-cs-mock` + UK OB banks (test creds) | UK OB banks only (real auth) |
| Mock account data | Static `John Doe £50.00` etc. | Real bank data |
| Mock transactions | **None returned** (known limitation, seed manually for tests) | Real transactions, capped at ~90d |
| Token rotation | Every refresh | Every refresh (same behaviour) |
| Consent expiry | 90 days | 90 days (PSD2 SCA requires re-consent) |
| Webhook reliability | Best-effort | SLA-backed |
| Rate limits | Generous, undocumented | Documented in TL portal — respect them |

---

## 9. Post-Launch Monitoring

For the first week after live cutover:

- Watch Supabase logs filtered to `truelayer-sync` and `truelayer-callback` — any 4xx/5xx pattern signals a config drift
- Watch `bank_connections.status` distribution: ratio of `active : expired : error` should mirror sandbox (typically 90/8/2)
- Watch `transactions` daily insert count — should grow ~10-100x vs sandbox (real users actually have transactions)
- Tail the `notify-card-alerts` cron at `*/30 * * * *` — first run with real card utilization data is when the smart-alerts feature actually ships

---

## 10. Open Items (track separately)

These do NOT block live cutover but should be on the v2.1 backlog:

- [ ] Apple universal links for `stashai.app/truelayer-callback` (see §5)
- [ ] Webhook → `truelayer-pis-webhook` payment status updates (only if PIS in use)
- [ ] Rate-limit handling in `truelayer-cron-sync` (current code doesn't back off on 429)
- [ ] Per-bank provider quirks (e.g. Monzo returns merchant in `description`, not `merchant_name`) — current fallback `merchant_name ?? description ?? 'Unknown'` handles it but worth auditing real data
- [ ] Add a circuit breaker around the per-connection sync loop so one bad token doesn't burn 90s of the 5-minute cron budget
