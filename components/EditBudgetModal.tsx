import { Sparkles, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View, type TextInput as RNTextInput } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { Disclosure } from './ui/Disclosure';
import { CATEGORIES } from '../constants/Categories';
import { formatMoney, roundMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { noteReturnAction } from '../lib/access/accessNotes';
import { useNetwork } from '../context/NetworkContext';
import { supabase } from '../lib/supabase';
import { loadCommittedMonthly } from '../lib/budgetCommitments';
import { auditSpending, bucketForCategory, budgetObligationFloors, buildBudgetFromAudit, budgetToCategoryLimits, BUILD_FROM_SPENDING_NOTES, fillBuildNote, type AuditTransaction, type Bucket, type BuildNotePart } from '../lib/spendingAudit';
import { canonicalizeBudgetCategory, canonicalizeTransactionCategory, isCanonicalBudgetCategory, isSavingsCategory, splitBudgetBySpendable } from '../lib/budgetCategories';
import { getWeekWindow, weeklyFromMonthly, WEEKS_PER_MONTH } from '../lib/budgetPeriod';
import { computeMonthlyGoalContribution, type GoalLite } from '../lib/budgetRestructure';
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
    note: BuildNotePart[];
}

export function EditBudgetModal({ visible, onClose, currencySymbol, currencyCode, onUpdateBudget, proposedCategoryLimits, proposalRationale, onSaved, goals = [], initialCategory }: EditBudgetModalProps) {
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
    const [suggestNote, setSuggestNote] = useState<BuildNotePart[] | null>(null);
    const [suggestionApplied, setSuggestionApplied] = useState(false);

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
    }, [user, proposedCategoryLimits, proposalRationale, currencyCode]);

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
            setBuilding(false);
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
    };

    // ── Suggest limits from spending ─────────────────────────────────────────
    // Uses up to twelve calendar months of spending from when they started
    // logging, plus the current partial month. With a saved plan it STARTS
    // from the form (keepSavedLimits): each line is the larger of their limit
    // and what they spend, raised to signed-up subscriptions, and lowered only
    // when income can't cover it. Fixed existing costs, obligations and
    // deadline goals are protected. The result is a PREVIEW: nothing in the
    // form changes until the user taps "Use these limits".
    const handleSuggest = async () => {
        if (!user || building) return;
        const session = sessionRef.current;
        Keyboard.dismiss();
        setBuilding(true);
        setSuggestion(null);
        setSuggestNote(null);
        setSuggestionApplied(false);
        const startingLimits = draftLimits;
        try {
            const now = new Date();
            const oldestAllowed = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 12, 1));
            const accountCreated = user.created_at ? new Date(user.created_at) : oldestAllowed;
            const windowStart = Number.isFinite(accountCreated.getTime()) && accountCreated > oldestAllowed
                ? accountCreated
                : oldestAllowed;
            const pageSize = 1000;
            const txns: AuditTransaction[] = [];

            // Paginate in a deterministic order. A bare limit(2000) returned an
            // arbitrary subset for transaction-heavy accounts.
            for (let from = 0; ; from += pageSize) {
                const { data, error } = await supabase
                    .from('transactions')
                    .select('id, amount, category, merchant, description, created_at, type, is_one_off, is_verified, bank_account_id, currency_code, exclude_from_budget')
                    .eq('user_id', user.id)
                    .gte('created_at', windowStart.toISOString())
                    .lte('created_at', now.toISOString())
                    .order('created_at', { ascending: true })
                    .order('id', { ascending: true })
                    .range(from, from + pageSize - 1);
                if (error) throw error;
                txns.push(...((data ?? []) as AuditTransaction[]));
                if (!data || data.length < pageSize) break;
            }

            // Match dashboard semantics: raw foreign major-unit values cannot be
            // added to home-currency spending, and unverified linked categories
            // should not train a budget before the review queue confirms them.
            const normalizedRows = txns.filter((t) =>
                !isForeignLinkedTxn(t, currencyCode) &&
                !(t.bank_account_id && t.is_verified === false),
            );

            const { data: obligationData, error: obligationError } = await supabase
                .rpc('calculate_monthly_obligation_need', { p_user_id: user.id });
            if (obligationError) throw obligationError;
            const obligation = obligationData as {
                total_monthly_needed?: number;
                currency_code?: string | null;
                obligations?: {
                    name?: string | null;
                    monthly_needed?: number;
                    currency_code?: string | null;
                }[];
            } | null;
            let monthlyBillsNeed = 0;
            let monthlyObligationFloors: Record<'Housing' | 'Bills', number> | undefined;
            if (Array.isArray(obligation?.obligations)) {
                const convertedBills = await Promise.all(obligation.obligations.map(async (row) => {
                    const amount = Math.max(0, Number(row.monthly_needed) || 0);
                    const from = String(row.currency_code ?? currencyCode).toUpperCase();
                    if (amount <= 0 || from === currencyCode.toUpperCase()) return { name: row.name, amount };
                    const converted = await convertMajorDebt(amount, from, currencyCode);
                    if (!converted) throw new Error(`Could not convert obligation from ${from}`);
                    return { name: row.name, amount: converted.converted };
                }));
                monthlyObligationFloors = budgetObligationFloors(convertedBills);
            } else {
                monthlyBillsNeed = Number(obligation?.total_monthly_needed ?? 0) || 0;
                const from = String(obligation?.currency_code ?? currencyCode).toUpperCase();
                if (monthlyBillsNeed > 0 && from !== currencyCode.toUpperCase()) {
                    const converted = await convertMajorDebt(monthlyBillsNeed, from, currencyCode);
                    if (!converted) throw new Error(`Could not convert obligations from ${from}`);
                    monthlyBillsNeed = converted.converted;
                }
            }

            const audit = auditSpending(normalizedRows, {
                monthlyIncome,
                currencySymbol,
                currencyCode,
                analysisStart: windowStart.toISOString(),
                analysisEnd: now.toISOString(),
            });

            if (session !== sessionRef.current) return;
            if (!audit.hasData) {
                setSuggestNote([{ text: BUILD_FROM_SPENDING_NOTES.noHistory }]);
                return;
            }

            const hasExistingPlan = Object.values(startingLimits).some((amount) => Number(amount) > 0);
            if (!audit.hasSufficientData && !hasExistingPlan) {
                setSuggestNote([audit.transactionCount === 1
                    ? { text: BUILD_FROM_SPENDING_NOTES.needMoreHistoryOne }
                    : { text: BUILD_FROM_SPENDING_NOTES.needMoreHistory, tokens: { '{count}': String(audit.transactionCount) } }]);
                return;
            }

            const personalGoals = goals.filter((goal) => !goal.is_shared);
            const convertedGoalNeeds = await Promise.all(personalGoals.map(async (goal) => {
                const amount = computeMonthlyGoalContribution(goal, now.toISOString());
                const from = String(goal.currency_code ?? currencyCode).toUpperCase();
                if (amount <= 0 || from === currencyCode.toUpperCase()) return amount;
                const converted = await convertMajorDebt(amount, from, currencyCode);
                if (!converted) throw new Error(`Could not convert goal from ${from}`);
                return converted.converted;
            }));

            const budget = buildBudgetFromAudit(audit, {
                currencySymbol,
                currencyCode,
                currentBudgets: startingLimits,
                monthlyBillsNeed,
                // Subscriptions already signed up for are a floor, never a cut.
                committedMonthly: await loadCommittedMonthly(user.id, currencyCode),
                monthlyObligationFloors,
                // Shared goals expose the group's full target but not this
                // member's promised share, so only personal requirements can be
                // protected without inventing an allocation.
                monthlyGoalsNeed: convertedGoalNeeds.reduce((sum, amount) => sum + amount, 0),
                // Build starts from the limits they set, as Rebalance does.
                keepSavedLimits: hasExistingPlan,
            });
            if (session !== sessionRef.current) return;

            // Never suggest an impossible plan by pretending fixed essentials
            // cost less than they do. Keep the form and explain the gap.
            // Signed-up bills are never cut, so they can push a plan past income too.
            if (audit.income > 0 && budget.needs.amount + budget.wants.amount > audit.income + 0.01) {
                setSuggestNote(budget.adviceParts);
                return;
            }

            const limits = budgetToCategoryLimits(budget);
            const next: Record<string, number> = {};
            CATEGORY_NAMES.forEach((name) => { next[name] = roundMoney(limits[name] ?? 0, currencyCode); });
            setSuggestion({ limits: next, note: budget.adviceParts });
        } catch (e) {
            if (session !== sessionRef.current) return;
            console.error('[EditBudget] suggest from spending failed', e);
            setSuggestNote([{ text: BUILD_FROM_SPENDING_NOTES.failed }]);
        } finally {
            if (session === sessionRef.current) setBuilding(false);
        }
    };

    const handleUseSuggestion = () => {
        if (!suggestion) return;
        setDrafts((prev) => applySuggestion(prev, suggestionLines(draftsToLimits(prev, currencyCode).limits, suggestion.limits, CATEGORY_NAMES), currencyCode));
        setSuggestion(null);
        setSuggestionApplied(true);
    };

    // ── Save ─────────────────────────────────────────────────────────────────
    const handleSaveAll = async () => {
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

    const suggestNoteText = suggestNote ? fillBuildNote(suggestNote, translateUiString) : null;
    const suggestionNoteText = suggestion ? fillBuildNote(suggestion.note, translateUiString) : null;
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
                                        {suggestion ? (
                                            <View style={styles.previewCard}>
                                                {suggestionPreview.length === 0 ? (
                                                    <Text style={styles.previewHeading}>Your limits already match your spending.</Text>
                                                ) : (
                                                    <>
                                                        <Text style={styles.previewHeading} translate={false}>
                                                            {suggestionPreview.length === 1
                                                                ? translateUiString('1 suggested change')
                                                                : tr('{count} suggested changes', { '{count}': String(suggestionPreview.length) })}
                                                        </Text>
                                                        {suggestionPreview.map((line) => (
                                                            <View key={line.category} style={styles.previewRow}>
                                                                <Text style={styles.previewName}>{line.category}</Text>
                                                                <Text style={styles.previewAmounts} translate={false}>
                                                                    {`${money(line.from)} → ${money(line.to)}`}
                                                                </Text>
                                                            </View>
                                                        ))}
                                                    </>
                                                )}
                                                {suggestionNoteText ? <Text style={styles.previewNote}>{suggestionNoteText}</Text> : null}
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
                                                    <Text style={styles.previewNote}>Suggestions added. Check them, then tap Save budget.</Text>
                                                )}
                                                {suggestNoteText ? (
                                                    <View style={styles.adviceCard} accessible accessibilityLabel={suggestNoteText}>
                                                        <Text style={styles.adviceText}>{suggestNoteText}</Text>
                                                    </View>
                                                ) : null}
                                                <Pressable
                                                    ph-label="budget.build-from-spending"
                                                    onPress={handleSuggest}
                                                    disabled={building}
                                                    style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed, building && styles.disabled]}
                                                    accessibilityRole="button"
                                                    accessibilityState={{ busy: building, disabled: building }}
                                                >
                                                    {building ? (
                                                        <ActivityIndicator size="small" color={C.emeraldLight} />
                                                    ) : (
                                                        <>
                                                            <Sparkles size={16} color={C.emeraldLight} />
                                                            <Text style={styles.outlineBtnText}>Get suggestions</Text>
                                                        </>
                                                    )}
                                                </Pressable>
                                            </>
                                        )}
                                    </Disclosure>
                                </View>
                            </View>
                        </ScrollView>

                        {/* Always on screen — the keyboard avoider lifts it above
                            the keyboard, so Save budget is reachable mid-edit. */}
                        <View style={[styles.footer, keyboardVisible && styles.footerKeyboard]}>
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
                                onPress={handleSaveAll}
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
        color: C.text,
        fontSize: 13,
        fontFamily: 'JetBrainsMono_700Bold',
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
