import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { useNetwork } from '../context/NetworkContext';

export const OfflineBanner: React.FC = () => {
    const { isOnline, pendingCount } = useNetwork();
    const slideAnim = useState(() => new Animated.Value(-60))[0];

    const showBanner = !isOnline || pendingCount > 0;

    useEffect(() => {
        Animated.timing(slideAnim, {
            toValue: showBanner ? 0 : -60,
            duration: 300,
            useNativeDriver: true,
        }).start();
    }, [showBanner, slideAnim]);

    if (!showBanner) return null;

    // When back online but still syncing pending items
    const isSyncing = isOnline && pendingCount > 0;

    return (
        <Animated.View
            style={[
                styles.banner,
                isSyncing ? styles.bannerSyncing : styles.bannerOffline,
                { transform: [{ translateY: slideAnim }] },
            ]}
        >
            <View style={styles.row}>
                <Text style={styles.dot}>{isOnline ? '🔄' : '📡'}</Text>
                <Text style={styles.text}>
                    {isSyncing
                        ? `Catching up on ${pendingCount} offline expense${pendingCount > 1 ? 's' : ''}…`
                        : pendingCount > 0
                            ? `You're offline · ${pendingCount} expense${pendingCount > 1 ? 's' : ''} saved locally`
                            : "You're offline — changes will sync when you're back"}
                </Text>
            </View>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    banner: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        paddingTop: 50,
        paddingBottom: 10,
        paddingHorizontal: 16,
        alignItems: 'center',
        zIndex: 9999,
        elevation: 9999,
    },
    bannerOffline: {
        backgroundColor: '#DC2626',
    },
    bannerSyncing: {
        backgroundColor: '#F59E0B',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    dot: {
        fontSize: 12,
    },
    text: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '600',
    },
});
