# HANDOFF — Summer Challenge (written 2026-08-15, session: M6 shipped)

Build contract: `docs/SUMMER_CHALLENGE_SPEC.md` (read FIRST — data model, fns, anti-abuse, 7 phases).
Design v1.1 (approved): https://claude.ai/code/artifact/10bc1360-580a-4b97-901b-d7191ce7221a

## Task state

**M1–M6 DONE, deployed, live-verified, committed** (main is 28+ ahead, UNPUSHED — email batch hold):
- Schema live: 10 `summer_*` tables + RLS + triggers + `summer-proofs` bucket + `summer_config`
  (kill switch `active=false`, placeholder season 2026-09-07→10-11).
- All 5 fns deployed + declared in config.toml. `summer_submit_award` RPC v2 unchanged.
- pg_cron `summer-week-close` ACTIVE (`5 23 * * 0`), inert while `active=false`.
- Client complete: `app/summer/{index,join,camera,result,squad,leaderboard}.tsx`, `lib/summerChallenge.ts`,
  `summerChallenge` flag. `cashflow-summary` UNGATED (v28).

**M6 (this session) — all shipped:**
- Migration `20260815230000_summer_m6_referral_bonus.sql` APPLIED to live:
  `budget_bonus_points: 20` seed + `trg_summer_referral_award` on profiles (BESIDE the notify
  trigger, whole body exception-guarded so it can never break `redeem_referral`).
- `summer-day` redeployed twice: (1) `awardYesterdayBudgetBonus()` — lazy settle of yesterday on
  the first call of a new day (transport excluded, one bonus row/day, respects daily cap, free
  days earn nothing, writes `spent_logged_minor`); (2) response now carries
  `referral: { code, points_each, week_cap, week_earned }`.
- **Live-verified with throwaway users via the pg_net protocol (all cleaned up after):**
  - Referral: 3 real `redeem_referral` calls through PostgREST → +8 full award, +4 clamped at
    cap (36→40), +0 at 40/40 with NO row; all three redemptions still returned `granted`.
  - Budget bonus: £5 budget, £3 food + £10 transport logged yesterday → `spent_logged_minor=300`
    (transport excluded), one `budget_bonus` row of 20 pts on yesterday's day/week; re-winning
    the day insert did NOT double-award (idempotency row check).
- Client: `components/summer/SummerPhotocard.tsx` (design screen 9; 4:5 card, `gold` prop wired
  for the weekly-winner flow but unused yet), result.tsx gained a `share` phase ("Nice one 🎉",
  captureRef→Sharing per ShareProfileSheet idiom) entered on Claim of an approved verdict,
  Today gained the referral row (🎁 +8 pts each · gold `n/40 this wk` chip) →
  `shareSummerInvite()` in lib/referral.ts (summer-flavoured copy, `summer_today` context).
- Sim-verified (dev client + Metro on this tree): landing → rules → join → Today with live
  Gemini tasks + referral row → share sheet opens with the referral link. Prod config flipped
  for the test and RESTORED; demo-account join fully unwound (all summer_* tables at 0 rows).

**NOT sim-verifiable, pending device pass**: the SharePane render + captureRef export
(needs an APPROVED verdict; sim camera = black frames → Gemini rejects). Covered by tsc/lint/
bundle load + idiom parity with ShareProfileSheet. Verify on the next device/EAS build.

**EXACT NEXT STEP**: M7 — audit tooling (flag queue review), i18n sweep (M6 added new strings:
share-pane copy, referral row, photocard chip labels — run /i18n-sweep), /preflight, polish pass.

## Decisions locked (do not re-ask)
- Naming is `summer_*` everywhere — repo HAS an unrelated `challenges` system. Never touch it.
- Points 200/day solo, 100/member squad (+120 squad special ON TOP), redo pool 3, confidence
  floor 50, budget 30–80% of STS w/ £3 floor, referrals +8 cap 40/wk, prizes £25/£50/£100+£100.
- All tunables in `summer_config` — mid-season changes are SQL, never a build.
- Launch takes BOTH switches: `summerChallenge` flag (OTA) + `summer_config.active` (SQL).
- Winners are provisional; payout manual after audit. No stored biometrics.
- Photocard gold edition = WEEKLY WINNERS only (design screen 9 meta line) — result screen
  always renders standard; pass `gold` from the winner flow when built.

## Live gotchas (beyond CLAUDE.md/memory)
- **Test-user protocol that worked all session**: create throwaways via `/auth/v1/signup`
  through `net.http_post`, drive fns/RPCs with their JWT via pg_net (tokens readable from
  `net._http_response.content`), then `DELETE FROM auth.users` — cascades clean every summer_*
  row. ALWAYS flip `active`/`season_start` back after. pg_net responses are ASYNC — poll
  `net._http_response` by request id, sleep first.
- Only the day-insert WINNER evaluates the budget bonus — to re-test it, delete the user's
  `summer_tasks` (key: `owner_user_id`, NOT user_id) then `summer_days` row for today.
- `transactions` inserts need `merchant` (NOT NULL) besides the `type` gotcha.
- `expo run:ios` grabs a PHYSICAL device → signing error. Build with
  `xcodebuild -workspace ios/StashAI.xcworkspace -scheme StashAI -destination "id=<sim-udid>" -derivedDataPath ios/build`,
  then `simctl install`. CocoaPods needs `LANG=en_US.UTF-8`.
- Typed routes: after adding an `app/summer/*` screen, tsc fails until `npx expo start`
  regenerates `.expo/types/router.d.ts` (M6 added no new routes — not needed this time).
- eslint config IGNORES `supabase/functions/**` — a direct `npx eslint` on them errors.
- `storage.objects` rejects direct DELETE. One orphaned black test jpeg remains in
  `summer-proofs` (`73d332d3-…/1-ila6tl.jpg`) — remove via dashboard.
- Squad members get the shared squad set; solo engine no longer serves them.
- GPS-pinned tasks are wired (`meta.target`) but generation never pins one yet.

## Verification status
- tsc clean, eslint 0 errors, jest **2934 passing** (same count as M5 — M6 added no tests;
  consider photocard/referral-row tests in M7), sim-verified per above, both M6 server paths
  live-verified end-to-end against prod.
- Done bar: tsc + lint + jest green, sim verify, `/preflight` before ship.

## Open (user-owned)
- Push main (28+ commits, gated on the email batch).
- Season start date; T&Cs + 18+ copy; payout wording.
- Next EAS build picks up expo-camera + M6 client for devices (device-verify SharePane then).
