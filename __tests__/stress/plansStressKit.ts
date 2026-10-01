// __tests__/stress/plansStressKit.ts
//
// Shared kit for the plans stress suite (__tests__/stress/plansStress*.test.ts): a
// seeded PRNG, a property runner that prints the failing seed plus a minimal repro,
// scenario generators, and a few INDEPENDENT calendar helpers (plain UTC arithmetic,
// deliberately not imported from utils/calendarDays so an oracle never shares code with
// the thing it checks).
//
// Time zone: NEVER pinned here. The suite is run once per zone from the shell
// (TZ=Europe/London npx jest __tests__/stress ...), and these files use the default
// jest environment so the shell's TZ reaches the Date maths.

import type { SafeToSpendInputs, SafeToSpendProfile, SafeToSpendSubscription, SafeToSpendTxn } from '../../lib/safeToSpend';
import type { ReservableGoal } from '../../lib/goalReserve';

// ── Seeded randomness ─────────────────────────────────────────────────────────

export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export class Rng {
    private next: () => number;
    constructor(public readonly seed: number) { this.next = mulberry32(seed); }
    float(lo = 0, hi = 1): number { return lo + this.next() * (hi - lo); }
    int(lo: number, hi: number): number { return lo + Math.floor(this.next() * (hi - lo + 1)); }
    chance(p: number): boolean { return this.next() < p; }
    pick<T>(items: readonly T[]): T { return items[Math.floor(this.next() * items.length)]; }
    /** A money amount in pence/cents precision. */
    money(lo: number, hi: number): number { return Math.round(this.float(lo, hi) * 100) / 100; }
}

export interface PropertyCtx {
    seed: number;
    rng: Rng;
    /** Record the smallest JSON that reproduces this scenario; printed on failure. */
    repro: (value: unknown) => void;
}

/** Fail a scenario with a message (the runner adds the seed and the repro). */
export function check(cond: unknown, message: string, detail?: unknown): asserts cond {
    if (!cond) {
        const extra = detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`;
        throw new Error(`${message}${extra}`);
    }
}

export const near = (a: number, b: number, eps = 1e-9): boolean =>
    Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Run `count` seeded scenarios. A failure rethrows with the seed and the repro so it
 * can be replayed alone: `runProperty(name, seed, 1, fn)` with that exact seed.
 */
export function runProperty(
    name: string,
    baseSeed: number,
    count: number,
    scenario: (ctx: PropertyCtx) => void,
): void {
    for (let i = 0; i < count; i++) {
        const seed = baseSeed + i;
        let repro: unknown;
        const ctx: PropertyCtx = { seed, rng: new Rng(seed), repro: v => { repro = v; } };
        try {
            scenario(ctx);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new Error(`[${name}] FAILED seed=${seed} (scenario ${i + 1}/${count}): ${message}\nREPRO: ${JSON.stringify(repro)}`);
        }
    }
}

// ── Independent calendar helpers (UTC Y/M/D arithmetic, no imports) ─────────────

/** Days-since-epoch of a calendar day (month is 1-12). */
export const ymdNumber = (y: number, m1: number, d: number): number => Math.round(Date.UTC(y, m1 - 1, d) / 86_400_000);

/** The local calendar day number of a Date, from its LOCAL Y/M/D parts. */
export const localNumber = (d: Date): number => ymdNumber(d.getFullYear(), d.getMonth() + 1, d.getDate());

/** 'YYYY-MM-DD' from a day number. */
export function keyFromNumber(n: number): string {
    const d = new Date(n * 86_400_000);
    const p = (v: number, w = 2) => String(v).padStart(w, '0');
    return `${p(d.getUTCFullYear(), 4)}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

/** A day number from 'YYYY-MM-DD' (no validation beyond the shape: oracles feed real keys). */
export function numberFromKey(key: string): number {
    const [y, m, d] = key.split('-').map(Number);
    return ymdNumber(y, m, d);
}

/** A LOCAL Date at the given local day number and wall-clock time (DST-safe: built from parts). */
export function localAt(dayNum: number, hour = 12, minute = 0): Date {
    const d = new Date(dayNum * 86_400_000);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour, minute, 0, 0);
}

// ── Scenario generation ───────────────────────────────────────────────────────

export const HOME = 'GBP';
/** 15 Aug .. 15 Dec 2026: spans the NZ / Sydney / UK / US clock changes. */
export const RANGE_START = ymdNumber(2026, 8, 15);
export const RANGE_END = ymdNumber(2026, 12, 15);

export type Cadence = 'monthly' | 'weekly' | 'biweekly';

export interface GenProfileOpts { cadence?: Cadence; budget?: number; stretch?: boolean }

export function genProfile(rng: Rng, nowNum: number, opts: GenProfileOpts = {}): SafeToSpendProfile {
    if (opts.stretch) {
        return { pay_frequency: 'irregular', monthly_income: null, monthly_budget: opts.budget ?? rng.money(0, 2000), stretch_horizon_days: rng.int(7, 40) } as SafeToSpendProfile;
    }
    const cadence = opts.cadence ?? rng.pick<Cadence>(['monthly', 'monthly', 'weekly', 'biweekly']);
    const budget = opts.budget ?? (rng.chance(0.06) ? 0 : rng.money(1, 5000));
    const base: SafeToSpendProfile = {
        monthly_budget: budget,
        monthly_income: 2000,
        pay_frequency: cadence,
        working_days_only: rng.chance(0.3),
    };
    if (cadence === 'monthly') {
        const payDay = rng.int(1, 31);
        // An anchor is optional; when present it is a real date near the next payday.
        return rng.chance(0.6)
            ? { ...base, pay_day: payDay, next_payday: keyFromNumber(nowNum + rng.int(1, 31)) }
            : { ...base, pay_day: payDay };
    }
    return { ...base, next_payday: keyFromNumber(nowNum + rng.int(-20, 30)) };
}

export function genSubscriptions(rng: Rng, nowNum: number): SafeToSpendSubscription[] {
    const n = rng.pick([0, 0, 1, 2, 3]);
    return Array.from({ length: n }, (_, i) => ({
        amount: rng.money(2, 120),
        merchant: `Sub${i}`,
        cycle: 'monthly',
        next_billing_date: keyFromNumber(nowNum + rng.int(0, 35)),
        is_active: true,
    }));
}

export function genGoals(rng: Rng, nowNum: number): ReservableGoal[] {
    const n = rng.pick([0, 0, 0, 1, 2]);
    return Array.from({ length: n }, (_, i) => ({
        id: `g${i}`, name: `Goal ${i}`, target_amount: rng.money(100, 5000), current_amount: rng.money(0, 80),
        target_date: keyFromNumber(nowNum + rng.int(20, 400)),
        priority: rng.pick(['low', 'medium', 'high'] as const), is_shared: false,
    })) as ReservableGoal[];
}

export const CATEGORIES = ['Food', 'Shopping', 'Entertainment', 'Transport', 'Groceries', 'Bills', 'Other'] as const;

/** An expense row `amount` (positive major units) at a local Date. */
export function expense(at: Date, amount: number, extra: Partial<SafeToSpendTxn> = {}): SafeToSpendTxn {
    return { amount: -amount, category: 'Food', created_at: at.toISOString(), description: 'x', ...extra };
}

/** The common input skeleton (no transactions, nothing planned). */
export function baseInputs(profile: SafeToSpendProfile, now: Date, over: Partial<SafeToSpendInputs> = {}): SafeToSpendInputs {
    return { profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: HOME, now, ...over };
}

/** Recursively freeze, so a helper that mutates its input throws in strict mode. */
export function deepFreeze<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
    }
    return value;
}
