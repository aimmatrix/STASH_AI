# Stash AI Ltd — Company Roadmap

**Drafted:** 2 September 2026
**Entity:** STASH AI LTD, company number 17428170, England & Wales, incorporated 29 August 2026 (SIC 58290)
**Owner:** Founder / sole director
**Status:** DRAFT for founder review. Every date, number and claim below is sourced from documents already in this repo; conflicts between those documents are called out rather than papered over (see §10).

This roadmap runs from incorporation to the end of the company's second financial year (31 August 2028). It is organised as five phases, each with an entry gate, a small set of exit criteria, and the statutory deadlines that fall inside it. The product-level phase plan in `.planning/ROADMAP.md` is stale (Phase 2 shipped on 2026-05-16 and is still marked "proposed"); this file supersedes it as the top-level plan.

---

## 1. Where we are on 2 September 2026

**Company.** Four days old. Sole-trader trading history since ~February 2026. Registered office is the founder's home address; public docs identify the company by name + number and `support@astraai.co.uk` only (deliberate). Legal documents, marketing site, subprocessor record and app terms were all re-pointed at the Ltd on 29 August (commit `37339469`). No business bank account, accountant, ICO registration, Corporation Tax registration, SEIS advance assurance, or IP assignment is recorded anywhere in the repo.

**Product.** iOS live on the App Store (app 2.1.10, build 111, bundle `com.ammadd04.stashai`). Android built, **not live** (Play URL 404s; alpha track only). Seven languages, 76 Supabase edge functions, 260 migrations, 246 Jest suites / ~3,670 tests green, no CI. Free-Pro promo for every user ends **1 October 2026**.

**Traction (11–16 Aug snapshot).** ~236 registered users (the 25 Aug dossier says "just under 300"), ~76 monthly actives, **£40 MRR** from 6–7 payers, 2.7% free-to-paid, **D7 retention 9.6%** against a self-set bar of 18–20%. Signups ~4–5 per month since marketing was deliberately paused. £0 spent on marketing to date. Running costs £244/month.

**Funding.** Nothing recorded as received. Two incompatible structures are on the table at once: a SEIS-compatible advance subscription (£9k "already agreed" + gated £21k; £450k cap, 20% discount, six-month HMRC longstop) and a ~£15k no-equity gift (16 Aug deck). A £3k-for-0.7% memo (12 Aug) also exists. A monthly one-page report to whoever funds is promised from **1 October 2026**.

**Bank linking.** UK account-information is regulated (FCA authorisation or appointed-agent status required); every provider's onboarding is company-shaped, which the Ltd now unblocks. Salt Edge test access was **refused on 2 September** — their Partner Program requires the legal entity to have operated for at least a year before it can be appointed as an agent, and the Ltd is four days old. The integration has been removed from the codebase; they invited a re-approach once the company clears twelve months (≈ September 2027). Stripe Financial Connections client wired 31 Aug but needs a native rebuild. TrueLayer AIS/PIS code deployed but client flag off pending production approval. Enable Banking is EEA-only and must not be used for UK. Custody/wallets researched and rejected at this size (~£57k year one).

**Known-unsafe items in production.** RevenueCat webhook fails open (anyone can forge or revoke Pro) — fix written 19 Jul, not applied. Free pot/goal caps enforced client-side only. Four independent sources of "is this user Pro". PostHog and affiliate tags are inert in store builds (secrets missing from EAS production). Transactional email is scaffolded but never armed, and Supabase warned on 12 Aug that bounces may get sending restricted, which would silently break password reset. `lifecycle-push` has been silent since 11 July.

---

## 2. Operating rules for the whole roadmap

These are the founder's own gates, restated so the phases below inherit them.

1. **No scaled paid acquisition until D7 retention clears 18–20%.** Below that, capital goes to product and content, not ads.
2. **Any ad above £3 per install is killed the same week.** Blended CPI target ≤ £4.50.
3. **Quote "payers as % of active users", never "% of downloads".** Base case 8–12%, stretch 20%.
4. **B2B / white-label folds back into the consumer track if three design partners are not integrated by month 4** (i.e. by ~January 2027).
5. **A sale is prepared quietly and only triggered at £5k combined MRR.**
6. **Never route international students to public funds or extra shifts.** Gated at source, not in tone.
7. **Read-only stays read-only.** No custody, no EMI, no holding user money before Series A.
8. **Ship nothing in metadata that the reviewed binary does not do** (Apple rejects it).
9. **Every production write is staged, then executed in the documented order.** Functions before migrations = a system that looks deployed and sends nothing.

