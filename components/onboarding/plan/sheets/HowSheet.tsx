// components/onboarding/plan/sheets/HowSheet.tsx
//
// "How this is worked out" — the sum, laid out as its own arithmetic, with an
// Edit link on every input.
//
// This is the flow's trust surface. Someone who does not believe the number
// should be able to see exactly where it came from and change any part of it in
// one tap, rather than being told to start again.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { Pressable } from '../../../Pressable';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface HowSheetProps {
    visible: boolean;
    onClose: () => void;
    /** All already formatted and bidi-isolated by the caller. */
    balanceLabel: string;
    /** "−£680" / "£0" / "Not added yet". */
    dueLabel: string;
    leftLabel: string;
    /** "4 weeks" / "26 days ÷ 7". */
    weeksLabel: string;
    weeklyLabel: string;
    /** "28 days", translated. */
    daysLabel: string;
    /** "£12.50" — the reveal's daily number. */
    dailyLabel: string;
    onEditMoney: () => void;
    onEditPayments: () => void;
    onEditDate: () => void;
}

export function HowSheet({
    visible,
    onClose,
    balanceLabel,
    dueLabel,
    leftLabel,
    weeksLabel,
    weeklyLabel,
    daysLabel,
    dailyLabel,
    onEditMoney,
    onEditPayments,
    onEditDate,
}: HowSheetProps) {
    return (
        <PlanSheet visible={visible} onClose={onClose} title="How this is worked out">
            <View style={[p.card, p.list]}>
                <MathRow first label="Your budget" value={balanceLabel} onEdit={onEditMoney} />
                <MathRow label="Upcoming payments" value={dueLabel} onEdit={onEditPayments} />
                <MathRow label="Left" value={leftLabel} emphasis />
                <MathRow label="Divided by" value={weeksLabel} onEdit={onEditDate} />
                <MathRow label="Each week" value={weeklyLabel} emphasis accentValue />
                <MathRow
                    label={tf('÷ {days}', { '{days}': daysLabel })}
                    rawLabel
                    value={tf('{daily} a day', { '{daily}': dailyLabel })}
                    emphasis
                    accentValue
                />
            </View>

            <Text style={p.label}>
                Rounded down to the nearest pound. Payments you&apos;ve already made aren&apos;t
                counted, and money you expect later isn&apos;t added until it arrives.
            </Text>

            <PlanButton title="Close" onPress={onClose} variant="grey" />
        </PlanSheet>
    );
}

function MathRow({
    label,
    value,
    onEdit,
    first = false,
    emphasis = false,
    accentValue = false,
    rawLabel = false,
}: {
    label: string;
    value: string;
    onEdit?: () => void;
    first?: boolean;
    emphasis?: boolean;
    accentValue?: boolean;
    /** The label is already translated and filled ("÷ 28 days"). */
    rawLabel?: boolean;
}) {
    const content = (
        <>
            <Text style={[p.label, p.rowFill, emphasis && p.labelPrimary]} translate={!rawLabel}>{label}</Text>
            <Text style={[p.moneyRow, accentValue && styles.accentValue]} translate={false}>
                {value}
            </Text>
            {onEdit ? <Text style={p.labelAccent}>Edit</Text> : null}
        </>
    );

    if (!onEdit) return <View style={[p.row, first && p.rowFirst]}>{content}</View>;

    return (
        <Pressable
            style={[p.row, first && p.rowFirst]}
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel={label}
        >
            {content}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    accentValue: { color: accent.light },
});

export default HowSheet;
