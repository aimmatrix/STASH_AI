import { useUiLanguage } from '../lib/i18n/useUiLanguage';
import { isWhiteTheme } from '../lib/theme/applyTheme';
import { WHITE_GREEN, WHITE_INK, WHITE_RAISED } from '../lib/theme/themeColors';
import { useRouter } from 'expo-router';
/**
 * GoalProgressCard — the goals-list card.
 *
 * Simplified pass (design canvas "Goals Simplified"): a card carries only what
 * a user needs to decide whether to act on this goal — what it is, how far
 * along it is, and one way to put money in. Everything that used to explain,
 * congratulate or duplicate lives one tap deeper on the goal's own screen.
 *
 * Four lines, in this order:
 *   1. emoji · name · 🔥 (high priority only) · star (top goal) · %
 *   2. progress bar
 *   3. saved of target   ·   countdown / shared   ·   +
 *   4. Atlas — only when a dated goal gives Atlas something concrete to say.
 *
 * Deliberately gone: the priority chip (a bare flame says it), the countdown
 * pill, the "Completed" badge (the tick says it), the encouragement copy that
 * changed with every 10%, the pace block AND its separate Atlas link (now one
 * line), the deadline/sub-goal meta row, the +10/+25/+50 rail (the sheet owns
 * amounts now), the done banner with its two buttons, and the "Shared /
 * Make shared" footer.
 *
 * Four card variants, in ascending priority: base → top goal → date passed →
 * completed. A goal whose date has passed (Goals tab › Date passed) swaps the
 * percentage for the amber date it ended on, greys its bar (paused, not failed)
 * and swaps `+` for its one action, "New date".
 *
 * Top goal is a single star beside the name: filled when this is the top goal,
 * outlined (and tappable) when it isn't. The star is the whole affordance.
 */
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { CalendarClock, CalendarDays, Check, ChevronRight, Plus, Star, Users } from 'lucide-react-native';
import { Pressable } from './Pressable';
// Shared dark-surface palette — see the note in PotBottomSheet.
import { C } from './chat/chatTokens';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { Goal } from '../hooks/useGoals';
import { computeEventPace, isGoalPastDue } from '../lib/goalDeadlines';
import { goalPlanRoute } from '../lib/goalPlanRoute';
import { eventCountdownParts, isDatedGoal, goalDayForSave, parseGoalDay } from '../lib/goalEvents';
import { shortDayMonth } from '../lib/planCopy';
import { translateUiString } from '../lib/i18n/translationStore';
import { planSummaryLine } from '../lib/goalCoach/coach';
import { localDayKey, requiredPace, storedDateToKey, toMajor, toMinor } from '../lib/goalCoach/schedule';
import type { GoalPlan } from '../lib/goalCoach/types';

export interface GoalProgressCardProps {
    goal: Goal;
    currencyCode: string;
    /** Owner-only actions. Members who joined a shared goal don't get them. */
    isOwner?: boolean;
    onPress?: () => void;
    /** The `+` button — opens the add-savings sheet for this goal. */
    onAdd?: () => void;
    onSetTopGoal?: () => void;
    /** "New date" on a goal whose date has passed. Owners only. */
    onNewDate?: () => void;
    accessibilityLabel?: string;
    /** The viewer's accepted plan for this goal (lib/goalPlans), if any. */
    plan?: GoalPlan | null;
    /** A saving was recorded on this goal today, so the plan line shows the date after it. */
    recordedToday?: boolean;
}

/** "24 days" / "Tomorrow" / "Today" / "2 days ago" — the inline countdown. */
function formatCountdown(daysLeft: number): string {
    const { text, count } = eventCountdownParts(daysLeft);
    return count === null ? translateUiString(text) : `${count} ${translateUiString(text)}`;
}

/**
 * What a goal's card works out before drawing anything: its state, the weekly
 * pace, Atlas's one line and where tapping it goes, the accepted plan's
 * summary and the countdown. Shared by this card and the wide screen's large
 * goal (components/GoalHeroPane), so the two never disagree by a penny.
 */
