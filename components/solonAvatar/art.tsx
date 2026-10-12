// components/solonAvatar/art.tsx
//
// Vector art for the Solon characters (design: claude.ai Design canvas
// "Solon Characters", 2026-10-12). Every character is drawn in the same
// 240×240 viewBox from the same rig, so one animator drives them all:
//
//   disc            the coloured circle behind the bust (never moves)
//   body            neck + clothing + an optional idle prop (armRest)
//   head(face)      everything above the neck, re-drawn per face state
//   armThink        the thinking gesture (hand to chin, steepled fingers…)
//   armTalk         the talking gesture (open palm, pen, phone…)
//
// The head is a pure function of FaceState (eyes / mouth / brow), so blinking
// and lip-sync are just React re-renders of one small Svg; body movement is
// done by the animator with native-driven View transforms.
//
// Affectionate parody, never a joke at the person: the looks come from the
// character's own taglines in lib/solonCharacter.ts.

import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { AvatarPose, Viseme } from '../../lib/solonAvatarPose';
import type { SolonCharacter } from '../../lib/solonCharacter';

/** Speech shapes (rest, A/I, E, O/U, M/B/P, F/V) plus the pose mouths. */
export type MouthShape = Viseme | 'smile' | 'hmm' | 'sleep';

export interface FaceState {
    eyes: 'open' | 'up' | 'closed';
    mouth: MouthShape;
    /** Right brow lifted (thinking). */
    browUp: boolean;
}

/** How the talking arm moves; the animator owns the timings. */
export type TalkMotion = 'gesture' | 'shake' | 'twist' | 'pen' | 'bounce' | 'teach';

export interface CharacterArt {
    disc: string;
    body: ReactNode;
    /** Drawn only while idle / offline (Shifu's tea, the Bestie's phone). */
    armRest?: ReactNode;
    head: (face: FaceState) => ReactNode;
    armThink: ReactNode;
    armTalk: ReactNode;
    /** Pivot of the talking arm, as % of the box. */
    talkOrigin: string;
    talkMotion: TalkMotion;
    /** Thinking-dot / sound-wave colour that reads on this disc. */
    fx: string;
    /** Thinking arm strokes down (Shifu's beard) instead of a small tap. */
    thinkStroke?: boolean;
}

// ─── Shared face parts ────────────────────────────────────────────────────

const DARK = '#3b1513';
const TONGUE = '#e2727a';

interface EyeOpts {
    pupil: string;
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

function eyes(kind: FaceState['eyes'], o: EyeOpts) {
    if (kind === 'closed') {
        return (
            <G stroke={o.lash ?? o.pupil} strokeWidth={3} strokeLinecap="round" fill="none">
                <Path d="M94 106 Q102 111 110 106" />
                <Path d="M130 106 Q138 111 146 106" />
            </G>
        );
    }
    const up = kind === 'up';
    return (
        <G>
            <Ellipse cx={102} cy={105} rx={8} ry={8.5} fill="#fff" />
            <Ellipse cx={138} cy={105} rx={8} ry={8.5} fill="#fff" />
            <Circle cx={up ? 100 : 103} cy={up ? 102 : 106} r={up ? 4.8 : 5} fill={o.pupil} />
            <Circle cx={up ? 136 : 139} cy={up ? 102 : 106} r={up ? 4.8 : 5} fill={o.pupil} />
            {up ? null : <Circle cx={105} cy={103.6} r={1.7} fill="#fff" />}
            {up ? null : <Circle cx={141} cy={103.6} r={1.7} fill="#fff" />}
            {lashes(o)}
        </G>
    );
}

interface MouthOpts {
    lip: string;
    /** Lip-coloured outline on open shapes. */
    outline?: boolean;
    width?: number;
    smile?: string;
    hmm?: string;
    rest?: string;
}

function mouth(m: MouthShape, o: MouthOpts) {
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
    }
}

/** Right brow, lifted 5 units while thinking. */
function browR(up: boolean, node: ReactNode) {
    return up ? <G transform="translate(0 -5)">{node}</G> : node;
}

// ─── Solon (default) ──────────────────────────────────────────────────────

