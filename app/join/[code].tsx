// app/join/[code].tsx
//
// Universal-link landing route. The canonical share URL is
// `https://stashai.app/join/<CODE>?k=split|goal`. iOS Universal Links and
// Android App Links open this directly inside the app; for users without
// the app installed it's served as a small web landing page by the
// stashai.app marketing site.
//
// Once we're in the app, we just forward to the kind-specific join route:
//   /join-split/<CODE>   (split bill)
//   /join-goal/<CODE>    (savings goal)

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { routeForInvite } from '../../lib/inviteLinks';

const C = {
    bg: '#111827', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981',
};

export default function UniversalJoinScreen() {
    const router = useRouter();
    const { code, k } = useLocalSearchParams<{ code?: string; k?: string }>();

    useEffect(() => {
        if (!code) return;
        const kind = k === 'goal' ? 'goal' : 'split';
        const target = routeForInvite({ kind, code: String(code).toUpperCase() });
        // replace (not push) so the back button skips this loading screen.
        router.replace(target as any);
    }, [code, k, router]);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.body}>
                <ActivityIndicator color={C.emerald} size="large" />
                <Text style={styles.title}>Opening invite…</Text>
                {code ? (
                    <Text style={styles.muted}>Code {String(code).toUpperCase()}</Text>
                ) : (
                    <Text style={styles.muted}>Missing invite code</Text>
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
    title: { color: C.text, fontSize: 17, fontWeight: '600' },
    muted: { color: C.muted, fontSize: 13 },
});
