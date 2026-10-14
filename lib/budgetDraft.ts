// lib/budgetDraft.ts
//
// The budget editor's draft: what the user has typed, kept as TEXT per
// category so "12." and a briefly empty field survive while typing (a numeric
// round-trip turned "12." back into "12" and made decimals impossible to type).
// Pure and RN-free so the editor's rules are unit-tested.
//
// Semantics (unchanged from the editor's numeric form): a category limit is a
// MONTHLY amount; blank and 0 both mean "no limit for this category"; the
// total is always derived from the categories (splitBudgetBySpendable), never
// typed on its own.

import { currencyFractionDigits, roundMoney } from '../constants/Currencies';
import { splitBudgetBySpendable } from './budgetCategories';
import { parseMoneyInput } from './parseMoneyInput';

export type BudgetDrafts = Record<string, string>;
export type BudgetLimits = Record<string, number>;

/** Field error copy: one thing to fix, in the user's words (PRINCIPLES rule 4). */
export const BUDGET_AMOUNT_ERROR = 'Enter an amount like 250 or 12.50';

/** What the field shows for a saved limit: "250", "12.50", or blank for none. */
export function formatDraftAmount(amount: number, currency: string): string {
    const value = Number(amount) || 0;
    if (value <= 0) return '';
    const rounded = roundMoney(value, currency);
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(currencyFractionDigits(currency));
}

export function limitsToDrafts(limits: BudgetLimits, categories: readonly string[], currency: string): BudgetDrafts {
    const drafts: BudgetDrafts = {};
    for (const name of categories) drafts[name] = formatDraftAmount(limits[name] ?? 0, currency);
    return drafts;
}

/** Keystroke filter: digits and ONE decimal mark (either "." or ","). */
export function sanitizeDraftInput(text: string): string {
    return text.replace(/[^0-9.,]/g, '');
}

export interface ParsedDraft {
    value: number;
    /** True when the text can't be read as an amount (e.g. "1.2.5" or "."). */
    invalid: boolean;
}

/**
 * Read one field. Blank = 0 (no limit). A single decimal mark is accepted in
 * either style ("12.50" / "12,50"); more than one separator, a separator with
 * no digits, or more decimals than the currency has is invalid rather than
 * silently guessed (parseFloat("1.2.5") would quietly save 1.2).
 */
export function parseDraft(text: string | undefined, currency: string): ParsedDraft {
    const raw = (text ?? '').trim();
    if (raw === '') return { value: 0, invalid: false };
    const digits = currencyFractionDigits(currency);
    // One decimal mark, or thousands groups with the other mark as the decimal
    // ("1,250", "1,234.56", "1.234,56"). A lone "12.505" is NOT a group (too many
    // decimals), and dot groups without a comma decimal ("1.234.567") are refused:
    // parseMoneyInput would read them as 1.234.
    const shape = new RegExp(
        `^(\\d+([.,]\\d{0,${digits}})?|[.,]\\d{1,${digits}}`
        + `|\\d{1,3}(,\\d{3})+(\\.\\d{0,${digits}})?`
        + `|\\d{1,3}(\\.\\d{3})+,\\d{0,${digits}})$`,
    );
    if (!shape.test(raw)) return { value: 0, invalid: true };
    const value = parseMoneyInput(raw.endsWith('.') || raw.endsWith(',') ? raw.slice(0, -1) : raw, currency);
    if (!Number.isFinite(value) || value < 0) return { value: 0, invalid: true };
    return { value: roundMoney(value, currency), invalid: false };
}

export interface DraftEvaluation {
    limits: BudgetLimits;
    invalid: string[];
}

export function draftsToLimits(drafts: BudgetDrafts, currency: string): DraftEvaluation {
    const limits: BudgetLimits = {};
    const invalid: string[] = [];
    for (const [category, text] of Object.entries(drafts)) {
        const parsed = parseDraft(text, currency);
        limits[category] = parsed.value;
        if (parsed.invalid) invalid.push(category);
    }
    return { limits, invalid };
}

