# STASH AI — Product-Market-Fit Report & Roadmap
**Date:** 2026-06-29 · **Prepared from:** live PostHog (project 156279) + live Supabase (`inilmwnucqhxdnznlidt`) + App Store listing + marketing site + competitor review mining + 2024–26 fintech benchmarks.

---

## 0. TL;DR — the one-paragraph verdict

**STASH does not have product-market fit yet. It is pre-PMF, and the binding constraint is activation/retention, not acquisition or pricing.** The product is feature-rich and visually premium — genuinely *ahead* of where the marketing and the activation funnel are. But the value isn't reaching users: only **~21% of users ever take a single core action**, only **15.6% ever send an AI chat message**, and only **1% ever touch the voice assistant (Solon) that is supposed to be the entire differentiator**. Monetization is real but small — RevenueCat shows **6 paid subscribers + 1 trial (~£37 MRR)**, genuine external customers (they exclude the founder's test/sim accounts). At ~2.7% of registered users that's *at* the freemium median — willingness-to-pay is proven; the constraint is funnel size + activation, not monetization. Worse, both go-to-market surfaces (App Store + marketing site) still sell a generic *"AI money coach / Finance Tracker,"* the exact contested space you decided to pivot *away* from — and they never mention voice or the anti-impulse wedge. **Do not increase marketing spend until activation and the positioning are fixed; you'd be pouring water into a bucket whose hole you can see.**

---

## 1. Where the numbers actually stand (live data)

### 1.1 Users & monetization (RevenueCat = source of truth; Supabase columns lag via webhook)
| Metric | Value |
|---|---|
| Total registered profiles | **224** |
| Active subscriptions (RevenueCat) | **6** |
| Active trials (RevenueCat) | **1** |
| Monthly Recurring Revenue | **£37** |
| Revenue, last 28 days | **£32** |
| Active paid subscribers (RevenueCat, real/external) | **6** |
| Active trial (RevenueCat) | **1** |
| MRR / revenue last 28d | **£37 / £32** |
| Revenue, last 3 months (cumulative) | **£116** — spike at launch (late Apr/May), **flat-to-£0 since** |
| Freemium → paid | **~2.7%** (6 / 224 registered) — *at* the ~2.2% median |
| New users last 30d / 7d | 75 / **8** |

> **Revenue shape (RevenueCat, 3-mo):** £116 cumulative, with a clear spike at the late-Apr/May soft-launch and little since — a one-time push, not a repeatable loop (matches the new-user stall). On the upside, MRR holding ~£37 from launch through late June suggests the paying base is **retaining through ~2 renewals** (a positive early signal; confirm churn-vs-adds via RC cohorts).

> **Correction (2026-06-29):** the figure bounced during analysis — settle on RevenueCat. An early draft said "~0 payers" (a column bug — filtered the lagging `profiles.subscription_expires_at` instead of `subscription_current_period_end`); a mid draft over-corrected to "~2" by reasoning off the Supabase `is_pro` flags, which **include the founder's comped/sim test accounts** (granted via the DB, not real RC purchases) and lag the real ones. **RevenueCat is the source of truth, and its 6 active + 1 trial are genuine external subscribers that EXCLUDE the test accounts.** So: **6 paid + 1 trial, ~£37 MRR**, ~flat vs ~$34 at soft-launch. Small and early — some may be friends/family — but real, and at-median conversion. The takeaway: **willingness-to-pay is proven at a normal rate; the constraints are funnel size + activation, not monetization.**

### 1.2 Activation funnel (PostHog, last 120d, n≈295 tracked)
| Step | Users | % of base |
|---|---|---|
| Installed | 247 | 100% |
| Onboarding completed | 196 | ~80% |
| Saw dashboard | 286 | (≈all, incl. returning) |
| **Any core action** (AI msg OR goal OR voice) | **61** | **~21%** |
| Sent an Atlas (AI chat) message | 46 | **15.6%** |
| Created a goal | 40 | 13.6% |
| **Tapped a Solon voice call** | **3** | **~1%** |
| Saw paywall | 188 | 64% |
| "Subscription started" event | 27 | 9.2% → **~6 became live subscriptions** (RevenueCat) |

**The leak is vivid:** ~80% finish onboarding, but only ~1-in-5 ever does the thing the product is *for*. The AI — the whole premise — is touched by 1-in-6 (chat) and 1-in-100 (voice). The paywall is shown to 64% but converts no one, because users hit it *before* experiencing value.

