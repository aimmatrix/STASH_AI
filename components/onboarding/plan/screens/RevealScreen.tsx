// components/onboarding/plan/screens/RevealScreen.tsx
//
// The answer. Three shapes, chosen by PlanResult.kind:
//
//   missing   — a balance was never entered. Say what IS known, and offer the
//               one thing that would finish it. Never guess a number.
//   shortfall — payments exceed the money. Amber, never celebratory, and never
//               a negative weekly figure. The advice is to check the dates
//               first, then the university's money advice service.
//   estimate  — ONE number: what the student can spend a day until the date
//               (D18). What they already spent today sits above it, so the
//               number reads as "after that". The card ends in one row with a
//               chevron: "Add rent or bills · For a truer number" while
//               paymentsMode is 'later' (an unknown was not silently treated
//               as zero), or "Change rent or bills" with what was counted. No
//               timeline, no breakdown card, no footnote: the sum lives in
//               "How this is worked out" for anyone who asks.
//
// Motion: the hero card rises and the daily figure — the number the whole
// flow was building towards — counts up from zero. Both are skipped under
// Reduce Motion. Rise itself lives in ui/Rise.tsx; every screen uses it now.

import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, border, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import type { PlanResult } from '../types';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Timeline } from '../ui/Timeline';
import { formatMoney, formatNegativeMoney, t, tf } from '../ui/format';
import { AMBER, FIELD_ICON, planStyles as p } from '../ui/planStyles';
import { MoneyCountUp } from '../ui/MoneyCountUp';
import { Rise, RISE_STEP_MS } from '../ui/Rise';

export interface RevealScreenProps {
    result: PlanResult;
    currencySymbol: string;
    /** "5 October". */
    endShort: string;
    /** "until Friday 30 October", translated. */
    untilShort: string;
    /** "You spent £4.50 today", translated; null when nothing was logged. */
    spentLabel: string | null;
    /** Under the rent-or-bills row: "For a truer number" / "After the £680 in payments you added." */
    billsLine: string;
    /** "£40 stays outside your plan.", or null when nothing does. */
    protectedLine: string | null;
    /** Tick positions along the shortfall timeline, 0..1. */
    ticks: number[];
    onBack: () => void;
    onGoMoney: () => void;
    onGoPayments: () => void;
    onOpenHow: () => void;
    onSave: () => void;
    onEditAnswers: () => void;
    onMoneySupport: () => void;
}

