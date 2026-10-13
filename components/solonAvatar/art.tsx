// components/solonAvatar/art.tsx
//
// Vector art for the Solon characters (design: claude.ai Design canvas
// "Solon Characters", 2026-10-12). Every character is drawn in the same
// 240×240 viewBox from the same rig, so one animator drives them all.
//
// The head is split by depth, so turning it reads as 3D: the animator moves
// each slice by a different amount (back least, features most).
//
//   disc            the coloured circle behind the bust (the stage)
//   body            neck + clothing + an optional idle prop (armRest)
//   back            behind the face: ears, back hair, earrings
//   skull           the face shape and the hair or headwear on it
//   features(face)  eyes, brows, nose, mouth, cheeks — redrawn per face state
//   crown           in front of everything on the head (Shifu's hat)
//   armThink        the thinking gesture (hand to chin, steepled fingers…)
//   armTalk         the talking gesture (open palm, pen, phone…)
//   armFlip         the middle finger, for a user fighting Solon with
//                   "Let Solon swear" on (lib/solonAvatarMood 'flip-off')
//
// Colours are plain hex here; components/solonAvatar/volume.tsx lights every
// solid shape so the flat art reads as a soft 3D figure.
//
// Affectionate parody, never a joke at the person: the looks come from the
// character's own taglines in lib/solonCharacter.ts.

import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { BrowShape, EyeShape, Gaze, MouthShape } from '../../lib/solonAvatarMood';
import type { AvatarPose } from '../../lib/solonAvatarPose';
import type { SolonCharacter } from '../../lib/solonCharacter';

export type { MouthShape };

export interface FaceState {
    eyes: EyeShape;
    brows: BrowShape;
    mouth: MouthShape;
    /** Where the pupils point, -1..1 each way. */
    gaze: Gaze;
}

/** How the talking arm moves; the animator owns the timings. */
export type TalkMotion = 'gesture' | 'shake' | 'twist' | 'pen' | 'bounce' | 'teach';

export interface CharacterArt {
    disc: string;
    body: ReactNode;
    /** Drawn only while idle / offline (Shifu's tea, the Bestie's phone). */
    armRest?: ReactNode;
    back?: ReactNode;
    skull: ReactNode;
    features: (face: FaceState) => ReactNode;
    crown?: ReactNode;
    armThink: ReactNode;
    armTalk: ReactNode;
    armListen: ReactNode;
    armFlip: ReactNode;
    /** Pivot of the talking arm, as % of the box. */
    talkOrigin: string;
    talkMotion: TalkMotion;
    /** Thinking-dot / sound-wave colour that reads on this disc. */
    fx: string;
    /** Thinking arm strokes down (Shifu's beard) instead of a small tap. */
    thinkStroke?: boolean;
    /** The face oval, for overlays that stay on the skin (an angry flush). */
    face: { cx: number; cy: number; rx: number; ry: number };
}

// ─── Shared face parts ────────────────────────────────────────────────────

const DARK = '#3b1513';
const TONGUE = '#e2727a';

interface EyeOpts {
    pupil: string;
    /** Eyelid skin, for squinting, glaring and side-eye. */
    skin: string;
    lash?: string;
    wings?: boolean;
}

function lashes(o: EyeOpts) {
    if (!o.lash) return null;
    return (
        <G stroke={o.lash} strokeWidth={2.6} strokeLinecap="round" fill="none">
            <Path d="M93 101 Q102 94 111 101" />
            <Path d="M129 101 Q138 94 147 101" />
            {o.wings ? <Path d="M94 100 L88 96" /> : null}
            {o.wings ? <Path d="M146 100 L152 96" /> : null}
        </G>
    );
}

const whites = (ry = 8.5, rx = 8, cy = 105) => (
    <>
        <Ellipse cx={102} cy={cy} rx={rx} ry={ry} fill="#fff" />
        <Ellipse cx={138} cy={cy} rx={rx} ry={ry} fill="#fff" />
    </>
);

/** Half-turn spiral, for poked-silly eyes. */
const spiral = (cx: number, cy: number) =>
    `M${cx} ${cy} A1.5 1.5 0 0 1 ${cx + 3} ${cy} A3 3 0 0 1 ${cx - 3} ${cy} A4.5 4.5 0 0 1 ${cx + 6} ${cy} A6 6 0 0 1 ${cx - 6} ${cy}`;

function eyeDrawing(kind: EyeShape, o: EyeOpts, gaze: Gaze) {
    const line = o.lash ?? o.pupil;
    const dx = gaze.x * 2.4;
    const dy = gaze.y * 2.2;
    switch (kind) {
        case 'closed':
            return (
                <G stroke={line} strokeWidth={3} strokeLinecap="round" fill="none">
                    <Path d="M94 106 Q102 111 110 106" />
                    <Path d="M130 106 Q138 111 146 106" />
                </G>
            );
        case 'happy':
            return (
                <G stroke={line} strokeWidth={3.2} strokeLinecap="round" fill="none">
                    <Path d="M94 108 Q102 99 110 108" />
                    <Path d="M130 108 Q138 99 146 108" />
                </G>
            );
        case 'up':
            return (
                <G>
                    {whites()}
                    <Circle cx={100} cy={102} r={4.8} fill={o.pupil} />
                    <Circle cx={136} cy={102} r={4.8} fill={o.pupil} />
                    {lashes(o)}
                </G>
            );
        case 'wide':
            return (
                <G>
                    {whites(10.5, 9.5, 104)}
                    <Circle cx={102 + dx} cy={105 + dy} r={3.4} fill={o.pupil} />
                    <Circle cx={138 + dx} cy={105 + dy} r={3.4} fill={o.pupil} />
                    <Circle cx={103.6 + dx} cy={103.4 + dy} r={1.2} fill="#fff" />
                    <Circle cx={139.6 + dx} cy={103.4 + dy} r={1.2} fill="#fff" />
                    {lashes(o)}
                </G>
            );
        case 'squint':
            return (
                <G>
                    {whites(4, 8, 106)}
                    <Circle cx={103 + dx} cy={106} r={3.6} fill={o.pupil} />
                    <Circle cx={139 + dx} cy={106} r={3.6} fill={o.pupil} />
                    <G stroke={line} strokeWidth={2.6} strokeLinecap="round" fill="none">
                        <Path d="M93 104 Q102 100 111 104" />
                        <Path d="M129 104 Q138 100 147 104" />
                    </G>
                </G>
            );
        case 'angry':
            // Lids slant down toward the nose: a glare.
            return (
                <G>
                    {whites()}
                    <Circle cx={103 + dx} cy={107} r={4.2} fill={o.pupil} />
                    <Circle cx={139 + dx} cy={107} r={4.2} fill={o.pupil} />
                    <Path d="M91 95.5 H113 V104.5 L92 98.5 Z" fill={o.skin} />
                    <Path d="M127 95.5 H149 V98.5 L127 104.5 Z" fill={o.skin} />
                    <G stroke={line} strokeWidth={2.8} strokeLinecap="round">
                        <Path d="M93 99 Q103 101 111 105" />
                        <Path d="M129 105 Q139 101 147 99" />
                    </G>
                </G>
            );
        case 'side': {
            // Half-lidded, pupils hard to one side: the look.
            const s = gaze.x < 0 ? -1 : 1;
            return (
                <G>
                    {whites()}
                    <Circle cx={102 + 4 * s} cy={107} r={4.6} fill={o.pupil} />
                    <Circle cx={138 + 4 * s} cy={107} r={4.6} fill={o.pupil} />
                    <Path d="M92 95.5 H112 V102.5 H92 Z" fill={o.skin} />
                    <Path d="M128 95.5 H148 V102.5 H128 Z" fill={o.skin} />
                    <G stroke={line} strokeWidth={2.6} strokeLinecap="round">
                        <Path d="M93 102.5 H111" />
                        <Path d="M129 102.5 H147" />
                    </G>
                </G>
            );
        }
        case 'dizzy':
            return (
                <G>
                    {whites()}
                    <G stroke={o.pupil} strokeWidth={1.8} strokeLinecap="round" fill="none">
                        <Path d={spiral(102, 105)} />
                        <Path d={spiral(138, 105)} />
                    </G>
                </G>
            );
        case 'open':
        default:
            return (
                <G>
                    {whites()}
                    <Circle cx={103 + dx} cy={106 + dy} r={5} fill={o.pupil} />
                    <Circle cx={139 + dx} cy={106 + dy} r={5} fill={o.pupil} />
                    <Circle cx={105 + dx} cy={103.6 + dy} r={1.7} fill="#fff" />
                    <Circle cx={141 + dx} cy={103.6 + dy} r={1.7} fill="#fff" />
                    {lashes(o)}
                </G>
            );
    }
}

