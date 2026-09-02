// app/giveaway/review.tsx
//
// Back-to-school MacBook Neo giveaway — founder risk-review queue
// (docs/GIVEAWAY_BTS_2026.md). Reached ONLY by the hidden deep link
// stashai://giveaway/review — there is no entry point anywhere in the app.
// Access is enforced SERVER-side: the giveaway edge fn's review_queue /
// review_resolve actions require the caller to be in ADMIN_USER_IDS
// (fail-closed), so this screen is inert for everyone else — they see the
// error shell, never data.
//
// Verdicts: Clear (the risk signals were a false positive — the entry stays
// eligible) or Exclude (silently dropped from the leaderboard and the draw;
// the entrant still sees their own points, per the risk model in the docs).
// Exclude asks for confirmation; both go through giveaway_review_resolve.
//
// Modelled on app/summer/review.tsx, adapted for the risk-score shape.

import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { accent, border, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { isGiveawayEnabled } from '../../lib/featureFlags';
import {
    fetchGiveawayReviewQueue,
    resolveGiveawayReview,
    type GiveawayReviewItem,
    type GiveawayReviewQueue,
    type GiveawayRiskLevel,
} from '../../lib/giveaway';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { Text } from '../../components/Text';

const t = translateUiString;

type QueueLevel = GiveawayRiskLevel | 'all';

const RISK_COLOUR: Record<GiveawayRiskLevel, string> = {
    ok: accent.light,
    review: '#f59e0b',
    excluded: '#ef4444',
};

/** Short date, admin-only screen — no locale plumbing needed. */
function shortDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function GiveawayReviewScreen() {
    const [level, setLevel] = useState<QueueLevel>('review');
    const [items, setItems] = useState<GiveawayReviewItem[]>([]);
    const [counts, setCounts] = useState<GiveawayReviewQueue['counts']>({ ok: 0, review: 0, excluded: 0 });
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(async (which: QueueLevel, asRefresh = false) => {
        if (asRefresh) setRefreshing(true);
        else setLoading(true);
        setErrorMsg(null);
        try {
            const q = await fetchGiveawayReviewQueue(which);
            setItems(q.items);
            setCounts(q.counts);
        } catch (e) {
            // 403 / any other failure → the error shell, never stale data.
            setItems([]);
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        if (isGiveawayEnabled()) void load(level);
    }, [load, level]);

    const resolve = useCallback(async (item: GiveawayReviewItem, verdict: 'clear' | 'exclude') => {
        setBusyId(item.user_id);
        try {
            await resolveGiveawayReview(item.user_id, verdict);
            setItems((prev) => prev.filter((i) => i.user_id !== item.user_id));
            // A verdict MOVES the entry between buckets: decrement where it came
            // from, increment where it lands (exclude → excluded, clear → ok).
            const to: GiveawayRiskLevel = verdict === 'exclude' ? 'excluded' : 'ok';
            setCounts((prev) => {
                if (to === item.risk_level) return prev;
                return {
                    ...prev,
                    [item.risk_level]: Math.max(0, prev[item.risk_level] - 1),
                    [to]: prev[to] + 1,
                };
            });
        } catch (e) {
            Alert.alert(t('Review failed'), e instanceof Error ? e.message : String(e));
        } finally {
            setBusyId(null);
        }
    }, []);

    const onExclude = useCallback((item: GiveawayReviewItem) => {
        Alert.alert(
            t('Exclude this entry?'),
            t('They are silently dropped from the leaderboard and the draw. Their own points stay visible to them.'),
            [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Exclude'), style: 'destructive', onPress: () => void resolve(item, 'exclude') },
            ],
        );
    }, [resolve]);

    if (!isGiveawayEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <Header onBack={() => safeGoBack()} counts={counts} level={level} onChangeLevel={setLevel} />
                <View style={styles.centerFill}>
                    <Text style={styles.subText}>{t('Coming soon.')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <Header onBack={() => safeGoBack()} counts={counts} level={level} onChangeLevel={setLevel} />
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(level, true)} tintColor={text.secondary} />}
            >
                {errorMsg ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{errorMsg}</Text>
                    </View>
                ) : loading ? (
                    <Text style={styles.subText}>{t('Loading…')}</Text>
                ) : items.length === 0 ? (
                    <View style={styles.centerPad}>
                        <Text style={{ fontSize: 34 }}>✅</Text>
                        <Text style={styles.subText}>{t('Queue clear — nothing here.')}</Text>
                    </View>
                ) : (
                    items.map((item) => (
                        <ReviewCard
                            key={item.user_id}
                            item={item}
                            busy={busyId === item.user_id}
                            onClear={() => void resolve(item, 'clear')}
                            onExclude={() => onExclude(item)}
                        />
                    ))
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

function Header({
    onBack, counts, level, onChangeLevel,
}: {
    onBack: () => void;
    counts: GiveawayReviewQueue['counts'];
    level: QueueLevel;
    onChangeLevel: (l: QueueLevel) => void;
}) {
    const all = counts.ok + counts.review + counts.excluded;
    const tabs: { key: QueueLevel; label: string; count: number }[] = [
        { key: 'review', label: t('Review'), count: counts.review },
        { key: 'excluded', label: t('Excluded'), count: counts.excluded },
        { key: 'all', label: t('All'), count: all },
    ];

    return (
        <View style={styles.headerWrap}>
            <View style={styles.headerRow}>
                <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel={t('Back')}>
                    <Text style={styles.backGlyph}>‹</Text>
                </Pressable>
                <Text style={styles.headerTitle}>{t('Giveaway review')}</Text>
                <View style={{ width: 34 }} />
            </View>
            <View style={styles.tabRow}>
                {tabs.map((tab) => {
                    const on = tab.key === level;
                    return (
                        <Pressable
                            key={tab.key}
                            onPress={() => onChangeLevel(tab.key)}
                            style={[styles.tab, on && styles.tabOn]}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: on }}
                        >
                            <Text style={[styles.tabLabel, on && styles.tabLabelOn]}>{tab.label}</Text>
                            <View style={[styles.tabCount, on && styles.tabCountOn]}>
                                <Text style={[styles.tabCountText, on && styles.tabCountTextOn]}>{tab.count}</Text>
                            </View>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

function ReviewCard({
    item, busy, onClear, onExclude,
}: {
    item: GiveawayReviewItem;
    busy: boolean;
    onClear: () => void;
    onExclude: () => void;
}) {
    const who = item.username ? `@${item.username}` : item.user_id.slice(0, 8);

    const metaParts: string[] = [];
    if (item.age != null) metaParts.push(`${t('age')} ${item.age}`);
    metaParts.push(`${t('joined')} ${shortDate(item.created_at)}`);
    metaParts.push(`${item.devices} ${t('devices')}`);
    if (item.shared_device_users > 0) metaParts.push(`${item.shared_device_users} ${t('shared device')}`);
    if (item.shared_ip_users > 0) metaParts.push(`${item.shared_ip_users} ${t('shared IP')}`);
    if (item.referred_by_username) metaParts.push(`${t('via')} @${item.referred_by_username}`);

    return (
        <View style={styles.card}>
            <View style={styles.cardTopRow}>
                <Text style={styles.who} numberOfLines={1}>{who}</Text>
                <View style={[styles.riskBadge, { borderColor: RISK_COLOUR[item.risk_level] }]}>
                    <Text style={[styles.riskBadgeText, { color: RISK_COLOUR[item.risk_level] }]}>
                        {item.risk_score}
                    </Text>
                </View>
            </View>

            {item.risk_reasons.length > 0 ? (
                <View style={styles.reasonRow}>
                    {item.risk_reasons.map((r, i) => (
                        <View key={`${r.code}-${i}`} style={styles.reasonChip}>
                            <Text style={styles.reasonCode}>{r.code} +{r.weight}</Text>
                            {r.detail ? <Text style={styles.reasonDetail} numberOfLines={2}>{r.detail}</Text> : null}
                        </View>
                    ))}
                </View>
            ) : null}

            <Text style={styles.metaLine}>{metaParts.join(' · ')}</Text>
            <Text style={styles.pointsLine}>
                {item.points} {t('pts')} · {item.referral_points} {t('from')} {item.friends_credited} {t('friends')}
            </Text>

            <View style={styles.btnRow}>
                <Pressable onPress={onClear} disabled={busy} style={[styles.clearBtn, busy && styles.btnDim]}>
                    <Text style={styles.clearLabel}>{busy ? '…' : t('Clear')}</Text>
                </Pressable>
                <Pressable onPress={onExclude} disabled={busy} style={[styles.excludeBtn, busy && styles.btnDim]}>
                    <Text style={styles.excludeLabel}>{t('Exclude')}</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 26, gap: 12 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    centerPad: { alignItems: 'center', paddingTop: 60, gap: 10 },
    subText: { color: text.secondary, fontSize: 13 },

    headerWrap: { paddingHorizontal: 18 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 12 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },

    tabRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    tab: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7,
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline,
    },
    tabOn: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    tabLabel: { color: text.secondary, fontSize: 12, fontWeight: '600' },
    tabLabelOn: { color: accent.light },
    tabCount: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: surface.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    tabCountOn: { backgroundColor: 'rgba(16,185,129,0.18)' },
    tabCountText: { color: text.weekday, fontFamily: moneyFont, fontSize: 9.5 },
    tabCountTextOn: { color: accent.light },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, padding: 14, gap: 9,
    },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    who: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13.5, fontWeight: '700' },
    riskBadge: {
        minWidth: 34, height: 24, borderRadius: 12, borderWidth: 1,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
    },
    riskBadgeText: { fontFamily: moneyFont, fontSize: 11 },

    reasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    reasonChip: {
        borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5, maxWidth: '100%',
        backgroundColor: 'rgba(148,163,184,0.08)', borderWidth: 1, borderColor: border.hairline,
    },
    reasonCode: { color: text.secondary, fontSize: 10, fontWeight: '700' },
    reasonDetail: { color: text.weekday, fontSize: 9.5, marginTop: 2 },

    metaLine: { color: text.weekday, fontSize: 10.5, lineHeight: 15 },
    pointsLine: { color: text.secondary, fontSize: 11, fontWeight: '600' },

    btnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    clearBtn: {
        flex: 1, height: 38, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    clearLabel: { color: accent.onAccent, fontSize: 12.5, fontWeight: '600' },
    excludeBtn: {
        width: 92, height: 38, borderRadius: radius.control,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
        alignItems: 'center', justifyContent: 'center',
    },
    excludeLabel: { color: '#ef4444', fontSize: 12.5, fontWeight: '600' },
    btnDim: { opacity: 0.5 },

    errorBox: {
        borderRadius: radius.control, padding: 12,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
    },
    errorText: { color: '#ef4444', fontSize: 12 },
});
