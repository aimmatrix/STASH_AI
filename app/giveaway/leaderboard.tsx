// app/giveaway/leaderboard.tsx
//
// The full MacBook Neo giveaway board (scratchpad neo-design/Leaderboard.dc.html).
// Split out of the hub so the hub can show a top-3 preview and this screen can
// give the podium the room the design asks for.
//
// Flag-gated exactly like the hub: anything under app/ is deep-linkable, so
// flag-off renders a shell rather than the feature. The server's
// giveaway_config.active is still the real gate.
//
// Nothing score-shaped is computed here — every rank and point total is what
// the giveaway edge function returned.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { Pressable } from '../../components/Pressable';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { accent, border, danger, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { Analytics } from '../../lib/analytics';
import { isGiveawayEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    fetchGiveawayLeaderboard,
    fetchGiveawayStatus,
    GIVEAWAY_COLOUR_META,
    type GiveawayColour,
    type GiveawayLeaderboard,
    type GiveawayLeaderboardRow,
    type GiveawayStatus,
} from '../../lib/giveaway';
import { giveawayScheduleLine } from '../../components/giveaway/scheduleLine';
import { safeGoBack } from '../../lib/navigation';

const t = translateUiString;

const GOLD = '#fbbf24';
const SILVER = '#c7ccd6';
const BRONZE = '#d3a26a';

const fmt = (n: number) => n.toLocaleString();

/** Colours arrive from the server; an unknown one must never be an unguarded
 *  index into the display table. */
function colourMeta(colour: GiveawayColour) {
    return GIVEAWAY_COLOUR_META[colour] ?? GIVEAWAY_COLOUR_META.silver;
}

function initialOf(name: string) {
    return (name.trim().charAt(0) || '?').toUpperCase();
}

export default function GiveawayLeaderboardScreen() {
    const [board, setBoard] = useState<GiveawayLeaderboard | null>(null);
    const [status, setStatus] = useState<GiveawayStatus | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const viewedFired = useRef(false);

    const load = useCallback(async (asRefresh = false) => {
        if (asRefresh) setRefreshing(true);
        setErrorMsg(null);
        try {
            const [b, s] = await Promise.all([fetchGiveawayLeaderboard(), fetchGiveawayStatus()]);
            setBoard(b);
            setStatus(s);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        if (isGiveawayEnabled()) void load();
    }, [load]);

    useEffect(() => {
        if (viewedFired.current || loading || !board) return;
        viewedFired.current = true;
        Analytics.giveawayLeaderboardViewed({
            rank: board.you?.rank ?? null,
            participants: board.participants,
        });
    }, [loading, board]);

    if (!isGiveawayEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <View style={styles.shellPad}>
                    <Header onBack={() => safeGoBack('/giveaway')} />
                </View>
                <View style={styles.centerFill}>
                    <Text style={styles.shellEmoji}>💻</Text>
                    <Text style={styles.shellText}>{t('Coming soon.')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    const podium = board ? board.top.slice(0, 3) : [];
    const rows = board ? board.top.slice(3, 20) : [];
    const visible = board ? board.top.slice(0, 20) : [];
    const you = board?.you ?? null;
    const showPinned = !!you && !visible.some((r) => r.is_you);
    const participants = board?.participants ?? status?.participants ?? 0;

    // "2 points behind #6" — only when the rank above is on the board we hold.
    const ahead = you ? board?.top.find((r) => r.rank === you.rank - 1) ?? null : null;
    const pinnedSub = you && ahead
        ? t('{n} points behind {rank}')
            .replace('{n}', fmt(Math.max(0, ahead.points - you.points)))
            .replace('{rank}', `#${ahead.rank}`)
        : t('Keep logging to climb.');

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={text.secondary} />}
                showsVerticalScrollIndicator={false}
            >
                <Header onBack={() => safeGoBack('/giveaway')} />

                {loading && !board ? (
                    <BoardSkeleton />
                ) : board ? (
                    <>
                        <View style={styles.metaRow}>
                            <Text style={styles.metaText}>
                                {t('{n} in the draw').replace('{n}', fmt(participants))}
                            </Text>
                            <View style={styles.metaDot} />
                            {/* Compact: the full line overflowed this single centred row on device. */}
                            <Text style={styles.metaText} numberOfLines={1}>
                                {status ? giveawayScheduleLine(status, new Date(), { compact: true }) : t('Starts 5th September')}
                            </Text>
                        </View>

                        {podium.length > 0 ? <Podium entries={podium} /> : null}

                        {rows.length > 0 ? (
                            <View style={styles.rowsCard}>
                                {rows.map((row, i) => (
                                    <BoardRow key={row.user_id} row={row} last={i === rows.length - 1} />
                                ))}
                            </View>
                        ) : podium.length === 0 ? (
                            <Text style={styles.emptyRows}>{t('No entries yet — be the first.')}</Text>
                        ) : null}
                    </>
                ) : null}

                {errorMsg ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{errorMsg}</Text>
                        <Pressable onPress={() => load()} style={styles.retryBtn} accessibilityRole="button">
                            <Text style={styles.retryLabel}>{t('Retry')}</Text>
                        </Pressable>
                    </View>
                ) : null}
            </ScrollView>

            {/* Pinned outside the ScrollView so the caller's own standing never
                scrolls away — only when they are not already in the rows above. */}
            {showPinned && you ? (
                <View style={styles.pinnedWrap} pointerEvents="none">
                    <View style={styles.pinnedRow} testID="giveaway-you-pinned">
                        <Text style={styles.pinnedRank}>{fmt(you.rank)}</Text>
                        <View style={styles.pinnedAvatar}>
                            <Text style={styles.pinnedAvatarGlyph}>{initialOf(t('You'))}</Text>
                        </View>
                        <View style={styles.pinnedText}>
                            <Text style={styles.pinnedName}>{t('You')}</Text>
                            <Text style={styles.pinnedSub} numberOfLines={1}>{pinnedSub}</Text>
                        </View>
                        {status?.colour ? (
                            <View style={[styles.chip, { backgroundColor: colourMeta(status.colour).hex }]} />
                        ) : null}
                        <Text style={styles.pinnedPts}>{fmt(you.points)}</Text>
                    </View>
                </View>
            ) : null}
        </SafeAreaView>
    );
}

