import { useUiLanguage } from '../lib/i18n/useUiLanguage';
// components/RoastHeatSheet.tsx
//
// "How hot should the roast be?" — the heat dial the user sets before Atlas
// roasts their spending. Four stops (Mild / Medium / Savage / No Mercy) where
// THE WHOLE CARD heats up with the level, not just the slider: a real fire
// burns on a stage above the dial (one candle → a five-flame blaze throwing
// embers), the level name, track, thumb halo, header glow, floor glow, card
// border and CTA all recolour amber → orange → deep red together, and at No
// Mercy the card gains a pulsing ember ring and throws red light into the room
// behind it. The fire progression IS the feature — this is the app's most
// shareable moment, so it's built to feel alive rather than like a setting.
//
// It presents through components/ScreenOverlay, never a transparent native RN
// Modal. This sheet auto-opens off a dashboard prompt and a ?roast=1 deep link,
// i.e. onto a freshly mounted chat screen that may still be mid-transition —
// exactly when a transparent Modal gets orphaned as an invisible native window
// that keeps swallowing taps after its children stop painting (the freeze class
// documented in ScreenOverlay.tsx). In-tree there is no native window to orphan
// and the sheet dies with the screen.
//
// Ported from the "Roast Heat Slider" Claude Design comp. Deltas from the web
// comp, and why:
//
//  • Gestures use react-native's PanResponder, NOT react-native-gesture-handler.
//    In-tree the sheet is already inside the app's single GestureHandlerRootView
//    (app/_layout.tsx), so RNGH would now be legal here — it just wouldn't buy
//    anything. The dial is one finger picking the nearest of four stops, which
//    the RN responder system gives us directly. Nothing can steal the drag:
//    the dial's only ancestors are the overlay container, the sheet wrap and
//    the card, none of them a scroll container — the message list is a LATER
//    sibling we paint over, so it never sees the touch at all. (The
//    `onPanResponderTerminationRequest: () => false` below is belt and braces,
//    not the thing holding the list off.) A second gesture system over a 10pt
//    track would be new failure modes for identical behaviour.
//
//  • Leaving the Modal costs the exit fade: ScreenOverlay deliberately has no
//    close animation (an overlay that lingers while it fades out is the very
//    thing that eats taps), and the parent unmounts this sheet on dismiss, so it
//    now leaves in one frame. The entry fade changed too, though it reads the
//    same: 180ms Easing.out(cubic) on an in-tree opacity instead of the native
//    cross-dissolve, which was roughly twice as long and ease-in-out.
//
//  • The backdrop, the floor glow and the red light on the room reach the status
//    bar only because the host screen has no navigator header and no tab bar —
//    the chat header is drawn INSIDE the screen root, so the overlay covers it.
//    ScreenOverlay fills the screen's content box, not the window: render this
//    sheet under navigator chrome and the dim stops at that chrome's edge.
//
//  • The dial is NOTCHED, matching the comp: a drag picks the nearest of four
//    stops and the thumb springs to it. Four discrete values don't want a free
//    thumb, and the escalation still fires live as the finger crosses a stop.
//
//  • CSS `transition: … .45s` on a colour becomes a stack of four skin layers
//    cross-faded by opacity (`<Fade>`), because a gradient's colours can't be
//    interpolated in a RN style. Solid colours (card border, level name) use
//    interpolateColor off the same progress value and need no extra layers.
//
//  • Nothing relies on `overflow: hidden` clipping an absolute child — it does
//    not clip on iOS Fabric. Every glow is drawn inside its own bounds (the
//    floor glow is an ellipse whose lower half simply isn't painted).
//
//  • All repeat loops are cancelled when the sheet is closed, when Reduce
//    Motion is on, and for every flame/ember above the current level.

import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    type AccessibilityActionEvent,
    Keyboard,
    type LayoutChangeEvent,
    PanResponder,
    StyleSheet,
    View,
    type ViewStyle,
} from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    Extrapolation,
    interpolate,
    interpolateColor,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import Svg, {
    Defs,
    Ellipse,
    Path,
    RadialGradient,
    Stop,
    LinearGradient as SvgLinearGradient,
} from 'react-native-svg';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import {
    DEFAULT_ROAST_LEVEL,
    ROAST_LEVEL_META,
    type RoastLevel,
} from '../lib/roastMode';
import { SOLON_CHARACTER_ROAST_LABEL, type SolonCharacter } from '../lib/solonCharacter';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { SolonCharacterStrip } from './SolonCharacterPicker';
import { Text } from './Text';
import { MAX_FONT_SCALE } from './fontScaleCap';

export interface RoastHeatSheetProps {
    visible: boolean;
    /** Pre-set slider position (last-used level). */
    initialLevel?: RoastLevel;
    /**
     * Who does the roasting. Presentational like the rest of this sheet — the
     * parent owns the value and is the one that writes it (the write has to
     * land BEFORE the roast fires, since the server reads the column).
     */
    character: SolonCharacter;
    onCharacterChange: (next: SolonCharacter) => void;
    /** User committed — fire the roast at this level. */
    onConfirm: (level: RoastLevel) => void;
    /** Backdrop, "Not today", or hardware back. */
    onDismiss: () => void;
}

// ── Geometry ────────────────────────────────────────────────────────────────
const LEVELS: RoastLevel[] = [1, 2, 3, 4];
const CARD_RADIUS = 20;
const CARD_PAD = 20;
const STAGE_H = 132;
const STAGE_BOTTOM = 12;
const TRACK_H = 10;
const ROW_H = 38;
const THUMB = 34;
const SPRING = { damping: 15, stiffness: 190, mass: 0.6 } as const;
const SKIN_FADE = 450; // mirrors the comp's `transition: … .45s ease`

