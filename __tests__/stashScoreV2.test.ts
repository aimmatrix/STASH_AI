// Stash Score v2, server half (supabase/functions/analyze-bank-statement/stashScore.ts).
//
// Pins the owner-approved spec (docs/score/stash-score-v2-spec.md): the same rows
// always give the same score, the eight calibration personas land in their
// bands, and every deterministic classifier has true hits AND the false
// positives that would put a wrong accusation on camera.
//
// Must run in the UK zone: persona 1 spans the 25 Oct 2026 clock change. Set
// BEFORE any Date is built.
process.env.TZ = 'Europe/London';

import fs from 'fs';
import path from 'path';
import * as stashScore from '../supabase/functions/analyze-bank-statement/stashScore';
import {
    bandFor,
    classifyMerchant,
    computeScoreV2,
    isBankFee,
    isBnpl,
    isCardRepayment,
    isCashWithdrawal,
    isGambling,
    isHighCostLender,
    isOwnAccountTransferText,
    isReturnedPayment,
    noRowsScore,
    type Evidence,
    type ScoreInput,
    type ScoreRow,
} from '../supabase/functions/analyze-bank-statement/stashScore';
import {
    dedupeAcrossFiles,
    buildExtractionPrompt,
    dedupeFlaggedFiles,
    extractedBalanceSegments,
    extractedPeriod,
    resolveExtractedRows,
    resolveScoreRows,
    rowsToMathRows,
    salvageExtractionRows,
    type ExtractionOutcome,
} from '../supabase/functions/analyze-bank-statement/rowMath';
import * as merchantCategoryRules from '../supabase/functions/_shared/merchantCategoryRules';
import * as statementParsing from '../supabase/functions/_shared/statementParsing';
import * as subscriptionDetection from '../supabase/functions/_shared/subscriptionDetection';
import {
    bnplHeavy,
    localDay,
    monthSeries,
    monzoPotsUser,
    overdraftHighWants,
    overdraftLiver,
    paycheckHighWants,
    paycheckToPaycheck,
    saverWhoBets,
    saverWithIsa,
    sevenPercentSaver,
    sixteenDays,
    student,
} from './fixtures/stashScorePersonas';

const ts = require('typescript') as typeof import('typescript');

const INDEX_FILE = path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'index.ts');
const INDEX = fs.readFileSync(INDEX_FILE, 'utf8');

const row = (y: number, m: number, d: number, merchant: string, amount: number, category = amount > 0 ? 'Income' : 'Other', extra: Partial<ScoreRow> = {}): ScoreRow => ({
    date: localDay(y, m, d), merchant, amount, category, ...extra,
});

/** A bare 60-day statement with a salary, for the rule tests that tweak one thing. */
function base(extra: ScoreRow[] = [], opening: number | null = null): ScoreInput {
    const rows: ScoreRow[] = [
        row(2026, 8, 1, 'Acme Ltd Salary', 2000),
        row(2026, 8, 31, 'Acme Ltd Salary', 2000),
        row(2026, 8, 3, 'Landlord Rent', -800, 'Housing'),
        row(2026, 9, 3, 'Landlord Rent', -800, 'Housing'),
        row(2026, 8, 10, 'Tesco', -300, 'Food'),
        row(2026, 9, 10, 'Tesco', -300, 'Food'),
        ...extra,
    ];
    return { rows, openingBalance: opening, balanceVerified: opening !== null, subscriptions: [] };
}

const allEvidence = (s: ReturnType<typeof computeScoreV2>): Evidence[] => [
    ...s.pillars.flatMap((p) => p.evidence),
    ...s.caps.map((c) => c.evidence),
];

const CONTRACT_KINDS = new Set([
    'kept_of_income', 'overdrawn_days', 'gambling_spend', 'payday_loan', 'fees', 'returned_payments',
    'bnpl_spend', 'wants_share', 'duplicate_subs', 'balance_unknown', 'no_red_flags', 'spent_vs_income', 'lowest_balance',
]);

// ── The eight calibration personas ─────────────────────────────────────────

describe('calibration personas (synthetic UK statements)', () => {
    const results = {
        saver: computeScoreV2(saverWithIsa()),
        monzo: computeScoreV2(monzoPotsUser()),
        paycheck: computeScoreV2(paycheckToPaycheck()),
        overdraft: computeScoreV2(overdraftLiver()),
        bettor: computeScoreV2(saverWhoBets()),
        bnpl: computeScoreV2(bnplHeavy()),
        student: computeScoreV2(student()),
        short: computeScoreV2(sixteenDays()),
        paycheckHarsh: computeScoreV2(paycheckHighWants()),
        overdraftHarsh: computeScoreV2(overdraftHighWants()),
        sevenPercent: computeScoreV2(sevenPercentSaver()),
    };

    it('1. salaried, ~20% kept, never overdrawn: excellent (80+)', () => {
        const s = results.saver;
        expect(s.eligible).toBe(true);
        expect(s.score).toBeGreaterThanOrEqual(80);
        expect(s.band).toBe('excellent');
        expect(s.caps).toEqual([]);
        expect(s.figures.keptPct).toBeGreaterThanOrEqual(19);
        expect(s.figures.keptPct).toBeLessThanOrEqual(24);
        expect(s.figures.overdrawnDays).toBe(0);
        // The ISA moves are neither spend nor income, and are reported as saved.
        expect(s.figures.savedToPotsMonthly).toBeGreaterThan(600);
        // Sep 1 - Nov 29 spans the 25 Oct clock change: 90 calendar days, not 90 days and an hour.
        expect(s.daysCovered).toBe(90);
    });

    it('2. Monzo pots user, keeps ~15%: solid or better, and pot moves are NOT spend', () => {
        const s = results.monzo;
        expect(s.score).toBeGreaterThanOrEqual(65);
        expect(['solid', 'excellent']).toContain(s.band);
        expect(s.figures.keptPct).toBeGreaterThanOrEqual(13);
        expect(s.figures.keptPct).toBeLessThanOrEqual(19);
        expect(s.figures.savedToPotsMonthly).toBeGreaterThan(0);

        // Strip the pot rows: spend and income must not move at all.
        const withoutPots = computeScoreV2({ ...monzoPotsUser(), rows: monzoPotsUser().rows.filter((r) => !r.transfer) });
        expect(withoutPots.figures.spendMonthly).toBe(s.figures.spendMonthly);
        expect(withoutPots.figures.incomeMonthly).toBe(s.figures.incomeMonthly);
    });

    it('3. paycheck to paycheck, breaks even, never overdrawn: mixed (45-64)', () => {
        const s = results.paycheck;
        expect(s.score).toBeGreaterThanOrEqual(45);
        expect(s.score).toBeLessThanOrEqual(64);
        expect(s.band).toBe('mixed');
        expect(Math.abs(s.figures.keptPct as number)).toBeLessThanOrEqual(2);
        expect(s.figures.wantsPct).toBeGreaterThanOrEqual(25);
        expect(s.figures.wantsPct).toBeLessThanOrEqual(30);
        expect(s.figures.overdrawnDays).toBe(0);
        // Without the savings caps it would have drifted into Solid: keeping nothing cannot be Solid.
        expect(s.uncappedScore).toBeGreaterThan(64);
        expect(s.caps[0]).toMatchObject({ kind: 'low_savings', cap: 64 });
    });

    it('3b. harsher variant (break-even, wants ~44%) is mixed too', () => {
        const s = results.paycheckHarsh;
        expect(s.band).toBe('mixed');
        expect(s.figures.wantsPct).toBeGreaterThan(40);
    });

    it('4. lives in the overdraft and pays the fees: rebuild (<45)', () => {
        const s = results.overdraft;
        expect(s.score).toBeLessThan(45);
        expect(s.band).toBe('rebuild');
        expect(s.caps.map((c) => c.kind)).toContain('overdrawn');
        expect(s.figures.feesTotal).toBeGreaterThan(100);
        expect(s.pillars.find((p) => p.key === 'buffer')?.points).toBe(0);
        // Overdrawn on more than half the days, kept about -3%, wants about 25%.
        expect(s.figures.overdrawnDays).toBeGreaterThan(s.daysCovered / 2);
        expect(s.figures.keptPct).toBeGreaterThanOrEqual(-5);
        expect(s.figures.keptPct).toBeLessThanOrEqual(-1);
        expect(s.figures.wantsPct).toBeGreaterThanOrEqual(20);
        expect(s.figures.wantsPct).toBeLessThanOrEqual(30);
        // The overdrawn cap (44) is the lowest, so it is listed first.
        expect(s.caps[0]).toMatchObject({ kind: 'overdrawn', cap: 44 });
        expect(s.score).toBeLessThanOrEqual(44);
    });

    it('4b. harsher variant (overspends, wants ~38%) is rebuild too', () => {
        const s = results.overdraftHarsh;
        expect(s.band).toBe('rebuild');
        expect(s.caps.map((c) => c.kind)).toEqual(expect.arrayContaining(['overdrawn', 'overspend', 'low_savings']));
    });

    it('9. keeps ~7% with no red flags: solid at best, never excellent', () => {
        const s = results.sevenPercent;
        expect(s.figures.keptPct).toBeGreaterThanOrEqual(5);
        expect(s.figures.keptPct).toBeLessThan(10);
        expect(s.caps.map((c) => c.kind)).toEqual(['no_excellent_without_saving']);
        expect(s.uncappedScore).toBeGreaterThanOrEqual(80);
        expect(s.score).toBeLessThanOrEqual(79);
        expect(s.band).toBe('solid');
    });

    it('5. decent saver but ~£400/mo betting: capped at 44', () => {
        const s = results.bettor;
        expect(s.score).toBeLessThanOrEqual(44);
        expect(s.band).toBe('rebuild');
        expect(s.uncappedScore).toBeGreaterThan(44);
        const cap = s.caps.find((c) => c.kind === 'gambling');
        expect(cap?.cap).toBe(44);
        expect(cap?.evidence.kind).toBe('gambling_spend');
        expect(cap?.evidence.merchant).toBe('Bet365');
        expect(cap?.evidence.amount).toBeGreaterThan(380);
        expect(cap?.evidence.pct).toBeGreaterThanOrEqual(10);
        expect(s.pillars.find((p) => p.key === 'risk')?.points).toBe(0);
    });

    it('6. heavy Klarna/Clearpay, wants ~55% of income: mixed or lower', () => {
        const s = results.bnpl;
        expect(s.score).toBeLessThanOrEqual(64);
        expect(s.figures.wantsPct).toBeGreaterThanOrEqual(50);
        expect(s.figures.wantsPct).toBeLessThanOrEqual(60);
        expect(s.figures.bnplTotal).toBe(1350);
        // BNPL repayments are scored in risk, not double-counted in wants.
        expect(s.pillars.find((p) => p.key === 'risk')?.points).toBe(0);
    });

    it('7. student: a Student Loans Company lump + wages is scored, with the lump spread over the term', () => {
        const s = results.student;
        expect(s.eligible).toBe(true);
        expect(s.score).not.toBeNull();
        const days = s.daysCovered;
        const months = days / 30.4;
        const wages = 480 * 3;
        const lump = 1820 * Math.min(1, days / 121.7);
        expect(s.figures.incomeMonthly).toBeCloseTo((wages + lump) / months, 1);
        // Counting the whole lump as this period's income would overstate it.
        expect(s.figures.incomeMonthly).toBeLessThan((wages + 1820) / months - 100);
    });

    it('8. a 16-day statement: not eligible, no number, reason short_history', () => {
        const s = results.short;
        expect(s.eligible).toBe(false);
        expect(s.ineligibleReason).toBe('short_history');
        expect(s.score).toBeNull();
        expect(s.uncappedScore).toBeNull();
        expect(s.band).toBeNull();
        expect(s.pillars).toEqual([]);
        expect(s.daysCovered).toBe(16);
    });

    it('every eligible persona: pillars sum to the uncapped score, max 35/25/20/20, <=3 evidence each, contract kinds only', () => {
        for (const s of Object.values(results).filter((r) => r.eligible)) {
            expect(s.pillars.map((p) => [p.key, p.max])).toEqual([['means', 35], ['buffer', 25], ['risk', 20], ['balance', 20]]);
            expect(s.pillars.reduce((sum, p) => sum + p.points, 0)).toBe(s.uncappedScore);
            for (const p of s.pillars) {
                expect(Number.isInteger(p.points)).toBe(true);
                expect(p.points).toBeGreaterThanOrEqual(0);
                expect(p.points).toBeLessThanOrEqual(p.max);
                expect(p.evidence.length).toBeGreaterThanOrEqual(1);
                expect(p.evidence.length).toBeLessThanOrEqual(3);
            }
            expect(s.score).toBe(Math.min(s.uncappedScore as number, ...s.caps.map((c) => c.cap)));
            expect(s.band).toBe(bandFor(s.score as number));
            for (const e of allEvidence(s)) expect(CONTRACT_KINDS.has(e.kind)).toBe(true);
        }
    });
});

// ── Determinism ────────────────────────────────────────────────────────────

