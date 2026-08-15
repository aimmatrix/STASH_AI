// app/summer/leaderboard.tsx
//
// Leaderboard, per the approved design (screen 8): solo/squads tabs, ranked
// rows with mono points, gold top rank, and the caller's own row pinned in an
// accent-washed card when they sit outside the top list. A second toggle
// switches this week ↔ season. All numbers come from summer-leaderboard —
// the client never aggregates the ledger.

import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, border, mark, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { fetchLeaderboard, type BoardSlice, type LeaderboardResponse } from '../../lib/summerChallenge';

const t = translateUiString;

export default function SummerLeaderboardScreen() {
    const router = useRouter();
    const [board, setBoard] = useState<'solo' | 'squads'>('solo');
    const [scope, setScope] = useState<'week' | 'season'>('week');
    const [data, setData] = useState<LeaderboardResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const load = useCallback(async (which: 'week' | 'season') => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetchLeaderboard(which);
            setData(res);
            if (res.mode === 'squad') setBoard('squads');
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(useCallback(() => {
        if (isSummerChallengeEnabled()) void load(scope);
    }, [load, scope]));

    if (!isSummerChallengeEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <Header onBack={() => router.back()} />
                <View style={styles.centerFill}><Text style={styles.subText}>{t('Coming soon.')}</Text></View>
            </SafeAreaView>
        );
    }

    const slice: BoardSlice | null = data ? (board === 'solo' ? data.solo : data.squads) : null;
    const youOutsideTop = !!slice?.you && !slice.top.some((r) => r.is_you);

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <Header onBack={() => router.back()} />

            <View style={styles.tabs}>
                {(['solo', 'squads'] as const).map((b) => (
                    <Pressable key={b} onPress={() => setBoard(b)} style={[styles.tab, board === b && styles.tabOn]}>
                        <Text style={[styles.tabLabel, board === b && styles.tabLabelOn]}>
                            {b === 'solo' ? t('Solo') : t('Squads')}
                        </Text>
                    </Pressable>
                ))}
            </View>
            <View style={styles.scopeRow}>
                {(['week', 'season'] as const).map((s) => (
                    <Pressable key={s} onPress={() => setScope(s)} style={[styles.chip, scope === s && styles.chipOn]}>
                        <Text style={[styles.chipLabel, scope === s && styles.chipLabelOn]}>
                            {s === 'week' ? t('This week') : t('Season')}
                        </Text>
                    </Pressable>
                ))}
            </View>

            <ScrollView contentContainerStyle={styles.scroll}>
                {loading ? (
                    <Text style={styles.subText}>{t('Loading…')}</Text>
                ) : data && !data.active ? (
                    <Text style={styles.subText}>{t('The challenge is not running right now.')}</Text>
                ) : slice ? (
                    <>
                        <View style={styles.card}>
                            {slice.top.map((row, i) => (
                                <View key={`${row.rank}-${row.name}`} style={[styles.row, i > 0 && styles.rowBorder, row.is_you && styles.rowYouInline]}>
                                    <Text style={[styles.rank, row.rank === 1 && styles.rankGold]}>
                                        {row.rank}
                                    </Text>
                                    <Text style={[styles.rowName, row.is_you && styles.rowNameYou]} numberOfLines={1}>
                                        {row.name}{row.is_you ? ` · ${t('you')}` : ''}
                                    </Text>
                                    <Text style={[styles.rowPts, row.rank === 1 && styles.rankGold]}>{row.points}</Text>
                                </View>
                            ))}
                            {slice.top.length === 0 ? (
                                <Text style={styles.emptyText}>{t('No points on the board yet — be first.')}</Text>
                            ) : null}
                        </View>

                        {youOutsideTop && slice.you ? (
                            <View style={styles.youCard}>
                                <Text style={styles.youRank}>{slice.you.rank}</Text>
                                <Text style={styles.youName} numberOfLines={1}>{slice.you.name} · {t('you')}</Text>
                                <Text style={styles.youPts}>{slice.you.points}</Text>
                            </View>
                        ) : null}
                    </>
                ) : null}
                {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
            </ScrollView>
        </SafeAreaView>
    );
}

function Header({ onBack }: { onBack: () => void }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
            <Text style={styles.headerTitle}>{t('Leaderboard')}</Text>
            <View style={{ width: 34 }} />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen, paddingHorizontal: 18 },
    scroll: { paddingBottom: 24 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    subText: { color: text.secondary, fontSize: 13, textAlign: 'center', marginTop: 20 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 12 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },

    tabs: {
        flexDirection: 'row', backgroundColor: surface.subtle, borderRadius: 12,
        padding: 3, marginBottom: 8,
    },
    tab: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    tabOn: { backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline },
    tabLabel: { color: text.weekday, fontSize: 12.5, fontWeight: '600' },
    tabLabelOn: { color: text.primary },

    scopeRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
    chip: {
        borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5,
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline,
    },
    chipOn: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    chipLabel: { color: text.secondary, fontSize: 11, fontWeight: '600' },
    chipLabelOn: { color: accent.light },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingHorizontal: 12, paddingVertical: 4,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
    rowBorder: { borderTopWidth: 1, borderTopColor: border.divider },
    rowYouInline: { backgroundColor: accent.wash, marginHorizontal: -12, paddingHorizontal: 12, borderRadius: 10 },
    rank: { color: text.weekday, fontFamily: moneyFont, fontSize: 11, width: 22 },
    rankGold: { color: mark.goal },
    rowName: { color: text.primary, fontSize: 12.5, fontWeight: '600', flex: 1 },
    rowNameYou: { color: accent.light },
    rowPts: { color: text.primary, fontFamily: moneyFont, fontSize: 12 },
    emptyText: { color: text.secondary, fontSize: 12, padding: 14, textAlign: 'center' },

    youCard: {
        flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8,
        backgroundColor: accent.wash, borderWidth: 1, borderColor: border.accentStrong,
        borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10,
    },
    youRank: { color: accent.light, fontFamily: moneyFont, fontSize: 11, width: 22 },
    youName: { color: accent.light, fontSize: 12.5, fontWeight: '600', flex: 1 },
    youPts: { color: accent.light, fontFamily: moneyFont, fontSize: 12 },
    errorText: { color: '#ef4444', fontSize: 12, textAlign: 'center', marginTop: 12 },
});
