// components/onboarding/plan/sheets/VNextHowSheet.tsx
//
// "How it's worked out" for the vNext plan: the same sum the reveal shows, then
// the date rules in plain words (lib/plan/planBills.ts "Dates contract"). Nothing
// here computes a number: every amount comes from the one PlanOutcome the reveal
// rendered.
//
// The rows that can change are the edit buttons themselves (a chevron says so):
// three separate "Edit …" buttons under the sum doubled the sheet's height and
// sat far from the number they changed. The sum ends on the day's amount, tinted,
// because that is the number the person came here to check.

import { CalendarDays, ChevronLeft, ChevronRight, Lock, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { accent, border, surface, text as textToken } from '../../../../constants/designTokens';
import type { PlanOutcome } from '../../../../lib/plan/planBills';
import { addDaysIso, formatDayMonth } from '../../../../lib/plan/planMath';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';
import { useIsRtl } from '../ui/useIsRtl';

interface Row {
    label: string;
    value: string;
    /** Tapping the row edits this input; the row then ends in a chevron. */
    onEdit?: () => void;
    /** Read out as the row's action ("Edit balance"). */
    editLabel?: string;
    /** The sum's answer: tinted, larger. */
    result?: boolean;
}

export function VNextHowSheet({ visible, onClose, outcome, endDate, language, currencySymbol, onEditMoney, onEditDate, onEditBills }: {
    visible: boolean;
    onClose: () => void;
    outcome: PlanOutcome;
    endDate: string;
    language: string;
    currencySymbol: string;
    onEditMoney: () => void;
    onEditDate: () => void;
    onEditBills: () => void;
}) {
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    // At the largest text sizes a label beside its amount is squeezed to a word per line: stack them.
    const stacked = useWindowDimensions().fontScale > 1.5;
    const isRtl = useIsRtl();
    const Forward = isRtl ? ChevronLeft : ChevronRight;
    const end = formatDayMonth(endDate, language);
    const lastDay = formatDayMonth(addDaysIso(endDate, -1), language);
    // No number yet ('missing'): no sum to show, but every input must still be one tap from here.
    const rows: Row[] = outcome.kind === 'missing' ? [
        { label: t('Edit balance'), value: '', onEdit: onEditMoney, editLabel: t('Edit balance') },
        { label: t('Edit bills'), value: '', onEdit: onEditBills, editLabel: t('Edit bills') },
        { label: t('Edit date'), value: '', onEdit: onEditDate, editLabel: t('Edit date') },
    ] : [
        { label: t('Available now'), value: money(outcome.balance ?? 0), onEdit: onEditMoney, editLabel: t('Edit balance') },
        ...(outcome.reserve > 0 ? [{ label: t('Kept outside your plan'), value: money(-outcome.reserve) }] : []),
        { label: tf('Bills before {date}', { '{date}': end }), value: money(-outcome.billsCounted), onEdit: onEditBills, editLabel: t('Edit bills') },
        outcome.kind === 'shortfall'
            ? { label: t('Short by'), value: money(outcome.shortBy) }
            : { label: t('Left for spending'), value: money(outcome.left ?? 0) },
    ];
    if (outcome.kind === 'positive' && outcome.daily !== null) {
        rows.push({
            label: tf(outcome.days === 1 ? '÷ 1 day' : '÷ {days} days', { '{days}': String(outcome.days) }),
            value: tf('{amount} a day', { '{amount}': money(outcome.daily) }),
            result: true,
        });
    }
    // The date has no row of its own in the sum: the days line carries it (or, with no daily figure, the last row).
    if (outcome.kind !== 'missing') {
        const dateRow = rows.find((row) => row.result) ?? rows[rows.length - 1];
        dateRow.onEdit = onEditDate;
        dateRow.editLabel = t('Edit date');
    }

    const notes: [typeof CalendarDays, string][] = [
        [CalendarDays, tf('Spending days run from today to {last}. Your money arrives on {date}.', { '{last}': lastDay, '{date}': end })],
        [ShieldCheck, `${t('The daily amount is rounded down, so your plan never offers more than you have.')} ${t('A bill without a date is counted to be safe. A bill without an amount isn’t counted, and your plan says so.')}`],
        [Lock, `${t('Nothing moves in your bank. This is a plan, not a transfer.')} ${t('Based on what you entered. It isn’t a guarantee.')}`],
    ];

    return (
        <PlanSheet visible={visible} onClose={onClose} title="How it's worked out">
            {(
                <View style={[p.flowCard, s.card]} testID="vnext-how-sum">
                    {rows.map((row, i) => {
                        const content = (
                            <>
                                <Text style={[row.result ? s.resultLabel : s.label, !stacked && p.rowFill]} translate={false}>{row.label}</Text>
                                {row.value ? <Text style={row.result ? s.resultValue : s.value} translate={false}>{row.value}</Text> : null}
                                {row.onEdit ? <Forward size={18} color={textToken.muted} strokeWidth={2.4} /> : null}
                            </>
                        );
                        const style = [s.row, stacked && s.rowStacked, i === 0 && s.first, row.result && s.result];
                        return row.onEdit ? (
                            <Pressable
                                key={row.label}
                                style={style}
                                onPress={row.onEdit}
                                accessibilityRole="button"
                                accessibilityLabel={row.value ? `${row.editLabel}: ${row.label}, ${row.value}` : row.editLabel}
                            >
                                {content}
                            </Pressable>
                        ) : (
                            <View key={row.label} style={style}>{content}</View>
                        );
                    })}
                </View>
            )}
            <View style={s.notes}>
                {notes.map(([Icon, line]) => (
                    <View key={line} style={[s.note, isRtl && s.noteRtl]}>
                        <View style={s.noteIcon}>
                            <Icon size={16} color={accent.light} strokeWidth={2} />
                        </View>
                        <Text style={s.noteText} translate={false}>{line}</Text>
                    </View>
                ))}
            </View>
            <PlanButton title="Got it" onPress={onClose} />
        </PlanSheet>
    );
}

const s = StyleSheet.create({
    card: { overflow: 'hidden' },
    row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: border.divider },
    rowStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
    first: { borderTopWidth: 0 },
    result: { backgroundColor: accent.washStrong, borderTopColor: border.accentStrong },
    label: { fontSize: 15, lineHeight: 20, fontWeight: '500', color: textToken.primary },
    // Money in the sheet's own face with tabular figures: the sum lines up without the monospace's typewriter look.
    value: { fontSize: 16, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'], color: textToken.bright },
    resultLabel: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: accent.light },
    resultValue: { fontSize: 19, lineHeight: 24, fontWeight: '800', fontVariant: ['tabular-nums'], color: textToken.bright },
    notes: { gap: 12 },
    note: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    noteRtl: { flexDirection: 'row-reverse' },
    noteIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: surface.subtle },
    noteText: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, color: textToken.secondary },
});

export default VNextHowSheet;
