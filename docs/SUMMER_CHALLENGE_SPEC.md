# Summer Challenge — technical spec (v1, 2026-08-14)

5-week prize competition. Marketing feature for acquisition + activation. Design approved
(v1.1): https://claude.ai/code/artifact/10bc1360-580a-4b97-901b-d7191ce7221a

**Naming: everything is `summer_*` / `summer-*` / `summerChallenge`.** The repo already
has a `challenges` system (tables `challenges`, `challenge_members`, `challenge_days`,
fn `challenge-daily-eval`, `lib/challenges.ts`) — the social-challenges feature. Do not
touch it, do not share its tables, do not reuse its names.

## Locked mechanics (from design phase)

| Mechanic | Value |
|---|---|
| Season | 5 weeks. Weekly prizes £25 solo / £50 squad; grand £100 solo + £100 squad |
| Modes | Enter season as **solo** or **squad** (2–4 members, invites require accepted friendship) |
| Points | Solo 200/day max. Squad members 100/day each toward squad 400/day |
| Scoring | `round(confidence% × task max)`; confidence < 50% forces redo; hard-fail checks give 0 |
| Redos | Shared pool of **3/day**, any task, best submission per task counts |
| Budget | Spun daily server-side: 30–80% of daily safe-to-spend, £3 floor; STS missing/≤0 → free-day (£0, free tasks only). **Private always** — squadmates see points only |
| Budget role | Shapes task generation + under-budget bonus. Never hard-fails. Transport excluded |
| Referrals | +8 pts per verified referral, cap 40 pts/week toward the board |
| Verification | In-app camera only, GPS at shutter only, Gemini confidence (scene, live-selfie, screen-recapture, AI-image). No stored biometrics |
| Review | Flags queue to founder; points awarded provisionally; winners audited before payout; guilty → points revoked + 1-day ban |
| Resets | Daily 00:00, weekly Mon 00:00, **Europe/London**, date keys as `YYYY-MM-DD` text (never timestamptz — see goals target_date gotcha) |
| Sharing | Photocard after every approved task (view-shot), gold edition for winners; leaderboard share |
| Tuning | **Every number above lives in `summer_config`** — OTA is not wired; mid-season changes must be SQL, never a build |

## Data model (one migration, additive only, RLS on day one)

All tables in `public`, prefixed `summer_`. Amounts in minor units. Date keys `text 'YYYY-MM-DD'`
computed in Europe/London.

- **`summer_config`** — key/value jsonb (`season_start`, `season_end`, `active` kill switch,
  `daily_max_solo` 200, `daily_max_squad_member` 100, `redo_pool` 3, `referral_points` 8,
  `referral_week_cap` 40, `budget_band` {min_pct:30, max_pct:80, floor_minor:300},
  `confidence_floor` 50). SELECT: authenticated. Write: service role only.
- **`summer_participants`** — `user_id PK`, `mode ('solo'|'squad')`, `squad_id nullable`,
  `tos_accepted_at`, `banned_until nullable`, `joined_at`. Own row: SELECT/INSERT. Mode is
  season-long; switching = delete+rejoin before scoring starts, locked after.
- **`summer_squads`** — `id`, `name`, `created_by`, `created_at`. Member SELECT.
- **`summer_squad_members`** — `squad_id`, `user_id`, `status ('invited'|'accepted')`,
  `invited_by`, `responded_at`. Cap 4 accepted enforced by trigger. Invitee must have an
  accepted `friend_requests` row with inviter. Members + invitee SELECT.
- **`summer_days`** — `user_id`, `day_key`, `budget_minor`, `spent_logged_minor`,
  `redos_used`, `generated_at`. **Owner-only SELECT** (budget is financial data). Budget spun
  with a deterministic seed `hash(user_id || day_key)` so regeneration is idempotent — no
  re-spin exploit, no cron fan-out needed.
