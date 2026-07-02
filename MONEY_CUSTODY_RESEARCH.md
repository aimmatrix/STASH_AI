# Money Custody & Stored-Value Research — "Put money in, don't just link it"

**Date:** 2026-06-24
**Author:** research scaffold for founder (Ammad)
**Status:** discovery — no provider chosen, no commitment

---

## 0. The actual problem we're solving

Today STASH can **read** money (bank-linking / aggregation). The next priority is to **hold and move** money:

1. **Goals** — let a user actually deposit money toward a goal (not just track progress).
2. **Pots** — store money set aside in named pots.
3. **Split-bill** — hold pooled money from multiple people until a bill is settled (escrow-like).

All three require **custody of customer funds** (stored value). In the UK/EU this is a *regulated* activity — you cannot just hold users' money in a normal company bank account. You either:
- partner with a licensed bank / e-money institution (EMI) and ride their rails, or
- avoid custody entirely by only moving money between the user's **own** accounts (open banking "sweeping"), or
- get your own licence (slow, capital-heavy — not for our stage).

> ⚠️ **Not legal/compliance advice.** Holding client money is FCA-regulated. Everything below is product/infrastructure research to frame the decision; a regulated principal partner + compliance counsel must sign off before we touch customer funds.

### Which feature needs what

| Feature | Custody needed? | Lightest viable route |
|---|---|---|
| Save into a **goal** | Optional | Open-banking sweep into user's *own* savings account, OR a custody wallet/pot |
| **Pot** balance held in-app | **Yes** | Custody wallet via EMI/bank partner |
| **Split-bill** pooled money | **Yes (escrow)** | Wallet/escrow specialist (Mangopay/Lemonway) or EMI partner |

**Implication:** the split-bill "hold the money" requirement is the one that *forces* a custody/wallet partner. Goals/pots could in theory be done with open-banking sweeping, but if we want one coherent "STASH balance" we'll want a wallet partner for all three.

---

## PART A — NotebookLM research brief + sources

### A1. How to use this
1. Open NotebookLM → **New notebook**.
2. Add every source URL in **A3** (Website source). Add the PDFs as PDF sources.
3. Paste the **brief in A2** as your first question, then use the follow-up prompts.

### A2. The research brief (paste into NotebookLM)

```
You are my fintech infrastructure analyst. I run STASH, a UK-first (GBP) personal-finance
mobile app (React Native, Supabase backend). Today we only read bank data via aggregation.
I want to let users PUT money in: deposit into savings goals, hold money in named "pots,"
and pool/hold money in a split-bill escrow until a bill is settled. Primary market UK;
likely expansion to CA/US/EU later.

Using ONLY the attached sources, produce:

1. A map of the FOUR architectural routes to let an app hold/move customer money:
   (a) become an agent/distributor of an authorised EMI (Banking-as-a-Service),
   (b) partner with a licensed BANK for embedded accounts (FSCS-protected),
   (c) wallet/escrow specialist for pooled & split payments,
   (d) open-banking "sweeping"/VRP that moves money between the user's OWN accounts (no custody).
   For each: what we can legally offer, who holds the money, who carries the licence,
   and which of my three features (goals / pots / split-bill) it can power.

2. The UK regulatory obligations if we hold client money: safeguarding, the difference
   between an EMD/PSD AGENT and a DISTRIBUTOR, FSCS vs safeguarding protection, KYC/AML,
   and roughly how long FCA agent registration takes.

3. A provider comparison across the named providers in the sources (Modulr, ClearBank,
   Griffin, Cashflows, Currencycloud, Mangopay, Lemonway, Stripe, TrueLayer, Yapily,
   GoCardless). For each capture: model (bank vs EMI vs wallet vs open-banking), geographic
   coverage, whether they support per-user wallets / escrow / split payments, pricing signals
   (setup fee, monthly minimum, per-txn), and time-to-launch.

4. A recommendation matrix scoring each route for a PRE-REVENUE app (low volume, ~£34 MRR
   today) on: speed to launch, upfront cost, ongoing cost, regulatory burden carried by us,
   and fit for split-bill escrow specifically.

5. The cheapest credible way to ship a v1 of "deposit into a goal" in the UK in <90 days,
   and what that v1 can NOT do that a full wallet later could.

Cite the specific source for every claim. Where sources disagree or a figure is missing,
say so explicitly rather than guessing.
```

