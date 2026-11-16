# Security phase S1: lock in what is already true

Brief: `docs/stash-assistant/SECURITY-BUILD-BRIEF.md` Phase S1 (main checkout). Base 44ac324c. No behaviour change with every switch
off: guard tests and one start-up refusal.

## Built
- **S1.1 Read-only by construction (P3).** Every Plaid request goes through one `post` that refuses, before any network call, a path
  not on `PLAID_ALLOWED_PATHS` or a link product not on `PLAID_ALLOWED_PRODUCTS` (`transactions`, `auth`, `balance`); a path or product
  with `payment`, `transfer`, `signal` or `processor` is refused even if listed. TrueLayer: scopes on `TRUELAYER_ALLOWED_SCOPES`, addresses
  limited to token, delete and Data API reads (`trueLayerRequestProblem`). Mono: `MONO_ALLOWED_ENDPOINTS` and `MONO_ALLOWED_SCOPES`.
  A static scan over `src/` finds no payment URL or body.
- **S1.2 The isolation sweep (P2).** Two people on one store with every switch on; B carries canaries (name, phone, email, shops,
  7,731.19-style amounts, account digits, memories, payee, split, receipt, goal). A is driven through every persona scenario, every
  keyword command (list built from the router), every public route with A's tokens, B's tokens swapped in one parameter at a time, and
  malformed tokens. Watched: replies, HTTP bodies, logs, analytics events, model and Parallel payloads, shared tables. Later phases add
  their routes (verify links, private mode, a dormant number, the export).
- **S1.3 No control panel beside real data.** `SIMULATOR=1` plus any live setting refuses to start with one plain line naming the
  settings, never their values (`src/server/liveGuard.ts`).
- **S1.4 Account numbers only when splits need them.** Plaid's `auth` is asked for and `/auth/get` called only with `SPLIT_ENABLED=1`.

## Tests
`test/readOnlyBank.spec.ts` (25), `test/isolationSweep.spec.ts` (22 by the end of the run; `test/helpers/sweep.ts`),
`test/simulatorLiveGuard.spec.ts` (6), `test/run8Plaid.spec.ts` (S1.4 pinned with `SPLIT_ENABLED=1`; assertions unchanged).

## Commits
- f3df616a wip: security S1.1-S1.4 read-only bank guards, live-credential refusal, isolation sweep (before review)

## Verify-first findings
- TrueLayer asked for exactly six scopes before the list existed (`info accounts balance cards transactions offline_access`), none a
  payment one; the list is those six.
- Mono's adapter calls six endpoints, all reads or the link itself (initiate, auth, list accounts, one account, its transactions,
  unlink); no payment product.
- Live settings, named exactly: `PLAID_ENV` not `sandbox`; `STRIPE_SECRET_KEY` not `sk_test_`/`rk_test_`; `TRUELAYER_ENV` not
  `sandbox`; `MONO_SECRET_KEY` not `test_`. Unset or empty is never live; anything unreadable is live (fail-safe).
- The sweep found two real leaks, fixed in S2 (49bfe828): an "add a bank" token link reaching a model payload, and a receipt line
  naming B (B's contact) being shared to the price book.

## Accepted limits
- The sweep proves the paths it drives; a route or command added later must be added to it (the brief says so for every phase).

## Owner questions
- 222: the Railway demo must keep sandbox/test values or the `SIMULATOR=1` server refuses to start.

## Note, 16 Nov 2026 (after the merge with run 10)
S1.1 above was written for P3 as "Stash cannot move your money" and is kept as it was. The owner then allowed sending money from the
chat (owner answer 192, `SEND_MONEY_ENABLED`, the product's switch), and P3 became "Stash never moves money without your approval at
your bank". `src/bank/plaid.ts` and its two lists are unchanged and still read-only; the one named exception is
`src/bank/plaidPayments.ts`, whose own guard (`PLAID_PAYMENT_PATHS`, `paymentRequestProblem`) refuses every call before the network
unless `SEND_MONEY_ENABLED=1`, and which can only set a payment up for the person to approve in their own bank's app. The static scan
now skips that one file and pins it separately ("the one named payments exception" in `test/readOnlyBank.spec.ts`; also
`test/sendMoney.spec.ts`). Question numbers in this file moved up by 11 at the merge (PLAN 14.1). Details: PLAN.md section 17.
