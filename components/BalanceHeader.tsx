import AsyncStorage from '@react-native-async-storage/async-storage';
import { Eye, EyeOff, Minus, Pencil, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { HiddenAmount } from './HiddenAmount';

const BALANCE_HIDDEN_KEY = 'balance_hidden';

// ── Safe-to-spend ring geometry ──────────────────────────────────────────────
// The ring renders in a 160-unit viewBox scaled up to RING_SIZE. It starts the
// day full and visibly drains as the user spends (progress = remaining ÷ daily
// budget), animating each change like a countdown dial.
const RING_SIZE = 210;
const RING_RADIUS = 68;
const RING_STROKE = 12;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
// Usable width inside the stroke for centred content (pager pages, amount).
const RING_INNER_WIDTH = 150;

// Colour tiers as the day's allowance drains — same ramp as the credit
// utilisation bar: calm emerald, amber warning, red when nearly (or fully)
// spent. Thresholds are fractions of the FULL daily allowance remaining.
const RING_WARN_BELOW = 0.4;
const RING_LOW_BELOW = 0.15;

type RingTone = 'ok' | 'warn' | 'low';

const RING_TONE_COLORS: Record<RingTone, { from: string; to: string; text: string }> = {
    ok: { from: '#0B8C63', to: '#34D8A4', text: '#10B981' },
    warn: { from: '#B45309', to: '#FBBF24', text: '#FBBF24' },
    low: { from: '#7F1D1D', to: '#EF4444', text: '#EF4444' },
};

function ringToneFor(progress: number, negative: boolean): RingTone {
    if (negative || progress < RING_LOW_BELOW) return 'low';
    if (progress < RING_WARN_BELOW) return 'warn';
    return 'ok';
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function SafeToSpendRing({
    progress,
    tone,
    children,
}: {
    /** 0..1 — fraction of the daily budget still left. */
    progress: number;
    tone: RingTone;
    children: React.ReactNode;
}) {
    const animated = useRef(new Animated.Value(progress)).current;

    useEffect(() => {
        Animated.timing(animated, {
            toValue: progress,
            duration: 650,
            easing: Easing.out(Easing.cubic),
            // strokeDashoffset is an SVG prop — JS driver only.
            useNativeDriver: false,
        }).start();
    }, [progress, animated]);

    const dashOffset = animated.interpolate({
        inputRange: [0, 1],
        outputRange: [RING_CIRCUMFERENCE, 0],
    });

    return (
        <View style={styles.ringWrap}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 160 160" style={styles.ringSvg}>
                <Defs>
                    {/* Keyed by tone so the gradient defs re-register when the
                        tier changes — react-native-svg caches by id. */}
                    <SvgLinearGradient id={`stsRingGrad-${tone}`} x1="0" y1="0" x2="1" y2="1">
                        <Stop offset="0" stopColor={RING_TONE_COLORS[tone].from} />
                        <Stop offset="1" stopColor={RING_TONE_COLORS[tone].to} />
                    </SvgLinearGradient>
                </Defs>
                <Circle cx="80" cy="80" r={RING_RADIUS} fill="none" stroke="#1F2937" strokeWidth={RING_STROKE} />
                <AnimatedCircle
                    cx="80"
                    cy="80"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={`url(#stsRingGrad-${tone})`}
                    strokeWidth={RING_STROKE}
                    strokeLinecap="round"
                    strokeDasharray={`${RING_CIRCUMFERENCE}`}
                    strokeDashoffset={dashOffset}
                />
            </Svg>
            <View style={styles.ringCenter}>{children}</View>
        </View>
    );
}

export interface SafeToSpendPage {
    id: string;
    label: string;
    amount: number;
    /** Optional small note under the label — used by per-account pages to
     *  clarify the figure is a balance÷days-remaining estimate, distinct from
     *  the Total page's budget-based safe-to-spend. */
    sublabel?: string;
}

interface BalanceHeaderProps {
    safeToSpend: number;
    walletBalance: number;
    /** Shown in the muted "Total Balance" row — defaults to walletBalance */
    heroBalanceAmount?: number;
    /** Full daily allowance the ring drains against (major units / day). */
    dailyBudget?: number;
    currencyCode: string;
    pulseAnim: Animated.Value;
    onEditWallet: () => void;
    yesterdaySafeToSpend?: number;
    isStretchMode?: boolean;
    stretchHorizonDays?: number;
    /** When set with 2+ entries, safe-to-spend becomes a horizontal pager. */
    safeToSpendPages?: SafeToSpendPage[];
    /** Current logging streak count. Chip shown when >= 2. */
    loggingStreak?: number;
}

const BalanceHeaderImpl = ({
    safeToSpend,
    walletBalance,
    heroBalanceAmount,
    dailyBudget,
    currencyCode,
    pulseAnim,
    onEditWallet,
    yesterdaySafeToSpend,
    isStretchMode,
    stretchHorizonDays = 30,
    safeToSpendPages,
    loggingStreak,
}: BalanceHeaderProps) => {
    const [isBalanceHidden, setIsBalanceHidden] = useState(false);
    const [pageIdx, setPageIdx] = useState(0);
    const scrollRef = useRef<ScrollView | null>(null);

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
    // Pager pages live INSIDE the ring now, so the page width is the ring's
    // usable inner width rather than the container width.
    const pageWidth = RING_INNER_WIDTH;

    const displayedForRing = pagerActive && pages ? pages[pageIdx]?.amount ?? safeToSpend : safeToSpend;
    const ringNegative = displayedForRing < 0;
    // Full ring in stretch mode (there's no per-day budget to drain against);
    // otherwise remaining ÷ daily budget, clamped. An overspent day reads as
    // an empty (red-tinted) ring.
    const ringProgress = isStretchMode
        ? 1
        : ringNegative
            ? 0
            : Math.min(1, Math.max(0, (dailyBudget ?? 0) > 0 ? displayedForRing / (dailyBudget as number) : 1));
    const ringTone = ringToneFor(ringProgress, ringNegative);
    const amountColor = RING_TONE_COLORS[ringTone].text;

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
        <View style={styles.container}>
            <View style={styles.safeToSpendRow}>
                <Text style={styles.safeToSpendLabel}>
                    {isStretchMode ? 'Stretch / day' : 'Daily Safe to Spend'}
                </Text>
                {loggingStreak != null && loggingStreak >= 2 ? (
                    <Text
                        style={styles.loggingStreakChip}
                        accessibilityLabel={`${loggingStreak} day logging streak`}
                    >
                        {'🔥 '}{loggingStreak}
                    </Text>
                ) : null}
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
                    <SafeToSpendRing progress={ringProgress} tone={ringTone}>
                        <ScrollView
                            ref={scrollRef}
                            horizontal
                            directionalLockEnabled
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
                                    <Text style={styles.pageCaption} numberOfLines={1}>{p.label}</Text>
                                    {p.sublabel ? (
                                        <Text style={styles.pageSublabel} numberOfLines={1}>{p.sublabel}</Text>
                                    ) : null}
                                    {isBalanceHidden ? (
                                        <View style={styles.hiddenInRing}>
                                            <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                        </View>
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
                    </SafeToSpendRing>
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
            ) : (
                <SafeToSpendRing progress={ringProgress} tone={ringTone}>
                    {isBalanceHidden ? (
                        <View style={styles.hiddenInRing}>
                            <HiddenAmount currencyCode={currencyCode} variant="hero" />
                        </View>
                    ) : (
                        <Animated.Text
                            style={[
                                styles.safeToSpendAmount,
                                { color: displayedAmount < 0 ? '#EF4444' : amountColor },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.4}
                        >
                            {formatMoney(displayedAmount, currencyCode as CurrencyCode)}
                        </Animated.Text>
                    )}
                    {!isStretchMode && (dailyBudget ?? 0) > 0 ? (
                        <Text style={styles.ringCaption} numberOfLines={1}>
                            {'of '}{formatMoney(dailyBudget as number, currencyCode as CurrencyCode)}{'/day'}
                        </Text>
                    ) : null}
                </SafeToSpendRing>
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
    loggingStreakChip: {
        fontSize: 11,
        color: '#F59E0B',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textTransform: 'none',
        letterSpacing: 0,
    },
    pageScroll: {
        // ScrollView is greedy in RN new arch and ignores `height` style —
        // use flexGrow/flexShrink: 0 + height to actually constrain it.
        flexGrow: 0,
        flexShrink: 0,
        height: 72,
    },
    pageScrollInner: {
        alignItems: 'center',
    },
    pageItem: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        height: 72,
    },
    pageCaption: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        marginBottom: 2,
        maxWidth: RING_INNER_WIDTH - 16,
    },
    pageSublabel: {
        fontSize: 9,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginBottom: 2,
        maxWidth: RING_INNER_WIDTH - 16,
    },
    dotsRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 2,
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
        fontSize: 34,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
        // Explicit lineHeight prevents adjustsFontSizeToFit from reserving
        // outsized vertical space during the layout pass on iOS.
        lineHeight: 40,
        letterSpacing: -0.5,
        maxWidth: RING_INNER_WIDTH - 8,
        textAlign: 'center',
    },
    ringWrap: {
        width: RING_SIZE,
        height: RING_SIZE,
        marginBottom: 6,
    },
    ringSvg: {
        transform: [{ rotate: '-90deg' }],
    },
    ringCenter: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ringCaption: {
        fontSize: 11.5,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
        marginTop: 3,
        maxWidth: RING_INNER_WIDTH - 12,
    },
    // The hero HiddenAmount bar is sized for the old 64px layout — scale it
    // down to sit inside the ring instead of restyling the shared component.
    hiddenInRing: {
        transform: [{ scale: 0.55 }],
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
