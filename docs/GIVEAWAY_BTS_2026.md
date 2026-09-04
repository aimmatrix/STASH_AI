# Back-to-school MacBook Neo giveaway — spec + runbook

Status: **LAUNCHED 2026-09-04.** Client flag `giveaway` is `true` in `app.config.js` (build 2.1.10
onwards); server `giveaway_config.active` is `true`. Window: **00:00 UK 5 Sept 2026 → 00:00 UK
1 Oct 2026** (`starts_at` 2026-09-04T23:00Z, `ends_at` 2026-09-30T23:00Z, migration
20260904110000). Retention draw still disabled (`retention_ends_at` null).

Pre-launch hardening (2026-09-04 audit, migration 20260904120000 + fn v5):
- `profiles` BEFORE INSERT guard — `authenticated` can DELETE + re-INSERT its own row, which let
  it set `referred_by` / `referral_reward_granted_at` (self-referral) and every entitlement column.
- Transaction trigger refuses referral credit when referee = referrer.
- "Import a statement" quest also counts scanner rows (`source='statement_scan'`, tagged by
  `lib/scanTransactions.ts`); live had zero `statement_import` rows so the quest was unreachable.
- `status` action rate-limited per user (240/h); `cf-connecting-ip` preferred (probed: unforgeable,
  gateway rewrites x-forwarded-for).
- In-app terms screen `app/giveaway/terms.tsx`, linked from every consent line.
- Schedule copy follows the calendar (`components/giveaway/scheduleLine.ts`): "Starts 5th
  September · Ends…" before the window, "{n} days left · Ends…" inside it, "Entries closed" after;
  the hub hides the picker/Change after close and says when daily tickets begin before the start.

## Mechanics

| Event | Points | Rule |
|---|---|---|
| Entry | +2 | Once, when the user picks a MacBook Neo colour (`giveaway_enter`). Existing and new users alike. |
| Daily log | +1 | Per local calendar day (profiles.timezone, fallback Europe/London) on which the user's own session inserts a transaction. Statement imports, transfers, goal moves and £0 rows do not count. Server-side syncs never count. |
| Referral | +1 per friend-day | Referrer earns for each of a referred friend's first 5 logged days. Friend must have been referred (`profiles.referral_reward_granted_at`) after `starts_at` and must be entered. Capped at `referral_points_cap` (50) per referrer. |
| Adjustment | ±n | Founder only, via an `adjustment` ledger row. |
| Quest (one-time each) | +5 connect · +3 budget · +3 goal · +3 notifications | Awarded on **state**, not on the event, by `giveaway_quests_sync(uid)` which the edge function runs on every `status`/`enter`: a statement import or active bank connection; `profiles.monthly_budget > 0`; an unarchived goal with a `target_date`; a `push_tokens` row. Existing users who already did the thing get it too. Main window only. Points in `giveaway_config.quest_points`. |
| Streak | +3 / +5 / +8 | When a run of **consecutive** logged days first reaches 7 / 14 / 30 (`giveaway_config.streak_bonuses`). Once per milestone for the whole giveaway — breaking and rebuilding does not pay twice. Main window only. |

**Winner = weighted draw.** Every point is one ticket (`giveaway_pick_winner(seed)`), over entries
that are not excluded and are ≥ `min_age` (16; 16–17 need guardian consent before the prize ships,
stamped on `giveaway_entries.guardian_consent_at`). Deterministic for a published seed, so anyone
can re-run it. The leaderboard is social proof, not the selection mechanism.

**Retention draw (round two).** After `ends_at` the giveaway stays `active` until
`giveaway_config.retention_ends_at` (**ships as JSON `null` = disabled**; set it to a timestamp ~30
days after `ends_at` to enable). In that window the transaction trigger keeps minting `daily_log`
rows tagged `phase='retention'` — nothing else (no quests, streaks or referral credit), and the
edge function returns `{active:false}` to anyone who never entered (entry is closed; an "Enter" CTA
could only fail). `giveaway_pick_winner(seed, 'retention')` draws `giveaway_config.retention_prize`
over `giveaway_scores.retention_points` with the same eligibility. Every ledger row carries
`phase`, so the MacBook ticket space (`phase='main'`) is frozen at `ends_at` by construction — the
only thing that can add a main row afterwards is a founder `adjustment`, so don't run one between
the draw and publishing the result.

Known edges: (1) `ends_at` is a UTC instant while day keys are local days, so the local day
containing `ends_at` is a main ticket or a round-two ticket depending on which side the user's first
log lands — one day per user, bounded; put `ends_at` on a UK midnight. (2) A build that predates
`phase` keeps showing "+1 today" during round two against a frozen main total — only enable
`retention_ends_at` once that build has adoption. (3) Deploy order is **migration first, then the
function**: the function reads the new score columns and falls back to the legacy list if they are
missing, but the reverse order (migration first, old function) is the only one with zero surprises.

Referral points earned from a friend who is later **excluded are voided at read time**
(`giveaway_scores` view). Catching a fake account automatically removes the referrer's farmed
points; no ledger edits.

## Anti-fraud

Every `status`/`enter` call to the `giveaway` edge function records the device and IP:

- **Device**: keychain-persisted `install_id` (survives delete + reinstall on iOS), model
  identifier, OS version, screen, simulator/emulator flag — all from modules already linked
  (expo-constants, Platform, expo-localization). `device_hash` = sha256 over the stable subset.
  **No new native modules on purpose**: expo-device/expo-application were tried and dropped —
  posthog-react-native optionally requires expo-device once it is in node_modules, which crashed
  every existing dev build at boot; `vendor_id` / `is_rooted` columns exist but stay null until a
  rebuild-backed follow-up adds them.
