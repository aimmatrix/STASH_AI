
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { CurrencyCode, SUPPORTED_CURRENCIES, formatMoney as formatMoneyHelper, regionCodeForCurrency } from '../constants/Currencies';
import { getExchangeRate } from '../lib/exchangeRates';
import { resolveRegion } from '../lib/regionService';
import { supabase } from '../lib/supabase';

/**
 * Cross-platform Yes/No confirm that returns a Promise.
 *
 * Why this exists: `Alert.alert` button callbacks silently no-op on
 * react-native-web. Anything that does
 *   `await new Promise(r => Alert.alert(..., [{ onPress: () => r() }]))`
 * therefore hangs forever on web (the calling Save/Submit button just spins).
 * See the 2026-05-13 do-not-repeat note in `.wolf/cerebrum.md`.
 */
function confirmYesNo(title: string, message: string, okText = 'OK', cancelText = 'Cancel'): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
        if (Platform.OS === 'web') {
            try {
                const ok = typeof window !== 'undefined' && typeof window.confirm === 'function'
                    ? window.confirm(`${title}\n\n${message}`)
                    : false;
                resolve(ok);
            } catch {
                resolve(false);
            }
            return;
        }
        Alert.alert(
            title,
            message,
            [
                { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
                { text: okText, onPress: () => resolve(true) },
            ],
            { cancelable: false },
        );
    });
}

// Round a NUMERIC (major-unit) amount to 2dp.
const round2 = (n: number) => Math.round(n * 100) / 100;
// Round an integer minor-unit amount (BIGINT).
const roundMinor = (n: number) => Math.round(n);

interface CurrencyContextType {
    currencyCode: CurrencyCode;
    currencySymbol: string;
    setCurrency: (code: CurrencyCode) => Promise<void>;
    refreshCurrency: () => Promise<void>;
    formatMoney: (amount: number) => string;
    loading: boolean;
    /** Increments each time a balance conversion occurs — use to trigger dashboard refresh */
    conversionVersion: number;
}

const CurrencyContext = createContext<CurrencyContextType>({
    currencyCode: 'GBP',
    currencySymbol: '£',
    setCurrency: async () => { },
    refreshCurrency: async () => { },
    formatMoney: () => '',
    loading: true,
    conversionVersion: 0,
});

