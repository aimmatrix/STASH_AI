// useTransactionRules — CRUD hook for the user's auto-categorisation rules.
//
// The rules table is matched at INSERT time against the merchant/description
// of every new transaction (server-side trigger `apply_transaction_rules`),
// so creating a rule here immediately changes how future inserts get
// categorised. Existing rows are NOT retroactively re-categorised by the
// trigger — call `applyRuleToHistory()` if you want that.
//
// Categories come from a read-only `public.categories` table seeded to match
// constants/Categories.ts.

import { useCallback, useEffect, useState } from 'react';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { supabase } from '../lib/supabase';
import { emojiForCategory, inferCategoryFromMerchant } from '../lib/transactionEmoji';
import { getCachedCategory } from '../lib/merchantCategoryCache';

export interface CategoryRow {
    id: string;
    name: string;
}

// Subset of pots[] exposed for rule-editor pickers. Debt pots are filtered
// out — they're liabilities (cerebrum 2026-05-12), not savings buckets that
// transactions should be tagged into.
export interface PotChoice {
    id: string;
    name: string;
}

export interface TransactionRule {
    id: string;
    user_id: string;
    match_pattern: string;
    target_category_id: string;
    target_pot_id: string | null;
    priority: number;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    // Joined on read for the rules-manager UI:
    category_name?: string;
    pot_name?: string | null;
}

export interface CreateRuleInput {
    match_pattern: string;
    target_category_id: string;
    target_pot_id?: string | null;
    priority?: number;
    is_active?: boolean;
}

export interface UpdateRuleInput {
    match_pattern?: string;
    target_category_id?: string;
    target_pot_id?: string | null;
    priority?: number;
    is_active?: boolean;
}

// A merchant cluster surfaced by the Tidy-Up sweep. Each cluster represents
// N transactions that share the same first-significant-word in their
// merchant/description, and are NOT yet meaningfully categorised.
export interface MerchantCluster {
    pattern: string;                       // e.g. "Tesco*", "Costa*", "Locked"
    samples: string[];                     // up to 3 representative descriptions
    count: number;                         // number of uncategorised transactions
    suggestedCategoryId: string | null;    // best-guess category id (null = let user pick)
    suggestedCategoryName: string | null;
    suggestedEmoji: string;
    hasExistingRule: boolean;              // user already has a rule for this lower(pattern)
}

export interface BatchSaveResult {
    created: number;
    recategorised: number;
    skipped: number;
    errors: { pattern: string; message: string }[];
}

interface UseTransactionRulesResult {
    rules: TransactionRule[];
    categories: CategoryRow[];
    pots: PotChoice[];
    loading: boolean;
    refreshing: boolean;
    error: string | null;
    refetch: () => Promise<void>;
    createRule: (input: CreateRuleInput) => Promise<TransactionRule | null>;
    updateRule: (id: string, input: UpdateRuleInput) => Promise<boolean>;
    deleteRule: (id: string) => Promise<boolean>;
    applyRuleToHistory: (rule: TransactionRule) => Promise<number>;
    // Tidy-Up sweep helpers — both on-demand, do not pollute hook state.
    getUncategorizedClusters: () => Promise<MerchantCluster[]>;
    createRulesBatch: (inputs: CreateRuleInput[]) => Promise<BatchSaveResult>;
}

