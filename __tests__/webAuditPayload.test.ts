/**
 * Website money check (stashai.co.uk): analyze-bank-statement itself persists
 * the audit behind the handoff code, from its own analysis, so a browser can
 * never mint a code with text of its own choosing. Pins
 * supabase/functions/analyze-bank-statement/webAuditPayload.ts: the region ->
 * currency map, the minimisation, the byte fit, and the save helper that must
 * never fail a scan. The index.ts wiring is pinned in
 * analyzeBankStatementFreeScan.test.ts; the RPC itself in
 * webAuditsMigration.test.ts.
 */
import {
    WEB_AUDIT_CODE_RE,
    WEB_AUDIT_MAX_ITEMIZED_ROWS,
    WEB_AUDIT_MAX_NAME_CHARS,
    WEB_AUDIT_MAX_PAYLOAD_BYTES,
    buildWebAuditPayload,
    maybeSaveWebAudit,
    minimiseWebAuditAnalysis,
    webAuditCurrencyFor,
} from '../supabase/functions/analyze-bank-statement/webAuditPayload';

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/** A usable analysis with `n` itemized rows, newest first, like the real builders. */
function analysisWith(n: number, extra: Record<string, unknown> = {}) {
    const rows = Array.from({ length: n }, (_, i) => {
        const day = new Date(Date.UTC(2026, 8, 28) - i * 86_400_000).toISOString().slice(0, 10);
        return {
            date: day,
            merchant: `Merchant ${i}`,
            amount: 10 + i,
            type: i % 7 === 0 ? 'income' : 'expense',
            category: 'Food',
            raw: `RAW NARRATIVE ${i}`,
            account: '12-34-56 12345678',
        };
    });
    return {
        subscriptions: [{ name: 'Netflix', amount: 10.99, frequency: 'monthly', billing_day: 3 }],
        observed_spending: [{ category: 'Food', monthly_average: 210.5 }],
        monthly_income_estimate: 1800,
        monthly_spend_estimate: 1200,
        insights: ['one', 'two', 'three'],
        warnings: ['a', 'b'],
        itemized_transactions: rows,
        ...extra,
    };
}

function fakeClient(responses: unknown[]) {
    const calls: { fn: string; args: Record<string, unknown> }[] = [];
    const queue = [...responses];
    return {
        calls,
        client: {
            rpc: (fn: string, args: Record<string, unknown>) => {
                calls.push({ fn, args });
                const next = queue.length > 0 ? queue.shift() : { data: null, error: { message: 'empty queue' } };
                if (typeof next === 'function') return (next as () => Promise<unknown>)() as never;
                return Promise.resolve(next) as never;
            },
        },
    };
}

const SAVED = { code: 'ABCDEFGHJK', expires_at: '2026-10-07T12:00:00+00:00' };
const ok = { data: SAVED, error: null };

const base = (over: Record<string, unknown> = {}) => ({
    userId: 'u1',
    isAnonymousUser: true,
    flag: true,
    analysis: analysisWith(5),
    closingBalance: { amount: 123.45, date: '2026-09-28' },
    reconciliation: { ok: true, net: -10, expectedNet: -10, delta: 0, deltaPct: 0 },
    regionCode: 'GB',
    ...over,
});

let warn: jest.SpyInstance;
beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

describe('currency comes from the server region map, never from the body', () => {
    it.each(['GB', 'gb', ' GB '])('%j -> GBP', (region) => {
        expect(webAuditCurrencyFor(region)).toBe('GBP');
    });

    it.each(['', ' ', undefined, null, 5, 'US', 'XX', 'constructor', '__proto__', 'toString'])(
        '%j -> null (not saved)',
        (region) => {
            expect(webAuditCurrencyFor(region)).toBeNull();
        },
    );
});

