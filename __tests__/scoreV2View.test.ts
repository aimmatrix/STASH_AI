/**
 * __tests__/scoreV2View.test.ts
 *
 * Stash Score v2, client half (lib/scoreV2.ts). The server computes the score;
 * the app only parses and words it. Pinned here:
 *   · parseScoreV2 is defensive: anything malformed, or another version, is
 *     null (the caller then shows v1 unchanged)
 *   · every evidence kind becomes one plain sentence in pounds / counts
 *   · caps come first, as their own list, and are not repeated under a pillar
 *   · a not-eligible result has NO number, only title / body / one action
 *   · singular vs plural, an unknown kind is skipped (never a crash), and a
 *     line missing the numbers it needs is left out rather than shown with a hole
 */
import { pillarsFromScoreV2 } from '../lib/scorePillars';
import { stripIsolates } from '../lib/currencyBidi';
import {
    buildScoreV2View,
    capLine,
    CAP_KINDS,
    evidenceLine,
    MAX_CAP_LINES,
    parseScoreV2,
    type Evidence,
    type ScoreV2,
} from '../lib/scoreV2';

const fmtDate = (iso: string) => `D(${iso})`;
const line = (ev: Evidence, symbol = '£') => {
    const out = evidenceLine(ev, symbol, { formatDate: fmtDate });
    return out === null ? null : stripIsolates(out);
};

const FIGURES = {
    incomeMonthly: 1980, spendMonthly: 2310, keptMonthly: -330, keptPct: -17, savedToPotsMonthly: 0,
    wantsMonthly: 700, wantsPct: 35, gamblingTotal: 0, bnplTotal: 0, highCostLoanTotal: 0, cashTotal: 0,
    feesTotal: 0, returnedPayments: 0, overdrawnDays: 0, lowestBalance: 120, balanceKnown: true,
};

function raw(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        version: 'stash-score-v2',
        eligible: true,
        daysCovered: 31,
        score: 44,
        uncappedScore: 61,
        band: 'rebuild',
        pillars: [
            { key: 'balance', points: 12, max: 20, evidence: [{ kind: 'wants_share', pct: 35 }] },
            { key: 'means', points: 9.6, max: 35, evidence: [{ kind: 'kept_of_income', amount: 312, amount2: 1980, pct: 16 }] },
            { key: 'risk', points: 0, max: 20, evidence: [{ kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 }] },
            { key: 'buffer', points: 25, max: 25, evidence: [{ kind: 'lowest_balance', amount: 120 }] },
        ],
        caps: [
            { kind: 'gambling', cap: 44, evidence: { kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 } },
            { kind: 'overspend', cap: 54, evidence: { kind: 'spent_vs_income', amount: 2310, amount2: 1980 } },
        ],
        figures: FIGURES,
        ...overrides,
    };
}

