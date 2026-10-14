// app/giveaway/index.tsx
//
// Back-to-school MacBook Neo giveaway — the hub (docs/GIVEAWAY_BTS_2026.md).
// Restyled to the approved design (scratchpad neo-design/Main.dc.html for the
// pre-entry state, Entered.dc.html for the post-entry state). The full board
// now lives on its own screen (app/giveaway/leaderboard.tsx); the hub keeps a
// top-3 preview with a "See all" link.
//
// Render-gated by the giveaway flag: anything under app/ is deep-linkable
// regardless of entry points, so flag-off shows a "Coming soon" shell rather
// than the feature. The server is the real gate — giveaway_config.active off
// returns {active:false} no matter what the client thinks.
//
// Nothing score-shaped is computed here — status.points, .rank and the board
// rows all come straight from the giveaway edge function.

import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, LayoutChangeEvent, Linking, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { ColourPicker, colourLabel } from '../../components/giveaway/ColourPicker';
import { Glow } from '../../components/giveaway/Glow';
import { LID_ASPECT, LID_GLOW, LidPhoto } from '../../components/giveaway/LidPhoto';
import { giveawayScheduleLine } from '../../components/giveaway/scheduleLine';
import { NotificationPrePrompt } from '../../components/NotificationPrePrompt';
import { Pressable } from '../../components/Pressable';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { accent, border, danger, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { Analytics } from '../../lib/analytics';
import { requestBudgetModalOpen } from '../../lib/dashboardEvents';
import { isGiveawayEnabled } from '../../lib/featureFlags';
import { getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import {
    enterGiveaway,
    fetchGiveawayLeaderboard,
    fetchGiveawayStatus,
    giveawayNextStreakMilestone,
    giveawayRankLabel,
    giveawayScheduleState,
    GIVEAWAY_COLOURS,
    GIVEAWAY_COLOUR_META,
    type GiveawayColour,
    type GiveawayLeaderboard,
    type GiveawayLeaderboardRow,
    type GiveawayPhase,
    type GiveawayQuest,
    type GiveawayStatus,
} from '../../lib/giveaway';
import { safeGoBack } from '../../lib/navigation';
import { enableReminderFromPrompt } from '../../lib/loggingReminder';
import { registerPushToken, requestPermissionsInteractively } from '../../lib/notificationService';
import { shareGiveawayInvite } from '../../lib/referral';

const t = translateUiString;

// Ranks 1–3 on the preview rows. Same ramp as the leaderboard screen.
const GOLD = '#fbbf24';
const SILVER = '#c7ccd6';
const BRONZE = '#d3a26a';

// Points are figures, not prose — device locale so 1,000 reads right per its
// own grouping, and the same call the home card uses.
const fmt = (n: number) => n.toLocaleString();

/** Colours arrive from the server (status, leaderboard rows); an unknown one
 *  must never be an unguarded index into the display table. */
function colourMeta(colour: GiveawayColour) {
    return GIVEAWAY_COLOUR_META[colour] ?? GIVEAWAY_COLOUR_META.silver;
}

// The quests the client knows how to route. The server owns the list and its
// order; anything it adds later is dropped here rather than rendered blind
// with no label and no destination.
const QUEST_CODES = ['connect', 'budget', 'goal', 'notifications'] as const;
type KnownQuestCode = (typeof QUEST_CODES)[number];
type KnownQuest = GiveawayQuest & { code: KnownQuestCode };

function isKnownQuest(q: GiveawayQuest): q is KnownQuest {
    return (QUEST_CODES as readonly string[]).includes(q.code);
}

/** Source-keyed i18n: one literal per branch, never a lookup table keyed by a
 *  server string (a template/variable inside t() never translates). */
function questLabel(code: KnownQuestCode): string {
    switch (code) {
        case 'connect':
            return t('Import a statement or link a bank');
        case 'budget':
            return t('Set a monthly budget');
        case 'goal':
            return t('Create a goal with a target date');
        case 'notifications':
            return t('Turn on notifications');
    }
}

/** Day + short month in the device locale; null when the server sent nothing
 *  parseable (can't happen in the retention phase, must not crash if it does). */
function shortDate(iso: string | null): string | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    try {
        // The app language, not the device locale: a French UI on an English
        // phone must not print "20 Oct" inside a French sentence.
        return d.toLocaleDateString(getActiveTranslationLanguage(), { day: 'numeric', month: 'short' });
    } catch {
        return null;
    }
}

export default function GiveawayHubScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ source?: string }>();
    const { user } = useAuth();

    const [status, setStatus] = useState<GiveawayStatus | null>(null);
    const [board, setBoard] = useState<GiveawayLeaderboard | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const [pickingColour, setPickingColour] = useState(false);
    // In-tree pre-prompt before the OS notification dialog (a denial there is
    // permanent), same component the dashboard uses — never a native Modal.
    const [notifPromptVisible, setNotifPromptVisible] = useState(false);
    const [selectedColour, setSelectedColour] = useState<GiveawayColour | null>(null);
    const [entering, setEntering] = useState(false);

    // Fires once per mount, only when nothing upstream (e.g. the home card)
    // already logged the open.
    const hubOpenedFired = useRef(false);
    const boardViewedFired = useRef(false);
    // The mount already loads; only a RETURN to the hub needs a re-read (a quest
    // tap sends the user away and its tick only flips once the server re-syncs).
    const firstFocusSkipped = useRef(false);

    // Single-flight: a focus refresh racing a pull-to-refresh (or a quest
    // callback) must not run two status syncs — each one is a writing call
    // server-side. Last-resolver-wins would be harmless; two writes are waste.
    const inFlight = useRef(false);
    const load = useCallback(async (asRefresh = false) => {
        if (inFlight.current) return;
        inFlight.current = true;
        if (asRefresh) setRefreshing(true);
        setErrorMsg(null);
        try {
            const [s, b] = await Promise.all([fetchGiveawayStatus(), fetchGiveawayLeaderboard()]);
            setStatus(s);
            setBoard(b);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            inFlight.current = false;
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        if (isGiveawayEnabled()) void load();
    }, [load]);

    useFocusEffect(
        useCallback(() => {
            if (!firstFocusSkipped.current) {
                firstFocusSkipped.current = true;
                return;
            }
            if (isGiveawayEnabled()) void load(true);
        }, [load]),
    );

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

    // Quests are awarded server-side on the next status sync — the client only
    // takes the user to the place where the condition can become true.
    const onQuestPress = useCallback((code: KnownQuestCode) => {
        Analytics.giveawayQuestTapped({ code });
        switch (code) {
            case 'connect':
                router.push('/(tabs)/import' as Href);
                return;
            case 'budget':
                // The dashboard consumes this from its focus effect and presents
                // EditBudgetModal once the transition has settled.
                requestBudgetModalOpen();
                router.navigate('/(tabs)' as Href);
                return;
            case 'goal':
                router.push('/(tabs)/goals/new' as Href);
                return;
            case 'notifications':
                setNotifPromptVisible(true);
                return;
        }
    }, [router]);

    // Runs after the user accepts the in-app pre-prompt.
    const enableNotifications = useCallback(async (time?: { hour: number; minute: number }) => {
        setNotifPromptVisible(false);
        try {
            const permission = await requestPermissionsInteractively();
            if (permission === 'granted') {
                if (user?.id) {
                    // The prompt's button said "Remind me at …": make that true.
                    // Not awaited: it stores the preference first and never
                    // throws, and scheduling waits on a server read that has no
                    // deadline, which must not stall token registration or the
                    // quest refresh below.
                    void enableReminderFromPrompt(user.id, time);
                    await registerPushToken(user.id);
                }
                await load(true);
            } else if (permission === 'denied') {
                // Already refused at the OS level — the prompt never shows
                // again, so Settings is the only way through.
                Linking.openSettings();
            }
        } catch {
            // Permission plumbing is best-effort; the tick simply stays unticked.
        }
    }, [user?.id, load]);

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
    // No picker in round two: entry (and colour changes, which go through the
    // same RPC) are closed after ends_at, so the CTA could only fail.
    // Calendar position from the server's own bounds. Past ends_at (with no
    // second draw running) nothing can be entered, changed or earned, so the
    // screen says so instead of offering a picker whose RPC can only answer
    // 'closed'; before starts_at the daily block says when tickets begin.
    const schedule = status ? giveawayScheduleState(status) : null;
    const closed = schedule?.kind === 'closed';
    const upcoming = schedule?.kind === 'upcoming';
    const showPicker = !!status?.active && ageEligible && status.phase !== 'retention' && !closed
        && (!status.entered || pickingColour);
    const showAgeGate = !!status?.active && !ageEligible && !status.entered;
    const showEntered = !!status?.active && status.entered && !pickingColour;
    const showClosedUnentered = !!status?.active && closed && !status.entered;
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

                            {showClosedUnentered ? <ClosedBlock /> : null}

                            {showPicker ? (
                                <>
                                    <PitchCard colour={selectedColour ?? pickableColours[0]} scheduleLine={giveawayScheduleLine(status)} />
                                    <ColourPickBlock
                                        colours={pickableColours}
                                        selected={selectedColour}
                                        onSelect={setSelectedColour}
                                        onEnter={() => selectedColour && onEnter(selectedColour)}
                                        busy={entering}
                                        isChange={status.entered}
                                        onCancel={status.entered ? () => setPickingColour(false) : undefined}
                                        minAge={status.min_age}
                                        onTerms={() => router.push('/giveaway/terms' as Href)}
                                    />
                                    <HowItWorks />
                                </>
                            ) : null}

                            {showEntered ? (
                                <>
                                    <HeroCard status={status} onChangeColour={onChangeColour} locked={closed} />
                                    {status.phase === 'retention' ? (
                                        <RetentionBlock
                                            status={status}
                                            onLogSpend={() => router.navigate('/(tabs)' as Href)}
                                        />
                                    ) : closed ? (
                                        <ClosedBlock />
                                    ) : (
                                        <>
                                            <TodayBlock
                                                status={status}
                                                upcoming={upcoming}
                                                onLogSpend={() => router.navigate('/(tabs)' as Href)}
                                            />
                                            <QuestsBlock quests={status.quests} phase={status.phase} onPress={onQuestPress} />
                                            <InviteBlock status={status} onShare={onShareInvite} />
                                        </>
                                    )}
                                    {board ? (
                                        <LeaderboardPreview
                                            board={board}
                                            onSeeAll={() => router.push('/giveaway/leaderboard' as Href)}
                                        />
                                    ) : null}
                                    <HowItWorks />
                                </>
                            ) : null}
                        </>
                    )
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
            <NotificationPrePrompt
                visible={notifPromptVisible}
                onEnable={time => void enableNotifications(time)}
                onDismiss={() => setNotifPromptVisible(false)}
            />
        </SafeAreaView>
    );
}

