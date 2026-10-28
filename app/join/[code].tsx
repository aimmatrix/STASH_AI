// app/join/[code].tsx
//
// Universal-link landing route. The canonical share URL is
// `https://stashai.co.uk/join/<CODE>?k=split|goal`. iOS Universal Links and
// Android App Links open this directly inside the app; for users without
// the app installed it's served as a small web landing page by the
// stashai.co.uk marketing site.
//
// Once we're in the app, we just forward to the kind-specific join route:
//   /join-split/<CODE>   (split bill)
//   /join-goal/<CODE>    (savings goal)

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { inviteKindFromParam, routeForInvite } from '../../lib/inviteLinks';
import { safeGoBack } from '../../lib/navigation';
import { translateUiString } from '../../lib/i18n/translationStore';

const C = {
    bg: '#111827', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981',
};

export default function UniversalJoinScreen() {
    const router = useRouter();
    const { code, k } = useLocalSearchParams<{ code?: string; k?: string }>();

    useEffect(() => {
        if (!code) return;
        const kind = inviteKindFromParam(k);
        // A retired invite kind (group challenges) has nowhere to go: Home.
        const target = kind ? routeForInvite({ kind, code: String(code).toUpperCase() }) : '/';
        // replace (not push) so the back button skips this loading screen.
        router.replace(target as any);
    }, [code, k, router]);

    // Malformed link with no code: an error + escape route, not a forever-spinner.
    if (!code) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.body}>
                    <Text style={styles.title}>Invite link is missing its code</Text>
                    <Text style={styles.muted}>
                        The link you followed doesn&apos;t include an invite code. Ask your friend to share it again.
                    </Text>
                    <Pressable
                        onPress={() => safeGoBack()}
                        style={styles.backBtn}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Go back')}
                    >
                        <ArrowLeft size={18} color={C.bg} />
                        <Text style={styles.backBtnText}>Go back</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.body}>
                <ActivityIndicator color={C.emerald} size="large" />
                <Text style={styles.title}>Opening invite…</Text>
                <Text style={styles.muted}>Code {String(code).toUpperCase()}</Text>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 32 },
    title: { color: C.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
    muted: { color: C.muted, fontSize: 13, textAlign: 'center' },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: C.emerald,
        paddingHorizontal: 20,
        paddingVertical: 12,
        minHeight: 44,
        borderRadius: 12,
        marginTop: 8,
    },
    backBtnText: { color: C.bg, fontSize: 15, fontWeight: '700' },
});
