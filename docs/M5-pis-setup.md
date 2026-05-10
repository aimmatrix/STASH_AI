# M5 — TrueLayer PIS (Payment Initiation) — Setup

## What's shipped (this PR)

- **Migration** `20260515000000_pis_payments.sql` — `pis_payments` table for tracking payment state, RLS, indexes.
- **Shared client** `supabase/functions/_shared/trueLayerPisClient.ts` — TrueLayer Payments v3 client with JWS signing.
- **Edge functions** (Pro-gated where applicable):
  - `truelayer-pis-create` — Creates a Payments v3 payment for a Split Bill participant. Returns `{ paymentId, hppUrl }`.
  - `truelayer-pis-status` — Polls TrueLayer + reconciles `pis_payments` + advances participant state.
  - `truelayer-pis-webhook` — Public endpoint for TrueLayer event webhooks. Verifies `Tl-Signature` JWS header; idempotent on `payment_id`.

## TrueLayer account setup (Ammad — required before go-live)

The same client account from M1 (AIS) — but PIS is a separate product enrolment.

1. In the TrueLayer console, enable **Payments v3** for the same client.
2. Generate the EC key pair locally — TrueLayer requires JWS signing for every payment request:
   ```bash
   # Private key (keep secret, will go into Supabase env)
   openssl ecparam -genkey -name secp521r1 -noout -out tl-pis-private.pem

   # Public key (upload to TrueLayer console)
   openssl ec -in tl-pis-private.pem -pubout -out tl-pis-public.pem
   ```
3. Upload `tl-pis-public.pem` in TrueLayer console under **Payments v3 → Signing keys**. Note the `kid` (key id) it issues.
4. Add the same redirect URI as M1: `stashai://truelayer-callback`.
5. Set the webhook URL to `https://<project>.supabase.co/functions/v1/truelayer-pis-webhook`.

## Supabase env vars (set in project secrets)

```bash
# JWS signing key id from the TrueLayer console
supabase secrets set TRUELAYER_PIS_KID=<kid_from_truelayer_console>

# Contents of tl-pis-private.pem (PEM-encoded EC private key)
supabase secrets set TRUELAYER_PIS_PRIVATE_KEY="$(cat tl-pis-private.pem)"

# Reuses the M1 secrets:
#   TRUELAYER_CLIENT_ID
#   TRUELAYER_CLIENT_SECRET
#   TRUELAYER_REDIRECT_URI
#   TRUELAYER_ENV
```

⚠️ **NEVER commit `tl-pis-private.pem` to the repo.** It signs payment requests; leakage = full payment-initiation impersonation.

## Deploy edge functions

```bash
supabase functions deploy truelayer-pis-create  --no-verify-jwt
supabase functions deploy truelayer-pis-status  --no-verify-jwt
# Webhook is public — TrueLayer hits it server-to-server, no JWT
supabase functions deploy truelayer-pis-webhook --no-verify-jwt
```

## Integration contract (for the Split Bill UI)

```ts
// 1. Participant taps "Pay via bank"
const { paymentId, hppUrl } = await supabase.functions.invoke(
  'truelayer-pis-create',
  { body: { splitBillParticipantId: participant.id } }
);

// 2. Open the HPP in a browser auth session
const result = await WebBrowser.openAuthSessionAsync(
  hppUrl,
  Linking.createURL('truelayer-pis-return')
);

// 3. Once user returns, poll status (or wait for webhook to update participant)
const status = await supabase.functions.invoke(
  'truelayer-pis-status',
  { body: { paymentId } }
);
// status.state is one of: 'pending' | 'authorising' | 'executed' | 'failed'
```

## Smoke test (sandbox)

1. Create a Split Bill with at least 1 participant.
2. Tap "Pay via bank" on the participant row.
3. TrueLayer Sandbox HPP opens — pick "Mock Bank" → approve.
4. App returns; poll `truelayer-pis-status` → confirms `state: 'executed'`.
5. Verify `pis_payments` row + `split_bill_participants.status = 'paid'`.
6. Trigger a sandbox webhook event → verify idempotent (re-firing same `payment_id` is a no-op).

## What's NOT in this PR (deferred / handed off)

- **Split Bill UI** — separate PR consumes this contract
- **Refunds** (TrueLayer Payments v3 has refund endpoints) — out of scope for v2 launch
- **Recurring payments** — out of scope (variable recurring payments are a v2.x or v3 feature)
