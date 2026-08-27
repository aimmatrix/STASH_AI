import AsyncStorage from '@react-native-async-storage/async-storage';
import { Eye, EyeOff, Minus, Pencil, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, LayoutAnimation, NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, formatMoneyAnyCurrency, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { translateUiString } from '../lib/i18n/translationStore';
import { refreshWidgetSnapshot } from '../lib/widgetSnapshot';
import { HiddenAmount } from './HiddenAmount';
import { STSRing } from './STSRing';
import type { GoalReserveLine } from '../lib/goalReserve';

const BALANCE_HIDDEN_KEY = 'balance_hidden';

// ── Hero: the draining ring, restored 2026-08-27 ─────────────────────────────
// Budget/Total pages wrap the number in a ring that depletes as the daily
// allowance is spent; linked-account pages keep the number-only layout (their
// per-day spread is a different envelope, not an allowance to drain). Color
// appears when something needs attention — green on a calm day, amber as the
// allowance runs low, red when it's gone or negative.
//
// Tier thresholds — fractions of the FULL daily allowance remaining.
const WARN_BELOW = 0.4;
const LOW_BELOW = 0.15;

// Ring diameters: the standalone hero vs the (shorter) pager pages.
const RING_SIZE = 210;
const PAGER_RING_SIZE = 168;

// Fixed ring-center font — adjustsFontSizeToFit collapses to a speck inside
// the paged ScrollView (Fabric over-shrink survives even the fixed-wrapper
// workaround there), so the size is picked in plain JS from the string length
// against the ring's inner chord. JetBrains Mono is ~0.62em per glyph.
function ringFontSize(formatted: string, ringSize: number): number {
    const inner = ringSize * 0.7;
    return Math.max(15, Math.min(36, Math.floor(inner / (0.62 * Math.max(formatted.length, 1)))));
}

// Neutral hero number — deliberately NOT green: color is reserved for states
// that need attention, so a calm day is calm.
const AMOUNT_NEUTRAL = '#F5F3EE';
const AMOUNT_WARN = '#FBBF24';
const AMOUNT_LOW = '#EF4444';
const AMOUNT_ZERO = '#9CA3AF';

// Per-account identity colours (dot next to the account meta line). Deliberately
// outside the amber/red attention family so an account page never reads as an
// alarm just for being a card.
const ACCOUNT_COLORS: Record<string, string> = {
    CREDIT_CARD: '#A78BFA', // violet
    TRANSACTION: '#38BDF8', // sky
    SAVINGS: '#2DD4BF', // teal
};
const ACCOUNT_FALLBACK = '#38BDF8';
const OVERDRAWN = '#F87171';

const TYPE_WORD: Record<string, string> = {
    CREDIT_CARD: 'Card',
    TRANSACTION: 'Current',
    SAVINGS: 'Savings',
};

// Text colour for a Total (budget) figure, computed PER PAGE — never from the
// live page state, so an off-screen Total page keeps its correct colour while
// an account page is the active one (all pager pages render simultaneously).
function totalTextColor(amount: number, dailyBudget: number, isStretch: boolean): string {
    if (amount < 0) return AMOUNT_LOW;
    if (amount === 0) return AMOUNT_ZERO;
    const p = isStretch ? 1 : (dailyBudget > 0 ? amount / dailyBudget : 1);
    if (p < LOW_BELOW) return AMOUNT_LOW;
    if (p < WARN_BELOW) return AMOUNT_WARN;
    return AMOUNT_NEUTRAL;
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
    /** Bank-native pots folded under this current account (same-connection
     *  SAVINGS sub-accounts, e.g. Monzo pots). */
    potsNote?: { amount: number; count: number; currency: string };
    /** @deprecated no longer rendered — kept for back-compat. */
    sublabel?: string;
}

interface BalanceHeaderProps {
    safeToSpend: number;
    walletBalance: number;
    /** Shown in the muted "Total Balance" row — defaults to walletBalance */
    heroBalanceAmount?: number;
    /** Full daily allowance (major units / day) — drives the attention tiers. */
    dailyBudget?: number;
    currencyCode: string;
    onEditWallet: () => void;
    yesterdaySafeToSpend?: number;
    isStretchMode?: boolean;
    stretchHorizonDays?: number;
    /** When set with 2+ entries, safe-to-spend becomes a horizontal pager. */
    safeToSpendPages?: SafeToSpendPage[];
    /** Current logging streak count. Chip shown when >= 2. */
    loggingStreak?: number;
    /** Tomorrow's per-day allowance from deriveSafeToSpend (null = new cycle
     *  tomorrow). Drives the quiet "from tomorrow" note on spent-out days —
     *  the replacement for the deleted overspend alert: the plan adjusting IS
     *  the consequence, so the hero states the adjustment and nothing else. */
    projectedTomorrowAllowance?: number | null;
    /** Days left in the pay cycle INCLUDING today (payCycle.daysRemaining). */
    payCycleDaysRemaining?: number;
    /** Flanking hero actions (customize / reports) — same row as the label. */
    leftAction?: React.ReactNode;
    rightAction?: React.ReactNode;
    /** Spotlight target for the first-run tour — the safe-to-spend ring. */
    ringRef?: React.Ref<View>;
    /** Per-goal daily savings reservations from deriveSafeToSpend.
     *  Rendered as a quiet collapsible line below the hero when the total
     *  reservedPerDay > 0 and we are on the normal safe-to-spend view (not
     *  credit-card or stretch modes). */
    goalReserveLines?: GoalReserveLine[];
}

const BalanceHeaderImpl = ({
    safeToSpend,
    walletBalance,
    heroBalanceAmount,
    dailyBudget,
    currencyCode,
    onEditWallet,
    yesterdaySafeToSpend,
    isStretchMode,
    stretchHorizonDays = 30,
    safeToSpendPages,
    loggingStreak,
    projectedTomorrowAllowance,
    payCycleDaysRemaining,
    leftAction,
    rightAction,
    ringRef,
    goalReserveLines,
}: BalanceHeaderProps) => {
    const [isBalanceHidden, setIsBalanceHidden] = useState(false);
    const [pageIdx, setPageIdx] = useState(0);
    const scrollRef = useRef<ScrollView | null>(null);
    const [goalReserveExpanded, setGoalReserveExpanded] = useState(false);
    // Full-width pager pages (the ring's 150px inner width is gone). Seeded
    // from the window and corrected by onLayout so orientation/tablet widths
    // stay honest.
    const [pageWidth, setPageWidth] = useState(() => Dimensions.get('window').width - 48);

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
        // The home-screen widget must follow the eye NOW — waiting for the
        // next dashboard derivation left real figures on the widget after the
        // user asked the app to hide them (widget-audit B2).
        void refreshWidgetSnapshot();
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

    const current = pagerActive && pages ? pages[pageIdx] : null;
    const currentKind: 'total' | 'account' = current?.kind ?? 'total';

    // Per-page text colour — resolved independently for every page so an
    // off-screen page keeps the right colour during a swipe.
    const pageAmountColor = (p: SafeToSpendPage): string => {
        if (p.kind === 'account') {
            if (p.isNegativeBalance) return OVERDRAWN;
            return p.amount === 0 ? AMOUNT_ZERO : '#E8EDF4';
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

    const onHeroLayout = (e: { nativeEvent: { layout: { width: number } } }) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== pageWidth) {
            setPageWidth(w);
            // Keep the current page aligned under the new page width — a paged
            // ScrollView doesn't re-snap on its own when page size changes.
            requestAnimationFrame(() => {
                scrollRef.current?.scrollTo({ x: pageIdx * w, animated: false });
            });
        }
    };

    const displayedAmount = pagerActive && pages ? pages[pageIdx]?.amount ?? safeToSpend : safeToSpend;

    // Spent-out day → quiet forward-looking note. This replaced the blocking
    // "you went over" alert: the allowance auto-rebases (deriveSafeToSpend),
    // so the honest message is the new number, stated once, with no verdict
    // attached. Shown on the single-account hero AND the pager's TOTAL page —
    // safeToSpendDisplayTotal IS the sts envelope (useDashboardData), and the
    // deleted alert fired for linked-account users too, so excluding the pager
    // would silently drop the whole cohort's replacement. Account pages keep
    // it hidden: their per-day spread is a different envelope.
    const onEnvelopePage = !pagerActive || current?.kind === 'total';
    const showAdjustedNote =
        !isBalanceHidden &&
        onEnvelopePage &&
        safeToSpend <= 0 &&
        (dailyBudget ?? 0) > 0 &&
        projectedTomorrowAllowance != null &&
        projectedTomorrowAllowance > 0;
    const adjustedNoteOpacity = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        Animated.timing(adjustedNoteOpacity, {
            toValue: showAdjustedNote ? 1 : 0,
            duration: 450,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [showAdjustedNote, adjustedNoteOpacity]);
    let adjustedNoteText: string | null = null;
    if (showAdjustedNote) {
        // Pre-translate the template, then substitute — components/Text only
        // matches exact keys, so an interpolated string must arrive finished.
        // LRI/PDI isolates keep the amount intact inside RTL prose (Arabic
        // currency-bidi gotcha).
        const amount = formatIsolatedAmount(
            '', formatMoney(projectedTomorrowAllowance as number, currencyCode as CurrencyCode));
        const tomorrowDays = (payCycleDaysRemaining ?? 0) - 1;
        adjustedNoteText = !isStretchMode && tomorrowDays >= 2
            ? translateUiString('From tomorrow: {amount}/day for the next {days} days')
                .replace('{amount}', amount)
                .replace('{days}', String(tomorrowDays))
            : translateUiString('From tomorrow: {amount}/day').replace('{amount}', amount);
    }

    // Shown under the number on the daily-envelope view. Skipped in stretch
    // mode (the "Available ÷ N days" subtitle carries that) and when spent out
    // (the adjusted note IS the message).
    const showDailyCaption = !isStretchMode && (dailyBudget ?? 0) > 0 && !isBalanceHidden;

    // Account-page number. Deliberately does NOT use adjustsFontSizeToFit: on
    // Fabric the auto-fit collapsed the figure to a speck inside the paged
    // ScrollView (the over-shrink gotcha survives even the fixed-height-wrapper
    // + keyed-Text workaround there). 34px mono fits every realistic account
    // figure at full page width; anything longer ellipsizes rather than
    // vanishing.
    const heroNumber = (formatted: string, color: string, a11y?: string) => (
        <View style={styles.amountWrapCompact}>
            <Text
                key={formatted}
                style={[styles.heroAmountCompact, { color }]}
                numberOfLines={1}
                accessibilityLabel={a11y}
            >
                {formatted}
            </Text>
        </View>
    );

    // Ring-center number — fixed font size chosen in JS (see ringFontSize).
    const ringHero = (formatted: string, color: string, ringSize: number, a11y?: string) => {
        const fs = ringFontSize(formatted, ringSize);
        return (
            <Text
                key={formatted}
                style={[styles.ringAmount, { color, fontSize: fs, lineHeight: Math.round(fs * 1.2) }]}
                numberOfLines={1}
                accessibilityLabel={a11y}
            >
                {formatted}
            </Text>
        );
    };

    const heroTitle = current?.kind === 'account' && current.accountType === 'CREDIT_CARD'
        ? 'Available Credit'
        : isStretchMode ? 'Stretch / day' : 'Daily Safe to Spend';

    return (
        <View style={styles.container}>
            <View style={styles.safeToSpendRow}>
                <View style={styles.sideSlot}>
                    {leftAction ?? <View style={styles.sideSlotPlaceholder} />}
                </View>
                <View style={styles.labelGroup}>
                    {/* A credit-card page is NOT safe-to-spend: available credit
                        is borrowing headroom, and titling it "Daily Safe to
                        Spend" framed debt capacity as an allowance (audit F2).
                        The header follows the active page. Rendered as a small
                        eyebrow — the number is the headline now. */}
                    <Text style={styles.safeToSpendLabel}>{heroTitle}</Text>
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
                            <TrendIcon size={12} color={trendColor} strokeWidth={3} />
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
                    <View ref={ringRef} collapsable={false} style={styles.heroBlock} onLayout={onHeroLayout}>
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
                                    ? OVERDRAWN
                                    : (ACCOUNT_COLORS[p.accountType ?? ''] ?? ACCOUNT_FALLBACK);
                                return (
                                    <View
                                        key={p.id}
                                        style={[styles.pageItem, { width: pageWidth }]}
                                        accessible={true}
                                        accessibilityLabel={pageA11yLabel(p, pageIndex)}
                                    >
                                        <Text style={styles.pageCaption} numberOfLines={1}>{p.label}</Text>
                                        {isTot ? (
                                            <>
                                                <STSRing
                                                    remaining={p.amount}
                                                    dailyAllowance={dailyBudget ?? 0}
                                                    neutral={!!isStretchMode || isBalanceHidden}
                                                    size={PAGER_RING_SIZE}
                                                    strokeWidth={10}
                                                >
                                                    {isBalanceHidden ? (
                                                        <View style={styles.hiddenHero}>
                                                            <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                                        </View>
                                                    ) : (
                                                        ringHero(formatted, pageAmountColor(p), PAGER_RING_SIZE)
                                                    )}
                                                </STSRing>
                                                {showDailyCaption ? (
                                                    <Text style={styles.heroCaption} numberOfLines={1}>
                                                        left today · resets at midnight
                                                    </Text>
                                                ) : null}
                                            </>
                                        ) : (
                                            <>
                                                {isBalanceHidden ? (
                                                    <View style={styles.hiddenHero}>
                                                        <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                                    </View>
                                                ) : (
                                                    heroNumber(formatted, pageAmountColor(p))
                                                )}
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
                                                {p.potsNote ? (
                                                    <Text style={styles.potsNote} numberOfLines={1}>
                                                        {`+${formatMoneyAnyCurrency(p.potsNote.amount, p.potsNote.currency)} set aside in ${p.potsNote.count} pot${p.potsNote.count === 1 ? '' : 's'}`}
                                                    </Text>
                                                ) : null}
                                            </>
                                        )}
                                    </View>
                                );
                            })}
                        </ScrollView>
                    </View>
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
                <View style={styles.heroBlock}>
                    <View ref={ringRef} collapsable={false}>
                        <STSRing
                            remaining={displayedAmount}
                            dailyAllowance={dailyBudget ?? 0}
                            neutral={!!isStretchMode || isBalanceHidden}
                            size={RING_SIZE}
                        >
                            {isBalanceHidden ? (
                                <View style={styles.hiddenHero}>
                                    <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                </View>
                            ) : (
                                ringHero(
                                    formatMoney(displayedAmount, currencyCode as CurrencyCode),
                                    totalTextColor(displayedAmount, dailyBudget ?? 0, !!isStretchMode),
                                    RING_SIZE,
                                    pageA11yLabel(
                                        { id: 'total', kind: 'total', label: 'Total', amount: displayedAmount, currency: currencyCode },
                                        0,
                                    ),
                                )
                            )}
                        </STSRing>
                    </View>
                    {showDailyCaption ? (
                        <Text style={styles.heroCaption} numberOfLines={1}>
                            left today · resets at midnight
                        </Text>
                    ) : null}
                </View>
            )}

            {adjustedNoteText ? (
                <Animated.Text
                    style={[styles.adjustedNote, { opacity: adjustedNoteOpacity }]}
                    accessibilityLiveRegion="polite"
                >
                    {adjustedNoteText}
                </Animated.Text>
            ) : null}

            {isStretchMode && (
                <Text style={styles.stretchSubtitle}>
                    Available ÷ {stretchHorizonDays} days
                </Text>
            )}

            {/* Goal reserve — a quiet reassurance line, only on the normal
                safe-to-spend view: hidden in balance-hidden mode, credit-card
                page, stretch mode, and when there is nothing reserved. */}
            {(() => {
                if (isBalanceHidden) return null;
                if (isStretchMode) return null;
                // Credit-card active page: the hero title already changed; the
                // goal-reserve concept belongs to the budget envelope, not to
                // available credit.
                if (currentKind === 'account' && current?.accountType === 'CREDIT_CARD') return null;
                const lines = goalReserveLines ?? [];
                const totalReserved = lines.reduce((s, l) => s + l.reservedPerDay, 0);
                if (totalReserved <= 0) return null;

                const formattedTotal = formatMoney(totalReserved, currencyCode as CurrencyCode);

                const toggleExpanded = () => {
                    if (Platform.OS !== 'web') {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    }
                    setGoalReserveExpanded(prev => !prev);
                };

                // Show at most 3 lines, sorted by reservedPerDay desc (already
                // sorted from lib/goalReserve.ts).
                const visibleLines = lines.slice(0, 3);
                const extraCount = lines.length - visibleLines.length;

                return (
                    <View style={styles.goalReserveWrap}>
                        <Pressable
                            onPress={toggleExpanded}
                            hitSlop={8}
                            style={styles.goalReserveRow}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={
                                goalReserveExpanded
                                    ? translateUiString('Hide goal savings breakdown')
                                    : translateUiString('Show goal savings breakdown')
                            }
                        >
                            <Text style={styles.goalReserveText}>
                                {translateUiString('Saving')}{' '}{formattedTotal}/{translateUiString('day for your goals')}
                            </Text>
                            <Text style={styles.goalReserveChevron}>
                                {goalReserveExpanded ? '▲' : '▼'}
                            </Text>
                        </Pressable>
                        {goalReserveExpanded ? (
                            <View style={styles.goalReserveLines}>
                                {visibleLines.map(line => (
                                    <View key={line.goalId} style={styles.goalReserveLine}>
                                        <Text style={styles.goalReserveLineName} numberOfLines={1}>
                                            {line.name ?? translateUiString('Goal')}
                                        </Text>
                                        <Text style={styles.goalReserveLineAmount}>
                                            {formatMoney(line.reservedPerDay, currencyCode as CurrencyCode)}/{translateUiString('day')}
                                        </Text>
                                    </View>
                                ))}
                                {extraCount > 0 ? (
                                    <Text style={styles.goalReserveMore}>
                                        {translateUiString('and')} {extraCount} {translateUiString('more')}
                                    </Text>
                                ) : null}
                            </View>
                        ) : null}
                    </View>
                );
            })()}

            {/* Balance — a quiet text row, not a pill. It answers a question;
                it shouldn't compete with the number that answers THE question. */}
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
                    <Pencil size={14} color="#6B7280" />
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
        marginBottom: 2,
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
    // Eyebrow, not headline — the number below is the headline.
    safeToSpendLabel: {
        color: '#7C8AA0',
        fontSize: 11,
        lineHeight: 16,
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 2,
        textTransform: 'uppercase',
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
    heroBlock: {
        alignSelf: 'stretch',
        alignItems: 'center',
        paddingTop: 14,
        paddingBottom: 4,
    },
    pageScroll: {
        // ScrollView is greedy in RN new arch and ignores `height` style —
        // use flexGrow/flexShrink: 0 + height to actually constrain it.
        flexGrow: 0,
        flexShrink: 0,
        // Tall enough for caption + the pager ring + the "left today" caption;
        // account pages center their shorter stack in the same height.
        height: 212,
    },
    pageScrollInner: {
        alignItems: 'center',
    },
    pageItem: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        height: 212,
    },
    pageCaption: {
        fontSize: 11.5,
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
        marginBottom: 2,
        maxWidth: 300,
    },
    // Ring-center number — fontSize/lineHeight are set inline per value
    // (fixed, JS-computed; never adjustsFontSizeToFit inside the pager).
    ringAmount: {
        fontFamily: 'JetBrainsMono_700Bold',
        letterSpacing: -0.5,
        textAlign: 'center',
        maxWidth: '100%',
    },
    // Account pages: smaller figure so caption + number + identity meta stack
    // comfortably inside the fixed page height.
    amountWrapCompact: {
        height: 46,
        alignSelf: 'stretch',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
    },
    heroAmountCompact: {
        fontSize: 34,
        fontFamily: 'JetBrainsMono_700Bold',
        lineHeight: 42,
        letterSpacing: -0.5,
        textAlign: 'center',
        maxWidth: '100%',
    },
    heroCaption: {
        fontSize: 13.5,
        color: '#8493A8',
        fontFamily: 'Inter_500Medium',
        marginTop: 4,
    },
    pageChipRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        marginTop: 4,
        maxWidth: 320,
    },
    chipDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    pageMeta: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    potsNote: {
        fontSize: 11,
        color: '#6B9E85',
        fontFamily: 'Inter_500Medium',
        marginTop: 3,
    },
    dotsRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 6,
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
    pagerFootnote: {
        fontSize: 10.5,
        color: '#64748B',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
        marginBottom: 8,
        textAlign: 'center',
    },
    // HiddenAmount's hero bar was sized for the ring-era layout — scale to sit
    // in the new hero block instead of restyling the shared component.
    hiddenHero: {
        height: 62,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: 0.8 }],
    },
    stretchSubtitle: {
        color: '#8493A8',
        fontSize: 12.5,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
        marginBottom: 10,
    },
    // Constructive sky tone (operant-conditioning "negative" accent) — never
    // red/amber: the note is information about tomorrow, not a verdict on today.
    adjustedNote: {
        color: '#38BDF8',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
        marginTop: 2,
        marginBottom: 8,
    },
    rawBalanceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 8,
    },
    rawBalanceText: {
        color: '#66748C',
        fontSize: 12.5,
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
    // Goal reserve — borderless, quiet, collapsible.
    goalReserveWrap: {
        alignSelf: 'stretch',
        alignItems: 'center',
        marginBottom: 2,
        marginTop: 6,
    },
    goalReserveRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    goalReserveText: {
        color: '#6B9E85',
        fontSize: 12.5,
        fontFamily: 'Inter_500Medium',
    },
    goalReserveChevron: {
        color: '#4B5563',
        fontSize: 8,
        lineHeight: 12,
    },
    goalReserveLines: {
        alignSelf: 'stretch',
        paddingHorizontal: 24,
        paddingTop: 6,
        gap: 3,
    },
    goalReserveLine: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 2,
    },
    goalReserveLineName: {
        color: '#6B7280',
        fontSize: 11.5,
        fontFamily: 'Inter_400Regular',
        flex: 1,
        marginRight: 8,
    },
    goalReserveLineAmount: {
        color: '#6B7280',
        fontSize: 11.5,
        fontFamily: 'Inter_500Medium',
    },
    goalReserveMore: {
        color: '#4B5563',
        fontSize: 10.5,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 2,
    },
});
