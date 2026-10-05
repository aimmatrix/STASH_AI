// Same file, same answer: supabase/functions/analyze-bank-statement/statementCache.ts,
// the migration that backs it, and where index.ts consults it.
import fs from 'fs';
import path from 'path';
import {
    lookupStatementCache,
    PIPELINE_VERSION,
    STATEMENT_CACHE_TABLE,
    STATEMENT_CACHE_TTL_DAYS,
    statementCacheKey,
    storeStatementAnalysis,
    storeStatementCache,
    type CacheKeyInput,
} from '../supabase/functions/analyze-bank-statement/statementCache';

const ROOT = path.join(__dirname, '..');
const INDEX = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'analyze-bank-statement', 'index.ts'), 'utf8');
const MIGRATION = fs.readFileSync(
    path.join(ROOT, 'supabase', 'migrations', '20261005150000_statement_analysis_cache.sql'),
    'utf8',
);

const base: CacheKeyInput = {
    region: 'GB',
    language: 'en',
    includeItemized: true,
    context: 'currency:£',
    files: [
        { kind: 'pdf', payload: 'JVBERi0xLjQK-first' },
        { kind: 'pdf', payload: 'JVBERi0xLjQK-second' },
        { kind: 'pdf', payload: 'JVBERi0xLjQK-third' },
    ],
};

describe('statementCacheKey', () => {
    it('is a sha256 hex string', async () => {
        expect(await statementCacheKey(base)).toMatch(/^[0-9a-f]{64}$/);
    });

    it('is stable across file order', async () => {
        const shuffled = { ...base, files: [base.files[2], base.files[0], base.files[1]] };
        expect(await statementCacheKey(shuffled)).toBe(await statementCacheKey(base));
    });

    it('is the same for the same input twice', async () => {
        expect(await statementCacheKey({ ...base })).toBe(await statementCacheKey({ ...base }));
    });

    it('changes with the pipeline version', async () => {
        expect(await statementCacheKey({ ...base, pipelineVersion: `${PIPELINE_VERSION}-next` }))
            .not.toBe(await statementCacheKey(base));
        expect(await statementCacheKey({ ...base, pipelineVersion: PIPELINE_VERSION })).toBe(await statementCacheKey(base));
    });

    it('changes with region, language, the itemized flag and context', async () => {
        const key = await statementCacheKey(base);
        expect(await statementCacheKey({ ...base, region: 'NG' })).not.toBe(key);
        expect(await statementCacheKey({ ...base, language: 'fr' })).not.toBe(key);
        expect(await statementCacheKey({ ...base, includeItemized: false })).not.toBe(key);
        expect(await statementCacheKey({ ...base, context: 'currency:$' })).not.toBe(key);
    });

    it('changes with file content, file count and file kind', async () => {
        const key = await statementCacheKey(base);
        expect(await statementCacheKey({ ...base, files: [{ kind: 'pdf', payload: 'JVBERi0xLjQK-first!' }, ...base.files.slice(1)] })).not.toBe(key);
        expect(await statementCacheKey({ ...base, files: base.files.slice(0, 2) })).not.toBe(key);
        expect(await statementCacheKey({ ...base, files: [{ kind: 'text', payload: 'JVBERi0xLjQK-first' }, ...base.files.slice(1)] })).not.toBe(key);
    });

    it('treats region case-insensitively (payload and profile spell it differently)', async () => {
        expect(await statementCacheKey({ ...base, region: 'gb ' })).toBe(await statementCacheKey(base));
    });

    it('does not collide when payloads are split differently across files', async () => {
        const a = await statementCacheKey({ ...base, files: [{ kind: 'pdf', payload: 'ab' }, { kind: 'pdf', payload: 'c' }] });
        const b = await statementCacheKey({ ...base, files: [{ kind: 'pdf', payload: 'a' }, { kind: 'pdf', payload: 'bc' }] });
        expect(a).not.toBe(b);
    });
});

interface FakeRow { user_id: string; cache_key: string; response: any; expires_at: string }

/**
 * A chainable, in-memory fake of the query shapes the cache issues: select /
 * eq / gt / maybeSingle, delete / eq / lte, and upsert (ignoreDuplicates) /
 * select. `rows` is the table; pass pre-existing rows to simulate another
 * request (or an expired row) already holding the key.
 */
