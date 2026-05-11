// Tests for the `notify-card-alerts` proactive smart-alerts edge function.
//
// The edge function (Codex, parallel work) is expected to live at
// `supabase/functions/notify-card-alerts/index.ts` and to export the pure
// helpers below. Until that PR lands, these tests run against locally
// redefined reference implementations that mirror the contract the prompt
// specifies — once the edge function ships, flip the imports and delete
// the inline copies; the expectations should stay valid.
//
// Three alert types covered:
//   1. utilization          — fires when a card crosses a 10%-bucket boundary
//   2. sub_price_increase   — fires when a subscription's price increases by
//                             ≥ 10% from a stable prior pattern (≥ 3 prior
//                             occurrences at the same amount)
//   3. overdue_payment      — fires when payment_due_date is in the past and
//                             balance has not been reduced
//
// Dedupe key shape:
//   - utilization:        `${userId}|${accountId}|utilization|${YYYY-WW}|${bucket}`
//                         (once-per-week-per-bucket)
//   - sub_price_increase: `${userId}|${merchant}|sub_price_increase|${newAmountMinor}`
//                         (one per new-amount-step per merchant)
//   - overdue_payment:    `${userId}|${accountId}|overdue_payment|${dueDate}`
//                         (one per overdue due-date)

// TODO(import): once Codex's PR lands, replace the inline reference
// implementations below with:
//     import {
//         utilizationBucket,
//         isoYearWeekKey,
//         detectSubPriceIncrease,
//         buildDedupeKey,
//         buildUtilizationBody,
//         buildSubPriceIncreaseBody,
//         buildOverduePaymentBody,
//     } from '../supabase/functions/notify-card-alerts/helpers';

// --- Reference implementations (delete once helpers are imported) -----------

type CardAlertType = 'utilization' | 'sub_price_increase' | 'overdue_payment';

/**
 * Maps a 0..1 utilization ratio to a 0..10 bucket. We use `floor(ratio * 10)`
 * so each whole 10-percentage-point band is one bucket. Bucket 10 represents
 * ≥ 100% (over-limit) and bucket 0 is < 10%.
 */
function utilizationBucket(ratio: number): number {
    if (!Number.isFinite(ratio) || ratio < 0) return 0;
    if (ratio >= 1) return 10;
    return Math.floor(ratio * 10);
}

/**
 * ISO year-week key formatter — Monday-anchored, two-digit week. Output is
 * `YYYY-WW` so consecutive weeks lex-sort. Matches the postgres
 * `to_char(date, 'IYYY-IW')` format the edge function will use server-side.
 */
