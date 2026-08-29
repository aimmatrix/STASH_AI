# Research task: unblock bank linking + real-money wallets for STASH AI

You are doing decision-grade research for a solo-founder fintech app. Use web search aggressively, cite primary sources (regulator pages, provider docs/pricing pages, terms of service), and clearly separate **CONFIRMED (with source + date)** from **UNVERIFIED / needs a sales call**. Today is 2026-08-11. Much of my prior research is from May–August 2026 — re-verify anything load-bearing, because provider policies have been changing fast (e.g. GoCardless Bank Account Data closed to new signups mid-2025).

## The company (facts you must reason around, not re-research)

- **STASH AI** — AI money coach app, live on the iOS App Store (id 6760971684, v2.1.3), ~227 users, ~£37 MRR, pre-revenue for practical purposes, real burn ~£244/mo. Possible gift funding of £10–15k landing mid-August 2026.
- **Legal entity: STASH AI LTD** — a private limited company registered in England and Wales, **company number 17428170**, incorporated **29 August 2026** (SIC 58290, other software publishing). The business traded as a UK sole trader before that; earliest operating evidence is the domain astraai.co.uk registered **Feb 2026**. For entity-age questions: the *company* is days old, while the *business* clears "1 year in operation" around **Feb 2027** — providers may score either, so state both.
- Ships in 7 regions: UK (primary market), euro-area EU, US, CA, NG, AE, TR. UK users skew Monzo/Starling/Lloyds-group.
- Backend: Supabase (Postgres + Deno edge functions). Website + Notion-hosted privacy policy + App Store URL all exist.

## Two separate problems — do not conflate them

**Problem A — Bank linking (AIS / read-only open banking):** letting users connect their bank so the app can read balances + transactions.

**Problem B — "Virtual wallets" with real money (custody):** letting users actually deposit money into goals/pots that STASH holds or arranges to hold — not just track. (Note: virtual *no-custody* pots, round-ups, payday auto-save, and pot-locking are ALREADY LIVE in the app. Problem B is purely the "real money actually moves and is held somewhere" piece.)

## Problem A — current state and known blockers (verify what's still true)

What's already built:
- **TrueLayer** AIS + PIS integration fully coded but hard-flagged OFF — blocked on TrueLayer production approval; TL went unresponsive.
- **Enable Banking** integration LIVE in production since 2026-07-14 (RS256-JWT auth, full AIS + transaction import, EEA works — DE=686 banks). But **UK = 0 banks** on our app: UK access requires a Production app registration, and even then EB only lists **6 GB ASPSPs** (Barclays, HSBC, NatWest/RBS group, Coutts, ABN AMRO) — **no Lloyds/Halifax, Nationwide, Santander, Monzo, Starling, Revolut, Chase UK** — a minority of the UK consumer market.
- **Stripe Financial Connections** (US-only) scaffolded in code; needs one Stripe live-mode approval.

The core blocker (confirmed 2026-07-17 via Salt Edge, believed to be an FCA rule, not vendor policy):
> To read UK/EU bank data in production you need either (a) your own FCA/NCA AISP licence + eIDAS cert — not feasible — or (b) Agent appointment under a provider's licence (TrueLayer, Yapily, Tink, Plaid, Salt Edge — all sales-gated). Agent appointment requires the legal entity to have **operated ≥1 year**. We fail that until ~Feb 2027.

One path that appeared NOT subject to the 1-year rule (confirmed from EB docs 2026-08-02, commercially unconfirmed):
> Enable Banking's "**default infrastructure**" mode — you ride EB's own FIN-FSA AISP authorisation as their *customer* (not an appointed agent). Full/unrestricted activation needs EB review (privacy policy URL, ToS, signed contract, KYC, billing) but **no 1-year rule is stated anywhere**. Their separate "TPP Infrastructure-as-a-Service" product is a decoy — it requires your own licence + eIDAS; rule it out.

### Research questions for Problem A

1. **The sole-trader angle:** does the FCA's agent-registration regime (PSD Agent under the Payment Services Regulations 2017) treat a sole trader differently from a company? What evidence of "1 year in operation" is accepted for a sole trader (HMRC self-assessment registration date? first invoice? domain registration?)? Could the operating start date actually be earlier than Feb 2026 on some accepted evidence? Cite the actual FCA rules/guidance, not vendor paraphrases.
2. **Would incorporating a Ltd now help or hurt?** If we incorporate Astra AI Ltd today, does the 1-year clock restart (fresh entity) — or can a successor company inherit the sole trader's operating history for agent-maturity purposes? Is there any precedent/guidance?
3. **Enable Banking UK, hard verification:** (a) does riding EB's default infrastructure legally cover **UK** AIS at all — EB is Finnish FIN-FSA-registered; post-Brexit, does their authorisation passport into the UK, do they hold separate FCA registration (check the FCA Financial Services Register for Enable Banking), or is their UK coverage only available to customers who bring their own FCA authorisation? This single question may kill or crown the EB path. (b) What is EB's actual pricing for a small-scale production app? (c) Any published minimums, volume floors, or entity-age requirements?
4. **Fresh sweep for UK AIS aggregators we haven't tried** (as-a-service model where the provider is the regulated AISP and we're just an API customer — the model that avoids agent appointment entirely). Check at minimum: **Plaid UK** (do they require agent appointment for UK, or do they operate as the AISP themselves for "powered by Plaid" customers?), **Tink**, **Yapily** (re-check — did we conflate their agent path with a hosted path?), **TrueLayer's** current stance, **Salt Edge's** "Partner/as-a-service" tiers, **Basiq/Fintecture/Klarna Kosma status**, **Moneyhub API**, **Bud**, **TSWG/Token.io**, **Ecospend (Trustly)**, **Volt**, **finAPI**, and any 2025–2026 newcomers. For each: who holds the regulatory permission when an unlicensed app uses them, is there an entity-age rule, is onboarding self-serve or sales-gated, small-scale pricing, and UK bank coverage (specifically Monzo, Starling, Lloyds group, Nationwide, Revolut).
5. **Plaid specifically for UK:** Plaid is FCA-authorised (AISP) in the UK. When a UK app uses Plaid, is the app required to become Plaid's agent, or does Plaid act as the AISP with the app as a mere technology customer? This distinction is exactly the 1-year-rule question. Find Plaid's actual UK onboarding requirements and pricing (they have self-serve tiers in the US — what about UK?).
6. **Interim strategy check:** given US (Stripe FC) and Canada (Plaid) are self-serve and already ranked "ship now," is there any reason NOT to ship those immediately while UK waits? Anything changed since 2026-05-30 on either?

