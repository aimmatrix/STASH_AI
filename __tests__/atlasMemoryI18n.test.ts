/**
 * constants/i18n/atlasMemoryStrings.ts: the Atlas memory copy is translated in
 * every non-English app language. Source-keyed i18n fails silently (the English
 * key renders), so this checks the module, the merged table the app reads, and
 * that every string the memory UI renders is either in the module or already a
 * generic translated source.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { ATLAS_MEMORY_TRANSLATIONS, ATLAS_MEMORY_UI_STRINGS } from '../constants/i18n/atlasMemoryStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const tokens = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();
const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

const UI_FILES = [
    'app/profile/atlas-memory.tsx',
    'components/chat/MemoryNotice.tsx',
    'components/chat/MemoryOptInCard.tsx',
    'components/chat/AtlasMemoryPrompt.tsx',
    'components/chat/MemoryForgetCard.tsx',
    'components/chat/MemoryFocusChip.tsx',
    'components/chat/ActionProposalCard.tsx',
    'lib/atlasMemory.ts',
];
// The Profile row's accessibility hint lives in the (large) Profile screen.
const uiSource = [...UI_FILES, 'app/(tabs)/profile.tsx'].map(read).join('\n');

describe.each(NON_ENGLISH)('Atlas memory copy is translated in %s', (lang) => {
    const dict = ATLAS_MEMORY_TRANSLATIONS[lang] ?? {};

    it.each(ATLAS_MEMORY_UI_STRINGS)('%s', (src) => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect(tokens(translated)).toEqual(tokens(src));
        if (/\bStash\b/.test(src)) expect(translated).toContain('Stash');
        if (/\bAtlas\b/.test(src)) expect(translated).toContain('Atlas');
        // Reaches the app through the merged table, not just this module.
        expect(getAutoTranslations(lang)[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(ATLAS_MEMORY_UI_STRINGS);
        expect(Object.keys(dict).filter((k) => !known.has(k))).toEqual([]);
    });
});

describe('the source list matches what the UI renders', () => {
    it('every source string appears in a memory UI file', () => {
        const unused = ATLAS_MEMORY_UI_STRINGS.filter((s) => !uiSource.includes(s));
        expect(unused).toEqual([]);
    });

    it('every translateUiString literal in the memory UI is translated everywhere', () => {
        const literals = new Set<string>();
        for (const file of UI_FILES) {
            for (const m of read(file).matchAll(/translateUiString\((['"])((?:(?!\1).)+)\1\)/g)) literals.add(m[2]);
        }
        for (const lang of NON_ENGLISH) {
            const table = getAutoTranslations(lang);
            const missing = [...literals].filter((s) => !table[s]?.trim());
            expect({ lang, missing }).toEqual({ lang, missing: [] });
        }
    });

    it('every plain English line the memory UI renders as JSX text is translated everywhere', () => {
        // JSX text children of the new files: >Some words.</Text>
        const lines = new Set<string>();
        for (const file of UI_FILES.filter((f) => f !== 'components/chat/ActionProposalCard.tsx' && f !== 'lib/atlasMemory.ts')) {
            for (const m of read(file).matchAll(/>\s*([A-Z][^<>{}]*[a-z.?!])\s*<\//g)) lines.add(m[1].replace(/[ \t\r\n]+/g, ' ').trim()); // ASCII only, like JSX: U+00A0 is meaningful (the footnote path)
        }
        expect(lines.size).toBeGreaterThan(10);
        for (const lang of NON_ENGLISH) {
            const table = getAutoTranslations(lang);
            const missing = [...lines].filter((s) => !table[s]?.trim());
            expect({ lang, missing }).toEqual({ lang, missing: [] });
        }
    });

    it('the notice copy table is covered', () => {
        const copy = read('components/chat/MemoryNotice.tsx');
        for (const m of copy.matchAll(/^\s+\w+: (['"])((?:(?!\1).)+)\1,$/gm)) {
            for (const lang of NON_ENGLISH) expect({ lang, s: m[2], t: !!getAutoTranslations(lang)[m[2]] }).toEqual({ lang, s: m[2], t: true });
        }
    });

    it('the date and hint strings built in code are translated', () => {
        const wanted = [
            'About: {fact}',
            'This deletes 1 memory Atlas saved. Bills and goals in Stash stay.',
            'This deletes {count} memories Atlas saved. Bills and goals in Stash stay.',
            'Atlas keeps useful things you mention, like plans, bills coming up and preferences, and uses them in future chats. Chat history is separate.',
            "Atlas won't save or use memories. What's already saved stays here until you delete it. Chat history is separate.",
            // V2: the plain statements and the quiet notices are assembled in code.
            'Saved {count} things to Atlas memory',
            'Saved on {date}', 'From an Atlas chat on {date}', 'Why: {reason}',
            'due {date}', 'around {month}', 'about {amount}', 'after {date}', 'from {date}', 'until {date}', '{start} to {end}',
            'Considering', 'Planning', 'If…', 'Needs a check', 'Bought', 'Cancelled', 'Paid',
            'Something you told Atlas',
        ];
        for (const lang of NON_ENGLISH) {
            const table = getAutoTranslations(lang);
            expect({ lang, missing: wanted.filter((s) => !table[s]) }).toEqual({ lang, missing: [] });
        }
    });
});
