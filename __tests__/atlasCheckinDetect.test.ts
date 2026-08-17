// Atlas Check-ins — recurring merchant HABIT detection.
//
// The mirror image of __tests__/subscriptionDetection.test.ts: that suite makes
// sure repeated Deliveroo orders are NOT reported as a subscription; this one
// makes sure exactly those habits ARE surfaced as check-ins, while genuine
// subscriptions (Netflix and friends) stay out.

import {
    AMOUNT_TOLERANCE_PCT,
    CADENCE_MAD_RATIO,
    MIN_AVG_AMOUNT,
    MIN_OCCURRENCES,
    WINDOW_DAYS,
    amountsWithinBand,
    cadenceForMedianGap,
    detectAtlasCheckins,
    habitCadence,
    pickBestAtlasCheckin,
    type CheckinTxn,
} from '../supabase/functions/_shared/atlasCheckinDetect';

const NOW = new Date('2026-08-16T12:00:00Z');

const d = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** Build expense rows for one merchant from [date, amount] pairs. */
const txns = (
    merchant: string,
    entries: [string, number][],
    category = 'Groceries',
): CheckinTxn[] =>
    entries.map(([iso, amount]) => ({
        merchant,
        amount: -Math.abs(amount),
        created_at: `${iso}T12:00:00Z`,
        type: 'expense',
        category,
    }));

// ─── The headline case ────────────────────────────────────────────────────────

describe('detectAtlasCheckins — the biweekly Tesco habit', () => {
    const tesco = txns('TESCO STORES 3492', [
        ['2026-06-06', 14.2],
        ['2026-06-20', 16.1],
        ['2026-07-04', 15.35],
        ['2026-07-18', 13.9],
        ['2026-08-01', 15.6],
    ]);

    it('detects ~£15 at Tesco every other week', () => {
        const best = pickBestAtlasCheckin(tesco, NOW);
        expect(best).not.toBeNull();
        expect(best!.merchantLabel).toBe('Tesco');
        expect(best!.merchantKey).toBe('tesco');
        expect(best!.cadence).toBe('biweekly');
        expect(best!.occurrences).toBe(5);
        expect(best!.avgAmount).toBeCloseTo(15.03, 2);
        // 5 sightings / (90/30 months) = 1.667 per month × £15.03
        expect(best!.monthlyEstimate).toBeCloseTo(25.05, 1);
    });

    it('normalizes bank noise so store variants group as one merchant', () => {
        const mixed: CheckinTxn[] = [
            ...txns('TESCO STORES 3492', [['2026-06-06', 14.2], ['2026-06-20', 16.1]]),
            ...txns('TESCO EXPRESS', [['2026-07-04', 15.35], ['2026-07-18', 13.9]]),
        ];
        const best = pickBestAtlasCheckin(mixed, NOW);
        expect(best?.merchantLabel).toBe('Tesco');
        expect(best?.occurrences).toBe(4);
    });

    it('ignores non-expense rows entirely', () => {
        const withIncome = tesco.map((t) => ({ ...t, type: 'income' }));
        expect(pickBestAtlasCheckin(withIncome, NOW)).toBeNull();
    });

    it('ignores internal transfers even when they look rhythmic', () => {
        const stash = txns('Manual Stash', [
            ['2026-06-06', 50],
            ['2026-06-20', 50],
            ['2026-07-04', 50],
            ['2026-07-18', 50],
        ], 'Manual Stash');
        expect(pickBestAtlasCheckin(stash, NOW)).toBeNull();
    });

    it('ignores rows older than the 90-day window', () => {
        const stale = txns('TESCO STORES', [
            ['2026-01-05', 15],
            ['2026-01-19', 15.5],
            ['2026-02-02', 14.6],
            ['2026-02-16', 15.2],
        ]);
        expect(pickBestAtlasCheckin(stale, NOW)).toBeNull();
    });
});

// ─── Exclusion: real subscriptions ────────────────────────────────────────────

