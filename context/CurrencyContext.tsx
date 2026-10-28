
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { CurrencyCode, SUPPORTED_CURRENCIES, currencyFractionDigits, formatMoney as formatMoneyHelper, regionCodeForCurrency } from '../constants/Currencies';
import { getExchangeRate } from '../lib/exchangeRates';
import { clearPendingCurrencySwitch, readPendingCurrencySwitch, writePendingCurrencySwitch, type PendingCurrencySwitch } from '../lib/pendingCurrencySwitch';
import { subscribeToProfileChanges } from '../lib/profileEvents';
import { resolveRegion } from '../lib/regionService';
import { supabase } from '../lib/supabase';
import { isWalletCurrencyTxn, rememberWalletCurrency } from '../lib/walletCurrency';
import { convertSavedWeekTotals } from '../lib/weekAllowanceRecord';

/** Shown with no account, and for an account whose profile has no usable currency. */
const DEFAULT_CURRENCY: CurrencyCode = 'GBP';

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

/** The re-send in flight, if any. setCurrency waits for it before reading the profile. */
let finishing: Promise<void> | null = null;

/** Re-send the currency write a converted switch left behind; forget it once it lands. */
function finishPendingSwitch(userId: string, pending: PendingCurrencySwitch): Promise<void> {
    if (finishing) return finishing;
    finishing = (async () => {
        try {
            const { error } = await supabase.from('profiles').update(pending.patch).eq('id', userId);
            // Only this record: a newer switch may have written its own meanwhile.
            if (!error) await clearPendingCurrencySwitch(userId, pending);
        } catch {
            // Sent again on the next read.
        } finally {
            finishing = null;
        }
    })();
    return finishing;
}

interface CurrencyContextType {
    currencyCode: CurrencyCode;
    currencySymbol: string;
    /** Resolves true when the new currency should stay on screen, false when nothing changed. */
    setCurrency: (code: CurrencyCode, opts?: { regionCode?: string; region?: string }) => Promise<boolean>;
    refreshCurrency: () => Promise<void>;
    formatMoney: (amount: number) => string;
    loading: boolean;
    /** Increments each time a balance conversion occurs — use to trigger dashboard refresh */
    conversionVersion: number;
}

const CurrencyContext = createContext<CurrencyContextType>({
    currencyCode: 'GBP',
    currencySymbol: '£',
    setCurrency: async () => false,
    refreshCurrency: async () => { },
    formatMoney: () => '',
    loading: true,
    conversionVersion: 0,
});