/** Rounded glass eyes, with a second tiny catchlight for the clay-toy finish. */
export function eyes(kind: EyeShape, o: EyeOpts, gaze: Gaze) {
    return <G transform="translate(120 106) scale(1.10 1.12) translate(-120 -106)">
        {eyeDrawing(kind, o, gaze)}
        {kind === 'open' ? <G fill="#fff" opacity={0.72}>
            <Circle cx={101.5 + gaze.x * 2.4} cy={108 + gaze.y * 2.2} r={0.8} />
            <Circle cx={137.5 + gaze.x * 2.4} cy={108 + gaze.y * 2.2} r={0.8} />
        </G> : null}
    </G>;
}

/** Sculpted cheeks and a little nose highlight; kept behind the expression. */
export function faceVolume(face: CharacterArt['face']) {
    return <G>
        <Ellipse cx={face.cx - 27} cy={face.cy + 16} rx={11} ry={8} fill="#fff" opacity={0.075} />
        <Ellipse cx={face.cx + 27} cy={face.cy + 16} rx={11} ry={8} fill="#F17C87" opacity={0.10} />
        <Ellipse cx={face.cx - 3} cy={face.cy + 11} rx={3.2} ry={5} fill="#fff" opacity={0.18} />
        <Path d={`M${face.cx - face.rx + 7} ${face.cy + 2} Q${face.cx - face.rx + 3} ${face.cy - 19} ${face.cx - face.rx + 18} ${face.cy - 30}`}
            fill="none" stroke="#fff" strokeOpacity={0.09} strokeWidth={3} strokeLinecap="round" />
    </G>;
}

interface MouthOpts {
    angry?: boolean;
    lip: string;
    /** Lip-coloured outline on open shapes. */
    outline?: boolean;
    width?: number;
    smile?: string;
    hmm?: string;
    rest?: string;
}

/** Angry speech has downturned corners in every vowel and in the pauses. */
function angryMouth(m: MouthShape, lip: string) {
    const closed = !['a', 'e', 'o', 'f', 'shock'].includes(m);
    if (closed) return <G testID="angry-mouth-closed"><Path d="M108 139 Q120 131 132 139" stroke={lip} strokeWidth={3.4} strokeLinecap="round" fill="none"/></G>;
    if (m === 'o' || m === 'shock') return <G testID="angry-mouth-rounded">
        <Path d="M113 134 Q120 129 127 134 L127 143 Q120 149 113 143 Z" fill={DARK} stroke={lip} strokeWidth={1.8}/>
        <Path d="M116 143 Q120 141 124 143" stroke={TONGUE} strokeWidth={2} strokeLinecap="round"/>
    </G>;
    const deep = m === 'a';
    return <G testID="angry-mouth-speaking">
        <Path d={deep ? 'M107 139 Q120 129 133 139 L130 147 Q120 144 110 147 Z' : 'M108 138 Q120 130 132 138 L131 142 Q120 138 109 142 Z'} fill={DARK} stroke={lip} strokeWidth={1.8} strokeLinejoin="round"/>
        <Path d="M110 137 Q120 131 130 137 L129 139 Q120 134 111 139 Z" fill="#FFF7E9"/>
        {deep ? <Path d="M114 144 Q120 141 126 144" stroke={TONGUE} strokeWidth={2} strokeLinecap="round"/> : null}
    </G>;
}

export function mouth(m: MouthShape, o: MouthOpts) {
    if (o.angry) return angryMouth(m, o.lip);
    const w = o.width ?? 3.5;
    const line = (d: string, sw = w) => (
        <Path d={d} stroke={o.lip} strokeWidth={sw} strokeLinecap="round" fill="none" />
    );
    const edge = o.outline ? { stroke: o.lip, strokeWidth: 2 } : {};
    switch (m) {
        case 'smile': return line(o.smile ?? 'M109 133 Q120 142 131 133');
        case 'hmm': return line(o.hmm ?? 'M111 136 Q116 133 121 135 Q126 137 130 134');
        case 'rest': return line(o.rest ?? 'M110 134 Q120 139 130 134');
        case 'm': return line('M110 135 Q120 133 130 135', w + 1);
        case 'frown': return line('M110 139 Q120 131 130 139');
        case 'smirk': return line('M110 136 Q121 139 131 130');
        case 'wobble': return line('M109 138 Q112.5 134.5 116 137 Q120 140 124 137 Q127.5 134.5 131 138', w - 0.5);
        case 'sleep': return <Ellipse cx={121} cy={137} rx={3.5} ry={2.6} fill={DARK} />;
        case 'a':
            return (
                <G>
                    <Path d="M107 130 Q120 127 133 130 Q131 147 120 148 Q109 147 107 130 Z" fill={DARK} {...edge} />
                    <Path d="M112 142 Q120 137 128 142 Q125 148 120 148 Q115 148 112 142 Z" fill={TONGUE} />
                    <Path d="M109 130.5 Q120 128 131 130.5 L130 133.5 Q120 132 110 133.5 Z" fill="#fff" />
                </G>
            );
        case 'e':
            return (
                <G>
                    <Path d="M106 131 Q120 129 134 131 Q129 141 120 141 Q111 141 106 131 Z" fill={DARK} {...edge} />
                    <Path d="M108 131.5 Q120 130 132 131.5 L131 134 Q120 133 109 134 Z" fill="#fff" />
                </G>
            );
        case 'o':
            return (
                <G>
                    <Ellipse cx={120} cy={136} rx={7} ry={8.5} fill={DARK} {...edge} />
                    <Ellipse cx={120} cy={140.5} rx={4} ry={3} fill={TONGUE} />
                </G>
            );
        case 'f':
            return (
                <G>
                    <Path d="M109 132 Q120 130 131 132 Q128 140 120 140 Q112 140 109 132 Z" fill={DARK} {...edge} />
                    <Rect x={112} y={131} width={16} height={4.5} rx={1.5} fill="#fff" />
                </G>
            );
        case 'grin':
            return (
                <G>
                    <Path d="M105 130 Q120 136 135 130 Q132 149 120 150 Q108 149 105 130 Z" fill={DARK} {...edge} />
                    <Path d="M111 143 Q120 139 129 143 Q125 150 120 150 Q115 150 111 143 Z" fill={TONGUE} />
                    <Path d="M107 131 Q120 136.5 133 131 L132 134.5 Q120 139 108 134.5 Z" fill="#fff" />
                </G>
            );
        case 'grit':
            return (
                <G>
                    <Path d="M106 133 Q120 129 134 133 L132 141 Q120 139 108 141 Z" fill="#fff" stroke={o.lip} strokeWidth={2.2} strokeLinejoin="round" />
                    <G stroke={o.lip} strokeWidth={1.4} strokeLinecap="round">
                        <Path d="M107 136.5 Q120 134 133 136.5" />
                        <Path d="M113 131.5 V140.5" /><Path d="M120 130.5 V139.5" /><Path d="M127 131.5 V140.5" />
                    </G>
                </G>
            );
        case 'shock':
            return (
                <G>
                    <Ellipse cx={120} cy={139} rx={9} ry={11} fill={DARK} {...edge} />
                    <Ellipse cx={120} cy={145} rx={5.5} ry={3.5} fill={TONGUE} />
                </G>
            );
    }
}

