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
    /**
     * Today's runway number, when the user has an active lump-sum runway
     * (lib/runway.ts). Omit/null when they don't.
     *
     * A runway is a HARDER constraint than the budget-derived safe-to-spend: it
     * is money that physically has to reach a date, with nothing arriving in
     * between. So the rules run against the TIGHTER of the two — otherwise a
     * generous budget figure would wave through a purchase that eats two days
     * of a stretch. Passing 0 is meaningful (the runway is exhausted) and is
     * NOT treated as "absent".
     */
    runwaySafeToSpendToday?: number | null;
    /**
     * The user's nearest HIGH-priority event, when they have one.
     *
     * An event is a fixed date with a fixed bill attached: the festival is on
     * the 22nd whether the money is there or not. So a purchase that eats a
     * chunk of the weekly gap is worth naming even when it clears the
     * safe-to-spend test — that test only knows about today, and the event is
     * the thing the user will actually mind missing.
     *
     * HIGH only, by the same logic as the deadline-risk card: interrupting for
     * an event the user marked medium or low is the nagging that priority
     * exists to prevent.
     */
    nearestHighEvent?: NearbyEvent | null;
}

/** The bit of an upcoming event the impulse rules need. See lib/goalEvents.ts. */
export interface NearbyEvent {
    name: string;
    /** Whole days until the event; 0 = today. */
    daysAway: number;
    /** What it needs per week from today to land funded. 0 when already funded. */
    perWeek: number;
    /** Money still to find before the day. */
    remaining: number;
}

/**
 * Fraction of an event's weekly gap that a single purchase has to reach before
 * it is worth mentioning. Below half a week's saving it's noise.
 */
export const RULE_EVENT_WEEK_FRACTION = 0.5;

/** Events further out than this aren't urgent enough to weigh a purchase against. */
export const RULE_EVENT_HORIZON_DAYS = 56; // 8 weeks — same band as HIGH-by-default.

/**
 * Does this purchase meaningfully eat into a near, underfunded HIGH event?
 * Pure and exported so the threshold is testable without the rest of the rules.
 */
export function purchaseHurtsEvent(
    amount: number,
    event: NearbyEvent | null | undefined,
): boolean {
    if (!event || amount <= 0) return false;
    if (event.remaining <= 0) return false;                    // already funded
    if (event.daysAway < 0 || event.daysAway > RULE_EVENT_HORIZON_DAYS) return false;
    if (event.perWeek <= 0) return false;
    return amount >= event.perWeek * RULE_EVENT_WEEK_FRACTION;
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
    // The binding constraint — see runwaySafeToSpendToday above.
    const runwaySafe = input.runwaySafeToSpendToday;
    const safe = runwaySafe != null && Number.isFinite(runwaySafe)
        ? Math.min(input.safeToSpendToday, runwaySafe)
        : input.safeToSpendToday;
    const cat = normCategory(category);

    const historyCount = countSameCategoryOutflowsIn24hWindow(cat, now, input.recentOutflows);
    const velocityCountWithPending = historyCount + 1;

    const amountTrips =
        isSinglePurchaseOverSafeFraction(amount, safe, RULE_AMOUNT_FRACTION);
    const amountRatio = purchaseFractionOfSafe(amount, safe);

    const velocityTrips = velocityCountWithPending >= RULE_VELOCITY_24H_COUNT;
    const eventTrips = purchaseHurtsEvent(amount, input.nearestHighEvent);

    if (!amountTrips && !velocityTrips && !eventTrips) {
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

    // Stated as weeks of the event, not as a percentage — "two weeks of Reading
    // Fest" is a cost the user can actually picture.
    const event = input.nearestHighEvent;
    const eventReason = eventTrips && event
        ? `${event.name} is ${event.daysAway === 0 ? 'today' : `in ${event.daysAway} days`} and still needs ${formatWeeksOfEvent(amount, event.perWeek)} — this is that money.`
        : '';

    let severity: SolonSeverity = 'caution';
    if (amountTrips) severity = mergeSeverity(severity, severityForAmountRatio(amountRatio));
    if (velocityTrips) severity = mergeSeverity(severity, severityForVelocity(velocityCountWithPending));
    // An event on its own is a nudge, never a klaxon — the money is still the
    // user's to spend, they just deserve to know what it's earmarked against.
    if (eventTrips) severity = mergeSeverity(severity, 'caution');
    if (amountTrips && velocityTrips) severity = 'critical';

    const reason = [amountReason, velocityReason, eventReason].filter(Boolean).join(' ');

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

/** "a week's saving" / "2 weeks' saving" — the purchase priced in event-weeks. */
function formatWeeksOfEvent(amount: number, perWeek: number): string {
    const weeks = Math.round(amount / perWeek);
    if (weeks <= 1) return "about a week's saving";
    return `about ${weeks} weeks' saving`;
}

function ordinal(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
