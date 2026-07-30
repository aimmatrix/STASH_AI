/**
 * groupNearbyBudget.test.ts
 *
 * The group Nearby search resolves ONE per-person spend cap from whatever the
 * model passed — "£15 each" for 3, or "£50 between us" split 3 ways — and that
 * cap is what actually filters venues in the Places call.
 *
 * The live derivation runs in a Deno edge function
 * (supabase/functions/gemini-proxy/nearby.ts::resolveNearbyBudget), which jest
 * can't import. lib/groupNearbyBudget.ts::resolveGroupNearbyBudget is a
 * byte-for-byte logical PORT of it; this suite locks the contract BOTH copies
 * must satisfy. If an assertion here changes, the Deno original must change
 * identically (same arrangement as splitMathServerParity.test.ts).
 *
 * describeGroupBudget is client-only — it turns the server's figures into the
 * card's chip and must never re-derive a number of its own.
 */

import {
    describeGroupBudget as describeGroupBudgetRaw,
    formatBudgetAmount,
    resolveGroupNearbyBudget,
} from '../lib/groupNearbyBudget';
import { stripIsolates } from '../lib/currencyBidi';

// The chip's amounts carry invisible LTR isolates so an Arabic currency symbol
// can't flip them (lib/currencyBidi.ts) — compare the VISIBLE text here.
const describeGroupBudget: typeof describeGroupBudgetRaw = (data, symbol) => {
    const out = describeGroupBudgetRaw(data, symbol);
    return out == null ? out : stripIsolates(out);
};

jest.mock('../lib/i18n/translationStore', () => ({
    // Identity translation — these assertions are about the maths and the
    // template shape, not the localised wording.
    translateUiString: (s: string) => s,
}));

describe('resolveGroupNearbyBudget — per-person budgets', () => {
    it('takes a stated per-head figure verbatim and keeps the party size', () => {
        // "3 of us, £15 each"
        expect(resolveGroupNearbyBudget({ max_price: 15, party_size: 3 })).toEqual({
            maxPrice: 15,
            partySize: 3,
            totalBudget: null,
        });
    });

    it('falls back to the chat member count when the model omits party_size', () => {
        expect(resolveGroupNearbyBudget({ max_price: 15 }, 3)).toEqual({
            maxPrice: 15,
            partySize: 3,
            totalBudget: null,
        });
    });

    it('lets an explicit smaller party override the member-count default', () => {
        // "just me and Sam" in a 5-person chat
        expect(resolveGroupNearbyBudget({ max_price: 20, party_size: 2 }, 5)).toEqual({
            maxPrice: 20,
            partySize: 2,
            totalBudget: null,
        });
    });
});

describe('resolveGroupNearbyBudget — whole-table pots', () => {
    it('splits a pot across the party to get the per-person cap', () => {
        // "somewhere we can all eat for £50" with 3 members
        expect(resolveGroupNearbyBudget({ total_budget: 50, party_size: 3 })).toEqual({
            maxPrice: 16.67,
            partySize: 3,
            totalBudget: 50,
        });
    });

    it('rounds the split to 2dp rather than carrying float noise into the filter', () => {
        const { maxPrice } = resolveGroupNearbyBudget({ total_budget: 100, party_size: 3 });
        expect(maxPrice).toBe(33.33);
    });

    it('splits using the member-count default when party_size is absent', () => {
        expect(resolveGroupNearbyBudget({ total_budget: 60 }, 4)).toEqual({
            maxPrice: 15,
            partySize: 4,
            totalBudget: 60,
        });
    });

    it('treats a pot with no party at all as a single cover instead of dropping it', () => {
        expect(resolveGroupNearbyBudget({ total_budget: 40 })).toEqual({
            maxPrice: 40,
            partySize: null,
            totalBudget: null,
        });
    });
});

describe('resolveGroupNearbyBudget — precedence and hardening', () => {
    it('lets a per-head figure win when the model wrongly sends both', () => {
        // Guessing which one the group meant would silently halve or double the
        // cap; the explicit per-head number is the one a human typed.
        expect(resolveGroupNearbyBudget({ max_price: 15, total_budget: 50, party_size: 3 })).toEqual({
            maxPrice: 15,
            partySize: 3,
            totalBudget: null,
        });
    });

    it('returns no cap when no budget was stated', () => {
        expect(resolveGroupNearbyBudget({ party_size: 3 })).toEqual({
            maxPrice: null,
            partySize: 3,
            totalBudget: null,
        });
    });

    it('ignores non-numeric, zero and negative values', () => {
        expect(resolveGroupNearbyBudget({ max_price: '15', total_budget: 0, party_size: -2 })).toEqual({
            maxPrice: null,
            partySize: null,
            totalBudget: null,
        });
        expect(resolveGroupNearbyBudget({ max_price: NaN })).toEqual({
            maxPrice: null,
            partySize: null,
            totalBudget: null,
        });
    });

    it('rounds and clamps a wild party size', () => {
        expect(resolveGroupNearbyBudget({ max_price: 10, party_size: 2.6 }).partySize).toBe(3);
        expect(resolveGroupNearbyBudget({ max_price: 10, party_size: 900 }).partySize).toBe(50);
        expect(resolveGroupNearbyBudget({ max_price: 10, party_size: 0.2 }).partySize).toBe(1);
    });
});

describe('formatBudgetAmount', () => {
    it('drops trailing zeros but keeps real pence', () => {
        expect(formatBudgetAmount(15)).toBe('15');
        expect(formatBudgetAmount(16.67)).toBe('16.67');
        expect(formatBudgetAmount(16.5)).toBe('16.5');
        expect(formatBudgetAmount(16.7)).toBe('16.7');
    });
});

describe('describeGroupBudget — the card chip', () => {
    const base = {
        max_price: null as number | null,
        party_size: null as number | null,
        total_budget: null as number | null,
        budget_currency_symbol: null as string | null,
    };

    it('shows the pot AND the per-head split when the group named one pot', () => {
        expect(describeGroupBudget(
            { ...base, max_price: 16.67, party_size: 3, total_budget: 50 },
            '£',
        )).toBe('£50 for 3 · £16.67 each');
    });

    it('shows the per-head figure and headcount when the group said "each"', () => {
        expect(describeGroupBudget(
            { ...base, max_price: 15, party_size: 3 },
            '£',
        )).toBe('£15 each · 3 people');
    });

    it('keeps the solo Atlas wording when there is no party', () => {
        expect(describeGroupBudget({ ...base, max_price: 10 }, '£')).toBe('Under £10');
    });

    it('treats a party of one as solo rather than saying "1 people"', () => {
        expect(describeGroupBudget({ ...base, max_price: 10, party_size: 1 }, '£')).toBe('Under £10');
    });

    it('still says who it is for when the group gave a headcount but no budget', () => {
        expect(describeGroupBudget({ ...base, party_size: 4 }, '£')).toBe('For 4 people');
    });

    it('renders no chip when there is neither a budget nor a party', () => {
        expect(describeGroupBudget(base, '£')).toBeNull();
    });

    it('uses the frozen symbol so every member reads the asker\'s figures', () => {
        // The asker typed "£15 each"; a member whose own account is in EUR must
        // NOT see that relabelled as €15.
        expect(describeGroupBudget(
            { ...base, max_price: 15, party_size: 3, budget_currency_symbol: '£' },
            '€',
        )).toBe('£15 each · 3 people');
    });

    it('falls back to the viewer symbol when nothing was frozen (solo Atlas)', () => {
        expect(describeGroupBudget({ ...base, max_price: 12 }, '$')).toBe('Under $12');
    });
});
