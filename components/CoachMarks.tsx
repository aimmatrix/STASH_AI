// components/CoachMarks.tsx
//
// A guided coach-mark walkthrough — the "show me how" tutorial. It runs AFTER
// the first-run hero: an in-tree ScreenOverlay dims the dashboard and
// spotlights the REAL on-screen elements one at a time, with a floating step
// card and Next/Skip. Teaching by pointing at the actual UI beats a slideshow
// of decontextualised text.
//
// Zombie-window fix (2026-09): this used to be a transparent RN Modal. On iOS
// a transparent Modal presented while the launch splash / Face ID sheet is
// still up, or torn down across backgrounding, can be orphaned as an invisible
// native window whose children stop painting while it keeps swallowing every
// tap — the dashboard looks normal and is frozen. This walkthrough
// auto-presents on the dashboard right after launch, i.e. exactly inside that
// window, so it now renders through components/ScreenOverlay (same fix as the
// feature tour, d5910e11). There is no native window left to orphan.
//
// Coordinate space: targets are still measured with measureInWindow, but an
// in-tree overlay does NOT start at the window origin — the dashboard tab has a
// navigator header above it and a tab bar below. The overlay measures its OWN
// window frame (on layout, and again right before each step commits its rect)
// and every target is translated into overlay space before it drives the hole /
// halo / ring / card. Safe-area insets are translated the same way. An
// unmeasurable overlay falls back to the window frame — the walkthrough is
// never blocked on it.
//
// The onEnsureVisible hint is the one place the two spaces meet, and it needs
// both halves of the distinction: a scroll DELTA is space-invariant (moving a
// target 200px down moves it 200px down in either space), so the parent is
// still handed WINDOW-space numbers and scrolls in window coords. The framed
// BAND is not invariant — the overlay can only light the strip between the
// navigator header and the tab bar. So the insets we send are the overlay's own
// paintable band re-expressed as window insets (overlayBandAsWindowInsets):
// header height + the top inset the overlay still owes, and tab-bar height +
// its remaining bottom inset. Sending raw window insets instead made the
// parent's isWellFramedRect short-circuit ("already framed, no scroll") on
// targets tucked under the header that CoachMarks then had to reject — the tour
// degraded to the fallback card for a target a single scroll would have fixed.
//
// Shows once per user; self-manages the seen-state in AsyncStorage.
//
// Freeze guard (2026-08): a Next tap used to measure the next target, paint a
// dim overlay, and place the tooltip from raw coords. When that target sat
// below the fold the tooltip rendered off-screen and Skip/Next were
// unreachable. Off-screen measurements now fall back to a centered card, the
// card is always clamped into the safe area, a Skip control is pinned to the
// top, and the parent can scroll the target into view before we measure.
//
// Tutorial redesign (2026-08-13, "Stash Tutorial Artboards"): the flat gray
// hole became a three-layer depth story — the sleeping dashboard under a rich
// navy dim, an emerald halo bleeding ~45px out of the cutout, and an edge-lit
// card floating above both. Two focus rules came with it:
//   · the hole is the target grown by SPOT_PAD with a MATCHING radius bump, so
//     it stays concentric with the element instead of squaring off its corners;
//   · a merely-"usable" rect is no longer good enough to light. The parent is
//     asked to centre the hole+card group first (see lib/coachMarkGeometry
//     isWellFramedRect / scrollYToRevealRect), and a poorly framed target is
//     only accepted on the last measure attempt.
// Motion is transform+opacity only, ≤ ~20 animated nodes, and respects Reduce
// Motion — no blur animation, no path morph, no animated gradients.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    AppState,
    Easing,
    StyleSheet,
    useWindowDimensions,
    View,
    type View as RNView,
} from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect as SvgRect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { Analytics, track } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    SPOT_PAD,
    isUsableSpotlightRect,
    isWellFramedRect,
    overlayBandAsWindowInsets,
    overlaySafeInsets,
    spotlightFrame,
    spotlightHoleRadius,
    toOverlayRect,
    tooltipTopForRect,
    type Rect,
    type SafeInsets,
} from '../lib/coachMarkGeometry';

const SEEN_KEY = 'stash_coach_walkthrough_v1';
const DIM = 'rgba(7,12,20,0.82)';
const EMERALD = '#10B981';
const TOOLTIP_FALLBACK_H = 200;
const MEASURE_ATTEMPTS = 4;
const MEASURE_GAPS_MS = [80, 160, 240, 320];

