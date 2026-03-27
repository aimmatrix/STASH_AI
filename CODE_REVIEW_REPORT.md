# Stash AI – Apple App Store Compliance Review
**Date:** 2026-03-07
**App:** Stash AI (com.ammadd04.stashai)
**Framework:** Expo / React Native
**Reviewer:** Claude (Cowork)
**Reference:** Apple Developer Program License Agreement (TF9M42S8SS)

---

## Executive Summary

The app is well-architected and professionally coded. However, **one critical violation will cause an immediate App Store rejection**, and several serious issues must be fixed before submission. The most urgent problem is using Stripe for digital subscriptions instead of Apple's required In-App Purchase (StoreKit) system.

---

## 🔴 CRITICAL — Will Cause Rejection

### 1. Digital Subscriptions Use Stripe Instead of Apple IAP
**File:** `components/ProPaywallModal.tsx` (line 75), `supabase/functions/stripe-create-checkout/`

**What's happening:**
The paywall calls `supabase.functions.invoke('stripe-create-checkout')` to open a Stripe Checkout web page via `expo-web-browser`. This routes subscription payments through Stripe, bypassing Apple's payment system entirely.

**The rule (DPLA §3.3.9 / App Store Review Guideline 3.1.1):**
All purchases of digital content, subscriptions, and in-app features *must* use Apple's In-App Purchase API. Apps may not include buttons, links, or other calls-to-action that direct customers to purchasing mechanisms other than IAP.

**Fix required:**
Replace Stripe checkout with Apple's StoreKit via `expo-in-app-purchases` or `react-native-purchases` (RevenueCat is the standard). The Stripe integration can remain for web, but the iOS build must exclusively use IAP for the "Stash Pro" subscription.

---

## 🟠 SERIOUS — Fix Before Submission

### 2. Fake Social Proof Count
**File:** `components/FeatureGate.tsx` (lines 27–28)

```ts
// calculate a fake "people waiting" count if totalWaitlist is 0 (for demo/fallback)
const socialProofCount = totalWaitlist > 0 ? totalWaitlist : 500;
```

When `totalWaitlist` is 0, the UI tells users "Join 500+ others waiting for this feature." This is fabricated data shown to real users.

**The rule (DPLA §3.2(f)):**
You will not engage in any misleading, fraudulent, improper, or dishonest acts or business practices relating to your Covered Products (e.g., consumer misrepresentation, deceptive business practices).

**Fix required:**
Either show the real count (even if 0), show no count at all when data is unavailable, or use a threshold like "Be one of the first." Remove the hardcoded `500` fallback before release.

---

### 3. Privacy Policy and Terms URLs Must Be Live
**File:** `components/ProPaywallModal.tsx` (lines 215–220)

```ts
Linking.openURL('https://stash.app/terms')
Linking.openURL('https://stash.app/privacy')
```

Apple requires a working, accessible privacy policy URL in App Store Connect and in the app before the app can be approved.

**The rule (DPLA §3.3.3(C)):**
You must provide a privacy policy in Your Application, on the App Store, and/or on your website that clearly describes what data you collect, how you use it, and with whom you share it.

**Fix required:**
Ensure `https://stash.app/privacy` and `https://stash.app/terms` are live and accurate before submission. Add the privacy policy URL to App Store Connect.

---

### 4. Supabase Anon Key in App Bundle
**File:** `.env` → embedded via `EXPO_PUBLIC_*` at build time

```
EXPO_PUBLIC_SUPABASE_URL=https://inilmwnucqhxdnznlidt.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...
```

`EXPO_PUBLIC_*` variables are baked into the app bundle and readable by anyone who unpacks the binary. While the Supabase anon key is designed to be public, it only stays safe if RLS policies are correctly enforced.

**Fix required:**
Audit every Supabase table to confirm RLS is enabled and policies prevent users from reading or writing data belonging to other users. Run `supabase inspect db unused-indexes` and verify RLS status for `profiles`, `transactions`, `subscriptions`, `wallets`, and `security_logs` tables.

---

## 🟡 WARNINGS — Should Fix Before Launch

### 5. Calendar Permission Must Match Actual Use
**File:** `app.json`

```json
"NSCalendarsUsageDescription": "Stash AI analyzes your finance calendar to provide smarter budget insights."
```

Apple verifies permission usage descriptions match actual app behavior. If the calendar feature is incomplete or optional, Apple may reject the app or ask you to remove the permission.