describe('subscription exclusion', () => {
    it('an exact monthly same-amount streaming charge is NOT a check-in', () => {
        const netflix = txns('NETFLIX.COM', [
            ['2026-05-08', 15.99],
            ['2026-06-08', 15.99],
            ['2026-07-08', 15.99],
            ['2026-08-08', 15.99],
        ], 'Subscriptions');
        expect(pickBestAtlasCheckin(netflix, NOW)).toBeNull();
    });

    it('a fixed-price unknown merchant on a clean monthly cycle is excluded too', () => {
        const saas = txns('SOMESAAS LTD', [
            ['2026-05-04', 12.0],
            ['2026-06-04', 12.0],
            ['2026-07-04', 12.0],
            ['2026-08-04', 12.0],
        ], 'Software');
        expect(pickBestAtlasCheckin(saas, NOW)).toBeNull();
    });

    it('but a takeaway habit at the same merchant family IS a check-in', () => {
        const deliveroo = txns('DELIVEROO', [
            ['2026-06-05', 22.4],
            ['2026-06-19', 26.1],
            ['2026-07-03', 24.75],
            ['2026-07-17', 21.9],
        ], 'Takeaway');
        const best = pickBestAtlasCheckin(deliveroo, NOW);
        expect(best?.merchantLabel).toBe('Deliveroo');
        expect(best?.cadence).toBe('biweekly');
    });
});

// ─── Rejection gates ──────────────────────────────────────────────────────────

describe('rejection gates', () => {
    it('rejects fewer than 4 occurrences', () => {
        const thrice = txns('TESCO', [
            ['2026-06-20', 15.1],
            ['2026-07-04', 14.8],
            ['2026-07-18', 15.4],
        ]);
        expect(detectAtlasCheckins(thrice, NOW)).toHaveLength(0);
    });

    it('rejects unstable amounts (±40% swing)', () => {
        const swingy = txns('COSTA COFFEE', [
            ['2026-06-06', 9.0],
            ['2026-06-20', 21.0],
            ['2026-07-04', 8.5],
            ['2026-07-18', 22.0],
        ], 'Coffee');
        expect(detectAtlasCheckins(swingy, NOW)).toHaveLength(0);
    });

    it('rejects a sub-£8 average even when the rhythm is perfect', () => {
        const cheap = txns('GREGGS', [
            ['2026-07-06', 5.4],
            ['2026-07-13', 5.9],
            ['2026-07-20', 5.6],
            ['2026-07-27', 5.75],
            ['2026-08-03', 5.5],
        ], 'Food');
        expect(detectAtlasCheckins(cheap, NOW)).toHaveLength(0);
    });

    it('rejects erratic visits whose median gap fits no band', () => {
        const erratic = txns('SOME SHOP', [
            ['2026-07-01', 20],
            ['2026-07-03', 21],
            ['2026-07-04', 19.5],
            ['2026-08-10', 20.5],
        ], 'Shopping');
        expect(detectAtlasCheckins(erratic, NOW)).toHaveLength(0);
    });
});

// ─── Ranking ──────────────────────────────────────────────────────────────────

describe('best-candidate ranking', () => {
    it('picks the highest monthly estimate', () => {
        const both: CheckinTxn[] = [
            // £15 biweekly → ~£20/mo
            ...txns('TESCO', [
                ['2026-06-06', 15],
                ['2026-06-20', 15.5],
                ['2026-07-04', 14.6],
                ['2026-07-18', 15.2],
            ]),
            // £30 weekly → ~£120/mo
            ...txns('WAITROSE', [
                ['2026-06-27', 30],
                ['2026-07-04', 32],
                ['2026-07-11', 28.5],
                ['2026-07-18', 31],
                ['2026-07-25', 29.5],
                ['2026-08-01', 30.5],
                ['2026-08-08', 31.5],
            ]),
        ];
        const ranked = detectAtlasCheckins(both, NOW);
        expect(ranked).toHaveLength(2);
        expect(ranked[0].merchantLabel).toBe('Waitrose');
        expect(ranked[0].cadence).toBe('weekly');
        expect(ranked[1].merchantLabel).toBe('Tesco');
        expect(ranked[0].monthlyEstimate).toBeGreaterThan(ranked[1].monthlyEstimate);
        expect(pickBestAtlasCheckin(both, NOW)?.merchantLabel).toBe('Waitrose');
    });

    it('returns null when nothing qualifies', () => {
        expect(pickBestAtlasCheckin([], NOW)).toBeNull();
    });
});

// ─── Unit helpers ─────────────────────────────────────────────────────────────

