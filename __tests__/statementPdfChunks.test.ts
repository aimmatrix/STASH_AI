// Long statement PDFs are read in page chunks
// (supabase/functions/analyze-bank-statement/pdfChunks.ts + pdfSplit.ts).
//
// The bug this fixes: one extraction call per PDF with a 10 000-token output
// budget, so a statement with more rows than that came back MAX_TOKENS-cut,
// was judged 'truncated', and its figures fell back to an estimate.
process.env.TZ = 'Europe/London';

import fs from 'fs';
import path from 'path';
import {
    MAX_PDF_EXTRACTION_CALLS,
    PDF_CHUNK_PAGES,
    PDF_SPLIT_MAX_BYTES,
    chunkPagesNote,
    chunkSubject,
    mergeChunkOutcomes,
    mergeChunkedOutcomes,
    planOnePdf,
    planPdfChunks,
} from '../supabase/functions/analyze-bank-statement/pdfChunks';
import { base64Bytes, openPdfForSplit, type PdfLibLike } from '../supabase/functions/analyze-bank-statement/pdfSplit';
import {
    assessExtractions,
    buildExtractionPrompt,
    judgeExtraction,
    type ExtractionOutcome,
} from '../supabase/functions/analyze-bank-statement/rowMath';

const TODAY = new Date('2026-10-06T12:00:00Z').getTime();

const out = (over: Partial<ExtractionOutcome> = {}): ExtractionOutcome => ({
    label: 'pdf:1.1',
    ok: true,
    finishReason: 'STOP',
    strictJson: true,
    rawRows: [],
    inputTruncated: false,
    openingBalance: null,
    closingBalance: null,
    periodStart: null,
    periodEnd: null,
    ...over,
});

const row = (date: string, merchant: string, amount: number, dir: 'e' | 'i' = 'e'): unknown[] =>
    [date, merchant, amount, dir, dir === 'i' ? 'Income' : 'Food'];

/** Every page covered exactly once, in order. */
function covers(ranges: { start: number; end: number }[], pages: number): boolean {
    let next = 0;
    for (const r of ranges) {
        if (r.start !== next || r.end < r.start) return false;
        next = r.end + 1;
    }
    return next === pages;
}

describe('planPdfChunks', () => {
    it('leaves a PDF that fits one call whole', () => {
        expect(planPdfChunks([1])).toEqual([[]]);
        expect(planPdfChunks([PDF_CHUNK_PAGES])).toEqual([[]]);
    });

    it('leaves a PDF with an unknown page count whole', () => {
        expect(planPdfChunks([null])).toEqual([[]]);
        expect(planOnePdf(Number.NaN, 1)).toEqual([]);
    });

    it('cuts a 14-page statement into three ranges covering every page once', () => {
        const [ranges] = planPdfChunks([14]);
        expect(ranges).toEqual([
            { start: 0, end: 4 },
            { start: 5, end: 9 },
            { start: 10, end: 13 },
        ]);
    });

    it.each([6, 7, 11, 14, 23, 40, 59, 100, 400])('%i pages: contiguous, no overlap, no gap', (pages) => {
        const [ranges] = planPdfChunks([pages]);
        expect(ranges.length).toBeGreaterThan(1);
        expect(covers(ranges, pages)).toBe(true);
    });

    it('keeps a single PDF at or under the call cap by growing the chunk size', () => {
        const [ranges] = planPdfChunks([400]);
        expect(ranges.length).toBeLessThanOrEqual(MAX_PDF_EXTRACTION_CALLS);
        expect(covers(ranges, 400)).toBe(true);
    });

    it('shares the call budget across PDFs', () => {
        const plans = planPdfChunks([200, 200, 200]);
        const total = plans.reduce((n, r) => n + r.length, 0);
        expect(total).toBeLessThanOrEqual(MAX_PDF_EXTRACTION_CALLS);
        plans.forEach((ranges) => expect(covers(ranges, 200)).toBe(true));
    });

    it('splits only the long PDF of a mixed upload', () => {
        const [short, long] = planPdfChunks([3, 20]);
        expect(short).toEqual([]);
        expect(long.length).toBeGreaterThan(1);
    });
});

