import {
    SPOT_PAD,
    TOOLTIP_GAP,
    centeredHoleTop,
    clamp,
    isUsableSpotlightRect,
    isWellFramedRect,
    scrollYToRevealRect,
    spotlightFrame,
    spotlightHoleRadius,
    tooltipTopForRect,
    type Rect,
} from '../lib/coachMarkGeometry';

const IPHONE = { w: 390, h: 844 };
const SAFE = { top: 59, bottom: 34 };

const onScreen: Rect = { x: 80, y: 220, w: 230, h: 210 };
const belowFold: Rect = { x: 20, y: 980, w: 350, h: 88 };
const aboveFold: Rect = { x: 20, y: -120, w: 350, h: 80 };
const fab: Rect = { x: 310, y: 720, w: 60, h: 60 };
const zeroSize: Rect = { x: 40, y: 200, w: 0, h: 0 };
/** The 32px-peeking case: "usable" but far too low to light or to caption. */
const peeking: Rect = { x: 20, y: 800, w: 350, h: 80 };

describe('isUsableSpotlightRect', () => {
    it('accepts a hero ring that sits in the viewport', () => {
        expect(isUsableSpotlightRect(onScreen, IPHONE.w, IPHONE.h)).toBe(true);
    });

    it('accepts the + FAB near the bottom', () => {
        expect(isUsableSpotlightRect(fab, IPHONE.w, IPHONE.h)).toBe(true);
    });

    it('rejects a widget measured below the fold (the Next-click freeze)', () => {
        expect(isUsableSpotlightRect(belowFold, IPHONE.w, IPHONE.h)).toBe(false);
    });

    it('rejects a target scrolled fully above the viewport', () => {
        expect(isUsableSpotlightRect(aboveFold, IPHONE.w, IPHONE.h)).toBe(false);
    });

    it('rejects zero-size or non-finite measurements', () => {
        expect(isUsableSpotlightRect(zeroSize, IPHONE.w, IPHONE.h)).toBe(false);
        expect(isUsableSpotlightRect({ x: NaN, y: 10, w: 40, h: 40 }, IPHONE.w, IPHONE.h)).toBe(false);
        expect(isUsableSpotlightRect(onScreen, 0, IPHONE.h)).toBe(false);
    });

    it('accepts a target that is only partly on screen if enough pixels show', () => {
        expect(isUsableSpotlightRect(peeking, IPHONE.w, IPHONE.h)).toBe(true);
    });
});

describe('spotlightFrame / spotlightHoleRadius', () => {
    it('grows the target by the pad on every side', () => {
        expect(spotlightFrame(fab)).toEqual({ x: 300, y: 710, w: 80, h: 80 });
    });

    it('keeps the hole concentric by adding the pad to the radius', () => {
        // A 16-radius insight card inside a 10px pad needs a 26 hole radius.
        expect(spotlightHoleRadius(16)).toBe(16 + SPOT_PAD);
        // A 40px button with a 12 radius → 22, matching the customise artboard.
        expect(spotlightHoleRadius(12)).toBe(22);
    });

    it('never returns a negative or zero radius for a bad input', () => {
        expect(spotlightHoleRadius(0)).toBe(SPOT_PAD);
        expect(spotlightHoleRadius(NaN)).toBe(SPOT_PAD);
    });
});

describe('isWellFramedRect', () => {
    it('accepts the hero ring, which has the whole lower screen for its card', () => {
        expect(isWellFramedRect(onScreen, IPHONE.h, SAFE, 200)).toBe(true);
    });

    it('accepts the + FAB — no room below, but the card fits above it', () => {
        expect(isWellFramedRect(fab, IPHONE.h, SAFE, 200)).toBe(true);
    });

    it('rejects a target that is merely "usable" with 32px peeking over the fold', () => {
        expect(isUsableSpotlightRect(peeking, IPHONE.w, IPHONE.h)).toBe(true);
        expect(isWellFramedRect(peeking, IPHONE.h, SAFE, 200)).toBe(false);
    });

    it('rejects below-fold and above-fold targets', () => {
        expect(isWellFramedRect(belowFold, IPHONE.h, SAFE, 200)).toBe(false);
        expect(isWellFramedRect(aboveFold, IPHONE.h, SAFE, 200)).toBe(false);
    });
});

describe('centeredHoleTop', () => {
    it('centres the hole + gap + card as one group inside the safe band', () => {
        const holeH = 168; // a 148px insight card padded on both sides
        const tooltipH = 180;
        const top = centeredHoleTop(holeH, IPHONE.h, SAFE, tooltipH);
        const bandTop = SAFE.top + 12;
        const bandBottom = IPHONE.h - SAFE.bottom - 12;
        const groupTop = top;
        const groupBottom = top + holeH + TOOLTIP_GAP + tooltipH;
        expect(groupTop - bandTop).toBeCloseTo(bandBottom - groupBottom, 5);
        expect(groupTop).toBeGreaterThanOrEqual(bandTop);
    });

    it('falls back to centring the hole alone when the pair is taller than the band', () => {
        const top = centeredHoleTop(700, IPHONE.h, SAFE, 200);
        expect(top).toBeGreaterThanOrEqual(SAFE.top + 12);
        expect(top).toBeLessThan(IPHONE.h);
    });
});

