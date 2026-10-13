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
import { stripCjk } from '../../supabase/functions/_shared/language';

/** [singular, plural] word pairs + how many digits the minor unit has. */
interface CurrencyUnits {
  major: [string, string];
  minor: [string, string];
  minorDigits: number;
}

type SymbolUnits = Record<string, CurrencyUnits>;

// Symbol → spoken units per reply language. The qualified dollar symbols must
// be listed before '$' in the alternation so they win the match.
const UNITS_BY_LANG: Record<LanguageCode, SymbolUnits> = {
  en: {
    'CA$': { major: ['dollar', 'dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
    'A$': { major: ['Australian dollar', 'Australian dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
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
    'A$': { major: ['Australischer Dollar', 'Australische Dollar'], minor: ['Cent', 'Cent'], minorDigits: 2 },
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
    'A$': { major: ['dólar australiano', 'dólares australianos'], minor: ['centavo', 'centavos'], minorDigits: 2 },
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
    'A$': { major: ['dollar australien', 'dollars australiens'], minor: ['cent', 'cents'], minorDigits: 2 },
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
    'A$': { major: ['dollaro australiano', 'dollari australiani'], minor: ['centesimo', 'centesimi'], minorDigits: 2 },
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
    'A$': { major: ['Australische dollar', 'Australische dollar'], minor: ['cent', 'cent'], minorDigits: 2 },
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
    'A$': { major: ['Avustralya doları', 'Avustralya doları'], minor: ['sent', 'sent'], minorDigits: 2 },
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
    'A$': { major: ['دولار أسترالي', 'دولار أسترالي'], minor: ['سنت', 'سنت'], minorDigits: 2 },
    '£': { major: ['جنيه', 'جنيه'], minor: ['بنس', 'بنس'], minorDigits: 2 },
    '$': { major: ['دولار', 'دولار'], minor: ['سنت', 'سنت'], minorDigits: 2 },
    '€': { major: ['يورو', 'يورو'], minor: ['سنت', 'سنت'], minorDigits: 2 },
    '₦': { major: ['نِيْرَة', 'نِيْرَات'], minor: ['كوبو', 'كوبو'], minorDigits: 2 },
    '₺': { major: ['ليرة', 'ليرة'], minor: ['قرش', 'قرش'], minorDigits: 2 },
    'د.إ': { major: ['درهم', 'درهم'], minor: ['فلس', 'فلس'], minorDigits: 2 },
    'ر.ع.': { major: ['ريال', 'ريال'], minor: ['بَيْسَة', 'بَيْسَة'], minorDigits: 3 },
  },
};

/** Word joining the two ends of a range ("10 to 20 pounds"). */
const RANGE_JOINER_BY_LANG: Record<LanguageCode, string> = {
  en: 'to',
  de: 'bis',
  es: 'a',
  fr: 'à',
  it: 'a',
  nl: 'tot',
  tr: 'ile',
  ar: 'إلى',
};

/**
 * How "%" is spoken. `before` languages put the word FIRST (Turkish: "yüzde 40",
 * never "40 yüzde"), which is why this is a position and not just a word.
 */
const PERCENT_BY_LANG: Record<LanguageCode, { word: string; position: 'before' | 'after' }> = {
  en: { word: 'percent', position: 'after' },
  de: { word: 'Prozent', position: 'after' },
  es: { word: 'por ciento', position: 'after' },
  fr: { word: 'pour cent', position: 'after' },
  it: { word: 'per cento', position: 'after' },
  nl: { word: 'procent', position: 'after' },
  tr: { word: 'yüzde', position: 'before' },
  ar: { word: 'بالمئة', position: 'after' },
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
const AMOUNT_RE = new RegExp(
  `([-−]\\s?)?(${SYMBOL_ALTERNATION})\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?(?!\\.?\\w)(?!,\\d{1,2}(?!\\d))`,
  'gu',
);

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
): string {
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

/**
 * Rewrite a COMMA-decimal amount into the dot form the expander understands:
 * "€12,50" → "€12.50". Non-English locales (and the model, when replying in
 * those languages) write money that way; AMOUNT_RE deliberately refuses to match
 * it, so before this the amount was left as "€12,50" and TTS read it as "twelve
 * thousand fifty" or stranded ",50" mid-sentence.
 *
 * Only 1-2 trailing digits NOT followed by another digit are treated as a
 * decimal, so a thousands separator ("£1,234") is untouched.
 */
export function normalizeCommaDecimals(text: string): string {
  return text.replace(
    new RegExp(`((?:${SYMBOL_ALTERNATION})\\s?\\d+(?:,\\d{3})*),(\\d{1,2})(?!\\d)`, 'gu'),
    (_m, head: string, dec: string) => `${head}.${dec}`,
  );
}

// A range: "£10-20", "£10–£20", "£10.50 — £20". The second symbol is optional
// (writers usually drop it) and en/em dashes count as the separator alongside
// the hyphen. Both ends must be plain numbers so "£10 - the rest" can't match.
const RANGE_RE = new RegExp(
  `(${SYMBOL_ALTERNATION})\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?\\s?[-–—]\\s?(?:${SYMBOL_ALTERNATION})?\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?(?!\\.?\\w)`,
  'gu',
);

/**
 * Speak a currency range as a range. "£10-20" read literally becomes "ten pounds
 * minus twenty" (the hyphen is the same character the expander treats as a minus
 * sign), which inverts the meaning of a budget answer. Whole-number ranges get
 * the unit ONCE at the end ("10 to 20 pounds"); if either end has minor units,
 * both ends are expanded in full so nothing is ambiguous.
 *
 * Must run BEFORE expandCurrencyAmounts, which would otherwise consume the
 * leading amount and leave a bare "-20" behind.
 */
export function expandCurrencyRanges(
  text: string,
  language: LanguageCode | string = DEFAULT_LANGUAGE,
): string {
  const lang = resolveLanguage(language);
  const joiner = RANGE_JOINER_BY_LANG[lang];
  const minusWord = MINUS_BY_LANG[lang];

  return text.replace(RANGE_RE, (match, symbol, loMajor, loMinor, hiMajor, hiMinor) => {
    const units = getUnits(symbol as string, lang);
    if (!units) return match;
    const lo = loMinor as string | undefined;
    const hi = hiMinor as string | undefined;
    if ((lo && lo.length > units.minorDigits) || (hi && hi.length > units.minorDigits)) return match;

    if (!lo && !hi) {
      // Plain range — name the unit once, pluralised on the HIGH end (the
      // number the unit word actually sits next to).
      const hiNum = Number((hiMajor as string).replace(/,/g, ''));
      const word = hiNum === 1 ? units.major[0] : units.major[1];
      return `${loMajor} ${joiner} ${hiMajor} ${word}`;
    }
    return [
      speakAmount(units, loMajor as string, lo, false, minusWord),
      joiner,
      speakAmount(units, hiMajor as string, hi, false, minusWord),
    ].join(' ');
  });
}

// A bare percentage: the number, optional decimal, then "%". A preceding
// currency symbol is excluded so a (nonsensical) "£40%" is left alone.
const PERCENT_RE = /(?<![\p{Sc}\d])(\d+(?:,\d{3})*(?:\.\d+)?)\s?%/gu;

/**
 * "40%" → "40 percent" in the reply language. TTS engines read a bare "%"
 * inconsistently across locales — sometimes silently dropping it, which turns
 * "you've spent 40% of your budget" into "you've spent 40 of your budget".
 * Turkish puts the word first ("yüzde 40"), hence the position field.
 */
export function expandPercentages(
  text: string,
  language: LanguageCode | string = DEFAULT_LANGUAGE,
): string {
  const lang = resolveLanguage(language);
  const { word, position } = PERCENT_BY_LANG[lang];
  return text.replace(PERCENT_RE, (_m, num: string) =>
    position === 'before' ? `${word} ${num}` : `${num} ${word}`,
  );
}

/**
 * Strip the LEADING per-line markdown markers: headings, blockquotes, bullets,
 * ordered-list numbers.
 *
 * This must run BEFORE any amount expansion. A bullet line the model writes as
 * "- £10 for food" starts with a hyphen, which is exactly the character the
 * currency expander reads as a minus sign — so with the strip running last,
 * "- £10 for food" was spoken as "minus 10 pounds for food", inverting a
 * spending figure into a credit. Removing the marker first leaves the expander
 * looking at a plain amount, while a genuine negative ("-£10", no space) is
 * untouched because it is not a list marker: markers require the trailing space.
 */
export function stripLineMarkers(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s{0,3}#{1,6}\s+/, '')
        .replace(/^\s{0,3}>\s?/, '')
        // The required trailing space is what separates a bullet from a minus.
        .replace(/^\s{0,3}[-+•]\s+/, '')
        .replace(/^\s{0,3}\d{1,3}[.)]\s+/, ''),
    )
    .join('\n');
}

/**
 * Strip markdown the model sometimes emits. Left in, TTS either spells the
 * punctuation out ("asterisk asterisk") or, worse, reads a bullet list as one
 * run-on sentence.
 *
 * The INLINE markers (emphasis, code fences) are safe to remove last, on
 * fully-expanded prose. The leading LINE markers are not — see stripLineMarkers
 * — so makeSpeakable runs those first and this function's own line pass is then
 * a no-op. Standalone callers still get the full strip from this one function.
 */
export function stripMarkdown(text: string): string {
  return stripLineMarkers(
    text
      // Fenced/inline code — keep the contents, drop the backticks.
      .replace(/```+/g, '')
      .replace(/`/g, '')
      // Bold / italic / strikethrough markers.
      .replace(/\*\*\*|\*\*|\*/g, '')
      .replace(/(^|\s)__([^_]+)__(?=\s|$|[.,!?;:])/g, '$1$2')
      .replace(/(^|\s)_([^_]+)_(?=\s|$|[.,!?;:])/g, '$1$2')
      .replace(/~~/g, ''),
  )
    // Collapse the whitespace the removals left behind, without eating newlines.
    .replace(/[^\S\n]{2,}/g, ' ')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

export interface MakeSpeakableOptions {
  language?: LanguageCode | string | null;
  currencyCode?: string | null;
}

/**
 * Options-only. A bare string used to be accepted and silently read as the
 * CURRENCY code, which meant a caller passing a language got neither: the
 * language was ignored and an invalid currency was looked up. tsc accepted it,
 * so the mistake was invisible. The overload is gone — pass the object.
 */
function normalizeOptions(opts?: MakeSpeakableOptions | null): {
  language: LanguageCode;
  currencyCode?: string | null;
} {
  if (opts == null) return { language: DEFAULT_LANGUAGE, currencyCode: undefined };
  return {
    language: resolveLanguage(opts.language),
    currencyCode: opts.currencyCode,
  };
}

/** Expand every symbol-notated amount into spoken words for the reply language. */
export function expandCurrencyAmounts(text: string, language: LanguageCode | string = DEFAULT_LANGUAGE): string {
  const lang = resolveLanguage(language);
  const minusWord = MINUS_BY_LANG[lang];

  return text.replace(AMOUNT_RE, (match, sign, symbol, major, minor) => {
    const units = getUnits(symbol as string, lang);
    if (!units) return match;
    if (minor && (minor as string).length > units.minorDigits) return match;
    return speakAmount(
      units,
      major as string,
      minor as string | undefined,
      Boolean(sign),
      minusWord,
    );
  });
}

// ISO currency code → symbol for minor-unit word fixes.
const SYMBOL_BY_CODE: Record<string, string> = {
  GBP: '£',
  USD: '$',
  CAD: 'CA$',
  AUD: 'A$',
  EUR: '€',
  NGN: '₦',
  TRY: '₺',
  AED: 'د.إ',
  OMR: 'ر.ع.',
};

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
export function makeSpeakable(text: string, opts?: MakeSpeakableOptions | null): string {
  const { language, currencyCode } = normalizeOptions(opts);

  // ORDER IS LOAD-BEARING:
  //   1. minor-unit words first — it rewrites the WORD "cent", and must run
  //      before expandPercentages introduces "pour cent" (French), whose second
  //      word would otherwise be rewritten into "penny".
  //   2. comma-decimals → dot form, so the expander can see them at all.
  //   3. ranges BEFORE amounts — the amount expander would eat the low end and
  //      leave a bare "-20" that reads as a minus.
  //   4. amounts, then percentages.
  //   5. inline markdown strip last, on fully-expanded prose.
  //
  //   ...but step 0 comes before ALL of it: leading list/heading markers. A
  //   bullet's "- " is the same hyphen the amount expander reads as a minus, so
  //   stripping it last turned "- £10 for food" into "minus 10 pounds".
  let out = stripLineMarkers(text);
  out = fixMinorUnitWords(out, currencyCode ?? undefined, language);
  out = normalizeCommaDecimals(out);
  out = expandCurrencyRanges(out, language);
  out = expandCurrencyAmounts(out, language);
  out = expandPercentages(out, language);
  // Last, on finished prose. The client ships no CJK language, so Han/kana/hangul
  // here is a stray reply, and the speech engine would read it as Mandarin.
  return stripCjk(stripMarkdown(out));
}
