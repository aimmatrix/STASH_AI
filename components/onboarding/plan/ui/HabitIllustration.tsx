/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
import React from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from './useReducedMotion';

export const HABIT_PALETTES: Record<string, { light: string; deep: string; wash: string }> = {
    going_out: { light: '#F5CD94', deep: '#BD7950', wash: '#342B2B' },
    groceries: { light: '#BCE4AC', deep: '#529979', wash: '#213B32' },
    transport: { light: '#AFCFEF', deep: '#5C90BF', wash: '#243448' },
    subscriptions: { light: '#CCBAF2', deep: '#8A70BD', wash: '#302B45' },
    bills: { light: '#F0DA94', deep: '#B79748', wash: '#353429' },
    rent: { light: '#A8E4CA', deep: '#4DAB91', wash: '#213C39' },
};

/** Local vector sculptures: no network, image loading state, or new native dependency. */
export function HabitIllustration({ id, compact = false }: { id: string; compact?: boolean }) {
    const reduced = useReducedMotion();
    const phase = useSharedValue(0);
    const unique = React.useId().replace(/:/g, '');
    const palette = HABIT_PALETTES[id] ?? HABIT_PALETTES.rent;
    const fill = (name: string) => `url(#${unique}-${name})`;
    React.useEffect(() => {
        const animate = (active: boolean) => {
            cancelAnimation(phase); phase.value = 0;
            if (active && !reduced && !compact) phase.value = withRepeat(withTiming(Math.PI * 2, { duration: 5800, easing: Easing.linear }), -1, false);
        };
        animate(AppState.currentState === 'active');
        const sub = AppState.addEventListener('change', state => animate(state === 'active'));
        return () => { sub.remove(); cancelAnimation(phase); };
    }, [compact, phase, reduced]);
    const float = useAnimatedStyle(() => ({ transform: [{ translateY: reduced ? 0 : Math.sin(phase.value) * 5 }, { rotate: `${reduced ? 0 : Math.sin(phase.value) * 1.5}deg` }] }));
    return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.scene, compact && styles.compact]}>
        <View style={[styles.halo, { backgroundColor: palette.wash }, compact && styles.smallHalo]} />
        {!compact && <><View style={[styles.orbit, { borderColor: palette.light + '18' }]} /><View style={[styles.spark, { backgroundColor: palette.light }]} /><View style={[styles.dot, { backgroundColor: palette.light }]} /></>}
        <Animated.View style={[styles.art, float]}>
            <Svg width="100%" height="100%" viewBox="0 0 280 220">
                <Defs>
                    <LinearGradient id={`${unique}-main`} x1="0%" y1="0%" x2="100%" y2="100%"><Stop stopColor="#F1FFF2" /><Stop offset="0.36" stopColor={palette.light} /><Stop offset="1" stopColor={palette.deep} /></LinearGradient>
                    <LinearGradient id={`${unique}-cream`} x1="0%" y1="0%" x2="100%" y2="100%"><Stop stopColor="#FFFAE9" /><Stop offset="1" stopColor="#C9D6C8" /></LinearGradient>
                    <LinearGradient id={`${unique}-gold`} x1="0%" y1="0%" x2="100%" y2="100%"><Stop stopColor="#FFF0B8" /><Stop offset="1" stopColor="#D6A451" /></LinearGradient>
                    <LinearGradient id={`${unique}-green`} x1="0%" y1="0%" x2="100%" y2="100%"><Stop stopColor="#C3EAA8" /><Stop offset="1" stopColor="#4F9F75" /></LinearGradient>
                    <LinearGradient id={`${unique}-dark`} x1="0%" y1="0%" x2="100%" y2="100%"><Stop stopColor="#476C73" /><Stop offset="1" stopColor="#1D3540" /></LinearGradient>
                </Defs>
                <Ellipse cx="141" cy="202" rx="79" ry="9" fill="#000" opacity="0.18" />
                {id === 'rent' ? <G transform="rotate(-6 140 110)">
                    <Path d="M74 104L147 43L215 97V182L145 202L74 176Z" fill={palette.deep} />
                    <Path d="M67 99L132 45L191 96V186L132 201L67 176Z" fill={fill('main')} stroke="#CDF5DE" strokeWidth="1.5" />
                    <Path d="M132 45L191 96L217 92L151 38Z" fill="#2D615A" />
                    <Path d="M53 99L128 33Q132 30 137 34L203 89L190 107L132 60L69 116Z" fill={fill('cream')} stroke="#F9FFED" strokeWidth="2" />
                    <Path d="M140 144Q140 128 155 126Q171 124 171 142V192L140 200Z" fill="#317C6C" />
                    <Circle cx="162" cy="164" r="3" fill={fill('gold')} />
                    <Rect x="84" y="121" width="34" height="36" rx="8" fill={fill('dark')} stroke="#EDFFDF" strokeWidth="4" />
                    <Path d="M101 123V155M86 139H115" stroke="#CDEACF" strokeWidth="3" />
                    <G transform="translate(199 135) rotate(18)"><Circle cx="0" cy="0" r="17" fill="none" stroke="#D8AA57" strokeWidth="9" /><Circle cx="-2" cy="-2" r="17" fill="none" stroke={fill('gold')} strokeWidth="7" /><Path d="M0 17V53H13V43H7V35H15" fill="none" stroke={fill('gold')} strokeWidth="7" strokeLinecap="round" /></G>
                </G> : id === 'transport' ? <G transform="rotate(-7 140 110)">
                    <Path d="M93 191L76 211M185 189L199 209" stroke="#6B8291" strokeWidth="6" strokeLinecap="round" />
                    <Path d="M81 203H194" stroke="#6B8291" strokeWidth="4" />
                    <Rect x="76" y="36" width="137" height="155" rx="34" fill={palette.deep} />
                    <Rect x="65" y="28" width="137" height="155" rx="34" fill={fill('main')} stroke="#D8EDFB" strokeWidth="2" />
                    <Rect x="93" y="40" width="80" height="13" rx="6" fill="#3B6381" />
                    <Rect x="80" y="63" width="109" height="65" rx="17" fill={fill('dark')} stroke="#D6E8ED" strokeWidth="3" />
                    <Path d="M134 65V127" stroke="#B9D9E4" strokeWidth="3" />
                    <Path d="M89 74L117 74L88 111Z" fill="#ABCBCF" opacity="0.28" />
                    <Circle cx="93" cy="151" r="9" fill={fill('gold')} stroke="#FFF5CE" strokeWidth="2" /><Circle cx="175" cy="151" r="9" fill={fill('gold')} stroke="#FFF5CE" strokeWidth="2" />
                    <Path d="M116 155H152" stroke="#547E9B" strokeWidth="5" strokeLinecap="round" />
                    <G transform="rotate(20 211 153)"><Rect x="183" y="133" width="51" height="65" rx="10" fill={fill('cream')} stroke="#FFFCED" /><Path d="M193 150H221M193 157H213M193 179H219" stroke="#7C9EAB" strokeWidth="3" strokeLinecap="round" /><Path d="M183 169H234" stroke="#AABFBF" strokeDasharray="3 4" /></G>
                </G> : id === 'groceries' ? <G transform="rotate(-6 140 115)">
                    <G transform="rotate(16 161 71)"><Rect x="146" y="20" width="30" height="106" rx="15" fill={fill('gold')} stroke="#FFF0BE" /><Path d="M155 36L170 43M153 54L170 62M152 74L168 82" stroke="#C89D5F" strokeWidth="4" strokeLinecap="round" /></G>
                    <Path d="M97 97C58 64 83 26 103 36C106 15 129 20 128 43C158 46 146 82 117 100Z" fill={fill('green')} stroke="#D4EDB9" />
                    <Path d="M99 51L117 105" stroke="#629C69" strokeWidth="4" strokeLinecap="round" />
                    <Path d="M68 90L85 190Q141 214 202 188L216 89Z" fill={palette.deep} />
                    <Path d="M60 86L79 187Q135 205 192 183L207 87Z" fill={fill('main')} stroke="#D8F1BE" strokeWidth="2" />
                    <Ellipse cx="134" cy="88" rx="73" ry="15" fill="#4C8262" />
                    <Path d="M101 112V93Q101 57 133 58Q167 59 167 92V111" fill="none" stroke="#DFF5C5" strokeWidth="9" strokeLinecap="round" />
                    <Path d="M110 151Q132 173 155 149" fill="none" stroke="#52866A" strokeWidth="4" strokeLinecap="round" />
                    <Circle cx="201" cy="180" r="22" fill="#DD9F83" /><Circle cx="197" cy="176" r="22" fill="#F1B698" /><Path d="M199 155Q195 144 201 140" stroke="#678F65" strokeWidth="4" fill="none" /><Path d="M199 148Q214 136 219 149Q211 158 199 148" fill={fill('green')} />
                </G> : id === 'subscriptions' ? <G transform="rotate(-9 140 110)">
                    <Rect x="81" y="43" width="123" height="146" rx="28" fill={palette.deep} />
                    <Rect x="73" y="35" width="123" height="146" rx="28" fill={fill('main')} stroke="#E8DAFF" strokeWidth="2" />
                    <Circle cx="135" cy="108" r="34" fill="#F6F0FF" fillOpacity="0.7" /><Path d="M125 89L153 108L125 127Z" fill="#8974B1" />
                    <Path d="M109 156H160" stroke="#F5F0FF" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
                    <Path d="M61 135V100C61 12 213 13 213 100V135" fill="none" stroke="#4B4166" strokeWidth="18" strokeLinecap="round" />
                    <Path d="M57 129V97C57 13 207 13 207 97V129" fill="none" stroke={fill('cream')} strokeWidth="12" strokeLinecap="round" />
                    <Rect x="43" y="104" width="32" height="55" rx="14" fill={fill('cream')} stroke="#F8FFEF" /><Rect x="190" y="103" width="32" height="55" rx="14" fill={fill('cream')} stroke="#F8FFEF" />
                    <Circle cx="211" cy="181" r="23" fill={fill('gold')} stroke="#FFF2BC" /><Path d="M207 187V170L218 167V181M207 187C193 182 196 195 205 190M218 181C206 177 207 189 217 185" fill="none" stroke="#A78442" strokeWidth="3" strokeLinecap="round" />
                </G> : id === 'bills' ? <G transform="rotate(-8 140 110)">
                    <Path d="M88 32H192Q207 32 207 48V193L195 184L183 195L171 184L159 195L147 184L135 195L123 184L111 195L99 184L88 191Z" fill="#9D9C81" />
                    <Path d="M76 24H180Q195 24 195 40V185L183 176L171 187L159 176L147 187L135 176L123 187L111 176L99 187L87 176L76 183Z" fill={fill('cream')} stroke="#FFFFEA" strokeWidth="1.5" />
                    <Path d="M96 49H149M96 62H169" stroke="#92AC9C" strokeWidth="6" strokeLinecap="round" />
                    <Rect x="95" y="84" width="79" height="11" rx="5" fill="#D7DECB" /><Rect x="95" y="106" width="57" height="8" rx="4" fill="#D7DECB" />
                    <Path d="M95 149H154" stroke="#7F9A85" strokeWidth="3" strokeLinecap="round" strokeDasharray="3 5" />
                    <G transform="rotate(15 198 145)"><Rect x="163" y="109" width="66" height="74" rx="22" fill={palette.deep} /><Rect x="159" y="103" width="66" height="74" rx="22" fill={fill('main')} stroke="#FFF0BD" /><Path d="M196 115L175 143H191L184 164L210 134H195Z" fill="#A38641" /><Path d="M193 112L172 140H188L181 161L207 131H192Z" fill="#FFFADE" /></G>
                </G> : <G transform="rotate(-7 140 110)">
                    <G transform="rotate(13 202 90)"><Path d="M173 57H232L225 150Q205 161 182 150Z" fill={fill('cream')} stroke="#FFF9E7" /><Path d="M185 70H224L220 126H188Z" fill={fill('main')} /><Rect x="168" y="49" width="68" height="14" rx="7" fill={fill('main')} stroke="#FFE2B1" /><Path d="M211 49V26L230 19" fill="none" stroke="#9AD5BC" strokeWidth="7" strokeLinecap="round" /></G>
                    <Ellipse cx="125" cy="159" rx="83" ry="37" fill="#8A6550" />
                    <Path d="M44 135Q51 200 127 202Q199 197 207 133Z" fill={fill('main')} stroke="#F4C898" strokeWidth="2" />
                    <Ellipse cx="125" cy="132" rx="81" ry="32" fill={fill('cream')} stroke="#FFEFCE" strokeWidth="3" />
                    <Ellipse cx="125" cy="131" rx="69" ry="23" fill="#B9885D" />
                    <Path d="M70 128Q87 110 106 131T142 129T180 129M75 140Q98 120 120 140T171 138" stroke="#F6D58A" strokeWidth="7" fill="none" strokeLinecap="round" />
                    <Ellipse cx="93" cy="119" rx="14" ry="8" fill={fill('green')} transform="rotate(-25 93 119)" /><Ellipse cx="156" cy="125" rx="17" ry="8" fill={fill('green')} transform="rotate(20 156 125)" /><Circle cx="125" cy="121" r="7" fill="#DD9B7D" />
                    <Path d="M83 76Q72 65 86 53M111 81Q100 65 114 48" fill="none" stroke="#FFEAC2" strokeOpacity="0.5" strokeWidth="4" strokeLinecap="round" />
                </G>}
            </Svg>
        </Animated.View>
    </View>;
}
const styles = StyleSheet.create({
    scene: { width: '100%', maxWidth: 320, height: 220, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
    compact: { height: 142 },
    halo: { position: 'absolute', width: 188, height: 188, borderRadius: 94 },
    smallHalo: { width: 120, height: 120, borderRadius: 60 },
    orbit: { position: 'absolute', width: 242, height: 182, borderRadius: 120, borderWidth: 1, transform: [{ rotate: '-18deg' }] },
    art: { width: '100%', height: '100%' },
    spark: { position: 'absolute', left: 22, top: 65, width: 7, height: 7, borderRadius: 2, transform: [{ rotate: '24deg' }] },
    dot: { position: 'absolute', right: 21, bottom: 44, width: 5, height: 5, borderRadius: 3 },
});