// ── Header (every pushed screen owns its back button) ───────────────────────

function Header({ onBack, title }: { onBack: () => void; title: string }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Back')}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <Path d="M15 5l-7 7 7 7" stroke={text.secondary} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
            <View style={styles.headerSpacer} />
        </View>
    );
}

// ── Pitch card (pre-entry hero) ──────────────────────────────────────────────

/** The prize itself, in the colour the caller is currently considering, with a
 *  soft bloom in that colour behind it (Skia — see components/giveaway/Glow). */
function PitchCard({ colour, scheduleLine }: { colour: GiveawayColour; scheduleLine: string }) {
    const [size, setSize] = useState({ w: 0, h: 0 });
    const onLayout = (e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
    };
    const photoW = Math.max(0, size.w - 40);
    const photoH = Math.round(photoW / LID_ASPECT);

    return (
        <View style={styles.pitchCard} onLayout={onLayout}>
            {size.w > 0 ? (
                <Glow color={LID_GLOW[colour]} width={size.w} height={size.h} cx={0.5} cy={0.62} r={190} blur={60} testID="giveaway-pitch-glow" />
            ) : null}
            <View style={styles.pitchBody}>
                <Text style={styles.eyebrow}>{t('Back to school')}</Text>
                <Text style={styles.pitchTitle}>{t('Win a MacBook Neo.')}</Text>
                <Text style={styles.pitchSub}>
                    {t("Every day you log a spend is a ticket in the draw. Pick the colour you'd want.")}
                </Text>
                {photoW > 0 ? (
                    <View style={styles.pitchPhotoWrap}>
                        <LidPhoto colour={colour} width={photoW} height={photoH} radius={14} testID="giveaway-pitch-lid" />
                    </View>
                ) : null}
                <View style={styles.pitchFootRow}>
                    <View style={styles.pitchDot} />
                    <Text style={styles.pitchFoot}>{scheduleLine}</Text>
                </View>
            </View>
        </View>
    );
}

