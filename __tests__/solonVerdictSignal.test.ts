/**
 * Solon's go / wait / skip tag travels on the atlas_chat envelope and is
 * rendered as a coloured badge. Two things must hold:
 *
 *  1. Only the three known words reach the UI. A malformed value renders NO
 *     tag — never a wrong colour on a money decision.
 *  2. A tagged reply survives a reload. The persistence rule
 *     (chatHistoryContentFor) used to store plain text for every "chat"-type
 *     reply, which would have silently dropped the tag from history.
 */

import {
    SOLON_VERDICT_PRESENTATION,
    parseSolonVerdict,
} from '../lib/solon/verdictSignal';
import {
    chatHistoryContentFor,
    envelopeHasStructure,
    safeParseGeminiResponse,
} from '../lib/api/geminiWrapper';

describe('parseSolonVerdict', () => {
    it.each(['go', 'wait', 'skip'])('accepts "%s"', (v) => {
        expect(parseSolonVerdict(v)).toBe(v);
    });

    it('tolerates case and whitespace from a sloppy model', () => {
        expect(parseSolonVerdict(' GO ')).toBe('go');
        expect(parseSolonVerdict('Skip')).toBe('skip');
    });

    it.each([
        ['an unknown word', 'approve'],
        ['the old verdict vocabulary', 'reconsider'],
        ['an empty string', ''],
        ['null', null],
        ['undefined', undefined],
        ['a number', 1],
        ['an object', { verdict: 'go' }],
        ['a boolean', true],
    ])('returns null for %s', (_label, raw) => {
        expect(parseSolonVerdict(raw)).toBeNull();
    });

    it('has presentation for every signal, each with its own colour', () => {
        const colours = new Set(Object.values(SOLON_VERDICT_PRESENTATION).map((p) => p.color));
        expect(colours.size).toBe(3);
        for (const p of Object.values(SOLON_VERDICT_PRESENTATION)) {
            expect(p.label.length).toBeGreaterThan(0);
            expect(p.a11yLabel).toMatch(/^Solon says/);
        }
    });
});

describe('verdict persistence through chat_history', () => {
    const tagged = {
        type: 'chat',
        text_reply: 'Skip it. Sixty on wings leaves you six for the rest of today.',
        verdict: 'skip',
        simulation_data: null,
        cascade_data: null,
        action_proposal: null,
    };

    it('counts a verdict as structure worth keeping the envelope for', () => {
        expect(envelopeHasStructure(tagged)).toBe(true);
        expect(envelopeHasStructure({ ...tagged, verdict: null })).toBe(false);
        expect(envelopeHasStructure({ ...tagged, verdict: 'nonsense' })).toBe(false);
    });

    it('stores the whole envelope so the tag survives a reload', () => {
        const stored = chatHistoryContentFor(tagged);
        expect(stored.startsWith('{')).toBe(true);
        const back = safeParseGeminiResponse(stored);
        expect(back.verdict).toBe('skip');
        expect(back.text_reply).toBe(tagged.text_reply);
    });

    it('still stores an untagged Solon reply as plain text', () => {
        const stored = chatHistoryContentFor({ ...tagged, verdict: null });
        expect(stored).toBe(tagged.text_reply);
    });

    it('re-validates the tag on the way back out of history', () => {
        const back = safeParseGeminiResponse(JSON.stringify({ ...tagged, verdict: 'maybe' }));
        expect(back.verdict).toBeNull();
        expect(back.text_reply).toBe(tagged.text_reply);
    });

    it('never invents a tag for a plain-text row', () => {
        const back = safeParseGeminiResponse('Go for it — that fits comfortably.');
        expect(back.verdict).toBeUndefined();
    });
});
