// supabase/functions/analyze-bank-statement/webAuditPayload.ts
//
// The website money check (stashai.co.uk) hands a parsed statement to the app by
// a 10-char code. The row behind that code is written HERE, server side, from the
// analysis this function itself produced, through the service-role-only RPC
// public.create_web_audit (supabase/migrations/20260930150000_web_audits.sql).
// The browser never supplies the payload: an anonymous session could otherwise
// mint a code whose "money check from stashai.co.uk" holds text of its own
// choosing and hand it to someone else.
//
// Kept out of index.ts (a Deno.serve entrypoint jest cannot import) so jest can
// pin it — see __tests__/webAuditPayload.test.ts. Pure: no Deno globals, no
// remote imports.

import { isUsableStatementAnalysis } from './freeScan.ts';
import { withTimeout } from '../_shared/withTimeout.ts';

/** Itemized rows kept in a saved audit (the newest ones). */
export const WEB_AUDIT_MAX_ITEMIZED_ROWS = 120;
/** Merchant and subscription-name length (characters) in a saved audit. */
export const WEB_AUDIT_MAX_NAME_CHARS = 60;
/**
 * Byte budget for the JSON text of the payload. The table caps
 * pg_column_size(payload) at 65536, and a jsonb value is larger than its text
 * (a 4-byte entry per key and per value), so the text budget leaves real
 * headroom instead of aiming at the cap. The migration smoke test proves a
 * payload at this budget fits the cap; the table CHECK stays the backstop.
 */
export const WEB_AUDIT_MAX_PAYLOAD_BYTES = 48_000;
/** Wall-clock budget for one create_web_audit call. */
export const WEB_AUDIT_SAVE_TIMEOUT_MS = 4_000;

/**
 * Region -> currency for a saved audit. Explicit on purpose: an unknown region
 * is NOT saved (web_audit: null) rather than guessed. GB only for now, because
 * the analysis text (insights, warnings) is worded with the caller's profile
 * currency symbol; add a region here only together with a symbol source for it,
 * or a saved audit would mix one currency in its prose with another in
 * currency_code. The app compares currency_code with the account's currency
 * before it applies anything.
 */
const WEB_AUDIT_REGION_CURRENCY: Readonly<Record<string, string>> = {
    GB: 'GBP',
};

export function webAuditCurrencyFor(regionCode: unknown): string | null {
    const key = typeof regionCode === 'string' ? regionCode.trim().toUpperCase() : '';
    return Object.prototype.hasOwnProperty.call(WEB_AUDIT_REGION_CURRENCY, key)
        ? WEB_AUDIT_REGION_CURRENCY[key]
        : null;
}

/** Same alphabet and length as the table CHECK in the migration. */
export const WEB_AUDIT_CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/;

export interface WebAuditPayload {
    v: 1;
    analysis: Record<string, unknown>;
    closing_balance: unknown;
    reconciliation: unknown;
    currency_code: string;
}

export interface SavedWebAudit {
    code: string;
    expires_at: string;
}

/**
 * Trim to `max` characters by code point (a UTF-16 slice can cut a surrogate
 * pair in half, which jsonb rejects). NUL is dropped: jsonb rejects it too.
 */
