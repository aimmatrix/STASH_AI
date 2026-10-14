// app/truelayer-callback.tsx
//
// Fallback handler for `stashai://truelayer-callback?code=X&state=Y` when
// `WebBrowser.openAuthSessionAsync` was NOT the one to consume the redirect.
// The normal flow runs entirely inside `lib/banking/trueLayer.ts` —
// expo-web-browser intercepts the deep link, returns `{ type: 'success', url }`
// and the client never visits this route. But there are real edge cases where
// the auth session loses the URL:
//   - User backgrounded the app mid-flow; iOS killed the auth session
//   - The user opens the deep link from another app (push notification,
//     manual paste, marketing handoff page)
//
// Without a route mounted at /truelayer-callback, expo-router would silently
// open whichever screen the deep link best matches (often the dashboard) and
// the user's code+state would vanish. This screen catches that case, runs the
// truelayer-callback edge function with the params, and bounces back to the
// connected-accounts screen with a result alert.
//
// State verification still runs server-side, so this route is safe from
// hijacking — a third-party who crafted a stashai://truelayer-callback URL
// with a forged state would fail the HMAC check on the edge function and the
// connection would not be persisted.

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import {
    BankConnectError,
    isTrueLayerConnectInFlight,
    syncBankConnections,
    wasTrueLayerCallbackHandled,
} from '../lib/banking/trueLayer';
import { safeGoBack } from '../lib/navigation';
import { supabase } from '../lib/supabase';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

type Phase = 'processing' | 'done';

function TrueLayerCallbackScreenInner() {
    const params = useLocalSearchParams<{
        code?: string;
        state?: string;
        error?: string;
        error_description?: string;
    }>();
    const insets = useSafeAreaInsets();
    const { hasCompletedOnboarding } = useAuth();
    // Read at the moment of leaving: the profile can finish loading after mount.
    const onboardingDone = useRef(hasCompletedOnboarding);
    onboardingDone.current = hasCompletedOnboarding;
    // Someone still in onboarding (the bank-link step) is popped back to it so
    // the step they were on survives; a replace would remount it at step one.
    // Completed users land on Connected accounts as before.
    const leave = (result: 'done' | 'owned_elsewhere' = 'done') => {
        if (onboardingDone.current === false) safeGoBack('/(auth)/onboarding');
        else if (result === 'owned_elsewhere') safeGoBack('/connected-accounts');
        else router.replace('/connected-accounts');
    };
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

        // The in-app auth session started this link and owns its code: running
        // the callback again would spend a single-use code twice. It also owns
        // the redirects it already failed on (denied, state mismatch, missing
        // code): on Android those reach this route after the flow has settled,
        // and a second Alert (or a stale code posted again) would only confuse.
        if (isTrueLayerConnectInFlight() || wasTrueLayerCallbackHandled(
            typeof params.state === 'string' ? params.state : undefined,
        )) {
            leave('owned_elsewhere');
            setPhase('done');
            return;
        }

        (async () => {
            try {
                if (params.error || params.error_description) {
                    throw new BankConnectError(
                        `TrueLayer returned an error: ${params.error ?? 'unknown'}${params.error_description ? ` — ${params.error_description}` : ''}`,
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
                }>('truelayer-callback', {
                    body: { code: params.code, state: params.state },
                });

                if (error) {
                    // Try to drain the server's `{ error: '...' }` body so the
                    // user sees the real message (e.g. token-exchange failure).
                    let serverMsg: string | null = null;
                    try {
                        const ctx = (error as any).context;
                        if (ctx && typeof ctx.clone === 'function') {
                            const body = await ctx.clone().json().catch(() => null);
                            if (body && typeof body.error === 'string') serverMsg = body.error;
                        }
                    } catch { /* swallow */ }
                    throw new BankConnectError(
                        serverMsg || error.message || 'Bank connection failed.',
                        'unknown',
                    );
                }
                if (!data) {
                    throw new BankConnectError('Edge fn returned empty body', 'unknown');
                }

                // Trigger an initial sync so the dashboard reflects accounts
                // immediately. Failure is non-fatal — the cron job will sweep
                // it up later.
                await syncBankConnections(data.connectionId).catch((err) => {
                    console.warn('[truelayer-callback route] post-connect sync failed', err);
                });

                Alert.alert(
                    'Bank Connected',
                    `${data.institutionName} linked with ${data.accountCount} account${data.accountCount === 1 ? '' : 's'}.`,
                );
                leave();
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                console.error('[truelayer-callback route]', msg);
                Alert.alert('Connection Failed', msg);
                leave();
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
                    onPress={() => (onboardingDone.current === false ? safeGoBack('/(auth)/onboarding') : safeGoBack('/connected-accounts'))}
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
    container: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#0A0A0A',
        padding: 24,
        gap: 16,
    },
    text: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '600',
    },
    sub: {
        color: '#9CA3AF',
        fontSize: 14,
        textAlign: 'center',
        maxWidth: 320,
    },
    cancelBtn: {
        marginTop: 8,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    cancelText: {
        color: '#9CA3AF',
        fontSize: 15,
        fontWeight: '600',
    },
});

// Open Banking is hidden (PLAN Decision 3, 22 Sep 2026). Deep links, stale
// provider redirects and old pushes land on FeatureUnavailable instead of a
// connect flow no UK bank can finish. The gate lives in this hook-free wrapper
// so the inner screen never returns early around its hooks.
export default function TrueLayerCallbackScreen() {
    if (!isFeatureAvailable('openBanking')) return <FlagOffRoute />;
    return <TrueLayerCallbackScreenInner />;
}

// FeatureUnavailable's exits are "back" (empty stack = replace to Home) and
// "Back to your money" (replace to Home). For someone still in onboarding both
// end in the route guard bouncing them to a freshly mounted onboarding at step
// one, with their place lost. Send them straight back to the step they were on.
function FlagOffRoute() {
    const { hasCompletedOnboarding } = useAuth();
    const inOnboarding = hasCompletedOnboarding === false;
    useEffect(() => {
        if (inOnboarding) safeGoBack('/(auth)/onboarding');
    }, [inOnboarding]);
    if (inOnboarding) return null;
    return <FeatureUnavailable />;
}
