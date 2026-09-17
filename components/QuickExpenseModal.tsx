// components/QuickExpenseModal.tsx
//
// The one-tap expense logger. Root-mounted in app/_layout.tsx (inside
// BiometricVault) rather than on a screen, because every one of its entry
// points comes from OUTSIDE the app: a cold-start `quick_expense` notification
// tap (getLastNotificationResponseAsync), the warm notification listener, a
// shake, and the Siri/widget `stashai://quick-expense` deep link.
//
// That mount is exactly why it presents through components/ScreenOverlay and
// never a transparent native RN Modal. A cold-start tap opens it while the
// launch splash and the Face ID gate are still up — the window in which a
// transparent Modal gets orphaned as an invisible native window that keeps
// swallowing every tap while its children stop painting, leaving the screen
// underneath looking normal and frozen (the class documented in
// ScreenOverlay.tsx). In-tree there is no native window to orphan.
//
// Deltas from the Modal it replaced, and why each is acceptable here:
//
//  • No exit animation. ScreenOverlay has none by design — an overlay that
//    lingers while it animates out IS the tap-eating window. The sheet used to
//    slide back down on close; it now goes in one frame. Entry changed too:
//    260ms of opacity + a 40pt rise on the container instead of the native
//    full-height slide-up.
//
//  • `statusBarTranslucent` has no equivalent — ScreenOverlay covers the
//    screen's CONTENT BOX, not the window. Here the box IS the window: the
//    host is BiometricVault's root `<View style={{flex:1}}>`, a direct child of
//    the app's GestureHandlerRootView whose only siblings are absolutely
//    positioned banners. So the backdrop still reaches the status bar. Move
//    this mount under a navigator header or a tab bar and the dim would stop
//    at that chrome's edge.
//
//  • The keyboard does not shrink the box the sheet is measured against.
//    iOS never resizes the root view, and app.json sets Android's
//    `softwareKeyboardLayoutMode: "pan"`, so the host View keeps its full
//    height with the decimal pad up — the same frame the Modal window had.
//    OverlayKeyboardAvoidingView still adds the overlay's own window offset
//    (zero at this mount) so it stays correct if the mount ever moves.
//
//  • Hardware Back is unchanged: ScreenOverlay owns it while visible and
//    consumes it, exactly as Modal's onRequestClose did.

