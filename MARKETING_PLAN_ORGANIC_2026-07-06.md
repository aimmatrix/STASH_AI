# Organic Marketing Plan — Pre-Funding, Zero/Low Budget
**Date:** 2026-07-06 · **Owner:** Ammad (founder) · **Status:** Active plan until tranche-1 funding lands and paid ads unlock
**Companion docs:** `FUNDING_PLAN_2026-07-02.md` (spend gates), `GROWTH_PLAN_90DAY.md` (constraint analysis), `AUDIT_REFERRAL_SOLON_COST_PERF_2026-07-02.md`

---

## 0. Where we actually are (baseline, verified 2026-07-06)

| Fact | Value | Source |
|---|---|---|
| Live App Store version | 2.0.8 (2.0.9/89 submitted, awaiting your ASC release click) | iTunes lookup |
| App Store ratings | **0 ratings** | iTunes lookup |
| Users | ~224 (late June) | PostHog |
| Session-1 activation | ~8% | PostHog |
| D7 retention | ~10% | PostHog |
| Paying | 6 paid + 1 trial, ~£37 MRR | RevenueCat |
| Referral redemptions ever | 0 (loop was broken; fixed in 2.0.9) | Four-track audit + this session's verification |
| Freemium → paid conversion | ~2.7% (healthy — willingness to pay is proven) | PMF assessment |

**The honest read:** the product converts fine once people activate. The two problems are (1) almost nobody knows the app exists, and (2) until 2.0.9 ships, the fixes that make new users stick aren't in their hands. This plan attacks #1; releasing 2.0.9 closes #2.

### Leaky-bucket status: CODE-COMPLETE ✅
Everything from the July audits is built, tested (1401/1401 jest), deployed server-side, and in build 2.0.9 (89): free-action quotas, instant cold-start dashboard, activation-gated rating push, referral failure surfacing, watermarked share cards with referral code, recipient-side referral capture (deep link + clipboard + typed code), and a working friend-facing landing page (`stash.astraai.co.uk/add-friend/*` — verified live: renders the code, saves it, routes to App Store; AASA covers the path so installed users deep-link straight in).

**Three remaining leaks are operational, not code:**
1. **🔴 Release 2.0.9 in App Store Connect** (create release from TestFlight build 89 → submit for review). Every fix above is inert until this ships. This is the single highest-leverage action in this document.
2. **🟡 Flip `INACTIVITY_PUSH_ENABLED` ON** once 2.0.9 is approved. The 2/7/21-day win-back ladder is built and dormant. With organic traffic incoming, dormant-user recovery is free retention. Founder call — my recommendation is ON.
3. **🟡 0 ratings kills conversion of every visitor you earn.** The activation-gated rating push in 2.0.9 starts fixing this passively; the playbooks below add active asks.

---

## 1. Positioning — the one sentence everything hangs off

> **"Call your AI money coach before you splurge."**

Anti-impulse-spending is the wedge (per the 2026-06-24 positioning pivot). Not "another budgeting app" — the *only* app where you literally phone an AI before buying the thing. Every piece of content should ladder to this: Solon talking someone out of (or into) a purchase is inherently filmable, funny, and shareable in a way that budget charts are not.

**Message hierarchy:**
1. Hero: Call Solon before you splurge (voice, drama, verdicts)
2. Support: Atlas knows your actual numbers (screenshot scanner, real budgets, "can I afford this?")
3. Social: split bills, shared goals, money-personality story cards

**⚠️ Trademark constraint:** "Stash" carries SEVERE risk (`TRADEMARK_REPORT.md`) and a rebrand is underway. Therefore: **build the audience on YOU, not the app name.** Founder-face content, handles like @ammad.builds / @moneycoach-style names that survive a rename. Don't buy stash-branded domains, don't tattoo "Stash AI" into channel names. The app link in bio can change overnight; a 10k-follower account can't.

---

