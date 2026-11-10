// supabase/functions/analyze-bank-statement/index.ts
// Supabase Edge Function — Deno Runtime
// Analyzes bank statement CSV/text using Gemini AI
// Deployed with verify_jwt: false — auth is handled internally via getUser()

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GoogleGenerativeAI } from 'npm:@google/generative-ai';
import { PDFDocument } from 'npm:pdf-lib@1.17.1';
import { reconcileProEntitlement } from '../_shared/auth.ts';
import { accessRequiredResponse, isCoreAccessEnforced } from '../_shared/accessGate.ts';
import { assertUserRateLimit, dailyAiCapWindow, STATEMENT_ACTION } from '../_shared/userRateLimit.ts';
import { clientIpFrom, deriveIpSalt, hashIpForRateLimit, rateLimitKeyForIp } from '../_shared/clientIp.ts';
import {
    classifyRecurringMerchant,
    shouldKeepAiSubscription,
    type ChargeRow,
} from '../_shared/subscriptionDetection.ts';
import { DEFAULT_GEMINI_MODEL, GEMINI_VISION_TIMEOUT_MS } from '../_shared/geminiModel.ts';
import { generateWithModelFallback } from '../_shared/geminiCall.ts';
import { languageDirective, makeProfileLanguageGetter } from '../_shared/language.ts';
import { regionAdviceFor } from '../_shared/regionAdvice.ts';
import { inferMerchantCategory } from '../_shared/merchantCategoryRules.ts';
import {
    FREE_STATEMENT_SCANS,
    isUsableStatementAnalysis,
    refundFreeStatementScan,
} from './freeScan.ts';
import { maybeSaveWebAudit, type SavedWebAudit } from './webAuditPayload.ts';
import { chunkPagesNote, chunkSubject, mergeChunkedOutcomes, planOnePdf } from './pdfChunks.ts';
import { openPdfForSplit } from './pdfSplit.ts';
import {
    buildExtractionPrompt,
    dedupeAcrossFiles,
    dedupeFlaggedFiles,
    backfillRowsFromExtraction,
    extractedBalanceSegments,
    extractedPeriod,
    EXTRACTION_MAX_OUTPUT_TOKENS,
    flagProvisionalSubscriptions,
    merchantChargeCounter,
    resolveExtractedRows,
    resolveScoreRows,
    salvageExtractionRows,
    type ExtractionOutcome,
    type MathRow,
} from './rowMath.ts';
import {
    computeScoreV2,
    isOwnAccountTransferText,
    noRowsScore,
    type ScoreV2,
} from './stashScore.ts';
import {
    lookupStatementCache,
    statementCacheKey,
    storeStatementAnalysis,
} from './statementCache.ts';
import {
    DEFAULT_NUMBER_FORMAT,
    detectDateOrder,
    detectNumberFormat,
    parseBalanceCell,
    parseMoneyWith,
    openingClosingFrom,
    parseTransactionDateWith,
    reconcile,
    type DateOrder,
    type DateOrderDetection,
    type NumberFormat,
    type ReconciliationResult,
} from '../_shared/statementParsing.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
    'http://localhost:8766', // local preview of the marketing site's money check
];

let ipSaltMemo: string | null = null;
/** Salt for hashing client IPs into rate-limit keys (_shared/clientIp.ts). */
async function rateLimitIpSalt(): Promise<string> {
    if (ipSaltMemo) return ipSaltMemo;
    ipSaltMemo = await deriveIpSalt(Deno.env.get('RATE_LIMIT_IP_SALT'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
    return ipSaltMemo;
}

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

/** Maximum allowed size per file (10 MB) */
const MAX_FILE_SIZE = 10 * 1024 * 1024;
/** Maximum base64 chars per screenshot (~5.25 MB binary). MUST match the
 *  client cap (MAX_IMAGE_B64_CHARS in lib/scanTransactions.ts) — a stricter
 *  server would reject images the picker already accepted. */
const MAX_IMAGE_B64_CHARS = 7_000_000;
/** Aggregate base64 chars across all screenshots in one request. Gemini's
 *  inline-part request ceiling is ~20 MB; 24M chars ≈ 18 MB leaves headroom
 *  for the prompt and PDFs. Without this, 6 near-cap images would produce an
 *  opaque provider 400 instead of a clear client-facing error. */
const MAX_IMAGES_TOTAL_B64_CHARS = 24_000_000;
/** Screenshots accepted per request — 6 covers a full scroll of a list. */
const MAX_IMAGES = 6;
/** Image formats the multimodal path accepts. Anything else is a 400. */
const ALLOWED_IMAGE_MIME = /^image\/(jpeg|jpg|png|webp|heic|heif)$/;
// Free statement scans before the Pro gate: FREE_STATEMENT_SCANS (= 1 per user
// id, anonymous or not, decision 2026-09-28) lives in ./freeScan.ts with the
// refund for scans that read nothing. Keep it in lockstep with the SQL
// get_free_tries() (greatest(1 - onboarding_scan_count, 0)).

// NOTE: the legacy 0–100 Spending Score (v1) is still computed CLIENT-SIDE via
// lib/statementScore.computeStatementScore from observed_spending, which old app
// builds keep using. Stash Score v2 is computed HERE (./stashScore.ts, pure maths
// over verified rows) and shipped as `score_v2`; the app only renders it.

const jsonResponse = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(withTopLevelScore(body)), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

class FunctionHttpError extends Error {
    status: number;
    code: string;

    constructor(status: number, message: string, code: string) {
        super(message);
        this.name = 'FunctionHttpError';
        this.status = status;
        this.code = code;
    }
}

/**
 * Error text that is safe to write to the function logs. V8's JSON.parse
 * SyntaxError messages quote a fragment of the input, and here that input is
 * statement text or model output (merchant names, amounts), which the website
 * money check promises not to keep. A SyntaxError is therefore reduced to its
 * name; any other error keeps its message.
 */
function logSafeError(err: unknown): string {
    if (err instanceof SyntaxError || (err as { name?: unknown } | null)?.name === 'SyntaxError') {
        return 'SyntaxError';
    }
    if (err instanceof Error) return err.message;
    // Plain-object errors (e.g. a PostgREST error) keep their message, as the
    // handler logged before.
    const message = (err as { message?: unknown } | null)?.message;
    return typeof message === 'string' ? message : String(err);
}

function errorResponse(req: Request, err: FunctionHttpError) {
    return jsonResponse(
        { error: err.message, code: err.code },
        err.status,
        req,
    );
}

function buildGeminiError(error: unknown) {
    const status = typeof (error as any)?.status === 'number'
        ? (error as any).status
        : undefined;
    const details = Array.isArray((error as any)?.errorDetails)
        ? JSON.stringify((error as any).errorDetails)
        : '';
    const message = error instanceof Error ? error.message : String(error ?? '');
    const lower = `${message} ${details}`.toLowerCase();

    if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('rate limit')) {
        return new FunctionHttpError(
            429,
            'AI analysis is busy right now. Please try again in a minute.',
            'RATE_LIMIT',
        );
    }

    // A deadline hit (withTimeout's TimeoutError: "<action> timed out after
    // 55000ms") is NOT a missing model, and must be classified before the
    // 404 / "not found" branch below.
    if ((error as any)?.name === 'TimeoutError' || lower.includes('timed out')) {
        return new FunctionHttpError(
            504,
            'That statement took too long to read. Try fewer pages or a CSV export.',
            'GEMINI_TIMEOUT',
        );
    }

    // Narrow on purpose: the old bare `lower.includes('model')` (and 'models/',
    // which every SDK error URL contains) labelled any failure that merely
    // MENTIONED the model endpoint as "model unavailable". A genuinely retired
    // id arrives as a 404 / "not found" / "no longer available".
    if (status === 404 || lower.includes('no longer available') || lower.includes('not found')) {
        return new FunctionHttpError(
            502,
            'The configured AI model is unavailable on the server. Please contact support.',
            'GEMINI_MODEL_UNAVAILABLE',
        );
    }

    if ([400, 401, 403].includes(status) || lower.includes('api key') || lower.includes('permission') || lower.includes('billing')) {
        return new FunctionHttpError(
            502,
            'The AI provider rejected the analysis request. Please contact support.',
            'GEMINI_REJECTED',
        );
    }

    if (status >= 500) {
        return new FunctionHttpError(
            502,
            'The AI provider is temporarily unavailable. Please try again later.',
            'GEMINI_UPSTREAM',
        );
    }

    return new FunctionHttpError(
        502,
        'The AI provider rejected the analysis request. Please try again later.',
        'GEMINI_UPSTREAM',
    );
}

// ── Gemini SDK helper ──────────────────────────────────────────────────────
// Uses the same SDK-backed model path as gemini-proxy so statement analysis
// and chat run against the same provider surface.
/**
 * One inline multimodal attachment — a statement PDF or a phone screenshot of
 * a banking app. Both ride the same Gemini inlineData path; only the mime
 * type differs.
 */
interface MediaPart {
    /** base64 payload, no data: prefix. */
    data: string;
    mimeType: string;
}

/** One row-extraction call: a single PDF, all screenshots together, or the raw text. */
interface ExtractionJob {
    /** Content-free tag for logs. */
    label: string;
    subject: string;
    media: MediaPart[];
    hasPdf: boolean;
    screenshots: boolean;
    text: string;
    /** The text was cut to fit its caps, so its rows are not the whole statement. */
    inputTruncated: boolean;
    /** Set on every page-range chunk of one PDF ('pdf:1'); the chunks merge back into one outcome. */
    group?: string;
    /** Prompt line telling the model which pages this chunk holds. */
    pagesNote?: string;
}

/**
 * Telemetry / deadline context for one model call. Every call site passes the
 * service client + user so `public.ai_calls` records which statement action ran,
 * on which model, how long it took and how it failed.
 */
interface GeminiCallContext {
    serviceClient?: { from: (table: string) => any } | null;
    userId?: string | null;
    /** 'statement_analysis' | 'statement_itemized' (the per-file row extraction) */
    action?: string;
    fallbackUsed?: boolean;
}

/** What one model call returned. finishReason !== 'STOP' (MAX_TOKENS, SAFETY, ...) means the text may be cut off. */
interface GeminiTextResult {
    text: string;
    finishReason: string | null;
}

async function callGemini(
    prompt: string,
    mediaParts: MediaPart[] = [],
    maxOutputTokens = 8192,
    ctx: GeminiCallContext = {},
): Promise<GeminiTextResult> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
        throw new FunctionHttpError(
            500,
            'AI service is not configured on the server. Please contact support.',
            'SERVER_CONFIG',
        );
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const parts: any[] = [{ text: prompt }];
    for (const media of mediaParts) {
        parts.push({
            inlineData: {
                mimeType: media.mimeType,
                data: media.data,
            },
        });
    }

    try {
        console.log('[analyze-bank-statement] callGemini input', {
            promptChars: prompt.length,
            mediaCount: mediaParts.length,
            mediaBase64Chars: mediaParts.reduce((sum, media) => sum + media.data.length, 0),
        });

        const action = ctx.action ?? 'statement_analysis';
        // Shared with gemini-proxy: safety thresholds, the per-call deadline,
        // telemetry, and the ONE retry on the rolling alias when the pinned id
        // has been retired (fallback_used:true on the retry row).
        const result: any = await generateWithModelFallback(
            genAI,
            DEFAULT_GEMINI_MODEL,
            {
                generationConfig: {
                    // GREEDY. Anything above 0 samples, and sampling means the same
                    // statement can extract slightly differently on a re-run — which
                    // the user sees as "the same file gave me a different score".
                    temperature: 0,
                    // Per-call budget. Output tokens generate serially, so the cap
                    // is also a wall-clock cap — callers pass the smallest budget
                    // that fits their response shape (the analysis call and the
                    // itemized-extraction call run as two smaller parallel
                    // requests instead of one 32k-token monolith).
                    maxOutputTokens,
                    responseMimeType: 'application/json',
                    // thinkingConfig is added per-model by the shared helper —
                    // disabled on the full tier (hidden CoT tokens were eating the
                    // output budget and truncating the JSON), omitted on lite.
                },
            },
            (model: any) => model.generateContent({ contents: [{ role: 'user', parts }] }),
            {
                serviceClient: ctx.serviceClient ?? null,
                userId: ctx.userId ?? null,
                action,
                promptChars: prompt.length,
                fallbackUsed: ctx.fallbackUsed ?? false,
            },
            // Statement PDFs + up to six screenshots: the 25s chat budget
            // is too short for a multi-page document.
            GEMINI_VISION_TIMEOUT_MS,
        );

        const text = result.response.text();
        const usage = (result.response as any).usageMetadata ?? null;
        const finishReason = (result.response as any).candidates?.[0]?.finishReason ?? null;
        console.log('[analyze-bank-statement] Gemini response', {
            textLen: text?.length ?? 0,
            thoughtsTokenCount: usage?.thoughtsTokenCount ?? 0,
            candidatesTokenCount: usage?.candidatesTokenCount ?? 0,
            totalTokenCount: usage?.totalTokenCount ?? 0,
            cachedContentTokenCount: usage?.cachedContentTokenCount ?? 0,
            finishReason,
        });
        if (!text) {
            // Content-free on purpose: the response body can hold model output
            // (amounts, merchant names), so log only its shape.
            const candidates = (result.response as any)?.candidates;
            console.error('[analyze-bank-statement] Gemini returned no text candidate', {
                candidateCount: Array.isArray(candidates) ? candidates.length : 0,
                finishReason,
                blockReason: (result.response as any)?.promptFeedback?.blockReason ?? null,
            });
            throw new FunctionHttpError(
                502,
                'AI analysis returned an invalid format. Please try again.',
                'INVALID_PROVIDER_RESPONSE',
            );
        }
        return { text, finishReason: typeof finishReason === 'string' ? finishReason : null };
    } catch (error) {
        if (error instanceof FunctionHttpError) {
            throw error;
        }

        // Allowlisted diagnostics only: a provider error body or its details could echo part of the request (statement content).
        const upstreamStatus = typeof (error as any)?.status === 'number' ? (error as any).status : null;
        const upstreamDetails = (error as any)?.errorDetails;
        console.error('Gemini upstream error:', {
            status: upstreamStatus,
            name: typeof (error as any)?.name === 'string' ? (error as any).name : null,
            reasons: Array.isArray(upstreamDetails)
                ? upstreamDetails
                    .map((d: any) => d?.reason)
                    .filter((r: unknown): r is string => typeof r === 'string' && /^[A-Z0-9_]{1,64}$/.test(r))
                : [],
            message: upstreamStatus === null ? logSafeError(error) : null,
        });

        throw buildGeminiError(error);
    }
}

// ── CSV Parser ─────────────────────────────────────────────────────────────
function countDelimiterOutsideQuotes(line: string, delimiter: string): number {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === delimiter && !inQuotes) {
            count++;
        }
    }
    return count;
}

function detectDelimiter(text: string): string {
    const sampleLines = text
        .replace(/^﻿/, '')
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .slice(0, 20);

    const candidates = [',', ';', '\t', '|'];
    let best = ',';
    let bestScore = -1;
    for (const delimiter of candidates) {
        const counts = sampleLines.map((line) => countDelimiterOutsideQuotes(line, delimiter));
        const populated = counts.filter((count) => count > 0);
        const score = populated.reduce((sum, count) => sum + count, 0) + populated.length * 2;
        if (score > bestScore) {
            best = delimiter;
            bestScore = score;
        }
    }
    return best;
}

