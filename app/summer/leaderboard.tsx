// app/summer/leaderboard.tsx
//
// Leaderboard, per the "Summer Challenge Screens" design (claude.ai/design
// project afccff86, screens 1b–1f): a podium for the top three, roomier ranked
// rows for 4–20, and the caller's own row pinned to the bottom of the scroll
// when they sit outside the top list. Two segmented controls switch solo ↔
// squads and this week ↔ season.
//
// Rows carry rank, name and points and nothing else — no avatars, movement
// arrows or streaks — because summer-leaderboard returns nothing else, and a
// board that invents motion it cannot measure is a board that lies. All numbers
// come from the function; the client never aggregates the ledger.

import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';

import { Pressable } from '../../components/Pressable';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { accent, border, mark, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';
import {
    fetchLeaderboard,
    formatShortDate,
    formatWeekRange,
    type BoardRow,
    type BoardSlice,
    type LeaderboardResponse,
    type WeekWinner,
} from '../../lib/summerChallenge';

const t = translateUiString;

/** Bronze — the only place in the app that needs a third medal colour. */
const BRONZE = '#d99760';
const SILVER = '#cbd5e1';

function SummerLeaderboardScreenInner() {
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

    const caption = useMemo(() => {
        if (!data) return '';
        if (scope === 'season') {
            return data.week_no && data.weeks_total
                ? `${t('Season to date')} · ${t('weeks')} 1–${data.week_no} ${t('of')} ${data.weeks_total}`
                : t('Season to date');
        }
        const range = data.week_key ? formatWeekRange(data.week_key) : '';
        return data.week_no ? `${t('Week')} ${data.week_no} · ${range}` : range;
    }, [data, scope]);

    if (!isSummerChallengeEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <Header caption="" onBack={() => safeGoBack('/summer')} />
                <View style={styles.centerFill}><Text style={styles.subText}>{t('Coming soon.')}</Text></View>
            </SafeAreaView>
        );
    }

    const slice: BoardSlice | null = data ? (board === 'solo' ? data.solo : data.squads) : null;
    const inactive = !!data && !data.active;
    const isEmpty = !loading && !inactive && !!slice && slice.top.length === 0;
    const podium = slice ? slice.top.slice(0, 3) : [];
    const rows = slice ? slice.top.slice(3) : [];
    const youOutsideTop = !!slice?.you && !slice.top.some((r) => r.is_you);

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                stickyHeaderIndices={[2]}
                showsVerticalScrollIndicator={false}
            >
                <Header caption={caption} onBack={() => safeGoBack('/summer')} />

                <View style={styles.prizeStrip}>
                    <Text style={styles.prizeAmt}>£25</Text>
                    <Text style={styles.prizeLbl}>{t('solo')}</Text>
                    <View style={styles.stripDot} />
                    <Text style={styles.prizeAmt}>£50</Text>
                    <Text style={styles.prizeLbl}>{t('squad')}</Text>
                    <View style={styles.stripDot} />
                    <Text style={styles.prizeAmt}>£100</Text>
                    <Text style={styles.prizeLbl}>{t('grand prize')}</Text>
                </View>

                <View style={styles.controls}>
                    <Segmented
                        options={[
                            { key: 'solo', label: t('Solo') },
                            { key: 'squads', label: t('Squads') },
                        ]}
                        value={board}
                        onChange={(v) => setBoard(v as 'solo' | 'squads')}
                        variant="board"
                    />
                    <Segmented
                        options={[
                            { key: 'week', label: t('This Week') },
                            { key: 'season', label: t('Season') },
                        ]}
                        value={scope}
                        onChange={(v) => setScope(v as 'week' | 'season')}
                        variant="scope"
                    />
                </View>

                {loading ? (
                    <BoardSkeleton />
                ) : inactive ? (
                    <Text style={styles.subText}>{t('The challenge is not running right now.')}</Text>
                ) : isEmpty ? (
                    <EmptyBoard onGo={() => router.push('/summer')} />
                ) : slice ? (
                    <>
                        {scope === 'season' && data?.winners?.length ? (
                            <PastWinners winners={data.winners} board={board} currentWeek={data.week_no} />
                        ) : null}

                        <Podium entries={podium} />

                        {/* A board that is only a podium has no rank range to
                            label — "Ranks 4 – 4" is worse than no heading. */}
                        {rows.length > 0 ? (
                            <View style={styles.sectionHead}>
                                <Text style={styles.eyebrow}>
                                    {t('Ranks')} 4 – {slice.top.length}
                                </Text>
                                <Text style={styles.sectionMeta}>{t('Top 20 only')}</Text>
                            </View>
                        ) : null}

                        <View style={styles.rowsCard}>
                            {rows.map((row, i) => (
                                <BoardRowView key={`${row.rank}-${row.name}`} row={row} index={i} first={i === 0} />
                            ))}
                            {rows.length === 0 ? (
                                <Text style={styles.emptyRows}>{t('Only the podium so far — plenty of room below.')}</Text>
                            ) : null}
                        </View>

                        {youOutsideTop && slice.you ? (
                            <View style={styles.youPinned}>
                                <Text style={styles.youRank}>{slice.you.rank}</Text>
                                <View style={styles.youNameWrap}>
                                    <Text style={styles.youName} numberOfLines={1}>{slice.you.name}</Text>
                                    <Text style={styles.youTag}>{t('you')}</Text>
                                </View>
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

function Header({ caption, onBack }: { caption: string; onBack: () => void }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
            <View style={styles.headerBody}>
                <Text style={styles.headerTitle}>{t('Leaderboard')}</Text>
                {caption ? <Text style={styles.headerCaption} numberOfLines={1}>{caption}</Text> : null}
            </View>
            <View style={{ width: 34 }} />
        </View>
    );
}

/**
 * Two-option segmented control with a pill that slides between halves.
 *
 * The pill is positioned from a measured track width rather than a percentage
 * transform — RN does not resolve percentage translateX consistently across
 * Fabric and the old renderer, and a pill that lands a pixel off reads as a
 * rendering bug rather than a control.
 */
function Segmented({
    options, value, onChange, variant,
}: {
    options: { key: string; label: string }[];
    value: string;
    onChange: (key: string) => void;
    variant: 'board' | 'scope';
}) {
    const [trackWidth, setTrackWidth] = useState(0);
    const reduceMotion = useReducedMotion();
    const index = Math.max(0, options.findIndex((o) => o.key === value));
    const offset = useRef(new Animated.Value(0)).current;
    const half = trackWidth > 0 ? (trackWidth - 6) / options.length : 0;

    useEffect(() => {
        const to = half * index;
        if (reduceMotion || half === 0) {
            offset.setValue(to);
            return;
        }
        const anim = Animated.timing(offset, {
            toValue: to,
            duration: 280,
            easing: Easing.bezier(0.22, 1, 0.36, 1),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [half, index, offset, reduceMotion]);

    const isScope = variant === 'scope';

    return (
        <View
            style={[styles.segTrack, isScope && styles.segTrackScope]}
            onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        >
            {half > 0 ? (
                <Animated.View
                    style={[
                        styles.segPill,
                        isScope ? styles.segPillScope : styles.segPillBoard,
                        { width: half, transform: [{ translateX: offset }] },
                    ]}
                />
            ) : null}
            {options.map((o) => {
                const on = o.key === value;
                return (
                    <Pressable
                        key={o.key}
                        onPress={() => onChange(o.key)}
                        style={[styles.segItem, isScope && styles.segItemScope]}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                    >
                        <Text
                            style={[
                                isScope ? styles.segLabelScope : styles.segLabel,
                                on && (isScope ? styles.segLabelScopeOn : styles.segLabelOn),
                            ]}
                        >
                            {o.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

// ── Podium ─────────────────────────────────────────────────────────────────

/** 3rd, then 2nd, then 1st — the order the design's plinths rise in. */
const PODIUM_DELAYS = [180, 90, 0];
const PODIUM_MS = 500;
/** y2 > 1 — the plinth overshoots its resting place, then settles. */
const PODIUM_EASING = Easing.bezier(0.2, 1.25, 0.4, 1);
/** Rows start rising while the last plinth is still travelling. */
const ROWS_START_MS = 200;
const ROW_STEP_MS = 35;

function Podium({ entries }: { entries: BoardRow[] }) {
    if (entries.length === 0) return null;
    // Rendered 2 · 1 · 3 so the winner stands in the middle.
    const order: (BoardRow | undefined)[] = [entries[1], entries[0], entries[2]];
    return (
        <View style={styles.podium}>
            {order.map((entry, i) => {
                const place = i === 1 ? 1 : i === 0 ? 2 : 3;
                return (
                    <Plinth key={place} entry={entry} place={place} delay={PODIUM_DELAYS[place - 1]} />
                );
            })}
        </View>
    );
}

function Plinth({ entry, place, delay }: { entry: BoardRow | undefined; place: 1 | 2 | 3; delay: number }) {
    const rise = useRise(delay, 26, PODIUM_MS, PODIUM_EASING);
    const bloom = useGoldPulse(place === 1);
    if (!entry) return <View style={styles.plinthCol} />;

    const colour = place === 1 ? mark.goal : place === 2 ? SILVER : BRONZE;
    const avatarStyle = place === 1 ? styles.avatarFirst : styles.avatar;

    return (
        <Animated.View style={[styles.plinthCol, rise]}>
            {place === 1 ? <Text style={styles.crown}>👑</Text> : null}
            <View style={avatarStyle}>
                <Text style={place === 1 ? styles.avatarGlyphFirst : styles.avatarGlyph}>
                    {initialOf(entry.name)}
                </Text>
            </View>
            <Text style={place === 1 ? styles.plinthNameFirst : styles.plinthName} numberOfLines={1}>
                {entry.name}
            </Text>
            <Text style={[place === 1 ? styles.plinthPtsFirst : styles.plinthPts, { color: colour }]}>
                {entry.points}
            </Text>
            <View style={styles.pedestalWrap}>
                {place === 1 ? (
                    <Animated.View testID="podium-gold-bloom" style={[styles.goldBloom, { opacity: bloom }]} pointerEvents="none">
                        <LinearGradient
                            colors={['rgba(251,191,36,0)', 'rgba(251,191,36,0.45)']}
                            style={StyleSheet.absoluteFill}
                        />
                    </Animated.View>
                ) : null}
                <View
                    style={[
                        styles.pedestal,
                        place === 1 ? styles.pedestalFirst : place === 2 ? styles.pedestalSecond : styles.pedestalThird,
                    ]}
                >
                    <Text style={[styles.pedestalNum, { color: colour, fontSize: place === 1 ? 23 : place === 2 ? 19 : 18 }]}>
                        {place}
                    </Text>
                </View>
            </View>
        </Animated.View>
    );
}

/** First letter of a display name, tolerating an "@handle" prefix. */
function initialOf(name: string): string {
    const stripped = name.replace(/^@/, '').trim();
    return (stripped.charAt(0) || '?').toUpperCase();
}

// ── Rows ───────────────────────────────────────────────────────────────────

function BoardRowView({ row, index, first }: { row: BoardRow; index: number; first: boolean }) {
    // Ranks 4–20 fade and rise 7px, 35ms apart, under the settling podium.
    const rise = useRise(ROWS_START_MS + index * ROW_STEP_MS, 7);
    return (
        <Animated.View style={[styles.row, !first && styles.rowBorder, row.is_you && styles.rowYou, rise]}>
            <Text style={[styles.rowRank, row.is_you && styles.rowRankYou]}>{row.rank}</Text>
            {row.is_you ? (
                <View style={styles.youNameWrap}>
                    <Text style={styles.rowNameYou} numberOfLines={1}>{row.name}</Text>
                    <Text style={styles.youTag}>{t('you')}</Text>
                </View>
            ) : (
                <Text style={styles.rowName} numberOfLines={1}>{row.name}</Text>
            )}
            <Text style={[styles.rowPts, row.is_you && styles.rowPtsYou]}>{row.points}</Text>
        </Animated.View>
    );
}

/**
 * Fade + rise entrance, skipped entirely under Reduce Motion.
 *
 * The podium uses an overshooting curve (y2 > 1), so `progress` runs past 1 and
 * the plinth rises a little above its resting place before settling — that is
 * the "spring" the design asks for. Opacity is clamped so the overshoot only
 * shows in the movement, never as a brightness blip.
 */
function useRise(delay: number, distance = 26, duration = 340, easing = Easing.bezier(0.22, 1, 0.36, 1)) {
    const reduceMotion = useReducedMotion();
    const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

    useEffect(() => {
        if (reduceMotion) {
            progress.setValue(1);
            return;
        }
        progress.setValue(0);
        const anim = Animated.timing(progress, {
            toValue: 1,
            duration,
            delay,
            easing,
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [delay, duration, easing, progress, reduceMotion]);

    return {
        opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
    };
}

/**
 * The single gold bloom that breathes off the winner's plinth as it lands.
 *
 * The design draws this as an upward box-shadow, which React Native cannot
 * animate (shadowOpacity is outside the native driver's allowlist and Android
 * has no equivalent at all), so it is a gradient band above the plinth whose
 * opacity is animated instead — same read, one native-driven property.
 */
function useGoldPulse(enabled: boolean) {
    const reduceMotion = useReducedMotion();
    const progress = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!enabled || reduceMotion) return;
        progress.setValue(0);
        const anim = Animated.timing(progress, {
            toValue: 1,
            duration: 1600,
            delay: 550, // lands just after the winner's plinth settles
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [enabled, progress, reduceMotion]);

    // Up at 45%, back to nothing by the end — one breath, never a loop.
    return progress.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 1, 0] });
}

// ── Past winners (season scope only) ───────────────────────────────────────

function PastWinners({
    winners, board, currentWeek,
}: {
    winners: WeekWinner[];
    board: 'solo' | 'squads';
    currentWeek: number | undefined;
}) {
    const paidCount = winners.filter((w) => w.paid_at).length;
    return (
        <View style={styles.winnersBlock}>
            <View style={styles.sectionHead}>
                <Text style={styles.eyebrow}>{t('Past winners')}</Text>
                <Text style={styles.sectionMeta}>{paidCount} {t('weeks paid')}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.winnersStrip}>
                {winners.map((w) => {
                    const entry = board === 'squads' ? w.squad : w.solo;
                    return (
                        <View key={w.week_key} style={styles.winnerCard}>
                            <Text style={styles.winnerWeek}>{t('WEEK')} {w.week_no}</Text>
                            <Text style={styles.winnerName} numberOfLines={1}>
                                {entry?.name ?? t('No winner')}
                            </Text>
                            <View style={styles.winnerPtsRow}>
                                <Text style={styles.winnerPts}>{entry ? entry.points : '—'}</Text>
                                {entry ? <Text style={styles.winnerPtsLbl}>{t('pts')}</Text> : null}
                            </View>
                            <Text style={styles.winnerFoot}>
                                {w.paid_at
                                    ? `${board === 'squads' ? '£50' : '£25'} ${t('paid')} · ${formatShortDate(w.paid_at)}`
                                    : t('Awaiting audit')}
                            </Text>
                        </View>
                    );
                })}
                {currentWeek ? (
                    <View style={styles.winnerCardOpen}>
                        <Text style={styles.winnerWeekOpen}>{t('WEEK')} {currentWeek}</Text>
                        <Text style={styles.winnerNameOpen}>{t('In progress')}</Text>
                        <View style={styles.winnerPtsRow}>
                            <Text style={styles.winnerPtsOpen}>—</Text>
                        </View>
                        <Text style={styles.winnerFoot}>{t('Closes Sun 23:59')}</Text>
                    </View>
                ) : null}
            </ScrollView>
        </View>
    );
}

// ── Loading + empty ────────────────────────────────────────────────────────

const SKELETON_ROW_WIDTHS = ['62%', '48%', '70%', '55%', '44%', '66%', '52%', '58%'];
const SK_FILL = { backgroundColor: 'rgba(148,163,184,0.16)' };
const SK_DIM = { backgroundColor: 'rgba(148,163,184,0.09)' };

function BoardSkeleton() {
    const plinth = (avatar: number, height: number) => (
        <View style={styles.plinthCol}>
            <Skeleton width={avatar} height={avatar} radius={avatar / 2} style={SK_FILL} />
            <Skeleton width={52} height={10} radius={5} style={[SK_DIM, styles.skGap]} />
            <Skeleton width={34} height={10} radius={5} style={[SK_FILL, styles.skGap]} />
            <View style={[styles.pedestal, styles.pedestalSkeleton, { height }]} />
        </View>
    );

    return (
        <View accessibilityLabel={t('Loading…')}>
            <View style={styles.podium}>
                {plinth(46, 58)}
                {plinth(56, 82)}
                {plinth(46, 44)}
            </View>
            <View style={styles.rowsCard}>
                {SKELETON_ROW_WIDTHS.map((w, i) => (
                    <View key={i} style={[styles.row, i > 0 && styles.rowBorder]}>
                        <Skeleton width={18} height={10} radius={5} style={SK_DIM} />
                        <View style={styles.skRowBody}>
                            <Skeleton width={w} height={10} radius={5} style={SK_FILL} />
                        </View>
                        <Skeleton width={34} height={10} radius={5} style={SK_DIM} />
                    </View>
                ))}
            </View>
        </View>
    );
}

function EmptyBoard({ onGo }: { onGo: () => void }) {
    return (
        <View style={styles.empty}>
            <View style={styles.emptyBadge}><Text style={{ fontSize: 26 }}>☀️</Text></View>
            <Text style={styles.emptyTitle}>{t('No scores yet this week — be the first')}</Text>
            <Text style={styles.emptyBody}>{t('The board fills as people submit proof.')}</Text>
            <Pressable onPress={onGo} style={styles.emptyBtn}>
                <Text style={styles.emptyBtnLabel}>{t("Go to today's challenges")}</Text>
            </Pressable>
        </View>
    );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { paddingHorizontal: 18, paddingBottom: 34 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    subText: { color: text.secondary, fontSize: 13, textAlign: 'center', marginTop: 24 },
    errorText: { color: '#ef4444', fontSize: 12, textAlign: 'center', marginTop: 12 },

    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10, paddingBottom: 10 },
    headerBody: { flex: 1, minWidth: 0, alignItems: 'center' },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },
    headerCaption: { color: text.weekday, fontSize: 10, marginTop: 2 },

    prizeStrip: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 7, paddingBottom: 12, flexWrap: 'wrap',
    },
    prizeAmt: { color: mark.goal, fontFamily: moneyFont, fontSize: 10 },
    prizeLbl: { color: text.weekday, fontSize: 10 },
    stripDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: text.dayMuted },

    // Sticky: the controls must stay reachable while the board scrolls, and
    // need an opaque backdrop or rows show through them.
    controls: { backgroundColor: surface.screen, paddingBottom: 12 },
    segTrack: {
        position: 'relative', flexDirection: 'row',
        backgroundColor: surface.subtle, borderRadius: 12, padding: 3,
    },
    segTrackScope: {
        marginTop: 7, borderRadius: 999, width: 210,
        backgroundColor: 'rgba(148,163,184,0.05)',
    },
    segPill: { position: 'absolute', left: 3, top: 3, bottom: 3 },
    segPillBoard: {
        borderRadius: 9, backgroundColor: surface.card,
        borderWidth: 1, borderColor: border.hairline,
    },
    segPillScope: {
        borderRadius: 999, backgroundColor: accent.washStrong,
        borderWidth: 1, borderColor: border.accentStrong,
    },
    segItem: { flex: 1, paddingVertical: 9, alignItems: 'center' },
    segItemScope: { paddingVertical: 6 },
    segLabel: { color: text.weekday, fontSize: 12.5, fontWeight: '600' },
    segLabelOn: { color: text.primary },
    segLabelScope: { color: text.secondary, fontSize: 11, fontWeight: '600' },
    segLabelScopeOn: { color: accent.light },

    podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 14, paddingBottom: 18 },
    plinthCol: { flex: 1, alignItems: 'center', gap: 7 },
    crown: { fontSize: 13, marginBottom: -2 },
    avatar: {
        width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(16,185,129,0.10)',
        borderWidth: 1, borderColor: 'rgba(16,185,129,0.22)',
        alignItems: 'center', justifyContent: 'center',
    },
    avatarFirst: {
        width: 56, height: 56, borderRadius: 28, backgroundColor: accent.todayFill,
        borderWidth: 1, borderColor: 'rgba(16,185,129,0.30)',
        alignItems: 'center', justifyContent: 'center',
    },
    avatarGlyph: { color: accent.light, fontSize: 17, fontWeight: '700' },
    avatarGlyphFirst: { color: accent.light, fontSize: 21, fontWeight: '700' },
    plinthName: { color: text.primary, fontSize: 11.5, fontWeight: '600', maxWidth: '100%' },
    plinthNameFirst: { color: text.primary, fontSize: 12, fontWeight: '700', maxWidth: '100%' },
    plinthPts: { fontFamily: moneyFont, fontSize: 13 },
    plinthPtsFirst: { fontFamily: moneyFont, fontSize: 15 },
    pedestalWrap: { width: '100%' },
    // Sits directly on top of the plinth and bleeds upward, like the design's
    // negative-offset box-shadow.
    goldBloom: { position: 'absolute', left: 0, right: 0, bottom: '100%', height: 46 },
    pedestal: {
        width: '100%', borderTopLeftRadius: 14, borderTopRightRadius: 14,
        alignItems: 'center', borderTopWidth: 1,
    },
    pedestalFirst: {
        height: 82, paddingTop: 12,
        backgroundColor: 'rgba(251,191,36,0.14)', borderTopColor: 'rgba(251,191,36,0.38)',
    },
    pedestalSecond: {
        height: 58, paddingTop: 10,
        backgroundColor: 'rgba(203,213,225,0.10)', borderTopColor: 'rgba(203,213,225,0.26)',
    },
    pedestalThird: {
        height: 44, paddingTop: 9,
        backgroundColor: 'rgba(217,151,96,0.11)', borderTopColor: 'rgba(217,151,96,0.30)',
    },
    pedestalSkeleton: { backgroundColor: 'rgba(148,163,184,0.06)', borderTopColor: border.hairline },
    pedestalNum: { fontFamily: moneyFont },

    sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 2, paddingBottom: 8 },
    eyebrow: { color: text.weekday, fontSize: 9, fontWeight: '700', letterSpacing: 1.08, textTransform: 'uppercase' },
    sectionMeta: { color: text.weekday, fontSize: 9.5 },

    rowsCard: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, overflow: 'hidden',
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 15 },
    rowBorder: { borderTopWidth: 1, borderTopColor: border.divider },
    rowYou: { backgroundColor: 'rgba(16,185,129,0.09)' },
    rowRank: { width: 24, color: text.weekday, fontFamily: moneyFont, fontSize: 11.5 },
    rowRankYou: { color: accent.light },
    rowName: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13, fontWeight: '600' },
    rowNameYou: { color: accent.light, fontSize: 13, fontWeight: '700', flexShrink: 1 },
    rowPts: { color: text.primary, fontFamily: moneyFont, fontSize: 12.5 },
    rowPtsYou: { color: accent.light },
    emptyRows: { color: text.secondary, fontSize: 12, padding: 16, textAlign: 'center' },
    skRowBody: { flex: 1, minWidth: 0 },
    skGap: { marginTop: 1 },

    youNameWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
    youTag: {
        color: 'rgba(52,211,153,0.65)', fontSize: 9.5, fontWeight: '600',
        letterSpacing: 0.76, textTransform: 'uppercase',
    },
    youPinned: {
        flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10,
        backgroundColor: 'rgba(16,185,129,0.10)', borderWidth: 1, borderColor: border.accentStrong,
        borderRadius: radius.control + 2, paddingVertical: 13, paddingHorizontal: 15,
    },
    youRank: { color: accent.light, fontFamily: moneyFont, fontSize: 12.5 },
    youName: { color: accent.light, fontSize: 13, fontWeight: '700', flexShrink: 1 },
    youPts: { color: accent.light, fontFamily: moneyFont, fontSize: 12.5 },

    winnersBlock: { paddingBottom: 18 },
    winnersStrip: { gap: 10, paddingBottom: 4, paddingRight: 4 },
    winnerCard: {
        width: 176, borderRadius: radius.control + 2, paddingVertical: 13, paddingHorizontal: 14,
        backgroundColor: 'rgba(251,191,36,0.08)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.32)',
    },
    winnerCardOpen: {
        width: 176, borderRadius: radius.control + 2, paddingVertical: 13, paddingHorizontal: 14,
        borderWidth: 1, borderColor: 'rgba(148,163,184,0.20)', borderStyle: 'dashed',
    },
    winnerWeek: { color: mark.goal, fontFamily: moneyFont, fontSize: 9, letterSpacing: 0.9 },
    winnerWeekOpen: { color: text.weekday, fontFamily: moneyFont, fontSize: 9, letterSpacing: 0.9 },
    winnerName: { color: text.primary, fontSize: 14, fontWeight: '700', marginTop: 9 },
    winnerNameOpen: { color: text.secondary, fontSize: 14, fontWeight: '700', marginTop: 9 },
    winnerPtsRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 6 },
    winnerPts: { color: mark.goal, fontFamily: moneyFont, fontSize: 15 },
    winnerPtsOpen: { color: text.dayMuted, fontFamily: moneyFont, fontSize: 15 },
    winnerPtsLbl: { color: text.secondary, fontSize: 10 },
    winnerFoot: { color: text.weekday, fontSize: 9.5, marginTop: 9 },

    empty: { alignItems: 'center', paddingTop: 70, paddingHorizontal: 24, gap: 10 },
    emptyBadge: {
        width: 64, height: 64, borderRadius: 32, backgroundColor: accent.wash,
        borderWidth: 1, borderColor: 'rgba(16,185,129,0.16)',
        alignItems: 'center', justifyContent: 'center',
    },
    emptyTitle: { color: text.primary, fontSize: 15, fontWeight: '700', textAlign: 'center', lineHeight: 20, marginTop: 4 },
    emptyBody: { color: text.secondary, fontSize: 12, textAlign: 'center', lineHeight: 18, maxWidth: 250 },
    emptyBtn: {
        marginTop: 14, height: 46, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22,
    },
    emptyBtnLabel: { color: accent.onAccent, fontSize: 14, fontWeight: '600' },
});


export default function SummerLeaderboardScreen() {
    if (!isFeatureAvailable('summerChallenge')) return <FeatureUnavailable />;
    return <SummerLeaderboardScreenInner />;
}
