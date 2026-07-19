# Staged server/DB security fixes — 2026-07-19

Written but **NOT applied**. Supabase is live prod, and other sessions are
actively deploying to this repo, so these live OUTSIDE `supabase/migrations/`
on purpose — a stray `supabase db push` won't pick them up. Review, then apply
deliberately (via `deploy.sh`, the SQL editor, or by moving the `.sql` files into
`supabase/migrations/` with timestamps and `supabase db push`).

Live definitions were pulled with `pg_get_functiondef` before writing anything
(local migrations have drifted from prod).

## What's here

| # | Fix | Severity | Type | Coordinated? |
|---|-----|----------|------|--------------|
| 01 | RevenueCat webhook fail-open → anyone forges/revokes Pro | **CRITICAL** | edge fn + secret | secret + RC dashboard |
| 02 | Drop orphaned `increment_atlas_count` (no ownership check, PUBLIC execute) | MEDIUM | migration | no |
| 03 | Re-pin entitlement-guard `search_path` (clean-reset regression) | MEDIUM | migration | no |
| 04 | Enforce free pot/goal caps server-side (was client-only → revenue leak) | HIGH | migration | no |
| 05 | Voice STT quota: server-measured bytes + atomic counter (`duration_ms:0` bypass + race) | HIGH | migration + 2 edge fns | deploy together |
| 06 | Shared-goal contribution: server-side wallet debit + amount binding | HIGH | migration + client | **client build** |
| 07 | Close free voice dictation/read-aloud gap | MEDIUM | client + edge fns | **client build** |

## Recommended apply order

1. **01 first, and mostly outside code:** set `REVENUECAT_WEBHOOK_SECRET` +
   configure the RevenueCat dashboard header (that closes the hole), then deploy
   the guarded function. Follow `01_revenuecat_webhook_guard.md` exactly — order
   matters or live webhooks 401.
2. **02, 03, 04** — standalone migrations, safe to apply anytime. Low blast radius.
3. **05** — apply `05_voice_quota_atomic.sql`, then deploy `whisper-stt` +
   `tts-stream` with the changes in `05_voice_quota_edge_changes.md`. SQL first.
4. **06** — apply `06_shared_goal_contribution_wallet_debit.sql` **in the same
   release** as the client change in `06_shared_goal_client_coordination.md`, or
   contributions double-debit / stop debiting.
5. **07** — client + edge together; verify call sites first (it's the least-
   verified item).

## Client-side fixes already committed (this branch)

The client TS half of the audit is already committed on
`security-audit-fixes-2026-07-19` (tsc + lint + jest green): wallet-race atomic
RPC cluster, Sentry scrubbing, currency partial-conversion surfacing, tx-type
sign realign, and the client Gemini-key footgun removal. See the branch log.

## Not yet done (deliberately deferred)

- Code-quality batch (a11y labels, nested-scroll `directionalLockEnabled`, i18n
  coverage, async `onPress` try/catch). Deferred because another session has
  uncommitted WIP in `app/(tabs)/index.tsx` + `components/BalanceHeader.tsx` and
  editing those files now would clobber it. Pick this up once that WIP lands.
