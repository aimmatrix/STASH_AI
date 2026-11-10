import AsyncStorage from '@react-native-async-storage/async-storage';
import { isWhiteTheme } from '../lib/theme/applyTheme';
import { translateColor } from '../lib/theme/themeColors';
import { ChevronDown, ChevronRight, CircleAlert, Eye, EyeOff, Info, Minus, Pencil, TrendingDown, TrendingUp, WifiOff } from 'lucide-react-native';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { accountPagerPages, disambiguateAccountLabels, MAIN_ACCOUNT_PAGE_ID } from '../lib/accountPagerPages';
import { AccessibilityInfo, Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Pressable } from './Pressable';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import { CHROME_FONT_SCALE, cappedFontScale, FontScaleCap, MAX_FONT_SCALE } from './fontScaleCap';
import { Text } from './Text';
import { RollingMoney } from './RollingMoney';
import { formatMoney, formatMoneyAnyCurrency, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount, isolateName, stripIsolates } from '../lib/currencyBidi';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { formatDayMonth } from '../lib/plan/planMath';
import { formatStretchEndDate } from '../lib/stretchDateFormat';
import { refreshWidgetSnapshot } from '../lib/widgetSnapshot';
import { RING_OVERDRAWN, effectiveSafeToSpendColor, heroRingColor, safeToSpendTone, useSafeToSpendColor } from '../lib/safeToSpendColor';
import { useAppTheme } from '../lib/theme/appTheme';
import { HiddenAmount } from './HiddenAmount';
import type { GoalReserveLine } from '../lib/goalReserve';
import { allowanceTrend } from '../lib/allowanceTrend';
import type { HeroZeroState } from '../lib/safeToSpendBreakdown';
import type { HeroPlanLine } from '../lib/heroPlanLine';
import { accountWeekFigure, weekPaceBase, type LastWeekResult, type WeeklySafeToSpend } from '../lib/weeklySafeToSpend';
import { C, MONO } from './chat/chatTokens';
import { HeroPulseView, type HeroPulseStyle } from './plan/HeroPulse';
import { FOCUSED_HERO_TITLE } from '../lib/homeFocused';

// Re-exported for tests + widget parity (the source of truth is the lib).
export { heroRingColor };

const BALANCE_HIDDEN_KEY = 'balance_hidden';

/** Goal names are user data — clamped for display only, by CODE POINT so an
 *  emoji (the goal templates ship plenty) can't be cut in half. */
const GOAL_NAME_MAX = 20;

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
// One pager page (caption, figure, caption) at the default text size; scaled with the ring's capped text.
const PAGER_HEIGHT = 72;

// Colour tiers as the day's allowance drains — same ramp as the credit
// utilisation bar: calm emerald, amber warning, red when nearly (or fully)
// spent. Thresholds are fractions of the FULL daily allowance remaining.
const RING_WARN_BELOW = 0.4;
const RING_LOW_BELOW = 0.15;

type RingTone = 'ok' | 'warn' | 'low' | 'zero';
type ToneColors = { from: string; to: string; text: string };

// `ok` is the DEFAULT healthy ramp. A user-picked hero colour
// (lib/safeToSpendColor.ts) swaps only this entry at render time — the
// warn/low/zero tones are warnings and never customisable.
const RING_TONE_COLORS: Record<RingTone, ToneColors> = {
    ok: { from: '#0B8C63', to: '#34D8A4', text: '#10B981' },
    warn: { from: '#B45309', to: '#FBBF24', text: '#FBBF24' },
    low: { from: '#7F1D1D', to: '#EF4444', text: '#EF4444' },
    // Exactly "at today's limit" (safe-to-spend === 0): grey empty ring + amber
    // text. Communicates "you're at the line" without the emerald-on-empty lie.
    zero: { from: '#4B5563', to: '#6B7280', text: '#9CA3AF' },
};

