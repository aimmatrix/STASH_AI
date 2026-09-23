/**
 * Guard for constants/i18n/whisperStrings.ts: the AI Whisper card's new copy
 * and the free-user 8:30pm check-in line. Source-keyed i18n fails silently
 * (the English key renders), so every language must carry every key, and every
 * key must still be a literal the app actually passes to translateUiString.
 */

import fs from 'fs';
import path from 'path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { WHISPER_TRANSLATIONS } from '../constants/i18n/whisperStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

const ENGLISH_KEYS = [
    'Edit budget',
    "That's today's read — Pro gets you a fresh one whenever your numbers move.",
    '🧠 Spent anything today? Log it in a few seconds.',
];

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

describe('whisperStrings', () => {
    it.each(NON_ENGLISH)('%s has every key, translated', (code) => {
        const table = WHISPER_TRANSLATIONS[code] ?? {};
        expect(Object.keys(table).sort()).toEqual([...ENGLISH_KEYS].sort());
        for (const key of ENGLISH_KEYS) {
            expect(table[key]?.trim()).toBeTruthy();
            expect(table[key]).not.toBe(key);
        }
    });

    it('keeps the reminder emoji in every language', () => {
        for (const code of NON_ENGLISH) {
            expect(WHISPER_TRANSLATIONS[code]?.['🧠 Spent anything today? Log it in a few seconds.']).toMatch(/^🧠 /);
        }
    });

    it('every key is still used by the code it translates', () => {
        const sources = read('components/AIWhisper.tsx') + read('lib/notificationService.ts');
        for (const key of ENGLISH_KEYS) expect(sources).toContain(key);
    });
});
