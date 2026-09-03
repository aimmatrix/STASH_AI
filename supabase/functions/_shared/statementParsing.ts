// supabase/functions/_shared/statementParsing.ts
//
// Pure, side-effect-free statement parsing primitives shared by
// analyze-bank-statement (and unit-tested by jest — no Deno globals here).
//
// Why this module exists (three money-math bugs found 2026-09-02):
//
//   (a) The old parseMoney() treated "1.234,56" (German/Spanish/Dutch/Italian/
//       Turkish CSV exports) as "1.23456" — every amount on the statement came
//       out ~1000x too small, silently.
//   (b) The old parseTransactionDate() read EVERY NN/NN/NNNN as day-first, so a
//       US MM/DD/YYYY export swapped month and day, and any row with a day > 12
//       in the month slot returned null and was dropped from the analysis.
//   (c) Balance columns were only used to FIND the header row. Nothing ever
//       checked that the rows we read actually add up to the statement's own
//       balance change, so a partially-read file scored as a complete one.
//
// The fix for (a) and (b) is the same shape: separator/order is a property of
// the FILE, not of a cell. Detect once from every sample in the file, then
// parse every row with that decision.

export type DecimalSeparator = '.' | ',';
export type ThousandsSeparator = ',' | '.' | ' ' | '';
export type DateOrder = 'DMY' | 'MDY' | 'YMD';

export interface NumberFormat {
    decimal: DecimalSeparator;
    thousands: ThousandsSeparator;
    /** 0 when nothing in the file disambiguated (region hint / default used). */
    confidence: number;
}

export interface DateOrderDetection {
    order: DateOrder;
    /** 0 when nothing in the file disambiguated (region hint used). */
    confidence: number;
}

export interface ReconciliationResult {
    /** null when either balance is missing — "unknown", never "fine". */
    ok: boolean | null;
    /** Sum of the parsed row amounts (signed). */
    net: number;
    /** closing - opening, or null when either is missing. */
    expectedNet: number | null;
    /** net - expectedNet, or null. */
    delta: number | null;
    /** |delta| as a % of |expectedNet|, or null when expectedNet is 0/missing. */
    deltaPct: number | null;
}

/** Absolute money tolerance before a reconciliation is called a mismatch. */
const RECONCILE_ABS_TOLERANCE = 1.0;
/**
 * Relative tolerance, as a fraction of TURNOVER (Σ|amount|) rather than of the
 * net change. A month of £4,000 in and £3,950 out nets £50, and 1% of £50 is
 * 50p — so a whole missing £30 row passed reconciliation while a £2 rounding
 * artefact on a £10 net failed it. Turnover is what the parse actually had to
 * read, so it is what the tolerance should scale with.
 */
const RECONCILE_REL_TOLERANCE = 0.005;

/** Σ|amount| over the rows we read — the size of the job, not the net result. */
function turnoverOf(rows: { amount: number }[]): number {
    return round2((rows ?? []).reduce((sum, row) => {
        const amount = Number(row?.amount);
        return Number.isFinite(amount) ? sum + Math.abs(amount) : sum;
    }, 0));
}

/** max(£1.00, 0.5% of turnover). */
function reconcileToleranceFor(rows: { amount: number }[]): number {
    return Math.max(RECONCILE_ABS_TOLERANCE, turnoverOf(rows) * RECONCILE_REL_TOLERANCE);
}

function round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Every whitespace form a bank export uses as a thousands separator. */
const SPACE_CLASS = /[\s   ]/g;

/**
 * Reduce a cell to the characters that carry numeric meaning: digits, both
 * separators and a sign. Currency symbols, DR/CR suffixes and parentheses go.
 */
function numericCore(value: string): string {
    return value
        .replace(SPACE_CLASS, '')
        .replace(/[^\d.,-]/g, '');
}

type SeparatorVote = 'dot' | 'comma' | null;

/**
 * What ONE cell says about which character is the decimal separator.
 *  - both separators present → the LAST one is the decimal (universal rule)
 *  - one separator, followed by exactly 3 digits → it is a thousands grouper,
 *    so the OTHER character is the decimal
 *  - one separator, followed by 1-2 digits → it is the decimal
 *  - no separator → no evidence
 */