describe('minimiseWebAuditAnalysis', () => {
    it('keeps the newest 120 itemized rows, whatever order they arrive in', () => {
        const a = analysisWith(200);
        const shuffled = [...a.itemized_transactions].reverse();   // oldest first
        const out = minimiseWebAuditAnalysis({ ...a, itemized_transactions: shuffled });
        const rows = out.itemized_transactions as { date: string }[];
        expect(rows).toHaveLength(WEB_AUDIT_MAX_ITEMIZED_ROWS);
        expect(WEB_AUDIT_MAX_ITEMIZED_ROWS).toBe(120);
        expect(rows[0].date).toBe(a.itemized_transactions[0].date);
        expect(rows[119].date).toBe(a.itemized_transactions[119].date);
        const dates = rows.map((r) => r.date);
        expect([...dates].sort().reverse()).toEqual(dates);
    });

    it('reduces every row to { date, merchant, amount, type, category }', () => {
        const out = minimiseWebAuditAnalysis(analysisWith(3));
        for (const row of out.itemized_transactions as Record<string, unknown>[]) {
            expect(Object.keys(row).sort()).toEqual(['amount', 'category', 'date', 'merchant', 'type']);
        }
        expect(JSON.stringify(out)).not.toContain('RAW NARRATIVE');
        expect(JSON.stringify(out)).not.toContain('12345678');
    });

    it('trims merchant and subscription name to 60 characters', () => {
        expect(WEB_AUDIT_MAX_NAME_CHARS).toBe(60);
        const out = minimiseWebAuditAnalysis(analysisWith(1, {
            itemized_transactions: [{ date: '2026-09-01', merchant: `  ${'M'.repeat(90)}  `, amount: 1, type: 'expense', category: 'Other' }],
            subscriptions: [{ name: 'S'.repeat(80), amount: 5, frequency: 'monthly' }, { name: '  Spotify  ', amount: 11 }],
        }));
        expect((out.itemized_transactions as { merchant: string }[])[0].merchant).toBe('M'.repeat(60));
        const subs = out.subscriptions as { name: string; amount: number }[];
        expect(subs[0].name).toBe('S'.repeat(60));
        expect(subs[0]).toEqual({ name: 'S'.repeat(60), amount: 5, frequency: 'monthly' });
        expect(subs[1].name).toBe('Spotify');
    });

    it('cuts by code point, so an emoji is never split into a lone surrogate', () => {
        const merchant = `${'A'.repeat(59)}\u{1F600}B`;
        const out = minimiseWebAuditAnalysis(analysisWith(1, {
            itemized_transactions: [{ date: '2026-09-01', merchant, amount: 1, type: 'expense', category: 'Other' }],
        }));
        const cut = (out.itemized_transactions as { merchant: string }[])[0].merchant;
        expect(cut).toBe(`${'A'.repeat(59)}\u{1F600}`);
        expect(Array.from(cut)).toHaveLength(60);
        expect(() => encodeURIComponent(cut)).not.toThrow();   // throws on a lone surrogate
    });

    it('drops NUL (jsonb rejects it) and non-object rows', () => {
        const out = minimiseWebAuditAnalysis(analysisWith(1, {
            itemized_transactions: [
                { date: '2026-09-02', merchant: 'Te\u0000sco', amount: 2, type: 'expense', category: 'Food' },
                null, 'x', 7, [],
            ],
        }));
        expect(out.itemized_transactions).toEqual([
            { date: '2026-09-02', merchant: 'Tesco', amount: 2, type: 'expense', category: 'Food' },
        ]);
    });

    it('keeps everything else as-is and leaves an absent itemized list absent', () => {
        const a = analysisWith(4, { months_covered: 1.5, date_range: { from: '2026-08-01', to: '2026-09-28' } });
        const out = minimiseWebAuditAnalysis(a);
        for (const key of ['observed_spending', 'monthly_income_estimate', 'monthly_spend_estimate', 'insights', 'warnings', 'months_covered', 'date_range']) {
            expect(out[key]).toEqual((a as Record<string, unknown>)[key]);
        }
        const { itemized_transactions: _omit, ...withoutItemized } = a;
        expect('itemized_transactions' in minimiseWebAuditAnalysis(withoutItemized)).toBe(false);
    });

    it('returns a copy: the analysis sent to the browser is never mutated', () => {
        const a = analysisWith(200);
        const before = JSON.stringify(a);
        minimiseWebAuditAnalysis(a);
        expect(JSON.stringify(a)).toBe(before);
    });
});

