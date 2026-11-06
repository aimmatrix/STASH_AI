/**
 * GoalHeroPane — the goal at the top of the Goals list, drawn large in the
 * fixed left column of a wide screen (an unfolded foldable, an iPad: see
 * app/(tabs)/goals/index.tsx). It is the same goal Home's top-goal tile shows,
 * with the same facts as its list card (useGoalCardFacts), laid out like Home's
 * left column: what is saved inside a ring, the countdown, Atlas's one line, and
 * one full-width "Add money to …" at the foot of the column.
 *
 * Returns the column's pieces as siblings so the column's own gap spaces them
 * and its spacer can push the button to the bottom.
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { CalendarClock, ChevronRight, Plus, Star, Users } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { C } from './chat/chatTokens';
import { GOAL_CARD_TOKENS, useGoalCardFacts } from './GoalProgressCard';
import { formatMoney } from '../constants/Currencies';
import type { Goal } from '../hooks/useGoals';
import { goalDayForSave, parseGoalDay } from '../lib/goalEvents';
import { pickedDateLabel } from '../lib/planCopy';
import { translateUiString } from '../lib/i18n/translationStore';
import type { GoalPlan } from '../lib/goalCoach/types';

const RING_SIZE = 200;
const RING_STROKE = 14;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2 - 1;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

export interface GoalHeroPaneProps {
    goal: Goal;
    currencyCode: string;
    plan?: GoalPlan | null;
    recordedToday?: boolean;
    /** Owner-only actions. Members who joined a shared goal don't get them. */
    isOwner?: boolean;
    onPress: () => void;
    onAdd: () => void;
    onSetTopGoal: () => void;
}

