# STASH AI — 90-Day Growth Plan

**Goal:** 1,000 downloads · 500 active users · >20% of users paying — in 90 days, ~£3,000 ad budget, iOS-first, hybrid paywall A/B.
**Date:** 2026-06-13 · **Owner:** Ammad · **Grounded in:** live PostHog (project 156279), RevenueCat, codebase audit, 2025–26 channel/CAC benchmarks.

---

## 0. The honest verdict (read this first)

The three targets are **not equally hard, and they're sequenced**. Two of them are retention problems wearing different hats.

| Target | Verdict | Why |
|---|---|---|
| **1,000 downloads** | ✅ Reachable | A spend + content problem. £3k + organic + a content engine gets you there (base case ~765–865, optimistic ~1,050+). |
| **500 active (MAU @ day 90)** | ⚠️ Stretchy | Requires **D7 retention ≥ ~28–30%** vs the fintech benchmark of ~17.6%. Won or lost on activation, not ads. |
| **20% of *downloads* paying (~200)** | ❌ Not bankable | That's ~7x the best freemium apps on earth. Nobody hits it. Stop quoting this number. |
| **20% of *active* paying (~100)** | ✅ Achievable | Only under the **trial-on-install (hard-paywall) arm** — and partly a denominator effect (a hard paywall shrinks the active base). Realistic, defensible. |

**Reframe the goal to "20% of active users paying."** It's the only reading that's physically reachable, and it's a real, fundable headline.

### The one fact that governs everything

> **90% of your users never reach the product's "aha," and ~61–68% never come back after week 1.**

Live data: 99% of users hit the dashboard, but only **~10–22% ever send a single AI message** — the biggest cliff in the whole funnel. Those who *do* reach the AI send 5.4 messages each (they slam into the free cap). The product engages — **almost nobody reaches it.** Meanwhile new subscriptions have stopped (0 in 17 days) and acquisition has flatlined to ~8 installs/week, WAU down ~80% off the launch spike.

**Implication:** pouring £3k into ads right now buys a *bigger leaky bucket*. The first ~3 weeks are spent fixing activation/retention in the app — **then** we open the taps. The app work isn't separate from marketing; it's the precondition for it.

---

## 1. Strategy in one line

> **Make "talk to your AI money team" unavoidable in the first 60 seconds; bring users back on Day 1 with a habit loop; let the differentiator (Solon — the AI you *call* to talk yourself out of a splurge) be felt for free; then buy high-intent installs and let the paywall A/B settle the 20%.**

### The wedge (positioning)

**"Every other money app pings you *after* you've overspent. Solon is the one you *call before* you splurge — and he talks you out of it."**

Your defensible triangle, owned by no competitor:
- **Solon — AI *voice/phone-call* UX.** Cleo, Emma, Monarch, YNAB are all text/dashboard. An AI you *call to talk yourself out of the buy* — before you tap, not after — is a category-of-one demo and inherently shareable.
- **Shared group goals + group chat.** Everyone else is single-player (Monarch does households, not friend groups). This is the money-you-split-with-friends layer — and a built-in viral loop (you *must* invite others).
- **Strategic Audit score (0–100) + PDF private-banking statement.** A scored ring and a banker-grade export = a tangible, screenshottable, paywall-worthy artifact.

Multi-region tax / i18n / Arabic-RTL is a **land-expansion** asset — keep it in reserve, lead with voice + group.

---

## 2. The binding constraint (the one number)

**Week-1 (D7) retention, driven by activation depth.** If this isn't fixed, every other number collapses.

- **For 500 active:** at the fintech D7 benchmark (17.6%), 1,000 downloads → only ~176 retained → MAU ~300–350, **missing 500**. You need **D7 ≥ 28–30%**.
- **For payers:** trial→paid and free→paid both gate on activation. A user who never reached "aha" converts at ~0%, not 22%.
- **Target:** drive **D7 retention to ≥30%** and **session-1 activation (reached Solon/Atlas on a *real* number) to ≥45%**.

Glue metric to watch above all else: **D7 retention × weekly downloads.** Downloads only count if they survive week 1.

---

## 3. The 90-day plan — 3 phases

