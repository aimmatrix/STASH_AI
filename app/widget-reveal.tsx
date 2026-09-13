import * as LocalAuthentication from 'expo-local-authentication';
// Authentication-gated, ten-second widget reveal from a widget tap.
import { authenticateOwner, ownerJustAuthenticated } from '../lib/ownerAuthentication';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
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
                if (ownerJustAuthenticated()) {
                    if (!cancelled) await grantWidgetReveal();
                    return;
                }
                const result = await authenticateOwner(() => LocalAuthentication.authenticateAsync({
                    promptMessage: translateUiString('Show your safe to spend'),
                    disableDeviceFallback: false,
                    cancelLabel: translateUiString('Cancel'),
                }));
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
