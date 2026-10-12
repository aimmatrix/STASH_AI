/**
 * A long Solon call through the REAL prompt builder.
 *
 * The client keeps a rolling 24-turn history. Before 2026-10-12 a preference stated
 * in the first minute fell out of that window and the server stopped applying it:
 * the quote at the end of the prompt disappeared AND the post-generation nickname
 * strip switched off (deriveAtlasTurn.addressBanned). These tests drive the same
 * appendTurn the call screen uses into buildAtlasRequest / deriveAtlasTurn, so they
 * fail if either half of the fix (client carry, server read) regresses.
 */
import fs from 'fs';
import path from 'path';
import {
    buildAtlasRequest,
    buildAtlasTurnSystemPrompt,
    deriveAtlasTurn,
    type AtlasTurnInput,
} from '../supabase/functions/_shared/atlasPrompt';
import { appendTurn, MAX_HISTORY_TURNS, normalizeHistoryRoles, windowHistory, type ChatTurn } from '../lib/voiceTurnLogic';

const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/atlasPersonas.json'), 'utf8')) as {
    now_utc: string;
    voice: { context_overrides: Record<string, unknown>; context_omit: string[] };
    personas: { server_profile: { region_code: string; currency_code: string; currency_symbol: string; dietary_halal: boolean | null }; context: Record<string, unknown> }[];
};

function solonTurn(history: ChatTurn[], userMessage: string, overrides: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    const p = fixtures.personas[0]!;
    const ctx: Record<string, unknown> = { ...p.context, ...fixtures.voice.context_overrides };
    for (const key of fixtures.voice.context_omit) delete ctx[key];
    return {
        persona: 'solon',
        voiceCall: true,
        userMessage,
        history,
        contextJSON: JSON.stringify(ctx, null, 2),
        exchangeRateNote: null,
        regionCode: p.server_profile.region_code,
        currencySymbol: p.server_profile.currency_symbol,
        currencyCode: p.server_profile.currency_code,
        affordabilityEnabled: false,
        nearbyMode: 'off',
        hasLocation: false,
        halalOnly: false,
        roastMode: false,
        roastLevel: undefined,
        shoppingListAttached: false,
        shoppingContext: null,
        coachIntensity: 'balanced',
        solonCharacter: 'solon',
        languageDirective: '',
        now: Date.parse(fixtures.now_utc),
        ...overrides,
    };
}

function runCall(userLines: string[], keep = MAX_HISTORY_TURNS): ChatTurn[] {
    let h: ChatTurn[] = [];
    userLines.forEach((line, i) => {
        h = appendTurn(h, 'user', line, keep);
        h = appendTurn(h, 'model', `Reply number ${i}.`, keep);
    });
    return h;
}

const filler = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `How is the weather in town number ${from + i}?`);
const QUOTE = (s: string) => `- "${s}"`;

