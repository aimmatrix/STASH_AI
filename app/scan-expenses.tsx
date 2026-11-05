// app/scan-expenses.tsx — "Scan transactions": the bank-app screenshot scanner.
//
// Upload screenshots of a banking app's transaction list, let Gemini extract
// the rows, review/edit them (merchant, amount, category, which account each
// was paid from), then log everything in one tap. Duplicate-looking rows are
// flagged and excluded by default. Pro-gated (scanReceipts), except that a free
// account gets 3 free scans in total (useScanAccess; the server owns the count). `?from=log` (the "log today"
// reminder) never shows the lock card: without access it hands over to quick add.

import * as Haptics from 'expo-haptics';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
    ArrowDownLeft, Camera, Check, CheckCircle2, ChevronDown, ChevronLeft, CreditCard, FileText,
    Landmark, PenLine, PiggyBank, Plus, TriangleAlert, Users, Wallet, X,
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
import { v4 as uuidv4 } from 'uuid';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { useStashCamera } from '../components/StashCamera';
import { useScanAccess } from '../hooks/useScanAccess';
import { markScanAllowanceSpent } from '../lib/scanAllowance';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { requestImportHistoryOpen } from '../lib/dashboardEvents';
import { accountDisplayLabel, accountKindLabel, fetchBankAccountOptions, shortAccountName, type BankAccountOption } from '../lib/accountOptions';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { type ScanBalance, type ScannedTransaction, looksLikeSubscription, normalizeMerchant, totalOutgoing } from '../lib/scanParsing';
import {
    deletePickerCacheCopies,
    applyScannedTransactions, MAX_SCAN_SCREENSHOTS, pickTransactionScreenshots, readCapturedScreenshots,
    scanTransactionScreenshotsWithBalance, type ApplyProgress, type ApplyResult, type PickedScreenshot,
    CAPTURED_TOO_LARGE_MSG, CAPTURED_UNREADABLE_MSG, SCREENSHOT_TOO_LARGE_MSG, SCREENSHOT_UNREADABLE_MSG,
} from '../lib/scanTransactions';
import { useAccess } from '../context/accessValue';
import { isLastDay } from '../lib/access/accessPolicy';
import { noteSavedWork } from '../lib/access/accessNotes';
import { SCAN_EXPIRED_ERROR, classifyScanGateError, mintScanRequestId } from '../lib/scanRequest';
import { decideBalanceMatch, reviewDayLabel, shortDayLabel } from '../lib/scanBalanceMatch';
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
import { countBand, logDelayBucket, safeEmit, type ErrorCode } from '../lib/analyticsPolicy';
import { Analytics } from '../lib/analytics';
import { alreadyCountedIds, firstUseOutcome, loadBalanceAnchor, splitByAnchor, type BalanceAnchor } from '../lib/plan/firstUseScan';
import { updateFirstUse } from '../lib/plan/firstUse';
import { mintCatchUpOperationId } from '../lib/catchUp/ids';
import { clearCatchUpDraft, readCatchUpDraft, writeCatchUpDraft, type DraftRow } from '../lib/catchUpDraft';
import { isCatchUpFlowObserved, noteBatchSaveForUndo, reportCatchUpFlowEvent, type BatchUndoTracker } from '../lib/catchUpSaveEvents';
import { ScanAnchorCard } from '../components/scan/ScanAnchorCard';
import type { CorrectedField } from '../lib/analyticsCatalogue';

// The navy ramp of constants/designTokens (the "Stash AI Screens" redesign),
// adopted for the whole scanner when its pick step was redesigned (2026-10-14).
const COLORS = {
    bg: '#0b1220',
    surface: '#121b2c',
    field: '#0b1220',
    border: 'rgba(148,163,184,0.16)',
    borderSoft: '#222222',
    text: '#FFFFFF',
    textSoft: '#CBD5E1',
    textMuted: '#94A3B8',
    textFaint: '#666666',
    emerald: '#10B981',
    emeraldLight: '#34D399',
    /** Label on a filled emerald surface (designTokens accent.onAccent). */
    onEmerald: '#04140E',
    amber: '#F59E0B',
    rose: '#EF4444',
};

type Step = 'pick' | 'scanning' | 'review' | 'saving' | 'done';