## 2. Goals & scorecard (weekly, 8 weeks)

North-star: **activated installs per week** (user completes onboarding + first coach interaction — PostHog Action 139081).

| Metric | Now | Week 4 | Week 8 (paid-ads gate) |
|---|---|---|---|
| Installs / week | ~10–15 | 75 | 200 |
| Session-1 activation | 8% | 15% | ≥20% |
| D7 retention | 10% | 15% | ≥20% |
| App Store ratings | 0 | 10 | ≥25 (4.5★+) |
| Referral redemptions / week | 0 | 3 | 10 (loop measurably working) |
| Founder content posted / week | 0 | 10 | 10 (sustained) |

The Week-8 column doubles as the **"safe to pour money in" gate** — matching the FUNDING_PLAN gated-spend doctrine. If activation and D7 are still <15% at week 4 despite 2.0.9, we stop and fix product before making more content. Review every Monday against PostHog dashboard 748032 ("Activation & Retention").

---

## 3. Channel playbooks

Priority order for a solo founder with limited hours: **TikTok > Reddit > X > YouTube Shorts (repurpose) > LinkedIn > Instagram (repurpose)**. TikTok is primary because the product demo (a phone call with an AI about money) is native short-video material and UK fintech TikTok is a proven arbitrage (Monzo/Emma/Plum all grew there).

### 3.1 TikTok — primary channel (5 posts/wk + 1 Live/wk)

**Account setup (day 1):** founder-personal handle. Bio: "I built an AI you call before you splurge 📞 · UK". Link-in-bio → `stash.astraai.co.uk/add-friend/<your-username>?ref=<YOUR_CODE>` — this makes **your own referral code the attribution tag for all social traffic** (redemptions with your code ≈ social-driven installs, visible in Supabase; and every convert gets 14 days Pro, sweetening the CTA).

**Three content pillars (rotate, 5/wk):**

1. **"Solon, can I buy this?" (2/wk — the hero format).** Screen-record or film yourself calling Solon about a real purchase: "£90 gym membership I'll use twice", "PS5 on payday", "third takeaway this week". The hook is the verdict. 15–40s. Variants: viewers comment purchases, you call Solon about them next video (infinite comment-driven content), duet/stitch impulse-buy hauls with Solon's verdict.
2. **Money confessions & receipts (2/wk).** Screenshot-scanner reactions ("I scanned my bank screenshot and the AI found £212/mo of subscriptions I forgot"), money-personality results, "my audit score was 34/100". Relatable shame+redemption arc. These naturally show the product without being an ad.
3. **Build-in-public founder story (1/wk).** "I'm 20-something building a money app from my bedroom, week 3: we have 6 paying users and I'm not embarrassed." Raw numbers perform. This pillar also feeds LinkedIn/X and builds the pre-funding narrative investors see.

**Hooks bank (first 1.5s decides everything):**
- "I let an AI control my spending for 30 days"
- "POV: you have to phone your money coach before every purchase"
- "This app just roasted my bank statement"
- "My AI said no." (show the call)
- "£37 MRR. Here's everything I'm doing about it." (build-in-public)

**TikTok Live (1/wk, 45–60 min):** "Call my AI about YOUR purchase" — viewers drop a purchase in chat, you call Solon live and let it rule. Interactive, zero prep, and Lives get pushed hard for small accounts. Do it same day/time weekly (e.g., Thursday 7pm UK).

**Rules:** post at UK evening times (12pm / 6pm / 9pm); reply to every comment for the first hour; never post a raw app-demo screen recording with no face or voice — founder face/voice-over always.

### 3.2 Reddit — highest-intent channel, strictest rules (3–4 contributions/wk)

Reddit hates promotion and rewards genuine value. The play is **90% value, 10% presence**, over weeks.

