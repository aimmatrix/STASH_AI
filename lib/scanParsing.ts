// lib/scanParsing.ts
//
// Pure parsing + duplicate detection for the screenshot transaction scanner.
// Deliberately free of React Native / Expo imports so jest can load it without
// mocking native modules (see the expo-modules-core load-crash gotcha).
//
// Flow: gemini-proxy `scan_transactions` returns raw model text → parseScanResult
// validates it into ScannedTransaction rows → flagDuplicates marks rows that look
// like (a) repeats within the batch (overlapping screenshots) or (b) transactions
// the user already logged on the SAME day. Flagged rows default to excluded in the
// UI but stay one tap away from being included. A similar charge on a nearby but
// different day is a genuine repeat purchase (daily parking, two Lime rides): it
// stays included and only carries a `similarTo` hint.

export const SCAN_CATEGORIES = [
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment',
    'Health', 'Subscriptions', 'Savings', 'Other',
] as const;

const CATEGORY_SET = new Set<string>(SCAN_CATEGORIES);

export type ScanDirection = 'expense' | 'income';

/** Billing cadence shared with lib/subscriptionDetector + subscriptionBilling. */
export type SubscriptionCycle = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

const CYCLE_SET = new Set<SubscriptionCycle>(['weekly', 'biweekly', 'monthly', 'yearly']);

/**
 * Merchants that are almost always recurring — mirrors the keyword list in
 * supabase/functions/analyze-bank-statement so a screenshot scan flags the same
 * subscriptions a full statement import would. Used as a client-side fallback
 * for when the model doesn't set `isSubscription` (e.g. a gym filed under Health
 * or a phone bill filed under Bills).
 */
const SUBSCRIPTION_MERCHANT_RE = /\b(netflix|spotify|disney|prime video|amazon prime|amazon music|apple\.?com\/?bill|itunes|icloud|apple (tv|music|one|arcade)|youtube premium|now ?tv|dazn|hulu|hbo|paramount|audible|deezer|tidal|adobe|canva|office ?365|google (one|storage|workspace)|dropbox|notion|patreon|substack|chatgpt|openai|claude|anthropic|midjourney|github|nordvpn|expressvpn|surfshark|vpn|puregym|the gym|gymbox|fitness first|peloton|strava|duolingo|game ?pass|ps ?plus|o2|vodafone|\bee\b|giffgaff|sky mobile|talktalk|broadband|insurance|calm|headspace|grammarly|1password|lastpass)\b/i;

/** True when merchant/category strongly suggest a recurring subscription. */
export function looksLikeSubscription(merchant: string, category: string): boolean {
    if (category === 'Subscriptions') return true;
    return SUBSCRIPTION_MERCHANT_RE.test(merchant);
}

export interface ScannedTransaction {
    /** Stable local id for list keys / edits (not persisted). */
    id: string;
    merchant: string;
    /** Always positive — `direction` carries the sign. */
    amount: number;
    direction: ScanDirection;
    /** YYYY-MM-DD. Defaults to the scan day when the model couldn't read one. */
    dateISO: string;
    category: string;
    /** 0..1 from the model; drives the "check this one" hint. */
    confidence: number;
    /** True when this row looks like a repeat (in-batch or vs recent history). */
    duplicate: boolean;
    /** Why it was flagged — shown in the review UI. */
    duplicateReason: 'batch' | 'history' | null;
    /**
     * YYYY-MM-DD of a similar already-logged transaction (same amount, look-alike
     * merchant) on a DIFFERENT nearby day (within DUPLICATE_WINDOW_DAYS). Such a
     * row is NOT a duplicate — it stays included — the UI just shows a hint.
     */
    similarTo: string | null;
    /**
     * True when the row looks like a recurring subscription / membership / bill.
     * Set from the model's `isSubscription` flag, the Subscriptions category, or
     * a known-merchant keyword match. Drives the post-scan "track this?" prompt.
     */
    isSubscription: boolean;
    /** Billing cadence the model inferred, else null — pre-fills a new sub's cycle. */
    suggestedCycle: SubscriptionCycle | null;
}

