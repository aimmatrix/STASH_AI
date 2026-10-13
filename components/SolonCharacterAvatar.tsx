// components/SolonCharacterAvatar.tsx
//
// The animated Solon character that replaces the voice orb: a soft 3D figure
// that thinks, talks, has feelings about your spending, and can be poked.
//
// What makes it read as 3D:
//   - every solid shape is lit from the top-left (components/solonAvatar/volume)
//   - the head turns (foreshortened), and its slices move by depth: the ears
//     and back hair least, the face more, the eyes and mouth most. The body
//     and the backdrop move less, the arm and the comic marks more.
//   - squash and stretch: hops, boings, leaning in toward you, jumping back.
//
// What it reacts to (rules in lib/solonAvatarMood.ts):
//   mood      the reply it is delivering — happy, angry, shocked, suspicious,
//             laughing, or a gentle concerned face for hardship
//   cue       a beat from the call: a double-take at "I spent £300…", being
//             cut off mid-sentence, or (swearing on) the middle finger for a
//             user fighting Solon
//   touch     (interactive) eyes and head follow your finger; a tap pokes —
//             boing, then side-eye, then steam, then poked silly; the body
//             is ticklish
//   idle      glances round the room and the character's own habit (Shifu
//             nods off, the banker sniffs, the Bestie laughs at her phone)
//
// Layering (all share one 240×240 viewBox, scaled to `size`):
//   stage                         disc + soft shadow (parallax: back)
//   rig  (breathes, hops)         body, then:
//     head (turns)                back · skull · flush · features · crown
//     arm  (gestures)             the pose's hand
//   fx / marks / steam / stars    pose effects and comic marks (front)
// Movement is native-driven (Reanimated); React only re-renders the small
// features Svg when the face changes.
//
// `still` renders a static thumbnail (picker cards): no motion, no timers, no
// touch. Reduce Motion keeps the faces (and pokes) but nothing moves.

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useDerivedValue,
    useSharedValue,
    withDelay,
    withRepeat,
    withSequence,
    withSpring,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import {
    MOOD_FACE,
    MOOD_LINGER_MS,
    MOOD_MOVE,
    POKE_RESET_MS,
    pokeReaction,
    reactionSpec,
    type AvatarMood,
    type AvatarReaction,
    type BodyMove,
    type BrowShape,
    type Expression,
    type EyeShape,
    type Gaze,
    type MouthShape,
    type PokeZone,
} from '../lib/solonAvatarMood';
import { type SolonCharacter } from '../lib/solonCharacter';
import {
    PREVIEW_VISEMES,
    visemeForEnergy,
    type AvatarPose,
    type Viseme,
} from '../lib/solonAvatarPose';
import { CHARACTER_ART, faceVolume, poseFx, type CharacterArt, type FaceState } from './solonAvatar/art';
import { FinanceProp } from './solonAvatar/FinanceProp';
import { useConversationGesture } from './solonAvatar/useConversationGesture';
import { FlowBeard, FlowScarf } from './solonAvatar/flow';
import { bustFrameDefs, bustFrameProps, type BustFrame } from './solonAvatar/frame';
import { marksArt, orbitStar, steam as steamArt, tears as tearsArt } from './solonAvatar/marks';
import { darken, hex6, lighten, shade, type Shaded } from './solonAvatar/volume';

export interface SolonCharacterAvatarProps {
    character: SolonCharacter;
    pose: AvatarPose;
    /** Live voice level 0..1 (Solon's while talking, yours while listening). Omit for a preview talking loop. */
    energy?: number;
    /** Audible finance lookup; holds a character-specific prop until the result arrives. */
    checkingFinances?: boolean;
    size?: number;
    /** Call portrait: quieter gestures, transparent backdrop, original head and shoulders. */
    presentation?: 'badge' | 'call';
    reduceMotion?: boolean;
    /** Static thumbnail: no animation, no timers, no touch. */
    still?: boolean;
    /** The mood of the reply being spoken; shows while talking and lingers a moment after. */
    mood?: AvatarMood;
    /** A one-shot beat from outside. Give it a new `id` to play it again. */
    cue?: { reaction: AvatarReaction; id: number } | null;
    /** Eyes follow a finger, and a tap pokes or tickles. */
    interactive?: boolean;
    /** A poke or tickle landed; buzz this hard. (The screen owns haptics.) */
    onPoked?: (strength: 'light' | 'medium' | 'heavy') => void;
}

const VIEW = '0 0 240 240';
const OFFLINE_DISC = '#2a3448';
const MOUTH_FRAME_MS = 140;
const BLINK_MS = 130;
const HEAD_ORIGIN = '50% 66.67%';
/** The elbow the raised middle finger swings up from (every character's flip arm is drawn alike). */
const FLIP_ORIGIN = '25% 98%';
const FLIP_DROP_MS = 260;
const AT_YOU: Gaze = { x: 0, y: 0 };
const ease = Easing.inOut(Easing.sin);
const BOUNCY = { damping: 7, stiffness: 240, mass: 0.7 };
const PERSONALITY = {
    solon: { beat: 780, nod: 2.2, sway: 0.8 },
    african_mum: { beat: 470, nod: 3.2, sway: 1.5 },
    desi_aunty: { beat: 660, nod: 2.6, sway: 1.2 },
    posh_banker: { beat: 1150, nod: 1.1, sway: 0.35 },
    gen_z_bestie: { beat: 420, nod: 3.8, sway: 1.8 },
    wise_shifu: { beat: 1250, nod: 1.8, sway: 0.6 },
    recap: { beat: 450, nod: 3.4, sway: 1.6 },
} as const;
const LOOK = { damping: 14, stiffness: 120 };
/** Taps lower than this share of the box land on the body (ticklish). */
const BODY_LINE = 0.64;
/** A touch shorter than this that barely moved is a poke, not a drag or a hold. */
const TAP_MS = 600;

const BLINKABLE: ReadonlySet<EyeShape> = new Set<EyeShape>(['open', 'wide', 'side', 'angry', 'squint']);

