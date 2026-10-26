// components/EditTransactionSheet.tsx
//
// Edit or delete a logged (even already-verified) transaction from the activity
// feed. Closes the "added an extra zero and couldn't fix it" gap — the review
// queue only covers unverified rows. Both actions keep the wallet correct:
// editing adjusts by the DELTA, deleting reverses the original effect (see
// lib/transactionEdit). Wallet and manual-card rows can also be moved between
// those wallets (logged on the wrong card); bank-synced rows stay on their bank
// account.

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Check, ChevronRight, CreditCard, Wallet, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from './Text';
import { DeleteButton } from './ui/ActionButtons';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { allowanceEditRefused } from '../lib/access/accessAllowance';
import { isAccessRequiredError } from '../lib/access/admissionWrites';
import { fetchBankAccountOptions, shortAccountName, type BankAccountOption } from '../lib/accountOptions';
import { formatUiMoney } from '../lib/i18n/formatting';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { supabase } from '../lib/supabase';
import { deleteTransaction, editTransactionAmount, mergeEditedDate } from '../lib/transactionEdit';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';

export interface EditableTransaction {
    id: string;
    amount: number; // signed (expense negative, income positive)
    description: string;
    category: string | null;
    /** ISO timestamp of the financial event — optional so legacy callers keep compiling. */
    created_at?: string | null;
    /** Keep visible but out of budgets. Optional — absent on pre-migration rows. */
    exclude_from_budget?: boolean | null;
}

