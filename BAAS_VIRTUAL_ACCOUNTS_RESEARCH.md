# BaaS / Virtual Accounts & Transaction-Control Research

**Date:** 2026-06-17
**Context:** Research into how STASH could let users **deposit money into in-app accounts** and **control/stop transactions** (beyond read-only bank linking). Resolves the parked "BaaS custody pick" decision.
**Method:** Live review of provider websites/docs (Chrome) + web search, June 2026.

---

## TL;DR

- The request splits into **three different regulated products**, not one. Cost/time/licensing jump massively as you go down the list.
- **You cannot "stop" a transaction on a user's *externally-linked* bank account.** Open Banking is read-only. To stop/freeze/limit spending, the money must live in an account **you (or your BaaS partner) issue**.
- Becoming your own FCA-authorised EMI is **not realistic** for a small team (~£350k+ capital, safeguarding, dedicated compliance/MLRO, 6–12+ month authorisation). The only viable route is **riding a partner's licence**.
- Deciding filter turned out to be **B2C vs B2B**: most "BaaS" vendors have abandoned consumer apps. STASH is consumer.
- **Recommended stack:** **Griffin** (hold money / FSCS-protected savings) now, **+ Stripe Issuing** later (cards + real-time stop/freeze/limit) *if* STASH becomes a spending account. No single self-serve vendor does both for a small UK consumer app.

---

## The three products (and the regulatory line)

| What we asked | What it actually is | Touch customer money? | Regulatory burden |
|---|---|---|---|
| "Bank linking" (read balances/txns) | **Open Banking / AIS** (read-only) | No | Low — already scoped (TrueLayer/Plaid/Stripe FC) |
| "Virtual accounts users put money into" | **E-money / safeguarded accounts (BaaS)** | **Yes — you hold/safeguard funds** | High — EMI licence *or* partner whose licence you ride |
| "Stop transactions" | **Card issuing w/ real-time spend controls** | Yes — money sits in an account *you* provision | High — partner licence + card scheme/processor |

### Critical insight
"Stop transactions" only works if **you issue the card/account**. Open Banking lets you *see* a Monzo/Barclays transaction after the fact — you have **zero** authority to block it. To freeze/decline/limit, the user must hold money in a STASH-issued account/card.

---

## Tier 1 — Bank linking (AIS) — already scoped, no change
Read-only. Cannot fund accounts or stop transactions.
- **US self-serve:** Stripe Financial Connections
- **CA/US:** Plaid
- **UK/EU:** Yapily / TrueLayer (sales-gated)

Do **not** rebuild this for the deposits/control use case — it's the wrong layer.

---

## Tier 2 + 3 — Virtual accounts + transaction control (the new ask)

### Provider verdicts (from their own sites, June 2026)

| Provider | Verdict for STASH | Evidence |
|---|---|---|
| **Weavr** | ❌ **Eliminated** | Repositioned to *"Embedded finance for digital B2B products."* All use cases are employee benefits, expense cards, AP, BNPL, loyalty, gifting, travel. **No consumer offering.** Distributor of Paynetics (FCA EMI, UK + EU). |
| **Modulr** | ⚠️ **Poor fit** | Self-serve = *"Payments Automation for business"* (payroll, AP, spend mgmt). Own T&Cs: *"Intended usage of accounts is for supplier, payroll, tax, expenses."* Consumer embedded accounts = separate enterprise/partner deal, sales-gated. FCA EMI (FRN 900573). Self-serve plans: Bronze £30/mo, Silver £110/mo, Platinum £500/mo — **all B2B**. |
| **ClearBank** | ⚠️ **Enterprise only** | Real consumer-app backer (powers Chip, Raisin) via agency/embedded banking + interest. Sales-led, high bar, no self-serve. Too heavy for current stage. |
| **Stripe Treasury** | ❌ **Not UK** | Confirmed **US-only** in 2026 (docs: "available… for businesses serving US-based commercial businesses"). Cannot give UK users a stored balance. |
| **Griffin** | ✅ **Best fit (accounts)** | Explicitly targets *"Wealth and savings apps."* **FSCS-protected** + safeguarding accounts, embedded savings w/ interest, KYC via "Verify". **Free sandbox, no NDA, transparent pricing.** A real licensed UK bank. **No card issuing → no card-level transaction control.** |
| **Stripe Issuing** | ✅ **Best fit (stop transactions)** | **UK-live** (cards issued by Stripe Payments UK Ltd, FCA). Real-time authorise/decline webhooks, freeze cards, spending limits, MCC blocking, SMS confirm. Already on Stripe. **Needs a funding/accounts layer.** |

