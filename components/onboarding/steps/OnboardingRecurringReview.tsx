// components/onboarding/steps/OnboardingRecurringReview.tsx
//
// "Rent, bills & subscriptions" — the recurring payments a statement scan
// found, reviewed ONCE on the plan screen (owner call 2026-09-02: the old
// "Subscriptions & bills we found" list with RN Switches was the V1 look).
//
//   · One panel, hairline-divided rows, a tap-anywhere row toggle drawn as a
//     filled check — no OS Switch, nothing that reads as a settings screen.
//   · A live summary line ("5 of 6 tracked · £73 a month") so toggling has a
//     visible consequence.
//   · "Add one we missed": an inline name / amount / cadence form for the
//     payments the scan did not catch. Manual rows carry `manual: true` so
//     the save writes source 'manual', not 'ai_detected'.
//
// Presentational: the parent owns the list (toggle + add callbacks). No
// network, no auth.

import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Check, Plus, X } from 'lucide-react-native';
import { Pressable } from '../../Pressable';
import { Text } from '../../Text';
import { TextInput } from '../../TextInput';
import { accent, border, radius, surface, text as textToken } from '../../../constants/designTokens';
import { formatIsolatedAmount } from '../../../lib/currencyBidi';
import { translateUiString } from '../../../lib/i18n/translationStore';

export interface RecurringReviewItem {
    name: string;
    amount: number;
    frequency?: string;
    keep: boolean;
    /** Name-matches a bill/rent the user already typed on the standing step. */
    alreadyTracked?: boolean;
    /** Added by hand on this screen, not found by the scan. */
    manual?: boolean;
}

export type RecurringCadence = 'weekly' | 'monthly' | 'yearly';

interface Props {
    items: RecurringReviewItem[];
    currencySymbol: string;
    /** True when a statement was scanned — changes the eyebrow and empty copy. */
    fromStatement: boolean;
    onToggle: (index: number) => void;
    onAdd: (item: { name: string; amount: number; frequency: RecurringCadence }) => void;
}

const CADENCES: { key: RecurringCadence; label: string }[] = [
    { key: 'weekly', label: 'Weekly' },
    { key: 'monthly', label: 'Monthly' },
    { key: 'yearly', label: 'Yearly' },
];

/** Monthly-equivalent of one payment, for the summary line only. */
export function monthlyEquivalent(amount: number, frequency?: string): number {
    const f = (frequency ?? 'monthly').toLowerCase();
    if (f.startsWith('week')) return amount * 52 / 12;
    if (f.startsWith('bi') || f.startsWith('fortnight')) return amount * 26 / 12;
    if (f.startsWith('year') || f.startsWith('annual')) return amount / 12;
    if (f.startsWith('quarter')) return amount / 3;
    if (f.startsWith('term')) return amount / 4;
    return amount;
}

function cadenceWord(frequency?: string): string {
    const f = (frequency ?? 'monthly').toLowerCase();
    if (f.startsWith('week')) return translateUiString('weekly');
    if (f.startsWith('bi') || f.startsWith('fortnight')) return translateUiString('every 2 weeks');
    if (f.startsWith('year') || f.startsWith('annual')) return translateUiString('yearly');
    if (f.startsWith('quarter')) return translateUiString('quarterly');
    if (f.startsWith('term')) return translateUiString('per term');
    return translateUiString('monthly');
}

/**
 * Display-only tidy of a raw merchant string ("NETFLIX.COM" → "Netflix",
 * "O2 Uk Mobile" → "O2 UK Mobile"). The persisted name is untouched — that is
 * what the dedupe on save matches against.
 */
export function prettyMerchant(raw: string): string {
    let name = raw.trim();
    name = name.replace(/\/(bill|payment|pay)$/i, '');
    name = name.replace(/\.(com|co\.uk|net|org|io)\b/gi, '');
    name = name.replace(/\s+/g, ' ').trim();
    if (name.length > 3 && name === name.toUpperCase()) {
        name = name.toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
    }
    name = name.replace(/\b(Uk|Us|Eu|Ltd|Plc)\b/g, (w) => (w === 'Ltd' || w === 'Plc' ? w : w.toUpperCase()));
    return name || raw;
}

function money(symbol: string, value: number): string {
    const rounded = Math.round(value * 100) / 100;
    const text = Number.isInteger(rounded)
        ? rounded.toLocaleString()
        : rounded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return formatIsolatedAmount(symbol, text);
}

