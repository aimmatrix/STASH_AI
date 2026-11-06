/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { SolonCharacter } from '../../lib/solonCharacter';
import { shade } from './volume';

export const FINANCE_PROPS = {
    solon: 'tablet', african_mum: 'household ledger', desi_aunty: 'calculator',
    posh_banker: 'leather folio', gen_z_bestie: 'phone', wise_shifu: 'scroll',
} as const;
const palette = {
    solon: ['#D8A47A', '#1D2B4F'], african_mum: ['#8A5431', '#2350C8'],
    desi_aunty: ['#C48A5E', '#7E1E45'], posh_banker: ['#F1C6A8', '#1E2A48'],
    gen_z_bestie: ['#E6B18A', '#7FC1FF'], wise_shifu: ['#EFC8A0', '#B5523B'],
} as const;

/** Compact vector rendition of assets/images/logo-mark.png, tinted to the material.
 * Dollar, stacked chevrons and status dot stay legible at call-portrait scale.
 */
function stashStamp(x: number, y: number, width: number, ink: string, glint: string, dot: string) {
    const mark = (fill: string, accent: string) => <G fill={fill}>
        <Path d="M255 110 C250 88 231 72 206 68 V51 Q206 46 201 46 H184 Q178 46 178 52 V68 C145 73 124 92 124 121 C124 149 141 162 178 173 V216 C161 211 154 200 151 193 L122 202 Q121 203 122 207 C129 231 149 244 178 248 V265 Q178 270 183 270 H201 Q206 270 206 265 V248 C240 242 259 223 259 196 C259 168 242 154 206 145 V99 Q221 103 227 119 Z M178 99 V136 C163 131 157 126 157 119 C157 109 163 103 178 99 Z M206 182 C221 187 227 193 227 200 C227 208 220 214 206 217 Z" fillRule="evenodd"/>
        <Path d="M49 176 Q49 166 58 170 L108 197 Q111 230 138 254 L55 207 Q49 204 49 198 Z M275 197 L323 170 Q332 166 332 176 V198 Q332 204 326 208 L245 254 Q269 232 275 197 Z"/>
        <Path d="M49 243 Q49 233 58 237 L158 294 Q190 310 222 294 L323 237 Q332 233 332 243 V269 Q332 274 326 278 L221 334 Q190 347 159 334 L55 278 Q49 274 49 268 Z"/>
        <Circle cx={304} cy={76} r={31} fill={accent}/>
    </G>;
    // A tiny lower highlight reads as embossing, without adding a sticker border.
    return <G transform={`translate(${x} ${y}) scale(${width/300}) translate(-192 -192)`} opacity={0.94}>
        <G transform="translate(0 5)" opacity={0.38}>{mark(glint,glint)}</G>
        {mark(ink,dot)}
    </G>;
}

// We see the reverse side: screens, keys and readable pages face the character.
function object(character: keyof typeof FINANCE_PROPS) {
    switch (character) {
        case 'wise_shifu': return <G>
            <Path d="M76 173 Q120 167 164 173 L164 224 Q120 218 76 224 Z" fill="#EBD6A1"/>
            <Path d="M82 177 Q120 172 157 177 M83 218 Q120 213 157 218" stroke="#FFF0C5" strokeWidth={1.5} fill="none"/>
            <Path d="M88 177 Q85 197 88 219 M151 176 Q155 198 152 219" stroke="#C9AC76" strokeWidth={1} opacity={0.4} fill="none"/>
            {stashStamp(120,198,29,'#8A6545','#FFF0C5','#68865C')}
            {[75,161].map(x=><G key={x}><Rect x={x} y={170} width={6} height={57} rx={3} fill="#BB8953"/><Circle cx={x+3} cy={171} r={4} fill="#E7BD7D"/><Circle cx={x+3} cy={226} r={4} fill="#BB8953"/></G>)}
        </G>;
        case 'gen_z_bestie': return <G rotation={-7} origin="120,201">
            <Rect x={99} y={164} width={42} height={67} rx={8} fill="#7154AA"/>
            <Rect x={102} y={166} width={36} height={62} rx={6} fill="#B59BDF"/>
            <Rect x={105} y={170} width={14} height={18} rx={5} fill="#8E72B9"/>
            {[175,183].map(y=><G key={y}><Circle cx={110} cy={y} r={3.1} fill="#342D49"/><Circle cx={109.2} cy={y-0.8} r={0.9} fill="#A1C6DD"/></G>)}
            <Circle cx={115} cy={179} r={1.5} fill="#FFF1CF"/>
            {stashStamp(121,207,22,'#F4E4FA','#FFFFFF','#79D1B1')}
            <Path d="M104 211 v10" stroke="#D6C4F0" strokeWidth={1.5} strokeLinecap="round"/>
        </G>;
        case 'desi_aunty': return <G rotation={5} origin="120,202">
            <Rect x={96} y={167} width={49} height={64} rx={8} fill="#A8506D"/>
            <Rect x={100} y={170} width={41} height={57} rx={6} fill="#BE7789"/>
            <Rect x={107} y={202} width={27} height={20} rx={3} fill="#A76378" stroke="#874A60" strokeWidth={0.7}/>
            <Path d="M116 205 h9" stroke="#874A60" strokeWidth={1.2} strokeLinecap="round"/>
            {stashStamp(121,185,23,'#F7D7CF','#FFEAE2','#BEE0C7')}
            {[174,223].map(y=>[103,138].map(x=><Circle key={`${x}-${y}`} cx={x} cy={y} r={1} fill="#704653"/>))}
        </G>;
        case 'posh_banker': return <G>
            {/* Outer leather covers and spine; just the page edges peek above. */}
            <Path d="M78 172 Q99 166 120 176 Q141 166 162 172 L160 226 Q141 219 120 229 Q100 219 80 226 Z" fill="#F1E5CB"/>
            <Path d="M75 175 Q99 169 120 180 Q141 169 165 175 L163 230 Q140 224 120 233 Q100 224 77 230 Z" fill="#604936"/>
            <Path d="M80 179 Q99 174 115 182 V226 Q99 220 81 226 Z M125 182 Q141 174 160 179 L159 226 Q140 220 125 226 Z" fill="none" stroke="#A48A64" strokeWidth={0.8}/>
            <Path d="M120 181 v49" stroke="#3E3028" strokeWidth={3}/>
            {stashStamp(143,203,23,'#DEBE7A','#FFF0BD','#B9CF91')}
        </G>;
        case 'african_mum': return <G rotation={-3} origin="120,203">
            <Rect x={82} y={173} width={76} height={56} rx={4} fill="#FFF0D1"/>
            <Rect x={81} y={177} width={78} height={54} rx={5} fill="#417567"/>
            <Path d="M94 181 h59 v45 H94 Z" fill="none" stroke="#8EB39A" strokeWidth={1}/>
            <Path d="M96 178 v52" stroke="#2B544C" strokeWidth={2}/>
            {[184,196,208,220].map(y=><Path key={y} d={`M83 ${y} h9`} stroke="#E9C46A" strokeWidth={2.5} strokeLinecap="round"/>)}
            <Path d="M137 177 v12 l4 -3 4 3 v-12" fill="#E9C46A"/>
            {stashStamp(125,204,28,'#E5D69E','#FFF0C6','#A8DCC3')}
        </G>;
        case 'solon': return <G>
            <Rect x={80} y={174} width={81} height={55} rx={7} fill="#334A60"/>
            <Rect x={83} y={176} width={75} height={50} rx={6} fill="#728C9D"/>
            <Rect x={87} y={180} width={12} height={10} rx={3} fill="#455F75"/>
            <Circle cx={92} cy={185} r={3} fill="#243345"/>
            <Circle cx={91.3} cy={184.2} r={0.9} fill="#A1C6DD"/>
            {stashStamp(122,201,28,'#DCE8EC','#FFFFFF','#A5D8C6')}
            {[116,121,126].map(x=><Circle key={x} cx={x} cy={221} r={0.8} fill="#455F75"/>)}
        </G>;
    }
}

