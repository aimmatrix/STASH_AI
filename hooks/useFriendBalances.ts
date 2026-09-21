// hooks/useFriendBalances.ts
//
// "Owes you £12.50" / "You owe £8.00" for each friend row on the Friends tab.
//
// `list_friends_overview` doesn't return money (the friends RPC never touches
// split bills), but the whole figure is already derivable client-side from the
// split-bill pipeline, so this derives it rather than inventing a second source
// of truth.
//
// MONEY MATH: there is NONE in this file, deliberately. Every number is handed
// over whole by the same three helpers the debts screen uses —
// `computeNetByPerson` (reads the LOCKED local-currency columns),
// `collectDebtCurrencies` and `netMinorInUserCurrency` (FX into the viewer's
// currency exactly once, with live rates). A friend row can therefore never
// disagree with app/split-bill/debts.tsx or the dashboard exposure tile: if the
// numbers ever diverge, the bug is upstream in hooks/useSplitBills.tsx, and
// fixing it there fixes all three at once. Do not add arithmetic here.
//
// Degraded state is an OMISSION, not a placeholder. When rates are unavailable
// (`netMinorInUserCurrency` returns null) or the pair is square (0), the friend
// is simply absent from the map and the row shows no money line. A dash would
// read as "£0-ish" on a row that is mostly a name and an avatar.
//
// NOTE on `enabled`: `useSplitBills()` no longer owns a fetch — it reads the
// shared instance that `SplitBillsProvider` mounts once at the root — so there
// is nothing here for `enabled` to cancel and nothing it needs to. It simply
// short-circuits what THIS hook adds on top (the per-person aggregation and the
// FX request) and returns EMPTY, which is the only work a friendless Friends
// tab can skip.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { fetchRatesBillToUser } from '../lib/splitBillConversion';
import {
    collectDebtCurrencies,
    computeNetByPerson,
    useSplitBills,
} from './useSplitBills';
import {
    deriveFriendBalances,
    NO_BALANCES,
    NO_RATES,
    type FriendBalances,
} from '../lib/friendBalances';

export { deriveFriendBalances } from '../lib/friendBalances';
export type { FriendBalance, FriendBalances } from '../lib/friendBalances';

export function useFriendBalances(enabled = true): {
    balances: FriendBalances;
    refresh: () => void;
} {
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const { bills, participantsByBill, namesByUserId, refresh: refreshBills } = useSplitBills();
    const [rates, setRates] = useState<Record<string, number>>(NO_RATES);

    // AuthContext re-issues the `user` OBJECT on every TOKEN_REFRESHED, so a
    // bare `user` in any dependency array below would re-run this whole chain
    // (and re-fire the FX request) on every silent token refresh. Depend on the
    // id only.
    const userId = user?.id;

    const people = useMemo(
        () => (enabled ? computeNetByPerson(bills, participantsByBill, userId, namesByUserId) : []),
        [enabled, bills, participantsByBill, userId, namesByUserId],
    );

    const currencies = useMemo(() => collectDebtCurrencies(people), [people]);
    const userCur = (currencyCode || 'GBP').toUpperCase();
    const needsFx = currencies.some((c) => c !== userCur);

    // Same shape as app/split-bill/debts.tsx: no rates are fetched at all when
    // every leg is already in the viewer's currency, which is the common case.
    useEffect(() => {
        if (!enabled || currencies.length === 0 || !needsFx) {
            setRates(NO_RATES);
            return;
        }
        let cancelled = false;
        fetchRatesBillToUser(currencies, currencyCode)
            .then((r) => { if (!cancelled) setRates(r); })
            .catch(() => { if (!cancelled) setRates(NO_RATES); });
        return () => { cancelled = true; };
    }, [enabled, currencies, currencyCode, needsFx]);

    const balances = useMemo<FriendBalances>(
        () => (enabled ? deriveFriendBalances(people, currencyCode, rates) : NO_BALANCES),
        [enabled, people, currencyCode, rates],
    );

    const refresh = useCallback(() => { void refreshBills(); }, [refreshBills]);

    return { balances, refresh };
}