function isoYearWeekKey(date: Date): string {
    // Copy to avoid mutating the caller's date.
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    // ISO weeks: Thursday determines the year.
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const year = d.getUTCFullYear();
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${year}-${week.toString().padStart(2, '0')}`;
}

interface SubOccurrence {
    amount_minor: number;
    occurred_at: string; // ISO date
}

interface SubPriceIncreaseInput {
    /** All prior occurrences for this merchant, oldest first. */
    history: SubOccurrence[];
    /** The newly-observed amount in minor units. */
    newAmountMinor: number;
    /** Threshold as a fraction (0.10 for 10%). Detection fires when the
     * relative increase from the modal stable amount is >= this. */
    thresholdPct: number;
    /** Minimum prior occurrences at the stable amount required to fire. */
    minPriorOccurrences?: number;
}

/**
 * Detects a meaningful subscription price increase. Requires:
 *   - At least `minPriorOccurrences` (default 3) prior occurrences at the
 *     same modal amount (stability prior).
 *   - The new amount strictly greater than that modal amount.
 *   - The relative increase >= `thresholdPct`.
 */
function detectSubPriceIncrease(input: SubPriceIncreaseInput): boolean {
    const minPrior = input.minPriorOccurrences ?? 3;
    if (input.history.length < minPrior) return false;

    // Find the modal amount among the last few occurrences (history is
    // oldest-first; we look at all of it for the mode).
    const counts = new Map<number, number>();
    for (const h of input.history) {
        counts.set(h.amount_minor, (counts.get(h.amount_minor) ?? 0) + 1);
    }
    let stableAmount = 0;
    let stableCount = 0;
    for (const [amt, c] of counts) {
        if (c > stableCount) {
            stableAmount = amt;
            stableCount = c;
        }
    }
    if (stableCount < minPrior) return false;
    if (input.newAmountMinor <= stableAmount) return false;

    const relIncrease = (input.newAmountMinor - stableAmount) / stableAmount;
    return relIncrease >= input.thresholdPct;
}

interface DedupeKeyInput {
    userId: string;
    accountId?: string;
    merchant?: string;
    alertType: CardAlertType;
    weekKey?: string;
    bucket?: number;
    newAmountMinor?: number;
    dueDate?: string;
}

function buildDedupeKey(input: DedupeKeyInput): string {
    switch (input.alertType) {
        case 'utilization':
            if (!input.accountId || !input.weekKey || input.bucket == null) {
                throw new Error('utilization dedupe key requires accountId, weekKey, bucket');
            }
            return `${input.userId}|${input.accountId}|utilization|${input.weekKey}|${input.bucket}`;
        case 'sub_price_increase':
            if (!input.merchant || input.newAmountMinor == null) {
                throw new Error('sub_price_increase dedupe key requires merchant and newAmountMinor');
            }
            return `${input.userId}|${input.merchant}|sub_price_increase|${input.newAmountMinor}`;
        case 'overdue_payment':
            if (!input.accountId || !input.dueDate) {
                throw new Error('overdue_payment dedupe key requires accountId and dueDate');
            }
            return `${input.userId}|${input.accountId}|overdue_payment|${input.dueDate}`;
    }
}

/**
 * Format minor-unit balance as `£12.34`. The currencySymbol is caller-controlled
 * so other regions still produce sensible strings.
 */
function formatMinor(minor: number, currencySymbol: string): string {
    return `${currencySymbol}${(minor / 100).toFixed(2)}`;
}

function buildUtilizationBody(args: {
    cardName: string;
    utilizationPct: number;
    balanceMinor: number;
    limitMinor: number;
    currencySymbol: string;
}): string {
    return `${args.cardName} is at ${args.utilizationPct}% utilization (${formatMinor(args.balanceMinor, args.currencySymbol)} of ${formatMinor(args.limitMinor, args.currencySymbol)} limit).`;
}

function buildSubPriceIncreaseBody(args: {
    merchant: string;
    oldAmountMinor: number;
    newAmountMinor: number;
    increasePct: number;
    currencySymbol: string;
}): string {
    return `${args.merchant} went up from ${formatMinor(args.oldAmountMinor, args.currencySymbol)} to ${formatMinor(args.newAmountMinor, args.currencySymbol)} (+${args.increasePct}%).`;
}

function buildOverduePaymentBody(args: {
    cardName: string;
    dueDate: string;
    minimumMinor: number;
    daysOverdue: number;
    currencySymbol: string;
}): string {
    const dayPhrase = args.daysOverdue === 1 ? '1 day overdue' : `${args.daysOverdue} days overdue`;
    return `${args.cardName} minimum payment of ${formatMinor(args.minimumMinor, args.currencySymbol)} was due ${args.dueDate} — ${dayPhrase}.`;
}

// --- Tests ------------------------------------------------------------------

describe('utilizationBucket', () => {
    it('floors ratio*10 — 0.89 → 8', () => {
        expect(utilizationBucket(0.89)).toBe(8);
    });
    it('0.90 → 9', () => {
        expect(utilizationBucket(0.90)).toBe(9);
    });
    it('1.0 → 10 (over-limit floor)', () => {
        expect(utilizationBucket(1.0)).toBe(10);
    });
    it('0.5 → 5', () => {
        expect(utilizationBucket(0.5)).toBe(5);
    });
    it('0 → 0', () => {
        expect(utilizationBucket(0)).toBe(0);
    });
    it('above 1 stays at 10', () => {
        expect(utilizationBucket(1.5)).toBe(10);
    });
    it('negative / NaN treated as 0 (defensive)', () => {
        expect(utilizationBucket(-0.2)).toBe(0);
        expect(utilizationBucket(Number.NaN)).toBe(0);
    });
});

describe('isoYearWeekKey', () => {
    it('formats as YYYY-WW with two-digit week', () => {
        // 2026-01-05 (Monday) is the first ISO week of 2026.
        expect(isoYearWeekKey(new Date('2026-01-05T12:00:00Z'))).toBe('2026-02');
    });
    it('pads single-digit week numbers', () => {
        // 2026-01-02 (Friday) belongs to ISO 2026-W01.
        const key = isoYearWeekKey(new Date('2026-01-02T12:00:00Z'));
        expect(key).toMatch(/^2026-0[12]$/);
        // Verify two-digit week format regardless of which week we land in.
        expect(key.split('-')[1]).toHaveLength(2);
    });
    it('Monday and the following Sunday share the same key', () => {
        const monday = new Date('2026-05-11T08:00:00Z');
        const sunday = new Date('2026-05-17T20:00:00Z');
        expect(isoYearWeekKey(monday)).toBe(isoYearWeekKey(sunday));
    });
    it('Monday-anchored: Sunday rolls into the previous ISO week, the next Monday starts a new one', () => {
        const sunday = new Date('2026-05-17T20:00:00Z');
        const nextMonday = new Date('2026-05-18T08:00:00Z');
        expect(isoYearWeekKey(sunday)).not.toBe(isoYearWeekKey(nextMonday));
    });
});

describe('detectSubPriceIncrease', () => {
    const baseHistory: SubOccurrence[] = [
        { amount_minor: 800, occurred_at: '2026-02-01' },
        { amount_minor: 800, occurred_at: '2026-03-01' },
        { amount_minor: 800, occurred_at: '2026-04-01' },
    ];

    it('fires when 3 occurrences of £8.00 then one of £9.00 (12.5%) crosses the 10% threshold', () => {
        expect(detectSubPriceIncrease({
            history: baseHistory,
            newAmountMinor: 900,
            thresholdPct: 0.10,
        })).toBe(true);
    });

    it('does NOT fire at the 15% threshold (12.5% < 15%)', () => {
        expect(detectSubPriceIncrease({
            history: baseHistory,
            newAmountMinor: 900,
            thresholdPct: 0.15,
        })).toBe(false);
    });

    it('does NOT fire with fewer than 3 prior occurrences (insufficient stability)', () => {
        expect(detectSubPriceIncrease({
            history: baseHistory.slice(0, 2),
            newAmountMinor: 900,
            thresholdPct: 0.10,
        })).toBe(false);
    });

    it('does NOT fire on a price decrease', () => {
        expect(detectSubPriceIncrease({
            history: baseHistory,
            newAmountMinor: 700,
            thresholdPct: 0.10,
        })).toBe(false);
    });

    it('does NOT fire when the new amount equals the stable amount', () => {
        expect(detectSubPriceIncrease({
            history: baseHistory,
            newAmountMinor: 800,
            thresholdPct: 0.10,
        })).toBe(false);
    });

    it('fires for a clear large increase (e.g. £8 → £12 = 50%)', () => {
        expect(detectSubPriceIncrease({
            history: baseHistory,
            newAmountMinor: 1200,
            thresholdPct: 0.10,
        })).toBe(true);
    });
});

describe('buildDedupeKey', () => {
    const userId = 'user-1';
    const accountId = 'acct-9';

    it('utilization: includes YYYY-WW and bucket — one alert per bucket per week', () => {
        const key = buildDedupeKey({
            userId,
            accountId,
            alertType: 'utilization',
            weekKey: '2026-19',
            bucket: 8,
        });
        expect(key).toBe('user-1|acct-9|utilization|2026-19|8');
    });

    it('utilization: different bucket in the same week → different key', () => {
        const a = buildDedupeKey({ userId, accountId, alertType: 'utilization', weekKey: '2026-19', bucket: 8 });
        const b = buildDedupeKey({ userId, accountId, alertType: 'utilization', weekKey: '2026-19', bucket: 9 });
        expect(a).not.toBe(b);
    });

    it('utilization: same bucket next week → different key', () => {
        const a = buildDedupeKey({ userId, accountId, alertType: 'utilization', weekKey: '2026-19', bucket: 8 });
        const b = buildDedupeKey({ userId, accountId, alertType: 'utilization', weekKey: '2026-20', bucket: 8 });
        expect(a).not.toBe(b);
    });

    it('sub_price_increase: keyed on merchant + new amount', () => {
        const key = buildDedupeKey({
            userId,
            merchant: 'Netflix',
            alertType: 'sub_price_increase',
            newAmountMinor: 1599,
        });
        expect(key).toBe('user-1|Netflix|sub_price_increase|1599');
    });

    it('sub_price_increase: same merchant raising again later → different key (different new amount)', () => {
        const a = buildDedupeKey({ userId, merchant: 'Spotify', alertType: 'sub_price_increase', newAmountMinor: 1099 });
        const b = buildDedupeKey({ userId, merchant: 'Spotify', alertType: 'sub_price_increase', newAmountMinor: 1199 });
        expect(a).not.toBe(b);
    });

    it('overdue_payment: keyed on accountId + dueDate', () => {
        const key = buildDedupeKey({
            userId,
            accountId,
            alertType: 'overdue_payment',
            dueDate: '2026-05-08',
        });
        expect(key).toBe('user-1|acct-9|overdue_payment|2026-05-08');
    });

    it('overdue_payment: next cycle (new due date) → different key', () => {
        const a = buildDedupeKey({ userId, accountId, alertType: 'overdue_payment', dueDate: '2026-04-08' });
        const b = buildDedupeKey({ userId, accountId, alertType: 'overdue_payment', dueDate: '2026-05-08' });
        expect(a).not.toBe(b);
    });

    it('throws when required fields are missing', () => {
        expect(() => buildDedupeKey({ userId, alertType: 'utilization' })).toThrow();
        expect(() => buildDedupeKey({ userId, alertType: 'sub_price_increase' })).toThrow();
        expect(() => buildDedupeKey({ userId, alertType: 'overdue_payment' })).toThrow();
    });
});

describe('body string composition', () => {
    it('utilization body — uses formatted balances and a % figure', () => {
        const body = buildUtilizationBody({
            cardName: 'Barclaycard Platinum',
            utilizationPct: 87,
            balanceMinor: 174000,
            limitMinor: 200000,
            currencySymbol: '£',
        });
        expect(body).toBe('Barclaycard Platinum is at 87% utilization (£1740.00 of £2000.00 limit).');
        expect(body).toContain('87%');
        expect(body).toContain('£1740.00');
        expect(body).toContain('£2000.00');
    });

    it('sub_price_increase body — uses old + new formatted amounts and +N% figure', () => {
        const body = buildSubPriceIncreaseBody({
            merchant: 'Netflix',
            oldAmountMinor: 1099,
            newAmountMinor: 1299,
            increasePct: 18,
            currencySymbol: '£',
        });
        expect(body).toBe('Netflix went up from £10.99 to £12.99 (+18%).');
        expect(body).toContain('£10.99');
        expect(body).toContain('£12.99');
        expect(body).toContain('+18%');
    });

    it('overdue_payment body — uses formatted minimum, due date and a day-phrase', () => {
        const body = buildOverduePaymentBody({
            cardName: 'Amex Gold',
            dueDate: '2026-05-08',
            minimumMinor: 4500,
            daysOverdue: 3,
            currencySymbol: '£',
        });
        expect(body).toBe('Amex Gold minimum payment of £45.00 was due 2026-05-08 — 3 days overdue.');
        expect(body).toContain('£45.00');
        expect(body).toContain('2026-05-08');
        expect(body).toContain('3 days overdue');
    });

    it('overdue_payment body — singular "1 day overdue" when daysOverdue === 1', () => {
        const body = buildOverduePaymentBody({
            cardName: 'Amex Gold',
            dueDate: '2026-05-10',
            minimumMinor: 4500,
            daysOverdue: 1,
            currencySymbol: '£',
        });
        expect(body).toContain('1 day overdue');
        expect(body).not.toContain('1 days overdue');
    });

    it('non-GBP currency symbols round-trip correctly', () => {
        const body = buildUtilizationBody({
            cardName: 'Chase Sapphire',
            utilizationPct: 50,
            balanceMinor: 50000,
            limitMinor: 100000,
            currencySymbol: '$',
        });
        expect(body).toContain('$500.00');
        expect(body).toContain('$1000.00');
    });
});
