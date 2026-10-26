import BottomSheet, { BottomSheetModalProvider, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import LottieView from 'lottie-react-native';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Lightbulb, Sparkles } from 'lucide-react-native';
import { NavigationContext } from '@react-navigation/native';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { parseFunctionInvokeError } from '../lib/functionErrors';
import { maybeRequestReview } from '../lib/reviewPrompt';
import { getSubscriptionStatus } from '../lib/subscription';
import { notifySubscriptionsChanged } from '../lib/subscriptionEvents';
import { scheduleAllSubscriptionReminders } from '../lib/subscriptionNotifications';
import { shortAccountName } from '../lib/accountOptions';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import { MAIN_ACCOUNT_ID, batchImportAccountId, batchPickMap, effectiveFileAccounts, nextLastPickedAfterRemoval, statementAccountSourcePatch } from '../lib/statementAccountSelection';
import { MAX_STATEMENT_FILES, addableSources } from '../lib/statementBatch';
import { supabase } from '../lib/supabase';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { noteReturnAction, noteSavedWork } from '../lib/access/accessNotes';
import { currencyCodeField, resolveWalletCurrency } from '../lib/walletCurrency';
import { uint8ArrayToBase64 } from '../lib/base64';
import { deletePickerCacheCopies, MAX_SCAN_SCREENSHOTS, pickTransactionScreenshots, readCapturedScreenshots, type PickedScreenshot } from '../lib/scanTransactions';
import { track } from '../lib/analytics';
import { logDelayBucket, safeEmit } from '../lib/analyticsPolicy';
import { beginExpenseJourney, classifyExpenseError, noteExpenseEntryPoint, type JourneyHandle } from '../lib/expenseJourney';
import {
    acknowledgeWebAuditLoaded,
    createAnalysisRunTracker,
    discardWebAudit,
    fillWebAuditCurrencyLine,
    responseFromWebAuditPayload,
    takeWebAuditForAccount,
    webAuditCurrencyMismatch,
    type ClaimedWebAudit,
} from '../lib/webAudit';
import { peekWebAuditHandoffId, subscribeWebAuditHandoff } from '../lib/webAuditHandoff';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { resolveBillingSchedule } from '../lib/importBillingSchedule';
import { collectImportDuplicates, type DuplicateSubscriptionGroup } from '../lib/duplicateSubscriptions';
import { storeBillerFor } from '../lib/storeBilledSubscription';
import { foldBudgetLinesToCanonical } from '../lib/budgetCategories';
import { BankNameSheet } from './BankNameSheet';
import { useProUpsellSheet } from './ProUpsellSheet';
import { ProPaywallModal } from './ProPaywallModal';
import { StatementAccountPicker, type ImportableBankAccount } from './StatementAccountPicker';
import { useStashCamera } from './StashCamera';
import { StatementCapture } from './statement/StatementCapture';
import { StatementSourceSheet } from './statement/StatementSourceSheet';
import type { StatementReconciliation } from '../lib/statementAnalysis';
import {
    processStatementResponse,
    type BackfillStatus,
    type BudgetLimits,
    type ItemizedLine,
    type StatementProfile,
    type StatementRowsSource,
    type StatementServerCoverage,
    type SubscriptionMatch,
} from '../lib/statementResponse';
import {
    clearLastScan,
    countedScansKey,
    loadLastScan,
    markLastScanSeen,
    newScanId,
    recordSeenScan,
    saveLastScan,
} from '../lib/statementScanStore';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { type StatementScore } from '../lib/statementScore';
import { buildScoreBreakdown, confidenceLine, isProvisionalScan } from '../lib/scoreBreakdown';
import { pillarsFromScore, pillarsFromScoreV2 } from '../lib/scorePillars';
import { buildScoreV2View, parseScoreV2, type ScoreV2 } from '../lib/scoreV2';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { useFreeTries } from '../lib/freeTries';
import { ScoreBlock } from './score/ScoreBlock';
import { PillarStack } from './score/PillarStack';
import { BreakdownUnlocked } from './score/BreakdownLocked';

export { uniformImportAccountId } from '../lib/statementAccountSelection';

/** Supabase rejects very large single inserts — chunk defensively. */
const BACKFILL_CHUNK_SIZE = 50;

/**
 * LOCAL calendar day of a stored timestamp. Backfilled rows are written at
 * LOCAL noon, so reading the UTC date out of created_at can land a day early or
 * late depending on the user's offset — which would break dedupe on re-import.
 */
