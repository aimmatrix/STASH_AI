// components/onboarding/steps/OnboardingStandingStep.tsx
//
// Pre-signup "what's already spoken for?" — the forecaster's fuel: overdraft
// (as a cushion, never balance), where they live, rent with a FREQUENCY
// (annual/termly accommodation payment is normal outside the UK), and up to
// two committed bills. Everything except living situation is skippable.
//
// Presentational + local-state-free: the parent owns formData. No network,
// no auth — this must work in airplane mode. The statement is picked on its
// own pre-wall step now (2026-09-01); when one is attached this step shrinks
// to living situation + rent and the statement covers the rest post-wall.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Plus, X } from 'lucide-react-native';
import { Pressable } from '../../Pressable';
import { Text } from '../../Text';
import { TextInput } from '../../TextInput';
import { accent, border, surface, text as textToken, radius } from '../../../constants/designTokens';

export type StandingBill = { name: string; amount: string; due_day: string };

export const STANDING_LIVING_OPTIONS = [
    'Living with Family',
    'Student Housing',
    'Renting',
    'My own place',
] as const;

const RENT_FREQUENCIES: { key: 'weekly' | 'monthly' | 'termly' | 'yearly'; label: string }[] = [
    { key: 'weekly', label: 'Weekly' },
    { key: 'monthly', label: 'Monthly' },
    { key: 'termly', label: 'Per term' },
    { key: 'yearly', label: 'Per year' },
];

interface Props {
    currencySymbol: string;
    hasOverdraft: boolean;
    overdraftLimit: string;
    livingSituation: string;
    rentAmount: string;
    rentDueDay: string;
    rentDueDate?: string;
    rentFrequency: 'weekly' | 'monthly' | 'termly' | 'yearly';
    bills: StandingBill[];
    /**
     * A statement was attached on the `statement` step: only living situation
     * and rent are asked — bills and the overdraft toggle come out of the
     * statement once the plan is saved (owner call, 2026-09-01).
     */
    statementAttached?: boolean;
    onChange: (field: string, value: unknown) => void;
    cleanDecimalInput: (text: string) => string;
    cleanIntegerInput: (text: string, maxLen: number) => string;
}

