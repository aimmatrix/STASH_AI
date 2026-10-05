// components/onboarding/plan/sheets/AddUpSheet.tsx
//
// "Help me add it up" — three named balances plus as many extra rows as needed,
// totalled live. The total is only written back to Q1 when "Use this total" is
// tapped; Cancel leaves the typed balance exactly as it was.
//
// The sheet holds its own rows rather than the draft: a half-finished tally is
// scratch work, not an answer, and it should not survive a dismissal.

import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { moneyFont, text as textToken } from '../../../../constants/designTokens';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { formatMoney } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

interface Row { label: string; value: string }

const INITIAL_ROWS: Row[] = [
    { label: 'Bank accounts', value: '' },
    { label: 'Cash or other', value: '' },
    { label: 'Savings you will use', value: '' },
];

export interface AddUpSheetProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    /** Writes the total back to Q1 as raw text and closes the sheet. */
    onUseTotal: (total: number) => void;
}

export function AddUpSheet({ visible, onClose, currencySymbol, currencyCode, onUseTotal }: AddUpSheetProps) {
    const [rows, setRows] = useState<Row[]>(INITIAL_ROWS);

    // Reset the scratch rows every time the sheet is opened.
    React.useEffect(() => {
        if (visible) setRows(INITIAL_ROWS);
    }, [visible]);

    const total = rows.reduce((sum, row) => {
        const parsed = parseMoneyInput(row.value, currencyCode);
        return sum + (Number.isNaN(parsed) ? 0 : parsed);
    }, 0);

    const setValue = (index: number, value: string) => {
        setRows((prev) => prev.map((row, i) => (i === index ? { ...row, value } : row)));
    };

    return (
        <PlanSheet visible={visible} onClose={onClose} title="Add it up">
            <Text style={p.label}>
                Only money you can use now. Leave a row blank if it doesn&apos;t apply.
            </Text>

            <View style={p.stack10}>
                {rows.map((row, index) => (
                    <View key={`${row.label}-${String(index)}`} style={[p.field, styles.row]}>
                        <Text style={[p.labelPrimary, styles.rowLabel]}>{row.label}</Text>
                        <Text style={styles.symbol} translate={false}>{currencySymbol}</Text>
                        <TextInput
                            style={styles.input}
                            value={row.value}
                            onChangeText={(v: string) => setValue(index, v)}
                            keyboardType="decimal-pad"
                            placeholder="0"
                            placeholderTextColor={textToken.weekday}
                            accessibilityLabel={row.label}
                            doneAccessory={false}
                        />
                    </View>
                ))}
                <PlanButton
                    title="+ Another balance"
                    onPress={() => setRows((prev) => [...prev, { label: 'Another balance', value: '' }])}
                    variant="quiet"
                    style={styles.addRow}
                />
            </View>

            <View style={styles.totalRow}>
                <Text style={p.label}>Total</Text>
                <Text style={p.moneyMedium} translate={false}>
                    {formatMoney(total, currencySymbol)}
                </Text>
            </View>

            <View style={p.stack8}>
                <PlanButton title="Use this total" onPress={() => onUseTotal(total)} />
                <PlanButton title="Cancel" onPress={onClose} variant="quiet" />
            </View>
        </PlanSheet>
    );
}

const styles = StyleSheet.create({
    row: { gap: 12 },
    rowLabel: { flex: 1 },
    symbol: { fontFamily: moneyFont, fontSize: 15, color: textToken.secondary },
    input: {
        fontFamily: moneyFont,
        width: 96,
        textAlign: 'right',
        fontSize: 18,
        color: textToken.bright,
    },
    addRow: { height: 40, justifyContent: 'flex-start', paddingHorizontal: 4 },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        paddingHorizontal: 4,
    },
});

export default AddUpSheet;
