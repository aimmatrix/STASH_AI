/**
 * Voice cannot render a friendly error sentence.
 *
 * Text chat swaps a failed brain call for copy like "I'm temporarily
 * unavailable" and puts it in a bubble. A live call has no bubble — speaking
 * that sentence as though it were an answer is worse than silence, and it used
 * to force lib/voiceTurnLogic.ts to STRING-MATCH those sentences to tell a
 * failure from a reply. So a voice turn throws AtlasBrainError instead.
 *
 * Also pins the telemetry rule: genuine failures reach Sentry, expected product
 * states (daily cap, Pro gate, offline) never do.
 */

jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));

jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn(async () => null),
}));

jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import * as Sentry from '@sentry/react-native';
import { invokeAuthedFunction } from '../lib/functionAuth';
import {
    AtlasBrainError,
    getAtlasResponse,
    isAtlasBrainError,
    isAtlasErrorReply,
    type AtlasFinancialContext,
} from '../lib/gemini_v2';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;
const captureMock = Sentry.captureException as jest.Mock;

const ctx: AtlasFinancialContext = {
    user_name: 'Amina',
    wallet_balance: 1200,
    monthly_income: 3000,
    currency_symbol: '£',
    currency_code: 'GBP',
    region: 'GB',
    safe_to_spend_today: 42,
    true_safe_to_spend: 42,
    spent_this_month: 800,
    total_locked_in_pots: 250,
    upcoming_obligations_total: 0,
    pots: [],
    goals: [],
    upcoming_obligations: [],
    all_obligations: [],
    financial_personality: null,
} as AtlasFinancialContext;

const failWith = (sentinel: string) => {
    invokeMock.mockRejectedValue(new Error(sentinel));
};

beforeEach(() => {
    invokeMock.mockReset();
    captureMock.mockClear();
});

describe('getAtlasResponse — voice turns throw a typed error', () => {
    it.each([
        ['SERVICE_UNAVAILABLE', 'service_unavailable'],
        ['SERVER_CONFIG', 'server_config'],
        ['AUTH_ERROR', 'auth'],
        ['RATE_LIMIT', 'rate_limit'],
        ['PRO_REQUIRED', 'pro_required'],
        ['ATLAS_TIMEOUT', 'timeout'],
        ['something nobody mapped', 'unknown'],
    ])('%s → AtlasBrainError kind "%s"', async (sentinel, kind) => {
        failWith(sentinel);
        await expect(
            getAtlasResponse([], ctx, 'hi', 'solon', { voiceCall: true }),
        ).rejects.toMatchObject({ name: 'AtlasBrainError', kind });
    });

    it('throws an instance the call loop can narrow with instanceof', async () => {
        failWith('SERVICE_UNAVAILABLE');
        const err = await getAtlasResponse([], ctx, 'hi', 'solon', { voiceCall: true })
            .then(() => null, (e) => e);
        expect(err).toBeInstanceOf(AtlasBrainError);
        expect(isAtlasBrainError(err)).toBe(true);
    });
});

describe('getAtlasResponse — text chat is unchanged', () => {
    it('passes cancellation to the transport and discards a late successful reply without reporting an error', async () => {
        const controller = new AbortController();
        invokeMock.mockImplementationOnce(async (_name, options) => {
            expect(options?.signal).toBe(controller.signal);
            controller.abort();
            return { data: { result: JSON.stringify({ type: 'chat', text_reply: 'late reply' }) }, error: null };
        });
        await expect(getAtlasResponse([], ctx, 'hi', 'atlas', { signal: controller.signal }))
            .rejects.toMatchObject({ name: 'AbortError' });
        expect(captureMock).not.toHaveBeenCalled();
    });

    it('does not send a cancelled request to the server', async () => {
        const controller = new AbortController();
        controller.abort();
        await expect(getAtlasResponse([], ctx, 'hi', 'atlas', { signal: controller.signal }))
            .rejects.toMatchObject({ name: 'AbortError' });
        expect(invokeMock).not.toHaveBeenCalled();
        expect(captureMock).not.toHaveBeenCalled();
    });

    it('still RETURNS a friendly error reply rather than throwing', async () => {
        failWith('SERVICE_UNAVAILABLE');
        const reply = await getAtlasResponse([], ctx, 'hi', 'atlas');
        expect(isAtlasErrorReply(reply)).toBe(true);
        expect(isAtlasErrorReply(reply) && reply.code).toBe('SERVICE_UNAVAILABLE');
    });

    it('still rethrows ATLAS_QUOTA untouched — it is control flow, not a failure', async () => {
        failWith('ATLAS_QUOTA');
        await expect(getAtlasResponse([], ctx, 'hi', 'atlas')).rejects.toThrow('ATLAS_QUOTA');
        expect(captureMock).not.toHaveBeenCalled();
    });
});

describe('AI failures reach Sentry — but only the real ones', () => {
    it.each(['SERVICE_UNAVAILABLE', 'SERVER_CONFIG', 'AUTH_ERROR', 'weird unmapped blowup'])(
        'reports %s',
        async (sentinel) => {
            failWith(sentinel);
            await getAtlasResponse([], ctx, 'hi', 'atlas');
            expect(captureMock).toHaveBeenCalledTimes(1);
            expect(captureMock.mock.calls[0][1]).toMatchObject({
                tags: expect.objectContaining({ ai_action: 'atlas_chat' }),
            });
        },
    );

    it.each(['RATE_LIMIT', 'PRO_REQUIRED', 'network request failed'])(
        'stays quiet for the expected state %s',
        async (sentinel) => {
            failWith(sentinel);
            await getAtlasResponse([], ctx, 'hi', 'atlas');
            expect(captureMock).not.toHaveBeenCalled();
        },
    );
});
