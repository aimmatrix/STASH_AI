/**
 * lib/shoppingAdjust.ts — the one-tap changes offered on a shop search card.
 *
 * Pure: no I/O, no React Native. The card shows these as chips, and a tap searches
 * straight away. Item chips are English because they are what gets searched; their
 * labels are translated where they are shown.
 */

import type { ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

/** Narrower kinds of a broad item, by the start of the word asked for. */
const ITEM_CHOICES: readonly (readonly [RegExp, readonly string[]])[] = [
    [/\btrainer/, ['Running trainers', 'White trainers', 'Black trainers']],
    [/\bboot/, ['Chelsea boots', 'Ankle boots', 'Walking boots']],
    [/\bshoe/, ['Trainers', 'Boots', 'Sandals', 'Smart shoes']],
    [/\bbag\b|\bbags\b|\bhandbag/, ['Handbags', 'Backpacks', 'Tote bags', 'Crossbody bags']],
    [/\bcoat|\bjacket/, ['Puffer coats', 'Raincoats', 'Parkas']],
    [/\bheadphone|\bearphone/, ['Wireless headphones', 'Earbuds', 'Over-ear headphones']],
    [/\bwatch/, ['Smartwatches', 'Digital watches', 'Analogue watches']],
    [/\bjean/, ['Skinny jeans', 'Straight jeans', 'Wide-leg jeans']],
    [/\bdress/, ['Midi dresses', 'Maxi dresses', 'Party dresses']],
    [/\bchair/, ['Office chairs', 'Gaming chairs', 'Armchairs']],
    [/\bperfume|\bfragrance/, ['Eau de parfum', 'Eau de toilette', 'Gift sets']],
];

/** Every item chip, for the translation wiring. */
export const ITEM_CHOICE_LABELS: readonly string[] = ITEM_CHOICES.flatMap(([, labels]) => labels);

/** Other kinds of what was first asked for. Empty when we know of none. */
export function itemChoices(query: string): readonly string[] {
    const q = query.toLowerCase();
    return ITEM_CHOICES.find(([re]) => re.test(q))?.[1] ?? [];
}

/** The same item in other words' case or spacing: "White trainers" and "white trainers " are one. */
export const sameItem = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The item chips: what the user first asked for (capitalised, in their own words), then the
 * narrower kinds. A kind that is what they already asked for ("running trainers") is not offered
 * twice: one chip, one key, one selected state.
 */
export function itemOptions(query: string): string[] {
    const start = query.charAt(0).toUpperCase() + query.slice(1);
    return [start, ...itemChoices(query).filter((choice) => !sameItem(choice, start))];
}

const LOWER_SHARES = [0.4, 0.7];
/** Below this a lower limit is not worth offering. */
const MIN_STEP_MINOR = 500;

function roundedDown(minor: number): number {
    const step = minor >= 10_000 ? 1_000 : 500;
    return Math.floor(minor / step) * step;
}

/** Limits to offer, lowest first, ending with the limit the verdict allows. Never above it. */
export function priceChoices(limitMinor: number): number[] {
    const lower = LOWER_SHARES.map((share) => roundedDown(limitMinor * share)).filter((m) => m >= MIN_STEP_MINOR && m < limitMinor);
    return [...new Set([...lower, limitMinor])];
}

export interface SearchChange {
    query?: string;
    priceMaxMinor?: number;
}

/**
 * The next request after a tap, starting from the current one. `original` is the search the
 * verdict allowed: its limit is the most a chip can reach. A lower limit is one the user chose,
 * so it counts as stated; the original limit keeps the source it came with, because a limit taken
 * from the spending ceiling must stay on our server.
 */
export function adjustedRequest(
    current: ShoppingRequestV1,
    original: ShoppingRequestV1,
    change: SearchChange,
): ShoppingRequestV1 {
    const ceiling = original.priceMax?.minor ?? null;
    const asked = change.priceMaxMinor ?? current.priceMax?.minor ?? null;
    const minor = asked !== null && ceiling !== null ? Math.min(asked, ceiling) : asked ?? ceiling;
    const atOriginal = minor === ceiling;
    return {
        ...current,
        query: change.query ?? current.query,
        priceMax: minor === null ? null : { minor, inclusive: true },
        budgetSource: atOriginal ? original.budgetSource : 'stated',
    };
}