function parseCSV(text: string): string[][] {
    const delimiter = detectDelimiter(text);
    const rows: string[][] = [];
    let row: string[] = [];
    let current = '';
    let inQuotes = false;
    const input = text.replace(/^﻿/, '');

    for (let i = 0; i < input.length; i++) {
        const char = input[i];
        if (char === '"') {
            if (inQuotes && input[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === delimiter && !inQuotes) {
            row.push(current.trim());
            current = '';
        } else if ((char === '\n' || char === '\r') && !inQuotes) {
            row.push(current.trim());
            current = '';
            if (row.some((cell) => cell.trim().length > 0)) {
                rows.push(row);
            }
            row = [];
            if (char === '\r' && input[i + 1] === '\n') {
                i++;
            }
        } else {
            current += char;
        }
    }

    row.push(current.trim());
    if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
    }
    return rows;
}

function scoreHeaderRow(row: string[]): number {
    const normalized = row.map(normalizeHeader);
    const hasDate = normalized.some((header) => /\bdate\b/.test(header));
    const hasDescription = normalized.some((header) =>
        /\b(description|merchant|payee|counter party|counterparty|name|details|narrative|memo|reference|particulars)\b/.test(header),
    );
    const hasAmount = normalized.some((header) =>
        /\b(amount|debit|credit|withdrawal|deposit|money out|money in|paid out|paid in|value)\b/.test(header) &&
        !/\bbalance\b/.test(header),
    );
    const hasBalance = normalized.some((header) => /\bbalance\b/.test(header));
    return (hasDate ? 3 : 0) + (hasDescription ? 3 : 0) + (hasAmount ? 4 : 0) + (hasBalance ? 1 : 0) + Math.min(row.length, 8) * 0.1;
}

function getCsvTable(csvRows: string[][]): { headers: string[]; rows: string[][]; headerIndex: number } {
    if (csvRows.length === 0) return { headers: [], rows: [], headerIndex: -1 };

    let headerIndex = 0;
    let bestScore = -1;
    for (let i = 0; i < Math.min(csvRows.length, 30); i++) {
        const score = scoreHeaderRow(csvRows[i]);
        if (score > bestScore) {
            bestScore = score;
            headerIndex = i;
        }
    }

    return {
        headers: csvRows[headerIndex],
        rows: csvRows.slice(headerIndex + 1),
        headerIndex,
    };
}

function csvToReadableText(csvRows: string[][]): string {
    const table = getCsvTable(csvRows);
    if (table.headers.length === 0) return 'No data.';
    // Cap at 200 data rows to stay within Gemini context limits.
    return table.rows
        .slice(0, 200)
        .map(row => table.headers.map((h, i) => `${h}: ${row[i] ?? ''}`).join(', '))
        .join('\n');
}

interface ParsedTransaction {
    date: Date | null;
    merchant: string;
    amount: number;
    category: string;
    /** CSV only: the uncleaned description (+ the type column), which the Stash Score classifiers read. */
    raw?: string;
    /** Set only on the score's copy of a CSV row: a move between the user's own accounts. */
    transfer?: boolean;
}

function normalizeHeader(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function findColumn(headers: string[], patterns: RegExp[], exclusions: RegExp[] = []): number {
    return headers.findIndex((header) =>
        !exclusions.some((pattern) => pattern.test(header)) &&
        patterns.some((pattern) => pattern.test(header)),
    );
}

// parseTransactionDate / parseMoney moved to ../_shared/statementParsing.ts
// (pure + jest-tested). They are now FILE-AWARE: the decimal separator and the
// day/month order are detected once per statement and passed in, instead of
// each cell being guessed at in isolation. See that module's header for the two
// bugs this fixed.

function cleanMerchant(value: string): string {
    return value
        .replace(/\s+/g, ' ')
        .replace(/\b(?:card|payment|purchase|direct debit|dd|pos|visa|debit|standing order|faster payment|online)\b/gi, '')
        .replace(/\b\d{2,}\b/g, '')
        .trim()
        .slice(0, 60) || 'Unknown merchant';
}

function categorizeMerchant(merchant: string, amount: number): string {
    const m = merchant.toLowerCase();
    // No bare `pay`: it matched "PayPal refund" and every "... payment received" as salary.
    if (amount > 0 && /\b(salary|payroll|wage|wages|income|hmrc|benefit|universal credit|pension)\b/.test(m)) return 'Income';
    if (/\b(rent|mortgage|letting|landlord|estate agent)\b/.test(m)) return 'Housing';
    if (/\b(electric|electricity|gas|water|utility|utilities|council tax|broadband|internet|phone|mobile|o2|vodafone|ee|three|insurance|energy|tv licence)\b/.test(m)) return 'Bills';
    if (/\b(tesco|sainsbury|sainsburys|asda|aldi|lidl|morrisons|waitrose|coop|co-op|grocery|groceries|restaurant|cafe|coffee|starbucks|costa|pret|mcdonald|kfc|burger king|deliveroo|uber eats|just eat)\b/.test(m)) return 'Food';
    if (/\b(train|trainline|rail|tube|tfl|uber|bolt|bus|fuel|petrol|shell|bp|esso|parking|transport)\b/.test(m)) return 'Transport';
    if (/\b(boots|pharmacy|doctor|dentist|hospital|health|medical|optical|gym)\b/.test(m)) return 'Health';
    if (/\b(netflix|spotify|disney|prime video|amazon prime|apple\.com\/bill|icloud|youtube|now tv|sky|adobe|canva|microsoft|google storage|patreon|subscription)\b/.test(m)) return 'Subscriptions';
    if (/\b(amazon|ebay|etsy|argos|primark|zara|hm|h&m|asos|next|shop|shopping|store)\b/.test(m)) return 'Shopping';
    if (/\b(cinema|theatre|ticket|game|gaming|steam|playstation|xbox|entertainment|bar|pub|club)\b/.test(m)) return 'Entertainment';
    if (/\b(savings|isa|vanguard|trading|investment|invest|pension contribution)\b/.test(m)) return 'Savings';
    // The rules above are UK-only. The app's shared keyword rules (Nigerian
    // merchants too, word-bounded short tokens) get a say before 'Other'.
    return inferMerchantCategory(merchant) ?? 'Other';
}

/**
 * One parsed statement file: its rows plus the balance evidence needed to check
 * that we actually read ALL of them.
 */
interface ParsedStatementFile {
    transactions: ParsedTransaction[];
    /** Balance BEFORE the earliest row we read, or null when no balance column. */
    opening: number | null;
    /** Balance AFTER the latest row we read, or null. */
    closing: number | null;
    numberFormat: NumberFormat;
    dateOrder: DateOrder;
}

/** Distinct calendar months a date column covers when read under one order. */
function monthSpread(samples: string[], order: DateOrder): number {
    const months = new Set<string>();
    for (const sample of samples) {
        const date = parseTransactionDateWith(sample, order);
        if (date instanceof Date && !Number.isNaN(date.getTime())) {
            months.add(`${date.getFullYear()}-${date.getMonth()}`);
        }
    }
    return months.size;
}

/**
 * Final sanity check on the detected date order, for the case the file itself
 * could not settle (confidence 0).
 *
 * A short export is a statement period, not a year: ~40 rows do not span more
 * than a couple of months. When the chosen order smears such a file across
 * three or more months and the OTHER order lands it inside two, the other one
 * is right — the classic symptom of a single-month European export read
 * month-first (every "05/03, 07/03, 09/03" becomes May, July, September) or
 * vice versa. Only ever applied when no row in the file carried a component
 * > 12: that evidence is definitive and must never be overridden.
 */
function resolveDateOrder(samples: string[], detection: DateOrderDetection): DateOrder {
    const chosen = detection.order;
    if (detection.confidence > 0 || chosen === 'YMD') return chosen;
    if (samples.length === 0 || samples.length > 40) return chosen;
    const other: DateOrder = chosen === 'MDY' ? 'DMY' : 'MDY';
    const chosenMonths = monthSpread(samples, chosen);
    const otherMonths = monthSpread(samples, other);
    if (chosenMonths > 2 && otherMonths > 0 && otherMonths <= 2) {
        console.warn('[analyze-bank-statement] date order switched by month-spread guard', {
            from: chosen, to: other, rows: samples.length, chosenMonths, otherMonths,
        });
        return other;
    }
    return chosen;
}

/**
 * Parse one CSV/text statement.
 *
 * Number format and date order are detected ONCE from every amount/date cell in
 * this file and then applied to every row — a statement never mixes "1.234,56"
 * with "1,234.56", nor DD/MM with MM/DD, so a per-cell guess is strictly worse
 * than a per-file decision. `regionHint` only breaks ties the file itself
 * cannot (e.g. every amount is "12.50", every date is 01/02/2026).
 */
function parseTransactionsFromCsv(
    csvRows: string[][],
    regionHint: { decimal: '.' | ','; dateOrder: DateOrder } = { decimal: '.', dateOrder: 'DMY' },
): ParsedStatementFile {
    const empty: ParsedStatementFile = {
        transactions: [],
        opening: null,
        closing: null,
        numberFormat: DEFAULT_NUMBER_FORMAT,
        dateOrder: regionHint.dateOrder,
    };
    if (csvRows.length < 2) return empty;

    const table = getCsvTable(csvRows);
    const headers = table.headers.map(normalizeHeader);
    const dateIdx = findColumn(headers, [/^date$/, /\bdate\b/, /transaction date/, /posted date/, /booking date/, /completed date/, /started date/]);
    const descriptionIdx = findColumn(headers, [
        /description/,
        /merchant/,
        /payee/,
        /counter party/,
        /counterparty/,
        /^name$/,
        /details/,
        /narrative/,
        /memo/,
        /reference/,
        /particulars/,
    ]);
    const amountIdx = findColumn(
        headers,
        [/^amount$/, /^amount [a-z]{3}$/, /transaction amount/, /^value$/, /^local amount$/, /^paid amount$/, /foreign currency amount/],
        [/balance/, /^fee$/, /charge/],
    );
    const debitIdx = findColumn(headers, [/debit/, /withdrawal/, /money out/, /paid out/, /^out$/, /spent/], [/balance/]);
    const creditIdx = findColumn(headers, [/credit/, /deposit/, /money in/, /paid in/, /^in$/, /received/], [/balance/]);
    const typeIdx = findColumn(headers, [/type/, /direction/]);
    const balanceIdx = findColumn(headers, [/balance/]);

    // ── File-level format detection (money bugs (a) and (b)) ────────────────
    const moneyIndices = [amountIdx, debitIdx, creditIdx, balanceIdx].filter((idx) => idx >= 0);
    const moneySamples: string[] = [];
    const dateSamples: string[] = [];
    for (const row of table.rows) {
        for (const idx of moneyIndices) {
            const cell = row[idx];
            if (typeof cell === 'string' && cell.trim()) moneySamples.push(cell);
        }
        if (dateIdx >= 0) {
            const cell = row[dateIdx];
            if (typeof cell === 'string' && cell.trim()) dateSamples.push(cell);
        }
    }
    const numberFormat = detectNumberFormat(moneySamples, regionHint.decimal);
    const dateDetection = detectDateOrder(dateSamples, regionHint.dateOrder);
    const dateOrder = resolveDateOrder(dateSamples, dateDetection);
    const parseAmount = (value: unknown) => parseMoneyWith(value, numberFormat);

    const excludedDescriptionIndices = new Set(
        [dateIdx, amountIdx, debitIdx, creditIdx, typeIdx, balanceIdx].filter((idx) => idx >= 0),
    );

    // Signed or unsigned export, decided ONCE per file: any negative amount means the file
    // carries its own signs (Monzo, Starling), so the Type column must not flip a positive
    // credit ("Faster payment") into an outflow. Only an all-positive amount column is an
    // unsigned export whose Type words ("DEBIT", "Withdrawal") say which way the money went.
    const amountColumnIsSigned = amountIdx >= 0 && table.rows.some((row) => parseAmount(row[amountIdx]) < 0);

    const transactions: ParsedTransaction[] = [];
    /** Kept rows, in FILE order, with their running balance where present. */
    const ledger: { amount: number; balance: number | null; date: Date | null }[] = [];
    for (const row of table.rows) {
        const fallbackDescription = row.find((cell, index) =>
            !excludedDescriptionIndices.has(index) &&
            /[a-z]/i.test(String(cell)) &&
            !/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(String(cell).trim()),
        );
        const rawDescription = String(
            (descriptionIdx >= 0 ? row[descriptionIdx] : undefined) ??
            fallbackDescription ??
            'Unknown merchant',
        );
        const description = cleanMerchant(rawDescription);

        let amount = 0;
        const debit = debitIdx >= 0 ? Math.abs(parseAmount(row[debitIdx])) : 0;
        const credit = creditIdx >= 0 ? Math.abs(parseAmount(row[creditIdx])) : 0;
        if (credit > 0 || debit > 0) {
            amount = credit > 0 ? credit : -debit;
        } else if (amountIdx >= 0) {
            amount = parseAmount(row[amountIdx]);
            const type = typeIdx >= 0 ? String(row[typeIdx]).toLowerCase() : '';
            if (!amountColumnIsSigned && amount > 0 && /\b(debit|withdrawal|out|expense|payment)\b/.test(type)) {
                amount = -amount;
            }
        }

        if (!amount || !Number.isFinite(amount)) continue;

        const parsedDate = dateIdx >= 0 ? parseTransactionDateWith(row[dateIdx], dateOrder) : null;
        // A dashed-out / "n/a" / empty balance cell is UNKNOWN, never 0 — a
        // literal 0 here made openingClosingFrom() reconcile the file against
        // a balance the account never had.
        const balance = balanceIdx >= 0 ? parseBalanceCell(row[balanceIdx], numberFormat) : null;
        transactions.push({
            date: parsedDate,
            merchant: description,
            amount,
            category: categorizeMerchant(description, amount),
            // Uncleaned text + the type column ("Pot transfer"): cleanMerchant strips
            // "direct debit", "dd" and every 2+ digit run, which the score needs to see.
            raw: `${rawDescription} ${typeIdx >= 0 ? String(row[typeIdx] ?? '') : ''}`.trim(),
        });
        ledger.push({
            amount,
            balance: balance !== null && Number.isFinite(balance) ? balance : null,
            date: parsedDate,
        });
    }

    const { opening, closing } = openingClosingFrom(ledger);
    return { transactions, opening, closing, numberFormat, dateOrder };
}

/**
 * How many months of spending a set of rows represents: ELAPSED time from the
 * first to the last dated row, not the number of calendar months touched.
 *
 * The old distinct-calendar-month count divided a 15 Jan - 14 Feb export by 2
 * (it spans one month of spending, so every average came out half as large) and
 * a 60-day window by 3. Now months = (spanDays + 1) / 30.44, the average month
 * length, floored at 1 so a short window is never inflated into a per-month
 * figure bigger than what was spent. No dated rows = 1.
 *
 * The span is counted on Date.UTC of the LOCAL y/m/d, so the 26 Oct 2026 UK
 * clock change (a 25-hour day) cannot turn a whole number of days into a
 * fraction.
 */
function monthCountFor(transactions: ParsedTransaction[]): number {
    let first = Number.POSITIVE_INFINITY;
    let last = Number.NEGATIVE_INFINITY;
    for (const tx of transactions) {
        if (!tx.date) continue;
        const day = Date.UTC(tx.date.getFullYear(), tx.date.getMonth(), tx.date.getDate());
        if (!Number.isFinite(day)) continue;
        if (day < first) first = day;
        if (day > last) last = day;
    }
    if (!Number.isFinite(first) || !Number.isFinite(last)) return 1;
    const spanDays = Math.round((last - first) / 86_400_000);
    return Math.max(1, Math.round(((spanDays + 1) / 30.44) * 100) / 100);
}

/**
 * Earliest / latest transaction date as YYYY-MM-DD, or null when nothing in
 * the set carried a parseable date. Drives the client's coverage copy and the
 * provisional flag below — a window shorter than one billing cycle cannot
 * prove recurrence.
 */
function dateRangeFor(transactions: { date: Date | null }[]): { from: string; to: string } | null {
    const times = transactions
        .map((tx) => tx.date?.getTime())
        .filter((time): time is number => typeof time === 'number' && Number.isFinite(time));
    if (times.length === 0) return null;
    return {
        from: formatLocalDate(new Date(Math.min(...times))),
        to: formatLocalDate(new Date(Math.max(...times))),
    };
}

/** Days spanned by a date_range (same-day range = 0), or null if unparseable. */
function dateRangeSpanDays(range: { from: string; to: string } | null): number | null {
    if (!range) return null;
    const from = new Date(`${range.from}T12:00:00`).getTime();
    const to = new Date(`${range.to}T12:00:00`).getTime();
    if (Number.isNaN(from) || Number.isNaN(to)) return null;
    return Math.round((to - from) / 86_400_000);
}

// detectFrequency / cadence & amount-stability checks live in
// ../_shared/subscriptionDetection.ts (pure module, unit-tested by jest).

// Detect how many CONCURRENT subscriptions a merchant's charges represent — i.e.
// whether the user is paying for the same service more than once.
//
// The reliable signal is the number of DISTINCT billing days-of-month that
// recur, NOT the gap-based frequency: two monthly subs billed on the 5th and
// 20th sit ~15 days apart and look "biweekly" by gap, so a frequency gate
// misses them. A genuine weekly/biweekly sub instead DRIFTS across many
// days-of-month, so its distinct-day count grows far past its per-month count.
//
// Returns the duplicate count (>= 2) for the amount cluster with the most
// concurrent streams, or null when nothing looks duplicated.
function detectDuplicateCount(rows: { date: Date | null; amount: number }[]): number | null {
    // Group same-merchant charges by exact amount — duplicates share a price.
    const byAmount = new Map<string, Date[]>();
    for (const tx of rows) {
        if (!tx.date) continue;
        const key = Math.abs(tx.amount).toFixed(2);
        const list = byAmount.get(key) ?? [];
        list.push(tx.date);
        byAmount.set(key, list);
    }

    let best = 0;
    for (const dates of byAmount.values()) {
        if (dates.length < 2) continue;

        const months = new Set(dates.map((d) => `${d.getFullYear()}-${d.getMonth()}`));
        const monthSpan = months.size;
        const distinctDays = new Set(dates.map((d) => d.getDate())).size;
        const maxPerMonth = Math.max(
            ...[...months].map(
                (m) => dates.filter((d) => `${d.getFullYear()}-${d.getMonth()}` === m).length,
            ),
        );

        let streams: number;
        if (monthSpan >= 2) {
            // Across multiple months, concurrent monthly subs land on the same
            // fixed days every month (distinctDays ≈ charges-per-month). A
            // weekly/biweekly sub drifts, so distinctDays climbs well above that.
            streams = distinctDays <= maxPerMonth ? maxPerMonth : 1;
        } else {
            // Single-month statement: 2–3 identical charges most likely mean a
            // duplicate; 4+ identical charges in one month is a weekly sub.
            streams = maxPerMonth >= 2 && maxPerMonth <= 3 ? maxPerMonth : 1;
        }

        if (streams >= 2) best = Math.max(best, streams);
    }

    return best >= 2 ? best : null;
}

// Format a Date as YYYY-MM-DD using LOCAL components (not UTC). Bank
// statements are anchored in the user's locale, and using toISOString().split
// can shift a billing day across a date-line boundary.
function formatLocalDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// Compute the next occurrence of a recurring payment given the LAST observed
// transaction date and the cycle. Preserves the day of the month for monthly,
// the day-of-month for yearly, the weekday for weekly/biweekly. This is the
// helper that fixes the "every subscription bills on the 1st" bug — we roll
// the most recent observed date forward by exactly one cycle.
//
// Clamps to the last day of the month for short-month edge cases (Jan 31 →
// monthly → Feb 28 / 29).
function computeNextDueDate(lastDate: Date, cycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly'): Date {
    const next = new Date(lastDate);
    if (cycle === 'weekly') {
        next.setDate(next.getDate() + 7);
        return next;
    }
    if (cycle === 'biweekly') {
        next.setDate(next.getDate() + 14);
        return next;
    }
    if (cycle === 'yearly') {
        const desiredDay = lastDate.getDate();
        const targetMonth = lastDate.getMonth();
        const targetYear = lastDate.getFullYear() + 1;
        const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
        next.setFullYear(targetYear, targetMonth, Math.min(desiredDay, lastDayOfTargetMonth));
        return next;
    }
    // Monthly — same day next month, clamped to month length
    const desiredDay = lastDate.getDate();
    const lastMonth = lastDate.getMonth();
    const lastYear = lastDate.getFullYear();
    const targetMonth = (lastMonth + 1) % 12;
    const targetYear = lastMonth === 11 ? lastYear + 1 : lastYear;
    const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    next.setFullYear(targetYear, targetMonth, Math.min(desiredDay, lastDayOfTargetMonth));
    return next;
}

/**
 * What the user ACTUALLY spent, per canonical category, as a monthly average —
 * the input the Spending Score is computed from client-side.
 *
 * Not the same thing as suggested_budget, and that difference is the point: the
 * budget is a recommendation derived from income and capped to it, so scoring it
 * made the savings pillar read back the cap rather than the user's real surplus.
 * Sorted by category so ties in the client's ordering break the same way on
 * every run.
 */
function observedSpendingFor(transactions: ParsedTransaction[]): { category: string; monthly_average: number }[] {
    const months = monthCountFor(transactions);
    const totals: Record<string, number> = {};
    for (const tx of transactions) {
        if (tx.amount >= 0) continue;
        totals[tx.category] = (totals[tx.category] ?? 0) + Math.abs(tx.amount) / months;
    }
    return Object.entries(totals)
        .map(([category, total]) => ({ category, monthly_average: Math.round(total * 100) / 100 }))
        .filter((row) => row.monthly_average > 0)
        .sort((a, b) => a.category.localeCompare(b.category));
}

// ── Itemized transactions (Recent Activity backfill) ───────────────────────
// Additive response field: the individual statement lines, so the client can
// offer a balance-NEUTRAL backfill of the user's Recent Activity. Old clients
// ignore it. Rows are inserted with source='statement_import', which the DB
// balance/points triggers skip, so accuracy of `date` matters far more than
// completeness — a wrong date is a visibly wrong history.
interface ItemizedTransaction {
    /** YYYY-MM-DD, read from the statement row. */
    date: string;
    merchant: string;
    /** POSITIVE magnitude; direction lives in `type`. */
    amount: number;
    type: 'expense' | 'income';
    category: string;
}

// The app's category vocabulary (same list the prompt pins the model to, plus
// Income which categorizeMerchant emits for credits). Anything else is folded
// to Other so the client never renders a category it has no icon/colour for.
const ITEMIZED_CATEGORIES = new Set([
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping',
    'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Income', 'Other',
]);

const ITEMIZED_MAX_ROWS = 120;
const ITEMIZED_WINDOW_DAYS = 35;

// Sanity ceiling on a single statement line, in MAJOR currency units. A model
// that hallucinates a magnitude (or reads "1,234.56" as 123456) would otherwise
// land an absurd row in the user's real spending history and wreck budgets,
// runway and insights — every one of which sums `transactions` unfiltered. No
// consumer statement line a backfill should carry is above this; a genuine
// six-figure transfer is better dropped than silently poisoning the numbers.
const ITEMIZED_MAX_AMOUNT = 50_000;
// How far back a statement line may be dated. Anything older is either a
// mis-parsed year or not the "recent activity" this backfill is for.
const ITEMIZED_MAX_AGE_DAYS = 730; // ~24 months
// Grace for a statement line dated "tomorrow" purely because the exporter's
// timezone is ahead of the server's. Anything beyond this is fabricated.
const ITEMIZED_FUTURE_GRACE_DAYS = 1;

/**
 * Build the itemized list from REAL parsed CSV rows — most recent first,
 * limited to the last ITEMIZED_WINDOW_DAYS of the statement.
 *
 * The window is anchored on the statement's OWN newest date, not on today: a
 * statement exported three weeks ago must still yield its final ~35 days
 * rather than a near-empty list.
 */
function buildItemizedTransactions(transactions: ParsedTransaction[]): ItemizedTransaction[] {
    const dated = transactions.filter(
        (tx): tx is ParsedTransaction & { date: Date } =>
            !!tx.date && Number.isFinite(tx.amount) && tx.amount !== 0,
    );
    if (dated.length === 0) return [];

    const newest = Math.max(...dated.map((tx) => tx.date.getTime()));
    const cutoff = newest - ITEMIZED_WINDOW_DAYS * 86_400_000;

    return dated
        .filter((tx) => tx.date.getTime() >= cutoff)
        .sort((a, b) => b.date.getTime() - a.date.getTime())
        .slice(0, ITEMIZED_MAX_ROWS)
        .map((tx) => ({
            date: formatLocalDate(tx.date),
            merchant: tx.merchant,
            amount: Math.round(Math.abs(tx.amount) * 100) / 100,
            type: tx.amount > 0 ? ('income' as const) : ('expense' as const),
            category: ITEMIZED_CATEGORIES.has(tx.category) ? tx.category : 'Other',
        }));
}

/**
 * Normalise whatever the model returned for itemized_transactions. Anything
 * without a real YYYY-MM-DD date, a merchant and a non-zero amount is dropped
 * outright — a fabricated row lands in the user's spending history, so the bar
 * for keeping one is "the model read it off the statement", not "close enough".
 */
function sanitizeItemizedTransactions(raw: unknown): ItemizedTransaction[] {
    if (!Array.isArray(raw)) return [];

    // Implausible dates are rejected BEFORE the window is anchored. The window
    // anchors on the newest surviving row, so a single fabricated future date
    // (e.g. 2029-01-01 — it passes the regex and the Date check) would push the
    // cutoff years forward and discard every genuine row on the statement.
    const nowMs = Date.now();
    const newestAllowedMs = nowMs + ITEMIZED_FUTURE_GRACE_DAYS * 86_400_000;
    const oldestAllowedMs = nowMs - ITEMIZED_MAX_AGE_DAYS * 86_400_000;

    const rows: ItemizedTransaction[] = [];
    for (const entry of raw) {
        const record = entry as Record<string, unknown> | null;
        const date = String(record?.date ?? '').trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const dateMs = new Date(`${date}T12:00:00`).getTime();
        if (Number.isNaN(dateMs)) continue;
        if (dateMs > newestAllowedMs || dateMs < oldestAllowedMs) continue;

        const merchant = String(record?.merchant ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!merchant) continue;

        const amount = Math.abs(Number(record?.amount) || 0);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        // Ceiling check runs on the RAW magnitude, before rounding: sub-penny
        // precision is a formatting artefact worth rounding away, but a
        // magnitude above the ceiling is a misread and gets dropped outright.
        if (amount > ITEMIZED_MAX_AMOUNT) continue;

        const type = String(record?.type ?? 'expense') === 'income' ? 'income' as const : 'expense' as const;
        const rawCategory = String(record?.category ?? '').trim();
        const category = ITEMIZED_CATEGORIES.has(rawCategory)
            ? rawCategory
            : (type === 'income' ? 'Income' : 'Other');

        rows.push({ date, merchant, amount: Math.round(amount * 100) / 100, type, category });
    }

    // Most recent first (ISO dates sort lexicographically), then the same
    // window + cap the deterministic path applies.
    rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    if (rows.length === 0) return rows;
    // Anchor on the newest SURVIVING row, additionally capped at server-today so
    // an in-grace "tomorrow" row can't widen the window past the real present.
    const newest = Math.min(new Date(`${rows[0].date}T12:00:00`).getTime(), nowMs);
    const cutoff = newest - ITEMIZED_WINDOW_DAYS * 86_400_000;
    return rows
        .filter((row) => new Date(`${row.date}T12:00:00`).getTime() >= cutoff)
        .slice(0, ITEMIZED_MAX_ROWS);
}

/**
 * Turn raw extraction rows (["YYYY-MM-DD","Merchant",12.34,"e"|"i","Category"])
 * into the object rows sanitizeItemizedTransactions expects. Used for the
 * Recent Activity backfill when the extracted rows are NOT complete enough to
 * drive the maths (a cut-off read still yields real rows, just not all of them).
 */
function backfillObjectsFromRows(rows: unknown[][]): unknown[] {
    return rows
        .filter((row) => Array.isArray(row) && row.length >= 4)
        .map((row) => ({
            date: row[0],
            merchant: row[1],
            amount: row[2],
            type: String(row[3]) === 'i' ? 'income' : 'expense',
            category: row[4],
        }));
}

/**
 * The evidence behind a result, derived from the rows that were used for the
 * maths (never from the model): first / last dated row, the span in days, the
 * elapsed-time month count and the number of rows. All null/0 when there are
 * no dated rows.
 */
function coverageFromRows(rows: ParsedTransaction[]): {
    from: string | null;
    to: string | null;
    days: number | null;
    months: number;
    transaction_count: number;
} {
    const range = dateRangeFor(rows);
    const spanDays = dateRangeSpanDays(range);
    return {
        from: range?.from ?? null,
        to: range?.to ?? null,
        days: spanDays === null ? null : spanDays + 1,
        months: monthCountFor(rows),
        transaction_count: rows.length,
    };
}

/** Content-free log line for one balance check: the call label, the outcome and the gap in whole currency units. */
function balanceLogLine(check: { label: string; outcome: string; delta: number }): string {
    return `${check.label}:${check.outcome}:${Math.round(check.delta)}`;
}

// ── Stash Score v2 (docs/score/stash-score-v2-spec.md) ─────────────────────
// The score is pure maths over VERIFIED rows (stashScore.ts); the model never
// contributes a number. It rides on `analysis.score_v2` (so the result cache
// replays it) and is mirrored at the response's top level by withTopLevelScore.
// Old app builds ignore both and keep computing their v1 score.

/**
 * The balance walks the score may use, one per statement whose own balance verified:
 * a CSV file whose running-balance column reconciled with its rows, or an extraction
 * call whose rows matched its printed opening and closing balance. Each is walked
 * from its OWN opening balance; a file that does not verify is simply unknown.
 */
function balanceSegmentsFor(
    files: ParsedStatementFile[],
    flagged: ParsedTransaction[][],
    outcomes: ExtractionOutcome[],
    checks: { outcome: string }[],
): { opening: number; rows: MathRow[] }[] {
    const segments: { opening: number; rows: MathRow[] }[] = [];
    files.forEach((file, i) => {
        if (file.transactions.length === 0 || file.opening === null) return;
        if (reconcile(file.transactions, file.opening, file.closing).ok === true) {
            segments.push({ opening: file.opening, rows: flagged[i] ?? [] });
        }
    });
    return [...segments, ...extractedBalanceSegments(outcomes, checks, { todayMs: Date.now() })];
}

/** Never throws: a scoring bug must not fail the scan, it just yields no score. */
function stashScoreFor(args: {
    rows: MathRow[];
    segments: { opening: number; rows: MathRow[] }[];
    /** The statement's printed period (extraction only); the scorer ignores it unless it contains every row. */
    period?: { from: Date; to: Date } | null;
    subscriptions: unknown;
}): ScoreV2 {
    try {
        return computeScoreV2({
            rows: args.rows,
            rowsUsable: true,
            balanceSegments: args.segments,
            period: args.period ?? null,
            subscriptions: Array.isArray(args.subscriptions) ? args.subscriptions : [],
        });
    } catch (err) {
        console.warn('[analyze-bank-statement] stash score failed (non-fatal):', logSafeError(err));
        return noRowsScore();
    }
}

/**
 * Mirror analysis.score_v2 at the top level of a success body. jsonResponse
 * applies it to every body, so each return site (and the cache replay, which
 * stores only `analysis`) answers with `score_v2` without repeating it.
 */
function withTopLevelScore(body: unknown): unknown {
    const analysis = (body as { analysis?: { score_v2?: unknown } } | null | undefined)?.analysis;
    return analysis && typeof analysis === 'object' && analysis.score_v2
        ? { ...(body as Record<string, unknown>), score_v2: analysis.score_v2 }
        : body;
}

const BUCKET_FOR_CATEGORY: Record<string, 'needs' | 'wants' | 'savings'> = {
    Housing: 'needs',
    Bills: 'needs',
    Transport: 'needs',
    Health: 'needs',
    Food: 'needs',
    Shopping: 'wants',
    Entertainment: 'wants',
    Subscriptions: 'wants',
    Other: 'wants',
    Savings: 'savings',
};

/** True when every per-category figure is zero/absent — a failed model split. */
function budgetCategoriesAreEmpty(budget: any): boolean {
    for (const bucket of ['needs', 'wants', 'savings'] as const) {
        const categories = budget?.[bucket]?.categories ?? {};
        for (const value of Object.values(categories)) {
            if (Math.abs(Number(value) || 0) > 0) return false;
        }
    }
    // No categories at all is just as unusable as all-zero ones.
    return true;
}

/**
 * Rebuild a zeroed budget from what was actually spent.
 *
 * Observed 2026-07-26: the model returned bucket TOTALS (1100/660/440 against a
 * £2,200 income) with every category set to 0. Downstream that read as "spent
 * nothing, saved everything" and produced a confident 98 with "100% kept" —
 * a perfect-looking score computed from an empty object. Nothing validated it.
 *
 * This is derivation, not invention: the categories come from the statement's
 * own observed spending, bucketed the same way the deterministic path buckets
 * them, then scaled to income by the caller's existing rule.
 */
function budgetFromObservedSpending(observed: { category: string; monthly_average: number }[]) {
    const budget: Record<'needs' | 'wants' | 'savings', { total: number; categories: Record<string, number> }> = {
        needs: { total: 0, categories: {} },
        wants: { total: 0, categories: {} },
        savings: { total: 0, categories: {} },
    };
    for (const row of observed) {
        const amount = Math.round(Math.abs(Number(row?.monthly_average) || 0));
        if (!(amount > 0)) continue;
        const bucket = BUCKET_FOR_CATEGORY[row.category] ?? 'wants';
        budget[bucket].categories[row.category] = (budget[bucket].categories[row.category] ?? 0) + amount;
        budget[bucket].total += amount;
    }
    return budget;
}

/** Monthly equivalent of one recurring charge. A £120/yr sub is £10/mo. */
function monthlyEquivalent(amount: unknown, frequency: unknown): number {
    const value = Math.abs(Number(amount) || 0);
    if (!(value > 0)) return 0;
    switch (String(frequency ?? 'monthly')) {
        case 'weekly': return Math.round(value * (52 / 12) * 100) / 100;
        case 'biweekly': return Math.round(value * (26 / 12) * 100) / 100;
        case 'yearly': return Math.round((value / 12) * 100) / 100;
        default: return value;
    }
}

function buildDeterministicAnalysis(transactions: ParsedTransaction[], currencySymbol: string) {
    const monthCount = monthCountFor(transactions);
    const expenses = transactions.filter((tx) => tx.amount < 0);
    const income = transactions
        .filter((tx) => tx.amount > 0 && tx.category === 'Income')
        .reduce((sum, tx) => sum + tx.amount, 0) / monthCount;

    const categoryTotals: Record<string, number> = {};
    for (const tx of expenses) {
        categoryTotals[tx.category] = (categoryTotals[tx.category] ?? 0) + Math.abs(tx.amount) / monthCount;
    }

    // What the statement actually covered — feeds the client's coverage chip.
    const dateRange = dateRangeFor(transactions);

    const groups = new Map<string, ParsedTransaction[]>();
    for (const tx of expenses) {
        const key = cleanMerchant(tx.merchant).toLowerCase();
        const list = groups.get(key) ?? [];
        list.push(tx);
        groups.set(key, list);
    }

    const subscriptions = Array.from(groups.entries())
        .map(([name, rows]) => {
            const dates = rows.map((tx) => tx.date).filter(Boolean) as Date[];
            const avg = rows.reduce((sum, tx) => sum + Math.abs(tx.amount), 0) / rows.length;
            // Strict shared classifier: fixed price + regular cadence (with a
            // keyword tier for known brands and a membership-only rule for
            // discretionary merchants like Deliveroo). The statement category
            // gates housing, groceries/takeaway, transport, shopping and
            // savings (rent repeats to the penny every month), and a
            // discretionary brand only counts as its membership product.
            const classification = classifyRecurringMerchant(name, rows, rows[0]?.category ?? null);
            if (!classification.isSubscription) return null;
            const frequency = classification.frequency;
            // Compute the next due date by rolling the LATEST observed
            // statement date forward by one cycle. This preserves the actual
            // billing day-of-month rather than defaulting to the 1st.
            let nextDueDate: string | null = null;
            let lastTxDate: string | null = null;
            let billingDay: number | null = null;
            if (dates.length > 0) {
                const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
                const last = sorted[sorted.length - 1];
                nextDueDate = formatLocalDate(computeNextDueDate(last, frequency));
                lastTxDate = formatLocalDate(last);
                billingDay = last.getDate();
            }
            // Double-subscription detection for the deterministic/CSV path. The
            // Gemini sanitiser computes this too (further down) but never runs on
            // CSV imports, where same-merchant charges get averaged into ONE row
            // — so without this the client could never recover the duplicate.
            const duplicateCount = (frequency === 'weekly' || frequency === 'biweekly') ? null : detectDuplicateCount(rows);
            // This deterministic path only ever runs on pure CSV imports —
            // screenshots always divert to the Gemini path. CSV statements
            // keep their long-standing "detected = confirmed" behaviour, so
            // provisional is unconditionally false here (a typical one-month
            // export spans < 35 days and would otherwise flag every sub,
            // regressing the import flow that already shipped).
            const provisional = false;
            return {
                name: cleanMerchant(name).replace(/\b\w/g, (c) => c.toUpperCase()),
                amount: Math.round(avg * 100) / 100,
                frequency,
                next_due_date: nextDueDate,
                // last_transaction_date is consumed by the client to derive
                // billing_day; included even when next_due_date is set so the
                // client doesn't have to reverse-engineer it from the date.
                last_transaction_date: lastTxDate,
                // billing_day is the REAL day-of-month the merchant charges on.
                // Sent explicitly so the client can anchor the next-billing date
                // even on the PDF-only path where the date strings can be null.
                billing_day: billingDay,
                // duplicate_count >= 2 → same merchant charged that many times in
                // one month (collapsed into this averaged row). The client's
                // collectImportDuplicates folds it back into a duplicate warning.
                duplicate_count: duplicateCount,
                provisional,
            };
        })
        .filter((subscription): subscription is {
            name: string;
            amount: number;
            frequency: 'weekly' | 'biweekly' | 'monthly' | 'yearly';
            next_due_date: string | null;
            last_transaction_date: string | null;
            billing_day: number | null;
            duplicate_count: number | null;
            provisional: boolean;
        } => Boolean(subscription))
        .slice(0, 12);

    const bucketForCategory: Record<string, 'needs' | 'wants' | 'savings'> = {
        Housing: 'needs',
        Bills: 'needs',
        Transport: 'needs',
        Health: 'needs',
        Food: 'needs',
        Shopping: 'wants',
        Entertainment: 'wants',
        Subscriptions: 'wants',
        Other: 'wants',
        Savings: 'savings',
    };
    const suggestedBudget: Record<'needs' | 'wants' | 'savings', { total: number; categories: Record<string, number> }> = {
        needs: { total: 0, categories: {} },
        wants: { total: 0, categories: {} },
        savings: { total: 0, categories: {} },
    };

    for (const [category, total] of Object.entries(categoryTotals)) {
        const bucket = bucketForCategory[category] ?? 'wants';
        const rounded = Math.round(total);
        suggestedBudget[bucket].total += rounded;
        suggestedBudget[bucket].categories[category] = rounded;
    }

    if (income > 0) {
        const totalBudget = suggestedBudget.needs.total + suggestedBudget.wants.total + suggestedBudget.savings.total;
        if (totalBudget > income) {
            const scale = income / totalBudget;
            for (const bucket of ['needs', 'wants', 'savings'] as const) {
                suggestedBudget[bucket].total = Math.round(suggestedBudget[bucket].total * scale);
                for (const category of Object.keys(suggestedBudget[bucket].categories)) {
                    suggestedBudget[bucket].categories[category] = Math.round(suggestedBudget[bucket].categories[category] * scale);
                }
            }
        }
    }

    const topCategories = Object.entries(categoryTotals)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3);
    const monthlySpend = expenses.reduce((sum, tx) => sum + Math.abs(tx.amount), 0) / monthCount;
    const insights = topCategories.length > 0
        ? topCategories.map(([category, amount]) => `Your ${category.toLowerCase()} spending is about ${currencySymbol}${Math.round(amount).toLocaleString()} per month.`).slice(0, 3)
        : ['No clear spending pattern was detected yet.'];
    while (insights.length < 3) {
        insights.push(`Your estimated monthly spend is ${currencySymbol}${Math.round(monthlySpend).toLocaleString()}.`);
    }

    const warnings = topCategories.slice(0, 2).map(([category, amount]) =>
        `${category} is one of your highest spend areas at around ${currencySymbol}${Math.round(amount).toLocaleString()} per month.`,
    );
    while (warnings.length < 2) {
        warnings.push('Review uncategorised transactions so Stash AI can make sharper recommendations.');
    }

    return {
        subscriptions: subscriptions.map((sub) => ({
            ...sub,
            // Monthly equivalent, so the subscription-load pillar can't be
            // swung from full marks to zero by an annual plan read at its
            // annual price.
            monthly_amount: monthlyEquivalent(sub.amount, sub.frequency),
        })),
        suggested_budget: suggestedBudget,
        // What they actually spent — the score's real input.
        observed_spending: observedSpendingFor(transactions),
        // Individual lines for the client's Recent Activity backfill offer.
        // Derived from the parsed rows, so the dates are the statement's own.
        itemized_transactions: buildItemizedTransactions(transactions),
        monthly_income_estimate: Math.round(income),
        monthly_spend_estimate: Math.round(monthlySpend),
        // Evidence behind the number. Drives the confidence chip and the
        // provisional presentation; never the maths.
        months_covered: monthCount,
        transaction_count: transactions.length,
        // Earliest/latest dated transaction — null when no row carried a date.
        date_range: dateRange,
        insights,
        warnings,
    };
}

// ── Balance reconciliation ─────────────────────────────────────────────────
// Bug (c): balance columns were only ever used to FIND the header row. Nothing
// checked that the rows we read add up to the statement's own balance change,
// so a half-read file produced a confident analysis of half a month.

// The reconciliation VERDICT ships as the response's `reconciliation` field and
// the client renders a translated banner from it. Nothing is pushed into
// analysis.warnings any more: that warning was a hardcoded English sentence
// with a hardcoded currency symbol, landing untranslated in the middle of a
// list the model had just written in the user's own language.

/**
 * Reconcile every parsed file in one request. Openings and closings sum, so a
 * multi-file batch compares Σamounts against Σ(closing - opening) — but ONLY
 * when every file that produced rows carried a balance column. Otherwise the
 * comparison would weigh all the rows against some of the balances and invent
 * a mismatch, so the answer is honestly "unknown" (ok: null).
 */
function reconcileParsedFiles(
    files: ParsedStatementFile[],
    rows: { amount: number }[],
): ReconciliationResult {
    const filesWithRows = files.filter((file) => file.transactions.length > 0);
    const withBalances = filesWithRows.filter((file) => file.opening !== null && file.closing !== null);
    if (filesWithRows.length === 0 || withBalances.length !== filesWithRows.length) {
        return reconcile(rows, null, null);
    }
    const opening = withBalances.reduce((sum, file) => sum + (file.opening as number), 0);
    const closing = withBalances.reduce((sum, file) => sum + (file.closing as number), 0);
    return reconcile(rows, opening, closing);
}

/**
 * The statement's own closing balance, for the client's "is this your money
 * today?" offer. Balances are only offered when EVERY file that produced rows
 * carried a balance column (same honesty rule as reconcileParsedFiles).
 *
 * Deliberately NOT summed across files, unlike reconcileParsedFiles. The normal
 * multi-file upload is two months of the SAME account, so a sum would double
 * the student's money and offer it as today's balance. A closing balance is a
 * point in time, not a quantity: the newest file's closing balance IS the
 * account's balance, so we take the file whose latest transaction is the most
 * recent. Identical latest dates (or no dates at all) leave nothing to rank on,
 * so the first file wins — arbitrary, but never inflated.
 */
function closingBalanceFor(
    files: ParsedStatementFile[],
): { amount: number; date: string | null } | null {
    const filesWithRows = files.filter((file) => file.transactions.length > 0);
    const withBalances = filesWithRows.filter((file) => file.opening !== null && file.closing !== null);
    if (filesWithRows.length === 0 || withBalances.length !== filesWithRows.length) return null;

    /** Latest transaction timestamp in a file, or -Infinity when it has no dates. */
    const latestOf = (file: ParsedStatementFile): number => {
        const times = file.transactions
            .map((tx) => tx.date?.getTime())
            .filter((time): time is number => typeof time === 'number' && Number.isFinite(time));
        return times.length === 0 ? -Infinity : Math.max(...times);
    };

    let newest = withBalances[0];
    let newestAt = latestOf(newest);
    for (const file of withBalances.slice(1)) {
        const at = latestOf(file);
        // Strictly greater: a tie keeps the first file.
        if (at > newestAt) {
            newest = file;
            newestAt = at;
        }
    }

    const range = dateRangeFor(filesWithRows.flatMap((file) => file.transactions));
    return { amount: Math.round((newest.closing as number) * 100) / 100, date: range?.to ?? null };
}

// Check if content looks like binary (PDF, image, etc.) rather than text
function isBinaryContent(text: string): boolean {
    // PDF always starts with %PDF
    if (text.startsWith('%PDF')) return true;
    // Strip UTF-8 BOM if present so it doesn't count as non-printable
    const stripped = text.replace(/^﻿/, '');
    // Check for very high ratio of non-printable characters in first 500 chars.
    // Real TXT/CSV files from banks occasionally contain control chars (form
    // feeds, non-breaking spaces) so allow up to 30% before flagging as binary.
    const sample = stripped.substring(0, 500);
    let nonPrintable = 0;
    for (let i = 0; i < sample.length; i++) {
        const code = sample.charCodeAt(i);
        if (code < 32 && code !== 9 && code !== 10 && code !== 13 && code !== 12) nonPrintable++;
    }
    return nonPrintable > sample.length * 0.3;
}

// Attempt to repair a truncated or malformed JSON string produced by the model.
// Handles: unclosed strings, missing closing braces/brackets, trailing commas.
function repairTruncatedJson(str: string): string {
    let s = str.trim();
    // Remove trailing commas before ] or }
    s = s.replace(/,\s*([\]}])/g, '$1');

    // Walk the string to count open/close brackets and detect unclosed strings
    let inString = false;
    let escape = false;
    let openBraces = 0;
    let openBrackets = 0;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (escape) { escape = false; continue; }
        if (ch === '\\') { escape = true; continue; }
        if (ch === '"') { inString = !inString; continue; }
        if (inString) continue;
        if (ch === '{') openBraces++;
        else if (ch === '}') openBraces--;
        else if (ch === '[') openBrackets++;
        else if (ch === ']') openBrackets--;
    }
    // Close any unterminated string
    if (inString) s += '"';
    // Close trailing arrays/objects in roughly the right order
    while (openBrackets-- > 0) s += ']';
    while (openBraces-- > 0) s += '}';
    return s;
}

