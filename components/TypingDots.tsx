// components/TypingDots.tsx
// Three animated dots used for typing indicators in goal-chat and chat-list.
// Pure React Native Animated — no reanimated dependency on purpose so it works
// inside FlatList rows without extra worklet ceremony.
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

interface Props {
    size?: number;
    color?: string;
    gap?: number;
}

export default function TypingDots({ size = 6, color = '#9CA3AF', gap = 4 }: Props) {
    const dot1 = useRef(new Animated.Value(0)).current;
    const dot2 = useRef(new Animated.Value(0)).current;
    const dot3 = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const make = (val: Animated.Value, delay: number) =>
            Animated.loop(
                Animated.sequence([
                    Animated.delay(delay),
                    Animated.timing(val, { toValue: 1, duration: 320, useNativeDriver: true }),
                    Animated.timing(val, { toValue: 0, duration: 320, useNativeDriver: true }),
                    Animated.delay(380 - delay),
                ]),
            );
        const a1 = make(dot1, 0);
        const a2 = make(dot2, 140);
        const a3 = make(dot3, 280);
        a1.start();
        a2.start();
        a3.start();
        return () => {
            a1.stop();
            a2.stop();
            a3.stop();
        };
    }, [dot1, dot2, dot3]);

    const dotStyle = (val: Animated.Value) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        marginHorizontal: gap / 2,
        opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
        transform: [
            {
                translateY: val.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }),
            },
        ],
    });

    return (
        <View style={styles.row}>
            <Animated.View style={dotStyle(dot1)} />
            <Animated.View style={dotStyle(dot2)} />
            <Animated.View style={dotStyle(dot3)} />
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
});
