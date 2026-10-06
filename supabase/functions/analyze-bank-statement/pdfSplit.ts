// supabase/functions/analyze-bank-statement/pdfSplit.ts
//
// Cuts a base64 PDF into page-range PDFs for pdfChunks.ts. The PDF library is
// passed in (index.ts hands it `PDFDocument` from npm:pdf-lib) so this file has
// no remote import and jest can drive it with the same library from node.
//
// Never throws: any failure (encrypted, malformed, too big, a library error)
// returns null and the caller reads the PDF whole, exactly as before. An
// encrypted PDF is NOT loaded with ignoreEncryption: its page content would
// be copied still-encrypted and every chunk would read as blank.

import { PDF_SPLIT_MAX_BYTES, type PageRange } from './pdfChunks.ts';

/** The slice of pdf-lib's PDFDocument we use. */
export interface PdfDocumentLike {
    getPageCount(): number;
    copyPages(src: PdfDocumentLike, indices: number[]): Promise<unknown[]>;
    addPage(page: unknown): unknown;
    saveAsBase64(): Promise<string>;
}

export interface PdfLibLike {
    load(pdf: string, options?: Record<string, unknown>): Promise<PdfDocumentLike>;
    create(): Promise<PdfDocumentLike>;
}

export interface OpenedPdf {
    pageCount: number;
    /** One base64 PDF per range, same order. Null when the split failed. */
    split: (ranges: PageRange[]) => Promise<string[] | null>;
}

/** Binary size of a base64 payload. */
export function base64Bytes(base64: string): number {
    return Math.floor(base64.length * 0.75);
}

/**
 * Open a PDF to read its page count and cut it. Null = leave it whole
 * (too big, encrypted, unreadable).
 */
export async function openPdfForSplit(lib: PdfLibLike, base64: string): Promise<OpenedPdf | null> {
    if (base64Bytes(base64) > PDF_SPLIT_MAX_BYTES) return null;
    let source: PdfDocumentLike;
    try {
        source = await lib.load(base64, { updateMetadata: false });
    } catch {
        return null;
    }
    const pageCount = source.getPageCount();
    if (!Number.isInteger(pageCount) || pageCount < 1) return null;
    return {
        pageCount,
        split: async (ranges) => {
            try {
                const out: string[] = [];
                for (const range of ranges) {
                    if (range.start < 0 || range.end >= pageCount || range.end < range.start) return null;
                    const indices = Array.from({ length: range.end - range.start + 1 }, (_, i) => range.start + i);
                    const doc = await lib.create();
                    const pages = await doc.copyPages(source, indices);
                    for (const page of pages) doc.addPage(page);
                    out.push(await doc.saveAsBase64());
                }
                return out;
            } catch {
                return null;
            }
        },
    };
}
