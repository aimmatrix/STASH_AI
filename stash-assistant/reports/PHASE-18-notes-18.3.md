# Phase 18, task 18.3: notes (Plaid as the UK bank provider, `BANK_PROVIDER_GB=plaid`)

Builder notes for the phase report. Tip at start: `1e00bfeb`. Built from Plaid's public docs and proven on fixtures only:
**there are no Plaid keys, so nothing here has been tried against Plaid's sandbox or production** (as run 7 said for TrueLayer
and Mono). No call was made to Plaid; the docs pages below were read on 14 Nov 2026.

## 1. Plaid docs pages used

| Page | What was taken from it |
|---|---|
| https://plaid.com/docs/link/hosted-link/ | `hosted_link` object on `/link/token/create` (`completion_redirect_uri`, `url_lifetime_seconds`, default 30 min when Plaid does not deliver the link); `hosted_link_url` in the answer; the person is sent to `completion_redirect_uri` **whether they finished or left**, so the outcome is read from `/link/token/get` (or the `SESSION_FINISHED` webhook) |
| https://plaid.com/docs/api/link/ | `/link/token/create` fields (`client_name` max 30, `language`, `country_codes` incl. `GB`, `user.client_user_id`, `products`, `required_if_supported_products`, `transactions.days_requested`); `/link/token/get` answer (`link_sessions[].results.item_add_results[].public_token` preferred over the deprecated `on_success.public_token`; `finished_at`; `exit`); sandbox base URL; the `ITEM_ADD_RESULT` / `SESSION_FINISHED` webhooks (not used) |
| https://plaid.com/docs/api/items/ | `/item/public_token/exchange` (public token lasts 30 min; the access token does not expire); `/item/remove`; the Item's `consent_expiration_time` (ISO 8601, null when none; "only institutions in Europe and a small number in the US"); the `PENDING_EXPIRATION` webhook (UK/EU, 7 days before) and `PENDING_DISCONNECT` (US/CA only) |
| https://plaid.com/docs/api/products/transactions/ | `/transactions/sync`: no cursor = the full history; `added` / `modified` / `removed`, `has_more`, `next_cursor`, `transactions_update_status`; the transaction object (`amount` **positive = money out**, `date`, `authorized_date`, `authorized_datetime`, `datetime`, `pending`, `pending_transaction_id`, `transaction_code` for European banks, `personal_finance_category`); restart the whole loop on `TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION` |
| https://plaid.com/docs/api/products/auth/ and https://plaid.com/docs/auth/ | `/auth/get` → `numbers.bacs[]` (`account`, `sort_code`, `account_id`) for UK accounts, `numbers.international[]` (IBAN/BIC); the UK example (`"account": "80000000"`, `"sort_code": "040004"`) used in the fixture |
| https://plaid.com/docs/api/accounts/ | `/accounts/get` (cached balances, free); `balances.current` on a credit account is the amount owed |
| https://plaid.com/docs/api/products/signal/ | `/accounts/balance/get` (live balances; answer carries the `item` object with `consent_expiration_time` and `institution_name`) |
| https://plaid.com/docs/errors/item/ | every ITEM_ERROR code, all HTTP 400; which ones need the person (update mode / link again) |
| https://plaid.com/docs/errors/institution/ | INSTITUTION_DOWN, INSTITUTION_NOT_RESPONDING, INSTITUTION_NOT_AVAILABLE etc. (HTTP 400, retry later) |
| https://plaid.com/docs/link/oauth/ | "If consent is not refreshed before the Item expires, the Item will enter the ITEM_LOGIN_REQUIRED error state"; consent revoked at the bank → ITEM_LOGIN_REQUIRED after 24–48 h; Europe consent "typically expires after 180 days" |
| https://plaid.com/docs/link/update-mode/ | consent renewal via update mode; in the UK/EU update mode cannot add new accounts (remove the Item and make a new one) |
| https://plaid.com/docs/api/webhooks/webhook-verification/ | read, then **not used** (see section 3) |

The answer to "does the UK need Auth for the account number?": yes. `/accounts/get` and `/accounts/balance/get` give only `mask`
(the last 2–4 digits); the full sort code and account number come only from `/auth/get` (`numbers.bacs`). The link asks for
`products: ['transactions']` and `required_if_supported_products: ['auth']` rather than `products: ['transactions', 'auth']`: Plaid's
docs say every product in `products` limits which banks can be picked, and the sort code is only for the optional "how to pay me"
offer. With BANK_REQUIRED a bank that cannot be picked means a person who cannot use Stash at all. If the owner wants Auth to be a
must, it is one line in `start()`.

## 2. What was built (src/bank/plaid.ts, the existing `BankProvider` interface, nothing wider)