describe('parseScoreV2', () => {
    it.each([
        ['undefined', undefined],
        ['null', null],
        ['a string', 'stash-score-v2'],
        ['a number', 7],
        ['an array', []],
        ['an empty object', {}],
    ])('is null for %s', (_name, value) => {
        expect(parseScoreV2(value)).toBeNull();
    });

    it('is null for another version, or none', () => {
        expect(parseScoreV2(raw({ version: 'stash-score-v3' }))).toBeNull();
        expect(parseScoreV2(raw({ version: undefined }))).toBeNull();
    });

    it('is null when eligible is not a boolean', () => {
        expect(parseScoreV2(raw({ eligible: 'yes' }))).toBeNull();
        expect(parseScoreV2(raw({ eligible: undefined }))).toBeNull();
    });

    it('is null for an eligible result with no usable number', () => {
        expect(parseScoreV2(raw({ score: null }))).toBeNull();
        expect(parseScoreV2(raw({ score: 'forty-four' }))).toBeNull();
        expect(parseScoreV2(raw({ score: Number.NaN }))).toBeNull();
    });

    it('is null for an eligible result with no pillar to justify it', () => {
        expect(parseScoreV2(raw({ pillars: [] }))).toBeNull();
        expect(parseScoreV2(raw({ pillars: 'nope' }))).toBeNull();
        expect(parseScoreV2(raw({ pillars: [{ key: 'nonsense', points: 3, max: 10 }, { key: 'means', points: 'x', max: 35 }] }))).toBeNull();
    });

    it('parses a full eligible result, ordering pillars and rounding points', () => {
        const parsed = parseScoreV2(raw())!;
        expect(parsed.eligible).toBe(true);
        expect(parsed.score).toBe(44);
        expect(parsed.band).toBe('rebuild');
        expect(parsed.daysCovered).toBe(31);
        expect(parsed.pillars.map((p) => p.key)).toEqual(['means', 'buffer', 'risk', 'balance']);
        expect(parsed.pillars[0].points).toBe(10);
        expect(parsed.caps).toHaveLength(2);
        expect(parsed.figures.balanceKnown).toBe(true);
    });

    it('clamps points to 0..max and the score to 0..100, and derives the band from the number', () => {
        const parsed = parseScoreV2(raw({
            score: 130.4,
            band: 'rebuild',
            pillars: [{ key: 'means', points: 99, max: 35, evidence: [] }, { key: 'risk', points: -4, max: 20, evidence: [] }],
        }))!;
        expect(parsed.score).toBe(100);
        expect(parsed.band).toBe('excellent');
        expect(parsed.pillars.map((p) => p.points)).toEqual([35, 0]);
    });

    it('drops a duplicate pillar, a malformed cap and a malformed evidence record, keeps the rest', () => {
        const parsed = parseScoreV2(raw({
            pillars: [
                { key: 'means', points: 10, max: 35, evidence: [{ kind: 'fees', count: 2, amount: 9 }, 'junk', { nokind: 1 }, { kind: '' }] },
                { key: 'means', points: 30, max: 35, evidence: [] },
            ],
            caps: [
                { kind: 'gambling', cap: 44, evidence: { kind: 'gambling_spend', amount: 5 } },
                { kind: 'made_up', cap: 44, evidence: { kind: 'x' } },
                { kind: 'overdrawn', cap: 'a lot', evidence: { kind: 'x' } },
                { kind: 'payday_loan', cap: 44, evidence: 'oops' },
            ],
        }))!;
        expect(parsed.pillars).toHaveLength(1);
        expect(parsed.pillars[0].points).toBe(10);
        expect(parsed.pillars[0].evidence).toEqual([{ kind: 'fees', count: 2, amount: 9 }]);
        // An unknown kind is kept (a future cap must still explain itself); a cap
        // with no number or no evidence is not usable.
        expect(parsed.caps.map((c) => c.kind)).toEqual(['gambling', 'made_up']);
    });

    it('strips non-numeric evidence fields and a malformed date', () => {
        const parsed = parseScoreV2(raw({
            pillars: [{ key: 'risk', points: 0, max: 20, evidence: [{ kind: 'payday_loan', amount: 'lots', merchant: '  Lending Stream ', date: 'yesterday' }] }],
        }))!;
        expect(parsed.pillars[0].evidence[0]).toEqual({ kind: 'payday_loan', merchant: 'Lending Stream' });
    });

    it('parses a not-eligible result with no number, whatever else it carries', () => {
        const parsed = parseScoreV2({ version: 'stash-score-v2', eligible: false, ineligibleReason: 'short_history', daysCovered: 16, score: 70, pillars: [] })!;
        expect(parsed.eligible).toBe(false);
        expect(parsed.score).toBeNull();
        expect(parsed.band).toBeNull();
        expect(parsed.ineligibleReason).toBe('short_history');
        expect(parsed.daysCovered).toBe(16);
    });

    it('tolerates a missing figures block and an unknown ineligible reason', () => {
        const parsed = parseScoreV2({ version: 'stash-score-v2', eligible: false, ineligibleReason: 'because' })!;
        expect(parsed.ineligibleReason).toBeUndefined();
        expect(parsed.figures.balanceKnown).toBe(false);
        expect(parsed.figures.lowestBalance).toBeNull();
    });
});