const Layer = memo(function Layer({ size, defs, children }: { size: number; defs?: ReactNode; children: ReactNode }) {
    return (
        <Svg width={size} height={size} viewBox={VIEW} style={StyleSheet.absoluteFill}>
            {defs ?? null}
            {children}
        </Svg>
    );
});

const Lit = ({ size, part }: { size: number; part: Shaded }) => (
    <Layer size={size} defs={part.defs}>{part.node}</Layer>
);

/** A lit part that reaches the bottom edge (an arm's sleeve) ends like the body. */
const FramedLit = ({ size, part, frame }: { size: number; part: Shaded; frame: BustFrame }) => (
    <Layer size={size} defs={<>{part.defs}{bustFrameDefs(frame)}</>}>
        <G {...bustFrameProps(frame)}>{part.node}</G>
    </Layer>
);

interface LitArt {
    body: Shaded;
    armRest: Shaded | null;
    back: Shaded | null;
    skull: Shaded;
    crown: Shaded | null;
    armThink: Shaded;
    armTalk: Shaded;
    armListen: Shaded;
}

// The static parts are lit once per character, not per render.
const litCache = new Map<CharacterArt, LitArt>();
function litArt(art: CharacterArt): LitArt {
    let lit = litCache.get(art);
    if (!lit) {
        lit = {
            body: shade(art.body),
            armRest: art.armRest ? shade(art.armRest) : null,
            back: art.back ? shade(art.back) : null,
            skull: shade(art.skull),
            crown: art.crown ? shade(art.crown) : null,
            armThink: shade(art.armThink),
            armTalk: shade(art.armTalk),
            armListen: shade(art.armListen),
        };
        litCache.set(art, lit);
    }
    return lit;
}

// The middle finger only ever shows on a call with swearing on, so it is lit
// the first time it is needed, not for every thumbnail.
const flipCache = new Map<CharacterArt, Shaded>();
function litFlip(art: CharacterArt): Shaded {
    let lit = flipCache.get(art);
    if (!lit) {
        lit = shade(art.armFlip);
        flipCache.set(art, lit);
    }
    return lit;
}

