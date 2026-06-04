import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming
} from 'react-native-reanimated';

interface IndicatorProps {
    mode: 'idle' | 'chat' | 'simulation';
}

export const AtlasIndicator = ({ mode }: IndicatorProps) => {
    const opacity = useSharedValue(0.4);

    // Creates a smooth, infinite pulsing animation
    useEffect(() => {
        if (mode !== 'idle') {
            opacity.value = withRepeat(
                withSequence(
                    withTiming(1, { duration: 600 }),
                    withTiming(0.4, { duration: 600 })
                ),
                -1, // Loop infinitely
                true // Reverse direction
            );
        } else {
            opacity.value = withTiming(0); // Hide when idle
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode]);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: opacity.value,
    }));

    if (mode === 'idle') return null;

    return (
        <View style={styles.container}>
            <Animated.View style={[styles.bubble, animatedStyle]}>
                <Text style={styles.text}>
                    {mode === 'simulation'
                        ? '🔮 Atlas is running simulations...'
                        : '💬 Atlas is typing...'}
                </Text>
            </Animated.View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        alignSelf: 'flex-start',
    },
    bubble: {
        backgroundColor: '#1E1E1E',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        borderBottomLeftRadius: 4, // Gives it a chat tail look
    },
    text: {
        color: '#10B981', // Emerald green to match your theme
        fontSize: 13,
        fontWeight: '500',
        fontStyle: 'italic',
    },
});
