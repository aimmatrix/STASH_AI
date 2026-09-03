import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { accountDisplayLabel, fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { supabase } from '../lib/supabase';
import { useSingleFlight } from '../lib/singleFlight';
import { isDuplicateTxnInsertError, mintTxnExternalId } from '../lib/txnIdempotency';
import { getManualWalletBalance } from '../lib/wallet';
import { translateUiString } from '../lib/i18n/translationStore';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import { AddCashReveal } from './animations/AddCashReveal';
import { PotLockedReveal } from './animations/PotLockedReveal';
import { ConfettiOverlay } from './ConfettiOverlay';

interface AddCashModalProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    onSuccess: () => void;
    /** Caller-known wallet balance — when finite it seeds the success
        odometer roll directly, so the roll never depends on the modal's own
        async balance fetch resolving before the user hits save. */
    walletBalance?: number | null;
}

interface Pot {
    id: string;
    name: string;
    target_amount: number;
    amount_locked: number;
    icon: string;
}

export function AddCashModal({ visible, onClose, currencySymbol, onSuccess, walletBalance: walletBalanceProp }: AddCashModalProps) {
    const { user } = useAuth();
    // Custom name for the manual balance ("Wallet" until the user names it).
    const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));
    const [amount, setAmount] = useState('');
    const [source, setSource] = useState('');
    const [moveToPot, setMoveToPot] = useState(false);
    const [loading, setLoading] = useState(false);
    const [pots, setPots] = useState<Pot[]>([]);
    const [selectedPot, setSelectedPot] = useState<Pot | null>(null);
    // Destination: null = manual wallet, otherwise a bank_accounts.id.
    // Credit cards are excluded — their balance_minor is debt owed, so a
    // deposit means a payment, which is the debt flow's job.
    const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
    // Brief success animation (B10 balance roll / B11 pot lock) before close.
    const [success, setSuccess] = useState<{ kind: 'cash' | 'pot'; amountLabel: string; destinationLabel: string; potEmoji: string; balanceBefore?: string; balanceAfter?: string } | null>(null);
    // Wallet balance snapshot from when the modal opened — feeds the success
    // odometer roll (old → new). Seeded synchronously from the caller's prop
    // when it knows the balance; the async fetch is only the fallback. The
    // reveal falls back to its label-only mode when neither arrives (or for
    // bank destinations, whose balances aren't loaded here).
    const [walletBalance, setWalletBalance] = useState<number | null>(null);
    // Recent income amounts → one-tap chips for irregular earners who get
    // the same gigs repeatedly (£20 this week, £30 the next).
    const [recentAmounts, setRecentAmounts] = useState<number[]>([]);

    useEffect(() => {
        if (visible) {
            fetchPots();
            fetchDestinations();
            fetchRecentAmounts();
            setAmount('');
            setSource('');
            setMoveToPot(false);
            setSelectedPot(null);
            setSelectedAccountId(null);
            setSuccess(null);
            // Seed synchronously from the prop so the success roll never races
            // the fetch — but always fetch too: the prop is the dashboard's
            // cached figure and can lag a just-saved add if the modal reopens
            // before the refetch lands. The fetched value is strictly fresher
            // and overwrites the seed.
            if (typeof walletBalanceProp === 'number' && Number.isFinite(walletBalanceProp)) {
                setWalletBalance(walletBalanceProp);
            } else {
                setWalletBalance(null);
            }
            if (user) getManualWalletBalance(user.id).then(setWalletBalance).catch(() => {});
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const fetchPots = async () => {
        if (!user) return;
        const { data } = await supabase
            .from('pots')
            .select('*')
            .eq('user_id', user.id);

        if (data) {
            setPots(data);
        }
    };

    const fetchDestinations = async () => {
        if (!user) return;
        const accounts = await fetchBankAccountOptions(user.id);
        setBankAccounts(accounts.filter(a => (a.account_type ?? '').toUpperCase() !== 'CREDIT_CARD'));
    };

    const fetchRecentAmounts = async () => {
        if (!user) return;
        const { data } = await supabase
            .from('transactions')
            .select('amount')
            .eq('user_id', user.id)
            .eq('type', 'income')
            .gt('amount', 0)
            .order('created_at', { ascending: false })
            .limit(12);
        const distinct: number[] = [];
        for (const row of data ?? []) {
            const v = Math.round(Number(row.amount) * 100) / 100;
            if (v > 0 && !distinct.includes(v)) distinct.push(v);
            if (distinct.length >= 3) break;
        }
        setRecentAmounts(distinct);
    };

    const saveCash = async () => {
        if (!user) return;

        const value = parseMoneyInput(amount);
        if (isNaN(value) || value <= 0) {
            alert('Please enter a valid amount');
            return;
        }
        if (moveToPot && !selectedAccountId && !selectedPot) {
            alert('Please select a pot to move money to');
            return;
        }

        // Source is optional — "Income" is a fine label when you just want the
        // money logged with zero typing (irregular earners do this weekly).
        const sourceLabel = source.trim() || 'Income';
        const toAccount = selectedAccountId !== null;

        // ONE idempotency key per save attempt, minted before the first network
        // call so a retry of a lost response hits the transactions dedup index
        // instead of logging the income twice.
        const externalId = mintTxnExternalId();

        // Shared success beat — also used on the already-inserted (23505) path.
        const showSuccess = async () => {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setLoading(false);
            // Odometer roll (wallet destination only — bank balances aren't
            // loaded here): old balance from the open-time snapshot, new = old
            // + amount. Fixed 2dp so both rows of the roll line up.
            const isWalletCash = !toAccount && !moveToPot;
            const fmtBalance = (n: number) =>
                `${currencySymbol}${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            setSuccess({
                kind: (moveToPot && !toAccount) ? 'pot' : 'cash',
                amountLabel: `${currencySymbol}${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
                destinationLabel: toAccount ? 'Bank' : moveToPot ? (selectedPot?.name ?? 'Pot') : walletLabel,
                potEmoji: selectedPot?.icon || '🏖️',
                ...(isWalletCash && walletBalance !== null
                    ? { balanceBefore: fmtBalance(walletBalance), balanceAfter: fmtBalance(walletBalance + value) }
                    : {}),
            });
        };

        setLoading(true);
        try {
            // 1. Create the income transaction. `type` MUST be explicit:
            // the column defaults to 'expense', which made the balance
            // trigger SUBTRACT added cash before this was fixed.
            const description = !toAccount && moveToPot
                ? `Added to Pot: ${selectedPot?.name} (${sourceLabel})`
                : sourceLabel;

            const { data: inserted, error: txError } = await supabase
                .from('transactions')
                .insert({
                    user_id: user.id,
                    amount: value, // Positive for income
                    merchant: description,
                    category: 'Income',
                    type: 'income',
                    is_one_off: !(moveToPot && !toAccount),
                    created_at: new Date().toISOString(),
                    external_id: externalId,
                    ...(toAccount ? { bank_account_id: selectedAccountId } : {}),
                })
                .select('id')
                .single();

            // 23505 on the dedup index = a previous attempt of THIS save already
            // inserted the row (lost response). Finish as if it just saved, but
            // SKIP step 2 below — the attempt that inserted owns the wallet/pot/
            // account credit, and there is no row of ours to roll back.
            if (isDuplicateTxnInsertError(txError, { sentExternalId: true })) {
                await showSuccess();
                return;
            }

            if (txError || !inserted) throw txError ?? new Error('Insert failed');

            // 2. Land the money in the chosen place.
            if (toAccount) {
                // Credit the bank account (row-locked RPC). Roll the insert
                // back if it fails so activity and balances never disagree.
                const { error: accountError } = await supabase.rpc('add_income_to_account', {
                    p_account_id: selectedAccountId,
                    p_amount_minor: Math.round(value * 100),
                });
                if (accountError) {
                    await supabase.from('transactions').delete().eq('id', inserted.id).eq('user_id', user.id);
                    throw accountError;
                }
            } else {
                // Wallet path (and optional straight-to-pot move).
                if (moveToPot && selectedPot) {
                    // Money goes straight to the pot — wallet net effect is 0.
                    const newPotAmount = (Number(selectedPot.amount_locked) || 0) + value;

                    const { error: potError } = await supabase
                        .from('pots')
                        .update({ amount_locked: newPotAmount })
                        .eq('id', selectedPot.id);

                    if (potError) throw potError;
                } else {
                    // Credit the wallet via the row-locked adjust_wallet_balance
                    // RPC (single atomic UPDATE) instead of a read-then-write, so
                    // a concurrent sweep/edit/second device can't clobber it via a
                    // lost update. Throw on error to hit the outer catch (which
                    // shows the failure alert) rather than silently drifting.
                    const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                        p_user_id: user.id,
                        p_delta: value,
                    });
                    if (walletError) throw walletError;
                }
            }

            // B10/B11 — play a brief success beat, THEN refresh + close. Moving
            // to a pot shows the "vault clicks shut" (B11); cash to wallet/bank
            // shows the calm balance-roll reveal (B10).
            await showSuccess();
            return;

        } catch (error) {
            console.error('Error adding cash:', error);
            alert('Failed to add cash. Please try again.');
            setLoading(false);
        }
    };

    // Double-tap guard: `loading` is state, so a second same-tick tap lands
    // before the button disables. The single-flight claim is synchronous.
    const guardSave = useSingleFlight();
    const handleSave = () => guardSave(saveCash);

    const finishSuccess = () => {
        setSuccess(null);
        onSuccess();
        onClose();
    };

    const parsedAmount = parseMoneyInput(amount);
    const amountValid = Number.isFinite(parsedAmount) && parsedAmount > 0;
    const showDestinations = bankAccounts.length > 0 || pots.length > 0;
    const walletSelected = selectedAccountId === null && !moveToPot;
    const ctaLabel = amountValid
        ? `Add ${currencySymbol}${parsedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : translateUiString('Add money');

    const pickWallet = () => {
        setSelectedAccountId(null);
        setMoveToPot(false);
        setSelectedPot(null);
        Haptics.selectionAsync().catch(() => {});
    };
    const pickBank = (id: string) => {
        setSelectedAccountId(id);
        setMoveToPot(false);
        setSelectedPot(null);
        Haptics.selectionAsync().catch(() => {});
    };
    const pickPotDest = (pot: Pot) => {
        setSelectedAccountId(null);
        setMoveToPot(true);
        setSelectedPot(pot);
        Haptics.selectionAsync().catch(() => {});
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.title}>{translateUiString('Add money')}</Text>
                    <Pressable onPress={onClose} hitSlop={20} accessibilityRole="button" accessibilityLabel={translateUiString('Close')}>
                        <X size={22} color="#9CA3AF" />
                    </Pressable>
                </View>

                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={{ flex: 1 }}
                >
                    <ScrollView
                        contentContainerStyle={styles.content}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={styles.amountBlock}>
                            <View style={styles.amountRow}>
                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={amount}
                                    onChangeText={setAmount}
                                    placeholder="0"
                                    placeholderTextColor="#4B5563"
                                    keyboardType="decimal-pad"
                                    autoFocus
                                />
                            </View>
                            {recentAmounts.length > 0 && (
                                <View style={styles.quickAmountRow}>
                                    {recentAmounts.map((value) => {
                                        const active = amount === value.toFixed(2);
                                        return (
                                            <Pressable
                                                key={value}
                                                style={[styles.quickAmountChip, active && styles.quickAmountChipActive]}
                                                onPress={() => {
                                                    setAmount(value.toFixed(2));
                                                    Haptics.selectionAsync().catch(() => {});
                                                }}
                                                accessibilityRole="button"
                                                accessibilityLabel={`${translateUiString('Use amount')} ${currencySymbol}${value.toFixed(2)}`}
                                            >
                                                <Text style={[styles.quickAmountText, active && styles.quickAmountTextActive]}>
                                                    {currencySymbol}{value.toFixed(2)}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            )}
                        </View>

                        {showDestinations && (
                            <View>
                                <Text style={styles.label}>{translateUiString('Goes to')}</Text>
                                <ScrollView
                                    horizontal
                                    directionalLockEnabled
                                    showsHorizontalScrollIndicator={false}
                                    keyboardShouldPersistTaps="handled"
                                    contentContainerStyle={styles.destinationRow}
                                >
                                    <Pressable
                                        onPress={pickWallet}
                                        style={[styles.destinationChip, walletSelected && styles.destinationChipSelected]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: walletSelected }}
                                    >
                                        <Text style={[styles.destinationChipText, walletSelected && styles.destinationChipTextSelected]}>
                                            {walletLabel}
                                        </Text>
                                    </Pressable>
                                    {bankAccounts.map((account) => {
                                        const active = selectedAccountId === account.id;
                                        return (
                                            <Pressable
                                                key={account.id}
                                                onPress={() => pickBank(account.id)}
                                                style={[styles.destinationChip, active && styles.destinationChipSelected]}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected: active }}
                                            >
                                                <Text
                                                    style={[styles.destinationChipText, active && styles.destinationChipTextSelected]}
                                                    numberOfLines={1}
                                                >
                                                    {accountDisplayLabel(account)}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                    {pots.map((pot) => {
                                        const active = moveToPot && selectedPot?.id === pot.id;
                                        return (
                                            <Pressable
                                                key={pot.id}
                                                onPress={() => pickPotDest(pot)}
                                                style={[styles.destinationChip, active && styles.destinationChipSelected]}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected: active }}
                                            >
                                                <Text
                                                    style={[styles.destinationChipText, active && styles.destinationChipTextSelected]}
                                                    numberOfLines={1}
                                                >
                                                    {pot.name}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}

                        <View>
                            <Text style={styles.label}>{translateUiString('From (optional)')}</Text>
                            <TextInput
                                style={styles.textInput}
                                value={source}
                                onChangeText={setSource}
                                placeholder="Shift, tips, sold notes"
                                placeholderTextColor="#4B5563"
                            />
                        </View>

                        <Pressable
                            style={[styles.saveBtn, (!amountValid || loading) && styles.disabledBtn]}
                            onPress={handleSave}
                            disabled={loading || !amountValid}
                        >
                            {loading ? (
                                <ActivityIndicator color="#111827" />
                            ) : (
                                <Text style={styles.saveBtnText}>{ctaLabel}</Text>
                            )}
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>

                {/* B10 / B11 — success beat, then refresh + close */}
                {success && (
                    <View style={styles.successOverlay}>
                        {success.kind === 'cash' ? <ConfettiOverlay active /> : null}
                        {success.kind === 'pot' ? (
                            <PotLockedReveal emoji={success.potEmoji} onDone={finishSuccess} />
                        ) : (
                            <AddCashReveal
                                amountLabel={success.amountLabel}
                                destinationLabel={success.destinationLabel}
                                balanceBefore={success.balanceBefore}
                                balanceAfter={success.balanceAfter}
                                onDone={finishSuccess}
                            />
                        )}
                    </View>
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    successOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingTop: 20,
        paddingBottom: 8,
    },
    title: {
        fontSize: 22,
        fontWeight: '600',
        color: '#F9FAFB',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: -0.3,
    },
    content: {
        paddingHorizontal: 24,
        paddingTop: 12,
        paddingBottom: 32,
        gap: 28,
    },
    label: {
        color: '#6B7280',
        marginBottom: 10,
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        letterSpacing: 0.2,
    },
    amountBlock: {
        paddingTop: 8,
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#374151',
        paddingBottom: 8,
    },
    currencyPrefix: {
        fontSize: 36,
        color: '#9CA3AF',
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
        marginRight: 6,
        letterSpacing: -0.8,
    },
    amountInput: {
        flex: 1,
        fontSize: 48,
        color: '#F9FAFB',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: -1.2,
        paddingVertical: 0,
    },
    textInput: {
        backgroundColor: 'transparent',
        borderRadius: 0,
        paddingHorizontal: 0,
        paddingVertical: 10,
        borderWidth: 0,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#374151',
        color: '#F9FAFB',
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
    },
    quickAmountRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 16,
    },
    quickAmountChip: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    quickAmountChipActive: {
        borderColor: '#D1D5DB',
        backgroundColor: '#1F2937',
    },
    quickAmountText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    quickAmountTextActive: {
        color: '#F9FAFB',
    },
    destinationRow: {
        gap: 8,
        paddingRight: 24,
    },
    destinationChip: {
        maxWidth: 200,
        backgroundColor: 'transparent',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#374151',
    },
    destinationChipSelected: {
        backgroundColor: '#F9FAFB',
        borderColor: '#F9FAFB',
    },
    destinationChipText: {
        flexShrink: 1,
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    destinationChipTextSelected: {
        color: '#111827',
    },
    saveBtn: {
        backgroundColor: '#FBBF24',
        paddingVertical: 16,
        borderRadius: 10,
        alignItems: 'center',
        marginTop: 8,
    },
    disabledBtn: {
        opacity: 0.4,
    },
    saveBtnText: {
        color: '#111827',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
