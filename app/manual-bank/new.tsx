import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { Pressable } from '../../components/Pressable';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { ManualBankAccountForm } from '../../components/ManualBankAccountForm';
import { ensureStashProSync, getSubscriptionStatus } from '../../lib/subscription';

async function resolveProStatus(): Promise<boolean> {
    const first = await getSubscriptionStatus().catch(() => ({ isPro: false }));
    if (first.isPro) return true;

    await ensureStashProSync().catch(() => null);

    const second = await getSubscriptionStatus({ forceSync: true }).catch(() => ({ isPro: false }));
    return second.isPro;
}

export default function NewManualBankAccountScreen() {
    const router = useRouter();
    const [ready, setReady] = useState(false);
    const [isPro, setIsPro] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);

    const load = useCallback(async () => {
        setReady(false);
        const pro = await resolveProStatus();
        setIsPro(pro);
        setReady(true);
        if (!pro) setPaywallVisible(true);
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    if (!ready) {
        return (
            <View style={styles.center}>
                <ActivityIndicator color="#10B981" size="large" />
            </View>
        );
    }

    if (!isPro) {
        return (
            <View style={styles.center}>
                <Text style={styles.lockTitle}>Pro feature</Text>
                <Text style={styles.lockBody}>
                    Manual bank accounts are included with Stash Pro — track Halifax, Barclays, Monzo and more alongside your wallet.
                </Text>
                {/* The root Stack has no header on this route, so without an
                    explicit way out a free user is trapped here once the paywall
                    is dismissed. Give them a visible back affordance, and send
                    them back when they close the paywall too. */}
                <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button">
                    <Text style={styles.backButtonText}>Go back</Text>
                </Pressable>
                <ProPaywallModal
                    visible={paywallVisible}
                    onClose={() => { setPaywallVisible(false); router.back(); }}
                    trigger="manual_bank"
                />
            </View>
        );
    }

    return <ManualBankAccountForm mode="new" />;
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 12,
    },
    lockTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    lockBody: {
        fontSize: 14,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    backButton: {
        marginTop: 8,
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    backButtonText: {
        fontSize: 15,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
});
