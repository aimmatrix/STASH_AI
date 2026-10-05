// supabase/functions/analyze-bank-statement/statementCache.ts
//
// Same file, same answer. A scanned-PDF analysis is a sampled model read, so
// uploading the same three statements twice used to give two different
// budgets. The first successful result is stored per (user, content) and
// replayed: no second Gemini call, no second free scan spent.
//
// Pure + dependency-free (no remote imports) so jest can import it; the Supabase
// client is injected. Every read and write is best-effort: a missing table (the
// migration is applied separately), a timeout or a malformed row logs a
// CONTENT-FREE line and the function behaves exactly as it would without a
// cache. Nothing here ever throws. Writes are first-writer-wins.

/** Bump to invalidate every cached answer (prompt, builder or response-shape change). */
export const PIPELINE_VERSION = 'statement-v4-score-v2-2026-10-05';

export const STATEMENT_CACHE_TABLE = 'statement_analysis_cache';
export const STATEMENT_CACHE_TTL_DAYS = 30;

async function sha256Hex(text: string): Promise<string> {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface CacheKeyInput {
    /** Region code that steers the amount/date reading (payload wins over profile). */
    region: string;
    /** Profile language — the model writes insights/warnings in it. */
    language: string;
    /** include_itemized changes the response (rows or none). */
    includeItemized: boolean;
    /** Anything else the answer depends on (currency symbol is baked into the prose). */
    context: string;
    /** Each file's raw payload: text for CSV/text files, base64 for PDFs and screenshots. */
    files: { kind: string; payload: string }[];
    /** Override for tests; production uses PIPELINE_VERSION. */
    pipelineVersion?: string;
}

/**
 * sha256 hex over the pipeline version, region, language, itemized flag,
 * context and the SORTED sha256 of every file's payload — so the same files
 * uploaded in a different order hit the same entry, and any change to a
 * statement, the region, the language or the pipeline misses it.
 */
export async function statementCacheKey(input: CacheKeyInput): Promise<string> {
    const fileHashes = await Promise.all(input.files.map((file) => sha256Hex(`${file.kind}\u0000${file.payload}`)));
    fileHashes.sort();
    return sha256Hex(JSON.stringify({
        v: input.pipelineVersion ?? PIPELINE_VERSION,
        region: String(input.region ?? '').trim().toUpperCase(),
        language: String(input.language ?? '').trim().toLowerCase(),
        itemized: input.includeItemized === true,
        context: input.context ?? '',
        files: fileHashes,
    }));
}

interface CacheClient {
    // deno-lint-ignore no-explicit-any
    from: (table: string) => any;
}

/** Only a code (never a message) is logged: provider/DB messages can echo row content. */
function errorCode(error: unknown): string | null {
    const code = (error as { code?: unknown } | null)?.code;
    return typeof code === 'string' && /^[A-Za-z0-9_]{1,16}$/.test(code) ? code : null;
}

/** The stored success body, or null on a miss, an expired row, a missing table or any error. */
export async function lookupStatementCache(
    client: CacheClient,
    userId: string,
    cacheKey: string,
    now: Date = new Date(),
): Promise<Record<string, unknown> | null> {
    try {
        const { data, error } = await client
            .from(STATEMENT_CACHE_TABLE)
            .select('response')
            .eq('user_id', userId)
            .eq('cache_key', cacheKey)
            .gt('expires_at', now.toISOString())
            .maybeSingle();
        if (error) {
            console.warn('[analyze-bank-statement] statement cache read failed', { code: errorCode(error) });
            return null;
        }
        const response = (data as { response?: unknown } | null)?.response;
        if (
            !response || typeof response !== 'object' || Array.isArray(response) ||
            (response as Record<string, unknown>).success !== true ||
            !(response as Record<string, unknown>).analysis
        ) {
            return null;
        }
        return response as Record<string, unknown>;
    } catch {
        console.warn('[analyze-bank-statement] statement cache read threw');
        return null;
    }
}

/**
 * What a write did. `canonical` is non-null ONLY when another request already
 * holds a different success body for this key: the caller must return THAT
 * (cached:true), so two concurrent requests for the same files both answer
 * with the first writer's result. null = this request's own result stands
 * (stored, or the cache is unavailable).
 */
export interface StoreResult {
    stored: boolean;
    canonical: Record<string, unknown> | null;
}

/**
 * First successful write wins. Inserts with ignoreDuplicates (a conflicting
 * row is left alone, never overwritten), after deleting an EXPIRED row for the
 * same key so expiry still refreshes. Then re-reads the row: if it holds a
 * different response than the one just written, that one is the canonical
 * answer. Never throws; a missing table behaves as no cache.
 */
export async function storeStatementCache(
    client: CacheClient,
    userId: string,
    cacheKey: string,
    response: Record<string, unknown>,
    now: Date = new Date(),
): Promise<StoreResult> {
    try {
        // An expired row would block the insert (same primary key) forever.
        const expired = await client
            .from(STATEMENT_CACHE_TABLE)
            .delete()
            .eq('user_id', userId)
            .eq('cache_key', cacheKey)
            .lte('expires_at', now.toISOString());
        if (expired?.error) {
            console.warn('[analyze-bank-statement] statement cache expiry cleanup failed', { code: errorCode(expired.error) });
        }

        const { data, error } = await client
            .from(STATEMENT_CACHE_TABLE)
            .upsert(
                {
                    user_id: userId,
                    cache_key: cacheKey,
                    response,
                    created_at: now.toISOString(),
                    expires_at: new Date(now.getTime() + STATEMENT_CACHE_TTL_DAYS * 86_400_000).toISOString(),
                },
                { onConflict: 'user_id,cache_key', ignoreDuplicates: true },
            )
            .select('cache_key');
        if (error) {
            console.warn('[analyze-bank-statement] statement cache write failed', { code: errorCode(error) });
            return { stored: false, canonical: null };
        }
        // With ignoreDuplicates only a row that was actually inserted comes
        // back: an empty list means someone else already holds this key.
        const inserted = Array.isArray(data) && data.length > 0;

        const existing = await lookupStatementCache(client, userId, cacheKey, now);
        if (existing && (!inserted || existing.analyzed_at !== response.analyzed_at)) {
            console.log('[analyze-bank-statement] statement cache: another request wrote first; returning its result');
            return { stored: false, canonical: { ...existing, cached: true } };
        }
        return { stored: inserted || existing !== null, canonical: null };
    } catch {
        console.warn('[analyze-bank-statement] statement cache write threw');
        return { stored: false, canonical: null };
    }
}

/**
 * Store a finished analysis as the success body the function returns (minus
 * web_audit, which anonymous callers — the only ones that get it — never
 * cache). Built here so the shape the replay returns is one reviewed object.
 */
export function storeStatementAnalysis(
    client: CacheClient,
    userId: string,
    cacheKey: string,
    parts: {
        analysis: unknown;
        reconciliation: unknown;
        closingBalance: unknown;
        bankName: unknown;
        message: string;
        /** ISO timestamp of THIS analysis; a replay returns it unchanged. */
        analyzedAt: string;
    },
    now: Date = new Date(),
): Promise<StoreResult> {
    return storeStatementCache(
        client,
        userId,
        cacheKey,
        {
            success: true,
            analysis: parts.analysis,
            reconciliation: parts.reconciliation,
            closing_balance: parts.closingBalance,
            bank_name: parts.bankName,
            message: parts.message,
            cached: false,
            analyzed_at: parts.analyzedAt,
        },
        now,
    );
}
