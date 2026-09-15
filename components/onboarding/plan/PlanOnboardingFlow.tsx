// components/onboarding/plan/PlanOnboardingFlow.tsx
//
// The whole student "weekly plan" onboarding: welcome → money → date →
// payments → reveal → save. One component owns the draft; the screens under
// ./screens are presentational and the sheets under ./sheets write nothing they
// were not handed a callback for.
//
// Three things this file is responsible for and nothing else is:
//
//  1. THE DRAFT. Loaded from device storage on mount, written back (debounced)
//     on every change, and cleared only once the server has confirmed the save.
//     A student can be interrupted by an email confirmation, an app kill or a
//     dead battery at any point and come back to their answers.
//
//  2. THE STATEMENT PATH. ensureScanSession → pickStatementFiles → scanStatements,
//     with every StatementScanError code mapped to a state the student can act
//     on rather than a generic failure. The review sheet is the only thing that
//     writes payments.
//
//  3. THE SAVE. Sign-in, email confirmation and the server save are three
//     separate steps. A session landing is what triggers savePlan — from a
//     social sign-in, an email confirmation deep link, or an already-signed-in
//     user pressing the button — and a save failure keeps the draft and shows
//     "Account created · plan not saved yet" with a retry.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { AppState, View } from 'react-native';
import { Analytics } from '../../../lib/analytics';
import { detectDefaultCurrency } from '../../../lib/regionDetector';
import {
    getActiveTranslationLanguage,
    setActiveTranslationLanguage,
} from '../../../lib/i18n/translationStore';
import { isSupportedLanguage } from '../../../constants/i18n/languages';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { openGlobalPaywall } from '../../../context/ProStatusContext';
import {
    addDaysIso,
    computePlan,
    daysBetweenIso,
    formatDayMonth,
    targetEndDate,
    todayIso,
} from '../../../lib/plan/planMath';
import {
    clearPlanDraft,
    emptyDraft,
    readPlanDraft,
    writePlanDraft,
} from '../../../lib/plan/planDraft';
import { moneyKeptAside, parsePlanBudget } from '../../../lib/plan/planBudget';
import { savePlan } from '../../../lib/plan/planPersist';
import {
    ensureScanSession,
    pickStatementFiles,
    scanStatements,
} from '../../../lib/plan/statementScan';
import {
    StatementScanError,
    type PlanDraft,
    type PlanPayment,
    type PlanScreen,
    type StatementScanResult,
} from './types';
import { DateToReachScreen } from './screens/DateToReachScreen';
import { BuildBudgetScreen } from './screens/BuildBudgetScreen';
import { categoryBudgetTotal } from '../../../lib/plan/planBudgetBuilder';
import { MoneyTodayScreen } from './screens/MoneyTodayScreen';
import { PaymentsScreen, type StatementPanelState } from './screens/PaymentsScreen';
import { RevealScreen } from './screens/RevealScreen';
import { SavePlanScreen } from './screens/SavePlanScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { AddUpSheet } from './sheets/AddUpSheet';
import { DateSheet } from './sheets/DateSheet';
import { HowSheet } from './sheets/HowSheet';
import { LocaleSheet } from './sheets/LocaleSheet';
import { PaymentSheet, type PaymentDraft } from './sheets/PaymentSheet';
import { ScanSheet } from './sheets/ScanSheet';
import { NO_VALUE, formatMoney, formatNegativeMoney, t, tf } from './ui/format';
import { planStyles as p } from './ui/planStyles';
import { CreatorPromoCard } from '../../CreatorPromoCard';

const DRAFT_WRITE_DEBOUNCE_MS = 400;

