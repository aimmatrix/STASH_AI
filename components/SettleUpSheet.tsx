// components/SettleUpSheet.tsx — slide-up settle sheet (plain BottomSheet).
import BottomSheet, { BottomSheetBackdrop, BottomSheetBackdropProps, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Banknote, Camera, Check, Copy, ExternalLink } from 'lucide-react-native';
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Pressable } from './Pressable';
import { Text } from './Text';
import {
    RAIL_CAPABILITIES,
    buildRailLink,
    bankFieldsForCountry,
    type SettleRail,
    type BankFieldKey,
} from '../lib/settleRails';
import { formatSplitAmount } from '../lib/splitBill';
import { Analytics } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';

const C = { bg: '#111827', surface: '#1F2937', border: '#374151', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B' };

export interface SettleMethod {
    id: string; kind: SettleRail; label: string; handle: string | null;
    bankCountry: string | null; bankFields: Partial<Record<BankFieldKey, string>> | null; currencyCode: string | null;
}
const RAIL_META: Record<Exclude<SettleRail, 'bank'>, { cta: string }> = {
    paypal: { cta: 'Pay with PayPal' }, monzo: { cta: 'Pay with Monzo' }, revolut: { cta: 'Pay with Revolut' },
    wise: { cta: 'Pay with Wise' }, cashapp: { cta: 'Pay with Cash App' },
};
export interface SettleUpSheetRef { open: () => void; close: () => void; }
interface Props {
    methods: SettleMethod[];
    amount: number;
    currency: string;
    billCurrency: string;
    fxRateLocked: number;
    reference: string;
    onPaid: (rail: SettleRail, proof?: { uri: string; mime: string }) => void | Promise<void>;
    onPickProof?: () => Promise<{ uri: string; mime: string } | null>;
    submitting?: boolean;
}

export const SettleUpSheet = forwardRef<SettleUpSheetRef, Props>(function SettleUpSheet(
    { methods, amount, currency, billCurrency, fxRateLocked, reference, onPaid, onPickProof, submitting }, ref) {
    const sheetRef = useRef<BottomSheet>(null);
    const [chosenRail, setChosenRail] = useState<SettleRail | null>(null);
    const [proof, setProof] = useState<{ uri: string; mime: string } | null>(null);
    const [railWarning, setRailWarning] = useState<string | null>(null);
    const [equivalentNote, setEquivalentNote] = useState<string | null>(null);

    useImperativeHandle(ref, () => ({
        open: () => {
            setChosenRail(null);
            setProof(null);
            setRailWarning(null);
            setEquivalentNote(null);
            Analytics.settleSheetOpened();
            sheetRef.current?.expand();
        },
        close: () => sheetRef.current?.close(),
    }));

    const snapPoints = useMemo(() => ['70%'], []);
    const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} pressBehavior="close" />), []);

    const copy = useCallback(async (value: string, label: string) => {
        try { await Clipboard.setStringAsync(value); Alert.alert('Copied', `${label} copied to clipboard.`); }
        catch { Alert.alert('Could not copy', 'Long-press to copy manually.'); }
    }, []);

    const openRail = useCallback(async (m: SettleMethod) => {
        if (m.kind === 'bank' || !m.handle) return;
        const link = buildRailLink({
            rail: m.kind,
            handle: m.handle,
            reference,
            localAmount: amount,
            debtorCurrency: currency,
            billCurrency,
            handleCurrency: m.currencyCode,
            fxRateLocked,
        });
        if (!link.url) { Alert.alert('Unavailable', 'That payment link looks incomplete.'); return; }
        setChosenRail(m.kind);
        setRailWarning(
            link.omitAmountFromUrl
                ? translateUiString("We couldn't pre-fill the amount — your currency differs from theirs. Enter it manually in their app.")
                : null,
        );
        setEquivalentNote(
            link.showEquivalentNote
                ? `${translateUiString("You're sending the equivalent of")} ${formatSplitAmount(amount, currency)}`
                : null,
        );
        Analytics.settleRailOpened({ rail: m.kind });
        if (!RAIL_CAPABILITIES[m.kind].carriesReference) { try { await Clipboard.setStringAsync(reference); } catch { /* best effort */ } }
        try { await Linking.openURL(link.url); }
        catch { try { await WebBrowser.openBrowserAsync(link.url); } catch { Alert.alert('Could not open', 'Try copying the link instead.'); } }
    }, [amount, currency, billCurrency, fxRateLocked, reference]);

    const pickProof = useCallback(async () => {
        if (!onPickProof) return;
        try { const p = await onPickProof(); if (p) setProof(p); } catch { /* ignore */ }
    }, [onPickProof]);

    const handlePaid = useCallback(() => {
        Analytics.settleSubmitted({ has_proof: !!proof });
        onPaid(chosenRail ?? 'bank', proof ?? undefined);
    }, [chosenRail, proof, onPaid]);

    const linkMethods = methods.filter((m) => m.kind !== 'bank') as (SettleMethod & { kind: Exclude<SettleRail, 'bank'> })[];
    const bankMethods = methods.filter((m) => m.kind === 'bank');

    return (
        <BottomSheet ref={sheetRef} index={-1} snapPoints={snapPoints} enablePanDownToClose
            backdropComponent={renderBackdrop} handleIndicatorStyle={{ backgroundColor: '#4B5563' }} backgroundStyle={{ backgroundColor: C.bg }}>
            <BottomSheetScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                <Text style={styles.title}>{translateUiString('Settle up')}</Text>
                <Text style={styles.amount} translate={false}>{formatSplitAmount(amount, currency)}</Text>
                <Pressable onPress={() => copy(reference, 'Reference')} style={styles.refRow} accessibilityRole="button" accessibilityLabel={`${translateUiString('Copy reference')} ${reference}`}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.refLabel}>{translateUiString('Payment reference')}</Text>
                        <Text style={styles.refValue} translate={false}>{reference}</Text>
                    </View>
                    <Copy size={16} color={C.muted} />
                </Pressable>
                {methods.length === 0 && (
                    <Text style={styles.empty}>
                        {translateUiString("The bill owner hasn't added a way to pay them yet. Ask them to add a payment method, then refresh.")}
                    </Text>
                )}
                {railWarning ? <Text style={styles.warning}>{railWarning}</Text> : null}
                {equivalentNote ? <Text style={styles.equivNote} translate={false}>{equivalentNote}</Text> : null}
                {linkMethods.map((m) => (
                    <Pressable key={m.id} onPress={() => openRail(m)} style={({ pressed }) => [styles.methodWrap, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={RAIL_META[m.kind].cta}>
                        <View style={styles.method}>
                            <ExternalLink size={18} color={C.emerald} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.methodName}>{RAIL_META[m.kind].cta}</Text>
                                <Text style={styles.methodSub} translate={false}>{m.label}{m.currencyCode ? ` · ${m.currencyCode}` : ''}</Text>
                            </View>
                        </View>
                    </Pressable>
                ))}
                {bankMethods.map((m) => (
                    <View key={m.id} style={styles.bankCard}>
                        <View style={styles.bankHeader}>
                            <Banknote size={18} color={C.emerald} />
                            <Text style={styles.methodName} translate={false}>Bank transfer{m.label ? ` · ${m.label}` : ''}</Text>
                        </View>
                        {bankFieldsForCountry(m.bankCountry).map((spec) => {
                            const val = m.bankFields?.[spec.key] ?? '';
                            if (!val) return null;
                            return (
                                <Pressable key={spec.key} onPress={() => copy(val, spec.label)} style={styles.bankRow} accessibilityRole="button" accessibilityLabel={`${translateUiString('Copy')} ${spec.label}`}>
                                    <Text style={styles.bankFieldLabel}>{spec.label}</Text>
                                    <View style={styles.bankValueWrap}>
                                        <Text style={styles.bankFieldValue} translate={false}>{val}</Text>
                                        <Copy size={14} color={C.muted} />
                                    </View>
                                </Pressable>
                            );
                        })}
                        <Text style={styles.bankHint} translate={false}>{translateUiString('Use reference')} {reference} {translateUiString("so they know it's you.")}</Text>
                    </View>
                ))}
                {onPickProof && (
                    <Pressable onPress={pickProof} style={({ pressed }) => [styles.proofRow, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={translateUiString('Add a payment screenshot (optional)')}>
                        <Camera size={16} color={C.muted} />
                        <Text style={styles.proofText}>{proof ? translateUiString('Screenshot added ✓') : translateUiString('Add screenshot (optional)')}</Text>
                    </Pressable>
                )}
                <Pressable onPress={handlePaid} disabled={!!submitting}
                    style={({ pressed }) => [styles.ctaWrap, pressed && !submitting && styles.pressed]} accessibilityRole="button" accessibilityLabel={translateUiString("I've paid — mark awaiting confirmation")}>
                    <View style={[styles.cta, submitting && styles.ctaDisabled]}>
                        {submitting ? <ActivityIndicator color="#051310" /> : <><Check size={16} color="#051310" strokeWidth={2.5} /><Text style={styles.ctaText}>{translateUiString("I've paid")}</Text></>}
                    </View>
                </Pressable>
                <Text style={styles.ctaSub}>{translateUiString("We'll mark this awaiting confirmation. The bill owner confirms when it lands.")}</Text>
            </BottomSheetScrollView>
        </BottomSheet>
    );
});

