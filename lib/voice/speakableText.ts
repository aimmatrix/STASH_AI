// lib/voice/speakableText.ts
// PURE text → speakable-text normalization for the Solon voice call (no native
// imports, so jest tests it directly).
//
// Why: the TTS engine misreads currency notation — "£12.50" can come out as
// "twelve dollars fifty", "twelve point five zero", or with "cents" instead of
// "pence" — and the brain itself sometimes writes "cents" regardless of the
// user's region. Big figures like Safe-to-Spend / total balance are where it
// shows. The fix is deterministic, BEFORE synthesis:
//
//   1. Expand symbol-notated amounts into words the TTS can't misread, using
//      unit words in the REPLY language (profiles.language).
//   2. Fix stray minor-unit WORDS the brain wrote for the wrong region.
//
// If a language/currency pair has no table entry, expansion is skipped for that
// amount so TTS reads the native symbol notation in-language.
//
// Only the TTS INPUT is transformed — captions reveal the same speakable text;
// the original reply is preserved in the turn history.

import {
    DEFAULT_LANGUAGE,
    isSupportedLanguage,
    type LanguageCode,
} from '../../constants/i18n/languages';

/** [singular, plural] word pairs + how many digits the minor unit has. */
interface CurrencyUnits {
  major: [string, string];
  minor: [string, string];
  minorDigits: number;
}

type SymbolUnits = Record<string, CurrencyUnits>;