const BROW_L = { cx: 102, cy: 89 };
const BROW_R = { cx: 138, cy: 88 };

function browTransform(shape: BrowShape, side: 'l' | 'r'): string | undefined {
    const c = side === 'l' ? BROW_L : BROW_R;
    const s = side === 'l' ? 1 : -1;
    switch (shape) {
        case 'think': return side === 'r' ? 'translate(0 -5)' : undefined;
        case 'up': return 'translate(0 -6)';
        // Inner ends down: a scowl.
        case 'angry': return `translate(0 3) rotate(${16 * s} ${c.cx} ${c.cy})`;
        // Inner ends up: worried.
        case 'sad': return `translate(0 -2) rotate(${-14 * s} ${c.cx} ${c.cy})`;
        case 'skeptic':
            return side === 'l' ? `translate(0 2) rotate(8 ${c.cx} ${c.cy})` : `translate(0 -7) rotate(-6 ${c.cx} ${c.cy})`;
        default: return undefined;
    }
}

/** Both brows, moved together for the mood. */
function brows(shape: BrowShape, left: ReactNode, right: ReactNode) {
    const l = browTransform(shape, 'l');
    const r = browTransform(shape, 'r');
    return (
        <G>
            {l ? <G transform={l}>{left}</G> : left}
            {r ? <G transform={r}>{right}</G> : right}
        </G>
    );
}

interface HandPalette { skin: string; crease: string; sleeve: string; cuff: string }
type HandGesture = 'open' | 'point' | 'pinch' | 'grip' | 'listen' | 'flip';

/** One continuous silhouette: fingers share a palm and a tapered wrist. */
function hand(o: HandPalette, gesture: HandGesture, transform: string) {
    const outlines: Record<HandGesture, string> = {
        open: 'M-9 26 L-10 18 C-14 11 -16 4 -17 -4 L-22 -17 Q-24 -22 -20 -24 Q-17 -25 -15 -20 L-10 -11 L-12 -35 Q-12 -40 -8 -40 Q-4 -40 -4 -35 L-3 -19 L-2 -43 Q-2 -48 2 -48 Q6 -48 6 -43 L6 -20 L8 -38 Q8 -42 12 -41 Q15 -40 14 -36 L12 -15 L16 -29 Q18 -33 21 -31 Q24 -30 22 -25 L18 2 Q16 11 10 19 L9 26 Z',
        point: 'M-10 26 L-11 19 C-16 11 -17 2 -14 -6 L-12 -40 Q-12 -46 -8 -46 Q-4 -46 -4 -40 L-3 -16 Q2 -20 7 -15 Q12 -18 16 -12 Q22 -12 22 -4 L20 10 Q17 20 10 25 L10 28 Z',
        pinch: 'M-10 26 L-11 19 C-15 12 -17 4 -16 -3 C-15 -14 -8 -27 -1 -31 Q3 -33 6 -29 Q9 -26 5 -21 L-3 -11 C1 -9 5 -13 9 -19 Q13 -24 17 -20 Q20 -16 16 -9 L12 0 C21 -4 24 4 20 12 Q17 20 10 25 L10 28 Z',
        grip: 'M-10 26 L-11 19 C-16 14 -19 3 -16 -5 Q-13 -11 -8 -8 Q-5 -17 1 -14 Q6 -18 11 -12 Q17 -14 21 -7 C25 4 20 17 11 24 L10 28 Z',
        listen: 'M-9 26 L-10 19 C-16 9 -18 -4 -15 -17 C-14 -27 -9 -37 -4 -39 Q1 -41 3 -37 Q4 -33 1 -27 L-2 -16 Q0 -27 5 -34 Q8 -38 12 -35 Q15 -32 11 -26 L7 -14 Q12 -24 16 -25 Q21 -25 21 -21 Q21 -17 15 -10 L12 -3 Q18 -8 21 -3 Q24 1 19 7 C18 15 15 21 9 26 Z',
        // A fist, back of the hand to you, the middle finger up.
        flip: 'M-10 26 L-11 19 C-17 14 -20 4 -18 -5 Q-16 -13 -9 -12 Q-5 -14 -3.5 -11 L-3.5 -38 Q-3.5 -45 1.5 -45 Q6.5 -45 6.5 -38 L6.5 -12 Q10 -16 15 -11 Q20 -13 22 -6 C26 5 21 17 11 24 L10 28 Z',
    };
    const creases: Record<HandGesture, string> = {
        open: 'M-10 -11 Q-3 -8 -2 2 M-9 7 Q0 1 10 4 M-3 -19 L-2 -8 M6 -20 L5 -8 M12 -15 L10 -6',
        point: 'M-13 -3 Q-5 -8 3 0 Q7 5 3 10 M-3 -16 L-2 -4 M7 -15 L7 -5 M16 -12 L15 -3',
        pinch: 'M-3 -11 Q2 -6 7 -8 M12 0 Q7 3 3 8 M-10 8 Q-4 9 -1 15',
        grip: 'M-15 -2 Q-7 -8 0 -1 Q4 3 0 8 M-7 -8 L-5 -2 M2 -12 L4 -4 M11 -10 L13 -3 M-7 12 Q1 8 9 10',
        listen: 'M-2 -16 L-4 -5 M7 -14 L4 -4 M12 -3 Q7 0 6 6 M-8 6 Q-3 3 1 6',
        flip: 'M-17 -1 Q-8 -7 -1 0 Q3 4 -1 9 M-8 -12 L-6 -4 M6.5 -12 L7.5 -4 M15 -11 L16 -4 M-2.5 -22 Q1.5 -20.5 5.5 -22 M-2.5 -31 Q1.5 -29.5 5.5 -31 M-1 -40.5 Q1.5 -43.5 4 -40.5',
    };
    return <G transform={transform}>
        <Path d={outlines[gesture]} fill={o.skin}/>
        <Path d={creases[gesture]} fill="none" stroke={o.crease} strokeWidth={1.35} strokeOpacity={0.6} strokeLinecap="round" strokeLinejoin="round"/>
    </G>;
}

function sleeve(o: HandPalette, wrist = 186) {
    return <G>
        <Path d={`M32 240 Q37 212 45 ${wrist} Q59 ${wrist - 4} 74 ${wrist} Q77 212 81 240 Z`} fill={o.sleeve}/>
        <Path d={`M45 ${wrist} Q59 ${wrist + 3} 74 ${wrist} L75 ${wrist + 7} Q59 ${wrist + 11} 44 ${wrist + 7} Z`} fill={o.cuff}/>
    </G>;
}

function listenArm(o: HandPalette) {
    return <G>
        <Path d="M27 240 Q34 206 44 169 L65 171 Q67 208 76 240 Z" fill={o.sleeve}/>
        <Path d="M45 173 L48 146 Q57 143 64 147 L64 174 Z" fill={o.skin}/>
        {hand(o, 'listen', 'translate(56 129) rotate(8) scale(.68)')}
        <Path d="M43 168 Q54 171 66 170 L67 178 Q54 180 42 176 Z" fill={o.cuff}/>
    </G>;
}

function talkingArm(o: HandPalette, gesture: HandGesture, jewellery = false) {
    return <G>
        {sleeve(o)}
        <Path d="M48 188 L49 174 Q59 169 69 174 L70 188 Z" fill={o.skin}/>
        {hand(o, gesture, `translate(59 165) rotate(${gesture === 'pinch' ? 9 : -5}) scale(.76)`)}
        <Path d="M45 184 Q59 188 74 184 L75 191 Q59 195 44 191 Z" fill={o.cuff}/>
        {jewellery ? <Path d="M44 197 Q60 201 76 197" stroke={o.cuff} strokeWidth={3} fill="none"/> : null}
    </G>;
}

