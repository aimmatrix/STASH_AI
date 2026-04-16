import { LinearGradient } from 'expo-linear-gradient';
import { Calendar, Target, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { CurrencyCode, formatMoney } from '../constants/Currencies';
import { supabase } from '../lib/supabase';

interface WeeklyRecapData {
    spent: number;
    income: number;
    net: number;
    topCategories: Array<{ category: string; amount: number }>;
    goalContributions: Array<{ name: string; amount: number }>;
    stashedInPots: number;
    windfall: number;
}

interface Props {
    visible: boolean;
    onClose: () => void;
    userId: string | undefined;
    currencyCode: string;
}

function startOfWeek(): Date {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay()); // Sunday
    d.setHours(0, 0, 0, 0);
    return d;
}

export function WeeklyRecapModal({ visible, onClose, userId, currencyCode }: Props) {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<WeeklyRecapData | null>(null);

    useEffect(() => {
        if (!visible || !userId) return;
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            try {
                const weekStart = startOfWeek().toISOString();

                // Single authoritative source: the transactions log.
                //
                // Goal contributions are tagged `category = 'Goal'` by
                // useGoals.addSavings(). Pot stashes are tagged
                // `category = 'Manual Stash'` by lib/wallet.moveMoneyToPot().
                // Both insert a transaction row at the moment the action
                // happens, so a date-range query gives an accurate picture
                // of what the user actually did this week (instead of using
                // goals.updated_at / pots.updated_at which can be touched
                // for other reasons).
                const { data: txs } = await supabase
                    .from('transactions')
                    .select('amount, category, merchant, is_one_off, created_at')
                    .eq('user_id', userId)
                    .gte('created_at', weekStart);

                let spent = 0;
                let income = 0;
                let windfall = 0;
                let stashedInPots = 0;
                const byCategory: Record<string, number> = {};
                const goalContribTotals: Record<string, number> = {};

                (txs || []).forEach((t: any) => {
                    const amt = Number(t.amount);
                    const cat = t.category || 'Other';

                    if (cat === 'Manual Stash') {
                        // Pot stashes — money moved from wallet to pot.
                        // Not "spending" in the weekly-recap sense.
                        stashedInPots += Math.abs(amt);
                        return;
                    }

                    if (cat === 'Goal') {
                        // Goal contribution — same story. The merchant field
                        // holds "Saved to <goal name>".
                        const name = (t.merchant || '').replace(/^Saved to\s*/i, '').trim() || 'Goal';
                        goalContribTotals[name] = (goalContribTotals[name] || 0) + Math.abs(amt);
                        return;
                    }

                    if (amt < 0) {
                        spent += Math.abs(amt);
                        byCategory[cat] = (byCategory[cat] || 0) + Math.abs(amt);
                    } else {
                        income += amt;
                        if (t.is_one_off) windfall += amt;
                    }
                });

                const topCategories = Object.entries(byCategory)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 3)
                    .map(([category, amount]) => ({ category, amount }));

                const goalContributions = Object.entries(goalContribTotals)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 3)
                    .map(([name, amount]) => ({ name, amount }));

                if (!cancelled) {
                    setData({
                        spent,
                        income,
                        // Net here is strictly cash-flow on non-savings items.
                        // Stashes and goal contributions aren't losses — they
                        // moved into savings — so they don't reduce net.
                        net: income - spent,
                        topCategories,
                        goalContributions,
                        stashedInPots,
                        windfall,
                    });
                }
            } catch {
                if (!cancelled) {
                    setData({
                        spent: 0,
                        income: 0,
                        net: 0,
                        topCategories: [],
                        goalContributions: [],
                        stashedInPots: 0,
                        windfall: 0,
                    });
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
    }, [visible, userId]);

    const money = (n: number) => formatMoney(n, currencyCode as CurrencyCode);

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.sheet}>
                    <LinearGradient
                        colors={['#0f3d2e', '#0a0a0a']}
                        style={styles.header}
                    >
                        <View style={styles.headerRow}>
                            <View style={styles.headerLeft}>
                                <Calendar size={18} color="#10B981" />
                                <Text style={styles.headerTitle}>Your Week in Money</Text>
                            </View>
                            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close weekly recap">
                                <X size={22} color="#AAAAAA" />
                            </Pressable>
                        </View>
                        <Text style={styles.headerSub}>
                            {loading ? 'Crunching the numbers…' : 'Here\'s how the past 7 days looked.'}
                        </Text>
                    </LinearGradient>

                    {loading || !data ? (
                        <View style={styles.loadingBox}>
                            <ActivityIndicator color="#10B981" />
                        </View>
                    ) : (
                        <ScrollView contentContainerStyle={styles.body}>
                            {/* Summary row */}
                            <View style={styles.summaryRow}>
                                <View style={styles.summaryBox}>
                                    <TrendingUp size={14} color="#10B981" />
                                    <Text style={styles.summaryLabel}>Money In</Text>
                                    <Text style={[styles.summaryValue, { color: '#10B981' }]}>{money(data.income)}</Text>
                                </View>
                                <View style={styles.summaryBox}>
                                    <TrendingDown size={14} color="#EF4444" />
                                    <Text style={styles.summaryLabel}>Spent</Text>
                                    <Text style={[styles.summaryValue, { color: '#EF4444' }]}>{money(data.spent)}</Text>
                                </View>
                                <View style={styles.summaryBox}>
                                    <Wallet size={14} color="#FBBF24" />
                                    <Text style={styles.summaryLabel}>Net</Text>
                                    <Text style={[styles.summaryValue, { color: data.net >= 0 ? '#10B981' : '#EF4444' }]}>
                                        {data.net >= 0 ? '+' : ''}{money(data.net)}
                                    </Text>
                                </View>
                            </View>

                            {/* Where money went */}
                            <Text style={styles.sectionTitle}>Where your money went</Text>
                            {data.topCategories.length === 0 ? (
                                <Text style={styles.emptyText}>No spending recorded this week — nicely done!</Text>
                            ) : (
                                data.topCategories.map((c) => (
                                    <View key={c.category} style={styles.row}>
                                        <Text style={styles.rowLabel}>{c.category}</Text>
                                        <Text style={styles.rowValue}>{money(c.amount)}</Text>
                                    </View>
                                ))
                            )}

                            {/* Windfall / extra income */}
                            {data.windfall > 0 && (
                                <>
                                    <Text style={styles.sectionTitle}>One-off income</Text>
                                    <View style={styles.row}>
                                        <Text style={styles.rowLabel}>Windfalls & extras</Text>
                                        <Text style={[styles.rowValue, { color: '#FBBF24' }]}>+{money(data.windfall)}</Text>
                                    </View>
                                </>
                            )}

                            {/* Goal contributions */}
                            <Text style={styles.sectionTitle}>Goal contributions</Text>
                            {data.goalContributions.length === 0 ? (
                                <Text style={styles.emptyText}>No new contributions this week.</Text>
                            ) : (
                                data.goalContributions.map((g) => (
                                    <View key={g.name} style={styles.row}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                            <Target size={14} color="#10B981" />
                                            <Text style={styles.rowLabel}>{g.name}</Text>
                                        </View>
                                        <Text style={[styles.rowValue, { color: '#10B981' }]}>{money(g.amount)}</Text>
                                    </View>
                                ))
                            )}

                            {/* Stashed in pots */}
                            <Text style={styles.sectionTitle}>Locked in pots</Text>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>Total stashed</Text>
                                <Text style={[styles.rowValue, { color: data.stashedInPots > 0 ? '#10B981' : '#AAAAAA' }]}>
                                    {money(data.stashedInPots)}
                                </Text>
                            </View>

                            <Pressable style={styles.closeBtn} onPress={onClose}>
                                <Text style={styles.closeBtnText}>Got it</Text>
                            </Pressable>
                        </ScrollView>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: '#0a0a0a',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '85%',
        overflow: 'hidden',
    },
    header: {
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    headerSub: {
        fontSize: 13,
        color: '#AAAAAA',
        marginTop: 4,
    },
    loadingBox: {
        padding: 40,
        alignItems: 'center',
    },
    body: {
        padding: 20,
        paddingBottom: 40,
    },
    summaryRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    summaryBox: {
        flex: 1,
        backgroundColor: '#0f0f0f',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#1A1A1A',
        alignItems: 'flex-start',
        gap: 4,
    },
    summaryLabel: {
        fontSize: 11,
        color: '#888888',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    summaryValue: {
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '600',
        color: '#10B981',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginTop: 16,
        marginBottom: 8,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    rowLabel: {
        fontSize: 14,
        color: '#DDDDDD',
    },
    rowValue: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
    },
    emptyText: {
        fontSize: 13,
        color: '#666666',
        fontStyle: 'italic',
        paddingVertical: 6,
    },
    closeBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 24,
    },
    closeBtnText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
    },
});
