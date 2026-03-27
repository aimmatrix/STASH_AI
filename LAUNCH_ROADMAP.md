# Stash AI — Launch Roadmap

**Goal:** Get from current state → public App Store launch
**Stack:** Expo / React Native · Supabase · Gemini AI · Stripe
**Last updated:** March 2026

---

## Current State Snapshot

| Area | Status |
|------|--------|
| Core app (wallet, pots, goals, budget, AI chat) | ✅ Built |
| Auth (login, signup, biometrics, onboarding) | ✅ Built |
| Code quality fixes (logging, queries, realtime) | ✅ Done |
| API keys secured | ✅ Done |
| Gemini key (client-side risk) | ⚠️ Needs fix |
| Stripe (test mode only) | ⚠️ Needs live keys |
| Crash reporting (Sentry) | ❌ Not configured |
| Privacy Policy / Terms of Service | ❌ Missing |
| App Store listings | ❌ Not started |
| Production database hardening | ❌ Not started |

---

## Phase 1 — Close the Security Gaps
**Timeline: 1–2 days**
**Goal: Nothing that would embarrass you in production**

### 1.1 Move Gemini to a Supabase Edge Function
Your Gemini API key currently ships inside the app bundle — anyone can extract it.
- Create `supabase/functions/chat/index.ts` as a proxy
- Move all three Gemini calls (`getFinancialAdvice`, `generateMonthlyAudit`, `generateStashBudget`) through it
- Update `lib/gemini.ts` and `lib/aiService.ts` to call the Edge Function instead
- The key lives only on Supabase's servers

**I can build this entire Edge Function for you. Just ask.**

### 1.2 Fix Wallet Race Conditions (Atomic RPC)
The wallet read-then-write can corrupt balances with multiple devices.
- Create a Supabase database function `transfer_to_pot(user_id, pot_id, amount)`
- Replace the two-step logic in `lib/wallet.ts` with a single RPC call
- Same for `withdrawFromPot`

**I can write the SQL migration and update `wallet.ts` for you.**

### 1.3 Audit Your Supabase Row Level Security (RLS) Policies
Make sure users can only ever read/write their own data.
- Check every table: `profiles`, `transactions`, `pots`, `goals`, `subscriptions`, `category_budgets`
- Verify RLS is enabled and policies use `auth.uid() = user_id`
- Check the `security_logs` table is write-only for users (no reads)

---

## Phase 2 — Payments & Monetisation
**Timeline: 2–3 days**
**Goal: Real users can actually pay you**

### 2.1 Activate Stripe Live Mode
- Log into your Stripe dashboard → switch to live mode
- Copy the live publishable key (`pk_live_...`) into your `.env`
- Add `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` for production in EAS
- Test the full Pro subscription flow end-to-end with a real card

### 2.2 Set Up Stripe Webhook
Right now there's no webhook to confirm payments server-side. If a user pays but the app crashes, their Pro status won't update.
- Create a Supabase Edge Function `stripe-webhook`
- Handle `checkout.session.completed` and `customer.subscription.deleted`
- Update the `profiles` table (`is_pro`, `stripe_subscription_id`)

### 2.3 Verify the FeatureGate Component
- Test that Pro features are locked for free users
- Test that cancelling a subscription correctly revokes access
- Make sure the 7-day free trial works end-to-end

---

## Phase 3 — Stability & Monitoring
**Timeline: 1–2 days**
**Goal: Know immediately when something breaks in production**

### 3.1 Set Up Sentry
Your `EXPO_PUBLIC_SENTRY_DSN` is empty. You're flying blind in production.
- Create a free Sentry account → new React Native project
- Copy the DSN into your `.env`
- Sentry is already imported in `app/_layout.tsx` — it'll just work

### 3.2 Set Up Supabase Database Backups
- In your Supabase dashboard → Settings → Database → enable Point-in-Time Recovery
- This protects your users' financial data

### 3.3 End-to-End Testing Pass
Go through every critical user journey manually:
- [ ] Sign up → verify email → onboarding → dashboard
- [ ] Add transaction → safe-to-spend updates
- [ ] Move money to pot → withdraw from pot → balance correct
- [ ] Set payday → trigger fires → balance increases
- [ ] Subscribe to Pro → features unlock
- [ ] Cancel Pro → features lock

---

## Phase 4 — App Store Requirements
**Timeline: 2–3 days**
**Goal: Apple and Google don't reject your submission**