function fakeClient(
    result: { data?: unknown; error?: unknown } | (() => never),
    upsertResult: { error?: unknown } | (() => never) = { error: null },
    initialRows?: FakeRow[],
    hooks: { beforeUpsert?: () => void } = {},
) {
    const rows: FakeRow[] = initialRows ?? [];
    const useRows = initialRows !== undefined;
    const calls: {
        table: string;
        filters: [string, unknown][];
        select?: string;
        upsert?: { row: any; opts: any };
        deleteFilters: [string, unknown][];
        deleted: number;
        order: string[];
    } = { table: '', filters: [], deleteFilters: [], deleted: 0, order: [] };
    const query = (mode: 'select' | 'delete' | 'upsert'): any => {
        const filters: [string, unknown][] = [];
        const q: any = {
            select(cols: string) {
                if (mode === 'select') calls.select = cols;
                if (mode === 'upsert') return q.__upsertSelect();
                return q;
            },
            eq(col: string, value: unknown) { filters.push([`eq:${col}`, value]); if (mode === 'select') calls.filters.push([`eq:${col}`, value]); else calls.deleteFilters.push([`eq:${col}`, value]); return q; },
            gt(col: string, value: unknown) { filters.push([`gt:${col}`, value]); calls.filters.push([`gt:${col}`, value]); return q; },
            lte(col: string, value: unknown) { filters.push([`lte:${col}`, value]); calls.deleteFilters.push([`lte:${col}`, value]); return q; },
            maybeSingle() {
                calls.order.push('read');
                if (typeof result === 'function') return result();
                if (useRows) {
                    const hit = rows.find((r) =>
                        filters.every(([f, v]) => {
                            if (f === 'eq:user_id') return r.user_id === v;
                            if (f === 'eq:cache_key') return r.cache_key === v;
                            if (f === 'gt:expires_at') return r.expires_at > String(v);
                            return true;
                        }));
                    return Promise.resolve({ data: hit ? { response: hit.response } : null, error: null });
                }
                return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
            },
            then(resolve: (v: unknown) => void) {
                // awaiting a bare delete().eq().eq().lte()
                calls.order.push('delete');
                const before = rows.length;
                for (let i = rows.length - 1; i >= 0; i--) {
                    const r = rows[i];
                    const matches = filters.every(([f, v]) => {
                        if (f === 'eq:user_id') return r.user_id === v;
                        if (f === 'eq:cache_key') return r.cache_key === v;
                        if (f === 'lte:expires_at') return r.expires_at <= String(v);
                        return true;
                    });
                    if (matches) rows.splice(i, 1);
                }
                calls.deleted += before - rows.length;
                resolve({ error: null });
            },
            __upsertSelect() {
                calls.order.push('upsert');
                hooks.beforeUpsert?.();
                if (typeof upsertResult === 'function') return upsertResult();
                if (upsertResult.error) return Promise.resolve({ data: null, error: upsertResult.error });
                const row = calls.upsert!.row as FakeRow;
                const exists = rows.some((r) => r.user_id === row.user_id && r.cache_key === row.cache_key);
                if (exists && calls.upsert!.opts?.ignoreDuplicates) return Promise.resolve({ data: [], error: null });
                if (!exists) rows.push({ user_id: row.user_id, cache_key: row.cache_key, response: row.response, expires_at: row.expires_at });
                return Promise.resolve({ data: [{ cache_key: row.cache_key }], error: null });
            },
        };
        return q;
    };
    const table: any = {
        select: (cols: string) => query('select').select(cols),
        delete: () => query('delete'),
        upsert: (row: any, opts: any) => { calls.upsert = { row, opts }; return query('upsert'); },
    };
    return { calls, rows, client: { from: (name: string) => { calls.table = name; return table; } } };
}

const SUCCESS = { success: true, analysis: { subscriptions: [] }, analyzed_at: '2026-10-05T10:00:00.000Z', cached: false };
const NOW = new Date('2026-10-05T12:00:00.000Z');

