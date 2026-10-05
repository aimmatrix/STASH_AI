/**
 * The new goal form tucks the emoji picker and the Shared Goal toggle behind
 * "More goal options". The row's title and the two summary words are translated
 * in all 7 non-English languages: "More goal options" and "Personal Goal" via
 * constants/i18n/goalOptionsStrings.ts, "Shared Goal" (capital G, the toggle's
 * own label) via the generic layers it already lives in.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { GOAL_OPTIONS_TRANSLATIONS, GOAL_OPTIONS_UI_STRINGS } from '../constants/i18n/goalOptionsStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');

describe.each(NON_ENGLISH)('goal options copy is translated in %s', lang => {
    const dict = GOAL_OPTIONS_TRANSLATIONS[lang] ?? {};
    const rendered = getAutoTranslations(lang);

    it.each(GOAL_OPTIONS_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect(rendered[source]).toBe(translated);
    });

    it('translates every word the summary can show', () => {
        for (const source of ['More goal options', 'Shared Goal', 'Personal Goal']) {
            expect(rendered[source]).toBeTruthy();
            expect(rendered[source]).not.toBe(source);
        }
    });

    it('has no keys outside GOAL_OPTIONS_UI_STRINGS', () => {
        const known = new Set<string>(GOAL_OPTIONS_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('goal options strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(GOAL_OPTIONS_UI_STRINGS).size).toBe(GOAL_OPTIONS_UI_STRINGS.length);
    });

    it('re-uses the generic "Shared Goal" instead of declaring a second casing', () => {
        expect(GOAL_OPTIONS_UI_STRINGS).not.toContain('Shared Goal');
        expect(GOAL_OPTIONS_UI_STRINGS).not.toContain('Shared goal');
    });
});

describe('new goal form: More goal options', () => {
    const src = readFileSync(join(__dirname, '../app/(tabs)/goals/new.tsx'), 'utf8');
    const disclosureStart = src.indexOf('<Disclosure');
    const disclosureEnd = src.indexOf('</Disclosure>');
    const inside = src.slice(disclosureStart, disclosureEnd);
    const outside = src.slice(0, disclosureStart) + src.slice(disclosureEnd);

    it('collapses the emoji picker and the Shared Goal toggle', () => {
        expect(disclosureStart).toBeGreaterThan(-1);
        expect(inside).toContain('EMOJI_OPTIONS.map');
        expect(inside).toContain('onValueChange={handleSharedToggle}');
    });

    it('builds the summary from separately translated pieces, without priority', () => {
        expect(inside).toContain("title={translateUiString('More goal options')}");
        expect(inside).toContain("`${selectedEmoji} · ${translateUiString(isShared ? 'Shared Goal' : 'Personal Goal')}`");
        expect(inside).not.toMatch(/priority/i);
    });

    it('keeps everything the create flow validates outside the collapsed row', () => {
        for (const field of ['value={goalName}', 'value={targetAmount}', 'onValueChange={handleDateToggle}']) {
            expect(outside).toContain(field);
            expect(inside).not.toContain(field);
        }
    });

    it('keeps the tracking-purposes banner outside, so a shared goal always shows it', () => {
        expect(outside).toContain('For tracking purposes only');
        expect(inside).not.toContain('For tracking purposes only');
        expect(outside).toMatch(/\{isShared && \(\s*<View style=\{styles\.trackingBanner\}>/);
    });

    it('does not bring the priority picker back into the create form', () => {
        expect(src).not.toContain('GoalPrioritySelector');
    });
});