describe('chunk prompts', () => {
    it('names pages 1-based and tells the model not to treat page balances as the statement', () => {
        const range = { start: 5, end: 9 };
        expect(chunkSubject(range, 14)).toBe('pages 6-10 of this 14-page bank statement');
        const note = chunkPagesNote(range, 14);
        expect(note).toContain('ONLY pages 6-10 of a 14-page statement');
        expect(note).toMatch(/balance brought forward/);
    });

    it('buildExtractionPrompt adds the note only when given, and is unchanged otherwise', () => {
        const base = { todayIso: '2026-10-06', regionConventionsLine: 'UK', subject: 'this bank statement', hasPdf: true, screenshotGuidance: '', text: '' };
        const plain = buildExtractionPrompt(base);
        const noted = buildExtractionPrompt({ ...base, pagesNote: 'PAGES NOTE' });
        expect(plain).not.toContain('PAGES NOTE');
        expect(noted).toContain('PAGES NOTE');
        expect(noted.replace('\nPAGES NOTE', '')).toBe(plain);
    });
});

describe('mergeChunkOutcomes', () => {
    const chunks = [
        out({ label: 'pdf:1.1', rawRows: [row('2026-09-01', 'Tesco', 10)], openingBalance: 500, periodStart: '2026-09-01' }),
        out({ label: 'pdf:1.2', rawRows: [row('2026-09-10', 'Shell', 20)] }),
        out({ label: 'pdf:1.3', rawRows: [row('2026-09-28', 'Salary', 100, 'i')], closingBalance: 570, periodEnd: '2026-09-30' }),
    ];

    it('is one statement: rows in page order, balances from the ends', () => {
        const merged = mergeChunkOutcomes('pdf:1', chunks);
        expect(merged.label).toBe('pdf:1');
        expect(merged.ok).toBe(true);
        expect(merged.finishReason).toBe('STOP');
        expect(merged.strictJson).toBe(true);
        expect(merged.rawRows.map((r) => r[1])).toEqual(['Tesco', 'Shell', 'Salary']);
        expect(merged.openingBalance).toBe(500);
        expect(merged.closingBalance).toBe(570);
        expect(merged.periodStart).toBe('2026-09-01');
        expect(merged.periodEnd).toBe('2026-09-30');
    });

    it('takes the opening from the FIRST chunk only: a later page balance is not the statement opening', () => {
        const merged = mergeChunkOutcomes('pdf:1', [
            out({ rawRows: [row('2026-09-01', 'A', 1)] }),
            out({ rawRows: [row('2026-09-02', 'B', 1)], openingBalance: 123 }),
        ]);
        expect(merged.openingBalance).toBeNull();
    });

    it('falls back to the first chunk for a closing balance printed in a page-1 summary', () => {
        const merged = mergeChunkOutcomes('pdf:1', [
            out({ rawRows: [row('2026-09-01', 'A', 1)], openingBalance: 10, closingBalance: 8 }),
            out({ rawRows: [row('2026-09-02', 'B', 1)] }),
        ]);
        expect(merged.closingBalance).toBe(8);
    });

    it('one failed chunk fails the PDF; it never becomes a silent gap', () => {
        const merged = mergeChunkOutcomes('pdf:1', [chunks[0], out({ ok: false, finishReason: null, strictJson: false }), chunks[2]]);
        expect(merged.ok).toBe(false);
        expect(judgeExtraction(merged)).toBe('failed');
    });

    it('a MAX_TOKENS chunk keeps the PDF an explicit truncation', () => {
        const merged = mergeChunkOutcomes('pdf:1', [chunks[0], out({ finishReason: 'MAX_TOKENS', strictJson: false }), chunks[2]]);
        expect(merged.finishReason).toBe('MAX_TOKENS');
        expect(judgeExtraction(merged)).toBe('truncated');
    });

    it('a repaired (non-strict) chunk makes the PDF unparseable', () => {
        const merged = mergeChunkOutcomes('pdf:1', [chunks[0], out({ strictJson: false }), chunks[2]]);
        expect(judgeExtraction(merged)).toBe('unparseable');
    });

    it('a cut-short input on any chunk is carried', () => {
        expect(mergeChunkOutcomes('pdf:1', [chunks[0], out({ inputTruncated: true })]).inputTruncated).toBe(true);
    });
});

