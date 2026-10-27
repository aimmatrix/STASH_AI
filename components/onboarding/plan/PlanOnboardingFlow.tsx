// components/onboarding/plan/PlanOnboardingFlow.tsx
//
// The whole plan onboarding, in two variants that share one draft, one save
// screen and one route:
//  · swipe (the default for fresh drafts, flag swipeOnboarding): intro → six
//    habit cards → currency → money → payday → plan → save (lib/plan/swipeV3.ts).
//    Older swipe drafts (swipeVersion absent) resume the five-card v2 steps.
//  · Questions (draft.variant absent; the rollback, and existing drafts):
//    welcome → money (1 of 3) → date (2 of 3) → spend (3 of 3) → reveal → save.
//    Payments and budget are optional detours from the reveal.
// Everything after the plan (account, offer, reminder) is the same code.
// One component owns the draft; the screens under ./screens are presentational
// and the sheets under ./sheets write nothing they were not handed a callback
// for.
//
// Step tracking lives in ONE effect keyed on the draft's screen, so every way
// of arriving at a screen (a button, back, a resumed draft) counts exactly once.
//
// Three things this file is responsible for and nothing else is:
//
//  1. THE DRAFT. Loaded from device storage on mount, written back (debounced)
//     on every change, and cleared only once the server has confirmed the save.
//     A student can be interrupted by an email confirmation, an app kill or a
//     dead battery at any point and come back to their answers.
//
//  2. THE SCAN PATHS. The spend step's screenshots (prepareSpendScan →
//     pickSpendScreenshots → scanSpendScreenshots) and the payments detour's
//     statements (ensureScanSession → pickStatementFiles → scanStatements).
//     Every failure maps to a state the student can act on, never a paywall
//     before there is an account. The review sheets are the only things that
//     write spends and payments.
//
//  3. THE SAVE. Sign-in, email confirmation and the server save are three
//     separate steps. A session landing is what triggers savePlan — from a
//     social sign-in, an email confirmation deep link, or an already-signed-in
//     user pressing the button — and a save failure keeps the draft and shows
//     "Account created · plan not saved yet" with a retry.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { AppState, BackHandler, View } from 'react-native';
import { Analytics, markActivatedOnce } from '../../../lib/analytics';
import { surface } from '../../../constants/designTokens';
import { hapticSelection, hapticSuccess } from '../../../lib/haptics';
import { bumpLoggingStreak } from '../../../lib/loggingStreak';
import { chooseFreshFlow, writeDevFlowOverride, type OnboardingFlowChoice } from '../../../lib/plan/onboardingFlow';
import {
    VNEXT_SCREENS,
    isVNextDraft,
    retuneBills,
    syncBillPayments,
    vnextBackScreen,
    vnextHasBudgetStep,
    vnextOutcome,
    type BillKind,
    type PlanBill,
} from '../../../lib/plan/planBills';
import { markExistingAccountNotice } from '../../../lib/plan/existingAccountNotice';
import { updateFirstUse } from '../../../lib/plan/firstUse';
import { SUPPORTED_CURRENCIES } from '../../../constants/Currencies';
import { HABIT_CARDS, HABIT_SCREEN_ORDER, habitCount, habitRows, isHabitDraft, retuneHabits, syncHabitPayments } from '../../../lib/plan/swipeV3';
import { VNextStatementScreen } from './screens/VNextStatementScreen';
import { HabitCardsScreen, SwipeIntroScreen, SwipeCurrencyScreen, SwipeBalanceScreen, SwipePaydayScreen, SwipePlanScreen } from './screens/SwipeV3Screens';
import { detectDefaultCurrency } from '../../../lib/regionDetector';
import { isSupportedLanguage } from '../../../constants/i18n/languages';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { supabase } from '../../../lib/supabase';
import { selectLanguage } from '../../../lib/i18n/selectLanguage';
import { getLanguageAccount, resolveLanguage, setLanguageAccount, setUserLanguageOverride } from '../../../lib/languageService';
import { useAuth } from '../../../context/AuthContext';
import { openGlobalPaywall } from '../../../context/ProStatusContext';
import {
    computePlan,
    daysBetweenIso,
    formatDayMonth,
    formatWeekdayDayMonth,
    targetEndDate,
    todayIso,
} from '../../../lib/plan/planMath';
import {
    clearPlanDraft,
    emptyDraft,
    readPlanDraft,
    writePlanDraft,
    writePlanDraftChecked,
} from '../../../lib/plan/planDraft';
import { moneyKeptAside, parsePlanBudget } from '../../../lib/plan/planBudget';
import { savePlan } from '../../../lib/plan/planPersist';
import { savePreferredNameAfterSignup } from '../../../lib/preferredNameSync';
import {
    MAX_PLAN_SPENDS,
    defaultIncluded,
    isValidPlanSpend,
    mergeSpends,
    scannedToSpends,
    spendSummary,
    typedSpend,
} from '../../../lib/plan/planSpend';
import {
    pickSpendScreenshots,
    prepareSpendScan,
    scanSpendScreenshots,
} from '../../../lib/plan/spendScan';
import { deletePickerCacheCopies } from '../../../lib/scanTransactions';
import {
    SWIPE_CARDS,
    SWIPE_CARD_COUNT,
    answerCard,
    answeredCount,
    clearSwipe,
    editSeries,
    extrasLines,
    isSwipeStale,
    periodDays,
    removePayment,
    setCardAmount,
    statementNotes,
    swipeCardOfPayment,
    syncSwipePayments,
    undoLastCard,
    type SwipeCard,
} from '../../../lib/plan/swipeCards';
import {
    ensureScanSession,
    pickStatementFiles,
    scanStatements,
    statementScanResultFromResponse,
} from '../../../lib/plan/statementScan';
import {
    loadWebAuditForPrefill,
    responseFromWebAuditPayload,
    webAuditCurrencyMismatch,
    type ClaimedWebAudit,
} from '../../../lib/webAudit';
import type { SpendScanOutcomeKind } from '../../../lib/analytics';
import type { ScannedTransaction } from '../../../lib/scanParsing';
import {
    PLAN_SCREEN_ORDER,
    StatementScanError,
    type PlanDraft,
    type PlanPayment,
    type PlanScreen,
    type StatementScanResult,
} from './types';
import { DateToReachScreen } from './screens/DateToReachScreen';
import { ExtrasScreen } from './screens/ExtrasScreen';
import { BuildBudgetScreen } from './screens/BuildBudgetScreen';
import { VNextBudgetScreen } from './screens/VNextBudgetScreen';
import { categoryBudgetTotal } from '../../../lib/plan/planBudgetBuilder';
import { MoneyTodayScreen } from './screens/MoneyTodayScreen';
import { PaymentsScreen, type StatementPanelState } from './screens/PaymentsScreen';
import { RevealScreen } from './screens/RevealScreen';
import { SavePlanScreen } from './screens/SavePlanScreen';
import { SwipeCardsScreen } from './screens/SwipeCardsScreen';
import { SpendTodayScreen } from './screens/SpendTodayScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { VNextDate, VNextMoney, VNextReveal, VNextSaveSummary, VNextWelcome, WideAsideContext, revealWeek } from './screens/VNextScreens';
import { PlanSoFar } from './ui/PlanSoFar';
import { VNextBillsScreen } from './screens/VNextBillsScreen';
import { VNextHowSheet } from './sheets/VNextHowSheet';
import { DevFlowPicker } from './ui/DevFlowPicker';
import { formatPlanDate } from './ui/planDate';
import { AddUpSheet } from './sheets/AddUpSheet';
import { DateSheet } from './sheets/DateSheet';
import { HowSheet } from './sheets/HowSheet';
import { LocaleSheet } from './sheets/LocaleSheet';
import { PaymentSheet, type PaymentDraft } from './sheets/PaymentSheet';
import { ScanSheet } from './sheets/ScanSheet';
import { SwipeAmountSheet } from './sheets/SwipeAmountSheet';
import { SpendReviewSheet } from './sheets/SpendReviewSheet';
import { TypeSpendSheet } from './sheets/TypeSpendSheet';
import { NO_VALUE, formatMoney, formatNegativeMoney, t, tf } from './ui/format';
import { planStyles as p } from './ui/planStyles';
import { CreatorPromoCard } from '../../CreatorPromoCard';
import { useSignupAccessDays } from '../../../hooks/useSignupAccessDays';
import { isBotOnboardingEnabled } from '../../../lib/featureFlags';
import { welcomeExample } from '../../../lib/plan/welcomeExample';
import { persistBotIdentity, savePendingBotIdentity } from '../../../lib/stashBot/botIdentity';
import { DEFAULT_BOT, cleanBotName, nextBotName } from '../../../lib/stashBot/botNames';
import { billsLine as botBillsLineFor, budgetLine, dateLine, meetLine, moneyLine, revealLine, type BotLine } from '../../../lib/stashBot/onboardingLines';
import { BotHost } from './ui/BotHost';

const DRAFT_WRITE_DEBOUNCE_MS = 400;

/**
 * What a statement scan's "file name" reads as when the payments came from the
 * stashai.co.uk money check instead: the receipt line becomes "4 regular
 * payments added · stashai.co.uk". A domain, never translated.
 */
const WEB_AUDIT_SOURCE_NAME = 'stashai.co.uk';

/** Draft changes after which the swipe variant's payment rows are rebuilt. */
const SWIPE_SYNC_KEYS = ['payments', 'swipeAnswers', 'endDate', 'currencyCode', 'variant'] as const;
/** Draft changes after which a vNext draft's payment rows are rebuilt from its bills. */
const VNEXT_SYNC_KEYS = ['bills', 'billsAnswer', 'endDate', 'currencyCode', 'variant'] as const;

/** A brand-new vNext draft's own fields (lib/plan/planBills.ts). */
const VNEXT_FRESH: Partial<PlanDraft> = {
    variant: 'vnext', vnextVersion: 1, reserveText: '', bills: [], billsAnswer: null, dateAnswered: false,
};

const STATEMENT_KIND: Record<PlanPayment['kind'], BillKind> = { rent: 'rent', bill: 'bills', other: 'other' };

const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = [
    'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

type SheetName = 'locale' | 'addup' | 'date' | 'payment' | 'scan' | 'how' | 'spendscan' | 'typespend' | 'swipeamount' | 'swipedate' | 'billdue' | null;

/** English sources for the spend step's scan problems (translated where rendered). */
const SPEND_SCAN_MESSAGES = {
    // A guest gets one preview scan; the account made next includes 3 in total.
    pro_required: "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.",
    // Someone already signed in to a durable account (not a guest) who is out of scans.
    pro_required_account: "You've used your free scans. Type it in instead.",
    empty: "We couldn't find spending from today or yesterday in those screenshots. Type it instead.",
    busy: 'Scanning is busy right now. Type it instead, or try again later.',
    auth: "We couldn't read those screenshots. Try again, or type it instead.",
    unreadable: "We couldn't read those screenshots. Try again, or type it instead.",
    // The session could not be made, so no picker opened and no screenshot was
    // chosen: never blame screenshots the student has not picked.
    start: "We couldn't start the scan. Check your connection and try again, or type it instead.",
    unavailable: "Scanning isn't available on this phone. Type it instead.",
} as const;

export interface PlanOnboardingFlowProps {
    /**
     * Called once the plan is on the server and the draft has been cleared.
     * `saved` is savePlan's answer: false = the account had already finished
     * onboarding (a returning user who signed in on the save screen), so
     * nothing was written.
     */
    onComplete: (saved: boolean, next?: 'home') => void;
}

/**
 * The screen the last step-viewed event was sent for, kept outside the
 * component. The sign-in that lands on the save screen flips the app root
 * into the Face ID vault, which remounts this flow; the resumed 'save' screen
 * must not count a second onboarding_step_viewed / signup_prompt_viewed.
 */
let lastTrackedScreen: PlanScreen | null = null;

/** Test hook: forget the last tracked screen. */
export function __resetPlanScreenTracking(): void {
    lastTrackedScreen = null;
}

/**
 * Moves the guest's explicit onboarding language onto the durable account that
 * just signed up. Only for an account that has not finished onboarding (the
 * same condition under which savePlan writes the plan): an existing account
 * keeps its own language. Best-effort and never throws: savePlan itself still
 * writes profiles.language, this only closes the window before that.
 */
async function carryGuestLanguage(userId: string, code: string): Promise<void> {
    try {
        if (!isSupportedLanguage(code)) return;
        const { data, error } = await supabase.from('profiles').select('has_completed_onboarding').eq('id', userId).maybeSingle();
        if (error || !data || (data as { has_completed_onboarding?: boolean | null }).has_completed_onboarding === true) return;
        // The auth event normally got here first; if not, a choice made now
        // would be filed under the guest key again.
        if (getLanguageAccount() !== userId) setLanguageAccount(userId);
        // Optimistic display is synchronous; the account save runs behind it.
        void setUserLanguageOverride(code).catch(() => { /* savePlan writes profiles.language too */ });
    } catch { /* best-effort */ }
}

/**
 * Reports the device's connection to the vNext save screen. Required lazily:
 * the network context loads a native module that nothing else on these
 * screens needs (and that unit tests of the other variants do not mock).
 */
function OfflineProbe({ onChange }: { onChange: (online: boolean) => void }) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useNetwork } = require('../../../context/NetworkContext') as typeof import('../../../context/NetworkContext');
    const { isOnline } = useNetwork();
    useEffect(() => { onChange(isOnline); }, [isOnline, onChange]);
    return null;
}