export function RevealScreen({
    result,
    currencySymbol,
    endShort,
    untilShort,
    spentLabel,
    billsLine,
    protectedLine,
    ticks,
    onBack,
    onGoMoney,
    onGoPayments,
    onOpenHow,
    onSave,
    onEditAnswers,
    onMoneySupport,
}: RevealScreenProps) {
    const insets = useSafeAreaInsets();
    const balanceLabel = formatMoney(result.left === null ? null : result.left + result.dueCounted, currencySymbol);
    const dueLabel = formatMoney(result.dueInPeriod, currencySymbol);

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.reveal-back" onBack={onBack} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={[p.scrollContent, styles.content]}
                showsVerticalScrollIndicator={false}
            >
                {result.kind === 'missing' ? (
                    <>
                        <Text style={p.h1}>One thing missing.</Text>
                        <Rise>
                            <View style={[p.card, styles.heroCard]}>
                                <Text style={p.bodyStrong}>
                                    We can&apos;t work out your daily number without today&apos;s balance.
                                </Text>
                                <Text style={p.label} translate={false}>
                                    {tf(
                                        'We have your date ({date}) and {amount} in payments. Add how much you have today and the estimate will appear here.',
                                        { '{date}': endShort, '{amount}': dueLabel },
                                    )}
                                </Text>
                                <PlanButton
                                    ph-label="onboarding.reveal-add-balance"
                                    title="Add today's balance"
                                    onPress={onGoMoney}
                                    style={styles.heroAction}
                                />
                            </View>
                        </Rise>
                    </>
                ) : null}

                {result.kind === 'shortfall' ? (
                    <>
                        <Text style={p.h1}>Here&apos;s where you stand.</Text>
                        <Rise>
                            <View style={[p.card, p.cardAmber, styles.heroCard, styles.heroCardWide]}>
                                <View style={[p.pill, p.pillAmber]}>
                                    <Text style={[p.pillText, p.pillAmberText]}>SHORTFALL</Text>
                                </View>
                                <View style={styles.heroNumber}>
                                    <Text style={p.moneyBig} translate={false}>
                                        {tf('{amount} short', {
                                            '{amount}': formatMoney(result.shortBy, currencySymbol),
                                        })}
                                    </Text>
                                    <Text style={styles.heroSub}>of upcoming payments</Text>
                                </View>
                                <Text style={p.label} translate={false}>
                                    {tf('{balance} today. {due} due before {date}.', {
                                        '{balance}': balanceLabel,
                                        '{due}': dueLabel,
                                        '{date}': endShort,
                                    })}
                                </Text>
                                <Timeline
                                    startLabel={t('Today')}
                                    endLabel={endShort}
                                    hasEnd
                                    ticks={ticks}
                                    amber
                                />
                            </View>
                        </Rise>

                        <Rise delay={RISE_STEP_MS}>
                            <View style={[p.card, p.list]}>
                                <BreakdownRow first label="Your budget" value={balanceLabel} />
                                <BreakdownRow
                                    label="Upcoming payments"
                                    value={formatNegativeMoney(result.dueInPeriod, currencySymbol)}
                                />
                                <BreakdownRow
                                    label="Short by"
                                    value={formatMoney(result.shortBy, currencySymbol)}
                                    amber
                                />
                            </View>
                        </Rise>

                        <Text style={p.label}>
                            Check the amounts and dates first — a payment that&apos;s already gone out
                            shouldn&apos;t be here. If it&apos;s right, your university&apos;s money advice
                            service and hardship fund are the usual first step.
                        </Text>
                    </>
                ) : null}

                {result.kind === 'estimate' ? (
                    <>
                        <View style={p.stack10}>
                            <Text style={p.h1}>Here&apos;s your number.</Text>
                            {spentLabel ? <Text style={p.body16} translate={false}>{spentLabel}</Text> : null}
                        </View>
                        <Rise>
                            <View style={[p.card, styles.numberCard]}>
                                <View style={styles.heroAmountRow}>
                                    <MoneyCountUp
                                        value={result.daily ?? null}
                                        format={(value) => formatMoney(value, currencySymbol)}
                                        style={p.moneyHero}
                                    />
                                    <Text style={styles.perDay}>a day</Text>
                                </View>
                                <Text style={[p.bodyStrong, styles.until]} translate={false}>{untilShort}</Text>
                                {protectedLine ? <Text style={[p.label, styles.until]} translate={false}>{protectedLine}</Text> : null}
                                <Pressable
                                    style={styles.billsRow}
                                    onPress={onGoPayments}
                                    accessibilityRole="button"
                                    accessibilityLabel={result.beforeBills ? 'Add rent or bills' : 'Change rent or bills'}
                                    // The label replaces the children for VoiceOver; the line under it is the hint.
                                    accessibilityHint={billsLine}
                                >
                                    <View style={p.rowFill}>
                                        <Text style={p.bodyStrong} translate={false}>
                                            {t(result.beforeBills ? 'Add rent or bills' : 'Change rent or bills')}
                                        </Text>
                                        <Text style={p.label} translate={false}>{billsLine}</Text>
                                    </View>
                                    <ChevronRight size={FIELD_ICON} color={textToken.secondary} />
                                </Pressable>
                            </View>
                        </Rise>

                        <Pressable
                            ph-label="onboarding.reveal-how"
                            onPress={onOpenHow}
                            hitSlop={10}
                            style={styles.quietLink}
                            accessibilityRole="button"
                            accessibilityLabel="How this is worked out"
                        >
                            <Text style={p.labelAccent}>How this is worked out</Text>
                        </Pressable>
                    </>
                ) : null}
            </ScrollView>

            <PlanFooter>
                {result.kind === 'shortfall' ? (
                    <>
                        <PlanButton ph-label="onboarding.reveal-save" title="Save my plan" onPress={onSave} />
                        <PlanButton ph-label="onboarding.reveal-payments" title="Review payments" onPress={onGoPayments} variant="quiet" />
                        <PlanButton
                            ph-label="onboarding.reveal-student-support"
                            title="Student money support"
                            onPress={onMoneySupport}
                            variant="quiet"
                        />
                    </>
                ) : null}
                {result.kind === 'estimate' ? (
                    <>
                        <PlanButton ph-label="onboarding.reveal-save" title="Save my plan" onPress={onSave} />
                        <PlanButton ph-label="onboarding.reveal-edit" title="Edit my answers" onPress={onEditAnswers} variant="quiet" />
                    </>
                ) : null}
                {result.kind === 'missing' ? (
                    <PlanButton ph-label="onboarding.reveal-edit" title="Edit my answers" onPress={onEditAnswers} variant="quiet" />
                ) : null}
            </PlanFooter>
        </View>
    );
}

/* ------------------------------------------------------------ breakdown row */

function BreakdownRow({
    label,
    value,
    first = false,
    amber = false,
    accentValue = false,
    rawLabel = false,
}: {
    label: string;
    value: string;
    first?: boolean;
    amber?: boolean;
    accentValue?: boolean;
    rawLabel?: boolean;
}) {
    return (
        <View style={[p.row, first && p.rowFirst]}>
            <Text
                style={[p.label, p.rowFill, amber && p.labelAmber, accentValue && p.labelPrimary]}
                translate={!rawLabel}
            >
                {label}
            </Text>
            <Text
                style={[
                    p.moneyRow,
                    amber && styles.valueAmber,
                    accentValue && styles.valueAccent,
                ]}
                translate={false}
            >
                {value}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    content: { gap: 20, paddingTop: 12 },
    heroCard: { padding: 20, gap: 12 },
    heroCardWide: { paddingVertical: 22, paddingHorizontal: 20, gap: 14 },
    heroAction: { marginTop: 4 },
    heroNumber: { gap: 4 },
    heroSub: { fontSize: 15, lineHeight: 22, color: textToken.primary },
    heroAmountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
    perDay: { fontSize: 15, lineHeight: 22, color: textToken.secondary },
    // The number card: the rent-or-bills row is its last line, so no bottom padding.
    numberCard: { paddingTop: 22, paddingHorizontal: 20 },
    until: { marginTop: 6 },
    billsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 64,
        marginTop: 18,
        borderTopWidth: 1,
        borderTopColor: border.divider,
    },
    valueAmber: { color: AMBER.text },
    valueAccent: { color: accent.light },
    quietLink: { alignSelf: 'flex-start', paddingVertical: 8 },
});

export default RevealScreen;