describe('mergeChunkedOutcomes', () => {
    it('passes whole-file jobs through and folds each PDF\'s chunks into one, in place', () => {
        const jobs = [
            { label: 'pdf:1.1', group: 'pdf:1' },
            { label: 'pdf:1.2', group: 'pdf:1' },
            { label: 'pdf:2' },
            { label: 'screenshots' },
        ];
        const outcomes = [
            out({ label: 'pdf:1.1', rawRows: [row('2026-09-01', 'A', 1)] }),
            out({ label: 'pdf:1.2', rawRows: [row('2026-09-02', 'B', 1)] }),
            out({ label: 'pdf:2', rawRows: [row('2026-08-01', 'C', 1)] }),
            out({ label: 'screenshots', rawRows: [row('2026-09-03', 'D', 1)] }),
        ];
        const merged = mergeChunkedOutcomes(jobs, outcomes);
        expect(merged.map((m) => m.label)).toEqual(['pdf:1', 'pdf:2', 'screenshots']);
        expect(merged[0].rawRows).toHaveLength(2);
        expect(merged[1]).toBe(outcomes[2]);
    });
});

describe('a chunked long statement still has to prove itself', () => {
    // 3 chunks of one statement: opening 1000, spends 100 + 200, income 500 => closing 1200.
    const three = (closing: number) => [
        out({ label: 'pdf:1.1', rawRows: [row('2026-09-02', 'Tesco', 100)], openingBalance: 1000 }),
        out({ label: 'pdf:1.2', rawRows: [row('2026-09-10', 'Shell', 200)] }),
        out({ label: 'pdf:1.3', rawRows: [row('2026-09-28', 'Acme Ltd Salary', 500, 'i')], closingBalance: closing }),
    ];

    it('verifies when the merged rows add up to the printed balances', () => {
        const merged = mergeChunkOutcomes('pdf:1', three(1200));
        const a = assessExtractions([merged], { todayMs: TODAY });
        expect(a.complete).toBe(true);
        expect(a.verified).toBe(true);
        expect(a.balanceChecks[0].outcome).toBe('verified');
    });

    it('rejects the read when a page was missed (the balance proves it)', () => {
        const missed = three(1200);
        missed[1] = out({ label: 'pdf:1.2', rawRows: [] }); // a whole chunk read as blank
        const a = assessExtractions([mergeChunkOutcomes('pdf:1', missed)], { todayMs: TODAY });
        expect(a.complete).toBe(false);
        expect(a.reason).toBe('balance_mismatch');
    });

    it('is labelled pdf:N so the verified flag counts it as a PDF read', () => {
        const a = assessExtractions([mergeChunkOutcomes('pdf:1', three(1200))], { todayMs: TODAY });
        expect(a.balanceChecks[0].label).toBe('pdf:1');
        expect(a.verified).toBe(true);
    });
});

