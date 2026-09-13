// components/onboarding/plan/screens/RevealScreen.tsx
//
// The answer. Three shapes, chosen by PlanResult.kind:
//
//   missing   — a balance was never entered. Say what IS known, and offer the
//               one thing that would finish it. Never guess a number.
//   shortfall — payments exceed the money. Amber, never celebratory, and never
//               a negative weekly figure. The advice is to check the dates
//               first, then the university's money advice service.
//   estimate  — the weekly number. If paymentsMode was 'later' it carries the
//               BEFORE RENT AND BILLS pill and an action to go back and add
//               them, because an unknown was not silently treated as zero.
//
// Motion: the hero card rises 240ms, the breakdown 80ms behind it, the timeline
// fill grows once over 420ms. All of it is skipped under Reduce Motion.

import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { STARTER_CATEGORIES, type StarterAmounts } from '../../../../lib/plan/planBudgetBuilder';
import type { PlanResult } from '../types';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Timeline } from '../ui/Timeline';
import { formatMoney, formatNegativeMoney, t, tf } from '../ui/format';
import { AMBER, planStyles as p } from '../ui/planStyles';
import { useReducedMotion } from '../ui/useReducedMotion';

const RISE_MS = 240;
const RISE_STEP_MS = 80;

export interface RevealScreenProps {
    result: PlanResult;
    categoryBudget?: StarterAmounts;
    onEditCategoryBudget?: () => void;
    currencySymbol: string;
    /** "5 October". */
    endShort: string;
    /** "Until 5 October · 4 weeks" / "For the next 4 weeks · a target you chose". */
    untilLabel: string;
    /** The one-line explanation under the hero number. */
    supportLine: string;
    /** "4 weeks" / "26 days". */
    periodLabel: string;
    /** Tick positions along the timeline, 0..1. */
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
    categoryBudget,
    onEditCategoryBudget,
    currencySymbol,
    endShort,
    untilLabel,
    supportLine,
    periodLabel,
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
            <StepHeader onBack={onBack} />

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
                                    We can&apos;t work out a weekly amount without today&apos;s balance.
                                </Text>
                                <Text style={p.label} translate={false}>
                                    {tf(
                                        'We have your date ({date}) and {amount} in payments. Add how much you have today and the estimate will appear here.',
                                        { '{date}': endShort, '{amount}': dueLabel },
                                    )}
                                </Text>
                                <PlanButton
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
                        <Text style={p.h1}>Here&apos;s your week.</Text>
                        <Rise>
                            <View style={[p.card, styles.heroCard, styles.heroCardWide]}>
                                {result.beforeBills ? (
                                    <View style={[p.pill, p.pillAmber]}>
                                        <Text style={[p.pillText, p.pillAmberText]}>
                                            BEFORE RENT AND BILLS
                                        </Text>
                                    </View>
                                ) : null}
                                <View style={styles.heroAmountRow}>
                                    <Text style={p.moneyHero} translate={false}>
                                        {formatMoney(result.weekly, currencySymbol)}
                                    </Text>
                                    <Text style={styles.perWeek}>/ week</Text>
                                </View>
                                <View style={styles.heroNumber}>
                                    <Text style={p.bodyStrong}>Estimated weekly spending money</Text>
                                    <Text style={p.label} translate={false}>{untilLabel}</Text>
                                </View>
                                <Text style={p.labelPrimary} translate={false}>{supportLine}</Text>
                                <Timeline
                                    startLabel={t('Today')}
                                    endLabel={endShort}
                                    hasEnd
                                    ticks={ticks}
                                    animate
                                />
                            </View>
                        </Rise>

                        {result.beforeBills ? (
                            <PlanButton
                                title="Add upcoming payments"
                                onPress={onGoPayments}
                                variant="secondary"
                            />
                        ) : null}

