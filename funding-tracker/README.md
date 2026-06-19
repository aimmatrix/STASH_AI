# STASH AI — Money & Funding Tracker

A single-file, offline tracker for your app's money: revenue in, funding raised, money spent,
and how it's split across wallets. Built for funding conversations — see cash on hand, profit,
runway and where every pound sits, at a glance.

## How to open it

**Just double-click `index.html`.** It opens in your browser. No install, no internet, nothing to set up.

Tip: drag `index.html` onto your browser, or bookmark it so it's one click away.

## How your data is saved

- Everything you enter saves **automatically** in that browser, on this computer.
- It is **private** — nothing is uploaded anywhere.
- Open the same file in the **same browser** to see your numbers again.
- **Back up regularly:** click the ↓ download icon (top right) to save a `.json` file.
  You can restore it later from Settings → "Restore from file" (e.g. on a new laptop).

## What's inside

- **Overview** — cash on hand, **MRR**, funding raised, monthly costs & runway, plus charts for
  revenue vs spending, where the money sits, and your upcoming bills.
- **Subscribers** — add a paid user each time someone subscribes: pick **monthly or yearly** and the
  price. Your **MRR** and **ARR** build automatically (yearly plans count as price ÷ 12) and show on
  the Overview. The last price you used is remembered, so adding the next user is one tap. Remove a
  user when they churn.
- **Wallets** — a pot per purpose (Funding, Revenue, Lights-on, Marketing, Profit). Create
  sub-wallets, and use **Move / split** to push money between them.
- **Bills** — your recurring running costs (Supabase, AI APIs, App Store fees, domain, retainers…).
  Enter the amount + cycle (weekly/monthly/quarterly/yearly) and it shows your true **committed
  monthly** cost, yearly total, and what's due next. **Log payment** records the actual expense from
  a wallet and rolls the due date to the next cycle.
- **History** — every money move, filterable, editable, exportable to CSV.

> **Net burn & runway** = (monthly costs from Bills) − (MRR from Subscribers). The Overview shows
> both, so you always see how close your subscriptions are to covering your running costs.

## Money model (so the numbers make sense)

- **Revenue** and **Funding** add money *into* a wallet.
- **Spend** takes money *out* of a wallet.
- **Move** transfers between wallets (doesn't change total cash — just reallocates it).
- **Profit** = total revenue − total spend (funding is excluded — it's not profit).
- **Cash on hand** = sum of all wallet balances = revenue + funding − spend.
- **Runway** = cash ÷ average monthly spend.

## Want it online instead of local?

This is one static file, so it can be deployed to Vercel/Netlify in a minute if you'd
rather reach it from any device. Ask and it can be wired up.
