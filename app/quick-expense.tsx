import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { EntryPoint } from '../lib/analyticsCatalogue';
import { requestQuickExpenseOpen, takeQuickExpenseRouteEntryPoint } from '../lib/quickExpenseEvents';

export default function QuickExpenseShortcutRoute() {
    const router = useRouter();

    useEffect(() => {
        AsyncStorage.setItem('pending_quick_expense_open', '1').catch(() => {});
        // Analytics only: an entry point noted in memory right before navigating
        // here (the voice screen's "Type an expense" notes voice_fallback).
        let entryPoint: EntryPoint | undefined;
        try {
            entryPoint = takeQuickExpenseRouteEntryPoint();
        } catch {
            entryPoint = undefined;
        }
        requestQuickExpenseOpen(entryPoint ? { entry: 'siri_widget', entryPoint } : { entry: 'siri_widget' });
        router.replace('/(tabs)');
    }, [router]);

    return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111827' }}>
            <ActivityIndicator color="#10B981" />
        </View>
    );
}
