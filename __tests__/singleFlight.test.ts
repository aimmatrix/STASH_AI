// uuid is ESM-only under jest — covered by the shared automatic mock in
// __mocks__/uuid.js; no per-file jest.mock needed.
import { makeKeyedSingleFlight, makeSingleFlight } from '../lib/singleFlight';
import { isDuplicateTxnInsertError, mintTxnExternalId, TXN_EXTERNAL_ID_PREFIX } from '../lib/txnIdempotency';

describe('makeSingleFlight', () => {
    it('shares the promise across concurrent calls — fn runs once', async () => {
        let runs = 0;
        let release!: (v: string) => void;
        const gate = new Promise<string>(r => { release = r; });
        const fn = makeSingleFlight(async () => { runs++; return gate; });

        const a = fn();
        const b = fn(); // same tick — the double-tap case
        release('done');
        expect(await a).toBe('done');
        expect(await b).toBe('done');
        expect(runs).toBe(1);
    });

    it('allows a fresh run after the previous one settles (retry after failure)', async () => {
        let runs = 0;
        const fn = makeSingleFlight(async () => {
            runs++;
            if (runs === 1) throw new Error('boom');
            return 'ok';
        });
        await expect(fn()).rejects.toThrow('boom');
        await expect(fn()).resolves.toBe('ok');
        expect(runs).toBe(2);
    });

    it('a synchronous throw inside fn still clears the claim', async () => {
        let runs = 0;
        const fn = makeSingleFlight(async () => {
            runs++;
            throw new Error('sync-ish');
        });
        await expect(fn()).rejects.toThrow();
        await expect(fn()).rejects.toThrow();
        expect(runs).toBe(2); // not wedged
    });
});

describe('makeKeyedSingleFlight', () => {
    it('dedupes per key, not globally', async () => {
        const runsByKey: Record<string, number> = { a: 0, b: 0 };
        const run = makeKeyedSingleFlight<string>();
        let releaseA!: (v: string) => void;
        const gateA = new Promise<string>(r => { releaseA = r; });

        const p1 = run('a', async () => { runsByKey.a++; return gateA; });
        const p2 = run('a', async () => { runsByKey.a++; return 'second'; });
        const p3 = run('b', async () => { runsByKey.b++; return 'b-ran'; });

        releaseA('a-ran');
        expect(await p1).toBe('a-ran');
        expect(await p2).toBe('a-ran'); // second 'a' call never ran
        expect(await p3).toBe('b-ran');
        expect(runsByKey).toEqual({ a: 1, b: 1 });
    });
});

describe('txnIdempotency', () => {
    it('mints prefixed, unique ids', () => {
        const a = mintTxnExternalId();
        const b = mintTxnExternalId();
        expect(a.startsWith(TXN_EXTERNAL_ID_PREFIX)).toBe(true);
        expect(a).not.toBe(b);
        expect(a.length).toBeGreaterThan(TXN_EXTERNAL_ID_PREFIX.length + 30);
    });

    it('recognizes 23505 on the dedup index via message or details', () => {
        expect(isDuplicateTxnInsertError({
            code: '23505',
            message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"',
        })).toBe(true);
        expect(isDuplicateTxnInsertError({
            code: '23505',
            message: 'duplicate key value',
            details: 'Key (user_id, external_id)=(…) conflicts on idx_transactions_user_external_id',
        })).toBe(true);
    });

    it('accepts a bare 23505 only when the caller vouches it sent an external_id', () => {
        const bare = { code: '23505', message: 'duplicate key value violates a constraint' };
        expect(isDuplicateTxnInsertError(bare)).toBe(false);
        expect(isDuplicateTxnInsertError(bare, { sentExternalId: true })).toBe(true);
    });

    it('never matches non-unique-violation errors', () => {
        expect(isDuplicateTxnInsertError({ code: '23502', message: 'null value in column' }, { sentExternalId: true })).toBe(false);
        expect(isDuplicateTxnInsertError(null)).toBe(false);
        expect(isDuplicateTxnInsertError(undefined)).toBe(false);
    });
});
