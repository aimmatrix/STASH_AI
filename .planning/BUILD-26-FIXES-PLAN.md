# Build #26 Fixes — Plan

> Generated 2026-04-23. Addresses 10 user-reported issues blocking Apple review launch.
> Follow-up to Build #25 (87795e5). Issues 4, 5, 6 are regressions / residual state from #25.

## Context Summary

| # | Issue | Severity | Domain |
|---|---|---|---|
| 1 | Cold launch takes too long | High | Startup |
| 2 | Offline: add-transaction button missing; offline save doesn't work | High | Offline/Dashboard |
| 3 | Join-goal auto-joins on link tap; biometric unlock routes to home | High | Deep-link/Vault |
| 4 | Monthly audit says "subscribe to Pro" for Pro user; AI Whisper doesn't refresh | High | Entitlement/UI |
| 5 | Free users get "limit reached" on first send | High | Atlas quota |
| 6 | Yearly Stash Pro doesn't appear in Subscriptions tab | High | Post-subscribe sync |
| 7 | AI subscription audit says "renegotiate" for £500/mo sub | Medium | Prompt |
| 8 | No way to enable/disable biometric lock in preferences | Medium | UX |
| 9 | Shake doesn't work when app is backgrounded — add Siri Shortcut | Medium | iOS |
| 10 | Goals UI messed up; quick-add missing on shared goals | Medium | UI |

---

## Root Causes & Fixes

### Issue 1 — Slow cold launch
**Root cause:** BiometricVault waits for `splashFinished=true` before starting hardware check. The splash has a fixed 1100ms animation budget, so biometric check + FaceID prompt is added AFTER splash, not parallelised.
**Fix:** Start `LocalAuthentication.hasHardwareAsync()` / `isEnrolledAsync()` immediately on mount (not gated on splash); only defer the `authenticate()` call until splash finishes. Also: drop `requestPermissionsInteractively` preload that can block.

### Issue 2 — Offline add-transaction
**Root cause (a):** `app/(tabs)/index.tsx:432` renders ActivityIndicator when `loading && !data`. Offline cold start → `useDashboardData` fails → user sees spinner forever, no FAB. **Root cause (b):** `isOnline` in NetworkContext is 3.5s debounced. A user who taps "Save" within first 3.5s while offline hits the ONLINE branch, which fails the `supabase.from('transactions').insert()` silently.
**Fix (a):** `useDashboardData` already has `cacheDashboardData` / `getCachedDashboardData` helpers in `lib/offlineQueue.ts` — wire them in so the cached dashboard renders + FAB is always visible.
**Fix (b):** In `TransactionBottomSheet.handleSubmit`, wrap the online `supabase.from('transactions').insert()` in a try/catch; on network error (or supabase error code === network), FALL BACK to the offline queue path and show "Saved offline" toast.

### Issue 3a — Join-goal auto-joins
**Root cause:** `app/join-goal/[code].tsx` calls `supabase.rpc('join_shared_goal')` inside the mount useEffect.
**Fix:** Replace auto-join with a PREVIEW-first flow. On mount, call `get_goal_preview_by_code` RPC (already exists, migration `20260423000001`) to fetch goal name/emoji/progress. Show the preview with a "Join Goal" button. Only call `join_shared_goal` when the button is tapped.

### Issue 3b — Biometric unlock goes home instead of goal
**Root cause:** `BiometricVault` unmounts children when `isLocked=true` (returns lock UI, no children). When vault unlocks, Stack remounts, but expo-router re-resolves the initial URL during that remount, and the deep-link URL has already been consumed. Result: Stack defaults to `(tabs)`.
**Fix:** Render children PLUS a lock overlay on top (instead of children OR lock). Children stay mounted the whole time; expo-router state is preserved. The lock overlay simply covers them visually.

### Issue 4a — Monthly audit "subscribe to Pro" for Pro user
**Root cause:** Audit calls `generateAIInsights` → `gemini-proxy ai_insights` (PRO_ACTIONS). Server `requireProUser` reads `profiles.is_pro`. If RevenueCat sync to Supabase hasn't completed (network delay, race), server returns 402 → client shows "Upgrade for Live Insights".
**Fix:** Before PRO Gemini calls on audit screen, client runs `ensureStashProSync()` and awaits it (with 3s timeout) when `RevenueCat.isPro=true` but last sync was long ago. This forces the DB row to match RC state. Also: if a 402 is returned mid-action, show a "Still finalising subscription — try again in a moment" toast with a retry button (not paywall).

### Issue 4b — AI Whisper refresh
**Root cause:** Dashboard pull-to-refresh (`onRefresh={refetch}` on the main ScrollView) does NOT trigger `aiWhisperRef.current?.fetchAIWhisper(true)`. AIWhisper's own `useFocusEffect` uses `fetchInsight(false)` which returns cached content.
**Fix:** Make `refetch` on dashboard also invoke the whisper force-refresh for Pro users. Additionally, add a small refresh icon on the whisper card (visible to Pro only).

