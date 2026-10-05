import { ExpenseEntry, SAVED_HOLD_MS, entryScanRow, type ExpenseDay } from './ExpenseEntry';
import { useReceiptExpense } from '../hooks/useReceiptExpense';
import { useScanAccess } from '../hooks/useScanAccess';
import { readCachedScanAllowance } from '../lib/scanAllowance';
import { useProUpsellSheet } from './ProUpsellSheet';
// components/QuickExpenseModal.tsx
//
// The one expense form (launch review 2026-09-27, 5.2). Home's "Add expense",
// the plan card's "Add a spend" and the weekly recap open it too, through
// lib/quickExpenseEvents, so there is one form with one behaviour: the amount
// is all Save needs, it closes on Save and commits in the background (the
// root ExpenseLoggedToast confirms it and offers Undo), and it works offline.
//
// Root-mounted in app/_layout.tsx (inside BiometricVault) rather than on a
// screen, because most of its entry points come from OUTSIDE the app: a
// cold-start `quick_expense` notification tap (getLastNotificationResponseAsync),
// the warm notification listener, a shake, and the Siri/widget
// `stashai://quick-expense` deep link.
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
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { toAccountMinor } from '../constants/Currencies';
import { border, surface, text } from '../constants/designTokens';
import { isKnownCategory, suggestCategory } from '../lib/categorySuggest';
import { takeQuickExpensePrefill } from '../lib/quickExpensePrefill';
import { takeQuickExpenseOpenOptions } from '../lib/quickExpenseEvents';
import { emitExpenseLogged } from '../lib/expenseLoggedEvents';
import { cancelTodaysLoggingReminder } from '../lib/loggingReminder';
import { previewTypedExpense } from '../lib/siriExpense';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { advanceSubscriptionIfMatch } from '../lib/subscriptionBilling';
import { unnamedSpendMerchant } from '../lib/unnamedSpend';
import { cacheCategory } from '../lib/merchantCategoryCache';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { supabase } from '../lib/supabase';
import { cancelDailyCheckInReminder } from '../lib/notificationService';
import { enqueue, OfflineTransaction } from '../lib/offlineQueue';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { currencyCodeField, resolveWalletCurrency } from '../lib/walletCurrency';
import { evaluateTransactionForSolon } from '../lib/solonTrigger';
import { invalidate, buildKey } from '../lib/cache/persistentCache';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { Analytics, markActivatedOnce, type LogSheetEntry } from '../lib/analytics';
import { bumpLoggingStreak } from '../lib/loggingStreak';
import { noteExpenseLoggedForReview } from '../lib/reviewMoments';
import { claimReferrerRewardOnce } from '../lib/referral';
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
    /** The open request. The form resets each time this turns true. */
    visible: boolean;
    onClose: () => void;
    /**
     * Hide the sheet without closing it (the biometric vault re-locked while
     * it was open). The typed draft survives; it shows again when this clears.
     */
    suspended?: boolean;
}

/** What the background commit needs, captured when Save is tapped. */
interface OnlineExpense {
    /** The row's merchant: the typed name, or the category's name when unnamed. */
    merchant: string;
    /** The amount as the user saw it, for the retry alerts. */
    amount: string;
    category: string;
    bankAccountId: string | null;
    /** That account's own currency: its balance_minor scale (OMR is x1000, not x100). */
    bankAccountCurrency: string | null;
    /** ISO timestamp the row is filed at (yesterday, same time, when backdated). */
    createdAt: string;
    named: boolean;
    backdated: boolean;
    entry: LogSheetEntry;
    /** "Split this with others" was on: open the split once the expense is safe. */
    splitAfterSave: boolean;
}

// Where an expense goes until its name says otherwise.
const DEFAULT_CATEGORY = 'Food';
const DAY_MS = 24 * 60 * 60 * 1000;

/** The category the name points to (recents → learned → keyword rules), else the default. */
function suggestedCategory(name: string, recents: RecentMerchant[]): Promise<string> {
    return suggestCategory(name, recents)
        .then((suggestion) => suggestion?.category ?? DEFAULT_CATEGORY)
        .catch(() => DEFAULT_CATEGORY);
}

