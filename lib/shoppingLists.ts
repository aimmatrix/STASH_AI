import { currencyFractionDigits } from '../constants/Currencies';
import { parseShoppingPlan, SHOPPING_MAX_ITEMS, type ShoppingItem, type ShoppingPlan, type ShoppingProposal } from '../supabase/functions/_shared/shoppingPlan';
export { parseShoppingPlan, parseShoppingProposal, SHOPPING_MAX_ITEMS, SHOPPING_PRIORITIES } from '../supabase/functions/_shared/shoppingPlan';
export type { ShoppingItem, ShoppingPlan, ShoppingPriority, ShoppingProposal } from '../supabase/functions/_shared/shoppingPlan';

export interface ShoppingList extends ShoppingPlan {
    id: string;
    revision: number;
    archived: boolean;
    updated_at: string;
    completed_at?: string | null;
    loyalty_used?: boolean;
    loyalty_program?: string | null;
    shared_prices?: boolean;
}
const priorityRank = { essential: 0, important: 1, optional: 2 };
export const priorityLabel = { essential: 'Essential', important: 'Important', optional: 'Could wait' };
export const sortShoppingItems = (items: ShoppingItem[]) => [...items].sort((a, b) =>
    Number(a.purchased) - Number(b.purchased) || priorityRank[a.priority] - priorityRank[b.priority]);

/** A completed shop becomes a clean new list, using paid prices as its best next estimate. */
export function reusableShoppingPlan(list: ShoppingPlan): ShoppingPlan {
    return { ...list, items: list.items.map(item => ({ ...item, purchased: false,
        estimated_unit_price: item.actual_total === null ? item.estimated_unit_price : item.actual_total / item.quantity,
        actual_total: null })) };
}

/** Sum integer line totals: unknown prices never become zero-cost purchases. */
export function shoppingSummary(plan: ShoppingPlan) {
    const factor = 10 ** currencyFractionDigits(plan.currency_code);
    const minor = (n: number) => Math.round(n * factor);
    const budget = minor(plan.budget);
    const buffer = Math.round(budget * plan.buffer_percent / 100);
    const cost = (i: ShoppingItem) => i.purchased && i.actual_total !== null ? minor(i.actual_total)
        // Reused prices can be fractional minor units (three items for £10).
        // Round once per line so multiplying the estimate recovers what was paid.
        : i.estimated_unit_price !== null ? minor(i.estimated_unit_price * i.quantity) : null;
    const bought = plan.items.filter(i => i.purchased);
    const pending = sortShoppingItems(plan.items.filter(i => !i.purchased));
    const spent = bought.reduce((sum, i) => sum + (cost(i) ?? 0), 0);
    const remainingEstimate = pending.reduce((sum, i) => sum + (cost(i) ?? 0), 0);
    // Pending only: a bought item with no total is an unconfirmed purchase, and
    // no row could otherwise be pointed at for the count.
    const unknown = pending.filter(i => cost(i) === null).length;
    const unconfirmedPurchases = bought.filter(i => i.actual_total === null).length;
    let available = budget - buffer - spent;
    const fits: string[] = [];
    const wait: string[] = [];
    const needsPrice: string[] = [];
    // An already bought item consumes money regardless of its priority. Until
    // it has either an estimate or a paid total, no further allocation is safe.
    let higherPriorityUnpriced = bought.some(i => cost(i) === null);
    for (const item of pending) {
        const price = cost(item);
        if (price === null) {
            needsPrice.push(item.id);
            if (item.priority !== 'optional') higherPriorityUnpriced = true;
        } else if (!higherPriorityUnpriced && price <= available) {
            fits.push(item.id);
            available -= price;
        } else wait.push(item.id);
    }
    const categories = [...new Set(plan.items.map(i => i.category))].map(name => ({ name,
        total: plan.items.filter(i => i.category === name).reduce((sum, i) => sum + (cost(i) ?? 0), 0) / factor,
        unknown: plan.items.filter(i => i.category === name && cost(i) === null).length,
    }));
    return { budget: budget / factor, buffer: buffer / factor, spent: spent / factor,
        remainingEstimate: remainingEstimate / factor, projected: (spent + remainingEstimate) / factor,
        headroom: (budget - buffer - spent - remainingEstimate) / factor,
        leftToSpend: (budget - buffer - spent) / factor,
        unknown, unconfirmedPurchases, fits, wait, needsPrice, categories, purchasedCount: bought.length };
}

export class ShoppingProposalStaleError extends Error {
    constructor() {
        super('This list has changed. Open it and ask Atlas for a fresh plan.');
        this.name = 'ShoppingProposalStaleError';
    }
}

/** Why a suggestion was not applied to the saved list, so the editor can say so. */
export class ShoppingProposalError extends Error {
    constructor(readonly reason: 'unreadable' | 'currency' | 'full', message: string, readonly boughtCount = 0) {
        super(message);
        this.name = 'ShoppingProposalError';
    }
}

