// A seeded random source and a clock you can set, so the director replays the same way
// in tests, in the playground and after a bug report (one seed, one timeline).

export interface Rng {
    /** 0 ≤ x < 1. */
    next(): number;
    /** Between a and b. */
    range(a: number, b: number): number;
    /** The current internal state, so a run can be saved and resumed. */
    state(): number;
}

/** mulberry32: tiny, fast, good enough for picking animations. */
export function createRng(seed: number): Rng {
    let a = (Number.isFinite(seed) ? Math.trunc(seed) : 1) >>> 0;
    const next = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return { next, range: (lo, hi) => lo + next() * (hi - lo), state: () => a };
}

export interface Clock {
    /** ms since epoch. */
    now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

/** A clock the playground and the tests move by hand. */
export function manualClock(start: number): Clock & { set(ms: number): void; advance(ms: number): void } {
    let t = start;
    return { now: () => t, set: (ms) => { t = ms; }, advance: (ms) => { t += ms; } };
}

/** A stable seed for a string (an account id), FNV-1a. */
export function seedOf(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
}
