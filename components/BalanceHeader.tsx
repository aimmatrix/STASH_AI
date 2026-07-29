import AsyncStorage from '@react-native-async-storage/async-storage';
import { Eye, EyeOff, Minus, Pencil, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import { Text } from './Text';
import { formatMoney, formatMoneyAnyCurrency, type CurrencyCode } from '../constants/Currencies';
import { HiddenAmount } from './HiddenAmount';
import { SafeToSpendBreakdown } from './SafeToSpendBreakdown';
import type { GoalReserveResult } from '../lib/goalReserve';
import { useTranslation } from '../context/LanguageContext';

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

type RingTone = 'ok' | 'warn' | 'low' | 'zero';

const RING_TONE_COLORS: Record<RingTone, { from: string; to: string; text: string }> = {
    ok: { from: '#0B8C63', to: '#34D8A4', text: '#10B981' },
    warn: { from: '#B45309', to: '#FBBF24', text: '#FBBF24' },
    low: { from: '#7F1D1D', to: '#EF4444', text: '#EF4444' },
    // Exactly "at today's limit" (safe-to-spend === 0): grey empty ring + amber
    // text. Communicates "you're at the line" without the emerald-on-empty lie.
    zero: { from: '#4B5563', to: '#6B7280', text: '#9CA3AF' },
};

// Per-account "identity" ring: a full, non-draining ring whose SOLID colour
// encodes the account kind. Deliberately outside the emerald/amber/red gauge
// family so a full account ring never reads as "100% good" or as an alarm.
const ACCOUNT_RING_COLORS: Record<string, string> = {
    CREDIT_CARD: '#A78BFA', // violet
    TRANSACTION: '#38BDF8', // sky
    SAVINGS: '#2DD4BF', // teal
};
const ACCOUNT_RING_FALLBACK = '#38BDF8';
const RING_OVERDRAWN = '#F87171';
const RING_HIDDEN = '#4B5563';

const TYPE_WORD: Record<string, string> = {
    CREDIT_CARD: 'Card',
    TRANSACTION: 'Current',
    SAVINGS: 'Savings',
};

function ringToneFor(progress: number, negative: boolean): RingTone {
    if (negative || progress < RING_LOW_BELOW) return 'low';
    if (progress < RING_WARN_BELOW) return 'warn';
    return 'ok';
}

// Text colour for a Total (budget) figure, computed PER PAGE — never from the
// live ring tone, so an off-screen Total page keeps its correct colour while an
// account page is the active one (all pager pages render simultaneously).
function totalTextColor(amount: number, dailyBudget: number, isStretch: boolean): string {
    if (amount < 0) return '#EF4444';
    if (amount === 0) return '#FBBF24';
    const p = isStretch ? 1 : (dailyBudget > 0 ? amount / dailyBudget : 1);
    if (p < RING_LOW_BELOW) return '#EF4444';
    if (p < RING_WARN_BELOW) return '#FBBF24';
    return '#10B981';
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function SafeToSpendRing({
    progress,
    tone,
    solidColor,
    children,
}: {
    /** 0..1 — fraction of the daily budget still left. */
    progress: number;
    tone: RingTone;
    /** When set, the ring is a flat solid colour (account identity / hidden)
     *  instead of the draining tone gradient. */
    solidColor?: string;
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

    const stroke = solidColor ?? `url(#stsRingGrad-${tone})`;

    return (
        <View style={styles.ringWrap}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 160 160" style={styles.ringSvg}>
                {solidColor ? null : (
                    <Defs>
                        {/* Keyed by tone so the gradient defs re-register when the
                            tier changes — react-native-svg caches by id. */}
                        <SvgLinearGradient id={`stsRingGrad-${tone}`} x1="0" y1="0" x2="1" y2="1">
                            <Stop offset="0" stopColor={RING_TONE_COLORS[tone].from} />
                            <Stop offset="1" stopColor={RING_TONE_COLORS[tone].to} />
                        </SvgLinearGradient>
                    </Defs>
                )}
                <Circle cx="80" cy="80" r={RING_RADIUS} fill="none" stroke="#1F2937" strokeWidth={RING_STROKE} />
                <AnimatedCircle
                    cx="80"
                    cy="80"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={stroke}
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
    /** 'total' = home-currency budget page; 'account' = a linked account. */
    kind: 'total' | 'account';
    /** ISO 4217 the `amount` is denominated in (home currency for the total). */
    currency: string;
    accountType?: 'CREDIT_CARD' | 'TRANSACTION' | 'SAVINGS';
    /** Signed raw balance / available-credit in major units (account pages). */
    balanceMajor?: number;
    /** True when the account's own balance is below zero (overdrawn / over limit). */
    isNegativeBalance?: boolean;
    /** Days the balance is spread over for the per-day figure. */
    spreadDays?: number;
    /** @deprecated no longer rendered — kept for back-compat. */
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
    /** Flanking hero actions (customize / reports) — same row as the label. */
    leftAction?: React.ReactNode;
    rightAction?: React.ReactNode;
    /**
     * Priority-weighted per-target reservation from lib/goalReserve.ts. When
     * present with at least one line, the safe-to-spend figure becomes tappable
     * and expands to explain itself. Omit to keep the plain, inert hero.
     */
    goalReserve?: GoalReserveResult | null;
    /** True when the user has adopted the reserved figure as their basis. */
    reserveBasisConfirmed?: boolean;
    /** Fired only from the explicit confirm inside the expanded panel — never
     *  from the expand tap itself. Changing the user's money basis is a
     *  deliberate act, not a side effect of looking at it. */
    onConfirmReserveBasis?: () => void;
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
    leftAction,
    rightAction,
    goalReserve,
    reserveBasisConfirmed = false,
    onConfirmReserveBasis,
}: BalanceHeaderProps) => {
    const [isBalanceHidden, setIsBalanceHidden] = useState(false);
    const [pageIdx, setPageIdx] = useState(0);
    const scrollRef = useRef<ScrollView | null>(null);
    // Expansion state lives HERE, inside the memoised header — lifting it to
    // the dashboard would re-render every widget on each expand/collapse and
    // trip the renderStorm tripwire.
    const [isExpanded, setIsExpanded] = useState(false);
    const [reduceMotion, setReduceMotion] = useState(false);
    const { t } = useTranslation();

    const canExpand = !!goalReserve && goalReserve.lines.length > 0 && !isBalanceHidden;

    useEffect(() => {
        let alive = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .then(v => { if (alive) setReduceMotion(v); })
            .catch(() => {});
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
        return () => { alive = false; sub?.remove?.(); };
    }, []);

    // Hiding the balance, or losing the reserve entirely, must not strand the
    // card in an expanded state describing figures that are no longer shown.
    useEffect(() => {
        if (!canExpand && isExpanded) setIsExpanded(false);
    }, [canExpand, isExpanded]);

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

    // The ring's meaning is chosen by the CURRENT page's KIND — never by
    // dividing one page's metric by another's denominator:
    //   • Total page  → draining budget gauge (gradient, emerald→amber→red).
    //   • Account page → full, non-draining SOLID identity ring (type colour /
    //     red when overdrawn) — it makes no progress claim.
    //   • Balance hidden → flat grey ring so colour can't leak state.
    const current = pagerActive && pages ? pages[pageIdx] : null;
    const currentKind: 'total' | 'account' = current?.kind ?? 'total';

    let ringProgress: number;
    let ringTone: RingTone = 'ok';
    let ringSolid: string | undefined;
    if (isBalanceHidden) {
        ringProgress = 1;
        ringSolid = RING_HIDDEN;
    } else if (currentKind === 'account' && current) {
        ringProgress = 1;
        ringSolid = current.isNegativeBalance
            ? RING_OVERDRAWN
            : (ACCOUNT_RING_COLORS[current.accountType ?? ''] ?? ACCOUNT_RING_FALLBACK);
    } else {
        // Total budget gauge (also the no-linked-accounts single view).
        const amt = current?.amount ?? safeToSpend;
        if (isStretchMode) {
            ringProgress = 1;
            ringTone = 'ok';
        } else if (amt < 0) {
            ringProgress = 0;
            ringTone = 'low';
        } else if (amt === 0) {
            ringProgress = 0;
            ringTone = 'zero';
        } else {
            ringProgress = Math.min(1, Math.max(0, (dailyBudget ?? 0) > 0 ? amt / (dailyBudget as number) : 1));
            ringTone = ringToneFor(ringProgress, false);
        }
    }

    // Per-page text colour — resolved independently for every page so an
    // off-screen page keeps the right colour during a swipe.
    const pageAmountColor = (p: SafeToSpendPage): string => {
        if (p.kind === 'account') {
            if (p.isNegativeBalance) return RING_OVERDRAWN;
            return p.amount === 0 ? '#9CA3AF' : '#E8EDF4';
        }
        return totalTextColor(p.amount, dailyBudget ?? 0, !!isStretchMode);
    };

    // Full spoken description of a page (audit F14): VoiceOver/TalkBack users
    // previously heard a bare number with no metric, context or units.
    const pageA11yLabel = (p: SafeToSpendPage, idx: number): string => {
        const position = pages && pages.length > 1 ? `, page ${idx + 1} of ${pages.length}` : '';
        if (isBalanceHidden) return `${p.label}, balance hidden${position}`;
        if (p.kind === 'account') {
            const amountSpoken = p.isNegativeBalance
                ? formatMoneyAnyCurrency(p.balanceMajor ?? 0, p.currency)
                : formatMoneyAnyCurrency(p.amount, p.currency);
            if (p.accountType === 'CREDIT_CARD') {
                return p.isNegativeBalance
                    ? `${p.label}, over limit by ${amountSpoken}${position}`
                    : `${p.label}, available credit ${amountSpoken} — borrowing capacity, not money you can spend${position}`;
            }
            return p.isNegativeBalance
                ? `${p.label}, overdrawn by ${amountSpoken}${position}`
                : `${p.label}, ${amountSpoken} per day, balance spread over ${p.spreadDays ?? 1} remaining day${(p.spreadDays ?? 1) === 1 ? '' : 's'}${position}`;
        }
        const amountSpoken = formatMoney(p.amount, currencyCode as CurrencyCode);
        const ofAllowance = !isStretchMode && (dailyBudget ?? 0) > 0
            ? ` of ${formatMoney(dailyBudget as number, currencyCode as CurrencyCode)} daily limit`
            : '';
        return `${isStretchMode ? 'Stretch per day' : 'Daily safe to spend'}, ${amountSpoken}${ofAllowance}${position}`;
    };

    const updatePageFromOffset = (offsetX: number) => {
        const lastIdx = (pages?.length ?? 1) - 1;
        const idx = Math.min(Math.max(Math.round(offsetX / Math.max(pageWidth, 1)), 0), lastIdx);
        setPageIdx((prev) => {
            if (prev === idx) return prev;
            // Swipes move focus without an accessibility event — announce the
            // newly visible page so non-sighted users know what changed.
            const page = pages?.[idx];
            if (page) AccessibilityInfo.announceForAccessibility(pageA11yLabel(page, idx));
            return idx;
        });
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
        const page = pages?.[clamped];
        if (clamped !== pageIdx && page) {
            AccessibilityInfo.announceForAccessibility(pageA11yLabel(page, clamped));
        }
        setPageIdx(clamped);
        scrollRef.current?.scrollTo({ x: clamped * pageWidth, animated: true });
    };

    const displayedAmount = pagerActive && pages ? pages[pageIdx]?.amount ?? safeToSpend : safeToSpend;

    return (
        <View style={styles.container}>
            <View style={styles.safeToSpendRow}>
                <View style={styles.sideSlot}>
                    {leftAction ?? <View style={styles.sideSlotPlaceholder} />}
                </View>
                <View style={styles.labelGroup}>
                    <Text style={styles.safeToSpendLabel}>
                        {/* A credit-card page is NOT safe-to-spend: available
                            credit is borrowing headroom, and titling it "Daily
                            Safe to Spend" framed debt capacity as an allowance
                            (audit F2). The header follows the active page. */}
                        {current?.kind === 'account' && current.accountType === 'CREDIT_CARD'
                            ? 'Available Credit'
                            : isStretchMode ? 'Stretch / day' : 'Daily Safe to Spend'}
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
                <View style={styles.sideSlot}>
                    {rightAction ?? <View style={styles.sideSlotPlaceholder} />}
                </View>
            </View>

            {pagerActive && pages ? (
                <>
                    <SafeToSpendRing progress={ringProgress} tone={ringTone} solidColor={ringSolid}>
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
                            {pages.map((p, pageIndex) => {
                                const isTot = p.kind !== 'account';
                                // Overdrawn accounts show their REAL signed balance,
                                // not the clamped max(0,…) per-day figure.
                                const overdrawn = !isTot && !!p.isNegativeBalance;
                                const displayValue = overdrawn ? (p.balanceMajor ?? 0) : p.amount;
                                // NON-NEGOTIABLE: account pages format in their OWN
                                // currency; only the Total uses the home currency.
                                const formatted = isTot
                                    ? formatMoney(displayValue, currencyCode as CurrencyCode)
                                    : formatMoneyAnyCurrency(displayValue, p.currency);
                                const chipColor = p.isNegativeBalance
                                    ? RING_OVERDRAWN
                                    : (ACCOUNT_RING_COLORS[p.accountType ?? ''] ?? ACCOUNT_RING_FALLBACK);
                                return (
                                    <View
                                        key={p.id}
                                        style={[styles.pageItem, { width: pageWidth }]}
                                        accessible={true}
                                        accessibilityLabel={pageA11yLabel(p, pageIndex)}
                                    >
                                        <Text style={styles.pageCaption} numberOfLines={1}>{p.label}</Text>
                                        {isBalanceHidden ? (
                                            <View style={styles.hiddenInRing}>
                                                <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                            </View>
                                        ) : (
                                            <Pressable
                                                // Only the home-currency Total is explained by the
                                                // target reserve; account pages show a raw balance
                                                // that targets have no claim on.
                                                onPress={isTot && canExpand ? () => setIsExpanded(v => !v) : undefined}
                                                disabled={!(isTot && canExpand)}
                                                hitSlop={10}
                                                accessibilityRole={isTot && canExpand ? 'button' : undefined}
                                                accessibilityState={isTot && canExpand ? { expanded: isExpanded } : undefined}
                                                accessibilityHint={isTot && canExpand ? t('sts_expand_hint') : undefined}
                                            >
                                                <Animated.Text
                                                    // Keyed by content: see the note on the
                                                    // single-page amount below — an in-place swap
                                                    // under adjustsFontSizeToFit + a fixed
                                                    // lineHeight over-shrinks and never recovers.
                                                    key={formatted}
                                                    style={[
                                                        isTot ? styles.safeToSpendAmount : styles.pageAmountAccount,
                                                        { color: pageAmountColor(p) },
                                                    ]}
                                                    numberOfLines={1}
                                                    adjustsFontSizeToFit
                                                    minimumFontScale={0.35}
                                                >
                                                    {formatted}
                                                </Animated.Text>
                                            </Pressable>
                                        )}
                                        {isTot ? (
                                            (!isStretchMode && (dailyBudget ?? 0) > 0 && !isBalanceHidden) ? (
                                                <Text style={styles.ringCaption} numberOfLines={1}>
                                                    {'of '}{formatMoney(dailyBudget as number, currencyCode as CurrencyCode)}{'/day'}
                                                </Text>
                                            ) : null
                                        ) : (
                                            <View style={styles.pageChipRow}>
                                                <View style={[styles.chipDot, { backgroundColor: chipColor }]} />
                                                <Text style={styles.pageMeta} numberOfLines={1}>
                                                    {p.isNegativeBalance
                                                        ? (p.accountType === 'CREDIT_CARD' ? 'Over limit' : 'Overdrawn')
                                                        : p.accountType === 'CREDIT_CARD'
                                                            ? `Credit you can borrow · ${p.currency}`
                                                            : `${TYPE_WORD[p.accountType ?? ''] ?? 'Account'} · ${p.currency}`}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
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
                    {/* One shared footnote explains the per-day metric once,
                        instead of repeating it on every account page. */}
                    {current?.kind === 'account' && !current?.isNegativeBalance && !isBalanceHidden ? (
                        <Text style={styles.pagerFootnote} numberOfLines={1}>
                            {`Balance ÷ ${current.spreadDays ?? 1} day${(current.spreadDays ?? 1) === 1 ? '' : 's'} remaining`}
                        </Text>
                    ) : null}
                </>
            ) : (
                <SafeToSpendRing progress={ringProgress} tone={ringTone} solidColor={ringSolid}>
                    {isBalanceHidden ? (
                        <View style={styles.hiddenInRing}>
                            <HiddenAmount currencyCode={currencyCode} variant="hero" />
                        </View>
                    ) : (
                        <Pressable
                            onPress={canExpand ? () => setIsExpanded(v => !v) : undefined}
                            disabled={!canExpand}
                            hitSlop={10}
                            accessibilityRole={canExpand ? 'button' : undefined}
                            accessibilityState={canExpand ? { expanded: isExpanded } : undefined}
                            accessibilityHint={canExpand ? t('sts_expand_hint') : undefined}
                            accessibilityLabel={pageA11yLabel(
                                { id: 'total', kind: 'total', label: 'Total', amount: displayedAmount, currency: currencyCode },
                                0,
                            )}
                        >
                            <Animated.Text
                                // RN 0.81 Fabric: an adjustsFontSizeToFit Text with a
                                // fixed lineHeight over-shrinks past minimumFontScale
                                // when its content changes IN PLACE, and never recovers.
                                // Confirming the reserved basis swaps this number in
                                // place, so the Text is keyed by its content to force a
                                // fresh instance and a clean measure pass. Height is
                                // held by the fixed-size ring around it.
                                key={formatMoney(displayedAmount, currencyCode as CurrencyCode)}
                                style={[
                                    styles.safeToSpendAmount,
                                    { color: totalTextColor(displayedAmount, dailyBudget ?? 0, !!isStretchMode) },
                                ]}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.4}
                            >
                                {formatMoney(displayedAmount, currencyCode as CurrencyCode)}
                            </Animated.Text>
                        </Pressable>
                    )}
                    {!isStretchMode && (dailyBudget ?? 0) > 0 && !isBalanceHidden ? (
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

            {canExpand && goalReserve ? (
                <SafeToSpendBreakdown
                    expanded={isExpanded}
                    reserve={goalReserve}
                    currencyCode={currencyCode}
                    allowancePerDay={dailyBudget ?? 0}
                    basisConfirmed={reserveBasisConfirmed}
                    onConfirm={() => onConfirmReserveBasis?.()}
                    reduceMotion={reduceMotion}
                />
            ) : null}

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
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    onPress={onEditWallet}
                    style={styles.editBtn}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Edit wallet balance"
                >
                    <Pencil size={16} color="#9CA3AF" />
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
        alignSelf: 'stretch',
        marginBottom: 24,
    },
    safeToSpendRow: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'stretch',
        marginBottom: 8,
        minHeight: 40,
    },
    sideSlot: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    sideSlotPlaceholder: {
        width: 40,
        height: 40,
    },
    labelGroup: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 8,
        minHeight: 40,
    },
    safeToSpendLabel: {
        color: '#CCCCCC',
        fontSize: 16,
        lineHeight: 20,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
    },
    trendBadge: {
        padding: 4,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    eyeBtn: {
        width: 28,
        height: 28,
        alignItems: 'center',
        justifyContent: 'center',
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
        // Brighter than the muted grey — the account name / anchor label is the
        // identity focal point of the page.
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
        marginBottom: 2,
        maxWidth: RING_INNER_WIDTH - 16,
    },
    // Slightly smaller than the 34px Total amount so wide multi-currency values
    // ("€2,069.78", "−€15.29") fit inside the ring alongside the identity chip.
    pageAmountAccount: {
        fontSize: 30,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
        lineHeight: 36,
        letterSpacing: -0.5,
        maxWidth: RING_INNER_WIDTH - 8,
        textAlign: 'center',
    },
    pageChipRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        marginTop: 3,
        maxWidth: RING_INNER_WIDTH - 12,
    },
    // All-radius view (Fabric-safe) — tied to the ring colour so a swipe is
    // colour-coded top (ring) and bottom (dot).
    chipDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
    },
    pageMeta: {
        fontSize: 9.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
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
    // Sits below the dots, OUTSIDE the ring, so it never crowds the 3 rows
    // inside the medallion.
    pagerFootnote: {
        fontSize: 10.5,
        color: '#64748B',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
        marginBottom: 8,
        textAlign: 'center',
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