// ── Colour picker ────────────────────────────────────────────────────────────

function ColourPickBlock({
    colours, selected, onSelect, onEnter, busy, isChange, onCancel, minAge, onTerms,
}: {
    colours: GiveawayColour[];
    selected: GiveawayColour | null;
    onSelect: (c: GiveawayColour) => void;
    onEnter: () => void;
    busy: boolean;
    isChange: boolean;
    onCancel?: () => void;
    minAge: number;
    onTerms: () => void;
}) {
    const disabled = busy || !selected;
    const label = busy
        ? '…'
        : isChange
            ? t('Save colour')
            : selected
                ? t('Enter with {c}').replace('{c}', colourLabel(selected))
                : t('Pick a colour to enter');

    return (
        <View style={styles.card}>
            <View style={styles.cardHeadRow}>
                <Text style={styles.eyebrow}>{t('Pick your colour')}</Text>
                {onCancel ? (
                    <Pressable onPress={onCancel} hitSlop={16} accessibilityRole="button">
                        <Text style={styles.linkText}>{t('Cancel')}</Text>
                    </Pressable>
                ) : selected ? (
                    <Text style={styles.headRowValue}>{colourLabel(selected)}</Text>
                ) : null}
            </View>

            <ColourPicker
                colours={colours}
                selected={selected}
                onSelect={onSelect}
                photoHeight={104}
                disabled={busy}
            />

            <Pressable
                onPress={onEnter}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ disabled }}
                style={[styles.btnFill, disabled && styles.btnDisabled]}
            >
                <Text style={styles.btnFillLabel}>{label}</Text>
            </Pressable>
            <Text style={styles.consent}>
                {t('{n}+. By entering you accept the giveaway terms.').replace('{n}', String(minAge))}
            </Text>
            <Pressable onPress={onTerms} hitSlop={8} accessibilityRole="link" style={styles.termsLinkBtn} testID="giveaway-terms-link">
                <Text style={styles.termsLink}>{t('Giveaway terms')}</Text>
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

