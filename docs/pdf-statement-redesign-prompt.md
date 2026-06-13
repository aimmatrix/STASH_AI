# Stash AI — Premium PDF Statement · Google Stitch Prompt Pack

How to use: paste **Section A** into Stitch first as the design-system context, then paste **one variant prompt from Section B** to generate a design. Generate all three variants, compare, pick the winner, and bring it back here — I'll rebuild `buildPdfHtml` in `components/ExportModal.tsx` to match it pixel-for-pixel.

> Stitch designs screens, not documents — so every prompt frames the PDF as a **portrait A4 document page (840px wide web page, print-ready)**. That maps 1:1 onto the HTML we feed `expo-print`.

---

## Section A — Design System (paste as Stitch context)

```
# Design System: Stash AI Financial Statement

## 1. Visual Theme & Atmosphere
A private-bank-grade financial statement: restrained, gallery-airy, and quietly
confident. Think the annual statement a premium wealth manager mails to clients —
not a fintech dashboard screenshot. Density is low-to-balanced (4/10), layout
variance is offset-asymmetric (7/10), and since this is a printed document, motion
is zero — all the craft goes into typographic hierarchy, rule lines, and whitespace.
Generous margins. Numbers are the heroes; everything else recedes.

## 2. Color Palette & Roles
- **Statement Ivory** (#FAFAF8) — page background, slightly warm paper white
- **Pure Surface** (#FFFFFF) — content panels where elevation helps
- **Charcoal Ink** (#16181D) — primary text and display numerals (never #000000)
- **Muted Steel** (#6B7280) — secondary text, labels, metadata
- **Whisper Rule** (#E7E5E0) — 1px hairline dividers and table rules
- **Midnight Panel** (#0E1116) — dark cover/header band and footer band only
- **Stash Emerald** (#10B981) — THE single accent: income amounts, the safe-to-spend
  figure, brand mark, section index numerals, progress fills
- **Signal Red** (#DC4A4A) — outflow amounts only, used sparingly at small sizes
(One accent only. No purple, no blue chips, no neon, no gradients on text.)

## 3. Typography Rules
- **Display:** Satoshi (fallback: Geist) — tight tracking (-0.02em), hierarchy via
  weight (500/700/900) and color, never via screaming size
- **Body:** Satoshi — relaxed leading (1.55), 65ch max
- **Numerals:** JetBrains Mono (fallback: Geist Mono) — ALL monetary amounts,
  account numbers, dates, and table figures use monospace with tabular alignment;
  currency symbol slightly lighter weight than the digits
- **Micro-labels:** 9–10px uppercase, letter-spacing 0.12em, Muted Steel
- **Banned:** Inter, Times New Roman, Georgia, any generic serif. This is a
  financial document — sans + mono only.

## 4. Component Stylings
* **Stat blocks:** No card boxes for headline figures — large mono numeral over a
  micro-label, separated by hairline rules. Boxes only where grouping is essential.
* **Account rows:** Ledger-style rows divided by Whisper Rules, NOT a grid of equal
  cards. Each row: a 3px vertical accent tick in the account's colour, institution
  + account label, masked number (•••• 4821), account type tag, then balance and
  daily safe-to-spend right-aligned in mono.
* **Tags/chips:** Rectangular, 2px radius, hairline border, uppercase micro-text —
  no pill shapes, no tinted pastel backgrounds.
* **Progress (savings rate, budget pace, goal progress):** Thin 3px horizontal bars
  with emerald fill on Whisper Rule track. No rings, no donuts, no gauges.
* **Tables:** No zebra striping. Hairline row rules only. Column headers as
  micro-labels with a 2px emerald rule under the header row. Amounts right-aligned
  mono; outflows in Signal Red WITHOUT a minus-sign colour clash (use −£12.40).
* **Page furniture:** Every page carries a running header (tiny brand mark + report
  title) and a footer line: page number, "Confidential — prepared for [name]",
  generation date.

## 5. Layout Principles
- Portrait A4 proportions: 840px-wide page, 64px side margins, clear vertical rhythm
- Asymmetric two-column tension: a narrow left index/label column (~200px) against
  a wide right content column — like an annual report, not a centered flyer
- Numbered sections (01 Accounts, 02 Safe to Spend, 03 Cash Flow…) with the index
  numeral in small emerald mono
- The dark Midnight Panel appears ONLY as the cover band and the closing footer —
  the body of the statement is light, ink-on-ivory
- Nothing overlaps. No 3-equal-card rows anywhere.

## 6. Anti-Patterns (Banned)
- No emojis, no icons doing decoration work (icons only as 12px functional glyphs)
- No Inter, no pure black, no neon/outer glows, no gradient headline text
- No donut charts, no speedometer gauges, no rounded-pill stat cards
- No "John Doe" / "Acme" — use the sample data provided in the prompt
- No round fake numbers (no £1,000.00, no 50%) — use the provided realistic figures
- No AI clichés ("Elevate", "Seamless", "Unleash") in any copy
- No screenshots-of-app-UI feel: this must read as a DOCUMENT, not a dashboard
```