export const useCurrency = () => useContext(CurrencyContext);

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [currencyCode, setCurrencyCodeState] = useState<CurrencyCode>('GBP');
    const [currencySymbol, setCurrencySymbol] = useState<string>('£');
    const [loading, setLoading] = useState(true);
    const [conversionVersion, setConversionVersion] = useState(0);

    const fetchCurrency = React.useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setLoading(false);
                return;
            }

            const { data: profile } = await supabase
                .from('profiles')
                .select('currency_code, currency_symbol')
                .eq('id', user.id)
                .single();

            if (profile?.currency_code && SUPPORTED_CURRENCIES[profile.currency_code as CurrencyCode]) {
                setCurrencyCodeState(profile.currency_code as CurrencyCode);
                setCurrencySymbol(SUPPORTED_CURRENCIES[profile.currency_code as CurrencyCode].symbol);
            }
        } catch (error) {
            console.error('Error fetching currency:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    // Initial fetch
    useEffect(() => {
        fetchCurrency();
    }, [fetchCurrency]);

    // Stable identity: reads only its `code` argument, module-level helpers, and
    // the (stable) state setters — never the currency state — so it never needs
    // to change. Keeping it stable lets the provider value memo below hold.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const setCurrency = useCallback(async (code: CurrencyCode) => {
        const newSymbol = SUPPORTED_CURRENCIES[code].symbol;

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Read the *current* (old) currency before we change anything. This
            // is the source of truth for the conversion offer — must run BEFORE
            // any write that touches profiles.currency_code.
            const { data: profile } = await supabase
                .from('profiles')
                .select('currency_code, manual_wallet_balance, monthly_income, monthly_budget, budget_limits')
                .eq('id', user.id)
                .single();

            const oldCode = profile?.currency_code as CurrencyCode | undefined;

            // If currency actually changed, offer to convert every money-bearing
            // record across the account. The previous implementation gated this
            // on `manual_wallet_balance > 0`, which silently skipped anyone whose
            // money was in pots / goals / bank cards / transactions.
            if (oldCode && oldCode !== code) {
                // Time-box the FX lookup so a slow / offline network can't strand
                // the Save button. On timeout we just skip the conversion offer
                // and fall through to changing the display currency.
                const rate = await Promise.race<number | null>([
                    getExchangeRate(oldCode, code),
                    new Promise<null>((r) => setTimeout(() => r(null), 8000)),
                ]);
                if (rate && rate !== 1) {
                    const walletBalance = Number(profile?.manual_wallet_balance ?? 0);
                    const previewFrom = `${SUPPORTED_CURRENCIES[oldCode]?.symbol ?? ''}${walletBalance.toFixed(2)} ${oldCode}`;
                    const previewTo = `${newSymbol}${(walletBalance * rate).toFixed(2)} ${code}`;
                    const previewLine = walletBalance > 0
                        ? `\n\nWallet: ${previewFrom} → ${previewTo}`
                        : '';

                    const wantsConvert = await confirmYesNo(
                        `Convert balances from ${oldCode} to ${code}?`,
                        `We can convert your wallet, pots, goals, budgets, bank cards, subscriptions, recurring payments, obligations and transactions at the current rate.${previewLine}\n\nRate: 1 ${oldCode} = ${rate.toFixed(4)} ${code}`,
                        'Convert',
                        'Keep Original',
                    );

                    if (wantsConvert) {
                        try {
                            await convertAllBalances(user.id, oldCode, code, rate, profile);
                            setConversionVersion(v => v + 1);
                        } catch (e) {
                            console.error('Currency conversion failed:', e);
                            Alert.alert(
                                'Conversion incomplete',
                                'Some balances could not be converted. Please check your data and try again from Profile → Region.',
                            );
                        }
                    }
                }
            }

            // Optimistic local update
            setCurrencyCodeState(code);
            setCurrencySymbol(newSymbol);

            // Each supported currency maps to a unique tax jurisdiction, so we also
            // persist region_code here. This is what makes the tax card follow the
            // user's region/currency selection (and hide when the region has no tax
            // model) — see hooks/useRegionTax.ts + components/RegionTaxCard.tsx.
            const newRegionCode = regionCodeForCurrency(code);
            const { error } = await supabase
                .from('profiles')
                .update({
                    currency_code: code,
                    currency_symbol: newSymbol,
                    region_code: newRegionCode,
                    region_source: 'user_selected',
                    region_updated_at: new Date().toISOString(),
                })
                .eq('id', user.id);

            if (error) {
                console.error('Error updating currency in Supabase:', error);
            }

            // Re-resolve the region so RegionProvider → useUserRegion → useRegionTax
            // recompute and the tax card switches to the new region (or unmounts if
            // the region has no tax data). Best-effort; never block currency change.
            resolveRegion().catch(() => { /* region refresh is best-effort */ });
        } catch (error) {
            console.error('Error setting currency:', error);
            setCurrencyCodeState(code);
            setCurrencySymbol(newSymbol);
        }
    }, []);

    /**
     * Run the heavy conversion across every money-bearing table the user owns.
     * Updates are issued in parallel within each table; tables run sequentially
     * so a failure mid-way doesn't leave the wallet converted but pots untouched
     * relative to each other.
     *
     * What's intentionally NOT converted:
     *  - Linked bank_accounts (is_manual=false): re-synced from the provider in their own currency.
     *  - Shared goals (goals.currency_code != oldCode): they carry their own snapshot currency.
     *  - Split bills: each bill has its own per-bill `currency` field, settlement is currency-aware.
     *  - goal_contributions / goal_withdrawals: exchange_rate is frozen at the time of the transfer.
     */
    async function convertAllBalances(
        userId: string,
        oldCode: CurrencyCode,
        newCode: CurrencyCode,
        rate: number,
        profile: { manual_wallet_balance?: number | null; monthly_income?: number | null; monthly_budget?: number | null; budget_limits?: any } | null,
    ): Promise<void> {
        // ── profiles ────────────────────────────────────────────────────────
        const walletBalance = Number(profile?.manual_wallet_balance ?? 0);
        const profileUpdate: Record<string, any> = {};
        if (walletBalance) {
            profileUpdate.manual_wallet_balance = round2(walletBalance * rate);
            profileUpdate.wallet_balance = profileUpdate.manual_wallet_balance;
        }
        if (profile?.monthly_income) {
            profileUpdate.monthly_income = round2(Number(profile.monthly_income) * rate);
        }
        if (profile?.monthly_budget) {
            profileUpdate.monthly_budget = round2(Number(profile.monthly_budget) * rate);
        }
        if (profile?.budget_limits) {
            const bl = JSON.parse(JSON.stringify(profile.budget_limits));
            for (const bucket of ['needs', 'wants', 'savings'] as const) {
                if (bl[bucket]) {
                    bl[bucket].amount = round2(Number(bl[bucket].amount || 0) * rate);
                    if (Array.isArray(bl[bucket].breakdown)) {
                        for (const item of bl[bucket].breakdown) {
                            item.amount = round2(Number(item.amount || 0) * rate);
                        }
                    }
                }
            }
            profileUpdate.budget_limits = bl;
        }
        if (Object.keys(profileUpdate).length > 0) {
            await supabase.from('profiles').update(profileUpdate).eq('id', userId);
        }

        // Helper to fan out updates for a simple `id + numeric column` table.
        const convertSimple = async (
            table: string,
            column: string,
            extraEq?: { col: string; val: any },
        ) => {
            let q = supabase.from(table).select(`id, ${column}`).eq('user_id', userId);
            if (extraEq) q = q.eq(extraEq.col, extraEq.val);
            const { data } = await q;
            if (!data || data.length === 0) return;
            await Promise.all(
                data.map((row: any) => {
                    const raw = Number(row[column]);
                    if (!Number.isFinite(raw)) return Promise.resolve();
                    return supabase
                        .from(table)
                        .update({ [column]: round2(raw * rate) })
                        .eq('id', row.id);
                }),
            );
        };

        // ── pots ────────────────────────────────────────────────────────────
        await convertSimple('pots', 'amount_locked');

        // ── goals ── only convert goals whose currency_code matches oldCode
        //           (shared goals in a different currency carry their own snapshot
        //           and must not be re-denominated). Legacy goals with null/empty
        //           currency_code are treated as having tracked the profile currency.
        {
            const { data: goals } = await supabase
                .from('goals')
                .select('id, target_amount, current_amount, currency_code')
                .eq('user_id', userId);
            if (goals && goals.length > 0) {
                await Promise.all(
                    goals
                        .filter((g: any) => {
                            const gc = String(g.currency_code || '').trim().toUpperCase();
                            return !gc || gc === oldCode;
                        })
                        .map((g: any) =>
                            supabase
                                .from('goals')
                                .update({
                                    target_amount: round2(Number(g.target_amount || 0) * rate),
                                    current_amount: round2(Number(g.current_amount || 0) * rate),
                                    currency_code: newCode,
                                })
                                .eq('id', g.id),
                        ),
                );
            }
        }

        // ── category_budgets ───────────────────────────────────────────────
        await convertSimple('category_budgets', 'monthly_limit');

        // ── obligations ────────────────────────────────────────────────────
        await convertSimple('obligations', 'total_amount');

        // ── subscriptions ──────────────────────────────────────────────────
        await convertSimple('subscriptions', 'amount');

        // ── recurring_payments (separate AI-detected/manual table) ─────────
        try {
            await convertSimple('recurring_payments', 'amount');
        } catch {
            // Table may not exist on older deployments; ignore.
        }

        // ── transactions ───────────────────────────────────────────────────
        // Historic transactions are intentionally re-denominated here so dashboard
        // totals (spending, cashflow) stay consistent with the new currency.
        {
            const { data: txs } = await supabase
                .from('transactions')
                .select('id, amount')
                .eq('user_id', userId);
            if (txs && txs.length > 0) {
                await Promise.all(
                    txs.map((t: any) =>
                        supabase
                            .from('transactions')
                            .update({ amount: round2(Number(t.amount || 0) * rate) })
                            .eq('id', t.id),
                    ),
                );
            }
        }

        // ── manual bank_accounts (cards + manual current accounts) ─────────
        // Linked accounts (is_manual=false) are skipped — provider syncs their
        // own balances in their own currency.
        {
            const { data: accts } = await supabase
                .from('bank_accounts')
                .select('id, balance_minor, available_balance_minor, overdraft_minor, currency')
                .eq('user_id', userId)
                .eq('is_manual', true);
            if (accts && accts.length > 0) {
                await Promise.all(
                    accts.map((a: any) => {
                        const update: Record<string, any> = {};
                        if (a.balance_minor != null) update.balance_minor = roundMinor(Number(a.balance_minor) * rate);
                        if (a.available_balance_minor != null) update.available_balance_minor = roundMinor(Number(a.available_balance_minor) * rate);
                        if (a.overdraft_minor != null) update.overdraft_minor = roundMinor(Number(a.overdraft_minor) * rate);
                        // Move the account's tracked currency to the new code so
                        // it stays consistent with its now-converted balance.
                        update.currency = newCode;
                        return supabase.from('bank_accounts').update(update).eq('id', a.id);
                    }),
                );
            }
        }
    }

    const formatMoney = useCallback((amount: number) => {
        return formatMoneyHelper(amount, currencyCode);
    }, [currencyCode]);

    // Memoize the context value so consumers only re-render when the currency
    // (or loading / conversion version) actually changes — not every time an
    // ancestor of the provider re-renders. setCurrency/fetchCurrency/formatMoney
    // are all stable above, so this object changes only on real state changes.
    const value = useMemo(
        () => ({ currencyCode, currencySymbol, setCurrency, refreshCurrency: fetchCurrency, formatMoney, loading, conversionVersion }),
        [currencyCode, currencySymbol, setCurrency, fetchCurrency, formatMoney, loading, conversionVersion],
    );

    return (
        <CurrencyContext.Provider value={value}>
            {children}
        </CurrencyContext.Provider>
    );
};
