// components/onboarding/PaydayCheckinPreview.tsx
//
// "See what we'll ask you on payday" — a playable, inert mock of
// components/PaydayCheckinSheet.tsx shown during onboarding, before any payday
// has happened.
//
// Deliberately NOT the real sheet: that one credits a wallet and inserts an
// income transaction against a CAS-claimed payday (lib/hourlyCheckin.ts). A
// preview must never be one prop away from moving money, so this is a
// presentational twin — same visual language, zero Supabase, zero writes. The
// stepper is live so the user can feel the interaction; the confirm button
// just dismisses.

import * as Haptics from 'expo-haptics';
import { Minus, Plus, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';

const STEP = 0.5;

interface PaydayCheckinPreviewProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    hourlyRate: number;
    typicalHours: number;
    cadence: 'weekly' | 'biweekly';
}

function formatHours(n: number): string {
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export const PaydayCheckinPreview = React.memo(function PaydayCheckinPreview({
    visible,
    onClose,
    currencySymbol,
    hourlyRate,
    typicalHours,
    cadence,
}: PaydayCheckinPreviewProps) {
    const [hours, setHours] = useState(typicalHours);

    // Re-seed each time it opens — the user may have edited the rate/hours
    // fields behind it between peeks.
    useEffect(() => {
        if (visible) setHours(typicalHours);
    }, [visible, typicalHours]);

    const adjust = (delta: number) => {
        setHours((h) => Math.max(0, Math.round((h + delta) * 2) / 2));
        Haptics.selectionAsync().catch(() => {});
    };

    const amount = Math.round(hours * hourlyRate * 100) / 100;

    return (
        <Modal visible={visible} animationType="slide" transparent statusBarTranslucent onRequestClose={onClose}>
            <Pressable style={() => styles.backdrop} onPress={onClose} />

            <View style={styles.sheet}>
                <View style={styles.handle} />

                <View style={styles.previewBadge}>
                    <Text style={styles.previewBadgeText}>
                        {translateUiString('Preview — this is what payday looks like')}
                    </Text>
                </View>

                <View style={styles.header}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.title}>Payday 💰</Text>
                        <Text style={styles.subtitle}>
                            {cadence === 'biweekly'
                                ? translateUiString('How many hours did you work these 2 weeks?')
                                : translateUiString('How many hours did you work this week?')}
                        </Text>
                    </View>
                    <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close preview">
                        <X color="#9CA3AF" size={20} />
                    </Pressable>
                </View>

                <View style={styles.stepperRow}>
                    <Pressable
                        style={styles.stepperBtn}
                        onPress={() => adjust(-STEP)}
                        accessibilityRole="button"
                        accessibilityLabel="Decrease hours by half an hour"
                    >
                        <Minus size={20} color="#10B981" />
                    </Pressable>

                    <View style={styles.hoursWrap}>
                        <Text style={styles.hoursValue}>{formatHours(hours)}</Text>
                        <Text style={styles.hoursSuffix}>hours</Text>
                    </View>

                    <Pressable
                        style={styles.stepperBtn}
                        onPress={() => adjust(STEP)}
                        accessibilityRole="button"
                        accessibilityLabel="Increase hours by half an hour"
                    >
                        <Plus size={20} color="#10B981" />
                    </Pressable>
                </View>

                <View style={styles.previewWrap}>
                    <Text style={styles.previewValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                        {currencySymbol}{amount.toFixed(2)}
                    </Text>
                </View>

                <View style={styles.fakeSubmit}>
                    <Text style={styles.fakeSubmitText}>
                        {translateUiString('I got paid {amount}').replace('{amount}', `${currencySymbol}${amount.toFixed(2)}`)}
                    </Text>
                </View>

                <Text style={styles.footnote}>
                    {cadence === 'biweekly'
                        ? translateUiString('Two taps, every 2 weeks — and it lands in your balance as that payday\'s income.')
                        : translateUiString('Two taps, every week — and it lands in your balance as that payday\'s income.')}
                </Text>

                <Pressable onPress={onClose} style={styles.doneLink} accessibilityRole="button">
                    <Text style={styles.doneLinkText}>{translateUiString('Got it')}</Text>
                </Pressable>
            </View>
        </Modal>
    );
});

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingBottom: 34,
        paddingHorizontal: 24,
        paddingTop: 10,
        gap: 16,
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#666666',
        alignSelf: 'center',
    },
    previewBadge: {
        alignSelf: 'flex-start',
        backgroundColor: '#10B98115',
        borderWidth: 1,
        borderColor: '#10B98155',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    previewBadgeText: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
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
    hoursWrap: {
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
    hoursValue: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    hoursSuffix: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    previewWrap: {
        alignItems: 'center',
    },
    previewValue: {
        fontSize: 40,
        fontWeight: '800',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
    },
    fakeSubmit: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        opacity: 0.6,
    },
    fakeSubmitText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    footnote: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 18,
    },
    doneLink: {
        alignItems: 'center',
        paddingVertical: 6,
    },
    doneLinkText: {
        fontSize: 15,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
