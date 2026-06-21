/**
 * supabase/functions/_shared/merchantNudge.ts — PURE Deno port, no I/O
 *
 * Server-side port of lib/merchantNormalize.ts + lib/merchantInsights.ts.
 * MUST produce IDENTICAL results to the client logic for the same inputs.
 * Thresholds and exclusion logic are verbatim copies from those files.
 *
 * Exported from here and consumed by notify-merchant-nudge/index.ts.
 */

// ─── normalizeMerchant (ported from lib/merchantNormalize.ts) ─────────────────

/** Alias → canonical brand name. Verbatim copy from lib/merchantNormalize.ts. */
const CANONICAL_MAP: Record<string, string> = {
    // Tesco
    'TESCO': 'Tesco',
    'TESCO STORES': 'Tesco',
    'TESCO EXPRESS': 'Tesco',
    'TESCO METRO': 'Tesco',
    // Sainsbury's
    'SAINSBURYS': "Sainsbury's",
    'SAINSBURY': "Sainsbury's",
    "SAINSBURY'S": "Sainsbury's",
    // Asda
    'ASDA': 'Asda',
    // Aldi
    'ALDI': 'Aldi',
    // Lidl
    'LIDL': 'Lidl',
    // Waitrose
    'WAITROSE': 'Waitrose',
    'WAITROSE & PARTNERS': 'Waitrose',
    'WAITROSE AND PARTNERS': 'Waitrose',
    // Morrisons
    'MORRISONS': 'Morrisons',
    'MORRISON': 'Morrisons',
    // Co-op
    'COOP': 'Co-op',
    'CO OP': 'Co-op',
    'THE CO-OPERATIVE': 'Co-op',
    'CO-OP': 'Co-op',
    'CO-OPERATIVE': 'Co-op',
    // Marks & Spencer
    'M&S': 'Marks & Spencer',
    'MARKS AND SPENCER': 'Marks & Spencer',
    'MARKS SPENCER': 'Marks & Spencer',
    'M AND S': 'Marks & Spencer',
    'MARKS & SPENCER': 'Marks & Spencer',
    // Iceland
    'ICELAND': 'Iceland',
    // Amazon
    'AMAZON': 'Amazon',
    'AMZN': 'Amazon',
    'AMAZON.CO.UK': 'Amazon',
    'AMAZON MKTPLACE': 'Amazon',
    'AMAZON MARKETPLACE': 'Amazon',
    // Uber
    'UBER': 'Uber',
    // Uber Eats
    'UBER EATS': 'Uber Eats',
    'UBEREATS': 'Uber Eats',
    // Deliveroo
    'DELIVEROO': 'Deliveroo',
    // Just Eat
    'JUST EAT': 'Just Eat',
    'JUSTEAT': 'Just Eat',
    // Costa
    'COSTA': 'Costa',
    'COSTA COFFEE': 'Costa',
    // Starbucks
    'STARBUCKS': 'Starbucks',
    // Pret
    'PRET': 'Pret',
    'PRET A MANGER': 'Pret',
    // McDonald's
    "MCDONALD'S": "McDonald's",
    'MCDONALDS': "McDonald's",
    // Greggs
    'GREGGS': 'Greggs',
    // Boots
    'BOOTS': 'Boots',
    // Superdrug
    'SUPERDRUG': 'Superdrug',
};

// ─── Comparability groups (BYTE-FOR-BYTE copy of lib/merchantNormalize.ts) ─────
//
// canonical brand (output of normalizeMerchant) -> comparability group key.
// A brand lives in AT MOST ONE group. Membership is on the canonical string,
// so all aliases (TESCO EXPRESS 3492 -> 'Tesco') map correctly via normalizeMerchant first.
// Substitutability is proven ONLY by co-membership in this hand-curated competitive set,
// NEVER by sharing an auto-assigned spend bucket.
export const MERCHANT_COMPARABLE_GROUP: Record<string, string> = {
    // supermarket — full-basket grocery competitors (mirrors MERCHANT_PRICE_TIER exactly)
    'Tesco': 'supermarket', "Sainsbury's": 'supermarket', 'Asda': 'supermarket',
    'Aldi': 'supermarket', 'Lidl': 'supermarket', 'Waitrose': 'supermarket',
    'Morrisons': 'supermarket', 'Co-op': 'supermarket', 'Marks & Spencer': 'supermarket',
    'Iceland': 'supermarket',
    // coffee — high-street coffee, a flat white is fungible across these chains
    'Costa': 'coffee', 'Starbucks': 'coffee', 'Pret': 'coffee', 'Caffè Nero': 'coffee',
    // food_delivery — aggregators with overlapping restaurant inventory; same delivered meal, different fees
    'Uber Eats': 'food_delivery', 'Deliveroo': 'food_delivery', 'Just Eat': 'food_delivery',
};

