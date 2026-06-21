/**
 * lib/merchantNormalize.ts — PURE, no I/O
 *
 * Canonical brand normalization for merchant strings scraped from bank feeds.
 * Used by merchantInsights.ts to group by real merchant name rather than the
 * many-aliased raw strings that banks emit.
 */

/** Alias → canonical brand name */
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

/** Soft grocery price ranking */
export const MERCHANT_PRICE_TIER: Record<string, 'premium' | 'mid' | 'value'> = {
    'Waitrose': 'premium',
    'Marks & Spencer': 'premium',
    'Tesco': 'mid',
    "Sainsbury's": 'mid',
    'Morrisons': 'mid',
    'Co-op': 'mid',
    'Asda': 'value',
    'Aldi': 'value',
    'Lidl': 'value',
    'Iceland': 'value',
};

// canonical brand (output of normalizeMerchant) -> comparability group key.
// A brand lives in AT MOST ONE group. Membership is on the canonical string,
// so all aliases (TESCO EXPRESS 3492 -> 'Tesco') map correctly via normalizeMerchant first.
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

/**
 * Strip diacritics (NFD → remove combining marks → NFC).
 */
function stripDiacritics(s: string): string {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}

/**
 * Convert a cleaned, uppercase string to Title Case.
 * e.g. "WHOLE FOODS MARKET" → "Whole Foods Market"
 */
function toTitleCase(s: string): string {
    return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Normalize a raw bank merchant string to a canonical brand name.
 *
 * Steps:
 *   1. Uppercase + trim
 *   2. Strip diacritics
 *   3. Remove token noise: POS, DD, CARD, PURCHASE and the asterisk wildcard
 *   4. Remove trailing store numbers / long digit runs / ref codes
 *   5. Collapse whitespace
 *   6. Lookup against CANONICAL_MAP → return canonical on hit
 *   7. Else return Title-Cased cleaned version
 *   8. Empty / garbage → 'Unknown'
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

    // Remove asterisk (wildcard used by some banks — replace with space so words don't jam together)
    s = s.replace(/\*/g, ' ');

    // Remove trailing digit runs / ref codes (e.g. "TESCO 3492", "MC 0000123456 REF")
    // — strip sequences of 4+ digits and any trailing alphanumeric codes after them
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
