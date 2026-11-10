import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
// A point of light draws a ring, the ring tips back into an orbit, and a thick
// emerald coin spins in from deep in the screen and settles inside it. The 3D is
// faked in 2D on purpose (scaleX foreshortening + per-slice edge offsets, ring
// flattened with scaleY): a real perspective rotateX/Y next to any flat sibling
// gets sliced along a diagonal on iOS Fabric. One finite UI-thread clock drives
// the reveal; two looping clocks keep the orbit and the float alive afterwards.
// Reduced motion shows the settled frame and nothing loops.

import React, { useId } from 'react';
import { Image, Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    runOnJS,
    cancelAnimation,
    useAnimatedProps,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import {
    Activity,
    Camera,
    ClipboardList,
    Landmark,
    Mic,
    PhoneCall,
    Receipt,
    Sparkles,
    Timer,
    TrendingUp,
    type LucideIcon,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Accelerometer } from 'expo-sensors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import { hapticSuccess } from '../../lib/haptics';
import { SAMPLE_INTERVAL_MS as SHAKE_SAMPLE_INTERVAL_MS } from '../../lib/shakeDetector';
import type { ProWelcomePlan } from '../../lib/proWelcome';
import { accent, surface, text as textTokens } from '../../constants/designTokens';
import { getProFeatures } from '../../lib/proFeatures';
import { MAX_FONT_SCALE } from '../fontScaleCap';

/* ---------------------------------------------------------------- palette */

const BG = surface.screen;
const MINT = accent.light;
const EM = accent.base;
const EM_D = accent.deep;
const INK = textTokens.primary;
const MUTED = textTokens.secondary;
const SHEET_BG = surface.card;
const CTA_LABEL = accent.onAccent;
const PALE = '#A7F3D0';
const STAR = '#D1FAE5';
const EDGE_A = '#0B7A55';     // the coin's milled edge, two alternating shades
const EDGE_B = '#0D8F63';
const FACE_IN = '#0F1A2B';    // inner disc behind the avatar / initial

/* -------------------------------------------------------------- geometry */

const STAGE = 260;
const C = STAGE / 2;
const RING_R = 96;
const RING_CIRC = 2 * Math.PI * RING_R;
const TIP_SCALE = 1.14;
const TIP_FLAT = Math.cos((74 * Math.PI) / 180);   // ring tipped back 74°
const ORBIT_RX = RING_R * TIP_SCALE;
const ORBIT_RY = ORBIT_RX * TIP_FLAT;
const COIN = 150;
const AVATAR = 128;
const EDGE_SLICES = 10;
const EDGE_STEP = 1.3;        // px of depth per slice → ~13px thick coin
const RAYS = 560;
const RAY_COUNT = 16;
const DOT = 10;

/* -------------------------------------------------------------- timeline */

// ms on the master clock
const T_DRAW = 300, D_DRAW = 900;     // ring draws, a comet riding its tip
const T_IGNITE = 1200;                // ring closes: haptic, flash, burst, tip back
const D_TIP = 1100;
const T_COIN = 1150, D_COIN = 1300;   // coin spins in 1.5 turns
const T_SHEEN = 2250;
const T_HEAD = 1900, T_SUB = 2050, T_CTA = 2200, T_SEC = 2350;
const END = 3000;
// looping clocks start once the reveal has settled
const ORBIT_AT = 2100, ORBIT_MS = 5000;
const FLOAT_AT = 2450, FLOAT_MS = 6000;
const STARS_AT = 1700, STARS_MS = 3200;
const RAYS_MS = 60000;

/** Six stars at different depths, so a tilt moves them by different amounts. */
const STARS = [
    { x: 22, y: 40, s: 14, depth: 0.5, phase: 0 },
    { x: 226, y: 52, s: 18, depth: 0.3, phase: 0.12 },
    { x: 6, y: 160, s: 10, depth: 0.8, phase: 0.27 },
    { x: 240, y: 182, s: 12, depth: 0.4, phase: 0.4 },
    { x: 70, y: 236, s: 11, depth: 0.7, phase: 0.55 },
    { x: 186, y: 8, s: 9, depth: 0.6, phase: 0.7 },
];
const STAR_PATH = 'M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z';

function rayPath(i: number) {
    const r = RAYS / 2;
    const a0 = ((i * 360) / RAY_COUNT) * (Math.PI / 180);
    const a1 = a0 + 5 * (Math.PI / 180);
    return `M${r} ${r}L${r + r * Math.sin(a0)} ${r - r * Math.cos(a0)}L${r + r * Math.sin(a1)} ${r - r * Math.cos(a1)}Z`;
}
const RAY_PATHS = Array.from({ length: RAY_COUNT }, (_, i) => rayPath(i));

/* ------------------------------------------------- worklet easing helpers */

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eInOut(p: number) { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
function eExpo(p: number) { 'worklet'; return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); }
/** Cubic ease-out with a mild overshoot, so the ring settles rather than stops. */
function eBack(p: number) { 'worklet'; const c = 0.9; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }

/** The coin's turn in degrees: the spin-in, then a slow float, plus the phone's tilt. */
function coinAngle(tt: number, float: number, tiltX: number, reduced: boolean) {
    'worklet';
    if (reduced) return 0;
    const spin = lerp(-540, 0, eExpo(seg(tt, T_COIN, D_COIN)));
    const settle = seg(tt, FLOAT_AT, 600);
    return spin + Math.sin(float * Math.PI * 2) * 12 * settle + tiltX * 14;
}

/* ------------------------------------------------------------ sheet data */

// The source export shipped four invented features; per product direction the
// sheet is populated from the real Pro catalogue instead, which is explicitly
// ordered by perceived value.
const VISIBLE_FEATURES = getProFeatures();
const SHEET_FEATURES = VISIBLE_FEATURES.slice(0, 4);
const MORE_COUNT = VISIBLE_FEATURES.length - SHEET_FEATURES.length;

// Only the icons the top slice can currently use; anything else degrades to
// Sparkles rather than crashing on a missing export.
const ICONS: Record<string, LucideIcon> = {
    Timer, ClipboardList, Sparkles, Camera, Mic, PhoneCall, Landmark, Receipt, TrendingUp, Activity,
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Clocks = {
    t: SharedValue<number>;
    orbit: SharedValue<number>;
    float: SharedValue<number>;
    stars: SharedValue<number>;
    tiltX: SharedValue<number>;
    tiltY: SharedValue<number>;
    reduced: boolean;
};

/* ------------------------------------------------------------ sub-pieces */

/** The coin face: avatar → initial → "S". */
function CoinFace({ avatarUrl, initial }: { avatarUrl: string | null; initial: string | null }) {
    const [failed, setFailed] = React.useState(false);
    const showAvatar = !!avatarUrl && !failed;

    if (showAvatar) {
        return (
            <Image
                source={{ uri: avatarUrl as string }}
                style={styles.avatar}
                onError={() => setFailed(true)}
                accessibilityIgnoresInvertColors
            />
        );
    }
    return (
        <Text style={styles.coinGlyph} translate={false}>
            {initial ?? 'S'}
        </Text>
    );
}

/**
 * One half of the ring. The ring is drawn twice, clipped to its far (top) half
 * behind the coin and its near (bottom) half in front, so once it tips back the
 * coin sits inside the orbit rather than on top of it.
 */
function RingHalf({ clocks, half, gradId }: { clocks: Clocks; half: 'back' | 'front'; gradId: string }) {
    const { t, reduced } = clocks;
    const tipStyle = useAnimatedStyle(() => {
        const q = reduced ? 1 : eBack(seg(t.value, T_IGNITE, D_TIP));
        return { transform: [{ scale: lerp(1, TIP_SCALE, q) }, { scaleY: lerp(1, TIP_FLAT, q) }] };
    });
    const arcProps = useAnimatedProps(() => ({
        strokeDashoffset: reduced ? 0 : RING_CIRC * (1 - eInOut(seg(t.value, T_DRAW, D_DRAW))),
    }));
    return (
        <View style={[styles.ringClip, half === 'front' && styles.ringClipFront]}>
            <Animated.View style={[styles.ringBox, half === 'front' && styles.ringBoxFront, tipStyle]}>
                <View style={styles.ringTurn}>
                <Svg width={STAGE} height={STAGE}>
                    <Defs>
                        <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                            <Stop offset="0" stopColor={PALE} />
                            <Stop offset="0.5" stopColor={MINT} />
                            <Stop offset="1" stopColor={EM} />
                        </SvgLinearGradient>
                    </Defs>
                    <Circle cx={C} cy={C} r={RING_R} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={2} />
                    <AnimatedCircle
                        cx={C}
                        cy={C}
                        r={RING_R}
                        fill="none"
                        stroke={`url(#${gradId})`}
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeDasharray={`${RING_CIRC} ${RING_CIRC}`}
                        animatedProps={arcProps}
                    />
                </Svg>
                </View>
            </Animated.View>
        </View>
    );
}

/** The point of light that circles the tipped orbit; only visible on its own half. */
function OrbitDot({ clocks, half }: { clocks: Clocks; half: 'back' | 'front' }) {
    const { t, orbit, reduced } = clocks;
    const style = useAnimatedStyle(() => {
        const phi = reduced ? 0.6 * Math.PI * 2 : orbit.value * Math.PI * 2;
        const x = C + ORBIT_RX * Math.sin(phi);
        const y = C - ORBIT_RY * Math.cos(phi);
        // Cross-fade at the ends of the ellipse instead of popping between halves.
        const nearness = clamp(-Math.cos(phi) * 4 + 0.5, 0, 1);
        const side = half === 'front' ? nearness : 1 - nearness;
        const on = reduced ? 1 : seg(t.value, ORBIT_AT, 700);
        return { opacity: on * side, transform: [{ translateX: x - DOT / 2 }, { translateY: y - DOT / 2 }] };
    });
    return <Animated.View style={[styles.dot, style]} />;
}

/** The comet riding the stroke tip while the ring draws. */
function Comet({ clocks }: { clocks: Clocks }) {
    const { t, reduced } = clocks;
    const style = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0 };
        const a = eInOut(seg(t.value, T_DRAW, D_DRAW)) * Math.PI * 2;
        const life = seg(t.value, T_DRAW - 50, 1000);
        const opacity = life <= 0 || life >= 1 ? 0 : clamp(life / 0.08, 0, 1) * clamp((1 - life) / 0.12, 0, 1);
        return {
            opacity,
            transform: [
                { translateX: C + RING_R * Math.sin(a) - DOT / 2 },
                { translateY: C - RING_R * Math.cos(a) - DOT / 2 },
            ],
        };
    });
    return <Animated.View style={[styles.dot, style]} />;
}

