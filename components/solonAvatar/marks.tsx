/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// components/solonAvatar/marks.tsx
//
// Comic marks around a Solon character's head (same 240×240 box as the art):
// the anger vein, steam from the ears, sparkles, "!", "?", a sweat drop, a
// music note, sleep z's, tears of joy and poked-silly stars. Each has a dark
// halo so it reads on every disc colour, from the Bestie's lime to the
// banker's claret.

import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path } from 'react-native-svg';

import type { MoodMark } from '../../lib/solonAvatarMood';
import { sleepZs } from './art';

const HALO = 'rgba(11,18,32,0.35)';

/** Draws a stroke twice: a dark halo underneath, then the colour. */
function haloed(d: string, color: string, width: number) {
    return (
        <G fill="none" strokeLinecap="round" strokeLinejoin="round">
            <Path d={d} stroke={HALO} strokeWidth={width + 3} />
            <Path d={d} stroke={color} strokeWidth={width} />
        </G>
    );
}

const star = (x: number, y: number, s: number) =>
    `M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z`;

const anger = haloed(
    'M164 52 Q168 52 168 48 M176 48 Q176 52 180 52 M180 60 Q176 60 176 64 M168 64 Q168 60 164 60',
    '#EF4444',
    3.6,
);

const sparkle = (
    <G stroke={HALO} strokeWidth={1.5}>
        <Path d={star(52, 62, 8)} fill="#FFE066" />
        <Path d={star(190, 74, 7)} fill="#FFE066" />
        <Path d={star(178, 34, 4.5)} fill="#FFF7CC" />
        <Path d={star(40, 96, 4)} fill="#FFF7CC" />
    </G>
);

const bang = (
    <G>
        <Path d="M180 22 L192 22 L188.5 52 L183.5 52 Z" fill="#EF4444" stroke="#fff" strokeWidth={2} strokeLinejoin="round" />
        <Circle cx={186} cy={61} r={4.6} fill="#EF4444" stroke="#fff" strokeWidth={2} />
    </G>
);

const question = (
    <G>
        {haloed('M178 36 Q178 24 189 24 Q200 24 200 34 Q200 41 192 44 Q189 46 189 52', '#fff', 5)}
        <Circle cx={189} cy={61} r={4.2} fill="#fff" stroke={HALO} strokeWidth={1.5} />
    </G>
);

const note = (
    <G>
        <Ellipse cx={180} cy={62} rx={6} ry={4.5} fill="#fff" stroke={HALO} strokeWidth={1.5} transform="rotate(-20 180 62)" />
        {haloed('M185 60 V36 Q192 40 198 44', '#fff', 3)}
    </G>
);

const sweat = (
    <G>
        <Path d="M166 66 Q173 78 169.5 84 Q166 88.5 162.5 84 Q159 78 166 66 Z" fill="#7DD3FC" stroke="#fff" strokeWidth={1.5} />
        <Ellipse cx={164.5} cy={80} rx={1.4} ry={2.6} fill="#fff" opacity={0.8} />
    </G>
);

/** Tears of joy, at the outer corners of the eyes. */
export const tears = (
    <G fill="#7DD3FC" stroke="#fff" strokeWidth={1}>
        <Path d="M88 108 Q84 116 86 120 Q89 123 91.5 120 Q93 116 88 108 Z" />
        <Path d="M152 108 Q156 116 154 120 Q151 123 148.5 120 Q147 116 152 108 Z" />
    </G>
);

/** Puffs from both ears; the animator floats this layer up as it fades. */
export const steam = (
    <G fill="#F8FAFC" stroke={HALO} strokeWidth={1.2}>
        <Circle cx={58} cy={100} r={7} /><Circle cx={50} cy={90} r={5.5} /><Circle cx={58} cy={82} r={4} />
        <Circle cx={182} cy={100} r={7} /><Circle cx={190} cy={90} r={5.5} /><Circle cx={182} cy={82} r={4} />
    </G>
);

/** One orbiting star, drawn at the box centre; the animator places it. */
export const orbitStar = <Path d={star(120, 120, 9)} fill="#FFE066" stroke={HALO} strokeWidth={1.5} />;

/** The static marks for a face (steam, stars and tears are drawn elsewhere). */
export function marksArt(marks: readonly MoodMark[]): ReactNode {
    const out: ReactNode[] = [];
    for (const m of marks) {
        if (m === 'anger') out.push(<G key={m}>{anger}</G>);
        else if (m === 'sparkle') out.push(<G key={m}>{sparkle}</G>);
        else if (m === 'bang') out.push(<G key={m}>{bang}</G>);
        else if (m === 'question') out.push(<G key={m}>{question}</G>);
        else if (m === 'note') out.push(<G key={m}>{note}</G>);
        else if (m === 'sweat') out.push(<G key={m}>{sweat}</G>);
        else if (m === 'zzz') out.push(<G key={m}>{sleepZs}</G>);
    }
    return out.length > 0 ? out : null;
}
