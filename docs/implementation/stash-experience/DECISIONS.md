# Decisions

Format: question → evidence → chosen behaviour → rejected alternative → verification.

## D1 — How the 7-day grant reaches every Pro gate

- **Question.** P03 needs every available Pro feature during access, including SQL gates that read
  `profiles.is_pro` directly and the edge `requireProUser` gate, without a fake store trial (brief §7).
- **Evidence.** Production (read-only, 23 Oct 00:55 BST) has five server grant windows on `profiles`
  (`referral_pro_until`, `points_pro_until`, `family_pro_until`, `retention_pro_until`, `creator_pro_until`),
  each with a `protect_*_pro_window` BEFORE trigger that re-asserts `is_pro`, `subscription_tier='pro'` and
  `subscription_current_period_end = greatest(existing, window_end)` on every write inside the window, and a guard
  trigger that freezes the column for `anon`/`authenticated`. Client `lib/serverGrant.ts` and edge
  `profileEntitlementActive` already honour any such window through the period end.
- **Chosen.** A dedicated grant ledger (`access_grants`) is the source of truth for the access period; a mirrored,
  server-only `profiles.access_pro_until` column with the same guard/protect pattern makes every existing gate see it.
  A store webhook write inside the window cannot erase it (the trigger re-asserts it); the grant ending never writes
  `is_pro=false`, so it cannot cancel a paid period (a paid period end is later and wins `greatest`).
- **Rejected.** (a) Composing the grant only at read time — would need edits to ~every SQL gate and edge gate.
  (b) A RevenueCat promotional entitlement — that is a store-side grant, pollutes RC revenue/trial reporting and is
  not server-owned by Stash.
- **Known cost.** Like the five existing windows, the trigger sets `subscription_status='active'` when it was
  `inactive`/null-adjacent. DB entitlement columns are therefore not a payer count (already true; memory: payers =
  RevenueCat only). Reporting uses `access_grants` + `revenuecat_webhook_events`, never `profiles`.
- **Verification.** Isolated Postgres suite: webhook-style write during window keeps access; expiry with/without a
  paid period; lifetime untouched.

## D2 — Who is in the cohort, and when enforcement applies

- **Question.** "At expiry, continued core use requires subscribing" for new users only; legacy users keep their
  terms (P04/P05). An eligible user who never taps Start must not keep the legacy free tier forever, and setup that
  precedes Start must not be blocked.
- **Chosen.** Membership is created server-side at the first access-offer view (`prepare_access_offer`) by an eligible
  account — this is also the declared experiment-assignment point. Server enforcement of core *creation* applies only
  to members who hold no valid entitlement, and only while `enforcement_enabled`. Plan/setup saved during onboarding
  happens before membership exists, so it is never blocked. A member who has not started is asked to start (free,
  explicit) rather than to pay.
- **Rejected.** Enforcing on every new account by app version or signup date — would lock accounts that were never
  shown the promise (A08) and old clients (A22).
- **Verification.** DB suite: legacy account writes after the switch; member pre-start blocked; member active allowed;
  member expired blocked; enforcement off restores writes.

## D3 — What "core creation" means after expiry

- **Chosen.** INSERTs of new financial records (transactions, goals, pots, obligations, runways, weekly plans and the
  other tables listed in ACCESS-MATRIX) by `authenticated` callers are refused with `PT402 access_required` for
  enforced members. UPDATE/DELETE of the member's own existing rows stay allowed (correcting, marking an existing bill
  paid, deleting). Reading, basic CSV export, billing, restore, support, sign-out and deletion never consult access.
- **Rejected.** Blocking updates — would trap corrections and "mark paid" behind a paywall and make expired records
  inaccurate; residual risk (re-using an old row as a scratchpad) is low and documented.

## D4 — Offline work and scans that straddle expiry

- **Chosen.** Server-issued *admissions* (`access_admissions`): an `offline_lease` (issued only while entitled,
  bounded by `offline_admission_limit` uses, completable until `entitled_until + admission_completion_hours`) and a
  `scan_review` admission (issued only while entitled at scan start, capped at the scan's row count, completable for 24
  h). A queued transaction's existing idempotency key (`external_id`, `lib/txnIdempotency.ts`) is registered against
  the admission (`register_admitted_writes`, idempotent per key) and only then inserted. Device time never mints or
  extends anything; replays hit the existing unique index and cannot consume a second use.
- **Rejected.** Trusting a client "created before expiry" timestamp (brief §7 forbids it); signed client tokens
  (needs a key-management path for no extra guarantee).
- **Residual risk.** A user can hoard a lease and log up to `offline_admission_limit` entries in the completion window
  after expiry. Bounded and documented.

## D5 — Repeat sign-up after deletion

- **Chosen.** The grant row keeps a SHA-256 of the canonical email (existing `canonical_email`, same Gmail-only alias
  rule as creator promos) and `user_id` is set null on account deletion; a later account with the same canonical email
  is "already used". The hash is cleared after 400 days by `prune_access_pilot_evidence()`. No device fingerprinting.
- **Residual risk.** A new mailbox gets a new week. Documented in ACCESS-MATRIX; acceptable for a no-card free week.

## D6 — Kill switches and legal combinations

- **Chosen.** One config row `access_pilot_config` with separately controllable `enrollment_enabled` (new members),
  `starts_enabled` (grant starts), `enforcement_enabled` (server write refusal for expired/pre-start members) and
  `experiment_enabled` (arm assignment). Check constraints refuse enrollment without a policy start instant and an
  experiment without both arm products. Turning `starts_enabled` off also stops enforcement for members who have not
  started (they cannot start, so they must not be locked). Defaults: everything off.
- **Verification.** DB suite covers each switch; RELEASE-HANDOFF lists the operator statements in prose.
