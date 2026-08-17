// lib/motion.ts
//
// Shared spring vocabulary for the app's animations.
//
// Before this existed, six components hand-rolled `withSpring` with five
// different damping values and four different stiffnesses, so two cards that
// were meant to feel identical didn't. These five presets are the whole
// vocabulary — reach for one by name instead of inventing numbers.
//
// The values are ported from Amicro (MIT, framer-motion). They transfer
// verbatim because framer-motion and Reanimated solve the same damped
// harmonic oscillator in the same units: only their *defaults* differ
// (Reanimated 4 ships mass:4/damping:120/stiffness:900, framer ships
// roughly mass:1/damping:10/stiffness:100). Nothing is rescaled below.

import type { WithSpringConfig } from 'react-native-reanimated';

/**
 * Spring presets, ordered slowest to fastest.
 *
 * The comment on each is its damping ratio (ζ) and natural frequency — ζ<1
 * overshoots and settles back, ζ=1 is critically damped, ζ>1 never overshoots.
 * Worth reading before picking: `gentle` is bouncier than `smooth` despite the
 * name. It is gentle in *speed*, not in overshoot.
 */
export const SPRING = {
    /** ζ 0.64 · 1.7Hz — slow and loose. Ambient motion, nothing the eye tracks. */
    gentle: { stiffness: 120, damping: 14, mass: 1 },
    /** ζ 0.81 · 2.4Hz — the default. Settles cleanly with a hint of overshoot. */
    smooth: { stiffness: 220, damping: 24, mass: 1 },
    /** ζ 0.43 · 2.8Hz — deliberately springy. Celebrations and rewards only. */
    bouncy: { stiffness: 300, damping: 15, mass: 1 },
    /** ζ 0.78 · 3.6Hz — fast with a small kick. Direct responses to a tap. */
    snappy: { stiffness: 400, damping: 28, mass: 0.8 },
    /** ζ 1.27 · 5.0Hz — overdamped, never overshoots. Money figures and counters. */
    stiff: { stiffness: 500, damping: 40, mass: 0.5 },
} as const satisfies Record<string, WithSpringConfig>;

export type SpringName = keyof typeof SPRING;

interface StaggerOptions {
    /** Delay before the first item, in ms. */
    baseDelay?: number;
    /** Gap between consecutive items, in ms. */
    step?: number;
    /** Which item leads; the rest follow outward from it. */
    from?: 'first' | 'last' | 'center' | number;
}

/**
 * Per-index delays for a list that should animate in as a wave rather than
 * all at once.
 *
 * Returns **milliseconds**, because that is what Reanimated's `.delay()` and
 * `withDelay()` take — the framer-motion original returned seconds, which is
 * a silent 1000x bug if ported without converting.
 *
 *     const delays = staggerDelays(rows.length);
 *     <Animated.View entering={FadeInDown.delay(delays[i]).springify()} />
 *
 * Pure and cheap, so there is no hook wrapper — call it during render, or
 * inside `useMemo` if the list is long enough to matter.
 */
export function staggerDelays(count: number, options: StaggerOptions = {}): number[] {
    const { baseDelay = 0, step = 50, from = 'first' } = options;

    // Distance is measured in list positions from whichever item leads, so
    // 'center' fans out symmetrically and a number leads from that index.
    const origin =
        from === 'first' ? 0
            : from === 'last' ? count - 1
                : from === 'center' ? (count - 1) / 2
                    : from;

    return Array.from({ length: count }, (_, i) => baseDelay + Math.abs(i - origin) * step);
}
