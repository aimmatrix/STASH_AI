import { Disclosure } from './ui/Disclosure';
import { ExpenseEntry, SAVED_HOLD_MS, entryScanRow, type ExpenseInputComponent, type ExpensePicker } from './ExpenseEntry';
import { useReceiptExpense } from '../hooks/useReceiptExpense';
import { useScanAccess } from '../hooks/useScanAccess';
import { readCachedScanAllowance } from '../lib/scanAllowance';
import { suggestCategory } from '../lib/categorySuggest';
import { cacheCategory } from '../lib/merchantCategoryCache';
import { fetchRecentMerchants, formatRecentAmount, rememberRecentMerchant, type RecentMerchant } from '../lib/recentMerchants';
import { previewTypedExpense } from '../lib/siriExpense';
import BottomSheet from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Users } from 'lucide-react-native';
import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, ScrollView, StyleSheet, View, type TextInput as RNTextInput } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { FeatureNudgeCard } from './FeatureNudgeCard';
import { SiriShortcutSetupSheet } from './SiriShortcutSetupSheet';
import { surface, text } from '../constants/designTokens';
import { useAuth } from '../context/AuthContext';
import { openGlobalPaywall } from '../context/ProStatusContext';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { useFeatureNudge } from '../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../lib/featureNudges';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { advanceSubscriptionIfMatch } from '../lib/subscriptionBilling';
import { supabase } from '../lib/supabase';
import { getManualWalletBalance } from '../lib/wallet';
import { enqueue, OfflineTransaction } from '../lib/offlineQueue';
import { currencyCodeField, resolveWalletCurrency } from '../lib/walletCurrency';
import { evaluateTransactionForSolon } from '../lib/solonTrigger';
import { Analytics, markActivatedOnce } from '../lib/analytics';
import { bumpLoggingStreak } from '../lib/loggingStreak';
import { claimReferrerRewardOnce } from '../lib/referral';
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

// Where an expense goes until its name says otherwise.
const DEFAULT_CATEGORY = 'Food';

/** The category the name points to (recents → learned → keyword rules, as in Quick Expense), else the default. */
function suggestedCategory(name: string, recents: RecentMerchant[]): Promise<string> {
    return suggestCategory(name, recents)
        .then((suggestion) => suggestion?.category ?? DEFAULT_CATEGORY)
        .catch(() => DEFAULT_CATEGORY);
}

