# HANDOFF — Summer Challenge build (updated 2026-08-15, session: M1+M2+M3)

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
- **NEXT STEP → new dev/EAS build** (expo-camera is a native module — camera flow is dead until a rebuild; sim has no camera anyway, so REAL capture verify needs a device build), then **M4 squads** (summer-squad fn + client; squad members currently run the SOLO task engine at the 100-pt member cap — summer-day comment marks the spot; squad coordination sets + weekly special are M4) or **M5 leaderboards/cron**. `summer-squad`/`summer-leaderboard`/`summer-week-close` dirs still don't exist — deploy fns BY NAME only.
- GOTCHA: GPS-pinned tasks are wired end-to-end (meta.target {lat,lng,radius_m}) but generation never pins one yet.
- Dev-only cosmetic: opening the camera screen on a dev client WITHOUT the expo-camera native module shows a LogBox "Cannot find native module ExpoCamera" overlay on top of the (correctly rendered) fallback card — expo-modules-core reports the error even though the lazy-require catch handles it. Gone in release builds and gone once the client is rebuilt.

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
