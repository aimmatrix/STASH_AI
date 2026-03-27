import NetInfo from '@react-native-community/netinfo';
import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';

export const OfflineBanner: React.FC = () => {
    const [isOffline, setIsOffline] = useState(false);
    const slideAnim = useState(() => new Animated.Value(-50))[0];

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener(state => {
            const offline = !(state.isConnected && state.isInternetReachable !== false);
            setIsOffline(offline);

            Animated.timing(slideAnim, {
                toValue: offline ? 0 : -50,
                duration: 300,
                useNativeDriver: true,
            }).start();
        });

        return () => unsubscribe();
    }, [slideAnim]);

    if (!isOffline) return null;

    return (
        <Animated.View
            style={[
                styles.banner,
                { transform: [{ translateY: slideAnim }] },
            ]}
        >
            <Text style={styles.text}>No internet connection</Text>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    banner: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        backgroundColor: '#EF4444',
        paddingTop: 50, // accounts for status bar
        paddingBottom: 8,
        alignItems: 'center',
        zIndex: 9999,
        elevation: 9999,
    },
    text: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '600',
    },
});
