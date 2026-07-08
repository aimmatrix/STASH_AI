# Yapily Call Prep

**Call:** tomorrow (~2026-06-25)
**Context:** open-banking provider for STASH. Companion to [PROVIDER_APPLICATION_KIT.md](PROVIDER_APPLICATION_KIT.md) and [MONEY_CUSTODY_RESEARCH.md](MONEY_CUSTODY_RESEARCH.md).

> **Framing to hold in your head:** Yapily is the *"get money out of the user's bank"* layer. It does **NOT** hold funds. The held balance (pots, split-bill escrow) lives with our **custody partner (Lemonway)**. Yapily moves money in; Lemonway holds it.

---

## The one-liner to open with
> "We want **Pay by Bank** to fund savings deposits, and **VRP/sweeping** for recurring auto-save. We hold balances with a separate EMI, so we need Yapily for **initiation and data, not custody**."

That signals you understand the stack and keeps the conversation on the right products.

---

## Services we'd use

**1. Payment Initiation (PIS) — "Pay by Bank"** ← primary
- User funds a deposit/top-up into a goal or pot straight from their bank, one tap, instant.
- The core "put money in" rail.

**2. Variable Recurring Payments (VRP) — recurring auto-save**
- **Sweeping VRP** (me-to-me, **free** under CMA mandate) → recurring transfers into the user's **own** savings account (round-ups, payday auto-save, recurring goal contributions).
- **Commercial VRP** (newer, bank-priced) → recurring payments to a **third party** (e.g. into our Lemonway wallet).

**3. Data / Account Information (AIS) — optional**
- Account aggregation + balances/transactions + account verification.
- We likely already aggregate elsewhere — only take this if consolidating. Don't get upsold.

**NOT using Yapily for:** custody/holding (can't), card payments (A2A only), payouts to users (comes from the custody partner).

---

## The nuance that decides cost — ask FIRST
Where the money lands changes the product and the price:

| Money goes to | Yapily product | Cost |
|---|---|---|
| User's **own** savings account | **Sweeping VRP** | **Free** (CMA-mandated) |
| **Our Lemonway wallet** (third party) | **PIS** single payment, or **Commercial VRP** (recurring) | **Priced** |

**Key question:** *"Can VRP pay into a third-party safeguarding account, or is VRP strictly me-to-me sweeping?"* — shapes how we build recurring auto-save and what it costs.

---

## Questions to get answered
1. **Pricing** — per-PIS fee, VRP fees, setup fee, monthly minimum. **Confirm no volume gate** (we're early-stage; Mangopay already rejected us on volume).
2. **UK bank coverage** for instant PIS *and* VRP — which banks are live.
3. **Regulatory model** — do we operate under Yapily's PISP/AISP permission as their agent/technical provider, or need our own?
4. **Reconciliation** — webhooks for payment status + a **React Native SDK**.
5. **Failures/refunds** — how reversals and failed payments are handled (matters for split-bill).
6. **Sandbox access + time-to-production.**
7. **Commercial VRP / UKPI** — availability and timeline (UKPI scheme went live 2 Jun 2026; Wave 2 e-commerce H2 2026).

---

## How it fits our build (for context, not to over-share)
- Phase 0 goal-deposits: Yapily **PIS** pay-in → mirror as goal contribution. Cheapest, no custody.
- Recurring auto-save: **Sweeping VRP** into user's own savings (free) OR **Commercial VRP** into Lemonway wallet (priced).
- Pots / split-bill escrow: money initiated via Yapily, **held by Lemonway**, released on settlement.
- Stack: React Native + Supabase; need REST API + webhooks for reconciliation.

---

## Red flags / watch-outs
- Don't let them frame Yapily as a custody solution — it isn't. Keep custody with Lemonway.
- Don't commit to AIS unless we're consolidating aggregation onto them.
- Get the **third-party VRP answer** in writing — it's the difference between free and paid recurring auto-save.