function HeroCard({ status, onChangeColour, locked }: {
    status: GiveawayStatus;
    onChangeColour: () => void;
    /** Past ends_at: the colour can no longer be changed (giveaway_enter → 'closed'). */
    locked?: boolean;
}) {
    const meta = status.colour ? colourMeta(status.colour) : null;
    const isRetention = status.phase === 'retention';
    const [size, setSize] = useState({ w: 0, h: 0 });
    const onLayout = (e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
    };

    return (
        <View style={styles.hero} onLayout={onLayout}>
            {size.w > 0 && status.colour ? (
                <Glow
                    color={LID_GLOW[status.colour]}
                    width={size.w}
                    height={size.h}
                    cx={0.86}
                    cy={0.08}
                    r={130}
                    blur={60}
                    testID="giveaway-hero-glow"
                />
            ) : null}

            <View style={styles.heroTopRow}>
                <View style={styles.heroTopText}>
                    <Text style={styles.eyebrow}>
                        {isRetention ? t('MacBook draw closed') : t('Your tickets')}
                    </Text>
                    <View style={styles.heroPointsRow}>
                        <Text style={styles.heroPoints}>{fmt(status.points.total)}</Text>
                        <Text style={styles.heroPointsLabel}>{t('points')}</Text>
                    </View>
                    <View style={styles.heroMetaRow}>
                        <Text style={styles.heroRank}>
                            {t('{rank} of {n}')
                                .replace('{rank}', giveawayRankLabel(status.rank))
                                .replace('{n}', fmt(status.participants))}
                        </Text>
                        <View style={styles.metaDot} />
                        {/* Compact: the full line runs under the lid photo on the
                            right; the close date is on the pitch card, the entry
                            card, the leaderboard and the terms. */}
                        <Text style={styles.heroMeta}>{giveawayScheduleLine(status, new Date(), { compact: true })}</Text>
                    </View>
                </View>
                {status.colour ? (
                    <LidPhoto
                        colour={status.colour}
                        width={132}
                        height={92}
                        radius={10}
                        style={styles.heroLid}
                        testID="giveaway-hero-lid"
                    />
                ) : null}
            </View>

            <View style={styles.breakdownRow}>
                <BreakdownItem label={t('Entry')} value={status.points.entry} rule />
                {/* Streak bonuses are daily-logging money — they belong to the
                    Daily column rather than a fifth one nobody can read. */}
                <BreakdownItem label={t('Daily')} value={status.points.daily + (status.points.streak ?? 0)} rule />
                <BreakdownItem label={t('Quests')} value={status.points.quests ?? 0} rule />
                <BreakdownItem label={t('Friends')} value={status.points.referral} />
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
                    {isRetention || locked ? null : (
                        <Pressable onPress={onChangeColour} hitSlop={16} accessibilityRole="button">
                            <Text style={styles.linkText}>{t('Change')}</Text>
                        </Pressable>
                    )}
                </View>
            ) : null}
        </View>
    );
}

function BreakdownItem({ label, value, rule }: { label: string; value: number; rule?: boolean }) {
    return (
        <View style={[styles.breakdownItem, rule && styles.breakdownItemRule]}>
            <Text style={styles.breakdownValue}>{fmt(value)}</Text>
            <Text style={styles.breakdownLabel}>{label}</Text>
        </View>
    );
}

// ── Today block ──────────────────────────────────────────────────────────────

/** The tick / "Log a spend" pair, shared by TodayBlock and RetentionBlock so
 *  the daily action reads identically in both phases. */
