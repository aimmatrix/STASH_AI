// components/StatementAccountPicker.tsx
//
// Per-file account picker used inside the Data Import screen.
// Lets the user say "this statement is from <account>". If the account
// doesn't exist yet, an inline form creates a manual bank_accounts row
// (using the existing ensure_manual_bank_connection* RPCs) and auto-selects
// it.
//
// The component is purely presentational from the import screen's
// perspective: it owns the dropdown / inline form, and reports the selected
// account id up via onSelect.
//
// It does NOT own the "name your main account" sheet any more. That sheet is a
// components/ScreenOverlay, which is absolute against its PARENT — inside this
// wrapper it would be boxed into the picker, and the import screen renders one
// picker per uploaded file, so there would be one sheet per file too. This
// picker raises onRequestNameMainAccount instead and the screen mounts a single
// sheet at its root, routing the save back to the file that asked.

import { ChevronDown, Plus, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { supabase } from '../lib/supabase';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import {
    buildManualBankAccountPayload,
    type ManualBankAccountType,
} from '../lib/manualBankAccounts';
import type { CurrencyCode } from '../constants/Currencies';
import { MAIN_ACCOUNT_ID } from '../lib/statementAccountSelection';
import { useWalletDisplayName } from '../lib/walletName';

export interface ImportableBankAccount {
    id: string;
    account_name: string | null;
    account_type: 'TRANSACTION' | 'SAVINGS' | 'CREDIT_CARD' | string;
    card_name?: string | null;
    is_manual?: boolean | null;
}

interface Props {
    accounts: ImportableBankAccount[];
    selectedAccountId: string | null;
    onSelect: (accountId: string) => void;
    /** Called after a new account is created — parent should refresh its list. */
    onAccountCreated: (accountId: string) => void;
    /**
     * Ask the HOST to open the "name your main account" sheet FOR THIS PICKER.
     * That sheet is a ScreenOverlay and fills its parent, so rendered here it
     * would be boxed inside this wrapper — and the import screen renders one
     * picker per uploaded file, so it would also be one sheet per file. The
     * screen mounts a single sheet at its root and, on save, selects the main
     * account for the file that asked — which is what this picker's own
     * `onSaved={() => onSelect(MAIN_ACCOUNT_ID)}` used to do.
     */
    onRequestNameMainAccount: () => void;
    userId: string;
    defaultCurrency: CurrencyCode;
    /** Optional label shown above the picker — e.g. file name. */
    label?: string;
}

const ACCOUNT_TYPE_OPTIONS: { value: ManualBankAccountType | 'CREDIT_CARD'; label: string }[] = [
    { value: 'TRANSACTION', label: 'Current account' },
    { value: 'SAVINGS', label: 'Savings' },
    { value: 'CREDIT_CARD', label: 'Credit card' },
];

function accountDisplayName(a: ImportableBankAccount): string {
    const primary = a.account_name?.trim() || a.card_name?.trim() || 'Account';
    if (a.id === MAIN_ACCOUNT_ID) return `${primary} · main account`;
    if (a.account_type === 'CREDIT_CARD') return `${primary} · card`;
    if (a.account_type === 'SAVINGS') return `${primary} · savings`;
    return primary;
}

export function StatementAccountPicker({
    accounts,
    selectedAccountId,
    onSelect,
    onAccountCreated,
    onRequestNameMainAccount,
    userId,
    defaultCurrency,
    label,
}: Props) {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const mainAccountName = useWalletDisplayName(userId);
    const [createOpen, setCreateOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    // Create-new form state
    const [newName, setNewName] = useState('');
    const [newInstitution, setNewInstitution] = useState('');
    const [newType, setNewType] = useState<ManualBankAccountType | 'CREDIT_CARD'>('TRANSACTION');
    const [newBalance, setNewBalance] = useState('0');
    const [formError, setFormError] = useState<string | null>(null);

    const selected = selectedAccountId
        ? accounts.find(a => a.id === selectedAccountId) ?? null
        : null;

    const resetForm = () => {
        setNewName('');
        setNewInstitution('');
        setNewType('TRANSACTION');
        setNewBalance('0');
        setFormError(null);
    };

    const handleSelectExisting = (id: string) => {
        setDropdownOpen(false);
        onSelect(id);
    };

    const handleOpenCreate = () => {
        setDropdownOpen(false);
        resetForm();
        setCreateOpen(true);
    };

    const handleCreate = async () => {
        setFormError(null);

        const label = newName.trim();
        if (!label) {
            setFormError('Account name is required.');
            return;
        }

        const institution = newInstitution.trim() || label;

        setSaving(true);
        try {
            if (newType === 'CREDIT_CARD') {
                // Cards: use the single sentinel manual connection
                const { data: connectionId, error: rpcErr } = await supabase.rpc(
                    'ensure_manual_bank_connection',
                    { p_user_id: userId },
                );
                if (rpcErr || !connectionId) {
                    throw new Error(rpcErr?.message || 'Could not prepare manual connection');
                }
                const { data: insertRows, error: insertErr } = await supabase
                    .from('bank_accounts')
                    .insert({
                        user_id: userId,
                        connection_id: connectionId,
                        external_account_id: `manual-card-${userId}-${Date.now()}`,
                        account_name: label,
                        account_type: 'CREDIT_CARD',
                        currency: defaultCurrency,
                        is_manual: true,
                        is_hidden: false,
                        card_name: label,
                        balance_minor: 0,
                    })
                    .select('id')
                    .single();
                if (insertErr || !insertRows?.id) {
                    throw new Error(insertErr?.message || 'Could not save the new card.');
                }
                // The home dashboard shows this account; realtime alone is not guaranteed.
                emitDashboardInvalidate('statement-account-created');
                onAccountCreated(insertRows.id);
                setCreateOpen(false);
                return;
            }

            // Cash account (TRANSACTION / SAVINGS): institution-scoped manual connection
            const { data: connectionId, error: rpcErr } = await supabase.rpc(
                'ensure_manual_bank_connection_for_institution',
                { p_user_id: userId, p_institution_name: institution },
            );
            if (rpcErr || !connectionId) {
                throw new Error(rpcErr?.message || 'Could not prepare manual bank connection');
            }

            const payload = buildManualBankAccountPayload({
                userId,
                connectionId,
                accountLabel: label,
                institutionDisplayName: institution,
                accountType: newType,
                balance: newBalance,
                currency: defaultCurrency,
                cardColor: null,
            });
            const { data: insertRows, error: insertErr } = await supabase
                .from('bank_accounts')
                .insert(payload)
                .select('id')
                .single();
            if (insertErr || !insertRows?.id) {
                throw new Error(insertErr?.message || 'Could not save the new account.');
            }
            emitDashboardInvalidate('statement-account-created');
            onAccountCreated(insertRows.id);
            setCreateOpen(false);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Something went wrong.';
            setFormError(msg);
        } finally {
            setSaving(false);
        }
    };

    return (
        <View style={styles.wrapper}>
            {label ? <Text style={styles.label}>{label}</Text> : null}

            <Pressable
                style={[styles.dropdownToggle, !selected && styles.dropdownToggleEmpty]}
                onPress={() => setDropdownOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={selected ? `Account: ${accountDisplayName(selected)}` : 'Pick an account for this statement'}
            >
                <Text style={[styles.dropdownText, !selected && styles.dropdownTextPlaceholder]} numberOfLines={1}>
                    {selected ? accountDisplayName(selected) : 'Pick an account…'}
                </Text>
                <ChevronDown size={16} color={selected ? '#10B981' : '#9CA3AF'} />
            </Pressable>

            {!mainAccountName && accounts.some(a => a.id === MAIN_ACCOUNT_ID) ? (
                <Pressable onPress={onRequestNameMainAccount} accessibilityRole="button" style={{ paddingVertical: 12 }}>
                    <Text style={styles.createBtnText}>Name your main account</Text>
                </Pressable>
            ) : null}
            {/* Picker modal — options + create-new */}
            <Modal
                visible={dropdownOpen}
                transparent
                animationType="fade"
                onRequestClose={() => setDropdownOpen(false)}
            >
                <View style={styles.modalContainer}>
                    {/* Backdrop sits behind the card. Click here = close. */}
                    <Pressable
                        // Function style opts out of the wrapper's default press dim (scrim, not a button).
                        style={() => StyleSheet.absoluteFill}
                        onPress={() => setDropdownOpen(false)}
                        accessibilityLabel="Dismiss account picker"
                    />
                    {/* Card. Pointer events stop here so clicks inside don't bubble to backdrop. */}
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Which account is this from?</Text>
                            <Pressable
                                onPress={() => setDropdownOpen(false)}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel="Close account picker"
                            >
                                <X size={18} color="#9CA3AF" />
                            </Pressable>
                        </View>

                        {accounts.length === 0 ? (
                            <Text style={styles.emptyText}>
                                You haven't saved any accounts yet. Create one to attach this statement.
                            </Text>
                        ) : (
                            <View style={styles.optionsList}>
                                {accounts.map(a => {
                                    const isSel = selectedAccountId === a.id;
                                    return (
                                        <Pressable
                                            key={a.id}
                                            style={[styles.optionRow, isSel && styles.optionRowActive]}
                                            onPress={() => handleSelectExisting(a.id)}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Pick ${accountDisplayName(a)}`}
                                        >
                                            <Text style={styles.optionText} numberOfLines={1}>
                                                {accountDisplayName(a)}
                                            </Text>
                                            {isSel ? <Text style={styles.selectedTag}>Selected</Text> : null}
                                        </Pressable>
                                    );
                                })}
                            </View>
                        )}

                        <Pressable
                            style={styles.createBtn}
                            onPress={handleOpenCreate}
                            accessibilityRole="button"
                            accessibilityLabel="Add another account"
                        >
                            <Plus size={18} color="#10B981" />
                            <Text style={styles.createBtnText}>Add another account</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>

            {/* Create-new modal */}
            <Modal
                visible={createOpen}
                transparent
                animationType="fade"
                onRequestClose={() => setCreateOpen(false)}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardAvoider}
                >
                    <View style={styles.modalContainer}>
                        <Pressable
                            // Function style opts out of the wrapper's default press dim (scrim, not a button).
                            style={() => StyleSheet.absoluteFill}
                            onPress={() => setCreateOpen(false)}
                            accessibilityLabel="Dismiss new account form"
                        />
                        <View style={styles.modalCard}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Add another account</Text>
                                <Pressable
                                    onPress={() => setCreateOpen(false)}
                                    hitSlop={10}
                                    accessibilityRole="button"
                                    accessibilityLabel="Cancel new account"
                                >
                                    <X size={18} color="#9CA3AF" />
                                </Pressable>
                            </View>

                            <Text style={styles.cardHint}>This adds a separate balance. Choose your main account for money you already track in Stash.</Text>
                            <Text style={styles.fieldLabel}>Account name</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. Halifax Reward"
                                placeholderTextColor="#6B7280"
                                value={newName}
                                onChangeText={setNewName}
                                autoCapitalize="words"
                                autoCorrect={false}
                                accessibilityLabel="Account name"
                            />

                            <Text style={styles.fieldLabel}>Bank / institution (optional)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. Halifax"
                                placeholderTextColor="#6B7280"
                                value={newInstitution}
                                onChangeText={setNewInstitution}
                                autoCapitalize="words"
                                autoCorrect={false}
                                accessibilityLabel="Institution name"
                            />

                            <Text style={styles.fieldLabel}>Type</Text>
                            <View style={styles.typeRow}>
                                {ACCOUNT_TYPE_OPTIONS.map(opt => {
                                    const active = newType === opt.value;
                                    return (
                                        <Pressable
                                            key={opt.value}
                                            onPress={() => setNewType(opt.value)}
                                            style={[styles.typeChip, active && styles.typeChipActive]}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Pick type ${opt.label}`}
                                            accessibilityState={{ selected: active }}
                                        >
                                            <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
                                                {opt.label}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>

                            {newType !== 'CREDIT_CARD' ? (
                                <>
                                    <Text style={styles.fieldLabel}>Starting balance</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="0"
                                        placeholderTextColor="#6B7280"
                                        value={newBalance}
                                        onChangeText={setNewBalance}
                                        keyboardType={Platform.OS === 'web' ? 'default' : 'decimal-pad'}
                                        accessibilityLabel="Starting balance"
                                    />
                                </>
                            ) : (
                                <Text style={styles.cardHint}>
                                    Balance, limit, APR and due date can be added on the card details screen after the statement is imported.
                                </Text>
                            )}

                            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

                            <Pressable
                                style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                                onPress={handleCreate}
                                disabled={saving}
                                accessibilityRole="button"
                                accessibilityLabel="Save new account"
                            >
                                {saving ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.saveBtnText}>Save account</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    keyboardAvoider: {
        flex: 1,
    },
    wrapper: {
        marginTop: 8,
    },
    label: {
        fontSize: 12,
        color: '#9CA3AF',
        marginBottom: 6,
        fontFamily: 'Inter_500Medium',
    },
    dropdownToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#10B981',
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 8,
    },
    dropdownToggleEmpty: {
        borderColor: '#F59E0B',
    },
    dropdownText: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    dropdownTextPlaceholder: {
        color: '#F59E0B',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        padding: 24,
    },
    modalContainer: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        padding: 24,
    },
    modalCard: {
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 20,
        gap: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    emptyText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
    optionsList: {
        gap: 8,
        maxHeight: 280,
    },
    optionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    optionRowActive: {
        borderColor: '#10B981',
    },
    optionText: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    selectedTag: {
        color: '#10B981',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        marginLeft: 8,
    },
    createBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#10B981',
        borderStyle: 'dashed',
        borderRadius: 10,
        paddingVertical: 12,
        gap: 8,
        marginTop: 4,
    },
    createBtnText: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    fieldLabel: {
        fontSize: 12,
        color: '#9CA3AF',
        marginTop: 8,
        marginBottom: 4,
        fontFamily: 'Inter_500Medium',
    },
    input: {
        backgroundColor: '#1F2937',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: '#FFFFFF',
        fontSize: 14,
        borderWidth: 1,
        borderColor: '#2D3748',
        fontFamily: 'Inter_400Regular',
    },
    typeRow: {
        flexDirection: 'row',
        gap: 6,
        flexWrap: 'wrap',
    },
    typeChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#2D3748',
        backgroundColor: '#1F2937',
    },
    typeChipActive: {
        borderColor: '#10B981',
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    typeChipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    typeChipTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    cardHint: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
        lineHeight: 18,
    },
    errorText: {
        color: '#EF4444',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    saveBtn: {
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    saveBtnDisabled: {
        opacity: 0.6,
    },
    saveBtnText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
