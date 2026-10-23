# Requirements ledger — seven-day access pilot

Statuses (ACCEPTANCE §1): **passed** · **implemented/unverified** · **blocked: <named prerequisite>** · **not started**
· **failed** · **n/a (evidence)**. "passed" names the evidence level it was established at; a level not named was not
exercised. Evidence keys:

| Key | Meaning |
|---|---|
| DB#n | Isolated PostgreSQL 17.6 suite `scripts/audit/access-pilot-smoke.mjs`, check n (30 checks; VERIFICATION §2) |
| U:file | jest unit/integration test file in `__tests__/` |
| SIM:name | Inspected screenshot `evidence/<name>.png`, iPhone 17 simulator, iOS 26.4, dev build, `__DEV__` fixture state (no server, no account) |
| CODE | Read-through of the implementation only — not evidence of behaviour |

Commit for all evidence: see VERIFICATION §1 (final run). Production: nothing deployed; read-only schema inspection only.

## 1. Product requirements (BUILD-BRIEF §2)

| ID | Status | Implementation | Evidence | Remaining limitation |
|---|---|---|---|---|
| P01 explicit server-owned 168 h start | passed (DB, unit, SIM) | `start_access_period` (migration 120000), `app/access/start.tsx`, `accessClient.startAccessPeriod` (persisted request id) | DB#4, DB#5, DB#8; U:accessPolicy; SIM:s01-started | Not on a device; not against a deployed backend |
| P02 no store subscription / card; expiry never charges | passed (DB, CODE) | Start path calls only the RPC; no RevenueCat call; S01/S08 copy | DB#4 ("no store/purchase record"); CODE: `app/access/start.tsx` has no purchase import | Store-side "no charge" is by construction (no purchase exists); no sandbox run |
| P03 all available personal Pro features with visible allowances | implemented/unverified | `profiles.access_pro_until` mirror + protect trigger so every SQL/edge/client Pro gate sees the grant (D1); S01 fair-use line = server caps (`ai:gemini:month` 2500, `ai:statement:month` 100) | DB#4 (Pro mirrored), DB#7; CODE (caps) | Features not exercised one by one in the app; burst limits (30/min, 400/h) not disclosed (abuse controls) |
| P04 expiry: core creation needs entitlement; records, export, billing, restore, support, sign-out, delete stay | passed (DB, unit), implemented/unverified (app) | Enforcement migration 120100; client gates (`accessGateRegistry`, `QuickExpenseModal`, `subscription.ts` helpers, `splitBill`, `useObligations`); S08 links; `exportRecords.ts` | DB#18 (incl. upsert edits allowed, upsert creation refused), DB#22, DB#23; U:accessLifecycle (CSV); U:accessBalanceGates; SIM:s08-expired-intro-terms | Each protected route not walked on a device |
| P05 existing promises preserved | passed (DB, unit) | Eligibility excludes any independent entitlement / previous subscriber; enforcement only for members; protect trigger uses `greatest` | DB#3, DB#7, DB#9, DB#16, DB#21; U:accessPolicy (A08, A14) | Production accounts not inspected individually (no customer reads) |
| P06 UK price arms; store terms authoritative | blocked: arm B store product + store sandbox | `lib/access/accessOffer.ts` (store-only terms, armMismatch, unavailable), `hooks/useAccessOffer.ts`, `arm_products` config + CHECK | U:accessOffer (9); DB#2, DB#14 | No arm B product exists; no sandbox purchase; £6.99 renewal unverified |
| P07 persistent eligibility/assignment | passed (DB) | `access_pilot_members` written once at offer view; `access_arm_for` deterministic | DB#5, DB#14 | Reinstall / second device not exercised on devices (server identity is the key) |
| P08 screenshot scan prominent, manual offline, sparse never complete | implemented/unverified | Expense sheet unchanged (scan stays first); offline queue keeps refused rows (`access_blocked_at`); finding scope line "Not your whole account" | U:accessFinancialInvariants (A17/A18), U:accessFirstFinding (M01) | Onboarding import paths (S02–S04) are owned by `feat/onboarding-vnext`, not changed here |
| P09 settle existing shared obligation; keep confirmed-bill reminders | passed (DB), implemented/unverified (app) | Settlement is service-role (`splitbill-mark-paid`); enforcement exempts it; access reminders never cancel bill reminders | DB#23 | Reminder retention after expiry not observed on a device |
| P10 inert, no production action | passed (DB, CODE) | Config defaults; `accessPilot` flag default false (`STASH_ACCESS_PILOT`) | DB#1, DB#2; CODE `lib/featureFlags.ts` | — |

