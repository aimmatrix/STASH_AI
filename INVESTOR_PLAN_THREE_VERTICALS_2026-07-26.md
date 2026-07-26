# STASH AI — Three-Vertical Plan (Investor Edition)
**Date:** 2026-07-26 · Prepared for the investor conversation · Companion deck: `INVESTOR_DECK_THREE_VERTICALS_2026-07-26.pptx`

**The question this answers:** what does it take — in work and in money, short-term and long-term — to reach each of three outcomes:
1. **SELL** — the app or the technology to a company.
2. **WHITE-LABEL** — license the technology (API access + rebrandable app) to other businesses.
3. **SCALE** — grow the consumer app until it sustains itself and pays the founder.

These are not mutually exclusive. Section 6 gives the recommended sequencing: **C is the engine, B is the parallel revenue hedge, A is the backstop that C and B continually reprice upward.**

---

## 1. Ground truth — where the business is today (pulled 2026-07-26)

| Metric | Value | Source & date |
|---|---|---|
| Registered users | **227** | Supabase prod, 2026-07-26 |
| Monthly active users (30d) | **76** (33% of all-time registered) | PostHog, 2026-07-26 |
| Weekly active users (7d) | **39** | PostHog, 2026-07-26 |
| Signups last 30 days | **4** (1 in last 7d) | Supabase, 2026-07-26 |
| D7 retention (last 2 months' cohorts, n=115) | **9.6%** | PostHog, 2026-07-26 |
| Paying subscribers / MRR | **6–7 / ~£37–44** | RevenueCat, late Jun–2 Jul (refresh before meeting) |
| Free→paid conversion | **~2.7%** (at/above freemium finance median) | RevenueCat vs registered |
| App Store rating (GB) | **5.0★ (3 ratings)** | iTunes lookup, 2026-07-26 |
| Live version | **2.0.8 (3 Jul)** — repo is at **2.1.2** | iTunes lookup / git |
| Monthly burn | **~£150–200** infra/tooling; no salaries | Funding plan 2026-07-02 |

**The honest read (this is what makes the plan credible):**
- **What's proven:** willingness to pay (2.7% free→paid on zero marketing), a sticky core (a third of everyone who ever signed up is still active monthly; 20–40 weekly actives persisted through ~7 weeks of near-zero acquisition), 5.0★ quality signal, and an unusually broad shipped product for a solo founder.
- **What's broken:** top-of-funnel is **flatlined** (4 signups/30d — the June TikTok push spiked 39/week, then stopped); **D7 retention 9.6%** is below the ≥20% bar paid acquisition needs; the differentiating AI features are barely discovered (30-day usage: 37 Atlas messages by 4 users, 10 Solon voice calls by 1 user) — engagement lives in the core tracker.
- **What's stuck in the garage:** ~7 weeks of finished, tested work (2.0.9→2.1.2: referral loop fix, activation aha-moment onboarding, PMF survey, push-notification CRM, split-bill settle-up, spending score) has **never reached users** — live build is 2.0.8. The referral loop on the live build is still the broken one; the activation fixes the whole plan depends on are code-complete but unreleased.

**Implication:** before any vertical gets money, there is a **£0 "release the backlog" sprint** (Section 5) that ships already-built work. It is the highest-leverage two weeks available and it is free.

---

## 2. The asset — what the technology actually is

This is what a buyer (vertical A) or licensee (vertical B) is paying for. All of it is **live in production** today:

**Backend: 66 deployed edge functions** on Supabase (EU), grouped:
- **Open-banking data layer — 4 aggregator integrations** (TrueLayer incl. cron sync + PIS payment initiation, Yapily, Enable Banking, Teller + Stripe bank connect). Vendor-agnostic bank connectivity is normally months of integration work per provider; having four means no single-vendor dependency and EU+UK+US coverage paths.
- **AI statement intelligence:** `analyze-bank-statement` (v32) — PDF/CSV/image in → categorized transactions + reproducible **Spending Score** out. This is the most self-contained, API-shaped asset.
- **AI money coach:** `gemini-proxy` (v79 — the most iterated function in the stack) + `personality-engine` — contextual financial chat with per-user money-personality adaptation, quota system (C8) already built for metering.
- **Voice advisor stack ("Solon"):** streaming STT (`whisper-stt`) + streaming TTS (`tts-stream`) + provider benchmark harness across Gemini/Groq/OpenAI/ElevenLabs — a working "call your money coach" pipeline, which none of the mainstream UK PFM apps ship.
- **Money mechanics:** 9-function split-bill engine (create/respond/claim/proof/finalize with cross-currency handling), shared savings goals with invites + chat, debt payoff calculator, cashflow/net-worth summaries, payday autosave, CSV import.
- **Growth/CRM rail:** lifecycle push engine + 15 notification functions + referral system, all first-party.
- **Billing:** RevenueCat + Stripe (checkout, portal, webhooks, entitlement sync) — dual rail, subscription-ready.

**Client:** React Native/Expo app — 12-tab surface, ~30 routes, 162 components, 171 lib modules, **7-language i18n**, iOS live (Android build exists; store listing blocked only on a Play service-account key).

**Replacement cost framing:** rebuilding this with a contract team is conservatively 9–15 senior-engineer-months (~£80k–150k at UK contractor rates) before reaching current maturity. That number — not today's revenue — is the honest basis for pricing vertical A today.

**IP hygiene note (needed for A and B):** "Stash" has a known SEVERE trademark exposure (see `TRADEMARK_REPORT.md`); a buyer or licensee acquires the tech, not necessarily the brand. Rebrand is already in motion and is a founder-time cost. Third-party licenses (Expo/RN/OSS) are permissive; AI providers are API-based, swappable, already benchmarked.

---

## 3. Vertical A — SELL the app or the technology

**What it is:** an exit — either the whole product (app + backend + users) or specific tech (e.g. the statement-analysis engine or voice stack) to a company that wants to skip 12 months of build.

**Who realistically buys, today:**
- UK/EU fintechs or PFM apps wanting an AI layer fast (statement AI, voice coach) — strategic fit buyers.
- Agencies/venture studios that resell finished app infrastructure.
- Marketplace buyers (Acquire.com, Flippa) — financial buyers of small revenue-generating apps.

**The honest valuation mechanics:**
- Marketplace pricing for sub-£1M-ARR software runs **~2.5–4× ARR / ~3–4× profit** (Acquire.com's Jan-2026 multiples report: median ~3.9× profit). At today's ~£500 ARR a revenue multiple is meaningless — **today this prices as an asset sale** (replacement cost + strategic fit), realistically **£20k–£80k** on marketplaces, potentially **£50k–150k** to a strategic buyer who values the 4-aggregator layer + AI stack — and a thin, slow buyer pool at this stage. That is the truthful floor today, not a headline.
- **Every unit of vertical-C progress reprices this.** At £5k MRR the same company is a **£180k–240k** sale (3–4× ARR); at £10k MRR, **£360k–480k+**, with a real buyer pool. Selling *now* is selling at the bottom of the curve.

**What must be done to be sale-ready (mostly founder time):**
1. **Data room** — architecture doc, deployment runbook, dependency/license inventory, metrics pack (RevenueCat + PostHog exports), clean repo handover story. (1–2 weeks founder time)
2. **IP cleanliness** — trademark position stated plainly; assign-ability of all accounts (Supabase, RevenueCat, Apple); confirm no encumbrances. (solicitor review)
3. **Demonstrability** — demo account, 3-minute product video, one-pager per sellable module (statement AI / voice stack / split-bill).
4. **Listing/outreach** — Acquire.com listing (free to list) + a quiet direct list of 15–20 strategic UK/EU targets.

**Money needed:**
| Horizon | Amount | Buys |
|---|---|---|
| Short-term (0–3 mo) | **£1.5k–3k** | Solicitor for IP/asset-sale readiness + broker/marketplace fees; everything else is founder time |
| Long-term | **£0 additional** | A is a *transaction*, not an operation. Its long-term "investment" is vertical C's growth, which multiplies the price |

**Timeline:** sale-ready in ~4 weeks of part-time prep; marketplace processes typically run 3–9 months to close. **Recommendation:** prep the data room now (it's also investor/DD hygiene), list only if verticals B/C stall at their gates — an early sale caps the outcome at the lowest point on the value curve.

---

## 4. Vertical B — WHITE-LABEL the technology (API + rebrandable app)

**What it is:** the same backend, sold B2B on three rungs:
1. **API products** (fastest to market): `POST /analyze-statement` → categorized transactions + Spending Score; money-coach chat API; voice-advisor session API. Metered per call/seat (the C8 quota system already does metering).
2. **Embeddable modules:** split-bill engine, shared-goals engine as drop-in services for other apps.
3. **Full white-label app:** the RN app re-skinned (theme/config layer) for a partner's brand — their logo, our rails.

**Who buys:** credit unions & building societies (too small for Personetics/Meniga enterprise deals), early-stage fintechs that need PFM+AI without building it, accounting/advice firms productizing client money-coaching, creator-led finance brands wanting "their own app." The incumbents (Personetics — 150M end users across 130+ institutions; Meniga — ING/Santander tier; Bud, Moneyhub) all sell **enterprise** contracts; white-label launches typically cost buyers **$50k–300k+**. The wedge: **AI-first PFM at self-serve pricing the incumbents structurally won't touch.**

**Pricing posture (validate with pilots):** API self-serve **£99–£499/mo** tiers by volume; white-label app **£1k–3k/mo + £3k–5k setup**. Five paying white-label partners ≈ **£5k–15k MRR** — comparable to thousands of consumer subscribers, from 5 sales.

**What must be built (sequenced, ~6–10 weeks part-time each phase):**
1. **Phase B1 — productize one API (weeks 1–6):** tenant/API-key model + per-tenant metering on top of the existing quota infra; docs portal + sandbox key + OpenAPI spec for `analyze-statement` only; landing page; DPA + terms templates. *Statement-analysis first: it is stateless, self-contained, and demonstrably differentiated.*
2. **Phase B2 — 3–5 design partners (weeks 6–14):** founder-led outreach (LinkedIn/warm intros to credit unions + fintech founders); free/cheap pilots in exchange for case studies; success = 3 integrations live.
3. **Phase B3 — convert & widen (months 4–9):** convert pilots to paid; add coach-chat API; first white-label app deal; minimal security pack (pen-test-lite, GDPR/DPA posture, uptime SLA) — buyers will ask.
4. **Phase B4 — scale (months 9–24):** integration engineer (part-time → full-time), SOC2-type attestation if bank-adjacent buyers demand it, channel partnerships (agencies).

**Money needed:**
| Horizon | Amount | Buys |
|---|---|---|
| Short-term (0–3 mo) | **£3k–6k** | Infra headroom for tenants, legal templates (DPA/ToS ~£1–2k), docs/landing tooling, outreach tools, pilot support costs |
| Long-term (6–24 mo) | **£25k–60k** | Part-time integration/support engineer (£15–35k), security audit + compliance pack (£5–10k), sales collateral & events (£5–15k) |

**Gates:** B1 ships in ≤6 weeks → else re-scope. ≥3 design partners integrated by month 4 → else the demand thesis is weak; fold B back into C. First £1k B2B MRR by month 6–7.

**Why B matters strategically:** B2B revenue is chunky, churn-resistant, and **decoupled from App Store funnel economics** — it hedges C's retention risk, and every B contract is also evidence that raises A's strategic price.

---

## 5. Vertical C — SCALE the consumer app to self-sustaining (and pay the founder)

**What it is:** the existing, already-agreed **£9k / 3-month sprint (tranche 1 of £30k)** — unchanged, per `FUNDING_PLAN_2026-07-02.md` — extended with an explicit definition of "self-sustaining" and the year-2 path.

**Step 0 — the £0 "ship the backlog" sprint (weeks 0–2, precondition for everything):**
1. **Release the 2.1.x train** — resolve the stuck 2.1.0 App Store submission (submitted 7 Jul, never went live), smoke-test TestFlight, submit/release current 2.1.2. This alone puts live: the **fixed referral loop**, the **activation aha onboarding**, the **PMF survey**, **push-notification CRM**, settle-up, spending score groundwork.
2. Merge `feat/onboarding-v4-claude-ui` after the founder walkthrough; apply the pending hourly-check-in migration; redeploy flag-gated `gemini-proxy`.
3. Deploy the repositioned marketing site (built, verified, waiting); paste the new App Store metadata (paste-ready); set up the 3-vs-7-day trial A/B in RevenueCat (client already instrumented); push for 15–25 ratings via the existing in-app prompt.
4. **Unblock Android** — one founder action: generate the Play service-account key; the plan's addressable funnel roughly doubles.
5. Restart the organic TikTok cadence (the June spike → 39 signups/week proves the channel works when fed).

**Step 0.5 — the engagement engine (added 2026-07-27, both £0 cash):**
- **Founder-led content.** 3–4 posts/week (TikTok + Reels + Shorts): build-in-public, weekly money challenges, Solon call clips. The WAU data shows cadence is the variable — 39 signups/week when posting ran, ~0 when it stopped. Founder-made content removes the £-dependency; the £1.5k UGC budget then *amplifies* proven posts instead of guessing. Targets: cadence held 12 weeks straight · 2–3 breakout videos (>10k views) · ≥39 signups/week restored *before* paid spend · every video's CTA = that week's in-app challenge.
- **Social challenges v1 (~2–3 weeks founder build).** No-spend weekend (streaks vs friends, reads live transaction data) · savings sprint ("£50 by Friday together" — the shared-goals engine already does invites/chat/contributions) · under-budget week (budgets exist). Friend leaderboards, push-CRM reminders, shareable result cards that double as referral links. Every rail is already deployed (friends system, goals, push, referral) — v1 is assembly, not greenfield. Targets: live by end of month 1 · 20% of WAU in a challenge by month 2, 30% by month 3 · challenge-cohort D7 ≥ 2× non-joiners · W4 ≥ 20%.
- **Why it matters:** this pair is the named mechanism behind the D7 9.6% → 18–20% gate — content brings users in, challenges bring them *back*, shares feed the referral loop. Measured before credited: challenge cohort vs control in PostHog.

**Then the funded sprint (unchanged gates):** Gate 0 — no scaled spend until D7 ≥ 18–20% and session-1 activation materially improves (activation code is now live, so this becomes measurable immediately). Gate 1 — £600/mo test spend; kill at CPI > £3 or paid-D7 < 15%. Gate 2 (month 3) — blended CAC < £8, LTV:CAC > 3, MRR ≥ £100 → releases tranche 2 (£21k, months 4–12).

**What "self-sustaining + founder pay" means, in numbers (at ~£5.50/payer/mo blended, ~2.7–4% free→paid):**
| Milestone | MRR | ≈ Payers | ≈ Registered users needed | When (if gates hold) |
|---|---|---|---|---|
| Infra self-funding | £200 | ~36 | ~1,300 | Month 3–4 |
| **Ramen breakeven** — infra + £500/mo founder draw | £700 | ~130 | ~3,500–4,800 | Month 6–8 |
| **Founder paid** — £2k/mo draw + infra | £2.5k | ~450 | ~11k–17k | Month 12–18 |
| **Scale-ready** — £2.5–3k salary + reinvestment | £5k+ | ~900 | ~23k–34k | Month 18–24 (or via year-2 raise) |

Two honest paths to "pay myself": **(a)** organic path above — slower, no dilution; **(b)** year-2 raise (£60k–120k) that includes a standard pre-seed founder salary line (£24–30k/yr) once tranche-1 gates are proven — faster, small dilution, and the norm for UK pre-seed.

**Money needed:**
| Horizon | Amount | Buys |
|---|---|---|
| Short-term (0–3 mo) | **£9k** (tranche 1 — already structured as SEIS ASA, £450k cap) | Per the line-item budget in `FUNDING_PLAN_2026-07-02.md`: launch package £1.5k, UGC £1.5k, growth sprint £2k, paid tests £2.3k, infra £600, community £500, contingency £600 |
| Medium (4–12 mo) | **£21k** (tranche 2, gate-released) | Scale spend, agency retainer, 12-month runway |
| Long-term (12–24 mo) | **£60k–120k** seed extension | Founder salary, £2–4k/mo sustained acquisition, contractor help, Android growth |

**Kill/pivot criteria (what protects the investor):** if after the funded sprint D7 still can't cross ~18% or CAC stays >£8 with LTV:CAC <3, **stop scaling C** — the remaining capital pivots to B (the tech is the value, B monetizes it without consumer CAC), and A's data room is already warm.

---

## 6. How the three fit together — sequencing & decision gates

```
Weeks 0–2   £0 ship-the-backlog sprint  ──────────►  everything below depends on it
Months 1–3  C sprint (£9k, gated)   +   B1 API productization (£3–6k, part-time)
            A data-room prep (founder time + £1.5–3k legal) — passive, always warm
Month 3–4   GATE: C metrics pack + B pilot count
   ├─ C green (D7≥18%, CAC<£8, MRR≥£100)  → tranche 2 £21k, C leads; B continues part-time
   ├─ C amber, B green (≥3 pilots)        → B leads (£10–15k), C runs organic-only
   └─ both red                            → A activates: list on marketplace, run direct outreach
Month 6–9   First B revenue · C compounding · A repricing upward with every MRR milestone
Month 12+   Either: C self-sustaining → year-2 raise (£60–120k) with founder salary
            Or: B at £3–5k B2B MRR → same raise, B-led story
            Or: strategic sale at a multiple of today's price
```

**The pitch in one line:** *fund the engine (C), build the hedge (B) in parallel for almost nothing, and keep the exit (A) warm — every month of progress on C and B raises A's price, so the investor's downside is a repriced asset sale, not a zero.*

---

## 7. The consolidated ask

| | Short-term (next 90 days) | Long-term (to each vertical's goal) |
|---|---|---|
| **A — Sell** | £1.5k–3k (legal + listing) | £0 further — outcome scales with C/B traction: ~£20–80k if sold today → £180k–480k+ after C hits £5–10k MRR |
| **B — White-label** | £3k–6k (productize API #1 + pilots) | +£25k–60k over 6–24 mo → target £5–15k B2B MRR from ~5 partners |
| **C — Scale app** | £9k (tranche 1, SEIS, existing plan) | +£21k gated tranche 2; +£60k–120k year-2 seed → self-sustaining + founder salaried |
| **Recommended combined** | **£12k–15k** (C's £9k + B1 + A prep) | **£30k year-1 total** (existing plan) **+ £60k–120k year 2**, path chosen at the month-3/4 gate |

Structure: per the standing funding plan — **SEIS-compatible ASA, 20% discount, £450k cap** (investor's effective risk on £9k ≈ £4.5k after SEIS relief); the B1+A add-on (£4–6k) can ride the same instrument. Monthly one-page investor updates; written metrics pack at the month-3 gate.

**Risks stated plainly:** solo founder (mitigated: automation + documented ops); D7 retention may not clear the bar (mitigated: gates stop spend, capital pivots to B); trademark exposure on the "Stash" name (rebrand in motion — buyers license tech, not brand); white-label sales cycles are slow and incumbents (Personetics/Meniga/Bud) own the enterprise tier (we sell where they don't); App Store platform dependency (Android unblock + B2B revenue diversify it); pre-traction asset sales are thin, slow markets (that's why A is the backstop, not the plan).

---

## 8. Sources & data provenance
- Live metrics pulled 2026-07-26: Supabase prod SQL (users/signups), PostHog project 156279 (MAU/WAU/D7/feature usage), iTunes lookup id 6760971684 (version/ratings).
- Revenue: RevenueCat dashboard figures as recorded 2026-06-29→07-02 (£37→44 MRR, 6–7 payers) — **refresh the morning of the meeting**; DB flags are known to lag and are never used for payer counts.
- Funding structure & budget: `FUNDING_PLAN_2026-07-02.md` (unchanged, still the single source of truth for vertical C tranche 1).
- Market benchmarks: [Acquire.com Jan-2026 multiples report](https://blog.acquire.com/acquire-com-biannual-acquisition-multiples-report-jan-2026/) (~3.9× median profit multiple; 2.5–4× ARR for sub-£1M-ARR SaaS), [SaaS valuation multiples 2026](https://blog.acquire.com/saas-valuation-multiples/), [Personetics](https://personetics.com/) (150M users / enterprise tier), [Meniga PFM comparison](https://www.meniga.com/guides/personal-finance-management-tools/), [white-label neobank launch-cost ranges](https://4irelabs.com/articles/top-10-white-label-solutions-for-neobanks/) ($50k–300k), [Backbase enterprise licensing](https://www.backbase.com/blog/white-label-digital-banking-software).
- Product/pending-work status: repo git history (2.1.2 @ HEAD), session memory of shipped-but-unreleased branches, `PMF_READINESS_STATUS_2026-06-29.md` founder-action list.
