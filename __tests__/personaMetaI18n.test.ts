/**
 * __tests__/personaMetaI18n.test.ts
 *
 * Every piece of static Solon/Atlas copy the chat screen renders through
 * translateUiString must have a translation in every supported language.
 * Source-keyed i18n fails silently (the English key just renders), so this is
 * the only thing that catches a new chip, tag or ticker phrase shipping
 * untranslated.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { PERSONA_META } from '../constants/personaMeta';
import { SOLON_CHARACTER_UI_STRINGS } from '../lib/solonCharacter';
import { SOLON_VERDICT_PRESENTATION } from '../lib/solon/verdictSignal';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

const PERSONA_STRINGS = Object.values(PERSONA_META).flatMap((m) => [
    m.introSubtitle,
    ...m.thinkingLabels,
]);

const VERDICT_STRINGS = Object.values(SOLON_VERDICT_PRESENTATION).flatMap((p) => [p.label, p.a11yLabel]);

// Solon's empty-state strip + retry/error copy in app/assistant/[id].tsx.
// Listed verbatim (including the trailing space on starter chips, which the
// composer receives as-is) — keep in sync when that copy changes.
const SOLON_SCREEN_STRINGS = [
    'Run a spend past Solon',
    'Should I buy…',
    'Should I buy ',
    'Talk me out of…',
    'Talk me out of spending ',
    'I just spent…',
    'I just spent ',
    'Is a night out tonight a bad idea?',
    "What's my biggest money leak right now?",
    'How am I doing this month?',
    'Type a message to Solon',
    'Tap to retry',
    'Retry sending your message',
    'Still working…',
    'Solon is taking too long to respond. Please check your connection and try again.',
    "Solon couldn't process that right now. Please try again in a moment.",
];

describe.each(NON_ENGLISH)('persona copy is translated in %s', (lang) => {
    const dict = AUTO_TRANSLATIONS[lang] ?? {};
    it.each([...PERSONA_STRINGS, ...VERDICT_STRINGS, ...SOLON_SCREEN_STRINGS, ...SOLON_CHARACTER_UI_STRINGS])('%s', (source) => {
        const t = dict[source];
        expect(typeof t).toBe('string');
        expect(t.trim().length).toBeGreaterThan(0);
    });
});

it('never translates the persona names themselves', () => {
    for (const m of Object.values(PERSONA_META)) {
        expect(m.thinkingLabels.every((l) => l.startsWith(m.name + ' '))).toBe(true);
    }
});