describe('evidence → sentence', () => {
    it('kept_of_income', () => {
        expect(line({ kind: 'kept_of_income', amount: 312, amount2: 1980, pct: 16 })).toBe('Kept £312 of £1,980 coming in (16%) · target 20%');
    });
    it('spent_vs_income', () => {
        expect(line({ kind: 'spent_vs_income', amount: 2310, amount2: 1980 })).toBe('Spent £2,310 against £1,980 coming in');
    });
    it('overdrawn_days', () => {
        expect(line({ kind: 'overdrawn_days', days: 19, totalDays: 31 })).toBe('Overdrawn on 19 of 31 days');
    });
    it('lowest_balance, including a negative one', () => {
        expect(line({ kind: 'lowest_balance', amount: 120 })).toBe('Lowest balance £120');
        expect(line({ kind: 'lowest_balance', amount: -240.4 })).toBe('Lowest balance -£240');
    });
    it('fees', () => {
        expect(line({ kind: 'fees', count: 3, amount: 18 })).toBe('3 bank fees · £18');
    });
    it('returned_payments', () => {
        expect(line({ kind: 'returned_payments', count: 2 })).toBe('2 payments bounced');
    });
    it('gambling_spend, with and without the merchant and the share', () => {
        expect(line({ kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 })).toBe('£420 on gambling (bet365 biggest) · 18% of income');
        expect(line({ kind: 'gambling_spend', amount: 420, pct: 18 })).toBe('£420 on gambling · 18% of income');
        expect(line({ kind: 'gambling_spend', amount: 420 })).toBe('£420 on gambling');
    });
    it('payday_loan, with and without the merchant and the date', () => {
        expect(line({ kind: 'payday_loan', merchant: 'Lending Stream', date: '2026-09-12' })).toBe('High-cost loan from Lending Stream on D(2026-09-12)');
        expect(line({ kind: 'payday_loan', merchant: 'Lending Stream' })).toBe('High-cost loan from Lending Stream');
        expect(line({ kind: 'payday_loan', date: '2026-09-12' })).toBe('High-cost loan on D(2026-09-12)');
        expect(line({ kind: 'payday_loan' })).toBe('High-cost loan');
    });
    it('payday_loan formats the date for the device by default', () => {
        const out = stripIsolates(evidenceLine({ kind: 'payday_loan', merchant: 'Lending Stream', date: '2026-09-12' }, '£')!);
        expect(out).toMatch(/^High-cost loan from Lending Stream on .*12.*$/);
        expect(out).not.toContain('2026-09-12');
    });
    it('bnpl_spend', () => {
        expect(line({ kind: 'bnpl_spend', amount: 95, pct: 5 })).toBe('£95 in buy-now-pay-later repayments · 5% of income');
        expect(line({ kind: 'bnpl_spend', amount: 95 })).toBe('£95 in buy-now-pay-later repayments');
    });
    it('wants_share', () => {
        expect(line({ kind: 'wants_share', pct: 41 })).toBe('Wants are 41% of income · guideline 30%');
    });
    it('duplicate_subs', () => {
        expect(line({ kind: 'duplicate_subs', count: 2 })).toBe('2 duplicate subscriptions');
    });
    it('balance_unknown', () => {
        expect(line({ kind: 'balance_unknown' })).toBe(`Balance not printed on this statement, so overdraft days weren't checked`);
    });
    it('no_red_flags', () => {
        expect(line({ kind: 'no_red_flags' })).toBe('No gambling, payday loans or buy-now-pay-later');
    });

    it('uses the account currency symbol', () => {
        expect(line({ kind: 'lowest_balance', amount: 1200 }, '€')).toBe('Lowest balance €1,200');
        expect(line({ kind: 'spent_vs_income', amount: 5, amount2: 9 }, '$')).toBe('Spent $5 against $9 coming in');
    });

    it('rounds money to whole units and percentages to whole numbers', () => {
        expect(line({ kind: 'kept_of_income', amount: 311.6, amount2: 1980.49, pct: 15.6 })).toBe('Kept £312 of £1,980 coming in (16%) · target 20%');
    });

    it('keeps singular and plural apart for a count of 1', () => {
        expect(line({ kind: 'fees', count: 1, amount: 6 })).toBe('1 bank fee · £6');
        expect(line({ kind: 'fees', count: 0, amount: 0 })).toBe('0 bank fees · £0');
        expect(line({ kind: 'returned_payments', count: 1 })).toBe('1 payment bounced');
        expect(line({ kind: 'duplicate_subs', count: 1 })).toBe('1 duplicate subscription');
    });

    it('skips an unknown kind instead of throwing', () => {
        expect(evidenceLine({ kind: 'crypto_spend', amount: 5 }, '£')).toBeNull();
        expect(evidenceLine({ kind: '' }, '£')).toBeNull();
    });

    it('skips a known kind that is missing the numbers it needs (no hole in the sentence)', () => {
        expect(line({ kind: 'kept_of_income', amount: 312 })).toBeNull();
        expect(line({ kind: 'spent_vs_income', amount: 5 })).toBeNull();
        expect(line({ kind: 'overdrawn_days', days: 3 })).toBeNull();
        expect(line({ kind: 'fees', count: 2 })).toBeNull();
        expect(line({ kind: 'gambling_spend' })).toBeNull();
        expect(line({ kind: 'wants_share' })).toBeNull();
    });

    it('never leaves a template token in the sentence', () => {
        const all: Evidence[] = [
            { kind: 'kept_of_income', amount: 1, amount2: 2, pct: 3 },
            { kind: 'gambling_spend', amount: 1, merchant: 'x', pct: 3 },
            { kind: 'payday_loan', merchant: 'x', date: '2026-01-02' },
            { kind: 'overdrawn_days', days: 1, totalDays: 2 },
            { kind: 'fees', count: 2, amount: 3 },
        ];
        for (const ev of all) expect(line(ev)).not.toMatch(/[{}]/);
    });
});