const solon: CharacterArt = {
    disc: '#10b981',
    fx: '#ffffff',
    talkOrigin: '25% 98%',
    talkMotion: 'gesture',
    body: (
        <G>
            <Path d="M105 136 H135 V180 H105 Z" fill="#BF8A5F" />
            <Path d="M24 240 C28 200 60 178 104 171 Q120 186 136 171 C180 178 212 200 216 240 Z" fill="#1D2B4F" />
            <Path d="M104 171 Q120 186 136 171 L141 175 Q120 196 99 175 Z" fill="#2B3E6B" />
        </G>
    ),
    head: (f) => (
        <G>
            <Path d="M70 104 C64 64 88 40 120 40 C152 40 176 64 170 104 Z" fill="#2B211C" />
            <Circle cx={74} cy={110} r={10} fill="#D8A47A" />
            <Circle cx={166} cy={110} r={10} fill="#D8A47A" />
            <Ellipse cx={120} cy={104} rx={46} ry={52} fill="#D8A47A" />
            <Path d="M75 104 C74 142 94 168 120 168 C146 168 166 142 165 104 C162 118 154 128 142 128 Q120 122 98 128 C86 128 78 118 75 104 Z" fill="#2B211C" />
            <Ellipse cx={120} cy={136} rx={14} ry={8.5} fill="#D8A47A" />
            <G fill="#2B211C">
                <Circle cx={86} cy={72} r={14} /><Circle cx={102} cy={60} r={15} /><Circle cx={120} cy={56} r={16} />
                <Circle cx={138} cy={60} r={15} /><Circle cx={154} cy={72} r={14} /><Circle cx={77} cy={87} r={9} /><Circle cx={163} cy={87} r={9} />
            </G>
            <G fill="#E9C46A">
                <Ellipse cx={80} cy={80} rx={7} ry={3} transform="rotate(-62 80 80)" />
                <Ellipse cx={85} cy={66} rx={7} ry={3} transform="rotate(-42 85 66)" />
                <Ellipse cx={96} cy={55} rx={7} ry={3} transform="rotate(-20 96 55)" />
                <Ellipse cx={160} cy={80} rx={7} ry={3} transform="rotate(62 160 80)" />
                <Ellipse cx={155} cy={66} rx={7} ry={3} transform="rotate(42 155 66)" />
                <Ellipse cx={144} cy={55} rx={7} ry={3} transform="rotate(20 144 55)" />
            </G>
            <Circle cx={92} cy={119} r={6} fill="#E07A5F" opacity={0.22} />
            <Circle cx={148} cy={119} r={6} fill="#E07A5F" opacity={0.22} />
            <Path d="M93 90 Q102 86 111 89" stroke="#2B211C" strokeWidth={4} strokeLinecap="round" fill="none" />
            {browR(f.browUp, <Path d="M129 89 Q138 86 147 90" stroke="#2B211C" strokeWidth={4} strokeLinecap="round" fill="none" />)}
            {eyes(f.eyes, { pupil: '#221815' })}
            <Path d="M120 109 Q115 119 119 122 Q122 123 125 121" stroke="#B07A52" strokeWidth={2.5} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { lip: '#5b2a22' })}
            <Path d="M102 129 Q111 123 120 127 Q129 123 138 129 Q130 132 120 130 Q110 132 102 129 Z" fill="#2B211C" />
        </G>
    ),
    armThink: (
        <G>
            <Path d="M146 240 L190 240 L160 182 L130 186 Z" fill="#1D2B4F" />
            <Ellipse cx={140} cy={176} rx={15} ry={12} fill="#D8A47A" />
            <Rect x={124} y={150} width={9} height={28} rx={4.5} fill="#D8A47A" transform="rotate(-18 128 164)" />
            <Path d="M130 179 Q140 173 150 179" stroke="#BF8A5F" strokeWidth={2} strokeLinecap="round" fill="none" />
        </G>
    ),
    armTalk: (
        <G>
            <Path d="M34 240 L78 240 L74 184 L46 184 Z" fill="#1D2B4F" />
            <Rect x={46} y={146} width={29} height={36} rx={13} fill="#D8A47A" />
            <Rect x={46} y={128} width={7} height={26} rx={3.5} fill="#D8A47A" />
            <Rect x={54} y={122} width={7} height={30} rx={3.5} fill="#D8A47A" />
            <Rect x={62} y={124} width={7} height={28} rx={3.5} fill="#D8A47A" />
            <Rect x={69.5} y={131} width={6.5} height={22} rx={3.2} fill="#D8A47A" />
            <Rect x={73} y={152} width={8} height={20} rx={4} fill="#D8A47A" transform="rotate(38 77 162)" />
            <Rect x={44} y={178} width={33} height={9} rx={4} fill="#2B3E6B" />
        </G>
    ),
};

