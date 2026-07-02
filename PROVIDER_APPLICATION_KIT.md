# Money-Custody Provider Application Kit — apply to all, keep options open

**Date:** 2026-06-24
**Goal:** apply/onboard in parallel to every viable wallet/custody + open-banking provider so we have leverage and a fallback. Companion to [MONEY_CUSTODY_RESEARCH.md](MONEY_CUSTODY_RESEARCH.md).

> **How to use:** paste the **Master Answers** (Section 1) into each onboarding form. Use the **per-provider angle** (Section 3) for the "tell us about your product / why us" free-text box. Fill the `<<PLACEHOLDER>>` fields with your real entity + volume numbers before submitting.

---

## 1. Master answers (reusable across every form)

| Field forms ask for | Answer to paste |
|---|---|
| **Legal entity** | `<<Registered company name, company number, country of incorporation>>` |
| **Registered address** | `<<…>>` |
| **Directors / UBOs** | `<<names + % ownership>>` |
| **Website** | `<<stash website URL>>` + App Store / Google Play links |
| **Product (one-liner)** | STASH is a UK personal-finance app: save toward goals, set money aside in named "pots," and split shared bills with friends. |
| **What you do now** | Today we read bank data (account aggregation) and provide AI money coaching. We do **not** yet hold or move customer money. |
| **What you want from this provider** | Let users **fund, hold and move real money**: deposit into savings goals, hold balances in pots, and pool money in a split-bill **escrow** until a shared bill is settled. |
| **Business model** | B2C consumer app with C2C group money-pooling (shared goals + split bills). Monetised via a Pro subscription. |
| **Money flow** | **Payers:** UK consumers funding from their own bank account / card. **Held in:** a wallet per user (their pots/goals) and a **pooled/escrow wallet** for shared goals & split-bills. **Payouts to:** the user (their own savings), the goal organiser, or bill recipients. |
| **Why a wallet/escrow (not just payments)** | Group goals and split-bills require **holding pooled funds until release** — that's the core reason we need a wallet/EMI partner vs. simple card payments. |
| **Funding methods wanted** | Open banking (Pay by Bank) and/or card pay-in. |
| **Geography** | **UK first (GBP).** Likely EU expansion later. |
| **Currency** | GBP primary. |
| **Regulatory model wanted** | Operate as your **EMD/PSD agent or distributor** — you hold the licence, safeguard the funds; we provide the UX. |
| **Tech stack / integration** | React Native mobile app, Supabase backend. Need REST API + webhooks; React Native SDK a plus. |
| **Volumes** | `<<expected users, monthly txn count, AVG txn size, projected annual payment volume>>` — *be realistic; we're at soft-launch scale (a few hundred users). KYB will verify.*|
| **Compliance** | Happy to complete KYB/UBO checks; want provider-run end-user KYC/AML. |

---

## 2. The application list (self-serve first — do these today)

> **⚠️ Reality check (2026-06-24):** the **enterprise-tier** providers gate on volume and will reject a pre-revenue app. **Mangopay REJECTED us** — reason was *scale*, not fit: "not the right fit for all sizes of platforms… reconnect as your aTPV [annual Total Payment Volume] reaches our minimum threshold." Expect the same from ClearBank, possibly Modulr. **Prioritise early-stage-friendly providers** (Lemonway, self-serve open-banking, Griffin sandbox, Stripe) and park the enterprise tier until we have volume.

**Tier 1 — custody / wallet (the ones that can hold money):**
| Provider | Model | How to apply | Status / Notes |
|---|---|---|---|
| **Lemonway** | EU PI, consumer escrow wallets | *In progress* | **PRIMARY** — best fit for split-bill escrow; takes smaller platforms |
| **Airwallex** | UK **EMI** (FRN 900876) | airwallex.com/en-uk → Sign up / Contact sales | UK-GBP confirmed; confirm consumer end-users + no volume gate |
| **Griffin** | UK **bank** (FSCS + interest) | **griffin.com → free sandbox (no NDA)** | Startup package exists; free to start, pricey to go live (£15k + £3.5k/mo) |
| **Modulr** | UK EMI (agent model) | modulrfinance.com → Contact | UK rails; may gate on volume |
| **Cashflows** | UK EMI / acquirer | cashflows.com → Contact | Optional |
| **Mangopay** | EU wallet/escrow specialist | — | ❌ **REJECTED 2026-06-24** — enterprise aTPV minimum. Revisit at scale. |
| **ClearBank** | UK clearing bank | clear.bank → Contact sales | Enterprise; likely same volume gate — low priority |
| **Stripe** | Self-serve (Connect) | stripe.com → Sign up | No minimum; UK custody/Treasury limited but fast to start |

**Tier 2 — open-banking fund-in / sweeping (do NOT hold funds — complementary, not a custody alternative):**
| Provider | Use | How to apply |
|---|---|---|
| **Yapily** | AIS/PIS + Sweeping VRP, UK+EU | yapily.com → Get started (console signup) |
| **TrueLayer** | Pay-by-Bank fund-in, UK leader | truelayer.com → Sign up (console) — *re-engage; prior outreach went cold* |
| **GoCardless** | Bank debit + open banking | gocardless.com → Sign up |

> **Why both tiers:** a custody partner (Tier 1) holds the pot/escrow balance; an open-banking partner (Tier 2) is the cheapest way to *fund* a deposit and to *sweep* into savings. You'll likely end up with **one of each**.

---

## 3. Per-provider angle (for the "tell us about your product / why you chose us" box)

- **Lemonway / Mangopay:** "We're a consumer savings & bill-splitting app that needs **per-user wallets and escrow** to pool money for shared goals and split-bills, then release on settlement — the multi-party wallet model you're built for."
- **Airwallex:** "We need **UK-GBP wallets and payouts** for a consumer savings app, with headroom to add **multi-currency/international** as we expand to the EU. Your UK EMI licence + global rails fit both stages."
- **Modulr:** "We need **safeguarded GBP accounts** and reliable UK payment rails (FPS) to hold savings-pot and split-bill balances, operating under your licence as an agent."
- **Griffin:** "We want **embedded, interest-bearing, FSCS-protected savings** so users can grow goal balances inside our app — a retention feature for our Pro tier."
- **Yapily / TrueLayer / GoCardless:** "We need **Pay-by-Bank fund-in and sweeping** so users can move money from their own bank into savings — low-cost A2A, not custody."

---

## 4. Boundaries (what I can and can't do)

I can prep every answer, tailor the blurbs, and **open the application pages in your browser** for you. I will **not** submit forms, create accounts, or enter your company/UBO/financial details myself — onboarding to a regulated payment institution must be completed and signed by you. Fill the `<<placeholders>>`, then submit.