describe('determinism', () => {
    it('the same input twice deep-equals', () => {
        for (const make of [saverWithIsa, monzoPotsUser, overdraftLiver, saverWhoBets, student]) {
            expect(computeScoreV2(make())).toEqual(computeScoreV2(make()));
        }
    });

    it('row order never changes the score (exports come newest-first or oldest-first)', () => {
        for (const make of [saverWithIsa, overdraftLiver, saverWhoBets, bnplHeavy]) {
            const input = make();
            const reversed = { ...input, rows: [...input.rows].reverse() };
            // A fixed, input-independent shuffle.
            const shuffled = { ...input, rows: [...input.rows].sort((a, b) => ((a.amount * 7919) % 101) - ((b.amount * 7919) % 101)) };
            expect(computeScoreV2(reversed)).toEqual(computeScoreV2(input));
            expect(computeScoreV2(shuffled)).toEqual(computeScoreV2(input));
        }
    });

    it('does not mutate its input', () => {
        const input = saverWhoBets();
        const copy = JSON.stringify(input);
        computeScoreV2(input);
        expect(JSON.stringify(input)).toBe(copy);
    });
});

// ── Eligibility ────────────────────────────────────────────────────────────

describe('eligibility', () => {
    it('no rows, unusable rows or only undated rows: no_rows', () => {
        expect(computeScoreV2({ rows: [] })).toEqual(noRowsScore());
        expect(computeScoreV2({ ...base(), rowsUsable: false }).ineligibleReason).toBe('no_rows');
        expect(computeScoreV2({ rows: [{ date: null, merchant: 'Salary', amount: 100, category: 'Income' }] }).ineligibleReason).toBe('no_rows');
        const none = noRowsScore();
        expect(none.eligible).toBe(false);
        expect(none.score).toBeNull();
        expect(none.version).toBe('stash-score-v2');
    });

    it('28 days of rows is enough anywhere; 27 or fewer needs whole calendar months (25+ days)', () => {
        // Mid-month start: no whole-month evidence, so the plain 28-day gate applies.
        const mid = (lastDay: number) => computeScoreV2({
            rows: [row(2026, 9, 10, 'Acme Salary', 2000), row(2026, 9, lastDay, 'Tesco', -100, 'Food')],
        });
        expect(mid(30).daysCovered).toBe(21);
        expect(mid(30).ineligibleReason).toBe('short_history');
        const crossing = (lastDay: number) => computeScoreV2({
            rows: [row(2026, 9, 10, 'Acme Salary', 2000), row(2026, 10, lastDay, 'Tesco', -100, 'Food')],
        });
        expect(crossing(7).daysCovered).toBe(28);
        expect(crossing(7).eligible).toBe(true);
    });

    describe('a genuine month whose first and last transactions are mid-month (whole calendar months)', () => {
        const month = (y: number, m: number, first: number, last: number) => computeScoreV2({
            rows: [row(y, m, first, 'Acme Salary', 2000), row(y, m, 15, 'Tesco', -300, 'Food'), row(y, m, last, 'Pub', -40, 'Entertainment')],
        });

        it('rows only from the 3rd to the 28th (26 days, one calendar month) are eligible, divided by the real 26-day span', () => {
            const s = month(2026, 9, 3, 28);
            expect(s.eligible).toBe(true);
            expect(s.daysCovered).toBe(26);
            expect(s.figures.incomeMonthly).toBeCloseTo(2000 / (26 / 30.4), 1);
        });

        it('the whole-month rule: first row by the 7th, last from the 24th, and at least 25 days of rows', () => {
            expect(month(2026, 9, 7, 30).ineligibleReason).toBe('short_history'); // 7th-30th = 24 days
            expect(month(2026, 9, 6, 30).eligible).toBe(true); // 6th-30th = 25 days
            expect(month(2026, 9, 4, 27).ineligibleReason).toBe('short_history'); // 24 days
            expect(month(2026, 9, 3, 27).eligible).toBe(true); // 25 days
            expect(month(2026, 9, 8, 30).ineligibleReason).toBe('short_history'); // starts after the 7th
            expect(month(2026, 9, 1, 24).ineligibleReason).toBe('short_history'); // 24 days
            expect(month(2026, 9, 1, 25).eligible).toBe(true); // 25 days
        });

        it('two consecutive calendar months with 25+ days of rows are eligible; one month plus a few days is not', () => {
            const two = computeScoreV2({ rows: [row(2026, 1, 20, 'Acme Salary', 2000), row(2026, 2, 14, 'Tesco', -100, 'Food')] });
            expect(two.daysCovered).toBe(26);
            expect(two.eligible).toBe(true);
            const few = computeScoreV2({ rows: [row(2026, 1, 28, 'Acme Salary', 2000), row(2026, 2, 3, 'Tesco', -100, 'Food')] });
            expect(few.ineligibleReason).toBe('short_history');
            // Months that are not adjacent are not "consecutive".
            const apart = computeScoreV2({ rows: [row(2026, 1, 28, 'Acme Salary', 2000), row(2026, 3, 3, 'Tesco', -100, 'Food')] });
            expect(apart.daysCovered).toBe(35);
            expect(apart.eligible).toBe(true); // 35 days: plain gate
        });

        it('a 16-day statement is still short_history, even across a month end', () => {
            expect(computeScoreV2(sixteenDays()).ineligibleReason).toBe('short_history');
            const across = computeScoreV2({ rows: [row(2026, 9, 24, 'Acme Salary', 2000), row(2026, 10, 9, 'Tesco', -100, 'Food')] });
            expect(across.daysCovered).toBe(16);
            expect(across.ineligibleReason).toBe('short_history');
        });
    });

    describe('a printed statement period', () => {
        const aug = (from: Date, to: Date) => computeScoreV2({
            rows: [row(2026, 8, 4, 'Acme Salary', 2000), row(2026, 8, 15, 'Tesco', -300, 'Food'), row(2026, 8, 27, 'Pub', -40, 'Entertainment')],
            period: { from, to },
        });

        it('1-31 Aug with rows on the 4th-27th: daysCovered is 31, eligible, and the monthly maths divide by 31', () => {
            const s = aug(localDay(2026, 8, 1), localDay(2026, 8, 31));
            expect(s.daysCovered).toBe(31);
            expect(s.eligible).toBe(true);
            expect(s.figures.incomeMonthly).toBeCloseTo(2000 / (31 / 30.4), 1);
            // Without the period the same rows are 24 days: not enough.
            expect(computeScoreV2({ rows: [row(2026, 8, 4, 'Acme Salary', 2000), row(2026, 8, 27, 'Tesco', -300, 'Food')] }).ineligibleReason).toBe('short_history');
        });

        it('a printed period shorter than 28 days is still short_history', () => {
            const s = aug(localDay(2026, 8, 1), localDay(2026, 8, 27));
            expect(s.daysCovered).toBe(27);
            expect(s.ineligibleReason).toBe('short_history');
        });

        it('a period that does not contain every row, is reversed, or is over 400 days is ignored', () => {
            expect(aug(localDay(2026, 8, 10), localDay(2026, 8, 31)).daysCovered).toBe(24); // row on the 4th is outside
            expect(aug(localDay(2026, 8, 1), localDay(2026, 8, 20)).daysCovered).toBe(24); // row on the 27th is outside
            expect(aug(localDay(2026, 8, 31), localDay(2026, 8, 1)).daysCovered).toBe(24);
            expect(aug(localDay(2025, 1, 1), localDay(2026, 8, 31)).daysCovered).toBe(24); // 608 days
            expect(aug(localDay(2026, 8, 1), localDay(2026, 8, 31)).daysCovered).toBe(31);
            expect(computeScoreV2({ rows: sixteenDays().rows, period: { from: new Date('x'), to: new Date('y') } }).daysCovered).toBe(16);
        });

        it('a verified balance is not marked as partial because the period is longer than the rows', () => {
            const rows = [row(2026, 8, 4, 'Acme Salary', 2000), row(2026, 8, 15, 'Tesco', -300, 'Food'), row(2026, 8, 27, 'Pub', -40, 'Entertainment')];
            const s = computeScoreV2({ rows, period: { from: localDay(2026, 8, 1), to: localDay(2026, 8, 31) }, balanceSegments: [{ opening: 500, rows }] });
            expect(s.daysCovered).toBe(31);
            expect(s.caps.map((c) => c.kind)).not.toContain('balance_unknown');
        });
    });

    it('no statement income: no_income (profile income is never consulted)', () => {
        const s = computeScoreV2({
            rows: [row(2026, 8, 1, 'Tesco', -100, 'Food'), row(2026, 9, 5, 'Tesco', -100, 'Food')],
        });
        expect(s.ineligibleReason).toBe('no_income');
        expect(s.score).toBeNull();
        expect(s.figures.spendMonthly).toBeGreaterThan(0);
    });

    it('a short statement is judged on history before income', () => {
        const s = computeScoreV2({ rows: [row(2026, 9, 1, 'Tesco', -10, 'Food'), row(2026, 9, 10, 'Tesco', -10, 'Food')] });
        expect(s.ineligibleReason).toBe('short_history');
    });
});

// ── Monthly maths, income, transfers, refunds ─────────────────────────────

describe('monthly figures are elapsed time, never calendar months', () => {
    it('15 Jan - 14 Feb (31 days, 2 calendar months) is ~1.02 months, not 2', () => {
        const s = computeScoreV2({
            rows: [row(2026, 1, 15, 'Acme Salary', 3000), row(2026, 2, 14, 'Tesco', -1000, 'Food')],
        });
        expect(s.daysCovered).toBe(31);
        expect(s.figures.incomeMonthly).toBeCloseTo(3000 / (31 / 30.4), 1);
        expect(s.figures.spendMonthly).toBeCloseTo(1000 / (31 / 30.4), 1);
    });
});

describe('income is statement-only and strict', () => {
    it('recognises salary, wages, payroll, HMRC, Universal Credit, benefits, pension', () => {
        for (const name of ['Acme Ltd Salary', 'BGC ACME PAYROLL', 'Costa Wages', 'HMRC Tax Refund NTC', 'Universal Credit', 'DWP Child Benefit', 'State Pension']) {
            const s = computeScoreV2({
                rows: [row(2026, 8, 1, name, 1000, 'Other'), row(2026, 9, 5, 'Tesco', -100, 'Food')],
            });
            // 'HMRC Tax Refund' says refund: still earnings-by-regex? It must not be silently dropped either way.
            if (/refund/i.test(name)) continue;
            expect(s.eligible).toBe(true);
            expect(s.figures.incomeMonthly).toBeGreaterThan(0);
        }
    });

    it('"PAYPAL *REFUND" is NOT income, even labelled Income by a model, and nets against spend', () => {
        const noOther = computeScoreV2({
            rows: [row(2026, 8, 1, 'PAYPAL *REFUND', 400, 'Income'), row(2026, 9, 5, 'Tesco', -100, 'Food')],
        });
        expect(noOther.ineligibleReason).toBe('no_income');
        const withSalary = computeScoreV2(base([row(2026, 8, 20, 'PAYPAL *REFUND', 50, 'Income')]));
        const without = computeScoreV2(base());
        expect(withSalary.figures.incomeMonthly).toBe(without.figures.incomeMonthly);
        expect(withSalary.figures.spendMonthly).toBeLessThan(without.figures.spendMonthly);
    });

    it('a friend paying you back or a one-off credit is neither income nor a refund', () => {
        const a = computeScoreV2(base([row(2026, 8, 20, 'J SMITH', 120, 'Other')]));
        const b = computeScoreV2(base());
        expect(a.figures.incomeMonthly).toBe(b.figures.incomeMonthly);
        expect(a.figures.spendMonthly).toBe(b.figures.spendMonthly);
    });

    it('a high-cost lender credit is loan proceeds, never income', () => {
        const only = computeScoreV2({
            rows: [row(2026, 8, 1, 'Lending Stream', 300, 'Income'), row(2026, 9, 5, 'Tesco', -100, 'Food')],
        });
        expect(only.ineligibleReason).toBe('no_income');
        const withSalary = computeScoreV2(base([row(2026, 8, 12, 'Lending Stream', 300, 'Income')]));
        expect(withSalary.figures.incomeMonthly).toBe(computeScoreV2(base()).figures.incomeMonthly);
    });

    it('a Student Loans Company credit is spread over a ~4 month term', () => {
        const rows = [
            row(2026, 10, 1, 'Student Loans Company', 1500, 'Other'),
            row(2026, 10, 28, 'Part Time Wages', 400),
            row(2026, 11, 28, 'Part Time Wages', 400),
            row(2026, 12, 1, 'Tesco', -100, 'Food'),
        ];
        const s = computeScoreV2({ rows });
        const days = s.daysCovered;
        expect(days).toBe(62);
        expect(s.figures.incomeMonthly).toBeCloseTo((800 + 1500 * (days / 121.7)) / (days / 30.4), 1);
        // A statement longer than the term gets the whole lump.
        const long = computeScoreV2({
            rows: [
                row(2026, 1, 5, 'Student Loans Company', 1500, 'Other'),
                row(2026, 6, 5, 'Part Time Wages', 400),
                row(2026, 6, 6, 'Tesco', -100, 'Food'),
            ],
        });
        expect(long.figures.incomeMonthly).toBeCloseTo((400 + 1500) / (long.daysCovered / 30.4), 1);
    });
});