> **Spend ramps *after* the activation gate clears (~Week 3). Don't buy installs into a leaky bucket.**

### Phase 0 — Weeks 1–3 · "Fix the bucket" · spend ≈ £150

**App (the whole ballgame — see §4):**
- Ship the **AI-aha-on-first-load** (auto-drop new users into an Atlas/Whisper insight about *their own* numbers) — product fixes #1 + #2.
- **Fix activation instrumentation** (#3): `markActivatedOnce` on first Atlas msg + first Solon call; fire the missing `trial_started` / `atlas_limit_reached` / Solon events. *You're currently flying blind on trials and Solon.*
- **Ungate the weekly "Your money this week" report** for free users + reword the daily push from chore → value (#4). Add a **daily-insight streak** (#5).
- **Give every new user one free Solon call in week 1** (#7) — the headline promise, currently 100% Pro-locked.
- Stand up the **referral loop with attribution** (#6): `referred_by` on profiles, capture from the existing `stashai://add-friend/{username}` deep link, dual-sided "both get 14 days Pro."

**Marketing / ops:**
- Start the **TikTok cadence** (4–6/wk, cross-post to Reels) — founder-face + UGC, ride the hooks in §5.
- **Wire OneSignal server-side push + the email lifecycle sequence** (§6). This is where 3% → 20% is actually won.
- **ASO refresh** (§5d): lead title/subtitle on the **anti-impulse** angle ("spend less / budget / split bills") — drop the contested **"AI money coach"** value-prop (Cleo + Grab/Stash own it); keep "money coach" only as a long-tail *search keyword* to bid on, never as your tagline. **Never "stash" as a generic** (trademark).
- **Android in parallel, £0:** push the 12-tester opt-in (`play.google.com/apps/testing/com.ammadd04.stashai`) so the production track unlocks by ~Week 3–4.
- **Re-pull true numbers from RevenueCat** (active subs, trial→paid, the paywall A/B) — PostHog can't see them.

**Exit gate:** D7 ≥ 25% and session-1 activation ≥ 40% on the *new* cohort before scaling spend. If not, hold paid and keep fixing.

### Phase 1 — Weeks 4–8 · "Defend + buy intent" · spend ≈ £1,650

| Line | Budget | Expected installs |
|---|---|---|
| Apple Search Ads — generic discovery ("ai budget", "money coach", "split bills app") | £700 | ~80–160 |
| Apple Search Ads — brand defence ("stash ai" + variants) | £250 | ~120–250 (near-100% incremental) |
| UK money micro-influencers (4–6 × £50–£200, gifted Pro + affiliate code) | £500 | ~150–500 (the unit that can pop) |
| Content/UGC production top-up | £200 | feeds all organic |

- Run the **hybrid paywall A/B** (soft-freemium vs trial-on-install) — but only now that activation is fixed, so the comparison is fair. Measure against the **active** denominator.
- Keep TikTok/Reels cadence; double posting on whatever hook over-indexes.

### Phase 2 — Weeks 9–13 · "Scale the winner" · spend ≈ £1,200

| Line | Budget | Expected installs |
|---|---|---|
| Double down on the single best Phase-1 paid channel (ASA generic *or* a winning creator) | £700 | ~100–250 |
| **TikTok Spark Ads** — boost your 1–2 best *organic* videos (only after a hook proves organically) | £400 | ~150–400 @ £1–£3 CPI |
| Referral reward float (double-sided payouts) | £100 | viral multiplier |

- Lock the winning paywall arm from the A/B; kill the loser.
- If Android testers cleared, mirror the winning iOS creative to Google Play (description is fully indexed — write it keyword-dense).

---

## 4. App roadmap (product track)

Real funnel (PostHog, last ~45d): dashboard_viewed 185 → onboarding_completed 125 (~96%, **not** the leak) → returned W1 49/125 = **39% (≈61% never return)** → `atlas_message_sent` ~10–22% (**the aha cliff**) → paywall_viewed 128 → subscription_started 11 (**~8.6% of paywall views — paywall is healthy**).

| # | Change | Lever | Impact | Effort | Files |
|---|---|---|---|---|---|
| 1 | **Auto-trigger "Atlas read your money" on first dashboard load** — auto-expand AIWhisper + 1-tap "Ask Atlas about this" pre-seeded with a real insight | activation | AI-reach ~10% → 50%+ | M | `app/(tabs)/index.tsx`, `components/AIWhisper.tsx`, `app/assistant/[id].tsx` |
| 2 | **Deliver the aha inside onboarding** — replace static budget reveal with a 1-line Atlas verdict on their numbers + CTA into chat | activation, monetisation | Every completer hits a wow before closing the app | M | `components/onboarding/OnboardingFlow.tsx:808`, `lib/aiService.ts` |
| 3 | **Fix activation instrumentation** — `markActivatedOnce('atlas_message' / 'solon_call')`; add `trial_started`, `atlas_limit_reached`, Solon events | measurement | Unblocks every retention/A-B read | S | `app/assistant/[id].tsx`, `app/solon-call.tsx`, `lib/analytics.ts` |
| 4 | **Ungate weekly "Your money this week" report** for free users; reword daily push to value | retention | Hands the best habit hook to the 95% | S | `lib/notificationService.ts:412` (drop `if(!isPro)return`), `:318` |
| 5 | **Daily AI-insight streak** — "Day 3 🔥 money streak, come back tomorrow" + D1/D2/D3 push | retention | Targets the 61% one-and-done | M | `components/AIWhisper.tsx`, `lib/notificationService.ts`, `lib/reviewPrompt.ts` |
| 6 | **Real referral loop + attribution** — `referred_by` + invite code, capture from deep links, dual-sided 14-day Pro | virality, monetisation | Turns $0 IG/Snap into a compounding loop | L | `lib/shareProfile.ts`, `lib/storyShare.ts`, `app/add-friend/`, migration + RC promo |
| 7 | **One free Solon call in week 1** + make caps visible/celebratory ("3 of 5 free chats today"), not walls | monetisation, activation | The headline promise gets felt → paywall intent | M | `lib/proFeatures.ts`, `lib/subscription.ts:335`, `app/solon-call.tsx`, `gemini-proxy` |
| 8 | **Soft paywall variant at a value-moment** — fire right after a great AI answer / free Solon call ("Want this every day?"); feed the A/B | monetisation | Warmer trigger → more starts | S | `components/ProPaywallModal.tsx`, `app/assistant/[id].tsx` |
| 9 | **Trial starts at the aha, not a cold wall** + Day-2 "2 days left, here's what you'd lose" push | monetisation | Tightens trial→paid | S | `components/ProPaywallModal.tsx`, `lib/notificationService.ts` |
| 10 | **ASO/brand note (no code)** — don't bid "stash"; lean into "AI money assistant / budgeting / coach" | acquisition | Avoids legal exposure, cheaper intent | S | App Store Connect, `APP_STORE_LISTING.md` |

**Ship-first 5:** #1+#2 (the aha) → #3 (instrument it) → #4+#5 (return engine) → #7 (free Solon taste) → #6 (referral loop).
**Do NOT prioritize:** more onboarding polish (96% complete), more bank-linking (confirmed not the leak), aggressive trial-shortening (paywall already converts).

---

## 5. Marketing playbook

### (a) Channel ranking

| Channel | Fit | CAC/CPI (UK iOS) | Role |
|---|---|---|---|
| TikTok organic (founder-face + UGC) | 5 | ~£0 marginal | Acquisition + viral — the proven fintech wedge (Cleo) |
| Instagram Reels (repurpose) | 5 | ~£0 | Acquisition + viral |
| Lifecycle push (OneSignal) + email | 5 | ~£0 owned | **Activation** — highest leverage given the W1 leak |
| Apple Search Ads (brand + generic) | 4 | CPT £1.30–£4 / CPI £4–£12 | Acquisition (highest intent) |
| Referral / share-card loop | 4 | ~£0 + reward | Viral (half-built already) |
| UK money micro-influencers | 4 | £50–£300/post | Acquisition (high trust) |
| Reddit (r/UKPersonalFinance) | 3 | ~£0 | Acquisition — *participate, don't promote* |
| Meta Advantage+ App | 3 | CPI £2–£5 | Hold until activation fixed (lower intent) |
| Android paid | 1 (now) | — | Gated until ≥12 testers × 14d |

### (b) Top 10 creative hooks (first 3 seconds matter)

1. **"I let an AI phone me about my spending"** — screen-record a Solon call. Your #1 differentiator, most thumb-stopping.
2. **"My AI money team rated my finances 34/100"** — Strategic Audit score-reveal reaction.
3. **"AI roasted my subscriptions"** — Cleo-style brutal-honest over the subscription tracker.
4. **"POV: your group chat actually saves money now"** — shared goal + chat; tag-a-friend baked in.
5. **"Split the bill without the awkward 'who owes what' text."**
6. **"3 things my AI noticed that my bank never told me"** — Atlas insights, fast-cut listicle.
7. **"I asked my AI coach what I can afford this weekend"** — Solon voice Q&A.
8. **Founder build-in-public series** — "Day 1 of building an AI money team…"
9. **"My private-banking statement, except I'm broke"** — the PDF export reveal (screenshots well).
10. **Share-card flex** — "Just hit my goal — my Stash card" (turn the feature into content).

Cadence: 4–6 TikToks/wk, cross-post all to Reels, ~50/50 founder-face vs UGC, ride trending sounds, expect ~1-in-15 to pop.

### (c) ASO punch-list (iOS, trademark-aware)
- **Title (30):** `Stash AI` (brand token only — not "stash" generic; drop the contested "AI Money Coach" descriptor).
- **Subtitle (30):** `Stop overspending. Split bills` (anti-impulse wedge + indexed keyword, 2nd-most-weighted).
- **Keywords (100):** `ai,money,budget,coach,save,saving,goal,subscription,tracker,bills,split,finance,planner,assistant` — single words, no dupes, lean long-tail.
- **First 3 screenshots = 80% of the decision:** lead with Solon call → Audit score ring → AI insight.
- **App Preview video:** 15–20s Solon call demo.
- **In-App Events:** "New: AI Strategic Audit", "Weekly Money Check-in".
- **Ratings prompt:** fire only *after* the W1 aha (first audit/first funded goal), never on launch.
- **Localize subtitle + keywords + first 2 screenshots** per locale (esp. ar-RTL), not just app strings.

### (d) Referral loop
- **Double-sided: both get 1 month (14 days) of Pro free** — drives trial→paid, ~£0 marginal, sidesteps cash-reward compliance.
- **Lead with "invite a friend to a shared goal"** — friend *must* install to join; shared chat keeps both retained (attacks W1 directly).
- Native, one-tap from the existing share-card flow; **credit the reward on the friend's *activation*, not install.**
- Trigger the ask at peak emotion: right after a goal hit, an audit reveal, or a Solon call.

---

## 6. Lifecycle sequence (where 3% → 20% is won)

Rules: Days 0–7 = onboarding/habit only, zero promo. Soft-ask for push **at first value** (55–70% opt-in vs 30–40% on a cold ask).

**Push + in-app (OneSignal — must be wired server-side; currently only local `expo-notifications`):**
- **D0 +30min after first value:** soft-ask opt-in — "Want your AI team to nudge you?"
- **D0 evening:** "Solon's ready to call you — try your first money check-in."
- **D1:** "Your Strategic Audit is ready — see your money score."
- **D2 (no aha):** "You're 1 step from your first AI insight."
- **D3 (trial users):** "Trial ends tomorrow — here's what you'd lose" (loss-framed, with *their* score as proof).
- **D6–D7 + weekly:** "Your weekly money check-in is ready" (the habit loop).
- **D8–D14 dormant win-back:** "Your money moved while you were away — Atlas spotted 2 things."

**Email:** (1) instant welcome → one button to the aha · (2) D1 setup nudge · (3) D3 trial-conversion w/ their score + one concrete saving · (4) D7 habit + invite-a-friend · (5) D14 win-back. A sequence like this drives ~2–3× D30 retention.

---

## 7. Pricing & paywall

- **Stash Pro at £6.99/mo or £49.99/yr** (≈£4.17/mo annual) — top of UK willingness-to-pay, below Emma (£9.99) and Monzo Perks (£7); AI-voice + group justify the premium vs Snoop.
- **Annual-default + 3-day trial, card-gated**, small monthly decoy so annual looks obviously correct.
- **Hybrid model = "free to experience the aha, then hard wall":** first Solon call + first Strategic Audit score **free** (the activation hook the funnel lacks), then **hard-gate the depth** — repeat audits, PDF export, group goals beyond 1, weekly insights, bank sync, unlimited AI, screenshot scan. RevenueCat data: this converts ~5x better than open freemium while letting the viral demo run.
- **Geo:** UK 79 / Nigeria 70 / US 28 users — Nigeria is nearly as big as the UK. Keep storefront-currency pricing (already built) so NG/US see local prices; aim **paid spend at UK** (highest ARPU), let NG/US grow organically.
- **Differentiate on trust:** easy cancel + honest copy (Cleo just paid a $17M FTC settlement for dark patterns — lean the *opposite* way, especially under UK/FCA).
- **Realistic conversion target: 8–12% of active (top-quartile hard-paywall).** Frame 20% as the stretch ceiling, not the plan.

---

## 8. Measurement — fix the blind spots, then watch 7 numbers

**Instrumentation gaps to close in Week 1 (you can't manage what you can't see):**
- No `trial_*` events → trial-start / trial→paid invisible in PostHog.
- The `default_redesign` paywall A/B sends no exposure events to PostHog → can't evaluate.
- **Solon (voice) has zero events** → your #1 differentiator is completely dark.
- `markActivatedOnce` fires on the wrong moment (transactions, not AI reach).

**Weekly KPI dashboard:**

| # | KPI | Source | Weekly target | Red line → intervene |
|---|---|---|---|---|
| 1 | **D7 retention** (binding metric) | PostHog `query-retention` | **≥28–30%** | <20% → freeze paid spend, fix activation |
| 2 | Session-1 activation % (reached Solon/Atlas) | PostHog funnel | **≥45%** | <35% |
| 3 | New downloads (paid + organic) | ASC + RevenueCat | **~75–80/wk** (→1,000) | <50/wk |
| 4 | Blended CPI | ASA/TikTok consoles | **≤£4.50** | >£6 → pause channel |
| 5 | Install→trial start % (Path B arm) | RevenueCat | **≥40%** | <30% |
| 6 | Trial→paid % | RevenueCat | **≥20%** | <15% |
| 7 | **Payers as % of active** (the goal) | RevenueCat ÷ PostHog MAU | climbing to **≥20%** | flat <8% by wk6 |

---

## 9. The £3k math & sensitivity

Base case (blended ~£4.55 CPI): ASA £1,200 (~218) + TikTok £900 (~257) + Meta £450 (~90) + Reserve £450 = **~565 paid installs** + ~150–250 organic + 50–100 referral.

| Scenario | Blended CPI | Paid installs | + Organic | Total downloads |
|---|---|---|---|---|
| Pessimistic | £6.50 | ~390 | ~150 | **~540** ❌ |
| Base | £4.55 | ~565 | ~200 | **~765–865** ⚠️ |
| Optimistic | £3.20 | ~800 | ~250 + referral | **~1,050+** ✅ |

The gap between "near" and "✅" is **organic virality + the referral loop** — i.e. the content engine and the app's viral mechanics, not more spend.

---

## 10. This week (do these first)

1. **Instrument the aha + trials + Solon** (product #3) — half a day, unblocks everything.
2. **Ship the AI-aha-on-first-load + in onboarding** (product #1 + #2) — the single highest-leverage change in the app.
3. **Ungate the weekly report + reword daily push** (product #4) — one-line guard removal.
4. **Wire OneSignal server-side push** + draft the D0–D7 sequence (§6).
5. **Start the TikTok cadence** — film the Solon-call hook (#1) today; it's your category-of-one demo.
6. **Push the Android 12-tester opt-in** in parallel (£0).
7. **Re-pull RevenueCat** for true active subs / trial→paid / A/B status — set the real baseline.

> **The sequence is the strategy: fix the bucket (Wks 1–3) → buy high-intent installs + run the A/B (Wks 4–8) → scale the winner (Wks 9–13). Downloads are easy; the 500 active and 20%-of-active paying are both downstream of D7 retention. Win that, and the targets follow.**
