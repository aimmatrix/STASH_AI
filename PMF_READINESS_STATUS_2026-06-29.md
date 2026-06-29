# PMF-Readiness Build — Status & Founder Actions
**Date:** 2026-06-29 · Companion to [PMF_REPORT_2026-06-29.md](PMF_REPORT_2026-06-29.md). Tracks the build executed against the report's roadmap.

> **Framing:** PMF is earned in-market — this work makes the *product + marketing surfaces* PMF-ready and instruments the read. Nothing here "achieves PMF"; it removes the activation leak, fixes the positioning mismatch, and makes the signal measurable so you can tell when you're getting there.

---

## 1. ✅ LIVE NOW (applied to production this session)

| Item | Where | Notes |
|---|---|---|
| `pmf_survey_responses` table | Supabase `inilmwnucqhxdnznlidt` (migration `20260629000000`) | Additive, RLS insert-only (self rows), `user_id` anonymises (SET NULL) on account deletion. Awaits the in-app survey UI (Wave 2) to populate. |
| PostHog action **141562** "Activated — any core action (PMF)" | PostHog project 156279 | OR of `atlas_message_sent`, `goal_created`, `solon_call_started`, `affordability_check` — the report's activation definition. |
| Insight **"PMF — Activation → Weekly Retention"** ([rslS0Lq0](https://eu.posthog.com/project/156279/insights/rslS0Lq0)) | Pinned to Activation & Retention dashboard 748032 | Watch W4+ for the curve flattening — the core PMF retention signal. |

---

## 2. 🟢 BUILT & READY TO DEPLOY (needs your go-ahead — outward-facing)

| Item | File | Verify / deploy |
|---|---|---|
| **Marketing site reposition** | [marketing-site/index.html](marketing-site/index.html) (+ `img/`, `og-image.png`) | Repositioned to the anti-impulse spine; dead Pricing/Trust/About links replaced with real sections; Solon + affordability sections added; honest social proof; no false voice-exclusivity claims; no hardcoded price/trial. Verified locally (0 `href="#"`, anchors + images resolve, CTAs → id6760971684). **Deploy:** `cd marketing-site && npx vercel --prod` once you approve. |
| **App Store listing copy** | [APP_STORE_LISTING.md](APP_STORE_LISTING.md) | Paste-ready, char-limits verified. Recommended name `Stash AI: Stop Overspending` (27), subtitle `Talks you out of it. Calmly.` (28), new keywords/promo/description/What's-New, 8-frame screenshot plan. **Action:** paste into App Store Connect (metadata-only, no build). |

**Caveat to address before paid spend:** the on-disk demo screenshots used on the site show a wealthy persona (£3–6k watches, "£3,774/day until payday"). Reshoot with a relatable persona before scaling acquisition.

---

## 3. 🟡 CODE-COMPLETE — ships on your next EAS build (JS-only, no native change)

All to the project done-bar (tsc + lint + jest). On-device verification needs an EAS build / `eas update` (Expo Go disables RevenueCat; the live Metro bundles from this `feat/affordability-split-receipt` worktree).

| Workstream | What changed | Key files |
|---|---|---|
| **Session-1 activation aha** | New users are auto-routed (already existed) into the **affordability** check ("Can I afford a £129 pair of trainers this weekend?") instead of a generic budget question → the differentiated Red/Amber/Green verdict + save-plan is now the *first* moment. New `onboarding_affordability_autostart` event. Verdict reads the user's **real** money (honest, un-forced — decision below). | `app/(auth)/onboarding.tsx`, `lib/analytics.ts`, `constants/i18n/supplementalStrings.ts` (×7 langs) |
| **Flagged sample data** | Seeds 3 clearly-labelled **sample subscriptions** at onboarding (billing calendar isn't empty day one; shows a "Sample" tag) and auto-removes them on first real activity. **Balance-safe** — subscriptions have no balance trigger; sample *expense transactions* were deliberately NOT seeded because the INSERT-only balance trigger means deleting them would corrupt the wallet balance. Migration `20260629000001` adds `is_sample` to subscriptions + transactions. | `lib/onboardingSeed.ts` (new), `app/(auth)/onboarding.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/billing.tsx`, `lib/subscriptionDetector.ts` |
| **Activation tracking fix** | `goal_created` and `affordability_check` now call `markActivatedOnce` — previously goal-only and affordability-only users (the wedge users!) weren't counted as activated. | `app/(tabs)/goals/new.tsx`, `app/assistant/[id].tsx` |
| **Paywall after value** | The end-of-onboarding paywall (shown to 64%, converted ~0%) is **deferred** so onboarding hands straight to the aha; the existing value-moment + Atlas-limit paywalls capture the upsell after value. **Reversible** via the `deferOnboardingPaywall` OTA flag (default on). `onComplete()` reached on every path. | `lib/featureFlags.ts`, `components/onboarding/OnboardingFlow.tsx` |
| **Trial A/B instrumentation** | `trial_length` (days) now tagged on `subscription_started` / `free_trial_started` so a 3-vs-7-day trial test is sliceable in PostHog. | `components/ProPaywallModal.tsx`, `app/upgrade.tsx`, `lib/analytics.ts` |
| **Surface Solon** | Prominent dashboard "Call Solon before you splurge" card (registry widget, placed just under Daily insight) + a non-counting first-run touchpoint, attacking the ~1% voice-discovery rate. Routes to the voice call `/solon-call`; `coach_call_tapped` now carries `source: 'dashboard'`. | `lib/dashboardWidgets.ts`, `components/SolonCallCard.tsx`, `app/(tabs)/index.tsx`, `components/FirstWinsCard.tsx` |
| **Measure PMF (in-app)** | Sean-Ellis survey shown once to users activated ≥3 days ago, deferring to all other dashboard modals (never stacks); writes to the table above + PostHog. | `lib/pmfSurvey.ts`, `components/PmfSurveyModal.tsx`, `lib/featureNudges.ts`, `app/(tabs)/index.tsx` |

**Wave-2 verification:** full `tsc --noEmit` clean · eslint clean · **jest 105 suites / 1395 tests passing** (incl. new `pmfSurvey` + `resolveOrder` specs). On-device behaviour still needs an EAS build.

---

## 4. 🔧 FOUNDER ACTIONS (store-side / dashboards — I can't do these)

1. **Deploy the marketing site** — approve, then `npx vercel --prod` (or I can prep the deploy).
2. **Paste the new App Store metadata** into App Store Connect (name/subtitle/keywords/promo/description/What's-New from `APP_STORE_LISTING.md`). Metadata-only — no build needed.
3. **Set up the 3-vs-7-day trial A/B in RevenueCat** — create a 7-day ASC introductory offer on the monthly product, point a treatment offering at it, and run an RC Experiment (control = current 3-day). Client already renders + tags whichever trial RC serves. Scope to **new (never-trialed) users** (Apple intro-offer eligibility is per-Apple-ID).
4. **EAS build + submit** to ship the Wave-2 RN changes (or `eas update` for the JS-only ones).
5. **Get to 15–25+ App Store ratings** (the in-app `review_prompt` already exists; the new aha gives a better moment to ask).
6. **Reshoot the demo screenshots** with a relatable persona before paid spend.

---

## 5. DECISIONS (resolved 2026-06-29) + still-open

**Resolved this session:**
1. **Brand name** → ✅ Keep "Stash AI" for now (reversible; trademark rebrand can redo the listing later).
2. **Affordability seed verdict** → ✅ Honest/un-forced. The verdict reads the user's real money (RED for the tight, GREEN-"you'll still have £X/day" for the flush). Rationale: forcing a wrong "NO" would betray the "honest, never tricks you" wedge — the worst first impression for this exact positioning.
3. **Flagged sample data** → ✅ Built **balance-safe** (sample subscriptions, clearly tagged, auto-removed). Deliberately excluded sample *expense transactions* (balance-trigger integrity) and *obligations* — so the aha verdict stays honest off real data. A richer (verdict-shaping) seed would need `obligations` seeding + a clean balance story; flag if wanted.

**Still open:**
4. **Trial length** — run the 7-day vs 3-day A/B (RevenueCat, action #4.3). The client is already instrumented (`trial_length`); needs your store-side setup.
5. **PMF survey timing** — currently ≥3 days post-activation (Sean-Ellis convention). With ~8 new users/week it'll trickle in; it keeps collecting (not one-shot). Flag if you want it sooner/later.

---

## 6. How to read PMF from here
- **Activation:** watch session-1 → "any core action" climb from ~21% (target 20%+ session-1 activation) and the `onboarding_affordability_autostart → affordability_check` funnel.
- **Retention:** the new pinned insight ([rslS0Lq0](https://eu.posthog.com/project/156279/insights/rslS0Lq0)) — does the activated cohort's curve flatten at W4+?
- **The PMF verdict:** the in-app Sean-Ellis survey — % "very disappointed" ≥ 40% on the activated cohort.
- **Monetization is real but small:** RevenueCat shows **£37 MRR / 6 paid + 1 trial** — genuine external subscribers (they EXCLUDE the founder's comped/sim test accounts). At ~2.7% of registered users that's *at* the freemium median, so willingness-to-pay is proven; the constraint is funnel size + activation, not monetization. The `profiles` DB columns lag — trust RevenueCat. **Watch first-renewal survival** (this is where the 3-vs-7-day trial answer lives).
- **Don't scale paid spend** until: session-1 activation ≥20%, a volume cohort holding ≥20% at W4, organic paying conversions that **survive first renewal**, and Sean-Ellis ≥40%.