### Pricing captured
- **Griffin — Platform banking:** ~**£15,000 one-off** onboarding (go live 6–8 weeks) **+ £3,500–£5,000/mo** minimum spend (discounts up to 40% at higher tiers). Earn interest/commission from 1.75%. Startup package available for eligible new UK companies. Free sandbox to start today.
- **Griffin — Business banking (own funds):** from £100/mo, interest from 1.75% (1.76% AER, tracks BoE base rate).
- **Modulr (B2B self-serve):** Bronze £30/mo (80 payments), Silver £110/mo (500), Platinum £500/mo (3,000); +£0.32–£0.80 per extra payment; FX 0.5–1.2% (via Currencycloud); CHAPS +£17.50.
- **Weavr / ClearBank:** pricing not public — sales-gated.

---

## Recommendation

**No single self-serve vendor gives a small UK consumer app both deposit accounts AND card spend-control.** The "best" is a two-part stack:

### 🥇 Virtual accounts ("put money in"): **Griffin**
Only provider that is simultaneously: (1) built for **consumer** savings/wealth apps, (2) **FSCS-protected** (huge trust signal for a savings app), (3) genuinely **self-serve** (free sandbox, no sales gate), (4) a licensed bank (clean safeguarding). Maps perfectly to STASH's savings/goals DNA. Cost is real but transparent.

### 🥇 "Stop transactions": **Stripe Issuing**
Issue the card yourself → real-time approve/decline per authorisation, freeze, limits, MCC blocking. UK-live, and STASH already runs Stripe.

### Pragmatic path
**Start with Griffin alone.** STASH is a savings/coaching app, not a spending-card neobank. "Users put money into a STASH pot, FSCS-protected, earning interest" is a clean, defensible v1, prototypable for £0 in Griffin's sandbox. Layer **Stripe Issuing** later *only if* STASH becomes a true spending account with card controls. Don't force a single vendor — Griffin (hold money) + Stripe Issuing (control spending) is the realistic stack comparable UK apps converge on.

---

## Flags before committing
- **Regulatory step-change:** STASH becomes a place that holds user money. Even riding Griffin's licence, STASH inherits KYC/AML, financial-promotions rules, complaints handling, transaction monitoring, support load. Deserves a deliberate founder go/no-go.
- **Positioning shift:** Changes risk profile and App Store framing from "AI money coach that reads your accounts" to "STASH holds/controls your money."
- **Comparable apps:** Chip, Plum, Moneybox (UK savings apps) follow this model — typically partner-backed (e.g., ClearBank) or self-authorised.

---

## Sources
- [Griffin BaaS](https://griffin.com/) · [Griffin Pricing](https://griffin.com/pricing)
- [Weavr](https://www.weavr.io/) (B2B SaaS positioning)
- [Modulr](https://www.modulrfinance.com/) · [Modulr Pricing (Business)](https://www.modulrfinance.com/pricing-for-business)
- [ClearBank](https://clear.bank/)
- [Stripe Treasury for platforms (docs)](https://docs.stripe.com/treasury/connect) — US-only · [Stripe Issuing UK](https://stripe.com/gb/issuing)
- [Best BaaS Providers UK – Gemba](https://ge.mba/research/best-baas-providers-in-the-uk) · [Top Virtual IBAN Providers 2026 – SDK.finance](https://sdk.finance/blog/top-virtual-iban-providers-a-structured-guide-for-psps-emis-and-fintech-platforms/) · [Stripe Treasury Review 2026 – Open Banking Tracker](https://www.openbankingtracker.com/embedded-finance/stripe-treasury) · [Best Card Issuing Platforms 2026 – Stitch](https://www.stitch.co/insights/best-card-issuing-platforms-2026)