import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Check, WifiOff, X, Zap } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { FeatureNudgeCard } from './FeatureNudgeCard';
import { CATEGORIES } from '../constants/Categories';
import { isKnownCategory, suggestCategory } from '../lib/categorySuggest';
import { cacheCategory } from '../lib/merchantCategoryCache';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { useFeatureNudge } from '../hooks/useFeatureNudge';
import { accountDisplayLabel, fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { NUDGE_KEYS } from '../lib/featureNudges';
import { supabase } from '../lib/supabase';
import { cancelDailyCheckInReminder } from '../lib/notificationService';
import { enqueue, OfflineTransaction } from '../lib/offlineQueue';
import { evaluateTransactionForSolon } from '../lib/solonTrigger';
import { invalidate, buildKey } from '../lib/cache/persistentCache';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { Analytics, markActivatedOnce } from '../lib/analytics';
import { bumpLoggingStreak } from '../lib/loggingStreak';
import { redeemPendingReferral } from '../lib/referral';
import {
    fetchRecentMerchants,
    filterRecentMerchants,
    formatRecentAmount,
    rememberRecentMerchant,
    type RecentMerchant,
} from '../lib/recentMerchants';
import { maybeSweepRoundup } from '../lib/roundupSweep';
import { useSingleFlight } from '../lib/singleFlight';
import { isDuplicateTxnInsertError, txnExternalIdForLocalId } from '../lib/txnIdempotency';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

interface QuickExpenseModalProps {
    visible: boolean;
    onClose: () => void;
}

export function QuickExpenseModal({ visible, onClose }: QuickExpenseModalProps) {
    const { user } = useAuth();
    // Custom name for the manual balance ("Wallet" until the user names it).
    const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));
    const { currencySymbol } = useCurrency();
    const { isOnline, refreshPendingCount } = useNetwork();
    const router = useRouter();

    const [merchant, setMerchant] = useState('');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState('Food');
    const [loading, setLoading] = useState(false);
    const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
    const [selectedBankAccountId, setSelectedBankAccountId] = useState<string | null>(null);
    const [recentMerchants, setRecentMerchants] = useState<RecentMerchant[]>([]);
    // Once the user taps a category themselves, stop auto-suggesting one.
    const [categoryTouched, setCategoryTouched] = useState(false);

    const scanNudge = useFeatureNudge(NUDGE_KEYS.scanScreenshots, {
        surface: 'quick_expense_modal',
        enabled: visible,
    });

    const amountRef = useRef<TextInput>(null);

    // Reset form and focus the amount input whenever modal opens
    useEffect(() => {
        if (visible) {
            setMerchant('');
            setAmount('');
            setCategory('Food');
            setSelectedBankAccountId(null);
            setCategoryTouched(false);
            setLoading(false);
            // Give the modal animation time to finish before focusing
            setTimeout(() => amountRef.current?.focus(), 350);
        }
    }, [visible]);

    // Same "Pay from" options as the Add Transaction sheet — Quick Expense
    // used to silently spend from the wallet only, which made the two
    // logging surfaces behave differently for multi-account users.
    const loadBankAccounts = useCallback(async () => {
        if (!user?.id) {
            setBankAccounts([]);
            return;
        }
        setBankAccounts(await fetchBankAccountOptions(user.id));
    }, [user?.id]);

    useEffect(() => {
        if (visible) void loadBankAccounts();
    }, [visible, loadBankAccounts]);

    // One-tap chips of what the user logged recently (cached, so they show
    // offline too). A tap fills the name, the category it was last under and
    // — unless they've already typed one — the amount it was last logged for.
    useEffect(() => {
        if (!visible || !user?.id) return;
        let cancelled = false;
        fetchRecentMerchants(user.id).then((list) => {
            if (!cancelled) setRecentMerchants(list);
        });
        return () => {
            cancelled = true;
        };
    }, [visible, user?.id]);

    const visibleRecents = filterRecentMerchants(recentMerchants, merchant);

    // Auto-pick a category from the typed name (recent history → what they
    // chose for it before → keyword rules), debounced so it settles after
    // typing stops. Stops the moment the user picks a category themselves.
    const suggestSeq = useRef(0);
    useEffect(() => {
        if (!visible || categoryTouched) return;
        const seq = ++suggestSeq.current;
        const timer = setTimeout(() => {
            suggestCategory(merchant, recentMerchants).then((suggestion) => {
                if (!suggestion || seq !== suggestSeq.current) return;
                setCategory((current) => {
                    if (current !== suggestion.category) {
                        Analytics.quickExpenseCategorySuggested({ source: suggestion.source });
                    }
                    return suggestion.category;
                });
            });
        }, 250);
        return () => clearTimeout(timer);
    }, [merchant, recentMerchants, visible, categoryTouched]);

    const pickRecentMerchant = (recent: RecentMerchant) => {
        Haptics.selectionAsync().catch(() => {});
        setMerchant(recent.merchant);
        if (isKnownCategory(recent.category)) setCategory(recent.category);
        const lastAmount = formatRecentAmount(recent.amount);
        Analytics.quickExpenseRecentChipTapped({ filled_amount: !amount.trim() && !!lastAmount });
        if (!amount.trim() && lastAmount) {
            // Same place, same price: everything's filled, so clear the keyboard
            // out of the way of Save.
            setAmount(lastAmount);
            Keyboard.dismiss();
        } else if (!amount.trim()) {
            amountRef.current?.focus();
        } else {
            Keyboard.dismiss();
        }
    };

    const handleClose = () => {
        Keyboard.dismiss();
        onClose();
    };

    const saveExpense = async () => {
        const amountValue = parseMoneyInput(amount);
        if (isNaN(amountValue) || amountValue <= 0) {
            Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
            return;
        }
        if (!merchant.trim()) {
            Alert.alert('Missing Name', 'Please enter a name for this expense.');
            return;
        }
        if (!user) return;

        // ONE idempotency key per save attempt, minted before the first
        // network call and reused by the offline-queue fallback (localId ===
        // opId, so the flush re-sends this same external_id).
        const opId = uuidv4();
        const externalId = txnExternalIdForLocalId(opId);

        Keyboard.dismiss();

        // ── Offline path: queue locally (keeps current await-then-close flow) ──
        if (!isOnline) {
            if (selectedBankAccountId) {
                Alert.alert(
                    'Account unavailable offline',
                    'Choose Wallet to save offline, or reconnect before logging this expense to a card.',
                );
                return;
            }
            setLoading(true);
            try {
                const offlineTxn: OfflineTransaction = {
                    localId: opId,
                    user_id: user.id,
                    amount: -Math.abs(amountValue),
                    merchant: merchant.trim(),
                    category,
                    type: 'expense',
                    created_at: new Date().toISOString(),
                    queued_at: new Date().toISOString(),
                };
                await enqueue(offlineTxn);
                await refreshPendingCount();
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setRecentMerchants(rememberRecentMerchant(user.id, merchant.trim(), category, amountValue));
                void cacheCategory(merchant.trim(), category);
                Analytics.transactionLogged({ category, amount: amountValue, currency: currencySymbol });
                markActivatedOnce('transaction_logged').catch(() => {});
                void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                void redeemPendingReferral({ force: true });
                // Round-up needs the network (moves money into a pot), so it's
                // skipped here — it's applied later when the offline queue syncs
                // (offlineQueue.flushQueue), so no spare change is lost.
                handleClose();
            } catch {
                Alert.alert('Error', 'Something went wrong. Please try again.');
            } finally {
                setLoading(false);
            }
            return;
        }

        // ── Online path: optimistic — close modal instantly, run insert in
        // background, invalidate caches so the next focus refetches with
        // the new expense included. Failure → alert + restore caches.
        const expenseSnapshot = { merchant: merchant.trim(), amount, category, bankAccountId: selectedBankAccountId };
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        // Optimistic, like the close: a failed insert alerts the user to
        // retry, and the chip is exactly what they'd retry with.
        setRecentMerchants(rememberRecentMerchant(user.id, expenseSnapshot.merchant, category, amountValue));
        // Teach the suggester: next time this name is typed, this category wins.
        void cacheCategory(expenseSnapshot.merchant, category);
        handleClose();

        // Guarded region ends HERE (review F2): this modal mounts ONCE at the
        // root layout, so the single-flight ref lives for the whole app
        // session — holding the claim through the network tail made the NEXT
        // expense's Save a silent no-op while this one was still in flight.
        // The tail runs unguarded; distinct saves mint distinct opIds, so
        // overlapping tails are safe.
        void finishOnlineSave(amountValue, opId, externalId, expenseSnapshot);
    };

    // The online network tail — insert + balance RPC + follow-ups. Runs
    // OUTSIDE the single-flight guard (see saveExpense).
    const finishOnlineSave = async (
        amountValue: number,
        opId: string,
        externalId: string,
        expenseSnapshot: { merchant: string; amount: string; category: string; bankAccountId?: string | null },
    ) => {
        if (!user) return;
        const expensePrefix = buildKey(user.id, 'cashflow');
        const spendingPrefix = buildKey(user.id, 'spending');
        // Invalidate eagerly so any visible screen that re-mounts refetches.
        void invalidate(expensePrefix);
        void invalidate(spendingPrefix);

        // FIX (BUG-26-2 parity): NetworkContext.isOnline is debounced 3.5s, so a
        // user who goes offline and logs within that window takes the ONLINE
        // path above and the insert fails with a network error. Transaction-
        // BottomSheet got a queue fallback for exactly this in July; this modal
        // never did — the expense died with "Couldn't save". Wallet expenses
        // now fall back to the offline queue (flush re-derives type and applies
        // the wallet debit, same as a normal offline save); card expenses can't
        // queue, so they keep the alert.
        const isNetworkFailure = (err: unknown): boolean => {
            const msg = String((err as { message?: unknown })?.message ?? '').toLowerCase();
            return msg.includes('network') || msg.includes('failed to fetch');
        };
        const tryOfflineFallback = async (): Promise<boolean> => {
            if (expenseSnapshot.bankAccountId) return false;
            try {
                const offlineTxn: OfflineTransaction = {
                    localId: opId,
                    user_id: user.id,
                    amount: -Math.abs(amountValue),
                    merchant: expenseSnapshot.merchant,
                    category: expenseSnapshot.category,
                    type: 'expense',
                    created_at: new Date().toISOString(),
                    queued_at: new Date().toISOString(),
                };
                await enqueue(offlineTxn);
                await refreshPendingCount();
                Analytics.transactionLogged({ category: expenseSnapshot.category, amount: amountValue, currency: currencySymbol });
                markActivatedOnce('transaction_logged').catch(() => {});
                void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                void redeemPendingReferral({ force: true });
                return true;
            } catch {
                return false;
            }
        };

        try {
            const { data: inserted, error } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: -Math.abs(amountValue),
                merchant: expenseSnapshot.merchant,
                category: expenseSnapshot.category,
                created_at: new Date().toISOString(),
                external_id: externalId,
                ...(expenseSnapshot.bankAccountId ? { bank_account_id: expenseSnapshot.bankAccountId } : {}),
            }).select('id').single();

            if (error || !inserted) {
                // 23505 on the dedup index = a previous attempt of THIS save
                // already inserted the row (lost response). Success: the modal
                // is already closed and the haptic already fired. Skip the
                // balance RPC below — the attempt that inserted owns it, so
                // re-running it would debit the account/wallet twice.
                if (isDuplicateTxnInsertError(error, { sentExternalId: true })) return;
                if (error && isNetworkFailure(error) && await tryOfflineFallback()) return;
                Alert.alert(
                    "Couldn't save expense",
                    `${expenseSnapshot.merchant} (${currencySymbol}${expenseSnapshot.amount}) failed to save. Tap Quick Expense to retry.`,
                );
                return;
            }

            // Deduct from the chosen account (row-locked RPC, same as the Add
            // Transaction sheet). If the account update fails, roll the insert
            // back so balances never drift from the activity feed.
            if (expenseSnapshot.bankAccountId) {
                const { error: accountError } = await supabase.rpc('apply_transaction_to_account', {
                    p_account_id: expenseSnapshot.bankAccountId,
                    p_amount_minor: Math.round(Math.abs(amountValue) * 100),
                });
                if (accountError) {
                    await supabase.from('transactions').delete().eq('id', inserted.id).eq('user_id', user.id);
                    Alert.alert(
                        "Couldn't save expense",
                        `The account update failed for ${expenseSnapshot.merchant}. Tap Quick Expense to retry.`,
                    );
                    return;
                }
            } else {
                // Wallet-funded: debit the manual wallet balance (atomic delta —
                // the insert alone never moves it). Without this the expense shows
                // in the feed but the wallet number never drops, unlike the Add
                // Transaction sheet. Roll the row back if the debit fails.
                const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                    p_user_id: user.id,
                    p_delta: -Math.abs(amountValue),
                });
                if (walletError) {
                    await supabase.from('transactions').delete().eq('id', inserted.id).eq('user_id', user.id);
                    Alert.alert(
                        "Couldn't save expense",
                        `Saving ${expenseSnapshot.merchant} failed. Tap Quick Expense to retry.`,
                    );
                    return;
                }
            }

            Analytics.transactionLogged({ category: expenseSnapshot.category, amount: amountValue, currency: currencySymbol });
            markActivatedOnce('transaction_logged').catch(() => {});
            void bumpLoggingStreak(user?.id ?? '').catch(() => {});
            void redeemPendingReferral({ force: true });
            // ── Round-up sweep — shared across all expense surfaces, best-effort ──
            void maybeSweepRoundup(user.id, amountValue, expenseSnapshot.category);

            // Solon evaluation is a side effect — fire-and-forget either way.
            evaluateTransactionForSolon(inserted.id).catch((e) => {
                if (__DEV__) console.warn('[solon] post-quick-expense eval failed', e);
            });
            cancelDailyCheckInReminder().catch(() => {});
        } catch (e) {
            // Same already-inserted case, if the client throws instead of
            // returning the error — skip the balance RPC for the same reason.
            if (isDuplicateTxnInsertError(e as { code?: string }, { sentExternalId: true })) return;
            if (isNetworkFailure(e) && await tryOfflineFallback()) return;
            Alert.alert(
                "Couldn't save expense",
                `${expenseSnapshot.merchant} (${currencySymbol}${expenseSnapshot.amount}) failed to save. Tap Quick Expense to retry.`,
            );
        }
    };

    // Double-tap guard. `loading` is only set on the offline branch and
    // handleClose is state-driven, so two same-tick taps both reached the
    // insert; the single-flight claim happens synchronously with the tap.
    const guardSave = useSingleFlight();
    const handleSave = () => guardSave(saveExpense);

    return (
        <ScreenOverlay
            visible={visible}
            animationType="slide"
            onRequestClose={handleClose}
            testID="quick-expense-overlay"
        >
            <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={handleClose} testID="quick-expense-backdrop" />

            <OverlayKeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.sheet}
            >
                <View style={styles.handle} />

                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <Zap color="#10B981" size={18} fill="#10B981" />
                            <Text style={styles.title}>Quick Expense</Text>
                        </View>
                        <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8} testID="quick-expense-close">
                            <X color="#9CA3AF" size={20} />
                        </Pressable>
                    </View>

                    {/* Screenshot-scan tip — shows once, suggests scanning a
                        whole day instead of typing entries one by one. */}
                    {scanNudge.visible && (
                        <FeatureNudgeCard
                            emoji="📸"
                            body="Logging a whole day? Screenshot your bank app and scan everything at once instead"
                            ctaLabel="Scan screenshots"
                            onPressCta={() => {
                                scanNudge.markActed();
                                handleClose();
                                router.push('/scan-expenses' as never);
                            }}
                            onDismiss={scanNudge.dismiss}
                            variant="inline-strip"
                        />
                    )}

                    {/* Amount first — it's the one thing every quick log
                        needs, and the decimal pad comes up the moment the
                        sheet opens. Name follows (tap into it; the decimal
                        pad has no return key on iOS). */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.amountRow}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                ref={amountRef}
                                style={[styles.input, styles.amountInput]}
                                placeholder="0.00"
                                placeholderTextColor="#555555"
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                            />
                        </View>
                    </View>

                    {/* Name */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Name</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Coffee, Lunch, Gym…"
                            placeholderTextColor="#555555"
                            value={merchant}
                            onChangeText={setMerchant}
                            returnKeyType="done"
                            onSubmitEditing={handleSave}
                            maxLength={60}
                        />
                        {visibleRecents.length > 0 && (
                            <ScrollView
                                horizontal
                                directionalLockEnabled
                                showsHorizontalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                                contentContainerStyle={styles.recentRow}
                            >
                                {visibleRecents.map((recent) => (
                                    <Pressable
                                        key={recent.merchant.toLowerCase()}
                                        onPress={() => pickRecentMerchant(recent)}
                                        style={styles.accountChip}
                                        accessibilityRole="button"
                                        accessibilityLabel={recent.merchant}
                                    >
                                        <Text style={styles.accountChipText} numberOfLines={1}>
                                            {recent.merchant}
                                        </Text>
                                        {formatRecentAmount(recent.amount) ? (
                                            <Text style={styles.recentAmount}>
                                                {currencySymbol}{formatRecentAmount(recent.amount)}
                                            </Text>
                                        ) : null}
                                    </Pressable>
                                ))}
                            </ScrollView>
                        )}
                    </View>

                    {/* Pay from — wallet or a linked/manual account, matching
                        the Add Transaction sheet so both surfaces can spend
                        from the right balance. Hidden when there are no
                        accounts (wallet is the only option anyway). */}
                    {bankAccounts.length > 0 && (
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Pay from</Text>
                            <ScrollView
                                horizontal
                                directionalLockEnabled
                                showsHorizontalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                                contentContainerStyle={styles.accountChipRow}
                            >
                                <Pressable
                                    onPress={() => setSelectedBankAccountId(null)}
                                    style={[styles.accountChip, selectedBankAccountId === null && styles.accountChipSelected]}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: selectedBankAccountId === null }}
                                >
                                    {selectedBankAccountId === null ? <Check size={13} color="#FFFFFF" /> : null}
                                    <Text style={[styles.accountChipText, selectedBankAccountId === null && styles.accountChipTextSelected]}>
                                        {walletLabel}
                                    </Text>
                                </Pressable>
                                {bankAccounts.map((account) => {
                                    const active = selectedBankAccountId === account.id;
                                    return (
                                        <Pressable
                                            key={account.id}
                                            onPress={() => setSelectedBankAccountId(account.id)}
                                            style={[styles.accountChip, active && styles.accountChipSelected]}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: active }}
                                        >
                                            {active ? <Check size={13} color="#FFFFFF" /> : null}
                                            <Text
                                                style={[styles.accountChipText, active && styles.accountChipTextSelected]}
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

                    {/* Category chips */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Category</Text>
                        <View style={styles.chipsWrap}>
                            {CATEGORIES.map((cat) => {
                                const active = category === cat.name;
                                return (
                                    <Pressable
                                        key={cat.name}
                                        style={[
                                            styles.chip,
                                            active && { backgroundColor: cat.color + '22', borderColor: cat.color },
                                        ]}
                                        onPress={() => {
                                            setCategoryTouched(true);
                                            setCategory(cat.name);
                                        }}
                                    >
                                        <Text style={styles.chipEmoji}>{cat.emoji}</Text>
                                        <Text style={[styles.chipText, active && { color: cat.color }]}>
                                            {cat.name}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>

                    {/* Offline notice */}
                    {!isOnline && (
                        <View style={styles.offlineNotice}>
                            <WifiOff color="#F59E0B" size={14} />
                            <Text style={styles.offlineNoticeText}>
                                You're offline — expense will sync when you reconnect
                            </Text>
                        </View>
                    )}

                    {/* Save button */}
                    <Pressable
                        style={[styles.saveBtn, loading && styles.saveBtnDisabled]}
                        onPress={handleSave}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isOnline ? 'Save Expense' : 'Save Offline'}
                            </Text>
                        )}
                    </Pressable>
                </ScrollView>
            </OverlayKeyboardAvoidingView>

        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        maxHeight: '85%',
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#666666',
        alignSelf: 'center',
        marginTop: 10,
        marginBottom: 4,
    },
    content: {
        padding: 24,
        gap: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    closeBtn: {
        padding: 4,
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginLeft: 4,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    currencyPrefix: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        paddingLeft: 16,
    },
    amountInput: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    accountChipRow: {
        gap: 8,
        paddingRight: 20,
    },
    recentRow: {
        gap: 8,
        paddingRight: 20,
        marginTop: 10,
    },
    recentAmount: {
        color: '#6B7280',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_500Medium',
    },
    accountChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        maxWidth: 220,
        backgroundColor: '#111827',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderWidth: 1,
        borderColor: '#374151',
    },
    accountChipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    accountChipText: {
        flexShrink: 1,
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    accountChipTextSelected: {
        color: '#FFFFFF',
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
    },
    chipEmoji: {
        fontSize: 14,
    },
    chipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
    },
    saveBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 4,
    },
    saveBtnDisabled: {
        opacity: 0.5,
    },
    saveBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    offlineNotice: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F59E0B15',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#F59E0B33',
    },
    offlineNoticeText: {
        flex: 1,
        fontSize: 13,
        color: '#F59E0B',
        fontFamily: 'Inter_400Regular',
    },
});
