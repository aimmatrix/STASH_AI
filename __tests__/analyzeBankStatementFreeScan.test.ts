/**
 * analyze-bank-statement free scan (owner rule 2026-09-28): ONE free scan per
 * user id, anonymous or not, and a scan that reads nothing is refunded —
 * bounded, failing closed. Pins supabase/functions/analyze-bank-statement/
 * freeScan.ts and the wiring in its index.ts.
 */
import fs from 'fs';
import path from 'path';
import {
    FREE_SCAN_REFUND_BOUND,
    FREE_STATEMENT_SCANS,
    isUsableStatementAnalysis,
    refundFreeStatementScan,
    refundedScanCount,
} from '../supabase/functions/analyze-bank-statement/freeScan';

const INDEX = fs.readFileSync(
    path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'index.ts'),
    'utf8',
);

type RpcResult = { data: unknown; error: unknown };

function fakeClient(opts: {
    rpc?: RpcResult | (() => never);
    update?: RpcResult | (() => never);
}) {
    const calls = {
        rpc: [] as { fn: string; args: Record<string, unknown> }[],
        update: [] as Record<string, unknown>[],
        eq: [] as [string, unknown][],
    };
    const client = {
        rpc: (fn: string, args: Record<string, unknown>) => {
            calls.rpc.push({ fn, args });
            const r = opts.rpc;
            if (typeof r === 'function') return r();
            return Promise.resolve(r ?? { data: true, error: null });
        },
        from: (_table: string) => {
            const chain = {
                update: (patch: Record<string, unknown>) => {
                    calls.update.push(patch);
                    return chain;
                },
                eq: (col: string, val: unknown) => {
                    calls.eq.push([col, val]);
                    return chain;
                },
                select: () => {
                    const r = opts.update;
                    if (typeof r === 'function') return r();
                    return Promise.resolve(r ?? { data: [{ id: 'u1' }], error: null });
                },
            };
            return chain;
        },
    };
    return { client, calls };
}

beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('free statement scan allowance', () => {
    it('is one scan per user id (mirrored by SQL get_free_tries)', () => {
        expect(FREE_STATEMENT_SCANS).toBe(1);
    });

    it('index.ts uses the single constant for anonymous and real accounts', () => {
        expect(INDEX).not.toMatch(/ONBOARDING_FREE_SCANS|ANON_FREE_SCANS/);
        expect(INDEX).toMatch(/scansUsed < FREE_STATEMENT_SCANS/);
    });

    it('index.ts checks Pro before touching the counter', () => {
        const pro = INDEX.indexOf('reconcileProEntitlement(serviceClient, userId)');
        const counter = INDEX.indexOf(".select('onboarding_scan_count')");
        expect(pro).toBeGreaterThan(-1);
        expect(counter).toBeGreaterThan(pro);
    });

    it('index.ts refunds on the 502, the outer catch and an empty success', () => {
        expect(INDEX).toMatch(/refundFreeScan\?\.\('invalid_provider_response'\)/);
        expect(INDEX).toMatch(/!isUsableStatementAnalysis\(analysis\)[\s\S]{0,80}refundFreeScan\?\.\('empty_analysis'\)/);
        const outerCatch = INDEX.slice(INDEX.lastIndexOf('} catch (err: any) {'));
        expect(outerCatch).toMatch(/await refundFreeScan\?\.\(/);
    });
});

describe('isUsableStatementAnalysis', () => {
    it.each([
        ['null', null],
        ['empty object', {}],
        ['all-empty arrays', { subscriptions: [], observed_spending: [], itemized_transactions: [] }],
        ['zero-valued spending', {
            observed_spending: [{ category: 'Food', monthly_average: 0 }],
            monthly_income_estimate: 0,
            monthly_spend_estimate: 0,
        }],
        ['non-numeric estimates', { monthly_income_estimate: 'n/a', monthly_spend_estimate: NaN }],
    ])('%s → not usable (refund)', (_label, analysis) => {
        expect(isUsableStatementAnalysis(analysis)).toBe(false);
    });

    it.each([
        ['an itemized row', { itemized_transactions: [{ date: '2026-09-01', merchant: 'Tesco', amount: -4 }] }],
        ['a subscription', { subscriptions: [{ name: 'Netflix', amount: 10.99 }] }],
        ['spending with an amount', { observed_spending: [{ category: 'Food', monthly_average: 41.2 }] }],
        ['an income estimate only', { monthly_income_estimate: 1200 }],
        ['a spend estimate only', { monthly_spend_estimate: 300 }],
    ])('%s → usable (scan stays spent)', (_label, analysis) => {
        expect(isUsableStatementAnalysis(analysis)).toBe(true);
    });
});

describe('refundedScanCount', () => {
    it('decrements by one and never goes below 0', () => {
        expect(refundedScanCount(1)).toBe(0);
        expect(refundedScanCount(3)).toBe(2);
    });
    it('has nothing to refund at 0, negative or non-finite counts', () => {
        expect(refundedScanCount(0)).toBeNull();
        expect(refundedScanCount(-1)).toBeNull();
        expect(refundedScanCount(NaN)).toBeNull();
    });
});

describe('refundFreeStatementScan', () => {
    it('checks the monthly refund bound per user id, then CAS-decrements', async () => {
        const { client, calls } = fakeClient({});
        await expect(refundFreeStatementScan(client, 'u1', 1, 'empty_analysis')).resolves.toBe('refunded');
        expect(FREE_SCAN_REFUND_BOUND).toEqual({ bucket: 'ai:statement:free:month', limit: 5, windowSecs: 2592000 });
        expect(calls.rpc).toEqual([{
            fn: 'rate_limit_hit',
            args: { p_bucket: 'ai:statement:free:month', p_ip: 'u1', p_limit: 5, p_window_secs: 2592000 },
        }]);
        expect(calls.update).toEqual([{ onboarding_scan_count: 0 }]);
        expect(calls.eq).toEqual([['id', 'u1'], ['onboarding_scan_count', 1]]);
    });

    it('keeps the scan spent once the bound is reached', async () => {
        const { client, calls } = fakeClient({ rpc: { data: false, error: null } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('bound_reached');
        expect(calls.update).toEqual([]);
    });

    it('fails closed (no refund) when the limiter errors', async () => {
        const { client, calls } = fakeClient({ rpc: { data: null, error: { message: 'down' } } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('limiter_error');
        expect(calls.update).toEqual([]);
    });

    it('fails closed (no refund) when the limiter throws', async () => {
        const { client, calls } = fakeClient({ rpc: () => { throw new Error('network'); } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('limiter_error');
        expect(calls.update).toEqual([]);
    });

    it('writes nothing when the counter moved since the gate (CAS miss)', async () => {
        const { client } = fakeClient({ update: { data: [], error: null } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('cas_miss');
    });

    it('swallows update errors and throws', async () => {
        const errored = fakeClient({ update: { data: null, error: { message: 'boom' } } });
        await expect(refundFreeStatementScan(errored.client, 'u1', 1, 'x')).resolves.toBe('error');
        const threw = fakeClient({ update: () => { throw new Error('boom'); } });
        await expect(refundFreeStatementScan(threw.client, 'u1', 1, 'x')).resolves.toBe('error');
    });

    it('does not touch the limiter or the counter when nothing was spent', async () => {
        const { client, calls } = fakeClient({});
        await expect(refundFreeStatementScan(client, 'u1', 0, 'x')).resolves.toBe('nothing_to_refund');
        expect(calls.rpc).toEqual([]);
        expect(calls.update).toEqual([]);
    });
});

describe('analyze-bank-statement anonymous per-IP limit and CORS (web money check)', () => {
    const anonBlock = INDEX.slice(
        INDEX.indexOf('if (isAnonymousUser) {\n                const clientIp'),
        INDEX.indexOf('} else {\n            return errorResponse(\n                req,\n                new FunctionHttpError(401, \'Missing Authorization header.\''),
    );

    it('finds the anonymous per-IP block', () => {
        expect(anonBlock.length).toBeGreaterThan(100);
    });

    it('keys the anonymous bucket on a salted hash of the address, not the raw header', () => {
        expect(INDEX).toContain(
            "import { clientIpFrom, deriveIpSalt, hashIpForRateLimit, rateLimitKeyForIp } from '../_shared/clientIp.ts';",
        );
        expect(anonBlock).toContain('const clientIp = clientIpFrom(req.headers);');
        expect(anonBlock).toContain(
            '`anon-ip:${await hashIpForRateLimit(rateLimitKeyForIp(clientIp), await rateLimitIpSalt())}`',
        );
        // The raw, caller-controlled first x-forwarded-for hop is gone.
        expect(INDEX).not.toContain("req.headers.get('x-forwarded-for')");
        expect(INDEX).not.toMatch(/`anon-ip:\$\{clientIp\}`/);
    });

    it('allows 20 anonymous scans per hour per address, and still skips an unknown address', () => {
        expect(anonBlock).toContain(
            "[{ bucket: 'ai:statement:anon-ip:hour', limit: 20, windowSecs: 3600 }]",
        );
        expect(anonBlock).toMatch(/if \(clientIp\) \{\s+const ipLimited = await assertUserRateLimit\(/);
        // No 'unknown' fallback: an unknown address must not collapse every anonymous user into one bucket.
        expect(anonBlock).not.toContain("'unknown'");
    });

    it('derives the salt exactly as gemini-proxy does', () => {
        expect(INDEX).toContain(
            "ipSaltMemo = await deriveIpSalt(Deno.env.get('RATE_LIMIT_IP_SALT'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));",
        );
        const proxy = fs.readFileSync(
            path.join(__dirname, '..', 'supabase', 'functions', 'gemini-proxy', 'index.ts'),
            'utf8',
        );
        expect(proxy).toContain(
            "ipSaltMemo = await deriveIpSalt(Deno.env.get('RATE_LIMIT_IP_SALT'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));",
        );
    });

    it('allows the local website preview origin next to the live site', () => {
        const origins = INDEX.slice(INDEX.indexOf('const ALLOWED_ORIGINS = ['), INDEX.indexOf('];', INDEX.indexOf('const ALLOWED_ORIGINS')));
        expect(origins).toContain("'https://stashai.co.uk'");
        expect(origins).toContain("'https://www.stashai.co.uk'");
        expect(origins).toContain("'http://localhost:8766'");
    });
});

describe('analyze-bank-statement saves the web audit itself (website money check)', () => {
    const HELPER = fs.readFileSync(
        path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'webAuditPayload.ts'),
        'utf8',
    );
    const successReturns = [...INDEX.matchAll(/return jsonResponse\(\{\s+success: true,[\s\S]*?\}, 200, req\);/g)].map((m) => m[0]);

    it('imports the save helper and never calls the RPC itself', () => {
        expect(INDEX).toContain("import { maybeSaveWebAudit, type SavedWebAudit } from './webAuditPayload.ts';");
        // The only place that knows the RPC name is the helper.
        expect(INDEX).not.toContain('create_web_audit');
        expect(HELPER).toContain("'create_web_audit'");
        expect(HELPER).toMatch(/p_created_by: input\.userId,\s+p_payload: payload,/);
    });

    it('honours save_web_audit only for an anonymous caller, exactly true, with no Origin gate', () => {
        const flag = INDEX.match(/const wantWebAudit = [^;]+;/);
        expect(flag).not.toBeNull();
        expect(flag![0]).toBe('const wantWebAudit = isAnonymousUser && body.save_web_audit === true;');
        expect(flag![0]).not.toMatch(/origin/i);
        // The helper re-checks both, so a wiring slip cannot save for a real account.
        expect(HELPER).toContain('if (input.isAnonymousUser !== true || input.flag !== true) return null;');
        // isAnonymousUser comes from the verified user, never from the body.
        expect(INDEX).toContain('isAnonymousUser = user.is_anonymous === true;');
        expect(INDEX).not.toMatch(/body\.is_?[aA]nonymous/);
    });

    it('takes the currency from the server region map, never from the body', () => {
        expect(INDEX).not.toMatch(/body\.currency/);
        expect(INDEX).not.toMatch(/body\.currency_?[cC]ode/);
        const field = INDEX.slice(INDEX.indexOf('const webAuditField = async ('), INDEX.indexOf('if (reconciliation && reconciliation.ok === false)'));
        expect(field).toContain('regionCode,');
        expect(field).not.toMatch(/currency/i);
        expect(HELPER).toContain('GB: \'GBP\',');
        expect(HELPER).toContain('const currency = webAuditCurrencyFor(input.regionCode);');
        expect(HELPER).toContain('if (!currency || !isRecord(input.analysis)) return null;');
    });

    it('adds web_audit to the response only when the flag was honoured', () => {
        const field = INDEX.slice(INDEX.indexOf('const webAuditField = async ('), INDEX.indexOf('if (reconciliation && reconciliation.ok === false)'));
        expect(field).toMatch(/wantWebAudit\s+\?\s+\{\s+web_audit: await maybeSaveWebAudit\(\{/);
        expect(field).toMatch(/\}\s+:\s+\{\};/);
        expect(field).toContain('flag: body.save_web_audit,');
        expect(field).toContain('closingBalance,');
        expect(field).toContain('reconciliation,');
        // The key is written in exactly one place.
        expect(INDEX.match(/^\s+web_audit: /gm)).toHaveLength(1);
    });

    it('saves at every success site: the CSV path, the extraction rescue, the CSV fallback and the Gemini success', () => {
        expect(successReturns).toHaveLength(4);
        expect(INDEX.match(/success: true/g)).toHaveLength(4);
        for (const site of successReturns) {
            expect(site).toMatch(/\.\.\.\(await webAuditField\(\w+\)\),\s+\}, 200, req\);$/);
        }
        // The deterministic sites save the very analysis they return.
        expect(successReturns[0]).toContain('analysis: csvAnalysis,');
        expect(successReturns[0]).toContain('...(await webAuditField(csvAnalysis)),');
        expect(successReturns[1]).toContain('analysis: rescued,');
        expect(successReturns[1]).toContain('...(await webAuditField(rescued)),');
        expect(successReturns[2]).toContain('analysis: fallbackAnalysis,');
        expect(successReturns[2]).toContain('...(await webAuditField(fallbackAnalysis)),');
        expect(successReturns[3]).toContain('analysis,\n');
        expect(successReturns[3]).toContain('...(await webAuditField(analysis)),');
        expect(INDEX.match(/webAuditField\(/g)).toHaveLength(4);
    });

    it('saves only after the usable-analysis check, never an audit the refund path disowns', () => {
        // Gemini success: the refund-on-empty check comes first in the same block.
        const check = INDEX.indexOf('if (!isUsableStatementAnalysis(analysis)) {');
        const save = INDEX.indexOf('...(await webAuditField(analysis)),');
        expect(check).toBeGreaterThan(-1);
        expect(save).toBeGreaterThan(check);
        // And the helper itself refuses an unusable analysis before building anything.
        const helper = HELPER.slice(HELPER.indexOf('export async function maybeSaveWebAudit('));
        expect(helper.indexOf('isUsableStatementAnalysis(input.analysis)')).toBeGreaterThan(-1);
        expect(helper.indexOf('isUsableStatementAnalysis(input.analysis)')).toBeLessThan(helper.indexOf('buildWebAuditPayload(input)'));
        expect(helper.indexOf('buildWebAuditPayload(input)')).toBeLessThan(helper.indexOf("'create_web_audit'"));
    });

    it('wraps the save so a failure yields web_audit: null and never a 5xx', () => {
        const helper = HELPER.slice(HELPER.indexOf('export async function maybeSaveWebAudit('));
        // Outer try/catch around everything after the cheap guard, inner one per attempt.
        expect(helper).toMatch(/if \(input\.isAnonymousUser !== true[^\n]+\n\s+try \{/);
        expect(helper.match(/\} catch \(err\) \{/g)).toHaveLength(2);
        expect(helper).toContain("console.warn('[analyze-bank-statement] web audit save aborted'");
        expect(helper).toContain('for (let attempt = 1; attempt <= 2; attempt++) {');
        expect(helper).toContain('WEB_AUDIT_SAVE_TIMEOUT_MS');
        // It never rethrows.
        expect(helper).not.toMatch(/\bthrow\b/);
        // The helper is awaited inside the existing try, so a bug there would still
        // refund via the outer catch; the helper's own catch means it never gets there.
        expect(HELPER).toMatch(/Promise<SavedWebAudit \| null>/);
    });

    it('keeps the minimisation rules in the pure module', () => {
        expect(HELPER).toContain('export const WEB_AUDIT_MAX_ITEMIZED_ROWS = 120;');
        expect(HELPER).toContain('export const WEB_AUDIT_MAX_NAME_CHARS = 60;');
        expect(HELPER).toContain('merchant: clip(row.merchant, WEB_AUDIT_MAX_NAME_CHARS),');
        expect(HELPER).toContain('name: clip(sub.name, WEB_AUDIT_MAX_NAME_CHARS)');
        const code = HELPER.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
        expect(code).not.toMatch(/\bDeno\b/);
        expect(code).not.toMatch(/from 'https?:/);
    });

    it('keeps the earlier hardening next to it: hashed 20/h anonymous IP bucket and the local preview origin', () => {
        expect(INDEX).toContain("[{ bucket: 'ai:statement:anon-ip:hour', limit: 20, windowSecs: 3600 }]");
        expect(INDEX).toContain("'http://localhost:8766'");
        expect(INDEX).not.toContain("req.headers.get('x-forwarded-for')");
    });
});