export function useGoalCardFacts(goal: Goal, currencyCode: string, plan?: GoalPlan | null, recordedToday = false) {
    const pct = Math.max(0, Math.min(100, Math.round(goal.percentage)));
    const completed = goal.target_amount > 0 && goal.current_amount >= goal.target_amount;
    const passed = !completed && isGoalPastDue(goal);
    const endedOn = useMemo(() => {
        if (!passed) return null;
        const key = goalDayForSave(parseGoalDay(goal.target_date));
        return key ? shortDayMonth(key) : null;
    }, [passed, goal.target_date]);
    const isTop = !!goal.is_top_goal && !passed;

    // Money is always formatted in the goal's OWN currency — a goal can be
    // denominated differently from the user's display currency.
    const router = useRouter();
    useUiLanguage(); // Re-render generated copy when the active language changes.
    const goalCurrency = (goal.currency_code ?? currencyCode) as CurrencyCode;

    // A goal with a day attached carries a weekly number; recomputed on every
    // render — and therefore after every contribution — rather than cached,
    // because a stale weekly number is worse than no number at all.
    const isDated = isDatedGoal(goal);
    const eventPace = useMemo(
        () => (isDated
            ? computeEventPace({
                target_amount: goal.target_amount,
                current_amount: goal.current_amount,
                target_date: goal.target_date,
                created_at: goal.created_at,
                currency_code: goalCurrency,
            })
            : null),
        [isDated, goal.target_amount, goal.current_amount, goal.target_date, goal.created_at, goalCurrency],
    );

    // The weekly figure, worked out exactly as the goal screen's coach does
    // (lib/goalCoach requiredPace: weekly from today, deadline inclusive,
    // rounded UP to a minor unit), so the list and the goal never disagree by
    // a penny. computeEventPace's own perWeek rounds to nearest and counts
    // weeks differently; it still drives passed/showWeekly/behind.
    const perWeek = useMemo(() => {
        if (!eventPace || !eventPace.showWeekly) return eventPace?.perWeek ?? 0;
        const deadlineKey = storedDateToKey(goal.target_date);
        if (!deadlineKey) return eventPace.perWeek;
        const remainingMinor = Math.max(
            0,
            toMinor(goal.target_amount, goalCurrency) - toMinor(goal.current_amount, goalCurrency),
        );
        const req = requiredPace({
            remainingMinor,
            firstDueKey: localDayKey(new Date()),
            cadence: 'weekly',
            deadlineKey,
        });
        if (!req || req.deadlinePassed) return eventPace.perWeek;
        return toMajor(req.perContributionMinor, goalCurrency);
    }, [eventPace, goal.target_date, goal.target_amount, goal.current_amount, goalCurrency]);

    /**
     * The one sentence Atlas has to offer about this goal — the pace figure the
     * old violet block carried, now in Atlas's own voice because tapping it is
     * how you get the rest of the answer. Null means Atlas has nothing useful
     * to add, and the row doesn't render: an undated goal has no pace to speak
     * of, and a finished one needs no plan.
     */
    const atlasLine = (() => {
        // A passed goal's one move is "New date", on the card itself.
        if (completed || passed) return null;
        // Undated: no pace to invent, but a plan is still useful — pick an
        // amount and see when it would finish (or, shared, choose your part).
        if (!eventPace) {
            return goal.is_shared === true
                ? translateUiString('Choose your contribution and see the group plan')
                : translateUiString('Pick an amount and see when you’d finish');
        }
        if (eventPace.passed) return translateUiString("Date passed — let's set a new plan");
        if (!eventPace.showWeekly) {
            // Inside the last week a per-week figure is theatre — it's just the
            // remaining amount with extra steps.
            return `${formatMoney(eventPace.remaining, goalCurrency)} ${translateUiString('to go before the day')}`;
        }
        return eventPace.behind
            // Behind the line it was created on: name the new number rather than
            // telling them off — the tap is there to renegotiate it.
            ? `${formatMoney(perWeek, goalCurrency)}/${translateUiString('week now to make it')}`
            : `${formatMoney(perWeek, goalCurrency)}/${translateUiString('week keeps you on track')}`;
    })();

    // A shared goal opens its own group plan (nothing is posted anywhere); a
    // dated personal goal opens the 1:1 chat. lib/goalPlanRoute.ts decides.
    // navigate, not push: a double tap must land on ONE screen.
    const openAtlas = () => {
        // Undated personal goal: its own screen carries the coach ("Set my amount").
        if (!eventPace && goal.is_shared !== true) {
            router.navigate(`/(tabs)/goals/${goal.id}` as never);
            return;
        }
        router.navigate(goalPlanRoute({
            goal,
            currency: goalCurrency,
            perWeek,
            passed: eventPace?.passed ?? false,
        }) as never);
    };

    // An accepted plan replaces the pace line: one read-only summary row, not
    // another call to action (the goal's own screen carries the coaching).
    const planLine = useMemo(() => (plan && !passed
        ? planSummaryLine(plan, {
            id: goal.id,
            target_amount: goal.target_amount,
            current_amount: goal.current_amount,
            currency: goalCurrency,
        }, localDayKey(new Date()), undefined, recordedToday)
        : null), [plan, passed, goal.id, goal.target_amount, goal.current_amount, goalCurrency, recordedToday]);
    const shared = goal.is_shared === true;

    const countdown = !completed && !passed && isDated && eventPace && goal.target_date
        ? formatCountdown(eventPace.daysLeft)
        : null;
    const canAdd = !completed && !passed && !eventPace?.passed;

    return { pct, completed, passed, endedOn, isTop, goalCurrency, isDated, eventPace, perWeek, atlasLine, openAtlas, planLine, shared, countdown, canAdd };
}