## Problem B — current state and known blockers (verify what's still true)

History (May–July 2026): every pooled e-money custody path was rejected or priced out —
- **Mangopay**: rejected us on volume minimums (2026-06-24). **Lemonway**: sales-gated, then effectively rejected. **Yapily** (fund-in PIS): sales-gated. **Griffin BaaS**: £15k onboarding + £3.5k/mo — impossible pre-revenue. **Swan**: €2,990/mo, no GBP. **Modulr**: sales-gated platform pricing.
- Getting our own small-EMI registration: mandatory safeguarding under **CASS 15 (in force 2026-05-07)** — last resort, not realistic solo.

The surviving thesis (from 2026-07-06 research, **figures never verified — that verification is a core deliverable here**): **embedded savings** — real FSCS-protected deposit accounts opened via API *in each user's own name*, so STASH never holds client money and needs no FCA permissions. Ranked candidates then: (1) **Griffin white-label savings product** (a different funnel from their BaaS — free sandbox, eligibility stated as "UK ltd serving consumers"), (2) **Bondsmith** (FCA EMI 955601, HSBC hub, FSCS), (3) **Weavr** (distributor of Paynetics UK EMI 942777, self-serve sandbox, B2B-focused). Fallback: open-banking **VRP sweeping** into the user's own savings account (no approval needed, weakest UX).

### Research questions for Problem B

1. **Verify the embedded-savings regulatory claim** — if deposits sit in FSCS accounts in the user's own name and STASH only instructs movements the user authorises, what FCA permissions (if any) does STASH need? Look for the actual perimeter guidance (arranging deposits is NOT a regulated activity for banks' deposit products, unlike investments — confirm). Does introducing/distributing savings accounts trigger any credit-broking or arranging permission?
2. **Griffin savings product, current status Aug 2026:** does it still exist post their strategy changes, what are the real eligibility rules (their stated "UK ltd" — fatal for a sole trader? would incorporating fix it?), pricing, minimums, and typical onboarding time? Check their docs/changelog/blog for 2026 news.
3. **Bondsmith and Weavr:** same battery — eligibility (sole trader?), pricing, minimums, sandbox access, onboarding gate.
4. **Fresh sweep for anyone we missed** in embedded savings / savings-as-a-service / cash-management APIs for UK consumers: e.g. **Akoni, Flagstone API, Insignis, HL Active Savings infra, ClearBank embedded, GB Bank, OakNorth embedded, Monument, StrideUp**, plus EU players with GBP. Also check whether any consumer-app-friendly **e-money agent** program appeared in 2025–2026 (the EMI-agent route: ~30–60 days once a principal accepts you — has anyone opened this up self-serve?).
5. **VRP sweeping in 2026:** commercial VRP / sweeping went through FCA/JROC pilots — what's the live status now? Which providers offer sweeping VRPs to non-licensed apps, at what price, and does the 1-year agent rule bite here too (PIS agent vs AIS agent)?
6. **Sequencing sanity-check:** given virtual pots/round-ups already work, is real custody even worth doing before bank linking works in the UK? Challenge the requirement (step 1 of our build doctrine): what does custody add that a savings-account referral link or VRP sweep doesn't, at our scale?

## Constraints for the recommendation

- Budget: assume ≤£2k one-off and ≤£150/mo can go to providers now; a £10–15k gift may raise that modestly but is NOT committed to this.
- Solo founder, no compliance staff. Anything needing a compliance officer, safeguarding audit, or 6-month sales cycle is effectively dead.
- Timeline anchors: entity turns 1 year old ~Feb 2027; a 5-week London build sprint starts late Aug 2026 — a path that can be *built* now and *switched on* later beats one blocked end-to-end.

## Deliverable

A single detailed report with:

1. **Blocker map** — for each of Problem A and B, the precise blocking mechanism (rule/policy, who enforces it, when it expires or how it's bypassed), each tagged CONFIRMED (source+date) or UNVERIFIED.
2. **Options table per problem** — provider/path, who holds the regulatory permission, entity-age or entity-type requirement, sole-trader-compatible?, self-serve vs sales-gated, cost at our scale, UK bank/product coverage, time-to-live, kill-risks.
3. **A recommended sequence** — what to do this month, what to build during the sprint, what to calendar for Feb 2027, and the 2–3 emails/sales-calls worth sending now (with the one question each must answer). Where a judgment call depends on unverifiable info, give 2 options + a recommendation.
4. **Explicitly answer:** (a) should we incorporate a Ltd now, and does it help either problem? (b) is Enable Banking's default-infrastructure mode legally valid for UK AIS, yes or no, with the source? (c) is Plaid UK usable without agent appointment? (d) does the embedded-savings model really need zero FCA permissions?

Rules: no hallucinated URLs — only cite pages you actually opened. Note the date on every pricing/policy claim. If a provider page contradicts what I stated above, flag it loudly — my facts are from May–Aug 2026 and may be stale.
