import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { moneyKeptAside } from '../../../../lib/plan/planBudget';
import { planSpendingAmount } from '../../../../lib/plan/planMath';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { categoryBudgetTotal, STARTER_CATEGORIES, suggestCategoryBudget, type BudgetStyle, type StarterAmounts } from '../../../../lib/plan/planBudgetBuilder';
import { Chip } from '../ui/Chip';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Rise, riseDelay } from '../ui/Rise';
import { formatMoney, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

interface Props {
    currencySymbol: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    balance: number;
    budget: number;
    bills: number;
    beforeBills: boolean;
    days: number;
    endShort: string;
    initialAmounts?: StarterAmounts;
    onBack: () => void;
    onEditBills: () => void;
    onAccept: (amounts: StarterAmounts) => void;
}

const asText = (amounts: StarterAmounts) => Object.fromEntries(Object.entries(amounts).map(([key, value]) => [key, String(value)]));

export function BuildBudgetScreen({ currencySymbol, currencyCode, balance, budget, bills, beforeBills, days, endShort, initialAmounts, onBack, onEditBills, onAccept }: Props) {
    const insets = useSafeAreaInsets();
    const [style, setStyle] = useState<BudgetStyle | null>(initialAmounts ? null : 'balanced');
    const [reserveText, setReserveText] = useState(String(moneyKeptAside(balance, budget)));
    const [texts, setTexts] = useState(() => asText(initialAmounts ?? suggestCategoryBudget(budget - bills)));
    const reserve = reserveText.trim() === '' ? 0 : parseMoneyInput(reserveText, currencyCode);
    const reserveValid = Number.isFinite(reserve) && reserve >= 0 && reserve <= Math.max(0, balance - bills);
    const amounts = Object.fromEntries(STARTER_CATEGORIES.map(({ category }) => [category, texts[category]?.trim() ? parseMoneyInput(texts[category], currencyCode) : NaN])) as StarterAmounts;
    const validAmounts = Object.values(amounts).every(amount => Number.isFinite(amount) && amount >= 0);
    const total = validAmounts ? categoryBudgetTotal(amounts) : 0;
    const spareMinor = Math.round((balance - bills) * 100) - Math.round(total * 100);
    const canAccept = validAmounts && reserveValid && Number.isFinite(days) && days > 0 && spareMinor >= Math.round(reserve * 100);

    const regenerate = (nextStyle: BudgetStyle, raw: string) => {
        const kept = raw.trim() === '' ? 0 : parseMoneyInput(raw, currencyCode);
        if (Number.isFinite(kept) && kept >= 0 && kept <= Math.max(0, balance - bills)) {
            setTexts(asText(suggestCategoryBudget(Math.max(0, balance - bills - kept), nextStyle)));
        }
    };

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.budget-back" onBack={onBack} />
            <KeyboardAvoidingView style={p.body} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView style={p.scroll} contentContainerStyle={p.scrollContent} keyboardShouldPersistTaps="handled">
                    <Rise>
                        <View style={p.stack10}>
                            <Text style={p.h1}>Here’s a budget to start with.</Text>
                            <Text style={p.body16} translate={false}>{tf('Amounts for today to {date}. Change anything to make it yours.', { '{date}': endShort })}</Text>
                        </View>
                    </Rise>
                    <Rise delay={riseDelay(1)}>
                    <View style={[p.panel, styles.panel]}>
                        <Text style={p.bodyStrong} translate={false}>{beforeBills ? 'Bills still to add' : tf('{amount} for bills', { '{amount}': formatMoney(bills, currencySymbol) })}</Text>
                        <Text style={p.label}>{beforeBills ? 'Bills are not included yet. This split will need updating when you add them.' : 'The payments you added are already set aside. These spending amounts come after them.'}</Text>
                        <PlanButton ph-label="onboarding.budget-bills" title="Review bills" onPress={onEditBills} variant="quiet" />
                    </View>
                    </Rise>
                    <Rise delay={riseDelay(2)}>
                    <View style={p.stack8}>
                        <Text style={p.bodyStrong}>Anything you want to keep aside?</Text>
                        <Text style={p.label}>Optional. This stays outside your spending budget.</Text>
                        <View style={p.field}>
                            <Text translate={false} style={p.label}>{currencySymbol}</Text>
                            <TextInput style={p.fieldInput} value={reserveText} keyboardType="decimal-pad" doneAccessory={false}
                                accessibilityLabel="Money to keep aside" onChangeText={raw => { setReserveText(raw); if (style) regenerate(style, raw); }} />
                        </View>
                        {!reserveValid ? <Text style={p.labelDanger}>Keep aside an amount you have left after bills.</Text> : null}
                    </View>
                    </Rise>
                    <Rise delay={riseDelay(3)}>
                    <View style={p.stack10}>
                        <Text style={p.bodyStrong}>What feels most like you?</Text>
                        <View style={p.wrapRow}>
                            {([['balanced', 'A bit of everything'], ['essentials', 'Focus on essentials'], ['social', 'More room for fun']] as const).map(([value, label]) => (
                                <Chip key={value} label={label} selected={style === value} onPress={() => { setStyle(value); regenerate(value, reserveText); }} />
                            ))}
                        </View>
                    </View>
                    </Rise>
                    <Rise delay={riseDelay(4)}>
                    <View style={[p.card, p.list]}>
                        {STARTER_CATEGORIES.map(({ category, label }, index) => (
                            <View key={category} style={[p.row, index === 0 && p.rowFirst]}>
                                <Text style={[p.labelPrimary, p.rowFill]}>{label}</Text>
                                <Text style={p.label} translate={false}>{currencySymbol}</Text>
                                <TextInput style={[p.fieldInput, styles.amount]} value={texts[category]} keyboardType="decimal-pad"
                                    doneAccessory={false} accessibilityLabel={label} selectTextOnFocus
                                    onChangeText={raw => { setStyle(null); setTexts(previous => ({ ...previous, [category]: raw })); }} />
                            </View>
                        ))}
                    </View>
                    </Rise>
                    <Text style={p.label}>A starter split, not a prediction of your usual spending. Adjust essentials to what you actually need.</Text>
                    {!validAmounts ? <Text style={p.labelDanger}>Enter an amount for each category. Zero is fine.</Text> : !canAccept && reserveValid ? (
                        <Text style={p.labelDanger}>These amounts use more than your available spending money. Lower a category or keep less aside.</Text>
                    ) : null}
                    {validAmounts ? <View style={p.stack8}>
                        <Text style={p.bodyStrong} translate={false}>{tf('{amount} for everyday spending', { '{amount}': formatMoney(total, currencySymbol) })}</Text>
                        <Text style={p.label} translate={false}>{tf(days < 7
                            ? (beforeBills ? '{amount} for the remaining days before rent and bills' : '{amount} for the remaining days after the bills above')
                            : (beforeBills ? '{amount} each week before rent and bills' : '{amount} each week after the bills above'),
                            { '{amount}': formatMoney(planSpendingAmount(total, days), currencySymbol) })}</Text>
                        {canAccept ? <Text style={p.labelAccent} translate={false}>{tf('{amount} stays outside your plan.', { '{amount}': formatMoney(spareMinor / 100, currencySymbol) })}</Text> : null}
                    </View> : null}
                </ScrollView>
                <PlanFooter><PlanButton ph-label="onboarding.budget-accept" title="Use this budget" disabled={!canAccept} onPress={() => { if (canAccept) onAccept(amounts); }} /></PlanFooter>
            </KeyboardAvoidingView>
        </View>
    );
}
const styles = StyleSheet.create({ panel: { padding: 16, gap: 8 }, amount: { flex: 0, width: 92, textAlign: 'right', minHeight: 44 } });
