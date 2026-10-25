# Access matrix (W1)

Server truth: `access_state()` / `access_core_enforced()` (migrations `20261023120000`/`120100`; the optional weekly
allowance of D26 is `20261025120000`). Client mirror:
`lib/access/accessPolicy.ts` (`resolveAccessView`, `capabilitiesFor`). Enforcement only bites while
`access_pilot_config.enforcement_enabled`; every other row of this table is the existing behaviour.

## Account states

| State | Defined by (server) | Client phase |
|---|---|---|
| Legacy (any pre-pilot or ineligible account) | no `access_pilot_members` row | `not_in_pilot` |
| Eligible, not yet offered | eligibility `eligible`, no member row | `eligible` |
| Member, not started | member row, no grant (only if the automatic start failed, D15) | `not_started` |
| Active grant | grant, `access_pro_until > now()` | `active` / `ending_soon` (last 3 days: price shown, D16) |
| Expired pilot | member, grant ended, no other entitlement | `expired` (with the weekly allowance when the server says it applies, D26) |
| Active paid | RevenueCat `stash_ai_pro` active / profile paid window | `subscribed` |
| Paid, renewal off | RevenueCat active, `willRenew=false`, period end in future | `subscribed` (ends shown) |
| Supported grace | RevenueCat active in billing retry / `past_due` | `subscribed` |
| Lifetime / promo / gift | `pro_plan=lifetime` or another `*_pro_until` window | `subscribed` (source other) |
| Unknown | state not yet read, read failed, no cache | `loading` / `unknown` |
| Anonymous draft | anonymous auth session | `not_in_pilot` (eligibility `anonymous`) |

## Capabilities × state

✓ allowed · ✗ refused (client routes to the right surface; server refuses) · — not applicable · L = legacy rules unchanged

| Capability | Legacy | Not started | Active | Expired | Paid / grace / lifetime | Unknown | Anonymous |
|---|---|---|---|---|---|---|---|
| View records, Home number, history | L | ✓ | ✓ | ✓ | ✓ | ✓ (cached) | L |
| New expense (manual, offline) | L | ✗ → Start | ✓ (offline under lease) | ✗ → Subscribe; draft kept. **With the weekly allowance on (D26): ✓ for the first `expired_allowance_per_week` (default 5) per London week, then ✗ with hint `allowance_used`** | ✓ | ✓ draft; server decides on sync | L |
| Income ("Add money"), transfer, statement import / scan, split bill | L | ✗ → Start | ✓ | ✗ → Subscribe (the allowance never covers them) | ✓ | draft only | L |
| Screenshot scan | L (free tries) | ✗ → Start | ✓ | ✗ → Subscribe | ✓ | ✗ until known (no false promise) | L |
| Statement analysis | L | ✗ → Start | ✓ | ✗ | ✓ | ✗ until known | L (1 anon try) |
| Atlas / Solon / voice / insights | L (free caps) | ✗ → Start | ✓ (Pro limits shown) | ✗ | ✓ | ✗ until known | L |
| New plan / budget / goal / pot / bill / runway / rule / split | L | ✗ → Start | ✓ | ✗ | ✓ | draft only | L |
| Edit / delete / mark existing bill paid (incl. edits saved as upserts; with the allowance on, an expense that took a free slot must stay a manual expense) | L | ✓ | ✓ | ✓ | ✓ | ✓ | L |
| Debt payment, pot deposit/withdrawal (balance + ledger row) | L | ✗ → Start | ✓ | ✗ → Subscribe (stopped before the balance moves) | ✓ | ✓ | L |
| Automatic posting of due bills | L | paused | ✓ | paused (reminders continue) | ✓ | ✓ | L |
| Settle an existing shared debt | L | ✓ | ✓ | ✓ (service path, clamped) | ✓ | ✓ | — |
| Basic CSV export | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| PDF report export | L (Pro) | ✗ | ✓ | ✗ | ✓ | ✗ | — |
| Subscribe / restore / manage billing / support / sign out / delete | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Confirmed-bill reminders already scheduled | ✓ | ✓ | ✓ | ✓ (stoppable) | ✓ | ✓ | — |
| New premium analysis jobs (Atlas check-ins) | L | ✗ | ✓ | ✗ (`atlas-checkin` filters) | ✓ | — | — |

## Enforcement layers