// ─── African Mum ──────────────────────────────────────────────────────────

const africanMum: CharacterArt = {
    disc: '#F5A524',
    fx: '#ffffff',
    talkOrigin: '25% 83%',
    talkMotion: 'shake',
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
    head: (f) => (
        <G>
            <Circle cx={74} cy={112} r={9} fill="#8A5431" />
            <Circle cx={166} cy={112} r={9} fill="#8A5431" />
            <Ellipse cx={120} cy={106} rx={47} ry={51} fill="#8A5431" />
            <G fill="none" stroke="#FFCE4F" strokeWidth={3}><Circle cx={72} cy={130} r={8} /><Circle cx={168} cy={130} r={8} /></G>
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
            <Circle cx={92} cy={122} r={7} fill="#FF7A59" opacity={0.28} />
            <Circle cx={148} cy={122} r={7} fill="#FF7A59" opacity={0.28} />
            <Path d="M92 90 Q101 85 111 88" stroke="#2a160c" strokeWidth={4} strokeLinecap="round" fill="none" />
            {browR(f.browUp, <Path d="M129 88 Q139 85 148 90" stroke="#2a160c" strokeWidth={4} strokeLinecap="round" fill="none" />)}
            {eyes(f.eyes, { pupil: '#1b0f0a', lash: '#1b0f0a' })}
            <Path d="M118 108 Q116 116 114 120" stroke="#6E3F22" strokeWidth={2} strokeLinecap="round" fill="none" />
            <Path d="M112 121 Q120 127 128 121" stroke="#5E331A" strokeWidth={2.6} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { lip: '#5A2014', outline: true, width: 4 })}
        </G>
    ),
    armThink: (
        <G>
            <Path d="M164 240 L206 240 L186 176 L156 180 Z" fill="#2350C8" />
            <Circle cx={184} cy={214} r={5} fill="#FFCE4F" />
            <Path d="M156 172 C150 154 150 136 158 126 C164 118 176 120 178 132 C180 148 182 160 186 172 Z" fill="#8A5431" />
            <Path d="M160 132 C162 124 168 122 172 126" stroke="#6E3F22" strokeWidth={2} strokeLinecap="round" fill="none" />
            <Rect x={155} y={170} width={32} height={6} rx={3} fill="#FFCE4F" />
        </G>
    ),
    armTalk: (
        <G>
            <Path d="M32 240 L80 240 L74 184 L44 184 Z" fill="#2350C8" />
            <Circle cx={58} cy={216} r={5} fill="#FFCE4F" />
            <Rect x={44} y={146} width={31} height={38} rx={13} fill="#8A5431" />
            <Rect x={40} y={130} width={7} height={25} rx={3.5} fill="#8A5431" transform="rotate(-14 44 150)" />
            <Rect x={51} y={122} width={7} height={30} rx={3.5} fill="#8A5431" transform="rotate(-5 55 150)" />
            <Rect x={61} y={123} width={7} height={29} rx={3.5} fill="#8A5431" transform="rotate(5 64 150)" />
            <Rect x={70} y={130} width={6.5} height={24} rx={3.2} fill="#8A5431" transform="rotate(14 73 150)" />
            <Rect x={73} y={152} width={8} height={20} rx={4} fill="#8A5431" transform="rotate(40 77 162)" />
            <Ellipse cx={60} cy={166} rx={10} ry={11} fill="#A86F45" opacity={0.55} />
            <Rect x={43} y={178} width={33} height={6} rx={3} fill="#FFCE4F" />
            <Rect x={44} y={186} width={31} height={5} rx={2.5} fill="#FF7A59" />
        </G>
    ),
};

// ─── Desi Aunty ───────────────────────────────────────────────────────────

