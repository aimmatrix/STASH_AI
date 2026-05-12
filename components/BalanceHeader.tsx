import AsyncStorage from '@react-native-async-storage/async-storage';
import { Eye, EyeOff, Minus, Pencil, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
    Animated,
    Dimensions,
    NativeScrollEvent,
    NativeSyntheticEvent,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';

const BALANCE_HIDDEN_KEY = 'balance_hidden';

export interface SafeToSpendPage {
    id: string;
    label: string;
    amount: number;
}

interface BalanceHeaderProps {
    safeToSpend: number;
    walletBalance: number;
    /** Shown in the muted "Total Balance" row — defaults to walletBalance */
    heroBalanceAmount?: number;
    currencyCode: string;
    pulseAnim: Animated.Value;
    onEditWallet: () => void;
    yesterdaySafeToSpend?: number;
    isStretchMode?: boolean;
    stretchHorizonDays?: number;
    /** When set with 2+ entries, safe-to-spend becomes a horizontal pager. */
    safeToSpendPages?: SafeToSpendPage[];
}

export const BalanceHeader = ({
    safeToSpend,
    walletBalance,
    heroBalanceAmount,
    currencyCode,
    pulseAnim,
    onEditWallet,
    yesterdaySafeToSpend,
    isStretchMode,
    stretchHorizonDays = 30,
    safeToSpendPages,
}: BalanceHeaderProps) => {
    const [isBalanceHidden, setIsBalanceHidden] = useState(false);
    const [slideWidth, setSlideWidth] = useState(0);
    const [pageIdx, setPageIdx] = useState(0);

    const windowWidth = Dimensions.get('window').width - 48;
    const pagerActive = safeToSpendPages != null && safeToSpendPages.length > 1;
    const pages = pagerActive ? safeToSpendPages : null;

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

    const showTrend = !pagerActive && !isStretchMode && yesterdaySafeToSpend !== undefined;

    const heroDisplayed = heroBalanceAmount ?? walletBalance;
    const pageWidth = slideWidth > 0 ? slideWidth : windowWidth;

    const onPagerScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(pageWidth, 1));
        setPageIdx(Math.min(Math.max(idx, 0), (pages?.length ?? 1) - 1));
    };

    const displayedAmount = pagerActive && pages ? pages[pageIdx]?.amount ?? safeToSpend : safeToSpend;

    return (
        <View style={styles.container}>
            <View style={styles.safeToSpendRow}>
                <Text style={styles.safeToSpendLabel}>
                    {isStretchMode ? 'Stretch / day' : 'Daily Safe to Spend'}
                </Text>
                {showTrend && (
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

            {pagerActive && pages ? (
                <>
                    <ScrollView
                        horizontal
                        pagingEnabled
                        showsHorizontalScrollIndicator={false}
                        onLayout={(e) => setSlideWidth(e.nativeEvent.layout.width)}
                        onMomentumScrollEnd={onPagerScrollEnd}
                        style={styles.pageScroll}
                        contentContainerStyle={styles.pageScrollInner}
                    >
                        {pages.map((p) => (
                            <View key={p.id} style={[styles.pageItem, { width: pageWidth }]}>
                                <Text style={styles.pageCaption}>{p.label}</Text>
                                <Animated.Text
                                    style={[
                                        styles.safeToSpendAmount,
                                        { color: p.amount < 0 ? '#EF4444' : '#10B981' },
                                    ]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.35}
                                >
                                    {isBalanceHidden ? '••••••' : formatMoney(p.amount, currencyCode as CurrencyCode)}
                                </Animated.Text>
                            </View>
                        ))}
                    </ScrollView>
                    {pages.length > 1 ? (
                        <View style={styles.dotsRow}>
                            {pages.map((p, idx) => (
                                <View
                                    key={p.id}
                                    style={[styles.dot, idx === pageIdx ? styles.dotActive : null]}
                                />
                            ))}
                        </View>
                    ) : null}
                </>
            ) : (
                <Animated.Text
                    style={[
                        styles.safeToSpendAmount,
                        { color: displayedAmount < 0 ? '#EF4444' : '#10B981' },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.4}
                >
                    {isBalanceHidden ? '••••••' : formatMoney(displayedAmount, currencyCode as CurrencyCode)}
                </Animated.Text>
            )}

            {isStretchMode && (
                <Text style={styles.stretchSubtitle}>
                    Available ÷ {stretchHorizonDays} days
                </Text>
            )}

            <View style={styles.rawBalanceRow}>
                <Text style={styles.rawBalanceText}>
                    Total Balance: {isBalanceHidden ? '••••••' : formatMoney(heroDisplayed, currencyCode as CurrencyCode)}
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
    pageScroll: {
        width: '100%',
        maxWidth: '100%',
        alignSelf: 'stretch',
    },
    pageScrollInner: {
        alignItems: 'flex-start',
    },
    pageItem: {
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingHorizontal: 8,
    },
    pageCaption: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        marginBottom: 4,
    },
    dotsRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 8,
        justifyContent: 'center',
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#374151',
    },
    dotActive: {
        backgroundColor: '#10B981',
        width: 14,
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