describe('pdfSplit with a fake PDF library', () => {
    const fakeLib = (pages: number, failOn?: 'load' | 'copy'): PdfLibLike => ({
        load: async () => {
            if (failOn === 'load') throw new Error('EncryptedPDFError');
            const doc: any = { getPageCount: () => pages };
            return doc;
        },
        create: async () => {
            const added: unknown[] = [];
            const doc: any = {
                copyPages: async (_src: unknown, idx: number[]) => {
                    if (failOn === 'copy') throw new Error('boom');
                    return idx.map((i) => ({ page: i }));
                },
                addPage: (p: unknown) => { added.push(p); },
                saveAsBase64: async () => `pdf(${added.map((p: any) => p.page).join(',')})`,
            };
            return doc;
        },
    });

    it('cuts the requested ranges in order', async () => {
        const opened = await openPdfForSplit(fakeLib(14), 'QQ==');
        expect(opened?.pageCount).toBe(14);
        const parts = await opened!.split([{ start: 0, end: 4 }, { start: 5, end: 9 }, { start: 10, end: 13 }]);
        expect(parts).toEqual(['pdf(0,1,2,3,4)', 'pdf(5,6,7,8,9)', 'pdf(10,11,12,13)']);
    });

    it('returns null (read whole) for an encrypted or unreadable PDF', async () => {
        expect(await openPdfForSplit(fakeLib(14, 'load'), 'QQ==')).toBeNull();
    });

    it('returns null when a copy fails, never a partial set', async () => {
        const opened = await openPdfForSplit(fakeLib(14, 'copy'), 'QQ==');
        expect(await opened!.split([{ start: 0, end: 4 }, { start: 5, end: 9 }])).toBeNull();
    });

    it('rejects a range outside the document', async () => {
        const opened = await openPdfForSplit(fakeLib(8), 'QQ==');
        expect(await opened!.split([{ start: 5, end: 9 }])).toBeNull();
    });

    it('does not even try to parse a PDF over the size cap', async () => {
        const load = jest.fn();
        const big = 'A'.repeat(Math.ceil((PDF_SPLIT_MAX_BYTES + 1024) / 0.75));
        expect(base64Bytes(big)).toBeGreaterThan(PDF_SPLIT_MAX_BYTES);
        expect(await openPdfForSplit({ load, create: jest.fn() } as unknown as PdfLibLike, big)).toBeNull();
        expect(load).not.toHaveBeenCalled();
    });
});

