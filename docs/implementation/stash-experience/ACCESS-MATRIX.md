# Access matrix (W1)

Server truth: `access_state()` / `access_core_enforced()` (migrations `20261023120000`/`120100`). Client mirror:
`lib/access/accessPolicy.ts` (`resolveAccessView`, `capabilitiesFor`). Enforcement only bites while
`access_pilot_config.enforcement_enabled`; every other row of this table is the existing behaviour.

## Account states

| State | Defined by (server) | Client phase |
|---|---|---|
| Legacy (any pre-pilot or ineligible account) | no `access_pilot_members` row | `not_in_pilot` |
| Eligible, not yet offered | eligibility `eligible`, no member row | `eligible` |
| Member, not started | member row, no grant (only if the automatic start failed, D15) | `not_started` |
| Active grant | grant, `access_pro_until > now()` | `active` / `ending_soon` (last 3 days: price shown, D16) |
| Expired pilot | member, grant ended, no other entitlement | `expired` |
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
| New expense (manual, offline) | L | ✗ → Start | ✓ (offline under lease) | ✗ → Subscribe; draft kept | ✓ | ✓ draft; server decides on sync | L |
| Screenshot scan | L (free tries) | ✗ → Start | ✓ | ✗ → Subscribe | ✓ | ✗ until known (no false promise) | L |
| Statement analysis | L | ✗ → Start | ✓ | ✗ | ✓ | ✗ until known | L (1 anon try) |
| Atlas / Solon / voice / insights | L (free caps) | ✗ → Start | ✓ (Pro limits shown) | ✗ | ✓ | ✗ until known | L |
| New plan / budget / goal / pot / bill / runway / rule / split | L | ✗ → Start | ✓ | ✗ | ✓ | draft only | L |
| Edit / delete / mark existing bill paid (incl. edits saved as upserts) | L | ✓ | ✓ | ✓ | ✓ | ✓ | L |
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
| Database | `trg_access_enforce_core` (BEFORE INSERT, caller-scoped) on transactions + 20 core tables; `trg_access_enforce_quota` on free-quota tables/counters (owner-scoped) | PT402 `access_required` (PostgREST → HTTP 402) |

Exceptions encoded in the database: nested trigger inserts of an allowed statement; service-role writes (settlement,
webhooks, crons); transactions whose `external_id` is bound to an open admission; quota refunds; avatar validation.

## Offline and in-flight policy (D4)

| Situation | Behaviour |
|---|---|
| Online, entitled | Client keeps an `offline_lease` (≤30 uses, completable until access end + 72 h) cached per account |
| Offline manual entry while the cached state says active | Entry saved locally with its idempotency key and the lease id; flush registers the key, then inserts. Exactly once (unique index) |
| Offline entry when the cached state says expired / not started | Entry kept as a draft marked "needs access"; never silently discarded; not retried in a loop |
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

The app follows these switches (D12): with `starts_enabled` off a not-started member is treated as legacy; with
`enforcement_enabled` off nothing is gated in the app either, and the expired surfaces stop saying a membership is
required.

Client flag `accessPilot` (bundle) only decides whether the pilot surfaces render; the server decides who is a member.
A member on a bundle without the flag still gets the generic 402/paywall behaviour on refused writes (old-client
compatibility, A22).

## Residual risks (documented, accepted for the pilot)

- A new mailbox gets a new 14-day free period (no fingerprinting; D5).
- A hoarded lease/scan admission can add ≤30 manual + ≤3×200 scanned entries in the completion window after expiry.
- An expired member can keep editing existing rows (D3).
- A paying user whose RevenueCat purchase has not reached the database yet is "enforced" by the database for that
  window. Mitigations (B08, never ask a payer to pay again): the edge gate asks RevenueCat (`reconcileProEntitlement`,
  which also backfills `profiles`) before refusing; on a database 402 the client, when the store already says Pro
  (`refusalAction` → `reconcile`), awaits `sync-entitlement` and resends the kept rows instead of opening Subscribe.
  A write refused in that window is kept on the phone, not lost.
