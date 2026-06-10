# Stash AI — Claude Design Animation Prompt Pack

How to use:

1. Start a new Claude Design session.
2. Paste **PART A (the motion system)** first — it's the shared brand + motion language every animation must follow.
3. Then paste ONE moment prompt from **PART B** and iterate until the motion feels right.
4. Bring the final artifact back to Claude Code and say "port this to the splash-screen format" — every prompt locks the same port contract the `AnimatedSplashScreen` uses (Reanimated 4, transform/opacity only, 390×844 design space), so the port is mechanical.

Build order (highest impact first): **B1 onboarding budget → B2 scan in progress → B3 scan success → B6 goal reached → B4 monthly audit → B9 AI thinking**. The rest are polish passes.

---

## PART A — The Stash AI Motion System (paste first, always)

```
You are designing motion for Stash AI, a premium dark-mode personal finance app.
Build me an animated prototype on a 390×844 phone artboard (this is the app's
design space). It must feel like it belongs to the same family as our splash
screen: a short cinematic NARRATIVE told with simple geometric money shapes,
not a generic spinner.

BRAND SYSTEM (exact values, do not improvise):
- Background navy: #111827 (every artboard starts as a full navy plate)
- Surface: #1F2937, raised surface: #16202E, hairline borders: #374151
- Emerald (the hero/reward color): #10B981, light emerald: #34D8A4, deep: #0B8C63
- Cream (the "cash" color, used for bills/paper/documents): #F5F0E6
- Text: #FFFFFF headings, #9CA3AF muted, #666666 faint
- Amber for warnings only: #F59E0B, red for debt/danger only: #EF4444
- Type: Inter (700 for numbers/headings, 400/500 for support text)

MOTION LANGUAGE (this is what makes it feel like Stash):
- Tell a tiny story in PHASES, like scenes: each phase has one clear beat,
  phases overlap slightly so nothing hard-cuts.
- Easing vocabulary: calm cubic ease-OUT for entrances ("settle"), cubic
  ease-IN for gravity/drops, a low back-overshoot (≈1.4) only when something
  lands or locks, linear only for holds. Never bouncy/elastic everywhere.
- The reward moment is always EMERALD LIGHT: a soft radial glow that blooms,
  a thin emerald ring shockwave that expands and fades, and a small
  deterministic fan of 7–9 emerald dot particles. Use this exact reward
  recipe — it's our signature (the splash uses it).
- Money is drawn as simple shapes: cream rounded-rect bills with a faint $,
  emerald gradient coins (radial: #34D8A4 → #10B981 → #0B8C63) with a darker
  embossed $, and the brand "stash cup" = two cream chevrons (∨∨ stacked).
- Everything animates with TRANSFORM + OPACITY ONLY (translate, scale,
  rotate, fade). No width/height/color/filter/blur animation — this ports
  1:1 to React Native Reanimated on the UI thread at 60fps.
- Premium = restraint: 1 hero element moving at a time, generous negative
  space, nothing faster than 150ms, nothing slower than 600ms per beat.

DELIVERABLE FORMAT:
- A single self-contained React component, CSS/SVG only (no external assets,
  no images, no animation libraries) on the navy artboard.
- A visible phase timeline in code: one named progress value per element,
  beats expressed as delay+duration+easing (like keyframes), with a single
  SPEED constant that scales the whole timeline.
- Include a replay button outside the artboard, and if the animation is a
  loading state, make it LOOP seamlessly.
- Comment each phase with its ms timings so it can be ported to
  react-native-reanimated withDelay/withSequence/withTiming verbatim.
```

---

## PART B — The moments

### B1 — Onboarding: "Building your financial DNA…" (budget generation)

> Lands in `components/onboarding/OnboardingFlow.tsx` → `BudgetGeneratingLoader` (line ~327). Today it's a plain loader with rotating subtext. This is the single highest-impact moment — it's the new user's first "the AI is working for me" beat.

