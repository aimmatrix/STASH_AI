// components/onboarding/OnboardingNotifPrimerStep.tsx
//
// Notification soft-ask, Cleo-style (adopted 2026-09-01): a benefit demo —
// a realistic mock of the payday nudge itself — shown BEFORE the OS
// permission dialog, so the user decides on the actual product, not on a
// bare system prompt. Runs right after the save celebration: handleFinalSave
// has just scheduled payday/bill notifications, and until now nothing in
// onboarding ever requested OS permission, so those schedules could silently
// never fire.
//
// Skipping is a first-class path ("Not now") — the OS dialog only ever
// appears after an explicit opt-in tap, keeping the one-shot iOS permission
// prompt unburned for users who decline here.

import { Bell, Sparkles, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Analytics } from '../../lib/analytics';
import { requestNotificationPermissions } from '../../lib/subscriptionNotifications';

interface OnboardingNotifPrimerStepProps {
    visible: boolean;
    /** Called when the step finishes — opt-in (after the OS dialog) or skip. */
    onFinish: () => void;
}

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981',
};

export function OnboardingNotifPrimerStep({ visible, onFinish }: OnboardingNotifPrimerStepProps) {
    const [busy, setBusy] = useState(false);

    const handleAllow = async () => {
        if (busy) return;
        setBusy(true);
        let granted = false;
        try {
            granted = await requestNotificationPermissions();
        } catch { /* treat as declined */ }
        try { Analytics.onboardingNotifPrimer({ allowed: true, granted }); } catch { /* best-effort */ }
        setBusy(false);
        onFinish();
    };

    const handleSkip = () => {
        if (busy) return;
        try { Analytics.onboardingNotifPrimer({ allowed: false, granted: false }); } catch { /* best-effort */ }
        onFinish();
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={handleSkip}
        >
            <SafeAreaView style={styles.container} edges={['top']}>
                <View style={styles.header}>
                    <View style={{ width: 24 }} />
                    <Text style={styles.headerTitle}>One last thing</Text>
                    <Pressable
                        onPress={handleSkip}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="Skip notifications for now"
                    >
                        <X size={22} color={C.muted} />
                    </Pressable>
                </View>

                <View style={styles.body}>
                    <View style={styles.iconWrap}>
                        <Bell size={36} color={C.emerald} strokeWidth={1.5} />
                    </View>
                    <Text style={styles.title}>Know before your money moves</Text>
                    <Text style={styles.subtitle}>
                        Payday heads-ups and warnings before bills take — only when it matters, no spam.
                    </Text>

                    {/* The demo: what the nudge actually looks like. Honest —
                        this exact notification is already scheduled. */}
                    <View style={styles.mockCard}>
                        <View style={styles.mockIcon}>
                            <Sparkles size={16} color="#0B1220" strokeWidth={2.2} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                            <View style={styles.mockTopRow}>
                                <Text style={styles.mockApp}>Stash AI</Text>
                                <Text style={styles.mockTime}>now</Text>
                            </View>
                            <Text style={styles.mockTitle}>Payday tomorrow 🎉</Text>
                            <Text style={styles.mockBody}>Your new weekly number is ready.</Text>
                        </View>
                    </View>
                    <Text style={styles.mockCaption}>Here’s the kind of nudge you’ll get</Text>

                    <Pressable
                        style={({ pressed }) => [
                            styles.primaryBtn,
                            busy && styles.primaryBtnDisabled,
                            pressed && styles.pressed,
                        ]}
                        onPress={() => void handleAllow()}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityLabel="Turn on notifications"
                    >
                        {busy ? (
                            <ActivityIndicator color="#0B1220" />
                        ) : (
                            <Text style={styles.primaryBtnText}>Notify me</Text>
                        )}
                    </Pressable>

                    <Pressable
                        style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.6 }]}
                        onPress={handleSkip}
                        accessibilityRole="button"
                        accessibilityLabel="Not now"
                    >
                        <Text style={styles.secondaryBtnText}>Not now</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 12,
    },
    headerTitle: { color: C.text, fontSize: 14, fontWeight: '600' },
    body: { flex: 1, padding: 24, gap: 16 },
    iconWrap: {
        width: 72, height: 72, borderRadius: 36,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        alignItems: 'center', justifyContent: 'center',
        alignSelf: 'flex-start', marginBottom: 8,
    },
    title: {
        color: C.text, fontSize: 26, fontWeight: '700',
        fontFamily: 'Inter_700Bold', lineHeight: 32,
    },
    subtitle: {
        color: C.muted, fontSize: 15, lineHeight: 22,
    },
    mockCard: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 16,
        padding: 14,
        borderRadius: 18,
        backgroundColor: C.surface,
        borderWidth: 1,
        borderColor: C.border,
        // Lifted like a real banner notification.
        shadowColor: '#000',
        shadowOpacity: 0.35,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
    },
    mockIcon: {
        width: 34, height: 34, borderRadius: 8,
        backgroundColor: C.emerald,
        alignItems: 'center', justifyContent: 'center',
    },
    mockTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    mockApp: { color: C.muted, fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
    mockTime: { color: C.muted, fontSize: 11 },
    mockTitle: { color: C.text, fontSize: 14, fontWeight: '600' },
    mockBody: { color: C.muted, fontSize: 13, lineHeight: 18 },
    mockCaption: {
        color: '#6B7280', fontSize: 11, textAlign: 'center',
    },
    primaryBtn: {
        backgroundColor: C.emerald,
        paddingVertical: 16,
        borderRadius: 14,
        alignItems: 'center',
        marginTop: 16,
    },
    primaryBtnDisabled: { opacity: 0.7 },
    pressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
    primaryBtnText: { color: '#0B1220', fontSize: 15, fontWeight: '700' },
    secondaryBtn: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    secondaryBtnText: { color: C.muted, fontSize: 14, fontWeight: '500' },
});