describe('buildWebAuditPayload', () => {
    it('is { v: 1, analysis, closing_balance, reconciliation, currency_code }', () => {
        const payload = buildWebAuditPayload({
            analysis: analysisWith(3),
            closingBalance: { amount: 50, date: '2026-09-28' },
            reconciliation: { ok: null, net: 1, expectedNet: null, delta: null, deltaPct: null },
            regionCode: 'GB',
        });
        expect(payload).not.toBeNull();
        expect(Object.keys(payload!).sort()).toEqual(['analysis', 'closing_balance', 'currency_code', 'reconciliation', 'v']);
        expect(payload!.v).toBe(1);
        expect(payload!.currency_code).toBe('GBP');
        expect(payload!.closing_balance).toEqual({ amount: 50, date: '2026-09-28' });
        expect(payload!.reconciliation).toEqual({ ok: null, net: 1, expectedNet: null, delta: null, deltaPct: null });
        expect((payload!.analysis.itemized_transactions as unknown[])).toHaveLength(3);
    });

    it('turns missing balance / reconciliation into null (PDF and screenshot runs)', () => {
        const payload = buildWebAuditPayload({ analysis: analysisWith(1), closingBalance: undefined, reconciliation: null, regionCode: 'GB' });
        expect(payload!.closing_balance).toBeNull();
        expect(payload!.reconciliation).toBeNull();
    });

    it('is null for an unknown or missing region and for a non-object analysis', () => {
        expect(buildWebAuditPayload({ analysis: analysisWith(1), closingBalance: null, reconciliation: null, regionCode: 'US' })).toBeNull();
        expect(buildWebAuditPayload({ analysis: analysisWith(1), closingBalance: null, reconciliation: null, regionCode: '' })).toBeNull();
        for (const analysis of [null, undefined, 'x', 5, [] as unknown]) {
            expect(buildWebAuditPayload({ analysis, closingBalance: null, reconciliation: null, regionCode: 'GB' })).toBeNull();
        }
    });

    it('fits the byte budget by dropping the OLDEST itemized rows first', () => {
        const fat = analysisWith(120, { insights: ['x'.repeat(40_000)] });
        const full = buildWebAuditPayload({ analysis: analysisWith(120), closingBalance: null, reconciliation: null, regionCode: 'GB' });
        expect((full!.analysis.itemized_transactions as unknown[])).toHaveLength(120);
        const fitted = buildWebAuditPayload({ analysis: fat, closingBalance: null, reconciliation: null, regionCode: 'GB' });
        expect(fitted).not.toBeNull();
        expect(bytes(fitted)).toBeLessThanOrEqual(WEB_AUDIT_MAX_PAYLOAD_BYTES);
        const kept = fitted!.analysis.itemized_transactions as { date: string }[];
        expect(kept.length).toBeGreaterThan(0);
        expect(kept.length).toBeLessThan(120);
        // The survivors are the newest rows, in order.
        expect(kept.map((r) => r.date)).toEqual(fat.itemized_transactions.slice(0, kept.length).map((r) => r.date));
    });

    it('is null when it cannot fit even with no itemized rows', () => {
        const huge = analysisWith(10, { insights: ['x'.repeat(WEB_AUDIT_MAX_PAYLOAD_BYTES + 1000)] });
        expect(buildWebAuditPayload({ analysis: huge, closingBalance: null, reconciliation: null, regionCode: 'GB' })).toBeNull();
        const { itemized_transactions: _omit, ...noRows } = huge;
        expect(buildWebAuditPayload({ analysis: noRows, closingBalance: null, reconciliation: null, regionCode: 'GB' })).toBeNull();
    });

    it('budgets well under the 65536-byte table cap (jsonb is bigger than its text)', () => {
        expect(WEB_AUDIT_MAX_PAYLOAD_BYTES).toBeLessThanOrEqual(56_000);
        expect(WEB_AUDIT_MAX_PAYLOAD_BYTES).toBeLessThan(65_536);
    });
});

describe('maybeSaveWebAudit: who and when', () => {
    it('saves for an anonymous caller that sent the flag, via the service-role RPC', async () => {
        const { client, calls } = fakeClient([ok]);
        const out = await maybeSaveWebAudit({ serviceClient: client, ...base() });
        expect(out).toEqual(SAVED);
        expect(calls).toHaveLength(1);
        expect(calls[0].fn).toBe('create_web_audit');
        expect(Object.keys(calls[0].args).sort()).toEqual(['p_created_by', 'p_payload']);
        expect(calls[0].args.p_created_by).toBe('u1');
        const payload = calls[0].args.p_payload as Record<string, unknown>;
        expect(payload.v).toBe(1);
        expect(payload.currency_code).toBe('GBP');
        expect(WEB_AUDIT_CODE_RE.test(SAVED.code)).toBe(true);
    });

    it('never saves for a real (non-anonymous) account, even with the flag', async () => {
        const { client, calls } = fakeClient([ok]);
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base({ isAnonymousUser: false }) })).resolves.toBeNull();
        expect(calls).toHaveLength(0);
    });

    it.each([[false], ['true'], [1], [undefined], [null]])('does nothing unless the flag is exactly true (%j)', async (flag) => {
        const { client, calls } = fakeClient([ok]);
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base({ flag }) })).resolves.toBeNull();
        expect(calls).toHaveLength(0);
    });

    it('does not save an analysis the refund path disowns (nothing usable)', async () => {
        const { client, calls } = fakeClient([ok]);
        const empty = { subscriptions: [], observed_spending: [], itemized_transactions: [], monthly_income_estimate: 0, monthly_spend_estimate: 0 };
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base({ analysis: empty }) })).resolves.toBeNull();
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base({ analysis: null }) })).resolves.toBeNull();
        expect(calls).toHaveLength(0);
    });

    it('does not save for an unknown or missing region', async () => {
        const { client, calls } = fakeClient([ok]);
        for (const regionCode of ['US', '', undefined, 'ZZ']) {
            await expect(maybeSaveWebAudit({ serviceClient: client, ...base({ regionCode }) })).resolves.toBeNull();
        }
        expect(calls).toHaveLength(0);
    });

    it('does not mutate the analysis it was given', async () => {
        const { client } = fakeClient([ok]);
        const analysis = analysisWith(200);
        const before = JSON.stringify(analysis);
        await maybeSaveWebAudit({ serviceClient: client, ...base({ analysis }) });
        expect(JSON.stringify(analysis)).toBe(before);
    });
});