// ── Main Handler ───────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    // Set by the gate below once THIS request spent a free scan. Every exit
    // that ends without a usable analysis calls it (the 502, the outer catch,
    // an empty success); it runs at most once per request.
    let refundFreeScan: ((reason: string) => Promise<void>) | null = null;

    try {
        // ── 1. Authenticate caller ──────────────────────────────────────────
        const authHeader = req.headers.get('Authorization');
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        // Service client for trusted DB reads (bypasses RLS)
        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        let userId: string;
        // Anonymous sessions come from the pre-sign-up statement upload in
        // onboarding; they get the per-IP bucket below. Their free scan is
        // the same FREE_STATEMENT_SCANS as any account (see the gate).
        let isAnonymousUser = false;

        if (authHeader) {
            // Validate user JWT via the service client's auth.getUser(jwt)
            const jwt = authHeader.replace('Bearer ', '');
            const { data: { user }, error: authError } = await serviceClient.auth.getUser(jwt);
            if (authError || !user) {
                console.error('Auth failed:', authError?.message);
                return errorResponse(
                    req,
                    new FunctionHttpError(
                        401,
                        'Invalid or expired session. Please sign out and sign back in.',
                        'INVALID_SESSION',
                    ),
                );
            }
            userId = user.id;
            isAnonymousUser = user.is_anonymous === true;

            // Burst limit before any Gemini call. Pro removes the scan quota
            // entirely, so without this one subscriber can loop the
            // server-held provider key. Statement scans are large multi-page
            // vision calls, so the ceiling is deliberately low.
            const rateLimited = await assertUserRateLimit(
                serviceClient,
                userId,
                [
                    { bucket: 'ai:statement:min', limit: 6, windowSecs: 60 },
                    { bucket: 'ai:statement:hour', limit: 60, windowSecs: 3600 },
                    // Fair-use ceiling per rolling 30 days (see gemini-proxy).
                    { bucket: 'ai:statement:month', limit: 100, windowSecs: 30 * 24 * 3600 },
                ],
                getCorsHeaders(req),
            );
            if (rateLimited) return rateLimited;

            // Seven-day access pilot: an enforced member gets no free statement scan.
            if (!isAnonymousUser && await isCoreAccessEnforced(serviceClient, userId, reconcileProEntitlement)) {
                return accessRequiredResponse(getCorsHeaders(req));
            }

            // Anonymous sessions are minted per onboarding attempt, so a
            // per-uid bucket alone resets on every sign-in and the free-scan
            // cap below never accumulates. Add a per-IP bucket for anonymous
            // callers only — generous enough for a campus NAT (one onboarding
            // is 1-2 scans), tight enough that a sign-in loop cannot turn the
            // provider key into unbounded vision spend. Unknown IP → skip the
            // bucket rather than collapse every anonymous user into one. The
            // key is a salted hash of the address (an IPv6 address's /64) from
            // _shared/clientIp.ts, never the raw x-forwarded-for first hop,
            // which the caller controls and which would land in
            // edge_rate_limits as plain text.
            if (isAnonymousUser) {
                const clientIp = clientIpFrom(req.headers);
                if (clientIp) {
                    const ipLimited = await assertUserRateLimit(
                        serviceClient,
                        `anon-ip:${await hashIpForRateLimit(rateLimitKeyForIp(clientIp), await rateLimitIpSalt())}`,
                        [{ bucket: 'ai:statement:anon-ip:hour', limit: 20, windowSecs: 3600 }],
                        getCorsHeaders(req),
                    );
                    if (ipLimited) return ipLimited;
                }
            }
        } else {
            return errorResponse(
                req,
                new FunctionHttpError(401, 'Missing Authorization header.', 'MISSING_AUTH_HEADER'),
            );
        }

        // ── 2. Parse request body ────────────────────────────────────────────
        const body = await req.json();

        // Support both single file_text (legacy) and multiple file_texts array
        let fileTexts: string[] = [];
        if (body.file_texts && Array.isArray(body.file_texts)) {
            fileTexts = body.file_texts.filter((t: any) => typeof t === 'string' && t.length > 0).slice(0, 3);
        } else if (body.file_text && typeof body.file_text === 'string') {
            fileTexts = [body.file_text];
        }
        // PDF files sent as base64 strings for Gemini multimodal
        const filePdfs: string[] = Array.isArray(body.file_pdfs)
            ? body.file_pdfs.filter((p: any) => typeof p === 'string' && p.length > 0).slice(0, 3)
            : [];
        // Callers that never show the Recent Activity backfill (onboarding)
        // send include_itemized:false to skip the itemized-extraction Gemini
        // call entirely — the analysis call alone is several times faster.
        // Absent flag (old clients) keeps the field, as before.
        const wantItemized = body.include_itemized !== false;
        // Website money check: an ANONYMOUS caller (the stashai.co.uk visitor)
        // may send save_web_audit: true to have this function persist what it
        // parsed and answer with a short code (see webAuditPayload.ts). Real
        // accounts never create a row; for them the flag is ignored and the
        // response is unchanged. No Origin check: the origin header is
        // caller-set and adds nothing, and the row only ever holds our own
        // analysis.
        const wantWebAudit = isAnonymousUser && body.save_web_audit === true;
        // Phone screenshots of a banking app's transaction list, base64 with
        // their own mime type. Overlapping scrolls are expected — the prompt
        // tells the model to deduplicate rather than the client to crop.
        const fileImages: MediaPart[] = [];
        if (body.file_images !== undefined && body.file_images !== null) {
            if (!Array.isArray(body.file_images)) {
                return errorResponse(
                    req,
                    new FunctionHttpError(
                        400,
                        'file_images must be an array of { data, mimeType }.',
                        'INVALID_REQUEST',
                    ),
                );
            }
            // Cap first, validate second — an over-long array is trimmed, not
            // rejected, so a chatty client still gets an analysis.
            for (const entry of body.file_images.slice(0, MAX_IMAGES)) {
                const data = (entry as any)?.data;
                const mimeType = (entry as any)?.mimeType;
                if (typeof data !== 'string' || data.length === 0) {
                    return errorResponse(
                        req,
                        new FunctionHttpError(
                            400,
                            'Each file_images entry needs a non-empty base64 data string.',
                            'INVALID_REQUEST',
                        ),
                    );
                }
                if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIME.test(mimeType)) {
                    return errorResponse(
                        req,
                        new FunctionHttpError(
                            400,
                            'Unsupported screenshot format. Use JPEG, PNG, WebP or HEIC.',
                            'INVALID_REQUEST',
                        ),
                    );
                }
                fileImages.push({ data, mimeType });
            }
        }

        if (fileTexts.length === 0 && filePdfs.length === 0 && fileImages.length === 0) {
            return errorResponse(
                req,
                new FunctionHttpError(
                    400,
                    'Missing or invalid file_text(s), file_pdfs or file_images in request body',
                    'INVALID_REQUEST',
                ),
            );
        }

        // ── 2b. Validate file sizes ─────────────────────────────────────────
        for (let i = 0; i < fileTexts.length; i++) {
            if (fileTexts[i].length > MAX_FILE_SIZE) {
                return errorResponse(
                    req,
                    new FunctionHttpError(400, `File ${i + 1} exceeds the 10 MB size limit.`, 'FILE_TOO_LARGE'),
                );
            }
        }
        for (let i = 0; i < filePdfs.length; i++) {
            // Base64 is ~33% larger than the raw binary
            const estimatedBytes = filePdfs[i].length * 0.75;
            if (estimatedBytes > MAX_FILE_SIZE) {
                return errorResponse(
                    req,
                    new FunctionHttpError(400, `PDF ${i + 1} exceeds the 10 MB size limit.`, 'FILE_TOO_LARGE'),
                );
            }
        }
        let imagesTotalB64 = 0;
        for (let i = 0; i < fileImages.length; i++) {
            if (fileImages[i].data.length > MAX_IMAGE_B64_CHARS) {
                return errorResponse(
                    req,
                    new FunctionHttpError(400, `Screenshot ${i + 1} exceeds the 5 MB size limit.`, 'FILE_TOO_LARGE'),
                );
            }
            imagesTotalB64 += fileImages[i].data.length;
        }
        if (imagesTotalB64 > MAX_IMAGES_TOTAL_B64_CHARS) {
            return errorResponse(
                req,
                new FunctionHttpError(400, 'Screenshots are too large in total. Remove one or two and try again.', 'FILE_TOO_LARGE'),
            );
        }

        // ── 3. Check text files for binary/PDF content ───────────────────────
        for (let i = 0; i < fileTexts.length; i++) {
            if (isBinaryContent(fileTexts[i])) {
                return errorResponse(
                    req,
                    new FunctionHttpError(
                        400,
                        `File ${i + 1} appears to be binary. For PDFs, they are supported and will be analysed automatically.`,
                        'BINARY_FILE',
                    ),
                );
            }
        }

        // ── 4. Fetch user currency ──────────────────────────────────────────
        const { data: profile } = await serviceClient
            .from('profiles')
            .select('currency_symbol, region_code')
            .eq('id', userId)
            .single();

        const currencySymbol: string = profile?.currency_symbol || '£';
        // Region only ever breaks TIES the statement itself cannot settle —
        // a file that shows 31/01/2026 or 1.234,56 overrides it. Payload wins
        // over profile so a caller importing a foreign statement can say so.
        const regionCode: string = (typeof body.region_code === 'string' && body.region_code.trim())
            || (typeof body.regionCode === 'string' && body.regionCode.trim())
            || (typeof profile?.region_code === 'string' ? profile.region_code : '')
            || '';
        const regionAdvice = regionAdviceFor(regionCode);
        const regionHint = { decimal: regionAdvice.decimalSeparator, dateOrder: regionAdvice.dateOrder };
        // Localises the model's insights/warnings. Lazy + memoised — a
        // deterministic CSV run never issues the query.
        const getProfileLanguage = makeProfileLanguageGetter(serviceClient, userId);

        // ── 5. PARSE CSV / PLAIN TEXT (combine all text files) ──────────────
        const allReadableTexts: string[] = [];
        // Text that goes to the row-extraction call (6a): raw text the CSV
        // parser could not make rows of, and CSV-shaped text it read no row
        // from. A CSV we DID parse is never re-read by the model.
        const extractionTextBlocks: string[] = [];
        // True when that text was cut to fit (200-row / 8 000-char caps): the
        // extracted rows are then not the whole statement.
        let extractionTextTruncated = false;
        // Text files that did NOT parse into rows (any non-empty one, however
        // short). Each is an unread statement: it blocks the CSV fast path and
        // is always sent to the text extraction job, even when it is too short
        // to yield anything (the run then follows the normal incomplete rules).
        let unreadTextFiles = 0;
        const csvTransactions: ParsedTransaction[] = [];
        const parsedFiles: ParsedStatementFile[] = [];
        for (let i = 0; i < fileTexts.length; i++) {
            const text = fileTexts[i];
            const csvRows = parseCSV(text);
            if (csvRows.length >= 2) {
                const parsed = parseTransactionsFromCsv(csvRows, regionHint);
                csvTransactions.push(...parsed.transactions);
                parsedFiles.push(parsed);
                const readable = `--- Statement ${i + 1} ---\n${csvToReadableText(csvRows)}`;
                allReadableTexts.push(readable);
                if (parsed.transactions.length === 0) {
                    extractionTextBlocks.push(readable);
                    if (getCsvTable(csvRows).rows.length > 200) extractionTextTruncated = true;
                }
            } else {
                if (text.trim().length > 0) {
                    const raw = `--- Statement ${i + 1} (raw text) ---\n${text.trim().substring(0, 8000)}`;
                    unreadTextFiles++;
                    extractionTextBlocks.push(raw);
                    // Too short to be a statement: never a reason to run the main
                    // analysis on its own, but still an unread file (above).
                    if (text.trim().length > 50) allReadableTexts.push(raw);
                    if (text.trim().length > 8000) extractionTextTruncated = true;
                }
            }
        }

        // If no text content AND no PDFs AND no screenshots, bail
        if (allReadableTexts.length === 0 && filePdfs.length === 0 && fileImages.length === 0) {
            return errorResponse(
                req,
                new FunctionHttpError(
                    400,
                    'All files appear empty or contain no readable data.',
                    'EMPTY_FILE',
                ),
            );
        }
        const readableText = allReadableTexts.length > 0 ? allReadableTexts.join('\n\n') : '';
        // CSV rows for the MATHS: overlapping exports of one account (a Jan-Feb
        // file and a Feb-Mar file) must not count their shared rows twice.
        // Within one file nothing is ever dropped — two identical coffees are real.
        // Own-account moves (to a pot, savings, an ISA) are neither income nor spend:
        // the maths rows exclude them, while the score's copy keeps them (flagged) for
        // the saved-to-pots figure and the running balance. Reconciliation below still
        // uses every row, because the statement's own balance moves with them too.
        const csvScoreFiles: ParsedTransaction[][] = parsedFiles.map((file) =>
            file.transactions.map((tx) => ({
                ...tx,
                transfer: isOwnAccountTransferText(tx.raw ?? tx.merchant, tx.amount),
            })),
        );
        // Overlap detection runs on ALL rows; the transfers are dropped AFTER the dedupe.
        const csvDeduped = dedupeFlaggedFiles(csvScoreFiles, cleanMerchant);
        const csvRowsDeduped: ParsedTransaction[] = csvDeduped.math;
        // When this analysis was made. A result-cache hit returns the ORIGINAL
        // timestamp, so the client can show "analysed on …" for a replay.
        const analyzedAt = new Date().toISOString();

        // Do the rows we read add up to the statement's own balance change?
        // null for PDF/screenshot runs — there are no parsed rows to check.
        // Reconciles the UNDEDUPED rows: an overlapping pair of exports carries
        // the overlap in both files' balances too, so the two stay comparable.
        const reconciliation: ReconciliationResult | null = csvTransactions.length > 0
            ? reconcileParsedFiles(parsedFiles, csvTransactions)
            : null;
        // Top-level on the response (not inside `analysis`): the deterministic
        // parser owns it, the model never sees it. Null on PDF/screenshot runs.
        const closingBalance = csvTransactions.length > 0 ? closingBalanceFor(parsedFiles) : null;
        // Nothing in the parser detects a bank or export format by name, so
        // this is honestly null rather than guessed. See closingBalanceFor.
        const bankName: string | null = null;
        // The web_audit response field, for the three success returns below. Empty
        // unless wantWebAudit, so every other caller's response is byte-for-byte
        // what it was. maybeSaveWebAudit never throws and never fails the scan:
        // null = not saved (the score still shows, the app handoff does not). It
        // is called only with an analysis that is being returned as a success, and
        // it re-checks isUsableStatementAnalysis itself, so nothing the refund path
        // disowns is ever persisted.
        const webAuditField = async (
            analysisToSave: unknown,
        ): Promise<{ web_audit?: SavedWebAudit | null }> =>
            wantWebAudit
                ? {
                    web_audit: await maybeSaveWebAudit({
                        serviceClient,
                        userId,
                        isAnonymousUser,
                        flag: body.save_web_audit,
                        analysis: analysisToSave,
                        closingBalance,
                        reconciliation,
                        regionCode,
                    }),
                }
                : {};

        if (reconciliation && reconciliation.ok === false) {
            // deltaPct only: net / expectedNet / delta are statement amounts.
            console.warn('[analyze-bank-statement] balance reconciliation FAILED', {
                deltaPct: reconciliation.deltaPct,
            });
        }

        // ── 1a. Result cache: same files, same answer ───────────────────────
        // A scanned PDF is a sampled model read, so the same upload twice used
        // to give two different budgets. A successful extracted-rows analysis is
        // stored per (user, content hash) and replayed here: no second Gemini
        // call and no second free scan. Lookup runs after validation and BEFORE
        // the gate below on purpose — a replay costs nothing and the user already
        // earned this exact answer. Anonymous callers and the website money
        // check (save_web_audit) never use it. Best-effort: a missing table or
        // any error is a miss, logged content-free.
        let statementCacheId: string | null = null;
        if (!isAnonymousUser && !wantWebAudit && (filePdfs.length > 0 || fileImages.length > 0)) {
            try {
                statementCacheId = await statementCacheKey({
                    region: regionCode,
                    language: (await getProfileLanguage()) ?? '',
                    includeItemized: wantItemized,
                    context: `currency:${currencySymbol}`,
                    files: [
                        ...fileTexts.map((payload) => ({ kind: 'text', payload })),
                        ...filePdfs.map((payload) => ({ kind: 'pdf', payload })),
                        ...fileImages.map((image) => ({ kind: `image:${image.mimeType}`, payload: image.data })),
                    ],
                });
            } catch (cacheKeyErr) {
                console.warn('[analyze-bank-statement] statement cache key failed:', logSafeError(cacheKeyErr));
            }
            if (statementCacheId) {
                const hit = await lookupStatementCache(serviceClient, userId, statementCacheId);
                if (hit) {
                    console.log('[analyze-bank-statement] served from statement cache');
                    return jsonResponse({ ...hit, cached: true }, 200, req);
                }
            }
        }

        // ── 1b. Gate: bank-statement analysis is a Pro-only feature, after a
        // lifetime allowance of free scans ───────────────────────────────────
        // Client UI already gates this, but the anon key is extractable from
        // release builds so we verify server-side too — otherwise anyone with
        // a valid session could bypass the paywall and burn Gemini quota.
        //
        // Free scans (decision 2026-09-28, after the all-Pro promo): every
        // user id gets FREE_STATEMENT_SCANS (= 1) analyses, lifetime, at any
        // point. The onboarding scan runs on an ANONYMOUS id, so a user who
        // scanned during onboarding still gets one on the account they create
        // afterwards; a user who skipped it has one. The SQL get_free_tries()
        // mirrors the same 1 — keep them in lockstep.
        //
        // The counter is a service-role-only profiles column (no client
        // grant), incremented AFTER request validation (malformed/oversized
        // uploads never spend a slot) but BEFORE the Gemini call. With a
        // single try, a scan that ends without a usable analysis (provider
        // error, unparseable response, nothing read, any throw) is REFUNDED —
        // bounded by FREE_SCAN_REFUND_BOUND (5 refunds / 30 days per id) so a
        // looping client cannot turn refunds into free Gemini calls. Over the
        // bound, or if the limiter errors, the scan stays spent.
        // Once the counter reaches the cap the Pro gate applies for good.
        //
        // ORDER MATTERS: the Pro check runs FIRST. Pro scans must never touch
        // the free counter — otherwise a Pro user's first scan would silently
        // spend the lifetime allowance, and if they later churn they'd arrive
        // at the paywall with the free tier already consumed. The counter is
        // reserved for scans that only the free allowance permits.
        //
        // reconcileProEntitlement is the shared gate: it trusts profiles.is_pro
        // (written by revenuecat-webhook / cron) and, when that
        // is still false, confirms directly against RevenueCat and backfills —
        // so an entitled trial user whose INITIAL_PURCHASE webhook hasn't landed
        // yet isn't wrongly rejected.
        let usedFreeOnboardingScan = false;
        if (!(await reconcileProEntitlement(serviceClient, userId))) {
            const { data: prof } = await serviceClient
                .from('profiles')
                .select('onboarding_scan_count')
                .eq('id', userId)
                .single();
            const scansUsed = Number(prof?.onboarding_scan_count ?? 0);
            if (prof && scansUsed < FREE_STATEMENT_SCANS) {
                // Compare-and-swap increment: the .eq on the read value makes
                // concurrent requests race for the same slot — exactly one wins,
                // losers fall through to the Pro gate. Plain read-then-write
                // would let parallel calls over-grant beyond the cap. (If the
                // counter migration hasn't landed, the SELECT above errors →
                // prof is null → fail-closed to the Pro gate, so deploy order
                // is migration first, function second.)
                const { data: bumped, error: countErr } = await serviceClient
                    .from('profiles')
                    .update({ onboarding_scan_count: scansUsed + 1 })
                    .eq('id', userId)
                    .eq('onboarding_scan_count', scansUsed)
                    .select('id');
                if (countErr) {
                    console.warn('[analyze-bank-statement] onboarding_scan_count CAS failed:', countErr.message);
                }
                usedFreeOnboardingScan = !!bumped && bumped.length > 0;
                if (usedFreeOnboardingScan) {
                    const spentCount = scansUsed + 1;
                    refundFreeScan = async (reason: string) => {
                        refundFreeScan = null;
                        await refundFreeStatementScan(serviceClient, userId, spentCount, reason);
                    };
                }
            }
            if (!usedFreeOnboardingScan) {
                return errorResponse(
                    req,
                    new FunctionHttpError(402, 'Pro subscription required', 'PRO_REQUIRED'),
                );
            }
        }

        // CSV exports should not depend on an AI provider response at all. If
        // we can parse transaction rows locally, return a deterministic
        // analysis immediately and reserve Gemini for PDFs / unreadable text.
        // A usable analysis: a free scan spent on it stays spent.
        // Only when NOTHING else was uploaded: a text file the CSV parser could
        // not read (extractionTextBlocks) is an unread statement, and a CSV-only
        // budget would silently ignore it. Those uploads go to Gemini below,
        // where the text extraction job covers the unread file.
        if (
            filePdfs.length === 0 && fileImages.length === 0 &&
            extractionTextBlocks.length === 0 && unreadTextFiles === 0 && csvTransactions.length > 0
        ) {
            console.log('[analyze-bank-statement] using deterministic CSV analysis', {
                fileCount: fileTexts.length,
                transactionCount: csvRowsDeduped.length,
            });
            const csvBuilt = buildDeterministicAnalysis(csvRowsDeduped, currencySymbol);
            const csvAnalysis = {
                ...csvBuilt,
                rows_source: 'parsed' as const,
                coverage: { ...coverageFromRows(csvRowsDeduped), verified: false },
                score_v2: stashScoreFor({
                    rows: csvDeduped.all,
                    segments: balanceSegmentsFor(parsedFiles, csvScoreFiles, [], []),
                    subscriptions: csvBuilt.subscriptions,
                }),
            };
            return jsonResponse({
                success: true,
                analysis: csvAnalysis,
                reconciliation,
                closing_balance: closingBalance,
                bank_name: bankName,
                message: `Parsed ${csvRowsDeduped.length} transaction(s) from CSV.`,
                deterministic: true,
                cached: false,
                analyzed_at: analyzedAt,
                ...(await webAuditField(csvAnalysis)),
            }, 200, req);
        }

        // ── 6. GEMINI AI ANALYSIS ────────────────────────────────────────────
        // Per-day AI ceiling (userRateLimit.ts), charged only here, where a
        // model call is certain: cache hits and the CSV fast path returned
        // above and never count. A free scan spent above is given back.
        const statementDayWindow = dailyAiCapWindow(STATEMENT_ACTION);
        if (statementDayWindow) {
            const dayLimited = await assertUserRateLimit(serviceClient, userId, [statementDayWindow], getCorsHeaders(req));
            if (dayLimited) {
                await refundFreeScan?.('daily_ai_cap');
                return dayLimited;
            }
        }
        const fileCount = fileTexts.length + filePdfs.length + fileImages.length;
        // Everything that rides Gemini's inline multimodal path, in a stable
        // order: statement PDFs first, then screenshots.
        const geminiMedia: MediaPart[] = [
            ...filePdfs.map((data) => ({ data, mimeType: 'application/pdf' })),
            ...fileImages,
        ];
        // Screenshot-specific reading rules. Only appended when images are
        // present — every extra line costs output-budget headroom.
        const screenshotGuidance = fileImages.length > 0
            ? `\nThe attached image(s) are PHONE SCREENSHOTS of a banking app's transaction list. Read them by these rules:
- Screenshots may OVERLAP (the same scroll captured twice). DEDUPLICATE: the same date + merchant + amount appearing in more than one screenshot is ONE transaction, count it once.
- Ignore running-balance columns, "Pending" section headers, account balance headers and UI chrome (tabs, search bars, buttons).
- Extract settled transaction rows only — unless a row is clearly a real pending card transaction, in which case include it with the date shown.
- A date shown without a year is the MOST RECENT occurrence of that date.`
            : '';
        // The deterministic CSV path detects separator and date order from the
        // file itself; the PDF/screenshot path has no such evidence, and the
        // model happily reads "1.234,56" as £1.23 or 05/03 as 3 May. Give it
        // the region's conventions as a PRIOR, not a rule — the document still
        // wins when it plainly says otherwise.
        const regionConventionsLine = `Amounts in this statement most likely use '${regionAdvice.decimalSeparator}' as the decimal separator and dates are ${regionAdvice.dateOrder}; only deviate if the document itself clearly shows otherwise.`;
        // Server date. Both prompts state it so the model never dates a row in the
        // future (a "5/10" read as 10 May on 5 Oct was a real misread).
        const todayIso = new Date().toISOString().slice(0, 10);
        const prompt = `You are an expert financial analyst. Analyze ${fileCount > 1 ? `these ${fileCount} bank statements` : 'this bank statement'} and provide a deeply personalised financial analysis.

TASKS:
1. **Recurring Subscriptions**: Find the genuine recurring payments (Netflix, Spotify, gym, insurance, SaaS tools, phone bills, etc.).
   WHAT COUNTS: a subscription is a FIXED price charged automatically on a REGULAR cycle — the same amount, roughly the same day each week/month/year.
   WHAT DOES NOT COUNT — repeated spending at the same merchant is NOT a subscription:
   - Multiple food-delivery orders (Deliveroo, Uber Eats, Just Eat), rides (Uber, Bolt), coffee shops, restaurants, supermarket shops or retail purchases are one-off purchases even when they happen every week — the amounts vary and there is no fixed billing date. NEVER return these as subscriptions.
   - Only include such a merchant when the charge is clearly its membership product (e.g. "Deliveroo Plus", "Uber One", "Amazon Prime"): an identical amount on a consistent cycle.
   - If a merchant's charges differ by more than ~10% from one occurrence to the next, or the gaps between charges are irregular, it is NOT a subscription.
   For each genuine subscription, return:
   - name (string)
   - amount (number, monthly equivalent)
   - frequency ("monthly" | "yearly" | "weekly")
   - last_transaction_date: the EXACT calendar date (YYYY-MM-DD) of the most recent occurrence in the statement(s). Read it from the actual transaction row — DO NOT guess, DO NOT default to the 1st of the month.
   - next_due_date: the projected NEXT charge date (YYYY-MM-DD), computed by rolling last_transaction_date forward by one cycle (monthly = same day next month, yearly = same day next year, weekly = +7 days). PRESERVE the original day-of-month — if the user is billed on the 15th, the next_due_date must also fall on the 15th.
   - billing_day: the day-of-month the merchant charges on (1-31), taken from last_transaction_date. For a charge on the 15th, billing_day is 15.
   - duplicate_count: if you see the SAME service charged more than once for the same amount within a single month (e.g. two separate Netflix charges of the same price in one month — the user is paying for it twice), set this to how many concurrent copies there are (2, 3, …). Otherwise omit it or set null. Do NOT set it for a normal weekly subscription that simply bills several times a month.

2. **Observed spending** (observed_spending) — THE MOST IMPORTANT FIELD.
   What they ACTUALLY spent, as an average per month, per category, read from
   the statement rows. This is a measurement, not a recommendation: do NOT scale
   it to income, do NOT apply 50/30/20 to it, do NOT cap it.
   - Every category with any spend at all MUST appear with a monthly_average
     greater than 0. A category list of all zeroes is a FAILED response.
   - The values must add up to roughly monthly_spend_estimate.
   - Use the same category names as below, one row per category.

3. **Spending Breakdown** (suggested_budget) using 50/30/20 — this one IS a
   recommendation derived from monthly_income_estimate:
   - Needs (50%): Housing, Bills, Food (groceries), Transport, Health
   - Wants (30%): Food (dining out), Entertainment, Shopping
   - Savings (20%): Savings (includes investments, emergency fund, extra debt payments)
   - Its per-category figures must also be real numbers, never all zeroes.

4. **Personalised Insights**: Return exactly 3 specific, actionable insights based on THEIR actual spending patterns. Keep each insight to one sentence. Be direct, mention real amounts and categories you see. Examples: "You spent ${currencySymbol}X on coffee this month — that's ${currencySymbol}Y/year", "Your dining spend is 40% above average for your income bracket".

5. **Spending Warnings**: Return exactly 2 concise warnings about overspending or easy cutbacks. Keep each warning to one sentence and do not use markdown formatting.

6. **Statement coverage** — the evidence behind the analysis, read from the statement(s), never guessed:
   - months_covered: how many months the transaction rows actually span, from earliest to latest transaction date across all statements. Use a decimal for partial months (a 3-week statement is ~0.75) — NEVER round a partial month up to 1.
   - transaction_count: the total number of individual transaction rows across all statements (integer).
   - account_count: how many distinct bank accounts the statements cover (integer — multiple statements for the same account count as 1).

IMPORTANT BUDGET RULE: The total suggested_budget (needs + wants + savings) must NEVER exceed the monthly_income_estimate.
- monthly_income_estimate should ONLY include regular recurring income (salary, wages, benefits) — NOT one-off deposits, transfers from other accounts, refunds, or irregular lump sums.
- If actual spending exceeds income, scale down each bucket proportionally so the total equals the income.
- Apply the 50/30/20 rule relative to the estimated monthly income, not relative to actual spending.

CRITICAL DATE RULE: For every subscription you MUST set last_transaction_date and next_due_date based on the REAL transaction dates you read in the statement. Never set them all to the same value. Never default to the 1st of the month. If a subscription's most recent transaction is dated 2026-03-15, its next_due_date for a monthly cycle is 2026-04-15 — not 2026-04-01.

Use ${currencySymbol} as the currency symbol. Average figures across all statements if multiple provided.
${regionConventionsLine}
Today is ${todayIso}; statement rows are never dated after today.
${filePdfs.length > 0 ? `\nThe bank statement PDF(s) are attached as inline data — read the transaction rows directly from them.` : ''}${screenshotGuidance}
${readableText ? `\nTRANSACTION DATA (text/CSV):\n${readableText}` : ''}

Use ONLY these category names: Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Other. Do not invent other category names.

RESPOND IN VALID JSON ONLY. No markdown, no code fences, no explanatory text. Keep the response compact. Exact structure:
{
  "subscriptions": [
    { "name": "Netflix", "amount": 15.99, "frequency": "monthly", "last_transaction_date": "2026-03-15", "next_due_date": "2026-04-15", "billing_day": 15 }
  ],
  "observed_spending": [
    { "category": "Housing", "monthly_average": 950.00 },
    { "category": "Food", "monthly_average": 412.30 }
  ],
  "suggested_budget": {
    "needs":   { "total": 0, "categories": { "Housing": 0, "Bills": 0, "Food": 0, "Transport": 0 } },
    "wants":   { "total": 0, "categories": { "Food": 0, "Entertainment": 0, "Shopping": 0 } },
    "savings": { "total": 0, "categories": { "Savings": 0 } }
  },
  "monthly_income_estimate": 0,
  "monthly_spend_estimate": 0,
  "months_covered": 1.0,
  "transaction_count": 0,
  "account_count": 1,
  "insights": [
    "Specific insight with real amounts from their data"
  ],
  "warnings": [
    "Specific warning about reckless spending area"
  ]
}${languageDirective(await getProfileLanguage())}`;

        // ── 6a. Row extraction (one call per file or PDF page range, in parallel with the analysis) ──
        // The budget is computed from these rows IN CODE (buildDeterministicAnalysis,
        // the same builder the CSV path uses); the model only reads rows here and
        // writes prose in the analysis call. One call per PDF, one for all
        // screenshots together (they overlap), one for unparsed raw text — each
        // gets only its own media (a long PDF is cut into page ranges, see
        // pdfChunks.ts, and merged back into one outcome), so no single call carries a whole upload's
        // worth of rows and runs into the output cap (the old shared itemised call
        // hit MAX_TOKENS at 8 182 tokens on every 3-statement run).
        const wholePdfJob = (data: string, index: number): ExtractionJob => ({
            label: `pdf:${index + 1}`,
            subject: 'this bank statement',
            media: [{ data, mimeType: 'application/pdf' }],
            hasPdf: true,
            screenshots: false,
            text: '',
            inputTruncated: false,
        });
        /**
         * One job per PDF, or several page-range jobs for a long one. A PDF over
         * ~5 pages is cut into ranges so each call stays inside its output
         * budget (pdfChunks.ts); anything that cannot be cut (encrypted, too big,
         * unreadable, or STATEMENT_PDF_CHUNKING=off) is read whole, as before.
         * Never throws.
         */
        const buildPdfExtractionJobs = async (): Promise<ExtractionJob[]> => {
            if (filePdfs.length === 0) return [];
            if (Deno.env.get('STATEMENT_PDF_CHUNKING') === 'off') return filePdfs.map(wholePdfJob);
            const startedAt = Date.now();
            const jobs: ExtractionJob[] = [];
            let chunkedPdfs = 0;
            try {
                for (let i = 0; i < filePdfs.length; i++) {
                    const opened = await openPdfForSplit(PDFDocument, filePdfs[i]);
                    const ranges = opened ? planOnePdf(opened.pageCount, filePdfs.length) : [];
                    const parts = opened && ranges.length > 0 ? await opened.split(ranges) : null;
                    if (!opened || !parts) {
                        jobs.push(wholePdfJob(filePdfs[i], i));
                        continue;
                    }
                    chunkedPdfs += 1;
                    parts.forEach((data, k) => {
                        jobs.push({
                            label: `pdf:${i + 1}.${k + 1}`,
                            group: `pdf:${i + 1}`,
                            subject: chunkSubject(ranges[k], opened.pageCount),
                            pagesNote: chunkPagesNote(ranges[k], opened.pageCount),
                            media: [{ data, mimeType: 'application/pdf' }],
                            hasPdf: true,
                            screenshots: false,
                            text: '',
                            inputTruncated: false,
                        });
                    });
                }
            } catch (err) {
                console.warn('[analyze-bank-statement] pdf chunking failed (non-fatal), reading whole:', logSafeError(err));
                return filePdfs.map(wholePdfJob);
            }
            // Content-free: counts and timing only.
            console.log('[analyze-bank-statement] pdf chunking', {
                pdfs: filePdfs.length,
                chunkedPdfs,
                calls: jobs.length,
                ms: Date.now() - startedAt,
            });
            return jobs;
        };
        const buildExtractionJobs = async (): Promise<ExtractionJob[]> => {
            const jobs = await buildPdfExtractionJobs();
            if (fileImages.length > 0) {
                jobs.push({
                    label: 'screenshots',
                    subject: fileImages.length > 1
                        ? `these ${fileImages.length} phone screenshots of a banking app's transaction list`
                        : "this phone screenshot of a banking app's transaction list",
                    media: fileImages,
                    hasPdf: false,
                    screenshots: true,
                    text: '',
                    inputTruncated: false,
                });
            }
            if (extractionTextBlocks.length > 0) {
                jobs.push({
                    label: 'text',
                    subject: 'this bank statement text',
                    media: [],
                    hasPdf: false,
                    screenshots: false,
                    text: extractionTextBlocks.join('\n\n'),
                    inputTruncated: extractionTextTruncated,
                });
            }
            return jobs;
        };
        const runExtraction = async (job: ExtractionJob): Promise<ExtractionOutcome> => {
            const extractionPrompt = buildExtractionPrompt({
                todayIso,
                regionConventionsLine,
                subject: job.subject,
                hasPdf: job.hasPdf,
                screenshotGuidance: job.screenshots ? screenshotGuidance : '',
                text: job.text,
                pagesNote: job.pagesNote,
            });
            try {
                const result = await callGemini(extractionPrompt, job.media, EXTRACTION_MAX_OUTPUT_TOKENS, {
                    serviceClient,
                    userId,
                    action: 'statement_itemized',
                });
                const read = salvageExtractionRows(result.text);
                return {
                    label: job.label,
                    ok: true,
                    finishReason: result.finishReason,
                    strictJson: read.complete,
                    rawRows: read.rows,
                    inputTruncated: job.inputTruncated,
                    openingBalance: read.openingBalance,
                    closingBalance: read.closingBalance,
                    periodStart: read.periodStart ?? null,
                    periodEnd: read.periodEnd ?? null,
                };
            } catch (err) {
                // Non-fatal: the analysis still returns, on the model's own figures.
                console.warn('[analyze-bank-statement] row extraction failed (non-fatal):', job.label, logSafeError(err));
                return { label: job.label, ok: false, finishReason: null, strictJson: false, rawRows: [], inputTruncated: job.inputTruncated };
            }
        };

        // Pass PDFs/screenshots as multimodal inline data; text content is embedded in the prompt
        console.log('[analyze-bank-statement] pre-call sizes', {
            fileCount,
            promptChars: prompt.length,
            readableTextChars: readableText.length,
            pdfCount: filePdfs.length,
            imageCount: fileImages.length,
            mediaByteCount: geminiMedia.reduce((a, m) => a + Math.floor(m.data.length * 0.75), 0),
        });
        let rawResponse: string;
        // Never rejects (runExtraction catches), so an analysis failure that
        // throws before this is awaited cannot leave an unhandled rejection.
        // Building the jobs (cutting long PDFs) runs inside this promise, so it
        // overlaps the analysis call instead of delaying it. The chunks of one
        // PDF merge back into ONE outcome before anything downstream sees them.
        const extractionPromise: Promise<ExtractionOutcome[]> = buildExtractionJobs().then(async (jobs) => {
            const outcomes = await Promise.all(jobs.map(runExtraction));
            return mergeChunkedOutcomes(jobs, outcomes);
        });
        /**
         * Last resort when the main analysis call (or its simplified retry)
         * fails: if the parallel per-file extraction produced a COMPLETE row set,
         * the whole analysis is computed from those rows by the deterministic
         * builder, exactly as on the success path. Returns null (caller keeps
         * its CSV-only fallback / error) when the read is incomplete. Awaiting
         * extractionPromise cannot throw (runExtraction catches per job).
         * Never called for RATE_LIMIT. A usable result is a success, so the
         * free scan is not refunded; an unusable one refunds like the normal
         * path. Complete-row results are cached under the same guard as the
         * success path (same rows in, same deterministic answer out).
         */
        const rescueFromExtractedRows = async (cause: string): Promise<Response | null> => {
            const outcomes = await extractionPromise;
            const { assessment: rescueAssessment, rowsForMath: rescueRows } = resolveExtractedRows(
                csvScoreFiles,
                outcomes,
                { todayMs: Date.now(), clean: cleanMerchant },
            );
            console.log('[analyze-bank-statement] analysis failed; extraction rescue', {
                cause,
                complete: rescueAssessment.complete,
                reason: rescueAssessment.reason,
                calls: outcomes.length,
                rows: rescueRows.length,
                balanceChecks: rescueAssessment.balanceChecks.map(balanceLogLine),
            });
            if (!rescueAssessment.complete) return null;
            const built = buildDeterministicAnalysis(rescueRows, currencySymbol);
            const rescued = {
                ...built,
                itemized_transactions: wantItemized || csvTransactions.length > 0 ? built.itemized_transactions : [],
                rows_source: 'extracted' as const,
                coverage: { ...coverageFromRows(rescueRows), verified: rescueAssessment.verified },
                score_v2: stashScoreFor({
                    rows: resolveScoreRows(csvScoreFiles, outcomes, { todayMs: Date.now(), clean: cleanMerchant }),
                    segments: balanceSegmentsFor(parsedFiles, csvScoreFiles, outcomes, rescueAssessment.balanceChecks),
                    period: parsedFiles.length === 0 ? extractedPeriod(outcomes) : null,
                    subscriptions: built.subscriptions,
                }),
            };
            // Same screenshot provisional rule as the normal path (one shared function).
            flagProvisionalSubscriptions(rescued.subscriptions, {
                screenshotRun: fileImages.length > 0,
                spanDays: dateRangeSpanDays(dateRangeFor(rescueRows)),
                chargeCountFor: merchantChargeCounter(rescueRows, cleanMerchant),
            });
            const rescueMessage = `Found ${rescued.subscriptions.length} recurring payment(s).`;
            if (!isUsableStatementAnalysis(rescued)) {
                await refundFreeScan?.('empty_analysis');
            } else if (statementCacheId) {
                const written = await storeStatementAnalysis(serviceClient, userId, statementCacheId, {
                    analysis: rescued,
                    reconciliation,
                    closingBalance,
                    bankName,
                    message: rescueMessage,
                    analyzedAt,
                });
                // First successful write wins: a concurrent request got there first.
                if (written.canonical) return jsonResponse(written.canonical, 200, req);
            }
            return jsonResponse({
                success: true,
                analysis: rescued,
                reconciliation,
                closing_balance: closingBalance,
                bank_name: bankName,
                message: rescueMessage,
                fallback: true,
                cached: false,
                analyzed_at: analyzedAt,
                ...(await webAuditField(rescued)),
            }, 200, req);
        };
        try {
            rawResponse = (await callGemini(prompt, geminiMedia, 8192, {
                serviceClient,
                userId,
                action: 'statement_analysis',
            })).text;
        } catch (providerErr) {
            // Deterministic fallback = a usable analysis (scan stays spent).
            // The rethrow lands in the outer catch, which refunds.
            const providerRateLimited = providerErr instanceof FunctionHttpError && providerErr.code === 'RATE_LIMIT';
            if (!providerRateLimited) {
                // Complete extracted rows beat a CSV-only fallback: they cover
                // every file, the CSV rows alone only the CSV ones.
                const rescued = await rescueFromExtractedRows('provider_error');
                if (rescued) return rescued;
            }
            if (csvTransactions.length > 0 && !providerRateLimited) {
                console.warn('[analyze-bank-statement] Gemini failed; using deterministic CSV fallback:', logSafeError(providerErr));
                // CSV rows here mean other files exist that they do not cover
                // (the CSV-only upload took the fast path). CSV figures beat a
                // 502 but are not the whole upload: rows_source 'none', no
                // score, never cached.
                const fallbackAnalysis = {
                    ...buildDeterministicAnalysis(csvRowsDeduped, currencySymbol),
                    rows_source: 'none' as const,
                    coverage: { ...coverageFromRows(csvRowsDeduped), verified: false },
                    score_v2: noRowsScore(),
                };
                return jsonResponse({
                    success: true,
                    analysis: fallbackAnalysis,
                    reconciliation,
                    closing_balance: closingBalance,
                    bank_name: bankName,
                    message: 'Analysed statement using deterministic parser.',
                    fallback: true,
                    cached: false,
                    analyzed_at: analyzedAt,
                    ...(await webAuditField(fallbackAnalysis)),
                }, 200, req);
            }
            throw providerErr;
        }

        // Strip code fences and find JSON boundaries (robust extraction)
        let jsonStr = rawResponse.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const firstBrace = jsonStr.indexOf('{');
        const lastBrace = jsonStr.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
        }

        let analysis: any;
        try {
            analysis = JSON.parse(jsonStr);
        } catch {
            // Attempt recovery — the thinking model sometimes truncates JSON
            // mid-object when it exhausts its output budget.
            try {
                analysis = JSON.parse(repairTruncatedJson(jsonStr));
                console.warn('Recovered from truncated Gemini JSON response');
            } catch {
                // Lengths and brace shape only: the raw text is model output and
                // can contain amounts and merchant names.
                console.error('[analyze-bank-statement] Gemini response unparseable', {
                    responseLength: rawResponse.length,
                    jsonStrLength: jsonStr.length,
                    startsWithBrace: jsonStr.trimStart().startsWith('{'),
                    endsWithBrace: jsonStr.trimEnd().endsWith('}'),
                });
                // ── One-shot retry with simplified prompt ─────────────────────
                try {
                    const fallbackPrompt = `You are a financial analyst. Output ONLY valid JSON — no markdown, no code fences.

Analyze ${fileCount > 1 ? `these ${fileCount} bank statements` : 'this bank statement'} and return:
{
  "subscriptions": [{ "name": "", "amount": 0, "frequency": "monthly", "last_transaction_date": null, "next_due_date": null, "billing_day": null }],
  "observed_spending": [
    { "category": "Housing", "monthly_average": 950.00 },
    { "category": "Food", "monthly_average": 412.30 }
  ],
  "suggested_budget": {
    "needs":   { "total": 0, "categories": { "Housing": 0, "Bills": 0, "Food": 0, "Transport": 0 } },
    "wants":   { "total": 0, "categories": { "Food": 0, "Entertainment": 0, "Shopping": 0 } },
    "savings": { "total": 0, "categories": { "Savings": 0 } }
  },
  "monthly_income_estimate": 0,
  "monthly_spend_estimate": 0,
  "months_covered": 1.0,
  "transaction_count": 0,
  "account_count": 1,
  "insights": [],
  "warnings": []
}

For each subscription, last_transaction_date is the YYYY-MM-DD of its most recent statement entry, and next_due_date rolls that forward by one cycle (monthly = same day next month). PRESERVE the actual billing day-of-month — never default to the 1st.
months_covered is the real span of the transaction dates (decimal for partial months, a 3-week statement is ~0.75), transaction_count is the number of rows you read, account_count is how many distinct bank accounts the statements cover.

Use ONLY these category names: Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Other.
Use ${currencySymbol} as currency.
${filePdfs.length > 0 ? 'Bank statement PDFs are attached — read them directly.' : ''}${screenshotGuidance}
${readableText ? `\nTRANSACTION DATA:\n${readableText.slice(0, 4000)}` : ''}`;

                    const retryRaw = (await callGemini(fallbackPrompt, geminiMedia, 8192, {
                        serviceClient,
                        userId,
                        action: 'statement_analysis',
                        fallbackUsed: true,
                    })).text;
                    let retryJson = retryRaw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
                    const rfb = retryJson.indexOf('{');
                    const rlb = retryJson.lastIndexOf('}');
                    if (rfb !== -1 && rlb !== -1 && rlb > rfb) retryJson = retryJson.slice(rfb, rlb + 1);
                    try {
                        analysis = JSON.parse(retryJson);
                        console.warn('Recovered via simplified retry prompt');
                    } catch {
                        analysis = JSON.parse(repairTruncatedJson(retryJson));
                        console.warn('Recovered via simplified retry + repair');
                    }
                } catch (retryErr) {
                    console.error('Retry also failed:', logSafeError(retryErr));
                    // Complete extracted rows rescue the run before the CSV-only
                    // fallback or the 502 (which refunds).
                    const rescuedAfterRetry = await rescueFromExtractedRows('retry_failed');
                    if (rescuedAfterRetry) return rescuedAfterRetry;
                    if (csvTransactions.length > 0) {
                        analysis = buildDeterministicAnalysis(csvRowsDeduped, currencySymbol);
                        console.warn('Recovered via deterministic CSV fallback');
                    } else {
                        await refundFreeScan?.('invalid_provider_response');
                        return errorResponse(
                            req,
                            new FunctionHttpError(
                                502,
                                'AI analysis returned an invalid format. Please try again with a CSV export or an unlocked PDF statement.',
                                'INVALID_PROVIDER_RESPONSE',
                            ),
                        );
                    }
                }
            }
        }

        // Safety net — ensure minimum shape so the client never crashes
        if (!analysis || typeof analysis !== 'object') {
            analysis = {};
        }
        analysis.subscriptions = Array.isArray(analysis.subscriptions) ? analysis.subscriptions : [];
        analysis.suggested_budget = analysis.suggested_budget ?? { needs: { total: 0, categories: {} }, wants: { total: 0, categories: {} }, savings: { total: 0, categories: {} } };
        analysis.insights = Array.isArray(analysis.insights) ? analysis.insights : [];
        analysis.warnings = Array.isArray(analysis.warnings) ? analysis.warnings : [];
        analysis.monthly_income_estimate = Number(analysis.monthly_income_estimate ?? 0);
        analysis.monthly_spend_estimate = Number(analysis.monthly_spend_estimate ?? 0);

        // ── 6a'. Can the extracted rows drive the maths? ────────────────────
        // Only when EVERY extraction call finished (STOP), parsed untouched and
        // produced rows. If any call hit MAX_TOKENS, failed, came back
        // unparseable or empty, the row set is incomplete: averaging it would
        // silently under-report, so the model's own figures stand
        // (rows_source 'none') and the salvaged complete rows feed ONLY the
        // Recent Activity backfill below — never merchantIndex, the budget
        // maths or rowsForMath.
        const extractionOutcomes = await extractionPromise;
        const { assessment, rowsForMath } = resolveExtractedRows(
            csvScoreFiles,
            extractionOutcomes,
            { todayMs: Date.now(), clean: cleanMerchant },
        );
        console.log('[analyze-bank-statement] row extraction', {
            calls: extractionOutcomes.length,
            complete: assessment.complete,
            reason: assessment.reason,
            rows: assessment.backfillRows.length,
            rejected: assessment.rejectedRows,
            finishReasons: extractionOutcomes.map((outcome) => outcome.finishReason),
            balanceChecks: assessment.balanceChecks.map(balanceLogLine),
            verified: assessment.verified,
        });
        const rowsSource: 'extracted' | 'none' = assessment.complete ? 'extracted' : 'none';
        // rowsForMath = CSV rows + COMPLETE extracted rows, deduped across files; empty when rowsSource is 'none'.
        /**
         * The dated rows the post-processing below matches subscriptions
         * against: rowsForMath when extraction was complete, else whatever the
         * CSV parser read (none for a pure PDF/screenshot run). The name is
         * kept on purpose — the claim filter below is lifted by
         * __tests__/analyzeStatementAiSubscriptions.test.ts, which binds a
         * `parsedTransactions` parameter.
         */
        const parsedTransactions: ParsedTransaction[] = assessment.complete ? rowsForMath : csvTransactions;
        // The one deterministic builder (same as the CSV path) — figures, budget,
        // subscriptions and itemised rows all come from rows, never from the model.
        const deterministic = assessment.complete ? buildDeterministicAnalysis(rowsForMath, currencySymbol) : null;

        // Itemized lines for the Recent Activity backfill. Real rows beat
        // anything the model transcribed — and it matters more here because
        // these become actual history rows. A caller that sent
        // include_itemized:false (onboarding) still gets none from a PDF run.
        if (deterministic) {
            analysis.itemized_transactions = wantItemized || csvTransactions.length > 0
                ? deterministic.itemized_transactions
                : [];
        } else if (csvTransactions.length > 0) {
            analysis.itemized_transactions = buildItemizedTransactions(csvRowsDeduped);
        } else {
            analysis.itemized_transactions = wantItemized
                ? sanitizeItemizedTransactions(
                    backfillObjectsFromRows(backfillRowsFromExtraction(assessment, extractionOutcomes)),
                )
                : [];
        }

        // ── 6b-pre. Merchant index over the parsed statement rows ────────────
        // Exact-key first, then fuzzy containment (Gemini says "Netflix", the
        // statement says "NETFLIX.COM 8668"). Shared by the claim filter below
        // and the date sanitiser.
        const merchantIndex = new Map<string, ParsedTransaction[]>();
        for (const tx of parsedTransactions) {
            if (!tx.date || tx.amount >= 0) continue;
            const key = cleanMerchant(tx.merchant).toLowerCase();
            const list = merchantIndex.get(key) ?? [];
            list.push(tx);
            merchantIndex.set(key, list);
        }
        const findMerchantRows = (name: string): ParsedTransaction[] | null => {
            const raw = String(name || '').toLowerCase().trim();
            const clean = cleanMerchant(String(name || '')).toLowerCase().trim();
            let matches = merchantIndex.get(raw) ?? merchantIndex.get(clean) ?? null;
            if (!matches && clean) {
                for (const [merchantKey, txList] of merchantIndex) {
                    if (merchantKey.includes(clean) || clean.includes(merchantKey)) {
                        matches = txList;
                        break;
                    }
                }
            }
            return matches;
        };

        // ── 6b0. Drop model-claimed "subscriptions" that are really repeated
        // spending (rent, travel, groceries, retail, savings and repeat orders).
        // Reuse the CSV category gate, inferring missing categories with the
        // same merchant categoriser used when parsing CSV rows.
        // The prompt already forbids these; this is the server-side backstop.
        // A discretionary-named claim survives only when the parsed statement
        // rows show a genuine membership signature (fixed price, clean cycle) —
        // and on PDF-only runs (no rows to check) it is dropped outright.
        {
            const before = analysis.subscriptions.length;
            analysis.subscriptions = analysis.subscriptions.filter((sub: Record<string, unknown>) => {
                const name = String(sub?.name ?? '');
                const merchantRows = findMerchantRows(name);
                const matchedRows: ChargeRow[] | null = parsedTransactions.length > 0
                    ? (merchantRows ?? [])
                    : null;
                const category = merchantRows?.[0]?.category?.trim()
                    || String(sub?.category ?? '').trim()
                    || categorizeMerchant(name, -Math.abs(Number(sub?.amount) || 0));
                return shouldKeepAiSubscription(name, matchedRows, category);
            });
            if (analysis.subscriptions.length < before) {
                console.log('[analyze-bank-statement] dropped repeated-spending claims from subscriptions', {
                    dropped: before - analysis.subscriptions.length,
                });
            }
        }

        // ── 6b. Server-side date sanitiser ───────────────────────────────────
        // Defence in depth: Gemini sometimes ignores the prompt and returns
        // null / first-of-month dates anyway. If we have parsed CSV
        // transactions, use them to fill missing last_transaction_date /
        // next_due_date so the client never sees the bug-mode payload.
        if (parsedTransactions.length > 0 && analysis.subscriptions.length > 0) {
            for (const sub of analysis.subscriptions) {
                const cycle = (sub.frequency === 'yearly' || sub.frequency === 'weekly' || sub.frequency === 'biweekly')
                    ? sub.frequency
                    : 'monthly';
                const matches = findMerchantRows(String(sub.name || ''));
                let lastTx: Date | null = null;
                if (matches && matches.length > 0) {
                    const dates = matches.map((tx) => tx.date).filter(Boolean) as Date[];
                    if (dates.length > 0) {
                        const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
                        lastTx = sorted[sorted.length - 1];
                    }
                }
                if (lastTx) {
                    sub.last_transaction_date = formatLocalDate(lastTx);
                    // Always overwrite next_due_date when we have a real
                    // statement match — Gemini's value is at best redundant
                    // and at worst the bug we're fixing.
                    sub.next_due_date = formatLocalDate(computeNextDueDate(lastTx, cycle));
                    // Explicit real charge day-of-month for the client resolver.
                    sub.billing_day = lastTx.getDate();
                }

                // ── Double-subscription detection ────────────────────────────
                // Flag when the user is paying for the same service more than
                // once. Uses distinct-recurring-billing-day detection (shared
                // helper) so two monthly subs ~15 days apart aren't dismissed as
                // a single "biweekly" charge by the gap-based frequency.
                if (cycle !== 'weekly' && cycle !== 'biweekly' && matches && matches.length >= 2) {
                    const copies = detectDuplicateCount(matches);
                    if (copies && copies >= 2) {
                        const waste = Math.round(Math.abs(Number(sub.amount) || 0) * (copies - 1));
                        (sub as Record<string, unknown>).duplicate_count = copies;
                        analysis.warnings.push(
                            `You appear to be paying for ${sub.name} ${copies}× — ${copies} charges of the same amount. Cancelling the duplicate could save about ${currencySymbol}${waste.toLocaleString()}/mo.`,
                        );
                    }
                }
            }
        }

        // ── 6c. Scoring inputs + evidence ────────────────────────────────────
        // Coverage metadata drives the confidence chip and the provisional
        // presentation on the client, never the maths. On a PDF-only run the
        // model's own reading (requested in the prompt) is the only source, so
        // clamp it to sane evidence: a value the model omitted or zeroed stays
        // absent — the client treats unknown as "no chip", which beats a
        // fabricated one. Fractional months survive on purpose: a 3-week
        // statement must stay < 1 so the client can render it as provisional.
        {
            const months = Number(analysis.months_covered);
            if (Number.isFinite(months) && months > 0) {
                analysis.months_covered = Math.min(60, Math.max(0.25, Math.round(months * 100) / 100));
            } else {
                delete analysis.months_covered;
            }
            const txCount = Math.round(Number(analysis.transaction_count));
            if (Number.isFinite(txCount) && txCount > 0) {
                analysis.transaction_count = txCount;
            } else {
                delete analysis.transaction_count;
            }
            const accounts = Math.round(Number(analysis.account_count));
            if (Number.isFinite(accounts) && accounts >= 1) {
                analysis.account_count = Math.min(20, accounts);
            } else {
                delete analysis.account_count;
            }
        }
        // Whenever we hold complete rows (CSV imports, or a PDF/screenshot run
        // whose extraction finished), the score's input and the whole budget are
        // computed HERE by the one deterministic builder — arithmetic over the
        // same rows every time, never the model's own sums. The model keeps its
        // prose (insights, warnings) and account_count.
        if (deterministic) {
            analysis.observed_spending = deterministic.observed_spending;
            analysis.suggested_budget = deterministic.suggested_budget;
            analysis.monthly_income_estimate = deterministic.monthly_income_estimate;
            analysis.monthly_spend_estimate = deterministic.monthly_spend_estimate;
            analysis.months_covered = deterministic.months_covered;
            analysis.transaction_count = deterministic.transaction_count;
            if (analysis.insights.length === 0) analysis.insights = deterministic.insights;
            if (analysis.warnings.length === 0) analysis.warnings = deterministic.warnings;
            // Subscriptions: the deterministic ones, plus any model claim that
            // already passed the category gate and date sanitiser above, is
            // backed by at least one statement row and is not already listed.
            const listed = deterministic.subscriptions.map((sub) => cleanMerchant(sub.name).toLowerCase());
            const extraClaims = (analysis.subscriptions as Record<string, unknown>[]).filter((sub) => {
                const key = cleanMerchant(String(sub?.name ?? '')).toLowerCase().trim();
                if (!key || findMerchantRows(String(sub?.name ?? '')) === null) return false;
                return !listed.some((name) => name === key || (key.length >= 4 && name.length >= 4 && (name.includes(key) || key.includes(name))));
            });
            analysis.subscriptions = [...deterministic.subscriptions, ...extraClaims].slice(0, 12);
        } else if (csvTransactions.length > 0) {
            // Mixed upload whose PDF/screenshot extraction was incomplete
            // (rows_source 'none'): today's behaviour stands — the rows we DID
            // parse beat what the model inferred for the score's inputs. The
            // budget itself stays the model's.
            analysis.observed_spending = observedSpendingFor(csvRowsDeduped);
            analysis.months_covered = monthCountFor(csvRowsDeduped);
            analysis.transaction_count = csvRowsDeduped.length;
        } else if (!Array.isArray(analysis.observed_spending) || analysis.observed_spending.length === 0) {
            // No complete rows and the model skipped observed_spending: fall
            // back to its budget split, which is at least category-shaped.
            const fallback: { category: string; monthly_average: number }[] = [];
            for (const bucket of ['needs', 'wants', 'savings'] as const) {
                for (const [category, amount] of Object.entries(analysis.suggested_budget?.[bucket]?.categories ?? {})) {
                    const value = Math.abs(Number(amount) || 0);
                    if (value > 0) fallback.push({ category, monthly_average: value });
                }
            }
            if (fallback.length > 0) analysis.observed_spending = fallback;
        }
        // Normalise whatever we ended up with: one row per category, sorted.
        if (Array.isArray(analysis.observed_spending)) {
            const totals: Record<string, number> = {};
            for (const row of analysis.observed_spending) {
                const category = String(row?.category ?? '') || 'Other';
                const amount = Math.abs(Number(row?.monthly_average) || 0);
                if (amount > 0) totals[category] = (totals[category] ?? 0) + amount;
            }
            analysis.observed_spending = Object.entries(totals)
                .map(([category, total]) => ({ category, monthly_average: Math.round(total * 100) / 100 }))
                .sort((a, b) => a.category.localeCompare(b.category));
        }

        // Repair a zeroed category split rather than shipping it. Seen live
        // 2026-07-26: bucket totals of 1100/660/440 with every category at 0,
        // which downstream read as "spent nothing, saved everything" and scored
        // a confident 98. Categories are re-derived from observed spending —
        // the statement's own numbers — and then re-fitted to income exactly as
        // the model was told to do.
        const observedRows = Array.isArray(analysis.observed_spending) ? analysis.observed_spending : [];
        if (budgetCategoriesAreEmpty(analysis.suggested_budget) && observedRows.length > 0) {
            console.warn('[analyze-bank-statement] zeroed budget categories — rebuilding from observed_spending', {
                categories: observedRows.length,
            });
            const rebuilt = budgetFromObservedSpending(observedRows);
            const income = Number(analysis.monthly_income_estimate) || 0;
            const total = rebuilt.needs.total + rebuilt.wants.total + rebuilt.savings.total;
            if (income > 0 && total > income) {
                const scale = income / total;
                for (const bucket of ['needs', 'wants', 'savings'] as const) {
                    rebuilt[bucket].total = Math.round(rebuilt[bucket].total * scale);
                    for (const key of Object.keys(rebuilt[bucket].categories)) {
                        rebuilt[bucket].categories[key] = Math.round(rebuilt[bucket].categories[key] * scale);
                    }
                }
            }
            analysis.suggested_budget = rebuilt;
        }
        // Evidence window for the response's date_range and the provisional
        // flag. Real parsed rows when we have them (mixed CSV+screenshot runs);
        // otherwise the itemized-extraction rows carry the statement's own
        // dates — which is what makes the coverage chip work on screenshot
        // runs at all. The model's months_covered is NEVER used here: it is
        // the model's own guess, and this flag exists to avoid trusting one.
        const itemizedDated: { date: Date | null }[] = Array.isArray(analysis.itemized_transactions)
            ? (analysis.itemized_transactions as { date?: unknown }[]).map((row) => ({
                date: typeof row?.date === 'string' ? new Date(`${row.date}T12:00:00`) : null,
            }))
            : [];
        const analysisRange = parsedTransactions.length > 0
            ? dateRangeFor(parsedTransactions)
            : dateRangeFor(itemizedDated);
        analysis.date_range = analysisRange;
        const analysisSpanDays = dateRangeSpanDays(analysisRange);
        // Additive contract fields (live 2.3.1 clients ignore them). 'extracted'
        // = complete Gemini-read rows drove the figures; 'none' = the model's own
        // figures (an incomplete read), so coverage reports what the model said
        // plus whatever dated rows exist. months/transaction_count are 0 when the
        // model gave none: unknown, not fabricated.
        analysis.rows_source = rowsSource;
        if (deterministic) {
            analysis.coverage = { ...coverageFromRows(rowsForMath), verified: assessment.verified };
        } else {
            const modelMonths = Number(analysis.months_covered);
            const modelTxCount = Number(analysis.transaction_count);
            analysis.coverage = {
                from: analysisRange?.from ?? null,
                to: analysisRange?.to ?? null,
                days: analysisSpanDays === null ? null : analysisSpanDays + 1,
                months: Number.isFinite(modelMonths) && modelMonths > 0 ? modelMonths : 0,
                transaction_count: Number.isFinite(modelTxCount) && modelTxCount > 0 ? modelTxCount : 0,
                verified: false,
            };
        }
        // provisional is a SCREENSHOT-run concept: a phone capture spans days,
        // not months, so recurrence needs the user's explicit confirmation.
        // CSV and PDF statements keep their long-standing behaviour (detected
        // = confirmed) — flagging them would regress every existing import to
        // keep:false rows the user has to re-tick one by one.
        const screenshotRun = fileImages.length > 0;
        // Per-merchant charge counts over whichever dated rows we actually
        // hold. Fuzzy containment both ways, same spirit as findMerchantRows.
        const chargeCountFor = (name: string): number => {
            const needle = cleanMerchant(String(name || '')).toLowerCase().trim();
            if (!needle) return 0;
            if (parsedTransactions.length > 0) {
                return (findMerchantRows(name) ?? []).length;
            }
            let count = 0;
            for (const row of (analysis.itemized_transactions as { merchant?: unknown }[] ?? [])) {
                const key = cleanMerchant(String(row?.merchant ?? '')).toLowerCase().trim();
                if (key && (key.includes(needle) || needle.includes(key))) count++;
            }
            return count;
        };
        for (const sub of analysis.subscriptions) {
            (sub as Record<string, unknown>).monthly_amount = monthlyEquivalent(sub.amount, sub.frequency);
        }
        flagProvisionalSubscriptions(analysis.subscriptions, {
            screenshotRun,
            spanDays: analysisSpanDays,
            chargeCountFor: (name) => chargeCountFor(name),
        });

        // ── 6d. Stash Score v2 ───────────────────────────────────────────────
        // Only from rows that drove the maths (complete extraction); otherwise the
        // figures are the model's own estimate and there is honestly no score.
        if (deterministic) {
            analysis.score_v2 = stashScoreFor({
                rows: resolveScoreRows(csvScoreFiles, extractionOutcomes, { todayMs: Date.now(), clean: cleanMerchant }),
                segments: balanceSegmentsFor(parsedFiles, csvScoreFiles, extractionOutcomes, assessment.balanceChecks),
                period: parsedFiles.length === 0 ? extractedPeriod(extractionOutcomes) : null,
                subscriptions: analysis.subscriptions,
            });
        } else {
            analysis.score_v2 = noRowsScore();
        }

        // ── 7. RETURN ANALYSIS TO FRONTEND ───────────────────────────────────
        // The model read nothing the user can see: hand the free scan back.
        // The (empty) response is unchanged.
        if (!isUsableStatementAnalysis(analysis)) {
            await refundFreeScan?.('empty_analysis');
        }
        const message = `Found ${analysis.subscriptions?.length || 0} recurring payment(s).`;
        // Same files, same answer: keep a complete-rows result so the next
        // identical upload replays it. Never a 'none' estimate (the next run may
        // extract cleanly) and never an empty one. Best-effort and content-free.
        if (statementCacheId && rowsSource !== 'none' && isUsableStatementAnalysis(analysis)) {
            const written = await storeStatementAnalysis(serviceClient, userId, statementCacheId, {
                analysis,
                reconciliation,
                closingBalance,
                bankName,
                message,
                analyzedAt,
            });
            // First successful write wins: if a concurrent request for the same
            // files stored first, answer with THAT result, not this run's own.
            if (written.canonical) return jsonResponse(written.canonical, 200, req);
        }
        return jsonResponse({
            success: true,
            analysis,
            reconciliation,
            closing_balance: closingBalance,
            bank_name: bankName,
            message,
            cached: false,
            analyzed_at: analyzedAt,
            ...(await webAuditField(analysis)),
        }, 200, req);

    } catch (err: any) {
        // Any throw after the gate (provider error, Gemini rate limit, a bug
        // in post-processing) ended without an analysis: refund the free scan.
        // No-op when this request spent none. refundFreeStatementScan never
        // throws.
        await refundFreeScan?.(err instanceof FunctionHttpError ? err.code : 'internal_error');
        if (err instanceof FunctionHttpError) {
            return errorResponse(req, err);
        }

        console.error('Edge Function Error:', logSafeError(err));
        return errorResponse(
            req,
            new FunctionHttpError(500, 'Internal server error', 'INTERNAL_ERROR'),
        );
    }
});