**Target subs:** r/UKPersonalFinance (1M+, NO self-promo — value comments only, build karma), r/povertyfinance, r/Frugal_UK, r/personalfinance (US, watch for later), r/SideProject + r/EntrepreneurRideAlong + r/SaaS (build-in-public posts WITH app link — allowed), r/apphookup + r/iosapps (launch-style posts allowed), r/ChatGPT + r/ArtificialIntelligence ("I built an AI you phone before impulse buying" demo posts do numbers).

**Weekly rhythm:** 3 genuinely helpful comments in UKPF threads about budgeting/impulse spending (no links, flair yourself as an app builder only if asked); 1 post/wk in a promo-tolerant sub rotating: build-in-public numbers post → demo video post → "I analysed 224 users' spending patterns, here's what I learned" data post (anonymised, aggregate — these get big).
**Never:** link-drop in UKPF, astroturf, or use multiple accounts. One ban is permanent reputation damage.

### 3.3 X/Twitter — build-in-public + fintech community (daily, 15 min)

- Daily: one tweet. Rotate: metric screenshot with lesson / Solon-call clip (native video) / product decision explained / hot take on budgeting apps.
- Weekly: one thread — "Week N building an AI money coach: MRR £X, installs Y, what worked/what didn't." The build-in-public fintech niche (indie hackers, UK fintech Twitter) is small but dense with amplifiers and investors — **this channel is also your funding-round warm-up.**
- Engage 10 min/day with UK fintech + indie-hacker accounts (reply guy strategy — replies to big accounts outperform your own posts at 0 followers).

### 3.4 YouTube — Shorts (repurpose) + 1 longform/month

- Shorts: re-upload the 3 best TikToks/wk (strip watermark — export raw from CapCut). Zero extra production cost; YouTube Shorts is the second algorithmic-discovery surface and compounds into search.
- Longform (1/month, 8–12 min): searchable evergreen — "I built an AI money coach — full demo", "How I track spending with AI (2026)", "Emma vs Snoop vs my own app". These rank in Google/YouTube search for months and are the only content here with a durable shelf life.

### 3.5 LinkedIn — founder narrative (2 posts/wk)

Audience: investors, fintech operators, press. Repurpose the weekly X thread as a LinkedIn post + one product-lesson post ("What 224 users taught me about impulse spending"). This is where the funding conversation gets warmed; treat every post as something a prospective angel might read. Comment on UK fintech founders' posts 5×/wk.

### 3.6 Instagram Reels — pure repurpose (3/wk, 10 min total)

Cross-post the TikToks. No native strategy yet; it exists so the handle is claimed and the content compounds.

---

## 4. The content engine — how you actually sustain 10 posts/wk solo

**Batch day (Sunday, 3–4 hrs):** film 5 TikToks in one sitting (one setup, five scripts), cut in CapCut, schedule via TikTok/Meta native schedulers. Write the week's X thread skeleton and LinkedIn posts from the same material.
**Daily (30–45 min):** post/engage per the rhythm above. Morning: X + comment replies. Evening: Reddit value comments.
**Thursday evening:** TikTok Live (the only unbatchable slot).

**Total: ~8–10 hrs/week.** If you can only do half, cut in this order: Instagram → LinkedIn 2nd post → YouTube longform. Never cut TikTok pillar 1 or Reddit.

**First 14 days, day by day:**

| Day | Action |
|---|---|
| 1 | Release 2.0.9 in ASC. Claim handles (TikTok/IG/YT/X if needed). Set link-in-bio with your referral code. |
| 2 | Film batch #1 (5 videos: 2× Solon-call, 2× confession/scanner, 1× build-in-public intro "I built this, here's the £37 MRR truth"). |
| 3 | Post TikTok #1 (best Solon call). Cross-post YT Short + Reel. First X thread: "Day 1 of growing my AI money app in public." |
| 4 | TikTok #2. 3 UKPF value comments. Reply to everything. |
| 5 | TikTok #3. LinkedIn post #1 (founder story). |
| 6 | TikTok #4. r/SideProject build-in-public post with demo video. |
| 7 | TikTok #5. Review week-1 numbers in PostHog; note which video won. |
| 8 | Batch #2 — double down on whichever pillar won week 1. |
| 9–13 | Same daily rhythm; add first TikTok Live on day 11 (Thursday). |
| 14 | Week-2 scorecard vs §2 table. Post the numbers publicly (X + LinkedIn) — the transparency IS the content. |