/** The talking arm's place, the hand raised beside the face: the middle finger. */
function flipArm(o: HandPalette) {
    return <G>
        {sleeve(o)}
        <Path d="M48 188 L49 174 Q59 169 69 174 L70 188 Z" fill={o.skin}/>
        {hand(o, 'flip', 'translate(60 160) rotate(4) scale(.9)')}
        <Path d="M45 184 Q59 188 74 184 L75 191 Q59 195 44 191 Z" fill={o.cuff}/>
    </G>;
}

function thinkingArm(o: HandPalette, beard = false) {
    return <G>
        <Path d="M145 240 L192 240 Q176 210 151 191 L132 202 Q143 220 145 240 Z" fill={o.sleeve}/>
        <Path d="M133 199 Q142 193 151 190 L157 197 Q145 204 138 208 Z" fill={o.cuff}/>
        {hand(o, beard ? 'grip' : 'point', beard ? 'translate(129 186) rotate(-55) scale(.65)' : 'translate(139 175) rotate(-27) scale(.63)')}
    </G>;
}

/** A relaxed, gently open hand: four close fingers, one thumb, no prop grip. */
function relaxedTalkingArm(o: HandPalette, bracelets = false) {
    return <G>
        <Path d="M32 240 Q37 213 47 187 L71 187 Q78 215 82 240 Z" fill={o.sleeve}/>
        <Path d="M49 189 L49 175 C43 170 40 161 43 157 Q46 153 50 160 L51 164 L50 144 Q50 139 54 139 Q58 139 58 144 L58 154 L58 138 Q58 134 62 135 Q66 135 65 140 L65 155 L66 143 Q66 139 69 140 Q72 140 71 145 L71 159 L73 152 Q74 149 77 151 Q79 152 77 157 L74 169 Q72 176 68 179 L69 189 Z" fill={o.skin}/>
        <Path d="M51 164 Q56 160 60 165 M58 154 L58 159 M65 155 L65 160 M71 159 L69 164" stroke={o.crease} strokeOpacity={0.48} strokeWidth={1.2} strokeLinecap="round" fill="none"/>
        <Path d="M46 186 Q58 189 72 186 L73 194 Q59 197 45 194 Z" fill={o.cuff}/>
        {bracelets ? <Path d="M44 199 Q58 203 75 199" fill="none" stroke={o.cuff} strokeWidth={2.6}/> : null}
    </G>;
}

/** Small curled fingers beneath the chin, with the thumb across the palm. */
function relaxedThinkingArm(o: HandPalette) {
    return <G>
        <Path d="M145 240 L192 240 Q176 210 155 190 L137 201 Q146 221 145 240 Z" fill={o.sleeve}/>
        <Path d="M138 199 L133 186 C126 182 123 175 126 168 Q129 164 133 167 Q134 161 139 164 Q143 162 146 167 Q152 166 154 172 C159 180 153 189 150 193 L155 197 Z" fill={o.skin}/>
        <Path d="M128 174 Q135 169 141 174 Q145 177 141 180 M134 168 L136 173 M142 168 L144 173" fill="none" stroke={o.crease} strokeOpacity={0.48} strokeWidth={1.2} strokeLinecap="round"/>
        <Path d="M135 198 L151 189 L157 197 L139 207 Z" fill={o.cuff}/>
    </G>;
}

// ─── Solon (default) ──────────────────────────────────────────────────────

/**
 * A pointed laurel leaf at (cx, cy), turned `deg` degrees, as plain path data.
 * The rotation is baked in on purpose: react-native-svg recycles native Path
 * views, and a Path that carried a `transform` hands it to the next Path that
 * reuses the view (it showed up as stray wrinkle lines floating by Shifu's hat).
 */
function leaf(cx: number, cy: number, deg: number): string {
    const a = (deg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const pt = (x: number, y: number) => `${(cx + x * c - y * s).toFixed(2)} ${(cy + x * s + y * c).toFixed(2)}`;
    return `M${pt(-8, 0)} Q${pt(-2, -4.4)} ${pt(8, 0)} Q${pt(-2, 4.4)} ${pt(-8, 0)} Z`;
}

const solon: CharacterArt = {
    disc: '#10b981',
    fx: '#ffffff',
    talkOrigin: '25% 98%',
    talkMotion: 'gesture',
    armListen: listenArm({ skin: '#D8A47A', crease: '#BF8A5F', sleeve: '#1D2B4F', cuff: '#2B3E6B' }),
    armFlip: flipArm({ skin: '#D8A47A', crease: '#BF8A5F', sleeve: '#1D2B4F', cuff: '#2B3E6B' }),
    face: { cx: 120, cy: 104, rx: 46, ry: 52 },
    body: (
        <G>
            <Path d="M105 136 H135 V180 H105 Z" fill="#BF8A5F" />
            <Path d="M24 240 C28 200 60 178 104 171 Q120 186 136 171 C180 178 212 200 216 240 Z" fill="#1D2B4F" />
            <Path d="M104 171 Q120 186 136 171 L141 175 Q120 196 99 175 Z" fill="#2B3E6B" />
        </G>
    ),
    back: (
        <G>
            <Path d="M70 104 C64 64 88 40 120 40 C152 40 176 64 170 104 Z" fill="#2B211C" />
            <Circle cx={74} cy={110} r={10} fill="#D8A47A" />
            <Circle cx={166} cy={110} r={10} fill="#D8A47A" />
        </G>
    ),
    skull: (
        <G>
            <Ellipse cx={120} cy={104} rx={46} ry={52} fill="#D8A47A" />
            <Path d="M75 104 C74 142 94 168 120 168 C146 168 166 142 165 104 C162 118 154 128 142 128 Q120 122 98 128 C86 128 78 118 75 104 Z" fill="#2B211C" />
            <Ellipse cx={120} cy={136} rx={14} ry={8.5} fill="#D8A47A" />
            <G fill="#2B211C">
                <Circle cx={86} cy={72} r={14} /><Circle cx={102} cy={60} r={15} /><Circle cx={120} cy={56} r={16} />
                <Circle cx={138} cy={60} r={15} /><Circle cx={154} cy={72} r={14} /><Circle cx={77} cy={87} r={9} /><Circle cx={163} cy={87} r={9} />
            </G>
            <G fill="#E9C46A">
                <Path d={leaf(80, 80, -62)} />
                <Path d={leaf(85, 66, -42)} />
                <Path d={leaf(96, 55, -20)} />
                <Path d={leaf(160, 80, 62)} />
                <Path d={leaf(155, 66, 42)} />
                <Path d={leaf(144, 55, 20)} />
            </G>
        </G>
    ),
    features: (f) => (
        <G>
            <Circle cx={92} cy={119} r={6} fill="#E07A5F" opacity={0.22} />
            <Circle cx={148} cy={119} r={6} fill="#E07A5F" opacity={0.22} />
            {brows(
                f.brows,
                <Path d="M93 90 Q102 86 111 89" stroke="#2B211C" strokeWidth={4} strokeLinecap="round" fill="none" />,
                <Path d="M129 89 Q138 86 147 90" stroke="#2B211C" strokeWidth={4} strokeLinecap="round" fill="none" />,
            )}
            {eyes(f.eyes, { pupil: '#221815', skin: '#D8A47A' }, f.gaze)}
            <Path d="M120 109 Q115 119 119 122 Q122 123 125 121" stroke="#B07A52" strokeWidth={2.5} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { angry: f.brows === 'angry', lip: '#5b2a22' })}
            <Path d="M102 129 Q111 123 120 127 Q129 123 138 129 Q130 132 120 130 Q110 132 102 129 Z" fill="#2B211C" />
        </G>
    ),
    armThink: thinkingArm({ skin: '#D8A47A', crease: '#BF8A5F', sleeve: '#1D2B4F', cuff: '#2B3E6B' }),
    armTalk: talkingArm({ skin: '#D8A47A', crease: '#BF8A5F', sleeve: '#1D2B4F', cuff: '#2B3E6B' }, 'open'),
};

// ─── African Mum ──────────────────────────────────────────────────────────

