// supabase/functions/analyze-bank-statement/rowMath.ts
//
// The pure half of "code does the arithmetic, the model only reads rows".
//
// Until 2026-10-05 a scanned-PDF statement was analysed by ONE Gemini call that
// also did the maths (monthly averages, income, the budget), while a second
// call extracted itemised rows that hit MAX_TOKENS on every run and were thrown
// away. The budget the user saw was therefore the model's own arithmetic, and a
// slightly different reply on run 1 gave a "completely different budget" for the
// same three files. Now every statement is read into rows by its own extraction
// call, and the SAME deterministic builder the CSV path uses (index.ts
// buildDeterministicAnalysis) turns complete rows into figures.
//
// Everything here is dependency-free (no remote imports, no Deno globals) so jest
// can import it — index.ts is a Deno.serve entry jest cannot load. Helpers that
// live in index.ts (cleanMerchant) are passed in as parameters.

/** A statement line in the shape buildDeterministicAnalysis expects: expense = negative, income = positive. */
export interface MathRow {
    date: Date | null;
    merchant: string;
    amount: number;
    category: string;
    /** Uncleaned statement description when known (CSV). Only the score classifiers read it. */
    raw?: string;
    /** A move between the user's own accounts / pots. Set ONLY on rows built for the score (never on the maths rows). */
    transfer?: boolean;
}

/** What one extraction call produced, in content-free terms plus the raw rows. */
export interface ExtractionOutcome {
    /** Content-free tag for logs: 'pdf:1', 'screenshots', 'text'. */
    label: string;
    /** The call returned text (false = it threw: timeout, provider error, rate limit). */
    ok: boolean;
    /** Gemini finishReason; anything but 'STOP' means the output may be cut. */
    finishReason: string | null;
    /** The response parsed as complete JSON without any repair. */
    strictJson: boolean;
    /** Every complete row that could be read (salvaged ones included). */
    rawRows: unknown[][];
    /** The text handed to the model was itself cut short (row cap / char cap). */
    inputTruncated?: boolean;
    /** The statement's printed opening balance for the period (signed), or null / absent. */
    openingBalance?: number | null;
    /** The statement's printed closing balance for the period (signed), or null / absent. */
    closingBalance?: number | null;
    /** The statement's printed period (YYYY-MM-DD) when the model read one; null / absent otherwise. */
    periodStart?: string | null;
    periodEnd?: string | null;
}

export type ExtractionReason =
    | 'ok'
    | 'no_extraction'
    | 'failed'
    | 'truncated'
    | 'unparseable'
    | 'input_truncated'
    | 'empty'
    | 'too_many_rejected'
    | 'balance_mismatch';

/** How one extraction job's rows compare with the statement's own printed balances. */
export type BalanceOutcome = 'verified' | 'unverifiable' | 'mismatch';

// ── Extraction prompt ──────────────────────────────────────────────────────

/**
 * Output budget for one extraction call. Measured prod throughput for statement
 * extraction is 214-233 output tokens/s (ai_calls, 1 Oct 2026), so under the 55 s
 * GEMINI_VISION_TIMEOUT_MS deadline (minus several seconds of PDF input processing)
 * only ~10.5k tokens fit. A cap above that turns a long PDF into a TimeoutError
 * (thrown, so nothing is salvageable and the backfill is []) instead of a MAX_TOKENS
 * finish (complete rows salvaged for the Recent Activity backfill; figures fall back
 * to the labelled estimate).
 */
export const EXTRACTION_MAX_OUTPUT_TOKENS = 10_000;

/**
 * The row-extraction prompt. ONE statement (or one set of screenshots) per
 * call, EVERY row, no window and no cap: the totals are computed from these
 * rows, so a row we skip is spend we under-report.
 */
