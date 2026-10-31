import { Sparkles, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View, type TextInput as RNTextInput } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { Disclosure } from './ui/Disclosure';
import { CATEGORIES } from '../constants/Categories';
import { currencyMinorUnitFactor, formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { noteReturnAction } from '../lib/access/accessNotes';
import { useNetwork } from '../context/NetworkContext';
import { supabase } from '../lib/supabase';
import { bucketForCategory, BUILD_FROM_SPENDING_NOTES, fillBuildNote, type Bucket, type NotePart } from '../lib/spendingAudit';
import { canonicalizeBudgetCategory, canonicalizeTransactionCategory, isCanonicalBudgetCategory, isSavingsCategory, splitBudgetBySpendable } from '../lib/budgetCategories';
import { getWeekWindow, weeklyFromMonthly, WEEKS_PER_MONTH } from '../lib/budgetPeriod';
import { loadBudgetBuildInputs, loadPersonalGoals, personalGoalsMonthlyNeed } from '../lib/budgetInputs';
import {
    BUDGET_PLAN_NOTES,
    planBudgetFromSpending,
    planCheckChanges,
    planCheckState,
    type BudgetPlan,
    type PlanCheckChange,
    type PlanCheckState,
} from '../lib/budgetPlan';
import { isUnresolvedCommitmentError } from '../lib/commitmentInventory';
import { getExchangeRate } from '../lib/exchangeRates';
import { fillReasonPart, type GoalLite } from '../lib/budgetRestructure';
import { buildRebalanceFromFreshData, rebalanceCheckChanges, type RebalanceCheckChange, type RebalanceCheckState } from '../lib/rebalanceProposal';
import { convertMajorDebt } from '../lib/splitBillConversion';
import { isCountableSpend, isForeignLinkedTxn } from '../lib/transactionFilters';
import {
    applySuggestion,
    BUDGET_AMOUNT_ERROR,
    budgetChange,
    draftsToLimits,
    limitsToDrafts,
    sanitizeDraftInput,
    saveBudgetLimits,
    suggestionLines,
    type BudgetDrafts,
    type BudgetSaveClient,
} from '../lib/budgetDraft';
import { translateUiString } from '../lib/i18n/translationStore';
import { useTranslation } from '../context/LanguageContext';

interface EditBudgetModalProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    currencyCode: string;
    onUpdateBudget: (newBudget: number) => Promise<boolean>;
    /** Phase 3 restructure: seed the form with PROPOSED limits (canonical) for
     *  the user to review + approve. The saved limits are still loaded, so each
     *  changed row shows what it was and the user can go back to them. */
    proposedCategoryLimits?: Record<string, number>;
    /** One-line "why" banner shown above the categories when proposing. */
    proposalRationale?: string;
    /** What the proposal was built from and concluded (BudgetRebalanceCard):
     *  while it is in the form, Save builds it again from fresh data first. */
    proposalCheck?: RebalanceCheckState;
    /** Called after a successful save so the dashboard can refetch the new
     *  category budgets (otherwise the saved limits look like they "didn't apply"). */
    onSaved?: () => void;
    goals?: (GoalLite & { is_shared?: boolean; currency_code?: string | null })[];
    /** Open scrolled to this canonical category with its field focused (the
     *  dashboard chip the user tapped). */
    initialCategory?: string | null;
}

// Design palette (Claude Design — "Stash AI budget editor sheet").
const C = {
    sheet: '#1F2937',
    panel: '#111827',
    well: '#0F1116',
    hairline: '#1F2937',
    stroke: '#374151',
    text: '#F9FAFB',
    muted: '#9CA3AF',
    dim: '#8B929E',
    emerald: '#10B981',
    emeraldLight: '#34D399',
    mint: '#A7F3D0',
    amber: '#F59E0B',
    amberLight: '#FBBF24',
} as const;

// The editor groups the ten canonical categories the same way the spending
// audit buckets them (lib/spendingAudit), so "ESSENTIALS" here always means the
// same set of categories as "needs" does in the generated budget.
const GROUPS: { bucket: Bucket; label: string }[] = [
    { bucket: 'needs', label: 'ESSENTIALS' },
    { bucket: 'wants', label: 'LIFESTYLE' },
    { bucket: 'savings', label: 'SAVINGS' },
];

const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);

/** Translate an English template, then fill its {tokens} (amounts never match a key). */
function tr(template: string, tokens: Record<string, string> = {}): string {
    return Object.entries(tokens).reduce((text, [token, value]) => text.split(token).join(value), translateUiString(template));
}

type LoadState = 'loading' | 'error' | 'ready';
type SaveProblem = 'failed' | 'partial' | null;
interface SpendContext {
    /** This Monday–Sunday week, same rules as the dashboard's Weekly Budgets card. */
    week: Record<string, number>;
    /** Last complete calendar month, same rules as Build from spending. */
    lastMonth: Record<string, number>;
}
interface Suggestion {
    limits: Record<string, number>;
    plan: BudgetPlan;
    /** When it was built and from which saved plan/income, so a stale one is rebuilt before use. */
    builtAt: number;
    basis: string;
    /** The form the plan started from: a check at save rebuilds from the same start. */
    startingBudgets: Record<string, number>;
    /** What its checks concluded (income, bills, balance, before payday). */
    check: PlanCheckState;
}
/**
 * A suggestion that went into the form, kept until it is saved (code review
 * 2026-10-31, finding 4). Bills, balances, income or goals can change while the
 * editor is open, so Save builds the plan again from fresh data first, and any
 * line still holding the suggested amount is compared with the new one.
 */
interface PlanInForm {
    /** Every category's suggested limit. */
    limits: Record<string, number>;
    /** What it changed. */
    changed: string[];
    /** The amount it put in each changed line, or that a review left there
     *  (Use updated limits, Keep). While one of them is still in its line the
     *  plan is in the form and EVERY Save checks it against fresh data; typed
     *  over, the line is the user's own. */
    inForm: Record<string, number>;
}
interface AppliedSuggestion extends PlanInForm {
    kind: 'suggestion';
    startingBudgets: Record<string, number>;
    /** What its checks concluded when it was shown, or when the user accepted
     *  a review of them: Save compares a fresh plan's checks with this, not only
     *  its limits (re-review R2). Accepting records the financial state the user
     *  saw, never a time: the same warning is not asked again, and any change
     *  after it (income, goals, bills, balance) is (re-review 36dbc074, S1). */
    check: PlanCheckState;
}
/**
 * A dashboard Rebalance proposal the editor opened with (proposedCategoryLimits).
 * It is as old as the card's last refresh, which can be days for a dashboard
 * left open, so it is checked at Save like a suggestion: the same proposal is
 * built again from fresh data (lib/rebalanceProposal) and compared with what
 * it said, or what the user last accepted.
 */
interface AppliedProposal extends PlanInForm {
    kind: 'rebalance';
    check: RebalanceCheckState;
}
type AppliedPlan = AppliedSuggestion | AppliedProposal;
/** Save's check of an applied suggestion or proposal. */
type SaveCheck =
    | { kind: 'checking' }
    /** Could not rebuild: the form stays, Save tries again or saves without it. */
    | { kind: 'failed' }
    /** The rebuilt plan differs, or its checks say something new: shown, nothing
     *  saved until the user picks. `refreshed` is what accepting it records. */
    | { kind: 'review'; lines: { category: string; from: number; to: number }[]; notices: string[]; refreshed: AppliedPlan };
/** Advice that ISN'T a suggestion (no history, over income, failed), plus what to check. */
interface SuggestNote {
    parts: NotePart[];
    checks: NotePart[];
    /** Over income: the essentials and bills that make up the gap. */
    essentials: { category: string; amount: number }[];
    /** A bill before payday that the money now does not cover (never a "fits" claim here). */
    windowNote: NotePart | null;
}
/** A suggestion older than this is rebuilt before it fills the form. */
const SUGGESTION_TTL_MS = 10 * 60 * 1000;

/** Lines keyed by their own text (a repeat gets #2, #3…), so a list that
 *  changes shape never hands one line's view to another. */
function keyedLines(texts: readonly string[]): { key: string; text: string }[] {
    const seen = new Map<string, number>();
    return texts.map((text) => {
        const n = (seen.get(text) ?? 0) + 1;
        seen.set(text, n);
        return { key: n === 1 ? text : `${text}#${n}`, text };
    });
}

/** '2026-11-06' → '6 Nov' in the reader's language. */
function shortDate(isoDay: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDay);
    if (!m) return isoDay;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    try {
        return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    } catch {
        return isoDay;
    }
}