/** One slice of the coin's edge, offset sideways by its depth as the coin turns. */
function EdgeSlice({ clocks, i }: { clocks: Clocks; i: number }) {
    const { t, float, tiltX, reduced } = clocks;
    const style = useAnimatedStyle(() => {
        const rad = (coinAngle(t.value, float.value, tiltX.value, reduced) * Math.PI) / 180;
        return {
            transform: [
                { translateX: -Math.sin(rad) * i * EDGE_STEP },
                { scaleX: Math.max(Math.abs(Math.cos(rad)), 0.02) },
            ],
        };
    });
    return <Animated.View style={[styles.edge, { backgroundColor: i % 2 ? EDGE_A : EDGE_B }, style]} />;
}

/** A coin face. The front shows on the near side of the turn, the back on the far side. */
function Face({ clocks, side, children }: { clocks: Clocks; side: 'front' | 'back'; children: React.ReactNode }) {
    const { t, float, tiltX, reduced } = clocks;
    const style = useAnimatedStyle(() => {
        const rad = (coinAngle(t.value, float.value, tiltX.value, reduced) * Math.PI) / 180;
        const cos = Math.cos(rad);
        const showing = side === 'front' ? cos >= 0 : cos < 0;
        const depth = side === 'back' ? EDGE_SLICES * EDGE_STEP : 0;
        return {
            opacity: showing ? 1 : 0,
            transform: [
                { translateX: -Math.sin(rad) * depth },
                { scaleX: Math.max(Math.abs(cos), 0.02) },
            ],
        };
    });
    return <Animated.View style={[styles.face, style]}>{children}</Animated.View>;
}