### 4.1 Privacy Policy
Both app stores require a privacy policy URL. Your app handles financial data so this is non-negotiable.
- Covers what data you collect (transactions, income, goals)
- How you store it (Supabase in EU/US)
- Whether you share it (you send prompts to Google Gemini — this must be disclosed)
- Host it at a public URL (e.g. `stashai.app/privacy`)

**I can draft this for you.**

### 4.2 Terms of Service
- What the app does, what it doesn't do (not financial advice)
- Subscription terms, cancellation policy
- User responsibilities

**I can draft this for you.**

### 4.3 App Store Assets
For both Apple App Store and Google Play:
- [ ] App icon (1024×1024 PNG, no alpha)
- [ ] Screenshots (at least 3, for iPhone 6.5" and 5.5")
- [ ] Short description (80 chars)
- [ ] Full description (4000 chars)
- [ ] Age rating answers (finance app = 4+)
- [ ] App category: Finance

### 4.4 Production EAS Build Config
Your `eas.json` needs a production profile:
```json
{
  "build": {
    "production": {
      "env": {
        "EXPO_PUBLIC_SUPABASE_URL": "...",
        "EXPO_PUBLIC_SUPABASE_ANON_KEY": "...",
        "EXPO_PUBLIC_GEMINI_API_KEY": "...",
        "EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY": "pk_live_..."
      }
    }
  }
}
```

### 4.5 Deep Link Configuration
Your `stashai://` deep link scheme is used for Stripe callbacks.
- Register the scheme in `app.json`
- Test on a real device that Stripe redirects work

---

## Phase 5 — Beta Launch
**Timeline: 1 week**
**Goal: 20–50 real users, real feedback**

### 5.1 TestFlight (iOS) / Internal Testing (Android)
- Submit a build via EAS: `eas build --platform all --profile production`
- Invite 10–20 people you trust (friends, potential customers)
- Watch Sentry for crashes

### 5.2 Feedback Loop
- Add a simple in-app feedback button (email or Typeform link)
- Watch for: onboarding drop-off, confusing UI, broken flows
- Prioritise fixes based on what you hear

### 5.3 Fix What You Find
Plan for at least one patch release before going fully public.

---

## Phase 6 — Public Launch
**Timeline: 2–3 weeks after beta**
**Goal: Live on the App Store, real growth**

### 6.1 App Store Review Submission
- Apple review typically takes 1–3 days
- Google Play typically takes 1–7 days
- Submit both at the same time

### 6.2 Launch Marketing
- ProductHunt launch
- Reddit (r/UKPersonalFinance, r/personalfinance)
- TikTok / Instagram demo video
- Your network

### 6.3 Post-Launch Monitoring (First 48 Hours)
Watch closely:
- Sentry for crashes
- Supabase for unusual DB load
- Stripe for payment failures
- App Store reviews

---

## Backlog (Post-Launch Features)

These are good ideas but shouldn't block your launch:

| Feature | Why It Matters |
|---------|---------------|
| Bank connection (Open Banking / Plaid) | Auto-import transactions — big value prop |
| Atomic wallet RPC (full fix) | Required at scale, fine for beta |
| Push notification deep links | Better re-engagement |
| Apple Pay / Google Pay for subscriptions | Higher conversion |
| Web dashboard | Power users want desktop |
| Export to CSV improvements | User request likely |
| Dark/light mode toggle | Nice to have |

---

## Recommended Order of Work

```
Week 1:  Phase 1 (Security) + Phase 2 (Payments)
Week 2:  Phase 3 (Monitoring) + Phase 4 (App Store prep)
Week 3:  Phase 5 (Beta — TestFlight)
Week 4:  Fixes from beta feedback
Week 5:  Phase 6 (Public launch)
```

---

## Things I Can Build For You Right Now

| Task | Effort |
|------|--------|
| Gemini Edge Function (Phase 1.1) | ~2 hours |
| Atomic wallet RPC + SQL migration (Phase 1.2) | ~1 hour |
| Stripe webhook Edge Function (Phase 2.2) | ~2 hours |
| Privacy Policy draft (Phase 4.1) | ~30 mins |
| Terms of Service draft (Phase 4.2) | ~30 mins |
| Production EAS build config (Phase 4.4) | ~15 mins |

Just say which one you want to tackle next.