// The account ring colour (heroRingColor) lives in lib/safeToSpendColor.ts
// so the home-screen widget shares it exactly.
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
export function totalTextColor(amount: number, dailyBudget: number, okText: string = RING_TONE_COLORS.ok.text): string {
    if (amount < 0) return '#EF4444';
    if (amount === 0) return '#FBBF24';
    const p = dailyBudget > 0 ? amount / dailyBudget : 1;
    if (p < RING_LOW_BELOW) return '#EF4444';
    if (p < RING_WARN_BELOW) return '#FBBF24';
    return okText;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function SafeToSpendRing({
    progress,
    tone,
    okTone,
    solidColor,
    ringRef,
    pulseStyle,
    children,
}: {
    /** 0..1 — fraction of the daily budget still left. */
    progress: number;
    tone: RingTone;
    /** Healthy-tone colours — the user's picked hero colour, else emerald.
     *  Required so a new call site can't silently render emerald. */
    okTone: ToneColors;
    /** When set, the ring is a flat solid colour (account identity / hidden)
     *  instead of the draining tone gradient. */
    solidColor?: string;
    /**
     * Measured by the first-run coach-mark tour. It spotlights the RING, not
     * the whole hero block — a hole around the hero would swallow the balance
     * pill, the side buttons and the pots line, and the "one hero moment" rule
     * says exactly one thing may be lit. RING_SIZE is square, so the padded
     * cutout lands perfectly concentric with the circle.
     */
    ringRef?: React.Ref<View>;
    /**
     * The first-use pulse (components/plan/HeroPulse.tsx): when set, the ring and the figure inside it scale
     * together, and nothing else in the hero does. The card Home draws under the number is not inside this view.
     */
    pulseStyle?: HeroPulseStyle;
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

    const toneColors = tone === 'ok' ? okTone : RING_TONE_COLORS[tone];
    // Keyed by tone AND colour so the gradient defs re-register when either
    // changes — react-native-svg caches by id.
    const gradId = `stsRingGrad-${tone}-${toneColors.to.replace('#', '')}`;
    // On White a fade reads muddy, so the ring is one clean colour.
    const flat = isWhiteTheme() ? translateColor('white', 'ink', solidColor ?? toneColors.to) : solidColor;
    const stroke = flat ?? `url(#${gradId})`;

    const ring = (
        <View ref={ringRef} collapsable={false} style={styles.ringWrap}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 160 160" style={styles.ringSvg}>
                {flat ? null : (
                    <Defs>
                        <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                            <Stop offset="0" stopColor={toneColors.from} />
                            <Stop offset="1" stopColor={toneColors.to} />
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
            {/* A fixed 210pt medallion: its text grows with the system size only to
                CHROME_FONT_SCALE (components/Text.tsx), so the three lines always fit inside. */}
            <View style={styles.ringCenter}><FontScaleCap max={CHROME_FONT_SCALE}>{children}</FontScaleCap></View>
        </View>
    );
    return pulseStyle ? <HeroPulseView style={pulseStyle}>{ring}</HeroPulseView> : ring;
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
    /** Days the balance (or, on a budget total, the budget) is spread over. */
    spreadDays?: number;
    /** Total page only: which limit set the figure (budget pace or cash pace). */
    basis?: 'budget' | 'cash';
    /** Bank-native pots folded under this current account (same-connection
     *  SAVINGS sub-accounts, e.g. Monzo pots). */
    potsNote?: { amount: number; count: number; currency: string };
    /** Current accounts: this account's spend this week (before today, today) and the
     *  days of the week gone, which size its weekly allowance (accountWeekFigure). */
    weekSpentBefore?: number;
    weekSpentToday?: number;
    weekElapsed?: number;
    /** @deprecated no longer rendered — kept for back-compat. */
    sublabel?: string;
}

interface BalanceHeaderProps {
    safeToSpend: number;
    allowanceUnavailable?: boolean;
    walletBalance: number;
    walletName?: string;
    /** Full daily allowance the ring drains against (major units / day). */
    dailyBudget?: number;
    currencyCode: string;
    onEditWallet: () => void;
    /** Opens another account's own screen from its "Other accounts" row,
     *  where its balance is edited. Rows are read-only without it. */
    onOpenAccount?: (page: SafeToSpendPage) => void;
    totalDebt?: number;
    /** Money sitting in Pots (goals) — rendered as the card's last row when > 0. */
    lockedInPots?: number;
    /** Yesterday's DAILY ALLOWANCE derived like-for-like (lib/safeToSpendTrend.ts),
     *  compared against `dailyBudget` for the trend arrow. Leave undefined when
     *  the hero shows a runway figure: there is nothing honest to compare. */
    yesterdayAllowance?: number;
    isStretchMode?: boolean;
    stretchHorizonDays?: number;
    /** Stretch mode: the day the next money arrives ('YYYY-MM-DD'). Shown as "Lasts until {date}". */
    stretchEndDate?: string | null;
    /** Stretch mode with no usable future date: the line asks "When does your next money come in?". */
    stretchNeedsDate?: boolean;
    /** Opens the date chooser from the "next money" line. Without it the line is plain text. */
    onChooseStretchDate?: () => void;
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
    /** Spotlight target for the first-run tour — the ring itself, not the hero. */
    ringRef?: React.Ref<View>;
    /**
     * Home's first-use pulse (useHeroPulse): the RING scales once when the first saved expense moved the number.
     * Only the ring is wrapped, so `belowRing` (the first-use card, "Improve your plan") never scales with it.
     * Pass it on every render or never: the wrapper's presence is stable, so the ring is not remounted.
     */
    numberPulseStyle?: HeroPulseStyle;
    /** Per-goal daily savings reservations from deriveSafeToSpend — used only
     *  to NAME the single-goal case in the footnote below the ring. */
    goalReserveLines?: GoalReserveLine[];
    /** The whole-cycle hold ACTUALLY taken out of the pool — resolved by
     *  lib/heroGoalHold.ts resolveGoalHoldTotal from the same goals row the
     *  "why this number" sheet shows, so a cash-limited user sees the cash hold,
     *  not the budget one. Summing goalReserveLines would yield the REQUESTED
     *  (pre-cap) figure and contradict the ring. The footnote states this total
     *  ("holding £X until payday"), which stays true all cycle. null = no honest
     *  cycle total (stretch mode, old-shape cache): the footnote hides. */
    goalHoldTotal?: number | null;
    /** Why the hero reads £0.00 (lib/safeToSpendBreakdown.heroZeroState). The
     *  static kinds only; the spent-today note is derived live from the props
     *  above so an offline-queued expense moves it. */
    zeroState?: HeroZeroState | null;
    /** Weekly-plan bills were skipped: the ring number is not after rent/bills. */
    beforeBills?: boolean;
    /** Opens the "why this number" sheet. Omit when the hero shows a runway
     *  figure (the sts breakdown would contradict it) — the caption is then
     *  plain text, no info glyph. */
    onExplainAllowance?: () => void;
    /** Bills reserved before payday (major units, home currency): the quiet
     *  "£700 for bills ›" line under the ring. Pass it only for accounts in the
     *  bills-line cohort (lib/featureFlags.ts isBillsLineShownFor, every account since
     *  3 Nov 2026); omitted = the
     *  hero as before. Shown only with onOpenBills. */
    billsLine?: number | null;
    /** The kept-aside amount (lib/keptAside.ts, major units): adds "· £80 kept aside"
     *  to the bills line. Shown only above £0 and only with the bills line. */
    keptAsideLine?: number | null;
    /** Opens the kept-aside editor from "£80 kept aside ›" when there is no bills line to
     *  carry it, from the £0 "kept aside" reason when there is no "Why this number" to open,
     *  and from the weekly pill on a figure without "Why this number" (a weekly plan). */
    onOpenKeptAside?: () => void;
    /** Opens the bills sheet (components/BillsSheet.tsx). Omit when the hero shows a
     *  runway or plan figure, whose own explanations the reserve would contradict. */
    onOpenBills?: () => void;
    /** Opens the budget-setting flow (the no-budget zero state). */
    onSetBudget?: () => void;
    /** Rendered between the ring block and the wallet card — the dashboard's
     *  edit-mode colour swatches live here so they sit under the ring. */
    belowRing?: React.ReactNode;
    /** The one plan / comeback line (lib/heroPlanLine.ts, built from the dashboard's
     *  planDetail). It takes the slot the "From tomorrow" note and the zero reasons use
     *  and WINS over both: heroZeroState is plan-unaware. Envelope page only, hidden
     *  with the balance. A line with a target ends in a chevron and calls
     *  `onPlanLinePress`; a plain statement is not pressable. */
    planLine?: HeroPlanLine | null;
    onPlanLinePress?: (line: HeroPlanLine) => void;
    /** TODAY's plan-neutral daily allowance (what an ordinary, unplanned day reads), for
     *  the trend arrow only. `dailyBudget` is plan-aware (it jumps on a planned day), so
     *  comparing it with yesterday's would fake a trend; yesterdayAllowance is
     *  plan-neutral too (lib/safeToSpendTrend.ts). Omit to compare `dailyBudget` (no
     *  plans, or an older cached snapshot). */
    trendAllowance?: number;
    /** The same allowance over the rest of the calendar week (lib/weeklySafeToSpend.ts).
     *  When set, the budget page headlines THIS (left this week, signed) and the daily
     *  average drops to one quiet line under the ring. Omit for a runway / weekly-plan
     *  hero, an unavailable allowance, or a snapshot cached before it existed: the
     *  hero then reads exactly as the daily one always did. */
    weekly?: WeeklySafeToSpend | null;
    /** First day of a week only (lib/weeklySafeToSpend.ts lastWeekResult): the line under the
     *  ring says how last week ended instead of the daily average, while this week has money left. */
    lastWeek?: LastWeekResult | null;
    /** Focused Home (lib/homeFocused.ts gate). False/omitted = the hero exactly as it always
     *  was. True = the quiet hero: a slim top row, two-line ring captions, ONE line under
     *  the ring, a single wallet row, and a plain unavailable card. Presentation only. */
    focused?: boolean;
    /** Focused only. The date the daily figure runs to (plan end / runway end, 'YYYY-MM-DD'):
     *  the ring caption reads "a day until 12 November". Omit when unknown: "a day". */
    focusedUntil?: string | null;
    /** Focused only. The hero shows a runway figure: its one line is "Why this number ›". */
    runwayActive?: boolean;
    /** Focused only. Opens the why-this-number sheet for a runway figure. Falls back to
     *  `onExplainAllowance`; with neither, the runway line is hidden. */
    onExplainRunway?: () => void;
    /** Focused only. "Try again" on the unavailable card. Hidden when omitted. */
    onRetry?: () => void;
    /** Focused only. The unavailable card says "You're offline…" instead of "Something went
     *  wrong loading your numbers." */
    offline?: boolean;
    /** Focused only. The figure is still being worked out (a weekly plan is loading): the grey
     *  ring says so, instead of the "couldn't work out" failure card. */
    loading?: boolean;
}

const MAX_OTHER_ACCOUNT_ROWS = 3;

/** A card's page carries its available credit, not money held. */
function otherAccountFigure(page: SafeToSpendPage): string {
    const figure = formatMoneyAnyCurrency(page.balanceMajor ?? 0, page.currency);
    // Isolated so the figure keeps its order inside Arabic text.
    return page.accountType === 'CREDIT_CARD' && !page.isNegativeBalance
        ? translateUiString('{amount} available').replace('{amount}', formatIsolatedAmount('', figure))
        : figure;
}

/**
 * Whether "Spend this much today so the rest lasts N days" describes the page
 * on show. A savings or card balance, or an overdrawn account, is not money
 * spread over days, so the line would contradict the figure above it. The
 * combined page is always the stretch figure, even without spreadDays (no
 * budget, or a page cached before totalPageNaming set it).
 */
export function stretchLineFits(page: SafeToSpendPage | null | undefined): boolean {
    if (!page || page.kind !== 'account') return true;
    if (page.isNegativeBalance) return false;
    return page.accountType !== 'CREDIT_CARD' && page.accountType !== 'SAVINGS';
}

/** The line under the pager dots: how the current page's figure is made. */
export function pagerFootnote(page: SafeToSpendPage | null | undefined, hidden: boolean): string | null {
    // Cards show credit you can borrow, never a spread balance.
    if (!page || hidden || page.isNegativeBalance || page.spreadDays == null) return null;
    const days = page.spreadDays;
    if (page.kind === 'account') {
        if (page.accountType === 'CREDIT_CARD' || page.accountType === 'SAVINGS') return null;
        return days === 1
            ? translateUiString('Balance ÷ 1 day remaining')
            : translateUiString('Balance ÷ {days} days remaining').replace('{days}', String(days));
    }
    if (page.basis === 'cash') {
        return days === 1
            ? translateUiString('Cash after bills ÷ 1 day')
            : translateUiString('Cash after bills ÷ {days} days').replace('{days}', String(days));
    }
    if (page.basis !== 'budget') return null;
    return days === 1
        ? translateUiString('Budget left after bills ÷ 1 day')
        : translateUiString('Budget left after bills ÷ {days} days').replace('{days}', String(days));
}

const BalanceHeaderImpl = ({
    safeToSpend,
    allowanceUnavailable = false,
    walletBalance,
    walletName = 'Wallet',
    dailyBudget,
    currencyCode,
    onEditWallet,
    onOpenAccount,
    totalDebt = 0,
    lockedInPots,
    yesterdayAllowance,
    isStretchMode,
    stretchHorizonDays = 30,
    stretchEndDate,
    stretchNeedsDate,
    onChooseStretchDate,
    safeToSpendPages,
    loggingStreak,
    projectedTomorrowAllowance,
    payCycleDaysRemaining,
    leftAction,
    rightAction,
    ringRef,
    numberPulseStyle,
    goalReserveLines,
    goalHoldTotal,
    zeroState,
    beforeBills = false,
    onExplainAllowance,
    billsLine,
    keptAsideLine,
    onOpenBills,
    onOpenKeptAside,
    onSetBudget,
    belowRing,
    planLine,
    onPlanLinePress,
    trendAllowance,
    weekly,
    lastWeek,
    focused = false,
    focusedUntil,
    runwayActive = false,
    onExplainRunway,
    onRetry,
    offline = false,
    loading = false,
}: BalanceHeaderProps) => {
    const [isBalanceHidden, setIsBalanceHidden] = useState(false);
    // The weekly figure headlines the budget page; a current account's page shows its own
    // week (accountWeekFigure), cards and savings keep their own meaning.
    const weeklyMode = !!weekly && !allowanceUnavailable;
    // The plan / zero-reason line (styles.zeroReason) has a fixed 18pt line height. From the larger
    // accessibility text sizes up, iOS measures such a wrapping line one way and paints it another
    // (simulator QA 2026-10-01 at the largest size: "comeback pla|n", the last word cut mid-word, a
    // blank line below it). Past the first steps let the font set its own line height; at ordinary
    // sizes the line looks exactly as before.
    const { fontScale } = useWindowDimensions();
    const reasonLineHeight = fontScale > 1.3 ? { lineHeight: undefined } : null;
    // Text inside the ring renders at most CHROME_FONT_SCALE (SafeToSpendRing), so the boxes sized
    // around it scale by that, not by the raw system scale (3.1 at the largest size pushed the
    // figure's 124pt box out through the bottom of the ring). 1 at the default size.
    const ringTextScale = cappedFontScale(fontScale, CHROME_FONT_SCALE);
    const pagerHeight = Math.round(PAGER_HEIGHT * ringTextScale);
    const [pageIdx, setPageIdx] = useState(0);
    const scrollRef = useRef<ScrollView | null>(null);

    const accountPages = useMemo(
        () => disambiguateAccountLabels(accountPagerPages(safeToSpendPages)?.map(page =>
            page.id === MAIN_ACCOUNT_PAGE_ID ? { ...page, label: walletName } : page)),
        [safeToSpendPages, walletName],
    );
    // A single account uses the same account presentation, without swipe dots, and its
    // per-day spread stands in for the budget page. In weekly mode a lone account never
    // takes the ring from the budget's week: the ring is the week, and the account stays
    // a row in the card.
    const loneAccountPager = weeklyMode && accountPages?.length === 1 && accountPages[0].kind === 'account';
    const pagerActive = !allowanceUnavailable && !!accountPages?.length && !loneAccountPager;
    const pages = pagerActive ? accountPages : null;
    const pageIds = JSON.stringify(pages?.map(page => page.id) ?? []);
    useEffect(() => {
        setPageIdx(0);
        scrollRef.current?.scrollTo({ x: 0, animated: false });
    }, [pageIds]);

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

    // Like-for-like (audit B7): today's daily ALLOWANCE against yesterday's, both
    // from the same engine (lib/safeToSpendTrend.ts). The old arrow compared the
    // amount LEFT today with a bare-formula yesterday, so it was permanently red
    // for anyone with a goal or a cash cap. Wallet-only users only (the pager
    // hides it), never stretch, never while a figure is unavailable.
    const trend = !pagerActive && !isStretchMode && !allowanceUnavailable && !weeklyMode
        ? allowanceTrend(trendAllowance ?? dailyBudget ?? 0, yesterdayAllowance)
        : null;
    const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus;
    const trendColor = trend === 'up' ? '#10B981' : trend === 'down' ? '#EF4444' : '#888888';
    const showTrend = trend != null;

    // This is the NAMED wallet card, not the all-account net-worth tile.
    // Passing data.totalBalance here used to add unrelated bank/card balances
    // under "including savings & debt", even when both were zero.
    const heroDisplayed = walletBalance + (lockedInPots ?? 0) - totalDebt;
    const showTotal = (lockedInPots ?? 0) > 0 || totalDebt > 0;
    // User-picked hero colour (device-local). Replaces ONLY the healthy
    // emerald — warn/low/zero and account identity rings keep their meaning.
    const customColor = effectiveSafeToSpendColor(useSafeToSpendColor(), useAppTheme());
    const okTone = useMemo(
        () => (customColor ? safeToSpendTone(customColor) : RING_TONE_COLORS.ok),
        [customColor],
    );

    const showPots = (lockedInPots ?? 0) > 0;

    // The main account is the wallet row; every other account is listed
    // under it with its own balance. Past three, the rest fold behind one
    // "Show N more" row so a sandbox bank with many accounts can't bury the card.
    const [showAllAccounts, setShowAllAccounts] = useState(false);
    const otherAccounts = useMemo(
        () => (accountPages ?? []).filter(page => page.kind === 'account' && page.id !== MAIN_ACCOUNT_PAGE_ID),
        [accountPages],
    );
    const foldOthers = !showAllAccounts && otherAccounts.length > MAX_OTHER_ACCOUNT_ROWS;
    const visibleOtherAccounts = foldOthers ? otherAccounts.slice(0, MAX_OTHER_ACCOUNT_ROWS - 1) : otherAccounts;
    const hiddenOtherCount = otherAccounts.length - visibleOtherAccounts.length;
    // "Chase 1" beside "Chase 2", as the pager names them.
    const mainRowLabel = accountPages?.find(page => page.id === MAIN_ACCOUNT_PAGE_ID)?.label ?? walletName;
    // Pager pages live INSIDE the ring now, so the page width is the ring's
    // usable inner width rather than the container width.
    const pageWidth = RING_INNER_WIDTH;

    // The ring's meaning is chosen by the CURRENT page's KIND — never by
    // dividing one page's metric by another's denominator:
    //   • Total page  → draining budget gauge (gradient, emerald→amber→red).
    //   • Account page → full, non-draining SOLID identity ring (type colour /
    //     red when overdrawn) — it makes no progress claim.
    //   • Balance hidden → flat grey ring so colour can't leak state.
    const current = pagerActive && pages ? pages[pageIdx] ?? pages[0] : null;
    const currentKind: 'total' | 'account' = current?.kind ?? 'total';
    const weeklyOnPage = weeklyMode && currentKind === 'total';
    // Every current account's page says its own week too (owner request 2026-10-06):
    // left this week, of its weekly allowance, the same draining ring and the same line
    // under it as the budget page, in its own currency (accountWeekFigure). Cards,
    // savings and an overdrawn account keep their own figure (it returns null).
    const pageWeek = (p: SafeToSpendPage): WeeklySafeToSpend | null =>
        !weeklyMode || !weekly ? null : p.kind === 'account' ? accountWeekFigure(p, weekly) : weekly;
    const currentAccountWeek = currentKind === 'account' && current ? pageWeek(current) : null;
    // The week on show: the budget's, or the current account's.
    const shownWeek: WeeklySafeToSpend | null = weeklyOnPage ? weekly ?? null : currentAccountWeek;
    // The page's title follows: every page that shows money to spend says "Weekly".
    const weeklyTitle = weeklyOnPage || (weeklyMode && currentKind === 'account');
    // Over the week's allowance the figure is negative and the ring empty (red), like an
    // overspent day: the sign says it, the pill says what happens next.
    const weekTopCaption = (w: WeeklySafeToSpend | null | undefined) => w && w.left < 0 ? 'Over this week' : 'Left this week';
    const weeklyTopCaption = weekTopCaption(weekly);

    let ringProgress: number;
    let ringTone: RingTone = 'ok';
    let ringSolid: string | undefined;
    if (isBalanceHidden) {
        ringProgress = 1;
        ringSolid = RING_HIDDEN;
    } else if (currentKind === 'account' && current && !currentAccountWeek) {
        ringProgress = 1;
        ringSolid = current.isNegativeBalance
            ? RING_OVERDRAWN
            : heroRingColor(customColor);
    } else {
        // Total budget gauge (also the no-linked-accounts single view).
        // Stretch mode drains too: lib/safeToSpend derives the stretch
        // per-day allowance (cash ÷ horizon) and hands it down as dailyBudget,
        // so the gauge reads "what's left of today" in every mode. (A full,
        // static ring here was the pre-allowance stretch behaviour and left
        // the hero looking empty.)
        const amt = shownWeek ? shownWeek.left : current?.amount ?? safeToSpend;
        if (shownWeek && amt > 0) {
            ringProgress = shownWeek.progress;
            // Coloured by pace: what is left against what an even week would have left now.
            const paceBase = weekPaceBase(shownWeek);
            ringTone = ringToneFor(paceBase > 0 ? Math.min(1, amt / paceBase) : ringProgress, false);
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
            const week = pageWeek(p);
            if (week) return week.noAllowance ? RING_TONE_COLORS.zero.text : totalTextColor(week.left, weekPaceBase(week), okTone.text);
            return p.amount === 0 ? '#9CA3AF' : '#E8EDF4';
        }
        return amountColorFor(weeklyMode && weekly ? weekly.left : p.amount);
    };

    // Full spoken description of a page (audit F14): VoiceOver/TalkBack users
    // previously heard a bare number with no metric, context or units.
    const pageA11yLabel = (p: SafeToSpendPage, idx: number): string => {
        // Template-literal labels never matched a translation key (audit B12):
        // translate the whole template, then substitute. {label} goes LAST so an
        // account named "{amount}" can never be substituted into.
        const say = (template: string, vars: Record<string, string> = {}) =>
            fillTokens(translateUiString(template), { ...vars, '{label}': p.label });
        const position = pages && pages.length > 1
            ? fillTokens(translateUiString(', page {n} of {total}'), { '{n}': String(idx + 1), '{total}': String(pages.length) })
            : '';
        if (isBalanceHidden) return `${say('{label}, balance hidden')}${position}`;
        if (p.kind === 'account') {
            const amountSpoken = p.isNegativeBalance
                ? formatMoneyAnyCurrency(p.balanceMajor ?? 0, p.currency)
                : formatMoneyAnyCurrency(p.amount, p.currency);
            if (p.accountType === 'CREDIT_CARD') {
                return p.isNegativeBalance
                    ? `${say('{label}, over limit by {amount}', { '{amount}': amountSpoken })}${position}`
                    : `${say('{label}, available credit {amount} — borrowing capacity, not money you can spend', { '{amount}': amountSpoken })}${position}`;
            }
            if (p.accountType === 'SAVINGS' && !p.isNegativeBalance) {
                return `${say('{label}, savings balance {amount}', { '{amount}': formatMoneyAnyCurrency(p.balanceMajor ?? p.amount, p.currency) })}${position}`;
            }
            if (p.isNegativeBalance) {
                return `${say('{label}, overdrawn by {amount}', { '{amount}': amountSpoken })}${position}`;
            }
            // Weekly mode: a current account speaks its week, like the budget page.
            const accountWeek = pageWeek(p);
            if (accountWeek) {
                const money = (v: number) => formatMoneyAnyCurrency(v, p.currency);
                return `${accountWeek.left < 0
                    ? say('{label}, over this week by {amount}', { '{amount}': money(Math.abs(accountWeek.left)) })
                    : accountWeek.total > 0
                        ? say('{label}, {amount} of {limit} left this week', { '{amount}': money(accountWeek.left), '{limit}': money(accountWeek.total) })
                        : say('{label}, {amount} left this week', { '{amount}': money(accountWeek.left) })}${position}`;
            }
            const spreadDays = p.spreadDays ?? 1;
            return `${spreadDays === 1
                ? say('{label}, {amount} per day, balance spread over 1 remaining day', { '{amount}': amountSpoken })
                : say('{label}, {amount} per day, balance spread over {days} remaining days', { '{amount}': amountSpoken, '{days}': String(spreadDays) })}${position}`;
        }
        if (weeklyMode && weekly) {
            if (weekly.left < 0) {
                return `${fillTokens(translateUiString('Over this week by {amount}'), {
                    '{amount}': formatMoney(Math.abs(weekly.left), currencyCode as CurrencyCode),
                })}${position}`;
            }
            const spokenLeft = formatMoney(weekly.left, currencyCode as CurrencyCode);
            return `${weekly.total > 0
                ? fillTokens(translateUiString('Weekly safe to spend, {amount} of {limit} this week'), {
                    '{amount}': spokenLeft,
                    '{limit}': formatMoney(weekly.total, currencyCode as CurrencyCode),
                })
                : fillTokens(translateUiString('Weekly safe to spend, {amount}'), { '{amount}': spokenLeft })}${position}`;
        }
        const amountSpoken = formatMoney(p.amount, currencyCode as CurrencyCode);
        const withLimit = (dailyBudget ?? 0) > 0;
        // Stretch users read the same label as everyone else ("Daily Safe to Spend").
        const template = withLimit ? 'Daily safe to spend, {amount} of {limit} daily limit' : 'Daily safe to spend, {amount}';
        return `${fillTokens(translateUiString(template), {
            '{amount}': amountSpoken,
            '{limit}': withLimit ? formatMoney(dailyBudget as number, currencyCode as CurrencyCode) : '',
        })}${position}`;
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

    const displayedAmount = weeklyOnPage && weekly ? weekly.left : current?.amount ?? safeToSpend;

    // Spent-out day → quiet forward-looking note. This replaced the blocking
    // "you went over" alert: the allowance auto-rebases (deriveSafeToSpend),
    // so the honest message is the new number, stated once, with no verdict
    // attached. Shown on the single-account hero AND the pager's TOTAL page —
    // safeToSpendDisplayTotal IS the sts envelope (useDashboardData), and the
    // deleted alert fired for linked-account users too, so excluding the pager
    // would silently drop the whole cohort's replacement. Account pages keep
    // it hidden: their per-day spread is a different envelope.
    const onEnvelopePage = !pagerActive || current?.kind === 'total';
    // A plan / comeback line (lib/heroPlanLine.ts) outranks the notes below: they share
    // its slot, and the zero reasons are plan-unaware ("Budget used up" on a day the
    // plans took everything).
    const showPlanLine = !!planLine && !allowanceUnavailable && !isBalanceHidden && onEnvelopePage;
    const showAdjustedNote =
        !showPlanLine &&
        !allowanceUnavailable &&
        !isBalanceHidden &&
        !weeklyMode &&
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

    // Why the hero reads £0.00 (audit B6): ONE short reason and at most ONE
    // tappable next step, in the slot the "From tomorrow" note uses. The spent-
    // today note (allowance > 0, spent out) stays above; this covers the three
    // other reasons a bare £0.00 used to hide.
    const staticZero = zeroState && zeroState.kind !== 'spent_today' ? zeroState : null;
    const zeroReasonApplies = !!staticZero && !allowanceUnavailable && !isBalanceHidden && onEnvelopePage
        && (dailyBudget ?? 0) <= 0;
    const showZeroReason = zeroReasonApplies && !showPlanLine;
    let zeroReasonText: string | null = null;
    let zeroReasonPress: (() => void) | undefined;
    if (showZeroReason && staticZero) {
        switch (staticZero.kind) {
            case 'set_budget':
                zeroReasonText = weeklyMode
                    ? translateUiString('Set a monthly budget to see your weekly amount')
                    : translateUiString('Set a monthly budget to see your daily amount');
                zeroReasonPress = onSetBudget;
                break;
            case 'budget_used_up': {
                const soon = staticZero.daysLeft <= 1;
                zeroReasonText = staticZero.heldByBillsAndGoals
                    ? (soon
                        ? translateUiString('Bills and goals are holding the rest until payday tomorrow')
                        : translateUiString('Bills and goals are holding the rest until payday in {days} days')
                            .replace('{days}', String(staticZero.daysLeft)))
                    : (soon
                        ? translateUiString('Budget used up until payday tomorrow')
                        : translateUiString('Budget used up until payday in {days} days')
                            .replace('{days}', String(staticZero.daysLeft)));
                zeroReasonPress = onExplainAllowance;
                break;
            }
            case 'bills_over_budget':
                zeroReasonText = translateUiString('Your bills are more than your budget this cycle');
                zeroReasonPress = onExplainAllowance;
                break;
            case 'covering_bills':
                // Cash that falls SHORT of the bills must not claim to be covering
                // them: name the gap instead (same single tap to the why-sheet).
                zeroReasonText = (staticZero.shortfall ?? 0) > 0
                    ? translateUiString('Your balance is {amount} short of upcoming bills').replace(
                        '{amount}',
                        formatIsolatedAmount('', formatMoney(staticZero.shortfall as number, currencyCode as CurrencyCode)))
                    : translateUiString('Your balance is covering upcoming bills');
                zeroReasonPress = onExplainAllowance;
                break;
            case 'kept_aside': {
                // Bills are paid for and the kept-aside amount holds the rest. When it
                // only partly fits, say how much of it is covered (it shrinks to fit).
                const money = (n: number) => formatIsolatedAmount('', formatMoney(n, currencyCode as CurrencyCode));
                zeroReasonText = staticZero.amount - staticZero.covered >= 0.005
                    ? fillTokens(translateUiString('Bills are covered. {covered} of {amount} kept aside'), {
                        '{covered}': money(staticZero.covered),
                        '{amount}': money(staticZero.amount),
                    })
                    : translateUiString('Bills are covered. The rest is kept aside');
                zeroReasonPress = onExplainAllowance ?? onOpenKeptAside;
                break;
            }
            case 'plan_shortfall': {
                // shortBy is how much the period is over (protected + counted bills −
                // balance), not "bills − cash". Name the gap and the date it has to last.
                const amount = formatIsolatedAmount('', formatMoney(staticZero.shortBy, currencyCode as CurrencyCode));
                zeroReasonText = fillTokens(translateUiString('Short by {amount} until {date}.'), {
                    '{amount}': amount,
                    '{date}': formatDayMonth(staticZero.until, getActiveTranslationLanguage()),
                });
                break;
            }
            case 'no_cash':
                zeroReasonText = translateUiString('No cash left to spend. Update your balance');
                zeroReasonPress = onEditWallet;
                break;
            case 'runway_spent':
                // The runway hero has no "why this number" sheet: plain text.
                zeroReasonText = staticZero.daysLeft <= 1
                    ? translateUiString('Your runway is spent — today is the last day')
                    : translateUiString('Your runway is spent — {days} days to go')
                        .replace('{days}', String(staticZero.daysLeft));
                break;
        }
    }
    // A zero with a stated reason is a state, not a warning: the amount reads
    // neutral grey (matching the empty ring) rather than the amber/red ramp.
    // (Judged on the reason itself, not on whether a plan line took its slot: a £0 with
    // a stated reason stays neutral grey either way.)
    const zeroNeutral = zeroReasonApplies && (weeklyOnPage && weekly ? weekly.left : current?.amount ?? safeToSpend) === 0;
    const amountColorFor = (amount: number): string =>
        zeroNeutral ? RING_TONE_COLORS.zero.text : totalTextColor(amount, weeklyMode && weekly ? weekPaceBase(weekly) : dailyBudget ?? 0, okTone.text);

    // The caption under the amount. A skipped-bills plan replaces "of £X/day"
    // (which restates the same number) with "Before rent and bills". Tappable
    // (with an info glyph) when a breakdown exists; plain text otherwise.
    // Pre-translated as one template: the old split {'of '}{money}{'/day'}
    // could never match a translation key (audit B12).
    // A plan's week keeps the same qualifier: its number is before the bills it skipped.
    const allowanceCaption = weeklyMode && weekly
        ? (beforeBills && !isBalanceHidden && onEnvelopePage
            ? translateUiString('Before rent and bills')
            : weekly.total > 0 && !isBalanceHidden
            ? translateUiString('of {amount}/week').replace(
                '{amount}', formatIsolatedAmount('', formatMoney(weekly.total, currencyCode as CurrencyCode)))
            : null)
        : beforeBills && !isBalanceHidden && onEnvelopePage
        ? translateUiString('Before rent and bills')
        : (dailyBudget ?? 0) > 0 && !isBalanceHidden
        ? translateUiString('of {amount}/day').replace(
            '{amount}', formatIsolatedAmount('', formatMoney(dailyBudget as number, currencyCode as CurrencyCode)))
        : null;
    // Focused: the line under the amount never repeats an amount the user can read elsewhere.
    // Weekly reads "of £120.00"; the daily figures read "a day until 12 November" (the date the
    // plan or runway runs to; "a day" when it is not known).
    let focusedCaption: string | null = null;
    if (focused && !isBalanceHidden) {
        if (weeklyMode && weekly) {
            focusedCaption = beforeBills && onEnvelopePage
                ? translateUiString('Before rent and bills')
                : weekly.total > 0
                ? translateUiString('of {amount}').replace(
                    '{amount}', formatIsolatedAmount('', formatMoney(weekly.total, currencyCode as CurrencyCode)))
                : null;
        } else {
            const untilLabel = focusedUntil ? formatDayMonth(focusedUntil, getActiveTranslationLanguage()) : null;
            focusedCaption = untilLabel && untilLabel !== focusedUntil
                ? fillTokens(translateUiString('a day until {date}'), { '{date}': untilLabel })
                : translateUiString('a day');
        }
    }
    const shownCaption = focused ? focusedCaption : allowanceCaption;
    const renderAllowanceCaption = (hideFromA11y: boolean) => {
        if (!shownCaption) return null;
        // Weekly: the caption names the week; the daily average line below opens the explainer.
        // Focused: always plain text (the one line under the ring is the way into the sheet).
        if (!onExplainAllowance || weeklyMode || focused) {
            return (
                <Text
                    translate={false}
                    style={styles.ringCaption}
                    numberOfLines={1}
                    {...(hideFromA11y ? { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const } : {})}
                >
                    {shownCaption}
                </Text>
            );
        }
        return (
            <Pressable
                onPress={onExplainAllowance}
                hitSlop={10}
                style={styles.captionButton}
                accessibilityRole="button"
                accessibilityLabel="Why this number"
                testID="sts-why-caption"
            >
                <Text translate={false} style={styles.ringCaption} numberOfLines={1}>{shownCaption}</Text>
                <Info size={12} color="#6B7280" />
            </Pressable>
        );
    };

    // The daily average, demoted to one quiet line under the weekly ring (weekly mode,
    // budget page). One sentence per state, and only the figure that helps: what a day
    // averages while money is left, what next week starts at once over, nothing at all
    // when there is no allowance (the zero reasons below say why). Translated as whole
    // templates, then split at {amount} so the figure can be set in a heavier weight.
    let weeklyPill: { head: string; amount: string | null; tail: string } | null = null;
    // An account page's line is the same sentence over its own week, in its own currency.
    if (shownWeek && !isBalanceHidden && !shownWeek.noAllowance) {
        const weekly = shownWeek;
        const money = (v: number) => formatIsolatedAmount('', currentAccountWeek && current
            ? formatMoneyAnyCurrency(v, current.currency)
            : formatMoney(v, currencyCode as CurrencyCode));
        let template: string;
        let figure: string | null = null;
        // Only on the week's first day: a snapshot carried into a later day must not repeat it.
        const weekFirstDay = weekly.weekDays != null && weekly.weekDays === weekly.daysLeft;
        if (lastWeek && weekFirstDay && !currentAccountWeek && weekly.left > 0) {
            // Monday: how last week ended, once. Money kept stays in the pool for the weeks ahead.
            template = lastWeek.status === 'kept'
                ? translateUiString('You kept {amount} last week')
                : translateUiString('Last week went {amount} over');
            figure = money(lastWeek.amount);
        } else if (weekly.left < 0) {
            if (weekly.nextWeek != null) {
                template = translateUiString('Next week starts at {amount}');
                figure = money(weekly.nextWeek);
            } else {
                template = weekly.endsAtPayday
                    ? translateUiString('A fresh start on payday')
                    : translateUiString('Next week will be a little lower');
            }
        } else if (weekly.left === 0) {
            template = weekly.endsAtPayday
                ? translateUiString('Nothing left until payday')
                : translateUiString('Nothing left until Monday');
        } else if (weekly.daysLeft <= 1) {
            template = weekly.endsAtPayday
                ? translateUiString('Last day before payday')
                : translateUiString('Last day of this week');
        } else {
            template = weekly.endsAtPayday
                ? translateUiString('About {amount} a day until payday')
                : translateUiString('About {amount} a day until Sunday');
            figure = money(weekly.perDay);
        }
        const at = template.indexOf('{amount}');
        weeklyPill = figure == null || at < 0
            ? { head: template, amount: null, tail: '' }
            : { head: template.slice(0, at), amount: figure, tail: template.slice(at + '{amount}'.length) };
    }
    const weeklyDot = ringTone === 'ok' ? okTone.text : RING_TONE_COLORS[ringTone].text;
    // "Why this number" explains the budget's week, so only the budget page's line opens it.
    // A weekly-plan figure has no "Why this number": its line opens the kept-aside editor
    // instead, so everyone has a way to start keeping money aside.
    const pillPress = currentAccountWeek ? undefined : onExplainAllowance ?? onOpenKeptAside;
    const pillExplains = !!pillPress;
    const renderWeeklyPill = () => {
        if (!weeklyPill) return null;
        const body = (
            <>
                <View style={[styles.weeklyPillDot, { backgroundColor: weeklyDot }]} />
                <Text translate={false} style={styles.weeklyPillText} numberOfLines={2}>
                    {weeklyPill.head}
                    {weeklyPill.amount != null
                        ? <Text translate={false} style={styles.weeklyPillStrong}>{weeklyPill.amount}</Text>
                        : null}
                    {weeklyPill.tail}
                </Text>
                {pillExplains ? <ChevronRight size={14} color="#6B7280" strokeWidth={2} /> : null}
            </>
        );
        const spoken = stripIsolates(`${weeklyPill.head}${weeklyPill.amount ?? ''}${weeklyPill.tail}`);
        return pillExplains ? (
            <Pressable
                onPress={pillPress}
                hitSlop={8}
                style={styles.weeklyPill}
                accessibilityRole="button"
                accessibilityLabel={spoken}
                accessibilityHint={translateUiString(onExplainAllowance ? 'Why this number' : 'Keep some money aside')}
                testID="weekly-daily-average"
            >
                {body}
            </Pressable>
        ) : (
            <View style={styles.weeklyPill} accessible accessibilityLabel={spoken} testID="weekly-daily-average">{body}</View>
        );
    };

    // "£700 for bills ›": what the bills already take, on the budget page only, opening
    // the bills sheet. Translated as a whole template,
    // then split at {amount} so the figure is set heavier, like the weekly pill.
    // "· £80 kept aside" rides on it; a weekly-plan account (no bills sheet) gets the
    // kept-aside half on its own, opening the kept-aside editor.
    type PillPart = { head: string; amount: string; tail: string };
    let billsPill: (PillPart & { kept: PillPart | null; onPress: () => void; hint: string; testID: string }) | null = null;
    const pillPart = (template: string, figure: string): PillPart | null => {
        const at = template.indexOf('{amount}');
        return at < 0 ? null : {
            head: template.slice(0, at),
            amount: formatIsolatedAmount('', figure),
            tail: template.slice(at + '{amount}'.length),
        };
    };
    if ((onOpenBills || onOpenKeptAside) && !allowanceUnavailable
        && !isBalanceHidden && onEnvelopePage && !currentAccountWeek) {
        const cc = currencyCode as CurrencyCode;
        // Never "£0.00 for bills" (or "£0.00 kept aside") from a fraction of a penny.
        const moneyOrNull = (n: number | null | undefined): string | null => {
            if (n == null || !(n > 0)) return null;
            const m = formatMoney(n, cc);
            return m !== formatMoney(0, cc) ? m : null;
        };
        const billsMoney = onOpenBills ? moneyOrNull(billsLine) : null;
        const keptMoney = moneyOrNull(keptAsideLine);
        const kept = keptMoney ? pillPart(translateUiString('{amount} kept aside'), keptMoney) : null;
        const bills = billsMoney ? pillPart(translateUiString('{amount} for bills'), billsMoney) : null;
        if (bills && onOpenBills) {
            billsPill = { ...bills, kept, onPress: onOpenBills, hint: translateUiString('Reserved for bills'), testID: 'hero-bills-line' };
        } else if (kept && onOpenKeptAside) {
            billsPill = { ...kept, kept: null, onPress: onOpenKeptAside, hint: translateUiString('Change the amount'), testID: 'hero-kept-aside-line' };
        }
    }

    // The weekly pill is a warning, not just the daily average, once the week is spent or
    // over ("Next week starts at £40", "Nothing left until payday"). The bills line never
    // hides that.
    const pillWarns = !!weeklyPill && !!shownWeek && shownWeek.left <= 0;

    // ── Focused: the ONE line under the ring ─────────────────────────────────────────────
    // A plan / comeback line or a zero reason (the hero's honest explanations of an odd
    // figure) wins; then the "from tomorrow" note, the bills line (new accounts only), the
    // weekly daily-average pill, and last the runway's "Why this number". The "Improve your plan" row (belowRing) is the new-user /
    // plan line and only ever renders with a plan, which excludes every other line.
    const runwayWhy = onExplainRunway ?? onExplainAllowance;
    const focusedLine: 'plan' | 'zero' | 'adjusted' | 'pill' | 'bills' | 'runway' | null = !focused ? null
        : showPlanLine && planLine ? 'plan'
        : zeroReasonText ? 'zero'
        : adjustedNoteText ? 'adjusted'
        : billsPill && !pillWarns ? 'bills'
        : weeklyPill ? 'pill'
        : runwayActive && !allowanceUnavailable && !isBalanceHidden && onEnvelopePage && runwayWhy ? 'runway'
        : null;
    const lineShown = (kind: 'plan' | 'zero' | 'adjusted' | 'pill'): boolean => !focused || focusedLine === kind;
    // The bills line stands aside for a plan line, a zero reason and a weekly warning,
    // which already say what is holding the figure. Otherwise it takes the weekly
    // daily-average pill's place in both heroes (one quiet line, not two); the average
    // is still in "Why this number".
    const billsShown = !!billsPill && (focused
        ? focusedLine === 'bills'
        : !zeroReasonText && !(showPlanLine && planLine) && !pillWarns);
    const streakDays = loggingStreak != null && loggingStreak >= 1 ? loggingStreak : 0;
    const streakText = streakDays === 1
        ? translateUiString('1 day')
        : fillTokens(translateUiString('{days} days'), { '{days}': String(streakDays) });

    if (focused && allowanceUnavailable && loading) {
        return (
            <View style={styles.container}>
                <View style={styles.fUnavailableCard} testID="focused-hero-loading">
                    <View ref={ringRef as React.Ref<View>} collapsable={false} style={styles.fUnavailableRing}>
                        <Svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 210 210">
                            <Circle cx="105" cy="105" r="99" fill="none" stroke="#374151" strokeWidth={12} strokeLinecap="round" strokeDasharray="0.1 18.5" />
                        </Svg>
                    </View>
                    <Text style={styles.fUnavailableBody} accessibilityLiveRegion="polite">Working out your number…</Text>
                </View>
            </View>
        );
    }

    if (focused && allowanceUnavailable) {
        const Glyph = offline ? WifiOff : CircleAlert;
        return (
            <View style={styles.container}>
                <View style={styles.fUnavailableCard} testID="focused-hero-unavailable">
                    <View ref={ringRef as React.Ref<View>} collapsable={false} style={styles.fUnavailableRing}>
                        <Svg width={RING_SIZE} height={RING_SIZE} viewBox="0 0 210 210">
                            <Circle cx="105" cy="105" r="99" fill="none" stroke="#374151" strokeWidth={12} strokeLinecap="round" strokeDasharray="0.1 18.5" />
                        </Svg>
                        <View style={styles.ringCenter}><Glyph size={56} color="#9CA3AF" strokeWidth={1.5} /></View>
                    </View>
                    <Text style={styles.fUnavailableTitle} accessibilityRole="alert">We couldn't work out your number</Text>
                    <Text style={styles.fUnavailableBody}>
                        {offline ? "You're offline. Your numbers come back when you reconnect." : 'Something went wrong loading your numbers.'}
                    </Text>
                    {onRetry ? (
                        <Pressable
                            ph-label="home.hero-retry"
                            onPress={onRetry}
                            hitSlop={8}
                            style={styles.fRetry}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Try again')}
                            testID="focused-hero-retry"
                        >
                            <Text style={styles.fRetryText}>Try again</Text>
                        </Pressable>
                    ) : null}
                </View>
                <Text style={styles.fOfflineNote}>You can still add an expense. It saves now and syncs later.</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {focused ? (
                <View style={styles.safeToSpendRow}>
                    <View style={styles.sideSlot}>
                        {leftAction ?? <View style={styles.sideSlotPlaceholder} />}
                    </View>
                    <View style={styles.labelGroup}>
                        {FOCUSED_HERO_TITLE ? (
                            <Text style={styles.safeToSpendLabel}>{weeklyTitle ? 'Weekly Safe to Spend' : 'Daily Safe to Spend'}</Text>
                        ) : null}
                        {streakDays >= 1 ? (
                            <Text
                                translate={false}
                                style={styles.fStreakChip}
                                testID="focused-hero-streak"
                                accessibilityLabel={fillTokens(translateUiString('{days} day logging streak'), { '{days}': String(streakDays) })}
                            >
                                {'🔥 '}{streakText}
                            </Text>
                        ) : null}
                    </View>
                    <View style={styles.sideSlot}>
                        <Pressable
                            ph-label="home.hide-balance"
                            hitSlop={6}
                            onPress={toggleHidden}
                            style={styles.fEyeBtn}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={isBalanceHidden ? 'Show balance' : 'Hide balance'}
                        >
                            {isBalanceHidden
                                ? <EyeOff size={18} color="#9CA3AF" />
                                : <Eye size={18} color="#9CA3AF" />
                            }
                        </Pressable>
                    </View>
                </View>
            ) : (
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
                            // Savings aren't spending money (safe-to-spend leaves
                            // them out), so the page shows the balance itself.
                            : current?.kind === 'account' && current.accountType === 'SAVINGS'
                                ? 'Balance'
                                : weeklyTitle ? 'Weekly Safe to Spend'
                                : 'Daily Safe to Spend'}
                    </Text>
                    {loggingStreak != null && loggingStreak >= 2 ? (
                        <Text
                            style={styles.loggingStreakChip}
                            accessibilityLabel={fillTokens(translateUiString('{days} day logging streak'), { '{days}': String(loggingStreak) })}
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
            )}

            {allowanceUnavailable ? (
                <SafeToSpendRing progress={0} tone="zero" okTone={okTone} ringRef={ringRef} pulseStyle={numberPulseStyle}>
                    {/* Auto-translated by <Text> (keys in safeToSpendStrings.ts) —
                        these two lines used to render in English in every language. */}
                    <Text style={styles.ringCaption} accessibilityRole="alert">Allowance unavailable</Text>
                    <Text style={styles.ringCaption}>Pull down to retry</Text>
                </SafeToSpendRing>
            ) : pagerActive && pages ? (
                <>
                    <SafeToSpendRing progress={ringProgress} tone={ringTone} okTone={okTone} solidColor={ringSolid} ringRef={ringRef} pulseStyle={numberPulseStyle}>
                        <ScrollView
                            ref={scrollRef}
                            horizontal
                            scrollEnabled={pages.length > 1}
                            directionalLockEnabled
                            pagingEnabled
                            showsHorizontalScrollIndicator={false}
                            onScroll={onPagerScroll}
                            onMomentumScrollEnd={onPagerScrollEnd}
                            onScrollEndDrag={onPagerScrollEnd}
                            scrollEventThrottle={onPagerScroll ? 16 : 32}
                            decelerationRate="fast"
                            nestedScrollEnabled
                            style={[styles.pageScroll, { width: pageWidth, height: pagerHeight }]}
                            contentContainerStyle={styles.pageScrollInner}
                        >
                            {pages.map((p, pageIndex) => {
                                const isTot = p.kind !== 'account';
                                // Overdrawn accounts show their REAL signed balance,
                                // not the clamped max(0,…) per-day figure.
                                const overdrawn = !isTot && !!p.isNegativeBalance;
                                // A savings page is its balance, whatever shape a
                                // cached page from before 2026-09-28 still has.
                                const accountWeek = isTot ? null : pageWeek(p);
                                const displayValue = isTot && weeklyMode && weekly
                                    ? weekly.left
                                    : accountWeek
                                        ? accountWeek.left
                                        : overdrawn || p.accountType === 'SAVINGS' ? (p.balanceMajor ?? 0) : p.amount;
                                // NON-NEGOTIABLE: account pages format in their OWN
                                // currency; only the Total uses the home currency.
                                const formatted = isTot
                                    ? formatMoney(displayValue, currencyCode as CurrencyCode)
                                    : formatMoneyAnyCurrency(displayValue, p.currency);
                                const chipColor = p.isNegativeBalance
                                    ? RING_OVERDRAWN
                                    : heroRingColor(customColor);
                                return (
                                    <View
                                        key={p.id}
                                        style={[styles.pageItem, { width: pageWidth, height: pagerHeight }]}
                                        accessible={true}
                                        accessibilityLabel={pageA11yLabel(p, pageIndex)}
                                    >
                                        <Text style={styles.pageCaption} numberOfLines={1} translate={p.id === MAIN_ACCOUNT_PAGE_ID ? false : undefined}>{isTot && weeklyMode && weekly ? weeklyTopCaption : focused && isTot ? 'Today' : p.label}</Text>
                                        {isBalanceHidden ? (
                                            <View style={styles.hiddenInRing}>
                                                <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                            </View>
                                        ) : (
                                            <Animated.Text
                                                style={[
                                                    isTot || accountWeek ? styles.safeToSpendAmount : styles.pageAmountAccount,
                                                    { color: pageAmountColor(p) },
                                                ]}
                                                numberOfLines={1}
                                                adjustsFontSizeToFit
                                                minimumFontScale={0.35}
                                                // react-native's Animated.Text skips components/Text: same ring cap by hand.
                                                maxFontSizeMultiplier={CHROME_FONT_SCALE}
                                            >
                                                {formatted}
                                            </Animated.Text>
                                        )}
                                        {isTot ? (
                                            renderAllowanceCaption(false)
                                        ) : accountWeek ? (
                                            <>
                                                {/* The account's week, read exactly like the budget page's:
                                                    what is left, "of" its weekly allowance. */}
                                                {accountWeek.total > 0 && !isBalanceHidden ? (
                                                    <Text translate={false} style={styles.ringCaption} numberOfLines={1}>
                                                        {translateUiString('of {amount}/week').replace(
                                                            '{amount}', formatIsolatedAmount('', formatMoneyAnyCurrency(accountWeek.total, p.currency)))}
                                                    </Text>
                                                ) : null}
                                                {p.potsNote ? (
                                                    <Text style={styles.potsNote} numberOfLines={1}>
                                                        {`+${formatMoneyAnyCurrency(p.potsNote.amount, p.potsNote.currency)} set aside in ${p.potsNote.count} pot${p.potsNote.count === 1 ? '' : 's'}`}
                                                    </Text>
                                                ) : null}
                                            </>
                                        ) : (
                                            <>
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
                    </SafeToSpendRing>
                    {pages.length > 1 ? (
                        <View style={styles.dotsRow}>
                            {pages.map((p, idx) => (
                                <Pressable
                                    key={p.id}
                                    onPress={() => goToPage(idx)}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={fillTokens(translateUiString('Show {label}'), { '{label}': p.kind === 'account' ? p.label : translateUiString(p.label) })}
                                    style={[styles.dot, idx === pageIdx ? [styles.dotActive, { backgroundColor: okTone.text }] : null]}
                                />
                            ))}
                        </View>
                    ) : null}
                    {/* One shared footnote explains the per-day metric once,
                        instead of repeating it on every page. The budget total
                        says where it comes from, so it never reads as the sum
                        of the account pages. */}
                    {!focused && !weeklyOnPage && !currentAccountWeek && pagerFootnote(current, isBalanceHidden) ? (
                        <Text translate={false} style={styles.pagerFootnote} numberOfLines={1}>
                            {pagerFootnote(current, isBalanceHidden)}
                        </Text>
                    ) : null}
                </>
            ) : (
                <SafeToSpendRing progress={ringProgress} tone={ringTone} okTone={okTone} solidColor={ringSolid} ringRef={ringRef} pulseStyle={numberPulseStyle}>
                    {/* Stretch mode has no pager label above the amount, so
                        name what the number is — the pager's total page gets
                        the same three-line stack from its own caption. */}
                    {(weeklyMode || isStretchMode || focused) && !isBalanceHidden ? (
                        <Text
                            style={styles.ringTopCaption}
                            numberOfLines={1}
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                        >
                            {weeklyMode && weekly ? weeklyTopCaption : focused ? 'Today' : 'Left today'}
                        </Text>
                    ) : null}
                    {isBalanceHidden ? (
                        <View style={styles.hiddenInRing}>
                            <HiddenAmount currencyCode={currencyCode} variant="hero" />
                        </View>
                    ) : (
                        <RollingMoney
                            text={formatMoney(displayedAmount, currencyCode as CurrencyCode)}
                            lineHeight={40 * ringTextScale}
                            style={[
                                styles.safeToSpendAmount,
                                { color: amountColorFor(displayedAmount) },
                            ]}
                            accessibilityLabel={pageA11yLabel(
                                { id: 'total', kind: 'total', label: 'Total', amount: displayedAmount, currency: currencyCode },
                                0,
                            )}
                        />
                    )}
                    {/* The amount above already speaks "… of £X daily limit"
                        (pageA11yLabel), so a plain caption is hidden from
                        VoiceOver rather than read a second time; the tappable
                        one is its own button. */}
                    {renderAllowanceCaption(true)}
                </SafeToSpendRing>
            )}

            {lineShown('pill') && !billsShown ? renderWeeklyPill() : null}

            {billsShown && billsPill ? (
                <Pressable
                    ph-label={billsPill.testID === "hero-kept-aside-line" ? "home.hero-kept-aside-line" : "home.hero-bills-line"}
                    onPress={billsPill.onPress}
                    hitSlop={8}
                    style={styles.weeklyPill}
                    accessibilityRole="button"
                    accessibilityLabel={stripIsolates(`${billsPill.head}${billsPill.amount}${billsPill.tail}`
                        + (billsPill.kept ? ` · ${billsPill.kept.head}${billsPill.kept.amount}${billsPill.kept.tail}` : ''))}
                    accessibilityHint={billsPill.hint}
                    testID={billsPill.testID}
                >
                    <Text translate={false} style={styles.weeklyPillText} numberOfLines={2}>
                        {billsPill.head}
                        <Text translate={false} style={styles.weeklyPillStrong}>{billsPill.amount}</Text>
                        {billsPill.tail}
                        {billsPill.kept ? (
                            <>
                                {' · '}
                                {billsPill.kept.head}
                                <Text translate={false} style={styles.weeklyPillStrong}>{billsPill.kept.amount}</Text>
                                {billsPill.kept.tail}
                            </>
                        ) : null}
                    </Text>
                    <ChevronRight size={14} color="#6B7280" strokeWidth={2} />
                </Pressable>
            ) : null}

            {focusedLine === 'runway' ? (
                <Pressable
                    ph-label="home.hero-why-runway"
                    onPress={runwayWhy}
                    hitSlop={8}
                    style={styles.fWhyPill}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Why this number')}
                    testID="focused-hero-why"
                >
                    <Text style={styles.fWhyText}>Why this number</Text>
                    <ChevronRight size={14} color="#34D399" />
                </Pressable>
            ) : null}

            {adjustedNoteText && lineShown('adjusted') ? (
                <Animated.Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[styles.adjustedNote, { opacity: adjustedNoteOpacity }]}
                    accessibilityLiveRegion="polite"
                >
                    {adjustedNoteText}
                </Animated.Text>
            ) : null}

            {showPlanLine && planLine && lineShown('plan') ? (
                planLine.target && onPlanLinePress ? (
                    <Pressable
                        onPress={() => onPlanLinePress(planLine)}
                        hitSlop={8}
                        style={styles.zeroReasonPill}
                        accessibilityRole="button"
                        testID="sts-plan-line"
                    >
                        <Text translate={false} style={[styles.zeroReason, styles.zeroReasonTap, styles.zeroReasonPillText, reasonLineHeight]}>{planLine.text}</Text>
                        <ChevronRight size={14} color="#34D399" />
                    </Pressable>
                ) : (
                    <View style={styles.zeroReasonRow}>
                        <Text translate={false} style={[styles.zeroReason, reasonLineHeight]} testID="sts-plan-line">{planLine.text}</Text>
                    </View>
                )
            ) : null}

            {zeroReasonText && lineShown('zero') ? (
                zeroReasonPress ? (
                    <Pressable
                        onPress={zeroReasonPress}
                        hitSlop={8}
                        style={styles.zeroReasonPill}
                        accessibilityRole="button"
                        testID="sts-zero-reason"
                    >
                        <Text translate={false} style={[styles.zeroReason, styles.zeroReasonTap, styles.zeroReasonPillText, reasonLineHeight]}>{zeroReasonText}</Text>
                        <ChevronRight size={14} color="#34D399" />
                    </Pressable>
                ) : (
                    <View style={styles.zeroReasonRow}>
                        <Text translate={false} style={[styles.zeroReason, reasonLineHeight]} testID="sts-zero-reason">{zeroReasonText}</Text>
                    </View>
                )
            ) : null}

            {isStretchMode && (!!stretchEndDate || !!stretchNeedsDate || (!focused && !weeklyMode)) && !allowanceUnavailable && !zeroReasonText && stretchLineFits(current) && (
                stretchNeedsDate ? (
                    onChooseStretchDate ? (
                        <Pressable
                            onPress={onChooseStretchDate}
                            hitSlop={8}
                            style={styles.zeroReasonPill}
                            accessibilityRole="button"
                            testID="stretch-choose-date"
                        >
                            <Text translate={false} style={[styles.zeroReason, styles.zeroReasonTap, styles.zeroReasonPillText]}>
                                {translateUiString('When does your next money come in?')}
                            </Text>
                            <ChevronRight size={14} color="#34D399" />
                        </Pressable>
                    ) : (
                        <Text translate={false} style={[styles.stretchSubtitle, (focused || weeklyMode) && styles.stretchSubtitleSpaced]} testID="stretch-choose-date">
                            {translateUiString('When does your next money come in?')}
                        </Text>
                    )
                ) : (
                    <Text translate={false} style={[styles.stretchSubtitle, (focused || weeklyMode) && styles.stretchSubtitleSpaced]}>
                        {stretchEndDate
                            ? translateUiString('Lasts until {date}')
                                .replace('{date}', formatStretchEndDate(stretchEndDate, getActiveTranslationLanguage()))
                            : translateUiString('Spend this much today so the rest lasts {days} days.')
                                .replace('{days}', String(stretchHorizonDays))}
                    </Text>
                )
            )}

            {/* Goal reserve pill — only on the normal safe-to-spend view:
                hidden in balance-hidden mode, credit-card page, stretch mode,
                and when there is nothing reserved. */}
            {(() => {
                // Goal-reserve footnote. ONE centred line, no container, no
                // chevron, no state: this is a caption on the ring above, not a
                // second component under it. The figure is emphasised by
                // TYPEFACE — mono-bold at the SAME tint as the prose — never by
                // colour, per components/chat/chatTokens.ts. Mirrors the shipped
                // progressLabel/progressFigure pair in chat/ChatHeader.tsx:184.
                if (focused || allowanceUnavailable || isBalanceHidden || isStretchMode) return null;
                // ANY account page, not just credit cards: the reserve comes off
                // the budget envelope, not off one account's balance-over-days
                // figure, and an account page already renders its own centred
                // grey footnote. Two stacked grey captions is the clutter this
                // redesign exists to remove.
                if (currentKind === 'account') return null;

                const lines = goalReserveLines ?? [];
                // The APPLIED figure, not the sum of the lines: lines sum to the
                // REQUESTED reserve, but when the cap binds lib/safeToSpend.ts
                // subtracts only the clamped appliedPerDay — so summing here
                // over-reports and contradicts the ring directly above.
                // No fallback to summing the lines: they carry the REQUESTED (pre-cap)
                // hold, and on a snapshot without appliedTotal (old cache, stretch
                // mode) they are PER-DAY figures — printed as a cycle total under
                // "until payday" they would be wrong. No total = no footnote.
                const totalReserved = goalHoldTotal;
                if (lines.length === 0 || totalReserved == null || !(totalReserved > 0)) return null;

                const cc = currencyCode as CurrencyCode;
                const money = formatMoney(totalReserved, cc);
                // Currency-agnostic zero gate — never print "£0.00 held".
                // formatMoney is Intl-backed per ISO fraction digits, so OMR's 3
                // decimals and JPY's 0 both behave without a hardcoded epsilon.
                if (money === formatMoney(0, cc)) return null;
                const amount = formatIsolatedAmount('', money);

                // Clamp by code point BEFORE substitution: RN ellipsizes at the
                // tail, so in a locale that puts {goal} first (tr does) tail
                // truncation would eat the figure instead of the name.
                const rawName = lines.length === 1 ? (lines[0].name ?? '').trim() : '';
                const cps = Array.from(rawName);
                const goalName = cps.length <= GOAL_NAME_MAX
                    ? rawName
                    : `${cps.slice(0, GOAL_NAME_MAX - 1).join('').trimEnd()}…`;

                // Translate the TEMPLATE, then substitute — translateUiString is
                // source-keyed, so an already-interpolated sentence never matches
                // a key. Deliberately no count: 2 goals and 47 goals render the
                // same string, which keeps Arabic's dual/paucal out of a table
                // that cannot express them.
                // "Holding £X for … until payday" is exactly true: the whole-cycle
                // hold comes out of the pool and stays out until payday. The old
                // "set aside TODAY" quoted a per-day figure (hold ÷ cycle days)
                // while today's ring deducts hold ÷ days REMAINING.
                const template = goalName
                    ? translateUiString('Holding {amount} for {goal} until payday')
                    : translateUiString('Holding {amount} for your goals until payday');

                // Split the translated template so the mono span lands wherever
                // the translator put the figure.
                const at = template.indexOf('{amount}');
                const head = at >= 0 ? template.slice(0, at) : '';
                const tail = at >= 0 ? template.slice(at + '{amount}'.length) : ` ${template}`;
                const fill = (part: string, name: string) => fillTokens(part, { '{goal}': name });

                return (
                    <Text
                        // Already translated above; components/Text must not take
                        // a second lookup pass over these fragments.
                        translate={false}
                        style={styles.goalReserveNote}
                        numberOfLines={2}
                        // VoiceOver gets the unclamped name and no bidi marks.
                        accessibilityLabel={stripIsolates(`${fill(head, rawName)}${money}${fill(tail, rawName)}`)}
                    >
                        {fill(head, isolateName(goalName))}
                        <Text translate={false} style={styles.goalReserveAmount}>{amount}</Text>
                        {fill(tail, isolateName(goalName))}
                    </Text>
                );
            })()}

            {belowRing}

            {/* One quiet card on the dashboard's own surface: label left,
                figure right, one hairline between rows. The wallet row is the
                only tappable one (edit balance); the others are read-only. */}
            {focused ? (
                <Pressable
                    ph-label="home.wallet-edit"
                    onPress={onEditWallet}
                    style={styles.fWalletRow}
                    accessibilityRole="button"
                    accessibilityLabel={fillTokens(translateUiString('Update {wallet} balance'), { '{wallet}': walletName })}
                    testID="focused-hero-wallet"
                >
                    <Text translate={false} style={styles.fWalletLabel} numberOfLines={1}>{mainRowLabel}</Text>
                    {isBalanceHidden ? <HiddenAmount currencyCode={currencyCode} variant="inline" /> : (
                        <Text translate={false} style={styles.fWalletAmount}>{formatMoney(walletBalance, currencyCode as CurrencyCode)}</Text>
                    )}
                    <Pencil size={14} color="#64748B" />
                </Pressable>
            ) : (
            <View style={styles.walletCard}>
                <Pressable onPress={onEditWallet} style={[styles.walletRow, showTotal || showPots ? styles.walletRowDivider : null]}
                    accessibilityRole="button" accessibilityLabel={fillTokens(translateUiString('Update {wallet} balance'), { '{wallet}': walletName })}>
                    <Text translate={false} style={styles.walletLabel} numberOfLines={1}>{mainRowLabel}</Text>
                    <View style={styles.walletFigure}>
                        {isBalanceHidden ? <HiddenAmount currencyCode={currencyCode} variant="inline" /> : (
                            <Text translate={false} style={styles.walletAmount}>{formatMoney(walletBalance, currencyCode as CurrencyCode)}</Text>
                        )}
                        <Pencil size={14} color="#64748B" />
                    </View>
                </Pressable>
                {showTotal && totalDebt > 0 ? (
                    <View style={[styles.walletRow, styles.walletRowDivider]}>
                        <Text style={styles.walletLabel}>Tracked debt</Text>
                        {isBalanceHidden ? <HiddenAmount currencyCode={currencyCode} variant="inline" /> :
                            <Text translate={false} style={styles.walletAmount}>{formatMoney(-totalDebt, currencyCode as CurrencyCode)}</Text>}
                    </View>
                ) : null}
                {showTotal ? (
                    <View style={[styles.walletRow, showPots ? styles.walletRowDivider : null]}>
                        <Text style={styles.walletLabel} numberOfLines={1}>Total, incl. savings & debt</Text>
                        {isBalanceHidden ? <HiddenAmount currencyCode={currencyCode} variant="inline" /> : (
                            <Text translate={false} style={styles.walletSecondary}>{formatMoney(heroDisplayed, currencyCode as CurrencyCode)}</Text>
                        )}
                    </View>
                ) : null}
                {showPots ? (
                    <View style={styles.walletRow}>
                        <Text style={styles.walletLabel} numberOfLines={1}>Locked in Pots</Text>
                        {isBalanceHidden ? <HiddenAmount currencyCode={currencyCode} variant="inline" /> : (
                            <Text translate={false} style={styles.walletSecondary}>{formatMoney(lockedInPots as number, currencyCode as CurrencyCode)}</Text>
                        )}
                    </View>
                ) : null}
            </View>
            )}
            {/* Every other account in its own card, so the main account's
                total above never looks like it includes them. Each row opens
                that account's own screen, where its balance is changed (the
                pencil above only ever updates the main account). */}
            {!focused && otherAccounts.length ? (
                <View style={styles.otherAccounts}>
                    <Text style={styles.otherAccountsTitle}>Other accounts</Text>
                    <View style={[styles.walletCard, styles.otherAccountsCard]}>
                        {visibleOtherAccounts.map((acc, idx) => {
                            const rowStyle = [styles.walletRow, idx < visibleOtherAccounts.length - 1 || hiddenOtherCount > 0 ? styles.walletRowDivider : null];
                            const content = (
                                <>
                                    <Text translate={false} style={styles.walletLabel} numberOfLines={1}>{acc.label}</Text>
                                    <View style={styles.walletFigure}>
                                        {isBalanceHidden ? <HiddenAmount currencyCode={currencyCode} variant="inline" /> : (
                                            <Text translate={false} numberOfLines={1}
                                                style={[styles.walletSecondary, acc.isNegativeBalance ? { color: RING_OVERDRAWN } : null]}>
                                                {otherAccountFigure(acc)}
                                            </Text>
                                        )}
                                        {onOpenAccount ? <ChevronRight size={16} color="#64748B" /> : null}
                                    </View>
                                </>
                            );
                            return onOpenAccount ? (
                                <Pressable key={acc.id} onPress={() => onOpenAccount(acc)} style={rowStyle}
                                    accessibilityRole="button"
                                    accessibilityLabel={isBalanceHidden ? acc.label : `${acc.label}, ${otherAccountFigure(acc)}`}>
                                    {content}
                                </Pressable>
                            ) : (
                                <View key={acc.id} style={rowStyle}>{content}</View>
                            );
                        })}
                        {hiddenOtherCount > 0 ? (
                            <Pressable onPress={() => setShowAllAccounts(true)} style={styles.walletRow} accessibilityRole="button">
                                <Text translate={false} style={styles.walletLabel}>
                                    {translateUiString('Show {count} more').replace('{count}', String(hiddenOtherCount))}
                                </Text>
                                <ChevronDown size={16} color="#64748B" />
                            </Pressable>
                        ) : null}
                    </View>
                </View>
            ) : null}
        </View>
    );
};

// Memoize so dashboard re-renders (e.g. from unrelated state changes — modals,
// realtime listeners, focus refetches) don't replay the BalanceHeader subtree.
// Props are scalars + the safeToSpendPages array reference; the dashboard hook
// already keeps pages stable across identical refetches.
export const BalanceHeader = memo(BalanceHeaderImpl);

const styles = StyleSheet.create({
    // Same surface + radius as every other dashboard card (index.tsx styles.card).
    otherAccounts: { alignSelf: 'stretch', marginTop: 20 },
    otherAccountsTitle: { color: '#9CA3AF', fontSize: 13, fontFamily: 'Inter_500Medium', marginBottom: 8, marginLeft: 4 },
    otherAccountsCard: { marginTop: 0 },
    walletCard: { alignSelf: 'stretch', marginTop: 18, borderRadius: 16, backgroundColor: '#1F2937', paddingHorizontal: 16, paddingVertical: 4 },
    walletRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52 },
    walletRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#374151' },
    walletLabel: { flexShrink: 1, color: '#9CA3AF', fontSize: 14, fontFamily: 'Inter_400Regular' },
    walletFigure: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    walletAmount: { color: '#F9FAFB', fontSize: 20, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    walletSecondary: { color: '#F9FAFB', fontSize: 16, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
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
        height: PAGER_HEIGHT,
    },
    pageScrollInner: {
        alignItems: 'center',
    },
    pageItem: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        height: PAGER_HEIGHT,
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
    // Bank-native pots folded under a current account (e.g. Monzo pots) — a
    // quiet muted-green line, never a page of its own (a locked pot must not
    // present as spendable "£X/day").
    potsNote: {
        fontSize: 11,
        color: '#6B9E85',
        fontFamily: 'Inter_500Medium',
        marginTop: 3,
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
    // Weekly mode: the daily average, one quiet pill under the ring (same surface and
    // radius language as the wallet card, so it reads as part of the dashboard).
    weeklyPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        gap: 8,
        marginTop: 6,
        marginBottom: 6,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: '#1F2937',
        maxWidth: '92%',
    },
    weeklyPillDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    weeklyPillText: {
        flexShrink: 1,
        color: '#9CA3AF',
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_500Medium',
    },
    weeklyPillStrong: {
        color: '#F9FAFB',
        fontFamily: 'Inter_600SemiBold',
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
    ringTopCaption: {
        fontSize: 11,
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
        marginBottom: 2,
        maxWidth: RING_INNER_WIDTH - 16,
        textAlign: 'center',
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
    // Under the bills pill there is no ring gap to pull up into.
    stretchSubtitleSpaced: { marginTop: 8 },
    stretchSubtitle: {
        color: '#888888',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: -8,
        marginBottom: 12,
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
    // Zero-state reason (audit B6): one quiet line, neutral grey; an emerald
    // chevron marks the ones that open something.
    zeroReasonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        alignSelf: 'stretch',
        paddingHorizontal: 24,
        marginTop: 2,
        marginBottom: 8,
    },
    zeroReason: {
        flexShrink: 1,
        color: '#9CA3AF',
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
    },
    zeroReasonTap: { color: '#34D399' },
    // Tappable reason: a soft emerald pill so it reads as a button (design rule 3).
    zeroReasonPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        gap: 6,
        maxWidth: '76%',
        minHeight: 36,
        paddingVertical: 8,
        paddingLeft: 16,
        paddingRight: 10,
        marginTop: 4,
        marginBottom: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(52,211,153,0.28)',
        backgroundColor: 'rgba(52,211,153,0.10)',
    },
    zeroReasonPillText: { color: '#A7F3D0', fontSize: 12, lineHeight: 16 },
    captionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 3,
    },
    editBtn: {
        padding: 4,
    },
    // Goal reserve pill — compact, muted, non-alarming. Sits between the ring
    // area and the Total Balance row so it is clearly secondary information.
    // Goal-reserve footnote. No container by design: a caption on the ring
    // above, not a second component under it. Margins inherited from the
    // deleted goalReserveWrap so nothing below shifts. Emphasis on the figure
    // is by TYPEFACE, never colour — components/chat/chatTokens.ts.
    goalReserveNote: {
        alignSelf: 'stretch',
        paddingHorizontal: 24,
        marginTop: 2,
        marginBottom: 10,
        textAlign: 'center',
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
        color: C.muted,
    },
    // Family + colour + tracking ONLY — no fontSize/lineHeight. A nested Text
    // with its own metrics shifts the iOS baseline and jitters the line box;
    // mono already reads optically heavier at the same size, which IS the
    // emphasis mechanism. Same shape as ChatHeader's progressFigure.
    // ── Focused hero ──
    fStreakChip: { fontSize: 13, lineHeight: 18, color: '#F59E0B', fontFamily: 'Inter_600SemiBold' },
    fEyeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    fWhyPill: {
        flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, minHeight: 44,
        paddingLeft: 16, paddingRight: 10, marginTop: 4, marginBottom: 4,
    },
    fWhyText: { color: '#34D399', fontSize: 14, lineHeight: 18, fontFamily: 'Inter_600SemiBold' },
    fWalletRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', gap: 10,
        minHeight: 44, paddingHorizontal: 16, marginTop: 6,
    },
    fWalletLabel: { flexShrink: 1, color: '#9CA3AF', fontSize: 14, fontFamily: 'Inter_400Regular' },
    fWalletAmount: { color: '#F9FAFB', fontSize: 18, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    fUnavailableCard: {
        alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#1F2937', borderRadius: 20,
        paddingTop: 24, paddingHorizontal: 20, paddingBottom: 12,
    },
    fUnavailableRing: { width: RING_SIZE, height: RING_SIZE },
    fUnavailableTitle: { marginTop: 18, color: '#FFFFFF', fontSize: 19, lineHeight: 26, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
    fUnavailableBody: { marginTop: 6, maxWidth: 280, color: '#9CA3AF', fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular', textAlign: 'center' },
    fRetry: { marginTop: 8, minHeight: 48, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
    fRetryText: { color: '#34D399', fontSize: 15, lineHeight: 20, fontFamily: 'Inter_600SemiBold' },
    fOfflineNote: { marginTop: 16, paddingHorizontal: 12, color: '#9CA3AF', fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular', textAlign: 'center' },
    goalReserveAmount: {
        fontFamily: MONO,
        color: C.muted,
        letterSpacing: -0.2,
    },
});