describe('buildScoreV2View', () => {
    const view = () => buildScoreV2View(parseScoreV2(raw())!, '£', { formatDate: fmtDate });

    it('gives the number and its band, and no ineligible block', () => {
        const v = view();
        expect(v.eligible).toBe(true);
        expect(v.score).toBe(44);
        expect(v.band).toBe('rebuild');
        expect(v.ineligible).toBeNull();
        expect(v.confidence).toBe('Based on 31 days of statement');
    });

    it('puts the caps first: a title, then one explaining sentence per cap, lowest cap first', () => {
        const v = view();
        expect(v.capsTitle).toBe(`Why it can't go higher`);
        expect(v.capLines.map(stripIsolates)).toEqual([
            '£420 on gambling (bet365 biggest) · 18% of income — this caps the score at 44',
            'Spent £2,310 against £1,980 coming in — spending more than you earn caps the score at 54',
        ]);
        expect(v.capEvidenceLines.map(stripIsolates)).toEqual([
            '£420 on gambling (bet365 biggest) · 18% of income',
            'Spent £2,310 against £1,980 coming in',
        ]);
    });

    it('sorts the caps lowest first and shows at most two (the score is limited by the lowest)', () => {
        const parsed = parseScoreV2(raw({
            caps: [
                { kind: 'low_savings', cap: 64, evidence: { kind: 'kept_of_income', amount: 40, amount2: 1980, pct: 2.04 } },
                { kind: 'overspend', cap: 54, evidence: { kind: 'spent_vs_income', amount: 2310, amount2: 1980 } },
                { kind: 'payday_loan', cap: 44, evidence: { kind: 'payday_loan', merchant: 'Lending Stream', date: '2026-09-12' } },
                { kind: 'no_excellent_without_saving', cap: 79, evidence: { kind: 'kept_of_income', pct: 2 } },
            ],
        }))!;
        const v = buildScoreV2View(parsed, '£', { formatDate: fmtDate });
        expect(MAX_CAP_LINES).toBe(2);
        expect(v.capLines).toHaveLength(2);
        expect(stripIsolates(v.capLines[0])).toBe('High-cost loan from Lending Stream on D(2026-09-12) — this caps the score at 44');
        expect(stripIsolates(v.capLines[1])).toMatch(/^Spent £2,310 against £1,980 coming in — .* caps the score at 54$/);
        expect(v.capEvidenceLines).toHaveLength(2);
    });

    it('keeps the server order for equal caps', () => {
        const parsed = parseScoreV2(raw({
            caps: [
                { kind: 'gambling', cap: 44, evidence: { kind: 'gambling_spend', amount: 1 } },
                { kind: 'payday_loan', cap: 44, evidence: { kind: 'payday_loan' } },
            ],
        }))!;
        const v = buildScoreV2View(parsed, '£');
        expect(v.capLines.map(stripIsolates)).toEqual([
            '£1 on gambling — this caps the score at 44',
            'High-cost loan — this caps the score at 44',
        ]);
    });

    it('has no caps title when no cap fired', () => {
        const v = buildScoreV2View(parseScoreV2(raw({ caps: [], score: 82, band: 'excellent' }))!, '£');
        expect(v.capsTitle).toBeNull();
        expect(v.capLines).toEqual([]);
        expect(v.capEvidenceLines).toEqual([]);
    });

    it('renders the four pillars in the fixed order with their names, points and max', () => {
        const v = view();
        expect(v.pillars.map((p) => [p.label, p.points, p.max])).toEqual([
            ['Living within your means', 10, 35],
            ['Buffer & bills', 25, 25],
            ['Risky money', 0, 20],
            ['Spending balance', 12, 20],
        ]);
    });

    it('words each pillar from its own evidence, skipping the kinds it does not know', () => {
        const v = buildScoreV2View(parseScoreV2(raw({
            pillars: [
                { key: 'means', points: 20, max: 35, evidence: [{ kind: 'kept_of_income', amount: 312, amount2: 1980, pct: 16 }, { kind: 'from_the_future', amount: 1 }] },
            ],
        }))!, '£');
        expect(v.pillars[0].lines.map(stripIsolates)).toEqual(['Kept £312 of £1,980 coming in (16%) · target 20%']);
    });

    it('does not repeat a cap\'s evidence under its pillar row (only for caps that are shown)', () => {
        // A third cap is not shown, so its evidence stays under its pillar.
        const parsed = parseScoreV2(raw({
            caps: [
                { kind: 'payday_loan', cap: 44, evidence: { kind: 'payday_loan' } },
                { kind: 'overspend', cap: 54, evidence: { kind: 'spent_vs_income', amount: 2310, amount2: 1980 } },
                { kind: 'gambling', cap: 60, evidence: { kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 } },
            ],
        }))!;
        const rows = pillarsFromScoreV2(buildScoreV2View(parsed, '£'));
        expect((rows.find((r) => r.label === 'Risky money')!.lines ?? []).map(stripIsolates)).toEqual([
            '£420 on gambling (bet365 biggest) · 18% of income',
        ]);
    });

    it('does not repeat a cap sentence under its pillar row', () => {
        const rows = pillarsFromScoreV2(view());
        const risk = rows.find((r) => r.label === 'Risky money')!;
        expect(risk.lines).toEqual([]);
        expect(risk.detail).toContain('0/20');
        expect(risk.score).toBe(0);
        const means = rows.find((r) => r.label === 'Living within your means')!;
        expect(means.score).toBe(29);
        expect(means.detail).toContain('10/35');
        expect(means.lines).toHaveLength(1);
    });

    it('is not eligible without a number: title, body and the one action', () => {
        const short = buildScoreV2View(parseScoreV2({ version: 'stash-score-v2', eligible: false, ineligibleReason: 'short_history', daysCovered: 16 })!, '£');
        expect(short.eligible).toBe(false);
        expect(short.score).toBeNull();
        expect(short.band).toBeNull();
        expect(short.pillars).toEqual([]);
        expect(short.capLines).toEqual([]);
        expect(short.ineligible).toEqual({
            title: 'Upload at least one full month',
            body: 'We need 28+ days of statement to give a fair score.',
            actionLabel: 'Upload another statement',
        });

        const noIncome = buildScoreV2View(parseScoreV2({ version: 'stash-score-v2', eligible: false, ineligibleReason: 'no_income' })!, '£');
        expect(noIncome.ineligible).toEqual({
            title: `We couldn't see your income`,
            body: 'Upload the account your pay goes into.',
            actionLabel: 'Upload another statement',
        });

        const noRows = buildScoreV2View(parseScoreV2({ version: 'stash-score-v2', eligible: false, ineligibleReason: 'no_rows' })!, '£');
        expect(noRows.ineligible).toEqual({
            title: `We couldn't read this statement clearly`,
            body: 'Try the PDF from your banking app.',
            actionLabel: 'Upload another statement',
        });
    });

    it('falls back to the "could not read" copy for an unknown reason', () => {
        const v = buildScoreV2View(parseScoreV2({ version: 'stash-score-v2', eligible: false })!, '£');
        expect(v.ineligible?.title).toBe(`We couldn't read this statement clearly`);
        expect(v.score).toBeNull();
    });

    it('never shows a number for an eligible flag with a null score handed to the builder directly', () => {
        const parsed = parseScoreV2(raw())!;
        const v = buildScoreV2View({ ...parsed, score: null }, '£');
        expect(v.score).toBeNull();
        expect(v.ineligible).not.toBeNull();
    });

    it('takes no income from anywhere but the statement (the view builder has no income input)', () => {
        expect(buildScoreV2View.length).toBeLessThanOrEqual(3);
        const a = buildScoreV2View(parseScoreV2(raw())!, '£', { formatDate: fmtDate });
        const b = buildScoreV2View(parseScoreV2(raw())!, '£', { formatDate: fmtDate });
        expect(b).toEqual(a);
    });
});