**Fix recommended:**
If calendar data is only used in the Billing Calendar screen, request the permission at the point of use (not at startup). Consider lazy permission requests to avoid Apple flagging unused permissions.

---

### 6. `Manage Subscription` Must Link to Apple Subscriptions After IAP Migration
**File:** `components/ProPaywallModal.tsx` (lines 100–118)

Currently opens the Stripe Customer Portal. After migrating to Apple IAP, this must link to Apple's subscription management:

```ts
Linking.openURL('https://apps.apple.com/account/subscriptions');
```

Apple requires apps with subscriptions to provide a clear way for users to manage or cancel them through Apple's system (Guideline 3.1.2).

---

### 7. Financial App — Regional Regulatory Compliance
This app handles bank connections, wallet balances, and financial goal tracking. Depending on your target regions, additional regulatory requirements may apply (FCA/PSD2 in the UK/EU, CFPB in the US).

**The rule (DPLA §3.3.2):**
You will fulfill any applicable regulatory requirements, including full compliance with all applicable laws related to the marketing, sale and distribution of your Application.

**Fix recommended:**
Confirm whether the app requires FCA registration or similar approvals in your launch regions before public release.

---

## ✅ PASSING — What You're Doing Right

- **Documented APIs only** — No private/undocumented iOS APIs detected.
- **Gemini AI calls are server-side** — All AI calls route through the `gemini-proxy` Supabase Edge Function; no API keys are exposed client-side.
- **Notifications handled correctly** — Permissions are requested lazily, not forced on first launch.
- **Face ID usage description is accurate** — `NSFaceIDUsageDescription` is clear and matches actual biometric use.
- **Auth session handling is robust** — `AuthContext.tsx` handles token expiry and invalid refresh tokens gracefully.
- **Idempotent billing logic** — `processSubscriptionBilling()` checks for existing transactions to prevent double-charging.
- **No illegal executable code downloading** — Complies with DPLA §3.3.1(B).
- **Encryption declaration set** — `ITSAppUsesNonExemptEncryption: false` is correctly declared in `app.json` (required for App Store submission).
- **`.env` is git-ignored** — Sensitive keys are not committed to source control.

---

## Priority Action Plan

| Priority | Issue | Effort |
|----------|-------|--------|
| 🔴 P0 | Replace Stripe with Apple IAP (RevenueCat recommended) | High (~3–5 days) |
| 🟠 P1 | Remove fake 500 social proof fallback in `FeatureGate.tsx` | Low (10 min) |
| 🟠 P1 | Ensure `stash.app/privacy` and `/terms` URLs are live | Medium |
| 🟠 P1 | Audit and lock down Supabase RLS policies | Medium |
| 🟡 P2 | Update `Manage Subscription` to Apple URL after IAP migration | Low |
| 🟡 P2 | Move calendar permission to point-of-use | Low |
| 🟡 P3 | Review regulatory compliance for UK/EU/US regions | Medium |

---

*Review based on Apple Developer Program License Agreement §3.2, §3.3.1–3.3.9 and App Store Review Guidelines 2025/2026.*

---

---

## Overall Summary

Stash AI is a well-structured React Native/Expo personal finance app with Supabase backend, Gemini AI integration, and Stripe billing. The codebase shows solid product thinking with good UX patterns (haptics, animations, real-time updates). However, there are several **critical security issues** and important correctness/performance concerns that should be addressed before production launch.

---

## 🔴 CRITICAL — Security

### 1. Hardcoded API Keys in Source Code (`lib/supabase.ts`, lines 5–6)

The Supabase URL and anon key are hardcoded directly in `lib/supabase.ts` instead of reading from environment variables:

```ts
const supabaseUrl = 'https://inilmwnucqhxdnznlidt.supabase.co';
const supabaseAnonKey = 'eyJhbG...';
```

