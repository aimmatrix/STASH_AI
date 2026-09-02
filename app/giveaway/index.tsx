// app/giveaway/index.tsx
//
// Back-to-school MacBook Neo giveaway — hub + leaderboard in one screen
// (docs/GIVEAWAY_BTS_2026.md). Modelled on app/summer/index.tsx and
// app/summer/leaderboard.tsx, simplified: one scope (no week/season split),
// one board (no solo/squad split).
//
// Render-gated by the giveaway flag: anything under app/ is deep-linkable
// regardless of entry points, so flag-off shows a "Coming soon" shell rather
// than the feature. The server is the real gate — giveaway_config.active off
// returns {active:false} no matter what the client thinks.
//
// Nothing score-shaped is computed here — status.points, .rank and the board
// rows all come straight from the giveaway edge function.

import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { accent, border, mark, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { Analytics } from '../../lib/analytics';
import { isGiveawayEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    enterGiveaway,
    fetchGiveawayLeaderboard,
    fetchGiveawayStatus,
    giveawayDaysLeft,
    giveawayRankLabel,
    GIVEAWAY_COLOURS,
    GIVEAWAY_COLOUR_META,
    type GiveawayColour,
    type GiveawayLeaderboard,
    type GiveawayLeaderboardRow,
    type GiveawayStatus,
} from '../../lib/giveaway';
import { safeGoBack } from '../../lib/navigation';
import { shareGiveawayInvite } from '../../lib/referral';

const t = translateUiString;

const BRONZE = '#d99760';
const SILVER = '#cbd5e1';

// Device locale, not a hardcoded one — a German or Arabic reader sees their
// own grouping, and the same call the home card uses.
const fmt = (n: number) => n.toLocaleString();

/** Colours arrive from the server (status, leaderboard rows); an unknown one
 *  must never be an unguarded index into the display table. */
function colourMeta(colour: GiveawayColour) {
    return GIVEAWAY_COLOUR_META[colour] ?? GIVEAWAY_COLOUR_META.silver;
}

/** Colour names as plain literals so the i18n scanner can see them — a
 *  `t(meta.label)` call would never be picked up (source-keyed translations).
 *  Mirrors components/giveaway/GiveawayEntryCard.tsx's colourLabel(). */
function colourLabel(colour: GiveawayColour): string {
    switch (colour) {
        case 'silver': return t('Silver');
        case 'blush': return t('Blush');
        case 'indigo': return t('Indigo');
        case 'citrus': return t('Citrus');
        default: return colour;
    }
}

export default function GiveawayHubScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ source?: string }>();

    const [status, setStatus] = useState<GiveawayStatus | null>(null);
    const [board, setBoard] = useState<GiveawayLeaderboard | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const [pickingColour, setPickingColour] = useState(false);
    const [selectedColour, setSelectedColour] = useState<GiveawayColour | null>(null);
    const [entering, setEntering] = useState(false);

    // Fires once per mount, only when nothing upstream (e.g. the home card)
    // already logged the open.
    const hubOpenedFired = useRef(false);
    const boardViewedFired = useRef(false);

    const load = useCallback(async (asRefresh = false) => {
        if (asRefresh) setRefreshing(true);
        setErrorMsg(null);
        try {
            const [s, b] = await Promise.all([fetchGiveawayStatus(), fetchGiveawayLeaderboard()]);
            setStatus(s);
            setBoard(b);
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
        if (hubOpenedFired.current) return;
        hubOpenedFired.current = true;
        if (!params.source) Analytics.giveawayHubOpened({ source: 'hub' });
    }, [params.source]);

    useEffect(() => {
        if (boardViewedFired.current || loading || !board) return;
        boardViewedFired.current = true;
        Analytics.giveawayLeaderboardViewed({
            rank: board.you?.rank ?? status?.rank ?? null,
            participants: board.participants,
        });
    }, [loading, board, status]);

    const onEnter = useCallback(async (colour: GiveawayColour) => {
        setEntering(true);
        setErrorMsg(null);
        try {
            const s = await enterGiveaway(colour);
            setStatus(s);
            setPickingColour(false);
            const b = await fetchGiveawayLeaderboard().catch(() => null);
            if (b) setBoard(b);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setEntering(false);
        }
    }, []);

    const onChangeColour = useCallback(() => {
        setSelectedColour(status?.colour ?? null);
        setPickingColour(true);
    }, [status]);

    const onShareInvite = useCallback(() => {
        Analytics.giveawayInviteTapped({ source: 'hub' });
        void shareGiveawayInvite();
    }, []);

    // Flag off → deep-linkable shell only.
    if (!isGiveawayEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <View style={styles.shellPad}>
                    <Header onBack={() => safeGoBack()} title={t('MacBook Neo giveaway')} />
                </View>
                <View style={styles.centerFill}>
                    <Text style={styles.shellEmoji}>💻</Text>
                    <Text style={styles.shellText}>{t('Coming soon.')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    // The age rule is the one exclusion ever surfaced (docs/GIVEAWAY_BTS_2026.md).
    const ageEligible = status?.age_eligible !== false;
    const showPicker = !!status?.active && ageEligible && (!status.entered || pickingColour);
    const showAgeGate = !!status?.active && !ageEligible && !status.entered;
    const showEntered = !!status?.active && status.entered && !pickingColour;
    // Never index GIVEAWAY_COLOUR_META with an unguarded server value, and offer
    // exactly the same list the entry card does.
    const offeredColours = (status?.colours ?? GIVEAWAY_COLOURS).filter((c) => c in GIVEAWAY_COLOUR_META);
    const pickableColours = offeredColours.length ? offeredColours : GIVEAWAY_COLOURS;

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <ScrollView
                contentContainerStyle={styles.scroll}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={text.secondary} />}
                showsVerticalScrollIndicator={false}
            >
                <Header onBack={() => safeGoBack()} title={t('MacBook Neo giveaway')} />

                {loading && !status ? (
                    <HubSkeleton />
                ) : status ? (
                    status.active === false ? (
                        <View style={styles.centerPad}>
                            <Text style={styles.shellEmoji}>💻</Text>
                            <Text style={styles.shellText}>{t("The giveaway isn't running right now.")}</Text>
                        </View>
                    ) : (
                        <>
                            {showAgeGate ? (
                                <AgeGateBlock minAge={status.min_age} />
                            ) : null}

                            {showPicker ? (
                                <ColourPickBlock
                                    colours={pickableColours}
                                    selected={selectedColour}
                                    onSelect={setSelectedColour}
                                    onEnter={() => selectedColour && onEnter(selectedColour)}
                                    busy={entering}
                                    isChange={status.entered}
                                    onCancel={status.entered ? () => setPickingColour(false) : undefined}
                                />
                            ) : null}

                            {showEntered ? (
                                <>
                                    <HeroCard status={status} onChangeColour={onChangeColour} />
                                    <TodayBlock
                                        status={status}
                                        onLogSpend={() => router.navigate('/(tabs)' as Href)}
                                    />
                                    <InviteBlock status={status} onShare={onShareInvite} />
                                </>
                            ) : null}

                            <HowItWorks />

                            {board ? <LeaderboardSection board={board} /> : null}
                        </>
                    )
                ) : null}

                {errorMsg ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{errorMsg}</Text>
                        <Pressable onPress={() => load()} style={styles.retryBtn}>
                            <Text style={styles.retryLabel}>{t('Retry')}</Text>
                        </Pressable>
                    </View>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

// ── Header (every pushed screen owns its back button) ───────────────────────

function Header({ onBack, title }: { onBack: () => void; title: string }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel={t('Back')}>
                <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
            <View style={{ width: 34 }} />
        </View>
    );
}

// ── Colour picker ────────────────────────────────────────────────────────────

function ColourPickBlock({
    colours, selected, onSelect, onEnter, busy, isChange, onCancel,
}: {
    colours: GiveawayColour[];
    selected: GiveawayColour | null;
    onSelect: (c: GiveawayColour) => void;
    onEnter: () => void;
    busy: boolean;
    isChange: boolean;
    onCancel?: () => void;
}) {
    return (
        <View style={styles.card}>
            <View style={styles.cardHeadRow}>
                <Text style={styles.eyebrow}>{t('Pick your colour')}</Text>
                {onCancel ? (
                    <Pressable onPress={onCancel} hitSlop={8}>
                        <Text style={styles.linkText}>{t('Cancel')}</Text>
                    </Pressable>
                ) : null}
            </View>
            <View style={styles.swatchRow}>
                {colours.map((c) => {
                    const meta = colourMeta(c);
                    const on = selected === c;
                    return (
                        <Pressable
                            key={c}
                            onPress={() => onSelect(c)}
                            style={[styles.swatchWrap, on && styles.swatchWrapOn]}
                            accessibilityRole="button"
                            accessibilityLabel={colourLabel(c)}
                            accessibilityState={{ selected: on }}
                        >
                            <View style={[styles.swatchLid, { backgroundColor: meta.hex }]} />
                            <View style={[styles.swatchRim, { backgroundColor: meta.rim }]} />
                            <Text style={styles.swatchLabel}>{colourLabel(c)}</Text>
                        </Pressable>
                    );
                })}
            </View>
            <Pressable
                onPress={onEnter}
                disabled={busy || !selected}
                style={[styles.btnFill, (busy || !selected) && styles.btnDisabled]}
            >
                <Text style={styles.btnFillLabel}>
                    {busy ? '…' : isChange ? t('Save colour') : t('Enter the giveaway')}
                </Text>
            </Pressable>
        </View>
    );
}

// ── Age gate ─────────────────────────────────────────────────────────────────

/** The only exclusion ever shown to a user: no picker, no entry button, just
 *  the rule. Risk exclusions stay invisible by design. */
function AgeGateBlock({ minAge }: { minAge: number }) {
    return (
        <View style={styles.card}>
            <Text style={styles.eyebrow}>{t('MacBook Neo giveaway')}</Text>
            <Text style={styles.ageGateText}>
                {t('The giveaway is open to ages {n}+.').replace('{n}', String(minAge))}
            </Text>
        </View>
    );
}

// ── Hero card (entered) ──────────────────────────────────────────────────────

function HeroCard({ status, onChangeColour }: { status: GiveawayStatus; onChangeColour: () => void }) {
    const meta = status.colour ? colourMeta(status.colour) : null;
    const daysLeft = giveawayDaysLeft(status.ends_at);

    return (
        <View style={styles.hero}>
            <Text style={styles.heroPoints}>{fmt(status.points.total)}</Text>
            <Text style={styles.heroPointsLabel}>{t('points')}</Text>

            <View style={styles.breakdownRow}>
                <BreakdownItem label={t('Entry')} value={status.points.entry} />
                <View style={styles.heroDivider} />
                <BreakdownItem label={t('Daily')} value={status.points.daily} />
                <View style={styles.heroDivider} />
                <BreakdownItem label={t('Friends')} value={status.points.referral} />
            </View>

            <View style={styles.heroMetaRow}>
                <Text style={styles.heroMeta}>
                    {t('{rank} of {n}')
                        .replace('{rank}', giveawayRankLabel(status.rank))
                        .replace('{n}', fmt(status.participants))}
                </Text>
                <View style={styles.metaDot} />
                <Text style={styles.heroMeta}>
                    {t('{n} days left').replace('{n}', String(daysLeft))}
                </Text>
            </View>

            {meta && status.colour ? (
                <View style={styles.pickRow}>
                    <View style={styles.pickSwatch}>
                        <View style={[styles.swatchLidSmall, { backgroundColor: meta.hex }]} />
                        <View style={[styles.swatchRimSmall, { backgroundColor: meta.rim }]} />
                    </View>
                    <Text style={styles.pickText} numberOfLines={1}>
                        {t('Your pick:')} {colourLabel(status.colour)}
                    </Text>
                    <Pressable onPress={onChangeColour} hitSlop={8}>
                        <Text style={styles.linkText}>{t('Change')}</Text>
                    </Pressable>
                </View>
            ) : null}
        </View>
    );
}

function BreakdownItem({ label, value }: { label: string; value: number }) {
    return (
        <View style={styles.breakdownItem}>
            <Text style={styles.breakdownValue}>{fmt(value)}</Text>
            <Text style={styles.breakdownLabel}>{label}</Text>
        </View>
    );
}

// ── Today block ──────────────────────────────────────────────────────────────

function TodayBlock({ status, onLogSpend }: { status: GiveawayStatus; onLogSpend: () => void }) {
    return (
        <View style={styles.card}>
            {status.today_logged ? (
                <View style={styles.todayRow}>
                    <Text style={[styles.todayText, styles.todayTextOn]}>{t("Today's ticket earned ✓")}</Text>
                </View>
            ) : (
                <View style={styles.todayRow}>
                    <Text style={styles.todayText}>{t('Log a spend today for +1')}</Text>
                    <Pressable onPress={onLogSpend} style={styles.smallBtn}>
                        <Text style={styles.smallBtnLabel}>{t('Log a spend')}</Text>
                    </Pressable>
                </View>
            )}
        </View>
    );
}

// ── Invite block ─────────────────────────────────────────────────────────────

function InviteBlock({ status, onShare }: { status: GiveawayStatus; onShare: () => void }) {
    const n = status.referral.points_per_friend;
    const credited = status.referral.friends_credited;

    return (
        <View style={styles.card}>
            <Text style={styles.inviteTitle}>
                {t('Invite a friend — +{n} points').replace('{n}', String(n))}
            </Text>
            <Text style={styles.inviteSub}>
                {t('You earn a point for each of their first 5 days logging.')}
            </Text>
            <Pressable onPress={onShare} style={styles.btnFill}>
                <Text style={styles.btnFillLabel}>{t('Share invite')}</Text>
            </Pressable>
            {credited > 0 ? (
                <Text style={styles.creditedText}>
                    {t('{k} friends credited').replace('{k}', String(credited))}
                </Text>
            ) : null}
        </View>
    );
}

// ── How it works ─────────────────────────────────────────────────────────────

function HowItWorks() {
    return (
        <View style={styles.card}>
            <Text style={styles.eyebrow}>{t('How it works')}</Text>
            <View style={styles.howList}>
                <HowRow text={t('+2 for entering')} />
                <HowRow text={t('+1 every day you log a spend')} />
                <HowRow text={t("+1 for each of a friend's first 5 days")} />
            </View>
            <Text style={styles.howFoot}>
                {t('Every point is a ticket in the draw. Winner picked at random when it closes.')}
            </Text>
        </View>
    );
}

function HowRow({ text: label }: { text: string }) {
    return (
        <View style={styles.howRow}>
            <View style={styles.howDot} />
            <Text style={styles.howText}>{label}</Text>
        </View>
    );
}

// ── Leaderboard ──────────────────────────────────────────────────────────────

function LeaderboardSection({ board }: { board: GiveawayLeaderboard }) {
    const podium = board.top.slice(0, 3);
    const rows = board.top.slice(3, 20);
    const youOutsideTop = !!board.you && !board.top.some((r) => r.is_you);

    return (
        <View style={styles.leaderboardSection}>
            <Text style={styles.sectionTitle}>{t('Leaderboard')}</Text>

            {podium.length > 0 ? <Podium entries={podium} /> : null}

            {rows.length > 0 ? (
                <View style={styles.rowsCard}>
                    {rows.map((row, i) => (
                        <RowView key={row.user_id} row={row} first={i === 0} />
                    ))}
                </View>
            ) : podium.length === 0 ? (
                <Text style={styles.emptyRows}>{t('No entries yet — be the first.')}</Text>
            ) : null}

            {youOutsideTop && board.you ? (
                <View style={styles.youPinned}>
                    <Text style={styles.youText}>
                        {t('You')} · {giveawayRankLabel(board.you.rank)} · {fmt(board.you.points)}
                    </Text>
                </View>
            ) : null}
        </View>
    );
}

function Podium({ entries }: { entries: GiveawayLeaderboardRow[] }) {
    // Rendered 2 · 1 · 3 so the winner stands in the middle.
    const order: (GiveawayLeaderboardRow | undefined)[] = [entries[1], entries[0], entries[2]];
    return (
        <View style={styles.podium}>
            {order.map((entry, i) => {
                const place = (i === 1 ? 1 : i === 0 ? 2 : 3) as 1 | 2 | 3;
                return <PlaceCol key={place} entry={entry} place={place} />;
            })}
        </View>
    );
}

function PlaceCol({ entry, place }: { entry: GiveawayLeaderboardRow | undefined; place: 1 | 2 | 3 }) {
    if (!entry) return <View style={styles.placeCol} />;
    const meta = colourMeta(entry.colour);
    const initial = (entry.display_name.trim().charAt(0) || '?').toUpperCase();
    const colour = place === 1 ? mark.goal : place === 2 ? SILVER : BRONZE;

    return (
        <View style={styles.placeCol}>
            {place === 1 ? <Text style={styles.crown}>👑</Text> : null}
            <View style={[styles.avatar, place === 1 && styles.avatarFirst]}>
                {entry.avatar_url ? (
                    <Image source={{ uri: entry.avatar_url }} style={styles.avatarImg} />
                ) : (
                    <Text style={place === 1 ? styles.avatarGlyphFirst : styles.avatarGlyph}>{initial}</Text>
                )}
            </View>
            <View style={[styles.colourDot, { backgroundColor: meta.hex }]} />
            <Text style={place === 1 ? styles.placeNameFirst : styles.placeName} numberOfLines={1}>
                {entry.display_name}
            </Text>
            <Text style={[place === 1 ? styles.placePtsFirst : styles.placePts, { color: colour }]}>
                {fmt(entry.points)}
            </Text>
            <View
                style={[
                    styles.pedestal,
                    place === 1 ? styles.pedestalFirst : place === 2 ? styles.pedestalSecond : styles.pedestalThird,
                ]}
            >
                <Text style={[styles.pedestalNum, { color: colour }]}>{place}</Text>
            </View>
        </View>
    );
}

function RowView({ row, first }: { row: GiveawayLeaderboardRow; first: boolean }) {
    const meta = colourMeta(row.colour);
    return (
        <View style={[styles.row, !first && styles.rowBorder, row.is_you && styles.rowYou]}>
            <Text style={[styles.rowRank, row.is_you && styles.rowRankYou]}>{row.rank}</Text>
            <View style={[styles.rowDot, { backgroundColor: meta.hex }]} />
            {row.is_you ? (
                <View style={styles.rowNameWrap}>
                    <Text style={styles.rowNameYou} numberOfLines={1}>{row.display_name}</Text>
                    <Text style={styles.youTag}>{t('you')}</Text>
                </View>
            ) : (
                <Text style={styles.rowName} numberOfLines={1}>{row.display_name}</Text>
            )}
            <Text style={[styles.rowPts, row.is_you && styles.rowPtsYou]}>{fmt(row.points)}</Text>
        </View>
    );
}

// ── Loading skeleton ─────────────────────────────────────────────────────────

const SK_FILL = { backgroundColor: 'rgba(148,163,184,0.16)' };
const SK_DIM = { backgroundColor: 'rgba(148,163,184,0.09)' };

function HubSkeleton() {
    return (
        <View accessibilityLabel={t('Loading…')}>
            <View style={styles.card}>
                <Skeleton width={90} height={12} radius={6} style={SK_DIM} />
                <Skeleton width={150} height={34} radius={8} style={[SK_FILL, styles.skGapLg]} />
            </View>
            <View style={[styles.rowsCard, styles.skGapLg]}>
                {[1, 2, 3].map((i) => (
                    <View key={i} style={[styles.row, i > 1 && styles.rowBorder]}>
                        <Skeleton width={18} height={10} radius={5} style={SK_DIM} />
                        <View style={styles.skRowBody}><Skeleton width="60%" height={10} radius={5} style={SK_FILL} /></View>
                        <Skeleton width={34} height={10} radius={5} style={SK_DIM} />
                    </View>
                ))}
            </View>
        </View>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 30 },
    shellPad: { paddingHorizontal: 18 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
    centerPad: { alignItems: 'center', paddingTop: 60, gap: 10 },
    shellEmoji: { fontSize: 40 },
    shellText: { color: text.secondary, fontSize: 15, textAlign: 'center' },

    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 14 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { flex: 1, color: text.primary, fontSize: 15, fontWeight: '700', textAlign: 'center', marginHorizontal: 8 },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, padding: 16, marginBottom: 12,
    },
    cardHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
    eyebrow: {
        color: text.weekday, fontSize: 9, fontWeight: '700',
        letterSpacing: 1.08, textTransform: 'uppercase',
    },
    linkText: { color: accent.light, fontSize: 12, fontWeight: '600' },

    ageGateText: { color: text.secondary, fontSize: 13, lineHeight: 19, marginTop: 10 },

    // Colour picker.
    swatchRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    swatchWrap: {
        flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 14,
        borderWidth: 1, borderColor: 'transparent',
    },
    swatchWrapOn: { borderColor: border.accentStrong, backgroundColor: accent.wash },
    swatchLid: { width: 42, height: 28, borderRadius: 9 },
    swatchRim: { width: 42, height: 6, borderRadius: 3, marginTop: -2 },
    swatchLabel: { color: text.secondary, fontSize: 9.5, fontWeight: '600' },

    btnFill: {
        height: 48, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    btnDisabled: { opacity: 0.5 },
    btnFillLabel: { color: accent.onAccent, fontSize: 15, fontWeight: '600' },

    // Hero card.
    hero: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, padding: 18, marginBottom: 12, alignItems: 'center',
        shadowColor: accent.base, shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 12 },
        elevation: 3,
    },
    heroPoints: { color: text.primary, fontFamily: moneyFont, fontSize: 40 },
    heroPointsLabel: {
        color: text.weekday, fontSize: 10, fontWeight: '700',
        letterSpacing: 0.9, textTransform: 'uppercase', marginTop: 2,
    },
    breakdownRow: { flexDirection: 'row', alignItems: 'stretch', gap: 14, marginTop: 18, width: '100%' },
    breakdownItem: { flex: 1, alignItems: 'center' },
    breakdownValue: { color: text.secondary, fontFamily: moneyFont, fontSize: 16 },
    breakdownLabel: { color: text.weekday, fontSize: 9.5, marginTop: 3 },
    heroDivider: { width: 1, backgroundColor: border.hairline },
    heroMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
    heroMeta: { color: text.muted, fontSize: 11 },
    metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: text.dayMuted },

    pickRow: {
        flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 16, paddingTop: 14,
        borderTopWidth: 1, borderTopColor: border.hairline, width: '100%',
    },
    pickSwatch: { alignItems: 'center' },
    swatchLidSmall: { width: 26, height: 17, borderRadius: 6 },
    swatchRimSmall: { width: 26, height: 4, borderRadius: 2, marginTop: -1 },
    pickText: { flex: 1, minWidth: 0, color: text.secondary, fontSize: 12 },

    // Today block.
    todayRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    todayText: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13, fontWeight: '600' },
    todayTextOn: { color: accent.light },
    smallBtn: {
        height: 34, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14,
    },
    smallBtnLabel: { color: accent.onAccent, fontSize: 12.5, fontWeight: '600' },

    // Invite block.
    inviteTitle: { color: text.primary, fontSize: 14, fontWeight: '700', marginBottom: 6 },
    inviteSub: { color: text.secondary, fontSize: 12, lineHeight: 17, marginBottom: 14 },
    creditedText: { color: text.weekday, fontSize: 11, textAlign: 'center', marginTop: 10 },

    // How it works.
    howList: { gap: 9, marginTop: 4 },
    howRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    howDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: accent.light },
    howText: { flex: 1, minWidth: 0, color: text.secondary, fontSize: 12.5 },
    howFoot: { color: text.weekday, fontSize: 10.5, lineHeight: 15, marginTop: 12 },

    // Leaderboard.
    leaderboardSection: { marginTop: 6 },
    sectionTitle: { color: text.primary, fontSize: 15, fontWeight: '700', marginBottom: 12 },
    emptyRows: { color: text.secondary, fontSize: 12, textAlign: 'center', paddingVertical: 16 },

    podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingBottom: 16 },
    placeCol: { flex: 1, alignItems: 'center', gap: 6 },
    crown: { fontSize: 13, marginBottom: -2 },
    avatar: {
        width: 44, height: 44, borderRadius: 22, backgroundColor: accent.wash,
        borderWidth: 1, borderColor: border.accentStrong, alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden',
    },
    avatarFirst: { width: 54, height: 54, borderRadius: 27, backgroundColor: accent.washStrong },
    avatarImg: { width: '100%', height: '100%' },
    avatarGlyph: { color: accent.light, fontSize: 16, fontWeight: '700' },
    avatarGlyphFirst: { color: accent.light, fontSize: 20, fontWeight: '700' },
    colourDot: { width: 7, height: 7, borderRadius: 4 },
    placeName: { color: text.primary, fontSize: 11.5, fontWeight: '600', maxWidth: '100%' },
    placeNameFirst: { color: text.primary, fontSize: 12, fontWeight: '700', maxWidth: '100%' },
    placePts: { fontFamily: moneyFont, fontSize: 12.5 },
    placePtsFirst: { fontFamily: moneyFont, fontSize: 14.5 },
    pedestal: {
        width: '100%', borderTopLeftRadius: 14, borderTopRightRadius: 14,
        alignItems: 'center', borderTopWidth: 1, paddingTop: 9,
    },
    pedestalFirst: { height: 66, backgroundColor: 'rgba(251,191,36,0.14)', borderTopColor: 'rgba(251,191,36,0.38)' },
    pedestalSecond: { height: 48, backgroundColor: 'rgba(203,213,225,0.10)', borderTopColor: 'rgba(203,213,225,0.26)' },
    pedestalThird: { height: 38, backgroundColor: 'rgba(217,151,96,0.11)', borderTopColor: 'rgba(217,151,96,0.30)' },
    pedestalNum: { fontFamily: moneyFont, fontSize: 17 },

    rowsCard: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, overflow: 'hidden',
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 },
    rowBorder: { borderTopWidth: 1, borderTopColor: border.divider },
    rowYou: { backgroundColor: accent.wash },
    rowRank: { width: 22, color: text.weekday, fontFamily: moneyFont, fontSize: 11 },
    rowRankYou: { color: accent.light },
    rowDot: { width: 6, height: 6, borderRadius: 3 },
    rowName: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13, fontWeight: '600' },
    rowNameWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
    rowNameYou: { color: accent.light, fontSize: 13, fontWeight: '700', flexShrink: 1 },
    youTag: {
        color: 'rgba(52,211,153,0.65)', fontSize: 9, fontWeight: '600',
        letterSpacing: 0.7, textTransform: 'uppercase',
    },
    rowPts: { color: text.primary, fontFamily: moneyFont, fontSize: 12 },
    rowPtsYou: { color: accent.light },

    youPinned: {
        marginTop: 10, backgroundColor: accent.wash, borderWidth: 1, borderColor: border.accentStrong,
        borderRadius: radius.control + 2, paddingVertical: 12, paddingHorizontal: 15,
    },
    youText: { color: accent.light, fontSize: 12.5, fontWeight: '700', textAlign: 'center' },

    skGapLg: { marginTop: 14 },
    skRowBody: { flex: 1, minWidth: 0 },

    errorBox: {
        marginTop: 12, borderRadius: radius.control, padding: 12, gap: 10,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
    },
    errorText: { color: '#ef4444', fontSize: 12 },
    retryBtn: { alignSelf: 'flex-start' },
    retryLabel: { color: '#ef4444', fontSize: 12, fontWeight: '700' },
});
