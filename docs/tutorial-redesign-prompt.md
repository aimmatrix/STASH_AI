# Stash AI — First-run tutorial redesign prompt (Claude Design)

Rewritten 2026-08-13 — v2. Full rewrite for a bolder, eye-catching direction with an enforced quality bar: copy deck, mock-data spec, accessibility rules, and a per-artboard self-review rubric the design session must run before showing anything. The never-freeze laws from the production bug are unchanged.

How to use:

1. Paste the whole prompt below into a new Claude Design session.
2. It asks for a **system**, not a single screen: the first-run dashboard tour plus the persistent "first wins" card. Work artboard-by-artboard; iterate until each state feels right before moving on.
3. Export each artboard as a `.dc.html` (or a high-fidelity phone mock) and bring it back with "port the new tutorial into CoachMarks / FirstWinsCard" — the existing B-series animations and the onboarding animation prompt in `docs/onboarding-animations-prompt.md` were ported this way.

What this is replacing (so the design does not inherit the old mess):

- A 3.2s full-screen "Hi {name}" hero (`FirstRunTutorial`) that auto-dismisses.
- A 5-step **coach-mark overlay** (`CoachMarks`) that dims the live dashboard and tries to spotlight real UI. This is what froze: tapping Next measured a target that sat **below the fold** (Daily insight / AI Whisper under two promo banners + the Safe-to-Spend ring). The dim overlay stayed up, the tooltip rendered off-screen, Skip/Next were unreachable. The new design **must make that state impossible**.
- A leftover 5-slide emoji slideshow (`DashboardTutorial`) that still talks about "Pots" as the core model and a "green daily limit" — copy from an older product.
- A 9-slide full-screen feature tour (`FeatureTourModal` / `buildTourSlides`) covering scan, friends, group @mentions, goal journals, tax helper, Solon, money score — a feature dump new users skip.
- A persistent "First wins" checklist card on the dashboard (`FirstWinsCard`) — this part is the right idea and should be **redesigned, not deleted**.

---

