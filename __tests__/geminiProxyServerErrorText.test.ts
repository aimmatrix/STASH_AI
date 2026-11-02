/**
 * A gemini-proxy 5xx that matches no known contract (the generic 500
 * "Internal server error", an upstream 502) is the service failing, so Atlas
 * says "temporarily unavailable" — not "check your internet", which sent
 * people to fix a connection that was fine (Sentry GA-G, 2 Nov 2026 audit).
 */
import { FunctionsHttpError } from '@supabase/supabase-js';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { getFinancialAdvice } from '../lib/gemini_v2';

jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn(), auth: { getUser: jest.fn(), getSession: jest.fn() }, rpc: jest.fn() },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2.3.0', nativeBuildVersion: '140' }));
jest.mock('@supabase/supabase-js', () => ({ FunctionsHttpError: class FunctionsHttpError extends Error {} }));

const invokeMock = invokeAuthedFunction as jest.Mock;
const UNAVAILABLE = "I'm temporarily unavailable. Please try again in a moment.";
const NETWORK = "I'm having trouble connecting right now. Please check your internet or try again later.";

function httpError(status: number, body: unknown) {
    return Object.assign(new (FunctionsHttpError as any)('non-2xx'), {
        context: { status, clone: () => ({ json: () => Promise.resolve(body) }) },
    });
}

beforeEach(() => {
    invokeMock.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it.each([
    [500, { error: 'Internal server error' }],
    [502, { error: 'Exchange rate API error: 404' }],
    [504, {}],
])('a %i with no known contract reads as unavailable, not a connection problem', async (status, body) => {
    invokeMock.mockResolvedValue({ data: null, error: httpError(status, body) });
    await expect(getFinancialAdvice([], '{}', 'hi')).resolves.toBe(UNAVAILABLE);
});

it('a request that never reached the server still reads as a connection problem', async () => {
    invokeMock.mockRejectedValue(new TypeError('Network request failed'));
    await expect(getFinancialAdvice([], '{}', 'hi')).resolves.toBe(NETWORK);
});