describe('lookupStatementCache', () => {
    it('returns the stored body and asks only for unexpired rows of THIS user and key', async () => {
        const { calls, client } = fakeClient({ data: { response: SUCCESS } });
        expect(await lookupStatementCache(client, 'user-1', 'key-1', NOW)).toEqual(SUCCESS);
        expect(calls.table).toBe(STATEMENT_CACHE_TABLE);
        expect(calls.filters).toEqual([
            ['eq:user_id', 'user-1'],
            ['eq:cache_key', 'key-1'],
            ['gt:expires_at', NOW.toISOString()],
        ]);
    });

    it('a miss is null', async () => {
        expect(await lookupStatementCache(fakeClient({ data: null }).client, 'u', 'k', NOW)).toBeNull();
    });

    it('a missing table (or any query error) is a content-free miss, not a throw', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const missing = fakeClient({ error: { code: '42P01', message: 'relation "statement_analysis_cache" does not exist' } });
        expect(await lookupStatementCache(missing.client, 'u', 'k', NOW)).toBeNull();
        expect(await lookupStatementCache(fakeClient(() => { throw new Error('boom: Tesco £42.10'); }).client, 'u', 'k', NOW)).toBeNull();
        const logged = JSON.stringify(warn.mock.calls);
        expect(logged).not.toMatch(/Tesco|42\.10|does not exist/);
        expect(logged).toContain('42P01');
        warn.mockRestore();
    });

    it('ignores a stored row that is not a success body', async () => {
        for (const response of [null, 'x', [], { success: false }, { success: true }]) {
            expect(await lookupStatementCache(fakeClient({ data: { response } }).client, 'u', 'k', NOW)).toBeNull();
        }
    });
});

describe('storeStatementCache', () => {
    it('inserts-if-absent on (user_id, cache_key) with a 30-day expiry', async () => {
        const { calls, client } = fakeClient({ data: null });
        expect(await storeStatementCache(client, 'user-1', 'key-1', SUCCESS, NOW)).toEqual({ stored: true, canonical: null });
        expect(calls.upsert?.opts).toEqual({ onConflict: 'user_id,cache_key', ignoreDuplicates: true });
        expect(calls.upsert?.row).toMatchObject({ user_id: 'user-1', cache_key: 'key-1', response: SUCCESS });
        const days = (new Date(calls.upsert!.row.expires_at).getTime() - NOW.getTime()) / 86_400_000;
        expect(days).toBe(STATEMENT_CACHE_TTL_DAYS);
        expect(STATEMENT_CACHE_TTL_DAYS).toBe(30);
    });

    it('never throws when the table is missing or the call explodes', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const missing = await storeStatementCache(fakeClient({ data: null }, { error: { code: '42P01', message: 'x Tesco' } }).client, 'u', 'k', SUCCESS, NOW);
        expect(missing).toEqual({ stored: false, canonical: null });
        const exploded = await storeStatementCache(fakeClient({ data: null }, () => { throw new Error('x'); }).client, 'u', 'k', SUCCESS, NOW);
        expect(exploded).toEqual({ stored: false, canonical: null });
        expect(JSON.stringify(warn.mock.calls)).not.toMatch(/Tesco/);
        warn.mockRestore();
    });
});

