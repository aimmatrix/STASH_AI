import { useRouter } from 'expo-router';
/**
 * GoalProgressCard — the goals-list card.
 *
 * Ported from the "Goals Screen" design doc (claude.ai/design project
 * "Goals list redesign for STASH AI"): a compact, scannable card with a single
 * emerald accent. Replaces the previous 150px Lottie piggy-bank card with an
 * 8px progress bar so four goals fit on one screen instead of one and a half.
 *
 * Three card variants, in ascending priority: base → top goal → completed.
 *
 * Top goal is a single star beside the name: filled when this is the top goal,
 * outlined (and tappable) when it isn't. There is no separate "Set as top"
 * footer action and no "Top goal" badge — the star is the whole affordance.
 * Likewise "Shared" appears exactly once, in the footer row, never as a badge.
 *
 * Plus one orthogonal variant: EVENT (goals.kind = 'event'). An event is the
 * same row with a date and event framing, so it reuses this card wholesale —
 * same progress bar, same quick-add rails, same priority badge — and only
 * swaps the deadline line for the number an event actually turns on:
 * "£15/week to make it". See lib/goalEvents.ts.
 */
import { useEffect, useMemo } from 'react';
import { StyleSheet, View, ActivityIndicator } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Calendar, CalendarClock, Check, Star, Users } from 'lucide-react-native';
import { Pressable } from './Pressable';
// Shared dark-surface palette — see the note in PotBottomSheet.
import { C } from './chat/chatTokens';
import { Text } from './Text';
import { GoalPriorityChip } from './GoalPriorityChip';
import { formatMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';
import { Goal } from '../hooks/useGoals';
import { computeEventPace } from '../lib/goalDeadlines';
import { eventCountdownParts, isDatedGoal } from '../lib/goalEvents';
import { translateUiString } from '../lib/i18n/translationStore';

/** The three one-tap top-up amounts on every active card. */
const QUICK_ADD_AMOUNTS = [10, 25, 50] as const;

export interface GoalProgressCardProps {
    goal: Goal;
    currencySymbol?: string;
    currencyCode: string;
    /** Rendered inline on the deadline row ("· 3 sub-goals"). */
    subGoalCount?: number;
    /** Owner-only secondary actions. Members who joined a shared goal don't get them. */
    isOwner?: boolean;
    /** Which quick-add amount is in flight for THIS goal (null if none). */
    loadingAmount?: number | null;
    /** True while any quick-add on any card is running — disables every chip. */
    anyLoading?: boolean;
    onPress?: () => void;
    onQuickAdd?: (amount: number) => void;
    onCustomAdd?: () => void;
    onSetTopGoal?: () => void;
    onConvertToShared?: () => void;
    /** Completed cards only — routes to the goal detail screen's withdraw sheet. */
    onWithdraw?: () => void;
    /** Completed cards only. */
    onStartNewGoal?: () => void;
    accessibilityLabel?: string;
}

/**
 * "Aug 2026" + "4 mo left". Returns null for an unparseable date so a bad row
 * renders a card without a deadline rather than "Invalid Date".
 */
function formatDeadline(targetDate: string): { label: string; left: string } | null {
    const due = new Date(targetDate);
    if (Number.isNaN(due.getTime())) return null;

    const label = due.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    const days = Math.ceil((due.getTime() - Date.now()) / 86_400_000);

    let left: string;
    if (days < 0) left = translateUiString('Overdue');
    else if (days === 0) left = translateUiString('Due today');
    else if (days < 31) left = `${days} ${translateUiString(days === 1 ? 'day left' : 'days left')}`;
    else left = `${Math.round(days / 30.44)} ${translateUiString('mo left')}`;

    return { label, left };
}

/** "24 days" / "Tomorrow" / "Today" / "2 days ago" — the event countdown pill. */
function formatCountdown(daysLeft: number): string {
    const { text, count } = eventCountdownParts(daysLeft);
    return count === null ? translateUiString(text) : `${count} ${translateUiString(text)}`;
}

export function GoalProgressCard({
    goal,
    currencySymbol = '$',
    currencyCode,
    subGoalCount = 0,
    isOwner = true,
    loadingAmount = null,
    anyLoading = false,
    onPress,
    onQuickAdd,
    onCustomAdd,
    onSetTopGoal,
    onConvertToShared,
    onWithdraw,
    onStartNewGoal,
    accessibilityLabel,
}: GoalProgressCardProps) {
    const pct = Math.max(0, Math.min(100, Math.round(goal.percentage)));
    const completed = goal.target_amount > 0 && goal.current_amount >= goal.target_amount;
    const remaining = Math.max(0, goal.target_amount - goal.current_amount);
    const isTop = !!goal.is_top_goal;

    // Money is always formatted in the goal's OWN currency — a goal can be
    // denominated differently from the user's display currency.
    const router = useRouter();
    const goalCurrency = (goal.currency_code ?? currencyCode) as CurrencyCode;
    const goalSymbol = SUPPORTED_CURRENCIES[goal.currency_code as CurrencyCode]?.symbol ?? currencySymbol;

    const deadline = goal.target_date ? formatDeadline(goal.target_date) : null;

    // A goal with a day attached leads with the weekly gap instead of the plain
    // deadline label. Keyed on the DATE, not on `kind`: creation is now one form
    // with a date toggle, and the goals that predate that toggle already carry a
    // target_date they were never given a countdown for. Recomputed on every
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

    const barWidth = useSharedValue(pct);
    useEffect(() => {
        barWidth.value = withTiming(pct, { duration: 550, easing: Easing.bezier(0.22, 1, 0.36, 1) });
    }, [pct, barWidth]);
    const barAnimatedStyle = useAnimatedStyle(() => ({ width: `${barWidth.value}%` }));

    return (
        <Pressable
            style={[styles.card, isTop && styles.cardTop, completed && styles.cardCompleted]}
            onPress={onPress}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
        >
            {/* ---- Identity row: emoji · name + badges · percentage ---- */}
            <View style={styles.identityRow}>
                <View style={[styles.emojiTile, completed && styles.emojiTileCompleted]}>
                    <Text style={styles.emoji} translate={false}>{goal.emoji}</Text>
                </View>

                <View style={styles.identityText}>
                    <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1} translate={false}>{goal.name}</Text>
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
                        ) : (isOwner && !completed) ? (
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

                    {(completed || isDated || goal.priority === 'high' || goal.priority === 'medium') && (
                        <View style={styles.badgeRow}>
                            {/* Priority marker first — it's what decides where the
                                user's spare money goes, so it reads before the
                                descriptive badges. Renders nothing for LOW. */}
                            {!completed && <GoalPriorityChip priority={goal.priority} />}
                            {/* Countdown pill — the whole point of an event is
                                how close it is, so it outranks every descriptive
                                badge below. */}
                            {isDated && eventPace && goal.target_date && (
                                <View
                                    style={[
                                        styles.badge,
                                        eventPace.passed ? styles.badgeNeutral : styles.badgeEvent,
                                    ]}
                                >
                                    <CalendarClock
                                        color={eventPace.passed ? '#AEBCC7' : '#C4B5FD'}
                                        size={11}
                                        strokeWidth={2.1}
                                    />
                                    <Text
                                        style={eventPace.passed ? styles.badgeTextNeutral : styles.badgeTextEvent}
                                        translate={false}
                                    >
                                        {formatCountdown(eventPace.daysLeft)}
                                    </Text>
                                </View>
                            )}
                            {completed && (
                                <View style={[styles.badge, styles.badgeAccentStrong]}>
                                    <Check color="#34D399" size={12} strokeWidth={2.6} />
                                    <Text style={styles.badgeTextAccent}>Completed</Text>
                                </View>
                            )}
                        </View>
                    )}
                </View>

                <Text style={styles.pct} translate={false}>{pct}%</Text>
            </View>

            {/* ---- Progress ---- */}
            <View style={styles.barTrack}>
                <Animated.View style={[styles.barFill, completed && styles.barFillCompleted, barAnimatedStyle]} />
            </View>

            <View style={styles.amountsRow}>
                <Text style={styles.amounts} numberOfLines={1} translate={false}>
                    <Text style={styles.amountSaved} translate={false}>{formatMoney(goal.current_amount, goalCurrency)}</Text>
                    <Text style={styles.amountTarget} translate={false}> / {formatMoney(goal.target_amount, goalCurrency)}</Text>
                </Text>
                {completed ? (
                    <Text style={[styles.remaining, styles.remainingDone]}>Fully funded</Text>
                ) : (
                    <Text style={styles.remaining} translate={false}>
                        {pct === 0
                            ? `${formatMoney(remaining, goalCurrency)} ${translateUiString('to go')}`
                            : pct < 10
                                ? translateUiString("You've started — that's the hardest part 💪")
                                : pct < 25
                                    ? `${formatMoney(remaining, goalCurrency)} ${translateUiString('to go — building momentum')}`
                                    : pct < 50
                                        ? `${translateUiString('Quarter there already 🔥')} · ${formatMoney(remaining, goalCurrency)} ${translateUiString('to go')}`
                                        : pct < 75
                                            ? `${translateUiString('Over halfway!')} ${formatMoney(remaining, goalCurrency)} ${translateUiString('left')}`
                                            : `${translateUiString('Nearly there — just')} ${formatMoney(remaining, goalCurrency)} ${translateUiString('to go 🎯')}`}
                    </Text>
                )}
            </View>

            {/* ---- Event pace: the one number that matters ---- */}
            {isDated && eventPace && !eventPace.passed && !completed && (
                <View style={[styles.paceRow, eventPace.behind && styles.paceRowBehind]}>
                    <Text
                        style={[styles.paceText, eventPace.behind && styles.paceTextBehind]}
                        translate={false}
                    >
                        {eventPace.showWeekly
                            ? (eventPace.behind
                                // Behind the line it was created on: name the new
                                // number AND offer the other lever, so the card
                                // isn't just telling them off.
                                ? `${formatMoney(eventPace.perWeek, goalCurrency)}/${translateUiString('week now')} — ${translateUiString('needed to reach your target')}`
                                : `${formatMoney(eventPace.perWeek, goalCurrency)}/${translateUiString("week — you're on it 🔥")}`)
                            // Inside the last week a per-week figure is theatre —
                            // it's just the remaining amount with extra steps.
                            : `${formatMoney(eventPace.remaining, goalCurrency)} ${translateUiString('to go before the day')}`}
                    </Text>
                </View>
            )}

            {!completed && eventPace && (
                <Pressable accessibilityRole="button" style={styles.paceRow} onPress={(event) => {
                    event.stopPropagation();
                    router.push({ pathname: '/assistant/atlas', params: { ask: `Help me make a realistic plan for my goal ${goal.name}. I have saved ${formatMoney(goal.current_amount, goalCurrency)} of ${formatMoney(goal.target_amount, goalCurrency)}, with target date ${goal.target_date}. ${eventPace.passed ? 'The date has passed; help me choose a new date or retire the goal without losing my savings.' : `It needs ${formatMoney(eventPace.perWeek, goalCurrency)} per week now.`} Compare that with what I can afford after bills and other goals. Suggest a specific weekly amount and an alternative date if needed; explain the trade-off and ask before changing anything.` } } as never);
                }}><Text style={styles.paceText}>{eventPace.passed ? 'Date passed · discuss a new plan with Atlas' : 'Discuss this plan with Atlas →'}</Text></Pressable>
            )}

            {/* ---- Deadline · sub-goals ---- */}
            {(deadline || subGoalCount > 0) && (
                <View style={styles.metaRow}>
                    <Calendar color="#6C7E8C" size={14} strokeWidth={1.8} />
                    {deadline && (
                        <Text style={styles.metaText} translate={false}>
                            {/* Name the actual day — "Sat 22 Aug" is what the
                                user has in their head. The countdown ("24 days")
                                lives in the pill above, so it isn't repeated
                                here. Every dated goal gets this now, not just
                                the ones created through the old event form. */}
                            {goal.target_date
                                ? new Date(goal.target_date).toLocaleDateString(undefined, {
                                    weekday: 'short', day: 'numeric', month: 'short',
                                })
                                : `${deadline.label} · ${deadline.left}`}
                        </Text>
                    )}
                    {subGoalCount > 0 && (
                        <Text style={styles.metaTextDim} translate={false}>
                            {deadline ? '· ' : ''}{subGoalCount} {translateUiString(subGoalCount === 1 ? 'sub-goal' : 'sub-goals')}
                        </Text>
                    )}
                </View>
            )}

            {/* ---- Quick add (active goals only) ---- */}
            {!completed && !eventPace?.passed && (
                <View style={styles.actionRow}>
                    {QUICK_ADD_AMOUNTS.map((amount) => (
                        <Pressable
                            key={amount}
                            style={({ pressed }) => [
                                styles.quickAddBtn,
                                pressed && styles.quickAddBtnPressed,
                                anyLoading && styles.btnDisabled,
                            ]}
                            onPress={() => onQuickAdd?.(amount)}
                            disabled={anyLoading}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Quick add')} ${goalSymbol}${amount} ${translateUiString('to')} ${goal.name}`}
                        >
                            {loadingAmount === amount ? (
                                <ActivityIndicator size="small" color="#04140D" />
                            ) : (
                                <Text style={styles.quickAddBtnText} translate={false}>+{goalSymbol}{amount}</Text>
                            )}
                        </Pressable>
                    ))}
                    <Pressable
                        style={({ pressed }) => [styles.ghostBtn, pressed && styles.ghostBtnPressed]}
                        onPress={onCustomAdd}
                        disabled={anyLoading}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={`${translateUiString('Add custom amount to')} ${goal.name}`}
                    >
                        <Text style={styles.ghostBtnText}>Custom</Text>
                    </Pressable>
                </View>
            )}

            {/* ---- Completed: banner + withdraw / start again ---- */}
            {completed && (
                <>
                    <View style={styles.doneBanner}>
                        <Check color="#34D399" size={18} strokeWidth={2.4} />
                        <Text style={styles.doneBannerText}>Goal reached — brilliantly done.</Text>
                    </View>
                    {(onWithdraw || onStartNewGoal) && (
                        <View style={styles.actionRow}>
                            {onWithdraw && (
                                <Pressable
                                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.quickAddBtnPressed]}
                                    onPress={onWithdraw}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${translateUiString('Withdraw from')} ${goal.name}`}
                                >
                                    <Text style={styles.quickAddBtnText}>Withdraw</Text>
                                </Pressable>
                            )}
                            {onStartNewGoal && (
                                <Pressable
                                    style={({ pressed }) => [styles.ghostBtn, styles.ghostBtnWide, pressed && styles.ghostBtnPressed]}
                                    onPress={onStartNewGoal}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Start a new goal"
                                >
                                    <Text style={styles.ghostBtnText}>Start a new goal</Text>
                                </Pressable>
                            )}
                        </View>
                    )}
                </>
            )}

            {/* ---- Footer: sharing state, shown exactly once ----
                Shared goals show it to everyone (members included); only the
                owner of a solo goal gets the "Make shared" action. */}
            {(goal.is_shared || isOwner) && (
                <View style={styles.secondaryRow}>
                    {goal.is_shared ? (
                        <View style={styles.secondaryItem}>
                            <Users color="#34D399" size={15} strokeWidth={1.9} />
                            <Text style={styles.secondaryTextActive}>Shared</Text>
                        </View>
                    ) : (
                        <Pressable
                            style={styles.secondaryItem}
                            onPress={onConvertToShared}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Convert')} ${goal.name} ${translateUiString('to a shared goal')}`}
                        >
                            <Users color="#8DA0AE" size={15} strokeWidth={1.9} />
                            <Text style={styles.secondaryText}>Make shared</Text>
                        </Pressable>
                    )}
                </View>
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
    identityText: {
        flex: 1,
        minWidth: 0,
    },
    nameRow: {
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
    badgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 7,
    },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
    },
    badgeAccent: {
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderColor: 'rgba(16,185,129,0.35)',
    },
    badgeAccentStrong: {
        backgroundColor: 'rgba(16,185,129,0.14)',
        borderColor: 'rgba(16,185,129,0.4)',
    },
    badgeNeutral: {
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderColor: 'rgba(255,255,255,0.1)',
    },
    badgeTextAccent: {
        fontSize: 11,
        color: C.mintDim,
        fontFamily: 'Inter_600SemiBold',
    },
    badgeTextNeutral: {
        fontSize: 11,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    // Events read in violet rather than the emerald used for money state, so a
    // countdown never looks like progress.
    badgeEvent: {
        backgroundColor: 'rgba(139,92,246,0.14)',
        borderColor: 'rgba(139,92,246,0.4)',
    },
    badgeTextEvent: {
        fontSize: 11,
        color: '#C4B5FD',
        fontFamily: 'Inter_700Bold',
        fontVariant: ['tabular-nums'],
    },

    paceRow: {
        marginTop: 10,
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(139,92,246,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(139,92,246,0.26)',
    },
    paceRowBehind: {
        backgroundColor: 'rgba(245,158,11,0.1)',
        borderColor: 'rgba(245,158,11,0.32)',
    },
    paceText: {
        fontSize: 14,
        color: '#DDD3FE',
        fontFamily: 'Inter_700Bold',
    },
    paceTextBehind: {
        color: '#FCD34D',
    },
    pct: {
        fontSize: 20,
        color: C.mintDim,
        fontFamily: 'Inter_800ExtraBold',
        fontVariant: ['tabular-nums'],
        lineHeight: 22,
    },

    barTrack: {
        height: 8,
        borderRadius: 999,
        backgroundColor: 'rgba(148,163,184,0.12)',
        overflow: 'hidden',
        marginTop: 14,
        marginBottom: 10,
    },
    barFill: {
        height: '100%',
        backgroundColor: C.userBubble,
        borderRadius: 999,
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
        alignItems: 'baseline',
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
    amountTarget: {
        fontSize: 13,
        color: C.mutedDim,
        fontFamily: 'JetBrainsMono_500Medium',
    },
    remaining: {
        fontSize: 12.5,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    remainingDone: {
        color: C.mintDim,
    },

    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        marginTop: 11,
    },
    metaText: {
        fontSize: 12,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
    },
    metaTextDim: {
        fontSize: 12,
        color: C.mutedDim,
        fontFamily: 'Inter_400Regular',
    },

    actionRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 15,
    },
    quickAddBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        backgroundColor: C.userBubble,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        backgroundColor: C.userBubble,
        alignItems: 'center',
        justifyContent: 'center',
    },
    quickAddBtnPressed: {
        backgroundColor: '#0E9E70',
    },
    btnDisabled: {
        opacity: 0.55,
    },
    quickAddBtnText: {
        fontSize: 14,
        color: '#04140D',
        fontFamily: 'Inter_700Bold',
    },
    ghostBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
    },
    ghostBtnWide: {
        flex: 1.4,
    },
    ghostBtnPressed: {
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    ghostBtnText: {
        fontSize: 14,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },

    doneBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 15,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(16,185,129,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.3)',
    },
    doneBannerText: {
        flex: 1,
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_600SemiBold',
    },

    secondaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
        marginTop: 13,
        paddingTop: 13,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.05)',
    },
    secondaryItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        // Keeps the 44pt touch target without visually padding the row.
        paddingVertical: 6,
        marginVertical: -6,
    },
    secondaryText: {
        fontSize: 13,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    secondaryTextActive: {
        fontSize: 13,
        color: C.mintDim,
        fontFamily: 'Inter_600SemiBold',
    },
});
