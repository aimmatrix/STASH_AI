// components/HourlyHoursModal.tsx
//
// "How many hours did you work?" — the confirmation an hourly-paid user fills
// in before payday is credited. Deliberately blank on open (see below): a
// pre-filled average makes one-tap over-crediting too easy.
//
// Where it lives matters. This renders INSIDE components/BiometricVault, the
// Face ID gate itself, driven by the `onHourlyHoursPrompt` event bus that a
// tapped `hourly_hours_prompt` notification fires — including on cold start,
// where the tap arrives while the launch splash and the Face ID sheet are
// still up. That is the exact scenario in which a transparent native RN Modal
// gets orphaned as an invisible window that keeps swallowing every tap after
// its children stop painting, leaving the screen underneath looking normal and
// frozen (the class documented in ScreenOverlay.tsx). So it presents through
// components/ScreenOverlay instead — in-tree, nothing to orphan — exactly like
// its sibling in the same JSX block, PaydaySuccessModal.
//
// Deltas from the Modal it replaced:
//
//  • No exit animation. ScreenOverlay has none by design (an overlay that
//    lingers while animating out IS the tap-eating window), so the card now
//    disappears in one frame instead of cross-dissolving. The entry fade
//    stays, slightly different: 180ms Easing.out(cubic) on an in-tree opacity
//    rather than the native fade.
//
//  • Coverage. ScreenOverlay fills the screen's CONTENT BOX, not the window.
//    The host here is BiometricVault's root `<View style={{flex: 1}}>`, which
//    is a direct child of the app's GestureHandlerRootView with only
//    absolutely positioned siblings, so the box is the full window and the
//    0.78 scrim still reaches the status bar.
//
//  • Stacking against the lock screen is unchanged. BiometricVault draws its
//    lock UI as a LATER sibling of this component, so in tree order it would
//    paint on top; ScreenOverlay's zIndex/elevation of 10_000 beats the lock
//    view's default, which reproduces what the native Modal window did. (The
//    prompt only opens while unlocked — this is about the app re-locking
//    underneath an open prompt.)
//
//  • A raised keyboard does not shrink the box the card is centred in: iOS
//    never resizes the root view and app.json sets Android's
//    `softwareKeyboardLayoutMode: "pan"`. OverlayKeyboardAvoidingView is used
//    rather than a bare KeyboardAvoidingView because RN's KAV measures itself
//    PARENT-relative; inside an overlay it needs the overlay's own window
//    offset added (zero at this mount, correct if the mount ever moves).
//
//  • Hardware Back still dismisses — ScreenOverlay owns and consumes it.

import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    StyleSheet,
    View,
} from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { calculateConfirmedHourlyPay } from '../lib/hourlyPay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';

interface HourlyHoursModalProps {
    visible: boolean;
    paydayDate: string;
    hourlyRate: number;
    suggestedHours: number;
    currencySymbol: string;
    submitting?: boolean;
    errorMessage?: string;
    onSubmit: (hours: number) => void;
    onDismiss: () => void;
}

