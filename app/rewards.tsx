// app/rewards.tsx
//
// Stash Points rewards screen — reachable from Profile → Money tools.
// DORMANT-SAFE: the points system (tables + RPCs) ships in a staged
// migration that may not be applied yet. isPointsAvailable() probes for it;
// if unavailable this screen still renders safely (deep-link case) with a
// friendly "rolling out soon" empty state instead of erroring.
//
// All reads/writes to the points system go through lib/points.ts — this
// screen never calls supabase directly. Header/back-button pattern mirrors
// app/personal-details.tsx (every pushed screen needs its own back button).

import { Stack } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    fetchPointEvents,
    fetchPointsSummary,
    fetchRedemptions,
    isPointsAvailable,
    redeemPoints,
    REWARD_COSTS,
    type PointEvent,
    type PointRedemption,
    type PointsSummary,
} from '../lib/points';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    red: '#F87171',
    amber: '#F59E0B',
};

const EARN_ROWS: { emoji: string; label: string; points: string }[] = [
    { emoji: '📱', label: 'Open the app daily', points: '+5' },
    { emoji: '🔥', label: '7-day check-in streak', points: '+50' },
    { emoji: '💸', label: 'Log your spending', points: '+2 each, up to 5/day' },
    { emoji: '🎯', label: 'Top up any goal', points: '+25 (once a day)' },
    { emoji: '📊', label: 'Money Form score 70+', points: '+15 a day' },
    { emoji: '🤝', label: 'Invite a friend who joins', points: '+200' },
    { emoji: '🧾', label: 'Your first statement scan', points: '+50' },
];

const EVENT_LABELS: Record<PointEvent['eventType'], string> = {
    daily_checkin: 'Daily check-in',
    streak_bonus: 'Streak bonus',
    transaction_logged: 'Logged spending',
    goal_contribution: 'Goal top-up',
    money_form_good: 'Money Form 70+',
    referral: 'Friend joined',
    first_statement_import: 'First statement scan',
    decay: 'Inactivity decay',
    redemption: 'Redeemed reward',
};

function formatEventDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${d.getDate()} ${months[d.getMonth()]}`;
}

export default function RewardsScreen() {
    const { user } = useAuth();
    const { refreshProStatus } = useProStatus();

    const [availabilityKnown, setAvailabilityKnown] = useState(false);
    const [available, setAvailable] = useState(false);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [summary, setSummary] = useState<PointsSummary | null>(null);
    const [events, setEvents] = useState<PointEvent[]>([]);
    const [redemptions, setRedemptions] = useState<PointRedemption[]>([]);
    const [redeeming, setRedeeming] = useState<keyof typeof REWARD_COSTS | null>(null);

    const loadAll = useCallback(async () => {
        if (!user?.id) return;
        const [s, e, r] = await Promise.all([
            fetchPointsSummary(user.id),
            fetchPointEvents(user.id),
            fetchRedemptions(user.id),
        ]);
        setSummary(s);
        setEvents(e);
        setRedemptions(r);
    }, [user?.id]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const ok = await isPointsAvailable();
            if (cancelled) return;
            setAvailable(ok);
            setAvailabilityKnown(true);
            if (ok && user?.id) {
                setLoading(true);
                await loadAll();
                if (!cancelled) setLoading(false);
            } else {
                setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    const onRefresh = useCallback(async () => {
        if (!available) return;
        setRefreshing(true);
        try {
            await loadAll();
        } finally {
            setRefreshing(false);
        }
    }, [available, loadAll]);

    const handleRedeem = useCallback(
        (reward: keyof typeof REWARD_COSTS, label: string) => {
            const cost = REWARD_COSTS[reward];
            Alert.alert(
                translateUiString('Redeem reward?'),
                translateUiString('Redeem {reward} for {cost} points?')
                    .replace('{reward}', label)
                    .replace('{cost}', cost.toLocaleString()),
                [
                    { text: translateUiString('Cancel'), style: 'cancel' },
                    {
                        text: translateUiString('Redeem'),
                        onPress: async () => {
                            setRedeeming(reward);
                            try {
                                const result = await redeemPoints(reward);
                                if (result.ok && result.status === 'granted') {
                                    Alert.alert(
                                        translateUiString('Reward redeemed'),
                                        translateUiString('Pro unlocked — enjoy your free week!'),
                                    );
                                    refreshProStatus();
                                    await loadAll();
                                } else if (result.ok && result.status === 'pending_fulfilment') {
                                    Alert.alert(
                                        translateUiString('Request received'),
                                        translateUiString("Request received — we'll email your gift card within 48 hours."),
                                    );
                                    await loadAll();
                                } else if (!result.ok) {
                                    const message =
                                        result.status === 'insufficient_points'
                                            ? translateUiString('Not enough points yet.')
                                            : result.status === 'already_pro'
                                            ? translateUiString('You already have Pro — redeem this once your current Pro access ends.')
                                            : result.status === 'cooldown'
                                            ? translateUiString('You can request one gift card every 30 days.')
                                            : translateUiString('Something went wrong — try again later.');
                                    Alert.alert(translateUiString('Unable to redeem'), message);
                                }
                            } finally {
                                setRedeeming(null);
                            }
                        },
                    },
                ],
            );
        },
        [loadAll, refreshProStatus],
    );

    const balance = summary?.balance ?? 0;
    const streak = summary?.currentStreak ?? 0;
    const pendingAmazon = redemptions.some((r) => r.rewardType === 'amazon_5' && r.status === 'pending');

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack(HOME_ROUTE)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Stash Points')}</Text>
                <View style={{ width: 24 }} />
            </View>

            {!availabilityKnown ? (
                <View style={styles.centerFill}>
                    <ActivityIndicator size="small" color={COLORS.textMuted} />
                </View>
            ) : !available ? (
                <View style={styles.centerFill}>
                    <Text style={styles.emptyEmoji}>🏆</Text>
                    <Text style={styles.emptyTitle}>{translateUiString('Points are rolling out soon')}</Text>
                    <Text style={styles.emptyBody}>
                        {translateUiString(
                            'Earn points for good money habits and trade them for rewards. This is being switched on gradually — check back soon.',
                        )}
                    </Text>
                </View>
            ) : loading ? (
                <View style={styles.centerFill}>
                    <ActivityIndicator size="small" color={COLORS.textMuted} />
                </View>
            ) : (
                <ScrollView
                    contentContainerStyle={styles.content}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.emerald} />
                    }
                >
                    {/* Balance hero */}
                    <View style={styles.hero}>
                        <Text style={styles.heroBalance}>{balance.toLocaleString()}</Text>
                        <Text style={styles.heroLabel}>{translateUiString('Stash Points')}</Text>
                        {streak > 0 ? (
                            <View style={styles.streakChip}>
                                <Text style={styles.streakChipText}>
                                    {translateUiString('🔥 {n}-day streak').replace('{n}', String(streak))}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    {/* Ways to earn */}
                    <Text style={styles.sectionTitle}>{translateUiString('Ways to earn')}</Text>
                    <View style={styles.card}>
                        {EARN_ROWS.map((row, idx) => (
                            <View key={row.label}>
                                <View style={styles.earnRow}>
                                    <Text style={styles.earnEmoji}>{row.emoji}</Text>
                                    <Text style={styles.earnLabel} numberOfLines={2}>
                                        {translateUiString(row.label)}
                                    </Text>
                                    <Text style={styles.earnPoints}>{translateUiString(row.points)}</Text>
                                </View>
                                {idx < EARN_ROWS.length - 1 ? <View style={styles.divider} /> : null}
                            </View>
                        ))}
                    </View>
                    <Text style={styles.footerNote}>
                        {translateUiString(
                            "Stay active — after 3 quiet days you lose 10 points a day until you're back.",
                        )}
                    </Text>

                    {/* Rewards */}
                    <Text style={styles.sectionTitle}>{translateUiString('Rewards')}</Text>
                    <View style={styles.card}>
                        <RewardRow
                            emoji="⭐"
                            title={translateUiString('1 week of Stash Pro')}
                            cost={REWARD_COSTS.pro_week}
                            balance={balance}
                            busy={redeeming === 'pro_week'}
                            onRedeem={() => handleRedeem('pro_week', translateUiString('1 week of Stash Pro'))}
                        />
                        <View style={styles.divider} />
                        <RewardRow
                            emoji="🎁"
                            title={translateUiString('$5 Amazon gift card')}
                            cost={REWARD_COSTS.amazon_5}
                            balance={balance}
                            busy={redeeming === 'amazon_5'}
                            pending={pendingAmazon}
                            onRedeem={() => handleRedeem('amazon_5', translateUiString('$5 Amazon gift card'))}
                        />
                    </View>

                    {/* History */}
                    <Text style={styles.sectionTitle}>{translateUiString('History')}</Text>
                    <View style={styles.card}>
                        {events.length === 0 ? (
                            <Text style={styles.emptyHistory}>
                                {translateUiString('Your points activity will show up here.')}
                            </Text>
                        ) : (
                            events.map((ev, idx) => (
                                <View key={ev.id}>
                                    <View style={styles.historyRow}>
                                        <View style={{ flex: 1, minWidth: 0 }}>
                                            <Text style={styles.historyLabel} numberOfLines={1}>
                                                {translateUiString(EVENT_LABELS[ev.eventType] ?? ev.eventType)}
                                            </Text>
                                            <Text style={styles.historyDate}>{formatEventDate(ev.createdAt)}</Text>
                                        </View>
                                        <Text
                                            style={[
                                                styles.historyPoints,
                                                { color: ev.points >= 0 ? COLORS.emerald : COLORS.red },
                                            ]}
                                        >
                                            {ev.points >= 0 ? `+${ev.points}` : `${ev.points}`}
                                        </Text>
                                    </View>
                                    {idx < events.length - 1 ? <View style={styles.divider} /> : null}
                                </View>
                            ))
                        )}
                        {pendingAmazon ? (
                            <>
                                <View style={styles.divider} />
                                <View style={styles.historyRow}>
                                    <Text style={styles.historyLabel}>{translateUiString('$5 Amazon gift card')}</Text>
                                    <View style={styles.pendingChip}>
                                        <Text style={styles.pendingChipText}>{translateUiString('Pending')}</Text>
                                    </View>
                                </View>
                            </>
                        ) : null}
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

function RewardRow({
    emoji,
    title,
    cost,
    balance,
    busy,
    pending,
    onRedeem,
}: {
    emoji: string;
    title: string;
    cost: number;
    balance: number;
    busy: boolean;
    pending?: boolean;
    onRedeem: () => void;
}) {
    const disabled = balance < cost || busy;
    return (
        <View style={styles.rewardRow}>
            <Text style={styles.rewardEmoji}>{emoji}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rewardTitle} numberOfLines={2}>
                    {title}
                </Text>
                <Text style={styles.rewardCost}>
                    {translateUiString('{cost} points').replace('{cost}', cost.toLocaleString())}
                </Text>
                {pending ? (
                    <View style={[styles.pendingChip, { alignSelf: 'flex-start', marginTop: 6 }]}>
                        <Text style={styles.pendingChipText}>{translateUiString('Pending')}</Text>
                    </View>
                ) : null}
            </View>
            <Pressable
                style={[styles.redeemBtn, disabled && styles.redeemBtnDisabled]}
                onPress={onRedeem}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`Redeem ${title}`}
                accessibilityState={{ disabled }}
            >
                {busy ? (
                    <ActivityIndicator size="small" color={disabled ? COLORS.textMuted : COLORS.bg} />
                ) : (
                    <Text style={[styles.redeemBtnText, disabled && styles.redeemBtnTextDisabled]}>
                        {translateUiString('Redeem')}
                    </Text>
                )}
            </Pressable>
        </View>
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
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    content: { padding: 16, paddingBottom: 40 },
    centerFill: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
    },
    emptyEmoji: { fontSize: 40, marginBottom: 12 },
    emptyTitle: {
        fontSize: 17,
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
        textAlign: 'center',
    },
    emptyBody: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 20,
    },
    hero: {
        alignItems: 'center',
        paddingVertical: 24,
    },
    heroBalance: {
        fontSize: 44,
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    heroLabel: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontFamily: 'Inter_500Medium',
        marginTop: 2,
    },
    streakChip: {
        marginTop: 12,
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingVertical: 6,
    },
    streakChipText: {
        color: COLORS.amber,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    sectionTitle: {
        fontSize: 15,
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
        marginTop: 20,
        marginBottom: 8,
    },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 16,
    },
    divider: {
        height: 1,
        backgroundColor: COLORS.border,
    },
    earnRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
    },
    earnEmoji: { fontSize: 20, width: 26, textAlign: 'center' },
    earnLabel: {
        flex: 1,
        fontSize: 14,
        color: COLORS.text,
        fontFamily: 'Inter_500Medium',
    },
    earnPoints: {
        fontSize: 13,
        color: COLORS.emerald,
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'right',
        maxWidth: 130,
    },
    footerNote: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
        lineHeight: 15,
    },
    rewardRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 16,
    },
    rewardEmoji: { fontSize: 26 },
    rewardTitle: {
        fontSize: 15,
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
    },
    rewardCost: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    redeemBtn: {
        backgroundColor: COLORS.emerald,
        borderRadius: 10,
        paddingHorizontal: 16,
        paddingVertical: 10,
        minWidth: 84,
        alignItems: 'center',
        justifyContent: 'center',
    },
    redeemBtnDisabled: {
        backgroundColor: COLORS.border,
    },
    redeemBtnText: {
        color: COLORS.bg,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    redeemBtnTextDisabled: {
        color: COLORS.textMuted,
    },
    pendingChip: {
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    pendingChipText: {
        color: COLORS.amber,
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
    },
    historyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
    },
    historyLabel: {
        fontSize: 14,
        color: COLORS.text,
        fontFamily: 'Inter_500Medium',
    },
    historyDate: {
        fontSize: 11,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    historyPoints: {
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    emptyHistory: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        paddingVertical: 20,
        textAlign: 'center',
    },
});
