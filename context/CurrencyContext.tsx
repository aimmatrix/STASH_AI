
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { CurrencyCode, SUPPORTED_CURRENCIES, currencyFractionDigits, formatMoney as formatMoneyHelper, regionCodeForCurrency } from '../constants/Currencies';
import { getExchangeRate } from '../lib/exchangeRates';
import { resolveRegion } from '../lib/regionService';
import { supabase } from '../lib/supabase';
import { isWalletCurrencyTxn, rememberWalletCurrency } from '../lib/walletCurrency';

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

// Round a NUMERIC (major-unit) amount to the currency's minor unit. Every
// supported currency uses 2dp except OMR (3dp / baisa), so route every
// major-unit convert through this keyed on the destination currency rather than
// hardcoding 2 — for 2dp currencies this is identical to Math.round(n*100)/100.
const roundTo = (n: number, code: CurrencyCode) => {
    const f = Math.pow(10, currencyFractionDigits(code));
    return Math.round(n * f) / f;
};
// Round an integer minor-unit amount (BIGINT).
const roundMinor = (n: number) => Math.round(n);

const TXN_PAGE = 1000; // PostgREST caps a read (1000 by default): page past it, never truncate.

/**
 * The user's transactions whose amounts are in `walletCode` (see
 * isWalletCurrencyTxn): the rows a Convert must re-denominate. Linked-account
 * rows and deliberately foreign rows are left out.
 */
async function loadWalletCurrencyTransactions(userId: string, walletCode: CurrencyCode) {
    const { data: linked, error: linkedErr } = await supabase
        .from('bank_accounts')
        .select('id')
        .eq('user_id', userId)
        .eq('is_manual', false);
    if (linkedErr) throw linkedErr;
    const linkedIds = new Set<string>((linked ?? []).map((a: { id: string }) => a.id));

    type Row = { id: string; amount: number | null; currency_code: string | null; bank_account_id: string | null; external_id: string | null };
    const rows: Row[] = [];
    // Keyset pages until one comes back empty: correct under any server cap,
    // and a row deleted mid-read can't shift the next page past another.
    for (let after: string | null = null; ;) {
        let page = supabase
            .from('transactions')
            .select('id, amount, currency_code, bank_account_id, external_id')
            .eq('user_id', userId);
        if (after) page = page.gt('id', after);
        const { data, error } = await page.order('id').limit(TXN_PAGE);
        if (error) throw error;
        if (!data || data.length === 0) break;
        rows.push(...(data as Row[]));
        after = (data[data.length - 1] as Row).id;
    }
    return rows.filter((t) => isWalletCurrencyTxn(t, walletCode, linkedIds));
}