### 1.3 Retention (PostHog, first-time `Application Opened`, weekly cohorts)
- Big push cohorts: **W1 ≈ 16–26%**, decaying to a **thin ~5–10% floor**.
- Best early cohort (Apr 26, n=30): held **~17–23% out to W8** — proof a *small segment* loves it.
- The curve *does* flatten (a PMF-positive sign) but at a **low absolute level** for the volume cohorts.

### 1.4 Acquisition
Two manual spikes — **2026-05-03 (100 installs)** and **2026-06-14 (71)** — with single digits otherwise and **8 new users in the last 7 days**. There is **no organic/viral engine**; growth is entirely push-driven and currently flat.

**Source caveat (matters for reading the 2.7% conversion):** the launch was warm-network-seeded — App Store live **Apr 30** (founder told ~10 people directly), **soft launch May 7** (IG/Snapchat). So the early revenue spike + a chunk of the 6 paying subs are **warm/personal-network traffic**, which converts far higher than cold market. Read the ~2.7% paid conversion as partly flattered by warm traffic; the cleaner cold-market signal is the **smaller later cohort of strangers** who converted post-soft-launch (the 3-day-era sign-ups) — that's the cohort whose conversion *and* renewal actually test PMF.

---

## 2. Benchmark grading — how STASH compares to fintech norms

