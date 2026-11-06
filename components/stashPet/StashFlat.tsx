/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// A flat Stash (react-native-svg), drawn while the 3D scene loads and on app
// builds that cannot show 3D. Same shapes as the design canvas (StashHome board),
// in the user's shell and light colours.

import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import { findItem, type StashLife, type StashLook, type StashMood, type StashStage } from '../../lib/stashPet/catalog';

interface Props {
    look: StashLook;
    status: { stage: StashStage; life: StashLife; mood: StashMood };
    size?: number;
    dim?: boolean;
}

export function StashFlat({ look, status, size = 220, dim }: Props) {
    const dead = status.life === 'dead';
    const shellItem = findItem('shell', look.colour);
    const shell = dead ? '#a8b0bc' : shellItem?.hex ?? '#eef2f7';
    const shade = dead ? '#7c8594' : shellItem?.shade ?? '#c3ccd9';
    const warn = status.life === 'glitch' || (status.mood === 'worried' && status.life === 'ok');
    const led = dead ? '#334155' : status.life === 'critical' ? '#f87171' : warn ? '#fbbf24' : findItem('led', look.led)?.hex ?? '#34d399';
    const baby = status.stage === 'baby';
    const sleepy = status.life === 'low';
    const opacity = dim ? 0.55 : 1;

    const face = (cx: number, eyeY: number, dx: number, r: number, mouthY: number) => {
        if (dead) return <Path d={`M${cx - 8} ${eyeY - 8} L${cx + 8} ${eyeY + 8} M${cx + 8} ${eyeY - 8} L${cx - 8} ${eyeY + 8}`} stroke={led} strokeWidth={4} strokeLinecap="round" />;
        if (sleepy) {
            return (
                <G>
                    <Rect x={cx - dx - 8} y={eyeY} width={16} height={5} rx={2.5} fill={led} opacity={0.6} />
                    <Rect x={cx + dx - 8} y={eyeY} width={16} height={5} rx={2.5} fill={led} opacity={0.6} />
                    <Path d={`M${cx - 6} ${mouthY} L${cx + 6} ${mouthY}`} stroke={led} strokeWidth={4} strokeLinecap="round" opacity={0.6} />
                </G>
            );
        }
        return (
            <G>
                <Circle cx={cx - dx} cy={eyeY} r={r} fill={led} />
                <Circle cx={cx + dx} cy={eyeY} r={r} fill={led} />
                {warn ? (
                    <Path d={`M${cx - 12} ${mouthY + 4} Q${cx - 6} ${mouthY - 2} ${cx} ${mouthY + 4} Q${cx + 6} ${mouthY + 10} ${cx + 12} ${mouthY + 4}`} fill="none" stroke={led} strokeWidth={4} strokeLinecap="round" />
                ) : (
                    <Path d={`M${cx - 10} ${mouthY} Q${cx} ${mouthY + 8} ${cx + 10} ${mouthY}`} fill="none" stroke={led} strokeWidth={4} strokeLinecap="round" />
                )}
            </G>
        );
    };

    // Gone for good: a gravestone where Stash Bot stood, and its little ghost (the 3D scene's Gravestone, flat).
    if (dead) {
        return (
            <Svg width={size} height={size} viewBox="0 0 240 240" opacity={opacity}>
                <Ellipse cx={120} cy={222} rx={78} ry={9} fill="#060b14" />
                <Ellipse cx={120} cy={214} rx={70} ry={12} fill="#5a4535" />
                <Rect x={68} y={196} width={104} height={16} rx={5} fill="#69727f" />
                <Path d="M80 198 V112 A40 40 0 0 1 160 112 V198 Z" fill="#8d97a7" />
                <Rect x={104} y={104} width={32} height={22} rx={8} fill="none" stroke="#3b4350" strokeWidth={3} />
                <Path d="M111 111 l5 5 M116 111 l-5 5 M124 111 l5 5 M129 111 l-5 5" stroke="#3b4350" strokeWidth={2.5} strokeLinecap="round" />
                <Path d="M100 142 h40 M106 156 h28 M110 170 h20" stroke="#3b4350" strokeWidth={4} strokeLinecap="round" />
                <Path d="M148 100 l-6 12 l5 8 l-6 12" fill="none" stroke="#4b5563" strokeWidth={2} />
                <Circle cx={94} cy={208} r={5} fill="#f9a8d4" />
                <Circle cx={146} cy={210} r={5} fill="#c4b5fd" />
                <G opacity={0.75}>
                    <Ellipse cx={182} cy={58} rx={16} ry={4} fill="none" stroke="#fde68a" strokeWidth={3} />
                    <Path d="M164 76 a18 16 0 0 1 36 0 V104 l-6 -5 l-6 5 l-6 -5 l-6 5 l-6 -5 l-6 5 Z" fill="#f8fafc" />
                    <Ellipse cx={176} cy={80} rx={3} ry={4.5} fill="#0f172a" />
                    <Ellipse cx={188} cy={80} rx={3} ry={4.5} fill="#0f172a" />
                    <Ellipse cx={182} cy={91} rx={2.5} ry={3.2} fill="#0f172a" />
                </G>
            </Svg>
        );
    }

    return (
        <Svg width={size} height={size} viewBox="0 0 240 240" opacity={opacity}>
            <Ellipse cx={120} cy={222} rx={baby ? 50 : 62} ry={8} fill="#060b14" />
            {baby ? (
                <G>
                    <Ellipse cx={100} cy={206} rx={16} ry={8} fill={shade} />
                    <Ellipse cx={140} cy={206} rx={16} ry={8} fill={shade} />
                    <Line x1={120} y1={104} x2={120} y2={92} stroke={shade} strokeWidth={5} strokeLinecap="round" />
                    <Circle cx={120} cy={150} r={56} fill={shell} />
                    <Rect x={82} y={128} width={76} height={50} rx={24} fill="#0b1220" />
                    {face(120, 150, 14, 6, 162)}
                </G>
            ) : (
                <G rotation={dead ? -14 : 0} origin="120, 214">
                    <Rect x={96} y={184} width={20} height={30} rx={10} fill={shade} />
                    <Rect x={124} y={184} width={20} height={30} rx={10} fill={shade} />
                    <Rect x={80} y={136} width={80} height={60} rx={26} fill={shell} />
                    <Rect x={108} y={150} width={24} height={5} rx={2.5} fill={shade} />
                    <Path d="M84 150 C76 162 76 174 80 186" fill="none" stroke={shade} strokeWidth={18} strokeLinecap="round" />
                    <Path d="M84 150 C76 162 76 174 80 186" fill="none" stroke={shell} strokeWidth={13} strokeLinecap="round" />
                    <Path d="M156 150 C164 162 164 174 160 186" fill="none" stroke={shade} strokeWidth={18} strokeLinecap="round" />
                    <Path d="M156 150 C164 162 164 174 160 186" fill="none" stroke={shell} strokeWidth={13} strokeLinecap="round" />
                    {status.stage !== 'kid' ? (
                        <G>
                            <Line x1={120} y1={40} x2={120} y2={18} stroke={shade} strokeWidth={5} strokeLinecap="round" />
                            <Circle cx={120} cy={15} r={6} fill={dead ? shade : led} />
                            <Circle cx={54} cy={92} r={13} fill={shade} />
                            <Circle cx={186} cy={92} r={13} fill={shade} />
                        </G>
                    ) : null}
                    <Rect x={56} y={36} width={128} height={108} rx={46} fill={shell} />
                    <Rect x={70} y={56} width={100} height={68} rx={30} fill="#0b1220" />
                    {face(120, 88, 18, 7, 104)}
                </G>
            )}
        </Svg>
    );
}
