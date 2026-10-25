# Verification — seven-day access pilot

Every result below was produced in this session on 23 Oct 2026 and inspected. Evidence levels follow ACCEPTANCE §1;
a level that is not listed was not exercised. Nothing was run against production except the read-only queries in §5.

## 1. Commit and environment

| Item | Value |
|---|---|
| Branch / base | `feat/stash-experience-7day` / `3edfb2c4` (= `origin/main`) |
| Code commit verified | `ef872ed8` (all code; later commits are documentation only) |
| Machine | macOS (Darwin 25.6), Node from the repo toolchain, own `npm ci` |
| Database | PostgreSQL **17.6** (embedded-postgres `17.6.0-beta.15`, same major/minor as production), disposable, TCP 127.0.0.1:55433 |
| Simulator | iPhone 17, iOS 26.4, dev client + Metro (port 8112) from this worktree, `__DEV__` fixture mode, signed out (no account, no server calls from the access screens) |

## 2. Checks and results

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit -p .` | exit 0 |
| Lint (changed files) | `git diff --name-only 3edfb2c4 … \| tr '\n' '\0' \| xargs -0 npx eslint --max-warnings=0` | 0 errors; remaining warnings are pre-existing in untouched lines (`gemini-proxy/index.ts` lines 1 and ~4285, import order in `applyScannedTransactions.test.ts` and `widgetSnapshot.test.ts`) |
| Isolated DB suite | `DATABASE_URL=postgres://postgres@127.0.0.1:55433/postgres PG_MODULE=<pg>/lib/index.js node scripts/audit/access-pilot-smoke.mjs` | exit 0, **52/52 checks** on 25 Oct with migration `20261025120000` (31 pilot checks + 21 for the D26 allowance); the first 30 were first verified at `ef872ed8` (list below) |
| Negative control for H7 | same, with the core triggers temporarily reverted to BEFORE INSERT | exit 1, `PT402 access_required` on the upsert edit — confirms the check detects the defect; reverted |
| Negative control for the allowance sign rule | same, with `coalesce(new.amount, 0) < 0` temporarily removed from `enforce_core_access_transactions` | exit 1, `Missing expected rejection` at the first positive-amount case — confirms the check detects the defect; reverted |
| Access unit suites | `npx jest __tests__/access* __tests__/applyScannedTransactions.test.ts __tests__/widgetSnapshot.test.ts` | all pass (see full run) |
| Full jest | `npx jest --silent` | exit 1: 1044 suites pass, 1 skipped, **1 failed = the pre-existing `storeBilledI18n.test.ts`** (same assertion as on the untouched base: source `via {store}` not rendered through `translateUiString`); 31,054 tests pass, 54 skipped, 1 failed. No failure introduced by this work. |
| Baseline full jest (untouched base) | same, at `3edfb2c4` | 1035 suites pass, 1 skipped, 1 failed: `storeBilledI18n.test.ts` (pre-existing) |

Isolated DB checks (`scripts/audit/access-pilot-smoke.mjs`; 52 on 25 Oct, of which the 30 below are the list at `ef872ed8`, numbered as then):

1 P10 defaults inert · 2 D6 legal combinations · 3 E02/A08 exclusions before assignment · 4 A01/B01 explicit start,
168 h, no store record · 5 A02 30 concurrent starts + retry = one grant · 6 A12/A13 tampering refused · 7 A14 store
expiration write cannot erase the grant · 8 A06 exact boundary (µs) · 9 A14/A09 paid period outlives the grant ·
10 D5/E07 deleted account kept pseudonymously, same mailbox refused · 11 D9 hash cleared only after retention ·
12 A23 enrollment/starts pause · 13 D4 admissions bounds · 14 E01 persistent 50/50 (400 accounts: A=212, B=188) ·
15 operator correction incl. real shortening, peppered hash, key unreadable · 16 A08/A22 legacy and active unchanged
with enforcement on · 17 D2/D6 not-started refused, starts pause releases · 18 A18/A20/P04/H7 expired: new records
refused (also through upsert), edits incl. upsert edits, mark-paid, CSV export, delete allowed · 19 A17/M07 admitted
offline write lands once · 20 A19 scan admitted before expiry saves after it, capped · 21 A14/B05 subscription after
the week unlocks writes · 22 A24/P04 no legacy free quotas for expired members, refunds unaffected · 23 A21 existing
debt settles via the service path, clamped; new bills refused · 24 nested trigger inserts pass · 25 E12/A23 operator
pause unlocks immediately · 26 A13 cross-account/anon refused · 27 E03/E06/E07/E08/E10 F12 readout (ITT, dedupe,
refunds, sandbox/test excluded, immature apart, per currency, unpriced cost visible) · 28 E11 repeated reads identical,
no net figure without a take-home assumption · 29 O02 migrations re-applied on a populated DB, nothing changed ·
30 O08 rollback part 1 lifts refusals, part 2 refuses while a week runs.

Added since `ef872ed8` (22 checks; the suite now numbers them in run order): the D15 pre-sign-up check
(`access_offer_open`), and 21 for the D26 allowance — switch off = strict behaviour; `per_week` expenses pass and the next
is refused with hint `allowance_used`; the size is read live; only a manual expense uses it (income, transfers, scans,
imports, core tables and quotas stay refused); only a **negative** amount takes a slot (positive, zero and NaN are
refused with the ordinary hint, also through the RPC, in a batch and with the week used up); a delete after 10 minutes
keeps the slot used; a row that took a slot cannot be turned into income / a scan / a positive amount / a new id; Undo
inside 10 minutes refunds (9 min 50 s yes, 10 min 10 s no) and nothing else does; save-and-undo churn and races never
exceed `per_week`; replayed keys and upserts cost nothing; the `log_manual_transaction` RPC; a multi-row insert is
all-or-nothing; legacy, active, not-started and subscribed accounts are never counted; switch and enforcement toggled
mid-week; an admitted offline row uses no slot; the London Monday reset incl. the 25 Oct and 28 Mar clock changes; 20
simultaneous saves let exactly `per_week` through; the ledger and helpers are service-role only; account deletion
removes the ledger; the readout's `allowance_expenses`.

