# Swipe onboarding — visual polish (5 Oct 2026)

Visual-only polish on top of `codex/swipe-onboarding-default`. The changes are uncommitted in this worktree. Gesture thresholds, commit/fling logic, flow state, copy and accessibility labels are unchanged, and no new strings were added.

Files: `components/onboarding/plan/screens/SwipeV3Screens.tsx`, `components/onboarding/plan/ui/SwipeDeck.tsx`, `components/onboarding/plan/ui/HabitIllustration.tsx`.

## What changed
- **All swipe screens:** the hard-edged ambient ellipse is replaced by a soft SVG radial glow.
- **Intro:**
  - The front card shows the real first question and its illustration. Previously it showed a hardcoded "Do you eat out?".
  - The side cards show the groceries and transport illustrations instead of grey placeholder lines.
  - The fan has a fixed height, and the fan and title are centred together.
  - The loop now swings right (YES stamp and green edge), then left (NO stamp).
- **Cards:**
  - The header is one row: the progress bar plus "n of 6". The "6 quick questions." eyebrow is removed.
  - The hint shows on card 1 only. Its space is kept on later cards, so the Yes/No buttons don't move between cards.
  - Removed: the grab-handle lip, the crooked back slab, `skewY` on drag, and the orbit, spark and dot decorations.
  - The back stack is two clean cards. The illustration sits on a soft warm radial glow instead of a dark disc.
  - Yes/No are equal-weight 58pt buttons. The deck and buttons are centred in the space below the header.

## Checks
- `npx tsc --noEmit -p .`: exit 0.
- Jest, 6 suites (planSwipeFlow, onboardingSwipeI18n, swipeV3, swipeCards, swipeOnboardingFlag, onboardingFlowVersion): 688 tests, exit 0.
- ESLint on the 3 files: exit 0.
- `package.json` is unchanged.
- Codex adversarial review: **approve**, no material findings.

## Evidence
All evidence is from the simulator "Stash Swipe v3 QA" (iPhone 17 Pro, iOS 26.4), running the dev build against Metro 8082.

- Before: [intro](before-intro.png), [card](before-card.png)
- After:
  - [intro](after-intro.png)
  - [intro YES swing](after-intro-yes.png), [intro NO swing](after-intro-no.png)
  - [animation recording](after-intro-motion.mp4) (taken before the halo tweak)
  - [card 1](after-card.png), [card 2](after-card-2.png)

## Not verified
- Real finger swipes. The automation's drags act as taps, so the Yes/No buttons were used instead.
- Reduce Motion, the largest Dynamic Type sizes, RTL (Arabic) and Android were not checked by eye.
- Nothing was committed, built or published.
