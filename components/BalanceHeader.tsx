import AsyncStorage from '@react-native-async-storage/async-storage';
import { Eye, EyeOff, Minus, Pencil, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';

const BALANCE_HIDDEN_KEY = 'balance_hidden';

interface BalanceHeaderProps {
    safeToSpend: number;
    walletBalance: number;
    currencyCode: string;
    pulseAnim: Animated.Value;
    onEditWallet: () => void;
    yesterdaySafeToSpend?: number; // Used to calculate the trend
    // Irregular-income stretch mode (no monthly estimate)
    isStretchMode?: boolean;
    stretchHorizonDays?: number;
}

export const BalanceHeader = ({
    safeToSpend,
    walletBalance,
    currencyCode,
    pulseAnim,
    onEditWallet,
    yesterdaySafeToSpend,
    isStretchMode,
    stretchHorizonDays = 30,
}: BalanceHeaderProps) => {
    const [isBalanceHidden, setIsBalanceHidden] = useState(false);

    // Load persisted preference on mount
    useEffect(() => {
        AsyncStorage.getItem(BALANCE_HIDDEN_KEY).then(saved => {
            if (saved === 'true') setIsBalanceHidden(true);
        }).catch(() => {});
    }, []);

    const toggleHidden = async () => {
        const next = !isBalanceHidden;
        setIsBalanceHidden(next);
        try {
            await AsyncStorage.setItem(BALANCE_HIDDEN_KEY, next ? 'true' : 'false');
        } catch { /* ignore */ }
    };

    // Calculate trend
    const prevAmount = yesterdaySafeToSpend ?? safeToSpend;
    const diff = safeToSpend - prevAmount;

    let TrendIcon = Minus;
    let trendColor = '#888888';
    if (diff > 0) {
        TrendIcon = TrendingUp;
        trendColor = '#10B981';
    } else if (diff < 0) {
        TrendIcon = TrendingDown;
        trendColor = '#EF4444';
    }

    return (
        <View style={styles.container}>
            {/* Daily Safe to Spend - Prominent. In stretch mode (irregular
                income, no estimate) the label flips to "Stretch / day" so the
                user understands the figure is wallet-driven, not budget-driven. */}
            <View style={styles.safeToSpendRow}>
                <Text style={styles.safeToSpendLabel}>
                    {isStretchMode ? 'Stretch / day' : 'Daily Safe to Spend'}
                </Text>
                {!isStretchMode && yesterdaySafeToSpend !== undefined && (
                    <View style={[styles.trendBadge, { backgroundColor: trendColor + '20' }]}>
                        <TrendIcon size={14} color={trendColor} strokeWidth={3} />
                    </View>
                )}
                <Pressable
                    hitSlop={12}
                    onPress={toggleHidden}
                    style={styles.eyeBtn}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={isBalanceHidden ? 'Show balance' : 'Hide balance'}
                >
                    {isBalanceHidden
                        ? <EyeOff size={16} color="#666666" />
                        : <Eye size={16} color="#666666" />
                    }
                </Pressable>
            </View>

            <Animated.Text
                style={[
                    styles.safeToSpendAmount,
                    { color: safeToSpend < 0 ? '#EF4444' : '#10B981' },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.4}
            >
                {isBalanceHidden ? '••••••' : formatMoney(safeToSpend, currencyCode as CurrencyCode)}
            </Animated.Text>

            {isStretchMode && (
                <Text style={styles.stretchSubtitle}>
                    Available ÷ {stretchHorizonDays} days
                </Text>
            )}

            {/* Raw Account Balance - Muted */}
            <View style={styles.rawBalanceRow}>
                <Text style={styles.rawBalanceText}>
                    Total Balance: {isBalanceHidden ? '••••••' : formatMoney(walletBalance, currencyCode as CurrencyCode)}
                </Text>
                <Pressable
                    hitSlop={12}
                    onPress={onEditWallet}
                    style={styles.editBtn}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Edit wallet balance"
                >
                    <Pencil size={12} color="#666666" />
                </Pressable>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        marginBottom: 24,
    },
    safeToSpendRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    safeToSpendLabel: {
        color: '#CCCCCC',
        fontSize: 16,
        fontFamily: 'Inter_500Medium',
    },
    trendBadge: {
        padding: 4,
        borderRadius: 12,
    },
    eyeBtn: {
        padding: 12,
    },
    safeToSpendAmount: {
        fontSize: 64,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
        marginBottom: 12,
    },
    stretchSubtitle: {
        color: '#888888',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: -8,
        marginBottom: 12,
    },
    rawBalanceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#1A1A1A',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#333333',
    },
    rawBalanceText: {
        color: '#888888',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    editBtn: {
        padding: 4,
    },
});