export function QuickExpenseModal({ visible, onClose, suspended = false }: QuickExpenseModalProps) {
    const shown = visible && !suspended;
    const { user } = useAuth();
    // Custom name for the manual balance ("Wallet" until the user names it).
    const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));
    const { currencySymbol, currencyCode } = useCurrency();
    const { isOnline, refreshPendingCount } = useNetwork();
    const router = useRouter();
    // Free accounts get one screenshot scan; once it's used the scan cards give
    // way to a quiet Pro link (entryScanRow).
    const scanAccess = useScanAccess();
    const scanUserId = user?.id && user.is_anonymous !== true ? user.id : null;
    // This overlay stays mounted all session while the scanner spends (or the
    // server refunds) the free scan, so each open re-reads the allowance: the
    // cached count first, which the scanner's re-read has already written,
    // then the live one. Until the live read lands the cached count wins over
    // this copy of useScanAccess, so a spent scan never shows as a card here.
    const [cachedFreeLeft, setCachedFreeLeft] = useState<number | null>(null);
    const scanAccessRef = useRef(scanAccess);
    scanAccessRef.current = scanAccess;
    useEffect(() => {
        if (!visible || !scanUserId || scanAccessRef.current.isPro) return;
        let alive = true;
        void (async () => {
            const cached = await readCachedScanAllowance(scanUserId);
            if (alive && cached) setCachedFreeLeft(cached.remaining);
            await scanAccessRef.current.refresh();
            if (alive) setCachedFreeLeft(null);
        })();
        return () => {
            alive = false;
            setCachedFreeLeft(null);
        };
    }, [visible, scanUserId]);
    const { scanLocked, scanPending } = entryScanRow(scanAccess, cachedFreeLeft);

    const [merchant, setMerchant] = useState('');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState(DEFAULT_CATEGORY);
    const [loading, setLoading] = useState(false);
    const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
    const [selectedBankAccountId, setSelectedBankAccountId] = useState<string | null>(null);
    const [recentMerchants, setRecentMerchants] = useState<RecentMerchant[]>([]);
    // Once the user taps a category themselves, stop auto-suggesting one.
    const [categoryTouched, setCategoryTouched] = useState(false);
    // The Save button holds a tick for SAVED_HOLD_MS before the sheet closes.
    const [saved, setSaved] = useState(false);
    // Which day it happened: yesterday's spending can be caught up by hand.
    const [day, setDay] = useState<ExpenseDay>('today');
    const [splitWithOthers, setSplitWithOthers] = useState(false);
    // Where this open came from, and Home's "Add money" switch (taken once per open).
    const entryRef = useRef<LogSheetEntry>('unknown');
    const onAddMoneyRef = useRef<(() => void) | null>(null);
    const [hasAddMoney, setHasAddMoney] = useState(false);
    const proSheet = useProUpsellSheet();
    const receipt = useReceiptExpense({
        surface: 'quick_expense',
        onResult: ({ merchant: name, amountText }) => {
            setMerchant(name);
            setAmount(amountText);
            Keyboard.dismiss();
        },
        // Already in the type-it-in form, so the sheet's link just closes it.
        onProRequired: () => proSheet.open('receiptExpense'),
    });
    // Read through a ref so the reset-on-open effect keys on `visible` alone.
    const resetReceiptRef = useRef(receipt.reset);
    resetReceiptRef.current = receipt.reset;
    const closeProSheetRef = useRef(proSheet.close);
    closeProSheetRef.current = proSheet.close;

    const amountRef = useRef<TextInput>(null);
    // True when this open arrived fully prefilled (amount AND name), so the
    // amount pad stays down and Save is in reach, like a recent chip tap.
    const prefilledRef = useRef(false);

    // Reset the form whenever the sheet opens; the amount pad comes up right away.
    // A caller that knows what's being logged (the AI Whisper's "Log a spend")
    // leaves a one-shot prefill (lib/quickExpensePrefill.ts), taken here.
    useEffect(() => {
        if (visible) {
            // This modal stays mounted between opens; a Pro sheet left up last
            // time must not greet the next one.
            closeProSheetRef.current();
            setMerchant('');
            setAmount('');
            setCategory(DEFAULT_CATEGORY);
            setSelectedBankAccountId(null);
            setCategoryTouched(false);
            setLoading(false);
            setSaved(false);
            setDay('today');
            setSplitWithOthers(false);
            resetReceiptRef.current();

            const options = takeQuickExpenseOpenOptions();
            entryRef.current = options.entry ?? 'unknown';
            onAddMoneyRef.current = options.onAddMoney ?? null;
            setHasAddMoney(!!options.onAddMoney);
            try { Analytics.logSheetOpened({ entry: entryRef.current }); } catch { /* best-effort */ }

            const prefill = takeQuickExpensePrefill();
            const prefillName = typeof prefill?.description === 'string' ? prefill.description.trim() : '';
            const prefillAmount = formatRecentAmount(Number(prefill?.amount));
            if (prefillName) setMerchant(prefillName);
            if (prefillAmount) setAmount(prefillAmount);
            // A named category is a choice already made: the name-based
            // suggestion must not replace it.
            const prefillCategory = prefill?.category;
            if (isKnownCategory(prefillCategory)) {
                setCategory(prefillCategory);
                setCategoryTouched(true);
            }
            // The morning-after check-in for a planned day: it happened yesterday.
            if (prefill?.yesterday === true) setDay('yesterday');
            prefilledRef.current = !!prefillName && !!prefillAmount;
        }
    }, [visible]);

    useEffect(() => {
        // Keyed on `shown`: the pad comes up again when a vault unlock
        // un-suspends the sheet, unless this open arrived prefilled.
        if (!shown || prefilledRef.current) return;
        // Give the overlay animation time to finish before focusing.
        const timer = setTimeout(() => amountRef.current?.focus(), 350);
        return () => clearTimeout(timer);
    }, [shown]);

    // Same "Pay from" options as the Add Transaction sheet — Quick Expense
    // used to silently spend from the wallet only, which made the two
    // logging surfaces behave differently for multi-account users.
    const loadBankAccounts = useCallback(async () => {
        if (!user?.id) {
            setBankAccounts([]);
            return;
        }
        setBankAccounts(await fetchBankAccountOptions(user.id, { manualOnly: true }));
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

    // With the amount still empty, the name field takes the whole line:
    // "3.5k bolt", "₦3,500 bolt ride", "£4.50 Greggs" (the voice grammar, so one
    // purchase only), but only when the amount is clearly money: "Forever 21"
    // and "2 coffees" stay names. Leaving the field splits it into both.
    const typedLine = useMemo(
        () => (amount.trim() ? null : previewTypedExpense(merchant, currencyCode)),
        [amount, merchant, currencyCode],
    );
    const splitTypedLine = () => {
        if (!typedLine) return;
        setAmount(formatRecentAmount(typedLine.amount));
        setMerchant(typedLine.merchant);
    };
    const suggestName = typedLine?.merchant ?? merchant;

    // Auto-pick a category from the typed name (recent history → what they
    // chose for it before → keyword rules), debounced so it settles after
    // typing stops. Stops the moment the user picks a category themselves.
    // A name that no longer points anywhere goes back to the default rather
    // than keeping a stale guess ("Glo" → Bills must not survive into
    // "Glory's Kitchen").
    const suggestSeq = useRef(0);
    useEffect(() => {
        if (!visible || categoryTouched) return;
        const seq = ++suggestSeq.current;
        const timer = setTimeout(() => {
            suggestCategory(suggestName, recentMerchants).catch(() => null).then((suggestion) => {
                if (seq !== suggestSeq.current) return;
                if (!suggestion) {
                    setCategory(DEFAULT_CATEGORY);
                    return;
                }
                setCategory((current) => {
                    if (current !== suggestion.category) {
                        Analytics.quickExpenseCategorySuggested({ source: suggestion.source });
                    }
                    return suggestion.category;
                });
            });
        }, 250);
        return () => clearTimeout(timer);
    }, [suggestName, recentMerchants, visible, categoryTouched]);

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
    /** Play the saved beat (button → tick) and hold it before closing. */
    const showSaved = async () => {
        setSaved(true);
        await new Promise((resolve) => setTimeout(resolve, SAVED_HOLD_MS));
    };

    const saveExpense = async () => {
        // "3.5k bolt" typed into the name with no amount: the line is both.
        const line = amount.trim() ? null : previewTypedExpense(merchant, currencyCode);
        const amountValue = line ? line.amount : parseMoneyInput(amount, currencyCode);
        if (!Number.isFinite(amountValue) || amountValue <= 0) {
            Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
            return;
        }
        if (!user) return;
        const name = (line ? line.merchant : merchant).trim();
        const named = name.length > 0;

        // The suggestion settles 250 ms after typing stops, so a quick Save
        // (Return on the name field saves) asks for it directly instead of
        // filing a stale category. A category they picked always wins.
        const saveCategory = categoryTouched ? category : await suggestedCategory(name, recentMerchants);
        setCategory(saveCategory);
        // The amount is all Save needs: an unnamed spend is filed under its
        // category, in the user's language (it is their own row).
        const merchantName = named ? name : unnamedSpendMerchant(saveCategory);
        const backdated = day === 'yesterday';
        const loggedAtIso = new Date(Date.now() - (backdated ? DAY_MS : 0)).toISOString();
        const entry = entryRef.current;
        const splitAfterSave = splitWithOthers && isOnline;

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
                    merchant: merchantName,
                    category: saveCategory,
                    type: 'expense',
                    created_at: loggedAtIso,
                    queued_at: new Date().toISOString(),
                };
                await enqueue(offlineTxn);
                await refreshPendingCount();
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                if (named) {
                    setRecentMerchants(rememberRecentMerchant(user.id, merchantName, saveCategory, amountValue));
                    void cacheCategory(merchantName, saveCategory);
                }
                Analytics.transactionLogged({ category: saveCategory, amount: amountValue, currency: currencySymbol, surface: 'quick_expense', entry, named, backdated });
                cancelDailyCheckInReminder().catch(() => {});
                void cancelTodaysLoggingReminder(user.id).catch(() => {});
                markActivatedOnce('transaction_logged').catch(() => {});
                void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                // Queued, not committed: the review counter only counts rows that landed (the
                // online path below), so a queued expense is never counted.
                void claimReferrerRewardOnce();
                // Round-up needs the network (moves money into a pot), so it's
                // skipped here — it's applied later when the offline queue syncs
                // (offlineQueue.flushQueue), so no spare change is lost.
                await showSaved();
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
        const expenseSnapshot: OnlineExpense = {
            merchant: merchantName,
            amount: formatRecentAmount(amountValue) || amount,
            category: saveCategory,
            bankAccountId: selectedBankAccountId,
            bankAccountCurrency: bankAccounts.find((a) => a.id === selectedBankAccountId)?.currency ?? null,
            createdAt: loggedAtIso,
            named,
            backdated,
            entry,
            splitAfterSave,
        };
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        if (named) {
            // Optimistic, like the close: a failed insert alerts the user to
            // retry, and the chip is exactly what they'd retry with.
            setRecentMerchants(rememberRecentMerchant(user.id, expenseSnapshot.merchant, saveCategory, amountValue));
            // Teach the suggester: next time this name is typed, this category wins.
            void cacheCategory(expenseSnapshot.merchant, saveCategory);
        }
        await showSaved();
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
        expenseSnapshot: OnlineExpense,
    ) => {
        if (!user) return;
        // "Split this with others": the split starts with this amount filled
        // in, once the expense is saved (queued counts), never for one that
        // failed, so a retry can't leave a second split behind.
        const openSplit = () => {
            if (!expenseSnapshot.splitAfterSave) return;
            router.push({
                pathname: '/split-bill/create',
                params: { merchant: expenseSnapshot.merchant, amount: amountValue.toFixed(2) },
            } as never);
        };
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
                    created_at: expenseSnapshot.createdAt,
                    queued_at: new Date().toISOString(),
                };
                await enqueue(offlineTxn);
                await refreshPendingCount();
                Analytics.transactionLogged({
                    category: expenseSnapshot.category, amount: amountValue, currency: currencySymbol, surface: 'quick_expense',
                    entry: expenseSnapshot.entry, named: expenseSnapshot.named, backdated: expenseSnapshot.backdated,
                });
                cancelDailyCheckInReminder().catch(() => {});
                void cancelTodaysLoggingReminder(user.id).catch(() => {});
                markActivatedOnce('transaction_logged').catch(() => {});
                void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                // Queued by the network-failure fallback: not committed, so not counted for the review ask.
                void claimReferrerRewardOnce();
                openSplit();
                return true;
            } catch {
                return false;
            }
        };

        try {
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);
            const { data: inserted, error } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: -Math.abs(amountValue),
                merchant: expenseSnapshot.merchant,
                category: expenseSnapshot.category,
                created_at: expenseSnapshot.createdAt,
                external_id: externalId,
                ...currencyCodeField(walletCurrency),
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
                    p_amount_minor: toAccountMinor(Math.abs(amountValue), expenseSnapshot.bankAccountCurrency),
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

            // The home ring drains from this. The dashboard's realtime channel
            // is not guaranteed on device (backgrounded socket, failed join),
            // and it fires on the INSERT, before the debit above lands. Tell
            // it directly, now that the row and the balance both agree.
            emitDashboardInvalidate('quick-expense');

            // The confirmation and its Undo: the row and the balance agree now.
            emitExpenseLogged({ id: inserted.id, userId: user.id, amount: amountValue, currencySymbol, entry: expenseSnapshot.entry });
            openSplit();

            Analytics.transactionLogged({
                category: expenseSnapshot.category, amount: amountValue, currency: currencySymbol, surface: 'quick_expense',
                entry: expenseSnapshot.entry, named: expenseSnapshot.named, backdated: expenseSnapshot.backdated,
            });
            markActivatedOnce('transaction_logged').catch(() => {});
            void bumpLoggingStreak(user?.id ?? '').catch(() => {});
            noteExpenseLoggedForReview(user?.id, { suppressAsk: expenseSnapshot.splitAfterSave });
            void claimReferrerRewardOnce();
            // ── Round-up sweep — shared across all expense surfaces, best-effort ──
            void maybeSweepRoundup(user.id, amountValue, expenseSnapshot.category);

            // Solon evaluation is a side effect — fire-and-forget either way.
            evaluateTransactionForSolon(inserted.id).catch((e) => {
                if (__DEV__) console.warn('[solon] post-quick-expense eval failed', e);
            });
            // Logged today: tonight's "what's in your account" reminder has nothing to ask.
            cancelDailyCheckInReminder().catch(() => {});
            void cancelTodaysLoggingReminder(user.id).catch(() => {});

            // Subscription bookkeeping (was the dashboard sheet's): a spend at a
            // saved subscription's merchant moves its next billing date on, and
            // one filed under Subscriptions becomes a tracked subscription.
            // Neither may undo or delay a saved expense.
            const billingUpdate = expenseSnapshot.named
                ? advanceSubscriptionIfMatch(user.id, expenseSnapshot.merchant).catch((error) => {
                    if (__DEV__) console.warn('[QuickExpense] subscription date update failed', error);
                })
                : Promise.resolve();
            // An amount-only spend has no merchant to track a subscription under.
            if (expenseSnapshot.category === 'Subscriptions' && expenseSnapshot.named) {
                await billingUpdate;
                try {
                    await confirmSubscription(
                        expenseSnapshot.merchant,
                        amountValue,
                        'Subscriptions',
                        new Date(expenseSnapshot.createdAt).getDate(),
                        'monthly',
                        undefined,
                        undefined,
                        undefined,
                        expenseSnapshot.bankAccountId ?? null,
                    );
                } catch (subErr) {
                    console.error('[QuickExpense] Failed to auto-add subscription:', subErr);
                    Alert.alert('Note', 'Transaction saved but we couldn\'t auto-detect it as a subscription. You can add it manually in the Subscriptions tab.');
                }
            }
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
    const canSave = parseMoneyInput(amount, currencyCode) > 0 || !!typedLine;

    return (
        <ScreenOverlay
            visible={shown}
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
                    {/* Header. Opened from Home, the title is the Expense | Add
                        money switch (money out vs in); the selected side is
                        neutral so Save stays the only green. */}
                    <View style={styles.header}>
                        {hasAddMoney ? (
                            <View style={styles.modeSegment} accessibilityRole="tablist">
                                <View style={[styles.modeSegmentBtn, styles.modeSegmentBtnActive]} accessibilityRole="tab" accessibilityState={{ selected: true }}>
                                    <Text style={[styles.modeSegmentText, styles.modeSegmentTextActive]}>Expense</Text>
                                </View>
                                <Pressable
                                    style={styles.modeSegmentBtn}
                                    onPress={() => {
                                        Haptics.selectionAsync().catch(() => {});
                                        const addMoney = onAddMoneyRef.current;
                                        handleClose();
                                        addMoney?.();
                                    }}
                                    accessibilityRole="tab"
                                    accessibilityState={{ selected: false }}
                                    testID="quick-expense-add-money"
                                >
                                    <Text style={styles.modeSegmentText}>Add money</Text>
                                </Pressable>
                            </View>
                        ) : (
                            <Text style={styles.title}>Log expense</Text>
                        )}
                        <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8} testID="quick-expense-close">
                            <X color="#9CA3AF" size={20} />
                        </Pressable>
                    </View>

                    <ExpenseEntry
                        currencySymbol={currencySymbol}
                        amount={amount}
                        onAmountChange={setAmount}
                        merchant={merchant}
                        onMerchantChange={setMerchant}
                        onMerchantEndEditing={splitTypedLine}
                        category={category}
                        onCategoryChange={(name) => {
                            setCategoryTouched(true);
                            setCategory(name);
                        }}
                        accounts={bankAccounts}
                        walletLabel={walletLabel}
                        selectedAccountId={selectedBankAccountId}
                        onAccountChange={setSelectedBankAccountId}
                        isOnline={isOnline}
                        loading={loading}
                        canSave={canSave}
                        onSave={handleSave}
                        onSpeakExpense={() => { handleClose(); router.push('/voice-expense'); }}
                        saveOnNameSubmit
                        day={day}
                        onDayChange={setDay}
                        splitWithOthers={splitWithOthers}
                        onSplitWithOthersChange={setSplitWithOthers}
                        scanLocked={scanLocked}
                        scanPending={scanPending}
                        onScanBankApp={() => {
                            if (scanLocked) {
                                // The sheet presents over this draft, so "not
                                // now" (or the fallback link) lands right back on it.
                                try { Analytics.scanUpsellTapped({ surface: 'quick_add' }); } catch { /* best-effort */ }
                                Keyboard.dismiss();
                                proSheet.open('scanReceipts');
                                return;
                            }
                            try { Analytics.logSheetScanTapped(); } catch { /* best-effort */ }
                            handleClose();
                            router.push('/scan-expenses' as never);
                        }}
                        amountRef={amountRef}
                        saved={saved}
                        onScanReceipt={receipt.run}
                        receiptStatus={receipt.status}
                        receiptRunId={receipt.runId}
                        recents={visibleRecents.length > 0 ? (
                            <ScrollView
                                horizontal
                                directionalLockEnabled
                                showsHorizontalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                                contentContainerStyle={styles.recentRow}
                            >
                                {visibleRecents.map((recent) => (
                                    <Pressable
                                        ph-label="quick-expense.recent"
                                        key={recent.merchant.toLowerCase()}
                                        onPress={() => pickRecentMerchant(recent)}
                                        style={styles.recentChip}
                                        accessibilityRole="button"
                                        accessibilityLabel={recent.merchant}
                                    >
                                        <Text style={styles.recentChipText} numberOfLines={1} translate={false}>
                                            {recent.merchant}
                                        </Text>
                                        {formatRecentAmount(recent.amount) ? (
                                            <Text style={styles.recentAmount} translate={false}>
                                                {currencySymbol}{formatRecentAmount(recent.amount)}
                                            </Text>
                                        ) : null}
                                    </Pressable>
                                ))}
                            </ScrollView>
                        ) : null}
                    />

                </ScrollView>
            </OverlayKeyboardAvoidingView>

            {proSheet.element}
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: surface.screen,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        maxHeight: '92%',
    },
    handle: {
        width: 36,
        height: 5,
        borderRadius: 3,
        backgroundColor: 'rgba(148,163,184,0.28)',
        alignSelf: 'center',
        marginTop: 10,
    },
    content: {
        padding: 20,
        paddingTop: 0,
        gap: 16,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 56,
    },
    title: {
        fontSize: 20,
        fontWeight: '600',
        color: text.primary,
    },
    modeSegment: {
        flexDirection: 'row',
        backgroundColor: surface.track,
        borderRadius: 12,
        padding: 3,
        gap: 2,
    },
    modeSegmentBtn: {
        minHeight: 38,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        borderRadius: 9,
    },
    modeSegmentBtnActive: {
        backgroundColor: '#1c2638',
    },
    modeSegmentText: {
        fontSize: 14,
        color: text.secondary,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    modeSegmentTextActive: {
        color: text.primary,
    },
    closeBtn: {
        width: 44,
        height: 44,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    recentRow: {
        gap: 8,
        paddingTop: 10,
    },
    recentChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 38,
        paddingHorizontal: 14,
        borderRadius: 19,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.card,
    },
    recentChipText: {
        fontSize: 14,
        fontWeight: '500',
        color: text.primary,
        maxWidth: 160,
    },
    recentAmount: {
        fontSize: 14,
        color: text.muted,
    },
});