const africanMum: CharacterArt = {
    disc: '#F5A524',
    fx: '#ffffff',
    talkOrigin: '25% 83%',
    talkMotion: 'shake',
    armListen: listenArm({ skin: '#8A5431', crease: '#6E3F22', sleeve: '#2350C8', cuff: '#FFCE4F' }),
    armFlip: flipArm({ skin: '#8A5431', crease: '#6E3F22', sleeve: '#2350C8', cuff: '#FFCE4F' }),
    face: { cx: 120, cy: 106, rx: 47, ry: 51 },
    body: (
        <G>
            <Path d="M105 136 H135 V180 H105 Z" fill="#6E3F22" />
            <Path d="M24 240 C28 200 60 178 102 171 Q120 198 138 171 C180 178 212 200 216 240 Z" fill="#2350C8" />
            <G fill="none" stroke="#FFCE4F" strokeWidth={2}><Circle cx={56} cy={214} r={11} /><Circle cx={186} cy={212} r={11} /></G>
            <G fill="#FFCE4F">
                <Circle cx={56} cy={214} r={6} /><Circle cx={186} cy={212} r={6} /><Circle cx={96} cy={230} r={5} />
                <Circle cx={146} cy={230} r={5} /><Circle cx={121} cy={212} r={4} />
            </G>
            <G fill="#FF7A59">
                <Path d="M80 196 l7 7 -7 7 -7 -7 Z" /><Path d="M162 196 l7 7 -7 7 -7 -7 Z" /><Path d="M38 232 l6 6 -6 6 -6 -6 Z" />
                <Path d="M202 232 l6 6 -6 6 -6 -6 Z" /><Path d="M121 226 l6 6 -6 6 -6 -6 Z" />
            </G>
            <G fill="#FFCE4F">
                <Circle cx={106} cy={174} r={3.4} /><Circle cx={110} cy={180} r={3.4} /><Circle cx={115} cy={184} r={3.4} />
                <Circle cx={121} cy={186} r={3.4} /><Circle cx={127} cy={184} r={3.4} /><Circle cx={132} cy={180} r={3.4} />
                <Circle cx={136} cy={174} r={3.4} />
            </G>
        </G>
    ),
    back: (
        <G>
            <Circle cx={74} cy={112} r={9} fill="#8A5431" />
            <Circle cx={166} cy={112} r={9} fill="#8A5431" />
            <G fill="none" stroke="#FFCE4F" strokeWidth={3}><Circle cx={72} cy={130} r={8} /><Circle cx={168} cy={130} r={8} /></G>
        </G>
    ),
    skull: (
        <G>
            <Ellipse cx={120} cy={106} rx={47} ry={51} fill="#8A5431" />
            <Path d="M150 34 C166 6 206 6 214 26 C200 22 186 30 176 48 Z" fill="#1A3C9E" />
            <G stroke="#FFCE4F" strokeWidth={2} strokeLinecap="round" fill="none">
                <Path d="M168 32 C180 20 194 16 206 20" /><Path d="M164 40 C176 28 190 24 202 27" />
            </G>
            <Path d="M70 90 C56 58 72 20 112 14 C148 8 182 20 194 46 C202 64 192 80 170 88 C154 78 136 74 120 74 C102 74 86 80 70 90 Z" fill="#2350C8" />
            <G stroke="#1A3C9E" strokeWidth={3} strokeLinecap="round" fill="none">
                <Path d="M84 78 C82 54 98 32 126 26" /><Path d="M102 74 C104 54 122 38 152 34" /><Path d="M124 72 C132 56 154 46 184 50" />
            </G>
            <G fill="#FFCE4F">
                <Circle cx={96} cy={46} r={4} /><Circle cx={142} cy={24} r={3.5} /><Circle cx={172} cy={64} r={4} />
                <Circle cx={114} cy={60} r={3} /><Circle cx={152} cy={62} r={3} />
            </G>
            <Path d="M72 88 C88 78 104 74 120 74 C138 74 154 78 170 88" stroke="#FFCE4F" strokeWidth={3.5} strokeLinecap="round" fill="none" />
        </G>
    ),
    features: (f) => (
        <G>
            <Circle cx={92} cy={122} r={7} fill="#FF7A59" opacity={0.28} />
            <Circle cx={148} cy={122} r={7} fill="#FF7A59" opacity={0.28} />
            {brows(
                f.brows,
                <Path d="M92 90 Q101 85 111 88" stroke="#2a160c" strokeWidth={4} strokeLinecap="round" fill="none" />,
                <Path d="M129 88 Q139 85 148 90" stroke="#2a160c" strokeWidth={4} strokeLinecap="round" fill="none" />,
            )}
            {eyes(f.eyes, { pupil: '#1b0f0a', lash: '#1b0f0a', skin: '#8A5431' }, f.gaze)}
            <Path d="M118 108 Q116 116 114 120" stroke="#6E3F22" strokeWidth={2} strokeLinecap="round" fill="none" />
            <Path d={f.brows === 'angry' ? 'M112 122 Q120 124 128 122' : 'M112 121 Q120 127 128 121'} stroke="#5E331A" strokeWidth={2.6} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { angry: f.brows === 'angry', lip: '#5A2014', outline: true, width: 4 })}
        </G>
    ),
    armThink: thinkingArm({ skin: '#8A5431', crease: '#6E3F22', sleeve: '#2350C8', cuff: '#FFCE4F' }),
    armTalk: talkingArm({ skin: '#8A5431', crease: '#6E3F22', sleeve: '#2350C8', cuff: '#FFCE4F' }, 'open', true),
};

// ─── Desi Aunty ───────────────────────────────────────────────────────────

const desiAunty: CharacterArt = {
    disc: '#17A398',
    fx: '#ffffff',
    talkOrigin: '25% 77%',
    talkMotion: 'twist',
    armListen: listenArm({ skin: '#C48A5E', crease: '#9A6440', sleeve: '#7E1E45', cuff: '#F2BE4A' }),
    armFlip: flipArm({ skin: '#C48A5E', crease: '#9A6440', sleeve: '#7E1E45', cuff: '#F2BE4A' }),
    face: { cx: 120, cy: 105, rx: 45, ry: 51 },
    body: (
        <G>
            <Path d="M50 120 C46 66 82 36 120 36 C158 36 194 66 190 120 C192 160 200 204 208 240 L32 240 C40 204 48 160 50 120 Z" fill="#A3245A" />
            <Path d="M106 136 H134 V180 H106 Z" fill="#A56F45" />
            <Path d="M30 240 C34 202 62 180 104 172 Q120 192 136 172 C178 180 206 202 210 240 Z" fill="#7E1E45" />
            <Path d="M136 172 C170 176 200 196 210 240 L150 240 C150 214 142 190 136 172 Z" fill="#C92F6B" />
            <Path d="M136 172 C142 190 150 214 150 240" stroke="#F2BE4A" strokeWidth={5} fill="none" />
        </G>
    ),
    skull: (
        <G>
            <Ellipse cx={120} cy={105} rx={45} ry={51} fill="#C48A5E" />
            <Path d="M76 104 C74 72 94 54 120 54 C146 54 166 72 164 104 C158 84 142 72 122 70 L120 62 L118 70 C98 72 82 84 76 104 Z" fill="#231917" />
            <Path d="M124 66 C142 70 154 80 160 94" stroke="#A39A93" strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <Path d="M66 120 C64 80 88 50 120 50 C152 50 176 80 174 120" stroke="#C92F6B" strokeWidth={18} fill="none" />
            <Path d="M75 120 C74 86 94 59 120 59 C146 59 166 86 165 120" stroke="#F2BE4A" strokeWidth={4} fill="none" />
            <G fill="#F2BE4A">
                <Path d="M72 124 Q79 114 86 124 Z" /><Circle cx={79} cy={117} r={2.2} /><Circle cx={74} cy={128} r={1.8} />
                <Circle cx={79} cy={129.5} r={1.8} /><Circle cx={84} cy={128} r={1.8} />
                <Path d="M154 124 Q161 114 168 124 Z" /><Circle cx={161} cy={117} r={2.2} /><Circle cx={156} cy={128} r={1.8} />
                <Circle cx={161} cy={129.5} r={1.8} /><Circle cx={166} cy={128} r={1.8} />
            </G>
        </G>
    ),
    features: (f) => (
        <G>
            <Circle cx={92} cy={123} r={6.5} fill="#E06C7E" opacity={0.25} />
            <Circle cx={148} cy={123} r={6.5} fill="#E06C7E" opacity={0.25} />
            {brows(
                f.brows,
                <Path d="M92 89 Q101 83 111 87" stroke="#231917" strokeWidth={3.5} strokeLinecap="round" fill="none" />,
                <Path d="M129 87 Q139 83 148 89" stroke="#231917" strokeWidth={3.5} strokeLinecap="round" fill="none" />,
            )}
            {eyes(f.eyes, { pupil: '#221815', lash: '#221815', skin: '#C48A5E' }, f.gaze)}
            <G fill="none" stroke="#D29F45" strokeWidth={2.6}>
                <Rect x={89} y={95} width={26} height={20} rx={8} /><Rect x={125} y={95} width={26} height={20} rx={8} />
                <Path d="M115 103 Q120 99 125 103" /><Path d="M89 101 L80 99" /><Path d="M151 101 L160 99" />
            </G>
            <Path d="M80 100 C74 128 80 156 92 176" stroke="#F2BE4A" strokeWidth={1.6} strokeDasharray="2 3" fill="none" />
            <Path d="M160 100 C166 128 160 156 148 176" stroke="#F2BE4A" strokeWidth={1.6} strokeDasharray="2 3" fill="none" />
            <Path d="M119 110 Q115 119 118 122 Q121 124 125 121" stroke="#9A6440" strokeWidth={2.4} strokeLinecap="round" fill="none" />
            <Circle cx={126.5} cy={119} r={2} fill="#F2BE4A" />
            {mouth(f.mouth, { angry: f.brows === 'angry', lip: '#9C2B4E', outline: true, width: 4 })}
        </G>
    ),
    armThink: relaxedThinkingArm({ skin: '#C48A5E', crease: '#9A6440', sleeve: '#7E1E45', cuff: '#F2BE4A' }),
    armTalk: relaxedTalkingArm({ skin: '#C48A5E', crease: '#9A6440', sleeve: '#7E1E45', cuff: '#F2BE4A' }, true),
};

