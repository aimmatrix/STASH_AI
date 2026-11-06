/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { PlanGoal } from '../types';

/** Small sculpted scenes: vector artwork stays crisp at every screen density. */
export function GoalArtwork({ goal }: { goal: PlanGoal }) {
    // Each page stays mounted in the pager. Unique IDs also keep web SVG fills
    // scoped to their own scene rather than resolving another page's gradient.
    const id = `goal-${goal}`;
    const fill = (name: string) => `url(#${id}-${name})`;
    return (
        <Svg width="100%" height="100%" viewBox="0 0 320 260">
            <Defs>
                <LinearGradient id={`${id}-mint`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop stopColor="#D5FFE3" /><Stop offset="0.42" stopColor="#83DEB1" /><Stop offset="1" stopColor="#329D80" />
                </LinearGradient>
                <LinearGradient id={`${id}-edge`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop stopColor="#63C49D" /><Stop offset="1" stopColor="#17604E" />
                </LinearGradient>
                <LinearGradient id={`${id}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop stopColor="#FFF3B5" /><Stop offset="0.48" stopColor="#F7D477" /><Stop offset="1" stopColor="#CC9340" />
                </LinearGradient>
                <LinearGradient id={`${id}-cream`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop stopColor="#FFFCED" /><Stop offset="1" stopColor="#C7DDD0" />
                </LinearGradient>
                <LinearGradient id={`${id}-glass`} x1="0%" y1="0%" x2="100%" y2="70%">
                    <Stop stopColor="#C5FBE2" stopOpacity="0.8" /><Stop offset="0.36" stopColor="#71CAA6" stopOpacity="0.25" /><Stop offset="1" stopColor="#61BB9A" stopOpacity="0.58" />
                </LinearGradient>
                <LinearGradient id={`${id}-purple`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop stopColor="#E5DEFF" /><Stop offset="0.5" stopColor="#B7ADEB" /><Stop offset="1" stopColor="#7A76B5" />
                </LinearGradient>
            </Defs>
            {goal === 'last' ? <G transform="rotate(-8 160 140)">
                {/* The back, tucked-in cards, and the offset rim give the wallet thickness. */}
                <Rect x="66" y="92" width="205" height="133" rx="31" fill="#174B40" />
                <Rect x="58" y="81" width="205" height="133" rx="31" fill={fill('edge')} stroke="#81D0AC" />
                <G transform="rotate(-9 135 85)">
                    <Rect x="82" y="43" width="131" height="97" rx="15" fill="#8C83B0" />
                    <Rect x="79" y="38" width="131" height="97" rx="15" fill={fill('purple')} stroke="#EDE5FF" />
                    <Rect x="94" y="55" width="30" height="8" rx="4" fill="#FFFFFF" opacity="0.6" />
                    <Path d="M94 78H157" stroke="#72649F" strokeWidth="5" strokeLinecap="round" opacity="0.45" />
                </G>
                <G transform="rotate(8 177 104)">
                    <Rect x="104" y="66" width="133" height="88" rx="15" fill={fill('cream')} stroke="#FFFFFF" />
                    <Rect x="120" y="82" width="26" height="19" rx="5" fill={fill('gold')} />
                    <Path d="M194 83Q204 89 194 95M200 79Q214 89 200 99" stroke="#84988A" strokeWidth="2" fill="none" strokeLinecap="round" />
                </G>
                <Rect x="57" y="105" width="207" height="111" rx="29" fill={fill('mint')} stroke="#B3F4CF" strokeWidth="1.5" />
                <Path d="M74 130V184Q74 200 90 200H231" stroke="#E1FFEA" opacity="0.4" strokeWidth="2" fill="none" strokeDasharray="3 6" strokeLinecap="round" />
                <Rect x="225" y="135" width="52" height="48" rx="16" fill="#206951" />
                <Rect x="222" y="130" width="52" height="48" rx="16" fill={fill('edge')} stroke="#9CE5BC" />
                <Circle cx="246" cy="153" r="7" fill={fill('gold')} stroke="#FFF1B6" />
                {/* A quiet smile, rather than another feature icon. */}
                <Ellipse cx="131" cy="151" rx="4" ry="6" fill="#205A47" />
                <Ellipse cx="168" cy="151" rx="4" ry="6" fill="#205A47" />
                <Path d="M140 164Q150 176 161 164" fill="none" stroke="#205A47" strokeWidth="3.5" strokeLinecap="round" />
                <Ellipse cx="118" cy="165" rx="9" ry="5" fill="#F1BFB0" opacity="0.65" />
                <Ellipse cx="180" cy="165" rx="9" ry="5" fill="#F1BFB0" opacity="0.65" />
            </G> : goal === 'aside' ? <G>
                {/* A leaf and a transparent jar make the goal feel tangible. */}
                <Path d="M181 92Q181 52 204 32" fill="none" stroke="#8DD5A4" strokeWidth="5" strokeLinecap="round" />
                <Path d="M190 60C163 63 152 43 158 29C183 28 199 39 190 60Z" fill={fill('mint')} stroke="#B8EFC6" />
                <Path d="M195 46C193 22 213 13 234 21C233 43 216 55 195 46Z" fill={fill('mint')} stroke="#B8EFC6" />
                <Path d="M112 87V103C87 115 81 137 83 163L88 205Q90 229 159 231Q229 230 233 204L237 159C239 132 229 114 208 103V87Z" fill="#204A41" stroke="#6BAE91" strokeWidth="2" />
                {[0, 1, 2].map(i => <G key={i} transform={`translate(0 ${-i * 17})`}>
                    <Path d="M103 185V197C103 215 184 215 184 197V185Z" fill="#B28139" />
                    <Ellipse cx="143" cy="185" rx="40" ry="13" fill={fill('gold')} stroke="#FFF0B0" />
                    <Ellipse cx="143" cy="185" rx="29" ry="8" fill="none" stroke="#CA9F51" />
                </G>)}
                <G transform="rotate(-24 194 172)">
                    <Ellipse cx="199" cy="175" rx="22" ry="33" fill="#BA873E" />
                    <Ellipse cx="193" cy="172" rx="22" ry="33" fill={fill('gold')} stroke="#FFF0B0" />
                    <Ellipse cx="193" cy="172" rx="15" ry="25" fill="none" stroke="#CAA054" strokeWidth="2" />
                    <Path d="M187 173L192 179L201 166" fill="none" stroke="#AE8039" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </G>
                <Path d="M112 87V103C87 115 81 137 83 163L88 205Q90 229 159 231Q229 230 233 204L237 159C239 132 229 114 208 103V87Z" fill={fill('glass')} stroke="#B5E8CE" strokeWidth="2" />
                <Path d="M105 123Q96 133 99 163L102 194" stroke="#E6FFF0" strokeOpacity="0.55" strokeWidth="6" strokeLinecap="round" fill="none" />
                <Path d="M222 135L221 178" stroke="#D2F7E3" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
                <Rect x="105" y="81" width="110" height="26" rx="12" fill={fill('edge')} stroke="#ABDEC0" />
                <Ellipse cx="160" cy="82" rx="55" ry="12" fill={fill('mint')} stroke="#D4F6DE" />
                <Ellipse cx="160" cy="80" rx="31" ry="4" fill="#29694E" />
                <G transform="rotate(16 126 54)">
                    <Ellipse cx="130" cy="55" rx="22" ry="28" fill="#BB8E48" />
                    <Ellipse cx="125" cy="52" rx="22" ry="28" fill={fill('gold')} stroke="#FFF3B9" />
                    <Ellipse cx="125" cy="52" rx="15" ry="20" fill="none" stroke="#CAA054" strokeWidth="2" />
                </G>
            </G> : <G transform="rotate(-7 160 140)">
                <Rect x="86" y="41" width="165" height="187" rx="24" fill="#504E77" transform="rotate(13 168 135)" />
                <Rect x="80" y="32" width="165" height="187" rx="24" fill={fill('purple')} stroke="#D5CCF9" transform="rotate(13 168 135)" />
                <Rect x="62" y="47" width="169" height="183" rx="24" fill="#749E8D" />
                <Rect x="57" y="39" width="169" height="183" rx="24" fill={fill('cream')} stroke="#F7FFF3" strokeWidth="1.5" />
                <Rect x="80" y="64" width="68" height="8" rx="4" fill="#366753" />
                <Rect x="80" y="80" width="106" height="5" rx="2.5" fill="#A8BEAD" />
                {[0, 1, 2].map(i => <G key={i} transform={`translate(0 ${i * 34})`}>
                    <Rect x="78" y="101" width="128" height="28" rx="10" fill="#FFFFFF" fillOpacity="0.65" />
                    <Circle cx="93" cy="115" r="8" fill={i === 1 ? '#E8D1A0' : '#B4DEBF'} />
                    <Path d="M90 115L92 117L96 112" fill="none" stroke="#42705A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    <Rect x="109" y="112" width={i === 1 ? 49 : 63} height="5" rx="2.5" fill="#9BB3A5" />
                </G>)}
                <G transform="rotate(14 230 187)">
                    <Rect x="181" y="146" width="80" height="77" rx="24" fill="#246C56" />
                    <Rect x="177" y="139" width="80" height="77" rx="24" fill={fill('mint')} stroke="#D6FBE1" />
                    <Path d="M197 176L211 189L236 163" stroke="#2C7757" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    <Path d="M197 173L211 186L236 160" stroke="#F1FFDF" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </G>
            </G>}
        </Svg>
    );
}