export function mergeShoppingProposal(proposal: ShoppingProposal, current: ShoppingList | null): ShoppingPlan {
    if (!proposal.list_id) return proposal.plan;
    if (!current || current.id !== proposal.list_id || current.revision !== proposal.revision || current.archived || current.completed_at) {
        throw new ShoppingProposalStaleError();
    }
    if (current.currency_code !== proposal.plan.currency_code) throw new ShoppingProposalError('currency', 'Keep the original list currency.');
    const bought = current.items.filter(i => i.purchased);
    const boughtIds = new Set(bought.map(i => i.id));
    const pending = proposal.plan.items.filter(i => !boughtIds.has(i.id));
    if (pending.length + bought.length > SHOPPING_MAX_ITEMS) {
        throw new ShoppingProposalError('full', `This list is full: ${bought.length} bought items already count towards the ${SHOPPING_MAX_ITEMS}-item limit. Remove some, or start a new list.`, bought.length);
    }
    const merged = parseShoppingPlan({ ...proposal.plan, items: [...pending, ...bought] });
    if (!merged) throw new Error('This plan contains invalid prices or quantities.');
    return merged;
}

/** How many pending items a revision may still propose. Bought items keep their slots. */
export const pendingItemCapacity = (plan: ShoppingPlan) => SHOPPING_MAX_ITEMS - plan.items.filter(i => i.purchased).length;

/** Plan-level fields a revision changes — the review screen names these, since the card can't. */
export function proposalPlanChanges(proposal: ShoppingProposal, current: ShoppingPlan): { field: 'name' | 'store' | 'budget' | 'buffer_percent'; from: string | number; to: string | number }[] {
    const fields = ['name', 'store', 'budget', 'buffer_percent'] as const;
    return fields.filter(f => proposal.plan[f] !== current[f]).map(f => ({ field: f, from: current[f], to: proposal.plan[f] }));
}

/** Money text as the editor can round-trip it: never more decimals than the currency carries. */
export function amountText(value: number | null, currencyCode: string): string {
    if (value === null) return '';
    const factor = 10 ** currencyFractionDigits(currencyCode);
    return String(Math.round(value * factor) / factor);
}

/**
 * Parse typed money. A comma is a decimal mark ("1,50") unless the digits read
 * as thousands groups ("1,234" / "12,345.60"), which matters most in OMR where
 * three fraction digits would otherwise turn 1,234 rial into 1.234.
 */
export function parseAmountText(text: string, currencyCode: string): number | null {
    const digits = currencyFractionDigits(currencyCode);
    const raw = text.trim();
    const grouped = new RegExp(`^\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,${digits}})?$`).test(raw) ? raw.replace(/,/g, '') : raw;
    if (!new RegExp(`^\\d+(?:[.,]\\d{1,${digits}})?$`).test(grouped)) return null;
    const amount = Number(grouped.replace(',', '.'));
    return Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000 ? amount : null;
}

export function shoppingAtlasPrompt(list: ShoppingList): string {
    return `Estimate the missing prices for my “${list.name}” list now. Use reasonable standard pack sizes when needed, keep my ${list.currency_code} ${list.budget} budget and anything already bought, and show me a complete plan I can review. Rough estimates are fine.`;
}

/** After a stale suggestion: a new plan from the latest saved list, whether or not any prices are missing. */
export function shoppingAtlasRefreshPrompt(list: ShoppingList): string {
    return `Take another look at my “${list.name}” list and its ${list.currency_code} ${list.budget} budget. Keep anything already bought and propose an updated plan I can review.`;
}

/**
 * One typed line of the add box → an item name and quantity. "2 milk", "2x milk",
 * "milk x2" and "milk (2)" all mean two. A leading number that is really a size
 * ("6 pack of coke", "2kg rice", "500ml milk") stays in the name with quantity 1.
 */
const SIZE_WORDS = /^(?:(?:pack|packs|pk|pcs?|pieces?|kg|kgs|g|gr|grams?|l|ltr|litres?|liters?|ml|cl|oz|lb|lbs|pints?|inch|in|cm|mm|m)(?![a-z])|%|x\d|-)/i;
export function parseQuickAddLine(line: string): { name: string; quantity: number } | null {
    const text = line.trim().replace(/\s+/g, ' ');
    if (!text) return null;
    const qty = (raw: string) => { const n = Number(raw); return Number.isInteger(n) && n >= 1 && n <= 999 ? n : null; };
    let m = /^(\d{1,3})\s*[x×](?:\s+(.+)|([^\d\s].*))$/i.exec(text);
    if (m && qty(m[1]) !== null) return { name: (m[2] ?? m[3]).trim(), quantity: qty(m[1])! };
    m = /^(.+?)(?:\s+[x×]\s*(\d{1,3})|\s*\(\s*(\d{1,3})\s*\))$/i.exec(text);
    if (m && qty(m[2] ?? m[3]) !== null) return { name: m[1].trim(), quantity: qty(m[2] ?? m[3])! };
    m = /^(\d{1,3})\s+(.+)$/.exec(text);
    if (m && qty(m[1]) !== null && !SIZE_WORDS.test(m[2])) return { name: m[2].trim(), quantity: qty(m[1])! };
    m = /^(\d{1,3})(?=[a-z])(.+)$/i.exec(text);
    if (m && qty(m[1]) !== null && !SIZE_WORDS.test(m[2])) return { name: m[2].trim(), quantity: qty(m[1])! };
    return { name: text, quantity: 1 };
}
/** The whole add box: one item per line or comma. Empty lines are skipped. */
export const parseQuickAdd = (text: string) => text.split(/[\n,]/).map(parseQuickAddLine).filter((v): v is { name: string; quantity: number } => v !== null);