/** How far the halo bleeds out of the cutout, per the artboards (300px halo on
 *  a 210px ring, 170px on an 80px FAB hole). */
const HALO_SPREAD = 45;
/**
 * Concentric bleed bands used for rectangular targets, which get no radial.
 * Strokes are CONTIGUOUS (each band's width spans the gap to the next) on a
 * decaying opacity ramp — three fat bands read as three separate outlines, which
 * looks like a double border rather than light spilling out of the cutout.
 */
const RECT_HALO_BANDS = [
    { spread: 3, width: 6, opacity: 0.28 },
    { spread: 9, width: 6, opacity: 0.19 },
    { spread: 15, width: 6, opacity: 0.12 },
    { spread: 22, width: 8, opacity: 0.075 },
    { spread: 31, width: 10, opacity: 0.042 },
    { spread: 41, width: 10, opacity: 0.02 },
];

const DIM_FADE_MS = 220;
const BLOOM_MS = 320;
const CARD_FADE_MS = 120;
const BREATHE_MS = 2400;
const CHIP_STAGGER_MS = 60;
const REDUCED_MS = 150;

export interface CoachStep {
    /** Element to spotlight. Omit for a centered card with no spotlight (e.g. the finale). */
    targetRef?: React.RefObject<RNView | null>;
    title: string;
    body: string;
    /** Spotlight corner radius of the TARGET itself — the hole adds SPOT_PAD to
     *  it so the cutout stays concentric. Use a large value (999) for circles. */
    radius?: number;
    /**
     * Quiet 12px line shown ONLY when the target could not be framed and the
     * step degrades to a centered card ("You'll find this on your dashboard.").
     * Keeps the never-freeze state reading as intentional rather than broken.
     */
    fallbackCaption?: string;
    /** When set, the step renders tappable example-question chips instead of Skip/Next
        — the "try your coach" finale. The chip string is the English text to send. */
    chips?: string[];
    onChipPress?: (chip: string, index: number) => void;
}

/** Framing context handed to the parent so it can centre the hole+card group. */
export interface EnsureVisibleHints {
    /** Current measured height of the step card. */
    tooltipH: number;
    /**
     * WINDOW-space insets describing the band the overlay can actually light —
     * NOT the device safe area. Chrome the overlay sits under (header) or above
     * (tab bar) is folded in, so the parent's own isWellFramedRect asks the same
     * question CoachMarks will ask a moment later in overlay space.
     */
    safe: SafeInsets;
}

interface Props {
    userId: string;
    steps: CoachStep[];
    /** Parent flips this true when it's an appropriate moment to run (e.g. after the hero). */
    active: boolean;
    /** Fires when the walkthrough closes (finished, skipped, or already-seen). */
    onClose?: () => void;
    /**
     * AsyncStorage seen-key base; the user id is appended (`${seenKey}_${userId}`).
     * Defaults to the dashboard walkthrough's key so existing usage is unchanged.
     * Pass a distinct key to run an INDEPENDENT one-shot coach-mark elsewhere
     * (e.g. 'atlas_history_coachmark_v1' in the Atlas chat header) without it
     * being suppressed by — or suppressing — the dashboard tour.
     */
    seenKey?: string;
    /**
     * Analytics event prefix. Omitted → the dashboard walkthrough's existing
     * `coach_walkthrough_*` events fire exactly as before. Set → `<prefix>_shown`
     * / `_completed` / `_skipped` fire instead, so a secondary coach-mark can't
     * pollute the onboarding funnel.
     */
    analyticsEvent?: string;
    /**
     * Optional: scroll a below-the-fold or badly-framed target into the centred
     * band before we measure. Return a promise that resolves after the scroll
     * animation. Missing or already-framed targets should resolve immediately.
     */
    onEnsureVisible?: (
        targetRef: React.RefObject<RNView | null>,
        hints: EnsureVisibleHints,
    ) => void | Promise<void>;
}

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function measureNode(node: RNView | null): Promise<Rect | null> {
    return new Promise((resolve) => {
        if (!node || typeof node.measureInWindow !== 'function') {
            resolve(null);
            return;
        }
        let settled = false;
        const finish = (rect: Rect | null) => {
            if (settled) return;
            settled = true;
            resolve(rect);
        };
        const watchdog = setTimeout(() => finish(null), 450);
        try {
            node.measureInWindow((x, y, w, h) => {
                clearTimeout(watchdog);
                finish({ x, y, w, h });
            });
        } catch {
            clearTimeout(watchdog);
            finish(null);
        }
    });
}