| Layer | Where | What |
|---|---|---|
| Client UX gate | `lib/access/*`, `context/AccessContext.tsx`, entry points | routes to S01/S08 before work is lost; never authoritative |
| Edge | `_shared/accessGate.ts` in `gemini-proxy`, `analyze-bank-statement`, `splitbill-create`, `requireSolonVoiceAccess`, `atlas-checkin` | 402 `access_required` for enforced members; fails open (DB still enforces) |
| Database | `trg_access_enforce_core` (AFTER INSERT, caller-scoped: an upsert that only updates an existing row must not be refused) on transactions + 20 core tables; with the allowance (D26) `trg_access_allowance_row_guard` (BEFORE UPDATE OF id, type, source, amount) and `trg_access_allowance_undo` (AFTER DELETE) on transactions; `trg_access_enforce_quota` on free-quota tables/counters (owner-scoped) | PT402 `access_required` (PostgREST → HTTP 402); hint `allowance_used` when a manual expense is refused only because the week's allowance is used up (D26) |

Exceptions encoded in the database: nested trigger inserts of an allowed statement; service-role writes (settlement,
webhooks, crons); transactions whose `external_id` is bound to an open admission; quota refunds; avatar validation;
and, only while `expired_allowance_enabled`, the weekly manual-expense allowance below.

## Free weekly allowance of manual expenses (D26, migration `20261025120000`, OFF by default)

