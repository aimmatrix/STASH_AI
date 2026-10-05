// components/onboarding/plan/sheets/TypeSpendSheet.tsx
//
// "Type it instead": one amount and one of four kinds of spending. Food is
// already chosen because it is what most students spend on first; the chip is
// there to correct it, not a question to answer.
//
// Same keyboard rules as the money step: the amount field's focus changes its
// BORDER only (a shadow toggled on a View that holds a TextInput drops the iOS
// keyboard), the keypad's Done bar is off (PlanSheet already owns one), and the
// sheet's own KeyboardAvoidingView keeps the button above the pad.
//
// The field stays quiet while it is being typed: "0" and "0." are on the way
// to 0.80, not mistakes. Only a press on "Add spending" without a usable
// amount says what is wrong, and the button stays pressable (dimmed) so that
// press can say it.

import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { moneyFont, text as textToken } from '../../../../constants/designTokens';
import { STARTER_CATEGORIES, type StarterCategory } from '../../../../lib/plan/planBudgetBuilder';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { spendMinorFactor } from '../../../../lib/plan/planSpend';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { Chip } from '../ui/Chip';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { t } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

/** The same ceiling isValidPlanSpend enforces. */
export const MAX_TYPED_SPEND = 10_000_000;

/**
 * A typed amount the plan will accept, rounded to the currency's minor unit the way
 * typedSpend stores it (the penny; the baisa for OMR): at least one minor unit and at most
 * 10,000,000 AFTER rounding. "0.004" would otherwise pass as above 0 and be stored as a 0
 * spend that isValidPlanSpend (and so the save) drops. With no currency, or a 2-decimal
 * one, this is exactly the penny rule it always was.
 */
export function typedSpendAmount(raw: string, currency?: string): number | null {
    const amount = parseMoneyInput(raw, currency);
    if (!Number.isFinite(amount)) return null;
    const factor = spendMinorFactor(currency);
    const minor = Math.round(amount * factor);
    return minor >= 1 && minor <= MAX_TYPED_SPEND * factor ? minor / factor : null;
}

export interface TypeSpendSheetProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    /** `label` is the chip's English label, stored as the spend's merchant. */
    onAdd: (entry: { amount: number; category: StarterCategory; label: string }) => void;
}

export function TypeSpendSheet({ visible, onClose, currencySymbol, currencyCode, onAdd }: TypeSpendSheetProps) {
    const [amountText, setAmountText] = useState('');
    const [category, setCategory] = useState<StarterCategory>('Food');
    const [focused, setFocused] = useState(false);
    /** "Add spending" was pressed without a usable amount. */
    const [refused, setRefused] = useState(false);

    // A fresh sheet every time it opens: a half-typed amount is not an answer.
    React.useEffect(() => {
        if (!visible) return;
        setAmountText('');
        setCategory('Food');
        setRefused(false);
    }, [visible]);

    const amount = typedSpendAmount(amountText, currencyCode);
    const bad = amount === null && refused;
    const chosen = STARTER_CATEGORIES.find((c) => c.category === category) ?? STARTER_CATEGORIES[0];

    return (
        <PlanSheet visible={visible} onClose={onClose} title="What did you spend today?">
            <View style={p.stack8}>
                <Text style={p.label}>How much?</Text>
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
                        accessibilityLabel={t('How much?')}
                        doneAccessory={false}
                        autoFocus
                    />
                </View>
                {bad ? <Text style={p.labelDanger}>Enter an amount, like 4.50</Text> : null}
            </View>

            <View style={p.wrapRow}>
                {STARTER_CATEGORIES.map((c) => (
                    <Chip
                        key={c.category}
                        label={c.label}
                        selected={c.category === category}
                        onPress={() => setCategory(c.category)}
                        accessibilityLabel={t(c.label)}
                    />
                ))}
            </View>

            <View style={p.stack8}>
                <PlanButton
                    title="Add spending"
                    onPress={() => {
                        if (amount === null) { setRefused(true); return; }
                        onAdd({ amount, category: chosen.category, label: chosen.label });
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

export default TypeSpendSheet;