export function GoalProgressCard({
    goal,
    currencyCode,
    isOwner = true,
    onPress,
    onAdd,
    onSetTopGoal,
    onNewDate,
    accessibilityLabel,
    plan,
    recordedToday = false,
}: GoalProgressCardProps) {
    const { pct, completed, passed, endedOn, isTop, goalCurrency, atlasLine, openAtlas, planLine, shared, countdown, canAdd } =
        useGoalCardFacts(goal, currencyCode, plan, recordedToday);

    const barWidth = useSharedValue(pct);
    useEffect(() => {
        barWidth.value = withTiming(pct, { duration: 550, easing: Easing.bezier(0.22, 1, 0.36, 1) });
    }, [pct, barWidth]);
    const barAnimatedStyle = useAnimatedStyle(() => ({ width: `${barWidth.value}%` }));
    // Larger text: the saved / target figures may take a second line rather than cut the target
    // to "£4…" beside the countdown and +. The default size keeps the one line it always had.
    const { fontScale } = useWindowDimensions();
    const amountLines = fontScale > 1 ? 2 : 1;
    // The Atlas line is a full sentence: give it a third line at large text instead of "…see t…".
    const atlasLines = fontScale > 1.2 ? 3 : 2;

    return (
        <Pressable
            style={[styles.card, isTop && styles.cardTop, completed && styles.cardCompleted]}
            onPress={onPress}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
        >
            {/* ---- Identity row: emoji · name · priority · star · percentage ---- */}
            <View style={styles.identityRow}>
                <View style={[styles.emojiTile, completed && styles.emojiTileCompleted]}>
                    <Text style={styles.emoji} translate={false}>{goal.emoji}</Text>
                </View>

                <View style={styles.nameRow}>
                    <Text style={styles.name} numberOfLines={2} translate={false}>{goal.name}</Text>

                    {/* Priority is a bare flame, and only for HIGH — the list
                        already sorts by priority, so badging every card would
                        make the signal worthless. Medium and low say nothing. */}
                    {!completed && !passed && goal.priority === 'high' && (
                        <Text
                            style={styles.priorityFlame}
                            translate={false}
                            accessible={true}
                            accessibilityLabel={translateUiString('High priority')}
                        >
                            🔥
                        </Text>
                    )}

                    {/* The star IS the top-goal control. Filled = this is the
                        top goal (static). Outlined = tap to make it the top
                        goal (owners only — members of a shared goal can't
                        reprioritise someone else's list). */}
                    {isTop ? (
                        <View
                            style={styles.starHit}
                            accessible={true}
                            accessibilityLabel={translateUiString('Top goal')}
                        >
                            <Star color="#34D399" size={17} fill="#34D399" strokeWidth={1.8} />
                        </View>
                    ) : (isOwner && !completed && !passed) ? (
                        <Pressable
                            style={({ pressed }) => [styles.starHit, pressed && styles.starHitPressed]}
                            onPress={(event) => {
                                event.stopPropagation();
                                onSetTopGoal?.();
                            }}
                            hitSlop={8}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Set')} ${goal.name} ${translateUiString('as top goal')}`}
                        >
                            <Star color="#8DA0AE" size={17} strokeWidth={1.8} />
                        </Pressable>
                    ) : null}
                </View>

                {/* A finished goal shows a tick where the percentage was — 100%
                    and a "Completed" badge said the same thing twice. */}
                {completed ? (
                    <View style={styles.doneTick} accessible={true} accessibilityLabel={translateUiString('Completed')}>
                        <Check color="#34D399" size={14} strokeWidth={2.6} />
                    </View>
                ) : passed ? (
                    endedOn ? (
                        <View style={styles.endedChip}>
                            <CalendarClock color={PASSED_AMBER} size={13} strokeWidth={2.1} />
                            <Text style={styles.endedChipText} translate={false}>{endedOn}</Text>
                        </View>
                    ) : null
                ) : (
                    <Text style={styles.pct} translate={false}>{pct}%</Text>
                )}
            </View>

            {/* ---- Progress ---- */}
            <View style={styles.barTrack}>
                <Animated.View style={[styles.barFill, isWhiteTheme() && { backgroundColor: WHITE_GREEN }, completed && styles.barFillCompleted, passed && styles.barFillPassed, barAnimatedStyle]} />
            </View>

            {/* ---- Money · state · add ---- */}
            <View style={styles.amountsRow}>
                <Text style={styles.amounts} numberOfLines={amountLines} translate={false}>
                    <Text style={[styles.amountSaved, passed && styles.amountSavedPassed]} translate={false}>{formatMoney(goal.current_amount, goalCurrency)}</Text>
                    <Text style={styles.amountTarget} translate={false}> {translateUiString('of')} {formatMoney(goal.target_amount, goalCurrency)}</Text>
                </Text>

                <View style={styles.metaActions}>
                    {/* Events read in violet rather than the emerald used for
                        money state, so a countdown never looks like progress. */}
                    {countdown && (
                        <View style={styles.metaItem}>
                            <CalendarClock color="#C4B5FD" size={13} strokeWidth={2.1} />
                            <Text style={styles.metaEvent} translate={false}>{countdown}</Text>
                        </View>
                    )}
                    {goal.is_shared && (
                        <View style={styles.metaItem}>
                            <Users color="#94A3B8" size={13} strokeWidth={2} />
                            <Text style={styles.metaShared}>Shared</Text>
                        </View>
                    )}
                    {passed && isOwner && onNewDate && (
                        <Pressable
                            style={({ pressed }) => [styles.newDateBtn, pressed && styles.newDateBtnPressed]}
                            onPress={(event) => {
                                event.stopPropagation();
                                onNewDate();
                            }}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('New date')}: ${goal.name}`}
                        >
                            <CalendarDays color={PASSED_AMBER} size={16} strokeWidth={2.2} />
                            <Text style={styles.newDateText}>New date</Text>
                        </Pressable>
                    )}
                    {canAdd && (
                        <Pressable
                            style={({ pressed }) => [styles.addBtn, isWhiteTheme() && { backgroundColor: WHITE_RAISED }, pressed && styles.addBtnPressed]}
                            onPress={(event) => {
                                event.stopPropagation();
                                onAdd?.();
                            }}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Add money to')} ${goal.name}`}
                        >
                            <Plus color={isWhiteTheme() ? WHITE_INK : '#04140D'} size={18} strokeWidth={2.4} />
                        </Pressable>
                    )}
                </View>
            </View>

            {/* ---- The accepted plan, read-only (personal goals) ---- */}
            {planLine && !shared ? (
                <View style={styles.planRow}>
                    <Text style={styles.atlasText} numberOfLines={atlasLines} translate={false}>{planLine}</Text>
                </View>
            ) : null}

            {/* ---- One planning row at most ----
                 Personal: Atlas's one line. Shared: "Group plan" — the viewer's
                 own commitment if they chose one, else the pace — opening the
                 goal's group plan. Navigation only; nothing is posted. */}
            {(shared ? (planLine ?? atlasLine) : (!planLine && atlasLine)) && (
                <Pressable
                    style={({ pressed }) => [styles.atlasRow, pressed && styles.atlasRowPressed]}
                    onPress={(event) => {
                        event.stopPropagation();
                        openAtlas();
                    }}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={shared
                        ? `${translateUiString('Open the group plan for')} ${goal.name}`
                        : `${translateUiString('Ask Atlas about')} ${goal.name}`}
                >
                    <Text style={styles.atlasName}>{shared ? translateUiString('Group plan') : 'Atlas'}</Text>
                    <Text style={styles.atlasText} numberOfLines={atlasLines} translate={false}>{shared ? (planLine ?? atlasLine) : atlasLine}</Text>
                    <ChevronRight color="#A5B4FC" size={14} strokeWidth={2} />
                </Pressable>
            )}
        </Pressable>
    );
}

