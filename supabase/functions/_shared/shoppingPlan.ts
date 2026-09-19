/** Shared trust boundary for Atlas shopping proposals and saved list payloads. */
export const SHOPPING_PRIORITIES = ['essential', 'important', 'optional'] as const;
export type ShoppingPriority = typeof SHOPPING_PRIORITIES[number];
export interface ShoppingItem {
    id: string;
    name: string;
    category: string;
    quantity: number;
    estimated_unit_price: number | null;
    priority: ShoppingPriority;
    purchased: boolean;
    actual_total: number | null;
}
export interface ShoppingPlan {
    name: string;
    store: string;
    currency_code: string;
    budget: number;
    buffer_percent: number;
    items: ShoppingItem[];
}
export interface ShoppingProposal {
    kind: 'shopping_list';
    list_id: string | null;
    revision: number | null;
    plan: ShoppingPlan;
}
export const SHOPPING_MAX_ITEMS = 100;
export const SHOPPING_CURRENCIES = ['GBP', 'EUR', 'USD', 'CAD', 'AUD', 'NGN', 'AED', 'TRY', 'OMR'];
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const label = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
const amount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1_000_000;
export const shoppingId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);

/** Only these errors prove the optional shopping schema is not deployed. */
export function shoppingSchemaUnavailable(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const e = error as { code?: unknown };
    const code = typeof e.code === 'string' ? e.code.toUpperCase() : '';
    return ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(code);
}

export interface ShoppingContextResolution {
    plan: ShoppingPlan;
    listId: string;
    revision: number;
    localOnly: boolean;
}

/** Bind revisions to the snapshot actually read for this turn, never a model's
 * guess or a version copied from chat history. The client still compares this
 * version at review/save time so edits made during generation remain protected.
 */
export function parseShoppingProposalForContext(raw: unknown, context: ShoppingContextResolution | null): ShoppingProposal | null {
    if (!record(raw)) return null;
    if (raw.list_id == null) return parseShoppingProposal(raw);
    // With no saved-list context, an id invented or copied from history must
    // not turn a new shopping plan into an unusable revision. Review as a new
    // draft; the app assigns its own stable id and requires an explicit save.
    if (!context) return parseShoppingProposal({ ...raw, list_id: null, revision: null });
    if (raw.list_id !== context.listId) return null;
    const proposal = parseShoppingProposal({ ...raw, revision: context.revision });
    if (!proposal || proposal.plan.currency_code !== context.plan.currency_code) return null;
    return proposal;
}

/**
 * Resolve the context Atlas may revise. An owner-scoped active server row is
 * canonical. A client snapshot is accepted only for the development fallback
 * where an explicit database code proves the shopping schema is absent.
 */
export function resolveShoppingContext(input: {
    requestedId: string;
    serverRow: unknown;
    serverError: unknown;
    localSnapshot: unknown;
}): ShoppingContextResolution | null {
    if (record(input.serverRow)) {
        if (input.serverRow.id !== input.requestedId || input.serverRow.archived === true || input.serverRow.completed_at != null) return null;
        const plan = parseShoppingPlan(input.serverRow.plan);
        const revision = input.serverRow.revision;
        if (!plan || !Number.isInteger(revision) || Number(revision) < 1) return null;
        return { plan, listId: input.requestedId, revision: Number(revision), localOnly: false };
    }
    if (!shoppingSchemaUnavailable(input.serverError) || !record(input.localSnapshot)) return null;
    if (input.localSnapshot.list_id !== input.requestedId) return null;
    const revision = input.localSnapshot.revision;
    const plan = parseShoppingPlan(input.localSnapshot);
    if (!plan || !Number.isInteger(revision) || Number(revision) < 1) return null;
    return { plan, listId: input.requestedId, revision: Number(revision), localOnly: true };
}