---

## 3. Phase 0 — Stand the company up (September 2026)

**Goal:** turn a four-day-old registration into an operating company that can sign a bank-aggregator contract, take investment, and survive an HMRC or ICO letter. Most items are cheap; the cost of skipping them compounds.

### 3.1 Statutory and financial

| Item | Deadline | Notes |
|---|---|---|
| Register for Corporation Tax with HMRC | within 3 months of starting to trade → **by 29 Nov 2026** | Trading start = incorporation, since the Ltd took over an active business. Do it now. |
| Open a business bank account in the company's name | September | Needed before any funding lands; the gift plan promised "its own account, tracked line by line". Starling / Tide / Monzo Business open in days. |
| Engage an accountant | September | Promised "when the company incorporates". Brief: sole-trader → Ltd transition, SEIS, R&D relief eligibility, director pay, VAT threshold, first accounts. |
| Tell HMRC the sole-trader business ceased and moved to the Ltd | with 2026/27 Self Assessment | Accountant handles; keep the cessation date = 29 Aug 2026. |
| Decide director remuneration | September | Pitch decks say "no salary". If that holds, no PAYE registration needed yet. Get the accountant's view on a nominal salary for NI credits. |
| ICO data-protection fee registration | September | Stash AI Ltd is now the named data controller for financial and voice data; the fee (~£52/yr, tier 1) is a legal requirement, and the ICO is not mentioned anywhere in the repo. |
| Founder → company IP assignment | September | All code, brand, content and domains were created by the founder personally. Investors and SEIS both expect a signed assignment. One short deed. |
| Check the PSC register and registered email at Companies House | September | Confirm the founder is listed as the person with significant control and that the registered email address is one you read. |
| Transfer supplier accounts to the company | September–October | Apple Developer (see 3.3), Google Play, Supabase, RevenueCat, Expo/EAS, Namecheap domains, Google Workspace, Resend, Sentry, PostHog, Stripe. Billing and legal names → Stash AI Ltd. |
| Calendar the recurring deadlines | now | See §9. |

### 3.2 Funding structure — one decision, this month

Pick **one** of the two live structures and retire the other. They cannot coexist on the same cap table without an accountant reconciling them, and the SEIS advance-subscription route has a six-month HMRC longstop that starts the day money lands.

- **If equity (SEIS ASA):** file for **SEIS advance assurance** as soon as the accountant is engaged (company is now eligible; must be under 3 years old and under £350k gross assets, both true). Prepare a shareholders' agreement and the IP assignment before any money moves.
- **If gift:** document it as a gift in writing, ring-fence it in the business account, and drop every equity reference from the live decks. The £30k SEIS deck stays in a drawer.

Either way: **first monthly one-page report goes out 1 October 2026** as promised.

### 3.3 Apple and app-store identity

- **Start the Apple Developer Organization conversion now.** Needs a D-U-N-S number for Stash AI Ltd, a matching domain and a work email. It takes weeks, Apple does not accept trade names, and App Review guideline 5.1.1(ix) requires financial-services apps to be submitted by a legal entity. Bank sync will trip that read. This is the one Phase-0 item that hard-blocks a later product phase.
- Re-edit the **App Store Connect App Privacy questionnaire** (7 data types still missing since the 5.1.2 response) and confirm the age rating matches the 13+ minimum in the terms.

### 3.4 Brand and name — the decision the incorporation forced

The trademark report of 26 May recommended *not* filing "Stash AI" and starting a phased rebrand, because Stash Financial (acquired by Grab for $425M, closing Q3 2026) actively litigates STASH-plus-suffix marks. The company was then registered as **Stash AI Ltd**. A company name is not a trade mark, and renaming a Ltd is cheap today (a form and £20-ish) and expensive once a bank partner, SEIS filing and App Store listing are attached to it.

Decide in September, before Phase 1 attaches contracts to the name:

- **Option A — keep Stash AI.** File defensively in UK IPO classes 9/36/42 (~£510) knowing you may lose it; accept the risk; keep never bidding on "stash" as a keyword.
- **Option B — phased rebrand (report's recommendation).** Run the UK IPO / EUIPO / USPTO searches yourself (~1 hour), shortlist three marks, £500–£1,500 attorney clearance, file the new mark in Q4 2026, switch the App Store display name in 12–18 months. Change the Ltd name at the same time as the mark filing so the two never diverge again.

The tagline "Your AI money coach" collides with Cleo and Grab/Stash regardless of the name decision; retire it in Phase 1 copy.

### 3.5 Exit criteria for Phase 0

- [ ] Business bank account open, accountant engaged, CT registration submitted
- [ ] ICO fee paid
- [ ] IP assignment signed
- [ ] One funding structure chosen; the other archived
- [ ] Apple Organization conversion started
- [ ] Name decision recorded (A or B) with a date

---

## 4. Phase 1 — Fix the bucket and turn revenue on (September – November 2026)

**Goal:** convert the promo cliff on 1 October into real MRR without breaking trust, close the production safety holes, and make the metrics believable. No paid acquisition in this phase.

### 4.1 Before 1 October (promo end)

1. **Apply the staged security fixes** from `security-fixes-staged-2026-07-19/` in the documented order — RevenueCat webhook guard first (CRITICAL), then server-side free caps (revenue leak), voice quota, shared-goal debit binding. The Pro wall means nothing while the webhook fails open.
2. **Arm the email system** per the 11-item owner checklist in `docs/superpowers/plans/2026-08-13-email-system.md`: Resend account, verify `stash.astraai.co.uk`, DMARC on both domains, Apple private-relay registration (52 users will otherwise hard-bounce), Supabase Auth SMTP → Resend, bounce webhook. Then send the promo-ending email.
3. **Fix `lifecycle-push`** (silent since 11 July) so D1/D2/D6/D8 nudges actually fire when the promo ends.
4. **Ship the current build** (2.1.10 onboarding overhaul: statement-first, one-number Safe to Spend) to the App Store and confirm it is live. The 16 Aug checklist still had "confirm the next release actually shipped" open.
5. **Deploy the marketing site** so `/privacy`, `/terms` and `/reset-password` stop 404-ing (fix has been in-repo since 20 May).
6. **Correct the FSCS figure to £120,000** anywhere it appears in copy.

### 4.2 October – November

- **Collapse the four "is this user Pro" sources** into one `useSubscription()` hook + the existing `reconcile-stale-pro` cron. Named in two separate investigations as the single highest-value structural fix; it is the root of at least seven logged bugs.
- **Make measurement trustworthy:** add PostHog + affiliate secrets to the EAS production environment, set the internal-user filter, add `trial_*` events, fix the session-1 activation tile reading a false 0, and instrument Solon voice (currently zero events on the #1 differentiator).
- **Ship Android** to the Play Store production track. It has been "one key away" since July.
- **Rotate cron secrets** off the single shared `TRUELAYER_CRON_SECRET` and set the missing Postgres GUCs (bug-480); live crons currently run on hard-coded auth.
- **Add a minimal CI** (typecheck + jest on push). Every plan uses `npx tsc --noEmit` as its done-bar and nothing enforces it.
- **Decide the London / Summer Challenge.** The 16 Aug deck promised a five-week challenge from the last week of August; server functions exist, the client flag is off, and there is no record it launched. Either run it in October as the first cheap content engine (< £800), or drop it from all decks.
- **Content restart:** 4–6 founder TikToks/week. The June push reached 39 signups/week and died the week posting stopped.
- **Bank linking, no-regret moves:** rebuild the native client so Stripe Financial Connections can ship behind its flag (US users, £150/month at scale); approach **Yapily and Finexer** for the UK leg now that Salt Edge is out, asking each in writing whether they will appoint a sub-12-month entity and under which model (agent vs delegated); send the written UK-authorisation question to Enable Banking; ship "delete account also revokes bank connections" (Apple 5.1.1(v)).
- **Monthly report #1 on 1 October, #2 on 1 November.**

### 4.3 Exit criteria (end of November)

| Metric | Target | Source of target |
|---|---|---|
| D7 retention | ≥ 18% (from 9.6%) | founder's paid-spend gate |
| Session-1 AI activation | ≥ 40% | 90-day growth plan |
| MRR | £100–150 | 2 Aug script, month-3 |
| New downloads / week | 50–80 organic | KPI dashboard |
| Security fixes applied | 7 / 7 | staged folder |
| Android live | yes | — |

If D7 is still under 18% at the end of November, Phase 2's paid test does not start; the money stays in product and content, per rule 1.

---

## 5. Phase 2 — Prove retention, then buy intent (December 2026 – February 2027)

**Goal:** earn the right to spend. February 2027 is both the "worst case" date for UK bank linking (the business turns one, satisfying every aggregator's due-diligence policy) and the date the investment memo's base case is judged against.

### 5.1 Growth (gated on Phase 1 exit)

- **Paid test, capped:** Apple Search Ads brand defence (£250) + generic (£700), 2–3 UK money micro-influencers (£500), UGC top-up. Kill any channel > £3/install same week. Total ≤ £1,650 (Phase 1 of the 90-day plan).
- **Paywall experiments:** trial-length A/B (3-day vs 7–14-day), Custom Product Pages, annual-default pricing. Family Pro (£9.99) is staged in ASC/RevenueCat; decide whether to switch the offering on.
- **ASO:** apply the "Make your money last longer" subtitle and the student keyword string, timed to the **January loan-drop week**. The `/no-job` landing page can go live once a build with Make It Last is confirmed shipped.
- **Referral loop** measured end-to-end (the referral code exists; the Solon and referral events do not).

### 5.2 UK bank linking (the regulated track)

- Contract with **one** UK aggregator — Yapily, Finexer or TrueLayer, whichever will onboard a sub-12-month Ltd on acceptable terms (target £0–£300/month). FCA agent registration takes up to two months from the provider's filing, so a signed agreement in December means live UK linking in February.
- **Timeline risk, now evidenced.** Salt Edge refused test access on 2 September purely on entity age. The twelve-month rule is not in the PSRs — regulation 34(7) is a closed list with no tenure test — but it is real underwriting policy at at least one FCA-registered aggregator, so treat it as a commercial gate rather than a misunderstanding to be argued away. Two live questions decide whether UK linking lands in February 2027 or slips to ~September 2027: whether any provider's **delegated model** (where the provider holds the relationship and Stash registers nothing) sidesteps the agent-appointment criteria entirely, and whether prior **sole-trader trading history from ~February 2026** counts toward "time in operation". Ask both in writing of every provider. If all three refuse on age, UK linking is a Phase 3 item and Phase 2 ships on Stripe FC and Enable Banking coverage only.
- Flip `bankLinking` on for UK users only when the agent registration is confirmed. Update the App Privacy label to Financial Info at the same time, from an Organization Apple account.
- Keep Enable Banking EEA-only unless they confirm UK cover in writing.

### 5.3 Brand and legal

- **Execute the name decision from Phase 0:** file the UK IPO mark (and EUIPO if rebranding) in Q4 2026, ahead of any Grab/Stash UK filing.
- Solicitor pass (one-off) on: subscription auto-renewal disclosures (CRA 2015 / CMA), SCC claims, and whether the AI chat needs EU AI Act transparency wording. The May legal review explicitly flagged these as outside what an engineering audit can settle.
- SEIS advance assurance received (if equity route). Money in, shares issued, HMRC compliance statement filed after the shares are issued.

### 5.4 B2B / white-label go / no-go (by end of January 2027)

The 2 Aug plan set a hard rule: API live + 10 sandbox signups by week 6, **3 design partners integrated by month 4**, or the track folds back into consumer. Start the ten warm-intro conversations (credit unions, building societies, seed-stage fintechs) in December with the self-serve tiers (£99/£249/£499) and a one-page API brief. Do not build a separate product for it; expose what exists (statement analysis, coach, affordability) behind an API key. Decide by 31 January.

### 5.5 Exit criteria (end of February 2027)

| Metric | Base case | Upside | Source |
|---|---|---|---|
| Registered users | ~3,000 | ~6,000 | investment memo §4 |
| Payers | ~85 | ~170 | memo |
| MRR | ~£500 | ~£1,000 | memo |
| D7 retention | ≥ 20% | ≥ 25% | growth plan |
| Blended CPI | ≤ £4.50 | — | KPI dashboard |
| UK bank linking | live via one FCA-registered aggregator | — | dossier |
| Trademark | filed | — | trademark report |

The base case needs ~110 new signups a week. If February closes under ~£250 MRR with D7 still < 18%, the honest read is that the wedge is wrong, not the channel — go back to the 25 May advice (narrow to Solon + group goals, drop the Swiss-Army-knife surface) before spending more.

---

## 6. Phase 3 — Reach ramen breakeven (March – August 2027)

**Goal:** £700 MRR ("ramen breakeven", month 6–8 in the founder's own model) and a company that can survive its first year-end without drama. Financial year 1 ends **31 August 2027**.

- **Product focus narrows to what retained users in Phase 2 actually used.** Candidates already specced and partly built: Bills & Subscriptions merge (feature I), roundups / payday auto-save / pot locking (feature E, free tier), complaint assistant (feature D, Pro), unified Targets (needs the `goal_events` migration applied), tappable insights (feature F). Pick by Phase 2 event data, not by spec order.
- **Second aggregator or VRP.** Commercial VRP went live 2 June 2026 (Wave 2 expected H2 2026); scope sweeping VRP as the "auto-save into your own savings account" rail. Still read-only from the company's side; the money never touches Stash AI Ltd.
- **Embedded savings partner conversations** (Raisin, Bondsmith) only if MRR > £500; otherwise park. Zero FCA permissions needed for ordinary FSCS deposits in the user's own name, but financial promotions of deposits (FSMA s.21) need an authorised approver.
- **First contractor hires** inside the funded budget: freelance TikTok/ASO help (£1,500 line), UGC creators (£2,000 line). No employee hire before £700 MRR; the memo's "first part-time hire in year two" stands.
- **B2B track**: if it survived the January gate, target first £1k B2B MRR by month 6–7 (May–June 2027) and 5 partners by month 12.
- **Year-end prep (August 2027):** accountant prepares first statutory accounts and CT600; decide whether to claim R&D tax relief (solo technical founder, 76 backend functions, four-provider AI benchmarking — plausible but the accountant must judge); confirmation statement due mid-September (see §9).
- **Grants:** the repo contains zero grant applications. Put one afternoon into Innovate UK / UKRI fintech calls and the local growth hub once the accounts exist; before that, applications lack the paperwork.

**Exit criteria:** £700+ MRR; D7 ≥ 20% sustained for 8 weeks; one UK aggregator live and one alternate quoted; first-year accounts prepared; monthly reports unbroken since 1 Oct 2026.

---

## 7. Phase 4 — Compound or exit (September 2027 – August 2028)

**Goal:** by month 24 the founder's own model wants £15k+ combined MRR and a £500k–£1M+ valuation with the sale window open. The realistic, data-backed path from £700 MRR is:

- **Months 12–18 (Sep 2027 – Feb 2028):** £1.5–2.5k consumer MRR. Year-two raise (£60–120k) *or* organic compounding; pick based on CAC < £8 and LTV:CAC > 3, the same criteria that gate tranche two. First part-time hire.
- **Months 18–24 (Mar – Aug 2028):** £5k+ MRR combined. Sale-readiness data room maintained quietly (it doubles as key-person continuity insurance). Trademark Phase 2: App Store display-name switch if Option B was chosen.
- **Money rails ladder stays AISP → PIS → (BaaS partner) → EMI, and EMI stays post-Series A.**
- **Statutory:** first accounts filed by 29 May 2028, Corporation Tax paid by 1 June 2028, second confirmation statement September 2028.

---

## 8. Decisions only the founder can make, ranked by cost of delay

1. **Company and brand name** (Option A or B in §3.4). Cheapest today, most expensive later.
2. **One funding structure** (SEIS ASA or gift). The HMRC longstop and the cap table cannot hold both.
3. **Product wedge.** The 25 May advice was to narrow to Solon + group goals. The product broadened instead and D7 stayed at 9.6%. Phase 2 data settles this; commit to acting on it.
4. **Apple Organization conversion** — start it even before the name decision, because it gates bank sync.
5. **Whether the London Challenge happens** (October) or leaves the decks.
6. **Director pay** — "no salary" is fine but interacts with SEIS and R&D relief; take the accountant's view.

---

## 9. Statutory calendar (Stash AI Ltd, incorporated 29 Aug 2026)

| When | What | Who |
|---|---|---|
| Sep 2026 | ICO data-protection fee; business bank account; accountant engaged | Founder |
| by 29 Nov 2026 | Register for Corporation Tax (3 months from start of trading) | Founder / accountant |
| 1 Oct 2026, then monthly | One-page report to funder(s) | Founder |
| Q4 2026 | Trademark filing (UK IPO; EUIPO if rebranding) | Founder + attorney |
| 31 Jan 2027 | Sole-trader 2025/26 Self Assessment (if applicable) | Accountant |
| 31 Aug 2027 | End of first financial year (accounting reference date) | — |
| by 11 Sep 2027 | First confirmation statement (14 days after the 12-month review period ends 28 Aug 2027; £34 online) | Founder |
| 31 Jan 2028 | 2026/27 Self Assessment, including sole-trader cessation | Accountant |
| by 29 May 2028 | First annual accounts to Companies House (21 months from incorporation) | Accountant |
| by 1 Jun 2028 | Corporation Tax payment for year 1 (9 months + 1 day after year end) | Accountant |
| by 31 Aug 2028 | CT600 return for year 1 (12 months after year end) | Accountant |
| Ongoing | VAT registration only if rolling 12-month turnover exceeds £90,000 — not relevant before ~£7.5k MRR | Accountant |
| Ongoing | Update Companies House within 14 days of any change of director, registered office or PSC | Founder |

Dates for confirmation statements and accounts are derived from the incorporation date; confirm them against the company's page on Companies House once the accountant is engaged.

---

## 10. Contradictions in the source documents to resolve

These are not roadmap items; they are places where two repo documents disagree, and the next investor or partner will notice.

- **Revenue:** the 25 Aug bank-syncing dossier says "pre-revenue"; the 11–16 Aug decks say £40 MRR from 7 payers. Pick one description.
- **TrueLayer:** the legal docs and student research describe TrueLayer AIS as live in production (hourly sync, real accounts), while the 11 Aug research lists it as "blocked / went unresponsive" and the client flag is off. State precisely what is live for whom.
- **User count:** 227 (2 Aug), 236 (11–16 Aug), "just under 300" (25 Aug). Use one live number from Supabase in every document.
- **Incorporation date inside a 2 Aug file:** `INVESTOR_PITCH_SCRIPT_2026-08-02.md` describes a 29 Aug event; rename or re-date the file.
- **Trademark severity:** the investment memo says exposure is "limited"; the trademark report rates two cells Severe/Severe. Align the memo with whichever option §3.4 picks.
- **Shake thresholds:** Phase 01 decisions (2.0G / 600ms) vs post-launch fix plan (1.7G / 700ms). Record which shipped.
- **Social / London Challenge:** prominent in the Aug decks, no launch record, client flag off.
- **`.planning/ROADMAP.md`:** mark Phase 2 shipped (2026-05-16) and point it at this file.

---

## 11. Weekly KPI dashboard (unchanged from the growth plan; report these seven every Monday)

| # | KPI | Target | Red line |
|---|---|---|---|
| 1 | D7 retention (binding gate) | ≥ 28–30% | < 20% → freeze paid |
| 2 | Session-1 AI activation | ≥ 45% | < 35% |
| 3 | New downloads / week | 75–80 | < 50 |
| 4 | Blended CPI | ≤ £4.50 | > £6 → pause channel |
| 5 | Install → trial start | ≥ 40% | < 30% |
| 6 | Trial → paid | ≥ 20% | < 15% |
| 7 | Payers as % of active | climbing to ≥ 20% | flat < 8% by week 6 |

Add two company-level lines to the monthly report: cash in the business account against the £244/month run-rate, and months of runway.

---

## Sources

`INVESTOR_PITCH_SCRIPT_2026-08-02.md` · `PITCH_SCRIPT_2026-08-16.md` · `STASH_AI_INVESTMENT_MEMO_2026-08-12.pdf` · `STASH_AI_ONE_PAGER_2026-08-16.pdf` · `STASH_AI_PLAN_DECK_2026-08-16.pptx` · `STASH_AI_Funding_Plan.pdf` · `GROWTH_PLAN_90DAY.pdf` · `MARKETING_PLAN.pdf` · `BANK_LINKING_CUSTODY_RESEARCH_2026-08-11.md` · `BANK_SYNCING_WALLETS_DOSSIER_2026-08-25.md` · `TRADEMARK_REPORT.md` · `LEGAL_REVIEW.md` · `LEGAL_SUBPROCESSORS.md` · `docs/STUDENT_RESEARCH_AND_STRATEGY_2026-08-24.md` · `docs/superpowers/plans/2026-08-13-email-system.md` · `security-fixes-staged-2026-07-19/README.md` · `.planning/*` · `.build-specs/*` · `OVERNIGHT_REPORT.md` · `TARGETS_PLAN_2026-07-29.md` · `marketing/*.md` · `.wolf/memory.md` and `.wolf/cerebrum.md` (frozen history) · git commit `37339469` · `app.json`, `eas.json`, `package.json`.

UK statutory deadlines (Corporation Tax registration, confirmation statement, accounts, CT payment, VAT threshold, ICO fee) are stated from general knowledge of Companies House and HMRC rules as of 2026 and should be confirmed by the accountant.