export function OnboardingStandingStep({
    currencySymbol,
    hasOverdraft,
    overdraftLimit,
    livingSituation,
    rentAmount,
    rentDueDay,
    rentDueDate = '',
    rentFrequency,
    bills,
    statementAttached = false,
    onChange,
    cleanDecimalInput,
    cleanIntegerInput,
}: Props) {
    const livesWithFamily = livingSituation === 'Living with Family';

    return (
        <View style={{ gap: 18 }}>
            {/* Living situation — inline chips, replaces the old full screen */}
            <View style={{ gap: 8 }}>
                <Text style={styles.fieldLabel}>Where do you live?</Text>
                <View style={styles.chipRow}>
                    {STANDING_LIVING_OPTIONS.map((option) => {
                        const selected = livingSituation === option;
                        return (
                            <Pressable
                                key={option}
                                style={[styles.chip, selected && styles.chipOn]}
                                onPress={() => onChange('living_situation', option)}
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                            >
                                <Text style={[styles.chipText, selected && styles.chipTextOn]}>{option}</Text>
                            </Pressable>
                        );
                    })}
                </View>
            </View>

            {/* Rent — the single number that decides everything */}
            {!livesWithFamily ? (
                <View style={{ gap: 8 }}>
                    <Text style={styles.fieldLabel}>Rent or accommodation</Text>
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                        <View style={[styles.inputBox, { flex: 1 }]}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={styles.inputText}
                                value={rentAmount}
                                onChangeText={(t) => onChange('rent_amount', cleanDecimalInput(t))}
                                keyboardType="decimal-pad"
                                placeholder="0"
                                placeholderTextColor={textToken.muted}
                                accessibilityLabel="Rent amount"
                            />
                        </View>
                        {rentFrequency === 'monthly' && <View style={[styles.inputBox, { width: 120 }]}>
                            <TextInput
                                style={styles.inputText}
                                value={rentDueDay}
                                onChangeText={(t) => onChange('rent_due_day', cleanIntegerInput(t, 2))}
                                keyboardType="number-pad"
                                placeholder="Day"
                                placeholderTextColor={textToken.muted}
                                accessibilityLabel="Rent due day of month"
                            />
                        </View>}
                    </View>
                    <View style={styles.freqRow}>
                        {RENT_FREQUENCIES.map((f) => {
                            const selected = rentFrequency === f.key;
                            return (
                                <Pressable
                                    key={f.key}
                                    style={[styles.freqChip, selected && styles.chipOn]}
                                    onPress={() => onChange('rent_frequency', f.key)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                >
                                    <Text style={[styles.freqText, selected && styles.chipTextOn]}>{f.label}</Text>
                                </Pressable>
                            );
                        })}
                    </View>
                    {rentFrequency !== 'monthly' && <View style={{ gap: 8 }}>
                        <Text style={styles.helper}>Next rent payment date (YYYY-MM-DD)</Text>
                        <TextInput style={[styles.inputBox, { color: textToken.primary }]} value={rentDueDate} onChangeText={v => onChange('rent_due_date', v)} placeholder="YYYY-MM-DD" placeholderTextColor={textToken.muted} accessibilityLabel="Rent payment date YYYY-MM-DD" maxLength={10} />
                        <Text style={styles.helper}>For termly or yearly rent, add each later instalment in Money dates. Amounts can differ.</Text>
                    </View>}
                    <Text style={styles.helper}>Optional — enter a date if you add rent so we can reserve it.</Text>
                </View>
            ) : null}

            {statementAttached ? (
                <Text style={styles.helper}>
                    Bills, subscriptions and anything else that repeats come from your statement once you save.
                </Text>
            ) : null}

            {/* Overdraft — cushion framing, never a warning, never balance */}
            {!statementAttached ? (
            <View style={{ gap: 8 }}>
                <Pressable
                    style={styles.overdraftRow}
                    onPress={() => onChange('has_overdraft', !hasOverdraft)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: hasOverdraft }}
                    accessibilityLabel="I have an arranged overdraft"
                >
                    <View style={[styles.checkbox, hasOverdraft && styles.checkboxOn]}>
                        {hasOverdraft ? <Text style={styles.checkboxTick}>✓</Text> : null}
                    </View>
                    <Text style={styles.overdraftLabel}>I have an arranged overdraft</Text>
                    {hasOverdraft ? (
                        <View style={styles.overdraftAmountWrap}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={styles.overdraftAmountInput}
                                value={overdraftLimit}
                                onChangeText={(t) => onChange('overdraft_limit', cleanDecimalInput(t))}
                                keyboardType="decimal-pad"
                                placeholder="0"
                                placeholderTextColor={textToken.muted}
                                accessibilityLabel="Overdraft limit"
                            />
                        </View>
                    ) : null}
                </Pressable>
                {hasOverdraft ? (
                    <Text style={styles.helper}>
                        We won’t count it as money you have — just as how far it would carry you.
                    </Text>
                ) : null}
            </View>
            ) : null}

            {/* Up to two committed bills */}
            {!statementAttached ? (
            <View style={{ gap: 10 }}>
                {bills.map((bill, i) => (
                    <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                        <View style={[styles.inputBox, { flex: 1.4 }]}>
                            <TextInput
                                style={styles.inputText}
                                value={bill.name}
                                onChangeText={(t) => {
                                    const next = bills.slice();
                                    next[i] = { ...next[i], name: t };
                                    onChange('bills', next);
                                }}
                                placeholder="Phone, gym, transport…"
                                placeholderTextColor={textToken.muted}
                                accessibilityLabel={`Bill ${i + 1} name`}
                            />
                        </View>
                        <View style={[styles.inputBox, { flex: 1 }]}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={styles.inputText}
                                value={bill.amount}
                                onChangeText={(t) => {
                                    const next = bills.slice();
                                    next[i] = { ...next[i], amount: cleanDecimalInput(t) };
                                    onChange('bills', next);
                                }}
                                keyboardType="decimal-pad"
                                placeholder="0"
                                placeholderTextColor={textToken.muted}
                                accessibilityLabel={`Bill ${i + 1} amount`}
                            />
                        </View>
                        <Pressable
                            onPress={() => onChange('bills', bills.filter((_, j) => j !== i))}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove bill ${i + 1}`}
                        >
                            <X size={18} color={textToken.secondary} />
                        </Pressable>
                    </View>
                ))}
                {bills.length < 2 ? (
                    <Pressable
                        style={styles.addBill}
                        onPress={() => onChange('bills', [...bills, { name: '', amount: '', due_day: '' }])}
                        accessibilityRole="button"
                        accessibilityLabel="Add a bill"
                    >
                        <Plus size={16} color={textToken.secondary} />
                        <Text style={styles.addBillText}>Add a bill — phone, gym, transport</Text>
                        <Text style={styles.optionalTag}>optional</Text>
                    </Pressable>
                ) : null}
            </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    fieldLabel: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: textToken.muted },
    helper: { fontSize: 11, lineHeight: 16, color: textToken.weekday },
    overdraftRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: radius.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    checkbox: {
        width: 20,
        height: 20,
        borderRadius: radius.checkbox,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxOn: { backgroundColor: accent.base, borderColor: accent.base },
    checkboxTick: { color: accent.onAccent, fontSize: 12, fontWeight: '700' },
    overdraftLabel: { flex: 1, fontSize: 14, fontWeight: '500', color: textToken.primary },
    overdraftAmountWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    overdraftAmountInput: { minWidth: 60, fontSize: 15, fontWeight: '700', color: accent.light, padding: 0, textAlign: 'right' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        height: 40,
        paddingHorizontal: 14,
        borderRadius: 20,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipOn: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    chipText: { fontSize: 13, fontWeight: '500', color: textToken.secondary },
    chipTextOn: { color: accent.light, fontWeight: '600' },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height: 52,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    inputText: { flex: 1, fontSize: 16, fontWeight: '600', color: textToken.primary, padding: 0 },
    currencyPrefix: { fontSize: 15, fontWeight: '700', color: textToken.muted },
    freqRow: { flexDirection: 'row', gap: 6 },
    freqChip: {
        flex: 1,
        height: 36,
        borderRadius: 10,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    freqText: { fontSize: 12, fontWeight: '500', color: textToken.secondary },
    addBill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        height: 48,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(148,163,184,0.18)',
    },
    addBillText: { flex: 1, fontSize: 14, fontWeight: '500', color: textToken.secondary },
    optionalTag: { fontSize: 11, fontWeight: '500', color: textToken.weekday },
});