// ── Header ───────────────────────────────────────────────────────────────────

function Header({ onBack }: { onBack: () => void }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Back')}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <Path d="M15 5l-7 7 7 7" stroke={text.secondary} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>{t('Leaderboard')}</Text>
            <View style={styles.headerSpacer} />
        </View>
    );
}

// ── Podium ───────────────────────────────────────────────────────────────────

function Podium({ entries }: { entries: GiveawayLeaderboardRow[] }) {
    // Rendered 2 · 1 · 3 so the winner stands in the middle.
    const order: (GiveawayLeaderboardRow | undefined)[] = [entries[1], entries[0], entries[2]];
    return (
        <View style={styles.podiumCard}>
            <View style={styles.podiumRow}>
                {order.map((entry, i) => {
                    const place = (i === 1 ? 1 : i === 0 ? 2 : 3) as 1 | 2 | 3;
                    return <PlaceCol key={place} entry={entry} place={place} />;
                })}
            </View>
        </View>
    );
}

function PlaceCol({ entry, place }: { entry: GiveawayLeaderboardRow | undefined; place: 1 | 2 | 3 }) {
    if (!entry) return <View style={styles.placeCol} />;
    const meta = colourMeta(entry.colour);
    const ring = place === 1 ? GOLD : place === 2 ? SILVER : BRONZE;

    return (
        <View style={styles.placeCol}>
            {place === 1 ? (
                <Svg width={22} height={18} viewBox="0 0 24 20">
                    <Path d="M2 16L3.5 5l5 4.5L12 2l3.5 7.5 5-4.5L22 16H2z" fill={GOLD} />
                    <Rect x={2} y={17} width={20} height={2.5} rx={1.25} fill={GOLD} />
                </Svg>
            ) : null}
            <View
                style={[
                    place === 1 ? styles.avatarFirst : styles.avatar,
                    { backgroundColor: meta.hex, borderColor: ring },
                ]}
            >
                {entry.avatar_url ? (
                    <Image source={{ uri: entry.avatar_url }} style={styles.avatarImg} />
                ) : (
                    <Text style={[place === 1 ? styles.avatarGlyphFirst : styles.avatarGlyph, { color: meta.ink }]}>
                        {initialOf(entry.display_name)}
                    </Text>
                )}
            </View>
            <View style={[styles.chip, { backgroundColor: meta.hex }]} />
            <Text style={place === 1 ? styles.placeNameFirst : styles.placeName} numberOfLines={1}>
                {entry.display_name}
            </Text>
            <Text style={[place === 1 ? styles.placePtsFirst : styles.placePts, { color: place === 1 ? GOLD : place === 2 ? SILVER : BRONZE }]}>
                {fmt(entry.points)}
            </Text>
            <View
                style={[
                    styles.plinth,
                    place === 1 ? styles.plinthFirst : place === 2 ? styles.plinthSecond : styles.plinthThird,
                ]}
            >
                <View style={[styles.plinthRim, { backgroundColor: ring, opacity: place === 1 ? 0.5 : 0.35 }]} />
                <Text style={[place === 1 ? styles.plinthNumFirst : styles.plinthNum, { color: ring }]}>
                    {fmt(place)}
                </Text>
            </View>
        </View>
    );
}

