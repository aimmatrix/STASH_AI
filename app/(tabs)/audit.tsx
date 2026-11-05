import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileText, PartyPopper, RefreshCw } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeGoBack } from '../../lib/navigation';
import AIAuditCarousel from '../../components/AIAuditCarousel';
import { MerchantNudgeCard } from '../../components/MerchantNudgeCard';
import { MonthlyAuditScan } from '../../components/animations/MonthlyAuditScan';
import { SubscriptionAuditCard } from '../../components/SubscriptionAuditCard';
import { WealthGrowthChart } from '../../components/WealthGrowthChart';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useProStatus } from '../../context/ProStatusContext';
import { fetchStoredFreeAudit, generateAIInsights, type AIInsight } from '../../lib/gemini_v2';
import { formatMoneyWhole, type CurrencyCode } from '../../constants/Currencies';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { ensureStashProSync } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';
import { parseLocalDate } from '../../utils/paydayLogic';
import { CREDITED_MARKER_COLUMN, creditedPaydayLandedToday, isMarkerColumnError } from '../../lib/paydayMarker';
import { useMerchantNudge } from '../../hooks/useMerchantNudge';
import { useIncomeMode } from '../../hooks/useIncomeMode';
import { useFreeTries } from '../../lib/freeTries';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { requestQuickExpenseOpen } from '../../lib/quickExpenseEvents';
import { computeSafeToSpend, loadSafeToSpendInputs } from '../../lib/safeToSpendInputs';
import { loadActiveRunwayState } from '../../lib/runwayStore';
import {
    buildAuditFacts,
    buildAuditWireTransactions,
    toLocalYmd,
    type AuditBreakdownRow,
    type AuditFactsBuild,
    type AuditFactsInput,
    type AuditFactsV1,
    type AuditWireTransaction,
} from '../../lib/auditFacts';
import {
    LAST_HEALTH_SCORE_STORAGE_KEY,
    monthKeyOf,
    readFreeAudit,
    readLastRefreshDay,
    readProAudit,
    writeFreeAudit,
    writeLastRefreshDay,
    writeProAudit,
    type StoredAuditWords,
} from '../../lib/auditStorage';

interface PaydayBannerState {
    isPayday: boolean;
    incomeAmount: number;
    alreadyProcessed: boolean;
}

/** What one load of the screen knows: the deterministic facts and what the server call needs. */
interface AuditData {
    build: AuditFactsBuild;
    wire: AuditWireTransaction[];
    liquidCash: number | null;
    currency: string;
    monthKey: string;
}

/** The words of an audit (never the score: that is recomputed from today's data). */
interface AuditWords {
    headline: string | null;
    insights: AIInsight[];
    savedAt: string;
}

// The 6-month chart query also carries the columns the audit filters on, so one
// fetch serves both. exclude_from_budget is optional (older database).
const TXN_COLUMNS = 'id, amount, description, created_at, category, merchant, is_one_off, currency_code, bank_account_id, exclude_from_budget, is_sample';
const TXN_COLUMNS_LEGACY = 'id, amount, description, created_at, category, merchant, is_one_off, currency_code, bank_account_id, is_sample';
const MISSING_COLUMN_CODES = new Set(['42703', 'PGRST204']);
// The payday banner's profile read. The credited-payday marker is requested with
// it (it says which payday was credited); a database without it (or one that has
// not granted it) falls back to the run-day rule below.
const PAYDAY_BANNER_COLUMNS = 'monthly_income, next_payday, last_income_processed_at, pay_day, income_pay_type, pay_frequency';

/** A headline that quotes the score would disagree with today's live score. */
function headlineIsScoreFree(headline: string | null): string | null {
    if (!headline) return null;
    return /\b(score|grade)\b|\/\s*100\b/i.test(headline) ? null : headline;
}