export const TransactionBottomSheet = forwardRef<BottomSheet, TransactionBottomSheetProps>(
    function TransactionBottomSheet({ onTransactionAdded, currencySymbol = '$', onAddMoney }, ref) {
        const scrollRef = useRef<ScrollView>(null);
        const amountRef = useRef<RNTextInput>(null);
        const lastSheetIndex = useRef(-1);
        const [amount, setAmount] = useState('');
        const [merchant, setMerchant] = useState('');
        const [selectedCategory, setSelectedCategory] = useState(DEFAULT_CATEGORY);
        // Set once they pick a category themselves: the name stops choosing it.
        const [categoryTouched, setCategoryTouched] = useState(false);
        const [recentMerchants, setRecentMerchants] = useState<RecentMerchant[]>([]);
        const [moreWaysExpanded, setMoreWaysExpanded] = useState(false);
        const [openPicker, setOpenPicker] = useState<ExpensePicker | null>(null);
        const [saved, setSaved] = useState(false);
        // Bumped on every open: a save whose tick outlives a dismiss + reopen
        // must not close the new session.
        const openGenRef = useRef(0);
        const receipt = useReceiptExpense({
            surface: 'log_sheet',
            onResult: ({ merchant: name, amountText }) => {
                setMerchant(name);
                setAmount(amountText);
                Keyboard.dismiss();
            },
        });
        /** Play the saved beat (button → tick) and hold it before closing. */
        const showSaved = async () => {
            const gen = openGenRef.current;
            setSaved(true);
            await new Promise((resolve) => setTimeout(resolve, SAVED_HOLD_MS));
            return gen === openGenRef.current;
        };
        const [loading, setLoading] = useState(false);
        const [siriSheetOpen, setSiriSheetOpen] = useState(false);
        const [splitWithOthers, setSplitWithOthers] = useState(false);
        const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
        const [selectedBankAccountId, setSelectedBankAccountId] = useState<string | null>(null);
        const router = useRouter();
        const insets = useSafeAreaInsets();
        const { user } = useAuth();
        const { currencyCode } = useCurrency();
        // Custom name for the manual balance ("Wallet" until the user names it).
        const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));
        const siriNudge = useFeatureNudge(NUDGE_KEYS.siriQuickExpense, {
            enabled: Platform.OS === 'ios',
            surface: 'transaction_sheet',
        });
        const { isOnline, refreshPendingCount } = useNetwork();
        // Free accounts get one screenshot scan; once it's used the scan cards
        // give way to a quiet Pro link (entryScanRow).
        const scanAccess = useScanAccess();
        const scanUserId = user?.id && user.is_anonymous !== true ? user.id : null;
        // The dashboard keeps this sheet mounted while the scanner spends (or
        // the server refunds) the free scan, so each open re-reads the
        // allowance: the cached count first, which the scanner's re-read has
        // already written, then the live one. It starts as the sheet starts to
        // rise (onAnimate), and until the live read lands the cached count wins
        // over this copy of useScanAccess.
        const [cachedFreeLeft, setCachedFreeLeft] = useState<number | null>(null);
        const scanAccessRef = useRef(scanAccess);
        scanAccessRef.current = scanAccess;
        const scanRecheckRef = useRef<{ alive: boolean } | null>(null);
        const startScanRecheck = useCallback(() => {
            if (scanRecheckRef.current || !scanUserId || scanAccessRef.current.isPro) return;
            const run = { alive: true };
            scanRecheckRef.current = run;
            void (async () => {
                const cached = await readCachedScanAllowance(scanUserId);
                if (run.alive && cached) setCachedFreeLeft(cached.remaining);
                await scanAccessRef.current.refresh();
                if (run.alive) setCachedFreeLeft(null);
            })();
        }, [scanUserId]);
        const endScanRecheck = useCallback(() => {
            if (scanRecheckRef.current) scanRecheckRef.current.alive = false;
            scanRecheckRef.current = null;
            setCachedFreeLeft(null);
        }, []);
        useEffect(() => () => {
            if (scanRecheckRef.current) scanRecheckRef.current.alive = false;
        }, []);
        const { scanLocked, scanPending } = entryScanRow(scanAccess, cachedFreeLeft);

        const loadBankAccounts = useCallback(async () => {
            if (!user?.id) {
                setBankAccounts([]);
                setSelectedBankAccountId(null);
                return;
            }
            const rows = await fetchBankAccountOptions(user.id);
            setBankAccounts(rows);
            setSelectedBankAccountId((current) => (
                current && rows.some(account => account.id === current) ? current : null
            ));
        }, [user?.id]);

        useEffect(() => {
            void loadBankAccounts();
        }, [loadBankAccounts]);

        // With the amount still empty, the name field takes the whole line:
        // "3.5k bolt", "₦3,500 bolt ride", "£4.50 Greggs" (the voice grammar,
        // so one purchase only), but only when the amount is clearly money:
        // "Forever 21" and "2 coffees" stay names. It fills both fields when
        // they leave the name.
        const typedLine = useMemo(
            () => (amount.trim() ? null : previewTypedExpense(merchant, currencyCode)),
            [amount, merchant, currencyCode],
        );
        const splitTypedLine = () => {
            if (!typedLine) return;
            setAmount(formatRecentAmount(typedLine.amount));
            setMerchant(typedLine.merchant);
        };

        // Pick the category from the name as they type, settling 250 ms after
        // typing stops. A category they pick themselves always wins.
        const suggestName = typedLine?.merchant ?? merchant;
        const suggestSeq = useRef(0);
        useEffect(() => {
            if (categoryTouched) return;
            const seq = ++suggestSeq.current;
            const timer = setTimeout(() => {
                void suggestedCategory(suggestName, recentMerchants).then((category) => {
                    if (seq === suggestSeq.current) setSelectedCategory(category);
                });
            }, 250);
            return () => clearTimeout(timer);
        }, [suggestName, recentMerchants, categoryTouched]);

        const submitTransaction = async () => {
            const line = typedLine;
            const amountValue = line ? line.amount : parseMoneyInput(amount);
            const merchantName = (line ? line.merchant : merchant).trim();
            if (isNaN(amountValue) || amountValue <= 0) {
                Alert.alert('Error', 'Please enter a valid amount');
                return;
            }

            if (!merchantName) {
                Alert.alert('Error', 'Please enter a merchant name');
                return;
            }

            if (!user) {
                Alert.alert('Error', 'User not authenticated');
                return;
            }

            setLoading(true);
            // The suggestion settles 250 ms after typing, so a quick Save asks
            // for it directly instead of filing a stale category.
            const category = categoryTouched ? selectedCategory : await suggestedCategory(merchantName, recentMerchants);
            if (line) {
                setAmount(formatRecentAmount(line.amount));
                setMerchant(line.merchant);
            }
            setSelectedCategory(category);
            // Teach the suggester and the Quick Expense chips: next time this
            // name is typed, this category wins.
            const learn = () => {
                void cacheCategory(merchantName, category).catch(() => {});
                try { setRecentMerchants(rememberRecentMerchant(user.id, merchantName, category, amountValue)); } catch { /* best effort */ }
            };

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
                        merchant: merchantName,
                        category,
                        type: 'expense',
                        created_at: new Date().toISOString(),
                        queued_at: new Date().toISOString(),
                    };
                    await enqueue(offlineTxn);
                    await refreshPendingCount();
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

                    learn();
                    // Reset form
                    const stillOpen = await showSaved();
                    setAmount('');
                    setMerchant('');
                    setSelectedCategory(DEFAULT_CATEGORY);
                    setCategoryTouched(false);
                    setSelectedBankAccountId(null);
                    setLoading(false);
                    onTransactionAdded();

                    if (stillOpen && ref && typeof ref !== 'function' && ref.current) {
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
                        merchant: merchantName,
                        category,
                        created_at: new Date().toISOString(),
                        external_id: externalId,
                        ...currencyCodeField(await resolveWalletCurrency(supabase, user.id)),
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
                        const dupHandoffMerchant = merchantName;
                        const dupHandoffAmount = amountValue;
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                        learn();
                        const stillOpen = await showSaved();
                        setAmount('');
                        setMerchant('');
                        setSelectedCategory(DEFAULT_CATEGORY);
                        setCategoryTouched(false);
                        setSelectedBankAccountId(null);
                        setSplitWithOthers(false);
                        setLoading(false);
                        onTransactionAdded();
                        if (stillOpen && ref && typeof ref !== 'function' && ref.current) {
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
                            merchant: merchantName,
                            category,
                            created_at: new Date().toISOString(),
                            queued_at: new Date().toISOString(),
                        };
                        await enqueue(offlineTxn);
                        await refreshPendingCount();
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                        learn();
                        const stillOpen = await showSaved();
                        setAmount('');
                        setMerchant('');
                        setSelectedCategory(DEFAULT_CATEGORY);
                        setCategoryTouched(false);
                        setSelectedBankAccountId(null);
                        setLoading(false);
                        Analytics.transactionLogged({ category, amount: amountValue, currency: currencySymbol });
                        markActivatedOnce('transaction_logged').catch(() => {});
                        void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                        // Logging a transaction is an activation value-moment — redeem any
                        // pending referral now so a referred friend's 14 days land in-session.
                        void claimReferrerRewardOnce();
                        onTransactionAdded();
                        if (stillOpen && ref && typeof ref !== 'function' && ref.current) {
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

                Analytics.transactionLogged({ category, amount: amountValue, currency: currencySymbol });
                markActivatedOnce('transaction_logged').catch(() => {});
                void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                void claimReferrerRewardOnce();
                // ── Round-up sweep — shared across all expense surfaces, best-effort ──
                void maybeSweepRoundup(user.id, amountValue, category);

                // Advance next_billing_date if merchant matches an existing subscription
                // Bookkeeping must not delay a saved expense or turn its success
                // into a retry prompt (which could create another expense).
                const billingUpdate = advanceSubscriptionIfMatch(user.id, merchantName).catch((error) => {
                    if (__DEV__) console.warn('[TxnSheet] subscription date update failed', error);
                });

                // Auto-add to subscriptions if category is "Subscriptions"
                if (category === 'Subscriptions') {
                    await billingUpdate;
                    if (__DEV__) console.log('[TxnSheet] Category is Subscriptions — adding to subscriptions table...');
                    try {
                        const today = new Date();
                        const added = await confirmSubscription(
                            merchantName,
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
                const handoffMerchant = merchantName;
                const handoffAmount = amountValue;
                const shouldHandoffToSplit = splitWithOthers;

                learn();
                // Reset form
                const stillOpen = await showSaved();
                setAmount('');
                setMerchant('');
                setSelectedCategory(DEFAULT_CATEGORY);
                setCategoryTouched(false);
                setSelectedBankAccountId(null);
                setSplitWithOthers(false);
                setLoading(false);

                // Notify parent to refresh
                onTransactionAdded();

                // Close bottom sheet
                if (stillOpen && ref && typeof ref !== 'function' && ref.current) {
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
                setSaved(false);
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
        const canSave = !!typedLine || (Number.isFinite(parsedAmount) && parsedAmount > 0 && !!merchant.trim());

        return (
            <>
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['92%']}
                enableDynamicSizing={false}
                accessible={false}
                enableContentPanningGesture={false}
                onAnimate={(fromIndex, toIndex) => {
                    if (fromIndex === -1 && toIndex >= 0) startScanRecheck();
                }}
                onChange={(index) => {
                    setMoreWaysExpanded(false);
                    setOpenPicker(null);
                    if (index === -1) endScanRecheck();
                    if (index >= 0 && lastSheetIndex.current === -1) {
                        setSaved(false);
                        receipt.reset();
                        openGenRef.current += 1;
                        // Already running since onAnimate; this covers an open
                        // that didn't animate.
                        startScanRecheck();
                        scrollRef.current?.scrollTo({ y: 0, animated: false });
                        if (user?.id) void fetchRecentMerchants(user.id).then(setRecentMerchants).catch(() => {});
                        // Amount first: bring the decimal pad up once the sheet has settled.
                        setTimeout(() => amountRef.current?.focus(), 350);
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

                    <ExpenseEntry
                        currencySymbol={currencySymbol}
                        amount={amount}
                        onAmountChange={setAmount}
                        merchant={merchant}
                        onMerchantChange={setMerchant}
                        onMerchantEndEditing={splitTypedLine}
                        category={selectedCategory}
                        onCategoryChange={(name) => {
                            setCategoryTouched(true);
                            setSelectedCategory(name);
                        }}
                        accounts={bankAccounts}
                        walletLabel={walletLabel}
                        selectedAccountId={selectedBankAccountId}
                        onAccountChange={setSelectedBankAccountId}
                        isOnline={isOnline}
                        loading={loading}
                        canSave={canSave}
                        onSave={handleSubmit}
                        onSpeakExpense={() => {
                            Keyboard.dismiss();
                            if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                            router.push('/voice-expense');
                        }}
                        scanLocked={scanLocked}
                        scanPending={scanPending}
                        onScanBankApp={() => {
                            if (scanLocked) {
                                // The paywall presents over this sheet, so a
                                // "not now" lands back on the draft.
                                try { Analytics.scanUpsellTapped({ surface: 'log_sheet' }); } catch { /* best-effort */ }
                                Keyboard.dismiss();
                                if (!openGlobalPaywall('scanReceipts')) {
                                    if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                                    router.push('/upgrade' as never);
                                }
                                return;
                            }
                            try { Analytics.logSheetScanTapped(); } catch { /* best-effort */ }
                            Keyboard.dismiss();
                            if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                            router.push('/scan-expenses' as never);
                        }}
                        Input={BottomSheetTextInput as unknown as ExpenseInputComponent}
                        amountRef={amountRef}
                        openPicker={openPicker}
                        onOpenPickerChange={setOpenPicker}
                        saved={saved}
                        onScanReceipt={receipt.run}
                        receiptStatus={receipt.status}
                        receiptRunId={receipt.runId}
                    >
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

                    </ExpenseEntry>

                    <Disclosure title="More options" summary={onAddMoney ? "Add money or set up reminders" : "Set up reminders"} expanded={moreWaysExpanded} onExpandedChange={setMoreWaysExpanded}>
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

                        <Pressable accessibilityRole="button" onPress={() => {
                            Keyboard.dismiss();
                            if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                            router.push('/logging-reminder' as never);
                        }}><Text style={styles.doneButtonText}>Set a daily logging reminder</Text></Pressable>

                        {/* Siri Shortcut tip — iOS only, dismissible, shows once */}
                        {siriNudge.visible && (
                            <FeatureNudgeCard
                                emoji="💡"
                                body="Say a purchase once with voice logging, or set up a short Siri phrase."
                                ctaLabel="Set up Siri Shortcut"
                                onPressCta={() => {
                                    siriNudge.markActed();
                                    setSiriSheetOpen(true);
                                }}
                                onDismiss={siriNudge.dismiss}
                                variant="inline-strip"
                            />
                        )}
                    </Disclosure>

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
        backgroundColor: surface.screen,
    },
    handleIndicator: {
        backgroundColor: 'rgba(148,163,184,0.28)',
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
        fontSize: 20,
        fontWeight: '600',
        color: text.primary,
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