function TodayTick({ done }: { done: boolean }) {
    return (
        <View style={styles.todayIcon}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path
                    d={done ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'}
                    stroke={accent.light}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </Svg>
        </View>
    );
}

function TodayBlock({ status, upcoming, onLogSpend }: {
    status: GiveawayStatus;
    /** Before starts_at: logging earns nothing yet, so say when it will. */
    upcoming?: boolean;
    onLogSpend: () => void;
}) {
    const done = status.today_logged;
    // Both figures are the server's: the run length and the milestone table.
    const current = status.streak?.current ?? 0;
    const next = status.streak ? giveawayNextStreakMilestone(status.streak) : null;
    const showStreak = current >= 2;

    return (
        <View style={[styles.card, styles.todayCard]}>
            <TodayTick done={done} />
            <View style={styles.todayText}>
                {upcoming ? (
                    <>
                        <Text style={styles.todayTitle}>{t('Daily tickets start 5th September')}</Text>
                        <Text style={styles.todaySub}>{t('+1 every day you log a spend')}</Text>
                    </>
                ) : done ? (
                    <Text style={styles.todayTitleOn}>{t("Today's ticket earned ✓")}</Text>
                ) : (
                    <>
                        <Text style={styles.todayTitle}>{t("Today's ticket is waiting")}</Text>
                        <Text style={styles.todaySub}>{t('Log one spend for +1')}</Text>
                    </>
                )}
                {showStreak ? (
                    <View style={styles.streakRow}>
                        <Text style={styles.streakText}>
                            {t('{n}-day streak').replace('{n}', fmt(current))}
                        </Text>
                        {next ? (
                            <>
                                <View style={styles.metaDot} />
                                <Text style={styles.streakBonus}>
                                    {t('+{b} bonus at day {m}')
                                        .replace('{b}', fmt(next.bonus))
                                        .replace('{m}', fmt(next.day))}
                                </Text>
                            </>
                        ) : null}
                    </View>
                ) : null}
            </View>
            {done || upcoming ? null : (
                <Pressable onPress={onLogSpend} style={styles.smallBtn} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.smallBtnLabel}>{t('Log a spend')}</Text>
                </Pressable>
            )}
        </View>
    );
}

// ── Retention block (second draw, after the MacBook window closes) ───────────

function RetentionBlock({ status, onLogSpend }: { status: GiveawayStatus; onLogSpend: () => void }) {
    const done = status.today_logged;
    const prize = status.retention?.prize ?? null;
    const tickets = status.retention?.points ?? 0;
    const until = shortDate(status.retention?.ends_at ?? null);

    return (
        <View style={styles.card}>
            <Text style={styles.retentionTitle}>
                {t('Round two: {prize}').replace('{prize}', prize ?? t('a second prize'))}
            </Text>
            <Text style={styles.retentionBody}>
                {until
                    ? t('Every day you log until {date} is a ticket in the second draw.').replace('{date}', until)
                    : t('Every day you log is a ticket in the second draw.')}
            </Text>
            <Text style={styles.retentionTickets}>
                {t('{n} tickets so far').replace('{n}', fmt(tickets))}
            </Text>

            <View style={styles.retentionActionRow}>
                <TodayTick done={done} />
                <View style={styles.todayText}>
                    {done ? (
                        <Text style={styles.todayTitleOn}>{t("Today's ticket earned ✓")}</Text>
                    ) : (
                        <>
                            <Text style={styles.todayTitle}>{t("Today's ticket is waiting")}</Text>
                            <Text style={styles.todaySub}>{t('Log one spend for +1')}</Text>
                        </>
                    )}
                </View>
                {done ? null : (
                    <Pressable onPress={onLogSpend} style={styles.smallBtn} hitSlop={8} accessibilityRole="button">
                        <Text style={styles.smallBtnLabel}>{t('Log a spend')}</Text>
                    </Pressable>
                )}
            </View>
        </View>
    );
}

// ── Closed (past ends_at, no second draw running) ───────────────────────────

function ClosedBlock() {
    return (
        <View style={styles.card} testID="giveaway-closed">
            <Text style={styles.questsTitle}>{t('Entries closed')}</Text>
            <Text style={styles.questsSub}>{t("The draw happens soon. We'll message the winner in the app.")}</Text>
        </View>
    );
}

// ── Setup quests (one-time boosts) ───────────────────────────────────────────

/** A quest is TICKED only when the points are (or, inside the open window, are
 *  about to be) in the ledger. Before starts_at the server reports `ready` but
 *  refuses to award, and a tick next to a Quests column reading 0 would be the
 *  screen contradicting itself — so pre-window a satisfied quest is merely
 *  not-pressable, and the footer counts ticks. */
function questTicked(q: GiveawayQuest, phase: GiveawayPhase): boolean {
    return q.done || (q.ready && phase === 'main');
}

function QuestsBlock({ quests, phase, onPress }: {
    quests: GiveawayQuest[];
    phase: GiveawayPhase;
    onPress: (code: KnownQuestCode) => void;
}) {
    const rows = (quests ?? []).filter(isKnownQuest);
    if (rows.length === 0) return null;
    const doneCount = rows.filter((q) => questTicked(q, phase)).length;

    return (
        <View style={styles.card}>
            <Text style={styles.questsTitle}>{t('Setup quests')}</Text>
            <Text style={styles.questsSub}>{t('One-time boosts. Done ones stay done.')}</Text>
            <View style={styles.questList}>
                {rows.map((q, i) => (
                    <QuestRow
                        key={q.code}
                        quest={q}
                        ticked={questTicked(q, phase)}
                        last={i === rows.length - 1}
                        onPress={() => onPress(q.code)}
                    />
                ))}
            </View>
            <Text style={styles.questFoot}>
                {t('{k} of {n} done')
                    .replace('{k}', fmt(doneCount))
                    .replace('{n}', fmt(rows.length))}
            </Text>
        </View>
    );
}