/** The prop and its two gripping hands share a single rig; wrists cannot drift apart. */
export function FinanceProp({ character, active, size, calm }: { character: SolonCharacter; active: boolean; size: number; calm: boolean }) {
    const lift = useSharedValue(0);
    const sway = useSharedValue(0);
    useEffect(() => {
        cancelAnimation(lift); cancelAnimation(sway);
        lift.value = calm ? (active ? 1 : 0) : withTiming(active ? 1 : 0, { duration: active ? 480 : 320, easing: Easing.inOut(Easing.cubic) });
        sway.value = 0;
        if (active && !calm) sway.value = withRepeat(withSequence(withTiming(1, { duration: 1300 }), withTiming(-1, { duration: 1700 })), -1, true);
        return () => { cancelAnimation(lift); cancelAnimation(sway); };
    }, [active, calm, character, lift, sway]);
    const style = useAnimatedStyle(() => ({
        opacity: lift.value,
        transform: [{ translateY: (1-lift.value)*85*size/240 }, { rotate: `${sway.value*1.3}deg` }, { scaleX: 0.88+0.12*lift.value }],
    }));
    const art = useMemo(() => {
        const [skin, sleeve] = palette[character];
        const narrow = character === 'gen_z_bestie' || character === 'desi_aunty';
        const left = narrow ? 98 : 79;
        const right = narrow ? 144 : 163;
        return shade(<G>
            <Path d={`M63 232 Q64 218 ${left-8} 204 L${left+7} 213 Q87 226 83 238 Z`} fill={sleeve}/>
            <Path d={`M177 232 Q176 218 ${right+8} 204 L${right-7} 213 Q153 226 157 238 Z`} fill={sleeve}/>
            {object(character)}
            <Path d={`M${left-7} 206 Q${left-9} 198 ${left-4} 196 Q${left} 196 ${left+1} 201 L${left+6} 199 Q${left+11} 200 ${left+8} 205 L${left+3} 209 Q${left+7} 214 ${left+3} 217 Q${left-3} 219 ${left-8} 213 Z`} fill={skin}/>
            <Path d={`M${right+7} 206 Q${right+9} 198 ${right+4} 196 Q${right} 196 ${right-1} 201 L${right-6} 199 Q${right-11} 200 ${right-8} 205 L${right-3} 209 Q${right-7} 214 ${right-3} 217 Q${right+3} 219 ${right+8} 213 Z`} fill={skin}/>
            {character==='desi_aunty' ? <G stroke="#E9C46A" strokeWidth={3} fill="none"><Path d={`M${left-10} 215 l9 6`}/><Path d={`M${right+10} 215 l-9 6`}/></G> : null}
        </G>);
    }, [character]);
    if (!art) return null;
    return <Animated.View pointerEvents="none" testID={active ? `solon-finance-${character}` : undefined} style={[StyleSheet.absoluteFill, style]}>
        <Svg width={size} height={size} viewBox="0 0 240 240">{art.defs}{art.node}</Svg>
    </Animated.View>;
}
