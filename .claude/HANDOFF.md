# HANDOFF — Summer Challenge build (updated 2026-08-15, session: M1–M5)

## Task state
- **DONE — Design v1.1, user-approved** ("no complaints"): 9 phone screens in STASH tokens.
  Artifact: https://claude.ai/code/artifact/10bc1360-580a-4b97-901b-d7191ce7221a
  Source HTML lives in that session's scratchpad only — recover via the artifact URL (WebFetch) if edits are ever needed; republish with `url` param to keep the link.
- **DONE — Tech spec committed** on main @2606bcab: `docs/SUMMER_CHALLENGE_SPEC.md`. This is the build contract — read it FIRST, it answers most questions (data model, edge fns, verification pipeline, client plan, anti-abuse, 7 phases).
- **DONE — cashflow-summary UNGATED + DEPLOYED (v28 live, 2026-08-15)**: user decision "safe to spend is not meant to be gated" → `requireProUser` → `requireAuthenticatedUser`. Kills the M2 STS-port plan: `summer-day` calls `cashflow-summary` with the caller's JWT and reads `safeToSpendPerDayMinor`. The client cashflow SCREEN keeps its own paywall (Cashflow forecast is still a listed Pro feature in lib/proFeatures.ts) — only the fn gate changed.
- **DONE — M1 APPLIED TO LIVE (user authorized 2026-08-15)**: migration `20260815120000_summer_challenge_m1.sql` — 9 tables + RLS + triggers + `summer-proofs` bucket + 19 `summer_config` seeds, `active=false` kill switch, placeholder season Mon 2026-09-07 → Sun 2026-10-11. All 5 `summer-*` fns declared in config.toml.
- **DONE — M2 BUILT + DEPLOYED + LIVE-VERIFIED (@ latest commit)**:
  - `_shared/summerLogic.ts` — pure logic (config parse, London day/week keys, deterministic budget spin, haversine, scoring with hard gates, Gemini task validation/rescale, static fallback). Jest: `__tests__/summerLogic.test.ts`, 29 tests.
  - `summer-day` (deployed): lazy day+task generation; STS via cashflow-summary with caller JWT; Gemini task-gen (model `gemini-flash-latest`) with static fallback; action-task claim (`{action:'claim', task_id}`) verified against caller's transactions count.
  - `summer-submit` (deployed): full anti-abuse chain, Gemini vision verdict (API safety blocks fail CLOSED as recapture-level flags; infra failure = 502, nothing recorded), scoring via summerLogic.
  - Migration `20260815143000_summer_m2_meta_award_rpc.sql` APPLIED: `summer_tasks.meta` jsonb (action rules + optional GPS target) + `summer_submit_award` RPC (service-role ONLY, verified via has_function_privilege) — one transaction for attempt insert, redo pool, best-of-attempts delta, daily cap, serialized on the day-row lock.
  - **Live integration test** (throwaway auth user via signup, pg_net calls, deleted after; config flipped and RESTORED): day gen → 5 Gemini tasks summing 200 on a correct free-day (new user, no STS); claim gated 0/3 → +50 award via RPC; duplicate claim 409; missing photo 404. Cascade cleanup verified (0 rows left everywhere).