export interface BudgetChange {
    /** Categories whose monthly limit differs from the saved one. */
    changed: string[];
    /** Change in the whole total (Savings included), per month. */
    totalDelta: number;
    /** Change in the spendable total (everything but Savings), per month. */
    spendableDelta: number;
}

const differs = (a: number, b: number) => Math.abs((Number(a) || 0) - (Number(b) || 0)) > 0.0001;

export function budgetChange(saved: BudgetLimits, next: BudgetLimits): BudgetChange {
    const names = new Set([...Object.keys(saved), ...Object.keys(next)]);
    const changed = [...names].filter((name) => differs(saved[name] ?? 0, next[name] ?? 0));
    const before = splitBudgetBySpendable(saved);
    const after = splitBudgetBySpendable(next);
    return {
        changed,
        totalDelta: after.total - before.total,
        spendableDelta: after.spendable - before.spendable,
    };
}

export interface SuggestedLine {
    category: string;
    from: number;
    to: number;
}

/**
 * The lines a suggestion would change, compared with what is in the form NOW
 * (not when the request started), so a value typed while it loaded is shown
 * as what would be replaced, never silently overwritten.
 */
export function suggestionLines(current: BudgetLimits, suggested: BudgetLimits, categories: readonly string[]): SuggestedLine[] {
    return categories
        .filter((name) => differs(current[name] ?? 0, suggested[name] ?? 0))
        .map((name) => ({ category: name, from: current[name] ?? 0, to: suggested[name] ?? 0 }));
}

/** The form after "Use these limits": only the suggested lines change. */
export function applySuggestion(drafts: BudgetDrafts, lines: SuggestedLine[], currency: string): BudgetDrafts {
    const next = { ...drafts };
    for (const line of lines) next[line.category] = formatDraftAmount(line.to, currency);
    return next;
}

// ── Saving ─────────────────────────────────────────────────────────────────

/** The slice of the Supabase client the save uses (injected for tests). */
export interface BudgetSaveClient {
    from(table: 'category_budgets'): {
        delete(): { eq(col: string, v: string): { in(col: string, v: string[]): PromiseLike<{ error: unknown }> } };
        upsert(rows: { user_id: string; category_name: string; monthly_limit: number }[], opts: { onConflict: string }): PromiseLike<{ error: unknown }>;
    };
}

export type BudgetSaveResult =
    | { status: 'saved' }
    /** Nothing was written (or only the idempotent legacy prune). */
    | { status: 'failed'; error: unknown }
    /** Category limits saved; the headline monthly total did not update. */
    | { status: 'partial' };

/**
 * Persist the editor's limits. Order and invariants are the editor's
 * historical ones: legacy freeform rows (already folded into `limits`) are
 * deleted first so a retry never double-counts them, every canonical row is
 * upserted, then profiles.monthly_budget is set to the SPENDABLE total
 * (Savings is set aside, not a spending ceiling). Every step is safe to
 * repeat, so a retry after 'failed' or 'partial' finishes the job.
 */
export async function saveBudgetLimits(params: {
    client: BudgetSaveClient;
    userId: string;
    limits: BudgetLimits;
    legacyCategoryNames: string[];
    updateSpendableTotal: (spendable: number) => Promise<boolean>;
}): Promise<BudgetSaveResult> {
    const { client, userId, limits, legacyCategoryNames, updateSpendableTotal } = params;
    try {
        if (legacyCategoryNames.length > 0) {
            const { error } = await client.from('category_budgets').delete().eq('user_id', userId).in('category_name', legacyCategoryNames);
            if (error) return { status: 'failed', error };
        }
        const rows = Object.entries(limits).map(([category, amount]) => ({
            user_id: userId,
            category_name: category,
            monthly_limit: amount,
        }));
        const { error } = await client.from('category_budgets').upsert(rows, { onConflict: 'user_id, category_name' });
        if (error) return { status: 'failed', error };
    } catch (error) {
        return { status: 'failed', error };
    }
    try {
        const ok = await updateSpendableTotal(splitBudgetBySpendable(limits).spendable);
        return ok ? { status: 'saved' } : { status: 'partial' };
    } catch {
        return { status: 'partial' };
    }
}
