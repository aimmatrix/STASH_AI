/**
 * Atlas free-message idempotency, client half: getAtlasResponse sends the
 * caller's `atlas_request_id`, the SAME id on a tap-to-retry of the same
 * message, and nothing at all when no id is given (old call sites, voice).
 * A 409 expired / conflict from the proxy is recovered once with a fresh id.
 */
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() }, from: jest.fn() } }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

import { FunctionsHttpError } from '@supabase/supabase-js';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, isAtlasErrorReply, newAtlasRequestId, type AtlasFinancialContext } from '../lib/gemini_v2';
import {
    ATLAS_REQUEST_CONFLICT_ERROR,
    ATLAS_REQUEST_EXPIRED_ERROR,
    isAtlasRequestId,
    isAtlasRequestIdRejected,
} from '../lib/atlasRequest';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const CONTEXT = {
    user_name: 'Amina', wallet_balance: 1200, monthly_income: 3000, currency_symbol: '£', currency_code: 'GBP', region: 'GB',
    safe_to_spend_today: 42, true_safe_to_spend: 42, spent_this_month: 800, total_locked_in_pots: 250,
    upcoming_obligations_total: 0, pots: [], goals: [], upcoming_obligations: [], all_obligations: [], financial_personality: null,
} as unknown as AtlasFinancialContext;

/** A REAL FunctionsHttpError instance, as supabase.functions.invoke returns for a non-2xx. */
function httpError(status: number, body: unknown) {
    const e = new FunctionsHttpError('Edge Function returned a non-2xx status code') as unknown as Record<string, unknown>;
    e.context = { status, clone: () => ({ json: () => Promise.resolve(body) }) };
    return e;
}

function payloadOf(callIndex: number): Record<string, unknown> {
    return (invokeMock.mock.calls[callIndex][1] as { body: { payload: Record<string, unknown> } }).body.payload;
}

const OK = { data: { result: '{"type":"chat","text_reply":"All good."}' }, error: null };

beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(OK as never);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('newAtlasRequestId', () => {
    it('mints a uuid v4, a different one each time', () => {
        const a = newAtlasRequestId();
        const b = newAtlasRequestId();
        expect(a).toMatch(UUID_V4);
        expect(isAtlasRequestId(a)).toBe(true);
        expect(a).not.toBe(b);
    });
    it('isAtlasRequestId rejects anything that is not a uuid string', () => {
        for (const bad of [undefined, null, 5, '', 'turn-ref-12345678', {}, ['x'], '3f2b8c1e5a4d4e7b9c100a1b2c3d4e5f']) {
            expect(isAtlasRequestId(bad)).toBe(false);
        }
    });
});

describe('atlas_request_id on the wire', () => {
    it('is sent as payload.atlas_request_id when the caller supplies one', async () => {
        const id = newAtlasRequestId();
        await getAtlasResponse([], CONTEXT, 'Can I afford a coffee?', 'atlas', { requestId: id });
        expect(payloadOf(0).atlas_request_id).toBe(id);
    });

    it('is also sent on a Solon TEXT turn (it spends the same free Atlas message)', async () => {
        const id = newAtlasRequestId();
        await getAtlasResponse([], CONTEXT, 'Should I buy it?', 'solon', { requestId: id });
        expect(payloadOf(0).atlas_request_id).toBe(id);
    });

    it('a tap-to-retry that reuses the id sends the SAME id both times', async () => {
        const id = newAtlasRequestId();
        invokeMock.mockResolvedValueOnce({ data: null, error: httpError(504, { error: 'timeout' }) } as never);
        const first = await getAtlasResponse([], CONTEXT, 'Can I afford a coffee?', 'atlas', { requestId: id });
        expect(isAtlasErrorReply(first)).toBe(true);
        await getAtlasResponse([], CONTEXT, 'Can I afford a coffee?', 'atlas', { requestId: id });
        expect(invokeMock).toHaveBeenCalledTimes(2);
        expect(payloadOf(0).atlas_request_id).toBe(id);
        expect(payloadOf(1).atlas_request_id).toBe(id);
    });

    it('is absent (legacy path, byte-identical payload) when no id is given', async () => {
        await getAtlasResponse([], CONTEXT, 'hi', 'atlas');
        await getAtlasResponse([], CONTEXT, 'hi', 'atlas', {});
        for (const i of [0, 1]) expect(payloadOf(i)).not.toHaveProperty('atlas_request_id');
    });

    it('a malformed id is dropped, never sent', async () => {
        await getAtlasResponse([], CONTEXT, 'hi', 'atlas', { requestId: 'turn-ref-12345678' });
        expect(payloadOf(0)).not.toHaveProperty('atlas_request_id');
    });

    it('a voice call never sends one (its own free-call gate)', async () => {
        await getAtlasResponse([], CONTEXT, 'Hello', 'solon', { voiceCall: true, requestId: newAtlasRequestId() });
        expect(payloadOf(0)).not.toHaveProperty('atlas_request_id');
    });
});

describe('409 recovery', () => {
    it.each([
        ['expired', ATLAS_REQUEST_EXPIRED_ERROR],
        ['conflict', ATLAS_REQUEST_CONFLICT_ERROR],
    ])('a 409 %s is retried ONCE with a fresh id', async (_n, code) => {
        const id = newAtlasRequestId();
        invokeMock.mockResolvedValueOnce({ data: null, error: httpError(409, { error: code }) } as never);
        const res = await getAtlasResponse([], CONTEXT, 'Can I afford a coffee?', 'atlas', { requestId: id });
        expect(isAtlasErrorReply(res)).toBe(false);
        expect(invokeMock).toHaveBeenCalledTimes(2);
        expect(payloadOf(0).atlas_request_id).toBe(id);
        const fresh = payloadOf(1).atlas_request_id;
        expect(fresh).toMatch(UUID_V4);
        expect(fresh).not.toBe(id);
    });

    it('does not loop: a second 409 surfaces as the normal error reply', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(409, { error: ATLAS_REQUEST_EXPIRED_ERROR }) } as never);
        const res = await getAtlasResponse([], CONTEXT, 'hi', 'atlas', { requestId: newAtlasRequestId() });
        expect(isAtlasErrorReply(res)).toBe(true);
        expect(invokeMock).toHaveBeenCalledTimes(2);
    });

    it('never retries a 409 when the call carried no id', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(409, { error: ATLAS_REQUEST_EXPIRED_ERROR }) } as never);
        const res = await getAtlasResponse([], CONTEXT, 'hi', 'atlas');
        expect(isAtlasErrorReply(res)).toBe(true);
        expect(invokeMock).toHaveBeenCalledTimes(1);
    });

    it('other errors are not retried', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(429, { error: 'atlas_quota_exceeded' }) } as never);
        await expect(getAtlasResponse([], CONTEXT, 'hi', 'atlas', { requestId: newAtlasRequestId() }))
            .rejects.toThrow('ATLAS_QUOTA');
        expect(invokeMock).toHaveBeenCalledTimes(1);
    });

    it('isAtlasRequestIdRejected recognises exactly the two 409 strings', () => {
        expect(isAtlasRequestIdRejected(new Error('atlas_request_expired'))).toBe(true);
        expect(isAtlasRequestIdRejected(new Error('atlas_request_conflict'))).toBe(true);
        expect(isAtlasRequestIdRejected(new Error('ATLAS_QUOTA'))).toBe(false);
        expect(isAtlasRequestIdRejected(null)).toBe(false);
    });
});