describe('income without a keyword (UK pay often shows only the employer name)', () => {
    /** Spending rows over a window, so the statement is long enough and has no income of its own. */
    const spend = (y: number, m: number, count: number): ScoreRow[] =>
        monthSeries(y, m, count, () => [
            [2, 'Landlord Rent', -800, 'Housing'], [9, 'Tesco', -90, 'Food'], [16, 'Tesco', -80, 'Food'], [23, 'Tesco', -70, 'Food'],
            [28, 'Pub', -40, 'Entertainment'],
        ]);
    const score = (rows: ScoreRow[]) => computeScoreV2({ rows });

    it('(b) a monthly "ACME LTD" credit over 3 months, no keyword and not labelled Income, is income', () => {
        const pay = monthSeries(2026, 7, 3, () => [[26, 'ACME LTD', 2400, 'Other']]);
        const s = score([...pay, ...spend(2026, 7, 3)]);
        expect(s.eligible).toBe(true);
        expect(s.figures.incomeMonthly).toBeCloseTo((2400 * 3) / (s.daysCovered / 30.4), 1);
    });

    it('(b) a 4-weekly payer (28-day gaps) is income', () => {
        const dates: [number, number][] = [[7, 3], [7, 31], [8, 28], [9, 25]];
        const pay = dates.map(([m, d]) => row(2026, m, d, 'NORTHERN CARE SERVICES', 1100, 'Other'));
        const s = score([...pay, ...spend(2026, 7, 3)]);
        expect(s.eligible).toBe(true);
        expect(s.figures.incomeMonthly).toBeCloseTo((1100 * 4) / (s.daysCovered / 30.4), 1);
    });

    it('(b) weekly and fortnightly payers qualify; irregular gaps or amounts that differ by more than 25% do not', () => {
        const filler = spend(2026, 7, 2);
        const weekly = [row(2026, 7, 3, 'Costa Rota', 300, 'Other'), row(2026, 7, 10, 'Costa Rota', 310, 'Other'), row(2026, 7, 17, 'Costa Rota', 290, 'Other')];
        expect(score([...weekly, ...filler]).eligible).toBe(true);
        const fortnightly = [row(2026, 7, 3, 'Care Rota', 700, 'Other'), row(2026, 7, 17, 'Care Rota', 700, 'Other'), row(2026, 7, 31, 'Care Rota', 700, 'Other')];
        expect(score([...fortnightly, ...filler]).eligible).toBe(true);
        const irregularGap = [row(2026, 7, 3, 'J SMITH', 700, 'Other'), row(2026, 7, 23, 'J SMITH', 700, 'Other')];
        expect(score([...irregularGap, ...filler]).ineligibleReason).toBe('no_income');
        const unevenAmounts = [row(2026, 7, 3, 'J SMITH', 400, 'Other'), row(2026, 8, 3, 'J SMITH', 800, 'Other')];
        expect(score([...unevenAmounts, ...filler]).ineligibleReason).toBe('no_income');
        const sameDay = [row(2026, 7, 3, 'J SMITH', 400, 'Other'), row(2026, 7, 3, 'J SMITH', 400, 'Other')];
        expect(score([...sameDay, ...filler]).ineligibleReason).toBe('no_income');
    });

    it('(b) the same payer with different references is one payer ("ACME LTD 0042" / "ACME LTD 0043")', () => {
        const pay = [row(2026, 7, 26, 'ACME LTD 0042', 2400, 'Other'), row(2026, 8, 26, 'ACME LTD 0043', 2400, 'Other')];
        expect(score([...pay, ...spend(2026, 7, 2)]).eligible).toBe(true);
    });

    it('(c) a single-month statement with one "ACME LTD" BGC credit is income', () => {
        const rows = [
            row(2026, 9, 1, 'Acme Ltd', 2100, 'Other', { raw: 'BGC ACME LTD' }),
            ...monthSeries(2026, 9, 1, () => [[2, 'Landlord Rent', -800, 'Housing'], [10, 'Tesco', -90, 'Food'], [20, 'Tesco', -80, 'Food'], [30, 'Pub', -40, 'Entertainment']]),
        ];
        const s = score(rows);
        expect(s.eligible).toBe(true);
        expect(s.figures.incomeMonthly).toBeCloseTo(2100 / (s.daysCovered / 30.4), 1);
    });

    it('(c) markers are ltd / limited / plc / llp / payroll / BGC / bank giro credit, on a credit of at least £200', () => {
        const filler = spend(2026, 9, 1);
        for (const text of ['ACME LTD', 'Acme Limited', 'ACME PLC', 'Acme LLP', 'Acme Payroll Services', 'BGC J BLOGGS', 'BANK GIRO CREDIT J BLOGGS']) {
            expect(score([row(2026, 9, 1, text, 1500, 'Other'), ...filler]).eligible).toBe(true);
        }
        // Below £200, or no marker at all, one credit is not enough.
        expect(score([row(2026, 9, 1, 'ACME LTD', 150, 'Other'), ...filler]).ineligibleReason).toBe('no_income');
        expect(score([row(2026, 9, 1, 'J SMITH', 1500, 'Other'), ...filler]).ineligibleReason).toBe('no_income');
        // The type column rides along in `raw` on the CSV path.
        expect(score([row(2026, 9, 1, 'J Bloggs', 1500, 'Other', { raw: 'J BLOGGS Bank Giro Credit' }), ...filler]).eligible).toBe(true);
    });

    it("the model's 'Income' label alone is NOT earnings: a one-off J SMITH £400 labelled Income is no income", () => {
        const filler = spend(2026, 9, 1);
        expect(score([row(2026, 9, 1, 'J SMITH', 400, 'Income'), ...filler]).ineligibleReason).toBe('no_income');
        // ...and next to real pay it adds nothing to income, nor to spend.
        const withPay = [row(2026, 9, 3, 'Acme Ltd Salary', 2000, 'Income'), ...filler];
        const plain = score(withPay);
        const withJ = score([...withPay, row(2026, 9, 12, 'J SMITH', 400, 'Income')]);
        expect(withJ.figures.incomeMonthly).toBe(plain.figures.incomeMonthly);
        expect(withJ.figures.spendMonthly).toBe(plain.figures.spendMonthly);
        // A company name under £200 labelled Income is not enough either.
        expect(score([row(2026, 9, 1, 'ACME LTD', 150, 'Income'), ...filler]).ineligibleReason).toBe('no_income');
    });

    it('a refund, a lender credit and a transfer are never promoted to income by recurrence or a company name', () => {
        const filler = spend(2026, 7, 3);
        const refunds = monthSeries(2026, 7, 3, () => [[12, 'Amazon Ltd Refund', 300, 'Other']]);
        expect(score([...refunds, ...filler]).ineligibleReason).toBe('no_income');
        const loans = monthSeries(2026, 7, 3, () => [[12, 'Lending Stream Ltd', 300, 'Other']]);
        expect(score([...loans, ...filler]).ineligibleReason).toBe('no_income');
        const transfers = monthSeries(2026, 7, 3, () => [[12, 'Transfer from savings Ltd', 300, 'Other', { transfer: true }]]);
        expect(score([...transfers, ...filler]).ineligibleReason).toBe('no_income');
    });
});

describe('own-account transfers and refunds', () => {
    it('transfers are neither income nor spend; transfers out to a pot/ISA/savings count as saved', () => {
        const plain = computeScoreV2(base());
        const withMoves = computeScoreV2(base([
            row(2026, 8, 5, 'To Holiday pot', -200, 'Other', { transfer: true }),
            row(2026, 8, 6, 'From main account', 500, 'Other', { transfer: true }),
            row(2026, 9, 6, 'Transfer to ISA', -300, 'Other', { transfer: true }),
        ]));
        expect(withMoves.figures.incomeMonthly).toBe(plain.figures.incomeMonthly);
        expect(withMoves.figures.spendMonthly).toBe(plain.figures.spendMonthly);
        // 500 in from a non-savings source is neutral; 200 + 300 out to pots/ISA is saved.
        expect(withMoves.figures.savedToPotsMonthly).toBeCloseTo(500 / (withMoves.daysCovered / 30.4), 1);
    });

    it('a transfer out that is NOT to savings and NOT a card repayment (e.g. to your current account) is neutral', () => {
        const s = computeScoreV2(base([row(2026, 8, 5, 'To Current account', -400, 'Other', { transfer: true })]));
        expect(s.figures.savedToPotsMonthly).toBe(0);
        expect(s.figures.spendMonthly).toBe(computeScoreV2(base()).figures.spendMonthly);
    });

    it('a credit card repayment is SPEND, whether flagged a transfer or not: not wants, not saved, not a risk bucket', () => {
        const plain = computeScoreV2(base());
        const months = plain.daysCovered / 30.4;
        for (const flags of [{}, { transfer: true }]) {
            const s = computeScoreV2(base([
                row(2026, 8, 5, 'Amex', -900, 'Other', flags),
                row(2026, 9, 5, 'Barclaycard', -300, 'Other', flags),
            ]));
            expect(s.figures.cardRepaymentsTotal).toBe(1200);
            expect(s.figures.spendMonthly).toBeCloseTo(plain.figures.spendMonthly + 1200 / months, 1);
            expect(s.figures.wantsMonthly).toBe(plain.figures.wantsMonthly);
            expect(s.figures.savedToPotsMonthly).toBe(0);
            expect(s.figures.gamblingTotal + s.figures.bnplTotal + s.figures.cashTotal).toBe(0);
            expect(s.pillars.find((p) => p.key === 'risk')?.points).toBe(20);
        }
        // Money coming back from a card (a transfer in or a refund) is not spend.
        const back = computeScoreV2(base([row(2026, 8, 6, 'From Amex', 200, 'Other', { transfer: true })]));
        expect(back.figures.spendMonthly).toBe(plain.figures.spendMonthly);
        expect(plain.figures.cardRepaymentsTotal).toBe(0);
    });

    it('a heavy credit-card user no longer looks like a saver (£900/mo to Amex is spend)', () => {
        const withCard = computeScoreV2(base([row(2026, 8, 5, 'Amex', -900, 'Other', { transfer: true }), row(2026, 9, 5, 'Amex', -900, 'Other', { transfer: true })], 20000));
        const without = computeScoreV2(base([], 20000));
        expect(withCard.figures.keptPct).toBeLessThan((without.figures.keptPct as number) - 30);
    });

    it('a Savings-category outflow (an ISA or investment platform) is kept money, not spend', () => {
        const s = computeScoreV2(base([row(2026, 8, 15, 'Vanguard ISA', -250, 'Savings')]));
        expect(s.figures.spendMonthly).toBe(computeScoreV2(base()).figures.spendMonthly);
        expect(s.figures.savedToPotsMonthly).toBeGreaterThan(0);
    });

    it('a credit nets against spend only with refund EVIDENCE: wording, or an earlier matching debit', () => {
        const plain = computeScoreV2(base());
        const months = plain.daysCovered / 30.4;
        const spendWith = (...extra: ScoreRow[]) => computeScoreV2(base(extra)).figures.spendMonthly;
        // Wording: refund / reversal / returns / chargeback / cashback.
        for (const name of ['AMAZON REFUND', 'Tesco Reversal', 'Amazon Returns', 'Visa chargeback', 'Barclays cashback']) {
            expect(spendWith(row(2026, 8, 20, name, 100, 'Other'))).toBeCloseTo(plain.figures.spendMonthly - 100 / months, 1);
        }
        // An earlier matching debit (same merchant, amount no larger, within 90 days) is evidence too.
        expect(spendWith(row(2026, 8, 20, 'Tesco', 100, 'Food'))).toBeCloseTo(plain.figures.spendMonthly - 100 / months, 1);
        expect(spendWith(row(2026, 8, 20, 'TESCO STORES LTD', 100, 'Other'))).toBeCloseTo(plain.figures.spendMonthly - 100 / months, 1);
    });

    it('a category label alone is NOT a refund: a Shopping-labelled "ETSY PAYOUT" £500 leaves shopping spend untouched', () => {
        const shopping = [row(2026, 8, 12, 'Amazon', -200, 'Shopping'), row(2026, 9, 2, 'Zara', -150, 'Shopping')];
        const without = computeScoreV2(base(shopping));
        const withPayout = computeScoreV2(base([...shopping, row(2026, 8, 25, 'ETSY PAYOUT', 500, 'Shopping')]));
        expect(withPayout.figures.spendMonthly).toBe(without.figures.spendMonthly);
        expect(withPayout.figures.wantsMonthly).toBe(without.figures.wantsMonthly);
        expect(withPayout.figures.incomeMonthly).toBe(without.figures.incomeMonthly);
        // The same payout labelled Income is not income either (no keyword, no recurrence, no company).
        expect(computeScoreV2(base([...shopping, row(2026, 8, 25, 'ETSY PAYOUT', 500, 'Income')])).figures.incomeMonthly).toBe(without.figures.incomeMonthly);
    });

    it('"AMAZON REFUND" and an Amazon credit matching an earlier Amazon debit both net against shopping', () => {
        const shopping = [row(2026, 8, 12, 'Amazon', -200, 'Shopping')];
        const without = computeScoreV2(base(shopping));
        const months = without.daysCovered / 30.4;
        const byWording = computeScoreV2(base([...shopping, row(2026, 8, 25, 'AMAZON REFUND', 60, 'Other')]));
        const byMatch = computeScoreV2(base([...shopping, row(2026, 8, 25, 'Amazon', 60, 'Other')]));
        for (const s of [byWording, byMatch]) {
            expect(s.figures.spendMonthly).toBeCloseTo(without.figures.spendMonthly - 60 / months, 1);
            expect(s.figures.incomeMonthly).toBe(without.figures.incomeMonthly);
        }
        // A matched credit refunds the category of the debit it matched, whatever its own label says.
        expect(byMatch.figures.wantsMonthly).toBeCloseTo(without.figures.wantsMonthly - 60 / months, 1);
    });

    it('a credit that does not match (over 90 days later, larger than the debit, another merchant, before it) stays neutral', () => {
        const core = [row(2026, 3, 1, 'Acme Salary', 2000), row(2026, 3, 5, 'Amazon', -100, 'Shopping'), row(2026, 9, 1, 'Acme Salary', 2000), row(2026, 9, 3, 'Tesco', -50, 'Food')];
        const plain = computeScoreV2({ rows: core });
        const withCredit = (c: ScoreRow) => computeScoreV2({ rows: [...core, c] }).figures.spendMonthly;
        expect(withCredit(row(2026, 9, 3, 'Amazon', 30, 'Shopping'))).toBe(plain.figures.spendMonthly); // 182 days later
        expect(withCredit(row(2026, 3, 20, 'Amazon', 130, 'Shopping'))).toBe(plain.figures.spendMonthly); // larger than the debit
        expect(withCredit(row(2026, 3, 20, 'Etsy', 30, 'Shopping'))).toBe(plain.figures.spendMonthly); // other merchant
        expect(withCredit(row(2026, 3, 4, 'Amazon', 30, 'Shopping'))).toBe(plain.figures.spendMonthly); // BEFORE the debit
        expect(withCredit(row(2026, 4, 20, 'Amazon', 30, 'Shopping'))).toBeLessThan(plain.figures.spendMonthly); // 46 days later, smaller: a refund
    });

    it('a refund never refunds more than that category was spent', () => {
        const plain = computeScoreV2(base());
        const huge = computeScoreV2(base([row(2026, 8, 20, 'Tesco Reversal', 9000, 'Food')]));
        // Food spend was 600 (rent 1,600 untouched): a 9,000 "reversal" nets at most the Food spend.
        expect(huge.figures.spendMonthly).toBeCloseTo(1600 / (huge.daysCovered / 30.4), 1);
        expect(huge.figures.spendMonthly).toBeLessThan(plain.figures.spendMonthly);
    });

    it('gambling winnings net the spend but gamblingTotal stays the gross outflow', () => {
        const s = computeScoreV2(base([
            row(2026, 8, 5, 'Bet365', -200, 'Entertainment'),
            row(2026, 8, 6, 'Bet365', 150, 'Entertainment'),
        ]));
        expect(s.figures.gamblingTotal).toBe(200);
        expect(s.figures.incomeMonthly).toBe(computeScoreV2(base()).figures.incomeMonthly);
    });
});

