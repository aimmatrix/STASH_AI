// components/onboarding/plan/ui/PlanCalendar.tsx
//
// The vNext date question's calendar: the swipe flow's inline grid (the owner
// liked it), with every day a 44pt+ button whose label is the whole date (year
// included when it is not this year), so VoiceOver/TalkBack users never rely on
// a bare number. Days that cannot be chosen (today and earlier, or past the
// plan's maximum) are disabled, never refused after the tap.

import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { accent, text as textToken, border, surface } from '../../../../constants/designTokens';
import { hapticSelection } from '../../../../lib/haptics';
import { habitCalendar } from '../../../../lib/plan/swipeV3';
import { addDaysIso } from '../../../../lib/plan/planMath';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { POP } from './motion';
import { formatPlanDate } from './planDate';
import { planStyles as p } from './planStyles';
import { useReducedMotion } from './useReducedMotion';

/** Seven columns on a 375pt phone: past ~1.3x a two-digit date wraps. */
const CALENDAR_FONT_CAP = 1.3;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The chosen day's circle starts a little small and springs to full size. */
const POP_FROM = 0.86;

/**
 * The chosen day's circle. When it appears because the person just picked it,
 * it springs from slightly small to full size (POP); under Reduce Motion, or
 * when it is simply drawn because the date was already chosen, it is just there.
 */
function ChosenDisc({ pop, children }: { pop: boolean; children: React.ReactNode }) {
    const reduceMotion = useReducedMotion();
    const springs = pop && !reduceMotion;
    const scale = useSharedValue(springs ? POP_FROM : 1);
    React.useEffect(() => {
        scale.value = springs ? withSpring(1, POP) : 1;
    }, [springs, scale]);
    const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
    return <Animated.View style={[styles.disc, styles.discChosen, animatedStyle]}>{children}</Animated.View>;
}

export function PlanCalendar({ today, selected, maxDays, language, onPick }: {
    today: string;
    selected: string | null;
    maxDays: number;
    language: string;
    onPick: (iso: string) => void;
}) {
    const { fontScale = 1 } = useWindowDimensions();
    // Only a day picked on THIS screen visit pops; coming back to a chosen date does not.
    const [picked, setPicked] = React.useState(false);
    const lastDay = addDaysIso(today, maxDays);
    const [weeks, setWeeks] = React.useState(() => {
        if (!selected) return 6;
        const diff = (Date.parse(`${selected}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000;
        return Math.min(26, Math.max(6, Math.ceil(diff / 42) * 6));
    });
    const cells = habitCalendar(today, weeks);
    // The locale's own narrow weekday names (as MonthGrid does). The first letter of the translated
    // name was "ا" for every day in Arabic, where each name starts with "ال".
    const locale = !language || language === 'en' ? 'en-GB' : language;
    const weekdayInitials = WEEKDAYS.map((day, i) => ({
        key: day,
        // 22 June 2026 is a Monday: the grid stays Monday-first in every language.
        label: new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2026, 5, 22 + i)),
    }));
    const cellHeight = Math.max(48, 38 * Math.min(fontScale, CALENDAR_FONT_CAP));
    return (
        <View style={styles.wrap}>
            <View style={styles.card}>
                <View style={styles.grid} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    {weekdayInitials.map(({ key, label }) => (
                        <View key={key} style={styles.cell}>
                            <Text style={styles.weekday} maxFontSizeMultiplier={CALENDAR_FONT_CAP} numberOfLines={1} translate={false}>
                                {label}
                            </Text>
                        </View>
                    ))}
                </View>
                <View style={styles.grid}>
                    {cells.map((iso, index) => {
                        const disabled = iso <= today || iso > lastDay;
                        const date = new Date(`${iso}T12:00:00`);
                        const chosen = iso === selected;
                        const isToday = iso === today && !chosen;
                        const month = date.getDate() === 1 || index === 0
                            ? new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { month: 'short' }).format(date) : '';
                        const face = (
                            <>
                                {month !== '' ? (
                                    <Text translate={false} numberOfLines={1} maxFontSizeMultiplier={CALENDAR_FONT_CAP} style={[styles.month, chosen && styles.onChosen]}>{month}</Text>
                                ) : null}
                                <Text translate={false} numberOfLines={1} maxFontSizeMultiplier={CALENDAR_FONT_CAP} style={[p.labelPrimary, disabled && styles.past, chosen && styles.onChosen]}>
                                    {date.getDate()}
                                </Text>
                            </>
                        );
                        return (
                            <Pressable
                                key={iso}
                                style={[styles.cell, { minHeight: cellHeight }]}
                                disabled={disabled}
                                onPress={() => {
                                    // One selection tick for choosing a value; the pop is skipped under Reduce Motion, the tick is not.
                                    hapticSelection();
                                    setPicked(true);
                                    onPick(iso);
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={formatPlanDate(iso, language, today)}
                                accessibilityState={{ selected: chosen, disabled }}
                                testID={`plan-day-${iso}`}
                            >
                                {chosen ? <ChosenDisc pop={picked}>{face}</ChosenDisc> : <View style={[styles.disc, isToday && styles.discToday]} testID={isToday ? 'plan-today-ring' : undefined}>{face}</View>}
                            </Pressable>
                        );
                    })}
                </View>
            </View>
            {weeks < 26 ? (
                <Pressable onPress={() => setWeeks((n) => Math.min(26, n + 6))} style={styles.more} accessibilityRole="button" accessibilityLabel="Show later dates">
                    <Text style={p.quietLink}>Show later dates</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 4 },
    card: {
        padding: 8, borderRadius: 20, borderWidth: 1, borderColor: border.hairline,
        borderTopColor: 'rgba(255,255,255,0.07)', backgroundColor: surface.flowCard,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: '14.285714%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    weekday: { fontSize: 13, color: textToken.secondary },
    // Every disc carries the same transparent ring width, so today's ring never shifts a number.
    disc: { minWidth: 44, minHeight: 44, borderRadius: 22, padding: 2, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    // Today, when it is not the chosen day: a 1.5pt accent.deep ring, 5:1 on the card (the old border.accent was a 16% wash,
    // about 1.3:1, so today was effectively unmarked). The cell itself stays disabled.
    discToday: { borderColor: accent.deep },
    discChosen: { backgroundColor: accent.base },
    onChosen: { color: accent.onAccent, fontWeight: '700' },
    // Still clearly "not available", but readable (2.9:1 on the card, up from 1.9:1).
    past: { color: '#55627a' },
    month: { fontSize: 12, lineHeight: 16, color: accent.light },
    more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});

export default PlanCalendar;
