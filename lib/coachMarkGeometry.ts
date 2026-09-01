// Pure layout helpers for the coach-mark walkthrough.
//
// The overlay used to place its tooltip from raw measureInWindow coords. When
// the next target sat below the fold (AI Whisper under promo banners + the
// Safe-to-Spend hero is the common case), those coords were off-screen: the
// dim panels covered the dashboard, the card rendered at y > screenH, and the
// user was stuck with no Skip/Next. Every number that decides "is this hole
// real?" or "where does the card go?" lives here so it can be unit-tested.
//
// Tutorial redesign (2026-08-13): "usable" was too weak a bar for FRAMING. A
// rect with 32px peeking over the fold passed `isUsableSpotlightRect`, so the
// tour lit a sliver of a card and clamped the tooltip on top of it. Framing is
// now its own question — `isWellFramedRect` asks whether the padded hole AND
// its tooltip both fit in the safe band — and `scrollYToRevealRect` centres the
// hole+tooltip group rather than jamming the target at a fixed 120px band top.
//
// Overlay space (2026-09): CoachMarks is no longer a full-screen Modal, so it
// paints inside an in-tree overlay that starts below the navigator header and
// stops above the tab bar. `toOverlayRect` / `overlaySafeInsets` translate
// window measurements into that box, and `overlayBandAsWindowInsets` translates
// the box back out for the parent's scroll maths.

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface SafeInsets {
    top: number;
    bottom: number;
}

/** Breathing room painted around the highlighted element on every side. */
export const SPOT_PAD = 10;
/** Air between the spotlight hole and the tooltip card. */
export const TOOLTIP_GAP = 16;
/** Card never sits closer than this to the safe-area edges. */
export const EDGE_MARGIN = 12;

const DEFAULT_MIN_VISIBLE = 32;
const DEFAULT_TOOLTIP_H = 200;
/** Scrolls smaller than this are visual noise — leave the dashboard alone. */
const MIN_SCROLL_DELTA = 8;

export function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

function isFiniteNumber(n: number): boolean {
    return typeof n === 'number' && Number.isFinite(n);
}

function isFiniteRect(rect: Rect): boolean {
    return [rect.x, rect.y, rect.w, rect.h].every(isFiniteNumber);
}

/**
 * Window-space rect → overlay-space rect. An in-tree overlay does NOT start at
 * the window origin — a navigator header can sit above it — so its own measured
 * origin is the offset every `measureInWindow` target has to be shifted by.
 * A `{x: 0, y: 0}` frame reproduces the old full-screen-Modal behaviour exactly.
 *
 * A target measured ABOVE the overlay yields a negative `y`; that is deliberate
 * — it is the callers' `isUsableSpotlightRect` / `isWellFramedRect` that decide
 * such a rect cannot be lit, not this translation.
 */
export function toOverlayRect(rect: Rect, frame: Rect): Rect {
    return { x: rect.x - frame.x, y: rect.y - frame.y, w: rect.w, h: rect.h };
}

/**
 * Safe-area insets expressed in overlay space. Chrome ABOVE the overlay (the
 * navigator header) has already consumed part of the window's top inset, and
 * chrome BELOW it (the tab bar) part of the bottom one — the overlay only owes
 * the remainder. With a window-sized frame this returns the insets untouched.
 */
export function overlaySafeInsets(frame: Rect, windowSafe: SafeInsets, screenH: number): SafeInsets {
    const below = Math.max(0, screenH - frame.y - frame.h);
    return {
        top: Math.max(0, windowSafe.top - frame.y),
        bottom: Math.max(0, windowSafe.bottom - below),
    };
}

/**
 * The inverse of `overlaySafeInsets`: the band the overlay can actually light,
 * expressed as WINDOW insets.
 *
 * A parent that scrolls a target into view works in window coords, so it must
 * be handed window-space insets — but the insets it needs are NOT the device's
 * own safe area. The overlay can only paint inside its own frame, so everything
 * above it (header + whatever top inset it still owes) and everything below it
 * (tab bar + its remaining bottom inset) is off-limits. Feeding the raw window
 * insets to `isWellFramedRect` instead makes the parent believe a target just
 * under the header is already framed, so it never scrolls — and the overlay
 * then rejects that same rect and degrades to a fallback card.
 */