function classifyCell(core: string): SeparatorVote {
    const lastDot = core.lastIndexOf('.');
    const lastComma = core.lastIndexOf(',');
    if (lastDot >= 0 && lastComma >= 0) {
        return lastDot > lastComma ? 'dot' : 'comma';
    }
    if (lastComma >= 0) {
        const after = core.length - lastComma - 1;
        const commaCount = (core.match(/,/g) ?? []).length;
        if (commaCount > 1) return 'dot'; // 1,234,567 — commas group
        return after === 3 ? 'dot' : 'comma';
    }
    if (lastDot >= 0) {
        const after = core.length - lastDot - 1;
        const dotCount = (core.match(/\./g) ?? []).length;
        if (dotCount > 1) return 'comma'; // 1.234.567 — dots group
        return after === 3 ? 'comma' : 'dot';
    }
    return null;
}

/**
 * Infer the file's number format from every amount cell in it.
 *
 * `regionHint` is `regionAdviceFor(regionCode).decimalSeparator` — used only
 * when the file itself never disambiguates (e.g. every amount is "12.50",
 * which is valid under both conventions).
 */
export function detectNumberFormat(
    samples: string[],
    regionHint: DecimalSeparator | null = null,
): NumberFormat {
    let dot = 0;
    let comma = 0;
    let spaceGrouped = false;
    let sawComma = false;
    let sawDot = false;

    for (const sample of samples) {
        const raw = String(sample ?? '');
        if (!raw.trim()) continue;
        if (/\d[\s   ]\d{3}\b/.test(raw)) spaceGrouped = true;
        const core = numericCore(raw);
        if (!/\d/.test(core)) continue;
        if (core.includes(',')) sawComma = true;
        if (core.includes('.')) sawDot = true;
        const vote = classifyCell(core);
        if (vote === 'dot') dot++;
        else if (vote === 'comma') comma++;
    }

    const total = dot + comma;
    if (total === 0) {
        const decimal: DecimalSeparator = regionHint === ',' ? ',' : '.';
        return { decimal, thousands: spaceGrouped ? ' ' : '', confidence: 0 };
    }

    const decimal: DecimalSeparator = comma > dot ? ',' : '.';
    const winner = Math.max(dot, comma);
    const confidence = winner / total;
    let thousands: ThousandsSeparator = '';
    if (spaceGrouped) thousands = ' ';
    else if (decimal === '.' && sawComma) thousands = ',';
    else if (decimal === ',' && sawDot) thousands = '.';
    return { decimal, thousands, confidence };
}

/** The format used when a caller has no file-level evidence at all. */
export const DEFAULT_NUMBER_FORMAT: NumberFormat = { decimal: '.', thousands: ',', confidence: 0 };

/**
 * Parse one money cell under a KNOWN file format.
 *
 * Handles, with the file's own convention: "1.234,56", "1,234.56", "1 234,56",
 * "1234,5", "£1,234", "(12.50)", "12.50-", "12.50 DR", "-€5", "5.00 CR".
 * Debit/credit words, parentheses and trailing minus keep the semantics the
 * old inline parseMoney() had.
 */
export function parseMoneyWith(value: unknown, format: NumberFormat = DEFAULT_NUMBER_FORMAT): number {
    if (value === null || value === undefined) return 0;
    const raw = String(value).trim();
    if (!raw) return 0;

    const hasParentheses = /^\(.*\)$/.test(raw);
    const hasTrailingMinus = /-\s*$/.test(raw);
    const isDebit = /\b(?:dr|debit|withdrawal|money out|paid out)\b/i.test(raw);
    const isCredit = /\b(?:cr|credit|deposit|money in|paid in)\b/i.test(raw);

    const core = numericCore(raw);
    if (!/\d/.test(core)) return 0;
    const hasLeadingMinus = /^-/.test(core);

    const decimalChar = format?.decimal === ',' ? ',' : '.';
    const digitsOnly = core.replace(/[^\d]/g, '');
    if (!digitsOnly) return 0;

    let intDigits = digitsOnly;
    let fracDigits = '';
    const lastDecimal = core.lastIndexOf(decimalChar);
    if (lastDecimal >= 0) {
        const occurrences = core.split(decimalChar).length - 1;
        const after = core.slice(lastDecimal + 1).replace(/[^\d]/g, '');
        // A repeated "decimal" char whose last group is exactly 3 digits is
        // grouping, not a decimal point (e.g. "1.234.567" in a dot-decimal
        // file): treat the whole thing as an integer.
        const isGrouping = occurrences > 1 && after.length === 3;
        if (!isGrouping && after.length > 0 && after.length <= 6) {
            intDigits = core.slice(0, lastDecimal).replace(/[^\d]/g, '');
            fracDigits = after;
        }
    }

    const magnitude = Number.parseFloat(`${intDigits || '0'}.${fracDigits || '0'}`);
    if (!Number.isFinite(magnitude)) return 0;

    const negative = hasParentheses || hasTrailingMinus || hasLeadingMinus || (isDebit && !isCredit);
    return negative ? -Math.abs(magnitude) : Math.abs(magnitude);
}