export function parseShoppingPlan(raw: unknown): ShoppingPlan | null {
    if (!record(raw) || !label(raw.name, 80) || typeof raw.store !== 'string' || raw.store.length > 80 ||
        !SHOPPING_CURRENCIES.includes(raw.currency_code as string) || !amount(raw.budget) ||
        typeof raw.buffer_percent !== 'number' || !Number.isFinite(raw.buffer_percent) || raw.buffer_percent < 0 || raw.buffer_percent > 50 ||
        !Array.isArray(raw.items) || raw.items.length > SHOPPING_MAX_ITEMS) return null;
    const items: ShoppingItem[] = [];
    const ids = new Set<string>();
    for (const i of raw.items) {
        if (!record(i) || !shoppingId(i.id) || ids.has(i.id) || !label(i.name, 100) || !label(i.category, 40) ||
            !Number.isInteger(i.quantity) || (i.quantity as number) < 1 || (i.quantity as number) > 999 ||
            (i.estimated_unit_price !== null && !amount(i.estimated_unit_price)) ||
            !SHOPPING_PRIORITIES.includes(i.priority as ShoppingPriority) || typeof i.purchased !== 'boolean' ||
            (i.actual_total !== null && !amount(i.actual_total)) || (!i.purchased && i.actual_total !== null)) return null;
        ids.add(i.id);
        items.push({ id: i.id, name: (i.name as string).trim(), category: (i.category as string).trim(),
            quantity: i.quantity as number, estimated_unit_price: i.estimated_unit_price as number | null,
            priority: i.priority as ShoppingPriority, purchased: i.purchased, actual_total: i.actual_total as number | null });
    }
    return { name: (raw.name as string).trim(), store: raw.store.trim(), currency_code: raw.currency_code as string,
        budget: raw.budget, buffer_percent: raw.buffer_percent, items };
}

const clip = (v: unknown, max: number, fallback: string) => {
    const t = typeof v === 'string' ? v.trim() : '';
    return t ? t.slice(0, max) : fallback;
};

/**
 * Proposals are model output, so recoverable slips (a long category, a missing
 * or duplicate id) are normalised rather than rejected — a rejected proposal
 * renders no card while the reply still says "Review the list below". Money
 * and quantities stay strict: a wrong number is worse than no card.
 */
export function parseShoppingProposal(raw: unknown): ShoppingProposal | null {
    if (!record(raw) || raw.kind !== 'shopping_list' || !record(raw.plan) || !Array.isArray(raw.plan.items)) return null;
    if (raw.list_id != null && (!shoppingId(raw.list_id) || !Number.isInteger(raw.revision) || (raw.revision as number) < 1)) return null;
    const used = new Set<string>();
    const items = raw.plan.items.map(item => {
        if (!record(item)) return item;
        let id = shoppingId(item.id) && !used.has(item.id) ? item.id : null;
        for (let n = 1; id === null; n++) if (!used.has(`suggested-${n}`)) id = `suggested-${n}`;
        used.add(id);
        // AI may only propose pending items. Purchases are always retained from the saved list.
        // These fields are model output rather than persisted data. Recover the
        // common omission cases so one forgotten key does not make the review
        // card disappear after Atlas has promised it. We still reject invalid
        // values that were explicitly supplied (negative prices, fractional
        // quantities, unknown priorities) at the parseShoppingPlan boundary.
        return {
            ...item,
            id,
            name: clip(item.name, 100, ''),
            category: clip(item.category, 40, 'Other'),
            quantity: item.quantity === undefined ? 1 : item.quantity,
            estimated_unit_price: item.estimated_unit_price === undefined ? null : item.estimated_unit_price,
            priority: item.priority === undefined ? 'important' : item.priority,
            purchased: false,
            actual_total: null,
        };
    });
    const plan = parseShoppingPlan({ ...raw.plan, name: clip(raw.plan.name, 80, ''), store: clip(raw.plan.store, 80, ''), items });
    if (!plan || plan.items.length === 0) return null;
    return { kind: 'shopping_list', list_id: raw.list_id as string ?? null,
        revision: raw.list_id == null ? null : raw.revision as number, plan };
}
