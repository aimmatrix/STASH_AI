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
import { NavigationContext } from '@react-navigation/native';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
    scanTransactionScreenshotsWithBalance, type ApplyProgress, type ApplyResult, type PickedScreenshot,
    CAPTURED_TOO_LARGE_MSG, CAPTURED_UNREADABLE_MSG, SCREENSHOT_TOO_LARGE_MSG, SCREENSHOT_UNREADABLE_MSG,
} from '../lib/scanTransactions';
import { decideBalanceMatch, shortDayLabel } from '../lib/scanBalanceMatch';
import { PendingSpendsError, saveBalanceCheckIn } from '../lib/balanceCheckInSave';
import { scanResultCopy } from '../lib/scanResultCopy';
import { fetchReconcileSubscriptions } from '../lib/scanSubscriptionActions';
import { useSingleFlight } from '../lib/singleFlight';
import { classifyScannedSubscription } from '../lib/subscriptionReconcile';
import { ScanSubscriptionReconcile, type ReconcileItem } from '../components/ScanSubscriptionReconcile';
import { ReadingTransactions } from '../components/animations/ReadingTransactions';
import { ScanSuccess } from '../components/animations/ScanSuccess';
import Animated, { FadeInDown, FadeInUp, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { staggerDelays } from '../lib/motion';
import {
    beginExpenseJourney, classifyExpenseError, noteExpenseEntryPoint,
    type AttemptHandle, type JourneyHandle, type SaveResultInput, type SaveTry,
} from '../lib/expenseJourney';
import { logDelayBucket, safeEmit, type ErrorCode } from '../lib/analyticsPolicy';
import type { CorrectedField } from '../lib/analyticsCatalogue';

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

/**
 * The lock card's body. Each claim is checked in code: the review step shows
 * every row (editable, untickable) before Save writes anything; manual entry
 * (components/ExpenseEntry.tsx, QuickExpenseModal) has no Pro gate.
 */
const LOCK_DESCRIPTION = "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.";

/** The lock card's title, from the server's free-scan total: never a hardcoded number. */
function lockTitle(cap: number | null): string {
    if (cap !== null && cap > 1) return fillTokens(translateUiString("You've used your {count} free scans"), { '{count}': String(cap) });
    if (cap === 1) return translateUiString("You've used your free scan");
    return translateUiString("You've used your free scans");
}

/** "Scan {count} screenshots" / "Scan 1 screenshot", translated. */
function scanPendingLabel(count: number): string {
    if (count === 1) return translateUiString('Scan 1 screenshot');
    return fillTokens(translateUiString('Scan {count} screenshots'), { '{count}': String(count) });
}

/** The lock card's quiet line: the pick the paywall interrupted is still here. */
function pendingKeptLine(count: number): string {
    if (count === 1) return translateUiString('Your screenshot is waiting here.');
    return fillTokens(translateUiString('Your {count} screenshots are waiting here.'), { '{count}': String(count) });
}

/**
 * Screenshots picked for a scan the server then refused with PRO_REQUIRED (a
 * stale cache said a free scan was left). They stay here, with their cache
 * copies, so buying Pro costs one tap instead of a re-pick.
 */
interface PendingScan {
    userId: string;
    picked: PickedScreenshot[];
    cacheUris: string[];
    source: 'library' | 'camera';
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

// ─── Analytics (schema 2): the scanner's expense journey ─────────────────────
// Memory only: nothing below is stored, and only the enums, bands and counts
// of lib/expenseJourney.ts ever leave the device (never a name, amount or date).

/** The expense-domain error_code for a scan failure this screen can name (the message is only inspected here). */
function scanDomainCode(err: unknown): ErrorCode | undefined {
    const msg = err instanceof Error ? err.message : '';
    if (!msg) return undefined;
    if (msg === SCREENSHOT_UNREADABLE_MSG || msg === CAPTURED_UNREADABLE_MSG) return 'image_unreadable';
    if (msg === SCREENSHOT_TOO_LARGE_MSG || msg === CAPTURED_TOO_LARGE_MSG) return 'image_too_large';
    return undefined;
}

/** A scanned row as the AI read it: what "the user corrected it" is measured against. */
type ScannedOriginal = Pick<ScannedTransaction, 'merchant' | 'amount' | 'direction' | 'category' | 'dateISO'>;

/** One save try and what the review changed, from Save to its result (the reconcile sheet can hold it). */
interface ScanSaveTrack {
    journey: JourneyHandle;
    saveTry: SaveTry;
    correctedFields: CorrectedField[];
    rowsExcluded: number;
    duplicatesIncluded: number;
    duplicatesExcluded: number;
}

const CORRECTED_ORDER: readonly CorrectedField[] = ['amount', 'name', 'category', 'date', 'direction'];

/** How the reviewed rows differ from the AI's reading (counts and field names only). Never throws. */
function scanSaveTrack(
    journey: JourneyHandle,
    saveTry: SaveTry,
    rows: readonly ReviewRow[],
    prepared: readonly ReviewRow[],
    originals: ReadonlyMap<string, ScannedOriginal>,
    currencyCode: string,
): ScanSaveTrack {
    const track: ScanSaveTrack = {
        journey, saveTry, correctedFields: [], rowsExcluded: 0, duplicatesIncluded: 0, duplicatesExcluded: 0,
    };
    try {
        const changed = new Set<CorrectedField>();
        for (const row of prepared) {
            const before = originals.get(row.id);
            if (!before) continue;
            // Read back the way the review first showed it, so an untouched amount is never "corrected".
            if (row.amount !== parseMoneyInput(before.amount.toFixed(2), currencyCode)) changed.add('amount');
            if (row.merchant !== before.merchant.trim()) changed.add('name');
            if (row.category !== before.category) changed.add('category');
            if (row.dateISO !== before.dateISO) changed.add('date');
            if (row.direction !== before.direction) changed.add('direction');
        }
        track.correctedFields = CORRECTED_ORDER.filter((f) => changed.has(f));
        track.rowsExcluded = rows.filter((r) => !r.duplicate && !r.included).length;
        track.duplicatesIncluded = rows.filter((r) => r.duplicate && r.included).length;
        track.duplicatesExcluded = rows.filter((r) => r.duplicate && !r.included).length;
    } catch {
        // counts stay 0
    }
    return track;
}

/**
 * A finished save try, from what applyScannedTransactions reported and the rows
 * this call wrote (`landed`: inserted or queued, plus any the server refused).
 * `reportDuplicates` is false once a try of this journey has already counted
 * the duplicate rows the user left out (a double tap saves the same rows twice).
 */
function scanSaveResult(
    applied: ApplyResult,
    landed: readonly ReviewRow[],
    track: ScanSaveTrack,
    reportDuplicates: boolean,
): SaveResultInput {
    const durable = applied.inserted + applied.queued;
    const lost = applied.rejected + applied.failed;
    // Nothing written and nothing lost: an earlier try had already handled every row.
    const outcome: SaveResultInput['outcome'] = durable === 0
        ? (lost === 0 ? 'duplicates_only' : 'failed')
        : lost > 0
            ? 'partial'
            : applied.inserted > 0 && applied.queued > 0
                ? 'mixed'
                : applied.queued > 0 ? 'local_queued' : 'server_confirmed';
    // A row the device could not even store, else one the server refused for good (22xxx/23xxx).
    const errorCode: ErrorCode | undefined = applied.failed > 0 ? 'local_storage' : applied.rejected > 0 ? 'constraint' : undefined;
    // `landed` holds the refused rows too, and which ones they were is not
    // known: with any refused, the saved rows' dates and directions are left out.
    const described = applied.rejected === 0 ? landed : [];
    // Day keys sort as dates: the newest is the last one.
    const days = described.map((r) => r.dateISO).sort();
    const directions = new Set(described.map((r) => r.direction));
    return {
        outcome,
        ...(errorCode && (outcome === 'failed' || outcome === 'partial') ? { errorCode } : {}),
        items: {
            saved: applied.inserted,
            queued: applied.queued,
            notSaved: lost,
            ...(reportDuplicates ? { duplicate: track.duplicatesExcluded } : {}),
        },
        balanceUpdateFailed: applied.walletUpdateFailed === true,
        ...(days.length > 0 ? { logDelayNewest: logDelayBucket(days[days.length - 1]) } : {}),
        ...(days.length > 1 ? { logDelayOldest: logDelayBucket(days[0]) } : {}),
        correctedFields: track.correctedFields,
        rowsExcluded: track.rowsExcluded,
        duplicatesIncluded: track.duplicatesIncluded,
        ...(directions.size > 0 ? { directionMix: directions.size > 1 ? 'mixed' as const : [...directions][0] } : {}),
    };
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
    // The kept pick (see PendingScan). The ref is the truth for handlers and
    // cleanup (synchronous); the state only drives what renders.
    const [pending, setPending] = useState<PendingScan | null>(null);
    const pendingRef = useRef<PendingScan | null>(null);
    const keepPending = useCallback((next: PendingScan | null) => {
        pendingRef.current = next;
        setPending(next);
    }, []);
    // One scan claim per tap, taken in the tap's own tick (state is too late).
    const guardScan = useSingleFlight();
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

    // Analytics (schema 2, lib/expenseJourney.ts): this visit's expense journey,
    // the current scan attempt, the rows as the AI read them, and the save try
    // the reconcile sheet is holding. Refs only: none of it drives the screen.
    const journeyRef = useRef<JourneyHandle | null>(null);
    const attemptRef = useRef<AttemptHandle | null>(null);
    const originalsRef = useRef<ReadonlyMap<string, ScannedOriginal>>(new Map());
    const pendingSaveRef = useRef<ScanSaveTrack | null>(null);
    /** Saves still running (a double tap runs two): the last one to finish ends the journey. */
    const savesInFlightRef = useRef<{ count: number; reachedDone: boolean }>({ count: 0, reachedDone: false });
    /** The journey whose excluded duplicate rows a save try already counted (once per journey). */
    const duplicatesReportedRef = useRef<string | null>(null);
    const unmountedRef = useRef(false);
    const journeyEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const journeyInputsRef = useRef<{ userId: string | null; scanAccess: 'pro' | 'free_left' | 'locked' }>({
        userId: null, scanAccess: 'locked',
    });
    journeyInputsRef.current = {
        userId: user?.id ?? null,
        scanAccess: accessIsPro ? 'pro' : canScan ? 'free_left' : 'locked',
    };
    /** A new scanner journey (or, after a fresh Quick Expense hand-off, that journey continued). */
    const startScannerJourney = useCallback((): JourneyHandle => beginExpenseJourney({
        surface: 'scanner',
        startKind: 'user_open',
        userId: journeyInputsRef.current.userId,
        scanAccess: journeyInputsRef.current.scanAccess,
    }), []);
    // Leaving ends the journey a tick later: StrictMode's dev re-run of this
    // effect cancels that, so only a real unmount ends it (a remount is a new one).
    useEffect(() => {
        unmountedRef.current = false;
        if (journeyEndTimerRef.current) {
            clearTimeout(journeyEndTimerRef.current);
            journeyEndTimerRef.current = null;
        }
        return () => {
            unmountedRef.current = true;
            journeyEndTimerRef.current = setTimeout(() => {
                journeyEndTimerRef.current = null;
                journeyRef.current?.end({ exitVia: 'unmount' });
            }, 0);
        };
    }, []);

    // A kept pick never outlives its account or this screen: its cache copies
    // go when the user id changes and when the screen unmounts.
    useEffect(() => () => {
        const kept = pendingRef.current;
        pendingRef.current = null;
        setPending(null);
        if (kept) void deletePickerCacheCopies(kept.cacheUris);
    }, [user?.id]);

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

    // `resume` scans a pick the paywall interrupted instead of opening the picker.
    const handlePickAndScan = useCallback(async (source: 'library' | 'camera' = 'library', resume?: PendingScan) => {
        if (!user) return;
        // Analytics: one attempt per tap. Back here after the journey ended (the
        // statement cross-link pushed /import over this screen) is a new task:
        // the focus listener below starts it, and this covers a missed focus.
        if (!journeyRef.current || journeyRef.current.isEnded()) journeyRef.current = startScannerJourney();
        const journey = journeyRef.current;
        const attempt = journey.beginAttempt('screenshot_scan');
        attemptRef.current = attempt;
        if (!isOnline) {
            Alert.alert('You’re offline', 'Scanning needs an internet connection — reconnect and try again.');
            journey.stage('gate_offline');
            attempt.captureResult({ outcome: 'blocked', errorCode: 'offline' });
            return;
        }
        const isPro = accessIsPro;
        const freeLeftBefore = freeLeft;
        let attempted = false;
        // Every file the picker or camera wrote to the cache directory for this
        // scan. The screen promises screenshots are discarded, so the finally
        // below deletes them on every path: success, nothing found, an error,
        // or the hand-off to quick add.
        let cacheUris: string[] = resume ? resume.cacheUris : [];
        // PRO_REQUIRED keeps the pick (and its copies) for after the purchase.
        let keepCopies = false;
        let pickedShots: PickedScreenshot[] = [];
        // Analytics: when extraction began, and how many images went (for a failed read).
        let extractStarted = 0;
        let imageCount = 0;
        try {
            journey.stage('picking');
            // Camera path is for a paper statement or another phone's screen;
            // the library path stays the fast route for your own screenshots.
            let picked;
            if (resume) {
                picked = resume.picked;
            } else if (source === 'camera') {
                const shots = await openCamera({
                    mode: 'statement',
                    subject: 'Statement',
                    maxShots: MAX_SCAN_SCREENSHOTS,
                    footnote: 'Photos are read, then discarded — never stored',
                });
                cacheUris = shots.map((shot) => shot.uri);
                if (shots.length === 0) {
                    attempt.captureResult({ outcome: 'cancelled', cancelPoint: 'camera', imageSource: 'camera' });
                    return;
                }
                picked = await readCapturedScreenshots(shots);
            } else {
                picked = await pickTransactionScreenshots();
                cacheUris = picked.map((p) => p.uri);
            }
            // Handed over to quick add while the picker was open: drop it.
            if (picked.length === 0 || leavingRef.current) {
                if (resume) keepPending(null);
                if (!leavingRef.current) attempt.captureResult({ outcome: 'cancelled', cancelPoint: 'picker', imageSource: source });
                return;
            }
            pickedShots = picked;
            setScreenshots(picked);
            setBankBalance(null);
            setStep('scanning');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

            attempted = true;
            journey.stage('extracting');
            extractStarted = Date.now();
            imageCount = picked.length;
            const { rows: scanned, balance, responseShape, droppedInvalid } = await scanTransactionScreenshotsWithBalance(user.id, picked, currencyCode);
            const extractMs = Date.now() - extractStarted;
            // The server answered: a kept pick is spent (its copies go in the finally).
            if (resume) keepPending(null);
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
                // Analytics: nothing found, or a reply the parser could not read (both are [] here).
                attempt.captureResult({
                    outcome: responseShape === 'unparseable' ? 'unparseable' : 'empty',
                    responseShape, droppedInvalid, imageCount, imageSource: source, extractMs,
                });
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
            // Analytics: the rows as read (memory only, for "corrected" at Save) and the attempt's result.
            safeEmit(() => {
                originalsRef.current = new Map(scanned.map((row) => [row.id, {
                    merchant: row.merchant, amount: row.amount, direction: row.direction, category: row.category, dateISO: row.dateISO,
                }]));
                journey.stage('review');
                attempt.captureResult({
                    outcome: 'rows',
                    resultCount: scanned.length,
                    duplicateCount: scanned.filter((row) => row.duplicate).length,
                    lowConfCount: scanned.filter((row) => row.confidence < 0.6).length,
                    droppedInvalid, responseShape, imageCount, imageSource: source, extractMs,
                });
            });
        } catch (err) {
            setStep('pick');
            setScreenshots([]);
            if (!isPro && err instanceof Error && err.message === 'PRO_REQUIRED') {
                // The free scan is used up. They asked to scan, so the paywall is
                // the intended answer. Behind it: the lock card, or on a "log
                // today" arrival the hand-off to quick add (the paywall is a
                // root modal, so it stays on top while this screen pops).
                setFreeLeftCeiling(0);
                // Keep what they picked. Not on a "log today" arrival: that screen
                // pops behind the paywall, so the copies go in the finally below.
                if (!fromLog && !unmountedRef.current && pickedShots.length > 0) {
                    keepCopies = true;
                    keepPending({ userId: user.id, picked: pickedShots, cacheUris, source: resume?.source ?? source });
                }
                // Cached too: the ceiling above lives only while this screen does.
                await markScanAllowanceSpent(user.id);
                await refreshAccess();
                openPaywall('scanReceipts');
                attempt.captureResult({ outcome: 'blocked', errorCode: 'pro_required' });
                return;
            }
            // Any other failure leaves a kept pick where it was (same images, copies
            // untouched) so the primary still reads "Scan N screenshots".
            if (resume && !unmountedRef.current && pendingRef.current === resume) keepCopies = true;
            // The server refunds a scan that failed.
            if (attempted && !isPro) void refreshAccess();
            Alert.alert('Scan failed', scanErrorMessage(err));
            // Analytics: only the closed error_code leaves (the message is inspected, never sent).
            safeEmit(() => {
                if (err instanceof Error && err.message === 'PRO_REQUIRED') {
                    attempt.captureResult({ outcome: 'blocked', errorCode: 'pro_required' });
                    return;
                }
                const code = classifyExpenseError(err, scanDomainCode(err));
                attempt.captureResult({
                    outcome: 'error',
                    errorCode: code.error_code,
                    errorStatus: code.error_status,
                    imageSource: source,
                    ...(attempted ? { imageCount, extractMs: Date.now() - extractStarted } : {}),
                });
            });
        } finally {
            if (!keepCopies) void deletePickerCacheCopies(cacheUris);
        }
    }, [user, isOnline, currencyCode, openCamera, accessIsPro, freeLeft, refreshAccess, openPaywall, startScannerJourney, fromLog, keepPending]);

    // The pick step's one primary when a pick is waiting: scan exactly those.
    const scanKeptPick = useCallback(() => {
        const kept = pendingRef.current;
        if (!kept) return;
        // The pick stays kept until a scan answers (see handlePickAndScan), so
        // a double tap is stopped by the synchronous scan claim, not by clearing it.
        void guardScan(() => handlePickAndScan(kept.source, kept));
    }, [guardScan, handlePickAndScan]);

    // The quiet alternative: drop the kept pick (and its copies), open the picker.
    const chooseDifferent = useCallback(() => {
        const kept = pendingRef.current;
        keepPending(null);
        if (kept) void deletePickerCacheCopies(kept.cacheUris);
        void guardScan(() => handlePickAndScan('library'));
    }, [guardScan, handlePickAndScan, keepPending]);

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
    // `save` (analytics only) is this save try and what the review changed.
    const commitSave = useCallback(async (
        prepared: ReviewRow[],
        merchantsHandled: string[],
        progress: Set<string>,
        save?: ScanSaveTrack,
    ) => {
        if (!user) return;
        setStep('saving');
        // Analytics: written to the journey store at once, so a save the process
        // never finishes reads as unconfirmed at the next launch.
        save?.journey.stage(isOnline ? 'saving_server' : 'saving_local');
        const handledBefore = save ? new Set(progress) : null;
        // This call's row counts as they happen, for a save that throws part-way.
        const rowCounts: ApplyProgress | null = save ? { inserted: 0, queued: 0, rejected: 0, failed: 0 } : null;
        const inFlight = savesInFlightRef.current;
        if (save) inFlight.count += 1;
        /** The last running save ends the journey once one of them reached the done step. */
        const settle = (reachedDone: boolean) => {
            if (!save) return;
            inFlight.count = Math.max(0, inFlight.count - 1);
            if (reachedDone) inFlight.reachedDone = true;
            if (inFlight.count > 0) return;
            if (inFlight.reachedDone) save.journey.end();
            else if (unmountedRef.current) save.journey.end({ exitVia: 'unmount' });
            inFlight.reachedDone = false;
        };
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
                    ...(save?.journey.id && rowCounts
                        ? { analytics: { journeyId: save.journey.id, inputMethod: 'screenshot_scan' as const, progress: rowCounts } }
                        : {}),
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
            // Analytics: this try's result (rows this call wrote), then the journey's end.
            safeEmit(() => {
                if (!save || !handledBefore) return;
                const landed = prepared.filter((row) => progress.has(row.id) && !handledBefore.has(row.id));
                const reportDuplicates = duplicatesReportedRef.current !== save.journey.id;
                duplicatesReportedRef.current = save.journey.id;
                save.saveTry.result(scanSaveResult(applied, landed, save, reportDuplicates));
            });
            settle(true);
        } catch (err) {
            setHandledMerchants(merchantsHandled);
            setInsertedIds(new Set(progress));
            setStep('review');
            const msg = err instanceof Error ? err.message : '';
            Alert.alert('Could not save', msg || 'Something went wrong while saving — nothing may have been logged. Try again.');
            // Analytics: the journey stays open (a retry skips the rows already
            // handled). Only rows this call inserted count as saved; any it
            // queued are queued, and any refused or not stored are not saved.
            safeEmit(() => {
                if (!save || !rowCounts) return;
                save.saveTry.result({
                    outcome: 'failed',
                    errorCode: 'save_threw',
                    items: { saved: rowCounts.inserted, queued: rowCounts.queued, notSaved: rowCounts.rejected + rowCounts.failed },
                });
                save.journey.stage('review');
            });
            settle(false);
        }
    }, [user, currencySymbol, currencyCode, isOnline, bankAccounts]);

    const runSave = useCallback(async () => {
        if (!user || includedRows.length === 0) {
            // Analytics: Save with nothing ticked (the button is disabled then, so this is rare).
            if (user) attemptRef.current?.beginSave().result({ outcome: 'blocked', blockReason: 'nothing_included' });
            return;
        }
        // Analytics: one save try per tap that gets past the single-flight guard
        // below, so `concurrent` should no longer fire here (it stays as the alarm).
        const journey = journeyRef.current;
        const saveTry = attemptRef.current?.beginSave() ?? null;

        // Validate edited amounts before committing anything.
        const prepared: ReviewRow[] = [];
        for (const row of includedRows) {
            const amount = parseMoneyInput(row.amountText, currencyCode);
            if (isNaN(amount) || amount <= 0) {
                Alert.alert('Invalid amount', `"${row.merchant}" has an invalid amount — fix it or exclude the row.`);
                saveTry?.result({ outcome: 'blocked', blockReason: 'invalid_amount' });
                return;
            }
            if (!row.merchant.trim()) {
                Alert.alert('Missing name', 'One of the included rows has no name — fix it or exclude the row.');
                saveTry?.result({ outcome: 'blocked', blockReason: 'missing_name' });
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
        // Analytics (memory only): what the review changed, read here and never in a state updater.
        const save = journey && saveTry
            ? scanSaveTrack(journey, saveTry, rows, prepared, originalsRef.current, currencyCode)
            : undefined;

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
                    // Analytics: the sheet holds this save try until it completes or is cancelled.
                    pendingSaveRef.current = save ?? null;
                    journey?.stage('reconcile');
                    return; // reconcile sheet takes over → commitSave on complete
                }
            } catch {
                // Couldn't read existing subscriptions — skip prompting, just save.
            }
        }

        await commitSave(prepared, handledMerchants, insertedIds, save);
    }, [user, includedRows, rows, commitSave, handledMerchants, insertedIds, currencyCode]);

    // Double-tap guard. `step` only becomes 'saving' inside commitSave (after the
    // subscription lookup), and it is state, so two same-tick taps both ran the
    // save and inserted the batch twice with fresh external_ids. The claim is
    // synchronous and spans the whole save (lookup, reconcile hand-off, commit,
    // failure alert); it clears in `finally`, so a later tap still retries.
    // `saveBusy` only drives the button's look and a11y state.
    const guardSave = useSingleFlight();
    const [saveBusy, setSaveBusy] = useState(false);
    const handleSave = useCallback(() => guardSave(async () => {
        setSaveBusy(true);
        try {
            await runSave();
        } finally {
            setSaveBusy(false);
        }
    }), [guardSave, runSave]);
    const saveInFlight = saveBusy || (step === 'saving' && reconcileItems.length === 0);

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
        // Analytics: "Scan more" is a new task (the last journey ended at the done step).
        journeyRef.current?.end();
        attemptRef.current = null;
        originalsRef.current = new Map();
        noteExpenseEntryPoint('scan_again');
        journeyRef.current = startScannerJourney();
    }, [startScannerJourney]);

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
        // Analytics: the save try the sheet held ends here; the user is back on review.
        pendingSaveRef.current?.saveTry.result({ outcome: 'cancelled', cancelPoint: 'reconcile' });
        pendingSaveRef.current?.journey.stage('review');
        pendingSaveRef.current = null;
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
    // "Used" only when known: a free count of 0 (the server's, or the PRO_REQUIRED
    // ceiling) on an account that was given scans. Unknown (offline, no cache) or
    // a server with no free scans keeps the catalog copy, which claims nothing.
    const usedUp = !access.isPro && freeLeft === 0 && access.cap !== 0;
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

    // Analytics: the journey starts once the access check resolves (the user
    // can see the scanner, or its lock card), once per visit; a "log today"
    // arrival on its way to quick add never starts one.
    const accessResolved = !accessPending;
    useEffect(() => {
        if (!accessResolved || journeyRef.current) return;
        journeyRef.current = startScannerJourney();
    }, [accessResolved, startScannerJourney]);
    // The lock card is a gate (pro_gate_viewed itself is unchanged).
    const lockCardShown = accessResolved && !scanOpen;
    useEffect(() => {
        if (lockCardShown) journeyRef.current?.stage('gate_pro');
    }, [lockCardShown]);
    // Back on this screen after its journey ended while it stayed mounted
    // underneath (the statement cross-link pushes /import over it): the pick
    // step is on screen again, so that is a new journey. useContext never
    // throws; with no navigator there is simply no focus to hear.
    const navigation = useContext(NavigationContext);
    const restartOnFocusRef = useRef<() => void>(() => {});
    restartOnFocusRef.current = () => {
        if (!accessResolved || step !== 'pick' || !journeyRef.current?.isEnded()) return;
        journeyRef.current = startScannerJourney();
        if (lockCardShown) journeyRef.current.stage('gate_pro');
    };
    useEffect(() => {
        if (!navigation) return undefined;
        let unsubscribe: (() => void) | undefined;
        try {
            unsubscribe = navigation.addListener('focus', () => safeEmit(() => restartOnFocusRef.current()));
        } catch {
            unsubscribe = undefined;
        }
        return () => {
            try {
                unsubscribe?.();
            } catch {
                // never reaches the screen
            }
        };
    }, [navigation]);

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            {/* Header */}
            <View style={styles.header}>
                <Pressable
                    ph-label="scan.back"
                    onPress={() => {
                        router.back();
                        journeyRef.current?.end({ exitVia: 'header_back' });
                    }}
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
            <ProGate
                featureKey="scanReceipts"
                isPro={scanOpen}
                title={usedUp ? lockTitle(access.cap ?? null) : undefined}
                description={usedUp ? translateUiString(LOCK_DESCRIPTION) : undefined}
                note={pending && pending.userId === user?.id ? pendingKeptLine(pending.picked.length) : undefined}
            >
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
                        {pending && pending.userId === user?.id ? (
                            <>
                                <Pressable ph-label="scan.kept" style={styles.primaryBtn} onPress={scanKeptPick} accessibilityRole="button" accessibilityLabel={scanPendingLabel(pending.picked.length)}>
                                    <Images size={18} color="#000000" />
                                    <Text style={styles.primaryBtnText} translate={false}>{scanPendingLabel(pending.picked.length)}</Text>
                                </Pressable>
                                <Pressable ph-label="scan.kept-change" style={styles.secondaryBtn} onPress={chooseDifferent} accessibilityRole="button" accessibilityLabel="Choose different screenshots">
                                    <Text style={styles.secondaryBtnText}>Choose different screenshots</Text>
                                </Pressable>
                            </>
                        ) : (
                            <>
                                <Pressable ph-label="scan.choose" style={styles.primaryBtn} onPress={() => guardScan(() => handlePickAndScan('library'))} accessibilityRole="button" accessibilityLabel="Choose screenshots to scan">
                                    <Images size={18} color="#000000" />
                                    <Text style={styles.primaryBtnText}>Choose Screenshots</Text>
                                </Pressable>
                                <Pressable ph-label="scan.camera" style={styles.secondaryBtn} onPress={() => guardScan(() => handlePickAndScan('camera'))} accessibilityRole="button" accessibilityLabel="Photograph a statement with the camera">
                                    <Text style={styles.secondaryBtnText}>Or photograph a paper statement</Text>
                                </Pressable>
                            </>
                        )}
                        {!isOnline && (
                            <Text style={styles.offlineHint}>You’re offline — scanning needs a connection.</Text>
                        )}

                        {/* This screen LOGS transactions. Building a budget and
                            detecting subscriptions is the statement flow's job —
                            cross-link so nobody scans here expecting that. */}
                        <Pressable
                            ph-label="scan.statement-instead"
                            style={styles.statementLink}
                            onPress={() => {
                                router.push('/import' as never);
                                journeyRef.current?.end({ exitVia: 'switched_task', switchedTo: 'statement_import' });
                            }}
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
                                    style={[styles.primaryBtn, (includedRows.length === 0 || saveInFlight) && styles.primaryBtnDisabled]}
                                    onPress={handleSave}
                                    disabled={includedRows.length === 0 || saveInFlight}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${translateUiString('Add')} ${includedRows.length} ${translateUiString('transactions')}`}
                                    accessibilityState={{ disabled: includedRows.length === 0 || saveInFlight, busy: saveInFlight }}
                                >
                                    {saveInFlight ? (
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
                        // Analytics: the save try the sheet held goes on to the commit.
                        const save = pendingSaveRef.current ?? undefined;
                        pendingSaveRef.current = null;
                        setReconcileItems([]);
                        setPendingPrepared(null);
                        if (prepared) {
                            setHandledMerchants(handled);
                            void commitSave(prepared, handled, insertedIds, save);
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
