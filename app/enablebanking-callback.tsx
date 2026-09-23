// app/enablebanking-callback.tsx
//
// Fallback handler for `stashai://enablebanking-callback?code=X&state=Y` when
// `WebBrowser.openAuthSessionAsync` did NOT consume the redirect (app
// backgrounded mid-flow, deep link opened from another app, etc). The normal
// flow runs inside lib/banking/enableBanking.ts and never visits this route.
//
// State verification runs server-side (enablebanking-callback edge fn), so a
// forged deep link fails the HMAC check and no connection is persisted.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BankConnectError } from '../lib/banking/trueLayer';
import { syncEnableBanking } from '../lib/banking/enableBanking';
import { safeGoBack } from '../lib/navigation';
import { supabase } from '../lib/supabase';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

type Phase = 'processing' | 'done';

function EnableBankingCallbackScreenInner() {
    const params = useLocalSearchParams<{
        code?: string;
        state?: string;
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
                        `Enable Banking returned an error: ${params.error ?? 'unknown'}${params.error_description ? ` — ${params.error_description}` : ''}`,
                        'invalid_callback',
                    );
                }
                if (typeof params.code !== 'string' || typeof params.state !== 'string') {
                    throw new BankConnectError(
                        'Missing code or state in callback URL. Try connecting again from Connected Accounts.',
                        'invalid_callback',
                    );
                }

                const { data, error } = await supabase.functions.invoke<{
                    connectionId: string;
                    institutionName: string;
                    accountCount: number;
                }>('enablebanking-callback', {
                    body: { code: params.code, state: params.state },
                });

                if (error) {
                    let serverMsg: string | null = null;
                    try {
                        const ctx = (error as any).context;
                        if (ctx && typeof ctx.clone === 'function') {
                            const body = await ctx.clone().json().catch(() => null);
                            if (body && typeof body.error === 'string') serverMsg = body.error;
                        }
                    } catch { /* swallow */ }
                    throw new BankConnectError(serverMsg || error.message || 'Bank connection failed.', 'unknown');
                }
                if (!data) throw new BankConnectError('Edge fn returned empty body', 'unknown');

                await syncEnableBanking(data.connectionId).catch((err) => {
                    console.warn('[enablebanking-callback route] post-connect sync failed', err);
                });

                Alert.alert(
                    'Bank Connected',
                    `${data.institutionName} linked with ${data.accountCount} account${data.accountCount === 1 ? '' : 's'}.`,
                );
                router.replace('/connected-accounts');
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                console.error('[enablebanking-callback route]', msg);
                Alert.alert('Connection Failed', msg);
                router.replace('/connected-accounts');
            } finally {
                setPhase('done');
            }
        })();
    }, [params.code, params.state, params.error, params.error_description]);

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
export default function EnableBankingCallbackScreen() {
    if (!isFeatureAvailable('openBanking')) return <FeatureUnavailable />;
    return <EnableBankingCallbackScreenInner />;
}
