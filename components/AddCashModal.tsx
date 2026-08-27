import * as Haptics from 'expo-haptics';
import { Check, ChevronDown, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { useAuth } from '../context/AuthContext';
import { accountDisplayLabel, fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { supabase } from '../lib/supabase';
import { useSingleFlight } from '../lib/singleFlight';
import { isDuplicateTxnInsertError, mintTxnExternalId } from '../lib/txnIdempotency';
import { getManualWalletBalance } from '../lib/wallet';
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
    const [potDropdownVisible, setPotDropdownVisible] = useState(false);
    const [, setKeyboardVisible] = useState(false);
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
    // Reduce-motion gate for the confetti burst (ConfettiOverlay has no
    // built-in check; AddCashReveal queries the same setting internally).
    const [reduceMotion, setReduceMotion] = useState(false);
    useEffect(() => {
        AccessibilityInfo.isReduceMotionEnabled()
            .then(setReduceMotion)
            .catch(() => {});
    }, []);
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

    // Keyboard Listeners
    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const showSubscription = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
        const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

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

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.title}>Add One-Off Cash</Text>
                    <Pressable onPress={onClose} hitSlop={20}>
                        <X size={24} color="#666" />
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
                        <View>
                            <Text style={styles.label}>Amount</Text>
                            <View style={styles.inputWrapper}>
                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={amount}
                                    onChangeText={setAmount}
                                    placeholder="0.00"
                                    placeholderTextColor="#444"
                                    keyboardType="decimal-pad"
                                    autoFocus
                                    inputAccessoryViewID="addCashDone"
                                />
                            </View>
                            {/* One-tap repeats of recent income amounts — the
                                irregular-income fast path (same gig, same pay). */}
                            {recentAmounts.length > 0 && (
                                <View style={styles.quickAmountRow}>
                                    {recentAmounts.map((value) => (
                                        <Pressable
                                            key={value}
                                            style={styles.quickAmountChip}
                                            onPress={() => {
                                                setAmount(value.toFixed(2));
                                                Haptics.selectionAsync().catch(() => {});
                                            }}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Use amount ${currencySymbol}${value.toFixed(2)}`}
                                        >
                                            <Text style={styles.quickAmountText}>{currencySymbol}{value.toFixed(2)}</Text>
                                        </Pressable>
                                    ))}
                                </View>
                            )}
                        </View>

                        {/* Destination — wallet by default; bank accounts when the
                            user has any (credit cards excluded). */}
                        {bankAccounts.length > 0 && (
                            <View>
                                <Text style={styles.label}>Add to</Text>
                                <ScrollView
                                    horizontal
                                    directionalLockEnabled
                                    showsHorizontalScrollIndicator={false}
                                    keyboardShouldPersistTaps="handled"
                                    contentContainerStyle={styles.destinationRow}
                                >
                                    <Pressable
                                        onPress={() => setSelectedAccountId(null)}
                                        style={[styles.destinationChip, selectedAccountId === null && styles.destinationChipSelected]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: selectedAccountId === null }}
                                    >
                                        {selectedAccountId === null ? <Check size={13} color="#000" /> : null}
                                        <Text style={[styles.destinationChipText, selectedAccountId === null && styles.destinationChipTextSelected]}>
                                            {walletLabel}
                                        </Text>
                                    </Pressable>
                                    {bankAccounts.map((account) => {
                                        const active = selectedAccountId === account.id;
                                        return (
                                            <Pressable
                                                key={account.id}
                                                onPress={() => setSelectedAccountId(account.id)}
                                                style={[styles.destinationChip, active && styles.destinationChipSelected]}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected: active }}
                                            >
                                                {active ? <Check size={13} color="#000" /> : null}
                                                <Text
                                                    style={[styles.destinationChipText, active && styles.destinationChipTextSelected]}
                                                    numberOfLines={1}
                                                >
                                                    {accountDisplayLabel(account)}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}

                        <View>
                            <Text style={styles.label}>Source (optional)</Text>
                            <TextInput
                                style={styles.textInput}
                                value={source}
                                onChangeText={setSource}
                                placeholder="e.g. Babysitting, Sold Bike — or leave blank"
                                placeholderTextColor="#444"
                                inputAccessoryViewID="addCashDone"
                            />
                        </View>

                        {/* Pots hold wallet money — hide the option when the cash
                            is landing in a bank account. */}
                        {selectedAccountId === null && (
                            <View style={styles.switchRow}>
                                <Text style={styles.switchLabel}>Move straight to Pot?</Text>
                                <Switch
                                    value={moveToPot}
                                    onValueChange={setMoveToPot}
                                    trackColor={{ false: '#333', true: '#FBBF24' }}
                                    thumbColor={moveToPot ? '#fff' : '#f4f3f4'}
                                />
                            </View>
                        )}

                        {moveToPot && selectedAccountId === null && (
                            <View>
                                <Text style={styles.label}>Select Pot</Text>
                                <Pressable
                                    style={styles.dropdown}
                                    onPress={() => setPotDropdownVisible(true)}
                                >
                                    <Text style={selectedPot ? styles.dropdownText : styles.dropdownPlaceholder}>
                                        {selectedPot ? `${selectedPot.icon} ${selectedPot.name}` : 'Select a Pot'}
                                    </Text>
                                    <ChevronDown size={20} color="#666" />
                                </Pressable>
                            </View>
                        )}

                        <Pressable
                            style={[styles.saveBtn, loading && styles.disabledBtn]}
                            onPress={handleSave}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#000" />
                            ) : (
                                <Text style={styles.saveBtnText}>Add Cash</Text>
                            )}
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>

                {/* Pot Selection Modal */}
                <Modal
                    visible={potDropdownVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPotDropdownVisible(false)}
                >
                    <Pressable
                        style={styles.modalOverlay}
                        onPress={() => setPotDropdownVisible(false)}
                    >
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>Select Pot</Text>
                            <FlatList
                                data={pots}
                                keyExtractor={item => item.id}
                                renderItem={({ item }) => (
                                    <Pressable
                                        style={styles.potOption}
                                        onPress={() => {
                                            setSelectedPot(item);
                                            setPotDropdownVisible(false);
                                        }}
                                    >
                                        <Text style={styles.potOptionText}>{item.icon} {item.name}</Text>
                                        {selectedPot?.id === item.id && <Check size={20} color="#FBBF24" />}
                                    </Pressable>
                                )}
                            />
                        </View>
                    </Pressable>
                </Modal>

                <KeyboardDoneBar nativeID="addCashDone" />

                {/* B10 / B11 — success beat, then refresh + close */}
                {success && (
                    <View style={styles.successOverlay}>
                        {success.kind === 'cash' && !reduceMotion ? <ConfettiOverlay active /> : null}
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
        backgroundColor: '#1F2937',
    },
    successOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#fff',
        fontFamily: 'Inter_700Bold',
    },
    content: {
        padding: 20,
        gap: 20,
    },
    label: {
        color: '#888',
        marginBottom: 8,
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#000',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderWidth: 1,
        borderColor: '#333',
    },
    currencyPrefix: {
        fontSize: 24,
        color: '#FBBF24',
        fontWeight: '600',
        marginRight: 8,
    },
    amountInput: {
        flex: 1,
        fontSize: 24,
        color: '#fff',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    textInput: {
        backgroundColor: '#000',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderWidth: 1,
        borderColor: '#333',
        color: '#fff',
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
    },
    quickAmountRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
    },
    quickAmountChip: {
        backgroundColor: '#FBBF2415',
        borderWidth: 1,
        borderColor: '#FBBF2455',
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 7,
    },
    quickAmountText: {
        color: '#FBBF24',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    destinationRow: {
        gap: 8,
        paddingRight: 20,
    },
    destinationChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        maxWidth: 220,
        backgroundColor: '#000',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderWidth: 1,
        borderColor: '#333',
    },
    destinationChipSelected: {
        backgroundColor: '#FBBF24',
        borderColor: '#FBBF24',
    },
    destinationChipText: {
        flexShrink: 1,
        color: '#888',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    destinationChipTextSelected: {
        color: '#000',
    },
    switchRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#1A1A1A',
        padding: 16,
        borderRadius: 12,
        marginTop: 10,
    },
    switchLabel: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    dropdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#000',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#333',
    },
    dropdownText: {
        color: '#fff',
        fontSize: 16,
    },
    dropdownPlaceholder: {
        color: '#666',
        fontSize: 16,
    },
    saveBtn: {
        backgroundColor: '#FBBF24',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 20,
    },
    disabledBtn: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    accessory: {
        backgroundColor: '#1A1A1A',
        padding: 12,
        alignItems: 'flex-end',
        borderTopWidth: 1,
        borderTopColor: '#333',
    },
    accessoryText: {
        color: '#FBBF24',
        fontWeight: '600',
        fontSize: 16,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: '#1A1A1A',
        borderRadius: 16,
        padding: 20,
        maxHeight: '60%',
    },
    modalTitle: {
        color: '#fff',
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 16,
    },
    potOption: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#333',
    },
    potOptionText: {
        color: '#fff',
        fontSize: 16,
    },
});