- **IP**: sha256(salt ‖ ip) and sha256(salt ‖ /24 or /48). Raw IPs are never stored.
  Salt = `GIVEAWAY_IP_SALT` secret (falls back to a derivation of the service key).

`_shared/giveawayRisk.ts` scores 0–100 from signals gathered by `giveaway_signals(user_id)`:

| Signal | Weight |
|---|---|
| Another entrant on the same device (install_id / vendor_id / device_hash) | 45, +15 per extra, cap 75 |
| Referred friend shares a device with the referrer | +60 |
| Simulator / emulator | +40 |
| Rooted / jailbroken | +15 |
| Referred friend shares an IP with the referrer | +15 |
| ≥3 / ≥6 entrants on the same IP | +10 / +25 |
| ≥8 entrants on the same /24 | +10 |
| Disposable email domain | +30 |
| Plus-addressed email whose base matches another entrant | +35 (plus-address alone +5) |
| Referred, signed up → entered < 10 min AND first log < 15 min | +15 |
| ≥3 logged days with a single distinct amount, or all under £1 | +15 / +10 |
| Referrer with ≥3 referees of whom ≥50% are flagged | +30 (on the referrer) |

Levels: `≥ risk_exclude_threshold` (70) → `excluded` (shadow: they still see their points and a
rank; they are silently dropped from the leaderboard and the draw); `≥ risk_review_threshold` (40)
→ `review` (still eligible until a human decides). Founder verdicts (`clear` / `exclude`) override
the computed level and are never overwritten by recomputation.

Founder queue: hidden route `stashai://giveaway/review` (server-gated on `ADMIN_USER_IDS`).

**Not built, recommended before/at claim:** ID + proof-of-age check off-platform for the winner,
video call before shipping, one prize per household in the T&Cs, SMS verification if abuse shows up
(cheapest hard signal), Apple App Attest / Play Integrity if fake-device farming ever appears.

## Files

- Migration `supabase/migrations/20260903100000_giveaway_bts_2026.sql` — config, entries, ledger,
  devices, ips, scores view, transaction trigger, `giveaway_enter`, `giveaway_review_resolve`,
  `giveaway_pick_winner`, `giveaway_signals`, `giveaway_review_queue`.
- Migration `supabase/migrations/20260904100000_giveaway_quests_streaks_retention.sql` — ledger
  sources `quest`/`streak` + `phase` column, config `quest_points`/`streak_bonuses`/
  `retention_ends_at`/`retention_prize`, `giveaway_phase()`, `giveaway_quests_sync(uid)`, streak
  block in the trigger, scores view with quest/streak/retention sums,
  `giveaway_pick_winner(seed, phase)`.
- Edge fn `supabase/functions/giveaway/index.ts` (+ `config.toml`, verify_jwt = true). Actions:
  `status`, `enter`, `leaderboard`, `review_queue`, `review_resolve`.
- `supabase/functions/_shared/giveawayRisk.ts` — pure scorer, jest-covered.
- Client: `lib/giveaway.ts` (API + device signals), `lib/featureFlags.ts` `isGiveawayEnabled()`,
  `components/giveaway/GiveawayEntryCard.tsx` (colour-pick overlay), `GiveawayHomeCard.tsx`,
  `app/giveaway/index.tsx` (hub + leaderboard), `app/giveaway/review.tsx` (founder),
  `constants/i18n/giveawayStrings.ts`, `lib/referral.ts` `shareGiveawayInvite()`.
- `scripts/giveaway_draw_audit.sql` — close-of-promo audit + draw + winner dossier.

## Launch runbook (user-owned)

1. Apply the migration (additive; inert while `active='false'`). `NOTIFY pgrst` is included.
2. `supabase secrets set GIVEAWAY_IP_SALT=<random 32+ chars>`; confirm `ADMIN_USER_IDS` contains you.
3. Deploy `giveaway` (`supabase functions deploy giveaway`).
4. Set dates: `UPDATE giveaway_config SET value='"2026-09-14T00:00:00Z"' WHERE key='starts_at'`
   (and `ends_at`). Entry is allowed as soon as `active` is true; points accrue inside the window.
5. T&Cs: in-app `app/giveaway/terms.tsx` (done 2026-09-04); the "Full terms" link points at
   `LEGAL_URLS.terms` on the marketing site — add a giveaway section there when convenient.
6. Flip `giveaway: true` in `app.config.js` → EAS build → store. Then
   `UPDATE giveaway_config SET value='true' WHERE key='active'`. Old builds that lack the flag simply
   never show the card; the trigger still awards them nothing because they are not entered.
7. Close (MacBook): after `ends_at`, as an admin `POST /functions/v1/giveaway {"action":"recompute"}`
   (re-scores every entry — risk is otherwise only refreshed when a user opens the app), triage the
   review queue, then run `scripts/giveaway_draw_audit.sql` steps 1–8. Do **not** flip `active` off —
   that would stop the retention window; the main ticket space is already frozen (see Retention draw).
8. Round two: once the `phase`-aware build has adoption, enable it —
   `UPDATE giveaway_config SET value='"2026-11-11T00:00:00Z"' WHERE key='retention_ends_at'` (and
   `retention_prize` if not "1 year of Stash Pro"). After `retention_ends_at`, recompute + triage
   again, run step 9 of the audit script (`giveaway_pick_winner(seed2, 'retention')`), dossier the
   winner, and only then set `active='false'`. If round two stays disabled, flip `active` off right
   after the main draw as before.

Kill switch mid-promo: `UPDATE giveaway_config SET value='false' WHERE key='active'` — every client
sees `{active:false}` on next open, the trigger stops awarding, rows are kept.
