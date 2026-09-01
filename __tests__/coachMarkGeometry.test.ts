import {
    SPOT_PAD,
    TOOLTIP_GAP,
    centeredHoleTop,
    clamp,
    isUsableSpotlightRect,
    isWellFramedRect,
    overlayBandAsWindowInsets,
    overlaySafeInsets,
    scrollYToRevealRect,
    spotlightFrame,
    spotlightHoleRadius,
    toOverlayRect,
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

// The in-tree ScreenOverlay does not start at the window origin: on the
// dashboard tab a ~96px navigator header sits above it and a ~83px tab bar
// below. WINDOW_FRAME is the Modal-parity case; TAB_FRAME is the real one.
const WINDOW_FRAME: Rect = { x: 0, y: 0, w: IPHONE.w, h: IPHONE.h };
const HEADER_H = 96;
const TABBAR_H = 83;
const TAB_FRAME: Rect = {
    x: 0,
    y: HEADER_H,
    w: IPHONE.w,
    h: IPHONE.h - HEADER_H - TABBAR_H,
};

describe('toOverlayRect', () => {
    it('is an identity for a window-sized frame (Modal parity)', () => {
        expect(toOverlayRect(onScreen, WINDOW_FRAME)).toEqual(onScreen);
        expect(toOverlayRect(fab, WINDOW_FRAME)).toEqual(fab);
    });

    it('subtracts the overlay origin for a header-offset frame', () => {
        expect(toOverlayRect(onScreen, TAB_FRAME)).toEqual({
            x: onScreen.x,
            y: onScreen.y - HEADER_H,
            w: onScreen.w,
            h: onScreen.h,
        });
    });

    it('subtracts a horizontal origin too', () => {
        expect(toOverlayRect(onScreen, { x: 16, y: HEADER_H, w: 358, h: 600 })).toEqual({
            x: onScreen.x - 16,
            y: onScreen.y - HEADER_H,
            w: onScreen.w,
            h: onScreen.h,
        });
    });

    it('yields a negative y for a target measured above the overlay top', () => {
        // Deliberate: the CALLER rejects it via isUsableSpotlightRect rather
        // than this translation silently clamping a target into view.
        const local = toOverlayRect({ x: 20, y: 40, w: 350, h: 80 }, TAB_FRAME);
        expect(local.y).toBe(40 - HEADER_H);
        expect(local.y).toBeLessThan(0);
        expect(isUsableSpotlightRect(local, TAB_FRAME.w, TAB_FRAME.h)).toBe(false);
    });
});

describe('overlaySafeInsets', () => {
    it('returns the window insets untouched for a window-sized frame', () => {
        expect(overlaySafeInsets(WINDOW_FRAME, SAFE, IPHONE.h)).toEqual(SAFE);
    });

    it('reduces the top inset by the header the overlay sits under', () => {
        const small = overlaySafeInsets({ x: 0, y: 20, w: IPHONE.w, h: IPHONE.h - 20 }, SAFE, IPHONE.h);
        expect(small.top).toBe(Math.max(0, SAFE.top - 20));
        // A header taller than the inset consumes it entirely — never negative.
        expect(overlaySafeInsets(TAB_FRAME, SAFE, IPHONE.h).top).toBe(0);
    });

    it('reduces the bottom inset by the chrome below the overlay, clamped at 0', () => {
        // Frame stops 20px above the window bottom: 20 of the 34px inset is
        // already the tab bar's problem, so the overlay owes 14.
        const partial = overlaySafeInsets({ x: 0, y: 0, w: IPHONE.w, h: IPHONE.h - 20 }, SAFE, IPHONE.h);
        expect(partial.bottom).toBe(SAFE.bottom - 20);
        // A full tab bar (83px) is taller than the 34px inset → 0, not negative.
        expect(overlaySafeInsets(TAB_FRAME, SAFE, IPHONE.h).bottom).toBe(0);
    });
});

describe('overlayBandAsWindowInsets', () => {
    it('returns the window insets untouched for a window-sized frame', () => {
        const band = overlayBandAsWindowInsets(
            WINDOW_FRAME,
            overlaySafeInsets(WINDOW_FRAME, SAFE, IPHONE.h),
            IPHONE.h,
        );
        expect(band).toEqual(SAFE);
    });

    it('folds the header and the tab bar into the window insets', () => {
        const band = overlayBandAsWindowInsets(
            TAB_FRAME,
            overlaySafeInsets(TAB_FRAME, SAFE, IPHONE.h),
            IPHONE.h,
        );
        expect(band).toEqual({ top: HEADER_H, bottom: TABBAR_H });
    });

    it('never reports a band narrower than the chrome (round-trips the insets)', () => {
        // The overlay still owes part of the top inset when the header is
        // shorter than it: 20px header under a 59px inset → 20 + 39 = 59.
        const frame: Rect = { x: 0, y: 20, w: IPHONE.w, h: IPHONE.h - 40 };
        const band = overlayBandAsWindowInsets(
            frame,
            overlaySafeInsets(frame, SAFE, IPHONE.h),
            IPHONE.h,
        );
        expect(band).toEqual(SAFE);
    });

    it('closes the gap that made the parent skip a scroll it owed', () => {
        // A card sitting just under the navigator header. In WINDOW space with
        // raw device insets the parent thinks it is framed and does not scroll…
        const justUnderHeader: Rect = { x: 20, y: HEADER_H + 4, w: 350, h: 120 };
        expect(isWellFramedRect(justUnderHeader, IPHONE.h, SAFE, 200)).toBe(true);

        // …but the overlay can only light from y = HEADER_H down, and in overlay
        // space the same rect is jammed against the top edge.
        const local = toOverlayRect(justUnderHeader, TAB_FRAME);
        const overlaySafe = overlaySafeInsets(TAB_FRAME, SAFE, IPHONE.h);
        expect(isWellFramedRect(local, TAB_FRAME.h, overlaySafe, 200)).toBe(false);

        // The band expressed as window insets makes the parent agree, so it
        // scrolls instead of degrading the step to a fallback card.
        const band = overlayBandAsWindowInsets(TAB_FRAME, overlaySafe, IPHONE.h);
        expect(isWellFramedRect(justUnderHeader, IPHONE.h, band, 200)).toBe(false);
        const next = scrollYToRevealRect(justUnderHeader, 200, IPHONE.w, IPHONE.h, {
            safe: band,
            tooltipH: 200,
        });
        expect(next).not.toBeNull();
        const settled: Rect = { ...justUnderHeader, y: justUnderHeader.y - (next! - 200) };
        expect(isWellFramedRect(settled, IPHONE.h, band, 200)).toBe(true);
        // …and the overlay now accepts it in its own space.
        expect(
            isWellFramedRect(toOverlayRect(settled, TAB_FRAME), TAB_FRAME.h, overlaySafe, 200),
        ).toBe(true);
    });
});