describe('storeStatementCache: first successful write wins', () => {
    const FIRST = { ...SUCCESS, analysis: { subscriptions: [], who: 'first' }, analyzed_at: '2026-10-05T10:00:00.000Z' };
    const SECOND = { ...SUCCESS, analysis: { subscriptions: [], who: 'second' }, analyzed_at: '2026-10-05T10:00:05.000Z' };
    const future = new Date(NOW.getTime() + 86_400_000).toISOString();
    const past = new Date(NOW.getTime() - 86_400_000).toISOString();

    it('a loser whose insert is ignored gets the existing canonical response back, flagged cached:true', async () => {
        const rows: FakeRow[] = [{ user_id: 'u', cache_key: 'k', response: FIRST, expires_at: future }];
        const { client } = fakeClient({ data: null }, { error: null }, rows);
        const result = await storeStatementCache(client, 'u', 'k', SECOND, NOW);
        expect(result.stored).toBe(false);
        expect(result.canonical).toEqual({ ...FIRST, cached: true });
        // ...and the table still holds the FIRST body, untouched.
        expect(rows).toHaveLength(1);
        expect(rows[0].response).toEqual(FIRST);
    });

    it('two concurrent requests that both missed both answer with the first writer\'s result', async () => {
        const rows: FakeRow[] = [];
        const { client } = fakeClient({ data: null }, { error: null }, rows);
        const a = await storeStatementCache(client, 'u', 'k', FIRST, NOW);
        const b = await storeStatementCache(client, 'u', 'k', SECOND, NOW);
        expect(a).toEqual({ stored: true, canonical: null });
        expect(b.canonical).toMatchObject({ analysis: { who: 'first' }, cached: true });
    });

    it('an EXPIRED row for the same key is deleted first, so the new result is stored', async () => {
        const rows: FakeRow[] = [{ user_id: 'u', cache_key: 'k', response: FIRST, expires_at: past }];
        const { calls, client } = fakeClient({ data: null }, { error: null }, rows);
        const result = await storeStatementCache(client, 'u', 'k', SECOND, NOW);
        expect(result).toEqual({ stored: true, canonical: null });
        expect(calls.deleteFilters).toEqual([['eq:user_id', 'u'], ['eq:cache_key', 'k'], ['lte:expires_at', NOW.toISOString()]]);
        expect(calls.deleted).toBe(1);
        expect(calls.order.indexOf('delete')).toBeLessThan(calls.order.indexOf('upsert'));
        expect(rows).toHaveLength(1);
        expect(rows[0].response).toEqual(SECOND);
    });

    it('never deletes a LIVE row (the delete is bounded by expires_at <= now)', async () => {
        const rows: FakeRow[] = [{ user_id: 'u', cache_key: 'k', response: FIRST, expires_at: future }];
        const { calls, client } = fakeClient({ data: null }, { error: null }, rows);
        await storeStatementCache(client, 'u', 'k', SECOND, NOW);
        expect(calls.deleted).toBe(0);
    });

    it('a different user with the same key does not collide', async () => {
        const rows: FakeRow[] = [{ user_id: 'other', cache_key: 'k', response: FIRST, expires_at: future }];
        const { client } = fakeClient({ data: null }, { error: null }, rows);
        expect(await storeStatementCache(client, 'u', 'k', SECOND, NOW)).toEqual({ stored: true, canonical: null });
        expect(rows).toHaveLength(2);
    });

    it('a failed re-read (or no cache table) leaves this request\'s own result standing', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const { client } = fakeClient({ error: { code: '42P01' } }, { error: null });
        const result = await storeStatementCache(client, 'u', 'k', SECOND, NOW);
        expect(result.canonical).toBeNull();
        warn.mockRestore();
    });
});

describe('storeStatementAnalysis', () => {
    it('stores the exact success body the function returns, with the ORIGINAL timestamp and cached:false', async () => {
        const { calls, client } = fakeClient({ data: null });
        await storeStatementAnalysis(client, 'u', 'k', {
            analysis: { rows_source: 'extracted' },
            reconciliation: null,
            closingBalance: null,
            bankName: null,
            message: 'Found 0 recurring payment(s).',
            analyzedAt: '2026-10-05T10:00:00.000Z',
        }, NOW);
        expect(calls.upsert?.row.response).toEqual({
            success: true,
            analysis: { rows_source: 'extracted' },
            reconciliation: null,
            closing_balance: null,
            bank_name: null,
            message: 'Found 0 recurring payment(s).',
            cached: false,
            analyzed_at: '2026-10-05T10:00:00.000Z',
        });
    });

    it('returns the same keys index.ts returns on a live success (minus web_audit)', () => {
        const live = INDEX.match(/return jsonResponse\(\{\s+success: true,\s+analysis,[\s\S]*?\}, 200, req\);/)![0];
        for (const key of ['success', 'analysis', 'reconciliation', 'closing_balance', 'bank_name', 'message', 'cached', 'analyzed_at']) {
            expect(live).toMatch(new RegExp(`\\b${key}\\b`));
        }
    });
});