/** Where each stop sits along the track, 0–1. */
const LEVEL_P: Record<RoastLevel, number> = { 1: 0, 2: 1 / 3, 3: 2 / 3, 4: 1 };

/** The comp's flame silhouette — sharper than the lucide glyph, and gradientable. */
const FLAME_D =
    'M12 0c1.2 6.4-2.4 8.6-5 12.2C4.9 15 4 17.4 4 20c0 6.1 3.6 12 8 12s8-5.9 8-12c0-3.1-1.2-5.6-3-7.8-.6 1.7-1.6 2.8-3 3.4C15 10.4 14.2 4.9 12 0z';

type GradStop = { offset: number; color: string; opacity?: number };

interface HeatSkin {
    /** Level name + active stop label. */
    color: string;
    /** Track fill, left → right. */
    fill: readonly [string, string, ...string[]];
    fillLoc?: readonly [number, number, ...number[]];
    /** Thumb sphere, radial from 34%/26%. */
    thumb: readonly GradStop[];
    /** Halo behind the thumb. */
    halo: readonly GradStop[];
    haloSize: number;
    haloPulse: boolean;
    /** Card chrome. */
    border: string;
    headerGlow: number;
    /** Pool of light under the fire. */
    floor: { color: string; opacity: number };
    /** Primary CTA. */
    cta: readonly [string, string, ...string[]];
    ctaLoc?: readonly [number, number, ...number[]];
    /** Flame body, bottom (white-hot) → tip. */
    flame: readonly GradStop[];
    /** Per-flame bloom. */
    glow: { color: string; opacity: number; spread: number };
    /** Tallest flame in the cluster, px. */
    base: number;
    embers: number;
    /** Ember ring around the card. */
    ring: boolean;
    /** Red light thrown onto the room behind the card. */
    room: number;
}

const SKINS: Record<RoastLevel, HeatSkin> = {
    1: {
        color: '#FCD34D',
        fill: ['#FBBF24', '#FCD34D'],
        thumb: [
            { offset: 0, color: '#FEF3C7' },
            { offset: 0.42, color: '#FCD34D' },
            { offset: 1, color: '#D97706' },
        ],
        halo: [
            { offset: 0, color: '#FCD34D', opacity: 0.3 },
            { offset: 0.68, color: '#FCD34D', opacity: 0 },
        ],
        haloSize: 62,
        haloPulse: false,
        border: 'rgba(249,115,22,0.16)',
        headerGlow: 0.1,
        floor: { color: '#FBBF24', opacity: 0.16 },
        cta: ['#FCD34D', '#F59E0B'],
        flame: [
            { offset: 0, color: '#FEF3C7' },
            { offset: 0.55, color: '#FCD34D' },
            { offset: 1, color: '#F59E0B' },
        ],
        glow: { color: '#FBBF24', opacity: 0.4, spread: 8 },
        base: 40,
        embers: 0,
        ring: false,
        room: 0,
    },
    2: {
        color: '#FBBF24',
        fill: ['#FCD34D', '#F59E0B'],
        thumb: [
            { offset: 0, color: '#FDE68A' },
            { offset: 0.44, color: '#F59E0B' },
            { offset: 1, color: '#B45309' },
        ],
        halo: [
            { offset: 0, color: '#F59E0B', opacity: 0.38 },
            { offset: 0.68, color: '#F59E0B', opacity: 0 },
        ],
        haloSize: 76,
        haloPulse: false,
        border: 'rgba(249,115,22,0.28)',
        headerGlow: 0.2,
        floor: { color: '#F59E0B', opacity: 0.22 },
        cta: ['#FBBF24', '#F59E0B'],
        flame: [
            { offset: 0, color: '#FEF3C7' },
            { offset: 0.5, color: '#FBBF24' },
            { offset: 1, color: '#F97316' },
        ],
        glow: { color: '#F59E0B', opacity: 0.5, spread: 11 },
        base: 52,
        embers: 3,
        ring: false,
        room: 0.16,
    },
    3: {
        color: '#F97316',
        fill: ['#FCD34D', '#F59E0B', '#F97316'],
        fillLoc: [0, 0.55, 1],
        thumb: [
            { offset: 0, color: '#FDE68A' },
            { offset: 0.46, color: '#F97316' },
            { offset: 1, color: '#9A3412' },
        ],
        halo: [
            { offset: 0, color: '#F97316', opacity: 0.46 },
            { offset: 0.7, color: '#F97316', opacity: 0 },
        ],
        haloSize: 92,
        haloPulse: true,
        border: 'rgba(249,115,22,0.42)',
        headerGlow: 0.34,
        floor: { color: '#F97316', opacity: 0.3 },
        cta: ['#F59E0B', '#F97316'],
        flame: [
            { offset: 0, color: '#FEF3C7' },
            { offset: 0.4, color: '#F59E0B' },
            { offset: 0.75, color: '#F97316' },
            { offset: 1, color: '#EF4444' },
        ],
        glow: { color: '#F97316', opacity: 0.62, spread: 14 },
        base: 66,
        embers: 5,
        ring: false,
        room: 0.5,
    },
    4: {
        color: '#EF4444',
        fill: ['#FCD34D', '#F59E0B', '#F97316', '#EF4444', '#B91C1C'],
        fillLoc: [0, 0.32, 0.6, 0.84, 1],
        thumb: [
            { offset: 0, color: '#FEF3C7' },
            { offset: 0.4, color: '#F97316' },
            { offset: 0.72, color: '#EF4444' },
            { offset: 1, color: '#7F1D1D' },
        ],
        halo: [
            { offset: 0, color: '#EF4444', opacity: 0.55 },
            { offset: 0.42, color: '#F97316', opacity: 0.22 },
            { offset: 0.72, color: '#B91C1C', opacity: 0 },
        ],
        haloSize: 112,
        haloPulse: true,
        border: 'rgba(249,115,22,0.60)',
        headerGlow: 0.5,
        floor: { color: '#EF4444', opacity: 0.36 },
        cta: ['#F97316', '#EF4444', '#B91C1C'],
        ctaLoc: [0, 0.62, 1],
        flame: [
            { offset: 0, color: '#FEF3C7' },
            { offset: 0.32, color: '#F59E0B' },
            { offset: 0.6, color: '#F97316' },
            { offset: 0.86, color: '#EF4444' },
            { offset: 1, color: '#B91C1C' },
        ],
        glow: { color: '#EF4444', opacity: 0.75, spread: 18 },
        base: 82,
        embers: 9,
        ring: true,
        room: 1,
    },
};