function loop(sv: SharedValue<number>, from: number, to: number, ms: number, back = ms) {
    sv.value = withSequence(
        withTiming(from, { duration: 320, easing: ease }),
        withRepeat(withSequence(withTiming(to, { duration: ms, easing: ease }), withTiming(from, { duration: back, easing: ease })), -1),
    );
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
const half = (v: number) => Math.round(v * 2) / 2;

function poseFace(pose: AvatarPose, hearing = false): { eyes: EyeShape; brows: BrowShape; mouth: MouthShape } {
    if (pose === 'thinking') return { eyes: 'up', brows: 'think', mouth: 'hmm' };
    if (pose === 'listening') return { eyes: 'open', brows: hearing ? 'up' : 'neutral', mouth: hearing ? 'o' : 'smile' };
    if (pose === 'offline') return { eyes: 'closed', brows: 'neutral', mouth: 'sleep' };
    return { eyes: 'open', brows: 'neutral', mouth: 'smile' };
}

function SolonCharacterAvatarInner({
    character,
    pose,
    energy,
    size = 240,
    presentation = 'badge',
    reduceMotion = false,
    still = false,
    mood = 'neutral',
    checkingFinances = false,
    cue = null,
    interactive = false,
    onPoked,
}: SolonCharacterAvatarProps) {
    const art = CHARACTER_ART[character];
    const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
    useEffect(() => {
        const sub = AppState.addEventListener('change', next => setForeground(next === 'active'));
        return () => sub.remove();
    }, []);
    const callPortrait = presentation === 'call';
    const frame: BustFrame = callPortrait ? 'fade' : 'disc';
    const motionScale = callPortrait ? 0.42 : 1;
    const calm = still || reduceMotion || !foreground;
    const personality = PERSONALITY[character];
    const gentle = mood === 'concerned';
    const offline = pose === 'offline';
    const speech = useSharedValue(0);
    const crownSway = useSharedValue(0);
    const bodySway = useSharedValue(0);
    const touchable = interactive && !still && pose !== 'talking';
    const k = size / 240;

    // ── Face: blinking and mouth shapes ───────────────────────────────────
    const [blink, setBlink] = useState(false);
    const [viseme, setViseme] = useState<Viseme>('rest');
    const energyRef = useRef(energy);
    energyRef.current = energy;
    const live = energy !== undefined;

    useEffect(() => {
        setBlink(false);
        if (calm || (pose !== 'idle' && pose !== 'talking' && pose !== 'listening')) return;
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
        cancelAnimation(speech);
        speech.value = 0;
        if (pose !== 'talking' || calm) { setViseme(calm ? 'e' : 'rest'); return; }
        let step = 0;
        const id = setInterval(() => {
            step += 1;
            const raw = live ? energyRef.current ?? 0 : [0.72, 0.12, 0.48, 0.84, 0.42, 0.18, 0.65, 0.04][step % 8];
            const amount = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
            speech.value = withTiming(amount, { duration: amount > speech.value ? 85 : 190 });
            setViseme(live
                ? visemeForEnergy(energyRef.current ?? 0, step)
                : PREVIEW_VISEMES[step % PREVIEW_VISEMES.length]);
        }, MOUTH_FRAME_MS);
        return () => { clearInterval(id); cancelAnimation(speech); };
    }, [pose, calm, live, speech]);

    // ── Shared values ─────────────────────────────────────────────────────
    // Pose loops (breathing, talking gestures)…
    const rigY = useSharedValue(0);
    const headRot = useSharedValue(0);
    const headY = useSharedValue(0);
    const armRot = useSharedValue(0);
    const armY = useSharedValue(0);
    const fx = useSharedValue(1);
    // …the head turn (parallax) and one-shot moves…
    const lookX = useSharedValue(0);
    const lookY = useSharedValue(0);
    const jumpY = useSharedValue(0);
    const sqX = useSharedValue(1);
    const sqY = useSharedValue(1);
    const shakeX = useSharedValue(0);
    const lean = useSharedValue(1);
    const tilt = useSharedValue(0);
    const nodY = useSharedValue(0);
    // …and the comic marks.
    const pulse = useSharedValue(0);
    const steamT = useSharedValue(0);
    const orbit = useSharedValue(0);
    // Listening: sound waves travelling in to the cupped hand.
    const inT = useSharedValue(0);
    const listenLevel = useSharedValue(0);
    const flowDrive = useDerivedValue(() => calm || offline ? 0 :
        (headRot.value + tilt.value * motionScale + lookX.value * 7
            + (headY.value + nodY.value * motionScale) / k * 0.65
            - speech.value * 1.2 + rigY.value / k * 0.7) * 1.8);


    const move = useCallback((kind: BodyMove | null) => {
        if (!kind || calm) return;
        switch (kind) {
            case 'hop':
                jumpY.value = withSequence(
                    withTiming(3 * k, { duration: 90 }),
                    withTiming(-18 * k, { duration: 190, easing: Easing.out(Easing.quad) }),
                    withTiming(0, { duration: 150, easing: Easing.in(Easing.quad) }),
                );
                sqY.value = withSequence(withTiming(0.90, { duration: 90 }), withTiming(1.07, { duration: 170 }), withTiming(1, { duration: 150 }), withTiming(0.86, { duration: 70 }), withSpring(1, BOUNCY));
                sqX.value = withSequence(withTiming(1.07, { duration: 90 }), withTiming(0.95, { duration: 170 }), withTiming(1, { duration: 150 }), withTiming(1.1, { duration: 70 }), withSpring(1, BOUNCY));
                break;
            case 'boing':
                sqY.value = withSequence(withTiming(0.8, { duration: 80 }), withSpring(1, { damping: 4, stiffness: 320, mass: 0.6 }));
                sqX.value = withSequence(withTiming(1.16, { duration: 80 }), withSpring(1, { damping: 4, stiffness: 320, mass: 0.6 }));
                break;
            case 'tremble':
                shakeX.value = withSequence(
                    withRepeat(withSequence(withTiming(2.2 * k, { duration: 35 }), withTiming(-2.2 * k, { duration: 35 })), 12, false),
                    withTiming(0, { duration: 40 }),
                );
                lean.value = withSequence(withTiming(1.06, { duration: 220 }), withDelay(1200, withTiming(1, { duration: 400 })));
                break;
            case 'jump-back':
                jumpY.value = withSequence(withTiming(-10 * k, { duration: 110 }), withSpring(0, BOUNCY));
                lean.value = withSequence(withTiming(0.88, { duration: 110 }), withSpring(1, BOUNCY));
                break;
            case 'lean-in':
                lean.value = withSequence(withTiming(1.08, { duration: 320, easing: ease }), withDelay(900, withTiming(1, { duration: 420, easing: ease })));
                break;
            case 'giggle':
                jumpY.value = withSequence(
                    withRepeat(withSequence(withTiming(-3.5 * k, { duration: 65 }), withTiming(0, { duration: 65 })), 9, false),
                    withTiming(0, { duration: 60 }),
                );
                tilt.value = withSequence(
                    withTiming(-4, { duration: 120 }),
                    withRepeat(withSequence(withTiming(4, { duration: 130 }), withTiming(-4, { duration: 130 })), 4, false),
                    withTiming(0, { duration: 150 }),
                );
                break;
            case 'wobble':
                tilt.value = withSequence(
                    withRepeat(withSequence(withTiming(9, { duration: 240, easing: ease }), withTiming(-9, { duration: 240, easing: ease })), 4, false),
                    withTiming(0, { duration: 200 }),
                );
                break;
            case 'doze':
                nodY.value = withSequence(withTiming(7 * k, { duration: 1500, easing: ease }), withDelay(400, withSpring(0, { damping: 6, stiffness: 260 })));
                tilt.value = withSequence(withTiming(10, { duration: 1500, easing: ease }), withDelay(400, withSpring(0, { damping: 6, stiffness: 260 })));
                break;
            case 'sniff':
                tilt.value = withSequence(withTiming(-7, { duration: 260 }), withDelay(800, withTiming(0, { duration: 380 })));
                nodY.value = withSequence(withTiming(-4 * k, { duration: 260 }), withDelay(800, withTiming(0, { duration: 380 })));
                break;
            case 'nod':
                nodY.value = withSequence(
                    withTiming(3.5 * k, { duration: 160 }), withTiming(0, { duration: 220 }),
                    withTiming(3 * k, { duration: 160 }), withTiming(0, { duration: 220 }),
                );
                break;
            case 'glance':
                break;
        }
    }, [calm, k, jumpY, sqX, sqY, shakeX, lean, tilt, nodY]);

    useEffect(() => {
        // A mid-boing Reduce Motion toggle must stop the springs as well as loops.
        const values = [jumpY, sqX, sqY, shakeX, lean, tilt, nodY];
        values.forEach(cancelAnimation);
        jumpY.value = 0; sqX.value = 1; sqY.value = 1;
        shakeX.value = 0; lean.value = 1; tilt.value = 0; nodY.value = 0;
        return () => values.forEach(cancelAnimation);
    }, [calm, character, offline, jumpY, sqX, sqY, shakeX, lean, tilt, nodY]);

    // ── Reactions (pokes, cues, idle habits) ──────────────────────────────
    const [reaction, setReaction] = useState<{ kind: AvatarReaction; id: number; phase: number } | null>(null);
    // The middle finger owns the hand while it is up: no conversational gesture
    // starts underneath it (one would pop back as the finger drops).
    const flipping = reaction?.kind === 'flip-off' && !offline;
    const { gesture, lift: gestureLift } = useConversationGesture({
        character, pose, mood, energy, cueId: cue?.id, calm: calm || checkingFinances || flipping,
    });
    const seq = useRef(0);
    const onPokedRef = useRef(onPoked);
    onPokedRef.current = onPoked;
    const play = useCallback((kind: AvatarReaction, fromTouch = false) => {
        if (still || !art) return;
        const spec = reactionSpec(kind, character);
        seq.current += 1;
        setReaction({ kind, id: seq.current, phase: 0 });
        if (fromTouch && spec.haptic) onPokedRef.current?.(spec.haptic);
        move(spec.move);
    }, [still, art, character, move]);

    const reactionId = reaction?.id;
    const reactionKind = reaction?.kind;
    useEffect(() => {
        if (reactionId === undefined || !reactionKind) return;
        const spec = reactionSpec(reactionKind, character);
        const timers: ReturnType<typeof setTimeout>[] = [];
        let t = 0;
        spec.phases.forEach((p, i) => {
            t += p.ms;
            const last = i === spec.phases.length - 1;
            timers.push(setTimeout(() => {
                setReaction(cur => (cur && cur.id === reactionId ? (last ? null : { ...cur, phase: i + 1 }) : cur));
            }, t));
        });
        return () => timers.forEach(clearTimeout);
    }, [reactionId, reactionKind, character]);

    const cueId = cue?.id;
    const cueReaction = cue?.reaction;
    useEffect(() => {
        if (cueId !== undefined && cueReaction) play(cueReaction);
        // Only a new cue id replays it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cueId]);

    // ── Mood: the reply's feeling, held while talking and for a beat after ──
    const [lingering, setLingering] = useState(false);
    const prevPose = useRef(pose);
    useEffect(() => {
        const was = prevPose.current;
        prevPose.current = pose;
        if (was === 'talking' && pose !== 'talking' && pose !== 'offline' && !still) {
            setLingering(true);
            const t = setTimeout(() => setLingering(false), MOOD_LINGER_MS);
            return () => { clearTimeout(t); setLingering(false); };
        }
        return undefined;
    }, [pose, still]);

    const moodActive = !still && mood !== 'neutral' && (pose === 'talking' || lingering);
    const moodOnset = moodActive && pose === 'talking' ? mood : null;
    useEffect(() => {
        if (moodOnset) move(callPortrait && moodOnset === 'angry' ? 'lean-in' : MOOD_MOVE[moodOnset]);
    }, [moodOnset, move, callPortrait]);

    // ── Touch: follow the finger, poke, tickle ────────────────────────────
    const [touchGaze, setTouchGaze] = useState<Gaze | null>(null);
    const touchRef = useRef({ x0: 0, y0: 0, t0: 0, moved: false });
    const pokes = useRef({ count: 0, last: 0 });

    const aim = useCallback((x: number, y: number) => {
        const lx = clamp1((x - size / 2) / (size * 0.45));
        const ly = clamp1((y - size * 0.42) / (size * 0.45));
        if (!calm) {
            lookX.value = withTiming(lx, { duration: 90 });
            lookY.value = withTiming(ly, { duration: 90 });
        }
        const g = { x: half(lx), y: half(ly) };
        setTouchGaze(prev => (prev && prev.x === g.x && prev.y === g.y ? prev : g));
    }, [size, calm, lookX, lookY]);

    const poke = useCallback((zone: PokeZone) => {
        // Talking: the call screen's tap cuts Solon off instead. Offline: asleep.
        if (pose === 'talking' || pose === 'offline') return;
        const now = Date.now();
        const p = pokes.current;
        p.count = now - p.last > POKE_RESET_MS ? 1 : p.count + 1;
        p.last = now;
        const kind = pokeReaction(p.count, zone);
        if (kind === 'dizzy') p.count = 0;
        play(kind, true);
    }, [pose, play]);

    const onTouchStart = useCallback((e: GestureResponderEvent) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        touchRef.current = { x0: x, y0: y, t0: Date.now(), moved: false };
        aim(x, y);
    }, [aim]);
    const onTouchMove = useCallback((e: GestureResponderEvent) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        const t = touchRef.current;
        if (Math.hypot(x - t.x0, y - t.y0) > 10) t.moved = true;
        aim(x, y);
    }, [aim]);
    const onTouchEnd = useCallback(() => {
        const t = touchRef.current;
        setTouchGaze(null);
        if (!t.moved && Date.now() - t.t0 < TAP_MS) poke(t.y0 < size * BODY_LINE ? 'head' : 'body');
    }, [poke, size]);
    const onTouchCancel = useCallback(() => setTouchGaze(null), []);

    // ── Idle life: glances, habits, nodding while you talk ───────────────
    // Listening counts as resting: between your sentences the habits still play.
    const restful = pose === 'idle' || pose === 'listening';
    const [idleTick, setIdleTick] = useState(0);
    const idleBusy = reaction !== null || touchGaze !== null || lingering;
    useEffect(() => {
        if (calm || !restful || idleBusy) return;
        const t = setTimeout(() => {
            if ((energyRef.current ?? 0) > 0.45) {
                // You're talking: listen, don't fidget.
                setIdleTick(n => n + 1);
                return;
            }
            play(Math.random() < 0.4 ? 'quirk' : 'glance');
        }, 6000 + Math.random() * 5000);
        return () => clearTimeout(t);
    }, [calm, restful, idleBusy, idleTick, play]);

    const reactingRef = useRef(false);
    reactingRef.current = reaction !== null;
    useEffect(() => {
        if (calm || !restful || !live) return;
        const id = setInterval(() => {
            if ((energyRef.current ?? 0) > 0.5 && !reactingRef.current) move('nod');
        }, 1500);
        return () => clearInterval(id);
    }, [calm, restful, live, move]);

    // While listening, your voice lifts the brows and pulls the sound waves
    // in harder. Hysteresis, so a voice hovering at the line doesn't flicker.
    const [hearing, setHearing] = useState(false);
    const level = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy!)) : 0;
    useEffect(() => {
        if (pose !== 'listening') { setHearing(false); return; }
        if (level > 0.45) { setHearing(true); return; }
        if (level >= 0.3) return;
        const t = setTimeout(() => setHearing(false), 700);
        return () => clearTimeout(t);
    }, [pose, level]);
    useEffect(() => {
        cancelAnimation(listenLevel);
        const next = pose === 'listening' ? level : 0;
        listenLevel.value = calm ? 0 : withTiming(next, { duration: 160 });
    }, [pose, level, calm, listenLevel]);

    // ── Resolve the face ──────────────────────────────────────────────────
    const expr: Expression | null = useMemo(() => {
        if (reaction) {
            const spec = reactionSpec(reaction.kind, character);
            return spec.phases[Math.min(reaction.phase, spec.phases.length - 1)].face;
        }
        return moodActive ? MOOD_FACE[mood] : null;
    }, [reaction, character, moodActive, mood]);

    const base = poseFace(pose, hearing);
    const shown = pose !== 'offline' ? expr : null;
    let eyeShape: EyeShape = shown ? shown.eyes : base.eyes;
    const browShape: BrowShape = shown ? shown.brows : base.brows;
    // Talking keeps lip-sync under any mood; only a double-take freezes the mouth.
    const lipSync = pose === 'talking' && reaction?.kind !== 'double-take';
    const mouthShape: MouthShape = lipSync
        ? (shown?.brows === 'angry' && (viseme === 'rest' || viseme === 'm') ? 'grit' : viseme)
        : (shown?.mouth ?? base.mouth);
    if (checkingFinances && eyeShape === 'up') eyeShape = 'open';
    if (blink && BLINKABLE.has(eyeShape)) eyeShape = 'closed';
    const gaze = touchGaze ?? (checkingFinances ? { x: 0, y: 0.8 } : shown?.gaze ?? AT_YOU);
    const blush = shown ? shown.blush : 1;
    const flush = shown?.flush === true;
    const marks = shown ? shown.marks.filter(mark => !callPortrait || !['steam', 'anger', 'bang', 'sweat'].includes(mark)) : [];
    const showTears = marks.includes('tears');
    const showSteam = !callPortrait && marks.includes('steam');
    const showStars = marks.includes('stars');

    // ── Where the head points when you're not touching it ─────────────────
    const lookTarget = checkingFinances ? { x: 0, y: 0.45 } : shown
        ? { x: shown.gaze.x * 0.6, y: shown.gaze.y * 0.5 }
        : pose === 'thinking' ? { x: -0.35, y: -0.45 }
            : pose === 'offline' ? { x: 0, y: 0.4 } : AT_YOU;
    const touching = touchGaze !== null;
    useEffect(() => {
        if (calm) { lookX.value = 0; lookY.value = 0; return; }
        if (touching) return;
        lookX.value = withSpring(lookTarget.x, LOOK);
        lookY.value = withSpring(lookTarget.y, LOOK);
    }, [calm, touching, lookTarget.x, lookTarget.y, lookX, lookY]);

    // ── Pose loops ────────────────────────────────────────────────────────
    const motion = art?.talkMotion;
    const thinkStroke = art?.thinkStroke === true;
    useEffect(() => {
        const all = [rigY, headRot, headY, armRot, armY, fx, crownSway, bodySway];
        all.forEach(cancelAnimation);
        // Keep the current pose when a call state changes; ease into the next
        // pose instead of resetting every transform to zero for one frame.
        for (const value of [rigY, headRot, headY, armRot, armY, crownSway, bodySway]) {
            value.value = calm ? 0 : withTiming(0, { duration: 320, easing: ease });
        }
        fx.value = 1;
        if (calm) {
            headRot.value = pose === 'offline' ? 7 : pose === 'thinking' ? -4 : 0;
            headY.value = pose === 'offline' ? 4 * k : 0;
            return;
        }
        const slow = pose === 'offline';
        loop(rigY, 0, -2.5 * k, slow ? 3500 : 2100);
        if (!slow && !gentle) {
            loop(bodySway, -personality.sway, personality.sway, personality.beat * 3.1);
            crownSway.value = callPortrait ? 0 : withDelay(180, withRepeat(withSequence(
                withTiming(1.4, { duration: personality.beat * 1.7, easing: ease }),
                withTiming(-1.4, { duration: personality.beat * 2.1, easing: ease }),
            ), -1));
        }

        if (pose === 'thinking') {
            loop(headRot, -5, -2.5, 1800);
            if (thinkStroke) loop(armY, 0, 12 * k, 1430, 1170);
            else loop(armY, 0, -2 * k, 1200);
            loop(fx, 0.25, 1, 700);
        } else if (pose === 'talking') {
            // Two phrase accents, then a held beat: each character has its own timing.
            const beat = personality.beat;
            const nod = gentle ? 0.6 : personality.nod;
            headRot.value = withRepeat(withSequence(
                withTiming(-nod, { duration: beat * 0.55, easing: ease }),
                withTiming(nod * 0.65, { duration: beat * 0.8, easing: ease }),
                withTiming(-nod * 0.35, { duration: beat * 0.45, easing: ease }),
                withTiming(0, { duration: beat * 1.5, easing: ease }),
            ), -1);
            loop(fx, 0.2, 1, 450, 550);
            switch (gentle ? 'gentle' : motion) {
                case 'gentle': loop(armRot, 0, -1, 1600); break;
                case 'shake': loop(armRot, -9, 6, 220, 480); break;
                case 'twist': loop(armRot, -12, 8, 520, 930); break;
                case 'pen': loop(armRot, 0, -3, 1600); break;
                case 'bounce': loop(armY, 0, -7 * k, 240, 540); loop(armRot, -3, 3, 390, 710); break;
                case 'teach': loop(armY, 0, -5 * k, 1200); break;
                default: loop(armRot, 2, -6, 900, 1100);
            }
        } else if (pose === 'listening') {
            // Head tipped toward the cupped hand, the hand bobbing a little.
            loop(headRot, -6, -3.5, 1600);
            loop(armY, 0, -1.5 * k, 1400);
        } else if (pose === 'offline') {
            headRot.value = withTiming(7, { duration: 500, easing: ease });
            headY.value = withTiming(4 * k, { duration: 500, easing: ease });
            loop(fx, 0.15, 1, 1600);
        }
        return () => all.forEach(cancelAnimation);
    }, [pose, calm, k, motion, thinkStroke, gentle, personality, callPortrait, rigY, headRot, headY, armRot, armY, fx, crownSway, bodySway]);

    // Comic-mark loops run only while a mark is up.
    const hasMarks = marks.length > 0;
    useEffect(() => {
        cancelAnimation(pulse);
        pulse.value = 0;
        if (calm || !hasMarks) return;
        loop(pulse, 0, 1, 420);
        return () => cancelAnimation(pulse);
    }, [calm, hasMarks, pulse]);
    useEffect(() => {
        cancelAnimation(steamT);
        steamT.value = calm ? 0.3 : 0;
        if (calm || !showSteam) return;
        steamT.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), -1, false);
        return () => cancelAnimation(steamT);
    }, [calm, showSteam, steamT]);
    const listening = pose === 'listening';
    useEffect(() => {
        cancelAnimation(inT);
        inT.value = calm ? 0.4 : 0;
        if (calm || !listening) return;
        inT.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.in(Easing.quad) }), -1, false);
        return () => cancelAnimation(inT);
    }, [calm, listening, inT]);
    useEffect(() => {
        cancelAnimation(orbit);
        orbit.value = 0;
        if (calm || !showStars) return;
        orbit.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1, false);
        return () => cancelAnimation(orbit);
    }, [calm, showStars, orbit]);

    // ── The middle finger: a user fighting Solon, with swearing on ────────
    // Mounted for the whole reaction so the hand can drop in its last beat;
    // only the phase marked `hand` holds it up. If another reaction (a poke,
    // being cut off) replaces it while the finger is up, it still drops
    // instead of vanishing.
    const fingerUp = flipping && reactionSpec('flip-off', character).phases[reaction.phase]?.hand === 'middle-finger';
    const flipLift = useSharedValue(0);
    useEffect(() => {
        cancelAnimation(flipLift);
        if (calm) { flipLift.value = fingerUp ? 1 : 0; return; }
        // Up with a jab (the spring overshoots), down quicker than it came.
        flipLift.value = fingerUp ? withSpring(1, BOUNCY) : withTiming(0, { duration: FLIP_DROP_MS, easing: Easing.in(Easing.quad) });
        return () => cancelAnimation(flipLift);
    }, [fingerUp, calm, flipLift]);
    const [dropping, setDropping] = useState(false);
    const wasUp = useRef(false);
    useEffect(() => {
        if (fingerUp) { wasUp.current = true; return; }
        if (!wasUp.current) return;
        wasUp.current = false;
        // Its own last beat drops it (still flipping); without motion there is nothing to watch.
        if (flipping || calm) return;
        setDropping(true);
        const t = setTimeout(() => setDropping(false), FLIP_DROP_MS);
        return () => { clearTimeout(t); setDropping(false); };
    }, [fingerUp, flipping, calm]);
    const fingerShown = flipping || dropping;

    // ── Animated styles ───────────────────────────────────────────────────
    const stageStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: -lookX.value * 2 * k }, { translateY: -lookY.value * 2 * k }],
    }));
    const shadowStyle = useAnimatedStyle(() => ({
        opacity: Math.max(0.2, 0.65 + jumpY.value / (45 * k)),
        transform: [{ translateX: lookX.value * 2 * k }, { scaleX: Math.max(0.7, 1 + jumpY.value / (65 * k)) }],
    }));
    const rigStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: shakeX.value * motionScale + lookX.value * 2 * k },
            { translateY: rigY.value + jumpY.value * motionScale + lookY.value * 1.5 * k },
            { rotate: `${bodySway.value * motionScale}deg` },
            { scaleX: 1 + (sqX.value * lean.value - 1) * motionScale + speech.value * 0.003 },
            { scaleY: 1 + (sqY.value * lean.value - 1) * motionScale - speech.value * 0.004 },
        ],
    }));
    // The turn is faked in 2D on purpose: a real perspective rotateY/X on iOS
    // gets sliced along a diagonal by its flat siblings (the neck showed
    // through the beard). Foreshortening plus the depth slices below reads
    // as the same turn and renders identically everywhere.
    const headStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: lookX.value * 5 * k },
            { translateY: headY.value + nodY.value * motionScale + lookY.value * 3 * k - speech.value * 0.8 * k },
            { rotate: `${headRot.value + tilt.value * motionScale}deg` },
            { scaleX: 1.08 - Math.abs(lookX.value) * 0.065 },
            { scaleY: 1.015 - Math.abs(lookY.value) * 0.04 + speech.value * 0.012 },
        ],
    }));
    const backStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: -lookX.value * 4 * k }, { translateY: -lookY.value * 3 * k }],
    }));
    const featuresStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: lookX.value * 7 * k }, { translateY: lookY.value * 5 * k }],
    }));
    const crownStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: lookX.value * 1.5 * k }, { translateY: lookY.value * 1 * k - speech.value * 1.6 * k }, { rotate: `${crownSway.value}deg` }],
    }));
    const armStyle = useAnimatedStyle(() => ({
        opacity: gestureLift.value,
        transform: [
            { translateX: lookX.value * 5 * k },
            { translateY: (1 - gestureLift.value) * 70 * k + armY.value - speech.value * (gentle ? 0.5 : 2.5) * k },
            { rotate: `${armRot.value * motionScale}deg` },
        ],
    }));
    const flipStyle = useAnimatedStyle(() => ({
        opacity: Math.min(1, flipLift.value * 1.6),
        transform: [
            { translateX: lookX.value * 5 * k },
            { translateY: (1 - flipLift.value) * 70 * k },
            { rotate: `${(1 - flipLift.value) * -14}deg` },
        ],
    }));
    const fxStyle = useAnimatedStyle(() => ({
        opacity: fx.value,
        transform: [{ translateX: lookX.value * 7 * k }],
    }));
    const marksStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: lookX.value * 8 * k },
            { translateY: jumpY.value + lookY.value * 4 * k },
            { scale: 1 + pulse.value * 0.1 },
        ],
    }));
    const steamStyle = useAnimatedStyle(() => ({
        opacity: 1 - steamT.value * 0.9,
        transform: [
            { translateX: lookX.value * 5 * k },
            { translateY: -steamT.value * 18 * k + jumpY.value },
            { scale: 0.8 + steamT.value * 0.5 },
        ],
    }));

    // Waves drift in from the left and fade as they reach the hand; louder
    // voice, stronger waves (a faint pair stays even in silence).
    const wavesStyle = useAnimatedStyle(() => ({
        opacity: (1 - inT.value) * (0.3 + listenLevel.value * 0.7),
        transform: [
            { translateX: (inT.value * 12 - 6) * k + lookX.value * 5 * k },
            { translateY: jumpY.value },
            { scale: 0.9 + listenLevel.value * 0.25 },
        ],
    }));

    // ── Drawing ───────────────────────────────────────────────────────────
    const lit = art ? litArt(art) : null;

    const stage = useMemo(() => {
        if (!art) return null;
        if (callPortrait) return <Layer size={size} defs={<Defs><RadialGradient id="call-halo"><Stop offset="0" stopColor={art.disc} stopOpacity={0.2}/><Stop offset="1" stopColor={art.disc} stopOpacity={0}/></RadialGradient></Defs>}><Circle cx={120} cy={120} r={118} fill="url(#call-halo)"/></Layer>;
        const color = offline ? OFFLINE_DISC : art.disc;
        const hex = hex6(color) ?? '2a3448';
        return (
            <Layer
                size={size}
                defs={(
                    <Defs>
                        <RadialGradient id={`stage${hex}`} cx="36%" cy="28%" r="80%">
                            <Stop offset="0" stopColor={lighten(hex, 0.3)} />
                            <Stop offset="0.55" stopColor={color} />
                            <Stop offset="1" stopColor={darken(hex, 0.32)} />
                        </RadialGradient>
                        <RadialGradient id="drop" cx="50%" cy="50%" r="50%">
                            <Stop offset="0" stopColor="#000" stopOpacity={0.32} />
                            <Stop offset="1" stopColor="#000" stopOpacity={0} />
                        </RadialGradient>
                    </Defs>
                )}
            >
                <Circle cx={120} cy={120} r={112} fill={`url(#stage${hex})`} />
                <Ellipse cx={130} cy={150} rx={72} ry={80} fill="url(#drop)" />
                <Circle cx={120} cy={120} r={110.5} fill="none" stroke="#fff" strokeOpacity={0.14} strokeWidth={3} />
            </Layer>
        );
    }, [art, size, offline, callPortrait]);

    const body = useMemo(() => {
        if (!art || !lit) return null;
        const chinY = art.face.cy + art.face.ry + 4;
        const rest = !callPortrait && (pose === 'idle' || pose === 'offline') ? lit.armRest : null;
        return (
            <Layer
                size={size}
                defs={(
                    <>
                        {lit.body.defs}
                        {rest?.defs ?? null}
                        {bustFrameDefs(frame)}
                        <Defs>
                            <RadialGradient id="chin" cx="50%" cy="50%" r="50%">
                                <Stop offset="0" stopColor="#000" stopOpacity={0.32} />
                                <Stop offset="1" stopColor="#000" stopOpacity={0} />
                            </RadialGradient>
                            <ClipPath id="neck">
                                <Rect x={106} y={chinY - 12} width={28} height={190 - chinY} />
                            </ClipPath>
                        </Defs>
                    </>
                )}
            >
                <G {...bustFrameProps(frame)}>
                    <G transform="translate(120 240) scale(0.94 0.96) translate(-120 -240)">{lit.body.node}</G>
                    {/* A soft contact shadow under the chin, kept on the neck. */}
                    <Ellipse cx={120} cy={chinY - 2} rx={20} ry={9} fill="url(#chin)" clipPath="url(#neck)" />
                    {rest?.node ?? null}
                </G>
            </Layer>
        );
    }, [art, lit, size, pose, callPortrait, frame]);

    const faceState: FaceState = { eyes: eyeShape, brows: browShape, mouth: mouthShape, gaze };
    const faceKey = `${eyeShape}|${browShape}|${mouthShape}|${gaze.x},${gaze.y}|${blush}|${showTears}`;
    const features = useMemo(() => {
        if (!art) return null;
        const shaded = shade(
            <G>
                {blush === 2 ? (
                    <G fill="#FF6B8B" opacity={0.32}>
                        <Ellipse cx={92} cy={122} rx={10} ry={6.5} />
                        <Ellipse cx={148} cy={122} rx={10} ry={6.5} />
                    </G>
                ) : null}
                {faceVolume(art.face)}
                {art.features(faceState)}
                {browShape === 'angry' ? <G fill="none" stroke="#7F463D" strokeOpacity={0.4} strokeWidth={1.3} strokeLinecap="round"><Path d="M116 93 L118 97"/><Path d="M124 93 L122 97"/></G> : null}
                {showTears ? tearsArt : null}
            </G>,
        );
        return <Lit size={size} part={shaded} />;
        // faceKey captures every input of faceState.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [art, size, faceKey]);

    const flushLayer = useMemo(() => {
        if (!art || !flush) return null;
        const f = art.face;
        return (
            <Layer
                size={size}
                defs={(
                    <Defs>
                        <ClipPath id={`skin-${character}`}>
                            <Ellipse cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} />
                        </ClipPath>
                        <LinearGradient id="flush" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor="#EF4444" stopOpacity={0} />
                            <Stop offset="0.3" stopColor="#EF4444" stopOpacity={callPortrait ? 0.2 : 0.5} />
                            <Stop offset="0.85" stopColor="#EF4444" stopOpacity={0} />
                        </LinearGradient>
                    </Defs>
                )}
            >
                {/* Starts below the hairline, so only the skin goes red. */}
                <Rect
                    x={f.cx - f.rx}
                    y={f.cy - f.ry * 0.45}
                    width={f.rx * 2}
                    height={f.ry * 1.45}
                    fill="url(#flush)"
                    clipPath={`url(#skin-${character})`}
                />
            </Layer>
        );
    }, [art, flush, size, character, callPortrait]);

    const arm = useMemo(() => {
        if (!lit || checkingFinances || fingerShown) return null;
        if (gesture === 'thinking') return <FramedLit size={size} part={lit.armThink} frame={frame} />;
        if (gesture === 'talking') return <FramedLit size={size} part={lit.armTalk} frame={frame} />;
        if (gesture === 'listening') return <FramedLit size={size} part={lit.armListen} frame={frame} />;
        return null;
    }, [lit, size, gesture, checkingFinances, fingerShown, frame]);

    const finger = useMemo(
        () => (art && fingerShown ? <FramedLit size={size} part={litFlip(art)} frame={frame} /> : null),
        [art, size, fingerShown, frame],
    );

    const effects = useMemo(() => {
        const node = art ? poseFx(pose, art.fx) : null;
        return node ? <Layer size={size}>{node}</Layer> : null;
    }, [art, size, pose]);

    const marksKey = marks.join(',');
    const markLayer = useMemo(() => {
        const node = marksArt(marks);
        return node ? <Layer size={size}>{node}</Layer> : null;
        // marksKey is the content of marks.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [size, marksKey]);

    if (!art || !lit) return null;

    return (
        <View
            style={{ width: size, height: size, ...(callPortrait ? { overflow: 'hidden' as const, borderRadius: size * 0.16 } : {}) }}
            pointerEvents={touchable ? 'box-only' : 'none'}
            onTouchStart={touchable ? onTouchStart : undefined}
            onTouchMove={touchable ? onTouchMove : undefined}
            onTouchEnd={touchable ? onTouchEnd : undefined}
            onTouchCancel={touchable ? onTouchCancel : undefined}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID={`solon-avatar-${character}-${pose}`}
        >
            <Animated.View style={[StyleSheet.absoluteFill, stageStyle]}>{stage}</Animated.View>
            {callPortrait ? null : (
                <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 96%' }, shadowStyle]}>
                    <Layer size={size} defs={<Defs><RadialGradient id="ground"><Stop offset="0" stopColor="#080D1C" stopOpacity={0.6} /><Stop offset="1" stopColor="#080D1C" stopOpacity={0} /></RadialGradient></Defs>}>
                        <Ellipse cx={120} cy={230} rx={89} ry={10} fill="url(#ground)" />
                    </Layer>
                </Animated.View>
            )}
            <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 100%' }, offline ? styles.dim : null, rigStyle]}>
                {body}
                <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: HEAD_ORIGIN }, headStyle]}>
                    {lit.back ? (
                        <Animated.View style={[StyleSheet.absoluteFill, backStyle]}>
                            <Lit size={size} part={lit.back} />
                        </Animated.View>
                    ) : null}
                    {character === 'desi_aunty' ? <FlowScarf size={size} drive={flowDrive} calm={calm || offline} frame={frame}/> : null}
                    <Lit size={size} part={lit.skull} />
                    {flushLayer}
                    <Animated.View style={[StyleSheet.absoluteFill, featuresStyle]} testID={`solon-avatar-face-${eyeShape}-${mouthShape}`}>
                        {features}
                        {character === 'wise_shifu' ? <FlowBeard size={size} drive={flowDrive} calm={calm || offline}/> : null}
                    </Animated.View>
                    {lit.crown ? (
                        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 30%' }, crownStyle]}>
                            <Lit size={size} part={lit.crown} />
                        </Animated.View>
                    ) : null}
                </Animated.View>
                <FinanceProp character={character} active={checkingFinances && !fingerShown && !still && pose !== 'offline'} size={size} calm={calm}/>
                {arm ? (
                    <Animated.View testID={`solon-gesture-${gesture}`} style={[StyleSheet.absoluteFill, { transformOrigin: art.talkOrigin }, armStyle]}>
                        {arm}
                    </Animated.View>
                ) : null}
                {finger ? (
                    <Animated.View testID={`solon-flip-off-${fingerUp ? 'up' : 'down'}`} style={[StyleSheet.absoluteFill, { transformOrigin: FLIP_ORIGIN }, flipStyle]}>
                        {finger}
                    </Animated.View>
                ) : null}
            </Animated.View>
            {effects ? <Animated.View style={[StyleSheet.absoluteFill, fxStyle]}>{effects}</Animated.View> : null}
            {markLayer ? (
                <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '75% 25%' }, marksStyle]}>{markLayer}</Animated.View>
            ) : null}
            {listening ? (
                <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '15% 46%' }, wavesStyle]}>
                    <Layer size={size}>{listenWaves(art.fx)}</Layer>
                </Animated.View>
            ) : null}
            {showSteam ? (
                <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 40%' }, steamStyle]}>
                    <Layer size={size}>{steamArt}</Layer>
                </Animated.View>
            ) : null}
            {showStars ? [0, 1, 2, 3].map(i => (
                <OrbitStar key={i} index={i} orbit={orbit} size={size} k={k} />
            )) : null}
        </View>
    );
}

