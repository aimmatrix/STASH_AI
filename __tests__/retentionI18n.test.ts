/**
 * Translation coverage for the retention save-step + exit surveys.
 *
 * lib/retentionOffers.ts and lib/exitSurveyReasons.ts declare every string
 * the exit flows show; each must exist in the source-keyed tables for all
 * seven non-English languages or it silently ships in English (the fate of
 * the ORIGINAL exit-survey labels, untranslated from 2026-06 until this
 * module backfilled them). Mirrors __tests__/friendsI18n.test.ts.
 */

import fs from 'fs';
import path from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { TRIAL_CANCEL_REASONS, ACCOUNT_DELETE_REASONS } from '../lib/exitSurveyReasons';

const OFFERS_FILE = path.join(__dirname, '..', 'lib', 'retentionOffers.ts');

/** Every string literal assigned to a user-facing SaveStepSpec field. */
function extractOfferStrings(source: string): string[] {
    const found = new Set<string>();
    // headline: '...', proceedLabel: CONST (skipped), label: '...',
    // body: ['...', '...'], plus the const notice = '...' assignment and the
    // CANCEL_PROCEED / DELETE_PROCEED constants.
    const fieldRe = /\b(?:headline|label)\s*:\s*'((?:\\.|[^'\\])*)'/g;
    for (const m of source.matchAll(fieldRe)) found.add(m[1].replace(/\\(.)/g, '$1'));
    const bodyRe = /\bbody\s*:\s*\[([\s\S]*?)\]/g;
    for (const m of source.matchAll(bodyRe)) {
        for (const lit of m[1].matchAll(/'((?:\\.|[^'\\])*)'/g)) {
            found.add(lit[1].replace(/\\(.)/g, '$1'));
        }
    }
    const constRe = /\b(?:CANCEL_PROCEED|DELETE_PROCEED|notice)\s*=\s*\n?\s*'((?:\\.|[^'\\])*)'/g;
    for (const m of source.matchAll(constRe)) found.add(m[1].replace(/\\(.)/g, '$1'));
    return [...found];
}

// Modal chrome + customer-center alert copy (declared at the call sites, so
// listed here explicitly — keep in sync when rewording).
const CHROME_STRINGS = [
    'Cancel Stash Pro',
    "Before you cancel — what's the main reason? This is optional and helps us improve.",
    'Continue to cancel',
    'Keep my Pro',
    'Before you go',
    "What's the main reason you're deleting your account? This is optional and helps us improve.",
    'Delete account',
    'Tell us more (optional)',
    'Anything specific? (optional)',
    'You are all set',
    'Pro stays unlocked for the next 30 days, free. Nothing else changes.',
    'Pro is already active',
    'Your Pro access already runs past this offer, so there is nothing to add.',
    'We could not apply the extension. Please try again, or email support.',
    'Could not open subscription management.',
];

const offerStrings = extractOfferStrings(fs.readFileSync(OFFERS_FILE, 'utf8'));
const reasonLabels = [...TRIAL_CANCEL_REASONS, ...ACCOUNT_DELETE_REASONS].map((r) => r.label);
const allStrings = [...new Set([...offerStrings, ...reasonLabels, ...CHROME_STRINGS])];
const languages = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

describe('Retention copy translation coverage', () => {
    it('extracts a plausible number of strings from retentionOffers.ts', () => {
        // Guards the extractor itself — if the regexes stop matching, the
        // per-language assertions would vacuously pass.
        expect(offerStrings.length).toBeGreaterThan(20);
        expect(allStrings.length).toBeGreaterThan(40);
    });

    it.each(languages)('has a translation for every retention string in %s', (code) => {
        const table = getAutoTranslations(code);
        const missing = allStrings.filter((s) => !table[s]);
        expect(missing).toEqual([]);
    });
});
