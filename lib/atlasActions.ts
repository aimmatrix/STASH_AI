// lib/atlasActions.ts
//
// Atlas agentic actions — validation + execution of the structured `actions`
// array a new-enough gemini-proxy returns from atlas_chat (gated on the
// client sending `actions_supported: true`, so old servers/clients are
// unaffected).
//
// The model only EMITS an action after the user agreed in conversation; this
// module is the enforcement layer that actually touches data, and it must
// stay as strict as the manual flows it mirrors:
//   create_pot   → PotBottomSheet.handleSubmit  (canCreatePot + wallet check
//                  + moveMoneyToPot — the audited wallet path)
//   create_goal  → GoalBottomSheet.handleSubmit (canCreateGoal, solo only —
//                  shared goals/invites are deliberately NOT automatable)
//   set_budget   → EditBudgetModal.handleSaveAll (canonicalize → prune legacy
//                  rows → upsert → profiles.monthly_budget = spendable split)
//
// Every result is reported back into the chat UI; failures NEVER throw.

import { supabase } from './supabase';
import { canCreateGoal, canCreatePot } from './subscription';
import { getManualWalletBalance, moveMoneyToPot } from './wallet';
import { emitGoalsChanged } from './goals';
import { canonicalizeBudgetCategory, splitBudgetBySpendable } from './budgetCategories';
import type { AtlasAction } from './atlasActionTypes';

// Types + the defensive normalizer live in lib/atlasActionTypes.ts (pure, no
// supabase import) so parse-side consumers can load them under jest without
// expo-secure-store's native chain. Re-exported here for convenience.
export { normalizeAtlasActions, type AtlasAction } from './atlasActionTypes';

export interface AtlasActionResult {
    action: AtlasAction;
    ok: boolean;
    /** One human-readable line for the chat confirmation card. */
    summary: string;
    /** Machine hint for special UI (paywall nudge on limit_reached). */
    code?: 'limit_reached' | 'insufficient_funds' | 'error';
}

interface ExecuteOpts {
    userId: string;
    /** e.g. 'GBP' — stamped on created goals like GoalBottomSheet does. */
    currencyCode: string;
    /** e.g. '£' — used only in result summaries. */
    currencySymbol: string;
}

function money(symbol: string, amount: number): string {
    return `${symbol}${amount.toLocaleString('en-GB', {
        minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    })}`;
}

async function executeCreatePot(
    action: Extract<AtlasAction, { type: 'create_pot' }>,
    opts: ExecuteOpts,
): Promise<AtlasActionResult> {
    const allowed = await canCreatePot(opts.userId);
    if (!allowed) {
        return {
            action,
            ok: false,
            code: 'limit_reached',
            summary: `Couldn't create the “${action.name}” pot — you've reached the free pot limit.`,
        };
    }

    const { data: newPot, error } = await supabase
        .from('pots')
        .insert({
            user_id: opts.userId,
            name: action.name,
            amount_locked: 0,
            created_at: new Date().toISOString(),
        })
        .select('id')
        .single();

    if (error || !newPot) {
        return {
            action,
            ok: false,
            code: 'error',
            summary: `Couldn't create the “${action.name}” pot. Please try from the Dashboard.`,
        };
    }

    if (action.amount > 0) {
        const wallet = await getManualWalletBalance(opts.userId);
        if (action.amount > wallet) {
            // Pot exists but unfunded — still useful, and honest about why.
            return {
                action,
                ok: true,
                code: 'insufficient_funds',
                summary: `Created the “${action.name}” pot, but couldn't lock ${money(
                    opts.currencySymbol,
                    action.amount,
                )} — your wallet only has ${money(opts.currencySymbol, wallet)}.`,
            };
        }
        const moved = await moveMoneyToPot(opts.userId, action.amount, newPot.id, action.name);
        if (!moved.success) {
            // Mirror PotBottomSheet: a failed funding move deletes the empty pot
            // so we never leave half-done state behind.
            await supabase.from('pots').delete().eq('id', newPot.id);
            return {
                action,
                ok: false,
                code: 'error',
                summary: `Couldn't fund the “${action.name}” pot — nothing was created.`,
            };
        }
        return {
            action,
            ok: true,
            summary: `Created the “${action.name}” pot and locked ${money(
                opts.currencySymbol,
                action.amount,
            )} aside.`,
        };
    }

    return { action, ok: true, summary: `Created the “${action.name}” pot.` };
}