// ─── Posh Banker ──────────────────────────────────────────────────────────

const poshBanker: CharacterArt = {
    disc: '#8C2F45',
    fx: '#ffffff',
    talkOrigin: '25% 98%',
    talkMotion: 'pen',
    armListen: listenArm({ skin: '#F1C6A8', crease: '#D9A385', sleeve: '#1E2A48', cuff: '#F4F4F2' }),
    armFlip: flipArm({ skin: '#F1C6A8', crease: '#D9A385', sleeve: '#1E2A48', cuff: '#F4F4F2' }),
    face: { cx: 120, cy: 104, rx: 43, ry: 54 },
    body: (
        <G>
            <Path d="M106 138 H134 V180 H106 Z" fill="#D9A385" />
            <Path d="M24 240 C28 200 60 178 104 170 L120 204 L136 170 C180 178 212 200 216 240 Z" fill="#1E2A48" />
            <G stroke="#34466F" strokeWidth={1.5}>
                <Path d="M48 200 V240" /><Path d="M62 190 V240" /><Path d="M76 184 V240" />
                <Path d="M164 184 V240" /><Path d="M178 190 V240" /><Path d="M192 200 V240" />
            </G>
            <Path d="M104 170 L120 204 L136 170 Z" fill="#F4F4F2" />
            <Path d="M115 178 H125 L123 188 H117 Z" fill="#D9A93B" />
            <Path d="M117 188 H123 L124.5 198 H115.5 Z" fill="#D9A93B" />
            <G fill="#8C2F45"><Circle cx={120} cy={192} r={1.3} /><Circle cx={118.5} cy={196} r={1.1} /><Circle cx={121.5} cy={196} r={1.1} /></G>
            <Path d="M104 170 L112 184 L119 176 Z" fill="#fff" />
            <Path d="M136 170 L128 184 L121 176 Z" fill="#fff" />
            <Path d="M104 170 L90 178 L110 222 L117 196 Z" fill="#16203A" />
            <Path d="M136 170 L150 178 L130 222 L123 196 Z" fill="#16203A" />
            <Path d="M158 206 L180 200 L179 208 L159 212 Z" fill="#F4F4F2" />
            <Path d="M161 206 L166 196 L171 204 L175 198 L178 203 Z" fill="#C8384E" />
            <Circle cx={120} cy={226} r={2.6} fill="#0F1628" />
        </G>
    ),
    back: (
        <G>
            <Circle cx={77} cy={110} r={9} fill="#F1C6A8" />
            <Circle cx={163} cy={110} r={9} fill="#F1C6A8" />
        </G>
    ),
    skull: (
        <G>
            <Ellipse cx={120} cy={104} rx={43} ry={54} fill="#F1C6A8" />
            <Path d="M77 102 C70 60 96 40 126 42 C154 44 172 64 165 102 C162 86 156 74 144 68 C124 60 98 66 88 82 C84 88 80 94 77 102 Z" fill="#3A2E28" />
            <Path d="M77 102 C76 92 78 84 82 78 L88 84 C84 90 80 96 77 102 Z" fill="#A7A9AC" />
            <Path d="M165 102 C166 92 165 82 160 74 L154 80 C158 88 162 94 165 102 Z" fill="#A7A9AC" />
            <Path d="M98 50 C94 60 90 70 88 82" stroke="#241c18" strokeWidth={2} strokeLinecap="round" fill="none" />
            <Path d="M106 52 C124 46 146 50 158 62" stroke="#5B4A40" strokeWidth={3} strokeLinecap="round" fill="none" />
        </G>
    ),
    features: (f) => (
        <G>
            <Circle cx={93} cy={122} r={6} fill="#E58A8A" opacity={0.18} />
            <Circle cx={147} cy={122} r={6} fill="#E58A8A" opacity={0.18} />
            {brows(
                f.brows,
                <Path d="M92 90 L111 89" stroke="#3A2E28" strokeWidth={4} strokeLinecap="round" fill="none" />,
                <Path d="M129 86 Q138 79 148 84" stroke="#3A2E28" strokeWidth={4} strokeLinecap="round" fill="none" />,
            )}
            {f.eyes === 'open' ? (
                // Half-lidded and faintly appalled; the right eye is the raised-brow side.
                <G>
                    <Ellipse cx={102} cy={105} rx={8} ry={8} fill="#fff" />
                    <Ellipse cx={138} cy={105} rx={8} ry={8.5} fill="#fff" />
                    <Circle cx={103 + f.gaze.x * 2.4} cy={107} r={4.5} fill="#221815" />
                    <Circle cx={139 + f.gaze.x * 2.4} cy={106} r={4.5} fill="#221815" />
                    <Circle cx={104 + f.gaze.x * 2.4} cy={105} r={1.3} fill="#fff" />
                    <Circle cx={140 + f.gaze.x * 2.4} cy={104} r={1.3} fill="#fff" />
                    {/* The lid only covers the eye, and stays flat (unlit) so it
                        matches the skin round it instead of reading as a patch. */}
                    <Path d="M93.4 104.5 C93.4 94.4 110.6 94.4 110.6 104.5 Q102 99 93.4 104.5 Z" fill="#F1C6A8" opacity={0.999} />
                    <Path d="M93.4 104.5 Q102 99 110.6 104.5" stroke="#3A2E28" strokeWidth={2.2} strokeLinecap="round" fill="none" />
                    <Path d="M129 101 Q138 96 147 101" stroke="#3A2E28" strokeWidth={2.2} strokeLinecap="round" fill="none" />
                </G>
            ) : eyes(f.eyes, { pupil: '#221815', skin: '#F1C6A8', lash: f.eyes === 'closed' ? '#3A2E28' : undefined }, f.gaze)}
            <Path d="M121 100 Q119 114 115 121 Q119 125 125 122" stroke="#C98F72" strokeWidth={2.4} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { angry: f.brows === 'angry', lip: '#9A4B44', smile: 'M111 136 Q122 138 130 131', hmm: 'M112 135 L128 135', rest: 'M111 134 Q120 137 129 134' })}
        </G>
    ),
    armThink: relaxedThinkingArm({ skin: '#F1C6A8', crease: '#D9A385', sleeve: '#1E2A48', cuff: '#F4F4F2' }),
    armTalk: relaxedTalkingArm({ skin: '#F1C6A8', crease: '#D9A385', sleeve: '#1E2A48', cuff: '#F4F4F2' }),
};