const desiAunty: CharacterArt = {
    disc: '#17A398',
    fx: '#ffffff',
    talkOrigin: '25% 77%',
    talkMotion: 'twist',
    body: (
        <G>
            <Path d="M50 120 C46 66 82 36 120 36 C158 36 194 66 190 120 C192 160 200 204 208 240 L32 240 C40 204 48 160 50 120 Z" fill="#A3245A" />
            <Path d="M106 136 H134 V180 H106 Z" fill="#A56F45" />
            <Path d="M30 240 C34 202 62 180 104 172 Q120 192 136 172 C178 180 206 202 210 240 Z" fill="#7E1E45" />
            <Path d="M136 172 C170 176 200 196 210 240 L150 240 C150 214 142 190 136 172 Z" fill="#C92F6B" />
            <Path d="M136 172 C142 190 150 214 150 240" stroke="#F2BE4A" strokeWidth={5} fill="none" />
        </G>
    ),
    head: (f) => (
        <G>
            <Ellipse cx={120} cy={105} rx={45} ry={51} fill="#C48A5E" />
            <Path d="M76 104 C74 72 94 54 120 54 C146 54 166 72 164 104 C158 84 142 72 122 70 L120 62 L118 70 C98 72 82 84 76 104 Z" fill="#231917" />
            <Path d="M124 66 C142 70 154 80 160 94" stroke="#A39A93" strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <Path d="M58 240 C62 200 66 160 66 120 C64 80 88 50 120 50 C152 50 176 80 174 120 C174 160 178 200 182 240" stroke="#C92F6B" strokeWidth={18} fill="none" />
            <Path d="M67 240 C71 200 75 160 75 120 C74 86 94 59 120 59 C146 59 166 86 165 120 C165 160 169 200 173 240" stroke="#F2BE4A" strokeWidth={4} fill="none" />
            <G fill="#F2BE4A">
                <Path d="M72 124 Q79 114 86 124 Z" /><Circle cx={79} cy={117} r={2.2} /><Circle cx={74} cy={128} r={1.8} />
                <Circle cx={79} cy={129.5} r={1.8} /><Circle cx={84} cy={128} r={1.8} />
                <Path d="M154 124 Q161 114 168 124 Z" /><Circle cx={161} cy={117} r={2.2} /><Circle cx={156} cy={128} r={1.8} />
                <Circle cx={161} cy={129.5} r={1.8} /><Circle cx={166} cy={128} r={1.8} />
            </G>
            <Circle cx={92} cy={123} r={6.5} fill="#E06C7E" opacity={0.25} />
            <Circle cx={148} cy={123} r={6.5} fill="#E06C7E" opacity={0.25} />
            <Path d="M92 89 Q101 83 111 87" stroke="#231917" strokeWidth={3.5} strokeLinecap="round" fill="none" />
            {browR(f.browUp, <Path d="M129 87 Q139 83 148 89" stroke="#231917" strokeWidth={3.5} strokeLinecap="round" fill="none" />)}
            {eyes(f.eyes, { pupil: '#221815', lash: '#221815' })}
            <G fill="none" stroke="#D29F45" strokeWidth={2.6}>
                <Rect x={89} y={95} width={26} height={20} rx={8} /><Rect x={125} y={95} width={26} height={20} rx={8} />
                <Path d="M115 103 Q120 99 125 103" /><Path d="M89 101 L80 99" /><Path d="M151 101 L160 99" />
            </G>
            <Path d="M80 100 C74 128 80 156 92 176" stroke="#F2BE4A" strokeWidth={1.6} strokeDasharray="2 3" fill="none" />
            <Path d="M160 100 C166 128 160 156 148 176" stroke="#F2BE4A" strokeWidth={1.6} strokeDasharray="2 3" fill="none" />
            <Path d="M119 110 Q115 119 118 122 Q121 124 125 121" stroke="#9A6440" strokeWidth={2.4} strokeLinecap="round" fill="none" />
            <Circle cx={126.5} cy={119} r={2} fill="#F2BE4A" />
            {mouth(f.mouth, { lip: '#9C2B4E', outline: true, width: 4 })}
        </G>
    ),
    armThink: (
        <G>
            <Path d="M160 240 L204 240 L188 168 L160 168 Z" fill="#7E1E45" />
            <Path d="M160 160 C156 146 158 132 164 126 C170 122 180 126 182 134 C184 144 186 152 188 160 Z" fill="#C48A5E" />
            <Rect x={150} y={96} width={8} height={38} rx={4} fill="#C48A5E" transform="rotate(-10 154 130)" />
            <G fill="#F2BE4A"><Rect x={157} y={158} width={32} height={5} rx={2.5} /><Rect x={158} y={165} width={31} height={5} rx={2.5} /></G>
        </G>
    ),
    armTalk: (
        <G>
            <Path d="M32 240 L80 240 L74 184 L44 184 Z" fill="#7E1E45" />
            <Path d="M46 178 C42 162 46 148 54 136 C56 130 58 122 60 116 C62 122 64 130 66 136 C74 148 78 162 74 178 Z" fill="#C48A5E" />
            <G stroke="#9A6440" strokeWidth={1.8} strokeLinecap="round" fill="none">
                <Path d="M55 134 L57 152" /><Path d="M65 134 L63 152" /><Path d="M60 120 L60 148" />
            </G>
            <G fill="#F2BE4A">
                <Rect x={42} y={174} width={35} height={5} rx={2.5} /><Rect x={42} y={181} width={35} height={5} rx={2.5} />
                <Rect x={43} y={188} width={33} height={4} rx={2} />
            </G>
        </G>
    ),
};

