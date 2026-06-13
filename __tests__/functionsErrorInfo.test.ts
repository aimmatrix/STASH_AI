/**
 * __tests__/functionsErrorInfo.test.ts
 *
 * Coverage for lib/functionsErrorInfo — extracting HTTP status + server error
 * code from the loose error shapes `supabase.functions.invoke()` produces:
 *   - non-object / null errors yield {}
 *   - top-level status/code fields win when present
 *   - FunctionsHttpError shape: status read from `context` (the raw Response)
 *   - `code` parsed from the cloned response JSON body
 *   - already-consumed body (clone().json() throws) is tolerated
 *   - isProRequiredError: 402 status or pro_required code → true, else false
 */

import { getFunctionsErrorInfo, isProRequiredError } from '../lib/functionsErrorInfo';

/** Minimal stand-in for the Response that FunctionsHttpError stores in `context`. */
function fakeResponse(status: number, body?: unknown, opts: { consumed?: boolean } = {}) {
    return {
        status,
        clone: () => ({
            json: () =>
                opts.consumed
                    ? Promise.reject(new TypeError('Already read'))
                    : Promise.resolve(body),
        }),
    };
}

describe('getFunctionsErrorInfo', () => {
    it('returns {} for null, string, and number errors', async () => {
        expect(await getFunctionsErrorInfo(null)).toEqual({});
        expect(await getFunctionsErrorInfo('boom')).toEqual({});
        expect(await getFunctionsErrorInfo(42)).toEqual({});
    });

    it('reads top-level status and code when present', async () => {
        const info = await getFunctionsErrorInfo({ status: 402, code: 'pro_required' });
        expect(info).toEqual({ status: 402, code: 'pro_required' });
    });

    it('falls back to context.status for FunctionsHttpError shapes', async () => {
        const error = { message: 'Edge Function returned a non-2xx status code', context: fakeResponse(402) };
        const info = await getFunctionsErrorInfo(error);
        expect(info.status).toBe(402);
    });

    it('parses code from the cloned response body', async () => {
        const error = { context: fakeResponse(403, { error: 'nope', code: 'pro_required' }) };
        const info = await getFunctionsErrorInfo(error);
        expect(info).toEqual({ status: 403, code: 'pro_required' });
    });

    it('tolerates an already-consumed response body', async () => {
        const error = { context: fakeResponse(402, undefined, { consumed: true }) };
        const info = await getFunctionsErrorInfo(error);
        expect(info).toEqual({ status: 402, code: undefined });
    });

    it('ignores non-string code and non-numeric status', async () => {
        const info = await getFunctionsErrorInfo({ status: '402', code: 7 });
        expect(info).toEqual({ status: undefined, code: undefined });
    });
});

describe('isProRequiredError', () => {
    it('is true for HTTP 402 via context', async () => {
        expect(await isProRequiredError({ context: fakeResponse(402) })).toBe(true);
    });

    it('is true for a pro_required body code', async () => {
        expect(await isProRequiredError({ context: fakeResponse(403, { code: 'pro_required' }) })).toBe(true);
    });

    it('is false for other failures', async () => {
        expect(await isProRequiredError({ context: fakeResponse(500, { error: 'kaboom' }) })).toBe(false);
        expect(await isProRequiredError(new Error('network down'))).toBe(false);
        expect(await isProRequiredError(null)).toBe(false);
    });
});
