# 2.3.1 OTA 2 candidate `ota-IPg3gF` — verification, 5 October 2026

Result: **automated gates green; simulator launch lifecycle passes; signed-in flows (Home plan circle, plan a bigger day, comeback, payday) verified by tests only.** Nothing was published from this record.

## What it ships (on top of the live 2.3.1 OTA `5ab5c71f` / `cee2772a`)

Branch `ota/2.3.1-sts-plans`, HEAD `a5949143`:
- `feat/sts-day-plans` (8 commits): plan a bigger day + comeback tracking; Home always shows the plan circle (plan card replaced by a quiet row; before-bills caption kept; honest shortfall copy). Needs table `spend_plans` + RPC `start_spend_comeback` — **applied 5 Oct as 20261005101926** — and `gemini-proxy` with the STS `_shared` prompt files (owner deploy, BEFORE this OTA).
- `fix/payday-catchup-2.3.1` (9 commits): no payday credit when income mode is none/irregular, honest "your X from <date>" copy, alerts cancel/restore with the mode.
- Cherry-picks: split-bill FX catch (`c25f2398`), goal chat sub-goals via `get_sub_goal_progress` (`631b143c`), `Linking.openURL` catches (`d42bdafa`).
- Review fixes from OTA 1: already-Pro referred user gets the thank-you, not the free-week invite (A); no `syncPurchases` in the redeem watch (C); dead "eligibility in the app" line removed (E); another account's unseen invitation cleared on sign-out (F). D (welcome over an open paywall) skipped: no app-wide paywall-visible signal without new global state.

## Candidate

- Export `dist/ota-IPg3gF`, iOS, production environment; launch bundle `index-4200e8c8a76724ad74fd3516581c93f9.hbc`, SHA-256 `73fc3d2692b0b970c76c751312c4833f5457072a24c62716c942dab68c6d9043`; Sentry debug id `b9910aca-60ae-4f75-87b9-2c51a451828d`.
- Native parity: `git diff e36add18 a5949143 -- package.json package-lock.json app.json app.config.js eas.json ios android plugins` empty.
- Rollback: republish group `5ab5c71f` (OTA 1) for runtime 2.3.1.

## Gates

tsc 0; ESLint 157 changed files 0 errors; full jest 744 suites / 18,648 passed / 11 skipped; STS stress in 6 time zones (UTC, London, New York, Dubai, Sydney, Auckland) 9 suites / 70 tests each; `npm run test:release` 20/20. Bundle bytes: "Then try Pro free for 7 days" 0, "7 days free" 0, "See referral rewards and eligibility in the app." 0; "Create an account to keep your plan.", "Plan a bigger day", "Save towards a goal together." present.

`gemini-proxy` import closure (43 files) differs from live v172 (= `e36add18`, re-verified by download 5 Oct) in exactly `_shared/atlasPrompt.ts`, `atlasResponse.ts`, `clientCaps.ts`, `personaCore.ts`, `purchaseCheck.ts`.

## Simulator (same patched 2.3.1/143 host as `ota-FtX1rl`)

Fresh install: launch PID 67820 renders onboarding; Settings → back keeps PID 67820; terminate → cold relaunch PID 67947 alive and rendering. Only crash report is `ExcUserFault_StashWidget` (app_version 2.3.0 widget extension) at 12:16:31 = the uninstall. Signed-in surfaces not reachable without simulator control / an account.

## Independent review (Codex unavailable: workspace out of credits)

Fresh read-only reviewer on `cee2772a..a5949143`: no critical or high findings; modals/sheets clean (PlanDaySheet/ComebackSheet/PaydaySuccessModal are ScreenOverlay and user-opened, in AUTO_PRESENTED; `_layout.tsx` has no `<Modal>`); dashboard handoff focus effect byte-identical to OTA 1; no cold-start risk found; gemini-proxy change additive and backward compatible (`plan_day` only for clients that declare it).

- Medium (release gate, met): a failed `spend_plans` read sends Home to its error path. Verified 5 Oct as the `authenticated` role (rolled back): `select` of exactly `SPEND_PLAN_COLUMNS` succeeds; the `web_audits` migration's `notify pgrst, 'reload schema'` ran at 10:46 UTC, after `spend_plans` was created at 10:19.
- Low, deferred: `ExpenseLoggedToast` loads the plan-sheet snapshot (~8–10 queries) after every logged expense; an unseen referral grant is dropped on sign-out (accepted trade-off of F); plan accounts can briefly show the stretch figure before the weekly-plan read lands, and show "Allowance unavailable" if it fails; the referral card shows disabled trial copy while Pro status loads; income-mode-dependent cards wait up to 5 s on a failed read.