/**
 * Parse a cell that is allowed to be BLANK — the running-balance column.
 *
 * parseMoneyWith() returns 0 for "-", "—", "n/a" and "" because an amount cell
 * that reads as nothing contributes nothing. A BALANCE cell is different: 0
 * means "this account held zero", and a statement whose balance column is
 * dashed out was reconciling every row against a fictional zero balance. Null
 * means "unknown" and drops the row out of the balance evidence entirely.
 */
export function parseBalanceCell(value: unknown, format: NumberFormat = DEFAULT_NUMBER_FORMAT): number | null {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    // No digit anywhere → "-", "—", "n/a", "N/A", "not available".
    if (!/\d/.test(raw)) return null;
    const parsed = parseMoneyWith(raw, format);
    return Number.isFinite(parsed) ? parsed : null;
}

const MONTH_LOOKUP: Record<string, number> = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

/** How a whole date column behaves when read under ONE order. */
interface ColumnShape {
    /** Dates run one way only (a statement is never shuffled). */
    monotonic: boolean;
    /** Newest minus oldest, in whole calendar days (DST-proof). */
    spanDays: number;
    parsed: number;
}

function columnShape(samples: string[], order: DateOrder): ColumnShape | null {
    const times: number[] = [];
    for (const sample of samples) {
        const date = parseTransactionDateWith(sample, order);
        if (date instanceof Date && !Number.isNaN(date.getTime())) {
            // Whole days from the calendar fields — a span measured in ms would
            // differ by an hour either side of a DST change and turn a genuine
            // draw into a coin-flip win.
            times.push(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
        }
    }
    if (times.length < 2) return null;
    let nonDecreasing = true;
    let nonIncreasing = true;
    for (let i = 1; i < times.length; i++) {
        if (times[i] < times[i - 1]) nonDecreasing = false;
        if (times[i] > times[i - 1]) nonIncreasing = false;
    }
    return {
        monotonic: nonDecreasing || nonIncreasing,
        spanDays: Math.max(...times) - Math.min(...times),
        parsed: times.length,
    };
}

/**
 * Break a genuine DMY/MDY tie using the SHAPE of the column rather than the
 * region hint alone.
 *
 * A statement is a time-ordered ledger: read under the right order its dates
 * run one way and cover a short window; read under the wrong one they usually
 * zig-zag, and when they don't (05/03, 07/03, 09/03 read month-first) they get
 * smeared across most of a year. So: prefer the order that is monotonic, and
 * between two monotonic readings prefer the tighter span. Only a true draw
 * falls through to the region hint — which is what a US-hinted single-month
 * European export used to lose on, silently spreading one month over six.
 */
function monotonicTieBreak(samples: string[], regionHint: DateOrder): DateOrder {
    if (regionHint === 'YMD') return regionHint;
    const dmy = columnShape(samples, 'DMY');
    const mdy = columnShape(samples, 'MDY');
    if (!dmy || !mdy) return regionHint;
    if (dmy.monotonic !== mdy.monotonic) return dmy.monotonic ? 'DMY' : 'MDY';
    if (dmy.monotonic && mdy.monotonic && dmy.spanDays !== mdy.spanDays) {
        return dmy.spanDays < mdy.spanDays ? 'DMY' : 'MDY';
    }
    return regionHint;
}

/**
 * Infer the file's date order from every date cell in it.
 *
 * Any numeric date with a component > 12 settles it for the whole file — a
 * statement never mixes orders. ISO (YYYY-MM-DD) is self-describing. When
 * nothing disambiguates (every date is 01/02/2026-shaped) the column's own
 * shape decides (see monotonicTieBreak), and only a true draw falls back to
 * the region hint — which is the whole point: a US export must not be read
 * day-first, and a single-month European export must not be smeared across
 * six months because the hint said MDY.
 */
export function detectDateOrder(samples: string[], regionHint: DateOrder = 'DMY'): DateOrderDetection {
    let dmy = 0;
    let mdy = 0;
    let ymd = 0;

    for (const sample of samples) {
        const raw = String(sample ?? '').trim();
        if (!raw) continue;
        if (/^\d{4}[/\-.]\d{1,2}[/\-.]\d{1,2}\b/.test(raw)) {
            ymd++;
            continue;
        }
        const numeric = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
        if (!numeric) continue;
        const first = Number(numeric[1]);
        const second = Number(numeric[2]);
        if (first > 12 && second <= 12) dmy++;
        else if (second > 12 && first <= 12) mdy++;
    }

    const total = dmy + mdy + ymd;
    if (total === 0) return { order: monotonicTieBreak(samples, regionHint), confidence: 0 };
    const best = Math.max(dmy, mdy, ymd);
    const order: DateOrder = best === ymd && ymd >= dmy && ymd >= mdy
        ? 'YMD'
        : (dmy >= mdy ? 'DMY' : 'MDY');
    return { order, confidence: best / total };
}

function buildDate(year: number, month1: number, day: number): Date | null {
    if (!Number.isFinite(year) || !Number.isFinite(month1) || !Number.isFinite(day)) return null;
    const date = new Date(year, month1 - 1, day);
    if (
        Number.isNaN(date.getTime()) ||
        date.getFullYear() !== year ||
        date.getMonth() !== month1 - 1 ||
        date.getDate() !== day
    ) {
        return null;
    }
    return date;
}

function expandYear(year: string): number {
    return year.length === 2 ? Number(`20${year}`) : Number(year);
}

/**
 * Parse one date cell under a KNOWN file order. ISO and month-name forms are
 * self-describing and ignore `order`; ambiguous numeric forms use it. A row
 * that contradicts the file order (a component > 12) still parses correctly.
 */
export function parseTransactionDateWith(value: unknown, order: DateOrder = 'DMY'): Date | null {
    const raw = String(value ?? '').trim();
    if (!raw) return null;

    // ISO / year-first — unambiguous, never reordered.
    const isoPrefix = raw.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
    if (isoPrefix) {
        return buildDate(Number(isoPrefix[1]), Number(isoPrefix[2]), Number(isoPrefix[3]));
    }

    const numeric = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})(?:\s|$|[^\d])/);
    if (numeric) {
        const first = Number(numeric[1]);
        const second = Number(numeric[2]);
        const year = expandYear(numeric[3]);
        let day: number;
        let month: number;
        if (first > 12 && second <= 12) {
            day = first;
            month = second;
        } else if (second > 12 && first <= 12) {
            day = second;
            month = first;
        } else if (order === 'MDY') {
            month = first;
            day = second;
        } else {
            day = first;
            month = second;
        }
        return buildDate(year, month, day);
    }

    // "12 Mar 2026" / "12 March 26"
    const dayFirstName = raw.match(/^(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{2,4})/i);
    if (dayFirstName) {
        const month = MONTH_LOOKUP[dayFirstName[2].toLowerCase().slice(0, 4)]
            ?? MONTH_LOOKUP[dayFirstName[2].toLowerCase().slice(0, 3)];
        if (month !== undefined) {
            return buildDate(expandYear(dayFirstName[3]), month + 1, Number(dayFirstName[1]));
        }
    }

    // "Mar 12, 2026" — the US export's month-name form.
    const monthFirstName = raw.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{2,4})/i);
    if (monthFirstName) {
        const month = MONTH_LOOKUP[monthFirstName[1].toLowerCase().slice(0, 4)]
            ?? MONTH_LOOKUP[monthFirstName[1].toLowerCase().slice(0, 3)];
        if (month !== undefined) {
            return buildDate(expandYear(monthFirstName[3]), month + 1, Number(monthFirstName[2]));
        }
    }

    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return new Date(parsed);

    return null;
}

