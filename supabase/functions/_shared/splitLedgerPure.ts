// Pure split-bill ledger helpers (no Deno/Supabase deps — testable from Jest).

export type SplitBillDirection = 'owed_to_me' | 'i_owe_them';

export interface SplitTransactionRow {
    user_id: string;
    amount: number;
    merchant: string;
    description: string;
    category: string;
    type: 'expense' | 'income';
    currency_code: string;
    external_id: string;
}

/** Dedup key matching deployed v14: user_id + external_id pair. */
export function transactionDedupKey(userId: string, externalId: string): string {
    return `${userId}::${externalId}`;
}

/** Filter txn inserts whose user_id::external_id already exist. */
export function filterTransactionsByDedup(
    txns: SplitTransactionRow[],
    existing: { user_id: string; external_id: string }[],
): SplitTransactionRow[] {
    const seen = new Set(existing.map((r) => transactionDedupKey(r.user_id, r.external_id)));
    return txns.filter((t) => !seen.has(transactionDedupKey(t.user_id, t.external_id)));
}

/**
 * Whether an unpaid participant row should block bill auto-completion.
 * Deployed v14: for owed_to_me, is_self rows are excluded (creator's own
 * share is never marked paid via UI). For i_owe_them, is_self counts.
 */
export function participantBlocksBillCompletion(
    direction: SplitBillDirection,
    isSelf: boolean,
): boolean {
    if (direction === 'owed_to_me' && isSelf) return false;
    return true;
}

/** Build direction-aware ledger rows + wallet deltas (pure, testable). */
export function buildSplitTransactions(input: {
    participantId: string;
    amountOwed: number;
    /** amount_owed_local — the debtor's share in THEIR locked currency. */
    amountOwedLocal: number;
    billTitle: string;
    billCurrency: string;
    /** Participant's locked currency_code (falls back to bill currency). */
    participantCurrency: string | null;
    direction: SplitBillDirection;
    contactName: string;
    payeeName: string | null;
    participantUserId: string | null;
    billCreatorId: string;
    isSelf: boolean;
}): { txns: SplitTransactionRow[]; walletDeltas: Map<string, number> } {
    const {
        participantId,
        amountOwed,
        amountOwedLocal,
        billTitle,
        billCurrency,
        participantCurrency,
        direction,
        contactName,
        payeeName,
        participantUserId,
        billCreatorId,
        isSelf,
    } = input;

    const txns: SplitTransactionRow[] = [];
    const walletDeltas = new Map<string, number>();

    const bumpWallet = (userId: string, delta: number) => {
        walletDeltas.set(userId, (walletDeltas.get(userId) ?? 0) + delta);
    };

    const participantIsCreator = !!participantUserId && participantUserId === billCreatorId;

    // The payer's ledger row and wallet delta must be in THEIR locked local
    // currency (amount_owed_local / currency_code) — their wallet is
    // denominated in their own profile currency, not the bill's.
    const payerCurrency = (participantCurrency ?? '').trim().toUpperCase() || billCurrency;

    if (direction === 'owed_to_me') {
        if (!isSelf && !participantIsCreator) {
            txns.push({
                user_id: billCreatorId,
                amount: amountOwed,
                merchant: `Split: ${billTitle}`,
                description: `from ${contactName}`,
                category: 'Split bill',
                type: 'income',
                currency_code: billCurrency,
                external_id: `split:${participantId}:creator`,
            });
            bumpWallet(billCreatorId, amountOwed);
            if (participantUserId) {
                txns.push({
                    user_id: participantUserId,
                    amount: -amountOwedLocal,
                    merchant: `Split: ${billTitle}`,
                    description: 'paid back',
                    category: 'Split bill',
                    type: 'expense',
                    currency_code: payerCurrency,
                    external_id: `split:${participantId}:payer`,
                });
                bumpWallet(participantUserId, -amountOwedLocal);
            }
        }
    } else if (participantUserId) {
        const to = payeeName ? `paid ${payeeName}` : 'paid back';
        txns.push({
            user_id: participantUserId,
            amount: -amountOwedLocal,
            merchant: `Split: ${billTitle}`,
            description: to,
            category: 'Split bill',
            type: 'expense',
            currency_code: payerCurrency,
            external_id: `split:${participantId}:payer`,
        });
        bumpWallet(participantUserId, -amountOwedLocal);
    }

    return { txns, walletDeltas };
}

/** Returns true when every countable participant is paid or declined. */
export function isBillFullySettled(
    participants: { status: string; is_self: boolean }[],
    direction: SplitBillDirection,
): boolean {
    return !participants.some((p) => {
        if (p.status === 'paid' || p.status === 'declined') return false;
        return participantBlocksBillCompletion(direction, p.is_self);
    });
}

/** OCR amount tolerance used by splitbill-submit-proof. */
export function ocrAmountWithinTolerance(ocrAmount: number, owedLocal: number): boolean {
    const tol = Math.max(0.01, owedLocal * 0.005);
    return Math.abs(ocrAmount - owedLocal) <= tol;
}
