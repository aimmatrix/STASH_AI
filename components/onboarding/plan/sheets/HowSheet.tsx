// components/onboarding/plan/sheets/HowSheet.tsx
//
// "How this is worked out" — the sum, laid out as its own arithmetic, with an
// Edit link on every input.
//
// This is the flow's trust surface. Someone who does not believe the number
// should be able to see exactly where it came from and change any part of it in
// one tap, rather than being told to start again.
//
// One sum, top to bottom, ending on the one number the reveal shows:
//   Money you have now − Upcoming payments = Left; Left ÷ days = Each day.
// The weekly rows are gone with the weekly reveal (D18): a daily row under
// "Each week" read as week ÷ days, which is not the sum.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { Pressable } from '../../../Pressable';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { planStyles as p } from '../ui/planStyles';

export interface HowSheetProps {
    visible: boolean;
    onClose: () => void;
    /** All already formatted and bidi-isolated by the caller. */
    balanceLabel: string;
    /**
     * A legacy draft kept money aside (the removed budget question), so the
     * first row is that budget rather than everything in the bank.
     */
    keptAside?: boolean;
    /** "−£680" / "£0" / "Not added yet". */
    dueLabel: string;
    leftLabel: string;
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
    keptAside = false,
    dueLabel,
    leftLabel,
    daysLabel,
    dailyLabel,
    onEditMoney,
    onEditPayments,
    onEditDate,
}: HowSheetProps) {
    return (
        <PlanSheet visible={visible} onClose={onClose} title="How this is worked out">
            <View style={[p.card, p.list]}>
                <MathRow
                    first
                    label={keptAside ? 'Your budget' : 'Money you have now'}
                    value={balanceLabel}
                    onEdit={onEditMoney}
                />
                <MathRow label="Upcoming payments" value={dueLabel} onEdit={onEditPayments} />
                <MathRow label="Left" value={leftLabel} emphasis />
                <MathRow label="Divided by" value={daysLabel} onEdit={onEditDate} />
                <MathRow label="Each day" value={dailyLabel} emphasis accentValue />
            </View>

            <Text style={p.label}>
                Rounded down, never up. Payments you&apos;ve already made aren&apos;t counted, and
                money you expect later isn&apos;t added until it arrives.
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
}: {
    label: string;
    value: string;
    onEdit?: () => void;
    first?: boolean;
    emphasis?: boolean;
    accentValue?: boolean;
}) {
    const content = (
        <>
            <Text style={[p.label, p.rowFill, emphasis && p.labelPrimary]}>{label}</Text>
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