/** Today as a LOCAL 'YYYY-MM-DD' (the review's "Today" / "Yesterday" labels). */
function localTodayISO(now: Date = new Date()): string {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** The account picker's second line, by account kind (English sources; translated at render). */
const KIND_LABEL: Record<string, string> = {
    debit: 'Current account',
    savings: 'Savings account',
    credit: 'Credit card',
    loan: 'Loan',
    account: 'Account',
};

/** The account picker's id for "Pay everything from" (sets every row). */
const ALL_ROWS = '__all__';

/** Wait for the pop back to Home before asking Home to present its statement sheet. */
const STATEMENT_SHEET_AFTER_POP_MS = 450;

/** A scanned row plus the review screen's editable state. */
interface ReviewRow extends ScannedTransaction {
    included: boolean;
    bankAccountId: string | null;
    /** Amount as text while the user edits it. */
    amountText: string;
    /** Catch-up pilot only: this row's stable save identity (lib/scanTransactions.ts ApplyRow.opKey). */
    opKey?: string;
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

/** Shown when another scan still holds this account's last free slot (409 free_scan_pending). */
const SCAN_PENDING_MESSAGE = 'Another scan is still finishing. Try again in a moment.';

/**
 * Errors where "try again with the same screenshots" is the honest answer: the
 * request may or may not have reached the server, and the server dedupes on the
 * request id, so a retry never charges twice. Everything with its own copy
 * (busy AI, expired session, oversize image, Pro wall) is not one of them.
 */
function isRetryableScanError(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : '';
    if (classifyScanGateError(err) === 'pending') return true;
    if (classifyScanGateError(err) !== null) return false;
    if (msg === SCAN_EXPIRED_ERROR) return false;
    if (msg === 'RATE_LIMIT' || msg.includes('429') || msg === 'AUTH_ERROR' || msg === 'SERVER_CONFIG' || msg.includes('too large')) return false;
    return true;
}

function scanErrorMessage(err: unknown): string {
    const msg = err instanceof Error ? err.message : '';
    if (classifyScanGateError(err) === 'pending') return SCAN_PENDING_MESSAGE;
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
    // Seven-day access pilot: in the last 24 h of the free week a scan takes a
    // scan_review admission when it starts, so its review can still be saved
    // after the week ends (bounded server-side, ACCEPTANCE A19).
    const pilot = useAccess();
    const scanAdmissionRef = useRef<string | null>(null);
    const { isPro: accessIsPro, refresh: refreshAccess, applyServerCount } = access;
    const { from, resume } = useLocalSearchParams<{ from?: string; resume?: string }>();
    const fromLog = from === 'log';
    // Opened from the statement screen's "Just adding transactions?" link: its
    // own "Analyse statement" link goes back there instead of stacking another.
    const fromStatement = from === 'statement';
    // The vNext first-use task (Home's first-use card or pill): rows already in
    // the balance the plan started from are saved as history, never taken off
    // twice (lib/plan/firstUseScan.ts). Every other entry saves as it always has.
    const firstUse = from === 'first_use';
    const [anchor, setAnchor] = useState<BalanceAnchor | null>(null);
    /** Until the anchor is known, nothing saves: a row could be taken off twice. Bounded (ANCHOR_READ_DEADLINE_MS). */
    const [anchorLoading, setAnchorLoading] = useState(firstUse);
    /** Bumped by "Scan more": a balance match in between re-anchors the next batch. */
    const [anchorToken, setAnchorToken] = useState(0);
    /** The anchor-day question: were those rows already in the balance? null = unanswered. */
    const [sameDayIncluded, setSameDayIncluded] = useState<boolean | null>(null);
    useEffect(() => {
        if (!firstUse || !user?.id) { setAnchorLoading(false); return; }
        let alive = true;
        setAnchorLoading(true);
        void loadBalanceAnchor(user.id).then((found) => {
            if (!alive) return;
            setAnchor(found);
            setAnchorLoading(false);
        });
        return () => { alive = false; };
    }, [firstUse, user?.id, anchorToken]);
    const leavingRef = useRef(false);
    // The count shown is the SERVER's (access.freeLeft): a scan response carries
    // `free_scan` and the hook takes it as is, so a refund, a charged failure or
    // a replay can never drift from what the server holds. This ceiling is only
    // a fallback for two cases where no server number is available: a 402 (none
    // left) and an older server whose scan response has no `free_scan` (cap 1
    // there: a scan that returned rows spent it). It is cleared the moment the
    // server gives a number.
    const [freeLeftCeiling, setFreeLeftCeiling] = useState<number | null>(null);
    // Bumped whenever a ceiling is set, so a slow re-read can only clear the
    // ceiling it was started for, never a newer one.
    const ceilingGenRef = useRef(0);
    const setCeiling = useCallback((n: number) => {
        ceilingGenRef.current += 1;
        setFreeLeftCeiling(n);
        return ceilingGenRef.current;
    }, []);
    // The ceiling is a stand-in until the server speaks. A live re-read that
    // reached the server and found scans left wins over it (the old proxy's
    // monthly refund-loop limit answers 402 while scans remain), so the lock
    // card never claims "used" over a server count.
    const reReadAfterCeiling = useCallback(async (gen: number) => {
        const fresh = await refreshAccess();
        if (fresh && (fresh.freeLeft ?? 0) > 0 && ceilingGenRef.current === gen) setFreeLeftCeiling(null);
    }, [refreshAccess]);
    // Synchronous claim for "a scan attempt is running" (the picker included):
    // `step` is state and lags a same-tick double tap, which would open two
    // pickers or send two requests.
    const scanBusyRef = useRef(false);
    // The images of the last attempt and the request id they were sent under,
    // kept only while a retry is on offer (network drop, timeout, 5xx, pending).
    // A retry reuses the SAME id, so the server answers instead of charging again.
    const pendingScanRef = useRef<{ images: PickedScreenshot[]; requestId: string; source: 'library' | 'camera' } | null>(null);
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

    // Catch-up check-ins (flag off: every line below is inert). The review is kept on this phone so
    // "Resume review" can bring it back, and a durable save is reported once per batch.
    // Observed = the flag is on and the catch-up controller is listening (lib/catchUpSaveEvents.ts), so with it off this is null.
    const catchUpUserId = isCatchUpFlowObserved() && user?.id && user.is_anonymous !== true ? user.id : null;
    /** One id for this batch's check-in fact: a retry of the same save reuses it, "Scan more" starts a new one. */
    const catchUpBatchIdRef = useRef<string | null>(null);
    const catchUpBatchId = () => (catchUpBatchIdRef.current ??= mintCatchUpOperationId());
    /**
     * This batch's rows that reached the server, by idempotency key, for the catch-up sheet's Undo. `unsure` = a row of
     * the batch went to this phone's queue or was refused, so the batch is not offered as one Undo (Activity removes rows).
     */
    const catchUpBatchRowsRef = useRef<BatchUndoTracker>({ keys: new Set(), unsure: false });
    useEffect(() => {
        if (!catchUpUserId || step !== 'review') return;
        // Rows already saved by an earlier try of this review are not part of what is still unsaved.
        void writeCatchUpDraft(catchUpUserId, rows.filter((row) => !insertedIds.has(row.id)) as unknown as DraftRow[]);
    }, [catchUpUserId, step, rows, insertedIds]);
    useEffect(() => {
        if (!catchUpUserId || resume !== '1') return;
        let alive = true;
        void readCatchUpDraft(catchUpUserId).then((draft) => {
            if (!alive || !draft) return;
            // A kept row keeps its save identity, so rows that landed before the app died dedupe on re-save.
            setRows((draft.rows as unknown as ReviewRow[]).map((row) => (row.opKey ? row : { ...row, opKey: uuidv4() })));
            setStep('review');
        });
        return () => { alive = false; };
    }, [catchUpUserId, resume]);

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

    // `resume` scans a pick the paywall interrupted instead of opening the picker
    // (a new request id: the 402 charged nothing). `retry` re-sends the SAME images
    // under the SAME request id after a network drop / pending answer.
    const handlePickAndScan = useCallback(async (
        source: 'library' | 'camera' = 'library',
        resume?: PendingScan,
        retry?: { images: PickedScreenshot[]; requestId: string },
    ) => {
        if (!user) return;
        // Free Pro (the 14-day pilot): once it has ended, or before it has started,
        // a scan needs Stash Pro. The one right screen opens BEFORE the picker, so
        // nobody picks screenshots for a scan the server would refuse. Only the
        // start / subscribe doors block; "still reading access" lets legacy
        // accounts through (the server stays the authority).
        const premiumDoor = pilot.capabilities.premium;
        if ((premiumDoor === 'start' || premiumDoor === 'subscribe') && !pilot.requireAccess('premium', 'scan_screen')) return;
        // A second tap while a scan (or the picker) is already running is ignored.
        if (scanBusyRef.current) return;
        scanBusyRef.current = true;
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
            scanBusyRef.current = false;
            return;
        }
        const isPro = accessIsPro;
        const freeLeftBefore = freeLeft;
        let attempted = false;
        let requestId = retry?.requestId ?? '';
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
            if (retry) {
                // Same images, same request id: the server dedupes the retry.
                picked = retry.images;
            } else if (resume) {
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
            if (!retry) requestId = mintScanRequestId();
            pendingScanRef.current = { images: picked, requestId, source };
            setScreenshots(picked);
            setBankBalance(null);
            setStep('scanning');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

            attempted = true;
            journey.stage('extracting');
            extractStarted = Date.now();
            imageCount = picked.length;
            // An admission only in the last 24 h (DECISIONS D4): the server caps three per rolling
            // day, and a scan started earlier in the 3 ending days needs none.
            scanAdmissionRef.current = pilot.phase === 'ending_soon' && isLastDay(pilot.grant, pilot.serverNow())
                ? await pilot.requestScanAdmission()
                : null;
            const { rows: scanned, balance, freeScan, responseShape, droppedInvalid } = await scanTransactionScreenshotsWithBalance(
                user.id,
                picked,
                currencyCode,
                {
                    requestId,
                    onRequestIdChange: (id) => {
                        requestId = id;
                        if (pendingScanRef.current) pendingScanRef.current.requestId = id;
                    },
                },
            );
            const extractMs = Date.now() - extractStarted;
            // The server answered: a kept pick is spent (its copies go in the
            // finally), and there is nothing to retry.
            if (resume) keepPending(null);
            pendingScanRef.current = null;
            // A free scan was spent, or refunded when nothing was found: show the
            // server's own count from the response, never one counted here.
            if (!isPro) {
                if (freeScan) {
                    setFreeLeftCeiling(null);
                    applyServerCount(freeScan.remaining, freeScan.cap);
                } else {
                    // Older server (cap 1, no `free_scan`): rows back = the scan was spent.
                    if (scanned.length > 0) {
                        const gen = setCeiling(Math.max(0, (freeLeftBefore ?? 1) - 1));
                        void reReadAfterCeiling(gen);
                    } else {
                        void refreshAccess();
                    }
                }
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
                ...(catchUpUserId ? { opKey: uuidv4() } : {}),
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
            const gate = classifyScanGateError(err);
            if (!isPro && gate === 'exhausted') {
                pendingScanRef.current = null;
                // The free scan is used up. They asked to scan, so the paywall is
                // the intended answer. Behind it: the lock card, or on a "log
                // today" arrival the hand-off to quick add (the paywall is a
                // root modal, so it stays on top while this screen pops).
                const ceilingGen = setCeiling(0);
                // Keep what they picked. Not on a "log today" arrival: that screen
                // pops behind the paywall, so the copies go in the finally below.
                if (!fromLog && !unmountedRef.current && pickedShots.length > 0) {
                    keepCopies = true;
                    keepPending({ userId: user.id, picked: pickedShots, cacheUris, source: resume?.source ?? source });
                }
                // Cached too: the ceiling above lives only while this screen does.
                await markScanAllowanceSpent(user.id);
                await reReadAfterCeiling(ceilingGen);
                openPaywall('scanReceipts');
                attempt.captureResult({ outcome: 'blocked', errorCode: 'pro_required' });
                return;
            }
            // Any other failure leaves a kept pick where it was (same images, copies
            // untouched) so the primary still reads "Scan N screenshots".
            if (resume && !unmountedRef.current && pendingRef.current === resume) keepCopies = true;
            // The server refunds a scan that failed (or holds the slot, or charged
            // it): re-read so the label is the server's number, whichever it was.
            if (attempted && !isPro) void refreshAccess();
            // A retry is only offered while the same images and request id are
            // still in memory; anything else starts again from a fresh pick.
            const keep = attempted && isRetryableScanError(err) ? pendingScanRef.current : null;
            if (!keep) pendingScanRef.current = null;
            if (keep) {
                const isPending = gate === 'pending';
                Alert.alert(
                    isPending ? 'Scan still finishing' : 'Scan failed',
                    scanErrorMessage(err),
                    [
                        { text: 'Cancel', style: 'cancel', onPress: () => { if (pendingScanRef.current === keep) pendingScanRef.current = null; } },
                        { text: 'Try again', onPress: () => { void handlePickAndScanRef.current(keep.source, undefined, keep); } },
                    ],
                );
            } else {
                Alert.alert('Scan failed', scanErrorMessage(err));
            }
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
            scanBusyRef.current = false;
            if (!keepCopies) void deletePickerCacheCopies(cacheUris);
        }
    }, [user, isOnline, currencyCode, openCamera, accessIsPro, freeLeft, refreshAccess, reReadAfterCeiling, setCeiling, applyServerCount, openPaywall, startScannerJourney, fromLog, keepPending, pilot]);
    // The retry button lives inside the alert raised by the call it retries.
    const handlePickAndScanRef = useRef<(
        source?: 'library' | 'camera',
        resume?: PendingScan,
        retry?: { images: PickedScreenshot[]; requestId: string },
    ) => Promise<void>>(async () => {});
    handlePickAndScanRef.current = handlePickAndScan;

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
    // First-use mode: where each included row sits against the balance anchor.
    const anchorSplit = useMemo(() => (firstUse && anchor ? splitByAnchor(includedRows, anchor.day) : null), [firstUse, anchor, includedRows]);
    const countedIds = anchorSplit ? alreadyCountedIds(anchorSplit, sameDayIncluded) : null;
    /** The anchor-day question is open (or the anchor is still loading): nothing may be saved yet. */
    const anchorQuestionOpen = (firstUse && anchorLoading) || (!!anchorSplit && anchorSplit.sameDay.length > 0 && sameDayIncluded === null);
    const countedIdsRef = useRef<Set<string> | null>(null);
    countedIdsRef.current = countedIds;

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
                    // Catch-up pilot: the kept review loses a row the moment it lands, not only when the whole save ends.
                    ...(catchUpUserId ? {
                        onRowHandled: () => {
                            void writeCatchUpDraft(catchUpUserId, prepared.filter((row) => !progress.has(row.id)) as unknown as DraftRow[]);
                        },
                    } : {}),
                    offline: !isOnline,
                    accessAdmissionId: scanAdmissionRef.current,
                    accountCurrencies: Object.fromEntries(bankAccounts.map((a) => [a.id, a.currency])),
                    ...(countedIdsRef.current ? { alreadyCountedIds: countedIdsRef.current } : {}),
                    ...(save?.journey.id && rowCounts
                        ? { analytics: { journeyId: save.journey.id, inputMethod: 'screenshot_scan' as const, progress: rowCounts } }
                        : {}),
                },
            );
            setResult(applied);
            // First value and a meaningful return for the free-Pro pilot (EXPERIMENT.md): rows really saved.
            if (applied.inserted + applied.queued > 0) noteSavedWork(user.id, { path: 'scan', action: 'scan_saved' });
            // Catch-up check-ins (flag off: skipped). The rows are durable (committed or queued) by now: report
            // the batch once. Rows the server refused or that could not be stored are "unresolved", so a partial
            // save never reads as caught up. Whatever is left unsaved (rows not stored anywhere) stays a draft.
            if (catchUpUserId) {
                const savedRows = applied.inserted + applied.queued;
                const left = prepared.filter((row) => !progress.has(row.id));
                // Every row of the batch landed live (none queued, none refused): the sheet may offer one Undo for it.
                const undoExternalIds = noteBatchSaveForUndo(catchUpBatchRowsRef.current, applied, prepared, progress);
                void (left.length > 0
                    ? writeCatchUpDraft(catchUpUserId, left as unknown as DraftRow[])
                    : clearCatchUpDraft(catchUpUserId));
                reportCatchUpFlowEvent({
                    type: 'expenses_saved',
                    source: 'scan',
                    savedRows,
                    queuedRows: applied.queued,
                    foundRows: rows.length,
                    duplicateRows: rows.filter((row) => row.duplicate && !row.included).length,
                    unresolvedRows: applied.rejected + applied.failed,
                    dateKeys: prepared.filter((row) => row.direction === 'expense' && progress.has(row.id)).map((row) => row.dateISO),
                    operationId: catchUpBatchId(),
                    txnId: null,
                    linkedOperationId: null,
                    undoExternalIds,
                });
            }
            if (firstUse && applied.inserted + applied.queued > 0) {
                // The first genuine money action of a vNext plan: Home turns its
                // card into "{count} expenses saved." and offers a reminder.
                const count = applied.inserted + applied.queued;
                void updateFirstUse(user.id, { firstAction: {
                    kind: 'scan', count, alreadyCounted: applied.alreadyCounted ?? 0,
                    balanceAfter: applied.walletBalanceAfter, at: new Date().toISOString(),
                } });
                safeEmit(() => {
                    Analytics.setOnboardingFlowVariant('vnext');
                    Analytics.onboardingStepCompleted('first_money_action', { action: 'scan', count_band: countBand(count) });
                });
            }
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
    }, [user, currencySymbol, currencyCode, isOnline, bankAccounts, firstUse, catchUpUserId, rows]);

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
        // First-use mode: the anchor-day rows must be placed before anything saves.
        if (anchorQuestionOpen) return;
        setSaveBusy(true);
        try {
            await runSave();
        } finally {
            setSaveBusy(false);
        }
    }), [guardSave, runSave, anchorQuestionOpen]);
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
        catchUpBatchIdRef.current = null;
        catchUpBatchRowsRef.current = { keys: new Set(), unsure: false };
        // First use: the next batch is placed against a fresh anchor (a balance
        // match just now re-anchors it) and gets its own anchor-day question.
        if (firstUse) {
            setSameDayIncluded(null);
            setAnchorToken((n) => n + 1);
        }
        setStep('pick');
        // Analytics: "Scan more" is a new task (the last journey ended at the done step).
        journeyRef.current?.end();
        attemptRef.current = null;
        originalsRef.current = new Map();
        noteExpenseEntryPoint('scan_again');
        journeyRef.current = startScannerJourney();
    }, [startScannerJourney, firstUse]);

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
    // The kept pick, only for the account that picked it.
    const keptHere = pending && pending.userId === user?.id ? pending : null;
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
    // First-use mode: what this save did to the balance (only when it saved anything).
    const firstUseDone = firstUse && result && !result.walletUpdateFailed ? firstUseOutcome(result) : null;
    const balanceAfterLabel = result?.walletBalanceAfter !== null && result?.walletBalanceAfter !== undefined
        ? money(result.walletBalanceAfter) : translateUiString('unchanged');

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

    // Back arrow and Close: back when there is a screen underneath, else Home.
    // A cold deep link (the "log today" reminder) has nothing to go back to,
    // and a bare router.back() there does nothing ("GO_BACK was not handled").
    const leaveScanner = useCallback(() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)');
    }, [router]);

    // "Add an expense by hand": leave for the expense sheet over the screen
    // underneath (as the "log today" hand-off does). Offline-safe: the sheet
    // saves offline. A cold deep link has nothing underneath, so it lands on Home.
    const handleAddByHand = useCallback(() => {
        if (leavingRef.current) return;
        leavingRef.current = true;
        journeyRef.current?.end({ exitVia: 'switched_task', switchedTo: 'manual_entry' });
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)');
        requestQuickExpenseOpen({ entry: 'scanner' });
    }, [router]);

    // "Want a budget from a statement? Analyse statement": back to the statement
    // screen when that is where this one was opened from (no ping-pong stack).
    // Otherwise back to Home and open Home's own statement sheet, the same one
    // the "Analyse statement" pill opens. Pushing the /import tab route from
    // here would stack a second copy of the whole tab layout over this screen,
    // and its Back arrow would land on that duplicate Home. dismissTo replaces
    // this screen with Home when nothing is underneath (a cold link). The sheet
    // is asked for once the pop has finished: iOS will not present a pageSheet
    // mid-transition, and the pending flag survives Home mounting late.
    const handleAnalyseStatementInstead = useCallback(() => {
        journeyRef.current?.end({ exitVia: 'switched_task', switchedTo: 'statement_import' });
        if (fromStatement && router.canGoBack()) {
            router.back();
            return;
        }
        router.dismissTo('/(tabs)');
        setTimeout(requestImportHistoryOpen, STATEMENT_SHEET_AFTER_POP_MS);
    }, [fromStatement, router]);

    // Review labels. Template literals never translate (source-keyed i18n), so
    // each line is a translated template filled after.
    const todayISO = localTodayISO();
    const lang = getActiveTranslationLanguage();
    const dayWords = { today: translateUiString('Today'), yesterday: translateUiString('Yesterday') };
    const rowDayLabel = (dateISO: string) => reviewDayLabel(dateISO, todayISO, lang, dayWords);
    // The picker sheet's title, held while it fades out (pickerRow is already null then).
    const lastPickerRef = useRef<{ id: string; kind: 'account' | 'category' | 'date' } | null>(null);
    if (pickerRow) lastPickerRef.current = pickerRow;
    const shownPicker = pickerRow ?? lastPickerRef.current;
    const pickerTitle = shownPicker?.kind === 'category'
        ? 'Category'
        : shownPicker?.kind === 'date'
            ? 'Date'
            : shownPicker?.id === ALL_ROWS ? 'Pay everything from' : 'Pay from';
    // "Pay everything from": the account every row shares, else "Different accounts".
    const payAllAccountId: string | null | undefined = rows.length > 0 && rows.every((r) => r.bankAccountId === rows[0].bankAccountId)
        ? rows[0].bankAccountId
        : undefined;
    const payAllLabel = payAllAccountId === undefined ? translateUiString('Different accounts') : accountLabelFor(payAllAccountId);
    const saveLabel = includedRows.length === 0
        ? translateUiString('Nothing ticked yet')
        : includedRows.length === 1
            ? translateUiString('Add 1 transaction')
            : fillTokens(translateUiString('Add {count} transactions'), { '{count}': String(includedRows.length) });

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            {/* Header */}
            <View style={styles.header}>
                <Pressable
                    ph-label="scan.back"
                    onPress={() => {
                        leaveScanner();
                        journeyRef.current?.end({ exitVia: 'header_back' });
                    }}
                    style={styles.headerBackBtn}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ChevronLeft color={COLORS.text} size={22} />
                </Pressable>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.headerTitle}>Scan transactions</Text>
                </View>
                <View style={styles.headerBtn} />
            </View>

            {accessPending ? (
                <View style={styles.centerWrap} testID="scan-access-pending">
                    <ActivityIndicator color={COLORS.emerald} />
                </View>
            ) : (
            <>
            <ProGate
                featureKey="scanReceipts"
                isPro={scanOpen}
                title={usedUp ? lockTitle(access.cap ?? null) : undefined}
                description={usedUp ? translateUiString(LOCK_DESCRIPTION) : undefined}
                note={keptHere ? pendingKeptLine(keptHere.picked.length) : undefined}
            >
                {step === 'pick' && (
                    <ScrollView contentContainerStyle={styles.pickContent} showsVerticalScrollIndicator={false}>
                        {/* Design C (2026-10-14): one sentence, then one big tile
                            that IS the main action, then the other ways in as
                            equal small tiles. */}
                        <View style={styles.pickIntro}>
                            <Text style={styles.heroTitle}>Add transactions from your bank app</Text>
                            <Text style={styles.heroBody}>
                                Pick screenshots of the transaction list. You check them before anything is saved.
                            </Text>
                            {firstUse && anchor ? (
                                <Text style={styles.heroBody} translate={false} testID="scan-first-use-anchor">
                                    {anchor.amount !== null
                                        ? fillTokens(translateUiString('Your balance of {amount} on {date} already includes what you spent before then. It won’t be taken off twice.'), {
                                            '{amount}': money(anchor.amount), '{date}': shortDayLabel(anchor.day, getActiveTranslationLanguage()),
                                        })
                                        : fillTokens(translateUiString('Your balance from {date} already includes what you spent before then. It won’t be taken off twice.'), {
                                            '{date}': shortDayLabel(anchor.day, getActiveTranslationLanguage()),
                                        })}
                                </Text>
                            ) : null}
                        </View>

                        {/* A pick the paywall interrupted turns the big tile into
                            "Scan N screenshots": one tap scans exactly those. */}
                        <Pressable
                            ph-label={keptHere ? 'scan.kept' : 'scan.choose'}
                            style={styles.pickTile}
                            onPress={keptHere ? scanKeptPick : () => guardScan(() => handlePickAndScan('library'))}
                            accessibilityRole="button"
                            accessibilityLabel={keptHere ? scanPendingLabel(keptHere.picked.length) : translateUiString('Choose screenshots')}
                            testID={keptHere ? 'scan-kept-pick' : 'scan-choose-screenshots'}
                        >
                            <View style={styles.pickStack} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                                <View style={[styles.pickShot, styles.pickShotLeft]} />
                                <View style={[styles.pickShot, styles.pickShotFront]}>
                                    <View style={styles.pickPlus}>
                                        <Plus size={18} color={COLORS.onEmerald} strokeWidth={3} />
                                    </View>
                                </View>
                                <View style={[styles.pickShot, styles.pickShotRight]} />
                            </View>
                            {keptHere ? (
                                <Text style={styles.pickTileTitle} translate={false}>{scanPendingLabel(keptHere.picked.length)}</Text>
                            ) : (
                                <Text style={styles.pickTileTitle}>Choose screenshots</Text>
                            )}
                            <Text style={styles.pickTileMeta} translate={false}>
                                {fillTokens(
                                    translateUiString('Up to {count} · up to a year back · never stored'),
                                    { '{count}': String(MAX_SCAN_SCREENSHOTS) },
                                )}
                            </Text>
                        </Pressable>

                        {keptHere && (
                            <Pressable ph-label="scan.kept-change" style={styles.secondaryBtn} onPress={chooseDifferent} accessibilityRole="button" accessibilityLabel={translateUiString('Choose different screenshots')}>
                                <Text style={styles.secondaryBtnText}>Choose different screenshots</Text>
                            </Pressable>
                        )}

                        {/* The access rule before any picking: a free user sees
                            what is left and what happens after it. */}
                        {freeLeftLabel && (
                            <Text style={styles.freeLeft} translate={false} testID="scan-free-left">
                                {`${freeLeftLabel} ${translateUiString('After that, scanning needs Stash Pro.')}`}
                            </Text>
                        )}
                        {!isOnline && (
                            <Text style={styles.offlineHint}>You’re offline — scanning needs a connection.</Text>
                        )}

                        <View style={styles.optionRow}>
                            <Pressable ph-label="scan.camera" style={styles.optionTile} onPress={() => guardScan(() => handlePickAndScan('camera'))} accessibilityRole="button" accessibilityLabel={translateUiString('Take a photo')} testID="scan-take-photo">
                                <Camera size={22} color={COLORS.emeraldLight} />
                                <Text style={styles.optionLabel}>Take a photo</Text>
                            </Pressable>
                            {/* Typing it in is always a way forward, and works offline. */}
                            <Pressable ph-label="scan.manual" style={styles.optionTile} onPress={handleAddByHand} accessibilityRole="button" accessibilityLabel={translateUiString('Type it in')} testID="scan-add-by-hand">
                                <PenLine size={22} color={COLORS.textSoft} />
                                <Text style={styles.optionLabel}>Type it in</Text>
                            </Pressable>
                            {/* This screen LOGS transactions; a budget, spending
                                review and bills are the statement flow's job. */}
                            <Pressable ph-label="scan.statement-instead" style={styles.optionTile} onPress={handleAnalyseStatementInstead} accessibilityRole="button" accessibilityLabel={translateUiString('Analyse a statement')} testID="scan-analyse-statement-instead">
                                <FileText size={22} color={COLORS.textSoft} />
                                <Text style={styles.optionLabel}>Analyse a statement</Text>
                            </Pressable>
                        </View>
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
                                <View style={styles.reviewIntro}>
                                    <Text style={styles.reviewTitle} accessibilityRole="header">Check what we found</Text>
                                    <Text style={styles.reviewCount} translate={false}>
                                        {fillTokens(translateUiString('{count} found. Tap anything to fix it.'), { '{count}': String(rows.length) })}
                                    </Text>
                                </View>

                                {/* First-use mode: what each row will do to the balance the plan started
                                    from, said before saving. Anchor-day rows are asked about, never guessed. */}
                                {anchor && anchorSplit && (anchorSplit.before.length > 0 || anchorSplit.sameDay.length > 0) ? (
                                    <ScanAnchorCard
                                        dayLabel={shortDayLabel(anchor.day, getActiveTranslationLanguage())}
                                        before={anchorSplit.before.length}
                                        sameDay={anchorSplit.sameDay.length}
                                        after={anchorSplit.after.length}
                                        sameDayIncluded={sameDayIncluded}
                                        onSameDay={setSameDayIncluded}
                                        disabled={step !== 'review'}
                                    />
                                ) : null}

                                {/* Default account applied to all expense rows */}
                                {bankAccounts.length > 0 && (
                                    <View style={styles.allAccountsBlock}>
                                        {/* One compact row (2026-10-14): the account every row uses,
                                            or "Different accounts"; tapping opens the same account list
                                            as a row's own picker, and a pick sets every row. */}
                                        <Pressable
                                            ph-label="scan.pay-all-from"
                                            style={styles.payAllRow}
                                            onPress={() => setPickerRow({ id: ALL_ROWS, kind: 'account' })}
                                            disabled={step !== 'review'}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${translateUiString('Pay everything from')}: ${payAllLabel}`}
                                            accessibilityHint={translateUiString('Tap to change')}
                                            testID="scan-pay-all-from"
                                        >
                                            <Text style={styles.payAllLabel}>Pay everything from</Text>
                                            <Text style={styles.payAllValue} numberOfLines={1} translate={false}>{payAllLabel}</Text>
                                            <ChevronDown size={16} color={COLORS.textMuted} />
                                        </Pressable>
                                    </View>
                                )}

                                {rows.map((row, rowIndex) => {
                                    const categoryDef = CATEGORIES.find((c) => c.name === row.category);
                                    const rowDelay = rowStaggerDelays[Math.min(rowIndex, 8)];
                                    return (
                                        <Animated.View
                                            key={row.id}
                                            entering={reduceMotion ? undefined : FadeInDown.duration(280).delay(rowDelay)}
                                            style={[styles.rowCard, !row.included && styles.rowCardExcluded, !row.included && row.duplicate && styles.rowCardDuplicate]}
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
                                                            <Check size={15} color={COLORS.onEmerald} strokeWidth={3.5} />
                                                        </Animated.View>
                                                    )}
                                                </Pressable>
                                                <TextInput
                                                    style={[styles.merchantInput, !row.included && styles.mutedText]}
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
                                                        <Text style={[styles.amountSign, row.direction === 'income' && styles.amountSignIncome, !row.included && styles.mutedText]}>
                                                            {row.direction === 'income' ? '+' : '−'}{currencySymbol}
                                                        </Text>
                                                    </Pressable>
                                                    <TextInput
                                                        style={[styles.amountInput, row.direction === 'income' && styles.amountSignIncome, !row.included && styles.mutedText]}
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
                                                    accessibilityLabel={`${translateUiString('Date:')} ${rowDayLabel(row.dateISO)}. ${translateUiString('Tap to change')}`}
                                                >
                                                    <Text style={styles.metaPillText} translate={false}>{rowDayLabel(row.dateISO)}</Text>
                                                    <ChevronDown size={12} color={COLORS.textMuted} />
                                                </Pressable>
                                            </View>

                                            {row.duplicate && (
                                                <View style={styles.dupeStrip}>
                                                    <TriangleAlert size={13} color={COLORS.amber} />
                                                    <Text style={styles.dupeText}>
                                                        {/* Ticked anyway: say what will happen, not "excluded". */}
                                                        {row.duplicateReason === 'history'
                                                            ? (row.included
                                                                ? 'Looks like something you already logged — it will be added again.'
                                                                : 'Looks like something you already logged — excluded for now.')
                                                            : (row.included
                                                                ? 'Appears twice in your screenshots — it will be added again.'
                                                                : 'Appears twice in your screenshots — excluded for now.')}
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
                                            {row.included && countedIds?.has(row.id) ? (
                                                <View style={styles.dupeStrip}>
                                                    <Check size={13} color={COLORS.emerald} strokeWidth={3} />
                                                    <Text style={styles.countedText}>Already in your balance</Text>
                                                </View>
                                            ) : null}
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
                            {firstUse && anchorLoading ? (
                                <Text style={styles.footerHint}>Checking which of these are already in your balance…</Text>
                            ) : anchorQuestionOpen ? (
                                <Text style={styles.footerHint}>Answer the question above to save.</Text>
                            ) : includedRows.length === 0 && rows.length > 0 && rows.every((r) => r.duplicate) ? (
                                <>
                                    <Text style={styles.footerHint}>All of these look already logged. Tick any you still want to add.</Text>
                                    {catchUpUserId ? (
                                        // Catch-up check-ins: a duplicate-only review is an explicit "already up to date",
                                        // never a new expense save. Nothing is written to the ledger.
                                        <Pressable
                                            style={styles.catchUpTextAction}
                                            testID="scan-already-up-to-date"
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Already up to date')}
                                            onPress={() => {
                                                reportCatchUpFlowEvent({ type: 'reviewed_up_to_date', duplicateRows: rows.length, operationId: catchUpBatchId() });
                                                void clearCatchUpDraft(catchUpUserId);
                                                leaveScanner();
                                            }}
                                        >
                                            <Text style={styles.catchUpTextActionLabel}>Already up to date</Text>
                                        </Pressable>
                                    ) : null}
                                </>
                            ) : (
                                <View style={styles.footerSummary}>
                                    <Text style={styles.footerCount} translate={false}>
                                        {fillTokens(translateUiString('{selected} of {total} selected'), {
                                            '{selected}': String(includedRows.length),
                                            '{total}': String(rows.length),
                                        })}
                                    </Text>
                                    <Text style={[styles.footerTotal, includedTotal < 0 && { color: COLORS.emeraldLight }]}>
                                        {includedTotal >= 0 ? '−' : '+'}{currencySymbol}{Math.abs(includedTotal).toFixed(2)}
                                    </Text>
                                </View>
                            )}
                            <Animated.View entering={reduceMotion ? undefined : FadeInUp.duration(300).delay(lastRowDelay + 200)}>
                                <Pressable
                                    ph-label="scan.save"
                                    style={[styles.primaryBtn, (includedRows.length === 0 || anchorQuestionOpen) && styles.primaryBtnEmpty, saveInFlight && styles.primaryBtnDisabled]}
                                    onPress={handleSave}
                                    disabled={includedRows.length === 0 || saveInFlight || anchorQuestionOpen}
                                    accessibilityRole="button"
                                    accessibilityLabel={saveLabel}
                                    accessibilityState={{ disabled: includedRows.length === 0 || saveInFlight || anchorQuestionOpen, busy: saveInFlight }}
                                >
                                    {saveInFlight ? (
                                        <ActivityIndicator color={COLORS.onEmerald} />
                                    ) : (
                                        <Text style={[styles.primaryBtnText, includedRows.length === 0 && styles.primaryBtnTextEmpty]} translate={false}>{saveLabel}</Text>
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
                                    // History-only saves moved no balance: never "balances updated".
                                    result.walletUpdateFailed || (firstUseDone?.kind === 'history_only') ? { ...result, inserted: 0 } : result,
                                    currencySymbol,
                                )}
                            </Text>
                        )}
                        {firstUseDone ? (
                            <Text style={styles.doneBody} translate={false} testID="scan-first-use-outcome">
                                {firstUseDone.kind === 'history_only'
                                    ? fillTokens(translateUiString(firstUseDone.count === 1
                                        ? 'It was already in your balance, so your balance stays {balance}.'
                                        : 'They were already in your balance, so your balance stays {balance}.'), { '{balance}': balanceAfterLabel })
                                    : firstUseDone.kind === 'history_and_new'
                                        ? fillTokens(translateUiString('{history} were already in your balance. {added} new: your balance is now {balance}.'), {
                                            '{history}': String(firstUseDone.history), '{added}': String(firstUseDone.added), '{balance}': balanceAfterLabel,
                                        })
                                        : fillTokens(translateUiString('Your balance is now {balance}.'), { '{balance}': balanceAfterLabel })}
                            </Text>
                        ) : null}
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
                            onPress={leaveScanner}
                            accessibilityRole="button"
                            testID="scan-done-close"
                        >
                            {firstUse
                                ? <Text style={matchOfferVisible ? styles.secondaryBtnText : styles.primaryBtnText}>Back to my plan</Text>
                                : <Text style={matchOfferVisible ? styles.secondaryBtnText : styles.primaryBtnText}>Close</Text>}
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
            {/* No scans left: Pro is the offer, typing it in stays the free way
                forward, so the lock card is never a dead end. */}
            {lockCardShown && (
                <View style={styles.lockedManual}>
                    <Pressable ph-label="scan.locked-manual" style={styles.lockedManualRow} onPress={handleAddByHand} accessibilityRole="button" accessibilityLabel={`${translateUiString('Type it in')}. ${translateUiString('Free, and works offline.')}`} testID="scan-locked-add-by-hand">
                        <View style={styles.lockedManualIcon}>
                            <PenLine size={20} color={COLORS.textSoft} />
                        </View>
                        <View style={styles.lockedManualText}>
                            <Text style={styles.optionLabelLeft}>Type it in</Text>
                            <Text style={styles.lockedManualHint}>Free, and works offline.</Text>
                        </View>
                    </Pressable>
                </View>
            )}
            </>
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
                    <View style={styles.pickerHandle} />
                    <View style={styles.pickerHeader}>
                        <Text style={styles.pickerTitle}>
                            {pickerTitle}
                        </Text>
                        <Pressable onPress={() => setPickerRow(null)} hitSlop={8} style={styles.pickerClose} accessibilityRole="button" accessibilityLabel="Close picker">
                            <X size={18} color={COLORS.textSoft} />
                        </Pressable>
                    </View>
                    <ScrollView style={{ maxHeight: 560 }} showsVerticalScrollIndicator={false}>
                        {pickerRow?.kind === 'date' && activePickerRow && (
                            // Date (2026-10-14): the two days most scans need as one tap,
                            // then a full calendar (iOS) instead of a spinning wheel.
                            <View style={styles.datePickerWrap}>
                                <View style={styles.dateQuickRow}>
                                    {[0, 1].map((back) => {
                                        const d = new Date();
                                        d.setDate(d.getDate() - back);
                                        const iso = isoFromDate(d);
                                        const active = activePickerRow.dateISO === iso;
                                        const label = back === 0 ? dayWords.today : dayWords.yesterday;
                                        return (
                                            <Pressable
                                                key={iso}
                                                style={[styles.dateQuick, active && styles.dateQuickActive]}
                                                onPress={() => {
                                                    if (pickerRow) updateRow(pickerRow.id, { dateISO: iso });
                                                    setPickerRow(null);
                                                    Haptics.selectionAsync().catch(() => {});
                                                }}
                                                accessibilityRole="radio"
                                                accessibilityState={{ selected: active }}
                                                accessibilityLabel={label}
                                            >
                                                {active && <Check size={15} color={COLORS.emeraldLight} strokeWidth={3} />}
                                                <Text style={[styles.dateQuickText, active && styles.dateQuickTextActive]} translate={false}>{label}</Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                                <View style={styles.dateCalendarCard}>
                                    <DateTimePicker
                                        value={dateFromISO(activePickerRow.dateISO)}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'inline' : 'default'}
                                        onChange={(event, date) => {
                                            if (Platform.OS === 'android') setPickerRow(null);
                                            if (event.type === 'set' && date && pickerRow) {
                                                updateRow(pickerRow.id, { dateISO: isoFromDate(date) });
                                                if (Platform.OS === 'ios') setPickerRow(null);
                                            }
                                        }}
                                        maximumDate={new Date()}
                                        themeVariant="dark"
                                        accentColor={COLORS.emerald}
                                    />
                                </View>
                            </View>
                        )}
                        {pickerRow?.kind === 'category' && (
                            // Category (2026-10-14): a grid of tiles, emoji in a tinted circle,
                            // the chosen one in its own colour with a tick.
                            <View style={styles.categoryGrid} accessibilityRole="radiogroup">
                                {CATEGORIES.map((cat) => {
                                    const active = activePickerRow?.category === cat.name;
                                    return (
                                        <Pressable
                                            key={cat.name}
                                            style={[styles.categoryTile, active && { borderColor: cat.color, backgroundColor: cat.color + '1F' }]}
                                            onPress={() => {
                                                if (pickerRow) updateRow(pickerRow.id, { category: cat.name });
                                                setPickerRow(null);
                                                Haptics.selectionAsync().catch(() => {});
                                            }}
                                            accessibilityRole="radio"
                                            accessibilityState={{ selected: active }}
                                            accessibilityLabel={translateUiString(cat.name)}
                                        >
                                            <View style={[styles.categoryEmojiWrap, { backgroundColor: cat.color + '26' }]}>
                                                <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                                            </View>
                                            <Text style={[styles.categoryName, active && { color: COLORS.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{cat.name}</Text>
                                            {active && (
                                                <View style={[styles.categoryTick, { backgroundColor: cat.color }]}>
                                                    <Check size={11} color={COLORS.onEmerald} strokeWidth={3.5} />
                                                </View>
                                            )}
                                        </Pressable>
                                    );
                                })}
                            </View>
                        )}
                        {pickerRow?.kind === 'account' && (
                            // One grouped list (2026-10-14): icon, name, kind underneath, a tick
                            // on the chosen one. Same choices and effect as before.
                            <View style={styles.pickerGroup} accessibilityRole="radiogroup">
                                {[null, ...bankAccounts.map((a) => a.id)].map((accountId, index) => {
                                    const active = pickerRow?.id === ALL_ROWS
                                        ? payAllAccountId === accountId
                                        : activePickerRow?.bankAccountId === accountId;
                                    const account = accountId ? bankAccounts.find((a) => a.id === accountId) : undefined;
                                    const kind = account ? accountKindLabel(account.account_type) : null;
                                    const name = account ? (shortAccountName(account) || accountDisplayLabel(account)) : walletLabel;
                                    const sub = account ? translateUiString(KIND_LABEL[kind ?? 'account'] ?? 'Account') : translateUiString('Main account');
                                    const Icon = !account ? Wallet : kind === 'savings' ? PiggyBank : kind === 'credit' ? CreditCard : Landmark;
                                    return (
                                        <Pressable
                                            key={accountId ?? 'wallet'}
                                            style={[styles.pickerRow, index > 0 && styles.pickerRowDivider]}
                                            onPress={() => {
                                                if (pickerRow?.id === ALL_ROWS) setAllAccounts(accountId);
                                                else if (pickerRow) updateRow(pickerRow.id, { bankAccountId: accountId });
                                                setPickerRow(null);
                                                Haptics.selectionAsync().catch(() => {});
                                            }}
                                            accessibilityRole="radio"
                                            accessibilityState={{ selected: active }}
                                            accessibilityLabel={`${name}, ${sub}`}
                                        >
                                            <View style={[styles.pickerIcon, active && styles.pickerIconActive]}>
                                                <Icon size={18} color={active ? COLORS.emeraldLight : COLORS.textSoft} />
                                            </View>
                                            <View style={styles.pickerRowText}>
                                                <Text style={styles.pickerRowName} numberOfLines={1} translate={false}>{name}</Text>
                                                <Text style={styles.pickerRowSub} numberOfLines={1} translate={false}>{sub}</Text>
                                            </View>
                                            <View style={[styles.pickerRadio, active && styles.pickerRadioOn]}>
                                                {active && <Check size={13} color={COLORS.onEmerald} strokeWidth={3.5} />}
                                            </View>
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
    headerBtn: { width: 44 },
    headerBackBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(148,163,184,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerTitle: { fontSize: 16, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold' },

    // ── Pick step ────────────────────────────────────────────────────────────
    pickContent: { flexGrow: 1, padding: 20, paddingTop: 16, gap: 16 },
    pickIntro: { gap: 8 },
    heroTitle: { fontSize: 26, lineHeight: 31, fontWeight: '800', color: COLORS.text, fontFamily: 'Inter_800ExtraBold', letterSpacing: -0.4 },
    heroBody: { fontSize: 15, lineHeight: 22, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    // The big dashed tile is the screen's one main action.
    pickTile: {
        flexGrow: 1,
        minHeight: 260,
        borderRadius: 24,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: 'rgba(16,185,129,0.45)',
        backgroundColor: 'rgba(16,185,129,0.06)',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: 24,
    },
    pickStack: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 4 },
    pickShot: { borderRadius: 12, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: 'rgba(148,163,184,0.18)' },
    pickShotLeft: { width: 54, height: 92, transform: [{ rotate: '-10deg' }, { translateX: 12 }] },
    pickShotRight: { width: 54, height: 92, transform: [{ rotate: '10deg' }, { translateX: -12 }] },
    pickShotFront: { width: 62, height: 108, borderRadius: 14, borderColor: 'rgba(16,185,129,0.40)', zIndex: 1, alignItems: 'center', justifyContent: 'center' },
    pickPlus: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.emerald, alignItems: 'center', justifyContent: 'center' },
    pickTileTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    pickTileMeta: { fontSize: 13, lineHeight: 18, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', textAlign: 'center' },
    optionRow: { flexDirection: 'row', gap: 10 },
    optionTile: {
        flex: 1,
        minHeight: 92,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 6,
    },
    optionLabel: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
    optionLabelLeft: { fontSize: 15, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold' },
    lockedManual: { paddingHorizontal: 16, paddingBottom: 24 },
    lockedManualRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: 64,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    lockedManualIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(148,163,184,0.10)', alignItems: 'center', justifyContent: 'center' },
    lockedManualText: { flex: 1, gap: 2 },
    lockedManualHint: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    offlineHint: { fontSize: 13, color: COLORS.amber, fontFamily: 'Inter_400Regular' },
    // Information, not a link: muted body text, never the emerald of the tappable text.
    freeLeft: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', textAlign: 'center' },

    primaryBtn: {
        alignSelf: 'stretch',
        flexDirection: 'row',
        gap: 8,
        backgroundColor: COLORS.emerald,
        borderRadius: 16,
        minHeight: 56,
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
    },
    primaryBtnDisabled: { opacity: 0.5 },
    // Nothing ticked: an outlined, quiet button that says why it does nothing.
    primaryBtnEmpty: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
    primaryBtnText: { fontSize: 17, fontWeight: '700', color: COLORS.onEmerald, fontFamily: 'Inter_700Bold' },
    primaryBtnTextEmpty: { color: COLORS.textMuted },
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
    reviewIntro: { gap: 4, paddingHorizontal: 4, marginBottom: 2 },
    reviewTitle: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: COLORS.text, fontFamily: 'Inter_800ExtraBold', letterSpacing: -0.3 },
    reviewCount: { fontSize: 14, lineHeight: 20, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    label: { fontSize: 13, color: COLORS.textSoft, fontWeight: '600', fontFamily: 'Inter_600SemiBold', marginLeft: 4 },
    allAccountsBlock: { gap: 8 },
    payAllRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 52,
        borderRadius: 14,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
    },
    payAllLabel: { fontSize: 14, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    payAllValue: { flex: 1, fontSize: 15, color: COLORS.text, fontWeight: '600', fontFamily: 'Inter_600SemiBold', textAlign: 'right' },

    rowCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 14,
        gap: 10,
    },
    // Left out: same card, quieter text (no opacity, so its note stays readable).
    rowCardExcluded: { backgroundColor: '#0f1726' },
    rowCardDuplicate: { borderStyle: 'dashed', borderColor: 'rgba(245,158,11,0.35)' },
    mutedText: { color: COLORS.textMuted },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    includeToggle: {
        width: 26,
        height: 26,
        borderRadius: 8,
        borderWidth: 2,
        borderColor: 'rgba(148,163,184,0.35)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    includeToggleOn: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
    merchantInput: {
        flex: 1,
        fontSize: 16,
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        paddingVertical: Platform.OS === 'ios' ? 4 : 0,
    },
    // The amount reads as one value ("−£4.50"); the sign stays tappable to flip in/out.
    amountWrap: { flexDirection: 'row', alignItems: 'center' },
    signToggle: { paddingVertical: 4, paddingLeft: 4 },
    signToggleIncome: {},
    amountSign: { fontSize: 16, color: COLORS.text, fontFamily: 'Inter_700Bold', fontWeight: '700' },
    amountSignIncome: { color: COLORS.emeraldLight },
    // Left-aligned so the digits sit right after the sign, with no gap.
    amountInput: {
        minWidth: 36,
        fontSize: 16,
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        textAlign: 'left',
        paddingVertical: Platform.OS === 'ios' ? 4 : 0,
    },
    rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingLeft: 38 },
    metaPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        maxWidth: 200,
        minHeight: 32,
        backgroundColor: 'rgba(148,163,184,0.08)',
        borderRadius: 16,
        paddingHorizontal: 10,
    },
    metaPillText: { fontSize: 12, color: COLORS.textSoft, fontFamily: 'Inter_500Medium', fontWeight: '500', flexShrink: 1 },
    datePickerWrap: { gap: 12 },
    dateQuickRow: { flexDirection: 'row', gap: 8 },
    dateQuick: {
        flex: 1,
        minHeight: 48,
        borderRadius: 14,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    dateQuickActive: { borderColor: COLORS.emerald, backgroundColor: 'rgba(16,185,129,0.12)' },
    dateQuickText: { fontSize: 15, color: COLORS.textSoft, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    dateQuickTextActive: { color: COLORS.text },
    dateCalendarCard: { borderRadius: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden', paddingHorizontal: 4 },
    dupeStrip: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingLeft: 38 },
    dupeText: { flex: 1, fontSize: 13, lineHeight: 18, color: '#FBBF24', fontFamily: 'Inter_400Regular' },
    countedText: { flex: 1, fontSize: 13, lineHeight: 18, color: COLORS.emeraldLight, fontFamily: 'Inter_500Medium' },

    footer: {
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
        backgroundColor: COLORS.bg,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 4 : 10,
        gap: 8,
    },
    footerSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 },
    footerCount: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    footerTotal: { fontSize: 15, color: COLORS.text, fontWeight: '700', fontFamily: 'Inter_700Bold' },
    footerHint: { fontSize: 13, lineHeight: 19, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 8 },
    // Catch-up check-ins: a quiet text action with a 44pt target (no filled button beside Save).
    catchUpTextAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
    catchUpTextActionLabel: { fontSize: 15, color: COLORS.emeraldLight, fontFamily: 'Inter_500Medium' },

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
        backgroundColor: COLORS.bg,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: COLORS.border,
        padding: 20,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        gap: 14,
    },
    pickerHandle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(148,163,184,0.30)', marginBottom: 4 },
    pickerClose: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(148,163,184,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    pickerGroup: { borderRadius: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
    pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10 },
    pickerRowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(148,163,184,0.16)' },
    pickerIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(148,163,184,0.10)', alignItems: 'center', justifyContent: 'center' },
    pickerIconActive: { backgroundColor: 'rgba(16,185,129,0.14)' },
    pickerRowText: { flex: 1, gap: 2 },
    pickerRowName: { fontSize: 16, color: COLORS.text, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    pickerRowSub: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    pickerRadio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: 'rgba(148,163,184,0.35)', alignItems: 'center', justifyContent: 'center' },
    pickerRadioOn: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
    pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pickerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, fontFamily: 'Inter_700Bold' },
    categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    categoryTile: {
        width: '31.6%',
        minHeight: 88,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 10,
        paddingHorizontal: 6,
    },
    categoryEmojiWrap: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    categoryEmoji: { fontSize: 20 },
    categoryName: { fontSize: 13, color: COLORS.textSoft, fontFamily: 'Inter_600SemiBold', fontWeight: '600', textAlign: 'center' },
    categoryTick: { position: 'absolute', top: 8, right: 8, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