## 3. Fixtures (ACCEPTANCE §2)

| Fixture | Where | Reset |
|---|---|---|
| F01 new eligible account | DB harness `makeUser` + `prepare_access_offer` (checks 3, 4) | each run creates and drops its own database |
| F02 anonymous draft | DB check 3 (anonymous never a member); conversion journey **not exercised** | — |
| F03 active access with data | U:accessFirstFinding, U:accessFinancialInvariants, DB 19 | in-memory |
| F04 exact boundary, DST | U:accessPolicy (start 2026-10-23 12:00 UTC, end 2026-10-30 12:00 UTC, Europe/London render), DB 8; simulator SIM:s01-offer-dst-end-preview (11:20 BST start → Fri 30 Oct 10:20 GMT end) | — |
| F05 existing access sources | DB 3, 7, 9, 16, 21 | per run |
| F06 sparse screenshot | U:accessFirstFinding `sparse` (6 rows, 3 days) | — |
| F07 statement history | **not exercised** (statement path owned by onboarding work) | — |
| F08 reserve invariant | U:accessFinancialInvariants (£400 / £100 → £300 before and after, both modes) | — |
| F09 duplicate-looking data | DB 19 (replay = unique violation), U:applyScannedTransactions (keys reused) | — |
| F10 poor connection | U:accessFinancialInvariants (kept rows), U:accessPolicy (unknown ≠ expired), offline paths in code | device network loss **not exercised** |
| F11 shared obligation | DB 23 | per run |
| F12 experiment ledger | DB 27, 28 | per run |

## 4. Screenshots (inspected; synthetic fixture states, no account, no real financial data)

All: iPhone 17 simulator, iOS 26.4, dev build of this branch, `__DEV__` fixture (`app/access/dev.tsx`), English
unless stated. They show rendered components and copy, not a server round trip.

| File | Screen / state |
|---|---|
| `evidence/s01-start-offer-intro-terms.png` | S01 offer, store terms with intro (fixture terms) |
| `evidence/s01-offer-dst-end-preview.png` | S01 offer; end preview crosses the 25 Oct clock change correctly |
| `evidence/s01-offer-terms-unavailable.png` | S01 offer when the price cannot load (D7) |
| `evidence/s01-started.png` | S01 after start: end time, no-payment line, next task "Scan my bank app" |
| `evidence/s01-ax5-largest-text-reflow.png` | S01 at the largest accessibility text size (actions move inline) |
| `evidence/home-banner-gallery-active-ending-expired.png` | Home banner component in eligible, not started, active, ending soon, expired (dev gallery) |
| `evidence/s08-active-membership-intro-terms.png` | S08 during the week: end time, terms, early-subscribe note, records/export/restore/billing/account links |
| `evidence/s08-expired-intro-terms.png` | S08 after the week (enforcement on): no-payment line, what needs a membership vs always free, terms, Subscribe |
| `evidence/s08-expired-german.png` | S08 after the week in German, price-unavailable state |
| `evidence/s07-recap-sparse-ending-soon.png` | S07 recap with nothing logged (calm, no invented trend) |

Contact-sheet items **not captured** (ACCEPTANCE §12): scan review with uncertainty and manual/offline path (existing
screens, not changed beyond admission binding), plan reveal (onboarding work), Home with an active grant and real
synthetic data, the first finding card on Home, contextual Solon response, restore/error alerts, shortfall. Capturing
them needs a signed-in synthetic account against an isolated backend with the migrations applied (no such
environment exists here; the dev build talks to production, where nothing was applied).

## 5. Production, read-only (23 Oct 2026 10:24 UTC, authorised Supabase connection)

Schema-level queries only, no customer rows: Postgres 17.6; latest migration `20261020151858`; no pilot objects or
migrations; `canonical_email()`, `store_subscription_evidence`, `revenuecat_webhook_events`, `ai_calls`,
`profiles.is_internal` present. Edge function versions: `gemini-proxy` v196, `analyze-bank-statement` v80,
`splitbill-create` v58, `atlas-checkin` v22, `whisper-stt` v53, `tts-stream` v56.

## 6. Not verified (and why)

| Item | Why | Needed |
|---|---|---|
| Store-sandbox purchases, arm A and B (B02, B03, B06, B07) | Arm B product does not exist; no sandbox tester in this session | R4–R6 |
| Release device / native runtime (O07) | No release candidate built; simulator only | R11 |
| Notification delivery | Only local scheduling exists; not observed firing | device test |
| Edge functions under Deno | No Deno locally; jest covers the gate logic, not the deployed bundle | staging deploy |
| Old binary against the new backend (A22) | No old build exercised | soft-pilot soak (RELEASE-HANDOFF step 5) |
| Live Solon responses (I02, I07, I10) | No authorised evaluation environment | eval run |
| Performance (O05, O06) | Not measured | device runs |
| Onboarding S02–S04 journey | Owned by `feat/onboarding-vnext` | R10 |
| Screen reader, contrast, RTL layout | Not run | manual review |
| Customer behaviour / experiment outcome | Nothing enrolled; the readout was run only on synthetic fixtures | pilot |