// ── Flame cluster geometry ──────────────────────────────────────────────────
// Flames are laid out left→right like the comp, but each one keeps a STABLE
// slot id across levels so escalating never remounts a burning flame (it just
// grows and slides). Slot 0 is the centre; 1/2 are the inner pair; 3/4 outer.
const FLAME_COUNT: Record<RoastLevel, number> = { 1: 1, 2: 2, 3: 3, 4: 5 };
const SLOT_ORDER: Record<number, number[]> = {
    1: [0],
    2: [1, 2],
    3: [1, 0, 2],
    5: [3, 1, 0, 2, 4],
};
const FLAME_SLOTS = 5;

interface FlamePose { x: number; w: number; h: number }

/** Per level: where each slot sits and how tall it burns (null = unlit). */
const FLAME_LAYOUT: Record<RoastLevel, (FlamePose | null)[]> = (() => {
    const out = {} as Record<RoastLevel, (FlamePose | null)[]>;
    for (const level of LEVELS) {
        const n = FLAME_COUNT[level];
        const base = SKINS[level].base;
        const gap = n > 3 ? 3 : 7;
        const mid = (n - 1) / 2;
        const sized = Array.from({ length: n }, (_, i) => {
            const d = mid === 0 ? 0 : Math.abs(i - mid) / mid;
            const h = Math.round(base * (1 - d * 0.4));
            return { h, w: Math.round(h * 0.62) };
        });
        const total = sized.reduce((s, it) => s + it.w, 0) + gap * (n - 1);
        const poses: (FlamePose | null)[] = Array(FLAME_SLOTS).fill(null);
        let cursor = -total / 2;
        sized.forEach((it, i) => {
            poses[SLOT_ORDER[n][i]] = { x: cursor + it.w / 2, w: it.w, h: it.h };
            cursor += it.w + gap;
        });
        out[level] = poses;
    }
    return out;
})();

/** Biggest each slot ever gets — the sprite is drawn at that size and scaled DOWN. */
const FLAME_MAX: FlamePose[] = Array.from({ length: FLAME_SLOTS }, (_, slot) => {
    let w = 1;
    let h = 1;
    for (const level of LEVELS) {
        const pose = FLAME_LAYOUT[level][slot];
        if (pose) { w = Math.max(w, pose.w); h = Math.max(h, pose.h); }
    }
    return { x: 0, w, h };
});

/** Flicker keyframes, straight off the comp's `rh-flick`. */
const FLICK_T = [0, 0.2, 0.45, 0.7, 1];
const FLICK_Y = [0, -2, 1, -1.5, 0];
const FLICK_SY = [1, 1.09, 0.93, 1.05, 1];
const FLICK_SX = [1, 0.94, 1.06, 0.97, 1];

const EMBER_SLOTS = 9;
/** Label alignment under the track — outer labels hug the end stops. */
const STOP_ALIGN: ('left' | 'center' | 'right')[] = ['left', 'center', 'center', 'right'];

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
function progressToLevel(p: number): RoastLevel {
    return LEVELS[Math.round(clamp01(p) * 3)] ?? DEFAULT_ROAST_LEVEL;
}
function stepLevel(level: RoastLevel, delta: 1 | -1): RoastLevel {
    const next = level + delta;
    return (next >= 1 && next <= 4 ? next : level) as RoastLevel;
}

// ── Skin cross-fade ─────────────────────────────────────────────────────────
/** One layer of a stacked skin. Opacity is the only thing that moves. */
function Fade({
    active,
    style,
    children,
}: {
    active: boolean;
    style?: ViewStyle | ViewStyle[];
    children: React.ReactNode;
}) {
    const o = useSharedValue(active ? 1 : 0);
    useEffect(() => {
        o.value = withTiming(active ? 1 : 0, { duration: SKIN_FADE });
    }, [active, o]);
    const s = useAnimatedStyle(() => ({ opacity: o.value }));
    return (
        <Animated.View pointerEvents="none" style={[style, s]}>
            {children}
        </Animated.View>
    );
}

