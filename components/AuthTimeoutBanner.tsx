import { AlertTriangle } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';

/**
 * Shown when the initial session check hit its 4s timeout. The app is
 * still usable (in a signed-out state), but the user is almost certainly
 * on a flaky network or hit a transient Supabase issue. Surfacing a retry
 * here is better than silently dropping them into the login screen when
 * they actually have a valid session.
 */
export function AuthTimeoutBanner() {
    const { sessionCheckTimedOut, retrySessionCheck, isLoading } = useAuth();
    const insets = useSafeAreaInsets();

    if (!sessionCheckTimedOut || isLoading) return null;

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
