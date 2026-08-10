# Claude Design prompts — STASH AI redesign batch (2026-08-10)

Each prompt below is self-contained — paste one at a time into Claude Design. They all carry the same STASH design-system block so every mockup comes out in the app's actual theme.

---

## Shared design system block (already embedded in every prompt below)

> **STASH AI design system (dark-only fintech app, iOS):** Screen background `#111827`, cards `#1F2937`, deep cards `#0F1116`, inset/input fills `#111827` or `#000`. Accent emerald `#10B981` (light `#34D399`, washes at 8–15% opacity); **black text on emerald buttons**. Danger red `#EF4444`, amber `#F59E0B`/`#FBBF24`. Text: white/`#F9FAFB` primary, `#9CA3AF` secondary, `#666` muted. Hairline borders `#1F2937`/`#374151`. Typography: Inter (600/700/800) for UI, **JetBrains Mono Bold for all money amounts**. Uppercase 11px letter-spaced (0.8) eyebrow labels. Radii: 12 buttons/inputs, 16 cards, 20–24 sheets, 999 pills. Depth comes from soft emerald glows (`shadowColor #10B981`), not drop shadows. Gradients only for hero/emotional moments. Big confident numerals (28–56px). Overall feel: flat, dark, calm, Monzo/Revolut-grade polish.

---

## 1 — Pots section (make it feel premium, not boring)

```
Design a mobile "Pots" screen for STASH AI, a dark-mode iOS fintech app.

DESIGN SYSTEM: Screen background #111827, cards #1F2937, deep cards #0F1116. Accent emerald #10B981 (washes at 8–15% opacity for tints); black text on emerald buttons. Text: white primary, #9CA3AF secondary, #666 muted. Inter font for UI (600/700/800), JetBrains Mono Bold for every money amount. Uppercase 11px letter-spaced eyebrow labels. Radii: 16 for cards, 12 for buttons, 999 for pills. Depth = soft emerald glow, never harsh drop shadows. Flat, calm, Monzo/Revolut-grade polish.

CONTEXT: Pots are locked-away savings ("£240 locked away"). The current design is a boring flat list: grey #1F2937 card, pot name, a 32px amount, and two rectangular Deposit/Withdraw buttons. It reads like a settings page, not like money you're proud of.

DESIGN THIS:
- A hero summary at top: eyebrow "LOCKED AWAY", one big JetBrains Mono total, and a subtle emerald wash or thin progress accent that makes the total feel protected/valuable (think a vault, not a spreadsheet). A small lock glyph is fine; no cheesy safe illustrations.
- Pot cards below: each pot gets a card with its name, amount in JetBrains Mono, and a slim progress indicator if the pot has a target. Consider a soft emerald left-edge accent or a faint radial emerald glow behind the amount to give life without clutter.
- Actions: replace the two chunky buttons with a tighter pattern — e.g. a primary emerald "Add" pill (black label) and a quiet ghost "Withdraw" text button, or a single overflow row. Deposit should feel encouraged, withdraw de-emphasized.
- One "runway" row per pot area: "Covers 12 days of spending" with a small timer icon in emerald, on an #111827 inset with a 1px rgba(16,185,129,0.22) border.
- Empty state: make it aspirational — muted lock icon, one line of copy, and an emerald "Create your first pot" pill.
- Keep it flat and calm. The upgrade should come from hierarchy, spacing, the mono numerals, and one or two restrained emerald glow accents — not from gradients everywhere.

Deliver: full screen (header "Pots" 32px bold + emerald subtitle, 2–3 pot cards, one with a target progress, plus the runway row).
```

---

## 2 — Edit monthly budget

```
Design a mobile "Edit monthly budget" sheet for STASH AI, a dark-mode iOS fintech app.

DESIGN SYSTEM: Sheet background #1F2937 on a #111827 app, iOS pageSheet style with rounded 20–24 top corners. Accent emerald #10B981 (tint washes at 8–15%); black text on emerald buttons. Inputs are near-black #000/#111827 insets, radius 12, 1px #222 border, emerald focus border. Inter for UI, JetBrains Mono Bold for amounts. Uppercase 11px eyebrow labels. Text: white / #9CA3AF / #666. Flat and calm; emerald glow only as a subtle focus cue.

CONTEXT: The current sheet is a plain list: a header row, a "Build from spending" suggestion button, then one grey row per category (emoji + name + black amount pill), and a sticky footer with the total and a Save button. It works but feels utilitarian and cramped.

DESIGN THIS:
- Header: title "Monthly budget", close X, and directly under it a compact summary strip — total budgeted (JetBrains Mono, emerald), vs. income, and what's left for savings ("£420 to savings" in soft mint #A7F3D0). This context should live at the top, not buried in the footer.
- "Build from spending" as a smart-suggestion card: emerald 8% wash fill, 1px emerald 35% border, radius 12, sparkle/wand icon, one-line explanation. It should read as an AI assist, not a grey button.
- Category rows: emoji in a small rounded tile, category name 15/600, weekly equivalent as muted sublabel ("≈ £35/wk"). The amount is an inline editable mono value, right-aligned; focused row gets an emerald border + slightly lifted fill. Add a thin per-category usage bar under each row (last month's spend vs. this budget) so editing is informed, not blind.
- Consider grouping: Essentials / Lifestyle sections with eyebrow labels, so 10+ categories don't read as one wall.
- Sticky footer: slim — remaining/savings line + full-width emerald "Save budget" button (black label, radius 12). If total exceeds income, the summary strip and footer flip to a calm amber warning, not aggressive red.

Deliver: the full sheet with 5–6 category rows across two groups, one row in focused/editing state, and the footer.
```