describe('type contract', () => {
    it('ScoreV2 is what the parser returns', () => {
        const parsed: ScoreV2 | null = parseScoreV2(raw());
        expect(parsed?.version).toBe('stash-score-v2');
    });
});

describe('cap sentences', () => {
    const cap = (kind: string, capValue: number, evidence: Evidence) => ({ kind, cap: capValue, evidence });
    const sentence = (c: ReturnType<typeof cap>) => stripIsolates(capLine(c, '£', { formatDate: fmtDate }));

    it('knows every cap kind the server sends', () => {
        expect([...CAP_KINDS].sort()).toEqual([
            'balance_unknown', 'gambling', 'low_savings', 'no_excellent_without_saving', 'overdraft_charges', 'overdrawn', 'overdrawn_often', 'overspend', 'payday_loan',
        ]);
    });

    it('low_savings', () => {
        expect(sentence(cap('low_savings', 64, { kind: 'kept_of_income', pct: 3 })))
            .toBe(`You kept 3% of your income — under 5% can't score above 64`);
    });
    it('no_excellent_without_saving', () => {
        expect(sentence(cap('no_excellent_without_saving', 79, { kind: 'kept_of_income', pct: 7 })))
            .toBe('You kept 7% of your income — Excellent needs at least 10%');
    });
    it('overdrawn', () => {
        expect(sentence(cap('overdrawn', 44, { kind: 'overdrawn_days', days: 19, totalDays: 31 })))
            .toBe('Overdrawn on 19 of 31 days — more than half the time caps the score at 44');
    });
    it('overdrawn_often', () => {
        expect(sentence(cap('overdrawn_often', 54, { kind: 'overdrawn_days', days: 9, totalDays: 31 })))
            .toBe('Overdrawn on 9 of 31 days — more than a quarter of the time caps the score at 54');
    });
    it('overspend', () => {
        expect(sentence(cap('overspend', 54, { kind: 'spent_vs_income', amount: 2310, amount2: 1980 })))
            .toBe('Spent £2,310 against £1,980 coming in — spending more than you earn caps the score at 54');
    });
    it('balance_unknown', () => {
        expect(sentence(cap('balance_unknown', 79, { kind: 'balance_unknown' })))
            .toBe(`Your statement doesn't show your balance, so we can't check for overdraft — Excellent needs a statement that shows it`);
    });
    it('overdraft_charges, singular and plural', () => {
        expect(sentence(cap('overdraft_charges', 54, { kind: 'fees', count: 3, amount: 18 })))
            .toBe('3 overdraft charges (£18) — using your overdraft caps the score at 54');
        expect(sentence(cap('overdraft_charges', 54, { kind: 'fees', count: 1, amount: 6 })))
            .toBe('1 overdraft charge (£6) — using your overdraft caps the score at 54');
    });
    it('overdraft_charges without its numbers falls back to the limit', () => {
        expect(sentence(cap('overdraft_charges', 54, { kind: 'fees', count: 2 }))).toBe(`The score can't go above 54`);
    });
    it('a balance_unknown cap is not repeated by the pillar line, when that cap is shown', () => {
        const parsed = parseScoreV2(raw({
            caps: [{ kind: 'balance_unknown', cap: 79, evidence: { kind: 'balance_unknown' } }],
            pillars: [{ key: 'buffer', points: 15, max: 25, evidence: [{ kind: 'balance_unknown' }, { kind: 'fees', count: 2, amount: 12 }] }],
        }))!;
        const v = buildScoreV2View(parsed, '£');
        expect(v.capLines).toHaveLength(1);
        expect(v.capEvidenceLines).toEqual([`Balance not printed on this statement, so overdraft days weren't checked`]);
        const row = pillarsFromScoreV2(v)[0];
        expect((row.lines ?? []).map(stripIsolates)).toEqual(['2 bank fees · £12']);
    });
    it('a balance_unknown pillar line stays when its cap is not among those shown', () => {
        const parsed = parseScoreV2(raw({
            caps: [
                { kind: 'payday_loan', cap: 44, evidence: { kind: 'payday_loan' } },
                { kind: 'overspend', cap: 54, evidence: { kind: 'spent_vs_income', amount: 5, amount2: 4 } },
                { kind: 'balance_unknown', cap: 79, evidence: { kind: 'balance_unknown' } },
            ],
            pillars: [{ key: 'buffer', points: 15, max: 25, evidence: [{ kind: 'balance_unknown' }] }],
        }))!;
        const row = pillarsFromScoreV2(buildScoreV2View(parsed, '£'))[0];
        expect(row.lines).toHaveLength(1);
    });
    it('gambling and payday_loan: the evidence sentence, then the limit', () => {
        expect(sentence(cap('gambling', 44, { kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 })))
            .toBe('£420 on gambling (bet365 biggest) · 18% of income — this caps the score at 44');
        expect(sentence(cap('payday_loan', 44, { kind: 'payday_loan', merchant: 'Lending Stream', date: '2026-09-12' })))
            .toBe('High-cost loan from Lending Stream on D(2026-09-12) — this caps the score at 44');
    });

    it('rounds a one-decimal percentage for display', () => {
        expect(sentence(cap('low_savings', 64, { kind: 'kept_of_income', pct: 3.6 }))).toContain('You kept 4% of');
        expect(sentence(cap('no_excellent_without_saving', 79, { kind: 'kept_of_income', pct: 9.4 }))).toContain('You kept 9% of');
        expect(line({ kind: 'kept_of_income', amount: 320, amount2: 1980, pct: 16.2 })).toBe('Kept £320 of £1,980 coming in (16%) · target 20%');
        expect(line({ kind: 'wants_share', pct: 29.5 })).toBe('Wants are 30% of income · guideline 30%');
    });

    it('an unknown cap kind is kept and explains itself from its evidence', () => {
        const parsed = parseScoreV2(raw({
            caps: [{ kind: 'crypto_binge', cap: 40, evidence: { kind: 'gambling_spend', amount: 90 } }],
        }))!;
        expect(parsed.caps[0].kind).toBe('crypto_binge');
        const v = buildScoreV2View(parsed, '£');
        expect(v.capsTitle).toBe(`Why it can't go higher`);
        expect(v.capLines.map(stripIsolates)).toEqual(['£90 on gambling — this caps the score at 40']);
    });

    it('an unknown cap kind with unknown evidence still states the limit', () => {
        const parsed = parseScoreV2(raw({
            caps: [{ kind: 'crypto_binge', cap: 40, evidence: { kind: 'something_new', amount: 1 } }],
        }))!;
        expect(buildScoreV2View(parsed, '£').capLines).toEqual([`The score can't go above 40`]);
    });

    it('a known kind whose numbers did not arrive falls back to evidence, then to the limit', () => {
        expect(sentence(cap('low_savings', 64, { kind: 'kept_of_income', amount: 1, amount2: 2 }))).toBe(`The score can't go above 64`);
        expect(sentence(cap('overspend', 54, { kind: 'spent_vs_income', amount: 5 }))).toBe(`The score can't go above 54`);
    });

    it('never leaves a token behind', () => {
        const all = [
            cap('low_savings', 64, { kind: 'kept_of_income', pct: 3 }),
            cap('no_excellent_without_saving', 79, { kind: 'kept_of_income', pct: 7 }),
            cap('overdrawn', 44, { kind: 'overdrawn_days', days: 19, totalDays: 31 }),
            cap('overdrawn_often', 54, { kind: 'overdrawn_days', days: 9, totalDays: 31 }),
            cap('overspend', 54, { kind: 'spent_vs_income', amount: 5, amount2: 2 }),
            cap('gambling', 44, { kind: 'gambling_spend', amount: 5 }),
            cap('payday_loan', 44, { kind: 'payday_loan' }),
            cap('x', 44, { kind: 'y' }),
        ];
        for (const c of all) expect(sentence(c)).not.toMatch(/[{}]/);
    });
});
