// components/onboarding/plan/ui/PlanSoFar.tsx
//
// "Your plan so far": the card a wide screen (an unfolded foldable, an iPad)
// keeps beside the Money, Date and Bills steps, filling in as each one is
// answered. Phones never show it; VFrame places it (WideAsideContext).
//
// Every figure comes from the same vnextOutcome the steps use, never from
// arithmetic here. A row with nothing yet says "Still to come" instead of a
// zero, so the card never states a number the person has not given.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { border, moneyFont, text as textToken } from '../../../../constants/designTokens';
import type { PlanOutcome } from '../../../../lib/plan/planBills';
import { Text } from '../../../Text';
import { AMBER_TEXT } from './Alert';
import { formatMoney, t } from './format';
import { formatPlanDate } from './planDate';
import { planStyles as p } from './planStyles';

const CAPTION_MAX_FONT_MULTIPLIER = 1.4;

export function PlanSoFar({ outcome, endDate, dateAnswered, today, language, currencySymbol }: {
    outcome: PlanOutcome;
    endDate: string;
    dateAnswered: boolean;
    today: string;
    language: string;
    currencySymbol: string;
}) {
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    // Same rule as the plan picture: bills count once there is an amount, or the person said nothing is due.
    const billsKnown = outcome.billsCounted > 0 || outcome.billsState === 'none_due';
    const rows: { label: string; value: string | null; amber?: boolean; money?: boolean }[] = [
        { label: 'Available now', value: outcome.balance !== null ? money(outcome.balance) : null, money: true },
        { label: 'Next money', value: dateAnswered ? formatPlanDate(endDate, language, today) : null },
        {
            label: 'Bills before then',
            value: !billsKnown ? null : outcome.billsCounted > 0 ? money(outcome.billsCounted) : t('Nothing due'),
            amber: outcome.billsCounted > 0,
            money: outcome.billsCounted > 0,
        },
        { label: 'Left to spend', value: billsKnown && outcome.left !== null ? money(outcome.left) : null, money: true },
    ];
    return (
        <View style={[p.flowCard, styles.card]} testID="vnext-plan-so-far">
            <Text style={styles.caption} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Your plan so far</Text>
            {rows.map((row) => (
                <View key={row.label} style={styles.row}>
                    <Text style={[p.label, styles.rowLabel]} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>{row.label}</Text>
                    {row.value === null ? (
                        <Text style={styles.todo} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Still to come</Text>
                    ) : (
                        <Text
                            style={[styles.value, row.money && styles.money, row.amber && styles.amber]}
                            translate={false}
                            maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}
                        >
                            {row.value}
                        </Text>
                    )}
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    card: { paddingTop: 20, paddingBottom: 6, paddingHorizontal: 20 },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: textToken.muted, paddingBottom: 10 },
    row: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap',
        paddingVertical: 12, borderTopWidth: 1, borderTopColor: border.hairline,
    },
    rowLabel: { flexShrink: 1 },
    value: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: textToken.primary },
    money: { fontFamily: moneyFont, fontSize: 17 },
    amber: { color: AMBER_TEXT },
    todo: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: textToken.muted },
});
