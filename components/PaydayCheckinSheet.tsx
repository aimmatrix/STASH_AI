// components/PaydayCheckinSheet.tsx
//
// Payday check-in sheet for hourly-paid weekly/bi-weekly earners (16-25y/o
// hourly workers). Fixed-pay users get auto-credited on payday; hourly users
// get this 3-second sheet instead — hours prefilled, live £ preview, one tap
// "I got paid" -> income logged via lib/hourlyCheckin.ts.
//
// Visual language copied from components/QuickExpenseModal.tsx (bottom sheet,
// backdrop, handle bar) and components/AddCashModal.tsx (money input shell,
// parseMoneyInput usage). Accent colour follows PaydaySuccessModal (#10B981)
// so the check-in flows visually into the celebration that follows it.

import * as Haptics from 'expo-haptics';
import { Minus, Plus, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { InputAccessoryView, Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    getLastCheckinHours,
    skipHourlyCheckin,
    submitHourlyCheckin,
    type HourlyCheckinPending,
} from '../lib/hourlyCheckin';

const INPUT_ACCESSORY_ID = 'paydayCheckinHours';
const STEP = 0.5;
const DEFAULT_HOURS = 20;

interface PaydayCheckinSheetProps {
    visible: boolean;
    pending: HourlyCheckinPending | null;
    onClose: () => void;
    onSuccess: (result: { amount: number; currencySymbol: string }) => void;
}

function formatHours(n: number): string {
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function PaydayCheckinSheet({ visible, pending, onClose, onSuccess }: PaydayCheckinSheetProps) {
    const [hoursText, setHoursText] = useState(String(DEFAULT_HOURS));
    const [lastHours, setLastHours] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // null = amount follows hours x rate. Non-null = the user typed what they
    // were actually paid (tips, overtime, deductions) and that wins.
    const [amountText, setAmountText] = useState<string | null>(null);

    // Prefill priority: last confirmed hours -> profile typical hours -> 20.
    useEffect(() => {
        if (!visible) return;
        let cancelled = false;
        setError(null);
        setLoading(false);
        setAmountText(null);
        (async () => {
            const last = await getLastCheckinHours();
            if (cancelled) return;
            setLastHours(last);
            const prefill = last ?? pending?.typicalHours ?? DEFAULT_HOURS;
            setHoursText(formatHours(prefill));
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const parsedHours = parseMoneyInput(hoursText);
    const derivedAmount = useMemo(() => {
        if (!pending || !Number.isFinite(parsedHours) || parsedHours < 0) return 0;
        return Math.round(parsedHours * pending.hourlyRate * 100) / 100;
    }, [parsedHours, pending]);

    const overrideAmount = amountText == null ? null : parseMoneyInput(amountText);
    const previewAmount = overrideAmount != null && Number.isFinite(overrideAmount) && overrideAmount >= 0
        ? overrideAmount
        : derivedAmount;

    const adjustHours = (delta: number) => {
        if (loading) return;
        const current = Number.isFinite(parsedHours) ? parsedHours : 0;
        const next = Math.max(0, Math.round((current + delta) * 2) / 2);
        setHoursText(formatHours(next));
        Haptics.selectionAsync().catch(() => {});
    };

    const applyChip = (value: number) => {
        if (loading) return;
        setHoursText(formatHours(value));
        Haptics.selectionAsync().catch(() => {});
    };

    const handleSubmit = async () => {
        if (loading || !pending) return;
        setLoading(true);
        setError(null);
        try {
            const result = await submitHourlyCheckin(
                parsedHours,
                amountText == null ? undefined : (overrideAmount ?? NaN),
            );
            if (result.status === 'success') {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                onSuccess({ amount: result.amount, currencySymbol: result.currencySymbol });
                onClose();
                return;
            }
            if (result.status === 'invalid_hours') {
                setError(result.message);
                return;
            }
            if (result.status === 'error') {
                setError(result.message);
                return;
            }
            // 'already_processed' / 'not_due' — nothing left to do here.
            onClose();
        } finally {
            setLoading(false);
        }
    };

    const handleSkip = async () => {
        if (loading) return;
        setLoading(true);
        try {
            await skipHourlyCheckin();
        } finally {
            setLoading(false);
            onClose();
        }
    };

    const handleDismiss = () => {
        if (loading) return;
        // Plain close — no state change, sheet can re-prompt next day.
        onClose();
    };

    if (!pending) return null;

    const subtitle = pending.missedCount > 1
        ? translateUiString('This covers your last {n} paydays — how many hours did you work in total?').replace('{n}', String(pending.missedCount))
        : pending.cadence === 'biweekly'
            ? translateUiString('How many hours did you work these 2 weeks?')
            : translateUiString('How many hours did you work this week?');

    const submitLabel = translateUiString('I got paid {amount}').replace(
        '{amount}',
        `${pending.currencySymbol}${previewAmount.toFixed(2)}`,
    );

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent
            statusBarTranslucent
            onRequestClose={handleDismiss}
        >
            <Pressable style={() => styles.backdrop} onPress={handleDismiss} />

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.sheet}
            >
                <View style={styles.handle} />

                <View style={styles.header}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.title}>Payday 💰</Text>
                        <Text style={styles.subtitle}>{subtitle}</Text>
                    </View>
                    <Pressable onPress={handleDismiss} style={styles.closeBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
                        <X color="#9CA3AF" size={20} />
                    </Pressable>
                </View>

                {/* Hours stepper + direct entry */}
                <View style={styles.stepperRow}>
                    <Pressable
                        style={[styles.stepperBtn, loading && styles.disabled]}
                        onPress={() => adjustHours(-STEP)}
                        disabled={loading}
                        accessibilityRole="button"
                        accessibilityLabel="Decrease hours by half an hour"
                    >
                        <Minus size={20} color="#10B981" />
                    </Pressable>

                    <View style={styles.hoursInputWrap}>
                        <TextInput
                            style={styles.hoursInput}
                            value={hoursText}
                            onChangeText={setHoursText}
                            keyboardType="decimal-pad"
                            returnKeyType="done"
                            editable={!loading}
                            inputAccessoryViewID={Platform.OS === 'ios' ? INPUT_ACCESSORY_ID : undefined}
                            onSubmitEditing={() => Keyboard.dismiss()}
                            accessibilityLabel="Hours worked"
                        />
                        <Text style={styles.hoursSuffix}>hours</Text>
                    </View>

                    <Pressable
                        style={[styles.stepperBtn, loading && styles.disabled]}
                        onPress={() => adjustHours(STEP)}
                        disabled={loading}
                        accessibilityRole="button"
                        accessibilityLabel="Increase hours by half an hour"
                    >
                        <Plus size={20} color="#10B981" />
                    </Pressable>
                </View>

                {/* One-tap chips */}
                {(lastHours != null || pending.typicalHours != null) && (
                    <View style={styles.chipRow}>
                        {lastHours != null && (
                            <Pressable
                                style={styles.chip}
                                onPress={() => applyChip(lastHours)}
                                disabled={loading}
                                accessibilityRole="button"
                            >
                                <Text style={styles.chipText}>
                                    {translateUiString('Same as last time · {h}h').replace('{h}', formatHours(lastHours))}
                                </Text>
                            </Pressable>
                        )}
                        {pending.typicalHours != null && (
                            <Pressable
                                style={styles.chip}
                                onPress={() => applyChip(pending.typicalHours as number)}
                                disabled={loading}
                                accessibilityRole="button"
                            >
                                <Text style={styles.chipText}>
                                    {translateUiString('Usual · {h}h').replace('{h}', formatHours(pending.typicalHours))}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}

                {/* Live amount preview — tap to type what you were actually
                    paid (tips, overtime, deductions) instead of hours x rate. */}
                <View style={styles.previewWrap}>
                    {amountText == null ? (
                        <>
                            <Text style={styles.previewValue}>
                                {pending.currencySymbol}{previewAmount.toFixed(2)}
                            </Text>
                            <Pressable
                                onPress={() => {
                                    if (loading) return;
                                    setAmountText(derivedAmount.toFixed(2));
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                disabled={loading}
                                style={styles.amountLink}
                                accessibilityRole="button"
                                accessibilityLabel="Enter a different amount"
                            >
                                <Text style={styles.amountLinkText}>{translateUiString('Paid a different amount?')}</Text>
                            </Pressable>
                        </>
                    ) : (
                        <>
                            <View style={styles.amountInputRow}>
                                <Text style={styles.previewValue}>{pending.currencySymbol}</Text>
                                <TextInput
                                    style={[styles.previewValue, styles.amountInput]}
                                    value={amountText}
                                    onChangeText={setAmountText}
                                    keyboardType="decimal-pad"
                                    returnKeyType="done"
                                    editable={!loading}
                                    autoFocus
                                    selectTextOnFocus
                                    inputAccessoryViewID={Platform.OS === 'ios' ? INPUT_ACCESSORY_ID : undefined}
                                    onSubmitEditing={() => Keyboard.dismiss()}
                                    accessibilityLabel="Amount you were paid"
                                />
                            </View>
                            <Pressable
                                onPress={() => {
                                    if (loading) return;
                                    setAmountText(null);
                                    Keyboard.dismiss();
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                disabled={loading}
                                style={styles.amountLink}
                                accessibilityRole="button"
                                accessibilityLabel="Go back to hours times rate"
                            >
                                <Text style={styles.amountLinkText}>
                                    {translateUiString('Use {amount} ({h}h × rate)')
                                        .replace('{amount}', `${pending.currencySymbol}${derivedAmount.toFixed(2)}`)
                                        .replace('{h}', formatHours(Number.isFinite(parsedHours) ? parsedHours : 0))}
                                </Text>
                            </Pressable>
                        </>
                    )}
                </View>

                {error && <Text style={styles.errorText}>{error}</Text>}

                <Pressable
                    style={[styles.submitBtn, loading && styles.disabled]}
                    onPress={handleSubmit}
                    disabled={loading}
                    accessibilityRole="button"
                >
                    <Text style={styles.submitText}>{loading ? 'Saving…' : submitLabel}</Text>
                </Pressable>

                <Pressable onPress={handleSkip} disabled={loading} style={styles.skipLink} accessibilityRole="button">
                    <Text style={styles.skipText}>I wasn't paid</Text>
                </Pressable>
            </KeyboardAvoidingView>

            {Platform.OS === 'ios' && (
                <InputAccessoryView nativeID={INPUT_ACCESSORY_ID}>
                    <View style={styles.doneBar}>
                        <Pressable onPress={() => Keyboard.dismiss()} style={styles.doneBarBtn}>
                            <Text style={styles.doneBarText}>Done</Text>
                        </Pressable>
                    </View>
                </InputAccessoryView>
            )}
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        paddingHorizontal: 24,
        paddingTop: 10,
        gap: 18,
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#666666',
        alignSelf: 'center',
        marginBottom: 4,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    subtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 19,
    },
    closeBtn: {
        padding: 4,
    },
    stepperRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    stepperBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#10B98120',
        borderWidth: 1,
        borderColor: '#10B98155',
        alignItems: 'center',
        justifyContent: 'center',
    },
    hoursInputWrap: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        paddingVertical: 14,
        gap: 6,
    },
    hoursInput: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        textAlign: 'right',
        minWidth: 60,
        padding: 0,
    },
    hoursSuffix: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        backgroundColor: '#10B98115',
        borderWidth: 1,
        borderColor: '#10B98155',
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    chipText: {
        color: '#10B981',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    previewWrap: {
        alignItems: 'center',
        paddingVertical: 4,
    },
    previewValue: {
        fontSize: 40,
        fontWeight: '800',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
    },
    amountInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    amountInput: {
        minWidth: 100,
        padding: 0,
        textAlign: 'left',
    },
    amountLink: {
        paddingTop: 6,
        paddingHorizontal: 8,
    },
    amountLinkText: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
        textDecorationLine: 'underline',
    },
    errorText: {
        color: '#F87171',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
        marginTop: -8,
    },
    submitBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    submitText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    disabled: {
        opacity: 0.5,
    },
    skipLink: {
        alignItems: 'center',
        paddingVertical: 4,
    },
    skipText: {
        fontSize: 14,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
    },
    doneBar: {
        backgroundColor: '#1C1C1E',
        borderTopWidth: 1,
        borderTopColor: '#333333',
        paddingHorizontal: 16,
        paddingVertical: 8,
        alignItems: 'flex-end',
    },
    doneBarBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    doneBarText: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
});
