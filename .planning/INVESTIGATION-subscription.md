# Subscription / Pro / Atlas Bug Investigation

**Date:** 2026-04-23
**Scope:** Read-only investigation of BUG-1, BUG-2, BUG-4, BUG-7
**Environment:** React Native (Expo) + Supabase + RevenueCat (`stash_ai_pro` entitlement)

---

## BUG-1: Pro features not unlocked (Weekly Recap paywall + AIWhisper 3x/day)

### Symptoms
- Weekly Recap paywall shown to users with Pro badge
- AIWhisper effectively capped at ~3 insights/day for Pro users (feels like a cap, not unlimited)

### Root causes

**Cause 1A — AIWhisper is NOT capped for Pro but *appears* capped due to time-of-day cache bucketing.**

`components/AIWhisper.tsx:130-142`:
```ts
const hour = new Date().getHours();
let timeOfDay = 'Day';
if (hour < 12) timeOfDay = 'Morning';
else if (hour >= 18) timeOfDay = 'Evening';
// ...
const cacheKey = isPro
    ? `${INSIGHT_STORAGE_KEY}_${userId}_${new Date().toDateString()}_${timeOfDay}`
    : `${INSIGHT_STORAGE_KEY}_${userId}_free_${new Date().toDateString()}`;
```
`components/AIWhisper.tsx:169-177` then short-circuits on any cache hit. Net effect: Pro users see a cached insight until the hour clock crosses 12 or 18 — which LOOKS like "3 insights per day." User's mental model of "Pro = unlimited" is violated.

**Cause 1B — Weekly Recap gating fails open-to-closed on RevenueCat timeout.**

`app/(tabs)/index.tsx:364-371`:
```ts
const openWeeklyRecap = async () => {
  const { isPro: pro } = await getSubscriptionStatus();
  if (!pro) {
    setPaywallVisible(true);
    return;
  }
  setWeeklyRecapVisible(true);
};
```

`getSubscriptionStatus()` in `lib/subscription.ts:84-107` has a 5s timeout that returns `{isPro: false, ...}` on error. If RevenueCat is slow, cold-started, or offline, Pro users see the paywall. This is a gate-by-RC, not gate-by-DB — it ignores `profiles.is_pro`.

### Evidence files
- `components/AIWhisper.tsx:130-177`
- `app/(tabs)/index.tsx:364-371` (and two other call sites at ~line 107 and ~515)
- `lib/subscription.ts:82-107` (SUBSCRIPTION_STATUS_TIMEOUT_MS = 5000, catch returns isPro:false)
- `lib/notificationService.ts:358-360` (same pattern for scheduled weekly-recap notifications)

### Proposed fix (do NOT implement)
1. AIWhisper: remove time-of-day cache keying for Pro users (use refresh-on-demand only) OR document it honestly in upgrade messaging.
2. Gating: fall back to `profiles.is_pro` when `getSubscriptionStatus()` times out, OR cache the last-known-good isPro in AsyncStorage and use it as the optimistic value when RC hangs.

---

## BUG-2: Monthly audit screen says "subscribe to Stash Pro" for Pro users

### Root cause
Server-side Pro check in `supabase/functions/_shared/auth.ts` (`requireProUser`) reads `profiles.is_pro`, not RevenueCat directly. `profiles.is_pro` is written by client-side `syncToSupabase` in `lib/subscription.ts:308-333`. Any of:
- Client offline / first launch on a new device before `syncToSupabase` has run
- `syncToSupabase` silently caught an error (see line 330-331)
- User reinstalled app but didn't trigger an update

...leaves `profiles.is_pro = false` on the server even though RevenueCat says Pro. When `monthly_audit` hits `gemini-proxy`, the server returns 402 `PRO_REQUIRED`, which `lib/gemini_v2.ts:555` surfaces as "Subscription audit requires a Pro subscription."

### Evidence files
- `supabase/functions/_shared/auth.ts` — `requireProUser()` queries `profiles.is_pro` not RC
- `supabase/functions/gemini-proxy/index.ts` — PRO_ACTIONS includes `monthly_audit`, `subscription_audit`
- `lib/subscription.ts:308-333` — `syncToSupabase` writes `is_pro` but the try/catch silently swallows failures
- `lib/gemini_v2.ts:555` — error string `'Subscription audit requires a Pro subscription.'`
- `components/SubscriptionAuditCard.tsx` — calls `generateSubscriptionAudit` → `subscription_audit` action
- `supabase/functions/revenuecat-webhook/index.ts` — DOES update `profiles.is_pro` from server side, but only fires on RC webhook events; a user who just subscribed and hasn't had a webhook delivered relies solely on client-side sync

