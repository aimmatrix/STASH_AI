// Pins "code does the arithmetic, the model only reads rows"
// (supabase/functions/analyze-bank-statement/rowMath.ts + the builder in
// index.ts). Must run in the UK zone: the Oct 2026 clock change (Sun 25 Oct) is the case
// the month count has to survive. Set BEFORE any Date is built.
process.env.TZ = 'Europe/London';

import fs from 'fs';
import path from 'path';
import * as merchantCategoryRules from '../supabase/functions/_shared/merchantCategoryRules';
import * as statementParsing from '../supabase/functions/_shared/statementParsing';
import * as subscriptionDetection from '../supabase/functions/_shared/subscriptionDetection';
import {
    assessExtractions,
    buildExtractionPrompt,
    checkBalances,
    backfillRowsFromExtraction,
    dedupeAcrossFiles,
    flagProvisionalSubscriptions,
    merchantChargeCounter,
    SUBSCRIPTION_CONFIRM_DAYS,
    judgeExtraction,
    resolveExtractedRows,
    rowsToMathRows,
    salvageExtractionRows,
    type ExtractionOutcome,
    type MathRow,
} from '../supabase/functions/analyze-bank-statement/rowMath';

const ts = require('typescript') as typeof import('typescript');

const SOURCE_FILE = path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'index.ts');
const SOURCE = fs.readFileSync(SOURCE_FILE, 'utf8');

// ── Lift the real functions out of index.ts (a Deno entry jest cannot import) ──
const LIFTED_CONSTS = new Set(['ITEMIZED_CATEGORIES', 'ITEMIZED_MAX_ROWS', 'ITEMIZED_WINDOW_DAYS']);

interface Lifted {
    monthCountFor(rows: MathRow[]): number;
    cleanMerchant(value: string): string;
    coverageFromRows(rows: MathRow[]): {
        from: string | null; to: string | null; days: number | null; months: number; transaction_count: number;
    };
    buildDeterministicAnalysis(rows: MathRow[], currency: string): {
        subscriptions: { name: string; amount: number }[];
        suggested_budget: Record<'needs' | 'wants' | 'savings', { total: number; categories: Record<string, number> }>;
        observed_spending: { category: string; monthly_average: number }[];
        itemized_transactions: unknown[];
        monthly_income_estimate: number;
        monthly_spend_estimate: number;
        months_covered: number;
        transaction_count: number;
        date_range: { from: string; to: string } | null;
        insights: string[];
        warnings: string[];
    };
    buildGeminiError(error: unknown): { status: number; code: string; message: string };
}