---

## 3 — Roast Me heat slider (gets hotter as it goes up)

```
Design a "Roast heat" slider modal for STASH AI, a dark-mode iOS fintech app. The app has an AI that roasts your spending; this slider picks how brutal it gets. The design must visually escalate — the whole component literally heats up as the level rises.

DESIGN SYSTEM: Modal card on near-black #0a0a0a, radius 20, over a rgba(0,0,0,0.7) backdrop. App accent is emerald #10B981 but THIS surface uses the fire ramp: yellow #FCD34D → amber #F59E0B → orange #F97316 → red #EF4444 → deep red #B91C1C. Inter font; 20px bold title; muted greys #6B7280/#9CA3AF. Radius 12–14 buttons. Depth = colored glows, not drop shadows.

DESIGN THIS:
- Header: small flame badge in a soft orange 14% wash circle, title "How hot should the roast be?", on a subtle diagonal ember gradient (#3b1206 → #0a0a0a).
- The slider: a 4-stop track (Mild / Medium / Savage / No Mercy) whose fill is a continuous heat gradient (yellow → amber → orange → deep red). The thumb is a gradient coal/ember circle with a flame glyph punched out in dark #0B1220, surrounded by a halo glow that grows and intensifies with the level (faint amber at Mild → pulsing red-orange at No Mercy).
- Escalating scene above the slider: a cluster of flames that multiplies and grows with the level — 1 small calm flame at Mild, up to 5 tall flickering flames at No Mercy. Show flicker/rise motion intent (this will be animated with Reanimated).
- Escalating chrome: at higher levels the card's border warms (rgba(249,115,22,0.28) → hotter), a faint ember-red glow bleeds from the header, and at max level a thin #F97316 ring traces the card edge. At Mild everything is cool and calm — the contrast IS the design.
- Level readout: 22px bold level name + one witty tagline per level (e.g. Mild: "A gentle nudge." / No Mercy: "Hope you weren't emotionally attached to that takeaway habit.")
- CTA: full-width gradient button that inherits the current heat (amber-orange at low, orange-red at max), dark #0B1220 label, radius 14. Quiet "Not today" text button below in #6B7280.

Deliver: two states side by side — Mild (calm, cool, single flame) and No Mercy (max glow, flame cluster, ember ring) — so the escalation arc is obvious.
```

---

## 4 — Hide amount (privacy redaction)

```
Design the "hidden balance" privacy state for STASH AI, a dark-mode iOS fintech app.

DESIGN SYSTEM: Background #111827, cards #1F2937. Accent emerald #10B981; JetBrains Mono Bold for money. Text white / #9CA3AF / #666. Muted slate #374151 for de-emphasized elements. Radii 12–16. Flat and calm; no glow on non-interactive elements.

CONTEXT: A small eye toggle next to "Daily Safe to Spend" hides all amounts on screen. Current hidden state = a grey currency symbol + a plain grey pill bar where the number was. Functional but lifeless — it looks broken rather than deliberately private.

DESIGN THIS:
- The hero hidden state: the 56px money numeral is replaced by something that clearly says "hidden on purpose, tap the eye to reveal". Explore: a blurred/frosted version of mono digits (unreadable but clearly money), or a row of mono-spaced dot glyphs (••••) set in JetBrains Mono at the same size/weight as the real number so layout never shifts, sitting on a very subtle #1F2937 rounded field. Keep the currency symbol visible in muted #374151 so context remains.
- A tiny reassurance cue: optional 10px "Hidden" micro-label or a small eye-off glyph beside it, in #666 — discoverable, not shouty.
- The toggle itself: refine the 28px eye button — give it a quiet resting state (#666 icon) and a gently emerald-tinted active state when amounts are hidden (eye-off icon, faint #10B981 12% wash circle) so users can see privacy mode is ON at a glance.
- Inline variant: for small amounts in lists (14px), a matching miniature treatment — mono dots or a 54×8 rounded bar — consistent with the hero.
- Hard rules: no layout shift between shown/hidden, no glow or gradient (this element must not look tappable), reveal must feel instant.

Deliver: the balance header in both states (shown: emerald mono £ amount / hidden: new redaction) plus the inline list variant, side by side.
```