export function overlayBandAsWindowInsets(
    frame: Rect,
    overlaySafe: SafeInsets,
    screenH: number,
): SafeInsets {
    const below = Math.max(0, screenH - frame.y - frame.h);
    return {
        top: Math.max(0, frame.y + overlaySafe.top),
        bottom: Math.max(0, below + overlaySafe.bottom),
    };
}

/**
 * The padded hole actually cut out of the dim — the target grown by `pad` on
 * every side. This, not the raw measurement, is what the ring, the halo and
 * the tooltip must all agree about.
 */
export function spotlightFrame(rect: Rect, pad: number = SPOT_PAD): Rect {
    return {
        x: rect.x - pad,
        y: rect.y - pad,
        w: rect.w + pad * 2,
        h: rect.h + pad * 2,
    };
}

/**
 * Corner radius for the padded hole. The hole is `pad` px larger than the
 * target on every side, so it needs `pad` MORE radius to stay concentric with
 * the target's own corners — a 16-radius card inside a 10px pad reads wrong at
 * radius 16 and right at 26. Circular targets pass a huge radius and stay
 * circular (RN clamps to half the shorter side).
 */
export function spotlightHoleRadius(targetRadius: number, pad: number = SPOT_PAD): number {
    if (!isFiniteNumber(targetRadius) || targetRadius <= 0) return pad;
    return targetRadius + pad;
}

/**
 * True when `rect` intersects the screen with at least `minVisible` px on
 * both axes. Off-screen, zero-size, or non-finite measurements are rejected
 * so the overlay can fall back to a centered card instead of painting a
 * spotlight hole (and tooltip) in the void.
 *
 * This is the "can we spotlight at all?" bar. It is deliberately LOW — see
 * `isWellFramedRect` for the "should we spotlight it here?" bar.
 */
export function isUsableSpotlightRect(
    rect: Rect,
    screenW: number,
    screenH: number,
    minVisible: number = DEFAULT_MIN_VISIBLE,
): boolean {
    if (screenW <= 0 || screenH <= 0) return false;
    if (!isFiniteRect(rect)) return false;
    if (rect.w <= 0 || rect.h <= 0) return false;
    const visLeft = Math.max(rect.x, 0);
    const visTop = Math.max(rect.y, 0);
    const visRight = Math.min(rect.x + rect.w, screenW);
    const visBottom = Math.min(rect.y + rect.h, screenH);
    return visRight - visLeft >= minVisible && visBottom - visTop >= minVisible;
}

/** Vertical band the overlay is allowed to paint chrome in. */
function safeBand(screenH: number, safe: SafeInsets): { top: number; bottom: number; height: number } {
    const top = safe.top + EDGE_MARGIN;
    const bottom = Math.max(top, screenH - safe.bottom - EDGE_MARGIN);
    return { top, bottom, height: bottom - top };
}

/**
 * True when the padded hole sits WHOLLY inside the safe band and there is
 * room for the tooltip fully above it or fully below it.
 *
 * This is the test that decides whether to scroll. `isUsableSpotlightRect`
 * passing is not enough: a card with 32px peeking above the tab bar is
 * "usable" but framing it there means a sliver of light and a tooltip clamped
 * on top of its own target.
 */
export function isWellFramedRect(
    rect: Rect,
    screenH: number,
    safe: SafeInsets,
    tooltipH: number = DEFAULT_TOOLTIP_H,
    gap: number = TOOLTIP_GAP,
    pad: number = SPOT_PAD,
): boolean {
    if (!isFiniteRect(rect) || rect.w <= 0 || rect.h <= 0) return false;
    const band = safeBand(screenH, safe);
    const hole = spotlightFrame(rect, pad);
    if (hole.y < band.top) return false;
    if (hole.y + hole.h > band.bottom) return false;
    const height = Math.max(80, tooltipH);
    const roomBelow = band.bottom - (hole.y + hole.h);
    const roomAbove = hole.y - band.top;
    return roomBelow >= height + gap || roomAbove >= height + gap;
}

/**
 * Where the padded hole's top edge WANTS to be: the hole + gap + tooltip read
 * as one object, and that object is centred in the safe band (tooltip below
 * the hole, which is the preferred side). When the pair is taller than the
 * band, the hole alone is centred and the tooltip clamps.
 */