// Runs against the real pdf-lib when PDF_LIB_MODULE points at it (the repo does
// not depend on pdf-lib: edge functions import it as npm:pdf-lib). e.g.
//   npm i --prefix "$TMPDIR/pdflib" pdf-lib@1.17.1
//   PDF_LIB_MODULE="$TMPDIR/pdflib/node_modules/pdf-lib" npx jest __tests__/statementPdfChunks.test.ts
const REAL = process.env.PDF_LIB_MODULE;
(REAL ? describe : describe.skip)('pdfSplit with the real pdf-lib', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PDFDocument, StandardFonts } = REAL ? require(REAL) : ({} as any);

    async function makePdf(pages: number): Promise<string> {
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.Helvetica);
        for (let i = 0; i < pages; i++) {
            const page = doc.addPage([595, 842]);
            page.drawText(`Statement page ${i + 1}`, { x: 50, y: 780, size: 14, font });
        }
        return doc.saveAsBase64();
    }

    it('splits a 14-page statement into 5 + 5 + 4 page PDFs, every page exactly once', async () => {
        const source = await makePdf(14);
        const opened = await openPdfForSplit(PDFDocument, source);
        expect(opened?.pageCount).toBe(14);
        const ranges = planOnePdf(opened!.pageCount, 1);
        const parts = await opened!.split(ranges);
        expect(parts).not.toBeNull();
        const counts: number[] = [];
        for (const part of parts!) counts.push((await PDFDocument.load(part)).getPageCount());
        expect(counts).toEqual([5, 5, 4]);
    });

    it('leaves a garbage payload whole', async () => {
        expect(await openPdfForSplit(PDFDocument, Buffer.from('not a pdf').toString('base64'))).toBeNull();
    });

    // 8-page AES-128 PDFs written by pypdf: one needs a password to open, the
    // other only has an owner password (a bank's usual "no editing" lock, which
    // opens with an empty user password). pdf-lib refuses both, and copying an
    // encrypted page's content would leave every chunk blank, so both are read whole.
    const LOCKED_USER_PASSWORD = 'JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPGMyNmU2Y2RjZTNiMjk5NmI5NmIxMGFkYzNmZGZjM2NiYjJjMGQxOTczMTM2OGVlNTY5MDE2NWQ1MTcyMTEwMTk+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgOAovS2lkcyBbIDQgMCBSIDUgMCBSIDYgMCBSIDcgMCBSIDggMCBSIDkgMCBSIDEwIDAgUiAxMSAwIFIgXQo+PgplbmRvYmoKMyAwIG9iago8PAovVHlwZSAvQ2F0YWxvZwovUGFnZXMgMiAwIFIKPj4KZW5kb2JqCjQgMCBvYmoKPDwKL1R5cGUgL1BhZ2UKL1Jlc291cmNlcyA8PAo+PgovTWVkaWFCb3ggWyAwLjAgMC4wIDU5NSA4NDIgXQovUGFyZW50IDIgMCBSCj4+CmVuZG9iago1IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCA1OTUgODQyIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKNiAwIG9iago8PAovVHlwZSAvUGFnZQovUmVzb3VyY2VzIDw8Cj4+Ci9NZWRpYUJveCBbIDAuMCAwLjAgNTk1IDg0MiBdCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjcgMCBvYmoKPDwKL1R5cGUgL1BhZ2UKL1Jlc291cmNlcyA8PAo+PgovTWVkaWFCb3ggWyAwLjAgMC4wIDU5NSA4NDIgXQovUGFyZW50IDIgMCBSCj4+CmVuZG9iago4IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCA1OTUgODQyIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKOSAwIG9iago8PAovVHlwZSAvUGFnZQovUmVzb3VyY2VzIDw8Cj4+Ci9NZWRpYUJveCBbIDAuMCAwLjAgNTk1IDg0MiBdCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjEwIDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCA1OTUgODQyIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKMTEgMCBvYmoKPDwKL1R5cGUgL1BhZ2UKL1Jlc291cmNlcyA8PAo+PgovTWVkaWFCb3ggWyAwLjAgMC4wIDU5NSA4NDIgXQovUGFyZW50IDIgMCBSCj4+CmVuZG9iagoxMiAwIG9iago8PAovViA0Ci9SIDQKL0xlbmd0aCAxMjgKL1AgNDI5NDk2NzI5MgovRmlsdGVyIC9TdGFuZGFyZAovTyA8MGU1MjI5MjVhM2U0ZTg3NGMzY2ZhY2JlZjUxMWE3M2FjNGVjMmJkODY1ZGNkM2Q0NjI3NjE0OTE3YWJmZDdlND4KL1UgPGQ4NWE5OTA3OTk2NDY1ZmE1NWJlNmZjNmUzMmM4ODlkMjhiZjRlNWU0ZTc1OGE0MTY0MDA0ZTU2ZmZmYTAxMDg+Ci9DRiA8PAovU3RkQ0YgPDwKL0F1dGhFdmVudCAvRG9jT3BlbgovQ0ZNIC9BRVNWMgovTGVuZ3RoIDE2Cj4+Cj4+Ci9TdG1GIC9TdGRDRgovU3RyRiAvU3RkQ0YKPj4KZW5kb2JqCnhyZWYKMCAxMwowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAwMDExMyAwMDAwMCBuIAowMDAwMDAwMjE2IDAwMDAwIG4gCjAwMDAwMDAyNjUgMDAwMDAgbiAKMDAwMDAwMDM1OSAwMDAwMCBuIAowMDAwMDAwNDUzIDAwMDAwIG4gCjAwMDAwMDA1NDcgMDAwMDAgbiAKMDAwMDAwMDY0MSAwMDAwMCBuIAowMDAwMDAwNzM1IDAwMDAwIG4gCjAwMDAwMDA4MjkgMDAwMDAgbiAKMDAwMDAwMDkyNCAwMDAwMCBuIAowMDAwMDAxMDE5IDAwMDAwIG4gCnRyYWlsZXIKPDwKL1NpemUgMTMKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKL0lEIFsgPDM3NjM2MTY0NjYzNTM1MzU2NTMwNjUzNDYzMzgzNzYxNjQ2MzY0NjQzNzM4MzgzNDY2NjYzNDYzMzc2MjMxNjU+IDwzNzYzNjE2NDY2MzUzNTM1NjUzMDY1MzQ2MzM4Mzc2MTY0NjM2NDY0MzczODM4MzQ2NjY2MzQ2MzM3NjIzMTY1PiBdCi9FbmNyeXB0IDEyIDAgUgo+PgpzdGFydHhyZWYKMTMyNwolJUVPRgo=';
    const LOCKED_OWNER_ONLY = 'JVBERi0xLjMKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPGFmZjAyYjliYzM4ZDhlMjlmYzYzZmU0YjFjMDhkZmY2NDI0M2M5NGRhNmIyMmY0YmFlZTg4M2MwYjVkMTlhMzI+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgOAovS2lkcyBbIDQgMCBSIDUgMCBSIDYgMCBSIDcgMCBSIDggMCBSIDkgMCBSIDEwIDAgUiAxMSAwIFIgXQo+PgplbmRvYmoKMyAwIG9iago8PAovVHlwZSAvQ2F0YWxvZwovUGFnZXMgMiAwIFIKPj4KZW5kb2JqCjQgMCBvYmoKPDwKL1R5cGUgL1BhZ2UKL1Jlc291cmNlcyA8PAo+PgovTWVkaWFCb3ggWyAwLjAgMC4wIDU5NSA4NDIgXQovUGFyZW50IDIgMCBSCj4+CmVuZG9iago1IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCA1OTUgODQyIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKNiAwIG9iago8PAovVHlwZSAvUGFnZQovUmVzb3VyY2VzIDw8Cj4+Ci9NZWRpYUJveCBbIDAuMCAwLjAgNTk1IDg0MiBdCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjcgMCBvYmoKPDwKL1R5cGUgL1BhZ2UKL1Jlc291cmNlcyA8PAo+PgovTWVkaWFCb3ggWyAwLjAgMC4wIDU5NSA4NDIgXQovUGFyZW50IDIgMCBSCj4+CmVuZG9iago4IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCA1OTUgODQyIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKOSAwIG9iago8PAovVHlwZSAvUGFnZQovUmVzb3VyY2VzIDw8Cj4+Ci9NZWRpYUJveCBbIDAuMCAwLjAgNTk1IDg0MiBdCi9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjEwIDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9SZXNvdXJjZXMgPDwKPj4KL01lZGlhQm94IFsgMC4wIDAuMCA1OTUgODQyIF0KL1BhcmVudCAyIDAgUgo+PgplbmRvYmoKMTEgMCBvYmoKPDwKL1R5cGUgL1BhZ2UKL1Jlc291cmNlcyA8PAo+PgovTWVkaWFCb3ggWyAwLjAgMC4wIDU5NSA4NDIgXQovUGFyZW50IDIgMCBSCj4+CmVuZG9iagoxMiAwIG9iago8PAovViA0Ci9SIDQKL0xlbmd0aCAxMjgKL1AgNDI5NDk2NzI5MgovRmlsdGVyIC9TdGFuZGFyZAovTyA8NTY2ZmE4NzNlZTMzYzc5N2NkM2I5MDRmZGFkZjgxNGFmYTM0ZGY5YTM4ZjZlZDQxYjk4NGUyYzZkYTJhYTZmNT4KL1UgPGM3NWE3NjFkYmIxMGU5ZDgwMmQ1NTA5NmVjZjdlODBjMjhiZjRlNWU0ZTc1OGE0MTY0MDA0ZTU2ZmZmYTAxMDg+Ci9DRiA8PAovU3RkQ0YgPDwKL0F1dGhFdmVudCAvRG9jT3BlbgovQ0ZNIC9BRVNWMgovTGVuZ3RoIDE2Cj4+Cj4+Ci9TdG1GIC9TdGRDRgovU3RyRiAvU3RkQ0YKPj4KZW5kb2JqCnhyZWYKMCAxMwowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTUgMDAwMDAgbiAKMDAwMDAwMDExMyAwMDAwMCBuIAowMDAwMDAwMjE2IDAwMDAwIG4gCjAwMDAwMDAyNjUgMDAwMDAgbiAKMDAwMDAwMDM1OSAwMDAwMCBuIAowMDAwMDAwNDUzIDAwMDAwIG4gCjAwMDAwMDA1NDcgMDAwMDAgbiAKMDAwMDAwMDY0MSAwMDAwMCBuIAowMDAwMDAwNzM1IDAwMDAwIG4gCjAwMDAwMDA4MjkgMDAwMDAgbiAKMDAwMDAwMDkyNCAwMDAwMCBuIAowMDAwMDAxMDE5IDAwMDAwIG4gCnRyYWlsZXIKPDwKL1NpemUgMTMKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKL0lEIFsgPDM3NjM2MTY0NjYzNTM1MzU2NTMwNjUzNDYzMzgzNzYxNjQ2MzY0NjQzNzM4MzgzNDY2NjYzNDYzMzc2MjMxNjU+IDwzNzYzNjE2NDY2MzUzNTM1NjUzMDY1MzQ2MzM4Mzc2MTY0NjM2NDY0MzczODM4MzQ2NjY2MzQ2MzM3NjIzMTY1PiBdCi9FbmNyeXB0IDEyIDAgUgo+PgpzdGFydHhyZWYKMTMyNwolJUVPRgo=';

    it('leaves a password-protected PDF whole (its chunks would read blank)', async () => {
        expect(await openPdfForSplit(PDFDocument, LOCKED_USER_PASSWORD)).toBeNull();
    });

    it('leaves an owner-locked PDF whole too', async () => {
        expect(await openPdfForSplit(PDFDocument, LOCKED_OWNER_ONLY)).toBeNull();
    });
});

