
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { CurrencyCode, SUPPORTED_CURRENCIES, formatMoney as formatMoneyHelper } from '../constants/Currencies';
import { supabase } from '../lib/supabase';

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

    const setCurrency = async (code: CurrencyCode) => {
        const newSymbol = SUPPORTED_CURRENCIES[code].symbol;

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Fetch current currency and balances to offer conversion
            const { data: profile } = await supabase
                .from('profiles')
                .select('currency_code, manual_wallet_balance')
                .eq('id', user.id)
                .single();

            const oldCode = profile?.currency_code as CurrencyCode | undefined;
            const currentBalance = Number(profile?.manual_wallet_balance ?? 0);

            // If currency actually changed and user has a balance, offer to convert
            if (oldCode && oldCode !== code && currentBalance > 0) {
                const rate = await fetchExchangeRate(oldCode, code);
                if (rate && rate !== 1) {
                    const convertedBalance = currentBalance * rate;
                    await new Promise<void>((resolve) => {
                        Alert.alert(
                            'Convert Balance?',
                            `Would you like to convert your balance from ${oldCode} to ${code}?\n\n${SUPPORTED_CURRENCIES[oldCode]?.symbol ?? ''}${currentBalance.toFixed(2)} → ${newSymbol}${convertedBalance.toFixed(2)}\n\nRate: 1 ${oldCode} = ${rate.toFixed(4)} ${code}`,
                            [
                                {
                                    text: 'Keep Original',
                                    onPress: () => resolve(),
                                    style: 'cancel',
                                },
                                {
                                    text: 'Convert',
                                    onPress: async () => {
                                        // Convert wallet balance
                                        const profileUpdate: Record<string, any> = {
                                            manual_wallet_balance: convertedBalance,
                                            wallet_balance: convertedBalance,
                                        };

                                        // Convert monthly income & budget
                                        const { data: fullProfile } = await supabase
                                            .from('profiles')
                                            .select('monthly_income, monthly_budget, budget_limits')
                                            .eq('id', user.id)
                                            .single();

                                        if (fullProfile?.monthly_income) {
                                            profileUpdate.monthly_income = Math.round(Number(fullProfile.monthly_income) * rate * 100) / 100;
                                        }
                                        if (fullProfile?.monthly_budget) {
                                            profileUpdate.monthly_budget = Math.round(Number(fullProfile.monthly_budget) * rate * 100) / 100;
                                        }

                                        // Convert budget_limits JSONB (needs/wants/savings amounts & breakdowns)
                                        if (fullProfile?.budget_limits) {
                                            const bl = fullProfile.budget_limits;
                                            for (const bucket of ['needs', 'wants', 'savings'] as const) {
                                                if (bl[bucket]) {
                                                    bl[bucket].amount = Math.round(Number(bl[bucket].amount || 0) * rate * 100) / 100;
                                                    if (bl[bucket].breakdown) {
                                                        for (const item of bl[bucket].breakdown) {
                                                            item.amount = Math.round(Number(item.amount || 0) * rate * 100) / 100;
                                                        }
                                                    }
                                                }
                                            }
                                            profileUpdate.budget_limits = bl;
                                        }

                                        await supabase
                                            .from('profiles')
                                            .update(profileUpdate)
                                            .eq('id', user.id);

                                        // Convert pot amounts
                                        const { data: pots } = await supabase
                                            .from('pots')
                                            .select('id, amount_locked')
                                            .eq('user_id', user.id);
                                        if (pots) {
                                            for (const pot of pots) {
                                                await supabase
                                                    .from('pots')
                                                    .update({ amount_locked: Math.round(Number(pot.amount_locked) * rate * 100) / 100 })
                                                    .eq('id', pot.id);
                                            }
                                        }

                                        // Convert goal targets and current amounts
                                        const { data: goals } = await supabase
                                            .from('goals')
                                            .select('id, target_amount, current_amount')
                                            .eq('user_id', user.id);
                                        if (goals) {
                                            for (const goal of goals) {
                                                await supabase
                                                    .from('goals')
                                                    .update({
                                                        target_amount: Math.round(Number(goal.target_amount) * rate * 100) / 100,
                                                        current_amount: Math.round(Number(goal.current_amount) * rate * 100) / 100,
                                                    })
                                                    .eq('id', goal.id);
                                            }
                                        }

                                        // Convert category budget limits
                                        const { data: catBudgets } = await supabase
                                            .from('category_budgets')
                                            .select('id, monthly_limit')
                                            .eq('user_id', user.id);
                                        if (catBudgets) {
                                            for (const cb of catBudgets) {
                                                await supabase
                                                    .from('category_budgets')
                                                    .update({ monthly_limit: Math.round(Number(cb.monthly_limit) * rate * 100) / 100 })
                                                    .eq('id', cb.id);
                                            }
                                        }

                                        // Convert obligations
                                        const { data: obligations } = await supabase
                                            .from('obligations')
                                            .select('id, total_amount')
                                            .eq('user_id', user.id);
                                        if (obligations) {
                                            for (const ob of obligations) {
                                                await supabase
                                                    .from('obligations')
                                                    .update({ total_amount: Math.round(Number(ob.total_amount) * rate * 100) / 100 })
                                                    .eq('id', ob.id);
                                            }
                                        }

                                        // Convert subscription amounts
                                        const { data: subs } = await supabase
                                            .from('subscriptions')
                                            .select('id, amount')
                                            .eq('user_id', user.id);
                                        if (subs) {
                                            for (const sub of subs) {
                                                await supabase
                                                    .from('subscriptions')
                                                    .update({ amount: Math.round(Number(sub.amount) * rate * 100) / 100 })
                                                    .eq('id', sub.id);
                                            }
                                        }

                                        // Convert transactions
                                        const { data: transactions } = await supabase
                                            .from('transactions')
                                            .select('id, amount')
                                            .eq('user_id', user.id);
                                        if (transactions) {
                                            for (const tx of transactions) {
                                                await supabase
                                                    .from('transactions')
                                                    .update({ amount: Math.round(Number(tx.amount) * rate * 100) / 100 })
                                                    .eq('id', tx.id);
                                            }
                                        }

                                        // Signal consumers to re-fetch data
                                        setConversionVersion(v => v + 1);
                                        resolve();
                                    },
                                },
                            ],
                            { cancelable: false }
                        );
                    });
                }
            }

            // Optimistic update
            setCurrencyCodeState(code);
            setCurrencySymbol(newSymbol);

            const { error } = await supabase
                .from('profiles')
                .update({
                    currency_code: code,
                    currency_symbol: newSymbol,
                })
                .eq('id', user.id);

            if (error) {
                console.error('Error updating currency in Supabase:', error);
            }
        } catch (error) {
            console.error('Error setting currency:', error);
            // Still apply the display change even if DB update fails
            setCurrencyCodeState(code);
            setCurrencySymbol(newSymbol);
        }
    };

    /**
     * Fetch exchange rate from oldCode to newCode using the free open.er-api.com API.
     * Returns null if the fetch fails so we can degrade gracefully.
     */
    async function fetchExchangeRate(from: CurrencyCode, to: CurrencyCode): Promise<number | null> {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000);
            const res = await fetch(`https://open.er-api.com/v6/latest/${from}`, {
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (!res.ok) return null;
            const json = await res.json();
            const rate = json?.rates?.[to];
            return typeof rate === 'number' ? rate : null;
        } catch {
            return null;
        }
    }

    const formatMoney = (amount: number) => {
        return formatMoneyHelper(amount, currencyCode);
    };

    return (
        <CurrencyContext.Provider value={{ currencyCode, currencySymbol, setCurrency, refreshCurrency: fetchCurrency, formatMoney, loading, conversionVersion }}>
            {children}
        </CurrencyContext.Provider>
    );
};
