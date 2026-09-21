// lib/friendBalances.ts
//
// The Friends tab's money line, as a pure rule.
//
// Kept out of the hook (and out of hooks/ entirely) so it can be tested with no
// renderer and no native modules — every other money rule in this repo is a
// pure function for the same reason. hooks/useFriendBalances.ts supplies the
// data and re-exports these types.
//
// CRITICAL: this file performs no arithmetic of its own. Every figure comes
// from netMinorInUserCurrency, which the dashboard tile and the per-person
// debts screen also read, so the Friends tab cannot disagree with them.

import { netMinorInUserCurrency, type DebtLeg, type PersonDebt } from '../hooks/useSplitBills';

export interface FriendBalance {
    /** Net in the viewer's display currency, minor units. >0 they owe you, <0 you owe them. */
    netMinor: number;
    /** The viewer's display currency code `netMinor` is denominated in. */
    currencyCode: string;
    /** Convenience: netMinor > 0. */
    owesYou: boolean;
    /** The one outstanding leg when this balance comes from exactly ONE bill, else null. */
    soleLeg: DebtLeg | null;
}

/** friend user_id → balance. Friends with no outstanding balance are ABSENT. */
export type FriendBalances = Record<string, FriendBalance>;

/** Stable identities so callers can rely on referential equality. */
export const NO_BALANCES: FriendBalances = {};
export const NO_RATES: Record<string, number> = {};

/**
 * The whole money derivation, lifted out of the hook so it can be tested
 * without a renderer — every other money rule in this repo is a pure function
 * for the same reason. Composes only `netMinorInUserCurrency`; it performs no
 * arithmetic of its own beyond comparing against zero.
 */
export function deriveFriendBalances(
    people: PersonDebt[],
    currencyCode: string,
    rates: Record<string, number>,
): FriendBalances {
    const userCur = (currencyCode || 'GBP').toUpperCase();
    const next: FriendBalances = {};
    for (const person of people) {
        // Unlinked contacts (a name typed into a bill) are not friends and
        // have no user_id to key a friend row by.
        if (!person.userId) continue;

        let netMinor = netMinorInUserCurrency(person, currencyCode, rates);
        let displayCurrency = userCur;

        // A missing rate must not read as "all square". When every leg already
        // shares ONE currency we can still state the balance honestly in that
        // currency: the same helper takes the legs' own currency as its target
        // and needs no rate at all (it uses 1 for a leg already denominated in
        // the target), so this introduces no arithmetic of its own. Only a
        // genuinely multi-currency person we cannot convert is omitted.
        if (netMinor === null && person.currencies.length === 1) {
            displayCurrency = person.currencies[0];
            netMinor = netMinorInUserCurrency(person, displayCurrency, rates);
        }

        // Still null = several currencies and no rates; 0 = all square. Both
        // mean "no money line", which we express by leaving the friend out
        // entirely rather than rendering a placeholder.
        if (netMinor === null || netMinor === 0) continue;

        // computeNetByPerson already drops legs with minor <= 0, so this
        // filter is belt-and-braces — it keeps the rule readable and safe if
        // that invariant ever moves.
        const outstanding = person.legs.filter((leg) => leg.minor > 0);

        next[person.userId] = {
            netMinor,
            currencyCode: displayCurrency,
            owesYou: netMinor > 0,
            soleLeg: outstanding.length === 1 ? outstanding[0] : null,
        };
    }
    return next;
}

