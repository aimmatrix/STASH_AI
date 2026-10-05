// components/onboarding/plan/ui/MonthGrid.tsx
//
// The month calendar shared by the date sheet and the payment sheet. Weeks run
// Monday-first, dates before today are inert, and picking never auto-advances —
// both sheets have an explicit Save.
//
// Quiet by design: the month title sits left with plain chevrons grouped on the
// right, days are circles, and today is a dot under its number rather than a
// fill, so the one filled thing on the grid is the day the user picked. A
// chevron that can only lead to inert days (before today's month, after `max`'s
// month) is faded and disabled instead of removed, so the title never jumps.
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
    text as textToken,
} from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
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
    /** YYYY-MM-DD. Marked with a dot, and the earliest selectable day. */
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
    // Arabic 'short' is the full day name and overflows a column; its 'narrow' letters stay distinct.
    const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: isRtl ? 'narrow' : 'short' })
        .format(new Date(2026, 5, 22 + i)));
    const cells = useMemo(() => buildMonth(year, month), [year, month]);
    // Every day in an earlier month than today (or a later one than `max`) is
    // inert, so the chevron toward it would only show an empty page.
    const shown = monthIndex(year, month);
    const prevDisabled = shown <= monthIndexOf(today);
    const nextDisabled = max !== undefined && shown >= monthIndexOf(max);
    const iconSize = compact ? 20 : 22;

    return (
        <View style={styles.root}>
            <View style={[styles.nav, isRtl && styles.rowRTL]}>
                <Text style={styles.navTitle} translate={false}>
                    {monthLabel}
                </Text>
                <View style={[styles.navButtons, isRtl && styles.rowRTL]}>
                    <Pressable
                        style={[styles.navButton, prevDisabled && styles.navButtonDisabled]}
                        onPress={onPrevMonth}
                        disabled={prevDisabled}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: prevDisabled }}
                        accessibilityLabel="Previous month"
                    >
                        <PreviousIcon size={iconSize} color={textToken.primary} />
                    </Pressable>
                    <Pressable
                        style={[styles.navButton, nextDisabled && styles.navButtonDisabled]}
                        onPress={onNextMonth}
                        disabled={nextDisabled}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: nextDisabled }}
                        accessibilityLabel="Next month"
                    >
                        <NextIcon size={iconSize} color={textToken.primary} />
                    </Pressable>
                </View>
            </View>

            <View style={[styles.grid, isRtl && styles.rowRTL]}>
                {weekdays.map((wd, i) => (
                    <View key={`wd-${String(i)}`} style={styles.weekday}>
                        <Text style={styles.weekdayText} numberOfLines={1} translate={false}>{wd}</Text>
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
                            accessibilityLabel={cell.iso}
                        >
                            <View style={[compact ? styles.circleCompact : styles.circle, isSelected && styles.circleSelected]}>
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
                                {isToday && !isSelected ? (
                                    <View style={compact ? styles.todayDotCompact : styles.todayDot} />
                                ) : null}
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

/** Months since year 0, so two months compare with one subtraction. */
function monthIndex(year: number, month: number): number {
    return year * 12 + month;
}

/** monthIndex of a YYYY-MM-DD string, read off the text — never through a Date. */
function monthIndexOf(iso: string): number {
    return monthIndex(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));
}

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

function cellBox(compact: boolean) {
    return compact ? styles.cellCompact : styles.cell;
}

const styles = StyleSheet.create({
    rowRTL: { flexDirection: 'row-reverse' },
    root: { gap: 12 },
    nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    navTitle: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: textToken.primary },
    navButtons: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    navButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    navButtonDisabled: { opacity: 0.25 },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    weekday: {
        width: '14.2857%',
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    weekdayText: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: textToken.weekday },
    cell: { width: '14.2857%', height: 44, alignItems: 'center', justifyContent: 'center' },
    cellCompact: { width: '14.2857%', height: 38, alignItems: 'center', justifyContent: 'center' },
    circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
    circleCompact: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    circleSelected: { backgroundColor: accent.base },
    todayDot: {
        position: 'absolute',
        bottom: 5,
        left: '50%',
        marginLeft: -2,
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: accent.light,
    },
    todayDotCompact: {
        position: 'absolute',
        bottom: 3,
        left: '50%',
        marginLeft: -2,
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: accent.light,
    },
    dayText: { fontSize: 15, lineHeight: 20, fontWeight: '500', color: textToken.day },
    dayTextPast: { color: textToken.dayMuted },
    dayTextToday: { color: accent.light, fontWeight: '700' },
    dayTextSelected: { color: accent.onAccent, fontWeight: '700' },
});

export default MonthGrid;