The `.env` file correctly defines `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, but they're not used.

**Fix:** Replace hardcoded values with `process.env.EXPO_PUBLIC_SUPABASE_URL!` and `process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!` respectively.

---

### 2. Gemini API Key Exposed Client-Side (`lib/gemini.ts`, `lib/aiService.ts`)

The Gemini API key (`EXPO_PUBLIC_GEMINI_API_KEY`) is shipped to every client device via `EXPO_PUBLIC_*` prefix. This key can be extracted from the app bundle and abused for unlimited API calls at your expense.

**Fix:** Route Gemini calls through a Supabase Edge Function or backend proxy. The API key should live server-side only.

---

### 3. Stripe Publishable Key in `.env` — Low Risk but Review

The Stripe publishable key (`pk_test_*`) is in `.env`. Publishable keys are designed to be client-side, so this is acceptable. However, ensure you **never** add `STRIPE_SECRET_KEY` to any `EXPO_PUBLIC_*` variable.

---

### 4. Debug Logging of Credentials (`lib/supabase.ts`, lines 17–18)

```ts
console.log('Supabase Initialized with URL:', supabaseUrl);
console.log('Supabase Key:', supabaseAnonKey.substring(0, 10) + '...');
```

Even partial key logging is a security smell. These logs ship in production builds and will appear in device console logs, crash reporters, etc.

**Fix:** Remove both `console.log` statements, or guard them with `if (__DEV__)`.

---

### 5. `.env` File Committed to Git

The `.env` file containing all API keys exists in the repo and is tracked (it shows in `git status`). While `.gitignore` lists `.env`, the file was already committed before the gitignore rule was added.

**Fix:** Run `git rm --cached .env` to untrack it, then commit that change. Rotate all keys since they're in git history.

---

### 6. Excessive `console.log` with User Data Throughout Codebase

Files like `AuthContext.tsx` (line 124–133), `useDashboardData.ts` (lines 99, 105, 241), and many lib files log sensitive financial data in production. Example:

```ts
console.log('DEBUG: Dashboard Profile:', profile);
console.log('Attempting verify signUp for:', email);
```

**Fix:** Wrap all debug logs in `if (__DEV__)` guards, or use a logging utility that's disabled in production.

---

## 🟠 HIGH — Correctness

### 7. Race Condition in Wallet Operations (`lib/wallet.ts`)

`moveMoneyToPot` and `withdrawFromPot` use a read-then-write pattern without any locking or transactions:

```ts
const currentWallet = await getManualWalletBalance(userId);  // READ
// ... time passes ...
const { error } = await setWalletBalance(userId, newWalletBalance);  // WRITE
```

If two operations run concurrently (e.g., two devices logged into the same account), money can be created or destroyed.

**Fix:** Use a Supabase database function (RPC) with `SELECT ... FOR UPDATE` or an atomic `UPDATE profiles SET manual_wallet_balance = manual_wallet_balance - $amount WHERE manual_wallet_balance >= $amount`.

---

### 8. Race Condition in Subscription Billing (`lib/subscriptionBilling.ts`)

The idempotency check (lines 89–97) and the billing insert (line 110) aren't atomic. Two app instances opening simultaneously could both pass the idempotency check before either inserts.

**Fix:** Use a Supabase RPC or unique constraint on `(user_id, merchant, amount, billing_date)` to prevent double billing.

---

### 9. Realtime Channel Missing User Filter (`hooks/useDashboardData.ts`, line 351)

```ts
.on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, ...)
```

This listens to ALL transactions across ALL users, not just the current user. Every transaction by any user triggers a full dashboard refetch.

**Fix:** Add a filter: `filter: \`user_id=eq.${user.id}\`` (the AI Whisper channel in `index.tsx` does this correctly — copy that pattern).

---

### 10. Unsafe Type Casting Throughout (`useDashboardData.ts`)

Extensive use of `(profile as any)?.monthly_income` bypasses TypeScript safety. If column names change in Supabase, these will silently return `undefined` instead of erroring at compile time.

**Fix:** Define a proper `Profile` interface and type the Supabase query responses.

---

## 🟡 MEDIUM — Performance

### 11. Dashboard Makes 8+ Sequential Network Requests

`useDashboardData.ts` fetches profile, category budgets, pots, goals, transactions, and subscription totals sequentially. Each `await` blocks the next.

**Fix:** Use `Promise.all()` for independent queries:

```ts
const [profileResult, potsResult, transactionsResult, ...] = await Promise.all([
  supabase.from('profiles').select(...),
  supabase.from('pots').select(...),
  supabase.from('transactions').select(...),
  ...
]);
```

This could cut dashboard load time by 50–70%.

---

### 12. Unbounded Transaction Fetch on Wallet Balance Sync (`useDashboardData.ts`, line 117)

```ts
const { data: allTxData } = await supabase
    .from('transactions')
    .select('amount')
    .eq('user_id', user.id);
```

This fetches ALL transactions for a user with no limit. For long-term users, this could be thousands of rows.