export function centeredHoleTop(
    holeH: number,
    screenH: number,
    safe: SafeInsets,
    tooltipH: number = DEFAULT_TOOLTIP_H,
    gap: number = TOOLTIP_GAP,
): number {
    const band = safeBand(screenH, safe);
    const height = Math.max(80, tooltipH);
    const groupH = holeH + gap + height;
    if (groupH <= band.height) return band.top + (band.height - groupH) / 2;
    return band.top + Math.max(0, (band.height - holeH) / 2);
}

/**
 * Vertical position for the tooltip. Always clamped so the full estimated
 * height stays inside the safe area — even when the spotlight rect is at
 * the very top, the very bottom, or missing — and never allowed to cover the
 * hole it is describing when a clear side exists.
 */
export function tooltipTopForRect(
    rect: Rect | null,
    screenH: number,
    tooltipH: number,
    safe: SafeInsets,
    gap: number = TOOLTIP_GAP,
    pad: number = SPOT_PAD,
): number {
    const height = Math.max(80, tooltipH);
    const band = safeBand(screenH, safe);
    const minTop = band.top;
    const maxTop = Math.max(minTop, band.bottom - height);
    if (!rect || !isFiniteRect(rect)) {
        return clamp((screenH - height) / 2, minTop, maxTop);
    }

    const hole = spotlightFrame(rect, pad);
    const holeTop = hole.y;
    const holeBottom = hole.y + hole.h;
    const roomBelow = band.bottom - holeBottom;
    const roomAbove = holeTop - band.top;
    const fitsBelow = roomBelow >= height + gap;
    const fitsAbove = roomAbove >= height + gap;

    // Prefer below (the card reads as an answer to the thing above it), but
    // only take a side the card actually fits on — clamping onto a side with
    // no room is exactly how the card used to land on its own target.
    if (fitsBelow) return clamp(holeBottom + gap, minTop, maxTop);
    if (fitsAbove) return clamp(holeTop - gap - height, minTop, maxTop);

    // Neither side fits (a target taller than the band). Take the roomier
    // side and clamp — some overlap is unavoidable, but Skip/Next stay put.
    const desired = roomBelow >= roomAbove ? holeBottom + gap : holeTop - gap - height;
    return clamp(desired, minTop, maxTop);
}

export interface RevealOptions {
    safe?: SafeInsets;
    /** Measured tooltip height, so the hole+card pair is centred as one unit. */
    tooltipH?: number;
    gap?: number;
    pad?: number;
    /** Scrolls smaller than this are suppressed as visual noise. */
    minDelta?: number;
}

/**
 * New ScrollView offset that frames `rect` properly, or `null` when the
 * dashboard should be left where it is.
 *
 * Returns null when the target is already well framed — that keeps step 1
 * (the hero ring, promo banners visible) and step 2 (the absolutely-positioned
 * + FAB) exactly where the user last left the dashboard. Otherwise the hole
 * and its tooltip are centred as one group, so a below-the-fold widget lands
 * in the upper-middle of the screen with the card under it, instead of being
 * shoved to a fixed 120px band top.
 */
export function scrollYToRevealRect(
    rect: Rect,
    currentScrollY: number,
    screenW: number,
    screenH: number,
    options: RevealOptions = {},
): number | null {
    const {
        safe = { top: 0, bottom: 0 },
        tooltipH = DEFAULT_TOOLTIP_H,
        gap = TOOLTIP_GAP,
        pad = SPOT_PAD,
        minDelta = MIN_SCROLL_DELTA,
    } = options;

    if (!isFiniteRect(rect) || !isFiniteNumber(currentScrollY)) return null;
    if (screenW <= 0 || screenH <= 0) return null;
    if (isWellFramedRect(rect, screenH, safe, tooltipH, gap, pad)) return null;

    const hole = spotlightFrame(rect, pad);
    const desiredHoleTop = centeredHoleTop(hole.h, screenH, safe, tooltipH, gap);
    const delta = hole.y - desiredHoleTop;
    if (Math.abs(delta) < minDelta) return null;
    const next = Math.max(0, currentScrollY + delta);
    if (Math.abs(next - currentScrollY) < minDelta) return null;
    return next;
}
