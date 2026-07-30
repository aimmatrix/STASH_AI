// lib/getMoneyContent.ts — selection + ordering for the "Get money in" hub.
//
// Pure logic, no I/O, no network. Everything here runs off content already in
// constants/getMoney.ts plus transactions the client has already loaded, so the
// hub costs exactly zero extra server calls.

import {
    EFFORT_WEIGHT,
    GET_MONEY_IDEAS,
    GET_MONEY_SECTIONS,
    REGION_ANY,
    type GetMoneyIdea,
    type GetMoneySection,
    type GetMoneyTag,
} from '../constants/getMoney';

/** The shape the hub needs from a transaction. Deliberately minimal. */
export interface AffinityTxn {
    category?: string | null;
    /** Merchant, payee or description — whichever the caller has. */
    description?: string | null;
}

/**
 * Canonical category → tags. Uses the 10 canonical names from
 * constants/Categories.ts; anything else contributes nothing.
 */
const CATEGORY_TAGS: Record<string, GetMoneyTag[]> = {
    Shopping: ['fashion', 'home'],
    Entertainment: ['gaming', 'music'],
    Subscriptions: ['gaming', 'music'],
    Transport: ['transport'],
    Food: ['food'],
    Housing: ['home'],
};

/**
 * Merchant substring → tags. Lowercased, matched as plain substrings against
 * the transaction description. Intentionally small and boring: a wrong guess
 * only ever changes the ORDER of a list the user can scroll anyway.
 */
const MERCHANT_TAGS: [string, GetMoneyTag[]][] = [
    // Gaming
    ['steam', ['gaming']],
    ['playstation', ['gaming']],
    ['xbox', ['gaming']],
    ['nintendo', ['gaming']],
    ['epic games', ['gaming']],
    ['game.co', ['gaming']],
    // Fashion
    ['vinted', ['fashion']],
    ['depop', ['fashion']],
    ['asos', ['fashion']],
    ['zara', ['fashion']],
    ['shein', ['fashion']],
    ['primark', ['fashion']],
    ['uniqlo', ['fashion']],
    ['nike', ['fashion']],
    ['adidas', ['fashion']],
    ['h&m', ['fashion']],
    // Tech
    ['apple', ['tech']],
    ['currys', ['tech']],
    ['argos', ['tech', 'home']],
    ['cex', ['tech', 'gaming']],
    ['samsung', ['tech']],
    // Books / study
    ['waterstones', ['books']],
    ['blackwell', ['books', 'student']],
    ['world of books', ['books']],
    // Home
    ['ikea', ['home']],
    ['dunelm', ['home']],
    ['wayfair', ['home']],
    // Music
    ['spotify', ['music']],
    ['guitar', ['music']],
    // Pets
    ['pets at home', ['pets']],
    ['petsmart', ['pets']],
    // Student
    ['unidays', ['student']],
    ['student beans', ['student']],
    ['railcard', ['transport', 'student']],
];

export type TagAffinity = Partial<Record<GetMoneyTag, number>>;

/**
 * Counts how often each tag shows up across the user's own transactions.
 * Merchant hits are weighted above category hits: "Steam" is real evidence of a
 * console in the house, "Entertainment" barely is.
 */
export function buildTagAffinity(txns: AffinityTxn[] | null | undefined): TagAffinity {
    const affinity: TagAffinity = {};
    if (!Array.isArray(txns)) return affinity;

    const bump = (tag: GetMoneyTag, by: number) => {
        affinity[tag] = (affinity[tag] ?? 0) + by;
    };

    for (const txn of txns) {
        const category = typeof txn?.category === 'string' ? txn.category.trim() : '';
        for (const tag of CATEGORY_TAGS[category] ?? []) bump(tag, 1);

        const description = typeof txn?.description === 'string' ? txn.description.toLowerCase() : '';
        if (!description) continue;
        for (const [needle, tags] of MERCHANT_TAGS) {
            if (description.includes(needle)) {
                for (const tag of tags) bump(tag, 3);
            }
        }
    }

    return affinity;
}

/** Total affinity an idea has picked up. 0 when the idea carries no tags. */
export function scoreIdea(idea: GetMoneyIdea, affinity: TagAffinity): number {
    if (!idea.tags?.length) return 0;
    return idea.tags.reduce((sum, tag) => sum + (affinity[tag] ?? 0), 0);
}

function normalizeRegion(code: string | null | undefined): string | null {
    const trimmed = code?.trim();
    return trimmed ? trimmed.toUpperCase() : null;
}

/**
 * Region selection, per section:
 *   - if the section has ideas written specifically for this region, show ONLY
 *     those (so a UK user gets Vinted/CeX, not the generic twin as well);
 *   - otherwise fall back to the REGION_ANY set.
 *
 * That keeps the file "UK-first, structure ready for other regions": adding a
 * region means adding entries, never touching this function.
 */
export function ideasForRegion(
    section: GetMoneySection,
    region: string | null | undefined,
    source: GetMoneyIdea[] = GET_MONEY_IDEAS,
): GetMoneyIdea[] {
    const code = normalizeRegion(region);
    const inSection = source.filter((idea) => idea.section === section);
    const regional = code ? inSection.filter((idea) => idea.regions.includes(code)) : [];
    if (regional.length > 0) return regional;
    return inSection.filter((idea) => idea.regions.includes(REGION_ANY));
}

/**
 * Sorts by affinity (desc), then effort (low first), then original content
 * order. Stable and deterministic — with no transactions, the list is exactly
 * the order it was authored in.
 */
export function orderIdeas(ideas: GetMoneyIdea[], affinity: TagAffinity): GetMoneyIdea[] {
    return ideas
        .map((idea, index) => ({ idea, index, score: scoreIdea(idea, affinity) }))
        .sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            const effortA = a.idea.effort ? EFFORT_WEIGHT[a.idea.effort] : 1;
            const effortB = b.idea.effort ? EFFORT_WEIGHT[b.idea.effort] : 1;
            if (effortA !== effortB) return effortA - effortB;
            return a.index - b.index;
        })
        .map((entry) => entry.idea);
}

export interface GetMoneySectionContent {
    section: GetMoneySection;
    ideas: GetMoneyIdea[];
}

/** One call: region-correct, personally-ordered content for the whole hub. */
export function buildGetMoneyContent(
    region: string | null | undefined,
    txns?: AffinityTxn[] | null,
): GetMoneySectionContent[] {
    const affinity = buildTagAffinity(txns);
    return GET_MONEY_SECTIONS.map((section) => ({
        section,
        ideas: orderIdeas(ideasForRegion(section, region), affinity),
    }));
}

/** Look up a single idea by its analytics id. */
export function findIdea(id: string): GetMoneyIdea | undefined {
    return GET_MONEY_IDEAS.find((idea) => idea.id === id);
}