// ── Rows ─────────────────────────────────────────────────────────────────────

function BoardRow({ row, last }: { row: GiveawayLeaderboardRow; last: boolean }) {
    const meta = colourMeta(row.colour);
    return (
        <View style={[styles.row, !last && styles.rowRule]}>
            <Text style={[styles.rowRank, row.is_you && styles.rowRankYou]}>{fmt(row.rank)}</Text>
            <View style={[styles.rowAvatar, { backgroundColor: meta.hex }]}>
                {row.avatar_url ? (
                    <Image source={{ uri: row.avatar_url }} style={styles.avatarImg} />
                ) : (
                    <Text style={[styles.avatarGlyph, { color: meta.ink }]}>{initialOf(row.display_name)}</Text>
                )}
            </View>
            <Text style={[styles.rowName, row.is_you && styles.rowNameYou]} numberOfLines={1}>
                {row.display_name}
            </Text>
            <View style={[styles.chip, { backgroundColor: meta.hex }]} />
            <Text style={[styles.rowPts, row.is_you && styles.rowPtsYou]}>{fmt(row.points)}</Text>
        </View>
    );
}

// ── Skeleton ─────────────────────────────────────────────────────────────────

const SK_FILL = { backgroundColor: 'rgba(148,163,184,0.16)' };
const SK_DIM = { backgroundColor: 'rgba(148,163,184,0.09)' };