/** SVG path for a rounded rectangle, clamped so the radius can't self-intersect. */
function roundedRectPath(x: number, y: number, w: number, h: number, radius: number): string {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    return [
        `M${x + r},${y}`,
        `H${x + w - r}`,
        `A${r},${r} 0 0 1 ${x + w},${y + r}`,
        `V${y + h - r}`,
        `A${r},${r} 0 0 1 ${x + w - r},${y + h}`,
        `H${x + r}`,
        `A${r},${r} 0 0 1 ${x},${y + h - r}`,
        `V${y + r}`,
        `A${r},${r} 0 0 1 ${x + r},${y}`,
        'Z',
    ].join(' ');
}

/**
 * Layer 1 — the sleeping dashboard under a rich navy dim, with the spotlight
 * cut out of it. Sized to the OVERLAY box, not the window: as an in-tree
 * overlay we only own the strip between the header and the tab bar, and an
 * oversized SVG would depend on `overflow: hidden` to trim its overhang —
 * unreliable for absolutely-positioned children on iOS Fabric.
 *
 * This used to be four absolutely-positioned dim panels around the target's
 * bounding box. Panels have square corners, so the hero ring — a circle — sat
 * inside a visible 230px SQUARE of undimmed dashboard, which is the first thing
 * you notice on step 1. One even-odd path (outer screen rect + inner rounded
 * rect, opposite winding) cuts a hole that actually follows the target's radius.
 */
function DimWithHole({
    boxW,
    boxH,
    hole,
    radius,
}: {
    /** Overlay box size, in overlay space — NOT the window. */
    boxW: number;
    boxH: number;
    hole: Rect | null;
    radius: number;
}) {
    if (!hole) {
        return <View style={[StyleSheet.absoluteFill, { backgroundColor: DIM }]} />;
    }
    const d =
        `M0,0 H${boxW} V${boxH} H0 Z ` +
        roundedRectPath(hole.x, hole.y, hole.w, hole.h, radius);
    return (
        <Svg width={boxW} height={boxH} pointerEvents="none">
            <Path d={d} fill={DIM} fillRule="evenodd" />
        </Svg>
    );
}

/**
 * The soft emerald bleed around the cutout — layer 2 of the depth story.
 * Circular targets get the radial gradient from the artboards; rectangular
 * ones get concentric strokes, which read the same at a distance and, unlike
 * shadow props, render identically on Android.
 */
function Halo({ hole, radius, circular }: { hole: Rect; radius: number; circular: boolean }) {
    const w = hole.w + HALO_SPREAD * 2;
    const h = hole.h + HALO_SPREAD * 2;
    const gradientId = 'coachSpotlightHalo';

    return (
        <Svg width={w} height={h} pointerEvents="none">
            {circular ? (
                <>
                    <Defs>
                        <RadialGradient id={gradientId} cx="50%" cy="50%" rx="50%" ry="50%">
                            {/* Transparent until the cutout edge, then a fast rise
                                and a long tail — "lit from behind in a dark room". */}
                            <Stop offset="0.70" stopColor={EMERALD} stopOpacity={0} />
                            <Stop offset="0.73" stopColor={EMERALD} stopOpacity={0.34} />
                            <Stop offset="0.84" stopColor={EMERALD} stopOpacity={0.12} />
                            <Stop offset="1" stopColor={EMERALD} stopOpacity={0} />
                        </RadialGradient>
                    </Defs>
                    <SvgRect x={0} y={0} width={w} height={h} fill={`url(#${gradientId})`} />
                </>
            ) : (
                RECT_HALO_BANDS.map((band) => (
                    <SvgRect
                        key={band.spread}
                        x={HALO_SPREAD - band.spread}
                        y={HALO_SPREAD - band.spread}
                        width={hole.w + band.spread * 2}
                        height={hole.h + band.spread * 2}
                        rx={radius + band.spread}
                        ry={radius + band.spread}
                        fill="none"
                        stroke={EMERALD}
                        strokeOpacity={band.opacity}
                        strokeWidth={band.width}
                    />
                ))
            )}
        </Svg>
    );
}