## 2. Screen contracts (BUILD-BRIEF §8)

| ID | Status | Implementation | Evidence | Remaining limitation |
|---|---|---|---|---|
| S01 Start free access | implemented/unverified (SIM fixture) | `app/access/start.tsx`: benefits, allowances, exact end preview, no-payment line, store terms or honest "couldn't load", one primary action, eligibility errors, offline/paused/error messages, started state with next task | SIM:s01-start-offer-intro-terms, SIM:s01-started, SIM:s01-ax5-largest-text-reflow; U:accessPolicy (previewEnd), U:accessOffer | Real account + backend start not run in the app; error states reviewed in code, not all captured |
| S02 Choose / import data | not started (in this branch) | Existing expense sheet and scanner unchanged; S01 "started" routes to "Scan my bank app" | CODE | Onboarding-vnext owns the redesign; integration point in RELEASE-HANDOFF §Onboarding |
| S03 Review findings | not started (in this branch) | Existing scan review unchanged; scan admissions bind reviewed rows (D4) | DB#20 | As S02 |
| S04 Confirm the plan | not started (in this branch) | Existing plan onboarding unchanged | — | As S02 |
| S05 First useful result | implemented/unverified | `components/access/AccessFindingCard.tsx` + `lib/access/firstFinding.ts` on Home (bill due / top category / next bill) with scope line and Solon handoff; `first_value_reached` | U:accessFirstFinding (9), U:accessMilestones | Not captured on a Home with real synthetic data (needs a signed-in synthetic account against an isolated backend) |
| S06 Next meaningful return | implemented/unverified (partial) | Home banner (active/ending/expired), finding card on return, `meaningful_return` | U:accessMilestones | No new state-selected "return task" beyond the finding; four of six return actions not yet emitted (EXPERIMENT §6) |
| S07 Access-period recap | implemented/unverified (SIM fixture) | `app/access/recap.tsx`, `lib/access/accessRecap.ts`, weekly-recap suppression while open | SIM:s07-recap-sparse-ending-soon; U:accessLifecycle; U:accessPolicy (N01) | Only the sparse state captured |
| S08 Expiry and subscription | implemented/unverified (SIM fixture); purchase blocked: store sandbox | `app/access/index.tsx`: no-payment line, what needs membership vs always free, store terms revalidated before checkout, early-subscribe note, pending/cancel/fail/restore, manage billing, records/export/account links | SIM:s08-expired-intro-terms; U:accessOffer (termsChanged) | No sandbox purchase; active/subscribed/error states not all captured |