function liftFromIndex(): Lifted {
    const root = ts.createSourceFile(SOURCE_FILE, SOURCE, ts.ScriptTarget.Latest, true);
    const parts: string[] = [];
    for (const statement of root.statements) {
        if (ts.isFunctionDeclaration(statement)) {
            parts.push(statement.getText(root));
        } else if (ts.isClassDeclaration(statement) && statement.name?.text === 'FunctionHttpError') {
            parts.push(statement.getText(root));
        } else if (
            ts.isVariableStatement(statement) &&
            statement.declarationList.declarations.some((d) => LIFTED_CONSTS.has(d.name.getText(root)))
        ) {
            parts.push(statement.getText(root));
        }
    }
    const js = ts.transpileModule(parts.join('\n\n'), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
    const shared: Record<string, unknown> = { ...statementParsing, ...subscriptionDetection, ...merchantCategoryRules };
    const names = Object.keys(shared).filter((n) => n !== 'default' && n !== '__esModule');
    return new Function(
        ...names,
        `${js}\nreturn { monthCountFor, cleanMerchant, coverageFromRows, buildDeterministicAnalysis, buildGeminiError };`,
    )(...names.map((n) => shared[n])) as Lifted;
}

const lifted = liftFromIndex();

/** A local-noon date, the shape rowsToMathRows and the CSV parser both produce. */
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const row = (date: Date | null, merchant: string, amount: number, category = 'Other'): MathRow => ({ date, merchant, amount, category });

describe('the test environment is really on UK time', () => {
    it('observes the Oct 2026 clock change (Sunday 25 Oct, 02:00 BST -> 01:00 GMT)', () => {
        expect(new Date(2026, 9, 24, 12).getTimezoneOffset()).toBe(-60); // BST
        expect(new Date(2026, 9, 26, 12).getTimezoneOffset()).toBe(0); // GMT
    });
});

describe('monthCountFor is elapsed time, not calendar months touched', () => {
    it('15 Jan - 14 Feb is ONE month of spending (the old count divided by 2)', () => {
        const months = lifted.monthCountFor([row(day(2026, 1, 15), 'a', -1), row(day(2026, 2, 14), 'b', -1)]);
        expect(months).toBeCloseTo(1, 1);
        expect(months).toBe(1.02); // 31 days inclusive / 30.44
    });

    it('a 60-day window that touches three calendar months is ~1.97, not 3', () => {
        // 1 Jan -> 1 Mar 2026 is 59 days apart = 60 days inclusive.
        const months = lifted.monthCountFor([row(day(2026, 1, 1), 'a', -1), row(day(2026, 3, 1), 'b', -1)]);
        expect(months).toBe(1.97);
    });

    it('a 10-day window never drops below 1 month', () => {
        expect(lifted.monthCountFor([row(day(2026, 3, 1), 'a', -1), row(day(2026, 3, 10), 'b', -1)])).toBe(1);
    });

    it('no dated rows means 1', () => {
        expect(lifted.monthCountFor([])).toBe(1);
        expect(lifted.monthCountFor([row(null, 'a', -1)])).toBe(1);
    });

    it('is not moved by the Oct 2026 UK clock change (a 25-hour day on 25 Oct)', () => {
        // Same length (92 days inclusive), one window inside BST, one spanning
        // the change. A ms-based span would differ by 1/24 of a day and could
        // tip a rounding; a calendar-day span cannot.
        const insideBst = lifted.monthCountFor([row(day(2026, 6, 1), 'a', -1), row(day(2026, 8, 31), 'b', -1)]);
        const acrossChange = lifted.monthCountFor([row(day(2026, 8, 1), 'a', -1), row(day(2026, 10, 31), 'b', -1)]);
        expect(insideBst).toBe(acrossChange);
        expect(acrossChange).toBe(3.02);
        // A window that ENDS the day before and the day after the change.
        const dayBefore = lifted.monthCountFor([row(day(2026, 9, 25), 'a', -1), row(day(2026, 10, 24), 'b', -1)]);
        const dayAfter = lifted.monthCountFor([row(day(2026, 9, 27), 'a', -1), row(day(2026, 10, 26), 'b', -1)]);
        expect(dayBefore).toBe(dayAfter);
    });

    it('feeds the builder: spend is divided by elapsed months, so a 31-day window is not halved', () => {
        const analysis = lifted.buildDeterministicAnalysis(
            [row(day(2026, 1, 15), 'Tesco', -100, 'Food'), row(day(2026, 2, 14), 'Tesco', -100, 'Food')],
            '£',
        );
        // £200 over 1.02 months, not over 2.
        expect(analysis.months_covered).toBe(1.02);
        expect(analysis.monthly_spend_estimate).toBe(Math.round(200 / 1.02));
    });
});

describe('coverageFromRows', () => {
    it('reports the span of the rows used, in inclusive days', () => {
        const coverage = lifted.coverageFromRows([row(day(2026, 1, 15), 'a', -1), row(day(2026, 2, 14), 'b', -1)]);
        expect(coverage).toEqual({ from: '2026-01-15', to: '2026-02-14', days: 31, months: 1.02, transaction_count: 2 });
    });

    it('is null/zero-shaped with no dated rows', () => {
        expect(lifted.coverageFromRows([])).toEqual({ from: null, to: null, days: null, months: 1, transaction_count: 0 });
    });
});

describe('dedupeAcrossFiles', () => {
    const clean = lifted.cleanMerchant;
    const coffee = () => row(day(2026, 3, 2), 'Costa', -3.2, 'Food');
    // Three distinct dated rows an overlapping export shares with its sibling.
    const shared = () => [
        row(day(2026, 3, 3), 'Tesco', -20, 'Food'),
        row(day(2026, 3, 4), 'Netflix', -10.99, 'Entertainment'),
        row(day(2026, 3, 5), 'Boots', -7.5, 'Health'),
    ];

    it('keeps identical rows inside ONE file (two coffees are real)', () => {
        const out = dedupeAcrossFiles([[coffee(), coffee()]], clean);
        expect(out).toHaveLength(2);
    });

    it('keeps a coincidental single match between files (two accounts, same charge)', () => {
        const a = [coffee(), row(day(2026, 3, 3), 'Tesco', -20, 'Food'), row(day(2026, 3, 9), 'Rent', -500, 'Housing')];
        const b = [coffee(), row(day(2026, 3, 4), 'Tesco', -10, 'Food'), row(day(2026, 3, 8), 'Shell', -40, 'Transport')];
        const out = dedupeAcrossFiles([a, b], clean);
        expect(out).toHaveLength(6);
        expect(out.filter((r) => r.merchant === 'Costa')).toHaveLength(2);
    });

    it('keeps even two or fewer coincidences (below the minimum match count)', () => {
        const a = [coffee(), row(day(2026, 3, 3), 'Tesco', -20, 'Food'), row(day(2026, 3, 9), 'Rent', -500, 'Housing')];
        const b = [coffee(), row(day(2026, 3, 3), 'Tesco', -20, 'Food')];
        expect(dedupeAcrossFiles([a, b], clean)).toHaveLength(5);
    });

    it('keeps many matches that are a small share of BOTH files inside each other\'s range', () => {
        const a = [...shared(), row(day(2026, 3, 1), 'Start', -1), row(day(2026, 3, 30), 'End', -1)];
        const b = [...shared()];
        for (let d = 6; d <= 29; d++) b.push(row(day(2026, 3, d), `Other ${d}`, -d));
        for (let d = 10; d <= 19; d++) a.push(row(day(2026, 3, d), `Mine ${d}`, -(d + 100)));
        // 3 shared of min(13 of A's rows in B's range, 27 of B's in A's) = 23%: not an overlapping export.
        expect(dedupeAcrossFiles([a, b], clean)).toHaveLength(a.length + b.length);
    });

    it('dedupes a real overlapping export (many shared rows), per occurrence', () => {
        const a = [...shared(), row(day(2026, 3, 1), 'Start', -1)];
        const b = [...shared(), row(day(2026, 3, 6), 'New', -5)];
        const out = dedupeAcrossFiles([a, b], clean);
        expect(out).toHaveLength(5);
        expect(out.filter((r) => r.merchant === 'Tesco')).toHaveLength(1);
        expect(out.filter((r) => r.merchant === 'New')).toHaveLength(1);
    });

    it('keeps near-duplicates (a different penny, day or merchant) of an overlapping export', () => {
        const a = shared();
        const b = [...shared(), row(day(2026, 3, 3), 'Tesco', -20.01, 'Food'), row(day(2026, 3, 4), 'Tesco', -20, 'Food'), row(day(2026, 3, 3), 'Spar', -20, 'Food')];
        // 3 exact shared rows dropped, the 3 near-duplicates survive.
        expect(dedupeAcrossFiles([a, b], clean)).toHaveLength(3 + 3);
    });

    it('matches on the cleaned, lower-cased merchant', () => {
        const a = [row(day(2026, 3, 2), 'COSTA COFFEE CARD PAYMENT', -3.2), ...shared()];
        const b = [row(day(2026, 3, 2), 'costa coffee', -3.2), ...shared()];
        expect(dedupeAcrossFiles([a, b], clean)).toHaveLength(4);
    });

    it('cancels at most as many copies as the earlier file held', () => {
        // File A has one coffee; file B (an overlapping export) has that one PLUS
        // a genuinely new identical one on the same day: only the overlap goes.
        const out = dedupeAcrossFiles([[coffee(), ...shared()], [coffee(), coffee(), ...shared()]], clean);
        expect(out.filter((r) => r.merchant === 'Costa')).toHaveLength(2);
        expect(out).toHaveLength(4 + 1);
    });

    it('never drops undated rows (no evidence of overlap)', () => {
        const out = dedupeAcrossFiles([[row(null, 'Costa', -3.2)], [row(null, 'Costa', -3.2)]], clean);
        expect(out).toHaveLength(2);
    });

    it('treats the sign as part of the key (a refund is not its purchase)', () => {
        const out = dedupeAcrossFiles([[coffee(), ...shared()], [row(day(2026, 3, 2), 'Costa', 3.2, 'Food'), ...shared()]], clean);
        expect(out).toHaveLength(5);
    });
});

describe('dedupeAcrossFiles: order invariance', () => {
    const clean = lifted.cleanMerchant;
    const shared3 = () => [
        row(day(2026, 3, 3), 'Tesco', -20, 'Food'),
        row(day(2026, 3, 4), 'Netflix', -10.99, 'Entertainment'),
        row(day(2026, 3, 5), 'Boots', -7.5, 'Health'),
    ];
    const permutations = <T,>(items: T[]): T[][] => items.length <= 1
        ? [items]
        : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));

    it('the counter-example (A = 3 shared charges, B = those 3 + 8 unique in range) is the same either way round', () => {
        const a = shared3();
        const b = [...shared3(), ...Array.from({ length: 8 }, (_, i) => row(day(2026, 3, 6 + i), `Unique ${i}`, -(i + 1)))];
        const ab = dedupeAcrossFiles([a, b], clean);
        const ba = dedupeAcrossFiles([b, a], clean);
        expect(ab).toEqual(ba);
        // A's whole range is shared: B's matches are 100% of the smaller side, so it IS one export.
        expect(ab).toHaveLength(11);
    });

    it('every permutation of 2 and 3 unequal files gives deep-equal output', () => {
        const a = shared3();
        const b = [...shared3(), ...Array.from({ length: 8 }, (_, i) => row(day(2026, 3, 6 + i), `Unique ${i}`, -(i + 1)))];
        const c = [row(day(2026, 3, 4), 'Netflix', -10.99, 'Entertainment'), row(day(2026, 3, 20), 'Rent', -500, 'Housing'), row(null, 'Undated', -2)];
        const d = [...shared3(), row(day(2026, 2, 27), 'Early', -9), row(day(2026, 3, 5), 'Boots', -7.5, 'Health')];
        for (const set of [[a, b], [a, b, c], [b, c, d], [a, b, d]]) {
            const outputs = permutations(set).map((order) => dedupeAcrossFiles(order, clean));
            for (const out of outputs) expect(out).toEqual(outputs[0]);
        }
    });

    it('identical-looking equal-size files are stable in any order', () => {
        const x = shared3();
        const y = shared3();
        expect(dedupeAcrossFiles([x, y], clean)).toEqual(dedupeAcrossFiles([y, x], clean));
    });
});

