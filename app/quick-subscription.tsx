import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { requestQuickSubscriptionOpen } from '../lib/quickSubscriptionEvents';

// Mirrors app/quick-expense.tsx — Siri Shortcut deep-link landing route.
// Without this, expo-router routes stashai://quick-subscription to +not-found,
// which becomes visible after the user dismisses the QuickSubscriptionModal.
// We immediately fire the open event AND navigate the underlying tab back to
// the dashboard so the user lands somewhere sensible when they close the modal.
export default function QuickSubscriptionShortcutRoute() {
    const router = useRouter();

    useEffect(() => {
        AsyncStorage.setItem('pending_quick_subscription_open', '1').catch(() => {});
        requestQuickSubscriptionOpen();
        router.replace('/(tabs)');
    }, [router]);

    return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111827' }}>
            <ActivityIndicator color="#10B981" />
        </View>
    );
}
