// app/connected-accounts.tsx
//
// Connected Accounts settings screen. Lists active TrueLayer (and future
// provider) connections, lets users add a new bank, manually re-sync, or
// disconnect.

import { Stack, useRouter, type Href } from 'expo-router';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import {
    AlertCircle,
    ArrowLeft,
    Building2,
    CreditCard,
    Info,
    Link as LinkIcon,
    Loader,
    RefreshCw,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, RefreshControl, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { BankNameSheet } from '../components/BankNameSheet';
import { MainAccountCard } from '../components/MainAccountCard';
import { MainAccountDuplicateNotice } from '../components/MainAccountDuplicateNotice';
import { DeleteButton } from '../components/ui/ActionButtons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORY_COLORS, CATEGORY_EMOJIS } from '../constants/Categories';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { useBankConnections } from '../hooks/useBankConnections';
import {
    bucketByCurrency,
    formatMultiCurrencyTotal,
    hasMixedCurrencies,
    useExchangeRates,
} from '../lib/currencyAggregation';
import {
    BankAccount,
    BankConnection,
    BankConnectError,
    connectTrueLayer,
    creditUtilization,
    disconnectBankConnection,
    formatBalance,
    humanizeAccountType,
    isCreditCard,
    isDebitCard,
    syncBankConnections,
} from '../lib/banking/trueLayer';
import { syncEnableBanking } from '../lib/banking/enableBanking';
import { connectFinexer, disconnectFinexer, syncFinexer } from '../lib/banking/finexer';
import { supabase } from '../lib/supabase';
import { confirmAction } from '../lib/webConfirm';
import { isBankLinkingEnabled, isEnableBankingEnabled, isFinexerEnabled, isOpenBankingEnabled, isPlaidEnabled } from '../lib/featureFlags';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { openGlobalPaywall } from '../context/ProStatusContext';

const CARD_SURFACE = '#23303F';

// Countries TrueLayer can filter providers for once `bankLinking` flips on —
// mirrors the COUNTRY_PROVIDER_FILTERS table in
// supabase/functions/_shared/trueLayerClient.ts. Keep these two lists in
// sync; this one is presentation-only (label + ISO code), the server owns
// the actual provider-token mapping.
const CONNECT_COUNTRIES: readonly { code: string; label: string }[] = [
    { code: 'GB', label: 'UK' },
    { code: 'IE', label: 'Ireland' },
    { code: 'FR', label: 'France' },
    { code: 'DE', label: 'Germany' },
    { code: 'ES', label: 'Spain' },
    { code: 'IT', label: 'Italy' },
    { code: 'NL', label: 'Netherlands' },
    { code: 'PT', label: 'Portugal' },
    { code: 'PL', label: 'Poland' },
    { code: 'BE', label: 'Belgium' },
    { code: 'AT', label: 'Austria' },
    { code: 'FI', label: 'Finland' },
    { code: 'LT', label: 'Lithuania' },
];

function utilBarColor(util: number): string {
    if (util < 0.3) return '#10B981';
    if (util < 0.7) return '#F59E0B';
    if (util < 0.9) return '#F97316';
    return '#EF4444';
}

function networkBadge(
    network: string | null | undefined,
): { label: string; color: string } | null {
    const n = (network ?? '').toLowerCase();
    if (n.includes('visa')) return { label: 'VISA', color: '#1A1F71' };
    if (n.includes('master') || n === 'mc') return { label: 'MC', color: '#EB001B' };
    if (n.includes('amex') || n.includes('american')) return { label: 'AMEX', color: '#2E77BC' };
    return null;
}

function daysFromTodayMidnight(iso: string): number {
    const due = new Date(iso);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return Math.round((due.getTime() - today.getTime()) / 86400000);
}

function dueTone(days: number): 'gray' | 'amber' | 'rose' {
    if (days < 0 || days <= 3) return 'rose';
    if (days <= 14) return 'amber';
    return 'gray';
}

function formatDuePhrase(iso: string | null | undefined): { dateLabel: string; relative: string; tone: 'gray' | 'amber' | 'rose' } | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const days = daysFromTodayMidnight(iso);
    const dateLabel = d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
    let relative: string;
    if (days < 0) {
        relative = `${Math.abs(days)}d overdue`;
    } else if (days === 0) {
        relative = 'today';
    } else {
        relative = `in ${days}d`;
    }
    return { dateLabel, relative, tone: dueTone(days) };
}

interface CardSpendRow {
    amount: number | string | null;
    merchant: string | null;
    category: string | null;
    bank_account_id: string;
    // Each transaction carries its own currency code. When summarising across
    // a user's cards we MUST bucket by this — otherwise £-50 and $-100 silently
    // sum to "150" in whatever currency the UI happens to display, which is
    // a bug that exists exactly when the user's portfolio is most interesting.
    currency_code: string | null;
}

interface SpendLeader {
    name: string;
    amountMinor: number;
}

interface CardsAtGlanceStats {
    totalSpendMinor: number;
    txCount: number;
    topCategory: SpendLeader | null;
    topMerchant: SpendLeader | null;
    // currency bucket → spend in minor units. Used to render multi-currency
    // totals honestly via `formatMultiCurrencyTotal` upstream.
    spendByCurrency: Map<string, number>;
    /** Bucketed top category — only the highest single-currency bucket leads. */
    topCategoryCurrency: string | null;
}

function amountToSpendMinor(amount: CardSpendRow['amount'], currency: string): number {
    const major = typeof amount === 'number' ? amount : Number(amount);
    if (!Number.isFinite(major)) return 0;
    return Math.round(Math.abs(major * currencyMinorUnitFactor(currency)));
}

function addSpend(bucket: Map<string, number>, key: string, amountMinor: number): void {
    bucket.set(key, (bucket.get(key) ?? 0) + amountMinor);
}

function topSpend(bucket: Map<string, number>): SpendLeader | null {
    let leader: SpendLeader | null = null;
    bucket.forEach((amountMinor, name) => {
        if (!leader || amountMinor > leader.amountMinor) {
            leader = { name, amountMinor };
        }
    });
    return leader;
}

