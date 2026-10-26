// components/onboarding/plan/ui/motion.ts
//
// The timing vocabulary of the onboarding and Stash Pro access journey: one
// file, so a 240ms rise on one screen and a 240ms rise on the next cannot drift
// apart. (The app-wide spring presets live in lib/motion.ts; these are the
// journey's own, taken from the 25 Oct visual design benchmark.)
//
// Rules the numbers sit under:
//  · Reduce Motion means "start and stay at the final state", never a shorter
//    animation. Check useReducedMotion before using any of these.
//  · Nothing here may scale or shadow an ancestor of a TextInput (the iOS
//    Fabric keyboard-drop regression). Opacity and translate only on those.
//  · The whole reveal of a screen stays inside 420ms (DRAW_MS is the longest
//    single beat).

import { Easing } from 'react-native-reanimated';

/** The journey's one easing curve: quick off the mark, long soft landing. */
export const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

/** A block fading up into place (Rise). */
export const RISE_MS = 240;
/** Gap between one block and the next, down the screen (Rise stagger). */
export const STAGGER_MS = 60;
/** The one hero number settling into place (opacity plus a 12px lift). */
export const SETTLE_MS = 320;
/** One segment of the plan bar growing. Segments stagger; the whole bar <= 420ms. */
export const BAR_MS = 220;
/** A check or ring being drawn (DrawnCheck, progress rings). */
export const DRAW_MS = 420;

/**
 * A chosen thing popping into place (the selected day, the check's ring).
 * Spread into `withSpring(1, POP)`. Slightly under-damped: a hint of overshoot,
 * settled in about 180ms.
 */
export const POP = { damping: 14, stiffness: 240, mass: 0.7 } as const;

/** Press feedback: quick in so it feels instant, slower out so it does not flicker. */
export const PRESS_IN_MS = 80;
export const PRESS_OUT_MS = 160;