---

## 5 — Debt section card

```
Design a "Debts" summary card for the dashboard of STASH AI, a dark-mode iOS fintech app.

DESIGN SYSTEM: Card on #0F1116 with 1px #1F2937 border, radius 16, padding 16, sitting on a #111827 screen. Accent emerald #10B981; danger red #EF4444 (used sparingly — this card has the app's only red hero number). Inter for UI, JetBrains Mono Bold for amounts. Uppercase 11px letter-spaced eyebrow labels in #666. Text white / #9CA3AF / #888. Flat; depth from hierarchy, not shadows.

CONTEXT: Current card is two text columns: "TOTAL OWED" with a 28px red amount, "MONTHLY MINIMUMS" with a white value + avg APR, and a footer row ("3 debts tracked" / "View all"). It's informative but static — it shows the hole, not the way out.

DESIGN THIS:
- Keep the red total owed as the anchor (28px JetBrains Mono, #EF4444) with its eyebrow — but pair it with progress: a slim payoff progress bar (paid-off portion in emerald, remaining in #374151) and a line like "£1,240 paid off · debt-free by Mar 2027". The story becomes "shrinking", not just "owed".
- Secondary stats: monthly minimums + avg APR, right-aligned or as a compact second row — mono values, muted labels.
- Optional per-debt hint: 2–3 tiny stacked chips or dots for the individual debts (e.g. "Credit card", "Car loan") with the next-payment-due one subtly highlighted in amber #F59E0B.
- Footer: "3 debts tracked" muted left, "View plan" in emerald 12/700 with chevron right, separated by a hairline #1F2937.
- Emotional calibration: red for the total only. Everything hopeful (progress, payoff date, CTA) is emerald. The card should make someone want to open their payoff plan, not avoid it.

Deliver: the card in two states — mid-payoff (progress visible) and a near-debt-free variant where emerald dominates.
```

---

## 6 — Join goal section

```
Design a "Join a shared goal" bottom sheet for STASH AI, a dark-mode iOS fintech app. Friends share a 6-character code to join a group savings goal.

DESIGN SYSTEM: Bottom sheet #1F2937 with rounded 20–24 top corners and a #666 grab handle, over a #111827 app. Accent emerald #10B981 (washes at 8–15%; black text on emerald buttons). Inputs on #111827 insets, radius 12, 1.5px #374151 borders; emerald border + emerald 8% fill when active; red #EF4444 on error. Inter for UI, 24/700 for code characters. Text white / #9CA3AF / #666. Flat and calm.

CONTEXT: Current sheet = title, a 6-box OTP-style code input, and a list of pending friend invites with accept/decline buttons. Functional, but it feels like a 2FA screen — zero warmth for what is actually "your friends invited you to save together".

DESIGN THIS:
- Lead with the invites (when any exist): "Waiting for you" section — each invite as a warm card: goal emoji in a rounded tile, goal name, who invited you ("Sara invited you") with a small avatar, target amount in mono, and a compact emerald accept pill (check, black icon) + quiet decline (#EF4444 X, no fill). Cards on #111827 with a soft emerald 25% border.
- Then the code path: eyebrow "HAVE A CODE?", the 6-box input refined — slightly larger boxes, filled boxes get emerald border + faint emerald wash, active box a 2px emerald caret, error state shakes to red. Under it, a muted helper line: "Ask your friend for their goal code".
- Success moment: design the filled/verified state — all 6 boxes emerald, a goal preview card slides in (emoji, name, members avatar stack, target) with a big emerald "Join goal" button. Joining should feel like arriving at a party, not passing a checkpoint.
- Header: "Join a shared goal" 20/700 with a #9CA3AF Cancel.

Deliver: the sheet in two states — (1) one pending invite + empty code input, (2) code complete with goal preview + Join button.
```

---

## 7 — "Your week in money" card