```
═══════════════════════════════════════════════════════════════════════════
MISSION
═══════════════════════════════════════════════════════════════════════════

You are the design lead redesigning the FIRST-RUN TUTORIAL SYSTEM of
Stash AI — a premium dark-mode AI money coach, live on the iOS App Store.
This is the first thing a new user sees after signup. It is your one chance
to make the app feel expensive, alive, and worth trusting with money.

The bar: the user screenshots step 1 and sends it to a friend. Think title
sequence for their money, not software walkthrough. Premium-cinematic, dark,
confident — Apple Fitness+ onboarding meets a private-bank aesthetic, in
navy and emerald.

The system has two halves:

  A. THE TOUR — a max-5-step spotlight overlay on the LIVE dashboard.
     Teaches by pointing at real UI, never at drawings of UI.
  B. FIRST WINS — a persistent checklist card on the dashboard that asks
     for 3 real actions, then disappears forever.

This is NOT a slideshow of decontextualised feature slides. Every step must
still make sense if the user skips. If the user remembers only the step
titles, they should still know how to use the app. That is the test of
"informative but not too much."

Design on a 390×844 iPhone artboard (Dynamic Island + home indicator).
Static high-fidelity mockups with the exact mock data specified below.
No lorem ipsum, no placeholder gray boxes, no cartoon mascots.

WORKING PROTOCOL — follow exactly:
1. Produce ONE artboard at a time, in the order listed at the bottom.
2. Before showing me each artboard, run the SELF-REVIEW RUBRIC (last
   section) against it and fix every failure. Show the artboard, then a
   2-line note: what its "hero moment" is, and which rubric items were
   hardest to satisfy.
3. Wait for my feedback before the next artboard.
4. After the full set, write ONE paragraph of system rationale — why this
   teaches better than a slideshow. No per-screen fluff.


═══════════════════════════════════════════════════════════════════════════
DESIGN AMBITION — eye-catching, defined precisely
═══════════════════════════════════════════════════════════════════════════

The previous tutorial was forgettable: flat gray dim, plain tooltip, emoji
headers. Richness in this redesign comes from LIGHT, DEPTH, and TYPE —
never from more stuff.

What eye-catching means here:

- ONE hero moment per step. Each step has a single visual star — the
  spotlit element and its glow. Everything else recedes. Contrast is the
  wow, not clutter.
- The spotlight is the signature. Not a flat hole in a scrim — a soft
  emerald halo bleeding ~24px outward from the cutout, as if the element
  is lit from behind in a dark room. The dim is rich navy-black
  (rgba(7,12,20,0.82)), never pure black: the dashboard reads as "asleep,"
  not "gone."
- A three-layer depth story on every overlay artboard:
    layer 1 — the sleeping dashboard under the dim
    layer 2 — the glowing, awake target in the spotlight
    layer 3 — the floating tooltip card, edge-lit with a faint emerald
              border + soft outer glow, hovering above it all
- Kinetic copy, not kinetic chrome. Titles are short, punchy, set BIG.
  "This number runs your day." beats "Welcome to your dashboard overview."
  Titles ≤ 5 words. Bodies ≤ 2 lines. If a step needs more words, the
  step is wrong — cut the step, not the type size.
- The finale chips are the one playful moment: glossy emerald pills,
  black text, staggered entrance, slight press-scale. Irresistible.
- First Wins earns attention with progress physics — a check that springs
  in, a count pill that ticks — not with color noise. It must sit quietly
  when the user is doing something else.

Instant rejections (do not present artboards containing these):
- Confetti, mascots, 3D blobs, aurora gradients, glassmorphism blur stacks
- Rainbow accents — the palette is navy / emerald / gold, period
- Animated backgrounds, particles, floating orbs behind the dim
- Anything that delays the user: forced waits, unskippable intros
- More than 5 tour steps, longer copy, or extra chrome "for richness"


═══════════════════════════════════════════════════════════════════════════
BRAND SYSTEM (exact values, do not improvise)
═══════════════════════════════════════════════════════════════════════════

- Background navy #111827 · card surface #1F2937 · raised surface #16202E
- Hairline borders #374151 — the ONLY border color
- Emerald = hero/positive: #10B981 (light #34D8A4, deep #0B8C63)
- Amber #F59E0B / #FBBF24 · Red #EF4444
- Cream "cash/paper" accent, used sparingly: #F5F0E6
- Gold/cream for the Safe-to-Spend numeral when the ring is empty/at-limit:
  the live app currently shows £0.00 in a warm gold on a dark teal ring
- Text: #FFFFFF / #F9FAFB headings · #9CA3AF muted · #6B7280 faint
- Type: Inter 700 for headings and UI labels, Inter 400/500 for body.
  JetBrains Mono Bold for money amounts — ALWAYS, even inside tutorial copy.
- Buttons: BLACK text (#0B1220) on emerald fill. Radii: cards 16, buttons 12,
  pills 999, sheets 20–24.
- Overlay dim: rgba(7,12,20,0.82)
- Spotlight: 2px emerald ring around the real element, 10px padding, plus
  the soft outer halo. No cartoon arrow, no SOS strobing — a slow breathing
  glow (~2.4s cycle, opacity 0.5→0.9) is the maximum pulse.
- Depth = soft emerald glow (shadowColor #10B981), never harsh drop shadows.
- Dark mode only. No light-mode variant.


═══════════════════════════════════════════════════════════════════════════
PRODUCT TRUTH (design against this, not against an older Stash)
═══════════════════════════════════════════════════════════════════════════

Stash is an AI money coach, not a bank and not a spreadsheet.

The dashboard hero is a circular ring:
- Salary users: "Safe to Spend today" — money left after bills and goals,
  spread across the days until payday.
- Stretch / irregular / allowance / student / no-income users:
  "Stretch / day" — whatever cash they have, divided by the days it needs
  to last ("Available ÷ 25 days"). Caption: "Log income via Add Cash when
  received."

Tabs (bottom, 5): Dashboard · Goals · Chat · Friends · Profile.
Chat is Atlas (text coach) and Solon (voice coach, honest about impulse
buys).

What new users must learn, in this order — nothing else belongs in the
first-run tour:

1. THE NUMBER — the ring is the only number that matters today. Stay
   under it.
2. LOG A SPEND — the emerald + FAB. Logging is how the number gets smart.
   (Long-press opens a review queue; do NOT teach that on step 1.)
3. THE COACH — Atlas reads their real money. One tap should produce an
   answer in their numbers, not a feature brochure.
4. MAKE IT YOURS — a small sliders control on the hero customises widgets
   (hide / reorder / pin). Optional; must not feel like homework.
5. FIRST WINS — a persistent card on the dashboard, not a modal, that asks
   for 3 real actions and then disappears forever.

Do NOT teach in the first-run tour (these exist; they get discovered later
via contextual nudges and Profile → "See what Stash can do"):
- Screenshot expense scan, bank linking, TrueLayer
- Family chores / pocket money
- Friends, shared goals, group @atlas mentions, goal journals
- Tax helper, money-score audit, net worth, cashflow tiles
- Solon voice calls (a non-counting extra row on First Wins is OK)
- Pots as the core mental model. Pots exist; the hero is Safe-to-Spend /
  Stretch, not "lock money in pots."
- Shake-to-add, Siri shortcuts, dashboard edit-mode internals


═══════════════════════════════════════════════════════════════════════════
MOCK DATA SPEC (use these exact values in every artboard)
═══════════════════════════════════════════════════════════════════════════

STRETCH USER (primary — this is the persona from the bug screenshot):
- Ring: £0.00 in warm gold, ring track dark teal, label "Stretch / day"
- Caption: "Available ÷ 25 days"
- Total Balance pill: £30.00 (JetBrains Mono Bold) with pencil icon
- Two promo banners ABOVE the hero: "All Pro features are free" and
  "Family — get paid for chores" (draw them accurately, do not redesign)
- "+ Debt" pill and emerald + FAB bottom-right above the tab bar

SALARY USER (secondary variant):
- Ring: £24.50 in emerald, label "Safe to Spend"
- Caption: "12 days to payday"
- Total Balance pill: £1,240.00
- No promo banners (show the cleaner state so both layouts are proven)

Header both: "STASH AI" left, calendar/audit icon right.
Tab bar both: Dashboard (active emerald) · Goals · Chat · Friends · Profile.
Currency is GBP everywhere. All money in JetBrains Mono Bold.


═══════════════════════════════════════════════════════════════════════════
COPY DECK (starting point — sharpen, never lengthen)
═══════════════════════════════════════════════════════════════════════════

Voice: a sharp friend who's good with money. Direct, warm, zero corporate.
Second person. No exclamation marks except at most one in the finale.
Titles ≤ 5 words. Bodies ≤ 2 lines at 14px in a ~310px card.

STEP 1 — THE RING
  Title:  "This number runs your day."
  Salary body:   "What's left after bills and goals, spread to payday.
                  Stay under it."
  Stretch body:  "What you can spend today so £30.00 lasts. Log income
                  when it lands."

STEP 2 — THE + FAB
  Title:  "Log it. Every time."
  Body:   "Every spend you log makes your number smarter. Three seconds,
           tops."

STEP 3 — DAILY INSIGHT / AI WHISPER
  Title:  "Your money, read daily."
  Body:   "A short daily read on what changed and what to watch."

STEP 4 — CUSTOMISE (sliders control)
  Title:  "Make this screen yours."
  Body:   "Hide, reorder, pin. Your dashboard, your rules."

FINALE — TRY THE COACH
  Title:  "Try your coach now."
  Body:   "Tap a question — Atlas answers in your numbers."
  Salary chips:  "What's safe to spend this week?" ·
                 "How should I split this payday?" ·
                 "Can I afford a night out this weekend?"
  Stretch chips: "What can I spend with what I've got left?" ·
                 "How do I make £30 last 25 days?" ·
                 "Can I afford a night out this weekend?"
  Dismiss: "Maybe later" centered, #6B7280.

FIRST WINS CARD
  Header: "First wins" + count pill ("1/3" or "1/4")
  Salary rows (3 + 1 endowed):
    ✓ Account created (pre-ticked)
    · Get your first money read        → opens Atlas
    · Log your first expense           → opens the + sheet
  Stretch rows (4 + 1 endowed):
    ✓ Account created (pre-ticked)
    · Start a stretch                  → opens runway ("how much, until when")
    · Log a spend                      → opens the + sheet
    · Set a goal and pick its priority → opens Goals
  Optional non-counting row: "Talk to Solon before a big buy" (phone icon) —
  include only if it doesn't clutter the 3-win story.
  Completion: title becomes "Every win done. You're rolling." Rows hide,
  card disappears. Never a forever-empty husk.


═══════════════════════════════════════════════════════════════════════════
HARD UX LAWS (the freeze must be impossible)
═══════════════════════════════════════════════════════════════════════════

The production bug: user tapped Next, the dashboard dimmed, the tooltip was
placed off-screen because the next target was below the fold. No Skip, no
Next, no way out — a fully dimmed dashboard with ZERO tutorial chrome.

Every overlay artboard MUST obey:

1. The dim and the tutorial chrome are one unit. If the dim is visible,
   Skip (or Close) AND the step card are fully on-screen, inside the safe
   area (Dynamic Island / home indicator). Never a dim with no card.
2. If the target cannot be brought on-screen, drop the spotlight and show
   a centered card that still teaches the step. Never a hole in the void.
3. Skip is always in the top-right safe area, 15/600 #9CA3AF, 44pt hit
   target. It is the escape hatch; the card footer also has Skip + Next.
4. Next is emerald with a black label, right-aligned in the card. The last
   step says "Got it," not "Next." The finale replaces Next with chips.
5. Progress: 4–5 small dots; the active dot stretches to 18px emerald.
   No "Step 2 of 5" text. No auto-advance. No swipe-only navigation.
6. The spotlight hole shows the REAL UI, never a drawing of it. The card
   never covers the thing it points at. Prefer the card below the target;
   if there's no room (FAB near the tab bar), place it above, clamped.
7. Tapping the dim does NOT skip. Only Skip / Next / chips / iOS back
   dismiss. Accidental skips are worse than an extra tap.
8. Maximum 5 overlay steps. More teaching belongs on First Wins.
9. The tour is one-shot and interruptible. After Skip or completion it
   never auto-reopens. Profile can reset it for QA; no "replay tour"
   button on the dashboard.


═══════════════════════════════════════════════════════════════════════════
COMPONENT ANATOMY
═══════════════════════════════════════════════════════════════════════════

A. OVERLAY STEP (transparent modal over the live dashboard)
   - Full-screen dim, spotlight hole + 2px emerald ring + soft halo
   - Pinned Skip, top-right, above the card
   - Tooltip card: #111827, radius 16, 1px border rgba(16,185,129,0.25),
     soft outer emerald glow, 18px padding, 20px side inset
   - Dots · title 20/700 #F9FAFB (kinetic-copy voice) · body 14/400
     #9CA3AF, line-height 20, ≤ 2 lines
   - Footer: Skip text button (left) + emerald Next (right)
   - Width = screen − 40. Height hugs content; never taller than ~280 so
     it cannot eat the spotlight.

B. CENTERED FALLBACK (same card, no spotlight)
   - Used when the target is missing, hidden, or still off-screen after a
     scroll. Same chrome as A so it never reads as "broken."
   - Optional quiet caption, 12/400 #6B7280: "You'll find this on your
     dashboard." — only if it helps; skip if it feels like an error.

C. FINALE (no spotlight)
   - Title + body from the copy deck; 3 stacked emerald chips (black
     14/700 labels); "Maybe later" centered in #6B7280. Chips are the CTA;
     there is no Next.

D. FIRST WINS CARD (on the dashboard, under the hero — not a modal)
   - Surface #111827, radius 16, 1px border rgba(16,185,129,0.22)
   - Header: "First wins" 15/700 + emerald count pill + collapse chevron
   - Rows: 22px circle (empty muted stroke / active emerald stroke / done
     emerald fill + check) · label 14/400 (active row 14/600) · chevron if
     tappable · done rows at 55% opacity
   - "Account created" is always pre-ticked — endowed progress; the card
     never starts at 0.

E. DASHBOARD CONTEXT (draw accurately under the overlay — see mock data)
   - Header, optional promo banners, hero ring with eye icon and sliders
     control left of the ring, Total Balance pill, + Debt pill, emerald
     + FAB, 5-tab bar.


═══════════════════════════════════════════════════════════════════════════
MOTION (4 signature moments; plain fades everywhere else)
═══════════════════════════════════════════════════════════════════════════

Annotate each artboard with which moment applies.

1. TOUR OPEN — dim fades in 220ms; the first spotlight halo blooms from
   0.92 scale + 0 opacity to full over ~320ms (spring, slight overshoot);
   the card fades in 80ms behind it. A light switching on, once.
2. STEP CHANGE — Next: haptic selection; card content crossfades ~120ms;
   the halo fades out at the old target and blooms at the new one. No
   traveling or morphing hole — it disappears and reappears.
3. FINALE CHIPS — chips stagger in bottom-up, 60ms apart, 12px rise +
   fade. Pressed chip scales to 0.97, then launches Atlas.
4. FIRST WIN COMPLETE — check springs in (scale 0→1.1→1), row eases to
   55% opacity, count pill ticks with a tiny y-flip. All-wins: 400ms title
   swap, hold a beat, card collapses away. No confetti (the app has its
   own celebration language elsewhere).

Idle motion: ONLY the spotlight's breathing glow (2.4s, opacity 0.5→0.9).
Nothing else moves while the user reads.

Everything else: plain 180ms fades. The card never slides up from the
bottom (that was the old slideshow) — it fades in place next to its target.

HARD CONSTRAINTS for the React Native Reanimated port: transform + opacity
only. Halos are pre-rendered radial-gradient images or shadow props that
animate ONLY opacity/scale. No blur animation, no path morph, no canvas,
no animated gradients. ≤ ~20 animated nodes on screen at once.


═══════════════════════════════════════════════════════════════════════════
ACCESSIBILITY (non-negotiable)
═══════════════════════════════════════════════════════════════════════════

- Card text contrast ≥ 4.5:1 against #111827 (the specified grays pass;
  do not introduce lighter ones).
- Skip must stay legible over ANY dashboard content — if a bright banner
  sits under it, add a subtle local scrim behind the Skip label.
- All tap targets ≥ 44×44pt: Skip, Next, chips, First Wins rows, chevron.
- Reduce Motion: breathing glow becomes a static halo; blooms become
  fades; springs become 150ms eases. Note this once, don't design it.
- The spotlight ring alone must convey "look here" without relying on
  color: position + the dim contrast do the work for color-blind users.


═══════════════════════════════════════════════════════════════════════════
WHAT IS OUTDATED — do not revive
═══════════════════════════════════════════════════════════════════════════

- Emoji-header slideshow ("💰 Safe to Spend / ➕ The + Button / 🤖 Chat
  with Atlas / 🔒 Pots / 🎯 You're all set") with "Swipe to navigate" and
  5.5s auto-advance. Passive, skippable, teaches a Pots-centric product.
- The 9-slide welcome deck (scan, friends, group chat AI, journals, tax,
  Solon, money score). Fine later as Profile → "See what Stash can do";
  wrong as the first thing after onboarding.
- "The green number at the top is your daily limit" — the ring is
  Safe-to-Spend / Stretch, and at £0 it is gold, not green.
- "Pots are automatically deducted" as the main idea of Stash.
- A full-screen cinematic hero the user must wait 3.2s to dismiss — unless
  you can make it feel like an 800ms breath, not a trapped intro.
- Coach-marks pointing at widgets the user has hidden, or at targets the
  design cannot guarantee are on-screen.


═══════════════════════════════════════════════════════════════════════════
ARTBOARDS TO DELIVER (all 390×844, exact mock data, one at a time)
═══════════════════════════════════════════════════════════════════════════

1.  STEP 1 — Spotlight the ring. STRETCH user: £0.00 gold, both promo
    banners visible, tooltip BELOW the ring, Skip top-right, Next enabled.
    Include a second frame: the SALARY variant (£24.50 emerald, no
    banners) of the same step, clearly labelled.
2.  STEP 2 — Spotlight the + FAB (bottom-right). Tooltip ABOVE the FAB,
    clamped above the tab bar. Do not cover the FAB.
3.  STEP 3 — Spotlight the Daily insight / AI Whisper card. The dashboard
    has SCROLLED so the card is in the upper half; promo banners are
    off-screen. Tooltip below the card. This is the step that used to
    freeze — show it working.
4.  STEP 3 FALLBACK — Same copy, but the Whisper card could not be found.
    Full dim, NO spotlight, centered card, Skip still top-right. The
    "never freeze" state — make it feel intentional, not broken.
5.  STEP 4 — Spotlight the sliders/customise control left of the hero.
    Short, optional-feeling.
6.  FINALE — Centered card, three question chips, "Maybe later."
    Stretch-user chip copy. No spotlight.
7.  FIRST WINS — Dashboard, no overlay. Stretch checklist (4 rows,
    account pre-ticked, "1/4" pill). Hero + card + FAB + tabs visible.
8.  FIRST WINS — Salary checklist (3 rows, "Get your first money read"
    active).
9.  FIRST WINS COMPLETE — "Every win done. You're rolling." — the brief
    state before the card vanishes.
10. (Optional) One overlay frame proving Skip + card + FAB + tab bar all
    clear the Dynamic Island and home indicator.


═══════════════════════════════════════════════════════════════════════════
SELF-REVIEW RUBRIC (run against EVERY artboard before showing it)
═══════════════════════════════════════════════════════════════════════════

Fix every failure before presenting. Answer honestly:

□ ESCAPE — If this exact frame froze forever, could the user still exit?
  (Skip fully visible, inside the safe area, 44pt.)
□ ONE STAR — Is there exactly one hero moment? Cover the spotlight with
  your thumb: does anything else compete for attention? It shouldn't.
□ COPY BUDGET — Title ≤ 5 words? Body ≤ 2 lines? Zero corporate phrases
  ("discover," "seamlessly," "powerful features")?
□ REAL UI — Is everything in the spotlight the actual dashboard (mock
  data spec), not an illustration? Money in JetBrains Mono Bold?
□ NO COVER — Does the card avoid covering its own target, with clear
  space between card edge and spotlight ring?
□ SAFE AREAS — Dynamic Island and home indicator untouched by any chrome?
□ PALETTE — Only navy / emerald / gold / specified grays? No new colors,
  no gradients beyond the halo?
□ SKIP TEST — If the user skipped the tour entirely at this step, does
  the dashboard (and First Wins) still teach them enough? If a step fails
  this, the step carries too much weight — move its lesson to First Wins.

Start with artboard 1. Wait for my feedback before artboard 2.
```