// ─── Gen Z Bestie ─────────────────────────────────────────────────────────

const genZBestie: CharacterArt = {
    disc: '#C5EE4F',
    fx: '#1F2A12',
    talkOrigin: '25% 98%',
    talkMotion: 'bounce',
    armListen: listenArm({ skin: '#E6B18A', crease: '#C2845B', sleeve: '#7FC1FF', cuff: '#5BA4EA' }),
    armFlip: flipArm({ skin: '#E6B18A', crease: '#C2845B', sleeve: '#7FC1FF', cuff: '#5BA4EA' }),
    face: { cx: 120, cy: 105, rx: 45, ry: 50 },
    body: (
        <G>
            <Path d="M106 136 H134 V180 H106 Z" fill="#CC9468" />
            <Path d="M20 240 C24 198 58 174 104 168 L136 168 C182 174 216 198 220 240 Z" fill="#7FC1FF" />
            <Path d="M84 176 Q120 196 156 176 L160 186 Q120 210 80 186 Z" fill="#5BA4EA" />
            <G stroke="#fff" strokeWidth={3} strokeLinecap="round"><Path d="M108 194 L105 220" /><Path d="M132 194 L135 220" /></G>
            <G fill="#fff"><Rect x={102} y={219} width={6} height={8} rx={2} /><Rect x={132} y={219} width={6} height={8} rx={2} /></G>
            <Circle cx={174} cy={216} r={9} fill="#FFE066" />
            <G fill="#3b2f00"><Circle cx={171} cy={214} r={1.3} /><Circle cx={177} cy={214} r={1.3} /></G>
            <Path d="M170 218 Q174 221 178 218" stroke="#3b2f00" strokeWidth={1.4} strokeLinecap="round" fill="none" />
        </G>
    ),
    armRest: (
        <G>
            <Path d="M146 240 L198 240 L184 206 L150 208 Z" fill="#7FC1FF" />
            <G transform="rotate(-12 160 204)">
                <Rect x={146} y={176} width={28} height={48} rx={6} fill="#FF8EC7" />
                <Rect x={150} y={180} width={11} height={13} rx={3.5} fill="#E86FAE" />
                <Circle cx={166} cy={210} r={4} fill="#fff" opacity={0.7} />
            </G>
            <Path d="M144 214 C142 204 150 198 158 200 L176 204 C182 208 182 218 176 222 L152 224 C148 222 144 218 144 214 Z" fill="#E6B18A" />
        </G>
    ),
    back: (
        <G>
            <Circle cx={80} cy={54} r={21} fill="#B48CF2" />
            <Circle cx={160} cy={54} r={21} fill="#B48CF2" />
            <G stroke="#9469DB" strokeWidth={2.5} strokeLinecap="round" fill="none">
                <Path d="M72 50 C74 42 86 42 88 52 C88 60 78 62 76 56" /><Path d="M168 50 C166 42 154 42 152 52 C152 60 162 62 164 56" />
            </G>
            <Path d="M72 108 C66 66 92 44 120 44 C148 44 174 66 168 108 L172 150 L156 142 L84 142 L68 150 Z" fill="#9469DB" />
            <Circle cx={75} cy={110} r={9} fill="#E6B18A" />
            <Circle cx={165} cy={110} r={9} fill="#E6B18A" />
            <G fill="none" stroke="#E5E7EB" strokeWidth={2.6}><Circle cx={74} cy={126} r={7} /><Circle cx={166} cy={126} r={7} /></G>
        </G>
    ),
    skull: (
        <G>
            <Ellipse cx={120} cy={105} rx={45} ry={50} fill="#E6B18A" />
            <Path d="M75 108 C70 66 94 46 120 46 C146 46 170 66 165 108 C160 92 146 78 132 72 C126 70 122 66 120 62 C118 66 114 70 108 72 C94 78 80 92 75 108 Z" fill="#B48CF2" />
            <G stroke="#9469DB" strokeWidth={2} strokeLinecap="round" fill="none">
                <Path d="M110 54 C98 60 88 74 84 90" /><Path d="M130 54 C142 60 152 74 156 90" />
            </G>
        </G>
    ),
    features: (f) => (
        <G>
            <G fill="#B97A55">
                <Circle cx={100} cy={120} r={1.3} /><Circle cx={106} cy={123} r={1.3} /><Circle cx={96} cy={124} r={1.3} />
                <Circle cx={140} cy={120} r={1.3} /><Circle cx={134} cy={123} r={1.3} /><Circle cx={144} cy={124} r={1.3} />
            </G>
            <Circle cx={91} cy={124} r={7} fill="#FF8EC7" opacity={0.35} />
            <Circle cx={149} cy={124} r={7} fill="#FF8EC7" opacity={0.35} />
            <Path d="M154 108 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6 Z" fill="#fff" />
            {brows(
                f.brows,
                <Path d="M93 89 Q102 85 111 88" stroke="#6B4B3E" strokeWidth={3.5} strokeLinecap="round" fill="none" />,
                <Path d="M129 88 Q138 85 147 89" stroke="#6B4B3E" strokeWidth={3.5} strokeLinecap="round" fill="none" />,
            )}
            {eyes(f.eyes, { pupil: '#3a2418', lash: '#221815', wings: true, skin: '#E6B18A' }, f.gaze)}
            <Path d="M119 112 Q116 119 120 120 Q123 120 124 118" stroke="#C2845B" strokeWidth={2.3} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { angry: f.brows === 'angry', lip: '#C24E6B', outline: true, width: 4, smile: 'M108 132 Q120 144 132 132' })}
        </G>
    ),
    armThink: relaxedThinkingArm({ skin: '#E6B18A', crease: '#C2845B', sleeve: '#7FC1FF', cuff: '#5BA4EA' }),
    armTalk: relaxedTalkingArm({ skin: '#E6B18A', crease: '#C2845B', sleeve: '#7FC1FF', cuff: '#5BA4EA' }),
};

// ─── Wise Shifu ───────────────────────────────────────────────────────────