/** One twinkling star, nudged by the phone's tilt according to its depth. */
function Star({ clocks, i }: { clocks: Clocks; i: number }) {
    const { t, stars, tiltX, tiltY, reduced } = clocks;
    const s = STARS[i];
    const style = useAnimatedStyle(() => {
        let o = 0.5;
        let k = 0.6;
        if (!reduced) {
            const on = seg(t.value, STARS_AT + s.phase * 600, 1);
            const q = (stars.value + s.phase) % 1;
            if (q < 0.18) { const p = q / 0.18; o = p; k = p; }
            else if (q < 0.45) { const p = (q - 0.18) / 0.27; o = lerp(1, 0.35, p); k = lerp(1, 0.55, p); }
            else if (q < 0.7) { const p = (q - 0.45) / 0.25; o = lerp(0.35, 0, p); k = lerp(0.55, 0, p); }
            else { o = 0; k = 0; }
            o *= on;
        }
        return {
            opacity: o,
            transform: [
                { translateX: tiltX.value * 16 * s.depth },
                { translateY: tiltY.value * 16 * s.depth },
                { scale: k },
                { rotateZ: `${k * 90}deg` },
            ],
        };
    });
    return (
        <Animated.View style={[styles.star, { left: s.x, top: s.y, width: s.s, height: s.s }, style]}>
            <Svg width={s.s} height={s.s} viewBox="0 0 24 24">
                <Path d={STAR_PATH} fill={STAR} />
            </Svg>
        </Animated.View>
    );
}

