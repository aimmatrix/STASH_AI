# STASH AI — Marketing & Budget Plan (90 days)

**Date:** 2026-06-17 · **Owner:** Ammad
**The ask:** **£5,000, non-dilutive (funding only — no equity).** Sized bottom-up from this plan (£3,350 paid + £750 tooling/gifting + £900 contingency — see §2), rounded to a clean £5k for headroom.
**Context:** Soft launch done — **204 first-time downloads + 23 redownloads in the last 90 days, £0 spend, organic IG/Snap** (App Store Connect, to 16 Jun). The app is now **fully built and submitted** — **v2.0.4 (build 82) went into App Store review on 17 Jun, auto-releasing on approval** — and "proper" marketing starts next week.
**Strategy this round:** **UGC-led, two engines** — *Solon* (the AI that **calls** you) for awareness, and *group goals* ("the holiday that never leaves the group chat") for viral installs. ~80% of paid funds creator clips + founder-face cadence + Spark amplification of winners, not search ads. The **Solon-interception USP** (Solon calling you about real spending) is sequenced as the next-raise bet — see §8; it is **not** in this £5k. Pairs with `GROWTH_PLAN_90DAY.md`.
**Grounded in:** live PostHog/RevenueCat + fresh 2026 benchmark research (Apple Ads via AppTweak, RevenueCat State of Subscription Apps, UK influencer/UGC rates via Influee/Charle/Limelight).

---

## 0. The headline (read first)

