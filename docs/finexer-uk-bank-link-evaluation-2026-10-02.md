# Finexer UK bank-link evaluation — 2–3 October 2026

## Decision

**Go for a controlled pilot; no go for a production commitment yet.** Finexer works end to end in the isolated Stash iOS simulator lab for Lloyds, NatWest and Orion. The real Finexer signed callbacks verified successfully, account balances loaded, and populated transaction history imported. Amex is blocked by an Access Denied response from its sandbox host in both native Safari and Chrome.

Compare Yapily before choosing a long-term provider. Obtain Finexer's written approval for Stash's consumer budgeting/AI use case, regulatory arrangement and pricing. Require an explanation for the future sync timestamps and an Amex sandbox fix. Then run a small real-bank pilot with account holders present. Sandbox success does not establish production uptime, bank-app handoff, historical completeness, categorisation quality or automatic refresh reliability.

## Completed bank tests

| Sandbox bank | Native authorisation and signed return | Accounts | Booked transactions | Pending transactions |
|---|---|---:|---:|---:|
| Lloyds | Pass | 11 | 953 | 0 |
| NatWest | Pass | 2 | 37 | 0 |
| Orion emulator | Pass, including revoke/reconnect | 1 | 50 | 0 |
| American Express | Blocked before login in simulator and Chrome | 0 | Unverified | Unverified |

Final imported total: **14 unique account fingerprints and 1,040 booked transactions**. All successful banks completed initial sync. GBP/EUR and current/savings/credit-card fixtures were exercised. Credits and debits remain signed and balance types remain distinct.

The initial three-month Lloyds test returned no transactions. A fresh native consent with an eight-year lookback initially also returned none while sync was running. After initial sync completed, it returned 953 records. An empty first response must not be interpreted as complete history. The lab displays sync state and supports reimport; a production implementation needs a durable initial-sync completion/retry mechanism.

Amex redirected to `https://qwww.americanexpress.com/account/oauth/connect`, which returned an Access Denied page with an edge-server reference in both environments. No test password was submitted to that host. This establishes a reproducible sandbox access blocker here; it does not establish that live Amex connections fail. No security warning was bypassed.

Lloyds' sandbox account-selection page overflowed the phone width. Safari page-scale reduction exposed its confirmation button. NatWest's longer selected-account page also needed page-scale reduction because simulator scrolling through the available automation did not reliably move the web view. The latter is an automation limitation, not enough evidence to label NatWest's layout defective. Finexer's own hosted mobile consent screen and Orion's account picker fit the viewport.

## Integration and safety checks

The pre-existing Stash app had no Finexer callback handler or backend integration. Added an isolated development lab and installed a locally signed Debug simulator build. The signed build restored the existing Stash session without the earlier unsigned-build SecureStore entitlement error. The lab is accessible from Connected Accounts only when configured in development; it does not import fixtures into Supabase or affect the user's financial totals.

The server binds to loopback, rejects browser origins, requires an existing sandbox key and sandbox-only providers, and restricts requests to the synthetic evaluation customer. The secret stays in a private temporary file and is never placed in the app bundle or repository. Requests use the documented Finexer API with server-side authentication. Hosted sign-in uses `ASWebAuthenticationSession` and `stashai://finexer-callback`.

Each successful native return passed server-side state, consent ID, timestamp and HMAC verification using the original URL bytes, then remote consent status/customer verification. Analytics excludes callback state, consent IDs and signatures. AuthSession/router duplicate delivery shares one verification operation. This is a test harness with in-memory state, not a deployable production backend.

| Check | Result |
|---|---|
| Live read-only API checks on active Lloyds/NatWest/Orion feeds | 29 pass, zero failures |
| Local transport, callback, money, privacy and release-exclusion tests | 9 pass |
| TypeScript check and targeted ESLint | Pass |
| Pagination and unique account IDs | Pass |
| Populated transaction pagination, unique transaction IDs, status and currency precision | Pass |
| Reimport / reconnect without duplicate fingerprints | Pass |
| Invalid API key and unknown account rejected | Pass |
| Simulator populated and empty transaction disclosures | Pass |
| Native session cancellation preserves imported data | Pass |
| Orion bank-side cancellation / unsigned denial does not import | Pass |
| Authorised Lloyds consent revoked; fresh sync rejected | Pass, `invalid_consent` |
| Cached balances remain readable after remote revocation | Observed; application must block inactive consent |
| Lab excludes revoked consent on reimport | Pass |
| Orion authorised consent revoked and reconnected through native signed return | Pass; 13 → 14 accounts, no duplicate |
| Immediate repeat sync rate limit | Observed 429; cooldown explained, no blind retry |
| Service unavailable preserves imported data; service recovery | Pass; later native connections/imports succeeded |
| Callback tampering, replay, stale timestamp and duplicate fields | Pass with manufactured inputs |
| Expiry of a real consent at its natural deadline | Unverified |
| Pending-to-booked replacement under different transaction IDs | Unverified: no pending fixtures returned |
| VoiceOver traversal and verified Dynamic Type scaling | Unverified |
| Production autosync, bank-app switching and categorisation quality | Outside sandbox evidence |

Default, empty, loading, error and expanded lab states were inspected. The single dominant action is Connect; bank choice and tools are disclosures. Balances, currency, selected bank, scopes and expiry remain visible. Accessibility labels, radio selection, live errors and disclosure expansion were inspected in the accessibility tree. Two simulator preferred-text-size increases produced no visible scaling; both were reversed. This is not a successful large-text test. VoiceOver and larger accessibility sizes still need a release-device review. No equally prominent competing actions were introduced.

