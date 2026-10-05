// components/onboarding/plan/sheets/SwipeAmountSheet.tsx
//
// Change what one everyday-spending line is for, on the swipe variant's
// "Anything else?" step. One amount, nothing else: the line's name is the
// sheet's title.
//
// Same keyboard rules as TypeSpendSheet: the field's focus changes its border
// only, the keypad's Done bar is off (PlanSheet owns one), and a Save press
// without a usable amount says what is wrong instead of doing nothing.

import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { moneyFont, text as textToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { t } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';
import { typedSpendAmount } from './TypeSpendSheet';

export interface SwipeAmountSheetProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    /** English source of the line's name (a card title); shown as the heading. */
    title: string;
    /** The current amount, or null when the line has none yet. */
    initialAmount: number | null;
    onSave: (amount: number) => void;
}

export function SwipeAmountSheet({ visible, onClose, currencySymbol, currencyCode, title, initialAmount, onSave }: SwipeAmountSheetProps) {
    const [amountText, setAmountText] = useState('');
    const [focused, setFocused] = useState(false);
    const [refused, setRefused] = useState(false);

    React.useEffect(() => {
        if (!visible) return;
        setAmountText(initialAmount !== null && initialAmount > 0 ? String(initialAmount) : '');
        setRefused(false);
    }, [visible, initialAmount]);

    const amount = typedSpendAmount(amountText, currencyCode);
    const bad = amount === null && refused;

    return (
        <PlanSheet visible={visible} onClose={onClose} title={title}>
            <View style={p.stack8}>
                <Text style={p.label}>Amount</Text>
                <View style={[p.field, p.fieldMoney, focused && !bad && p.fieldFocus, bad && p.fieldError]}>
                    <Text style={styles.symbol} translate={false}>{currencySymbol}</Text>
                    <TextInput
                        style={[p.fieldInput, styles.input]}
                        value={amountText}
                        onChangeText={setAmountText}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={textToken.weekday}
                        accessibilityLabel={t('Amount')}
                        doneAccessory={false}
                        autoFocus
                    />
                </View>
                {bad ? <Text style={p.labelDanger}>Enter an amount, like 4.50</Text> : null}
            </View>

            <View style={p.stack8}>
                <PlanButton
                    title="Save"
                    onPress={() => {
                        if (amount === null) { setRefused(true); return; }
                        onSave(amount);
                    }}
                    off={amount === null}
                />
                <PlanButton title="Cancel" onPress={onClose} variant="quiet" />
            </View>
        </PlanSheet>
    );
}

const styles = StyleSheet.create({
    symbol: { fontFamily: moneyFont, fontSize: 28, lineHeight: 34, color: textToken.secondary },
    input: { fontFamily: moneyFont, fontSize: 30, lineHeight: 36 },
});

export default SwipeAmountSheet;
