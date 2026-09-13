// app/widget-reveal.tsx — stashai://widget-reveal
//
// Where a MASKED private widget (lib/widgetPrivacy.ts) sends its tap. The job
// is to prove it's the owner and open a 10-second reveal window, then get out
// of the way and land on the dashboard hero like a plain widget tap would.
//
// Who authenticates depends on the vault:
//   • Biometric lock ON (the default): BiometricVault already prompts Face ID
//     on this very launch/resume and grants the window itself on success.
//     Prompting again here would stack two Face ID sheets — so this screen
//     only routes home and lets the vault do the work.
//   • Biometric lock OFF: nobody else will ask, so ask here. Passcode fallback
//     stays enabled (disableDeviceFallback: false) — the point is "prove it's
//     you", not "prove you have a face". Cancel/fail = no window; the user is
//     in the app regardless and can read the hero there.
//
// Signed out: nothing to reveal and no one to authenticate — straight home,
// where the auth redirect takes over (same reasoning as the quick-expense
// route not rendering over the login screen).

import * as LocalAuthentication from 'expo-local-authentication';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { getBiometricLockEnabled } from '../lib/biometricPrefs';
import { translateUiString } from '../lib/i18n/translationStore';
import { HOME_ROUTE } from '../lib/navigation';
import { getWidgetPrivateMode, grantWidgetReveal } from '../lib/widgetPrivacy';

export default function WidgetRevealRoute() {
    const router = useRouter();
    const { user, isLoading } = useAuth();
    const started = useRef(false);

    useEffect(() => {
        if (isLoading || started.current) return;
        started.current = true;
        let cancelled = false;

        (async () => {
            try {
                if (!user) return;
                if (!(await getWidgetPrivateMode())) return;
                // The vault owns the prompt when it is on; see header.
                const vaultOn = await getBiometricLockEnabled();
                if (vaultOn) {
                    const hasHardware = await LocalAuthentication.hasHardwareAsync();
                    const enrolled = hasHardware && (await LocalAuthentication.isEnrolledAsync());
                    if (enrolled) return;
                    // Vault pref on but nothing to lock with → the vault never
                    // prompts; fall through and ask (passcode fallback).
                }
                const result = await LocalAuthentication.authenticateAsync({
                    promptMessage: translateUiString('Show your safe to spend'),
                    disableDeviceFallback: false,
                    cancelLabel: translateUiString('Cancel'),
                });
                if (!cancelled && result.success) await grantWidgetReveal();
            } catch {
                // Never trap the user on a spinner over an auth error.
            } finally {
                if (!cancelled) router.replace(HOME_ROUTE);
            }
        })();

        return () => { cancelled = true; };
    }, [isLoading, user, router]);

    return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111827' }}>
            <ActivityIndicator color="#10B981" />
        </View>
    );
}