export function OnboardingRecurringReview({ items, currencySymbol, fromStatement, onToggle, onAdd }: Props) {
    const [adding, setAdding] = useState(false);
    const [draftName, setDraftName] = useState('');
    const [draftAmount, setDraftAmount] = useState('');
    const [draftCadence, setDraftCadence] = useState<RecurringCadence>('monthly');

    const kept = useMemo(() => items.filter((i) => i.keep !== false), [items]);
    const monthlyTotal = useMemo(
        () => kept.reduce((sum, i) => sum + monthlyEquivalent(Number(i.amount) || 0, i.frequency), 0),
        [kept],
    );

    const draftAmountNumber = parseFloat(draftAmount.replace(',', '.'));
    const canAdd = draftName.trim().length > 0 && Number.isFinite(draftAmountNumber) && draftAmountNumber > 0;

    const resetDraft = () => {
        setDraftName('');
        setDraftAmount('');
        setDraftCadence('monthly');
        setAdding(false);
    };

    const submitDraft = () => {
        if (!canAdd) return;
        onAdd({ name: draftName.trim(), amount: Math.round(draftAmountNumber * 100) / 100, frequency: draftCadence });
        resetDraft();
    };

    const summary =
        items.length === 0
            ? null
            : translateUiString('{kept} of {total} tracked · {amount} a month')
                .replace('{kept}', String(kept.length))
                .replace('{total}', String(items.length))
                .replace('{amount}', money(currencySymbol, Math.round(monthlyTotal)));

    return (
        <View style={styles.section}>
            <Text style={styles.eyebrow}>
                {fromStatement ? 'FROM YOUR STATEMENT' : 'WHAT REPEATS'}
            </Text>
            <Text style={styles.title}>Rent, bills & subscriptions</Text>
            {summary ? <Text style={styles.summary}>{summary}</Text> : null}

            <View style={styles.panel}>
                {items.length === 0 ? (
                    <View style={styles.emptyWrap}>
                        <Text style={styles.emptyText}>
                            {fromStatement
                                ? 'Nothing recurring showed up in your statement. Add what you pay each month below.'
                                : 'Add the payments that leave your account every month — rent, phone, subscriptions.'}
                        </Text>
                    </View>
                ) : (
                    items.map((item, index) => {
                        const on = item.keep !== false;
                        const displayName = prettyMerchant(item.name);
                        const initial = (displayName.charAt(0) || '•').toUpperCase();
                        const meta = `${money(currencySymbol, Number(item.amount) || 0)} · ${cadenceWord(item.frequency)}`;
                        return (
                            <Pressable
                                key={`${item.name}-${index}`}
                                onPress={() => onToggle(index)}
                                style={({ pressed }) => [
                                    styles.row,
                                    index > 0 && styles.rowDivider,
                                    pressed && styles.rowPressed,
                                ]}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: on }}
                                accessibilityLabel={`${displayName}, ${meta}`}
                            >
                                <View style={[styles.mark, !on && styles.dim]}>
                                    <Text style={styles.markText}>{initial}</Text>
                                </View>
                                <View style={[styles.rowBody, !on && styles.dim]}>
                                    <Text style={styles.rowName} numberOfLines={1}>{displayName}</Text>
                                    <View style={styles.rowMetaLine}>
                                        <Text style={styles.rowMeta}>{meta}</Text>
                                        {item.alreadyTracked ? (
                                            <View style={styles.chip}>
                                                <Text style={styles.chipText}>Already added</Text>
                                            </View>
                                        ) : item.manual ? (
                                            <View style={styles.chip}>
                                                <Text style={styles.chipText}>Added by you</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                </View>
                                <View style={[styles.check, on ? styles.checkOn : styles.checkOff]}>
                                    {on ? <Check size={15} color={accent.onAccent} strokeWidth={3} /> : null}
                                </View>
                            </Pressable>
                        );
                    })
                )}

                {adding ? (
                    <View style={[styles.addForm, items.length > 0 && styles.rowDivider]}>
                        <View style={styles.addFormHeader}>
                            <Text style={styles.addFormTitle}>Add a payment</Text>
                            <Pressable
                                onPress={resetDraft}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel="Cancel adding a payment"
                            >
                                <X size={18} color={textToken.secondary} />
                            </Pressable>
                        </View>
                        <View style={styles.inputBox}>
                            <TextInput
                                style={styles.inputText}
                                value={draftName}
                                onChangeText={setDraftName}
                                placeholder={translateUiString('e.g. Phone bill')}
                                placeholderTextColor={textToken.muted}
                                autoCapitalize="words"
                                autoCorrect={false}
                                autoFocus
                                maxLength={40}
                                returnKeyType="next"
                                accessibilityLabel="Payment name"
                            />
                        </View>
                        <View style={styles.inputBox}>
                            <Text style={styles.inputPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={[styles.inputText, { flex: 1 }]}
                                value={draftAmount}
                                onChangeText={(t) => setDraftAmount(t.replace(/[^0-9.,]/g, ''))}
                                placeholder="0.00"
                                placeholderTextColor={textToken.muted}
                                inputMode="decimal"
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={submitDraft}
                                accessibilityLabel="Payment amount"
                            />
                        </View>
                        <View style={styles.cadenceRow}>
                            {CADENCES.map((c) => {
                                const selected = draftCadence === c.key;
                                return (
                                    <Pressable
                                        key={c.key}
                                        onPress={() => setDraftCadence(c.key)}
                                        style={[styles.cadenceChip, selected && styles.cadenceChipOn]}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected }}
                                    >
                                        <Text style={[styles.cadenceText, selected && styles.cadenceTextOn]}>{c.label}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                        <Pressable
                            onPress={submitDraft}
                            disabled={!canAdd}
                            style={({ pressed }) => [styles.addBtn, !canAdd && styles.addBtnDisabled, pressed && canAdd && styles.rowPressed]}
                            accessibilityRole="button"
                            accessibilityLabel="Add this payment"
                            accessibilityState={{ disabled: !canAdd }}
                        >
                            <Text style={[styles.addBtnText, !canAdd && styles.addBtnTextDisabled]}>Add to my plan</Text>
                        </Pressable>
                    </View>
                ) : (
                    <Pressable
                        onPress={() => setAdding(true)}
                        style={({ pressed }) => [styles.addRow, items.length > 0 && styles.rowDivider, pressed && styles.rowPressed]}
                        accessibilityRole="button"
                        accessibilityLabel="Add a payment we missed"
                    >
                        <View style={styles.addMark}>
                            <Plus size={16} color={accent.light} strokeWidth={2.5} />
                        </View>
                        <Text style={styles.addRowText}>Add one we missed</Text>
                    </Pressable>
                )}
            </View>
            <Text style={styles.footnote}>Tap a row to leave it out. You can change any of this later.</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    section: { width: '100%', marginTop: 28, marginBottom: 12 },
    eyebrow: {
        fontFamily: 'Inter_700Bold',
        fontSize: 11,
        lineHeight: 14,
        letterSpacing: 0.9,
        color: textToken.secondary,
    },
    title: {
        fontFamily: 'Inter_700Bold',
        fontSize: 22,
        lineHeight: 28,
        letterSpacing: -0.3,
        color: textToken.primary,
        marginTop: 6,
    },
    summary: {
        fontFamily: 'Inter_500Medium',
        fontSize: 13,
        lineHeight: 18,
        color: textToken.secondary,
        marginTop: 4,
    },
    panel: {
        marginTop: 16,
        backgroundColor: surface.panel,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: radius.panel,
        overflow: 'hidden',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        minHeight: 62,
    },
    rowDivider: { borderTopWidth: 1, borderTopColor: border.divider },
    rowPressed: { backgroundColor: surface.subtle },
    dim: { opacity: 0.45 },
    mark: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    markText: { fontFamily: 'Inter_700Bold', fontSize: 14, color: textToken.primary },
    rowBody: { flex: 1, gap: 2 },
    rowName: { fontFamily: 'Inter_600SemiBold', fontSize: 15, lineHeight: 20, color: textToken.primary },
    rowMetaLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    rowMeta: { fontFamily: 'Inter_500Medium', fontSize: 12.5, lineHeight: 17, color: textToken.secondary },
    chip: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    chipText: { fontFamily: 'Inter_500Medium', fontSize: 10.5, lineHeight: 13, color: textToken.muted },
    check: {
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkOn: { backgroundColor: accent.base },
    checkOff: { borderWidth: 1.5, borderColor: 'rgba(148,163,184,0.35)' },
    addRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 13,
        minHeight: 56,
    },
    addMark: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: border.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addRowText: { fontFamily: 'Inter_600SemiBold', fontSize: 14.5, lineHeight: 20, color: accent.light },
    addForm: { padding: 16, gap: 10 },
    addFormHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
    addFormTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14, lineHeight: 20, color: textToken.primary },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 48,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    inputPrefix: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: textToken.secondary },
    inputText: { fontFamily: 'Inter_500Medium', fontSize: 16, color: textToken.primary, paddingVertical: 10, flexGrow: 1 },
    cadenceRow: { flexDirection: 'row', gap: 8 },
    cadenceChip: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    cadenceChipOn: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    cadenceText: { fontFamily: 'Inter_500Medium', fontSize: 13, color: textToken.secondary },
    cadenceTextOn: { color: accent.light, fontFamily: 'Inter_600SemiBold' },
    addBtn: {
        marginTop: 2,
        height: 46,
        borderRadius: 999,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addBtnDisabled: { backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline },
    addBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: accent.onAccent },
    addBtnTextDisabled: { color: textToken.muted },
    emptyWrap: { padding: 16 },
    emptyText: { fontFamily: 'Inter_400Regular', fontSize: 13.5, lineHeight: 19, color: textToken.secondary },
    footnote: {
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
        lineHeight: 17,
        color: textToken.muted,
        marginTop: 10,
        textAlign: 'center',
    },
});