```
MOMENT: The user just finished onboarding inputs and Stash AI is generating
their personalised budget. A full-screen loading state, 15–30s real wait, so
design a seamless ~3.5s LOOP with enough internal variety that watching it
3 times doesn't bore.

NARRATIVE TO TELL: raw money chaos → analysed → an ordered budget.
Suggested phases (improve on this):
1. THE INFLOW — three small cream bills drift in from the edges, slightly
   rotated, like loose receipts/statements.
2. THE SCAN — the bills pass through a thin emerald scanline (a 2px line
   with a soft glow that sweeps vertically); as each bill crosses it, it
   dissolves into 3–4 emerald dots (data).
3. THE SORT — the dots arc into a column of 4 horizontal budget bars that
   grow left→right in a stagger (bars: emerald at different opacities, with
   tiny category labels: Food, Bills, Savings, Fun).
4. THE PULSE — the bars settle, one soft emerald glow pulse (the signature
   reward), then the bars dissolve back to dots and the loop restarts.

ON-SCREEN COPY (already in the app, place it under the animation):
- Title: "Building your financial DNA…"  (white, Inter 700, 20px)
- Subtext cycles separately in the app — leave a muted 14px placeholder line.

CONSTRAINTS: loop must be seamless (phase 4 hands back to phase 1 with no
jump), centre the composition in the top 60% of the artboard, keep the copy
zone clear.
```

### B2 — Screenshot scan: "Reading your transactions…"

> Lands in `app/scan-expenses.tsx` scanning step (currently thumbnails + ActivityIndicator). The user just picked 1–6 bank-app screenshots and Gemini is extracting rows (~3–8s). Loop.

```
MOMENT: The user uploaded screenshots of their bank app and our AI is reading
the transactions out of them. Design a ~3s seamless LOOP.

NARRATIVE: a screenshot being read line by line and turned into clean rows.
Suggested phases:
1. THE PAGE — a tall rounded-rect "phone screenshot" (surface #1F2937 with
   4–5 faint hairline text-lines suggesting a transaction list) sits centre,
   tilted ~3°.
2. THE BEAM — the emerald scanline sweeps top→bottom across it; the faint
   lines it passes light up emerald for a beat.
3. THE EXTRACTION — as the beam passes each line, a small clean "transaction
   chip" (tiny rounded row: emerald dot + short white dash + short emerald
   dash, suggesting merchant + amount) detaches, floats right, and stacks
   into a neat column of 3–4 chips beside the page.
4. THE TICK — the stacked chips do one subtle unified pulse, then fade and
   the beam restarts. Seamless loop.

ON-SCREEN COPY (already in the app, under the animation):
- "Reading your transactions…" (white, Inter 700, 17px)
- "3 screenshots · usually takes a few seconds" (muted, 13px)

Keep it calm — this is concentration, not celebration. Save the burst for
the success moment (separate animation).
```

### B3 — Screenshot scan: success ("N transactions added")

> Lands in `app/scan-expenses.tsx` done step (currently a static CheckCircle2). One-shot, ~1.8s, plays once when the batch saves.

```
MOMENT: The scanned transactions just saved — balance deducted, activity
updated. A ONE-SHOT success animation (~1.8s) that ends in a stable state
the results screen sits under.

NARRATIVE: the rows land in the book, the stash approves.
Suggested phases:
1. THE LANDING — 3 small transaction chips (from the scanning animation's
   visual language) drop in sequence with gravity ease-in onto a baseline,
   each landing with a 2px dip-and-settle (low back overshoot).
2. THE COUNT — as each lands, a big white Inter-700 number ticks up
   (1 → 2 → 3) centre-screen above them.
3. THE REWARD — the signature emerald moment: soft radial glow bloom +
   expanding ring + 7–9 particle fan, while a circled emerald checkmark
   draws itself (stroke-dashoffset style reveal, but implement as a rotating
   masked arc so it's transform-only).
4. THE SETTLE — chips fade, check + count hold as the end state.

END STATE: emerald check in a ring + "3 transactions added" (white 21px) —
the static layout the real screen already renders must be able to take over
seamlessly.
```

### B4 — Monthly audit: "Analysing Financial Data…"

> Lands in `app/(tabs)/audit.tsx` (line ~218, currently a plain loader). The AI is auditing a month of spending (~5–10s). Loop.

```
MOMENT: Stash AI is auditing the user's month — finding leaks, scoring the
50/30/20 split. Design a ~3.5s seamless LOOP with an "examination" feel.

NARRATIVE: a magnifying pass over the month.
Suggested phases:
1. THE MONTH — a mini calendar-ish grid of 5×6 small rounded squares
   (surface color) fades in; a few squares are emerald-tinted (income days)
   and a few amber-tinted (heavy spend days).
2. THE LENS — an emerald ring (the "lens") glides over the grid in a smooth
   S-path; squares under it scale up 1.15× and brighten while inside the
   ring, settle back as it leaves.
3. THE FINDINGS — when the lens crosses an amber square, the square pops a
   tiny amber dot that floats up and docks into a findings row at the top
   (3 dots accumulate).
4. THE RESET — lens exits, dots fade, grid dims, loop restarts seamlessly.

ON-SCREEN COPY: "Analysing Financial Data..." (white, Inter 700) with a
muted "Finding leaks, scoring your month" line under it.

This one can be slightly more intricate than the others (it's a Pro
feature) but keep the transform/opacity-only rule.
```

