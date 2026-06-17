# STASH AI — Marketing & Budget Plan (90 days)

**Date:** 2026-06-16 · **Owner:** Ammad
**Context:** Soft launch done (~200 downloads, £0 spend, organic IG/Snap). MRR £19, revenue £98/mo. "Proper" marketing starts next week. Funding is non-dilutive (funding only — no equity given); the funder asked what I need, so the ask is **sized bottom-up from this plan** (~£4.7k — see §2), not picked as a round number.
**Grounded in:** live PostHog/RevenueCat + fresh 2026 benchmark research (Apple Ads via AppTweak, RevenueCat State of Subscription Apps, UK influencer rates via Influee/Charle/Limelight). Pairs with `GROWTH_PLAN_90DAY.md`.

---

## 0. The headline (read first)

1. **Spend ~£3.35k on paid over 90 days — NOT the whole ask.** The rest is tooling + contingency, not ad fuel. At a paid CAC of ~£100–150/payer vs an LTV of ~£25–40, ads don't pay back directly — their job is to prove the retention/conversion model and seed the organic/referral loop (which de-risks the model and sets up the next raise).
2. **The bucket-fix work is built and shipped — the gate is now in measurement, not yet cleared.** All Phase-0 app fixes (#1–#7) are live in the v2.0.x build; new activation events started firing **14 Jun 2026**. The gate stays D7 retention ≥25% and session-1 AI activation ≥40% on the post-fix cohort — but the first post-fix D7 doesn't mature until **~21 Jun**, so **hold paid at ~£150 until the data clears the gate.** (Caveat: the session-1 activation tile currently reads a false 0 — a `sign_up`↔`atlas_message_sent` identity-stitching gap — fix that before trusting the number.)
3. **Two near-£0 moves with the highest ROI of anything here:** (a) **re-test the 3-day trial** — 2026 data says short trials convert far worse; (b) **Custom Product Pages** with the Solon call as screenshot #1.

---

## 1. Fresh 2026 benchmarks (researched this week)

### Apple Search Ads (AppTweak, Oct 2025 — 3,500 apps / $1B spend)
| Metric | Value | Source note |
|---|---|---|
| UK CPI (search results, all cats) | **$2.60 (~£2.05)** | country median |
| US Finance CPI | $8.23 | Finance ≈ 2× the all-category median |
| **UK Finance CPI (derived)** | **~£4–5 generic** | UK median × Finance premium |
| UK CPT | $1.35 (~£1.07) | per tap |
| Finance tap→install CR | **46%** | *below* avg (54%) → screenshots matter |
| **Brand campaign CR** | **73%** | brand-defence is cheap + high-converting |
| Custom Product Page lift | **+6% CR** | near-£0 to do |

### Subscriptions (RevenueCat State of Subscription Apps 2025/26)
- **Trial length is decisive:** 17–32 day trials convert **42.5%**; trials **under 4 days only 25.5%.** → **Your 3-day trial is likely costing you conversion. Test it.**
- **80% of trial conversions happen on Day 1** → the first-session aha is everything.
- AI apps "print money — *but only if they stand out*" (rev/install >$0.63). Your Solon voice angle is the stand-out.
- Winner-take-all: top 5% of new apps earn **400×** the bottom 25% → execution/retention > spend.

### UK influencers (Influee / Charle / Limelight, 2026)
- **Nano (1K–10K):** £40–250/post · **Micro (10K–50K):** £100–500/post · TikTok nano video £20–160.
- **Gifted-first is standard** for nano/micro → gift Pro + affiliate code, minimal cash.
- Personal-finance creators command a premium (top end), so target nano/early-micro money creators.

---

## 2. What we do with the money (£3,350 core)

| Line | Budget | Channel | Researched cost | Expected installs |
|---|---|---|---|---|
| **Phase 0 — Wk 1–3 "fix the bucket"** | **£150** | small ASA brand-defence test + tooling setup | brand CPT ~£1, 73% CR | ~100 (+ validates tracking) |
| ASA — generic discovery | £700 | "ai budget", "money coach", "split bills app" + **Custom Product Page** | UK finance CPI ~£4–5 | ~140–175 |
| ASA — brand defence | £250 | "stash ai" + variants (stop competitors poaching) | ~£1.50 effective, ~100% incremental | ~120–250 |
| Micro-influencers | £500 | 4–6 UK money nano/micro, **gifted Pro + affiliate code** | £50–150 cash each | ~150–500 (the unit that can pop) |
| UGC / content top-up | £200 | editing, hooks, props for TikTok | — | feeds all organic |
| **TikTok Live giveaway** | **£350** | prize draw on Live — entry = download + follow + comment, drawn live | spiky; effective CPI swings with concurrent viewers | ~100–300 (+ follower spike, fuels the organic cadence) |
| **Phase 2 — Wk 9–13 "scale winner"** | £700 | double down on the single best Phase-1 channel | — | ~100–250 |
| TikTok Spark Ads | £400 | boost your 1–2 best *organic* videos only | £1–3 CPI | ~150–400 |
| Referral reward float | £100 | double-sided 14-day Pro payouts | ~£0 marginal | viral multiplier |
| **TOTAL** | **£3,350** | | | **~665–865 paid + organic + referral → ~865–1,165 downloads** |

**Sizing the ask (the number to give the funder).** It's non-dilutive (no equity), and the funder asked what I need — so build it bottom-up from this plan rather than naming a round figure:

| Item | Amount |
|---|---|
| Paid acquisition (table above) | £3,350 |
| Tooling, gifting & ASA setup (ESP/email, creator gifting, design) | ~£750 |
| Contingency — ~15% on spend (UK Finance CPI £4–5 and creator rates swing) | ~£600 |
| **Bottom-up need (90 days)** | **~£4,700** |

So the ask is **~£4.7k**, not a round £5k. **Contingency is the only soft line** — flex it up toward ~£1k for more headroom (→ ~£5.1k) or trim it to run leaner; everything above it is committed. Whatever the funder agrees, the §0 rule holds: **don't spend the contingency on ads pre-retention** — it exists to absorb CPI/creator-rate variance and keep the lights on long enough to fix the bucket.

---

## 3. The sequence (the sequence IS the strategy)

### Phase 0 · Weeks 1–3 · "Fix the bucket" · ~£150
**App (precondition for spend) — ✅ BUILT & SHIPPED (live in v2.0.x, events firing 14 Jun 2026):** AI-aha-on-first-load (#1+#2), activation instrumentation (#3), ungate weekly report + reword push (#4), daily-insight streak (#5), one free Solon call (#7), referral loop (#6). *(All detailed in GROWTH_PLAN_90DAY.md §4.)*
**Status (16 Jun):** code is in users' hands but the rollout is still early (single-digit daily event volume). **Two open items before the gate can be read:** (a) confirm the v2.0.3 store release is actually rolling out (not stuck in phased release/review) so the cohort grows; (b) fix the `sign_up`↔`atlas_message_sent` identity stitching so the session-1 activation funnel stops reporting a false 0. **First real post-fix D7 lands ~21 Jun** — that's the gate-decision date.
**Marketing/ops:**
- Start **TikTok cadence 4–6/wk** → cross-post to Reels. Founder-face + UGC, ride hooks below.
- Build **Custom Product Pages** (Solon call → Audit ring → AI insight) for ASA. +6% CR for free.
- Wire **server-side push + email lifecycle** (D0–D14) — where 3%→20% is actually won.
- **ASO refresh:** title `STASH AI: AI Money Coach`, subtitle `Budget, Goals & Split Bills`. Never bid/lead on "stash" generic (trademark).
- Push **Android 12-tester opt-in** (£0) to unlock the production track.
- **Re-pull true RevenueCat baseline** (active subs, trial→paid, A/B status).

**EXIT GATE:** D7 ≥25% and session-1 activation ≥40% before scaling. If not met → hold paid, keep fixing.

### Phase 1 · Weeks 4–8 · "Defend + buy intent" · ~£2,000
- ASA generic + brand defence (with CPPs live) + 4–6 gifted micro-influencers + UGC.
- **£350 TikTok Live giveaway** once the cadence has traction (don't run it cold — needs concurrent viewers to convert). Entry = download + follow + comment so it compounds installs *and* follower count; draw the winner live. Run it on the back of a hook that's already popping. Check TikTok's promotion/giveaway rules and keep the mechanic simple.
- Run the **hybrid paywall A/B** now that activation is fixed (fair comparison). Measure payers against the **active** denominator (target 8–12%, stretch 20%).

### Phase 2 · Weeks 9–13 · "Scale the winner" · ~£1,200
- Double down on the single best Phase-1 channel + Spark-boost the best organic video + referral float.
- Lock winning paywall arm; kill the loser. Mirror winning creative to Google Play if testers cleared.

---

## 4. Creative hooks (first 3 seconds win) — lead with the category-of-one

1. **"I let an AI phone me about my spending"** — record a Solon call. #1 differentiator.
2. **"My AI money team rated my finances 34/100"** — Strategic Audit reveal reaction.
3. **"AI roasted my subscriptions"** — brutal-honest over the tracker.
4. **"POV: your group chat actually saves money now"** — shared goal + chat (tag-a-friend baked in).
5. **"Split the bill without the awkward 'who owes what' text."**
6. **"3 things my AI noticed that my bank never told me."**
7. **"My private-banking statement, except I'm broke"** — PDF export reveal.

Cadence: 4–6 TikToks/wk, all cross-posted to Reels, ~50/50 founder-face vs UGC, trending sounds, expect ~1-in-15 to pop. **Wedge: "Cleo texts you. STASH *calls* you."**

---

## 5. Two near-£0 experiments to run immediately

- **Trial length A/B (3-day vs 7–14 day).** 2026 data: <4-day trials convert 25.5% vs 42.5% for longer. Your hybrid free-aha model may offset this — so *test it*, don't assume. Potentially the single biggest conversion lever and it costs nothing.
- **Custom Product Pages** mapped to ASA keyword intent → +6% CR on paid *and* organic, free.

---

## 6. KPIs — watch 7 numbers weekly

| # | KPI | Target | Red line |
|---|---|---|---|
| 1 | **D7 retention** (binding) | ≥28–30% | <20% → freeze paid |
| 2 | Session-1 AI activation | ≥45% | <35% |
| 3 | New downloads/wk | ~75–80 | <50 |
| 4 | Blended CPI | ≤£4.50 | >£6 → pause channel |
| 5 | Install→trial start | ≥40% | <30% |
| 6 | Trial→paid | ≥20% (benchmark 25–42%) | <15% |
| 7 | **Payers % of active** (the goal) | →≥20% | flat <8% by wk6 |

> **Tag the TikTok Live giveaway cohort.** Prize-draw entrants are low-intent and will drag D7 retention / session-1 activation down for that week — which would falsely trip your Phase-0 gate and red lines. Capture entrants as their own PostHog cohort (e.g. an `acquisition_source = tiktok_live_giveaway` property set at install, or a dedicated install-attribution tag) and **read KPIs #1, #2, #5 with the giveaway cohort excluded.** Track the giveaway separately on its own funnel (installs → D7 → trial) so you can judge whether the £350 actually bought retained users or just a vanity download spike.

---

## 7. This week
1. Re-pull RevenueCat baseline (true subs / trial→paid / A/B).
2. Ship the app "ship-first 5" (aha → instrument → return engine → free Solon → referral).
3. Build Custom Product Pages + ASO refresh; set up ASA account.
4. Wire server-side push + draft D0–D7 email/push sequence.
5. Film the Solon-call TikTok (hook #1); start the 4–6/wk cadence.
6. Stand up the trial-length A/B.
7. Push Android 12-tester opt-in.

> **The money's job is to survive long enough to fix the bucket and let organic compound — then buy high-intent installs and let the paywall A/B settle the 20%. Win D7 retention and every other number follows.**
