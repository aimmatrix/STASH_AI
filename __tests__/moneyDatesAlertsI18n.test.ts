import { getAutoTranslations } from '../constants/i18n/autoStrings';

// Source-keyed strings behind the Alert.alert calls in app/money-plan.tsx and
// app/student-support.tsx, the compact RunwayWidget error title and the
// useRunway load error. They resolve through translateUiString, so a key that
// drifts from its translation (or a dropped language) ships silently as English.
const KEYS = [
    'Check your date',
    'Add a name, a date and a positive amount. An amount for money coming in can be left blank until you know it.',
    'Not saved',
    'Your date was not saved. Please try again.',
    'Not removed',
    'Please try again.',
    'Could not load transactions',
    'Not matched',
    'Please try again. Your balance has not been changed.',
    'Remove this date?',
    'It will no longer be reserved in your forecast.',
    'Keep',
    'Remove',
    'Could not open link',
    'Replace your draft?',
    'This replaces any edits you made to the draft with your current answers.',
    'Keep draft',
    'Replace',
    'Copied',
    'Your draft is ready to paste.',
    'Could not copy',
    'Your daily allowance uses this plan',
    'Could not update your bills and spending. Refresh before using this estimate.',
];
const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;

describe('Money dates / student support / runway alert i18n', () => {
    it.each(LANGS)('%s translates every alert string', (lang) => {
        const table = getAutoTranslations(lang) ?? {};
        for (const key of KEYS) {
            expect(typeof table[key]).toBe('string');
            expect(table[key].trim()).not.toBe('');
            expect(table[key]).not.toBe(key);
        }
    });
});