export function buildExtractionPrompt(opts: {
    /** Server date, YYYY-MM-DD. */
    todayIso: string;
    regionConventionsLine: string;
    /** 'this bank statement' | 'these 3 screenshots' | ... */
    subject: string;
    hasPdf: boolean;
    screenshotGuidance: string;
    /** Raw / unparsed statement text, or ''. */
    text: string;
    /** Set when the attached PDF is only some pages of the statement (pdfChunks.ts). */
    pagesNote?: string;
}): string {
    return `Extract EVERY transaction line from ${opts.subject}.

Today is ${opts.todayIso}; statement rows are never dated after today.

RULES:
- Return EVERY transaction row in the statement, in the order they appear in the document. No date window, no row limit, never summarise, never stop early.
- Include transfers between the user's own accounts and card repayments as rows too, marked with direction "ti" (transfer in) or "to" (transfer out) and category "Other"; do NOT skip them. Still skip balance / summary / header lines.
- ${opts.regionConventionsLine}
- The date MUST be the real posting date read off that row (YYYY-MM-DD). Never invent, never estimate, never reuse another row's date. If you cannot read individual rows reliably, return {"opening_balance":null,"closing_balance":null,"rows":[]} — DO NOT invent transactions.
- merchant: short display name (e.g. "Tesco", not "TESCO STORES 3241 CARD 09").
- amount: POSITIVE magnitude only, exactly as printed (do not round).
- direction: "e" for money out (expense), "i" for money in, "to" for a transfer out, "ti" for a transfer in.
- category: one of Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Income, Other.
  - Use Income ONLY for salary, wages, benefits or other genuine earnings.
  - A refund keeps the category of what was refunded, with direction "i" (a refund from Amazon is Shopping, not Income).
  - Anything else coming in that is not earnings (a friend paying you back, an own-account top-up) uses Other.
- period_start / period_end: the first and last date of the period the statement says it covers (YYYY-MM-DD), read from the header (for example "1 Aug 2026 to 31 Aug 2026"). Use null for either one if no period is printed. Never infer them from the rows.
- opening_balance / closing_balance: the balance printed on the statement at the START and END of the period it covers, as plain numbers (an overdrawn balance is negative). Use null for either one if it is not printed, or if the document covers several accounts.

RESPOND IN VALID JSON ONLY, exactly this shape — an array per row, no objects, no other keys:
{"opening_balance":1234.56,"closing_balance":987.65,"rows":[["2026-03-15","Tesco",42.10,"e","Food"],["2026-03-14","Acme Ltd Salary",2100.00,"i","Income"],["2026-03-13","To Savings Pot",500.00,"to","Other"]],"period_start":"2026-03-01","period_end":"2026-03-31"}
${opts.hasPdf ? '\nThe bank statement PDF is attached as inline data — read the transaction rows directly from it.' : ''}${opts.pagesNote ? `\n${opts.pagesNote}` : ''}${opts.screenshotGuidance}
${opts.text ? `\nTRANSACTION DATA (text):\n${opts.text}` : ''}`;
}

// ── Salvage parser ─────────────────────────────────────────────────────────

export interface ExtractionRead {
    rows: unknown[][];
    complete: boolean;
    /** Printed opening balance (signed) when the model gave a finite number, else null. */
    openingBalance: number | null;
    /** Printed closing balance (signed) when the model gave a finite number, else null. */
    closingBalance: number | null;
    /** Printed statement period (YYYY-MM-DD), read only from a complete response; absent / null when not given. */
    periodStart?: string | null;
    periodEnd?: string | null;
}

/** A balance is a finite JSON number (or a numeric string); anything else — null, text, NaN — is 'not printed'. */
function parseBalanceValue(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string' && value.trim() !== '') {
        const n = Number(value.replace(/,/g, '').trim());
        return Number.isFinite(n) ? n : null;
    }
    return null;
}

/** A printed period date: a real YYYY-MM-DD, else null (never repaired). */
function parsePeriodDate(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (!m) return null;
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
    return date.getFullYear() === Number(m[1]) && date.getMonth() === Number(m[2]) - 1 && date.getDate() === Number(m[3])
        ? value.trim()
        : null;
}

function stripFences(raw: string): string {
    return raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
}

/**
 * Read the rows out of a compact extraction response
 * ({"rows":[["2026-03-15","Tesco",42.1,"e","Food"],...]}).
 *
 * `complete` is true ONLY when the whole response parsed as JSON untouched. If
 * the model ran out of tokens mid-array (finishReason MAX_TOKENS) the JSON is
 * cut off; this walks the array with string/escape awareness and keeps every
 * `[...]` row that closed before the cut. It never repairs or guesses a
 * half-written row, and it deliberately does NOT use repairTruncatedJson: that
 * would close the dangling row with whatever fragment it held.
 *
 * Truncation and garbage share this one path: both return whatever complete
 * rows exist (possibly none) with complete:false.
 */
