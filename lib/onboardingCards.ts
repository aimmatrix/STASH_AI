import { currencyMinorUnitFactor, type CurrencyCode } from '../constants/Currencies';
import { supabase } from './supabase';

// Onboarding v3 "Your cards" step data contract. The UI executor collects these
// into formData.cards; handleFinalSave derives the wallet starting balance from
// them (non-credit cards only) and best-effort persists one bank_accounts row
// per card. This TYPE is the final, stable contract — the UI may change, the
// shape below must not.
export type OnboardingCard = {
    id: string;            // local uuid for list keys (UI generates via uuid v4)
    bankName: string;      // e.g. "Monzo", "Chase", or user-typed for "Other"
    accountType: 'checking' | 'credit' | 'savings';
    nickname?: string;
    balance: number;       // >= 0, user-entered current balance (major units)
};

// Client contract → DB provider vocabulary. bank_accounts.account_type uses the
// provider-agnostic uppercase enum ('TRANSACTION'|'SAVINGS'|'CREDIT_CARD') that
// the manual-account path (lib/manualBankAccounts.ts) already writes.
const ACCOUNT_TYPE_DB: Record<OnboardingCard['accountType'], 'TRANSACTION' | 'SAVINGS' | 'CREDIT_CARD'> = {
    checking: 'TRANSACTION',
    savings: 'SAVINGS',
    credit: 'CREDIT_CARD',
};

// Defensive cap — the wallet math and this metadata both slice to the same
// bound so a runaway list can't spam inserts or diverge from the balance sum.
export const MAX_ONBOARDING_CARDS = 5;

/**
 * Persists one bank_accounts row per onboarding card (metadata only — the wallet
 * balance is written by handleFinalSave, this is source-of-truth for the
 * connected-accounts list). Mirrors buildManualBankAccountPayload: each card
 * resolves/creates a manual bank_connections row via the SECURITY DEFINER RPC
 * ensure_manual_bank_connection_for_institution, then inserts a manual account.
 *
 * Best-effort per row: one failed insert never aborts the rest. Returns how many
 * rows landed. RLS requires user_id = auth.uid(); the RPC enforces the same.
 */
export async function saveOnboardingCards(
    userId: string,
    cards: OnboardingCard[],
    currencyCode: string,
): Promise<{ savedCount: number }> {
    const list = (Array.isArray(cards) ? cards : []).slice(0, MAX_ONBOARDING_CARDS);
    const factor = currencyMinorUnitFactor(currencyCode as CurrencyCode);
    let savedCount = 0;
    let idx = 0;

    for (const card of list) {
        // `idx` (not savedCount) suffixes the external id so same-millisecond
        // inserts can't collide on UNIQUE(connection_id, external_account_id).
        const rowIndex = idx++;
        try {
            const institution = (card?.bankName ?? '').trim() || 'My Bank';

            const { data: connId, error: rpcErr } = await supabase.rpc(
                'ensure_manual_bank_connection_for_institution',
                { p_user_id: userId, p_institution_name: institution },
            );
            if (rpcErr || connId == null) {
                console.warn('[onboardingCards] connection rpc failed:', rpcErr?.message);
                continue;
            }

            const accountType = ACCOUNT_TYPE_DB[card.accountType] ?? 'TRANSACTION';
            const balanceMajor = Number.isFinite(card.balance) ? Math.max(0, card.balance) : 0;
            // Non-credit balances are carried by the WALLET (handleFinalSave sums
            // them into the Starting Balance transaction + manual_wallet_balance).
            // The dashboard adds wallet AND bank_accounts net worth together, so
            // stamping the same money here would double every card on the home
            // screen total (P0, review 2026-07-22). These rows are the
            // connected-accounts list only — balance stays null until a real
            // sync/edit fills it. Credit cards keep their owed amount: the
            // wallet never counts credit, so the debt is net-worth data, not a
            // duplicate.
            const balanceMinor = card.accountType === 'credit'
                ? Math.round(balanceMajor * factor)
                : null;

            const label = (card?.nickname ?? '').trim();
            const composedName = label ? `${institution} · ${label}` : institution;

            const payload = {
                user_id: userId,
                connection_id: String(connId),
                external_account_id: `manual-bank-${userId}-${Date.now()}-${rowIndex}`,
                account_name: composedName,
                account_type: accountType,
                currency: currencyCode,
                balance_minor: balanceMinor,
                available_balance_minor: null,
                overdraft_minor: null,
                credit_limit_minor: null,
                available_credit_minor: null,
                last_statement_balance_minor: null,
                last_statement_date: null,
                minimum_payment_minor: null,
                payment_due_date: null,
                apr: null,
                card_network: null,
                card_name: null,
                account_number_last4: null,
                sort_code_last2: null,
                is_manual: true,
                is_hidden: false,
                // Only stamp a balance timestamp when we actually wrote one.
                last_balance_at: balanceMinor != null ? new Date().toISOString() : null,
                card_color: null,
            };

            const { error } = await supabase.from('bank_accounts').insert(payload);
            if (error) {
                console.warn('[onboardingCards] insert failed:', error.message);
                continue;
            }
            savedCount += 1;
        } catch (err) {
            console.warn('[onboardingCards] row failed:', err);
        }
    }

    return { savedCount };
}
