import { supabase } from './supabase';
import { Analytics } from './analytics';
import { currencyCodeField, resolveWalletCurrency } from './walletCurrency';
import { accessRefusalSource } from './access/accessGateRegistry';
import { translateUiString } from './i18n/translationStore';

export interface DebtPaymentResult {
    success: boolean;
    error?: string;
    actualAmount?: number;
    newDebtBalance?: number;
    newWalletBalance?: number | null;
    newAccountMinor?: number | null;
    /** True when this payment cleared the debt and we deleted the pot. */
    paidOff?: boolean;
}

const ERROR_MESSAGES: Record<string, string> = {
    not_authenticated: 'Please sign in to pay this debt.',
    amount_required: 'Payment amount must be greater than zero.',
    debt_not_found: 'That debt is no longer available.',
    debt_already_paid: 'This debt is already paid off.',
    profile_not_found: 'Could not load your wallet.',
    insufficient_wallet: 'Not enough in your wallet to cover this payment.',
    account_not_found: 'That account is no longer available.',
};

/**
 * Pay down a debt from the user's wallet or a bank account.
 *
 *   sourceAccountId === null → pay from manual_wallet_balance
 *   sourceAccountId is a UUID → debit that bank account's balance_minor
 *
 * The RPC clamps the payment to the debt's remaining balance, so passing
 * an amount larger than what's owed is safe (you just won't overpay).
 *
 * After the atomic balance update, a "Debt payment" transaction row is
 * inserted so Recent Activity and cashflow reflect the outflow.
 */
export async function payDebt(opts: {
    userId: string;
    potId: string;
    potName: string;
    amount: number;
    sourceAccountId: string | null;
}): Promise<DebtPaymentResult> {
    const { userId, potId, potName, amount, sourceAccountId } = opts;

    if (!Number.isFinite(amount) || amount <= 0) {
        return { success: false, error: 'Payment amount must be greater than zero.' };
    }

    // Seven-day access pilot: the balance RPC below is allowed but the ledger
    // row after it would be refused, so refuse the whole payment up front.
    const refusal = accessRefusalSource('coreWrite');
    if (refusal) return { success: false, error: translateUiString(refusal) };

    // Before the payment moves money, so a slow lookup never sits between them.
    const walletCurrency = await resolveWalletCurrency(supabase, userId);

    const { data, error } = await supabase.rpc('pay_debt_from_source', {
        p_user_id: userId,
        p_pot_id: potId,
        p_amount: amount,
        p_account_id: sourceAccountId,
    });

    if (error) {
        const slug = (error.message || '').toLowerCase();
        for (const key of Object.keys(ERROR_MESSAGES)) {
            if (slug.includes(key)) {
                return { success: false, error: ERROR_MESSAGES[key] };
            }
        }
        return { success: false, error: error.message || 'Payment failed.' };
    }

    const actualAmount = Number(data?.actual_amount ?? 0);
    const newPotAmount = Number(data?.new_pot_amount ?? 0);
    const newWalletBalance =
        data?.new_wallet_balance == null ? null : Number(data.new_wallet_balance);
    const newAccountMinor =
        data?.new_account_minor == null ? null : Number(data.new_account_minor);

    const { error: txError } = await supabase.from('transactions').insert({
        user_id: userId,
        amount: -actualAmount,
        merchant: `Debt payment · ${potName}`,
        category: 'Debt Payment',
        is_one_off: true,
        bank_account_id: sourceAccountId,
        created_at: new Date().toISOString(),
        ...currencyCodeField(walletCurrency),
    });

    if (txError) {
        // Non-fatal — the balance moves are already committed.
        console.warn('[payDebt] transaction log failed:', txError.message);
    }

    let paidOff = false;
    if (newPotAmount <= 0.005) {
        // Debt fully paid — remove the pot so the dashboard stops showing it.
        const { error: delErr } = await supabase
            .from('pots')
            .delete()
            .eq('id', potId)
            .eq('user_id', userId);
        if (delErr) {
            console.warn('[payDebt] cleanup delete failed:', delErr.message);
        } else {
            paidOff = true;
        }
    }

    Analytics.debtPaymentLogged({
        source: sourceAccountId ? 'account' : 'wallet',
        clearedIt: paidOff,
    });

    return {
        success: true,
        actualAmount,
        newDebtBalance: newPotAmount,
        newWalletBalance,
        newAccountMinor,
        paidOff,
    };
}