export function useTransactionRules(): UseTransactionRulesResult {
    const [rules, setRules] = useState<TransactionRule[]>([]);
    const [categories, setCategories] = useState<CategoryRow[]>([]);
    const [pots, setPots] = useState<PotChoice[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async (isRefresh = false): Promise<void> => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError(null);

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setRules([]);
                setCategories([]);
                setPots([]);
                return;
            }

            // Categories are tiny and shared — fetch once per session if possible.
            const categoriesPromise = supabase
                .from('categories')
                .select('id, name')
                .order('name', { ascending: true });

            // Rules + joined category + pot names. Two LEFT JOINs because pot is
            // optional. Postgres planner handles this fine for the small per-user
            // result set.
            const rulesPromise = supabase
                .from('transaction_rules')
                .select(`
                    id, user_id, match_pattern, target_category_id, target_pot_id,
                    priority, is_active, created_at, updated_at,
                    categories:target_category_id ( name ),
                    pots:target_pot_id ( name )
                `)
                .eq('user_id', user.id)
                .order('priority', { ascending: false })
                .order('created_at', { ascending: true });

            // Pots filtered to non-debt — debt-payoff pots are liabilities, not
            // savings buckets that transactions should be earmarked into.
            const potsPromise = supabase
                .from('pots')
                .select('id, name, goal_type')
                .eq('user_id', user.id)
                .order('name', { ascending: true });

            const [
                { data: cats, error: catErr },
                { data: rs, error: ruleErr },
                { data: potRows, error: potErr },
            ] = await Promise.all([categoriesPromise, rulesPromise, potsPromise]);

            if (catErr) throw catErr;
            if (ruleErr) throw ruleErr;
            if (potErr) throw potErr;

            setCategories((cats ?? []) as CategoryRow[]);

            const potChoices: PotChoice[] = ((potRows ?? []) as Array<{ id: string; name: string; goal_type: string | null }>)
                .filter(p => p.goal_type !== 'debt_payoff')
                .map(p => ({ id: p.id, name: p.name }));
            setPots(potChoices);

            // Flatten the joins so the UI doesn't have to traverse `.categories.name`.
            const flat: TransactionRule[] = (rs ?? []).map((r: any) => ({
                id: r.id,
                user_id: r.user_id,
                match_pattern: r.match_pattern,
                target_category_id: r.target_category_id,
                target_pot_id: r.target_pot_id,
                priority: r.priority,
                is_active: r.is_active,
                created_at: r.created_at,
                updated_at: r.updated_at,
                category_name: r.categories?.name ?? null,
                pot_name: r.pots?.name ?? null,
            }));
            setRules(flat);
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useTransactionRules] fetch failed:', msg);
        } finally {
            if (isRefresh) setRefreshing(false);
            else setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchData();
    }, [fetchData]);

    const refetch = useCallback(() => fetchData(true), [fetchData]);

    const createRule = useCallback(async (input: CreateRuleInput): Promise<TransactionRule | null> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            const trimmed = input.match_pattern.trim();
            if (!trimmed) throw new Error('Pattern is required');

            const { data, error: insertErr } = await supabase
                .from('transaction_rules')
                .insert({
                    user_id: user.id,
                    match_pattern: trimmed,
                    target_category_id: input.target_category_id,
                    target_pot_id: input.target_pot_id ?? null,
                    priority: input.priority ?? 0,
                    is_active: input.is_active ?? true,
                })
                .select('*')
                .single();
            if (insertErr) throw insertErr;

            await fetchData(true);
            return data as TransactionRule;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            // Surface the constraint name so the UI can show a meaningful error
            // when the same merchant pattern is added twice.
            if (msg.includes('uq_txn_rules_user_pattern')) {
                setError('You already have a rule for this pattern.');
            } else {
                setError(msg);
            }
            if (__DEV__) console.error('[useTransactionRules] create failed:', msg);
            return null;
        }
    }, [fetchData]);

    const updateRule = useCallback(async (id: string, input: UpdateRuleInput): Promise<boolean> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            const patch: Record<string, any> = {};
            if (typeof input.match_pattern === 'string') patch.match_pattern = input.match_pattern.trim();
            if (typeof input.target_category_id === 'string') patch.target_category_id = input.target_category_id;
            if (input.target_pot_id !== undefined) patch.target_pot_id = input.target_pot_id;
            if (typeof input.priority === 'number') patch.priority = input.priority;
            if (typeof input.is_active === 'boolean') patch.is_active = input.is_active;

            const { error: updErr } = await supabase
                .from('transaction_rules')
                .update(patch)
                .eq('id', id)
                .eq('user_id', user.id);
            if (updErr) throw updErr;

            await fetchData(true);
            return true;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useTransactionRules] update failed:', msg);
            return false;
        }
    }, [fetchData]);

    const deleteRule = useCallback(async (id: string): Promise<boolean> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            const { error: delErr } = await supabase
                .from('transaction_rules')
                .delete()
                .eq('id', id)
                .eq('user_id', user.id);
            if (delErr) throw delErr;

            await fetchData(true);
            return true;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useTransactionRules] delete failed:', msg);
            return false;
        }
    }, [fetchData]);

    // Apply a rule retroactively to existing transactions. The INSERT trigger
    // doesn't fire on UPDATEs, so we do the matching client-side and write
    // back the new category/pot_id directly. ILIKE semantics mirror the
    // server-side trigger: lowercased subject, `*` → `%`.
    const applyRuleToHistory = useCallback(async (rule: TransactionRule): Promise<number> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            const pattern = rule.match_pattern.replace(/\*/g, '%');
            const patch: Record<string, any> = { category: rule.category_name };
            if (rule.target_pot_id) patch.pot_id = rule.target_pot_id;

            // Match against the same subject the trigger uses (merchant first,
            // description second). Two parallel UPDATEs cover both.
            const [byMerchant, byDescription] = await Promise.all([
                supabase
                    .from('transactions')
                    .update(patch)
                    .eq('user_id', user.id)
                    .ilike('merchant', pattern)
                    .select('id'),
                supabase
                    .from('transactions')
                    .update(patch)
                    .eq('user_id', user.id)
                    .is('merchant', null)
                    .ilike('description', pattern)
                    .select('id'),
            ]);

            // Counted before the error checks: one update can land while the
            // other fails. A new category can move rows in or out of counted
            // spend (a transfer rule), so the home ring must re-read either way.
            const updated = (byMerchant.data?.length ?? 0) + (byDescription.data?.length ?? 0);
            if (updated > 0) emitDashboardInvalidate('rule-applied-to-history');

            if (byMerchant.error) throw byMerchant.error;
            if (byDescription.error) throw byDescription.error;
            return updated;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useTransactionRules] apply-to-history failed:', msg);
            return 0;
        }
    }, []);

    // Surface uncategorised transactions clustered by merchant prefix. The user
    // sees "47 transactions matching Tesco*" rather than the raw 47 rows, so a
    // single tap on a category creates one rule that covers them all. Filters
    // out internal transfers (Manual Stash, Goal, TRANSFER) — those are
    // app-managed and shouldn't get user rules.
    const getUncategorizedClusters = useCallback(async (): Promise<MerchantCluster[]> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return [];

            // Pull recent uncategorised rows. Cap at 500 to keep payload sane
            // for users with long histories.
            const { data: txns, error: txErr } = await supabase
                .from('transactions')
                .select('id, merchant, description, category')
                .eq('user_id', user.id)
                .or('category.is.null,category.eq.Other')
                .order('created_at', { ascending: false })
                .limit(500);
            if (txErr) throw txErr;

            // First-significant-word grouping. Two rules:
            //   1. Word must be ≥3 chars (otherwise "to", "of" cluster nonsense)
            //   2. Lowercased for grouping, original casing preserved in sample
            type Bucket = { firstWord: string; samples: Set<string>; count: number };
            const buckets = new Map<string, Bucket>();

            for (const t of (txns ?? []) as Array<{ merchant: string | null; description: string | null }>) {
                const raw = (t.merchant?.trim() || t.description?.trim() || '').trim();
                if (!raw) continue;
                const first = raw.split(/\s+/)[0] ?? '';
                if (first.length < 3) continue;
                const key = first.toLowerCase();
                let b = buckets.get(key);
                if (!b) {
                    b = { firstWord: first, samples: new Set(), count: 0 };
                    buckets.set(key, b);
                }
                b.count += 1;
                if (b.samples.size < 3) b.samples.add(raw);
            }

            // Materialise the snapshot of the user's existing rule patterns so we
            // can mark clusters that already have a rule.
            const existingPatternsLower = new Set(
                rules.map(r => r.match_pattern.replace(/\*/g, '').toLowerCase()),
            );

            const result: MerchantCluster[] = [];
            for (const b of buckets.values()) {
                if (b.count < 3) continue; // one-offs aren't worth a rule
                const sampleArr = Array.from(b.samples);
                const pattern = `${b.firstWord}*`;
                const patternLower = b.firstWord.toLowerCase();
                const hasExistingRule = existingPatternsLower.has(patternLower);

                // Suggest a category. Priority: keyword heuristic → AI cache → null.
                let suggestedCategoryName = inferCategoryFromMerchant(sampleArr[0]);
                if (!suggestedCategoryName) {
                    suggestedCategoryName = await getCachedCategory(sampleArr[0]);
                }
                const suggestedCategoryId = suggestedCategoryName
                    ? categories.find(c => c.name === suggestedCategoryName)?.id ?? null
                    : null;
                const suggestedEmoji = emojiForCategory(suggestedCategoryName) ?? '🏷️';

                result.push({
                    pattern,
                    samples: sampleArr,
                    count: b.count,
                    suggestedCategoryId,
                    suggestedCategoryName: suggestedCategoryName ?? null,
                    suggestedEmoji,
                    hasExistingRule,
                });
            }

            // Sort highest-count first (most leverage per tap).
            result.sort((a, b) => b.count - a.count);
            return result;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useTransactionRules] cluster fetch failed:', msg);
            return [];
        }
    }, [rules, categories]);

    // Batch save — runs createRule + applyRuleToHistory for each input. Fails
    // open: each input is attempted independently so one bad row doesn't kill
    // the rest. Returns aggregated counts plus per-input error messages so the
    // caller can show "Saved 5 of 8" with retry guidance.
    const createRulesBatch = useCallback(async (inputs: CreateRuleInput[]): Promise<BatchSaveResult> => {
        const out: BatchSaveResult = { created: 0, recategorised: 0, skipped: 0, errors: [] };
        for (const input of inputs) {
            try {
                const rule = await createRule(input);
                if (!rule) {
                    out.skipped += 1;
                    out.errors.push({ pattern: input.match_pattern, message: 'rule already exists or insert rejected' });
                    continue;
                }
                out.created += 1;
                const catName = categories.find(c => c.id === input.target_category_id)?.name ?? null;
                if (catName) {
                    const updated = await applyRuleToHistory({
                        ...rule,
                        category_name: catName,
                    });
                    out.recategorised += updated;
                }
            } catch (e: any) {
                out.errors.push({ pattern: input.match_pattern, message: e?.message ?? String(e) });
            }
        }
        return out;
    }, [createRule, applyRuleToHistory, categories]);

    return {
        rules,
        categories,
        pots,
        loading,
        refreshing,
        error,
        refetch,
        createRule,
        updateRule,
        deleteRule,
        applyRuleToHistory,
        getUncategorizedClusters,
        createRulesBatch,
    };
}