describe('index.ts wiring', () => {
    const SOURCE = fs.readFileSync(
        path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'index.ts'),
        'utf8',
    );

    it('imports pdf-lib as an npm specifier and the chunk helpers', () => {
        expect(SOURCE).toMatch(/import \{ PDFDocument \} from 'npm:pdf-lib@1\.17\.1'/);
        expect(SOURCE).toMatch(/from '\.\/pdfChunks\.ts'/);
        expect(SOURCE).toMatch(/from '\.\/pdfSplit\.ts'/);
    });

    it('has a kill switch, and falls back to the whole PDF when cutting is off or fails', () => {
        expect(SOURCE).toContain("Deno.env.get('STATEMENT_PDF_CHUNKING') === 'off'");
        expect(SOURCE).toMatch(/if \(!opened \|\| !parts\) \{\s*jobs\.push\(wholePdfJob\(filePdfs\[i\], i\)\)/);
    });

    it('feeds the cut PDF to extraction only: the analysis call still gets the whole PDF', () => {
        expect(SOURCE).toMatch(/\.\.\.filePdfs\.map\(\(data\) => \(\{ data, mimeType: 'application\/pdf' \}\)\)/);
    });

    it('logs counts and timing only, never page content', () => {
        const log = SOURCE.slice(SOURCE.indexOf("'[analyze-bank-statement] pdf chunking'"), SOURCE.indexOf('return jobs;', SOURCE.indexOf("'[analyze-bank-statement] pdf chunking'")));
        expect(log).toMatch(/pdfs: filePdfs\.length/);
        expect(log).toMatch(/calls: jobs\.length/);
        expect(log).not.toMatch(/data|rows|merchant/);
    });
});