// ─── Posh Banker ──────────────────────────────────────────────────────────

const poshBanker: CharacterArt = {
    disc: '#8C2F45',
    fx: '#ffffff',
    talkOrigin: '25% 98%',
    talkMotion: 'pen',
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
    head: (f) => (
        <G>
            <Circle cx={77} cy={110} r={9} fill="#F1C6A8" />
            <Circle cx={163} cy={110} r={9} fill="#F1C6A8" />
            <Ellipse cx={120} cy={104} rx={43} ry={54} fill="#F1C6A8" />
            <Path d="M77 102 C70 60 96 40 126 42 C154 44 172 64 165 102 C162 86 156 74 144 68 C124 60 98 66 88 82 C84 88 80 94 77 102 Z" fill="#3A2E28" />
            <Path d="M77 102 C76 92 78 84 82 78 L88 84 C84 90 80 96 77 102 Z" fill="#A7A9AC" />
            <Path d="M165 102 C166 92 165 82 160 74 L154 80 C158 88 162 94 165 102 Z" fill="#A7A9AC" />
            <Path d="M98 50 C94 60 90 70 88 82" stroke="#241c18" strokeWidth={2} strokeLinecap="round" fill="none" />
            <Path d="M106 52 C124 46 146 50 158 62" stroke="#5B4A40" strokeWidth={3} strokeLinecap="round" fill="none" />
            <Circle cx={93} cy={122} r={6} fill="#E58A8A" opacity={0.18} />
            <Circle cx={147} cy={122} r={6} fill="#E58A8A" opacity={0.18} />
            <Path d="M92 90 L111 89" stroke="#3A2E28" strokeWidth={4} strokeLinecap="round" fill="none" />
            {browR(f.browUp, <Path d="M129 86 Q138 79 148 84" stroke="#3A2E28" strokeWidth={4} strokeLinecap="round" fill="none" />)}
            {f.eyes === 'open' ? (
                // Half-lidded and faintly appalled; the right eye is the raised-brow side.
                <G>
                    <Ellipse cx={102} cy={105} rx={8} ry={8} fill="#fff" />
                    <Ellipse cx={138} cy={105} rx={8} ry={8.5} fill="#fff" />
                    <Circle cx={103} cy={107} r={4.5} fill="#221815" />
                    <Circle cx={139} cy={106} r={4.5} fill="#221815" />
                    <Path d="M93 103 Q102 99 111 103 L111 95 L93 95 Z" fill="#F1C6A8" />
                    <Path d="M93 103 Q102 99 111 103" stroke="#3A2E28" strokeWidth={2.2} strokeLinecap="round" fill="none" />
                    <Path d="M129 101 Q138 96 147 101" stroke="#3A2E28" strokeWidth={2.2} strokeLinecap="round" fill="none" />
                </G>
            ) : eyes(f.eyes, { pupil: '#221815', lash: f.eyes === 'closed' ? '#3A2E28' : undefined })}
            <Path d="M121 100 Q119 114 115 121 Q119 125 125 122" stroke="#C98F72" strokeWidth={2.4} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { lip: '#9A4B44', smile: 'M111 136 Q122 138 130 131', hmm: 'M112 135 L128 135', rest: 'M111 134 Q120 137 129 134' })}
        </G>
    ),
    armThink: (
        <G>
            <Path d="M60 240 L100 240 L116 200 L100 192 Z" fill="#1E2A48" />
            <Path d="M180 240 L140 240 L124 200 L140 192 Z" fill="#1E2A48" />
            <Rect x={96} y={190} width={12} height={7} rx={2} fill="#F4F4F2" transform="rotate(-62 102 193)" />
            <Rect x={132} y={190} width={12} height={7} rx={2} fill="#F4F4F2" transform="rotate(62 138 193)" />
            <Path d="M104 196 C104 184 112 170 120 164 C128 170 136 184 136 196 C130 200 110 200 104 196 Z" fill="#F1C6A8" />
            <Path d="M120 166 L120 194" stroke="#D9A385" strokeWidth={1.8} />
            <G stroke="#D9A385" strokeWidth={1.5} strokeLinecap="round" fill="none">
                <Path d="M112 178 L117 172" /><Path d="M128 178 L123 172" /><Path d="M109 186 L115 180" /><Path d="M131 186 L125 180" />
            </G>
        </G>
    ),
    armTalk: (
        <G>
            <Path d="M30 240 L78 240 L74 186 L44 186 Z" fill="#1E2A48" />
            <G transform="rotate(18 62 150)">
                <Rect x={58} y={112} width={8} height={46} rx={4} fill="#111827" />
                <Rect x={58} y={128} width={8} height={3} fill="#D9A93B" />
                <Path d="M58 112 L62 100 L66 112 Z" fill="#D9A93B" />
            </G>
            <Path d="M46 182 C42 168 44 154 52 148 C60 142 72 144 76 152 C80 162 78 174 74 182 Z" fill="#F1C6A8" />
            <G stroke="#D9A385" strokeWidth={1.6} strokeLinecap="round" fill="none">
                <Path d="M52 156 Q58 152 64 156" /><Path d="M54 164 Q60 160 66 164" />
            </G>
            <Rect x={43} y={180} width={32} height={9} rx={3} fill="#F4F4F2" />
            <Circle cx={59} cy={184.5} r={2} fill="#D9A93B" />
        </G>
    ),
};