function isSameLocalDay(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** The grey line under a card's name: what kind of account it is. */
function accountKind(account: BankAccountOption): string {
    const type = (account.account_type ?? '').toUpperCase();
    if (type === 'CREDIT_CARD') return 'Credit card';
    if (type === 'TRANSACTION') return 'Debit card';
    return 'Account';
}

/**
 * What a move will do, said before Save: "£5.00 goes back to Wallet and comes
 * off Monzo." Templates are translated first, then filled (source-keyed i18n
 * never matches a template literal).
 */
export function moveSummary(opts: {
    isIncome: boolean;
    oldAmount: string;
    newAmount: string;
    from: string;
    to: string;
}): string {
    const same = opts.oldAmount === opts.newAmount;
    const template = opts.isIncome
        ? (same ? '{amount} comes off {from} and goes onto {to}.' : '{oldAmount} comes off {from} and {newAmount} goes onto {to}.')
        : (same ? '{amount} goes back to {from} and comes off {to}.' : '{oldAmount} goes back to {from} and {newAmount} comes off {to}.');
    return fillTokens(translateUiString(template), {
        '{amount}': opts.oldAmount,
        '{oldAmount}': opts.oldAmount,
        '{newAmount}': opts.newAmount,
        '{from}': opts.from,
        '{to}': opts.to,
    });
}

interface Props {
    visible: boolean;
    transaction: EditableTransaction | null;
    currencySymbol?: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    onClose: () => void;
    /** Called after a successful save or delete so the dashboard + feed refetch. */
    onChanged: () => void;
}

export function EditTransactionSheet({ visible, transaction, currencySymbol = '£', currencyCode, onClose, onChanged }: Props) {
    const { user } = useAuth();
    const [amount, setAmount] = useState('');
    const [merchant, setMerchant] = useState('');
    const [category, setCategory] = useState('Other');
    const [txnDate, setTxnDate] = useState<Date | null>(null);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [excluded, setExcluded] = useState(false);
    const [busy, setBusy] = useState(false);
    const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));
    // Where the row's money sits: null = Wallet, else a manual card. `undefined`
    // until read; the Account row only shows once there is a real choice.
    const [originalAccountId, setOriginalAccountId] = useState<string | null | undefined>(undefined);
    const [accountId, setAccountId] = useState<string | null>(null);
    const [accounts, setAccounts] = useState<BankAccountOption[]>([]);
    const [accountsOpen, setAccountsOpen] = useState(false);

    useEffect(() => {
        if (transaction) {
            setAmount(String(Math.abs(transaction.amount)));
            setMerchant(transaction.description ?? '');
            setCategory(transaction.category ?? 'Other');
            const parsed = transaction.created_at ? new Date(transaction.created_at) : null;
            setTxnDate(parsed && !Number.isNaN(parsed.getTime()) ? parsed : null);
            setShowDatePicker(false);
            setExcluded(transaction.exclude_from_budget === true);
        }
    }, [transaction]);

    // The feed row doesn't carry its account, so read it with the manual cards
    // it could move to. Linked cards are left out: their balance comes from the
    // bank sync, so moving money onto them would count it twice.
    const transactionId = transaction?.id;
    const userId = user?.id;
    useEffect(() => {
        setOriginalAccountId(undefined);
        setAccountsOpen(false);
        if (!transactionId || !userId) return;
        let cancelled = false;
        (async () => {
            const [{ data }, options] = await Promise.all([
                supabase.from('transactions').select('bank_account_id').eq('id', transactionId).eq('user_id', userId).maybeSingle(),
                fetchBankAccountOptions(userId, { manualOnly: true }),
            ]);
            if (cancelled || !data) return;
            const current = (data as { bank_account_id?: string | null }).bank_account_id ?? null;
            setAccounts(options);
            setOriginalAccountId(current);
            setAccountId(current);
        })();
        return () => { cancelled = true; };
    }, [transactionId, userId]);

    // A choice exists only for Wallet/manual-card rows when there's a manual card.
    const isIncome = (transaction?.amount ?? 0) > 0;
    const canMove = originalAccountId !== undefined
        && accounts.length > 0
        && (originalAccountId === null || accounts.some((a) => a.id === originalAccountId));
    const optionFor = (id: string | null) => {
        const account = id ? accounts.find((a) => a.id === id) : undefined;
        return account
            ? { id, name: shortAccountName(account) ?? translateUiString('Account'), kind: translateUiString(accountKind(account)), isWallet: false }
            : { id: null, name: walletLabel, kind: null, isWallet: true };
    };
    const accountOptions = [optionFor(null), ...accounts.map((a) => optionFor(a.id))];
    const current = optionFor(accountId);
    const accountFieldLabel = isIncome ? 'Paid into' : 'Paid from';
    const formatAmount = (major: number) => (currencyCode
        ? formatUiMoney(major, currencyCode, getActiveTranslationLanguage())
        : `${currencySymbol}${major.toFixed(2)}`);
    const moveLine = (() => {
        if (!canMove || !transaction || originalAccountId === undefined || accountId === originalAccountId) return null;
        const typed = parseMoneyInput(amount, currencyCode);
        const oldMajor = Math.abs(transaction.amount);
        const newMajor = Number.isFinite(typed) && typed > 0 ? typed : oldMajor;
        return moveSummary({
            isIncome,
            oldAmount: formatAmount(oldMajor),
            newAmount: formatAmount(newMajor),
            from: optionFor(originalAccountId).name,
            to: current.name,
        });
    })();


    const handleSave = async () => {
        if (!transaction || !user || busy) return;
        const parsed = parseMoneyInput(amount, currencyCode);
        if (isNaN(parsed) || parsed <= 0) {
            Alert.alert('Enter an amount', 'Please enter a valid amount greater than zero.');
            return;
        }
        // Preserve the original direction — an expense stays an outflow.
        const newSigned = isIncome ? Math.abs(parsed) : -Math.abs(parsed);
        // Only send a date when the user actually moved it to another day.
        const originalDate = transaction.created_at ? new Date(transaction.created_at) : null;
        const dateChanged =
            txnDate && originalDate && !Number.isNaN(originalDate.getTime())
                ? !isSameLocalDay(txnDate, originalDate)
                : false;
        setBusy(true);
        const { error } = await editTransactionAmount({
            userId: user.id,
            id: transaction.id,
            newSignedAmount: newSigned,
            merchant: merchant.trim() || undefined,
            category,
            createdAt: dateChanged && txnDate ? mergeEditedDate(transaction.created_at, txnDate) : undefined,
            excludeFromBudget:
                excluded !== (transaction.exclude_from_budget === true) ? excluded : undefined,
            bankAccountId: canMove && accountId !== originalAccountId ? accountId : undefined,
            analytics: { surface: 'activity_sheet' },
        });
        setBusy(false);
        if (error) {
            // The server refused to turn a free-allowance expense into money in (D26): the row is untouched, so say
            // why in one plain line, never "something went wrong". The sheet stays open on the unchanged row.
            if (isAccessRequiredError(error)) {
                Alert.alert('Could not save', allowanceEditRefused());
                return;
            }
            Alert.alert('Could not save', 'Something went wrong updating this transaction. Please try again.');
            return;
        }
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onChanged();
        onClose();
    };

    const handleDelete = () => {
        if (!transaction || !user || busy) return;
        Alert.alert(
            'Delete transaction?',
            'This removes it and updates your balance.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setBusy(true);
                        const { error } = await deleteTransaction({ userId: user.id, id: transaction.id, analytics: { surface: 'activity_sheet' } });
                        setBusy(false);
                        if (error) {
                            Alert.alert('Could not delete', 'Please try again.');
                            return;
                        }
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                        onChanged();
                        onClose();
                    },
                },
            ],
        );
    };

    return (
        <Modal visible={visible && !!transaction} transparent animationType="slide" onRequestClose={onClose}>
            {/* The backdrop is a SELF-CLOSING sibling, never a wrapper around the
                content (the idiom in QuickSubscriptionModal). Wrapping the form in
                Pressables made the whole sheet one accessibility element — VoiceOver
                could not reach any field — and back when the app's Pressable
                still carried unstable_pressDelay, wrapping also swallowed taps
                aimed at the bare RN Switch below. */}
            <View style={styles.root}>
                <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose} accessibilityLabel="Close edit transaction" />
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kav}>
                    <View style={styles.sheet}>
                        <ScrollView
                            contentContainerStyle={styles.sheetContent}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                        >
                        <View style={styles.header}>
                            <Text style={styles.title}>Edit transaction</Text>
                            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
                                <X size={22} color="#9CA3AF" />
                            </Pressable>
                        </View>

                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.amountRow}>
                            <Text style={styles.currency}>{currencySymbol}</Text>
                            <TextInput
                                style={styles.amountInput}
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                                placeholderTextColor="#4B5563"
                                accessibilityLabel="Transaction amount"
                            />
                        </View>

                        <Text style={styles.label}>Merchant</Text>
                        <TextInput
                            style={styles.input}
                            value={merchant}
                            onChangeText={setMerchant}
                            placeholder="e.g. Tesco"
                            placeholderTextColor="#4B5563"
                            accessibilityLabel="Merchant name"
                        />

                        {canMove && (
                            <>
                                <Text style={styles.label}>{accountFieldLabel}</Text>
                                {accountsOpen ? (
                                    <View style={styles.accountList} accessibilityRole="radiogroup">
                                        {accountOptions.map((option, index) => {
                                            const selected = option.id === accountId;
                                            return (
                                                <View key={option.id ?? 'wallet'}>
                                                    {index > 0 && <View style={styles.accountDivider} />}
                                                    <Pressable
                                                        style={styles.accountOption}
                                                        onPress={() => { setAccountId(option.id); setAccountsOpen(false); }}
                                                        accessibilityRole="radio"
                                                        accessibilityState={{ checked: selected }}
                                                        accessibilityLabel={option.kind ? `${option.name}, ${option.kind}` : option.name}
                                                        testID={`edit-txn-account-${option.id ?? 'wallet'}`}
                                                    >
                                                        <AccountIcon isWallet={option.isWallet} active={selected} />
                                                        <AccountName name={option.name} kind={option.kind} strong={selected} />
                                                        {selected && <Check size={20} color="#10B981" strokeWidth={2.5} />}
                                                    </Pressable>
                                                </View>
                                            );
                                        })}
                                    </View>
                                ) : (
                                    <Pressable
                                        style={styles.accountRow}
                                        onPress={() => setAccountsOpen(true)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${translateUiString(accountFieldLabel)}: ${current.kind ? `${current.name}, ${current.kind}` : current.name}`}
                                        accessibilityHint={translateUiString('Change account')}
                                        testID="edit-txn-account"
                                    >
                                        <AccountIcon isWallet={current.isWallet} active />
                                        <AccountName name={current.name} kind={current.kind} strong />
                                        <Text style={styles.accountChange}>Change</Text>
                                        <ChevronRight size={18} color="#6B7280" />
                                    </Pressable>
                                )}
                                {moveLine && !accountsOpen && (
                                    <Text style={styles.moveLine} translate={false} testID="edit-txn-move-line">{moveLine}</Text>
                                )}
                            </>
                        )}

                        {txnDate && (
                            <>
                                <Text style={styles.label}>Date</Text>
                                {Platform.OS === 'ios' ? (
                                    // Compact = a small pill opening a popover calendar,
                                    // so the sheet never outgrows small screens the way
                                    // an inline 216pt spinner does.
                                    <View style={styles.datePickerRow}>
                                        <DateTimePicker
                                            value={txnDate}
                                            mode="date"
                                            display="compact"
                                            // Card payments clear late — dates only move backwards.
                                            maximumDate={new Date()}
                                            themeVariant="dark"
                                            onChange={(_e: unknown, date?: Date) => {
                                                if (date) setTxnDate(date);
                                            }}
                                        />
                                    </View>
                                ) : (
                                    <>
                                        <Pressable
                                            style={styles.input}
                                            onPress={() => setShowDatePicker(true)}
                                            accessibilityRole="button"
                                            accessibilityLabel="Transaction date"
                                        >
                                            <Text style={styles.dateText}>
                                                {txnDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                                            </Text>
                                        </Pressable>
                                        {showDatePicker && (
                                            <DateTimePicker
                                                value={txnDate}
                                                mode="date"
                                                display="default"
                                                maximumDate={new Date()}
                                                onChange={(_e: unknown, date?: Date) => {
                                                    setShowDatePicker(false);
                                                    if (date) setTxnDate(date);
                                                }}
                                            />
                                        )}
                                    </>
                                )}
                                <Text style={styles.dateHint}>
                                    Card payments often clear a day or two after you tap — set this to the day you actually paid.
                                </Text>
                            </>
                        )}

                        <Text style={styles.label}>Category</Text>
                        <View style={styles.chips}>
                            {CATEGORIES.map((cat) => {
                                const active = category === cat.name;
                                return (
                                    <Pressable
                                        key={cat.name}
                                        onPress={() => setCategory(cat.name)}
                                        style={[styles.chip, active && { backgroundColor: cat.color + '33', borderColor: cat.color }]}
                                        accessibilityRole="button"
                                        accessibilityLabel={cat.name}
                                        accessibilityState={{ selected: active }}
                                    >
                                        <Text style={styles.chipText}>{cat.emoji} {cat.name}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <View style={styles.excludeRow}>
                            <View style={styles.excludeTextWrap}>
                                <Text style={styles.excludeTitle}>Keep out of budgets</Text>
                                <Text style={styles.excludeHint}>
                                    Stays visible in your activity — just not counted.
                                </Text>
                            </View>
                            <Switch
                                value={excluded}
                                onValueChange={setExcluded}
                                trackColor={{ false: '#1F2937', true: '#10B981' }}
                                thumbColor="#F9FAFB"
                                // RN Switch is a raw native prop — not the auto-
                                // translating Pressable — so wrap explicitly.
                                accessibilityLabel={translateUiString('Keep out of budgets')}
                            />
                        </View>

                        <Pressable
                            style={[styles.saveBtn, busy && styles.btnDisabled]}
                            onPress={handleSave}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel="Save changes"
                        >
                            {busy ? <ActivityIndicator color="#0B1220" /> : <Text style={styles.saveText}>Save changes</Text>}
                        </Pressable>

                        <DeleteButton
                            style={styles.deleteBtn}
                            onPress={handleDelete}
                            disabled={busy}
                            label="Delete transaction"
                        />
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </View>
        </Modal>
    );
}

function AccountIcon({ isWallet, active }: { isWallet: boolean; active: boolean }) {
    const color = active ? '#34D399' : '#D1D5DB';
    return (
        <View style={[styles.accountIcon, active && styles.accountIconActive]}>
            {isWallet ? <Wallet size={18} color={color} /> : <CreditCard size={18} color={color} />}
        </View>
    );
}

function AccountName({ name, kind, strong }: { name: string; kind: string | null; strong: boolean }) {
    return (
        <View style={styles.accountNameWrap}>
            <Text style={[styles.accountName, strong && styles.accountNameStrong]} numberOfLines={1} translate={false}>{name}</Text>
            {kind && <Text style={styles.accountKind} numberOfLines={1} translate={false}>{kind}</Text>}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.55)',
    },
    kav: {
        width: '100%',
    },
    sheet: {
        backgroundColor: '#0B1220',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: '#1F2937',
        // Scrolls instead of growing past the top on small screens.
        maxHeight: '90%',
    },
    sheetContent: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 36,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 18,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
    },
    label: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
        marginTop: 14,
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        paddingHorizontal: 14,
    },
    currency: {
        color: '#10B981',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        marginRight: 8,
    },
    amountInput: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        paddingVertical: 14,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        paddingHorizontal: 14,
        paddingVertical: 14,
        color: '#F9FAFB',
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
    },
    dateText: {
        color: '#F9FAFB',
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    accountRow: {
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    accountList: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B981',
        overflow: 'hidden',
    },
    accountOption: {
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    accountDivider: {
        height: 1,
        backgroundColor: '#1F2937',
        marginStart: 58,
    },
    accountIcon: {
        width: 32,
        height: 32,
        borderRadius: 10,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
    },
    accountIconActive: {
        backgroundColor: 'rgba(16,185,129,0.14)',
    },
    accountNameWrap: {
        flex: 1,
        gap: 2,
    },
    accountName: {
        color: '#E5E7EB',
        fontSize: 16,
        fontFamily: 'Inter_500Medium',
    },
    accountNameStrong: {
        color: '#F9FAFB',
        fontFamily: 'Inter_600SemiBold',
    },
    accountKind: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    accountChange: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    moveLine: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
        marginTop: 8,
        marginHorizontal: 2,
    },
    datePickerRow: {
        alignItems: 'flex-start',
    },
    dateHint: {
        color: '#6B7280',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
        lineHeight: 17,
    },
    chips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: '#111827',
    },
    chipText: {
        color: '#F9FAFB',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    excludeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 18,
    },
    excludeTextWrap: {
        flex: 1,
    },
    excludeTitle: {
        color: '#F9FAFB',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    excludeHint: {
        color: '#6B7280',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    saveBtn: {
        marginTop: 24,
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnDisabled: {
        opacity: 0.6,
    },
    saveText: {
        color: '#0B1220',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    deleteBtn: {
        marginTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
    },
    deleteText: {
        color: '#EF4444',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
});
