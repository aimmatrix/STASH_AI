// components/onboarding/plan/ui/amountFit.ts
//
// How big the Money screen's amount can be and still sit on ONE line beside its
// symbol and the currency chip. Pure (no React, no native module), so the sizes
// can be tested for any width without rendering.
//
// Why it exists: a TextInput never shrinks its text, it scrolls it sideways. On an
// iPhone SE (375pt) the row has about 215pt for the number, and "1,340.50" at 56pt
// needs 269pt, so the person saw "£.340.50" with the first digit hidden. Here the
// size comes from the room and the length of what is typed, so the whole number
// shows, with its grouping and pence.
//
// How it is worked out:
//  · The money face (JetBrains Mono) is monospaced. Every glyph, the digits, ",",
//    ".", the minus and the common currency symbols, advances exactly 0.6 em
//    (read from the font file), so a width is glyphs x 0.6 x size.
//  · The symbol (and the minus when overdrawn) is drawn at the amount's size, up to
//    40pt (symbolFontSize), and counts against the same room, so a smaller number
//    does not sit beside an oversized "£".
//  · System text size grows the number and the symbol up to MONEY_MAX_FONT_MULTIPLIER,
//    so the estimate multiplies by it. At large sizes nothing on the ladder may fit;
//    the size then keeps shrinking, down to a floor, rather than letting it scroll.

/** The sizes the amount steps down through, largest first. The first is the resting size. */
export const AMOUNT_FONT_LADDER = [56, 48, 40, 34, 28] as const;
/** The largest the symbol (and the minus) is drawn. Below this it follows the amount. */
export const AMOUNT_SYMBOL_MAX_FONT = 40;
/** The smallest the amount goes when the system text size is so large the ladder runs out. */
export const AMOUNT_FONT_FLOOR = 16;
/** Advance width of every glyph in the money face, in ems. */
export const MONO_ADVANCE_EM = 0.6;
/** JetBrains Mono's line box: (ascent 1020 + descent 300) / 1000 em. */
export const MONO_LINE_HEIGHT_EM = 1.32;
/** Kept free for the caret, and for a currency symbol the font lacks (a wider fallback face draws it). */
export const AMOUNT_SLACK = 8;
/** The input and the symbol stop growing with the system text size here (their maxFontSizeMultiplier). */
export const MONEY_MAX_FONT_MULTIPLIER = 1.6;

const glyphCount = (text: string): number => Array.from(text).length;

/** The symbol's size for a given amount size. */
export function symbolFontSize(amountSize: number): number {
    return Math.min(AMOUNT_SYMBOL_MAX_FONT, amountSize);
}

/**
 * The estimated width of `prefix` (the symbol, and the minus when overdrawn) and
 * `text` (the amount as it will read, grouping included) at `size`.
 */
export function estimateAmountWidth(size: number, text: string, prefix = '', fontScale = 1): number {
    return (glyphCount(text) * size + glyphCount(prefix) * symbolFontSize(size)) * MONO_ADVANCE_EM * fontScale;
}

/**
 * The font size for the amount: the largest step of AMOUNT_FONT_LADDER at which
 * `prefix` and `text` fit in `availableWidth` (the row, less the currency chip and
 * the gaps between its parts). An empty field is sized for its "0" placeholder.
 * `fontScale` is the system text size, already capped at MONEY_MAX_FONT_MULTIPLIER.
 *
 * An unknown width (not measured yet, or zero) gives the resting size.
 */
export function amountFontSize(availableWidth: number, text: string, prefix = '', fontScale = 1): number {
    const resting = AMOUNT_FONT_LADDER[0];
    if (!(availableWidth > 0)) return resting;
    const shown = text === '' ? '0' : text;
    const room = availableWidth - AMOUNT_SLACK;
    for (const size of AMOUNT_FONT_LADDER) {
        if (estimateAmountWidth(size, shown, prefix, fontScale) <= room) return size;
    }
    // Below the ladder every glyph, symbol included, is drawn at `size`, so the width is linear in it.
    const perPoint = (glyphCount(shown) + glyphCount(prefix)) * MONO_ADVANCE_EM * fontScale;
    return Math.max(AMOUNT_FONT_FLOOR, Math.min(AMOUNT_FONT_LADDER[AMOUNT_FONT_LADDER.length - 1] - 1, Math.floor(room / perPoint)));
}

/**
 * The height the amount's line takes at the resting size and this text size.
 * The input is never shorter, so the row keeps one height whichever step is chosen.
 * (No lineHeight on a TextInput: it shifts iOS input text; a minimum height does not.)
 */
export function amountBoxHeight(fontScale = 1): number {
    return Math.ceil(AMOUNT_FONT_LADDER[0] * MONO_LINE_HEIGHT_EM * fontScale);
}