describe('the migration', () => {
    it('creates the table exactly as specified, service role only', () => {
        expect(MIGRATION).toMatch(/create table if not exists public\.statement_analysis_cache/);
        expect(MIGRATION).toMatch(/user_id\s+uuid\s+not null references auth\.users\(id\) on delete cascade/);
        expect(MIGRATION).toMatch(/cache_key\s+text\s+not null/);
        expect(MIGRATION).toMatch(/response\s+jsonb\s+not null/);
        expect(MIGRATION).toMatch(/created_at\s+timestamptz\s+not null default now\(\)/);
        expect(MIGRATION).toMatch(/expires_at\s+timestamptz\s+not null default now\(\) \+ interval '30 days'/);
        expect(MIGRATION).toMatch(/primary key \(user_id, cache_key\)/);
        expect(MIGRATION).toMatch(/alter table public\.statement_analysis_cache enable row level security;/);
        expect(MIGRATION).toMatch(/revoke all on public\.statement_analysis_cache from anon, authenticated;/);
        expect(MIGRATION).not.toMatch(/create policy/i);
        expect(MIGRATION).not.toMatch(/grant\s+\w+.*to\s+(anon|authenticated)/i);
    });

    it('physically purges expired rows: idempotent daily pg_cron job + locked-down definer function', () => {
        expect(MIGRATION).toMatch(/create or replace function public\.purge_statement_analysis_cache\(\)/);
        expect(MIGRATION).toMatch(/security definer\s+set search_path = ''/);
        expect(MIGRATION).toMatch(/delete from public\.statement_analysis_cache\s+where expires_at < now\(\)/);
        expect(MIGRATION).toMatch(/revoke all on function public\.purge_statement_analysis_cache\(\) from public, anon, authenticated;/);
        expect(MIGRATION).toMatch(/cron\.unschedule\('purge_statement_analysis_cache'\)\s+where exists/);
        expect(MIGRATION).toMatch(/cron\.schedule\(\s*'purge_statement_analysis_cache',\s*'40 3 \* \* \*'/);
    });

    it('is staged, not applied, and says so', () => {
        expect(MIGRATION).toMatch(/STAGED, NOT APPLIED/);
    });
});

describe('index.ts wiring', () => {
    const lookupAt = INDEX.indexOf('lookupStatementCache(serviceClient, userId, statementCacheId)');
    const gateAt = INDEX.indexOf('reconcileProEntitlement(serviceClient, userId)');
    const firstGeminiAt = INDEX.indexOf('Promise.all(extractionJobs.map(runExtraction))');
    const parsedAt = INDEX.indexOf('const csvTransactions: ParsedTransaction[] = [];');

    it('looks up AFTER body validation and parsing, BEFORE the free-scan gate and every Gemini call', () => {
        expect(lookupAt).toBeGreaterThan(-1);
        expect(lookupAt).toBeGreaterThan(parsedAt);
        expect(lookupAt).toBeLessThan(gateAt);
        expect(lookupAt).toBeLessThan(firstGeminiAt);
    });

    it('a hit returns cached:true and touches neither the counter nor Gemini', () => {
        const hit = INDEX.slice(lookupAt, gateAt);
        expect(hit).toContain('return jsonResponse({ ...hit, cached: true }, 200, req)');
        expect(hit).not.toMatch(/onboarding_scan_count|callGemini|refundFreeScan/);
    });

    it('skips the cache for anonymous callers and the website money check', () => {
        expect(INDEX).toMatch(/if \(!isAnonymousUser && !wantWebAudit && \(filePdfs\.length > 0 \|\| fileImages\.length > 0\)\)/);
    });

    it('stores only complete-rows, usable results, after the free-scan refund check', () => {
        const refundAt = INDEX.indexOf("refundFreeScan?.('empty_analysis')");
        const storeAt = INDEX.indexOf('await storeStatementAnalysis(serviceClient, userId, statementCacheId, {');
        expect(storeAt).toBeGreaterThan(refundAt);
        expect(INDEX).toMatch(/if \(statementCacheId && rowsSource !== 'none' && isUsableStatementAnalysis\(analysis\)\)/);
    });

    it('every store call site returns the canonical response when another request wrote first', () => {
        const stores = INDEX.match(/const written = await storeStatementAnalysis\(serviceClient, userId, statementCacheId, \{[\s\S]*?\}\);\s*(?:\/\/[^\n]*\n\s*)*if \(written\.canonical\) return jsonResponse\(written\.canonical, 200, req\);/g) ?? [];
        // success path + rescue path
        expect(stores).toHaveLength(2);
        expect((INDEX.match(/storeStatementAnalysis\(serviceClient/g) ?? []).length).toBe(2);
    });

    it('imports the new modules with a .ts suffix like their siblings', () => {
        expect(INDEX).toContain("} from './statementCache.ts';");
        expect(INDEX).toContain("} from './rowMath.ts';");
    });
});