describe('cadence helpers', () => {
    it('maps median gaps onto habit bands, with no monthly fallback', () => {
        expect(cadenceForMedianGap(7)).toBe('weekly');
        expect(cadenceForMedianGap(14)).toBe('biweekly');
        expect(cadenceForMedianGap(30)).toBe('monthly');
        // detectFrequency() would say 'monthly' for these; we must say null.
        expect(cadenceForMedianGap(3)).toBeNull();
        expect(cadenceForMedianGap(21)).toBeNull();
        expect(cadenceForMedianGap(365)).toBeNull();
    });

    it('tolerates human drift but not chaos', () => {
        expect(habitCadence([d('2026-07-01'), d('2026-07-15'), d('2026-07-28'), d('2026-08-12')]))
            .toBe('biweekly');
        expect(habitCadence([d('2026-07-01'), d('2026-07-02'), d('2026-07-03'), d('2026-08-20')]))
            .toBeNull();
        expect(habitCadence([d('2026-07-01')])).toBeNull();
    });

    it('amountsWithinBand is a ±pct-of-mean check', () => {
        expect(amountsWithinBand([14.2, 16.1, 15.35, 13.9], 0.25)).toBe(true);
        expect(amountsWithinBand([9, 21, 8.5, 22], 0.25)).toBe(false);
        expect(amountsWithinBand([], 0.25)).toBe(false);
    });
});

// ─── Boundaries ───────────────────────────────────────────────────────────────
//
// Every gate is an inequality, so each one gets tested ON the line and one step
// off it. 'Corner Deli' is used throughout because it matches neither
// SUBSCRIPTION_KEYWORDS nor DISCRETIONARY_MERCHANTS, which keeps these tests
// measuring the boundary under test rather than the subscription veto.

describe('boundary: occurrence count', () => {
    /**
     * Weekly, £20 mean, N sightings — everything except the count is comfortably
     * inside. The £17–£23 spread is deliberate: a tighter one (e.g. £19–£21)
     * would satisfy amountsAreStable(10%/£1) on a clean weekly cadence and get
     * vetoed as a subscription, so the test would pass for the wrong reason.
     */
    const weekly = (dates: string[]) =>
        txns('CORNER DELI', dates.map((iso, i) => [iso, [17, 23, 21, 19][i % 4]] as [string, number]), 'Food');

    it('exactly MIN_OCCURRENCES (4) is accepted', () => {
        const found = detectAtlasCheckins(
            weekly(['2026-07-06', '2026-07-13', '2026-07-20', '2026-07-27']),
            NOW,
        );
        expect(found).toHaveLength(1);
        expect(found[0].occurrences).toBe(MIN_OCCURRENCES);
    });

    it('one below MIN_OCCURRENCES (3) is rejected', () => {
        expect(detectAtlasCheckins(weekly(['2026-07-06', '2026-07-13', '2026-07-20']), NOW)).toHaveLength(0);
    });
});

describe('boundary: minimum average amount', () => {
    // Mean lands exactly on 8.00; the spread keeps it clear of the subscription veto.
    const atFloor = txns('CORNER DELI', [
        ['2026-07-06', 7.0],
        ['2026-07-13', 9.0],
        ['2026-07-20', 7.5],
        ['2026-07-27', 8.5],
    ], 'Food');

    // The same shape scaled down by a penny of mean → 7.99.
    const belowFloor = txns('CORNER DELI', [
        ['2026-07-06', 6.99],
        ['2026-07-13', 8.99],
        ['2026-07-20', 7.49],
        ['2026-07-27', 8.49],
    ], 'Food');

    it('exactly MIN_AVG_AMOUNT (8.00) is accepted', () => {
        const found = detectAtlasCheckins(atFloor, NOW);
        expect(found).toHaveLength(1);
        expect(found[0].avgAmount).toBe(MIN_AVG_AMOUNT);
    });

    it('a penny below MIN_AVG_AMOUNT (7.99) is rejected', () => {
        expect(detectAtlasCheckins(belowFloor, NOW)).toHaveLength(0);
    });
});

describe('boundary: amount stability band', () => {
    // mean 100, every charge exactly 25 away → sits ON the ±25% line.
    const onTheLine = txns('CORNER DELI', [
        ['2026-07-06', 75],
        ['2026-07-13', 125],
        ['2026-07-20', 75],
        ['2026-07-27', 125],
    ], 'Food');

    // mean 100, every charge 26 away → one step outside.
    const justOutside = txns('CORNER DELI', [
        ['2026-07-06', 74],
        ['2026-07-13', 126],
        ['2026-07-20', 74],
        ['2026-07-27', 126],
    ], 'Food');

    it('exactly at the ±25% edge is accepted', () => {
        expect(amountsWithinBand([75, 125, 75, 125], AMOUNT_TOLERANCE_PCT)).toBe(true);
        const found = detectAtlasCheckins(onTheLine, NOW);
        expect(found).toHaveLength(1);
        expect(found[0].avgAmount).toBe(100);
    });

    it('one step outside the ±25% edge is rejected', () => {
        expect(amountsWithinBand([74, 126, 74, 126], AMOUNT_TOLERANCE_PCT)).toBe(false);
        expect(detectAtlasCheckins(justOutside, NOW)).toHaveLength(0);
    });
});