**Fix:** This one-time sync is a reasonable migration pattern, but add a `.limit(10000)` safety cap.

---

### 13. AI Context Sends Full Financial Data to Gemini (`lib/gemini.ts`)

The `userContext` string containing all user financial data is sent to Google's Gemini API on every chat message. This is both a performance concern (large payloads) and a privacy concern.

**Fix:** Consider what data is strictly necessary per message. Implement data minimization — only send relevant context for the specific question being asked.

---

## 🟢 LOW — Maintainability

### 14. Duplicate Gemini Initialization (`lib/gemini.ts` vs `lib/aiService.ts`)

Both files independently create `GoogleGenerativeAI` instances. This duplicates configuration and makes it easy for them to drift.

**Fix:** Create a single `getGeminiClient()` utility that both files import.

---

### 15. Style Duplication Across Auth Screens

`login.tsx` and `signup.tsx` have nearly identical `StyleSheet` definitions (~90 lines each). Changes to the auth design require updating both files.

**Fix:** Extract shared auth styles into a `styles/auth.ts` module.

---

### 16. Dashboard Screen is 1165 Lines

`app/(tabs)/index.tsx` is extremely large with 20+ state variables, multiple effects, and inline styles. This makes it hard to reason about, test, and modify.

**Fix:** Extract logical sections into custom hooks (`useSubscriptionDetection`, `useOverspendWarning`, etc.) and sub-components.

---

### 17. Missing Error Boundary Granularity

The app has a top-level `ErrorBoundary`, which is good. But if the dashboard crashes, the entire app shows an error screen. Consider adding screen-level error boundaries.

---

### 18. `any` Types Used Extensively

Multiple files use `any` (e.g., `getFinancialAdvice(history: any[], ...)`, transaction handling in `useDashboardData`). This defeats TypeScript's purpose.

**Fix:** Define proper interfaces for all data structures.

---

## ✅ Positive Observations

- **Auth flow is solid** — Protected routes, onboarding flow, email verification, biometric vault, and session refresh token handling are well implemented.
- **Kill switch pattern** (`lib/security.ts`) is well-designed with proper audit logging and graceful failure handling.
- **Subscription detection** is clever — analyzing transaction patterns to auto-detect recurring payments.
- **Idempotency** in billing and payday processing prevents double-charges.
- **Accessibility** — Good use of `accessible`, `accessibilityRole`, and `accessibilityLabel` throughout the UI.
- **Haptic feedback** on key actions enhances the native feel.
- **Real-time updates** via Supabase channels keep the UI responsive.
- **Rollback logic** in wallet operations (lines 122–124 of `wallet.ts`) is a nice touch.
- **Error states** with retry buttons in the dashboard show thoughtful UX.
- **`.gitignore`** is comprehensive for an Expo project.

---

## Priority Action Items

| Priority | Issue | Effort |
|----------|-------|--------|
| 🔴 P0 | Remove hardcoded keys from `supabase.ts`, use env vars | 5 min |
| 🔴 P0 | Run `git rm --cached .env` and rotate all keys | 30 min |
| 🔴 P0 | Move Gemini API key server-side (Edge Function) | 2–4 hrs |
| 🔴 P0 | Remove/guard debug `console.log` statements | 30 min |
| 🟠 P1 | Fix wallet race conditions (Supabase RPC) | 2–3 hrs |
| 🟠 P1 | Add user filter to dashboard realtime channel | 5 min |
| 🟠 P1 | Fix subscription billing race condition | 1–2 hrs |
| 🟡 P2 | Parallelize dashboard queries with Promise.all | 1 hr |
| 🟡 P2 | Add proper TypeScript interfaces | 2–3 hrs |
| 🟢 P3 | Refactor dashboard into smaller components | 3–4 hrs |
| 🟢 P3 | Extract shared auth styles | 30 min |
| 🟢 P3 | Consolidate Gemini client initialization | 15 min |

---

## Dimension Ratings

| Dimension | Rating | Notes |
|-----------|--------|-------|
| **Security** | ⚠️ 4/10 | Hardcoded keys, client-side API secrets, credential logging |
| **Performance** | 6/10 | Sequential queries, unbounded fetches, but real-time is good |
| **Correctness** | 6/10 | Race conditions in financial ops, but good idempotency patterns |
| **Maintainability** | 7/10 | Clear structure, good naming, but large files and `any` types |
