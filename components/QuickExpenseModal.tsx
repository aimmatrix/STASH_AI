import { ExpenseEntry, SAVED_HOLD_MS, entryScanCountKnown, entryScanRow, type ExpenseDay, type LockedCard } from './ExpenseEntry';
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
import { fetchLastCheckInAt, placeAgainstCheckIn, readLocalCheckInAt } from '../lib/balanceCheckIn';
import { unnamedSpendMerchant } from '../lib/unnamedSpend';
import { cacheCategory } from '../lib/merchantCategoryCache';
import { useAuth } from '../context/AuthContext';
import { clearExpenseDraft, readExpenseDraft, writeExpenseDraft, type ExpenseDraft } from '../lib/expenseDraft';
import { useAccess } from '../context/accessValue';
import { isAccessRequiredError, isAllowanceUsedError } from '../lib/access/admissionWrites';
import { currentOfflineLeaseId } from '../lib/access/accessClient';
import { allowanceKeptBody, allowanceQuietLine } from '../lib/access/accessAllowance';
import { noteFirstValue, noteMeaningfulAction } from '../lib/access/accessMilestones';
import { expiredAllowanceView, refusalAction } from '../lib/access/accessPolicy';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { supabase } from '../lib/supabase';
import { cancelDailyCheckInReminder } from '../lib/notificationService';
import { dequeue, enqueue, holdForLiveSave, isPermanentFailure, markBalanceApplied, OfflineTransaction } from '../lib/offlineQueue';
import { emitDashboardInvalidate, emitOfflineQueueChanged } from '../lib/offlineEvents';
import { currencyCodeField, resolveWalletCurrency } from '../lib/walletCurrency';
import { evaluateTransactionForSolon } from '../lib/solonTrigger';
import { invalidate, buildKey } from '../lib/cache/persistentCache';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { Analytics, markActivatedOnce, type LogSheetEntry } from '../lib/analytics';
import { safeEmit } from '../lib/analyticsPolicy';
import type { CorrectedField, ExitVia, InputMethod, SwitchedTo } from '../lib/analyticsCatalogue';
import {
    beginExpenseJourney,
    classifyExpenseError,
    entryPointFromLegacy,
    handoffExpenseJourney,
    newLocalId,
    type AttemptHandle,
    type JourneyHandle,
    type SaveResultInput,
    type SaveTry,
} from '../lib/expenseJourney';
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
import { useSingleFlight } from '../lib/singleFlight';
import { isDuplicateTxnInsertError, txnExternalIdForLocalId } from '../lib/txnIdempotency';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

/** The draft fields as one comparable string: an open whose form still equals what it opened with writes nothing. */
function draftKey(form: Omit<ExpenseDraft, 'savedAt'>): string {
    return JSON.stringify([form.amount, form.merchant, form.categoryTouched ? form.category : '', form.day]);
}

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
    /**
     * The write-ahead copy reached the offline queue before "Saved" (same localId as
     * the insert's external_id). False only when the local write itself failed: the
     * save then runs exactly as it did before write-ahead, with nothing to fall back on.
     */
    queued: boolean;
    named: boolean;
    backdated: boolean;
    /**
     * History the balance already holds (dated before the last balance check-in): saved as
     * source 'statement_import' with no wallet move, the same pair a scanned history row uses.
     */
    noBalanceMove: boolean;
    entry: LogSheetEntry;
    /** "Split this with others" was on: open the split once the expense is safe. */
    splitAfterSave: boolean;
    /** This save uses one of the week's free expenses (an expired member on the allowance, D26): it is counted when the server has the row. */
    allowanceSave: boolean;
    /**
     * Analytics: this save's journey and save try, and what is known about it at
     * Save. A snapshot: the tail outlives the open, and the next open replaces
     * journeyRef.
     */
    journey: JourneyHandle | null;
    saveTry: SaveTry | null;
    inputMethod: InputMethod;
    saveFields: SaveFields;
}

/** The save-time fields a durable result folds into the journey's end (never values). */
type SaveFields = Pick<SaveResultInput, 'logDelayNewest' | 'categoryChoice' | 'named' | 'prefillKind' | 'correctedFields'>;

/** What a prefill put in the form, held in memory only to see what the user changed at Save. */
interface PrefillSnapshot {
    kind: 'receipt' | 'recent_chip' | 'whisper' | 'plan_checkin' | 'other';
    name: string;
    amount: string;
    category: string | null;
    /** Set when the prefill chose the day (the plan check-in's "yesterday"). */
    yesterday?: boolean;
}

/** journey_id for a legacy event's extras ('' = the no-op journey: none). */
const journeyIdOf = (journey: JourneyHandle | null | undefined) => (journey?.id ? journey.id : undefined);

/** The queued row's analytics meta (lib/offlineQueue `analytics`); none without a uuid. */
function queueAnalytics(
    origin: 'qe_offline' | 'qe_net_fallback' | 'qe_write_ahead',
    journey: JourneyHandle | null,
    inputMethod: InputMethod,
): Pick<OfflineTransaction, 'analytics'> {
    try {
        const qk = newLocalId();
        if (!qk) return {};
        const jid = journeyIdOf(journey);
        return { analytics: { qk, ...(jid ? { jid } : {}), origin, input_method: inputMethod } };
    } catch {
        return {};
    }
}

// Where an expense goes until its name says otherwise.
const DEFAULT_CATEGORY = 'Food';
const DAY_MS = 24 * 60 * 60 * 1000;

/** The pair that says "already in the balance": inserted as history, the wallet never moves (same as a scanned history row). */
const NO_BALANCE_MOVE_FIELDS = { source: 'statement_import', skipWalletAdjust: true } as const;

