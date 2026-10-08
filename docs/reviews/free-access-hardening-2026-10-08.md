# Free-access hardening: findings, fixes, tests and rollout

Date: 8 October 2026.

## Status (8 Oct 2026, 13:35 BST: rollout complete except RevenueCat setting and OTA)

| Step | State |
|---|---|
| PR #80 merged to `main` | Done (`7a2f38a8`) |
| Staging rehearsal | Done (branch deleted afterwards): branch `free-access-staging` (`acbrafzoiirycpboviud`). Supabase's own branch build failed (production migration history cannot replay), so it was seeded from `supabase db dump --linked --schema public` (schema only, no data); the copy matched production exactly. Migration applied cleanly; synthetic rolled-back checks passed for retention, referrals and creator gifts |
| Edge functions on staging | Deployed: `revenuecat-webhook`, `sync-entitlement`, `creator-promo-redeem`, `winback-feedback`, `gemini-proxy`; HTTP smoke tests passed |
| **Migration on production** | **Applied** (`20261008020237 free_access_hardening`). All 26 functions match staging (code, security definer, search_path, grants); new tables closed to clients; both cron jobs and both triggers present; link-time referral points trigger gone; no early gift unlocks; no pending referees, so no sweep was needed |
| Sandbox tester allow-list | Set by the owner: `REVENUECAT_SANDBOX_ALLOWED_USER_IDS` = 8 confirmed internal accounts (incl. demo `73d332d3…` and Play reviewer `647b28e0…`) |
| **Edge functions on production** | **Deployed** 12:33 UTC from `origin/main` `1d3bb2b7`: `revenuecat-webhook`, `sync-entitlement`, `analyze-bank-statement`, `calculate-debt-payoff`, `gemini-proxy`, `net-worth`, `personality-engine`, `promo-end-reconcile`, `truelayer-auth-url`, `truelayer-pis-create`, `truelayer-pis-status`, `winback-feedback`, `enablebanking-auth-url`, `enablebanking-callback`, `enablebanking-sync`, `plaid-exchange`, `plaid-link-token`, `whisper-stt`. Before deploying, each live function was downloaded and compared with `main`: none had live-only code, and each live `verify_jwt` setting was kept. Webhook and sync answer 401 without credentials; clean boots, no errors |
| Deliberately **not** deployed | `notify-split-bill-invite`, `truelayer-callback`, `truelayer-disconnect`, `truelayer-sync`: their live shared code is not in `main` (live-only), so redeploying would wipe it. `tts-stream`: would also ship the Solon "swear"/"Roast me" voice changes it does not run yet. Every other function only checks sign-in and behaves the same either way |
| RevenueCat sandbox access | Read in the dashboard: **"Anybody"** (the default). Not changed: Android 2.3.2 (vc20) is in Play review and restricting now could break a reviewer's test purchase |
| App changes (OTA) | Not published: the repo rules require a test on a compatible release device |

### To finish (owner)

1. After Play review of vc20 finishes, set RevenueCat → Project settings → Sandbox testing access to "Allowed App User IDs only" with the same 8 ids. It is still "Anybody", which lets RevenueCat itself grant client-side Pro for sandbox purchases.
2. Optional: deploy `tts-stream` when you want the Solon voice changes live (it gets the server-side sandbox fix at the same time). Reconcile the four live-only functions into `main` before ever redeploying them.
3. Run `scripts/ops/reconcile-sandbox-entitlements.ts` as a dry run.
4. Ship the app changes in the next OTA through `docs/deploy/ota-safety.md` (device test first).
