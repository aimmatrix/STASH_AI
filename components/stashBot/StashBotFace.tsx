/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// Stash Bot as a flat icon, drawn from the 3D bot's own geometry and colours
// (stash-pet/scene.js): the rounded-square helmet (1.28 x 1.08, radius 0.4), the
// conformed navy screen (1.0 x 0.68) with the default happy face, grey ear pods with
// their green light rings, and the antenna's glowing tip. `body` adds the torso with
// its chest slot, arms and feet, so the whole bot can stand in the tab dock.
// No SVG filters (react-native-svg renders them unevenly): each light has a soft copy
// drawn behind it for the glow.

import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const SHELL_EDGE = '#C3CCD9';
const LED = '#34D399';
const LED_CORE = '#6EE7B7';
const CHEEK = '#FB7185';

export function StashBotFace({ size = 76, body = false }: { size?: number; body?: boolean }) {
    const vbH = body ? 120 : 100;
    return (
        <Svg
            width={size}
            height={size * (vbH / 100)}
            viewBox={`0 0 100 ${vbH}`}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
        >
            <Defs>
                <RadialGradient id="sbfShell" cx="35%" cy="25%" r="85%">
                    <Stop offset="0" stopColor="#FFFFFF" />
                    <Stop offset="0.5" stopColor="#EEF2F7" />
                    <Stop offset="1" stopColor="#B8C2D1" />
                </RadialGradient>
                <RadialGradient id="sbfShade" cx="40%" cy="35%" r="70%">
                    <Stop offset="0" stopColor="#E2E8F0" />
                    <Stop offset="1" stopColor="#9AA5B8" />
                </RadialGradient>
                <RadialGradient id="sbfScreen" cx="38%" cy="30%" r="75%">
                    <Stop offset="0" stopColor="#1A2A44" />
                    <Stop offset="0.6" stopColor="#0B1220" />
                    <Stop offset="1" stopColor="#060A12" />
                </RadialGradient>
                <RadialGradient id="sbfTip" cx="40%" cy="35%" r="65%">
                    <Stop offset="0" stopColor="#ECFDF5" />
                    <Stop offset="0.45" stopColor={LED_CORE} />
                    <Stop offset="1" stopColor={LED} />
                </RadialGradient>
            </Defs>

            {body ? (
                <G>
                    <Ellipse cx="50" cy="116" rx="26" ry="3.2" fill="#000000" opacity={0.4} />
                    <Ellipse cx="41.5" cy="111" rx="5.6" ry="3.8" fill="url(#sbfShade)" />
                    <Ellipse cx="58.5" cy="111" rx="5.6" ry="3.8" fill="url(#sbfShade)" />
                    <Rect x="18.5" y="84" width="11" height="17" rx="5.5" fill="url(#sbfShell)" transform="rotate(22 24 92.5)" />
                    <Rect x="70.5" y="84" width="11" height="17" rx="5.5" fill="url(#sbfShell)" transform="rotate(-22 76 92.5)" />
                    <Rect x="27" y="98" width="46" height="11" rx="5.5" fill="url(#sbfShell)" stroke={SHELL_EDGE} strokeWidth={0.6} />
                    <Rect x="29.5" y="80" width="41" height="25" rx="10" fill="url(#sbfShell)" stroke={SHELL_EDGE} strokeWidth={0.6} />
                    <Rect x="44" y="91" width="12" height="2.6" rx="1.3" fill="#0B1220" />
                </G>
            ) : null}

            {/* Antenna */}
            <Line x1="50" y1="27" x2="50" y2="11" stroke={SHELL_EDGE} strokeWidth={2.8} strokeLinecap="round" />
            <Circle cx="50" cy="9.5" r="7" fill={LED} opacity={0.3} />
            <Circle cx="50" cy="9.5" r="4" fill="url(#sbfTip)" />

            {/* Ear pods and their light rings */}
            <Ellipse cx="13.3" cy="55" rx="4.4" ry="7.8" fill="url(#sbfShade)" />
            <Ellipse cx="86.7" cy="55" rx="4.4" ry="7.8" fill="url(#sbfShade)" />
            <Ellipse cx="9.6" cy="55" rx="1" ry="4.4" fill="none" stroke={LED} strokeWidth={1.4} />
            <Ellipse cx="90.4" cy="55" rx="1" ry="4.4" fill="none" stroke={LED} strokeWidth={1.4} />

            {/* Helmet and screen */}
            <Rect x="14.2" y="26" width="71.6" height="60.5" rx="22.4" fill="url(#sbfShell)" />
            <Ellipse cx="29" cy="32.5" rx="9" ry="3.6" fill="#FFFFFF" opacity={0.85} transform="rotate(-16 29 32.5)" />
            <Rect x="22" y="37.2" width="56" height="38" rx="16.7" fill="url(#sbfScreen)" />
            <Path d="M31 41.2 Q50 38.2 69 41.2" fill="none" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={2.4} strokeLinecap="round" />
            <Circle cx="70.5" cy="43" r="1.4" fill="#FFFFFF" opacity={0.75} />

            {/* Face: glow, then the lights, then their sparkle */}
            <Circle cx="39.9" cy="55.2" r="9" fill={LED} opacity={0.25} />
            <Circle cx="60.1" cy="55.2" r="9" fill={LED} opacity={0.25} />
            <Path d="M45.8 65.7 Q50 70.5 54.2 65.7" fill="none" stroke={LED} strokeWidth={5} strokeLinecap="round" opacity={0.25} />
            <Circle cx="39.9" cy="55.2" r="5.9" fill={LED_CORE} />
            <Circle cx="60.1" cy="55.2" r="5.9" fill={LED_CORE} />
            <Path d="M45.8 65.7 Q50 70.5 54.2 65.7" fill="none" stroke={LED_CORE} strokeWidth={2.4} strokeLinecap="round" />
            <Circle cx="38.2" cy="53.2" r="1.6" fill="#FFFFFF" opacity={0.92} />
            <Circle cx="58.4" cy="53.2" r="1.6" fill="#FFFFFF" opacity={0.92} />
            <Ellipse cx="31.8" cy="63.5" rx="3.7" ry="2" fill={CHEEK} opacity={0.6} />
            <Ellipse cx="68.2" cy="63.5" rx="3.7" ry="2" fill={CHEEK} opacity={0.6} />
        </Svg>
    );
}

/**
 * The tab-dock mark: the bot's face drawn as a line icon, like the dock's other tab
 * icons (owner, 26 Oct: the standing bot with its ring and glow was too much; of the
 * calmer options, the line icon). Rounded helmet, antenna, two eyes; `color` is the
 * tab's colour, so it sits in the dock the same way the other icons do.
 */
export function StashBotMark({ size = 22, color }: { size?: number; color: string }) {
    return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false} importantForAccessibility="no-hide-descendants">
            <Line x1="12" y1="6" x2="12" y2="3.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
            <Rect x="3.5" y="6" width="17" height="14" rx="5" stroke={color} strokeWidth={2} />
            <Circle cx="9" cy="13" r="1.2" fill={color} />
            <Circle cx="15" cy="13" r="1.2" fill={color} />
        </Svg>
    );
}