describe('maybeSaveWebAudit: a save failure never fails the scan', () => {
    it('retries once after a transient error, then returns the code', async () => {
        const { client, calls } = fakeClient([{ data: null, error: { message: 'fetch failed', code: '08006' } }, ok]);
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base() })).resolves.toEqual(SAVED);
        expect(calls).toHaveLength(2);
    });

    it('returns null after one retry, never throws', async () => {
        const { client, calls } = fakeClient([
            { data: null, error: { message: 'boom' } },
            { data: null, error: { message: 'boom' } },
            ok,
        ]);
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base() })).resolves.toBeNull();
        expect(calls).toHaveLength(2);   // one try + one retry, not three
    });

    it('swallows a thrown client (network) and retries once', async () => {
        const { client, calls } = fakeClient([
            () => { throw new Error('socket hang up'); },
            () => Promise.reject(new Error('socket hang up')),
        ]);
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base() })).resolves.toBeNull();
        expect(calls).toHaveLength(2);
    });

    it.each([
        'web_audit_rate_limited',
        'web_audit_payload_too_large',
        'web_audit_invalid_payload',
        'web_audit_missing_creator',
    ])('does not retry the deterministic raise %s', async (message) => {
        const { client, calls } = fakeClient([{ data: null, error: { message } }, ok]);
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base() })).resolves.toBeNull();
        expect(calls).toHaveLength(1);
    });

    it.each([
        ['no data', { data: null, error: null }],
        ['a code outside the alphabet', { data: { code: 'AAAAAAAAAI', expires_at: 'x' }, error: null }],
        ['a short code', { data: { code: 'ABC', expires_at: 'x' }, error: null }],
        ['no expiry', { data: { code: 'ABCDEFGHJK' }, error: null }],
    ])('answers null (no retry) for an unexpected RPC result: %s', async (_label, response) => {
        const { client, calls } = fakeClient([response, ok]);
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base() })).resolves.toBeNull();
        expect(calls).toHaveLength(1);
    });

    it('gives up on a hung RPC instead of hanging the response', async () => {
        jest.useFakeTimers();
        const never = () => new Promise(() => {});
        const { client, calls } = fakeClient([never, never]);
        const pending = maybeSaveWebAudit({ serviceClient: client, ...base() });
        await jest.advanceTimersByTimeAsync(9_000);
        await expect(pending).resolves.toBeNull();
        expect(calls).toHaveLength(2);
    });

    it('logs a label only: no payload, no merchant text, no error message or details', async () => {
        const secret = 'SECRET MERCHANT 4929 1234';
        const analysis = analysisWith(2, {
            itemized_transactions: [{ date: '2026-09-01', merchant: secret, amount: 3, type: 'expense', category: 'Food' }],
        });
        const { client } = fakeClient([
            { data: null, error: { message: `invalid input syntax for type json near "${secret}"`, code: '22P02', details: secret } },
            { data: null, error: { message: `Token "${secret}" is invalid`, details: secret } },
        ]);
        await maybeSaveWebAudit({ serviceClient: client, ...base({ analysis }) });
        expect(warn).toHaveBeenCalled();
        const logged = JSON.stringify(warn.mock.calls);
        expect(logged).not.toContain('SECRET');
        expect(logged).not.toContain('4929');
        expect(logged).toContain('pg:22P02');
    });

    it('does not even throw when the analysis cannot be serialised', async () => {
        const { client, calls } = fakeClient([ok]);
        const cyclic: Record<string, unknown> = analysisWith(2);
        cyclic.self = cyclic;
        await expect(maybeSaveWebAudit({ serviceClient: client, ...base({ analysis: cyclic }) })).resolves.toBeNull();
        expect(calls).toHaveLength(0);
    });
});