export function GoalHeroPane({ goal, currencyCode, plan, recordedToday = false, isOwner = true, onPress, onAdd, onSetTopGoal }: GoalHeroPaneProps) {
    const { pct, completed, passed, isTop, goalCurrency, atlasLine, openAtlas, planLine, shared, countdown, canAdd } =
        useGoalCardFacts(goal, currencyCode, plan, recordedToday);
    const remaining = Math.max(0, goal.target_amount - goal.current_amount);
    const dayKey = countdown ? goalDayForSave(parseGoalDay(goal.target_date)) : null;
    const atlasRowText = shared ? (planLine ?? atlasLine) : (!planLine ? atlasLine : null);

    return (
        <>
            <View style={styles.card} testID="goal-hero">
                {/* Name row opens the goal, like tapping its card on a phone. */}
                <Pressable
                    style={({ pressed }) => [styles.identityRow, pressed && styles.pressed]}
                    onPress={onPress}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`${goal.name}. ${shared ? translateUiString('Tap to view group') : translateUiString('Tap to view goal details')}`}
                >
                    <View style={styles.emojiTile}>
                        <Text style={styles.emoji} translate={false}>{goal.emoji}</Text>
                    </View>
                    <Text style={styles.name} numberOfLines={2} translate={false}>{goal.name}</Text>
                    {/* The star is the top-goal control, exactly as on the card. */}
                    {isTop ? (
                        <View style={styles.starHit} accessible={true} accessibilityLabel={translateUiString('Top goal')}>
                            <Star color="#34D399" size={18} fill="#34D399" strokeWidth={1.8} />
                        </View>
                    ) : (isOwner && !completed && !passed) ? (
                        <Pressable
                            style={({ pressed }) => [styles.starHit, pressed && styles.starHitPressed]}
                            onPress={(event) => {
                                event.stopPropagation();
                                onSetTopGoal();
                            }}
                            hitSlop={8}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Set')} ${goal.name} ${translateUiString('as top goal')}`}
                        >
                            <Star color="#8DA0AE" size={18} strokeWidth={1.8} />
                        </Pressable>
                    ) : null}
                    <ChevronRight color={C.muted} size={20} strokeWidth={2.2} />
                </Pressable>

                <View style={styles.ring}>
                    <Svg width={RING_SIZE} height={RING_SIZE} accessible={false}>
                        <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_RADIUS} fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth={RING_STROKE} />
                        {pct > 0 ? (
                            <Circle
                                cx={RING_SIZE / 2}
                                cy={RING_SIZE / 2}
                                r={RING_RADIUS}
                                fill="none"
                                stroke={C.userBubble}
                                strokeWidth={RING_STROKE}
                                strokeLinecap="round"
                                strokeDasharray={`${(RING_LENGTH * pct) / 100} ${RING_LENGTH}`}
                                transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
                            />
                        ) : null}
                    </Svg>
                    <View style={styles.ringCentre} accessible={true} accessibilityLabel={`${formatMoney(goal.current_amount, goalCurrency)} ${translateUiString('of')} ${formatMoney(goal.target_amount, goalCurrency)}`}>
                        <Text style={styles.saved} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} translate={false}>
                            {formatMoney(goal.current_amount, goalCurrency)}
                        </Text>
                        <Text style={styles.target} numberOfLines={1} translate={false}>
                            {translateUiString('of')} {formatMoney(goal.target_amount, goalCurrency)}
                        </Text>
                    </View>
                </View>

                <Text style={styles.caption} translate={false}>
                    <Text style={styles.captionPct} translate={false}>{pct}%</Text>
                    {remaining > 0 ? ` · ${translateUiString('{amount} to go').replace('{amount}', formatMoney(remaining, goalCurrency))}` : ''}
                </Text>
            </View>

            {countdown || shared || (planLine && !shared) || atlasRowText ? (
                <View style={styles.facts}>
                    {countdown ? (
                        <View style={styles.factRow}>
                            <CalendarClock color="#C4B5FD" size={18} strokeWidth={2} />
                            <Text style={styles.factEvent} translate={false}>
                                {dayKey ? `${countdown} · ${pickedDateLabel(dayKey)}` : countdown}
                            </Text>
                        </View>
                    ) : null}
                    {shared ? (
                        <View style={[styles.factRow, countdown ? styles.factDivider : null]}>
                            <Users color={C.muted} size={18} strokeWidth={2} />
                            <Text style={styles.factMuted}>Shared</Text>
                        </View>
                    ) : null}
                    {/* An accepted plan, read-only (personal goals). */}
                    {planLine && !shared ? (
                        <View style={[styles.factRow, countdown ? styles.factDivider : null]}>
                            <Text style={styles.factText} numberOfLines={2} translate={false}>{planLine}</Text>
                        </View>
                    ) : null}
                    {atlasRowText ? (
                        <Pressable
                            style={({ pressed }) => [styles.factRow, countdown || shared ? styles.factDivider : null, pressed && styles.pressed]}
                            onPress={openAtlas}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={shared
                                ? `${translateUiString('Open the group plan for')} ${goal.name}`
                                : `${translateUiString('Ask Atlas about')} ${goal.name}`}
                        >
                            <Text style={styles.atlasName}>{shared ? translateUiString('Group plan') : 'Atlas'}</Text>
                            <Text style={styles.factText} numberOfLines={2} translate={false}>{atlasRowText}</Text>
                            <ChevronRight color="#A5B4FC" size={16} strokeWidth={2.2} />
                        </Pressable>
                    ) : null}
                </View>
            ) : null}

            <View style={styles.spacer} />

            {canAdd ? (
                <Pressable
                    ph-label="goals.wide.add"
                    style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}
                    onPress={onAdd}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`${translateUiString('Add money to')} ${goal.name}`}
                >
                    <Plus color="#04140D" size={20} strokeWidth={2.6} />
                    <Text style={styles.addButtonText} numberOfLines={1} translate={false}>
                        {`${translateUiString('Add money to')} ${goal.name}`}
                    </Text>
                </Pressable>
            ) : null}
        </>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: GOAL_CARD_TOKENS.surface,
        borderWidth: 1,
        borderColor: GOAL_CARD_TOKENS.border,
        borderRadius: GOAL_CARD_TOKENS.radius,
        paddingHorizontal: 18,
        paddingTop: 10,
        paddingBottom: 18,
        gap: 10,
    },
    identityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        borderRadius: 14,
    },
    pressed: {
        opacity: 0.7,
    },
    emojiTile: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emoji: {
        fontSize: 26,
        lineHeight: 32,
    },
    name: {
        flexShrink: 1,
        fontSize: 24,
        letterSpacing: -0.3,
        color: C.onSurface,
        fontFamily: 'Inter_800ExtraBold',
    },
    starHit: {
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    starHitPressed: {
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    ring: {
        width: RING_SIZE,
        height: RING_SIZE,
        alignSelf: 'center',
        marginTop: 4,
    },
    ringCentre: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 28,
        gap: 2,
    },
    saved: {
        fontSize: 36,
        color: C.onSurface,
        fontFamily: 'JetBrainsMono_700Bold',
        fontVariant: ['tabular-nums'],
    },
    target: {
        fontSize: 13,
        color: C.muted,
        fontFamily: 'JetBrainsMono_500Medium',
    },
    caption: {
        textAlign: 'center',
        fontSize: 15,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    captionPct: {
        color: C.mintDim,
        fontFamily: 'Inter_800ExtraBold',
    },
    facts: {
        backgroundColor: GOAL_CARD_TOKENS.surface,
        borderWidth: 1,
        borderColor: GOAL_CARD_TOKENS.border,
        borderRadius: 16,
        paddingHorizontal: 16,
    },
    factRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 48,
        paddingVertical: 8,
    },
    factDivider: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: 'rgba(148,163,184,0.18)',
    },
    factEvent: {
        flex: 1,
        fontSize: 15,
        color: '#C4B5FD',
        fontFamily: 'Inter_600SemiBold',
    },
    factMuted: {
        flex: 1,
        fontSize: 15,
        color: C.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    factText: {
        flex: 1,
        fontSize: 15,
        lineHeight: 20,
        color: C.onSurface,
        fontFamily: 'Inter_500Medium',
    },
    atlasName: {
        fontSize: 15,
        color: '#A5B4FC',
        fontFamily: 'Inter_700Bold',
    },
    spacer: {
        flexGrow: 1,
    },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 56,
        paddingHorizontal: 18,
        borderRadius: 16,
        backgroundColor: C.userBubble,
    },
    addButtonPressed: {
        backgroundColor: '#0E9E70',
    },
    addButtonText: {
        flexShrink: 1,
        color: '#04140D',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
});