export function PlanOnboardingFlow({ onComplete }: PlanOnboardingFlowProps) {
    const router = useRouter();
    const { session, refreshProfile } = useAuth();

    /* ------------------------------------------------------------- draft */

    const finished = useRef(false);
    const [draft, setDraft] = useState<PlanDraft | null>(null);
    /** The draft as last drawn, for handlers that outlive the render that created them. */
    const draftRef = useRef<PlanDraft | null>(null);
    draftRef.current = draft;
    const [today, setToday] = useState(() => todayIso());

    useEffect(() => {
        let alive = true;
        void (async () => {
            const [storedDraft, resolved] = await Promise.all([readPlanDraft().catch(() => null), resolveLanguage()]);
            // A durable account that has not chosen a language yet resolves to
            // the DEVICE language (the guest's choice is filed under the guest
            // key). A flow remounted by the sign-in must not let that
            // overwrite the language the guest picked in this draft; the save
            // path carries it to the new account.
            const keepGuestChoice = !!storedDraft && isSupportedLanguage(storedDraft.languageCode) &&
                (resolved.source === 'device_locale' || resolved.source === 'default') &&
                !!session?.user && session.user.is_anonymous !== true;
            const stored = storedDraft ? { ...storedDraft, languageCode: keepGuestChoice ? storedDraft.languageCode : resolved.code } : null;
            if (!alive) return;
            if (stored) {
                // Resume the recorded variant. A flag change must not throw away an in-flight plan.
                const expired = daysBetweenIso(todayIso(), stored.endDate) <= 0;
                const resumed = expired && !['welcome', 'swipe', 'currency', 'money'].includes(stored.screen)
                    ? { ...stored, screen: 'date' as const, ...(isHabitDraft(stored) ? { dateMode: 'target' as const } : {}) } : stored;
                setDraft(isHabitDraft(resumed) ? { ...resumed, payments: syncHabitPayments(resumed, todayIso()) }
                    : isVNextDraft(resumed) ? { ...resumed, ...syncBillPayments(resumed, todayIso()) } : resumed);
                return;
            }
            // The flags (and, in development only, the dev flow picker) decide
            // the variant once, at the start, so a resumed draft stays on it.
            const choice = await chooseFreshFlow();
            if (!alive) return;
            const variant = choice === 'questions' ? undefined : choice;
            try { Analytics.setOnboardingFlowVariant(variant ?? null); } catch { /* best-effort */ }
            // A fresh draft IS the start of the flow. Fired once (a resumed
            // draft has already counted) so the activation funnel has a top.
            try { Analytics.onboardingStarted(); } catch { /* best-effort */ }
            const currency = detectDefaultCurrency();
            setDraft({
                ...emptyDraft({
                    currencyCode: currency.code,
                    currencySymbol: currency.symbol,
                    languageCode: resolved.code,
                    today,
                }),
                ...(variant === 'swipe' ? { variant, swipeVersion: 3 as const } : variant === 'vnext' ? VNEXT_FRESH : {}),
            });
        })();
        return () => { alive = false; };
    // Hydrate once; foreground changes must not replace in-memory answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Every onboarding_* event carries the flow version of the variant the draft
    // is on. Declared before the step-viewed effect below so a resumed swipe
    // draft's first screen event carries its swipe version.
    const swipe = draft?.variant === 'swipe';
    const swipeV3 = !!draft && isHabitDraft(draft);
    const vnext = !!draft && isVNextDraft(draft);
    // botOnboarding: Stash Bot leads sign-up. Its colour and name are chosen on the first
    // screen; it hosts every step after, and the statement upload moves into Bills.
    const botOn = vnext && isBotOnboardingEnabled();
    const hasDraft = draft !== null;
    // Free-access pilot: days of Pro a NEW account gets, when the server says the offer is
    // open for this device's region (vNext only; D21). The region only decides whether the line
    // shows, so both lines say "New accounts…": the grant itself is decided per account at Home.
    // Asked once from the first screen, so Welcome's second tick and the Save screen's perk
    // read the same answer without a second request.
    const signupAccessDays = useSignupAccessDays(vnext);
    useEffect(() => {
        if (!hasDraft) return;
        try { Analytics.setOnboardingFlowVariant(swipe ? 'swipe' : vnext ? 'vnext' : null); } catch { /* best-effort */ }
    }, [hasDraft, swipe, vnext]);

    useEffect(() => {
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                const currentDay = todayIso();
                setToday(currentDay);
                setDraft(prev => prev && daysBetweenIso(currentDay, prev.endDate) <= 0 &&
                    !['welcome', 'swipe', 'currency', 'money', 'date'].includes(prev.screen) ? { ...prev, screen: 'date', ...(isHabitDraft(prev) ? { dateMode: 'target' as const } : {}) } : prev);
            }
        });
        return () => sub.remove();
    }, []);

    // Debounced persistence: every keystroke changes the draft, but the plan
    // only has to survive a crash, not every character.
    const writeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** Set before a patch that must reach disk at once (scanned rows: the scan is already spent). */
    const flushDraftNow = useRef(false);
    useEffect(() => {
        if (!draft || finished.current) return;
        if (writeTimer.current) clearTimeout(writeTimer.current);
        // vNext writes every change at once (brief invariant 10): a draft must
        // survive a kill at any screen, not wait on a debounce that never runs.
        if (draft.screen === 'save' || draft.swipeVersion === 3 || draft.variant === 'vnext' || flushDraftNow.current) {
            flushDraftNow.current = false;
            void writePlanDraft(draft).catch(() => { /* best-effort; explicit save reports errors */ });
            return;
        }
        writeTimer.current = setTimeout(() => {
            void writePlanDraft(draft).catch(() => { /* best-effort */ });
        }, DRAFT_WRITE_DEBOUNCE_MS);
        return () => { if (writeTimer.current) clearTimeout(writeTimer.current); };
    }, [draft]);

    const patch = useCallback((input: Partial<PlanDraft>) => {
        setDraft((prev) => {
            if (!prev) return prev;
            const changes = isHabitDraft(prev) ? retuneHabits(prev, input)
                : isVNextDraft(prev) ? retuneBills(prev, input) : input;
            const affectsBudget = (['balanceText', 'budgetText', 'endDate', 'payments', 'paymentsMode', 'currencyCode'] as const)
                .some(key => key in changes && changes[key] !== prev[key]);
            // budgetText only ever comes from the budget builder now (D18), so it
            // goes with the categoryBudget it was computed from.
            const next = { ...prev, ...(affectsBudget ? { categoryBudget: undefined, budgetText: undefined } : {}), ...changes, updatedAt: new Date().toISOString() };
            // The swipe variant's estimate rows are rebuilt from its answers and
            // the current statement rows on every change to either (or to the
            // end date), never edited or deleted in place.
            if (next.variant === 'vnext') {
                // The moment the balance was stated anchors the first-use scan.
                if ('balanceText' in changes && changes.balanceText !== prev.balanceText && !('balanceAt' in changes)) {
                    next.balanceAt = new Date().toISOString();
                }
                return VNEXT_SYNC_KEYS.some((key) => key in changes) ? { ...next, ...syncBillPayments(next, todayIso()) } : next;
            }
            return next.variant === 'swipe' && SWIPE_SYNC_KEYS.some((key) => key in changes)
                ? { ...next, payments: isHabitDraft(next) ? syncHabitPayments(next, todayIso()) : syncSwipePayments(next, todayIso()) } : next;
        });
    }, []);

    const currencyUserId = session?.user?.id;
    useEffect(() => {
        if (!currencyUserId || !hasDraft) return;
        let alive = true;
        void (async () => {
            try {
                const { data } = await supabase.from('profiles').select('currency_code').eq('id', currencyUserId).maybeSingle();
                const code = data?.currency_code as keyof typeof SUPPORTED_CURRENCIES;
                const currency = SUPPORTED_CURRENCIES[code];
                if (!alive || !currency) return;
                setDraft(prev => prev && isHabitDraft(prev) && !prev.currencyConfirmed && !prev.balanceText
                    ? { ...prev, currencyCode: code, currencySymbol: currency.symbol } : prev);
            } catch { /* Device currency remains editable if the profile cannot be read. */ }
        })();
        return () => { alive = false; };
    }, [currencyUserId, hasDraft]);

    const goTo = useCallback((screen: PlanScreen) => {
        setSheet(null);
        patch({ screen });
    }, [patch]);

    // Phase 0.5: one step-viewed event per screen change, whatever caused it (a
    // button, Back, a resumed draft). It used to fire from goTo with index 0,
    // so forward moves that patched the screen directly were never counted and
    // the funnel only saw people going back. revealInfo is refreshed on every
    // render below, so the reveal event describes the number actually shown.
    const revealInfo = useRef<{ framing: string; has_rent: boolean; has_overdraft: boolean; has_spends: boolean; result?: string; bills_state?: string; has_reserve?: boolean }>(
        { framing: 'missing', has_rent: false, has_overdraft: false, has_spends: false });
    // vNext: how long Welcome-to-plan took, once, on the plan-viewed event. Welcome's first
    // appearance in this process starts the clock; a draft resumed past Welcome has no start,
    // so it reports no time rather than a made-up one.
    const welcomeViewedAt = useRef<number | null>(null);
    const planTimeReported = useRef(false);
    useEffect(() => {
        if (vnext && draft?.screen === 'welcome' && welcomeViewedAt.current === null) welcomeViewedAt.current = Date.now();
    }, [vnext, draft?.screen]);
    useEffect(() => {
        const s = draft?.screen;
        if (!s || lastTrackedScreen === s) return;
        lastTrackedScreen = s;
        try {
            Analytics.onboardingStepViewed({ step: s, index: swipeV3 ? (HABIT_SCREEN_ORDER as readonly string[]).indexOf(s)
                : vnext ? (VNEXT_SCREENS as readonly string[]).indexOf(s) : PLAN_SCREEN_ORDER.indexOf(s), pre_auth: s !== 'save' });
            if (s === 'reveal') {
                const started = welcomeViewedAt.current;
                const seconds = vnext && !planTimeReported.current && started !== null ? Math.max(0, Math.round((Date.now() - started) / 1000)) : undefined;
                if (vnext) planTimeReported.current = true;
                Analytics.onboardingRevealViewed(seconds === undefined ? revealInfo.current : { ...revealInfo.current, time_to_plan_seconds: seconds });
            }
            if (s === 'save') Analytics.signupPromptViewed();
        } catch { /* best-effort */ }
    }, [draft?.screen, swipeV3, vnext]);

    const stageRef = useRef<PlanScreen | null>(null);
    const currentStage = useRef(draft?.screen);
    currentStage.current = draft?.screen;
    useEffect(() => {
        const previous = stageRef.current;
        const next = draft?.screen;
        if (previous && next && previous !== next) {
            const order: readonly string[] = swipeV3 ? HABIT_SCREEN_ORDER : vnext ? VNEXT_SCREENS : PLAN_SCREEN_ORDER;
            if (order.indexOf(next) > order.indexOf(previous)) Analytics.onboardingStepCompleted(previous);
        }
        stageRef.current = next ?? null;
    }, [draft?.screen, swipeV3, vnext]);
    useEffect(() => {
        const sub = AppState.addEventListener('change', state => {
            if (state === 'background' && currentStage.current && !finished.current) {
                Analytics.onboardingDropOff({ step: currentStage.current });
            }
        });
        return () => sub.remove();
    }, []);

    /* ------------------------------------------------------------ ui state */

    const [sheet, setSheet] = useState<SheetName>(null);
    // Set when Continue is pressed on an incomplete money step. The screen
    // keeps its errors quiet until then, so an untouched field is never scolded.
    const [continueRefused, setContinueRefused] = useState(false);
    const [editingPayment, setEditingPayment] = useState<PlanPayment | null>(null);
    /** Swipe variant: the spending line whose amount sheet is open. */
    const [amountCard, setAmountCard] = useState<SwipeCard | null>(null);
    /** Swipe variant: the payment card whose "When is it next due?" sheet is open (its YES is not recorded yet). */
    const [dateCard, setDateCard] = useState<SwipeCard | null>(null);

    // Statement
    const [statementState, setStatementState] = useState<StatementPanelState>('offer');
    const [scanPhase, setScanPhase] = useState<'scanning' | 'review'>('scanning');
    const [scanStep, setScanStep] = useState<0 | 1 | 2>(0);
    const [scanFileName, setScanFileName] = useState('');
    const [scanFileCount, setScanFileCount] = useState(1);
    const [scanResult, setScanResult] = useState<StatementScanResult | null>(null);
    const [scanSelectedIds, setScanSelectedIds] = useState<string[]>([]);
    const [useClosingBalance, setUseClosingBalance] = useState(false);
    const [scanBusyMessage, setScanBusyMessage] = useState<string | null>(null);
    // The stashai.co.uk money check (lib/webAudit.ts): the audit read for a
    // pending code, held here and never in the draft (it is large and is
    // re-claimable from the still-pending code). It is offered as a normal
    // statement review on the payments step, never added silently.
    const [webAudit, setWebAudit] = useState<ClaimedWebAudit | null>(null);
    const [scanFromWebAudit, setScanFromWebAudit] = useState(false);
    const webAuditStarted = useRef(false);
    const webAuditOffered = useRef(false);

    // Spend step scan — local only: rows under review are not answers yet, and
    // images never touch the draft.
    const [spendPhase, setSpendPhase] = useState<'scanning' | 'review'>('scanning');
    const [spendRows, setSpendRows] = useState<ScannedTransaction[]>([]);
    const [spendIncluded, setSpendIncluded] = useState<Set<string>>(() => new Set());
    const [spendMessage, setSpendMessage] = useState<string | null>(null);
    const [spendBusy, setSpendBusy] = useState(false);
    /** The picker reported no photo library on this device; hide the button. */
    const [spendScanUnavailable, setSpendScanUnavailable] = useState(false);
    const spendBusyRef = useRef(false);
    /**
     * Bumped whenever a scan starts or is abandoned. A scan still starting (the
     * anonymous sign-in has no timeout of its own) is abandoned when the
     * student types, skips or goes back, so its picker never opens over
     * wherever they went.
     */
    const spendScanRun = useRef(0);
    // A draft resumed with scanned rows still under review (the app was killed
    // on the review sheet): the scan is already spent, so reopen the review.
    const pendingReviewChecked = useRef(false);
    useEffect(() => {
        if (!draft || pendingReviewChecked.current) return;
        pendingReviewChecked.current = true;
        const rows = draft.pendingSpendRows;
        if (!rows?.length || draft.screen !== 'spend') return;
        setSpendRows(rows);
        setSpendIncluded(new Set(rows.filter(defaultIncluded).map((row) => row.id)));
        setSpendPhase('review');
        setSheet('spendscan');
    }, [draft]);
    /**
     * The screen on the last render. A backstop for the run token: any other
     * way off the spend step (a resumed day moving the plan back to the date)
     * also stops a half-started scan.
     */
    const screenNow = useRef<PlanScreen | null>(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    // A scan problem belongs to the spend step. Leaving it by any route (Back,
    // Nothing yet, Continue, a sheet's edit link) must not bring an old error
    // back under a screen that may no longer offer a scan.
    useEffect(() => {
        if (draft?.screen !== 'spend') setSpendMessage(null);
    }, [draft?.screen]);

    // Save
    const saveInFlight = useRef(false);
    const [saving, setSaving] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);
    /** vNext: after a failed save, whether the draft was confirmed on this device. */
    const [draftKept, setDraftKept] = useState<boolean | undefined>(undefined);
    const [creatorOfferConfirmedFor, setCreatorOfferConfirmedFor] = useState<string | null>(null);
    const [creatorOfferBusy, setCreatorOfferBusy] = useState(false);
    /** A save was asked for and refused by the creator gate — shown, not swallowed. */
    const [creatorGateBlocked, setCreatorGateBlocked] = useState(false);
    const saveAttempted = useRef(false);
    /** Set when a sign-up method is invoked, so the resulting session auto-saves. */
    const pendingAutoSave = useRef(false);

    /* --------------------------------------------------------------- maths */

    const balance = useMemo(() => {
        if (!draft || draft.balanceText.trim() === '') return null;
        const parsed = parseMoneyInput(draft.balanceText, draft.currencyCode);
        return Number.isFinite(parsed) ? parsed : null;
    }, [draft]);

    const budget = draft ? parsePlanBudget(draft.budgetText, balance, draft.currencyCode) : null;
    const protectedAmount = balance !== null && budget !== null ? moneyKeptAside(balance, budget) : 0;

    const result = useMemo(() => {
        if (!draft) return null;
        return computePlan({
            today,
            balance: budget === null ? null : balance,
            protectedAmount,
            endDate: draft.endDate,
            dateMode: draft.dateMode,
            payments: draft.payments,
            paymentsMode: draft.paymentsMode,
        });
    }, [draft, balance, budget, protectedAmount, today]);

    /* ---------------------------------------------------------------- vNext */

    // The one outcome every vNext screen renders (lib/plan/planBills): the same
    // computePlan the save and Home use, in the plan currency's minor unit.
    const vOutcome = useMemo(() => (draft && isVNextDraft(draft) ? vnextOutcome(draft, today) : null), [draft, today]);
    // Read only on the vNext save screen (OfflineProbe below), so no other
    // screen or test pulls in the native network module.
    const [isOnline, setIsOnline] = useState(true);
    /** The bill whose "When is it next due?" sheet is open. */
    const [billDueId, setBillDueId] = useState<string | null>(null);
    /** Development only: the signed-in states with synthetic data (ui/DevVNextPreview). */
    const [devPreviewOpen, setDevPreviewOpen] = useState(false);
    // The reveal's one composition plays on its FIRST arrival only: Back,
    // edits and returning from Save show it settled (brief §4).
    const revealEverPlayed = useRef(false);
    const revealEntry = useRef({ on: false, play: false });
    if (draft?.screen === 'reveal' && !revealEntry.current.on) {
        revealEntry.current = { on: true, play: !revealEverPlayed.current };
        revealEverPlayed.current = true;
    } else if (draft && draft.screen !== 'reveal' && revealEntry.current.on) {
        revealEntry.current = { on: false, play: false };
    }

    // One step back for the vNext screens: the header's Back button and Android's hardware
    // Back both run it (planBills.vnextBackScreen is the only map). Welcome has no step back,
    // so Back there leaves onboarding the way the system would instead of looking like a crash
    // on every other screen, where the whole flow is one route.
    const stepBack = useCallback(() => {
        const current = draftRef.current;
        const back = current && isVNextDraft(current)
            ? vnextBackScreen(current.screen, botOn, vnextHasBudgetStep(vnextOutcome(current, today))) : null;
        if (back) goTo(back);
    }, [goTo, botOn, today]);
    // The bot chosen on the first screen waits on this phone until the plan saves to an
    // account (lib/stashBot/botIdentity.ts persistBotIdentity, run by the onboarding route).
    const botName = draft?.botName ?? DEFAULT_BOT.name;
    const botColour = draft?.botColour ?? DEFAULT_BOT.colour;
    const [meetSaid, setMeetSaid] = useState<BotLine>(() => meetLine({ kind: 'start' }));
    useEffect(() => {
        if (!botOn) return;
        void savePendingBotIdentity({ name: cleanBotName(botName).trim() || DEFAULT_BOT.name, colour: botColour });
    }, [botOn, botName, botColour]);
    const hardwareBack = useRef<() => boolean>(() => false);
    hardwareBack.current = () => {
        const current = draftRef.current;
        if (!current || !isVNextDraft(current) || !vnextBackScreen(current.screen, botOn)) return false;
        // A save that has started cannot be backed out of; swallow the press rather than leave mid-write.
        if (!saveInFlight.current) stepBack();
        return true;
    };
    useEffect(() => {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => hardwareBack.current());
        return () => sub.remove();
    }, []);
    // A draft resumed on the budget step after its money changed to nothing left to split.
    useEffect(() => {
        if (draft?.screen === 'budget' && isVNextDraft(draft) && !vnextHasBudgetStep(vOutcome)) goTo('reveal');
    }, [draft, vOutcome, goTo]);

    /** Development only: start a NEW draft on the chosen flow (ui/DevFlowPicker). */
    const restartWithFlow = useCallback(async (choice: OnboardingFlowChoice) => {
        if (!__DEV__) return;
        await writeDevFlowOverride(choice);
        await clearPlanDraft();
        // Keep the language and currency already chosen on Welcome; only the answers reset.
        const prev = draftRef.current;
        const currency = prev ? { code: prev.currencyCode, symbol: prev.currencySymbol } : detectDefaultCurrency();
        const base = emptyDraft({ currencyCode: currency.code, currencySymbol: currency.symbol, languageCode: prev?.languageCode ?? 'en', today: todayIso() });
        lastTrackedScreen = null;
        revealEverPlayed.current = false;
        setSheet(null);
        setDraft(choice === 'vnext' ? { ...base, ...VNEXT_FRESH }
            : choice === 'swipe' ? { ...base, variant: 'swipe', swipeVersion: 3 } : base);
    }, []);

    /* --------------------------------------------------------- date labels */

    const endShort = draft ? formatDayMonth(draft.endDate, draft.languageCode) : '';
    const formatLong = useCallback((iso: string) => {
        const [year, month, day] = iso.split('-').map(Number);
        const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
        return `${t(weekday)} ${String(day)} ${t(MONTHS[month - 1])} ${String(year)}`;
    }, []);

    /* ------------------------------------------------------- statement path */

    const runScan = useCallback(async () => {
        if (!draft) return;
        setScanBusyMessage(null);
        setScanFromWebAudit(false);
        try {
            // The upload happens before there is an account, so the analysis
            // runs against an anonymous session. It is signed out again before
            // sign-up (the draft lives on the device, so nothing is lost).
            await ensureScanSession();
            const files = await pickStatementFiles();
            if (!files) return; // the picker was dismissed — not a failure

            setScanFileName(files.length === 1
                ? files[0].name
                : tf('{count} statements selected', { '{count}': String(files.length) }));
            setScanFileCount(files.length);
            setScanStep(0);
            setScanPhase('scanning');
            setSheet('scan');

            const scanned = await scanStatements(files, {
                today,
                endDate: draft.endDate,
                onProgress: (step) => setScanStep(step),
            });

            if (scanned.found.length === 0) {
                setSheet(null);
                setStatementState('empty');
                return;
            }

            setScanResult(scanned);
            setScanSelectedIds(scanned.found.filter((row) => row.selected).map((row) => row.id));
            setUseClosingBalance(false);
            setScanPhase('review');
        } catch (error) {
            setSheet(null);
            const code = error instanceof StatementScanError ? error.code : 'unknown';
            switch (code) {
                case 'pro_required': {
                    // The first scan is free; later ones sit behind Pro. Before
                    // there is an account a paywall is a dead end (nothing to
                    // buy it with), so say what to do instead. The message
                    // renders under the statement offer, so it names the
                    // "Add a payment" row above it rather than pointing down.
                    const anon = !session?.user || session.user.is_anonymous === true;
                    // The swipe variant's row is called "Add something else"; vNext's kinds sit above.
                    if (anon) setScanBusyMessage(t(draft.variant === 'swipe'
                        ? "You've used your free statement check. Tap Add something else to add what you pay."
                        : draft.variant === 'vnext'
                            ? "You've used your free statement check. Add your bills above instead."
                            : "You've used your free statement check. Tap Add a payment to add what you pay."));
                    else openGlobalPaywall('scoreBreakdown');
                    break;
                }
                case 'busy':
                    setScanBusyMessage(
                        'Bank statement analysis is busy right now. Please try again in a minute.',
                    );
                    break;
                case 'unreadable':
                    setStatementState('failed');
                    break;
                case 'auth':
                case 'unknown':
                default:
                    // Not the file's fault: no session or an unexpected error.
                    // Never blame the statement — say what to do instead.
                    setScanBusyMessage(draft.variant === 'vnext'
                        ? "We couldn't check a statement just now. Add your bills above, or try again in a minute."
                        : "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.");
                    break;
            }
        }
    }, [draft, today, session]);

    const addFoundPayments = useCallback(() => {
        if (!draft || !scanResult) return;
        const selected = scanResult.found.filter((row) => scanSelectedIds.includes(row.id) && row.due);
        if (isVNextDraft(draft)) {
            // vNext: reviewed statement rows become bills marked "From your
            // statement". A second statement replaces the first one's bills;
            // anything typed (or edited since) stays. Recurrence is not
            // inferred: each row is its next due date, once, until the person
            // says it repeats.
            const kept = (draft.bills ?? []).filter((bill) => bill.amountBasis !== 'statement');
            const keptIds = new Set(kept.map((bill) => bill.id));
            const found: PlanBill[] = selected.map((row): PlanBill => ({
                // Row ids are "scan-<index>-<slug>": stable across rescans, so the
                // prefix plus index stays unique when the slug is cut to fit the
                // draft's id limit (sanitizeBills).
                id: `bill-stmt-${row.id}`.slice(0, 64), kind: STATEMENT_KIND[row.kind], name: row.name.slice(0, 120),
                amount: row.amount, amountBasis: 'statement', due: row.due as string, dueBasis: 'statement', repeat: 'once',
            }))
                // A row the person already edited (now "entered") stays as they left it, never twice.
                .filter((bill) => !keptIds.has(bill.id));
            const bills = [...kept, ...found];
            patch({
                bills,
                billsAnswer: bills.length ? 'listed' : draft.billsAnswer ?? null,
                statement: { fileName: scanResult.fileName, fileCount: scanFileCount, addedCount: found.length },
                // From the statement step, land on the bills list so the person sees what was added.
                ...(draft.screen === 'statement' ? { screen: 'payments' as const } : {}),
                ...(useClosingBalance && scanResult.closingBalance ? {
                    balanceText: String(scanResult.closingBalance.amount),
                    // As of the statement's last day (local noon), when the statement says.
                    ...(scanResult.closingBalance.date ? { balanceAt: new Date(`${scanResult.closingBalance.date}T12:00:00`).toISOString() } : {}),
                } : {}),
            });
            setStatementState('done');
            setSheet(null);
            if (scanFromWebAudit) {
                try { Analytics.webAudit({ stage: 'prefill_added' }); } catch { /* best-effort */ }
            }
            return;
        }
        const added: PlanPayment[] = selected.map((row) => ({
            id: `stmt-${row.id}`,
            name: row.name,
            amount: row.amount,
            due: row.due as string,
            kind: row.kind,
            source: 'statement',
        }));
        // Replace, don't append: a second statement supersedes the first scan's
        // rows, while anything typed by hand is left alone. In the swipe variant
        // the estimates are rebuilt from the statement rows now in the draft
        // (patch), so a rescan that finds less puts the estimate back.
        const kept = draft.payments.filter((payment) => payment.source !== 'statement');
        const changes: Partial<PlanDraft> = {
            payments: [...kept, ...added].sort((a, b) => (a.due < b.due ? -1 : 1)),
            paymentsMode: 'added',
            statement: { fileName: scanResult.fileName, fileCount: scanFileCount, addedCount: added.length },
        };
        if (useClosingBalance && scanResult.closingBalance) {
            changes.balanceText = String(scanResult.closingBalance.amount);
        }
        patch(changes);
        setStatementState('done');
        setSheet(null);
        if (scanFromWebAudit) {
            try { Analytics.webAudit({ stage: 'prefill_added' }); } catch { /* best-effort */ }
        }
    }, [draft, scanResult, scanSelectedIds, scanFileCount, useClosingBalance, scanFromWebAudit, patch]);

    // Read the pending money-check audit as soon as the flow is on a screen
    // before sign-up. One attempt per mount (and lib/webAudit caches the result
    // across remounts); an unreadable or missing audit just leaves the scan
    // offer exactly as it was.
    const beforeSave = !!draft && draft.screen !== 'save';
    useEffect(() => {
        if (!beforeSave || webAuditStarted.current) return;
        webAuditStarted.current = true;
        void loadWebAuditForPrefill({ ensureSession: ensureScanSession })
            .then((audit) => { if (mounted.current && audit) setWebAudit(audit); })
            .catch(() => { /* a courtesy: never the reason onboarding breaks */ });
    }, [beforeSave]);

    // The moment: the student opens "Add rent or bills". That is where a
    // statement is asked for, and the review sheet is the only thing that
    // writes payments (PaymentsScreen promises nothing is added without a
    // look), so the audit arrives as that same sheet, once. Closing it leaves
    // the ordinary "Let a statement do it" row.
    const offerScreen = draft?.screen ?? null;
    const offerEndDate = draft?.endDate ?? '';
    const offerCurrency = draft?.currencyCode ?? '';
    const offerHasStatement = !!draft?.statement;
    // Idle = no sheet open and nothing typed yet. A late-arriving audit must not
    // replace a sheet the student opened, or pile onto rows they are entering.
    const offerIdle = sheet === null && (draft?.payments.length ?? 0) === 0;

    /** The audit's regular payments as an ordinary statement review (null = nothing to offer). */
    const auditOffer = useMemo(() => {
        if (!webAudit) return null;
        const audit = webAudit.payload;
        // Amounts are in the audit's currency; never show them under another
        // symbol. An audit that names no currency is GBP (the website only ever
        // saves GBP), and a plan with none reads as GBP too, so a missing
        // currency can never pass for "the plan's".
        if (webAuditCurrencyMismatch(audit, offerCurrency)) return null;
        const offered = statementScanResultFromResponse(responseFromWebAuditPayload(audit), {
            today,
            endDate: offerEndDate,
            fileName: WEB_AUDIT_SOURCE_NAME,
        });
        return offered.found.length > 0 ? offered : null;
    }, [webAudit, offerCurrency, offerEndDate, today]);

    /** Open the statement review sheet on the audit's rows (the only thing that writes them). */
    const openAuditReview = useCallback((offered: StatementScanResult) => {
        setScanResult(offered);
        setScanSelectedIds(offered.found.filter((row) => row.selected).map((row) => row.id));
        setUseClosingBalance(false);
        setScanFileName(WEB_AUDIT_SOURCE_NAME);
        setScanFileCount(1);
        setScanFromWebAudit(true);
        setScanPhase('review');
        setSheet('scan');
    }, []);

    // Questions: the moment is "Add rent or bills" (the payments step). The sheet
    // opens by itself, once.
    useEffect(() => {
        if (!webAudit || offerScreen !== 'payments' || webAuditOffered.current || !offerIdle) return;
        webAuditOffered.current = true;
        // A statement already read (a resumed draft) is not replaced unasked.
        if (offerHasStatement) return;
        if (!auditOffer) return;
        openAuditReview(auditOffer);
        try { Analytics.webAudit({ stage: 'prefill_offered' }); } catch { /* best-effort */ }
    }, [webAudit, offerScreen, offerIdle, offerHasStatement, auditOffer, openAuditReview]);

    // Swipe: there is no payments step, so the plan screen carries the same offer as
    // one quiet row. Pressing it opens the same review; nothing is added before that,
    // and the row is only a button, never a sheet that opens over the plan.
    const swipeAuditShown = swipeV3 && offerScreen === 'reveal' && !!auditOffer;
    useEffect(() => {
        if (!swipeAuditShown || webAuditOffered.current) return;
        webAuditOffered.current = true;
        try { Analytics.webAudit({ stage: 'prefill_offered' }); } catch { /* best-effort */ }
    }, [swipeAuditShown]);

    /* ---------------------------------------------------------- swipe path */

    // Leaving the date step in the swipe variant: answers made for another end
    // date or currency are forgotten (their amounts and due dates no longer
    // fit); a fully answered set goes straight on to "Anything else?".
    const leaveDate = (changes: Partial<PlanDraft> = {}) => {
        if (!draft) return;
        setSheet(null);
        if (!swipe) { patch({ ...changes, screen: 'spend' }); return; }
        const base: Partial<PlanDraft> = isSwipeStale({ ...draft, ...changes })
            ? { ...changes, ...clearSwipe() } : changes;
        const answers = 'swipeAnswers' in base ? base.swipeAnswers : draft.swipeAnswers;
        patch({ ...base, screen: answeredCount(answers) >= SWIPE_CARD_COUNT ? 'extras' : 'swipe' });
    };

    /** In pounds a payment's YES is followed by its first due date; other currencies type amount and date together on the extras step. */
    const asksDate = (card: SwipeCard) => card.kind === 'payment' && draft?.currencyCode === 'GBP';

    const answerSwipe = (yes: boolean) => {
        if (!draft) return;
        const card = SWIPE_CARDS[answeredCount(draft.swipeAnswers)];
        if (!card) return;
        if (yes && asksDate(card)) {
            // Not recorded until the date is confirmed; closing the sheet leaves the card as it was.
            setDateCard(card);
            setSheet('swipedate');
            return;
        }
        recordSwipe(card, yes);
    };

    const recordSwipe = (card: SwipeCard, yes: boolean, first?: string) => {
        if (!draft) return;
        const changes = answerCard(draft, card, yes, { today, first });
        patch({
            ...changes,
            ...(answeredCount(changes.swipeAnswers) >= SWIPE_CARD_COUNT ? { screen: 'extras' as const } : {}),
        });
    };

    // A resumed draft that is on the cards with all five answered has nowhere
    // to show a sixth.
    const swipeDone = !swipeV3 && draft?.screen === 'swipe' && answeredCount(draft.swipeAnswers) >= SWIPE_CARD_COUNT;
    useEffect(() => {
        if (swipeDone) patch({ screen: 'extras' });
    }, [swipeDone, patch]);

    useEffect(() => {
        if (swipeV3 && draft?.screen === 'swipe' && habitCount(draft.swipeAnswers) === 6) patch({ screen: 'currency' });
    }, [swipeV3, draft?.screen, draft?.swipeAnswers, patch]);

    const openCardEditor = (card: SwipeCard) => {
        if (!draft) return;
        if (card.kind === 'payment') {
            // Still needs its amount: the payment sheet, prefilled, creates the card's rows.
            setEditingPayment({
                id: `pending-${card.id}`, name: t(card.title), amount: draft.swipeAnswers?.[card.id]?.amount ?? 0, due: draft.endDate,
                kind: card.paymentKind ?? 'other', source: 'manual',
            });
            setSheet('payment');
            return;
        }
        setAmountCard(card);
        setSheet('swipeamount');
    };

    /* ----------------------------------------------------------- spend path */

    const runSpendScan = useCallback(async () => {
        if (!draft || spendBusyRef.current) return;
        spendBusyRef.current = true;
        const run = ++spendScanRun.current;
        const abandoned = () => !mounted.current || run !== spendScanRun.current || screenNow.current !== 'spend';
        setSpendBusy(true);
        setSpendMessage(null);
        let started = Date.now();
        const trackFinished = (outcome: SpendScanOutcomeKind, rows = 0) => {
            try {
                Analytics.onboardingSpendScanFinished({
                    outcome,
                    rows,
                    seconds: Math.round((Date.now() - started) / 1000),
                });
            } catch { /* best-effort */ }
        };
        try {
            // The picker can take a while and the app can be killed behind it;
            // the answers so far must already be on disk.
            await writePlanDraft(draft).catch(() => { /* best-effort */ });

            // The session first, BEFORE the picker: a student must never choose
            // screenshots only to be told the scan could not start.
            const ready = await prepareSpendScan();
            // They typed, skipped or went back while it was starting.
            if (abandoned()) { trackFinished('cancelled'); return; }
            if (!ready) {
                setSpendMessage(SPEND_SCAN_MESSAGES.start);
                trackFinished('auth');
                return;
            }

            const picked = await pickSpendScreenshots();
            if (abandoned()) {
                // Nothing is scanned off the spend step, and the picker's cache
                // copies are never kept.
                if (picked.kind === 'picked') void deletePickerCacheCopies(picked.images.map((img) => img.uri));
                trackFinished('cancelled');
                return;
            }
            if (picked.kind === 'cancelled') { trackFinished('cancelled'); return; }
            if (picked.kind === 'unavailable') {
                setSpendScanUnavailable(true);
                setSpendMessage(SPEND_SCAN_MESSAGES.unavailable);
                trackFinished('unavailable');
                return;
            }
            if (picked.kind === 'error') {
                setSpendMessage(SPEND_SCAN_MESSAGES.unreadable);
                trackFinished('unreadable');
                return;
            }

            try { Analytics.onboardingSpendScanStarted({ screenshots: picked.images.length }); } catch { /* best-effort */ }
            started = Date.now();
            setSpendRows([]);
            setSpendPhase('scanning');
            setSheet('spendscan');

            const res = await scanSpendScreenshots(picked.images, draft.currencyCode, today);
            if (!mounted.current) return;

            if (res.kind === 'rows') {
                // The server kept the free scan: the rows reach disk now, so a
                // kill on the review sheet does not lose them.
                flushDraftNow.current = true;
                patch({ spendScanUsed: true, pendingSpendRows: res.rows });
                setSpendRows(res.rows);
                setSpendIncluded(new Set(res.rows.filter(defaultIncluded).map((row) => row.id)));
                setSpendPhase('review');
                trackFinished('rows', res.rows.length);
                return;
            }

            setSheet(null);
            if (res.kind === 'empty') {
                // The server kept the free scan when it read any rows at all.
                if (res.consumed) patch({ spendScanUsed: true });
                setSpendMessage(SPEND_SCAN_MESSAGES.empty);
                trackFinished('empty');
                return;
            }
            // busy, auth and unreadable leave the button: the server did not
            // consume the scan, or refunded it. pro_required means it is gone.
            if (res.code === 'pro_required') patch({ spendScanUsed: true });
            const durableAccount = !!session?.user && session.user.is_anonymous !== true;
            setSpendMessage(res.code === 'pro_required' && durableAccount
                ? SPEND_SCAN_MESSAGES.pro_required_account
                : SPEND_SCAN_MESSAGES[res.code]);
            trackFinished(res.code);
        } finally {
            // An abandoned run already released the button; a newer run owns it now.
            if (run === spendScanRun.current) {
                spendBusyRef.current = false;
                if (mounted.current) setSpendBusy(false);
            }
        }
    }, [draft, today, patch, session]);

    /** The student left a scan that was still starting: drop it and free the button. */
    const abandonSpendScan = useCallback(() => {
        if (!spendBusyRef.current) return;
        spendScanRun.current += 1;
        spendBusyRef.current = false;
        setSpendBusy(false);
    }, []);

    const addScannedSpends = useCallback(() => {
        if (!draft) return;
        patch({
            spends: mergeSpends(draft.spends ?? [], scannedToSpends(spendRows, spendIncluded, today, draft.currencyCode), 'replace_scanned'),
            pendingSpendRows: undefined,
        });
        setSpendMessage(null);
        setSheet(null);
    }, [draft, spendRows, spendIncluded, today, patch]);

    /* -------------------------------------------------------------- saving */

    const runSave = useCallback(async (userId: string) => {
        if (!draft || saveInFlight.current) return;
        if (daysBetweenIso(todayIso(), draft.endDate) <= 0) { goTo('date'); return; }
        // Account creation must not silently skip a code or mistake opening the
        // App Store for redemption. Let the user redeem, retry or explicitly skip
        // — and SAY so, or the footer button just looks dead.
        if (creatorOfferBusy || (draft.creatorCode?.trim() && creatorOfferConfirmedFor !== userId)) {
            setCreatorGateBlocked(true);
            return;
        }
        setCreatorGateBlocked(false);
        // Latch here, not at the call site and not before the gate above: an
        // early return (a save already running, or an unfinished creator offer)
        // must not switch auto-save off for good. By this line the save is
        // genuinely being attempted.
        saveAttempted.current = true;
        saveInFlight.current = true;
        setSaving(true);
        setSaveFailed(false);
        // Every spend id ever handed to the server, so a retry after the
        // student removed a row can delete what the first attempt wrote.
        const spends = draft.spends ?? [];
        const sent = Array.from(new Set([...(draft.spendIdsSent ?? []), ...spends.map((s) => s.id)]));
        const toSave: PlanDraft = { ...draft, spendIdsSent: sent };
        patch({ spendIdsSent: sent });
        const saveDay = todayIso();
        // Count what savePlan actually writes: it drops any spend that fails
        // the same check, so an invalid row must not count as a logged
        // transaction, activate the account or start a streak.
        const written = spends.filter((s) => isValidPlanSpend(s, saveDay)).slice(0, MAX_PLAN_SPENDS);
        try {
            // The guest chose this language under the guest key; on SIGNED_IN
            // the language service switched to the account and published the
            // device language, which would flash (and could render the
            // username step in the wrong language) until savePlan writes
            // profiles.language. Carry the explicit choice over now. A NEW
            // account only: the same not-yet-onboarded check savePlan makes,
            // so an existing account's own language is never replaced.
            await carryGuestLanguage(userId, draft.languageCode);
            const saved = await savePlan(userId, toSave, { today: saveDay });
            finished.current = true;
            if (writeTimer.current) clearTimeout(writeTimer.current);
            // A NEW account only (saved === true): an existing account signing
            // in with a guest draft must never have its identity overwritten.
            // The pending record is parked BEFORE the draft is cleared and
            // onComplete runs; the RPC itself runs in the background and can
            // never fail or delay the save.
            if (saved && draft.preferredName?.trim()) {
                await savePreferredNameAfterSignup(userId, draft.preferredName, () => { void refreshProfile(); });
            }
            await clearPlanDraft().catch(() => { /* best-effort */ });
            // false = the account had already finished onboarding, so nothing
            // (spends included) was written; there is nothing to count.
            if (saved && written.length > 0) {
                try {
                    const scanned = written.filter((s) => s.source === 'scan').length;
                    Analytics.onboardingSpendsSaved({ count: written.length, scanned, typed: written.length - scanned });
                } catch { /* best-effort */ }
                void markActivatedOnce('transaction_logged');
                void bumpLoggingStreak(userId).catch(() => { /* best-effort */ });
            }
            if (isVNextDraft(draft)) {
                // Home says "Plan saved." once, for the account that was just written; for an
                // account that had already finished onboarding (nothing was written), Home says
                // once that its existing plan was kept (lib/plan/existingAccountNotice).
                if (saved) {
                    await updateFirstUse(userId, { savedNoticePending: true });
                    // The plan is kept: one success tick, only for a plan that was really written.
                    hapticSuccess();
                } else {
                    await markExistingAccountNotice(userId);
                }
                try { Analytics.onboardingCompleted({ outcome: saved ? 'plan_saved' : 'already_onboarded' }); } catch { /* best-effort */ }
                // botOnboarding: the bot chosen on the first screen goes to the account the plan was
                // just saved to (pet, shell, name). Here, not in the route: vNext never reaches the
                // route's later steps. Not awaited; a failure keeps the choice for Today to retry.
                if (saved && botOn) void persistBotIdentity(userId);
                // vNext goes straight to Home: no username, offer, bank or reminder queue.
                onComplete(saved, 'home');
                return;
            }
            try { Analytics.onboardingCompleted(); } catch { /* best-effort */ }
            onComplete(saved);
        } catch {
            // Say "still on this device" only when that was just confirmed.
            if (isVNextDraft(draft)) setDraftKept(await writePlanDraftChecked(toSave));
            setSaveFailed(true);
        } finally {
            saveInFlight.current = false;
            setSaving(false);
        }
    }, [draft, goTo, patch, onComplete, refreshProfile, creatorOfferBusy, creatorOfferConfirmedFor, botOn]);

    // A session landing on the save screen — from a social sign-in or from the
    // confirm-email deep link routing back here — is the trigger to save.
    const userId = session?.user.id ?? null;
    const isAnonymous = session?.user.is_anonymous === true;
    const handleLogIn = useCallback(async () => {
        // Drop whatever session is on this device before opening login, so the
        // auth guard and Supabase both treat this as a returning stranger.
        //
        // This used to fire only for the anonymous session the statement
        // scanner leaves behind. A REAL session that had never finished
        // onboarding survived — and the guard sent it straight back here, in
        // the same tick, so "Log in" looked like a dead button. 55 accounts
        // were in that state. Signing out is also the honest thing to do: the
        // person is asking to sign in, so the stale session is over either way.
        await supabase.auth.signOut({ scope: 'local' }).catch(() => { /* already gone */ });
        router.replace('/(auth)/login');
    }, [router]);

    useEffect(() => {
        if (!draft || draft.screen !== 'save') return;
        if (!userId || isAnonymous) return;
        if (saveAttempted.current) return;
        // A signed-in user presses the button themselves; only the just-signed-up
        // path saves automatically. autoSaveOnSignIn is the durable form of
        // pendingAutoSave: it survives a navigator remount (or a kill) between
        // opening Apple/Google sign-in and the session landing.
        if (!draft.signupAwaitingConfirm && !draft.autoSaveOnSignIn && !pendingAutoSave.current) return;
        void runSave(userId);
    }, [draft, userId, isAnonymous, runSave]);

    const handleBeforeAuth = useCallback(async (outcome?: { creatorCode: string }) => {
        // The save screen has just sorted the code field (a website or referral code is
        // cleared) and calls this before React has re-rendered with it, so this closure
        // and the draft it holds still carry the code. Take the field from the outcome
        // and the rest from the latest draft, put both in state, and persist the result
        // in ONE awaited write before sign-in opens: a flow remounted by that sign-in
        // resumes with the code gone, never reading an already-captured code as a
        // creator offer that blocks the automatic save.
        const latest = draftRef.current;
        const draft = latest && outcome ? { ...latest, creatorCode: outcome.creatorCode } : latest;
        if (outcome) patch({ creatorCode: outcome.creatorCode });
        // Persist before opening external auth; a fast background/kill must not
        // outrun the debounced draft write.
        if (draft) await writePlanDraft({ ...draft, screen: 'save', autoSaveOnSignIn: true });
        patch({ autoSaveOnSignIn: true });
        pendingAutoSave.current = true;
        saveAttempted.current = false;
        // Drop the anonymous session the statement scan may have created —
        // signing up on top of it would attach the plan to the wrong identity.
        if (isAnonymous) {
            const { error } = await supabase.auth.signOut({ scope: 'local' });
            if (error) throw error;
        }
    }, [isAnonymous, patch]);

    /* ------------------------------------------------------------ rendering */

    // The first paint before the draft loads is already the flow's own navy, so the first screen does not change colour under the person.
    if (!draft || !result) return <View style={[p.screen, { backgroundColor: surface.flow }]} />;

    // botOnboarding: the bot and its line for each step; undefined keeps today's screens exactly.
    const shownBotName = cleanBotName(botName).trim() || DEFAULT_BOT.name;
    const hostFor = (line: BotLine, testID: string, size: 'small' | 'compact' = 'small') => (botOn
        ? <BotHost colour={botColour} name={shownBotName} line={line} testID={testID} size={size} />
        : undefined);
    const typedBalance = draft.balanceText.trim() ? parseMoneyInput(draft.balanceText, draft.currencyCode) : NaN;
    const hasTypedBalance = Number.isFinite(typedBalance) && typedBalance > 0;
    const botMoneyLine = moneyLine(
        hasTypedBalance ? formatMoney(typedBalance, draft.currencySymbol, draft.languageCode) : null,
        // Under two days of the Welcome example's spending: "tight".
        hasTypedBalance && typedBalance < welcomeExample(draft.currencyCode).amount * 2,
    );
    const botDateLine = dateLine(draft.dateAnswered === true ? Math.max(0, daysBetweenIso(today, draft.endDate)) : null);
    const botBillsLine = botBillsLineFor(draft.statement ? 'from_statement'
        : draft.billsAnswer === 'none' ? 'nothing_due'
            : (draft.bills ?? []).length > 0 ? 'listed' : 'empty');
    const botPerDay = vOutcome ? revealWeek(vOutcome)?.perDay ?? null : null;
    const botRevealLine = revealLine(botPerDay !== null ? formatMoney(botPerDay, draft.currencySymbol, draft.languageCode) : null);

    const ticks = result.paymentsInPeriod.map((payment) =>
        result.days > 0 ? Math.max(0, daysBetweenIso(today, payment.due)) / result.days : 0);

    const dueLabelFor = (payment: PlanPayment): string => {
        const when = formatDayMonth(payment.due, draft.languageCode);
        if (payment.due > draft.endDate) {
            return tf('{date} · after {end}, not counted', { '{date}': when, '{end}': endShort });
        }
        return tf('Due {date}', { '{date}': when });
    };

    const spends = draft.spends ?? [];
    screenNow.current = draft.screen;
    // Read by the step-tracking effect, which runs after this render.
    revealInfo.current = vOutcome ? {
        // vNext: closed-enum state only, never an amount.
        framing: vOutcome.kind === 'positive' || vOutcome.kind === 'thin' || vOutcome.kind === 'zero' ? 'estimate' : vOutcome.kind,
        has_rent: vOutcome.billsCounted > 0,
        has_overdraft: (vOutcome.balance ?? 0) < 0,
        has_spends: false,
        result: vOutcome.kind,
        bills_state: vOutcome.billsState ?? 'unanswered',
        has_reserve: vOutcome.reserve > 0,
    } : {
        framing: result.kind,
        has_rent: result.dueCounted > 0,
        has_overdraft: balance !== null && balance < 0,
        has_spends: spends.length > 0,
    };
    // The Questions flow's screens: never drawn for a swipe v3 or vNext draft.
    const questions = !swipeV3 && !vnext;
    const devPicker = __DEV__
        ? <DevFlowPicker current={vnext ? 'vnext' : swipe ? 'swipe' : 'questions'} onPick={(choice) => { void restartWithFlow(choice); }}
            onPreview={vnext ? () => setDevPreviewOpen(true) : undefined} />
        : undefined;

    const balanceLabel = balance === null ? NO_VALUE : formatMoney(balance, draft.currencySymbol);
    const dailyLabel = formatMoney(result.daily ?? null, draft.currencySymbol);

    // Under the reveal's rent-or-bills row: "For a truer number" (under "Add
    // rent or bills") / "After the £680 in payments you added." / "You said
    // nothing needs paying before 5 October." Never the same sentence for three
    // different situations.
    const billsLine = result.beforeBills
        ? t('For a truer number')
        : draft.paymentsMode === 'none'
            ? tf('You said nothing needs paying before {date}.', { '{date}': endShort })
            : tf('After the {amount} in payments you added.', {
                '{amount}': formatMoney(result.dueCounted, draft.currencySymbol),
            });

    const protectedLine = protectedAmount > 0
        ? tf('{amount} stays outside your plan.', { '{amount}': formatMoney(protectedAmount, draft.currencySymbol) })
        : null;

    // The reveal's lines around the daily number. D1 = A: the balance was typed
    // after today's spending, so what they spent is shown, never subtracted.
    const spent = spendSummary(spends, today, draft.currencyCode);
    const spentLabel = spent
        ? tf(spent.label === 'today' ? 'You spent {amount} today' : 'You spent {amount} since yesterday', {
            '{amount}': formatMoney(spent.total, draft.currencySymbol),
        })
        : null;
    const untilShort = tf('until {date}', { '{date}': formatWeekdayDayMonth(draft.endDate, draft.languageCode) });

    // Continue and "Nothing yet" both leave the spend step for the reveal. The
    // payments question is no longer asked on the way, so an unanswered one
    // means "later": the number says it is before rent and bills.
    const leaveSpend = (extra: Partial<PlanDraft>) => {
        abandonSpendScan();
        setSheet(null);
        patch({ ...extra, paymentsMode: draft.paymentsMode ?? 'later', screen: 'reveal' });
    };

    const dueRowLabel = result.beforeBills
        ? t('Not added yet')
        : result.dueCounted > 0
            ? formatNegativeMoney(result.dueInPeriod, draft.currencySymbol)
            : formatMoney(0, draft.currencySymbol);

    // Wide screens only (an unfolded foldable, an iPad): the card VFrame keeps beside each vNext step.
    const planSoFar = vnext && vOutcome ? (
        <PlanSoFar
            outcome={vOutcome}
            endDate={draft.endDate}
            dateAnswered={draft.dateAnswered === true}
            today={today}
            language={draft.languageCode}
            currencySymbol={draft.currencySymbol}
        />
    ) : null;

    return (
        <WideAsideContext.Provider value={planSoFar}>
            {vnext && vOutcome && draft.screen === 'welcome' ? (
                <VNextWelcome
                    localeLabel={`${draft.languageCode.toUpperCase()} · ${draft.currencySymbol}`}
                    onOpenLocale={() => setSheet('locale')}
                    onStart={() => patch({ screen: 'money' })}
                    onLogIn={() => void handleLogIn()}
                    devPicker={devPicker}
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    language={draft.languageCode}
                    signupAccessDays={signupAccessDays}
                    bot={botOn ? {
                        colour: botColour,
                        name: botName,
                        line: meetSaid,
                        onColour: (botColour, colourName) => { patch({ botColour }); setMeetSaid(meetLine({ kind: 'colour', colourName })); },
                        onName: (raw) => { const name = cleanBotName(raw); patch({ botName: name }); setMeetSaid(meetLine({ kind: 'name', name })); },
                        onShuffle: () => { const name = nextBotName(botName); patch({ botName: name }); setMeetSaid(meetLine({ kind: 'name', name })); },
                    } : undefined}
                />
            ) : null}
            {vnext && vOutcome && draft.screen === 'money' ? (
                <VNextMoney
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    language={draft.languageCode}
                    balanceText={draft.balanceText}
                    reserveText={draft.reserveText ?? ''}
                    onChangeBalance={(balanceText) => patch({ balanceText })}
                    onChangeReserve={(reserveText) => patch({ reserveText })}
                    onOpenLocale={() => setSheet('locale')}
                    onOpenAddUp={() => setSheet('addup')}
                    onBack={stepBack}
                    onNext={() => goTo('date')}
                    host={hostFor(botMoneyLine, 'vnext-money-bot', 'compact')}
                />
            ) : null}
            {vnext && vOutcome && draft.screen === 'date' ? (
                <VNextDate
                    today={today}
                    endDate={draft.endDate}
                    dateMode={draft.dateMode}
                    answered={draft.dateAnswered === true}
                    language={draft.languageCode}
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    balance={vOutcome.balance}
                    reserve={vOutcome.reserve}
                    onPick={(iso) => patch({ endDate: iso, dateMode: 'date', dateAnswered: true })}
                    onPlanPeriod={() => patch({ endDate: targetEndDate(today), dateMode: 'target', dateAnswered: true })}
                    onBack={stepBack}
                    onNext={() => goTo(botOn ? 'payments' : 'statement')}
                    host={hostFor(botDateLine, 'vnext-date-bot')}
                />
            ) : null}
            {vnext && vOutcome && draft.screen === 'statement' ? (
                <VNextStatementScreen
                    onUpload={() => void runScan()}
                    onLater={() => goTo('payments')}
                    message={scanBusyMessage || statementState === 'empty' || statementState === 'failed'
                        ? t('We couldn’t use that statement. You can add your bills yourself next.')
                        : null}
                    onBack={stepBack}
                />
            ) : null}
            {vnext && vOutcome && draft.screen === 'payments' ? (
                <VNextBillsScreen
                    today={today}
                    endDate={draft.endDate}
                    language={draft.languageCode}
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    bills={draft.bills ?? []}
                    billsAnswer={draft.billsAnswer ?? null}
                    outcome={vOutcome}
                    onChange={(bills, billsAnswer) => patch({ bills, billsAnswer })}
                    onNothingDue={() => patch({ billsAnswer: draft.billsAnswer === 'none' ? null : 'none' })}
                    onLater={() => patch({ billsAnswer: 'later', screen: 'reveal' })}
                    onPickDue={(id) => { setBillDueId(id); setSheet('billdue'); }}
                    onFindFromStatement={() => void runScan()}
                    statementMessage={scanBusyMessage ? t(scanBusyMessage)
                        : statementState === 'empty' ? t('We didn’t find regular payments in that statement. Add your bills above.')
                            : statementState === 'failed' ? t('We couldn’t read that file. Try another, or add your bills above.') : null}
                    statementAddedLine={draft.statement
                        ? tf('{count} regular payments added · {file}', { '{count}': String(draft.statement.addedCount), '{file}': draft.statement.fileName })
                        : null}
                    onBack={stepBack}
                    onNext={() => goTo('reveal')}
                    host={hostFor(botBillsLine, 'vnext-bills-bot')}
                    statementCardTitle={botOn ? tf('Let {name} find them from a bank statement', { '{name}': shownBotName }) : null}
                />
            ) : null}
            {vnext && vOutcome && draft.screen === 'reveal' ? (
                <VNextReveal
                    outcome={vOutcome}
                    today={today}
                    endDate={draft.endDate}
                    language={draft.languageCode}
                    currencySymbol={draft.currencySymbol}
                    play={revealEntry.current.play}
                    // Money left to split goes through the budget step first (owner, 27 Oct).
                    onSave={() => { if (vOutcome.kind !== 'missing') goTo(vnextHasBudgetStep(vOutcome) ? 'budget' : 'save'); }}
                    onEditMoney={() => goTo('money')}
                    onEditDate={() => goTo('date')}
                    onEditBills={() => goTo('payments')}
                    onHow={() => setSheet('how')}
                    onBack={stepBack}
                    host={hostFor(botRevealLine, 'vnext-reveal-bot')}
                />
            ) : null}
            {vnext && vOutcome && draft.screen === 'budget' && vnextHasBudgetStep(vOutcome) ? (
                <VNextBudgetScreen
                    left={vOutcome.left ?? 0}
                    endShort={endShort}
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    language={draft.languageCode}
                    initialAmounts={draft.categoryBudget}
                    onBack={stepBack}
                    onAccept={(amounts) => patch({ categoryBudget: amounts, screen: 'save' })}
                    host={hostFor(budgetLine(), 'vnext-budget-bot')}
                />
            ) : null}

            {swipeV3 && draft.screen === 'welcome' && <SwipeIntroScreen
                localeLabel={`${draft.languageCode.toUpperCase()} · ${draft.currencySymbol}`}
                onOpenLocale={() => setSheet('locale')} onLogIn={() => void handleLogIn()}
                onStart={() => patch({ screen: 'swipe' })} devPicker={devPicker} />}
            {swipeV3 && draft.screen === 'swipe' && <HabitCardsScreen
                card={HABIT_CARDS[Math.min(habitCount(draft.swipeAnswers), 5)]}
                index={Math.min(habitCount(draft.swipeAnswers), 5)}
                onBack={() => {
                    const n = habitCount(draft.swipeAnswers);
                    if (!n) { goTo('welcome'); return; }
                    const answers = { ...draft.swipeAnswers }; delete answers[HABIT_CARDS[n - 1].id];
                    patch({ swipeAnswers: answers });
                }}
                onAnswer={(yes, method = 'button') => {
                    const index = habitCount(draft.swipeAnswers);
                    const card = HABIT_CARDS[index];
                    if (!card) return;
                    Analytics.onboardingSwipeAnswered({ card: card.id, index, answer: yes ? 'yes' : 'no', method });
                    patch({ swipeAnswers: { ...draft.swipeAnswers, [card.id]: { yes } }, ...(index === 5 ? { screen: 'currency' as const } : {}) });
                }} />}
            {swipeV3 && draft.screen === 'currency' && <SwipeCurrencyScreen
                code={draft.currencyCode} symbol={draft.currencySymbol} onChoose={() => setSheet('locale')}
                onBack={() => { const answers = { ...draft.swipeAnswers }; delete answers[HABIT_CARDS[5].id]; patch({ swipeAnswers: answers, screen: 'swipe' }); }}
                onNext={() => patch({ currencyConfirmed: true, screen: 'money' })} />}
            {swipeV3 && draft.screen === 'money' && <SwipeBalanceScreen value={draft.balanceText} symbol={draft.currencySymbol} currencyCode={draft.currencyCode}
                onChange={balanceText => patch({ balanceText })} onBack={() => goTo('currency')} onNext={() => goTo('date')} />}
            {swipeV3 && draft.screen === 'date' && <SwipePaydayScreen draft={draft} today={today}
                onPick={endDate => patch({ endDate, dateMode: 'date' })} onBack={() => goTo('money')}
                onMake={() => patch({ swipeStartDate: today, paymentsMode: 'added', screen: 'reveal', swipeAnswers: draft.swipeAnswers })} />}
            {swipeV3 && draft.screen === 'reveal' && <SwipePlanScreen draft={draft} today={today} result={result}
                moneyCheck={auditOffer ? {
                    found: auditOffer.found.length,
                    added: draft.statement?.fileName === WEB_AUDIT_SOURCE_NAME ? draft.statement.addedCount : null,
                    onReview: () => openAuditReview(auditOffer),
                } : undefined}
                onTune={(id, amount) => patch({ swipeAnswers: { ...draft.swipeAnswers, [id]: { yes: true, amount } } })}
                onBack={() => goTo('date')} onSave={() => { if (!habitRows(draft, today).some(row => row.unit === null)) goTo('save'); }} />}

            {questions && draft.screen === 'welcome' ? (
                <WelcomeScreen
                    localeLabel={`${draft.languageCode.toUpperCase()} · ${draft.currencySymbol}`}
                    onOpenLocale={() => setSheet('locale')}
                    onStart={(goal) => patch({ goal, screen: 'money' })}
                    onLogIn={() => void handleLogIn()}
                    onTrySwipe={__DEV__ ? () => patch({ goal: 'last', variant: 'swipe', swipeVersion: 3, screen: 'welcome' }) : undefined}
                    devPicker={devPicker}
                />
            ) : null}

            {questions && draft.screen === 'money' ? (
                <MoneyTodayScreen
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    onOpenLocale={() => setSheet('locale')}
                    balanceText={draft.balanceText}
                    onChangeBalance={(raw) => patch({ balanceText: raw })}
                    balance={balance}
                    refused={continueRefused}
                    onOpenAddUp={() => setSheet('addup')}
                    onBack={() => goTo('welcome')}
                    onContinue={() => {
                        if (balance !== null) {
                            // The budget question is gone (D18). A legacy draft's
                            // custom budget that no longer parses would hold the
                            // number back as "missing", so it is dropped here.
                            if (budget === null) patch({ budgetText: undefined });
                            goTo('date');
                        } else setContinueRefused(true);
                    }}
                />
            ) : null}

            {questions && draft.screen === 'date' ? (
                <DateToReachScreen
                    picked={draft.dateMode === 'date'}
                    dateBig={formatWeekdayDayMonth(draft.endDate, draft.languageCode)}
                    dateSub={tf('in {days} days', { '{days}': String(daysBetweenIso(today, draft.endDate)) })}
                    onPickDate={() => setSheet('date')}
                    onNotSure={() => {
                        setSheet(null);
                        leaveDate({ dateMode: 'target', endDate: targetEndDate(today) });
                    }}
                    onBack={() => goTo('money')}
                    onContinue={() => { if (daysBetweenIso(todayIso(), draft.endDate) > 0) leaveDate(); else setSheet('date'); }}
                />
            ) : null}

            {!swipeV3 && draft.screen === 'swipe' && swipe && !swipeDone ? (
                <SwipeCardsScreen
                    card={SWIPE_CARDS[answeredCount(draft.swipeAnswers)]}
                    index={answeredCount(draft.swipeAnswers)}
                    total={SWIPE_CARD_COUNT}
                    currencySymbol={draft.currencySymbol}
                    showHint={draft.currencyCode === 'GBP'}
                    languageCode={draft.languageCode}
                    endDate={draft.endDate}
                    days={periodDays(today, draft.endDate)}
                    canUndo={answeredCount(draft.swipeAnswers) > 0}
                    holdOnYes={asksDate(SWIPE_CARDS[answeredCount(draft.swipeAnswers)])}
                    onAnswer={answerSwipe}
                    onUndo={() => patch(undoLastCard(draft))}
                    onBack={() => goTo('date')}
                />
            ) : null}

            {!vnext && draft.screen === 'extras' ? (
                <ExtrasScreen
                    currencySymbol={draft.currencySymbol}
                    languageCode={draft.languageCode}
                    endShort={endShort}
                    lines={extrasLines(draft)}
                    notes={statementNotes(draft, today)}
                    statementState={statementState}
                    busyMessage={scanBusyMessage}
                    dueLabelFor={dueLabelFor}
                    isOutsidePeriod={(payment) => payment.due > draft.endDate}
                    onUploadStatement={() => void runScan()}
                    onAddSomething={() => { setEditingPayment(null); setSheet('payment'); }}
                    onEditPayment={(payment) => { setEditingPayment(payment); setSheet('payment'); }}
                    // An estimate series is fixed in the same sheet, through its first payment.
                    onEditSeries={(rows) => { setEditingPayment(rows[0]); setSheet('payment'); }}
                    onRemovePayment={(payment) => patch(removePayment(draft, payment))}
                    onEditCard={openCardEditor}
                    onRemoveCard={(card) => patch(setCardAmount(draft, card, null))}
                    onContinue={() => patch({ paymentsMode: draft.payments.length ? 'added' : 'none', screen: 'reveal' })}
                    // Back takes the last card's answer back and shows that card again.
                    onBack={() => patch({ ...undoLastCard(draft), screen: 'swipe' })}
                />
            ) : null}

            {!vnext && draft.screen === 'spend' ? (
                <SpendTodayScreen
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    languageCode={draft.languageCode}
                    today={today}
                    spends={spends}
                    scanAvailable={!draft.spendScanUsed && !spendScanUnavailable}
                    busy={spendBusy}
                    message={spendMessage}
                    onScan={() => void runSpendScan()}
                    onTypeInstead={() => { abandonSpendScan(); setSheet('typespend'); }}
                    onRemoveSpend={(id) => patch({ spends: spends.filter((s) => s.id !== id) })}
                    onNothingYet={() => {
                        try { Analytics.onboardingSpendSkipped(); } catch { /* best-effort */ }
                        leaveSpend({ spends: [] });
                    }}
                    onContinue={() => leaveSpend({})}
                    onBack={() => { abandonSpendScan(); goTo('date'); }}
                />
            ) : null}

            {!vnext && draft.screen === 'payments' ? (
                <PaymentsScreen
                        buildBudget={draft.buildBudget}
                        currencySymbol={draft.currencySymbol}
                        payments={draft.payments}
                        endShort={endShort}
                        dueInPeriod={result.dueInPeriod}
                        ticks={ticks}
                        statementState={statementState}
                        statementDoneLine={draft.statement
                            ? (draft.statement.fileCount ?? 1) > 1
                                ? tf('{count} regular payments added from {files} statements', {
                                    '{count}': String(draft.statement.addedCount),
                                    '{files}': String(draft.statement.fileCount),
                                })
                                : tf('{count} regular payments added · {file}', {
                                    '{count}': String(draft.statement.addedCount),
                                    '{file}': draft.statement.fileName,
                                })
                            : ''}
                        dueLabelFor={dueLabelFor}
                        isOutsidePeriod={(payment) => payment.due > draft.endDate}
                        onUploadStatement={() => void runScan()}
                        onAddPayment={() => { setEditingPayment(null); setSheet('payment'); }}
                        onEditPayment={(payment) => { setEditingPayment(payment); setSheet('payment'); }}
                        onRemovePayment={(payment) => {
                            const removal = removePayment(draft, payment);
                            const payments = removal.payments ?? [];
                            // Never back to null: the reveal is already behind
                            // this screen, and it needs an answer to show.
                            patch({ ...removal, paymentsMode: payments.length ? 'added' : 'later' });
                        }}
                        onShowEstimate={() => {
                            if (!draft.payments.length) return;
                            patch({ paymentsMode: 'added', screen: draft.buildBudget ? 'budget' : 'reveal' });
                        }}
                        onNothingDue={() => patch({ paymentsMode: 'none', screen: draft.buildBudget ? 'budget' : 'reveal' })}
                        onAddLater={() => patch({ paymentsMode: 'later', screen: draft.buildBudget ? 'budget' : 'reveal' })}
                        busyMessage={scanBusyMessage}
                        onBack={() => {
                            // A detour from the reveal: Back returns there.
                            setSheet(null);
                            patch({ paymentsMode: draft.paymentsMode ?? 'later', screen: 'reveal' });
                        }}
                    />
            ) : null}

            {!vnext && draft.screen === 'budget' && result.kind === 'estimate' && balance !== null && budget !== null ? (
                <BuildBudgetScreen currencySymbol={draft.currencySymbol} currencyCode={draft.currencyCode} balance={balance} budget={budget}
                    bills={result.dueCounted} beforeBills={result.beforeBills} days={result.days} endShort={endShort}
                    initialAmounts={draft.categoryBudget} onBack={() => goTo('reveal')} onEditBills={() => goTo('payments')}
                    onAccept={(amounts) => patch({ categoryBudget: amounts,
                        budgetText: String((Math.round(result.dueCounted * 100) + Math.round(categoryBudgetTotal(amounts) * 100)) / 100),
                        screen: 'reveal' })} />
            ) : null}

            {questions && (draft.screen === 'reveal' || (draft.screen === 'budget' && result.kind !== 'estimate')) ? (
                <RevealScreen
                    result={result}
                    currencySymbol={draft.currencySymbol}
                    endShort={endShort}
                    untilShort={untilShort}
                    spentLabel={spentLabel}
                    billsLine={billsLine}
                    protectedLine={protectedLine}
                    ticks={ticks}
                    // A draft with a built budget (only drafts saved before D18
                    // have one) goes back to the builder to change it.
                    onBack={() => goTo(swipe ? 'extras' : draft.categoryBudget ? 'budget' : 'spend')}
                    onGoMoney={() => goTo('money')}
                    onGoPayments={() => goTo('payments')}
                    onOpenHow={() => setSheet('how')}
                    onSave={() => {
                        // savePlan refuses an unanswered payments question.
                        if (draft.paymentsMode === null) patch({ paymentsMode: 'later' });
                        goTo(draft.buildBudget && !draft.categoryBudget && result.kind === 'estimate' ? 'budget' : 'save');
                    }}
                    onEditAnswers={() => goTo('money')}
                    onMoneySupport={() => router.push('/student-support')}
                />
            ) : null}

            {vnext && draft.screen === 'save' ? <OfflineProbe onChange={setIsOnline} /> : null}
            {draft.screen === 'save' ? (
                <SavePlanScreen
                    signupAccessDays={vnext ? signupAccessDays : null}
                    dailyLabel={result.kind === 'shortfall' ? formatMoney(result.shortBy, draft.currencySymbol) : dailyLabel}
                    shortfall={result.kind === 'shortfall'}
                    beforeBills={result.beforeBills}
                    endShort={endShort}
                    signedIn={!!userId && !isAnonymous}
                    signedInEmail={session?.user.email ?? null}
                    awaitingConfirm={draft.signupAwaitingConfirm}
                    onAwaitingConfirmChange={(awaiting) => patch({ signupAwaitingConfirm: awaiting })}
                    saving={saving}
                    creatorOfferNeedsAction={creatorOfferBusy || (!!draft.creatorCode?.trim() && creatorOfferConfirmedFor !== userId)}
                    creatorOfferBlockedSave={creatorGateBlocked}
                    code={draft.creatorCode ?? ''}
                    onChangeCode={value => { patch({ creatorCode: value }); setCreatorOfferConfirmedFor(null); }}
                    preferredName={draft.preferredName ?? ''}
                    onChangePreferredName={value => patch({ preferredName: value })}
                    creatorOffer={<CreatorPromoCard
                        code={draft.creatorCode ?? ''}
                        onChangeCode={value => { patch({ creatorCode: value }); setCreatorOfferConfirmedFor(null); }}
                        userId={!isAnonymous ? userId : null}
                        disabled={saving}
                        onBusyChange={setCreatorOfferBusy}
                        onConfirmed={() => { setCreatorOfferConfirmedFor(userId); setCreatorGateBlocked(false); }}
                        onSkip={() => { patch({ creatorCode: '' }); setCreatorOfferConfirmedFor(null); setCreatorGateBlocked(false); }}
                    />}
                    saveFailed={saveFailed}
                    signupEmail={draft.signupEmail}
                    onSignupEmailChange={(value) => patch({ signupEmail: value })}
                    onRetrySave={() => { if (userId && !isAnonymous) void runSave(userId); }}
                    onSaveDirect={() => { if (userId && !isAnonymous) void runSave(userId); }}
                    onBeforeAuth={handleBeforeAuth}
                    onBack={() => goTo(vnext && vnextHasBudgetStep(vOutcome) ? 'budget' : 'reveal')}
                    onViewPlan={() => goTo('reveal')}
                    // Same path as every other Log in: a pushed login with a
                    // live un-onboarded session was bounced straight back here.
                    onLogIn={() => void handleLogIn()}
                    {...(vnext && vOutcome ? {
                        vnext: true,
                        title: 'Keep your plan.',
                        summary: <VNextSaveSummary outcome={vOutcome} endDate={draft.endDate} today={today} language={draft.languageCode} currencySymbol={draft.currencySymbol} />,
                        draftKept,
                        offline: !isOnline,
                        askName: false,
                    } : {})}
                />
            ) : null}

            {/* ------------------------------------------------------ sheets */}

            {/* Loaded only once opened: its fixtures pull in Home's reminder and
                notification modules, which the flow itself never needs. */}
            {__DEV__ && devPreviewOpen ? (() => {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const { DevVNextPreview } = require('./ui/DevVNextPreview') as typeof import('./ui/DevVNextPreview');
                return <DevVNextPreview visible onClose={() => setDevPreviewOpen(false)} />;
            })() : null}

            <LocaleSheet
                visible={sheet === 'locale'}
                onClose={() => setSheet(null)}
                currencyCode={draft.currencyCode}
                languageCode={draft.languageCode}
                onPickCurrency={(code, symbol) => {
                    // A chosen value earns one selection tick (vNext only: the other flows keep their feel).
                    if (vnext) hapticSelection();
                    patch({ currencyCode: code, currencySymbol: symbol });
                }}
                onPickLanguage={(code) => {
                    patch({ languageCode: code });
                    if (isSupportedLanguage(code)) void selectLanguage(code);
                }}
            />

            <AddUpSheet
                visible={sheet === 'addup'}
                onClose={() => setSheet(null)}
                currencySymbol={draft.currencySymbol}
                currencyCode={draft.currencyCode}
                onUseTotal={(total) => {
                    patch({ balanceText: String(total) });
                    setSheet(null);
                }}
            />

            <DateSheet
                visible={sheet === 'date'}
                onClose={() => setSheet(null)}
                today={today}
                endDate={draft.endDate}
                formatLongDate={formatLong}
                daysFromToday={(iso) => daysBetweenIso(today, iso)}
                onSave={(iso) => { patch({ endDate: iso, dateMode: 'date' }); setSheet(null); }}
            />

            <PaymentSheet
                visible={sheet === 'payment'}
                onClose={() => setSheet(null)}
                currencySymbol={draft.currencySymbol}
                currencyCode={draft.currencyCode}
                today={today}
                endDate={draft.endDate}
                endShort={endShort}
                editing={editingPayment}
                onSave={(entry: PaymentDraft) => {
                    const seriesCard = editingPayment ? swipeCardOfPayment(editingPayment) : undefined;
                    if (seriesCard) {
                        // A swipe estimate (or a line that had no amount): the chosen date is
                        // its first payment and the rest follow monthly to the end date.
                        patch({ ...editSeries(draft, seriesCard, entry, editingPayment ?? undefined), paymentsMode: 'added' });
                        setSheet(null);
                        return;
                    }
                    const payments = editingPayment
                        ? draft.payments.map((payment) => (payment.id === editingPayment.id
                            ? { ...payment, ...entry }
                            : payment))
                        : [
                            ...draft.payments,
                            { ...entry, id: `manual-${String(Date.now())}`, source: 'manual' as const },
                        ];
                    patch({
                        payments: payments.sort((a, b) => (a.due < b.due ? -1 : 1)),
                        paymentsMode: 'added',
                    });
                    setSheet(null);
                }}
            />

            <DateSheet
                visible={sheet === 'swipedate'}
                onClose={() => { setSheet(null); setDateCard(null); }}
                title="When is it next due?"
                saveLabel="Use this date"
                allowToday
                max={draft.endDate}
                today={today}
                endDate={draft.endDate}
                formatLongDate={formatLong}
                daysFromToday={(iso) => daysBetweenIso(today, iso)}
                onSave={(iso) => {
                    const card = dateCard;
                    setSheet(null);
                    setDateCard(null);
                    if (card) recordSwipe(card, true, iso);
                }}
            />

            <SwipeAmountSheet
                visible={sheet === 'swipeamount'}
                onClose={() => setSheet(null)}
                currencySymbol={draft.currencySymbol}
                currencyCode={draft.currencyCode}
                title={amountCard?.title ?? ''}
                initialAmount={amountCard ? draft.swipeAnswers?.[amountCard.id]?.amount ?? null : null}
                onSave={(amount) => {
                    if (amountCard) patch(setCardAmount(draft, amountCard, amount));
                    setSheet(null);
                }}
            />

            <ScanSheet
                visible={sheet === 'scan'}
                onClose={() => setSheet(null)}
                currencySymbol={draft.currencySymbol}
                phase={scanPhase}
                fileName={scanFileName}
                fileCount={scanFileCount}
                step={scanStep}
                result={scanResult}
                selectedIds={scanSelectedIds}
                onToggleRow={(id) => setScanSelectedIds((prev) => (prev.includes(id)
                    ? prev.filter((x) => x !== id)
                    : [...prev, id]))}
                useClosingBalance={useClosingBalance}
                onToggleClosingBalance={() => setUseClosingBalance((prev) => !prev)}
                currentBalanceLabel={balanceLabel}
                endDate={draft.endDate}
                formatDayMonth={(iso) => formatDayMonth(iso, draft.languageCode)}
                onAddSelected={addFoundPayments}
                sourceLine={scanFromWebAudit ? t('From your money check on stashai.co.uk') : null}
            />

            <SpendReviewSheet
                visible={sheet === 'spendscan'}
                phase={spendPhase}
                rows={spendRows}
                includedIds={spendIncluded}
                currencySymbol={draft.currencySymbol}
                languageCode={draft.languageCode}
                today={today}
                onToggleRow={(id) => setSpendIncluded((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id); else next.add(id);
                    return next;
                })}
                onAdd={addScannedSpends}
                onClose={() => {
                    setSheet(null);
                    patch({ pendingSpendRows: undefined });
                }}
            />

            <TypeSpendSheet
                visible={sheet === 'typespend'}
                onClose={() => setSheet(null)}
                currencySymbol={draft.currencySymbol}
                currencyCode={draft.currencyCode}
                onAdd={({ amount, category, label }) => {
                    patch({
                        spends: mergeSpends(spends, [typedSpend({ amount, category, label, today, currency: draft.currencyCode })], 'append'),
                    });
                    try { Analytics.onboardingSpendTyped(); } catch { /* best-effort */ }
                    setSpendMessage(null);
                    setSheet(null);
                }}
            />

            {vnext && vOutcome ? (
                <VNextHowSheet
                    visible={sheet === 'how'}
                    onClose={() => setSheet(null)}
                    outcome={vOutcome}
                    endDate={draft.endDate}
                    language={draft.languageCode}
                    currencySymbol={draft.currencySymbol}
                    onEditMoney={() => goTo('money')}
                    onEditDate={() => goTo('date')}
                    onEditBills={() => goTo('payments')}
                />
            ) : null}

            {vnext ? (
                <DateSheet
                    visible={sheet === 'billdue'}
                    onClose={() => { setSheet(null); setBillDueId(null); }}
                    title="When is it next due?"
                    saveLabel="Use this date"
                    allowToday
                    today={today}
                    endDate={(draft.bills ?? []).find((bill) => bill.id === billDueId)?.due ?? today}
                    formatLongDate={(iso) => formatPlanDate(iso, draft.languageCode, today)}
                    daysFromToday={(iso) => daysBetweenIso(today, iso)}
                    onSave={(iso) => {
                        const id = billDueId;
                        setSheet(null);
                        setBillDueId(null);
                        if (!id) return;
                        patch({
                            bills: (draft.bills ?? []).map((bill) => (bill.id === id ? { ...bill, due: iso, dueBasis: 'entered' as const } : bill)),
                            billsAnswer: 'listed',
                        });
                    }}
                />
            ) : null}

            <HowSheet
                visible={sheet === 'how' && !vnext}
                onClose={() => setSheet(null)}
                balanceLabel={formatMoney(budget, draft.currencySymbol)}
                keptAside={protectedAmount > 0}
                dueLabel={dueRowLabel}
                leftLabel={formatMoney(result.left, draft.currencySymbol)}
                daysLabel={tf(result.days === 1 ? '{count} day' : '{count} days', { '{count}': String(result.days) })}
                dailyLabel={dailyLabel}
                onEditMoney={() => goTo('money')}
                onEditPayments={() => goTo('payments')}
                onEditDate={() => goTo('date')}
            />
        </WideAsideContext.Provider>
    );
}

export default PlanOnboardingFlow;
