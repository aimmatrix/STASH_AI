# Stash AI — Profile Screen Redesign Prompt (Claude Design / Google Stitch)

How to use:

1. Paste the whole prompt below into a new Claude Design session or Google Stitch project.
2. It asks for THREE distinct concepts — this screen's problem is information architecture (one endless scroll), so the concepts differ in *structure*, not styling.
3. Bring the winning artboard back to Claude Code and say "implement Concept X on the profile tab" — every content item maps to something that already exists in `app/(tabs)/profile.tsx` (sections, sheets, and modals), so the port is a re-layout, not a rebuild.

---

```
You are redesigning the PROFILE / SETTINGS screen of Stash AI, a premium
dark-mode personal-finance app live on the iOS App Store. Design on a 390×844
phone artboard. Produce THREE clearly different concepts — label them
Concept A / B / C with a one-line rationale each — so we can compare and pick.
Static high-fidelity mockups with realistic data. No lorem ipsum.

THE CORE PROBLEM: today this screen is ONE scroll about six screen-heights
long. Every section renders at full weight — a complete income-setup form,
a dense notifications panel, and a Pro upsell all sit inline between the
avatar and the sign-out button. Your job is the information architecture:
decide what earns space on the first screen and how the rest is reached.
If a concept uses sub-screens or sheets, show the key ones as additional
artboards (at minimum: the income setup and the notifications config).

BRAND SYSTEM (exact values, do not improvise):
- Background navy #111827 · card surface #1F2937 · raised surface #16202E
- Hairline borders #374151 — the ONLY border color
- Emerald = primary/positive: #10B981 · Amber = money-in accents: #FBBF24
- Red = destructive only: #EF4444 · Gold = achievements: #FFD700
- Text: #FFFFFF headings · #9CA3AF muted · #6B7280 faint
- Type: Inter — 700 numbers/headings, 400/500 support. Currency £.
- Buttons: BLACK text on emerald fill. Radii: cards 16, buttons 12, pills 999.
- Section headers: 18px icon in a tinted rounded chip + 20px bold title.

WHAT THE SCREEN MUST CONTAIN (real shipped content — regroup, collapse, or
move to sub-screens freely, but never delete):
1.  IDENTITY — 96px avatar (tappable to change), display name with verified
    + PRO badges, @username and nickname rows (each opens an edit sheet),
    share-my-profile action.
2.  ACHIEVEMENTS — badge grid (gold crown header), ~12 badges, mix of
    unlocked and locked.
3.  INCOME SETUP — pay frequency (Weekly / Bi-weekly / Monthly / Irregular),
    amount, pay day, "only on working days" toggle, computed "Next payday:
    Friday 26 June" readout, monthly-equivalent preview, save button.
    Irregular mode swaps in: "I just got paid" quick-log + stretch-horizon
    days. This is the heaviest block — placement is your biggest decision.
4.  COUNTRY & CURRENCY — country picker + currency picker + save.
5.  LANGUAGE — single picker, 8 languages.
6.  FOUND MONEY & GIFTS — amber-accented "Add Cash" action for windfalls.
7.  STASH PRO — for free users: upsell card (5 feature bullets + subscribe
    CTA). For Pro users: manage-subscription row + quiet cancel link.
    Design the free-user state.
8.  PREFERENCES (app settings) — shake-to-log toggle, Face ID lock toggle,
    Siri shortcuts setup, reset feature tips.
9.  FEATURE SHORTCUTS (currently mixed into Preferences — fixing that is
    part of the brief) — Connected bank accounts, Split bills,
    Categorisation rules, Bills & obligations, UK tax calculator.
10. NOTIFICATIONS — card-payment reminders with lead-day chips
    (14/7/3/1/day-of), utilization-threshold chips (50–100%), subscription
    price-increase chips (+5…+25%), overdue-payment toggle.
11. EXPORT DATA — PDF transaction export (Pro-gated).
12. FEEDBACK + LEGAL — "Got feedback?" email card, privacy policy, terms.
13. ACCOUNT ACTIONS — sign out (neutral), delete account (red outline,
    visually quarantined at the very bottom).

KNOWN PROBLEMS TO SOLVE (every concept must fix these):
- Six screen-heights of equal-weight cards; no hierarchy of frequency —
  things you touch once (language, country) weigh the same as things you
  touch monthly (income) and things you never touch (legal).
- "Preferences" is a grab-bag mixing device settings with feature shortcuts
  that belong to money management, not to the profile.
- The income form lives inline mid-scroll; half-finished edits scroll away.
- The Pro upsell interrupts the settings flow at a random point.
- Destructive actions are correctly last — keep that.

DIRECTION HINTS for the three concepts (improve on these, but make them
genuinely structurally different):
- Concept A "Settings index" — identity header + achievements strip, then
  iOS-Settings-style compact grouped rows (icon · label · current value ·
  chevron) that open sub-screens for Income, Money & region, Notifications,
  App settings. First screen fits in ~1.5 heights.
- Concept B "Segmented hub" — identity hero stays fixed; a segmented control
  or pill tabs (Account · Money · Alerts · App) swaps the content below;
  no scroll longer than ~2 heights per segment.
- Concept C "Summary cards" — keep the card-section feel, but every section
  collapses to a one-line summary of its current state ("Income · £2,400/mo,
  paid 25th ›") that expands in place or deep-links; only Identity and Pro
  render expanded by default.

HARD CONSTRAINTS (so we can actually build the winner):
- React Native: views, borders, gradients, text only — no blur stacks.
- Dark mode only. 390×844. Respect a bottom tab bar (~84px).
- Username/nickname edits, avatar picker, language/country/currency pickers,
  and Siri setup already exist as bottom sheets and modals — concepts may
  reuse them as-is.
- Money is always Inter 700 with the currency symbol.

Start with Concept A. After each concept, wait — I'll give feedback before
you move to the next.
```