                        <Rise delay={RISE_STEP_MS}>
                            <View style={[p.card, p.list]}>
                                <BreakdownRow first label="Your budget" value={balanceLabel} />
                                <BreakdownRow
                                    label="Upcoming payments"
                                    value={
                                        result.beforeBills
                                            ? t('Not added yet')
                                            : result.dueCounted > 0
                                                ? formatNegativeMoney(result.dueInPeriod, currencySymbol)
                                                : formatMoney(0, currencySymbol)
                                    }
                                    amber={result.beforeBills}
                                />
                                <BreakdownRow
                                    label={tf('Left for {period}', { '{period}': periodLabel })}
                                    rawLabel
                                    value={formatMoney(result.left, currencySymbol)}
                                    accentValue
                                />
                            </View>
                        </Rise>

                        {categoryBudget ? <View style={p.stack10}>
                            <Text style={p.bodyStrong}>Your spending breakdown</Text>
                            <Text style={p.label} translate={false}>{tf('For today to {date}', { '{date}': endShort })}</Text>
                            <View style={[p.card, p.list]}>
                                {STARTER_CATEGORIES.map(({ category, label }, index) => (
                                    <BreakdownRow key={category} first={index === 0} label={label} value={formatMoney(categoryBudget[category], currencySymbol)} />
                                ))}
                            </View>
                            {onEditCategoryBudget ? <PlanButton title="Adjust my budget" onPress={onEditCategoryBudget} variant="grey" /> : null}
                        </View> : null}
                        <Text style={p.label}>
                            For food, everyday spending and anything else you haven&apos;t set aside.
                        </Text>
                        <Text style={p.labelMuted}>
                            Based on what you entered. Update your plan when things change.
                        </Text>
                        <Text
                            style={[p.labelAccent, styles.howLink]}
                            onPress={onOpenHow}
                            accessibilityRole="button"
                        >
                            How this is worked out
                        </Text>
                    </>
                ) : null}
            </ScrollView>

            <PlanFooter>
                {result.kind === 'shortfall' ? (
                    <>
                        <PlanButton title="Save my plan" onPress={onSave} />
                        <PlanButton title="Review payments" onPress={onGoPayments} variant="quiet" />
                        <PlanButton
                            title="Student money support"
                            onPress={onMoneySupport}
                            variant="quiet"
                        />
                    </>
                ) : null}
                {result.kind === 'estimate' ? (
                    <>
                        <PlanButton title="Save my plan" onPress={onSave} />
                        <PlanButton title="Edit my answers" onPress={onEditAnswers} variant="quiet" />
                    </>
                ) : null}
                {result.kind === 'missing' ? (
                    <PlanButton title="Edit my answers" onPress={onEditAnswers} variant="quiet" />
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

/* -------------------------------------------------------------------- rise */

/** 240ms fade-and-lift, skipped entirely under Reduce Motion. */
function Rise({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
    const reduceMotion = useReducedMotion();
    const progress = useSharedValue(reduceMotion ? 1 : 0);

    React.useEffect(() => {
        if (reduceMotion) { progress.value = 1; return; }
        progress.value = withDelay(delay, withTiming(1, { duration: RISE_MS }));
    }, [reduceMotion, delay, progress]);

    const style = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [{ translateY: (1 - progress.value) * 10 }],
    }));

    return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
    content: { gap: 20, paddingTop: 12 },
    heroCard: { padding: 20, gap: 12 },
    heroCardWide: { paddingVertical: 22, paddingHorizontal: 20, gap: 14 },
    heroAction: { marginTop: 4 },
    heroNumber: { gap: 4 },
    heroSub: { fontSize: 15, lineHeight: 22, color: textToken.primary },
    heroAmountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
    perWeek: { fontSize: 15, lineHeight: 22, color: textToken.secondary },
    valueAmber: { color: AMBER.text },
    valueAccent: { color: accent.light },
    howLink: { paddingVertical: 8 },
});

export default RevealScreen;