// ─── Gen Z Bestie ─────────────────────────────────────────────────────────

const genZBestie: CharacterArt = {
    disc: '#C5EE4F',
    fx: '#1F2A12',
    talkOrigin: '25% 98%',
    talkMotion: 'bounce',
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
    head: (f) => (
        <G>
            <Circle cx={80} cy={54} r={21} fill="#B48CF2" />
            <Circle cx={160} cy={54} r={21} fill="#B48CF2" />
            <G stroke="#9469DB" strokeWidth={2.5} strokeLinecap="round" fill="none">
                <Path d="M72 50 C74 42 86 42 88 52 C88 60 78 62 76 56" /><Path d="M168 50 C166 42 154 42 152 52 C152 60 162 62 164 56" />
            </G>
            <Path d="M72 108 C66 66 92 44 120 44 C148 44 174 66 168 108 L172 150 L156 142 L84 142 L68 150 Z" fill="#9469DB" />
            <Circle cx={75} cy={110} r={9} fill="#E6B18A" />
            <Circle cx={165} cy={110} r={9} fill="#E6B18A" />
            <Ellipse cx={120} cy={105} rx={45} ry={50} fill="#E6B18A" />
            <G fill="none" stroke="#E5E7EB" strokeWidth={2.6}><Circle cx={74} cy={126} r={7} /><Circle cx={166} cy={126} r={7} /></G>
            <Path d="M75 108 C70 66 94 46 120 46 C146 46 170 66 165 108 C160 92 146 78 132 72 C126 70 122 66 120 62 C118 66 114 70 108 72 C94 78 80 92 75 108 Z" fill="#B48CF2" />
            <G stroke="#9469DB" strokeWidth={2} strokeLinecap="round" fill="none">
                <Path d="M110 54 C98 60 88 74 84 90" /><Path d="M130 54 C142 60 152 74 156 90" />
            </G>
            <G fill="#B97A55">
                <Circle cx={100} cy={120} r={1.3} /><Circle cx={106} cy={123} r={1.3} /><Circle cx={96} cy={124} r={1.3} />
                <Circle cx={140} cy={120} r={1.3} /><Circle cx={134} cy={123} r={1.3} /><Circle cx={144} cy={124} r={1.3} />
            </G>
            <Circle cx={91} cy={124} r={7} fill="#FF8EC7" opacity={0.35} />
            <Circle cx={149} cy={124} r={7} fill="#FF8EC7" opacity={0.35} />
            <Path d="M154 108 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6 Z" fill="#fff" />
            <Path d="M93 89 Q102 85 111 88" stroke="#6B4B3E" strokeWidth={3.5} strokeLinecap="round" fill="none" />
            {browR(f.browUp, <Path d="M129 88 Q138 85 147 89" stroke="#6B4B3E" strokeWidth={3.5} strokeLinecap="round" fill="none" />)}
            {eyes(f.eyes, { pupil: '#3a2418', lash: '#221815', wings: true })}
            <Path d="M119 112 Q116 119 120 120 Q123 120 124 118" stroke="#C2845B" strokeWidth={2.3} strokeLinecap="round" fill="none" />
            {mouth(f.mouth, { lip: '#C24E6B', outline: true, width: 4, smile: 'M108 132 Q120 144 132 132' })}
        </G>
    ),
    armThink: (
        <G>
            <Path d="M150 240 L196 240 L160 186 L132 192 Z" fill="#7FC1FF" />
            <Path d="M128 194 C124 182 128 170 138 166 C148 164 156 170 158 180 C158 190 152 196 144 198 Z" fill="#E6B18A" />
            <G transform="rotate(-8 129 168)">
                <Rect x={125} y={134} width={8} height={36} rx={4} fill="#E6B18A" />
                <Rect x={125.5} y={134.5} width={7} height={7} rx={3.5} fill="#FF8EC7" />
            </G>
        </G>
    ),
    armTalk: (
        <G>
            <Path d="M22 240 L74 240 L66 190 L36 190 Z" fill="#7FC1FF" />
            <Rect x={32} y={102} width={40} height={72} rx={8} fill="#FF8EC7" />
            <Rect x={36} y={108} width={32} height={60} rx={5} fill="#0b1220" />
            <SvgText x={52} y={134} fontSize={11} fontWeight="700" textAnchor="middle" fill="#F87171">-£47</SvgText>
            <Rect x={41} y={142} width={22} height={4} rx={2} fill="#334155" />
            <Rect x={41} y={149} width={15} height={4} rx={2} fill="#334155" />
            <Path d="M34 188 C30 174 32 162 40 158 L66 158 C74 162 74 178 68 188 Z" fill="#E6B18A" />
            <Rect x={30} y={150} width={9} height={20} rx={4.5} fill="#E6B18A" transform="rotate(-20 34 160)" />
        </G>
    ),
};

