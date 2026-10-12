// components/SolonCharacterAvatar.tsx
//
// The animated Solon character that replaces the voice orb. Four poses —
// idle, thinking, talking, offline — each with its own body language, and a
// mouth that changes shape while Solon speaks.
//
// Layering (all share one 240×240 viewBox, scaled to `size`):
//   disc                       never moves
//   rig  (breathes)            body + idle prop, head, gesture arm
//     head (tilts / bobs)      re-rendered for blinks and mouth shapes only
//     arm  (gestures)          the pose's hand
//   fx   (pulses)              thinking dots / sound waves / sleep z's
// Body movement is native-driven (Reanimated); React only re-renders the small
// head Svg when the face changes (≤ ~7 times a second while talking).
//
// `still` renders a static thumbnail (picker cards): no motion, no timers.
// Reduce Motion keeps the pose silhouette and a fixed mouth, without movement.

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { type SolonCharacter } from '../lib/solonCharacter';
import {
    PREVIEW_VISEMES,
    visemeForEnergy,
    type AvatarPose,
    type Viseme,
} from '../lib/solonAvatarPose';
import { CHARACTER_ART, poseFx, type CharacterArt, type FaceState, type MouthShape } from './solonAvatar/art';

export interface SolonCharacterAvatarProps {
    character: SolonCharacter;
    pose: AvatarPose;
    /** Live voice level 0..1 while talking. Omit for a preview talking loop. */
    energy?: number;
    size?: number;
    reduceMotion?: boolean;
    /** Static thumbnail: no animation and no timers. */
    still?: boolean;
}

const VIEW = '0 0 240 240';
const OFFLINE_DISC = '#2a3448';
const MOUTH_FRAME_MS = 140;
const BLINK_MS = 130;
const HEAD_ORIGIN = '50% 66.67%';
const ease = Easing.inOut(Easing.sin);

const Layer = memo(function Layer({ size, children }: { size: number; children: React.ReactNode }) {
    return (
        <Svg width={size} height={size} viewBox={VIEW} style={StyleSheet.absoluteFill}>
            {children}
        </Svg>
    );
});

const Head = memo(function Head({ art, size, eyes, mouth, browUp }: {
    art: CharacterArt;
    size: number;
    eyes: FaceState['eyes'];
    mouth: MouthShape;
    browUp: boolean;
}) {
    return <Layer size={size}>{art.head({ eyes, mouth, browUp })}</Layer>;
});

function loop(sv: SharedValue<number>, from: number, to: number, ms: number, back = ms) {
    sv.value = from;
    sv.value = withRepeat(
        withSequence(withTiming(to, { duration: ms, easing: ease }), withTiming(from, { duration: back, easing: ease })),
        -1,
    );
}

