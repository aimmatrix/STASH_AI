# Snappy UX — Skeletons, Persistent Cache, Optimistic Updates (Phase 1)

**Date:** 2026-05-13
**Status:** Approved (user delegated remaining choices)
**Scope:** Phase 1 — 5 screens + 3 mutations. Phase 2 backlog at end.

## Goal

Three perceived-speed improvements:
1. Replace `ActivityIndicator` with screen-shape-matching skeleton loaders on top screens.
2. Persist the existing in-memory caches to AsyncStorage so warm data survives app restart.
3. Add optimistic updates to the three highest-leverage mutations.

## Constraints

- No new native dependencies (use existing `@react-native-async-storage/async-storage`)
- Reuse the pulse animation from `components/SkeletonCarousel.tsx`
- Use `Alert.alert` for rollback notifications (no toast library exists)
- Hooks pattern (`useCashflowSummary`, `useCardInsights`, `useNetWorth`) is the existing prior art — extend it, don't replace it

## Architecture

### 1. Skeleton primitive — `components/Skeleton.tsx`

Base block plus two convenience exports:

```ts
<Skeleton width={120} height={16} radius={4} />
<SkeletonText lines={3} />
<SkeletonCircle size={40} />
```

- Pulses opacity 0.3 → 0.7 → 0.3 over 1.6s (matches `SkeletonCarousel`)
- Dark theme colors: `#1A1A1A` / `#161616`
- `useNativeDriver: true`
- Single shared animation instance per mounted screen (one `Animated.Value` from the parent skeleton screen, passed via context) so we don't spawn N animations per N blocks

### 2. Persistent cache — `lib/cache/persistentCache.ts`

```ts
type CacheEntry<T> = { data: T; timestamp: number };

getCache<T>(key: string, ttlMs: number): { data: T; isStale: boolean } | null;
setCache<T>(key: string, data: T): void;          // memory sync, AsyncStorage fire-and-forget
hydrateCache<T>(key: string): Promise<T | null>;  // async read of AsyncStorage on cold start
invalidate(keyPrefix: string): Promise<void>;     // wipes memory + AsyncStorage matching prefix
```

- Two layers: in-memory `Map` (sync read) + AsyncStorage (survives app kill)
- All keys prefixed `swr:v1:<userId>:<feature>:<params>`
- Schema version `v1` baked in — bump to invalidate after breaking changes
- On read: if memory has it, return sync. If not, return null; caller can call `hydrateCache` to async-warm memory from AsyncStorage on app boot

### 3. Generic SWR hook — `hooks/useSWRQuery.ts`

```ts
useSWRQuery<TArgs, TData>({
    key: string,                     // cache key (already namespaced by caller)
    ttlMs: number,
    fetcher: () => Promise<TData>,
    enabled: boolean,                // false when not logged in
}): {
    data: TData | null,
    isStale: boolean,
    isRefreshing: boolean,
    error: string | null,
    refetch: () => Promise<void>,
}
```

Behavior:
1. Mount: sync read from memory cache. If hit, render immediately with `data`.
2. If no memory hit OR cache age > ttlMs: trigger background fetch, set `isRefreshing: true`.
3. On success: update cache, set `data`, clear `isRefreshing`.
4. On error: preserve `data`, set `error`, clear `isRefreshing`. (Matches existing prior-art behavior.)
5. Active-key guard prevents stale fetches from overwriting state after arg change.
6. `refetch()` always hits the network.

### 4. Optimistic mutation helper — `lib/optimistic.ts`

```ts
optimisticMutate<TData>({
    cacheKeys: string[],                    // caches to patch and roll back
    patch: (current: TData | null) => TData,
    serverCall: () => Promise<unknown>,
    onError?: (err: Error) => void,         // defaults to Alert.alert
}): Promise<{ ok: true } | { ok: false; error: Error }>;
```

- Snapshots each cache key before patching
- Patches each cache synchronously (UI updates immediately)
- Runs `serverCall`
- On success: leaves patch in place, caller is responsible for triggering revalidation (usually free via the SWR hook on next focus)
- On failure: restores all snapshots, calls `onError` (defaults to `Alert.alert('Couldn't save', ...)`)

## Cache TTL Table

| Feature | TTL |
|---|---|
| Dashboard / Home tiles | 5 min |
| Cashflow summary | 5 min |
| Spending | 5 min |
| Goals list + detail | 10 min |
| Profile data | 10 min |
| Card insights, Net Worth | 5 min (existing) |
| Chat context | 60 s (existing) |

