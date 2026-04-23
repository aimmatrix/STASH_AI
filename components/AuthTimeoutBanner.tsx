import NetInfo from '@react-native-community/netinfo';
import { AlertTriangle } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';

/**
 * Shown when the initial session check hit its timeout. The app is still
 * usable (in a signed-out state), but the user is almost certainly on a
 * flaky network or hit a transient Supabase issue. Surfacing a retry here
 * is better than silently dropping them into the login screen when they
 * actually have a valid session.
 *
 * Two guards prevent false-positive flashes:
 *  1. A 1 500 ms delay before rendering — normal session restore completes
 *     well within that window on a healthy connection, so the banner never
 *     appears for well-behaved cold starts.
 *  2. A NetInfo check — if the device is confirmed online we log instead of
 *     showing the banner (the timeout was a server blip, not a connectivity
 *     issue the user can act on).
 */
export function AuthTimeoutBanner() {
    const { sessionCheckTimedOut, retrySessionCheck, isLoading } = useAuth();
    const insets = useSafeAreaInsets();
    const [shouldShow, setShouldShow] = useState(false);

    useEffect(() => {
        if (!sessionCheckTimedOut || isLoading) {
            setShouldShow(false);
            return;
        }

        // Wait 1 500 ms before committing to show the banner. This prevents
        // a flash during normal session restore that resolves just after the
        // timeout fires.
        const delayId = setTimeout(async () => {
            try {
                const netState = await NetInfo.fetch();
                const isOnline =
                    netState.isConnected !== false && netState.isInternetReachable !== false;

                if (isOnline) {
                    // Device is online — timeout was a server blip. Log it but
                    // don't surface noise to the user.
                    console.warn('[AuthTimeoutBanner] Session check timed out but device appears online. Suppressing banner.');
                    setShouldShow(false);
                } else {
                    setShouldShow(true);
                }
            } catch {
                // NetInfo threw — fall back to showing the banner.
                setShouldShow(true);
            }
        }, 1500);

        return () => clearTimeout(delayId);
    }, [sessionCheckTimedOut, isLoading]);

    if (!shouldShow) return null;

    return (
        <View style={[styles.container, { top: insets.top + 8 }]} pointerEvents="box-none">
            <View style={styles.banner}>
                <AlertTriangle size={16} color="#FBBF24" />
                <Text style={styles.text} numberOfLines={2}>
                    Couldn't reach the server. You may be in a signed-out state.
                </Text>
                <Pressable onPress={retrySessionCheck} style={styles.retryBtn} hitSlop={8}>
                    <Text style={styles.retryText}>Retry</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        left: 12,
        right: 12,
        zIndex: 100,
    },
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#1F1B0A',
        borderColor: '#FBBF24',
        borderWidth: 1,
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    text: {
        flex: 1,
        color: '#FDE68A',
        fontSize: 13,
    },
    retryBtn: {
        backgroundColor: '#FBBF24',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    retryText: {
        color: '#111',
        fontSize: 13,
        fontWeight: '700',
    },
});
