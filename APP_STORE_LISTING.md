# Stash AI — App Store & Google Play Listing Copy

> **CHANGELOG — 2026-06-29 anti-impulse reposition.** This doc replaces the
> v2.0.0 "AI money team / live UK bank linking" framing. Per the PMF report
> (`PMF_REPORT_2026-06-29.md`, §4–5), both go-to-market surfaces were still
> selling the contested generic "AI money coach / Finance Tracker" category we
> pivoted away from. The listing now leads with the **anti-impulse wedge** —
> *the money app that talks you out of it, before you buy* — built on the
> **Affordability Check** (Green / Amber / Red verdict, payday-aware) as the
> moat, with the **Solon call** as the delivery ritual. Budgeting / tracking /
> bank-linking are demoted to supporting features; finance keywords live in the
> ASO keyword field, not the positioning copy.
>
> **Positioning spine:** *"The money coach that calls you before you overspend."*
>
> **Guardrails honoured in this copy:**
> - **No voice-exclusivity claims.** Cleo (Cleo 3.0, Jul 2025) and Starling
>   (Mar 2026) both shipped voice — "the only AI you can talk to about money"
>   is factually false. Solon is framed as an *experience* ("call Solon before
>   you splurge"), never as exclusive. The description was grepped for
>   `only / first / no other / nobody / unlike any` — **clean**.
> - **Claims mirror shipping behaviour.** The Green/Amber/Red verdict lines are
>   paraphrased from the live strings in `components/AffordabilityCard.tsx`
>   (verdict headlines + the Red wait-until-payday / save-plan options). No
>   invented UI.
> - **No price or specific trial-length number** in the description — the trial
>   length is under A/B test (`default_redesign` paywall experiment). The
>   mandatory Apple subscription-info block + Terms/Privacy URLs are retained.
> - **Brand:** the "Stash AI" brand token is kept. See the App Name section for
>   the recommendation vs. alternates and the **unresolved "Stash" trademark
>   caveat** (`TRADEMARK_REPORT.md` — SEVERE risk: Grab $425M acq, FRIENDSTASH
>   TTAB, Cleo tagline). Store metadata is reversible, so we proceed; resolve
>   the name before pouring paid spend behind it.
>
> Anything mentioning UK bank linking / instant split-bill transfer / UK Tax
> assumes a UK user — those are UK-only (TrueLayer coverage) and are now
> supporting bullets, not the headline.

---

## 🍎 APPLE APP STORE

### App Name (30 chars max)

**✅ Recommendation — keep the brand, swap the generic descriptor:**
```
Stash AI: Stop Overspending
```
*(27 chars)*

**Alternates (founder's pick — drops the "AI" token to buy room for the wedge verb):**
```
Stash: Talk Before You Spend
```
*(28 chars)*
```
Stash: Stop Impulse Buys
```
*(24 chars)*

> Recommendation leads with the retained **Stash AI** brand + an anti-impulse
> descriptor that replaces the old "Finance Tracker." All three are ≤30 chars
> (`printf '%s' "<name>" | wc -c`). **Caveat:** the "Stash" mark carries SEVERE
> trademark risk (`TRADEMARK_REPORT.md`); metadata is reversible so ship now,
> but settle the brand before funding acquisition against it.

---

### Subtitle (30 chars max)

**✅ Recommendation:**
```
Talks you out of it. Calmly.
```
*(28 chars)*

**Alternates:**
```
Pause before you splurge
```
*(24 chars)*
```
The pre-spend money check
```
*(25 chars)*

> All ≤30 chars. The subtitle reinforces the anti-impulse promise; it does
> **not** repeat the "Stash"/"overspending"/"spend" tokens already carried by
> the title (ASO de-duplication).

---

### Promotional Text (170 chars — updatable anytime without resubmission)
```
Before you tap your card, ask: can I really afford this? Stash gives you a Green, Amber or Red verdict against your payday — and you can call Solon to talk it through.
```
*(167 chars — anti-impulse hook + the affordability verdict + the Solon call.
Verify with `python3 -c "print(len(open('promo.txt',encoding='utf-8').read()))"`;
note `wc -c` over-counts because the em-dash is 3 bytes / 1 Apple char.)*

---

### Description (4000 chars max)

```
The money app that talks you out of it — before you buy.

Most finance apps show you what you already spent. Stash AI steps in at the moment that actually matters: right before you tap your card. Ask "can I really afford this?" and get a straight, honest answer built around your real pay cycle — not a guilt-trip after the damage is done.

──────────────
THE AFFORDABILITY CHECK
──────────────
Tell Stash what you're about to buy. It checks your wallet, your goals and how many days are left until payday, then gives you one clear verdict:

• Green — "Yes, you'll still have enough per day until payday." Go for it.
• Amber — "Doable, but it tightens things." See exactly how much your daily safe-to-spend drops, and for how many days, before you decide.
• Red — "Not right now — that's more than you can comfortably spare before payday." Get a wait-until-payday option and a save-this-much-a-week plan instead.

It's the gut-check you'd text a sensible friend — except it actually knows your numbers.

──────────────
CALL SOLON BEFORE YOU SPLURGE
──────────────
Solon is the voice you call when you're tempted. Talk it through out loud — "should I book this?" — and Solon walks you back through your wallet, your payday and your goals, calmly, and tells you straight. The pause that saves you money, on a phone call instead of a buried menu.

──────────────
ATLAS — YOUR MONEY CHAT
──────────────
Atlas is your warm, plain-English money chat. Ask anything — "where did my money go this week?", "can I afford a £200 weekend?" — and get an answer in seconds, with the real context of your spending. No jargon, no lectures.

──────────────
BUDGETS BUILT AROUND PAYDAY
──────────────
Tell Stash when you get paid and your budget spreads across YOUR pay cycle, not the calendar month. A live daily safe-to-spend keeps the affordability check honest, and category nudges fire before you overspend.

──────────────
GOALS, POTS & SAVING TOGETHER
──────────────
Set goals, split them into milestones, and stash money toward what matters. Save with a partner or housemates in a shared goal with in-thread chat, and round up spare change into pots automatically.

──────────────
SUBSCRIPTIONS, SURFACED
──────────────
See every recurring charge, its billing date and what it costs you a year — so the forgotten free-trials and creeping renewals stop quietly draining you.

──────────────
PRIVATE & HONEST BY DESIGN
──────────────
Stash makes money when you subscribe, never by pushing you to spend more. No selling your data. No upsell mid-conversation. And if Stash Pro isn't for you, cancel in one tap from your Apple settings — no dark patterns, no hoops.

──────────────
STASH PRO
──────────────
Stash Pro unlocks the deeper layer: unlimited Atlas chat, Solon voice calls, weekly money recaps, monthly audits, AI-built category budgets and spending simulations. Start free; upgrade once Stash has already earned it.

──────────────
SUBSCRIPTION INFORMATION
──────────────
Stash Pro is a monthly or annual auto-renewing subscription. Payment is charged to your Apple ID at confirmation of purchase. The subscription auto-renews unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in Settings → Apple ID → Subscriptions.

Terms of Use: https://diamond-canid-0ba.notion.site/Terms-of-Service-33dde97f67178083bb28cef2b2ae5446
Privacy Policy: https://diamond-canid-0ba.notion.site/Stash-AI-Privacy-Policy-31ede97f6717809591a6c8130deef04a
```

*(**3,474 chars** — Apple counts characters, not bytes. Verify with
`LC_ALL=en_US.UTF-8 wc -m < description.txt` or
`python3 -c "print(len(open('description.txt',encoding='utf-8').read()))"`.
NOTE: a plain `wc -c` reports ~4,022 because every em-dash (—) and the divider
`──────────────` are multi-byte UTF-8 — that's the byte count, NOT Apple's
limit. The divider line is 14 box-drawing chars `──────────────`, no spaces.
Grepped for exclusivity words `only/first/no other/nobody/unlike any` — **clean**.
The Green/Amber/Red lines paraphrase the live verdict strings in
`components/AffordabilityCard.tsx`.)*

---

### Keywords (100 chars max, comma-separated, NO spaces after commas)
```
budget,impulse,affordability,payday,subscriptions,savings,goals,money,finance,split bill,no spend
```
*(**97 chars** — verify with `printf '%s' "<paste>" | wc -c` before upload;
Apple rejects on overflow and a Markdown paste can silently add a space after
each comma. Keeps the ASO finance terms (budget, subscriptions, savings, goals,
money, finance, split bill) plus the new wedge terms (impulse, affordability,
payday, no spend). Deliberately does NOT repeat the title/subtitle tokens
`stash / overspending / spend / spending` — duplicating them wastes keyword
space.)*

---

### Age Rating
```
4+ (no objectionable content)
```

### Category
```
Primary:   Finance
Secondary: Productivity
```

### Privacy Policy URL
```
https://diamond-canid-0ba.notion.site/Stash-AI-Privacy-Policy-31ede97f6717809591a6c8130deef04a
```

### Support URL
```
https://diamond-canid-0ba.notion.site/Terms-of-Service-33dde97f67178083bb28cef2b2ae5446
```
*(Apple requires a support URL distinct from the privacy policy — point it to a
dedicated Notion/contact page if the Terms doc doesn't double as a support route.)*

### Marketing URL (optional)
```
https://stash.astraai.co.uk
```
*(NOTE: the marketing site still sells the old "AI money coach" framing with
dead nav links — per the PMF report it needs the same anti-impulse reposition
before paid spend. Flag, don't block this listing on it.)*

---

## 📸 SCREENSHOT CAPTIONS & SOURCE SCREENS
*(On-screen text for the AppMockUp / Figma frames. 6–8 screenshots is the App
Store sweet spot; **the first 3 carry the most ASO weight** so they lead with
the affordability aha + the Solon call. Export at **6.9" / 1320×2868** (iPhone
17 Pro Max) and **6.5" / 1242×2688** (iPhone 11 Pro Max / XS Max fallback).)*

| # | Caption (on-frame text) | Exact source screen |
|---|---|---|
| **1** | **"Before you buy, ask: can I afford this?"** | Atlas chat showing an `AffordabilityCard` — **GREEN** verdict ("Yes, you'll still have enough per day until payday"). `components/AffordabilityCard.tsx` green state in the assistant thread (`app/assistant/[id].tsx`). |
| **2** | **"Red means wait. Here's the plan."** | Atlas chat `AffordabilityCard` — **RED** verdict ("Not right now…") with the *wait-until-payday* line + the *"Save £X/week — ready in N weeks"* row and the **Start a Save Plan** button visible. |
| **3** | **"Call Solon before you splurge."** | Solon voice-call screen — the live particle orb mid-call (the Solon call UI). Frame the "talk it through out loud" moment. |
| **4** | **"Amber? See the cost before you decide."** | `AffordabilityCard` — **AMBER** verdict ("Doable, but it tightens things") showing the daily safe-to-spend drop + the **Go ahead / Maybe later** buttons. |
| **5** | **"Budgets built around YOUR payday."** | Dashboard hero with the live daily safe-to-spend across the pay cycle. |
| **6** | **"Ask Atlas anything, in plain English."** | Atlas chat with a "where did my money go this week?" exchange. |
| **7** | **"Every subscription, every renewal date."** | Subscription tracker list (billing date + annual cost per row). |
| **8** | **"Save together — goals, pots, shared."** | Shared goal detail with sub-goals / milestones + in-thread chat preview. |

> Frames 1–4 are the wedge: two affordability verdicts (Green + Red) and the
> Solon call lead, exactly the "aha" the PMF report says is buried in-product.
> Captions avoid exclusivity language and mirror shipping verdict copy.

---

## 📝 WHAT'S NEW — Release Notes (anti-impulse reposition)
```
Stash now steps in before you spend, not after.

NEW
• The Affordability Check — ask "can I afford this?" and get a Green / Amber / Red verdict built around your payday, plus a wait-til-payday option and a save-per-week plan when the answer is no.
• Call Solon — talk a tempting purchase through out loud and get a calm, honest gut-check.
• Atlas chat now reads your real spending history for sharper answers.

IMPROVED
• Payday-based budgets with a live daily safe-to-spend.
• Subscriptions surfaced with their annual cost.

Thanks for being on the journey with us.
```
*(567 chars — App Store allows up to 4,000 in release notes; this stays tight
and leads with the new positioning.)*

---

## 🌍 LOCALIZATION-READINESS NOTE

The app ships **8 UI languages** — `en`, `ar` (RTL), `de`, `fr`, `es`, `it`,
`nl`, `tr` — but the **App Store listing is English-only**. That's a wasted ASO
surface: localized metadata both improves search ranking in each storefront and
lifts conversion for non-English users who already have a fully translated app.

**Recommended rollout (highest-value Western-European storefronts first):**
1. **de, fr, es, it, nl** — localize the App Name, Subtitle, Promotional Text,
   Description, **and the Keyword field** for each. Keyword fields must be
   localized **per-locale**, not machine-translated from English — search terms
   differ (e.g. DE users search *"Geld sparen"*, not *"savings"*; FR *"budget
   paie"* not *"payday"*). Localize keywords against native ASO terms.
2. **tr, ar** — second wave. For **ar**, confirm the RTL listing renders and
   that the affordability-verdict screenshots use the Arabic UI build.
3. Keep the wedge intact in every locale: lead with the anti-impulse promise +
   the affordability verdict; do not let translation drift back into a generic
   "finance tracker" framing.

> Apple allows a distinct keyword field per localization — use all of them; the
> per-locale keyword space is the single biggest free ASO lever here.

---

## 🤖 GOOGLE PLAY STORE
*(Repositioned to match the anti-impulse wedge. UK bank-linking demoted to a
supporting bullet.)*

### App Title (50 chars max)
```
Stash AI: Stop Overspending
```
*(27 chars)*

### Short Description (80 chars max)
```
Ask "can I afford this?" before you buy — get a clear yes, careful, or no.
```
*(73 chars)*

### Full Description (4000 chars max)
```
The money app that talks you out of it — before you buy.

Most finance apps show you what you already spent. Stash AI steps in at the moment that matters: right before you tap your card.

━━━━━━━━━━━━━━━━━━━━━━━━━
✅ THE AFFORDABILITY CHECK
━━━━━━━━━━━━━━━━━━━━━━━━━
Tell Stash what you're about to buy. It checks your wallet, your goals and the days left until payday, then gives one clear verdict:
• Green — you'll still have enough per day until payday. Go for it.
• Amber — doable, but it tightens things. See how much your daily safe-to-spend drops, and for how long, before you decide.
• Red — not right now. Get a wait-until-payday option and a save-this-much-a-week plan instead.

━━━━━━━━━━━━━━━━━━━━━━━━━
📞 CALL SOLON BEFORE YOU SPLURGE
━━━━━━━━━━━━━━━━━━━━━━━━━
Talk a tempting purchase through out loud — "should I book this?" — and Solon walks you back through your wallet, payday and goals, calmly, and tells you straight.

━━━━━━━━━━━━━━━━━━━━━━━━━
💬 ATLAS — YOUR MONEY CHAT
━━━━━━━━━━━━━━━━━━━━━━━━━
Ask anything in plain English — "where did my money go this week?" — and get an answer in seconds, with the real context of your spending.

━━━━━━━━━━━━━━━━━━━━━━━━━
🗓️ BUDGETS BUILT AROUND PAYDAY
━━━━━━━━━━━━━━━━━━━━━━━━━
Your budget spreads across YOUR pay cycle, not the calendar month. A live daily safe-to-spend keeps the affordability check honest.

━━━━━━━━━━━━━━━━━━━━━━━━━
🎯 GOALS, POTS & SAVING TOGETHER
━━━━━━━━━━━━━━━━━━━━━━━━━
Set goals, split them into milestones, save with a partner or housemates in a shared goal with in-thread chat, and round up spare change into pots.

━━━━━━━━━━━━━━━━━━━━━━━━━
🔄 SUBSCRIPTIONS, SURFACED
━━━━━━━━━━━━━━━━━━━━━━━━━
Every recurring charge, its billing date and yearly cost — so forgotten trials and creeping renewals stop draining you.

━━━━━━━━━━━━━━━━━━━━━━━━━
🔒 PRIVATE & HONEST BY DESIGN
━━━━━━━━━━━━━━━━━━━━━━━━━
Stash makes money when you subscribe, never by pushing you to spend more. No selling your data. No upsell mid-conversation. Cancel Stash Pro in a tap.

Download Stash AI free. Stash Pro unlocks unlimited Atlas chat, Solon voice calls, weekly recaps, monthly audits, AI-built category budgets and simulations.
```

---

## ✅ PRE-SUBMISSION CHECKLIST

- [ ] **App Name**: `printf '%s' "Stash AI: Stop Overspending" | wc -c` ≤ 30 (27 ✓)
- [ ] **Subtitle**: `printf '%s' "Talks you out of it. Calmly." | wc -c` ≤ 30 (28 ✓)
- [ ] **Keywords**: `printf '%s' "<line>" | wc -c` ≤ 100 (97 ✓) — confirm NO spaces after commas
- [ ] **Description**: `python3 -c "print(len(open('d.txt',encoding='utf-8').read()))"` ≤ 4000 (3,474 ✓) — do NOT trust `wc -c` (byte count over-reports to ~4,022)
- [ ] **Promo text**: ≤ 170 (167 ✓)
- [ ] **Grep description for exclusivity words** — `grep -niwE 'only|first|no other|nobody|unlike any'` returns nothing (✓ clean)
- [ ] Verify Terms of Use + Privacy Policy URLs resolve 200 OK and reflect every processor in `LEGAL_SUBPROCESSORS.md`
- [ ] Screenshots exported at **6.9" / 1320×2868** AND **6.5" / 1242×2688**, frames 1–4 = affordability verdicts (Green + Red + Amber) and a Solon call
- [ ] App Privacy questionnaire: Contact Info (email), Financial Info (transactions), Identifiers (user ID), Usage Data (PostHog), Diagnostics (Sentry)
- [ ] App Review notes: provide a demo Pro account so reviewers can hit the affordability check, a Solon call, and gated Pro features
- [ ] If "Atlas" / "Solon" appear in screenshots: confirm no trademark conflict
- [ ] **Brand caveat:** resolve the "Stash" trademark risk (`TRADEMARK_REPORT.md`) before funding paid acquisition behind the name — metadata is reversible, ad spend behind a name you may have to change is not
```