- **DONE — M3 client core loop (committed)**: `summerChallenge` flag (app.config.js + lib/featureFlags.ts, `|| __DEV__`), `lib/summerChallenge.ts` data layer, screens `app/summer/{index,join,camera,result}.tsx` (registered in app/_layout.tsx), expo-camera ~17.0.10 + NSCameraUsageDescription + plugin in app.json (location string extended for capture-time checks). Sim-verified LIVE end-to-end with the demo account (config flipped + restored, all test rows deleted): landing honours server kill switch; join writes participant row; Today shows 5 real Gemini tasks summing 200 + free-day chip; action claim gates 0/3; camera fallback card renders on the stale dev client. Typed routes were regenerated (.expo/types) — if tsc complains about '/summer/*' routes in a fresh checkout, run `npx expo start` once.
- **DONE — Dev client REBUILT with expo-camera (2026-08-15)**: local prebuild + xcodebuild (expo run:ios kept grabbing a physical device → signing error; use `xcodebuild -workspace ios/StashAI.xcworkspace -scheme StashAI -destination "id=<sim udid>"`; CocoaPods needs `LANG=en_US.UTF-8`). Installed on the iPhone 17 Pro sim. **Full capture loop verified against prod from the app**: shutter gated on GPS lock, upload to summer-proofs, real Gemini verdict (25% on a black sim frame), forced-redo reveal. ios/ stays gitignored; EAS will rebuild from app.json.
- **DONE — M4 squads end-to-end (deployed + committed)**: `summer-squad` fn (create/invite/accept/decline/leave/state; friendship + capacity dual-enforced fn+trigger; mode locks once season points exist; empty squad self-deletes), squad task engine in summer-day (shared budget-FREE coordination set via Gemini `group` prompt + weekly 120-pt static-rotation squad_special, `summer_squad_days` generation lock — migration APPLIED), summer-submit squad_special (all-members-in-frame via people_count ≥ head-count, outside the 100/day member cap, best-of-SQUAD delta via award RPC v2 p_squad_best), `app/summer/squad.tsx` client. Live-verified with two throwaway users (created→friended→squad→invite 403 for stranger→accept→identical shared set both sides→cleaned up).
- **DONE — M5 leaderboards + weekly close (deployed + committed)**: `summer-leaderboard` (service-role ledger aggregate, week/season + solo/squads, caller rank pinned, ~60s in-fn user-agnostic cache) + `summer-week-close` (idempotent snapshot into summer_weeks via PK guard, participant push fan-out, `assertCronAuth` w/ LIFECYCLE_CRON_SECRET) + `app/summer/leaderboard.tsx` + hub chips. **pg_cron job `summer-week-close` SCHEDULED + ACTIVE** ('5 23 * * 0' = Mon 00:05 London during BST; season ends before the Oct 25 DST flip; inert while `active=false` — the fn exits `skipped:inactive`). The cron bearer was cloned in-SQL from the lifecycle-push job (secret never left the DB). All five config.toml entries now uncommented — deploy-all works. Live-verified: seeded users ranked correctly w/ pinned caller; wrong bearer 401; close → right winner → rerun `already_closed`; sim screenshot of the screen on live data. Cleaned + kill switch OFF.
- **NEXT STEP → M6** (photocards/share via react-native-view-shot + expo-sharing, referral trigger beside trg_notify_referral_reward on profiles.referral_reward_granted_at, under-budget bonus) then M7 (audit tooling for the flag queue, i18n sweep, /preflight, polish).
- GOTCHA: GPS-pinned tasks are wired end-to-end (meta.target {lat,lng,radius_m}) but generation never pins one yet.
- Housekeeping: one orphaned test proof object sits in `summer-proofs` (`73d332d3-…/1-ila6tl.jpg`, black sim jpeg) — the bucket deliberately has no DELETE policy, so remove it via the dashboard if it bothers you. Camera usage string is now unified across image-picker/camera plugins + infoPlist (the picker's old text was winning at prebuild).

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
- M1+M2 migrations: applied to live (dry-run in rolled-back txns first). RPC privileges verified: anon/authenticated cannot execute, service_role can.
- M2 gate: tsc clean, eslint 0 errors, jest **191 suites / 2930 tests green** (29 new). Live end-to-end verified via pg_net + throwaway user (see Task state). summer-submit's Gemini-vision leg is exercised to the storage-download step live; the verdict-call shape mirrors validate-avatar and scoring is jest-covered.
- cashflow-summary v28: deployed, ACTIVE. Two-line auth-helper swap.
- Done bar for M3+: tsc + lint + jest green, sim verify, /preflight before ship. Jest-in-worktree and Metro-worktree gotchas apply if building in a worktree.

## Open items (user-owned, not blockers)
- Season start date (needs a store build live first; late-Aug sprint → week 1 early Sept).
- T&Cs + 18+ copy; payout wording.
- Push of main (email batch dependency above).