async function executeCreateGoal(
    action: Extract<AtlasAction, { type: 'create_goal' }>,
    opts: ExecuteOpts,
): Promise<AtlasActionResult> {
    const allowed = await canCreateGoal(opts.userId);
    if (!allowed) {
        return {
            action,
            ok: false,
            code: 'limit_reached',
            summary: `Couldn't create the “${action.name}” goal — you've reached the free goal limit.`,
        };
    }

    const { data: insertedGoal, error } = await supabase
        .from('goals')
        .insert({
            user_id: opts.userId,
            name: action.name,
            emoji: action.emoji,
            target_amount: action.target_amount,
            current_amount: 0,
            is_top_goal: false,
            is_shared: false,
            currency_code: opts.currencyCode,
            target_date: action.target_date,
            created_at: new Date().toISOString(),
        })
        .select('id')
        .single();

    if (error || !insertedGoal) {
        return {
            action,
            ok: false,
            code: 'error',
            summary: `Couldn't create the “${action.name}” goal. Please try from the Goals tab.`,
        };
    }

    emitGoalsChanged({ reason: 'created', goalId: insertedGoal.id });

    const dateSuffix = action.target_date ? ` by ${action.target_date}` : '';
    return {
        action,
        ok: true,
        summary: `Created the ${action.emoji} “${action.name}” goal — target ${money(
            opts.currencySymbol,
            action.target_amount,
        )}${dateSuffix}.`,
    };
}

async function executeSetBudget(
    action: Extract<AtlasAction, { type: 'set_budget' }>,
    opts: ExecuteOpts,
): Promise<AtlasActionResult> {
    const categories = Object.keys(action.limits);

    // Load current rows so untouched categories keep their limits and legacy
    // freeform rows get folded + pruned exactly like EditBudgetModal.
    const { data: rows, error: loadError } = await supabase
        .from('category_budgets')
        .select('category_name, monthly_limit')
        .eq('user_id', opts.userId);

    if (loadError) {
        return {
            action,
            ok: false,
            code: 'error',
            summary: `Couldn't update your budgets. Please try from the Dashboard.`,
        };
    }

    const merged: Record<string, number> = {};
    const legacyNames: string[] = [];
    for (const row of rows ?? []) {
        const rawName = String(row.category_name ?? '');
        const canonical = canonicalizeBudgetCategory(rawName);
        const amount = Number(row.monthly_limit) || 0;
        merged[canonical] = (merged[canonical] || 0) + Math.max(0, amount);
        if (rawName !== canonical) legacyNames.push(rawName);
    }
    // The model's limits REPLACE (not add to) each named category.
    for (const [category, amount] of Object.entries(action.limits)) {
        merged[category] = amount;
    }

    // Delete-first ordering — same rationale as EditBudgetModal.handleSaveAll:
    // a failed upsert then re-runs both steps without double-counting.
    if (legacyNames.length > 0) {
        const { error: legacyError } = await supabase
            .from('category_budgets')
            .delete()
            .eq('user_id', opts.userId)
            .in('category_name', legacyNames);
        if (legacyError) {
            return {
                action,
                ok: false,
                code: 'error',
                summary: `Couldn't update your budgets. Please try from the Dashboard.`,
            };
        }
    }

    const updates = Object.entries(merged).map(([category_name, monthly_limit]) => ({
        user_id: opts.userId,
        category_name,
        monthly_limit,
    }));
    const { error: upsertError } = await supabase
        .from('category_budgets')
        .upsert(updates, { onConflict: 'user_id, category_name' });

    if (upsertError) {
        return {
            action,
            ok: false,
            code: 'error',
            summary: `Couldn't update your budgets. Please try from the Dashboard.`,
        };
    }

    // monthly_budget = spendable (needs + wants); Savings is a goal, not a
    // spending ceiling. splitBudgetBySpendable keeps this in lockstep with
    // the dashboard + EditBudgetModal.
    const { spendable } = splitBudgetBySpendable(merged);
    const { error: profileError } = await supabase
        .from('profiles')
        .update({ monthly_budget: spendable })
        .eq('id', opts.userId);

    if (profileError) {
        // Category rows saved; headline total didn't. Surface honestly.
        return {
            action,
            ok: true,
            code: 'error',
            summary: `Updated ${categories.length} category budget${
                categories.length === 1 ? '' : 's'
            }, but the headline total didn't refresh — open the budget editor once to sync it.`,
        };
    }

    const lines = categories
        .map((c) => `${c} ${money(opts.currencySymbol, action.limits[c])}`)
        .join(', ');
    return {
        action,
        ok: true,
        summary: `Updated your monthly budgets: ${lines}.`,
    };
}

/**
 * Executes actions sequentially (order preserved, one failure doesn't stop
 * the rest) and returns a result per action. Never throws.
 */
export async function executeAtlasActions(
    actions: AtlasAction[],
    opts: ExecuteOpts,
): Promise<AtlasActionResult[]> {
    const results: AtlasActionResult[] = [];
    for (const action of actions) {
        try {
            if (action.type === 'create_pot') {
                results.push(await executeCreatePot(action, opts));
            } else if (action.type === 'create_goal') {
                results.push(await executeCreateGoal(action, opts));
            } else {
                results.push(await executeSetBudget(action, opts));
            }
        } catch {
            results.push({
                action,
                ok: false,
                code: 'error',
                summary: 'Something went wrong running that action.',
            });
        }
    }
    return results;
}
