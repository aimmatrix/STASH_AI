import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { formatUiMoney } from '../../lib/i18n/formatting';
import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { translateUiString, fillTokens } from '../../lib/i18n/translationStore';
import {
    accent,
    border,
    moneyFont,
    surface,
    text as textToken,
} from '../../constants/designTokens';
import { buildDeadlineRows, type DeadlineGoalInput } from '../../lib/goalDeadlines';
import { Text } from '../Text';

const RING_SIZE = 46;
const RING_STROKE = 3;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Weeks-left threshold below which the countdown turns amber. */
const URGENT_WEEKS = 4;

function ProgressRing({ percentage, emoji }: { percentage: number; emoji: string }) {
    const clamped = Math.max(0, Math.min(100, percentage));
    return (
        <View style={styles.ringWrap}>
            <Svg width={RING_SIZE} height={RING_SIZE}>
                <Circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    stroke="rgba(148,163,184,0.16)"
                    strokeWidth={RING_STROKE}
                    fill="none"
                />
                <Circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    stroke={accent.base}
                    strokeWidth={RING_STROKE}
                    fill="none"
                    strokeDasharray={`${RING_CIRCUMFERENCE}`}
                    strokeDashoffset={RING_CIRCUMFERENCE * (1 - clamped / 100)}
                    strokeLinecap="round"
                    // Start the arc at 12 o'clock rather than 3.
                    transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
                />
            </Svg>
            <View style={styles.ringEmojiWrap} pointerEvents="none">
                <Text style={styles.ringEmoji}>{emoji}</Text>
            </View>
        </View>
    );
}

interface GoalDeadlinesCardProps {
    goals: DeadlineGoalInput[];
    currencyCode: string;
    /** Injectable for tests. */
    now?: Date;
}

export default function GoalDeadlinesCard({ goals, currencyCode, now }: GoalDeadlinesCardProps) {
    const language = useUiLanguage();
    const rows = useMemo(
        () => buildDeadlineRows(goals, currencyCode, now, language),
        [goals, currencyCode, now, language],
    );

    if (rows.length === 0) return null;

    return (
        <View style={styles.card} testID="goal-deadlines-card">
            <Text style={styles.cardTitle}>Goal Deadlines</Text>

            {rows.map((row, i) => (
                <View key={row.id}>
                    {i > 0 && <View style={styles.divider} />}
                    <View
                        style={styles.row}
                        testID={`goal-deadline-${row.id}`}
                        accessible
                        accessibilityLabel={
                            fillTokens(translateUiString(row.weeksLeft > 0
                                ? '{name}, {percent}% saved, due {date}. {countdown}'
                                : '{name}, {percent}% saved, overdue since {date}'), {
                                '{name}': row.name, '{percent}': row.percentage.toFixed(0), '{date}': row.dateLabel,
                                '{countdown}': translateUiString(row.weeksLeft === 1 ? '1 week left' : '{count} weeks left').replace('{count}', String(row.weeksLeft)),
                            })
                        }
                    >
                        <ProgressRing percentage={row.percentage} emoji={row.emoji} />

                        <View style={styles.rowBody}>
                            <View style={styles.rowLine}>
                                <Text style={styles.goalName} numberOfLines={1} translate={false}>
                                    {row.name}
                                </Text>
                                <Text style={styles.goalPercent}>{row.percentage.toFixed(0)}%</Text>
                            </View>

                            <View style={[styles.rowLine, styles.rowLineLower]}>
                                <Text style={styles.goalDate}>
                                    {row.dateLabel}
                                    {' · '}
                                    <Text
                                        style={
                                            row.weeksLeft <= URGENT_WEEKS
                                                ? styles.weeksUrgent
                                                : styles.weeksNormal
                                        }
                                    >
                                        {row.weeksLeft > 0 ? translateUiString(row.weeksLeft === 1 ? '1 week left' : '{count} weeks left').replace('{count}', String(row.weeksLeft)) : translateUiString('Overdue')}
                                    </Text>
                                </Text>
                                {row.perWeek > 0 && (
                                    <Text style={styles.goalPerWeek}>
                                        {translateUiString('{amount} per week').replace('{amount}', formatUiMoney(row.perWeek, row.currency, language))}
                                    </Text>
                                )}
                            </View>
                        </View>
                    </View>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: 18,
        paddingTop: 13,
        paddingHorizontal: 16,
        paddingBottom: 6,
    },
    cardTitle: {
        fontSize: 11.5,
        fontWeight: '600',
        letterSpacing: 1.4,
        textTransform: 'uppercase',
        color: textToken.muted,
        paddingBottom: 3,
    },
    divider: {
        height: 1,
        backgroundColor: border.divider,
        marginVertical: 2,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingVertical: 7,
    },
    ringWrap: {
        width: RING_SIZE,
        height: RING_SIZE,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ringEmojiWrap: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ringEmoji: {
        fontSize: 20,
    },
    rowBody: {
        flex: 1,
        minWidth: 0,
    },
    rowLine: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 10,
    },
    // Wraps: the date + countdown and the per-week amount share a line when
    // they fit, and the amount drops to its own line (right-aligned) when they
    // don't, instead of truncating "8 weeks left" to "8 week...".
    rowLineLower: {
        marginTop: 3,
        flexWrap: 'wrap',
        rowGap: 2,
    },
    goalName: {
        flexShrink: 1,
        fontSize: 15.5,
        fontWeight: '600',
        color: textToken.primary,
    },
    goalPercent: {
        fontSize: 15,
        fontWeight: '700',
        color: accent.light,
    },
    goalDate: {
        flexShrink: 1,
        fontSize: 12.5,
        color: textToken.secondary,
    },
    weeksNormal: {
        color: '#6f9c86',
    },
    weeksUrgent: {
        color: '#EF4444',
    },
    goalPerWeek: {
        marginLeft: 'auto',
        fontSize: 12.5,
        color: textToken.secondary,
        fontFamily: moneyFont,
    },
});