| | |
|---|---|
| Who | A pilot member whose grant has ENDED and who has no other entitlement (`access_core_enforced` and a grant with `ends_at <= now`). Never a legacy account, subscriber, active member or a member who has not started. |
| What | A new `transactions` row with `type = 'expense'`, `source = 'manual'` and a **negative** `amount` (the app stores every expense as a negative amount), inserted by the caller's own request. A manual `expense` with a zero or positive amount is not taken: ordinary refusal and hint, no slot, no row. Income, transfers, `statement_import` / `statement_scan`, split bills, new plans / bills / goals / budgets, free-tier quotas and every edge-function path (Atlas, Solon, scans) stay Pro and cost no slot. Editing and deleting stay free (D3), except that a row that took a slot must stay a manual expense (see "Stays a manual expense"). |
| How many | `access_pilot_config.expired_allowance_per_week` (default 5, 1–20) per London calendar week: Monday 00:00 to Monday 00:00 `Europe/London`. The zone, not 7 × 24 h, decides the reset, so the weeks of 25 Oct 2026 and 28 Mar 2027 last 169 h and 167 h. |
| Switch | `access_pilot_config.expired_allowance_enabled`, default **false**. Off = the strict D2/D3 behaviour, with the original message and hint. It only matters while `enforcement_enabled` is on (without enforcement nobody is refused). |
| Counting | A ledger, `public.access_allowance_uses(user_id, week_start, transaction_id unique)`: deleting an expense later never gives a slot back, but **Undo within 10 minutes gives the free expense back** (a delete of an expense whose ledger row is less than 10 minutes old removes the ledger row with it; the app's own rollback of a failed save is the same delete; it needs the switch on and an enforced owner); a replayed idempotency key or an upsert that only updates costs nothing. A per-member advisory lock is taken before counting, so two simultaneous saves can never both take the last slot. The ledger is service-role only and leaves with the account. |
| Stays a manual expense | While the switch is on and the owner is enforced, a row that took a slot cannot be updated by the member's own request to a `type` other than `expense`, a `source` other than `manual`, a zero or positive `amount` (the app stores expenses as negative amounts) or a new `id`: `PT402` `access_required`, ordinary hint, row unchanged (`trg_access_allowance_row_guard`, BEFORE UPDATE OF those four columns). Another negative amount, merchant, category, date, notes and wallet stay free; rows that never took a slot are as free to edit as before (D3); the service role is not refused. |
| Offline | A row whose `external_id` is bound to an open admission (D4) passes first and uses no slot. Any other manual expense, including a queued one flushed later, takes a slot of the week in which the server receives it. |
| Refusal | The existing one (`PT402`, `access_required`), with hint `allowance_used` instead of `Subscribe to Stash Pro to add new records.` when the row was an eligible manual expense (negative amount) and the week is used up. Everything else keeps the ordinary hint. |
| What the app reads | `access_state().expired_allowance = { enabled, per_week, applies, used_this_week, remaining, week_start, resets_at }`. `applies` already includes the switch (`enabled` and an ended grant and enforced); `remaining` is 0 unless `applies`. `enabled` is what lets the app promise the allowance to a member who is still in the free period. An old server has no key (the app falls back to today's lock). |
| Readout | `access_pilot_report` adds `allowance_expenses` per arm: ledger rows of matured, non-test members inside the horizon. |

## Offline and in-flight policy (D4)

| Situation | Behaviour |
|---|---|
| Online, entitled | Client keeps an `offline_lease` (≤30 uses, completable until access end + 72 h) cached per account |
| Offline manual entry while the cached state says active | Entry saved locally with its idempotency key and the lease id; flush registers the key, then inserts. Exactly once (unique index) |
| Offline entry when the cached state says expired / not started | Entry kept as a draft marked "needs access"; never silently discarded; not retried in a loop |
| Offline entry when the cached state says expired with free expenses left (D26) | Queued and tagged `allowance_save` (kept in the persisted queue, never sent). The free count the gate, the quiet line and the toast use is the server's `remaining` (live or cached) minus the tagged rows still queued, so a restart offline cannot promise more than the server will take. A flush that inserts a tagged row reports it (one `access_allowance_used` per row) and the state is re-read; beyond the week's allowance the server refuses and the row is kept, never lost, and is first in line when a new week brings room |
| Scan started in the last 24 h of the free period | `scan_review` admission (≤ 200 rows, completable 24 h, ≤3 per 24 h) requested when the scan starts; reviewed rows bound to it before the first insert; queued rows carry it |
| Device clock moved | Authorisation is the server's `now()`; the client's countdown uses server time + a monotonic offset, so labels are right in any time zone and a moved clock cannot extend anything |
| Account switch / sign-out | Access cache, lease and access notifications cleared for the previous account |

## Flag / switch combinations

| enrollment | starts | enforcement | experiment | Meaning | Legal? |
|---|---|---|---|---|---|
| off | on | off | off | Shipped default: inert | ✓ |
| on | on | off | off | Pilot UI + grants, no lock (soft pilot / old-client soak) | ✓ |
| on | on | on | off | Full model, no price test | ✓ |
| on | on | on | on | Full model + price arms (needs both arm products, CHECK) | ✓ |
| off | on | on | any | Enrolment paused; existing members keep their terms | ✓ (pause) |
| any | off | any | any | Starts paused; not-started members are released from enforcement | ✓ (pause) |
| on | any | any | on, products missing | refused by CHECK `access_pilot_experiment_needs_products` | ✗ |
| on, no `eligible_after` | — | — | — | refused by CHECK `access_pilot_enrollment_needs_cutoff` | ✗ |

`expired_allowance_enabled` (D26) is independent of the table above: it is off in every shipped combination and changes
behaviour only for a member whose grant has ended, and only while `enforcement_enabled` is on. Turning it off restores the strict
D2/D3 behaviour at once; the week's ledger is kept and counts again when it is turned back on.

The app follows these switches (D12): with `starts_enabled` off a not-started member is treated as legacy; with
`enforcement_enabled` off nothing is gated in the app either, and the expired surfaces stop saying a membership is
required.

Client flag `accessPilot` (bundle) only decides whether the pilot surfaces render; the server decides who is a member.
A member on a bundle without the flag still gets the generic 402/paywall behaviour on refused writes (old-client
compatibility, A22).

## Residual risks (documented, accepted for the pilot)

- A new mailbox gets a new 14-day free period (no fingerprinting; D5).
- A hoarded lease/scan admission can add ≤30 manual + ≤3×200 scanned entries in the completion window after expiry.
- An expired member can keep editing existing rows (D3); with the allowance on, a row that took a free slot can only be
  edited into another manual expense (negative amount, same type and source).
- With the allowance on, the database cannot tell the Quick Expense "Expense" save from any other direct insert of an
  expense with `source = 'manual'` (a debt payment or pot ledger row, a plan-day log, an Atlas action card; all reach the
  database through `log_manual_transaction` or a plain insert with the member's JWT). The app gates those entry points
  itself (`requireAccess`), and the server only bounds the total at `expired_allowance_per_week` a week.
- The allowance bounds how many rows an expired member can add, not their amounts or categories.
- Undo gives the slot back for 10 minutes, so a member can save and undo as often as they like; what they KEEP from a
  week can never exceed `expired_allowance_per_week`.
- Slots are counted in the week the server receives the row, so an offline expense queued on Sunday and flushed on
  Monday takes a slot of the new week.
- A paying user whose RevenueCat purchase has not reached the database yet is "enforced" by the database for that
  window. Mitigations (B08, never ask a payer to pay again): the edge gate asks RevenueCat (`reconcileProEntitlement`,
  which also backfills `profiles`) before refusing; on a database 402 the client, when the store already says Pro
  (`refusalAction` → `reconcile`), awaits `sync-entitlement` and resends the kept rows instead of opening Subscribe.
  A write refused in that window is kept on the phone, not lost.
