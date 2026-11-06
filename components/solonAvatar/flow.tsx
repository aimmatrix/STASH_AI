/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
/** Secondary motion for the original portrait art. No mesh or WebView required. */
import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedProps, useDerivedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { bustFrameDefs, bustFrameProps, type BustFrame } from './frame';

const FlowPath = Animated.createAnimatedComponent(Path);
const limit = (value: number, bound: number) => {
    'worklet';
    return Math.max(-bound, Math.min(bound, value));
};

// Each spring follows the one above it. Subtracting the moving attachment point
// yields local deflection: the root stays sewn on, the free end trails and settles.
function useTrail(drive: SharedValue<number>, calm: boolean, side = 1) {
    const upper = useDerivedValue(() => calm ? 0 : withSpring(drive.value, { stiffness: 150, damping: 18, mass: 0.8 }));
    const middle = useDerivedValue(() => calm ? 0 : withSpring(upper.value, { stiffness: 115, damping: 14, mass: 0.9 }));
    const tip = useDerivedValue(() => calm ? 0 : withSpring(middle.value, { stiffness: 85, damping: 12, mass: 1 }));
    return useDerivedValue(() => calm ? [0, 0, 0] : [
        limit((upper.value - drive.value) * side * 0.65, 3),
        limit((middle.value - drive.value) * side, 5),
        limit((tip.value - drive.value) * side * 1.15, 7),
    ]);
}

type FlowProps = { size: number; drive: SharedValue<number>; calm: boolean };
/** The scarf runs to the bottom edge, so it ends the way the body does. */
type ScarfProps = FlowProps & { frame?: BustFrame };

export const FlowBeard = memo(function FlowBeard({ size, drive, calm }: FlowProps) {
    const trail = useTrail(drive, calm);
    const beard = useAnimatedProps(() => {
        const [a, b, c] = trail.value;
        return { d: `M108 154 C${110 + a} 174 ${114 + b} 198 ${120 + c} 214 C${126 + b} 198 ${130 + a} 174 132 154 Q120 160 108 154 Z` };
    });
    const strands = useAnimatedProps(() => {
        const [a, b] = trail.value;
        return { d: `M116 162 Q${117 + a} 179 ${118 + b} 196 M124 162 Q${123 + a} 179 ${122 + b} 196` };
    });
    return <Svg width={size} height={size} viewBox="0 0 240 240" style={StyleSheet.absoluteFill} testID="solon-flow-beard">
        <Defs><LinearGradient id="flow-beard" x1="0%" y1="10%" x2="100%" y2="80%"><Stop offset="0" stopColor="#FFFDF7"/><Stop offset="0.55" stopColor="#F5F2EA"/><Stop offset="1" stopColor="#C7C2B8"/></LinearGradient></Defs>
        <FlowPath animatedProps={beard} fill="url(#flow-beard)" stroke="#D8D2C4" strokeWidth={1.5}/>
        <FlowPath animatedProps={strands} stroke="#D8D2C4" strokeWidth={1.4} fill="none"/>
    </Svg>;
});

function ScarfPanel({ size, drive, calm, right, frame = 'disc' }: ScarfProps & { right: boolean }) {
    // The two ends have slightly different response rather than moving in sync.
    const trail = useTrail(drive, calm, right ? 0.83 : 1);
    const fabric = useAnimatedProps(() => {
        const [a, b, c] = trail.value;
        return { d: right
            ? `M165 120 C165 160 ${169 + a} 200 ${173 + c} 240 L${191 + c} 240 C${187 + b} 200 ${183 + a} 160 183 120 Z`
            : `M57 120 C57 160 ${53 + a} 200 ${49 + c} 240 L${67 + c} 240 C${71 + b} 200 ${75 + a} 160 75 120 Z` };
    });
    const trim = useAnimatedProps(() => {
        const [a, b, c] = trail.value;
        return { d: right ? `M165 120 C165 160 ${169 + a} 200 ${173 + c} 240` : `M75 120 C75 160 ${71 + a} 200 ${67 + c} 240`, opacity: 1 - Math.abs(b) * 0.012 };
    });
    const id = right ? 'flow-silk-r' : 'flow-silk-l';
    return <Svg width={size} height={size} viewBox="0 0 240 240" style={StyleSheet.absoluteFill} testID={id}>
        <Defs><LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%"><Stop offset="0" stopColor="#8E1E4C"/><Stop offset="0.45" stopColor="#D6477F"/><Stop offset="1" stopColor="#A3245A"/></LinearGradient></Defs>
        {bustFrameDefs(frame)}
        <G {...bustFrameProps(frame)}>
            <FlowPath animatedProps={fabric} fill={`url(#${id})`}/>
            <FlowPath animatedProps={trim} stroke="#F2BE4A" strokeWidth={4} fill="none"/>
        </G>
    </Svg>;
}
export const FlowScarf = memo(function FlowScarf(props: ScarfProps) {
    return <><ScarfPanel {...props} right={false}/><ScarfPanel {...props} right/></>;
});
