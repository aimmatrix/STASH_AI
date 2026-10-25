// components/onboarding/plan/ui/MonthGrid.tsx
//
// The month calendar shared by the date sheet and the payment sheet. Weeks run
// Monday-first, dates before today are inert, and picking never auto-advances —
// both sheets have an explicit Save.
//
// Dates are plain YYYY-MM-DD calendar strings end to end. `goals.target_date`
// taught this codebase that turning a local date into a timestamp shifts a day
// for anyone on a positive UTC offset, so nothing here ever becomes a Date at
// rest — only transiently, to walk the grid.

import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useMemo, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    accent,
    surface,
    text as textToken,
    type as typeToken,
} from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { formatPlanDate } from './planDate';
import { getActiveTranslationLanguage, subscribeActiveLanguage } from '../../../../lib/i18n/translationStore';
import { isRtlLanguage } from '../../../../constants/i18n/languages';



export interface MonthGridProps {
    /** Full year, e.g. 2026. */
    year: number;
    /** 1-12. */
    month: number;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    /** YYYY-MM-DD, or null when nothing is picked yet. */
    selected: string | null;
    /** YYYY-MM-DD. Highlighted, and the earliest selectable day. */
    today: string;
    onPick: (iso: string) => void;
    /** YYYY-MM-DD. When given, later days are inert too (a date that must fall inside a period). */
    max?: string;
    /** The payment sheet's grid is a touch shorter to fit beside its fields. */
    compact?: boolean;
}

export function MonthGrid({
    year,
    month,
    onPrevMonth,
    onNextMonth,
    selected,
    today,
    onPick,
    max,
    compact = false,
}: MonthGridProps) {
    const language = useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
    const isRtl = isRtlLanguage(language);
    const PreviousIcon = isRtl ? ChevronRight : ChevronLeft;
    const NextIcon = isRtl ? ChevronLeft : ChevronRight;
    const locale = !language || language === 'en' ? 'en-GB' : language;
    const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
        .format(new Date(year, month - 1, 15));
    // 22 June 2026 is a Monday: keep the existing Monday-first grid in every language.
    const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'narrow' })
        .format(new Date(2026, 5, 22 + i)));
    const cells = useMemo(() => buildMonth(year, month), [year, month]);

    return (
        <View style={styles.root}>
            <View style={[styles.nav, isRtl && styles.rowRTL]}>
                <Pressable
                    style={[styles.navButton, compact && styles.navButtonCompact]}
                    onPress={onPrevMonth}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Previous month"
                >
                    <PreviousIcon size={compact ? 16 : 18} color={textToken.primary} />
                </Pressable>
                <Text style={styles.navTitle} translate={false}>
                    {monthLabel}
                </Text>
                <Pressable
                    style={[styles.navButton, compact && styles.navButtonCompact]}
                    onPress={onNextMonth}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Next month"
                >
                    <NextIcon size={compact ? 16 : 18} color={textToken.primary} />
                </Pressable>
            </View>

            <View style={[styles.grid, isRtl && styles.rowRTL]}>
                {weekdays.map((wd, i) => (
                    <View key={`wd-${String(i)}`} style={styles.weekday}>
                        <Text style={styles.weekdayText} translate={false}>{wd}</Text>
                    </View>
                ))}
                {cells.map((cell, i) => {
                    if (!cell) return <View key={`pad-${String(i)}`} style={cellBox(compact)} />;
                    const past = cell.iso < today || (max !== undefined && cell.iso > max);
                    const isSelected = cell.iso === selected;
                    const isToday = cell.iso === today;
                    return (
                        <Pressable
                            key={cell.iso}
                            style={cellBox(compact)}
                            onPress={() => { if (!past) onPick(cell.iso); }}
                            disabled={past}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected, disabled: past }}
                            // A spoken date, not the ISO key (VoiceOver read "2026-10-01").
                            accessibilityLabel={formatPlanDate(cell.iso, language, today)}
                            testID={`plan-day-${cell.iso}`}
                        >
                            {/* The same marks as the payday calendar (PlanCalendar): the chosen day is a green
                                circle with a dark number, today a green ring. The cell stays the tap target. */}
                            <View
                                style={[
                                    compact ? styles.discCompact : styles.disc,
                                    isToday && !isSelected && styles.discToday,
                                    isSelected && styles.discSelected,
                                ]}
                                testID={`plan-day-disc-${cell.iso}`}
                            >
                                <Text
                                    style={[
                                        styles.dayText,
                                        past && styles.dayTextPast,
                                        isToday && !isSelected && styles.dayTextToday,
                                        isSelected && styles.dayTextSelected,
                                    ]}
                                    translate={false}
                                >
                                    {String(cell.day)}
                                </Text>
                            </View>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

interface Cell { iso: string; day: number }

/** Leading nulls pad the row so the 1st lands under its Monday-first weekday. */
function buildMonth(year: number, month: number): (Cell | null)[] {
    const first = new Date(year, month - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month, 0).getDate();
    const out: (Cell | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= daysInMonth; d += 1) {
        out.push({ day: d, iso: `${String(year)}-${pad(month)}-${pad(d)}` });
    }
    return out;
}

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

function cellBox(compact: boolean) {
    return compact ? styles.cellCompact : styles.cell;
}

const styles = StyleSheet.create({
    rowRTL: { flexDirection: 'row-reverse' },
    root: { gap: 8 },
    nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    navButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
    },
    navButtonCompact: { width: 32, height: 32, borderRadius: 16 },
    navTitle: { ...typeToken.body, fontWeight: '600', color: textToken.primary },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    weekday: {
        width: '14.2857%',
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    weekdayText: { fontSize: 11, lineHeight: 14, fontWeight: '600', color: textToken.weekday },
    cell: { width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center' },
    cellCompact: { width: '14.2857%', height: 34, alignItems: 'center', justifyContent: 'center' },
    // A circle as tall as its cell. Every disc carries the same transparent ring width, so today's ring
    // can never nudge a number off-centre.
    disc: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    discCompact: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    // Today's 1.5pt ring is accent.deep, 5:1 on the sheet (the old border.accent was a 16% wash, about 1.3:1: today was
    // effectively unmarked). __tests__/onboardingVNextScreens.test.tsx pins >= 3:1.
    discToday: { borderColor: accent.deep },
    discSelected: { backgroundColor: accent.base },
    dayText: { fontSize: 14, lineHeight: 18, fontWeight: '500', color: textToken.day },
    dayTextPast: { color: textToken.dayMuted },
    dayTextToday: { color: textToken.today },
    dayTextSelected: { color: accent.onAccent, fontWeight: '700' },
});

export default MonthGrid;
