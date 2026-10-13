/**
 * The Solon call's middle finger follows the SERVER's swearing state:
 *   - the server sends solon_swearing on every Solon reply, by the same rule
 *     its prompt builder swears on (allowlist accounts included)
 *   - gemini_v2 and brainTurn carry it to the call screen
 *   - lib/solonCallFinger's per-call gate decides the finger from it, the
 *     app's own reading standing in before the first reply / after a change
 *   - the call screen routes every user turn and reply through that gate
 */
import fs from 'fs';
import path from 'path';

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
    supabase: {
        functions: { invoke: jest.fn() },
        from: jest.fn(),
        auth: { getUser: jest.fn(), getSession: jest.fn() },
        rpc: jest.fn(),
    },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-application', () => ({
    nativeApplicationVersion: '2.3.3',
    nativeBuildVersion: '145',
}));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, isAtlasErrorReply, type AtlasFinancialContext } from '../lib/gemini_v2';
import { createCallFingerGate } from '../lib/solonCallFinger';
import { parseSolonSwearing, solonSwearingForFinger } from '../lib/solonSwearing';
import { roastSwearingFor, solonSwearingLive } from '../supabase/functions/_shared/conversationStyle';
import { buildAtlasRequest, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

const NEW = '2.3.3';
const OLD = '2.3.1';
const FIGHT = 'oh f*** off, Solon';
const STOP = 'stop, that actually hurt';

describe('solonCallFinger gate', () => {
    it('before the server has said, the app reading decides', () => {
        const gate = createCallFingerGate();
        expect(gate.userTurn(FIGHT, { swearing: true, nativeVersion: NEW })).toBe('flip-off');
        expect(createCallFingerGate().userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBeNull();
    });

    it('an allowlist account (switch off in the app) gets the finger once the server says it swears', () => {
        const gate = createCallFingerGate();
        expect(gate.userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBeNull();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        expect(gate.userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBe('flip-off');
    });

    it('the server saying no beats a stale app reading', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: false, mood: 'neutral' });
        expect(gate.userTurn(FIGHT, { swearing: true, nativeVersion: NEW })).toBeNull();
    });

    it('a reply without the field (older server) keeps the last word', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        gate.reply({ serverSwearing: null, mood: 'neutral' });
        expect(gate.userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBe('flip-off');
    });

    it('a mid-call settings change hands back to the app reading until the next reply', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        gate.settingsChanged();
        expect(gate.userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBeNull();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        expect(gate.userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBe('flip-off');
    });

    it('a reply to a turn sent before a mid-call opt-out cannot bring the finger back', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        gate.userTurn('should I get a coffee', { swearing: true, nativeVersion: NEW });
        gate.settingsChanged(); // swearing switched off while that turn is in flight
        gate.reply({ serverSwearing: true, mood: 'neutral' }); // computed from the old profile
        expect(gate.userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBeNull();
        // The next turn's reply (sent after the change) is trusted again.
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        expect(gate.userTurn(FIGHT, { swearing: false, nativeVersion: NEW })).toBe('flip-off');
    });

    it('never on a binary below the age-rated version, whatever the server says', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        expect(gate.userTurn(FIGHT, { swearing: true, nativeVersion: OLD })).toBeNull();
        expect(gate.userTurn(FIGHT, { swearing: true, nativeVersion: null })).toBeNull();
    });

    it('a tap-out ends the finger for the rest of the call, a settings change does not bring it back', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        expect(gate.userTurn(STOP, { swearing: true, nativeVersion: NEW })).toBeNull();
        gate.reply({ serverSwearing: true, mood: 'neutral' });
        gate.settingsChanged();
        expect(gate.userTurn(FIGHT, { swearing: true, nativeVersion: NEW })).toBeNull();
    });

    it('a gentle (concerned) reply ends it too', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: true, mood: 'concerned' });
        expect(gate.userTurn(FIGHT, { swearing: true, nativeVersion: NEW })).toBeNull();
    });

    it('still gives the spend double-take with swearing off', () => {
        const gate = createCallFingerGate();
        gate.reply({ serverSwearing: false, mood: 'neutral' });
        expect(gate.userTurn('I spent £300 on trainers', { swearing: false, nativeVersion: NEW })).toBe('double-take');
    });
});

describe('client helpers', () => {
    it('parseSolonSwearing reads only a boolean', () => {
        expect(parseSolonSwearing(true)).toBe(true);
        expect(parseSolonSwearing(false)).toBe(false);
        for (const raw of [undefined, null, 'true', 1, {}]) expect(parseSolonSwearing(raw)).toBeNull();
    });
    it('solonSwearingForFinger: server first, app second, binary always', () => {
        expect(solonSwearingForFinger({ server: true, local: false, nativeVersion: NEW })).toBe(true);
        expect(solonSwearingForFinger({ server: false, local: true, nativeVersion: NEW })).toBe(false);
        expect(solonSwearingForFinger({ server: null, local: true, nativeVersion: NEW })).toBe(true);
        expect(solonSwearingForFinger({ server: true, local: true, nativeVersion: OLD })).toBe(false);
    });
});

