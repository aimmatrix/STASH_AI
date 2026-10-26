/**
 * The Money screen's amount is sized from the room its row has and the length of what
 * is typed (ui/amountFit), so the whole number shows on one line instead of scrolling
 * its first digit away. Pure: the render side is in onboardingVNextScreens.test.tsx.
 */

import {
    AMOUNT_FONT_FLOOR,
    AMOUNT_FONT_LADDER,
    AMOUNT_SLACK,
    AMOUNT_SYMBOL_MAX_FONT,
    MONEY_MAX_FONT_MULTIPLIER,
    amountBoxHeight,
    amountFontSize,
    estimateAmountWidth,
    symbolFontSize,
} from '../components/onboarding/plan/ui/amountFit';

/** An iPhone SE (375pt): the body's 24pt sides leave a 327pt row; the chip is about 72pt; 2 gaps of 10. */
const SE_ROOM = 375 - 48 - 72 - 20;
/** An iPhone 17 (402pt). */
const IPHONE_17_ROOM = 402 - 48 - 72 - 20;
/** A typed amount of `n` glyphs, grouping and pence included ("1,340.50" is 8). */
const glyphs = (n: number) => '1'.repeat(n);

describe('amountFontSize', () => {
    it('steps down 56, 48, 40, 34, 28 and nothing else on the ladder', () => {
        expect([...AMOUNT_FONT_LADDER]).toEqual([56, 48, 40, 34, 28]);
    });

    it('iPhone SE: a 1 to 13 glyph amount with a pound sign gets the largest size that fits', () => {
        const sizes = Array.from({ length: 13 }, (_, i) => amountFontSize(SE_ROOM, glyphs(i + 1), '£'));
        // The 13-glyph maximum ("10,000,000.00") is past the bottom of the ladder, so it shrinks by a point.
        expect(sizes).toEqual([56, 56, 56, 56, 56, 56, 48, 40, 34, 34, 28, 28, 27]);
    });

    it('iPhone 17: a 1 to 13 glyph amount gets the largest size that fits', () => {
        const sizes = Array.from({ length: 13 }, (_, i) => amountFontSize(IPHONE_17_ROOM, glyphs(i + 1), '£'));
        expect(sizes).toEqual([56, 56, 56, 56, 56, 56, 48, 40, 40, 34, 34, 28, 28]);
    });

    it('the typical balance "1,340.50" is 40 on an SE, where 56 left only 6 glyphs of room (so the first digit scrolled away)', () => {
        expect(amountFontSize(SE_ROOM, '1,340.50', '£')).toBe(40);
        // At 56 it is 269pt of digits beside a 24pt symbol, in 211pt: the old bug.
        expect(estimateAmountWidth(56, '1,340.50', '£')).toBeGreaterThan(SE_ROOM);
        expect(estimateAmountWidth(40, '1,340.50', '£')).toBeLessThanOrEqual(SE_ROOM - AMOUNT_SLACK);
    });

    it('never picks a size whose estimate does not fit, and never leaves a larger one that would', () => {
        for (const room of [SE_ROOM, IPHONE_17_ROOM, 200, 300, 480]) {
            for (let n = 1; n <= 13; n += 1) {
                const size = amountFontSize(room, glyphs(n), '£');
                expect(estimateAmountWidth(size, glyphs(n), '£')).toBeLessThanOrEqual(room - AMOUNT_SLACK);
                // The next rung up on the ladder (if any) does not fit.
                const up = AMOUNT_FONT_LADDER.find((rung) => rung > size);
                if (up !== undefined) expect(estimateAmountWidth(up, glyphs(n), '£')).toBeGreaterThan(room - AMOUNT_SLACK);
            }
        }
    });

    it('never grows as the number gets longer, and never shrinks as the room grows', () => {
        for (let n = 1; n < 21; n += 1) {
            expect(amountFontSize(SE_ROOM, glyphs(n + 1), '£')).toBeLessThanOrEqual(amountFontSize(SE_ROOM, glyphs(n), '£'));
        }
        for (let room = 120; room < 480; room += 10) {
            expect(amountFontSize(room + 10, '1,340.50', '£')).toBeGreaterThanOrEqual(amountFontSize(room, '1,340.50', '£'));
        }
    });

    it('fits any amount the field can hold on an SE by shrinking past the ladder, down to the floor, not scrolling (21 glyphs)', () => {
        for (let n = 1; n <= 21; n += 1) {
            const size = amountFontSize(SE_ROOM, glyphs(n), '£');
            expect(size).toBeGreaterThanOrEqual(AMOUNT_FONT_FLOOR);
            expect(estimateAmountWidth(size, glyphs(n), '£')).toBeLessThanOrEqual(SE_ROOM - AMOUNT_SLACK);
        }
    });

    it('counts the minus when overdrawn and a longer symbol, so they cost room too', () => {
        expect(amountFontSize(SE_ROOM, glyphs(7), '£')).toBe(48);
        expect(amountFontSize(SE_ROOM, glyphs(7), '−£')).toBe(40);
        expect(amountFontSize(SE_ROOM, glyphs(7), 'CHF')).toBeLessThan(amountFontSize(SE_ROOM, glyphs(7), '£'));
    });

    it('sizes an empty field for its "0" placeholder, so it rests at 56', () => {
        expect(amountFontSize(SE_ROOM, '', '£')).toBe(56);
        expect(amountFontSize(SE_ROOM, '', '£')).toBe(amountFontSize(SE_ROOM, '0', '£'));
    });

    it('rests at 56 until the row is measured (an unknown or zero width)', () => {
        expect(amountFontSize(0, '1,340.50', '£')).toBe(56);
        expect(amountFontSize(-30, '1,340.50', '£')).toBe(56);
        expect(amountFontSize(Number.NaN, '1,340.50', '£')).toBe(56);
    });

    it('takes the system text size into account: larger text needs a smaller step for the same number', () => {
        const normal = amountFontSize(SE_ROOM, '1,340.50', '£', 1);
        const large = amountFontSize(SE_ROOM, '1,340.50', '£', 1.3);
        const largest = amountFontSize(SE_ROOM, '1,340.50', '£', MONEY_MAX_FONT_MULTIPLIER);
        expect(normal).toBe(40);
        expect(large).toBeLessThan(normal);
        expect(largest).toBeLessThan(large);
        // Past the ladder at the largest size, but still on one line.
        expect(largest).toBeLessThan(AMOUNT_FONT_LADDER[AMOUNT_FONT_LADDER.length - 1]);
        expect(estimateAmountWidth(largest, '1,340.50', '£', MONEY_MAX_FONT_MULTIPLIER)).toBeLessThanOrEqual(SE_ROOM - AMOUNT_SLACK);
    });

    it('counts a symbol outside the basic plane as one glyph', () => {
        expect(estimateAmountWidth(40, '1', '\u{20C0}')).toBe(estimateAmountWidth(40, '1', '£'));
    });
});

describe('symbolFontSize', () => {
    it('stays at 40 until the amount gets smaller than that, then follows it', () => {
        expect(AMOUNT_SYMBOL_MAX_FONT).toBe(40);
        expect(AMOUNT_FONT_LADDER.map(symbolFontSize)).toEqual([40, 40, 40, 34, 28]);
    });
});

describe('estimateAmountWidth', () => {
    it('is 0.6 em a glyph, the advance of every glyph in the money face', () => {
        expect(estimateAmountWidth(50, '12345', '')).toBeCloseTo(5 * 50 * 0.6, 6);
        expect(estimateAmountWidth(56, '1', '£')).toBeCloseTo((56 + 40) * 0.6, 6);
        expect(estimateAmountWidth(56, '1', '£', 1.6)).toBeCloseTo((56 + 40) * 0.6 * 1.6, 6);
    });
});

describe('amountBoxHeight', () => {
    it('is the 56pt line (1.32 em), grown by the system text size, so the row keeps one height whichever step is chosen', () => {
        expect(amountBoxHeight()).toBe(74);
        expect(amountBoxHeight(1)).toBe(74);
        expect(amountBoxHeight(1.6)).toBe(119);
    });
});