function aggregateCardSpend(rows: CardSpendRow[], fallbackCurrency: string): CardsAtGlanceStats {
    // Per-currency keyed sub-buckets so categories and merchants stay
    // accurate even when the user spends across currencies. The chosen
    // top-category / top-merchant is then resolved against the currency
    // bucket with the largest total — that bucket is the one we anchor
    // the headline UI on.
    const byCategoryByCurrency = new Map<string, Map<string, number>>();
    const byMerchantByCurrency = new Map<string, Map<string, number>>();
    const spendByCurrency = new Map<string, number>();
    let totalSpendMinor = 0;

    rows.forEach(row => {
        const currency = (row.currency_code || fallbackCurrency || 'GBP').toUpperCase();
        const spendMinor = amountToSpendMinor(row.amount, currency);
        totalSpendMinor += spendMinor;
        spendByCurrency.set(currency, (spendByCurrency.get(currency) ?? 0) + spendMinor);

        if (!byCategoryByCurrency.has(currency)) byCategoryByCurrency.set(currency, new Map());
        if (!byMerchantByCurrency.has(currency)) byMerchantByCurrency.set(currency, new Map());
        addSpend(byCategoryByCurrency.get(currency)!, row.category?.trim() || 'Other', spendMinor);
        addSpend(byMerchantByCurrency.get(currency)!, row.merchant?.trim() || 'Unknown merchant', spendMinor);
    });

    // Anchor the top-category/merchant to the dominant currency bucket — the
    // largest single-currency slice. Users with a single currency see the
    // same behaviour as before; multi-currency users see honest totals.
    let topCategoryCurrency: string | null = null;
    let dominantSpend = 0;
    spendByCurrency.forEach((spend, code) => {
        if (spend > dominantSpend) {
            dominantSpend = spend;
            topCategoryCurrency = code;
        }
    });

    const dominantCategoryBucket = topCategoryCurrency
        ? byCategoryByCurrency.get(topCategoryCurrency) ?? null
        : null;
    const dominantMerchantBucket = topCategoryCurrency
        ? byMerchantByCurrency.get(topCategoryCurrency) ?? null
        : null;

    return {
        totalSpendMinor,
        txCount: rows.length,
        topCategory: dominantCategoryBucket ? topSpend(dominantCategoryBucket) : null,
        topMerchant: dominantMerchantBucket ? topSpend(dominantMerchantBucket) : null,
        spendByCurrency,
        topCategoryCurrency,
    };
}

function formatWholeCurrency(minor: number, currency: string): string {
    const code = currency || 'GBP';
    return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: code,
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(minor / currencyMinorUnitFactor(code));
}

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#111111',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    emeraldDim: '#10B9811A',
    rose: '#EF4444',
    roseDim: '#EF44441A',
    amber: '#F59E0B',
};

