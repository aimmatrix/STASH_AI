# Stash AI — Onboarding Animation Moments Prompt (Claude Design)

How to use:

1. Paste the whole prompt below into a new Claude Design session.
2. It asks for THREE separate animation pieces — do them one at a time, iterate until each feels right.
3. Export each as a `.dc.html` and bring it back to Claude Code with "port <name> into components/animations/" — every existing B-series animation (BuildingFinancialDNA, ReadingTransactions, MonthlyAuditScan…) was ported 1:1 from a Claude Design export this way, so the pipeline is proven.

Context for what's already done in code (no need to redesign these): step transitions are direction-aware springs, selections auto-advance with haptics, the plan cards cascade in with a stagger, statement-scan already reuses the B2 ReadingTransactions loop, and the budget-generation wait uses B1 BuildingFinancialDNA. The three pieces below are the remaining *bespoke* moments where motion does emotional work that layout can't.

---

```
You are designing THREE looping/one-shot animation pieces for the ONBOARDING flow
of Stash AI, a premium dark-mode personal-finance app live on the iOS App Store.
Each piece is a self-contained HTML/CSS/JS animation on a dark artboard that will
be hand-ported to React Native Reanimated, so it must obey the HARD CONSTRAINTS
at the bottom. Work on ONE piece at a time; I'll give feedback before the next.

BRAND SYSTEM (exact values, do not improvise):
- Background navy #111827 · card surface #1F2937 · raised surface #16202E
- Hairline borders #374151 only
- Emerald = hero/positive: #10B981 (light #34D8A4, deep #0B8C63)
- Amber #F59E0B/#FBBF24 · Red #EF4444 · Cream "cash/paper" accent #F5F0E6 (sparing)
- Text: #FFFFFF headings · #9CA3AF muted · #6B7280 faint · Inter, 700 for numbers
- House animation style (match it): calm, geometric, emerald-on-navy, thin
  strokes, small glows used sparingly, "data becoming order" as the recurring
  metaphor. Existing pieces: a beam scanning a statement while clean transaction
  chips stack up; bills dissolving into dots that re-form as budget bars. No
  cartoon mascots, no skeuomorphic 3D, no particles-for-particles'-sake.

PIECE 1 — "First Hello" (onboarding step 1 header, ~160px tall, gentle loop)
The very first thing a new user sees, sitting above the language picker.
Job: feel alive and cared-for before a single word is read.
Concept direction: a loose constellation of small cream/emerald squares
(currency glyphs? coins? receipt fragments?) drifts in slow ambient motion,
then every ~6s softly assembles into the Stash mark / an upward-stepping bar
trio, holds a beat, and relaxes back into drift. Think "your scattered money,
gently held". It must read at a glance, stay calm enough to sit behind/above
UI text, and loop seamlessly. Ambient phase and assembly phase must both look
good as a freeze-frame.

PIECE 2 — "Plan Reveal" (one-shot, ~1400ms, plays once when the AI budget appears)
The payoff moment: the loader (bills→dots→bars) finishes and the user's three
budget buckets (Needs/emerald, Wants/amber, Savings/blue #3B82F6) appear.
Job: make the plan feel *crafted for them*, not fetched.
Concept direction: a single emerald spark traces a quick path down the screen
centerline, and as it passes three rail positions, each bucket's accent rail
draws itself top-to-bottom and the card "settles" (2–3% overshoot scale).
End state must EXACTLY match three static cards stacked vertically (the real
cards take over from there — design the handoff frame precisely). One-shot,
no loop, must still feel complete if the user scrolls during it.

PIECE 3 — "You're In" (one-shot, ~1800ms, full-screen moment after Save Plan)
Currently saving jumps straight to a bank-link modal — there is no breath, no
"welcome to Stash" beat. Design that beat: a full-screen #111827 moment with a
checkmark that is NOT a generic checkmark — direction: the three budget bars
from Piece 2 compress into a single emerald coin/dot that drops, lands with a
soft squash, and mints an upward tick + a one-line "Your plan is live, {name}"
text slot (leave a text placeholder; the app injects the real name). A few
cream paper-fragments may pop ONCE on the land (this is the only celebratory
burst in the whole flow — earn it, keep it under 600ms). Must end on a stable
composition that can hold for 400ms before the app navigates away.

HARD CONSTRAINTS (so the port to React Native Reanimated is 1:1):
- transform + opacity ONLY (translate/scale/rotate). No filter/blur animation,
  no masking, no SVG path-morphing, no canvas. Glows = pre-blurred static
  radial-gradient layers whose OPACITY animates.
- One master clock per piece (a single 0→N ms timeline all elements key off),
  like the existing B-series. State the loop length / total duration explicitly.
- ≤ ~25 animated nodes per piece. 60fps on a phone GPU.
- Dark mode only. Pieces 1–2 live inside a 390px-wide layout; Piece 3 is
  full-screen 390×844.
- Deliver each piece as a single self-contained .dc.html (inline CSS/JS,
  no external assets) with a comment block at the top listing every keyframe
  time so the port can copy the numbers.

Start with Piece 1.
```