describe('tooltipTopForRect', () => {
    const tooltipH = 200;

    it('keeps a centered fallback fully on-screen', () => {
        const top = tooltipTopForRect(null, IPHONE.h, tooltipH, SAFE);
        expect(top).toBeGreaterThanOrEqual(SAFE.top + 12);
        expect(top + tooltipH).toBeLessThanOrEqual(IPHONE.h - SAFE.bottom - 12);
    });

    it('places the card below a mid-screen hero when there is room', () => {
        const top = tooltipTopForRect(onScreen, IPHONE.h, tooltipH, SAFE);
        expect(top).toBeGreaterThan(onScreen.y + onScreen.h);
        expect(top + tooltipH).toBeLessThanOrEqual(IPHONE.h - SAFE.bottom);
    });

    it('never places the card off-screen for a bottom FAB', () => {
        const top = tooltipTopForRect(fab, IPHONE.h, tooltipH, SAFE);
        expect(top).toBeGreaterThanOrEqual(SAFE.top + 12);
        expect(top + tooltipH).toBeLessThanOrEqual(IPHONE.h - SAFE.bottom - 12);
    });

    it('puts the card ABOVE the FAB rather than clamping it onto the FAB', () => {
        const top = tooltipTopForRect(fab, IPHONE.h, tooltipH, SAFE);
        const hole = spotlightFrame(fab);
        expect(top + tooltipH).toBeLessThanOrEqual(hole.y);
    });

    it('clears the hole it describes for a mid-screen target', () => {
        const top = tooltipTopForRect(onScreen, IPHONE.h, tooltipH, SAFE);
        const hole = spotlightFrame(onScreen);
        expect(top).toBeGreaterThanOrEqual(hole.y + hole.h);
    });

    it('clamps instead of following an off-screen below-fold rect', () => {
        const top = tooltipTopForRect(belowFold, IPHONE.h, tooltipH, SAFE);
        expect(top).toBeGreaterThanOrEqual(SAFE.top + 12);
        expect(top + tooltipH).toBeLessThanOrEqual(IPHONE.h - SAFE.bottom - 12);
    });
});

describe('scrollYToRevealRect', () => {
    const opts = { safe: SAFE, tooltipH: 200 };

    it('does not scroll a target that is already well framed', () => {
        expect(scrollYToRevealRect(onScreen, 0, IPHONE.w, IPHONE.h, opts)).toBeNull();
    });

    it('leaves the absolutely-positioned + FAB alone', () => {
        expect(scrollYToRevealRect(fab, 0, IPHONE.w, IPHONE.h, opts)).toBeNull();
    });

    it('scrolls a below-fold widget into the centred band', () => {
        const next = scrollYToRevealRect(belowFold, 0, IPHONE.w, IPHONE.h, opts);
        expect(next).not.toBeNull();
        // After the scroll the hole lands on its centred position.
        const hole = spotlightFrame(belowFold);
        const desired = centeredHoleTop(hole.h, IPHONE.h, SAFE, 200);
        expect(next).toBeCloseTo(hole.y - desired, 5);
    });

    it('leaves the widget well framed once the scroll has been applied', () => {
        const next = scrollYToRevealRect(belowFold, 0, IPHONE.w, IPHONE.h, opts)!;
        const settled: Rect = { ...belowFold, y: belowFold.y - next };
        expect(isWellFramedRect(settled, IPHONE.h, SAFE, 200)).toBe(true);
        expect(scrollYToRevealRect(settled, next, IPHONE.w, IPHONE.h, opts)).toBeNull();
    });

    it('scrolls up when the target is above the viewport', () => {
        const next = scrollYToRevealRect(aboveFold, 400, IPHONE.w, IPHONE.h, opts);
        expect(next).not.toBeNull();
        expect(next!).toBeLessThan(400);
        const settled: Rect = { ...aboveFold, y: aboveFold.y + (400 - next!) };
        expect(isWellFramedRect(settled, IPHONE.h, SAFE, 200)).toBe(true);
    });

    it('pulls up a target that only peeks over the fold', () => {
        const next = scrollYToRevealRect(peeking, 200, IPHONE.w, IPHONE.h, opts);
        expect(next).not.toBeNull();
        expect(next!).toBeGreaterThan(200);
    });

    it('gives up rather than proposing a negative offset at the top of the list', () => {
        // Already scrolled to 0 and the target still sits above the viewport:
        // no scroll can fix it, so the overlay falls back to a centered card
        // instead of thrashing the ScrollView.
        expect(scrollYToRevealRect(aboveFold, 0, IPHONE.w, IPHONE.h, opts)).toBeNull();
    });

    it('clamps a large upward scroll to the top of the list', () => {
        const next = scrollYToRevealRect(aboveFold, 60, IPHONE.w, IPHONE.h, opts);
        expect(next).toBe(0);
    });

    it('ignores non-finite input', () => {
        expect(scrollYToRevealRect({ x: 0, y: NaN, w: 10, h: 10 }, 0, IPHONE.w, IPHONE.h, opts)).toBeNull();
        expect(scrollYToRevealRect(belowFold, NaN, IPHONE.w, IPHONE.h, opts)).toBeNull();
    });
});

describe('clamp', () => {
    it('bounds a value to [lo, hi]', () => {
        expect(clamp(5, 0, 10)).toBe(5);
        expect(clamp(-2, 0, 10)).toBe(0);
        expect(clamp(99, 0, 10)).toBe(10);
    });
});