// ─── Wise Shifu ───────────────────────────────────────────────────────────

const wiseShifu: CharacterArt = {
    disc: '#4D5FB0',
    fx: '#ffffff',
    talkOrigin: '25% 98%',
    talkMotion: 'teach',
    thinkStroke: true,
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
    head: (f) => (
        <G>
            <Circle cx={75} cy={112} r={9} fill="#EFC8A0" />
            <Circle cx={165} cy={112} r={9} fill="#EFC8A0" />
            <Ellipse cx={120} cy={106} rx={45} ry={50} fill="#EFC8A0" />
            <Path d="M60 80 Q120 96 180 80 L180 86 Q120 102 60 86 Z" fill="#000" opacity={0.12} />
            <Path d="M77 88 C72 100 72 112 77 122 L83 104 Z" fill="#F5F2EA" />
            <Path d="M163 88 C168 100 168 112 163 122 L157 104 Z" fill="#F5F2EA" />
            <G stroke="#D6A57A" strokeWidth={1.6} strokeLinecap="round">
                <Path d="M89 104 L84 102" /><Path d="M89 108 L84 109" /><Path d="M151 104 L156 102" /><Path d="M151 108 L156 109" />
            </G>
            <Circle cx={92} cy={122} r={6.5} fill="#E8836B" opacity={0.3} />
            <Circle cx={148} cy={122} r={6.5} fill="#E8836B" opacity={0.3} />
            <G fill="none" strokeLinecap="round">
                <Path d="M112 92 Q100 85 90 92 Q86 96 84 102" stroke="#D8D2C4" strokeWidth={6.5} />
                <Path d="M112 92 Q100 85 90 92 Q86 96 84 102" stroke="#FAF8F2" strokeWidth={4.5} />
            </G>
            {browR(f.browUp, (
                <G fill="none" strokeLinecap="round">
                    <Path d="M128 92 Q140 85 150 92 Q154 96 156 102" stroke="#D8D2C4" strokeWidth={6.5} />
                    <Path d="M128 92 Q140 85 150 92 Q154 96 156 102" stroke="#FAF8F2" strokeWidth={4.5} />
                </G>
            ))}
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
            ) : (
                <G stroke="#2A1D14" strokeWidth={3} strokeLinecap="round" fill="none">
                    <Path d="M95 105 Q102 110 109 105" /><Path d="M131 105 Q138 110 145 105" />
                </G>
            )}
            <Path d="M120 108 Q114 120 119 123 Q123 124 126 121" stroke="#C99670" strokeWidth={2.4} strokeLinecap="round" fill="none" />
            <G transform="translate(0 8)">{mouth(f.mouth, { lip: '#7a3a2a' })}</G>
            <Path d="M120 128 C110 125 100 128 96 136 C93 144 90 152 86 160 C94 156 100 148 104 140 C108 134 114 133 120 134 C126 133 132 134 136 140 C140 148 146 156 154 160 C150 152 147 144 144 136 C140 128 130 125 120 128 Z" fill="#F5F2EA" stroke="#D8D2C4" strokeWidth={1.5} />
            <Path d="M108 154 C110 174 114 198 120 214 C126 198 130 174 132 154 Q120 160 108 154 Z" fill="#F5F2EA" stroke="#D8D2C4" strokeWidth={1.5} />
            <G stroke="#D8D2C4" strokeWidth={1.4} fill="none"><Path d="M116 162 L118 196" /><Path d="M124 162 L122 196" /></G>
            <Path d="M18 72 L120 10 L222 72 Q120 88 18 72 Z" fill="#E4B963" />
            <Path d="M18 72 Q120 88 222 72 Q120 96 18 72 Z" fill="#C2953F" />
            <G stroke="#C2953F" strokeWidth={1.6} fill="none">
                <Path d="M120 10 L48 76" /><Path d="M120 10 L84 79" /><Path d="M120 10 L120 80" /><Path d="M120 10 L156 79" />
                <Path d="M120 10 L192 76" /><Path d="M51 52 Q120 64 189 52" /><Path d="M84 32 Q120 40 156 32" />
            </G>
            <Circle cx={120} cy={10} r={4} fill="#8A5A2B" />
        </G>
    ),
    armThink: (
        <G>
            <Path d="M146 240 L200 240 L164 196 L136 200 Z" fill="#B5523B" />
            <Path d="M136 200 L164 196 L168 205 L139 209 Z" fill="#8E3A28" />
            <Path d="M112 196 C110 186 116 178 126 178 C136 178 142 186 140 196 C136 204 118 204 112 196 Z" fill="#EFC8A0" />
            <G stroke="#D6A57A" strokeWidth={1.6} strokeLinecap="round" fill="none">
                <Path d="M118 186 Q126 182 134 186" /><Path d="M118 192 Q126 188 134 192" />
            </G>
        </G>
    ),
    armTalk: (
        <G>
            <Path d="M26 240 L86 240 L78 192 L40 192 Z" fill="#B5523B" />
            <Path d="M40 192 L78 192 L80 201 L38 201 Z" fill="#8E3A28" />
            <Rect x={52} y={126} width={9} height={44} rx={4.5} fill="#EFC8A0" />
            <Path d="M46 194 C42 180 46 168 56 164 C66 162 74 168 76 178 C78 188 74 194 70 196 Z" fill="#EFC8A0" />
            <G stroke="#D6A57A" strokeWidth={1.6} strokeLinecap="round" fill="none">
                <Path d="M60 176 Q66 172 72 176" /><Path d="M60 184 Q66 180 72 184" />
            </G>
        </G>
    ),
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
    if (pose === 'offline') {
        return (
            <G fill="#cbd5e1" fontWeight="700">
                <SvgText x={182} y={100} fontSize={14}>z</SvgText>
                <SvgText x={196} y={82} fontSize={18}>z</SvgText>
                <SvgText x={210} y={62} fontSize={23}>z</SvgText>
            </G>
        );
    }
    return null;
}
