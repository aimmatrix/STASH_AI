// components/onboarding/plan/screens/DateToReachScreen.tsx
//
// Q2 of 3 — "When does your money land?"
//
// Worded for whatever the money is (a payday, a loan, an allowance), not only
// a student loan. One question with one answer: a date. The date row is a
// field on the same grid as the rest of the flow and ends in a chevron because
// it opens the calendar. Until a date is picked, the row and the footer both
// say "Pick the date". Someone who does not know taps "Not sure?" and moves
// straight on with a four-week target (dateMode 'target'); nothing on the next
// screens pretends that is a payday.
//
// The weeks slider and the weekly preview that used to sit here are gone (D18):
// the number belongs on the reveal, once, not half-worked-out on every step.

import { Calendar, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, text as textToken, type as typeToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Rise, riseDelay } from '../ui/Rise';
import { t } from '../ui/format';
import { FIELD_ICON, planStyles as p } from '../ui/planStyles';

export interface DateToReachScreenProps {
    /** A real date was chosen (dateMode === 'date'), not the four-week default. */
    picked: boolean;
    /** "Friday 30 October" once picked; ignored until then. */
    dateBig: string;
    /** "in 36 days" once picked; ignored until then. */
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
            <StepHeader ph-label="onboarding.date-back" onBack={onBack} step={2} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={p.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <Rise>
                    <View style={p.stack10}>
                        <Text style={p.h1}>When does your money land?</Text>
                        <Text style={p.body16}>Your money needs to last until then.</Text>
                    </View>
                </Rise>

                <Rise delay={riseDelay(1)}>
                    <View style={p.stack14}>
                        <Pressable
                            ph-label="onboarding.date-pick"
                            style={[p.field, p.fieldTall]}
                            onPress={onPickDate}
                            accessibilityRole="button"
                            accessibilityLabel={t(picked ? 'Change the date' : 'Pick the date')}
                        >
                            <Calendar size={FIELD_ICON} color={accent.light} strokeWidth={1.75} />
                            <View style={p.rowFill}>
                                <Text style={styles.date} translate={false}>{picked ? dateBig : t('Pick the date')}</Text>
                                {picked ? <Text style={p.label} translate={false}>{dateSub}</Text> : null}
                            </View>
                            <ChevronRight size={FIELD_ICON} color={textToken.secondary} />
                        </Pressable>
                        <Pressable
                            ph-label="onboarding.date-not-sure"
                            onPress={onNotSure}
                            hitSlop={10}
                            style={styles.link}
                            accessibilityRole="button"
                            accessibilityLabel="Not sure? Plan for the next 4 weeks"
                        >
                            <Text style={p.labelAccent}>Not sure? Plan for the next 4 weeks</Text>
                        </Pressable>
                    </View>
                </Rise>
            </ScrollView>

            <PlanFooter>
                <PlanButton ph-label="onboarding.date-continue" title={picked ? 'Continue' : 'Pick the date'} onPress={picked ? onContinue : onPickDate} />
            </PlanFooter>
        </View>
    );
}

const styles = StyleSheet.create({
    date: { ...typeToken.button, color: textToken.bright },
    link: { alignSelf: 'flex-start', paddingVertical: 2 },
});

export default DateToReachScreen;