### B5 — Time-Travel Simulator: simulating

> Lands in `components/SimulationScreen.tsx` loading state (currently skeleton blocks; copy cycles "Checking obligations..." etc). Loop ~3s.

```
MOMENT: The Time-Travel Simulator 🔮 is forecasting a purchase ("can I
afford a £1,200 MacBook in October?"). Design a ~3s LOOP that feels like
peeking into the future — mystical but financial, not sci-fi cheese.

NARRATIVE: today's money travelling forward in time.
Suggested phases:
1. THE TIMELINE — a thin horizontal hairline with 4 tick marks fades in;
   the leftmost tick is "now" (emerald dot), ticks to the right are faint.
2. THE COIN — one emerald gradient coin arcs from the "now" dot hopping
   tick→tick toward the future (gravity ease-in on each landing, tiny
   squash on impact — same physics as our splash coin).
3. THE PORTAL — at the last tick a soft cyan-tinted ring (#22D3EE at low
   opacity — the simulator's accent) breathes open; the coin drops through
   it and disappears with a small glow bloom.
4. THE ECHO — a ghost outline of the coin pulses back from the portal to
   "now" (the forecast returning), then the loop restarts.

COPY ZONE: leave space for cycling status text ("Checking obligations…",
"Projecting your balance…") — muted 14px, under the timeline.
```

### B6 — Goal reached celebration

> Lands in `components/ConfettiOverlay.tsx` / goal completion flow. One-shot, ~2.2s, full-screen overlay. This is the app's biggest emotional payoff — make it the richest of the set, but still on-brand.

```
MOMENT: The user just hit a savings goal they may have worked toward for
months. Full-screen ONE-SHOT celebration overlay (~2.2s) over a dimmed app.

NARRATIVE: the stash overflows.
Suggested phases:
1. THE RISE — the brand stash cup (two cream chevrons ∨∨) rises from the
   bottom centre with a low bounce.
2. THE FILL — 5 emerald coins drop into it in quick rhythm (gravity, squash
   on each impact, the cup recoils 2px on each catch).
3. THE OVERFLOW — on the last coin the signature reward fires BIG: glow
   bloom, double ring shockwave, and a 14-particle fan of emerald + cream
   dots arcing up and falling with gravity (this is the only animation
   allowed two rings).
4. THE BANNER — "Goal reached!" (white Inter 700 28px) + the goal's emoji
   scale-settle in above the cup, with a thin emerald underline that draws
   left→right.
5. THE REST — particles settle and fade; cup + banner hold 400ms as the
   end state, then the whole overlay fades (the app screen is behind it).

Dim plate behind everything: navy at 88% opacity.
```

### B7 — Payday moment

> Lands in `components/PaydaySuccessModal.tsx`. One-shot ~1.6s inside a modal card.

```
MOMENT: It's payday — the user's salary just landed and Stash processed it.
A ONE-SHOT (~1.6s) inside a modal card (340×420, surface #1F2937, radius 24)
on the dimmed navy plate.

NARRATIVE: cash arrives, the stash takes its cut first (pay-yourself-first).
Suggested phases:
1. THE DROP — one cream bill floats down into the card from above (calm,
   rotating -6°→0°).
2. THE SPLIT — the bill folds into TWO coins (a beat apart): the first,
   larger coin slides left and settles under a muted "Spend" label; the
   second coin arcs right into a small stash cup under an emerald "Stash"
   label — the cup catches it with the standard recoil + small single-ring
   reward.
3. THE NUMBER — the salary amount ticks up centre-top in Inter 700 white
   (use a placeholder "£2,400").

END STATE: two labelled piles + amount — the modal's real buttons render
below this zone.
```

### B8 — Debt paid off

> Lands in `components/DebtPaidCelebration.tsx`. One-shot ~2s.

```
MOMENT: The user just cleared an entire debt. ONE-SHOT (~2s), full-width
inline card moment (not full-screen).

NARRATIVE: the chain breaks, red becomes emerald.
Suggested phases:
1. THE WEIGHT — a red (#EF4444) horizontal progress bar sits 92% full with
   a small red coin icon at its end; it trembles ±1px (tension).
2. THE LAST HIT — an emerald coin drops onto the bar's remaining gap
   (gravity + squash); the bar fills to 100%.
3. THE FLIP — the filled bar sweeps from red to emerald via an emerald
   overlay bar scaling left→right ON TOP (no color animation — a second
   bar's transform), with the glow bloom + single ring at the sweep's end.
4. THE FREEDOM — the bar lifts 6px, drops its shadow, and a "Debt free" 
   label (Inter 700, emerald) settles above with 5 particles.

Keep red strictly for phase 1–2; the end state is pure emerald calm.
```

