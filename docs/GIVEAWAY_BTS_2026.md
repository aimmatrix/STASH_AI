# Back-to-school MacBook Neo giveaway — spec + runbook

Status: **BUILT, NOT LIVE.** Client flag `giveaway` is `false` in `app.config.js`; server kill
switch `giveaway_config.active` ships `'false'`. Nothing is visible to users until both flip.

## Mechanics

| Event | Points | Rule |
|---|---|---|
| Entry | +2 | Once, when the user picks a MacBook Neo colour (`giveaway_enter`). Existing and new users alike. |
| Daily log | +1 | Per local calendar day (profiles.timezone, fallback Europe/London) on which the user's own session inserts a transaction. Statement imports, transfers, goal moves and £0 rows do not count. Server-side syncs never count. |
| Referral | +1 per friend-day | Referrer earns for each of a referred friend's first 5 logged days. Friend must have been referred (`profiles.referral_reward_granted_at`) after `starts_at` and must be entered. Capped at `referral_points_cap` (50) per referrer. |
| Adjustment | ±n | Founder only, via an `adjustment` ledger row. |

**Winner = weighted draw.** Every point is one ticket (`giveaway_pick_winner(seed)`), over entries
that are not excluded and are ≥ `min_age` (16; 16–17 need guardian consent before the prize ships,
stamped on `giveaway_entries.guardian_consent_at`). Deterministic for a published seed, so anyone
can re-run it. The leaderboard is social proof, not the selection mechanism.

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
5. T&Cs page (16+, UK, one prize per household, winner audit, guardian consent 16–17) — link it
   from the entry card's consent line.
6. Flip `giveaway: true` in `app.config.js` → EAS build → store. Then
   `UPDATE giveaway_config SET value='true' WHERE key='active'`. Old builds that lack the flag simply
   never show the card; the trigger still awards them nothing because they are not entered.
7. Close: after `ends_at`, as an admin `POST /functions/v1/giveaway {"action":"recompute"}` (re-scores
   every entry — risk is otherwise only refreshed when a user opens the app), triage the review queue,
   then run `scripts/giveaway_draw_audit.sql` (flips `active` off BEFORE the draw so the ticket space
   is frozen and the published seed reproduces the winner).

Kill switch mid-promo: `UPDATE giveaway_config SET value='false' WHERE key='active'` — every client
sees `{active:false}` on next open, the trigger stops awarding, rows are kept.