## Per-Screen Skeleton Layouts

Each is its own file in `components/skeletons/`, mirroring the real screen JSX with `Skeleton` blocks in place of content.

| Screen | Skeleton component | Mirrors |
|---|---|---|
| `app/(tabs)/index.tsx` | `HomeSkeleton` | Greeting + balance card + 3 stat tiles + 5 transaction rows |
| `app/cashflow.tsx` | `CashflowSkeleton` | Header amount + bar-chart placeholder + 6 category rows |
| `app/(tabs)/spending.tsx` | `SpendingSkeleton` | Total tile + 4 category rows + 8 transaction rows |
| `app/(tabs)/profile.tsx` | `ProfileSkeleton` | Avatar + 3 lines + 6 settings rows |
| `app/(tabs)/goals/index.tsx` | `GoalsListSkeleton` | 3 goal cards |
| `app/(tabs)/goals/[id].tsx` | `GoalDetailSkeleton` | Header + progress ring placeholder + 4 contributor rows |

Skeletons render only on **true cold load** (no cached data). Stale-while-revalidate: warm cache renders real UI instantly while background refetch runs.

## Optimistic Mutations

### Quick expense add (`components/QuickExpenseModal.tsx`)
- Patch: spending cache + recent-transactions cache → append new expense with `pending: true`
- Close modal instantly
- On failure: rollback both caches, `Alert.alert`, reopen modal with form prefilled

### Quick subscription add (`components/QuickSubscriptionModal.tsx`)
- Patch: subscriptions cache + cashflow cache (subscription affects monthly outflow)
- Close modal instantly
- On failure: rollback, `Alert.alert`, reopen modal

### Debt payment log (`components/EditDebtModal.tsx` or the debt-payment sheet)
- Patch: debts cache (decrement `currentBalance`) + payment-history cache (append payment)
- Close sheet instantly
- If new balance ≤ 0: fire existing payoff/confetti flow optimistically too
- On failure: rollback balance + payment history + suppress confetti if it fired + `Alert.alert`

## Logout / Cache Invalidation

On logout, call `invalidate('swr:v1:<userId>:')` to wipe everything for that user. Memory cache cleared sync, AsyncStorage cleanup is fire-and-forget.

## Files Touched

**New:**
- `components/Skeleton.tsx`
- `components/skeletons/HomeSkeleton.tsx`
- `components/skeletons/CashflowSkeleton.tsx`
- `components/skeletons/SpendingSkeleton.tsx`
- `components/skeletons/ProfileSkeleton.tsx`
- `components/skeletons/GoalsListSkeleton.tsx`
- `components/skeletons/GoalDetailSkeleton.tsx`
- `lib/cache/persistentCache.ts`
- `lib/optimistic.ts`
- `hooks/useSWRQuery.ts`
- `__tests__/persistentCache.test.ts`
- `__tests__/optimistic.test.ts`
- `__tests__/useSWRQuery.test.ts`

**Edited:**
- `hooks/useCashflowSummary.ts` (wrap useSWRQuery)
- `hooks/useNetWorth.ts` (wrap useSWRQuery)
- `hooks/useCardInsights.ts` (wrap useSWRQuery)
- `hooks/useChatContext.ts` (use persistent cache, keep 60s TTL)
- `app/(tabs)/index.tsx` (skeleton + SWR)
- `app/cashflow.tsx` (skeleton + SWR)
- `app/(tabs)/spending.tsx` (skeleton + SWR)
- `app/(tabs)/profile.tsx` (skeleton + SWR)
- `app/(tabs)/goals/index.tsx` (skeleton + SWR)
- `app/(tabs)/goals/[id].tsx` (skeleton + SWR)
- `components/QuickExpenseModal.tsx` (optimisticMutate)
- `components/QuickSubscriptionModal.tsx` (optimisticMutate)
- `components/EditDebtModal.tsx` (optimisticMutate)
- `context/AuthContext.tsx` (invalidate on logout)

## Testing

- `persistentCache`: set/get/TTL/namespace/wipe with fake timers and mock AsyncStorage
- `optimisticMutate`: success path, error rollback, multi-cache snapshot integrity
- `useSWRQuery`: cold load, stale-while-revalidate, refetch, logout invalidation
- Existing tests for `useCashflowSummary`, `useNetWorth`, `useCardInsights` continue to pass after refactor

## Out of Scope (Phase 2)

- Net Worth / Credit Card / Bank Account / Chat / Connected Accounts screens
- Edit and delete optimistic
- Retry queue for failed mutations
- Prefetch-on-tab-press
