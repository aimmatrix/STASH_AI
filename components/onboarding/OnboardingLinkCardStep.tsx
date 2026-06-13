// components/onboarding/OnboardingLinkCardStep.tsx
//
// Interstitial shown between the onboarding plan-review step and the
// end-of-onboarding paywall. Offers a one-tap "Connect a bank/card" CTA
// (TrueLayer Open Banking) or a "Skip for now" to keep the funnel clean.
//
// Linking here is high-leverage: it auto-detects subscriptions, populates
// the dashboard with real transactions, and means the first thing the
// user sees post-paywall is their own data — not a blank slate.

import { CreditCard, Sparkles, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BankConnectError, connectTrueLayer } from '../../lib/banking/trueLayer';

interface OnboardingLinkCardStepProps {
    visible: boolean;
    /** Called when the user finishes the step — either by linking or skipping. */
    onContinue: () => void;
}

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981',
};

export function OnboardingLinkCardStep({ visible, onContinue }: OnboardingLinkCardStepProps) {
    const [connecting, setConnecting] = useState(false);

    const handleConnect = async () => {
        if (connecting) return;
        setConnecting(true);
        try {
            const result = await connectTrueLayer();
            Alert.alert(
                'Connected!',
                `Linked ${result.institutionName} with ${result.accountCount} account${result.accountCount === 1 ? '' : 's'}. We'll sync your transactions in the background.`,
                [{ text: 'Continue', onPress: onContinue }],
            );
        } catch (err) {
            // Don't block the funnel on a failed link — just surface the
            // reason, leave the user on this screen so they can retry or
            // skip. Cancellation is a no-op (back to step).
            if (err instanceof BankConnectError && err.code === 'cancelled') {
                setConnecting(false);
                return;
            }
            const msg = err instanceof Error ? err.message : 'Could not link your bank.';
            Alert.alert(
                'Couldn\'t link your bank',
                `${msg}\n\nYou can try again now or skip this step and connect later from the Profile tab.`,
            );
        } finally {
            setConnecting(false);
        }
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={onContinue}
        >
            <SafeAreaView style={styles.container} edges={['top']}>
                <View style={styles.header}>
                    <View style={{ width: 24 }} />
                    <Text style={styles.headerTitle}>Almost there</Text>
                    <Pressable
                        onPress={onContinue}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="Skip linking a card"
                    >
                        <X size={22} color={C.muted} />
                    </Pressable>
                </View>

                <View style={styles.body}>
                    <View style={styles.iconWrap}>
                        <CreditCard size={36} color={C.emerald} strokeWidth={1.5} />
                    </View>
                    <Text style={styles.title}>Link a card or bank</Text>
                    <Text style={styles.subtitle}>
                        Connect securely via Open Banking so Stash can detect subscriptions,
                        track your real balance, and personalise your budget. Takes about
                        30 seconds.
                    </Text>

                    <View style={styles.benefits}>
                        <Benefit text="Auto-detect subscriptions you'd otherwise miss" />
                        <Benefit text="Real-time balance + spending across accounts" />
                        <Benefit text="FCA-authorised — your bank verifies every login" />
                        <Benefit text="Read-only. We can't move money." />
                    </View>

                    <Pressable
                        style={({ pressed }) => [
                            styles.primaryBtn,
                            connecting && styles.primaryBtnDisabled,
                            pressed && styles.pressed,
                        ]}
                        onPress={handleConnect}
                        disabled={connecting}
                        accessibilityRole="button"
                        accessibilityLabel="Connect a bank or card"
                    >
                        {connecting ? (
                            <ActivityIndicator color="#0B1220" />
                        ) : (
                            <Text style={styles.primaryBtnText}>Connect a bank or card</Text>
                        )}
                    </Pressable>

                    <Pressable
                        style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.6 }]}
                        onPress={onContinue}
                        accessibilityRole="button"
                        accessibilityLabel="Skip for now"
                    >
                        <Text style={styles.secondaryBtnText}>Skip for now</Text>
                    </Pressable>

                    <Text style={styles.footnote}>
                        You can connect later from Profile → Connected Accounts.
                    </Text>
                </View>
            </SafeAreaView>
        </Modal>
    );
}

function Benefit({ text }: { text: string }) {
    return (
        <View style={styles.benefitRow}>
            <Sparkles size={14} color={C.emerald} />
            <Text style={styles.benefitText}>{text}</Text>
        </View>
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
    benefits: { marginTop: 8, gap: 10 },
    benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    benefitText: { color: C.text, fontSize: 13, flex: 1, lineHeight: 18 },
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
    footnote: {
        color: '#6B7280', fontSize: 11, textAlign: 'center', marginTop: 'auto',
        paddingHorizontal: 20, lineHeight: 16,
    },
});