export function HourlyHoursModal({
    visible,
    paydayDate,
    hourlyRate,
    suggestedHours,
    currencySymbol,
    submitting = false,
    errorMessage,
    onSubmit,
    onDismiss,
}: HourlyHoursModalProps) {
    const [hoursText, setHoursText] = useState('');

    useEffect(() => {
        if (visible) {
            // Deliberately blank: pre-filling the average makes a one-tap
            // confirmation too easy and recreates the exact over-crediting
            // problem this flow is designed to prevent.
            setHoursText('');
        }
    }, [visible, suggestedHours, paydayDate]);

    const hours = Number(hoursText);
    const valid = hoursText.trim() !== '' && Number.isFinite(hours) && hours >= 0 && hours <= 744;
    const amount = useMemo(
        () => valid ? calculateConfirmedHourlyPay(hourlyRate, hours) : 0,
        [hourlyRate, hours, valid],
    );
    const displayPayday = paydayDate
        ? new Date(`${paydayDate}T12:00:00`).toLocaleDateString('en-GB', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
        })
        : '';

    return (
        <ScreenOverlay
            visible={visible}
            animationType="fade"
            onRequestClose={onDismiss}
            testID="hourly-hours-overlay"
        >
            <OverlayKeyboardAvoidingView
                style={styles.overlay}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <Pressable style={() => styles.backdrop} onPress={onDismiss} testID="hourly-hours-backdrop" />
                <View style={styles.card}>
                    <Text style={styles.eyebrow}>UPCOMING PAYDAY</Text>
                    <Text style={styles.title}>How many hours did you work?</Text>
                    <Text style={styles.subtitle}>
                        Your average is only a planning estimate. Enter the actual hours for this pay period.
                    </Text>

                    <View style={styles.paydayRow}>
                        <Text style={styles.muted}>Payday</Text>
                        <Text style={styles.payday}>{displayPayday}</Text>
                    </View>

                    <Text style={styles.inputLabel}>Actual hours this pay period</Text>
                    {suggestedHours > 0 && (
                        <Text style={styles.averageHint}>
                            Your planning average for this period is about {suggestedHours.toLocaleString(undefined, { maximumFractionDigits: 2 })} hours.
                        </Text>
                    )}
                    <TextInput
                        style={styles.input}
                        value={hoursText}
                        onChangeText={setHoursText}
                        keyboardType="decimal-pad"
                        placeholder="e.g. 18.5"
                        placeholderTextColor="#6B7280"
                        autoFocus
                        editable={!submitting}
                        accessibilityLabel="Actual hours worked this pay period"
                    />

                    <View style={styles.calculation}>
                        <Text style={styles.calculationLabel}>
                            {valid
                                ? `${hours.toLocaleString()} hours × ${currencySymbol}${hourlyRate.toLocaleString()}`
                                : `Hourly rate ${currencySymbol}${hourlyRate.toLocaleString()}`}
                        </Text>
                        <Text style={styles.amount}>{currencySymbol}{amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</Text>
                    </View>

                    {!!errorMessage && <Text style={styles.error}>{errorMessage}</Text>}

                    <Pressable
                        style={[styles.submit, (!valid || submitting) && styles.submitDisabled]}
                        onPress={() => valid && onSubmit(hours)}
                        disabled={!valid || submitting}
                        accessibilityRole="button"
                        accessibilityLabel="Confirm hours worked"
                    >
                        {submitting
                            ? <ActivityIndicator color="#000" />
                            : <Text style={styles.submitText}>Confirm hours</Text>}
                    </Pressable>
                    <Text style={styles.footnote}>
                        This amount will be added on payday, not before.
                    </Text>
                </View>
            </OverlayKeyboardAvoidingView>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        padding: 24,
        backgroundColor: 'rgba(0,0,0,0.78)',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    card: {
        borderRadius: 24,
        padding: 24,
        backgroundColor: '#0B0F14',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.28)',
    },
    eyebrow: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.4,
        marginBottom: 8,
    },
    title: {
        color: '#FFF',
        fontSize: 24,
        fontWeight: '700',
        marginBottom: 8,
    },
    subtitle: {
        color: '#9CA3AF',
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 20,
    },
    paydayRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: '#1F2937',
        marginBottom: 20,
    },
    muted: { color: '#9CA3AF', fontSize: 13 },
    payday: { color: '#FFF', fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
    inputLabel: { color: '#D1D5DB', fontSize: 13, marginBottom: 8 },
    averageHint: { color: '#6B7280', fontSize: 12, lineHeight: 17, marginTop: -3, marginBottom: 8 },
    input: {
        minHeight: 54,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: '#111827',
        color: '#FFF',
        fontSize: 20,
        paddingHorizontal: 16,
    },
    calculation: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        marginTop: 14,
        marginBottom: 18,
    },
    calculationLabel: { color: '#9CA3AF', fontSize: 13, flex: 1 },
    amount: { color: '#10B981', fontSize: 22, fontWeight: '700' },
    error: { color: '#F87171', fontSize: 13, marginBottom: 12 },
    submit: {
        minHeight: 52,
        borderRadius: 14,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    submitDisabled: { opacity: 0.45 },
    submitText: { color: '#000', fontSize: 16, fontWeight: '700' },
    footnote: { color: '#6B7280', fontSize: 12, textAlign: 'center', marginTop: 12 },
});