// Symbol → spoken units per reply language. 'CA$' must be listed before '$' in
// the alternation so it wins the match.
const UNITS_BY_LANG: Record<LanguageCode, SymbolUnits> = {
  en: {
    'CA$': { major: ['dollar', 'dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
    '£': { major: ['pound', 'pounds'], minor: ['penny', 'pence'], minorDigits: 2 },
    '$': { major: ['dollar', 'dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
    '€': { major: ['euro', 'euros'], minor: ['cent', 'cents'], minorDigits: 2 },
    '₦': { major: ['naira', 'naira'], minor: ['kobo', 'kobo'], minorDigits: 2 },
    '₺': { major: ['lira', 'lira'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'د.إ': { major: ['dirham', 'dirhams'], minor: ['fils', 'fils'], minorDigits: 2 },
    'ر.ع.': { major: ['rial', 'rials'], minor: ['baisa', 'baisa'], minorDigits: 3 },
  },
  de: {
    'CA$': { major: ['Dollar', 'Dollar'], minor: ['Cent', 'Cent'], minorDigits: 2 },
    '£': { major: ['Pfund', 'Pfund'], minor: ['Penny', 'Pence'], minorDigits: 2 },
    '$': { major: ['Dollar', 'Dollar'], minor: ['Cent', 'Cent'], minorDigits: 2 },
    '€': { major: ['Euro', 'Euro'], minor: ['Cent', 'Cent'], minorDigits: 2 },
    '₦': { major: ['Naira', 'Naira'], minor: ['Kobo', 'Kobo'], minorDigits: 2 },
    '₺': { major: ['Lira', 'Lira'], minor: ['Kuruş', 'Kuruş'], minorDigits: 2 },
    'د.إ': { major: ['Dirham', 'Dirham'], minor: ['Fils', 'Fils'], minorDigits: 2 },
    'ر.ع.': { major: ['Rial', 'Rial'], minor: ['Baisa', 'Baisa'], minorDigits: 3 },
  },
  es: {
    'CA$': { major: ['dólar', 'dólares'], minor: ['centavo', 'centavos'], minorDigits: 2 },
    '£': { major: ['libra', 'libras'], minor: ['penique', 'peniques'], minorDigits: 2 },
    '$': { major: ['dólar', 'dólares'], minor: ['centavo', 'centavos'], minorDigits: 2 },
    '€': { major: ['euro', 'euros'], minor: ['céntimo', 'céntimos'], minorDigits: 2 },
    '₦': { major: ['naira', 'nairas'], minor: ['kobo', 'kobo'], minorDigits: 2 },
    '₺': { major: ['lira', 'liras'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'د.إ': { major: ['dirham', 'dirhams'], minor: ['fils', 'fils'], minorDigits: 2 },
    'ر.ع.': { major: ['rial', 'riales'], minor: ['baisa', 'baisa'], minorDigits: 3 },
  },
  fr: {
    'CA$': { major: ['dollar', 'dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
    '£': { major: ['livre', 'livres'], minor: ['penny', 'pence'], minorDigits: 2 },
    '$': { major: ['dollar', 'dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
    '€': { major: ['euro', 'euros'], minor: ['centime', 'centimes'], minorDigits: 2 },
    '₦': { major: ['naira', 'nairas'], minor: ['kobo', 'kobo'], minorDigits: 2 },
    '₺': { major: ['livre', 'livres'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'د.إ': { major: ['dirham', 'dirhams'], minor: ['fils', 'fils'], minorDigits: 2 },
    'ر.ع.': { major: ['rial', 'rials'], minor: ['baisa', 'baisa'], minorDigits: 3 },
  },
  it: {
    'CA$': { major: ['dollaro', 'dollari'], minor: ['centesimo', 'centesimi'], minorDigits: 2 },
    '£': { major: ['sterlina', 'sterline'], minor: ['penny', 'pence'], minorDigits: 2 },
    '$': { major: ['dollaro', 'dollari'], minor: ['centesimo', 'centesimi'], minorDigits: 2 },
    '€': { major: ['euro', 'euro'], minor: ['centesimo', 'centesimi'], minorDigits: 2 },
    '₦': { major: ['naira', 'naira'], minor: ['kobo', 'kobo'], minorDigits: 2 },
    '₺': { major: ['lira', 'lire'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'د.إ': { major: ['dirham', 'dirham'], minor: ['fils', 'fils'], minorDigits: 2 },
    'ر.ع.': { major: ['rial', 'rial'], minor: ['baisa', 'baisa'], minorDigits: 3 },
  },
  nl: {
    'CA$': { major: ['dollar', 'dollar'], minor: ['cent', 'cent'], minorDigits: 2 },
    '£': { major: ['pond', 'ponden'], minor: ['pence', 'pence'], minorDigits: 2 },
    '$': { major: ['dollar', 'dollar'], minor: ['cent', 'cent'], minorDigits: 2 },
    '€': { major: ['euro', 'euro'], minor: ['cent', 'cent'], minorDigits: 2 },
    '₦': { major: ['naira', 'naira'], minor: ['kobo', 'kobo'], minorDigits: 2 },
    '₺': { major: ['lira', 'lira'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'د.إ': { major: ['dirham', 'dirham'], minor: ['fils', 'fils'], minorDigits: 2 },
    'ر.ع.': { major: ['rial', 'rial'], minor: ['baisa', 'baisa'], minorDigits: 3 },
  },
  tr: {
    'CA$': { major: ['dolar', 'dolar'], minor: ['sent', 'sent'], minorDigits: 2 },
    '£': { major: ['sterlin', 'sterlin'], minor: ['penny', 'pence'], minorDigits: 2 },
    '$': { major: ['dolar', 'dolar'], minor: ['sent', 'sent'], minorDigits: 2 },
    '€': { major: ['euro', 'euro'], minor: ['sent', 'sent'], minorDigits: 2 },
    '₦': { major: ['naira', 'naira'], minor: ['kobo', 'kobo'], minorDigits: 2 },
    '₺': { major: ['lira', 'lira'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'د.إ': { major: ['dirhem', 'dirhem'], minor: ['fils', 'fils'], minorDigits: 2 },
    'ر.ع.': { major: ['riyal', 'riyal'], minor: ['baisa', 'baisa'], minorDigits: 3 },
  },
  ar: {
    'CA$': { major: ['دولار', 'دولار'], minor: ['سنت', 'سنت'], minorDigits: 2 },
    '£': { major: ['جنيه', 'جنيه'], minor: ['بنس', 'بنس'], minorDigits: 2 },
    '$': { major: ['دولار', 'دولار'], minor: ['سنت', 'سنت'], minorDigits: 2 },
    '€': { major: ['يورو', 'يورو'], minor: ['سنت', 'سنت'], minorDigits: 2 },
    '₦': { major: ['نِيْرَة', 'نِيْرَات'], minor: ['كوبو', 'كوبو'], minorDigits: 2 },
    '₺': { major: ['ليرة', 'ليرة'], minor: ['قرش', 'قرش'], minorDigits: 2 },
    'د.إ': { major: ['درهم', 'درهم'], minor: ['فلس', 'فلس'], minorDigits: 2 },
    'ر.ع.': { major: ['ريال', 'ريال'], minor: ['بَيْسَة', 'بَيْسَة'], minorDigits: 3 },
  },
};

// "£10-£20" reads as one glued token unless the range hyphen becomes a word.
const RANGE_BY_LANG: Record<LanguageCode, string> = {
  en: 'to',
  de: 'bis',
  es: 'a',
  fr: 'à',
  it: 'a',
  nl: 'tot',
  tr: 'ile',
  ar: 'إلى',
};

const MINUS_BY_LANG: Record<LanguageCode, string> = {
  en: 'minus',
  de: 'minus',
  es: 'menos',
  fr: 'moins',
  it: 'meno',
  nl: 'min',
  tr: 'eksi',
  ar: 'ناقص',
};

const SYMBOL_ALTERNATION = Object.keys(UNITS_BY_LANG.en)
  .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');

// The trailing (?!,\d{1,2}(?!\d)) rejects comma-DECIMAL amounts (€12,50 as
// written by non-English locales) so we skip expansion and let the TTS read
// the symbol natively — otherwise the match stops at €12 and orphans ",50"
// mid-sentence. Thousands groups (,123) are 3 digits and stay matched.
//
// The leading (?<!\d\s?) on the sign stops a RANGE hyphen being read as a
// minus: "£10-£20" must not become "10 pounds minus 20 pounds". A hyphen right
// after a digit closes a range; anywhere else it is a real negative sign.
const AMOUNT_RE = new RegExp(
  `((?<!\\d\\s?)[-−]\\s?)?(${SYMBOL_ALTERNATION})\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?(?:\\s?(k|K|m|M|bn|BN|Bn))?(?!\\.?\\w)(?!,\\d{1,2}(?!\\d))`,
  'gu',
);

// "£3.4k" / "1.2M" — magnitude suffixes the TTS reads as a letter ("kay", "em").
// Expanded into the reply language BEFORE the unit word.
const MAGNITUDE_BY_LANG: Record<LanguageCode, { k: string; m: string; bn: string }> = {
  en: { k: 'thousand', m: 'million', bn: 'billion' },
  de: { k: 'tausend', m: 'Millionen', bn: 'Milliarden' },
  es: { k: 'mil', m: 'millones', bn: 'mil millones' },
  fr: { k: 'mille', m: 'millions', bn: 'milliards' },
  it: { k: 'mila', m: 'milioni', bn: 'miliardi' },
  nl: { k: 'duizend', m: 'miljoen', bn: 'miljard' },
  tr: { k: 'bin', m: 'milyon', bn: 'milyar' },
  ar: { k: 'ألف', m: 'مليون', bn: 'مليار' },
};

function magnitudeWord(suffix: string, lang: LanguageCode): string {
  const words = MAGNITUDE_BY_LANG[lang];
  const s = suffix.toLowerCase();
  return s === 'k' ? words.k : s === 'm' ? words.m : words.bn;
}

function resolveLanguage(language?: string | null): LanguageCode {
  return isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
}

function getUnits(symbol: string, language: LanguageCode): CurrencyUnits | undefined {
  return UNITS_BY_LANG[language]?.[symbol];
}

function speakAmount(
  units: CurrencyUnits,
  majorStr: string,
  minorStr: string | undefined,
  negative: boolean,
  minusWord: string,
  magnitude?: string,
  lang: LanguageCode = DEFAULT_LANGUAGE,
): string {
  // With a magnitude suffix the digits after the dot are a FRACTION of that
  // magnitude, not minor units: "£3.4k" is "3.4 thousand pounds", never
  // "3 pounds 40 pence".
  if (magnitude) {
    const figure = minorStr ? `${majorStr}.${minorStr}` : majorStr;
    return `${negative ? `${minusWord} ` : ''}${figure} ${magnitudeWord(magnitude, lang)} ${units.major[1]}`;
  }

  const majorNum = Number(majorStr.replace(/,/g, ''));
  const minorVal = minorStr ? parseInt(minorStr.padEnd(units.minorDigits, '0'), 10) : 0;

  const parts: string[] = [];
  if (majorNum > 0 || minorVal === 0) {
    parts.push(`${majorStr} ${majorNum === 1 ? units.major[0] : units.major[1]}`);
  }
  if (minorVal > 0) {
    parts.push(`${minorVal} ${minorVal === 1 ? units.minor[0] : units.minor[1]}`);
  }
  return `${negative ? `${minusWord} ` : ''}${parts.join(' ')}`;
}

export interface MakeSpeakableOptions {
  language?: LanguageCode | string | null;
  currencyCode?: string | null;
}

function normalizeOptions(opts?: MakeSpeakableOptions | string | null): {
  language: LanguageCode;
  currencyCode?: string | null;
} {
  if (typeof opts === 'string' || opts == null) {
    return { language: DEFAULT_LANGUAGE, currencyCode: typeof opts === 'string' ? opts : undefined };
  }
  return {
    language: resolveLanguage(opts.language),
    currencyCode: opts.currencyCode,
  };
}

/** Expand every symbol-notated amount into spoken words for the reply language. */
export function expandCurrencyAmounts(text: string, language: LanguageCode | string = DEFAULT_LANGUAGE): string {
  const lang = resolveLanguage(language);
  const minusWord = MINUS_BY_LANG[lang];

  // Range hyphen → word, BEFORE amounts expand, so "£10-£20" ends up as
  // "10 pounds to 20 pounds" instead of one unpronounceable token.
  const ranged = text.replace(
    new RegExp(`(\\d)\\s?[-−–]\\s?(?=(${SYMBOL_ALTERNATION})?\\d)`, 'gu'),
    `$1 ${RANGE_BY_LANG[lang]} `,
  );

  return ranged.replace(AMOUNT_RE, (match, sign, symbol, major, minor, magnitude) => {
    const units = getUnits(symbol as string, lang);
    if (!units) return match;
    if (!magnitude && minor && (minor as string).length > units.minorDigits) return match;
    return speakAmount(
      units,
      major as string,
      minor as string | undefined,
      Boolean(sign),
      minusWord,
      magnitude as string | undefined,
      lang,
    );
  });
}

// ISO currency code → symbol for minor-unit word fixes.
const SYMBOL_BY_CODE: Record<string, string> = {
  GBP: '£',
  USD: '$',
  CAD: 'CA$',
  EUR: '€',
  NGN: '₦',
  TRY: '₺',
  AED: 'د.إ',
  OMR: 'ر.ع.',
};

// "1200 GBP" / "GBP 1200" — the TTS spells ISO codes out letter-by-letter
// ("gee bee pee"). Rewrite the code to the spoken unit word in-language.
const ISO_CODE_ALTERNATION = 'GBP|USD|CAD|EUR|NGN|TRY|AED|OMR';
const ISO_AFTER_RE = new RegExp(`(\\d)\\s(${ISO_CODE_ALTERNATION})\\b`, 'g');
const ISO_BEFORE_RE = new RegExp(
  `\\b(${ISO_CODE_ALTERNATION})\\s(\\d+(?:,\\d{3})*(?:\\.\\d+)?)`,
  'g',
);

/** Replace ISO currency codes sitting next to a figure with spoken unit words. */
export function expandIsoCurrencyCodes(
  text: string,
  language: LanguageCode | string = DEFAULT_LANGUAGE,
): string {
  const lang = resolveLanguage(language);
  const unitsFor = (code: string) => {
    const symbol = SYMBOL_BY_CODE[code];
    return symbol ? getUnits(symbol, lang) : undefined;
  };
  return text
    .replace(ISO_AFTER_RE, (match, digit, code) => {
      const units = unitsFor(code as string);
      return units ? `${digit} ${units.major[1]}` : match;
    })
    // "GBP 300" → "300 pounds": the code leads in text but trails in speech.
    .replace(ISO_BEFORE_RE, (match, code, figure) => {
      const units = unitsFor(code as string);
      return units ? `${figure} ${units.major[1]}` : match;
    });
}

const PERCENT_GUARD = '\u0001';

/** Replace stray "cent"/"cents" with the user's real minor unit in-language. */
export function fixMinorUnitWords(
  text: string,
  currencyCode?: string | null,
  language: LanguageCode | string = DEFAULT_LANGUAGE,
): string {
  const lang = resolveLanguage(language);
  const symbol = currencyCode ? SYMBOL_BY_CODE[currencyCode] : undefined;
  const units = symbol ? getUnits(symbol, lang) : undefined;
  if (!units) return text;

  const words = units.minor;
  return text
    .replace(/\bper([ -])cent\b/gi, `per$1${PERCENT_GUARD}`)
    .replace(/\bcents\b/gi, words[1])
    .replace(/\bcent\b/gi, words[0])
    .replace(new RegExp(PERCENT_GUARD, 'g'), 'cent');
}

/**
 * Full TTS pre-pass for a Solon reply: correct region-wrong minor-unit words,
 * THEN expand currency notation. `currencyCode` is the user's home currency;
 * `language` is the reply language (profiles.language).
 */
export function makeSpeakable(text: string, opts?: MakeSpeakableOptions | string | null): string {
  const { language, currencyCode } = normalizeOptions(opts);
  return expandCurrencyAmounts(
    expandIsoCurrencyCodes(fixMinorUnitWords(text, currencyCode ?? undefined, language), language),
    language,
  );
}