```
Design a "Your Week in Money" weekly recap sheet for STASH AI, a dark-mode iOS fintech app. It auto-appears Sunday/Monday summarizing the week.

DESIGN SYSTEM: Bottom sheet on near-black #0a0a0a, top radius 24, over rgba(0,0,0,0.7). Header may use the app's one sanctioned emotional gradient: deep green #0f3d2e fading to #0a0a0a. Accent emerald #10B981; income green, spend red #EF4444, net amber #FBBF24. Inner tiles #0f0f0f with 1px #1A1A1A borders, radius 12. Inter for UI, JetBrains Mono Bold for all amounts. Uppercase 11px eyebrow labels. Flat, calm, premium.

CONTEXT: Current design = gradient header with a calendar icon, three small stat boxes (Money In / Spent / Net), then several plain list sections (where money went, one-off income, goal contributions, pots) and a "Got it" button. It reads like a bank statement, but it's supposed to be the feel-good weekly ritual.

DESIGN THIS:
- A hero verdict at the top, before any numbers: one line that characterizes the week ("You kept £86 more than you spent" or "A spendy week — mostly eating out"), with the net amount as the single biggest numeral on screen (mono, green if positive / soft red if negative). The three-up In/Spent/Net tiles become secondary support under it.
- "Where it went": top 3 categories only, each with emoji, name, mono amount, and a slim horizontal bar sized relative to the biggest — a glanceable mini-chart instead of a long table. "+4 more" expands the rest.
- Wins row: small celebratory chips for positive behaviors — "£50 to Goa trip 🎯", "£25 locked in pots 🔒", "3-day no-spend streak" — emerald 10% wash pills. If the week was rough, show one gentle nudge chip in amber instead.
- Optional spark: a tiny 7-dot or mini-bar spend-by-day strip (Mon–Sun) so the shape of the week is visible.
- Footer: full-width emerald "Got it" (black label). Consider a subtle share affordance ("Share my week") as a quiet secondary — these cards are marketing gold.

Deliver: the full sheet for a positive week (green verdict, wins chips) and a thumbnail variant of the negative-week header so both tones are covered.
```

---

## 8 — Group chat interface (calm it down)

```
Redesign the shared-goal group chat for STASH AI, a dark-mode iOS fintech app. The current design is OVERDONE and the explicit brief is to strip it back — especially the AI messages.

DESIGN SYSTEM: Chat surfaces use a navy-dark ramp: screen #091421, composer bar #121C2A, elevated elements #16202E/#212B39, hairlines #1B2735. Text #D9E3F6 primary / #94A3B8 muted. Own bubbles emerald #10B981 with white text; others' bubbles #1F2937. Bubble radius 18 with a 5px tail corner. Mint #4EDEA3 for small accents. Inter font; JetBrains Mono for amounts. iOS, flat, calm.

WHAT'S WRONG TODAY (do not reproduce): AI messages are purple #1E1B3A bubbles with a bright #7C3AED border AND a purple glow shadow; other AI personas add amber and cyan glows; reply quotes have multi-color accent bars in five different hues; the composer has multiple tinted round buttons. Too many colors, too many glows — the money conversation drowns.

DESIGN THIS:
- Overall: at most THREE colors doing work on screen — emerald (you/actions), neutral navy (everyone else), and ONE muted accent for AI. Everything else greyscale.
- AI messages: kill the glow and the purple box. Make the AI a calm participant: a normal neutral bubble (#16202E) with a small identity cue only — a 20px AI avatar glyph and its name in a single muted accent color (e.g. desaturated violet #A5B4FC or the app mint), maybe a 2px left accent inside the bubble. No border glow, no shadow. Different AI personas differ by avatar/name only, not by bubble chrome.
- Human bubbles: keep own = emerald / others = #1F2937, sender name in 12px muted above first bubble of a run, grouped consecutive messages with tightened spacing and one avatar per run.
- Money moments deserve the emphasis the glows used to steal: contribution events ("Sara added £20") as slim centered system rows or a compact inline card with the amount in mono emerald — these should be the most eye-catching non-message element.
- Reply quotes: one consistent treatment — inset #0F1825 rounded block with a single mint accent bar, regardless of who's quoted.
- Header: back chevron, goal emoji avatar, goal name + a thin savings progress bar as the subtitle (progress IS the room's purpose), overlapping member avatars with +N. No extra icon clutter.
- Composer: one neutral attach button, pill input on #212B39, emerald round send when active. Remove decorative tints on idle controls.

Deliver: a full chat screen showing — a run of human messages, one AI message in the new calm treatment, a contribution system row, a reply quote, and the composer. The screen should feel like a calm group chat about money, not a synthwave dashboard.
```

---

### Notes for feeding these in

- Paste one prompt per Claude Design session — each block between the triple-backticks is the full prompt.
- If the output drifts light-mode or shadowy, reply "dark mode only, #111827 background, no drop shadows — use the palette in the prompt."
- Item 3 (roast slider) and 8 (group chat) are the two where motion matters; ask Claude Design for "both states side by side" if it only renders one.
