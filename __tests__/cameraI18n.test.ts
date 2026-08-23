/**
 * Translation coverage for the in-app camera.
 *
 * components/StashCamera.tsx is the one surface behind every capture in the
 * app, and every string it hands to t() must exist in the source-keyed tables
 * for all seven non-English languages — otherwise it silently ships in
 * English to everyone outside the UK.
 *
 * This reads the component's source rather than a hardcoded list, so adding a
 * string to the camera without translating it fails here instead of in a
 * user's hands. The four per-mode Records are read too: their values never
 * appear inside a t(...) call, they are looked up by mode and passed in.
 *
 * The templates carrying {amount}/{subject}/{n} get a second check. A dropped
 * token doesn't fall back to English — it renders the brace literally, and in
 * the chore-proof case that means a child is told "then {amount} lands in your
 * pot".
 */

import fs from 'fs';
import path from 'path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const CAMERA_FILE = path.join(__dirname, '..', 'components', 'StashCamera.tsx');
const source = fs.readFileSync(CAMERA_FILE, 'utf8');

const LANGS = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

/** Records whose values are passed to t() by mode rather than written inline. */
const MODE_RECORDS = ['DEFAULT_HINT', 'DEFAULT_CONFIRM_TITLE', 'CONFIRM_ACTION', 'NO_ACCESS_BODY'];

function extractCameraStrings(src: string): string[] {
    const found = new Set<string>();

    // Direct t('…') calls.
    for (const m of src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'\)/g)) {
        if (m[1]) found.add(m[1].replace(/\\'/g, "'"));
    }

    // Per-mode Record values: receipt/statement/proof → 'copy'.
    for (const name of MODE_RECORDS) {
        const start = src.indexOf(`const ${name}`);
        expect(start).toBeGreaterThan(-1);
        const body = src.slice(start, src.indexOf('};', start));
        for (const m of body.matchAll(/:\s*'((?:[^'\\]|\\.)*)'/g)) {
            if (m[1]) found.add(m[1].replace(/\\'/g, "'"));
        }
    }

    return [...found];
}

/**
 * Copy the camera is handed by its callers. Listed rather than source-derived
 * because these live in screens full of unrelated strings; the chore ones move
 * real money, so they are the last place an untranslated string should show up.
 */
const CALLER_STRINGS = [
    'Receipt',
    'Statement',
    'Chore proof',
    'Photos are read, then discarded — never stored',
    'Only a parent sees this photo',
    'A parent checks the photo, then {amount} lands in your pot.',
    'A parent checks the photo before it counts.',
];

const TOKEN = /\{[a-z]+\}/g;

describe('in-app camera translation coverage', () => {
    const cameraStrings = extractCameraStrings(source);

    it('finds the camera copy in the component source', () => {
        // A refactor that moves copy out of t(...) would otherwise make this
        // whole suite pass by checking nothing.
        expect(cameraStrings.length).toBeGreaterThanOrEqual(20);
        expect(cameraStrings).toContain('Camera access needed');
        expect(cameraStrings).toContain('Fit the whole receipt in the frame');
        expect(cameraStrings).toContain('Send this for approval?');
    });

    it.each(LANGS)('translates every camera string into %s', (lang) => {
        const table = AUTO_TRANSLATIONS[lang];
        const missing = [...cameraStrings, ...CALLER_STRINGS].filter((s) => !table[s]);
        expect(missing).toEqual([]);
    });

    it.each(LANGS)('keeps every interpolation token intact in %s', (lang) => {
        const table = AUTO_TRANSLATIONS[lang];
        const broken: string[] = [];

        for (const src of [...cameraStrings, ...CALLER_STRINGS]) {
            const tokens = src.match(TOKEN);
            if (!tokens) continue;
            const translated = table[src];
            if (!translated) continue; // covered by the test above
            for (const token of tokens) {
                if (!translated.includes(token)) broken.push(`${src} → ${translated} (lost ${token})`);
            }
        }

        expect(broken).toEqual([]);
    });

    it('carries the reward template, which is the one that spends money', () => {
        const template = 'A parent checks the photo, then {amount} lands in your pot.';
        for (const lang of LANGS) {
            expect(AUTO_TRANSLATIONS[lang][template]).toEqual(expect.stringContaining('{amount}'));
        }
    });
});
