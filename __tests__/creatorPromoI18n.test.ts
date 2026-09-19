jest.mock('../lib/creatorPromoInstallation', () => ({ creatorPromoInstallationId: jest.fn() }));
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
import { CREATOR_PROMO_TRANSLATIONS, CREATOR_PROMO_UI_STRINGS } from '../constants/i18n/creatorPromoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { CREATOR_RENEWAL_TERMS_TEMPLATE, creatorPromoError } from '../lib/creatorPromo';

const ts = require('typescript') as typeof import('typescript');

jest.mock('react-native-purchases', () => ({ __esModule: true, PRODUCT_CATEGORY: { SUBSCRIPTION: 'SUBSCRIPTION' }, default: {} }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/subscription', () => ({ initRevenueCat: jest.fn(), isExpoGo: false }));

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
// Wide enough that a future {startDate} or {end_date} is actually inspected.
// The old lowercase-only form matched neither, so both sides of the assertion
// below evaluated to [] and a translation that dropped the token passed.
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const PERIOD_LABELS = new Set(['week', 'month', '2 months', '3 months', '6 months', 'year']);
const TWO_WEEK_PROMISE = /\b14\b|zwei Wochen|quinze jours|deux semaines|quincena|dos semanas|due settimane|quindici giorni|twee weken|veertien dagen|iki hafta|أسبوعين/iu;

function decodeJsx(value: string): string {
  return value
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parse real TS/JSX nodes so comments are ignored and both quote styles,
 * including double-quoted JSX attributes, are covered. */
function userFacingLiterals(file: string): string[] {
  const source = readFileSync(join(__dirname, '..', file), 'utf8');
  const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = new Set<string>();
  const visit = (node: import('typescript').Node) => {
    let value: string | null = null;
    if (ts.isStringLiteralLike(node)) value = node.text;
    else if (ts.isJsxText(node)) value = node.getText(root);
    if (value !== null) {
      const literal = decodeJsx(value);
      const looksLikeCopy = /^(?:[A-Z]|e\.g\.)/.test(literal) && literal.includes(' ');
      const creatorOnly = file.endsWith('SavePlanScreen.tsx')
        ? /creator (?:code|offer)/i.test(literal)
        : true;
      if (looksLikeCopy && creatorOnly) found.add(literal);
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return [...found];
}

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
    expect(translated).not.toMatch(TWO_WEEK_PROMISE);
  });

  it('states a month in the renewal disclosure', () => {
    const disclosure = dict[CREATOR_RENEWAL_TERMS_TEMPLATE];
    const month = dict.month;
    expect(disclosure).toContain(month);
    if (lang === 'es') expect(disclosure).not.toMatch(/^Consigue\b/i);
    if (lang === 'nl') expect(disclosure).not.toMatch(/^Krijg\b/i);
  });
});

test('the source list covers the disclosure template and every status message', () => {
  const strings = new Set<string>(CREATOR_PROMO_UI_STRINGS);
  expect(strings.has(CREATOR_RENEWAL_TERMS_TEMPLATE)).toBe(true);
  for (const status of ['update_required','invalid_code','unavailable','not_started','exhausted','rate_limited','not_eligible',
    'already_pro','already_claimed','delivery_mismatch','platform_unavailable','unauthenticated','profile_pending','anything_else']) {
    expect(strings.has(creatorPromoError(status))).toBe(true);
  }
});

test('the source list covers every creator literal rendered or returned by the feature', () => {
  const strings = new Set<string>(CREATOR_PROMO_UI_STRINGS);
  const files = [
    'components/CreatorPromoCard.tsx',
    'app/profile/creator-offer.tsx',
    'components/onboarding/plan/screens/SavePlanScreen.tsx',
    'lib/creatorPromo.ts',
  ];
  for (const file of files) {
    for (const literal of userFacingLiterals(file)) {
      expect({ file, literal, known: strings.has(literal) }).toEqual({ file, literal, known: true });
    }
  }
});

test('superseded copy is gone and shared retry translations are not overridden here', () => {
  const strings = new Set<string>(CREATOR_PROMO_UI_STRINGS);
  expect(strings.has('Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.')).toBe(false);
  expect(strings.has('Finish a redemption or check when your free access ends.')).toBe(false);
  for (const lang of NON_ENGLISH) {
    expect(CREATOR_PROMO_TRANSLATIONS[lang]?.['Please try again.']).toBeUndefined();
    expect(CREATOR_PROMO_TRANSLATIONS[lang]?.['Please sign in again.']).toBeUndefined();
  }
});
