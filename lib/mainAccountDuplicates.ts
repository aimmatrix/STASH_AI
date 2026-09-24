// lib/mainAccountDuplicates.ts
//
// The wallet is the user's main account, and people name it after their bank
// (components/BankNameSheet.tsx). Adding that same bank again as a manual
// "other account" puts one pot of money in Total Balance twice: a user's
// "Chase" main account (£3,304.73) plus a "Chase · Current" copy (£3,150)
// showed £6,454.73 (2026-09-24). Total Balance is right to add up distinct
// accounts, so nothing is merged here. This only finds the likely copies,
// for the accounts screen to ask about.

interface CandidateAccount {
    id: string;
    connection_id: string | null;
    account_name: string | null;
    account_type: string | null;
    balance_minor?: number | null;
    is_manual?: boolean | null;
}

interface CandidateConnection {
    id: string;
    institution_name: string | null;
}

/**
 * Case, accents, spacing and punctuation (curly apostrophes and dashes
 * included) never make two bank names different, nor Turkish dotted and
 * dotless i. Checked on the app's own Hermes, not only Node.
 */
export function bankNameKey(name: string | null | undefined): string {
    return (name ?? '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
        .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/**
 * Ids of manual current accounts at the same bank as the named main account.
 * Only current accounts: a savings account at your own bank is usually a
 * different account. Only manual ones: they are the only kind people can add
 * now, and a copy of one is removed without touching a bank link. Only ones
 * that add money: the notice says what the copy adds to the total. An unnamed
 * main account ("Wallet") matches nothing.
 */
export function likelyMainAccountCopies(
    mainAccountName: string | null | undefined,
    accounts: readonly CandidateAccount[],
    connections: readonly CandidateConnection[],
): string[] {
    const main = bankNameKey(mainAccountName);
    if (!main) return [];
    const bankByConnection = new Map(connections.map(c => [c.id, bankNameKey(c.institution_name)]));
    return accounts
        .filter(a => a.is_manual === true && a.account_type === 'TRANSACTION' && (a.balance_minor ?? 0) > 0 && (
            bankByConnection.get(a.connection_id ?? '') === main
            // Manual accounts are stored as "Bank · Label" (lib/manualBankAccounts.ts).
            || bankNameKey((a.account_name ?? '').split(' · ')[0]) === main
        ))
        .map(a => a.id);
}