function QuestRow({ quest, ticked, last, onPress }: {
    quest: KnownQuest;
    ticked: boolean;
    last: boolean;
    onPress: () => void;
}) {
    // A satisfied-but-unpaid quest (pre-window) is not a to-do either: sending
    // the user off to redo it would earn nothing.
    const satisfied = quest.done || quest.ready;
    const label = questLabel(quest.code);
    const body = (
        <>
            <Text style={[styles.questLabel, satisfied && styles.questLabelDone]} numberOfLines={2}>
                {label}
            </Text>
            <Text style={styles.questPoints}>{t('+{n}').replace('{n}', fmt(quest.points))}</Text>
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path
                    d={ticked ? 'M5 12.5l4.5 4.5L19 7.5' : 'M9 5l7 7-7 7'}
                    stroke={ticked ? accent.light : text.weekday}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </Svg>
        </>
    );

    if (satisfied) {
        return <View style={[styles.questRow, !last && styles.questRowRule]}>{body}</View>;
    }
    return (
        <Pressable
            onPress={onPress}
            style={[styles.questRow, !last && styles.questRowRule]}
            accessibilityRole="button"
            accessibilityLabel={label}
        >
            {body}
        </Pressable>
    );
}

// ── Invite block ─────────────────────────────────────────────────────────────

function InviteBlock({ status, onShare }: { status: GiveawayStatus; onShare: () => void }) {
    // "+5" in the design = a friend's five qualifying days at the server's
    // per-friend rate. Never a client-side scoring rule — both numbers come
    // from the giveaway function.
    const perFriend = status.referral.points_per_friend;
    const credited = status.referral.friends_credited;

    return (
        <View style={styles.card}>
            <View style={styles.inviteHead}>
                <Text style={styles.inviteTitle}>{t('Invite a friend')}</Text>
                <Text style={styles.invitePlus}>{t('+{n}').replace('{n}', fmt(perFriend))}</Text>
            </View>
            <Text style={styles.inviteSub}>
                {t('You earn a point for each of their first 5 days logging.')}
            </Text>
            {credited > 0 ? (
                <Text style={styles.creditedText}>
                    {t('{k} friends credited').replace('{k}', String(credited))}
                </Text>
            ) : null}
            <Pressable onPress={onShare} style={styles.btnOutline} accessibilityRole="button">
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <Path
                        d="M18 2a3 3 0 100 6 3 3 0 000-6zM6 9a3 3 0 100 6 3 3 0 000-6zm12 7a3 3 0 100 6 3 3 0 000-6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4"
                        stroke={accent.light}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </Svg>
                <Text style={styles.btnOutlineLabel}>{t('Share invite')}</Text>
            </Pressable>
        </View>
    );
}

// ── How it works ─────────────────────────────────────────────────────────────

function HowItWorks() {
    return (
        <View style={styles.card}>
            <Text style={styles.eyebrow}>{t('How it works')}</Text>
            <View style={styles.howList}>
                <HowRow points="+2" label={t('the moment you enter')} rule />
                <HowRow points="+1" label={t('every day you log a spend')} rule />
                <HowRow points="+1" label={t("for each of a friend's first 5 days")} rule />
                <HowRow points="+3–5" label={t('for each setup quest')} rule />
                <HowRow points="" label={t('Bonus points at 7, 14 and 30-day streaks')} />
            </View>
            <Text style={styles.howFoot}>
                {t('Every point is a ticket. The winner is drawn at random when it closes.')}
            </Text>
        </View>
    );
}

function HowRow({ points, label, rule }: { points: string; label: string; rule?: boolean }) {
    return (
        <View style={[styles.howRow, rule && styles.howRowRule]}>
            <Text style={styles.howPoints}>{points}</Text>
            <Text style={styles.howText}>{label}</Text>
        </View>
    );
}

// ── Leaderboard preview (top 3 + See all) ────────────────────────────────────

function LeaderboardPreview({ board, onSeeAll }: { board: GiveawayLeaderboard; onSeeAll: () => void }) {
    const top = board.top.slice(0, 3);

    return (
        <View style={styles.previewSection}>
            <View style={styles.previewHead}>
                <Text style={styles.sectionTitle}>{t('Leaderboard')}</Text>
                <Pressable onPress={onSeeAll} hitSlop={16} accessibilityRole="button">
                    <Text style={styles.linkText}>{t('See all')}</Text>
                </Pressable>
            </View>

            {top.length > 0 ? (
                <View style={styles.rowsCard}>
                    {top.map((row, i) => (
                        <PreviewRow key={row.user_id} row={row} last={i === top.length - 1} />
                    ))}
                </View>
            ) : (
                <Text style={styles.emptyRows}>{t('No entries yet — be the first.')}</Text>
            )}
        </View>
    );
}

