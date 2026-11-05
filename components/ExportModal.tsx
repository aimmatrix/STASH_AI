import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Download, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable, Pressable as FabricPressable } from './Pressable';
import { Text } from './Text';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import {
    buildStatementHtml,
    topCategories,
    topMerchants,
    type StatementAccount,
    type StatementData,
} from '../lib/statementPdf';
import { isCountableIncome, isCountableSpend } from '../lib/transactionFilters';
import { isForeignCurrencyRow, monthlyAmountOf, monthlyTotalInDisplayCurrency } from '../lib/subscriptionMath';
import { getSubscriptionStatus } from '../lib/subscription';
import { supabase } from '../lib/supabase';
import { resolveStretchEnd } from '../lib/stretchHorizon';
import { resolveDisplayName } from '../lib/userDisplay';
import { computeSafeToSpend, loadSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { loadHeroFigure } from '../lib/heroFigureLoader';
import { manualWalletFromProfile } from '../lib/walletMath';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { getPayCycle } from '../utils/payCycle';
import { shouldUseStretchMode } from '../utils/paydayLogic';
import { Analytics } from '../lib/analytics';

const RANGES = [
    { label: 'This Month', value: 'month' },
    { label: 'Last 3 Months', value: '3months' },
    { label: 'Last 6 Months', value: '6months' },
    { label: 'All Time', value: 'all' },
] as const;

type Range = typeof RANGES[number]['value'];

// Very long ranges could produce a PDF with thousands of table rows; cap the
// table and say how many were omitted instead of silently truncating.
const MAX_PDF_TRANSACTIONS = 400;

function getDateRange(range: Range): { from: string | null; to: string; label: string; titleLines: string[] } {
    const now = new Date();
    const to = now.toISOString();

    if (range === 'month') {
        const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const month = now.toLocaleString('default', { month: 'long' });
        return {
            from, to,
            label: `${month} ${now.getFullYear()}`,
            titleLines: [month, String(now.getFullYear())],
        };
    }
    if (range === '3months') {
        const from = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()).toISOString();
        return { from, to, label: 'Last 3 Months', titleLines: ['Last 3', 'Months'] };
    }
    if (range === '6months') {
        const from = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate()).toISOString();
        return { from, to, label: 'Last 6 Months', titleLines: ['Last 6', 'Months'] };
    }
    return { from: null, to, label: 'All Time', titleLines: ['All', 'Time'] };
}

interface ExportModalProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
}

