import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, StyleSheet, View } from 'react-native';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.85;

export default function SkeletonCarousel() {
    // 1. Set up the animation value (starts at opacity 0.3)
    const pulseAnim = useRef(new Animated.Value(0.3)).current;

    // 2. Create the infinite looping "breathing" effect
    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 0.7, // Fade in
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(pulseAnim, {
                    toValue: 0.3, // Fade out
                    duration: 800,
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, [pulseAnim]);

    return (
        <View style={styles.container}>
            <View style={styles.cardContainer}>
                <Animated.View style={[styles.card, { opacity: pulseAnim }]}>
                    {/* Fake Icon */}
                    <View style={styles.skeletonIcon} />
                    {/* Fake Title */}
                    <View style={styles.skeletonTitle} />
                    {/* Fake Summary Lines */}
                    <View style={styles.skeletonLine} />
                    <View style={[styles.skeletonLine, { width: '80%' }]} />
                    <View style={[styles.skeletonLine, { width: '60%' }]} />
                </Animated.View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginVertical: 16,
        paddingHorizontal: 16,
    },
    cardContainer: {
        width: CARD_WIDTH,
        paddingVertical: 10,
    },
    card: {
        backgroundColor: '#1F2937',
        padding: 24,
        borderRadius: 20,
        minHeight: 180,
        borderColor: '#222222',
        borderWidth: 1,
    },
    skeletonIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#1A1A1A',
        marginBottom: 16,
    },
    skeletonTitle: {
        width: '50%',
        height: 20,
        borderRadius: 4,
        backgroundColor: '#1A1A1A',
        marginBottom: 16,
    },
    skeletonLine: {
        width: '100%',
        height: 14,
        borderRadius: 4,
        backgroundColor: '#161616',
        marginBottom: 8,
    },
});
