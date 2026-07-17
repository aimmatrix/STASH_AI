import { Flame, Snowflake } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, LayoutAnimation, Platform, ScrollView, StyleSheet, UIManager, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { useProStatus } from '../context/ProStatusContext';
import { ProGate } from './ProGate';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

export type DebtStrategy = 'snowball' | 'avalanche';

export interface DebtItem {
    id: string;
    name: string;
    balance: number;
    interest_rate: number;
    minimum_payment: number;
    payoff_order?: number;
}

export const DebtPlanner = () => {
    const { viewerIsPro } = useProStatus();
    const [strategy, setStrategy] = useState<DebtStrategy>('snowball');
    const [debts, setDebts] = useState<DebtItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [debtFreeDate, setDebtFreeDate] = useState<string | null>(null);

    const fetchDebtStrategy = async (currentStrategy: DebtStrategy) => {
        setLoading(true);
        try {
            // Hit the edge function to calculate debt payoff
            const { data, error } = await invokeAuthedFunction('calculate-debt-payoff', {
                body: { strategy: currentStrategy },
            });

            if (error) {
                throw error;
            }

            // Smoothly animate the reordering
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

            // Assuming the edge function returns { debts: DebtItem[], projected_payoff_date: string }
            if (data && data.debts) {
                setDebts(data.debts);
            } else {
                // Fallback mock data if edge function isn't fully wired yet
                mockReorder(currentStrategy);
            }

            if (data && data.projected_payoff_date) {
                const dateObj = new Date(data.projected_payoff_date);
                setDebtFreeDate(dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
            } else {
                setDebtFreeDate('October 2027'); // Mock date
            }
        } catch (err) {
            console.warn("Failed to fetch debt strategy from edge function. Using mock data.", err);
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            mockReorder(currentStrategy);
            setDebtFreeDate('October 2027');
        } finally {
            setLoading(false);
        }
    };

    // Temporary mock function to demonstrate UI if the DB is empty
    const mockReorder = (strat: DebtStrategy) => {
        const mockDebts: DebtItem[] = [
            { id: '1', name: 'Chase Sapphire', balance: 4500, interest_rate: 22.9, minimum_payment: 150 },
            { id: '2', name: 'Student Loan', balance: 12000, interest_rate: 5.5, minimum_payment: 200 },
            { id: '3', name: 'Car Loan', balance: 8500, interest_rate: 7.2, minimum_payment: 350 },
            { id: '4', name: 'Store Card', balance: 800, interest_rate: 26.9, minimum_payment: 45 },
        ];

        if (strat === 'snowball') {
            // Smallest balance first
            setDebts(mockDebts.sort((a, b) => a.balance - b.balance));
        } else {
            // Highest interest rate first
            setDebts(mockDebts.sort((a, b) => b.interest_rate - a.interest_rate));
        }
    };

    useEffect(() => {
        // Pro gate: the calculate-debt-payoff edge function 402s for free users.
        // Never call it for non-Pro viewers — the AI strategy section is gated below.
        if (!viewerIsPro) {
            setLoading(false);
            return;
        }
        fetchDebtStrategy(strategy);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [strategy, viewerIsPro]);

    const toggleStrategy = (newStrategy: DebtStrategy) => {
        if (newStrategy !== strategy) {
            setStrategy(newStrategy);
        }
    };

    // Free users: the AI strategy optimizer (strategy toggle, projected
    // debt-free date, AI-reordered payoff cards) is Stash Pro. Basic debt
    // tracking (add / edit / view debts) stays free elsewhere.
    if (!viewerIsPro) {
        return (
            <View style={styles.container}>
                <ProGate featureKey="debtPlanner" />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Debt Free Date Header */}
            <View style={styles.headerContainer}>
                <Text style={styles.headerSubtitle}>Projected Debt Free Date</Text>
                <Text style={styles.headerTitle}>
                    {loading && !debtFreeDate ? 'Calculating...' : debtFreeDate || 'TBD'}
                </Text>
            </View>

            {/* Premium Toggle Switch */}
            <View style={styles.toggleContainer}>
                <Pressable
                    onPress={() => toggleStrategy('snowball')}
                    style={[styles.toggleButton, strategy === 'snowball' && styles.toggleActiveSnowball]}
                >
                    <Snowflake size={16} color={strategy === 'snowball' ? '#FFFFFF' : '#888888'} />
                    <Text style={[styles.toggleText, strategy === 'snowball' && styles.toggleTextActive]}>
                        Snowball
                    </Text>
                </Pressable>

                <Pressable
                    onPress={() => toggleStrategy('avalanche')}
                    style={[styles.toggleButton, strategy === 'avalanche' && styles.toggleActiveAvalanche]}
                >
                    <Flame size={16} color={strategy === 'avalanche' ? '#FFFFFF' : '#888888'} />
                    <Text style={[styles.toggleText, strategy === 'avalanche' && styles.toggleTextActive]}>
                        Avalanche
                    </Text>
                </Pressable>
            </View>

            {/* Strategy Description */}
            <Text style={styles.strategyDescription}>
                {strategy === 'snowball'
                    ? "Fastest Wins: Tackling smallest balances first for psychological momentum."
                    : "Most Money Saved: Tackling highest interest rates first to minimize total cost."}
            </Text>

            {/* Debt Cards List */}
            <ScrollView style={styles.listContainer} showsVerticalScrollIndicator={false}>
                {loading && debts.length === 0 ? (
                    <ActivityIndicator color="#10B981" style={{ marginTop: 40 }} />
                ) : (
                    debts.map((item, index) => (
                        <View key={item.id} style={styles.debtCard}>
                            <View style={styles.rankBadge}>
                                <Text style={styles.rankText}>#{index + 1}</Text>
                            </View>

                            <View style={styles.debtInfo}>
                                <Text style={styles.debtName}>{item.name}</Text>
                                <View style={styles.debtDetailsRow}>
                                    <Text style={styles.debtDetailText}>
                                        Bal: <Text style={styles.debtDetailValue}>${item.balance.toLocaleString()}</Text>
                                    </Text>
                                    <Text style={styles.debtDetailDivider}>•</Text>
                                    <Text style={styles.debtDetailText}>
                                        APR: <Text style={styles.debtDetailValue}>{item.interest_rate}%</Text>
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.paymentInfo}>
                                <Text style={styles.paymentLabel}>Min. Pay</Text>
                                <Text style={styles.paymentValue}>${item.minimum_payment.toLocaleString()}</Text>
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
        padding: 16,
    },
    headerContainer: {
        alignItems: 'center',
        marginBottom: 24,
        paddingVertical: 16,
        backgroundColor: '#111111',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#222222',
    },
    headerSubtitle: {
        color: '#888888',
        fontSize: 14,
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontFamily: 'Inter_500Medium',
        marginBottom: 4,
    },
    headerTitle: {
        color: '#10B981',
        fontSize: 28,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    toggleContainer: {
        flexDirection: 'row',
        backgroundColor: '#111111',
        borderRadius: 12,
        padding: 4,
        marginBottom: 16,
    },
    toggleButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 8,
        gap: 8,
    },
    toggleActiveSnowball: {
        backgroundColor: '#3B82F6', // Blue for snowball / freeze
    },
    toggleActiveAvalanche: {
        backgroundColor: '#EF4444', // Red for avalanche / fire
    },
    toggleText: {
        color: '#888888',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    toggleTextActive: {
        color: '#FFFFFF',
    },
    strategyDescription: {
        color: '#AAAAAA',
        fontSize: 13,
        textAlign: 'center',
        marginBottom: 24,
        fontFamily: 'Inter_400Regular',
        paddingHorizontal: 16,
    },
    listContainer: {
        flex: 1,
    },
    debtCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111111',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    rankBadge: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#222222',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 16,
    },
    rankText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    debtInfo: {
        flex: 1,
    },
    debtName: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    debtDetailsRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    debtDetailText: {
        color: '#666666',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    debtDetailValue: {
        color: '#AAAAAA',
        fontWeight: '500',
    },
    debtDetailDivider: {
        color: '#444444',
        marginHorizontal: 6,
        fontSize: 12,
    },
    paymentInfo: {
        alignItems: 'flex-end',
        paddingLeft: 12,
        borderLeftWidth: 1,
        borderLeftColor: '#222222',
    },
    paymentLabel: {
        color: '#666666',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginBottom: 4,
    },
    paymentValue: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