---

## Sample data (already woven into the variant prompts)

Use these exact figures so every variant is comparable. They mirror the app's real data shape (`useDashboardData`, `bank_accounts`, pay-cycle):

- **Client:** Amelia Okafor · Statement period 1–30 June 2026 · Generated 12 June 2026 · Base currency GBP
- **Accounts (5):** Halifax Current •••• 4821 £1,284.55 (STS £14.20/day) · Monzo Joint •••• 0095 £642.18 (STS £8.95/day) · Barclays Savings •••• 7733 £5,930.42 · Stash Wallet £210.66 (STS £6.05/day) · Amex Gold •••• 1002 −£428.31 owed, £4,571.69 available credit
- **Daily Safe to Spend:** £29.20 total/day · 16 days until payday (28 June)
- **Cash flow:** Money in £3,214.80 · Money out £2,406.35 · Net +£808.45 · Savings rate 25.1%
- **Top categories:** Groceries £412.60 (17.1%) · Rent £950.00 (39.5%) · Eating Out £286.42 (11.9%) · Transport £164.85 (6.9%) · Subscriptions £87.46 (3.6%)
- **Subscriptions (4):** Netflix £10.99 · Spotify £11.99 · iCloud+ £2.99 · PureGym £24.99 — £50.96/mo total
- **Goals:** "Lisbon trip" £680 of £1,200 (56.7%) · "Emergency fund" £2,150 of £5,000 (43%)
- **Transactions table (8 sample rows):** mix of Tesco −£23.47, Pret −£6.85, TfL −£8.10, Salary +£3,214.80, Netflix −£10.99, Zara −£64.99, Boots −£12.36, Transfer to Savings −£250.00 — each with date, merchant, account (•••• 4821 etc.), category tag, amount

---

## Section B — Three variant prompts (generate all, pick one)

### Variant 1 — "Private Ledger" (editorial annual-report)

```
Design a 3-page premium financial statement as portrait A4 document pages
(840px wide, print-ready, light ivory paper #FAFAF8). Follow the attached
design system strictly. This is the monthly statement of "Stash AI", a
personal-finance app — it must feel like a private bank's annual report,
not an app screenshot.

PAGE 1 — Cover + Position. A slim Midnight Panel (#0E1116) cover band across
the top third: small emerald square brand mark with "Stash AI", micro-label
"PERSONAL FINANCIAL STATEMENT", then in white Satoshi 900 "June 2026", and a
mono metadata line "Prepared for Amelia Okafor · 1–30 June 2026 · Generated
12 June 2026". Below the band, on ivory, section "01 — Net Position":
left index column holds the section numeral and label; right column shows
total balance £8,067.81 as a very large JetBrains Mono numeral in Charcoal
Ink, with hairline-separated sub-figures beneath: Money In £3,214.80
(emerald), Money Out £2,406.35, Net +£808.45, Savings rate 25.1% with a thin
3px emerald progress bar.

PAGE 2 — Accounts + Safe to Spend. Section "02 — Accounts" as a ledger list,
one hairline-ruled row per account with a 3px coloured tick, institution +
masked number, type tag (CURRENT / SAVINGS / CREDIT / WALLET), balance
right-aligned mono, and each spending account's daily safe-to-spend as a
small emerald mono figure under the balance. Use the five accounts from the
sample data including the Amex credit row showing amount owed and available
credit. Then section "03 — Daily Safe to Spend": an asymmetric block where
the left column explains "across 3 spending accounts · 16 days until payday
(28 June)" in body text, and the right column shows £29.20 / day huge in
emerald mono, with a per-account mini-ledger beneath (Halifax £14.20, Monzo
£8.95, Wallet £6.05).

PAGE 3 — Spending + Activity. Section "04 — Where it went": top-5 category
rows each with name, thin emerald bar scaled to share, amount and percent in
mono (use sample categories). Section "05 — Subscriptions": four hairline
rows totalling £50.96/mo. Section "06 — Goals": two rows with thin progress
bars (Lisbon trip 56.7%, Emergency fund 43%). Then "07 — Activity": the
8-row transaction table per the design system (date, merchant, account,
category tag, mono amount; outflows −£ in muted red, income in emerald).
Close with the Midnight footer band: "Exported by Stash AI · Confidential —
prepared for Amelia Okafor · Page 3 of 3".
```

