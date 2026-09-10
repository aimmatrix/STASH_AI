/**
 * __tests__/creatorPromoI18n.test.ts
 *
 * Every creator promo string must be translated in every supported non-English
 * language, and no translation may shorten the promised month. Source-keyed
 * i18n fails silently (the English key renders), so this is the guard.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { CREATOR_PROMO_UI_STRINGS } from '../constants/i18n/creatorPromoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { CREATOR_RENEWAL_TERMS_TEMPLATE, creatorPromoError } from '../lib/creatorPromo';

jest.mock('react-native-purchases', () => ({ __esModule: true, PRODUCT_CATEGORY: { SUBSCRIPTION: 'SUBSCRIPTION' }, default: {} }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/subscription', () => ({ initRevenueCat: jest.fn(), isExpoGo: false }));

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-z]+\}/g;
const PERIOD_LABELS = new Set(['week', 'month', '2 months', '3 months', '6 months', 'year']);

describe.each(NON_ENGLISH)('creator promo copy is translated in %s', lang => {
  const dict = AUTO_TRANSLATIONS[lang] ?? {};
  it.each(CREATOR_PROMO_UI_STRINGS)('%s', source => {
    const translated = dict[source];
    expect(typeof translated).toBe('string');
    expect(translated.trim().length).toBeGreaterThan(0);
    // Period nouns may legitimately match English (e.g. Dutch 'week'); every sentence must differ.
    if (!PERIOD_LABELS.has(source)) expect(translated).not.toBe(source);
    // Tokens are filled after translation, so every one must survive verbatim.
    expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
    expect(translated).not.toMatch(/\b14\b/);
  });
});

test('the source list covers the disclosure template and every status message', () => {
  const strings = new Set<string>(CREATOR_PROMO_UI_STRINGS);
  expect(strings.has(CREATOR_RENEWAL_TERMS_TEMPLATE)).toBe(true);
  for (const status of ['update_required','invalid_code','unavailable','exhausted','rate_limited','not_eligible',
    'already_pro','already_claimed','platform_unavailable','unauthenticated','profile_pending','anything_else']) {
    expect(strings.has(creatorPromoError(status))).toBe(true);
  }
});

test('the source list covers every literal the card and profile screen render', () => {
  const strings = new Set<string>(CREATOR_PROMO_UI_STRINGS);
  const files = ['components/CreatorPromoCard.tsx', 'app/profile/creator-offer.tsx'];
  for (const file of files) {
    const src = readFileSync(join(__dirname, '..', file), 'utf8');
    // Single-quoted JSX/TS literals that read as sentences (contain a space).
    for (const [, literal] of src.matchAll(/'([A-Z][^'\n]*? [^'\n]*?)'/g)) {
      if (literal.startsWith('../') || literal.includes('{ ') || literal.includes('=>')) continue;
      expect({ file, literal, known: strings.has(literal) }).toEqual({ file, literal, known: true });
    }
  }
});
