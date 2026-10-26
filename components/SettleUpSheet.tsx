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
import { formatSplitAmount, formatSplitAmountIsolated } from '../lib/splitBill';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { Analytics } from '../lib/analytics';
import { translateUiString, fillTokens } from '../lib/i18n/translationStore';
import { TextInput } from './TextInput';
import { ResetOnResize } from './ResetOnResize';

const C = { bg: '#111827', surface: '#1F2937', border: '#374151', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B' };

export interface SettleMethod {
    id: string; kind: SettleRail; label: string; handle: string | null;
    bankCountry: string | null; bankFields: Partial<Record<BankFieldKey, string>> | null; currencyCode: string | null;
    /** The creditor's preferred rail. Sorted first and badged "Preferred". */
    isDefault?: boolean;
}
const RAIL_META: Record<Exclude<SettleRail, 'bank'>, { cta: string }> = {
    paypal: { cta: 'Pay with PayPal' }, monzo: { cta: 'Pay with Monzo' }, revolut: { cta: 'Pay with Revolut' },
    wise: { cta: 'Pay with Wise' }, cashapp: { cta: 'Pay with Cash App' },
};
export interface SettleUpSheetRef { open: () => void; close: () => void; }
interface Props {
    methods: SettleMethod[];
    /**
     * Amount still OUTSTANDING, in `currency`. This is what the sheet defaults
     * the payment to and what a partial amount is clamped against — not the
     * full share (see `totalOwed`).
     */
    amount: number;
    currency: string;
    billCurrency: string;
    fxRateLocked: number;
    reference: string;
    /** Full share, so the sheet can say "pay X of Y". Defaults to `amount`. */
    totalOwed?: number;
    /** Already settled on this share, in `currency`. */
    alreadyPaid?: number;
    /** Set false to hide the amount field entirely (forces a full settle). */
    allowPartial?: boolean;
    /**
     * Who the money is going to. When present the sheet says "Pay Alex £24.50"
     * instead of a bare figure — a name makes the transfer concrete and stops
     * the debtor paying the wrong person out of a payments app.
     */
    creditorName?: string;
    /**
     * `amountLocal` is what the user chose to pay, in `currency`. It is
     * undefined when they're settling the whole remainder, which keeps the
     * legacy full-settle call shape intact.
     */
    onPaid: (
        rail: SettleRail,
        proof?: { uri: string; mime: string },
        amountLocal?: number,
    ) => void | Promise<void>;
    onPickProof?: () => Promise<{ uri: string; mime: string } | null>;
    submitting?: boolean;
}

export const SettleUpSheet = forwardRef<SettleUpSheetRef, Props>(function SettleUpSheet(
    { methods, amount, currency, billCurrency, fxRateLocked, reference, totalOwed, alreadyPaid,
      allowPartial = true, creditorName, onPaid, onPickProof, submitting }, ref) {
    const sheetRef = useRef<BottomSheet>(null);
    const [chosenRail, setChosenRail] = useState<SettleRail | null>(null);
    const [proof, setProof] = useState<{ uri: string; mime: string } | null>(null);
    const [railWarning, setRailWarning] = useState<string | null>(null);
    const [equivalentNote, setEquivalentNote] = useState<string | null>(null);
    // Empty string = "the whole remainder". We deliberately do NOT prefill the
    // field with the remainder: a prefilled numeric input is a trap on mobile
    // (tap to edit, keyboard opens at the end, user appends a digit). The
    // placeholder shows the default instead, and the CTA states the figure.
    const [amountText, setAmountText] = useState('');

    const share = totalOwed && totalOwed > 0 ? totalOwed : amount;
    const paidSoFar = alreadyPaid && alreadyPaid > 0 ? alreadyPaid : 0;
    const partiallyPaid = paidSoFar > 0;

    useImperativeHandle(ref, () => ({
        open: () => {
            setChosenRail(null);
            setProof(null);
            setRailWarning(null);
            setEquivalentNote(null);
            setAmountText('');
            Analytics.settleSheetOpened();
            sheetRef.current?.expand();
        },
        close: () => sheetRef.current?.close(),
    }));

    // Parse via parseMoneyInput so a comma-decimal keyboard ("12,50" in
    // de/fr/es/it/nl/tr) isn't silently truncated to 12 or inflated to 1250.
    const typedAmount = useMemo(() => {
        const trimmed = amountText.trim();
        if (!trimmed) return null;
        const n = parseMoneyInput(trimmed, currency);
        return Number.isFinite(n) ? n : NaN;
    }, [amountText, currency]);

    const amountInvalid = typedAmount !== null && (Number.isNaN(typedAmount) || typedAmount <= 0);
    // Clamp for display only — the server clamps authoritatively.
    const payNow = typedAmount !== null && !amountInvalid
        ? Math.min(typedAmount as number, amount)
        : amount;
    const overpaying = typedAmount !== null && !amountInvalid && (typedAmount as number) > amount;
    const remainingAfter = Math.max(0, amount - payNow);
    const isPartial = remainingAfter > 0;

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
        if (amountInvalid) {
            Alert.alert(
                translateUiString('Enter an amount'),
                translateUiString('The amount to pay must be greater than zero.'),
            );
            return;
        }
        Analytics.settleSubmitted({ has_proof: !!proof });
        // Only send an explicit amount when it isn't the full remainder —
        // omitting it keeps the legacy "settle everything outstanding" path.
        onPaid(chosenRail ?? 'bank', proof ?? undefined, isPartial ? payNow : undefined);
    }, [chosenRail, proof, onPaid, amountInvalid, isPartial, payNow]);

    // Preferred rail first. The creditor's default is the one most likely to
    // land, so it shouldn't sit under three others the debtor has to read past.
    // Array.sort is stable, so everything else keeps the server's order.
    const linkMethods = ([...methods].filter((m) => m.kind !== 'bank') as (SettleMethod & { kind: Exclude<SettleRail, 'bank'> })[])
        .sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault));
    const bankMethods = [...methods].filter((m) => m.kind === 'bank')
        .sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault));

    return (
        <ResetOnResize>
        <BottomSheet ref={sheetRef} index={-1} snapPoints={snapPoints} enablePanDownToClose
            backdropComponent={renderBackdrop} handleIndicatorStyle={{ backgroundColor: '#4B5563' }} backgroundStyle={{ backgroundColor: C.bg }}>
            <BottomSheetScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                <Text style={styles.title}>{translateUiString('Settle up')}</Text>
                {/* The name sits inline with the figure, so the amount goes
                    through formatSplitAmountIsolated — an un-isolated
                    symbol+number next to Arabic text reads backwards. */}
                <Text style={[styles.amount, !!creditorName && styles.amountWithName]} translate={false}>
                    {creditorName
                        ? fillTokens(translateUiString('Pay {name} {amount}'), {
                            '{name}': creditorName,
                            '{amount}': formatSplitAmountIsolated(payNow, currency),
                        })
                        : formatSplitAmount(payNow, currency)}
                </Text>
                {/* Every figure below sits inline with words, so each one goes
                    through formatSplitAmountIsolated — an un-isolated symbol+
                    number next to Arabic text reorders and reads backwards. */}
                {partiallyPaid && (
                    <Text style={styles.shareLine} translate={false}>
                        {fillTokens(
                            translateUiString('{paid} of {total} already paid · {left} left'),
                            {
                                '{paid}': formatSplitAmountIsolated(paidSoFar, currency),
                                '{total}': formatSplitAmountIsolated(share, currency),
                                '{left}': formatSplitAmountIsolated(amount, currency),
                            },
                        )}
                    </Text>
                )}
                {allowPartial && amount > 0 && (
                    <View style={styles.amountCard}>
                        <Text style={styles.amountLabel}>{translateUiString('Amount to pay')}</Text>
                        <View style={styles.amountInputRow}>
                            <TextInput
                                style={styles.amountInput}
                                value={amountText}
                                onChangeText={setAmountText}
                                placeholder={formatSplitAmount(amount, currency)}
                                placeholderTextColor={C.muted}
                                keyboardType="decimal-pad"
                                inputMode="decimal"
                                returnKeyType="done"
                                accessibilityLabel={translateUiString('Amount to pay')}
                            />
                            {amountText.trim().length > 0 && (
                                <Pressable
                                    onPress={() => setAmountText('')}
                                    style={styles.payFullBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Pay the full remaining balance')}
                                >
                                    <Text style={styles.payFullText}>{translateUiString('Pay in full')}</Text>
                                </Pressable>
                            )}
                        </View>
                        {amountInvalid ? (
                            <Text style={styles.warning}>
                                {translateUiString('The amount to pay must be greater than zero.')}
                            </Text>
                        ) : overpaying ? (
                            <Text style={styles.warning} translate={false}>
                                {fillTokens(
                                    translateUiString("That's more than you owe — we'll cap it at {left}."),
                                    { '{left}': formatSplitAmountIsolated(amount, currency) },
                                )}
                            </Text>
                        ) : (
                            <Text style={styles.amountHint} translate={false}>
                                {fillTokens(
                                    translateUiString('Paying {pay} of {left} · {after} left after this'),
                                    {
                                        '{pay}': formatSplitAmountIsolated(payNow, currency),
                                        '{left}': formatSplitAmountIsolated(amount, currency),
                                        '{after}': formatSplitAmountIsolated(remainingAfter, currency),
                                    },
                                )}
                            </Text>
                        )}
                    </View>
                )}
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
                    <Pressable
                        key={m.id}
                        onPress={() => openRail(m)}
                        style={({ pressed }) => [styles.methodWrap, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel={m.isDefault ? `${RAIL_META[m.kind].cta} · ${translateUiString('Preferred')}` : RAIL_META[m.kind].cta}
                    >
                        <View style={styles.method}>
                            <ExternalLink size={18} color={C.emerald} />
                            <View style={{ flex: 1 }}>
                                <View style={styles.methodNameRow}>
                                    <Text style={styles.methodName}>{RAIL_META[m.kind].cta}</Text>
                                    {m.isDefault && (
                                        <View style={styles.preferredPill}>
                                            <Text style={styles.preferredPillText}>{translateUiString('Preferred')}</Text>
                                        </View>
                                    )}
                                </View>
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
                            {m.isDefault && (
                                <View style={styles.preferredPill}>
                                    <Text style={styles.preferredPillText}>{translateUiString('Preferred')}</Text>
                                </View>
                            )}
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
                <Text style={styles.bankHint}>A screenshot supports your payment claim. The recipient must confirm the money arrived before this share is marked paid.</Text>
                <Pressable onPress={handlePaid} disabled={!!submitting}
                    style={({ pressed }) => [styles.ctaWrap, pressed && !submitting && styles.pressed]} accessibilityRole="button" accessibilityLabel={translateUiString("I've paid — mark awaiting confirmation")}>
                    <View style={[styles.cta, submitting && styles.ctaDisabled]}>
                        {submitting ? <ActivityIndicator color="#051310" /> : (
                            <>
                                <Check size={16} color="#051310" strokeWidth={2.5} />
                                <Text style={styles.ctaText} translate={false}>
                                    {isPartial
                                        ? fillTokens(translateUiString("I've paid {pay}"), {
                                            '{pay}': formatSplitAmountIsolated(payNow, currency),
                                        })
                                        : translateUiString("I've paid")}
                                </Text>
                            </>
                        )}
                    </View>
                </Pressable>
                <Text style={styles.ctaSub}>
                    {isPartial
                        ? translateUiString("We'll log this part-payment and keep the rest outstanding. The bill owner confirms when it lands.")
                        : translateUiString("We'll mark this awaiting confirmation. The bill owner confirms when it lands.")}
                </Text>
            </BottomSheetScrollView>
        </BottomSheet>
        </ResetOnResize>
    );
});

const styles = StyleSheet.create({
    body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 28 },
    title: { fontSize: 13, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '600' },
    amount: { fontSize: 32, color: C.text, fontWeight: '800', marginTop: 2, marginBottom: 14 },
    // "Pay Alex Carter £24.50" is a sentence, not a figure — it needs room to
    // sit on one or two lines without the 32px figure size forcing a wrap.
    amountWithName: { fontSize: 24, lineHeight: 30 },
    refRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 14 },
    refLabel: { fontSize: 11, color: C.muted },
    refValue: { fontSize: 16, color: C.text, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
    empty: { fontSize: 13, color: C.muted, lineHeight: 18, marginBottom: 12 },
    shareLine: { fontSize: 12, color: C.muted, marginTop: -10, marginBottom: 12 },
    amountCard: { backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 14 },
    amountLabel: { fontSize: 11, color: C.muted, marginBottom: 8 },
    amountInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    amountInput: {
        flex: 1, backgroundColor: C.bg, color: C.text, borderRadius: 10,
        paddingHorizontal: 12, paddingVertical: 10, fontSize: 18, fontWeight: '700',
        borderWidth: 1, borderColor: C.border,
    },
    payFullBtn: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: C.emerald },
    payFullText: { color: C.emerald, fontSize: 13, fontWeight: '700' },
    amountHint: { fontSize: 11, color: C.muted, marginTop: 8, lineHeight: 16 },
    warning: { fontSize: 12, color: C.amber, lineHeight: 17, marginBottom: 10 },
    equivNote: { fontSize: 12, color: C.muted, lineHeight: 17, marginBottom: 10, fontStyle: 'italic' },
    methodWrap: { marginBottom: 10 },
    method: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border },
    methodName: { fontSize: 15, color: C.text, fontWeight: '600' },
    methodNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    preferredPill: { borderWidth: 1, borderColor: C.emerald, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
    preferredPillText: { color: C.emerald, fontSize: 10, fontWeight: '700', letterSpacing: 0.3 },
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
