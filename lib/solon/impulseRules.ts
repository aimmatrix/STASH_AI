/**
 * Pure Solon impulse heuristics (no I/O). Used by pre-check hook, reactive scan,
 * and unit tests.
 */

export type SolonSeverity = 'caution' | 'warn' | 'critical';

export interface OutflowTxnLike {
    createdAt: Date;
    category: string;
    /** Negative for spending, matching `transactions.amount` */
    amount: number;
}

/** R1 — fraction of daily safe-to-spend that triggers a flag. */
export const RULE_AMOUNT_FRACTION = 0.3;

/** Same-category velocity: minimum count inside a rolling 24h window. */
export const RULE_VELOCITY_24H_COUNT = 3;

const MS_DAY = 24 * 60 * 60 * 1000;

function normCategory(c: string): string {
    return c.trim() || 'Other';
}

/**
 * Count outflows in `history` that match `category`, fall in
 * (referenceTime - 24h, referenceTime], and are strictly spending (amount &lt; 0).
 * Does not include a hypothetical pending spend — callers add +1 for pre-check.
 */
export function countSameCategoryOutflowsIn24hWindow(
    category: string,
    referenceTime: Date,
    history: readonly OutflowTxnLike[],
): number {
    const cat = normCategory(category);
    const end = referenceTime.getTime();
    const start = end - MS_DAY;
    let n = 0;
    for (const t of history) {
        if (normCategory(t.category) !== cat) continue;
        if (t.amount >= 0) continue;
        const ts = t.createdAt.getTime();
        if (ts > start && ts <= end) n += 1;
    }
    return n;
}

export function isSinglePurchaseOverSafeFraction(
    purchaseAmount: number,
    safeToSpendToday: number,
    fraction: number = RULE_AMOUNT_FRACTION,
): boolean {
    if (purchaseAmount <= 0) return false;
    // Already at/past today's budget: ANY further spend is >100% of what's
    // left — the highest-risk moment, not a reason to disable the rule.
    if (safeToSpendToday <= 0) return true;
    return purchaseAmount > safeToSpendToday * fraction;
}

export function purchaseFractionOfSafe(
    purchaseAmount: number,
    safeToSpendToday: number,
): number {
    if (safeToSpendToday <= 0) return Infinity;
    return purchaseAmount / safeToSpendToday;
}

export function severityForAmountRatio(ratio: number): SolonSeverity {
    if (ratio >= 0.6) return 'critical';
    if (ratio >= 0.45) return 'warn';
    return 'caution';
}

export function severityForVelocity(countWithPending: number): SolonSeverity {
    if (countWithPending >= 5) return 'critical';
    if (countWithPending >= 4) return 'warn';
    return 'caution';
}

function mergeSeverity(a: SolonSeverity, b: SolonSeverity): SolonSeverity {
    const rank: Record<SolonSeverity, number> = { caution: 0, warn: 1, critical: 2 };
    return rank[a] >= rank[b] ? a : b;
}

export interface PreSpendInput {
    safeToSpendToday: number;
    /** Recent outflows (e.g. last 7 days). Used for 24h velocity. */
    recentOutflows: readonly OutflowTxnLike[];
    /** Defaults to `new Date()`. */
    now?: Date;
}

export interface PreSpendResult {
    shouldFlag: boolean;
    reason: string;
    severity: SolonSeverity;
}

/**
 * Evaluate a proposed spend before commit. Treats `amount` as a positive number
 * (absolute spend). Counts velocity including this purchase as an extra same-category
 * outflow at `now`.
 */
export function evaluatePreSpendRules(
    amount: number,
    category: string,
    input: PreSpendInput,
): PreSpendResult {
    const now = input.now ?? new Date();
    const safe = input.safeToSpendToday;
    const cat = normCategory(category);

    const historyCount = countSameCategoryOutflowsIn24hWindow(cat, now, input.recentOutflows);
    const velocityCountWithPending = historyCount + 1;

    const amountTrips =
        isSinglePurchaseOverSafeFraction(amount, safe, RULE_AMOUNT_FRACTION);
    const amountRatio = purchaseFractionOfSafe(amount, safe);

    const velocityTrips = velocityCountWithPending >= RULE_VELOCITY_24H_COUNT;

    if (!amountTrips && !velocityTrips) {
        return { shouldFlag: false, reason: '', severity: 'caution' };
    }

    const amountReason = amountTrips
        ? (Number.isFinite(amountRatio)
            ? `That is ${Math.round(amountRatio * 100)}% of what you can safely spend today — big for one tap.`
            : `You're already past what you can safely spend today — this digs the hole deeper.`)
        : '';
    const velocityReason = velocityTrips
        ? `This would be your ${ordinal(velocityCountWithPending)} ${cat.toLowerCase()} spend in 24 hours.`
        : '';

    let severity: SolonSeverity = 'caution';
    if (amountTrips) severity = mergeSeverity(severity, severityForAmountRatio(amountRatio));
    if (velocityTrips) severity = mergeSeverity(severity, severityForVelocity(velocityCountWithPending));
    if (amountTrips && velocityTrips) severity = 'critical';

    const reason = [amountReason, velocityReason].filter(Boolean).join(' ');

    return {
        shouldFlag: true,
        reason,
        severity,
    };
}

/**
 * Reactive evaluation for an already-recorded outflow txn (amount positive = abs outflow).
 */
export interface ReactiveTxnInput {
    transactionId: string;
    absAmount: number;
    category: string;
    createdAt: Date;
    safeToSpendThatDay: number;
    /** All outflows in the lookback window (including this txn). */
    windowOutflows: readonly OutflowTxnLike[];
}

export interface ReactiveRuleHit {
    ruleCode: 'velocity_24h' | 'amount_vs_safe';
    severity: SolonSeverity;
    reason: string;
}

export function evaluateReactiveTxn(input: ReactiveTxnInput): ReactiveRuleHit[] {
    const hits: ReactiveRuleHit[] = [];
    const cat = normCategory(input.category);
    const t = input.createdAt;

    const velCount = countSameCategoryOutflowsIn24hWindow(cat, t, input.windowOutflows);
    if (velCount >= RULE_VELOCITY_24H_COUNT) {
        const sev =
            velCount >= 5 ? 'critical'
            : velCount >= 4 ? 'warn'
            : 'caution';
        hits.push({
            ruleCode: 'velocity_24h',
            severity: sev,
            reason: `${ordinal(velCount)} ${cat.toLowerCase()} purchases inside 24 hours — pattern looks impulsive.`,
        });
    }

    if (isSinglePurchaseOverSafeFraction(input.absAmount, input.safeToSpendThatDay)) {
        const r = purchaseFractionOfSafe(input.absAmount, input.safeToSpendThatDay);
        hits.push({
            ruleCode: 'amount_vs_safe',
            severity: severityForAmountRatio(r),
            reason: Number.isFinite(r)
                ? `This one purchase is ${Math.round(r * 100)}% of your safe-to-spend for that day — worth naming why it matters before you move on.`
                : `This landed after your safe-to-spend for that day was already gone — worth naming why it mattered.`,
        });
    }

    return hits;
}

function ordinal(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