export function ExportModal({ visible, onClose, currencySymbol }: ExportModalProps) {
    const { user } = useAuth();
    const [selectedRange, setSelectedRange] = useState<Range>('month');
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [exporting, setExporting] = useState(false);

    const handleExport = async () => {
        if (!user) return;

        // Secondary guard — Pro feature only
        const { isPro } = await getSubscriptionStatus();
        if (!isPro) {
            Alert.alert('Pro Feature', 'PDF export is available on Stash AI Pro. Upgrade to unlock it.');
            return;
        }

        setExporting(true);

        try {
            const now = new Date();
            const { from, to, label, titleLines } = getDateRange(selectedRange);

            // select('*') carries last_credited_payday on a migrated DB and simply
            // lacks it before (getPayCycle then uses the schedule alone), so no
            // separate marker query is needed here. The engine figure below goes
            // through loadSafeToSpendInputs, which reads the marker itself.
            const { data: profile, error: profileError } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .single();
            if (profileError) throw new Error(profileError.message);

            const payCycle = getPayCycle(profile, now);

            let rangeQuery = supabase
                .from('transactions')
                .select('created_at, merchant, description, category, amount')
                .eq('user_id', user.id)
                .neq('category', 'Initial Setup')
                .order('created_at', { ascending: false });
            if (from) rangeQuery = rangeQuery.gte('created_at', from).lte('created_at', to);

            const [
                { data: rangeTx, error: txError },
                { data: bankAccountsRaw },
                { data: subsData },
            ] = await Promise.all([
                rangeQuery,
                supabase
                    .from('bank_accounts')
                    .select('id, account_type, account_name, card_name, balance_minor, available_credit_minor, currency, account_number_last4, is_manual')
                    .eq('user_id', user.id)
                    .eq('is_hidden', false),
                supabase
                    .from('subscriptions')
                    .select('*')
                    .eq('user_id', user.id)
                    .eq('is_active', true),
            ]);

            if (txError) throw new Error(txError.message);
            if (!rangeTx || rangeTx.length === 0) {
                Alert.alert('No Transactions', 'No transactions found for the selected period.');
                return;
            }

            // Optional single-category scope. Filter the range rows BEFORE all the
            // cash-flow / categories / table math, with the same normalization the
            // table uses. The pay-cycle/accounts/pots snapshot data stays UNFILTERED.
            const filteredTx = selectedCategory
                ? rangeTx.filter(t => (t.category || 'Other') === selectedCategory)
                : rangeTx;
            if (filteredTx.length === 0) {
                Alert.alert('No Transactions', `No ${selectedCategory} transactions found for the selected period.`);
                return;
            }

            // ── Daily safe to spend — THE canonical derivation ────────
            // (lib/safeToSpend.ts), identical inputs to the dashboard hook so
            // the PDF can never print a different headline than the app shows
            // (audit F12 — this modal previously summed per-account
            // balance÷days figures, credit included, over the canonical one).
            const isStretch = shouldUseStretchMode(profile);
            const horizon = Math.max(1, resolveStretchEnd(profile as any, now).daysLeft);
            const daysDiv = isStretch ? horizon : Math.max(1, payCycle.daysRemaining);

            const walletBalance = manualWalletFromProfile(profile);

            type BankRow = {
                account_type: string;
                account_name: string | null;
                card_name: string | null;
                balance_minor: number | null;
                available_credit_minor: number | null;
                currency: string | null;
                account_number_last4: string | null;
                is_manual: boolean | null;
            };
            const bankRows = (bankAccountsRaw ?? []) as BankRow[];
            const cards = bankRows.filter(a => a.account_type === 'CREDIT_CARD');
            const cash = bankRows.filter(a => a.account_type === 'TRANSACTION' || a.account_type === 'SAVINGS');

            const homeCurrency: string | null = (profile as any)?.currency_code || null;
            // The shared loader fetches the engine's inputs exactly like the
            // dashboard (full transaction columns, subscriptions with merchant,
            // visible bank accounts, goals) — audit 2026-09-29 B1.
            const stsInputs = await loadSafeToSpendInputs(supabase, user.id, { now });
            const sts = computeSafeToSpend(stsInputs, now);
            // The HERO's precedence (lib/heroFigure.ts): an active Runway outranks
            // the budget figure, and a failed Runway read leaves the headline
            // unknown (printed as a dash) rather than the budget number a Runway
            // user would not recognise.
            const { figure: heroFigure } = await loadHeroFigure(user.id, {
                safeToSpend: sts.safeToSpend,
                dailyAllowance: sts.dailyAllowance,
                monthlyBudget: sts.monthlyBudget,
                payCycleDaysRemaining: sts.payCycle.daysRemaining,
                projectedTomorrowAllowance: sts.projectedTomorrowAllowance,
            });
            const dailySafeToSpend: number | null = heroFigure.source === 'unavailable'
                ? null
                : heroFigure.safeToSpend;

            // ── Accounts ledger (credit cards first, like the dashboard pager) ──
            const accounts: StatementAccount[] = [...cards, ...cash].map(acc => {
                const isCard = acc.account_type === 'CREDIT_CARD';
                // Each account converts at ITS OWN currency's minor-unit factor
                // (OMR /1000, not /100 — audit F9/F12).
                const factor = currencyMinorUnitFactor((acc.currency || homeCurrency || 'USD').toUpperCase());
                return {
                    name: acc.account_name?.trim() || acc.card_name?.trim() || (isCard ? 'Card' : 'Account'),
                    last4: acc.account_number_last4,
                    kind: (isCard ? 'CREDIT_CARD' : acc.account_type) as StatementAccount['kind'],
                    // balance_minor on credit rows is the amount owed — show it as negative.
                    balance: (isCard ? -1 : 1) * Number(acc.balance_minor ?? 0) / factor,
                    // Credit cards get NO per-day figure: available credit is
                    // borrowing headroom, not a daily allowance (audit F2).
                    // Under a Runway (or an unavailable read) the hero shows no
                    // per-account budget figures, so the statement prints none.
                    dailySafeToSpend: isCard || heroFigure.source !== 'budget'
                        ? null
                        : Math.max(0, Number(acc.balance_minor ?? 0) / factor / daysDiv),
                };
            });
            if (accounts.length === 0) {
                accounts.push({
                    name: 'Stash Wallet',
                    kind: 'WALLET',
                    balance: walletBalance,
                    dailySafeToSpend,
                });
            }

            const cashTotal = cash.reduce(
                (s, a) => s + Number(a.balance_minor ?? 0) / currencyMinorUnitFactor((a.currency || homeCurrency || 'USD').toUpperCase()),
                0,
            );
            const totalLiquidity = cash.length > 0 ? cashTotal : walletBalance;

            const cycleTotalMs = payCycle.nextPayday.getTime() - payCycle.cycleStart.getTime();
            const cycleProgress = isStretch || cycleTotalMs <= 0
                ? 0
                : (now.getTime() - payCycle.cycleStart.getTime()) / cycleTotalMs;

            // ── Cash flow + categories over the export range ──────────
            const inflows = filteredTx
                .filter(isCountableIncome)
                .reduce((sum, t) => sum + Number(t.amount), 0);
            const outflows = filteredTx
                .filter(isCountableSpend)
                .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

            // ── Subscriptions (display-currency rows only) ────────────
            const currencyCode = (profile as any)?.currency_code || 'USD';
            const subs = (subsData ?? []) as ({ name?: string | null; merchant?: string | null } & Parameters<typeof monthlyAmountOf>[0])[];
            const localSubs = subs.filter(s => !isForeignCurrencyRow(s, currencyCode));
            const subscriptions = localSubs
                .map(s => ({ name: (s.name || s.merchant || 'Subscription').trim(), monthlyAmount: monthlyAmountOf(s) }))
                .sort((a, b) => b.monthlyAmount - a.monthlyAmount)
                .slice(0, 6);

            const tableTx = filteredTx.slice(0, MAX_PDF_TRANSACTIONS).map(t => ({
                date: t.created_at,
                description: (t.merchant?.trim() || t.description?.trim() || '—'),
                category: t.category || 'Other',
                amount: Number(t.amount),
            }));
            const omitted = filteredTx.length - tableTx.length;
            if (omitted > 0) {
                tableTx.push({
                    date: '',
                    description: `… and ${omitted} earlier transactions`,
                    category: '—',
                    amount: 0,
                });
            }

            const data: StatementData = {
                ownerName: resolveDisplayName(profile, 'Stash Member'),
                periodLabel: label,
                titleLines,
                statementRef: `ST-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
                generatedOn: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
                currencySymbol,
                totalLiquidity,
                netPosition: inflows - outflows,
                dailySafeToSpend,
                // The hero headlines the week (a Runway hero is still per day): print what it prints.
                ...(heroFigure.source === 'budget' ? { weeklySafeToSpend: sts.weekly.left } : {}),
                daysUntilPayday: isStretch ? null : payCycle.daysRemaining,
                stretchHorizonDays: isStretch ? horizon : null,
                cycleProgress,
                accounts,
                inflows,
                outflows,
                // Filtered statements show a merchant breakdown ("where it went")
                // instead of one 100% category row — computed over the FULL
                // filtered set, not the 400-row-capped table.
                categories: selectedCategory ? topMerchants(filteredTx) : topCategories(filteredTx),
                // A subscriptions block is noise in a single-category statement.
                subscriptions: selectedCategory ? [] : subscriptions,
                subscriptionsMonthlyTotal: selectedCategory ? 0 : monthlyTotalInDisplayCurrency(subs, currencyCode),
                transactions: tableTx,
                categoryFilter: selectedCategory,
            };

            const html = buildStatementHtml(data);

            // Generate PDF from HTML
            const { uri } = await Print.printToFileAsync({ html, base64: false });
            Analytics.statementExported({ range: selectedRange });

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            // Share the PDF file
            const canShare = await Sharing.isAvailableAsync();
            if (canShare) {
                await Sharing.shareAsync(uri, {
                    mimeType: 'application/pdf',
                    dialogTitle: selectedCategory ? `Stash AI — ${label} · ${selectedCategory}` : `Stash AI — ${label}`,
                    UTI: 'com.adobe.pdf',
                });
            } else {
                Alert.alert('Sharing not available', 'Your device does not support file sharing.');
            }

            onClose();
        } catch (err: any) {
            if (__DEV__) console.log('[Export] Error:', err.message);
            Alert.alert('Export Failed', 'Something went wrong. Please try again.');
        } finally {
            setExporting(false);
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <Pressable style={() => styles.overlay} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose}>
                <Pressable style={styles.sheet} onPress={() => {}}>
                    {/* Handle */}
                    <View style={styles.handle} />

                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.iconWrap}>
                            <Download size={20} color="#10B981" />
                        </View>
                        <Text style={styles.title}>Export Transactions</Text>
                        <Pressable onPress={onClose} hitSlop={12}>
                            <X size={20} color="#666" />
                        </Pressable>
                    </View>

                    <Text style={styles.subtitle}>
                        Choose a date range and we'll generate a branded PDF report you can save or share.
                    </Text>

                    {/* Range Selector */}
                    <View style={styles.rangeGrid}>
                        {RANGES.map(r => (
                            <Pressable
                                key={r.value}
                                style={[
                                    styles.rangeBtn,
                                    selectedRange === r.value && styles.rangeBtnActive,
                                ]}
                                onPress={() => setSelectedRange(r.value)}
                            >
                                <Text style={[
                                    styles.rangeBtnText,
                                    selectedRange === r.value && styles.rangeBtnTextActive,
                                ]}>
                                    {r.label}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    {/* Category Filter */}
                    <Text style={styles.sectionLabel}>Category</Text>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.pillRow}
                        style={styles.pillScroll}
                    >
                        <FabricPressable
                            style={[
                                styles.pill,
                                selectedCategory === null && styles.pillActive,
                            ]}
                            onPress={() => setSelectedCategory(null)}
                        >
                            <Text style={[
                                styles.pillText,
                                selectedCategory === null && styles.pillTextActive,
                            ]}>
                                All Categories
                            </Text>
                        </FabricPressable>
                        {CATEGORIES.map(c => (
                            <FabricPressable
                                key={c.name}
                                style={[
                                    styles.pill,
                                    selectedCategory === c.name && styles.pillActive,
                                ]}
                                onPress={() => setSelectedCategory(c.name)}
                            >
                                <Text style={[
                                    styles.pillText,
                                    selectedCategory === c.name && styles.pillTextActive,
                                ]}>
                                    {c.emoji} {c.name}
                                </Text>
                            </FabricPressable>
                        ))}
                    </ScrollView>

                    {/* Export Button */}
                    <Pressable
                        style={[styles.exportBtn, exporting && styles.exportBtnDisabled]}
                        onPress={handleExport}
                        disabled={exporting}
                    >
                        {exporting ? (
                            <ActivityIndicator color="#000" />
                        ) : (
                            <>
                                <Download size={16} color="#000" />
                                <Text style={styles.exportBtnText}>Export as PDF</Text>
                            </>
                        )}
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 24,
        paddingBottom: 40,
        borderWidth: 1,
        borderColor: '#222',
    },
    handle: {
        width: 36,
        height: 4,
        backgroundColor: '#333',
        borderRadius: 2,
        alignSelf: 'center',
        marginBottom: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    iconWrap: {
        backgroundColor: '#10B98115',
        padding: 8,
        borderRadius: 10,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        flex: 1,
    },
    subtitle: {
        fontSize: 13,
        color: '#666',
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        marginBottom: 24,
    },
    rangeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 20,
    },
    sectionLabel: {
        fontSize: 11,
        color: '#888',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        marginBottom: 10,
    },
    pillScroll: {
        marginBottom: 28,
    },
    pillRow: {
        flexDirection: 'row',
        gap: 8,
        paddingRight: 8,
    },
    pill: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: '#1A1A1A',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    pillActive: {
        backgroundColor: '#10B98120',
        borderColor: '#10B981',
    },
    pillText: {
        fontSize: 13,
        color: '#888',
        fontFamily: 'Inter_500Medium',
    },
    pillTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    rangeBtn: {
        flex: 1,
        minWidth: '45%',
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#1A1A1A',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    rangeBtnActive: {
        backgroundColor: '#10B98120',
        borderColor: '#10B981',
    },
    rangeBtnText: {
        fontSize: 14,
        color: '#888',
        fontFamily: 'Inter_500Medium',
    },
    rangeBtnTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    exportBtn: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    exportBtnDisabled: {
        opacity: 0.5,
    },
    exportBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000',
        fontFamily: 'Inter_700Bold',
    },
});
