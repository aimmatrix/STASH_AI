// app/plaid-connect.tsx
//
// Plaid Hosted Link "Connect a bank" screen (behind isPlaidEnabled). This is a
// single trigger + result screen — Plaid's hosted page renders its own bank
// search + consent flow, so there's no bank list to build here. The handoff is
// a plain https URL opened via expo-web-browser rather than a native SDK sheet,
// so the flow shape mirrors enablebanking-connect.tsx / trueLayer.

import { Stack, useRouter, type Href } from 'expo-router';
import { ArrowLeft, Landmark, Link as LinkIcon, Loader } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import { connectPlaid } from '../lib/banking/plaid';
import { BankConnectError } from '../lib/banking/trueLayer';
import { openGlobalPaywall } from '../context/ProStatusContext';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
};

function PlaidConnectScreenInner() {
    const router = useRouter();
    const [connecting, setConnecting] = useState(false);

    const handleConnect = async () => {
        if (connecting) return;
        setConnecting(true);
        try {
            const result = await connectPlaid();
            Alert.alert(
                'Bank Connected',
                `${result.institutionName ?? 'Your bank'} linked with ${result.accountCount} account${result.accountCount === 1 ? '' : 's'}.`,
                [{ text: 'Done', onPress: () => router.replace('/connected-accounts') }],
            );
        } catch (err) {
            console.error('[plaid-connect] connect failed', err);
            if (err instanceof BankConnectError) {
                if (err.code === 'cancelled') {
                    // Quiet — user backed out of the Plaid flow (or it never
                    // finished) on their own.
                } else if (err.code === 'pro_required') {
                    Alert.alert('Pro Required', 'Bank linking is a Pro feature. Upgrade to connect your accounts.', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Upgrade', onPress: () => { if (!openGlobalPaywall('bank_linking')) router.push('/upgrade' as Href); } },
                    ]);
                } else {
                    Alert.alert('Connection Failed', err.message);
                }
            } else {
                const msg = err instanceof Error ? err.message : String(err);
                Alert.alert('Connection Failed', msg && msg.length < 400 ? msg : 'An unexpected error occurred.');
            }
        } finally {
            setConnecting(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft size={22} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Connect a bank</Text>
                <View style={styles.backBtn} />
            </View>

            <View style={styles.body}>
                <Landmark size={48} color={COLORS.emerald} />
                <Text style={styles.title}>Connect via Plaid</Text>
                <Text style={styles.subtitle}>
                    Plaid will open a secure page where you search for your bank and sign in.
                    We only ever see balances and transactions — never your bank password.
                </Text>

                <Pressable
                    onPress={handleConnect}
                    disabled={connecting}
                    style={[styles.connectBtn, connecting && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Connect a bank via Plaid"
                >
                    {connecting ? <Loader size={18} color={COLORS.bg} /> : <LinkIcon size={18} color={COLORS.bg} />}
                    <Text style={styles.connectBtnText}>
                        {connecting ? 'Opening secure browser…' : 'Connect a bank'}
                    </Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
    backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 18, fontWeight: '600' },
    body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 16 },
    title: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
    subtitle: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
    connectBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.emerald, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, marginTop: 16 },
    connectBtnText: { color: COLORS.bg, fontSize: 15, fontWeight: '700' },
});

// Open Banking is hidden (PLAN Decision 3, 22 Sep 2026). Deep links, stale
// provider redirects and old pushes land on FeatureUnavailable instead of a
// connect flow no UK bank can finish. The gate lives in this hook-free wrapper
// so the inner screen never returns early around its hooks.
export default function PlaidConnectScreen() {
    if (!isFeatureAvailable('openBanking')) return <FeatureUnavailable />;
    return <PlaidConnectScreenInner />;
}