/** The server read for the last check-in is bounded: past this the phone's own record stands in. */
const CHECK_IN_READ_MS = 3000;

/** When the balance was last stated: this phone's record when offline or the server is slow. Never throws. */
async function lastCheckInAt(userId: string, online: boolean): Promise<string | null> {
    if (!online) return readLocalCheckInAt(userId);
    return new Promise((resolve) => {
        const timer = setTimeout(() => { void readLocalCheckInAt(userId).then(resolve); }, CHECK_IN_READ_MS);
        fetchLastCheckInAt(userId).then(
            (at) => { clearTimeout(timer); resolve(at); },
            () => { clearTimeout(timer); void readLocalCheckInAt(userId).then(resolve); },
        );
    });
}

/** A timestamp's LOCAL calendar day, 'YYYY-MM-DD': the day a typed expense belongs to. */
function localDayOf(iso: string): string {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The one question: an entry on the day the balance was last stated cannot be placed by its date alone. */
function askBeforeOrAfterBalanceUpdate(): Promise<'before' | 'after'> {
    return new Promise((resolve) => {
        Alert.alert(
            translateUiString('Was this before or after you updated your balance?'),
            translateUiString('You updated your balance that day. Anything bought before the update is already in it.'),
            [
                { text: translateUiString('Before'), onPress: () => resolve('before') },
                { text: translateUiString('After'), onPress: () => resolve('after') },
            ],
            { cancelable: false },
        );
    });
}

/** The category the name points to (recents → learned → keyword rules), else the default. */
function suggestedCategory(name: string, recents: RecentMerchant[]): Promise<string> {
    return suggestCategory(name, recents)
        .then((suggestion) => suggestion?.category ?? DEFAULT_CATEGORY)
        .catch(() => DEFAULT_CATEGORY);
}

export function QuickExpenseModal({ visible, onClose, suspended = false }: QuickExpenseModalProps) {
    const shown = visible && !suspended;
    const { user } = useAuth();
    // Seven-day access pilot: new expenses need access for pilot members; the
    // draft stays in this sheet when they don't have it (context/AccessContext).
    const access = useAccess();
    // The free weekly allowance after the free Pro ends (D26): an expired member the server lets add a few manual expenses
    // a week. null (switch off, an older server, not expired) leaves every line below exactly as it was.
    const allowance = expiredAllowanceView(access.phase, access.state?.enforcementEnabled, access.expiredAllowance);
    const allowanceOn = allowance !== null;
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

    // The week's free expenses (D26) may have moved since this sheet last opened (another device, a queue that flushed):
    // each open of the sheet reads the count fresh while online. Offline the cached count stands.
    const allowanceOnRef = useRef(allowanceOn);
    allowanceOnRef.current = allowanceOn;
    const accessRef = useRef(access);
    accessRef.current = access;
    const isOnlineRef = useRef(isOnline);
    isOnlineRef.current = isOnline;
    useEffect(() => {
        if (visible && allowanceOnRef.current && isOnlineRef.current) void accessRef.current.refresh();
    }, [visible]);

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
    // Analytics (schema 2): this open's expense journey (lib/expenseJourney.ts),
    // started the first time the sheet is drawn; what a prefill put in the form
    // (memory only, compared at Save, never sent); whether the user picked the
    // category themselves.
    const journeyRef = useRef<JourneyHandle | null>(null);
    const journeyStartedRef = useRef(false);
    const prefillSnapshotRef = useRef<PrefillSnapshot | null>(null);
    const userPickedCategoryRef = useRef(false);
    const userIdRef = useRef<string | null>(user?.id ?? null);
    userIdRef.current = user?.id ?? null;
    const proSheet = useProUpsellSheet();
    const receipt = useReceiptExpense({
        surface: 'quick_expense',
        onResult: ({ merchant: name, amountText }) => {
            setMerchant(name);
            setAmount(amountText);
            Keyboard.dismiss();
            safeEmit(() => { prefillSnapshotRef.current = { kind: 'receipt', name, amount: amountText, category: null }; });
        },
        // Already in the type-it-in form, so the sheet's link just closes it.
        onProRequired: () => proSheet.open('receiptExpense'),
        journey: () => journeyRef.current,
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

    // The kept draft (lib/expenseDraft.ts): what was typed survives a close or an interruption
    // and is back on the next open, per account (keyed on the user id via userIdRef, never the
    // auth `user` object). `draftOpenRef` numbers the opens so a slow read never lands in a
    // later one; `draftBaseRef` is what this open started with, so an open nobody touched
    // writes nothing; `draftHeldRef` stops writes once a save has the expense.
    const [draftRestored, setDraftRestored] = useState(false);
    const draftOpenRef = useRef(0);
    const draftReadyRef = useRef(false);
    const draftHeldRef = useRef(false);
    const draftBaseRef = useRef('');
    const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const formRef = useRef({ amount: '', merchant: '' });
    formRef.current = { amount, merchant };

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

            // The kept draft: a prefilled open is about something else, so it keeps its prefill
            // (and the draft stays on disk for the next plain open).
            const openId = ++draftOpenRef.current;
            if (draftTimerRef.current) { clearTimeout(draftTimerRef.current); draftTimerRef.current = null; }
            draftHeldRef.current = false;
            draftReadyRef.current = false;
            setDraftRestored(false);
            const anyPrefill = !!prefillName || !!prefillAmount || isKnownCategory(prefillCategory) || prefill?.yesterday === true;
            const prefillTouched = isKnownCategory(prefillCategory);
            draftBaseRef.current = draftKey({ amount: prefillAmount, merchant: prefillName, category: prefillTouched ? prefillCategory : DEFAULT_CATEGORY, categoryTouched: prefillTouched, day: prefill?.yesterday === true ? 'yesterday' : 'today' });
            const draftUser = userIdRef.current;
            if (anyPrefill || !draftUser) {
                draftReadyRef.current = true;
            } else {
                void readExpenseDraft(draftUser).then((draft) => {
                    if (openId !== draftOpenRef.current || userIdRef.current !== draftUser) return;
                    // Typed into already (the read was slow): what they typed wins.
                    if (draft && !formRef.current.amount && !formRef.current.merchant) {
                        const touched = draft.categoryTouched && isKnownCategory(draft.category);
                        setAmount(draft.amount);
                        setMerchant(draft.merchant);
                        if (touched) {
                            setCategory(draft.category);
                            setCategoryTouched(true);
                        }
                        setDay(draft.day);
                        setDraftRestored(true);
                        draftBaseRef.current = draftKey({ amount: draft.amount, merchant: draft.merchant, category: touched ? draft.category : DEFAULT_CATEGORY, categoryTouched: touched, day: draft.day });
                    }
                    draftReadyRef.current = true;
                });
            }

            // Analytics: a new journey for this open, started once the sheet is
            // actually drawn (the vault can hold it hidden). A fresh hand-off
            // from the voice screen continues that journey instead.
            const entry = entryRef.current;
            const prefillApplied = !!prefillName || !!prefillAmount || isKnownCategory(prefillCategory) || prefill?.yesterday === true;
            const startPrefill = entry === 'whisper' ? 'whisper' : entry === 'plan_checkin' ? 'plan_checkin' : prefillApplied ? 'other' : 'none';
            prefillSnapshotRef.current = prefillApplied
                ? {
                    kind: startPrefill === 'none' ? 'other' : startPrefill,
                    name: prefillName,
                    amount: prefillAmount,
                    category: isKnownCategory(prefillCategory) ? prefillCategory : null,
                    yesterday: prefill?.yesterday === true,
                }
                : null;
            userPickedCategoryRef.current = false;
            journeyStartedRef.current = false;
            journeyRef.current = beginExpenseJourney({
                surface: 'quick_expense',
                startKind: options.entryPoint === 'check_in_redirect' ? 'system_redirect' : 'user_open',
                userId: userIdRef.current,
                entryPoint: options.entryPoint ?? entryPointFromLegacy(entry),
                legacyEntry: entry,
                prefillKind: startPrefill,
                deferStart: true,
            });
            try { Analytics.logSheetOpened({ entry }, { journey_id: journeyIdOf(journeyRef.current) }); } catch { /* best-effort */ }
        }
    }, [visible]);

    // Keep the draft as it is typed (debounced): a call, a swipe to another app or the app being
    // closed must not lose it. Nothing is written for an open nobody touched, or after a save.
    const draftUserId = user?.id ?? null;
    useEffect(() => {
        if (!visible || !draftUserId || !draftReadyRef.current || draftHeldRef.current || saved) return;
        const snapshot = { amount, merchant, category: categoryTouched ? category : DEFAULT_CATEGORY, categoryTouched, day };
        if (draftKey(snapshot) === draftBaseRef.current) return;
        if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
        draftTimerRef.current = setTimeout(() => {
            draftTimerRef.current = null;
            if (draftHeldRef.current) return;
            void writeExpenseDraft(draftUserId, snapshot);
        }, 400);
    }, [visible, draftUserId, amount, merchant, category, categoryTouched, day, saved]);
    // Closing mid-debounce writes at once, so the last keystrokes are kept too.
    useEffect(() => {
        if (visible || !draftTimerRef.current) return;
        clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
        if (draftHeldRef.current || !draftUserId) return;
        const { amount: a, merchant: m } = formRef.current;
        void writeExpenseDraft(draftUserId, { amount: a, merchant: m, category: categoryTouched ? category : DEFAULT_CATEGORY, categoryTouched, day });
    }, [visible, draftUserId, category, categoryTouched, day]);

    /** The expense is saved (or queued): its draft is done with. */
    const dropDraft = () => {
        draftHeldRef.current = true;
        if (draftTimerRef.current) { clearTimeout(draftTimerRef.current); draftTimerRef.current = null; }
        setDraftRestored(false);
        if (userIdRef.current) void clearExpenseDraft(userIdRef.current);
    };

    /** "Clear" on the restored-draft line: an empty form, and no draft kept. */
    const discardDraft = () => {
        if (draftTimerRef.current) { clearTimeout(draftTimerRef.current); draftTimerRef.current = null; }
        setDraftRestored(false);
        setAmount('');
        setMerchant('');
        setCategory(DEFAULT_CATEGORY);
        setCategoryTouched(false);
        setDay('today');
        draftBaseRef.current = draftKey({ amount: '', merchant: '', category: DEFAULT_CATEGORY, categoryTouched: false, day: 'today' });
        if (userIdRef.current) void clearExpenseDraft(userIdRef.current);
        amountRef.current?.focus();
    };

    // Analytics: the journey starts the first time this open is drawn; a vault
    // lock that hides it again (suspended) is counted, never a second start.
    useEffect(() => {
        const journey = journeyRef.current;
        if (!journey) return;
        if (shown) {
            if (journeyStartedRef.current) return;
            journeyStartedRef.current = true;
            journey.start();
            journey.stage('form');
        } else if (visible && journeyStartedRef.current) {
            journey.suspended();
        }
    }, [shown, visible]);

    // Analytics: an open closed from outside (not by the sheet's own buttons)
    // ends its journey too. A no-op after an exit, a save or a hand-off.
    useEffect(() => {
        if (!visible) journeyRef.current?.end({ exitVia: 'unknown' });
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
        safeEmit(() => {
            prefillSnapshotRef.current = {
                kind: 'recent_chip',
                name: recent.merchant,
                amount: !amount.trim() && lastAmount ? lastAmount : amount,
                category: isKnownCategory(recent.category) ? recent.category : null,
            };
        });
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

    /**
     * Close the sheet. `exit` says the user left without saving (analytics: the
     * journey ends abandoned there); Save and the hand-offs close without one.
     */
    const handleClose = (exit?: { exitVia: ExitVia; switchedTo?: SwitchedTo }) => {
        Keyboard.dismiss();
        if (exit) {
            const journey = journeyRef.current;
            journey?.dirty({ hadAmount: !!amount.trim(), hadName: !!merchant.trim() });
            journey?.end(exit);
        }
        onClose();
    };
    /** Play the saved beat (button → tick) and hold it before closing. */
    const showSaved = async () => {
        setSaved(true);
        await new Promise((resolve) => setTimeout(resolve, SAVED_HOLD_MS));
    };

    /**
     * Analytics: the attempt this save belongs to. A receipt read whose prefill
     * is being saved keeps its attempt; otherwise the save is typed (a fallback
     * when it follows an assisted attempt, e.g. a failed read or a voice hand-off).
     */
    const saveAttempt = (journey: JourneyHandle | null): AttemptHandle | null => {
        if (!journey) return null;
        const current = journey.currentAttempt();
        if (current?.method === 'receipt_scan' && prefillSnapshotRef.current?.kind === 'receipt') return current;
        if (current?.method === 'typed') return current;
        return journey.beginAttempt('typed', current ? { isFallback: true, fallbackFrom: current.method } : undefined);
    };

    /**
     * Analytics: what the saved row says against what a prefill put in the form
     * (names only). It runs on the save path, so it can never throw into it: a
     * malformed snapshot falls back to the save's day alone.
     */
    const saveFieldsFor = (saved: { name: string; amountValue: number; category: string; backdated: boolean; named: boolean }): SaveFields => {
        try {
            const snapshot = prefillSnapshotRef.current;
            const correctedFields: CorrectedField[] = [];
            if (snapshot) {
                const prefilledAmount = snapshot.amount ? parseMoneyInput(snapshot.amount, currencyCode) : NaN;
                if (Number.isFinite(prefilledAmount) && prefilledAmount !== saved.amountValue) correctedFields.push('amount');
                if (snapshot.name.trim() && snapshot.name.trim() !== saved.name) correctedFields.push('name');
                if (snapshot.category && snapshot.category !== saved.category) correctedFields.push('category');
                if (snapshot.yesterday !== undefined && snapshot.yesterday !== saved.backdated) correctedFields.push('date');
            }
            return {
                logDelayNewest: saved.backdated ? '1d' : 'same_day',
                categoryChoice: userPickedCategoryRef.current
                    ? 'user'
                    : snapshot?.category && snapshot.category === saved.category ? 'prefill' : 'auto',
                named: saved.named,
                prefillKind: snapshot?.kind ?? 'none',
                correctedFields,
            };
        } catch {
            return { logDelayNewest: saved.backdated ? '1d' : 'same_day' };
        }
    };

    const saveExpense = async () => {
        // Analytics: inside the single-flight claim, so one save try per claim.
        const journey = journeyRef.current;
        const attempt = saveAttempt(journey);
        const saveTry = attempt?.beginSave() ?? null;
        const inputMethod: InputMethod = attempt?.method ?? 'typed';
        // "3.5k bolt" typed into the name with no amount: the line is both.
        const line = amount.trim() ? null : previewTypedExpense(merchant, currencyCode);
        const amountValue = line ? line.amount : parseMoneyInput(amount, currencyCode);
        if (!Number.isFinite(amountValue) || amountValue <= 0) {
            Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
            saveTry?.result({ outcome: 'blocked', blockReason: 'invalid_amount' });
            return;
        }
        if (!user) {
            saveTry?.result({ outcome: 'blocked', blockReason: 'no_session' });
            return;
        }
        // 'manualExpense' is this sheet's "Expense" save and nothing else: the core-write door, except that an expired
        // member with free expenses left this week may add one (D26).
        if (!access.requireAccess('manualExpense', 'quick_expense')) {
            saveTry?.result({ outcome: 'blocked', blockReason: 'access_required' });
            return;
        }
        const allowanceSave = allowanceOn;
        // Rows queued while the free week runs carry its offline lease, so they
        // still save once if they only reach the server after it ends (D4).
        const accessAdmissionId = access.phase === 'active' || access.phase === 'ending_soon'
            ? await currentOfflineLeaseId(user.id)
            : null;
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
        const saveFields = saveFieldsFor({ name, amountValue, category: saveCategory, backdated, named });
        const loggedAtIso = new Date(Date.now() - (backdated ? DAY_MS : 0)).toISOString();
        // A purchase from before the last balance check-in is already in the balance that check-in
        // set: file it as history and do not take it off again. Same day as the check-in: ask once.
        // Today's entries are always after it, and a card/account entry is not the wallet.
        let noBalanceMove = false;
        if (backdated && !selectedBankAccountId) {
            const placement = placeAgainstCheckIn(loggedAtIso, await lastCheckInAt(user.id, isOnline));
            if (placement === 'before') noBalanceMove = true;
            else if (placement === 'same_day') noBalanceMove = (await askBeforeOrAfterBalanceUpdate()) === 'before';
        }
        const entry = entryRef.current;
        // A split is a Pro feature: with the allowance on there is no switch to turn on, and none is honoured.
        const splitAfterSave = splitWithOthers && isOnline && !allowanceOn;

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
                saveTry?.result({ outcome: 'blocked', blockReason: 'offline_card_unavailable' });
                return;
            }
            setLoading(true);
            // Analytics: true once the row is durable in the local queue.
            let queued = false;
            const queuedResult = () => {
                saveTry?.result({ outcome: 'local_queued', items: { queued: 1 }, ...saveFields });
                journey?.end();
            };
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
                    ...(noBalanceMove ? NO_BALANCE_MOVE_FIELDS : {}),
                    ...(accessAdmissionId ? { access_admission_id: accessAdmissionId } : {}),
                    // A free expense of the week (D26): tagged in the queue itself, so the free count (server's number minus
                    // the tagged rows waiting) already agrees for the next Save, and still does after a restart offline.
                    ...(allowanceSave ? { allowance_save: true } : {}),
                    ...queueAnalytics('qe_offline', journey, inputMethod),
                };
                journey?.stage('saving_local');
                await enqueue(offlineTxn);
                queued = true;
                await refreshPendingCount();
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                if (named) {
                    setRecentMerchants(rememberRecentMerchant(user.id, merchantName, saveCategory, amountValue));
                    void cacheCategory(merchantName, saveCategory);
                }
                safeEmit(() => Analytics.transactionLogged({ category: saveCategory, amount: amountValue, currency: currencySymbol, surface: 'quick_expense', entry, named, backdated }, { journey_id: journeyIdOf(journey), direction: 'expense', currency_iso: currencyCode, persistence: 'local_queued' }));
                queuedResult();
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
                dropDraft();
                await showSaved();
                handleClose();
            } catch {
                Alert.alert('Error', 'Something went wrong. Please try again.');
                // Queued already (a later step threw): durable all the same. Else
                // the queue write failed and the sheet stays open for a retry.
                if (queued) queuedResult();
                else saveTry?.result({ outcome: 'failed', errorCode: 'local_storage' });
            } finally {
                setLoading(false);
            }
            return;
        }

        // ── Online path: write-ahead, then optimistic. The expense is made
        // durable in the offline queue BEFORE "Saved" shows, so the sheet can
        // still close at once while the insert runs in the background: a failed
        // insert or a killed app leaves the row queued for the flush (same
        // localId = same external_id, so a retry can never make a second row)
        // instead of losing an expense the user believes is saved. The tail
        // takes it back off the queue once the server has it.
        const bankAccountCurrency = bankAccounts.find((a) => a.id === selectedBankAccountId)?.currency ?? null;
        // Taken BEFORE the enqueue: no flush may see the row while this
        // save's own insert is still running (it would insert and debit twice).
        const releaseLiveHold = holdForLiveSave(opId, allowanceSave ? { allowance: true } : undefined);
        let queued = false;
        try {
            await enqueue({
                localId: opId,
                user_id: user.id,
                amount: -Math.abs(amountValue),
                merchant: merchantName,
                category: saveCategory,
                type: 'expense',
                created_at: loggedAtIso,
                queued_at: new Date().toISOString(),
                ...(noBalanceMove ? NO_BALANCE_MOVE_FIELDS : {}),
                ...(selectedBankAccountId ? { bank_account_id: selectedBankAccountId, account_currency: bankAccountCurrency } : {}),
                ...(accessAdmissionId ? { access_admission_id: accessAdmissionId } : {}),
                // Tagged even while its own save runs: if the app dies before the tail, the orphan still counts (D26).
                ...(allowanceSave ? { allowance_save: true } : {}),
                ...queueAnalytics('qe_write_ahead', journey, inputMethod),
            // Silent: this row is expected to leave again within moments, and the
            // pending banner must not flash for every online save.
            }, { silent: true });
            queued = true;
        } catch {
            // Storage refused the write. Carry on as before write-ahead: a working
            // network usually saves it, and blocking the sheet would be worse.
            releaseLiveHold();
        }
        const expenseSnapshot: OnlineExpense = {
            merchant: merchantName,
            amount: formatRecentAmount(amountValue) || amount,
            category: saveCategory,
            bankAccountId: selectedBankAccountId,
            bankAccountCurrency,
            createdAt: loggedAtIso,
            queued,
            named,
            backdated,
            noBalanceMove,
            entry,
            splitAfterSave,
            allowanceSave,
            journey,
            saveTry,
            inputMethod,
            saveFields,
        };
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        if (named) {
            // Optimistic, like the close: a failed insert alerts the user to
            // retry, and the chip is exactly what they'd retry with.
            setRecentMerchants(rememberRecentMerchant(user.id, expenseSnapshot.merchant, saveCategory, amountValue));
            // Teach the suggester: next time this name is typed, this category wins.
            void cacheCategory(expenseSnapshot.merchant, saveCategory);
        }
        // Analytics: the sheet closes before the server has it (backlog B2);
        // the tail below owns this journey's end from here.
        journey?.stage('saving_server');
        dropDraft();
        await showSaved();
        handleClose();

        // Guarded region ends HERE (review F2): this modal mounts ONCE at the
        // root layout, so the single-flight ref lives for the whole app
        // session — holding the claim through the network tail made the NEXT
        // expense's Save a silent no-op while this one was still in flight.
        // The tail runs unguarded; distinct saves mint distinct opIds, so
        // overlapping tails are safe.
        void finishOnlineSave(amountValue, opId, externalId, expenseSnapshot).finally(releaseLiveHold);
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
        // Analytics: this save's own journey (never journeyRef: a new open replaces it).
        const { journey, saveTry, saveFields } = expenseSnapshot;

        // Write-ahead state: is this save's row still in the offline queue?
        let rowQueued = expenseSnapshot.queued;
        // True once the server has the row and its balance moved: anything that
        // throws after that is a follow-up, never a reason to save it again.
        let serverDone = false;
        const refreshPending = async () => {
            try {
                await refreshPendingCount();
            } catch {
                // the banner catches up on the next queue event
            }
        };
        /**
         * The server has the row (or it was rolled back on purpose): take the
         * write-ahead copy off the queue, so the flush never replays it. Runs
         * BEFORE the dashboard is told to refetch, so the queue overlay and the
         * server row are never both on screen. If the write fails the row stays
         * queued and the flush's 23505 path settles it.
         */
        const leaveQueue = async () => {
            if (!rowQueued) return;
            try {
                await dequeue(opId, { silent: true });
                rowQueued = false;
            } catch {
                // stays queued: the balance was marked applied first, so the
                // flush's 23505 path only dequeues it (no second debit)
            }
            await refreshPending();
        };
        /**
         * The row is staying queued and the flush will finish it: tell the user
         * it is safe and NOT to add it again (a retry would make a second row
         * and a second debit).
         */
        const alertWillSync = () => {
            Alert.alert(
                'Saved on your phone',
                `${expenseSnapshot.merchant} will finish saving when the connection is back. No need to add it again.`,
            );
        };
        /** The row is staying in the queue: the banner and the dashboard overlay learn of it now (the enqueue was silent). */
        const announceQueued = () => {
            emitOfflineQueueChanged();
            void refreshPending();
        };
        /**
         * A free expense whose row was just taken back (the balance step failed): the server gives the slot back for a delete
         * within 10 minutes of the save, so the count is read again (even past a read already under way, which began before
         * the delete) and the slot returns on screen.
         */
        const resyncAllowance = () => {
            if (expenseSnapshot.allowanceSave) void access.refreshAfterChange();
        };
        const failedSave = (code: { error_code: SaveResultInput['errorCode']; error_status?: number }) => {
            // A row still in the queue is not lost, and a failed save that already
            // stored items is `partial` (lib/expenseJourney): the journey ends
            // saved to the queue with this error, not as a plain failure.
            if (rowQueued) announceQueued();
            saveTry?.result({
                outcome: 'failed',
                errorCode: code.error_code,
                errorStatus: code.error_status,
                ...(rowQueued ? { items: { queued: 1 } } : {}),
            });
            // The sheet closed at Save: nothing is left to do in this journey.
            journey?.end(rowQueued ? undefined : { outcome: 'failed', exitVia: 'unknown' });
        };
        const duplicateSave = async () => {
            // A previous attempt of THIS save already inserted the row.
            await leaveQueue();
            // That attempt took the free expense (D26) without this tail ever counting it: read the number.
            if (expenseSnapshot.allowanceSave) void access.refresh();
            saveTry?.result({ outcome: 'server_confirmed', items: { duplicate: 1 }, ...saveFields });
            journey?.end();
        };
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
            // Analytics: once queued, the row is durable whatever happens next.
            // Write-ahead already queued it: nothing to enqueue, only to report.
            let queued = rowQueued;
            const queuedResult = () => {
                saveTry?.result({ outcome: 'local_queued', items: { queued: 1 }, netFallback: true, ...saveFields });
                journey?.end();
            };
            try {
                if (rowQueued) {
                    announceQueued();
                } else {
                    const offlineTxn: OfflineTransaction = {
                        localId: opId,
                        user_id: user.id,
                        amount: -Math.abs(amountValue),
                        merchant: expenseSnapshot.merchant,
                        category: expenseSnapshot.category,
                        type: 'expense',
                        created_at: expenseSnapshot.createdAt,
                        queued_at: new Date().toISOString(),
                        ...(expenseSnapshot.noBalanceMove ? NO_BALANCE_MOVE_FIELDS : {}),
                        ...(expenseSnapshot.allowanceSave ? { allowance_save: true } : {}),
                        ...queueAnalytics('qe_net_fallback', journey, expenseSnapshot.inputMethod),
                    };
                    await enqueue(offlineTxn);
                    queued = true;
                    await refreshPendingCount();
                }
                safeEmit(() => Analytics.transactionLogged({
                    category: expenseSnapshot.category, amount: amountValue, currency: currencySymbol, surface: 'quick_expense',
                    entry: expenseSnapshot.entry, named: expenseSnapshot.named, backdated: expenseSnapshot.backdated,
                }, { journey_id: journeyIdOf(journey), direction: 'expense', currency_iso: currencyCode, persistence: 'local_queued' }));
                queuedResult();
                cancelDailyCheckInReminder().catch(() => {});
                void cancelTodaysLoggingReminder(user.id).catch(() => {});
                markActivatedOnce('transaction_logged').catch(() => {});
                void bumpLoggingStreak(user?.id ?? '').catch(() => {});
                // Queued by the network-failure fallback: not committed, so not counted for the review ask.
                void claimReferrerRewardOnce();
                openSplit();
                return true;
            } catch {
                if (queued) queuedResult();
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
                // History the balance already holds: the one source every balance path leaves alone.
                ...(expenseSnapshot.noBalanceMove ? { source: NO_BALANCE_MOVE_FIELDS.source } : {}),
                ...currencyCodeField(walletCurrency),
                ...(expenseSnapshot.bankAccountId ? { bank_account_id: expenseSnapshot.bankAccountId } : {}),
            }).select('id').single();

            if (error || !inserted) {
                // 23505 on the dedup index = a previous attempt of THIS save
                // already inserted the row (lost response). Success: the modal
                // is already closed and the haptic already fired. Skip the
                // balance RPC below — the attempt that inserted owns it, so
                // re-running it would debit the account/wallet twice.
                if (isDuplicateTxnInsertError(error, { sentExternalId: true })) {
                    await duplicateSave();
                    return;
                }
                // Seven-day access pilot: the server says this account has no
                // access now (this device was behind). The write-ahead copy stays
                // on the phone — the flush completes it once if a lease covers
                // it, otherwise it waits for access — and the person is shown
                // the one way forward instead of a generic failure.
                if (error && isAccessRequiredError(error)) {
                    // A payer whose purchase has not reached the server yet is
                    // re-verified and the kept row resent; nobody pays twice (B08).
                    const payer = refusalAction(access.phase) === 'reconcile';
                    // This week's free expenses are gone (D26): the hint says so, and the row waits for the new week.
                    const allowanceUsed = !payer && isAllowanceUsedError(error);
                    const comesBackAt = access.expiredAllowance?.resetsAt;
                    if (rowQueued) {
                        announceQueued();
                        Alert.alert(
                            translateUiString('Kept on your phone'),
                            allowanceUsed && comesBackAt
                                ? allowanceKeptBody(expenseSnapshot.merchant, comesBackAt)
                                : fillTokens(translateUiString(payer
                                    ? '{merchant} is saved on this phone. Stash is confirming your subscription and will add it in a moment.'
                                    : '{merchant} is saved on this phone and will be added to your records when your Stash Pro access is active.'),
                                { '{merchant}': expenseSnapshot.merchant }),
                        );
                    }
                    if (allowanceUsed) access.handleServerRefusal('quick_expense_refused', { allowanceUsed: true });
                    else access.handleServerRefusal('quick_expense_refused');
                    failedSave({ error_code: 'pro_required', error_status: 402 });
                    return;
                }
                if (error && isNetworkFailure(error) && await tryOfflineFallback()) return;
                // A permanent refusal would only be parked by the flush: take the
                // queued copy off and ask for a retry. Anything transient stays
                // queued, so the user must not be told to add it again.
                if (error && isPermanentFailure(error)) await leaveQueue();
                if (rowQueued) {
                    alertWillSync();
                } else {
                    Alert.alert(
                        "Couldn't save expense",
                        `${expenseSnapshot.merchant} (${currencySymbol}${expenseSnapshot.amount}) failed to save. Tap Quick Expense to retry.`,
                    );
                }
                failedSave(classifyExpenseError(error));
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
                    // Rolled back and the user told: the write-ahead copy must not
                    // bring it back. If the delete itself failed the row is still
                    // on the server, so the queued copy stays and the flush's
                    // dedup path finishes the debit.
                    const rolledBack = await supabase.from('transactions').delete().eq('id', inserted.id).eq('user_id', user.id);
                    if (!rolledBack?.error) await leaveQueue();
                    resyncAllowance();
                    if (rowQueued) {
                        // The row is still on the server and queued: the flush settles the account.
                        alertWillSync();
                    } else {
                        Alert.alert(
                            "Couldn't save expense",
                            `The account update failed for ${expenseSnapshot.merchant}. Tap Quick Expense to retry.`,
                        );
                    }
                    failedSave({ error_code: 'rpc_account_failed' });
                    return;
                }
            } else if (!expenseSnapshot.noBalanceMove) {
                // Wallet-funded: debit the manual wallet balance (atomic delta —
                // the insert alone never moves it). Without this the expense shows
                // in the feed but the wallet number never drops, unlike the Add
                // Transaction sheet. Roll the row back if the debit fails.
                const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                    p_user_id: user.id,
                    p_delta: -Math.abs(amountValue),
                });
                if (walletError) {
                    const rolledBack = await supabase.from('transactions').delete().eq('id', inserted.id).eq('user_id', user.id);
                    if (!rolledBack?.error) await leaveQueue();
                    resyncAllowance();
                    if (rowQueued) {
                        // The row is still on the server and queued: the flush's dedup path debits the wallet once.
                        alertWillSync();
                    } else {
                        Alert.alert(
                            "Couldn't save expense",
                            `Saving ${expenseSnapshot.merchant} failed. Tap Quick Expense to retry.`,
                        );
                    }
                    failedSave({ error_code: 'rpc_wallet_failed' });
                    return;
                }
            }

            // The server has the row and the balance has moved: mark that on the
            // queued copy first (a replay must never move it again), then take
            // the write-ahead copy off.
            if (rowQueued) await markBalanceApplied(opId);
            await leaveQueue();
            serverDone = true;

            // The home ring drains from this. The dashboard's realtime channel
            // is not guaranteed on device (backgrounded socket, failed join),
            // and it fires on the INSERT, before the debit above lands. Tell
            // it directly, now that the row and the balance both agree.
            emitDashboardInvalidate('quick-expense');

            // A free expense of the week was used (D26): count it, so the toast, the line and the next Save agree
            // before the server is asked again.
            const allowanceRemaining = expenseSnapshot.allowanceSave ? access.noteAllowanceUsed() : null;
            // The confirmation and its Undo: the row and the balance agree now.
            const journeyId = journeyIdOf(journey);
            emitExpenseLogged({
                id: inserted.id, userId: user.id, amount: amountValue, currencySymbol, entry: expenseSnapshot.entry,
                ...(journeyId ? { journeyId } : {}),
                ...(allowanceRemaining !== null ? { allowanceRemaining } : {}),
            });
            // The first saved expense is first value (EXPERIMENT.md); only then, from the next
            // local day, does a saved expense count as a meaningful return.
            void (async () => {
                const milestone = { phase: access.phase, grantStartedAt: access.grant?.startedAt ?? null };
                await noteFirstValue(user.id, { path: 'manual', ...milestone });
                await noteMeaningfulAction(user.id, { action: 'expense_saved', ...milestone });
            })();
            openSplit();

            safeEmit(() => Analytics.transactionLogged({
                category: expenseSnapshot.category, amount: amountValue, currency: currencySymbol, surface: 'quick_expense',
                entry: expenseSnapshot.entry, named: expenseSnapshot.named, backdated: expenseSnapshot.backdated,
            }, { journey_id: journeyId, direction: 'expense', currency_iso: currencyCode, persistence: 'server_confirmed' }));
            saveTry?.result({ outcome: 'server_confirmed', items: { saved: 1 }, ...saveFields });
            journey?.end();
            markActivatedOnce('transaction_logged').catch(() => {});
            void bumpLoggingStreak(user?.id ?? '').catch(() => {});
            noteExpenseLoggedForReview(user?.id, { suppressAsk: expenseSnapshot.splitAfterSave });
            void claimReferrerRewardOnce();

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
                ? advanceSubscriptionIfMatch(user.id, expenseSnapshot.merchant, localDayOf(expenseSnapshot.createdAt), amountValue).catch((error) => {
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
            // A follow-up threw after the row and its balance were saved: the
            // journey has already ended saved, and saving it again would double it.
            if (serverDone) {
                if (__DEV__) console.warn('[QuickExpense] follow-up failed after the save', e);
                return;
            }
            // Same already-inserted case, if the client throws instead of
            // returning the error — skip the balance RPC for the same reason.
            if (isDuplicateTxnInsertError(e as { code?: string }, { sentExternalId: true })) {
                await duplicateSave();
                return;
            }
            if (isNetworkFailure(e) && await tryOfflineFallback()) return;
            Alert.alert(
                "Couldn't save expense",
                `${expenseSnapshot.merchant} (${currencySymbol}${expenseSnapshot.amount}) failed to save. Tap Quick Expense to retry.`,
            );
            // A generic class when one is known, else "the save threw".
            const thrown = classifyExpenseError(e);
            failedSave(thrown.error_code === 'unknown' ? classifyExpenseError(e, 'save_threw') : thrown);
        }
    };

    // The scan, receipt and voice cards of an expired member on the allowance (D26) are Pro: a tap opens the membership
    // screen, which says why. The sheet stays under it with the draft in it, like every other refusal here.
    const openLockedCard = (card: LockedCard) => {
        Keyboard.dismiss();
        // Analytics: a screenshot attempt the Pro gate stopped; the journey goes on.
        if (card === 'scan_bank') journeyRef.current?.beginAttempt('screenshot_scan').captureResult({ outcome: 'blocked', errorCode: 'pro_required' });
        access.requireAccess('premium', card === 'speak' ? 'quick_expense_voice' : card === 'scan_receipt' ? 'quick_expense_receipt' : 'quick_expense_scan');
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
            onRequestClose={() => handleClose({ exitVia: 'system_back' })}
            testID="quick-expense-overlay"
        >
            <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={() => handleClose({ exitVia: 'backdrop' })} testID="quick-expense-backdrop" />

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
                                        handleClose({ exitVia: 'switched_task', switchedTo: 'add_money' });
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
                        <Pressable onPress={() => handleClose({ exitVia: 'close_button' })} style={styles.closeBtn} hitSlop={8} testID="quick-expense-close">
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
                            userPickedCategoryRef.current = true;
                        }}
                        accounts={bankAccounts}
                        walletLabel={walletLabel}
                        selectedAccountId={selectedBankAccountId}
                        onAccountChange={setSelectedBankAccountId}
                        isOnline={isOnline}
                        loading={loading}
                        canSave={canSave}
                        onSave={handleSave}
                        onSpeakExpense={() => {
                            // Analytics: the voice screen continues this journey.
                            if (journeyRef.current) handoffExpenseJourney(journeyRef.current, 'voice');
                            // Said out loud instead: the typed draft was this same expense.
                            dropDraft();
                            handleClose();
                            router.push('/voice-expense');
                        }}
                        saveOnNameSubmit
                        day={day}
                        onDayChange={setDay}
                        draftRestored={draftRestored}
                        onClearDraft={discardDraft}
                        splitWithOthers={splitWithOthers && !allowanceOn}
                        onSplitWithOthersChange={allowanceOn ? undefined : setSplitWithOthers}
                        allowanceLine={allowance ? allowanceQuietLine(allowance.perWeek, allowance.remaining, allowance.resetsAt) : null}
                        allowanceDots={allowance ? { left: allowance.remaining, total: allowance.perWeek } : null}
                        cardsLocked={allowanceOn}
                        onLockedCardPress={openLockedCard}
                        scanLocked={scanLocked}
                        scanPending={scanPending}
                        onScanBankApp={() => {
                            if (scanLocked) {
                                // The sheet presents over this draft, so "not
                                // now" (or the fallback link) lands right back on it.
                                try { Analytics.scanUpsellTapped({ surface: 'quick_add' }); } catch { /* best-effort */ }
                                Keyboard.dismiss();
                                // Only a known 0 left says "used"; an unknown count (offline, no
                                // cache) gets the neutral copy (entryScanCountKnown).
                                proSheet.open(entryScanCountKnown(scanAccess, cachedFreeLeft) ? 'scanReceipts' : 'scanReceiptsUnknown');
                                // Analytics: a screenshot attempt the Pro gate stopped; the journey goes on.
                                journeyRef.current?.beginAttempt('screenshot_scan').captureResult({ outcome: 'blocked', errorCode: 'pro_required' });
                                return;
                            }
                            try { Analytics.logSheetScanTapped(); } catch { /* best-effort */ }
                            // Analytics: the scanner continues this journey.
                            if (journeyRef.current) handoffExpenseJourney(journeyRef.current, 'scanner');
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
