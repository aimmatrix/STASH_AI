import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { STASH_BOT_NUDGE_TRANSLATIONS, STASH_BOT_NUDGE_UI_STRINGS } from '../constants/i18n/stashBotNudgeStrings';
import { allNudgeSources, pickStashBotNudge } from '../lib/stashBot/nudges';

// Every line and button a Stash Bot nudge can show (lib/stashBot/nudges.ts). A typo'd key, a
// dropped language or a lost placeholder would otherwise ship silently as English.
const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;
const placeholders = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();

describe('Stash Bot nudge i18n', () => {
    it('lists every nudge source except the one already translated elsewhere', () => {
        const mine = new Set<string>(STASH_BOT_NUDGE_UI_STRINGS);
        expect(allNudgeSources().filter((s) => !mine.has(s))).toEqual(['Log a spend']);
        expect(mine.size).toBe(STASH_BOT_NUDGE_UI_STRINGS.length);
    });

    it.each(LANGS)('%s translates every source and keeps its placeholders', (lang) => {
        const table = getAutoTranslations(lang);
        expect(Object.keys(STASH_BOT_NUDGE_TRANSLATIONS[lang] ?? {}).sort()).toEqual([...STASH_BOT_NUDGE_UI_STRINGS].sort());
        for (const key of allNudgeSources()) {
            expect({ key, ok: typeof table[key] === 'string' && table[key].trim() !== '' && table[key] !== key }).toEqual({ key, ok: true });
            expect({ key, p: placeholders(table[key]) }).toEqual({ key, p: placeholders(key) });
        }
    });

    it('the picker speaks the user\'s language and isolates names (RTL)', () => {
        const input = { now: new Date(2026, 9, 20, 12), alive: true, seed: 42, mood: 'happy' as const, loggedToday: true, battery: 'ok' as const, goals: [{ id: 'g1', name: 'Holiday', current: 950, target: 1000 }] };
        const ar = pickStashBotNudge({ ...input, language: 'ar' })!;
        expect(ar.line).toContain('⁨Holiday⁩');
        expect(ar.line).toMatch(/[؀-ۿ]/);
        expect(ar.cta?.label).toBe(getAutoTranslations('ar')['Open goal']);
        const de = pickStashBotNudge({ ...input, language: 'de' })!;
        expect(de.cta?.label).toBe('Ziel öffnen');
        expect(pickStashBotNudge({ ...input, language: 'en' })!.cta?.label).toBe('Open goal');
    });
});
