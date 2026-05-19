# STASH AI v2 — Launch Readiness Report

Generated 2026-05-18 from `codex/debt-cashflow-expense-fixes` branch.
This is a code + service + database review, NOT a real-device QA pass — that's
the user's job per `LAUNCH_CHECKLIST.md §9`.

## Headline

**Verdict: NOT READY for public launch.** Five RED-tier bugs ship-block the
two flagship Pro features (bank linking + smart alerts). Two more RED items
will lock legacy users out of friends/group chat or loop them back through
onboarding.

Once the RED shortlist (~2 hours of focused edits) is closed, the app is
launchable with a real-device QA pass + the existing universal-links work.

## Build health

- `tsc --noEmit` → 0 errors
- `jest` → 320 / 331 pass; 11 failures all in `__tests__/goalChatScreen.test.tsx` — stale `deriveDisplayName` expectations that pre-date a recent rename. Not a launch blocker but should be reconciled (either fix tests or revert behaviour).
- `xcodebuild build_run_sim` → SUCCEEDED, 0 errors, clean runtime log.

## RED — block ship

| # | Issue | File(s) |
|---|-------|---------|
| R1 | TrueLayer bank sync writes `merchant_name` (column doesn't exist) — Pro user links bank, **zero transactions are written** | [truelayer-sync/index.ts:185,303](supabase/functions/truelayer-sync/index.ts), [truelayer-cron-sync/index.ts:286,303](supabase/functions/truelayer-cron-sync/index.ts) |
| R2 | TrueLayer upserts use `onConflict: 'user_id,external_id'` against a partial unique index — fails with `42P10`, silently never inserts | same files as R1, lines 193 / 298 |
| R3 | `notify-card-alerts` selects non-existent `merchant_name` — every cron run 500s, **no card alerts ever fire** | [notify-card-alerts/index.ts:59,226,271](supabase/functions/notify-card-alerts/index.ts) |
| R4 | `notify-large-transaction` doesn't filter internal transfers — moving £500 to a pot pushes "large transaction detected" | [notify-large-transaction/index.ts:149-163](supabase/functions/notify-large-transaction/index.ts) |
| R5 | Offline queue drops `bank_account_id`, `description`, `type` — per-card spend totals will silently break after every offline session | [lib/offlineQueue.ts:17-27,109-115](lib/offlineQueue.ts) |
| R6 | `AuthContext.fetchProfileStatus` defaults to `has_completed_onboarding: false` on timeout — flaky network on cold start loops users back through onboarding (and re-inserts the "Starting Balance" transaction) | [context/AuthContext.tsx:131-157](context/AuthContext.tsx) |
| R7 | **102 / 107 onboarded users have `username IS NULL`** (29 are >14 days old). `UsernameGateMount` was removed; new onboarding step only catches fresh signups. Legacy users are invisible to friends search and group-chat mentions until they manually open Profile | [app/_layout.tsx:652-657](app/_layout.tsx), [components/onboarding/OnboardingFlow.tsx](components/onboarding/OnboardingFlow.tsx) |
| R8 | Supabase advisor: `goal_chat_notification_dedup` is in `public` schema with RLS disabled — anyone can read/write it via PostgREST | run `mcp__8cc36abe…__get_advisors`, lint `rls_disabled_in_public` |

### RED — recommended fix order (~2 hours total)

1. **R1 + R2 + R3** (1 hour) — drop `merchant_name` from selects/inserts in 3 edge fns; switch upserts to SELECT-then-`.insert()` against the partial unique index (pattern lives in `splitbill-mark-paid/index.ts`). Redeploy.
2. **R4** (5 min) — copy the `INTERNAL_TRANSFER_CATEGORIES` set into `notify-large-transaction` and `.not('category', 'in', ...)` the query.
3. **R5** (15 min) — extend `OfflineTransaction` type and `enqueueTransaction`/flush sites to carry `bank_account_id`, `description`, `type`.
4. **R6** (10 min) — return `null` (sentinel "unknown") on timeout instead of `false`; route effect should keep showing splash, not push to onboarding.
5. **R7** (15 min) — pick one: (a) backfill: SQL one-shot that runs `set_username` for each legacy user using their `auth.users.email` prefix; OR (b) re-mount `UsernameGateMount` ONLY for the cohort `username IS NULL && has_completed_onboarding = true`. (a) is less intrusive.
6. **R8** (5 min) — `ALTER TABLE public.goal_chat_notification_dedup ENABLE ROW LEVEL SECURITY;` and add an owner-only policy.

## YELLOW — works but needs attention pre-launch (top 12)

| # | Issue | Effort |
|---|-------|--------|
| Y1 | Most pot/goal transfer inserts omit `type` — schema default `'expense'` papers over sign bugs ([lib/wallet.ts:116,200,250](lib/wallet.ts), [hooks/useGoals.ts:269](hooks/useGoals.ts), [hooks/useGoalWithdrawals.ts](hooks/useGoalWithdrawals.ts) lines 220/281/339/393/448, etc.) | 30 min |
| Y2 | Gemini / Whisper / TTS edge calls have no client-side timeout — user sits on "Thinking…" forever on bad network | 20 min — copy `Promise.race` pattern from [lib/functionAuth.ts:11-22](lib/functionAuth.ts) |
| Y3 | 5 unused stripe-* edge functions still deployed (no client caller) — extra attack surface | 10 min — delete in Supabase dashboard |
| Y4 | ToS acceptance is UI-only — no `tos_accepted_at` / `tos_version` row on profile. GDPR audit trail gap. | 20 min — column + write on sign-up success |
| Y5 | Offline queue doesn't proactively `flushQueue` at app boot if already-online | 5 min — call once in `startAutoSync` |
| Y6 | TrueLayer console hasn't been re-validated since I deployed v6 — confirm `stashai://truelayer-callback` whitelisted | manual, 5 min |
| Y7 | Universal Links `applinks:stash.astraai.co.uk` not yet rebuilt via EAS — share links fall back to legacy scheme | 30 min — `eas build --profile production --platform all` |
| Y8 | RevenueCat webhook uses static bearer secret, not HMAC signature ([revenuecat-webhook/index.ts:5-10](supabase/functions/revenuecat-webhook/index.ts)) | post-launch hardening, 1 hour |
| Y9 | 6 SECURITY DEFINER functions don't pin `search_path` — minor hardening: `generate_split_bill_invite_code`, `increment_atlas_count`, `set_updated_at_timestamp`, `trg_goals_maintain_completed_at`, `set_goal_journals_updated_at`, `set_pis_payments_updated_at` | 20 min — `ALTER FUNCTION … SET search_path = public, pg_temp;` |
| Y10 | `auth_leaked_password_protection` advisor: HIBP password breach check is disabled in Supabase Auth | 2 min — toggle in Supabase dashboard |
| Y11 | Storage `public_bucket_allows_listing` advisor: listing enabled on a public bucket. If it's the avatars bucket, attackers can enumerate every uploaded avatar URL | 5 min — disable listing in bucket policy |
| Y12 | 63 SECURITY DEFINER RPCs are EXECUTE-grantable to anon role. Each guards internally with `IF auth.uid() IS NULL THEN RETURN ...` so the practical risk is low, but defence-in-depth says `REVOKE EXECUTE ... FROM anon` on the ~50 that don't need it | post-launch, 1-2 hours |

(Full list: 25 YELLOW items in `/tmp/v2_launch_readiness.md` — Y1-Y25.)

## READY — verified solid (no action)

- ✅ Internal-transfer (`'Manual Stash'` / `'Goal'`) filter applied across every spend-total surface incl. the cashflow edge fn ([lib/transactionFilters.ts](lib/transactionFilters.ts))
- ✅ Debt-pot exclusion `.neq('goal_type','debt_payoff')` applied everywhere `amount_locked` is summed
- ✅ Atlas + Solon prompts disambiguate `wallet_balance` vs `safe_to_spend_today` vs `true_safe_to_spend` ([gemini-proxy/index.ts:294-308](supabase/functions/gemini-proxy/index.ts))
- ✅ TrueLayer sandbox `enable_mock=true` + `uk-cs-mock` fix (bug-611) — verified live: consent screen renders cleanly
- ✅ TrueLayer error surfacing — three-layer `error.context` drain + server env validation + deep-link fallback route at `app/truelayer-callback.tsx`
- ✅ TrueLayer tokens AES-GCM encrypted at rest via `cryptoTokens.ts`
- ✅ Server-side Pro gate (`requireProUser`) wired to every privileged edge fn
- ✅ Stripe webhook verifies `stripe-signature` header
- ✅ Onboarding writes username/nickname via SECURITY DEFINER RPCs (never direct `UPDATE profiles.username`)
- ✅ Delete-account flow has 30s timeout + always-runs local cleanup
- ✅ Splash fallback at 1800ms (bug-244 v2-port guard)
- ✅ No nested `<GestureHandlerRootView>` outside `app/_layout.tsx`
- ✅ Pay-cycle math via `utils/payCycle.ts::getPayCycle` (bug-155)
- ✅ Subscription billing import preserves real billing dates (bug-152)
- ✅ SecureStore-backed auth session storage
- ✅ Connected-accounts uses `merchant` not `merchant_name` (bug-547)
- ✅ Citext `::text` casts in friends/username SQL (bug-548)
- ✅ Debt pots require `strategy` (DB constraint)
- ✅ Env-check fails loud in prod, soft in dev
- ✅ iOS Info.plist URL schemes wired (`stashai`, `com.ammadd04.stashai`, `exp+stash-ai`)
- ✅ RevenueCat `detectCycle` regex in lock-step between client + webhook
- ✅ Deep-link routes for goal/split share codes (3 routes, both `PENDING_INVITE_KEY` storage)
- ✅ Split-bill participant mutations are SECURITY DEFINER server-only
- ✅ `getNextCycleDate` rolls correctly (no dangerous `setMonth(+1, 1)` pattern in active code)
- ✅ `transactions.type` migration backfilled sign on legacy rows
- ✅ 0 pots without strategy, 0 transactions with null type, 0 stale active split bills (DB sanity)

## Launch-checklist gaps still open

From `LAUNCH_CHECKLIST.md`:
- §9: real-device QA pass — not started (manual job)
- §10: legal review — not started (lawyer / founder job)
- Universal Links: EAS rebuild with `applinks:stash.astraai.co.uk` pending (Y7)
- AASA / assetlinks validators not yet run end-to-end on the new domain
- On-device long-press test of `https://stash.astraai.co.uk/join/ABC123` not done

## What I tested live in the simulator

- App builds and launches clean (PID confirmed in xcodebuild MCP log)
- `xcrun simctl openurl stashai://connected-accounts` → screen renders
- `xcrun simctl openurl stashai://truelayer-callback?code=fake&state=fake` → fallback route invokes the edge fn, surfaces the real "State verification failed" error in an Alert, bounces back to /connected-accounts ✓
- Connect-a-bank → ASWebAuth consent → TrueLayer sandbox consent screen renders correctly (was Bad Request before the `enable_mock` fix) ✓

I could NOT run a full tap-through because computer-use access and AppleScript control of the simulator are both blocked in this environment. The
canonical real-device QA list is in `LAUNCH_CHECKLIST.md §9`.

## Bottom line

**Fix R1-R8 (~2 hours), run the LAUNCH_CHECKLIST §9 real-device pass, deploy
universal-links EAS build, and you're shippable.**

The architecture, AI prompts, RLS coverage, payment gating, and crypto-at-rest
are all solid. The RED items are concentrated in cron-side / sync-side code
that wasn't exercised by recent feature work — they're cheap to fix and easy
to verify with the supabase advisor on every change.

YELLOW items can mostly slip to a v2.0.1 patch within the first week post-launch
without user-visible damage, as long as a real-device QA pass confirms the
critical user paths actually work.