describe('server: solonSwearingLive', () => {
    const ID = '11111111-2222-3333-4444-555555555555';
    it('is true only for Solon at the roast tone with swearing', () => {
        expect(solonSwearingLive({ persona: 'solon', coachIntensity: 'roast', roastSwearing: true })).toBe(true);
        expect(solonSwearingLive({ persona: 'solon', coachIntensity: 'roast', roastSwearing: false })).toBe(false);
        expect(solonSwearingLive({ persona: 'solon', coachIntensity: 'direct', roastSwearing: true })).toBe(false);
        expect(solonSwearingLive({ persona: 'atlas', coachIntensity: 'roast', roastSwearing: true })).toBe(false);
    });
    it('an allowlisted account with the switch off swears', () => {
        const roastSwearing = roastSwearingFor(ID, `other-id, ${ID.toUpperCase()}`, null);
        expect(solonSwearingLive({ persona: 'solon', coachIntensity: 'roast', roastSwearing })).toBe(true);
    });
    it('agrees with the prompt the builder actually sends', () => {
        const base = {
            persona: 'solon', voiceCall: true, userMessage: 'hi', history: [], contextJSON: '{}',
            regionCode: 'GB', currencySymbol: '£', currencyCode: 'GBP', affordabilityEnabled: false,
            nearbyMode: false, hasLocation: false, halalOnly: false, roastMode: false,
            shoppingListAttached: false, solonCharacter: 'solon', languageDirective: '', now: Date.UTC(2026, 9, 13),
        } as unknown as AtlasTurnInput;
        const swearingPrompt = (turn: AtlasTurnInput) => /SWEARING IS ON/.test(buildAtlasRequest(turn).systemInstruction as string);
        for (const coachIntensity of ['gentle', 'balanced', 'direct', 'roast'] as const) {
            for (const roastSwearing of [true, false]) {
                const turn = { ...base, coachIntensity, roastSwearing } as AtlasTurnInput;
                expect(solonSwearingLive(turn)).toBe(swearingPrompt(turn));
            }
        }
    });
});

describe('the field reaches the app', () => {
    const CONTEXT = {
        user_name: 'Amina', wallet_balance: 1200, monthly_income: 3000, currency_symbol: '£', currency_code: 'GBP',
        region: 'GB', safe_to_spend_today: 42, true_safe_to_spend: 42, spent_this_month: 800, total_locked_in_pots: 250,
        upcoming_obligations_total: 0, pots: [], goals: [], upcoming_obligations: [], all_obligations: [], financial_personality: null,
    } as unknown as AtlasFinancialContext;
    const reply = (extra: Record<string, unknown>, result = JSON.stringify({ type: 'chat', text_reply: 'Oh, grow up.' })) =>
        invokeMock.mockResolvedValue({ data: { result, ...extra }, error: null } as any);
    const swearingOf = async (...args: Parameters<typeof getAtlasResponse>) => {
        const r = await getAtlasResponse(...args);
        if (isAtlasErrorReply(r)) throw new Error(`error reply ${r.code}`);
        return r.solon_swearing;
    };

    it('a Solon reply carries solon_swearing as the server sent it', async () => {
        reply({ solon_swearing: true });
        expect(await swearingOf([], CONTEXT, FIGHT, 'solon', { voiceCall: true })).toBe(true);
        reply({ solon_swearing: false });
        expect(await swearingOf([], CONTEXT, FIGHT, 'solon', { voiceCall: true })).toBe(false);
    });
    it('absent or malformed is null, and Atlas never carries it', async () => {
        reply({});
        expect(await swearingOf([], CONTEXT, FIGHT, 'solon', { voiceCall: true })).toBeNull();
        reply({ solon_swearing: 'yes' });
        expect(await swearingOf([], CONTEXT, FIGHT, 'solon', { voiceCall: true })).toBeNull();
        reply({ solon_swearing: true });
        expect(await swearingOf([], CONTEXT, 'hi', 'atlas')).toBeNull();
    });
    it('also on a reply that is not JSON', async () => {
        reply({ solon_swearing: true }, 'Oh, grow up.');
        expect(await swearingOf([], CONTEXT, FIGHT, 'solon', { voiceCall: true })).toBe(true);
    });
});

describe('source wiring', () => {
    const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

    it('gemini-proxy sends solon_swearing on Solon atlas_chat replies from solonSwearingLive', () => {
        const proxy = read('supabase/functions/gemini-proxy/index.ts');
        expect(proxy).toMatch(/if \(action === 'atlas_chat' && atlasTurnInput\?\.persona === 'solon'\) \{\s*body\.solon_swearing = solonSwearingLive\(atlasTurnInput\);/);
        // Set on the body that is returned, after it is built.
        const at = proxy.indexOf('body.solon_swearing');
        expect(at).toBeGreaterThan(proxy.indexOf('const body: Record<string, unknown> = atlasPlacesData'));
        expect(proxy.indexOf('return json(body, 200, req);', at)).toBeGreaterThan(at);
    });

    it('brainTurn hands the server swearing state to the screen', () => {
        expect(read('lib/solonCall.ts')).toContain('swearing: resp.solon_swearing ?? null');
    });

    it('the call screen decides the finger only through one per-call gate', () => {
        const screen = read('app/solon-call.tsx');
        expect(screen).toContain('const fingerGateRef = useRef(createCallFingerGate());');
        // Every user turn's cue comes from the gate, with the app's reading and the binary.
        expect(screen).toMatch(/const userCue = fingerGateRef\.current\.userTurn\(transcript, \{ swearing: swearingLiveRef\.current, nativeVersion: NATIVE_APP_VERSION \}\);\s*if \(userCue\) cueAvatar\(userCue\);/);
        // Every real reply reports the server's state and Solon's mood.
        expect(screen).toMatch(/if \(!isGreeting\) fingerGateRef\.current\.reply\(\{ serverSwearing: turn\.swearing, mood: feeling\?\.mood \}\);/);
        // A style or switch change mid-call tells the gate.
        expect(screen).toMatch(/fingerGateRef\.current\.settingsChanged\(\);[\s\S]{0,120}\}, \[coachLevel, solonSwearing\]\);/);
        // No second path that cues the finger around the gate.
        expect(screen).not.toMatch(/cueForUserTurn|endsTheRoast|roastEndedRef/);
    });
});