export function CoachMarks({
    userId,
    steps,
    active,
    onClose,
    seenKey = SEEN_KEY,
    analyticsEvent,
    onEnsureVisible,
}: Props) {
    const { width: screenW, height: screenH } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const [running, setRunning] = useState(false);
    const [stepIdx, setStepIdx] = useState(0);
    const [rect, setRect] = useState<Rect | null>(null);
    const [tooltipH, setTooltipH] = useState(TOOLTIP_FALLBACK_H);
    const [reduceMotion, setReduceMotion] = useState(false);
    const startedRef = useRef(false);
    const stepsRef = useRef(steps);
    stepsRef.current = steps;
    const ensureVisibleRef = useRef(onEnsureVisible);
    ensureVisibleRef.current = onEnsureVisible;
    const tooltipHRef = useRef(tooltipH);
    tooltipHRef.current = tooltipH;
    const insetsRef = useRef(insets);
    insetsRef.current = insets;
    const finishRef = useRef<(reason: 'completed' | 'skipped') => void>(() => {});

    // The overlay's own window frame. Everything this component paints is
    // positioned in OVERLAY space; targets arrive in WINDOW space. Until the
    // measure lands (or if it fails) we assume the window itself, which is what
    // a full-screen Modal gave us.
    const overlayRef = useRef<RNView | null>(null);
    const [overlayFrame, setOverlayFrame] = useState<Rect | null>(null);
    const screenSizeRef = useRef({ w: screenW, h: screenH });
    screenSizeRef.current = { w: screenW, h: screenH };

    /** Measure the overlay container itself. Never rejects; never blocks. */
    const syncOverlayFrame = useCallback(async (): Promise<Rect> => {
        const measured = await measureNode(overlayRef.current);
        const frame: Rect =
            measured
                && Number.isFinite(measured.x) && Number.isFinite(measured.y)
                && measured.w > 0 && measured.h > 0
                ? measured
                : { x: 0, y: 0, w: screenSizeRef.current.w, h: screenSizeRef.current.h };
        setOverlayFrame((prev) => (
            prev
                && Math.abs(prev.x - frame.x) < 0.5 && Math.abs(prev.y - frame.y) < 0.5
                && Math.abs(prev.w - frame.w) < 0.5 && Math.abs(prev.h - frame.h) < 0.5
                ? prev
                : frame
        ));
        return frame;
    }, []);

    /** The box to lay out against — measured overlay, else the whole window. */
    const overlayBox = useMemo<Rect>(
        () => overlayFrame ?? { x: 0, y: 0, w: screenW, h: screenH },
        [overlayFrame, screenW, screenH],
    );

    // Motion 1 (tour open): the dim fades, then the halo blooms. Motion 2 (step
    // change): the halo fades out at the old target and blooms at the new one,
    // and the card content crossfades. Everything here is opacity/transform on
    // the native driver.
    const dimAnim = useRef(new Animated.Value(0)).current;
    const bloomAnim = useRef(new Animated.Value(0)).current;
    const breatheAnim = useRef(new Animated.Value(1)).current;
    const cardAnim = useRef(new Animated.Value(0)).current;

    /** WINDOW-space insets — what the parent needs for its own scroll maths. */
    const windowSafe = useMemo<SafeInsets>(
        () => ({ top: insets.top, bottom: insets.bottom }),
        [insets.top, insets.bottom],
    );
    /** OVERLAY-space insets — what everything below lays out against. */
    const safe = useMemo<SafeInsets>(
        () => overlaySafeInsets(overlayBox, windowSafe, screenH),
        [overlayBox, windowSafe, screenH],
    );

    const finish = useCallback((reason: 'completed' | 'skipped') => {
        setRunning(false);
        AsyncStorage.setItem(`${seenKey}_${userId}`, '1').catch(() => {});
        if (analyticsEvent) track(`${analyticsEvent}_${reason === 'completed' ? 'completed' : 'skipped'}`, reason === 'completed' ? undefined : { at_step: stepIdx });
        else if (reason === 'completed') Analytics.coachWalkthroughCompleted();
        else Analytics.coachWalkthroughSkipped({ at_step: stepIdx });
        onClose?.();
    }, [userId, stepIdx, onClose, seenKey, analyticsEvent]);
    finishRef.current = finish;

    // Reduce Motion: the breathing glow becomes a static halo, blooms become
    // fades, springs become short eases. Read once and track changes.
    useEffect(() => {
        let cancelled = false;
        AccessibilityInfo.isReduceMotionEnabled()
            .then((enabled) => { if (!cancelled) setReduceMotion(enabled); })
            .catch(() => { /* default: full motion */ });
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
        return () => { cancelled = true; sub.remove(); };
    }, []);

    // When the parent says it's time, check the seen-state once and either run
    // or bow out silently.
    useEffect(() => {
        if (!active || startedRef.current) return;
        startedRef.current = true;
        (async () => {
            let seen = false;
            try { seen = (await AsyncStorage.getItem(`${seenKey}_${userId}`)) === '1'; } catch { seen = false; }
            if (seen || stepsRef.current.length === 0) { onClose?.(); return; }
            setStepIdx(0);
            setRunning(true);
            // Stamp seen immediately. If the overlay freezes, the user force-
            // quits, or the overlay is somehow left up, the next launch must
            // NOT replay a blocking overlay on top of the dashboard.
            AsyncStorage.setItem(`${seenKey}_${userId}`, '1').catch(() => {});
            if (analyticsEvent) track(`${analyticsEvent}_shown`);
            else Analytics.coachWalkthroughShown();
        })();
    }, [active, userId, onClose, seenKey, analyticsEvent]);

    // Motion 1 — the dim fades in once, when the tour opens. A light switching
    // on, once; it never re-fades between steps.
    useEffect(() => {
        if (!running) { dimAnim.setValue(0); return; }
        Animated.timing(dimAnim, {
            toValue: 1,
            duration: reduceMotion ? REDUCED_MS : DIM_FADE_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
        }).start();
    }, [running, reduceMotion, dimAnim]);

    // Measure the active step's target. Off-screen / missing targets fall back
    // to a centered card (rect=null) rather than a dim overlay with no chrome.
    //
    // Framing: the parent is given a chance to centre the hole+card group, then
    // we require a WELL-FRAMED rect. Only the final attempt settles for a
    // merely-usable one — lighting real UI beats a fallback card, but not at
    // the cost of a sliver of light behind its own tooltip.
    useEffect(() => {
        if (!running) return;
        let cancelled = false;
        setRect(null);

        (async () => {
            const current = stepsRef.current[stepIdx];
            if (!current) {
                finishRef.current('skipped');
                return;
            }
            const targetRef = current.targetRef;
            if (targetRef) {
                // The parent scrolls in WINDOW coords, so the hint stays in
                // window space — but it has to describe the band the OVERLAY
                // can light, or the parent decides a target tucked under the
                // header is already framed and never scrolls it out.
                const frame = await syncOverlayFrame();
                if (cancelled) return;
                const winSafe: SafeInsets = {
                    top: insetsRef.current.top,
                    bottom: insetsRef.current.bottom,
                };
                try {
                    await ensureVisibleRef.current?.(targetRef, {
                        tooltipH: tooltipHRef.current,
                        safe: overlayBandAsWindowInsets(
                            frame,
                            overlaySafeInsets(frame, winSafe, screenSizeRef.current.h),
                            screenSizeRef.current.h,
                        ),
                    });
                } catch { /* best-effort */ }
            }
            if (cancelled) return;

            let lastUsable: Rect | null = null;
            for (let i = 0; i < MEASURE_ATTEMPTS; i++) {
                await delay(MEASURE_GAPS_MS[i] ?? 80);
                if (cancelled) return;
                const measured = await measureNode(targetRef?.current ?? null);
                if (cancelled) return;
                if (!measured) continue;
                // Re-measure the overlay on every attempt, right before the rect
                // is committed: both measures are async, and a header/keyboard/
                // rotation change in between would otherwise shift every layer.
                const frame = await syncOverlayFrame();
                if (cancelled) return;
                const local = toOverlayRect(measured, frame);
                // Usable/framed are asked in OVERLAY space — a target hidden
                // under the navigator header or the tab bar genuinely cannot be
                // spotlit by an in-tree overlay, so it must fail these.
                if (!isUsableSpotlightRect(local, frame.w, frame.h)) continue;
                lastUsable = local;
                const framed = isWellFramedRect(
                    local,
                    frame.h,
                    overlaySafeInsets(
                        frame,
                        { top: insetsRef.current.top, bottom: insetsRef.current.bottom },
                        screenSizeRef.current.h,
                    ),
                    tooltipHRef.current,
                );
                if (framed) {
                    setRect(local);
                    return;
                }
            }
            setRect(lastUsable);
        })();

        return () => { cancelled = true; };
    }, [running, stepIdx, screenW, screenH, syncOverlayFrame]);

    // `rect` is already in overlay space (translated at measure time).
    const spotlight = rect && isUsableSpotlightRect(rect, overlayBox.w, overlayBox.h) ? rect : null;
    const hasSpotlight = !!spotlight;

    // Motion 1/2 — the halo blooms (0.92 scale + 0 opacity → full) whenever a
    // new target lights up, then hands over to the idle breathing glow. No
    // travelling hole: it disappears at the old target and reappears here.
    useEffect(() => {
        if (!running || !hasSpotlight) {
            bloomAnim.setValue(0);
            breatheAnim.setValue(1);
            return;
        }
        bloomAnim.setValue(reduceMotion ? 1 : 0);
        breatheAnim.setValue(1);
        if (reduceMotion) {
            // Static halo, no bloom, no breath.
            Animated.timing(bloomAnim, { toValue: 1, duration: REDUCED_MS, useNativeDriver: true }).start();
            return;
        }
        const bloom = Animated.timing(bloomAnim, {
            toValue: 1,
            duration: BLOOM_MS,
            // Slight overshoot, then settle — a spring without the extra node.
            easing: Easing.out(Easing.back(1.1)),
            useNativeDriver: true,
        });
        const breathe = Animated.loop(
            Animated.sequence([
                Animated.timing(breatheAnim, {
                    toValue: 0.56,
                    duration: BREATHE_MS / 2,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(breatheAnim, {
                    toValue: 1,
                    duration: BREATHE_MS / 2,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ]),
        );
        bloom.start(({ finished }) => { if (finished) breathe.start(); });
        return () => { bloom.stop(); breathe.stop(); };
    }, [running, hasSpotlight, stepIdx, reduceMotion, bloomAnim, breatheAnim]);

    // Motion 2 — card content crossfades on every step change (and fades in
    // behind the first bloom on open).
    useEffect(() => {
        if (!running) { cardAnim.setValue(0); return; }
        cardAnim.setValue(0);
        Animated.timing(cardAnim, {
            toValue: 1,
            duration: reduceMotion ? REDUCED_MS : CARD_FADE_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
        }).start();
    }, [running, stepIdx, hasSpotlight, reduceMotion, cardAnim]);

    const next = useCallback(() => {
        Haptics.selectionAsync();
        if (stepIdx >= steps.length - 1) { finish('completed'); return; }
        setStepIdx((i) => i + 1);
        setTooltipH(TOOLTIP_FALLBACK_H);
    }, [stepIdx, steps.length, finish]);

    // Belt-and-braces. The zombie-window failure this guards against belonged
    // to the transparent RN Modal this component used to be; as an in-tree
    // ScreenOverlay there is no native window to orphan. Tearing the tour down
    // on the way to background is still the right hygiene — a walkthrough the
    // user left mid-step should not be waiting for them on resume — so it
    // stays. Seen-state is NOT stamped here, so a later cold start can retry.
    useEffect(() => {
        if (!running) return;
        const sub = AppState.addEventListener('change', (state) => {
            // Only `background`. `inactive` fires for transient interruptions
            // (Face ID, control centre, the notification shade) and tearing the
            // tour down on those would kill it for no reason.
            if (state !== 'background') return;
            setRunning(false);
            onClose?.();
        });
        return () => sub.remove();
    }, [running, onClose]);

    // Parent cleared `active` (vault lock, navigation) — unmount immediately
    // rather than leaving a dim overlay sitting above Face ID.
    useEffect(() => {
        if (!active && running) setRunning(false);
    }, [active, running]);

    if (!running) return null;

    const step = steps[stepIdx];
    if (!step) return null;

    const isLast = stepIdx === steps.length - 1;
    const targetRadius = step.radius ?? 16;
    const holeRadius = spotlightHoleRadius(targetRadius, SPOT_PAD);
    // A "circle" is any target whose radius reaches its own half-width — the
    // hero ring (999) and the + FAB (32 on a 60px button) both qualify, and
    // both want the radial bleed rather than the rectangular bands.
    const circular = !!spotlight && targetRadius >= Math.min(spotlight.w, spotlight.h) / 2 - 0.5;

    const hole = spotlight ? spotlightFrame(spotlight, SPOT_PAD) : null;
    const sw = hole ? hole.w : 0;
    const sh = hole ? hole.h : 0;

    const tooltipTop = tooltipTopForRect(spotlight, overlayBox.h, tooltipH, safe);

    // Bloom drives scale AND opacity; the breath then modulates opacity only,
    // so the two never fight over the same value.
    const haloOpacity = Animated.multiply(bloomAnim, breatheAnim);
    const haloScale = bloomAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0.92, 1],
    });

    return (
        <ScreenOverlay
            visible
            animationType="fade"
            onRequestClose={() => finish('skipped')}
            ref={overlayRef}
        >
            {/* Default pointerEvents (auto) — the overlay MUST swallow every
                tap, including the spotlight hole. box-none + a hole used to
                forward presses into the dashboard (customize → edit mode, FAB
                → transaction sheet) while Skip/Next sat off-screen.
                `overflow: hidden` is belt-and-braces for the halo, which
                deliberately bleeds outwards past the cutout; the dim itself is
                sized to the overlay box so it has no overhang to clip. */}
            <View
                style={[StyleSheet.absoluteFill, styles.clip]}
                onLayout={() => { void syncOverlayFrame(); }}
            >
                {/* Layer 1 — the sleeping dashboard, under a rich navy dim. The
                    SVG is sized to the overlay box (already overlay space), so
                    it covers exactly what we own and overhangs nothing. */}
                <Animated.View
                    pointerEvents="none"
                    style={[StyleSheet.absoluteFill, { opacity: dimAnim }]}
                >
                    <DimWithHole
                        boxW={overlayBox.w}
                        boxH={overlayBox.h}
                        hole={hole}
                        radius={holeRadius}
                    />
                </Animated.View>

                {/* Layer 2 — the awake target: halo bleed + the 2px emerald ring.
                    Both are anchored on the padded hole, so they stay concentric
                    with the element no matter what it measured. */}
                {hole ? (
                    <>
                        <Animated.View
                            pointerEvents="none"
                            style={{
                                position: 'absolute',
                                left: hole.x - HALO_SPREAD,
                                top: hole.y - HALO_SPREAD,
                                width: sw + HALO_SPREAD * 2,
                                height: sh + HALO_SPREAD * 2,
                                opacity: haloOpacity,
                                transform: [{ scale: haloScale }],
                            }}
                        >
                            <Halo hole={hole} radius={holeRadius} circular={circular} />
                        </Animated.View>
                        <Animated.View
                            pointerEvents="none"
                            style={{
                                position: 'absolute',
                                left: hole.x,
                                top: hole.y,
                                width: sw,
                                height: sh,
                                borderRadius: holeRadius,
                                borderWidth: 2,
                                borderColor: EMERALD,
                                opacity: bloomAnim,
                                transform: [{ scale: haloScale }],
                                // iOS-only softening on top of the SVG bleed.
                                shadowColor: EMERALD,
                                shadowOpacity: 0.55,
                                shadowRadius: 22,
                                shadowOffset: { width: 0, height: 0 },
                            }}
                        />
                    </>
                ) : null}

                {/* Always-reachable escape hatch — pinned to the safe area, with
                    its own scrim so it stays legible over a bright promo banner.
                    A bad card position can never trap the user again. */}
                <Pressable
                    onPress={() => finish('skipped')}
                    hitSlop={8}
                    style={[styles.alwaysSkip, { top: safe.top + 42 }]}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Skip')}
                    testID="coach-marks-skip"
                >
                    <Text style={styles.alwaysSkipText}>{translateUiString('Skip')}</Text>
                </Pressable>

                {/* Layer 3 — the floating step card, edge-lit and hovering above
                    the dim and the halo. */}
                <Animated.View
                    style={[
                        styles.tooltip,
                        { top: tooltipTop, width: overlayBox.w - 40, opacity: cardAnim },
                    ]}
                    onLayout={(e) => {
                        const h = e.nativeEvent.layout.height;
                        if (h > 0 && Math.abs(h - tooltipH) > 2) setTooltipH(h);
                    }}
                    testID="coach-marks-tooltip"
                >
                    <View style={styles.dots}>
                        {steps.map((_, i) => (
                            <View key={i} style={[styles.dot, i === stepIdx && styles.dotActive]} />
                        ))}
                    </View>
                    <Text style={styles.title}>{step.title}</Text>
                    <Text style={styles.body}>{step.body}</Text>
                    {/* Never-freeze state: the step still teaches, and one quiet
                        line is the whole difference between intentional and
                        broken. No error icon, no apology. */}
                    {!spotlight && step.fallbackCaption ? (
                        <Text style={styles.caption}>{step.fallbackCaption}</Text>
                    ) : null}
                    {step.chips ? (
                        <View style={styles.chips}>
                            {step.chips.map((chip, i) => (
                                <ChipButton
                                    key={i}
                                    index={i}
                                    label={translateUiString(chip)}
                                    reduceMotion={reduceMotion}
                                    onPress={() => { step.onChipPress?.(chip, i); finish('completed'); }}
                                />
                            ))}
                            <Pressable
                                onPress={() => finish('skipped')}
                                hitSlop={8}
                                style={styles.maybeLater}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Maybe later')}
                            >
                                <Text style={styles.skip}>{translateUiString('Maybe later')}</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <View style={styles.actions}>
                            <Pressable
                                onPress={() => finish('skipped')}
                                hitSlop={8}
                                style={styles.footerSkip}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Skip')}
                            >
                                <Text style={styles.skip}>{translateUiString('Skip')}</Text>
                            </Pressable>
                            <Pressable
                                onPress={next}
                                style={styles.nextBtn}
                                accessibilityRole="button"
                                accessibilityLabel={isLast ? translateUiString('Got it') : translateUiString('Next')}
                            >
                                <Text style={styles.nextText}>{isLast ? translateUiString('Got it') : translateUiString('Next')}</Text>
                            </Pressable>
                        </View>
                    )}
                </Animated.View>
            </View>
        </ScreenOverlay>
    );
}

/**
 * Motion 3 (finale chips) — chips stagger in bottom-up, 60ms apart, 12px rise
 * + fade; a pressed chip scales to 0.97 before launching Atlas.
 */
function ChipButton({
    index,
    label,
    reduceMotion,
    onPress,
}: {
    index: number;
    label: string;
    reduceMotion: boolean;
    onPress: () => void;
}) {
    const enter = useRef(new Animated.Value(0)).current;
    const press = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        Animated.timing(enter, {
            toValue: 1,
            duration: reduceMotion ? REDUCED_MS : 220,
            delay: reduceMotion ? 0 : index * CHIP_STAGGER_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [enter, index, reduceMotion]);

    const rise = enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });

    return (
        <Animated.View
            style={{
                opacity: enter,
                transform: [{ translateY: reduceMotion ? 0 : rise }, { scale: press }],
            }}
        >
            <Pressable
                style={styles.chip}
                onPress={onPress}
                onPressIn={() => {
                    Animated.timing(press, { toValue: 0.97, duration: 90, useNativeDriver: true }).start();
                }}
                onPressOut={() => {
                    Animated.timing(press, { toValue: 1, duration: 120, useNativeDriver: true }).start();
                }}
                accessibilityRole="button"
                accessibilityLabel={label}
            >
                <Text style={styles.chipText}>{label}</Text>
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    clip: {
        overflow: 'hidden',
    },
    alwaysSkip: {
        position: 'absolute',
        right: 20,
        zIndex: 30,
        height: 44,
        minWidth: 44,
        paddingHorizontal: 16,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        // Local scrim: Skip must stay legible over ANY dashboard content,
        // including a bright promo banner sitting right under it.
        backgroundColor: 'rgba(7,12,20,0.72)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
    },
    alwaysSkipText: {
        color: '#9CA3AF',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    tooltip: {
        position: 'absolute',
        left: 20,
        zIndex: 20,
        backgroundColor: '#111827',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
        padding: 18,
        // Depth = a soft emerald edge-light, never a harsh drop shadow.
        shadowColor: EMERALD,
        shadowOpacity: 0.22,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 8 },
        elevation: 12,
    },
    dots: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 10,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    dotActive: {
        backgroundColor: EMERALD,
        width: 18,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 20,
        lineHeight: 26,
        letterSpacing: -0.3,
        fontFamily: 'Inter_700Bold',
        marginBottom: 2,
    },
    body: {
        color: '#9CA3AF',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    caption: {
        color: '#6B7280',
        fontSize: 12,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 12,
    },
    footerSkip: {
        // 44pt hit target without pushing the label off the card's 18px inset.
        minWidth: 44,
        minHeight: 44,
        marginLeft: -10,
        paddingHorizontal: 10,
        alignItems: 'flex-start',
        justifyContent: 'center',
    },
    skip: {
        color: '#6B7280',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
    },
    nextBtn: {
        backgroundColor: EMERALD,
        borderRadius: 12,
        minHeight: 44,
        paddingVertical: 12,
        paddingHorizontal: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chips: {
        marginTop: 16,
        gap: 10,
    },
    chip: {
        backgroundColor: EMERALD,
        borderRadius: 12,
        minHeight: 44,
        paddingVertical: 12,
        paddingHorizontal: 16,
        justifyContent: 'center',
        // The glossy pill: an inner top highlight is faked with a shadow-free
        // emerald fill plus this soft outer bloom.
        shadowColor: EMERALD,
        shadowOpacity: 0.22,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 6 },
    },
    chipText: {
        color: '#0B1220',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_700Bold',
    },
    maybeLater: {
        alignSelf: 'center',
        marginTop: 6,
        minHeight: 44,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    nextText: {
        color: '#0B1220',
        fontSize: 15,
        lineHeight: 20,
        fontFamily: 'Inter_700Bold',
    },
});
