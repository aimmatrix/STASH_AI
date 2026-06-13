// lib/scanParsing.ts
//
// Pure parsing + duplicate detection for the screenshot transaction scanner.
// Deliberately free of React Native / Expo imports so jest can load it without
// mocking native modules (see the expo-modules-core load-crash gotcha).
//
// Flow: gemini-proxy `scan_transactions` returns raw model text → parseScanResult
// validates it into ScannedTransaction rows → flagDuplicates marks rows that look
// like (a) repeats within the batch (overlapping screenshots) or (b) transactions
// the user already logged recently. Flagged rows default to excluded in the UI
// but stay one tap away from being included.

export const SCAN_CATEGORIES = [
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment',
    'Health', 'Subscriptions', 'Savings', 'Other',
] as const;

const CATEGORY_SET = new Set<string>(SCAN_CATEGORIES);

export type ScanDirection = 'expense' | 'income';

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
/** A scanned row matching a recent txn within this many days is flagged. */
const DUPLICATE_WINDOW_DAYS = 3;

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
        });
    }

    return rows;
}

function merchantsLookAlike(a: string, b: string): boolean {
    if (!a || !b) return false;
    if (a === b) return true;
    // "tesco" vs "tesco stores" — containment on the normalized core.
    return a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a));
}

/**
 * Flag scanned rows that match a recently logged transaction (same amount,
 * similar merchant, within ±DUPLICATE_WINDOW_DAYS). Returns new row objects —
 * the input array is not mutated. In-batch flags are preserved.
 */
export function flagDuplicates(
    scanned: ScannedTransaction[],
    recent: RecentTransactionLike[],
): ScannedTransaction[] {
    const candidates = recent
        .map((t) => {
            const amount = typeof t.amount === 'number' ? Math.round(Math.abs(t.amount) * 100) / 100 : null;
            const time = t.created_at ? new Date(t.created_at).getTime() : NaN;
            if (amount === null || amount <= 0 || Number.isNaN(time)) return null;
            // Direction-aware when the row carries a usable type; rows with
            // other/missing types match either direction (legacy behavior).
            const direction: ScanDirection | null =
                t.type === 'expense' || t.type === 'income' ? t.type : null;
            return { merchant: normalizeMerchant(t.merchant ?? ''), amount, time, direction };
        })
        .filter((c): c is { merchant: string; amount: number; time: number; direction: ScanDirection | null } => c !== null);

    if (candidates.length === 0) return scanned.map((row) => ({ ...row }));

    return scanned.map((row) => {
        if (row.duplicate) return { ...row };
        const rowTime = new Date(`${row.dateISO}T12:00:00Z`).getTime();
        const rowMerchant = normalizeMerchant(row.merchant);
        const hit = candidates.some((c) =>
            c.amount === row.amount &&
            (c.direction === null || c.direction === row.direction) &&
            Math.abs(c.time - rowTime) <= DUPLICATE_WINDOW_DAYS * MS_PER_DAY &&
            merchantsLookAlike(c.merchant, rowMerchant),
        );
        return hit
            ? { ...row, duplicate: true, duplicateReason: 'history' as const }
            : { ...row };
    });
}

/** Net wallet/balance effect of a set of rows: positive = money out. */
export function totalOutgoing(rows: Pick<ScannedTransaction, 'amount' | 'direction'>[]): number {
    const net = rows.reduce(
        (sum, r) => sum + (r.direction === 'expense' ? r.amount : -r.amount),
        0,
    );
    return Math.round(net * 100) / 100;
}
