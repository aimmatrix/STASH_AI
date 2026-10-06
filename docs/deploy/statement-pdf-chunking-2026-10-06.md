# Statement PDF chunking (analyze-bank-statement)

Status: built and tested locally on `feat/statement-upload-redesign`. NOT deployed.
Deploying an edge function to production needs the owner's explicit go-ahead.

## What changes

Row extraction used one Gemini call per PDF with a 10 000-token output budget
(`EXTRACTION_MAX_OUTPUT_TOKENS`). A statement with more rows than that came back
`MAX_TOKENS`-cut, was judged `truncated`, and its figures fell back to the
model's estimate. Now a PDF over 5 pages is cut into contiguous page ranges
(`pdfChunks.ts`, `pdfSplit.ts`), each range is extracted in its own parallel
call, and the chunks merge back into ONE outcome per PDF before anything else
sees them. The merged read still has to match the statement's own printed
opening/closing balance, so a missed page is caught, not averaged away.

- Chunk size 5 pages; at most 12 extraction calls per upload (shared across PDFs,
  so a very long PDF gets bigger chunks rather than more calls).
- The analysis (prose) call still receives the whole PDF.
- Fallback to the old whole-PDF read, silently: encrypted or owner-locked PDF
  (pdf-lib refuses both), PDF over 6 MB, unreadable file, any splitting error.
- Opening balance / period start come from the first chunk; closing balance /
  period end from the last chunk, else the first (a page-1 summary box).
- One failed chunk fails that PDF's read (same as today's single-call failure).

## Before deploying

1. Deploy needs `npm:pdf-lib@1.17.1` to resolve in the Supabase edge runtime
   (the function already imports `npm:@google/generative-ai`).
2. CPU: pdf-lib parses the file in JS and edge functions have a small CPU
   allowance. Text statement PDFs are small (typically <500 KB); the 6 MB cap
   keeps big scans on the old path. Watch the first real uploads.

## After deploying: verify

- Logs for `[analyze-bank-statement] pdf chunking` show `chunkedPdfs`, `calls`
  and `ms` (counts only, no content). `ms` should stay well under a second or two.
- `ai_calls` rows with action `statement_itemized`: one per chunk now.
- A long statement should come back `rows_source: 'extracted'` with
  `coverage.verified: true` instead of `rows_source: 'none'`.
- Upload a 2+ page statement again: the same file must give the same answer
  (the statement cache keys on the whole PDF, unchanged).

## Rollback

Kill switch, no redeploy needed:

    supabase secrets set STATEMENT_PDF_CHUNKING=off

Every PDF is then read whole, exactly as before.

## Tests

`__tests__/statementPdfChunks.test.ts` (planner, merge, balance proof, wiring).
The real-pdf-lib cases run only when `PDF_LIB_MODULE` points at an installed
pdf-lib (the repo does not depend on it); the header of that test says how.