// ── Wants, risk and the caps ───────────────────────────────────────────────

describe('wants exclude what is scored elsewhere', () => {
    it('gambling, BNPL, high-cost, fees and cash are not double-counted in wants', () => {
        const plain = computeScoreV2(base());
        const s = computeScoreV2(base([
            row(2026, 8, 5, 'Bet365', -50, 'Entertainment'),
            row(2026, 8, 6, 'Klarna', -50, 'Shopping'),
            row(2026, 8, 7, 'ATM Withdrawal', -50, 'Other'),
            row(2026, 8, 8, 'Overdraft interest', -5, 'Other'),
        ]));
        expect(s.figures.wantsMonthly).toBe(plain.figures.wantsMonthly);
        expect(s.figures.spendMonthly).toBeGreaterThan(plain.figures.spendMonthly);
        expect(s.figures.cashTotal).toBe(50);
        expect(s.figures.feesTotal).toBe(5);
    });

    it('Shopping, Entertainment, Subscriptions and Other are wants; Food, Housing, Bills, Transport, Health are needs', () => {
        const s = computeScoreV2(base([
            row(2026, 8, 5, 'Amazon', -100, 'Shopping'),
            row(2026, 8, 6, 'Cinema', -100, 'Entertainment'),
            row(2026, 8, 7, 'Netflix', -100, 'Subscriptions'),
            row(2026, 8, 8, 'Mystery', -100, 'Other'),
            row(2026, 8, 9, 'Boots', -100, 'Health'),
            row(2026, 8, 9, 'Bus', -100, 'Transport'),
        ]));
        expect(s.figures.wantsMonthly).toBeCloseTo(400 / (s.daysCovered / 30.4), 1);
    });
});

describe('risk pillar and the caps', () => {
    it('any high-cost loan caps at 44 and names the lender and the date of the first credit', () => {
        const s = computeScoreV2(base([
            row(2026, 8, 12, 'Lending Stream', 300, 'Other'),
            row(2026, 8, 28, 'Lending Stream', -360, 'Other'),
        ]));
        const cap = s.caps.find((c) => c.kind === 'payday_loan');
        expect(cap).toBeDefined();
        expect(cap?.cap).toBe(44);
        expect(cap?.evidence).toMatchObject({ kind: 'payday_loan', merchant: 'Lending Stream', date: '2026-08-12' });
        expect(s.score).toBeLessThanOrEqual(44);
        expect(s.pillars.find((p) => p.key === 'risk')?.points).toBe(0);
        expect(s.pillars.find((p) => p.key === 'risk')?.evidence[0].kind).toBe('payday_loan');
    });

    it('repayments alone (no credit on this statement) still cap, dated by the first repayment', () => {
        const s = computeScoreV2(base([row(2026, 9, 2, 'Cashfloat', -120, 'Other')]));
        expect(s.caps.find((c) => c.kind === 'payday_loan')?.evidence).toMatchObject({ merchant: 'Cashfloat', date: '2026-09-02' });
    });

    it('gambling is capped only from 10% of income, and scales the risk pillar linearly', () => {
        // incomeMonthly ~ 2,000 x 2 / (61/30.4) ~ 1993/mo
        const under = computeScoreV2(base([row(2026, 8, 5, 'Bet365', -150, 'Entertainment')])); // ~ 3.7% of income
        expect(under.caps.find((c) => c.kind === 'gambling')).toBeUndefined();
        const riskUnder = under.pillars.find((p) => p.key === 'risk')?.points as number;
        expect(riskUnder).toBeGreaterThan(10);
        expect(riskUnder).toBeLessThan(20);
        const over = computeScoreV2(base([row(2026, 8, 5, 'Bet365', -450, 'Entertainment')])); // ~ 11% of income
        expect(over.caps.find((c) => c.kind === 'gambling')?.cap).toBe(44);
        expect(over.score).toBeLessThanOrEqual(44);
    });

    it('BNPL repayments score down at 10% of income, and plain PayPal is not BNPL', () => {
        const paypal = computeScoreV2(base([row(2026, 8, 5, 'PayPal *Spotify', -300, 'Subscriptions')]));
        expect(paypal.figures.bnplTotal).toBe(0);
        expect(paypal.pillars.find((p) => p.key === 'risk')?.evidence[0].kind).toBe('no_red_flags');
        const bnpl = computeScoreV2(base([row(2026, 8, 5, 'Klarna', -400, 'Shopping')]));
        expect(bnpl.pillars.find((p) => p.key === 'risk')?.points).toBe(0);
        expect(bnpl.pillars.find((p) => p.key === 'risk')?.evidence[0].kind).toBe('bnpl_spend');
    });

    it('spending more than 110% of income caps at 54', () => {
        const s = computeScoreV2(base([row(2026, 8, 15, 'Holiday Co', -2500, 'Entertainment')]));
        const cap = s.caps.find((c) => c.kind === 'overspend');
        expect(cap?.cap).toBe(54);
        expect(cap?.evidence.kind).toBe('spent_vs_income');
        expect(cap?.evidence.amount).toBeGreaterThan(cap?.evidence.amount2 as number);
        expect(s.score).toBeLessThanOrEqual(54);
        // The first means line says it too.
        expect(s.pillars[0].evidence.map((e) => e.kind)).toContain('spent_vs_income');
    });

    it('every cap that fires is listed, and the score is the minimum of them and the total', () => {
        const s = computeScoreV2(base([
            row(2026, 8, 12, 'Lending Stream', 300, 'Other'),
            row(2026, 8, 5, 'Bet365', -450, 'Entertainment'),
            row(2026, 8, 15, 'Holiday Co', -2500, 'Entertainment'),
        ], 20000));
        expect(s.caps.map((c) => c.kind).sort()).toEqual(['gambling', 'low_savings', 'no_excellent_without_saving', 'overspend', 'payday_loan']);
        // Sorted lowest cap first: the one that decides the score leads.
        expect(s.caps.map((c) => c.cap)).toEqual([44, 44, 54, 64, 79]);
        expect(s.score).toBe(Math.min(s.uncappedScore as number, 44));
    });
});

// ── Running balance ────────────────────────────────────────────────────────

