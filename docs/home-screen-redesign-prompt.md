# Stash AI — Home Screen Redesign Prompt (Claude Design / Google Stitch)

How to use:

1. Paste the whole prompt below into a new Claude Design session or Google Stitch project.
2. It asks for THREE distinct concepts of the same screen — iterate on each until it feels right, then compare and pick.
3. Bring the winning artboard back to Claude Code and say "implement Concept X on the dashboard" — every content item in the prompt maps 1:1 to a component that already exists in `app/(tabs)/index.tsx`, so the port is a re-layout, not a rebuild.

---

```
You are redesigning the HOME / DASHBOARD screen of Stash AI, a premium dark-mode
personal-finance app live on the iOS App Store. Design on a 390×844 phone artboard.
Produce THREE clearly different layout concepts of the same screen — label them
Concept A / B / C with a one-line rationale each — so we can compare and pick one.
Static high-fidelity mockups with realistic data. No lorem ipsum, no placeholder
gray boxes.

BRAND SYSTEM (exact values, do not improvise):
- Background navy #111827 · card surface #1F2937 · raised surface #16202E
- Hairline borders #374151 — the ONLY border color (never #222222 or #2A2A2A)
- Emerald = hero/positive: #10B981 (light #34D8A4, deep #0B8C63)
- Amber = warnings/windfall: #F59E0B / #FBBF24 · Red = debt/danger: #EF4444
- Cream = "cash/paper" accent, used sparingly: #F5F0E6
- Text: #FFFFFF headings · #9CA3AF muted · #6B7280 faint
- Type: Inter — 700 for numbers and headings, 400/500 for support text. Currency £.
- Buttons: BLACK text on emerald fill. Radii: cards 16, buttons 12, pills 999.
- Icon chips: 18px icon in a tinted rounded square (#10B981 at ~8% opacity).

WHAT THE SCREEN MUST CONTAIN (priority order — this is real shipped content,
do not invent features, do not delete any):
1.  HERO — "Safe to Spend today": the single most important number (£24.50),
    with wallet balance £1,284.20 secondary, "£350 locked in Pots" tertiary,
    and "Daily budget £28/day" caption. Small reports icon top-right.
2.  AI WHISPER — a one-line AI insight strip ("You're £12 under budget this
    week — nice.") that taps through to a weekly recap.
3.  CARDS tile — credit utilisation: £1,920 used of £4,000, 48% segmented bar
    (emerald→amber→red by level), "Next payment £85 · in 6 days" pill. Has an
    overdue variant with a red banner.
4.  REVIEW QUEUE banner — "12 transactions to review" (only shows when > 0).
5.  TOP GOAL — emoji + name ("✈️ Japan trip") + progress bar + 64% + quick-add
    chips (+£10 / +£50).
6.  NET WORTH tile — £3,450 with "↑ £210 this month (6.5%)" and a
    cash − debt breakdown line.
7.  CASHFLOW tile — "£860 spent of £2,400 income" progress bar,
    "£1,540 saved this cycle ↑ 12%".
8.  TAX card — estimated monthly take-home from gross income (UK).
9.  DEBT summary — tracked debts with a payoff-plan hint.
10. UPCOMING BILLS — next obligations with due dates.
11. METRIC GRID (currently six half-width cards): Monthly budget £1,200 ·
    Total balance · In Pots £350 · Goals · Recent activity (3 transaction
    rows) · Subscriptions carousel · Split bills.
12. FLOATING ACTIONS — primary emerald round + FAB (log expense) with a
    smaller "+ Debt" pill stacked above it.
13. Utility actions — "Scan" (screenshot scanner) and "Import History" pills.

KNOWN PROBLEMS TO SOLVE (from a UX audit — every concept must fix these):
- The screen is one long undifferentiated scroll: 10+ full-width cards with
  equal visual weight; nothing tells the eye what matters after the hero.
- A "Recent Activity" section header currently sits above content that is NOT
  recent activity (cashflow, debt, bills) while the actual transactions hide
  inside a tiny half-width grid card. Headers must be honest.
- A "Show more details" toggle collapses three secondary sections, but they
  reappear in two disconnected places. If you use progressive disclosure,
  collapsed content must live in ONE place.
- Two different cards both effectively claim "net worth". Disambiguate
  (e.g. "Total balance" vs "Net worth").
- "Tap to edit" microcopy was unreadably low-contrast; signal tappability with
  chevrons/pencil icons instead of faint text.
- Four different muted grays were in use; use only #9CA3AF and #6B7280.

DIRECTION HINTS for the three concepts (improve on these, but keep them
genuinely different from each other):
- Concept A "Calm feed" — big hero, then strict vertical sections under
  uppercase mini-labels (TODAY · OWED & DUE · GROWING · TOOLS), one consistent
  card style, generous spacing, all secondary detail behind a single collapsed
  group at the bottom.
- Concept B "Glanceable bento" — compact hero, then a dense 2-column bento
  grid of mixed-size tiles; almost everything visible within two screen
  heights; each tile deep-links to its hub screen.
- Concept C "Hero + shelves" — cinematic hero where Safe-to-Spend renders as
  an emerald ring/dial, then horizontal swipeable shelves grouped by job
  (Money in & out · Borrowing · Plans & goals), minimal vertical scroll.

HARD CONSTRAINTS (so we can actually build the winner):
- React Native: no real blur stacks, no exotic masking or canvas effects;
  everything must be expressible as views, borders, gradients, and text.
- Dark mode only. 390×844. Leave room for a bottom tab bar (~84px) and keep
  the FAB visible above it.
- You may regroup, resize, merge, collapse, or relabel any content item —
  but never remove one.
- Money is always Inter 700 with the currency symbol; negative/danger values
  in #EF4444, positive deltas in #10B981 with ↑/↓ arrows.

Start with Concept A. After each concept, wait — I'll give feedback before
you move to the next.
```
