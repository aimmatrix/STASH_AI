// components/onboarding/plan/sheets/DateSheet.tsx
//
// "When does it need to last until?" — a month grid with explicit Save and
// Cancel. Tapping a day never closes the sheet: no auto-advance on selection
// anywhere in this flow, so a mis-tap is one more tap to fix rather than a
// screen to navigate back from.
//
// Picking a real date also flips dateMode back to 'date', so the labels stop
// saying "a target you chose".

import React, { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { Text } from '../../../Text';
import { MonthGrid } from '../ui/MonthGrid';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface DateSheetProps {
    visible: boolean;
    onClose: () => void;
    /** YYYY-MM-DD. */
    today: string;
    /** The draft's current end date, YYYY-MM-DD — the grid opens on its month. */
    endDate: string;
    /** "Monday 5 October 2026" for the currently picked day. */
    formatLongDate: (iso: string) => string;
    /** Whole days from today to the given date. */
    daysFromToday: (iso: string) => number;
    onSave: (iso: string) => void;
    saving?: boolean;
    error?: string | null;
    /** Heading. Defaults to the plan's end-date question; the swipe variant asks "When is it next due?". */
    title?: string;
    /** The one button's label. Defaults to "Save". */
    saveLabel?: string;
    /** Latest day that can be picked (the swipe variant's due dates stop at the end date). */
    max?: string;
    /** Today itself is a valid pick (a payment can be due today; the plan's end date cannot). */
    allowToday?: boolean;
}

export function DateSheet({
    visible,
    onClose,
    today,
    endDate,
    formatLongDate,
    daysFromToday,
    onSave,
    saving = false,
    error = null,
    title = 'When does it need to last until?',
    saveLabel = 'Save',
    max,
    allowToday = false,
}: DateSheetProps) {
    const [picked, setPicked] = useState<string | null>(endDate);
    const [cursor, setCursor] = useState(() => monthOf(endDate));

    // Re-seed from the draft each time the sheet opens, so Cancel really is a
    // cancel and a reopen never shows last time's abandoned pick.
    useEffect(() => {
        if (!visible) return;
        // A keyboard left up by the screen behind (a bill amount's number pad)
        // would otherwise cover the grid and the Save button.
        Keyboard.dismiss();
        setPicked(endDate);
        setCursor(monthOf(endDate));
    }, [visible, endDate]);

    const minDays = allowToday ? 0 : 1;

    return (
        <PlanSheet
            visible={visible}
            onClose={onClose}
            title={title}
            footer={<>
                <View style={[p.panel, styles.summary]}>
                    <Text style={p.labelPrimary} translate={false}>
                        {picked ? formatLongDate(picked) : ''}
                    </Text>
                    <Text style={p.labelAccent} translate={false}>
                        {picked ? relativeDays(daysFromToday(picked)) : ''}
                    </Text>
                </View>
                {!picked ? <Text style={p.labelPrimary}>Pick a date</Text> : null}

                {error ? <Text translate={false} style={p.labelDanger} accessibilityRole="alert">{error}</Text> : null}
                <View style={p.stack8}>
                    <PlanButton
                        title={saving ? "Saving…" : saveLabel}
                        onPress={() => { if (picked && daysFromToday(picked) >= minDays) onSave(picked); }}
                        disabled={saving || !picked || daysFromToday(picked) < minDays}
                    />
                    <PlanButton title="Cancel" onPress={onClose} variant="quiet" disabled={saving} />
                </View>
            </>}
        >
            <MonthGrid
                year={cursor.year}
                month={cursor.month}
                onPrevMonth={() => setCursor(shiftMonth(cursor, -1))}
                onNextMonth={() => setCursor(shiftMonth(cursor, 1))}
                selected={picked}
                today={today}
                onPick={setPicked}
                max={max}
            />
        </PlanSheet>
    );
}

/** "Today" / "Tomorrow" read better than "in 0 days" for a payment due now. */
function relativeDays(days: number): string {
    if (days === 0) return t('Today');
    if (days === 1) return t('Tomorrow');
    return tf('in {days} days', { '{days}': String(days) });
}

interface Cursor { year: number; month: number }

function monthOf(iso: string): Cursor {
    const [year, month] = iso.split('-').map(Number);
    return { year, month };
}

function shiftMonth({ year, month }: Cursor, delta: number): Cursor {
    const next = month + delta;
    if (next < 1) return { year: year - 1, month: 12 };
    if (next > 12) return { year: year + 1, month: 1 };
    return { year, month: next };
}

const styles = StyleSheet.create({
    summary: {
        gap: 4,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
});

export default DateSheet;