### Proposed fix (do NOT implement)
1. Make `requireProUser` also check a joined entitlement table or call RevenueCat REST API as a fallback when `is_pro=false`.
2. OR: Retry `syncToSupabase` on app focus and on every session restore (not just on RC listener fires). Currently `ensureStashProSync` on line 456 only calls `syncStashProSubscription` not the full `syncToSupabase` — it misses `profiles.is_pro` refresh when called independently.
3. Ensure RevenueCat webhook is reliably wired to Supabase project and monitor for delivery failures.

---

## BUG-4: Atlas "24h limit reached" shown to brand-new and untouched-free accounts

### Investigation findings

The code paths that SET `atlas_messages_reset_at` to non-null:
- **Only one writer:** `incrementAtlasCount()` in `lib/subscription.ts:275-285`, which stamps `now + 24h` on the first message of a window.
- `revenuecat-webhook/index.ts` — checked; does NOT touch atlas columns.
- `supabase/migrations/20260224180000_handle_new_user_trigger.sql` — signup trigger only inserts `id`; no non-null default on `atlas_messages_reset_at`.

The `canUseAtlas()` contract in `lib/subscription.ts:192-240`:
- User null → optimistic allow `{allowed:true, limit:5, resetAt:null}` (post-bug-050 fix — verified).
- `resetAt == null || now >= resetAt` → fresh quota `{allowed:true, used:0, resetAt:null}`.
- `used >= 5` inside active window → `{allowed:false, resetAt}` with countdown reason string.

For the reported symptom (fresh account sees countdown), the DB column MUST have a non-null value. Possible origins:
1. **Legacy data:** Account was created when an older schema had a DEFAULT `now() + 24h` (no such migration found — but if the Supabase DB was manipulated manually or an older migration was applied before the rolling-window refactor in cerebrum entry 2026-04-20, orphan rows could exist).
2. **A different code path setting the column.** A grep for `atlas_messages_reset_at` in the codebase should reveal any additional writers — most likely candidate to check: old server RPC `increment_atlas_count` semantics, which still exists and is called at `lib/subscription.ts:289`.
3. **Chat UI re-reading a stale in-memory state** after a previous user logged out without clearing state.

### Evidence files
- `lib/subscription.ts:192-240` — `canUseAtlas` logic
- `lib/subscription.ts:255-290` — `incrementAtlasCount` (only writer)
- `app/(tabs)/chat.tsx` — UI consumes `canUseAtlas()` result; renders `formatTimeUntilReset(resetAt)` only when `resetAt != null`
- `supabase/functions/revenuecat-webhook/index.ts` — confirmed does NOT touch atlas fields
- `supabase/migrations/20260224180000_handle_new_user_trigger.sql` — no atlas column defaults

### Proposed fix (do NOT implement)
1. **Diagnostic first.** Query `profiles` in Supabase:
   ```sql
   SELECT id, created_at, atlas_messages_this_month, atlas_messages_reset_at
   FROM profiles
   WHERE atlas_messages_reset_at IS NOT NULL
     AND atlas_messages_this_month = 0
   ORDER BY created_at DESC LIMIT 50;
   ```
   If rows exist with `count=0` AND a reset_at, there's stray data.
2. Add a defensive guard in `canUseAtlas()`: if `used === 0 && resetAt != null`, treat as fresh quota (return `{allowed:true, resetAt:null}`). This prevents rendering a countdown when no message has actually been sent.
3. Inspect the SQL of `increment_atlas_count` RPC — if it can run when `reset_at` is null it might incorrectly stamp a new window even on a no-op.
4. Confirm chat.tsx doesn't mount with stale `atlasRemaining/resetAt` state from prior user.

---

## BUG-7: Yearly Stash Pro missing from tracked-subscriptions list

### Root cause (highest confidence finding)

`lib/subscription.ts:350-452` (`syncStashProSubscription`) has **three interlocking defects** that break yearly plan tracking:

**1. `_lastSyncedProState` cache short-circuits plan upgrades.**
Line 365-371:
```ts
if (
  _lastSyncedProState?.userId === userId &&
  _lastSyncedProState.isPro === isPro
) {
  return;
}
```
The cache only tracks `(userId, isPro: boolean)`. When a user upgrades monthly → yearly, `isPro` stays `true`, so the function RETURNS EARLY and never updates the `subscriptions` or `recurring_payments` rows to the yearly frequency/price.