/** Shared by the card and its loading skeleton so both stay the same shape. */
export const GOAL_CARD_TOKENS = {
    surface: C.surfaceLow,
    border: C.hairline,
    radius: 20,
    padding: 16,
} as const;

/** Date passed: amber says "needs a look" without the red of "failed". */
const PASSED_AMBER = '#FCD34D';
const PASSED_TINT = 'rgba(251,191,36,0.12)';

const styles = StyleSheet.create({
    card: {
        backgroundColor: GOAL_CARD_TOKENS.surface,
        borderWidth: 1,
        borderColor: GOAL_CARD_TOKENS.border,
        borderRadius: GOAL_CARD_TOKENS.radius,
        padding: GOAL_CARD_TOKENS.padding,
    },
    cardTop: {
        backgroundColor: '#142433',
        borderColor: 'rgba(16,185,129,0.3)',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.22,
        shadowRadius: 16,
        elevation: 5,
    },
    cardCompleted: {
        backgroundColor: '#102A20',
        borderColor: 'rgba(16,185,129,0.5)',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.32,
        shadowRadius: 18,
        elevation: 6,
    },

    identityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    emojiTile: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emojiTileCompleted: {
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderColor: 'rgba(16,185,129,0.3)',
    },
    emoji: {
        fontSize: 21,
        lineHeight: 26,
    },
    nameRow: {
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    name: {
        flexShrink: 1,
        fontSize: 16.5,
        color: C.onSurface,
        fontFamily: 'Inter_700Bold',
    },
    priorityFlame: {
        fontSize: 12,
        lineHeight: 16,
    },
    starHit: {
        // 17pt glyph inside a ~30pt box; hitSlop tops it up to 44pt so the
        // control is tappable without visually padding the name row.
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    starHitPressed: {
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    pct: {
        fontSize: 20,
        color: C.mintDim,
        fontFamily: 'Inter_800ExtraBold',
        fontVariant: ['tabular-nums'],
        lineHeight: 22,
    },
    doneTick: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.4)',
    },

    barTrack: {
        height: 8,
        borderRadius: 999,
        backgroundColor: 'rgba(148,163,184,0.12)',
        overflow: 'hidden',
        marginTop: 14,
        marginBottom: 12,
    },
    barFill: {
        height: '100%',
        backgroundColor: C.userBubble,
        borderRadius: 999,
    },
    barFillPassed: {
        backgroundColor: C.mutedDim,
    },
    barFillCompleted: {
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.55,
        shadowRadius: 5,
    },

    amountsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    amounts: {
        flexShrink: 1,
    },
    amountSaved: {
        fontSize: 15,
        color: C.onSurface,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    amountSavedPassed: {
        color: C.muted,
    },
    amountTarget: {
        fontSize: 13,
        color: C.mutedDim,
        fontFamily: 'JetBrainsMono_500Medium',
    },
    metaActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        flexShrink: 0,
    },
    metaItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    metaEvent: {
        fontSize: 12.5,
        color: '#C4B5FD',
        fontFamily: 'Inter_700Bold',
        fontVariant: ['tabular-nums'],
    },
    metaShared: {
        fontSize: 12.5,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    endedChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        height: 26,
        paddingHorizontal: 10,
        borderRadius: 13,
        backgroundColor: PASSED_TINT,
    },
    endedChipText: {
        fontSize: 12.5,
        color: PASSED_AMBER,
        fontFamily: 'Inter_700Bold',
    },
    newDateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        height: 44,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(251,191,36,0.4)',
        backgroundColor: PASSED_TINT,
    },
    newDateBtnPressed: {
        backgroundColor: 'rgba(251,191,36,0.2)',
    },
    newDateText: {
        fontSize: 14,
        color: PASSED_AMBER,
        fontFamily: 'Inter_700Bold',
    },
    addBtn: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: C.userBubble,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addBtnPressed: {
        backgroundColor: '#0E9E70',
    },

    atlasRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 14,
        paddingVertical: 6,
        // Marginned back out so the stripe hugs the text without padding the
        // card, while the row keeps a comfortable touch height.
        marginBottom: -6,
        paddingLeft: 10,
        borderLeftWidth: 2,
        borderLeftColor: C.aiStripe,
    },
    planRow: {
        marginTop: 14,
        paddingLeft: 10,
        // Keeps the words clear of the floating + at the bottom right of the list.
        paddingRight: 44,
        borderLeftWidth: 2,
        borderLeftColor: C.hairline,
    },
    atlasRowPressed: {
        borderLeftColor: C.aiAccent,
    },
    atlasName: {
        fontSize: 12.5,
        color: C.aiAccent,
        fontFamily: 'Inter_700Bold',
    },
    atlasText: {
        flex: 1,
        minWidth: 0,
        fontSize: 13,
        lineHeight: 18,
        color: C.muted,
        fontFamily: 'Inter_500Medium',
    },
});