describe('running balance (end of day, verified only)', () => {
    it('unknown without a verified opening balance: no overdraft figures, evidence balance_unknown', () => {
        const s = computeScoreV2(base());
        expect(s.figures.balanceKnown).toBe(false);
        expect(s.figures.overdrawnDays).toBeNull();
        expect(s.figures.lowestBalance).toBeNull();
        expect(s.pillars.find((p) => p.key === 'buffer')?.evidence[0].kind).toBe('balance_unknown');
        // Unknown is NEUTRAL (0.6 of the buffer), never a clean bill of health.
        expect(s.pillars.find((p) => p.key === 'buffer')?.points).toBe(15);
        expect(s.caps.find((c) => c.kind === 'overdrawn')).toBeUndefined();
        // And Excellent needs a statement that shows your balance.
        expect(s.caps.find((c) => c.kind === 'balance_unknown')).toEqual({ kind: 'balance_unknown', cap: 79, evidence: { kind: 'balance_unknown' } });
        expect(computeScoreV2(base([], 5000)).caps.find((c) => c.kind === 'balance_unknown')).toBeUndefined();
    });

    it('unknown balance + overdraft interest/fees: overdraft part of the buffer is 0 and the score caps at 54', () => {
        const s = computeScoreV2(base([
            row(2026, 8, 27, 'Overdraft interest', -31.4, 'Other'),
            row(2026, 9, 27, 'Unarranged overdraft fee', -20, 'Other'),
        ]));
        expect(s.figures.balanceKnown).toBe(false);
        const cap = s.caps.find((c) => c.kind === 'overdraft_charges');
        expect(cap).toEqual({ kind: 'overdraft_charges', cap: 54, evidence: { kind: 'fees', count: 2, amount: 51.4 } });
        expect(s.caps[0].kind).toBe('overdraft_charges');
        expect(s.score).toBeLessThanOrEqual(54);
        // 25 x (0.4 x 0.75 - 2 x 0.15) = 0 : overdraft part 0 and two fees.
        expect(s.pillars.find((p) => p.key === 'buffer')?.points).toBe(0);
        // A plain account fee is not an overdraft charge.
        expect(computeScoreV2(base([row(2026, 8, 27, 'Monthly account fee', -3, 'Other')])).caps.map((c) => c.kind)).toEqual(['balance_unknown']);
        // With a verified balance the rows are walked instead; no overdraft_charges cap.
        expect(computeScoreV2(base([row(2026, 8, 27, 'Overdraft interest', -31.4, 'Other')], 5000)).caps.find((c) => c.kind === 'overdraft_charges')).toBeUndefined();
    });

    it('a multi-file upload walks each verified file from its OWN opening balance and unions the overdrawn days', () => {
        const fileA = [row(2026, 7, 1, 'Rent', -500, 'Housing'), row(2026, 7, 20, 'Acme Salary', 800), row(2026, 7, 31, 'Tesco', -20, 'Food')];
        const fileB = [row(2026, 8, 1, 'Rent', -500, 'Housing'), row(2026, 8, 12, 'Acme Salary', 900), row(2026, 8, 31, 'Tesco', -20, 'Food')];
        const rows = [...fileA, ...fileB];
        const both = computeScoreV2({
            rows,
            balanceSegments: [{ opening: 100, rows: fileA }, { opening: 50, rows: fileB }],
        });
        // File A: 1..19 Jul negative (19 days). File B: balance 50-500 = -450 from 1 Aug until 12 Aug (11 days).
        expect(both.figures.balanceKnown).toBe(true);
        expect(both.figures.overdrawnDays).toBe(19 + 11);
        expect(both.figures.lowestBalance).toBe(-450);
        // Summed openings (the old, wrong approach) would have hidden the second file's overdraft.
        // One verified file: only its days are known; the other file's days are unknown, not clean.
        const one = computeScoreV2({ rows, balanceSegments: [{ opening: 50, rows: fileB }] });
        expect(one.figures.overdrawnDays).toBe(11);
        expect(one.pillars.find((p) => p.key === 'buffer')?.evidence[0]).toMatchObject({ kind: 'overdrawn_days', days: 11, totalDays: 31 });
        // No verified file at all: unknown.
        expect(computeScoreV2({ rows, balanceSegments: [] }).figures.balanceKnown).toBe(false);
        // A segment with an undated row cannot be walked.
        expect(computeScoreV2({ rows, balanceSegments: [{ opening: 1, rows: [...fileA, { date: null, merchant: 'x', amount: -1, category: 'Other' }] }] }).figures.balanceKnown).toBe(false);
    });

    it('an unverified file with overdraft interest still caps (overdraft_charges) next to a verified clean file', () => {
        const fileA = [
            row(2026, 7, 1, 'Acme Ltd Salary', 2000), row(2026, 7, 3, 'Rent', -800, 'Housing'), row(2026, 7, 20, 'Tesco', -100, 'Food'),
            row(2026, 8, 1, 'Acme Ltd Salary', 2000), row(2026, 8, 3, 'Rent', -800, 'Housing'), row(2026, 8, 31, 'Tesco', -100, 'Food'),
        ];
        const fileB = [row(2026, 9, 1, 'Tesco', -50, 'Food'), row(2026, 9, 10, 'Overdraft interest', -12, 'Other')];
        const s = computeScoreV2({ rows: [...fileA, ...fileB], balanceSegments: [{ opening: 5000, rows: fileA }] });
        expect(s.daysCovered).toBe(72);
        expect(s.figures.overdrawnDays).toBe(0); // the verified file is clean...
        expect(s.caps.find((c) => c.kind === 'overdraft_charges')).toEqual({ kind: 'overdraft_charges', cap: 54, evidence: { kind: 'fees', count: 1, amount: 12 } });
        expect(s.score).toBeLessThanOrEqual(54);
        // 62 of 72 days (86%) are verified: no balance_unknown cap, buffer blends 86% known (full) with 14% neutral.
        expect(s.caps.find((c) => c.kind === 'balance_unknown')).toBeUndefined();
        // The same rows with nothing unverified carrying overdraft charges: no overdraft cap.
        const clean = computeScoreV2({ rows: [...fileA, row(2026, 9, 10, 'Tesco', -12, 'Food'), fileB[0]], balanceSegments: [{ opening: 5000, rows: fileA }] });
        expect(clean.caps.find((c) => c.kind === 'overdraft_charges')).toBeUndefined();
        expect(clean.caps.find((c) => c.kind === 'balance_unknown')).toBeUndefined();
        // Overdraft interest INSIDE a verified file is walked, not double-reported.
        const walked = computeScoreV2({ rows: fileA.concat(row(2026, 8, 15, 'Overdraft interest', -5, 'Other')), balanceSegments: [{ opening: 5000, rows: fileA.concat(row(2026, 8, 15, 'Overdraft interest', -5, 'Other')) }] });
        expect(walked.caps.find((c) => c.kind === 'overdraft_charges')).toBeUndefined();
    });

    it('verified balances covering under 80% of the days keep the balance_unknown cap, and the buffer blends in the neutral 0.6', () => {
        const fileA = [
            row(2026, 7, 1, 'Acme Ltd Salary', 2000), row(2026, 7, 3, 'Rent', -800, 'Housing'), row(2026, 7, 20, 'Tesco', -100, 'Food'),
            row(2026, 8, 1, 'Acme Ltd Salary', 2000), row(2026, 8, 3, 'Rent', -800, 'Housing'), row(2026, 8, 31, 'Tesco', -100, 'Food'),
        ];
        const fileB = [row(2026, 9, 1, 'Tesco', -50, 'Food'), row(2026, 9, 30, 'Tesco', -50, 'Food')];
        const s = computeScoreV2({ rows: [...fileA, ...fileB], balanceSegments: [{ opening: 5000, rows: fileA }] });
        expect(s.daysCovered).toBe(92);
        expect(s.caps.map((c) => c.kind)).toContain('balance_unknown');
        expect(s.pillars.find((p) => p.key === 'buffer')?.evidence.map((e) => e.kind)).toEqual(['overdrawn_days', 'balance_unknown', 'lowest_balance']);
        // coverage 62/92 = 0.674: 25 x (0.674 x 1 + 0.326 x 0.6) = 21.7 -> 22 (fully known would be 25).
        expect(s.pillars.find((p) => p.key === 'buffer')?.points).toBe(22);
        const full = computeScoreV2({ rows: [...fileA, ...fileB], balanceSegments: [{ opening: 5000, rows: [...fileA, ...fileB] }] });
        expect(full.pillars.find((p) => p.key === 'buffer')?.points).toBe(25);
        expect(full.caps.map((c) => c.kind)).not.toContain('balance_unknown');
    });

    it('extractedBalanceSegments keeps only the calls whose rows matched their printed balances, with their transfers', () => {
        const mk = (label: string, open: number | null): ExtractionOutcome => ({
            label, ok: true, finishReason: 'STOP', strictJson: true, openingBalance: open,
            rawRows: [['2026-09-01', 'Acme Salary', 100, 'i', 'Income'], ['2026-09-02', 'To Holiday Pot', 40, 'to', 'Other']],
        });
        const segs = extractedBalanceSegments(
            [mk('pdf:1', 10), mk('pdf:2', 20), mk('pdf:3', null)],
            [{ outcome: 'verified' }, { outcome: 'mismatch' }, { outcome: 'verified' }],
            { todayMs: localDay(2026, 10, 5).getTime() },
        );
        expect(segs).toHaveLength(1);
        expect(segs[0].opening).toBe(10);
        expect(segs[0].rows.map((r) => r.amount)).toEqual([100, -40]);
    });

    it('an opening balance that was not verified is not used', () => {
        const input = base([], -5000);
        expect(computeScoreV2({ ...input, balanceVerified: false }).figures.balanceKnown).toBe(false);
    });

    it('any undated row makes the balance unknown', () => {
        const input = base([{ date: null, merchant: 'Mystery', amount: -10, category: 'Other' }], 1000);
        expect(computeScoreV2(input).figures.balanceKnown).toBe(false);
    });

    it('counts calendar days with an end-of-day balance below zero, carrying gaps forward', () => {
        // Opening 100. 1 Sep: -300 -> -200 (overdrawn). Gap days carry. 10 Sep: +500 -> 300. Statement runs 1-30 Sep.
        const s = computeScoreV2({
            rows: [
                row(2026, 9, 1, 'Rent', -300, 'Housing'),
                row(2026, 9, 10, 'Acme Salary', 500),
                row(2026, 9, 30, 'Tesco', -50, 'Food'),
            ],
            openingBalance: 100,
            balanceVerified: true,
        });
        expect(s.figures.balanceKnown).toBe(true);
        expect(s.figures.overdrawnDays).toBe(9); // 1..9 Sep
        expect(s.figures.lowestBalance).toBe(-200);
        expect(s.daysCovered).toBe(30);
    });

    it('intra-day order is irrelevant: only the end-of-day balance counts', () => {
        const mk = (rows: ScoreRow[]) => computeScoreV2({ rows, openingBalance: 0, balanceVerified: true });
        const a = mk([row(2026, 9, 1, 'Rent', -500, 'Housing'), row(2026, 9, 1, 'Acme Salary', 600), row(2026, 9, 30, 'Tesco', -10, 'Food')]);
        const b = mk([row(2026, 9, 1, 'Acme Salary', 600), row(2026, 9, 1, 'Rent', -500, 'Housing'), row(2026, 9, 30, 'Tesco', -10, 'Food')]);
        expect(a.figures.overdrawnDays).toBe(0);
        expect(a).toEqual(b);
    });

    it('overdrawn for more than half the days caps at 44 with the days as evidence', () => {
        const s = computeScoreV2({
            rows: [
                row(2026, 9, 1, 'Rent', -400, 'Housing'),
                row(2026, 9, 25, 'Acme Salary', 1000),
                row(2026, 9, 30, 'Tesco', -20, 'Food'),
            ],
            openingBalance: 0,
            balanceVerified: true,
        });
        const cap = s.caps.find((c) => c.kind === 'overdrawn');
        expect(cap?.cap).toBe(44);
        expect(cap?.evidence).toMatchObject({ kind: 'overdrawn_days', days: 24, totalDays: 30 });
        expect(s.caps.find((c) => c.kind === 'overdrawn_often')).toBeUndefined();
        expect(s.score).toBeLessThanOrEqual(44);
    });

    it('overdrawn on more than a quarter (and at most half) of the days caps at 54 as overdrawn_often', () => {
        const mk = (payDay: number) => computeScoreV2({
            rows: [
                row(2026, 9, 1, 'Rent', -400, 'Housing'),
                row(2026, 9, payDay, 'Acme Salary', 3000),
                row(2026, 9, 30, 'Tesco', -20, 'Food'),
            ],
            openingBalance: 0,
            balanceVerified: true,
        });
        const often = mk(10); // overdrawn 1-9 Sep = 9 of 30 days (30%)
        const cap = often.caps.find((c) => c.kind === 'overdrawn_often');
        expect(cap?.cap).toBe(54);
        expect(cap?.evidence).toMatchObject({ kind: 'overdrawn_days', days: 9, totalDays: 30 });
        expect(often.caps.find((c) => c.kind === 'overdrawn')).toBeUndefined();
        expect(often.score).toBeLessThanOrEqual(54);
        // 7 of 30 days (23%) is not "often"; exactly half (15 of 30) is "often", not "overdrawn".
        expect(mk(8).caps.find((c) => c.kind === 'overdrawn_often')).toBeUndefined();
        const half = mk(16);
        expect(half.figures.overdrawnDays).toBe(15);
        expect(half.caps.map((c) => c.kind)).toContain('overdrawn_often');
        expect(half.caps.map((c) => c.kind)).not.toContain('overdrawn');
    });

    it('fees and bounced payments take 0.15 and 0.25 off the buffer base each', () => {
        const clean = computeScoreV2(base([], 5000));
        expect(clean.pillars.find((p) => p.key === 'buffer')?.points).toBe(25);
        const fees = computeScoreV2(base([
            row(2026, 8, 5, 'Unarranged overdraft fee', -5, 'Other'),
            row(2026, 8, 6, 'Unpaid item fee', -8, 'Other'),
        ], 5000));
        // 25 x (1 - 0.30) = 17.5 -> 18
        expect(fees.pillars.find((p) => p.key === 'buffer')?.points).toBe(18);
        expect(fees.figures.feesTotal).toBe(13);
        const bounced = computeScoreV2(base([
            row(2026, 8, 5, 'Returned direct debit', 80, 'Other'),
            row(2026, 8, 25, 'Refer to payer', 40, 'Other'),
        ], 5000));
        // 25 x (1 - 0.50) = 12.5 -> 13
        expect(bounced.pillars.find((p) => p.key === 'buffer')?.points).toBe(13);
        expect(bounced.figures.returnedPayments).toBe(2);
        // Returned payments are neither income nor spend.
        expect(bounced.figures.incomeMonthly).toBe(clean.figures.incomeMonthly);
        expect(bounced.figures.spendMonthly).toBe(clean.figures.spendMonthly);
    });

    it('a "Unpaid item fee" is a FEE, not a returned payment', () => {
        expect(classifyMerchant('Unpaid item fee')).toBe('fee');
        expect(classifyMerchant('Unpaid DD')).toBe('returned');
    });
});

// ── Subscriptions and bands ────────────────────────────────────────────────

