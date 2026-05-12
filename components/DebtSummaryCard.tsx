// components/DebtSummaryCard.tsx
//
// Dashboard Recent Activity tile for debts. Shows total owed across all
// tracked debts, every individual debt with its balance/APR/minimum, and an
// inline strategy toggle (Avalanche vs Snowball) per debt that persists to
// pots.strategy.
//
// Debt rows live in `pots` with goal_type='debt_payoff'. The schema-level
// discriminator means we don't need a new table — we just keep liabilities
// out of every "wealth" rollup and surface them here instead.

import BottomSheet from '@gorhom/bottom-sheet';
import { Coins, Flame, Snowflake } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    LayoutAnimation,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    UIManager,
    View,
} from 'react-native';
import { supabase } from '../lib/supabase';
import type { DebtRow, DebtSummary } from '../hooks/useDashboardData';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { DebtPaymentSheet } from './DebtPaymentSheet';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface DebtSummaryCardProps {
    debtSummary: DebtSummary;
    currencyCode: string;
    onUpdate: () => void; // refetch dashboard when a strategy flips
}

export function DebtSummaryCard({
    debtSummary,
    currencyCode,
    onUpdate,
}: DebtSummaryCardProps) {
    const { totalDebt, totalMinimums, debts, weightedAvgApr } = debtSummary;
    const [savingId, setSavingId] = useState<string | null>(null);
    const [activePay, setActivePay] = useState<DebtRow | null>(null);
    const paySheetRef = useRef<BottomSheet>(null);

    const sorted = sortByStrategy(debts);

    const openPay = useCallback((debt: DebtRow) => {
        setActivePay(debt);
        paySheetRef.current?.expand();
    }, []);

    const closePay = useCallback(() => {
        paySheetRef.current?.close();
        setActivePay(null);
    }, []);

    const handlePaid = useCallback(() => {
        onUpdate();
        closePay();
    }, [onUpdate, closePay]);

    const handleStrategyChange = useCallback(
        async (debtId: string, next: 'avalanche' | 'snowball') => {
            setSavingId(debtId);
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            const { error } = await supabase
                .from('pots')
                .update({ strategy: next })
                .eq('id', debtId);
            setSavingId(null);
            if (error) {
                console.warn('[DebtSummaryCard] strategy update failed:', error.message);
                Alert.alert('Could not update strategy', error.message);
                return;
            }
            onUpdate();
        },
        [onUpdate],
    );

    if (debts.length === 0) {
        // Tile is rendered conditionally on the dashboard — but if it ever
        // renders with no debts, fall back to a quiet empty state.
        return (
            <View style={styles.card}>
                <Text style={styles.headerTitle}>Debts</Text>
                <Text style={styles.empty}>No debts tracked yet.</Text>
            </View>
        );
    }

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerEyebrow}>Total owed</Text>
                    <Text style={styles.headerAmount}>{formatMoney(totalDebt, currencyCode as CurrencyCode)}</Text>
                </View>
                <View style={styles.headerMeta}>
                    <Text style={styles.headerMetaLabel}>Monthly minimums</Text>
                    <Text style={styles.headerMetaValue}>{formatMoney(totalMinimums, currencyCode as CurrencyCode)}</Text>
                    {weightedAvgApr != null && (
                        <Text style={styles.headerMetaSubtle}>
                            Avg APR {weightedAvgApr.toFixed(1)}%
                        </Text>
                    )}
                </View>
            </View>

            <View style={styles.list}>
                {sorted.map((debt, idx) => (
                    <DebtRowView
                        key={debt.id}
                        debt={debt}
                        rank={idx + 1}
                        currencyCode={currencyCode}
                        saving={savingId === debt.id}
                        onChangeStrategy={(next) => handleStrategyChange(debt.id, next)}
                        onPay={() => openPay(debt)}
                    />
                ))}
            </View>

            <DebtPaymentSheet
                ref={paySheetRef}
                debt={
                    activePay
                        ? {
                            potId: activePay.id,
                            name: activePay.name,
                            balance: activePay.balance,
                            minimumPayment: activePay.minimumPayment,
                        }
                        : null
                }
                currencyCode={currencyCode as CurrencyCode}
                onClose={() => setActivePay(null)}
                onPaid={handlePaid}
            />
        </View>
    );
}

interface DebtRowViewProps {
    debt: DebtRow;
    rank: number;
    currencyCode: string;
    saving: boolean;
    onChangeStrategy: (next: 'avalanche' | 'snowball') => void;
    onPay: () => void;
}

