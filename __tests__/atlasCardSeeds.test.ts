/**
 * The Subscription-audit and Smart Swap cards hand Atlas a seed question. The
 * question must be in the user's language (templates translated first, then
 * merchant / amounts / server text filled in) and carry a stable intent id.
 * Regression 2026-10-14: both cards sent finished English to Atlas for every
 * user, because the text was built with template literals and nothing was
 * translated.
 */
import fs from 'fs';
import path from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import {
    buildMerchantNudgeAskSeed,
    buildSubscriptionAlternativeAskSeed,
    MERCHANT_NUDGE_INTENT_ID,
    MERCHANT_NUDGE_SEED_TEMPLATE,
    SUB_AUDIT_SEED_SOURCES,
    SUBSCRIPTION_AUDIT_INTENT_IDS,
    renderInsightAskSeed,
} from '../lib/insightActions';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const ROOT = path.join(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const SUB: Omit<Parameters<typeof buildSubscriptionAlternativeAskSeed>[0], 'verdict'> = {
    merchant: 'Spotify',
    amount: 10.5,
    currencySymbol: '£',
    currencyCode: 'GBP',
    category: 'Entertainment',
    reason: 'You rarely use it.',
    hasDuplicate: true,
    alternatives: [{ name: 'YouTube Music' }, { name: 'Tidal' }],
    nextStep: 'Switch to annual before the 12th.',
};

const ENGLISH_FRAGMENTS = [
    'I pay', 'Category:', 'audit reason', 'overlapping', 'Start with these options', 'Suggested next step',
    'Help me cancel', 'Help me lower', 'Help me assess', 'Sanity-check', 'cancel it cleanly', 'lower this cost', 'Smart Swap', 'like-for-like',
];

afterEach(() => setActiveTranslationLanguage('en'));

describe('English output is unchanged in meaning and keeps the data', () => {
    it('cut', () => {
        const seed = buildSubscriptionAlternativeAskSeed({ ...SUB, verdict: 'cut' });
        expect(seed).toBe(
            'I pay £10.50/mo for Spotify. Category: Entertainment. The audit reason was: "You rarely use it.". I may be paying for overlapping or duplicate access too. Start with these options and confirm current prices: YouTube Music, Tidal. ' +
            SUB_AUDIT_SEED_SOURCES.cut + ' Suggested next step: Switch to annual before the 12th.',
        );
    });

    it('unknown amount and blank merchant fall back without a fake number', () => {
        const seed = buildSubscriptionAlternativeAskSeed({ merchant: '  ', verdict: 'keep' });
        expect(seed).toBe('I pay for this subscription, but I am not sure how much per month. ' + SUB_AUDIT_SEED_SOURCES.keep);
    });

    it('smart swap', () => {
        expect(buildMerchantNudgeAskSeed('Shop A costs more.')).toBe(MERCHANT_NUDGE_SEED_TEMPLATE.replace('{summary}', 'Shop A costs more.'));
    });
});

describe.each(NON_ENGLISH)('seeds are translated first and filled after (%s)', (lang) => {
    const table = getAutoTranslations(lang);
    const tr = (en: string) => table[en] ?? en;

    it.each(['cut', 'renegotiate', 'keep'] as const)('subscription audit %s has no English template text', (verdict) => {
        setActiveTranslationLanguage(lang);
        const seed = buildSubscriptionAlternativeAskSeed({ ...SUB, verdict, translate: tr });
        for (const f of ENGLISH_FRAGMENTS) expect(seed).not.toContain(f);
        // Data is filled after translation, byte for byte.
        expect(seed).toContain('Spotify');
        expect(seed).toContain('YouTube Music, Tidal');
        expect(seed).toContain('You rarely use it.');
        expect(seed).toContain('Switch to annual before the 12th.');
        expect(seed).toMatch(/10[.,]50/);
        // No placeholder survived.
        expect(seed).not.toMatch(/\{[a-zA-Z]+\}/);
    });

    it('unknown-amount and fallback-merchant variants are translated too', () => {
        const seed = buildSubscriptionAlternativeAskSeed({ merchant: '', verdict: 'renegotiate', translate: tr });
        for (const f of ENGLISH_FRAGMENTS) expect(seed).not.toContain(f);
        expect(seed).not.toContain('this subscription');
        expect(seed).not.toMatch(/\{[a-zA-Z]+\}/);
    });

    it('smart swap wrapper is translated and the summary is inserted untouched', () => {
        const summary = 'Jouw {category} gemiddelde ... {summary} £4.50';
        const seed = buildMerchantNudgeAskSeed(summary, tr);
        for (const f of ENGLISH_FRAGMENTS) expect(seed).not.toContain(f);
        expect(seed).toContain(summary);
    });
});

describe('amounts follow the UI language decimal mark', () => {
    it('Dutch: comma; English: dot', () => {
        setActiveTranslationLanguage('nl');
        expect(buildSubscriptionAlternativeAskSeed({ ...SUB, verdict: 'keep' })).toContain('£10,50/mo');
        setActiveTranslationLanguage('en');
        expect(buildSubscriptionAlternativeAskSeed({ ...SUB, verdict: 'keep' })).toContain('£10.50/mo');
    });
});

describe('stable intent ids', () => {
    it('are fixed, distinct and never language-dependent', () => {
        expect(SUBSCRIPTION_AUDIT_INTENT_IDS).toEqual({
            cut: 'insight.sub_audit.cut',
            renegotiate: 'insight.sub_audit.renegotiate',
            keep: 'insight.sub_audit.keep',
        });
        expect(MERCHANT_NUDGE_INTENT_ID).toBe('insight.merchant_nudge');
    });

    it('renderInsightAskSeed passes an already-localised seed through untouched', () => {
        const nl = getAutoTranslations('nl');
        const seed = buildSubscriptionAlternativeAskSeed({ ...SUB, verdict: 'cut', translate: (s) => nl[s] ?? s });
        expect(renderInsightAskSeed({ type: 'ask_atlas', label: 'x', askSeed: seed } as any, (s) => nl[s] ?? s)).toBe(seed);
    });
});

describe('the cards use the translating builders', () => {
    it('SubscriptionAuditCard translates the seed and sends its intent id', () => {
        const src = read('components/SubscriptionAuditCard.tsx');
        expect(src).toContain('translate: translateUiString');
        expect(src).toContain('intentId: SUBSCRIPTION_AUDIT_INTENT_IDS[item.verdict]');
    });

    it('MerchantNudgeCard builds its seed through buildMerchantNudgeAskSeed, not a literal', () => {
        const src = read('components/MerchantNudgeCard.tsx');
        expect(src).toContain('buildMerchantNudgeAskSeed(summary, translateUiString)');
        expect(src).not.toContain('Help me assess this Smart Swap');
    });

    it('the insight action hook reports the intent id with the tap', () => {
        expect(read('hooks/useInsightAction.ts')).toContain('intent_id: action.intentId');
    });
});

describe('Compare card', () => {
    it('does not build any Atlas question (nothing to translate)', () => {
        for (const rel of ['components/CompareCard.tsx', 'app/compare.tsx']) {
            const src = read(rel);
            expect(src).not.toMatch(/\/assistant\//);
            expect(src).not.toMatch(/\bask[:=]/);
        }
    });
});
