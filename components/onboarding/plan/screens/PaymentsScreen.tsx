// components/onboarding/plan/screens/PaymentsScreen.tsx
//
// "What needs paying before then?" — an optional detour from the reveal
// ("Add rent or bills"), not a numbered step: the three questions are money,
// date and spend.
//
// Add payments directly, with statement scanning available below the list.
// After a scan, the offer becomes a receipt with "Upload another".
//
// Three different answers reach the reveal and they are NOT the same:
//   Show my daily number    → paymentsMode 'added'  (subtract the list)
//   Nothing due             → paymentsMode 'none'   (subtract 0, and say so)
//   I'll add these later    → paymentsMode 'later'  (subtract 0, label the
//                                                    result "before rent and
//                                                    bills")
// An unknown is never coerced to zero.

import { Check, FileText, Plus, X } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import type { PlanPayment } from '../types';
import { Alert, AlertText, alertTextStyles } from '../ui/Alert';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Timeline } from '../ui/Timeline';
import { Rise, riseDelay } from '../ui/Rise';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

/** Which inline state the statement panel is in. */
export type StatementPanelState = 'offer' | 'empty' | 'failed' | 'done';

export interface PaymentsScreenProps {
    currencySymbol: string;
    buildBudget?: boolean;
    payments: PlanPayment[];
    /** "5 October" — the end date, in every line that names it. */
    endShort: string;
    /** Sum of the payments due inside the period. */
    dueInPeriod: number;
    /** Tick positions along the timeline, 0..1. */
    ticks: number[];
    statementState: StatementPanelState;
    /** Transient "analysis is busy" notice, shown under the upload panel. */
    busyMessage?: string | null;
    /** "3 regular payments added · statement-aug-2026.csv". */
    statementDoneLine: string;
    /** Formatted "Due 15 September" / "15 October · after 5 October, not counted". */
    dueLabelFor: (payment: PlanPayment) => string;
    isOutsidePeriod: (payment: PlanPayment) => boolean;
    onUploadStatement: () => void;
    onAddPayment: () => void;
    onEditPayment: (payment: PlanPayment) => void;
    onRemovePayment: (payment: PlanPayment) => void;
    onShowEstimate: () => void;
    onNothingDue: () => void;
    onAddLater: () => void;
    onBack: () => void;
}