## Findings that affect production suitability

**Freshness timestamps need explanation.** At evaluation time `2026-10-03T01:35:13.769Z`, Lloyds reported `synced_to=2026-10-03T02:26:33Z`, about 51 minutes ahead. At `01:38:20.341Z`, Orion reported `02:30:52Z`, about 52 minutes ahead. NatWest reported `01:35:08Z/01:35:09Z` at `01:38:17.761Z`, which was plausible. Independent UTC verification agreed with the local clock. These are sandbox observations; production behaviour is unproven. Do not infer trusted freshness from future timestamps.

**Balances require careful mapping.** Lloyds GBP current ending 6263 returned actual current/available £2,692.60, and interim current £2,692.60 / available £2,792.60. One credit-card fixture returned actual current £1,448.72 / available £2,898.72, and interim current -£1.28 / available £1,448.72. EUR current returned -€3,453.81 / available €0.00. Using the wrong type or available balance as account wealth would mislead Stash users. The lab retains the provider fields separately and uses integer minor units for normalization.

**Sync and transactions need lifecycle handling.** Finexer's [bank-feed guide](https://finexer.com/docs/development/bank-feed) documents asynchronous initial import, a minimum 60-minute interval between manual account syncs, production-only automatic sync, and pending records that can become booked under different IDs. Sandbox categorisation is randomized. No pending records were available in the completed fixtures, so tests of preserving statuses cannot prove reconciliation across changed IDs.

The [sandbox guide](https://finexer.com/docs/development/sandbox) explicitly cautions that fixture accounts and transactions can be incomplete or unrealistic and running transaction balances are absent. Orion is an emulator, not another live UK bank.

## UK coverage, onboarding and cost

The authenticated [coverage table](https://finexer.com/openbanking/banks) lists current-account data support for Barclays, HSBC, Lloyds, NatWest, Santander, Nationwide, Monzo, Starling, Revolut and Chase UK. Savings/card support varies. This is claimed coverage, not successful testing of those live banks or measured uptime.

Finexer's [bank connection guide](https://finexer.com/docs/development/bank) describes FCA authorisation or an agent arrangement for displaying bank data to users. The production account remains limited with onboarding incomplete; on 3 October the dashboard showed four trial days remaining. Earlier onboarding screens estimated 2–6 weeks for agent due diligence/application. Obtain written confirmation of Stash's eligibility and obligations. This is a provider-stated requirement, not a legal determination about Stash.

Finexer is listed in the [Open Banking regulated-provider directory](https://www.openbanking.org.uk/regulated-providers/finexer-ltd-2/). This supports provider legitimacy, not reliability or suitability for this app.

The [pricing page](https://finexer.com/pricing) does not publish numeric rates. The [billing guide](https://finexer.com/docs/settings/billing) describes billing per authorised account object per customer relationship per calendar month, including partial months; reconnecting the same customer/account does not add another billed object. Get a quote covering minimums, per-account cost, agent/compliance/enrichment fees, support, cancellation and the expected number of accounts per Stash user. No commercial contract or payment was completed.

## Alternative and next decision

**Yapily Data / Connect is the next comparison.** Its [Data product](https://www.yapily.com/product/data) explicitly includes personal finance management, and [platform material](https://www.yapily.com/product/open-banking-platform) describes regulated access through Connect. This makes it a relevant candidate; no comparative performance superiority has been measured. Request a quote for the same Stash consumer-budgeting use case and run identical acceptance cases.

The repository also contains TrueLayer and Enable Banking integration code. [TrueLayer's product documentation](https://docs.truelayer.com/docs/introduction-to-truelayer-products) describes Data as an add-on rather than a standalone offering; verify the existing account's entitlement before investing further. [Enable Banking's FAQ](https://enablebanking.com/docs/faq/) describes a production contract/KYB and monthly minimum pricing; verify exact UK coverage and the regulatory arrangement first.

Before final selection, require Finexer to address Amex and timestamp questions, approve the use case and provide a written quote. Pilot real Lloyds/NatWest, Barclays/HSBC and Monzo/Starling with account-holder authentication. Measure bank-app handoff, history completeness, duplicate/pending reconciliation, reconnect/expiry and ongoing automatic refresh. The current result supports that pilot, not an immediate public rollout.

## Reproducibility and current state

Lab instructions: `scripts/finexer-lab/README.md`. API result files are in `docs/finexer-evaluation/`, including bank-specific 3 October reports and the earlier lifecycle/revocation reports. `evaluate.mjs` now requires an explicitly supplied synthetic consent ID and supports an output path. The local suite has nine tests. The app is disabled from using the lab outside a configured development build.

Synthetic customer: `cus_6HNZRCQt7LKJJPXmzqSW`. Current successful consent IDs: Lloyds `bc_1rIdhuOAHcQ8F74rfP4vsPAxO8dLX`; NatWest `bc_DSt9fRmEgSlQ8LRAnzioIBLIg4C7j`; reconnected Orion `bc_QPzjePP9ehUD1I8g2X4mxCo7vj8K4`. Current requested expiry is 4 October 2026; the history window begins 3 October 2018. Original Lloyds and first authorised Orion test consents were intentionally revoked. The lab-only attempts and fixtures remain for review.

No real bank credentials, payment, production integration, OTA or release were used. Existing user accounts remain unchanged. The simulator is left on the local Finexer lab with successful fixture data. Chrome's dashboard remains in the existing sandbox account.