/** Filled emerald button shared by the welcome layer and the sheet. */
function GradientCta({ label, onPress, style }: { label: string; onPress: () => void; style: object }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={translateUiString(label)}
            style={({ pressed }) => [style, pressed && styles.ctaPressed]}
        >
            <LinearGradient
                colors={[MINT, EM, EM_D]}
                locations={[0, 0.48, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
            />
            <Text style={styles.ctaText}>{label}</Text>
        </Pressable>
    );
}

/* ------------------------------------------------------------------ main */

export function ProWelcomeModal({
    visible,
    firstName,
    avatarUrl,
    initial,
    plan,
    onExplore,
    onDismiss,
}: {
    visible: boolean;
    /** Real first name, already trimmed/validated. Null → un-personalised copy. */
    firstName: string | null;
    avatarUrl: string | null;
    /** Uppercased first letter for the coin fallback. Null → the "S" brand mark. */
    initial: string | null;
    /**
     * Which Pro product was bought, when it is known. Only the sub-line reads
     * it: the one-time Lifetime plan gets "yours for good" instead of copy that
     * implies something to renew. Undefined → the standard celebration.
     */
    plan?: ProWelcomePlan;
    /** Fired when the user opens the features sheet (counts as "acted"). */
    onExplore?: () => void;
    /** Fired once the dismiss animation has finished. */
    onDismiss: (action: 'explored' | 'continued') => void;
}) {
    const reducedPref = useReducedMotion();
    const reduced = !!reducedPref;
    const insets = useSafeAreaInsets();

    // Gradient ids must be unique per mount — react-native-svg resolves url(#id)
    // against a shared registry, so a static id can be captured by another
    // component's def. Same guard as components/ScoreRing.tsx:48.
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const GRAYS = `pwr${uid}`, GBURST = `pwb${uid}`, GCOIN = `pwc${uid}`, GRING_B = `pwk${uid}`, GRING_F = `pwf${uid}`;

    const t = useSharedValue(0);
    const orbit = useSharedValue(0);
    const float = useSharedValue(0);
    const stars = useSharedValue(0);
    const rays = useSharedValue(0);
    const tiltX = useSharedValue(0);
    const tiltY = useSharedValue(0);
    const sheet = useSharedValue(0);   // 0 closed → 1 open
    const exit = useSharedValue(0);    // 0 present → 1 dismissed
    const clocks: Clocks = { t, orbit, float, stars, tiltX, tiltY, reduced };

    useUiLanguage();
    const [sheetOpen, setSheetOpen] = React.useState(false);
    // Latches the action so the dismiss callback reports what the user actually
    // did, even though both routes end in the same exit animation.
    const actionRef = React.useRef<'explored' | 'continued'>('continued');

    React.useEffect(() => {
        if (!visible) return;
        exit.value = 0;
        sheet.value = 0;
        setSheetOpen(false);
        actionRef.current = 'continued';
        const loop = (sv: SharedValue<number>, at: number, ms: number) => {
            sv.value = 0;
            sv.value = withDelay(at, withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false));
        };
        let buzz: ReturnType<typeof setTimeout> | null = null;
        if (reduced) {
            t.value = END;
            hapticSuccess();
        } else {
            t.value = 0;
            t.value = withTiming(END, { duration: END, easing: Easing.linear });
            loop(orbit, ORBIT_AT, ORBIT_MS);
            loop(float, FLOAT_AT, FLOAT_MS);
            loop(stars, STARS_AT, STARS_MS);
            loop(rays, T_IGNITE, RAYS_MS);
            buzz = setTimeout(hapticSuccess, T_IGNITE);
        }
        return () => {
            if (buzz) clearTimeout(buzz);
            [t, orbit, float, stars, rays, exit, sheet].forEach(cancelAnimation);
        };
    }, [visible, reduced, t, orbit, float, stars, rays, exit, sheet]);

    // The phone's tilt turns the coin a little and shifts the layers by depth.
    // Accelerometer is already in the shipped native build (lib/shakeDetector.ts).
    // The update interval is global to the sensor, so use the shake detector's
    // rate rather than leaving it changed after this screen closes.
    React.useEffect(() => {
        if (!visible || reduced || Platform.OS === 'web') return;
        let base: { x: number; y: number } | null = null;
        let sub: { remove: () => void } | null = null;
        try {
            Accelerometer.setUpdateInterval(SHAKE_SAMPLE_INTERVAL_MS);
            sub = Accelerometer.addListener(({ x, y }) => {
                const sx = Platform.OS === 'android' ? -x : x;
                const sy = Platform.OS === 'android' ? -y : y;
                if (!base) base = { x: sx, y: sy };
                tiltX.value = withTiming(clamp((sx - base.x) * 2.2, -1, 1), { duration: 140 });
                tiltY.value = withTiming(clamp((base.y - sy) * 2.2, -1, 1), { duration: 140 });
            });
        } catch {
            // No sensor (simulator, some Android devices): the scene just doesn't tilt.
        }
        return () => {
            sub?.remove();
            tiltX.value = 0;
            tiltY.value = 0;
        };
    }, [visible, reduced, tiltX, tiltY]);

    /* --- stage */

    const raysStyle = useAnimatedStyle(() => ({
        opacity: reduced ? 1 : eOut(seg(t.value, T_IGNITE, 1200)),
        transform: [
            { translateX: -tiltX.value * 10 },
            { translateY: -tiltY.value * 10 },
            { rotateZ: `${rays.value * 360}deg` },
        ],
    }));
    // The burst flares at ignition, then stays on as a soft glow behind the coin.
    const burstStyle = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0.22, transform: [{ scale: 1 }] };
        const q = seg(t.value, T_IGNITE - 20, 700);
        if (q <= 0) return { opacity: 0, transform: [{ scale: 0.4 }] };
        const flare = q < 0.3 ? q / 0.3 : lerp(1, 0.22, eOut((q - 0.3) / 0.7));
        return { opacity: flare, transform: [{ scale: lerp(0.4, 1.1, eOut(q)) }] };
    });
    const flashStyle = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0 };
        const q = seg(t.value, T_IGNITE, 900);
        const e = eOut(q);
        return { opacity: q <= 0 || q >= 1 ? 0 : 0.9 * (1 - e), transform: [{ scale: lerp(0.92, 1.9, e) }] };
    });
    const coinStyle = useAnimatedStyle(() => {
        const settle = reduced ? 0 : seg(t.value, FLOAT_AT, 600);
        const p = reduced ? 1 : eExpo(seg(t.value, T_COIN, D_COIN));
        return {
            opacity: reduced ? 1 : seg(t.value, T_COIN, 450),
            transform: [
                { translateY: -7 * ((1 - Math.cos(float.value * Math.PI * 2)) / 2) * settle + tiltY.value * 6 },
                { scale: lerp(0.3, 1, p) },
            ],
        };
    });
    const sheenStyle = useAnimatedStyle(() => {
        const p = seg(t.value, T_SHEEN, 900);
        return {
            opacity: reduced ? 0 : Math.sin(p * Math.PI) * 0.45,
            transform: [{ translateX: lerp(-130, 170, p) }, { rotateZ: '20deg' }],
        };
    });

    /* --- copy. Written out rather than generated by a helper: useAnimatedStyle
       is a hook, so calling it from a plain factory trips rules-of-hooks. */
    const headStyle = useAnimatedStyle(() => {
        const e = reduced ? 1 : eOut(seg(t.value, T_HEAD, 560));
        return { opacity: e, transform: [{ translateY: lerp(14, 0, e) }] };
    });
    const subStyle = useAnimatedStyle(() => {
        const e = reduced ? 1 : eOut(seg(t.value, T_SUB, 560));
        return { opacity: e, transform: [{ translateY: lerp(14, 0, e) }] };
    });
    const ctaStyle = useAnimatedStyle(() => {
        const e = reduced ? 1 : eOut(seg(t.value, T_CTA, 560));
        return { opacity: e, transform: [{ translateY: lerp(14, 0, e) }] };
    });
    const secStyle = useAnimatedStyle(() => ({ opacity: reduced ? 1 : seg(t.value, T_SEC, 500) }));

    // Exit: the whole welcome layer lifts and fades.
    const welcomeStyle = useAnimatedStyle(() => ({
        opacity: 1 - exit.value,
        transform: [{ translateY: reduced ? 0 : -10 * exit.value }],
    }));

    const backdropStyle = useAnimatedStyle(() => ({ opacity: sheet.value }));
    const sheetStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: (1 - sheet.value) * 520 }],
    }));

    /* ------------------------------------------------------------ actions */

    const finish = React.useCallback(() => {
        onDismiss(actionRef.current);
    }, [onDismiss]);

    const runExit = React.useCallback(() => {
        exit.value = withTiming(1, { duration: 380, easing: Easing.in(Easing.quad) }, (done) => {
            if (done) runOnJS(finish)();
        });
    }, [exit, finish]);

    const openSheet = React.useCallback(() => {
        actionRef.current = 'explored';
        onExplore?.();
        setSheetOpen(true);
        sheet.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) });
    }, [onExplore, sheet]);

    const closeSheet = React.useCallback((then?: () => void) => {
        sheet.value = withTiming(0, { duration: 280, easing: Easing.in(Easing.quad) }, (done) => {
            if (done) {
                runOnJS(setSheetOpen)(false);
                if (then) runOnJS(then)();
            }
        });
    }, [sheet]);

    const onContinue = React.useCallback(() => {
        if (sheetOpen) closeSheet(runExit);
        else runExit();
    }, [sheetOpen, closeSheet, runExit]);

    if (!visible) return null;

    /* ------------------------------------------------------------- render */

    const headlineText = `${firstName ? `${firstName} — ` : ''}${translateUiString('You are now a Stash Pro member.')}`;
    const [beforeBrand, afterBrand] = headlineText.split('Stash Pro');
    const headline = (
        <Text translate={false} style={styles.h1}>
            {beforeBrand}<Text translate={false} style={[styles.h1, styles.h1Accent]}>Stash Pro</Text>{afterBrand}
        </Text>
    );

    return (
        <Modal visible transparent={false} statusBarTranslucent animationType="fade" onRequestClose={onContinue}>
            <View style={styles.root}>
                {/* welcome layer */}
                <Animated.View
                    style={[
                        styles.welcome,
                        { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 },
                        welcomeStyle,
                    ]}
                >
                    <View style={styles.stageWrap}>
                        <View
                            style={styles.stage}
                            pointerEvents="none"
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                        >
                            {/* light rays, furthest back */}
                            <Animated.View style={[styles.rays, raysStyle]}>
                                <Svg width={RAYS} height={RAYS}>
                                    <Defs>
                                        {/* userSpaceOnUse: one gradient centred on the stage, not one per wedge */}
                                        <RadialGradient id={GRAYS} cx={RAYS / 2} cy={RAYS / 2} r={RAYS / 2} gradientUnits="userSpaceOnUse">
                                            <Stop offset="0" stopColor={MINT} stopOpacity={0.18} />
                                            <Stop offset="0.3" stopColor={MINT} stopOpacity={0.08} />
                                            <Stop offset="0.62" stopColor={MINT} stopOpacity={0} />
                                        </RadialGradient>
                                    </Defs>
                                    {RAY_PATHS.map((d, i) => <Path key={i} d={d} fill={`url(#${GRAYS})`} />)}
                                </Svg>
                            </Animated.View>
                            <Animated.View style={[styles.burst, burstStyle]}>
                                <Svg width={320} height={320}>
                                    <Defs>
                                        <RadialGradient id={GBURST} cx="50%" cy="50%" r="50%">
                                            <Stop offset="0%" stopColor="#ECFDF5" stopOpacity={0.55} />
                                            <Stop offset="30%" stopColor={MINT} stopOpacity={0.28} />
                                            <Stop offset="64%" stopColor={EM} stopOpacity={0} />
                                        </RadialGradient>
                                    </Defs>
                                    <Circle cx={160} cy={160} r={160} fill={`url(#${GBURST})`} />
                                </Svg>
                            </Animated.View>

                            <RingHalf clocks={clocks} half="back" gradId={GRING_B} />
                            <OrbitDot clocks={clocks} half="back" />

                            <Animated.View style={[styles.coin, coinStyle]}>
                                {Array.from({ length: EDGE_SLICES }, (_, k) => EDGE_SLICES - k).map((i) => (
                                    <EdgeSlice key={i} clocks={clocks} i={i} />
                                ))}
                                <Face clocks={clocks} side="back">
                                    <View style={styles.faceInner}>
                                        <Text style={styles.backGlyph} translate={false}>S</Text>
                                    </View>
                                </Face>
                                <Face clocks={clocks} side="front">
                                    <Svg width={COIN} height={COIN} style={StyleSheet.absoluteFill}>
                                        <Defs>
                                            <RadialGradient id={GCOIN} cx="28%" cy="20%" r="85%">
                                                <Stop offset="0%" stopColor={PALE} />
                                                <Stop offset="38%" stopColor={MINT} />
                                                <Stop offset="75%" stopColor={EM} />
                                                <Stop offset="100%" stopColor="#047857" />
                                            </RadialGradient>
                                        </Defs>
                                        <Circle cx={COIN / 2} cy={COIN / 2} r={COIN / 2} fill={`url(#${GCOIN})`} />
                                    </Svg>
                                    <View style={styles.faceInner}>
                                        <CoinFace avatarUrl={avatarUrl} initial={initial} />
                                    </View>
                                    {isWhiteTheme() ? null : (
                                        <Animated.View style={[styles.sheen, sheenStyle]}>
                                            <LinearGradient colors={['transparent', '#FFFFFF', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                                        </Animated.View>
                                    )}
                                </Face>
                            </Animated.View>

                            <RingHalf clocks={clocks} half="front" gradId={GRING_F} />
                            <OrbitDot clocks={clocks} half="front" />
                            <Comet clocks={clocks} />
                            <Animated.View style={[styles.flash, flashStyle]} />
                            {STARS.map((_, i) => <Star key={i} clocks={clocks} i={i} />)}
                        </View>
                    </View>

                    {/* copy */}
                    <View style={styles.copy}>
                        <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.h1, headStyle]} accessibilityRole="header">
                            {headline}
                        </Animated.Text>
                        <Animated.View style={subStyle}>
                            <Text style={styles.sub}>
                                {plan === 'lifetime'
                                    ? translateUiString('Stash Pro is yours for good. Nothing renews.')
                                    : 'Your personal AI financial team is ready.'}
                            </Text>
                        </Animated.View>
                    </View>

                    {/* actions */}
                    <View style={styles.actions}>
                        <Animated.View style={ctaStyle}>
                            <GradientCta label="Explore Stash Pro" onPress={openSheet} style={styles.cta} />
                        </Animated.View>
                        <Animated.View style={secStyle}>
                            <Pressable
                                onPress={onContinue}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Continue to dashboard')}
                                style={styles.secondary}
                            >
                                <Text style={styles.secondaryText}>Continue to dashboard</Text>
                            </Pressable>
                        </Animated.View>
                    </View>
                </Animated.View>

                {/* pro features sheet */}
                {sheetOpen && (
                    <View style={StyleSheet.absoluteFill}>
                        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
                            <Pressable
                                style={StyleSheet.absoluteFill}
                                onPress={() => closeSheet()}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Close')}
                            />
                        </Animated.View>
                        <Animated.View
                            style={[styles.sheet, { paddingBottom: insets.bottom + 22 }, sheetStyle]}
                        >
                            <View style={styles.grabber} />
                            <View style={styles.sheetTitleRow}>
                                <Text style={styles.sheetTitle}>Stash Pro</Text>
                                <View style={styles.proPill}>
                                    <Text style={styles.proPillText}>PRO</Text>
                                </View>
                            </View>
                            <Text style={styles.sheetSub}>
                                Everything your AI financial team can now do for you.
                            </Text>

                            <View style={styles.featureList}>
                                {SHEET_FEATURES.map((f, i) => {
                                    const Icon = ICONS[f.icon] ?? Sparkles;
                                    return (
                                        <View key={f.key} style={[styles.featureRow, i > 0 && styles.featureRowDivided]}>
                                            <View style={styles.featureIcon}>
                                                <Icon size={17} color={MINT} strokeWidth={2} />
                                            </View>
                                            <View style={styles.featureBody}>
                                                <Text style={styles.featureTitle}>{f.title}</Text>
                                                <Text style={styles.featureDesc}>{f.blurb}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                                {MORE_COUNT > 0 && (
                                    <Text style={styles.moreLine} translate={false}>
                                        {`+${MORE_COUNT} more included`}
                                    </Text>
                                )}
                            </View>

                            <GradientCta label="Continue to dashboard" onPress={onContinue} style={styles.sheetCta} />
                        </Animated.View>
                    </View>
                )}
            </View>
        </Modal>
    );
}

/* ---------------------------------------------------------------- styles */

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: BG, overflow: 'hidden' },
    welcome: { flex: 1, paddingHorizontal: 28 },

    stageWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    stage: { width: STAGE, height: STAGE },

    rays: { position: 'absolute', left: C - RAYS / 2, top: C - RAYS / 2, width: RAYS, height: RAYS },
    burst: { position: 'absolute', left: C - 160, top: C - 160, width: 320, height: 320 },
    flash: {
        position: 'absolute',
        left: C - RING_R - 2,
        top: C - RING_R - 2,
        width: (RING_R + 2) * 2,
        height: (RING_R + 2) * 2,
        borderRadius: RING_R + 2,
        borderWidth: 2,
        borderColor: PALE,
    },
    ringClip: { position: 'absolute', left: 0, top: 0, width: STAGE, height: C, overflow: 'hidden' },
    ringClipFront: { top: C },
    ringBox: { position: 'absolute', left: 0, top: 0, width: STAGE, height: STAGE },
    ringBoxFront: { top: -C },
    // The stroke starts at 12 o'clock and draws clockwise.
    ringTurn: { width: STAGE, height: STAGE, transform: [{ rotate: '-90deg' }] },
    dot: {
        position: 'absolute',
        left: 0,
        top: 0,
        width: DOT,
        height: DOT,
        borderRadius: DOT / 2,
        backgroundColor: '#FFFFFF',
        shadowColor: PALE,
        shadowOpacity: 0.95,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 0 },
    },
    star: { position: 'absolute' },

    coin: { position: 'absolute', left: C - COIN / 2, top: C - COIN / 2, width: COIN, height: COIN },
    edge: { ...StyleSheet.absoluteFillObject, borderRadius: COIN / 2 },
    face: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: COIN / 2,
        overflow: 'hidden',
        backgroundColor: EM,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(167,243,208,0.55)',
    },
    faceInner: {
        width: AVATAR,
        height: AVATAR,
        borderRadius: AVATAR / 2,
        backgroundColor: FACE_IN,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    sheen: { position: 'absolute', top: -30, bottom: -30, left: 0, width: 60 },
    avatar: {
        width: AVATAR,
        height: AVATAR,
        borderRadius: AVATAR / 2,
        backgroundColor: '#1F2937',
    },
    coinGlyph: {
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        fontSize: 54,
        letterSpacing: -1,
        color: '#ECFDF5',
    },
    backGlyph: {
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        fontSize: 60,
        letterSpacing: -2,
        color: MINT,
    },

    copy: { alignItems: 'center', paddingHorizontal: 6 },
    h1: {
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        fontSize: 28,
        lineHeight: 34,
        letterSpacing: -0.5,
        color: INK,
        textAlign: 'center',
    },
    h1Accent: { color: MINT },
    sub: {
        fontFamily: 'Inter_400Regular',
        fontSize: 16,
        lineHeight: 23,
        color: MUTED,
        textAlign: 'center',
        marginTop: 12,
        maxWidth: 290,
    },

    actions: { marginTop: 32, gap: 6 },
    cta: {
        height: 56,
        borderRadius: 16,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: EM,
        shadowOpacity: 0.36,
        shadowRadius: 15,
        shadowOffset: { width: 0, height: 12 },
        elevation: 8,
    },
    ctaPressed: { transform: [{ scale: 0.975 }] },
    ctaText: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 17, letterSpacing: -0.2, color: CTA_LABEL },
    secondary: { height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
    secondaryText: { fontFamily: 'Inter_400Regular', fontSize: 15, color: MUTED },

    backdrop: { backgroundColor: 'rgba(5,7,12,0.62)' },
    sheet: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: SHEET_BG,
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        paddingHorizontal: 26,
        paddingTop: 14,
    },
    grabber: { width: 38, height: 4, borderRadius: 999, backgroundColor: 'rgba(156,163,175,0.4)', alignSelf: 'center', marginBottom: 20 },
    sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
    sheetTitle: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 21, letterSpacing: -0.4, color: INK },
    proPill: {
        height: 22,
        paddingHorizontal: 9,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.13)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.42)',
    },
    proPillText: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 10.5, letterSpacing: 1, color: MINT },
    sheetSub: { fontFamily: 'Inter_400Regular', fontSize: 13.5, lineHeight: 20, color: MUTED, marginBottom: 18 },

    featureList: { marginBottom: 22 },
    featureRow: {
        flexDirection: 'row',
        gap: 14,
        alignItems: 'flex-start',
        paddingVertical: 13,
    },
    featureRowDivided: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
    featureIcon: {
        width: 38,
        height: 38,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.3)',
    },
    featureBody: { flex: 1, minWidth: 0 },
    featureTitle: { fontFamily: 'Inter_600SemiBold', fontWeight: '600', fontSize: 14.5, color: INK },
    featureDesc: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, color: MUTED, marginTop: 2 },
    moreLine: {
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        fontSize: 12.5,
        color: MINT,
        paddingTop: 13,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
    },

    sheetCta: {
        height: 54,
        borderRadius: 15,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: EM,
        shadowOpacity: 0.32,
        shadowRadius: 13,
        shadowOffset: { width: 0, height: 10 },
        elevation: 8,
    },
});