// ── One flame sprite ────────────────────────────────────────────────────────
// Drawn at its largest size and scaled down, so it never upsamples. Bottom-
// anchored via transformOrigin so both the level scale and the flicker squash
// pivot on the floor, the way real fire does.
function FlameSprite({
    slot,
    level,
    active,
    animate,
}: {
    slot: number;
    level: RoastLevel;
    active: boolean;
    animate: boolean;
}) {
    const max = FLAME_MAX[slot];
    const pose = FLAME_LAYOUT[level][slot];
    const lit = active && pose !== null;
    const skin = SKINS[level];

    const t = useSharedValue(0);
    const show = useSharedValue(0);
    const x = useSharedValue(pose?.x ?? 0);
    const scale = useSharedValue(pose ? pose.h / max.h : 0.4);

    useEffect(() => {
        show.value = withTiming(lit ? 1 : 0, { duration: 220 });
        if (pose) {
            x.value = withSpring(pose.x, SPRING);
            scale.value = withSpring(pose.h / max.h, SPRING);
        }
    }, [lit, pose, max.h, show, x, scale]);

    useEffect(() => {
        cancelAnimation(t);
        if (!lit || !animate) {
            t.value = withTiming(0, { duration: 160 });
            return;
        }
        // Per-slot duration skew desynchronises the cluster without a withDelay
        // chain (which would restart out of phase on every level change).
        t.value = 0;
        t.value = withRepeat(
            withTiming(1, { duration: (1500 + slot * 230), easing: Easing.linear }),
            -1,
            false,
        );
        return () => cancelAnimation(t);
    }, [lit, animate, slot, t]);

    const style = useAnimatedStyle(() => ({
        opacity: show.value,
        transform: [
            { translateX: x.value },
            { scale: scale.value * (0.6 + 0.4 * show.value) },
            { translateY: interpolate(t.value, FLICK_T, FLICK_Y) },
            { scaleY: interpolate(t.value, FLICK_T, FLICK_SY) },
            { scaleX: interpolate(t.value, FLICK_T, FLICK_SX) },
        ],
    }));

    const gid = `rh-flame-${slot}-${level}`;
    const glowId = `rh-glow-${slot}-${level}`;
    // Kept close to the silhouette: the comp uses a tight `drop-shadow` blur,
    // and five overlapping wide blooms read as smoke rather than fire.
    const glowW = max.w + skin.glow.spread * 2.2;
    const glowH = max.h + skin.glow.spread * 1.1;

    return (
        <Animated.View
            pointerEvents="none"
            style={[styles.flame, { width: max.w, height: max.h }, style]}
        >
            <Svg
                width={glowW}
                height={glowH}
                style={{ position: 'absolute', left: (max.w - glowW) / 2, top: (max.h - glowH) / 2 }}
            >
                <Defs>
                    <RadialGradient id={glowId} cx="50%" cy="50%" rx="50%" ry="50%">
                        <Stop offset="0" stopColor={skin.glow.color} stopOpacity={skin.glow.opacity * 0.8} />
                        <Stop offset="0.5" stopColor={skin.glow.color} stopOpacity={skin.glow.opacity * 0.24} />
                        <Stop offset="1" stopColor={skin.glow.color} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Ellipse cx={glowW / 2} cy={glowH / 2} rx={glowW / 2} ry={glowH / 2} fill={`url(#${glowId})`} />
            </Svg>
            <Svg width={max.w} height={max.h} viewBox="0 0 24 32">
                <Defs>
                    {/* y1=1 → y2=0: offset 0 is the white-hot base, 1 is the tip. */}
                    <SvgLinearGradient id={gid} x1="0" y1="1" x2="0" y2="0">
                        {skin.flame.map((s, i) => (
                            <Stop key={i} offset={s.offset} stopColor={s.color} />
                        ))}
                    </SvgLinearGradient>
                </Defs>
                <Path d={FLAME_D} fill={`url(#${gid})`} />
                <Path
                    d={FLAME_D}
                    fill="#FFFBEB"
                    opacity={0.55}
                    transform="translate(12,32) scale(0.46) translate(-12,-32)"
                />
            </Svg>
        </Animated.View>
    );
}

// ── One rising ember ────────────────────────────────────────────────────────
function Ember({
    index,
    level,
    active,
    animate,
}: {
    index: number;
    level: RoastLevel;
    active: boolean;
    animate: boolean;
}) {
    const skin = SKINS[level];
    const lit = active && index < skin.embers;
    const t = useSharedValue(0);

    useEffect(() => {
        cancelAnimation(t);
        if (!lit || !animate) {
            t.value = 0;
            return;
        }
        // Stagger by starting each ember partway through its own cycle.
        t.value = (index * 0.37) % 1;
        t.value = withRepeat(
            withTiming(1 + ((index * 0.37) % 1), {
                duration: (2100 + (index % 4) * 450),
                easing: Easing.linear,
            }),
            -1,
            false,
        );
        return () => cancelAnimation(t);
    }, [lit, animate, index, t]);

    const style = useAnimatedStyle(() => {
        const f = t.value % 1;
        return {
            opacity: lit && animate
                ? interpolate(f, [0, 0.18, 1], [0, 0.95, 0], Extrapolation.CLAMP)
                : 0,
            transform: [
                { translateY: -f * 64 },
                { scale: interpolate(f, [0, 1], [0.5, 0.15], Extrapolation.CLAMP) },
            ],
        };
    });

    const size = index % 3 === 0 ? 3 : 2;
    return (
        <Animated.View
            pointerEvents="none"
            style={[
                styles.ember,
                {
                    left: -40 + ((index * 37) % 76),
                    width: size,
                    height: size,
                    borderRadius: size,
                    backgroundColor: index % 2 ? '#FBBF24' : '#F97316',
                },
                style,
            ]}
        />
    );
}

// ── Radial glow helpers ─────────────────────────────────────────────────────
function RadialBlob({
    id,
    width,
    height,
    stops,
    style,
}: {
    id: string;
    width: number;
    height: number;
    stops: readonly GradStop[];
    style?: ViewStyle;
}) {
    return (
        <Svg width={width} height={height} style={style} pointerEvents="none">
            <Defs>
                <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
                    {stops.map((s, i) => (
                        <Stop key={i} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity ?? 1} />
                    ))}
                </RadialGradient>
            </Defs>
            <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill={`url(#${id})`} />
        </Svg>
    );
}

/**
 * The bottom-anchored wrap, as its own child so it can read the overlay-space
 * insets. `useScreenOverlaySafeInsets` only sees the overlay's frame from
 * INSIDE it; called up in the sheet body it would fall back to raw window
 * insets and double-pad the moment the screen's KeyboardAvoidingView pads for
 * a keyboard.
 */
