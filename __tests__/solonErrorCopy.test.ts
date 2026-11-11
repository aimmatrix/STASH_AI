/**
 * A Solon thread used to fail with Atlas's name on it ("Can't reach Atlas
 * right now", "You've used your 5 free Atlas messages"). Every friendly error
 * sentence is now built by one persona-aware function, and the voice call's
 * legacy exact-match sentinel (lib/voiceTurnLogic.ts) must recognise BOTH
 * personas' sentences or a swallowed error would be spoken aloud as a reply.
 */

jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() }, from: jest.fn() } }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { buildAtlasErrorReply, type AtlasErrorCode } from '../lib/gemini_v2';
import { detectSwallowedBrainError } from '../lib/voiceTurnLogic';

describe('buildAtlasErrorReply — persona-aware copy', () => {
    it('names Solon, not Atlas, when Solon cannot be reached', () => {
        const solon = buildAtlasErrorReply('network request failed', 'solon');
        expect(solon.code).toBe('NETWORK');
        expect(solon.text).toContain('Solon');
        expect(solon.text).not.toContain('Atlas');

        const atlas = buildAtlasErrorReply('network request failed', 'atlas');
        expect(atlas.text).toContain('Atlas');
        expect(atlas.text).not.toContain('Solon');
    });

    it('explains that the free cap is shared when Solon hits it', () => {
        const solon = buildAtlasErrorReply('PRO_REQUIRED', 'solon');
        expect(solon.code).toBe('PRO_REQUIRED');
        expect(solon.text).toContain('Atlas and Solon share them');
        expect(solon.text).not.toContain('5 free Atlas messages');
    });

    it('keeps the original Atlas quota sentence byte-for-byte', () => {
        expect(buildAtlasErrorReply('PRO_REQUIRED', 'atlas').text).toBe(
            "You've used your 5 free Atlas messages. Your count resets 24 hours after your first message \u2014 or upgrade to Pro for unlimited chat.",
        );
    });

    it('defaults to Atlas when no persona is given', () => {
        expect(buildAtlasErrorReply('fetch failed').text).toContain('Atlas');
    });

    it('treats an unmapped 5xx as SERVICE_UNAVAILABLE, not UNKNOWN', () => {
        const reply = buildAtlasErrorReply('Internal server error', 'atlas', 500);
        expect(reply.code).toBe('SERVICE_UNAVAILABLE');
        expect(reply.text).toBe("I'm temporarily unavailable. Please try again in a moment.");
    });

    it('still falls back to UNKNOWN when no status is given', () => {
        expect(buildAtlasErrorReply('Internal server error', 'atlas').code).toBe('UNKNOWN');
    });

    it.each<[string, AtlasErrorCode]>([
        ['RATE_LIMIT', 'RATE_LIMIT'],
        ['HTTP 429 Too Many Requests', 'RATE_LIMIT'],
        ['AUTH_ERROR', 'AUTH_ERROR'],
        ['SERVER_CONFIG', 'SERVER_CONFIG'],
        ['SERVICE_UNAVAILABLE', 'SERVICE_UNAVAILABLE'],
        ['Network request failed', 'NETWORK'],
        ['something nobody mapped', 'UNKNOWN'],
    ])('maps %s → %s for both personas', (msg, code) => {
        expect(buildAtlasErrorReply(msg, 'atlas').code).toBe(code);
        expect(buildAtlasErrorReply(msg, 'solon').code).toBe(code);
    });
});

describe('voice sentinel recognises every persona variant', () => {
    const codes: AtlasErrorCode[] = ['RATE_LIMIT', 'PRO_REQUIRED', 'AUTH_ERROR', 'SERVER_CONFIG', 'UNKNOWN'];

    it.each(codes)('%s sentence is detected for Atlas and Solon', (code) => {
        for (const persona of ['atlas', 'solon'] as const) {
            const { text } = buildAtlasErrorReply(code, persona);
            expect(detectSwallowedBrainError(text)).not.toBeNull();
        }
    });

    it('detects the network sentence for both personas', () => {
        expect(detectSwallowedBrainError(buildAtlasErrorReply('network', 'atlas').text)).toBe('TRANSIENT');
        expect(detectSwallowedBrainError(buildAtlasErrorReply('network', 'solon').text)).toBe('TRANSIENT');
    });

    it('still ignores a legitimate reply that merely mentions Solon or Pro', () => {
        expect(detectSwallowedBrainError("Can't reach that goal by June unless you upgrade to Pro and set a pot.")).toBeNull();
        expect(detectSwallowedBrainError('Solon says skip it — you have six pounds left for today.')).toBeNull();
    });
});
