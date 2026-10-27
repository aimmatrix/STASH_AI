// components/onboarding/plan/screens/VNextBudgetScreen.tsx
//
// vNext, between "Your plan" and Save (owner, 27 Oct: the budget was never set).
// What is left after bills is already split across the four starter categories
// (lib/plan/planBudgetBuilder suggestCategoryBudget, "balanced"); the person can
// change any amount, then "Use this budget". A split may plan less than is left,
// never more. savePlan turns it into category limits and the monthly budget; the
// Home hero stays on the plan's own figure (lib/heroFigure, flow 'vnext').
// Shown only when there is money left to split (planBills.vnextHasBudgetStep).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import {
    categoryBudgetTotal,
    isStarterAmounts,
    STARTER_CATEGORIES,
    suggestCategoryBudget,
    type StarterAmounts,
} from '../../../../lib/plan/planBudgetBuilder';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { formatMoney, tf } from '../ui/format';
import { PlanButton } from '../ui/PlanFooter';
import { StageHeader, useFocusOnMount } from '../ui/StageHeader';
import { planStyles as p } from '../ui/planStyles';
import { Lead, VFrame, vnextStyles } from './VNextScreens';

export interface VNextBudgetProps {
    /** What is left after bills and money kept aside, in the plan currency. */
    left: number;
    /** "Sun 1 Nov": the date the money has to reach. */
    endShort: string;
    currencySymbol: string;
    currencyCode: string;
    language: string;
    /** The split chosen on an earlier visit; used again only while it still fits in `left`. */
    initialAmounts?: StarterAmounts;
    onBack: () => void;
    onAccept: (amounts: StarterAmounts) => void;
    /** botOnboarding: Stash Bot and its line, above the heading. Undefined = no bot. */
    host?: React.ReactNode;
}

const toMinor = (n: number) => Math.round(n * 100);

/** The amounts to start from: an earlier split that still fits, else a fresh one. */
export function startingBudget(left: number, earlier?: StarterAmounts): StarterAmounts {
    if (earlier && isStarterAmounts(earlier) && toMinor(categoryBudgetTotal(earlier)) <= toMinor(left)) return earlier;
    return suggestCategoryBudget(left);
}

export function VNextBudgetScreen({ left, endShort, currencySymbol, currencyCode, language, initialAmounts, onBack, onAccept, host }: VNextBudgetProps) {
    const headingRef = React.useRef<React.ElementRef<typeof Text>>(null);
    useFocusOnMount(headingRef);
    const [texts, setTexts] = React.useState<Record<string, string>>(() => {
        const start = startingBudget(left, initialAmounts);
        return Object.fromEntries(STARTER_CATEGORIES.map(({ category }) => [category, String(start[category])]));
    });
    // Blank is zero; anything unreadable or negative needs fixing.
    const amounts = Object.fromEntries(STARTER_CATEGORIES.map(({ category }) => {
        const raw = texts[category]?.trim() ?? '';
        return [category, raw === '' ? 0 : parseMoneyInput(raw, currencyCode)];
    })) as StarterAmounts;
    const readable = STARTER_CATEGORIES.every(({ category }) => Number.isFinite(amounts[category]) && amounts[category] >= 0);
    const total = readable ? categoryBudgetTotal(amounts) : 0;
    const overBy = readable ? Math.max(0, toMinor(total) - toMinor(left)) / 100 : 0;
    const canAccept = readable && overBy === 0;
    const money = (n: number) => formatMoney(n, currencySymbol, language);

    return (
        <VFrame
            stickyFooter
            header={<StageHeader stage="plan" onBack={onBack} />}
            footer={(
                <>
                    {/* In the footer, just above the button: with the number pad up it is the only
                        room that stays in sight, and the total is what each edit changes (sim check). */}
                    <View accessibilityLiveRegion="polite" style={s.total}>
                        {!readable ? (
                            <Text style={p.labelDanger}>Enter the amount as a number, like 50</Text>
                        ) : overBy > 0 ? (
                            <Text style={p.labelDanger} translate={false}>{tf('That’s {amount} more than you have. Lower an amount.', { '{amount}': money(overBy) })}</Text>
                        ) : (
                            <Text style={p.label} translate={false} testID="vnext-budget-total">{tf('{planned} of {left} planned', { '{planned}': money(total), '{left}': money(left) })}</Text>
                        )}
                    </View>
                    <PlanButton title="Use this budget" off={!canAccept} onPress={() => { if (canAccept) onAccept(amounts); }} />
                </>
            )}
        >
            {host}
            <View style={p.stack10}>
                <Text ref={headingRef} accessibilityRole="header" style={vnextStyles.title} maxFontSizeMultiplier={1.8}>Your budget</Text>
                <Lead raw>{tf('{amount} to spend until {date}. We split it for you. Change any amount.', { '{amount}': money(left), '{date}': endShort })}</Lead>
            </View>
            <View style={[p.flowCard, p.list]}>
                {STARTER_CATEGORIES.map(({ category, label }, index) => (
                    <View key={category} style={[p.row, index === 0 && p.rowFirst]}>
                        <Text style={[p.labelPrimary, p.rowFill]}>{label}</Text>
                        <Text style={p.label} translate={false}>{currencySymbol}</Text>
                        <TextInput
                            style={[p.fieldInput, s.amount]}
                            value={texts[category]}
                            onChangeText={(raw: string) => setTexts((previous) => ({ ...previous, [category]: raw }))}
                            keyboardType="decimal-pad"
                            returnKeyType="default"
                            selectTextOnFocus
                            placeholder="0"
                            placeholderTextColor={textToken.muted}
                            selectionColor={accent.base}
                            accessibilityLabel={label}
                            maxLength={16}
                            doneAccessory={false}
                            testID={`vnext-budget-${category}`}
                        />
                    </View>
                ))}
            </View>
        </VFrame>
    );
}

const s = StyleSheet.create({
    amount: { flex: 0, width: 96, textAlign: 'right', minHeight: 44 },
    total: { alignItems: 'center', paddingBottom: 8 },
});
