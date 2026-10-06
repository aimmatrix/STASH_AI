// supabase/functions/analyze-bank-statement/pdfChunks.ts
//
// Long statement PDFs, read in page chunks.
//
// Why: row extraction makes ONE Gemini call per PDF with a 10 000-token output
// budget (EXTRACTION_MAX_OUTPUT_TOKENS in rowMath.ts: that is all that fits in
// the 55 s deadline). A statement with more rows than that comes back cut off
// (finishReason MAX_TOKENS), is judged 'truncated', and its figures fall back
// to the model's estimate. Splitting the PDF into a few page ranges and
// extracting each range in its own parallel call keeps every call inside its
// budget, so a long statement is read to the last page and still has to pass
// its own printed-balance check.
//
// Everything here is dependency-free (no remote imports, no Deno globals) so
// jest can import it. The actual PDF cutting lives in pdfSplit.ts.

import type { ExtractionOutcome } from './rowMath.ts';

/** Pages per extraction call. ~25-40 rows a page at ~35 tokens a row stays well under the 10k output budget. */
export const PDF_CHUNK_PAGES = 5;

/** Extraction calls across ALL PDFs of one upload: bounds provider load and cost. */
export const MAX_PDF_EXTRACTION_CALLS = 12;

/**
 * Largest PDF (binary bytes) we will cut. pdf-lib parses the whole file in
 * JavaScript, and edge functions have a small CPU allowance, so a big scanned
 * PDF is sent whole, as before.
 */
export const PDF_SPLIT_MAX_BYTES = 6 * 1024 * 1024;

/** An inclusive, 0-based page range. */
export interface PageRange {
    start: number;
    end: number;
}

/**
 * How many page ranges each PDF is read in. A PDF that fits one call (or whose
 * page count is unknown) gets `[]`: no split, the whole file in one call
 * exactly as before. Ranges never overlap and always cover every page, so no
 * row can be read twice or missed.
 */
export function planPdfChunks(
    pageCounts: (number | null)[],
    opts: { chunkPages?: number; maxCalls?: number } = {},
): PageRange[][] {
    return pageCounts.map((pages) => planOnePdf(pages, pageCounts.length, opts));
}

/** The plan for one PDF of an upload holding `pdfCount` PDFs (they share the call budget). */
export function planOnePdf(
    pages: number | null,
    pdfCount: number,
    opts: { chunkPages?: number; maxCalls?: number } = {},
): PageRange[] {
    const chunkPages = Math.max(1, opts.chunkPages ?? PDF_CHUNK_PAGES);
    const maxCalls = Math.max(1, opts.maxCalls ?? MAX_PDF_EXTRACTION_CALLS);
    const perPdfMax = Math.max(1, Math.floor(maxCalls / Math.max(1, pdfCount)));
    if (pages === null || !Number.isInteger(pages) || pages <= chunkPages) return [];
    const calls = Math.min(Math.ceil(pages / chunkPages), perPdfMax);
    if (calls <= 1) return [];
    const size = Math.ceil(pages / calls);
    const ranges: PageRange[] = [];
    for (let start = 0; start < pages; start += size) {
        ranges.push({ start, end: Math.min(pages, start + size) - 1 });
    }
    return ranges;
}

/** "pages 6-10 of this 14-page bank statement" (1-based, for the model). */
export function chunkSubject(range: PageRange, totalPages: number): string {
    return `pages ${range.start + 1}-${range.end + 1} of this ${totalPages}-page bank statement`;
}

/**
 * Appended to the extraction prompt for a chunk: only these pages' rows, and
 * only statement-level figures that are printed on these pages.
 */
export function chunkPagesNote(range: PageRange, totalPages: number): string {
    return `This file holds ONLY pages ${range.start + 1}-${range.end + 1} of a ${totalPages}-page statement. Extract the rows printed on these pages and nothing else. period_start / period_end and opening_balance / closing_balance: give them only when they are printed on these pages as the statement's own figures; otherwise null. A running balance or "balance brought forward" at the top or bottom of a page is NOT the statement's opening or closing balance.`;
}

/** An extraction job's identity as far as merging is concerned. */
export interface ChunkedJobTag {
    label: string;
    /** Set on every chunk of one PDF: 'pdf:1'. Absent on whole-file jobs. */
    group?: string;
}

/**
 * One merged outcome for a PDF read in chunks, so everything downstream
 * (balance check, completeness, dedupe, backfill) sees exactly what a single
 * whole-file read would have produced:
 *  - rows: every chunk's rows, in page order;
 *  - ok / strictJson: only if EVERY chunk was; one failed or repaired chunk
 *    makes the whole PDF a failed / unparseable read, never a silent gap;
 *  - finishReason: 'STOP' only if every chunk stopped; else the first
 *    non-STOP reason (MAX_TOKENS stays an explicit truncation);
 *  - opening balance / period start: the FIRST chunk's only: a later page's
 *    running balance is not the statement's opening;
 *  - closing balance / period end: the LAST chunk's, else the first chunk's
 *    (a summary box on page 1 prints both).
 */
export function mergeChunkOutcomes(label: string, chunks: ExtractionOutcome[]): ExtractionOutcome {
    if (chunks.length === 1) return { ...chunks[0], label };
    const first = chunks[0];
    const last = chunks[chunks.length - 1];
    const nonStop = chunks.find((c) => c.finishReason !== 'STOP');
    const pick = <T>(a: T | null | undefined, b: T | null | undefined): T | null =>
        a !== null && a !== undefined ? a : b !== null && b !== undefined ? b : null;
    return {
        label,
        ok: chunks.every((c) => c.ok),
        finishReason: nonStop ? nonStop.finishReason : 'STOP',
        strictJson: chunks.every((c) => c.strictJson),
        rawRows: chunks.flatMap((c) => c.rawRows),
        inputTruncated: chunks.some((c) => c.inputTruncated === true),
        openingBalance: first.openingBalance ?? null,
        closingBalance: pick(last.closingBalance, first.closingBalance),
        periodStart: first.periodStart ?? null,
        periodEnd: pick(last.periodEnd, first.periodEnd),
    };
}

/**
 * Collapse per-job outcomes (same order as `jobs`) into one outcome per
 * statement: whole-file jobs pass through; the chunks of a PDF merge into one,
 * placed where its first chunk was.
 */
export function mergeChunkedOutcomes(jobs: ChunkedJobTag[], outcomes: ExtractionOutcome[]): ExtractionOutcome[] {
    const out: ExtractionOutcome[] = [];
    const seen = new Set<string>();
    jobs.forEach((job, i) => {
        if (!job.group) {
            out.push(outcomes[i]);
            return;
        }
        if (seen.has(job.group)) return;
        seen.add(job.group);
        const chunks = jobs.flatMap((j, k) => (j.group === job.group ? [outcomes[k]] : []));
        out.push(mergeChunkOutcomes(job.group, chunks));
    });
    return out;
}
