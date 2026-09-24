// app/plaid-callback.tsx
//
// Fallback handler for `stashai://plaid-callback` when
// `WebBrowser.openAuthSessionAsync` did NOT consume the redirect (app
// backgrounded mid-flow, deep link opened from another app, etc). The normal
// flow runs inside lib/banking/plaid.ts and never visits this route.
//
// Unlike TrueLayer/Enable Banking, Plaid's redirect carries no code/state to
// verify — the link token plaid-exchange needs was stashed in AsyncStorage by
// connectPlaid() before opening the hosted flow (see
// getPendingPlaidLinkToken()). If nothing was stashed — this route reached
// without ever calling connectPlaid() — there's nothing to exchange.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BankConnectError } from '../lib/banking/trueLayer';
import { exchangePlaidLinkToken, getPendingPlaidLinkToken } from '../lib/banking/plaid';
import { safeGoBack } from '../lib/navigation';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

type Phase = 'processing' | 'done';

function PlaidCallbackScreenInner() {
    const params = useLocalSearchParams<{
        error?: string;
        error_description?: string;
    }>();
    const insets = useSafeAreaInsets();
    const [phase, setPhase] = useState<Phase>('processing');
    // If the async callback hangs (network stall, edge fn timeout), reveal a
    // Cancel escape after 15s so the user isn't stuck on a spinner forever.
    const [showCancel, setShowCancel] = useState(false);
    const ran = useRef(false);

    useEffect(() => {
        const t = setTimeout(() => setShowCancel(true), 15000);
        return () => clearTimeout(t);
    }, []);

    useEffect(() => {
        if (ran.current) return;
        ran.current = true;

        (async () => {
            try {
                if (params.error || params.error_description) {
                    throw new BankConnectError(
                        `Plaid returned an error: ${params.error ?? 'unknown'}${params.error_description ? ` — ${params.error_description}` : ''}`,
                        'invalid_callback',
                    );
                }

                const linkToken = await getPendingPlaidLinkToken();
                if (!linkToken) {
                    throw new BankConnectError(
                        'No pending Plaid connection found. Try connecting again from Connected Accounts.',
                        'invalid_callback',
                    );
                }

                const result = await exchangePlaidLinkToken(linkToken);

                Alert.alert(
                    'Bank Connected',
                    `${result.institutionName ?? 'Your bank'} linked with ${result.accountCount} account${result.accountCount === 1 ? '' : 's'}.`,
                );
                router.replace('/connected-accounts');
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                console.error('[plaid-callback route]', msg);
                Alert.alert('Connection Failed', msg);
                router.replace('/connected-accounts');
            } finally {
                setPhase('done');
            }
        })();
    }, [params.error, params.error_description]);

    return (
        <View style={[styles.container, { paddingTop: insets.top + 24 }]}>
            <ActivityIndicator size="large" color="#10B981" />
            <Text style={styles.text}>
                {phase === 'processing' ? 'Linking your bank…' : 'Finishing up…'}
            </Text>
            <Text style={styles.sub}>
                Stay on this screen for a moment. You will be redirected automatically.
            </Text>
            {showCancel ? (
                <Pressable
                    onPress={() => safeGoBack('/connected-accounts')}
                    style={styles.cancelBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel"
                >
                    <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A0A0A', padding: 24, gap: 16 },
    text: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
    sub: { color: '#9CA3AF', fontSize: 14, textAlign: 'center', maxWidth: 320 },
    cancelBtn: {
        marginTop: 8,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    cancelText: { color: '#9CA3AF', fontSize: 15, fontWeight: '600' },
});

// Open Banking is hidden (PLAN Decision 3, 22 Sep 2026). Deep links, stale
// provider redirects and old pushes land on FeatureUnavailable instead of a
// connect flow no UK bank can finish. The gate lives in this hook-free wrapper
// so the inner screen never returns early around its hooks.
export default function PlaidCallbackScreen() {
    if (!isFeatureAvailable('openBanking')) return <FeatureUnavailable />;
    return <PlaidCallbackScreenInner />;
}
