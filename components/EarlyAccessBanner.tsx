import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Sparkles, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';

const BANNER_DISMISSED_KEY = 'stash_early_access_banner_dismissed_v1';

export function EarlyAccessBanner() {
    const [isVisible, setIsVisible] = useState(false);
    const router = useRouter();

    useEffect(() => {
        checkVisibility();
    }, []);

    const checkVisibility = async () => {
        try {
            const dismissed = await AsyncStorage.getItem(BANNER_DISMISSED_KEY);
            if (!dismissed) {
                setIsVisible(true);
            }
        } catch (e) {
            console.log('Error checking banner visibility:', e);
        }
    };

    const handleDismiss = async () => {
        setIsVisible(false);
        try {
            await AsyncStorage.setItem(BANNER_DISMISSED_KEY, 'true');
        } catch (e) {
            console.log('Error saving banner dismissal:', e);
        }
    };

    const handlePress = () => {
        router.push('/roadmap');
    };

    if (!isVisible) return null;

    return (
        <Animated.View entering={FadeInUp.delay(500)} exiting={FadeOutUp} style={styles.container}>
            <Pressable onPress={handlePress} style={styles.pressable}>
                <LinearGradient
                    colors={['#4C1D95', '#10B981']} // Deep Purple to Emerald Green
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.gradient}
                >
                    <View style={styles.content}>
                        <View style={styles.iconContainer}>
                            <Sparkles size={16} color="#FFFFFF" fill="#FFFFFF" />
                        </View>
                        <View style={styles.textContainer}>
                            <Text style={styles.title}>Unlock Real-Money Stashing</Text>
                            <Text style={styles.subtitle}>
                                We're launching soon—be the first to get early access and 3 months of Stash Pro free.
                            </Text>
                        </View>
                    </View>

                    <Pressable onPress={handleDismiss} style={styles.closeButton} hitSlop={12}>
                        <X size={16} color="rgba(255, 255, 255, 0.6)" />
                    </Pressable>
                </LinearGradient>
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 24,
        borderRadius: 16,
        overflow: 'hidden',
        // Slight shadow for depth
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    pressable: {
        width: '100%',
    },
    gradient: {
        padding: 16,
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    content: {
        flex: 1,
        flexDirection: 'row',
        gap: 12,
    },
    iconContainer: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
    },
    textContainer: {
        flex: 1,
        paddingRight: 24, // Space for close button
    },
    title: {
        fontSize: 14,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 4,
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 12,
        color: 'rgba(255, 255, 255, 0.9)',
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    closeButton: {
        position: 'absolute',
        top: 12,
        right: 12,
        padding: 4,
    },
});