function SheetWrap({ children }: { children: React.ReactNode }): React.JSX.Element {
    const insets = useScreenOverlaySafeInsets();
    return (
        <View
            style={[styles.wrap, { paddingBottom: insets.bottom + 22 }]}
            pointerEvents="box-none"
        >
            {children}
        </View>
    );
}

// ── The sheet ───────────────────────────────────────────────────────────────
export function RoastHeatSheet({
    visible,
    initialLevel = DEFAULT_ROAST_LEVEL,
    character,
    onCharacterChange,
    onConfirm,
    onDismiss,
}: RoastHeatSheetProps): React.JSX.Element {
    const memoLanguage = useUiLanguage();
    const [level, setLevel] = useState<RoastLevel>(initialLevel);
    const [reduceMotion, setReduceMotion] = useState(false);

    const progress = useSharedValue(LEVEL_P[initialLevel]);
    const trackW = useSharedValue(0);
    const dragging = useSharedValue(0);
    const halo = useSharedValue(0);    // level 3–4 halo breathing
    const ring = useSharedValue(0);    // level 4 ember ring
    const labelIn = useSharedValue(1); // name/tagline swap

    // Mirrors so the PanResponder (created once) never goes stale.
    const trackWRef = useRef(0);
    const grantP = useRef(0);
    const levelRef = useRef<RoastLevel>(initialLevel);
    levelRef.current = level;

    const animate = !reduceMotion;
    const meta = ROAST_LEVEL_META[level];
    const skin = SKINS[level];

    // Reduce Motion — same idiom as app/(tabs)/index.tsx.
    useEffect(() => {
        let cancelled = false;
        AccessibilityInfo.isReduceMotionEnabled()
            .then((v) => { if (!cancelled) setReduceMotion(v); })
            .catch(() => undefined);
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) =>
            setReduceMotion(v),
        );
        return () => { cancelled = true; sub.remove(); };
    }, []);

    // Open with the keyboard down. An in-tree overlay is laid out inside the
    // host screen's KeyboardAvoidingView, so a raised keyboard shrinks the box
    // this sheet is measured against and a card this tall gets pushed off the
    // top — the native Modal sat over the whole window and never shrank. The
    // chat's chip list uses keyboardShouldPersistTaps, so tapping "Roast my
    // spending" with the composer focused does NOT close the keyboard.
    //
    // This effect keeps the sheet correct on its own, but it runs AFTER the
    // first commit, so it cannot win the race by itself: the caller dismisses
    // first (app/assistant/[id].tsx) to give the retraction a head start. Even
    // then the KAV animates its padding back over the keyboard's own ~250ms
    // curve, so opening straight from a focused composer can still show a
    // frame or two measured against the shrunken box. The structural fix is to
    // mount this sheet OUTSIDE the root KeyboardAvoidingView, which is a change
    // to the host screen and to every other overlay it holds.
    useEffect(() => {
        if (visible) Keyboard.dismiss();
    }, [visible]);

    // No reopen-reset effect: callers mount this sheet conditionally, so every
    // open gets a fresh instance seeded from initialLevel (useState above).
    // An always-mounted copy would leak level/dragging state across opens.

    // Notched thumb: the stop owns the position, so a single effect drives it.
    useEffect(() => {
        progress.value = withSpring(LEVEL_P[level], SPRING);
    }, [level, progress]);

    // Halo breathing + ember ring. Both are cancelled outright when closed,
    // under Reduce Motion, and at levels that don't use them — nothing loops
    // that the current level doesn't actually show.
    useEffect(() => {
        cancelAnimation(halo);
        cancelAnimation(ring);
        if (!visible || !animate) {
            halo.value = withTiming(0, { duration: 200 });
            ring.value = withTiming(0, { duration: 200 });
            return;
        }
        halo.value = skin.haloPulse
            ? withRepeat(
                withTiming(1, { duration: level === 4 ? 550 : 950, easing: Easing.inOut(Easing.quad) }),
                -1,
                true,
            )
            : withTiming(0, { duration: 200 });
        ring.value = skin.ring
            ? withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.quad) }), -1, true)
            : withTiming(0, { duration: 200 });
        return () => {
            cancelAnimation(halo);
            cancelAnimation(ring);
        };
    }, [visible, animate, level, skin.haloPulse, skin.ring, halo, ring]);

    // Quick fade/rise as the name and tagline swap under the snapping thumb.
    useEffect(() => {
        labelIn.value = 0;
        labelIn.value = withTiming(1, { duration: 190, easing: Easing.out(Easing.quad) });
    }, [level, labelIn]);

    const commitLevel = useCallback((next: RoastLevel) => {
        if (next === levelRef.current) return;
        levelRef.current = next;
        setLevel(next);
        Haptics.impactAsync(
            next === 4 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
        ).catch(() => undefined);
    }, []);

    // PanResponder is created once, so its callbacks reach the latest commit
    // closure through a ref rather than capturing the first render's copy.
    const commitLevelRef = useRef(commitLevel);
    commitLevelRef.current = commitLevel;

    const pan = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            // Don't hand the drag back to an ancestor mid-slide.
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: (evt) => {
                const w = trackWRef.current;
                if (w <= 0) return;
                const p = clamp01(evt.nativeEvent.locationX / w);
                grantP.current = p;
                dragging.value = withSpring(1, SPRING);
                commitLevelRef.current(progressToLevel(p));
            },
            onPanResponderMove: (_evt, gesture) => {
                const w = trackWRef.current;
                if (w <= 0) return;
                // Live escalation: crossing a stop lights the next flames now,
                // not on release. At most three re-renders per drag.
                commitLevelRef.current(progressToLevel(clamp01(grantP.current + gesture.dx / w)));
            },
            onPanResponderRelease: () => { dragging.value = withSpring(0, SPRING); },
            onPanResponderTerminate: () => { dragging.value = withSpring(0, SPRING); },
        }),
    ).current;

    const handleTrackLayout = useCallback(
        (e: LayoutChangeEvent) => {
            const w = Math.max(0, e.nativeEvent.layout.width);
            trackWRef.current = w;
            trackW.value = w;
        },
        [trackW],
    );

    const handleA11yAction = useCallback(
        (e: AccessibilityActionEvent) => {
            const name = e.nativeEvent.actionName;
            if (name === 'increment') commitLevel(stepLevel(levelRef.current, 1));
            else if (name === 'decrement') commitLevel(stepLevel(levelRef.current, -1));
        },
        [commitLevel],
    );

    // ── Animated styles ──
    const cardStyle = useAnimatedStyle(() => ({
        borderColor: interpolateColor(
            progress.value,
            [0, 1 / 3, 2 / 3, 1],
            [SKINS[1].border, SKINS[2].border, SKINS[3].border, SKINS[4].border],
        ),
    }));

    const roomStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            progress.value,
            [0, 1 / 3, 2 / 3, 1],
            [SKINS[1].room, SKINS[2].room, SKINS[3].room, SKINS[4].room],
            Extrapolation.CLAMP,
        ),
    }));

    const headerGlowStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            progress.value,
            [0, 1 / 3, 2 / 3, 1],
            [SKINS[1].headerGlow, SKINS[2].headerGlow, SKINS[3].headerGlow, SKINS[4].headerGlow],
            Extrapolation.CLAMP,
        ),
    }));

    const nameStyle = useAnimatedStyle(() => ({
        opacity: labelIn.value,
        transform: [{ translateY: (1 - labelIn.value) * 7 }],
        color: interpolateColor(
            progress.value,
            [0, 1 / 3, 2 / 3, 1],
            [SKINS[1].color, SKINS[2].color, SKINS[3].color, SKINS[4].color],
        ),
    }));

    const taglineStyle = useAnimatedStyle(() => ({
        opacity: labelIn.value,
        transform: [{ translateY: (1 - labelIn.value) * 7 }],
    }));

    const fillStyle = useAnimatedStyle(() => ({
        width: progress.value * trackW.value + TRACK_H,
    }));

    const thumbTravelStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: progress.value * trackW.value - THUMB / 2 }],
    }));

    const thumbStyle = useAnimatedStyle(() => ({
        transform: [{ scale: 1 + dragging.value * 0.12 }],
    }));

    const haloStyle = useAnimatedStyle(() => ({
        opacity: 0.6 + halo.value * 0.4 + dragging.value * 0.12,
        transform: [{ scale: 1 + halo.value * 0.14 }],
    }));

    const ringStyle = useAnimatedStyle(() => ({ opacity: 0.5 + ring.value * 0.5 }));

    const a11yValueText = useMemo(
        () => `${translateUiString(meta.label, memoLanguage)} — ${translateUiString(meta.tagline, memoLanguage)}`,
        [meta.label, meta.tagline, memoLanguage],
    );

    return (
        <ScreenOverlay
            visible={visible}
            onRequestClose={onDismiss}
            animationType="fade"
            testID="roast-heat-sheet"
        >
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Close"
                testID="roast-heat-backdrop"
            />

            {/* Red light thrown onto the room as the heat climbs. */}
            <Animated.View pointerEvents="none" style={[styles.room, roomStyle]}>
                <RadialBlob
                    id="rh-room"
                    width={520}
                    height={320}
                    stops={[
                        { offset: 0, color: '#B91C1C', opacity: 0.22 },
                        { offset: 0.7, color: '#B91C1C', opacity: 0 },
                    ]}
                />
            </Animated.View>

            <SheetWrap>
                <Animated.View style={[styles.card, cardStyle]}>
                    <LinearGradient
                        colors={['#3b1206', '#1c0a05', '#0a0a0a']}
                        locations={[0, 0.46, 1]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.header}
                    >
                        <Animated.View pointerEvents="none" style={[styles.headerGlow, headerGlowStyle]}>
                            <Svg width="100%" height="100%">
                                <Defs>
                                    <RadialGradient id="rh-header" cx="22%" cy="100%" rx="85%" ry="150%">
                                        <Stop offset="0" stopColor="#EF4444" stopOpacity={0.9} />
                                        <Stop offset="0.38" stopColor="#B91C1C" stopOpacity={0.35} />
                                        <Stop offset="0.7" stopColor="#B91C1C" stopOpacity={0} />
                                    </RadialGradient>
                                </Defs>
                                <Ellipse cx="22%" cy="100%" rx="85%" ry="150%" fill="url(#rh-header)" />
                            </Svg>
                        </Animated.View>
                        <View style={styles.headerRow}>
                            <View style={styles.badge}>
                                <Svg width={19} height={23} viewBox="0 0 24 32">
                                    <Path d={FLAME_D} fill="#F97316" />
                                </Svg>
                            </View>
                            <Text style={styles.title}>How hot should the roast be?</Text>
                        </View>
                    </LinearGradient>

                    {/* Fire stage — the fire is the feature, so it gets its own room. */}
                    <View style={styles.stage}>
                        <View pointerEvents="none" style={styles.floorGlow}>
                            {LEVELS.map((lvl) => (
                                <Fade key={lvl} active={lvl === level} style={styles.floorLayer}>
                                    <Svg width={280} height={74}>
                                        <Defs>
                                            <RadialGradient id={`rh-floor-${lvl}`} cx="50%" cy="100%" rx="50%" ry="81%">
                                                <Stop offset="0" stopColor={SKINS[lvl].floor.color} stopOpacity={SKINS[lvl].floor.opacity} />
                                                <Stop offset="0.7" stopColor={SKINS[lvl].floor.color} stopOpacity={0} />
                                            </RadialGradient>
                                        </Defs>
                                        <Ellipse cx={140} cy={74} rx={140} ry={60} fill={`url(#rh-floor-${lvl})`} />
                                    </Svg>
                                </Fade>
                            ))}
                        </View>
                        <View pointerEvents="none" style={styles.emberField}>
                            {Array.from({ length: EMBER_SLOTS }, (_, i) => (
                                <Ember key={i} index={i} level={level} active={visible} animate={animate} />
                            ))}
                        </View>
                        <View pointerEvents="none" style={styles.cluster}>
                            {Array.from({ length: FLAME_SLOTS }, (_, i) => (
                                <FlameSprite key={i} slot={i} level={level} active={visible} animate={animate} />
                            ))}
                        </View>
                    </View>

                    <View style={styles.labelBlock}>
                        <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.levelName, nameStyle]}>
                            {translateUiString(meta.label)}
                        </Animated.Text>
                        <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.levelTagline, taglineStyle]}>
                            {translateUiString(meta.tagline)}
                        </Animated.Text>
                    </View>

                    {/* Who's holding the flamethrower. Compact cards: this sheet
                        already runs tall on a 5.4" phone and the strip must not
                        push the CTA under the home indicator. */}
                    <View style={styles.characterSection}>
                        <Text style={styles.characterLabel}>{SOLON_CHARACTER_ROAST_LABEL}</Text>
                        <SolonCharacterStrip value={character} onChange={onCharacterChange} compact />
                    </View>

                    <View style={styles.sliderSection}>
                        <View
                            style={styles.trackRow}
                            accessible
                            accessibilityRole="adjustable"
                            accessibilityLabel={translateUiString('Roast intensity')}
                            accessibilityHint={translateUiString('Swipe up or down to change how hard Atlas roasts you')}
                            accessibilityValue={{ min: 1, max: 4, now: level, text: a11yValueText }}
                            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                            onAccessibilityAction={handleA11yAction}
                            {...pan.panHandlers}
                        >
                            <View style={styles.track} onLayout={handleTrackLayout} pointerEvents="none">
                                <Animated.View style={[styles.fill, fillStyle]}>
                                    {LEVELS.map((lvl) => (
                                        <Fade key={lvl} active={lvl === level} style={styles.fillLayer}>
                                            <LinearGradient
                                                colors={SKINS[lvl].fill}
                                                locations={SKINS[lvl].fillLoc}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 0 }}
                                                style={StyleSheet.absoluteFill}
                                            />
                                        </Fade>
                                    ))}
                                </Animated.View>
                                {[0, 1, 2, 3].map((i) => (
                                    <View
                                        key={i}
                                        style={[
                                            styles.tick,
                                            i === 0
                                                ? { left: 0 }
                                                : i === 3
                                                    ? { right: 0 }
                                                    : { left: `${i * 33.33}%`, marginLeft: -1.5 },
                                        ]}
                                    />
                                ))}
                            </View>

                            {/* One translateX carries the halo and the thumb. */}
                            <Animated.View pointerEvents="none" style={[styles.thumbTravel, thumbTravelStyle]}>
                                <Animated.View style={[styles.haloWrap, haloStyle]}>
                                    {LEVELS.map((lvl) => (
                                        <Fade key={lvl} active={lvl === level} style={styles.haloLayer}>
                                            <RadialBlob
                                                id={`rh-halo-${lvl}`}
                                                width={SKINS[lvl].haloSize}
                                                height={SKINS[lvl].haloSize}
                                                stops={SKINS[lvl].halo}
                                            />
                                        </Fade>
                                    ))}
                                </Animated.View>
                                <Animated.View style={[styles.thumb, thumbStyle]}>
                                    {LEVELS.map((lvl) => (
                                        <Fade key={lvl} active={lvl === level} style={styles.thumbLayer}>
                                            <Svg width={THUMB} height={THUMB}>
                                                <Defs>
                                                    <RadialGradient id={`rh-thumb-${lvl}`} cx="34%" cy="26%" rx="72%" ry="72%">
                                                        {SKINS[lvl].thumb.map((s, i) => (
                                                            <Stop key={i} offset={s.offset} stopColor={s.color} />
                                                        ))}
                                                    </RadialGradient>
                                                </Defs>
                                                <Ellipse
                                                    cx={THUMB / 2}
                                                    cy={THUMB / 2}
                                                    rx={THUMB / 2}
                                                    ry={THUMB / 2}
                                                    fill={`url(#rh-thumb-${lvl})`}
                                                />
                                            </Svg>
                                        </Fade>
                                    ))}
                                    <Svg width={15} height={19} viewBox="0 0 24 32">
                                        <Path d={FLAME_D} fill="#0B1220" />
                                    </Svg>
                                </Animated.View>
                            </Animated.View>
                        </View>

                        <View style={styles.stopsRow}>
                            {LEVELS.map((lvl, i) => (
                                <Pressable
                                    key={lvl}
                                    style={styles.stop}
                                    testID={`roast-heat-stop-${lvl}`}
                                    onPress={() => commitLevel(lvl)}
                                    accessibilityRole="button"
                                    accessibilityLabel={fillTokens(
                                        translateUiString('Set roast level to {level}'),
                                        { '{level}': translateUiString(ROAST_LEVEL_META[lvl].label) },
                                    )}
                                >
                                    <Text
                                        style={[
                                            styles.stopText,
                                            { textAlign: STOP_ALIGN[i] },
                                            lvl === level && { color: SKINS[lvl].color },
                                        ]}
                                        numberOfLines={1}
                                    >
                                        {ROAST_LEVEL_META[lvl].label}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    <View style={styles.actions}>
                        <Pressable
                            onPress={() => onConfirm(level)}
                            accessibilityRole="button"
                            accessibilityLabel={meta.cta}
                            style={styles.primaryBtn}
                            testID="roast-heat-confirm"
                        >
                            {LEVELS.map((lvl) => (
                                <Fade key={lvl} active={lvl === level} style={styles.ctaLayer}>
                                    <LinearGradient
                                        colors={SKINS[lvl].cta}
                                        locations={SKINS[lvl].ctaLoc}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={StyleSheet.absoluteFill}
                                    />
                                </Fade>
                            ))}
                            <Text style={styles.primaryText}>{meta.cta}</Text>
                        </Pressable>
                        <Pressable
                            style={styles.secondaryBtn}
                            onPress={onDismiss}
                            accessibilityRole="button"
                            accessibilityLabel="Not today"
                            testID="roast-heat-dismiss"
                        >
                            <Text style={styles.secondaryText}>Not today</Text>
                        </Pressable>
                    </View>

                    {/* Ember ring — absolute, but its bounds match the card and it
                        carries its own radius, so it needs no clipping. */}
                    <Fade active={skin.ring} style={styles.emberRingWrap}>
                        <Animated.View style={[styles.emberRing, ringStyle]} />
                    </Fade>
                </Animated.View>
            </SheetWrap>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.7)',
    },
    room: {
        position: 'absolute',
        left: '50%',
        bottom: -60,
        width: 520,
        height: 320,
        marginLeft: -260,
    },
    wrap: {
        flex: 1,
        justifyContent: 'flex-end',
        paddingHorizontal: 20,
    },
    card: {
        backgroundColor: '#0a0a0a',
        borderRadius: CARD_RADIUS,
        borderWidth: 1,
        borderColor: 'rgba(249,115,22,0.28)',
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.65,
        shadowRadius: 30,
        shadowOffset: { width: 0, height: 24 },
        elevation: 24,
    },
    header: {
        padding: CARD_PAD,
        paddingBottom: 18,
    },
    headerGlow: {
        ...StyleSheet.absoluteFillObject,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
    },
    badge: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(249,115,22,0.14)',
    },
    title: {
        flex: 1,
        fontSize: 20,
        lineHeight: 26,
        color: '#F9FAFB',
        fontFamily: 'Inter_800ExtraBold',
    },
    stage: {
        height: STAGE_H,
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    floorGlow: {
        position: 'absolute',
        bottom: 0,
        width: 280,
        height: 74,
        alignItems: 'center',
        justifyContent: 'center',
    },
    floorLayer: {
        position: 'absolute',
        bottom: 0,
    },
    emberField: {
        position: 'absolute',
        bottom: 8,
        width: 1,
        height: 1,
    },
    ember: {
        position: 'absolute',
        bottom: 0,
    },
    cluster: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: STAGE_BOTTOM,
        height: 90,
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    flame: {
        position: 'absolute',
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'flex-end',
        // RN wants all three axes — a 2-value origin throws at render time.
        transformOrigin: ['50%', '100%', 0],
    },
    labelBlock: {
        paddingHorizontal: CARD_PAD,
        gap: 5,
    },
    levelName: {
        fontSize: 22,
        lineHeight: 27,
        letterSpacing: -0.3,
        fontFamily: 'Inter_800ExtraBold',
    },
    levelTagline: {
        fontSize: 13,
        lineHeight: 19,
        minHeight: 38,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    // The strip scrolls edge to edge, so only the label is inset — the cards
    // carry their own CARD_PAD gutter inside the scroller's contentContainer.
    characterSection: {
        paddingTop: 16,
    },
    characterLabel: {
        paddingHorizontal: CARD_PAD,
        marginBottom: 8,
        fontSize: 11,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: '#6B7280',
        fontFamily: 'Inter_700Bold',
    },
    sliderSection: {
        paddingHorizontal: CARD_PAD,
        paddingTop: 16,
        paddingBottom: 4,
    },
    trackRow: {
        height: ROW_H,
        justifyContent: 'center',
    },
    track: {
        height: TRACK_H,
        borderRadius: TRACK_H,
        backgroundColor: 'rgba(255,255,255,0.055)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.045)',
        justifyContent: 'center',
    },
    fill: {
        position: 'absolute',
        left: -1,
        top: -1,
        height: TRACK_H,
        borderRadius: TRACK_H,
        overflow: 'hidden',
    },
    fillLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    tick: {
        position: 'absolute',
        top: '50%',
        marginTop: -1.5,
        width: 3,
        height: 3,
        borderRadius: 2,
        backgroundColor: 'rgba(255,255,255,0.22)',
    },
    thumbTravel: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: THUMB,
        alignItems: 'center',
        justifyContent: 'center',
    },
    haloWrap: {
        position: 'absolute',
        alignItems: 'center',
        justifyContent: 'center',
    },
    haloLayer: {
        position: 'absolute',
        alignItems: 'center',
        justifyContent: 'center',
    },
    thumb: {
        width: THUMB,
        height: THUMB,
        borderRadius: THUMB / 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    thumbLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    stopsRow: {
        flexDirection: 'row',
        marginTop: 2,
    },
    stop: {
        flex: 1,
        paddingVertical: 6,
    },
    stopText: {
        fontSize: 11,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: '#4B5563',
        fontFamily: 'Inter_700Bold',
    },
    actions: {
        paddingHorizontal: CARD_PAD,
        paddingTop: 18,
        paddingBottom: 18,
        gap: 4,
    },
    primaryBtn: {
        height: 52,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        backgroundColor: '#F97316',
    },
    ctaLayer: {
        ...StyleSheet.absoluteFillObject,
    },
    primaryText: {
        color: '#0B1220',
        fontSize: 16,
        letterSpacing: -0.1,
        fontFamily: 'Inter_700Bold',
    },
    secondaryBtn: {
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
    },
    secondaryText: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    emberRingWrap: {
        ...StyleSheet.absoluteFillObject,
    },
    emberRing: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: CARD_RADIUS,
        borderWidth: 1,
        borderColor: '#F97316',
    },
});
