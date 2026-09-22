// Maps a transaction's (category, merchant, type) to a meaningful emoji.
// Source of truth for the canonical 10 categories is constants/Categories.ts.
// This file extends that with the system categories the app writes
// (Manual Stash, Goal, TRANSFER, Income, Split bill, Debt Payment, Adjustment,
// Initial Setup) and falls back to a merchant-keyword heuristic when the
// category itself is generic.

import { CATEGORY_EMOJIS } from '../constants/Categories';

// System categories the app writes that aren't in CATEGORIES.
const SYSTEM_EMOJIS: Record<string, string> = {
    'Manual Stash': '🏦',
    'Goal': '🎯',
    'TRANSFER': '🔄',
    'Transfer': '🔄',
    'Income': '💵',
    'Split bill': '🧾',
    'Split Bill': '🧾',
    'Debt Payment': '💳',
    'Adjustment': '⚖️',
    'Initial Setup': '🌱',
};

// Merchant keyword → category. Order matters: first match wins.
// Patterns are tested against lowercased merchant strings.
const MERCHANT_RULES: Array<{ pattern: RegExp; category: string }> = [
    { pattern: /starbucks|costa|pret|caffe|coffee|cafe|nero/i, category: 'Food' },
    { pattern: /mcdonald|kfc|burger|nando|subway|pizza|domino|chipotle|wagamama|five guys|leon|itsu|wasabi/i, category: 'Food' },
    { pattern: /tesco|sainsbury|asda|aldi|lidl|waitrose|morrisons|co-?op|iceland|whole ?foods|trader joe|m&s\b|marks (?:and|&) spencer|greggs/i, category: 'Food' },
    // What people say when there is no shop name: "£8 on lunch", "£40 of groceries".
    { pattern: /\b(?:lunch|dinner|breakfast|brunch|groceries|grocery|food shop|meal deal|takeaway|snacks?)\b/i, category: 'Food' },
    { pattern: /deliveroo|uber ?eats|just ?eat|doordash|grubhub|gopuff|getir/i, category: 'Food' },
    { pattern: /uber(?!.*eats)|lyft|bolt|free now|taxi|cab/i, category: 'Transport' },
    // Short tokens are word-bounded: bare `tfl` matched "neTFLix", `bus`
    // matches "BUSiness". Mirror any change into
    // supabase/functions/_shared/ebTransactionImport.ts (server copy).
    { pattern: /\btfl\b|oyster|trainline|national rail|lner|gwr|amtrak|\bmetro\b|\bbus\b|\btram\b|underground|\btube\b/i, category: 'Transport' },
    { pattern: /shell|bp|esso|texaco|petrol|gas station|chevron|exxon/i, category: 'Transport' },
    { pattern: /\b(?:parking|car park|ringgo|paybyphone|fuel|diesel|trains?|train ticket|toll|congestion charge)\b/i, category: 'Transport' },
    { pattern: /amazon|ebay|etsy|argos|ikea|john lewis|currys|asos|zara|h&m|next|primark|uniqlo|sport ?direct|nike|adidas/i, category: 'Shopping' },
    { pattern: /jd sports|poundland|home bargains|\bb&m\b|wh ?smith|waterstones|card factory|\bb&q\b|screwfix|wilko|tk ?maxx|the range|hobbycraft/i, category: 'Shopping' },
    { pattern: /netflix|spotify|apple ?music|disney|prime video|hulu|hbo|paramount|youtube ?premium|tidal|deezer/i, category: 'Subscriptions' },
    { pattern: /chatgpt|openai|claude|anthropic|gemini|perplexity|copilot|midjourney|cursor|github/i, category: 'Subscriptions' },
    { pattern: /icloud|google one|dropbox|onedrive|nordvpn|expressvpn|surfshark|proton/i, category: 'Subscriptions' },
    { pattern: /cinema|odeon|vue|cineworld|theatre|theater|ticket ?master|seetickets|eventbrite|steam|playstation|xbox|nintendo/i, category: 'Entertainment' },
    { pattern: /wetherspoon|\bpub\b|\bdrinks\b|bowling/i, category: 'Entertainment' },
    { pattern: /pharmacy|boots|cvs|walgreens|nhs|doctor|dental|gp |gym|peloton|classpass|puregym|david lloyd|fitness ?first/i, category: 'Health' },
    { pattern: /superdrug|holland (?:and|&) barrett|specsavers|vision express|optician|chemist/i, category: 'Health' },
    { pattern: /rent|landlord|mortgage|airbnb|booking\.com|expedia|hotels?\.com|hilton|marriott|premier inn|travelodge/i, category: 'Housing' },
    { pattern: /british gas|edf|octopus energy|eon|ovo|thames water|severn trent|virgin media|sky|bt |vodafone|o2|\bee\b|three|talk ?talk|council tax/i, category: 'Bills' },
    { pattern: /payroll|salary|wages|payment from|hmrc.*refund|stripe payouts/i, category: 'Income' },
];

const TYPE_EMOJIS: Record<string, string> = {
    goal: '🎯',
    pot: '🏦',
    transaction: '📦',
};

// Resolve a category string to an emoji, checking system extras first then the
// canonical CATEGORY_EMOJIS. Returns null if nothing matches.
export function emojiForCategory(category: string | null | undefined): string | null {
    if (!category) return null;
    if (SYSTEM_EMOJIS[category]) return SYSTEM_EMOJIS[category];
    if (CATEGORY_EMOJIS[category]) return CATEGORY_EMOJIS[category];
    return null;
}

// Infer a canonical category from a merchant string using keyword rules.
// Returns null when no rule matches. Cheap, deterministic, no API calls.
export function inferCategoryFromMerchant(merchant: string | null | undefined): string | null {
    if (!merchant) return null;
    const m = merchant.toLowerCase();
    for (const rule of MERCHANT_RULES) {
        if (rule.pattern.test(m)) return rule.category;
    }
    return null;
}

export interface TransactionEmojiInput {
    category?: string | null;
    merchant?: string | null;
    description?: string | null;
    type?: string | null;
    amount?: number | null;
}

// Single entry point for the activity feed renderer. Picks the best emoji
// available for a given transaction, with this precedence:
//   1. Concrete category match (system or canonical)
//   2. Merchant-keyword inference → canonical category emoji
//   3. Type-based default (goal/pot/transaction)
//   4. Plain tag fallback
export function emojiForTransaction(input: TransactionEmojiInput): string {
    const direct = emojiForCategory(input.category);
    if (direct) return direct;

    const inferred = inferCategoryFromMerchant(input.merchant || input.description || null);
    if (inferred) {
        const emoji = emojiForCategory(inferred);
        if (emoji) return emoji;
    }

    if (input.type && TYPE_EMOJIS[input.type]) return TYPE_EMOJIS[input.type];

    return '🏷️';
}

// Returns true when neither category nor merchant keyword resolves to a
// meaningful emoji. Caller can use this signal to invoke an AI categorizer.
export function isUncategorized(input: TransactionEmojiInput): boolean {
    if (emojiForCategory(input.category)) return false;
    if (inferCategoryFromMerchant(input.merchant || input.description || null)) return false;
    return true;
}
