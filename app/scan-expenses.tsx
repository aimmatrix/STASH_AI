// app/scan-expenses.tsx — End-of-day screenshot scanner.
//
// Upload screenshots of a banking app's transaction list, let Gemini extract
// the rows, review/edit them (merchant, amount, category, which account each
// was paid from), then log everything in one tap. Duplicate-looking rows are
// flagged and excluded by default. Pro-gated (scanReceipts), except that a free
// account gets one free scan (useScanAccess). `?from=log` (the "log today"
// reminder) never shows the lock card: without access it hands over to quick add.

import * as Haptics from 'expo-haptics';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
    ArrowDownLeft, ArrowLeft, Camera, Check, CheckCircle2, ChevronDown, Images,
    ScanLine, ShieldCheck, Sparkles, TriangleAlert, Users, X,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { TextInput } from '../components/TextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProGate } from '../components/ProGate';
import { Text } from '../components/Text';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { useStashCamera } from '../components/StashCamera';
import { useScanAccess } from '../hooks/useScanAccess';
import { markScanAllowanceSpent } from '../lib/scanAllowance';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { accountDisplayLabel, fetchBankAccountOptions, type BankAccountOption } from '../lib/accountOptions';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { type ScanBalance, type ScannedTransaction, looksLikeSubscription, normalizeMerchant, totalOutgoing } from '../lib/scanParsing';
import {
    deletePickerCacheCopies,
    applyScannedTransactions, MAX_SCAN_SCREENSHOTS, pickTransactionScreenshots, readCapturedScreenshots,
    scanTransactionScreenshotsWithBalance, type ApplyResult, type PickedScreenshot,
} from '../lib/scanTransactions';
import { decideBalanceMatch, shortDayLabel } from '../lib/scanBalanceMatch';
import { PendingSpendsError, saveBalanceCheckIn } from '../lib/balanceCheckInSave';
import { scanResultCopy } from '../lib/scanResultCopy';
import { fetchReconcileSubscriptions } from '../lib/scanSubscriptionActions';
import { classifyScannedSubscription } from '../lib/subscriptionReconcile';
import { ScanSubscriptionReconcile, type ReconcileItem } from '../components/ScanSubscriptionReconcile';
import { ReadingTransactions } from '../components/animations/ReadingTransactions';
import { ScanSuccess } from '../components/animations/ScanSuccess';
import Animated, { FadeInDown, FadeInUp, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { staggerDelays } from '../lib/motion';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    field: '#111827',
    border: '#374151',
    borderSoft: '#222222',
    text: '#FFFFFF',
    textMuted: '#9CA3AF',
    textFaint: '#666666',
    emerald: '#10B981',
    amber: '#F59E0B',
    rose: '#EF4444',
};

type Step = 'pick' | 'scanning' | 'review' | 'saving' | 'done';

/** A scanned row plus the review screen's editable state. */
interface ReviewRow extends ScannedTransaction {
    included: boolean;
    bankAccountId: string | null;
    /** Amount as text while the user edits it. */
    amountText: string;
}

/** "1 free scan left" / "{count} free scans left", translated. Null when there is nothing to say. */
function freeScansLeftLabel(freeLeft: number | null): string | null {
    if (freeLeft === null || freeLeft <= 0) return null;
    if (freeLeft === 1) return translateUiString('1 free scan left');
    return fillTokens(translateUiString('{count} free scans left'), { '{count}': String(freeLeft) });
}

function scanErrorMessage(err: unknown): string {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'PRO_REQUIRED') return 'Screenshot scanning requires Stash Pro.';
    if (msg === 'RATE_LIMIT' || msg.includes('429')) return 'The AI is a bit busy right now — try again in a minute.';
    if (msg === 'AUTH_ERROR') return 'Session expired — please sign out and back in.';
    if (msg === 'SERVER_CONFIG') return 'AI service is not configured on the server.';
    if (msg.includes('too large')) return msg;
    return 'Could not read those screenshots. Check your connection and try again.';
}

