# Baseline (W0) — 23 October 2026

Observations are dated. "Production" facts come from read-only SQL through the authorised Supabase connection
(project `inilmwnucqhxdnznlidt`, 23 Oct ~00:55–01:20 BST); no data was changed and no customer rows were read.

## Base and ownership

| Item | Value |
|---|---|
| Base | `origin/main` = `3edfb2c4` (merge of PR #161 release/2.3.5-widget), unchanged by `git fetch` at 00:46 BST |
| Shared checkout | `STASH_AI-main` on `feat/monthly-paid-intro-399`, 8 ahead / 659 behind cached main, dirty. Untouched. |
| This worktree | `stash-wt-experience`, branch `feat/stash-experience-7day`, own `npm ci` (exit 0) |
| Parallel onboarding work | `stash-wt-onboarding-vnext` (`feat/onboarding-vnext`, base `3edfb2c4`), an active Claude session started 00:34 implementing `docs/design/onboarding-opus-5-5-build-brief-2026-10-23.md`; Phase A only at 00:42, no source changes yet. Not reused, not edited. |
| Research | Untracked in the shared checkout; copied with hashes (`PROVENANCE.txt`), not committed |

## Tests on the untouched base

- Targeted entitlement/money/recap suites (18): 480/480 pass.
- Full jest: 1035 suites pass, 1 skipped, **1 pre-existing failure** `__tests__/storeBilledI18n.test.ts` (same as onboarding-vnext's baseline). Not caused by this work.

## Entitlement as it exists (source + production)

- **Writers of Pro.** RevenueCat webhook + `sync-entitlement` (store), and five server grant windows on `profiles`
  (`referral_pro_until`, `points_pro_until`, `family_pro_until`, `retention_pro_until`, `creator_pro_until`), each
  re-asserted by a `protect_*_pro_window` trigger and frozen for clients by `guard_profile_entitlement_columns` /
  `guard_profile_insert_columns` / `guard_creator_pro_window` (live bodies pulled and mirrored in the test harness).
- **Readers.** Client: `lib/subscription.ts` (RevenueCat → `lib/serverGrant.ts` profile window → cached last-known),
  `hooks/useSubscription.ts`, `context/ProStatusContext.tsx` (`viewerIsPro`, `proStatusLoading`, one root
  `ProPaywallModal`). Edge: `_shared/auth.ts` `profileEntitlementActive` / `reconcileProEntitlement` with RevenueCat
  REST fallback. SQL gates reading `is_pro` (several "bare"): `consume_atlas_message`, `consume_free_action`,
  `create_sub_goal`, `goal_chat_fetch`, `enforce_pro_for_shared_goal`, `_family_parent_is_pro`, `stash_pet_is_pro`, …
- **Free tier today.** Atlas 5/day, 1 Solon call, 1 statement scan (+ anonymous), 1 screenshot scan live (3 staged,
  migration `20261014160000` marked not applied), nearby/audit 1 try, metered actions (`chat` 15, `categorize` 100, …);
  3 pots / 3 goals enforced only in the client; manual expenses, plans, bills, runways, budgets, split bills ungated.
- **No seven-day grant existed** under any searched name (reverse trial, access grant, …) in source or production.

## Product facts relevant to the brief

- Monthly paid intro £3.99 on `stash_ai_pro_monthly` (memory 4 Oct; store-side, not re-verified here — no store
  read access in this session). No monthly product without an intro offer was found in source. Arm B therefore has
  no product yet (EXPERIMENT.md).
- `revenuecat_webhook_events` (event-id dedupe ledger) and `store_subscription_evidence` exist in production.
- Transactions are inserted directly by the client with an idempotency key (`external_id`, unique per user;
  `lib/txnIdempotency.ts`); the offline queue reuses the key.
- Split-bill settlement runs as service role (`splitbill-mark-paid` → `apply_split_payment`), so it is not blocked
  by write enforcement; new bills go through `splitbill-create`.
- No CSV export exists; PDF export is client-only and Pro-gated in the client.
- Weekly recap is a local notification + `WeeklyRecapModal`; nothing server-side sends it.
- Feature flags: client flags baked at bundle time (`lib/featureFlags.ts`); server kill switches are config rows
  (`free_access_policy`, `summer_config`, `giveaway_config`).
- Attribution: `lib/installAttribution*.ts`, `lib/deepLinkAttribution.ts` (AppsFlyer removed on main).

## Deployment facts NOT verified here (unknowns)

- Served OTA bundle / runtime per platform (the release handoff must re-check `ota-safety.md` gates).
- Deployed edge function source vs repo (memory: `gemini-proxy` live v196 was deployed from a separate folder;
  the repo copy may differ — the pilot hook must be ported onto the live source, not deployed from main blindly).
- App Store / Play products, intro eligibility, RevenueCat offerings and running experiments (no read access).
- Current baseline funnel, traffic and costs (PostHog/RevenueCat not queried for this build).

## Capability inventory

The full table (routes, server paths, current gates) is in ACCESS-MATRIX.md §Capabilities; the source sweep was
done read-only on this worktree.
