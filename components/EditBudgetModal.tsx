import { Sparkles, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { CATEGORIES, CATEGORY_COLORS } from '../constants/Categories';
import { formatMoney, roundMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { auditSpending, buildBudgetFromAudit, budgetToCategoryLimits, type AuditTransaction } from '../lib/spendingAudit';
import { canonicalizeBudgetCategory, isCanonicalBudgetCategory, splitBudgetBySpendable } from '../lib/budgetCategories';
import { fetchCategorySpend30d } from '../lib/categorySpend30d';
import { computeMonthlyGoalContribution, type GoalLite } from '../lib/budgetRestructure';
import { convertMajorDebt } from '../lib/splitBillConversion';
import { isForeignLinkedTxn } from '../lib/transactionFilters';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { translateUiString } from '../lib/i18n/translationStore';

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
    /** Dashboard monthly income (prefers actual-income-from-accounts over the
     *  raw profile column — see app/(tabs)/index.tsx) for the allocation
     *  summary card's "{allocated} / {total}" line. When omitted or 0 the
     *  card falls back to showing "Allocated: {amount}" only. */
    monthlyIncome?: number;
}

// Categories imported from constants/Categories.ts

export function EditBudgetModal({ visible, onClose, monthlyBudget, currencySymbol, currencyCode, onUpdateBudget, proposedCategoryLimits, proposalRationale, onSaved, goals = [], monthlyIncome }: EditBudgetModalProps) {
    const { user } = useAuth();
    const [categoryLimits, setCategoryLimits] = useState<Record<string, number>>({});
    // Legacy freeform rows (pre-canonicalizer AI budgets, e.g. "Rent/Mortgage")
    // found on load. Their values are folded into the canonical inputs above;
    // saving deletes the freeform rows so the account self-heals.
    const [legacyCategoryNames, setLegacyCategoryNames] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [building, setBuilding] = useState(false);
    // Fetched from profiles.monthly_income — used only as a fallback for the
    // allocation summary (when the parent doesn't pass `monthlyIncome`) and
    // for "Build from my spending"'s audit. Distinct from the `monthlyIncome`
    // PROP (dashboard-derived, preferred) to avoid shadowing it.
    const [auditMonthlyIncome, setAuditMonthlyIncome] = useState(0);
    const [auditNote, setAuditNote] = useState<string | null>(null);
    const [focusedCategory, setFocusedCategory] = useState<string | null>(null);
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    // Real per-category spend over the trailing 30 days, for the row hints
    // ("Last 30 days: £131"). Loaded once per modal open.
    const [categorySpend30d, setCategorySpend30d] = useState<Record<string, number> | null>(null);
    const [spend30dLoading, setSpend30dLoading] = useState(true);
    const [spend30dError, setSpend30dError] = useState(false);

    // Initialize or Fetch Data
    useEffect(() => {
        if (visible) {
            loadCategoryBudgets();
            loadCategorySpend30d();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const loadCategorySpend30d = async () => {
        if (!user) {
            setSpend30dLoading(false);
            return;
        }
        setSpend30dLoading(true);
        setSpend30dError(false);
        try {
            const spend = await fetchCategorySpend30d(user.id, currencyCode);
            setCategorySpend30d(spend);
        } catch (e) {
            console.error('[EditBudget] category spend (30d) failed', e);
            setSpend30dError(true);
        } finally {
            setSpend30dLoading(false);
        }
    };

    const handleResetAll = () => {
        Alert.alert(
            'Reset all budgets to zero?',
            undefined,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Reset',
                    style: 'destructive',
                    onPress: () => {
                        const zeroed: Record<string, number> = {};
                        CATEGORIES.forEach((c) => { zeroed[c.name] = 0; });
                        setCategoryLimits(zeroed);
                    },
                },
            ],
        );
    };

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
                    setAuditMonthlyIncome(Math.max(0, Number(profile?.monthly_income) || 0));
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

            setAuditMonthlyIncome(Math.max(0, Number(profile?.monthly_income) || 0));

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

    // ── Build a budget from the user's REAL spending ──────────────────────────
    // Uses up to twelve complete calendar months plus the current partial month,
    // then pre-fills a confidence-aware plan. Fixed existing costs, obligations
    // and deadline goals are protected; the user still approves every change.
    const handleBuildFromSpending = async () => {
        if (!user || building) return;
        Keyboard.dismiss();
        setBuilding(true);
        setAuditNote(null);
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
                    .select('id, amount, category, merchant, description, created_at, type, is_one_off, is_verified, bank_account_id, currency_code')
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
                    monthly_needed?: number;
                    currency_code?: string | null;
                }[];
            } | null;
            let monthlyBillsNeed = 0;
            if (Array.isArray(obligation?.obligations)) {
                const convertedBills = await Promise.all(obligation.obligations.map(async (row) => {
                    const amount = Math.max(0, Number(row.monthly_needed) || 0);
                    const from = String(row.currency_code ?? currencyCode).toUpperCase();
                    if (amount <= 0 || from === currencyCode.toUpperCase()) return amount;
                    const converted = await convertMajorDebt(amount, from, currencyCode);
                    if (!converted) throw new Error(`Could not convert obligation from ${from}`);
                    return converted.converted;
                }));
                monthlyBillsNeed = convertedBills.reduce((sum, amount) => sum + amount, 0);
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
                monthlyIncome: monthlyIncome || auditMonthlyIncome,
                currencySymbol,
                currencyCode,
                analysisStart: windowStart.toISOString(),
                analysisEnd: now.toISOString(),
            });

            if (!audit.hasData) {
                setAuditNote('No spending history yet. Log or import some transactions, then try again.');
                return;
            }

            const hasExistingPlan = Object.values(categoryLimits).some((amount) => Number(amount) > 0);
            if (!audit.hasSufficientData && !hasExistingPlan) {
                setAuditNote(`I need a little more history before replacing your budget safely. You have ${audit.transactionCount} tracked purchase${audit.transactionCount === 1 ? '' : 's'}; keep logging and try again after a few weeks.`);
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
                // Shared goals expose the group's full target but not this
                // member's promised share, so only personal requirements can be
                // protected without inventing an allocation.
                monthlyGoalsNeed: convertedGoalNeeds.reduce((sum, amount) => sum + amount, 0),
            });

            // Never pre-fill an impossible plan by pretending fixed essentials
            // cost less than they do. Keep the existing form and explain the gap.
            if (audit.income > 0 && budget.needs.amount > audit.income) {
                setAuditNote(budget.advice);
                return;
            }

            const limits = budgetToCategoryLimits(budget);

            const next: Record<string, number> = {};
            CATEGORIES.forEach(c => { next[c.name] = roundMoney(limits[c.name] ?? 0, currencyCode); });
            setCategoryLimits(next);
            setAuditNote(budget.advice);
        } catch (e) {
            console.error('[EditBudget] build from spending failed', e);
            setAuditNote('Could not analyse your spending right now. Please try again.');
        } finally {
            setBuilding(false);
        }
    };

    const handleLimitChange = (category: string, text: string) => {
        // Allow a comma so EU-locale decimal keys aren't dropped; parseMoneyInput
        // resolves "12,50" -> 12.5 (not 1250). See parseMoneyInput.
        const cleanText = text.replace(/[^0-9.,]/g, '');
        const value = parseMoneyInput(cleanText);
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

    // Headline is the SPENDABLE budget (needs + wants) so it matches the
    // dashboard's monthly_budget exactly; Savings is shown on its own line
    // rather than folded in (it was the £2,000-vs-£1,700 mismatch).
    const { spendable: spendableBudget, savings: savingsBudget } = splitBudgetBySpendable(categoryLimits);

    // Allocation summary card — "{pct}% set", "{allocated} / {income}", a
    // progress bar and "{remaining} left to allocate". `allocated` is the
    // SPENDABLE total (Savings excluded, same semantics as spendableBudget
    // above); `income` prefers the dashboard-derived prop, falling back to
    // the profile value fetched for the audit feature.
    const incomeForAllocation = monthlyIncome || auditMonthlyIncome;
    const hasIncomeForAllocation = incomeForAllocation > 0;
    // Display-clamped at 100 — when allocation exceeds income the red
    // "over your income" line below carries the real signal; "7500% set"
    // would just read as broken.
    const allocationPct = hasIncomeForAllocation
        ? Math.min(100, Math.round((spendableBudget / incomeForAllocation) * 100))
        : 0;
    const allocationRemaining = incomeForAllocation - spendableBudget;
    const isOverIncome = hasIncomeForAllocation && allocationRemaining < 0;

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.title}>Edit Monthly Budget</Text>
                    <View style={styles.headerActions}>
                        <Pressable
                            onPress={handleResetAll}
                            hitSlop={12}
                            style={styles.resetBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Reset all budgets to zero"
                        >
                            <Text style={styles.resetBtnText}>Reset</Text>
                        </Pressable>
                        <Pressable onPress={onClose} hitSlop={20}>
                            <X size={24} color="#666" />
                        </Pressable>
                    </View>
                </View>

                {loading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color="#10B981" />
                    </View>
                ) : (
                    <View style={{ flex: 1 }}>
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
                                <Text style={styles.subtitle}>Set a monthly limit for each category — or build one from how you actually spend.</Text>

                                <Pressable
                                    style={[styles.buildBtn, building && styles.buildBtnDisabled]}
                                    onPress={handleBuildFromSpending}
                                    disabled={building}
                                    accessibilityRole="button"
                                    accessibilityLabel="Build budget from my recent spending"
                                    accessibilityHint="Audits up to 12 months of transactions and fills in realistic category limits with a savings target"
                                >
                                    {building ? (
                                        <ActivityIndicator color="#10B981" />
                                    ) : (
                                        <>
                                            <Sparkles size={18} color="#10B981" />
                                            <Text style={styles.buildBtnText}>Build from my spending</Text>
                                        </>
                                    )}
                                </Pressable>

                                {auditNote ? (
                                    <View style={styles.noteCard} accessible accessibilityLabel={auditNote}>
                                        <Text style={styles.noteText}>{auditNote}</Text>
                                    </View>
                                ) : null}

                                <View style={styles.allocationCard}>
                                    {hasIncomeForAllocation ? (
                                        <>
                                            <View style={styles.allocationTopRow}>
                                                <Text style={styles.allocationPercent}>
                                                    {allocationPct}
                                                    <Text style={styles.allocationPercent}>{'% set'}</Text>
                                                </Text>
                                                <Text style={styles.allocationFraction}>
                                                    {formatMoney(spendableBudget, currencyCode as CurrencyCode)}
                                                    <Text style={styles.allocationFraction}>{' / '}</Text>
                                                    {formatMoney(incomeForAllocation, currencyCode as CurrencyCode)}
                                                </Text>
                                            </View>
                                            <View style={styles.allocationTrack}>
                                                <View style={[styles.allocationFill, { width: `${Math.min(Math.max(allocationPct, 0), 100)}%` }]} />
                                            </View>
                                            <Text style={[styles.allocationRemainingText, isOverIncome && styles.allocationOverText]}>
                                                {formatMoney(Math.abs(allocationRemaining), currencyCode as CurrencyCode)}
                                                <Text style={isOverIncome ? styles.allocationOverText : styles.allocationRemainingText}>
                                                    {isOverIncome ? ' over your income' : ' left to allocate'}
                                                </Text>
                                            </Text>
                                        </>
                                    ) : (
                                        <Text style={styles.allocationAllocatedOnlyText}>
                                            <Text style={styles.allocationAllocatedOnlyText}>{'Allocated'}</Text>
                                            {': '}
                                            {formatMoney(spendableBudget, currencyCode as CurrencyCode)}
                                        </Text>
                                    )}
                                </View>

                                <View style={styles.list}>
                                    {CATEGORIES.map((cat) => (
                                        <View key={cat.name} style={[
                                            styles.row,
                                            focusedCategory === cat.name && styles.rowFocused
                                        ]}>
                                            <View style={styles.categoryInfo}>
                                                <View style={[styles.emojiCircle, { backgroundColor: `${CATEGORY_COLORS[cat.name] || '#64748B'}26` }]}>
                                                    <Text style={styles.emoji}>{cat.emoji}</Text>
                                                </View>
                                                <View>
                                                    <Text style={styles.categoryName}>{cat.name}</Text>
                                                    <Text style={styles.weeklyText}>
                                                        <Text style={styles.weeklyText}>{'Last 30 days: '}</Text>
                                                        {spend30dLoading || spend30dError
                                                            ? '—'
                                                            : formatMoney(categorySpend30d?.[cat.name] || 0, currencyCode as CurrencyCode)}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.inputWrapper}>
                                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    value={categoryLimits[cat.name] > 0 ? categoryLimits[cat.name].toString() : ''}
                                                    onChangeText={(text) => handleLimitChange(cat.name, text)}
                                                    placeholder="0"
                                                    placeholderTextColor="#444"
                                                    keyboardType="decimal-pad"
                                                    returnKeyType="done"
                                                    onSubmitEditing={() => Keyboard.dismiss()}
                                                    onFocus={() => setFocusedCategory(cat.name)}
                                                    onBlur={() => setFocusedCategory(null)}
                                                    inputAccessoryViewID="doneButton"
                                                    accessibilityLabel={`${cat.name} ${translateUiString('monthly budget limit, in')} ${currencySymbol}`}
                                                />
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            </ScrollView>

                            <KeyboardDoneBar nativeID="doneButton" />

                            {/* Footer with Total and Save */}
                            {!keyboardVisible && (
                                <View style={styles.footer}>
                                    {savingsBudget > 0 && (
                                        <View style={styles.savingsRow}>
                                            <Text style={styles.savingsLabel}>💰 Savings (set aside)</Text>
                                            <Text style={styles.savingsAmount}>
                                                {formatMoney(savingsBudget, currencyCode as CurrencyCode)}
                                            </Text>
                                        </View>
                                    )}
                                    <View style={styles.totalRow}>
                                        <Text style={styles.totalLabel}>Monthly budget to spend</Text>
                                        <Text style={styles.totalAmount}>{formatMoney(spendableBudget, currencyCode as CurrencyCode)}</Text>
                                    </View>
                                    <Pressable
                                        style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                                        onPress={handleSaveAll}
                                        disabled={saving}
                                    >
                                        {saving ? (
                                            <ActivityIndicator color="#000" />
                                        ) : (
                                            <Text style={styles.saveBtnText}>Save All Budgets</Text>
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
        backgroundColor: '#1F2937',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#fff',
        fontFamily: 'Inter_700Bold',
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    resetBtn: {
        paddingVertical: 4,
        paddingHorizontal: 2,
    },
    resetBtnText: {
        color: '#9CA3AF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 100, // Add bottom padding for scrolling above accessory
    },
    subtitle: {
        fontSize: 14,
        color: '#888',
        marginBottom: 16,
        fontFamily: 'Inter_400Regular',
    },
    buildBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#10B98115',
        borderWidth: 1,
        borderColor: '#10B98155',
        borderRadius: 12,
        paddingVertical: 14,
        marginBottom: 16,
    },
    buildBtnDisabled: {
        opacity: 0.6,
    },
    buildBtnText: {
        color: '#10B981',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    noteCard: {
        backgroundColor: '#10B98112',
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
    },
    noteText: {
        color: '#A7F3D0',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    allocationCard: {
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    allocationTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    allocationPercent: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    allocationFraction: {
        color: '#9CA3AF',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    allocationTrack: {
        height: 8,
        backgroundColor: '#1F2937',
        borderRadius: 4,
        overflow: 'hidden',
        marginBottom: 8,
    },
    allocationFill: {
        height: '100%',
        borderRadius: 4,
        backgroundColor: '#10B981',
    },
    allocationRemainingText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    allocationOverText: {
        color: '#EF4444',
        fontFamily: 'Inter_600SemiBold',
    },
    allocationAllocatedOnlyText: {
        color: '#E5E7EB',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    list: {
        gap: 12,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1A1A1A',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    rowFocused: {
        borderColor: '#10B981',
        backgroundColor: '#161616',
    },
    categoryInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    emojiCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emoji: {
        fontSize: 24,
    },
    categoryName: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    weeklyText: {
        color: '#666',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#000',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        minWidth: 80,
    },
    currencyPrefix: {
        color: '#666',
        fontSize: 16,
        fontWeight: '600',
        marginRight: 4,
    },
    input: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        minWidth: 40,
        textAlign: 'right',
        padding: 0,
    },
    footer: {
        padding: 20,
        paddingBottom: Platform.OS === 'ios' ? 40 : 20,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
        backgroundColor: '#1F2937',
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    savingsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    savingsLabel: {
        color: '#999',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    savingsAmount: {
        color: '#A7F3D0',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    totalLabel: {
        color: '#999',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    totalAmount: {
        color: '#10B981',
        fontSize: 24,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    saveBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    saveBtnDisabled: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    accessory: {
        backgroundColor: '#1A1A1A',
        padding: 12,
        alignItems: 'flex-end',
        borderTopWidth: 1,
        borderTopColor: '#333',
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
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});