/**
 * Opening / closing balance from a statement's running-balance column.
 *
 * The balance on a row is the balance AFTER that row posted, so the opening
 * balance is (first row's balance - first row's amount). Exports come in both
 * chronological orders (Monzo oldest-first, most banks newest-first), so the
 * dates decide which end is "first". When no row carries a parseable date the
 * BALANCES decide instead: only one orientation satisfies opening + net ≈
 * closing, and if neither does we return nulls so reconcile() reports
 * "unknown" rather than a fabricated mismatch.
 */
export function openingClosingFrom(
    ledger: { amount: number; balance: number | null; date: Date | null }[],
): { opening: number | null; closing: number | null } {
    const withBalance = (ledger ?? []).filter((row) => row.balance !== null && row.balance !== undefined);
    if (withBalance.length === 0) return { opening: null, closing: null };

    const endsOf = (rows: typeof withBalance) => {
        const earliest = rows[0];
        const latest = rows[rows.length - 1];
        return {
            opening: round2((earliest.balance as number) - earliest.amount),
            closing: round2(latest.balance as number),
        };
    };

    const dated = withBalance.filter((row) => row.date instanceof Date && !Number.isNaN(row.date.getTime()));
    if (dated.length >= 2) {
        const first = dated[0].date!.getTime();
        const last = dated[dated.length - 1].date!.getTime();
        // Newest-first export — flip so index 0 is the earliest row.
        return endsOf(first > last ? [...withBalance].reverse() : withBalance);
    }

    // No usable dates (a PDF/screenshot-derived ledger, or a bank that exports
    // dates we cannot read). File order is a coin flip, so ASK THE BALANCES:
    // exactly one orientation satisfies opening + Σamounts ≈ closing. Guessing
    // wrong here invents a reconciliation mismatch on a perfectly good file —
    // and guessing right by luck is not evidence, so when neither orientation
    // fits we return nulls and reconciliation honestly reports ok: null.
    const forward = endsOf(withBalance);
    const reversed = endsOf([...withBalance].reverse());
    const net = round2(withBalance.reduce((sum, row) => {
        const amount = Number(row.amount);
        return Number.isFinite(amount) ? sum + amount : sum;
    }, 0));
    const tolerance = reconcileToleranceFor(withBalance);
    const fits = (ends: { opening: number; closing: number }) =>
        Math.abs(round2(ends.opening + net - ends.closing)) <= tolerance;

    const forwardFits = fits(forward);
    const reversedFits = fits(reversed);
    if (forwardFits && !reversedFits) return forward;
    if (reversedFits && !forwardFits) return reversed;
    if (forwardFits && reversedFits) return forward; // genuinely equivalent (e.g. a single row)
    return { opening: null, closing: null };
}

