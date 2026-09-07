// components/onboarding/plan/screens/DateToReachScreen.tsx
//
// Q2 of 3 — "How long should it last?"
//
// The word "payday" never appears unless the student picked a real date.
// Choosing "I'm not sure" switches dateMode to 'target', stores today + 28, and
// every label from here on reads "a target you chose" instead.
//
// The income chips are optional context and gate nothing. Expected income is
// never added to the maths — only the money that already exists is divided up.

import { Calendar } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import type { IncomeContext } from '../types';
import { Chip } from '../ui/Chip';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Timeline } from '../ui/Timeline';
import { NO_VALUE, formatMoney, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

/** Order and copy are the design's; ids match the PlanDraft contract. */
const INCOME_CHIPS: { id: IncomeContext; label: string }[] = [
    { id: 'funding', label: 'Student funding' },
    { id: 'work', label: 'Pay from work' },
    { id: 'family', label: 'Family or other support' },
    { id: 'savings', label: 'Using savings' },
];

export interface DateToReachScreenProps {
    currencySymbol: string;
    balance: number | null;
    /** "Money needs to last until" / "Planning period". */
    dateKicker: string;
    /** "5 October 2026" / "4 weeks". */
    dateBig: string;
    /** "Monday · in 28 days" / "A target you chose · ends 5 October". */
    dateSub: string;
    /** "5 October" — the short end-date label used on every timeline. */
    endShort: string;
    incomeContext: IncomeContext[];
    onToggleIncome: (id: IncomeContext) => void;
    onOpenDateSheet: () => void;
    onNotSure: () => void;
    onBack: () => void;
    onContinue: () => void;
}

export function DateToReachScreen({
    currencySymbol,
    balance,
    dateKicker,
    dateBig,
    dateSub,
    endShort,
    incomeContext,
    onToggleIncome,
    onOpenDateSheet,
    onNotSure,
    onBack,
    onContinue,
}: DateToReachScreenProps) {
    const insets = useSafeAreaInsets();

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader onBack={onBack} step={2} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={p.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={p.stack10}>
                    <Text style={p.h1}>How long should it last?</Text>
                    <Text style={p.body16}>
                        Choose when your next money arrives, or a date to aim for.
                    </Text>
                </View>

                <Pressable
                    style={[p.panel, styles.datePanel]}
                    onPress={onOpenDateSheet}
                    accessibilityRole="button"
                    accessibilityLabel="Change the date"
                >
                    <View style={p.iconTile}>
                        <Calendar size={22} color={accent.light} strokeWidth={1.75} />
                    </View>
                    <View style={styles.dateText}>
                        <Text style={p.label} translate={false}>{dateKicker}</Text>
                        <Text style={p.moneyMedium} translate={false}>{dateBig}</Text>
                        <Text style={p.meta} translate={false}>{dateSub}</Text>
                    </View>
                    <Text style={p.labelAccent}>Change</Text>
                </Pressable>

                <Timeline
                    startLabel={tf('Today · {amount}', {
                        '{amount}': balance === null ? NO_VALUE : formatMoney(balance, currencySymbol),
                    })}
                    endLabel={endShort}
                    hasEnd
                    animate
                />

                <View style={p.stack10}>
                    <Text style={p.label}>
                        Where does your next money come from?{' '}
                        <Text style={styles.optional}>Optional</Text>
                    </Text>
                    <View style={p.wrapRow}>
                        {INCOME_CHIPS.map((chip) => (
                            <Chip
                                key={chip.id}
                                label={chip.label}
                                selected={incomeContext.includes(chip.id)}
                                onPress={() => onToggleIncome(chip.id)}
                            />
                        ))}
                    </View>
                </View>

                <PlanButton
                    title="I'm not sure"
                    onPress={onNotSure}
                    variant="grey"
                    spread
                    style={styles.notSure}
                    trailing={
                        <Text style={p.labelMuted}>Plan for the next 4 weeks</Text>
                    }
                />

                <Text style={p.label}>For now, we&apos;ll work with the money you already have.</Text>
            </ScrollView>

            <PlanFooter>
                <PlanButton title="Continue" onPress={onContinue} />
            </PlanFooter>
        </View>
    );
}

const styles = StyleSheet.create({
    datePanel: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 18,
        paddingHorizontal: 20,
    },
    dateText: { flex: 1, minWidth: 0, gap: 2 },
    optional: { color: textToken.weekday },
    notSure: { height: 48 },
});

export default DateToReachScreen;
