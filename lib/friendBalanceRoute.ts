// lib/friendBalanceRoute.ts
//
// Where a friend's outstanding balance sends you.
//
// Pure and separate from the sheet that calls it so the rule is unit-testable
// and lives in exactly one place. Two axes decide the destination:
//
//   * direction — when THEY owe YOU there is nothing for you to pay, so the
//     destination is the bill itself (where the creditor confirms payment or
//     chases it). When YOU owe THEM, `?settle=1` deep-links straight into the
//     existing settle sheet on your own participant row — see the handler at
//     app/split-bill/[id].tsx, which latches that param once per mount.
//   * how many bills — a balance built from a single outstanding leg can open
//     that leg directly. Two or more and there is no single right bill, so it
//     goes to the per-person debts screen, which is already grouped by person.
//
// Deliberately returns a plain string: expo-router's typed routes reject the
// template form, and every caller in this repo casts at the push site.

import type { FriendBalance } from '../hooks/useFriendBalances';

export function friendBalanceRoute(balance: Pick<FriendBalance, 'owesYou' | 'soleLeg'>): string {
    const billId = balance.soleLeg?.billId;
    if (!billId) return '/split-bill/debts';
    return balance.owesYou ? `/split-bill/${billId}` : `/split-bill/${billId}?settle=1`;
}