// human label for the {category} placeholder in card + push copy (one per group)
export const MERCHANT_GROUP_LABEL: Record<string, string> = {
    supermarket: 'supermarket',
    coffee: 'coffee',
    food_delivery: 'takeaway',
};

// helper — undefined => merchant has no comparability group => drop the row
export function getMerchantGroup(canonicalBrand: string): string | undefined {
    return MERCHANT_COMPARABLE_GROUP[canonicalBrand];
}

/** Strip diacritics (NFD → remove combining marks → NFC). */
function stripDiacritics(s: string): string {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}

/** Convert a cleaned, uppercase string to Title Case. */
function toTitleCase(s: string): string {
    return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Normalize a raw bank merchant string to a canonical brand name.
 * Verbatim port of lib/merchantNormalize.ts::normalizeMerchant.
 */
export function normalizeMerchant(raw: string): string {
    if (!raw || !raw.trim()) return 'Unknown';

    let s = raw.toUpperCase().trim();

    // Strip diacritics
    s = stripDiacritics(s);

    // Remove noise tokens (whole-word)
    s = s
        .replace(/\bPOS\b/g, '')
        .replace(/\bDD\b/g, '')
        .replace(/\bCARD\b/g, '')
        .replace(/\bPURCHASE\b/g, '');

    // Remove asterisk
    s = s.replace(/\*/g, ' ');

    // Remove trailing digit runs / ref codes
    s = s.replace(/\s+\d{4,}[\w\s]*/g, '');
    // Remove standalone trailing codes like "REF123", "TXN456"
    s = s.replace(/\s+[A-Z]{1,4}\d{3,}\s*$/g, '');

    // Collapse whitespace
    s = s.replace(/\s+/g, ' ').trim();

    if (!s) return 'Unknown';

    // Canonical map lookup
    if (CANONICAL_MAP[s]) return CANONICAL_MAP[s];

    // Title case fallback
    const titled = toTitleCase(s);
    if (!titled.trim()) return 'Unknown';
    return titled;
}

// ─── Internal-transfer exclusion (ported from lib/merchantInsights.ts) ────────

// Verbatim copy of EXCLUDED_CATEGORIES + INTERNAL_NAME_RE from lib/merchantInsights.ts.
const EXCLUDED_CATEGORIES = new Set(['savings', 'transfer', 'transfers', 'income', 'savings ']);
const INTERNAL_NAME_RE = /(locked|unlock|withdraw|manual stash|auto[- ]?stash|round[- ]?up|top[- ]?up|transfer|savings?|stashed|pot top|goal contribution|reimburs)/i;

function isInternalTransferRow(category: string, rawMerchant: string, normMerchant: string): boolean {
    const cat = (category || '').trim().toLowerCase();
    if (EXCLUDED_CATEGORIES.has(cat)) return true;
    if (INTERNAL_NAME_RE.test(cat)) return true;
    if (INTERNAL_NAME_RE.test(rawMerchant || '')) return true;
    if (INTERNAL_NAME_RE.test(normMerchant || '')) return true;
    return false;
}

// ─── Thresholds — IDENTICAL to MERCHANT_NUDGE_DEFAULTS in lib/merchantInsights.ts ──

const WINDOW_DAYS = 90;         // windowDays
const MIN_VISITS = 3;           // minVisits
const MIN_PCT_GAP = 0.15;       // minPctGap  (15%)
const MIN_ABS_GAP = 5;          // minAbsGap  (£5)
const MIN_MONTHLY_SAVING = 5;   // minMonthlySaving (£5)

// ─── Public types ─────────────────────────────────────────────────────────────

export interface MerchantTxn {
    merchant: string;
    category: string;
    amount: number;   // caller passes Math.abs(amount)
    date: string;     // ISO 8601 string (created_at from DB)
}

export interface TopNudge {
    category: string;
    pricier: string;
    cheaper: string;
    avgPricier: number;
    avgCheaper: number;
    estMonthlySaving: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

// ─── findTopMerchantNudge ─────────────────────────────────────────────────────

/**
 * Server-side equivalent of lib/merchantInsights.ts::findMerchantNudges()[0].
 *
 * Algorithm (verbatim logic, same constants):
 *   1. Filter to 90-day window; exclude internal-transfer rows.
 *   2. Accumulate per (category, normMerchant); compute avgBasket + visits.
 *   3. Group by COMPARABILITY GROUP (curated competitor set), NOT auto-category.
 *      A merchant whose canonical brand has no curated group is DROPPED.
 *      Per group: keep merchants with visits ≥ 3; need ≥ 2 distinct merchants.
 *   4. pricier = max avg, cheaper = min avg.
 *   5. Gate: avgPricier ≥ avgCheaper * 1.15 AND gap ≥ £5.
 *   6. estMonthlySaving = round2((avgPricier - avgCheaper) * (visitsPricier / (90/30))).
 *   7. Gate: estMonthlySaving ≥ £5.
 *   8. Return single highest-saving candidate across all groups (or null).
 *      The returned `category` is the human GROUP LABEL (e.g. 'supermarket shop'),
 *      never a raw auto-category bucket like 'Subscriptions'.
 */
export function findTopMerchantNudge(txns: MerchantTxn[], now: Date): TopNudge | null {
    const windowStart = new Date(now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);

    // Accumulate per (category, normMerchant)
    const map = new Map<string, { total: number; visits: number; category: string; merchant: string }>();

    for (const t of txns) {
        const d = new Date(t.date);
        if (d < windowStart) continue;

        const merchant = normalizeMerchant(t.merchant);
        const category = t.category || 'Other';

        // Skip internal savings/transfer movements — same exclusion as client
        if (isInternalTransferRow(category, t.merchant, merchant)) continue;

        const amount = Math.abs(Number(t.amount));
        const key = `${category}|||${merchant}`;

        const existing = map.get(key);
        if (existing) {
            existing.total += amount;
            existing.visits += 1;
        } else {
            map.set(key, { total: amount, visits: 1, category, merchant });
        }
    }

    // Build per-COMPARABILITY-GROUP buckets; only keep merchants with visits >= MIN_VISITS.
    // A merchant whose canonical brand has no curated group is DROPPED — substitutability
    // is proven only by co-membership in a hand-curated competitive set, never by sharing
    // an auto-assigned spend bucket. Default-deny.
    const byGroup = new Map<string, Array<{ merchant: string; avgBasket: number; visits: number }>>();
    for (const v of map.values()) {
        if (v.visits < MIN_VISITS) continue;
        const groupKey = getMerchantGroup(v.merchant);  // v.merchant is already canonical
        if (groupKey === undefined) continue;           // no group => not comparable => skip
        const stat = { merchant: v.merchant, avgBasket: round2(v.total / v.visits), visits: v.visits };
        const arr = byGroup.get(groupKey);
        if (arr) arr.push(stat);
        else byGroup.set(groupKey, [stat]);
    }

    let bestCandidate: TopNudge | null = null;
    let bestSaving = 0;

    for (const [groupKey, merchants] of byGroup.entries()) {
        // Need at least 2 distinct merchants in the comparability group
        if (merchants.length < 2) continue;

        // Find cheapest and priciest (by avgBasket)
        let cheaperStat = merchants[0];
        let pricierStat = merchants[0];
        for (const m of merchants) {
            if (m.avgBasket < cheaperStat.avgBasket) cheaperStat = m;
            if (m.avgBasket > pricierStat.avgBasket) pricierStat = m;
        }

        // Must be different merchants
        if (pricierStat.merchant === cheaperStat.merchant) continue;

        const avgPricier = pricierStat.avgBasket;
        const avgCheaper = cheaperStat.avgBasket;

        // % gap check: avgPricier >= avgCheaper * (1 + 0.15)
        if (avgPricier < avgCheaper * (1 + MIN_PCT_GAP)) continue;

        // Absolute gap check
        if ((avgPricier - avgCheaper) < MIN_ABS_GAP) continue;

        // Estimated monthly saving (same formula as client)
        const monthlyVisitsPricier = pricierStat.visits / (WINDOW_DAYS / 30);
        const estMonthlySaving = round2((avgPricier - avgCheaper) * monthlyVisitsPricier);

        if (estMonthlySaving < MIN_MONTHLY_SAVING) continue;

        if (estMonthlySaving > bestSaving) {
            bestSaving = estMonthlySaving;
            bestCandidate = {
                // Human GROUP LABEL ('supermarket shop'/'coffee run'/'takeaway delivery'),
                // so push copy "{category}" never reads a raw bucket like 'Subscriptions'.
                category: MERCHANT_GROUP_LABEL[groupKey],
                pricier: pricierStat.merchant,
                cheaper: cheaperStat.merchant,
                avgPricier,
                avgCheaper,
                estMonthlySaving,
            };
        }
    }

    return bestCandidate;
}
