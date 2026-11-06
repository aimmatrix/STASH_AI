/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// components/solonAvatar/frame.tsx
//
// How the bottom of the bust ends. Anything drawn down to the bottom edge of
// the 240×240 box (the body, the Aunty's scarf) uses the same frame so the
// pieces end together:
//
//   fade  call portrait: the shoulders melt into the screen instead of
//         stopping on a hard line
//   disc  badge: the bust sits inside the coloured disc like a sticker; the
//         head may still pop out of the top

import { Circle, ClipPath, Defs, LinearGradient, Mask, Rect, Stop } from 'react-native-svg';

export type BustFrame = 'fade' | 'disc';

/** Defs for `bustFrameProps`; render them in the same <Svg>. */
export function bustFrameDefs(frame: BustFrame) {
    if (frame === 'disc') {
        return (
            <Defs>
                <ClipPath id="bust-disc">
                    <Rect x={0} y={0} width={240} height={120} />
                    <Circle cx={120} cy={120} r={112} />
                </ClipPath>
            </Defs>
        );
    }
    return (
        <Defs>
            <LinearGradient id="bust-fade-ramp" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0.83" stopColor="#fff" stopOpacity={1} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
            </LinearGradient>
            <Mask id="bust-fade" maskUnits="userSpaceOnUse" x={0} y={0} width={240} height={240}>
                <Rect x={0} y={0} width={240} height={240} fill="url(#bust-fade-ramp)" />
            </Mask>
        </Defs>
    );
}

/** Props for the <G> that wraps the framed drawing. */
export function bustFrameProps(frame: BustFrame): { clipPath?: string; mask?: string } {
    return frame === 'disc' ? { clipPath: 'url(#bust-disc)' } : { mask: 'url(#bust-fade)' };
}