const styles = StyleSheet.create({
    body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 28 },
    title: { fontSize: 13, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '600' },
    amount: { fontSize: 32, color: C.text, fontWeight: '800', marginTop: 2, marginBottom: 14 },
    refRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 14 },
    refLabel: { fontSize: 11, color: C.muted },
    refValue: { fontSize: 16, color: C.text, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
    empty: { fontSize: 13, color: C.muted, lineHeight: 18, marginBottom: 12 },
    warning: { fontSize: 12, color: C.amber, lineHeight: 17, marginBottom: 10 },
    equivNote: { fontSize: 12, color: C.muted, lineHeight: 17, marginBottom: 10, fontStyle: 'italic' },
    methodWrap: { marginBottom: 10 },
    method: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border },
    methodName: { fontSize: 15, color: C.text, fontWeight: '600' },
    methodSub: { fontSize: 12, color: C.muted, marginTop: 2 },
    bankCard: { backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 10, gap: 2 },
    bankHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
    bankRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    bankFieldLabel: { fontSize: 12, color: C.muted },
    bankValueWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    bankFieldValue: { fontSize: 14, color: C.text, fontWeight: '600' },
    bankHint: { fontSize: 11, color: C.muted, marginTop: 8, fontStyle: 'italic' },
    proofRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: C.border, marginTop: 4, marginBottom: 10 },
    proofText: { fontSize: 13, color: C.muted, fontWeight: '500' },
    ctaWrap: { marginTop: 4 },
    cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.emerald, paddingVertical: 14, borderRadius: 14 },
    ctaDisabled: { opacity: 0.6 },
    ctaText: { color: '#051310', fontSize: 15, fontWeight: '700' },
    ctaSub: { fontSize: 11, color: C.muted, textAlign: 'center', marginTop: 8, lineHeight: 15 },
    pressed: { opacity: 0.85 },
});
