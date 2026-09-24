// supabase/functions/_shared/drift.ts
//
// PURE, dependency-free habit-DRIFT detection (Phase 2). Given the user's learned
// per-category monthly BASELINES (from _shared/personality.ts) and their CURRENT
// calendar-month spend so far, it decides whether any category has meaningfully
// diverged from "their usual" — and writes a human message. The engine persists
// the findings; a push + an in-app card surface them.
//
// Calendar month (not pay cycle) on purpose: the baselines are learned per
// calendar month, so comparing like-for-like keeps the maths honest.
//
// Unit-tested in __tests__/drift.test.ts (same pattern as personality.test.ts).

// Inlined (NOT imported from ./personality.ts) on purpose: Deno requires the
// explicit `.ts` extension on relative imports, but that same import pulls this
// file into the jest/tsc program where `.ts` extensions are rejected. These
// shapes + filter mirror _shared/personality.ts exactly; keep them in sync.
export interface RawTxn {
    amount: number | string | null | undefined;
    category?: string | null;
    merchant?: string | null;
    created_at: string;
    type?: string | null;
    description?: string | null;
    bank_account_id?: string | null;
    exclude_from_budget?: boolean | null;
    is_one_off?: boolean | null;
}

export interface CategoryBaseline {
    category: string;
    mean_monthly: number;
    stddev_monthly: number;
    last_month_amount: number;
    sample_count: number;
    trend: 'up' | 'down' | 'flat';
    trend_pct: number;
}

const INTERNAL_TRANSFER_CATEGORIES = new Set(['Manual Stash', 'Goal']);

function isCountableSpendTxn(tx: RawTxn): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.exclude_from_budget === true || tx.is_one_off === true || tx.type === 'transfer' || tx.type === 'income') return false;
    if (tx.bank_account_id) {
        const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
        if (/\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i.test(text)) return false;
    }
    if (tx.category === 'Adjustment') return false;
    return !INTERNAL_TRANSFER_CATEGORIES.has(tx.category ?? '');
}

export type DriftDirection = 'up' | 'down';
export type DriftSeverity = 'info' | 'watch' | 'high';

export interface DriftFinding {
    category: string;
    baseline_monthly: number;
    /** current month-to-date spend extrapolated to a full month */
    projected_monthly: number;
    current_to_date: number;
    pct_change: number; // signed: + = up vs usual, - = down
    direction: DriftDirection;
    severity: DriftSeverity;
    message: string; // fully-resolved English
}

export interface DriftInput {
    baselines: CategoryBaseline[];
    /** current calendar-month spend so far, per category */
    currentByCategory: Record<string, number>;
    /**
     * How many countable spend txns landed in each category this month.
     * Used to ignore a single night out that would otherwise look like a
     * habit change when linearly projected. Omit to skip the gate (tests).
     */
    currentCountByCategory?: Record<string, number>;
    /** fraction of the current month elapsed, 0..1 */
    periodFraction: number;
    /** Calendar days still left in the month — for the student-facing copy. */
    daysRemaining?: number;
    currencySymbol?: string;
    /** Minimum |pct change| vs baseline to flag. Default 0.30 (30%). */
    minPctChange?: number;
    /** Don't project/alert before this much of the month has elapsed. Default 0.4. */
    minPeriodFraction?: number;
    /** Minimum absolute monthly change (in currency units) to be "material". Default 20. */
    minAbsolute?: number;
    /** Complete months of baseline required before we trust "usual". Default 2. */
    minSampleCount?: number;
    /** Spend events in-category this month required for an UP alert. Default 3. */
    minTxnCountUp?: number;
}

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

function money(cs: string, n: number): string {
    return `${cs}${Math.round(n).toLocaleString('en-US')}`;
}

function pctLabel(n: number): string {
    return `${Math.round(Math.abs(n))}%`;
}

function severityFor(direction: DriftDirection, absPct: number): DriftSeverity {
    if (direction === 'up') {
        if (absPct >= 0.6) return 'high';
        if (absPct >= 0.4) return 'watch';
        return 'info';
    }
    // Easing off is good news — never alarm about it.
    return absPct >= 0.5 ? 'watch' : 'info';
}

const SEVERITY_RANK: Record<DriftSeverity, number> = { high: 3, watch: 2, info: 1 };

/** Student-relevant categories surface first when severity ties. */
const STUDENT_CATEGORY_RANK: Record<string, number> = {
    Food: 6,
    Social: 5,
    Entertainment: 4,
    Transport: 3,
    Shopping: 2,
    Coffee: 1,
};

/**
 * Detect per-category drift of the CURRENT month vs the learned baseline.
 *
 * A category is only flagged when the projected month is, all at once:
 *   - past the early-month noise window (periodFraction >= minPeriodFraction),
 *   - off by >= minPctChange,
 *   - off by a material absolute amount (>= minAbsolute), AND
 *   - beyond the category's own normal month-to-month wobble (>= 1 stddev),
 * so a naturally-volatile category doesn't cry wolf every month.
 *
 * Extra student-precision gates:
 *   - at least `minSampleCount` complete months of baseline (a "usual" exists),
 *   - UP alerts need `minTxnCountUp` spend events this month (a pattern, not
 *     one textbook / one night out linearly projected across the month).
 */