function PreviewRow({ row, last }: { row: GiveawayLeaderboardRow; last: boolean }) {
    const meta = colourMeta(row.colour);
    const initial = (row.display_name.trim().charAt(0) || '?').toUpperCase();
    const rankColour = row.rank === 1 ? GOLD : row.rank === 2 ? SILVER : row.rank === 3 ? BRONZE : text.weekday;

    return (
        <View style={[styles.row, !last && styles.rowRule]}>
            <Text style={[styles.rowRank, { color: rankColour }]}>{fmt(row.rank)}</Text>
            <View style={[styles.avatar, { backgroundColor: meta.hex }]}>
                {row.avatar_url ? (
                    <Image source={{ uri: row.avatar_url }} style={styles.avatarImg} />
                ) : (
                    <Text style={[styles.avatarGlyph, { color: meta.ink }]}>{initial}</Text>
                )}
            </View>
            <Text style={styles.rowName} numberOfLines={1} translate={false}>{row.display_name}</Text>
            <View style={[styles.chip, { backgroundColor: meta.hex }]} />
            <Text style={styles.rowPts}>{fmt(row.points)}</Text>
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
                    <View key={i} style={[styles.row, i < 3 && styles.rowRule]}>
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

    headerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 12, height: 44 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    headerTitle: { flex: 1, color: text.primary, fontSize: 15, fontWeight: '700', textAlign: 'center', marginHorizontal: 8 },
    headerSpacer: { width: 34 },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, padding: 16, marginBottom: 12,
    },
    cardHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
    headRowValue: { color: text.secondary, fontSize: 12 },
    eyebrow: {
        color: text.weekday, fontSize: 9, fontWeight: '700',
        letterSpacing: 1.6, textTransform: 'uppercase',
    },
    linkText: { color: accent.light, fontSize: 12, fontWeight: '600' },

    ageGateText: { color: text.secondary, fontSize: 13, lineHeight: 19, marginTop: 10 },

    // Pitch card (pre-entry).
    pitchCard: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 20,
        marginBottom: 12, overflow: 'hidden',
    },
    pitchBody: { alignItems: 'flex-start' },
    pitchTitle: { color: text.bright, fontSize: 28, lineHeight: 33, fontWeight: '700', letterSpacing: -0.5, marginTop: 8 },
    pitchSub: { color: text.secondary, fontSize: 14, lineHeight: 20, marginTop: 8, maxWidth: 290 },
    pitchPhotoWrap: {
        marginTop: 22, borderRadius: 14,
        shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 24, shadowOffset: { width: 0, height: 18 },
        elevation: 8,
    },
    pitchFootRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, alignSelf: 'center' },
    pitchDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: accent.light },
    // flexShrink so the full schedule line wraps inside the card instead of
    // pushing past its padding (it is ~330pt at this size).
    pitchFoot: { color: text.secondary, fontSize: 12, flexShrink: 1, textAlign: 'center' },

    btnFill: {
        height: 52, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center', marginTop: 16,
        shadowColor: accent.base, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 },
        elevation: 4,
    },
    btnDisabled: { opacity: 0.5 },
    btnFillLabel: { color: accent.onAccent, fontSize: 16, fontWeight: '600' },
    consent: { color: text.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 10 },
    termsLinkBtn: { alignSelf: 'center', marginTop: 2, paddingVertical: 4, paddingHorizontal: 8 },
    termsLink: { color: accent.light, fontSize: 11, lineHeight: 16, textDecorationLine: 'underline' },

    // Hero card (entered).
    hero: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.accent,
        borderRadius: radius.panel, padding: 20, marginBottom: 12, overflow: 'hidden',
    },
    heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
    heroTopText: { flex: 1, minWidth: 0 },
    heroPointsRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 6 },
    heroPoints: { color: text.bright, fontFamily: moneyFont, fontSize: 52, letterSpacing: -1 },
    heroPointsLabel: { color: text.secondary, fontSize: 13 },
    heroMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
    heroRank: { color: accent.light, fontSize: 12, fontWeight: '600' },
    heroMeta: { color: text.muted, fontSize: 12 },
    metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: text.dayMuted },
    heroLid: {
        marginTop: 6, transform: [{ rotate: '-7deg' }],
        shadowColor: '#000', shadowOpacity: 0.7, shadowRadius: 20, shadowOffset: { width: 0, height: 16 },
        elevation: 8,
    },

    breakdownRow: {
        flexDirection: 'row', alignItems: 'stretch', marginTop: 18, paddingVertical: 12,
        borderTopWidth: 1, borderTopColor: border.divider,
        borderBottomWidth: 1, borderBottomColor: border.divider,
    },
    // Four columns, not three (Entry | Daily | Quests | Friends) — the value and
    // label both step down a size so "Friends" still fits on a 375pt screen.
    breakdownItem: { flex: 1, alignItems: 'center', paddingHorizontal: 2 },
    breakdownItemRule: { borderEndWidth: 1, borderEndColor: border.divider },
    breakdownValue: { color: text.primary, fontFamily: moneyFont, fontSize: 15 },
    breakdownLabel: {
        color: text.weekday, fontSize: 9, marginTop: 3,
        letterSpacing: 0.3, textTransform: 'uppercase',
    },

    pickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
    pickSwatch: { alignItems: 'center' },
    swatchLidSmall: { width: 26, height: 17, borderRadius: 5 },
    swatchRimSmall: { width: 26, height: 4, borderRadius: 2, marginTop: -1 },
    pickText: { flex: 1, minWidth: 0, color: text.secondary, fontSize: 12.5 },

    // Today block.
    todayCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
    todayIcon: {
        width: 38, height: 38, borderRadius: 12, backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },
    todayText: { flex: 1, minWidth: 0 },
    todayTitle: { color: text.primary, fontSize: 13.5, fontWeight: '700' },
    todayTitleOn: { color: accent.light, fontSize: 13.5, fontWeight: '700' },
    todaySub: { color: text.secondary, fontSize: 11.5, marginTop: 2 },
    smallBtn: {
        minHeight: 44, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14,
    },
    smallBtnLabel: { color: accent.onAccent, fontSize: 12.5, fontWeight: '600' },
    streakRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 },
    streakText: { color: accent.light, fontSize: 11.5, fontWeight: '600' },
    streakBonus: { color: text.muted, fontSize: 11.5 },

    // Retention block (second draw).
    retentionTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },
    retentionBody: { color: text.secondary, fontSize: 12.5, lineHeight: 18, marginTop: 6 },
    retentionTickets: { color: accent.light, fontFamily: moneyFont, fontSize: 13, marginTop: 10 },
    retentionActionRow: {
        flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingTop: 14,
        borderTopWidth: 1, borderTopColor: border.divider,
    },

    // Setup quests.
    questsTitle: { color: text.primary, fontSize: 14, fontWeight: '700' },
    questsSub: { color: text.secondary, fontSize: 12, lineHeight: 17, marginTop: 4 },
    questList: { marginTop: 6 },
    questRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 10 },
    questRowRule: { borderBottomWidth: 1, borderBottomColor: border.divider },
    questLabel: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13 },
    questLabelDone: { color: text.secondary },
    questPoints: { color: accent.light, fontFamily: moneyFont, fontSize: 12.5 },
    questFoot: { color: text.weekday, fontSize: 11, marginTop: 8 },

    // Invite block.
    inviteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    inviteTitle: { color: text.primary, fontSize: 14, fontWeight: '700' },
    invitePlus: { color: accent.light, fontFamily: moneyFont, fontSize: 13 },
    inviteSub: { color: text.secondary, fontSize: 12, lineHeight: 17, marginTop: 6 },
    creditedText: { color: text.weekday, fontSize: 11, marginTop: 6 },
    btnOutline: {
        height: 44, borderRadius: radius.control, backgroundColor: accent.wash,
        borderWidth: 1, borderColor: border.accentStrong,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12,
    },
    btnOutlineLabel: { color: accent.light, fontSize: 14, fontWeight: '600' },

    // How it works.
    howList: { marginTop: 4 },
    howRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
    howRowRule: { borderBottomWidth: 1, borderBottomColor: border.divider },
    howPoints: { width: 44, color: accent.light, fontFamily: moneyFont, fontSize: 15 },
    howText: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13.5 },
    howFoot: { color: text.weekday, fontSize: 11, lineHeight: 16, marginTop: 8 },

    // Leaderboard preview.
    previewSection: { marginTop: 6, marginBottom: 12 },
    previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, marginBottom: 10 },
    sectionTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },
    emptyRows: { color: text.secondary, fontSize: 12, textAlign: 'center', paddingVertical: 16 },

    rowsCard: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, paddingHorizontal: 14,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 11 },
    rowRule: { borderBottomWidth: 1, borderBottomColor: border.divider },
    rowRank: { width: 20, fontFamily: moneyFont, fontSize: 12 },
    avatar: {
        width: 32, height: 32, borderRadius: 16,
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    avatarImg: { width: '100%', height: '100%' },
    avatarGlyph: { fontSize: 12, fontWeight: '700' },
    rowName: { flex: 1, minWidth: 0, color: text.primary, fontSize: 13, fontWeight: '600' },
    chip: { width: 18, height: 12, borderRadius: 3 },
    rowPts: { minWidth: 30, textAlign: 'center', color: text.primary, fontFamily: moneyFont, fontSize: 13 },

    skGapLg: { marginTop: 14 },
    skRowBody: { flex: 1, minWidth: 0 },

    errorBox: {
        marginTop: 12, borderRadius: radius.control, padding: 12, gap: 10,
        backgroundColor: danger.wash, borderWidth: 1, borderColor: danger.border,
    },
    errorText: { color: danger.base, fontSize: 12 },
    retryBtn: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    retryLabel: { color: danger.base, fontSize: 12, fontWeight: '700' },
});
                                