### Issue 5 — Free user "limit reached" on fresh send
**Root cause:** `canUseAtlas` returns allowed=true when the 24h window has expired (logic at `lib/subscription.ts:282`). But the DB row still has `atlas_messages_this_month = 5` / `atlas_messages_reset_at` pointing to a past timestamp. If anything else reads the row BEFORE the user sends their first message (incrementAtlasCount is what resets), we may display stale state. More importantly: the migration `20260423000002` only cleared rows where `count = 0` — rows where count = 5 and resetAt is in the past still show "blocked" in UI race conditions.
**Fix:** In `canUseAtlas`, when `resetAt` is in the past (window expired), proactively reset the DB row (`UPDATE profiles SET atlas_messages_this_month=0, atlas_messages_reset_at=NULL`) before returning allowed. This self-heals stale state on read. Also add migration `20260423000004_reset_expired_atlas_windows.sql` that resets any row whose `atlas_messages_reset_at < now()`.

### Issue 6 — Yearly Stash Pro missing from subs tab after purchase
**Root cause:** `ProPaywallModal.onSubscribe` callback (in `app/(tabs)/index.tsx:901`) calls `ensureStashProSync` fire-and-forget, but does NOT bump `subRefreshKey`. The `SubscriptionCarousel` rendered with `key={sub-carousel-${subRefreshKey}}` doesn't remount. The carousel's own fetch ran before the sync wrote the new row.
**Fix:** Make `onSubscribe` `await ensureStashProSync()` then call `setSubRefreshKey(k => k + 1)`. Carousel remounts, refetches, sees the new row.

### Issue 7 — "£500 sub → renegotiate" too soft
**Root cause:** The `subscription_audit` prompt in `supabase/functions/gemini-proxy/index.ts` treats all decisions through the burden-band lens (LOW/MODERATE/HIGH). Even in HIGH band, the AI can still pick `renegotiate` if it rationalises that price is "above market". Individual-cost outliers aren't surfaced.
**Fix:** Add an ABSOLUTE-COST rule to the prompt: *"If a single subscription exceeds 15% of monthly income OR £200/$250 in absolute terms, default verdict is 'cut' (unless it is a clear essential: mortgage, insurance, childcare, utility). State: 'This single subscription is ${incomeRatio}% of your income — cut it and redirect to goals.'"*

### Issue 8 — Biometric lock toggle
**Root cause:** `BiometricVault` always engages when hardware + enrolment are available (`components/BiometricVault.tsx:81-86`). No opt-out.
**Fix:** New `lib/biometricPrefs.ts` (mirror of `lib/shakePrefs.ts`). Default `true` (keep existing behaviour for users who already have it). `BiometricVault` reads the pref and skips locking when disabled. Toggle added to Profile → Preferences section next to "Shake to Log".

### Issue 9 — Siri Shortcut for Quick Expense
**Root cause:** iOS aggressively suspends accelerometer in background — shake detection cannot reliably trigger when the app is fully closed. The existing background notification path is best-effort only.
**Fix:** Register a `stashai://quick-expense` deep link handler. In `app/_layout.tsx` deep-link useEffect, detect the path and set `quickExpenseVisible=true`. Document in Profile → Preferences a "Siri Shortcut" card with instructions: *"Add this to Siri — say 'Hey Siri, quick expense' to open the expense form. Tap to copy URL."*. This works even when the app is fully killed.

### Issue 10 — Goals UI + quick-add
**Root cause (a):** Quick-add is hidden on shared goals (`app/(tabs)/goals/index.tsx:251` — `{!goal.is_shared && (...)}`). User expects quick-add on all goals.
**Root cause (b):** Title + "Join a Goal" button in single row can overflow on smaller screens with long first names.
**Fix:** Show quick-add on shared goals (routes via `addSavings` which is already shared-goal-safe — shared goals accept contributions via the same RPC). Improve header layout: stack title on top, join link on second line for small screens. Tighten spacing of goal actions row.

---

## Risk Notes
- File overlap: `app/(tabs)/index.tsx` touched by #2, #4b, #6 — same agent, sequential edits.
- File overlap: `lib/subscription.ts` touched by #4a and #5 — same agent, sequential edits.
- No database schema changes beyond one new migration (Issue 5).
- No DB RLS changes required — sync retry already handles profile updates.

## Acceptance Criteria
- [ ] Cold launch ≤ 2s from tap to first paint (Issue 1)
- [ ] Offline save works in first 3.5s of app open (Issue 2)
- [ ] Deep link to join goal shows preview + "Join Goal" button (Issue 3a)
- [ ] Biometric unlock preserves navigation state / deep link (Issue 3b)
- [ ] Pro user never sees "subscribe to Pro" on audit screen (Issue 4a)
- [ ] Pull-to-refresh dashboard refreshes AI Whisper for Pro (Issue 4b)
- [ ] Fresh-install free user can send 5 Atlas messages (Issue 5)
- [ ] Post-purchase: Yearly Stash Pro row appears in subs tab within 3s (Issue 6)
- [ ] £500/mo sub → "CUT" verdict with specific advice (Issue 7)
- [ ] Biometric lock can be toggled off in Preferences (Issue 8)
- [ ] Siri Shortcut URL opens Quick Expense Modal from a killed app (Issue 9)
- [ ] Shared goals show quick-add row; layout is clean (Issue 10)