export function PaymentsScreen({
    currencySymbol,
    buildBudget,
    payments,
    endShort,
    dueInPeriod,
    ticks,
    statementState,
    busyMessage,
    statementDoneLine,
    dueLabelFor,
    isOutsidePeriod,
    onUploadStatement,
    onAddPayment,
    onEditPayment,
    onRemovePayment,
    onShowEstimate,
    onNothingDue,
    onAddLater,
    onBack,
}: PaymentsScreenProps) {
    const insets = useSafeAreaInsets();
    const showOffer = statementState !== 'done';

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.payments-back" onBack={onBack} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={[p.scrollContent, styles.content]}
                showsVerticalScrollIndicator={false}
            >
                <Rise>
                    <View style={p.stack10}>
                        <Text style={p.h1}>What needs paying before then?</Text>
                        <Text style={p.body16} translate={false}>
                            {tf('Rent, bills or subscriptions due by {date}. Later bills stay outside this plan.', {
                                '{date}': endShort,
                            })}
                        </Text>
                    </View>
                </Rise>

                <Rise delay={riseDelay(1)}>
                <View style={[p.card, p.list]}>
                    {payments.map((payment, index) => {
                        const outside = isOutsidePeriod(payment);
                        return (
                            <Pressable
                                key={payment.id}
                                style={[p.row, styles.paymentRow, index === 0 && p.rowFirst]}
                                onPress={() => onEditPayment(payment)}
                                accessibilityRole="button"
                                accessibilityLabel={payment.name}
                            >
                                <View style={p.rowFill}>
                                    <Text
                                        style={[p.bodyStrong, styles.paymentName]}
                                        numberOfLines={2}
                                        translate={false}
                                    >
                                        {payment.name}
                                    </Text>
                                    <View style={styles.metaRow}>
                                        <Text
                                            style={outside ? p.labelAmber : p.label}
                                            translate={false}
                                        >
                                            {dueLabelFor(payment)}
                                        </Text>
                                        {payment.source === 'statement' ? (
                                            <View style={[p.tag, p.pillGreen]}>
                                                <Text style={[p.tagText, p.pillGreenText]}>STATEMENT</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                </View>
                                <Text style={[p.moneySmall, styles.amount]} translate={false}>
                                    {formatMoney(payment.amount, currencySymbol)}
                                </Text>
                                <Pressable
                                    style={styles.removeButton}
                                    onPress={() => onRemovePayment(payment)}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Remove"
                                >
                                    <X size={16} color={textToken.muted} />
                                </Pressable>
                            </Pressable>
                        );
                    })}

                    {payments.length === 0 ? (
                        <View style={[p.row, p.rowFirst]}>
                            <Text style={p.label}>Nothing added yet.</Text>
                        </View>
                    ) : null}

                    <Pressable
                        ph-label="onboarding.payments-add"
                        style={p.row}
                        onPress={onAddPayment}
                        accessibilityRole="button"
                        accessibilityLabel="Add a payment"
                    >
                        <Plus size={18} color={accent.light} strokeWidth={2} />
                        <Text style={p.labelAccent}>Add a payment</Text>
                    </Pressable>
                </View>
                </Rise>

                {payments.length > 0 ? (
                    <View style={styles.totalRow}>
                        <Text style={p.label} translate={false}>
                            {tf('Total before {date}', { '{date}': endShort })}
                        </Text>
                        <Text style={p.moneySmall} translate={false}>
                            {formatMoney(dueInPeriod, currencySymbol)}
                        </Text>
                    </View>
                ) : null}

                {showOffer ? (
                    <>
                        <Pressable
                            ph-label="onboarding.payments-upload"
                            style={[p.card, styles.offerRow]}
                            onPress={onUploadStatement}
                            accessibilityRole="button"
                            accessibilityLabel="Choose statements"
                        >
                            <FileText size={20} color={textToken.secondary} strokeWidth={1.75} />
                            <View style={styles.offerHeadText}>
                                <Text style={p.labelPrimary}>Let a statement do it</Text>
                                <Text style={p.meta}>Up to 3 CSV or PDF files · about a minute</Text>
                            </View>
                            <Text style={p.labelAccent}>Upload</Text>
                        </Pressable>

                        {statementState === 'empty' ? (
                            <AlertText tone="amber">
                                Nothing regular showed up in your statement. Add what you pay each month below.
                            </AlertText>
                        ) : null}

                        {statementState === 'failed' ? (
                            <Alert tone="red">
                                <Text style={alertTextStyles.red}>
                                    We couldn&apos;t read this statement cleanly. CSV exports work best; for
                                    PDFs, use an unlocked statement with selectable text.
                                </Text>
                                <Text
                                    ph-label="onboarding.payments-upload"
                                    style={alertTextStyles.redAction}
                                    onPress={onUploadStatement}
                                    accessibilityRole="button"
                                >
                                    Try another statement
                                </Text>
                            </Alert>
                        ) : null}

                        {busyMessage ? (
                            <AlertText tone="red">{busyMessage}</AlertText>
                        ) : null}

                    </>
                ) : (
                    <View style={[p.panel, styles.donePanel]}>
                        <Check size={20} color={accent.light} strokeWidth={2} />
                        <View style={styles.doneText}>
                            <Text style={[p.labelPrimary, styles.doneTitle]}>Statement read</Text>
                            <Text style={p.meta} translate={false}>{statementDoneLine}</Text>
                        </View>
                        <Text
                            ph-label="onboarding.payments-upload"
                            style={p.labelAccent}
                            onPress={onUploadStatement}
                            accessibilityRole="button"
                        >
                            Upload another
                        </Text>
                    </View>
                )}

                <Rise delay={riseDelay(2)}>
                    <Timeline
                        startLabel={t('Today')}
                        endLabel={endShort}
                        hasEnd
                        ticks={ticks}
                    />
                </Rise>

                <Text style={p.label}>
                    Your daily number covers anything you don&apos;t add here, such as food.
                </Text>

                {showOffer ? (
                    <Text style={p.meta}>
                        Your statement is used only to find regular payments. Nothing is added without
                        your review.
                    </Text>
                ) : null}
            </ScrollView>

            <PlanFooter>
                <PlanButton
                    ph-label="onboarding.payments-continue"
                    title={buildBudget ? "Build my budget" : "Show my daily number"}
                    onPress={onShowEstimate}
                    disabled={payments.length === 0}
                />
                <View style={styles.quietRow}>
                    {/* "Nothing due" contradicts a list the student has already
                        filled in — the primary button covers that case. */}
                    {payments.length === 0 ? (
                        <PlanButton
                            ph-label="onboarding.payments-nothing-due"
                            title="Nothing due"
                            onPress={onNothingDue}
                            variant="quiet"
                            style={styles.quietButton}
                        />
                    ) : null}
                    {payments.length === 0 ? <PlanButton
                        ph-label="onboarding.payments-later"
                        title="I'll add these later"
                        onPress={onAddLater}
                        variant="quiet"
                        style={styles.quietButton}
                    /> : null}
                </View>
            </PlanFooter>
        </View>
    );
}

const styles = StyleSheet.create({
    content: { gap: 20 },
    offerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    offerHeadText: { flex: 1, minWidth: 0, gap: 2 },
    donePanel: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    doneText: { flex: 1, gap: 1 },
    doneTitle: { fontWeight: '600' },
    paymentRow: { alignItems: 'flex-start' },
    paymentName: { flexShrink: 1 },
    metaRow: {
        minWidth: 0,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
    },
    amount: { flexShrink: 0, marginTop: 1, textAlign: 'right' },
    removeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: -4,
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        paddingHorizontal: 4,
    },
    quietRow: { flexDirection: 'row', gap: 8 },
    quietButton: { flex: 1, width: undefined },
});

export default PaymentsScreen;