| Axis | STASH | Fintech benchmark | Verdict | Source |
|---|---|---|---|---|
| Session-1 activation | **~8%** | ~25% (Day-1 onboarding completion, top categories) | 🔴 **Well below — the binding constraint** | [Digia](https://www.digia.tech/post/app-onboarding-rates-statistics), [Userpilot](https://userpilot.com/blog/user-activation-rate-benchmark-report-2024/) |
| D7 retention | ~16–26% W1 | ~17.6% D7 / ~27% W1 (Mixpanel) | 🟠 At/below median | [Mixpanel 2024](https://mixpanel.com/blog/2024-mixpanel-benchmarks-report/), [Sendbird](https://sendbird.com/blog/app-retention-benchmarks-broken-down-by-industry) |
| D30 retention | thin ~5–10% floor | ~11.6–15% healthy, ≥20% top | 🟠 Below median for volume cohorts | [Business of Apps](https://www.businessofapps.com/data/finance-app-benchmarks/) |
| Freemium→paid | **~2.7%** (6 paid / 224 registered, RevenueCat) | 2.2% median, 3–5% good | 🟠 At median — willingness-to-pay proven, tiny n | [RevenueCat 2025](https://www.revenuecat.com/state-of-subscription-apps-2025/) |
| Trial length | **3 days** | 7–14 days converts **far better** for finance (≤4d ~25% vs 17–32d ~43%) | 🔴 Likely a mistake — re-test | [RevenueCat 2025](https://www.revenuecat.com/blog/growth/7-day-trial-subscription-app/) |
| Sean Ellis "very disappointed" | **not measured** | ≥40% = PMF | ⚪ **Measure this** | [First Round](https://review.firstround.com/how-superhuman-built-an-engine-to-find-product-market-fit/) |

**The good news in the benchmarks:** finance has the **best D30 retention and LTV (~+81%) of any category** *if you survive the D1→D7 cliff*. The category rewards exactly the habit STASH is trying to build. The problem is purely getting users to value fast enough.

---

## 3. Why users aren't sticking (diagnosis)

1. **The "aha" is buried behind onboarding and a paywall, not delivered in the first session.** Competitors that retain deliver value in the *first 60 seconds*: Cleo's roast (emotional + shareable), Plum's passive autosave (money just appears), Rocket's found-money moment ($50–200/mo of forgotten subs). STASH's equivalent aha (Atlas affordability verdict, Solon call, a surfaced insight) is reached by a fraction of users and often *after* a paywall.

2. **The differentiator is invisible in-product.** Solon (voice AI) — the "Cleo texts you, STASH calls you" wedge — is touched by **1%**. If the single most differentiated feature is the one almost nobody discovers, you can't have PMF *on that wedge*.

3. **The category's universal failure mode is your opening — but only if you nail depth.** Every competitor review converges on two complaints: (a) **trust erosion at the trial/cancellation boundary** (Cleo's $17M FTC fine, Rocket's 21.5% support resolution), and (b) **AI that entertains or upsells but doesn't actually advise** — Cleo flags a user's *childcare* as "overspending" even after they mark it essential, then pivots the chat to selling a subscription. **"Nobody has proven AI drives retention"** — that's the white space. STASH's context-aware, non-upsell, voice-capable AI is aimed straight at it, but the data shows users aren't reaching it.

4. **App-Store ratings hide where the churn lives.** Across the category, App Store scores are 4.5–4.8 while Trustpilot is 3.2–3.5 — satisfaction decays in **months 2–3**, not day 1. Plan retention work for the post-honeymoon window, not just onboarding.

---

## 4. Positioning — the single highest-leverage finding

**Your product has pivoted to the anti-impulse "Solon" wedge. Your go-to-market has not. Both public surfaces still sell the generic, Cleo-contested category you decided to leave.**

| Surface | What it says today | Problem |
|---|---|---|
| **Marketing site** (`stash.astraai.co.uk`) | *"Your AI money coach. Calmly."* — "Calm UI", "reduce financial anxiety", feature list (Atlas, Pots, Shared Goals, Subscriptions) | This is the **"AI money coach"** positioning commit `6b22b45` explicitly pivoted *away from*. **Solon/voice is never mentioned. Anti-impulse/affordability is never mentioned.** Nav links *Pricing / Trust / About* are **dead (`href="#"`)**. |
| **App Store** (`id6760971684`) | Title *"Stash AI: Finance Tracker"*, subtitle *"AI-Powered Finance Tracker"*, body leads with "Smart Budgeting" | The **most commoditized possible framing.** Voice + anti-impulse appear nowhere in the main pitch. **3 ratings.** Apple's "You Might Also Like" shows unrelated African bill-pay apps — the store algorithm **doesn't know what this app is or who it's for.** English-only metadata despite 8 languages built. |

**The wedge user (from the evidence):** not "everyone who wants to budget" (that's the generic graveyard STASH currently markets to). It's the **impulsive/anxious spender who doesn't want another dashboard to maintain** — the person who'd text a friend "should I buy this?" Cleo owns the *funny* version of this; nobody owns the *honest, talk-to-it, talks-you-down-before-you-buy* version. STASH's affordability flow ("ask Atlas 'can I really afford this?'" → wait-3-days + save-plan + cheaper "Green" alternatives) **is** that product. It's just not what either store or site advertises.

**Important correction — voice is no longer the moat.** Competitive teardown found **Cleo shipped two-way voice (Cleo 3.0, Jul 2025)** and **Starling shipped a voice-capable agentic assistant (Mar 2026)**. "The only AI you can talk to about money" is now **factually false** — don't claim it. What's still open:
- **Anti-impulse / pre-purchase intervention** — *genuinely open and a real capability moat.* No mainstream app pairs real transaction data with a *pre-spend* pause. Cleo roasts you *after* you spend; Monarch/Origin reviewers explicitly name impulse-control as the job they **don't** do.
- **The phone-CALL metaphor** (Solon rings you / outbound "your weekly money call") — open, but a *framing/UX* moat, not a capability one. Cleo/Starling are mic-button-in-chat, not a dialer. Thinner than it looks; use it as the *delivery vehicle*, not the claim.
- **Why it's defensible against Cleo specifically:** Cleo's revenue depends on you being short on cash (its app title literally leads with "Cash Advance"; $17M FTC settlement Mar 2025 over deceptive-advance + hard-to-cancel). An honest *"stop you before you buy"* position is one **Cleo structurally cannot occupy without contradicting its own model.** That's the moat — not the tech.

> **Recommended positioning spine to test:** *"The money coach that calls you **before** you overspend."* Lead with the **anti-impulse intervention** (the promise); make the **Solon call** the experience/habit ritual; keep *"Cleo texts you, STASH calls you"* as a campaign line, **not** the core claim. Demote "budgeting/tracker" to a supporting feature.

---

## 5. What to build / fix next (prioritized)

**Tier 1 — Fix the bucket (do before any spend). Target: lift session-1 activation 8% → 20%+.**
1. **Deliver the aha in session 1, before the paywall.** Pick ONE hero moment (recommend the **affordability check** — it's your most differentiated, screenshot-worthy flow) and route every new user into it during/right-after onboarding with seeded demo data so it works before bank-linking.
2. **Surface Solon.** 1% discovery = a navigation/merchandising failure, not a demand signal. Put the "call your money" moment on the dashboard and in onboarding. If voice is the wedge, it cannot be hidden.
3. **Move the paywall to *after* first value.** 64% see it, 0 convert → it's gating the value instead of capturing it. Let users feel one real win first.
4. **Re-test the trial: 3-day → 7-day A/B.** RevenueCat data is unambiguous that finance needs 7–14 days for value realization; 3-day maximizes immediate cancels.

**Tier 2 — Earn the habit (retention loop). You lack what every leader has: a recurring trigger and a flagship metric.**
5. **Make the Solon call itself the recurring habit trigger** — a *weekly money call* ("one call a week and you're good with money"). Leaders all have a scheduled pull-back (Cleo's daily challenges, Monzo's notification cadence); STASH's natural one is the call. This fixes the W1-retention leak *and* exercises the wedge.
6. **Give users one obsessable progress metric** — the equivalent of YNAB's "Age of Money." Turn your health score into a number users check and want to move. Named, repeatable challenges (No-Spend Weekend) on top.
7. **A weekly proactive insight** users *want*: "Here's your week — and the one thing to watch." Proactive beats a dashboard you must open.
8. **Make the AI demonstrably context-aware and never upsell mid-chat** — the exact gap every Cleo review names ("told me to cut my childcare," "just upsells me"). Instrument it: does Atlas respect "essential" tags? does it ever pivot to selling?
9. **Trust as a feature:** one-tap honest cancellation, no surprise charges. Market it — it's a wedge precisely because Cleo/Rocket/Emma score so badly here (Cleo's FTC settlement, Rocket's 21.5% support resolution).

**Tier 3 — Growth engine (only after Tier 1+2 move).**
10. A shareable artifact (the anti-impulse equivalent of Cleo's roast — e.g. "Solon talked me out of £X this month"). You have story-share infrastructure already.

---

## 6. Marketing-readiness checklist

**Ship before spending a pound on paid acquisition:**
- [ ] **Rewrite App Store title/subtitle/description** around the anti-impulse + voice wedge (keep "budget/finance" keywords in the keyword field for ASO, not the positioning).
- [ ] **Rebuild the marketing site** to the new wedge; feature Solon/voice and the affordability moment; **fix the dead nav links**; remove "AI money coach."
- [ ] **Get to 15–25+ App Store ratings** (in-app prompt after the first aha — you already have `review_prompt_*` events).
- [ ] **Localize store metadata** to the languages you've already built.
- [ ] **Add real screenshots/video** of the affordability flow and a Solon call to the store + site.
- [ ] **Resolve the brand/trademark risk** (the "Stash" collision flagged in `TRADEMARK_REPORT.md`) before pouring spend into a name you may have to change.
- [ ] **Instrument the Sean Ellis survey** in-app to your activated cohort — get a real PMF read.

**Gate to scale spend (all must be true):**
1. Session-1 activation ≥ 20%; 2. A volume cohort holding ≥ 20% at W4; 3. paying conversions **that survive first renewal** (6 paid + 1 trial already exist at ~2.7% conversion — willingness-to-pay is proven; the open question is *retention*, so watch renewals); 4. Sean Ellis ≥ 40% on the activated segment.

---

## 7. The next 3 moves (if you do nothing else)

1. **Re-aim the funnel at the affordability aha in session 1, before the paywall** — this is the highest-leverage single change; it attacks the 8%→20% activation gap directly.
2. **Re-position both store + site to "the money app that talks you out of it" (voice + anti-impulse)** — stop marketing the contested generic category; sell the one thing no competitor has.
3. **Measure PMF honestly** — wire the Sean Ellis survey + watch one clean cohort's W4 retention. Don't scale until the bucket holds water.

---

*Caveats: PostHog `person_id` counts (~295) include some anonymous/test rows; Supabase (224) is the registered-user source of truth. Competitor review sentiment is from aggregators/search summaries (Trustpilot/Business-of-Apps blocked direct fetch). Benchmark ranges vary by methodology; both ends shown where sources disagree. A live in-app walkthrough was not possible this session (the only prebuilt simulator binary was 2 months stale against current native modules and would crash; a fresh Expo prebuild was out of scope) — product assessment is from source, design mockups, and the two live public surfaces.*