function SolonCharacterAvatarInner({
    character,
    pose,
    energy,
    size = 240,
    reduceMotion = false,
    still = false,
}: SolonCharacterAvatarProps) {
    const art = CHARACTER_ART[character];
    const calm = still || reduceMotion;
    const k = size / 240;

    // ── Face: blinking and mouth shapes ───────────────────────────────────
    const [blink, setBlink] = useState(false);
    const [viseme, setViseme] = useState<Viseme>('rest');
    const energyRef = useRef(energy);
    energyRef.current = energy;
    const live = energy !== undefined;

    useEffect(() => {
        setBlink(false);
        if (calm || (pose !== 'idle' && pose !== 'talking')) return;
        let open: ReturnType<typeof setTimeout> | undefined;
        let next: ReturnType<typeof setTimeout>;
        const schedule = () => {
            next = setTimeout(() => {
                setBlink(true);
                open = setTimeout(() => { setBlink(false); schedule(); }, BLINK_MS);
            }, 3500 + Math.random() * 2500);
        };
        schedule();
        return () => { clearTimeout(next); if (open) clearTimeout(open); };
    }, [calm, pose]);

    useEffect(() => {
        if (pose !== 'talking' || calm) { setViseme(calm ? 'e' : 'rest'); return; }
        let step = 0;
        const id = setInterval(() => {
            step += 1;
            setViseme(live
                ? visemeForEnergy(energyRef.current ?? 0, step)
                : PREVIEW_VISEMES[step % PREVIEW_VISEMES.length]);
        }, MOUTH_FRAME_MS);
        return () => clearInterval(id);
    }, [pose, calm, live]);

    const eyes: FaceState['eyes'] = pose === 'offline' ? 'closed' : pose === 'thinking' ? 'up' : blink ? 'closed' : 'open';
    const mouth: MouthShape = pose === 'idle' ? 'smile' : pose === 'thinking' ? 'hmm' : pose === 'offline' ? 'sleep' : viseme;

    // ── Body language ─────────────────────────────────────────────────────
    const rigY = useSharedValue(0);
    const headRot = useSharedValue(0);
    const headY = useSharedValue(0);
    const armRot = useSharedValue(0);
    const armY = useSharedValue(0);
    const fx = useSharedValue(1);
    const motion = art?.talkMotion;
    const thinkStroke = art?.thinkStroke === true;

    useEffect(() => {
        const all = [rigY, headRot, headY, armRot, armY, fx];
        all.forEach(cancelAnimation);
        rigY.value = 0; headRot.value = 0; headY.value = 0; armRot.value = 0; armY.value = 0; fx.value = 1;
        if (calm) {
            headRot.value = pose === 'offline' ? 7 : pose === 'thinking' ? -4 : 0;
            headY.value = pose === 'offline' ? 4 * k : 0;
            return;
        }
        const slow = pose === 'offline';
        loop(rigY, 0, -2.5 * k, slow ? 3500 : 2100);

        if (pose === 'thinking') {
            loop(headRot, -5, -2.5, 1800);
            if (thinkStroke) loop(armY, 0, 12 * k, 1430, 1170);
            else loop(armY, 0, -2 * k, 1200);
            loop(fx, 0.25, 1, 700);
        } else if (pose === 'talking') {
            loop(headRot, -1.2, 1.2, 230);
            loop(fx, 0.2, 1, 450, 550);
            switch (motion) {
                case 'shake': loop(armRot, -7, 7, 250); break;
                case 'twist': loop(armRot, -12, 10, 550); break;
                case 'pen': loop(armRot, 0, -3, 1600); break;
                case 'bounce': loop(armY, 0, -6 * k, 275); loop(armRot, -2, 2, 275); break;
                case 'teach': loop(armY, 0, -5 * k, 1200); break;
                default: loop(armRot, 2, -6, 900, 1100);
            }
        } else if (pose === 'offline') {
            headRot.value = withTiming(7, { duration: 500, easing: ease });
            headY.value = withTiming(4 * k, { duration: 500, easing: ease });
            loop(fx, 0.15, 1, 1600);
        }
        return () => all.forEach(cancelAnimation);
    }, [pose, calm, k, motion, thinkStroke, rigY, headRot, headY, armRot, armY, fx]);

    const rigStyle = useAnimatedStyle(() => ({ transform: [{ translateY: rigY.value }] }));
    const headStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: headY.value }, { rotate: `${headRot.value}deg` }],
    }));
    const armStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: armY.value }, { rotate: `${armRot.value}deg` }],
    }));
    const fxStyle = useAnimatedStyle(() => ({ opacity: fx.value }));

    const offline = pose === 'offline';
    const disc = useMemo(() => (
        <Layer size={size}>
            <Circle cx={120} cy={120} r={112} fill={offline ? OFFLINE_DISC : art?.disc ?? OFFLINE_DISC} />
        </Layer>
    ), [size, offline, art]);
    const body = useMemo(() => art ? (
        <Layer size={size}>
            {art.body}
            {(pose === 'idle' || pose === 'offline') ? art.armRest ?? null : null}
        </Layer>
    ) : null, [art, size, pose]);
    const arm = useMemo(() => {
        if (!art) return null;
        if (pose === 'thinking') return <Layer size={size}>{art.armThink}</Layer>;
        if (pose === 'talking') return <Layer size={size}>{art.armTalk}</Layer>;
        return null;
    }, [art, size, pose]);
    const effects = useMemo(() => {
        const node = art ? poseFx(pose, art.fx) : null;
        return node ? <Layer size={size}>{node}</Layer> : null;
    }, [art, size, pose]);

    if (!art) return null;

    return (
        <View
            style={{ width: size, height: size }}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID={`solon-avatar-${character}-${pose}`}
        >
            {disc}
            <Animated.View style={[StyleSheet.absoluteFill, offline ? styles.dim : null, rigStyle]}>
                {body}
                <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: HEAD_ORIGIN }, headStyle]}>
                    <Head art={art} size={size} eyes={eyes} mouth={mouth} browUp={pose === 'thinking'} />
                </Animated.View>
                {arm ? (
                    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: art.talkOrigin }, armStyle]}>
                        {arm}
                    </Animated.View>
                ) : null}
            </Animated.View>
            {effects ? <Animated.View style={[StyleSheet.absoluteFill, fxStyle]}>{effects}</Animated.View> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    dim: { opacity: 0.55 },
});

export const SolonCharacterAvatar = memo(SolonCharacterAvatarInner);