1. **The ask is £5,000 non-dilutive, and most of it is a UGC content engine — not search spend.** ~£3.35k goes to paid over 90 days, of which **~80% funds UGC** (paid creator clips, founder-face production, and Spark Ads that only ever amplify videos already proven organically). At a paid CAC of ~£100–150/payer vs an LTV of ~£25–40, ads don't pay back directly — their job is to **manufacture and amplify shareable proof** (the Solon-call demo) and seed the organic/referral loop, which de-risks the model and sets up the next raise.
2. **The bucket-fix work is now shipped AND submitted — the gate is in measurement.** Every Phase-0 fix (#1–#7) plus the referral loop, free Solon call, lifecycle drip, screenshot scanner, Strategic-Audit redesign, weekly budgets and PDF export is consolidated into **v2.0.4 (build 82), submitted to App Store review 17 Jun, set to auto-release on approval.** Activation events have fired since **14 Jun**; once 2.0.4 is broadly live the post-fix public cohort grows and the gate — **D7 retention ≥25% and session-1 AI activation ≥40%** — gets its first clean read. **Hold paid at ~£150 until it clears.** (Caveat: the session-1 activation tile currently reads a false 0 — a `sign_up`↔`atlas_message_sent` identity-stitching gap — fix that before trusting the number.)
3. **Two near-£0 moves with the highest ROI of anything here:** (a) **re-test the 3-day trial** — 2026 data says short trials convert far worse; (b) **Custom Product Pages** with the Solon call as screenshot #1.

### Traction snapshot — App Store Connect (last 90 days, to 16 Jun)

| Metric (90d, ASC) | Value | Read |
|---|---|---|
| First-time downloads | **204** (+23 redownloads) | all organic, £0 spend |
| App Store conversion rate | **21.9%** | the listing converts well — the leak is *post-install* |
| Impressions / product-page views | 1.81k / 600 | top-of-funnel is thin — what spend feeds |
| Proceeds | **~$80** (ASC, USD) | across 17 in-app purchases |
| D7 download→paid | **1.06%** | the conversion cliff |
| D35 download→paid | **2.6%** | improves with time, still low |

**The read:** the store listing already converts (**21.9%**) and installs arrive with **zero spend** — **the money leaks *after* install** (only ~1% pay by D7, climbing to 2.6% by D35). That's exactly what the now-shipped activation fixes target, and exactly why we fix the bucket *before* scaling spend. It also shows the top-of-funnel is starved (1.81k impressions in 90 days) — the part paid UGC is built to feed.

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

### Why UGC is the lead channel (not search)
- **UGC-style video out-performs polished brand ads** on TikTok/Reels — lower CPMs, higher watch-through, and it's the proven fintech wedge (Cleo built on exactly this).
- **TikTok Spark Ads boost an *organic* post**, so the paid impression carries the original video's social proof (likes/comments/shares) — typically **£1–3 CPI** vs ASA Finance **£4–5+**.
- The Solon voice call is a **category-of-one demo** — it only works as *content you watch*, not a search keyword. UGC is how it spreads.
- Economics favour **volume + amplification**: expect ~1-in-15 clips to pop. Cheap to produce many, then put money only behind winners.

### Subscriptions (RevenueCat State of Subscription Apps 2025/26)
- **Trial length is decisive:** 17–32 day trials convert **42.5%**; trials **under 4 days only 25.5%.** → **Your 3-day trial is likely costing you conversion. Test it.**
- **80% of trial conversions happen on Day 1** → the first-session aha is everything.
- AI apps "print money — *but only if they stand out*" (rev/install >$0.63). Your Solon voice angle is the stand-out.
- Winner-take-all: top 5% of new apps earn **400×** the bottom 25% → execution/retention > spend.

### UK creators & UGC (Influee / Charle / Limelight, 2026)
- **Nano (1K–10K):** £40–250/post · **Micro (10K–50K):** £100–500/post · TikTok nano video £20–160.
- **UGC-only deals** (raw clips for *you* to post/whitelist, no posting on their page) run **~£30–120/video** — cheaper than sponsored posts and gives you ad-ready creative + usage rights.
- **Gifted-first is standard** for nano/micro → gift Pro + affiliate code + a small usage-rights fee, minimal cash.
- Personal-finance creators command a premium → target nano/early-micro money creators.

---

## 2. What we do with the money (£3,350 paid · UGC-led)

| Line | Budget | Channel | Researched cost | Expected installs |
|---|---|---|---|---|
| **Phase 0 — Wk 1–3 "fix the bucket"** | **£100** | ASA brand-defence test + UGC kit/tooling setup | brand CPT ~£1, 73% CR | ~60 (+ validates tracking) |
| **UGC creator content** | **£1,000** | 8–12 UK money nano/micro creators — **gifted Pro + affiliate code + usage rights**; raw clips to whitelist/Spark | £30–120/clip UGC, £50–150 sponsored | ~200–500 (the unit that can pop) |
| **UGC production** | **£450** | founder-face kit, editing, hooks, props, multiple variants/wk | — | feeds all organic |
| **TikTok Spark Ads** | **£900** | boost **only** your best-performing *organic/UGC* videos | £1–3 CPI | ~300–600 |
| **TikTok Live giveaway** | **£350** | prize draw on Live — entry = download + follow + comment, drawn live | spiky; CPI swings with concurrent viewers | ~100–300 (+ follower spike) |
| ASA — brand defence | £250 | "stash ai" + variants (stop competitors poaching) | ~£1.50 effective, ~100% incremental | ~120–250 |
| ASA — generic discovery test | £200 | "ai money coach", "split bills app" + **Custom Product Page** | UK finance CPI ~£4–5 | ~40–50 |
| Referral reward float | £100 | double-sided 14-day Pro payouts | ~£0 marginal | viral multiplier |
| **TOTAL** | **£3,350** | **UGC + TikTok ≈ 80% of paid** | | **~820–1,260 paid + organic + referral** |

**Sizing the ask (the number to give the funder).** Non-dilutive (no equity), and the funder asked what I need — so it's built bottom-up, then rounded to a clean £5k:

| Item | Amount |
|---|---|
| Paid acquisition (UGC-led table above) | £3,350 |
| Tooling, gifting & setup (Resend email, CapCut/editing, creator gifting, CPP design, affiliate/link tracking, ASA setup) | £750 |
| Contingency (~27% — creator rates + CPI swing, plus runway to keep testing UGC hooks) | £900 |
| **The ask (90 days)** | **£5,000** |

So the ask is a clean **£5,000**. **Contingency is the only soft line** — it can flex down to run leaner (→ ~£4.4k) or hold for headroom; everything above it is committed. The §0 rule holds regardless: **don't spend the contingency on ads pre-retention** — it exists to absorb creator-rate/CPI variance and to keep producing UGC long enough to fix the bucket and find the hook that pops.

---

## 3. The sequence (the sequence IS the strategy)

### Phase 0 · Weeks 1–3 · "Fix the bucket" · ~£150
**App (precondition for spend) — ✅ BUILT & SUBMITTED:** every Phase-0 fix (AI-aha-on-first-load #1+#2, activation instrumentation #3, ungated weekly report + reworded push #4, daily-insight streak #5, one free Solon call #7, referral loop #6) plus the lifecycle drip, screenshot scanner, Strategic-Audit redesign, weekly budgets and redesigned PDF export is consolidated into **v2.0.4 (build 82), submitted to App Store review on 17 Jun, auto-releasing on approval.** *(All detailed in GROWTH_PLAN_90DAY.md §4.)*
**Status (17 Jun):** activation events have fired since 14 Jun on the early cohort, but the full post-fix set only reaches the public when **2.0.4 goes live (~1–2 days' review, then auto-release)**. **Two open items before the gate can be trusted:** (a) confirm 2.0.4 is approved and actually rolling out so the cohort grows; (b) fix the `sign_up`↔`atlas_message_sent` identity stitching so the session-1 activation funnel stops reporting a false 0. **First clean post-fix D7 read lands ~1 week after 2.0.4 is live** — that's the gate-decision date.
**Marketing/ops (kick off the UGC engine):**
- **Recruit 8–12 UK money nano/micro creators** — gifted Pro + affiliate code + small usage-rights fee; brief them on the Solon-call hook.
- **Start the founder-face TikTok cadence 4–6/wk** → cross-post to Reels. Ride the hooks in §4.
- Build **Custom Product Pages** (Solon call → Audit ring → AI insight) for ASA. +6% CR for free.
- **Deploy the lifecycle drip** (D0–D14) — **Path B: Expo push + pg_cron + Resend email** (edge fns written, need deploy + hourly cron). This is where 3%→20% is actually won.
- **ASO refresh:** title `Stash AI` (drop the contested "AI Money Coach" descriptor), subtitle `Stop overspending. Split bills` (anti-impulse). Never lead on "stash" generic (trademark).
- Push **Android 12-tester opt-in** (£0) to unlock the production track. **Re-pull true RevenueCat baseline** (active subs, trial→paid, A/B status).

**EXIT GATE:** D7 ≥25% and session-1 activation ≥40% before scaling. If not met → hold paid, keep producing UGC + fixing.

### Phase 1 · Weeks 4–8 · "Run the UGC engine + amplify winners" · ~£2,000
- **UGC at full tilt:** creator clips + founder cadence feeding TikTok + Reels; whitelist/Spark-boost **only** the videos already proven organically (don't boost cold).
- 4–6 gifted creators live with affiliate codes; collect raw clips for ad use.
- **£350 TikTok Live giveaway** once the cadence has traction (don't run it cold — needs concurrent viewers to convert). Entry = download + follow + comment so it compounds installs *and* follower count; draw the winner live on the back of a hook that's already popping. Check TikTok's promotion/giveaway rules; keep the mechanic simple.
- Run the **hybrid paywall A/B** now that activation is fixed (fair comparison). Measure payers against the **active** denominator (target 8–12%, stretch 20%).

### Phase 2 · Weeks 9–13 · "Scale the winner" · ~£1,200
- Pour Spark spend into the single best-performing UGC angle/creator + referral float.
- Lock winning paywall arm; kill the loser. Mirror winning creative to Google Play if testers cleared.

---

## 4. Two UGC engines (these are the creator briefs)

The campaign runs on **two distinct content engines** — one for awareness, one for installs. Brief both; let winners surface.

**Engine A — Solon, the "wow" (stops the thumb → awareness).** Wedge: **"Call Solon before you splurge — he talks you out of it."**
1. **"I called an AI to talk me out of a £200 impulse buy"** — record a real Solon call. #1 differentiator.
2. **"My AI money team rated my finances 34/100"** — Strategic Audit reveal reaction.
3. **"AI roasted my subscriptions"** — brutal-honest over the tracker.
4. **"3 things my AI noticed that my bank never told me."**
5. **"My private-banking statement, except I'm broke"** — PDF export reveal.

**Engine B — Group goals, the viral loop (drives *installs*, because it needs friends).** Wedge: **"The holiday never makes it out of the group chat."**
6. **"Every year we 'plan' a trip in the group chat. Every year it dies"** → cut to the STASH group goal, £ ticking up, then the booking.
7. **"Send this to the friend who always says 'we should go somewhere' and never does."**
8. **"My group chat saved £900 for Ibiza and I'm shook"** — reaction over the goal-chat (progress bar + AI £-highlight + transaction chip).
9. **"Split the bill without the awkward 'who owes what' text."**

Engine B **is** the referral loop: joining a shared goal is the invite (both sides get 14-day Pro on the friend's activation), and the caption CTA — **"tag your group 👇"** — turns comments into installs.

> **Precondition before spending behind Engine B:** the invite → join-goal deep-link must drop friends straight into the shared goal + chat (no cold onboarding wall) — otherwise the viral click leaks at the exact W1 activation cliff this plan is built around. Verify it before pouring creator spend here.

**Briefing:** Engine A suits solo / founder-face creators; **Engine B needs friend-duos / flatmate / couple creators** — the format *is* the relationship. Same hook menu to everyone; ~50/50 founder-face vs creator UGC; trending sounds; expect ~1-in-15 to pop. Seasonal evergreen calendar for Engine B: summer holidays → festivals → weddings / stag-hen → Eid → Christmas.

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

> **UGC discipline:** track a **hook hit-rate** (clips clearing ~10k organic views ÷ clips posted; ~1-in-15 is normal) and **never put Spark spend behind a video that hasn't proven organically.** Paid amplification follows proof — it doesn't replace it.

> **Tag the TikTok Live giveaway cohort.** Prize-draw entrants are low-intent and will drag D7 retention / session-1 activation down for that week — which would falsely trip your Phase-0 gate and red lines. Capture entrants as their own PostHog cohort (e.g. an `acquisition_source = tiktok_live_giveaway` property set at install) and **read KPIs #1, #2, #5 with the giveaway cohort excluded.** Track the giveaway separately on its own funnel (installs → D7 → trial) so you can judge whether the £350 actually bought retained users or just a vanity download spike.

---

## 7. This week
1. **Confirm v2.0.4 (build 82) approval + auto-release** — it's in review since 17 Jun; watch for the approval email and verify it releases.
2. **Fix the `sign_up`↔`atlas_message_sent` identity stitching** so the session-1 activation funnel stops reading a false 0.
3. **Recruit 8–12 UK money nano/micro creators** (gifted Pro + affiliate code + usage rights); send the §4 hook menu.
4. **Film the Solon-call TikTok (hook #1)**; start the 4–6/wk founder-face cadence, cross-post to Reels.
5. Build **Custom Product Pages** + ASO refresh; set up ASA (brand defence first).
6. **Deploy the lifecycle drip** (Path B: Expo push + pg_cron + Resend) and finalise the D0–D14 copy.
7. Re-pull RevenueCat baseline; push Android 12-tester opt-in; stand up the trial-length A/B.

---

## 8. The moat — where Solon goes next (next-raise bet, NOT in the £5k)

Solon's endgame is **the AI that intervenes in your real spending, by voice** — a can't-copy USP. Feasibility is tiered, and only Tier 1 is on the roadmap this round:

| Tier | What it is | What it needs | When |
|---|---|---|---|
| **1 — Post-spend intercept** | Solon calls minutes after a flagged impulse buy: *"You just dropped £85 at ASOS at 1am — was that the goal money?"* | Bank-linking (read-only AIS) + transaction webhooks — **already scaffolded** (Stripe FC / Plaid) | Next (post-£5k; US/CA first) |
| **2 — True pre-purchase interception** | Solon call / cooling-off gate *before* the payment clears, so you can actually stop it | A **STASH-issued card** (card-issuing / BaaS) — regulated (e-money/FCA, safeguarding); the parked custody path | Series-A bet |

**Honest constraints:** read-only bank-linking can only *see* transactions after they post — it cannot block a payment, so true interception (Tier 2) requires issuing the card the user spends through. And the UK (highest ARPU) is the **sales-gated** bank-linking market (Yapily), so Tier-1 demos land in **US/CA first**.

**Why this matters to the raise:** this £5k round's job is to prove retention + that the UGC / voice + group-loop wedge works. **Tier-1 interception is the flagship USP we earn the right to ship once retention is proven; Tier 2 is the Series-A-shaped bet.** We are deliberately **not** gating the £5k campaign on bank-linking.

---

> **The money's job is to manufacture proof (UGC), survive long enough for the now-shipped fixes to lift retention, and let organic + referral compound — then amplify only what's already working. Win D7 retention and every other number follows.**
