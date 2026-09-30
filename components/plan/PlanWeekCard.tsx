// components/plan/PlanWeekCard.tsx
//
// "Your week, at a glance." — the Home card a student lands on straight after
// the weekly-plan onboarding, so the number they were just shown is still on
// screen the next time they open the app.
//
// Design: docs/design/student-onboarding/Prototype.template.html (the HOME
// sc-if block). Same surfaces as the onboarding screens (planStyles) and the
// same Timeline component, so the reveal and the dashboard cannot drift.
//
// Every visible string is a plain English literal through t()/tf(): source-keyed
// i18n matches on the exact English, so a template literal would never
// translate. Anything filled by tf() renders with translate={false} — it has
// already been through the store.

import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CalendarDays, Plus } from 'lucide-react-native';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { Timeline } from '../onboarding/plan/ui/Timeline';
import { planStyles as p } from '../onboarding/plan/ui/planStyles';
import { formatMoney, t, tf } from '../onboarding/plan/ui/format';
import { accent, border, control, moneyFont, radius, surface, text as textToken, type as typeToken } from '../../constants/designTokens';
import { DateSheet } from '../onboarding/plan/sheets/DateSheet';
import { todayIso, targetEndDate, daysBetweenIso, formatDayMonth } from '../../lib/plan/planMath';
import type { UsePlanWeek } from '../../hooks/usePlanWeek';

export interface PlanWeekCardProps {
    plan: UsePlanWeek;
    /** Opens the same transaction sheet the dashboard "+" opens. */
    onAddSpend?: () => void;
    /** Dashboard supplies one persistent expense action outside this card. */
    showAddSpend?: boolean;
}

/** Where "Improve your plan" goes — money dates / income (app/money-plan.tsx). */
const IMPROVE_ROUTE = '/money-plan' as Href;

