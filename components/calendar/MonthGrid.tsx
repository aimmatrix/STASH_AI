import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { WHITE_GOAL_DOT } from '../../lib/theme/themeColors';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, border, surface, text as textToken, mark as markToken } from '../../constants/designTokens';
import {
    buildMonthCells,
    describeDay,
    selectDots,
    type MarkKind,
    type MarkMap,
} from '../../lib/calendarMarks';
import { toDateString } from '../../utils/paydayLogic';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { useUiLanguage } from '../../lib/i18n/useUiLanguage';

// Re-exported so screens can pull the grid and its types from one place.
export type { MarkKind, MarkMap };

const WEEKDAYS = [
    { short: 'Sun', full: 'Sunday' },
    { short: 'Mon', full: 'Monday' },
    { short: 'Tue', full: 'Tuesday' },
    { short: 'Wed', full: 'Wednesday' },
    { short: 'Thu', full: 'Thursday' },
    { short: 'Fri', full: 'Friday' },
    { short: 'Sat', full: 'Saturday' },
] as const;

interface MonthGridProps {
    /** Any date within the month to display. */
    viewMonth: Date;
    marks: MarkMap;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    /** Optional — when omitted, day cells are inert text rather than buttons. */
    onSelectDay?: (date: Date) => void;
    /** Injectable for tests; defaults to the real today. */
    today?: Date;
    testID?: string;
}

export default function MonthGrid({
    viewMonth,
    marks,
    onPrevMonth,
    onNextMonth,
    onSelectDay,
    today,
    testID,
}: MonthGridProps) {
    const language = useUiLanguage();
    const cells = useMemo(() => buildMonthCells(viewMonth), [viewMonth]);
    const todayStr = toDateString(today ?? new Date());
    const monthLabel = viewMonth.toLocaleDateString(language, { month: 'long', year: 'numeric' });

    return (
        <View style={styles.card} testID={testID}>
            <View style={styles.header}>
                <Pressable
                    onPress={onPrevMonth}
                    style={({ pressed }) => [styles.navTouchTarget, pressed && styles.navPressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Previous month"
                >
                    <View style={styles.navButton}>
                        <ChevronLeft size={18} color="#9fb0c4" />
                    </View>
                </Pressable>

                <Text style={styles.monthTitle} accessibilityRole="header">
                    {monthLabel}
                </Text>

                <Pressable
                    onPress={onNextMonth}
                    style={({ pressed }) => [styles.navTouchTarget, pressed && styles.navPressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Next month"
                >
                    <View style={styles.navButton}>
                        <ChevronRight size={18} color="#9fb0c4" />
                    </View>
                </Pressable>
            </View>

            <View style={styles.weekdayRow}>
                {WEEKDAYS.map((w, index) => (
                    <View key={w.short} style={styles.cell}>
                        {/* The full name is for VoiceOver; sighted users get the abbreviation. */}
                        <Text style={styles.weekdayText} accessibilityLabel={new Date(2026, 0, 4 + index).toLocaleDateString(language, { weekday: 'long' })}>
                            {new Date(2026, 0, 4 + index).toLocaleDateString(language, { weekday: 'short' })}
                        </Text>
                    </View>
                ))}
            </View>

            <View style={styles.grid}>
                {cells.map(({ date, outside }) => {
                    const dateStr = toDateString(date);
                    const isToday = dateStr === todayStr;
                    const kinds = marks[dateStr] ?? [];
                    // Outside days are padding — showing their dots would imply
                    // events belong to a month that isn't on screen.
                    const dots = outside ? [] : selectDots(kinds);
                    const labelKinds = isToday && !kinds.includes('today') ? [...kinds, 'today' as MarkKind] : kinds;
                    const label = describeDay(dateStr, outside ? [] : labelKinds, language);

                    const body = (
                        <>
                            <View
                                testID={`day-pill-${dateStr}`}
                                style={[
                                    styles.pill,
                                    isToday && !outside && styles.pillToday,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.dayText,
                                        outside && styles.dayTextOutside,
                                        isToday && !outside && styles.dayTextToday,
                                    ]}
                                >
                                    {date.getDate()}
                                </Text>
                            </View>
                            <View style={styles.dotRow}>
                                {dots.map((kind) => (
                                    <View
                                        key={kind}
                                        style={[
                                            styles.dot,
                                            kind === 'intended'
                                                ? styles.dotIntended
                                                : { backgroundColor: isWhiteTheme() && kind === 'goal' ? WHITE_GOAL_DOT : markToken[kind as keyof typeof markToken] },
                                        ]}
                                    />
                                ))}
                            </View>
                        </>
                    );

                    if (onSelectDay && !outside) {
                        return (
                            <Pressable
                                key={dateStr}
                                testID={`day-${dateStr}`}
                                style={({ pressed }) => [styles.cell, pressed && styles.cellPressed]}
                                onPress={() => onSelectDay(date)}
                                accessibilityRole="button"
                                accessibilityLabel={label}
                            >
                                {body}
                            </Pressable>
                        );
                    }

                    return (
                        <View
                            key={dateStr}
                            testID={`day-${dateStr}`}
                            style={styles.cell}
                            accessible={!outside}
                            accessibilityLabel={outside ? undefined : label}
                        >
                            {body}
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: 18,
        paddingVertical: 16,
        paddingHorizontal: 14,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    // The design draws a 34pt control, but a tappable control has to clear 44pt.
    // The target is 44pt and transparent; the 34pt box inside is what's seen.
    // The negative margin pulls the visible box back to the design's position.
    navTouchTarget: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        marginHorizontal: -5,
    },
    navPressed: {
        opacity: 0.6,
    },
    navButton: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: surface.subtle,
        alignItems: 'center',
        justifyContent: 'center',
    },
    monthTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: textToken.primary,
    },
    weekdayRow: {
        flexDirection: 'row',
        marginBottom: 6,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        rowGap: 4,
    },
    cell: {
        // Seven equal columns. flexBasis rather than flex so wrapping is exact.
        flexBasis: '14.2857%',
        alignItems: 'center',
        paddingVertical: 2,
        gap: 4,
    },
    cellPressed: {
        opacity: 0.6,
    },
    weekdayText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: textToken.weekday,
        textAlign: 'center',
    },
    pill: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        // A transparent border keeps today's 1.5px ring from nudging the
        // number off-centre when it appears.
        borderWidth: 1.5,
        borderColor: 'transparent',
    },
    pillToday: {
        backgroundColor: accent.todayFill,
        borderColor: accent.base,
    },
    dayText: {
        fontSize: 15,
        fontWeight: '500',
        color: textToken.day,
    },
    dayTextOutside: {
        color: textToken.dayMuted,
    },
    dayTextToday: {
        color: textToken.today,
        fontWeight: '600',
    },
    dotRow: {
        flexDirection: 'row',
        gap: 3,
        // Reserved whether or not dots are present, so rows stay aligned.
        height: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    dotIntended: {
        backgroundColor: 'transparent',
        borderWidth: 1.5,
        borderColor: markToken.intended,
    },
});
