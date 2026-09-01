// components/RoastMeModal.tsx
//
// The one-time dashboard invite to "Roast Me" — Atlas reading the user's real
// spending back to them, brutally and funnily. It exists because the roast is
// the single most shareable thing the app does, and nobody discovers it by
// browsing a chat screen.
//
// Deliberately tiny: one line of setup, one button. Mounted and gated by the
// dashboard (AsyncStorage seen-key per user + the shared blocking-modal rules),
// exactly like WeeklyRecapModal — this component owns no scheduling logic of
// its own, so the sequencing stays in one place.

import { LinearGradient } from 'expo-linear-gradient';
import { Flame, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    /** User tapped "Roast me" — the dashboard routes to Atlas. */
    onRoast: () => void;
    /** Backdrop, X, or "Not today". */
    onDismiss: () => void;
}

export function RoastMeModal({ visible, onRoast, onDismiss }: Props) {
    return (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss}>
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Not today"
            />
            <View style={styles.wrap} pointerEvents="box-none">
                <View style={styles.card}>
                    <LinearGradient
                        colors={['#3b1206', '#0a0a0a']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.header}
                    >
                        <View style={styles.headerRow}>
                            <View style={styles.badge}>
                                <Flame size={18} color="#F97316" />
                            </View>
                            <Pressable
                                onPress={onDismiss}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel="Close"
                            >
                                <X size={20} color="#9CA3AF" />
                            </Pressable>
                        </View>
                        <Text style={styles.title}>Think you can handle it?</Text>
                        <Text style={styles.body}>
                            Let Atlas roast your spending. Real numbers, no mercy, zero judgement afterwards.
                        </Text>
                    </LinearGradient>

                    <View style={styles.actions}>
                        <Pressable
                            style={styles.primaryBtn}
                            onPress={onRoast}
                            accessibilityRole="button"
                            accessibilityLabel="Roast me"
                        >
                            <Flame size={16} color="#0B1220" />
                            <Text style={styles.primaryText}>Roast me</Text>
                        </Pressable>
                        <Pressable
                            style={styles.secondaryBtn}
                            onPress={onDismiss}
                            accessibilityRole="button"
                            accessibilityLabel="Not today"
                        >
                            <Text style={styles.secondaryText}>Not today</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.7)',
    },
    wrap: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    card: {
        backgroundColor: '#0a0a0a',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(249,115,22,0.28)',
        overflow: 'hidden',
    },
    header: {
        padding: 20,
        paddingBottom: 18,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    badge: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(249,115,22,0.14)',
    },
    title: {
        fontSize: 20,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
        marginBottom: 6,
    },
    body: {
        fontSize: 14,
        lineHeight: 20,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    actions: {
        padding: 16,
        gap: 8,
    },
    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#F97316',
        borderRadius: 14,
        paddingVertical: 14,
    },
    primaryText: {
        color: '#0B1220',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    secondaryBtn: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    secondaryText: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
});
