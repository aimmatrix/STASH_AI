// lib/currencyBidi.ts
//
// Keeps a currency amount readable when its symbol is Arabic script.
//
// AED ("د.إ") and OMR ("ر.ع.") are strongly right-to-left. Two separate things
// then go wrong, and BOTH were seen on a live Dubai Nearby card built from
// perfectly correct server data:
//
//  1. The token reorders against its neighbours. "£25 ≈ د.إ122 · Dubai, UAE"
//     rendered as "122د.إ ≈ £25 · Dubai, UAE" — the conversion inside out.
//     Fixed by wrapping each amount in an LTR ISOLATE (LRI…PDI).
//
//  2. The digits INSIDE the token reorder. Unicode bidi rule W2 reclassifies
//     European digits as Arabic-number when the preceding strong character is
//     an Arabic letter, and an Arabic-number run lays out right-to-left. So
//     "د.إ50–100" rendered as "100–50" — a real 50–100 price range read
//     backwards. A lone figure like "122" hides this (one number is internally
//     LTR either way), which is exactly why the range is where it surfaced.
//     Fixed by an LRM immediately after the symbol: a strong LTR character
//     resets what W2 sees, so the digits stay European and stay in order.
//
// Both marks are invisible and display-only. Never apply them to a value that
// gets parsed, compared, stored, or sent to a model.

/** U+2066 LEFT-TO-RIGHT ISOLATE … U+2069 POP DIRECTIONAL ISOLATE. */
const LRI = '⁦';
const PDI = '⁩';
/** U+200E LEFT-TO-RIGHT MARK — a strong, zero-width LTR character. */
const LRM = '‎';

/** U+2068 FIRST STRONG ISOLATE — direction taken from the string's OWN first
 *  strong character. Correct for a NAME of unknown script: the LRI wrap used
 *  for money would force a multi-word Arabic goal name to lay out LTR and
 *  reverse its words. */
const FSI = '⁨';

/**
 * Render one currency amount so it always reads left-to-right, whatever script
 * its symbol is in: `formatIsolatedAmount('د.إ', '50–100')` displays as
 * "د.إ50–100" rather than "100–50".
 *
 * Applied unconditionally rather than only for known RTL symbols — it is a
 * no-op in appearance for "£"/"€"/"$", and a currency table that later grows an
 * RTL entry then needs no second fix.
 */
export function formatIsolatedAmount(symbol: string, amount: string): string {
    if (!amount) return '';
    if (!symbol) return `${LRI}${amount}${PDI}`;
    return `${LRI}${symbol}${LRM}${amount}${PDI}`;
}

/** Strip the invisible marks again — for tests, logs, and anything that compares text. */
/** Isolate a user-supplied NAME so it keeps its own direction inside prose. */
export function isolateName(s: string): string {
    return s ? `${FSI}${s}${PDI}` : '';
}

export function stripIsolates(s: string): string {
    return s.split(LRI).join('').split(FSI).join('').split(PDI).join('').split(LRM).join('');
}
