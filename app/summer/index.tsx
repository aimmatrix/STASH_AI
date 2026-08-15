// app/summer/index.tsx
//
// Summer Challenge hub — landing (not joined) and Today (joined), per the
// approved v1.1 design. Render-gated by the summerChallenge flag: anything
// under app/ is deep-linkable regardless of entry points, so flag-off shows a
// "Coming soon" shell rather than the feature. The server is the real gate —
// summer_config.active off returns {active:false} no matter what the client
// thinks.

import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, border, mark, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { shareSummerInvite } from '../../lib/referral';
import {
    claimSummerTask,
    fetchSummerDay,
    formatBudgetMinor,
    msUntilLondonMidnight,
    type SummerDayResponse,
    type SummerTask,
} from '../../lib/summerChallenge';

const t = translateUiString;

export default function SummerHubScreen() {
    const router = useRouter();
    const [state, setState] = useState<SummerDayResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [claimingId, setClaimingId] = useState<string | null>(null);
    const [claimNote, setClaimNote] = useState<string | null>(null);

    const load = useCallback(async (asRefresh = false) => {
        if (asRefresh) setRefreshing(true);
        setErrorMsg(null);
        try {
            const data = await fetchSummerDay();
            setState(data);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    // Refetch on every focus — returning from the result screen must show the
    // fresh score without a manual pull.
    useFocusEffect(
        useCallback(() => {
            if (isSummerChallengeEnabled()) void load();
        }, [load]),
    );

    const onTaskPress = useCallback(async (task: SummerTask) => {
        if (!state?.day) return;
        if (task.kind === 'action') {
            setClaimingId(task.id);
            setClaimNote(null);
            try {
                const res = await claimSummerTask(task.id);
                if (res.claimed) {
                    setClaimNote(t('Claimed!') + ` +${res.points_awarded ?? 0} pts`);
                    await load();
                } else if (res.progress) {
                    setClaimNote(
                        t('Keep going — logged') + ` ${res.progress.logged}/${res.progress.needed}`,
                    );
                } else if (res.error) {
                    setClaimNote(res.error);
                }
            } catch (e) {
                setClaimNote(e instanceof Error ? e.message : String(e));
            } finally {
                setClaimingId(null);
            }
            return;
        }
        router.push({
            pathname: '/summer/camera',
            params: {
                taskId: task.id,
                title: task.title,
                kind: task.kind,
                maxPoints: String(task.max_points),
                attempt: String(task.progress.attempts + 1),
                redosLeft: String(state.day.redos_left),
            },
        });
    }, [router, state, load]);

    // Flag off → deep-linkable shell only.
    if (!isSummerChallengeEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <Header onBack={() => router.back()} title={t('Summer Challenge')} />
                <View style={styles.centerFill}>
                    <Text style={styles.shellTitle}>☀️</Text>
                    <Text style={styles.shellText}>{t('Coming soon.')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    const joined = state?.active && state.in_season && state.joined && state.day;

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={text.secondary} />}
            >
                {joined && state?.day ? (
                    <TodayView
                        state={state}
                        claimingId={claimingId}
                        claimNote={claimNote}
                        onBack={() => router.back()}
                        onTaskPress={onTaskPress}
                        onLeaderboard={() => router.push('/summer/leaderboard')}
                        onSquad={() => router.push('/summer/squad')}
                    />
                ) : (
                    <Landing
                        state={state}
                        loading={loading}
                        onBack={() => router.back()}
                        onJoin={() => router.push('/summer/join')}
                        onSquad={() => router.push('/summer/squad')}
                    />
                )}
                {errorMsg ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{errorMsg}</Text>
                    </View>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

// ── Shared header (every pushed screen owns its back button) ────────────────

function Header({ onBack, title, right }: { onBack: () => void; title?: string; right?: React.ReactNode }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
            {title ? <Text style={styles.headerTitle}>{title}</Text> : <View />}
            {right ?? <View style={{ width: 34 }} />}
        </View>
    );
}

// ── Landing (not joined / inactive / out of season) ─────────────────────────

function Landing({
    state, loading, onBack, onJoin, onSquad,
}: {
    state: SummerDayResponse | null;
    loading: boolean;
    onBack: () => void;
    onJoin: () => void;
    onSquad: () => void;
}) {
    const inactive = state && !state.active;
    const outOfSeason = state?.active && state.in_season === false;

    return (
        <View style={styles.fill}>
            <Header onBack={onBack} />
            <LinearGradient colors={[accent.deep, accent.light]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroBadge}>
                <Text style={styles.heroEmoji}>☀️</Text>
            </LinearGradient>
            <Text style={styles.landTitle}>{t('Summer Challenge')}</Text>
            <Text style={styles.landSub}>
                {t('Daily challenges on a budget. Real photos, real places, real money.')}
            </Text>

            <View style={styles.prizeRow}>
                <Prize amount="£25" label={t('Weekly solo')} />
                <Prize amount="£50" label={t('Weekly squad')} />
                <Prize amount="£100" label={t('Grand prize')} gold />
            </View>

            <View style={styles.flexSpacer} />

            {inactive ? (
                <Text style={styles.seasonNote}>{t('The challenge is not running right now — check back soon.')}</Text>
            ) : outOfSeason ? (
                <Text style={styles.seasonNote}>
                    {t('Season runs')} {state?.season_start} → {state?.season_end}
                </Text>
            ) : null}

            <Pressable
                onPress={onJoin}
                disabled={loading || !!inactive}
                style={[styles.btnFill, (loading || inactive) && styles.btnDisabled]}
            >
                <Text style={styles.btnFillLabel}>{t('Join solo')}</Text>
            </Pressable>
            <Pressable
                onPress={onSquad}
                disabled={loading || !!inactive}
                style={[styles.squadBtn, (loading || inactive) && styles.btnDisabled]}
            >
                <Text style={styles.squadBtnLabel}>{t('Create a squad · up to 4')}</Text>
            </Pressable>
            <Text style={styles.legalMeta}>{t('18+ · UK · Skill-based competition · T&Cs apply')}</Text>
        </View>
    );
}

function Prize({ amount, label, gold }: { amount: string; label: string; gold?: boolean }) {
    return (
        <View style={styles.prizeCard}>
            <Text style={[styles.prizeAmt, gold && { color: mark.goal }]}>{amount}</Text>
            <Text style={styles.prizeLbl}>{label}</Text>
        </View>
    );
}

// ── Today (joined) ──────────────────────────────────────────────────────────

function TodayView({
    state, claimingId, claimNote, onBack, onTaskPress, onLeaderboard, onSquad,
}: {
    state: SummerDayResponse;
    claimingId: string | null;
    claimNote: string | null;
    onBack: () => void;
    onTaskPress: (task: SummerTask) => void;
    onLeaderboard: () => void;
    onSquad: () => void;
}) {
    const day = state.day!;
    const tasks = state.tasks ?? [];
    const points = state.points_today ?? 0;

    const [resetLabel, setResetLabel] = useState('');
    useEffect(() => {
        const update = () => {
            const ms = msUntilLondonMidnight();
            const h = Math.floor(ms / 3_600_000);
            const m = Math.floor((ms % 3_600_000) / 60_000);
            setResetLabel(`${h}h ${m}m`);
        };
        update();
        const id = setInterval(update, 30_000);
        return () => clearInterval(id);
    }, []);

    const weekNo = useMemo(() => {
        // week_key is the Monday of the current week; derive the season week
        // from how far today's week key is past the first week we saw.
        return null; // server returns no week number yet — label stays date-free
    }, []);
    void weekNo;

    return (
        <View style={styles.fill}>
            <Header
                onBack={onBack}
                title={t('Today')}
                right={
                    <View style={styles.ring}>
                        <Text style={styles.ringLabel}>{points}/{day.daily_max}</Text>
                    </View>
                }
            />
            <Text style={styles.resetsMeta}>{t('Resets in')} {resetLabel}</Text>

            <View style={styles.chipRow}>
                <View style={[styles.chip, styles.chipAcc]}>
                    <Text style={styles.chipAccText}>
                        {day.free_day ? t('Free day — no-spend challenges') : `${formatBudgetMinor(day.budget_minor)} ${t('budget')}`}
                    </Text>
                </View>
                <View style={styles.chip}>
                    <Text style={styles.chipText}>{t('Redos left')}: {day.redos_left}</Text>
                </View>
                <Pressable onPress={onLeaderboard} style={styles.chip}>
                    <Text style={styles.chipText}>🏆 {t('Leaderboard')}</Text>
                </Pressable>
                {state.mode === 'squad' ? (
                    <Pressable onPress={onSquad} style={styles.chip}>
                        <Text style={styles.chipText}>👥 {t('Squad')}</Text>
                    </Pressable>
                ) : null}
            </View>

            <View style={styles.card}>
                {tasks.map((task, i) => (
                    <TaskRow
                        key={task.id}
                        task={task}
                        first={i === 0}
                        busy={claimingId === task.id}
                        onPress={() => onTaskPress(task)}
                    />
                ))}
                {tasks.length === 0 ? (
                    <Text style={styles.emptyTasks}>{t("Today's challenges are being generated — pull to refresh.")}</Text>
                ) : null}
            </View>

            {state.referral ? (
                <Pressable onPress={() => void shareSummerInvite()} style={styles.referralRow}>
                    <Text style={{ fontSize: 15 }}>🎁</Text>
                    <Text style={styles.referralText}>
                        {t('Invite a friend')} · <Text style={styles.referralPts}>+{state.referral.points_each} {t('pts')}</Text> {t('each')}
                    </Text>
                    <View style={[styles.chip, styles.chipGold]}>
                        <Text style={styles.chipGoldText}>
                            {state.referral.week_earned}/{state.referral.week_cap} {t('this wk')}
                        </Text>
                    </View>
                </Pressable>
            ) : null}

            {claimNote ? <Text style={styles.claimNote}>{claimNote}</Text> : null}
        </View>
    );
}

function TaskRow({ task, first, busy, onPress }: { task: SummerTask; first: boolean; busy: boolean; onPress: () => void }) {
    const done = task.progress.last_status === 'approved';
    const flagged = task.progress.last_status === 'flagged';
    return (
        <Pressable onPress={onPress} disabled={busy || done} style={[styles.taskRow, !first && styles.taskRowBorder, done && styles.taskDone]}>
            <View style={styles.taskEmoji}><Text style={{ fontSize: 16 }}>{task.emoji}</Text></View>
            <View style={styles.taskBody}>
                <Text style={styles.taskTitle} numberOfLines={2}>{task.title}</Text>
                <View style={styles.taskSub}>
                    <View style={styles.dots}>
                        {[1, 2, 3].map((d) => (
                            <View key={d} style={[styles.dot, d <= task.difficulty && styles.dotOn]} />
                        ))}
                    </View>
                    <Text style={styles.taskMeta}>
                        {task.kind === 'action'
                            ? t('in-app')
                            : task.kind === 'selfie'
                                ? t('selfie')
                                : task.area_hint ?? t('photo')}
                    </Text>
                    {flagged ? <Text style={styles.flaggedMeta}>{t('in review')}</Text> : null}
                </View>
            </View>
            <Text style={[styles.taskPts, done && styles.taskPtsDone]}>
                {busy ? '…' : done ? `${task.progress.best_points}/${task.max_points}` : String(task.max_points)}
            </Text>
            {done ? (
                <View style={styles.tick}><Text style={styles.tickGlyph}>✓</Text></View>
            ) : null}
        </Pressable>
    );
}

// ── Styles (artifact palette == constants/designTokens) ─────────────────────

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 26 },
    fill: { flex: 1 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
    shellTitle: { fontSize: 40 },
    shellText: { color: text.secondary, fontSize: 15 },

    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 12 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },

    heroBadge: {
        alignSelf: 'center', marginTop: 18, width: 74, height: 74, borderRadius: 24,
        alignItems: 'center', justifyContent: 'center',
        shadowColor: accent.base, shadowOpacity: 0.55, shadowRadius: 17, shadowOffset: { width: 0, height: 12 },
    },
    heroEmoji: { fontSize: 34 },
    landTitle: {
        color: text.primary, fontSize: 27, fontWeight: '800', textAlign: 'center',
        marginTop: 16, letterSpacing: -0.5,
    },
    landSub: { color: text.secondary, fontSize: 13, textAlign: 'center', marginTop: 8, marginHorizontal: 14 },

    prizeRow: { flexDirection: 'row', gap: 8, marginTop: 18 },
    prizeCard: {
        flex: 1, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control, paddingVertical: 10, alignItems: 'center',
    },
    prizeAmt: { color: accent.light, fontFamily: moneyFont, fontSize: 16 },
    prizeLbl: { color: text.weekday, fontSize: 9, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 2 },

    flexSpacer: { flex: 1, minHeight: 24 },
    seasonNote: { color: text.secondary, fontSize: 12, textAlign: 'center', marginBottom: 12 },

    btnFill: {
        height: 48, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    btnDisabled: { opacity: 0.5 },
    btnFillLabel: { color: accent.onAccent, fontSize: 15, fontWeight: '600' },
    squadBtn: {
        height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: border.accentStrong,
        backgroundColor: accent.wash, alignItems: 'center', justifyContent: 'center',
        flexDirection: 'row', gap: 8, marginTop: 9,
    },
    squadBtnLabel: { color: accent.light, fontSize: 14, fontWeight: '600' },
    legalMeta: { color: text.weekday, fontSize: 10, textAlign: 'center', marginTop: 12 },

    resetsMeta: { color: text.muted, fontSize: 11, marginBottom: 10 },
    ring: {
        minWidth: 34, height: 34, borderRadius: 17, paddingHorizontal: 8,
        borderWidth: 2, borderColor: accent.base, alignItems: 'center', justifyContent: 'center',
    },
    ringLabel: { color: text.primary, fontFamily: moneyFont, fontSize: 10 },

    chipRow: { flexDirection: 'row', gap: 6, marginBottom: 10, flexWrap: 'wrap' },
    chip: {
        borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline,
    },
    chipAcc: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    chipText: { color: text.secondary, fontSize: 11, fontWeight: '600' },
    chipAccText: { color: accent.light, fontSize: 11, fontWeight: '600' },
    chipGold: { backgroundColor: 'rgba(251,191,36,0.10)', borderColor: 'rgba(251,191,36,0.25)' },
    chipGoldText: { color: mark.goal, fontFamily: moneyFont, fontSize: 10, fontWeight: '600' },

    referralRow: {
        flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10,
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingVertical: 10, paddingHorizontal: 12,
    },
    referralText: { flex: 1, color: text.secondary, fontSize: 11.5, minWidth: 0 },
    referralPts: { color: text.primary, fontWeight: '700', fontSize: 11.5 },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingVertical: 2,
    },
    taskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
    taskRowBorder: { borderTopWidth: 1, borderTopColor: border.divider },
    taskDone: { opacity: 0.66 },
    taskEmoji: {
        width: 34, height: 34, borderRadius: 11, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    taskBody: { flex: 1, minWidth: 0 },
    taskTitle: { color: text.primary, fontSize: 13, fontWeight: '600', lineHeight: 17 },
    taskSub: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
    dots: { flexDirection: 'row', gap: 2.5 },
    dot: { width: 4.5, height: 4.5, borderRadius: 2.5, backgroundColor: text.dayMuted },
    dotOn: { backgroundColor: mark.goal },
    taskMeta: { color: text.weekday, fontSize: 10 },
    flaggedMeta: { color: mark.subscription, fontSize: 10, fontWeight: '600' },
    taskPts: { color: mark.goal, fontFamily: moneyFont, fontSize: 12 },
    taskPtsDone: { color: accent.light },
    tick: {
        width: 16, height: 16, borderRadius: 8, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center', marginLeft: 4,
    },
    tickGlyph: { color: accent.onAccent, fontSize: 9, fontWeight: '700' },
    emptyTasks: { color: text.secondary, fontSize: 12, padding: 16, textAlign: 'center' },
    claimNote: { color: accent.light, fontSize: 12, textAlign: 'center', marginTop: 10 },

    errorBox: {
        marginTop: 12, borderRadius: radius.control, padding: 12,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
    },
    errorText: { color: '#ef4444', fontSize: 12 },
});
