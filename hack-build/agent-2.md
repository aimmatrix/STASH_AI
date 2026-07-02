# Agent 2 — Dashboard performance

**Product (one line):** STASH AI — a React Native (Expo, RN 0.81 Fabric) + Supabase money-coach app, live on the iOS App Store.
**Your mission:** the home dashboard refires ~10 Supabase queries on EVERY tab focus, has a serial fetch waterfall, ~10 unmemoized widgets re-rendered by every modal toggle, and 4 realtime channels on one table. Make tab-switching instant and the dashboard render cheap — with zero visual or behavioral regressions.

## Files you OWN (create/edit only these)
- `app/(tabs)/index.tsx`
- `hooks/useDashboardData.ts`
- `app/(tabs)/obligations.tsx`
- `components/SubscriptionCarousel.tsx`
- `components/BalanceHeader.tsx`, `components/CategoryBudgetProgress.tsx`, `components/MonthlyReviewCardNew.tsx`, `components/DebtSummaryCard.tsx`, `components/HabitChangeCard.tsx`, `components/BudgetRebalanceCard.tsx`, `components/SolonFlagsCard.tsx`, `components/FirstWinsCard.tsx`, `components/SolonCallCard.tsx`, `components/MoneyProfileTile.tsx`

## NEVER touch
- `components/AIWhisper.tsx` (another agent owns it — do NOT memo-wrap or edit it)
- `package.json`, lockfiles, `app/_layout.tsx`, `babel.config.js`
- `lib/gemini_v2.ts`, `lib/subscription.ts`, `app/(tabs)/audit.tsx`, `app/assistant/[id].tsx`, `components/SubscriptionAuditCard.tsx`, `context/**`
- `lib/referral.ts`, `lib/analytics.ts`, `components/onboarding/**`, `app/(tabs)/profile.tsx`
- `lib/voice/**`, `app/solon-call.tsx`, `supabase/**`

## Tasks (each with the evidence line)

### 1. Staleness-gate the focus refetch — HIGHEST impact
`app/(tabs)/index.tsx:974-1033`: `useFocusEffect` calls `refetch()` + `refetchGoals()` + `refetchFeed()` unconditionally on every focus. Add a `lastFetchedAt` ref (set inside `useDashboardData.fetchData` on success and exposed from the hook); skip the focus refetch when data is fresher than 90s. IMPORTANT: the realtime channel (`hooks/useDashboardData.ts:868`) remains the freshness mechanism for data changes — do not weaken it. Keep pull-to-refresh and post-mutation refetches unconditional (they pass a `force` flag). Apply the same 90s gate to the per-focus `fetchPendingReviewCount` (index.tsx:717) and `fetchCardAlerts` (index.tsx:776-780).

### 2. Fix the fetch waterfall
`hooks/useDashboardData.ts:223-362`: the profile query is awaited before a Promise.all of 8 queries, and a `walletBalance === 0` branch inserts 2 more serial queries + an update before the batch (lines 265-298). Restructure: start the profile-independent queries (pots, category_budgets, goals, bank_accounts, recent-12 feed) concurrently with the profile fetch; only the pay-cycle-windowed transactions query waits on the profile. Gate the $0-wallet one-time sync behind a per-user AsyncStorage flag (`wallet_synced:{userId}`) so it runs at most once per install. Preserve all existing result shapes — this hook feeds the whole dashboard.

### 3. Memoize the widget stack
`app/(tabs)/index.tsx` is 3,198 lines with ~30 useState hooks; `renderDashboardWidget` (index.tsx:1417-1613) recreates all widget props every render. Wrap the 10 owned widget components above in `React.memo` (BalanceHeader/SubscriptionCarousel/SplitBillCard already are). Hoist inline callbacks in index.tsx to `useCallback` — notably `onEditWallet={() => setWalletModalVisible(true)}` (index.tsx:1667) which defeats BalanceHeader's memo — and keep `safeToSpendPages` referentially stable via `useMemo`. Do NOT restructure component logic; memo + stable props only. Verify each memo'd component doesn't rely on parent re-renders for internal updates (check for prop-derived state).

### 4. Merge the realtime channels
Four channels: `dashboard-transactions` (useDashboardData.ts:868), `review-queue-count-<uid>` (index.tsx:722), `transactions-ai-whisper` (index.tsx:932), `card-alerts` (index.tsx:785). Create ONE shared transactions channel in `useDashboardData` that exposes a subscribe API (or emits via a small event emitter) and have the review-count and whisper-refetch consumers in index.tsx register callbacks. Keep the existing 400ms debounce. Keep `card-alerts` separate ONLY if it's on a different table; if it listens to transactions too, merge it. Cleanup on unmount must stay correct.

### 5. Skeletons for async tiles
`index.tsx:1398-1413`: `cashflowTileEl`/`netWorthTileEl` go from `null` to full tiles when their edge functions resolve, shifting the layout. When the widget is in `visibleOrder` and data is pending (Pro users), render a fixed-height skeleton matching the tile dimensions (reuse `HomeSkeleton`'s shimmer pattern).

### 6. SubscriptionCarousel: stop the key-remount
`index.tsx:1877`: `key={'sub-carousel-' + subRefreshKey}` throws away the 1,764-line component's state per transaction add. The component already accepts `onUpdate`; add a `refetchToken` prop (or an imperative ref `refetch()`) that triggers an internal data refresh, and remove the key bump.

### 7. obligations.tsx virtualization
`app/(tabs)/obligations.tsx:492`: FlatList with `scrollEnabled={false}` inside a ScrollView disables windowing. Restructure to a single FlatList with `ListHeaderComponent`/`ListFooterComponent`.

### 8. Small cleanups in your files
- Move `daysUntil` + offline-fallback JSX out of render body (index.tsx:1280-1292, 1140-1211).
- Consolidate the duplicated weekly-recap pending-flag logic (index.tsx:402-417 vs 419-440) if trivially safe.
- Batch the ~8 `AsyncStorage.getItem` mount reads in index.tsx into one `AsyncStorage.multiGet`.

## Gotchas (project law)
- RN 0.81 iOS Fabric: border/flex/overflow quirks; import Pressable from `components/Pressable.tsx`.
- Nested horizontal ScrollViews need bare `directionalLockEnabled` — don't remove where present.
- transactions inserts MUST keep `type` ('expense'/'income') — you shouldn't touch inserts, but don't break any.
- Hero buttons render AFTER BalanceHeader — preserve widget order semantics of `dashboard_layout`.
- Jest: mock nearest context/lib for expo native imports; Proxy-mock lucide.

## Definition of Done
- Sim: Home → Chat → Home within 90s does NOT refire the query batch (verify via network/log); pull-to-refresh still works; adding a transaction still updates balance, feed, review count, and carousel.
- Toggling any modal on Home no longer re-renders the widget stack (verify with React DevTools highlight or a render counter in dev).
- `npx tsc --noEmit` clean; jest green.
- Commits prefixed `perf(dashboard):`.

## If you need a change to a locked/shared file
STOP and ask the human. Especially: do not touch `components/AIWhisper.tsx` even though it's a dashboard widget — another agent owns it.
