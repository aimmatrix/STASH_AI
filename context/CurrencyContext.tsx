
import React, { createContext, useContext, useEffect, useState } from 'react';
import { CurrencyCode, SUPPORTED_CURRENCIES, formatMoney as formatMoneyHelper } from '../constants/Currencies';
import { supabase } from '../lib/supabase';

interface CurrencyContextType {
    currencyCode: CurrencyCode;
    currencySymbol: string;
    setCurrency: (code: CurrencyCode) => Promise<void>;
    formatMoney: (amount: number) => string;
    loading: boolean;
}

const CurrencyContext = createContext<CurrencyContextType>({
    currencyCode: 'GBP',
    currencySymbol: '£',
    setCurrency: async () => { },
    formatMoney: () => '',
    loading: true,
});

export const useCurrency = () => useContext(CurrencyContext);

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [currencyCode, setCurrencyCodeState] = useState<CurrencyCode>('GBP');
    const [currencySymbol, setCurrencySymbol] = useState<string>('£');
    const [loading, setLoading] = useState(true);

    // Initial fetch
    useEffect(() => {
        const fetchCurrency = async () => {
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
        };

        fetchCurrency();
    }, []);

    const setCurrency = async (code: CurrencyCode) => {
        const newSymbol = SUPPORTED_CURRENCIES[code].symbol;

        // Optimistic update
        setCurrencyCodeState(code);
        setCurrencySymbol(newSymbol);

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { error } = await supabase
                .from('profiles')
                .update({
                    currency_code: code,
                    currency_symbol: newSymbol,
                })
                .eq('id', user.id);

            if (error) {
                console.error('Error updating currency in Supabase:', error);
                // Revert on error (optional, but good practice)
                // For now, we'll assume success or user sees error if refreshed
            }
        } catch (error) {
            console.error('Error setting currency:', error);
        }
    };

    const formatMoney = (amount: number) => {
        return formatMoneyHelper(amount, currencyCode);
    };

    return (
        <CurrencyContext.Provider value={{ currencyCode, currencySymbol, setCurrency, formatMoney, loading }}>
            {children}
        </CurrencyContext.Provider>
    );
};