### B9 — AI thinking indicator (chat)

> Lands in goal-chat (`GroupTypingIndicator`) + assistant chat. A tiny inline element, loops while Atlas/Solon/Simulator is generating. Three accent variants.

```
MOMENT: An AI persona is composing a reply in chat. Design a SMALL inline
"thinking" indicator (height ≤28px, sits where a chat bubble will appear),
looping ~1.4s. It must feel alive and premium — not three grey dots.

CONCEPT: three coins being weighed.
- Three small dots in a row; each dot lifts 4px and scales 1.25× in
  sequence (calm ease-out up, gravity ease-in down), with a soft glow that
  follows the lifted dot. The wave has a 200ms pause between cycles
  (breathing, not metronomic).
- VARIANTS (same motion, different accent): Atlas = violet #7C3AED,
  Solon = amber #F59E0B, Simulator = cyan #22D3EE. Dots sit in a pill
  (surface #16202E, hairline border).
- Show all three variants stacked on the artboard.
```

### B10 — "I just got paid" / Add cash success

> Lands in `components/AddCashModal.tsx` after save. One-shot ~1.2s — quick, because this happens weekly for irregular earners.

```
MOMENT: An irregular earner just logged a payment ("£20 from babysitting")
into their wallet or a bank account. ONE-SHOT, FAST (~1.2s) — this is a
routine action, so it should feel snappy-satisfying, not ceremonial.

NARRATIVE: coin into the right pocket.
1. THE COIN — one emerald coin pops in at centre (scale 0.4→1, ease-out).
2. THE DROP — it arcs down-right into a small destination tile (rounded
   rect with a bank/wallet glyph made of simple shapes), tile recoils 2px.
3. THE TICK — tile's border flashes emerald once, a +£20 (Inter 700,
   emerald) floats up 12px and fades, single small ring — no particles.

END STATE: clean tile at rest. Total budget 1.2s, nothing slower.
```

### B11 — Pot locked (money moved to a pot)

> Lands in the pots/spending flow when money is locked away. One-shot ~1.4s.

```
MOMENT: The user moved money into a savings pot — it's now "locked away"
from Safe-to-Spend. ONE-SHOT (~1.4s).

NARRATIVE: the vault clicks shut.
1. THE POT — a rounded-square pot tile (surface color, emoji placeholder)
   sits centre; an emerald coin arcs in and sinks into it (squash + sink,
   same physics as the splash cup catch).
2. THE LOCK — a simple padlock shape (two rounded rects) fades in over the
   pot's corner; its shackle drops 3px closed with a gravity ease-in and
   the whole tile does ONE tight 1.03× pulse on the "click".
3. THE CONFIRM — single ring + glow at 60% the usual size. Calm end state.

The click beat (shackle close + pulse) is the hero — time everything to
make that one moment feel mechanical and certain.
```

### B12 — Dashboard pull-to-refresh

> Lands in `app/(tabs)/index.tsx` RefreshControl area. Loop while refreshing, ≤24px tall.

```
MOMENT: Pull-to-refresh on the money dashboard. A TINY loop (≤24px tall)
that replaces a default spinner.

CONCEPT: a coin flip. One emerald gradient coin flips on its Y axis
(scaleX 1 → 0.08 → 1 with the $ emboss swapping side each half-flip),
850ms per flip, linear rotation feel with ease at the extremes. A faint
cream tick mark under it scales with each completed flip. Show it on a
navy strip as it would appear above the dashboard cards.
```

---

## Consistency checklist (for reviewing what Claude Design returns)

- [ ] Navy #111827 plate, emerald reward, cream cash — no off-palette colors snuck in
- [ ] Transform + opacity only (inspect: no width/height/color/filter keyframes)
- [ ] One hero element at a time; phases overlap, no hard cuts
- [ ] Loading states loop seamlessly; success states end in a stable composition the real screen takes over
- [ ] The signature reward (glow + ring + particle fan) appears ONLY at genuine reward beats, sized to the moment
- [ ] Timings commented in ms; one SPEED constant scales everything
- [ ] Feels like a sibling of the splash screen, not a new style
```
