// components/onboarding/plan/ui/PlanCalendar.tsx
//
// The vNext date question's calendar: the swipe flow's inline grid (the owner
// liked it), with every day a 44pt+ button whose label is the whole date (year
// included when it is not this year), so VoiceOver/TalkBack users never rely on
// a bare number. Days that cannot be chosen (today and earlier, or past the
// plan's maximum) are disabled, never refused after the tap.

import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { accent, text as textToken, border, surface } from '../../../../constants/designTokens';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { habitCalendar } from '../../../../lib/plan/swipeV3';
import { addDaysIso } from '../../../../lib/plan/planMath';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { planStyles as p } from './planStyles';

/** Seven columns on a 375pt phone: past ~1.3x a two-digit date wraps. */
const CALENDAR_FONT_CAP = 1.3;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "Friday 30 October", or "Friday 1 January 2027" when the year is not today's. */
export function formatPlanDate(iso: string, language: string, today: string): string {
    const date = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(date.getTime())) return iso;
    const withYear = iso.slice(0, 4) !== today.slice(0, 4);
    try {
        return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
            weekday: 'long', day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}),
        }).format(date);
    } catch {
        return iso;
    }
}

export function PlanCalendar({ today, selected, maxDays, language, onPick }: {
    today: string;
    selected: string | null;
    maxDays: number;
    language: string;
    onPick: (iso: string) => void;
}) {
    const { fontScale = 1 } = useWindowDimensions();
    const lastDay = addDaysIso(today, maxDays);
    const [weeks, setWeeks] = React.useState(() => {
        if (!selected) return 6;
        const diff = (Date.parse(`${selected}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000;
        return Math.min(26, Math.max(6, Math.ceil(diff / 42) * 6));
    });
    const cells = habitCalendar(today, weeks);
    const cellHeight = Math.max(48, 38 * Math.min(fontScale, CALENDAR_FONT_CAP));
    return (
        <View style={styles.wrap}>
            <View style={styles.card}>
                <View style={styles.grid} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    {WEEKDAYS.map((day) => (
                        <View key={day} style={styles.cell}>
                            <Text style={styles.weekday} maxFontSizeMultiplier={CALENDAR_FONT_CAP} numberOfLines={1} translate={false}>
                                {translateUiString(day).slice(0, 1)}
                            </Text>
                        </View>
                    ))}
                </View>
                <View style={styles.grid}>
                    {cells.map((iso, index) => {
                        const disabled = iso <= today || iso > lastDay;
                        const date = new Date(`${iso}T12:00:00`);
                        const chosen = iso === selected;
                        const month = date.getDate() === 1 || index === 0
                            ? new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { month: 'short' }).format(date) : '';
                        return (
                            <Pressable
                                key={iso}
                                style={[styles.cell, { minHeight: cellHeight }]}
                                disabled={disabled}
                                onPress={() => onPick(iso)}
                                accessibilityRole="button"
                                accessibilityLabel={formatPlanDate(iso, language, today)}
                                accessibilityState={{ selected: chosen, disabled }}
                                testID={`plan-day-${iso}`}
                            >
                                <View style={[styles.disc, chosen && styles.discChosen]}>
                                    {month !== '' ? (
                                        <Text translate={false} numberOfLines={1} maxFontSizeMultiplier={CALENDAR_FONT_CAP} style={[styles.month, chosen && styles.onChosen]}>{month}</Text>
                                    ) : null}
                                    <Text translate={false} numberOfLines={1} maxFontSizeMultiplier={CALENDAR_FONT_CAP} style={[p.labelPrimary, disabled && styles.past, chosen && styles.onChosen]}>
                                        {date.getDate()}
                                    </Text>
                                </View>
                            </Pressable>
                        );
                    })}
                </View>
            </View>
            {weeks < 26 ? (
                <Pressable onPress={() => setWeeks((n) => Math.min(26, n + 6))} style={styles.more} accessibilityRole="button" accessibilityLabel="Show later dates">
                    <Text style={p.labelAccent}>Show later dates</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 4 },
    card: { padding: 8, borderRadius: 20, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: '14.285714%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    weekday: { fontSize: 13, color: textToken.secondary },
    disc: { minWidth: 38, minHeight: 40, borderRadius: 22, padding: 4, alignItems: 'center', justifyContent: 'center' },
    discChosen: { backgroundColor: accent.base },
    onChosen: { color: accent.onAccent, fontWeight: '700' },
    past: { color: '#4b5768' },
    month: { fontSize: 9, color: accent.light },
    more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});

export default PlanCalendar;
