# STASH AI — Decision-Grade Research: UK Bank Linking (AIS) & Real-Money Custody

*Prepared 2026-08-11. Every pricing/policy claim is dated to its source. CONFIRMED = primary source + date; UNVERIFIED = needs a sales call or direct confirmation.*

## TL;DR
- **Problem A (UK bank linking) is structurally gated, not price-gated: any app that shows users their consolidated bank data is doing regulated AIS and must either hold FCA authorisation or be an appointed agent under an aggregator's licence — there is no "mere technology customer" path in the UK.** The "1-year in operation" requirement is **provider due-diligence policy, not FCA law** (PSRs 2017 reg 34 contains no entity-age test), so it is negotiable now rather than a hard wait until Feb 2027.
- **Enable Banking's default-infrastructure mode does NOT legally cover UK AIS.** Enable Banking Oy rides its Finnish FIN-FSA/EBA AISP authorisation (EBA register, business ID 2988499-7); EEA→UK passporting ended and the Temporary Permissions Regime closed at end-2023; it appears on Open Banking Ltd's directory only via its Finnish registration, with no FCA FRN found. Ship EEA on Enable Banking (works today), ship US (Stripe) and Canada (Plaid) now — they are self-serve — and treat UK as a separate, sales-gated problem.
- **Problem B (real custody) is not worth doing at 227 users.** The embedded-savings model (FSCS accounts in the user's own name) genuinely needs zero FCA permissions, but the affordable versions all depend on UK bank-linking working first — so it is downstream of Problem A. Do not pursue pooled e-money custody; Griffin's savings product is priced out (from £15k onboarding + from £3.5k/mo) and Weavr is not a savings provider at all.

## Key Findings

1. **The 1-year rule is not statutory.** PSRs 2017 reg 34 (legislation.gov.uk, in force text) lists only: agent name/address, a description of AML internal-control mechanisms, and fit-and-proper of directors/managers; the FCA may refuse registration only where the information is missing/incorrect, the managers are not fit and proper, or there is money-laundering risk. No entity-age test exists in the regulation or the FCA Approach Document. The "must have traded ≥1 year" hurdle is a principal/aggregator underwriting policy — it can be argued down, and each provider should be asked directly whether it will appoint a sub-12-month entity.

2. **UK AIS cannot be done as an unregulated "tech customer."** FCA guidance ("Businesses providing account information services in their own name will generally require FCA authorisation") and Plaid's own UK material agree: a personal-finance app that displays consolidated account data to users is providing AIS in its own name and needs registration or agent status. Plaid's "FCA registration and how Plaid can help" states: *"Once you've completed our application process, Plaid will apply to register you as an agent with the FCA. The FCA has up to two months to review an agent registration application."* (Plaid Financial Ltd, FCA FRN 804718.) Plaid UK **is** the agent-appointment route, not a way around it.

3. **Enable Banking is EEA-regulated, not UK-regulated.** Enable Banking's own terms name the entity and its authorisation: it acts as *"an authorised AISP. Details of our authorisation are available in the European Banking Authority register"* (Enable Banking Oy, business ID 2988499-7, Espoo, Finland). Open Banking Ltd's regulated-providers page for Enable Banking Oy links to the Finnish FIN-FSA register — not an FCA FRN. Post-Brexit, EEA firms lost passporting into the UK (FCA) and the Temporary Permissions Regime closed at the end of 2023. So riding Enable Banking's home-state AISP authorisation does not lawfully extend to UK-resident users accessing UK banks.

4. **The embedded-savings regulatory thesis holds.** Introducing/distributing ordinary (non-structured) FSCS-protected deposit accounts held in the customer's own name is not a regulated activity: FCA Handbook PERG 2.7 states *"accepting deposits is the only regulated activity that applies to deposits… However, structured deposits are an exception"*; a plain deposit is not a "specified investment" for RAO Article 25 arranging (only structured deposits are); and introducing a savings account is not credit broking (RAO Art. 36A is about lending to the consumer). Griffin confirms commercially: *"As this is a white-label product, you don't need any specific regulatory permissions."*

5. **But the affordable custody-free paths still need bank-linking first.** Griffin's savings product requires a UK limited company and costs (griffin.com/pricing, fetched 2026-08-11) a *"One-off fee, from £15,000"* plus a monthly minimum spend of *"£3,500 · £5,000 (save up to 20%) · £10,000 (save up to 40%)"* — dead at this budget. Bondsmith operates under its own permissions (*"allowing partners to offer savings products under Bondsmith's regulatory permissions"*) but is sales-gated with no public pricing. A VRP "sweep" into the user's own savings account needs a PIS permission/agent anyway. All of this presupposes the user's UK bank is linked.

## Details

### Problem A — Blocker Map

| Blocker | Mechanism | Who enforces | Status | Expiry / bypass |
|---|---|---|---|---|
| Must be FCA-authorised or an appointed agent to provide AIS | Displaying consolidated bank data to users = regulated AIS; PSD2/PSRs 2017 only compel banks to open APIs to authorised/registered firms | FCA | **CONFIRMED** (FCA AIS/PIS guidance; Plaid UK FAQ, 2026) | Become an aggregator's agent, or get own RAISP registration (not feasible solo) |
| Agent appointment gated by "≥1 year operating" | Provider underwriting/DD policy, **not** in PSRs 2017 reg 34 | Aggregators (TrueLayer, Yapily, Plaid, Salt Edge, Tink) | **CONFIRMED not statutory** (legislation.gov.uk reg 34) | Negotiate now; or wait to ~Feb 2027 when entity is 1 year old |
| Enable Banking default-infra doesn't cover UK | EB Oy is FIN-FSA/EBA-registered only; EEA→UK passporting ended; TPR closed end-2023 | FCA perimeter | **CONFIRMED EB is EEA-only** (EB terms citing EBA register; OBL regulated-providers page; FCA TPR page). Separate FCA authorisation: **UNVERIFIED — no FCA FRN found; ask EB directly** | Only via a UK-authorised route |
| Enable Banking UK bank coverage thin even if legal | Only ~6 GB ASPSPs listed; no Lloyds/Nationwide/Santander/Monzo/Starling/Revolut/Chase | Founder's own facts (2026-08) | **UNVERIFIED vs current EB list** | Different aggregator with fuller UK coverage |

### Problem A — Options Table

| Path | Who holds the permission | Entity-age / type rule | Sole-trader OK? | Self-serve vs sales | Cost at ~230 users | UK coverage | Time-to-live | Kill-risk |
|---|---|---|---|---|---|---|---|---|
| **Enable Banking (EEA)** | EB Oy (FIN-FSA/EBA AISP) | None stated | Yes | Self-serve sandbox; contract + KYB to go public | Volume-based (per connected account/mo), monthly minimum, sales-quoted; free "restricted" mode for own accounts | EEA strong (DE=686); **UK not legally covered** | Live (EEA) | UK illegality |
| **Enable Banking (UK)** | Would need FCA cover EB lacks | — | — | — | — | ~6 GB banks | — | **Not lawful for UK on current evidence** |
| **Yapily (Yapily Connect)** | Yapily Connect Ltd (FCA) | Vendor DD (ask re <1yr) | Likely (ask) | Sales-gated; free starter tier advertised | Quote | UK + EU 2,000+ banks | Weeks if approved | 1-yr DD policy |
| **Plaid UK** | Plaid Financial Ltd (FCA FRN 804718) as principal; **you = agent** | Vendor DD; agent registration mandatory | Ask | Sales-gated for UK production | Quote (US self-serve; UK not) | Broad UK | Weeks–months (FCA up to 2 mo for agent reg) | Agent registration is unavoidable |
| **TrueLayer** | TrueLayer (FCA) | Vendor DD | Ask | Sales-gated; went unresponsive | Quote | Broad UK | Blocked (per founder) | Vendor responsiveness |
| **US: Stripe Financial Connections** | Stripe | None | Yes | **Self-serve** | Pay-as-you-go; no separate published FC line-item fee (cost shows up in the payment path) | US only | Now | None material |
| **Canada: Plaid** | Plaid CA | None | Yes | **Self-serve** | Usage-based | CA | Now | None material |

### Problem B — Blocker Map

| Blocker | Mechanism | Who enforces | Status | Expiry / bypass |
|---|---|---|---|---|
| Pooled e-money custody priced out / sales-gated | Volume minimums, platform fees, safeguarding | Mangopay, Lemonway, Swan, Modulr, Griffin BaaS | **CONFIRMED (per founder May–Jul 2026)** | Avoid custody entirely |
| Own small-EMI = mandatory CASS 15 safeguarding | In force 2026-05-07 | FCA | **CONFIRMED (founder)** | Not viable solo |
| Embedded savings needs an FCA permission? | Introducing non-structured deposits in user's own name is **not** a regulated activity | FCA perimeter (PERG 2.7; RAO Art. 25 & 36A) | **CONFIRMED zero-permission** | N/A — but see promotions caveat |
| Griffin savings = UK Ltd only | Eligibility rule on product page | Griffin | **CONFIRMED** (griffin.com/products/savings-accounts) | Incorporate a Ltd (but still priced out) |
| Financial promotions of deposits | FSMA s.21 may require approval by an authorised person | FCA | **CONFIRMED as a live caveat** | Provider (e.g. Griffin) approves partner marketing |

### Problem B — Options Table

| Path | Who holds permission | Entity rule | Sole-trader OK? | Self-serve vs sales | Cost at this scale | FSCS? | Time-to-live | Kill-risk |
|---|---|---|---|---|---|---|---|---|
| **Griffin white-label savings** | Griffin Bank Ltd (FCA/PRA, FRN 970920) | **UK Ltd required** | **No** (fixable by incorporating) | Free sandbox ("free forever"); sales for live | **Onboarding from £15,000 + monthly minimum from £3,500/mo**; go live 6–8 wks (griffin.com/pricing, 2026-08-11) | Yes — Griffin cites £120,000/depositor | 6–8 wks | **Price — dead at budget** |
| **Bondsmith** | Bondsmith Savings Ltd (EMI FRN 955601, since 2022-06-16); partners ride its permissions | Not published (ask) | Ask | Sales-gated, no public pricing/sandbox | Quote; Bondsmith takes a share of interest | Yes via partner banks; Bondsmith states £120,000/individual/bank (£240k joint) | Weeks (sales) | Sales cycle |
| **Weavr** | Paynetics UK (EMI FRN 942777); Weavr Ltd distributes | B2B SaaS oriented | Ask | Sales-gated; free sandbox | Quote | **No — e-money, not FSCS deposits** | — | **Not a savings product — rule out** |
| **VRP sweep into user's own savings account** | Needs PISP/agent | Vendor DD (PIS agent) | Ask | Sales-gated | Low | User's own account = FSCS | After PIS live | Loops back to Problem A |
| **Plain referral link to a savings provider** | User opens directly | None | Yes | Self-serve | ~£0 | Depends on provider | Now | Weak UX; no in-app control |

### Verified vs the founder's May–Aug 2026 facts (flags)
- **Griffin pricing CONFIRMED, unchanged:** onboarding "from £15,000," monthly minimum "from £3,500/mo," free sandbox, UK-Ltd-only (griffin.com/pricing + /products/savings-accounts, 2026-08-11). Still impossible at ≤£2k one-off / ≤£150/mo.
- **FSCS figure correction:** the founder's model may assume £85k; both Griffin and Bondsmith publish **£120,000** per depositor/bank on their own sites (Bondsmith: £240,000 joint). Use £120k in user-facing copy, matching the provider.
- **Weavr mis-slotted (flag loudly):** Weavr is an e-money/cards embedder (via Paynetics UK, FRN 942777) with **no savings/deposit product and no FSCS** (e-money is explicitly not covered by any deposit-guarantee scheme). It is not a valid embedded-savings candidate — drop it from the Problem B shortlist.
- **Enable Banking UK legality (flag):** the founder's "docs suggest no 1-year rule" note is beside the point — the deeper problem is that EB's EEA authorisation does not reach UK AIS at all. Confirm with EB whether they hold any UK/FCA authorisation before building anything UK on them.
- **Commercial VRP is now live:** per Open Banking Tracker citing the FCA's 2 Jun 2026 release, *"UKPI's commercial VRP scheme went live on 2 June 2026 — the UK's first new payment scheme since Faster Payments in 2008. Wave 1 covers regulated and trusted sectors; Wave 2 (general e-commerce) is expected in the second half of 2026."* Free "sweeping" VRP (me-to-me) remains the relevant flavour for moving a user's money into their own savings pot — but still needs PIS permission/agent.

## Recommendations

**This month (August 2026):**
1. **Ship US (Stripe Financial Connections) and Canada (Plaid) immediately.** Both are self-serve, need no agent appointment, and are already scaffolded. Nothing found since 2026-05-30 changes this. This converts dead code into live coverage at near-zero incremental cost. **Threshold that would change this:** only a Stripe/Plaid live-mode rejection.
2. **Keep EEA live on Enable Banking; do not build anything UK on Enable Banking** until EB confirms a UK/FCA authorisation in writing.
3. **Do not spend on Griffin, Swan, Mangopay, Modulr, or any pooled-custody path.** They are confirmed dead at this budget.
4. **Incorporating a Ltd is a cheap, optional business decision (£12–£50):** it gives limited liability + credibility for later agent DD and is the only way to access Griffin/Bondsmith Ltd-gated products — but it does **not** unblock either problem. Do it for business reasons, not as a fix. **If the £10–15k gift lands**, it still does not change the recommendation: it is not enough to make Griffin's ~£57k+/yr run-rate viable, so keep it as runway, not a custody budget.

**During the 5-week London sprint:**
- Build the UK AIS adapter behind the existing feature flag so it can be switched on the moment an aggregator says yes. You already have TrueLayer and Enable Banking coded; add whichever UK principal responds first (likely Yapily Connect or Plaid).
- Build the **custody-free "real money" UX** — a savings-account referral/sweep flow that moves money into the user's **own** FSCS account — rather than any pooled-custody plumbing. This is the version that needs zero permissions and matches the existing virtual-pots UX.

**Calendar for ~Feb 2027 (entity turns 1 year old):**
- Re-approach Plaid / TrueLayer / Salt Edge for agent appointment if their DD teams refuse a younger entity in the interim. Benchmark that flips the decision: any one of them agreeing to appoint you now removes the need to wait.

**The 3 outreach messages worth sending now (one decisive question each):**
1. **Enable Banking sales** — "Do you hold any UK/FCA authorisation that lets your default-infrastructure (non-TPP) customers serve UK-resident consumers accessing UK banks, given you are FIN-FSA/EBA-registered? If not, what is the UK option?" *(Kills or crowns the EB-UK path.)*
2. **Yapily (Yapily Connect)** — "Will you appoint a UK entity that has operated under 12 months as an agent under your licence, and what is the cost at fewer than 300 connected users?" *(Tests whether the 1-year rule is negotiable — it is not statutory.)*
3. **Bondsmith** — "Can a UK sole trader (or a newly-incorporated Ltd) distribute your FSCS savings under your permissions; is there a minimum spend; and is there a sandbox?" *(Cheapest realistic embedded-savings route now that Griffin is priced out.)*

### Explicit answers to the four required questions
- **(a) Incorporate a Ltd now?** **Resolved 29 Aug 2026 — STASH AI LTD is incorporated, company number 17428170.** The original analysis stands as written: optional, mild yes for credibility/liability, but it does not unblock either problem. It is the only way to access Griffin's Ltd-only savings product (which is priced out anyway) and slightly improves entity-age optics for agent DD. Decide on ordinary business grounds, not as an unblock. There is no evidence a fresh Ltd "inherits" the sole trader's operating history for agent-maturity purposes; treat the clock as commercial, not legal, and negotiate.
- **(b) Is Enable Banking's default-infrastructure mode legally valid for UK AIS?** **No**, on the evidence: EB Oy is FIN-FSA/EBA-registered only, EEA→UK passporting has ended, the TPR closed end-2023, and no FCA registration was found (Open Banking Ltd regulated-providers page for Enable Banking Oy + FCA temporary-permissions-regime page). Confirm directly with EB before relying on it for the UK.
- **(c) Is Plaid UK usable without agent appointment?** **No.** Plaid's UK Agency Model FAQ states Plaid registers you as its agent with the FCA (up to two-month review); there is no non-agent "technology customer" path for a consumer PFM displaying consolidated account data.
- **(d) Does the embedded-savings model really need zero FCA permissions?** **Yes**, for ordinary (non-structured) FSCS deposit accounts held in the user's own name — confirmed against FCA Handbook PERG 2.7 and the RAO (deposits are not a specified investment for Article 25 arranging; introducing them is not Article 36A credit broking). Two caveats: avoid **structured** deposits (those are regulated), and **financial promotions** of deposits (FSMA s.21) may need approval by an authorised person — providers like Griffin approve partner marketing under their product-and-marketing standards.

## Caveats
- Provider pricing and eligibility change fast; every figure here is dated to its source and should be re-confirmed on a sales call before committing.
- Enable Banking's separate FCA/UK authorisation status is **UNVERIFIED** — the "no" on UK legality rests on the absence of an FCA registration plus the end of EEA passporting; a direct answer from EB could change this.
- Enable Banking's current UK ASPSP count is taken from the founder's July 2026 notes and was not re-verified against EB's live list during this research.
- The 1-year agent rule being "policy not law" is confirmed against the regulation text (PSRs 2017 reg 34), but individual aggregators are free to keep it as a commercial condition; "not statutory" means negotiable, not waived.
- Financial-promotions (FSMA s.21) obligations sit outside the RAO authorisation question and must be checked separately for any deposit marketing.
- FRNs for Griffin (970920) and Bondsmith (955601) and Plaid (804718) were seen in provider/third-party sources; verify each on register.fca.org.uk before contracting.
