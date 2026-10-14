# Three free scans + one-time announcement — plan, contract, evidence matrix

Session: 2026-10-14. Worktree `../STASH_AI-three-free-scans`, branch `codex/three-free-scans`,
base `origin/main` @ `3a9cca39` (fetched 2026-10-14). Orchestrator: Claude Opus 5.5.
Implementers/testers: Claude Sonnet subagents (Agent tool, `model: sonnet`).

## Ground truth found before building (read-only)

| Fact | Evidence |
|---|---|
| Deployed `analyze-bank-statement` is v80 and byte-identical to `origin/main` for every file it ships except `_shared/{auth,language,revenueCatState}.ts` | `get_edge_function` → diffed in scratchpad |
| Statement pool (Analyse statement): `FREE_STATEMENT_SCANS = 1`, counter `profiles.onboarding_scan_count`, CAS increment before the Gemini call, bounded refund on an unusable read | `supabase/functions/analyze-bank-statement/freeScan.ts`, `index.ts` ~L1965 |
| The "3" in the brief comes from the stale primary checkout (`feat/monthly-paid-intro-399`), not from main or production | `git show origin/main:…/freeScan.ts` |
| Transaction screenshot pool (Scan transactions, the expense fast path): `gemini-proxy` `scan_transactions` → `consume_free_scan` → `free_action_usage(action='scan_free_lifetime')`; `free_scan_cap()` returns **1** live | live `pg_get_functiondef`, `gemini-proxy/index.ts` ~L615 |
| Live usage of that pool: 2 rows total (one used=0, one used=1) | read-only count, no user data read |
| Receipt scan (`scan_receipt_items`) is Pro-only, in neither pool | `PRO_ACTIONS` in gemini-proxy |
| Guest (anonymous) onboarding scan runs on its own anon id; `signUp` creates a new id, so guest usage never carries to the account today | `lib/plan/statementScan.ts ensureScanSession`, `context/AuthContext.tsx` signUp |
| Existing one-time popup `ScanGiftPopup` says "You've got 1 free scan" and promises "snap a paper statement" (the transaction scan does not cover statements) | `components/ScanGiftPopup.tsx` |
| Existing per-account cross-device ack table: `user_nudge_state` (own-row RLS + grants, live) | live `pg_policies` / grants |

**Where a tester sees "one":** production policy (both pools cap 1), the Home gift popup ("1 free scan"),
the paywall comparison row (`lib/proFeatures.ts`: "1 free try") and the scanner's "1 free scan left" label.
Not a client-only bug: the server cap is 1.

## Product decision recorded (scope)

"Three free scans" = **the transaction screenshot pool** (Scan transactions). That is the capability the
announcement describes and the expense fast path. The statement-analysis pool stays at its current single
free analysis; nothing new promises three statement analyses. Lifetime semantics kept (no reset).

## Contracts (authoritative; paywall/language sessions read these)

### SQL (new migration `20261014160000_three_free_transaction_scans.sql`)
- `free_scan_cap()` → **3** (durable accounts). `free_scan_guest_cap()` → **1**.
  `free_scan_cap_for(p_user_id uuid)` → guest cap for an anonymous auth user, else `free_scan_cap()`;
  0 for unknown user.
- `get_free_scan_allowance()` → same columns `(used_count, cap_count, remaining)`; `cap_count` is now
  per caller (`free_scan_cap_for(auth.uid())`). `remaining = greatest(cap - used, 0)`, 0 without profile.
- Legacy `consume_free_scan(uuid)` keeps its signature, uses `free_scan_cap_for`. Old builds keep working.
- `free_scan_requests` (service-only): one row per (user_id, request_id): payload hash, status
  `charged|done|refunded|blocked`, replays, timestamps.
- `consume_free_scan_request(p_user_id, p_request_id, p_payload_hash)` →
  `(outcome text, used_count int, cap_count int)`; outcomes:
  `charged` (spent one slot) · `replay` (same id + same hash within 15 min, ≤2 replays, NOT charged again) ·
  `exhausted` · `pending` (exhausted but another of this user's requests is `charged` and < 3 min old: retry
  shortly, not a paywall) · `conflict` (same id, different payload) · `expired` (same id + same payload
  already charged, replay bound/window passed: never charged again) · a `blocked` row answers `exhausted` ·
  `denied` (no profile / bad input). Row-locks the usage row: concurrent last-slot callers serialize, the loser
  only sees `exhausted` when the slot is really gone.
- `settle_free_scan_request(p_user_id, p_request_id)` → charged→done. `refund_free_scan_request(…)` →
  charged→refunded and `used - 1`, exactly once (no decrement for a guest whose usage was already claimed).
  `block_free_scan_request(…)` → charged→blocked (the proxy's monthly loop cap refused it after the charge:
  slot stays spent, never replays, never counts as `pending`).