describe('a 40-exchange Solon call, through the real prompt builder', () => {
    it('keeps the nickname ban in force on turn 41: prompt quote AND the address strip', () => {
        const history = runCall(["Please don't call me bestie.", ...filler(39)]);
        expect(history).toHaveLength(MAX_HISTORY_TURNS);

        const turn = solonTurn(history, 'what about lunch?');
        expect(deriveAtlasTurn(turn).addressBanned).toBe(true);
        const prompt = buildAtlasTurnSystemPrompt(turn);
        expect(prompt).toContain('STANDING REQUESTS FROM EARLIER IN THIS CONVERSATION');
        expect(prompt).toContain(QUOTE("Please don't call me bestie."));
        // the request is also in the contents the model receives, once, as the user's own turn
        const request = buildAtlasRequest(turn);
        expect(request.contents).toHaveLength(MAX_HISTORY_TURNS + 1);
        expect(request.contents[request.contents.length - 1]).toEqual({ role: 'user', parts: [{ text: 'what about lunch?' }] });
    });

    it('REPRODUCES the old bug when the history is merely sliced (what the base did)', () => {
        const plain: ChatTurn[] = [];
        const lines = ["Please don't call me bestie.", ...filler(39)];
        lines.forEach((line, i) => plain.push({ role: 'user', parts: [{ text: line }] }, { role: 'model', parts: [{ text: `Reply number ${i}.` }] }));
        const sliced = plain.slice(-MAX_HISTORY_TURNS);
        const turn = solonTurn(sliced, 'what about lunch?');
        expect(deriveAtlasTurn(turn).addressBanned).toBe(false);
        expect(buildAtlasTurnSystemPrompt(turn)).not.toContain('STANDING REQUESTS FROM EARLIER IN THIS CONVERSATION');
    });

    it('carries no-jokes and just-the-number together, bounded, and never a price', () => {
        const history = runCall(['Can I buy trainers for £120?', 'no jokes please', 'Just give me the numbers.', ...filler(40)]);
        const prompt = buildAtlasTurnSystemPrompt(solonTurn(history, 'hello again'));
        expect(prompt).toContain(QUOTE('no jokes please.'));
        expect(prompt).toContain(QUOTE('Just give me the numbers.'));
        expect(JSON.stringify(history)).not.toContain('£120');
        expect(JSON.stringify(history)).not.toContain('trainers');
    });

    it('"you can joke again" ends the ban in the real prompt, even after the original line trimmed away', () => {
        const history = runCall(['no jokes please', ...filler(10), 'you can joke again', ...filler(30, 50)]);
        const prompt = buildAtlasTurnSystemPrompt(solonTurn(history, 'right, what now?'));
        expect(prompt).not.toContain('STANDING REQUESTS FROM EARLIER IN THIS CONVERSATION');
    });

    it('"you can call me bestie again" turns the nickname strip back off', () => {
        const banned = runCall(["don't call me bestie", ...filler(5)]);
        expect(deriveAtlasTurn(solonTurn(banned, 'ok')).addressBanned).toBe(true);
        const lifted = runCall(["don't call me bestie", ...filler(5), 'you can call me bestie again', ...filler(25, 80)]);
        expect(deriveAtlasTurn(solonTurn(lifted, 'ok')).addressBanned).toBe(false);
    });

    it('a roast tap-out outlives the window (Roast me tone only quotes it)', () => {
        const history = runCall(['ok stop insulting me', ...filler(40)]);
        const roast = buildAtlasTurnSystemPrompt(solonTurn(history, 'hi', { coachIntensity: 'roast' }));
        expect(roast).toContain('ends any roast');
        expect(roast).toContain(QUOTE('ok stop insulting me.'));
    });

    it('adds nothing to an ordinary long call: same prompt as the plain 24-turn window', () => {
        const lines = filler(40);
        const carried = runCall(lines);
        const plain: ChatTurn[] = [];
        lines.forEach((line, i) => plain.push({ role: 'user', parts: [{ text: line }] }, { role: 'model', parts: [{ text: `Reply number ${i}.` }] }));
        const a = buildAtlasTurnSystemPrompt(solonTurn(carried, 'hello'));
        const b = buildAtlasTurnSystemPrompt(solonTurn(plain.slice(-MAX_HISTORY_TURNS), 'hello'));
        expect(a).toBe(b);
    });
});

describe('a long Solon TEXT chat (app/assistant/[id].tsx composition)', () => {
    // The chat screen rebuilds history from its whole scrollback on every send, then
    // applies normalizeHistoryRoles + windowHistory for Solon. Same composition here.
    const fromScrollback = (scrollback: ChatTurn[]) =>
        windowHistory(normalizeHistoryRoles(scrollback), { maxTurns: 24, maxChars: 40_000 });
    const scrollbackOf = (lines: string[]): ChatTurn[] =>
        lines.flatMap((line, i): ChatTurn[] => [
            { role: 'user', parts: [{ text: line }] },
            { role: 'model', parts: [{ text: `Reply number ${i}.` }] },
        ]);

    it('keeps the nickname ban past 12 exchanges when the scrollback is trimmed', () => {
        const lines = ["Please don't call me bestie. Can I afford a coffee?", ...filler(40)];
        const history = fromScrollback(scrollbackOf(lines));
        expect(history.length).toBeLessThanOrEqual(MAX_HISTORY_TURNS);
        expect(history[0]!.role).toBe('user');
        const input = solonTurn(history, 'what about lunch?', { voiceCall: false });
        expect(deriveAtlasTurn(input).addressBanned).toBe(true);
        expect(buildAtlasTurnSystemPrompt(input)).toContain(QUOTE("Please don't call me bestie."));
    });

    it('a saved user message with no reply cannot send two user turns in a row', () => {
        const scrollback = scrollbackOf(['first question', 'second question']);
        scrollback.splice(2, 0, { role: 'user', parts: [{ text: 'lost message' }] });
        const roles = fromScrollback(scrollback).map((t) => t.role);
        roles.forEach((r, i) => i > 0 && expect(r).not.toBe(roles[i - 1]));
        expect(roles[0]).toBe('user');
    });

    it('a short chat is passed through unchanged', () => {
        const scrollback = scrollbackOf(['hi', 'can I buy trainers?']);
        expect(fromScrollback(scrollback)).toEqual(scrollback);
    });
});
