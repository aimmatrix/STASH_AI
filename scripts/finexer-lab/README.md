# Finexer sandbox evaluation

An isolated development lab, not a production bank integration. It does not write to Stash's Supabase tables or affect financial totals. The server binds to loopback, rejects browser origins, requires a sandbox key, checks that all provider IDs are sandbox IDs, and restricts customer data to the synthetic evaluation customer.

Start the server with `FINEXER_KEY_FILE=/path/to/private/key node scripts/finexer-lab/server.mjs`. The file contains the existing sandbox API secret; never commit it. Start Expo with `EXPO_PUBLIC_FINEXER_LAB_URL=http://127.0.0.1:8787 npx expo start --dev-client --localhost`. Open `stashai://finexer-test` in a Debug simulator build.

Tests: `node --test scripts/finexer-lab/client.test.mjs`.

The key remains on the server. The app sends the exact original callback URL to the server for state, consent, timestamp and HMAC verification. The lab is disabled outside development and only permits the literal loopback endpoint. Signed callback tests use manufactured URLs; a live bank callback must separately pass verification before claiming integration success. The Lloyds sandbox native callback passed this verification on 3 October 2026.

The screen exposes current and available balances separately, retains transaction status, and does not infer spending totals. Identical transaction IDs are deduplicated. Fingerprints replace repeated imports. Pending-to-booked replacement under different IDs is deliberately not claimed to be solved: a production feed needs a tested reconciliation policy and bank-specific cases.

Each server start requests access until the following UTC date and an eight-year historical window. The selected expiry date remains visible in the simulator. API limits and provider errors remain visible. No retries that could duplicate consent creation are performed. The API transport rejects cross-origin pagination and redirects.

Production work still requires user authentication, subscription entitlement checks, a persistent user/customer/state mapping, atomic replay protection, encrypted server secrets, lifecycle/webhook handling, durable imports with unique constraints, sync scheduling, bank-specific debt and pending-transaction semantics, and actual-device/live-bank acceptance tests. Do not enable this lab in a release or deploy it publicly.

The original authorised Lloyds consent was deliberately revoked as part of the lifecycle test. Finexer now rejects fresh sync with `invalid_consent`; cached balances remain readable. Reauthorise a test bank before rerunning positive active-feed checks, and pass its consent ID as FINEXER_TEST_CONSENT when running evaluate.mjs. Optionally set FINEXER_REPORT_FILE to preserve a separate JSON result.
