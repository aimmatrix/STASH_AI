/**
 * __tests__/webAuditI18n.test.ts
 *
 * The website money-check handoff copy (constants/i18n/webAuditStrings.ts) must
 * be translated in every supported non-English language. Source-keyed i18n
 * fails silently (the English key renders), so this guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - the address stashai.co.uk survives verbatim, and so does every {0}/{1}
 *     placeholder;
 *   - the module holds no stray keys and is not overridden by another module;
 *   - each source is really rendered by one of the owning files (an edited
 *     literal would drop its translation);
 *   - every user-facing literal on the new route is translatable;
 *   - the creator-only helper line it replaced is gone everywhere;
 *   - no translation addresses the user formally.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { CREATOR_PROMO_TRANSLATIONS, CREATOR_PROMO_UI_STRINGS } from '../constants/i18n/creatorPromoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { WEB_AUDIT_TRANSLATIONS, WEB_AUDIT_UI_STRINGS } from '../constants/i18n/webAuditStrings';
import { FORMAL, INFORMAL_LANGS, type Lang } from './helpers/informalRegister';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const ADDRESS = 'stashai.co.uk';

/** Files that render (or pass to translateUiString) the module's sources. */
const OWNERS = [
    'app/web-audit/[code].tsx',
    'app/(tabs)/index.tsx',
    'components/BankImportScreen.tsx',
    'components/onboarding/plan/PlanOnboardingFlow.tsx',
    'components/onboarding/plan/screens/SavePlanScreen.tsx',
];

function read(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

function decodeJsx(value: string): string {
    return value
        .replace(/&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Every string literal and JSX text in a file, decoded as it renders. */
function literals(file: string): string[] {
    const root = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node)) found.add(decodeJsx(node.text));
        else if (ts.isJsxText(node)) {
            const text = decodeJsx(node.getText(root));
            if (text) found.add(text);
        }
        ts.forEachChild(node, visit);
    };
    visit(root);
    return [...found];
}

describe.each(NON_ENGLISH)('website money-check copy is translated in %s', lang => {
    const dict = WEB_AUDIT_TRANSLATIONS[lang] ?? {};

    it.each(WEB_AUDIT_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        if (src.includes(ADDRESS)) expect(translated).toContain(ADDRESS);
        // {0} / {1} are filled in at runtime: each must survive exactly once, or
        // the screen would show a literal "{1}" (or repeat a currency).
        const tokens = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort();
        expect(tokens(translated)).toEqual(tokens(src));
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(WEB_AUDIT_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('is not overridden by another registered module', () => {
        const table = AUTO_TRANSLATIONS[lang] ?? {};
        for (const src of WEB_AUDIT_UI_STRINGS) expect({ src, registered: table[src] }).toEqual({ src, registered: dict[src] });
    });

    it('reuses the generic "Go back" instead of redeclaring it', () => {
        expect(dict['Go back']).toBeUndefined();
        expect(typeof AUTO_TRANSLATIONS[lang]?.['Go back']).toBe('string');
    });
});

test('the source list has no duplicates', () => {
    expect(new Set(WEB_AUDIT_UI_STRINGS).size).toBe(WEB_AUDIT_UI_STRINGS.length);
});

test('every source string is rendered by one of the owning files', () => {
    const rendered = new Set(OWNERS.flatMap(literals));
    const missing = WEB_AUDIT_UI_STRINGS.filter(src => !rendered.has(src));
    expect(missing).toEqual([]);
});

test('every user-facing literal on the landing route is translatable', () => {
    const mine = new Set<string>(WEB_AUDIT_UI_STRINGS);
    const translatedEverywhere = (src: string) =>
        NON_ENGLISH.every(lang => typeof AUTO_TRANSLATIONS[lang]?.[src] === 'string');
    for (const literal of literals('app/web-audit/[code].tsx')) {
        // Copy starts with a capital letter and has a space; paths, style keys
        // and ids do not.
        if (!/^[A-Z]/.test(literal) || !literal.includes(' ')) continue;
        expect({ literal, known: mine.has(literal) || translatedEverywhere(literal) })
            .toEqual({ literal, known: true });
    }
});

test('the sources the screens render keep the straight apostrophes the module keys on', () => {
    // A curly apostrophe in the component would silently miss its translation.
    for (const src of WEB_AUDIT_UI_STRINGS) expect(src).not.toMatch(/[‘’]/);
});

test('the creator-only "Have a code?" helper line it replaced is gone everywhere', () => {
    const old = 'From a friend, or a creator code for a free month of Pro.';
    expect(read('components/onboarding/plan/screens/SavePlanScreen.tsx')).not.toContain(old);
    expect((CREATOR_PROMO_UI_STRINGS as readonly string[]).includes(old)).toBe(false);
    for (const lang of NON_ENGLISH) expect(CREATOR_PROMO_TRANSLATIONS[lang]?.[old]).toBeUndefined();
});

describe.each(INFORMAL_LANGS)('speaks informally in %s', lang => {
    it('addresses the user as one person', () => {
        const formal = Object.entries(WEB_AUDIT_TRANSLATIONS[lang as Lang] ?? {})
            .map(([src, value]) => ({ src, words: FORMAL[lang](value) }))
            .filter(row => row.words.length > 0);
        expect(formal).toEqual([]);
    });
});
