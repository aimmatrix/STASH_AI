// app/profile/achievements.tsx
//
// Pushed Achievements screen — pulled out of the collapsible card on
// app/(tabs)/profile.tsx (lines ~1346-1375) so the full badge grid gets a
// dedicated screen instead of an in-card scroll. Uses the same hook and
// summary-string construction as the profile card, and the same BadgeGrid.
//
// Structure modeled on app/personal-details.tsx: own Stack.Screen with
// headerShown:false, SafeAreaView, own back button (every pushed screen
// needs one — recurring regression in this repo).

import { Stack } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import { BadgeGrid } from '../../components/achievements/BadgeGrid';
import { useAchievements } from '../../hooks/useAchievements';
import { useAuth } from '../../context/AuthContext';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';

const COLORS = {
    bg: '#111827',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
};

export default function AchievementsScreen() {
    const { user } = useAuth();
    const { achievements, loading } = useAchievements(user?.id);

    const unlockedCount = useMemo(() => achievements.filter((a) => a.unlocked).length, [achievements]);
    const latestUnlocked = useMemo(() => {
        const dated = achievements.filter((a) => a.unlocked && a.earnedAt);
        if (dated.length > 0) {
            return dated.sort((a, b) => new Date(b.earnedAt!).getTime() - new Date(a.earnedAt!).getTime())[0];
        }
        return achievements.filter((a) => a.unlocked).slice(-1)[0] ?? null;
    }, [achievements]);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    style={styles.backButton}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Achievements</Text>
                <View style={{ width: 44 }} />
            </View>

            <Text style={styles.summary}>
                {translateUiString('{n} of {total} unlocked').replace('{n}', String(unlockedCount)).replace('{total}', String(achievements.length))
                    + (latestUnlocked ? ' · ' + translateUiString('{name} latest').replace('{name}', latestUnlocked.title) : '')}
            </Text>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {loading ? (
                    <View style={styles.loadingBox}>
                        <ActivityIndicator color={COLORS.textMuted} />
                    </View>
                ) : (
                    <BadgeGrid achievements={achievements} />
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    backButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    summary: {
        color: COLORS.textMuted,
        fontSize: 14,
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },
    loadingBox: { paddingVertical: 40, alignItems: 'center' },
});
