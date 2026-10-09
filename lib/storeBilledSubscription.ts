// lib/storeBilledSubscription.ts
//
// Some charges name the shop that took the money, not the thing you pay for.
// Every App Store subscription lands on a bank statement as "APPLE.COM/BILL",
// whether it is iCloud, a game or a dating app; Google Play and PayPal do the
// same. A list of four rows all called "Apple" tells the user nothing, and the
// duplicate check reads them as one service paid four times.
//
// So when a subscription is only known by its biller, the app asks which app
// it is. The user's answer becomes `merchant` (the display + identity column)
// and the biller's label stays in `name`, so the row can still say "via Apple"
// and a later statement import can still recognise the bank's own wording.
// Pure + unit-tested; no database change needed.

export type StoreBiller = 'Apple' | 'Google Play' | 'PayPal';

/** Common apps billed through each store, offered as one-tap answers. */
export const STORE_BILLER_SUGGESTIONS: Record<StoreBiller, readonly string[]> = {
    Apple: ['iCloud+', 'Apple Music', 'Apple TV+', 'Apple One', 'ChatGPT Plus', 'YouTube Premium'],
    'Google Play': ['YouTube Premium', 'Google One', 'ChatGPT Plus', 'Duolingo'],
    PayPal: [],
};

function normalise(label: string): string {
    return label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const APPLE_EXACT = new Set(['apple', 'apple com', 'apple services', 'apple bill', 'app store', 'apple app store', 'itunes']);

/**
 * The store that billed this charge, when the label names ONLY the store.
 * "APPLE.COM/BILL" → Apple; "Apple Music" or "iCloud" → null (already named);
 * "PAYPAL *SPOTIFY" → null (the app follows the star).
 */
export function storeBillerFor(label: string | null | undefined): StoreBiller | null {
    const raw = typeof label === 'string' ? label.trim() : '';
    if (!raw) return null;
    const n = normalise(raw);
    if (!n) return null;

    if (APPLE_EXACT.has(n) || /\bapple com bill\b/.test(n) || /\bitunes com\b/.test(n)) return 'Apple';

    // "GOOGLE *YouTube" names the app after the star; "GOOGLE *Google Play"
    // and plain "Google Play" do not.
    const googleStar = /^google\s*\*(.*)$/i.exec(raw);
    if (googleStar) {
        const rest = normalise(googleStar[1]);
        if (!rest || /^google play\b/.test(rest)) return 'Google Play';
    } else if (n === 'google' || /^google play\b/.test(n)) {
        return 'Google Play';
    }

    if (/^paypal\b/.test(n) && !/\*/.test(raw)) return 'PayPal';

    return null;
}

type SubLabels = { merchant?: string | null; name?: string | null };

function clean(value: string | null | undefined): string {
    return typeof value === 'string' ? value.trim() : '';
}

/**
 * The biller to ask about, when the user has not yet said which app this is.
 * Uses the same merchant → name order as subscriptionDisplayName.
 */
export function storeBillerToName(row: SubLabels | null | undefined): StoreBiller | null {
    if (!row) return null;
    return storeBillerFor(clean(row.merchant) || clean(row.name));
}

/**
 * "via Apple": the store that bills a subscription the user has already named.
 * Null for ordinary rows and for rows still waiting for a name.
 */
export function billedVia(row: SubLabels | null | undefined): StoreBiller | null {
    if (!row) return null;
    const merchant = clean(row.merchant);
    if (!merchant || storeBillerFor(merchant)) return null;
    return storeBillerFor(clean(row.name));
}

/**
 * What to write to the `name` column when a subscription is renamed.
 * Normally `name` follows `merchant`; for a store-billed row it keeps the
 * bank's own label so "via Apple" and statement matching survive the rename.
 */
export function nameColumnForRename(previous: SubLabels | null | undefined, nextMerchant: string): string {
    const next = nextMerchant.trim();
    if (!previous || storeBillerFor(next)) return next;
    const prevMerchant = clean(previous.merchant);
    const prevName = clean(previous.name);
    if (storeBillerFor(prevMerchant)) return prevMerchant;
    if (!prevMerchant && storeBillerFor(prevName)) return prevName;
    if (billedVia(previous)) return prevName;
    return next;
}

/**
 * The label that says which service a subscription-like row is, for grouping
 * (duplicate detection). Prefers whichever of name/merchant is not a bare
 * store biller; returns '' when the row is ONLY known by its biller, because
 * two "Apple" charges are not evidence of paying for one thing twice.
 */
export function serviceLabel(row: SubLabels | null | undefined): string {
    if (!row) return '';
    for (const candidate of [clean(row.name), clean(row.merchant)]) {
        if (candidate && !storeBillerFor(candidate)) return candidate;
    }
    return '';
}
