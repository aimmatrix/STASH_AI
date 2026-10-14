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
    'E£': { major: ['Egyptian pound', 'Egyptian pounds'], minor: ['piastre', 'piastres'], minorDigits: 2 },
    'D': { major: ['dalasi', 'dalasis'], minor: ['butut', 'bututs'], minorDigits: 2 },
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
    'E£': { major: ['Ägyptisches Pfund', 'Ägyptische Pfund'], minor: ['Piaster', 'Piaster'], minorDigits: 2 },
    'D': { major: ['Dalasi', 'Dalasi'], minor: ['Butut', 'Butut'], minorDigits: 2 },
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
    'E£': { major: ['libra egipcia', 'libras egipcias'], minor: ['piastra', 'piastras'], minorDigits: 2 },
    'D': { major: ['dalasi', 'dalasis'], minor: ['butut', 'bututs'], minorDigits: 2 },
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
    'E£': { major: ['livre égyptienne', 'livres égyptiennes'], minor: ['piastre', 'piastres'], minorDigits: 2 },
    'D': { major: ['dalasi', 'dalasis'], minor: ['butut', 'bututs'], minorDigits: 2 },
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
    'E£': { major: ['sterlina egiziana', 'sterline egiziane'], minor: ['piastra', 'piastre'], minorDigits: 2 },
    'D': { major: ['dalasi', 'dalasi'], minor: ['butut', 'butut'], minorDigits: 2 },
  },
  nl: {
    'CA$': { major: ['dollar', 'dollar'], minor: ['cent', 'cent'], minorDigits: 2 },
    'A$': { major: ['Australische dollar', 'Australische dollar'], minor: ['cent', 'cent'], minorDigits: 2 },
    '£': { major: ['pond', 'ponden'], minor: ['penny', 'pence'], minorDigits: 2 },
    '$': { major: ['dollar', 'dollar'], minor: ['cent', 'cent'], minorDigits: 2 },
    '€': { major: ['euro', 'euro'], minor: ['cent', 'cent'], minorDigits: 2 },
    '₦': { major: ['naira', 'naira'], minor: ['kobo', 'kobo'], minorDigits: 2 },
    '₺': { major: ['lira', 'lira'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'د.إ': { major: ['dirham', 'dirham'], minor: ['fils', 'fils'], minorDigits: 2 },
    'ر.ع.': { major: ['rial', 'rial'], minor: ['baisa', 'baisa'], minorDigits: 3 },
    'E£': { major: ['Egyptisch pond', 'Egyptische ponden'], minor: ['piaster', 'piasters'], minorDigits: 2 },
    'D': { major: ['dalasi', "dalasi's"], minor: ['butut', 'butut'], minorDigits: 2 },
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
    'E£': { major: ['Mısır lirası', 'Mısır lirası'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
    'D': { major: ['dalasi', 'dalasi'], minor: ['butut', 'butut'], minorDigits: 2 },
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
    'E£': { major: ['جنيه مصري', 'جنيه مصري'], minor: ['قرش', 'قرش'], minorDigits: 2 },
    'D': { major: ['دالاسي', 'دالاسي'], minor: ['بوتوت', 'بوتوت'], minorDigits: 2 },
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

// ISO currency code → symbol (also drives the minor-unit word fix).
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
  EGP: 'E£',
  GMD: 'D',
};

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Longest first so the qualified symbols (CA$, A$, E£) win over '$' and '£'.
// A bare 'D' (Gambian dalasi) is NOT in the list: it only counts as a currency
// symbol when the home currency is GMD (see symbolAlternation), otherwise
// "D500" / "ID 500" would be read as money.
const SYMBOLS_BY_LENGTH = Object.keys(UNITS_BY_LANG.en)
  .filter((s) => s !== 'D')
  .sort((a, b) => b.length - a.length);

function symbolAlternation(gmd: boolean): string {
  const parts = SYMBOLS_BY_LENGTH.map(escapeRe);
  if (gmd) parts.push('(?<![\\p{L}\\p{N}_])D');
  return parts.join('|');
}

/** True when a bare "D" prefix may be treated as the Gambian dalasi. */
function gmdEnabled(currencyCode?: string | null): boolean {
  return currencyCode === 'GMD';
}

function resolveLanguage(language?: string | null): LanguageCode {
  return isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
}

function getUnits(symbol: string, language: LanguageCode): CurrencyUnits | undefined {
  return UNITS_BY_LANG[language]?.[symbol];
}

/**
 * Digits as spoken text. English keeps its thousands commas; every other
 * supported language uses the comma as the DECIMAL mark, so "1,234" would be
 * read "one point two three four". Strip the grouping there.
 */
function majorDigits(majorStr: string, lang: LanguageCode): string {
  return lang === 'en' ? majorStr : majorStr.replace(/,/g, '');
}

function speakAmount(
  units: CurrencyUnits,
  majorStr: string,
  minorStr: string | undefined,
  negative: boolean,
  minusWord: string,
  lang: LanguageCode,
): string {
  const majorNum = Number(majorStr.replace(/,/g, ''));
  const minorVal = minorStr ? parseInt(minorStr.padEnd(units.minorDigits, '0'), 10) : 0;

  const parts: string[] = [];
  if (majorNum > 0 || minorVal === 0) {
    parts.push(`${majorDigits(majorStr, lang)} ${majorNum === 1 ? units.major[0] : units.major[1]}`);
  }
  if (minorVal > 0) {
    parts.push(`${minorVal} ${minorVal === 1 ? units.minor[0] : units.minor[1]}`);
  }
  return `${negative ? `${minusWord} ` : ''}${parts.join(' ')}`;
}

// One amount: digits with optional separators, "1,234.56" / "1.234,56" / "12,50"
// / "1.250". The meaning of each separator is decided by parseNumber.
const NUM_SRC = String.raw`(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)`;
const AFTER_NUM = String.raw`(?!\.?[\p{L}\p{N}])`;

interface MoneyRegexes {
  symbols: string;
  amount: RegExp;
  range: RegExp;
  commaDecimal: RegExp;
  prefix: RegExp;
}

const regexCache = new Map<boolean, MoneyRegexes>();

function getRegexes(gmd: boolean): MoneyRegexes {
  const cached = regexCache.get(gmd);
  if (cached) return cached;
  const sym = symbolAlternation(gmd);
  // The trailing (?!,\d{1,2}(?!\d)) rejects comma-DECIMAL amounts (€12,50 as
  // written by non-English locales) so we skip expansion and let the TTS read
  // the symbol natively — otherwise the match stops at €12 and orphans ",50"
  // mid-sentence. Thousands groups (,123) are 3 digits and stay matched.
  const built: MoneyRegexes = {
    symbols: sym,
    amount: new RegExp(
      `([-−]\\s?)?(${sym})\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?(?!\\.?\\w)(?!,\\d{1,2}(?!\\d))`,
      'gu',
    ),
    // A range: "£10-20", "£10–£20", "£10.50 — £20". The second symbol is optional
    // (writers usually drop it) and en/em dashes count as the separator alongside
    // the hyphen. Both ends must be plain numbers so "£10 - the rest" can't match.
    range: new RegExp(
      `(${sym})\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?\\s?[-–—]\\s?(?:${sym})?\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?(?!\\.?\\w)`,
      'gu',
    ),
    commaDecimal: new RegExp(`((?:${sym})\\s?\\d+(?:,\\d{3})*),(\\d{1,2})(?!\\d)`, 'gu'),
    prefix: new RegExp(`([-−]\\s?)?(${sym})\\s?([-−]\\s?)?(${NUM_SRC})${AFTER_NUM}`, 'gu'),
  };
  regexCache.set(gmd, built);
  return built;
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
export function normalizeCommaDecimals(text: string, currencyCode?: string | null): string {
  return text.replace(
    getRegexes(gmdEnabled(currencyCode)).commaDecimal,
    (_m, head: string, dec: string) => `${head}.${dec}`,
  );
}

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
  currencyCode?: string | null,
): string {
  const lang = resolveLanguage(language);
  const joiner = RANGE_JOINER_BY_LANG[lang];
  const minusWord = MINUS_BY_LANG[lang];

  return text.replace(getRegexes(gmdEnabled(currencyCode)).range, (match, symbol, loMajor, loMinor, hiMajor, hiMinor) => {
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
      return `${majorDigits(loMajor as string, lang)} ${joiner} ${majorDigits(hiMajor as string, lang)} ${word}`;
    }
    return [
      speakAmount(units, loMajor as string, lo, false, minusWord, lang),
      joiner,
      speakAmount(units, hiMajor as string, hi, false, minusWord, lang),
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
export function expandCurrencyAmounts(
  text: string,
  language: LanguageCode | string = DEFAULT_LANGUAGE,
  currencyCode?: string | null,
): string {
  const lang = resolveLanguage(language);
  const minusWord = MINUS_BY_LANG[lang];

  return text.replace(getRegexes(gmdEnabled(currencyCode)).amount, (match, sign, symbol, major, minor) => {
    const units = getUnits(symbol as string, lang);
    if (!units) return match;
    if (minor && (minor as string).length > units.minorDigits) return match;
    return speakAmount(
      units,
      major as string,
      minor as string | undefined,
      Boolean(sign),
      minusWord,
      lang,
    );
  });
}

// ---------------------------------------------------------------------------
// Notation normalisation: every way a reply (or an Intl-formatted balance) can
// write money is rewritten to ONE canonical form — SYMBOL + dot-decimal with
// comma thousands ("€1,234.56", "-£5.99", "ر.ع.1.250") — which the expanders
// above then speak. Forms covered: ISO code before/after the number ("EUR 0.86",
// "5.99 GBP"), symbol after the number ("5,99 €"), amount + currency word
// ("12.50 euros"), European grouping ("1.234,56 €") and a bare "$" under a CAD /
// AUD home currency. Idempotent: its output contains none of those forms.
// ---------------------------------------------------------------------------

interface ParsedNumber {
  /** Integer part, comma-grouped when the input had thousands separators. */
  int: string;
  /** Minor digits exactly as written (no padding), if there was a decimal. */
  dec?: string;
}

/**
 * Decide what each "." and "," in an amount means.
 *  - both present: the LAST one is the decimal point ("1.234,56", "1,234.56").
 *  - repeated one kind: thousands ("1,000,000"); a short last group after
 *    repeats ("1,234,56") is the decimal.
 *  - a single separator followed by 1-2 digits: decimal ("12,50", "5.99").
 *  - a single separator followed by exactly 3 digits: a comma is thousands
 *    ("£1,234"); a dot is the decimal ONLY for 3-decimal currencies ("OMR 1.250"
 *    = 1 rial 250 baisa) and thousands for every other currency ("€1.234" =
 *    1234 euros, since 3 decimals cannot exist there).
 * Returns null when the digits cannot be a valid amount for the currency
 * (more decimals than the minor unit has), so the caller leaves it untouched.
 */
function parseNumber(raw: string, minorDigits: number): ParsedNumber | null {
  const last = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','));
  if (last < 0) return { int: raw };
  const sep = raw[last];
  const tail = raw.slice(last + 1);
  const head = raw.slice(0, last);
  const hasBoth = raw.includes('.') && raw.includes(',');
  const sepCount = raw.split(sep).length - 1;

  let decimal: boolean;
  if (hasBoth || tail.length !== 3) decimal = true;
  else if (sepCount > 1) decimal = false;
  else decimal = sep === '.' && minorDigits === 3;

  const group = (s: string): string => s.split(/[.,]/).join(',');
  if (!decimal) return { int: group(raw) };
  if (tail.length > minorDigits) return null;
  return { int: group(head), dec: tail };
}

const NO_NUM_BEFORE = String.raw`(?<![\p{L}\p{N}.,]|(?:SYM)\s?)`;
const SIGN = String.raw`([-−]\s?)`;
const ISO_ALT = Object.keys(SYMBOL_BY_CODE).join('|');

interface NotationRegexes {
  isoPrefix: RegExp;
  isoSuffix: RegExp;
  symSuffix: RegExp;
}

const notationCache = new Map<boolean, NotationRegexes>();

function getNotationRegexes(gmd: boolean): NotationRegexes {
  const cached = notationCache.get(gmd);
  if (cached) return cached;
  const sym = getRegexes(gmd).symbols;
  const suffixSymbols = SYMBOLS_BY_LENGTH.map(escapeRe).join('|');
  const lb = NO_NUM_BEFORE.replace('SYM', sym);
  // "lo-hi SUFFIX" ranges are captured too so "10-20 €" is spoken as a range.
  const suffix = (alt: string, tail: string) =>
    new RegExp(
      `${lb}(?:(${NUM_SRC})\\s?[-–—]\\s?)?${SIGN}?(${NUM_SRC})\\s?(${alt})${tail}`,
      'gu',
    );
  const built: NotationRegexes = {
    isoPrefix: new RegExp(
      `(?<![\\p{L}\\p{N}]|\\d\\s)${SIGN}?(${ISO_ALT})\\s?${SIGN}?(${NUM_SRC})${AFTER_NUM}`,
      'gu',
    ),
    isoSuffix: suffix(ISO_ALT, String.raw`(?![\p{L}\p{N}])`),
    symSuffix: suffix(suffixSymbols, String.raw`(?!\s?\d)`),
  };
  notationCache.set(gmd, built);
  return built;
}

interface WordMatcher {
  re: RegExp;
  symbolByWord: Map<string, string>;
}

const WORD_SYMBOL_ORDER = ['£', '€', '$', 'CA$', 'A$', '₦', '₺', 'د.إ', 'ر.ع.', 'E£', 'D'];
const wordCache = new Map<string, WordMatcher>();

/** Currency WORDS for the reply language (English as a fallback) → symbol. */
function getWordMatcher(lang: LanguageCode, gmd: boolean): WordMatcher {
  const key = `${lang}:${gmd}`;
  const cached = wordCache.get(key);
  if (cached) return cached;
  const symbolByWord = new Map<string, string>();
  for (const l of [lang, 'en'] as LanguageCode[]) {
    for (const sym of WORD_SYMBOL_ORDER) {
      if (sym === 'D' && !gmd) continue;
      const units = UNITS_BY_LANG[l][sym];
      if (!units) continue;
      for (const w of units.major) {
        const k = w.toLowerCase();
        if (!symbolByWord.has(k)) symbolByWord.set(k, sym);
      }
    }
  }
  const alt = [...symbolByWord.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|');
  const lb = NO_NUM_BEFORE.replace('SYM', getRegexes(gmd).symbols);
  const built: WordMatcher = {
    re: new RegExp(
      `${lb}${SIGN}?(${NUM_SRC})\\s?(${alt})(?![\\p{L}\\p{N}])`,
      'giu',
    ),
    symbolByWord,
  };
  wordCache.set(key, built);
  return built;
}

function canonicalAmount(
  negative: boolean,
  symbol: string,
  raw: string,
  lang: LanguageCode,
): string | null {
  const units = getUnits(symbol, lang);
  if (!units) return null;
  const parsed = parseNumber(raw, units.minorDigits);
  if (!parsed) return null;
  return `${negative ? '-' : ''}${symbol}${parsed.int}${parsed.dec !== undefined ? `.${parsed.dec}` : ''}`;
}

function canonicalRange(symbol: string, loRaw: string, hiRaw: string, lang: LanguageCode): string | null {
  const units = getUnits(symbol, lang);
  if (!units) return null;
  const lo = parseNumber(loRaw, units.minorDigits);
  const hi = parseNumber(hiRaw, units.minorDigits);
  if (!lo || !hi) return null;
  const fmt = (p: ParsedNumber) => `${p.int}${p.dec !== undefined ? `.${p.dec}` : ''}`;
  return `${symbol}${fmt(lo)}-${fmt(hi)}`;
}

/**
 * Rewrite every supported spelling of an amount into the canonical
 * symbol-prefix form. `currencyCode` (the home currency) only decides what an
 * ambiguous bare "$" means: CAD → CA$, AUD → A$, anything else stays dollars.
 * An explicit symbol or ISO code is never relabelled.
 */
export function normalizeMoneyNotation(
  text: string,
  language: LanguageCode | string = DEFAULT_LANGUAGE,
  currencyCode?: string | null,
): string {
  const lang = resolveLanguage(language);
  const gmd =
    gmdEnabled(currencyCode) || /\bGMD\b|dalasi|دالاسي/i.test(text);
  const rx = getNotationRegexes(gmd);
  let out = text;

  // 0. Bare "$" follows the home currency; "US$" is always plain dollars.
  const dollar = currencyCode === 'CAD' ? 'CA$' : currencyCode === 'AUD' ? 'A$' : null;
  if (dollar) out = out.replace(/(?<![\p{L}])\$/gu, dollar);
  out = out.replace(/\bUS\$/g, '$');

  // 0b. British pence shorthand, GBP homes only: "86p" → "£0.86". The model
  //     writes it for small sterling amounts; spoken it is "eighty-six pee".
  if (currencyCode === 'GBP') {
    out = out.replace(/(?<![\p{L}\p{N}.,£$€])(\d{1,2})p\b/gu, (_m, d: string) => `£0.${d.padStart(2, '0')}`);
  }

  // 1. ISO code before the number: "EUR 0.86", "OMR 1.250", "-GBP 5.99".
  out = out.replace(rx.isoPrefix, (m, s1, code: string, s2, raw: string) => {
    const symbol = SYMBOL_BY_CODE[code];
    return canonicalAmount(Boolean(s1 || s2), symbol, raw, lang) ?? m;
  });

  // 2. ISO code / symbol AFTER the number: "5.99 GBP", "1.234,56 €", "10-20 €".
  const suffixFix = (m: string, lo: string | undefined, sign: string | undefined, raw: string, suf: string) => {
    const symbol = SYMBOL_BY_CODE[suf] ?? suf;
    if (lo) return canonicalRange(symbol, lo, raw, lang) ?? m;
    return canonicalAmount(Boolean(sign), symbol, raw, lang) ?? m;
  };
  out = out.replace(rx.isoSuffix, suffixFix);
  out = out.replace(rx.symSuffix, suffixFix);

  // 3. Amount + currency WORD in the reply language: "12.50 euros", "5,99 euro".
  //    Only money-shaped numbers (a decimal with the currency's minor digits)
  //    qualify, so "5 pounds of rice" and "12.5 pounds" are left alone.
  const words = getWordMatcher(lang, gmd);
  out = out.replace(words.re, (m, sign: string | undefined, raw: string, word: string) => {
    const symbol = words.symbolByWord.get(word.toLowerCase());
    if (!symbol) return m;
    const units = getUnits(symbol, lang);
    const parsed = units ? parseNumber(raw, units.minorDigits) : null;
    if (!units || !parsed || parsed.dec === undefined || parsed.dec.length !== units.minorDigits) return m;
    return canonicalAmount(Boolean(sign), symbol, raw, lang) ?? m;
  });

  // 4. Symbol before the number, now with European grouping resolved.
  out = out.replace(getRegexes(gmd).prefix, (m, s1, symbol: string, s2, raw: string) =>
    canonicalAmount(Boolean(s1 || s2), symbol, raw, lang) ?? m,
  );
  return out;
}

const DOLLAR_FAMILY = new Set(['$', 'CA$', 'A$']);

/**
 * True when `text` explicitly names a cent-based currency that is NOT the
 * user's own. Then a "cents" in the sentence belongs to that currency (a GBP
 * user hearing about a €2.50 item), so it must not be rewritten to "pence".
 * A generic "$" / "dollars" counts as the user's own for a dollar-family home.
 */
function namesOtherCentCurrency(text: string, ownSymbol: string): boolean {
  const named: [string, boolean][] = [];
  if (/€|\bEUR\b|\beuros?\b/i.test(text)) named.push(['€', false]);
  if (/\bCA\$|\bCAD\b/.test(text)) named.push(['CA$', false]);
  if (/(?<![A-Za-z])A\$|\bAUD\b|\bAustralian dollars?\b/.test(text)) named.push(['A$', false]);
  if (/\bUSD\b|\bUS\$|\bUS dollars?\b/.test(text)) named.push(['$', false]);
  if (
    /(?<![A-Za-z])\$/.test(text) ||
    /(?<!Australian |Canadian )\b(?:dollars?|dólar(?:es)?|dollar[io]|dolar)\b/i.test(text)
  ) {
    named.push(['$', true]);
  }
  return named.some(([symbol, generic]) => {
    if (symbol === ownSymbol) return false;
    if (generic && DOLLAR_FAMILY.has(ownSymbol)) return false;
    return true;
  });
}

const PERCENT_GUARD = '\u0001';

/**
 * Replace stray "cent"/"cents" with the user's real minor unit in-language,
 * unless the text explicitly names a different cent-based currency (€, $, EUR,
 * "euros", "dollars"...) — those cents are that currency's and stay as written.
 */
export function fixMinorUnitWords(
  text: string,
  currencyCode?: string | null,
  language: LanguageCode | string = DEFAULT_LANGUAGE,
): string {
  const lang = resolveLanguage(language);
  const symbol = currencyCode ? SYMBOL_BY_CODE[currencyCode] : undefined;
  const units = symbol ? getUnits(symbol, lang) : undefined;
  if (!units || !symbol) return text;
  if (namesOtherCentCurrency(text, symbol)) return text;

  const words = units.minor;
  return text
    .replace(/\bper([ -])cent\b/gi, `per$1${PERCENT_GUARD}`)
    .replace(/\bcents\b/gi, words[1])
    .replace(/\bcent\b/gi, words[0])
    .replace(new RegExp(PERCENT_GUARD, 'g'), 'cent');
}

/**
 * Plural major + minor unit words of `code` in `language` ("pounds", "pence"),
 * for biasing speech-to-text toward localized amounts. Empty for an unknown or
 * missing code. Pure code-derived words: never user data.
 */
export function currencyUnitWordsFor(
  code: string | null | undefined,
  language?: LanguageCode | string | null,
): string[] {
  const symbol = code ? SYMBOL_BY_CODE[code.trim().toUpperCase()] : undefined;
  const units = symbol ? getUnits(symbol, resolveLanguage(language)) : undefined;
  if (!units) return [];
  return [...new Set([units.major[1], units.minor[1]])];
}

/**
 * Full TTS pre-pass for a Solon reply: correct region-wrong minor-unit words,
 * THEN expand currency notation. `currencyCode` is the user's home currency;
 * `language` is the reply language (profiles.language).
 */
// Apply ONCE, to the raw model text. Running it on its own output is not safe
// across currencies: a euro amount spoken as "86 cents" for a GBP home would be
// rewritten to "86 pence" by a second minor-unit pass.
export function makeSpeakable(text: string, opts?: MakeSpeakableOptions | null): string {
  const { language, currencyCode } = normalizeOptions(opts);

  // ORDER IS LOAD-BEARING:
  //   1. minor-unit words first — it rewrites the WORD "cent", and must run
  //      before expandPercentages introduces "pour cent" (French), whose second
  //      word would otherwise be rewritten into "penny".
  //   2. notation → canonical symbol form (ISO codes, trailing symbols, words,
  //      comma decimals, European grouping), so the expanders can see it at all.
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
  out = normalizeMoneyNotation(out, language, currencyCode);
  // A bare "D" is the dalasi only for a GMD home currency, or when the text
  // itself named GMD / dalasi (normalizeMoneyNotation then wrote "D…").
  const code = currencyCode === 'GMD' || /\bGMD\b|dalasi|دالاسي/i.test(text) ? 'GMD' : currencyCode;
  out = normalizeCommaDecimals(out, code);
  out = expandCurrencyRanges(out, language, code);
  out = expandCurrencyAmounts(out, language, code);
  out = expandPercentages(out, language);
  // Last, on finished prose. The client ships no CJK language, so Han/kana/hangul
  // here is a stray reply, and the speech engine would read it as Mandarin.
  return stripCjk(stripMarkdown(out));
}