describe('boundary: transaction type', () => {
    // Same £17–£23 spread as above, for the same anti-subscription-veto reason.
    const base: [string, number][] = [
        ['2026-07-06', 17],
        ['2026-07-13', 23],
        ['2026-07-20', 21],
        ['2026-07-27', 19],
    ];

    it('a null type does not count as an expense', () => {
        const rows = txns('CORNER DELI', base, 'Food');
        // Knock one row out by nulling its type — the habit drops to 3 sightings.
        rows[0] = { ...rows[0], type: null };
        expect(detectAtlasCheckins(rows, NOW)).toHaveLength(0);
    });

    it('type matching is trimmed and case-insensitive', () => {
        const rows = txns('CORNER DELI', base, 'Food').map((t) => ({ ...t, type: ' Expense ' }));
        expect(detectAtlasCheckins(rows, NOW)).toHaveLength(1);
    });
});

// ─── Dismissed-merchant exclusion ─────────────────────────────────────────────
//
// "Not now" has to stick. The exclusion set holds merchantKey values — the same
// lowercased canonical form stored in atlas_checkins.merchant — so the caller
// can pass dismissed rows straight through without a translation step.

describe('dismissed-merchant exclusion', () => {
    const tesco = txns('TESCO STORES 3492', [
        ['2026-06-06', 14.2],
        ['2026-06-20', 16.1],
        ['2026-07-04', 15.35],
        ['2026-07-18', 13.9],
    ]);
    const waitrose = txns('WAITROSE', [
        ['2026-06-27', 30],
        ['2026-07-04', 32],
        ['2026-07-11', 28.5],
        ['2026-07-18', 31],
    ]);

    it('suppresses a dismissed merchant', () => {
        expect(pickBestAtlasCheckin(tesco, NOW, new Set(['tesco']))).toBeNull();
        expect(detectAtlasCheckins(tesco, NOW, new Set(['tesco']))).toHaveLength(0);
    });

    it('falls through to the next-best candidate instead of going silent', () => {
        const both = [...tesco, ...waitrose];
        // Waitrose outranks Tesco anyway, so dismiss the winner and expect Tesco.
        expect(pickBestAtlasCheckin(both, NOW)?.merchantLabel).toBe('Waitrose');
        const next = pickBestAtlasCheckin(both, NOW, new Set(['waitrose']));
        expect(next?.merchantLabel).toBe('Tesco');
    });

    it('excludes on the canonical key, so bank noise cannot slip past it', () => {
        // 'TESCO STORES 3492' and 'TESCO EXPRESS' both normalize to key 'tesco'.
        const mixed = [
            ...txns('TESCO STORES 3492', [['2026-06-06', 14.2], ['2026-06-20', 16.1]]),
            ...txns('TESCO EXPRESS', [['2026-07-04', 15.35], ['2026-07-18', 13.9]]),
        ];
        expect(pickBestAtlasCheckin(mixed, NOW)).not.toBeNull();
        expect(pickBestAtlasCheckin(mixed, NOW, new Set(['tesco']))).toBeNull();
    });

    it('the exclusion key matches the merchantKey the caller would have stored', () => {
        const best = pickBestAtlasCheckin(tesco, NOW);
        expect(best).not.toBeNull();
        // Round-trip: feeding the emitted key back in must suppress it.
        expect(pickBestAtlasCheckin(tesco, NOW, new Set([best!.merchantKey]))).toBeNull();
    });

    it('an unrelated or empty exclusion set changes nothing', () => {
        expect(pickBestAtlasCheckin(tesco, NOW, new Set())?.merchantLabel).toBe('Tesco');
        expect(pickBestAtlasCheckin(tesco, NOW, new Set(['greggs']))?.merchantLabel).toBe('Tesco');
        expect(pickBestAtlasCheckin(tesco, NOW, undefined)?.merchantLabel).toBe('Tesco');
    });
});

// ─── Tunables lock ────────────────────────────────────────────────────────────
//
// These constants are the product decision, not an implementation detail — the
// migration, the push copy and the client all assume them. Asserting the values
// directly means a silent retune fails here instead of quietly changing who
// gets pushed.

describe('exported tunables', () => {
    it('are pinned to their agreed values', () => {
        expect(WINDOW_DAYS).toBe(90);
        expect(MIN_OCCURRENCES).toBe(4);
        expect(MIN_AVG_AMOUNT).toBe(8);
        expect(AMOUNT_TOLERANCE_PCT).toBe(0.25);
        expect(CADENCE_MAD_RATIO).toBe(0.5);
    });
});