**Follow-up prompts to ask afterwards:**
- "Build a 1-page table: route × (goals, pots, split-bill) × can-it-do-it, with the cheapest provider per cell."
- "What exactly does 'safeguarding' require operationally, and what happens to user money if our principal EMI fails?"
- "List every reason split-bill escrow is harder to launch than goal-deposits, and how Mangopay/Lemonway solve it."
- "Draft the 10 diligence questions I should email each shortlisted provider before a sales call."

### A3. Sources to add to the notebook

**Regulatory / licensing (UK)**
- FCA — Electronic Money Regulations approach (PDF): https://www.fca.org.uk/publication/archive/emoney-approach.pdf
- E-money distributor vs PI/EMI agent (4 myths) — PSP Lab: https://psplab.com/payment-sub-license-emi-pi-agent-and-e-money-distributor-4-myths/
- Agents & distributors in the e-money landscape — Harper James: https://harperjames.co.uk/article/agents-and-distributors-in-the-e-money-and-payment-services-landscape/
- How to become a PSD/EMD agent (EMI/PI sub-licence) — Advapay: https://advapay.eu/how-to-become-psd-emd-agent-emi-pi-sublicense/
- UK EMD/PSD agent registration guide 2026 — Crassula: https://crassula.io/guides/licenses/uk-payment-agent/
- EMI vs Payments licence — AuthoriPay: https://authoripay.co.uk/emoney-vs-payments-licence/
- FCA authorisation: PIs and EMIs — Bratby Law: https://bratby.law/practice-areas/payments-regulation/authorisation-and-licensing/

**BaaS / embedded accounts**
- Best BaaS providers UK — Gemba: https://ge.mba/research/best-baas-providers-in-the-uk
- Top BaaS providers 2026 — Crassula: https://crassula.io/guides/baas-providers/
- Top 10 BaaS providers — FinTech Magazine: https://fintechmagazine.com/articles/top-10-banking-as-a-service-providers
- Top embedded finance companies 2026 — SDK.finance: https://sdk.finance/blog/embedded-finance-companies/
- Embedded finance provider shortlist — ClearBank: https://clear.bank/learn/insights/embedded-finance-provider-shortlist-for-brands-that-want-to-add-financial-products-without-becoming-a-bank
- End-to-end embedded finance (accounts/payments/safeguarding) — ClearBank: https://clear.bank/learn/insights/which-embedded-finance-providers-can-support-us-end-to-end-accounts-payments-safeguarding-without-stitching-together-multiple-vendors
- Griffin opens BaaS platform to UK fintechs: https://griffin.com/blog/griffin-opens-up-baas-platform-to-fintechs
- Griffin pricing: https://griffin.com/pricing
- Modulr UK safeguarding info: https://www.modulrfinance.com/uk-safeguarding-information

**Wallet / escrow / marketplace split-payments**
- Mangopay review 2026 — Open Banking Tracker: https://www.openbankingtracker.com/embedded-finance/mangopay
- Mangopay for marketplaces (wallet infra) — DashDevs: https://dashdevs.com/blog/mangopay-for-marketplaces-wallet-based-payment-infrastructure/
- Mangopay overview — Sharetribe: https://www.sharetribe.com/academy/marketplace-payments/mangopay-overview/
- Best payment gateway for marketplaces 2026 — Ryft: https://www.ryftpay.com/blog/best-payment-gateway-for-marketplaces-2026

**Open banking / VRP / sweeping (the "no custody" route)**
- VRP & UK open banking — Stripe: https://stripe.com/resources/more/variable-recurring-payments-and-uk-open-banking
- VRPs — Open Banking Ltd: https://www.openbanking.org.uk/variable-recurring-payments-vrps/
- VRP / sweeping FAQs: https://openbankinguk.github.io/knowledge-base-pub/standards/general/vrp.html
- Commercial VRP & UKPI 2026 — Open Banking Tracker: https://www.openbankingtracker.com/guides/commercial-vrp-ukpi
- What does 2026 hold for VRP — TrueLayer: https://truelayer.com/blog/recurring-payments/what-does-2026-hold-for-vrp/
- State of open banking payments UK 2026 — Payments Association: https://thepaymentsassociation.org/article/the-state-of-open-banking-payments-in-the-uk-in-2026/

---

## PART B — Chrome-gathered options (live, this session)

