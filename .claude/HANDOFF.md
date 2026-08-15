# HANDOFF — Summer Challenge build (updated 2026-08-15, session: M1)

## Task state
- **DONE — Design v1.1, user-approved** ("no complaints"): 9 phone screens in STASH tokens.
  Artifact: https://claude.ai/code/artifact/10bc1360-580a-4b97-901b-d7191ce7221a
  Source HTML lives in that session's scratchpad only — recover via the artifact URL (WebFetch) if edits are ever needed; republish with `url` param to keep the link.
- **DONE — Tech spec committed** on main @2606bcab: `docs/SUMMER_CHALLENGE_SPEC.md`. This is the build contract — read it FIRST, it answers most questions (data model, edge fns, verification pipeline, client plan, anti-abuse, 7 phases).
- **DONE — cashflow-summary UNGATED + DEPLOYED (v28 live, 2026-08-15)**: user decision "safe to spend is not meant to be gated" → `requireProUser` → `requireAuthenticatedUser`. Kills the M2 STS-port plan: `summer-day` calls `cashflow-summary` with the caller's JWT and reads `safeToSpendPerDayMinor`. The client cashflow SCREEN keeps its own paywall (Cashflow forecast is still a listed Pro feature in lib/proFeatures.ts) — only the fn gate changed.
- **DONE — M1 written locally**: migration `supabase/migrations/20260815120000_summer_challenge_m1.sql` (9 tables + RLS + squad cap/friendship trigger + append-only ledger trigger + `summer-proofs` bucket + 19 `summer_config` seeds, `active=false`) + all 5 `summer-*` config.toml entries. Migration DRY-RUN VALIDATED against live inside BEGIN…ROLLBACK (lock_timeout 2s): all statements clean, rollback verified (0 tables/bucket left). **NOT applied — user fires prod migrations.** Season dates seeded as placeholders (Mon 2026-09-07 → Sun 2026-10-11).
- **NEXT STEP → M2**: `summer-day` + `summer-submit` edge fns with tests. STS via cashflow-summary (above), Gemini task-gen with static fallback, verification prompt per spec. config.toml entries already exist — note the 5 summer-* fn dirs don't exist yet, so a bare `supabase functions deploy` (all fns) would fail until M2 creates them; deploy individually by name as usual.

## Decisions locked (do not re-ask)
- Feature builds ON main behind `summerChallenge` flag (lib/featureFlags.ts + app.config.js, false in prod, `|| __DEV__`). Flag not yet added — add it when M3 (client) starts.
- Naming is `summer_*` everywhere — repo already HAS an unrelated `challenges` system (social challenges). Never touch/share it.
- Points: 200/day solo; squad member 100 → squad 400; referrals +8 capped 40/wk; redo pool 3/day; confidence floor 50%; squads 2–4 (short squads deliberately disadvantaged); squads get a DISTINCT challenge set (same engine, `group` mode) + weekly 120-pt squad special.
- Budget: 30–80% of daily STS, £3 floor, deterministic seed hash(user_id+day_key), private even in squads, shapes generation + bonus, never hard-fails, transport excluded.
- No stored face biometrics; selfie-in-shot checks only. In-app camera only; GPS at shutter only.
- All tunables in `summer_config` (OTA not wired — mid-season changes = SQL, never a build).
- Prizes £25/£50 weekly, £100+£100 grand; manual bank transfer after winner audit.

## Live gotchas discovered (beyond CLAUDE.md/memory)
- ~~`cashflow-summary` is Pro-gated (402)~~ RESOLVED 2026-08-15: ungated + deployed (see Task state). Free users get budgets via the fn itself.
- `expo-camera` NOT installed (only expo-image-picker). M3 needs it added + NSCameraUsageDescription (app.json + plist).
- Storage policy template = family-chore-proofs in migration 20260806150000 (needs INSERT **and** SELECT policies for owner).
- Edge fn templates: `notify-friend-request` (authed), `challenge-daily-eval` (cron). Gemini image pattern: `validate-avatar` / `splitbill-submit-proof` (inline fetch, GEMINI_API_KEY, thinkingBudget:0).
- Referral hook point: `profiles.referral_reward_granted_at` NULL→set; add a NEW trigger beside `trg_notify_referral_reward`, don't modify it.
- Friends = `friend_requests` table only (accepted rows are the friendship); squad invites must require an accepted row.
- **main is 16 commits AHEAD of origin** — the email-system batch another session left deliberately unpushed. Do NOT push main until the user clears the email batch (2606bcab rides along whenever that happens).

## Verification status
- M1 migration: dry-run on live in a rolled-back transaction — every statement executed, seeds inserted (19), jsonb→int cast in the cap trigger confirmed, rollback left zero residue. No client/TS code yet, so no tsc/jest surface this phase.
- cashflow-summary v28: deployed via CLI, ACTIVE in list_edge_functions, verify_jwt unchanged (true). Change is a two-line auth-helper swap; requireAuthenticatedUser is the same helper every other authed fn uses.
- Done bar for M2+: tsc + lint + jest green, sim verify, /preflight before ship. Jest-in-worktree and Metro-worktree gotchas apply if building in a worktree.

## Open items (user-owned, not blockers)
- Season start date (needs a store build live first; late-Aug sprint → week 1 early Sept).
- T&Cs + 18+ copy; payout wording.
- Push of main (email batch dependency above).
