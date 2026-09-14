// components/onboarding/plan/screens/DateToReachScreen.tsx
//
// Q2 of 3 — "How long should it last?"
//
// The word "payday" never appears unless the student picked a real date.
// Choosing "I'm not sure" switches dateMode to 'target', stores today + 28, and
// every label from here on reads "a target you chose" instead.
//
// Expected income is never added: the preview uses the chosen budget.
//
// The weekly figure sits ABOVE the slider, not below a paragraph explaining
// that it moves. A number that visibly changes as you drag needs no caption —
// if it needs explaining it failed — so the instruction line is gone and the
// figure is the largest thing in the block.

import Slider from '@react-native-community/slider';
import { Calendar } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Rise, riseDelay } from '../ui/Rise';
import { NO_VALUE, formatMoney, t } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface DateToReachScreenProps {
    currencySymbol: string;
    balance: number | null;
    days: number;
    onChangeWeeks: (weeks: number) => void;
    /** "Money needs to last until" / "Planning period". */
    dateKicker: string;
    /** "5 October 2026" / "4 weeks". */
    dateBig: string;
    /** "Monday · in 28 days" / "A target you chose · ends 5 October". */
    dateSub: string;
    /** "5 October" — the short end-date label used on every timeline. */
    endShort: string;
    onOpenDateSheet: () => void;
    onNotSure: () => void;
    onBack: () => void;
    onContinue: () => void;
}

export function DateToReachScreen({
    currencySymbol,
    balance,
    days,
    onChangeWeeks,
    dateKicker,
    dateBig,
    dateSub,
    endShort,
    onOpenDateSheet,
    onNotSure,
    onBack,
    onContinue,
}: DateToReachScreenProps) {
    const insets = useSafeAreaInsets();
    const maxWeeks = React.useRef(26);
    maxWeeks.current = Math.max(maxWeeks.current, Math.ceil(days / 7));

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader onBack={onBack} step={2} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={p.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <Rise>
                    <View style={p.stack10}>
                        <Text style={p.h1}>How long should it last?</Text>
                        <Text style={p.body16}>
                            Until your next money arrives, or a date you’re aiming for.
                        </Text>
                    </View>
                </Rise>

                <Rise delay={riseDelay(1)}>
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
                </Rise>

                <Rise delay={riseDelay(2)}>
                <View style={p.stack10}>
                    <View style={p.rowBetween}>
                        <Text style={p.bodyStrong}>Each week before bills</Text>
                        <Text style={[p.moneyMedium, styles.weekly]} translate={false}>
                            {balance === null
                                ? NO_VALUE
                                : formatMoney(Math.floor(balance * 7 / days), currencySymbol)}
                        </Text>
                    </View>
                    <Slider
                        minimumValue={1}
                        maximumValue={maxWeeks.current}
                        step={1}
                        value={Math.max(1, days / 7)}
                        onValueChange={onChangeWeeks}
                        minimumTrackTintColor={accent.base}
                        maximumTrackTintColor={textToken.weekday}
                        thumbTintColor={accent.light}
                        accessibilityLabel={t('How many weeks should your money last?')}
                        accessibilityValue={{ text: `${Math.round(days / 7 * 10) / 10} ${t('weeks')}` }}
                    />
                    <View style={p.rowBetween}>
                        <Text style={p.label}>Today</Text>
                        <Text style={p.labelAccent} translate={false}>{endShort}</Text>
                    </View>
                </View>
                </Rise>

                <Rise delay={riseDelay(3)}>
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
                </Rise>

                <Rise delay={riseDelay(4)}>
                    <Text style={p.label}>For now, we&apos;ll work with the money you already have.</Text>
                </Rise>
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
    notSure: { height: 48 },
    weekly: { color: accent.light },
});

export default DateToReachScreen;
