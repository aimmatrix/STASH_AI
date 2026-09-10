// components/PayMeCard.tsx — "How will friends pay you?" teaser / summary.
//
// payment_handles ("How people pay you": PayPal.Me/Monzo.me/Revolut/Wise/Cash
// App links + bank transfer) lived at app/payment-methods.tsx with no entry
// point anywhere in the app. This is that entry point, self-contained so it
// can drop into any screen: it loads its own data on mount and on every
// screen focus (a saved method or a changed preferred one should reflect
// immediately on return from /payment-methods), and always routes there on
// tap — this component never edits payment_handles itself.
//
// variant='row'  — compact single-line row (icon + text + chevron) for list
//                  contexts, e.g. the Split Bills hub under "Log an IOU".
// variant='card' — bordered card matching the split-bill hub's dark palette,
//                  for standalone placement.
//
// Signed-out safety: listPaymentHandles() can throw (no session) or simply
// resolve []. A thrown/failed load renders nothing rather than a confusing
// "add a payment method" teaser to a logged-out viewer; an empty list is a
// real, valid state (new user) and renders the normal empty-state copy.

import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Wallet } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { describePaymentHandle, listPaymentHandles, type PaymentHandle } from '../lib/paymentHandles';
import { translateUiString } from '../lib/i18n/translationStore';

const C = {
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    muted: '#9CA3AF',
    emerald: '#10B981',
};

export default function PayMeCard({ variant = 'card' }: { variant?: 'card' | 'row' }) {
    // null = not loaded yet, or the load failed/there's no session (render nothing).
    const [handles, setHandles] = useState<PaymentHandle[] | null>(null);
    const [loading, setLoading] = useState(true);

    useFocusEffect(
        useCallback(() => {
            let cancelled = false;
            setLoading(true);
            listPaymentHandles()
                .then((list) => { if (!cancelled) setHandles(list); })
                .catch(() => { if (!cancelled) setHandles(null); })
                .finally(() => { if (!cancelled) setLoading(false); });
            return () => { cancelled = true; };
        }, []),
    );

    if (loading && handles === null) {
        return (
            <View style={variant === 'row' ? styles.rowSkeleton : styles.cardSkeleton}>
                <ActivityIndicator color={C.emerald} />
            </View>
        );
    }
    if (handles === null) return null; // signed out or the load errored

    const preferred = handles.find((h) => h.is_default) ?? handles[0] ?? null;
    const extraCount = handles.length > 1 ? handles.length - 1 : 0;
    const moreSuffix = extraCount > 0
        ? ` ${translateUiString('+{n} more').replace('{n}', String(extraCount))}`
        : '';

    const titleText = preferred
        ? translateUiString('Friends pay you via')
        : translateUiString('How will friends pay you?');
    const subText = translateUiString('Add a Monzo.me, PayPal or bank transfer so they can pay in one tap.');

    const goManage = () => router.push('/payment-methods');

    if (variant === 'row') {
        return (
            <Pressable
                style={styles.row}
                onPress={goManage}
                accessibilityRole="button"
                accessibilityLabel={titleText}
            >
                <Wallet size={20} color={C.emerald} strokeWidth={1.8} />
                <View style={styles.rowTextWrap}>
                    <Text style={styles.rowText} numberOfLines={1}>{titleText}</Text>
                    {preferred ? (
                        <Text style={styles.rowSub} numberOfLines={1}>
                            <Text translate={false}>{describePaymentHandle(preferred)}</Text>
                            {moreSuffix}
                        </Text>
                    ) : (
                        <Text style={styles.rowSub} numberOfLines={2}>
                            {translateUiString('Add a Monzo.me, PayPal or bank transfer so they can pay in one tap.')}
                        </Text>
                    )}
                </View>
                <ChevronRight size={16} color={C.emerald} />
            </Pressable>
        );
    }

    return (
        <Pressable
            style={styles.card}
            onPress={goManage}
            accessibilityRole="button"
            accessibilityLabel={titleText}
        >
            <View style={styles.cardTop}>
                <Wallet size={22} color={C.emerald} strokeWidth={1.8} />
                <ChevronRight size={18} color={C.muted} />
            </View>
            <Text style={styles.cardTitle}>{titleText}</Text>
            {preferred ? (
                <Text style={styles.cardSub} numberOfLines={1}>
                    <Text translate={false}>{describePaymentHandle(preferred)}</Text>
                    {moreSuffix}
                </Text>
            ) : (
                <Text style={styles.cardSub}>{subText}</Text>
            )}
            {!preferred && (
                <View style={styles.cta}>
                    <Text style={styles.ctaText}>{translateUiString('Add payment method')}</Text>
                </View>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    // row variant
    row: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        padding: 14, borderRadius: 12,
        borderWidth: 1.5, borderColor: C.emerald, backgroundColor: 'transparent',
    },
    rowTextWrap: { flex: 1 },
    rowText: { color: C.text, fontSize: 14, fontWeight: '600' },
    rowSub: { color: C.muted, fontSize: 12, marginTop: 2 },
    rowSkeleton: {
        alignItems: 'center', justifyContent: 'center',
        padding: 14, borderRadius: 12, minHeight: 50,
        borderWidth: 1, borderColor: C.border,
    },
    // card variant
    card: {
        gap: 6, padding: 16, borderRadius: 14,
        backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cardTitle: { color: C.text, fontSize: 15, fontWeight: '600' },
    cardSub: { color: C.muted, fontSize: 12, lineHeight: 17 },
    cardSkeleton: {
        alignItems: 'center', justifyContent: 'center',
        padding: 16, borderRadius: 14, minHeight: 92,
        backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    cta: {
        alignSelf: 'flex-start', marginTop: 4,
        backgroundColor: C.emerald, borderRadius: 999,
        paddingHorizontal: 12, paddingVertical: 7,
    },
    ctaText: { color: '#051310', fontSize: 12, fontWeight: '800' },
});
