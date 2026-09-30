/**
 * __tests__/coachIntensityI18n.test.ts
 *
 * Every "Solon's style" UI string in lib/coachIntensity.ts (the three level
 * names and one-liners, the card copy, the Profile row / chat-sheet heading,
 * the save-error alert) must have a translation in every supported
 * non-English language. Source-keyed i18n fails silently — the English key
 * just renders — so this is what catches the style copy shipping untranslated.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    COACH_INTENSITY_LABEL,
    COACH_INTENSITY_META,
    COACH_INTENSITY_ORDER,
    COACH_INTENSITY_UI_STRINGS,
    COACH_PROMPT_FOOTNOTE,
    coachStylePromptSeenKey,
    isCoachIntensity,
    normalizeCoachIntensity,
} from '../lib/coachIntensity';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

describe.each(NON_ENGLISH)('Solon style copy is translated in %s', (lang) => {
    const dict = AUTO_TRANSLATIONS[lang] ?? {};
    it.each(COACH_INTENSITY_UI_STRINGS)('%s', (source) => {
        const t = dict[source];
        expect(typeof t).toBe('string');
        expect(t.trim().length).toBeGreaterThan(0);
        // No product names in this copy, so every translation must actually differ.
        expect(t).not.toBe(source);
    });
});

describe('lib/coachIntensity copy', () => {
    it('words the footnote so it cannot collide with the separate Atlas Roast Me feature', () => {
        expect(COACH_PROMPT_FOOTNOTE).toBe("Only Solon insults you. Change it any time in Profile or in Solon's chat.");
        expect(COACH_INTENSITY_UI_STRINGS).toContain(COACH_PROMPT_FOOTNOTE);
        // The replaced copy ("Only Solon roasts. Atlas just gets blunt...") must be gone.
        expect(COACH_INTENSITY_UI_STRINGS.some((s) => /roasts|blunt/i.test(s))).toBe(false);
        // The bare "Style" label was replaced by the existing "Solon's style" title.
        expect(COACH_INTENSITY_UI_STRINGS).not.toContain('Style');
        expect(COACH_INTENSITY_UI_STRINGS).toContain("Solon's style");
    });

    it('offers three choices (gentle, balanced, roast) and labels all four stored values', () => {
        expect(COACH_INTENSITY_ORDER).toEqual(['gentle', 'balanced', 'roast']);
        expect(Object.keys(COACH_INTENSITY_META)).toEqual(['gentle', 'balanced', 'roast']);
        expect(COACH_INTENSITY_LABEL).toEqual({
            gentle: 'Gentle',
            balanced: 'Balanced',
            direct: 'Direct',
            roast: 'Roast me',
        });
        expect(COACH_INTENSITY_META.roast.emoji).toBe('🔥');
        expect(COACH_INTENSITY_META.roast.line).toBe('Brutal. Solon calls you out and insults you. For laughs.');
    });

    it('the legacy "Direct" label is a translated source, so the Profile row never falls back to English', () => {
        // Reused from supplementalStrings.ts, not redefined: it must be in the
        // pinned list, and every language must already carry its own word for it.
        expect(COACH_INTENSITY_UI_STRINGS).toContain('Direct');
        for (const lang of NON_ENGLISH) {
            const t = (AUTO_TRANSLATIONS[lang] ?? {})['Direct'];
            expect(typeof t).toBe('string');
            expect(t.trim().length).toBeGreaterThan(0);
        }
    });

    it("accepts all four stored values ('roast' included) and turns anything else into balanced", () => {
        for (const value of ['gentle', 'balanced', 'direct', 'roast'] as const) {
            expect(isCoachIntensity(value)).toBe(true);
            expect(normalizeCoachIntensity(value)).toBe(value);
        }
        for (const value of ['Roast', 'ROAST', 'roast me', 'shouty', '', null, undefined, 3, {}]) {
            expect(isCoachIntensity(value)).toBe(false);
            expect(normalizeCoachIntensity(value)).toBe('balanced');
        }
    });

    it('gives every level an emoji, its label as the name, and a pinned one-liner', () => {
        for (const level of COACH_INTENSITY_ORDER) {
            const meta = COACH_INTENSITY_META[level];
            expect(meta.emoji.length).toBeGreaterThan(0);
            expect(meta.name).toBe(COACH_INTENSITY_LABEL[level]);
            expect(COACH_INTENSITY_UI_STRINGS).toContain(meta.name);
            expect(COACH_INTENSITY_UI_STRINGS).toContain(meta.line);
            // Emoji are data rendered with translate={false}; never part of a source key.
            expect(COACH_INTENSITY_UI_STRINGS.some((s) => s.includes(meta.emoji))).toBe(false);
        }
    });

    it('has no template literals or placeholders in any source string (they never translate)', () => {
        for (const source of COACH_INTENSITY_UI_STRINGS) expect(source).not.toMatch(/\$\{|\{\w+\}/);
    });

    it('asks once per user under a versioned key, so the old card does not count', () => {
        expect(coachStylePromptSeenKey('u1')).toBe('coachStylePromptSeen:v2:u1');
        expect(coachStylePromptSeenKey('u1')).not.toBe('coachStylePromptSeen:u1');
        expect(coachStylePromptSeenKey('u1')).not.toBe(coachStylePromptSeenKey('u2'));
    });
});
