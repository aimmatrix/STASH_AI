// supabase/functions/_shared/shoppingKeywords.ts
//
// What a shopping query's words decide before anything is paid for: which shop lists
// are worth searching, and which earlier searches count as the same one. Pure.

import type { SearchScope } from './parallelClient.ts';

/** Words that change nothing about the product. Recipient words stay: "baby monitor" is not "monitor". */
const FILLER_WORDS: ReadonlySet<string> = new Set(['a', 'an', 'the', 'some', 'my', 'our', 'his', 'her', 'their']);

/** Words after these describe the use, not the product: "bag for laptop" is a bag. */
const USE_WORDS: ReadonlySet<string> = new Set(['for', 'with', 'without', 'to', 'in', 'under', 'from', 'on']);

function words(text: string): string[] {
    return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** "shoes" and "shoe" are one keyword. Only for comparing: the result need not be a real word. */
function singular(word: string): string {
    return word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word) ? word.slice(0, -1) : word;
}

/** The query's keywords in a fixed order, so "a bag", "bags" and "the bag" all come out the same. */
export function queryKeywords(query: string): string[] {
    return [...new Set(words(query).filter((w) => !FILLER_WORDS.has(w)).map(singular))].sort();
}

/** The word that says what the thing is: the last one before any "for ...". "laptop bag" is a bag. */
function headWord(query: string): string | null {
    const all = words(query);
    const end = all.findIndex((w, i) => i > 0 && USE_WORDS.has(w));
    const named = (end === -1 ? all : all.slice(0, end)).filter((w) => !FILLER_WORDS.has(w));
    return named.length > 0 ? singular(named[named.length - 1]) : null;
}

/** Each group lists the shop lists worth paying for, the open web always included. Clothes, shoes and bags
 *  have no group: skipping the tech list lost John Lewis, the shop that gave "bag" its third option (live, 6 Nov). */
const SCOPE_GROUPS: readonly { scopes: readonly SearchScope[]; heads: ReadonlySet<string> }[] = [
    {
        // Electronics: the fashion and general lists sell almost none.
        scopes: ['open', 'retail_tech_home'],
        heads: new Set([
            'laptop', 'phone', 'iphone', 'smartphone', 'headphone', 'earphone', 'earbud', 'headset', 'tv', 'television',
            'tablet', 'ipad', 'console', 'playstation', 'ps5', 'xbox', 'printer', 'router', 'webcam', 'soundbar',
        ]),
    },
    {
        // Appliances, furniture and tools sit across both of those lists.
        scopes: ['open', 'retail_tech_home', 'retail_general'],
        heads: new Set([
            'kettle', 'toaster', 'microwave', 'fridge', 'freezer', 'hoover', 'vacuum', 'dishwasher', 'airfryer', 'fryer',
            'sofa', 'desk', 'chair', 'mattress', 'wardrobe', 'bookcase', 'lamp', 'drill', 'lawnmower',
        ]),
    },
    {
        // Beauty: Boots and Superdrug are on the general list.
        scopes: ['open', 'retail_general'],
        heads: new Set(['perfume', 'aftershave', 'cologne', 'fragrance', 'shampoo', 'moisturiser', 'mascara', 'foundation']),
    },
];

/** The shop lists to search. A head word we do not know searches everything, so a miss costs a penny, not results. */
export function scopesForQuery(query: string, all: readonly SearchScope[]): readonly SearchScope[] {
    const head = headWord(query);
    return (head && SCOPE_GROUPS.find((g) => g.heads.has(head))?.scopes) || all;
}