function localDayKey(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/** Dedupe identity: same day + same signed amount + same merchant (case-insensitive). */
function backfillDedupeKey(date: string, signedAmount: number, merchant: string): string {
    return `${date}|${signedAmount.toFixed(2)}|${merchant.trim().toLowerCase()}`;
}

type BucketKey = 'needs' | 'wants' | 'savings';

const BUCKET_COLORS: Record<BucketKey, string> = {
    needs: '#10B981',
    wants: '#F59E0B',
    savings: '#3B82F6',
};

const BUCKET_LABELS: Record<BucketKey, string> = {
    needs: 'Needs',
    wants: 'Wants',
    savings: 'Savings',
};

// Note: Savings is a goal/target, not a spending ceiling, so it never becomes
// a category_budgets card (foldBudgetLinesToCanonical excludeSavings) — and
// monthly_budget (needs + wants) already excludes it.

const ANALYSIS_ERROR_MESSAGES = {
    401: 'Your session has expired. Please sign out and sign back in.',
    402: 'You\'ve used your free statement checks. Upgrade to Stash Pro to keep analysing statements.',
    429: 'Bank statement analysis is busy right now. Please try again in a minute.',
    500: 'The AI service is not configured on the server. Please contact support.',
    502: 'Atlas couldn\'t read this statement cleanly. CSV exports work best; for PDFs, use an unlocked statement with selectable text.',
};

/**
 * The server gave up waiting for the statement to be read (code GEMINI_TIMEOUT,
 * HTTP 504). Named by code OR status so a gateway that rewrites one of the two
 * still lands on the same advice, instead of the server's raw English string.
 */
const ANALYSIS_TIMEOUT_MESSAGE = 'That statement took too long to read. Try fewer pages or a CSV export.';

function isTimeoutError(parsed: { status?: number; code?: string }): boolean {
    return parsed.code === 'GEMINI_TIMEOUT' || parsed.status === 504;
}

/** What the "Analysis Failed" alert says: our timeout advice, else whatever the parser settled on. */
function analysisFailureMessage(parsed: { status?: number; code?: string; message: string }): string {
    return isTimeoutError(parsed) ? ANALYSIS_TIMEOUT_MESSAGE : parsed.message;
}

/**
 * The server's "you've spent your 3 free analyses" answer. Matched on either
 * half of the contract (402 status OR the PRO_REQUIRED code) so a gateway that
 * rewrites one of the two still lands on the upgrade prompt, not a dead end.
 */
function isQuotaError(parsed: { status?: number; code?: string }): boolean {
    return parsed.status === 402 || parsed.code === 'PRO_REQUIRED';
}

/**
 * Money Scan. `acceptWebAudit` is set only by the Money Scan route
 * (app/(tabs)/import.tsx): it makes the screen pick up a website money check
 * handed over by lib/webAuditNavigation, the same analysis a fresh upload
 * would have produced. The dashboard's modal copy never takes one.
 */
export function BankImportScreen({ acceptWebAudit = false, onScanTransactions }: {
    acceptWebAudit?: boolean;
    /**
     * "Just adding transactions? Scan transactions": for someone who came here
     * to log recent transactions. The host owns the navigation (the dashboard
     * closes its sheet first; the route pushes or goes back). Omitted, no link.
     */
    onScanTransactions?: () => void;
} = {}) {
    const { user } = useAuth();
    const { currencySymbol, currencyCode, loading: currencyLoading } = useCurrency();
    // The dashboard opens this screen inside a native pageSheet Modal, and
    // UIKit will not present the root paywall over it. So the Pro sheet opens
    // this screen's own paywall, which presents from the sheet.
    const [paywallTrigger, setPaywallTrigger] = useState<string | null>(null);
    const proSheet = useProUpsellSheet({ onUpgrade: setPaywallTrigger });
    const [isPro, setIsPro] = useState<boolean | null>(null);
    const [loadingPro, setLoadingPro] = useState(true);
    // Free statement scans left, from the server (lib/freeTries.ts). Null =
    // unknown, which keeps the "Your first statement check is free" note (the server allows one).
    const { tries: freeTries, loading: freeTriesLoading, refresh: refreshFreeTries } = useFreeTries(isPro === false);

    const [isAnalyzing, setIsAnalyzing] = useState(false);
    /**
     * False once the screen has been left. A scan that finishes after that must
     * not touch state or raise an alert, but it MUST still be saved so the user
     * gets it back (lib/statementScanStore).
     */
    const mountedRef = useRef(true);
    const [analysisStage, setAnalysisStage] = useState(0);

    // Multi-file state
    const [uploadedFiles, setUploadedFiles] = useState<{ name: string; uri: string; size?: number | null }[]>([]);

    // Screenshot-first capture. These are held in MEMORY ONLY for the length of
    // one analysis — never uploaded to storage, never written to disk — the
    // same privacy stance as the end-of-day scanner (app/scan-expenses.tsx).
    const [screenshots, setScreenshots] = useState<PickedScreenshot[]>([]);
    // The picker's cache copies behind those screenshots (the thumbnails read
    // them). The callout promises the source is discarded, so a copy goes when
    // its screenshot is removed or not added, when the analysis lands, and
    // when the screen closes.
    const screenshotsRef = useRef<PickedScreenshot[]>([]);
    useEffect(() => { screenshotsRef.current = screenshots; }, [screenshots]);
    useEffect(() => () => {
        void deletePickerCacheCopies(screenshotsRef.current.map(s => s.uri));
    }, []);

    // Account picker state — one account per uploaded statement. We use file
    // name as the map key (uploadedFiles dedupes on name) so we don't have to
    // track separate file ids. Only picks the user made are stored per file;
    // files without one follow the batch's most recent pick, so correcting the
    // account on one file carries to every file that never chose its own
    // (see effectiveFileAccounts). Absent means "not yet picked".
    const [bankAccounts, setAccounts] = useState<ImportableBankAccount[]>([]);
    const mainAccountName = useWalletDisplayName(user?.id);
    const accounts: ImportableBankAccount[] = [
        { id: MAIN_ACCOUNT_ID, account_name: getWalletDisplayName(mainAccountName), account_type: 'TRANSACTION', is_manual: true },
        ...bankAccounts,
    ];
    const [explicitAccountMap, setExplicitAccountMap] = useState<Record<string, string>>({});
    const [lastPickedAccountId, setLastPickedAccountId] = useState<string | null>(null);
    const fileAccountMap = useMemo(
        () => effectiveFileAccounts(uploadedFiles, explicitAccountMap, lastPickedAccountId),
        [uploadedFiles, explicitAccountMap, lastPickedAccountId],
    );
    // Latest file list for handlers that run after an await or from a sheet
    // callback, where the closed-over `uploadedFiles` may be stale.
    const uploadedFilesRef = useRef(uploadedFiles);
    uploadedFilesRef.current = uploadedFiles;
    // The "Name your main account" sheet, raised by the batch's account picker.
    // Mounted once at the screen root: ScreenOverlay is absolute against its
    // parent, so inside the ScrollView or the picker it would be boxed in.
    const [namingMain, setNamingMain] = useState(false);
    const [sourceSheetOpen, setSourceSheetOpen] = useState(false);
    const { open: openCamera, cameraElement } = useStashCamera();
    const [accountsLoading, setAccountsLoading] = useState(false);

    const refreshAccounts = async () => {
        if (!user) return [] as ImportableBankAccount[];
        setAccountsLoading(true);
        try {
            const { data, error } = await supabase
                .from('bank_accounts')
                .select('id, account_name, account_type, card_name, is_manual, is_hidden')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });
            if (error) {
                console.error('[BankImportScreen] account fetch failed:', error);
                return [] as ImportableBankAccount[];
            }
            const rows = (data ?? []).filter(a => !a.is_hidden) as ImportableBankAccount[];
            setAccounts(rows);
            return rows;
        } finally {
            setAccountsLoading(false);
        }
    };

    useEffect(() => {
        void refreshAccounts();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    // Results state
    const [subscriptions, setSubscriptions] = useState<SubscriptionMatch[]>([]);
    const [suggestedBudget, setSuggestedBudget] = useState<BudgetLimits | null>(null);
    const [insights, setInsights] = useState<string[]>([]);
    const [warnings, setWarnings] = useState<string[]>([]);
    const [expandedBucket, setExpandedBucket] = useState<BucketKey | null>(null);
    const [monthlyIncomeEstimate, setMonthlyIncomeEstimate] = useState<number>(0);
    const [duplicateGroups, setDuplicateGroups] = useState<DuplicateSubscriptionGroup[]>([]);
    /**
     * Server balance check: do the rows it read add up to the statement's own
     * opening→closing change? null = unknown (no balance column, or a
     * PDF/screenshot run), which renders nothing.
     */
    const [reconciliation, setReconciliation] = useState<StatementReconciliation | null>(null);
    // Recent Activity backfill — itemized statement lines + the offer's state.
    const [itemizedLines, setItemizedLines] = useState<ItemizedLine[]>([]);
    const [backfillStatus, setBackfillStatus] = useState<BackfillStatus>('none');
    const [backfillResult, setBackfillResult] = useState<{ inserted: number; skipped: number } | null>(null);
    // Analytics (schema 2): the backfill offer is an expense journey (surface
    // statement_backfill), tied to the analysis result whose lines it offers.
    const backfillJourneyRef = useRef<{ journey: JourneyHandle; lines: ItemizedLine[] } | null>(null);
    const backfillJourneyEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** The route copy is out of focus (left for another screen, still mounted). */
    const backfillBlurredRef = useRef(false);
    // Spending Score — computed from the SAME analysis payload the custom
    // budget is built from, so the score, the breakdown and the plan below
    // always tell one consistent story (lib/statementAnalysis).
    const [statementScore, setStatementScore] = useState<StatementScore | null>(null);
    /** Evidence behind the score — drives the confidence chip, never the maths. */
    const [scoreEvidence, setScoreEvidence] = useState<{
        monthsCovered: number | null;
        transactionCount: number | null;
        accountCount: number | null;
    } | null>(null);
    /** Score from this user's first-ever scan, or null when we have no baseline. */
    const [firstStatementScore, setFirstStatementScore] = useState<number | null>(null);
    // Stash Score v2 (docs/score/stash-score-v2-spec.md): the server's result,
    // when it sent one. It REPLACES the v1 score on screen; absent (an older
    // server) leaves v1 exactly as it was. Its first-scan baseline lives under
    // its own key so a v1 baseline is never compared with a v2 score (that
    // would read as a fake drop).
    const [scoreV2, setScoreV2] = useState<ScoreV2 | null>(null);
    const [firstStatementScoreV2, setFirstStatementScoreV2] = useState<number | null>(null);
    const firstScoreV2Key = user ? `@stashai:first_statement_score_v2:${user.id}` : null;
    /**
     * Window the last analysis actually covered, plus whether that batch was
     * built from screenshots. Screenshot batches are the only ones where "scroll
     * back further" is actionable advice, so the chip is scoped to them.
     */
    const [coverage, setCoverage] = useState<{ from: string; to: string; fromScreenshots: boolean } | null>(null);
    /** `analysis.coverage` from the server, when it sent one (additive: absent on an older build). */
    const [serverCoverage, setServerCoverage] = useState<StatementServerCoverage | null>(null);
    /** `analysis.rows_source`: 'none' means the figures are the AI's estimate, not computed from rows. */
    const [rowsSource, setRowsSource] = useState<StatementRowsSource | null>(null);
    /**
     * ISO time of the scan on screen when it was brought back from the device
     * (a result the user left the screen on), else null. Drives the one quiet
     * "Your last scan" line; any new run clears it.
     */
    const [restoredScanAt, setRestoredScanAt] = useState<string | null>(null);
    /**
     * Local best-effort evidence that this user has already scanned (or already
     * hit the quota wall). Only gates the "first scans are free" reassurance —
     * enforcement lives entirely on the server. Multi-device users may still
     * see the note once; the 402 alert is the truth teller.
     */
    const [scannedBefore, setScannedBefore] = useState(false);
    useEffect(() => {
        if (!user) return;
        let mounted = true;
        void (async () => {
            try {
                const raw = await AsyncStorage.getItem(`@stashai:statement_scans:${user.id}`);
                if (mounted && Number(raw) > 0) setScannedBefore(true);
            } catch { /* note simply stays visible */ }
        })();
        return () => { mounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);
    const reviewSheetRef = useRef<BottomSheet>(null);
    /** The results on screen came from the stashai.co.uk money check, not an upload. */
    const [webAuditOrigin, setWebAuditOrigin] = useState(false);
    /** A website audit was just loaded: open the results once the sheet exists. */
    const [expandWhenReady, setExpandWhenReady] = useState(false);
    /**
     * A website audit that was not shown because it is in another currency than
     * this account's (both codes). Nothing was processed or applied; the line
     * under the header says to scan a statement here instead.
     */
    const [webAuditMismatch, setWebAuditMismatch] = useState<{ audit: string; account: string } | null>(null);
    /**
     * Every analysis run (an upload, or a website audit handed over by a link)
     * takes an id when it starts, and a run that is no longer the latest drops
     * whatever it still has to say (lib/webAudit.createAnalysisRunTracker). It
     * also holds the upload reservation a website audit waits for. A ref-like
     * object, not state: handoff listeners fire synchronously and read it live.
     */
    const [analysisRuns] = useState(createAnalysisRunTracker);
    // Leaving the screen supersedes whatever is in flight: every continuation
    // already asks "am I still the active run?" before it writes state or raises
    // an alert, so one bump makes them all go quiet.
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            analysisRuns.begin();
        };
    }, [analysisRuns]);
    // Analytics: leaving ends an open backfill journey a tick later (StrictMode's
    // dev re-run of this effect cancels that, so only a real unmount ends it).
    useEffect(() => {
        if (backfillJourneyEndTimerRef.current) {
            clearTimeout(backfillJourneyEndTimerRef.current);
            backfillJourneyEndTimerRef.current = null;
        }
        return () => {
            backfillJourneyEndTimerRef.current = setTimeout(() => {
                backfillJourneyEndTimerRef.current = null;
                backfillJourneyRef.current?.journey.end({ exitVia: 'unmount' });
            }, 0);
        };
    }, []);
    /** The live "look for a handed-over audit" function, present while the handoff effect is subscribed. */
    const takeWebAuditRef = useRef<(() => void) | null>(null);
    /**
     * An upload produced a result while a website audit was held back for it:
     * that result stays. This is the id (webAuditHandoff.peekWebAuditHandoffId) of
     * the one handoff left alone for it. The handoff stays in the store, so a
     * fresh Money Scan (a remount, within its short life) still finds it, but
     * this mounted screen never takes it: a token refresh re-runs the handoff
     * effect, and that must not swap the scan's result for the audit. A newer
     * handoff has another id and loads as usual.
     */
    const leftForFreshScanRef = useRef<number | null>(null);
    /** The upload that is running (or just ran) put a result on screen. */
    const uploadProducedResultRef = useRef(false);

    // Staged checklist (canvas 2026-08-27). Time-based, same honesty as the
    // old cycling text — one server call backs all three, the stages just make
    // the wait legible. The last stage never completes on its own: the real
    // finish is the results sheet opening.
    const ANALYSIS_STAGES = [
        'Reading your statement',
        'Spotting your regular bills',
        'Building your budget and score',
    ];

    // Re-check Pro status every time this component mounts or re-renders from navigation
    useEffect(() => {
        if (!user) return;
        let mounted = true;
        async function checkProStatus() {
            try {
                setLoadingPro(true);
                const { isPro: proStatus } = await getSubscriptionStatus({ forceSync: true });
                if (mounted) {
                    setIsPro(proStatus);
                }
            } catch {
                if (mounted) {
                    setIsPro(false);
                }
            } finally {
                if (mounted) {
                    setLoadingPro(false);
                }
            }
        }
        checkProStatus();
        return () => { mounted = false; };
    }, [user]);

    // Advance the staged checklist (never wraps — the final stage holds until
    // the analysis actually returns).
    useEffect(() => {
        let interval: ReturnType<typeof setInterval>;
        if (isAnalyzing) {
            setAnalysisStage(0);
            interval = setInterval(() => {
                setAnalysisStage(prev => Math.min(prev + 1, ANALYSIS_STAGES.length - 1));
            }, 4000);
        }
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAnalyzing]);

    /**
     * Free-scan quota exhausted — say so once, with the shared Pro sheet (the
     * old inline Alert bought a package directly with no trial, no price shown
     * and no disclosures).
     */
    const promptUpgrade = () => {
        setScannedBefore(true); // the wall itself is proof — stop promising free scans
        proSheet.open('statementScan');
    };

    /** True when nothing is staged, so the next thing added starts a fresh batch. */
    const startsFreshBatch = () => screenshots.length === 0 && uploadedFilesRef.current.length === 0;

    /** A new batch never inherits the account the previous run was read with. */
    const resetBatchAccount = () => {
        setExplicitAccountMap({});
        setLastPickedAccountId(null);
    };

    /**
     * Stage photos from the library or the camera. Appends to whatever is
     * already staged (deduped by uri) and caps the batch at MAX_SCAN_SCREENSHOTS.
     * The sheet only offers photos while there is room, so a cut here means two
     * picker sessions overlapped.
     */
    const stagePhotos = (picked: PickedScreenshot[]) => {
        if (picked.length === 0) return;
        // Computed against the current render's state, NOT inside the
        // setState updater — updaters run lazily at re-render, so any
        // `added` counter mutated in there reads 0 here. Re-picking the
        // same shot dedupes silently; only a genuine cap cut alerts.
        const seen = new Set(screenshots.map(s => s.uri));
        const fresh = picked.filter(s => !seen.has(s.uri));
        const room = MAX_SCAN_SCREENSHOTS - screenshots.length;
        const toAdd = fresh.slice(0, Math.max(0, room));
        if (toAdd.length > 0) {
            if (startsFreshBatch()) resetBatchAccount();
            // Re-clamp inside the updater too: if two picker sessions ever
            // overlap, `room` was computed from a stale snapshot and the
            // server would silently drop extras past its own cap of 6.
            setScreenshots(prev => [...prev, ...toAdd].slice(0, MAX_SCAN_SCREENSHOTS));
            track('statement_screenshots_added', { count: toAdd.length });
        }
        // Copies that were not added are never shown or sent.
        void deletePickerCacheCopies(fresh.slice(toAdd.length).map(s => s.uri));
        if (fresh.length > toAdd.length) {
            Alert.alert('Maximum screenshots reached', `You can add up to ${MAX_SCAN_SCREENSHOTS} photos at once.`);
        }
    };

    const handlePickLibrary = async () => {
        if (screenshots.length >= MAX_SCAN_SCREENSHOTS) return;
        try {
            stagePhotos(await pickTransactionScreenshots());
        } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not read those screenshots.');
        }
    };

    const handleTakePhoto = async () => {
        const room = MAX_SCAN_SCREENSHOTS - screenshots.length;
        if (room <= 0) return;
        let shots: { uri: string }[] = [];
        try {
            shots = await openCamera({
                mode: 'statement',
                subject: 'Statement',
                maxShots: room,
                footnote: 'Photos are read, then discarded — never stored',
            });
            if (shots.length === 0) return;
            stagePhotos(await readCapturedScreenshots(shots));
        } catch (e: any) {
            void deletePickerCacheCopies(shots.map(shot => shot.uri));
            Alert.alert('Error', e?.message || 'Could not read that photo.');
        }
    };

    const handleRemoveScreenshot = (index: number) => {
        const removed = screenshots[index];
        if (removed) void deletePickerCacheCopies([removed.uri]);
        // Removing the last thing staged ends the batch, so its account must
        // not leak into the next one.
        setLastPickedAccountId(curr => nextLastPickedAfterRemoval(
            screenshots.length - 1 + uploadedFilesRef.current.length, curr,
        ));
        setScreenshots(prev => prev.filter((_, i) => i !== index));
    };

    const handleAddFile = async () => {
        const room = MAX_STATEMENT_FILES - uploadedFilesRef.current.length;
        if (room <= 0) return;

        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/plain', 'application/pdf', 'public.comma-separated-values-text', 'public.plain-text'],
                copyToCacheDirectory: true,
                multiple: true,
            });
            if (result.canceled) return;
            const current = uploadedFilesRef.current;
            // Avoid duplicates, and never take more than the batch has room for.
            const names = new Set(current.map(f => f.name));
            const fresh = result.assets.filter(a => {
                if (names.has(a.name)) return false;
                names.add(a.name);
                return true;
            });
            if (fresh.length === 0) {
                Alert.alert('Already added', 'This file is already in your list.');
                return;
            }
            if (startsFreshBatch()) resetBatchAccount();
            setUploadedFiles(prev => [
                ...prev,
                ...fresh.slice(0, room).map(a => ({ name: a.name, uri: a.uri, size: a.size })),
            ].slice(0, MAX_STATEMENT_FILES));
            if (fresh.length > room) {
                Alert.alert('Maximum files reached', `You can add up to ${MAX_STATEMENT_FILES} files at once.`);
            }
        } catch {
            Alert.alert('Error', 'Failed to pick the file.');
        }
    };

    const handleRemoveFile = (index: number) => {
        const current = uploadedFilesRef.current;
        const removed = current[index];
        if (removed) {
            setExplicitAccountMap(curr => {
                if (!(removed.name in curr)) return curr;
                const copy = { ...curr };
                delete copy[removed.name];
                return copy;
            });
            // Removing the last thing staged ends the batch, so its account must
            // not leak into the next one. While anything remains, it keeps showing it.
            setLastPickedAccountId(curr => nextLastPickedAfterRemoval(current.length - 1 + screenshots.length, curr));
        }
        setUploadedFiles(prev => prev.filter((_, i) => i !== index));
    };

    // Bumped on every applied pick so a slow account creation can tell whether
    // the user picked something newer while it awaited.
    const pickSeqRef = useRef(0);

    /**
     * The batch's one account question. A pick lands on every staged file at
     * once; files added later inherit it as the batch default, and a
     * photos-only batch has no file names, so the default alone carries it.
     */
    const handlePickBatchAccount = (accountId: string) => {
        pickSeqRef.current += 1;
        setExplicitAccountMap(batchPickMap(uploadedFilesRef.current, accountId));
        setLastPickedAccountId(accountId);
    };

    const handleBatchAccountCreated = async (accountId: string) => {
        const seq = pickSeqRef.current;
        await refreshAccounts();
        // The new account becomes the pick only if nothing was picked while we
        // awaited; otherwise it just joins the list.
        if (pickSeqRef.current === seq) handlePickBatchAccount(accountId);
    };

    /**
     * The start of any run that ends in a result on this screen: clear the
     * previous run's results (a second statement never shows the first one's
     * numbers) and read the score's delta baseline. Shared by an upload and a
     * website money check. Returns the storage keys the upload path bumps
     * afterwards; a website audit never touches them.
     *
     * `runId` was claimed from the run tracker by the caller, in the same
     * tick: a later run can begin while this one is reading storage, and then
     * this one must not touch the baseline (the caller checks the run is still
     * active before it does anything else).
     */
    const beginAnalysisRun = async (runId: number) => {
        setWebAuditMismatch(null);
        setCoverage(null);
        setServerCoverage(null);
        setRowsSource(null);
        setRestoredScanAt(null);
        setDuplicateGroups([]); // clear any duplicates from a previous run
        setReconciliation(null);
        // Clear the previous run's backfill offer/result so a second statement
        // never shows the first one's numbers.
        setItemizedLines([]);
        setBackfillStatus('none');
        setBackfillResult(null);
        setStatementScore(null);
        setScoreEvidence(null);
        setScoreV2(null);

        // Baseline bookkeeping for the score's delta chip. Best-effort: never
        // blocks or fails the analysis if storage is unavailable.
        let firstScan = false;
        const scanCountKey = user ? `@stashai:statement_scans:${user.id}` : null;
        const firstScoreKey = user ? `@stashai:first_statement_score:${user.id}` : null;
        if (scanCountKey) {
            try {
                const raw = await AsyncStorage.getItem(scanCountKey);
                firstScan = !raw;
            } catch {
                firstScan = false;
            }
        }
        if (!analysisRuns.isActive(runId)) return { scanCountKey, firstScoreKey };
        // The score from the user's very first scan. This is what licenses the
        // red ring: a 31 that was amber at signup renders red here, so the
        // frame has to be able to say "no change since your first scan" and
        // mean it. Without a baseline we show no chip — and without a chip we
        // don't render red (see the ScoreBlock call below).
        setFirstStatementScore(null);
        setFirstStatementScoreV2(null);
        if (firstScoreKey && !firstScan) {
            try {
                const raw = await AsyncStorage.getItem(firstScoreKey);
                const parsed = raw != null ? Number(raw) : NaN;
                if (Number.isFinite(parsed) && analysisRuns.isActive(runId)) setFirstStatementScore(parsed);
            } catch { /* no baseline — chip and red both stay off */ }
        }
        if (firstScoreV2Key && !firstScan) {
            try {
                const raw = await AsyncStorage.getItem(firstScoreV2Key);
                const parsed = raw != null ? Number(raw) : NaN;
                if (Number.isFinite(parsed) && analysisRuns.isActive(runId)) setFirstStatementScoreV2(parsed);
            } catch { /* no v2 baseline — the v2 chip and red stay off */ }
        }
        return { scanCountKey, firstScoreKey };
    };

    /**
     * Everything that happens to an analyze-bank-statement response once there
     * is one: the bills, the duplicate check, the Recent Activity offer, the
     * grounded budget, the score and the evidence behind it, insights,
     * warnings, reconciliation and coverage. ONE function, used both by a fresh
     * upload (handleAnalyse) and by a website money check handed over from
     * stashai.co.uk (loadWebAuditAnalysis), so the same analysis can never read
     * differently depending on how it arrived. Returns the score so the upload
     * path can seed its baseline, or null when `runId` was superseded while it
     * waited (nothing was written: the caller must not treat that as a result).
     *
     * The one await in here comes FIRST and every state write comes after it in
     * one synchronous stretch, so two runs can never leave half of each on screen.
     */
    const processAnalysisResponse = async (
        data: any,
        ctx: { files: number; screenshots: number; origin: 'upload' | 'web_audit' | 'restore' },
        runId: number,
        opts: {
            /** The profile the saved result was computed against; absent = read the live one. */
            profile?: StatementProfile | null;
            /** Set only for a result brought back from the device: when that scan ran. */
            restoredAt?: string | null;
        } = {},
    ): Promise<{ score: StatementScore | null; scoreV2: ScoreV2 | null; profile: StatementProfile | null } | null> => {
        // The user's set monthly income and student context, unless the saved
        // result carries the snapshot it was originally computed against.
        let profile: StatementProfile | null = opts.profile ?? null;
        if (!profile) {
            const { data: fetched } = await supabase
                .from('profiles')
                .select('monthly_income, income_sources, living_situation')
                .eq('id', user!.id)
                .single();
            profile = (fetched as StatementProfile | null) ?? null;
        }
        // Another run began while the profile was on the wire: its result is the
        // one to show, this one says nothing.
        if (!analysisRuns.isActive(runId)) return null;

        // ONE pure function reads the payload (lib/statementResponse): the bills,
        // the Recent Activity offer, the grounded budget and the score, so a fresh
        // upload, a website check and a result restored from the device cannot read
        // differently. Here it is only turned into state.
        const view = processStatementResponse(data, {
            profile,
            currencyCode,
            currencySymbol,
            now: new Date(),
        });
        const { subs, score } = view;
        setSubscriptions(subs);

        // Flag duplicate recurring subscriptions — within this statement
        // and against what the user already tracks — with a heads-up. A restored
        // result still shows the banner but does not pop the alert again.
        void runDuplicateCheck(subs, runId, ctx.origin !== 'restore');

        setItemizedLines(view.itemizedLines);
        setBackfillStatus(view.backfillStatus);
        setSuggestedBudget(view.budget);
        setStatementScore(score);
        // v2 comes from the server, never from the profile's income. It is read
        // from the same payload (so a restored scan shows what the fresh one
        // did); a malformed or other-version value is null and v1 shows as before.
        const parsedV2 = parseScoreV2(data?.score_v2 ?? data?.analysis?.score_v2);
        setScoreV2(parsedV2);
        setScoreEvidence(view.scoreEvidence);
        setInsights(view.insights);
        setWarnings(view.warnings);
        setMonthlyIncomeEstimate(view.monthlyIncomeEstimate);
        setExpandedBucket(null);
        setReconciliation(view.reconciliation);

        const hadScreenshots = ctx.screenshots > 0;
        if (view.dateRange) {
            setCoverage({ from: view.dateRange.from, to: view.dateRange.to, fromScreenshots: hadScreenshots });
        }
        setServerCoverage(view.serverCoverage);
        setRowsSource(view.rowsSource);

        if (ctx.origin === 'upload') {
            track('statement_scan_completed', {
                files: ctx.files,
                screenshots: ctx.screenshots,
                months_covered: view.scoreEvidence.monthsCovered ?? 0,
                transaction_count: view.scoreEvidence.transactionCount ?? 0,
                cached: data?.cached === true,
            });
        }
        setWebAuditOrigin(ctx.origin === 'web_audit');
        setRestoredScanAt(ctx.origin === 'restore' ? (opts.restoredAt ?? null) : null);

        return { score, scoreV2: parsedV2, profile };
    };

    /**
     * The baseline a finished result seeds (once): a v2 result uses the v2 key
     * and its own number, never the v1 key. A not-eligible v2 result has no
     * number, so it seeds nothing and the first ELIGIBLE one becomes the origin.
     */
    const baselineFor = (
        processed: { score: StatementScore | null; scoreV2: ScoreV2 | null },
        firstScoreKey: string | null,
    ): { firstScoreKey: string | null; score: number | null } =>
        processed.scoreV2
            ? { firstScoreKey: firstScoreV2Key, score: processed.scoreV2.score }
            : { firstScoreKey, score: processed.score?.score ?? null };

    /**
     * Show a website money check (stashai.co.uk) exactly as a fresh scan would
     * show it: same processing, same score, same budget, same Recent Activity
     * offer, same apply step and the same Pro sheet where there is one. What it
     * never does is upload anything, call analyze-bank-statement or spend one of
     * the account's scans: the analysis was made on the website. Only the
     * first-score baseline is seeded (once), because this IS their first score;
     * the scan counter is left alone.
     *
     * Two rules about the pending code (lib/webAudit.ts): it is spent only once
     * the shared processing has succeeded (a failure keeps it, so the next
     * launch retries), and an audit in another currency than this account's is
     * never processed at all. The website always saves GBP and its amounts are
     * bare numbers, so under a different currency they would be scored and
     * saved as that currency. That is checked against the same `currencyCode`
     * the score is computed with, and is terminal: retrying cannot change it.
     *
     * A third: it is spent only by the run whose result is the one showing. The
     * audit is its own run (analysisRuns), and a run that was superseded before
     * it landed (a newer link, or an upload started meanwhile) says nothing and
     * spends nothing, so its code stays for the next cold start.
     */
    const loadWebAuditAnalysis = async (audit: ClaimedWebAudit) => {
        if (!user) return;
        const mismatch = webAuditCurrencyMismatch(audit.payload, currencyCode);
        if (mismatch) {
            // This link is the newest: an older audit still loading must not land
            // (or acknowledge) underneath the notice that says this one was refused.
            analysisRuns.begin();
            setWebAuditMismatch(mismatch);
            void discardWebAudit(audit.code);
            return;
        }
        const runId = analysisRuns.begin();
        try {
            const { firstScoreKey } = await beginAnalysisRun(runId);
            if (!analysisRuns.isActive(runId)) return;
            const processed = await processAnalysisResponse(responseFromWebAuditPayload(audit.payload), {
                files: 0,
                screenshots: 0,
                origin: 'web_audit',
            }, runId);
            if (!processed || !analysisRuns.isActive(runId)) return;
            // Shown exactly as a scan would show it: the audit is spent.
            void acknowledgeWebAuditLoaded(audit.code);
            const webBaseline = baselineFor(processed, firstScoreKey);
            if (webBaseline.firstScoreKey && webBaseline.score != null) {
                try {
                    const existing = await AsyncStorage.getItem(webBaseline.firstScoreKey);
                    if (existing == null) await AsyncStorage.setItem(webBaseline.firstScoreKey, String(webBaseline.score));
                } catch {
                    // Non-critical: no baseline just means no delta chip.
                }
            }
            if (analysisRuns.isActive(runId)) setExpandWhenReady(true);
        } catch (error) {
            if (!analysisRuns.isActive(runId)) return;
            if (__DEV__) console.warn('[Import] web audit load failed:', error);
            Alert.alert('Analysis Failed', 'There was an error analyzing your statements.');
        }
    };

    // Pick up an audit handed over by lib/webAuditNavigation: on mount, and
    // again whenever one arrives while this tab is already mounted (tab screens
    // stay mounted, so a second open must not need a remount). Not while the Pro
    // check still has the screen on its spinner: the handoff simply waits (it is
    // held for a couple of minutes), so a duplicate-subscription alert never
    // lands over a spinner and the results sheet exists when it is asked to
    // open. Nor before the account's currency has been read: it reads as GBP
    // until then, which would let a non-GBP account's check through the
    // currency guard. Nor while an upload is analysing: the two would fill the
    // same state, so the handoff stays where it is (not taken) and handleAnalyse
    // looks again through takeWebAuditRef once the upload has ended. The audit
    // must have been claimed by the account showing it (takeWebAuditForAccount).
    // The subscription reads the latest closure through a ref.
    const loadWebAuditRef = useRef(loadWebAuditAnalysis);
    loadWebAuditRef.current = loadWebAuditAnalysis;
    useEffect(() => {
        if (!acceptWebAudit || !user?.id || loadingPro || currencyLoading) return;
        const take = () => {
            if (!analysisRuns.canStartWebAudit()) return;
            const heldId = peekWebAuditHandoffId();
            if (heldId !== null && heldId === leftForFreshScanRef.current) return;
            // Only this account's own audit: one claimed under another account
            // is dropped (its pending code stays), never shown here.
            const audit = takeWebAuditForAccount(user.id);
            if (audit) void loadWebAuditRef.current(audit);
        };
        takeWebAuditRef.current = take;
        take();
        const unsubscribe = subscribeWebAuditHandoff(take);
        return () => {
            if (takeWebAuditRef.current === take) takeWebAuditRef.current = null;
            unsubscribe();
        };
    }, [acceptWebAudit, user?.id, loadingPro, currencyLoading, analysisRuns]);

    // The results sheet only exists once the Pro check has let the screen
    // render, so a freshly loaded audit opens it then, after the sheet has laid out.
    useEffect(() => {
        if (!expandWhenReady || loadingPro) return;
        const timer = setTimeout(() => {
            reviewSheetRef.current?.expand();
            setExpandWhenReady(false);
        }, 350);
        return () => clearTimeout(timer);
    }, [expandWhenReady, loadingPro]);

    /**
     * One upload at a time, reserved from the tap on Analyse (before the live
     * Pro check, which is a network call) until it has fully ended, whichever way
     * it ends. A website audit that arrives meanwhile is not taken (see the
     * handoff effect) and stays held. When the upload ends:
     *  - it failed or produced nothing: the screen has no result, so the held
     *    audit is looked for again here and lands on its own;
     *  - it produced a result: that result is what the person is looking at and
     *    it is kept. The held audit is left alone (leftForFreshScanRef) and its
     *    code stays pending: a fresh Money Scan or the next cold start loads it.
     */
    const handleAnalyse = async () => {
        if (!analysisRuns.reserveUpload()) return;
        uploadProducedResultRef.current = false;
        try {
            await analyseStatements();
        } finally {
            analysisRuns.releaseUpload();
            if (uploadProducedResultRef.current) leftForFreshScanRef.current = peekWebAuditHandoffId();
            else takeWebAuditRef.current?.();
        }
    };

    const analyseStatements = async () => {
        // Live Pro check — kept for the UI's own copy, but it no longer gates:
        // the server grants every user 3 free analyses and answers 402 after
        // that, which is the ONE place the quota is decided.
        const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });
        setIsPro(liveIsPro);
        if (uploadedFiles.length === 0 && screenshots.length === 0) {
            Alert.alert('Nothing to analyse', 'Add a few screenshots of your transactions, or a CSV/PDF statement.');
            return;
        }

        track('statement_scan_started', { files: uploadedFiles.length, screenshots: screenshots.length });

        setIsAnalyzing(true);
        const runId = analysisRuns.begin();
        const { scanCountKey, firstScoreKey } = await beginAnalysisRun(runId);

        try {
            if (!analysisRuns.isActive(runId)) return;
            // Separate PDFs from text files
            const fileTexts: string[] = [];
            const filePdfs: string[] = []; // base64 encoded

            for (const file of uploadedFiles) {
                const ext = file.name.toLowerCase().split('.').pop();
                if (ext === 'pdf') {
                    // Read PDF as base64 for Gemini multimodal
                    try {
                        // Try FileSystem first (works for local cache URIs)
                        const base64 = await FileSystem.readAsStringAsync(file.uri, {
                            encoding: FileSystem.EncodingType.Base64,
                        });
                        if (!base64 || base64.length < 100) throw new Error('Empty base64');
                        filePdfs.push(base64);
                    } catch {
                        // Fallback: fetch as array buffer and encode manually
                        try {
                            const response = await fetch(file.uri);
                            const buffer = await response.arrayBuffer();
                            filePdfs.push(uint8ArrayToBase64(new Uint8Array(buffer)));
                        } catch (fallbackErr) {
                            console.error(`Failed to read PDF ${file.name}:`, fallbackErr);
                            Alert.alert('PDF Error', `Could not read "${file.name}". Please export your statement as a CSV or TXT file instead — these work best.`);
                            setIsAnalyzing(false);
                            return;
                        }
                    }
                } else {
                    try {
                        const response = await fetch(file.uri);
                        const text = await response.text();
                        if (!text || text.trim().length < 20) {
                            Alert.alert('Empty File', `"${file.name}" appears to be empty or unreadable.`);
                            setIsAnalyzing(false);
                            return;
                        }
                        fileTexts.push(text);
                    } catch (err) {
                        console.error(`Failed to read file ${file.name}:`, err);
                        Alert.alert('Error', `Could not read "${file.name}". Please ensure it is a valid CSV or TXT file.`);
                        setIsAnalyzing(false);
                        return;
                    }
                }
            }

            const { data, error } = await invokeAuthedFunction('analyze-bank-statement', {
                body: {
                    file_texts: fileTexts,
                    file_pdfs: filePdfs,
                    // Screenshots go up inline, exactly as picked. Per-image
                    // base64 is already size-capped by pickTransactionScreenshots.
                    file_images: screenshots.map(s => ({ data: s.base64, mimeType: s.mimeType })),
                },
            });

            // One id per arrived result: saved with it and used to count it, so the
            // same scan is never counted twice (fresh, then restored).
            const scanId = newScanId();

            // The screen was left while the statement was being read. Nothing here
            // may touch state or raise an alert, but the finished result is kept so
            // the user gets it back on their next visit. It is saved as UNSEEN: the
            // baseline and the scan counter belong to a result someone looked at.
            if (!mountedRef.current) {
                if (user && data?.analysis) {
                    void saveLastScan(user.id, { data, profile: null, currencyCode, seen: false, scanId });
                }
                return;
            }

            // A newer run took the screen while this one was on the wire: its
            // answer is not the one showing, so it raises nothing and changes nothing.
            if (!analysisRuns.isActive(runId)) return;

            if (error) {
                console.error('Edge Function Error:', error);
                const parsedError = await parseFunctionInvokeError(error, {
                    defaultMessage: 'There was an error analyzing your statements.',
                    statusMessages: ANALYSIS_ERROR_MESSAGES,
                    // The quota copy is ours, not the server's raw string.
                    overrideWithStatusMessageFor: [401, 402],
                });
                setIsAnalyzing(false);
                track('statement_scan_failed', { code: parsedError.code ?? String(parsedError.status ?? 'unknown') });
                if (isQuotaError(parsedError)) {
                    // Canonical copy, not parsedError.message — a PRO_REQUIRED
                    // code without a 402 status carries the server's raw
                    // untranslated string.
                    promptUpgrade();
                    return;
                }
                if (parsedError.code === 'INVALID_PROVIDER_RESPONSE') {
                    Alert.alert(
                        'Analysis Failed',
                        'Atlas couldn\'t read this statement cleanly. CSV exports work best; for PDFs, use an unlocked statement with selectable text.',
                        [
                            { text: 'OK', style: 'cancel' },
                            { text: 'Try Again', onPress: () => { void handleAnalyse(); } },
                        ],
                    );
                    return;
                }
                Alert.alert('Analysis Failed', analysisFailureMessage(parsedError));
                return;
            }

            if (data?.analysis) {
                const processed = await processAnalysisResponse(data, {
                    files: uploadedFiles.length,
                    screenshots: screenshots.length,
                    origin: 'upload',
                }, runId);
                // Left the screen while the profile was on the wire: same as above.
                if (!processed && !mountedRef.current && user) {
                    void saveLastScan(user.id, { data, profile: null, currencyCode, seen: false, scanId });
                }
                if (!processed) return;
                uploadProducedResultRef.current = true;
                // The result is on screen, so it can be brought back if the user
                // leaves. Kept with the profile it was computed against, so a
                // restored budget and score are the ones that were shown.
                if (user) {
                    void saveLastScan(user.id, { data, profile: processed.profile, currencyCode, seen: true, scanId });
                }

                // Screenshots are memory-only — drop them (and the picker's
                // cache copies) the moment the analysis they were picked for
                // has landed.
                void deletePickerCacheCopies(screenshots.map(s => s.uri));
                setScreenshots([]);
                reviewSheetRef.current?.expand();

                // The user has seen this result: count the scan and seed the
                // baseline the delta chip compares against, once. Best-effort,
                // never blocks the UI.
                setScannedBefore(true);
                const baseline = baselineFor(processed, firstScoreKey);
                await recordSeenScan({
                    scanId,
                    countedKey: user ? countedScansKey(user.id) : null,
                    scanCountKey,
                    firstScoreKey: baseline.firstScoreKey,
                    score: baseline.score,
                });
            } else {
                Alert.alert('Analysis Empty', 'No data could be extracted from these documents.');
            }

        } catch (error: any) {
            if (!analysisRuns.isActive(runId)) return;
            console.error('Analysis Error:', error);
            const parsedError = await parseFunctionInvokeError(error, {
                defaultMessage: 'Failed to analyse the statements.',
                statusMessages: ANALYSIS_ERROR_MESSAGES,
                overrideWithStatusMessageFor: [401, 402],
            });
            track('statement_scan_failed', { code: parsedError.code ?? String(parsedError.status ?? 'unknown') });
            if (isQuotaError(parsedError)) {
                promptUpgrade();
            } else if (parsedError.code === 'INVALID_PROVIDER_RESPONSE') {
                Alert.alert(
                    'Analysis Failed',
                    'Atlas couldn\'t read this statement cleanly. CSV exports work best; for PDFs, use an unlocked statement with selectable text.',
                    [
                        { text: 'OK', style: 'cancel' },
                        { text: 'Try Again', onPress: () => { void handleAnalyse(); } },
                    ],
                );
            } else {
                Alert.alert('Analysis Failed', analysisFailureMessage(parsedError));
            }
        } finally {
            if (mountedRef.current) {
                setIsAnalyzing(false);
                // A scan that landed or hit the 402 wall changes what is left.
                void refreshFreeTries();
            }
        }
    };

    const toggleSubscription = (index: number) => {
        setSubscriptions(prev => {
            const copy = [...prev];
            copy[index].keep = !copy[index].keep;
            return copy;
        });
    };

    // Bring back the last finished scan. A scan the user left the screen on (or
    // that finished after they left) is theirs: re-running the statement costs a
    // scan and a minute, and must never be what they compare it against. It goes
    // through the SAME processing as a fresh result, against the profile snapshot
    // it was computed with, so the budget and the score are the ones they saw.
    // Not when a run (an upload, or a website money check) already owns the
    // screen, and not in another currency than the one it was computed in.
    useEffect(() => {
        if (!user?.id || loadingPro || currencyLoading) return;
        if (!analysisRuns.isActive(0)) return;
        const userId = user.id;
        let cancelled = false;
        void (async () => {
            const saved = await loadLastScan(userId);
            if (cancelled || !saved || !mountedRef.current) return;
            if (saved.currencyCode !== currencyCode) return;
            if (!analysisRuns.isActive(0)) return;
            const runId = analysisRuns.begin();
            try {
                const { scanCountKey, firstScoreKey } = await beginAnalysisRun(runId);
                if (!analysisRuns.isActive(runId)) return;
                const processed = await processAnalysisResponse(
                    saved.data,
                    { files: 0, screenshots: 0, origin: 'restore' },
                    runId,
                    { profile: saved.profile, restoredAt: saved.savedAt },
                );
                if (!processed || !analysisRuns.isActive(runId)) return;
                // First time the user sees a result that finished after they left:
                // only now does it count as a scan and become the baseline.
                if (!saved.seen) {
                    // Idempotent per scan id: the counted marker is written (awaited)
                    // before the counter moves, so a restore can never count it twice.
                    const baseline = baselineFor(processed, firstScoreKey);
                    await recordSeenScan({
                        scanId: saved.scanId,
                        countedKey: countedScansKey(userId),
                        scanCountKey,
                        firstScoreKey: baseline.firstScoreKey,
                        score: baseline.score,
                    });
                    await markLastScanSeen(userId);
                    if (mountedRef.current) setScannedBefore(true);
                }
                // Only a result they have not seen yet opens itself. One they
                // already saw stays behind the quiet "Your last scan" row: tapping
                // Scan statement to add a new one must land on the upload screen,
                // not under a results sheet that slides up by itself.
                if (!saved.seen && analysisRuns.isActive(runId)) setExpandWhenReady(true);
            } catch (error) {
                // A saved payload that cannot be read is not worth keeping.
                if (__DEV__) console.warn('[Import] restoring the last scan failed:', error);
                void clearLastScan(userId);
            }
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, loadingPro, currencyLoading]);

    /** "Scan a new statement": forget the restored scan and go back to the upload state. */
    const handleScanNewStatement = () => {
        reviewSheetRef.current?.close();
        setRestoredScanAt(null);
        setSubscriptions([]);
        setSuggestedBudget(null);
        setStatementScore(null);
        setScoreEvidence(null);
        setScoreV2(null);
        setInsights([]);
        setWarnings([]);
        setDuplicateGroups([]);
        setReconciliation(null);
        setCoverage(null);
        setServerCoverage(null);
        setRowsSource(null);
        setItemizedLines([]);
        setBackfillStatus('none');
        setBackfillResult(null);
        setWebAuditOrigin(false);
        if (user) void clearLastScan(user.id);
    };

    const togglePassedCharge = (index: number) => {
        setSubscriptions(prev => {
            const copy = [...prev];
            copy[index] = { ...copy[index], includePassedCharge: !copy[index].includePassedCharge };
            return copy;
        });
    };

    const setSubSourceAccount = (index: number, accountId: string) => {
        setSubscriptions(prev => {
            const copy = [...prev];
            copy[index] = { ...copy[index], sourceAccountId: accountId };
            return copy;
        });
    };

    /** Friendly short date ("Jul 1") from a YYYY-MM-DD string. */
    const formatBillingDate = (iso?: string | null): string => {
        if (!iso) return '';
        const d = new Date(`${iso}T00:00:00`);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    };

    /**
     * Detect duplicate recurring subscriptions across the imported batch AND the
     * user's already-tracked subscriptions, then surface a heads-up popup. The
     * persistent banner in the review sheet keeps the detail visible.
     */
    const runDuplicateCheck = async (subs: SubscriptionMatch[], runId: number, alertUser = true) => {
        try {
            let existing: { merchant?: string | null; name?: string | null; amount: number; frequency?: string | null }[] = [];
            if (user) {
                const { data } = await supabase
                    .from('subscriptions')
                    .select('merchant, amount, cycle')
                    .eq('user_id', user.id)
                    .eq('is_active', true);
                existing = (data || []).map((r: any) => ({
                    merchant: r.merchant,
                    amount: Number(r.amount) || 0,
                    frequency: r.cycle,
                }));
            }
            // A newer run owns the screen now: these bills are not the ones
            // showing, so neither the groups nor the alert belong to it.
            if (!analysisRuns.isActive(runId)) return;

            const groups = collectImportDuplicates(
                subs.map(s => ({
                    name: s.name,
                    amount: s.amount,
                    frequency: s.frequency,
                    duplicateCount: s.duplicate_count ?? null,
                })),
                existing,
            );
            setDuplicateGroups(groups);

            if (alertUser && groups.length > 0) {
                const top = groups[0];
                const extra = groups.length > 1
                    ? `\n\nPlus ${groups.length - 1} more possible duplicate${groups.length - 1 > 1 ? 's' : ''} below.`
                    : '';
                Alert.alert(
                    'Duplicate subscription spotted',
                    `Hey — I noticed you have a duplicate subscription on ${top.service}. You appear to be paying for it ${top.count}× (about ${formatMoney(top.monthlyWaste, currencyCode)}/mo on the extra). Did you know?${extra}`,
                    [{ text: 'Got it' }],
                );
            }
        } catch (e) {
            if (__DEV__) console.warn('[Import] duplicate check failed:', e);
        }
    };

    /**
     * Record an already-passed subscription charge into the user's account
     * history so the app reflects the real spend. The user opted in via the
     * review toggle, which means "this charge isn't in my history yet — add it",
     * so we mirror the canonical subscription-charge path (lib/subscriptionBilling
     * .processSubscriptionBilling): the insert's `type='expense'` lets the DB
     * trigger maintain current_account_balance, and we decrement the manual
     * wallet balances the same way so both balance systems stay in sync.
     *
     * Idempotent: skips when a matching charge already exists that month, so a
     * re-import never double-charges.
     */
    const logPassedCharge = async (sub: SubscriptionMatch, isoDate: string) => {
        if (!user) return;
        const amount = Math.abs(Number(sub.amount) || 0);
        if (amount <= 0) return;
        try {
            // Before the duplicate check, so no lookup widens check-then-insert.
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);
            const monthStart = new Date(`${isoDate.slice(0, 7)}-01T00:00:00`);
            const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
            const { data: existingTx } = await supabase
                .from('transactions')
                .select('id')
                .eq('user_id', user.id)
                .eq('merchant', sub.name)
                .eq('amount', -amount)
                .gte('created_at', monthStart.toISOString())
                .lt('created_at', monthEnd.toISOString())
                .limit(1);
            if (existingTx && existingTx.length > 0) return;

            const { error: txError } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: -amount,
                merchant: sub.name,
                category: 'Subscriptions',
                type: 'expense', // drives the current_account_balance trigger
                description: `${sub.name} – subscription`,
                is_verified: true,
                created_at: new Date(`${isoDate}T12:00:00`).toISOString(),
                ...currencyCodeField(walletCurrency),
            });
            if (txError) {
                if (__DEV__) console.warn('[Import] logPassedCharge insert failed:', txError.message);
                return; // don't touch the wallet if the charge wasn't recorded
            }

            // Keep the manual wallet balance in sync, exactly as the billing
            // worker does for an auto-billed subscription.
            const { data: profile } = await supabase
                .from('profiles')
                .select('manual_wallet_balance, wallet_balance')
                .eq('id', user.id)
                .single();
            const current =
                Number(profile?.manual_wallet_balance) ||
                Number(profile?.wallet_balance) ||
                0;
            const next = current - amount;
            await supabase
                .from('profiles')
                .update({ manual_wallet_balance: next, wallet_balance: next })
                .eq('id', user.id);
            emitDashboardInvalidate('statement-passed-charge');
        } catch (e) {
            if (__DEV__) console.warn('[Import] logPassedCharge failed:', e);
        }
    };

    /**
     * Backfill the statement's itemized lines into Recent Activity.
     *
     * BALANCE-NEUTRAL by construction: every row is written with
     * source='statement_import' (the DB balance and points triggers skip that
     * source) and NO wallet helper is called. This is history the user already
     * lived through — re-charging their wallet for it would be wrong twice
     * over: the money left months ago, and the statement is the record of it.
     *
     * Deliberately separate from logPassedCharge(), which stays exactly as it
     * was: that one records a charge the user says is NOT yet in their history,
     * so it intentionally moves the balance and is NOT a statement_import row.
     *
     * Idempotent on re-import, and safe against double-counting what the user
     * already logged BY HAND: the dedupe reads every one of the user's
     * transactions inside the span — NOT just prior statement_import rows —
     * matched on (local day, signed amount, merchant lowercased) and skipped.
     * Filtering the dedupe query by source was the bug: a statement line that
     * duplicated a manually-logged coffee inserted anyway, and budgets, runway
     * and insights all sum `transactions` unfiltered, so it counted twice.
     */
    const handleBackfillActivity = async () => {
        if (!user || itemizedLines.length === 0) return;
        setBackfillStatus('saving');
        // Analytics: one attempt and one save try per tap on "Add to Recent Activity".
        const journey = backfillJourneyRef.current?.journey ?? null;
        const saveTry = journey?.beginAttempt('statement_import').beginSave() ?? null;
        journey?.stage('saving_server');
        // Counted outside the try: a later chunk can fail after earlier ones
        // landed, and the dashboard must still hear about those.
        let inserted = 0;
        try {
            // Statement lines are read in the wallet currency, like the rest of
            // this screen. Resolved before the duplicate check below.
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);
            // Only the incoming span needs checking for duplicates, but ALL of
            // the user's rows in that span do — a manually-logged transaction is
            // just as much a duplicate as a previously-imported one.
            const sortedDates = itemizedLines.map(l => l.date).sort();
            const spanStart = new Date(`${sortedDates[0]}T00:00:00`);
            const spanEnd = new Date(`${sortedDates[sortedDates.length - 1]}T23:59:59`);

            const { data: existingRows, error: existingErr } = await supabase
                .from('transactions')
                .select('created_at, amount, merchant')
                .eq('user_id', user.id)
                .gte('created_at', spanStart.toISOString())
                .lte('created_at', spanEnd.toISOString());
            if (existingErr) throw existingErr;

            const seen = new Set(
                (existingRows ?? []).map((r: any) => backfillDedupeKey(
                    localDayKey(String(r.created_at ?? '')),
                    Number(r.amount) || 0,
                    String(r.merchant ?? ''),
                )),
            );

            const rows: Record<string, unknown>[] = [];
            let skipped = 0;
            for (const line of itemizedLines) {
                const signedAmount = line.type === 'income' ? line.amount : -line.amount;
                const key = backfillDedupeKey(line.date, signedAmount, line.merchant);
                if (seen.has(key)) {
                    skipped++;
                    continue;
                }
                // Guard against duplicates WITHIN this batch too, so one press
                // can't insert the same line twice.
                seen.add(key);
                rows.push({
                    user_id: user.id,
                    merchant: line.merchant,
                    description: line.merchant,
                    amount: signedAmount,
                    type: line.type,
                    category: line.category,
                    source: 'statement_import',
                    // Local noon, same idiom as logPassedCharge — far enough
                    // from midnight that no timezone offset shifts the day.
                    created_at: new Date(`${line.date}T12:00:00`).toISOString(),
                    // Already-happened history: nothing for the review queue to
                    // verify, so it never nags the user about imported rows.
                    is_verified: true,
                    ...currencyCodeField(walletCurrency),
                });
            }

            for (let i = 0; i < rows.length; i += BACKFILL_CHUNK_SIZE) {
                const chunk = rows.slice(i, i + BACKFILL_CHUNK_SIZE);
                // .select('id') so the count is rows the DB ACCEPTED, not rows
                // we sent — an RLS filter or a partial write would otherwise be
                // reported to the user as a full success.
                const { data: insertedRows, error: insertErr } = await supabase
                    .from('transactions')
                    .insert(chunk)
                    .select('id');
                if (insertErr) throw insertErr;
                inserted += (insertedRows ?? []).length;
            }

            setBackfillResult({ inserted, skipped });
            setBackfillStatus('done');
            // Statement history really saved: first value / a meaningful return for the free-Pro pilot (EXPERIMENT.md).
            if (inserted > 0) noteSavedWork(user.id, { path: 'statement', action: 'scan_saved' });
            safeEmit(() => track('statement_backfill_accepted', {
                inserted, skipped, ...(journey?.id ? { journey_id: journey.id } : {}),
            }));
            // Analytics: the save try (the statement's span as day buckets only), then the journey's end.
            safeEmit(() => {
                const days = itemizedLines.map((line) => line.date).sort();
                saveTry?.result({
                    outcome: inserted === 0 && skipped > 0 ? 'duplicates_only' : 'server_confirmed',
                    items: { saved: inserted, duplicate: skipped },
                    ...(days.length > 0 ? { logDelayNewest: logDelayBucket(days[days.length - 1]) } : {}),
                    ...(days.length > 1 ? { logDelayOldest: logDelayBucket(days[0]) } : {}),
                });
                journey?.end();
            });
        } catch (e: any) {
            if (__DEV__) console.warn('[Import] activity backfill failed:', e?.message ?? e);
            setBackfillStatus('offer');
            Alert.alert('Could not add history', 'We could not add those transactions. Please try again.');
            // Analytics: the offer comes back, so the journey stays open, also
            // on the route copy left for another tab (the offer is still there
            // when it is back). Only an unmounted screen ends it here: its
            // unmount end was held back while the save ran.
            safeEmit(() => {
                const code = classifyExpenseError(e);
                saveTry?.result({
                    outcome: 'failed',
                    errorCode: code.error_code,
                    errorStatus: code.error_status,
                    ...(inserted > 0 ? { items: { saved: inserted } } : {}),
                });
                if (!mountedRef.current) journey?.end({ exitVia: 'unmount' });
            });
        } finally {
            if (inserted > 0) emitDashboardInvalidate('statement-backfill');
        }
    };

    const handleApplyToProfile = async () => {
        if (!user) return;

        // Check if an existing budget is set and warn before overriding
        if (suggestedBudget) {
            const { data: existingProfile } = await supabase
                .from('profiles')
                .select('budget_limits, monthly_budget')
                .eq('id', user.id)
                .single();

            const hasExistingBudget =
                existingProfile?.budget_limits != null ||
                existingProfile?.monthly_budget != null;

            if (hasExistingBudget) {
                const confirmed = await new Promise<boolean>((resolve) => {
                    Alert.alert(
                        'Override Existing Budget?',
                        'You already have a budget set. Applying this analysis will replace it with the AI-generated budget.',
                        [
                            { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
                            { text: 'Override', style: 'destructive', onPress: () => resolve(true) },
                        ]
                    );
                });
                if (!confirmed) return;
            }
        }

        try {
            // Keep only selected
            const selectedSubs = subscriptions.filter(s => s.keep);

            // Per-subscription paying account. Fall back only when the whole
            // import is from one account — with mixed or unassigned files a
            // blanket default would silently mis-attribute rows the user never
            // assigned. NULL means no linkage — fine for legacy / skipped picker.
            // webAuditOrigin / restoredScanAt are set on every result that lands (processAnalysisResponse),
            // so both false means the result on screen came from the staged uploads.
            const fallbackAccountId = batchImportAccountId(!webAuditOrigin && !restoredScanAt, uploadedFiles, fileAccountMap, lastPickedAccountId);

            // 1. Upsert recurring payments — preserve each subscription's
            //    actual billing day, do NOT collapse every row onto the 1st
            //    of next month.
            if (selectedSubs.length > 0) {
                const paymentRows = selectedSubs.map(sub => {
                    // Prefer the schedule resolved (and shown) at analysis time;
                    // re-resolve only as a safety net.
                    const nextBillingDate = sub.nextBillingDate || resolveBillingSchedule(sub).nextBillingDate;
                    return {
                        user_id: user.id,
                        name: sub.name,
                        amount: Number(sub.amount) || 0,
                        frequency: sub.frequency || 'monthly',
                        next_due_date: nextBillingDate,
                        source: 'ai_detected',
                        ...statementAccountSourcePatch(sub.sourceAccountId, fallbackAccountId),
                    };
                });

                const { error: insertError } = await supabase
                    .from('recurring_payments')
                    .upsert(paymentRows, { onConflict: 'user_id,name', ignoreDuplicates: true });

                if (insertError) {
                    console.error('Error upserting recurring_payments:', insertError);
                    throw insertError;
                }

                // Also add to subscriptions table so they appear in the
                // Subscriptions/Billing tabs. billing_day must reflect the
                // ACTUAL day of the month the user is charged, not "today" —
                // the carousel and billing-cycle worker rely on it to roll
                // forward future cycles correctly.
                const subscriptionRows = selectedSubs.map(sub => {
                    const resolved = (sub.nextBillingDate && sub.billingDay)
                        ? { nextBillingDate: sub.nextBillingDate, billingDay: sub.billingDay }
                        : resolveBillingSchedule(sub);
                    return {
                        user_id: user.id,
                        name: sub.name,
                        merchant: sub.name,
                        amount: Number(sub.amount) || 0,
                        cycle: (sub.frequency === 'yearly' || sub.frequency === 'annual')
                            ? 'yearly'
                            : (sub.frequency === 'weekly' || sub.frequency === 'biweekly')
                                ? sub.frequency
                                : 'monthly',
                        category: 'Subscriptions',
                        billing_day: resolved.billingDay,
                        next_billing_date: resolved.nextBillingDate,
                        is_active: true,
                        ...statementAccountSourcePatch(sub.sourceAccountId, fallbackAccountId),
                    };
                });

                // Insert new subscriptions and reactivate/update existing rows
                // so the Subscriptions tab reflects an import immediately.
                for (const row of subscriptionRows) {
                    const { data: existing } = await supabase
                        .from('subscriptions')
                        .select('id')
                        .eq('user_id', user.id)
                        .eq('merchant', row.merchant)
                        .limit(1);
                    const existingId = existing?.[0]?.id;
                    if (!existingId && storeBillerFor(row.merchant)) {
                        // An "Apple" charge the user has already named (merchant
                        // "iCloud+", name kept as "Apple") is this same bill:
                        // don't add a second, unnamed copy of it.
                        const { data: named } = await supabase
                            .from('subscriptions')
                            .select('amount')
                            .eq('user_id', user.id)
                            .eq('is_active', true)
                            .eq('name', row.merchant)
                            .neq('merchant', row.merchant);
                        const amount = Math.abs(row.amount);
                        const alreadyNamed = (named || []).some(
                            (n: { amount: number | string | null }) =>
                                Math.abs(Math.abs(Number(n.amount) || 0) - amount) <= amount * 0.15,
                        );
                        if (alreadyNamed) continue;
                    }
                    if (existingId) {
                        const { error: updateSubError } = await supabase
                            .from('subscriptions')
                            .update(row)
                            .eq('id', existingId);
                        if (updateSubError) throw updateSubError;
                    } else {
                        const { error: addSubError } = await supabase.from('subscriptions').insert(row);
                        if (addSubError) throw addSubError;
                    }
                }

                notifySubscriptionsChanged();
                // The imported bills join the reserve before payday.
                emitDashboardInvalidate('statement-subscriptions-applied');
                scheduleAllSubscriptionReminders(currencySymbol).catch(() => {});

                // 1b. Log any already-passed charges the user opted to include,
                //     so their account history reflects the real spend. Uses the
                //     values shown in the review sheet for consistency.
                for (const sub of selectedSubs) {
                    if (sub.includePassedCharge && sub.alreadyPassedThisPeriod && sub.lastOccurrenceDate) {
                        await logPassedCharge(sub, sub.lastOccurrenceDate);
                    }
                }
            }

            // 2. Update AI-suggested 50/30/20 budget
            if (suggestedBudget) {
                // monthly_budget = needs + wants (what the user actively spends, excluding savings)
                const monthlyBudget = (suggestedBudget.needs?.total || 0) + (suggestedBudget.wants?.total || 0);

                const { error: budgetError } = await supabase
                    .from('profiles')
                    .update({
                        budget_limits: suggestedBudget,
                        ...(monthlyBudget > 0 ? { monthly_budget: monthlyBudget } : {}),
                    })
                    .eq('id', user.id);

                if (budgetError) {
                    console.error('Error updating budget_limits:', budgetError);
                    throw budgetError;
                }

                // Populate category_budgets — THIS is the table the dashboard and
                // budget screen actually read; the budget_limits JSON above is
                // not consumed by the UI. Without this the generated per-category
                // budget never appears, so the import "does nothing".
                //
                // Spend categories only (needs + wants): Savings is a goal, not a
                // spending ceiling, and monthly_budget already excludes it — a
                // "Savings" card could never be "spent" and would skew the math.
                // Fold every line onto the canonical categories (the analyzer is
                // prompted to use them, but the model can still drift) — a raw
                // freeform name here would never match spend on the budget card.
                const folded = foldBudgetLinesToCanonical(
                    (['needs', 'wants'] as const).flatMap((bucket) =>
                        Object.entries(suggestedBudget[bucket]?.categories || {})
                            .map(([category, amount]) => ({ category, amount: Number(amount) }))),
                    { excludeSavings: true, currencyCode },
                );

                const categoryRows = Object.entries(folded)
                    .map(([category_name, monthly_limit]) => ({
                        user_id: user.id,
                        category_name,
                        monthly_limit,
                    }));

                // Applying an import REPLACES the spend budget (the user confirmed
                // an override above). Prune every existing row this import doesn't
                // set — stale canonical limits, the Savings card, AND any legacy
                // freeform rows ("Rent/Mortgage") which the dashboard would
                // otherwise fold on top of the new canonical rows (double-count).
                // Only do this when we actually have a new budget to apply, so we
                // never wipe the user's budget to nothing.
                if (categoryRows.length > 0) {
                    const keepNames = new Set(categoryRows.map((r) => r.category_name));
                    const { data: existingRows } = await supabase
                        .from('category_budgets')
                        .select('category_name')
                        .eq('user_id', user.id);
                    const toDelete = [...new Set((existingRows ?? []).map((r: any) => String(r.category_name)))]
                        .filter((c) => !keepNames.has(c));
                    if (toDelete.length > 0) {
                        await supabase
                            .from('category_budgets')
                            .delete()
                            .eq('user_id', user.id)
                            .in('category_name', toDelete);
                    }

                    const { error: catError } = await supabase
                        .from('category_budgets')
                        .upsert(categoryRows, { onConflict: 'user_id,category_name' });
                    if (catError) {
                        console.error('Error upserting category_budgets:', catError);
                        throw catError;
                    }
                }
            }

            // Bills and a budget the person reviewed and applied: a completed money action (EXPERIMENT.md).
            // One note per apply; the milestone itself allows one return a day.
            if (selectedSubs.length > 0) noteReturnAction(user.id, 'bill_reviewed');
            else if (suggestedBudget) noteReturnAction(user.id, 'plan_updated');

            Alert.alert('Success', 'Profile updated with your imported data!');
            reviewSheetRef.current?.close();
            // Applied: the saved scan has done its job, so it is not offered back.
            setRestoredScanAt(null);
            void clearLastScan(user.id);
            // Clear file → account linkage now that it's persisted.
            setExplicitAccountMap({});
            setLastPickedAccountId(null);

            // Importing a statement that found ≥3 subscriptions is a strong
            // "this app is useful" moment — ask for an App Store review.
            // maybeRequestReview gates internally (90-day cap, no recent error).
            if (subscriptions.length >= 3) {
                setTimeout(() => {
                    maybeRequestReview('first_bank_import').catch(() => {});
                }, 1500);
            }

        } catch (err: any) {
            Alert.alert('Error Saving', err.message || 'Could not save your preferences.');
        }
    };


    // Spending Score meta line — the same "{n} subscriptions · {amount}/mo"
    // unit the onboarding reveal shows, so one statement reads identically in
    // both places. Colour and grade word come from <ScoreBlock> / lib/scoreBands.
    const scoreMetaLine = statementScore
        ? translateUiString(
              statementScore.pillars.subscriptions.count === 1
                  ? '{n} subscription · {amount}/mo'
                  : '{n} subscriptions · {amount}/mo',
          )
              .replace('{n}', String(statementScore.pillars.subscriptions.count))
              .replace(
                  '{amount}',
                  formatIsolatedAmount(
                      currencySymbol,
                      Math.round(statementScore.pillars.subscriptions.monthly).toLocaleString(),
                  ),
              )
        : null;

    // Coverage chip — what window the screenshots actually spanned. Purely
    // informational: it never blocks applying, it just tells the user how much
    // statement the read stands on, and how to widen it.
    const coverageLine =
        coverage && coverage.fromScreenshots
            ? translateUiString('Covered {from} – {to}')
                  // FSI…PDI isolates: each date is one atomic bidi run, so the
                  // en dash can't visually swap {from}/{to} inside RTL text
                  // (same class of bug as the AED amount-range reversal).
                  .replace('{from}', `\u2068${formatBillingDate(coverage.from)}\u2069`)
                  .replace('{to}', `\u2068${formatBillingDate(coverage.to)}\u2069`)
            : null;
    const coverageIsThin = (() => {
        if (!coverage) return false;
        const from = new Date(`${coverage.from}T00:00:00`);
        const to = new Date(`${coverage.to}T00:00:00`);
        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return false;
        return (to.getTime() - from.getTime()) / 86_400_000 < 60;
    })();

    // What the read stands on, from the server's own count and window
    // (`analysis.coverage`): one line under the score. Each date is one atomic
    // bidi run, as above. Absent on an older server, which renders nothing here
    // and keeps the screenshot "Covered" chip as it was.
    const isolateDate = (iso: string): string => `\u2068${formatBillingDate(iso)}\u2069`;
    const serverCoverageLine = (() => {
        if (!serverCoverage) return null;
        const count = serverCoverage.transactionCount ?? 0;
        const hasRange = !!serverCoverage.from && !!serverCoverage.to;
        if (count >= 2 && hasRange) {
            return translateUiString('From {n} transactions, {from} – {to}')
                .replace('{n}', count.toLocaleString())
                .replace('{from}', isolateDate(serverCoverage.from!))
                .replace('{to}', isolateDate(serverCoverage.to!));
        }
        if (count >= 2) return translateUiString('From {n} transactions').replace('{n}', count.toLocaleString());
        if (hasRange) {
            return translateUiString('Covered {from} – {to}')
                .replace('{from}', isolateDate(serverCoverage.from!))
                .replace('{to}', isolateDate(serverCoverage.to!));
        }
        return null;
    })();
    // 'none' = no rows were read, so every figure is the AI's estimate.
    const estimateLine = rowsSource === 'none'
        ? translateUiString('These figures are estimated. A CSV export gives exact numbers.')
        : null;
    const resultNotes = serverCoverageLine || estimateLine ? (
        <View style={importStyles.resultNotes}>
            {serverCoverageLine ? <Text style={importStyles.resultNote}>{serverCoverageLine}</Text> : null}
            {estimateLine ? <Text style={importStyles.resultNote}>{estimateLine}</Text> : null}
        </View>
    ) : null;
    // A scan brought back from the device says when it was run, nothing more.
    const restoredLine = restoredScanAt && !Number.isNaN(new Date(restoredScanAt).getTime())
        ? translateUiString('Your last scan, {date}').replace(
            '{date}',
            `\u2068${new Date(restoredScanAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}\u2069`,
        )
        : null;

    // The delta chip is stated only when we genuinely hold a baseline — never
    // inferred from "this isn't the first scan". Onboarding seeds the baseline
    // from its own scan, so a user who scored there gets a chip (and the red
    // licence) on their first in-app scan; a user who skipped the onboarding
    // scan gets no chip until a second scan gives a real origin to compare to.
    // No baseline → no chip → no red — an unexplained red first read is a
    // verdict, a red WITH "down 4 since your first scan" is information.
    // The number on screen is v2's when the server sent one, and then it is
    // compared only with a v2 baseline.
    const scoreV2View = scoreV2 ? buildScoreV2View(scoreV2, currencySymbol) : null;
    // A v2 result with no number: the sheet offers one thing (upload another
    // statement), so the v1 plan, bills and Apply below are not shown.
    const v2Ineligible = scoreV2View != null && !scoreV2View.eligible;

    // Analytics: the backfill journey starts when its offer card shows, once per
    // analysis result (the same result's offer back after a failed save, or on
    // the route copy's return from another tab, goes on with it), and ends
    // unmount-style when the screen resets for a new run.
    const backfillOfferShown = !v2Ineligible && backfillStatus === 'offer';
    const syncBackfillJourney = () => {
        const open = backfillJourneyRef.current;
        if (backfillOfferShown) {
            if (open && open.lines === itemizedLines && !open.journey.isEnded()) return;
            open?.journey.end({ exitVia: 'unmount' });
            // The route copy out of focus: nobody sees the offer until it is back.
            if (backfillBlurredRef.current) return;
            backfillJourneyRef.current = {
                journey: beginExpenseJourney({
                    surface: 'statement_backfill',
                    startKind: 'system_offer',
                    entryPoint: 'statement_import_offer',
                    host: acceptWebAudit ? 'route' : 'dashboard_modal',
                    userId: user?.id ?? null,
                }),
                lines: itemizedLines,
            };
        } else if (backfillStatus === 'none' && open) {
            open.journey.end({ exitVia: 'unmount' });
            backfillJourneyRef.current = null;
        }
    };
    const syncBackfillJourneyRef = useRef(syncBackfillJourney);
    syncBackfillJourneyRef.current = syncBackfillJourney;
    useEffect(() => {
        syncBackfillJourneyRef.current();
    }, [backfillOfferShown, backfillStatus, itemizedLines, acceptWebAudit, user?.id]);
    // The route copy (/import) is a tab screen, so leaving it does not unmount
    // it, and the offer is still there when it is back: one analysis result is
    // one journey (expense_contract.md §5.7), so losing focus never ends it and
    // coming back never starts a second one. Focus only starts a journey the
    // blurred screen held back (a new result while away, or the open one ended
    // elsewhere). A route copy never closed is ended by launch reconstruction.
    // The dashboard modal copy has no focus events. useContext never throws;
    // with no navigator, no events.
    const navigation = useContext(NavigationContext);
    useEffect(() => {
        if (!acceptWebAudit || !navigation) return undefined;
        const unsubscribe: (() => void)[] = [];
        try {
            unsubscribe.push(navigation.addListener('blur', () => safeEmit(() => {
                backfillBlurredRef.current = true;
            })));
            unsubscribe.push(navigation.addListener('focus', () => safeEmit(() => {
                backfillBlurredRef.current = false;
                syncBackfillJourneyRef.current();
            })));
        } catch {
            // no focus events: the journey ends on unmount, as for the modal copy
        }
        return () => {
            for (const off of unsubscribe) {
                try {
                    off();
                } catch {
                    // never reaches the screen
                }
            }
        };
    }, [acceptWebAudit, navigation]);
    const shownScore = scoreV2View ? scoreV2View.score : (statementScore?.score ?? null);
    const shownBaseline = scoreV2View ? firstStatementScoreV2 : firstStatementScore;
    const scoreDelta =
        shownScore != null && shownBaseline != null
            ? shownScore - shownBaseline
            : null;
    const scoreDeltaLabel =
        scoreDelta == null
            ? null
            : scoreDelta === 0
                ? translateUiString('No change since your first scan')
                : scoreDelta > 0
                    ? translateUiString('Up {n} since your first scan').replace('{n}', String(scoreDelta))
                    : translateUiString('Down {n} since your first scan').replace('{n}', String(Math.abs(scoreDelta)));

    // How much statement the number actually stands on. A thin scan keeps its
    // score but says so: "~", a dimmed arc and the word Provisional.
    const scoreConfidence = scoreEvidence ? confidenceLine(scoreEvidence) : null;
    const scoreProvisional = scoreEvidence
        ? isProvisionalScan({
              monthsCovered: scoreEvidence.monthsCovered,
              transactionCount: scoreEvidence.transactionCount,
          })
        : false;
    const scoreBreakdown = statementScore ? buildScoreBreakdown(statementScore) : null;

    // Total income the budget is distributed across — used to render
    // percentage labels per bucket so the user sees "Needs (52%)" etc.
    const totalIncome =
        monthlyIncomeEstimate > 0
            ? monthlyIncomeEstimate
            : (suggestedBudget?.needs?.total || 0) +
              (suggestedBudget?.wants?.total || 0) +
              (suggestedBudget?.savings?.total || 0);

    const toggleBucket = (bucket: BucketKey) => {
        setExpandedBucket(prev => (prev === bucket ? null : bucket));
    };

    const renderBudgetCard = (bucket: BucketKey) => {
        const section = suggestedBudget?.[bucket];
        if (!section) return null;

        const color = BUCKET_COLORS[bucket];
        const label = BUCKET_LABELS[bucket];
        const amount = section.total || 0;
        const percentage = totalIncome > 0 ? Math.round((amount / totalIncome) * 100) : 0;
        const categories = section.categories || {};
        const categoryEntries = Object.entries(categories).sort(([, a], [, b]) => Number(b) - Number(a));
        const isExpanded = expandedBucket === bucket;

        return (
            <View key={bucket} style={[importStyles.planCard, { borderColor: color }]}>
                <Pressable
                    style={importStyles.planCardHeader}
                    onPress={() => toggleBucket(bucket)}
                >
                    <View style={{ flex: 1 }}>
                        <Text style={[importStyles.planLabel, { color }]}>
                            {label}{percentage > 0 ? ` (${percentage}%)` : ''}
                        </Text>
                        <Text style={importStyles.planAmount}>
                            {currencySymbol}{amount.toFixed(0)}
                        </Text>
                    </View>
                    <ChevronDown
                        size={18}
                        color="#666"
                        style={isExpanded ? { transform: [{ rotate: '180deg' }] } : undefined}
                    />
                </Pressable>

                {!isExpanded && categoryEntries.length > 0 && (
                    <Text style={importStyles.planDetail}>
                        Tap to see {categoryEntries.length} {categoryEntries.length === 1 ? 'category' : 'categories'}
                    </Text>
                )}

                {isExpanded && (
                    <View style={importStyles.breakdownList}>
                        {categoryEntries.length === 0 ? (
                            <Text style={importStyles.breakdownEmpty}>
                                No categorised spending in this bucket.
                            </Text>
                        ) : (
                            <>
                                {categoryEntries.map(([category, amt], idx) => (
                                    <View key={idx} style={importStyles.breakdownRow}>
                                        <Text style={importStyles.breakdownCategory} numberOfLines={1}>
                                            {category}
                                        </Text>
                                        <Text style={importStyles.breakdownAmount}>
                                            {currencySymbol}{Number(amt).toFixed(0)}
                                        </Text>
                                    </View>
                                ))}
                                <View style={importStyles.breakdownTotalRow}>
                                    <Text style={importStyles.breakdownTotalLabel}>Total</Text>
                                    <Text style={[importStyles.breakdownTotalAmount, { color }]}>
                                        {currencySymbol}{amount.toFixed(0)}
                                    </Text>
                                </View>
                            </>
                        )}
                    </View>
                )}
            </View>
        );
    };

    if (loadingPro) {
        return (
            <View style={styles.container}>
                <ActivityIndicator color="#10B981" />
            </View>
        );
    }

    // Files carry their own (uniform) pick; a photos-only batch has no file
    // names, so the batch pick itself is the account.
    const selectedImportAccountIds = uploadedFiles.length > 0
        ? Object.values(fileAccountMap)
        : lastPickedAccountId ? [lastPickedAccountId] : [];
    const selectedImportAccounts = accounts.filter((a) => selectedImportAccountIds.includes(a.id));
    // Mirrors the apply-time fallback so the "From X" label is only shown when
    // that account will actually be saved for unassigned rows.
    const importAccountId = batchImportAccountId(!webAuditOrigin && !restoredScanAt, uploadedFiles, fileAccountMap, lastPickedAccountId);
    const importAccount = importAccountId ? accounts.find((a) => a.id === importAccountId) ?? null : null;

    // What the one picker sheet can still take, and the one account the whole
    // batch is read with (the first file's, else the batch pick for photos only).
    const addable = addableSources(
        { files: uploadedFiles.length, photos: screenshots.length },
        { files: MAX_STATEMENT_FILES, photos: MAX_SCAN_SCREENSHOTS },
    );
    const batchAccountId = uploadedFiles.length > 0
        ? fileAccountMap[uploadedFiles[0].name] ?? null
        : lastPickedAccountId;
    // Leaving for the transaction scanner. Files or photos already added would
    // be lost with this screen, so ask first; nothing added, just go.
    const handleScanTransactionsInstead = () => {
        if (!onScanTransactions) return;
        const go = () => {
            // Analytics: the scanner journey this opens records the recovery as its entry point.
            safeEmit(() => noteExpenseEntryPoint('statement_switch'));
            onScanTransactions();
        };
        if (uploadedFiles.length === 0 && screenshots.length === 0) {
            go();
            return;
        }
        Alert.alert(
            'Leave this statement?',
            'The files you added won’t be kept.',
            [
                { text: 'Stay here', style: 'cancel' },
                { text: 'Leave', style: 'destructive', onPress: go },
            ],
        );
    };

    // "Statement check", not "scan": the screenshot scanner has its own,
    // separate free-scan allowance and must not read as the same one.
    const freeScansLeft = freeTries?.statementScan ?? 0;
    const freeScanLabel = freeScansLeft === 1
        ? translateUiString('1 free statement check left')
        : freeScansLeft > 1
            ? fillTokens(translateUiString('{count} free statement checks left'), { '{count}': String(freeScansLeft) })
            : null;

    return (
        <BottomSheetModalProvider>
            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <Text style={styles.title}>Analyse a statement</Text>
                    <Text style={styles.subtitle}>See where your money goes, get a budget and find your bills. No bank login needed.</Text>
                    {/* The quiet way out for someone who only wants to log
                        transactions (the same screenshots work for both, so the
                        file never tells us which job it is). Hidden mid-read. */}
                    {onScanTransactions && !isAnalyzing ? (
                        <Pressable
                            ph-label="statement.scan-transactions-instead"
                            style={importStyles.scanInsteadLink}
                            onPress={handleScanTransactionsInstead}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Just adding transactions?')} ${translateUiString('Scan transactions')}`}
                            testID="statement-scan-transactions-instead"
                        >
                            <Text style={importStyles.scanInsteadText}>
                                <Text style={importStyles.scanInsteadText}>Just adding transactions?</Text>
                                {' '}
                                <Text style={importStyles.scanInsteadAction}>Scan transactions</Text>
                            </Text>
                        </Pressable>
                    ) : null}
                </View>

                {/* Where the results came from, and the way back to them once
                    the sheet has been closed. Only for a website money check. */}
                {webAuditOrigin && (statementScore || scoreV2) ? (
                    <Pressable
                        style={importStyles.webAuditRow}
                        onPress={() => reviewSheetRef.current?.expand()}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('From your money check on stashai.co.uk')}
                    >
                        <Text style={importStyles.webAuditRowText}>From your money check on stashai.co.uk</Text>
                        <ChevronRight color="#10B981" size={16} />
                    </Pressable>
                ) : null}

                {/* A scan brought back from the device: one quiet line, and the way
                    back to its results once the sheet has been closed. Shown even
                    without a score: an already-seen scan no longer opens itself,
                    so this row is the only way back to it. */}
                {restoredLine && !webAuditOrigin ? (
                    <Pressable
                        style={importStyles.webAuditRow}
                        onPress={() => reviewSheetRef.current?.expand()}
                        accessibilityRole="button"
                        accessibilityLabel={restoredLine}
                    >
                        <Text style={importStyles.webAuditRowText} translate={false}>{restoredLine}</Text>
                        <ChevronRight color="#10B981" size={16} />
                    </Pressable>
                ) : null}

                {/* Analysing overlay */}
                {isAnalyzing ? (
                    <View style={styles.analyzingCard}>
                        <LottieView
                            autoPlay
                            style={styles.lottieIcon}
                            source={require('../assets/animations/piggy-bank.json')}
                        />
                        <Text style={styles.analyzingText}>Reading your statement</Text>
                        <Text style={styles.analyzingSubtext}>
                            Usually under a minute
                        </Text>
                        <View style={importStyles.stageList}>
                            {ANALYSIS_STAGES.map((label, idx) => {
                                const done = idx < analysisStage;
                                const active = idx === analysisStage;
                                return (
                                    <View key={label} style={importStyles.stageRow}>
                                        {done ? (
                                            <Check color="#34D399" size={16} strokeWidth={2.6} />
                                        ) : (
                                            <View style={[importStyles.stagePending, active && importStyles.stageActive]} />
                                        )}
                                        <Text style={[importStyles.stageText, (done || active) && importStyles.stageTextOn]}>
                                            {label}{active ? '…' : ''}
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>
                    </View>
                ) : (
                    <>
                        {webAuditMismatch ? (
                            <Text style={importStyles.webAuditNotice} translate={false}>
                                {fillWebAuditCurrencyLine(
                                    translateUiString('This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.'),
                                    webAuditMismatch,
                                )}
                            </Text>
                        ) : null}
                        {/* One door for PDF, CSV and photos: a single list, one
                            account question, one button. The pickers live in the
                            sheet below (StatementSourceSheet). */}
                        <StatementCapture
                            files={uploadedFiles}
                            photos={screenshots}
                            sources={addable}
                            onAdd={() => setSourceSheetOpen(true)}
                            onRemoveFile={handleRemoveFile}
                            onRemovePhoto={handleRemoveScreenshot}
                            onRead={handleAnalyse}
                            accountSlot={user ? (
                                <>
                                    <StatementAccountPicker
                                        accounts={accounts}
                                        selectedAccountId={batchAccountId}
                                        onSelect={handlePickBatchAccount}
                                        onAccountCreated={(id) => { void handleBatchAccountCreated(id); }}
                                        onRequestNameMainAccount={() => setNamingMain(true)}
                                        userId={user.id}
                                        defaultCurrency={currencyCode}
                                        label="Statement is from"
                                    />
                                    {accountsLoading ? (
                                        <Text style={styles.accountsLoading}>Loading accounts…</Text>
                                    ) : null}
                                </>
                            ) : null}
                        />

                        {/* The quota lives on the server. When it can say how many
                            free scans are left, say exactly that (nothing at 0).
                            Otherwise all this says is that starting costs
                            nothing, hidden once local evidence says this user
                            has scanned (or hit the wall) before — promising
                            "free" to someone the server will 402 is worse than
                            saying nothing. */}
                        {isPro === false && freeScanLabel !== null && (
                            <Text style={styles.freeScanNote} translate={false}>{freeScanLabel}</Text>
                        )}
                        {isPro === false && freeTries === null && !freeTriesLoading && !scannedBefore && (
                            <Text style={styles.freeScanNote}>Your first statement check is free — no card needed.</Text>
                        )}
                    </>
                )}

            </ScrollView>

            {/* "Name your main account", raised by the batch's account picker.
                Mounted here at the screen root because ScreenOverlay is absolute
                against its parent — inside the ScrollView or the picker it would
                be boxed in. Saving selects the main account for the whole batch. */}
            <BankNameSheet
                visible={namingMain}
                onClose={() => setNamingMain(false)}
                onSaved={() => handlePickBatchAccount(MAIN_ACCOUNT_ID)}
            />

            {/* "Where is your statement?" — the one door behind Add statement. */}
            <StatementSourceSheet
                visible={sourceSheetOpen}
                onClose={() => setSourceSheetOpen(false)}
                sources={addable}
                onPickFile={() => { void handleAddFile(); }}
                onPickLibrary={() => { void handlePickLibrary(); }}
                onTakePhoto={() => { void handleTakePhoto(); }}
            />
            {cameraElement}

            {/* Review Analysis Sheet */}
            <BottomSheet
                ref={reviewSheetRef}
                index={-1}
                snapPoints={['90%']}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
            >
                <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
                    <Text style={styles.sheetTitle}>Here’s what we found</Text>
                    {webAuditOrigin && (
                        <Text style={importStyles.webAuditCaption}>From your money check on stashai.co.uk</Text>
                    )}
                    {restoredLine && !webAuditOrigin ? (
                        <View style={importStyles.restoredRow}>
                            <Text style={importStyles.restoredText} translate={false}>{restoredLine}</Text>
                            <Pressable
                                onPress={handleScanNewStatement}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Scan a new statement')}
                            >
                                <Text style={importStyles.restoredLink}>Scan a new statement</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    {/* Coverage — how wide a window this read stands on, and
                        the one thing the user can do to widen it. Informational
                        only: it never gates applying. */}
                    {coverageLine && (!serverCoverageLine || coverageIsThin) && (
                        <View style={importStyles.coverageCard}>
                            {!serverCoverageLine && <Text style={importStyles.coverageText}>{coverageLine}</Text>}
                            {coverageIsThin && (
                                <Text style={importStyles.coverageHint}>
                                    Scroll back further in your bank app and rescan to sharpen this.
                                </Text>
                            )}
                        </View>
                    )}

                    {/* Duplicate-subscription heads-up — the same signal as the
                        popup, kept visible so it isn't missed. */}
                    {duplicateGroups.length > 0 && (
                        <View style={importStyles.dupBanner}>
                            <View style={importStyles.dupHeader}>
                                <AlertTriangle color="#FBBF24" size={18} />
                                <Text style={importStyles.dupTitle}>
                                    {duplicateGroups.length === 1 ? 'Possible duplicate subscription' : 'Possible duplicate subscriptions'}
                                </Text>
                            </View>
                            {duplicateGroups.map((g, i) => (
                                <Text key={i} style={importStyles.dupText}>
                                    • You appear to be paying for {g.service} {g.count}× — cancelling the extra could save about {formatMoney(g.monthlyWaste, currencyCode)}/mo.
                                </Text>
                            ))}
                        </View>
                    )}

                    {/* Balance check — the rows we read don't add up to the
                        statement's own opening→closing change, so some are
                        missing or duplicated. Same banner language as the
                        duplicate heads-up: a caution, not a failure. */}
                    {reconciliation?.ok === false && (
                        <View style={importStyles.dupBanner}>
                            <View style={importStyles.dupHeader}>
                                <AlertTriangle color="#FBBF24" size={18} />
                                <Text style={importStyles.dupTitle}>
                                    {translateUiString('Some rows may be missing')}
                                </Text>
                            </View>
                            <Text style={importStyles.dupText}>
                                {translateUiString(
                                    "These transactions don't add up to your statement's balance change (off by {amount}). Check the list before importing.",
                                ).replace('{amount}', formatMoney(Math.abs(Number(reconciliation.delta) || 0), currencyCode))}
                            </Text>
                        </View>
                    )}

                    {/* Recent Activity backfill — opt-in, balance-neutral. */}
                    {!v2Ineligible && backfillStatus === 'offer' && (
                        <View style={importStyles.backfillCard}>
                            <Text style={importStyles.backfillTitle}>Add last month to Recent Activity?</Text>
                            <Text style={importStyles.backfillBody}>
                                We read {itemizedLines.length} transactions from this statement. Adding them fills in your Recent Activity so the app reflects how you actually spent.
                            </Text>
                            <Text style={importStyles.backfillNote}>
                                This will not change your balance — it only adds history.
                            </Text>
                            <View style={importStyles.backfillActions}>
                                <Pressable
                                    style={importStyles.backfillPrimaryBtn}
                                    onPress={() => { void handleBackfillActivity(); }}
                                    accessibilityRole="button"
                                >
                                    <Text style={importStyles.backfillPrimaryText}>Add to Recent Activity</Text>
                                </Pressable>
                                <Pressable
                                    style={importStyles.backfillSecondaryBtn}
                                    onPress={() => {
                                        setBackfillStatus('dismissed');
                                        backfillJourneyRef.current?.journey.end({ exitVia: 'not_now' });
                                    }}
                                    accessibilityRole="button"
                                >
                                    <Text style={importStyles.backfillSecondaryText}>Not now</Text>
                                </Pressable>
                            </View>
                        </View>
                    )}

                    {!v2Ineligible && backfillStatus === 'saving' && (
                        <View style={importStyles.backfillCard}>
                            <View style={importStyles.backfillSavingRow}>
                                <ActivityIndicator color="#10B981" />
                                <Text style={importStyles.backfillBody}>Adding your transactions…</Text>
                            </View>
                        </View>
                    )}

                    {!v2Ineligible && backfillStatus === 'done' && backfillResult && (
                        <View style={importStyles.backfillCard}>
                            <Text style={importStyles.backfillTitle}>Added to Recent Activity</Text>
                            <Text style={importStyles.backfillBody}>
                                {backfillResult.inserted} transactions added. Your balance is unchanged.
                            </Text>
                            {backfillResult.skipped > 0 && (
                                <Text style={importStyles.backfillNote}>
                                    {backfillResult.skipped} were already in your activity, so we skipped them.
                                </Text>
                            )}
                        </View>
                    )}

                    {!v2Ineligible && backfillStatus === 'thin' && (
                        <View style={importStyles.backfillCard}>
                            <Text style={importStyles.backfillBody}>
                                We couldn&apos;t find enough activity in this statement to build history.
                            </Text>
                        </View>
                    )}

                    {/* Spending Score — a deterministic 0–100 read on this
                        statement, computed from the same analysis payload the
                        custom plan above is built from (lib/statementScore).
                        Same two components as the onboarding reveal, no funnel
                        chrome and no Pro gate: everything in this sheet is
                        already paid for. */}
                    {scoreV2View ? (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Your Spending Score</Text>

                            <View style={importStyles.scoreSection}>
                                {scoreV2View.eligible ? (
                                    <>
                                        {/* Same hero as v1. The delta chip licenses red
                                            below 45, exactly as it does for v1. */}
                                        <ScoreBlock
                                            score={scoreV2View.score}
                                            colorMode="band"
                                            allowRed={scoreDeltaLabel != null}
                                            deltaLabel={scoreDeltaLabel}
                                            confidence={scoreV2View.confidence}
                                            accessibilityLabel={translateUiString('Your Spending Score')}
                                        />

                                        {resultNotes}

                                        {/* FREE, never behind the paywall: this is what
                                            justifies the number. Caps first, then each
                                            pillar's points and its evidence. */}
                                        <PillarStack
                                            pillars={pillarsFromScoreV2(scoreV2View)}
                                            colorMode="band"
                                            capsTitle={scoreV2View.capsTitle}
                                            capLines={scoreV2View.capLines}
                                        />
                                    </>
                                ) : scoreV2View.ineligible ? (
                                    <>
                                        {/* No number at all: the reason, and the one way forward. */}
                                        <ScoreBlock
                                            score={null}
                                            ringGlyph="unreadable"
                                            title={scoreV2View.ineligible.title}
                                            subtitle={scoreV2View.ineligible.body}
                                        />
                                        <Pressable
                                            style={importStyles.scoreV2ActionBtn}
                                            onPress={handleScanNewStatement}
                                            accessibilityRole="button"
                                            accessibilityLabel={scoreV2View.ineligible.actionLabel}
                                        >
                                            <Text style={importStyles.scoreV2ActionText}>
                                                {scoreV2View.ineligible.actionLabel}
                                            </Text>
                                        </Pressable>
                                    </>
                                ) : null}
                            </View>
                        </View>
                    ) : statementScore && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Your Spending Score</Text>
                            <Text style={styles.sectionSubtitle}>
                                A 0–100 read on this statement, from the same numbers as your plan
                            </Text>

                            <View style={importStyles.scoreSection}>
                                {/* This is the one surface licensed to render
                                    red below 45, and it pays for that with the
                                    delta chip: an unchanged score that was amber
                                    at signup must never read as a decline here. */}
                                <ScoreBlock
                                    score={statementScore.score}
                                    colorMode="band"
                                    allowRed={scoreDeltaLabel != null}
                                    metaLine={scoreMetaLine}
                                    deltaLabel={scoreDeltaLabel}
                                    confidence={scoreConfidence}
                                    variant={scoreProvisional ? 'provisional' : 'normal'}
                                    gradeWord={scoreProvisional ? translateUiString('Provisional') : null}
                                    accessibilityLabel={translateUiString('Your Spending Score')}
                                />

                                {resultNotes}

                                <PillarStack pillars={pillarsFromScore(statementScore)} colorMode="band" />

                                {scoreBreakdown && <BreakdownUnlocked groups={scoreBreakdown.allGroups} />}
                            </View>
                        </View>
                    )}

                    {/* No score to hang the notes under: they still say what the plan stands on. */}
                    {!statementScore && !scoreV2View && resultNotes}

                    {/* Your Custom Stash Plan — mirrors the onboarding review UI
                        so the dashboard import shows the same rich per-bucket
                        breakdown of the user's spending, not just totals. */}
                    {!v2Ineligible && suggestedBudget && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Your monthly plan</Text>
                            <Text style={styles.sectionSubtitle}>
                                {insights[0] ||
                                    'Budget generated from your bank statements using the 50/30/20 rule.'}
                            </Text>

                            <View style={importStyles.planGrid}>
                                {renderBudgetCard('needs')}
                                {renderBudgetCard('wants')}
                                {renderBudgetCard('savings')}
                            </View>

                            <View style={importStyles.aiBadge}>
                                <Sparkles size={14} color="#000" />
                                <Text style={importStyles.aiBadgeText}>Generative AI Analysis</Text>
                            </View>

                            <Text style={importStyles.editDisclaimer}>
                                Tap any card to see the full category breakdown
                            </Text>
                        </View>
                    )}

                    {/* Subscriptions Section */}
                    {!v2Ineligible && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Found {subscriptions.length} bills</Text>
                        <Text style={styles.sectionSubtitle}>Keep the real ones — they’ll be tracked and reserved for you</Text>

                        <View style={styles.subsList}>
                            {subscriptions.map((sub, idx) => (
                                <View key={idx} style={styles.subItem}>
                                    <View style={styles.subInfo}>
                                        <View style={importStyles.subNameRow}>
                                            <Text style={styles.subName}>{sub.name}</Text>
                                            {sub.provisional && (
                                                <View style={importStyles.provisionalTag}>
                                                    <Text style={importStyles.provisionalTagText}>Likely — confirm?</Text>
                                                </View>
                                            )}
                                            {(sub.duplicate_count ?? 0) >= 2 && (
                                                <View style={importStyles.dupTag}>
                                                    <Text style={importStyles.dupTagText}>×{sub.duplicate_count} duplicate</Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text style={styles.subAmount}>{formatMoney(sub.amount, currencyCode)} / {sub.frequency}</Text>
                                        {!!sub.nextBillingDate && (
                                            <Text style={importStyles.subNextDate}>
                                                Next charge {formatBillingDate(sub.nextBillingDate)}
                                            </Text>
                                        )}
                                        {selectedImportAccounts.length > 0 && (
                                            <View style={importStyles.accountPickRow}>
                                                {importAccount ? (
                                                    <Text style={importStyles.subAccountLabel}>
                                                        {translateUiString('From {account}').replace(
                                                            '{account}',
                                                            shortAccountName(importAccount) || translateUiString('this account'),
                                                        )}
                                                    </Text>
                                                ) : (
                                                    selectedImportAccounts.map((account) => {
                                                        const active = sub.sourceAccountId === account.id;
                                                        return (
                                                            <Pressable
                                                                key={account.id}
                                                                style={[importStyles.accountChip, active && importStyles.accountChipActive]}
                                                                onPress={() => setSubSourceAccount(idx, account.id)}
                                                            >
                                                                <Text style={[importStyles.accountChipText, active && importStyles.accountChipTextActive]} numberOfLines={1}>
                                                                    {shortAccountName(account) || 'Account'}
                                                                </Text>
                                                            </Pressable>
                                                        );
                                                    })
                                                )}
                                            </View>
                                        )}
                                        {sub.keep && sub.alreadyPassedThisPeriod && !!sub.lastOccurrenceDate && (
                                            <Pressable
                                                style={importStyles.passedRow}
                                                onPress={() => togglePassedCharge(idx)}
                                                hitSlop={8}
                                            >
                                                <View style={[importStyles.passedBox, sub.includePassedCharge && importStyles.passedBoxOn]}>
                                                    {sub.includePassedCharge && <Text style={importStyles.passedCheck}>✓</Text>}
                                                </View>
                                                <Text style={importStyles.passedText}>
                                                    {formatBillingDate(sub.lastOccurrenceDate)} charge already went out — add it to my history
                                                </Text>
                                            </Pressable>
                                        )}
                                    </View>
                                    <Switch
                                        value={sub.keep}
                                        onValueChange={() => toggleSubscription(idx)}
                                        trackColor={{ false: '#333333', true: '#10B981' }}
                                        thumbColor={sub.keep ? '#FFFFFF' : '#666666'}
                                    />
                                </View>
                            ))}
                        </View>
                    </View>
                    )}

                    {/* Insights */}
                    {!v2Ineligible && insights.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Personalised Insights</Text>
                            <Text style={styles.sectionSubtitle}>Based on your actual spending patterns</Text>
                            <View style={styles.insightsList}>
                                {insights.map((insight, idx) => (
                                    <View key={idx} style={styles.insightItem}>
                                        <Lightbulb color="#10B981" size={16} style={{ marginTop: 2 }} />
                                        <Text style={styles.insightText}>{insight}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Warnings */}
                    {!v2Ineligible && warnings.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Spending Warnings</Text>
                            <Text style={styles.sectionSubtitle}>Areas where you could cut back</Text>
                            <View style={styles.insightsList}>
                                {warnings.map((warning, idx) => (
                                    <View key={idx} style={[styles.insightItem, styles.warningItem]}>
                                        <AlertTriangle color="#FBBF24" size={16} style={{ marginTop: 2 }} />
                                        <Text style={styles.warningText}>{warning}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Apply Button */}
                    {!v2Ineligible && (
                        <>
                            <Pressable style={styles.applyBtn} onPress={handleApplyToProfile}>
                                <Text style={styles.applyBtnText}>Add this to my plan</Text>
                            </Pressable>
                            <Text style={importStyles.applyNote}>You can change any of it later.</Text>
                        </>
                    )}

                </BottomSheetScrollView>
            </BottomSheet>

            {proSheet.element}
            <ProPaywallModal
                visible={paywallTrigger !== null}
                trigger={paywallTrigger ?? 'bank_import'}
                onClose={() => setPaywallTrigger(null)}
                onSubscribe={async () => {
                    const { isPro: refreshedIsPro } = await getSubscriptionStatus({ forceSync: true });
                    setIsPro(refreshedIsPro);
                }}
            />
        </BottomSheetModalProvider>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    header: {
        marginBottom: 32,
        marginTop: Platform.OS === 'ios' ? 20 : 0,
    },
    title: {
        fontSize: 32,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        lineHeight: 23,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    analyzingContainer: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    lottieIcon: {
        width: 120,
        height: 120,
    },
    analyzingText: {
        marginTop: 16,
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    sheetContent: {
        padding: 24,
        paddingBottom: 40,
    },
    sheetTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 24,
    },
    section: {
        marginBottom: 32,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    sectionSubtitle: {
        fontSize: 14,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },
    subsList: {
        gap: 12,
    },
    subItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1A1A1A',
        padding: 16,
        borderRadius: 12,
    },
    subInfo: {
        flex: 1,
    },
    subName: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
        textTransform: 'capitalize',
    },
    subAmount: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
    },
    chartContainer: {
        alignItems: 'center',
        marginTop: 16,
        paddingHorizontal: 0,
    },
    chart: {
        borderRadius: 16,
        marginLeft: -10,
    },
    applyBtn: {
        backgroundColor: '#10B981',
        padding: 18,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    applyBtnText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    // Multi-file upload styles
    analyzingCard: {
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#2D3748',
        minHeight: 240,
    },
    analyzingSubtext: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
    },
    freeScanNote: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 12,
    },
    accountsLoading: {
        textAlign: 'center',
        paddingVertical: 8,
        color: '#9CA3AF',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
    },
    // Insights / warnings
    insightsList: {
        gap: 10,
    },
    insightItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        borderRadius: 10,
        padding: 12,
        gap: 10,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.2)',
    },
    insightText: {
        flex: 1,
        fontSize: 14,
        color: '#CCCCCC',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    warningItem: {
        backgroundColor: 'rgba(251, 191, 36, 0.08)',
        borderColor: 'rgba(251, 191, 36, 0.2)',
    },
    warningText: {
        flex: 1,
        fontSize: 14,
        color: '#CCCCCC',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
});

// Styles for the onboarding-style "Custom Stash Plan" review UI. Kept in a
// separate StyleSheet so the section stays self-contained and easy to tweak.
const importStyles = StyleSheet.create({
    scanInsteadLink: {
        alignSelf: 'flex-start',
        minHeight: 44,
        justifyContent: 'center',
        marginTop: 4,
    },
    scanInsteadText: {
        color: '#9CA3AF',
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
    },
    scanInsteadAction: {
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    // Staged analysing checklist (canvas 2026-08-27).
    stageList: {
        alignSelf: 'stretch',
        gap: 12,
        marginTop: 18,
        paddingHorizontal: 8,
    },
    stageRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    stagePending: {
        width: 16,
        height: 16,
        borderRadius: 999,
        borderWidth: 2,
        borderColor: 'rgba(148,163,184,0.25)',
    },
    stageActive: {
        borderColor: '#34D399',
    },
    stageText: {
        fontSize: 13.5,
        fontFamily: 'Inter_500Medium',
        color: '#66748C',
        flexShrink: 1,
    },
    stageTextOn: {
        color: '#D9E3F6',
    },
    applyNote: {
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        color: '#66748C',
        textAlign: 'center',
        marginTop: 8,
    },
    dupBanner: {
        backgroundColor: 'rgba(251, 191, 36, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.35)',
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
        gap: 6,
    },
    dupHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 2,
    },
    dupTitle: {
        color: '#FBBF24',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    dupText: {
        color: '#E5E7EB',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    subNextDate: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
    },
    subAccountLabel: {
        fontSize: 12,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        marginTop: 6,
    },
    accountPickRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 8,
    },
    accountChip: {
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#374151',
    },
    accountChipActive: {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderColor: '#10B981',
    },
    accountChipText: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    accountChipTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    subNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 4,
    },
    dupTag: {
        backgroundColor: 'rgba(251, 191, 36, 0.15)',
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.45)',
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    dupTagText: {
        color: '#FBBF24',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    // Unconfirmed recurrence — quieter than the duplicate tag: this is a
    // question to the user, not a warning about their money.
    provisionalTag: {
        backgroundColor: 'rgba(148, 163, 184, 0.15)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.4)',
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    provisionalTagText: {
        color: '#CBD5E1',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    // Coverage chip — informational, never a blocker.
    coverageCard: {
        backgroundColor: 'rgba(148, 163, 184, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.2)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 16,
        gap: 4,
    },
    // One quiet line naming where a preloaded result came from; as a row it is
    // also the way back to the results sheet once it has been closed.
    webAuditRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        minHeight: 44,
        marginTop: -12,
        marginBottom: 16,
    },
    webAuditRowText: {
        flex: 1,
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
    },
    webAuditCaption: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: -12,
        marginBottom: 16,
    },
    // The one line when a website check was left out for being in another currency.
    webAuditNotice: {
        fontSize: 14,
        lineHeight: 20,
        color: '#E5E7EB',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },
    coverageText: {
        fontSize: 13,
        color: '#E5E7EB',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    coverageHint: {
        fontSize: 12,
        lineHeight: 17,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    // Recent Activity backfill card
    backfillCard: {
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.25)',
        borderRadius: 14,
        padding: 16,
        marginBottom: 24,
        gap: 8,
    },
    backfillTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    backfillBody: {
        flex: 1,
        fontSize: 13,
        lineHeight: 19,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
    },
    backfillNote: {
        fontSize: 12,
        lineHeight: 17,
        color: '#A7F3D0',
        fontFamily: 'Inter_400Regular',
    },
    backfillSavingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    backfillActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 4,
    },
    backfillPrimaryBtn: {
        flex: 1,
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 12,
        alignItems: 'center',
    },
    backfillPrimaryText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    backfillSecondaryBtn: {
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#374151',
    },
    backfillSecondaryText: {
        color: '#9CA3AF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    passedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 8,
        paddingRight: 8,
    },
    passedBox: {
        width: 18,
        height: 18,
        borderRadius: 5,
        borderWidth: 1.5,
        borderColor: '#4B5563',
        alignItems: 'center',
        justifyContent: 'center',
    },
    passedBoxOn: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    passedCheck: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
        lineHeight: 14,
    },
    passedText: {
        flex: 1,
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 16,
    },
    planGrid: {
        gap: 12,
        marginTop: 12,
    },
    planCard: {
        backgroundColor: '#1A1A1A',
        borderRadius: 14,
        borderWidth: 1,
        padding: 16,
    },
    planCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    planLabel: {
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        marginBottom: 4,
    },
    planAmount: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    planDetail: {
        marginTop: 8,
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    breakdownList: {
        marginTop: 12,
        gap: 8,
    },
    breakdownEmpty: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        fontStyle: 'italic',
    },
    breakdownRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 4,
    },
    breakdownCategory: {
        flex: 1,
        fontSize: 14,
        color: '#CCCCCC',
        fontFamily: 'Inter_400Regular',
        textTransform: 'capitalize',
    },
    breakdownAmount: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    breakdownTotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#2D3748',
        marginTop: 6,
        paddingTop: 10,
    },
    breakdownTotalLabel: {
        fontSize: 14,
        color: '#AAAAAA',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    breakdownTotalAmount: {
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    aiBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: '#10B981',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        gap: 6,
        marginTop: 16,
    },
    aiBadgeText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    editDisclaimer: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
        fontStyle: 'italic',
    },
    // The honest notes under the score: what it was read from, and when it is an estimate.
    resultNotes: {
        gap: 4,
        alignItems: 'center',
        paddingHorizontal: 8,
    },
    resultNote: {
        fontSize: 12,
        lineHeight: 17,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
    },
    // A scan brought back from the device: the date, and a quiet way to start over.
    restoredRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 44,
        marginTop: -12,
        marginBottom: 8,
    },
    restoredText: {
        flex: 1,
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    restoredLink: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    // Spending Score section. ScoreBlock, PillarStack and BreakdownUnlocked
    // each bring their own card, so this is just the column that spaces them
    // (14px card gap, matching the onboarding reveal) — no competing container.
    scoreSection: {
        marginTop: 12,
        gap: 14,
    },
    // Score v2, not eligible: the one action that replaces the number.
    scoreV2ActionBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    scoreV2ActionText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
