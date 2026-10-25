/**
 * __tests__/accessPilotI18n.test.ts
 *
 * The free-access pilot's copy (14 days) (constants/i18n/accessPilotStrings.ts).
 * Source-keyed i18n fails silently (the English key renders), so this guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - {placeholders} survive verbatim and brand / store names are never translated;
 *   - the module holds no stray keys;
 *   - each source is really what the access screens, banner, finding, recap,
 *     policy, terms and reminders render (an edited literal would drop its translation);
 *   - the generic strings the screens reuse are translated in their own modules
 *     and not redeclared here (one module per source);
 *   - the money-promise list (native review before non-English enrolment) only
 *     names sources this module owns.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import {
    ACCESS_PILOT_MONEY_STRINGS,
    ACCESS_PILOT_TRANSLATIONS,
    ACCESS_PILOT_UI_STRINGS,
} from '../constants/i18n/accessPilotStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { FAQ_ACCESS_PILOT_ANSWERS, FAQ_SECTIONS } from '../constants/faqContent';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const BRANDS = ['Stash', 'Atlas', 'Solon', 'App Store', 'Play Store', 'CSV', 'Pro'];
/** Generic sources the access screens render, owned by other modules. */
const REUSED = [
    'Try again', 'Close', 'Stash Pro', 'Keep Pro', 'Restore purchases', 'Restoring…', 'Screenshot your bank app to log spending',
    "Let's go", 'Back to my plan', 'Your free Pro has ended',
    // Generic sources the 25 Oct screens render (translated once, app-wide).
    'Today', 'Privacy Policy', 'first month', 'a month', '1 bill',
];
const UI_FILES = [
    'app/access/start.tsx', 'app/access/index.tsx', 'app/access/recap.tsx', 'app/(tabs)/profile.tsx',
    'components/access/AccessStatusBanner.tsx', 'components/access/AccessFindingCard.tsx', 'components/access/AccessCloseButton.tsx',
    'components/access/AccessPriceBlock.tsx', 'components/access/AccessLegalLinks.tsx',
    'lib/access/accessPolicy.ts', 'lib/access/accessOffer.ts', 'lib/access/accessRecap.ts', 'lib/access/firstFinding.ts',
    'lib/access/accessNotifications.ts', 'lib/access/accessAllowance.ts', 'constants/faqContent.ts', 'components/QuickExpenseModal.tsx', 'lib/access/accessGateRegistry.ts',
    'lib/userFacingError.ts', 'components/ProPaywallModal.tsx',
];
const rendered = UI_FILES.map(f => readFileSync(join(__dirname, '..', f), 'utf8')).join('\n');
const literal = (s: string) => rendered.includes(`'${s}'`) || rendered.includes(`"${s}"`);

test('covers all seven non-English languages', () => {
    expect([...NON_ENGLISH].sort()).toEqual(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr']);
});

describe.each(NON_ENGLISH)('access pilot copy is translated in %s', lang => {
    const dict = ACCESS_PILOT_TRANSLATIONS[lang] ?? {};

    it.each(ACCESS_PILOT_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        for (const brand of BRANDS) if (src.includes(brand)) expect({ brand, kept: translated.includes(brand) }).toEqual({ brand, kept: true });
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(ACCESS_PILOT_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('the merged table serves these translations (no later module overrides them)', () => {
        const table = getAutoTranslations(lang);
        for (const src of ACCESS_PILOT_UI_STRINGS) expect({ src, same: table[src] === dict[src] }).toEqual({ src, same: true });
    });

    it('the reused generic strings are translated by their own modules', () => {
        const table = getAutoTranslations(lang);
        for (const key of REUSED) expect({ key, ok: !!table[key]?.trim() }).toEqual({ key, ok: true });
    });
});

test('the reused strings are not redeclared in this module', () => {
    const strings = new Set<string>(ACCESS_PILOT_UI_STRINGS);
    for (const key of REUSED) expect({ key, redeclared: strings.has(key) }).toEqual({ key, redeclared: false });
});

test('every source is a literal the access UI renders', () => {
    for (const src of [...ACCESS_PILOT_UI_STRINGS, ...REUSED]) expect({ src, rendered: literal(src) }).toEqual({ src, rendered: true });
});

test('the money-promise list only names sources this module owns, and covers the purchase terms', () => {
    const owned = new Set<string>(ACCESS_PILOT_UI_STRINGS);
    for (const src of ACCESS_PILOT_MONEY_STRINGS) expect(owned.has(src)).toBe(true);
    expect(ACCESS_PILOT_MONEY_STRINGS).toEqual(expect.arrayContaining([
        '{first} for your first month, then {renewal} a month. Renews monthly until you cancel.',
        '{renewal} a month. Renews monthly until you cancel.',
        'Billed by {store}. Cancel any time in your store settings.',
    ]));
});

test('pilot FAQ answers replace real questions, and the FAQ screen only swaps them for pilot members', () => {
    const questions = new Set(FAQ_SECTIONS.flatMap(sec => sec.entries.map(e => e.q)));
    for (const q of Object.keys(FAQ_ACCESS_PILOT_ANSWERS)) expect({ q, exists: questions.has(q) }).toEqual({ q, exists: true });
    const owned = new Set<string>(ACCESS_PILOT_UI_STRINGS);
    for (const a of Object.values(FAQ_ACCESS_PILOT_ANSWERS)) expect(owned.has(a)).toBe(true);
    const screen = readFileSync(join(__dirname, '..', 'app/profile/faq.tsx'), 'utf8');
    expect(screen).toContain("isPilotPhase(phase) || phase === 'subscribed'");
    expect(screen).toContain('(pilotMember && FAQ_ACCESS_PILOT_ANSWERS[entry.q]) || entry.a');
});