/**
 * One of four stars circling a poked-silly head. The orbit is an ellipse
 * seen from the front: stars passing behind the head shrink and fade.
 */
function OrbitStar({ index, orbit, size, k }: { index: number; orbit: SharedValue<number>; size: number; k: number }) {
    const style = useAnimatedStyle(() => {
        const a = orbit.value * Math.PI * 2 + (index * Math.PI) / 2;
        const depth = Math.sin(a); // -1 behind … 1 in front
        return {
            opacity: 0.55 + 0.45 * (depth + 1) / 2,
            transform: [
                { translateX: Math.cos(a) * 54 * k },
                { translateY: (44 - 120) * k + depth * 12 * k },
                { scale: 0.7 + 0.35 * (depth + 1) / 2 },
            ],
        };
    });
    return (
        <Animated.View style={[StyleSheet.absoluteFill, style]}>
            <Layer size={size}>{orbitStar}</Layer>
        </Animated.View>
    );
}

/** Two arcs bending toward the cupped hand on the left. */
function listenWaves(color: string) {
    return (
        <G stroke={color} strokeWidth={3.5} strokeLinecap="round" fill="none">
            <Path d="M30 98 Q38 111 30 124" />
            <Path d="M17 88 Q30 111 17 134" />
        </G>
    );
}

const styles = StyleSheet.create({
    dim: { opacity: 0.55 },
});

export const SolonCharacterAvatar = memo(SolonCharacterAvatarInner);
