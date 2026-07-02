# Agent 3 — AI cost reduction (client side)

**Product (one line):** STASH AI — a React Native (Expo) + Supabase money-coach app; all AI goes through the `gemini-proxy` edge function (NOT yours to edit — a separate stream handles the server).
**Your mission:** the client sends bloated payloads and makes redundant entitlement calls. Slim the AI payloads, cap chat history, and de-duplicate subscription checks — pure cost + latency wins with zero feature changes.

## Files you OWN (create/edit only these)
- `app/(tabs)/audit.tsx`
- `lib/gemini_v2.ts`
- `app/assistant/[id].tsx`
- `components/AIWhisper.tsx`
- `components/SubscriptionAuditCard.tsx`
- `lib/subscription.ts`
- `context/CurrencyContext.tsx`

## NEVER touch
- `supabase/functions/**` (gemini-proxy is another stream's; it accepts your slimmer payloads as-is)
- `package.json`, lockfiles, `app/_layout.tsx`, `babel.config.js`
- `app/(tabs)/index.tsx`, `hooks/useDashboardData.ts`, `components/SubscriptionCarousel.tsx`, other dashboard widgets
- `lib/referral.ts`, `lib/analytics.ts`, `lib/serverGrant.ts`, `lib/proFeatures.ts`, `components/onboarding/**`, `app/(tabs)/profile.tsx`
- `lib/voice/**`, `app/solon-call.tsx`

## Tasks (each with evidence lines)

### 1. Slim the `ai_insights` payload — biggest token saving
`app/(tabs)/audit.tsx:148-153` does `select('*, is_one_off')` over 6 months, filters to 30 days client-side; `lib/gemini_v2.ts:342` then passes FULL rows (id, user_id, created_at, every column) into the prompt. Fix in `lib/gemini_v2.ts`'s `generateAIInsights` path: map to exactly `{ merchant: string, amount: number, category: string, date: string }` (date = YYYY-MM-DD) before stringifying. Also narrow the Supabase select in audit.tsx to just the needed columns + the 30-day window server-side (`.gte('created_at', ...)`) instead of fetching 6 months. Verify no other consumer of that fetched array needs the dropped columns (search usages in audit.tsx first; if `is_one_off` or others are used for local display, keep fetching them but still slim what goes to the AI).

### 2. Weekly audit cache (keep pull-to-refresh fresh)
`audit.tsx:177-180`: cache key `strategic_audit_v3` includes a daily bucket → Pro users regenerate daily. Change the bucket to ISO-week, keep `txCount/5` in the key, and keep the explicit refresh path (`forceRefresh` / pull-to-refresh) bypassing the cache. Bump key to `strategic_audit_v4` so stale v3 entries are ignored; keep/extend the existing prune logic (audit.tsx:245-250).

### 3. Cap Atlas chat history
`app/assistant/[id].tsx:1222-1227` loads the ENTIRE conversation (`select('*')`, no limit) and :1485-1496 sends it all as `history` every turn on top of a ~15K-char system prompt. Fix: `.order('created_at', { ascending: false }).limit(40)` then reverse for display (40 keeps the UI scrollback reasonable — if the screen has pagination already, keep display as-is), and slice the `history` actually SENT to the AI to the last 12 turns (tax chat already does `.slice(-8)` — mirror that pattern). Make sure the Gemini `history` array still starts with a `user` role after slicing (Gemini requires it — drop a leading `model` item if the slice lands on one).

### 4. AIWhisper: refresh cooldown + cache prune
`components/AIWhisper.tsx:300-330`: Pro `forceRefetch` uses `Date.now()` nonce cache keys → unlimited fresh Gemini calls and orphaned AsyncStorage entries. Add a 60s cooldown on the refresh button (disabled state + subtle countdown or spinner), and prune old whisper cache keys (mirror audit.tsx:245-250's prune pattern). Also wrap the component in `React.memo` (the dashboard agent is memoizing siblings but is barred from this file).

### 5. Entitlement-check dedup
- `lib/subscription.ts`: add in-flight promise coalescing to `getSubscriptionStatus` — concurrent callers with compatible options share one promise (keyed by `forceSync` flag). Do not change the function's public signature or return shape (18+ call sites).
- `components/SubscriptionAuditCard.tsx:24,137`: it checks entitlement (with `forceSync`) BEFORE its daily cache check — reorder so a cache hit renders instantly with no RC/network call; check entitlement only when regenerating.
- `lib/subscription.ts:206,464,574,620` and `context/CurrencyContext.tsx:85,121`: replace `supabase.auth.getUser()` (network round-trip) with `getSession()` (local) — `hooks/useDashboardData.ts:203-206` documents why this is correct in this codebase; mirror that comment.

## Contracts you rely on (locked — do not change)
- `gemini-proxy` actions and their names (`ai_insights`, `atlas_chat`, `chat`) — payload shapes are flexible JSON; your slimmer `transactions` array is accepted as-is.
- `getSubscriptionStatus` public signature.
- The Pro-402 handling: Pro-gated edge functions return 402 for free users, classified via `lib/functionsErrorInfo.ts` `isProRequiredError` — never `console.error` those.

## Gotchas (project law)
- RevenueCat is the source of truth for Pro; DB `is_pro` lags — don't "fix" anything by reading DB entitlement.
- `lib/subscription.ts:324-329` OR-in of server grants (referral Pro) must keep working — your coalescing must not cache a pre-grant negative across `notifySubscriptionsChanged()`; invalidate in-flight/short caches on that signal (see how `lib/serverGrant.ts`'s 60s cache is invalidated).
- Jest: mock nearest context/lib for expo native imports; Proxy-mock lucide.

## Definition of Done
- Sim: Strategic Audit regenerates correctly from the slim payload (insights show real merchants/amounts); a second open the same week serves cache instantly; pull-to-refresh regenerates.
- A 50-message Atlas conversation sends only the last 12 turns (verify via the request log / debug output).
- SubscriptionAuditCard renders from cache with zero network on second open (verify network log).
- `npx tsc --noEmit` clean; jest green.
- Commits prefixed `perf(ai-cost):`.

## If you need a change to a locked/shared file
STOP and ask the human — especially anything in `supabase/functions/**` (server payload handling is another stream).
