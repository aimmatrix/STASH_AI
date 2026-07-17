import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import { useEffect } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ConfettiOverlay } from './ConfettiOverlay';
import { DebtPaidReveal } from './animations/DebtPaidReveal';

interface DebtPaidCelebrationProps {
    visible: boolean;
    debtName: string;
    onClose: () => void;
}

/**
 * Full-screen celebration when a debt is fully paid off. Plays the
 * confetti overlay automatically while visible.
 */
export function DebtPaidCelebration({ visible, debtName, onClose }: DebtPaidCelebrationProps) {
    useEffect(() => {
        if (!visible) return;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }, [visible]);

    return (
        <Modal
            visible={visible}
            animationType="fade"
            presentationStyle={Platform.OS === 'web' ? undefined : 'fullScreen'}
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <View style={styles.container}>
                <ConfettiOverlay active={visible} />

                <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
                    <View style={styles.headerRow}>
                        <View style={{ width: 24 }} />
                        <View style={{ width: 24 }} />
                        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close celebration" accessibilityRole="button">
                            <X color="#9CA3AF" size={22} />
                        </Pressable>
                    </View>

                    <View style={styles.body}>
                        {/* B8 — red bar takes its final hit and sweeps to emerald */}
                        {visible && <DebtPaidReveal key={debtName} />}
                        <Text style={styles.emoji}>🎉</Text>
                        <Text style={styles.title}>Debt cleared!</Text>
                        <Text style={styles.subtitle}>
                            You&apos;ve paid off
                        </Text>
                        <Text style={styles.debtName}>{debtName}</Text>
                        <Text style={styles.body2}>
                            That&apos;s one less weight to carry. Stash will keep your
                            payoff plan honest as you tackle the rest.
                        </Text>

                        <Pressable
                            onPress={onClose}
                            style={styles.cta}
                            accessibilityRole="button"
                            accessibilityLabel="Back to dashboard"
                        >
                            <Text style={styles.ctaText}>Back to dashboard</Text>
                        </Pressable>
                        <Text style={styles.dismissHint}>Tap × in the top-right to keep celebrating a bit longer.</Text>
                    </View>
                </SafeAreaView>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0F1116' },
    safe: { flex: 1 },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    body: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        gap: 10,
    },
    iconCircle: {
        width: 110,
        height: 110,
        borderRadius: 55,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    emoji: {
        fontSize: 36,
    },
    title: {
        color: '#FFFFFF',
        fontSize: 30,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
    },
    subtitle: {
        color: '#9CA3AF',
        fontSize: 15,
        textAlign: 'center',
    },
    debtName: {
        color: '#10B981',
        fontSize: 20,
        fontWeight: '700',
        textAlign: 'center',
        fontFamily: 'Inter_700Bold',
        marginBottom: 6,
    },
    body2: {
        color: '#D1D5DB',
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 21,
        marginTop: 4,
        marginBottom: 24,
        maxWidth: 320,
    },
    cta: {
        marginTop: 12,
        backgroundColor: '#10B981',
        paddingHorizontal: 32,
        paddingVertical: 14,
        borderRadius: 999,
        minWidth: 200,
        alignItems: 'center',
    },
    ctaText: {
        color: '#00130C',
        fontSize: 15,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    dismissHint: {
        color: '#6B7280',
        fontSize: 12,
        marginTop: 14,
        textAlign: 'center',
    },
});
