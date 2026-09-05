// app/summer/index.tsx
//
// Summer Challenge hub — landing (not joined) and Today (joined).
//
// Today follows the "Summer Challenge Screens" design (claude.ai/design project
// afccff86, screen 1a): a persistent hero points card answers "how many points
// do I have" without scrolling, and the secondary affordances (redos, board,
// squad, referral) sit below it as chips rather than buttons.
//
// Render-gated by the summerChallenge flag: anything under app/ is deep-linkable
// regardless of entry points, so flag-off shows a "Coming soon" shell rather
// than the feature. The server is the real gate — summer_config.active off
// returns {active:false} no matter what the client thinks.

import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { BudgetRoll } from '../../components/summer/BudgetRoll';
import { SummerPointsRing, useCountUp } from '../../components/summer/SummerPointsRing';
import { TaskBurst } from '../../components/summer/TaskBurst';
import { accent, border, mark, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { shareSummerInvite } from '../../lib/referral';
import { safeGoBack } from '../../lib/navigation';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';
import {
    claimSummerTask,
    fetchLeaderboard,
    fetchSummerDay,
    formatBudgetMinor,
    msUntilLondonMidnight,
    seasonDaysLeft,
    type SummerDayResponse,
    type SummerTask,
} from '../../lib/summerChallenge';

const t = translateUiString;

/** Caller's rank in a scope, as far as the leaderboard fn will say. */
interface RankInfo {
    rank: number;
    total: number | null;
}

function SummerHubScreenInner() {
    const router = useRouter();
    const [state, setState] = useState<SummerDayResponse | null>(null);
    const [ranks, setRanks] = useState<{ week: RankInfo | null; season: RankInfo | null }>({
        week: null,
        season: null,
    });
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [claimingId, setClaimingId] = useState<string | null>(null);
    const [claimNote, setClaimNote] = useState<string | null>(null);
    const [celebratingId, setCelebratingId] = useState<string | null>(null);

    // Which tasks were already approved last time we looked. A task that moves
    // into this set between two loads has just been approved — that is what
    // fires the burst, so it works for both an in-app claim and a return from
    // the camera flow without threading a param back through navigation.
    const approvedIds = useRef<Set<string> | null>(null);
    const celebrateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const load = useCallback(async (asRefresh = false) => {
        if (asRefresh) setRefreshing(true);
        setErrorMsg(null);
        try {
            const data = await fetchSummerDay();

            const nowApproved = new Set(
                (data.tasks ?? [])
                    .filter((task) => task.progress.last_status === 'approved')
                    .map((task) => task.id),
            );
            const seen = approvedIds.current;
            if (seen) {
                const fresh = [...nowApproved].find((id) => !seen.has(id));
                if (fresh) {
                    setCelebratingId(fresh);
                    if (celebrateTimer.current) clearTimeout(celebrateTimer.current);
                    celebrateTimer.current = setTimeout(() => setCelebratingId(null), 1100);
                }
            }
            approvedIds.current = nowApproved;

            setState(data);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    // Ranks are a second, non-blocking read: the hero card renders its totals
    // immediately and the "rank n of m" lines fill in when the board answers.
    // A failure here is silent — an absent rank is better than a wrong one.
    const loadRanks = useCallback(async (mode: 'solo' | 'squad' | undefined) => {
        try {
            const [week, season] = await Promise.all([
                fetchLeaderboard('week'),
                fetchLeaderboard('season'),
            ]);
            const pick = (res: typeof week): RankInfo | null => {
                const sliceOf = mode === 'squad' ? res.squads : res.solo;
                return sliceOf?.you ? { rank: sliceOf.you.rank, total: sliceOf.total ?? null } : null;
            };
            setRanks({ week: pick(week), season: pick(season) });
        } catch {
            setRanks({ week: null, season: null });
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            if (isSummerChallengeEnabled()) void load();
        }, [load]),
    );

    const joinedMode = state?.joined ? state.mode : undefined;
    useEffect(() => {
        if (!isSummerChallengeEnabled() || !joinedMode) return;
        void loadRanks(joinedMode);
    }, [joinedMode, loadRanks, state?.points_week]);

    useEffect(() => () => {
        if (celebrateTimer.current) clearTimeout(celebrateTimer.current);
    }, []);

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
                <View style={styles.shellPad}>
                    <Header onBack={() => safeGoBack()} title={t('Summer Challenge')} />
                </View>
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
                        ranks={ranks}
                        claimingId={claimingId}
                        claimNote={claimNote}
                        celebratingId={celebratingId}
                        onBack={() => safeGoBack()}
                        onTaskPress={onTaskPress}
                        onLeaderboard={() => router.push('/summer/leaderboard')}
                        onSquad={() => router.push('/summer/squad')}
                    />
                ) : (
                    <Landing
                        state={state}
                        loading={loading}
                        onBack={() => safeGoBack()}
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
    state, ranks, claimingId, claimNote, celebratingId, onBack, onTaskPress, onLeaderboard, onSquad,
}: {
    state: SummerDayResponse;
    ranks: { week: RankInfo | null; season: RankInfo | null };
    claimingId: string | null;
    claimNote: string | null;
    celebratingId: string | null;
    onBack: () => void;
    onTaskPress: (task: SummerTask) => void;
    onLeaderboard: () => void;
    onSquad: () => void;
}) {
    const day = state.day!;
    const tasks = state.tasks ?? [];
    const doneCount = tasks.filter((task) => task.progress.last_status === 'approved').length;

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

    const daysLeft = useMemo(() => seasonDaysLeft(state.season_end), [state.season_end]);

    return (
        <View style={styles.fill}>
            <View style={styles.hubHeader}>
                <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                    <Text style={styles.backGlyph}>‹</Text>
                </Pressable>
                <View style={styles.hubHeaderBody}>
                    <Text style={styles.hubTitle}>{t('Summer Challenge')}</Text>
                    <View style={styles.hubMetaRow}>
                        {state.week_no ? (
                            <>
                                <Text style={styles.hubWeek}>
                                    {t('WEEK')} {state.week_no}
                                </Text>
                                {state.weeks_total ? (
                                    <Text style={styles.hubMeta}>{t('of')} {state.weeks_total}</Text>
                                ) : null}
                            </>
                        ) : null}
                        {state.week_no && daysLeft != null ? <View style={styles.metaDot} /> : null}
                        {daysLeft != null ? (
                            <>
                                <Text style={styles.hubDays}>{daysLeft}</Text>
                                <Text style={styles.hubMeta}>{t('days left')}</Text>
                            </>
                        ) : null}
                    </View>
                </View>
                <View style={styles.sunBadge}><Text style={{ fontSize: 15 }}>☀️</Text></View>
            </View>

            <HeroPoints
                today={state.points_today ?? 0}
                dailyMax={day.daily_max}
                week={state.points_week ?? 0}
                season={state.points_season}
                ranks={ranks}
            />

            <View style={styles.chipRow}>
                <View style={styles.chip}>
                    <View style={styles.liveDot} />
                    <Text style={styles.chipText}>{t('Resets in')}</Text>
                    <Text style={styles.chipValue}>{resetLabel}</Text>
                </View>
                <View style={[styles.chip, styles.chipAcc]}>
                    {day.free_day ? (
                        <Text style={styles.chipAccText}>{t('Free day — no-spend challenges')}</Text>
                    ) : (
                        <>
                            <BudgetRoll
                                key={day.day_key}
                                formatted={formatBudgetMinor(day.budget_minor)}
                                revealKey={day.day_key}
                                style={styles.chipAccValue}
                            />
                            <Text style={styles.chipAccText}>{t('budget')}</Text>
                        </>
                    )}
                </View>
            </View>

            <View style={styles.sectionHead}>
                <Text style={styles.eyebrow}>{t("Today's challenges")}</Text>
                {tasks.length ? (
                    <Text style={styles.sectionMeta}>{doneCount} {t('of')} {tasks.length} {t('done')}</Text>
                ) : null}
            </View>

            <View style={styles.taskList}>
                {tasks.map((task) => (
                    <TaskRow
                        key={task.id}
                        task={task}
                        busy={claimingId === task.id}
                        celebrating={celebratingId === task.id}
                        onPress={() => onTaskPress(task)}
                    />
                ))}
                {tasks.length === 0 ? (
                    <View style={styles.card}>
                        <Text style={styles.emptyTasks}>{t("Today's challenges are being generated — pull to refresh.")}</Text>
                    </View>
                ) : null}
            </View>

            <View style={[styles.chipRow, styles.chipRowQuiet]}>
                <View style={styles.chip}>
                    <Text style={styles.chipText}>{t('Redos left')}</Text>
                    <Text style={styles.chipValue}>{day.redos_left}</Text>
                </View>
                <Pressable onPress={onLeaderboard} style={styles.chip}>
                    <Text style={styles.chipGlyph}>🏆</Text>
                    <Text style={styles.chipText}>{t('Leaderboard')}</Text>
                </Pressable>
                <Pressable onPress={onSquad} style={styles.chip}>
                    <Text style={styles.chipGlyph}>👥</Text>
                    <Text style={styles.chipText}>{t('Squad')}</Text>
                </Pressable>
            </View>

            {state.referral ? (
                <Pressable onPress={() => void shareSummerInvite()} style={styles.referralRow}>
                    <Text style={{ fontSize: 15 }}>🎁</Text>
                    <Text style={styles.referralText}>
                        {t('Invite a friend')} · <Text style={styles.referralPts}>+{state.referral.points_each}</Text> {t('pts each')}
                    </Text>
                    <View style={styles.chipGold}>
                        <Text style={styles.chipGoldText}>
                            {state.referral.week_earned}/{state.referral.week_cap} {t('this wk')}
                        </Text>
                    </View>
                </Pressable>
            ) : null}

            {claimNote ? <Text style={styles.claimNote}>{claimNote}</Text> : null}

            <Text style={styles.legalMetaHub}>{t('18+ · UK · Skill-based competition · T&Cs apply')}</Text>
        </View>
    );
}

/**
 * Hero points card: today's ring beside this week's and the season's totals.
 *
 * `season` is optional — a summer-day that predates the card returns no season
 * total, and the card drops that column rather than showing a confident 0.
 */
function HeroPoints({
    today, dailyMax, week, season, ranks,
}: {
    today: number;
    dailyMax: number;
    week: number;
    season: number | undefined;
    ranks: { week: RankInfo | null; season: RankInfo | null };
}) {
    const weekDisplay = useCountUp(week);
    const seasonDisplay = useCountUp(season ?? 0);
    const fmt = (n: number) => n.toLocaleString('en-GB');

    const rankLabel = (info: RankInfo | null) => {
        if (!info) return null;
        return info.total != null
            ? `${t('rank')} ${info.rank} ${t('of')} ${fmt(info.total)}`
            : `${t('rank')} ${info.rank}`;
    };

    return (
        <View style={styles.hero}>
            <SummerPointsRing points={today} max={dailyMax} label={t('TODAY')} />
            <View style={styles.heroStats}>
                <View style={styles.heroStat}>
                    <Text style={styles.heroLabel}>{t('This week')}</Text>
                    <Text style={styles.heroWeekValue}>{fmt(weekDisplay)}</Text>
                    {rankLabel(ranks.week) ? <Text style={styles.heroRank}>{rankLabel(ranks.week)}</Text> : null}
                </View>
                {season != null ? (
                    <>
                        <View style={styles.heroDivider} />
                        <View style={styles.heroStat}>
                            <Text style={styles.heroLabel}>{t('Season')}</Text>
                            <Text style={styles.heroSeasonValue}>{fmt(seasonDisplay)}</Text>
                            {rankLabel(ranks.season) ? <Text style={styles.heroRank}>{rankLabel(ranks.season)}</Text> : null}
                        </View>
                    </>
                ) : null}
            </View>
        </View>
    );
}

function TaskRow({
    task, busy, celebrating, onPress,
}: {
    task: SummerTask;
    busy: boolean;
    celebrating: boolean;
    onPress: () => void;
}) {
    const done = task.progress.last_status === 'approved';
    const flagged = task.progress.last_status === 'flagged';
    const reduceMotion = useReducedMotion();

    // The gold→emerald score flip that lands with the burst.
    const flip = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (!celebrating || reduceMotion) return;
        flip.setValue(0);
        const anim = Animated.timing(flip, {
            toValue: 1,
            duration: 600,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [celebrating, reduceMotion, flip]);

    const flipStyle = {
        transform: [
            { perspective: 400 },
            { rotateX: flip.interpolate({ inputRange: [0, 0.45, 1], outputRange: ['0deg', '90deg', '0deg'] }) },
            { scale: flip.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.25, 1] }) },
        ],
    };

    return (
        <Pressable
            onPress={onPress}
            disabled={busy || done}
            style={[styles.taskRow, done && styles.taskDone]}
            accessibilityRole="button"
            accessibilityLabel={`${task.title}, ${done ? t('done') : `${task.max_points} ${t('pts')}`}`}
        >
            <View style={styles.taskEmoji}><Text style={{ fontSize: 17 }}>{task.emoji}</Text></View>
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

            {busy ? (
                <Text style={styles.taskPts}>…</Text>
            ) : done ? (
                <View style={styles.taskDoneGroup}>
                    <Animated.Text style={[styles.taskScore, flipStyle]}>
                        {task.progress.best_points}/{task.max_points}
                    </Animated.Text>
                    <View style={styles.tick}><Text style={styles.tickGlyph}>✓</Text></View>
                </View>
            ) : (
                <Text style={styles.taskPts}>{task.max_points}</Text>
            )}

            <TaskBurst active={celebrating} reduceMotion={reduceMotion} />
        </Pressable>
    );
}

// ── Styles (design palette == constants/designTokens) ───────────────────────

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 30 },
    fill: { flex: 1 },
    shellPad: { paddingHorizontal: 18 },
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

    // Hub header — title stacked over the season position, sun badge trailing.
    hubHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, marginBottom: 16 },
    hubHeaderBody: { flex: 1, minWidth: 0 },
    hubTitle: { color: text.primary, fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
    hubMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    hubWeek: { color: accent.light, fontFamily: moneyFont, fontSize: 10 },
    hubDays: { color: text.muted, fontFamily: moneyFont, fontSize: 10 },
    hubMeta: { color: text.weekday, fontSize: 10 },
    metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: text.dayMuted },
    sunBadge: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },

    // Hero points card.
    hero: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, padding: 16,
        flexDirection: 'row', alignItems: 'center', gap: 14,
        shadowColor: accent.base, shadowOpacity: 0.4, shadowRadius: 22, shadowOffset: { width: 0, height: 14 },
        elevation: 4,
    },
    heroStats: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 13 },
    heroStat: { flex: 1, minWidth: 0 },
    heroDivider: { width: 1, backgroundColor: border.hairline },
    heroLabel: {
        color: text.weekday, fontSize: 8.5, fontWeight: '700',
        letterSpacing: 0.95, textTransform: 'uppercase',
    },
    heroWeekValue: { color: text.secondary, fontFamily: moneyFont, fontSize: 19, marginTop: 8 },
    heroSeasonValue: { color: text.primary, fontFamily: moneyFont, fontSize: 26, marginTop: 5 },
    heroRank: { color: text.muted, fontSize: 9, marginTop: 5 },

    // Chips — the design's only secondary affordance. Never buttons.
    chipRow: { flexDirection: 'row', gap: 6, marginTop: 12, flexWrap: 'wrap' },
    chipRowQuiet: { marginTop: 14 },
    chip: {
        flexDirection: 'row', alignItems: 'center', gap: 5,
        borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6,
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline,
    },
    chipAcc: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    chipText: { color: text.secondary, fontSize: 11, fontWeight: '600' },
    chipValue: { color: text.primary, fontFamily: moneyFont, fontSize: 11 },
    chipAccText: { color: accent.light, fontSize: 11, fontWeight: '600' },
    chipAccValue: { color: accent.light, fontFamily: moneyFont, fontSize: 11 },
    chipGlyph: { fontSize: 10 },
    liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: accent.light },
    chipGold: {
        borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5,
        backgroundColor: 'rgba(251,191,36,0.10)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.25)',
    },
    chipGoldText: { color: mark.goal, fontFamily: moneyFont, fontSize: 10 },

    sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 20, marginBottom: 9, paddingHorizontal: 2 },
    eyebrow: {
        color: text.weekday, fontSize: 9, fontWeight: '700',
        letterSpacing: 1.08, textTransform: 'uppercase',
    },
    sectionMeta: { color: text.weekday, fontSize: 9.5 },

    // One card per task, not one card with dividers — the design gives each
    // challenge its own tappable surface.
    taskList: { gap: 8 },
    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2,
    },
    taskRow: {
        position: 'relative',
        flexDirection: 'row', alignItems: 'center', gap: 12,
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingVertical: 12, paddingHorizontal: 14,
    },
    taskDone: { opacity: 0.66 },
    taskEmoji: {
        width: 38, height: 38, borderRadius: 12, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    taskBody: { flex: 1, minWidth: 0 },
    taskTitle: { color: text.primary, fontSize: 13, fontWeight: '600', lineHeight: 17 },
    taskSub: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5 },
    dots: { flexDirection: 'row', gap: 3 },
    dot: { width: 4.5, height: 4.5, borderRadius: 3, backgroundColor: text.dayMuted },
    dotOn: { backgroundColor: mark.goal },
    taskMeta: { color: text.weekday, fontSize: 10 },
    flaggedMeta: { color: mark.subscription, fontSize: 10, fontWeight: '600' },
    taskPts: { color: mark.goal, fontFamily: moneyFont, fontSize: 13 },
    taskDoneGroup: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    taskScore: { color: accent.light, fontFamily: moneyFont, fontSize: 12.5 },
    tick: {
        width: 17, height: 17, borderRadius: 9, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    tickGlyph: { color: accent.onAccent, fontSize: 9, fontWeight: '700' },
    emptyTasks: { color: text.secondary, fontSize: 12, padding: 16, textAlign: 'center' },

    referralRow: {
        flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 9,
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingVertical: 11, paddingHorizontal: 13,
    },
    referralText: { flex: 1, color: text.secondary, fontSize: 11.5, minWidth: 0, lineHeight: 16 },
    referralPts: { color: text.primary, fontFamily: moneyFont, fontSize: 11.5 },

    claimNote: { color: accent.light, fontSize: 12, textAlign: 'center', marginTop: 10 },
    legalMetaHub: { color: text.weekday, fontSize: 9.5, textAlign: 'center', marginTop: 16, lineHeight: 13 },

    // Landing.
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

    errorBox: {
        marginTop: 12, borderRadius: radius.control, padding: 12,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
    },
    errorText: { color: '#ef4444', fontSize: 12 },
});


export default function SummerHubScreen() {
    if (!isFeatureAvailable('summerChallenge')) return <FeatureUnavailable />;
    return <SummerHubScreenInner />;
}