const wiseShifu: CharacterArt = {
    disc: '#4D5FB0',
    fx: '#ffffff',
    talkOrigin: '25% 98%',
    talkMotion: 'teach',
    armListen: listenArm({ skin: '#EFC8A0', crease: '#D6A57A', sleeve: '#B5523B', cuff: '#8E3A28' }),
    armFlip: flipArm({ skin: '#EFC8A0', crease: '#D6A57A', sleeve: '#B5523B', cuff: '#8E3A28' }),
    thinkStroke: true,
    face: { cx: 120, cy: 106, rx: 45, ry: 50 },
    body: (
        <G>
            <Path d="M106 136 H134 V180 H106 Z" fill="#D6A57A" />
            <Path d="M22 240 C26 198 60 176 104 170 Q120 178 136 170 C180 176 214 198 218 240 Z" fill="#B5523B" />
            <Path d="M120 186 L156 240" stroke="#8E3A28" strokeWidth={4} fill="none" />
            <Path d="M100 166 Q120 176 140 166 L142 180 Q120 192 98 180 Z" fill="#8E3A28" />
            <Path d="M98 180 Q120 192 142 180" stroke="#F2C14E" strokeWidth={2} fill="none" />
            <G stroke="#F2C14E" strokeWidth={3} strokeLinecap="round">
                <Path d="M122 200 H136" /><Path d="M130 212 H144" /><Path d="M138 224 H152" />
            </G>
            <G fill="#F2C14E"><Circle cx={129} cy={200} r={2.6} /><Circle cx={137} cy={212} r={2.6} /><Circle cx={145} cy={224} r={2.6} /></G>
        </G>
    ),
    armRest: (
        <G>
            <Path d="M146 240 L206 240 L188 204 L150 208 Z" fill="#B5523B" />
            <Path d="M150 208 L188 204 L191 213 L152 217 Z" fill="#8E3A28" />
            <Ellipse cx={166} cy={206} rx={16} ry={8} fill="#EFC8A0" />
            <Path d="M150 184 H182 L178 202 Q166 208 154 202 Z" fill="#F7F3EA" />
            <Path d="M151 190 H181" stroke="#4D5FB0" strokeWidth={3} />
            <Ellipse cx={166} cy={184} rx={16} ry={3} fill="#A3B86C" />
            <G stroke="#fff" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.75}>
                <Path d="M160 178 C156 170 164 166 160 158" /><Path d="M171 178 C167 170 175 166 171 158" />
            </G>
        </G>
    ),
    back: (
        <G>
            <Circle cx={75} cy={112} r={9} fill="#EFC8A0" />
            <Circle cx={165} cy={112} r={9} fill="#EFC8A0" />
        </G>
    ),
    skull: (
        <G>
            <Ellipse cx={120} cy={106} rx={45} ry={50} fill="#EFC8A0" />
            <Path d="M60 80 Q120 96 180 80 L180 86 Q120 102 60 86 Z" fill="#000" opacity={0.12} />
            <Path d="M77 88 C72 100 72 112 77 122 L83 104 Z" fill="#F5F2EA" />
            <Path d="M163 88 C168 100 168 112 163 122 L157 104 Z" fill="#F5F2EA" />
            <G stroke="#D6A57A" strokeWidth={1.6} strokeLinecap="round">
                <Path d="M89 104 L84 102" /><Path d="M89 108 L84 109" /><Path d="M151 104 L156 102" /><Path d="M151 108 L156 109" />
            </G>
        </G>
    ),
    features: (f) => (
        <G>
            <Circle cx={92} cy={122} r={6.5} fill="#E8836B" opacity={0.3} />
            <Circle cx={148} cy={122} r={6.5} fill="#E8836B" opacity={0.3} />
            {brows(
                f.brows,
                <G fill="none" strokeLinecap="round">
                    <Path d="M112 92 Q100 85 90 92 Q86 96 84 102" stroke="#D8D2C4" strokeWidth={6.5} />
                    <Path d="M112 92 Q100 85 90 92 Q86 96 84 102" stroke="#FAF8F2" strokeWidth={4.5} />
                </G>,
                <G fill="none" strokeLinecap="round">
                    <Path d="M128 92 Q140 85 150 92 Q154 96 156 102" stroke="#D8D2C4" strokeWidth={6.5} />
                    <Path d="M128 92 Q140 85 150 92 Q154 96 156 102" stroke="#FAF8F2" strokeWidth={4.5} />
                </G>,
            )}
            {f.eyes === 'open' ? (
                // Smiling crescents — the opposite curve to the sleeping eyes.
                <G stroke="#2A1D14" strokeWidth={3} strokeLinecap="round" fill="none">
                    <Path d="M95 107 Q102 100 109 107" /><Path d="M131 107 Q138 100 145 107" />
                </G>
            ) : f.eyes === 'up' ? (
                <G>
                    <Ellipse cx={102} cy={105} rx={6.5} ry={7} fill="#fff" />
                    <Ellipse cx={138} cy={105} rx={6.5} ry={7} fill="#fff" />
                    <Circle cx={100} cy={102.5} r={3.8} fill="#2A1D14" />
                    <Circle cx={136} cy={102.5} r={3.8} fill="#2A1D14" />
                </G>
            ) : f.eyes === 'closed' ? (
                <G stroke="#2A1D14" strokeWidth={3} strokeLinecap="round" fill="none">
                    <Path d="M95 105 Q102 110 109 105" /><Path d="M131 105 Q138 110 145 105" />
                </G>
            ) : eyes(f.eyes, { pupil: '#2A1D14', skin: '#EFC8A0' }, f.gaze)}
            <Path d="M120 108 Q114 120 119 123 Q123 124 126 121" stroke="#C99670" strokeWidth={2.4} strokeLinecap="round" fill="none" />
            <G transform="translate(0 8)">{mouth(f.mouth, { angry: f.brows === 'angry', lip: '#7a3a2a' })}</G>
            <Path d="M120 128 C110 125 100 128 96 136 C93 144 90 152 86 160 C94 156 100 148 104 140 C108 134 114 133 120 134 C126 133 132 134 136 140 C140 148 146 156 154 160 C150 152 147 144 144 136 C140 128 130 125 120 128 Z" fill="#F5F2EA" stroke="#D8D2C4" strokeWidth={1.5} />
            {/* The original beard is drawn by FlowBeard, attached at the same root. */}

        </G>
    ),
    crown: (
        <G>
            <Path d="M18 72 L120 10 L222 72 Q120 88 18 72 Z" fill="#E4B963" />
            <Path d="M18 72 Q120 88 222 72 Q120 96 18 72 Z" fill="#C2953F" />
            <G stroke="#C2953F" strokeWidth={1.6} fill="none">
                <Path d="M120 10 L48 76" /><Path d="M120 10 L84 79" /><Path d="M120 10 L120 80" /><Path d="M120 10 L156 79" />
                <Path d="M120 10 L192 76" /><Path d="M51 52 Q120 64 189 52" /><Path d="M84 32 Q120 40 156 32" />
            </G>
            <Circle cx={120} cy={10} r={4} fill="#8A5A2B" />
        </G>
    ),
    armThink: thinkingArm({ skin: '#EFC8A0', crease: '#D6A57A', sleeve: '#B5523B', cuff: '#8E3A28' }, true),
    armTalk: talkingArm({ skin: '#EFC8A0', crease: '#D6A57A', sleeve: '#B5523B', cuff: '#8E3A28' }, 'point'),
};

/**
 * Characters with drawn art. Recap has none yet, so callers fall back to the
 * orb for it (see hasCharacterArt).
 */
export const CHARACTER_ART: Partial<Record<SolonCharacter, CharacterArt>> = {
    solon,
    african_mum: africanMum,
    desi_aunty: desiAunty,
    posh_banker: poshBanker,
    gen_z_bestie: genZBestie,
    wise_shifu: wiseShifu,
};

export function hasCharacterArt(character: SolonCharacter): boolean {
    return CHARACTER_ART[character] !== undefined;
}

export const sleepZs = (
    <G fill="#cbd5e1" fontWeight="700">
        <SvgText x={182} y={100} fontSize={14}>z</SvgText>
        <SvgText x={196} y={82} fontSize={18}>z</SvgText>
        <SvgText x={210} y={62} fontSize={23}>z</SvgText>
    </G>
);

/** Thinking dots (top-left), sound waves (right) and sleep z's, per pose. */
export function poseFx(pose: AvatarPose, color: string): ReactNode {
    if (pose === 'thinking') {
        return (
            <G fill="#fff" stroke="rgba(11,18,32,0.4)" strokeWidth={1.5}>
                <Circle cx={58} cy={36} r={4.5} /><Circle cx={42} cy={22} r={6.5} /><Circle cx={22} cy={11} r={8.5} />
            </G>
        );
    }
    if (pose === 'talking') {
        return (
            <G stroke={color} strokeWidth={3.5} strokeLinecap="round" fill="none">
                <Path d="M184 114 Q192 126 184 138" /><Path d="M196 104 Q210 126 196 148" />
            </G>
        );
    }
    if (pose === 'offline') return sleepZs;
    return null;
}
