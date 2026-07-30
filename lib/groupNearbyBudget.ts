// lib/groupNearbyBudget.ts
//
// Group-search budget maths for the Nearby venue card.
//
// Two jobs, both pure so they're testable without React Native:
//
//  1. resolveGroupNearbyBudget — the CLIENT PORT of
//     supabase/functions/gemini-proxy/nearby.ts::resolveNearbyBudget. The
//     server owns the live derivation (it's what actually filters venues);
//     this copy exists so __tests__/groupNearbyBudget.test.ts can lock the
//     contract both sides must satisfy. Change one, change the other — same
//     arrangement as lib/splitMath.ts ↔ _shared/splitMath.ts.
//
//  2. describeGroupBudget — turns a NearbyPlacesData's budget fields into the
//     chip text on the card. Reads only what the server sent; never re-derives
//     a per-person figure of its own, so the card can't disagree with the
//     venues it's sitting above.

import { formatIsolatedAmount } from './currencyBidi';
import { translateUiString } from './i18n/translationStore';
import type { NearbyPlacesData } from './nearbyTypes';

/** Sanity ceiling on a party size — mirrors MAX_PARTY_SIZE on the server. */
const MAX_PARTY_SIZE = 50;

export interface ResolvedGroupBudget {
    /** Per-person spend cap used to filter venues; null when no budget was stated. */
    maxPrice: number | null;
    /** People the budget covers; null when this isn't a group search. */
    partySize: number | null;
    /** Whole-party pot, when that's how the budget was stated; null otherwise. */
    totalBudget: number | null;
}

/**
 * Collapse a stated budget into ONE per-person cap.
 *
 * "£15 each" for 3    → maxPrice 15,    party 3, total null
 * "£50 between us"    → maxPrice 16.67, party 3, total 50
 * Both stated         → the per-head figure wins; the pot is dropped, not guessed at.
 * Pot with no party   → treated as a single cover rather than discarded.
 */
export function resolveGroupNearbyBudget(
    args: { max_price?: unknown; total_budget?: unknown; party_size?: unknown },
    defaultPartySize: number | null = null,
): ResolvedGroupBudget {
    const positive = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

    const perPerson = positive(args.max_price);
    const total = positive(args.total_budget);

    const requestedParty = positive(args.party_size);
    const fallbackParty = defaultPartySize != null && defaultPartySize > 0 ? defaultPartySize : null;
    const partyRaw = requestedParty ?? fallbackParty;
    const partySize = partyRaw != null ? Math.min(Math.max(Math.round(partyRaw), 1), MAX_PARTY_SIZE) : null;

    if (perPerson != null) {
        return { maxPrice: perPerson, partySize, totalBudget: null };
    }
    if (total != null && partySize != null) {
        return { maxPrice: Math.round((total / partySize) * 100) / 100, partySize, totalBudget: total };
    }
    if (total != null) {
        return { maxPrice: total, partySize: null, totalBudget: null };
    }
    return { maxPrice: null, partySize, totalBudget: null };
}

/** Trim to at most 2dp with no trailing zeros — "16.67", "15", "16.5". */
export function formatBudgetAmount(n: number): string {
    return n % 1 === 0 ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

// Translate an English template, then substitute — mirrors PlacesCard's fill().
function fill(key: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(key),
    );
}

/**
 * Chip text for the card header. Four shapes, in order of how much the group
 * actually told us:
 *
 *   pot + party  → "£50 for 3 · £16.67 each"
 *   per-head+party → "£15 each · 3 people"
 *   per-head only  → "Under £15"          (the solo Atlas case, unchanged)
 *   no budget      → null                 (no chip)
 */
export function describeGroupBudget(
    data: Pick<NearbyPlacesData, 'max_price' | 'party_size' | 'total_budget' | 'budget_currency_symbol'>,
    /** Fallback symbol — used only when the payload didn't freeze one (solo Atlas). */
    currencySymbol: string,
): string | null {
    const { max_price: maxPrice, party_size: partySize, total_budget: totalBudget } = data;
    // A group card carries the asker's symbol so every member reads the same
    // figures; the viewer's own currency would silently relabel their budget.
    const sym = data.budget_currency_symbol ?? currencySymbol;
    if (maxPrice == null) {
        // No budget, but we still know who's eating — worth saying, since the
        // whole point of the group card is that it's sized for the table.
        if (partySize != null && partySize > 1) {
            return fill('For {count} people', { '{count}': String(partySize) });
        }
        return null;
    }

    // Isolated so an Arabic symbol (an AED/OMR asker) can't flip the chip's
    // figures around the surrounding words. See lib/currencyBidi.ts.
    const per = formatIsolatedAmount(sym, formatBudgetAmount(maxPrice));

    if (totalBudget != null && partySize != null && partySize > 1) {
        return fill('{total} for {count} · {each} each', {
            '{total}': formatIsolatedAmount(sym, formatBudgetAmount(totalBudget)),
            '{count}': String(partySize),
            '{each}': per,
        });
    }
    if (partySize != null && partySize > 1) {
        return fill('{each} each · {count} people', {
            '{each}': per,
            '{count}': String(partySize),
        });
    }
    return fill('Under {price}', { '{price}': per });
}
