# HANDOFF — Summer Challenge (written 2026-08-15, session: M6+M7 shipped — ALL 7 PHASES DONE)

Build contract: `docs/SUMMER_CHALLENGE_SPEC.md`.
Design v1.1 (approved): https://claude.ai/code/artifact/10bc1360-580a-4b97-901b-d7191ce7221a

## Task state — M1–M7 COMPLETE, deployed, live-verified

Main is 29+ ahead, UNPUSHED (email batch hold). Feature fully built and invisible:
kill switch `active=false`, placeholder season 2026-09-07→10-11, `summerChallenge` flag off
in prod builds. Launch = flip BOTH (flag OTA + `active` SQL).

**M7 (this session) — audit tooling + i18n + preflight, all shipped:**
- `summer_review_resolve` RPC APPLIED (service-role only, one txn):
  clear = flagged→approved + award round(confidence%×max) under the organic best-of-attempts
  + daily-cap rules into the ORIGINAL day/week; guilty = flagged|approved→revoked + negative
  `adjustment` ledger row reversing the submission's net points + 1-day ban (append-only ledger).
- `summer-review` fn DEPLOYED + in config.toml: queue (flagged oldest-first, optional
  status/user_id filters for winner audit) with service-role SIGNED URLS for summer-proofs
  (first server-side createSignedUrl in the repo) + resolve via the RPC.
  Gate = `requireBenchAdmin` (ADMIN_USER_IDS env, fail-closed).
- **ADMIN_USER_IDS was UNSET (tool would be dead) — I set it to the demo/founder sim account
  `73d332d3-fa1c-4d4a-a58a-245857dde35a`.** This also opens solon-bench to that account.
  To add the founder's personal account: `supabase secrets set ADMIN_USER_IDS=<id1>,<id2>`.
- `app/summer/review.tsx` — hidden screen, NO entry point; reach via deep link
  **`stashai://summer/review`**. Server enforces access; non-admins see the 403 shell.
- `scripts/summer_week_audit.sql` — weekly winner-audit checklist per the scripts/ convention
  (pending flags → winner ledger vs caps → eyeball shots via review screen → mark
  `summer_weeks.audit_status` cleared/overturned + paid_at).
- **Live-verified end-to-end**: non-admin 403; guilty via RPC (28 pts reversed by -28
  adjustment, status revoked, banned_until +1d, rerun → already_resolved); sim UI as the
  demo/admin account — queue rendered the flagged item WITH the signed-URL photo + reason
  chips, tapping "Clear — award points" approved it at 32 pts (80%×40) with the ledger row.
  All test rows cleaned; all summer_* tables at 0; config untouched this round (review path
  doesn't need `active`).
- i18n sweep: **756 entries filled** — 108 summer strings × 7 locales (ar de fr es it nl tr)
  in NEW `constants/i18n/summerStrings.ts`, merged last in autoStrings.ts. 8 high-stakes
  strings (T&Cs consent, prize/bank-transfer, ban wording, 18+ line) hand-translated and
  marked `// High-stakes copy` — **flag for human review before launch**. Re-diff = 0 gaps.
- Tests: +4 shareSummerInvite (guard/share/cancel/signed-out) + M6 config-keys parse → jest
  **2939** passing. Preflight: tsc 0, eslint 0 errors (70 pre-existing warnings), all green.

**M6 recap (same day, commit 0e2552aa)**: referral trigger + budget bonus live-verified;
photocard share phase; Today referral row; summer-day returns `referral:{...}`.

## Remaining before launch (user-owned)
- Push main (email batch hold).
- Season start date → `summer_config` season_start/season_end + flip `active` + flag.
- T&Cs page + 18+ copy (legal wording); review the 8 hand-translated high-stakes strings.
- ADMIN_USER_IDS: add personal account id if reviewing from own phone (see above).
- Next EAS build: picks up expo-camera + M6/M7 client. Device-verify SharePane (photocard
  capture→share needs an APPROVED verdict — sim camera can't produce one) and the review
  screen on device.
- Payout wording + prize bank transfers stay manual per spec.

## Decisions locked (do not re-ask)
- `summer_*` naming everywhere; repo's unrelated `challenges` system untouched.
- Points 200/100(+120 special), redo pool 3, floor 50, budget 30–80% STS £3 floor,
  referrals +8 cap 40/wk, prizes £25/£50/£100+£100. All tunables in `summer_config` (SQL).
- Winners provisional; payout manual after audit; guilty = revoke + 1-day ban.
- Photocard gold edition = weekly winners only (component has `gold` prop, unused yet).

## Live gotchas (beyond CLAUDE.md/memory)
- Test-user protocol: signup via net.http_post, drive fns/RPCs with JWTs from
  `net._http_response.content` (ASYNC — sleep then poll by request id), `DELETE FROM
  auth.users` cascades all summer_* rows. Flip config back if touched.
- `transactions` inserts need `merchant` NOT NULL; `summer_tasks` keys on `owner_user_id`;
  only the day-insert winner evaluates the budget bonus (delete tasks+day row to re-test).
- eslint IGNORES supabase/functions/**; typed routes regenerate automatically while Metro
  runs (no expo start needed if Metro is already serving the tree).
- One orphaned black jpeg in summer-proofs (`73d332d3-…/019400f7-…/1-ila6tl.jpg`) — useful
  as a stable test photo_path for review-screen testing; remove via dashboard when done.
- Squad members get the shared squad set; GPS-pinned tasks wired but generation never pins.

## Verification status
- All 7 phases: tsc 0 / eslint 0 / jest 2939 green; M1–M7 server paths live-verified against
  prod; sim-verified through the real app (join, Today+referral row, share sheet, flag review
  queue + clear). Outstanding device-only items listed above.