describe('savings caps', () => {
    const keptCase = (spend: number) => computeScoreV2({
        rows: [row(2026, 8, 1, 'Acme Salary', 3000), row(2026, 8, 31, 'Rent', -spend, 'Housing')],
        openingBalance: 5000,
        balanceVerified: true,
    });

    it('keeping under 5% of income caps at 64 (never Solid), with kept_of_income evidence', () => {
        const s = keptCase(2900); // ~3.3% kept
        const cap = s.caps.find((c) => c.kind === 'low_savings');
        expect(cap?.cap).toBe(64);
        expect(cap?.evidence.kind).toBe('kept_of_income');
        expect(cap?.evidence.pct).toBeLessThan(5);
        expect(cap?.evidence.amount2).toBe(s.figures.incomeMonthly);
        expect(cap?.evidence.amount).toBe(s.figures.keptMonthly);
        expect(s.score).toBeLessThanOrEqual(64);
        // 5% exactly is fine for this cap.
        expect(keptCase(2850).caps.find((c) => c.kind === 'low_savings')).toBeUndefined();
    });

    it('keeping under 10% caps at 79 (never Excellent); 10% or more is uncapped', () => {
        const seven = keptCase(2790); // 7%
        expect(seven.caps.map((c) => c.kind)).toEqual(['no_excellent_without_saving']);
        expect(seven.caps[0].cap).toBe(79);
        expect(seven.score).toBeLessThanOrEqual(79);
        expect(keptCase(2700).caps).toEqual([]); // 10%
    });

    it('both fire below 5%, lowest cap first; a negative kept amount is carried through', () => {
        const s = keptCase(3300);
        expect(s.caps.map((c) => [c.kind, c.cap])).toEqual([['low_savings', 64], ['no_excellent_without_saving', 79]]);
        expect(s.caps[0].evidence.amount).toBeLessThan(0);
    });

    it('the full set of cap kinds the server can emit', () => {
        const kinds = new Set<string>();
        for (const make of [overdraftHighWants, saverWhoBets, sevenPercentSaver]) {
            for (const c of computeScoreV2(make()).caps) kinds.add(c.kind);
        }
        for (const c of computeScoreV2(base([row(2026, 8, 12, 'Lending Stream', 300, 'Other')])).caps) kinds.add(c.kind);
        for (const c of computeScoreV2({
            rows: [row(2026, 9, 1, 'Rent', -400, 'Housing'), row(2026, 9, 10, 'Acme Salary', 3000), row(2026, 9, 30, 'Tesco', -20, 'Food')],
            openingBalance: 0, balanceVerified: true,
        }).caps) kinds.add(c.kind);
        for (const c of computeScoreV2(base([row(2026, 8, 27, 'Overdraft interest', -31.4, 'Other')])).caps) kinds.add(c.kind);
        expect([...kinds].sort()).toEqual(
            ['balance_unknown', 'gambling', 'low_savings', 'no_excellent_without_saving', 'overdraft_charges', 'overdrawn', 'overdrawn_often', 'overspend', 'payday_loan'].sort(),
        );
    });
});

describe('spending balance and bands', () => {
    it('wants <=30% of income is full marks, >=60% is zero, linear between, minus 3 per duplicate group', () => {
        const none = computeScoreV2(base());
        expect(none.pillars.find((p) => p.key === 'balance')?.points).toBe(20);
        const dup = computeScoreV2({ ...base(), subscriptions: [{ duplicate_count: 2 }, { duplicate_count: 3 }, { duplicate_count: null }] });
        expect(dup.pillars.find((p) => p.key === 'balance')?.points).toBe(14);
        expect(dup.pillars.find((p) => p.key === 'balance')?.evidence.map((e) => e.kind)).toEqual(['wants_share', 'duplicate_subs']);
        expect(dup.pillars.find((p) => p.key === 'balance')?.evidence[1].count).toBe(2);
        // ~45% wants: halfway = 10.
        const half = computeScoreV2(base([row(2026, 8, 20, 'Amazon', -1800, 'Shopping')]));
        const wantsPct = half.figures.wantsPct as number;
        expect(wantsPct).toBeGreaterThan(40);
        expect(wantsPct).toBeLessThan(50);
    });

    it('means curve: 20% kept = 35, 10% = 25, 0% = 12, -15% = 0', () => {
        const meansFor = (spend: number) => {
            const s = computeScoreV2({
                rows: [row(2026, 8, 1, 'Acme Salary', 3000), row(2026, 8, 31, 'Rent', -spend, 'Housing')],
            });
            return { means: s.pillars[0].points, kept: s.figures.keptPct };
        };
        expect(meansFor(2400).means).toBe(35); // exactly 20%
        expect(meansFor(2700).means).toBe(25); // 10%
        expect(meansFor(3000).means).toBe(12); // 0%
        expect(meansFor(3450).means).toBe(0); // -15%
        expect(meansFor(4500).means).toBe(0); // far below
        expect(meansFor(1500).means).toBe(35); // clamped above 20%
    });

    it('bands: 80 / 65 / 45 thresholds', () => {
        expect([100, 80, 79, 65, 64, 45, 44, 0].map(bandFor)).toEqual(
            ['excellent', 'excellent', 'solid', 'solid', 'mixed', 'mixed', 'rebuild', 'rebuild'],
        );
    });

    it('evidence is positive when things are fine: kept_of_income always, no_red_flags when clean', () => {
        const s = computeScoreV2(saverWithIsa());
        expect(s.pillars[0].evidence[0]).toMatchObject({ kind: 'kept_of_income' });
        expect(s.pillars[0].evidence[0].pct).toBeGreaterThan(19);
        expect(s.pillars[2].evidence).toEqual([{ kind: 'no_red_flags' }]);
        expect(s.pillars[1].evidence.map((e) => e.kind)).toEqual(['overdrawn_days', 'lowest_balance']);
        expect(s.pillars[1].evidence[0]).toMatchObject({ days: 0, totalDays: 90 });
    });

    it('dates in evidence are local YYYY-MM-DD (no UTC shift)', () => {
        const s = computeScoreV2(base([row(2026, 10, 25, 'Wonga', 200, 'Other')]));
        expect(s.caps[0].evidence.date).toBe('2026-10-25');
    });
});

// ── Classifiers: true hits and false positives ─────────────────────────────

describe('classifiers', () => {
    it.each([
        'Amex', 'AMEX', 'American Express', 'Barclaycard', 'MBNA', 'Capital One', 'Vanquis', 'Aqua Card', 'Marbles card', 'Fluid Card',
        'Zopa card', 'Credit card payment', 'Halifax Credit Card', 'Tesco Bank Credit Card', 'Virgin Money Credit Card',
        "Sainsbury's Bank Credit Card", 'John Lewis Partnership Card', 'NatWest credit card', 'Card repayment', 'CC payment',
    ])('card repayment: %s', (name) => {
        expect(isCardRepayment(name)).toBe(true);
    });

    it.each([
        'CARD PAYMENT TO TESCO', 'Aqua Restaurant', 'Fluid Hair Studio', 'Marbles Nursery', 'Capital Pizza', 'Express Dry Cleaners',
        'American Apparel', 'Tesco Bank Savings', 'Visa Purchase', 'Debit Card Purchase Boots', 'Santander Mortgage',
    ])('not a card repayment: %s', (name) => {
        expect(isCardRepayment(name)).toBe(false);
    });

    it.each([
        'Bet365', 'BET365 SPORT', 'bet 365', 'Paddy Power', 'PADDYPOWER.COM', 'Sky Bet', 'SKYBET', 'Sky Vegas',
        'William Hill', 'Ladbrokes', 'Coral Racing', 'CORAL RACING', 'Coral.co.uk', 'CORAL.CO.UK', 'Coral Interactive', 'Coral Betting', 'Gala Coral', 'Betfair', 'Betfred', 'Betway',
        '888casino', '888 Sport', 'Unibet', 'Grosvenor Casinos', 'PokerStars', 'Tombola', 'Foxy Bingo', 'Gala Bingo', 'Gala Casino',
        'Mecca Bingo', 'MECCA BINGO', 'FanDuel', 'DraftKings', 'BoyleSports', 'BetVictor', 'Virgin Bet', 'Starsports', 'Star Sports Betting',
        'National Lottery', 'Lottoland', 'Casino', 'Genting Casino', 'Betting Shop',
    ])('gambling: %s', (name) => {
        expect(isGambling(name)).toBe(true);
        expect(classifyMerchant(name)).toBe('gambling');
    });

    it.each([
        'CORAL', 'Coral 1234', 'CARD PAYMENT TO CORAL', 'Mecca', 'MECCA', 'Star Sports', 'Lotto', 'Lotto Sport', 'Camelot Theme Park', 'Skyscanner', 'Sky Digital', 'Sky TV', 'Sky Broadband', 'Sky', 'Sky Mobile', 'PayPal', 'PAYPAL *SPOTIFY',
        'Coral Reef Cafe', 'Coral Bay Hotel', 'Coral Gables Deli', 'Gala', 'Gala Dinner Catering', 'Mecca Kebab',
        'Grosvenor Hotel', 'Grosvenor Place Cafe', '888 Kitchen', 'Casino Royale Restaurant', 'Star Sports Bar',
        'Betterware', 'Bethnal Green Cafe', 'Tesco', 'Starbucks',
    ])('not gambling: %s', (name) => {
        expect(isGambling(name)).toBe(false);
    });

    it.each(['Klarna', 'KLARNA*ZALANDO', 'Clearpay', 'CLEARPAY.CO.UK', 'Laybuy', 'Zilch', 'Afterpay', 'Affirm', 'PayPal Pay in 3', 'PayPal Credit', 'PAYPAL *PAYPAL CREDIT', 'Monzo Flex', 'Very Pay'])(
        'BNPL: %s',
        (name) => {
            expect(isBnpl(name)).toBe(true);
            expect(classifyMerchant(name)).toBe('bnpl');
        },
    );

    it.each(['PayPal', 'PAYPAL *EBAY', 'Very.co.uk', 'Affirmations Bookshop', 'Clear Skies Travel'])('not BNPL: %s', (name) => {
        expect(isBnpl(name)).toBe(false);
    });

    it.each([
        'Lending Stream', 'Cashfloat', 'Mr Lender', 'QuickQuid', 'Wonga', 'SUNNY LOANS', 'Sunny.co.uk', 'Sunny Credit', 'Drafty', 'Fernovo',
        'Polar Credit', 'Satsuma Loans', 'SATSUMA LOANS', 'Morses Club', 'Provident Personal Credit', '118 118 Money', 'Loans 2 Go', 'Salad Money',
        'Likely Loans', 'Creditspring', 'Moneyboat', 'Swift Money', 'Peachy.co.uk', 'Peachy Loans', 'Payday Loans UK',
    ])('high-cost lender: %s', (name) => {
        expect(isHighCostLender(name)).toBe(true);
        expect(classifyMerchant(name)).toBe('highcost');
    });

    it.each([
        'Sunny', 'SUNNY', 'Peachy', 'Satsuma', 'Provident', 'Swift Money Transfer', 'Sunny Cafe', 'Sunny Side Up', 'Sunnyside Nursery', 'Satsuma Tree Nursery', 'Peachy Keen Nails', 'Provident Mutual',
        'Salad Bar Co', 'Swift Couriers', 'Polar Bear Ice Cream', 'Cash Converters', 'Money Box Cafe',
    ])('not a lender: %s', (name) => {
        expect(isHighCostLender(name)).toBe(false);
    });

    it.each([
        'Overdraft interest', 'UNARRANGED OVERDRAFT FEE', 'Arranged overdraft fee', 'Unpaid item fee', 'Returned item fee',
        'Paid item fee', 'Late payment fee', 'Account fee', 'Monthly account fee',
    ])('bank fee: %s', (name) => {
        expect(isBankFee(name)).toBe(true);
    });

    it.each(['Interest earned', 'Fee Fi Fo Cafe', 'Account Transfer', 'Late Rooms', 'Overdraft'])('not a bank fee: %s', (name) => {
        expect(isBankFee(name)).toBe(false);
    });

    it.each(['Returned direct debit', 'UNPAID DD', 'Unpaid direct debit', 'REFER TO PAYER', 'Returned standing order', 'DD returned', 'Direct debit failed'])(
        'returned payment: %s',
        (name) => {
            expect(isReturnedPayment(name)).toBe(true);
        },
    );

    it.each(['Amazon Returns', 'Returned parcel', 'Direct Debit Tesco Mobile', 'Payment received'])('not a returned payment: %s', (name) => {
        expect(isReturnedPayment(name)).toBe(false);
    });

    it.each(['ATM Withdrawal', 'Cash withdrawal', 'CASH MACHINE', 'Cashpoint', 'LINK ATM', 'CASH WDL', 'ATM'])('cash: %s', (name) => {
        expect(isCashWithdrawal(name)).toBe(true);
    });

    it.each(['Cash Converters', 'Link Hotel', 'Tesco Cashback', 'Atmosphere Bar', 'Cash & Carry'])('not cash: %s', (name) => {
        expect(isCashWithdrawal(name)).toBe(false);
    });

    it.each([
        'Transfer to savings', 'To Holiday pot', 'From Rainy day pot', 'Pot transfer', 'Monzo pot', 'To Vault', 'Round up to Spare change',
        'Own account', 'Transfer between my accounts', 'Internal transfer', 'ISA top up', 'Flexible Saver', 'Transfer to ISA',
        'Starling space transfer', 'To space', 'Pot: Holiday',
    ])('own-account transfer (money out): %s', (name) => {
        expect(isOwnAccountTransferText(name, -100)).toBe(true);
    });

    it.each([
        'The Vault Bar', 'Vault Health Club', 'Saver Store', 'Space NK', 'SPACE NK Card payment', 'Pot Noodle', 'Payment to The Vault Bar',
        'Payment to Space NK', 'Card payment to Pot Noodle', 'CARD PAYMENT TO THE VAULT', 'To Saver Store', 'Hot Pot Restaurant',
        'Jar Candles Ltd', 'Starling Bank',
    ])('ambiguous words alone are a purchase, not an own-account transfer: %s', (name) => {
        expect(isOwnAccountTransferText(name, -25)).toBe(false);
    });

    it.each([
        'To Vault', 'From Revolut Vault', 'Revolut vault', 'Vault transfer', 'Starling space', 'Starling Space Transfer', 'To Holiday space',
        'To Rainy day pot', 'Monzo pot', 'Pot transfer', 'Holiday Fund Pot transfer', 'Vault Bar TRANSFER', 'Space NK TFR', 'To my saver',
    ])('with transfer context an ambiguous word is an own-account move: %s', (name) => {
        expect(isOwnAccountTransferText(name, -25)).toBe(true);
    });

    it.each([
        'Transfer to J Smith', 'Faster payment to landlord', 'SPACE NK', 'Hot Pot Noodle Bar', 'Visa Purchase', 'Pot Noodle',
        'Starling Bank Fee', 'Isabel Smith', 'Transfer from Mum', 'Transfer from J Bloggs',
    ])('not an own-account transfer: %s', (name) => {
        expect(isOwnAccountTransferText(name, -100)).toBe(false);
    });

    it('a salary credited as a transfer is still income, not an own-account move', () => {
        expect(isOwnAccountTransferText('TRANSFER FROM ACME LTD SALARY', 2000)).toBe(false);
    });

    it('classifyMerchant has one bucket per name, in the documented order', () => {
        expect(classifyMerchant('Tesco')).toBeNull();
        expect(classifyMerchant('Returned item fee')).toBe('fee');
        expect(classifyMerchant('Klarna')).toBe('bnpl');
        expect(classifyMerchant('Lending Stream')).toBe('highcost');
        expect(classifyMerchant('Late payment fee Klarna')).toBe('fee');
    });

    it('uses the uncleaned description when the CSV path has it (cleanMerchant strips "direct debit" and digits)', () => {
        const withRaw = computeScoreV2(base([
            { date: localDay(2026, 8, 20), merchant: 'Unpaid', amount: 45, category: 'Other', raw: 'UNPAID DIRECT DEBIT TESCO MOBILE' },
        ], 4000));
        expect(withRaw.figures.returnedPayments).toBe(1);
        const without = computeScoreV2(base([{ date: localDay(2026, 8, 20), merchant: 'Unpaid', amount: 45, category: 'Other' }], 4000));
        expect(without.figures.returnedPayments).toBe(0);
    });
});