export default function ConnectedAccountsScreen() {
    const router = useRouter();
    const { connections, accounts, accountsFailed, loading, refreshing, refresh } = useBankConnections();
    // A manual bank is only a container for the accounts typed in under it.
    // Clients can't delete it (bank_connections is read-only to them since
    // 20260827120000), so once its last account is removed it is hidden here
    // rather than left as an empty "0 accounts" card. Not when the accounts
    // failed to load: every manual bank would vanish and invite re-adding them.
    const visibleConnections = useMemo(
        () => accountsFailed ? connections
            : connections.filter(c => c.provider !== 'manual' || accounts.some(a => a.connection_id === c.id)),
        [connections, accounts, accountsFailed],
    );
    const [connecting, setConnecting] = useState(false);
    const [finexerConnecting, setFinexerConnecting] = useState(false);
    const [syncingId, setSyncingId] = useState<string | null>(null);
    // Which country's providers to show in TrueLayer's hosted picker. GB
    // preselected since that's the only market live today; the chip row only
    // renders while isBankLinkingEnabled() is true (see ListFooterComponent).
    const [connectCountry, setConnectCountry] = useState<string>('GB');
    // Owned here, not in MainAccountCard: the sheet is a ScreenOverlay and has
    // to mount at the screen root, outside the FlatList.
    const [namingMain, setNamingMain] = useState(false);
    const [cardsAtGlance, setCardsAtGlance] = useState<CardsAtGlanceStats | null>(null);
    // User's primary currency — fetched once and used as the base for any
    // multi-currency aggregation on this screen. Defaults to GBP until the
    // profile row resolves (matches the rest of the app's GBP default).
    const [primaryCurrency, setPrimaryCurrency] = useState<string>('GBP');
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const { data: authData } = await supabase.auth.getUser();
            if (!authData.user) return;
            const { data } = await supabase
                .from('profiles')
                .select('currency_code')
                .eq('id', authData.user.id)
                .maybeSingle();
            if (cancelled) return;
            const code = (data?.currency_code as string | undefined)?.toUpperCase();
            if (code) setPrimaryCurrency(code);
        })();
        return () => { cancelled = true; };
    }, []);

    const cardAccounts = useMemo(() => accounts.filter(isCreditCard), [accounts]);
    const cardIdsKey = useMemo(() => cardAccounts.map(a => a.id).sort().join('|'), [cardAccounts]);
    // List of every currency present across the user's accounts — drives the
    // FX-rate fetch so multi-currency totals can render in primaryCurrency.
    const allCurrencyCodes = useMemo(
        () => [...new Set(accounts.map(a => (a.currency || 'GBP').toUpperCase()))],
        [accounts],
    );
    const { rates: fxRates } = useExchangeRates(allCurrencyCodes, primaryCurrency);

    useEffect(() => {
        const cardIds = cardIdsKey ? cardIdsKey.split('|') : [];
        if (cardIds.length === 0) {
            setCardsAtGlance(null);
            return;
        }

        let cancelled = false;
        const from = new Date();
        from.setDate(from.getDate() - 30);

        async function loadCardsAtGlance() {
            const { data, error } = await supabase
                .from('transactions')
                .select('amount, merchant, category, bank_account_id, currency_code')
                .in('bank_account_id', cardIds)
                .lt('amount', 0)
                .gte('created_at', from.toISOString())
                .returns<CardSpendRow[]>();

            if (cancelled) return;
            if (error) {
                console.error('[connected-accounts] cards at a glance failed', error);
                setCardsAtGlance(null);
                return;
            }

            setCardsAtGlance(aggregateCardSpend(data ?? [], primaryCurrency));
        }

        void loadCardsAtGlance();

        return () => {
            cancelled = true;
        };
        // `refreshing` is intentionally in the deps so pull-to-refresh on the
        // list also re-fetches the 30-day spend aggregate. Without this the
        // CardsAtGlance card stays frozen between card additions/removals,
        // confusing users who pulled-to-refresh expecting fresh totals.
        // `primaryCurrency` is in deps so a profile-currency change updates
        // the aggregator's fallback formatting.
    }, [cardIdsKey, refreshing, primaryCurrency]);

    const handleConnect = async () => {
        if (connecting) return;
        setConnecting(true);
        try {
            const result = await connectTrueLayer({ country: connectCountry });
            // After connect, kick off a sync to pull balances + transactions
            await syncBankConnections(result.connectionId).catch(err => {
                console.error('[connected-accounts] post-connect sync failed', err);
            });
            await refresh();
            // Drop the raw account count — Monzo-style providers report each
            // pot as a separate "account" which made copy like "linked with 4
            // accounts" read wrong when the user only has 1 main account + 3
            // pots. The detailed account/pot breakdown shows on the card below.
            Alert.alert(
                'Bank Connected',
                `${result.institutionName} successfully linked. Your balances and recent transactions are syncing now.\n\nWant Atlas to break down where your money's been going?`,
                [
                    { text: 'Not now', style: 'cancel' },
                    {
                        text: 'See spending audit',
                        style: 'default',
                        onPress: () => router.push('/(tabs)/audit' as Href),
                    },
                ],
            );
        } catch (err) {
            // Always log the raw error first so dev-tool inspection (Sentry,
            // device console) gets the full picture even if the Alert message
            // is truncated.
            console.error('[connected-accounts] connect failed', err);

            if (err instanceof BankConnectError) {
                if (err.code === 'cancelled') {
                    // Cancelled IS a quiet outcome (user backed out of the
                    // hosted page) but we now surface the diagnostic hint so
                    // a true config issue isn't silently masked as a cancel.
                    if (/TRUELAYER_REDIRECT_URI|whitelist/i.test(err.message)) {
                        Alert.alert('Connection Cancelled', err.message);
                    }
                } else if (err.code === 'pro_required') {
                    Alert.alert(
                        'Pro Required',
                        'Bank linking is a Pro feature. Upgrade to connect your accounts.',
                        [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Upgrade', onPress: () => {
                                if (!openGlobalPaywall('bank_linking')) {
                                    router.push('/upgrade');
                                }
                            } },
                        ],
                    );
                } else {
                    Alert.alert('Connection Failed', err.message);
                }
            } else {
                const msg = err instanceof Error ? err.message : String(err);
                Alert.alert(
                    'Connection Failed',
                    msg && msg.length < 400 ? msg : 'An unexpected error occurred.',
                );
            }
        } finally {
            setConnecting(false);
        }
    };

    // Finexer (beta) — unlike the EB/Plaid buttons, this runs the connect flow
    // inline instead of navigating to a dedicated route: Finexer hosts its own
    // bank picker inside the auth session, so there is nothing left for a
    // separate screen to do.
    const handleFinexerConnect = async () => {
        if (finexerConnecting) return;
        setFinexerConnecting(true);
        try {
            const res = await connectFinexer();
            await syncFinexer(res.connectionId).catch(() => {});
            await refresh();
            Alert.alert(
                'Bank Connected',
                `${res.institutionName} linked with ${res.accountCount} account${res.accountCount === 1 ? '' : 's'}.`,
            );
        } catch (err) {
            console.error('[connected-accounts] finexer connect failed', err);

            if (err instanceof BankConnectError) {
                if (err.code === 'cancelled') {
                    // Quiet outcome — the user backed out of the hosted page.
                } else if (err.code === 'pro_required') {
                    Alert.alert(
                        'Pro Required',
                        'Bank linking is a Pro feature. Upgrade to connect your accounts.',
                        [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Upgrade', onPress: () => {
                                if (!openGlobalPaywall('bank_linking')) {
                                    router.push('/upgrade');
                                }
                            } },
                        ],
                    );
                } else {
                    Alert.alert('Connection Failed', err.message);
                }
            } else {
                const msg = err instanceof Error ? err.message : String(err);
                Alert.alert(
                    'Connection Failed',
                    msg && msg.length < 400 ? msg : 'An unexpected error occurred.',
                );
            }
        } finally {
            setFinexerConnecting(false);
        }
    };

    const handleSync = async (connectionId: string) => {
        if (syncingId) return;
        setSyncingId(connectionId);
        try {
            // Dispatch by provider — each open-banking provider has its own
            // sync edge function (truelayer-sync vs enablebanking-sync).
            const provider = connections.find(c => c.id === connectionId)?.provider;
            const result = provider === 'enable_banking'
                ? await syncEnableBanking(connectionId)
                : provider === 'finexer'
                    ? await syncFinexer(connectionId)
                    : await syncBankConnections(connectionId);
            if (result.failed > 0) {
                const message = result.errors[0]?.message ?? 'Sync failed.';
                // Open Banking hidden (D10): a lapsed consent can't be renewed,
                // so never pass on the server's "please reconnect".
                Alert.alert(
                    'Sync Issue',
                    !isOpenBankingEnabled() && /consent expired/i.test(message)
                        ? 'Bank sync has ended. Your past transactions stay in Stash.'
                        : message,
                );
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Sync failed.';
            Alert.alert('Sync Failed', msg);
        } finally {
            setSyncingId(null);
            await refresh();
        }
    };

    const handleDisconnect = (conn: BankConnection) => {
        if (conn.provider === 'manual') {
            confirmAction(
                'Remove manual cards',
                'Remove this manual card tracker and its cards? This only deletes the manually entered card rows.',
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Remove',
                        style: 'destructive',
                        onPress: async () => {
                            // The card rows, as the dialog says, never the bank itself:
                            // clients can't delete bank_connections (always "permission
                            // denied" since 20260827120000), and a current or savings
                            // account under the same bank must stay.
                            const { error } = await supabase
                                .from('bank_accounts')
                                .delete()
                                .eq('connection_id', conn.id)
                                .in('account_type', ['CREDIT_CARD', 'DEBIT_CARD']);
                            if (error) {
                                Alert.alert('Remove failed', error.message);
                                return;
                            }
                            emitDashboardInvalidate('manual-cards-removed');
                            await refresh();
                        },
                    },
                ],
            );
            return;
        }

        if (conn.provider === 'enable_banking') {
            // Enable Banking stores no per-connection OAuth tokens, so there is
            // nothing to revoke via truelayer-disconnect (which would try to
            // decrypt the NULL ciphertext columns and fail). Deleting the row
            // (cascade removes bank_accounts) is the whole disconnect; the
            // consent itself lapses at consent_expires_at. A server-side
            // session-revoke can be added later if needed.
            confirmAction(
                'Disconnect Bank',
                `Disconnect ${conn.institution_name ?? 'this connection'}?\n\nYour past transactions stay in Stash, but new ones will stop syncing.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Disconnect',
                        style: 'destructive',
                        onPress: async () => {
                            const { error } = await supabase
                                .from('bank_connections')
                                .delete()
                                .eq('id', conn.id);
                            if (error) {
                                Alert.alert('Disconnect Failed', error.message);
                                return;
                            }
                            await refresh();
                        },
                    },
                ],
            );
            return;
        }

        confirmAction(
            'Disconnect Bank',
            `Disconnect ${conn.institution_name ?? 'this connection'}?\n\nYour past transactions stay in Stash, but new ones will stop syncing.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Disconnect',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            // Finexer revokes the consent at the provider; the
                            // generic path only marks our row revoked.
                            if (conn.provider === 'finexer') await disconnectFinexer(conn.id);
                            else await disconnectBankConnection(conn.id);
                            await refresh();
                        } catch (err) {
                            const msg = err instanceof Error ? err.message : 'Disconnect failed.';
                            Alert.alert('Disconnect Failed', msg);
                        }
                    },
                },
            ],
        );
    };

    const renderConnection = ({ item: conn }: { item: BankConnection }) => {
        const connAccounts = accounts.filter(a => a.connection_id === conn.id);
        const isManualConnection = conn.provider === 'manual';

        // Cash accounts: anything that is NOT a credit card AND NOT a debit
        // card. Debit cards are their own visual row even though their balance
        // is conceptually liquid — keeps the summary chips honest ("Cash X · N
        // accounts" stays a measure of bank-account cash, not card-tracked cash).
        const cashAccounts = connAccounts.filter(a => !isCreditCard(a) && !isDebitCard(a));
        const cardAccounts = connAccounts.filter(a => isCreditCard(a));
        const debitCardAccounts = connAccounts.filter(a => isDebitCard(a));
        // Monzo (and similar Open Banking providers) expose savings "pots" as
        // separate SAVINGS-type accounts. Splitting the count makes the
        // subtitle read "1 account · 3 pots" instead of the confusing
        // "4 accounts" — see M4 of the 2026-05-19 audit.
        const mainAccounts = cashAccounts.filter(a => a.account_type === 'TRANSACTION');
        const potAccounts = cashAccounts.filter(a => a.account_type === 'SAVINGS');
        const accountLabel = (() => {
            const main = mainAccounts.length;
            const pots = potAccounts.length;
            if (main === 0 && pots === 0) return `${cashAccounts.length} account${cashAccounts.length === 1 ? '' : 's'}`;
            if (pots === 0) return `${main} account${main === 1 ? '' : 's'}`;
            if (main === 0) return `${pots} pot${pots === 1 ? '' : 's'}`;
            return `${main} account${main === 1 ? '' : 's'} · ${pots} pot${pots === 1 ? '' : 's'}`;
        })();

        // Currency-aware aggregation. Bucket each balance by its account's
        // currency and either render the single-currency total cleanly or
        // surface a converted "≈" total when accounts span currencies (with
        // FX rates fetched once at screen load).
        const cashBuckets = bucketByCurrency(cashAccounts);
        const debtBuckets = bucketByCurrency(cardAccounts);
        const debitBuckets = bucketByCurrency(debitCardAccounts);
        const cashTotalLabel = formatMultiCurrencyTotal(cashBuckets, primaryCurrency, fxRates);
        const debtTotalLabel = formatMultiCurrencyTotal(debtBuckets, primaryCurrency, fxRates);
        const debitTotalLabel = formatMultiCurrencyTotal(debitBuckets, primaryCurrency, fxRates);
        const cashMixed = hasMixedCurrencies(cashBuckets);
        const debtMixed = hasMixedCurrencies(debtBuckets);
        const debitMixed = hasMixedCurrencies(debitBuckets);

        const isSyncing = syncingId === conn.id || conn.sync_in_progress;

        const consentExpiry = conn.consent_expires_at ? new Date(conn.consent_expires_at) : null;
        const consentExpiringSoon = consentExpiry &&
            (consentExpiry.getTime() - Date.now() < 7 * 86400 * 1000);
        // Open Banking hidden (PLAN Decision 3, D10): a grandfathered connection
        // keeps its list, sync and disconnect, but there is no reconnect any
        // more, so the consent notes say what happens instead of asking for one.
        const openBankingOn = isOpenBankingEnabled();
        const consentLapsed = !!consentExpiry && consentExpiry.getTime() <= Date.now();
        // The sync functions only sync a live consent, so once it has lapsed the
        // sync icon could only fail or do nothing: hide it.
        const syncEnded = !openBankingOn && (consentLapsed || conn.status === 'expired');

        return (
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    {conn.institution_logo_url ? (
                        <Image source={{ uri: conn.institution_logo_url }} style={styles.logo} />
                    ) : isManualConnection ? (
                        <View style={[styles.logo, styles.logoFallback]}>
                            <CreditCard size={20} color={COLORS.emerald} />
                        </View>
                    ) : (
                        <View style={[styles.logo, styles.logoFallback]}>
                            <Building2 size={20} color={COLORS.emerald} />
                        </View>
                    )}
                    <View style={{ flex: 1 }}>
                        <Text style={styles.bankName}>
                            {conn.institution_name || (isManualConnection ? 'Added accounts' : 'Connected bank')}
                        </Text>
                        <View style={styles.summaryChipRow}>
                            {cashAccounts.length > 0 ? (
                                <Text
                                    style={styles.cashChip}
                                    accessibilityLabel={cashMixed
                                        ? `Cash across currencies, approximate total ${cashTotalLabel} in ${primaryCurrency}, ${accountLabel}`
                                        : `Cash ${cashTotalLabel}, ${accountLabel}`}
                                >
                                    Cash {cashTotalLabel}
                                    {' · '}
                                    {accountLabel}
                                </Text>
                            ) : null}
                            {debitCardAccounts.length > 0 ? (
                                <Text
                                    style={styles.cashChip}
                                    accessibilityLabel={debitMixed
                                        ? `Debit cards across currencies, approximate total ${debitTotalLabel} in ${primaryCurrency}`
                                        : `Debit ${debitTotalLabel}`}
                                >
                                    Debit {debitTotalLabel}
                                    {' · '}
                                    {debitCardAccounts.length} card{debitCardAccounts.length === 1 ? '' : 's'}
                                </Text>
                            ) : null}
                            {cardAccounts.length > 0 ? (
                                <Text
                                    style={styles.debtChip}
                                    accessibilityLabel={debtMixed
                                        ? `Credit-card debt across currencies, approximate total ${debtTotalLabel} in ${primaryCurrency}`
                                        : `Debt ${debtTotalLabel}`}
                                >
                                    Debt {debtTotalLabel}
                                    {' · '}
                                    {cardAccounts.length} card{cardAccounts.length === 1 ? '' : 's'}
                                </Text>
                            ) : null}
                            {cashAccounts.length === 0 && cardAccounts.length === 0 && debitCardAccounts.length === 0 ? (
                                <Text style={styles.bankSub}>0 accounts</Text>
                            ) : null}
                        </View>
                    </View>
                    {isManualConnection || syncEnded ? null : isSyncing ? (
                        <ActivityIndicator color={COLORS.emerald} size="small" />
                    ) : (
                        <Pressable onPress={() => handleSync(conn.id)} hitSlop={10} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Sync bank connection">
                            <RefreshCw size={18} color={COLORS.textMuted} />
                        </Pressable>
                    )}
                </View>

                {!isManualConnection && conn.status === 'expired' && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.amber} />
                        <Text style={styles.warningText}>
                            {openBankingOn
                                ? 'Consent expired — reconnect to keep syncing.'
                                : 'Bank sync has ended. Your past transactions stay in Stash.'}
                        </Text>
                    </View>
                )}
                {!isManualConnection && conn.status === 'error' && conn.last_error && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.rose} />
                        <Text style={styles.warningText} numberOfLines={2}>
                            Last sync failed: {conn.last_error}
                        </Text>
                    </View>
                )}
                {!isManualConnection && consentExpiringSoon && conn.status === 'active' && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.amber} />
                        {openBankingOn ? (
                            <Text style={styles.warningText}>
                                Bank consent expires {consentExpiry!.toLocaleDateString('en-GB')}. Reconnect to renew.
                            </Text>
                        ) : consentLapsed ? (
                            <Text style={styles.warningText}>
                                Bank sync has ended. Your past transactions stay in Stash.
                            </Text>
                        ) : (
                            <Text style={styles.warningText} translate={false}>
                                {fillTokens(
                                    translateUiString('Bank sync ends {date}. Your past transactions stay in Stash.'),
                                    { '{date}': consentExpiry!.toLocaleDateString('en-GB') },
                                )}
                            </Text>
                        )}
                    </View>
                )}

                {connAccounts.map(a =>
                    isCreditCard(a) ? (
                        <CreditCardRow
                            key={a.id}
                            account={a}
                            onPress={() => router.push(`/credit-card/${a.id}` as Href)}
                        />
                    ) : isDebitCard(a) ? (
                        <DebitCardRow
                            key={a.id}
                            account={a}
                            onPress={() => router.push(`/debit-card/${a.id}` as Href)}
                        />
                    ) : (
                        <View key={a.id} style={styles.accountRow}>
                            <Pressable
                                style={{ flex: 1 }}
                                onPress={() => router.push(`/bank-account/${a.id}` as Href)}
                                accessibilityRole="button"
                                accessibilityLabel={`View ${a.account_name ?? 'account'}`}
                            >
                                <Text style={styles.accountName}>{a.account_name ?? 'Account'}</Text>
                                <Text style={styles.accountSub}>
                                    {humanizeAccountType(a.account_type)}
                                    {a.account_number_last4 ? ` · ••${a.account_number_last4}` : ''}
                                </Text>
                            </Pressable>
                            <Text style={styles.accountBalance}>
                                {formatBalance(a.balance_minor, a.currency)}
                            </Text>
                        </View>
                    ),
                )}

                {!isManualConnection || cardAccounts.length + debitCardAccounts.length > 0 ? (
                    <DeleteButton
                        onPress={() => handleDisconnect(conn)}
                        label={isManualConnection ? 'Remove manual cards' : 'Disconnect'}
                        style={styles.disconnectBtn}
                    />
                ) : null}

                {!isManualConnection && conn.last_synced_at && (
                    <Text style={styles.metaText}>
                        Last synced {timeAgo(new Date(conn.last_synced_at))}
                    </Text>
                )}
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack(HOME_ROUTE)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Your accounts</Text>
                <View style={{ width: 24 }} />
            </View>

            {cardAccounts.length > 0 && cardsAtGlance ? (
                <CardsAtGlance
                    cardCount={cardAccounts.length}
                    primaryCurrency={primaryCurrency}
                    fxRates={fxRates}
                    stats={cardsAtGlance}
                />
            ) : null}

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            ) : (
                <FlatList
                    data={visibleConnections}
                    keyExtractor={c => c.id}
                    renderItem={renderConnection}
                    contentContainerStyle={[
                        styles.listContent,
                        cardAccounts.length > 0 && cardsAtGlance ? styles.listContentAfterGlance : null,
                    ]}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={refresh}
                            tintColor={COLORS.emerald}
                        />
                    }
                    ListHeaderComponent={
                        <>
                        <MainAccountCard refreshing={refreshing} onRequestName={() => setNamingMain(true)} />
                        <MainAccountDuplicateNotice accounts={accounts} connections={connections} />
                        {visibleConnections.length > 0 ? <Text style={styles.sectionHeading}>Other accounts</Text> : null}
                        {connections.some(c => c.provider === 'truelayer' && c.status === 'active') ? (
                            <View style={styles.syncCadenceBanner}>
                                <Info size={14} color={COLORS.textMuted} />
                                <Text style={styles.syncCadenceText}>
                                    New transactions from your bank usually appear within 10–60 min. Open Banking refreshes on a polling cadence — pulling to refresh here doesn't force your bank to push fresh data.
                                </Text>
                            </View>
                        ) : null}
                        </>
                    }
                    ListFooterComponent={
                        <View style={styles.footerActions}>
                            <Text style={styles.sectionHeading}>Need a separate balance?</Text>
                            <Text style={styles.addAccountHint}>Add savings, a joint account or another bank here.</Text>
                            <Pressable
                                onPress={() => router.push('/manual-bank/new' as Href)}
                                style={styles.manualCardBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Add another account"
                            >
                                <Building2 size={18} color={COLORS.emerald} />
                                <Text style={styles.manualCardBtnText}>Add another account</Text>
                            </Pressable>

                            {isBankLinkingEnabled() ? (
                                <>
                                    <Text style={styles.countryLabel}>Bank's country</Text>
                                    <View style={styles.countryChipRow}>
                                        {CONNECT_COUNTRIES.map(({ code, label }) => (
                                            <Pressable
                                                key={code}
                                                onPress={() => setConnectCountry(code)}
                                                style={[styles.countryChip, connectCountry === code && styles.countryChipActive]}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Select ${label}`}
                                                accessibilityState={{ selected: connectCountry === code }}
                                            >
                                                <Text style={[styles.countryChipText, connectCountry === code && styles.countryChipTextActive]}>
                                                    {code}
                                                </Text>
                                            </Pressable>
                                        ))}
                                    </View>
                                    <Pressable
                                        onPress={handleConnect}
                                        disabled={connecting}
                                        style={[styles.connectBtn, connecting && { opacity: 0.6 }]}
                                    >
                                        {connecting ? (
                                            <Loader size={18} color={COLORS.bg} />
                                        ) : (
                                            <LinkIcon size={18} color={COLORS.bg} />
                                        )}
                                        <Text style={styles.connectBtnText}>
                                            {connecting ? 'Opening secure browser…' : 'Connect a bank'}
                                        </Text>
                                    </Pressable>
                                </>
                            ) : null}
                            {isEnableBankingEnabled() ? (
                                <Pressable
                                    onPress={() => router.push('/enablebanking-connect' as Href)}
                                    style={styles.manualCardBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel="Connect a bank via Enable Banking (beta)"
                                >
                                    <LinkIcon size={18} color={COLORS.emerald} />
                                    <Text style={styles.manualCardBtnText}>Connect a bank (Enable Banking · beta)</Text>
                                </Pressable>
                            ) : null}
                            {isFinexerEnabled() ? (
                                <Pressable
                                    onPress={handleFinexerConnect}
                                    disabled={finexerConnecting}
                                    style={[styles.manualCardBtn, finexerConnecting && { opacity: 0.6 }]}
                                    accessibilityRole="button"
                                    accessibilityLabel="Connect a bank via Finexer (beta)"
                                >
                                    <LinkIcon size={18} color={COLORS.emerald} />
                                    <Text style={styles.manualCardBtnText}>
                                        {finexerConnecting ? 'Opening secure browser…' : 'Connect a bank (Finexer · beta)'}
                                    </Text>
                                </Pressable>
                            ) : null}
                            {isPlaidEnabled() ? (
                                <Pressable
                                    onPress={() => router.push('/plaid-connect' as Href)}
                                    style={styles.manualCardBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel="Connect a bank via Plaid (beta)"
                                >
                                    <LinkIcon size={18} color={COLORS.emerald} />
                                    <Text style={styles.manualCardBtnText}>Connect a bank (Plaid · beta)</Text>
                                </Pressable>
                            ) : null}
                            {isBankLinkingEnabled() ? <View style={styles.securityFooter}>
                                <Text style={styles.securityFooterText}>
                                    Bank linking uses TrueLayer. We never see your bank password.
                                </Text>
                            </View> : null}
                        </View>
                    }
                />
            )}

            {/* The naming sheet is a ScreenOverlay (absolute against its PARENT),
                so it lives here at the screen root — never inside the FlatList or
                its ListHeaderComponent, where it would be boxed into the card. */}
            <BankNameSheet visible={namingMain} onClose={() => setNamingMain(false)} />
        </SafeAreaView>
    );
}

function CardsAtGlance(props: {
    cardCount: number;
    primaryCurrency: string;
    fxRates: Map<string, number> | null;
    stats: CardsAtGlanceStats;
}) {
    const { cardCount, primaryCurrency, fxRates, stats } = props;
    const topCategory = stats.topCategory;
    const topMerchant = stats.topMerchant;
    const categoryColor = topCategory ? CATEGORY_COLORS[topCategory.name] ?? COLORS.emerald : COLORS.emerald;
    const categoryEmoji = topCategory ? CATEGORY_EMOJIS[topCategory.name] ?? CATEGORY_EMOJIS.Other : CATEGORY_EMOJIS.Other;
    const mixed = stats.spendByCurrency.size > 1;
    // The headline total is "honest" — it goes through the multi-currency
    // formatter that either yields the single-currency total, an "≈" total
    // in primaryCurrency, or "Mixed (N)" when rates aren't available.
    const totalLabel = formatMultiCurrencyTotal(stats.spendByCurrency, primaryCurrency, fxRates);
    // The dominant-bucket currency is what we render category + merchant
    // totals in. If null (no spend at all) we fall back to primaryCurrency.
    const dominantCurrency = stats.topCategoryCurrency ?? primaryCurrency;

    return (
        <View style={styles.cardsGlance}>
            <View style={styles.cardsGlanceHeader}>
                <Text style={styles.cardsGlanceTitle}>CARDS AT A GLANCE</Text>
                <Text style={styles.cardsGlancePill}>30 days</Text>
            </View>

            {stats.totalSpendMinor === 0 ? (
                <Text style={styles.cardsGlanceEmpty}>No card spend yet in the last 30 days.</Text>
            ) : (
                <>
                    <Text style={styles.cardsGlanceSpend}>
                        {totalLabel} spent across {cardCount} card{cardCount === 1 ? '' : 's'}
                    </Text>
                    {mixed ? (
                        <Text style={styles.cardsGlanceHint}>
                            Spending spans {stats.spendByCurrency.size} currencies. Top category / merchant below are in {dominantCurrency}.
                        </Text>
                    ) : null}

                    <View style={styles.cardsGlanceBreakdown}>
                        {topCategory ? (
                            <View style={styles.cardsGlanceRow}>
                                <Text style={styles.cardsGlanceLabel}>Top category</Text>
                                <Text style={[styles.cardsGlanceValue, { color: categoryColor }]}>
                                    {categoryEmoji} {topCategory.name} {formatWholeCurrency(topCategory.amountMinor, dominantCurrency)}
                                </Text>
                            </View>
                        ) : null}
                        {topMerchant ? (
                            <View style={styles.cardsGlanceRow}>
                                <Text style={styles.cardsGlanceLabel}>Top merchant</Text>
                                <Text style={styles.cardsGlanceValue}>
                                    {topMerchant.name} {formatWholeCurrency(topMerchant.amountMinor, dominantCurrency)}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    <Text style={styles.cardsGlanceHint}>
                        Manage cards / scroll down
                        {stats.txCount > 0 ? ` · ${stats.txCount} transaction${stats.txCount === 1 ? '' : 's'}` : ''}
                    </Text>
                </>
            )}
        </View>
    );
}

function CreditCardRow(props: { account: BankAccount; onPress: () => void }) {
    const { account: a, onPress } = props;
    const util = creditUtilization(a);
    const pct = util != null ? Math.round(util * 100) : null;
    const brand = networkBadge(a.card_network);
    const displayName = a.card_name
        ? a.card_name.toUpperCase()
        : (a.account_name ?? 'Credit card');

    const dueInfo = formatDuePhrase(a.payment_due_date);
    let pillTone: 'gray' | 'amber' | 'rose' = 'gray';
    if (dueInfo) {
        pillTone = dueInfo.tone;
    }

    const pillBg =
        pillTone === 'rose' ? '#EF444433' : pillTone === 'amber' ? '#F59E0B33' : '#37415166';
    const pillTextColor =
        pillTone === 'rose' ? COLORS.rose : pillTone === 'amber' ? COLORS.amber : COLORS.textMuted;

    const stmtParts: string[] = [];
    stmtParts.push('Statement');
    if (a.last_statement_balance_minor != null) {
        stmtParts.push(formatBalance(a.last_statement_balance_minor, a.currency));
    }
    if (dueInfo) {
        stmtParts.push(`due ${dueInfo.dateLabel} (${dueInfo.relative})`);
    }
    const statementLabel = stmtParts.length > 1 ? stmtParts.join(' · ') : '';

    const showStatementPill = statementLabel !== '' || dueInfo != null;

    return (
        <Pressable onPress={onPress} style={styles.creditCardSurface}>
            <View style={styles.cardBrandRow}>
                {brand ? (
                    <View style={[styles.cardBrand, { backgroundColor: `${brand.color}22` }]}>
                        <Text style={[styles.cardBrandText, { color: brand.color }]}>{brand.label}</Text>
                    </View>
                ) : (
                    <View style={[styles.cardBrand, { backgroundColor: COLORS.border }]}>
                        <CreditCard size={16} color={COLORS.textMuted} />
                    </View>
                )}
                <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                        {displayName}
                    </Text>
                    <Text style={styles.cardLast4}>
                        {a.account_number_last4 ? `•••• ${a.account_number_last4}` : ''}
                    </Text>
                </View>
            </View>

            <View style={styles.cardKV}>
                <Text style={styles.cardLabel}>Balance</Text>
                <Text style={styles.cardValue}>{formatBalance(a.balance_minor, a.currency)}</Text>
            </View>

            <View style={styles.utilRow}>
                <View style={styles.utilBarTrack}>
                    <View
                        style={[
                            styles.utilBarFill,
                            util != null
                                ? {
                                    width: `${Math.min(100, util * 100)}%`,
                                    backgroundColor: utilBarColor(util),
                                }
                                : { width: 0 },
                        ]}
                    />
                </View>
                <Text style={styles.utilPctText}>{pct != null ? `${pct}%` : '—'}</Text>
            </View>

            <View style={styles.cardKV}>
                <Text style={styles.cardLabel}>Available</Text>
                <Text style={styles.cardValue}>
                    {a.available_credit_minor != null && a.credit_limit_minor != null
                        ? `${formatBalance(a.available_credit_minor, a.currency)} of ${formatBalance(
                            a.credit_limit_minor,
                            a.currency,
                        )}`
                        : a.credit_limit_minor != null
                            ? formatBalance(a.credit_limit_minor, a.currency)
                            : '—'}
                </Text>
            </View>

            {showStatementPill ? (
                <View style={[styles.statementPill, { backgroundColor: pillBg }]}>
                    <Text style={[styles.statementPillText, { color: pillTextColor }]} numberOfLines={2}>
                        {statementLabel ||
                            (dueInfo ? `Due ${dueInfo.dateLabel} (${dueInfo.relative})` : '')}
                    </Text>
                </View>
            ) : null}
        </Pressable>
    );
}

function DebitCardRow(props: { account: BankAccount; onPress: () => void }) {
    const { account: a, onPress } = props;
    const brand = networkBadge(a.card_network);
    const displayName = a.card_name
        ? a.card_name.toUpperCase()
        : (a.account_name ?? 'Debit card');

    return (
        <Pressable onPress={onPress} style={styles.creditCardSurface}>
            <View style={styles.cardBrandRow}>
                {brand ? (
                    <View style={[styles.cardBrand, { backgroundColor: `${brand.color}22` }]}>
                        <Text style={[styles.cardBrandText, { color: brand.color }]}>{brand.label}</Text>
                    </View>
                ) : (
                    <View style={[styles.cardBrand, { backgroundColor: COLORS.border }]}>
                        <CreditCard size={16} color={COLORS.textMuted} />
                    </View>
                )}
                <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                        {displayName}
                    </Text>
                    <Text style={styles.cardLast4}>
                        {a.account_number_last4 ? `•••• ${a.account_number_last4}` : 'DEBIT'}
                    </Text>
                </View>
            </View>

            <View style={styles.cardKV}>
                <Text style={styles.cardLabel}>Balance</Text>
                <Text style={styles.cardValue}>{formatBalance(a.balance_minor, a.currency)}</Text>
            </View>

            {a.available_balance_minor != null && a.available_balance_minor !== a.balance_minor ? (
                <View style={styles.cardKV}>
                    <Text style={styles.cardLabel}>Available</Text>
                    <Text style={styles.cardValue}>{formatBalance(a.available_balance_minor, a.currency)}</Text>
                </View>
            ) : null}
        </Pressable>
    );
}

function timeAgo(d: Date): string {
    const diff = Date.now() - d.getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return d.toLocaleDateString('en-GB');
}

const styles = StyleSheet.create({
    sectionHeading: { color: '#F9FAFB', fontSize: 16, fontFamily: 'Inter_600SemiBold', marginBottom: 8 },
    addAccountHint: { color: '#9CA3AF', fontSize: 13, lineHeight: 19, marginBottom: 6 },
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border,
    },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    listContent: { padding: 16, paddingBottom: 32 },
    listContentAfterGlance: { paddingTop: 0 },
    emptyState: { alignItems: 'center', paddingVertical: 64, gap: 12 },
    emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    emptyBody: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center', maxWidth: 280, lineHeight: 20 },
    card: {
        backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
    logo: { width: 36, height: 36, borderRadius: 8, backgroundColor: COLORS.surfaceAlt },
    logoFallback: { alignItems: 'center', justifyContent: 'center' },
    bankName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    bankSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    iconBtn: { padding: 4 },
    warning: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: COLORS.surfaceAlt, padding: 10, borderRadius: 8, marginBottom: 8,
    },
    warningText: { color: COLORS.textMuted, fontSize: 12, flex: 1 },
    accountRow: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border,
    },
    accountName: { color: COLORS.text, fontSize: 14 },
    accountSub: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
    accountBalance: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    disconnectBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        marginTop: 12, alignSelf: 'flex-start',
    },
    disconnectText: { color: COLORS.rose, fontSize: 12, fontWeight: '500' },
    metaText: { color: COLORS.textMuted, fontSize: 11, marginTop: 8 },
    connectBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: COLORS.emerald, padding: 16, borderRadius: 12, marginTop: 8,
    },
    connectBtnText: { color: COLORS.bg, fontSize: 15, fontWeight: '600' },
    countryLabel: {
        color: COLORS.textMuted, fontSize: 12, fontWeight: '600', marginTop: 4,
    },
    countryChipRow: {
        flexDirection: 'row', flexWrap: 'wrap', gap: 6,
    },
    countryChip: {
        paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14,
        backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border,
    },
    countryChipActive: {
        backgroundColor: COLORS.emerald, borderColor: COLORS.emerald,
    },
    countryChipText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '500' },
    countryChipTextActive: { color: COLORS.bg, fontWeight: '700' },
    connectBtnDisabled: {
        flexDirection: 'row', alignItems: 'flex-start', gap: 12,
        backgroundColor: '#1E293B', padding: 16, borderRadius: 12, marginTop: 8,
        borderWidth: 1, borderColor: '#334155',
    },
    connectBtnDisabledTitle: {
        color: COLORS.text, fontSize: 14, fontWeight: '600', marginBottom: 4,
    },
    connectBtnDisabledBody: {
        color: COLORS.textMuted, fontSize: 12, lineHeight: 16,
    },
    footerActions: {
        gap: 10,
    },
    manualCardBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: '#10B98166',
        backgroundColor: '#10B98114',
        padding: 16,
        borderRadius: 12,
    },
    manualCardBtnText: {
        color: COLORS.emerald,
        fontSize: 15,
        fontWeight: '600',
    },
    securityFooter: {
        marginTop: 12,
        paddingHorizontal: 8,
    },
    securityFooterText: {
        color: COLORS.textMuted,
        fontSize: 11,
        lineHeight: 16,
        textAlign: 'center',
    },
    syncCadenceBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: 'rgba(148, 163, 184, 0.08)',
        borderColor: 'rgba(148, 163, 184, 0.2)',
        borderWidth: 1,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 14,
    },
    syncCadenceText: {
        flex: 1,
        color: COLORS.textMuted,
        fontSize: 12,
        lineHeight: 17,
    },

    summaryChipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 2,
        alignItems: 'center',
    },
    cashChip: { color: COLORS.textMuted, fontSize: 12 },
    debtChip: { color: COLORS.rose, fontSize: 12 },

    cardsGlance: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 16,
        marginHorizontal: 16,
        marginTop: 16,
        marginBottom: 12,
    },
    cardsGlanceHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    cardsGlanceTitle: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
    },
    cardsGlancePill: {
        color: COLORS.textMuted,
        fontSize: 11,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: COLORS.border,
        overflow: 'hidden',
    },
    cardsGlanceSpend: {
        color: COLORS.text,
        fontSize: 24,
        fontWeight: '700',
        marginBottom: 18,
    },
    cardsGlanceEmpty: {
        color: COLORS.textMuted,
        fontSize: 14,
        lineHeight: 20,
    },
    cardsGlanceBreakdown: { gap: 8, marginBottom: 16 },
    cardsGlanceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    cardsGlanceLabel: { color: COLORS.textMuted, fontSize: 13 },
    cardsGlanceValue: {
        color: COLORS.text,
        fontSize: 13,
        fontWeight: '600',
        flexShrink: 1,
        textAlign: 'right',
    },
    cardsGlanceHint: { color: COLORS.textMuted, fontSize: 12 },

    creditCardSurface: {
        backgroundColor: CARD_SURFACE,
        borderRadius: 12,
        padding: 12,
        marginTop: 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    cardBrandRow: { flexDirection: 'row', alignItems: 'flex-start' },
    cardBrand: {
        minWidth: 44,
        height: 28,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    cardBrandText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
    cardTitle: { color: COLORS.text, fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
    cardLast4: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    cardKV: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
    },
    cardLabel: { color: COLORS.textMuted, fontSize: 12 },
    cardValue: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
    utilRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
    utilBarTrack: {
        flex: 1,
        height: 6,
        borderRadius: 3,
        backgroundColor: COLORS.border,
        overflow: 'hidden',
    },
    utilBarFill: { height: 6, borderRadius: 3 },
    utilPctText: { color: COLORS.textMuted, fontSize: 12, minWidth: 36, textAlign: 'right' },
    statementPill: {
        alignSelf: 'flex-start',
        marginTop: 12,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    statementPillText: { fontSize: 11, lineHeight: 15 },
});