### Variant 2 — "Midnight Brief" (dark cover, gallery-light interior, big-number led)

```
Design a 3-page premium financial statement as portrait A4 document pages
(840px wide, print-ready). Follow the attached design system strictly, with
one twist: PAGE 1 is a full-bleed Midnight Panel (#0E1116) cover — like the
opening slide of an investor brief. Centered-left (not centered): emerald
brand mark, "Stash AI — Monthly Statement", "June 2026" enormous in white
Satoshi 900 with tight tracking, and a vertical mono stack of four key
figures in white/emerald: Total balance £8,067.81 · Net +£808.45 · Safe to
spend £29.20/day · Savings rate 25.1%. A single 2px emerald rule runs the
page height at the left margin. Mono metadata at the bottom: "Prepared for
Amelia Okafor · 1–30 June 2026 · 5 accounts · Base currency GBP".

PAGES 2–3 are light ivory (#FAFAF8) and number-led: every section opens with
its headline figure FIRST (large mono numeral), explanation second. Page 2:
"Accounts" ledger (five sample accounts as hairline rows with coloured
ticks, masked numbers, type tags, balances, per-account daily safe-to-spend
in emerald), then "Daily Safe to Spend" with £29.20/day dominant and the
payday countdown "16 days until payday — 28 June" as a thin horizontal
timeline bar with a payday marker. Page 3: cash-flow trio (in/out/net) as a
single asymmetric band, top-5 category bars, subscriptions mini-ledger
(£50.96/mo), two goal progress rows, and the 8-row activity table. Midnight
footer band with confidentiality line and page numbers throughout.
```

### Variant 3 — "Swiss Grid" (single dense masterpage, engineered)

```
Design a 2-page premium financial statement as portrait A4 document pages
(840px wide, print-ready, ivory #FAFAF8) in strict Swiss/International style:
visible structural hairline grid, mono everywhere numbers appear, zero
decoration. Follow the attached design system. Density is higher (6/10) —
this variant fits the whole statement in two pages for the user who wants
one beautiful sheet.

PAGE 1: Top: a compact Midnight Panel header strip (not a third of the page —
just 96px tall) with brand mark, "STATEMENT — JUNE 2026" in mono caps, and
"Amelia Okafor · Generated 12 Jun 2026" right-aligned. Below, a 2-column
asymmetric grid (200px label rail + fluid content). Row A: Net Position —
£8,067.81 huge, with In/Out/Net/Savings-rate as a horizontal mono strip
separated by hairline verticals. Row B: Accounts — five ledger rows (sample
data: Halifax, Monzo, Barclays, Wallet, Amex credit) with coloured ticks,
masked numbers, type tags, balance + per-account daily safe-to-spend. Row C:
Daily Safe to Spend — £29.20/day in emerald with "16 days until payday ·
28 June" and the three per-account figures inline.

PAGE 2: Row D: Where it went — five category bars with mono amounts/percents.
Row E: Subscriptions — four rows, total £50.96/mo. Row F: Goals — two thin
progress bars. Row G: Activity — the 8-row transaction table (date, merchant,
account, category tag, amount; outflows muted red, income emerald). Footer
strip mirrors the header: "Exported by Stash AI · Confidential · Page 2/2".
Every row label sits in the left rail in uppercase micro-text with an
emerald index numeral (01–07).
```

---

## What the app will need once a design is picked (implementation notes)

The current export (`components/ExportModal.tsx`) only queries `transactions`. The redesigned PDF needs these additional fetches, all of which already exist in the app:

1. **Accounts** — `bank_accounts` (institution/connection name, `account_name`, `account_type`, `balance_minor`, `currency`, `account_number_last4`, `card_color`, credit fields for credit cards, `is_hidden` filter)
2. **Daily safe to spend** — reuse `calculateDailySafeToSpend` / the `SafeToSpendPagerPage` per-account breakdown + total from `hooks/useDashboardData.ts` logic, plus `daysUntilPayday` / next payday from `utils/payCycle.ts`
3. **Category breakdown** — aggregate the already-fetched transactions by `category`
4. **Subscriptions** — `subscriptions` table + `lib/subscriptionMath.ts` monthly total (respect storefront-currency rows)
5. **Goals** — `useGoals` data (name, saved, target)
6. **Multi-currency** — convert non-base balances via `lib/exchangeRates.ts`, show base-currency totals with a "converted" footnote
7. **Fonts** — `expo-print` HTML can embed Satoshi/JetBrains Mono via base64 `@font-face` (or fall back to system + `font-variant-numeric: tabular-nums`)
8. Keep: Pro gating, range selector, `Print.printToFileAsync` → `Sharing.shareAsync` flow
