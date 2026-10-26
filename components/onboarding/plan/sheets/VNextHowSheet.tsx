// components/onboarding/plan/sheets/VNextHowSheet.tsx
//
// "How it's worked out" for the vNext plan: the same sum the reveal shows, then
// the date rules in plain words (lib/plan/planBills.ts "Dates contract"), then
// the three things that can be edited. Nothing here computes a number: every
// amount comes from the one PlanOutcome the reveal rendered.

import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { border, moneyFont, text as textToken } from '../../../../constants/designTokens';
import type { PlanOutcome } from '../../../../lib/plan/planBills';
import { addDaysIso, formatDayMonth } from '../../../../lib/plan/planMath';
import { Text } from '../../../Text';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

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
    const end = formatDayMonth(endDate, language);
    const lastDay = formatDayMonth(addDaysIso(endDate, -1), language);
    const rows: [string, string][] = [
        [t('Available now'), money(outcome.balance ?? 0)],
        ...(outcome.reserve > 0 ? [[t('Kept outside your plan'), money(-outcome.reserve)] as [string, string]] : []),
        [tf('Bills before {date}', { '{date}': end }), money(-outcome.billsCounted)],
        outcome.kind === 'shortfall'
            ? [t('Short by'), money(outcome.shortBy)]
            : [t('Left for spending'), money(outcome.left ?? 0)],
    ];
    if (outcome.kind === 'positive' && outcome.daily !== null) {
        rows.push([tf(outcome.days === 1 ? '÷ 1 day' : '÷ {days} days', { '{days}': String(outcome.days) }), tf('{amount} a day', { '{amount}': money(outcome.daily) })]);
    }
    return (
        <PlanSheet visible={visible} onClose={onClose} title="How it's worked out">
            {outcome.kind !== 'missing' ? (
                <View style={[p.card, s.card]}>
                    {rows.map(([label, value], i) => (
                        <View key={label} style={[s.row, stacked && s.rowStacked, i === 0 && s.first]}>
                            <Text style={[p.label, !stacked && p.rowFill]} translate={false}>{label}</Text>
                            <Text style={s.value} translate={false}>{value}</Text>
                        </View>
                    ))}
                </View>
            ) : null}
            <View style={p.stack8}>
                <Text style={p.label} translate={false}>{tf('Spending days run from today to {last}. Your money arrives on {date}.', { '{last}': lastDay, '{date}': end })}</Text>
                <Text style={p.label} translate={false}>{tf('Bills due on or before {date} come out of the money you have now.', { '{date}': end })}</Text>
                <Text style={p.label}>A bill without a date is counted to be safe. A bill without an amount isn’t counted, and your plan says so.</Text>
                <Text style={p.label}>The daily amount is rounded down, so your plan never offers more than you have.</Text>
                <Text style={p.label}>Nothing moves in your bank. This is a plan, not a transfer.</Text>
                <Text style={p.label}>Based on what you entered. It isn’t a guarantee.</Text>
            </View>
            <View style={p.stack8}>
                <PlanButton title="Edit balance" variant="grey" onPress={onEditMoney} />
                <PlanButton title="Edit date" variant="grey" onPress={onEditDate} />
                <PlanButton title="Edit bills" variant="grey" onPress={onEditBills} />
                <PlanButton title="Close" variant="quiet" onPress={onClose} />
            </View>
        </PlanSheet>
    );
}

const s = StyleSheet.create({
    card: { paddingHorizontal: 16, paddingVertical: 4 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: border.divider },
    rowStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
    first: { borderTopWidth: 0 },
    value: { fontFamily: moneyFont, fontSize: 16, color: textToken.bright },
});

export default VNextHowSheet;