const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = [
    'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

type SheetName = 'locale' | 'addup' | 'date' | 'payment' | 'scan' | 'how' | null;

export interface PlanOnboardingFlowProps {
    /** Called once the plan is on the server and the draft has been cleared. */
    onComplete: () => void;
}

export function PlanOnboardingFlow({ onComplete }: PlanOnboardingFlowProps) {
    const router = useRouter();
    const { session } = useAuth();

    /* ------------------------------------------------------------- draft */

    const finished = useRef(false);
    const [draft, setDraft] = useState<PlanDraft | null>(null);
    const [today, setToday] = useState(() => todayIso());

    useEffect(() => {
        let alive = true;
        void (async () => {
            const stored = await readPlanDraft().catch(() => null);
            if (!alive) return;
            if (stored) {
                if (isSupportedLanguage(stored.languageCode)) setActiveTranslationLanguage(stored.languageCode);
                const expired = daysBetweenIso(todayIso(), stored.endDate) <= 0;
                setDraft(expired && !['welcome', 'money'].includes(stored.screen)
                    ? { ...stored, screen: 'date' } : stored);
                return;
            }
            // A fresh draft IS the start of the flow. Fired once (a resumed
            // draft has already counted) so the activation funnel has a top.
            try { Analytics.onboardingStarted(); } catch { /* best-effort */ }
            // Same device-locale detection the existing onboarding uses, so a
            // student who has seen either flow gets the same defaults.
            const currency = detectDefaultCurrency();
            setDraft(emptyDraft({
                currencyCode: currency.code,
                currencySymbol: currency.symbol,
                languageCode: getActiveTranslationLanguage(),
                today,
            }));
        })();
        return () => { alive = false; };
    // Hydrate once; foreground changes must not replace in-memory answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                const currentDay = todayIso();
                setToday(currentDay);
                setDraft(prev => prev && daysBetweenIso(currentDay, prev.endDate) <= 0 &&
                    !['welcome', 'money', 'date'].includes(prev.screen) ? { ...prev, screen: 'date' } : prev);
            }
        });
        return () => sub.remove();
    }, []);

    // Debounced persistence: every keystroke changes the draft, but the plan
    // only has to survive a crash, not every character.
    const writeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        if (!draft || finished.current) return;
        if (writeTimer.current) clearTimeout(writeTimer.current);
        if (draft.screen === 'save') {
            void writePlanDraft(draft);
            return;
        }
        writeTimer.current = setTimeout(() => {
            void writePlanDraft(draft).catch(() => { /* best-effort */ });
        }, DRAFT_WRITE_DEBOUNCE_MS);
        return () => { if (writeTimer.current) clearTimeout(writeTimer.current); };
    }, [draft]);

    const patch = useCallback((changes: Partial<PlanDraft>) => {
        setDraft((prev) => {
            if (!prev) return prev;
            const affectsBudget = (['balanceText', 'budgetText', 'endDate', 'payments', 'paymentsMode', 'currencyCode'] as const)
                .some(key => key in changes && changes[key] !== prev[key]);
            return { ...prev, ...(affectsBudget ? { categoryBudget: undefined } : {}), ...changes, updatedAt: new Date().toISOString() };
        });
    }, []);

    const goTo = useCallback((screen: PlanScreen) => {
        setSheet(null);
        patch({ screen });
        try {
            Analytics.onboardingStepViewed({ step: screen, index: 0, pre_auth: screen !== 'save' });
        } catch { /* best-effort */ }
    }, [patch]);

    /* ------------------------------------------------------------ ui state */

    const [sheet, setSheet] = useState<SheetName>(null);
    // Set when Continue is pressed on an incomplete money step. The screen
    // keeps its errors quiet until then, so an untouched field is never scolded.
    const [continueRefused, setContinueRefused] = useState(false);
    const [editingPayment, setEditingPayment] = useState<PlanPayment | null>(null);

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

    // Save
    const saveInFlight = useRef(false);
    const [saving, setSaving] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);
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
        const parsed = parseMoneyInput(draft.balanceText);
        return Number.isFinite(parsed) ? parsed : null;
    }, [draft]);

    const budget = draft ? parsePlanBudget(draft.budgetText, balance) : null;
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
                case 'pro_required':
                    // The first scan is free; later ones sit behind Pro.
                    openGlobalPaywall('scoreBreakdown');
                    break;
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
                    setScanBusyMessage(
                        "We couldn't check a statement just now. Add what you pay below, or try again in a minute.",
                    );
                    break;
            }
        }
    }, [draft, today]);

    const addFoundPayments = useCallback(() => {
        if (!draft || !scanResult) return;
        const selected = scanResult.found.filter((row) => scanSelectedIds.includes(row.id) && row.due);
        const added: PlanPayment[] = selected.map((row) => ({
            id: `stmt-${row.id}`,
            name: row.name,
            amount: row.amount,
            due: row.due as string,
            kind: row.kind,
            source: 'statement',
        }));
        // Replace, don't append: a second statement supersedes the first scan's
        // rows, while anything typed by hand is left alone.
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
    }, [draft, scanResult, scanSelectedIds, scanFileCount, useClosingBalance, patch]);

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
        try {
            await savePlan(userId, draft, { today: todayIso() });
            finished.current = true;
            if (writeTimer.current) clearTimeout(writeTimer.current);
            await clearPlanDraft().catch(() => { /* best-effort */ });
            try { Analytics.onboardingCompleted(); } catch { /* best-effort */ }
            onComplete();
        } catch {
            setSaveFailed(true);
        } finally {
            saveInFlight.current = false;
            setSaving(false);
        }
    }, [draft, goTo, onComplete, creatorOfferBusy, creatorOfferConfirmedFor]);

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
        // path saves automatically.
        if (!draft.signupAwaitingConfirm && !pendingAutoSave.current) return;
        void runSave(userId);
    }, [draft, userId, isAnonymous, runSave]);

    const handleBeforeAuth = useCallback(async () => {
        // Persist before opening external auth; a fast background/kill must not
        // outrun the debounced draft write.
        if (draft) await writePlanDraft({ ...draft, screen: 'save' });
        pendingAutoSave.current = true;
        saveAttempted.current = false;
        // Drop the anonymous session the statement scan may have created —
        // signing up on top of it would attach the plan to the wrong identity.
        if (isAnonymous) {
            const { error } = await supabase.auth.signOut({ scope: 'local' });
            if (error) throw error;
        }
    }, [isAnonymous, draft]);

    /* ------------------------------------------------------------ rendering */

    if (!draft || !result) return <View style={p.screen} />;

    const ticks = result.paymentsInPeriod.map((payment) =>
        result.days > 0 ? Math.max(0, daysBetweenIso(today, payment.due)) / result.days : 0);

    const dueLabelFor = (payment: PlanPayment): string => {
        const when = formatDayMonth(payment.due, draft.languageCode);
        if (payment.due > draft.endDate) {
            return tf('{date} · after {end}, not counted', { '{date}': when, '{end}': endShort });
        }
        return tf('Due {date}', { '{date}': when });
    };

    const balanceLabel = balance === null ? NO_VALUE : formatMoney(balance, draft.currencySymbol);
    const weeklyLabel = formatMoney(result.weekly, draft.currencySymbol);
    // Whole weeks read as weeks, anything else as days — translated here, not in the maths.
    const period =
        result.days > 0 && result.days % 7 === 0
            ? tf(result.days === 7 ? '{count} week' : '{count} weeks', { '{count}': String(result.days / 7) })
            : tf(result.days === 1 ? '{count} day' : '{count} days', { '{count}': String(result.days) });

    // "After the £680 in payments you added." / "You said nothing needs paying
    // before 5 October." / "Before any rent or bills — add them for a truer
    // number." Never the same sentence for three different situations.
    const billsSupportLine = result.beforeBills
        ? t('Before any rent or bills — add them for a truer number.')
        : draft.paymentsMode === 'none'
            ? tf('You said nothing needs paying before {date}.', { '{date}': endShort })
            : tf('After the {amount} in payments you added.', {
                '{amount}': formatMoney(result.dueCounted, draft.currencySymbol),
            });

    const supportLine = protectedAmount > 0
        ? `${billsSupportLine} ${tf('{amount} stays outside your plan.', { '{amount}': formatMoney(protectedAmount, draft.currencySymbol) })}`
        : billsSupportLine;

    const untilLabel = draft.dateMode === 'target'
        ? tf('For the next {period} · a target you chose', { '{period}': period })
        : tf('Until {date} · {period}', { '{date}': endShort, '{period}': period });

    const dueRowLabel = result.beforeBills
        ? t('Not added yet')
        : result.dueCounted > 0
            ? formatNegativeMoney(result.dueInPeriod, draft.currencySymbol)
            : formatMoney(0, draft.currencySymbol);

    return (
        <>
            {draft.screen === 'welcome' ? (
                <WelcomeScreen
                    localeLabel={`${draft.languageCode.toUpperCase()} · ${draft.currencySymbol}`}
                    onOpenLocale={() => setSheet('locale')}
                    onStart={(goal) => patch({ goal, screen: 'money', ...(goal === 'aside' && !draft.buildBudget && draft.budgetText === undefined ? { budgetText: '' } : {}) })}
                    onLogIn={() => void handleLogIn()}
                />
            ) : null}

            {draft.screen === 'money' ? (
                <MoneyTodayScreen
                    currencySymbol={draft.currencySymbol}
                    currencyCode={draft.currencyCode}
                    onOpenLocale={() => setSheet('locale')}
                    goal={draft.goal}
                    budgetText={draft.budgetText}
                    budget={budget}
                    buildBudget={draft.buildBudget === true}
                    onChooseBuilder={() => patch({ buildBudget: true, budgetText: undefined, categoryBudget: undefined })}
                    onChangeBudget={(raw) => patch({ budgetText: raw, buildBudget: false, categoryBudget: undefined })}
                    balanceText={draft.balanceText}
                    onChangeBalance={(raw) => patch({ balanceText: raw })}
                    balance={balance}
                    refused={continueRefused}
                    onOpenAddUp={() => setSheet('addup')}
                    onBack={() => goTo('welcome')}
                    onContinue={() => { if (balance !== null && budget !== null) goTo('date'); else setContinueRefused(true); }}
                />
            ) : null}

            {draft.screen === 'date' ? (
                <DateToReachScreen
                    currencySymbol={draft.currencySymbol}
                    balance={budget}
                    days={result.days}
                    onChangeWeeks={(weeks) => patch({ endDate: addDaysIso(today, Math.round(weeks) * 7), dateMode: 'target' })}
                    dateKicker={draft.dateMode === 'target'
                        ? t('Planning period')
                        : t('Money needs to last until')}
                    dateBig={draft.dateMode === 'target'
                        ? period
                        : `${endShort} ${draft.endDate.slice(0, 4)}`}
                    dateSub={draft.dateMode === 'target'
                        ? tf('A target you chose · ends {date}', { '{date}': endShort })
                        : tf('{weekday} · in {days} days', {
                            '{weekday}': weekdayOf(draft.endDate),
                            '{days}': String(daysBetweenIso(today, draft.endDate)),
                        })}
                    endShort={endShort}
                    onOpenDateSheet={() => setSheet('date')}
                    onNotSure={() => patch({
                        dateMode: 'target',
                        endDate: targetEndDate(today),
                    })}
                    onBack={() => goTo('money')}
                    onContinue={() => { if (daysBetweenIso(todayIso(), draft.endDate) > 0) goTo('payments'); else setSheet('date'); }}
                />
            ) : null}

            {draft.screen === 'payments' ? (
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
                            const payments = draft.payments.filter((x) => x.id !== payment.id);
                            patch({ payments, paymentsMode: payments.length ? 'added' : null });
                        }}
                        onShowEstimate={() => {
                            if (!draft.payments.length) return;
                            patch({ paymentsMode: 'added', screen: draft.buildBudget ? 'budget' : 'reveal' });
                        }}
                        onNothingDue={() => patch({ paymentsMode: 'none', screen: draft.buildBudget ? 'budget' : 'reveal' })}
                        onAddLater={() => patch({ paymentsMode: 'later', screen: draft.buildBudget ? 'budget' : 'reveal' })}
                        busyMessage={scanBusyMessage}
                        onBack={() => goTo('date')}
                    />
            ) : null}

            {draft.screen === 'budget' && result.kind === 'estimate' && balance !== null && budget !== null ? (
                <BuildBudgetScreen currencySymbol={draft.currencySymbol} balance={balance} budget={budget}
                    bills={result.dueCounted} beforeBills={result.beforeBills} days={result.days} endShort={endShort}
                    initialAmounts={draft.categoryBudget} onBack={() => goTo('payments')} onEditBills={() => goTo('payments')}
                    onAccept={(amounts) => patch({ categoryBudget: amounts,
                        budgetText: String((Math.round(result.dueCounted * 100) + Math.round(categoryBudgetTotal(amounts) * 100)) / 100),
                        screen: 'reveal' })} />
            ) : null}

            {draft.screen === 'reveal' || (draft.screen === 'budget' && result.kind !== 'estimate') ? (
                <RevealScreen
                    result={result}
                    currencySymbol={draft.currencySymbol}
                    endShort={endShort}
                    untilLabel={untilLabel}
                    supportLine={supportLine}
                    periodLabel={period}
                    ticks={ticks}
                    onBack={() => goTo(draft.categoryBudget ? 'budget' : 'payments')}
                    onGoMoney={() => goTo('money')}
                    onGoPayments={() => goTo('payments')}
                    onOpenHow={() => setSheet('how')}
                    categoryBudget={draft.categoryBudget}
                    onEditCategoryBudget={() => goTo('budget')}
                    onSave={() => goTo(draft.buildBudget && !draft.categoryBudget && result.kind === 'estimate' ? 'budget' : 'save')}
                    onEditAnswers={() => goTo('money')}
                    onMoneySupport={() => router.push('/student-support')}
                />
            ) : null}

            {draft.screen === 'save' ? (
                <SavePlanScreen
                    weeklyLabel={result.kind === 'shortfall' ? formatMoney(result.shortBy, draft.currencySymbol) : weeklyLabel}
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
                    onBack={() => goTo('reveal')}
                    onViewPlan={() => goTo('reveal')}
                    onLogIn={() => router.push('/(auth)/login')}
                />
            ) : null}

            {/* ------------------------------------------------------ sheets */}

            <LocaleSheet
                visible={sheet === 'locale'}
                onClose={() => setSheet(null)}
                currencyCode={draft.currencyCode}
                languageCode={draft.languageCode}
                onPickCurrency={(code, symbol) => patch({ currencyCode: code, currencySymbol: symbol })}
                onPickLanguage={(code) => {
                    patch({ languageCode: code });
                    if (isSupportedLanguage(code)) setActiveTranslationLanguage(code);
                }}
            />

            <AddUpSheet
                visible={sheet === 'addup'}
                onClose={() => setSheet(null)}
                currencySymbol={draft.currencySymbol}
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
                today={today}
                endDate={draft.endDate}
                endShort={endShort}
                editing={editingPayment}
                onSave={(entry: PaymentDraft) => {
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
            />

            <HowSheet
                visible={sheet === 'how'}
                onClose={() => setSheet(null)}
                balanceLabel={formatMoney(budget, draft.currencySymbol)}
                dueLabel={dueRowLabel}
                leftLabel={formatMoney(result.left, draft.currencySymbol)}
                weeksLabel={Number.isInteger(result.weeks)
                    ? period
                    : tf('{days} days ÷ 7', { '{days}': String(result.days) })}
                weeklyLabel={weeklyLabel}
                onEditMoney={() => goTo('money')}
                onEditPayments={() => goTo('payments')}
                onEditDate={() => goTo('date')}
            />
        </>
    );
}

/** "Monday" for an ISO calendar date, translated. */
function weekdayOf(iso: string): string {
    const [year, month, day] = iso.split('-').map(Number);
    return t(WEEKDAYS[new Date(year, month - 1, day).getDay()]);
}

export default PlanOnboardingFlow;