function formatSavedDate(iso: string): string {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AuditScreen() {
    const { currencySymbol, currencyCode } = useCurrency();
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { section } = useLocalSearchParams<{ section?: string }>();
    const [initialLoading, setInitialLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [data, setData] = useState<AuditData | null>(null);
    const [proWords, setProWords] = useState<AuditWords | null>(null);
    const [freeWords, setFreeWords] = useState<AuditWords | null>(null);
    const [freeWordsChecked, setFreeWordsChecked] = useState(false);
    // The server's answer when this phone has no copy of a spent free audit:
    // pending = the try was spent but the audit never finished (offer to finish it);
    // error = the check itself failed (offer to retry, never fall silently to the
    // upgrade card); checking = a retry is in flight. null = nothing to restore.
    const [freeRestore, setFreeRestore] = useState<
        { kind: 'pending'; stale: boolean } | { kind: 'error' } | { kind: 'checking' } | null
    >(null);
    const [generating, setGenerating] = useState(false);
    // Bumped when a request that was in flight for ANOTHER currency lands and is dropped, so the
    // automatic Pro write runs again for the currency that is on screen now.
    const [droppedTick, setDroppedTick] = useState(0);
    const [auditError, setAuditError] = useState<string | null>(null);
    const [lastRefreshDay, setLastRefreshDay] = useState<string | null>(null);
    const [allTransactions, setAllTransactions] = useState<any[]>([]);
    const [subAuditRefreshKey, setSubAuditRefreshKey] = useState(0);
    const [paydayBanner, setPaydayBanner] = useState<PaydayBannerState | null>(null);
    // No paycheck means no payday banner, whatever the stale profile dates say.
    const { hidePaydayFeatures } = useIncomeMode();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();

    // Latest values for callbacks that outlive a render (focus effect, generate).
    const currencyCodeRef = useRef(currencyCode);
    currencyCodeRef.current = currencyCode;
    const userIdRef = useRef(userId);
    userIdRef.current = userId;
    const viewerIsProRef = useRef(viewerIsPro);
    viewerIsProRef.current = viewerIsPro;
    const dataRef = useRef<AuditData | null>(null);
    dataRef.current = data;
    const inflightRef = useRef(false);
    // Bumped whenever the account changes (and by every generate): a request that
    // outlives its account sees a different number and drops its result.
    const genSeqRef = useRef(0);
    // What the last attempt was, so "Try again" repeats THAT kind of attempt: a failed Pro
    // generation must never turn into a spend of the lifetime free try.
    const lastAttemptRef = useRef<{ free: boolean } | null>(null);
    // One automatic generation per (user, month, currency): a failed one waits for "Try again".
    const autoTriedRef = useRef<string | null>(null);
    // One silent "restore my free audit" attempt per account per visit to this screen.
    const replayTriedRef = useRef<string | null>(null);

    // Free accounts: is their one free audit still there? (null = unknown = not offered.)
    const { tries, loading: triesLoading, refresh: refreshTries, markSpent } = useFreeTries(!viewerIsPro && !proStatusLoading);

    // Scroll-to-subscriptions wiring (for open_audit_subscriptions action)
    const scrollRef = useRef<ScrollView>(null);
    const subAuditRef = useRef<View>(null);

    useEffect(() => {
        if (section === 'subscriptions') {
            const timer = setTimeout(() => {
                subAuditRef.current?.measureLayout(
                    scrollRef.current as any,
                    (_x: number, y: number) => scrollRef.current?.scrollTo({ y, animated: true }),
                    () => {},
                );
            }, 400);
            return () => clearTimeout(timer);
        }
    }, [section]);

    // Merchant savings nudge (Feature B)
    const { candidate: nudgeCandidate, dismiss: dismissNudge, optOut: optOutNudge } = useMerchantNudge(userId);

    const facts: AuditFactsV1 | null = data?.build.ok ? data.build.facts : null;
    const breakdown: AuditBreakdownRow[] | null = data?.build.ok ? data.build.breakdown : null;
    const score = facts?.score.total ?? null;

    // The latest health score, for the trial-ending push and the widget. It is the
    // deterministic score, so it is the same number the screen shows.
    useEffect(() => {
        if (typeof score === 'number') {
            AsyncStorage.setItem(LAST_HEALTH_SCORE_STORAGE_KEY, String(score)).catch(() => {});
        }
    }, [score]);

    // A different account on this screen starts from nothing: no facts, no words.
    useEffect(() => {
        setData(null);
        setProWords(null);
        setFreeWords(null);
        setFreeWordsChecked(false);
        setFreeRestore(null);
        setAuditError(null);
        setLoadFailed(false);
        setLastRefreshDay(null);
        autoTriedRef.current = null;
        replayTriedRef.current = null;
        // A request still in flight for the previous account is dropped when it lands
        // (generate compares genSeqRef), and must not hold this account's screen busy.
        genSeqRef.current += 1;
        inflightRef.current = false;
        lastAttemptRef.current = null;
        setGenerating(false);
    }, [userId]);

    // ── Load: payday banner, chart rows, and the deterministic facts ──────────
    const loadData = useCallback(async () => {
        const uid = userIdRef.current;
        if (!uid) return;
        try {
            // Payday banner fields (the safe-to-spend loader reads a different column set).
            const readBannerProfile = (cols: string): PromiseLike<{ data: any; error: any }> =>
                supabase.from('profiles').select(cols).eq('id', uid).single();
            // Only a marker column that is missing (42703 / PGRST204 naming it) or not
            // granted yet (42501) reads without it, like the income processor and
            // fetchStoredPaydayState. After any other failure (network, timeout) the
            // read is retried ONCE with the full projection: dropping the marker there
            // would hide a genuine same-day "landed" banner for this load.
            let withMarker = true;
            let transientRetried = false;
            let profileRes = await readBannerProfile(`${PAYDAY_BANNER_COLUMNS}, ${CREDITED_MARKER_COLUMN}`);
            for (let retry = 0; profileRes?.error && retry < 2; retry++) {
                if (withMarker && isMarkerColumnError(profileRes.error)) withMarker = false;
                else if (!transientRetried) transientRetried = true;
                else break;
                profileRes = await readBannerProfile(
                    withMarker ? `${PAYDAY_BANNER_COLUMNS}, ${CREDITED_MARKER_COLUMN}` : PAYDAY_BANNER_COLUMNS,
                );
            }
            const profile = profileRes?.data;

            // ── Payday detection ─────────────────────────────────────────
            // Show the celebratory banner if EITHER:
            //   (a) next_payday is today (pay is landing right now), OR
            //   (b) a payday was credited whose PAID day is today (pay already landed).
            //
            // After checkAndProcessPayday runs, next_payday has rolled forward
            // to next month, so (b) reads the credited-payday marker. The day the
            // income processor RAN (last_income_processed_at) is not the day the
            // money was due: opening the app on 1 Oct credits the 25 Sep payday
            // it missed, and that is not "landed today". Only a profile without
            // the marker column falls back to the run day.
            try {
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                const isSameDay = (iso: string | null | undefined): boolean => {
                    if (!iso) return false;
                    // parseLocalDate keeps date-only strings (next_payday) on
                    // their stored calendar day in every timezone; full
                    // timestamps (last_income_processed_at) parse normally.
                    const d = parseLocalDate(iso);
                    d.setHours(0, 0, 0, 0);
                    return d.getTime() === today.getTime();
                };

                // An irregular earner's next_payday is the date they EXPECT money, not pay landing.
                const paydayToday = (profile as any)?.pay_frequency !== 'irregular' && isSameDay(profile?.next_payday);
                const alreadyProcessedToday =
                    creditedPaydayLandedToday(profile) ?? isSameDay(profile?.last_income_processed_at);
                const isHourlyPay = (profile as any)?.income_pay_type === 'hourly';

                // An hourly payday is not income until actual hours have been
                // confirmed and processed. Never celebrate the planning
                // estimate merely because the calendar date arrived.
                if ((!isHourlyPay && paydayToday) || alreadyProcessedToday) {
                    setPaydayBanner({
                        isPayday: true,
                        incomeAmount: isHourlyPay ? 0 : Number(profile?.monthly_income) || 0,
                        alreadyProcessed: alreadyProcessedToday,
                    });
                } else {
                    setPaydayBanner(null);
                }
            } catch {
                setPaydayBanner(null);
            }

            // Transactions: last 6 months for the chart; the audit windows the last 30 days out of them.
            const now = new Date();
            // Anchor to the 1st — setMonth() on a day-31 date overflows into the
            // following month and silently shifts the window.
            const last6Months = new Date(now.getFullYear(), now.getMonth() - 6, 1);
            const fetchRows = (cols: string) =>
                supabase
                    .from('transactions')
                    .select(cols)
                    .eq('user_id', uid)
                    .gte('created_at', last6Months.toISOString())
                    .order('created_at', { ascending: false });
            let rowsRes: any = await fetchRows(TXN_COLUMNS);
            if (rowsRes?.error && MISSING_COLUMN_CODES.has(rowsRes.error.code ?? '')) {
                rowsRes = await fetchRows(TXN_COLUMNS_LEGACY);
            }
            const rows: any[] = rowsRes?.data ?? [];
            setAllTransactions(rows);

            // The same inputs the dashboard's safe-to-spend uses: liquid cash (not the
            // manual wallet), the pay cycle and budget, active subscriptions, goals.
            const currency = currencyCodeRef.current;
            let build: AuditFactsBuild;
            let wire: AuditWireTransaction[] = [];
            let liquidCash: number | null = null;
            try {
                const inputs = await loadSafeToSpendInputs(supabase, uid, { now });
                const sts = computeSafeToSpend(inputs, now);
                // An active Runway outranks the budget figure on the dashboard and in Atlas,
                // so it does here too (facts use resolveHeroFigure's precedence). A FAILED
                // read leaves the figure unknown, never the budget number a Runway user
                // would not recognise (Atlas's strict read, lib/atlasContext.ts).
                let runway: Awaited<ReturnType<typeof loadActiveRunwayState>> = null;
                let runwayUnavailable = false;
                try {
                    runway = await loadActiveRunwayState(uid, true);
                } catch {
                    runwayUnavailable = true;
                }
                liquidCash = inputs.liquidCash ?? null;
                const auditInput: AuditFactsInput = {
                    currency,
                    homeCurrency: inputs.homeCurrency,
                    monthlyIncome: inputs.profile?.monthly_income,
                    transactions: rows,
                    subscriptions: inputs.subscriptions ?? [],
                    goals: inputs.goals ?? [],
                    safeToSpend: sts,
                    runway,
                    runwayUnavailable,
                    liquidCash,
                };
                build = buildAuditFacts(auditInput, now);
                wire = buildAuditWireTransactions(auditInput, now);
            } catch {
                // A failed read must not become a score built from zeros.
                if (uid === userIdRef.current) setLoadFailed(true);
                return;
            }
            if (uid !== userIdRef.current || currency !== currencyCodeRef.current) return;

            const [refreshDay, savedFree] = await Promise.all([readLastRefreshDay(uid), readFreeAudit(uid)]);
            if (uid !== userIdRef.current || currency !== currencyCodeRef.current) return;
            setLastRefreshDay(refreshDay);
            setFreeWords(savedFree);
            setFreeWordsChecked(true);
            setLoadFailed(false);
            setData({ build, wire, liquidCash, currency, monthKey: monthKeyOf(now) });
        } catch {
            if (uid === userIdRef.current) setLoadFailed(true);
        } finally {
            setInitialLoading(false);
        }
    }, []);

    // Reload every time the screen comes into focus, and again when the account or
    // the currency changes while it is focused (no remount): loadData reads the
    // latest of both through refs, and these deps re-run it.
    useFocusEffect(
        useCallback(() => {
            void loadData();
            setSubAuditRefreshKey(k => k + 1);
            // userId and currencyCode are read through refs inside loadData; they are
            // deps only so a change while focused re-runs it.
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [loadData, userId, currencyCode]),
    );

    // ── Generate the words ────────────────────────────────────────────────────
    const generate = useCallback(async (free: boolean) => {
        const uid = userIdRef.current;
        const d = dataRef.current;
        if (!uid || !d || !d.build.ok || inflightRef.current) return;
        const { facts: f } = d.build;
        const seq = ++genSeqRef.current;
        // Everything after an await belongs to the account that started it: when another
        // account is on screen by then, its state, its tries and its storage are not ours to touch.
        const accountGone = () => userIdRef.current !== uid || genSeqRef.current !== seq;
        // ...and to the CURRENCY it was written for: the words quote amounts in that currency, so
        // once the screen has moved to another one they must never land under the new facts.
        const currencyMoved = () => currencyCodeRef.current !== d.currency;
        const stale = () => accountGone() || currencyMoved();
        lastAttemptRef.current = { free };
        inflightRef.current = true;
        setGenerating(true);
        setAuditError(null);
        try {
            const call = () => generateAIInsights({
                facts: f,
                transactions: d.wire,
                currentBalance: d.liquidCash ?? 0,
                currencyCode: d.currency as CurrencyCode,
                useFreeAudit: free,
            });
            let result = await call();
            if (!result.ok && result.error === 'pro_required' && !free) {
                // RevenueCat says Pro but the server's profile has not caught up yet:
                // sync once and ask again.
                try { await ensureStashProSync(); } catch { /* ignore */ }
                if (stale()) return;
                result = await call();
            }
            // Signed out or switched account mid-request: the server has its own copy of a free
            // audit (replay restores it), and a local write now would outlive the sign-out sweep.
            if (accountGone()) return;
            if (currencyMoved()) {
                // Same account, another currency while this was in flight: these words quote the OLD
                // currency and are dropped (the finally below releases the flag, and the Pro effect
                // then writes this month's words for the NEW currency). A free audit that WAS written
                // is the one the server stored: let the restore path show it, never a second spend.
                if (free && (result.ok || result.error === 'free_audit_used' || result.error === 'pro_required')) {
                    markSpent('audit');
                    replayTriedRef.current = null;
                    void refreshTries();
                }
                return;
            }

            if (result.ok) {
                const now = new Date();
                const words = { headline: result.audit.headline, insights: result.audit.insights };
                // A replayed free audit keeps the day it was ORIGINALLY written; a fresh one is now.
                const savedAtDate = free && result.savedAt ? new Date(result.savedAt) : now;
                const stored: AuditWords = { ...words, savedAt: savedAtDate.toISOString() };
                if (free) {
                    await writeFreeAudit(uid, words, savedAtDate);
                    if (stale()) return;
                    markSpent('audit');
                    setFreeRestore(null);
                    setFreeWords(stored);
                    void refreshTries();
                } else {
                    const ymd = toLocalYmd(now);
                    await writeProAudit(uid, d.monthKey, d.currency, words, now);
                    await writeLastRefreshDay(uid, ymd);
                    if (stale()) return;
                    setLastRefreshDay(ymd);
                    setProWords(stored);
                }
            } else if (result.error === 'free_audit_used' || (free && result.error === 'pro_required')) {
                // The server says the free audit is gone: stop offering it.
                setFreeRestore(null);
                markSpent('audit');
                void refreshTries();
            } else {
                // in_progress (another request is still writing the one free audit),
                // not_saved (written but never stored: the server handed the try back),
                // rate_limited (refused before anything was spent) and failed (nothing usable,
                // try handed back) all keep the offer alive: nothing is marked spent or saved,
                // the card offers Try again.
                setAuditError(result.error === 'in_progress'
                    ? 'Your audit is still being written. Try again in a moment.'
                    : result.error === 'not_saved'
                        ? "We couldn't save your audit. Try again."
                        : result.error === 'rate_limited'
                            ? 'Too many attempts. Try again later.'
                            : result.message);
            }
        } catch {
            // generateAIInsights never throws, but a storage or state failure must not
            // become an unhandled rejection from a fire-and-forget caller.
            if (!stale()) setAuditError('Something went wrong. Please try again.');
        } finally {
            // Released for the generate that still belongs to this account, also when only the
            // currency moved (its result was dropped): the next automatic write may start now.
            if (!accountGone()) {
                inflightRef.current = false;
                setGenerating(false);
                if (currencyMoved()) setDroppedTick((t) => t + 1);
            }
        }
    }, [markSpent, refreshTries]);

    // Pro: show this month's words, or write them once (a failed attempt waits for Try again).
    const dataKey = data?.build.ok ? `${data.monthKey}|${data.currency}` : null;
    useEffect(() => {
        if (!userId || proStatusLoading || !viewerIsPro || !dataKey || !data) return;
        let cancelled = false;
        void (async () => {
            const cached: StoredAuditWords | null = await readProAudit(userId, data.monthKey, data.currency);
            if (cancelled) return;
            if (cached) {
                setProWords(cached);
                setAuditError(null);
                return;
            }
            setProWords(null);
            const attempt = `${userId}|${dataKey}`;
            if (autoTriedRef.current === attempt) return;
            // A request for the previous currency (or month) is still in flight: generate would bail,
            // so this attempt must NOT be consumed. `droppedTick` is a dep: it is bumped when that
            // request lands and is dropped, and the effect then writes these words.
            if (inflightRef.current) return;
            autoTriedRef.current = attempt;
            await generate(false);
        })();
        return () => { cancelled = true; };
        // `data` is read for its month/currency only; dataKey carries both.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, viewerIsPro, proStatusLoading, dataKey, generate, droppedTick]);

    // Free: the try is spent and this phone has no copy (reinstall, new device, or
    // the reply never arrived): ask the server what it holds. Read-only there (it
    // never spends a try or calls the model). Every answer has a next step: the
    // audit itself (shown), an unfinished one ("Finish my free audit"), nothing
    // stored (the upgrade card), or a failed check (a retry, never a silent upgrade card).
    const restoreFreeAudit = useCallback(async (uid: string) => {
        const res = await fetchStoredFreeAudit();
        if (userIdRef.current !== uid) return;
        if (res.status === 'done') {
            // The day the audit was originally written (the server's copy), not the day it was restored.
            const savedAt = res.savedAt ? new Date(res.savedAt) : new Date();
            await writeFreeAudit(uid, res.audit, savedAt);
            if (userIdRef.current !== uid) return;
            setFreeRestore(null);
            setFreeWords({ ...res.audit, savedAt: savedAt.toISOString() });
        } else if (res.status === 'pending') {
            setFreeRestore({ kind: 'pending', stale: res.stale });
        } else if (res.status === 'error') {
            setFreeRestore({ kind: 'error' });
        } else {
            setFreeRestore(null);
        }
    }, []);

    const freeTriesAudit = tries?.audit ?? null;
    useEffect(() => {
        if (!userId || viewerIsPro || proStatusLoading || !freeWordsChecked || freeWords || freeTriesAudit !== 0) return;
        if (replayTriedRef.current === userId) return;
        replayTriedRef.current = userId;
        void restoreFreeAudit(userId);
    }, [userId, viewerIsPro, proStatusLoading, freeWordsChecked, freeWords, freeTriesAudit, restoreFreeAudit]);

    // ── Actions ───────────────────────────────────────────────────────────────
    const onRefreshPress = useCallback(() => {
        if (!viewerIsProRef.current || generating) return;
        if (lastRefreshDay === toLocalYmd(new Date())) {
            Alert.alert(
                translateUiString('Already refreshed today'),
                translateUiString('You can refresh again tomorrow'),
            );
            return;
        }
        void generate(false);
    }, [generate, generating, lastRefreshDay]);

    const onUseFreeAudit = useCallback(() => {
        Alert.alert(
            translateUiString('Are you sure you want to use your free audit now?'),
            translateUiString('You only get one free audit.'),
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                { text: translateUiString('Use it'), onPress: () => { void generate(true); } },
            ],
        );
    }, [generate]);

    const onTryAgain = useCallback(() => {
        if (loadFailed) {
            void loadData();
            return;
        }
        // Pro spends nothing: it just writes the month's words again.
        if (viewerIsProRef.current) {
            void generate(false);
            return;
        }
        // A free account: repeat the SAME kind of attempt. A failed Pro generation (Pro lapsed
        // since) is not a reason to spend the lifetime free try, so its retry just clears the
        // error and the normal free offer or upgrade card takes over. A failed FREE attempt
        // was handed back by the server, so trying again IS a new spend: it goes through the
        // same confirmation as the first (never a silent spend behind an error card).
        if (lastAttemptRef.current?.free) {
            onUseFreeAudit();
            return;
        }
        setAuditError(null);
    }, [generate, loadData, loadFailed, onUseFreeAudit]);

    // The try was spent but the audit never finished: writing it now resumes the
    // reservation on the server WITHOUT spending again, so no "are you sure?".
    const onFinishFreeAudit = useCallback(() => { void generate(true); }, [generate]);

    const onRetryRestore = useCallback(() => {
        const uid = userIdRef.current;
        if (!uid) return;
        setFreeRestore({ kind: 'checking' });
        void restoreFreeAudit(uid);
    }, [restoreFreeAudit]);

    const onTryPro = useCallback(() => openPaywall('insights'), [openPaywall]);
    const onAddExpense = useCallback(() => requestQuickExpenseOpen({ entry: 'audit' }), []);

    // ── What to show ──────────────────────────────────────────────────────────
    const words: AuditWords | null = viewerIsPro ? proWords : freeWords;
    const liveAudit = useMemo(() => {
        if (!facts) return null;
        return {
            score: facts.score.total,
            grade: facts.score.grade,
            headline: headlineIsScoreFree(words?.headline ?? null),
            insights: words?.insights ?? [],
        };
    }, [facts, words]);

    const enoughData = data?.build.ok === true;
    const cooldown = lastRefreshDay === toLocalYmd(new Date());
    // While an error is up, its one "Try again" is the only green button (the server
    // refunded the try, so it is still there; the offer returns once the error clears).
    const freeOffer = !viewerIsPro && !proStatusLoading && enoughData && !freeWords && !auditError && (tries?.audit ?? 0) > 0;
    const freeSettled = !viewerIsPro && !proStatusLoading && freeWordsChecked && !triesLoading;
    const showUpgrade = freeSettled && enoughData && !freeWords && !freeOffer && !generating && !auditError && !freeRestore;

    let auditSlot: React.ReactNode;
    if (initialLoading || proStatusLoading || (!data && !loadFailed)) {
        auditSlot = <ScanCard />;
    } else if (loadFailed && !data) {
        auditSlot = <ErrorCard message={translateUiString('Something went wrong. Please try again.')} onRetry={onTryAgain} />;
    } else if (!enoughData && !viewerIsPro && freeWords) {
        // The saved free audit outlives the data it was built on: a free user who
        // now has too little countable spending still sees THEIR audit (dated, with
        // the one Pro button). Only the live score is omitted: it needs the data.
        auditSlot = (
            <>
                <AIAuditCarousel
                    audit={{
                        score: null,
                        grade: null,
                        headline: headlineIsScoreFree(freeWords.headline ?? null),
                        insights: freeWords.insights,
                    }}
                    breakdown={null}
                />
                <NoticeCard
                    title={fillTokens(translateUiString('Your free audit from {date}'), { '{date}': formatSavedDate(freeWords.savedAt) })}
                    buttonLabel={translateUiString('Go Pro')}
                    onPress={onTryPro}
                />
            </>
        );
    } else if (!enoughData) {
        auditSlot = (
            <NoticeCard
                title={translateUiString('Log a few more days of spending and your audit will be ready')}
                buttonLabel={translateUiString('Add an expense')}
                onPress={onAddExpense}
            />
        );
    } else if (generating) {
        auditSlot = (
            <>
                <AIAuditCarousel audit={liveAudit ? { ...liveAudit, insights: [] } : null} breakdown={breakdown} />
                <ScanCard />
            </>
        );
    } else {
        auditSlot = (
            <>
                {auditError ? <ErrorCard message={translateUiString(auditError)} onRetry={onTryAgain} /> : null}
                <AIAuditCarousel audit={liveAudit} breakdown={breakdown} />
                {!viewerIsPro && !freeWords && !auditError && freeRestore?.kind === 'pending' ? (
                    <NoticeCard
                        title={translateUiString("Your free audit didn't finish")}
                        buttonLabel={translateUiString('Finish my free audit')}
                        onPress={onFinishFreeAudit}
                    />
                ) : null}
                {!viewerIsPro && !freeWords && !auditError && freeRestore?.kind === 'error' ? (
                    <ErrorCard
                        message={translateUiString("We couldn't reach Stash AI. Check your internet and try again.")}
                        onRetry={onRetryRestore}
                    />
                ) : null}
                {!viewerIsPro && !freeWords && freeRestore?.kind === 'checking' ? <ScanCard /> : null}
                {freeOffer ? (
                    <NoticeCard
                        subtitle={translateUiString("It's a one-time free audit.")}
                        buttonLabel={translateUiString('Get your free Strategic Audit')}
                        onPress={onUseFreeAudit}
                    />
                ) : null}
                {!viewerIsPro && freeWords ? (
                    <NoticeCard
                        title={fillTokens(translateUiString('Your free audit from {date}'), { '{date}': formatSavedDate(freeWords.savedAt) })}
                        buttonLabel={translateUiString('Go Pro')}
                        onPress={onTryPro}
                    />
                ) : null}
                {showUpgrade ? (
                    <NoticeCard
                        title={translateUiString('Full audit with Stash Pro')}
                        subtitle={translateUiString('Your score is free. Pro explains it and tells you what to do next.')}
                        buttonLabel={translateUiString('Go Pro')}
                        onPress={onTryPro}
                    />
                ) : null}
            </>
        );
    }

    // The app's own money formatter (locale, symbol, digits) inside an LTR isolate, so an
    // Arabic-script symbol (AED, OMR) cannot reorder the amount against the words around it.
    const amountText = (amount: number) => formatIsolatedAmount('', formatMoneyWhole(amount, currencyCode as CurrencyCode));

    // NOTE: `initialLoading` only gates the audit slot below: the chart, merchant
    // nudge and subscription audit render immediately since they don't depend on
    // the audit call finishing.
    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <Pressable onPress={() => safeGoBack('/(tabs)')} hitSlop={12} accessibilityRole="button" accessibilityLabel={translateUiString('Go back')}>
                        <ArrowLeft size={24} color="#FFFFFF" />
                    </Pressable>
                    <FileText color="#10B981" size={24} />
                    <Text style={styles.headerTitle}>Strategic Audit</Text>
                    {viewerIsPro && enoughData ? (
                        <Pressable
                            style={[styles.refreshBtn, (cooldown || generating) && styles.refreshBtnDim]}
                            onPress={onRefreshPress}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Refresh strategic audit')}
                        >
                            <RefreshCw size={16} color="#666" />
                        </Pressable>
                    ) : null}
                </View>

                {/* Payday banner — shown when today is payday or payday was
                    already processed today */}
                {paydayBanner?.isPayday && !hidePaydayFeatures && (
                    <View style={styles.paydayBanner}>
                        <View style={styles.paydayIconWrap}>
                            <PartyPopper color="#10B981" size={22} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.paydayTitle}>
                                🎉 It&apos;s your payday!
                            </Text>
                            <Text style={styles.paydaySubtitle}>
                                {paydayBanner.incomeAmount > 0
                                    ? fillTokens(
                                        translateUiString(paydayBanner.alreadyProcessed
                                            ? '{amount} has landed in your account. Start the month strong.'
                                            : '{amount} is on the way today. Review your budget and plan the month.'),
                                        { '{amount}': amountText(paydayBanner.incomeAmount) },
                                    )
                                    : translateUiString(paydayBanner.alreadyProcessed
                                        ? 'Your pay has landed in your account. Start the month strong.'
                                        : 'Your pay is on the way today. Review your budget and plan the month.')}
                            </Text>
                        </View>
                    </View>
                )}

                {/* Wealth Growth Chart */}
                <WealthGrowthChart
                    transactions={allTransactions}
                    currencySymbol={currencySymbol}
                />

                {/* Merchant savings nudge — shown above the AI carousel when a candidate is available */}
                {nudgeCandidate != null && (
                    <MerchantNudgeCard
                        candidate={nudgeCandidate}
                        currencySymbol={currencySymbol}
                        onDismiss={dismissNudge}
                        onOptOut={optOutNudge}
                    />
                )}

                {/* Strategic Audit: the live score with its four parts, then the words. */}
                {auditSlot}

                {/* AI Subscription Audit */}
                <View ref={subAuditRef}>
                    <SubscriptionAuditCard currencySymbol={currencySymbol} currencyCode={currencyCode} refreshKey={subAuditRefreshKey} />
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

// ── Cards ─────────────────────────────────────────────────────────────────────

function ScanCard() {
    return (
        <View style={styles.auditScanWrap}>
            <MonthlyAuditScan />
            <Text style={styles.auditScanTitle}>Analysing Financial Data…</Text>
            <Text style={styles.auditScanSub}>Finding leaks, scoring your month</Text>
        </View>
    );
}

/** One quiet card with ONE green button: the next thing to do. */
function NoticeCard({
    title,
    subtitle,
    buttonLabel,
    onPress,
}: {
    title?: string;
    subtitle?: string;
    buttonLabel: string;
    onPress: () => void;
}) {
    return (
        <View style={styles.notice}>
            {title ? <Text style={styles.noticeTitle} translate={false}>{title}</Text> : null}
            <Pressable style={styles.primaryBtn} onPress={onPress} accessibilityRole="button" accessibilityLabel={buttonLabel}>
                <Text style={styles.primaryBtnText} translate={false}>{buttonLabel}</Text>
            </Pressable>
            {subtitle ? <Text style={styles.noticeSub} translate={false}>{subtitle}</Text> : null}
        </View>
    );
}

/** A real error, with the way out. Never the "thinking" card. */
function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
    const label = translateUiString('Try again');
    return (
        <View style={styles.notice}>
            <Text style={styles.noticeTitle} translate={false}>{message}</Text>
            <Pressable style={styles.primaryBtn} onPress={onRetry} accessibilityRole="button" accessibilityLabel={label}>
                <Text style={styles.primaryBtnText} translate={false}>{label}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        padding: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 30,
        paddingTop: 10,
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    auditScanWrap: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: 60,
    },
    auditScanTitle: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
        marginTop: 8,
    },
    auditScanSub: {
        color: '#9CA3AF',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
    },
    refreshBtn: {
        backgroundColor: '#1A1A1A',
        padding: 8,
        borderRadius: 8,
        marginLeft: 'auto',
    },
    refreshBtnDim: {
        opacity: 0.4,
    },
    notice: {
        backgroundColor: '#1F2937',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 18,
        marginVertical: 12,
        gap: 12,
    },
    noticeTitle: {
        color: '#FFFFFF',
        fontSize: 16,
        lineHeight: 22,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    noticeSub: {
        color: '#9CA3AF',
        fontSize: 13.5,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    primaryBtn: {
        minHeight: 48,
        borderRadius: 14,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    paydayBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
    },
    paydayIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: 'rgba(16, 185, 129, 0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    paydayTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 3,
    },
    paydaySubtitle: {
        fontSize: 13,
        color: '#AFBFCC',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
});
