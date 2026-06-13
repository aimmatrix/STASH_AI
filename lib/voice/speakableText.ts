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
//   1. Expand symbol-notated amounts into words the TTS can't misread:
//        "£1,234.56" → "1,234 pounds 56 pence"
//        "£0.75"     → "75 pence"
//        "-£5"       → "minus 5 pounds"
//      Each amount uses the units of ITS OWN symbol (a "£" amount is pounds no
//      matter the user's home currency — FX answers stay correct).
//   2. Fix stray minor-unit WORDS the brain wrote for the wrong region:
//      "cents" → "pence" for a GBP user (kobo/kuruş/fils/baisa likewise),
//      while never touching "per cent".
//
// Only the TTS INPUT is transformed — captions reveal the same speakable text
// (matching the audio); the original reply is preserved in the turn history.

/** [singular, plural] word pairs + how many digits the minor unit has. */
interface CurrencyUnits {
  major: [string, string];
  minor: [string, string];
  minorDigits: number;
}

// Symbol → spoken units for every SUPPORTED_CURRENCIES symbol. 'CA$' must be
// listed before '$' in the alternation so it wins the match.
const UNITS_BY_SYMBOL: Record<string, CurrencyUnits> = {
  'CA$': { major: ['dollar', 'dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
  '£': { major: ['pound', 'pounds'], minor: ['penny', 'pence'], minorDigits: 2 },
  '$': { major: ['dollar', 'dollars'], minor: ['cent', 'cents'], minorDigits: 2 },
  '€': { major: ['euro', 'euros'], minor: ['cent', 'cents'], minorDigits: 2 },
  '₦': { major: ['naira', 'naira'], minor: ['kobo', 'kobo'], minorDigits: 2 },
  '₺': { major: ['lira', 'lira'], minor: ['kuruş', 'kuruş'], minorDigits: 2 },
  'د.إ': { major: ['dirham', 'dirhams'], minor: ['fils', 'fils'], minorDigits: 2 },
  // OMR is a 3-decimal currency: 1 rial = 1000 baisa.
  'ر.ع.': { major: ['rial', 'rials'], minor: ['baisa', 'baisa'], minorDigits: 3 },
};

const SYMBOL_ALTERNATION = Object.keys(UNITS_BY_SYMBOL)
  .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');

// sign? symbol space? major(with optional thousands commas) (.minor)?
// The trailing lookahead rejects matches glued to more word chars so notation
// we don't understand is left ALONE rather than half-read: "£1.2k" (suffix),
// "£12.345" on a 2-decimal currency (validated again below) etc.
const AMOUNT_RE = new RegExp(
  `([-−]\\s?)?(${SYMBOL_ALTERNATION})\\s?(\\d+(?:,\\d{3})*)(?:\\.(\\d{1,3}))?(?!\\.?\\w)`,
  'gu',
);

function speakAmount(
  units: CurrencyUnits,
  majorStr: string,
  minorStr: string | undefined,
  negative: boolean,
): string {
  const majorNum = Number(majorStr.replace(/,/g, ''));
  // ".5" means 50 pence, not 5 — pad to the currency's minor digits.
  const minorVal = minorStr ? parseInt(minorStr.padEnd(units.minorDigits, '0'), 10) : 0;

  const parts: string[] = [];
  if (majorNum > 0 || minorVal === 0) {
    parts.push(`${majorStr} ${majorNum === 1 ? units.major[0] : units.major[1]}`);
  }
  if (minorVal > 0) {
    parts.push(`${minorVal} ${minorVal === 1 ? units.minor[0] : units.minor[1]}`);
  }
  return `${negative ? 'minus ' : ''}${parts.join(' ')}`;
}

/** Expand every symbol-notated amount into spoken words. */
export function expandCurrencyAmounts(text: string): string {
  return text.replace(AMOUNT_RE, (match, sign, symbol, major, minor) => {
    const units = UNITS_BY_SYMBOL[symbol as string];
    if (!units) return match;
    // More decimals than the currency has (e.g. "£12.345") → not a money
    // amount we understand; leave it untouched.
    if (minor && (minor as string).length > units.minorDigits) return match;
    return speakAmount(units, major as string, minor as string | undefined, Boolean(sign));
  });
}

// Currencies whose minor unit is NOT the cent: the brain sometimes says
// "cents" anyway, so swap the word for the user's real minor unit.
const MINOR_WORDS_BY_CODE: Record<string, [string, string]> = {
  GBP: ['penny', 'pence'],
  NGN: ['kobo', 'kobo'],
  TRY: ['kuruş', 'kuruş'],
  AED: ['fils', 'fils'],
  OMR: ['baisa', 'baisa'],
};

// Placeholder that survives the cent→pence replace so "per cent" / "per-cent"
// is never rewritten ("20 per cent" must NOT become "20 per pence").
const PERCENT_GUARD = '\u0001';

/** Replace stray "cent"/"cents" with the user's real minor unit. */
export function fixMinorUnitWords(text: string, currencyCode?: string | null): string {
  const words = currencyCode ? MINOR_WORDS_BY_CODE[currencyCode] : undefined;
  if (!words) return text;
  return text
    .replace(/\bper([ -])cent\b/gi, `per$1${PERCENT_GUARD}`)
    .replace(/\bcents\b/gi, words[1])
    .replace(/\bcent\b/gi, words[0])
    .replace(new RegExp(PERCENT_GUARD, 'g'), 'cent');
}

/**
 * Full TTS pre-pass for a Solon reply: correct region-wrong minor-unit words,
 * THEN expand currency notation. The word fix targets what the BRAIN wrote, so
 * it must run first — expansion's own output is already unit-correct per
 * symbol ("$13.40" → "… 40 cents" must stay cents even for a GBP user).
 * `currencyCode` is the USER's currency (AtlasFinancialContext.currency_code);
 * it only drives the word fix — expansion always honours each amount's symbol.
 */
export function makeSpeakable(text: string, currencyCode?: string | null): string {
  return expandCurrencyAmounts(fixMinorUnitWords(text, currencyCode));
}
