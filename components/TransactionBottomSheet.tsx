import BottomSheet from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Check, ChevronRight, ScanLine, Users, WifiOff } from 'lucide-react-native';
import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { FeatureNudgeCard } from './FeatureNudgeCard';
import { SiriShortcutSetupSheet } from './SiriShortcutSetupSheet';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useFeatureNudge } from '../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../lib/featureNudges';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { accountDisplayLabel, fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { advanceSubscriptionIfMatch } from '../lib/subscriptionBilling';
import { supabase } from '../lib/supabase';
import { getManualWalletBalance } from '../lib/wallet';
import { enqueue, OfflineTransaction } from '../lib/offlineQueue';
import { evaluateTransactionForSolon } from '../lib/solonTrigger';
import { Analytics, markActivatedOnce } from '../lib/analytics';
import { bumpLoggingStreak } from '../lib/loggingStreak';
import { redeemPendingReferral } from '../lib/referral';
import { maybeSweepRoundup } from '../lib/roundupSweep';
import { useSingleFlight } from '../lib/singleFlight';
import { isDuplicateTxnInsertError, txnExternalIdForLocalId } from '../lib/txnIdempotency';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

interface TransactionBottomSheetProps {
    onTransactionAdded: () => void;
    currencySymbol?: string;
    /** When provided, the sheet shows an Expense / Add money picker. Tapping
     *  "Add money" closes the sheet and calls this (the dashboard opens AddCashModal). */
    onAddMoney?: () => void;
}

// Account option shape + labels + fetch live in lib/accountOptions.ts,
// shared with QuickExpenseModal and the screenshot scanner.

export const TransactionBottomSheet = forwardRef<BottomSheet, TransactionBottomSheetProps>(
    function TransactionBottomSheet({ onTransactionAdded, currencySymbol = '$', onAddMoney }, ref) {
        const scrollRef = useRef<ScrollView>(null);
        const lastSheetIndex = useRef(-1);
        const [amount, setAmount] = useState('');
        const [merchant, setMerchant] = useState('');
        const [selectedCategory, setSelectedCategory] = useState('Food');
        const [categoriesExpanded, setCategoriesExpanded] = useState(false);
        const [loading, setLoading] = useState(false);
        const [siriSheetOpen, setSiriSheetOpen] = useState(false);
        const [splitWithOthers, setSplitWithOthers] = useState(false);
        const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
        const [accountsLoading, setAccountsLoading] = useState(false);
        const [selectedBankAccountId, setSelectedBankAccountId] = useState<string | null>(null);
        const router = useRouter();
        const insets = useSafeAreaInsets();
        const { user } = useAuth();
        // Custom name for the manual balance ("Wallet" until the user names it).
        const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));
        const siriNudge = useFeatureNudge(NUDGE_KEYS.siriQuickExpense, {
            enabled: Platform.OS === 'ios',
            surface: 'transaction_sheet',
        });
        const scanNudge = useFeatureNudge(NUDGE_KEYS.scanScreenshots, {
            surface: 'transaction_sheet',
        });
        const { isOnline, refreshPendingCount } = useNetwork();

        const loadBankAccounts = useCallback(async () => {
            if (!user?.id) {
                setBankAccounts([]);
                setSelectedBankAccountId(null);
                setAccountsLoading(false);
                return;
            }

            setAccountsLoading(true);
            const rows = await fetchBankAccountOptions(user.id);
            setBankAccounts(rows);
            setSelectedBankAccountId((current) => (
                current && rows.some(account => account.id === current) ? current : null
            ));
            setAccountsLoading(false);
        }, [user?.id]);

        useEffect(() => {
            void loadBankAccounts();
        }, [loadBankAccounts]);

        const submitTransaction = async () => {
            const amountValue = parseMoneyInput(amount);
            if (isNaN(amountValue) || amountValue <= 0) {
                Alert.alert('Error', 'Please enter a valid amount');
                return;
            }

            if (!merchant.trim()) {
                Alert.alert('Error', 'Please enter a merchant name');
                return;
            }

            if (!user) {
                Alert.alert('Error', 'User not authenticated');
                return;
            }

            setLoading(true);

            // ONE idempotency key per submit attempt, minted before the first
            // network call and reused by the offline-queue fallback (localId
            // === opId, so the flush re-sends this same external_id).
            const opId = uuidv4();
            const externalId = txnExternalIdForLocalId(opId);

            try {
                const selectedAccountId = selectedBankAccountId;
                const amountMinor = Math.round(amountValue * 100);

                // ── Offline path: queue locally ──────────────────────────
                if (!isOnline) {
                    if (selectedAccountId) {
                        Alert.alert(
                            'Account unavailable offline',
                            'Choose Wallet to save offline, or reconnect before logging this expense to a card.',
                        );
                        setLoading(false);
                        return;
                    }

                    const offlineTxn: OfflineTransaction = {
                        localId: opId,
                        user_id: user.id,
                        amount: -amountValue,
                        merchant: merchant.trim(),
                        category: selectedCategory,
                        type: 'expense',
                        created_at: new Date().toISOString(),
                        queued_at: new Date().toISOString(),
                    };
                    await enqueue(offlineTxn);
                    await refreshPendingCount();
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

                    // Reset form
                    setAmount('');
                    setMerchant('');
                    setSelectedCategory('Food');
                    setSelectedBankAccountId(null);
                    setLoading(false);

                    onTransactionAdded();

                    if (ref && typeof ref !== 'function' && ref.current) {
                        ref.current.close();
                    }
                    return;
                }

                // Online writes still revalidate the session. Offline writes are
                // scoped to the current user and validated again by queue sync.
                const { data: { user: currentUser } } = await supabase.auth.getUser();
                if (!currentUser || currentUser.id !== user.id) {
                    Alert.alert('Session Error', 'Your session has changed. Please try again.');
                    setLoading(false);
                    return;
                }

                // ── Online path ──────────────────────────────────────────
                let currentBalance = 0;
                if (!selectedAccountId) {
                    // Fetch balance first and check affordability before inserting.
                    // Use the canonical wallet helper (handles null vs 0 correctly).
                    currentBalance = await getManualWalletBalance(user.id);

                    if (amountValue > currentBalance) {
                        // Tracked wallet balance is below this expense. Don't
                        // block — most users haven't manually topped up the
                        // wallet but still paid for the thing in real life.
                        // Confirm so they can choose to log it anyway.
                        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                        const shortfall = amountValue - currentBalance;
                        const proceed = await new Promise<boolean>((resolve) => {
                            Alert.alert(
                                'Over your tracked balance',
                                `Your tracked wallet balance is ${currencySymbol}${currentBalance.toFixed(2)} — this expense is ${currencySymbol}${shortfall.toFixed(2)} over.\n\nLog it anyway? You can top up your wallet later from the dashboard.`,
                                [
                                    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
                                    { text: 'Log it', style: 'default', onPress: () => resolve(true) },
                                ],
                            );
                        });
                        if (!proceed) {
                            setLoading(false);
                            return;
                        }
                    }
                }

                let insertResult: { data?: { id: string } | null; error: any } | null = null;
                try {
                    const transactionPayload = {
                        user_id: user.id,
                        amount: -amountValue, // Negative for spending
                        merchant: merchant.trim(),
                        category: selectedCategory,
                        created_at: new Date().toISOString(),
                        external_id: externalId,
                        ...(selectedAccountId ? { bank_account_id: selectedAccountId } : {}),
                    };

                    insertResult = await supabase
                        .from('transactions')
                        .insert(transactionPayload)
                        .select('id')
                        .single();
                } catch (netErr: any) {
                    // FIX (BUG-26-2): NetworkContext.isOnline is debounced 3.5s.
                    // If the user hits "Add" within that window while actually
                    // offline, the insert throws a network error here. Fall
                    // back to the offline queue instead of showing "Something
                    // went wrong" — the save is still valid, just deferred.
                    console.warn('[TxnSheet] Online insert threw, falling back to offline queue:', netErr?.message ?? netErr);
                    insertResult = { error: { code: 'NETWORK', message: netErr?.message ?? 'Network error' } };
                }

                const err = insertResult?.error;
                if (err) {
                    // 23505 on the dedup index = a previous attempt of THIS
                    // submit already inserted the row (lost response). Finish
                    // as if it just saved, but SKIP the balance RPC below —
                    // the attempt that inserted owns it, so re-running it
                    // would move the account/wallet twice.
                    if (isDuplicateTxnInsertError(err, { sentExternalId: true })) {
                        // Capture the split intent BEFORE the reset wipes it —
                        // the user explicitly ticked it, and dropping the
                        // handoff on this path would lose that intent (F5).
                        const dupHandoffToSplit = splitWithOthers;
                        const dupHandoffMerchant = merchant.trim();
                        const dupHandoffAmount = amountValue;
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                        setAmount('');
                        setMerchant('');
                        setSelectedCategory('Food');
                        setSelectedBankAccountId(null);
                        setSplitWithOthers(false);
                        setLoading(false);
                        onTransactionAdded();
                        if (ref && typeof ref !== 'function' && ref.current) {
                            ref.current.close();
                        }
                        if (dupHandoffToSplit) {
                            router.push({
                                pathname: '/split-bill/create',
                                params: {
                                    merchant: dupHandoffMerchant,
                                    amount: dupHandoffAmount.toFixed(2),
                                },
                            } as never);
                        }
                        return;
                    }

                    const isNetworkError =
                        err.code === 'NETWORK' ||
                        String(err.message ?? '').toLowerCase().includes('network') ||
                        String(err.message ?? '').toLowerCase().includes('failed to fetch');

                    if (isNetworkError) {
                        if (selectedAccountId) {
                            Alert.alert(
                                'Account unavailable offline',
                                'Reconnect before logging this expense to a card, or choose Wallet and save offline.',
                            );
                            setLoading(false);
                            return;
                        }

                        // Offline save fallback
                        const offlineTxn: OfflineTransaction = {
                            localId: opId,
                            user_id: user.id,
                            amount: -amountValue,
                            merchant: merchant.trim(),
                            category: selectedCategory,
                            created_at: new Date().toISOString(),
                            queued_at: new Date().toISOString(),
                        };
                        await enqueue(offlineTxn);
                        await refreshPendingCount();
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                        setAmount('');
                        setMerchant('');
                        setSelectedCategory('Food');
                        setSelectedBankAccountId(null);
                        setLoading(false);
                        Analytics.transactionLogged({ category: selectedCategory, amount: amountValue, currency: currencySymbol });
                        markActivatedOnce('transaction_logged').catch(() => {});
                        void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                        // Logging a transaction is an activation value-moment — redeem any
                        // pending referral now so a referred friend's 14 days land in-session.
                        void redeemPendingReferral({ force: true });
                        onTransactionAdded();
                        if (ref && typeof ref !== 'function' && ref.current) {
                            ref.current.close();
                        }
                        return;
                    }

                    Alert.alert('Something went wrong', 'We couldn\'t save this transaction. Please try again.');
                    setLoading(false);
                    return;
                }

                if (selectedAccountId) {
                    const { error: accountError } = await supabase.rpc('apply_transaction_to_account', {
                        p_account_id: selectedAccountId,
                        p_amount_minor: amountMinor,
                    });

                    if (accountError) {
                        if (insertResult?.data?.id) {
                            await supabase
                                .from('transactions')
                                .delete()
                                .eq('id', insertResult.data.id)
                                .eq('user_id', user.id);
                        }
                        Alert.alert('Could not update account', accountError.message);
                        setLoading(false);
                        return;
                    }
                } else {
                    // Auto-deduct from manual_wallet_balance (and legacy wallet_balance)
                    // via the row-locked adjust_wallet_balance RPC (single atomic
                    // UPDATE) rather than a stale read-then-write — a concurrent
                    // round-up sweep, second device, or goal contribution between
                    // the read and write would otherwise be lost. Roll the insert
                    // back on failure so activity and balance never disagree.
                    const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                        p_user_id: user.id,
                        p_delta: -amountValue,
                    });
                    if (walletError) {
                        if (insertResult?.data?.id) {
                            await supabase
                                .from('transactions')
                                .delete()
                                .eq('id', insertResult.data.id)
                                .eq('user_id', user.id);
                        }
                        Alert.alert('Could not update balance', walletError.message);
                        setLoading(false);
                        return;
                    }
                }

                Analytics.transactionLogged({ category: selectedCategory, amount: amountValue, currency: currencySymbol });
                markActivatedOnce('transaction_logged').catch(() => {});
                void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                void redeemPendingReferral({ force: true });
                // ── Round-up sweep — shared across all expense surfaces, best-effort ──
                void maybeSweepRoundup(user.id, amountValue, selectedCategory);

                // Advance next_billing_date if merchant matches an existing subscription
                // Bookkeeping must not delay a saved expense or turn its success
                // into a retry prompt (which could create another expense).
                const billingUpdate = advanceSubscriptionIfMatch(user.id, merchant.trim()).catch((error) => {
                    if (__DEV__) console.warn('[TxnSheet] subscription date update failed', error);
                });

                // Auto-add to subscriptions if category is "Subscriptions"
                if (selectedCategory === 'Subscriptions') {
                    await billingUpdate;
                    if (__DEV__) console.log('[TxnSheet] Category is Subscriptions — adding to subscriptions table...');
                    try {
                        const today = new Date();
                        const added = await confirmSubscription(
                            merchant.trim(),
                            amountValue,
                            'Subscriptions',
                            today.getDate(),
                            'monthly',
                            undefined,
                            undefined,
                            undefined,
                            selectedAccountId,
                        );
                        if (__DEV__) console.log('[TxnSheet] confirmSubscription result:', added);
                    } catch (subErr) {
                        console.error('[TxnSheet] Failed to auto-add subscription:', subErr);
                        Alert.alert('Note', 'Transaction saved but we couldn\'t auto-detect it as a subscription. You can add it manually in the Subscriptions tab.');
                    }
                }

                // Solon impulse-guard: evaluate the new transaction asynchronously.
                // Any flag fires its own push notification + lands in
                // solon_flags so the dashboard SolonFlagsCard surfaces it.
                if (insertResult?.data?.id) {
                    evaluateTransactionForSolon(insertResult.data.id).catch((e) => {
                        if (__DEV__) console.warn('[solon] post-txn-sheet eval failed', e);
                    });
                }

                // Success Haptic
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

                // Capture pre-reset values for the optional split-bill handoff.
                const handoffMerchant = merchant.trim();
                const handoffAmount = amountValue;
                const shouldHandoffToSplit = splitWithOthers;

                // Reset form
                setAmount('');
                setMerchant('');
                setSelectedCategory('Food');
                setSelectedBankAccountId(null);
                setSplitWithOthers(false);
                setLoading(false);

                // Notify parent to refresh
                onTransactionAdded();

                // Close bottom sheet
                if (ref && typeof ref !== 'function' && ref.current) {
                    ref.current.close();
                }

                // If the user opted to split this expense, hand off to the
                // split-bill create flow with the merchant + amount prefilled.
                if (shouldHandoffToSplit) {
                    router.push({
                        pathname: '/split-bill/create',
                        params: {
                            merchant: handoffMerchant,
                            amount: handoffAmount.toFixed(2),
                        },
                    } as never);
                }
            } catch (err) {
                // Surface the real error so users + Sentry can act on it.
                // Previously this was a bare `catch {}` that swallowed
                // everything, which is what users hit when something
                // downstream of the insert (subscription detect, Solon eval,
                // wallet update) threw — they'd see "An unexpected error
                // occurred" with no clue what went wrong.
                console.error('[TxnSheet] log expense failed:', err);
                const msg = err instanceof Error ? err.message : String(err || '');
                Alert.alert(
                    'Could not log expense',
                    msg
                        ? `${msg}\n\nIf this keeps happening, please pull to refresh the dashboard or restart the app.`
                        : 'Something went wrong. Pull to refresh the dashboard or restart the app and try again.',
                );
                setLoading(false);
            }
        };

        // Claim synchronously: React may not disable the button before a
        // second tap lands, even with immediate loading feedback.
        const guardSubmit = useSingleFlight();
        const handleSubmit = () => guardSubmit(submitTransaction);

        const parsedAmount = parseMoneyInput(amount);
        const canSave = Number.isFinite(parsedAmount) && parsedAmount > 0 && !!merchant.trim();

        return (
            <>
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['92%']}
                enableDynamicSizing={false}
                accessible={false}
                enableContentPanningGesture={false}
                onChange={(index) => {
                    setCategoriesExpanded(false);
                    if (index >= 0 && lastSheetIndex.current === -1) {
                        scrollRef.current?.scrollTo({ y: 0, animated: false });
                    }
                    lastSheetIndex.current = index;
                }}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <ScrollView
                    ref={scrollRef}
                    style={styles.scrollContent}
                    contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Header with Done button */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Log expense</Text>
                        <Pressable onPress={() => { Keyboard.dismiss(); if (ref && typeof ref !== 'function' && ref.current) ref.current.close(); }} style={styles.doneButton}>
                            <Text style={styles.doneButtonText}>Close</Text>
                        </Pressable>
                    </View>

                    {/* Expense / Add money picker — money OUT (this form) vs money IN.
                        Tapping "Add money" hands off to the Add Cash flow (income →
                        wallet/bank), so "+" isn't expense-only. */}
                    {onAddMoney ? (
                        <View style={styles.modeSegment}>
                            <View style={[styles.modeSegmentBtn, styles.modeSegmentBtnActive]}>
                                <Text style={[styles.modeSegmentText, styles.modeSegmentTextActive]}>Expense</Text>
                            </View>
                            <Pressable
                                style={styles.modeSegmentBtn}
                                onPress={() => {
                                    Haptics.selectionAsync().catch(() => {});
                                    Keyboard.dismiss();
                                    if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                                    onAddMoney();
                                }}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel="Add money to your account instead of logging an expense"
                            >
                                <Text style={styles.modeSegmentText}>Add money</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    {/* Keep scanning visible before any manual fields. */}
                    <Pressable
                        style={styles.scanCta}
                        onPress={() => {
                            try { scanNudge.markActed(); Analytics.logSheetScanTapped(); } catch { /* best-effort */ }
                            Keyboard.dismiss();
                            if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                            router.push('/scan-expenses' as never);
                        }}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Scan a receipt or transaction screenshot instead of typing"
                    >
                        <View style={styles.scanCtaIcon}>
                            <ScanLine size={24} color="#10B981" strokeWidth={2.2} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.scanCtaTitle}>Scan instead</Text>
                            <Text style={styles.scanCtaBody}>Receipt or screenshot. Review, then save.</Text>
                        </View>
                        <ChevronRight size={20} color="#10B981" />
                    </Pressable>

                    {/* Amount Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                accessibilityLabel="Expense amount"
                                placeholderTextColor="#666666"
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                            />
                        </View>
                    </View>

                    {/* Merchant Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Where or what?</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            placeholder="e.g., Tesco or lunch"
                            accessibilityLabel="Expense name"
                            placeholderTextColor="#666666"
                            value={merchant}
                            onChangeText={setMerchant}
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                        />
                    </View>

                    {/* Category Selector */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Category</Text>
                        <Pressable
                            style={styles.categoryChip}
                            accessibilityRole="button"
                            accessibilityLabel={`Category: ${selectedCategory}. Change category`}
                            accessibilityState={{ expanded: categoriesExpanded }}
                            onPress={() => setCategoriesExpanded(value => !value)}
                        >
                            <Text style={styles.categoryChipText}>{CATEGORIES.find(cat => cat.name === selectedCategory)?.emoji} {selectedCategory} · {categoriesExpanded ? 'Close' : 'Change'}</Text>
                        </Pressable>
                        {categoriesExpanded && <View style={styles.categoryGrid}>
                            {CATEGORIES.map((cat) => (
                                <Pressable
                                    key={cat.name}
                                    style={[
                                        styles.categoryChip,
                                        selectedCategory === cat.name && styles.categoryChipSelected,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: selectedCategory === cat.name }}
                                    onPress={() => { setSelectedCategory(cat.name); setCategoriesExpanded(false); }}
                                >
                                    <Text
                                        style={[
                                            styles.categoryChipText,
                                            selectedCategory === cat.name && styles.categoryChipTextSelected,
                                        ]}
                                    >
                                        {cat.emoji} {cat.name}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>}
                    </View>

                    {/* Account Selector */}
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
                                style={[
                                    styles.accountChip,
                                    selectedBankAccountId === null && styles.accountChipSelected,
                                ]}
                                accessibilityRole="button"
                                accessibilityState={{ selected: selectedBankAccountId === null }}
                            >
                                {selectedBankAccountId === null ? <Check size={13} color="#FFFFFF" /> : null}
                                <Text
                                    style={[
                                        styles.accountChipText,
                                        selectedBankAccountId === null && styles.accountChipTextSelected,
                                    ]}
                                >
                                    {walletLabel}
                                </Text>
                            </Pressable>
                            {bankAccounts.map(account => {
                                const active = selectedBankAccountId === account.id;
                                return (
                                    <Pressable
                                        key={account.id}
                                        onPress={() => setSelectedBankAccountId(account.id)}
                                        style={[
                                            styles.accountChip,
                                            active && styles.accountChipSelected,
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                    >
                                        {active ? <Check size={13} color="#FFFFFF" /> : null}
                                        <Text
                                            style={[
                                                styles.accountChipText,
                                                active && styles.accountChipTextSelected,
                                            ]}
                                            numberOfLines={1}
                                        >
                                            {accountDisplayLabel(account)}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                        {accountsLoading ? (
                            <Text style={styles.accountHint}>Loading accounts...</Text>
                        ) : null}
                    </View>

                    {/* Offline notice */}
                    {!isOnline && (
                        <View style={styles.offlineNotice}>
                            <WifiOff color="#F59E0B" size={14} />
                            <Text style={styles.offlineNoticeText}>
                                You're offline — transaction will sync when you reconnect
                            </Text>
                        </View>
                    )}

                    {/* Split-with-others toggle. When on, we save the expense
                        then hand off to /split-bill/create with merchant +
                        amount prefilled so the user lands on a started form. */}
                    {isOnline ? (
                        <Pressable
                            onPress={() => setSplitWithOthers((v) => !v)}
                            style={[styles.splitToggle, splitWithOthers && styles.splitToggleActive]}
                            accessibilityRole="switch"
                            accessibilityState={{ checked: splitWithOthers }}
                            accessibilityLabel="Split this expense with others"
                        >
                            <Users size={16} color={splitWithOthers ? '#10B981' : '#9CA3AF'} />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.splitToggleTitle, splitWithOthers && styles.splitToggleTitleActive]}>
                                    Split this with others
                                </Text>
                                {splitWithOthers && <Text style={styles.splitToggleHint}>
                                    After saving we'll open the split-bill flow with this amount prefilled.
                                </Text>}
                            </View>
                        </Pressable>
                    ) : null}

                    <View style={styles.footer}>
                        <Pressable
                            style={[styles.button, (loading || !canSave) && styles.buttonDisabled]}
                            onPress={handleSubmit}
                            disabled={loading || !canSave}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: loading || !canSave, busy: loading }}
                            accessibilityLabel={isOnline ? 'Save expense' : 'Save expense offline'}
                        >
                            {loading ? <ActivityIndicator color="#000000" /> : (
                                <Text style={styles.buttonText}>{isOnline ? 'Save expense' : 'Save offline'}</Text>
                            )}
                        </Pressable>
                    </View>

                    <Pressable accessibilityRole="button" onPress={() => {
                        Keyboard.dismiss();
                        if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                        router.push('/logging-reminder' as never);
                    }}><Text style={styles.doneButtonText}>Set a daily logging reminder</Text></Pressable>

                    {/* Siri Shortcut tip — iOS only, dismissible, shows once */}
                    {siriNudge.visible && (
                        <FeatureNudgeCard
                            emoji="💡"
                            body="Say 'Hey Siri, log expense' from anywhere — set it up in 30 seconds"
                            ctaLabel="Set up Siri Shortcut"
                            onPressCta={() => {
                                siriNudge.markActed();
                                setSiriSheetOpen(true);
                            }}
                            onDismiss={siriNudge.dismiss}
                            variant="inline-strip"
                        />
                    )}

                </ScrollView>
            </BottomSheet>
            <SiriShortcutSetupSheet
                visible={siriSheetOpen}
                onClose={() => setSiriSheetOpen(false)}
                initialShortcut="expense"
            />
            </>
        );
    }
);

TransactionBottomSheet.displayName = 'TransactionBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    scrollContent: {
        flex: 1,
    },
    content: {
        padding: 20,
        gap: 16,
        paddingBottom: 24,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    doneButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    doneButtonText: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    modeSegment: {
        flexDirection: 'row',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        padding: 4,
        gap: 4,
    },
    modeSegmentBtn: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 9,
    },
    modeSegmentBtnActive: {
        backgroundColor: '#10B981',
    },
    modeSegmentText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    modeSegmentTextActive: {
        color: '#000000',
    },
    scanCta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.65)',
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    scanCtaIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    scanCtaTitle: {
        fontSize: 17,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
        marginBottom: 2,
    },
    scanCtaBody: {
        fontSize: 12,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    accountChipRow: {
        gap: 8,
        paddingRight: 20,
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
    accountHint: {
        color: '#9CA3AF',
        fontSize: 11,
        marginLeft: 4,
        fontFamily: 'Inter_400Regular',
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    prefix: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    categoryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    categoryChip: {
        backgroundColor: '#111827',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#222222',
    },
    categoryChipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    categoryChipText: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    categoryChipTextSelected: {
        color: '#000000',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    footer: {
        backgroundColor: '#1F2937',
        marginTop: 8,
        paddingBottom: 12,
    },
    buttonDisabled: {
        opacity: 0.5,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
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
    splitToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    splitToggleActive: {
        borderColor: '#10B981',
        backgroundColor: '#0D2B23',
    },
    splitToggleTitle: {
        color: '#E5E7EB',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    splitToggleTitleActive: { color: '#10B981' },
    splitToggleHint: {
        color: '#9CA3AF',
        fontSize: 11,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
});
