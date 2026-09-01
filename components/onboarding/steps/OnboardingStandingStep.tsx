// components/onboarding/steps/OnboardingStandingStep.tsx
//
// Pre-signup "what's already spoken for?" — the forecaster's fuel: overdraft
// (as a cushion, never balance), where they live, rent with a FREQUENCY
// (annual/termly accommodation payment is normal outside the UK), and up to
// two committed bills. Everything except living situation is skippable.
//
// Presentational + local-state-free: the parent owns formData. No network,
// no auth — this must work in airplane mode. The statement shortcut only
// PICKS files here (parent owns the DocumentPicker); analysis needs a
// session, so it runs on the post-auth smart_import step.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FileText, Plus, X } from 'lucide-react-native';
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
    rentFrequency: 'weekly' | 'monthly' | 'termly' | 'yearly';
    bills: StandingBill[];
    /** Statements picked NOW, analysed post-auth on the smart_import step. */
    pendingStatementFiles: { name: string; uri: string }[];
    /** Which bank the statements are from — free text, optional. */
    statementBankName: string;
    maxStatementFiles: number;
    onAddStatementFile: () => void;
    onRemoveStatementFile: (index: number) => void;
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
    rentFrequency,
    bills,
    pendingStatementFiles,
    statementBankName,
    maxStatementFiles,
    onAddStatementFile,
    onRemoveStatementFile,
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
                        <View style={[styles.inputBox, { width: 120 }]}>
                            <TextInput
                                style={styles.inputText}
                                value={rentDueDay}
                                onChangeText={(t) => onChange('rent_due_day', cleanIntegerInput(t, 2))}
                                keyboardType="number-pad"
                                placeholder="Day"
                                placeholderTextColor={textToken.muted}
                                accessibilityLabel="Rent due day of month"
                            />
                        </View>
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
                    <Text style={styles.helper}>Optional — but rent is the number that decides everything.</Text>
                </View>
            ) : null}

            {/* Overdraft — cushion framing, never a warning, never balance */}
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

            {/* Up to two committed bills */}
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
            {/* Statement shortcut — LAST on the screen (2026-09-01): the
                required answer (where you live) leads; this is the optional
                accelerator. Pick now, analyse after signup. A statement
                trivially fills bills/subscriptions, but the analysis edge
                function needs a session, so picked files park in the draft
                until the post-auth smart_import step. Manual fields below stay
                the primary path. */}
            <View style={{ gap: 8 }}>
                <Pressable
                    style={styles.statementCard}
                    onPress={onAddStatementFile}
                    disabled={pendingStatementFiles.length >= maxStatementFiles}
                    accessibilityRole="button"
                    accessibilityLabel="Add a bank statement"
                >
                    <FileText size={18} color={accent.light} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.statementTitle}>Have a bank statement?</Text>
                        <Text style={styles.statementSub}>
                            {pendingStatementFiles.length >= maxStatementFiles
                                ? 'Maximum 3 statements added — we’ll crunch them right after you save your plan.'
                                : 'Add it and Stash fills your bills for you — we’ll crunch it right after you save your plan.'}
                        </Text>
                    </View>
                    {pendingStatementFiles.length < maxStatementFiles ? (
                        <Plus size={16} color={accent.light} />
                    ) : null}
                </Pressable>
                {pendingStatementFiles.map((f, i) => (
                    <View key={`${f.name}-${i}`} style={styles.statementFileRow}>
                        <FileText size={14} color={textToken.secondary} />
                        <Text style={styles.statementFileName} numberOfLines={1}>{f.name}</Text>
                        <Pressable
                            onPress={() => onRemoveStatementFile(i)}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove statement ${f.name}`}
                        >
                            <X size={16} color={textToken.secondary} />
                        </Pressable>
                    </View>
                ))}
                {pendingStatementFiles.length > 0 ? (
                    <View style={{ gap: 6 }}>
                        <Text style={styles.fieldLabel}>Which bank are these from?</Text>
                        <View style={styles.inputBox}>
                            <TextInput
                                style={styles.inputText}
                                value={statementBankName}
                                onChangeText={(t) => onChange('statement_bank_name', t)}
                                placeholder="e.g. Monzo"
                                placeholderTextColor={textToken.muted}
                                autoCapitalize="words"
                                autoCorrect={false}
                                accessibilityLabel="Bank these statements are from"
                            />
                        </View>
                    </View>
                ) : null}
            </View>

        </View>
    );
}

const styles = StyleSheet.create({
    statementCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: radius.control,
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: border.accentStrong,
    },
    statementTitle: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: textToken.primary },
    statementSub: { fontSize: 12, lineHeight: 16, color: textToken.secondary, marginTop: 2 },
    statementFileRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radius.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    statementFileName: { flex: 1, fontSize: 13, fontWeight: '500', color: textToken.primary },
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