I browsed provider sites directly. Concrete findings below; this is the column to compare against whatever NotebookLM returns.

### B1. The four routes

| # | Route | Who holds the money | Who carries the licence | Powers goals? | Powers pots? | Powers split-bill escrow? |
|---|---|---|---|---|---|---|
| A | **EMI agent / BaaS** (Modulr, Cashflows, Currencycloud) | Partner EMI (safeguarded) | Partner (we're an agent) | ✅ | ✅ | ✅ |
| B | **Embedded bank accounts** (Griffin, ClearBank) | Partner **bank** (FSCS) | Partner bank | ✅ (interest-bearing) | ✅ | ⚠️ via client-money/pooled accounts |
| C | **Wallet / escrow specialist** (Mangopay, Lemonway) | Partner PI/EMI in per-user wallets | Partner | ✅ | ✅ | ✅✅ purpose-built for this |
| D | **Open-banking sweeping / VRP** (TrueLayer, Yapily, GoCardless) | **Nobody new — user's own bank** | We need only AIS/PIS or partner's | ✅ (sweep to user's own savings) | ❌ (no in-app balance) | ❌ (can't pool) |

### B2. Provider detail (what I actually found)

**Griffin** — https://griffin.com (browsed homepage + pricing)
- A *real UK bank* with its own licence and core banking platform. Products: **safeguarding accounts**, **client money accounts** (CMP/CASS/SRA), **embedded savings** (interest-bearing, "wealth & savings apps" is a named vertical), business banking, FPS payments, KYC/AML ("Verify").
- **Pricing (live):** Platform banking = **£15,000 one-off onboarding**, **6–8 weeks** to go live, then a monthly package with **£3,500/mo minimum** spend (discounts up to 40% at higher tiers). Interest/commission from **1.75%** (tracks BoE base rate). Free sandbox, no NDA, self-serve docs.
- **Fit:** best *structural* fit for goals/pots (FSCS-protected, pays interest → retention hook). **Expensive for our stage.**

**Modulr** — https://www.modulrfinance.com (browsed)
- Authorised EMI; site now leads with **business payments automation** (payroll/AP). Still the go-to for embedded payment processing in payroll/travel verticals. You become an **agent** of Modulr to hold funds in safeguarded accounts.
- **Fit:** general-purpose UK wallet rails; less "consumer pots" branded than Griffin, more ops/payments.

**Mangopay** — (site blocked by browser safety filter; data from search)
- European **wallet/escrow specialist**. Create **unlimited per-user wallets**, virtual IBANs, multi-currency, and orchestrate **pay-in → split → escrow → payout** from one integration. **Unlimited escrow** (you choose the hold duration) — *exactly* the split-bill primitive.
- **Pricing signal (older, now gated):** ~**1.4% + €0.25** card pay-in, payouts from €0.20, platform fee from **€249/mo**.
- **Fit:** strongest fit for **split-bill** and multi-party pots. EU-centric; check UK/GBP coverage in diligence.

**Lemonway** — (search)
- Paris-licensed payment institution (ACPR), EU passported. Per-user wallets for marketplaces/crowdfunding/escrow. Similar model to Mangopay.

**ClearBank** — (search)
- UK clearing **bank**; FSCS-eligible, direct FPS/Bacs/CHAPS, agency banking. Sits behind many neobanks. Enterprise/end-to-end; typically larger commitments.

**TrueLayer** — https://truelayer.com/payments (browsed)
- **Open-banking / Pay by Bank** leader: ~47% of all UK Pay-by-Bank, 20M+ consumers, instant settlement, biometric SCA, mobile SDKs (iOS/Android/React Native). Markets a **wallet "top up / withdraw"** UI and **account verification**. Up to ~50% cheaper than cards.
- **Fit:** great for **funding** a deposit (instant top-up from user's bank) and for **sweeping** into a user's own savings; on its own it does **not** give us a held in-app pot/escrow unless paired with a custody account. *(Memory note: prior TrueLayer outreach went cold — re-approach or use Yapily/GoCardless as alternates.)*
- **Sweeping VRP is free** (CMA-mandated) — moving money between a user's own accounts costs us nothing in scheme fees. Commercial VRP (paying 3rd parties) is now live via **UKPI** (went live 2 Jun 2026) but bank-priced.

**Stripe** — (known + search)
- Connect + stored balances; **Treasury** (US-only) for true stored value; Financial Connections for data. Fast to integrate, global, but **Treasury custody is US-first** — UK pots/escrow would lean on Connect, not Treasury.

### B3. Quick scorecard for a pre-revenue app (today: ~£34 MRR)

| Route / provider | Speed to launch | Upfront £ | Ongoing £ | Reg. burden on us | Split-bill fit |
|---|---|---|---|---|---|
| **D. Open-banking sweep** (TrueLayer/Yapily/GoCardless) | ⚡ Fastest | Low | Low (sweeping free) | Low (AIS/PIS) | ❌ |
| **C. Mangopay/Lemonway wallet** | Medium | ~€0 setup, €249+/mo | % per txn | Medium (agent) | ✅✅ |
| **A. Modulr/Cashflows EMI agent** | Medium | Low–med | Monthly + per-txn | Medium (agent) | ✅ |
| **B. Griffin/ClearBank bank** | Slow (6–8wk+) | **£15k+** | **£3.5k+/mo** | Low (they hold licence) | ⚠️ |

### B4. Reading of the options

- **Cheapest path to "deposit into a goal" v1:** open-banking **sweep** (route D) — user funds a *real* savings account they own; we orchestrate the move. No custody, low cost, weeks not months. Limitation: no single "STASH balance," no pooling → **can't do split-bill**.
- **The feature that forces a wallet:** split-bill escrow. Only routes A/B/C can pool money. **Mangopay/Lemonway (C)** are purpose-built for exactly this (pay-in → hold → split → payout).
- **Best long-term home for goals/pots:** an **embedded-savings bank** like **Griffin (B)** — FSCS protection + interest is a genuine retention/positioning asset — *but* the £15k + £3.5k/mo is heavy at £34 MRR. Park until there's revenue or funding, or start with a wallet specialist and migrate.
- **Pragmatic combo to validate:** **TrueLayer/Yapily (fund-in) + Mangopay-style wallet (hold/split)**, or a single EMI-agent partner that does both. That covers all three features with one custody partner.

---

## PART C — How to compare the two researches

When NotebookLM returns, diff it against Part B on these axes:
1. **Did it surface routes/providers I didn't browse?** (e.g., Swan, Treezor, Solaris, Unit, Increase for EU/US; Crezco, NatWest Payit for UK A2A.)
2. **Regulatory specifics** — agent vs distributor, safeguarding mechanics, FCA timelines (search said ~30–60 days for agent notification).
3. **Pricing reality** — NotebookLM only knows what's in the sources; my browse got *live* Griffin numbers (£15k / £3.5k/mo) the articles won't have.
4. **Split-bill escrow** — does NotebookLM independently land on a wallet specialist as the only way to pool money?
5. **Cheapest <90-day v1** — does it agree open-banking sweep is the fast lane and that it can't do split-bill?

If both researches converge on "sweep for goals now, wallet specialist for split-bill later," that's a strong signal. Where they diverge, that's the diligence list.

---

### B5. Gap-fill (post-session fetches)

**Mangopay** (third-party review, since the site is blocked): **EU-licensed**, HQ Luxembourg; **207M+ wallets created, €68B+ processed** (Vinted, Wallapop, Rakuten FR, ManoMano). Native **hold / split / escrow / refund / payout**, virtual IBAN per wallet, multi-currency + FX, built-in KYC/KYB + ML fraud. ⚠️ **UK/GBP support is NOT confirmed in the source** — must verify in diligence (this is the single biggest open question for using them in a UK-first app).

**Yapily** (fetched): Open-banking AIS/PIS + a dedicated **Sweeping VRP** product ("me-to-me" recurring Pay-by-Bank), **UK + 18 EU countries**, 2,000+ banks. **Does not hold funds** — pure rails. Developer-friendly console/docs. → Clean **alternative to the ghosted TrueLayer** for the fund-in / sweep route.

---

## PART D — Recommendation & phased build plan

**Constraint reality:** ~£34 MRR, pre-revenue. We should *not* commit £15k + £3.5k/mo (Griffin) or a heavy EMI integration before demand is proven. Sequence by regulatory weight and cost:

### Phase 0 — "Deposit into a goal" (no custody) · weeks, near-£0
- Route **D** (open-banking sweep). Use **Yapily** (UK coverage, sweeping VRP is free; TrueLayer is a fallback if they re-engage).
- User nominates a savings destination **they own**; STASH orchestrates the transfer and **mirrors** it as a goal contribution. We never hold the money → minimal regulatory burden (AIS/PIS, likely as the provider's agent).
- **Ships fast, validates "will users actually move money in STASH."** Cannot do pots-with-balance or split-bill.

### Phase 1 — Pots + split-bill escrow (custody) · 1–3 months, when Phase 0 shows demand
- Route **C** wallet specialist (**Mangopay** if UK/GBP confirmed, else **Lemonway** or a UK EMI-agent like **Modulr/Cashflows**).
- Per-user wallets = real pot balances; pay-in → hold → split → payout = split-bill escrow.
- We become an **agent** of the principal (FCA agent notification ≈ 30–60 days, runs in parallel with the build).

### Phase 2 — Premium embedded savings · at revenue/funding
- Route **B** (**Griffin**): FSCS-protected, interest-bearing pots. The interest + protection is a genuine **Pro-tier retention/positioning asset**, but only worth the £15k/£3.5k-mo once volume justifies it. Park until then.

**One-line strategy:** *Sweep for goals now (cheap, fast, no licence) → wallet specialist for pots & split-bill when demand is proven → embedded-savings bank as a premium upgrade later.*

---

## PART E — Diligence questions to email each shortlisted provider

1. Do you support **UK GBP** wallets/accounts today, and can a UK consumer fund and withdraw in GBP? *(Mangopay: this is the dealbreaker question.)*
2. Can we hold **pooled/escrow** balances and release on our trigger (split-bill)? Max hold duration?
3. Are we an **EMD/PSD agent** or **distributor** under your licence, and do you file the FCA notification? Expected timeline?
4. **Safeguarding** model — where does customer money sit, and what happens to it if you fail?
5. **Per-user KYC** — who runs it, what's the friction, and what tier unlocks deposits vs. payouts?
6. Full **pricing**: setup/onboarding fee, monthly minimum, per-pay-in, per-payout, FX, dormancy.
7. **Funding methods** — open-banking pay-in, card, Direct Debit? Settlement speed?
8. **Time to production** + sandbox access without NDA?
9. **Mobile SDKs** (React Native) and webhook model for reconciliation?
10. **Exit** — if we migrate, how do customer funds and wallet records port out?

---

## PART F — v1 architecture sketch (our Supabase / React Native stack)

**Golden rule:** the **provider is the source of truth for money**; our DB is a **mirror/ledger**, never the authority on actual funds.

**Phase 0 (sweep) data flow:**
1. RN client → Yapily SDK → user authorises a sweep from their bank to their own nominated savings account.
2. Yapily webhook → new Supabase **edge function** (`sweep-webhook`, `verify_jwt=false`, signature-verified, rate-limited — same pattern as `invite-preview`).
3. Edge fn writes a **mirror row** into the existing goal ledger.

> ⚠️ Ledger gotchas from our schema: `goal_contributions` has `CHECK(amount>0)` (no negative rows — withdrawals go through `goal_withdrawals`), and **NOT NULL** `source_amount`/`source_currency`/`exchange_rate`. Any real-money write must populate those or it 23502s. Don't reuse `transactions` for custody balances — `transactions.type` drives `current_account_balance` and would double-count.

**Phase 1 (custody wallet) additions:**
- `profiles.wallet_provider_id` (server-only, withhold client UPDATE grant — same pattern as `is_pro`/`is_verified`).
- New `wallet_ledger` table (provider txn id, idempotency key, status, amount, currency) as the mirror; reconcile nightly via pg_cron against provider balances (mirror the `reconcile-stale-pro` job).
- Split-bill: a `splitbill` escrow wallet per bill; contributions pay in, release pays out on settle. Reuse split-bill UI already in the app.
- **Idempotency + webhook signature verification are mandatory** (money moves — no fail-open).

**Build order:** schema (mirror tables + grants) → provider sandbox + webhook edge fn → RN funding flow → reconciliation cron → KYC gating → go-live with one provider.

---

## Caveats
- **Mangopay UK/GBP support is unconfirmed** — verify before shortlisting them for a UK-first launch. Its figures are from third-party reviews (site blocked this session; pricing is sales-gated).
- All pricing except Griffin's is indicative — confirm directly under NDA.
- Custody of client money is regulated; nothing here substitutes for a compliance/legal review and a regulated principal partner.
