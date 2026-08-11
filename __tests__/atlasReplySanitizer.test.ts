/**
 * Regression tests for the Atlas / Gemini response sanitizers.
 *
 * The model occasionally emits its envelope shape *unquoted* — e.g.
 * `type: chat, text_reply: Honestly, buying a £12,500 Rolex by`.
 * The previous sanitizer only handled the properly-quoted JSON case
 * (`{"type":"chat","text_reply":"..."}`), so unquoted variants leaked
 * straight into the chat UI.
 *
 * These tests cover every shape we've seen in the wild and lock in
 * the parallel implementations in lib/api/geminiWrapper.ts and
 * lib/gemini_v2.ts.
 */

import { safeParseGeminiResponse } from '../lib/api/geminiWrapper';

describe('safeParseGeminiResponse — envelope leak prevention', () => {
    it('handles a properly-formed JSON envelope', () => {
        const out = safeParseGeminiResponse('{"type":"chat","text_reply":"Hello there"}');
        expect(out.text_reply).toBe('Hello there');
    });

    it('strips an UNQUOTED envelope prefix (the actual production leak)', () => {
        // Real example from production: "type: chat, text_reply: Honestly, buying a £12,500 Rolex by"
        // The reply itself contains a comma, so naive regex stripping must not stop at the first comma.
        const raw = 'type: chat, text_reply: Honestly, buying a £12,500 Rolex by';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Honestly, buying a £12,500 Rolex by');
        expect(out.text_reply).not.toContain('text_reply');
        expect(out.text_reply).not.toContain('type:');
    });

    it('strips a quoted-key but unbraced envelope', () => {
        const raw = '"type":"chat","text_reply":"Hi there"';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Hi there');
    });

    it('strips an envelope with single quotes', () => {
        const raw = "type:'chat',text_reply:'Quick answer'";
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Quick answer');
    });

    it('handles a bare text_reply prefix without type', () => {
        const raw = 'text_reply: Just hello';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Just hello');
    });

    it('strips a trailing simulation_data block from unquoted envelopes', () => {
        const raw = 'type: chat, text_reply: Hello, simulation_data: null';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Hello');
    });

    it('passes plain prose through unchanged', () => {
        const raw = 'Hello world — this is a normal reply.';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Hello world — this is a normal reply.');
    });

    it('never returns text containing "text_reply:" or stray envelope keys', () => {
        const samples = [
            '{"type":"chat","text_reply":"Hi"}',
            'type: chat, text_reply: Hi',
            'text_reply: Hi',
            '"type":"simulation","text_reply":"Hi","simulation_data":null',
            'type: simulation, text_reply: Hi, simulation_data: null',
        ];
        for (const s of samples) {
            const out = safeParseGeminiResponse(s);
            expect(out.text_reply.toLowerCase()).not.toMatch(/^\s*type\s*:/);
            expect(out.text_reply.toLowerCase()).not.toContain('text_reply:');
            expect(out.text_reply.toLowerCase()).not.toContain('simulation_data:');
        }
    });

    it('handles nested envelope (model put JSON inside text_reply)', () => {
        const raw = '{"type":"chat","text_reply":"{\\"type\\":\\"chat\\",\\"text_reply\\":\\"Real reply\\"}"}';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Real reply');
    });
});

// Markdown never renders in the chat bubbles (bare <Text>), so leaked syntax
// would show as literal punctuation. The prompt forbids markdown; the
// sanitizers strip it when the model ignores that.
describe('safeParseGeminiResponse — markdown stripping', () => {
    it('strips bold and italic markers but keeps the words', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"You spent **£214** on *coffee* this month."}',
        );
        expect(out.text_reply).toBe('You spent £214 on coffee this month.');
    });

    it('strips __underscore bold__ and `code spans`', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"Go to __Profile__ and tap `Currency` to change it."}',
        );
        expect(out.text_reply).toBe('Go to Profile and tap Currency to change it.');
    });

    it('strips heading hashes and converts markdown bullets to plain bullets', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"## Your options\\n- Cancel Netflix\\n- Pause Spotify"}',
        );
        expect(out.text_reply).toBe('Your options\n• Cancel Netflix\n• Pause Spotify');
    });

    it('leaves legitimate asterisk-free prose and numbered steps unchanged', () => {
        const raw = '{"type":"chat","text_reply":"1. Open Profile  2. Tap Currency  3. Pick your code"}';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('1. Open Profile  2. Tap Currency  3. Pick your code');
    });

    it('does not mangle arithmetic asterisks without a closing pair', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"That is 3 * 4 visits a month."}',
        );
        expect(out.text_reply).toBe('That is 3 * 4 visits a month.');
    });
});