## 3. Access, identity and server enforcement

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| A01 | passed (DB) | DB#4 | — |
| A02 | passed (DB) | DB#5 (30 concurrent + retry) | Client double tap: request id persisted (CODE) |
| A03 | implemented/unverified | Server identity keyed (DB#5, DB#14); client cache per account (CODE) | No reinstall / second device run |
| A04 | not started | Anonymous accounts are never members (DB#3); draft preservation through conversion is existing app behaviour | Anonymous→account conversion not exercised for this cohort |
| A05 | implemented/unverified | `start.tsx` error/offline paths keep the screen, no local countdown (CODE) | Not captured |
| A06 | passed (DB, unit) | DB#8 (µs boundary); U:accessPolicy (DST render, F04) | — |
| A07 | passed (unit) | U:accessPolicy (moved clock) | Device time-zone change not run |
| A08 | passed (DB, unit) | DB#3, DB#16; U:accessPolicy | — |
| A09 | passed (DB) | DB#9 | Client "renewal off" label is existing UI |
| A10 | implemented/unverified | `past_due` counts as independent entitlement (CODE: `access_independent_entitlement`) | Grace not exercised |
| A11 | passed (unit) | U:accessPolicy (loading/unknown ≠ expired; 72 h cache bound) | — |
| A12 | passed (DB) | DB#6 | — |
| A13 | passed (DB) | DB#6, DB#26 | Edge functions not run (no Deno locally) |
| A14 | passed (DB, unit) | DB#7, DB#9, DB#21; U:accessPolicy | — |
| A15 | implemented/unverified | Existing webhook ledger dedupe by event id; grant unaffected by webhook writes (DB#7) | Out-of-order replay not run in this build |
| A16 | passed (unit), implemented/unverified (app) | U:accessMilestones (A16); AccessContext clears cache, lease, reminders, widget per account (CODE) | Account switch not run on device |
| A17 | passed (DB, unit) | DB#19; U:accessFinancialInvariants | — |
| A18 | passed (DB, unit) | DB#18; U:accessFinancialInvariants (kept, not parked) | — |
| A19 | passed (DB, unit) | DB#20; U:applyScannedTransactions (keys bound before the first insert; queued rows carry the admission) | Not run in the app across a real end-of-week boundary |
| A20 | passed (DB), implemented/unverified (app) | DB#18; S08 links (SIM:s08-expired-intro-terms) | Each route not walked |
| A21 | passed (DB) | DB#23 | — |
| A22 | implemented/unverified | Enforcement is server-side and member-only; old bundles get the generic 402 path (ACCESS-MATRIX) | No old binary exercised; RELEASE-HANDOFF requires a soak with enforcement off |
| A23 | passed (DB, unit) | DB#12, DB#25, DB#30; U:accessPolicy (the app follows the starts/enforcement switches, D12) | — |
| A24 | passed (DB), implemented/unverified (UX) | DB#22; S01 fair-use line matches caps (CODE) | Rate-limit vs paywall messaging not exercised in app |

## 4. Financial correctness and import recovery

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| M01 | passed (unit) | U:accessFirstFinding (sparse scope) | Only the finding; plan engine coverage is existing behaviour |
| M02 | not started (in this branch) | — | Statement path owned by onboarding/scanner work |
| M03 | n/a here | No balance logic changed except F08 | Existing engine behaviour |
| M04 | passed (unit) | U:accessFinancialInvariants (F08, both modes) — fixed a real double deduction in `lib/safeToSpend.ts` (D8) | Server mirror (`cashflow-summary`) lacks the same charge-day matching (pre-existing, RELEASE-HANDOFF) |
| M05 | not started | — | Existing "already paid" flow not changed |
| M06 | not started | — | Existing |
| M07 | passed (DB, unit) | DB#19; existing idempotency key reused | — |
| M08–M10 | not started | — | Existing behaviour, not changed |
| M11 | passed (unit, finding only) | U:accessFirstFinding (M11) | — |
| M12 | passed (unit) for the pilot's own paths | Kept-row path for refused saves (U:accessFinancialInvariants); debt payment / pot moves / bill auto-posting stop before the balance moves (U:accessBalanceGates) | Other existing linked side effects unchanged |
| M13 | not started | — | Plan edits not changed |
| M14 | implemented/unverified | Widget neutral when expired (U:widgetSnapshot N11); finding recomputed on source change (U:accessFirstFinding I04) | Solon facts / recap consistency not run in app |
| M15 | not started | — | Scanner unchanged |

## 5. Screens, interaction and accessibility

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| U01 | implemented/unverified | SIM fixture S01 → started | No real account journey |
| U02 | not started (in this branch) | — | Onboarding-vnext |
| U03 | implemented/unverified | One primary action per access screen (SIM screenshots) | — |
| U04 | implemented/unverified | Banner states via dev gallery (`app/access/dev.tsx`) and code; placed above PromoBanner | Home not captured with a signed-in account |
| U05 | implemented/unverified | Start/purchase are idempotent server-side; drafts kept (CODE, DB#5) | Interruption not exercised |
| U06 | passed (SIM, S01 only) | SIM:s01-ax5-largest-text-reflow | S07/S08 at AX5 not captured |
| U07 | implemented/unverified | Roles, labels, announcements in code | No VoiceOver run |
| U08 | implemented/unverified | 124 sources × 7 languages, placeholders and brand guarded (U:accessPilotI18n) | RTL (Arabic) layout not captured; Arabic UI is RTL-disabled app-wide |
| U09 | implemented/unverified | No motion added; amber/green on dark tokens | Contrast not measured |
| U10 | implemented/unverified | Loading/error/retry states in all three screens (CODE) | Not all captured |
| U11 | implemented/unverified | S01 auto-shows once per account; weekly recap suppressed while access recap open (CODE) | Modal sequencing not exercised |
| U12 | passed (unit) | U:accessLifecycle (nothing recorded line), U:accessFirstFinding (I03) | — |
| U13 | implemented/unverified | S08 shows store terms + early-subscribe consequence before checkout | No sandbox sheet |
| U14 | not started | — | Onboarding variants untouched |

## 6. Solon, findings, memory and actions

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| I01 | passed (unit) | U:accessFirstFinding | — |
| I02 | passed (unit) | U:accessFirstFinding (seed carries facts + scope) | Delivered Solon response not evaluated |
| I03 | passed (unit) | U:accessFirstFinding | — |
| I04 | passed (unit) | U:accessFirstFinding (new id on changed facts) | — |
| I05–I06 | not started | Approved actions not extended in this build | Existing ActionProposalCard behaviour |
| I07 | implemented/unverified | Finding is deterministic and shown without AI; Solon is optional | — |
| I08 | passed (unit, client part) | U:accessFirstFinding (quoted, stripped, capped) | Server grounding not re-evaluated with a live model |
| I09 | n/a here | Memory untouched | — |
| I10 | implemented/unverified | Copy reviewed: no shame, no urgency | No live model eval |
| I11 | passed (unit) | U:accessFirstFinding (dismissal memory) | — |

## 7. Recaps, notifications and widget

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| N01 | passed (unit) | U:accessPolicy, U:accessLifecycle | — |
| N02 | implemented/unverified | Weekly auto-recap skipped while the access recap is open (CODE `app/(tabs)/index.tsx`) | Overlap not exercised |
| N03 | passed (unit) | U:accessLifecycle | — |
| N04 | n/a here | Bill reminders unchanged | — |
| N05 | passed (unit) | U:accessLifecycle (ids keyed by grant, past skipped) | Multi-device not run |
| N06 | implemented/unverified | Never prompts; outcome event `no_permission` (CODE) | — |
| N07 | implemented/unverified | Reminders cancelled when phase leaves the pilot (CODE AccessContext) | Not run |
| N08 | implemented/unverified | Bill reminders untouched by access code | — |
| N09 | n/a here | No new daily-spend push | — |
| N10 | implemented/unverified | Cleared on account change (CODE) | Not run |
| N11 | passed (unit) | U:widgetSnapshot (expired/not started → Open Stash, per account) | Native widget not observed |
| N12 | implemented/unverified | `access_period` tap routes to `/access/recap` or `/access`, which re-read state (CODE `app/_layout.tsx`) | No delivered notification tapped |

Push delivery: **not verified** — only local scheduling exists and it was not observed firing on a device.

## 8. Purchases and commercial integrity

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| B01 | passed (DB, CODE) | DB#4 | — |
| B02 | blocked: store sandbox + verified arm A product | U:accessOffer (UI wiring only) | — |
| B03 | blocked: arm B product does not exist | U:accessOffer (B product / armMismatch) | — |
| B04 | passed (unit) | U:accessOffer (ineligible → regular terms; arm product looked up across offerings, else the default monthly with its true terms and `arm_mismatch`, D13; termsChanged) | Real eligibility change not observed |
| B05 | passed (DB), implemented/unverified (copy) | DB#21; S08 early-subscribe sentence | No sandbox |
| B06 | implemented/unverified | Distinct cancel / pending / failed / store-accepted-but-unconfirmed states (D14); grant untouched (CODE) | No sandbox |
| B07 | implemented/unverified | Restore on S08 → existing `restorePurchases` | No sandbox |
| B08 | implemented/unverified | Edge reconciles with RevenueCat before refusing; client reconciles + resends on 402 for store-Pro (U:accessGateEdge, U:accessPolicy) | No real late-webhook run |
| B09 | implemented/unverified | Manage billing → store management (existing) | — |
| B10 | implemented/unverified | Grant never shortens/extends paid states (DB#7, DB#9) | Refund/revocation not run |
| B11 | implemented/unverified | Store-localised price strings only; GBP/GBR cohort | iOS and Android both untested in sandbox |
| B12 | passed (DB) | DB#3 (lifetime, paid, family, creator excluded) | — |
| B13 | implemented/unverified | Same entitlement for both arms; B product must share the subscription group (EXPERIMENT §4) | Store config pending |
| B14 | passed (DB), implemented/unverified (app) | DB#18; S08 | — |

## 9. Experiment, privacy and reports

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| E01 | passed (DB) | DB#14 (400 synthetic, persistent) | — |
| E02 | passed (DB) | DB#3 | Storefront is client-reported (EXPERIMENT §2) |
| E03 | passed (reporting fixture) | DB#27 | — |
| E04 | passed (unit, CODE) | U:accessOffer (non-monthly refused); arms differ only in terms | — |
| E05 | implemented/unverified | Revenue joined on Supabase user id | RevenueCat alias mapping not re-verified in production |
| E06 | passed (reporting fixture) | DB#27 | — |
| E07 | passed (reporting fixture) | DB#27 | — |
| E08 | passed (reporting fixture) | DB#27 (per currency, no conversion) | Token prices must be GBP (EXPERIMENT §7) |
| E09 | passed (unit) | U:analyticsCatalogue (typed props only) | — |
| E10 | passed (reporting fixture) | DB#27 (unpriced calls visible) | — |
| E11 | passed (reporting fixture) | DB#28 | — |
| E12 | passed (DB, unit) | DB#25; U:accessPolicy (app gates lift with enforcement off) | — |

## 10. Integration and release

| ID | Status | Evidence | Limitation |
|---|---|---|---|
| O01 | passed | Own worktree from `3edfb2c4`; shared checkout untouched; no dependency changes (`git diff 3edfb2c4 -- package.json package-lock.json` empty) | — |
| O02 | passed (DB) | DB#29 | — |
| O03 | passed (DB) | DB#2, ACCESS-MATRIX combinations | — |
| O04 | passed | VERIFICATION §1 | — |
| O05 | not started | — | No performance measurement in this build |
| O06 | not started | — | — |
| O07 | blocked: compatible release device | — | Required before any OTA |
| O08 | passed (DB) | DB#30 | — |
| O09 | implemented/unverified | Translations; pilot-only FAQ answers; terms/privacy drafts held back in `LEGAL-DRAFTS.md` (pages unchanged) | Legal and native-speaker review pending |
| O10 | implemented/unverified | This ledger, VERIFICATION, RELEASE-HANDOFF | Reviewer to confirm |

## 11. Independent review (W8) — findings and dispositions

A separate reviewer read the full diff against BUILD-BRIEF and ACCEPTANCE (read-only, 23 Oct). No Critical finding.
Every High finding was checked against the code before acting.

| Finding | Severity | Disposition | Evidence |
|---|---|---|---|
| H1 app ignored the server's starts/enforcement switches (pause/rollback needed an app update) | High | Fixed (D12) | U:accessPolicy |
| H2 arm product not in the current offering → no purchase path for an expired member | High | Fixed (D13) | U:accessOffer |
| H3 store-successful purchase without entitlement reported as "Nothing was charged" | High | Fixed (D14) | CODE; catalogue `unconfirmed` |
| H4 finding claimed bills were "already set aside"; top category mixed currencies | High | Fixed: only the confirmed fact is stated; other-currency rows excluded | U:accessFirstFinding |
| H5 scan admission (A19) not wired in the app | High | Fixed (D4 app wiring) | U:applyScannedTransactions |
| H6 debt payment after expiry moved balances and dropped the ledger row | High | Fixed: debt/pot moves/auto-posting stop before balances move (D3 amendment) | U:accessBalanceGates |
| H7 upsert edits refused by BEFORE INSERT triggers | High | Fixed: AFTER INSERT; confirmed failing with BEFORE | DB#18 |
| H8 Pro status not refreshed at start / at the end of the week | High | Fixed: subscription change notified on start and on the transition to expired | CODE |
| H9 offer view makes a member; "Not now" + enforcement limits new records | High (design) | Kept as a deliberate decision, owner flag with a one-line alternative (D11) | DB#17 |
| Admin shortening did not shorten | Normal | Fixed | DB#15 |
| Email hash unsalted / prune not scheduled | Normal | Peppered (D9); scheduling the prune is release prerequisite R12 | DB#11, DB#15 |
| `max_members` could overshoot | Normal | Fixed: joins serialised with an advisory lock when a cap is set | CODE |
| Parity test cited but missing | Normal | Comment corrected; no SQL-vs-edge parity test (limitation) | — |
| Report loses deleted accounts' revenue | Normal | Documented (EXPERIMENT §11) | — |
| gemini-proxy refused record-serving utilities | Normal | Fixed: exchange rates and categorisation stay open | U:accessGateEdge |
| Bill auto-posting failed on every open | Normal | Fixed: skipped quietly while blocked | U:accessBalanceGates |
| Future-dated creator gift edge case | Normal | Documented (rare) | — |
| Legacy paywall shown while access state is unknown | Normal | Accepted: unknown keeps legacy behaviour by design (A11) | U:accessPolicy |
| STATUS stale | Normal | Updated | STATUS.md |

