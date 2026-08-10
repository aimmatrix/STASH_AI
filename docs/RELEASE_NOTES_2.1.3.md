# App Store release notes — 2.1.3 (build 100)

Paste the block below into **What's New in This Version** in App Store Connect.
UK English. 1,180 characters (limit 4,000).

---

```
Everything's free until 31 August — every Pro feature, no card needed.

SPLIT BILLS THAT ACTUALLY SETTLE
• Pay someone back in parts — partial payments tracked to the penny
• A full payment ledger on every bill, so nobody argues about who paid what
• Quick IOUs for when you just need to log "I owe you £12"

A REAL PLAN FOR YOUR DEBT
• Snowball and avalanche payoff plans, side by side
• See your actual debt-free date, and what an extra £10 a month buys you

ATLAS GOT SHARPER (AND MEANER)
• Roast Me — ask Atlas what it really thinks of your spending
• New heat slider: dial the roast from gentle nudge to full flame
• Switch personas straight from the chat header
• Product recommendations now come with real sources, not invented links

SOLON REMEMBERS
• Voice calls are saved as transcripts you can read back
• New call history screen

YOUR ACCOUNT, YOUR CONTROL
• New Personal details screen — see and change your sign-in email
• Signed up with Google or Apple? You can set a password now too

FAMILY
• Push notifications when chores are claimed, completed, or approved

FASTER AND STEADIER
• Noticeably quicker startup
• Fixed a crash some people hit on launch
```

---

## Scope check

Everything above landed **after** `d5c3c3ef` (2026-08-07 18:45), the commit that bumped
the version from 2.1.2 to 2.1.3 — so it is genuinely new to this release.

Deliberately **not** mentioned:
- **Family Pro (£9.99 tier)** — staged in App Store Connect and RevenueCat, but the
  `default` offering is still current, so it has zero live impact. Announcing it would
  advertise something users cannot buy.
- **HTTPS password-reset links** — the client still uses the `stashai://` scheme; the
  `stash.astraai.co.uk/reset-password` page returns 404 (Vercel not deployed). The two
  are consistent, so reset works, but there is nothing user-visible to announce.

## Backend dependencies — all live, verified 2026-08-09

| Dependency | State |
|---|---|
| `20260808184438_split_partial_payments` migration | Applied |
| `splitbill-mark-paid` v21, `splitbill-submit-proof` v8, `splitbill-respond` v17 | Redeployed 08 Aug |
| `truelayer-pis-status` v12, `truelayer-pis-webhook` v11 | Redeployed 08 Aug |
| `calculate-debt-payoff` v19 | Redeployed 08 Aug |
| `gemini-proxy` v93 | Redeployed 09 Aug |

No server change ships behind this client.
