// components/SolonOrb.tsx
//
// Solon's voice orb — the thing you look at while you talk to him.
//
// Replaces ParticleOrb, which drew 800 Skia particles in a cyan/mint/gold
// palette that matched nothing else in the app. This draws one lit sphere, a
// halo, and a few rings, in the app's emerald. Two reasons beyond the palette:
// a Skia canvas re-rasterising 880 sprites every frame was the most expensive
// view on the call screen, and nobody could tell the five states apart.
//
// The states are the whole point, so each gets ONE idea the eye can name:
//
//   listening  a slow breath, and a ring leaving the sphere like sonar
//   thinking   the sphere dims and draws in; a single point circles it
//   speaking   the sphere swells with the voice, rings brighten inside out
//   idle/error at rest, dim, nothing moving
//
// Every loop runs continuously on the UI thread and is revealed by a per-state
// opacity gate, so switching state cross-fades (CROSSFADE_MS) instead of
// restarting an animation mid-flight. The loops are cheap — six shared values,
// no React re-render — and `reduceMotion` stops them dead.

import { memo, useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { orb as orbTokens } from '../constants/designTokens';
import { SPRING } from '../lib/motion';

/** Call states the orb can show. Mirrors the call screen's own CallState. */
export type OrbState =
    | 'connecting'
    | 'listening'
    | 'processing'
    | 'speaking'
    | 'idle'
    | 'error';

export interface SolonOrbProps {
    /**
     * Voice level, 0..1. While speaking this is the TTS envelope and drives the
     * sphere directly; while listening it's the mic level and lifts the halo.
     */
    energy?: number;
    /** Which state to show. */
    state?: OrbState;
    /** Canvas size (square). 240 matches the call screen's slot. */
    size?: number;
    /** Reduce Motion: hold everything still, keep the sphere lit. */
    reduceMotion?: boolean;
}

/** Cross-fade between two states. Long enough to read as a change of mood. */
const CROSSFADE_MS = 320;

// Loop durations, in ms. Named so the call site reads as a tempo, not a number.
const BREATH_MS = 3600;
const RIPPLE_MS = 2400;
const PONDER_MS = 1200;
const ORBIT_MS = 2200;
const DASH_MS = 9000;
const TALK_MS = 1300;

// Geometry as a fraction of `size`, taken from the design's 240px artboard.
const CORE_F = 132 / 240;
const RING_F = 176 / 240;
const SPEAK_RING_F = [160 / 240, 196 / 240, 232 / 240] as const;
/** 0.2s of the 1.3s talk cycle — the stagger that makes rings read inside-out. */
const SPEAK_STAGGER = 0.2 / (TALK_MS / 1000);

const TAU = Math.PI * 2;

/** 0..1 triangle→sine easing of a linear phase, offset by `shift` turns. */
function wave(phase: number, shift = 0): number {
    'worklet';
    return 0.5 + 0.5 * Math.sin(TAU * (phase - shift));
}

function SolonOrbInner({
    energy = 0,
    state = 'listening',
    size = 240,
    reduceMotion = false,
}: SolonOrbProps) {
    // SVG gradient ids are document-global in react-native-svg, so two orbs on
    // one screen would share (and fight over) a single gradient. Scope them.
    const gid = useId();
    const coreGrad = `solon-core-${gid}`;
    const glowGrad = `solon-glow-${gid}`;

    const core = size * CORE_F;
    const ring = size * RING_F;

    // ── Ambient loops. Always running (unless Reduce Motion); the gates below
    //    decide which are visible, so a state change never restarts one.
    const breath = useSharedValue(0);   // 0..1..0  listening breath
    const ripple = useSharedValue(0);   // 0→1 saw  listening sonar
    const ponder = useSharedValue(0);   // 0..1..0  thinking contraction
    const orbit = useSharedValue(0);    // 0→1 saw  thinking dot
    const dash = useSharedValue(0);     // 0→1 saw  thinking dashed ring
    const talk = useSharedValue(0);     // 0→1 saw  speaking cadence

    // ── Per-state gates. Cross-faded, so they briefly overlap mid-transition.
    const listenT = useSharedValue(0);
    const thinkT = useSharedValue(0);
    const speakT = useSharedValue(0);

    /** Smoothed voice level. Springs so a spiky envelope doesn't judder. */
    const level = useSharedValue(0);
    /** 0 while Reduce Motion is on, so worklets can drop moving-only layers. */
    const motion = useSharedValue(reduceMotion ? 0 : 1);

    useEffect(() => {
        motion.value = reduceMotion ? 0 : 1;
        if (reduceMotion) {
            [breath, ripple, ponder, orbit, dash, talk].forEach((v) => {
                cancelAnimation(v);
                v.value = 0;
            });
            return;
        }
        const easeInOut = Easing.inOut(Easing.ease);
        // `true` = reverse on repeat, giving a there-and-back ease. The saw
        // loops (ripple/orbit/dash/talk) must NOT reverse — they wrap.
        breath.value = withRepeat(withTiming(1, { duration: BREATH_MS, easing: easeInOut }), -1, true);
        ponder.value = withRepeat(withTiming(1, { duration: PONDER_MS, easing: easeInOut }), -1, true);
        ripple.value = withRepeat(withTiming(1, { duration: RIPPLE_MS, easing: Easing.linear }), -1, false);
        orbit.value = withRepeat(withTiming(1, { duration: ORBIT_MS, easing: Easing.linear }), -1, false);
        dash.value = withRepeat(withTiming(1, { duration: DASH_MS, easing: Easing.linear }), -1, false);
        talk.value = withRepeat(withTiming(1, { duration: TALK_MS, easing: Easing.linear }), -1, false);

        return () => {
            [breath, ripple, ponder, orbit, dash, talk].forEach(cancelAnimation);
        };
    }, [reduceMotion, motion, breath, ripple, ponder, orbit, dash, talk]);

    useEffect(() => {
        // `connecting` is work, not attention, so it wears the thinking look.
        const isListen = state === 'listening';
        const isThink = state === 'processing' || state === 'connecting';
        const isSpeak = state === 'speaking';
        const fade = { duration: CROSSFADE_MS, easing: Easing.out(Easing.ease) };
        listenT.value = withTiming(isListen ? 1 : 0, fade);
        thinkT.value = withTiming(isThink ? 1 : 0, fade);
        speakT.value = withTiming(isSpeak ? 1 : 0, fade);
    }, [state, listenT, thinkT, speakT]);

    useEffect(() => {
        const clamped = Math.max(0, Math.min(1, energy));
        // Spread the whole preset: a partial spring config inherits Reanimated
        // 4's mass:4 default and crawls.
        level.value = reduceMotion
            ? withTiming(clamped, { duration: 240 })
            : withSpring(clamped, SPRING.snappy);
    }, [energy, reduceMotion, level]);

    // ── The sphere. Breathes while listening, draws in and dims while
    //    thinking, and swells with the voice while speaking.
    const coreStyle = useAnimatedStyle(() => {
        const listenScale = 0.03 * breath.value;
        const thinkScale = -0.035 * ponder.value;
        // Voice leads; a little ambient cadence underneath so he still looks
        // alive in the gaps between words (and when no envelope arrives).
        const drive = level.value * 0.75 + wave(talk.value) * 0.25;
        const speakScale = -0.03 + 0.13 * drive;
        const scale =
            1 +
            listenT.value * listenScale +
            thinkT.value * thinkScale +
            speakT.value * speakScale;
        // Dimming reads as "gone quiet to think" on a dark background.
        const dim = thinkT.value * (0.18 + 0.12 * ponder.value);
        return { transform: [{ scale }], opacity: 1 - dim };
    });

    // ── The halo. Brightest while he talks, faintest while he thinks.
    const glowStyle = useAnimatedStyle(() => {
        const listenO = 0.55 + 0.3 * breath.value + 0.15 * level.value;
        const thinkO = 0.35 + 0.15 * ponder.value;
        const speakO = 0.8 + 0.2 * (level.value * 0.7 + wave(talk.value) * 0.3);
        const rest = 0.3;
        const gates = listenT.value + thinkT.value + speakT.value;
        const opacity =
            listenT.value * listenO +
            thinkT.value * thinkO +
            speakT.value * speakO +
            Math.max(0, 1 - gates) * rest;
        const scale =
            1 +
            listenT.value * 0.08 * breath.value +
            speakT.value * 0.05 * wave(talk.value);
        return { opacity, transform: [{ scale }] };
    });

    // ── Listening: two sonar rings, half a cycle apart. Written out rather
    //    than generated in a loop so each useAnimatedStyle is a plain
    //    top-level hook call.
    //    A frozen ripple is not a calmer ripple — both rings would stop dead on
    //    top of each other at the sphere's edge and read as a hard outline — so
    //    Reduce Motion hides them rather than pausing them.
    const rippleA = useAnimatedStyle(() => {
        const t = ripple.value % 1;
        return {
            opacity: motion.value * listenT.value * 0.55 * (1 - t),
            transform: [{ scale: 0.74 + 0.56 * t }],
        };
    });
    const rippleB = useAnimatedStyle(() => {
        const t = (ripple.value + 0.5) % 1;
        return {
            opacity: motion.value * listenT.value * 0.55 * (1 - t),
            transform: [{ scale: 0.74 + 0.56 * t }],
        };
    });

    // ── Thinking: a dashed ring turning slowly backwards, and one point of
    //    light going round the other way. Counter-rotation reads as thought.
    const dashStyle = useAnimatedStyle(() => ({
        opacity: thinkT.value,
        transform: [{ rotate: `${-dash.value * 360}deg` }],
    }));
    const orbitStyle = useAnimatedStyle(() => ({
        opacity: motion.value * thinkT.value,
        transform: [{ rotate: `${orbit.value * 360}deg` }],
    }));

    // ── Speaking: three rings pulsing inside-out, each a fifth of a cycle
    //    behind the last.
    const speakRing0 = useAnimatedStyle(() => {
        const w = wave(talk.value, 0);
        return { opacity: speakT.value * (0.18 + 0.42 * w), transform: [{ scale: 1 + 0.04 * w }] };
    });
    const speakRing1 = useAnimatedStyle(() => {
        const w = wave(talk.value, SPEAK_STAGGER);
        return { opacity: speakT.value * (0.18 + 0.42 * w), transform: [{ scale: 1 + 0.04 * w }] };
    });
    const speakRing2 = useAnimatedStyle(() => {
        const w = wave(talk.value, 2 * SPEAK_STAGGER);
        return { opacity: speakT.value * (0.18 + 0.42 * w), transform: [{ scale: 1 + 0.04 * w }] };
    });

    const ringBox = (d: number) => ({
        position: 'absolute' as const,
        width: d,
        height: d,
        borderRadius: d / 2,
        borderWidth: 1,
        borderColor: orbTokens.ring,
    });

    return (
        // Decorative: the call screen announces the state in a live region, so
        // the orb itself must not be a second, competing announcement.
        <View
            style={[styles.root, { width: size, height: size }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            {/* Halo. Drawn as a gradient rather than an RN shadow: a shadow on a
                transparent-backed view doesn't paint on iOS Fabric. */}
            <Animated.View style={[styles.fill, glowStyle]} pointerEvents="none">
                <Svg width={size} height={size}>
                    <Defs>
                        <RadialGradient id={glowGrad} cx="50%" cy="50%" r="50%">
                            <Stop offset="0" stopColor={orbTokens.glow} />
                            <Stop offset="0.45" stopColor={orbTokens.glowMid} />
                            <Stop offset="0.72" stopColor={orbTokens.glowMid} stopOpacity={0} />
                        </RadialGradient>
                    </Defs>
                    <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${glowGrad})`} />
                </Svg>
            </Animated.View>

            <Animated.View style={[ringBox(ring), rippleA]} pointerEvents="none" />
            <Animated.View style={[ringBox(ring), rippleB]} pointerEvents="none" />

            {SPEAK_RING_F.map((f, i) => (
                <Animated.View
                    key={f}
                    style={[ringBox(size * f), [speakRing0, speakRing1, speakRing2][i]]}
                    pointerEvents="none"
                />
            ))}

            <Animated.View
                style={[
                    ringBox(ring),
                    { borderStyle: 'dashed', borderWidth: 1.5, borderColor: orbTokens.ringFaint },
                    dashStyle,
                ]}
                pointerEvents="none"
            />

            <Animated.View
                style={[{ position: 'absolute', width: ring, height: ring }, orbitStyle]}
                pointerEvents="none"
            >
                <View
                    style={[
                        styles.orbitDot,
                        { left: ring / 2 - 5, backgroundColor: orbTokens.highlight },
                    ]}
                />
            </Animated.View>

            <Animated.View style={[{ width: core, height: core }, coreStyle]} pointerEvents="none">
                <Svg width={core} height={core}>
                    <Defs>
                        {/* r=92% is the CSS `farthest-corner` distance from (38%,32%) to the
                            opposite corner — sizing it any tighter lands the shadow
                            stop mid-sphere and the ball reads flat. */}
                        <RadialGradient id={coreGrad} cx="38%" cy="32%" r="92%">
                            <Stop offset="0" stopColor={orbTokens.highlight} />
                            <Stop offset="0.42" stopColor={orbTokens.body} />
                            <Stop offset="1" stopColor={orbTokens.shadow} />
                        </RadialGradient>
                    </Defs>
                    <Circle cx={core / 2} cy={core / 2} r={core / 2} fill={`url(#${coreGrad})`} />
                </Svg>
            </Animated.View>
        </View>
    );
}

/**
 * Memoised: the call screen re-renders once a second for the call timer, and on
 * every voice-level sample. Without this, each of those rebuilt eleven
 * `useAnimatedStyle` closures and both `<Svg>` trees for nothing — the props
 * below are the only things that actually change the picture.
 */
export const SolonOrb = memo(SolonOrbInner);
SolonOrb.displayName = 'SolonOrb';

const styles = StyleSheet.create({
    root: { alignItems: 'center', justifyContent: 'center' },
    fill: { position: 'absolute' },
    orbitDot: {
        position: 'absolute',
        top: -5,
        width: 10,
        height: 10,
        borderRadius: 5,
    },
});

export default SolonOrb;