export function EditBudgetModal({ visible, onClose, currencySymbol, currencyCode, onUpdateBudget, proposedCategoryLimits, proposalRationale, proposalCheck, onSaved, goals = [], initialCategory }: EditBudgetModalProps) {
    const { user } = useAuth();
    const { isOnline } = useNetwork();
    // Mode-aware copy: a no-paycheck user sees "How far does your money need to
    // stretch?" instead of "Edit Monthly Budget".
    const { tm } = useTranslation();

    const [loadState, setLoadState] = useState<LoadState>('loading');
    // What is saved now (legacy rows folded in). The yardstick for "changed",
    // "Was £…" and the total's delta.
    const [savedLimits, setSavedLimits] = useState<Record<string, number>>({});
    // What the user has typed, as text per category (see lib/budgetDraft).
    const [drafts, setDrafts] = useState<BudgetDrafts>({});
    // Legacy freeform rows (pre-canonicalizer AI budgets, e.g. "Rent/Mortgage")
    // found on load. Their values are folded into the canonical inputs above;
    // saving deletes the freeform rows so the account self-heals.
    const [legacyCategoryNames, setLegacyCategoryNames] = useState<string[]>([]);
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [proposalNote, setProposalNote] = useState<string | null>(null);

    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const [saveProblem, setSaveProblem] = useState<SaveProblem>(null);

    // Field errors show once the user leaves the field or tries to save, never
    // mid-keystroke ("12." is a valid moment while typing "12.50").
    const [blurred, setBlurred] = useState<Record<string, boolean>>({});
    const [showAllErrors, setShowAllErrors] = useState(false);
    const [focusedCategory, setFocusedCategory] = useState<string | null>(null);
    const [keyboardVisible, setKeyboardVisible] = useState(false);

    const [spend, setSpend] = useState<SpendContext | null>(null);

    const [suggestOpen, setSuggestOpen] = useState(false);
    const [building, setBuilding] = useState(false);
    const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
    // Advice that ISN'T a suggestion (not enough history, over income, failed).
    const [suggestNote, setSuggestNote] = useState<SuggestNote | null>(null);
    const [suggestionApplied, setSuggestionApplied] = useState(false);
    const [workedOutOpen, setWorkedOutOpen] = useState(false);
    // Read only when saving, never rendered: a ref.
    const appliedRef = useRef<AppliedPlan | null>(null);
    const [saveCheck, setSaveCheck] = useState<SaveCheck | null>(null);
    // Bumped by every build and by Cancel: a result for an older request is dropped.
    const suggestRequestRef = useRef(0);

    // Bumped on every open and close. Any async result that comes back for an
    // older session (a slow load, a late suggestion) is dropped instead of
    // overwriting the form the user is looking at now.
    const sessionRef = useRef(0);
    const scrollRef = useRef<ScrollView>(null);
    const contentRef = useRef<View>(null);
    const rowRefs = useRef<Record<string, View | null>>({});
    const inputRefs = useRef<Record<string, RNTextInput | null>>({});

    const money = useCallback((amount: number) => formatMoney(amount, currencyCode as CurrencyCode), [currencyCode]);

    // ── Load ─────────────────────────────────────────────────────────────────
    const loadCategoryBudgets = useCallback(async () => {
        const session = sessionRef.current;
        setLoadState('loading');
        if (!user) {
            setLoadState('error');
            return;
        }
        try {
            const [{ data, error }, { data: profile }] = await Promise.all([
                supabase
                    .from('category_budgets')
                    .select('category_name, monthly_limit')
                    .eq('user_id', user.id),
                supabase
                    .from('profiles')
                    .select('monthly_income')
                    .eq('id', user.id)
                    .maybeSingle(),
            ]);
            if (session !== sessionRef.current) return;
            // A failed read must never look like an empty budget: saving a form
            // of zeros would wipe every limit the user has.
            if (error) throw error;

            setMonthlyIncome(Math.max(0, Number(profile?.monthly_income) || 0));

            // Fold every row onto its canonical category. Legacy freeform rows
            // (old AI budgets like "Dining Out & Takeaways") would otherwise be
            // invisible here — not rendered, yet silently re-saved and counted
            // in the total. Folding makes them visible/editable; they're pruned
            // on save.
            const saved: Record<string, number> = {};
            CATEGORY_NAMES.forEach((name) => { saved[name] = 0; });
            const legacy: string[] = [];
            (data ?? []).forEach((item: { category_name: string; monthly_limit: number | string | null }) => {
                const canon = canonicalizeBudgetCategory(item.category_name);
                saved[canon] = (saved[canon] || 0) + (Number(item.monthly_limit) || 0);
                if (!isCanonicalBudgetCategory(item.category_name)) legacy.push(item.category_name);
            });

            // Phase 3: opened with a restructure proposal → the form starts at
            // the PROPOSED limits (a category it leaves out is 0, as before).
            // Nothing is written until they tap Save budget.
            let start = saved;
            if (proposedCategoryLimits) {
                start = {};
                CATEGORY_NAMES.forEach((name) => { start[name] = 0; });
                Object.entries(proposedCategoryLimits).forEach(([cat, amt]) => {
                    if (isCanonicalBudgetCategory(cat)) start[cat] = Math.max(0, Math.round(Number(amt) || 0));
                });
            }

            // The proposal stays with the form until it is saved (see AppliedProposal).
            if (proposedCategoryLimits && proposalCheck) {
                const half = 0.5 / currencyMinorUnitFactor(currencyCode);
                const changed = CATEGORY_NAMES.filter((name) => Math.abs((start[name] ?? 0) - (saved[name] ?? 0)) >= half);
                appliedRef.current = {
                    kind: 'rebalance',
                    limits: start,
                    changed,
                    inForm: Object.fromEntries(changed.map((name) => [name, start[name] ?? 0])),
                    check: proposalCheck,
                };
            }

            setSavedLimits(saved);
            setLegacyCategoryNames(legacy);
            setDrafts(limitsToDrafts(start, CATEGORY_NAMES, currencyCode));
            setProposalNote(proposedCategoryLimits ? (proposalRationale ?? '') : null);
            setLoadState('ready');
        } catch (e) {
            if (session !== sessionRef.current) return;
            console.warn('[EditBudget] load failed', e);
            setLoadState('error');
        }
    }, [user, proposedCategoryLimits, proposalRationale, proposalCheck, currencyCode]);

    // This week's and last month's spend per canonical category: the
    // consequences shown under each field. Best-effort: a failure only hides
    // those lines, it never blocks editing. One paged read from the start of
    // last month covers both (a week starts at most 6 days back).
    const loadSpend = useCallback(async () => {
        const session = sessionRef.current;
        setSpend(null);
        if (!user) return;
        try {
            const now = new Date();
            const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const week = getWeekWindow(now, 1);
            const pageSize = 1000;
            const weekTotals: Record<string, number> = {};
            const monthTotals: Record<string, number> = {};

            for (let from = 0; ; from += pageSize) {
                const { data, error } = await supabase
                    .from('transactions')
                    .select('id, amount, category, merchant, description, created_at, bank_account_id, is_verified, currency_code, type, exclude_from_budget')
                    .eq('user_id', user.id)
                    .gte('created_at', lastMonthStart.toISOString())
                    .lte('created_at', now.toISOString())
                    .order('created_at', { ascending: true })
                    .order('id', { ascending: true })
                    .range(from, from + pageSize - 1);
                if (error) throw error;

                (data ?? []).forEach((t: any) => {
                    if (isForeignLinkedTxn(t, currencyCode)) return;
                    if (!isCountableSpend(t)) return;
                    const category = canonicalizeTransactionCategory(t.category || 'Other');
                    const amount = Math.abs(Number(t.amount) || 0);
                    const at = new Date(t.created_at);
                    // The dashboard's week rules, so the editor and the card agree.
                    if (at >= week.start && at < week.end) weekTotals[category] = (weekTotals[category] ?? 0) + amount;
                    // Last month also skips unreviewed linked categories, as the
                    // budget builder does: they shouldn't set expectations.
                    if (at >= lastMonthStart && at < monthStart && !(t.bank_account_id && t.is_verified === false)) {
                        monthTotals[category] = (monthTotals[category] ?? 0) + amount;
                    }
                });

                if (!data || data.length < pageSize) break;
            }
            if (session !== sessionRef.current) return;
            setSpend({ week: weekTotals, lastMonth: monthTotals });
        } catch (e) {
            console.warn('[EditBudget] spend lookup failed', e);
        }
    }, [user, currencyCode]);

    useEffect(() => {
        sessionRef.current += 1;
        if (visible) {
            setSaveProblem(null);
            setBlurred({});
            setShowAllErrors(false);
            setSuggestOpen(false);
            setSuggestion(null);
            setSuggestNote(null);
            setSuggestionApplied(false);
            setWorkedOutOpen(false);
            setBuilding(false);
            appliedRef.current = null;
            setSaveCheck(null);
            loadCategoryBudgets();
            loadSpend();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Footer padding only: the footer itself is always on screen, the keyboard
    // avoider lifts it above the keyboard.
    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
        const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
        return () => { show.remove(); hide.remove(); };
    }, []);

    const focusCategory = useCallback((name: string) => {
        const row = rowRefs.current[name];
        const content = contentRef.current;
        if (row && content) {
            row.measureLayout(
                content,
                (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true }),
                () => {},
            );
        }
        inputRefs.current[name]?.focus();
    }, []);

    // Opened from a dashboard chip: land on that category, cursor in its field.
    useEffect(() => {
        if (!visible || loadState !== 'ready' || !initialCategory) return;
        const canon = canonicalizeBudgetCategory(initialCategory);
        if (!CATEGORY_NAMES.includes(canon)) return;
        // After the sheet's slide-in, or the scroll and keyboard fight it.
        const timer = setTimeout(() => focusCategory(canon), 450);
        return () => clearTimeout(timer);
    }, [visible, loadState, initialCategory, focusCategory]);

    // ── Derived ──────────────────────────────────────────────────────────────
    const { limits: draftLimits, invalid } = useMemo(() => draftsToLimits(drafts, currencyCode), [drafts, currencyCode]);
    // The form as it is when a suggestion lands: anything typed while it loaded
    // is what the plan's reasons compare against.
    const draftLimitsRef = useRef(draftLimits);
    useEffect(() => { draftLimitsRef.current = draftLimits; }, [draftLimits]);
    const change = useMemo(() => budgetChange(savedLimits, draftLimits), [savedLimits, draftLimits]);
    const dirty = loadState === 'ready' && change.changed.length > 0;
    const { spendable: spendableBudget, savings: savingsBudget, total: totalBudget } = splitBudgetBySpendable(draftLimits);
    const hasIncome = monthlyIncome > 0;
    const unallocated = monthlyIncome - totalBudget;
    const overIncome = hasIncome && unallocated < 0;
    const suggestionPreview = useMemo(
        () => (suggestion ? suggestionLines(draftLimits, suggestion.limits, CATEGORY_NAMES) : []),
        [suggestion, draftLimits],
    );

    // ── Close ────────────────────────────────────────────────────────────────
    const requestClose = useCallback(() => {
        if (savingRef.current) return;
        if (!dirty) {
            onClose();
            return;
        }
        Alert.alert('Discard your changes?', 'Your budget stays as it was.', [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: onClose },
        ]);
    }, [dirty, onClose]);

    // ── Edit ─────────────────────────────────────────────────────────────────
    const handleLimitChange = (category: string, text: string) => {
        setDrafts((prev) => ({ ...prev, [category]: sanitizeDraftInput(text) }));
        // A review of the old form no longer describes this one: Save checks again.
        setSaveCheck((check) => (check?.kind === 'checking' ? check : null));
    };

    // ── Suggest limits from spending ─────────────────────────────────────────
    // lib/budgetInputs loads every bill the app knows (subscriptions, BNPL, the
    // user's own bills, standalone recurring payments, planned expenses), up to
    // twelve calendar months of spending (imported history before sign-up
    // included), the balance and the next payday. lib/budgetPlan turns that into
    // limits: bills counted once and matched to their past payments, saved
    // essentials protected, goals and savings from flexible money, and what is
    // due before payday checked against the money there now. With a saved plan it
    // STARTS from the form (keepSavedLimits). The result is a PREVIEW: nothing in
    // the form changes until the user taps "Use these limits", and Save budget
    // still saves.
    // Goals by what they need, not how many there are: moving a date on the
    // dashboard makes a waiting suggestion stale. The plan itself reads them fresh.
    const goalsKey = goals.map((g) => [g.target_amount, g.current_amount, g.target_date, g.currency_code ?? null, !!g.is_shared]);
    const basisOf = (income: number) => JSON.stringify([savedLimits, income, currencyCode, goalsKey]);
    const basisKey = basisOf(monthlyIncome);

    /** Load everything fresh (bills, history, balance, income and goals, in one
     *  read), then plan from the form `startFrom` gives once it has loaded.
     *  Throws on a failed read: an unreadable income or goal list is never
     *  replaced by what was loaded when the editor opened (re-review R1). */
    const buildPlan = async (userId: string, startFrom: () => Record<string, number>) => {
        const now = new Date();
        const [inputs, monthlyGoalsNeed] = await Promise.all([
            loadBudgetBuildInputs(supabase, userId, { now, homeCurrency: currencyCode, getRate: getExchangeRate }),
            loadPersonalGoals(supabase, userId)
                .then((fresh) => personalGoalsMonthlyNeed(fresh, currencyCode, now.toISOString(), convertMajorDebt)),
        ]);
        if (inputs.monthlyIncome == null) throw new Error('profile read failed: income unknown');
        const income = inputs.monthlyIncome;
        const startingBudgets = startFrom();
        const plan = planBudgetFromSpending({
            inputs,
            currentBudgets: startingBudgets,
            monthlyIncome: income,
            monthlyGoalsNeed,
            currencySymbol,
            categories: CATEGORY_NAMES,
            formatDate: shortDate,
        });
        return { plan, startingBudgets, check: planCheckState(plan, { income, goalsNeed: monthlyGoalsNeed }) };
    };

    const handleSuggest = async () => {
        if (!user || building || !isOnline) return;
        const session = sessionRef.current;
        const request = ++suggestRequestRef.current;
        const isCurrent = () => session === sessionRef.current && request === suggestRequestRef.current;
        Keyboard.dismiss();
        setBuilding(true);
        setSuggestion(null);
        setSuggestNote(null);
        setSuggestionApplied(false);
        setWorkedOutOpen(false);
        const startingBasis = basisOf;
        try {
            // The form as it is when the data lands: anything typed meanwhile counts.
            const { plan, startingBudgets, check } = await buildPlan(user.id, () => draftLimitsRef.current);
            if (!isCurrent()) return;
            // The footer's income line follows the income the plan used.
            setMonthlyIncome(check.income);
            if (plan.status !== 'ready' || !plan.limits) {
                // Never suggest an impossible plan by pretending essentials cost
                // less than they do: keep the form and explain the gap.
                setSuggestNote({
                    parts: plan.adviceParts,
                    checks: plan.checks,
                    essentials: plan.status === 'over_income' ? plan.essentials : [],
                    windowNote: plan.windowNote,
                });
                return;
            }
            setSuggestion({ limits: plan.limits, plan, builtAt: Date.now(), basis: startingBasis(check.income), startingBudgets, check });
        } catch (e) {
            if (!isCurrent()) return;
            console.error('[EditBudget] suggest from spending failed', e);
            setSuggestNote({
                parts: [{ text: isUnresolvedCommitmentError(e) ? BUDGET_PLAN_NOTES.billsUnreadable : BUILD_FROM_SPENDING_NOTES.failed }],
                checks: [],
                essentials: [],
                windowNote: null,
            });
        } finally {
            if (isCurrent()) setBuilding(false);
        }
    };

    // Stops waiting; the form, and anything typed meanwhile, stays as it is.
    const handleCancelSuggest = () => {
        suggestRequestRef.current += 1;
        setBuilding(false);
    };

    const handleUseSuggestion = () => {
        if (!suggestion) return;
        // Bills, balances or the saved plan may have moved since it was built:
        // rebuild instead of filling the form with stale assumptions.
        if (Date.now() - suggestion.builtAt > SUGGESTION_TTL_MS || suggestion.basis !== basisKey) {
            // Offline it cannot be rebuilt: drop it (the offline line says why).
            if (isOnline) void handleSuggest();
            else setSuggestion(null);
            return;
        }
        setDrafts((prev) => applySuggestion(prev, suggestionLines(draftsToLimits(prev, currencyCode).limits, suggestion.limits, CATEGORY_NAMES), currencyCode));
        // Where it came from stays with the form until it is saved (see AppliedSuggestion).
        const changedLines = suggestionPreview.map((line) => line.category);
        appliedRef.current = {
            kind: 'suggestion',
            startingBudgets: suggestion.startingBudgets,
            limits: suggestion.limits,
            changed: changedLines,
            inForm: Object.fromEntries(changedLines.map((name) => [name, suggestion.limits[name] ?? 0])),
            check: suggestion.check,
        };
        setSaveCheck(null);
        setSuggestion(null);
        setSuggestionApplied(true);
        // The focused button has gone: say what happened (iOS has no live region).
        AccessibilityInfo.announceForAccessibility(translateUiString('Suggestions added. Check them, then tap Save budget.'));
    };

    // ── Save ─────────────────────────────────────────────────────────────────
    // Half a minor unit: the same amount, whatever the currency.
    const sameMoney = (a: number, b: number) => Math.abs(a - b) < 0.5 / currencyMinorUnitFactor(currencyCode);
    /** Categories whose field still holds what the suggestion last said (its
     *  amount, or the amount a review left), so a fresh plan is compared there. */
    const holdingSuggestion = (from: PlanInForm, limits: Record<string, number>) =>
        CATEGORY_NAMES.filter((name) => sameMoney(limits[name] ?? 0, from.limits[name] ?? 0)
            || (name in from.inForm && sameMoney(limits[name] ?? 0, from.inForm[name])));
    /** Whether the suggestion is still in the form: a changed line still holds
     *  what it put there or a review left there. */
    const suggestionInForm = (from: PlanInForm, limits: Record<string, number>) =>
        from.changed.some((name) => name in from.inForm && sameMoney(limits[name] ?? 0, from.inForm[name]));
    /** Lines whose plan amount moved: those holding what the plan last said,
     *  compared with what it said then, so a line kept after a review is not
     *  asked about again until the plan moves once more. Under one whole unit
     *  is drift, not a change: a goal's or a yearly bill's months left shrink
     *  every day, so its share moves by pennies. */
    const movedLines = (from: PlanInForm, fresh: Record<string, number>, exact: Record<string, number> = fresh) => holdingSuggestion(from, draftLimits)
        .filter((name) => Math.abs((exact[name] ?? 0) - (from.limits[name] ?? 0)) >= 1
            && Math.abs((fresh[name] ?? 0) - (draftLimits[name] ?? 0)) >= 1)
        .map((name) => ({ category: name, from: draftLimits[name] ?? 0, to: fresh[name] ?? 0 }));

    /** What changed in the plan's checks, in words, with the fresh plan's own lines. */
    const checkNotices = (changes: PlanCheckChange[], plan: BudgetPlan): string[] => changes.flatMap((change): string[] => {
        const note = (parts: readonly NotePart[]) => fillBuildNote(parts, translateUiString);
        switch (change.kind) {
            case 'income':
                return [tr('Your income is now {to} a month, not {from}.', { '{to}': money(change.to), '{from}': money(change.from) })];
            case 'goals':
                return [tr('Your goals now need {to} a month, not {from}.', { '{to}': money(change.to), '{from}': money(change.from) })];
            case 'not_ready':
                return plan.adviceParts.length > 0 ? [note(plan.adviceParts)] : [];
            case 'unresolved': {
                const rates = change.added.filter((u) => u.reason === 'needs_exchange_rate').map((u) => u.name || u.currency || '?');
                return [
                    ...(rates.length > 0 ? [note([{ text: BUDGET_PLAN_NOTES.needsChecking, tokens: { '{names}': rates.join(', ') } }])] : []),
                    ...change.added.filter((u) => u.reason === 'invalid')
                        .map((u) => note([{ text: BUDGET_PLAN_NOTES.noDueDate, tokens: { '{name}': u.name } }])),
                ];
            }
            case 'cash_unknown':
                return [translateUiString("We couldn't read your balance just now, so the bills due before payday aren't checked. Tap Save budget to try again.")];
            case 'shortfall':
                return plan.windowNote ? [note([plan.windowNote])] : [];
        }
    });

    /**
     * Before saving a suggestion: the same plan again from fresh bills, balances,
     * income and goals. True = save. Shown for review instead: a different amount
     * in a line that still holds the suggested one (lines typed over are the
     * user's own and never compared), and anything the plan's checks now say
     * that they did not when it was shown or last accepted: a changed income or
     * goal need, no longer fitting, a bill that cannot be checked, an unreadable
     * balance, a new or worse shortfall before payday (re-review R1/R2).
     * Unchanged limits are not a passed check. A failed rebuild keeps the form.
     */
    const checkAppliedSuggestion = async (userId: string, from: AppliedSuggestion, session: number): Promise<boolean> => {
        setSaveCheck({ kind: 'checking' });
        let built: Awaited<ReturnType<typeof buildPlan>>;
        try {
            built = await buildPlan(userId, () => from.startingBudgets);
        } catch (e) {
            if (session !== sessionRef.current) return false;
            console.warn('[EditBudget] suggestion check before save failed', e);
            setSaveCheck({ kind: 'failed' });
            return false;
        }
        if (session !== sessionRef.current) return false;
        const { plan, check } = built;
        setMonthlyIncome(check.income);
        const changes = planCheckChanges(from.check, check, currencyCode);
        // No plan now (over income, say): nothing to swap in, its limits stay.
        const fresh = plan.status === 'ready' ? plan.limits : null;
        const lines = fresh ? movedLines(from, fresh) : [];
        if (lines.length === 0 && changes.length === 0) {
            setSaveCheck(null);
            return true;
        }
        const refreshed: AppliedSuggestion = { ...from, limits: fresh ?? from.limits, check };
        setSaveCheck({ kind: 'review', lines, notices: checkNotices(changes, plan), refreshed });
        AccessibilityInfo.announceForAccessibility(translateUiString(lines.length > 0 ? 'These suggestions have changed' : 'Check before saving'));
        return false;
    };

    /** What changed in a proposal's checks, in words. */
    const proposalNotices = (changes: RebalanceCheckChange[], reasons: readonly Parameters<typeof fillReasonPart>[0][]): string[] => changes.flatMap((change): string[] => {
        switch (change.kind) {
            case 'income':
                return [tr('Your income is now {to} a month, not {from}.', { '{to}': money(change.to), '{from}': money(change.from) })];
            case 'goals':
                return [tr('Your goals now need {to} a month, not {from}.', { '{to}': money(change.to), '{from}': money(change.from) })];
            case 'unresolved':
                return [fillBuildNote([{ text: BUDGET_PLAN_NOTES.needsChecking, tokens: { '{names}': change.names.join(', ') } }], translateUiString)];
            case 'worse':
                // The fresh proposal's own top sentence: over income, or goals short.
                return reasons.slice(0, 1).map((part) => fillReasonPart(part, translateUiString(part.text), translateUiString));
        }
    });

    /**
     * Before saving a Rebalance proposal: the same proposal again from fresh
     * baselines, bills, income and goals (lib/rebalanceProposal), against the
     * budgets it was built from. True = save. Shown for review instead: a line
     * still holding the proposal whose amount moved, a changed income or goal
     * need, a bill that cannot be checked, or a plan that no longer fits or
     * covers the bills or goals. A failed rebuild keeps the form.
     */
    const checkAppliedProposal = async (userId: string, from: AppliedProposal, session: number): Promise<boolean> => {
        setSaveCheck({ kind: 'checking' });
        let built: Awaited<ReturnType<typeof buildRebalanceFromFreshData>>;
        try {
            built = await buildRebalanceFromFreshData({
                userId,
                now: new Date(),
                currencyCode,
                currencySymbol,
                currentBudgets: from.check.currentBudgets,
                goals: () => loadPersonalGoals(supabase, userId),
                isCurrent: () => session === sessionRef.current,
            });
        } catch (e) {
            if (session !== sessionRef.current) return false;
            console.warn('[EditBudget] proposal check before save failed', e);
            setSaveCheck({ kind: 'failed' });
            return false;
        }
        if (session !== sessionRef.current) return false;
        // No learned spending to rebuild it from: it cannot be checked.
        if (built.kind !== 'proposal' && built.kind !== 'unresolved') {
            setSaveCheck({ kind: 'failed' });
            return false;
        }
        setMonthlyIncome(built.check.income);
        const changes = rebalanceCheckChanges(from.check, built.check, currencyCode);
        // Whole amounts, as the form was filled from the card.
        const proposed = built.kind === 'proposal' ? built.proposal.proposedLimits : null;
        const fresh = proposed
            ? Object.fromEntries(CATEGORY_NAMES.map((name) => [name, Math.max(0, Math.round(Number(proposed[name]) || 0))]))
            : null;
        // Moved by a whole unit before rounding: pennies of goal drift that cross
        // a half (£245.50 → £245.49) are not a change.
        const exact = proposed ? Object.fromEntries(CATEGORY_NAMES.map((name) => [name, Math.max(0, Number(proposed[name]) || 0)])) : null;
        const lines = fresh && exact ? movedLines(from, fresh, exact) : [];
        if (lines.length === 0 && changes.length === 0) {
            setSaveCheck(null);
            return true;
        }
        const refreshed: AppliedProposal = { ...from, limits: fresh ?? from.limits, check: built.check };
        setSaveCheck({ kind: 'review', lines, notices: proposalNotices(changes, built.kind === 'proposal' ? built.proposal.reasonParts : []), refreshed });
        AccessibilityInfo.announceForAccessibility(translateUiString(lines.length > 0 ? 'These suggestions have changed' : 'Check before saving'));
        return false;
    };

    // The changed lines go in; any line typed over since stays as typed. What the
    // review said is accepted with them: Save does not ask about it again.
    const handleUseUpdated = () => {
        if (saveCheck?.kind !== 'review' || saveCheck.lines.length === 0) return;
        const { lines, refreshed } = saveCheck;
        const now = draftsToLimits(drafts, currencyCode).limits;
        const filled = lines.filter((line) => sameMoney(now[line.category] ?? 0, line.from));
        setDrafts(applySuggestion(drafts, filled, currencyCode));
        // The lines it filled are the suggestion's again; the next Save checks them.
        appliedRef.current = {
            ...refreshed,
            changed: [...new Set([...refreshed.changed, ...filled.map((line) => line.category)])],
            inForm: { ...refreshed.inForm, ...Object.fromEntries(filled.map((line) => [line.category, line.to])) },
        };
        setSaveCheck(null);
        AccessibilityInfo.announceForAccessibility(translateUiString('Limits updated. Check them, then tap Save budget.'));
    };

    // Reviewed and kept: the fresh checks become the yardstick. Save still loads
    // everything again, and saves when nothing has changed since; the same
    // warning is not asked about again, a later, different change is.
    const handleKeepReviewed = () => {
        if (saveCheck?.kind !== 'review') return;
        appliedRef.current = saveCheck.refreshed;
        setSaveCheck(null);
        AccessibilityInfo.announceForAccessibility(translateUiString('Tap Save budget to save your limits.'));
    };

    const handleSaveAll = async (opts: { skipCheck?: boolean } = {}) => {
        // A ref, not state: two taps inside one frame both see saving=false.
        if (savingRef.current || !user || loadState !== 'ready') return;
        Keyboard.dismiss();
        if (invalid.length > 0) {
            setShowAllErrors(true);
            focusCategory(invalid[0]);
            return;
        }
        if (!dirty && legacyCategoryNames.length === 0 && saveProblem === null) {
            onClose();
            return;
        }
        savingRef.current = true;
        setSaving(true);
        setSaveProblem(null);
        const session = sessionRef.current;
        try {
            // A suggestion still in the form is checked against fresh data first,
            // every time: an accepted review approves what it showed, not what
            // has changed since (re-review 36dbc074, S1).
            const applied = appliedRef.current;
            const pendingSuggestion = !opts.skipCheck && applied && suggestionInForm(applied, draftLimits);
            // Offline neither the check nor the save can run: the offline line says so.
            if (pendingSuggestion && !isOnline) return;
            if (pendingSuggestion && !(await (applied.kind === 'rebalance'
                ? checkAppliedProposal(user.id, applied, session)
                : checkAppliedSuggestion(user.id, applied, session)))) return;
            if (opts.skipCheck) setSaveCheck(null);
            const result = await saveBudgetLimits({
                client: supabase as unknown as BudgetSaveClient,
                userId: user.id,
                limits: draftLimits,
                legacyCategoryNames,
                updateSpendableTotal: onUpdateBudget,
            });
            if (session !== sessionRef.current) return;
            if (result.status === 'saved') {
                setLegacyCategoryNames([]);
                setSavedLimits(draftLimits);
                appliedRef.current = null;
                // A saved budget change is a plan update (meaningful return, EXPERIMENT.md).
                noteReturnAction(user.id, 'plan_updated');
                // Refetch the dashboard so the new per-category limits show
                // immediately (onUpdateBudget only writes profiles.monthly_budget).
                onSaved?.();
                onClose();
                return;
            }
            if (result.status === 'partial') {
                // The canonical rows are written and legacy rows are gone, so a
                // retry only needs to finish the total. savedLimits stays put so
                // the form still counts as changed and Save retries.
                setLegacyCategoryNames([]);
            } else {
                console.error('Error saving budgets:', result.error);
            }
            setSaveProblem(result.status);
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    // ── Rendering ────────────────────────────────────────────────────────────
    const renderRow = (categoryName: string, emoji: string) => {
        const amount = draftLimits[categoryName] || 0;
        const saved = savedLimits[categoryName] || 0;
        const changed = change.changed.includes(categoryName);
        const isFocused = focusedCategory === categoryName;
        const hasError = invalid.includes(categoryName) && (showAllErrors || blurred[categoryName]);
        const savings = isSavingsCategory(categoryName);
        const weekly = weeklyFromMonthly(amount);

        // Line 1 (under the name): what it was, and last month when choosing.
        const aboutParts: string[] = [];
        if (changed) aboutParts.push(saved > 0 ? tr('Was {amount}', { '{amount}': money(saved) }) : translateUiString('Was no limit'));
        const lastMonth = spend?.lastMonth[categoryName] ?? 0;
        if (isFocused && lastMonth > 0) aboutParts.push(tr('{amount} last month', { '{amount}': money(lastMonth) }));

        // Line 2 (under the row): the weekly consequence. Spending already
        // recorded is shown as it is; only the allowance moves.
        let consequence: string;
        let tone: 'dim' | 'mint' | 'amber' = changed ? 'mint' : 'dim';
        if (savings) {
            consequence = amount > 0 ? tr('{amount} a week set aside', { '{amount}': money(weekly) }) : translateUiString('No limit');
        } else {
            const parts = [amount > 0 ? tr('{amount} a week', { '{amount}': money(weekly) }) : translateUiString('No limit')];
            if (spend) {
                const spent = spend.week[categoryName] ?? 0;
                if (spent > 0) {
                    parts.push(tr('{amount} spent this week', { '{amount}': money(spent) }));
                    if (amount > 0) {
                        if (spent > weekly + 0.004) {
                            parts.push(tr('{amount} over', { '{amount}': money(spent - weekly) }));
                            tone = 'amber';
                        } else {
                            parts.push(tr('{amount} left', { '{amount}': money(weekly - spent) }));
                        }
                    }
                } else if (amount > 0) {
                    parts.push(translateUiString('nothing spent this week'));
                }
            }
            consequence = parts.join(' · ');
        }

        return (
            <View
                key={categoryName}
                ref={(node) => { rowRefs.current[categoryName] = node; }}
                style={[styles.row, isFocused && styles.rowFocused, hasError && styles.rowError]}
            >
                <View style={styles.rowTop}>
                    <View style={styles.emojiTile}>
                        <Text style={styles.emoji}>{emoji}</Text>
                    </View>
                    <View style={styles.rowLabels}>
                        <Text style={styles.categoryName}>{categoryName}</Text>
                        {aboutParts.length > 0 && (
                            <Text style={styles.aboutText} translate={false}>{aboutParts.join(' · ')}</Text>
                        )}
                    </View>

                    <View style={styles.inputWrapper}>
                        {/* Sits inside the field's padding — must never eat a tap
                            aimed at the input behind it. */}
                        <Text
                            pointerEvents="none"
                            style={[styles.currencyPrefix, isFocused && styles.currencyPrefixFocused]}
                            translate={false}
                        >
                            {currencySymbol}
                        </Text>
                        <TextInput
                            ref={(node) => { inputRefs.current[categoryName] = node; }}
                            style={[
                                styles.input,
                                { paddingLeft: 14 + currencySymbol.length * 8 },
                                isFocused && styles.inputFocused,
                                hasError && styles.inputError,
                            ]}
                            value={drafts[categoryName] ?? ''}
                            onChangeText={(text) => handleLimitChange(categoryName, text)}
                            // Save is checking this form against fresh data: hold it still.
                            editable={saveCheck?.kind !== 'checking'}
                            placeholder="0"
                            placeholderTextColor="#4B5563"
                            keyboardType="decimal-pad"
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                            onFocus={() => setFocusedCategory(categoryName)}
                            onBlur={() => {
                                setFocusedCategory((current) => (current === categoryName ? null : current));
                                setBlurred((prev) => (prev[categoryName] ? prev : { ...prev, [categoryName]: true }));
                            }}
                            accessibilityLabel={`${categoryName} ${translateUiString('monthly budget limit, in')} ${currencySymbol}`}
                            accessibilityHint={hasError ? translateUiString(BUDGET_AMOUNT_ERROR) : undefined}
                        />
                    </View>
                </View>

                {hasError ? (
                    <Text style={styles.errorText} accessibilityLiveRegion="polite">{BUDGET_AMOUNT_ERROR}</Text>
                ) : (
                    <Text
                        style={[styles.consequence, tone === 'mint' && styles.consequenceChanged, tone === 'amber' && styles.consequenceOver]}
                        translate={false}
                    >
                        {consequence}
                    </Text>
                )}
            </View>
        );
    };

    const note = (parts: readonly NotePart[]) => fillBuildNote(parts, translateUiString);
    const suggestNoteText = suggestNote && suggestNote.parts.length > 0 ? note(suggestNote.parts) : null;
    const plan = suggestion?.plan ?? null;
    const suggestionNoteText = plan && plan.adviceParts.length > 0 ? note(plan.adviceParts) : null;
    const windowText = plan?.windowNote ? note([plan.windowNote]) : null;
    // Without a suggestion the plan can still warn about a bill before payday.
    const noteWindowText = !plan && suggestNote?.windowNote ? note([suggestNote.windowNote]) : null;
    const windowWarning = !!plan?.window.shortfall || (plan?.window.left != null && plan.window.left < 1);
    const checkTexts = (plan?.checks ?? suggestNote?.checks ?? []).map((part) => note([part]));
    const checkLines = keyedLines(checkTexts);
    const evidenceLines = keyedLines((plan?.evidence ?? []).map((part) => note([part])));
    // An exchange rate that failed to load can come back: offer the retry where it is named.
    const canRetryRates = !!plan?.unresolved.some((u) => u.reason === 'needs_exchange_rate')
        || !!suggestNote?.parts.some((p) => p.text === BUDGET_PLAN_NOTES.billsUnreadable || p.text === BUILD_FROM_SPENDING_NOTES.failed);
    // An unreadable field counts as 0 in the sums, so a "−£139 a month" pill
    // would claim a cut nobody made; say nothing until every field reads.
    const deltaLabel = change.totalDelta === 0 || invalid.length > 0
        ? null
        : tr(change.totalDelta > 0 ? '+{amount} a month' : '−{amount} a month', { '{amount}': money(Math.abs(change.totalDelta)) });

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={requestClose}
        >
            <View style={styles.container}>
                <View style={styles.grabber} />

                <View style={styles.header}>
                    <View style={styles.headerCopy}>
                        {/* The no-paycheck variant ("How far does your money need
                            to stretch?") is a full sentence; let it wrap. */}
                        <Text style={styles.title} accessibilityRole="header">{tm('budget_edit_title')}</Text>
                        <Text style={styles.subtitle}>
                            {WEEKS_PER_MONTH === 4
                                ? 'Limits are per month. Your weekly budget is each limit ÷ 4.'
                                : 'Limits are per month. Your weekly budget is each limit × 12 ÷ 52.'}
                        </Text>
                    </View>
                    <Pressable
                        onPress={requestClose}
                        hitSlop={8}
                        style={styles.closeBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                    >
                        <X size={18} color={C.muted} />
                    </Pressable>
                </View>

                {loadState === 'loading' ? (
                    <View style={styles.centerState}>
                        <ActivityIndicator size="large" color={C.emerald} accessibilityLabel={translateUiString('Loading your budget')} />
                    </View>
                ) : loadState === 'error' ? (
                    <View style={styles.centerState}>
                        <Text style={styles.stateTitle}>We couldn&apos;t load your budget.</Text>
                        <Text style={styles.stateBody}>Check your connection and try again. Nothing has changed.</Text>
                        <Pressable
                            onPress={() => { loadCategoryBudgets(); loadSpend(); }}
                            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
                            accessibilityRole="button"
                        >
                            <Text style={styles.outlineBtnText}>Try again</Text>
                        </Pressable>
                    </View>
                ) : (
                    <KeyboardAvoidingView
                        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                        style={{ flex: 1 }}
                    >
                        {/* Summary stays pinned above the list: the whole point of
                            this sheet is watching the total move as you type. */}
                        <View style={styles.summaryWrap}>
                            <View
                                style={[styles.summaryCard, overIncome && styles.summaryCardOver]}
                                accessible
                                accessibilityLabel={[
                                    `${translateUiString('Total budgeted')} ${money(totalBudget)}`,
                                    deltaLabel,
                                ].filter(Boolean).join('. ')}
                            >
                                <View style={styles.summaryTop}>
                                    <Text style={styles.eyebrow}>TOTAL BUDGETED</Text>
                                    {deltaLabel && (
                                        <View style={styles.deltaPill}>
                                            <Text style={styles.deltaText} translate={false}>{deltaLabel}</Text>
                                        </View>
                                    )}
                                </View>
                                {/* Keyed by content: on Fabric an auto-fit Text that
                                    has shrunk once never grows back. */}
                                <Text
                                    key={money(totalBudget)}
                                    style={[styles.summaryTotal, { color: overIncome ? C.amberLight : C.emeraldLight }]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.6}
                                >
                                    {money(totalBudget)}
                                </Text>
                                <Text style={styles.summaryLine} translate={false}>
                                    {savingsBudget > 0
                                        ? tr('{spend} to spend + {savings} to Savings', { '{spend}': money(spendableBudget), '{savings}': money(savingsBudget) })
                                        : tr('{spend} to spend', { '{spend}': money(spendableBudget) })}
                                </Text>
                                {hasIncome && (
                                    <Text style={[styles.summarySub, overIncome && styles.summarySubOver]} translate={false}>
                                        {overIncome
                                            ? tr('{amount} more than your {income} income', { '{amount}': money(Math.abs(unallocated)), '{income}': money(monthlyIncome) })
                                            : tr('{amount} of {income} income not budgeted', { '{amount}': money(unallocated), '{income}': money(monthlyIncome) })}
                                    </Text>
                                )}
                            </View>
                        </View>

                        <ScrollView
                            ref={scrollRef}
                            style={styles.scrollView}
                            contentContainerStyle={styles.scrollContent}
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                        >
                            <View ref={contentRef} collapsable={false}>
                                {proposalNote !== null && (
                                    <View style={styles.noteCard}>
                                        <Text style={styles.noteEyebrow}>SUGGESTED CHANGE</Text>
                                        {proposalNote ? <Text style={styles.noteText}>{proposalNote}</Text> : null}
                                        <Text style={styles.noteText}>Changed rows show what they were. Nothing is saved until you tap Save budget.</Text>
                                        <Pressable
                                            onPress={() => {
                                                setDrafts(limitsToDrafts(savedLimits, CATEGORY_NAMES, currencyCode));
                                                setProposalNote(null);
                                            }}
                                            style={styles.textLink}
                                            accessibilityRole="button"
                                        >
                                            <Text style={styles.textLinkLabel}>Keep my saved limits</Text>
                                        </Pressable>
                                    </View>
                                )}

                                {totalBudget <= 0 && (
                                    <Text style={styles.emptyLine}>No limits yet. Type a monthly amount for any category.</Text>
                                )}

                                {GROUPS.map(({ bucket, label }) => {
                                    const cats = CATEGORIES.filter((c) => bucketForCategory(c.name) === bucket);
                                    if (cats.length === 0) return null;
                                    const groupTotal = cats.reduce((sum, c) => sum + (draftLimits[c.name] || 0), 0);
                                    return (
                                        <View key={bucket} style={styles.group}>
                                            <View style={styles.groupHeader}>
                                                <Text style={styles.eyebrow}>{label}</Text>
                                                <Text style={styles.groupTotal} translate={false}>{money(groupTotal)}</Text>
                                            </View>
                                            <View style={styles.groupRows}>
                                                {cats.map((c) => renderRow(c.name, c.emoji))}
                                            </View>
                                        </View>
                                    );
                                })}

                                {/* Optional tool, after the deliberate manual edit. It
                                    only previews; "Use these limits" fills the form,
                                    and Save budget still saves. */}
                                <View style={styles.suggestWrap}>
                                    <Disclosure
                                        title={translateUiString('Suggest limits from my spending')}
                                        summary={translateUiString('Stash looks at up to 12 months of spending. You review before anything changes.')}
                                        expanded={suggestOpen}
                                        onExpandedChange={setSuggestOpen}
                                    >
                                        {suggestion && plan ? (
                                            <View style={styles.previewCard}>
                                                {suggestionPreview.length === 0 ? (
                                                    <Text style={styles.previewHeading}>No changes suggested from the information available.</Text>
                                                ) : (
                                                    <>
                                                        <Text style={styles.previewHeading} translate={false}>
                                                            {suggestionPreview.length === 1
                                                                ? translateUiString('1 suggested change')
                                                                : tr('{count} suggested changes', { '{count}': String(suggestionPreview.length) })}
                                                        </Text>
                                                        {suggestionPreview.map((line) => {
                                                            const reason = plan.reasons[line.category];
                                                            const reasonText = reason ? note([reason]) : null;
                                                            return (
                                                                <View
                                                                    key={line.category}
                                                                    style={styles.previewLine}
                                                                    accessible
                                                                    accessibilityLabel={[
                                                                        `${translateUiString(line.category)}: ${money(line.from)} → ${money(line.to)} ${translateUiString('a month')}`,
                                                                        reasonText,
                                                                    ].filter(Boolean).join('. ')}
                                                                >
                                                                    <View style={styles.previewRow}>
                                                                        <Text style={styles.previewName}>{line.category}</Text>
                                                                        <Text style={styles.previewAmounts} translate={false}>
                                                                            {`${money(line.from)} → ${money(line.to)}`}
                                                                        </Text>
                                                                    </View>
                                                                    {reasonText ? <Text style={styles.previewReason} translate={false}>{reasonText}</Text> : null}
                                                                </View>
                                                            );
                                                        })}
                                                    </>
                                                )}
                                                {windowText ? (
                                                    <Text
                                                        style={[styles.windowLine, windowWarning && styles.windowLineWarn]}
                                                        translate={false}
                                                        accessibilityLiveRegion="polite"
                                                    >
                                                        {windowText}
                                                    </Text>
                                                ) : null}
                                                {checkTexts.length > 0 && (
                                                    <View style={styles.checkBlock}>
                                                        <Text style={styles.checkHeading} accessibilityRole="header">Check before saving</Text>
                                                        {checkLines.map(({ key, text }) => (
                                                            <Text key={key} style={styles.checkText} translate={false}>{`• ${text}`}</Text>
                                                        ))}
                                                        {canRetryRates && (
                                                            <Pressable
                                                                onPress={handleSuggest}
                                                                disabled={!isOnline}
                                                                style={[styles.textLink, !isOnline && styles.disabled]}
                                                                accessibilityRole="button"
                                                                accessibilityState={{ disabled: !isOnline }}
                                                            >
                                                                <Text style={styles.textLinkLabel}>Try again</Text>
                                                            </Pressable>
                                                        )}
                                                        {canRetryRates && !isOnline && (
                                                            <Text style={styles.previewNote}>Suggestions need internet. You can still type limits.</Text>
                                                        )}
                                                    </View>
                                                )}
                                                {suggestionNoteText ? <Text style={styles.previewNote} translate={false}>{suggestionNoteText}</Text> : null}
                                                {plan.evidence.length > 0 && (
                                                    <Disclosure
                                                        title={translateUiString('How this was worked out')}
                                                        summary={translateUiString('Bills, income and evidence behind these suggestions')}
                                                        expanded={workedOutOpen}
                                                        onExpandedChange={setWorkedOutOpen}
                                                    >
                                                        {evidenceLines.map(({ key, text }) => (
                                                            <Text key={key} style={styles.evidenceText} translate={false}>{text}</Text>
                                                        ))}
                                                    </Disclosure>
                                                )}
                                                <View style={styles.previewActions}>
                                                    {suggestionPreview.length > 0 && (
                                                        <Pressable
                                                            onPress={handleUseSuggestion}
                                                            style={({ pressed }) => [styles.outlineBtn, styles.flexBtn, pressed && styles.pressed]}
                                                            accessibilityRole="button"
                                                        >
                                                            <Text style={styles.outlineBtnText}>Use these limits</Text>
                                                        </Pressable>
                                                    )}
                                                    <Pressable
                                                        onPress={() => setSuggestion(null)}
                                                        style={({ pressed }) => [styles.neutralBtn, styles.flexBtn, pressed && styles.pressed]}
                                                        accessibilityRole="button"
                                                    >
                                                        <Text style={styles.neutralBtnText}>Keep mine</Text>
                                                    </Pressable>
                                                </View>
                                            </View>
                                        ) : (
                                            <>
                                                {suggestionApplied && (
                                                    <Text style={styles.previewNote} accessibilityLiveRegion="polite">Suggestions added. Check them, then tap Save budget.</Text>
                                                )}
                                                {suggestNoteText ? (
                                                    <View
                                                        style={styles.adviceCard}
                                                        accessible
                                                        // The list is what makes up the gap: read it too.
                                                        accessibilityLabel={[
                                                            suggestNoteText,
                                                            ...(noteWindowText ? [noteWindowText] : []),
                                                            ...(suggestNote && suggestNote.essentials.length > 0
                                                                ? [translateUiString('Essentials and bills in this plan'),
                                                                    ...suggestNote.essentials.map((line) => `${translateUiString(line.category)} ${money(line.amount)}`)]
                                                                : []),
                                                            ...checkTexts,
                                                        ].join(' ')}
                                                        accessibilityLiveRegion="polite"
                                                    >
                                                        <Text style={styles.adviceText} translate={false}>{suggestNoteText}</Text>
                                                        {noteWindowText ? (
                                                            <Text style={[styles.windowLine, styles.windowLineWarn]} translate={false}>{noteWindowText}</Text>
                                                        ) : null}
                                                        {suggestNote && suggestNote.essentials.length > 0 && (
                                                            <View style={styles.essentialList}>
                                                                <Text style={styles.adviceText}>Essentials and bills in this plan</Text>
                                                                {suggestNote.essentials.map((line) => (
                                                                    <Text key={line.category} style={styles.adviceText} translate={false}>
                                                                        {`${translateUiString(line.category)} ${money(line.amount)}`}
                                                                    </Text>
                                                                ))}
                                                            </View>
                                                        )}
                                                        {checkLines.map(({ key, text }) => (
                                                            <Text key={key} style={styles.adviceText} translate={false}>{`• ${text}`}</Text>
                                                        ))}
                                                    </View>
                                                ) : null}
                                                {building ? (
                                                    <View style={styles.buildingRow} accessibilityLiveRegion="polite">
                                                        <ActivityIndicator size="small" color={C.emeraldLight} />
                                                        <Text style={styles.buildingText}>Checking your spending, bills and balances…</Text>
                                                        <Pressable
                                                            onPress={handleCancelSuggest}
                                                            style={styles.textLink}
                                                            accessibilityRole="button"
                                                        >
                                                            <Text style={styles.textLinkLabel}>Cancel</Text>
                                                        </Pressable>
                                                    </View>
                                                ) : (
                                                    <Pressable
                                                        ph-label="budget.build-from-spending"
                                                        onPress={handleSuggest}
                                                        disabled={!isOnline}
                                                        style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed, !isOnline && styles.disabled]}
                                                        accessibilityRole="button"
                                                        accessibilityState={{ disabled: !isOnline }}
                                                    >
                                                        <Sparkles size={16} color={C.emeraldLight} />
                                                        <Text style={styles.outlineBtnText}>{canRetryRates ? 'Try again' : 'Get suggestions'}</Text>
                                                    </Pressable>
                                                )}
                                                {!isOnline && (
                                                    <Text style={styles.previewNote}>Suggestions need internet. You can still type limits.</Text>
                                                )}
                                            </>
                                        )}
                                    </Disclosure>
                                </View>
                            </View>
                        </ScrollView>

                        {/* Always on screen — the keyboard avoider lifts it above
                            the keyboard, so Save budget is reachable mid-edit. */}
                        <View style={[styles.footer, keyboardVisible && styles.footerKeyboard]}>
                            {saveCheck?.kind === 'checking' && (
                                <Text style={styles.footerNote} accessibilityLiveRegion="polite">Checking your spending, bills and balances…</Text>
                            )}
                            {saveCheck?.kind === 'failed' && (
                                <View style={styles.saveCheckCard} accessibilityLiveRegion="polite">
                                    <Text style={styles.adviceText}>
                                        We couldn&apos;t check these suggestions against your latest bills and balances. Your limits are still here. Tap Save budget to try again.
                                    </Text>
                                    <Pressable
                                        onPress={() => handleSaveAll({ skipCheck: true })}
                                        style={styles.textLink}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.textLinkLabel}>Save without checking</Text>
                                    </Pressable>
                                </View>
                            )}
                            {saveCheck?.kind === 'review' && (
                                <View style={styles.saveCheckCard} accessibilityLiveRegion="polite">
                                    {saveCheck.lines.length > 0 ? (
                                        <>
                                            <Text style={styles.previewHeading} accessibilityRole="header">These suggestions have changed</Text>
                                            <Text style={styles.adviceText}>Your bills, balance, income or goals changed since you added them. Nothing is saved yet.</Text>
                                        </>
                                    ) : (
                                        <>
                                            <Text style={styles.previewHeading} accessibilityRole="header">Check before saving</Text>
                                            <Text style={styles.adviceText}>Nothing is saved yet. Keep these limits, or change them first.</Text>
                                        </>
                                    )}
                                    {keyedLines(saveCheck.notices).map((line) => (
                                        <Text key={line.key} style={styles.adviceText} translate={false}>{line.text}</Text>
                                    ))}
                                    {saveCheck.lines.map((line) => (
                                        <View
                                            key={line.category}
                                            style={styles.previewRow}
                                            accessible
                                            accessibilityLabel={`${translateUiString(line.category)}: ${money(line.from)} → ${money(line.to)} ${translateUiString('a month')}`}
                                        >
                                            <Text style={styles.previewName}>{line.category}</Text>
                                            <Text style={styles.previewAmounts} translate={false}>{`${money(line.from)} → ${money(line.to)}`}</Text>
                                        </View>
                                    ))}
                                    <View style={styles.previewActions}>
                                        {saveCheck.lines.length > 0 && (
                                            <Pressable
                                                onPress={handleUseUpdated}
                                                style={({ pressed }) => [styles.outlineBtn, styles.flexBtn, pressed && styles.pressed]}
                                                accessibilityRole="button"
                                            >
                                                <Text style={styles.outlineBtnText}>Use updated limits</Text>
                                            </Pressable>
                                        )}
                                        <Pressable
                                            onPress={handleKeepReviewed}
                                            style={({ pressed }) => [styles.neutralBtn, styles.flexBtn, pressed && styles.pressed]}
                                            accessibilityRole="button"
                                        >
                                            <Text style={styles.neutralBtnText}>{saveCheck.lines.length > 0 ? 'Keep mine' : 'Keep these limits'}</Text>
                                        </Pressable>
                                    </View>
                                </View>
                            )}
                            {saveProblem === 'failed' && (
                                <Text style={styles.saveError} accessibilityLiveRegion="polite">
                                    Your budget wasn&apos;t saved. Your changes are still here. Tap Save budget to try again.
                                </Text>
                            )}
                            {saveProblem === 'partial' && (
                                <Text style={styles.saveError} accessibilityLiveRegion="polite">
                                    Your limits saved, but the total didn&apos;t update. Tap Save budget to finish.
                                </Text>
                            )}
                            {!isOnline && (
                                <Text style={styles.offlineLine}>You&apos;re offline. Budget changes need internet to save.</Text>
                            )}
                            {dirty && !saveProblem && !keyboardVisible && (
                                <Text style={styles.footerNote}>Spending you&apos;ve already recorded stays as it is.</Text>
                            )}
                            <Pressable
                                ph-label="budget.save"
                                style={({ pressed }) => [
                                    styles.saveBtn,
                                    pressed && styles.saveBtnPressed,
                                    saving && styles.disabled,
                                ]}
                                onPress={() => handleSaveAll()}
                                disabled={saving}
                                accessibilityRole="button"
                                accessibilityLabel="Save budget"
                                accessibilityState={{ busy: saving, disabled: saving }}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#000" />
                                ) : (
                                    <Text style={styles.saveBtnText}>Save budget</Text>
                                )}
                            </Pressable>
                        </View>
                    </KeyboardAvoidingView>
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: C.sheet,
    },
    grabber: {
        width: 36,
        height: 5,
        borderRadius: 999,
        backgroundColor: C.stroke,
        alignSelf: 'center',
        marginTop: 10,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 12,
    },
    headerCopy: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },
    title: {
        fontSize: 20,
        lineHeight: 25,
        fontWeight: '700',
        color: C.text,
        letterSpacing: -0.2,
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 12.5,
        lineHeight: 18,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
    },
    closeBtn: {
        width: 44,
        height: 44,
        borderRadius: 999,
        backgroundColor: C.panel,
        borderWidth: 1,
        borderColor: C.stroke,
        alignItems: 'center',
        justifyContent: 'center',
    },
    centerState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'stretch',
        paddingHorizontal: 28,
        gap: 10,
    },
    stateTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: C.text,
        textAlign: 'center',
        fontFamily: 'Inter_600SemiBold',
    },
    stateBody: {
        fontSize: 13.5,
        lineHeight: 19,
        color: C.muted,
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 6,
    },

    // ── Summary ──────────────────────────────────────────────────────────────
    summaryWrap: {
        paddingHorizontal: 20,
        paddingBottom: 12,
    },
    summaryCard: {
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingTop: 13,
        paddingBottom: 13,
        gap: 4,
        backgroundColor: 'rgba(16,185,129,0.07)',
        borderColor: 'rgba(16,185,129,0.28)',
    },
    summaryCardOver: {
        backgroundColor: 'rgba(245,158,11,0.07)',
        borderColor: 'rgba(245,158,11,0.32)',
    },
    summaryTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    eyebrow: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: C.muted,
        fontFamily: 'Inter_700Bold',
    },
    deltaPill: {
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    deltaText: {
        fontSize: 12,
        color: C.mint,
        fontFamily: 'Inter_600SemiBold',
    },
    summaryTotal: {
        marginTop: 2,
        fontSize: 30,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    summaryLine: {
        fontSize: 12.5,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
    },
    summarySub: {
        fontSize: 12.5,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
    },
    summarySubOver: {
        color: C.amberLight,
    },

    // ── List ─────────────────────────────────────────────────────────────────
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 28,
    },
    emptyLine: {
        marginTop: 6,
        fontSize: 13,
        lineHeight: 19,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
    },
    noteCard: {
        backgroundColor: 'rgba(16,185,129,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.35)',
        borderRadius: 12,
        padding: 13,
        gap: 6,
    },
    noteEyebrow: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: C.mint,
        fontFamily: 'Inter_700Bold',
    },
    noteText: {
        color: '#D1FAE5',
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    textLink: {
        minHeight: 44,
        justifyContent: 'center',
        alignSelf: 'flex-start',
    },
    textLinkLabel: {
        color: C.emeraldLight,
        fontSize: 13.5,
        fontFamily: 'Inter_600SemiBold',
        textDecorationLine: 'underline',
    },
    group: {
        marginTop: 20,
    },
    groupHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
        paddingBottom: 10,
    },
    groupTotal: {
        fontSize: 12,
        color: C.dim,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    groupRows: {
        gap: 8,
    },
    row: {
        paddingTop: 12,
        paddingHorizontal: 13,
        paddingBottom: 12,
        borderRadius: 14,
        backgroundColor: 'rgba(17,24,39,0.55)',
        borderWidth: 1,
        borderColor: C.hairline,
        gap: 8,
    },
    // Focus highlight is colour-only ON PURPOSE. Adding iOS shadow* props here
    // on focus makes Fabric rebuild this row's native view while the TextInput
    // inside it is first responder, which drops the keyboard ~100ms after every
    // tap (the "keyboard comes up and goes down" bug, build 118). Guarded by
    // __tests__/textInputAncestorShadowToggle.test.ts.
    rowFocused: {
        backgroundColor: C.panel,
        borderColor: 'rgba(16,185,129,0.55)',
    },
    rowError: {
        borderColor: 'rgba(245,158,11,0.55)',
    },
    rowTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    emojiTile: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: C.well,
        borderWidth: 1,
        borderColor: C.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emoji: {
        fontSize: 17,
    },
    rowLabels: {
        flex: 1,
        minWidth: 0,
    },
    categoryName: {
        color: C.text,
        fontSize: 15,
        fontWeight: '600',
        letterSpacing: -0.1,
        fontFamily: 'Inter_600SemiBold',
    },
    aboutText: {
        marginTop: 2,
        color: C.muted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
    },
    inputWrapper: {
        justifyContent: 'center',
    },
    currencyPrefix: {
        position: 'absolute',
        left: 11,
        zIndex: 1,
        color: C.dim,
        fontSize: 14,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    currencyPrefixFocused: {
        color: C.muted,
    },
    input: {
        width: 112,
        minHeight: 44,
        paddingVertical: 9,
        paddingRight: 12,
        borderRadius: 12,
        backgroundColor: '#000',
        borderWidth: 1,
        borderColor: '#2A2F38',
        color: C.text,
        fontSize: 15,
        fontFamily: 'JetBrainsMono_700Bold',
        textAlign: 'right',
    },
    inputFocused: {
        borderColor: C.emerald,
    },
    inputError: {
        borderColor: C.amber,
    },
    consequence: {
        fontSize: 12,
        lineHeight: 17,
        color: C.dim,
        fontFamily: 'Inter_400Regular',
    },
    consequenceChanged: {
        color: C.mint,
    },
    consequenceOver: {
        color: C.amberLight,
    },
    errorText: {
        fontSize: 12.5,
        lineHeight: 17,
        color: C.amberLight,
        fontFamily: 'Inter_500Medium',
    },

    // ── Suggestions ──────────────────────────────────────────────────────────
    suggestWrap: {
        marginTop: 24,
    },
    previewCard: {
        backgroundColor: C.panel,
        borderWidth: 1,
        borderColor: C.stroke,
        borderRadius: 12,
        padding: 14,
        gap: 8,
    },
    previewHeading: {
        color: '#D1D5DB',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    previewRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 12,
    },
    previewName: {
        flexShrink: 1,
        color: C.text,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    previewAmounts: {
        flexShrink: 0,
        color: C.text,
        fontSize: 13,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    previewLine: {
        gap: 2,
    },
    previewReason: {
        color: C.muted,
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
    },
    windowLine: {
        color: C.mint,
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_500Medium',
    },
    windowLineWarn: {
        color: C.amberLight,
    },
    checkBlock: {
        gap: 4,
        borderLeftWidth: 2,
        borderLeftColor: C.amber,
        paddingLeft: 10,
    },
    checkHeading: {
        color: C.amberLight,
        fontSize: 12.5,
        fontFamily: 'Inter_600SemiBold',
    },
    checkText: {
        color: '#FDE68A',
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    evidenceText: {
        color: C.muted,
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    essentialList: {
        marginTop: 6,
        gap: 2,
    },
    buildingRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
        minHeight: 44,
    },
    buildingText: {
        flexShrink: 1,
        color: C.muted,
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    previewNote: {
        color: C.muted,
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
        marginBottom: 8,
    },
    previewActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 2,
    },
    adviceCard: {
        marginBottom: 10,
        backgroundColor: 'rgba(245,158,11,0.09)',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.28)',
        borderRadius: 12,
        padding: 13,
    },
    adviceText: {
        color: '#FDE68A',
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    outlineBtn: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: C.emerald,
    },
    outlineBtnText: {
        color: C.emeraldLight,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    neutralBtn: {
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: C.stroke,
    },
    neutralBtnText: {
        color: '#D1D5DB',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    flexBtn: {
        flexGrow: 1,
        flexBasis: 140,
    },
    pressed: {
        opacity: 0.8,
    },
    disabled: {
        opacity: 0.6,
    },

    // ── Footer ───────────────────────────────────────────────────────────────
    footer: {
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        borderTopWidth: 1,
        borderTopColor: C.stroke,
        backgroundColor: C.sheet,
        gap: 8,
    },
    footerKeyboard: {
        paddingBottom: 12,
    },
    saveCheckCard: {
        backgroundColor: 'rgba(245,158,11,0.09)',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.28)',
        borderRadius: 12,
        padding: 12,
        gap: 8,
    },
    footerNote: {
        fontSize: 12.5,
        color: C.muted,
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
    },
    saveError: {
        fontSize: 13,
        lineHeight: 18,
        color: '#FDE68A',
        backgroundColor: 'rgba(245,158,11,0.09)',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.28)',
        borderRadius: 12,
        padding: 12,
        overflow: 'hidden',
        fontFamily: 'Inter_400Regular',
    },
    offlineLine: {
        fontSize: 12.5,
        color: C.amberLight,
        textAlign: 'center',
        fontFamily: 'Inter_500Medium',
    },
    saveBtn: {
        minHeight: 50,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.emerald,
    },
    saveBtnPressed: {
        opacity: 0.9,
        transform: [{ scale: 0.985 }],
    },
    saveBtnText: {
        color: '#000',
        fontSize: 15.5,
        fontWeight: '700',
        letterSpacing: -0.1,
        fontFamily: 'Inter_700Bold',
    },
});
