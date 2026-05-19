import AsyncStorage from '@react-native-async-storage/async-storage';
import { Eye, EyeOff, Minus, Pencil, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { memo, useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    NativeScrollEvent,
    NativeSyntheticEvent,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { HiddenAmount } from './HiddenAmount';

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

const BalanceHeaderImpl = ({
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
    const [containerWidth, setContainerWidth] = useState(0);
    const [pageIdx, setPageIdx] = useState(0);
    const scrollRef = useRef<ScrollView | null>(null);

    const fallbackWidth = Dimensions.get('window').width - 48;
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
    const pageWidth = containerWidth > 0 ? containerWidth : fallbackWidth;

    const updatePageFromOffset = (offsetX: number) => {
        const lastIdx = (pages?.length ?? 1) - 1;
        const idx = Math.min(Math.max(Math.round(offsetX / Math.max(pageWidth, 1)), 0), lastIdx);
        setPageIdx((prev) => (prev === idx ? prev : idx));
    };

    const onPagerScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        updatePageFromOffset(e.nativeEvent.contentOffset.x);
    };

    // On web, mouse / trackpad scroll never fires onMomentumScrollEnd or
    // onScrollEndDrag, so onScroll is the only signal we get for dot updates.
    // On iOS/Android the momentum/drag-end events cover us — running setPageIdx
    // on every onScroll frame (~60Hz) caused dashboard jitter during pager swipe
    // because each call rolls a parent re-render through the nested ScrollView.
    const onPagerScroll = Platform.OS === 'web'
        ? (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            updatePageFromOffset(e.nativeEvent.contentOffset.x);
        }
        : undefined;

    const goToPage = (idx: number) => {
        const lastIdx = (pages?.length ?? 1) - 1;
        const clamped = Math.min(Math.max(idx, 0), lastIdx);
        setPageIdx(clamped);
        scrollRef.current?.scrollTo({ x: clamped * pageWidth, animated: true });
    };

    const displayedAmount = pagerActive && pages ? pages[pageIdx]?.amount ?? safeToSpend : safeToSpend;

    return (
        <View
            style={styles.container}
            onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                // Guard against react-native-web's runaway-content-width measurement
                // for horizontal ScrollView descendants: anything north of the device
                // width is a feedback loop, not a real measurement.
                if (w > 0 && w < fallbackWidth + 200) setContainerWidth(w);
            }}
        >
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
                        ref={scrollRef}
                        horizontal
                        pagingEnabled
                        showsHorizontalScrollIndicator={false}
                        onScroll={onPagerScroll}
                        onMomentumScrollEnd={onPagerScrollEnd}
                        onScrollEndDrag={onPagerScrollEnd}
                        scrollEventThrottle={onPagerScroll ? 16 : 32}
                        decelerationRate="fast"
                        nestedScrollEnabled
                        style={[styles.pageScroll, { width: pageWidth }]}
                        contentContainerStyle={styles.pageScrollInner}
                    >
                        {pages.map((p) => (
                            <View key={p.id} style={[styles.pageItem, { width: pageWidth }]}>
                                <Text style={styles.pageCaption}>{p.label}</Text>
                                {isBalanceHidden ? (
                                    <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                ) : (
                                    <Animated.Text
                                        style={[
                                            styles.safeToSpendAmount,
                                            { color: p.amount < 0 ? '#EF4444' : '#10B981' },
                                        ]}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                        minimumFontScale={0.35}
                                    >
                                        {formatMoney(p.amount, currencyCode as CurrencyCode)}
                                    </Animated.Text>
                                )}
                            </View>
                        ))}
                    </ScrollView>
                    {pages.length > 1 ? (
                        <View style={styles.dotsRow}>
                            {pages.map((p, idx) => (
                                <Pressable
                                    key={p.id}
                                    onPress={() => goToPage(idx)}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Show ${p.label}`}
                                    style={[styles.dot, idx === pageIdx ? styles.dotActive : null]}
                                />
                            ))}
                        </View>
                    ) : null}
                </>
            ) : isBalanceHidden ? (
                <HiddenAmount currencyCode={currencyCode} variant="hero" />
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
                    {formatMoney(displayedAmount, currencyCode as CurrencyCode)}
                </Animated.Text>
            )}

            {isStretchMode && (
                <Text style={styles.stretchSubtitle}>
                    Available ÷ {stretchHorizonDays} days
                </Text>
            )}

            <View style={styles.rawBalanceRow}>
                {isBalanceHidden ? (
                    <View style={styles.rawBalanceHiddenRow}>
                        <Text style={styles.rawBalanceText}>Total Balance:</Text>
                        <HiddenAmount currencyCode={currencyCode} variant="inline" />
                    </View>
                ) : (
                    <Text style={styles.rawBalanceText}>
                        Total Balance: {formatMoney(heroDisplayed, currencyCode as CurrencyCode)}
                    </Text>
                )}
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

// Memoize so dashboard re-renders (e.g. from unrelated state changes — modals,
// realtime listeners, focus refetches) don't replay the BalanceHeader subtree.
// Props are scalars + the safeToSpendPages array reference; the dashboard hook
// already keeps pages stable across identical refetches.
export const BalanceHeader = memo(BalanceHeaderImpl);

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
        // ScrollView is greedy in RN new arch and ignores `height` style —
        // use flexGrow/flexShrink: 0 + height to actually constrain it.
        flexGrow: 0,
        flexShrink: 0,
        height: 100,
    },
    pageScrollInner: {
        alignItems: 'flex-start',
    },
    pageItem: {
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingHorizontal: 8,
        height: 100,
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
        marginTop: -4,
        marginBottom: 8,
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
        // Explicit lineHeight prevents adjustsFontSizeToFit from reserving
        // outsized vertical space during the layout pass on iOS.
        lineHeight: 72,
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
    rawBalanceHiddenRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    editBtn: {
        padding: 4,
    },
});