export const useCurrency = () => useContext(CurrencyContext);

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [currencyCode, setCurrencyCodeState] = useState<CurrencyCode>(DEFAULT_CURRENCY);
    const [currencySymbol, setCurrencySymbol] = useState<string>(SUPPORTED_CURRENCIES[DEFAULT_CURRENCY].symbol);
    const [loading, setLoading] = useState(true);
    const [conversionVersion, setConversionVersion] = useState(0);
    // Bumped by every read, by sign-out and by a currency switch. Only the
    // newest read may show its answer, so a slow one can't bring back an older
    // currency, a signed-out account's, or undo the user's own switch.
    const readSeq = useRef(0);
    // The account whose currency is on screen; null until a read lands.
    const shownFor = useRef<string | null>(null);
    // What's on screen, for setCurrency to put back when a switch doesn't save.
    const shownCode = useRef<CurrencyCode>(DEFAULT_CURRENCY);
    useEffect(() => { shownCode.current = currencyCode; }, [currencyCode]);

    const fetchCurrency = React.useCallback(async () => {
        const seq = ++readSeq.current;
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) return;

            const { data: profile, error } = await supabase
                .from('profiles')
                .select('currency_code, currency_symbol')
                .eq('id', user.id)
                .single();
            // A failed read keeps what's shown.
            if (error) return;

            // A conversion that finished without its currency write means the
            // balances are in `to` while the profile still says `from`: show
            // `to`, and send the write again. Anything else ends the record.
            let saved = profile?.currency_code as string | null | undefined;
            const pending = await readPendingCurrencySwitch(user.id);
            // Before acting on the record: a superseded read must not re-send
            // an old write or drop a newer record.
            if (seq !== readSeq.current) return;
            if (pending && pending.from === saved) {
                saved = pending.to;
                void finishPendingSwitch(user.id, pending);
            } else if (pending) {
                void clearPendingCurrencySwitch(user.id, pending);
            }

            // Transaction inserts stamp this (lib/walletCurrency.ts). After the
            // staleness check, so a superseded read can't overwrite it either.
            rememberWalletCurrency(user.id, saved);
            shownFor.current = user.id;

            // No usable currency means the default, never the last account's.
            const code = saved && SUPPORTED_CURRENCIES[saved as CurrencyCode]
                ? saved as CurrencyCode
                : DEFAULT_CURRENCY;
            setCurrencyCodeState(code);
            setCurrencySymbol(SUPPORTED_CURRENCIES[code].symbol);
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

    // This provider is mounted once, at the root, so it has to follow the
    // account itself: every new user signs in after launch, and a sign-out
    // then sign-in can be someone else. INITIAL_SESSION repeats what the mount
    // read covers. TOKEN_REFRESHED fires often, so it only reads when no read
    // has landed for this account yet (the launch read failed or ran offline).
    useEffect(() => {
        const showDefault = () => {
            readSeq.current += 1;
            shownFor.current = null;
            setCurrencyCodeState(DEFAULT_CURRENCY);
            setCurrencySymbol(SUPPORTED_CURRENCIES[DEFAULT_CURRENCY].symbol);
        };
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            const userId = session?.user?.id ?? null;
            if (event === 'SIGNED_OUT') {
                showDefault();
                return;
            }
            // Not awaited: supabase-js holds its auth lock while this callback
            // runs, and getSession() inside fetchCurrency waits for that lock.
            if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
                // Someone else signing in over a live session: never show them
                // the last account's currency, even if their read then fails.
                if (shownFor.current && shownFor.current !== userId) showDefault();
                void fetchCurrency();
            } else if (event === 'TOKEN_REFRESHED' && userId && shownFor.current !== userId) {
                void fetchCurrency();
            }
        });
        // The onboarding plan save writes currency_code after sign-in.
        const unsubscribeProfile = subscribeToProfileChanges(() => { void fetchCurrency(); });
        return () => {
            subscription.unsubscribe();
            unsubscribeProfile();
        };
    }, [fetchCurrency]);

    // Stable identity: reads only its `code` argument, module-level helpers, and
    // the (stable) state setters — never the currency state — so it never needs
    // to change. Keeping it stable lets the provider value memo below hold.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const setCurrency = useCallback(async (code: CurrencyCode, opts?: { regionCode?: string; region?: string }) => {
        const newSymbol = SUPPORTED_CURRENCIES[code].symbol;
        const shownBefore = shownCode.current;
        let converted = false;
        let saved = false;
        // Filled in once known, for recording a converted switch that didn't save.
        let userIdForPending: string | null = null;
        let dbCodeForPending: string | undefined;
        let patchForPending: Record<string, any> | null = null;

        // The new currency didn't reach the profile, and the user must hear
        // about it. Resolves as setCurrency does: true if it stays on screen.
        const reportNotSaved = async (savedCode: CurrencyCode | undefined): Promise<boolean> => {
            if (converted) {
                // Every balance is already in the new currency, so it stays on
                // screen and new rows are stamped with it. The device remembers
                // the write still owed: the next profile read sends it again,
                // and a re-choice never re-converts.
                if (userIdForPending && dbCodeForPending && patchForPending) {
                    rememberWalletCurrency(userIdForPending, code);
                    await writePendingCurrencySwitch(userIdForPending, { from: dbCodeForPending, to: code, patch: patchForPending });
                }
                Alert.alert(
                    'Currency not saved',
                    "Your balances were converted, but the new currency didn't save. Stash will finish saving it next time it opens.",
                );
                return true;
            }
            // Nothing was converted: show what the profile holds.
            const back = savedCode && SUPPORTED_CURRENCIES[savedCode] ? savedCode : shownBefore;
            readSeq.current += 1;
            setCurrencyCodeState(back);
            setCurrencySymbol(SUPPORTED_CURRENCIES[back].symbol);
            // A failed response doesn't prove the write failed: ask the profile.
            void fetchCurrency();
            Alert.alert(
                'Currency not changed',
                "We couldn't save your new currency, so nothing changed. Check your connection and try again.",
            );
            return false;
        };

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) return false;

            // A re-send of an earlier switch's write must land (or fail) before
            // this reads what the profile holds.
            if (finishing) await finishing;

            // Read the *current* (old) currency before we change anything. This
            // is the source of truth for the conversion offer — must run BEFORE
            // any write that touches profiles.currency_code.
            const { data: profile, error: readError } = await supabase
                .from('profiles')
                .select('currency_code, manual_wallet_balance, monthly_income, income_amount, hourly_rate, monthly_budget, budget_limits')
                .eq('id', user.id)
                .single();
            // Without the current currency there is no telling whether the
            // balances need converting, and writing blind would relabel them.
            if (readError || !profile) {
                Alert.alert(
                    'Currency not changed',
                    "We couldn't save your new currency, so nothing changed. Check your connection and try again.",
                );
                return false;
            }

            // What the balances are in. Usually the profile's currency; after a
            // converted switch whose write never landed, the currency they were
            // converted to (lib/pendingCurrencySwitch.ts). Converting from the
            // profile's code then would convert everything a second time.
            const pending = await readPendingCurrencySwitch(user.id);
            const oldCode = (pending && pending.from === profile?.currency_code
                ? pending.to
                : profile?.currency_code) as CurrencyCode | undefined;

            // If currency actually changed, offer to convert every money-bearing
            // record across the account. The previous implementation gated this
            // on `manual_wallet_balance > 0`, which silently skipped anyone whose
            // money was in pots / goals / bank cards / transactions.
            if (oldCode && oldCode !== code) {
                // Time-box the FX lookup so a slow / offline network can't strand
                // the Save button. Without a rate there is nothing honest to
                // offer: switching anyway would relabel every balance (£1,000
                // becoming ₦1,000), so the switch waits for a rate.
                let rateTimer: ReturnType<typeof setTimeout> | undefined;
                const rate = await Promise.race<number | null>([
                    getExchangeRate(oldCode, code),
                    new Promise<null>((r) => { rateTimer = setTimeout(() => r(null), 8000); }),
                ]).finally(() => clearTimeout(rateTimer));
                if (!rate) {
                    Alert.alert(
                        "Couldn't get today's rate",
                        'We need the exchange rate to switch your currency, so nothing changed. Please try again in a minute.',
                    );
                    return false;
                }
                if (rate !== 1) {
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
                            converted = true;
                            // Last week's saved allowance moves with the transactions it is
                            // compared against on Monday (lib/weekAllowanceRecord.ts). Never throws.
                            await convertSavedWeekTotals(user.id, oldCode, code, rate);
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
                            return false;
                        }
                    }
                }
                // Declined: transactions keep their
                // amounts AND their currency_code, like goals and the runway
                // keep their own currency. The tag keeps saying what the
                // amount is in; new rows are stamped with the new currency.
            }

            // Optimistic local update. A read already in flight started before
            // this switch, so it must not overwrite it.
            readSeq.current += 1;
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
            // Setting the same values twice is harmless, so one retry before
            // telling the user; it also covers a write that landed but whose
            // response was lost.
            userIdForPending = user.id;
            dbCodeForPending = profile?.currency_code ?? undefined;
            patchForPending = profilePatch;
            const writeCurrency = () => supabase.from('profiles').update(profilePatch).eq('id', user.id);
            let { error } = await writeCurrency();
            if (error) ({ error } = await writeCurrency());
            if (error) {
                console.error('Error updating currency in Supabase:', error);
                return await reportNotSaved(oldCode);
            }
            saved = true;
            void clearPendingCurrencySwitch(user.id);
            // A read that began before the write landed may still hold the old value.
            readSeq.current += 1;
            shownFor.current = user.id;
            rememberWalletCurrency(user.id, code);

            // Re-resolve the region so RegionProvider → useUserRegion → useRegionTax
            // recompute and the tax card switches to the new region (or unmounts if
            // the region has no tax data). Best-effort; never block currency change.
            resolveRegion().catch(() => { /* region refresh is best-effort */ });
            return true;
        } catch (error) {
            console.error('Error setting currency:', error);
            return saved ? true : await reportNotSaved(undefined);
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