export default function ScanExpensesScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { currencyCode, currencySymbol } = useCurrency();
    const { isOnline } = useNetwork();
    const { open: openCamera, cameraElement } = useStashCamera();
    const reduceMotion = useReducedMotion();
    const { openPaywall } = useProStatus();
    const access = useScanAccess();
    const { isPro: accessIsPro, refresh: refreshAccess } = access;
    const { from } = useLocalSearchParams<{ from?: string }>();
    const fromLog = from === 'log';
    const leavingRef = useRef(false);
    // The most free scans this visit can have left, from what the server told
    // the scan itself: one spent (rows came back) or none (PRO_REQUIRED). The
    // allowance re-read can fail and fall back to the pre-scan cache, so this
    // keeps a spent scan from coming back as "1 free scan left".
    const [freeLeftCeiling, setFreeLeftCeiling] = useState<number | null>(null);
    const freeLeft = freeLeftCeiling === null
        ? access.freeLeft
        : Math.min(access.freeLeft ?? freeLeftCeiling, freeLeftCeiling);
    const canScan = access.isPro || (freeLeft ?? 0) > 0;

    const [step, setStep] = useState<Step>('pick');
    const [screenshots, setScreenshots] = useState<PickedScreenshot[]>([]);
    const [rows, setRows] = useState<ReviewRow[]>([]);
    const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
    const [result, setResult] = useState<ApplyResult | null>(null);
    // The balance the bank app showed in the screenshots, when the scan read
    // one. Reset with every new scan and with the screen.
    const [bankBalance, setBankBalance] = useState<ScanBalance | null>(null);
    // True when every row that was saved went to the main account (the wallet),
    // the only account the scanned balance can be compared with.
    const [savedAllToWallet, setSavedAllToWallet] = useState(true);
    // The "Match my bank" card: hidden by "Not now", replaced once matched.
    const [matchDismissed, setMatchDismissed] = useState(false);
    const [matchSaving, setMatchSaving] = useState(false);
    const [matchDone, setMatchDone] = useState(false);
    const [matchError, setMatchError] = useState<string | null>(null);
    // Which row's picker sheet is open (id), and which kind.
    const [pickerRow, setPickerRow] = useState<{ id: string; kind: 'account' | 'category' | 'date' } | null>(null);
    // Post-scan subscription reconcile queue + the rows held back until it resolves.
    const [reconcileItems, setReconcileItems] = useState<ReconcileItem[]>([]);
    const [pendingPrepared, setPendingPrepared] = useState<ReviewRow[] | null>(null);
    /** Lowercased merchants handled in the reconcile sheet — kept until save succeeds. */
    const [handledMerchants, setHandledMerchants] = useState<string[]>([]);
    /** Ids of prepared rows already inserted — survives failed save retries. */
    const [insertedIds, setInsertedIds] = useState<Set<string>>(new Set());

    // A "log today" arrival without access hands over to quick add, whenever
    // the pick step is on screen: on arrival, when a later read takes away
    // what the first (cached) read allowed, and when an attempt ends back on
    // pick with nothing left (PRO_REQUIRED, or an empty scan the server failed
    // to refund). The review and done steps are never interrupted.
    const handOffToQuickAdd = fromLog && step === 'pick' && !access.loading && !canScan;
    useEffect(() => {
        if (!handOffToQuickAdd || leavingRef.current) return;
        leavingRef.current = true;
        // Pop back to the screen underneath (usually Home) rather than
        // replacing: a replace would mount a second copy of the tabs. A cold
        // deep link has nothing underneath, so it lands on Home instead.
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)');
        requestQuickExpenseOpen({ entry: 'scanner' });
    }, [handOffToQuickAdd, router]);

    useEffect(() => {
        if (!user?.id) return;
        let cancelled = false;
        fetchBankAccountOptions(user.id, { manualOnly: true }).then((rows) => {
            if (!cancelled) setBankAccounts(rows);
        });
        return () => { cancelled = true; };
    }, [user?.id]);

    // Custom name for the manual balance ("Wallet" until the user names it).
    const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));

    const accountLabelFor = useCallback((id: string | null): string => {
        if (!id) return walletLabel;
        const account = bankAccounts.find((a) => a.id === id);
        return account ? accountDisplayLabel(account) : walletLabel;
    }, [bankAccounts, walletLabel]);

    const handlePickAndScan = useCallback(async (source: 'library' | 'camera' = 'library') => {
        if (!user) return;
        if (!isOnline) {
            Alert.alert('You’re offline', 'Scanning needs an internet connection — reconnect and try again.');
            return;
        }
        const isPro = accessIsPro;
        const freeLeftBefore = freeLeft;
        let attempted = false;
        // Every file the picker or camera wrote to the cache directory for this
        // scan. The screen promises screenshots are discarded, so the finally
        // below deletes them on every path: success, nothing found, an error,
        // or the hand-off to quick add.
        let cacheUris: string[] = [];
        try {
            // Camera path is for a paper statement or another phone's screen;
            // the library path stays the fast route for your own screenshots.
            let picked;
            if (source === 'camera') {
                const shots = await openCamera({
                    mode: 'statement',
                    subject: 'Statement',
                    maxShots: MAX_SCAN_SCREENSHOTS,
                    footnote: 'Photos are read, then discarded — never stored',
                });
                cacheUris = shots.map((shot) => shot.uri);
                if (shots.length === 0) return;
                picked = await readCapturedScreenshots(shots);
            } else {
                picked = await pickTransactionScreenshots();
                cacheUris = picked.map((p) => p.uri);
            }
            // Handed over to quick add while the picker was open: drop it.
            if (picked.length === 0 || leavingRef.current) return;
            setScreenshots(picked);
            setBankBalance(null);
            setStep('scanning');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

            attempted = true;
            const { rows: scanned, balance } = await scanTransactionScreenshotsWithBalance(user.id, picked, currencyCode);
            // A free scan was spent, or refunded when nothing was found.
            if (!isPro) {
                if (scanned.length > 0) setFreeLeftCeiling(Math.max(0, (freeLeftBefore ?? 1) - 1));
                void refreshAccess();
            }
            if (scanned.length === 0) {
                setStep('pick');
                setScreenshots([]);
                Alert.alert(
                    'No transactions found',
                    'We couldn’t read any transactions in those screenshots. Make sure the amounts and names are visible and try again.',
                );
                return;
            }
            setBankBalance(balance);
            setRows(scanned.map((row) => ({
                ...row,
                included: !row.duplicate,
                bankAccountId: null,
                amountText: row.amount.toFixed(2),
            })));
            setStep('review');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } catch (err) {
            setStep('pick');
            setScreenshots([]);
            if (!isPro && err instanceof Error && err.message === 'PRO_REQUIRED') {
                // The free scan is used up. They asked to scan, so the paywall is
                // the intended answer. Behind it: the lock card, or on a "log
                // today" arrival the hand-off to quick add (the paywall is a
                // root modal, so it stays on top while this screen pops).
                setFreeLeftCeiling(0);
                // Cached too: the ceiling above lives only while this screen does.
                await markScanAllowanceSpent(user.id);
                await refreshAccess();
                openPaywall('scanReceipts');
                return;
            }
            // The server refunds a scan that failed.
            if (attempted && !isPro) void refreshAccess();
            Alert.alert('Scan failed', scanErrorMessage(err));
        } finally {
            void deletePickerCacheCopies(cacheUris);
        }
    }, [user, isOnline, currencyCode, openCamera, accessIsPro, freeLeft, refreshAccess, openPaywall]);

    const updateRow = useCallback((id: string, patch: Partial<ReviewRow>) => {
        setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    }, []);

    const setAllAccounts = useCallback((accountId: string | null) => {
        setRows((prev) => prev.map((row) => ({ ...row, bankAccountId: accountId })));
        Haptics.selectionAsync().catch(() => {});
    }, []);

    const includedRows = useMemo(() => rows.filter((r) => r.included), [rows]);

    const includedTotal = useMemo(() => totalOutgoing(includedRows), [includedRows]);

    // Review-step entrance stagger: rows rise + fade in one after another, 160ms
    // apart, capped at 9 slots so a 30-row scan doesn't take forever to land —
    // rows after the ninth animate together with the ninth.
    const rowStaggerDelays = useMemo(() => staggerDelays(9, { step: 160 }), []);
    const lastRowDelay = rowStaggerDelays[Math.min(Math.max(rows.length - 1, 0), 8)];

    // Write the reviewed rows. `handledMerchants` (lowercased) are subscriptions
    // already reconciled in the sheet, so their billing-date auto-advance is
    // skipped inside applyScannedTransactions.
    const commitSave = useCallback(async (
        prepared: ReviewRow[],
        merchantsHandled: string[],
        progress: Set<string>,
    ) => {
        if (!user) return;
        setStep('saving');
        try {
            const applied = await applyScannedTransactions(
                user.id,
                prepared,
                currencySymbol,
                currencyCode,
                {
                    skipAdvanceMerchants: merchantsHandled.length ? new Set(merchantsHandled) : undefined,
                    handledIds: progress,
                    offline: !isOnline,
                    accountCurrencies: Object.fromEntries(bankAccounts.map((a) => [a.id, a.currency])),
                },
            );
            setResult(applied);
            setSavedAllToWallet(prepared.every((row) => row.bankAccountId === null));
            setMatchDismissed(false);
            setMatchSaving(false);
            setMatchDone(false);
            setMatchError(null);
            setHandledMerchants([]);
            setInsertedIds(new Set());
            setStep('done');
            Haptics.notificationAsync(
                applied.failed > 0 || applied.rejected > 0
                    ? Haptics.NotificationFeedbackType.Warning
                    : Haptics.NotificationFeedbackType.Success,
            ).catch(() => {});
        } catch (err) {
            setHandledMerchants(merchantsHandled);
            setInsertedIds(new Set(progress));
            setStep('review');
            const msg = err instanceof Error ? err.message : '';
            Alert.alert('Could not save', msg || 'Something went wrong while saving — nothing may have been logged. Try again.');
        }
    }, [user, currencySymbol, currencyCode, isOnline, bankAccounts]);

    const handleSave = useCallback(async () => {
        if (!user || includedRows.length === 0) return;

        // Validate edited amounts before committing anything.
        const prepared: ReviewRow[] = [];
        for (const row of includedRows) {
            const amount = parseMoneyInput(row.amountText, currencyCode);
            if (isNaN(amount) || amount <= 0) {
                Alert.alert('Invalid amount', `"${row.merchant}" has an invalid amount — fix it or exclude the row.`);
                return;
            }
            if (!row.merchant.trim()) {
                Alert.alert('Missing name', 'One of the included rows has no name — fix it or exclude the row.');
                return;
            }
            prepared.push({
                ...row,
                amount,
                merchant: row.merchant.trim(),
                isSubscription: row.direction === 'expense'
                    && (row.isSubscription === true || looksLikeSubscription(row.merchant.trim(), row.category)),
            });
        }

        Keyboard.dismiss();

        // Before logging, reconcile anything the scanner flagged as a recurring
        // subscription: offer to track new ones, and fix mismatched billing dates.
        const subRows = prepared.filter((r) => r.isSubscription);
        if (subRows.length > 0) {
            try {
                const subs = await fetchReconcileSubscriptions(user.id);
                const queue: ReconcileItem[] = [];
                const seenMerchants = new Set<string>();
                for (const r of subRows) {
                    const norm = normalizeMerchant(r.merchant);
                    if (seenMerchants.has(norm)) continue;
                    seenMerchants.add(norm);
                    const { action, match } = classifyScannedSubscription(
                        { merchant: r.merchant, dateISO: r.dateISO },
                        subs,
                    );
                    if (action === 'match') continue; // tracked + date lines up → nothing to ask
                    queue.push({
                        key: r.id,
                        merchant: r.merchant,
                        amount: r.amount,
                        category: r.category,
                        dateISO: r.dateISO,
                        suggestedCycle: r.suggestedCycle,
                        action,
                        match: match ?? undefined,
                        sourceBankAccountId: r.bankAccountId,
                    });
                }
                if (queue.length > 0) {
                    setPendingPrepared(prepared);
                    setReconcileItems(queue);
                    return; // reconcile sheet takes over → commitSave on complete
                }
            } catch {
                // Couldn't read existing subscriptions — skip prompting, just save.
            }
        }

        await commitSave(prepared, handledMerchants, insertedIds);
    }, [user, includedRows, commitSave, handledMerchants, insertedIds, currencyCode]);

    const resetForAnotherScan = useCallback(() => {
        setScreenshots([]);
        setRows([]);
        setResult(null);
        setBankBalance(null);
        setSavedAllToWallet(true);
        setMatchDismissed(false);
        setMatchSaving(false);
        setMatchDone(false);
        setMatchError(null);
        setHandledMerchants([]);
        setInsertedIds(new Set());
        setStep('pick');
    }, []);

    // One tap sets Stash's balance to the bank's, through the same check-in as
    // the Home balance sheet. Throws nothing: a failure leaves the card up with
    // one line saying what to do.
    const handleMatchBank = useCallback(async (bankAmount: number) => {
        if (!user || matchSaving) return;
        setMatchSaving(true);
        setMatchError(null);
        try {
            await saveBalanceCheckIn(user.id, bankAmount, 'scan');
            setMatchDone(true);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } catch (err) {
            setMatchError(err instanceof PendingSpendsError
                ? 'Some spends are still saving. Try again in a moment.'
                : 'Couldn’t save your balance. Check your connection and try again.');
        } finally {
            setMatchSaving(false);
        }
    }, [user, matchSaving]);

    const cancelReconcile = useCallback(() => {
        setReconcileItems([]);
        setPendingPrepared(null);
        setStep('review');
    }, []);

    const dateFromISO = useCallback((dateISO: string): Date => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO);
        if (!m) return new Date();
        return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    }, []);

    const isoFromDate = useCallback((date: Date): string => {
        const y = date.getFullYear();
        const mo = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${mo}-${d}`;
    }, []);

    const activePickerRow = pickerRow ? rows.find((r) => r.id === pickerRow.id) ?? null : null;

    // Pro/allowance unread, or a "log today" arrival on its way to quick add:
    // a neutral spinner, never a flash of the lock card.
    const accessPending = step === 'pick' && (access.loading || handOffToQuickAdd);
    // Once a scan has started the gate stays open, so spending the free scan
    // never swaps the review for the lock card.
    const scanOpen = canScan || step !== 'pick';
    const freeLeftLabel = access.isPro ? null : freeScansLeftLabel(freeLeft);

    // Done step: does Stash's balance now agree with the bank's? (Pure: see
    // lib/scanBalanceMatch.ts for every case that shows nothing.)
    const balanceMatch = result
        ? decideBalanceMatch({
            bank: bankBalance,
            walletCurrencyCode: currencyCode,
            walletBalanceAfter: result.walletBalanceAfter,
            allToWallet: savedAllToWallet,
            queued: result.queued,
            walletUpdateFailed: result.walletUpdateFailed,
        })
        : { kind: 'none' as const };
    const matchOfferVisible = balanceMatch.kind === 'offer' && !matchDismissed && !matchDone;
    const money = (n: number) => `${n < 0 ? '−' : ''}${currencySymbol}${Math.abs(n).toFixed(2)}`;

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            {/* Header */}
            <View style={styles.header}>
                <Pressable
                    ph-label="scan.back"
                    onPress={() => router.back()}
                    style={styles.headerBtn}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft color={COLORS.text} size={22} />
                </Pressable>
                <View style={styles.headerTitleWrap}>
                    <ScanLine color={COLORS.emerald} size={18} />
                    <Text style={styles.headerTitle}>Scan Transactions</Text>
                </View>
                <View style={styles.headerBtn} />
            </View>

            {accessPending ? (
                <View style={styles.centerWrap} testID="scan-access-pending">
                    <ActivityIndicator color={COLORS.emerald} />
                </View>
            ) : (
            <ProGate featureKey="scanReceipts" isPro={scanOpen}>
                {step === 'pick' && (
                    <ScrollView contentContainerStyle={styles.pickContent} showsVerticalScrollIndicator={false}>
                        <View style={styles.heroRing}>
                            <Camera color={COLORS.emerald} size={34} strokeWidth={1.6} />
                        </View>
                        <Text style={styles.heroTitle}>Catch up in one scan</Text>
                        <Text style={styles.heroBody}>
                            Upload screenshots of your bank app’s transaction list at the end of the day.
                            The AI reads them, you review, and everything lands in your activity with
                            balances updated.
                        </Text>

                        <View style={styles.tipCard}>
                            <View style={styles.tipRow}>
                                <Images size={15} color={COLORS.emerald} />
                                <Text style={styles.tipText}>Up to {MAX_SCAN_SCREENSHOTS} screenshots per scan — overlapping scrolls are fine, repeats get spotted.</Text>
                            </View>
                            <View style={styles.tipRow}>
                                <Sparkles size={15} color={COLORS.emerald} />
                                <Text style={styles.tipText}>Names, amounts and dates are picked out automatically — you can edit anything before saving.</Text>
                            </View>
                            <View style={styles.tipRow}>
                                <ShieldCheck size={15} color={COLORS.emerald} />
                                <Text style={styles.tipText}>Screenshots are analyzed and discarded — never stored.</Text>
                            </View>
                        </View>

                        {freeLeftLabel && (
                            <Text style={styles.freeLeft} translate={false}>{freeLeftLabel}</Text>
                        )}
                        <Pressable ph-label="scan.choose" style={styles.primaryBtn} onPress={() => handlePickAndScan('library')} accessibilityRole="button" accessibilityLabel="Choose screenshots to scan">
                            <Images size={18} color="#000000" />
                            <Text style={styles.primaryBtnText}>Choose Screenshots</Text>
                        </Pressable>
                        <Pressable ph-label="scan.camera" style={styles.secondaryBtn} onPress={() => handlePickAndScan('camera')} accessibilityRole="button" accessibilityLabel="Photograph a statement with the camera">
                            <Text style={styles.secondaryBtnText}>Or photograph a paper statement</Text>
                        </Pressable>
                        {!isOnline && (
                            <Text style={styles.offlineHint}>You’re offline — scanning needs a connection.</Text>
                        )}

                        {/* This screen LOGS transactions. Building a budget and
                            detecting subscriptions is the statement flow's job —
                            cross-link so nobody scans here expecting that. */}
                        <Pressable
                            ph-label="scan.statement-instead"
                            style={styles.statementLink}
                            onPress={() => router.push('/import' as never)}
                            accessibilityRole="button"
                            accessibilityLabel="Scan a bank statement for a budget and subscription detection instead"
                        >
                            <Sparkles size={15} color={COLORS.emerald} />
                            <View style={styles.statementLinkTextWrap}>
                                <Text style={styles.statementLinkTitle}>After a budget or your subscriptions?</Text>
                                <Text style={styles.statementLinkBody}>Scan statement screenshots instead — Atlas builds a budget and finds recurring payments.</Text>
                            </View>
                        </Pressable>
                    </ScrollView>
                )}

                {step === 'scanning' && (
                    <View style={styles.centerWrap}>
                        {/* B2 — emerald beam reads the screenshot, chips detach */}
                        <ReadingTransactions />
                        <Text style={styles.scanningTitle}>Reading your transactions…</Text>
                        <Text style={styles.scanningHint}>
                            {screenshots.length === 1 ? '1 screenshot' : `${screenshots.length} screenshots`} · usually takes a few seconds
                        </Text>
                    </View>
                )}

                {(step === 'review' || step === 'saving') && (
                    <>
                        <KeyboardAvoidingView
                            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                            style={styles.keyboardAvoider}
                        >
                            <ScrollView
                                contentContainerStyle={styles.reviewContent}
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                            >
                                <Text style={styles.reviewCount}>
                                    Found {rows.length} transaction{rows.length === 1 ? '' : 's'} — tap any detail to edit.
                                </Text>

                                {/* Default account applied to all expense rows */}
                                {bankAccounts.length > 0 && (
                                    <View style={styles.allAccountsBlock}>
                                        <Text style={styles.label}>Pay everything from</Text>
                                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.accountChipRow} keyboardShouldPersistTaps="handled">
                                            <Pressable style={styles.accountChip} onPress={() => setAllAccounts(null)} accessibilityRole="button">
                                                <Text style={styles.accountChipText}>{walletLabel}</Text>
                                            </Pressable>
                                            {bankAccounts.map((account) => (
                                                <Pressable key={account.id} style={styles.accountChip} onPress={() => setAllAccounts(account.id)} accessibilityRole="button">
                                                    <Text style={styles.accountChipText} numberOfLines={1}>{accountDisplayLabel(account)}</Text>
                                                </Pressable>
                                            ))}
                                        </ScrollView>
                                        <Text style={styles.allAccountsHint}>Sets every expense at once — you can still change rows individually below.</Text>
                                    </View>
                                )}

                                {rows.map((row, rowIndex) => {
                                    const categoryDef = CATEGORIES.find((c) => c.name === row.category);
                                    const rowDelay = rowStaggerDelays[Math.min(rowIndex, 8)];
                                    return (
                                        <Animated.View
                                            key={row.id}
                                            entering={reduceMotion ? undefined : FadeInDown.duration(280).delay(rowDelay)}
                                            style={[styles.rowCard, !row.included && styles.rowCardExcluded]}
                                        >
                                            <View style={styles.rowTop}>
                                                <Pressable
                                                    onPress={() => {
                                                        updateRow(row.id, { included: !row.included });
                                                        Haptics.selectionAsync().catch(() => {});
                                                    }}
                                                    style={[styles.includeToggle, row.included && styles.includeToggleOn]}
                                                    accessibilityRole="checkbox"
                                                    accessibilityState={{ checked: row.included }}
                                                    accessibilityLabel={`${translateUiString('Include')} ${row.merchant}`}
                                                    hitSlop={8}
                                                >
                                                    {row.included && (
                                                        <Animated.View entering={reduceMotion ? undefined : ZoomIn.springify().stiffness(400).damping(28).mass(0.8)}>
                                                            <Check size={14} color="#000000" strokeWidth={3} />
                                                        </Animated.View>
                                                    )}
                                                </Pressable>
                                                <TextInput
                                                    style={styles.merchantInput}
                                                    value={row.merchant}
                                                    onChangeText={(text) => updateRow(row.id, { merchant: text })}
                                                    maxLength={60}
                                                    placeholder="Name"
                                                    placeholderTextColor={COLORS.textFaint}
                                                    editable={step === 'review'}
                                                />
                                                <View style={styles.amountWrap}>
                                                    {/* Tap the sign to flip expense ↔ income when the AI misreads direction. */}
                                                    <Pressable
                                                        style={[styles.signToggle, row.direction === 'income' && styles.signToggleIncome]}
                                                        onPress={() => {
                                                            updateRow(row.id, { direction: row.direction === 'income' ? 'expense' : 'income' });
                                                            Haptics.selectionAsync().catch(() => {});
                                                        }}
                                                        disabled={step !== 'review'}
                                                        hitSlop={8}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={row.direction === 'income'
                                                            ? `${row.merchant}: money in. Tap to mark as money out`
                                                            : `${row.merchant}: money out. Tap to mark as money in`}
                                                    >
                                                        <Text style={[styles.amountSign, row.direction === 'income' && styles.amountSignIncome]}>
                                                            {row.direction === 'income' ? '+' : '−'}{currencySymbol}
                                                        </Text>
                                                    </Pressable>
                                                    <TextInput
                                                        style={styles.amountInput}
                                                        value={row.amountText}
                                                        onChangeText={(text) => updateRow(row.id, { amountText: text })}
                                                        keyboardType="decimal-pad"
                                                        editable={step === 'review'}
                                                    />
                                                </View>
                                            </View>

                                            <View style={styles.rowMeta}>
                                                <Pressable
                                                    style={styles.metaPill}
                                                    onPress={() => setPickerRow({ id: row.id, kind: 'category' })}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`${translateUiString('Category:')} ${row.category}. ${translateUiString('Tap to change')}`}
                                                >
                                                    <Text style={styles.metaPillText}>{categoryDef?.emoji ?? '📦'} {row.category}</Text>
                                                    <ChevronDown size={12} color={COLORS.textMuted} />
                                                </Pressable>
                                                <Pressable
                                                    style={styles.metaPill}
                                                    onPress={() => setPickerRow({ id: row.id, kind: 'account' })}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`${translateUiString(row.direction === 'income' ? 'Paid into:' : 'Pay from:')} ${accountLabelFor(row.bankAccountId)}. ${translateUiString('Tap to change')}`}
                                                >
                                                    {row.direction === 'income' && (
                                                        <ArrowDownLeft size={12} color={COLORS.emerald} />
                                                    )}
                                                    <Text style={styles.metaPillText} numberOfLines={1}>{accountLabelFor(row.bankAccountId)}</Text>
                                                    <ChevronDown size={12} color={COLORS.textMuted} />
                                                </Pressable>
                                                <Pressable
                                                    style={styles.metaPill}
                                                    onPress={() => setPickerRow({ id: row.id, kind: 'date' })}
                                                    disabled={step !== 'review'}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`${translateUiString('Date:')} ${row.dateISO}. ${translateUiString('Tap to change')}`}
                                                >
                                                    <Text style={styles.metaPillText}>{row.dateISO}</Text>
                                                    <ChevronDown size={12} color={COLORS.textMuted} />
                                                </Pressable>
                                            </View>

                                            {row.duplicate && (
                                                <View style={styles.dupeStrip}>
                                                    <TriangleAlert size={13} color={COLORS.amber} />
                                                    <Text style={styles.dupeText}>
                                                        {row.duplicateReason === 'history'
                                                            ? 'Looks like something you already logged — excluded for now.'
                                                            : 'Appears twice in your screenshots — excluded for now.'}
                                                    </Text>
                                                </View>
                                            )}
                                            {!row.duplicate && row.similarTo && (
                                                <View style={styles.dupeStrip}>
                                                    <TriangleAlert size={13} color={COLORS.amber} />
                                                    <Text style={styles.dupeText} translate={false}>
                                                        {fillTokens(
                                                            translateUiString('You logged one like this on {date} — untick if it’s the same.'),
                                                            { '{date}': shortDayLabel(row.similarTo, getActiveTranslationLanguage()) },
                                                        )}
                                                    </Text>
                                                </View>
                                            )}
                                            {!row.duplicate && row.confidence < 0.6 && (
                                                <View style={styles.dupeStrip}>
                                                    <TriangleAlert size={13} color={COLORS.amber} />
                                                    <Text style={styles.dupeText}>Hard to read — double-check the name and amount.</Text>
                                                </View>
                                            )}
                                        </Animated.View>
                                    );
                                })}
                            </ScrollView>
                        </KeyboardAvoidingView>

                        {/* Sticky footer CTA */}
                        <View style={styles.footer}>
                            <View style={styles.footerSummary}>
                                <Text style={styles.footerCount}>
                                    {includedRows.length} of {rows.length} selected
                                </Text>
                                <Text style={[styles.footerTotal, includedTotal < 0 && { color: COLORS.emerald }]}>
                                    {includedTotal >= 0 ? '−' : '+'}{currencySymbol}{Math.abs(includedTotal).toFixed(2)}
                                </Text>
                            </View>
                            <Animated.View entering={reduceMotion ? undefined : FadeInUp.duration(300).delay(lastRowDelay + 200)}>
                                <Pressable
                                    ph-label="scan.save"
                                    style={[styles.primaryBtn, (includedRows.length === 0 || (step === 'saving' && reconcileItems.length === 0)) && styles.primaryBtnDisabled]}
                                    onPress={handleSave}
                                    disabled={includedRows.length === 0 || (step === 'saving' && reconcileItems.length === 0)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${translateUiString('Add')} ${includedRows.length} ${translateUiString('transactions')}`}
                                >
                                    {step === 'saving' && reconcileItems.length === 0 ? (
                                        <ActivityIndicator color="#000000" />
                                    ) : (
                                        <Text style={styles.primaryBtnText}>
                                            Add {includedRows.length} Transaction{includedRows.length === 1 ? '' : 's'}
                                        </Text>
                                    )}
                                </Pressable>
                            </Animated.View>
                        </View>
                    </>
                )}

                {step === 'done' && result && (
                    <ScrollView contentContainerStyle={styles.doneContent} showsVerticalScrollIndicator={false}>
                        {/* B3 — chips land, count ticks up, emerald reward + check.
                            Falls back to a static check when nothing inserted. */}
                        {/* Queued rows WILL land (next flush) — they count as added.
                            Rejected rows are kept but won't sync, so they don't. */}
                        {result.inserted + result.queued > 0 ? (
                            <ScanSuccess count={result.inserted + result.queued} />
                        ) : (
                            <>
                                <CheckCircle2 size={56} color={COLORS.amber} strokeWidth={1.5} />
                                <Text style={styles.doneTitle}>Nothing added</Text>
                            </>
                        )}
                        {/* A failed wallet move must not read "£x deducted": say the one true thing. */}
                        {result.walletUpdateFailed && result.queued + result.rejected + result.failed === 0 ? null : (
                            <Text style={styles.doneBody}>
                                {scanResultCopy(
                                    result.walletUpdateFailed ? { ...result, inserted: 0 } : result,
                                    currencySymbol,
                                )}
                            </Text>
                        )}
                        {result.walletUpdateFailed && (
                            <Text style={styles.doneWarn}>Saved, but your balance didn’t update.</Text>
                        )}

                        {/* Match my bank: the scan read the bank's balance and Stash's is
                            different. One primary button; Close steps back while it's up. */}
                        {matchOfferVisible && balanceMatch.kind === 'offer' && (
                            <View style={styles.matchCard}>
                                <Text style={styles.matchTitle} translate={false}>
                                    {fillTokens(translateUiString('Your bank shows {bank}'), { '{bank}': money(balanceMatch.bank) })}
                                </Text>
                                {balanceMatch.stash !== null && (
                                    <Text style={styles.matchBody} translate={false}>
                                        {fillTokens(translateUiString('Stash has {stash}.'), { '{stash}': money(balanceMatch.stash) })}
                                    </Text>
                                )}
                                {matchError && <Text style={styles.matchError}>{matchError}</Text>}
                                <Pressable
                                    ph-label="scan.match-bank"
                                    style={[styles.primaryBtn, matchSaving && styles.primaryBtnDisabled]}
                                    onPress={() => handleMatchBank(balanceMatch.bank)}
                                    disabled={matchSaving}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Match my bank')}
                                >
                                    {matchSaving ? (
                                        <ActivityIndicator color="#000000" />
                                    ) : (
                                        <Text style={styles.primaryBtnText}>Match my bank</Text>
                                    )}
                                </Pressable>
                                {!matchSaving && (
                                    <Pressable
                                        ph-label="scan.match-skip"
                                        style={styles.secondaryBtn}
                                        onPress={() => setMatchDismissed(true)}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.secondaryBtnText}>Not now</Text>
                                    </Pressable>
                                )}
                            </View>
                        )}
                        {matchDone && (
                            <View style={styles.matchLine}>
                                <Check size={15} color={COLORS.emerald} strokeWidth={3} />
                                <Text style={styles.matchLineText}>Balance matched to your bank.</Text>
                            </View>
                        )}
                        {!matchDone && balanceMatch.kind === 'matches' && (
                            <View style={styles.matchLine}>
                                <Text style={styles.matchLineText}>Matches your bank ✓</Text>
                            </View>
                        )}

                        {/* Split-bill handoff — same prefilled create flow the
                            Add Transaction sheet uses, offered per saved expense. */}
                        {result.savedRows.some((r) => r.direction === 'expense') && (
                            <View style={styles.splitCard}>
                                <View style={styles.splitCardHeader}>
                                    <Users size={15} color={COLORS.emerald} />
                                    <Text style={styles.splitCardTitle}>Shared something? Split it</Text>
                                </View>
                                {result.savedRows.filter((r) => r.direction === 'expense').map((row, i) => (
                                    <View key={`${row.merchant}-${i}`} style={styles.splitRow}>
                                        <Text style={styles.splitRowMerchant} numberOfLines={1}>{row.merchant}</Text>
                                        <Text style={styles.splitRowAmount}>−{currencySymbol}{row.amount.toFixed(2)}</Text>
                                        <Pressable
                                            style={styles.splitRowBtn}
                                            onPress={() => router.push({
                                                pathname: '/split-bill/create',
                                                params: { merchant: row.merchant, amount: row.amount.toFixed(2) },
                                            } as never)}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${translateUiString('Split')} ${row.merchant} ${translateUiString('with friends')}`}
                                        >
                                            <Text style={styles.splitRowBtnText}>Split</Text>
                                        </Pressable>
                                    </View>
                                ))}
                            </View>
                        )}

                        <Pressable
                            style={matchOfferVisible ? styles.secondaryBtn : styles.primaryBtn}
                            onPress={() => router.back()}
                            accessibilityRole="button"
                        >
                            <Text style={matchOfferVisible ? styles.secondaryBtnText : styles.primaryBtnText}>Close</Text>
                        </Pressable>
                        {/* Only while another scan is possible: a spent free scan
                            would turn this into a lock card. */}
                        {canScan && (
                            <Pressable ph-label="scan.again" style={styles.secondaryBtn} onPress={resetForAnotherScan} accessibilityRole="button">
                                <Text style={styles.secondaryBtnText}>Scan more screenshots</Text>
                            </Pressable>
                        )}
                    </ScrollView>
                )}
            </ProGate>
            )}

            {/* Per-row category / account picker */}
            <Modal
                visible={pickerRow !== null}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => setPickerRow(null)}
            >
                <Pressable style={styles.pickerBackdrop} onPress={() => setPickerRow(null)} />
                <View style={styles.pickerSheet}>
                    <View style={styles.pickerHeader}>
                        <Text style={styles.pickerTitle}>
                            {pickerRow?.kind === 'category' ? 'Category' : 'Pay from'}
                        </Text>
                        <Pressable onPress={() => setPickerRow(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close picker">
                            <X size={20} color={COLORS.textMuted} />
                        </Pressable>
                    </View>
                    <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                        {pickerRow?.kind === 'date' && activePickerRow && (
                            <View style={styles.datePickerWrap}>
                                <DateTimePicker
                                    value={dateFromISO(activePickerRow.dateISO)}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    onChange={(_event, date) => {
                                        if (Platform.OS === 'android') setPickerRow(null);
                                        if (date && pickerRow) {
                                            updateRow(pickerRow.id, { dateISO: isoFromDate(date) });
                                        }
                                    }}
                                    maximumDate={new Date()}
                                    themeVariant="dark"
                                />
                            </View>
                        )}
                        {pickerRow?.kind === 'category' && (
                            <View style={styles.pickerChipsWrap}>
                                {CATEGORIES.map((cat) => {
                                    const active = activePickerRow?.category === cat.name;
                                    return (
                                        <Pressable
                                            key={cat.name}
                                            style={[styles.pickerChip, active && { backgroundColor: cat.color + '22', borderColor: cat.color }]}
                                            onPress={() => {
                                                if (pickerRow) updateRow(pickerRow.id, { category: cat.name });
                                                setPickerRow(null);
                                            }}
                                        >
                                            <Text style={styles.pickerChipEmoji}>{cat.emoji}</Text>
                                            <Text style={[styles.pickerChipText, active && { color: cat.color }]}>{cat.name}</Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        )}
                        {pickerRow?.kind === 'account' && (
                            <View style={styles.pickerListWrap}>
                                {[null, ...bankAccounts.map((a) => a.id)].map((accountId) => {
                                    const active = activePickerRow?.bankAccountId === accountId;
                                    return (
                                        <Pressable
                                            key={accountId ?? 'wallet'}
                                            style={[styles.pickerListItem, active && styles.pickerListItemActive]}
                                            onPress={() => {
                                                if (pickerRow) updateRow(pickerRow.id, { bankAccountId: accountId });
                                                setPickerRow(null);
                                                Haptics.selectionAsync().catch(() => {});
                                            }}
                                        >
                                            <Text style={[styles.pickerListText, active && { color: COLORS.emerald }]} numberOfLines={1}>
                                                {accountLabelFor(accountId)}
                                            </Text>
                                            {active && <Check size={16} color={COLORS.emerald} />}
                                        </Pressable>
                                    );
                                })}
                            </View>
                        )}
                    </ScrollView>
                </View>
            </Modal>

            {/* Post-scan subscription reconcile — walks each flagged sub before saving */}
            {reconcileItems.length > 0 && (
                <ScanSubscriptionReconcile
                    items={reconcileItems}
                    currencySymbol={currencySymbol}
                    onCancel={cancelReconcile}
                    onComplete={(handled) => {
                        const prepared = pendingPrepared;
                        setReconcileItems([]);
                        setPendingPrepared(null);
                        if (prepared) {
                            setHandledMerchants(handled);
                            void commitSave(prepared, handled, insertedIds);
                        }
                    }}
                />
            )}

            {cameraElement}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.bg },
    keyboardAvoider: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    headerBtn: { width: 40, alignItems: 'flex-start', justifyContent: 'center' },
    headerTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold' },

    // ── Pick step ────────────────────────────────────────────────────────────
    pickContent: { padding: 24, paddingTop: 36, alignItems: 'center', gap: 16 },
    heroRing: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: COLORS.emerald + '15',
        borderWidth: 1,
        borderColor: COLORS.emerald + '40',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    heroTitle: { fontSize: 22, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    heroBody: { fontSize: 14, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', textAlign: 'center', lineHeight: 21 },
    tipCard: {
        alignSelf: 'stretch',
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 16,
        gap: 12,
        marginTop: 8,
    },
    statementLink: {
        alignSelf: 'stretch',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 14,
        marginTop: 12,
    },
    statementLinkTextWrap: {
        flex: 1,
        gap: 2,
    },
    statementLinkTitle: {
        color: COLORS.text,
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    statementLinkBody: {
        color: COLORS.textMuted,
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
    },
    tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    tipText: { flex: 1, fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', lineHeight: 19 },
    offlineHint: { fontSize: 13, color: COLORS.amber, fontFamily: 'Inter_400Regular' },
    // Information, not a link: muted body text, never the emerald of the tappable text.
    freeLeft: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', textAlign: 'center' },

    primaryBtn: {
        alignSelf: 'stretch',
        flexDirection: 'row',
        gap: 8,
        backgroundColor: COLORS.emerald,
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
    },
    primaryBtnDisabled: { opacity: 0.5 },
    primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#000000', fontFamily: 'Inter_700Bold' },
    secondaryBtn: { paddingVertical: 12, paddingHorizontal: 16 },
    secondaryBtnText: { fontSize: 14, color: COLORS.emerald, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },

    // ── Scanning step ────────────────────────────────────────────────────────
    centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
    thumbRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
    thumb: {
        width: 52,
        height: 92,
        borderRadius: 8,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    scanningTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold' },
    scanningHint: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },

    // ── Review step ──────────────────────────────────────────────────────────
    reviewContent: { padding: 16, gap: 12, paddingBottom: 24 },
    reviewCount: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', marginLeft: 4 },
    label: { fontSize: 13, color: COLORS.text, fontWeight: '600', fontFamily: 'Inter_600SemiBold', marginLeft: 4 },
    allAccountsBlock: { gap: 8 },
    accountChipRow: { gap: 8, paddingRight: 16 },
    accountChip: {
        maxWidth: 220,
        backgroundColor: COLORS.surface,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    accountChipText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    allAccountsHint: { fontSize: 11, color: COLORS.textFaint, fontFamily: 'Inter_400Regular', marginLeft: 4 },

    rowCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
        gap: 10,
    },
    rowCardExcluded: { opacity: 0.55 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    includeToggle: {
        width: 24,
        height: 24,
        borderRadius: 7,
        borderWidth: 1.5,
        borderColor: COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    includeToggleOn: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
    merchantInput: {
        flex: 1,
        fontSize: 15,
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        paddingVertical: Platform.OS === 'ios' ? 4 : 0,
    },
    amountWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    signToggle: {
        backgroundColor: COLORS.rose + '14',
        borderWidth: 1,
        borderColor: COLORS.rose + '40',
        borderRadius: 7,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    signToggleIncome: {
        backgroundColor: COLORS.emerald + '14',
        borderColor: COLORS.emerald + '40',
    },
    amountSign: { fontSize: 15, color: COLORS.rose, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    amountSignIncome: { color: COLORS.emerald },
    amountInput: {
        minWidth: 56,
        fontSize: 15,
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textAlign: 'right',
        paddingVertical: Platform.OS === 'ios' ? 4 : 0,
    },
    rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    metaPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        maxWidth: 180,
        backgroundColor: COLORS.field,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: COLORS.borderSoft,
    },
    metaPillText: { fontSize: 12, color: COLORS.textMuted, fontFamily: 'Inter_500Medium', fontWeight: '500', flexShrink: 1 },
    datePickerWrap: { marginTop: 4 },
    dupeStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: COLORS.amber + '15',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
    },
    dupeText: { flex: 1, fontSize: 12, color: COLORS.amber, fontFamily: 'Inter_400Regular' },

    footer: {
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
        backgroundColor: COLORS.bg,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: Platform.OS === 'ios' ? 4 : 10,
        gap: 8,
    },
    footerSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    footerCount: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    footerTotal: { fontSize: 15, color: COLORS.text, fontWeight: '700', fontFamily: 'Inter_700Bold' },

    // ── Done step ────────────────────────────────────────────────────────────
    doneContent: { padding: 24, paddingTop: 48, alignItems: 'center', gap: 14 },
    doneTitle: { fontSize: 21, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    doneBody: { fontSize: 14, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', textAlign: 'center', lineHeight: 21 },
    doneWarn: { fontSize: 13, color: COLORS.amber, fontFamily: 'Inter_400Regular', textAlign: 'center' },
    matchCard: {
        alignSelf: 'stretch',
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.emerald,
        padding: 16,
        gap: 4,
        alignItems: 'center',
    },
    matchTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    matchBody: { fontSize: 14, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', textAlign: 'center' },
    matchError: { fontSize: 13, color: COLORS.rose, fontFamily: 'Inter_400Regular', textAlign: 'center', marginTop: 4 },
    matchLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    matchLineText: { fontSize: 13, color: COLORS.emerald, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
    splitCard: {
        alignSelf: 'stretch',
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 14,
        gap: 10,
        marginTop: 6,
    },
    splitCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    splitCardTitle: { fontSize: 14, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold' },
    splitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    splitRowMerchant: { flex: 1, fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_500Medium', fontWeight: '500' },
    splitRowAmount: { fontSize: 13, color: COLORS.text, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    splitRowBtn: {
        backgroundColor: COLORS.emerald + '1A',
        borderWidth: 1,
        borderColor: COLORS.emerald + '55',
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 6,
    },
    splitRowBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.emerald, fontFamily: 'Inter_700Bold' },

    // ── Picker modal ─────────────────────────────────────────────────────────
    pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
    pickerSheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        gap: 14,
    },
    pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pickerTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold' },
    pickerChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pickerChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    pickerChipEmoji: { fontSize: 14 },
    pickerChipText: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_500Medium', fontWeight: '500' },
    pickerListWrap: { gap: 6 },
    pickerListItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: COLORS.field,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.borderSoft,
        paddingHorizontal: 14,
        paddingVertical: 13,
    },
    pickerListItemActive: { borderColor: COLORS.emerald },
    pickerListText: { fontSize: 14, color: COLORS.text, fontFamily: 'Inter_500Medium', fontWeight: '500', flexShrink: 1 },
});