/**
 * Do the rows we read actually add up to the statement's own balance change?
 *
 * ok === null  → the statement carried no usable balance column (unknown).
 * ok === false → we are off by more than max(£1.00, 0.5% of TURNOVER);
 *                rows are missing or duplicated and the user must be told
 *                BEFORE they import.
 */
export function reconcile(
    rows: { amount: number }[],
    opening: number | null,
    closing: number | null,
): ReconciliationResult {
    const net = round2(
        (rows ?? []).reduce((sum, row) => {
            const amount = Number(row?.amount);
            return Number.isFinite(amount) ? sum + amount : sum;
        }, 0),
    );

    if (opening === null || opening === undefined || closing === null || closing === undefined ||
        !Number.isFinite(opening) || !Number.isFinite(closing)) {
        return { ok: null, net, expectedNet: null, delta: null, deltaPct: null };
    }

    const expectedNet = round2(closing - opening);
    const delta = round2(net - expectedNet);
    const tolerance = reconcileToleranceFor(rows ?? []);
    const deltaPct = Math.abs(expectedNet) > 0
        ? round2((Math.abs(delta) / Math.abs(expectedNet)) * 100)
        : null;

    return {
        ok: Math.abs(delta) <= tolerance,
        net,
        expectedNet,
        delta,
        deltaPct,
    };
}
