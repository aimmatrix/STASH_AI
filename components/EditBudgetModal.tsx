import { Check, ChevronRight, Sparkles, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { CATEGORIES } from '../constants/Categories';
import { formatMoney, roundMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { loadCommittedMonthly } from '../lib/budgetCommitments';
import { auditSpending, bucketForCategory, budgetObligationFloors, buildBudgetFromAudit, budgetToCategoryLimits, BUILD_FROM_SPENDING_NOTES, fillBuildNote, type AuditTransaction, type Bucket, type BuildNotePart } from '../lib/spendingAudit';
import { canonicalizeBudgetCategory, canonicalizeTransactionCategory, isCanonicalBudgetCategory, splitBudgetBySpendable } from '../lib/budgetCategories';
import { weeklyFromMonthly } from '../lib/budgetPeriod';
import { computeMonthlyGoalContribution, type GoalLite } from '../lib/budgetRestructure';
import { convertMajorDebt } from '../lib/splitBillConversion';
import { isCountableSpend, isForeignLinkedTxn } from '../lib/transactionFilters';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { translateUiString } from '../lib/i18n/translationStore';
import { useTranslation } from '../context/LanguageContext';

interface EditBudgetModalProps {
    visible: boolean;
    onClose: () => void;
    monthlyBudget: number; // Current total for fallback
    currencySymbol: string;
    currencyCode: string;
    onUpdateBudget: (newBudget: number) => Promise<boolean>;
    /** Phase 3 restructure: seed the form with PROPOSED limits (canonical) for
     *  the user to review + approve, instead of fetching their saved ones. */
    proposedCategoryLimits?: Record<string, number>;
    /** One-line "why" banner shown above the categories when proposing. */
    proposalRationale?: string;
    /** Called after a successful save so the dashboard can refetch the new
     *  category budgets (otherwise the saved limits look like they "didn't apply"). */
    onSaved?: () => void;
    goals?: (GoalLite & { is_shared?: boolean; currency_code?: string | null })[];
}

// Categories imported from constants/Categories.ts

// Design palette (Claude Design — "Stash AI budget editor sheet").
const C = {
    sheet: '#1F2937',
    panel: '#111827',
    well: '#0F1116',
    hairline: '#1F2937',
    stroke: '#374151',
    text: '#F9FAFB',
    muted: '#9CA3AF',
    dim: '#666666',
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

export function EditBudgetModal({ visible, onClose, monthlyBudget, currencySymbol, currencyCode, onUpdateBudget, proposedCategoryLimits, proposalRationale, onSaved, goals = [] }: EditBudgetModalProps) {
    const { user } = useAuth();
    // Mode-aware copy: a no-paycheck user sees "How far does your money need to
    // stretch?" instead of "Edit Monthly Budget".
    const { tm } = useTranslation();
    const [categoryLimits, setCategoryLimits] = useState<Record<string, number>>({});
    // Legacy freeform rows (pre-canonicalizer AI budgets, e.g. "Rent/Mortgage")
    // found on load. Their values are folded into the canonical inputs above;
    // saving deletes the freeform rows so the account self-heals.
    const [legacyCategoryNames, setLegacyCategoryNames] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [building, setBuilding] = useState(false);
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    // Build from spending's note as translatable sentences, or a rebalance
    // rationale the card already translated.
    const [auditNote, setAuditNote] = useState<BuildNotePart[] | string | null>(null);
    // True once "Build from spending" has actually rewritten the form. Drives the
    // CTA's applied state (and moves the advice text inside the card).
    const [builtFromSpending, setBuiltFromSpending] = useState(false);
    const [focusedCategory, setFocusedCategory] = useState<string | null>(null);
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    // Last complete calendar month's real spend per canonical category. Powers
    // the per-row usage bar ("is this limit anywhere near what I actually
    // spend?"). Best-effort: a failure leaves the bars off, never blocks editing.
    const [lastMonthSpend, setLastMonthSpend] = useState<Record<string, number>>({});

    // Initialize or Fetch Data
    useEffect(() => {
        if (visible) {
            setBuiltFromSpending(false);
            loadCategoryBudgets();
            loadLastMonthSpend();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Keyboard Listeners
    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const showSubscription = Keyboard.addListener(showEvent, () => {
            setKeyboardVisible(true);
        });
        const hideSubscription = Keyboard.addListener(hideEvent, () => {
            setKeyboardVisible(false);
        });

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    const loadCategoryBudgets = async () => {
        setLoading(true);
        setAuditNote(null);

        // Phase 3: opened with a restructure proposal → seed the form with the
        // PROPOSED limits (not the saved ones) so the user reviews + approves.
        // Nothing is written until they tap Save (handleSaveAll), so this stays
        // strictly propose-and-approve.
        if (proposedCategoryLimits) {
            const limits: Record<string, number> = {};
            CATEGORIES.forEach((c) => { limits[c.name] = 0; });
            Object.entries(proposedCategoryLimits).forEach(([cat, amt]) => {
                if (isCanonicalBudgetCategory(cat)) limits[cat] = Math.max(0, Math.round(Number(amt) || 0));
            });
            setCategoryLimits(limits);
            setLegacyCategoryNames([]);
            if (proposalRationale) setAuditNote(proposalRationale);
            if (user) {
                try {
                    const { data: profile } = await supabase
                        .from('profiles').select('monthly_income').eq('id', user.id).maybeSingle();
                    setMonthlyIncome(Math.max(0, Number(profile?.monthly_income) || 0));
                } catch { /* income is only used for on-screen ratios */ }
            }
            setLoading(false);
            return;
        }

        if (!user) {
            setLoading(false);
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

            setMonthlyIncome(Math.max(0, Number(profile?.monthly_income) || 0));

            const limits: Record<string, number> = {};

            // Initialize with 0
            CATEGORIES.forEach(c => limits[c.name] = 0);

            // Fold every row onto its canonical category. Legacy freeform rows
            // (old AI budgets like "Dining Out & Takeaways") would otherwise be
            // invisible here — not rendered, yet silently re-saved and counted
            // in the total. Folding makes them visible/editable; they're pruned
            // on save.
            const legacy: string[] = [];
            if (data && !error && data.length > 0) {
                data.forEach((item: any) => {
                    const canon = canonicalizeBudgetCategory(item.category_name);
                    limits[canon] = (limits[canon] || 0) + (Number(item.monthly_limit) || 0);
                    if (!isCanonicalBudgetCategory(item.category_name)) legacy.push(item.category_name);
                });
            }

            setLegacyCategoryNames(legacy);
            setCategoryLimits(limits);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    // ── Last complete calendar month's spend, per canonical category ──────────
    // Deliberately the PREVIOUS month, not the current one: mid-month a partial
    // total would make every category look comfortably under its limit. Uses the
    // same countable-spend rules as the dashboard so the bar can't disagree with
    // the numbers shown elsewhere.
    const loadLastMonthSpend = async () => {
        setLastMonthSpend({});
        if (!user) return;
        try {
            const now = new Date();
            const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            const end = new Date(now.getFullYear(), now.getMonth(), 1);
            const pageSize = 1000;
            const totals: Record<string, number> = {};

            for (let from = 0; ; from += pageSize) {
                const { data, error } = await supabase
                    .from('transactions')
                    .select('id, amount, category, merchant, description, bank_account_id, is_verified, currency_code, type, exclude_from_budget')
                    .eq('user_id', user.id)
                    .gte('created_at', start.toISOString())
                    .lt('created_at', end.toISOString())
                    .order('created_at', { ascending: true })
                    .order('id', { ascending: true })
                    .range(from, from + pageSize - 1);
                if (error) throw error;

                (data ?? []).forEach((t: any) => {
                    // Same two exclusions the budget builder applies: raw foreign
                    // major-unit amounts aren't in the home currency, and an
                    // unreviewed linked category shouldn't set expectations.
                    if (isForeignLinkedTxn(t, currencyCode)) return;
                    if (t.bank_account_id && t.is_verified === false) return;
                    if (!isCountableSpend(t)) return;
                    const category = canonicalizeTransactionCategory(t.category || 'Other');
                    totals[category] = (totals[category] ?? 0) + Math.abs(Number(t.amount) || 0);
                });

                if (!data || data.length < pageSize) break;
            }

            setLastMonthSpend(totals);
        } catch (e) {
            // Non-fatal: the usage bars simply don't render.
            console.warn('[EditBudget] last-month spend lookup failed', e);
        }
    };

    // ── Build a budget from the user's REAL spending ──────────────────────────
    // Uses up to twelve calendar months of spending from when they started
    // logging, plus the current partial month, then pre-fills a plan. With a
    // saved plan it STARTS from what they set (keepSavedLimits): each line is
    // the larger of their limit and what they spend, raised to signed-up
    // subscriptions, and lowered only when income can't cover it. Logging less
    // is not evidence of spending less (most spending is logged by hand). Fixed
    // existing costs, obligations and deadline goals are protected; the user
    // still approves every change.
    const handleBuildFromSpending = async () => {
        if (!user || building) return;
        Keyboard.dismiss();
        setBuilding(true);
        setAuditNote(null);
        setBuiltFromSpending(false);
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

            if (!audit.hasData) {
                setAuditNote([{ text: BUILD_FROM_SPENDING_NOTES.noHistory }]);
                return;
            }

            const hasExistingPlan = Object.values(categoryLimits).some((amount) => Number(amount) > 0);
            if (!audit.hasSufficientData && !hasExistingPlan) {
                setAuditNote([audit.transactionCount === 1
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
                currentBudgets: categoryLimits,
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

            // Never pre-fill an impossible plan by pretending fixed essentials
            // cost less than they do. Keep the existing form and explain the gap.
            // Signed-up bills are never cut, so they can push a plan past income too.
            if (audit.income > 0 && budget.needs.amount + budget.wants.amount > audit.income + 0.01) {
                setAuditNote(budget.adviceParts);
                return;
            }

            const limits = budgetToCategoryLimits(budget);

            const next: Record<string, number> = {};
            CATEGORIES.forEach(c => { next[c.name] = roundMoney(limits[c.name] ?? 0, currencyCode); });
            setCategoryLimits(next);
            setAuditNote(budget.adviceParts);
            setBuiltFromSpending(true);
        } catch (e) {
            console.error('[EditBudget] build from spending failed', e);
            setAuditNote([{ text: BUILD_FROM_SPENDING_NOTES.failed }]);
        } finally {
            setBuilding(false);
        }
    };

    const handleLimitChange = (category: string, text: string) => {
        // Allow a comma so EU-locale decimal keys aren't dropped; parseMoneyInput
        // resolves "12,50" -> 12.5 (not 1250). See parseMoneyInput.
        const cleanText = text.replace(/[^0-9.,]/g, '');
        const value = parseMoneyInput(cleanText, currencyCode);
        setCategoryLimits(prev => ({
            ...prev,
            [category]: isNaN(value) ? 0 : value
        }));
    };

    const handleSaveAll = async () => {
        Keyboard.dismiss();
        if (!user) return;
        setSaving(true);

        try {
            // 1. Prune legacy freeform rows BEFORE writing canonical values —
            // their amounts are already folded into categoryLimits, so leaving
            // them behind would double-count on the next load. Delete-first
            // ordering: if the upsert below then fails, retrying the save
            // re-runs both steps (legacy state is only cleared on full success);
            // upsert-first would instead persist doubled values on a re-save.
            if (legacyCategoryNames.length > 0) {
                const { error: legacyError } = await supabase
                    .from('category_budgets')
                    .delete()
                    .eq('user_id', user.id)
                    .in('category_name', legacyCategoryNames);
                if (legacyError) throw legacyError;
            }

            // 2. Upsert Category Budgets
            const updates = Object.entries(categoryLimits).map(([category, amount]) => ({
                user_id: user.id,
                category_name: category,
                monthly_limit: amount
            }));

            const { error: catError } = await supabase
                .from('category_budgets')
                .upsert(updates, { onConflict: 'user_id, category_name' });

            if (catError) throw catError;
            setLegacyCategoryNames([]);

            // 3. Update Total Budget in Profile via props callback.
            // monthly_budget = spendable budget (needs + wants); Savings is a
            // goal, not spendable, and including it would inflate safe-to-spend.
            // Shared splitter keeps this in lockstep with the dashboard/weekly card.
            const { spendable: spendableBudget } = splitBudgetBySpendable(categoryLimits);
            const success = await onUpdateBudget(spendableBudget);

            if (success) {
                // Refetch the dashboard so the new per-category limits show
                // immediately (onUpdateBudget only writes profiles.monthly_budget).
                onSaved?.();
                onClose();
            }
        } catch (error) {
            console.error('Error saving budgets:', error);
            alert('Failed to save budgets. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const money = (amount: number) => formatMoney(amount, currencyCode as CurrencyCode);

    // The headline is TOTAL budgeted — every category the user allocated,
    // Savings included, because that is what the rows on screen add up to.
    // profiles.monthly_budget still receives only the SPENDABLE half on save
    // (Savings is a goal, not a spending ceiling).
    const { spendable: spendableBudget, total: totalBudget } = splitBudgetBySpendable(categoryLimits);
    const hasIncome = monthlyIncome > 0;
    const unallocated = monthlyIncome - totalBudget;
    const overIncome = hasIncome && unallocated < 0;
    const accent = overIncome ? C.amber : C.emerald;
    const budgetedPct = hasIncome ? Math.max(0, Math.min(100, (Math.min(totalBudget, monthlyIncome) / monthlyIncome) * 100)) : 0;
    const leftPct = Math.max(0, 100 - budgetedPct);

    const renderRow = (categoryName: string, emoji: string) => {
        const amount = categoryLimits[categoryName] || 0;
        const isFocused = focusedCategory === categoryName;
        const spend = lastMonthSpend[categoryName] ?? 0;
        // With no limit set there is nothing to fill against — an empty track
        // next to "£224 last mo" reads as "you spend here, you budgeted nothing",
        // which is the truth. A full green bar would imply they were on target.
        const overspent = amount > 0 && spend > amount;
        const usagePct = amount > 0 ? Math.min(100, (spend / amount) * 100) : 0;

        return (
            <View
                key={categoryName}
                style={[styles.row, isFocused && styles.rowFocused]}
            >
                <View style={styles.rowTop}>
                    <View style={styles.emojiTile}>
                        <Text style={styles.emoji}>{emoji}</Text>
                    </View>
                    <View style={styles.rowLabels}>
                        <Text style={styles.categoryName} numberOfLines={1}>{categoryName}</Text>
                        <Text style={styles.weeklyText}>
                            {amount > 0
                                ? `≈ ${money(weeklyFromMonthly(amount))}/wk`
                                : 'No budget set'}
                        </Text>
                    </View>

                    <View style={styles.inputWrapper}>
                        {/* Sits inside the field's padding — must never eat a tap
                            aimed at the input behind it. */}
                        <Text
                            pointerEvents="none"
                            style={[styles.currencyPrefix, isFocused && styles.currencyPrefixFocused]}
                        >
                            {currencySymbol}
                        </Text>
                        <TextInput
                            style={[
                                styles.input,
                                { paddingLeft: 14 + currencySymbol.length * 8 },
                                isFocused && styles.inputFocused,
                            ]}
                            value={amount > 0 ? amount.toString() : ''}
                            onChangeText={(text) => handleLimitChange(categoryName, text)}
                            placeholder="0"
                            placeholderTextColor="#3A3A3A"
                            keyboardType="decimal-pad"
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                            onFocus={() => setFocusedCategory(categoryName)}
                            onBlur={() => setFocusedCategory((current) => (current === categoryName ? null : current))}
                            accessibilityLabel={`${categoryName} ${translateUiString('monthly budget limit, in')} ${currencySymbol}`}
                        />
                    </View>
                </View>

                {spend > 0 && (
                    <View style={styles.usageRow}>
                        <View style={styles.usageTrack}>
                            <View
                                style={[
                                    styles.usageFill,
                                    { width: `${usagePct}%`, backgroundColor: overspent ? C.amber : 'rgba(16,185,129,0.75)' },
                                ]}
                            />
                        </View>
                        <Text style={[styles.usageLabel, overspent && styles.usageLabelHot]}>
                            {money(spend)} last mo
                        </Text>
                    </View>
                )}
            </View>
        );
    };

    // Filled after translation: a note with amounts in it never matches a key.
    const auditNoteText = auditNote === null ? null
        : typeof auditNote === 'string' ? auditNote : fillBuildNote(auditNote, translateUiString);

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.grabber} />

                <View style={styles.header}>
                    {/* Two lines: the no-paycheck variant ("How far does your money
                        need to stretch?") is a full sentence and clipped at one. */}
                    <Text style={styles.title} numberOfLines={2}>{tm('budget_edit_title')}</Text>
                    <Pressable
                        onPress={onClose}
                        hitSlop={16}
                        style={styles.closeBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                    >
                        <X size={16} color={C.muted} />
                    </Pressable>
                </View>

                {loading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color={C.emerald} />
                    </View>
                ) : (
                    <View style={{ flex: 1 }}>
                        {/* Summary stays pinned above the list: the whole point of
                            this sheet is watching the total move as you type. */}
                        <View style={styles.summaryWrap}>
                            <View style={[
                                styles.summaryCard,
                                {
                                    backgroundColor: overIncome ? 'rgba(245,158,11,0.07)' : 'rgba(16,185,129,0.07)',
                                    borderColor: overIncome ? 'rgba(245,158,11,0.32)' : 'rgba(16,185,129,0.28)',
                                },
                            ]}>
                                <View style={styles.summaryTop}>
                                    <View style={styles.summaryLeft}>
                                        <Text style={styles.eyebrow}>TOTAL BUDGETED</Text>
                                        {/* Keyed by content: on Fabric an auto-fit Text
                                            that has shrunk once never grows back, so a
                                            long total would permanently shrink the
                                            headline. Remounting per value avoids it. */}
                                        <Text
                                            key={money(totalBudget)}
                                            style={[styles.summaryTotal, { color: overIncome ? C.amberLight : C.emeraldLight }]}
                                            numberOfLines={1}
                                            adjustsFontSizeToFit
                                            minimumFontScale={0.6}
                                        >
                                            {money(totalBudget)}
                                        </Text>
                                        {hasIncome && (
                                            <Text style={styles.summarySub}>
                                                of <Text style={styles.summarySubMono}>{money(monthlyIncome)}</Text> income
                                            </Text>
                                        )}
                                    </View>

                                    {hasIncome && (
                                        <View style={styles.summaryRight}>
                                            <View style={[
                                                styles.pill,
                                                {
                                                    backgroundColor: overIncome ? 'rgba(245,158,11,0.12)' : 'rgba(16,185,129,0.12)',
                                                    borderColor: overIncome ? 'rgba(245,158,11,0.35)' : 'rgba(167,243,208,0.25)',
                                                },
                                            ]}>
                                                <Text style={[styles.pillText, { color: overIncome ? C.amberLight : C.mint }]}>
                                                    {money(Math.abs(unallocated))}
                                                </Text>
                                            </View>
                                            <Text style={styles.pillCaption}>
                                                {overIncome ? 'over income' : 'unallocated'}
                                            </Text>
                                        </View>
                                    )}
                                </View>

                                {hasIncome && (
                                    <>
                                        <View style={styles.allocTrack}>
                                            <View style={{ width: `${budgetedPct}%`, backgroundColor: accent }} />
                                            {!overIncome && (
                                                <View style={{ width: `${leftPct}%`, backgroundColor: 'rgba(167,243,208,0.35)' }} />
                                            )}
                                        </View>
                                        <View style={styles.allocLabels}>
                                            <Text style={styles.allocLabel}>
                                                BUDGETED {Math.round((totalBudget / monthlyIncome) * 100)}%
                                            </Text>
                                            <Text style={styles.allocLabel}>
                                                {overIncome
                                                    ? 'NOTHING LEFT'
                                                    : `UNALLOCATED ${Math.round((unallocated / monthlyIncome) * 100)}%`}
                                            </Text>
                                        </View>
                                    </>
                                )}
                            </View>
                        </View>

                        <KeyboardAvoidingView
                            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                            style={{ flex: 1 }}
                        >
                            <ScrollView
                                style={styles.scrollView}
                                contentContainerStyle={styles.scrollContent}
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                            >
                                <Pressable
                                    ph-label="budget.build-from-spending"
                                    style={[
                                        styles.buildCard,
                                        {
                                            backgroundColor: builtFromSpending ? 'rgba(16,185,129,0.14)' : 'rgba(16,185,129,0.08)',
                                            borderColor: builtFromSpending ? 'rgba(16,185,129,0.55)' : 'rgba(16,185,129,0.35)',
                                        },
                                        building && styles.buildCardDisabled,
                                    ]}
                                    onPress={handleBuildFromSpending}
                                    disabled={building}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Build budget from my recent spending')}
                                    accessibilityHint={translateUiString('Audits up to 12 months of transactions and fills in realistic category limits with a savings target')}
                                >
                                    <View style={styles.buildIconTile}>
                                        <Sparkles size={17} color={C.emeraldLight} />
                                    </View>
                                    <View style={styles.buildTextCol}>
                                        <Text style={styles.buildTitle}>
                                            {builtFromSpending ? 'Budget built from your spending' : 'Build from spending'}
                                        </Text>
                                        <Text style={styles.buildBody}>
                                            {builtFromSpending && auditNoteText
                                                ? auditNoteText
                                                : 'Stash sets each category from how you actually spend — takes a second.'}
                                        </Text>
                                    </View>
                                    <View style={styles.buildChevron}>
                                        {building ? (
                                            <ActivityIndicator size="small" color={C.emeraldLight} />
                                        ) : builtFromSpending ? (
                                            <Check size={17} color={C.emeraldLight} />
                                        ) : (
                                            <ChevronRight size={18} color={C.emeraldLight} />
                                        )}
                                    </View>
                                </Pressable>

                                {/* Advice that ISN'T an applied build (errors, "not
                                    enough history", a restructure rationale) keeps
                                    its own card — the CTA above must not claim the
                                    form changed when it didn't. */}
                                {auditNoteText && !builtFromSpending ? (
                                    <View style={styles.noteCard} accessible accessibilityLabel={auditNoteText}>
                                        <Text style={styles.noteText}>{auditNoteText}</Text>
                                    </View>
                                ) : null}

                                {GROUPS.map(({ bucket, label }) => {
                                    const cats = CATEGORIES.filter((c) => bucketForCategory(c.name) === bucket);
                                    if (cats.length === 0) return null;
                                    const groupTotal = cats.reduce((sum, c) => sum + (categoryLimits[c.name] || 0), 0);
                                    return (
                                        <View key={bucket} style={styles.group}>
                                            <View style={styles.groupHeader}>
                                                <Text style={styles.eyebrow}>{label}</Text>
                                                <Text style={styles.groupTotal}>{money(groupTotal)}</Text>
                                            </View>
                                            <View style={styles.groupRows}>
                                                {cats.map((c) => renderRow(c.name, c.emoji))}
                                            </View>
                                        </View>
                                    );
                                })}

                                <Text style={styles.disclaimer}>
                                    Limits apply from now on — this month&apos;s spending still counts toward them.
                                </Text>
                            </ScrollView>

                            {/* Footer with Total and Save */}
                            {!keyboardVisible && (
                                <View style={styles.footer}>
                                    <View style={styles.footerMeta}>
                                        <Text
                                            style={[
                                                styles.footerNote,
                                                { color: overIncome ? C.amberLight : hasIncome ? C.mint : C.muted },
                                            ]}
                                            numberOfLines={1}
                                        >
                                            {hasIncome
                                                ? overIncome
                                                    ? `${money(Math.abs(unallocated))} over income`
                                                    : `${money(unallocated)} unallocated`
                                                : tm('budget_total_to_spend')}
                                        </Text>
                                        <Text style={styles.footerRatio} numberOfLines={1}>
                                            {hasIncome ? `${money(totalBudget)} / ${money(monthlyIncome)}` : money(spendableBudget)}
                                        </Text>
                                    </View>
                                    <Pressable
                                        ph-label="budget.save"
                                        style={({ pressed }) => [
                                            styles.saveBtn,
                                            { backgroundColor: accent },
                                            pressed && styles.saveBtnPressed,
                                            saving && styles.saveBtnDisabled,
                                        ]}
                                        onPress={handleSaveAll}
                                        disabled={saving}
                                        accessibilityRole="button"
                                        accessibilityLabel="Save budget"
                                    >
                                        {saving ? (
                                            <ActivityIndicator color="#000" />
                                        ) : (
                                            <Text style={styles.saveBtnText}>Save budget</Text>
                                        )}
                                    </Pressable>
                                </View>
                            )}
                        </KeyboardAvoidingView>

                        {/* Android Accessory View - Absolute Positioned */}
                        {Platform.OS === 'android' && keyboardVisible && (
                            <View style={styles.androidAccessory}>
                                <Pressable onPress={() => Keyboard.dismiss()} style={styles.accessoryButton}>
                                    <Text style={styles.accessoryText}>Done</Text>
                                </Pressable>
                            </View>
                        )}
                    </View>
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
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 14,
    },
    title: {
        flex: 1,
        fontSize: 20,
        lineHeight: 25,
        fontWeight: '700',
        color: C.text,
        letterSpacing: -0.2,
        fontFamily: 'Inter_700Bold',
    },
    closeBtn: {
        width: 30,
        height: 30,
        borderRadius: 999,
        backgroundColor: C.panel,
        borderWidth: 1,
        borderColor: C.stroke,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },

    // ── Summary ──────────────────────────────────────────────────────────────
    summaryWrap: {
        paddingHorizontal: 20,
        paddingBottom: 16,
    },
    summaryCard: {
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 13,
    },
    summaryTop: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 16,
    },
    summaryLeft: {
        flex: 1,
        minWidth: 0,
    },
    eyebrow: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: C.muted,
        fontFamily: 'Inter_700Bold',
    },
    summaryTotal: {
        marginTop: 7,
        fontSize: 32,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    summarySub: {
        marginTop: 8,
        fontSize: 12.5,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
    },
    summarySubMono: {
        color: C.muted,
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 12.5,
    },
    summaryRight: {
        alignItems: 'flex-end',
        gap: 8,
        paddingTop: 2,
    },
    pill: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
    },
    pillText: {
        fontSize: 13,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    pillCaption: {
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.4,
        color: C.dim,
        fontFamily: 'Inter_600SemiBold',
    },
    allocTrack: {
        marginTop: 14,
        height: 6,
        borderRadius: 999,
        backgroundColor: C.well,
        overflow: 'hidden',
        flexDirection: 'row',
    },
    allocLabels: {
        marginTop: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    allocLabel: {
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.4,
        color: C.dim,
        fontFamily: 'Inter_600SemiBold',
    },

    // ── List ─────────────────────────────────────────────────────────────────
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 28,
    },
    buildCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 13,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
    },
    buildCardDisabled: {
        opacity: 0.7,
    },
    buildIconTile: {
        width: 34,
        height: 34,
        borderRadius: 11,
        backgroundColor: 'rgba(16,185,129,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    buildTextCol: {
        flex: 1,
        minWidth: 0,
    },
    buildTitle: {
        fontSize: 14.5,
        fontWeight: '600',
        color: C.text,
        letterSpacing: -0.1,
        fontFamily: 'Inter_600SemiBold',
    },
    buildBody: {
        marginTop: 3,
        fontSize: 12,
        lineHeight: 17,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
    },
    buildChevron: {
        width: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    noteCard: {
        marginTop: 10,
        backgroundColor: 'rgba(245,158,11,0.09)',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.28)',
        borderRadius: 12,
        padding: 13,
    },
    noteText: {
        color: '#FDE68A',
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    group: {
        marginTop: 22,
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
        paddingBottom: 13,
        borderRadius: 14,
        backgroundColor: 'rgba(17,24,39,0.55)',
        borderWidth: 1,
        borderColor: C.hairline,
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
    weeklyText: {
        marginTop: 2,
        color: C.dim,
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
        paddingVertical: 9,
        paddingRight: 12,
        borderRadius: 12,
        backgroundColor: '#000',
        borderWidth: 1,
        borderColor: '#222222',
        color: C.text,
        fontSize: 15,
        fontFamily: 'JetBrainsMono_700Bold',
        textAlign: 'right',
    },
    inputFocused: {
        borderColor: C.emerald,
    },
    usageRow: {
        marginTop: 11,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
    },
    usageTrack: {
        flex: 1,
        height: 3,
        borderRadius: 999,
        backgroundColor: C.well,
        overflow: 'hidden',
    },
    usageFill: {
        height: '100%',
        borderRadius: 999,
    },
    usageLabel: {
        fontSize: 11,
        letterSpacing: 0.2,
        color: C.dim,
        fontFamily: 'Inter_500Medium',
    },
    usageLabelHot: {
        color: C.amberLight,
    },
    disclaimer: {
        marginTop: 18,
        textAlign: 'center',
        fontSize: 11.5,
        lineHeight: 17,
        color: C.dim,
        paddingHorizontal: 18,
        fontFamily: 'Inter_400Regular',
    },

    // ── Footer ───────────────────────────────────────────────────────────────
    footer: {
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        borderTopWidth: 1,
        borderTopColor: C.stroke,
        backgroundColor: C.sheet,
    },
    footerMeta: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 2,
        paddingBottom: 10,
    },
    footerNote: {
        flexShrink: 1,
        fontSize: 12.5,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    footerRatio: {
        fontSize: 12.5,
        color: C.dim,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    saveBtn: {
        paddingVertical: 15,
        borderRadius: 12,
        alignItems: 'center',
    },
    saveBtnPressed: {
        opacity: 0.9,
        transform: [{ scale: 0.985 }],
    },
    saveBtnDisabled: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#000',
        fontSize: 15.5,
        fontWeight: '700',
        letterSpacing: -0.1,
        fontFamily: 'Inter_700Bold',
    },
    androidAccessory: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#1A1A1A',
        padding: 12,
        alignItems: 'flex-end',
        borderTopWidth: 1,
        borderTopColor: '#333',
        zIndex: 100,
    },
    accessoryButton: {
        paddingHorizontal: 16,
    },
    accessoryText: {
        color: C.emerald,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
