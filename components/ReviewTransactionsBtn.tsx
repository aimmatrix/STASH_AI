import React from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

interface ReviewTransactionsBtnProps {
    onPress: () => void;
    count: number;
}

// Memoized — dashboard-render-cost pass. This is rendered from the dashboard's
// widget switch, which redraws every widget's JSX on any unrelated re-render;
// props are a primitive count + a stable useCallback from the parent, so
// default shallow compare is sufficient to skip re-rendering when neither
// has changed.
const ReviewTransactionsBtn = React.memo(function ReviewTransactionsBtn({ onPress, count }: ReviewTransactionsBtnProps) {
    const scaleAnim = React.useRef(new Animated.Value(1)).current;

    const handlePressIn = () => {
        Animated.spring(scaleAnim, {
            toValue: 0.95,
            useNativeDriver: true,
            speed: 20,
            bounciness: 10,
        }).start();
    };

    const handlePressOut = () => {
        Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: true,
            speed: 20,
            bounciness: 10,
        }).start();
    };

    if (count <= 0) return null;

    return (
        <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            <Pressable
                onPress={onPress}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                // Was activeOpacity={1} on TouchableOpacity: this button already has
                // its own press feedback (the scale spring above), so it deliberately
                // opts out of the wrapper's default opacity dim by using the
                // function-style form, which always returns the same style.
                style={() => styles.button}
            >
                <View style={styles.leftContent}>
                    <Text style={styles.icon}>✨</Text>
                    <Text style={styles.text}>Review Transactions</Text>
                </View>

                <View style={styles.badge}>
                    <Text style={styles.badgeText}>{count}</Text>
                </View>
            </Pressable>
        </Animated.View>
    );
});

export default ReviewTransactionsBtn;

const styles = StyleSheet.create({
    button: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#111827',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 16,
        // Subtle glowing shadow
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 12,
        elevation: 8,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.15)', // Very subtle emerald border
    },
    leftContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    icon: {
        fontSize: 20,
    },
    text: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold', // Assuming you're using this based on earlier context
        letterSpacing: 0.3,
    },
    badge: {
        backgroundColor: '#EF4444',
        minWidth: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    badgeText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