export function salvageExtractionRows(raw: string | null | undefined): ExtractionRead {
    if (!raw || typeof raw !== 'string') return { rows: [], complete: false, openingBalance: null, closingBalance: null };
    const text = stripFences(raw);

    // 1. Whole response is valid JSON.
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first !== -1 && last > first) {
        try {
            const parsed = JSON.parse(text.slice(first, last + 1)) as {
                rows?: unknown;
                opening_balance?: unknown;
                closing_balance?: unknown;
                period_start?: unknown;
                period_end?: unknown;
            };
            if (Array.isArray(parsed?.rows)) {
                return {
                    rows: parsed.rows.filter((row): row is unknown[] => Array.isArray(row)),
                    complete: true,
                    openingBalance: parseBalanceValue(parsed.opening_balance),
                    closingBalance: parseBalanceValue(parsed.closing_balance),
                    periodStart: parsePeriodDate(parsed.period_start),
                    periodEnd: parsePeriodDate(parsed.period_end),
                };
            }
        } catch {
            // fall through to the walk
        }
    }

    // 2. Truncated or malformed: keep every row that closed.
    // Balances are never read from a repaired / cut response: it is incomplete
    // by definition, so there is nothing to verify.
    const keyAt = text.indexOf('"rows"');
    if (keyAt === -1) return { rows: [], complete: false, openingBalance: null, closingBalance: null };
    const open = text.indexOf('[', keyAt);
    if (open === -1) return { rows: [], complete: false, openingBalance: null, closingBalance: null };

    const rows: unknown[][] = [];
    let depth = 1; // inside the rows array
    let inString = false;
    let escaped = false;
    let rowStart = -1;
    for (let i = open + 1; i < text.length; i++) {
        const ch = text[i];
        if (inString) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') inString = false;
            continue;
        }
        if (ch === '"') {
            inString = true;
        } else if (ch === '[') {
            if (depth === 1) rowStart = i;
            depth++;
        } else if (ch === ']') {
            depth--;
            if (depth === 1 && rowStart !== -1) {
                try {
                    const row = JSON.parse(text.slice(rowStart, i + 1));
                    if (Array.isArray(row)) rows.push(row);
                } catch {
                    // a malformed row is dropped, never patched
                }
                rowStart = -1;
            } else if (depth === 0) {
                break; // the rows array itself closed
            }
        }
    }
    return { rows, complete: false, openingBalance: null, closingBalance: null };
}

// ── Raw rows -> math rows ──────────────────────────────────────────────────

/** Same sanity bar as the backfill's ITEMIZED_MAX_AMOUNT in index.ts: a magnitude above it is a misread. */
export const EXTRACTED_MAX_AMOUNT = 50_000;
/** A statement line dated "tomorrow" purely from timezone skew is fine; beyond that it is fabricated. */
export const EXTRACTED_FUTURE_GRACE_DAYS = 1;
/** A statement's own balance change may differ from the rows' signed sum by this much (currency units)... */
export const BALANCE_TOLERANCE_ABS = 1.0;
/** ...or by this share of the rows' total magnitude, whichever is larger. */
export const BALANCE_TOLERANCE_REL = 0.005;
/** More than this share of rows failing validation = the read is unreliable. */
export const EXTRACTED_MAX_REJECTED_SHARE = 0.05;

const KNOWN_CATEGORIES: ReadonlySet<string> = new Set([
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping',
    'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Income', 'Other',
]);

/**
 * Convert raw extracted rows to MathRows (expense negative, income positive,
 * date a LOCAL Date at noon so DST never moves a row across midnight). Rows
 * that fail validation are counted in `rejected`, not repaired.
 */
/**
 * Signed effect of a transfer-direction code on the account balance: +1 for
 * "ti" (transfer in), -1 for "to" and the bare "t" (transfer out, accepted for
 * robustness), 0 when the code is not a transfer.
 */
export function transferSign(direction: unknown): 1 | -1 | 0 {
    const d = String(direction ?? '').trim().toLowerCase();
    if (d === 'ti' || d === 'transfer_in') return 1;
    if (d === 'to' || d === 't' || d === 'transfer_out' || d === 'transfer') return -1;
    return 0;
}

/** True for a raw row marked as a transfer between the user's own accounts. */
export function isTransferRow(row: unknown): boolean {
    return Array.isArray(row) && transferSign(row[3]) !== 0;
}