export function PlanWeekCard({ plan, onAddSpend, showAddSpend = true }: PlanWeekCardProps) {
    const router = useRouter();
    const [dateOpen, setDateOpen] = useState(false);
    const [dateError, setDateError] = useState(false);
    const [dateSaving, setDateSaving] = useState(false);
    const dateSheet = <DateSheet visible={dateOpen} onClose={() => setDateOpen(false)}
        today={todayIso()} endDate={targetEndDate(todayIso())}
        formatLongDate={formatDayMonth} daysFromToday={date => daysBetweenIso(todayIso(), date)}
        onSave={date => {
            if (dateSaving || !plan.setEndDate) return;
            setDateSaving(true);
            void plan.setEndDate(date).then(() => { setDateOpen(false); setDateError(false); })
                .catch(() => { setDateOpen(false); setDateError(true); })
                .finally(() => setDateSaving(false));
        }} />;
    const symbol = plan.currencySymbol;
    const endShort = formatDayMonth(plan.endDate);
    const shortfall = plan.kind === 'shortfall';

    if (plan.status === 'error') {
        return <View style={[p.card, styles.expired]}>
            <Text style={p.bodyStrong}>Your weekly estimate is unavailable</Text>
            <Text style={p.label}>We couldn't load your balance and payments. Try again to see your current plan.</Text>
            <Pressable style={styles.secondary} onPress={() => void plan.refresh()} accessibilityRole="button">
                <Text style={styles.secondaryText}>Try again</Text>
            </Pressable>
        </View>;
    }

    // The period the student set has passed. Dividing what is left over zero
    // days would be a lie, so the card stops answering and asks for the next
    // date instead — one small block, not the whole week surface.
    if (plan.status === 'expired') {
        return (
            <View style={styles.wrap}>
                <View style={[p.card, styles.expired]}>
                    <Text style={p.labelMuted} translate={false}>
                        {tf('Your plan ran to {date}.', { '{date}': endShort })}
                    </Text>
                    <Pressable
                        style={styles.secondary}
                        onPress={() => setDateOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel={t('Set a new date')}
                    >
                        <Text style={styles.secondaryText}>Set a new date</Text>
                    </Pressable>
                    {dateError ? <Text style={p.labelDanger}>Could not save the new date. Please try again.</Text> : null}
                </View>
                {dateSheet}
            </View>
        );
    }

    // "Until 5 October · 4 weeks" — one line, one translation key.
    const untilLabel = tf('Until {date} · {period}', {
        '{date}': endShort,
        '{period}': plan.periodLabel,
    });
    const supportLine = plan.supportLine.template
        ? tf(plan.supportLine.template, plan.supportLine.vars)
        : '';

    return (
        <View style={styles.wrap}>
            <Text style={styles.h1}>Your week, at a glance.</Text>

            <View style={[p.panel, styles.panel, shortfall && styles.panelAmber]}>
                <View style={p.rowBetween}>
                    <Text style={[p.labelAccent, shortfall && p.labelAmber]}>
                        {shortfall ? 'Short this period' : 'This week'}
                    </Text>
                    <Text style={p.meta} translate={false}>{untilLabel}</Text>
                </View>

                <View style={styles.moneyRow}>
                    <Text style={styles.money} translate={false}>
                        {shortfall
                            ? formatMoney(plan.shortBy, symbol)
                            : formatMoney(plan.weekly, symbol)}
                    </Text>
                    <Text style={p.label}>{shortfall ? 'short by' : '/ week'}</Text>
                </View>

                {supportLine ? (
                    <Text style={p.label} translate={false}>{supportLine}</Text>
                ) : null}

                <Timeline
                    startLabel={t('Today')}
                    endLabel={endShort}
                    hasEnd
                    ticks={plan.ticks}
                    amber={shortfall}
                />
            </View>

            {plan.nextPayment ? (
                <View style={[p.card, styles.nextRow]}>
                    <View style={styles.nextIcon}>
                        <CalendarDays size={18} color="#fbbf24" strokeWidth={1.75} />
                    </View>
                    <View style={p.rowFill}>
                        <Text style={p.labelMuted}>Next payment</Text>
                        <Text style={p.bodyStrong} translate={false}>
                            {tf('{name} · {amount} · {date}', {
                                '{name}': plan.nextPayment.name,
                                '{amount}': formatMoney(plan.nextPayment.amount, symbol),
                                '{date}': formatDayMonth(plan.nextPayment.due),
                            })}
                        </Text>
                    </View>
                </View>
            ) : null}

            {showAddSpend && (
                <Pressable
                    style={styles.primary}
                    onPress={onAddSpend}
                    disabled={!onAddSpend}
                    accessibilityRole="button"
                    accessibilityLabel={t('Add expense')}
                >
                    <Plus size={18} color={accent.onAccent} strokeWidth={2.25} />
                    <Text style={styles.primaryText}>Add expense</Text>
                </Pressable>
            )}

            <Pressable
                style={[p.card, styles.improveRow]}
                onPress={() => { router.push(IMPROVE_ROUTE); }}
                accessibilityRole="button"
                accessibilityLabel={t('Improve your plan')}
            >
                <View style={p.rowFill}>
                    <Text style={p.labelPrimary}>Improve your plan</Text>
                    <Text style={p.meta}>Statement import, money dates, income</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { flexDirection: 'column', gap: 12, marginBottom: 16 },
    h1: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4, color: textToken.primary },
    panel: { padding: 20, flexDirection: 'column', gap: 12 },
    panelAmber: { borderColor: 'rgba(245,158,11,0.30)' },
    moneyRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    money: { fontFamily: moneyFont, fontSize: 44, lineHeight: 48, color: textToken.bright },
    nextRow: { padding: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
    nextIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: 'rgba(245,158,11,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    primary: {
        height: control.height,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    primaryText: { ...typeToken.button, color: accent.onAccent },
    improveRow: {
        padding: 14,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: surface.card,
        borderColor: border.hairline,
    },
    chevron: { fontSize: 20, lineHeight: 24, color: textToken.muted },
    expired: { padding: 18, flexDirection: 'column', gap: 12 },
    secondary: {
        height: control.socialHeight,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.35)',
    },
    secondaryText: { ...typeToken.button, color: accent.light },
});

export default PlanWeekCard;
