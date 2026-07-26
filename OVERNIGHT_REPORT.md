# Overnight Report — 2026-07-26

**Handoff:** investor three-vertical plan (sell / white-label / scale) + funding asks + presentation; assess pending product work.

## Task status

1. ✅ **Ground-truth metrics pull** — live queries, all dated in the doc.
   Headlines: 227 users · 76 MAU / 39 WAU (33% of all-time still active monthly) · **4 signups in 30 days — acquisition flatlined** · D7 retention **9.6%** (n=115) · Atlas 37 msgs/4 users, Solon 10 calls/1 user in 30d (AI features barely discovered) · GB App Store **5.0★ × 3 ratings** · MRR ~£37–44 / 6–7 payers (RevenueCat as recorded 29 Jun–2 Jul — **refresh morning-of-meeting**).
2. ✅ **Tech-asset + pending-work inventory** — 66 live edge functions (4 open-banking integrations, statement-AI + Spending Score, voice stack, 9-fn split-bill, lifecycle CRM, dual billing rail), 12-tab app, 7-language i18n.
   **Biggest product finding: live App Store build is 2.0.8 (3 Jul) while the repo is at 2.1.2 — ~7 weeks of finished work (referral fix, activation aha-onboarding, push CRM, PMF survey, settle-up) has never reached users.** The 2.1.0 build submitted 7 Jul never went live — check App Store Connect (in review / rejected / pending developer release?).
3. ✅ **Plan document** — [INVESTOR_PLAN_THREE_VERTICALS_2026-07-26.md](INVESTOR_PLAN_THREE_VERTICALS_2026-07-26.md) (commit `2031600b`). Verticals: A Sell (£1.5–3k now; £20–80k today → £180–480k+ after traction, per Acquire.com multiples), B White-label/API (£3–6k now, £25–60k long; statement-API first, £5–15k B2B MRR target), C Scale (existing £9k/£30k SEIS plan unchanged + explicit founder-pay milestones). Combined ask: **£12–15k now · £30k year-1 · £60–120k year-2**, path chosen at the month-3/4 gate.
4. ✅ **Presentation** — [INVESTOR_DECK_THREE_VERTICALS_2026-07-26.pptx](INVESTOR_DECK_THREE_VERTICALS_2026-07-26.pptx) — **v2 "roadmap edition"** (commit `84d6815b`, supersedes `7850d5ac` after your feedback): sale reframed as *eventual* exit (months 18–30, £5k+ MRR process trigger), and each track is now a step-by-step roadmap table — steps × timeframe × cost × **support needed** × target numbers. Now **18 slides** (v2.1): added the **engagement-engine slide** per your note — founder-led content (3–4 posts/wk, £0, UGC amplifies what works) + social challenges v1 (no-spend weekend / savings sprint / under-budget week; reuses live friends+goals+push+referral rails, ~2–3 wks founder build) with targets: 30% of WAU in a challenge by month 3, challenge-cohort D7 ≥ 2× baseline. Same additions in the plan doc (Step 0.5). 4 charts, 5 roadmap tables. Visually verified slide-by-slide; archive integrity checked.
5. ✅ **This report** + runs.log entry.

## ⏸ Needs your approval / action (queued, not done — per overnight rules)
- **Push to origin** — commits `2031600b` + `7850d5ac` are local-only (no-push rule overnight; also the push-to-main classifier needs you anyway).
- **Refresh RevenueCat MRR/payers the morning of the meeting** (2 min) — deck cites late-June/early-July figures.
- **Check ASC status of the 2.1.0 submission** — it's the blocker on the entire £0 "ship the backlog" sprint (deck slide 4).
- Founder-only calls the plan flags: approve the £0 sprint list, add-on scope (£12–15k vs £9k), Play service-account key for Android.

## Discovered along the way (follow-ups, not acted on)
- PMF survey has **0 responses** — expected: the survey UI never shipped (it's in the unreleased train). It'll start collecting after 2.1.x releases.
- Referral loop on the LIVE build is still the broken pre-2.0.9 one — worth stating to the investor as "fixed, releasing this week", not "fixed".
- iTunes lookup default (US) storefront shows 0 ratings — GB shows 5.0★×3; always quote GB.
- LibreOffice isn't installed on this Mac (pptx→pdf validation used the playwright render path instead). `brew install --cask libreoffice` if you want direct pptx thumbnails in future.

*All numbers in doc+deck agree with each other; provenance section at the bottom of the plan doc lists every source + date.*
