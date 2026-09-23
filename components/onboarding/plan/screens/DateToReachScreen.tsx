// components/onboarding/plan/screens/DateToReachScreen.tsx
//
// Q2 of 3 — "When does your next student loan land?"
//
// One question with one answer: a date. Until one is picked, the panel and the
// footer both say "Pick the date" and open the calendar. A student who does not
// know taps "I'm not sure" and moves straight on with a four-week target
// (dateMode 'target'); nothing on the next screens pretends that is a payday.
//
// The weeks slider and the weekly preview that used to sit here are gone (D18):
// the number belongs on the reveal, once, not half-worked-out on every step.

import { Calendar } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Rise, riseDelay } from '../ui/Rise';
import { t } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface DateToReachScreenProps {
    /** A real date was chosen (dateMode === 'date'), not the four-week default. */
    picked: boolean;
    /** "5 October 2026" once picked; ignored until then. */
    dateBig: string;
    /** "Monday · in 28 days" once picked; ignored until then. */
    dateSub: string;
    onPickDate: () => void;
    onNotSure: () => void;
    onBack: () => void;
    onContinue: () => void;
}

export function DateToReachScreen({
    picked,
    dateBig,
    dateSub,
    onPickDate,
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
                <Rise>
                    <View style={p.stack10}>
                        <Text style={p.h1}>When does your next student loan land?</Text>
                        <Text style={p.body16}>Your money needs to last until then.</Text>
                    </View>
                </Rise>

                <Rise delay={riseDelay(1)}>
                <Pressable
                    style={[p.panel, styles.datePanel]}
                    onPress={onPickDate}
                    accessibilityRole="button"
                    accessibilityLabel={t(picked ? 'Change the date' : 'Pick the date')}
                >
                    <View style={p.iconTile}>
                        <Calendar size={22} color={accent.light} strokeWidth={1.75} />
                    </View>
                    <View style={styles.dateText}>
                        <Text style={p.label}>Next loan lands</Text>
                        <Text style={p.moneyMedium} translate={false}>{picked ? dateBig : t('Pick the date')}</Text>
                        {picked ? <Text style={p.meta} translate={false}>{dateSub}</Text> : null}
                    </View>
                    {picked ? <Text style={p.labelAccent}>Change</Text> : null}
                </Pressable>
                </Rise>

                <Rise delay={riseDelay(2)}>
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
            </ScrollView>

            <PlanFooter>
                <PlanButton title={picked ? 'Continue' : 'Pick the date'} onPress={picked ? onContinue : onPickDate} />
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
});

export default DateToReachScreen;