---

## 5. In-app loops that multiply every visitor (all live in 2.0.9)

- **Referral (dual 14-day Pro):** now works end-to-end — share sheet sends the universal link + code, landing page converts, clipboard/typed capture covers fresh installs. Mention it in every video CTA: "link in bio gets you 2 weeks Pro free."
- **Watermarked story cards:** every shared money-personality/identity card now carries `stashai.app · <code>`. Push users to share (it's a viral surface you don't have to make content for). Consider a video: "share your money personality" trend-bait.
- **Rating push:** activation-gated, fires automatically. Supplement: personally DM/email your ~20 most-active users (PostHog → persons) asking for an honest review this week. 10 ratings changes the listing's conversion immediately.
- **Lifecycle emails/pushes:** D0–D14 drip is live; win-back ladder awaits the kill-switch flip (§0).

## 6. ASO — free, compounding, do once then monthly

- **Today:** the 15 ready 1320×2868 screenshots on disk ride the 2.0.9 release — make screenshot #1 the Solon call ("Call your AI before you splurge"), not a dashboard. First screenshot ≈ 60% of listing conversion.
- **Keywords:** current title "Stash AI: Finance Tracker" targets a hyper-competitive term. Test subtitle/keyword field around underserved intent: "impulse spending", "AI money coach", "spending accountability", "budget coach". (Post-rebrand, bake the wedge into the title.)
- **Ratings ≥25 @ 4.5★** is both an ASO lever and the paid-ads gate.
- Monthly: check impressions→product-page→install conversion in App Store Connect; iterate one element at a time.

## 7. Measurement — how we know it's working

App Store attribution for organic social is inherently lossy; use these proxies:
1. **Your referral code = social attribution.** Redemptions of your code (Supabase `referrals` table) ≈ installs from link-in-bio.
2. **Weekly install count** (App Store Connect) vs content log — correlate spikes to specific videos.
3. **PostHog dashboard 748032** — activation & retention weekly; the §2 scorecard reviewed every Monday.
4. **Content log** (simple sheet): date, platform, hook, views, comments, installs that week. After 4 weeks you'll know your winning format with real data instead of vibes.

## 8. Risks & pre-commitments

- **Rebrand timing:** if the rebrand lands mid-plan, audience survives (it's on you, not the name) but ASO resets. Don't let rebrand block content — start now on the founder brand.
- **Bandwidth:** 10 posts/wk fails if treated as 10 separate efforts. Batching is the plan's load-bearing wall.
- **The 4-week checkpoint is binding:** if activation/D7 haven't moved by week 4 *with 2.0.9 live*, stop making content and go back to product. Pouring users into a bucket that still leaks — organically or paid — is the one mistake this plan exists to prevent.
- **Paid-ads gate (from FUNDING_PLAN):** no ad spend until the Week-8 column in §2 is green. When it unlocks, the winning organic hooks become the ad creative — organic is the creative-testing lab paid ads inherit.

---

## Do-this-now checklist (this week)

- [ ] **Release 2.0.9 (89) in App Store Connect** — everything else is downstream of this
- [ ] Decide `INACTIVITY_PUSH_ENABLED` → recommend ON after 2.0.9 approval
- [ ] Claim founder-personal handles; set link-in-bio with your referral code
- [ ] Sunday: film batch #1 (scripts in §4)
- [ ] DM your 20 most-active users for App Store reviews
- [ ] Start the content log sheet
