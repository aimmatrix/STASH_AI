// components/onboarding/plan/screens/PaymentsScreen.tsx
//
// Q3 of 3 — "What needs paying before then?"
//
// The statement upload is the main path while the list is empty; the manual
// list sits underneath it, never instead of it. Once a statement has been read
// the offer collapses to a one-line receipt with "Upload another".
//
// Three different answers reach the reveal and they are NOT the same:
//   Show my weekly estimate → paymentsMode 'added'  (subtract the list)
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
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

/** Which inline state the statement panel is in. */
export type StatementPanelState = 'offer' | 'empty' | 'failed' | 'done';

export interface PaymentsScreenProps {
    currencySymbol: string;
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
            <StepHeader onBack={onBack} step={3} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={[p.scrollContent, styles.content]}
                showsVerticalScrollIndicator={false}
            >
                <View style={p.stack10}>
                    <Text style={p.h1}>What needs paying before then?</Text>
                    <Text style={p.body16} translate={false}>
                        {tf('Include rent, bills and anything you need to set aside before {date}.', {
                            '{date}': endShort,
                        })}
                    </Text>
                </View>

                {showOffer ? (
                    <>
                        <View style={[p.panel, styles.offerPanel]}>
                            <View style={styles.offerHead}>
                                <View style={p.iconTileSmall}>
                                    <FileText size={20} color={accent.light} strokeWidth={1.75} />
                                </View>
                                <View style={styles.offerHeadText}>
                                    <Text style={p.bodyStrong}>Let a statement do it</Text>
                                    <Text style={p.label}>CSV or PDF · about a minute</Text>
                                </View>
                            </View>
                            <Text style={p.label} translate={false}>
                                {tf(
                                    'We\'ll find rent, bills and subscriptions due before {date}. You check the list before anything is added.',
                                    { '{date}': endShort },
                                )}
                            </Text>
                            <PlanButton title="Upload a bank statement" onPress={onUploadStatement} />
                        </View>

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

                        <Text style={p.labelMuted}>Or add them yourself</Text>
                    </>
                ) : (
                    <View style={[p.panel, styles.donePanel]}>
                        <Check size={20} color={accent.light} strokeWidth={2} />
                        <View style={styles.doneText}>
                            <Text style={[p.labelPrimary, styles.doneTitle]}>Statement read</Text>
                            <Text style={p.meta} translate={false}>{statementDoneLine}</Text>
                        </View>
                        <Text
                            style={p.labelAccent}
                            onPress={onUploadStatement}
                            accessibilityRole="button"
                        >
                            Upload another
                        </Text>
                    </View>
                )}

                <View style={[p.card, p.list]}>
                    {payments.map((payment, index) => {
                        const outside = isOutsidePeriod(payment);
                        return (
                            <Pressable
                                key={payment.id}
                                style={[p.row, index === 0 && p.rowFirst]}
                                onPress={() => onEditPayment(payment)}
                                accessibilityRole="button"
                                accessibilityLabel={payment.name}
                            >
                                <View style={p.rowFill}>
                                    <View style={styles.nameRow}>
                                        <Text style={p.bodyStrong} translate={false}>{payment.name}</Text>
                                        {payment.source === 'statement' ? (
                                            <View style={[p.tag, p.pillGreen]}>
                                                <Text style={[p.tagText, p.pillGreenText]}>STATEMENT</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                    <Text
                                        style={outside ? p.labelAmber : p.label}
                                        translate={false}
                                    >
                                        {dueLabelFor(payment)}
                                    </Text>
                                </View>
                                <Text style={p.moneySmall} translate={false}>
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
                        style={p.row}
                        onPress={onAddPayment}
                        accessibilityRole="button"
                        accessibilityLabel="Add a payment"
                    >
                        <Plus size={18} color={accent.light} strokeWidth={2} />
                        <Text style={p.labelAccent}>Add a payment</Text>
                    </Pressable>
                </View>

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

                <Timeline
                    startLabel={t('Today')}
                    endLabel={endShort}
                    hasEnd
                    ticks={ticks}
                />

                <Text style={p.label}>
                    Your weekly money will cover anything you don&apos;t add here, such as food.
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
                    title="Show my weekly estimate"
                    onPress={onShowEstimate}
                    disabled={payments.length === 0}
                />
                <View style={styles.quietRow}>
                    {/* "Nothing due" contradicts a list the student has already
                        filled in — the primary button covers that case. */}
                    {payments.length === 0 ? (
                        <PlanButton
                            title="Nothing due"
                            onPress={onNothingDue}
                            variant="quiet"
                            style={styles.quietButton}
                        />
                    ) : null}
                    {payments.length === 0 ? <PlanButton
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
    offerPanel: { paddingTop: 18, paddingHorizontal: 18, paddingBottom: 16, gap: 12 },
    offerHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    offerHeadText: { flex: 1, gap: 2 },
    donePanel: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    doneText: { flex: 1, gap: 1 },
    doneTitle: { fontWeight: '600' },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    removeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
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
