# Wallet / Custody Alternatives Research — 2026-07-06

**Goal:** let users store real GBP in pots/goals inside STASH AI, after rejections/stalls from Lemonway (sales-gated), Yapily (fund-in only), Mangopay (volume minimums), and no self-serve path at Griffin Treasury / Stripe Treasury / Airwallex.

**Method:** deep-research workflow — 5 search angles, 15 sources fetched, 75 claims extracted. ⚠️ Adversarial verification stage failed on session rate-limit (all 25 verifier panels errored), so every figure below is source-quoted but **unverified** — confirm on the live page before relying on it.

---

## The reframe that changes the game

Everything tried so far was the **custodial e-money model**: STASH holds pooled client money under a provider's EMI licence. That model's providers are sales-gated and volume-gated almost everywhere — a pre-revenue app keeps losing that fight.

The **embedded savings model** flips it: each user gets a real, FSCS-protected deposit account **in their own name** at a licensed UK bank, opened via API from inside the app. STASH never touches client money, needs **no FCA permissions**, and the "pot" UX is identical (the existing virtual pots + round-ups + payday auto-save rails map onto real accounts). Consumer protection is *stronger* than e-money safeguarding (FSCS £85k). This is the model the research says is actually open to a startup this size.

---

## Ranked shortlist

### 1. Griffin — embedded white-label savings accounts (re-approach, different product)
- Source: griffin.com/products/savings-accounts (primary)
- UK bank (PRA-authorised, FCA-regulated, FRN 970920). White-label savings accounts embedded via API; accounts in each end-user's own name; **FSCS-protected**; client company **needs no FCA permissions**.
- Eligibility stated broadly: "UK limited companies serving SMEs or consumers" — **no minimum volume/revenue/user-count disclosed**. Free self-serve sandbox; production via contact-sales.
- Note: the earlier "no self-serve account access" experience was Griffin's BaaS/operational accounts. The **savings-accounts product is a different funnel** — apply to that, positioned as "embedded savings for a live consumer savings app".
- FCA authorization needed: **No**. Cost: undisclosed (sales). Rejection risk: medium — sales-gated but eligibility text is the most startup-open of any provider found.

### 2. Bondsmith — savings-as-a-service (new lead)
- Source: bondsmith.com (primary)
- FCA-authorised EMI (FRN 955601); customer money held at **real partner banks** (hub account at HSBC) → users' savings sit in FSCS-protected bank deposits. Partners ride on Bondsmith's authorisation for the e-money layer.
- Built for platforms embedding cash savings (advisers, fintechs, charities). Homepage is consumer/adviser-facing; the fintech-embed offer lives behind their partnerships/B2B channel — needs direct outreach, no public minimums found.
- FCA authorization needed: **No**. Rejection risk: unknown-medium (no published minimums; positioned exactly for this use case).

### 3. Weavr — e-money wallets under Paynetics UK umbrella
- Source: weavr.io (primary)
- Embedded e-money accounts, wallets, Mastercard cards. Weavr is a **distributor of Paynetics UK** (FCA EMI, FRN 942777) — customers need no own FCA authorization.
- **Self-serve sandbox** (Embedder Portal), production gated on a briefing call. Stated target is B2B SaaS (HR, travel, procurement), not consumer fintech — medium-high rejection risk for a consumer savings app, but the sandbox costs nothing to try and the pitch can lean on "financial wellness platform".

### 4. ClearBank — embedded savings via full banking licence
- Source: clear.bank insights (blog, self-promotional — discount accordingly)
- Real GBP accounts with individual sort codes/account numbers, funds at the Bank of England, FSCS protection, direct Faster Payments/CHAPS. End-user deposits in **individual customer accounts, not pooled wallets**.
- Enterprise-tier direct; realistic only **via an aggregator** riding on ClearBank (ClearBank's own content names OpenPayd and Railsr as end-to-end embedded-finance routes). Railsr has a regulatory-crackdown history (PayrNet) — counterparty risk flag.

### 5. Modulr — platform (wallet) product is sales-gated
- Sources: modulrfinance.com pricing calculator (primary), finexer blog
- Published small-business tiers exist (Bronze ~£30/mo per one source; another says 200 payments + £0.35/extra — **sources conflict, unverified**) but those cover the business's own payment ops (AP, payroll, company cards), **not** client-money wallets for app users.
- The relevant product (embedded payments platform) is separate "Platform Pricing": sales-led, no published rates, aimed at scale. Also FCA-restricted period in 2023 (Sifted). Low priority.

### 6. Swan — ruled out
- €2,990/mo entry ("Swan on demand"), IBANs FR/DE/ES/NL/IT only, **no GBP/UK support** on pricing page. Dead end for this use case.

---

## Regulatory routes (if a provider ever requires it)

- **EMI/EMD agent of a principal**: no own FCA licence needed; principal registers you with the FCA (~30–60 days, filing fee ~£250 per crassula/regulatorycounsel sources). BUT practitioner source (PSP Lab "EMD agent dirty secrets") warns principals charge real setup + monthly fees and few take tiny startups — this route only matters once a principal wants you, it isn't itself the unlock.
- **Small EMI registration**: caps (avg outstanding e-money ≤ €5m, monthly payment volume ≤ €3m) are no barrier at STASH's scale, but **safeguarding is mandatory even for small EMIs**, and any application filed now is assessed under the FCA's new safeguarding regime effective **7 May 2026** (CASS 15 / SUP 3A) — higher compliance bar, months of work, real cost. Last resort only.

## Non-custodial fallback (zero-provider option)
Open-banking sweeping: pots stay virtual in STASH; money moves into the **user's own** savings account (or a partner-bank account in their name) via PIS/VRP. No client money held, no licence. Yapily rejected fund-in, but TrueLayer PIS / Stripe FC scaffolding already exists in the codebase. Weakest UX (money isn't "inside" the app) but shippable without anyone's approval.

---

## Recommended plan of attack (in order, run in parallel where possible)
1. **Griffin savings-accounts application** — sign up to the sandbox (free, self-serve), then contact sales specifically about the *embedded savings* product. Pitch: live iOS consumer savings app, pots/goals UX already built, want FSCS accounts in users' names.
2. **Bondsmith partnerships outreach** — same pitch; ask for embedded/API cash-savings partnership terms and minimums.
3. **Weavr sandbox** — self-serve; validate the wallet API shape while 1–2 respond.
4. Keep **agent/small-EMI** and **VRP-sweeping** as fallbacks; do not start an FCA application now.

## Verification TODO (rate-limited today; resets 6:20am)
- Confirm Griffin savings product eligibility + that no FCA permissions are needed (live page).
- Confirm Bondsmith offers a fintech-embed API tier and its minimums (their B2B pages / call).
- Confirm Weavr consumer-app acceptance (their sales call will answer this fastest).
- Resolve the conflicting Modulr Bronze pricing figures if Modulr is ever pursued.