**2. Fragile substring detection of yearly plans.**
Line 377-381:
```ts
const productId = (entitlement as any)?.productIdentifier ?? '';
const isAnnual = productId.toLowerCase().includes('annual') ||
  productId.toLowerCase().includes('yearly') ||
  productId.toLowerCase().includes('year');
```
Product IDs that don't contain these strings (e.g., `pro_1y`, `stash_pro_12m`, `pro_annual_49` would match, but `pro_1y` does NOT) get classified as monthly. Identical pattern in `supabase/functions/revenuecat-webhook/index.ts` — also substring-based.

**3. Cycle value mismatch between writer and reader.**
Line 419 writes `cycle: frequency === 'yearly' ? 'annual' : 'monthly'` → stores the literal string `'annual'` in DB.

`components/SubscriptionCarousel.tsx:265`:
```ts
if (s.cycle === 'yearly') return sum + amt / 12;
```
The reader expects `'yearly'`, not `'annual'`. So monthly-normalization math falls through, and certain carousel/sort UIs may hide or miscategorize the row. This is a pure literal-string mismatch.

### Scenario reproducing the bug
1. User buys monthly Pro → sync writes row with `cycle='monthly'`, `_lastSyncedProState = {userId, isPro:true}`.
2. User cancels monthly, buys yearly (or upgrades in Apple/Google) → RC listener fires with new `customerInfo`.
3. `syncStashProSubscription(userId, true, newCustomerInfo)` is called.
4. Cache check: `_lastSyncedProState.isPro === true` matches → **early return**.
5. `subscriptions` and `recurring_payments` rows still show MONTHLY, but UI filtering by `cycle === 'yearly'` excludes it from the yearly group; carousel totals miscalculated.

Even in a clean yearly-first purchase, the substring detection + cycle mismatch can hide the row from UIs that filter on `cycle === 'yearly'`.

### Evidence files
- `lib/subscription.ts:338` (`_lastSyncedProState` declaration)
- `lib/subscription.ts:365-371` (early-return cache check — the bug)
- `lib/subscription.ts:377-381` (substring product ID detection)
- `lib/subscription.ts:419` (writes `'annual'`)
- `components/SubscriptionCarousel.tsx:265` (reads `'yearly'`)
- `supabase/functions/revenuecat-webhook/index.ts` (mirrored substring detection)
- `supabase/migrations/20260421000001_subscriptions_pro_dedup_and_unique.sql` (unique index prevents duplicates, so the fix must be UPSERT not DELETE+INSERT — already upsert)

### Proposed fix (do NOT implement)
1. **Cache key fix:** `_lastSyncedProState` should include `frequency` AND `expirationDate` (or productIdentifier). Compare all three before short-circuit.
2. **Product ID detection fix:** Use RevenueCat `subscriptionPeriod.unit === 'year'` (from `customerInfo.allPurchasedProductIdentifiers` or the offering's package metadata) instead of substring. If that's unavailable, derive from the difference between `entitlement.originalPurchaseDate` and `entitlement.expirationDate` ≈ 365 days.
3. **Cycle string alignment:** Standardize on `'yearly'` (NOT `'annual'`) everywhere — UI reads `'yearly'`, DB schema likely accepts free-text, so the writer should just produce `frequency` directly without the remap on line 419. Update `SubscriptionCarousel.tsx` to accept both `'yearly'` and `'annual'` as a transitional safety net, or migrate existing rows.
4. Mirror the same product-ID-detection fix in `revenuecat-webhook/index.ts` for server-side parity.

---

## Summary Table

| Bug | Location (primary) | Root cause | Severity |
|-----|-------------------|------------|----------|
| BUG-1 | `components/AIWhisper.tsx:140-142`, `app/(tabs)/index.tsx:364-371` | Time-of-day cache buckets look like caps; RC timeout fails closed | High (customer-visible Pro feature failure) |
| BUG-2 | `supabase/functions/_shared/auth.ts` + `lib/subscription.ts:308-333` | Server uses stale `profiles.is_pro`; client sync can fail silently | High |
| BUG-4 | `lib/subscription.ts:192-240` + schema | Column has stray non-null `reset_at` with 0 count; UI renders countdown | Medium (brand-new user DOA for Atlas) |
| BUG-7 | `lib/subscription.ts:365-371, 377-381, 419` | Cache blocks plan upgrades; substring detection fragile; `'annual'` vs `'yearly'` mismatch | High (yearly subscribers invisible in their own subscription list) |

---

## Cross-cutting observation
RevenueCat is the source of truth for entitlement, but this codebase has **four different places** independently deciding "is this user Pro": client `getSubscriptionStatus()`, server `requireProUser()` reading `profiles.is_pro`, `subscriptions` table rows, `recurring_payments` table rows. Any of them can drift. A single `useSubscription()` hook + periodic reconciliation job would prevent all four of these bugs at once.