- Guest carry-forward: `scan_usage_handoffs` (service-only). `begin_scan_handoff()` (anonymous caller only)
  returns an opaque token (only its sha256 is stored). `claim_scan_handoff(p_token)` (non-anonymous caller
  only) → `(outcome text, carried int, remaining int)`; adds the guest's used count to the account, capped at
  the account cap, never lowers or overwrites it; one claim per token; idempotent for the same account.
  Only an account created AFTER the token can claim (`not_allowed` otherwise: signing in to an older account
  on the device never takes the guest's scans). Guest scans still `charged` (in flight) are not carried.

### gemini-proxy `scan_transactions`
- Request: optional `payload.scan_request_id` (uuid v4) — one per logical attempt; a retry of the SAME images
  reuses it. Absent → legacy path (old builds).
- Free-user 200 response gains `free_scan: { remaining: number, cap: number, replay: boolean }`.
- 402 `{ error: 'free_scan_used', code: 'pro_required' }` unchanged (exhausted).
- New 409 `{ error: 'free_scan_pending', code: 'scan_in_progress' }` (another scan still holds the last slot).
- New 409 `{ error: 'scan_request_conflict' }` (reused id with other images): client mints a new id and
  retries once.
- New 409 `{ error: 'scan_request_expired' }` (same images, already charged, past the replay window): a plain
  failure on the client, no same-id retry, no re-mint.
- Monthly loop cap (429 from `ai:scan:free:month`) after a request-id charge: row → `blocked`, answered 402.
- Pro: never touches any of this.

### Client
- `useScanAccess()` adds `cap: number | null` and `fromServer: boolean` (true only after a live server read
  this session for this user).
- Announcement campaign key `scan_allowance_3_v1` in `user_nudge_state` (reason `dismissed|acted`) plus
  local cache `scanAnnouncement:v1:<userId>`.

## Issue → evidence matrix

| # | Report / requirement | Reproduction | Code path | Cause | Owner | Acceptance | Status |
|---|---|---|---|---|---|---|---|
| 1 | Tester sees only one free scan | live SQL `free_scan_cap()`=1; deployed v80 `FREE_STATEMENT_SCANS`=1 | gemini-proxy gate, SQL caps, copy | server policy 1, copy says 1 | S1 + C1 | 3 total for accounts; 1 used → 2 left; 3 used → 0 | see RESULTS.md |
| 2 | Guest path honest; no fresh pool on upgrade/sign-in | code read: anon id ≠ account id | spendScan, AuthContext, SQL | separate ids, no carry | S1 + C1 | guest preview 1, carried on claim, copy names the account step | |
| 3 | Atomic, idempotent, no charge for picker/paywall/malformed | code read: consume after validation; no request id | gemini-proxy, scanTransactions | no logical-request id | S1 + C1 | request-id contract; PGlite concurrency tests | |
| 4 | Lost race ≠ paywall; no double charge | code read | SQL consume | (row lock already) + no pending signal | S1 + C1 | `pending` outcome, client retry copy | |
| 5 | Pro never consumes; failures don't fabricate grants | code read: Pro first | gemini-proxy, scanAllowance | n/a (verify) | S1 + C1 | guard tests | |
| 6–10 | One-time announcement | n/a (new) | ScanGiftPopup, scanGiftPopup.ts, Home | old popup: local-only seen, wrong copy | C2 | eligibility/ack/i18n tests + sim | |
| — | Paywall comparison row says "1 free try" | read `lib/proFeatures.ts` L156 | proFeatures | stale copy | C1 | "3 free scans" | |

Status columns are filled in `RESULTS.md` with: implemented / tested / integrated / prepared / deployed / live.

## Ownership (no two agents edit the same file)

- **S1 backend**: new migration, `supabase/functions/gemini-proxy/index.ts` (scan gate + scan case only), new
  `supabase/functions/_shared/freeScanRequest.ts`, `__tests__/threeFreeScansMigration.test.ts`,
  `__tests__/geminiProxyGuards.test.ts`, `__tests__/freeScanAllowanceMigration.test.ts` (only if needed).
- **C1 client quota**: `lib/scanTransactions.ts`, `lib/scanAllowance.ts`, `hooks/useScanAccess.ts`,
  `app/scan-expenses.tsx`, `lib/plan/spendScan.ts`, `components/onboarding/plan/PlanOnboardingFlow.tsx` (copy +
  handoff call), `lib/proFeatures.ts`, `components/ExpenseEntry.tsx`/`QuickExpenseModal.tsx` (only if needed),
  `constants/i18n/threeFreeScansStrings.ts` (new) + its registration line in `autoStrings.ts`, tests.
- **C2 announcement**: `lib/scanGiftPopup.ts`, `components/ScanGiftPopup.tsx`, `app/(tabs)/index.tsx` (gift
  block only), `constants/i18n/scanGiftStrings.ts`, `lib/analytics.ts` (gift events only), tests.
- Out of scope: Klarna/BNPL, appearance/theme, support tickets, bank-link UI, statement pool cap, pricing.

## Adversarial review (2026-10-14) — findings and fixes

Independent reviewer, evidence in `__tests__/threeFreeScansAdversarial.test.ts` (each finding began as a failing test).

| Id | Finding | Fix |
|---|---|---|
| F1 (major) | Loop-cap 402 left the request `charged`: same id replayed past the limit for free | `blocked` status + `block_free_scan_request`, called in the 429 branch |
| F2 (major) | Entitlement refresh throws → `viewerIsPro` false → Pro user could see the announcement | Home also requires `readLastKnownPro(userId) === false` |
| F3 (minor) | Retry after the 15-min window → `conflict` → client re-mints → second slot charged | new `expired` outcome / 409 `scan_request_expired`, not retryable, not re-minted |
| F4 (minor) | Any account signing in on the device could claim the guest token | claim only into an account created after the token |
| F5 (minor) | Guest scan refunded after the claim: account charged, guest re-opened | in-flight guest scans not carried; refund after claim keeps the guest spent |
| F6 (nit) | False "still finishing" for up to 3 min after the loop cap | fixed by F1 (`blocked` is never `pending`) |
| F7 (nit) | App killed after the charge: next pick is a new id | accepted (server settles the first row; not persisted) |
| F8 (nit) | Replay admitted while the first attempt is in flight can win after that attempt is refunded | accepted (bounded: 2 replays per request) |
