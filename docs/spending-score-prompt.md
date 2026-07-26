# Stash AI — Spending Score + Locked Breakdown Prompt (Claude Design)

Companion to `docs/onboarding-redesign-prompt.md`. That one covers the whole funnel; this one goes deep on the single highest-stakes screen in the app — **the Spending Score reveal and its Pro-gated breakdown**. It's the payoff of onboarding *and* the conversion moment, and today the locked state is five identical grey bars with a 🔒 emoji.

How to use:

1. New Claude Design session (or the existing "Stash AI Screens" project).
2. Paste the prompt. It asks for the score reveal first, then the locked breakdown — **give feedback after Part 1 before letting it do Part 2**, because the lock design has to inherit the reveal's rhythm.
3. Export as `.dc.html`, bring back to Claude Code: *"port the score reveal into the statement_scan finale"*.

**One real inconsistency to settle first** — the same 0–100 score currently has *three different* band scales in code:

| Source | Thresholds |
|---|---|
| `defaultScoreColor()` in [components/ScoreRing.tsx:16](components/ScoreRing.tsx#L16) | 75 / 50 → emerald / amber / red |
| `scoreGrade()` in [lib/onboardingSteps.ts](lib/onboardingSteps.ts) | 80 / 60 / 40 → Excellent / Solid / Needs attention / At risk |
| `band` in [lib/statementScore.ts:98](lib/statementScore.ts#L98) | 80 / 65 / 45 → excellent / solid / mixed / rebuild |

So a score of 62 renders an **amber** ring, the word **"Solid"**, and an internal band of **"mixed"**. The prompt asks Design to define one canonical scale; whatever comes back becomes the single source of truth and the other two get deleted.

---

```
You are designing the payoff screen of Stash AI — a premium dark-mode personal
finance app (React Native / Expo, iOS). A new user has just uploaded a bank
statement during onboarding. We analysed it and computed their SPENDING SCORE.
This screen is where they find out how they're really doing with money.

It has two jobs, in this order:
  1. Make the score feel earned, personal and true — a real read on their
     life, not a gamified number. This is the emotional peak of onboarding.
  2. Convert. The score is FREE. The breakdown that explains it is Pro. The
     locked state has to feel like a generous preview of something real, not
     a wall — the user must think "I want to read that", never "I've been
     tricked into a paywall".

Deliver in two parts. PART 1 first — stop and wait for my feedback before
PART 2.

═══════════════════════════════════════════════════════════════════
BRAND SYSTEM — exact values, do not improvise
═══════════════════════════════════════════════════════════════════
  screen canvas   #0b1220      card #121b2c      accent panel #101b2a
  hairline        rgba(148,163,184,0.10)
  subtle fill     rgba(148,163,184,0.07)      track rgba(148,163,184,0.12)
  emerald         deep #0ea472 · base #10b981 · light #34d399
                  wash rgba(16,185,129,0.07) · strong rgba(16,185,129,0.12)
  amber           #f59e0b / #fbbf24            ← Pro, warnings
  red             #ef4444                      ← at-risk only
  text            primary #f2f0ea · secondary #8493a8 · muted #7c8aa0
  type            Inter everywhere; the score numeral and all money in
                  JetBrains Mono 700 (tabular)
  radii           14 inputs/buttons · 16–20 hero panels · full for pills
  icons           Lucide, 1.5px stroke. NEVER emoji — the current build uses
                  a 🔒 emoji for the locked rows; that is one of the things
                  you are here to kill.

═══════════════════════════════════════════════════════════════════
THE DATA — design to these real shapes, not to lorem ipsum
═══════════════════════════════════════════════════════════════════
The score is deterministic arithmetic over the parsed statement (no AI call),
so everything below is real, personalised content.

score: integer, clamped 5–98. Never 0, never 100.

Three weighted pillars, each 0–100:
  · Savings rate vs a 20% target        weight 40   (can be NULL if we don't
                                                     know their income)
  · Spending balance — "wants" share    weight 35
  · Subscription load + duplicates      weight 25
  When a pillar is null its weight is redistributed. The user has never seen
  these pillars — they exist in the data and are currently thrown away.
  Decide whether surfacing them makes the score feel more honest (I think it
  does: a bare number invites "why?"). If you surface them, they must not
  compete with the headline number.

Grade word: Excellent / Solid / Needs attention / At risk.
Meta line: "{n} subscriptions · ~{currency}{amount}/mo".

The breakdown is three lists, max 3 items each, longest-first. REAL EXAMPLES —
design to these lengths, they are not short:
  DOING WELL (up to 3)
    "You keep 22% of your income — genuinely strong."
    "Subscriptions are under control at £48/mo."
    "Transport is well inside a healthy range at £90/mo."
  WATCH OUT (up to 3)
    "You're spending everything that comes in — there's no buffer yet."
    "7 subscriptions cost £131/mo — 14% of your income."
    "2 duplicate subscriptions detected — you may be paying twice for the
     same thing."
    "Food runs hot at £610/mo — roughly £240 above a comfortable level."
  NEXT STEPS (up to 3)
    "Cancel the duplicate subscriptions below — instant monthly saving."
    "Trim Food toward its new budget — that alone frees ~£240/mo."
    "Automate a small transfer to savings right after payday, before
     spending starts."

So the full breakdown is up to 9 rows, each 1–3 lines of text, in three
semantic groups. Today they are flattened into one undifferentiated list with
tiny 14px icons. That flattening is a design bug — the three groups mean
different things and should read differently.

Also available: one hero insight line (shown above the breakdown), and a
"takeout hook" — a single personalised sentence used to make the upgrade
concrete (e.g. referencing the biggest saving we found).

═══════════════════════════════════════════════════════════════════
PART 1 — THE SCORE REVEAL
═══════════════════════════════════════════════════════════════════
Design the hero. There is an animated ring component already in the codebase
(SVG, stroke-dashoffset sweep, count-up numeral, respects reduce-motion) —
you may keep a ring, evolve it, or replace it with something better, but if
you replace it, justify it and keep the count-up idea: the number arriving
rather than appearing is most of the drama we have.

FIRST, settle the band scale. The score currently has three contradictory
threshold sets — ring colour breaks at 75/50, the grade word at 80/60/40, and
an internal band at 80/65/45. Define ONE canonical scale: the thresholds, the
word for each band, and the colour for each band. Justify the colour choices.
Consider carefully whether a low score should render RED at all — this is a
brand-new user who just handed us their bank statement, and a red ring in the
first 90 seconds may read as judgement rather than help. Show me your
recommendation and one alternative.

Frames to deliver:
  1a. Score = 84 "Excellent"        — the happy path
  1b. Score = 62 "Solid"            — the most common case, mid-band
  1c. Score = 31 "At risk"          — the delicate one. This screen must feel
      supportive, not damning. Get this right and the others follow.
  1d. No score — we couldn't compute one because income is unknown. Copy
      today is "Add your income to unlock your score", which is a dead end.
      Design a state that gives them a way forward in one tap.
  1e. The three pillars, in whatever form you decide (or a note explaining
      why you left them out).
  1f. The hero insight line + the meta line in place, at their longest.

Composition constraints:
  · The score, the grade word and the meta line are one visual unit.
  · Everything on this screen sits above a sticky "Finish setup" footer
    button; the breakdown scrolls beneath the hero. Show where the fold
    lands on a 390×844 screen — I want to know exactly what a user sees
    before scrolling, because that framing is what sells the unlock.
  · Show the frame with a long localised grade word (German "Muss beachtet
    werden") — the app is localised and this row must not break.

═══════════════════════════════════════════════════════════════════
PART 2 — THE BREAKDOWN, UNLOCKED AND LOCKED
═══════════════════════════════════════════════════════════════════
This is the main event. Two variants of the same content.

2a. UNLOCKED (Pro user) — up to 9 rows in three groups: Doing well / Watch
    out / Next steps. Give the three groups genuinely different treatment so
    they scan as different kinds of information: something you did right,
    something to look at, something to do. Positive = emerald, warning =
    amber, action = the one place a small CTA affordance could live. Rows are
    1–3 lines; the icon must align to the first line, never centre to the
    block. Design the group headers, the row rhythm, and what separates
    groups (hairline? spacing alone? a card per group?).

2b. LOCKED (free user) — THE ONE THAT MATTERS.

    What ships today, so you know what you're replacing: five identical 40px
    grey rounded bars, each with a centred 🔒 emoji on a flat translucent
    overlay, then a count line, then an amber tinted button. It reads as
    "content missing", not "content waiting". Nobody has ever wanted to buy
    a grey bar.

    Principles for the redesign:
    · Show that the content is REAL. The strongest honest move is to give
      one row away completely — a genuine insight, fully readable — and
      obscure the rest. A user who reads one true sentence about their own
      money believes the other eight exist.
    · The obscured rows should still carry SHAPE: varying widths, the group
      colours, the icons, the row structure. A locked row should look like a
      sentence you can almost read, not like a placeholder skeleton.
      Different-length rows, not five identical bars.
    · No full-screen blur, no frosted-glass sheet dropped over everything, no
      repeated lock icons. If a lock mark appears at all it appears ONCE, and
      it's a Lucide mark, not an emoji.
    · Be specific about what's behind it. "9 personalised insights" is weak;
      "what you're doing well, what's quietly costing you, and your next 3
      moves" is a reason. Use the personalised takeout hook line to make it
      concrete — this is the sentence that does the selling, so give it real
      typographic weight, not a footnote.
    · The unlock CTA is amber (Pro's colour app-wide) and should feel like a
      confident invitation. It must NOT out-shout the "Finish setup" button
      in the footer — a user who doesn't want Pro has to be able to leave
      easily and not feel cornered. Show both buttons in the same frame and
      prove the hierarchy works.
    · Design the "dismissed" reality too: they tap Finish setup without
      upgrading. Nothing about this screen should make that feel like
      failure.

    Deliver 2b as **two distinct directions**, not one. I want a choice:
      Direction A — "one free, rest veiled": maximum honesty, the give-away
        row does the persuading.
      Direction B — your own take: partial reveal, redaction, progressive
        disclosure, count-based tease, whatever you think beats A.
    Argue for one.

2c. Pro-required variant — a different, earlier state where scanning itself
    isn't available on the free plan yet: copy is "Statement scanning is
    opening up soon. Meanwhile it's part of Stash Pro." with an unlock button
    and a "Skip for now" link. Design it so it doesn't feel like a
    consolation prize.

2d. The upgrade sheet's first frame, as reached from this screen — just
    enough that the transition from locked breakdown to paywall doesn't feel
    like falling off a cliff. Carry the score forward into it.

═══════════════════════════════════════════════════════════════════
REUSE — this design has a second home
═══════════════════════════════════════════════════════════════════
The identical score + three-group breakdown also renders after a statement
scan inside the main app (the "Money Scan" screen), for an already-Pro user
with more vertical room and no onboarding chrome. Design the score block and
the breakdown groups as COMPONENTS with stated padding, not as a
one-off composition — and show the breakdown rendering in a plain full-height
screen context as well as inside the onboarding step.

═══════════════════════════════════════════════════════════════════
DELIVERABLE FORMAT
═══════════════════════════════════════════════════════════════════
· One `.dc.html`, all frames on a single scrollable sheet, each in a 390×844
  iPhone frame, labelled (`1c_score_at_risk`, `2b_locked_directionA`, …).
· Safe areas: 59pt top, 34pt bottom. Sticky footer sits above the bottom
  inset.
· Use the real copy above verbatim in the frames. Where you improve the copy,
  show the rewrite and flag it separately — copy changes need translating
  into every locale, so I need to know exactly what changed.
· End with a literal spec block: every hex, every spacing value, font
  size/weight/family per text role, radii, component padding, and the
  canonical band scale you settled on. I port from that block.

═══════════════════════════════════════════════════════════════════
PORTING CONSTRAINTS — React Native Fabric, non-negotiable
═══════════════════════════════════════════════════════════════════
· Flexbox only. No CSS Grid, no position:sticky, no calc(), no :has().
· NO `backdrop-filter` and no animated `filter` — they don't exist in RN.
  A "blur" must be either a static pre-blurred asset, a flat translucent
  overlay, or a real native blur view (expo-blur, iOS-quality, Android-
  weaker). If your locked state depends on a live blur of live text,
  it will not ship. Design the obscuring effect so it survives being a
  solid or gradient overlay.
· Border radius and border width uniform per element — no per-corner radii,
  no per-side borders (iOS Fabric renders them inconsistently).
· One soft shadow max per element; never rely on shadow to separate
  surfaces — use the hairline.
· Rings/arcs are fine (react-native-svg is already in use). Text gradients,
  text-shadow and letter-spacing below -0.5px are not.
· Linear gradients: two stops, one axis.

Start with PART 1. Give me the band-scale recommendation first, in words,
before you draw anything.
```

---

## Notes for the port

- Score block + breakdown rows land in the `statement_scan` `case` of `components/onboarding/OnboardingFlow.tsx` (`scanUiState === 'success'`), and the mirrored version in [components/BankImportScreen.tsx:1200](components/BankImportScreen.tsx#L1200).
- Whatever band scale comes back replaces **all three** current scales: `defaultScoreColor()` in [components/ScoreRing.tsx](components/ScoreRing.tsx), `scoreGrade()` in [lib/onboardingSteps.ts](lib/onboardingSteps.ts), and `band` in [lib/statementScore.ts](lib/statementScore.ts). There's a test on `scoreGrade` in `__tests__/onboardingV3.test.ts` that will need updating with it.
- The breakdown rows are currently flattened into one `lockedRows` array that loses the doingWell/watchOut/steps grouping. Restoring the grouping is a code change in the renderer, not just styling — worth doing at port time since the design depends on it.
- Any copy the design rewrites needs i18n fills across every locale in `constants/i18n`, not just English.