- **`summer_tasks`** — `id`, `day_key`, `owner_user_id nullable`, `squad_id nullable`,
  `title`, `emoji`, `kind ('photo'|'selfie'|'action'|'squad_special')`, `difficulty`,
  `max_points`, `area_hint`, `budget_band_minor int4range nullable`, `generated_by` (model).
  Solo: owner SELECT. Squad: squad-member SELECT. 5 tasks/day solo; squad = coordination set
  + one `squad_special`/week (120 pts, all members in frame).
- **`summer_submissions`** — `id`, `task_id`, `user_id`, `attempt_no`, `photo_path`,
  `lat/lng numeric nullable`, `captured_at`, `confidence int`, `checks jsonb`
  (scene/selfie/gps/recapture/ai verdicts), `points int`, `status
  ('approved'|'rejected'|'flagged'|'revoked')`, `created_at`. Owner SELECT. INSERT only via
  edge fn (service role) — clients never write scores.
- **`summer_points_ledger`** — `id`, `user_id`, `squad_id nullable`, `day_key`, `week_key`,
  `source ('task'|'referral'|'budget_bonus'|'squad_special'|'adjustment')`, `ref_id nullable`,
  `points int` (negative allowed for revocations). **Append-only; leaderboards are SUMs over
  windows; "resets" are just window boundaries — nothing is ever deleted.** Daily/weekly caps
  + referral cap enforced in the awarding fn inside one transaction. Owner + squad-member SELECT;
  global reads go through the leaderboard fn (service role) so RLS stays tight.
- **`summer_weeks`** — `week_key`, `winner_user_id`, `winner_squad_id`, `points snapshot`,
  `audit_status ('pending'|'cleared'|'overturned')`, `paid_at nullable`. Written by cron.

**Storage**: private bucket `summer-proofs`, path `<user_id>/<task_id>/<attempt>.jpg`.
Copy the `family-chore-proofs` policy template (migration `20260806150000` §storage):
per-verb policies matching `(storage.foldername(name))[1]::uuid = auth.uid()` — INSERT **and
SELECT** for owner (uploads are `INSERT..RETURNING`; INSERT-only buckets violate RLS).
Reads via `createSignedUrl`.

**Referral hook**: new trigger on `profiles.referral_reward_granted_at` NULL→set (alongside
`trg_notify_referral_reward`, not modifying it): if referrer is an active participant and
in-season, insert ledger row `source='referral'` +8, respecting the 40/week cap. Additive.

## Edge functions (all NEW names; every one declared in config.toml — undeclared = verify_jwt=true = silent breakage)

| Fn | Auth | Job |
|---|---|---|
| `summer-day` | user JWT (`requireAuthenticatedUser`) | GET today: lazily generates `summer_days` + `summer_tasks` on first call after London midnight. Gets daily STS by calling `cashflow-summary` with the caller's JWT (`safeToSpendPerDayMinor` in its response) — that fn was UNGATED 2026-08-15 (user decision: safe-to-spend is not a Pro feature), so free users get budgets and no `lib/safeToSpend.ts` port is needed (a third copy of the math was the drift hazard its header warns about). Gemini generates tasks fitted to budget band + area + season week; static fallback list if Gemini fails. Returns day state: tasks, budget, points, redos left |
| `summer-submit` | user JWT | Body: `{task_id, photo_path, lat, lng}`. Validates participant/ban/redo-pool/attempt caps, downloads photo from bucket, calls Gemini vision (base64 `inlineData`, `thinkingBudget:0`, generous `maxOutputTokens` — flash JSON gotcha), computes GPS radius **in code** (never by the model), awards points transactionally to ledger, returns `{confidence, checks, points, status}` |
| `summer-squad` | user JWT | create / invite (friends only) / accept / decline / leave. Capacity + friendship checks server-side |
| `summer-leaderboard` | user JWT | service-role aggregate over ledger: weekly + season, solo + squads, caller's rank pinned. Cache ~60s in-fn |
| `summer-week-close` | cron secret (`assertCronAuth`, `verify_jwt=false` in config.toml) | Mon 00:05 London: snapshot winners into `summer_weeks`, push via `_shared/expoPush.ts` ("Week 2 results are in"). Payout stays manual after audit |