- **start**: `POST /link/token/create` with `hosted_link: { completion_redirect_uri: <our /link/<token>/back> }`, `country_codes: ['GB']`,
  `transactions.days_requested: 365` (TrueLayer reads 365 days too), `client_user_id` = a sha256 of the internal user id (Plaid asks
  for no personal data there). The person is redirected to `hosted_link_url`; the `link_token` is kept in `meta` (the existing
  `linkMeta` / `relinkMeta`, as Mono's customer id). A country other than GB is refused.
- **finish**: `POST /link/token/get` (asked up to 5 times, 2 s apart, while the session has not finished) → the public token;
  a finished session with no Item and no error = "You cancelled at your bank."; `POST /item/public_token/exchange` → the access token,
  returned as `LinkedBank.credential` and sealed by the existing vault (bank/state.ts); `POST /accounts/balance/get` (falls back to
  `/accounts/get` on anything but a consent error) → accounts, balances, institution name and `consent_expiration_time` →
  `LinkedBank.consentExpiresAt`; `POST /auth/get` → `LinkedAccount.own` for the first current account, validated by the existing
  `tlOwnDetails` (6 + 8 digits) and sealed as today by bank/state.ts `payeeOfferFrom` (SPLIT_ENABLED=1 only); `POST /transactions/sync`
  (no cursor; asked again up to 5 times, 3 s apart, while `NOT_READY`). Any failure after the exchange removes the new Item
  (`/item/remove`) so nothing is left reading their bank.
- **sync**: `POST /transactions/sync` with **no cursor**, every page, every time, then kept to `from..to` and the linked accounts. Why no
  cursor: the interface has nowhere to keep one (the credential is the access token, and `onCredential` is for a rotated secret),
  `SyncResult` has no "removed" list, and `bank/sync.ts` needs `pendingComplete` (a pending payment missing from the list is gone),
  which only a full read can claim. Plaid bills Transactions per Item per month, not per call; the cost is one or two pages a day.
  `pendingComplete` is true only when `transactions_update_status` is `INITIAL_UPDATE_COMPLETE` or `HISTORICAL_UPDATE_COMPLETE`.
- **Txn mapping** (`mapPlaidTxn`): the sign is flipped (Plaid + = out; Txn + = in). How a payment is read (card, direct debit, standing
  order, ATM, refund, pay, a person's transfer) is the existing TrueLayer mapper's (`mapTrueLayerTxn`, unchanged), fed Plaid's European
  `transaction_code` as the TrueLayer category and `TRANSFER_*` from `personal_finance_category` as the "Transfers" hint, so both UK
  providers read a payment the same way. Ids are `plaid_<transaction_id>`. **Pending rows** carry `pending: true` and `ref` = their own
  id; the booked row carries `ref` = `pending_transaction_id`, so `mergeFetched` lands them as one payment by reference, as TrueLayer's
  pending rows are. **Dates**: `authorized_datetime` turned into the person's local day, else `authorized_date`, else `datetime`
  (local day), else `date`. Accounts: credit → `CREDIT_CARD` (balance negative, issuer = the bank's name), depository checking / cash
  management / prepaid / paypal → `TRANSACTION`, used; savings, ISAs, loans, investments → not used.
- **Consent vs outage** (`plaidFailure`): only an `ITEM_ERROR` with one of `ITEM_LOGIN_REQUIRED, ACCESS_NOT_GRANTED,
  INSUFFICIENT_CREDENTIALS, INVALID_CREDENTIALS, INVALID_UPDATED_USERNAME, ITEM_LOCKED, ITEM_NOT_FOUND, PASSWORD_RESET_REQUIRED,
  USER_SETUP_REQUIRED, NO_ACCOUNTS, USER_PERMISSION_REVOKED` is a `ConsentError` (bank/sync.ts → `needs_relink` → 18.1's grace
  period). INSTITUTION_ERROR (DOWN, NOT_RESPONDING, NOT_AVAILABLE...), API_ERROR, RATE_LIMIT, INVALID_INPUT, a timeout or no answer is
  a `SyncError`: the status stays `ok`, so the grace clock never starts. Every one of these answers is HTTP 400, so the code decides,
  never the status.
- **"Expires soon"**: polling only, so `PENDING_EXPIRATION` (a webhook) is not received. Its date is the same
  `consent_expiration_time` read at link time, which 18.1 keeps (BANK_REQUIRED=1) and asks about `REAPPROVE_WARN_DAYS` (7) before,
  the same 7 days as Plaid's webhook. A consent that does lapse becomes ITEM_LOGIN_REQUIRED (consent).
- **revoke**: `POST /item/remove`; `ITEM_NOT_FOUND` / `INVALID_ACCESS_TOKEN` = already removed (resolves); anything else rejects
  (the delete still goes ahead and says the bank may still be linked, as today).
- Keys go in Plaid's `PLAID-CLIENT-ID` / `PLAID-SECRET` headers, the access token only in the JSON body, never in a URL. plaid.ts logs
  nothing; its error messages carry the status and Plaid's error code only.
- `src/bank/index.ts`: `plaid: createPlaid(plaidConfig(env), f)` replaces the "not set up yet" stub. `providerFor` (countries.ts,
  unchanged) already picked `plaid` only for `BANK_PROVIDER_GB=plaid`. `src/server/linkRoutes.ts` needed **no change**: hosted Link
  returns to the existing `/link/<token>/back` (no `state` echo, which that route allows), and with no webhooks there is no new route.
- `.env.example`: `PLAID_CLIENT_ID=`, `PLAID_SECRET=`, `PLAID_ENV=` (empty; `production` for real banks, anything else = sandbox), and
  a line under the existing `BANK_PROVIDER_GB=`.

## 3. Webhooks: not used (polling only)

Nothing Plaid sends is accepted, so there is nothing unverified to ignore. Everything a webhook would carry is read instead:
the public token from `/link/token/get`, new transactions by the daily `/transactions/sync`, errors by the sync's own answer, and the
consent end from `consent_expiration_time`. If webhooks are added later (faster "money arrived" for 17.1, or `PENDING_EXPIRATION` after
an update-mode renewal), they must be verified as documented: the `Plaid-Verification` JWT header, `alg` must be `ES256`, the key from
`/webhook_verification_key/get` by `kid` (cacheable), signature checked with `node:crypto`, `iat` no more than 5 minutes old, and
`request_body_sha256` compared in constant time with the SHA-256 of the raw body as received.

## 4. Unproven without keys (say so in the phase report)

1. Every request and answer shape (fixtures are written from the docs' examples, changed to GBP and Bacs; none recorded live).
2. That hosted Link returns to `completion_redirect_uri` for UK OAuth banks without a registered `redirect_uri`, and that
   `/link/token/get` has the finished session by the time the person lands back (finish asks up to 5 times, 2 s apart).
3. Whether a URL like `https://<host>/link/<token>/back` must be allow-listed in the Plaid dashboard.
4. That UK `transaction_code` values are the lower-case strings in the docs, and how often UK banks fill `authorized_datetime`.
5. How long the first `NOT_READY` lasts for a UK Item: finish waits about 12 s; if the history is still not ready the person links
   with no history, and the daily sync reads only from the link day minus 7 (bank/sync.ts `SYNC_OVERLAP_DAYS`), so older months would be
   missed. Owner/orchestrator decision if it shows up in the sandbox: a longer wait, or a one-off history read in sync.ts.
6. Which ITEM_ERROR codes a real UK consent expiry or a revoke at the bank gives (docs: ITEM_LOGIN_REQUIRED).
7. `/accounts/balance/get` is a separately priced product; with it off, finish falls back to `/accounts/get`'s cached balances.

## 5. Things found that are not this task's to change (raise, do not build)

- **Re-linking makes a new Item; the old one is not removed.** 18.1's re-link page calls `start()` again, which (for every provider)
  makes a fresh link, not Plaid's update mode on the existing Item (the interface gives `start` no credential). For Plaid the old Item
  keeps existing and is billed until removed. Fix belongs in bank/sync.ts `completeRelink` (revoke the old credential after a good
  re-link) or a wider interface (update mode); both are outside this task's files.
- **STOP does not remove the bank link for anyone** (brain/stop.ts: STOP pauses; START resumes; only "delete my data" revokes). The one
  STOP case that removes is a link finished after STOP (brain/linking.ts `completeLink` → `revokeLinked`), and that works for Plaid
  (tested). Removing the Item on every STOP would make START need a new link; that is an owner choice, not built.
- `consentExpiresAt` is set only at link time. A renewal through update mode would move Plaid's date, but this build never uses update
  mode (see the first point), so a re-link always brings a fresh date.

## 6. Tests (test/run8Plaid.spec.ts, fixtures in test/fixtures/plaid/)

26 tests: provider choice (unset, empty, `truelayer`, `TrueLayer`, ` truelayer `, junk values → TrueLayer; `plaid` → Plaid; NG stays
Mono); the UK link page byte-identical to today (status, Location, body) with `BANK_PROVIDER_GB` unset / `truelayer` / `foo` / empty,
with and without Plaid keys, and no Plaid call made; `plaid` without keys = the same "not switched on yet" page; start request shape
and no personal data; finish against every fixture (accounts, balances, card sign, sort code, consent end, credential, history);
no Auth / no live balance; cancelled, missing link token, failed exchange, unfinished session; Item removed when finish fails after
the exchange; history `NOT_READY` then ready; the sign flip; dates in London (GMT and BST) and Lagos; pending then booked as one payment
through `mergeFetched`; sync paging, date window, linked accounts only, `pendingComplete`; pagination restart; ITEM_LOGIN_REQUIRED /
ITEM_NOT_FOUND → ConsentError, INSTITUTION_DOWN / INSTITUTION_NOT_RESPONDING / API_ERROR / 503 / no answer → SyncError; end to end:
credential sealed, `consentExpiresAt` kept with BANK_REQUIRED=1 and the 18.1 re-approval ask fires 7 days before, not kept with the flag
unset; ITEM_LOGIN_REQUIRED at the daily sync → `needs_relink` → grace, INSTITUTION_DOWN → still `ok` / linked; "delete my data" →
`/item/remove`; a link finished after STOP → `/item/remove`, nothing kept; revoke outcomes; no access token, public token, link token,
account number, sort code or secret in any log line (route log, `deps.log`, every `console` method) across a good link, a refused link,
three failing syncs and a delete whose removal fails. Mutation-checked: flipping the sign, making INSTITUTION_DOWN consent, dropping
the pending `ref` or using the UTC day each fail at least one test.

No existing test was changed.