export function rowsToMathRows(
    rawRows: unknown[][],
    opts: { todayMs: number; categories?: ReadonlySet<string> },
): { rows: MathRow[]; rejected: number; transfers: number[]; transferRows: MathRow[] } {
    const categories = opts.categories ?? KNOWN_CATEGORIES;
    const newestAllowedMs = opts.todayMs + EXTRACTED_FUTURE_GRACE_DAYS * 86_400_000;
    const rows: MathRow[] = [];
    // Signed amounts of valid transfer rows: they count toward the balance
    // check only, never toward spending / income / budget / subscriptions.
    const transfers: number[] = [];
    // The same transfers WITH their date and merchant, for the Stash Score only
    // (savings moved to pots, the running balance). Never fed to the budget maths.
    const transferRows: MathRow[] = [];
    let rejected = 0;
    for (const row of rawRows) {
        if (!Array.isArray(row) || row.length < 4) { rejected++; continue; }

        const dateText = String(row[0] ?? '').trim().slice(0, 10);
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
        if (!m) { rejected++; continue; }
        const year = Number(m[1]);
        const month = Number(m[2]);
        const day = Number(m[3]);
        const date = new Date(year, month - 1, day, 12, 0, 0, 0);
        if (
            year < 2000 ||
            date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day ||
            date.getTime() > newestAllowedMs
        ) { rejected++; continue; }

        const merchant = String(row[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!merchant) { rejected++; continue; }

        const rawAmount = typeof row[2] === 'number' ? row[2] : Number(String(row[2] ?? '').replace(/,/g, ''));
        const magnitude = Math.abs(rawAmount);
        if (!Number.isFinite(magnitude) || magnitude <= 0 || magnitude > EXTRACTED_MAX_AMOUNT) { rejected++; continue; }
        const amount = Math.round(magnitude * 100) / 100;
        if (amount <= 0) { rejected++; continue; }

        const direction = String(row[3] ?? '').trim().toLowerCase();
        const transfer = transferSign(direction);
        if (transfer !== 0) {
            transfers.push(transfer * amount);
            transferRows.push({ date, merchant, amount: transfer * amount, category: 'Other', transfer: true });
            continue;
        }
        const income = direction === 'i' || direction === 'income';
        const rawCategory = String(row[4] ?? '').trim();
        let category: string;
        if (income) {
            category = categories.has(rawCategory) ? rawCategory : 'Income';
        } else {
            // An expense can never be earnings.
            category = categories.has(rawCategory) && rawCategory !== 'Income' ? rawCategory : 'Other';
        }

        rows.push({ date, merchant, amount: income ? amount : -amount, category });
    }
    return { rows, rejected, transfers, transferRows };
}

// ── The truncation rule ────────────────────────────────────────────────────

/**
 * Is ONE extraction call's row set complete? Complete = it returned text,
 * finished with STOP, parsed as untouched JSON, was not fed cut-short input and
 * produced at least one row. Anything else (MAX_TOKENS, a thrown call,
 * unparseable JSON, an empty read) means rows are missing.
 */
export function judgeExtraction(outcome: ExtractionOutcome): ExtractionReason {
    if (!outcome.ok) return 'failed';
    if (outcome.finishReason !== 'STOP') return 'truncated';
    if (!outcome.strictJson) return 'unparseable';
    if (outcome.inputTruncated) return 'input_truncated';
    if (outcome.rawRows.length === 0) return 'empty';
    return 'ok';
}

export interface BalanceCheck {
    outcome: BalanceOutcome;
    /** actual - expected, 0 when unverifiable. */
    delta: number;
}

/**
 * Do the rows add up to the statement's own printed balance change?
 * expected = closing - opening; actual = sum of every row's signed amount
 * (income +, expense -, transfer in +, transfer out -). 'unverifiable' when
 * either balance is missing (not printed / several accounts): that is NOT a
 * failure, just no proof either way.
 */
export function checkBalances(
    opening: number | null | undefined,
    closing: number | null | undefined,
    signedAmounts: number[],
): BalanceCheck {
    if (typeof opening !== 'number' || typeof closing !== 'number' || !Number.isFinite(opening) || !Number.isFinite(closing)) {
        return { outcome: 'unverifiable', delta: 0 };
    }
    const expected = closing - opening;
    const actual = signedAmounts.reduce((sum, amount) => sum + amount, 0);
    const magnitude = signedAmounts.reduce((sum, amount) => sum + Math.abs(amount), 0);
    const delta = actual - expected;
    const tolerance = Math.max(BALANCE_TOLERANCE_ABS, BALANCE_TOLERANCE_REL * magnitude);
    return { outcome: Math.abs(delta) <= tolerance ? 'verified' : 'mismatch', delta };
}

export interface ExtractionAssessment {
    /** True only when EVERY call is complete and almost every row validated. */
    complete: boolean;
    reason: ExtractionReason;
    /** Per-file math rows, in call order. EMPTY unless complete — rows from an incomplete read never feed the maths. */
    files: MathRow[][];
    /** Every complete raw row from every call, salvaged ones included. Feeds ONLY the Recent Activity backfill. */
    backfillRows: unknown[][];
    rejectedRows: number;
    /** One entry per extraction call, in call order (every call is checked, complete or not); empty only when there were no calls. */
    balanceChecks: { label: string; outcome: BalanceOutcome; delta: number }[];
    /** True only when there was at least one PDF call and EVERY PDF call's rows matched its statement's printed balances. */
    verified: boolean;
}

/**
 * Decide whether the extracted rows may drive the budget. If ANY call
 * truncated, failed, was unparseable or came back empty, the row set is
 * incomplete: no file's rows are used for maths (averaging over some of the
 * statements would be silently wrong), and the caller keeps the model's
 * figures and marks rows_source 'none'.
 */
export function assessExtractions(
    outcomes: ExtractionOutcome[],
    opts: { todayMs: number; categories?: ReadonlySet<string> },
): ExtractionAssessment {
    // Transfers between the user's own accounts are read only to prove the
    // rows add up; they are never a transaction the user made, so they never
    // reach the Recent Activity backfill either.
    const backfillRows = outcomes.flatMap((o) => o.rawRows).filter((row) => !isTransferRow(row));
    if (outcomes.length === 0) {
        return { complete: false, reason: 'no_extraction', files: [], backfillRows, rejectedRows: 0, balanceChecks: [], verified: false };
    }
    // Convert and balance-check EVERY outcome first, even when the run is already
    // known to be incomplete: backfillRowsFromExtraction needs to know whether
    // any statement's own balances rejected its rows.
    const files: MathRow[][] = [];
    const balanceChecks: ExtractionAssessment['balanceChecks'] = [];
    let rejectedRows = 0;
    let totalRows = 0;
    for (const outcome of outcomes) {
        const converted = rowsToMathRows(outcome.rawRows, opts);
        rejectedRows += converted.rejected;
        totalRows += outcome.rawRows.length;
        files.push(converted.rows);
        const check = checkBalances(
            outcome.openingBalance,
            outcome.closingBalance,
            [...converted.rows.map((r) => r.amount), ...converted.transfers],
        );
        balanceChecks.push({ label: outcome.label, outcome: check.outcome, delta: check.delta });
    }
    const incomplete = (reason: ExtractionReason): ExtractionAssessment => ({
        complete: false, reason, files: [], backfillRows, rejectedRows, balanceChecks, verified: false,
    });
    for (const outcome of outcomes) {
        const reason = judgeExtraction(outcome);
        if (reason !== 'ok') return incomplete(reason);
    }
    if (files.some((rows) => rows.length === 0)) return incomplete('empty');
    if (rejectedRows > totalRows * EXTRACTED_MAX_REJECTED_SHARE) return incomplete('too_many_rejected');
    // Valid JSON + STOP does not prove every row was read; the statement's own
    // balances do. A single mismatch means rows are missing or misread somewhere,
    // so no file's rows may drive the maths.
    if (balanceChecks.some((check) => check.outcome === 'mismatch')) return incomplete('balance_mismatch');
    const pdfChecks = balanceChecks.filter((_, i) => isPdfOutcome(outcomes[i]));
    const verified = pdfChecks.length > 0 && pdfChecks.every((check) => check.outcome === 'verified');
    return { complete: true, reason: 'ok', files, backfillRows, rejectedRows, balanceChecks, verified };
}

/** One extraction call per PDF is labelled 'pdf:N'. */
function isPdfOutcome(outcome: ExtractionOutcome): boolean {
    return /^pdf:/.test(outcome.label);
}

// ── Cross-file dedupe ──────────────────────────────────────────────────────

function localDateKey(date: Date | null): string | null {
    if (!date || Number.isNaN(date.getTime())) return null;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Two files must share at least this many exact rows to count as overlapping exports. */
export const OVERLAP_MIN_MATCHES = 3;
/** ...and those shared rows must be at least this share of the SMALLER of the two files' in-the-other's-date-range row counts. */
export const OVERLAP_MIN_SHARE = 0.3;

/**
 * Merge several files' rows into one list. A row from a LATER file B is dropped
 * only when B genuinely OVERLAPS an earlier file A, i.e. B is a second export of
 * the same account (a statement for Jan-Feb and one for Feb-Mar). Overlap means
 * at least OVERLAP_MIN_MATCHES exact matches (date + signed amount to the penny
 * + cleaned merchant) between A and B, AND those matches are at least
 * OVERLAP_MIN_SHARE of min(A's rows inside B's date range, B's rows inside A's
 * date range). The test is SYMMETRIC, and the files are first put in a canonical
 * order (earliest dated row, then row count, then a fingerprint of their rows),
 * so the output never depends on the order the files arrived in. Two different
 * accounts that merely share a coincidental charge fail this test, so both real
 * charges are kept.
 *
 * When B does overlap A, matching is per-occurrence: A holding N copies of a row
 * cancels at most N copies in B, so B's genuinely new twin survives. Never
 * dedupes within one file: two identical coffees on one statement are real.
 * Undated rows carry no evidence of overlap and are always kept.
 */
export function dedupeAcrossFiles(files: MathRow[][], clean: (merchant: string) => string): MathRow[] {
    interface Keyed { row: MathRow; dateKey: string | null; key: string | null }
    interface FileInfo {
        rows: Keyed[];
        counts: Map<string, number>;
        range: { from: string; to: string } | null;
        fingerprint: string;
    }
    const infos: FileInfo[] = files.map((file) => {
        const rows: Keyed[] = file.map((row) => {
            const dateKey = localDateKey(row.date);
            const key = dateKey === null
                ? null
                : `${dateKey}|${Math.round(row.amount * 100)}|${clean(row.merchant).toLowerCase()}`;
            return { row, dateKey, key };
        });
        const counts = new Map<string, number>();
        for (const { key } of rows) if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);
        const dates = rows.map((r) => r.dateKey).filter((d): d is string => d !== null).sort();
        const fingerprint = file
            .map((row) => `${localDateKey(row.date) ?? ''}|${Math.round(row.amount * 100)}|${clean(row.merchant).toLowerCase()}|${row.category ?? ''}`)
            .sort()
            .join('\n');
        return { rows, counts, range: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null, fingerprint };
    });
    // Canonical order: input order must never matter.
    infos.sort((x, y) => {
        const xFrom = x.range?.from ?? '\uffff';
        const yFrom = y.range?.from ?? '\uffff';
        if (xFrom !== yFrom) return xFrom < yFrom ? -1 : 1;
        if (x.rows.length !== y.rows.length) return x.rows.length - y.rows.length;
        return x.fingerprint < y.fingerprint ? -1 : x.fingerprint > y.fingerprint ? 1 : 0;
    });
    const inRangeOf = (rows: Keyed[], range: { from: string; to: string }): number =>
        rows.filter((r) => r.dateKey !== null && r.dateKey >= range.from && r.dateKey <= range.to).length;

    const out: MathRow[] = [];
    infos.forEach((file, index) => {
        // Per key, the most copies any genuinely-overlapping earlier file held.
        const budget = new Map<string, number>();
        for (let j = 0; j < index; j++) {
            const earlier = infos[j];
            if (!earlier.range || !file.range) continue;
            const laterInEarlier = inRangeOf(file.rows, earlier.range);
            const earlierInLater = inRangeOf(earlier.rows, file.range);
            const smaller = Math.min(laterInEarlier, earlierInLater);
            if (smaller === 0) continue;
            let matches = 0;
            for (const [key, held] of earlier.counts) matches += Math.min(held, file.counts.get(key) ?? 0);
            if (matches < OVERLAP_MIN_MATCHES || matches < smaller * OVERLAP_MIN_SHARE) continue;
            for (const [key, held] of earlier.counts) budget.set(key, Math.max(budget.get(key) ?? 0, held));
        }
        for (const { row, key } of file.rows) {
            const left = key === null ? 0 : budget.get(key) ?? 0;
            if (key !== null && left > 0) {
                budget.set(key, left - 1); // overlap with an earlier file: drop
                continue;
            }
            out.push(row);
        }
    });
    return out;
}

// ── Screenshot-run provisional flag ────────────────────────────────────────

// Two monthly cycles cannot fit into a shorter window, so anything narrower is
// evidence of ONE charge repeated at most — recurrence stays unproven and the
// subscription ships as provisional. Screenshots of a phone's transaction list
// routinely cover only a couple of weeks, which is exactly the case this flag
// exists for.
export const SUBSCRIPTION_CONFIRM_DAYS = 35;

/**
 * Sets `provisional` on every subscription. It is a SCREENSHOT-run concept: a
 * phone capture spans days, not months, so recurrence needs the user's explicit
 * confirmation. CSV and PDF statements keep detected = confirmed (false).
 * Recurrence is CONFIRMED only by two observed charges inside a window of at
 * least SUBSCRIPTION_CONFIRM_DAYS; no measurable window (spanDays null) is
 * conservatively provisional. ONE definition shared by the normal path and the
 * extraction rescue, so they cannot drift apart.
 */
export function flagProvisionalSubscriptions(
    subscriptions: { name?: unknown; provisional?: unknown }[],
    opts: { screenshotRun: boolean; spanDays: number | null; chargeCountFor: (name: string) => number },
): void {
    for (const sub of subscriptions) {
        if (!opts.screenshotRun) {
            sub.provisional = false;
            continue;
        }
        const tooFewCharges = opts.chargeCountFor(String(sub?.name ?? '')) < 2;
        const tooShortWindow = opts.spanDays === null || opts.spanDays < SUBSCRIPTION_CONFIRM_DAYS;
        sub.provisional = tooFewCharges || tooShortWindow;
    }
}

/**
 * Charge counter over dated expense rows, same matching as the normal path's
 * findMerchantRows: exact cleaned key first, else the first key that contains
 * (or is contained by) the name.
 */
export function merchantChargeCounter(
    rows: MathRow[],
    clean: (merchant: string) => string,
): (name: string) => number {
    const index = new Map<string, number>();
    for (const row of rows) {
        if (!row.date || row.amount >= 0) continue;
        const key = clean(row.merchant).toLowerCase();
        index.set(key, (index.get(key) ?? 0) + 1);
    }
    return (name: string): number => {
        const raw = String(name || '').toLowerCase().trim();
        const cleaned = clean(String(name || '')).toLowerCase().trim();
        const exact = index.get(raw) ?? index.get(cleaned);
        if (exact !== undefined) return exact;
        if (!cleaned) return 0;
        for (const [key, count] of index) {
            if (key.includes(cleaned) || cleaned.includes(key)) return count;
        }
        return 0;
    };
}

// ── Which rows may feed the Recent Activity backfill ───────────────────────

/**
 * Is this NON-complete call an EXPLICIT truncation (its rows are real but
 * partial)? Only a MAX_TOKENS finish, or valid STOP output that was fed
 * cut-short input. A thrown call, malformed JSON (even on STOP), SAFETY or any
 * other finish, or an empty read is a rejected read, not a truncation.
 */
function isExplicitTruncation(outcome: ExtractionOutcome): boolean {
    if (!outcome.ok) return false;
    if (outcome.finishReason === 'MAX_TOKENS') return true;
    return outcome.finishReason === 'STOP' && outcome.strictJson && outcome.inputTruncated === true && outcome.rawRows.length > 0;
}

/**
 * The extracted rows allowed to be returned as itemized_transactions when the
 * read did NOT drive the maths (assessment incomplete). Salvage rows are
 * allowed ONLY when every non-complete call is an explicit truncation
 * (MAX_TOKENS / cut-short input) and no complete statement's rows missed its
 * own printed balance. Anything else (a thrown call, unparseable or malformed
 * output, SAFETY, an empty read, too many invalid rows, any balance mismatch on
 * a call that was not itself truncated) is a REJECTED read whose rows are
 * suspect, so none are returned. A truncated call's own balance is expected to
 * miss (rows are missing by definition), so it is not counted against it.
 */
export function backfillRowsFromExtraction(
    assessment: Pick<ExtractionAssessment, 'backfillRows' | 'balanceChecks' | 'reason'>,
    outcomes: ExtractionOutcome[],
): unknown[][] {
    if (assessment.reason === 'too_many_rejected') return [];
    for (let i = 0; i < outcomes.length; i++) {
        const outcome = outcomes[i];
        const complete = judgeExtraction(outcome) === 'ok';
        if (!complete && !isExplicitTruncation(outcome)) return [];
        const check = assessment.balanceChecks[i];
        if (complete && check && check.outcome === 'mismatch') return [];
    }
    return assessment.backfillRows;
}

// ── Rows the figures may be computed from ──────────────────────────────────

export interface ResolvedExtraction {
    assessment: ExtractionAssessment;
    /**
     * CSV files' rows + COMPLETE extracted rows, deduped across files. EMPTY
     * unless assessment.complete: an incomplete read never feeds the maths.
     * One definition shared by the normal path and both analysis-failure
     * rescues, so they cannot drift apart.
     */
    rowsForMath: MathRow[];
}

export function resolveExtractedRows(
    csvFiles: MathRow[][],
    outcomes: ExtractionOutcome[],
    opts: { todayMs: number; clean: (merchant: string) => string; categories?: ReadonlySet<string> },
): ResolvedExtraction {
    const assessment = assessExtractions(outcomes, { todayMs: opts.todayMs, categories: opts.categories });
    // Overlap between exports is detected on ALL rows, own-account transfers included (a
    // shared pot move is evidence two files are the same account), and transfers are dropped
    // AFTER the dedupe, so the budget and the Stash Score dedupe identically.
    const rowsForMath = assessment.complete
        ? dedupeAcrossFiles(
            [
                ...csvFiles,
                ...assessment.files.map((rows, i) => [
                    ...rows,
                    ...rowsToMathRows(outcomes[i].rawRows, { todayMs: opts.todayMs, categories: opts.categories }).transferRows,
                ]),
            ],
            opts.clean,
        ).filter((row) => !row.transfer)
        : [];
    return { assessment, rowsForMath };
}

/**
 * Cross-file dedupe of CSV rows that already carry their `transfer` flag. Overlap is
 * detected on ALL rows (`all`, what the score reads); `math` is the same list with the
 * transfers dropped AFTER the dedupe (what the budget reads), so both dedupe the same way.
 */
export function dedupeFlaggedFiles(files: MathRow[][], clean: (merchant: string) => string): { all: MathRow[]; math: MathRow[] } {
    const all = dedupeAcrossFiles(files, clean);
    return { all, math: all.filter((row) => !row.transfer) };
}

// ── Rows for the Stash Score ───────────────────────────────────────────────

/**
 * Every statement line the Stash Score should see: CSV files' rows (already
 * flagged `transfer` where they move money between the user's own accounts) plus
 * the extracted rows AND their transfer rows, deduped across files with the same
 * rule as the maths rows. Unlike rowsForMath it keeps transfers (they feed the
 * saved-to-pots figure and the running balance) and it is only ever called for a
 * COMPLETE extraction; the caller decides that, exactly as for rowsForMath.
 */
export function resolveScoreRows(
    csvFiles: MathRow[][],
    outcomes: ExtractionOutcome[],
    opts: { todayMs: number; clean: (merchant: string) => string; categories?: ReadonlySet<string> },
): MathRow[] {
    const extracted = outcomes.map((outcome) => {
        const converted = rowsToMathRows(outcome.rawRows, { todayMs: opts.todayMs, categories: opts.categories });
        return [...converted.rows, ...converted.transferRows];
    });
    return dedupeAcrossFiles([...csvFiles, ...extracted], opts.clean);
}

/**
 * One balance segment per extraction call whose rows matched its own printed
 * balances: that statement's verified opening balance and its own rows (transfers
 * included, not deduped). The Stash Score walks each separately, so a multi-file
 * upload keeps its overdraft evidence for every file that verifies and is simply
 * unknown for the ones that do not.
 */
export function extractedBalanceSegments(
    outcomes: ExtractionOutcome[],
    checks: { outcome: string }[],
    opts: { todayMs: number; categories?: ReadonlySet<string> },
): { opening: number; rows: MathRow[] }[] {
    const segments: { opening: number; rows: MathRow[] }[] = [];
    outcomes.forEach((outcome, i) => {
        const opening = outcome.openingBalance;
        if (checks[i]?.outcome !== 'verified' || typeof opening !== 'number' || !Number.isFinite(opening)) return;
        const converted = rowsToMathRows(outcome.rawRows, { todayMs: opts.todayMs, categories: opts.categories });
        segments.push({ opening, rows: [...converted.rows, ...converted.transferRows] });
    });
    return segments;
}

/** The longest printed period we believe (a year and a bit of statement). */
export const MAX_PRINTED_PERIOD_DAYS = 400;

/**
 * The printed period of an upload, from the extraction calls: ONLY when every call read
 * one (a call without a period leaves part of the statement unbounded), earliest start to
 * latest end, a valid range of at most 400 days. null otherwise. The scorer additionally
 * requires it to contain every row date before it uses it.
 */
export function extractedPeriod(outcomes: ExtractionOutcome[]): { from: Date; to: Date } | null {
    if (outcomes.length === 0) return null;
    let from = Number.POSITIVE_INFINITY;
    let to = Number.NEGATIVE_INFINITY;
    for (const outcome of outcomes) {
        const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(outcome.periodStart ?? ''));
        const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(outcome.periodEnd ?? ''));
        if (!a || !b) return null;
        const start = new Date(Number(a[1]), Number(a[2]) - 1, Number(a[3]), 12).getTime();
        const end = new Date(Number(b[1]), Number(b[2]) - 1, Number(b[3]), 12).getTime();
        if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
        from = Math.min(from, start);
        to = Math.max(to, end);
    }
    const days = Math.round((to - from) / 86_400_000) + 1;
    return days >= 1 && days <= MAX_PRINTED_PERIOD_DAYS ? { from: new Date(from), to: new Date(to) } : null;
}