export interface RecentTransactionLike {
    merchant: string | null;
    /** Signed, as stored in the transactions table (negative = expense). */
    amount: number | null;
    /** transactions.type — when 'expense'/'income', dupes must match direction. */
    type?: string | null;
    created_at: string | null;
}

const MAX_SCAN_AMOUNT = 1_000_000;
const MAX_ROWS = 60;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** A scanned row matching a recent txn within this many days gets flagged / hinted. */
export const DUPLICATE_WINDOW_DAYS = 3;

/** Lowercased alphanumeric core of a merchant string, for fuzzy matching. */
export function normalizeMerchant(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function isValidISODate(s: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Clamp a model-supplied date into something sane: a valid ISO date no later
 * than today and no older than a year. Anything else falls back to today.
 */
function sanitizeDate(raw: unknown, todayISO: string): string {
    if (typeof raw !== 'string' || !isValidISODate(raw)) return todayISO;
    const date = new Date(`${raw}T00:00:00Z`).getTime();
    const today = new Date(`${todayISO}T00:00:00Z`).getTime();
    if (date > today) return todayISO;
    if (today - date > 366 * MS_PER_DAY) return todayISO;
    return raw;
}

function sanitizeAmount(raw: unknown): number | null {
    const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseFloat(raw) : NaN;
    if (!Number.isFinite(n)) return null;
    const abs = Math.abs(n);
    if (abs <= 0 || abs > MAX_SCAN_AMOUNT) return null;
    return Math.round(abs * 100) / 100;
}

/**
 * Parse the raw gemini-proxy `scan_transactions` response into validated rows.
 * Tolerates markdown fences, a bare array, or {"transactions":[...]}. Invalid
 * rows are dropped rather than failing the whole scan. Exact in-batch repeats
 * (same merchant/amount/date) beyond the first are kept but flagged as
 * duplicates so overlapping screenshots don't double-log.
 */
export function parseScanResult(raw: string, todayISO: string): ScannedTransaction[] {
    let text = (raw ?? '').replace(/```json?\s*/g, '').replace(/```/g, '').trim();
    if (!text) return [];

    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        // Salvage the outermost JSON object/array if prose leaked in.
        const first = text.search(/[{[]/);
        const last = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
        if (first === -1 || last <= first) return [];
        try {
            parsed = JSON.parse(text.slice(first, last + 1));
        } catch {
            return [];
        }
    }

    const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { transactions?: unknown[] })?.transactions)
            ? (parsed as { transactions: unknown[] }).transactions
            : [];

    const rows: ScannedTransaction[] = [];
    const seen = new Set<string>();

    for (const item of list) {
        if (rows.length >= MAX_ROWS) break;
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;

        const amount = sanitizeAmount(r.amount);
        if (amount === null) continue;

        const merchant = typeof r.merchant === 'string' ? r.merchant.trim().slice(0, 60) : '';
        if (!merchant) continue;

        const direction: ScanDirection = r.direction === 'income' ? 'income' : 'expense';
        const category = typeof r.category === 'string' && CATEGORY_SET.has(r.category) ? r.category : 'Other';
        const dateISO = sanitizeDate(r.date, todayISO);
        const confidenceRaw = typeof r.confidence === 'number' ? r.confidence : 1;
        const confidence = Math.min(1, Math.max(0, confidenceRaw));

        // Subscription signal: trust the model's explicit flag; keyword fallback
        // only when the model omitted isSubscription (undefined). Income is never
        // a subscription.
        const isSubscription = direction === 'expense'
            && (r.isSubscription === true
                || (r.isSubscription === undefined && looksLikeSubscription(merchant, category)));
        const rawCycle = typeof r.cycle === 'string' ? r.cycle.toLowerCase() : '';
        const suggestedCycle: SubscriptionCycle | null =
            CYCLE_SET.has(rawCycle as SubscriptionCycle) ? (rawCycle as SubscriptionCycle) : null;

        const key = `${normalizeMerchant(merchant)}|${amount.toFixed(2)}|${dateISO}|${direction}`;
        const isBatchDupe = seen.has(key);
        seen.add(key);

        rows.push({
            id: `scan-${rows.length}-${key.slice(0, 24)}`,
            merchant,
            amount,
            direction,
            dateISO,
            category,
            confidence,
            duplicate: isBatchDupe,
            duplicateReason: isBatchDupe ? 'batch' : null,
            similarTo: null,
            isSubscription,
            suggestedCycle,
        });
    }

    return rows;
}

/**
 * Analytics only: parseScanResult's row cap. Past it the rest of the list is
 * never read, so the screen cannot count invalid rows there.
 */
export const SCAN_MAX_ROWS = MAX_ROWS;

/** What the raw `scan_transactions` reply looked like (analytics `response_shape`). */
export type ScanResponseShape = 'empty_text' | 'unparseable' | 'no_list' | 'list';

/**
 * Analytics only: the shape of a raw `scan_transactions` reply, so an empty
 * read can be told apart from one the parser could not understand (both give
 * parseScanResult's `[]`). A separate pass over the same text that never
 * touches parseScanResult: the same fence stripping and prose salvage, and the
 * list found the same way (a bare array, or `transactions`). `listLength` is
 * that list's raw length, before any row was dropped. Never throws.
 */
export function scanResponseShape(raw: string): { shape: ScanResponseShape; listLength: number } {
    try {
        const text = (typeof raw === 'string' ? raw : '').replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        if (!text) return { shape: 'empty_text', listLength: 0 };

        let parsed: unknown;
        try {
            parsed = JSON.parse(text);
        } catch {
            const first = text.search(/[{[]/);
            const last = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
            if (first === -1 || last <= first) return { shape: 'unparseable', listLength: 0 };
            try {
                parsed = JSON.parse(text.slice(first, last + 1));
            } catch {
                return { shape: 'unparseable', listLength: 0 };
            }
        }

        const list = Array.isArray(parsed)
            ? parsed
            : Array.isArray((parsed as { transactions?: unknown[] } | null)?.transactions)
                ? (parsed as { transactions: unknown[] }).transactions
                : null;
        return list ? { shape: 'list', listLength: list.length } : { shape: 'no_list', listLength: 0 };
    } catch {
        return { shape: 'unparseable', listLength: 0 };
    }
}

function merchantsLookAlike(a: string, b: string): boolean {
    if (!a || !b) return false;
    if (a === b) return true;
    // "tesco" vs "tesco stores" — containment on the normalized core.
    return a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a));
}

/**
 * Local calendar date (YYYY-MM-DD) of an ISO timestamp, or null when it doesn't
 * parse. Scanned rows are stored at local noon and manual rows at the real time,
 * so the device-local date is the day the user sees the transaction under.
 */
export function localDateOfISO(iso: string): string | null {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const y = String(d.getFullYear()).padStart(4, '0');
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/** Whole calendar days between two YYYY-MM-DD strings (DST-proof: UTC midnights). */
function calendarDayDiff(a: string, b: string): number {
    return Math.round(
        (new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime()) / MS_PER_DAY,
    );
}

/**
 * Compare scanned rows with recently logged transactions (same amount, similar
 * merchant, within ±DUPLICATE_WINDOW_DAYS):
 *   - same calendar day  → duplicate (excluded by default), reason 'history'
 *   - different nearby day → NOT a duplicate; `similarTo` = the closest such day
 * Returns new row objects — the input array is not mutated. In-batch flags are
 * preserved.
 */
export function flagDuplicates(
    scanned: ScannedTransaction[],
    recent: RecentTransactionLike[],
): ScannedTransaction[] {
    type Candidate = { merchant: string; amount: number; dateISO: string; direction: ScanDirection | null };
    const candidates = recent
        .map((t): Candidate | null => {
            const amount = typeof t.amount === 'number' ? Math.round(Math.abs(t.amount) * 100) / 100 : null;
            const dateISO = t.created_at ? localDateOfISO(t.created_at) : null;
            if (amount === null || amount <= 0 || dateISO === null) return null;
            // Direction-aware when the row carries a usable type; rows with
            // other/missing types match either direction (legacy behavior).
            const direction: ScanDirection | null =
                t.type === 'expense' || t.type === 'income' ? t.type : null;
            return { merchant: normalizeMerchant(t.merchant ?? ''), amount, dateISO, direction };
        })
        .filter((c): c is Candidate => c !== null);

    if (candidates.length === 0) return scanned.map((row) => ({ ...row }));

    return scanned.map((row) => {
        if (row.duplicate) return { ...row };
        const rowMerchant = normalizeMerchant(row.merchant);
        let sameDay = false;
        let nearest: { dateISO: string; gap: number } | null = null;
        for (const c of candidates) {
            if (c.amount !== row.amount) continue;
            if (c.direction !== null && c.direction !== row.direction) continue;
            if (!merchantsLookAlike(c.merchant, rowMerchant)) continue;
            const gap = Math.abs(calendarDayDiff(c.dateISO, row.dateISO));
            if (gap > DUPLICATE_WINDOW_DAYS) continue;
            if (gap === 0) { sameDay = true; break; }
            if (!nearest || gap < nearest.gap) nearest = { dateISO: c.dateISO, gap };
        }
        if (sameDay) return { ...row, duplicate: true, duplicateReason: 'history' as const };
        if (nearest) return { ...row, similarTo: nearest.dateISO };
        return { ...row };
    });
}

/** Earliest ISO timestamp to fetch recent txns for duplicate detection. */
export function duplicateFetchSinceISO(
    rows: Pick<ScannedTransaction, 'dateISO'>[],
    windowDays: number = DUPLICATE_WINDOW_DAYS,
): string {
    if (rows.length === 0) return new Date(0).toISOString();
    const minDate = rows.reduce((min, r) => (r.dateISO < min ? r.dateISO : min), rows[0].dateISO);
    const since = new Date(`${minDate}T00:00:00Z`);
    since.setUTCDate(since.getUTCDate() - windowDays);
    return since.toISOString();
}

/** Net wallet/balance effect of a set of rows: positive = money out. */
export function totalOutgoing(rows: Pick<ScannedTransaction, 'amount' | 'direction'>[]): number {
    const net = rows.reduce(
        (sum, r) => sum + (r.direction === 'expense' ? r.amount : -r.amount),
        0,
    );
    return Math.round(net * 100) / 100;
}

/** Balance the screenshot itself showed (the bank app's own figure). */
export interface ScanBalance {
    /** Signed, 2dp — negative = overdrawn. */
    amount: number;
    /** Uppercase ISO 4217 code, or null when the model couldn't tell. */
    currency: string | null;
}

/**
 * Pull the optional top-level `"balance": {"amount", "currency"}` out of the
 * raw `scan_transactions` response. Missing (older server), malformed or
 * out-of-range → null. Never throws.
 */
export function parseScanBalance(raw: string): ScanBalance | null {
    try {
        const text = (typeof raw === 'string' ? raw : '').replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        if (!text) return null;

        let parsed: unknown;
        try {
            parsed = JSON.parse(text);
        } catch {
            const first = text.indexOf('{');
            const last = text.lastIndexOf('}');
            if (first === -1 || last <= first) return null;
            parsed = JSON.parse(text.slice(first, last + 1));
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

        const bal = (parsed as { balance?: unknown }).balance;
        if (!bal || typeof bal !== 'object' || Array.isArray(bal)) return null;
        const b = bal as { amount?: unknown; currency?: unknown };

        // Plain numbers or plain numeric strings only — "£826.77" is not trusted.
        const n = typeof b.amount === 'number'
            ? b.amount
            : typeof b.amount === 'string' && /^-?\d+(\.\d+)?$/.test(b.amount.trim())
                ? parseFloat(b.amount)
                : NaN;
        if (!Number.isFinite(n) || Math.abs(n) > MAX_SCAN_AMOUNT) return null;

        const currency = typeof b.currency === 'string' && /^[A-Za-z]{3}$/.test(b.currency.trim())
            ? b.currency.trim().toUpperCase()
            : null;
        // `+ 0` folds -0 into 0.
        return { amount: Math.round(n * 100) / 100 + 0, currency };
    } catch {
        return null;
    }
}