function DebtRowView({ debt, rank, currencyCode, saving, onChangeStrategy, onPay }: DebtRowViewProps) {
    return (
        <View style={styles.row}>
            <View style={styles.rowTop}>
                <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>#{rank}</Text>
                </View>
                <View style={styles.rowInfo}>
                    <Text style={styles.debtName} numberOfLines={1}>{debt.name}</Text>
                    <Text style={styles.debtDetails}>
                        {formatMoney(debt.balance, currencyCode as CurrencyCode)}  ·  {debt.interestRate.toFixed(2)}% APR  ·  Min {formatMoney(debt.minimumPayment, currencyCode as CurrencyCode)}
                    </Text>
                </View>
                <Pressable
                    onPress={onPay}
                    disabled={debt.balance <= 0}
                    style={[styles.payBtn, debt.balance <= 0 && styles.payBtnDisabled]}
                    accessibilityLabel={`Pay ${debt.name}`}
                    accessibilityRole="button"
                >
                    <Coins size={12} color="#00130C" />
                    <Text style={styles.payBtnText}>Pay</Text>
                </Pressable>
            </View>
            <View style={styles.strategyToggleWrap}>
                <Pressable
                    onPress={() => debt.strategy !== 'avalanche' && onChangeStrategy('avalanche')}
                    disabled={saving}
                    style={[styles.strategyBtn, debt.strategy === 'avalanche' && styles.strategyBtnAvalanche]}
                    accessibilityLabel="Set avalanche payoff strategy for this debt"
                    accessibilityRole="button"
                >
                    <Flame size={12} color={debt.strategy === 'avalanche' ? '#FFFFFF' : '#888888'} />
                    <Text style={[styles.strategyText, debt.strategy === 'avalanche' && styles.strategyTextActive]}>
                        Avalanche
                    </Text>
                </Pressable>
                <Pressable
                    onPress={() => debt.strategy !== 'snowball' && onChangeStrategy('snowball')}
                    disabled={saving}
                    style={[styles.strategyBtn, debt.strategy === 'snowball' && styles.strategyBtnSnowball]}
                    accessibilityLabel="Set snowball payoff strategy for this debt"
                    accessibilityRole="button"
                >
                    <Snowflake size={12} color={debt.strategy === 'snowball' ? '#FFFFFF' : '#888888'} />
                    <Text style={[styles.strategyText, debt.strategy === 'snowball' && styles.strategyTextActive]}>
                        Snowball
                    </Text>
                </Pressable>
                {saving && <ActivityIndicator size="small" color="#10B981" style={{ marginLeft: 8 }} />}
            </View>
        </View>
    );
}

// Sort debts by the user's per-row strategy. Avalanche rows are ordered by
// APR desc; snowball rows by balance asc. When debts have mixed strategies we
// group avalanche first then snowball — keeps the visual order stable.
function sortByStrategy(debts: DebtRow[]): DebtRow[] {
    const avalanche = debts.filter(d => d.strategy === 'avalanche').sort((a, b) => b.interestRate - a.interestRate);
    const snowball = debts.filter(d => d.strategy === 'snowball').sort((a, b) => a.balance - b.balance);
    return [...avalanche, ...snowball];
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#0F1116',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        marginBottom: 16,
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    empty: {
        color: '#666666',
        fontSize: 13,
        marginTop: 8,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        marginBottom: 16,
    },
    headerEyebrow: {
        color: '#666666',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    headerAmount: {
        color: '#EF4444',
        fontSize: 28,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    headerMeta: {
        alignItems: 'flex-end',
    },
    headerMetaLabel: {
        color: '#666666',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    headerMetaValue: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        marginTop: 2,
        fontFamily: 'Inter_700Bold',
    },
    headerMetaSubtle: {
        color: '#888888',
        fontSize: 11,
        marginTop: 2,
    },
    list: {
        gap: 12,
    },
    row: {
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    rowTop: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
    },
    rankBadge: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    rankText: {
        color: '#FFFFFF',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    rowInfo: {
        flex: 1,
    },
    debtName: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    debtDetails: {
        color: '#888888',
        fontSize: 12,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    strategyToggleWrap: {
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
    },
    strategyBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#1F2937',
        gap: 6,
    },
    strategyBtnAvalanche: {
        backgroundColor: '#EF4444',
    },
    strategyBtnSnowball: {
        backgroundColor: '#3B82F6',
    },
    strategyText: {
        color: '#888888',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    strategyTextActive: {
        color: '#FFFFFF',
    },
    payBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#10B981',
    },
    payBtnDisabled: {
        opacity: 0.4,
    },
    payBtnText: {
        color: '#00130C',
        fontSize: 12,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
});