function BoardSkeleton() {
    return (
        <View accessibilityLabel={t('Loading…')}>
            <View style={styles.podiumCard}>
                <View style={styles.podiumRow}>
                    {[1, 2, 3].map((i) => (
                        <View key={i} style={styles.placeCol}>
                            <Skeleton width={46} height={46} radius={23} style={SK_FILL} />
                            <Skeleton width={50} height={10} radius={5} style={SK_DIM} />
                        </View>
                    ))}
                </View>
            </View>
            <View style={styles.rowsCard}>
                {[1, 2, 3, 4].map((i) => (
                    <View key={i} style={[styles.row, i < 4 && styles.rowRule]}>
                        <Skeleton width={18} height={10} radius={5} style={SK_DIM} />
                        <Skeleton width={32} height={32} radius={16} style={SK_FILL} />
                        <View style={styles.skRowBody}><Skeleton width="55%" height={10} radius={5} style={SK_FILL} /></View>
                        <Skeleton width={30} height={10} radius={5} style={SK_DIM} />
                    </View>
                ))}
            </View>
        </View>
    );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 110 },
    shellPad: { paddingHorizontal: 18 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
    shellEmoji: { fontSize: 40 },
    shellText: { color: text.secondary, fontSize: 15, textAlign: 'center' },

    headerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 8, height: 44 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    headerTitle: { flex: 1, color: text.primary, fontSize: 15, fontWeight: '700', textAlign: 'center', marginHorizontal: 8 },
    headerSpacer: { width: 34 },

    metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 },
    metaText: { color: text.secondary, fontSize: 12 },
    metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: text.dayMuted },

    // Podium.
    podiumCard: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, paddingTop: 26, paddingHorizontal: 16, marginBottom: 12,
        overflow: 'hidden',
    },
    podiumRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    placeCol: { flex: 1, alignItems: 'center', gap: 6 },
    avatar: {
        width: 46, height: 46, borderRadius: 23, borderWidth: 2,
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    avatarFirst: {
        width: 58, height: 58, borderRadius: 29, borderWidth: 2,
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
        shadowColor: GOLD, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 0 },
        elevation: 6,
    },
    avatarImg: { width: '100%', height: '100%' },
    avatarGlyph: { fontSize: 15, fontWeight: '700' },
    avatarGlyphFirst: { fontSize: 18, fontWeight: '700' },
    chip: { width: 18, height: 12, borderRadius: 3 },
    placeName: { color: text.primary, fontSize: 12, fontWeight: '600', maxWidth: '100%' },
    placeNameFirst: { color: text.primary, fontSize: 13, fontWeight: '700', maxWidth: '100%' },
    placePts: { fontFamily: moneyFont, fontSize: 13 },
    placePtsFirst: { fontFamily: moneyFont, fontSize: 15 },
    plinth: {
        width: '100%', borderTopLeftRadius: 12, borderTopRightRadius: 12,
        alignItems: 'center', overflow: 'hidden',
    },
    // The rim is its own 1pt View (explicit height): a single-side border on a
    // radius'd corner mis-joins on Fabric.
    plinthRim: { position: 'absolute', top: 0, left: 0, right: 0, height: 1 },
    plinthFirst: {
        height: 72, paddingTop: 10,
        backgroundColor: 'rgba(251,191,36,0.14)',
    },
    plinthSecond: {
        height: 52, paddingTop: 8,
        backgroundColor: 'rgba(199,204,214,0.10)',
    },
    plinthThird: {
        height: 40, paddingTop: 6,
        backgroundColor: 'rgba(211,162,106,0.10)',
    },
    plinthNum: { fontFamily: moneyFont, fontSize: 16 },
    plinthNumFirst: { fontFamily: moneyFont, fontSize: 20 },

    // Rows.
    rowsCard: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, paddingHorizontal: 14,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 11 },
    rowRule: { borderBottomWidth: 1, borderBottomColor: border.divider },
    rowRank: { width: 22, color: text.weekday, fontFamily: moneyFont, fontSize: 12 },
    rowRankYou: { color: accent.light },
    rowAvatar: {
        width: 32, height: 32, borderRadius: 16,
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    rowName: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13, fontWeight: '600' },
    rowNameYou: { color: accent.light, fontWeight: '700' },
    rowPts: { minWidth: 30, textAlign: 'center', color: text.primary, fontFamily: moneyFont, fontSize: 13 },
    rowPtsYou: { color: accent.light },
    emptyRows: { color: text.secondary, fontSize: 12, textAlign: 'center', paddingVertical: 16 },

    // Pinned "You".
    pinnedWrap: { position: 'absolute', start: 18, end: 18, bottom: 18 },
    pinnedRow: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        backgroundColor: surface.panel, borderWidth: 1, borderColor: border.accentStrong,
        borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, minHeight: 56,
        shadowColor: '#000', shadowOpacity: 0.8, shadowRadius: 18, shadowOffset: { width: 0, height: 12 },
        elevation: 10,
    },
    pinnedRank: { width: 22, color: accent.light, fontFamily: moneyFont, fontSize: 12 },
    pinnedAvatar: {
        width: 32, height: 32, borderRadius: 16, backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },
    pinnedAvatarGlyph: { color: accent.light, fontSize: 12, fontWeight: '700' },
    pinnedText: { flex: 1, minWidth: 0 },
    pinnedName: { color: text.primary, fontSize: 13, fontWeight: '700' },
    pinnedSub: { color: text.secondary, fontSize: 11, marginTop: 1 },
    pinnedPts: { minWidth: 30, textAlign: 'center', color: accent.light, fontFamily: moneyFont, fontSize: 13 },

    skRowBody: { flex: 1, minWidth: 0 },

    errorBox: {
        marginTop: 12, borderRadius: radius.control, padding: 12, gap: 10,
        backgroundColor: danger.wash, borderWidth: 1, borderColor: danger.border,
    },
    errorText: { color: danger.base, fontSize: 12 },
    retryBtn: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    retryLabel: { color: danger.base, fontSize: 12, fontWeight: '700' },
});