describe('backfillRowsFromExtraction', () => {
    const rows = [['2026-03-15', 'Tesco', 42.1, 'e', 'Food']];
    const out = (o: Partial<ExtractionOutcome> = {}): ExtractionOutcome => ({
        label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true, rawRows: rows, ...o,
    });
    const today = day(2026, 10, 5).getTime();

    it('returns nothing when any extraction call failed', () => {
        const outcomes = [out(), out({ ok: false, finishReason: null, strictJson: false, rawRows: [] })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(backfillRowsFromExtraction(a, outcomes)).toEqual([]);
    });

    it('returns nothing when any statement is a balance mismatch (a rejected read)', () => {
        const outcomes = [out({ openingBalance: 100, closingBalance: 900 })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(a.reason).toBe('balance_mismatch');
        expect(backfillRowsFromExtraction(a, outcomes)).toEqual([]);
    });

    it('still returns salvaged rows when only MAX_TOKENS truncation stopped the run', () => {
        const outcomes = [out({ finishReason: 'MAX_TOKENS', strictJson: false })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(a.complete).toBe(false);
        expect(backfillRowsFromExtraction(a, outcomes)).toEqual(a.backfillRows);
        expect(backfillRowsFromExtraction(a, outcomes)).toHaveLength(1);
    });

    it('still returns salvaged rows when only cut-short input stopped the run', () => {
        const outcomes = [out({ inputTruncated: true })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(a.reason).toBe('input_truncated');
        expect(backfillRowsFromExtraction(a, outcomes)).toHaveLength(1);
    });

    it('records a balance check for EVERY call, even when the run is already known to be incomplete', () => {
        const outcomes = [out({ finishReason: 'MAX_TOKENS', strictJson: false }), out({ label: 'pdf:2', openingBalance: 100, closingBalance: 900 })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(a.reason).toBe('truncated');
        expect(a.balanceChecks.map((c) => c.label)).toEqual(['pdf:1', 'pdf:2']);
        expect(a.balanceChecks[1].outcome).toBe('mismatch');
    });

    it('first file truncated, second file balance-mismatched -> nothing', () => {
        const outcomes = [out({ finishReason: 'MAX_TOKENS', strictJson: false }), out({ label: 'pdf:2', openingBalance: 100, closingBalance: 900 })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(backfillRowsFromExtraction(a, outcomes)).toEqual([]);
    });

    it('second file truncated, first file balance-mismatched -> nothing', () => {
        const outcomes = [out({ openingBalance: 100, closingBalance: 900 }), out({ label: 'pdf:2', finishReason: 'MAX_TOKENS', strictJson: false })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(backfillRowsFromExtraction(a, outcomes)).toEqual([]);
    });

    it('STOP with malformed JSON that still has salvageable rows -> nothing', () => {
        const outcomes = [out({ strictJson: false })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(a.reason).toBe('unparseable');
        expect(a.backfillRows).toHaveLength(1);
        expect(backfillRowsFromExtraction(a, outcomes)).toEqual([]);
    });

    it.each<[string, Partial<ExtractionOutcome>]>([
        ['SAFETY finish', { finishReason: 'SAFETY' }],
        ['a missing finish reason', { finishReason: null }],
        ['a thrown call', { ok: false, finishReason: null, strictJson: false, rawRows: [] }],
        ['an empty STOP result', { rawRows: [] }],
    ])('a MAX_TOKENS call next to %s -> nothing', (_name, over) => {
        const outcomes = [out({ finishReason: 'MAX_TOKENS', strictJson: false }), out({ label: 'pdf:2', ...over })];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(a.complete).toBe(false);
        expect(backfillRowsFromExtraction(a, outcomes)).toEqual([]);
    });

    it('a MAX_TOKENS call next to a complete, balance-verified call keeps the salvage', () => {
        const rows2 = [['2026-03-16', 'Boots', 10, 'e', 'Health']];
        const outcomes = [
            out({ finishReason: 'MAX_TOKENS', strictJson: false }),
            out({ label: 'pdf:2', rawRows: rows2, openingBalance: 100, closingBalance: 90 }),
        ];
        const a = assessExtractions(outcomes, { todayMs: today });
        expect(a.balanceChecks[1].outcome).toBe('verified');
        expect(backfillRowsFromExtraction(a, outcomes)).toHaveLength(2);
    });
});

describe('the truncation rule', () => {
    const goodRows = [
        ['2026-09-01', 'Tesco', 10, 'e', 'Food'],
        ['2026-09-02', 'Acme Salary', 1000, 'i', 'Income'],
    ];
    const outcome = (over: Partial<ExtractionOutcome> = {}): ExtractionOutcome => ({
        label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true, rawRows: goodRows, ...over,
    });
    const opts = { todayMs: day(2026, 10, 5).getTime() };

    it('all calls complete: rows are used (one list per file)', () => {
        const a = assessExtractions([outcome(), outcome({ label: 'pdf:2' })], opts);
        expect(a.complete).toBe(true);
        expect(a.reason).toBe('ok');
        expect(a.files).toHaveLength(2);
        expect(a.files[0]).toHaveLength(2);
    });

    it('ANY MAX_TOKENS call means NO file feeds the maths — even the ones that finished', () => {
        const a = assessExtractions([outcome(), outcome({ label: 'pdf:2', finishReason: 'MAX_TOKENS', strictJson: false })], opts);
        expect(a.complete).toBe(false);
        expect(a.reason).toBe('truncated');
        expect(a.files).toEqual([]);
        // ...but the salvaged rows may still feed the Recent Activity backfill.
        expect(a.backfillRows).toHaveLength(4);
    });

    it.each<[string, Partial<ExtractionOutcome>, string]>([
        ['a thrown call', { ok: false, finishReason: null, strictJson: false, rawRows: [] }, 'failed'],
        ['a missing finishReason', { finishReason: null }, 'truncated'],
        ['SAFETY', { finishReason: 'SAFETY' }, 'truncated'],
        ['unparseable JSON', { strictJson: false, rawRows: [] }, 'unparseable'],
        ['cut-short input text', { inputTruncated: true }, 'input_truncated'],
        ['an empty read', { rawRows: [] }, 'empty'],
    ])('%s makes the set incomplete', (_name, over, reason) => {
        expect(judgeExtraction(outcome(over))).toBe(reason);
        const a = assessExtractions([outcome(), outcome({ label: 'pdf:2', ...over })], opts);
        expect(a.complete).toBe(false);
        expect(a.files).toEqual([]);
    });

    it('no extraction at all is not complete', () => {
        expect(assessExtractions([], opts)).toMatchObject({ complete: false, reason: 'no_extraction', files: [] });
    });

    it('a read where too many rows fail validation is unreliable', () => {
        const bad = Array.from({ length: 4 }, (_, i) => [`not-a-date-${i}`, 'X', 5, 'e', 'Food']);
        const a = assessExtractions([outcome({ rawRows: [...goodRows, ...bad] })], opts);
        expect(a).toMatchObject({ complete: false, reason: 'too_many_rejected', files: [] });
    });
});

describe('the deterministic builder over extracted rows', () => {
    const rawRows: unknown[][] = [
        ['2026-08-01', 'Acme Ltd Salary', 1850, 'i', 'Income'],
        ['2026-08-02', 'Landlord Rent', 750, 'e', 'Housing'],
        ['2026-08-05', 'Netflix', 10.99, 'e', 'Subscriptions'],
        ['2026-08-09', 'Tesco', 410.5, 'e', 'Food'],
        ['2026-08-12', 'TfL', 380.4, 'e', 'Transport'],
        ['2026-08-20', 'ASOS', 560, 'e', 'Shopping'],
        ['2026-08-24', 'Cinema', 140, 'e', 'Entertainment'],
        ['2026-08-30', 'Amazon refund', 25, 'i', 'Shopping'],
    ];
    const build = () => {
        const { rows } = rowsToMathRows(rawRows, { todayMs: day(2026, 10, 5).getTime() });
        return lifted.buildDeterministicAnalysis(rows, '£');
    };

    it('gives identical output for identical input (no sampling anywhere)', () => {
        expect(build()).toEqual(build());
        expect(JSON.stringify(build())).toBe(JSON.stringify(build()));
    });

    it('scales the budget to income when spending exceeds it, and observed spending stays unscaled', () => {
        const analysis = build();
        const months = analysis.months_covered;
        expect(months).toBe(1);
        const spend = 750 + 10.99 + 410.5 + 380.4 + 560 + 140;
        expect(spend).toBeGreaterThan(1850); // over income: the cap applies
        expect(analysis.monthly_income_estimate).toBe(1850); // refunds are not income
        const observedTotal = analysis.observed_spending.reduce((sum, r) => sum + r.monthly_average, 0);
        expect(observedTotal).toBeCloseTo(spend, 1);

        // Budget categories = observed spending x (income / total), per category.
        const roundedTotal = analysis.observed_spending.reduce((sum, r) => sum + Math.round(r.monthly_average), 0);
        const scale = 1850 / roundedTotal;
        const flat: Record<string, number> = {};
        for (const bucket of ['needs', 'wants', 'savings'] as const) Object.assign(flat, analysis.suggested_budget[bucket].categories);
        for (const observed of analysis.observed_spending) {
            expect(flat[observed.category]).toBe(Math.round(Math.round(observed.monthly_average) * scale));
        }
        const budgetTotal = (['needs', 'wants', 'savings'] as const).reduce((sum, b) => sum + analysis.suggested_budget[b].total, 0);
        expect(Math.abs(budgetTotal - 1850)).toBeLessThanOrEqual(3); // per-category rounding only
    });

    it('does not scale a budget that fits inside income', () => {
        const { rows } = rowsToMathRows([
            ['2026-08-01', 'Acme Ltd Salary', 3000, 'i', 'Income'],
            ['2026-08-02', 'Tesco', 200, 'e', 'Food'],
        ], { todayMs: day(2026, 10, 5).getTime() });
        const analysis = lifted.buildDeterministicAnalysis(rows, '£');
        expect(analysis.suggested_budget.needs.categories.Food).toBe(200);
    });

    it('reports transaction_count and date_range from the rows', () => {
        const analysis = build();
        expect(analysis.transaction_count).toBe(rawRows.length);
        expect(analysis.date_range).toEqual({ from: '2026-08-01', to: '2026-08-30' });
    });
});

describe('buildExtractionPrompt', () => {
    const prompt = buildExtractionPrompt({
        todayIso: '2026-10-05',
        regionConventionsLine: "Amounts most likely use '.' and dates are DMY.",
        subject: 'this bank statement',
        hasPdf: true,
        screenshotGuidance: '',
        text: '',
    });

    it('states today, asks for EVERY row and drops the old window and cap', () => {
        expect(prompt).toContain('Today is 2026-10-05; statement rows are never dated after today.');
        expect(prompt).toMatch(/EVERY transaction/);
        expect(prompt).not.toMatch(/LAST 35 DAYS|at most 120|120 rows/);
    });

    it('pins the category rules: Income only for earnings, refunds keep their category', () => {
        expect(prompt).toMatch(/Income ONLY for salary, wages, benefits/);
        expect(prompt).toMatch(/refund keeps the category of what was refunded, with direction "i"/);
    });

    it('asks for own-account transfers as "ti"/"to" rows (not skipped) and still skips balance lines', () => {
        expect(prompt).toMatch(/Include transfers between the user's own accounts and card repayments as rows/);
        expect(prompt).toMatch(/"ti" \(transfer in\) or "to" \(transfer out\) and category "Other"/);
        expect(prompt).toMatch(/Still skip balance \/ summary \/ header lines/);
        expect(prompt).not.toMatch(/Skip transfers between/);
    });

    it('asks for the printed opening / closing balance, signed, null when absent or several accounts', () => {
        expect(prompt).toMatch(/opening_balance \/ closing_balance/);
        expect(prompt).toMatch(/overdrawn balance is negative/);
        expect(prompt).toMatch(/null for either one if it is not printed, or if the document covers several accounts/);
        expect(prompt).toContain('{"opening_balance":1234.56,"closing_balance":987.65,"rows":[[');
    });
});

describe('buildGeminiError', () => {
    it('classifies a timeout as GEMINI_TIMEOUT (504) BEFORE the not-found branch', () => {
        const err = Object.assign(new Error('statement_itemized timed out after 55000ms'), { name: 'TimeoutError' });
        const out = lifted.buildGeminiError(err);
        expect(out).toMatchObject({ status: 504, code: 'GEMINI_TIMEOUT' });
        expect(out.message).toBe('That statement took too long to read. Try fewer pages or a CSV export.');
        // The message alone is enough, too.
        expect(lifted.buildGeminiError(new Error('x timed out after 1ms')).code).toBe('GEMINI_TIMEOUT');
    });

    it('no longer calls every SDK URL error "model unavailable"', () => {
        const sdk = Object.assign(
            new Error('[GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent: [503 Service Unavailable]'),
            { status: 503 },
        );
        expect(lifted.buildGeminiError(sdk).code).toBe('GEMINI_UPSTREAM');
        expect(lifted.buildGeminiError(new Error('fetch failed for model endpoint')).code).not.toBe('GEMINI_MODEL_UNAVAILABLE');
    });

    it('still reports a retired / missing model', () => {
        expect(lifted.buildGeminiError(Object.assign(new Error('x'), { status: 404 })).code).toBe('GEMINI_MODEL_UNAVAILABLE');
        expect(lifted.buildGeminiError(new Error('model is no longer available')).code).toBe('GEMINI_MODEL_UNAVAILABLE');
        expect(lifted.buildGeminiError(new Error('Requested entity was not found')).code).toBe('GEMINI_MODEL_UNAVAILABLE');
    });

    it('keeps rate limits and provider rejections', () => {
        expect(lifted.buildGeminiError(Object.assign(new Error('x'), { status: 429 })).code).toBe('RATE_LIMIT');
        expect(lifted.buildGeminiError(Object.assign(new Error('x'), { status: 403 })).code).toBe('GEMINI_REJECTED');
    });
});

describe('index.ts wiring', () => {
    it('extracts every row per file in parallel with 16k output, and truncation decides rows_source', () => {
        expect(SOURCE).toMatch(/EXTRACTION_MAX_OUTPUT_TOKENS/);
        expect(SOURCE).toMatch(/const wholePdfJob = \(data: string, index: number\): ExtractionJob/);
        expect(SOURCE).toMatch(/Promise\.all\(jobs\.map\(runExtraction\)\)/);
        expect(SOURCE).toMatch(/mergeChunkedOutcomes\(jobs, outcomes\)/);
        expect(SOURCE).toMatch(/resolveExtractedRows\(\s*csvScoreFiles,\s*extractionOutcomes/);
        expect(SOURCE).toMatch(/const rowsSource: 'extracted' \| 'none' = assessment\.complete \? 'extracted' : 'none'/);
        expect(SOURCE).not.toMatch(/needItemizedCall/);
    });

    it('both prompts state today', () => {
        expect(SOURCE).toContain('Today is ${todayIso}; statement rows are never dated after today.');
        expect(SOURCE).toMatch(/const todayIso = new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/);
    });

    it('logs the cached-token count and returns finishReason from callGemini', () => {
        expect(SOURCE).toContain('cachedContentTokenCount: usage?.cachedContentTokenCount ?? 0');
        expect(SOURCE).toMatch(/Promise<GeminiTextResult>/);
    });

    it('the figures come from the deterministic builder when rows are complete', () => {
        expect(SOURCE).toMatch(/const deterministic = assessment\.complete \? buildDeterministicAnalysis\(rowsForMath, currencySymbol\) : null/);
        expect(SOURCE).toMatch(/analysis\.suggested_budget = deterministic\.suggested_budget/);
        expect(SOURCE).toMatch(/analysis\.observed_spending = deterministic\.observed_spending/);
    });

    it('a mixed upload with an incomplete extraction keeps today\'s CSV-row override for observed spending', () => {
        expect(SOURCE).toMatch(
            /\} else if \(csvTransactions\.length > 0\) \{[\s\S]{0,400}analysis\.observed_spending = observedSpendingFor\(csvRowsDeduped\);[\s\S]{0,120}analysis\.months_covered = monthCountFor\(csvRowsDeduped\);/,
        );
    });

    it('adds rows_source, coverage, cached and analyzed_at without removing a field', () => {
        expect(SOURCE).toMatch(/analysis\.rows_source = rowsSource/);
        expect(SOURCE).toMatch(/rows_source: 'parsed' as const/);
        expect((SOURCE.match(/analyzed_at: analyzedAt/g) ?? []).length).toBe(4);
        expect((SOURCE.match(/cached: false/g) ?? []).length).toBe(4);
        for (const kept of ['observed_spending', 'suggested_budget', 'months_covered', 'transaction_count', 'date_range', 'itemized_transactions', 'reconciliation', 'closing_balance', 'bank_name']) {
            expect(SOURCE).toContain(kept);
        }
    });
});

describe('resolveExtractedRows (the rows both the normal path and the failure rescues compute from)', () => {
    const goodRows = [
        ['2026-09-01', 'Tesco', 10, 'e', 'Food'],
        ['2026-09-02', 'Acme Salary', 1000, 'i', 'Income'],
    ];
    const outcome = (over: Partial<ExtractionOutcome> = {}): ExtractionOutcome => ({
        label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true, rawRows: goodRows, ...over,
    });
    const opts = { todayMs: day(2026, 10, 5).getTime(), clean: lifted.cleanMerchant };

    it('complete extraction: CSV rows + extracted rows, an overlapping export deduped across files', () => {
        const csv = [[
            row(day(2026, 9, 1), 'Tesco', -10, 'Food'),
            row(day(2026, 9, 2), 'Acme Salary', 1000, 'Income'),
            row(day(2026, 9, 3), 'Boots', -7.5, 'Health'),
            row(day(2026, 8, 20), 'Gym', -30, 'Health'),
        ]];
        const overlapping = outcome({
            rawRows: [
                ['2026-09-01', 'Tesco', 10, 'e', 'Food'],
                ['2026-09-02', 'Acme Salary', 1000, 'i', 'Income'],
                ['2026-09-03', 'Boots', 7.5, 'e', 'Health'],
                ['2026-09-04', 'Spar', 4, 'e', 'Food'],
            ],
        });
        const { assessment, rowsForMath } = resolveExtractedRows(csv, [overlapping], opts);
        expect(assessment.complete).toBe(true);
        // The three shared rows are the same export twice: only the genuinely new Spar is added.
        expect(rowsForMath).toHaveLength(5);
        expect(rowsForMath.filter((r) => r.merchant === 'Tesco')).toHaveLength(1);
    });

    it('a single coincidental charge between a CSV and a PDF (two accounts) is kept', () => {
        const csv = [[row(day(2026, 9, 1), 'Tesco', -10, 'Food'), row(day(2026, 8, 20), 'Gym', -30, 'Health')]];
        const { rowsForMath } = resolveExtractedRows(csv, [outcome()], opts);
        expect(rowsForMath).toHaveLength(4);
        expect(rowsForMath.filter((r) => r.merchant === 'Tesco')).toHaveLength(2);
    });

    it('the rescue input: a pure PDF run (no CSV) with complete extraction yields a full analysis', () => {
        const { assessment, rowsForMath } = resolveExtractedRows([], [outcome()], opts);
        expect(assessment.complete).toBe(true);
        const analysis = lifted.buildDeterministicAnalysis(rowsForMath, '£');
        expect(analysis.transaction_count).toBe(2);
        expect(analysis.monthly_income_estimate).toBe(1000);
        expect(lifted.coverageFromRows(rowsForMath).transaction_count).toBe(2);
    });

    it.each<[string, Partial<ExtractionOutcome>]>([
        ['a failed call', { ok: false, finishReason: null, strictJson: false, rawRows: [] }],
        ['a truncated call', { finishReason: 'MAX_TOKENS', strictJson: false }],
        ['an empty call', { rawRows: [] }],
    ])('%s: no rows for maths, so the caller keeps its CSV-only fallback / error', (_name, over) => {
        const csv = [[row(day(2026, 9, 1), 'Tesco', -10, 'Food')]];
        const { assessment, rowsForMath } = resolveExtractedRows(csv, [outcome(), outcome({ label: 'pdf:2', ...over })], opts);
        expect(assessment.complete).toBe(false);
        expect(rowsForMath).toEqual([]);
    });

    it('no extraction jobs at all is not complete', () => {
        expect(resolveExtractedRows([[row(day(2026, 9, 1), 'Tesco', -10)]], [], opts).rowsForMath).toEqual([]);
    });
});

describe('index.ts: extraction rescue when the main analysis call fails', () => {
    const rescueBody = SOURCE.slice(
        SOURCE.indexOf('const rescueFromExtractedRows'),
        SOURCE.indexOf('rawResponse = (await callGemini(prompt'),
    );

    it('uses the shared resolver and the deterministic builder, flagged rows_source extracted', () => {
        expect(rescueBody).toMatch(/await extractionPromise/);
        expect(rescueBody).toMatch(/resolveExtractedRows\(/);
        expect(rescueBody).toMatch(/if \(!rescueAssessment\.complete\) return null/);
        expect(rescueBody).toMatch(/buildDeterministicAnalysis\(rescueRows, currencySymbol\)/);
        expect(rescueBody).toMatch(/rows_source: 'extracted' as const/);
        expect(rescueBody).toMatch(/coverage: \{ \.\.\.coverageFromRows\(rescueRows\), verified: rescueAssessment\.verified \}/);
        expect(rescueBody).toMatch(/wantItemized \|\| csvTransactions\.length > 0 \? built\.itemized_transactions : \[\]/);
    });

    it('the success path computes rowsForMath through the same resolver', () => {
        expect(SOURCE).toMatch(/const \{ assessment, rowsForMath \} = resolveExtractedRows\(/);
    });

    it('refunds only an unusable result; caches only a usable one under the statement cache guard', () => {
        expect(rescueBody).toMatch(/if \(!isUsableStatementAnalysis\(rescued\)\) \{\s*await refundFreeScan\?\.\('empty_analysis'\);\s*\} else if \(statementCacheId\) \{\s*const written = await storeStatementAnalysis/);
        expect(rescueBody).toMatch(/if \(written\.canonical\) return jsonResponse\(written\.canonical, 200, req\)/);
        // A returned success never refunds on its own.
        expect(rescueBody).not.toMatch(/invalid_provider_response/);
    });

    it('logs counts and labels only', () => {
        const log = rescueBody.slice(rescueBody.indexOf("console.log('[analyze-bank-statement] analysis failed"));
        expect(log.slice(0, log.indexOf('});'))).toMatch(/cause,\s*complete:[^]*reason:[^]*calls:[^]*rows: rescueRows\.length/);
    });

    it('provider-error branch: rescue first, never on RATE_LIMIT, then the CSV fallback, else rethrow (refund)', () => {
        expect(SOURCE).toMatch(
            /const providerRateLimited = providerErr instanceof FunctionHttpError && providerErr\.code === 'RATE_LIMIT';\s*if \(!providerRateLimited\) \{[\s\S]{0,260}rescueFromExtractedRows\('provider_error'\)[\s\S]{0,80}if \(rescued\) return rescued;\s*\}\s*if \(csvTransactions\.length > 0 && !providerRateLimited\) \{[\s\S]{0,1400}throw providerErr;/,
        );
    });

    it('retry-failed branch: rescue before the CSV fallback and before the refunding 502', () => {
        expect(SOURCE).toMatch(
            /console\.error\('Retry also failed:'[\s\S]{0,300}rescueFromExtractedRows\('retry_failed'\)[\s\S]{0,120}if \(csvTransactions\.length > 0\) \{[\s\S]{0,400}await refundFreeScan\?\.\('invalid_provider_response'\)/,
        );
    });

    it('awaiting extractionPromise cannot throw: every job is caught inside runExtraction', () => {
        const run = SOURCE.slice(SOURCE.indexOf('const runExtraction'), SOURCE.indexOf('const extractionPromise'));
        expect(run).toMatch(/try \{[\s\S]*await callGemini\([\s\S]*\} catch \(err\) \{[\s\S]*return \{ label: job\.label, ok: false/);
        expect(SOURCE).toMatch(/const extractionPromise: Promise<ExtractionOutcome\[\]> = buildExtractionJobs\(\)\.then\(async \(jobs\) => \{\s*const outcomes = await Promise\.all\(jobs\.map\(runExtraction\)\)/);
        // Building the jobs (cutting a PDF) must not be able to reject either.
        const build = SOURCE.slice(SOURCE.indexOf('const buildPdfExtractionJobs'), SOURCE.indexOf('const buildExtractionJobs'));
        expect(build).toMatch(/try \{[\s\S]*\} catch \(err\) \{[\s\S]*return filePdfs\.map\(wholePdfJob\)/);
    });
});

// ── Valid JSON + STOP is not proof: the statement's own balances are ─────────
describe('salvageExtractionRows: printed balances', () => {
    it('reads opening / closing balances (signed) from the new shape', () => {
        const read = salvageExtractionRows('{"opening_balance":1234.56,"closing_balance":-987.65,"rows":[["2026-03-15","Tesco",42.1,"e","Food"]]}');
        expect(read).toMatchObject({ complete: true, openingBalance: 1234.56, closingBalance: -987.65 });
        expect(read.rows).toHaveLength(1);
    });

    it('null / missing / non-numeric balances are null', () => {
        expect(salvageExtractionRows('{"opening_balance":null,"closing_balance":null,"rows":[["2026-03-15","Tesco",1,"e","Food"]]}'))
            .toMatchObject({ complete: true, openingBalance: null, closingBalance: null });
        expect(salvageExtractionRows('{"opening_balance":"n/a","closing_balance":{},"rows":[["2026-03-15","Tesco",1,"e","Food"]]}'))
            .toMatchObject({ openingBalance: null, closingBalance: null });
    });

    it('the OLD shape with no balances still parses', () => {
        const read = salvageExtractionRows('{"rows":[["2026-03-15","Tesco",42.1,"e","Food"]]}');
        expect(read).toMatchObject({ complete: true, openingBalance: null, closingBalance: null });
        expect(read.rows).toHaveLength(1);
    });

    it('a cut response keeps its complete rows (transfer rows included) but never a balance', () => {
        const cut = '{"opening_balance":100,"closing_balance":50,"rows":[["2026-03-15","Tesco",42.1,"e","Food"],["2026-03-14","To Savings",500,"to","Other"],["2026-03-13","Cof';
        const read = salvageExtractionRows(cut);
        expect(read.complete).toBe(false);
        expect(read.rows).toHaveLength(2);
        expect(read.openingBalance).toBeNull();
    });
});

describe('transfer rows ("ti" / "to" / "t")', () => {
    const today = day(2026, 10, 5).getTime();

    it('are excluded from the math rows but returned signed for the balance check', () => {
        const { rows, transfers, rejected } = rowsToMathRows([
            ['2026-10-01', 'Tesco', 42.1, 'e', 'Food'],
            ['2026-10-02', 'To Savings Pot', 500, 'to', 'Other'],
            ['2026-10-03', 'From Savings Pot', 120, 'ti', 'Other'],
            ['2026-10-04', 'Card repayment', 80, 't', 'Other'],
        ], { todayMs: today });
        expect(rejected).toBe(0);
        expect(rows.map((r) => r.amount)).toEqual([-42.1]);
        expect(transfers).toEqual([-500, 120, -80]);
    });

    it('an invalid transfer row (bad date) is rejected like any other row', () => {
        const { transfers, rejected } = rowsToMathRows([['nope', 'To Savings', 5, 'to', 'Other']], { todayMs: today });
        expect(transfers).toEqual([]);
        expect(rejected).toBe(1);
    });

    it('never reach the Recent Activity backfill', () => {
        const a = assessExtractions([{
            label: 'pdf:1', ok: true, finishReason: 'MAX_TOKENS', strictJson: false,
            rawRows: [['2026-09-01', 'Tesco', 10, 'e', 'Food'], ['2026-09-02', 'To Savings', 500, 'to', 'Other']],
        }], { todayMs: today });
        expect(a.backfillRows).toEqual([['2026-09-01', 'Tesco', 10, 'e', 'Food']]);
    });
});

describe('checkBalances', () => {
    it('verified when the signed rows equal closing - opening', () => {
        expect(checkBalances(1000, 1957.9, [-42.1, 1000])).toEqual({ outcome: 'verified', delta: expect.closeTo(0, 6) });
    });

    it('unverifiable when either balance is missing or not a number', () => {
        for (const [o, c] of [[null, 5], [5, null], [undefined, undefined], [NaN, 5]] as [number | null | undefined, number | null | undefined][]) {
            expect(checkBalances(o, c, [1, 2])).toEqual({ outcome: 'unverifiable', delta: 0 });
        }
    });

    it('mismatch beyond max(1.00, 0.5% of total magnitude)', () => {
        // magnitude 3000 -> tolerance 15; a 20 gap is a mismatch, a 12 gap is not.
        expect(checkBalances(0, 2020, [-500, 2500]).outcome).toBe('mismatch');
        expect(checkBalances(0, 2012, [-500, 2500]).outcome).toBe('verified');
        // tiny statement: the floor is 1.00
        expect(checkBalances(0, 10.9, [-10, 20]).outcome).toBe('verified');
        expect(checkBalances(0, 12.5, [-10, 20]).outcome).toBe('mismatch');
    });

    it('an overdrawn (negative) balance is handled by sign', () => {
        expect(checkBalances(-50, -92.1, [-42.1]).outcome).toBe('verified');
    });
});

describe('assessExtractions: balance verification', () => {
    const today = day(2026, 10, 5).getTime();
    // opening 1000 -> closing 1957.9: -42.10 groceries, +1000 salary.
    const rows = [
        ['2026-09-01', 'Tesco', 42.1, 'e', 'Food'],
        ['2026-09-02', 'Acme Salary', 1000, 'i', 'Income'],
    ];
    const pdf = (over: Partial<ExtractionOutcome> = {}): ExtractionOutcome => ({
        label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true, rawRows: rows,
        openingBalance: 1000, closingBalance: 1957.9, ...over,
    });

    it('matching balances: complete, verified, check logged per job', () => {
        const a = assessExtractions([pdf()], { todayMs: today });
        expect(a.complete).toBe(true);
        expect(a.verified).toBe(true);
        expect(a.balanceChecks).toEqual([{ label: 'pdf:1', outcome: 'verified', delta: expect.closeTo(0, 6) }]);
    });

    it('a MISSING row (balance does not add up) makes the whole run incomplete, even on STOP + valid JSON', () => {
        const a = assessExtractions([pdf({ rawRows: [rows[1]] })], { todayMs: today });
        expect(a.complete).toBe(false);
        expect(a.reason).toBe('balance_mismatch');
        expect(a.files).toEqual([]);
        expect(a.verified).toBe(false);
        expect(a.balanceChecks[0].outcome).toBe('mismatch');
        // salvaged rows still feed the backfill
        expect(a.backfillRows).toHaveLength(1);
    });

    it('one mismatching PDF poisons the run even when the other PDF verified', () => {
        const a = assessExtractions([pdf(), pdf({ label: 'pdf:2', rawRows: [rows[1]] })], { todayMs: today });
        expect(a).toMatchObject({ complete: false, reason: 'balance_mismatch', verified: false, files: [] });
    });

    it('transfers count toward the balance but not toward the math rows', () => {
        // opening 1000, -42.10 spend, +1000 salary, -500 to savings, +120 from savings -> closing 1577.90
        const withTransfers = [...rows, ['2026-09-03', 'To Savings Pot', 500, 'to', 'Other'], ['2026-09-04', 'From Savings Pot', 120, 'ti', 'Other']];
        const a = assessExtractions([pdf({ rawRows: withTransfers, closingBalance: 1577.9 })], { todayMs: today });
        expect(a.complete).toBe(true);
        expect(a.verified).toBe(true);
        expect(a.files[0]).toHaveLength(2); // spending/income rows only
        // Skipping the transfers (the old behaviour) would NOT verify:
        const skipped = assessExtractions([pdf({ rawRows: rows, closingBalance: 1577.9 })], { todayMs: today });
        expect(skipped).toMatchObject({ complete: false, reason: 'balance_mismatch' });
    });

    it('no balances: unverifiable is allowed (today\'s completeness rules), but not verified', () => {
        const a = assessExtractions([pdf({ openingBalance: null, closingBalance: null })], { todayMs: today });
        expect(a.complete).toBe(true);
        expect(a.verified).toBe(false);
        expect(a.balanceChecks[0].outcome).toBe('unverifiable');
        // old-shape outcomes (fields absent) behave the same
        const old = assessExtractions([{ label: 'pdf:1', ok: true, finishReason: 'STOP', strictJson: true, rawRows: rows }], { todayMs: today });
        expect(old).toMatchObject({ complete: true, verified: false });
    });

    it('verified needs EVERY pdf job verified and at least one pdf job', () => {
        const mixed = assessExtractions([pdf(), pdf({ label: 'pdf:2', openingBalance: null, closingBalance: null })], { todayMs: today });
        expect(mixed).toMatchObject({ complete: true, verified: false });
        // screenshots/text jobs without balances do not stop a verified PDF
        const withShots = assessExtractions([pdf(), { label: 'screenshots', ok: true, finishReason: 'STOP', strictJson: true, rawRows: rows }], { todayMs: today });
        expect(withShots).toMatchObject({ complete: true, verified: true });
        // no PDF job at all
        const noPdf = assessExtractions([{ label: 'screenshots', ok: true, finishReason: 'STOP', strictJson: true, rawRows: rows }], { todayMs: today });
        expect(noPdf).toMatchObject({ complete: true, verified: false });
    });

    it('a mismatch yields no rowsForMath (rows_source none) via the shared resolver', () => {
        const { assessment, rowsForMath } = resolveExtractedRows([], [pdf({ rawRows: [rows[1]] })], { todayMs: today, clean: lifted.cleanMerchant });
        expect(assessment.complete).toBe(false);
        expect(rowsForMath).toEqual([]);
    });
});

describe('index.ts: mixed uploads and the verified flag', () => {
    it('the deterministic CSV fast path is taken only when no unparsed text file exists', () => {
        expect(SOURCE).toMatch(
            /if \(\s*filePdfs\.length === 0 && fileImages\.length === 0 &&\s*extractionTextBlocks\.length === 0 && unreadTextFiles === 0 && csvTransactions\.length > 0\s*\) \{[\s\S]{0,200}using deterministic CSV analysis/,
        );
    });

    it('a CSV that parsed plus a text file that did not: the unparsed one is queued for the text extraction job', () => {
        const parseLoop = SOURCE.slice(SOURCE.indexOf('const csvTransactions: ParsedTransaction[] = [];'), SOURCE.indexOf('// If no text content AND no PDFs'));
        expect(parseLoop).toMatch(/extractionTextBlocks\.push\(raw\)/);
        // A short (<= 50 chars) unparsed file is still an unread file: queued and counted, never skipped.
        expect(parseLoop).toMatch(/if \(text\.trim\(\)\.length > 0\) \{[\s\S]{0,200}unreadTextFiles\+\+;\s*extractionTextBlocks\.push\(raw\)/);
        expect(parseLoop).toMatch(/if \(text\.trim\(\)\.length > 50\) allReadableTexts\.push\(raw\)/);
        expect(parseLoop).toMatch(/if \(parsed\.transactions\.length === 0\) \{\s*extractionTextBlocks\.push\(readable\)/);
        expect(SOURCE).toMatch(/if \(extractionTextBlocks\.length > 0\) \{\s*jobs\.push\(\{\s*label: 'text'/);
    });

    it('the CSV-only fallback after a provider failure is never presented as a complete parse', () => {
        const fallback = SOURCE.slice(SOURCE.indexOf("console.warn('[analyze-bank-statement] Gemini failed; using deterministic CSV fallback:'"), SOURCE.indexOf('throw providerErr;'));
        expect(fallback).toMatch(/rows_source: 'none' as const/);
        expect(fallback).not.toMatch(/rows_source: 'parsed'/);
        expect(fallback).toMatch(/verified: false/);
    });

    it('rows_source parsed stays on the pure-CSV fast path only', () => {
        expect((SOURCE.match(/rows_source: 'parsed' as const/g) ?? []).length).toBe(1);
    });

    it('coverage.verified is additive: set from the assessment on the extracted paths, false elsewhere', () => {
        expect(SOURCE).toMatch(/analysis\.coverage = \{ \.\.\.coverageFromRows\(rowsForMath\), verified: assessment\.verified \}/);
        expect(SOURCE).toMatch(/transaction_count: Number\.isFinite\(modelTxCount\) && modelTxCount > 0 \? modelTxCount : 0,\s*verified: false,/);
        // the top-level CSV reconciliation is untouched
        expect(SOURCE).toMatch(/const reconciliation: ReconciliationResult \| null = csvTransactions\.length > 0/);
    });

    it('passes the printed balances from the extraction read into the outcome, and logs only label:outcome:delta', () => {
        expect(SOURCE).toMatch(/openingBalance: read\.openingBalance,\s*closingBalance: read\.closingBalance/);
        expect(SOURCE).toMatch(/return `\$\{check\.label\}:\$\{check\.outcome\}:\$\{Math\.round\(check\.delta\)\}`/);
    });
});
