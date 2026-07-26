# Stash AI — Onboarding Flow Redesign Prompt (Claude Design)

How to use:

1. Open a **new Claude Design session** (or reuse project `689f057e-1932-4319-8d41-40b3d485dbe4`, "Stash AI Screens" — that's where `constants/designTokens.ts` came from).
2. Paste the prompt below. It asks for the flow in **four batches** — do them one batch at a time and give feedback before moving on. Batch 1 sets the system; everything after inherits it.
3. Export each batch as a `.dc.html` and bring it back to Claude Code with *"port `<name>`.dc.html into the onboarding flow"*. Same pipeline that produced the B-series animations and the calendar token ramp.
4. Motion is **out of scope here** — that lives in `docs/onboarding-animations-prompt.md`. This prompt is layout, hierarchy, type, spacing, and states.

Two decisions baked into the prompt that you may want to flip before pasting:

- **Palette migration.** The prompt tells Design to use the **new navy ramp** (`#0b1220` canvas, from `constants/designTokens.ts`) rather than the older `#111827`/`#1F2937` surfaces the onboarding + auth screens currently ship. This deliberately migrates onboarding onto the target palette. If you'd rather keep onboarding pixel-consistent with the rest of the app for now, swap the BRAND SYSTEM block back to `#111827` / `#1F2937` / `#374151`.
- **Auth screens included.** v4 is auth-first, so signup/login are the first thing a fresh install sees. They're in Batch 1. Drop them if you only want the funnel.

---

```
You are redesigning the complete ONBOARDING FLOW for Stash AI — a premium
dark-mode personal-finance app, live on the iOS App Store, built in React
Native (Expo, Fabric). Every screen you produce will be hand-ported to React
Native StyleSheet, so obey the PORTING CONSTRAINTS at the bottom exactly.

The goal in one line: this flow is the first 90 seconds of the product, and it
currently looks like a functional form. Make it feel calm, confident and
premium — "nice and clean", not decorated. Fewer elements, better hierarchy,
more breathing room, one obvious action per screen.

Work in BATCHES. Deliver Batch 1, wait for my feedback, then continue. Do not
run ahead.

═══════════════════════════════════════════════════════════════════
BRAND SYSTEM — exact values, do not improvise or "improve" the palette
═══════════════════════════════════════════════════════════════════
Surfaces (navy ramp):
  screen canvas   #0b1220
  card            #121b2c
  accent panel    #101b2a
  subtle fill     rgba(148,163,184,0.07)   ← icon buttons, inert chips
  track           rgba(148,163,184,0.12)   ← progress bar trough
Borders — 1px hairlines only, never 2px except the dashed upload target:
  hairline        rgba(148,163,184,0.10)
  divider         rgba(148,163,184,0.09)
  accent border   rgba(16,185,129,0.16)
Emerald = the ONLY hero/positive colour:
  deep #0ea472 · base #10b981 · light #34d399
  wash rgba(16,185,129,0.07) · wash-strong rgba(16,185,129,0.12)
Support colours, used sparingly and only where semantically earned:
  amber  #f59e0b / #fbbf24   → Pro / premium / "wants" bucket
  red    #ef4444             → destructive + error only
  blue   #3b82f6             → "savings" bucket only
  cream  #f5f0ea             → paper/cash accent, very sparing
Text:
  primary #f2f0ea · bright #f5f3ee · secondary #8493a8 · muted #7c8aa0
Type:
  Inter for everything. Money and any large numeral in JetBrains Mono 700
  (tabular, so figures align across rows). No third family.
Radii: 14px for inputs/buttons/cards · 16–20px for hero panels · full for pills.
Icons: Lucide, 1.5px stroke, 18–20px inline / 28–36px feature. NEVER emoji as
an icon — the current build uses 📄 and 👑; replace both with Lucide marks.

═══════════════════════════════════════════════════════════════════
THE FLOW — what actually exists (v4, auth-first)
═══════════════════════════════════════════════════════════════════
A fresh install lands on SIGNUP. The account is created before the funnel, so
there is no anonymous phase and no mid-flow signup wall. Then 8 authed steps,
then an AI-generated plan, then done.

PERSISTENT CHROME (design once in Batch 1, reused by every funnel step):
  · Top: back chevron (left, hidden on step 1), a thin progress bar, and the
    label "Step N of 8". The bar never renders below 12% so step 1 doesn't
    look empty. Progress must feel honest — no fake jumps.
  · Body: screen title (large), one-line subtitle (secondary), then the step's
    control. Title/subtitle slot must hold 1–2 lines of title and up to 3
    lines of subtitle without the layout jumping between steps.
  · Bottom: a sticky footer with the single primary Continue button. The
    footer sits INSIDE the keyboard-avoiding container — when a text field is
    focused the footer rides above the keyboard and must never cover the
    focused input. Show me the keyboard-open frame for every text step.
  · Selection steps auto-advance on tap (with haptics), so on those steps the
    footer button is a fallback, not the main path — reflect that in its
    visual weight.

BATCH 1 — Entry + chrome + system
  1. Signup (first screen of the app): logo mark, one-line value promise,
     email + password fields, primary "Create account", then Apple and Google
     buttons, then "Already have an account? Log in". This screen sets the
     tone for the entire product — it should feel like a product, not a form.
  2. Log in: same surface language, email + password, forgot-password link.
  3. Verify email: single-purpose confirmation state with resend.
  4. The persistent funnel chrome above, shown as an empty template with a
     placeholder control, plus the specimen sheet: type scale, button states
     (default / pressed / disabled / loading), input states (default / focused
     / error), chip, list row, selectable card, hairline divider.

BATCH 2 — The quick, prefilled steps (these should feel almost free)
  5. welcome_name — "Let's build your money plan" · display-name input + an
     editable currency chip (currency is pre-detected; tapping the chip opens
     a picker). Warmest screen in the flow.
  6. age — 5 tappable bands: 18–24 / 25–34 / 35–44 / 45–54 / 55+. 25–34 is
     preselected on arrival, so design the "preselected but not yet confirmed"
     state distinctly from an untouched option.
  7. primary_goal — 6 selectable cards: Saving Money · Build Emergency Fund ·
     Save for a House · Clear Debt · Travel · Other. Each needs an icon.
     Must fit without scrolling on a 390×844 screen — that constraint drives
     the card size, so solve it, don't ignore it.
  8. living_situation — 8-item single-select list: Renting (Private) /
     Renting (Social) / Homeowner (Mortgage) / Homeowner (Outright) / Living
     with Family / Flatshare / Student Housing / Other. This one scrolls;
     show the scroll affordance and how the sticky footer overlaps the list.

BATCH 3 — The steps with real work in them
  9. identity_finish — username field with a LIVE availability check, plus an
     optional invite-code field. Design all seven states as one sheet:
     empty · checking · invalid characters · available · reserved · taken ·
     network error. The state indicator must not shift the layout as it
     changes. This is the screen where a bad state design costs signups.
 10. income_details — income amount (large monospace figure), pay frequency
     selector, and next payday. Amount entry is the focus; the other two are
     secondary. Show the keyboard-open frame.
 11. your_cards — "Add your accounts": an empty state, a list with 1–3 added
     accounts (bank name, last-4, card art or bank mark), an add-account
     row, and the add sheet itself. Also design the bank-picker list.
 12. statement_scan — "Get your Spending Score". Four frames:
     (a) empty invitation — dashed upload target, one clear line about what
         happens and that it's free during setup, plus a low-key
         "Skip & set up manually";
     (b) 1–3 files attached, each removable, with the analyse CTA;
     (c) analysing — the loader animation already exists, so just design the
         frame it sits in plus the reassuring copy slot;
     (d) failure — a plain-language error with a retry (statements can fail
         to parse; today this is a raw alert, which feels broken).

BATCH 4 — The payoff
 13. Spending Score reveal — a 0–100 score with a grade caption (Excellent /
     Solid / Needs attention / At risk). The SCORE IS FREE; the category
     breakdown underneath is Pro-gated. Design both variants:
     · Pro: score + full breakdown (Needs / Wants / Savings, each with
       category rows and amounts).
     · Free: score + the breakdown visible-but-locked, with an honest,
       non-nagging upgrade prompt. The locked state must feel like a real
       preview, not a paywall wall. Do not blur-spam it.
 14. Plan review — the AI-built budget: three buckets (Needs emerald / Wants
     amber / Savings blue) with amounts, percentages and expandable category
     rows. Amounts are editable inline — design the edit affordance and the
     edit-in-progress state. Footer CTA is "Save plan".
 15. "You're in" — the final beat before the app opens. A stable, composed
     full-screen moment with a one-line personalised slot ("Your plan is
     live, {name}"). Keep it quiet and confident. No confetti.

═══════════════════════════════════════════════════════════════════
DESIGN PRINCIPLES — this is what "nice and clean" means here
═══════════════════════════════════════════════════════════════════
· One decision per screen. If a screen asks two things, one of them is
  clearly secondary and looks it.
· One primary action per screen, in one place, always the same place.
· Generous vertical rhythm. Use an 8pt spacing scale; prefer 24/32 between
  groups over 12/16. Empty space is the main premium signal we're buying.
· Type does the hierarchy, not colour and not borders. Emerald is reserved
  for the primary action, positive state, and progress — if emerald appears
  three times on one screen, two are wrong.
· Every card and row is a hairline on a flat surface. No stacked shadows, no
  gradient-on-gradient, no glass unless it's a single deliberate moment.
· Minimum 44×44pt touch targets. Text under 13pt only for metadata.
· Copy is part of the design: tighten every title and subtitle you're given
  and show me the rewrite. Plain, warm, no hype, no exclamation marks. Say
  what the app does with the answer, not why the user should be excited.
· Design for the worst case: longest option label, a 20-character display
  name, a €12,345.67 income, an 8-item list on a small screen, and a German
  string that's ~35% longer than the English (the app is localised).
· Accessibility: every text/background pair ≥ 4.5:1 (large text ≥ 3:1).
  Never signal state by colour alone — the username states in particular need
  an icon or label carrying the meaning too.

═══════════════════════════════════════════════════════════════════
DELIVERABLE FORMAT
═══════════════════════════════════════════════════════════════════
· One `.dc.html` per batch, all screens on one scrollable artboard sheet,
  each in a 390×844 iPhone frame, labelled with its step id (e.g.
  `07_your_cards`) so I can map frames to code.
· Respect safe areas: 59pt top inset, 34pt bottom home indicator. Nothing
  interactive inside them.
· Include the alternate frames I asked for (keyboard-open, error, empty,
  loading, locked) as siblings next to the default frame, not as separate
  files.
· Finish with a short spec block listing every token you used: exact hex,
  spacing values, font sizes/weights, radii, and per-component padding. I
  port from that block, so it must be complete and literal.
· Also list anything you changed from the brief and why — copy rewrites,
  merged steps, dropped elements. I want the argument, not a silent edit.

═══════════════════════════════════════════════════════════════════
PORTING CONSTRAINTS — React Native Fabric, non-negotiable
═══════════════════════════════════════════════════════════════════
· Flexbox only. No CSS Grid, no `position: sticky`, no `float`, no
  `calc()`, no `:has()`, no container queries.
· Border radius + border width must be uniform per element. Per-corner radii
  and per-side borders render inconsistently on iOS Fabric — avoid them.
· No `backdrop-filter`, no animated `filter`, no CSS masks, no SVG path
  morphing. A "glow" is a static pre-blurred radial-gradient layer.
· Shadows: one soft shadow max per element, and assume it renders weaker on
  Android. Never rely on a shadow to separate two surfaces — use the hairline.
· Text: no letter-spacing below -0.5px, no text-shadow, no gradient text.
· Linear gradients are fine (expo-linear-gradient) — two stops, one axis.
· Assume a system font metric mismatch of a couple of points; don't design
  anything that breaks if a line wraps one line taller.

Start with BATCH 1. Show me the entry screens and the system specimen sheet,
and tell me what you'd change about the flow's structure before we go further.
```

---

## After the design comes back

Port order that matches how the code is structured today:

| Design output | Lands in |
|---|---|
| Batch 1 entry screens | `app/(auth)/signup.tsx`, `login.tsx`, `verify-email.tsx`, `styles/authStyles.ts` |
| Batch 1 chrome + specimen | `components/onboarding/OnboardingFlow.tsx` shell + `constants/designTokens.ts` |
| Batches 2–3 step bodies | the `case '<type>':` renderers in `OnboardingFlow.tsx` |
| `your_cards` add sheet | `components/onboarding/OnboardingLinkCardStep.tsx`, `constants/onboardingBanks.ts` |
| Batch 4 score + plan | the `step === 'plan'` view and the scan finale in `OnboardingFlow.tsx` |

Step copy lives in `lib/onboardingSteps.ts` — any title/subtitle rewrites from the design go there and need i18n fills across locales, not just English.