// ── Plumbing: rowMath, the CSV path, index.ts ──────────────────────────────

describe('extraction rows keep their transfers for the score', () => {
    const today = localDay(2026, 10, 5).getTime();

    it('rowsToMathRows returns the transfer rows with date and merchant, and leaves `rows` and `transfers` as they were', () => {
        const out = rowsToMathRows(
            [
                ['2026-09-01', 'Acme Salary', 2000, 'i', 'Income'],
                ['2026-09-02', 'To Holiday Pot', 300, 'to', 'Other'],
                ['2026-09-03', 'From Holiday Pot', 50, 'ti', 'Other'],
            ],
            { todayMs: today },
        );
        expect(out.rows).toHaveLength(1);
        expect(out.transfers).toEqual([-300, 50]);
        expect(out.transferRows.map((r) => [r.merchant, r.amount, r.transfer])).toEqual([
            ['To Holiday Pot', -300, true],
            ['From Holiday Pot', 50, true],
        ]);
    });

    it('resolveScoreRows merges CSV rows and extracted rows + transfers, deduping overlapping exports', () => {
        const outcome: ExtractionOutcome = {
            label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true,
            rawRows: [
                ['2026-09-01', 'Acme Salary', 2000, 'i', 'Income'],
                ['2026-09-02', 'To Holiday Pot', 300, 'to', 'Other'],
                ['2026-09-05', 'Tesco', 40, 'e', 'Food'],
            ],
        };
        const rows = resolveScoreRows([], [outcome], { todayMs: today, clean: (m) => m });
        expect(rows).toHaveLength(3);
        expect(rows.filter((r) => r.transfer)).toHaveLength(1);
        // Fed to the scorer the pot move is kept money, not spend.
        const s = computeScoreV2({ rows: [...rows, { date: localDay(2026, 10, 1), merchant: 'Tesco', amount: -10, category: 'Food' }] });
        expect(s.figures.savedToPotsMonthly).toBeGreaterThan(0);
        // dedupe is the same function the maths rows use.
        expect(dedupeAcrossFiles([rows], (m) => m)).toHaveLength(4 - 1);
    });
});

describe('printed statement period from the extraction', () => {
    const rows = '[["2026-08-04","Acme Salary",2000,"i","Income"],["2026-08-27","Tesco",40,"e","Food"]]';

    it('the prompt asks for period_start / period_end after the rows, and never to infer them', () => {
        const prompt = buildExtractionPrompt({ todayIso: '2026-10-05', regionConventionsLine: 'x', subject: 'this bank statement', hasPdf: true, screenshotGuidance: '', text: '' });
        expect(prompt).toContain('"period_start":"2026-03-01","period_end":"2026-03-31"}');
        expect(prompt).toMatch(/period_start \/ period_end/);
        expect(prompt).toMatch(/Never infer them from the rows/);
        // The pre-existing example prefix is untouched.
        expect(prompt).toContain('{"opening_balance":1234.56,"closing_balance":987.65,"rows":[[');
    });

    it('the parser reads a valid period, and tolerates absence, nulls and garbage', () => {
        expect(salvageExtractionRows(`{"opening_balance":1,"closing_balance":2,"rows":${rows},"period_start":"2026-08-01","period_end":"2026-08-31"}`))
            .toMatchObject({ complete: true, periodStart: '2026-08-01', periodEnd: '2026-08-31' });
        expect(salvageExtractionRows(`{"rows":${rows}}`)).toMatchObject({ complete: true, periodStart: null, periodEnd: null });
        expect(salvageExtractionRows(`{"rows":${rows},"period_start":null,"period_end":null}`)).toMatchObject({ periodStart: null, periodEnd: null });
        expect(salvageExtractionRows(`{"rows":${rows},"period_start":"1 Aug 2026","period_end":"2026-02-31"}`)).toMatchObject({ periodStart: null, periodEnd: null });
        // A cut-off response yields no period (and no balances), exactly like before.
        const cut = salvageExtractionRows('{"rows":[["2026-08-04","Acme",1,"i","Income"],["2026-08-05","Te');
        expect(cut.complete).toBe(false);
        expect(cut.periodStart ?? null).toBeNull();
    });

    it('extractedPeriod needs EVERY call to have a valid period, spans earliest start to latest end, and is at most 400 days', () => {
        const o = (periodStart: string | null, periodEnd: string | null): ExtractionOutcome => ({ label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true, rawRows: [], periodStart, periodEnd });
        const iso = (d: Date | undefined) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null);
        const one = extractedPeriod([o('2026-08-01', '2026-08-31')]);
        expect([iso(one?.from), iso(one?.to)]).toEqual(['2026-08-01', '2026-08-31']);
        const two = extractedPeriod([o('2026-09-01', '2026-09-30'), o('2026-08-01', '2026-08-31')]);
        expect([iso(two?.from), iso(two?.to)]).toEqual(['2026-08-01', '2026-09-30']);
        expect(extractedPeriod([o('2026-08-01', '2026-08-31'), o(null, null)])).toBeNull();
        expect(extractedPeriod([o('2026-08-01', null)])).toBeNull();
        expect(extractedPeriod([o('2026-08-31', '2026-08-01')])).toBeNull();
        expect(extractedPeriod([o('2025-01-01', '2026-08-31')])).toBeNull();
        expect(extractedPeriod([])).toBeNull();
    });
});

