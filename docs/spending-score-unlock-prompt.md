# Stash AI — Spending Score: Locked vs Pro Breakdown (Claude Design prompt)

Supersedes **Part 2** of `docs/spending-score-prompt.md`. That prompt was written before the screen
existed; this one is written against what actually shipped (see screenshots in the branch
`feat/onboarding-v4-claude-ui`, step 8 of 8, `statement_scan` finale).

How to use:

1. New Claude Design session, or reuse the "Stash AI Screens" project.
2. Paste the block below. It asks for the **free/locked** state first and the **Pro/unlocked** state
   second — take the locked one to a decision before letting it draw Pro, because Pro has to look
   like the promise the locked state made.
3. Export `.dc.html`, bring back here: *"port the score finale into the statement_scan success state"*.

---

```
You are redesigning the highest-stakes screen in Stash AI — a premium dark-mode
personal-finance app (React Native / Expo Fabric, iOS, live on the App Store).

CONTEXT. A brand-new user has just uploaded a bank statement as the last step of
onboarding (step 8 of 8). We parsed it and computed their SPENDING SCORE. This
screen is simultaneously the emotional payoff of onboarding AND our single best
conversion moment. The score is FREE. The full breakdown that explains it is Pro.

WHAT SHIPS TODAY — this is what you are replacing, described honestly:
  · Header: back chevron, full emerald progress bar, "Step 8 of 8".
  · Title "Get your Spending Score", subtitle "Upload a recent bank statement
    (PDF or CSV) and see how you're really spending. Free during setup."
    — note this subtitle still describes the UPLOAD, not the result. It is stale
    the moment the score appears.
  · A card with a large emerald ring, the numeral 90, the label SPENDING SCORE,
    the grade word "Excellent", and a meta line "1 subscriptions · ~£90/mo"
    (yes, "1 subscriptions" — the pluralisation is broken).
  · A card "WHAT WENT INTO IT" with a FREE pill and three pillar rows —
    Savings rate (100% kept · target 20%), Spending balance (wants 0% of spend),
    Subscriptions (1 · no duplicates) — each a label, a right-aligned monospace
    detail, and a full-width progress bar under it.
  · An emerald-tinted callout with a lightbulb: one real insight sentence.
  · A "DOING WELL" section header with exactly one checked row.
  · "Your full breakdown" — then FIVE identical 56px grey rounded bars, each with
    a centred 🔒 EMOJI. Then the line "What you do well, what to watch, and your
    next 3 moves — 5 personalised insights." Then an amber outlined button
    "Unlock my full breakdown", then the emerald "Finish setup" button.

THE PROBLEMS, so you design against the right ones:
  1. Five identical grey bars read as "content failed to load", not "content is
     waiting for you". Nobody has ever wanted to buy a grey bar.
  2. A 🔒 emoji repeated five times is the cheapest possible signal, and it's an
     emoji in an app whose entire icon system is Lucide.
  3. The free content above the lock is generous and good — pillars, a real
     insight, a real "doing well" row — but it is laid out as a stack of
     equal-weight cards, so nothing tells the user "you have already been given
     something real". The generosity isn't cashed in.
  4. The two buttons at the bottom compete: an amber outlined "Unlock" directly
     above an emerald filled "Finish setup". Neither reads as the obvious path,
     and the user has to resolve our business model at the exact moment they
     should be feeling good about their score.
  5. The score at 90 with "100% kept" and "wants 0% of spend" is a thin-data
     artefact — a one-month statement with no wants. A perfect-looking score we
     can't stand behind is a trust problem, not a copy problem. Design a way for
     the screen to say how much it actually knows.

═══════════════════════════════════════════════════════════════════
BRAND SYSTEM — exact values, do not improvise
═══════════════════════════════════════════════════════════════════
  screen canvas   #0b1220      card #121b2c      accent panel #101b2a
  hairline        rgba(148,163,184,0.10)
  subtle fill     rgba(148,163,184,0.07)      track rgba(148,163,184,0.12)
  emerald         deep #0ea472 · base #10b981 · light #34d399
                  wash rgba(16,185,129,0.07) · strong rgba(16,185,129,0.12)
  amber           #f59e0b / #fbbf24     ← Pro / premium, and ONLY that
  red             #ef4444               ← destructive + error only
  text            primary #f2f0ea · secondary #8493a8 · muted #7c8aa0
  type            Inter everywhere. The score numeral, all money and all
                  right-aligned metric values in JetBrains Mono 700 (tabular).
  radii           14 buttons/inputs · 16–20 hero panels · full for pills
  icons           Lucide, 1.5px stroke. NEVER emoji.
  spacing         8pt scale; prefer 24/32 between groups over 12/16.

═══════════════════════════════════════════════════════════════════
THE REAL DATA — design to these shapes and these lengths
═══════════════════════════════════════════════════════════════════
The score is deterministic arithmetic over the parsed statement (no LLM), so
every string below is real, personalised content — not lorem ipsum.

score          integer, clamped 5–98. Never 0, never 100.
grade word     Excellent / Solid / Needs attention / At risk
meta line      "{n} subscriptions · ~£{amount}/mo"   ← fix the pluralisation
pillars        three, each 0–100, shown as label + detail + bar:
                 Savings rate       weight 40  (NULL if income unknown)
                 Spending balance   weight 35
                 Subscriptions      weight 25
               a NULL pillar redistributes its weight — so the screen must be
               able to show TWO pillars, or one, without looking broken.
hero insight   one sentence, e.g. "Your average monthly spending on 'Wants' is
               £1039.86, significantly exceeding the suggested 30% budget of
               £660."
breakdown      up to 9 rows in three semantic groups, longest-first. REAL
               examples — these are long, design for them:
  DOING WELL   "You keep 22% of your income — genuinely strong."
               "Subscriptions are under control at £48/mo."
               "Transport is well inside a healthy range at £90/mo."
  WATCH OUT    "You're spending everything that comes in — there's no buffer yet."
               "7 subscriptions cost £131/mo — 14% of your income."
               "2 duplicate subscriptions detected — you may be paying twice for
                the same thing."
  NEXT STEPS   "Cancel the duplicate subscriptions below — instant monthly saving."
               "Trim Food toward its new budget — that alone frees ~£240/mo."
               "Automate a small transfer to savings right after payday, before
                spending starts."
takeout hook   one personalised upgrade sentence referencing the biggest saving
               we found. This is the sentence that does the selling.

═══════════════════════════════════════════════════════════════════
PART 1 — THE FREE (LOCKED) SCREEN.  Deliver this first, then STOP.
═══════════════════════════════════════════════════════════════════
Redesign the whole screen as a free user sees it, top to bottom. The score, the
pillars, the insight and one breakdown row stay free — that generosity is the
strategy, so make the design SAY it.

Solve these five, explicitly:

A. THE GIVE-AWAY. Right now one free "Doing well" row sits above the lock with no
   framing. Make it unmistakable that the user has already been handed something
   true about their own money — a person who reads one true sentence about
   themselves believes the other eight exist. Choose which row we give away and
   argue for it (I lean towards giving away a WATCH OUT row instead of a
   compliment: it's more useful, more surprising, and it proves we'll tell them
   things they don't want to hear).

B. THE LOCKED ROWS. Replace the five identical grey bars with rows that carry
   SHAPE — varying widths, the group colour, the group icon, the row structure,
   a hint of line count. A locked row should look like a sentence you can almost
   read, not a skeleton loader. Group headers ("Watch out", "Next steps") should
   be legible even when their rows are not: telling the user the CATEGORIES of
   what's hidden is more persuasive than hiding the categories too.
   If a lock mark appears at all it appears ONCE, as a Lucide mark, at the
   boundary between free and locked — not per row.

C. THE OBSCURING TECHNIQUE. It must survive React Native: no live backdrop blur
   over live text (see porting constraints). It has to work as a flat or
   two-stop-gradient overlay, a pre-rendered asset, or a text-substitution
   treatment (redaction blocks, character-shaped bars, progressive fade down the
   list). Pick one, and show it at the top of the locked list and at the bottom
   where it meets the CTA.

D. THE TWO BUTTONS. "Unlock my full breakdown" (amber, Pro) and "Finish setup"
   (emerald, primary path) currently fight. Resolve the hierarchy so that:
     · a user who wants Pro finds it immediately;
     · a user who does not can leave in one tap and feel fine about it;
     · nothing about leaving looks like failure or an incomplete task.
   Show both in one frame and prove the hierarchy works. If you think the unlock
   should not be a button at the bottom at all — if it belongs at the boundary,
   or attached to the locked list itself — make that case.

E. CONFIDENCE / THIN DATA. Add an honest signal of how much statement we
   actually read (e.g. "Based on 1 month · 214 transactions") and design the
   frame where we have too little to be sure. A score of 90 built on three weeks
   of one account should not present identically to one built on six months.

Frames to deliver for PART 1, all 390×844:
  1a  score 84 "Excellent" — happy path, full three pillars
  1b  score 62 "Solid" — the most common case
  1c  score 31 "At risk" — the delicate one. This is a brand-new user who just
      handed us their bank statement; it must feel supportive, never damning.
      Decide whether a low score should render RED at all and justify it.
  1d  one pillar NULL (income unknown) — two bars, plus the one-tap way to fix it
  1e  thin-data / low-confidence variant
  1f  the fold: mark exactly what is visible on a 390×844 screen before any
      scroll. That framing is what sells the unlock, so I want it drawn.
  1g  the locked block at its worst case — longest German strings (~35% longer),
      three groups, nine rows

Give me TWO directions for the locked block, not one:
  Direction A — "one free, rest veiled": maximum honesty, the given-away row
    does the persuading.
  Direction B — your own: partial reveal, redaction, progressive fade,
    count-based tease, or something better.
Argue for one.

STOP HERE. Wait for my feedback before Part 2.

═══════════════════════════════════════════════════════════════════
PART 2 — THE PRO (UNLOCKED) SCREEN
═══════════════════════════════════════════════════════════════════
Now the same screen for a Pro user, and the transition between them.

2a. UNLOCKED breakdown — up to 9 rows in three groups: Doing well / Watch out /
    Next steps. Give the groups genuinely different treatment so they scan as
    three different kinds of information: something you did right (emerald),
    something to look at (amber), something to DO (the one place a small inline
    action affordance can live — "Cancel the duplicate subscriptions" should be
    tappable one day, so leave room for it). Rows are 1–3 lines; the icon aligns
    to the FIRST LINE, never centres to the block. Design the group headers, the
    row rhythm, and what separates groups — hairline, spacing alone, or a card
    per group.

2b. What Pro adds ABOVE the breakdown, if anything. The free screen already
    shows the score, the pillars and one insight. If Pro's only difference is
    "eight more rows", the upgrade is thin. Propose what else Pro earns here —
    deeper pillar detail, category-level numbers, a comparison over time, the
    ability to ask Solon (our AI assistant) about the score — and design it. Say
    plainly if you think the current split is too thin to sell.

2c. The moment of unlocking. A user who buys Pro comes straight back to this
    screen. Design that arrival: what changes, what animates in, and how we mark
    that they now have the thing. One beat, no confetti.

2d. The paywall sheet's first frame as reached from here — just enough that the
    jump from locked breakdown to paywall doesn't feel like falling off a cliff.
    Carry the score and the takeout hook into it.

2e. The FREE→PRO diff sheet: the two screens side by side, annotated, so I can
    see exactly which elements are gated. This is the artefact I'll implement
    the gating logic from.

═══════════════════════════════════════════════════════════════════
REUSE — this design has a second home
═══════════════════════════════════════════════════════════════════
The same score + three-group breakdown also renders after a statement scan
inside the main app ("Money Scan"), for an already-Pro user, full height, no
onboarding chrome, no "Finish setup" footer. So design the score block, the
pillar card and the breakdown groups as COMPONENTS with stated padding, and show
them composed in that plain full-height context too — not as a one-off.

═══════════════════════════════════════════════════════════════════
DELIVERABLE FORMAT
═══════════════════════════════════════════════════════════════════
· One `.dc.html` per part, every frame on one scrollable sheet, each in a
  390×844 iPhone frame, labelled (`1c_score_at_risk`, `1g_locked_de`,
  `2a_unlocked`, …).
· Safe areas: 59pt top, 34pt bottom. The footer sits above the bottom inset.
· Use the copy above VERBATIM. Where you rewrite it, show the rewrite and flag
  it in a separate list — every string ships in 8 locales, so I need to know
  exactly what changed.
· End with a literal spec block: every hex, every spacing value, font
  size/weight/family per text role, radii, per-component padding, and the exact
  geometry of the locked-row treatment. I port from that block, so it must be
  complete.
· List anything you changed from this brief and why. I want the argument, not a
  silent edit.

═══════════════════════════════════════════════════════════════════
PORTING CONSTRAINTS — React Native Fabric, non-negotiable
═══════════════════════════════════════════════════════════════════
· Flexbox only. No CSS Grid, no position:sticky, no calc(), no :has().
· NO backdrop-filter and no animated filter — they do not exist in RN. A "blur"
  must be a static pre-blurred asset, a flat/gradient translucent overlay, or a
  real native blur view (expo-blur: good on iOS, weaker on Android). If your
  locked state depends on a live blur of live text, it cannot ship.
· Border radius and border width uniform per element — no per-corner radii, no
  per-side borders (iOS Fabric renders them inconsistently).
· One soft shadow max per element; never rely on shadow to separate surfaces —
  use the hairline.
· Rings and arcs are fine (react-native-svg is already in use). Text gradients,
  text-shadow, and letter-spacing below -0.5px are not.
· Linear gradients: two stops, one axis (expo-linear-gradient).
· Assume a ~2pt font-metric mismatch; nothing may break if a line wraps one
  line taller.

Start with PART 1. Before you draw anything, tell me in words which row you'd
give away for free and why, and which of the two locked directions you expect
to win.
```

---

## Notes for the port

- Frames land in the `statement_scan` success state of `components/onboarding/OnboardingFlow.tsx`,
  and the mirrored render in `components/BankImportScreen.tsx`.
- The locked rows are currently a flattened `lockedRows` array that discards the
  doingWell / watchOut / steps grouping. Direction A and B both need that grouping restored —
  that's a renderer change, not styling, so do it at port time.
- The band scale is still split across three sources (`defaultScoreColor()` in
  `components/ScoreRing.tsx`, `scoreGrade()` in `lib/onboardingSteps.ts`, `band` in
  `lib/statementScore.ts`). Whatever colour/word mapping comes back should collapse all three.
- "1 subscriptions" is a real pluralisation bug in the meta line — fix regardless of the redesign.
- Any copy the design rewrites needs i18n fills across every locale in `constants/i18n`.