export function detectDrift(input: DriftInput): DriftFinding[] {
    const cs = input.currencySymbol || '$';
    const minPct = input.minPctChange ?? 0.3;
    const minFraction = input.minPeriodFraction ?? 0.4;
    const minAbs = input.minAbsolute ?? 20;
    const minSamples = input.minSampleCount ?? 2;
    const minTxnUp = input.minTxnCountUp ?? 3;
    const frac = input.periodFraction;
    const daysLeft = input.daysRemaining;
    const counts = input.currentCountByCategory;

    // Too early in the month to project reliably.
    if (!(frac >= minFraction) || frac <= 0) return [];

    const findings: DriftFinding[] = [];
    for (const b of input.baselines) {
        const baseline = b.mean_monthly;
        if (!(baseline > 0)) continue;
        if ((b.sample_count ?? 0) < minSamples) continue;

        const toDate = input.currentByCategory[b.category] ?? 0;
        const projected = toDate / frac;
        const delta = projected - baseline;
        const absDelta = Math.abs(delta);
        const pct = delta / baseline;

        if (Math.abs(pct) < minPct) continue;
        if (absDelta < minAbs) continue;
        // Respect the category's natural volatility: require the move to exceed
        // one standard deviation of its own monthly history (when we have one).
        if (b.stddev_monthly > 0 && absDelta < b.stddev_monthly) continue;

        const direction: DriftDirection = delta > 0 ? 'up' : 'down';

        if (direction === 'up') {
            const n = counts?.[b.category];
            if (n != null && n < minTxnUp) continue;
        }

        const severity = severityFor(direction, Math.abs(pct));
        const pctText = pctLabel(pct * 100);
        const extra = Math.abs(projected - baseline);
        const daysBit = daysLeft != null && daysLeft > 0
            ? ` ${daysLeft} day${daysLeft === 1 ? '' : 's'} left.`
            : '';
        const message = direction === 'up'
            ? `${b.category} is about ${pctText} over usual — ${money(cs, extra)} extra if this pace holds (typical ${money(cs, baseline)}).${daysBit}`
            : `${b.category} is quieter than usual — about ${pctText} below, on track for ${money(cs, projected)} vs typical ${money(cs, baseline)}.`;

        findings.push({
            category: b.category,
            baseline_monthly: round2(baseline),
            projected_monthly: round2(projected),
            current_to_date: round2(toDate),
            pct_change: round2(pct),
            direction,
            severity,
            message,
        });
    }

    findings.sort((a, b) => {
        const s = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
        if (s !== 0) return s;
        const cat = (STUDENT_CATEGORY_RANK[b.category] ?? 0) - (STUDENT_CATEGORY_RANK[a.category] ?? 0);
        if (cat !== 0) return cat;
        return Math.abs(b.pct_change) - Math.abs(a.pct_change);
    });
    return findings;
}

/* ------------------------------------------------------------------ *
 * Current calendar-month helpers (UTC). The engine feeds detectDrift
 * from these.
 * ------------------------------------------------------------------ */

/** Sum countable spend in the CURRENT calendar month, per category. */
export function currentMonthSpendByCategory(txns: RawTxn[], nowIso: string): Record<string, number> {
    const now = new Date(nowIso);
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const out: Record<string, number> = {};
    for (const tx of txns) {
        if (!isCountableSpendTxn(tx)) continue;
        const d = new Date(tx.created_at);
        if (Number.isNaN(d.getTime()) || d > now) continue;
        if (d.getUTCFullYear() !== y || d.getUTCMonth() !== m) continue;
        const cat = (tx.category && tx.category.trim()) || 'Other';
        out[cat] = (out[cat] ?? 0) + Math.abs(Number(tx.amount));
    }
    return out;
}

/** Count countable spend events in the CURRENT calendar month, per category. */
export function currentMonthTxnCountByCategory(txns: RawTxn[], nowIso: string): Record<string, number> {
    const now = new Date(nowIso);
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const out: Record<string, number> = {};
    for (const tx of txns) {
        if (!isCountableSpendTxn(tx)) continue;
        const d = new Date(tx.created_at);
        if (Number.isNaN(d.getTime()) || d > now) continue;
        if (d.getUTCFullYear() !== y || d.getUTCMonth() !== m) continue;
        const cat = (tx.category && tx.category.trim()) || 'Other';
        out[cat] = (out[cat] ?? 0) + 1;
    }
    return out;
}

/** Fraction of the current calendar month elapsed (day/daysInMonth), 0..1. */
export function monthElapsedFraction(nowIso: string): number {
    const now = new Date(nowIso);
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const day = now.getUTCDate();
    return Math.min(1, Math.max(0, day / daysInMonth));
}

/** Whole days remaining in the current UTC calendar month (0 on the last day). */
export function monthDaysRemaining(nowIso: string): number {
    const now = new Date(nowIso);
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Math.max(0, daysInMonth - now.getUTCDate());
}

/** Stable key so we alert at most once per (category, month). */
export function driftPeriodKey(nowIso: string): string {
    const now = new Date(nowIso);
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}