interface CurrencyContextType {
    currencyCode: CurrencyCode;
    currencySymbol: string;
    setCurrency: (code: CurrencyCode, opts?: { regionCode?: string; region?: string }) => Promise<void>;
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
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) {
                setLoading(false);
                return;
            }

            const { data: profile } = await supabase
                .from('profiles')
                .select('currency_code, currency_symbol')
                .eq('id', user.id)
                .single();

            // Transaction inserts stamp this (lib/walletCurrency.ts).
            rememberWalletCurrency(user.id, profile?.currency_code);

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
    const setCurrency = useCallback(async (code: CurrencyCode, opts?: { regionCode?: string; region?: string }) => {
        const newSymbol = SUPPORTED_CURRENCIES[code].symbol;

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) return;

            // Read the *current* (old) currency before we change anything. This
            // is the source of truth for the conversion offer — must run BEFORE
            // any write that touches profiles.currency_code.
            const { data: profile } = await supabase
                .from('profiles')
                .select('currency_code, manual_wallet_balance, monthly_income, income_amount, hourly_rate, monthly_budget, budget_limits')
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
                    const previewFrom = `${formatMoneyHelper(walletBalance, oldCode)} ${oldCode}`;
                    const previewTo = `${formatMoneyHelper(walletBalance * rate, code)} ${code}`;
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
                                'Some balances could not be converted, so your currency was left unchanged. Please try again from Profile → Region.',
                            );
                            // Do NOT commit the currency switch when conversion failed.
                            // Falling through would write profiles.currency_code = new
                            // while some tables stayed in the old currency — the app
                            // would then render un-converted amounts as the new currency,
                            // and because the retry gate reads oldCode from
                            // currency_code, re-selecting the same currency would no
                            // longer re-offer conversion. Returning keeps oldCode intact
                            // so the retry the alert promises actually works.
                            return;
                        }
                    }
                }
                // Declined (or no rate to offer): transactions keep their
                // amounts AND their currency_code, like goals and the runway
                // keep their own currency. The tag keeps saying what the
                // amount is in; new rows are stamped with the new currency.
            }

            // Optimistic local update
            setCurrencyCodeState(code);
            setCurrencySymbol(newSymbol);

            // Each supported currency maps to a unique tax jurisdiction, so we also
            // persist region_code here. This is what makes the tax card follow the
            // user's region/currency selection (and hide when the region has no tax
            // model) — see hooks/useRegionTax.ts + components/RegionTaxCard.tsx.
            // region_code defaults to the one implied by the currency, but the
            // caller (e.g. the Country picker) can override it with a country-specific
            // code — and pass the display `region` — so everything persists in ONE
            // write instead of separate region / region_code round-trips.
            const newRegionCode = opts?.regionCode ?? regionCodeForCurrency(code);
            const profilePatch: Record<string, any> = {
                currency_code: code,
                currency_symbol: newSymbol,
                region_code: newRegionCode,
                region_source: 'user_selected',
                region_updated_at: new Date().toISOString(),
            };
            if (opts?.region != null) profilePatch.region = opts.region;
            const { error } = await supabase
                .from('profiles')
                .update(profilePatch)
                .eq('id', user.id);

            if (error) {
                console.error('Error updating currency in Supabase:', error);
            } else {
                rememberWalletCurrency(user.id, code);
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
     * Updates fan out in parallel within each table and the tables themselves run
     * concurrently. Every per-row update checks its {error} result and throws on
     * failure, so a partial conversion rejects up to setCurrency's catch and shows
     * the "Conversion incomplete" alert instead of silently leaving mixed
     * currencies (supabase-js returns DB errors as values, not exceptions).
     *
     * What's intentionally NOT converted:
     *  - Linked bank_accounts (is_manual=false): re-synced from the provider in their own currency.
     *    Their transactions likewise, and any transaction tagged with a third currency
     *    (see isWalletCurrencyTxn in lib/walletCurrency.ts).
     *  - Shared goals (goals.currency_code != oldCode): they carry their own snapshot currency.
     *  - Split bills: each bill has its own per-bill `currency` field, settlement is currency-aware.
     *  - goal_contributions / goal_withdrawals: exchange_rate is frozen at the time of the transfer.
     *  - Finished (completed/abandoned) runways: historic records that render in their own
     *    frozen `currency`, like contributions. Only the ACTIVE runway converts below.
     */
    async function convertAllBalances(
        userId: string,
        oldCode: CurrencyCode,
        newCode: CurrencyCode,
        rate: number,
        profile: { manual_wallet_balance?: number | null; monthly_income?: number | null; income_amount?: number | null; hourly_rate?: number | null; monthly_budget?: number | null; budget_limits?: any } | null,
    ): Promise<void> {
        // ── profiles ────────────────────────────────────────────────────────
        const walletBalance = Number(profile?.manual_wallet_balance ?? 0);
        const profileUpdate: Record<string, any> = {};
        if (walletBalance) {
            profileUpdate.manual_wallet_balance = roundTo(walletBalance * rate, newCode);
            profileUpdate.wallet_balance = profileUpdate.manual_wallet_balance;
        }
        if (profile?.monthly_income) {
            profileUpdate.monthly_income = roundTo(Number(profile.monthly_income) * rate, newCode);
        }
        // income_amount is the RAW per-paycheck figure the user typed (weekly /
        // biweekly users store e.g. 500/wk here while monthly_income holds the
        // normalized monthly). It must convert in lockstep with monthly_income:
        // the Settings income input renders it, the next income save re-derives
        // monthly_income from it, and paydayTrigger credits paychecks from it.
        if (profile?.income_amount) {
            profileUpdate.income_amount = roundTo(Number(profile.income_amount) * rate, newCode);
        }
        // Hourly rate is currency-denominated. Average and confirmed hours are
        // quantities, so they intentionally remain unchanged.
        if (profile?.hourly_rate) {
            profileUpdate.hourly_rate = roundTo(Number(profile.hourly_rate) * rate, newCode);
        }
        if (profile?.monthly_budget) {
            profileUpdate.monthly_budget = roundTo(Number(profile.monthly_budget) * rate, newCode);
        }
        if (profile?.budget_limits) {
            const bl = JSON.parse(JSON.stringify(profile.budget_limits));
            for (const bucket of ['needs', 'wants', 'savings'] as const) {
                if (bl[bucket]) {
                    bl[bucket].amount = roundTo(Number(bl[bucket].amount || 0) * rate, newCode);
                    if (Array.isArray(bl[bucket].breakdown)) {
                        for (const item of bl[bucket].breakdown) {
                            item.amount = roundTo(Number(item.amount || 0) * rate, newCode);
                        }
                    }
                }
            }
            profileUpdate.budget_limits = bl;
        }
        if (Object.keys(profileUpdate).length > 0) {
            const { error } = await supabase.from('profiles').update(profileUpdate).eq('id', userId);
            if (error) throw error;
        }

        // Helper to fan out updates for a simple `id + numeric column` table.
        // `skipCurrencyTagged` excludes rows that carry their own currency_code
        // (store-billed rows like Stash Pro — their price is fixed by the App
        // Store storefront, so converting them would corrupt the real amount).
        const convertSimple = async (
            table: string,
            column: string,
            extraEq?: { col: string; val: any },
            skipCurrencyTagged = false,
        ) => {
            let q = supabase.from(table).select(`id, ${column}`).eq('user_id', userId);
            if (extraEq) q = q.eq(extraEq.col, extraEq.val);
            if (skipCurrencyTagged) q = q.is('currency_code', null);
            const { data, error: selErr } = await q;
            if (selErr) throw selErr; // surface a failed read (recurring_payments' absent-table codes are caught by its .catch)
            if (!data || data.length === 0) return;
            await Promise.all(
                data.map(async (row: any) => {
                    const raw = Number(row[column]);
                    if (!Number.isFinite(raw)) return;
                    const { error } = await supabase
                        .from(table)
                        .update({ [column]: roundTo(raw * rate, newCode) })
                        .eq('id', row.id);
                    if (error) throw error;
                }),
            );
        };

        // Every money-bearing table below is independent, so convert them ALL
        // CONCURRENTLY instead of one-after-another — the previous sequential
        // awaits (pots → goals → budgets → obligations → subs → recurring →
        // transactions → bank accounts) were the main reason a currency change
        // felt slow. Per-row update math is unchanged; partial-failure semantics
        // are the same (a single failure still surfaces "conversion incomplete").

        // goals — only convert goals whose currency_code matches oldCode (shared
        // goals in another currency carry their own snapshot). Legacy goals with
        // null/empty currency_code tracked the profile currency.
        const convertGoals = async () => {
            const { data: goals, error: selErr } = await supabase
                .from('goals')
                .select('id, target_amount, current_amount, currency_code')
                .eq('user_id', userId);
            if (selErr) throw selErr;
            if (!goals || goals.length === 0) return;
            await Promise.all(
                goals
                    .filter((g: any) => {
                        const gc = String(g.currency_code || '').trim().toUpperCase();
                        return !gc || gc === oldCode;
                    })
                    .map(async (g: any) => {
                        const { error } = await supabase
                            .from('goals')
                            .update({
                                target_amount: roundTo(Number(g.target_amount || 0) * rate, newCode),
                                current_amount: roundTo(Number(g.current_amount || 0) * rate, newCode),
                                currency_code: newCode,
                            })
                            .eq('id', g.id);
                        if (error) throw error;
                    }),
            );
        };

        // transactions — historic txns re-denominated so dashboard totals
        // (spending, cashflow) stay consistent with the new currency. Only rows
        // whose amount IS in oldCode convert, and each one's currency_code moves
        // in the same write: linked-account rows keep the provider's currency
        // (like the accounts below), and a retry after a partial failure skips
        // rows already re-tagged instead of converting them twice.
        const convertTransactions = async () => {
            const txs = await loadWalletCurrencyTransactions(userId, oldCode);
            await Promise.all(
                txs.map(async (t) => {
                    const { error } = await supabase
                        .from('transactions')
                        .update({
                            amount: roundTo(Number(t.amount || 0) * rate, newCode),
                            currency_code: newCode,
                        })
                        .eq('id', t.id);
                    if (error) throw error;
                }),
            );
        };

        // manual bank_accounts (cards + manual current accounts). Linked accounts
        // (is_manual=false) are skipped — the provider re-syncs their own balances.
        const convertManualAccounts = async () => {
            const { data: accts, error: selErr } = await supabase
                .from('bank_accounts')
                .select('id, balance_minor, available_balance_minor, overdraft_minor, currency')
                .eq('user_id', userId)
                .eq('is_manual', true);
            if (selErr) throw selErr;
            if (!accts || accts.length === 0) return;
            await Promise.all(
                accts.map(async (a: any) => {
                    const update: Record<string, any> = {};
                    if (a.balance_minor != null) update.balance_minor = roundMinor(Number(a.balance_minor) * rate);
                    if (a.available_balance_minor != null) update.available_balance_minor = roundMinor(Number(a.available_balance_minor) * rate);
                    if (a.overdraft_minor != null) update.overdraft_minor = roundMinor(Number(a.overdraft_minor) * rate);
                    // Keep the account's tracked currency consistent with its now-converted balance.
                    update.currency = newCode;
                    const { error } = await supabase.from('bank_accounts').update(update).eq('id', a.id);
                    if (error) throw error;
                }),
            );
        };

        // The ACTIVE runway. A runway is single-currency by design (see
        // CreateRunwayInput in lib/runwayStore.ts) and its spend is derived from
        // `transactions`, which convertTransactions() re-denominates above — so
        // leaving the runway alone left a GBP starting_amount being drawn down by
        // NGN spend, and the widget rendered £ forever off its frozen `currency`.
        // Finished runways are deliberately untouched: they are historic records,
        // like goal_contributions.
        const convertActiveRunway = async () => {
            const { data: runways, error: selErr } = await supabase
                .from('runways')
                .select('id, starting_amount, currency, topups')
                .eq('user_id', userId)
                .eq('status', 'active');
            if (selErr) throw selErr;
            if (!runways || runways.length === 0) return;
            await Promise.all(
                runways
                    // Guard against a runway already tracking another currency, the
                    // same way convertGoals skips foreign-currency shared goals.
                    .filter((r: any) => {
                        const rc = String(r.currency || '').trim().toUpperCase();
                        return !rc || rc === oldCode;
                    })
                    .map(async (r: any) => {
                        const topups = Array.isArray(r.topups)
                            ? r.topups.map((t: any) => ({
                                ...t,
                                amount: roundTo(Number(t?.amount || 0) * rate, newCode),
                            }))
                            : [];
                        const { error } = await supabase
                            .from('runways')
                            .update({
                                starting_amount: roundTo(Number(r.starting_amount || 0) * rate, newCode),
                                topups,
                                currency: newCode,
                            })
                            .eq('id', r.id);
                        if (error) throw error;
                    }),
            );
        };

        await Promise.all([
            convertSimple('pots', 'amount_locked'),
            convertGoals(),
            convertSimple('category_budgets', 'monthly_limit'),
            convertSimple('obligations', 'total_amount'),
            convertSimple('subscriptions', 'amount', undefined, true),
            // recurring_payments may not exist on older deployments — tolerate ONLY
            // a truly-absent table (Postgres 42P01 / PostgREST PGRST205). A genuine
            // per-row update failure must still propagate to the "Conversion
            // incomplete" alert rather than being silently swallowed.
            convertSimple('recurring_payments', 'amount', undefined, true).catch((err: any) => {
                if (err?.code !== '42P01' && err?.code !== 'PGRST205') throw err;
            }),
            convertTransactions(),
            convertManualAccounts(),
            // `runways` is user-applied too (migration 20260728140000), so tolerate a
            // truly-absent table exactly as recurring_payments does — nothing else.
            convertActiveRunway().catch((err: any) => {
                if (err?.code !== '42P01' && err?.code !== 'PGRST205') throw err;
            }),
        ]);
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