function clip(value: unknown, max: number): string {
    const text = String(value ?? '').replace(/\u0000/g, '').trim();
    const points = Array.from(text);
    return points.length > max ? points.slice(0, max).join('').trim() : text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function minimiseRow(row: unknown): Record<string, unknown> | null {
    if (!isRecord(row)) return null;
    return {
        date: row.date,
        merchant: clip(row.merchant, WEB_AUDIT_MAX_NAME_CHARS),
        amount: row.amount,
        type: row.type,
        category: row.category,
    };
}

/**
 * The analysis as it is stored: itemized rows cut to the newest 120 and each
 * reduced to { date, merchant, amount, type, category } (merchant <= 60
 * chars), subscription names <= 60 chars, everything else kept as-is. Returns a
 * copy; the caller's analysis (the response to the browser) is never mutated.
 */
export function minimiseWebAuditAnalysis(analysis: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = { ...analysis };
    if (Array.isArray(analysis.itemized_transactions)) {
        // Newest first by ISO date, whatever order the caller built them in.
        // Array.prototype.sort is stable, so same-day rows keep their order.
        out.itemized_transactions = analysis.itemized_transactions
            .map(minimiseRow)
            .filter((row): row is Record<string, unknown> => row !== null)
            .sort((a, b) => {
                const x = String(a.date ?? '');
                const y = String(b.date ?? '');
                return x < y ? 1 : x > y ? -1 : 0;
            })
            .slice(0, WEB_AUDIT_MAX_ITEMIZED_ROWS);
    }
    if (Array.isArray(analysis.subscriptions)) {
        out.subscriptions = analysis.subscriptions.map((sub) =>
            isRecord(sub) ? { ...sub, name: clip(sub.name, WEB_AUDIT_MAX_NAME_CHARS) } : sub,
        );
    }
    return out;
}

const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

/**
 * { v: 1, analysis: <minimised>, closing_balance, reconciliation, currency_code }
 * or null when the region has no currency, the analysis is not an object, or it
 * cannot be made to fit the byte budget. Over budget, itemized rows are dropped
 * oldest-first until it fits; with no rows left and still over, null.
 */
export function buildWebAuditPayload(input: {
    analysis: unknown;
    closingBalance: unknown;
    reconciliation: unknown;
    regionCode: unknown;
}): WebAuditPayload | null {
    const currency = webAuditCurrencyFor(input.regionCode);
    if (!currency || !isRecord(input.analysis)) return null;

    const analysis = minimiseWebAuditAnalysis(input.analysis);
    const serialise = (): string =>
        JSON.stringify({
            v: 1,
            analysis,
            closing_balance: input.closingBalance ?? null,
            reconciliation: input.reconciliation ?? null,
            currency_code: currency,
        });

    let text = serialise();
    // `analysis.itemized_transactions` is our own fresh array, sorted newest
    // first, so popping drops the oldest row.
    while (utf8Bytes(text) > WEB_AUDIT_MAX_PAYLOAD_BYTES) {
        const rows = analysis.itemized_transactions;
        if (!Array.isArray(rows) || rows.length === 0) return null;
        rows.pop();
        text = serialise();
    }
    // Send exactly what was measured (undefined and NaN are already gone).
    return JSON.parse(text) as WebAuditPayload;
}

export interface WebAuditSaveClient {
    rpc: (
        fn: string,
        args: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: unknown }>;
}

function readSaved(data: unknown): SavedWebAudit | null {
    if (!isRecord(data)) return null;
    const { code, expires_at: expiresAt } = data;
    if (typeof code !== 'string' || !WEB_AUDIT_CODE_RE.test(code)) return null;
    if (typeof expiresAt !== 'string' || expiresAt.length === 0) return null;
    return { code, expires_at: expiresAt };
}

/** Raises that a second attempt cannot fix (see the migration's header). */
const DETERMINISTIC_RAISE = /web_audit_(payload_too_large|invalid_payload|rate_limited|missing_creator)/;

/**
 * A log-safe label for a failure: the migration's own web_audit_* message, else
 * the SQLSTATE, else the error class. Never the message text or details, which
 * can echo payload fragments.
 */
function describeFailure(err: unknown): string {
    const message = isRecord(err) && typeof err.message === 'string' ? err.message : '';
    const known = message.match(/web_audit_[a-z_]+/);
    if (known) return known[0];
    if (isRecord(err) && typeof err.code === 'string' && /^[A-Z0-9]{5}$/.test(err.code)) return `pg:${err.code}`;
    return err instanceof Error ? err.name : 'unknown';
}

/**
 * Save the web audit for an anonymous caller that asked for one. Returns
 * { code, expires_at }, or null when it was not saved, for ANY reason: not an
 * anonymous caller, flag not exactly true, analysis not usable (the refund path
 * disowns it), region unknown, payload cannot fit, or the RPC failed.
 *
 * It NEVER throws and never turns a scan that succeeded into a failure: a 5xx
 * here would send the client down the refund/retry path and spend Gemini again.
 * One internal retry; logs carry no payload and no PII.
 */
export async function maybeSaveWebAudit(input: {
    serviceClient: WebAuditSaveClient;
    userId: string;
    isAnonymousUser: boolean;
    flag: unknown;
    analysis: unknown;
    closingBalance: unknown;
    reconciliation: unknown;
    regionCode: unknown;
}): Promise<SavedWebAudit | null> {
    if (input.isAnonymousUser !== true || input.flag !== true) return null;
    try {
        if (!isUsableStatementAnalysis(input.analysis)) return null;
        const payload = buildWebAuditPayload(input);
        if (!payload) {
            console.warn('[analyze-bank-statement] web audit not saved: no payload', {
                regionKnown: webAuditCurrencyFor(input.regionCode) !== null,
            });
            return null;
        }
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                const { data, error } = await withTimeout(
                    Promise.resolve(input.serviceClient.rpc('create_web_audit', {
                        p_created_by: input.userId,
                        p_payload: payload,
                    })),
                    WEB_AUDIT_SAVE_TIMEOUT_MS,
                    'create_web_audit',
                );
                if (!error) {
                    const saved = readSaved(data);
                    if (saved) return saved;
                    // The row may exist; a retry would only replace it with a new code.
                    console.warn('[analyze-bank-statement] web audit save returned an unexpected shape');
                    return null;
                }
                const why = describeFailure(error);
                console.warn('[analyze-bank-statement] web audit save failed', { attempt, why });
                if (DETERMINISTIC_RAISE.test(why)) return null;
            } catch (err) {
                console.warn('[analyze-bank-statement] web audit save threw', { attempt, why: describeFailure(err) });
            }
        }
        return null;
    } catch (err) {
        console.warn('[analyze-bank-statement] web audit save aborted', { why: describeFailure(err) });
        return null;
    }
}