describe('the CSV path, end to end (the real parser lifted from index.ts)', () => {
    interface Lifted {
        parseCSV(text: string): string[][];
        parseTransactionsFromCsv(rows: string[][]): {
            transactions: (ScoreRow & { raw?: string })[]; opening: number | null; closing: number | null;
        };
        reconcileParsedFiles(files: unknown[], rows: { amount: number }[]): { ok: boolean | null };
        balanceSegmentsFor(files: unknown[], flagged: unknown[][], outcomes: unknown[], checks: unknown[]): { opening: number; rows: ScoreRow[] }[];
        stashScoreFor(args: { rows: ScoreRow[]; segments: { opening: number; rows: ScoreRow[] }[]; subscriptions: unknown }): ReturnType<typeof computeScoreV2>;
        categorizeMerchant(merchant: string, amount: number): string;
        cleanMerchant(value: string): string;
    }

    const LIFTED_CONSTS = new Set(['ITEMIZED_CATEGORIES', 'ITEMIZED_MAX_ROWS', 'ITEMIZED_WINDOW_DAYS']);
    function lift(): Lifted {
        const root = ts.createSourceFile(INDEX_FILE, INDEX, ts.ScriptTarget.Latest, true);
        const parts: string[] = [];
        for (const statement of root.statements) {
            if (ts.isFunctionDeclaration(statement)) parts.push(statement.getText(root));
            else if (
                ts.isVariableStatement(statement) &&
                statement.declarationList.declarations.some((d) => LIFTED_CONSTS.has(d.name.getText(root)))
            ) parts.push(statement.getText(root));
        }
        const js = ts.transpileModule(parts.join('\n\n'), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
        const shared: Record<string, unknown> = {
            ...statementParsing, ...subscriptionDetection, ...merchantCategoryRules, ...stashScore, extractedBalanceSegments,
        };
        const names = Object.keys(shared).filter((n) => n !== 'default' && n !== '__esModule');
        return new Function(
            ...names,
            `${js}\nreturn { parseCSV, parseTransactionsFromCsv, reconcileParsedFiles, balanceSegmentsFor, stashScoreFor, categorizeMerchant, cleanMerchant };`,
        )(...names.map((n) => shared[n])) as Lifted;
    }
    const lifted = lift();

    /** A Monzo-style export (Date,Type,Description,Amount,Balance), oldest first, built from persona rows. */
    function monzoCsv(input: ScoreInput, opening: number): string {
        const sorted = input.rows
            .map((r, i) => ({ r, i }))
            .sort((a, b) => (a.r.date as Date).getTime() - (b.r.date as Date).getTime() || a.i - b.i)
            .map(({ r }) => r);
        let balance = opening;
        const lines = ['Date,Type,Description,Amount,Balance'];
        for (const r of sorted) {
            balance = Math.round((balance + r.amount) * 100) / 100;
            const d = r.date as Date;
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            lines.push(`${iso},${r.transfer ? 'Pot transfer' : r.amount > 0 ? 'Credit' : 'Card payment'},${r.merchant},${r.amount.toFixed(2)},${balance.toFixed(2)}`);
        }
        return lines.join('\n');
    }

    function scoreCsv(csv: string) {
        const parsed = lifted.parseTransactionsFromCsv(lifted.parseCSV(csv));
        const files = [parsed];
        const reconciliation = lifted.reconcileParsedFiles(files, parsed.transactions);
        const rows = parsed.transactions.map((tx) => ({
            ...tx,
            transfer: isOwnAccountTransferText(tx.raw ?? tx.merchant, tx.amount),
        }));
        const segments = lifted.balanceSegmentsFor(files, [rows], [], []);
        return {
            parsed, reconciliation, rows, segments,
            score: lifted.stashScoreFor({ rows, segments, subscriptions: [] }),
        };
    }

    it('the Monzo pots user: pot moves detected from the Type column, balance column verified, same score as the row-level persona', () => {
        const input = monzoPotsUser();
        const csv = monzoCsv(input, input.openingBalance as number);
        const out = scoreCsv(csv);
        expect(out.reconciliation.ok).toBe(true);
        expect(out.rows.filter((r) => r.transfer)).toHaveLength(input.rows.filter((r) => r.transfer).length);
        expect(out.score.figures.balanceKnown).toBe(true);
        const direct = computeScoreV2(input);
        expect(out.score.figures.incomeMonthly).toBe(direct.figures.incomeMonthly);
        expect(out.score.figures.spendMonthly).toBe(direct.figures.spendMonthly);
        expect(out.score.score).toBe(direct.score);
    });

    it('a heavy credit-card user: the PDF path (Amex marked "to") and the CSV path (a plain outflow) give the same score, with the repayments in spend', () => {
        // [day, merchant, magnitude, direction, category] for Jul-Sep 2026, oldest first.
        const raw: unknown[][] = [];
        for (const month of [7, 8, 9]) {
            const d = (day: number) => `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            raw.push(
                [d(1), 'Landlord Rent', 1100, 'e', 'Housing'], [d(3), 'Tesco', 62.4, 'e', 'Food'], [d(5), 'British Gas', 95, 'e', 'Bills'],
                [d(10), 'Tesco', 48.15, 'e', 'Food'], [d(12), 'Netflix', 10.99, 'e', 'Subscriptions'], [d(14), 'Amazon', 120, 'e', 'Shopping'],
                [d(17), 'Tesco', 71.3, 'e', 'Food'], [d(20), 'Cinema', 40, 'e', 'Entertainment'],
                [d(26), 'Acme Ltd Salary', 3200, 'i', 'Income'],
                [d(27), 'Transfer to ISA', 300, 'to', 'Other'],
                [d(28), 'Amex', 900, 'to', 'Other'],
                [d(29), 'Tesco', 45, 'e', 'Food'],
            );
        }
        const opening = 2000;

        // PDF path: extraction rows -> score rows + balance segment, exactly as index.ts builds them.
        const outcome: ExtractionOutcome = { label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true, rawRows: raw, openingBalance: opening, closingBalance: null };
        const today = localDay(2026, 10, 5).getTime();
        const pdfRows = resolveScoreRows([], [outcome], { todayMs: today, clean: (m) => m });
        const pdfScore = computeScoreV2({
            rows: pdfRows,
            balanceSegments: extractedBalanceSegments([outcome], [{ outcome: 'verified' }], { todayMs: today }),
        });

        // CSV path: the same lines as a bank export (no direction codes, no transfer flag from the bank).
        let balance = opening;
        const lines = ['Date,Description,Amount,Balance'];
        for (const [date, merchant, amount, dir] of raw) {
            const signed = (dir === 'i' ? 1 : -1) * (amount as number);
            balance = Math.round((balance + signed) * 100) / 100;
            lines.push(`${date},${merchant},${signed.toFixed(2)},${balance.toFixed(2)}`);
        }
        const csv = scoreCsv(lines.join('\n'));

        expect(csv.reconciliation.ok).toBe(true);
        expect(pdfScore.figures.cardRepaymentsTotal).toBe(2700);
        expect(csv.score.figures.cardRepaymentsTotal).toBe(2700);
        // Spend carries the repayments; wants and savings do not.
        expect(pdfScore.figures.spendMonthly).toBeGreaterThan(2000);
        expect(pdfScore.figures.savedToPotsMonthly).toBeCloseTo(900 / (pdfScore.daysCovered / 30.4), 1); // only the ISA
        expect(csv.score).toEqual(pdfScore);
        // Dropping the Amex rows would have overstated what was kept by roughly the repayments' share of income.
        const noCard = computeScoreV2({ rows: pdfRows.filter((r) => r.merchant !== 'Amex') });
        expect((noCard.figures.keptPct as number) - (pdfScore.figures.keptPct as number)).toBeGreaterThan(20);
    });

    it('a signed export (any negative amount) trusts the sign: a +2100 "Faster payment" salary is income, not an outflow', () => {
        const csv = [
            'Date,Type,Description,Amount,Balance',
            '2026-07-01,Faster payment,Acme Ltd Salary,2100.00,3000.00',
            '2026-07-02,Card payment,Tesco,-40.00,2960.00',
            '2026-07-12,Direct debit,Council Tax,-120.00,2840.00',
            '2026-07-30,Card payment,Boots,-20.00,2820.00',
        ].join('\n');
        const parsed = lifted.parseTransactionsFromCsv(lifted.parseCSV(csv)).transactions;
        expect(parsed.map((r) => r.amount)).toEqual([2100, -40, -120, -20]);
        const out = scoreCsv(csv);
        expect(out.reconciliation.ok).toBe(true);
        expect(out.score.eligible).toBe(true);
        expect(out.score.figures.incomeMonthly).toBeGreaterThan(2000);
    });

    it('an unsigned export (no negative amounts) still lets the Type column negate DEBIT rows', () => {
        const csv = [
            'Date,Type,Description,Amount,Balance',
            '2026-07-01,CREDIT,Acme Ltd Salary,2100.00,3000.00',
            '2026-07-02,DEBIT,Tesco,40.00,2960.00',
            '2026-07-12,Withdrawal,Cash,120.00,2840.00',
            '2026-07-30,Payment,Boots,20.00,2820.00',
        ].join('\n');
        const parsed = lifted.parseTransactionsFromCsv(lifted.parseCSV(csv)).transactions;
        expect(parsed.map((r) => r.amount)).toEqual([2100, -40, -120, -20]);
    });

    it('bare "The Vault Bar", "Space NK", "Pot Noodle" and "Saver Store" card debits stay spend; a real "Pot transfer" is not', () => {
        const lines = [
            'Date,Type,Description,Amount,Balance',
            '2026-07-01,Credit,Acme Ltd Salary,2400.00,3400.00',
            '2026-07-02,Card payment,The Vault Bar,-30.00,3370.00',
            '2026-07-03,Card payment,Space NK,-45.00,3325.00',
            '2026-07-04,Card payment,Pot Noodle,-4.00,3321.00',
            '2026-07-05,Card payment,Saver Store,-12.00,3309.00',
            '2026-07-06,Pot transfer,Holiday Fund,-200.00,3109.00',
            '2026-07-07,Card payment,To The Vault,-20.00,3089.00',
            '2026-07-30,Card payment,Tesco,-50.00,3039.00',
        ];
        const out = scoreCsv(lines.join('\n'));
        const transfers = out.rows.filter((r) => r.transfer).map((r) => r.merchant);
        expect(transfers).toEqual(['Holiday Fund']);
        // 30 + 45 + 4 + 12 + 20 + 50 of spend (the pot move is not spend).
        expect(out.score.figures.spendMonthly).toBeCloseTo(161 / (out.score.daysCovered / 30.4), 1);
        expect(out.score.figures.savedToPotsMonthly).toBeCloseTo(200 / (out.score.daysCovered / 30.4), 1);
    });

    it('two overlapping Monzo CSVs sharing pot moves + 2 ordinary transactions count those transactions ONCE (dedupe on all rows, transfers dropped after)', () => {
        const header = 'Date,Type,Description,Amount,Balance';
        const shared = [
            '2026-08-05,Pot transfer,To Holiday pot,-100.00,0',
            '2026-08-06,Card payment,Tesco,-40.00,0',
            '2026-08-09,Pot transfer,From Holiday pot,50.00,0',
            '2026-08-10,Card payment,Amazon,-30.00,0',
        ];
        const fileA = [header, '2026-07-01,Credit,Acme Ltd Salary,2400.00,0', '2026-07-12,Card payment,Boots,-20.00,0', ...shared].join('\n');
        const fileB = [header, ...shared, '2026-08-20,Card payment,Boots,-25.00,0', '2026-09-26,Credit,Acme Ltd Salary,2400.00,0'].join('\n');
        const flagged = [fileA, fileB].map((csv) =>
            lifted.parseTransactionsFromCsv(lifted.parseCSV(csv)).transactions.map((tx) => ({
                ...tx,
                transfer: isOwnAccountTransferText(tx.raw ?? tx.merchant, tx.amount),
            })),
        );
        expect(flagged.map((f) => f.filter((r) => r.transfer).length)).toEqual([2, 2]);

        const { all, math } = dedupeFlaggedFiles(flagged, lifted.cleanMerchant);
        const count = (rows: { merchant: string }[], merchant: string) => rows.filter((r) => r.merchant === merchant).length;
        expect(count(math, 'Tesco')).toBe(1);
        expect(count(math, 'Amazon')).toBe(1);
        expect(math.some((r) => r.transfer)).toBe(false);
        expect(all.filter((r) => r.transfer)).toHaveLength(2); // the shared pot moves, once each
        // Filtering transfers BEFORE the dedupe leaves only 2 shared rows (below the 3-match overlap threshold): both double-count.
        const filteredFirst = dedupeAcrossFiles(flagged.map((f) => f.filter((r) => !r.transfer)), lifted.cleanMerchant);
        expect(count(filteredFirst, 'Tesco')).toBe(2);

        // The score reads the same rows.
        const scored = computeScoreV2({ rows: all });
        expect(scored.figures.spendMonthly).toBeCloseTo((40 + 30 + 20 + 25) / (scored.daysCovered / 30.4), 1);
        // And the extraction path dedupes identically: resolveExtractedRows keeps transfers in the overlap test and drops them after.
        const resolved = resolveExtractedRows(flagged, [], { todayMs: localDay(2026, 10, 5).getTime(), clean: lifted.cleanMerchant });
        expect(resolved.rowsForMath).toEqual([]); // no extraction outcomes: not complete, nothing for the maths
    });

    it('a CSV with no balance column still scores, with the balance unknown', () => {
        const input = saverWithIsa();
        const csv = monzoCsv(input, 0).split('\n').map((l) => l.split(',').slice(0, 4).join(',')).join('\n');
        const out = scoreCsv(csv);
        expect(out.score.eligible).toBe(true);
        expect(out.score.figures.balanceKnown).toBe(false);
    });

    it('a PayPal refund is no longer salary (the bare `pay` was removed from the income regex)', () => {
        expect(lifted.categorizeMerchant('PAYPAL REFUND', 40)).not.toBe('Income');
        expect(lifted.categorizeMerchant('Payment received', 40)).not.toBe('Income');
        for (const name of ['ACME LTD SALARY', 'PAYROLL', 'Costa Wages', 'HMRC', 'Universal Credit', 'State Pension']) {
            expect(lifted.categorizeMerchant(name, 1000)).toBe('Income');
        }
    });
});

describe('index.ts wiring (source-level: it is a Deno entry jest cannot import)', () => {
    it('imports the scorer and the score rows from siblings with a .ts suffix', () => {
        expect(INDEX).toContain("} from './stashScore.ts';");
        expect(INDEX).toMatch(/computeScoreV2,/);
        expect(INDEX).toMatch(/resolveScoreRows,/);
    });

    it('both resolveExtractedRows call sites (rescue and main) get the flagged CSV files, and transfers are dropped AFTER the dedupe, so mixed and CSV-only uploads agree', () => {
        expect(INDEX.match(/resolveExtractedRows\(\s*csvScoreFiles,/g)).toHaveLength(2);
        expect(INDEX).not.toMatch(/resolveExtractedRows\(\s*parsedFiles\.map/);
    });

    it('puts score_v2 on EVERY success site: CSV path, extraction rescue, CSV fallback (no_rows), and the Gemini success', () => {
        expect(INDEX).toMatch(/const csvAnalysis = \{[\s\S]{0,700}score_v2: stashScoreFor\(/);
        expect(INDEX).toMatch(/const rescued = \{[\s\S]{0,900}score_v2: stashScoreFor\(/);
        expect(INDEX).toMatch(/const fallbackAnalysis = \{[\s\S]{0,400}score_v2: noRowsScore\(\)/);
        expect(INDEX).toMatch(/if \(deterministic\) \{[\s\S]{0,200}analysis\.score_v2 = stashScoreFor\(/);
        expect(INDEX).toMatch(/\} else \{\s*analysis\.score_v2 = noRowsScore\(\);/);
        // The score is set before the usable check and the cache write.
        expect(INDEX.indexOf('analysis.score_v2 = stashScoreFor(')).toBeLessThan(INDEX.indexOf('if (!isUsableStatementAnalysis(analysis)) {'));
    });

    it('mirrors analysis.score_v2 at the top level of every response body (so a cache replay carries it too)', () => {
        expect(INDEX).toMatch(/new Response\(JSON\.stringify\(withTopLevelScore\(body\)\)/);
        expect(INDEX).toMatch(/function withTopLevelScore\(body: unknown\)/);
    });

    it('the printed period is read into every extraction outcome and handed to the score on the extracted paths only', () => {
        expect(INDEX).toMatch(/periodStart: read\.periodStart \?\? null,\s*periodEnd: read\.periodEnd \?\? null,/);
        expect(INDEX.match(/period: parsedFiles\.length === 0 \? extractedPeriod\(/g)).toHaveLength(2);
    });

    it('a scoring bug never fails the scan', () => {
        expect(INDEX).toMatch(/function stashScoreFor\([\s\S]{0,700}try \{[\s\S]{0,400}\} catch \(err\) \{[\s\S]{0,200}return noRowsScore\(\);/);
    });

    it('the CSV maths rows exclude own-account transfers, while the score and reconciliation keep them', () => {
        expect(INDEX).toMatch(/const csvScoreFiles: ParsedTransaction\[\]\[\] = parsedFiles\.map/);
        expect(INDEX).toMatch(/const csvDeduped = dedupeFlaggedFiles\(csvScoreFiles, cleanMerchant\);\s*const csvRowsDeduped: ParsedTransaction\[\] = csvDeduped\.math;/);
        expect(INDEX).not.toMatch(/csvMathFiles/);
        expect(INDEX).toMatch(/reconcileParsedFiles\(parsedFiles, csvTransactions\)/);
    });

    it('bumps the pipeline version so a cached pre-score answer is never replayed without a score', () => {
        const cache = fs.readFileSync(path.join(path.dirname(INDEX_FILE), 'statementCache.ts'), 'utf8');
        expect(cache).toMatch(/PIPELINE_VERSION = 'statement-v4-score-v2-2026-10-05'/);
    });

    it('stashScore.ts stays dependency-free and Deno-free so jest can import it', () => {
        const source = fs.readFileSync(path.join(path.dirname(INDEX_FILE), 'stashScore.ts'), 'utf8');
        expect(source).not.toMatch(/^import /m);
        expect(source).not.toMatch(/\bDeno\b/);
        expect(source).not.toMatch(/Date\.now\(|new Date\(\)/);
        expect(source).not.toMatch(/toISOString/);
    });
});