Templates: `notify-friend-request` (authed fn shape), `challenge-daily-eval` (cron shape).
Gemini: inline fetch, `GEMINI_API_KEY`, image pattern per `validate-avatar` /
`splitbill-submit-proof`.

**Verification prompt returns strict JSON**: `{scene_match: 0-100, selfie_present: bool,
screen_recapture: bool, ai_generated_suspicion: 0-100, people_count: int, notes}`.
Hard gates (0 pts, flagged): recapture, ai_suspicion > threshold, GPS outside radius,
selfie task without person. Otherwise `points = round(scene_match/100 × max_points)`,
`scene_match < confidence_floor` → forced redo. `action` tasks skip photos entirely —
verified against app data (e.g. transactions logged today ≥ N) in `summer-day` at claim.

## Client (all behind the flag)

- Flag: `summerChallenge: false` in `app.config.js` extra.featureFlags + `lib/featureFlags.ts`
  (`isSummerChallengeEnabled() → FLAGS.summerChallenge || __DEV__`).
- Routes `app/summer/*` (index=hub, join, camera, result, squad, leaderboard) — each guarded
  render-time like `app/complaints/new.tsx:249` (flag off → "Coming soon" shell), because
  anything under `app/` is deep-linkable regardless of entry points. Every screen gets its
  own back button (recurring regression).
- **New dep: `expo-camera`** (custom viewfinder: pinned task chip, GPS-lock chip, front-camera
  enforcement for selfie tasks, no gallery affordance anywhere). `expo-image-picker`'s system
  camera can't do the overlay. Native module → needs the release build anyway; add
  NSCameraUsageDescription to app.json + plist (Info.plist privacy-keys gotcha).
- GPS: `expo-location` (installed) — single `getCurrentPositionAsync` at shutter; no
  background tracking, no `Always` permission.
- Data layer: `lib/summerChallenge.ts` (fn calls + types); no direct table writes for scoring.
- Photocards: `react-native-view-shot` + `expo-sharing` (both installed) — card component
  rendered offscreen, captured, shared. Generated after every approval; gold variant for wins.
- Money/i18n: budget display via existing currency formatting; all strings through
  `translateUiString`; run /i18n-sweep before ship.

## Anti-abuse (server-enforced, none of it client-trusted)

1 submission/task + redo pool from `summer_days.redos_used`; daily point caps re-checked at
award time; photo must exist in caller's own folder; `captured_at` sanity window (±10 min of
server time); ban check on every fn; deterministic budget seed kills re-spins; referral cap
in trigger; ledger append-only so every adjustment is auditable.

## Build phases (each lands green: tsc + lint + jest, sim-verified; feature invisible throughout)

1. **M1** — migration (tables, RLS, bucket, seeds in `summer_config`) + config.toml entries.
2. **M2** — `summer-day` + `summer-submit` (STS via `cashflow-summary`, now ungated) with tests.
3. **M3** — client core loop: join → spin → task list → camera → verify → claim.
4. **M4** — squads end-to-end (create/invite/accept, squad tasks, squad special).
5. **M5** — leaderboards + `summer-week-close` cron + pushes.
6. **M6** — photocards/share + referral trigger + under-budget bonus.
7. **M7** — audit tooling (flag queue review), i18n sweep, /preflight, polish pass.

## Still open (user decisions, not blockers to M1–M2)

- Season start date (needs a store build live first; late-Aug sprint → week 1 early Sept).
- T&Cs copy + 18+ line (skill-based UK competition; payout by bank transfer after audit).
- Short squads (2–3 members) stay at deliberate disadvantage — confirmed default unless changed.
