// components/SafeToSpendWhySheet.tsx
//
// "Why this number": the lines that add up to today's daily allowance
// (audit B6, 2026-09-29). Read-only, one quiet button. Every figure comes from
// buildSafeToSpendBreakdown (lib/safeToSpendBreakdown.ts), which is unit-tested
// to reconcile to the ring's `dailyAllowance` — nothing is computed here.
//
// In-tree via ScreenOverlay, like BankNameSheet: the dashboard renders it as a
// direct child of the screen root, after the scroll content (an overlay nested
// in the hero would be boxed into it). User-tapped, but the overlay costs
// nothing and can never be orphaned as a native window.
//
// "Ask Atlas about this" (2026-10-07): a quiet link above the one action. It
// hands the sheet's own lines to Atlas as the first message, so the chat is
// about exactly these figures (Atlas's context has the daily amount, not how
// it is built) and the user can talk through why, and what they could change.

import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { currencyMinorUnitFactor, formatMoney, type CurrencyCode } from '../constants/Currencies';
import { Analytics } from '../lib/analytics';
import { formatIsolatedAmount, isolateName, stripIsolates } from '../lib/currencyBidi';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { fillPlanTokens, planDayLabel } from '../lib/planCopy';
import { requestPlanDaySheet } from '../lib/planDaySheetEvents';
import { displayBreakdown, type BreakdownPlanRow, type BreakdownRow, type SafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import type { WeeklySafeToSpend } from '../lib/weeklySafeToSpend';
import { accent, border, moneyFont, radius, surface, text } from '../constants/designTokens';
import { KeptAsideRow } from './KeptAsideRow';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

// Row-dot / bar-segment colours: what each deduction is, at a glance.
const DOT: Record<string, string> = { bills: '#f59e0b', keptAside: '#38BDF8', assumed: '#66748c', goals: '#a78bfa' };
const SKY = '#38BDF8';

// The message "Ask Atlas about this" sends: these two around the sheet's lines. Worded so
// Atlas's purchase / stretch / saving checks don't read it as "can I spend £x a day?" (they
// did for "safe-to-spend" and would for an amount plus a "?"): no spend wording, no "?".
export const ATLAS_ASK_INTRO = 'This is how my daily amount adds up:';
export const ATLAS_ASK_QUESTION = "Walk me through why it's this number, and what I could change to make it work better for me.";

interface Props {
    visible: boolean;
    onClose: () => void;
    breakdown: SafeToSpendBreakdown | null;
    currencyCode: string;
    /** Plans can be made for this user (a payday, no runway, a daily number): shows the
     *  quiet "Plan a bigger day" link. Omit/false hides it. */
    plansSupported?: boolean;
    /** The hero headlines the week: shown first (allowance, spent, left, the daily average),
     *  with the daily breakdown below it as "how today's amount adds up". */
    weekly?: WeeklySafeToSpend | null;
    /** Focused Home: the sheet also lists what left the hero (money held for goals, the next
     *  bill, the income hint). False/omitted = the sheet exactly as before. */
    focused?: boolean;
    /** Focused only. Total held for goals until payday (lib/heroGoalHold resolveGoalHoldTotal),
     *  positive major units. Omit/null/0 hides the row. */
    heldForGoals?: number | null;
    /** Focused only. The next upcoming bill: `name` as the user knows it, `dayLabel` already in
     *  the user's language ("Sunday", "12 November"), `amount` positive. Omit/null hides it. */
    upcomingBill?: { name: string; dayLabel: string; amount: number } | null;
    /** Focused only. The windfall / income-cadence hint the hero used to show, already
     *  translated. Omit/null/'' hides it. */
    hint?: string | null;
    /** The kept-aside amount (lib/keptAside.ts) and how much of it fits after bills. */
    keptAside?: number;
    keptAsideCovered?: number | null;
    /** Opens the kept-aside editor. Shown only when the figure counts no bills: with bills,
     *  "£700 for bills ›" opens the bills sheet, which has the same row. Omit to hide it. */
    onChangeKeptAside?: () => void;
}

/** A row label in the user's language, with a single goal's name filled in. */
function rowLabel(label: string, goalName: string | null | undefined): string {
    const template = translateUiString(label);
    return goalName ? fillTokens(template, { '{goal}': isolateName(goalName) }) : template;
}

/** The plan row's label in the user's language, its {label} / {day} / {count} filled in. */
function planRowLabel(plan: BreakdownPlanRow): string {
    // One pass (fillPlanTokens): a label the user typed as "{day}" stays literal.
    return fillPlanTokens(translateUiString(plan.label), {
        '{label}': plan.planLabel ? isolateName(plan.planLabel) : '',
        '{day}': plan.planDate ? planDayLabel(plan.planDate, new Date()) : '',
        '{count}': String(plan.planCount),
    });
}

export function SafeToSpendWhySheet({ visible, onClose, breakdown, currencyCode, plansSupported = false, weekly = null, focused = false, heldForGoals = null, upcomingBill = null, hint = null, keptAside = 0, keptAsideCovered = null, onChangeKeptAside }: Props) {
    const cc = currencyCode as CurrencyCode;
    // At the largest accessibility text sizes a label and its amount can't share a line (the label
    // was squeezed to a few letters per line), so each row stacks: label above amount. And the
    // sheet is never taller than the screen: it scrolls instead of running under the status bar.
    const { fontScale, width: windowWidth } = useWindowDimensions();
    const stacked = fontScale > 1.5;
    const rowStyle = [styles.row, stacked && styles.rowStacked];
    const money = (n: number) => formatIsolatedAmount('', formatMoney(n, cc));
    // Rows and total rounded together so the printed lines add up to the minor unit.
    const shown = breakdown ? displayBreakdown(breakdown, currencyMinorUnitFactor(cc)) : null;
    const perDay = (n: number) => translateUiString('{amount}/day').replace('{amount}', money(n));
    // A big day moves money BETWEEN days after the spread: its one row is per-day and signed.
    const signedPerDay = (n: number) => translateUiString('{amount}/day').replace(
        '{amount}', formatIsolatedAmount('', `${n > 0 ? '+' : ''}${formatMoney(n, cc)}`));
    const plan = shown?.plan && breakdown?.basis !== 'stretch' ? shown.plan : null;
    // The week block: three rows that add up, then the average a day it works out to.
    const week = weekly && !weekly.noAllowance ? weekly : null;
    const weekAverage = week && week.left > 0
        ? (week.daysLeft <= 1 ? null : (week.endsAtPayday
            ? translateUiString('About {amount} a day until payday')
            : translateUiString('About {amount} a day until Sunday')).replace('{amount}', money(week.perDay)))
        : null;

    // The sheet renders nothing without a breakdown. If the data disappears while
    // it is open (a stale/logged-out snapshot, a runway taking over), ask the
    // parent to close it now — otherwise its `visible` flag stays true and the
    // sheet re-pops the moment a breakdown returns. Belt and braces with the
    // dashboard's own effect; harmless when the parent already closed it.
    useEffect(() => {
        if (visible && !breakdown) onClose();
    }, [visible, breakdown, onClose]);

    // The answer: the same figure the last row prints, set large at the top.
    const daily = breakdown
        ? (breakdown.basis === 'stretch' ? breakdown.perDay : plan && shown?.perDay != null ? shown.perDay : breakdown.perDay)
        : 0;
    // "{amount}/day" split around the amount so the figure can be big and the rest small.
    const [dayPrefix, daySuffix] = translateUiString('{amount}/day').split('{amount}');

    // The first row (budget left / cash) is the starting pot; every other row is shown beneath it
    // with a dot, and the bar splits the pot into those parts plus what is left to spread.
    const rows = shown?.rows ?? [];
    const source = rows.find(r => r.key === 'budgetLeft' || r.key === 'cash') ?? null;
    const rest = rows.filter(r => r !== source);
    const spread = Math.max(0, shown?.pool ?? 0);
    const segments = source && source.amount > 0
        ? [
            ...rest.filter(r => r.amount < 0).map(r => ({ key: r.key, size: -r.amount, color: DOT[r.key] ?? '#66748c' })),
            { key: 'spread', size: spread, color: accent.base },
        ].filter(seg => seg.size > 0)
        : [];

    // The "÷ days" line: its label, and the per-day figure it prints (with a plan, the
    // plan-less figure, then the plan row, then the daily amount: every line adds up).
    const daysLabel = breakdown?.days === 1
        ? translateUiString('÷ 1 day')
        : translateUiString('÷ {days} days').replace('{days}', String(breakdown?.days ?? 0));
    const dividedPerDay = !breakdown ? 0
        : breakdown.basis === 'stretch' ? breakdown.perDayBeforeHold
            : plan && shown?.perDayBeforePlan != null ? shown.perDayBeforePlan : breakdown.perDay;
    // Focused: what left the hero. Each only when it exists and is not a printed zero.
    const heldShown = focused && heldForGoals != null && money(heldForGoals) !== money(0) && heldForGoals > 0 ? heldForGoals : null;
    const billShown = focused && upcomingBill && upcomingBill.amount > 0 ? upcomingBill : null;
    const billLabel = billShown
        ? fillTokens(translateUiString('Upcoming · {name} on {day}'), { '{name}': isolateName(billShown.name), '{day}': billShown.dayLabel })
        : null;
    const hintShown = focused && hint ? hint : null;
    const tomorrowLine = breakdown?.tomorrow != null && breakdown.tomorrow > 0
        ? translateUiString('From tomorrow: {amount}/day').replace('{amount}', money(breakdown.tomorrow))
        : null;

    // Every line the sheet shows, top to bottom, in the user's language, sent as the
    // user's first message. Bidi isolates are display-only and never go to a model.
    const askAtlas = () => {
        if (!breakdown) return;
        const line = (label: string, amount: string) => `${label}: ${amount}`;
        const lines: string[] = [];
        if (breakdown.basis === 'cash') lines.push(translateUiString('Limited by the cash in your accounts'));
        if (breakdown.pacing === 'no_logging') lines.push(translateUiString("You haven't logged spending this cycle, so we're assuming your usual pace"));
        if (breakdown.overBudget > 0) {
            lines.push(translateUiString("You're {amount} over budget this cycle").replace('{amount}', money(breakdown.overBudget)));
        }
        if (week) {
            lines.push(line(translateUiString('Allowance this week'), money(week.total)));
            lines.push(line(translateUiString('Spent so far'), money(-week.spent)));
            lines.push(line(translateUiString('Left this week'), money(week.left)));
            if (weekAverage) lines.push(weekAverage);
            lines.push('', translateUiString("How today's amount adds up"));
        }
        for (const row of rows) lines.push(line(rowLabel(row.label, row.goalName), money(row.amount)));
        lines.push(line(translateUiString('Available to spread'), money(spread)));
        lines.push(line(daysLabel, perDay(dividedPerDay)));
        if (plan) lines.push(line(planRowLabel(plan), signedPerDay(plan.amount)));
        if (breakdown.basis === 'stretch') lines.push(line(translateUiString('Held for your goals'), perDay(-breakdown.perDayHold)));
        lines.push(line(translateUiString('Your daily amount'), perDay(daily)));
        if (heldShown != null) lines.push(line(translateUiString('Held for your goals'), money(heldShown)));
        if (billShown && billLabel) lines.push(line(stripIsolates(billLabel), money(billShown.amount)));
        if (hintShown) lines.push(hintShown);
        if (tomorrowLine) lines.push(tomorrowLine);
        const ask = stripIsolates([translateUiString(ATLAS_ASK_INTRO), lines.join('\n'), translateUiString(ATLAS_ASK_QUESTION)].join('\n\n'));
        Analytics.stsWhyAtlasOpened({ weekly: !!week });
        onClose();
        router.push(`/assistant/atlas?ask=${encodeURIComponent(ask)}` as never);
    };

    const renderRow = (row: BreakdownRow, first: boolean) => (
        <View key={row.key}>
            {first ? null : <View style={styles.divider} />}
            <View style={[rowStyle, styles.listRow]}>
                <View style={styles.labelWrap}>
                    <View style={[styles.dot, { backgroundColor: DOT[row.key] ?? '#66748c' }]} />
                    <Text translate={false} style={styles.rowLabel} numberOfLines={3}>
                        {rowLabel(row.label, row.goalName)}
                    </Text>
                </View>
                <Text translate={false} style={styles.rowAmount}>{money(row.amount)}</Text>
            </View>
        </View>
    );

    return (
        <ScreenOverlay visible={visible && !!breakdown} onRequestClose={onClose} animationType="fade" style={styles.dim} testID="sts-why-sheet">
            {/* The scrim above the sheet closes it. The sheet is a SIBLING, not a child of the scrim:
                a ScrollView inside a Pressable would not scroll, and at the largest text sizes
                this sheet has to. */}
            <Pressable
                style={styles.backdrop}
                onPress={onClose}
                testID="sts-why-backdrop"
                accessibilityLabel="Close"
            />
            <View style={styles.sheet}>
                {/* A soft green glow behind the top of the sheet. */}
                <Svg style={styles.glow} width={windowWidth} height={220} pointerEvents="none">
                    <Defs>
                        <RadialGradient id="stsWhyGlow" cx="50%" cy="0%" rx="70%" ry="100%" fx="50%" fy="0%">
                            <Stop offset="0" stopColor={accent.base} stopOpacity={0.18} />
                            <Stop offset="1" stopColor={accent.base} stopOpacity={0} />
                        </RadialGradient>
                    </Defs>
                    <Rect x="0" y="0" width={windowWidth} height={220} fill="url(#stsWhyGlow)" />
                </Svg>
                <View style={styles.handle} />
                {breakdown ? (
                    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
                        <View style={styles.header}>
                            <Text style={styles.title} accessibilityRole="header">Why this number</Text>
                            <Pressable
                                onPress={onClose}
                                style={styles.closeX}
                                testID="sts-why-x"
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Close')}
                                hitSlop={8}
                            >
                                <View style={styles.closeXDisc}>
                                    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none" stroke={text.secondary} strokeWidth={2} strokeLinecap="round">
                                        <Path d="M2 2l10 10M12 2L2 12" />
                                    </Svg>
                                </View>
                            </Pressable>
                        </View>

                        <View style={styles.hero} accessible accessibilityLabel={perDay(daily)}>
                            {dayPrefix ? <Text translate={false} style={styles.heroUnit}>{dayPrefix}</Text> : null}
                            <Text translate={false} style={styles.heroAmount} adjustsFontSizeToFit numberOfLines={1} testID="sts-why-hero">
                                {money(daily)}
                            </Text>
                            {daySuffix ? <Text translate={false} style={styles.heroUnit}>{daySuffix}</Text> : null}
                        </View>

                        {breakdown.basis === 'cash' ? (
                            <View style={[styles.callout, styles.calloutSky]}>
                                <Text style={styles.calloutSkyText}>Limited by the cash in your accounts</Text>
                            </View>
                        ) : null}
                        {breakdown.pacing === 'no_logging' ? (
                            <View style={[styles.callout, styles.calloutAmber]}>
                                <Text translate={false} style={styles.calloutAmberText} testID="sts-why-pacing">
                                    {translateUiString("You haven't logged spending this cycle, so we're assuming your usual pace")}
                                </Text>
                            </View>
                        ) : null}
                        {breakdown.overBudget > 0 ? (
                            <View style={[styles.callout, styles.calloutAmber]}>
                                <Text translate={false} style={styles.calloutAmberText} testID="sts-why-over-budget">
                                    {translateUiString("You're {amount} over budget this cycle")
                                        .replace('{amount}', money(breakdown.overBudget))}
                                </Text>
                            </View>
                        ) : null}

                        {week ? (
                            <View testID="sts-why-week">
                                <View style={styles.card}>
                                    <View style={[rowStyle, styles.listRow]}>
                                        <Text style={styles.rowLabel}>Allowance this week</Text>
                                        <Text translate={false} style={styles.rowAmount}>{money(week.total)}</Text>
                                    </View>
                                    <View style={styles.divider} />
                                    <View style={[rowStyle, styles.listRow]}>
                                        <Text style={styles.rowLabel}>Spent so far</Text>
                                        <Text translate={false} style={styles.rowAmount}>{money(-week.spent)}</Text>
                                    </View>
                                    <View style={[rowStyle, styles.strip]}>
                                        <Text style={styles.stripLabel}>Left this week</Text>
                                        <Text translate={false} style={styles.stripAmount}>{money(week.left)}</Text>
                                    </View>
                                </View>
                                {weekAverage ? <Text translate={false} style={styles.weekAverage}>{weekAverage}</Text> : null}
                                <Text style={styles.sectionHeading}>How today's amount adds up</Text>
                            </View>
                        ) : null}

                        {/* What you have, and where it goes. */}
                        <View style={styles.card}>
                            {source ? (
                                <View style={styles.sourceBlock}>
                                    <View style={rowStyle}>
                                        <Text translate={false} style={styles.sourceLabel} numberOfLines={3}>
                                            {rowLabel(source.label, source.goalName)}
                                        </Text>
                                        <Text translate={false} style={styles.sourceAmount}>{money(source.amount)}</Text>
                                    </View>
                                    {segments.length > 0 ? (
                                        <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                                            {segments.map(seg => (
                                                <View key={seg.key} style={{ flexGrow: seg.size, flexShrink: 1, flexBasis: 0, backgroundColor: seg.color }} />
                                            ))}
                                        </View>
                                    ) : null}
                                </View>
                            ) : null}
                            {rest.map((row, i) => renderRow(row, i === 0 && !source))}
                            <View style={[rowStyle, styles.strip]}>
                                <Text style={styles.stripLabel}>Available to spread</Text>
                                <Text translate={false} style={styles.stripAmount}>{money(spread)}</Text>
                            </View>
                        </View>

                        {/* Spread over the days left. */}
                        <View style={[styles.card, styles.cardAfterFirst]}>
                            <View style={[rowStyle, styles.listRow]}>
                                <Text translate={false} style={styles.rowLabel}>{daysLabel}</Text>
                                <Text translate={false} style={styles.rowAmount}>{perDay(dividedPerDay)}</Text>
                            </View>
                            {plan ? (
                                <>
                                    <View style={styles.divider} />
                                    <View style={[rowStyle, styles.listRow]}>
                                        <Text translate={false} style={styles.rowLabel} numberOfLines={3} testID="sts-why-plan-label">
                                            {planRowLabel(plan)}
                                        </Text>
                                        <Text translate={false} style={styles.rowAmount} testID="sts-why-plan-amount">
                                            {signedPerDay(plan.amount)}
                                        </Text>
                                    </View>
                                </>
                            ) : null}
                            {breakdown.basis === 'stretch' ? (
                                <>
                                    <View style={styles.divider} />
                                    <View style={[rowStyle, styles.listRow]}>
                                        <Text style={styles.rowLabel}>Held for your goals</Text>
                                        <Text translate={false} style={styles.rowAmount}>{perDay(-breakdown.perDayHold)}</Text>
                                    </View>
                                </>
                            ) : null}
                            <View style={[rowStyle, styles.strip]}>
                                <Text style={styles.stripLabel}>Your daily amount</Text>
                                <Text translate={false} style={styles.stripAmount}>{perDay(daily)}</Text>
                            </View>
                        </View>

                        {heldShown != null || billShown ? (
                            <View style={[styles.card, styles.cardAfterFirst]} testID="sts-why-left-hero">
                                {heldShown != null ? (
                                    <View style={[rowStyle, styles.listRow]}>
                                        <View style={styles.labelWrap}>
                                            <View style={[styles.dot, { backgroundColor: DOT.goals }]} />
                                            <View style={styles.heldLabels}>
                                                <Text style={styles.rowLabel}>Held for your goals</Text>
                                                <Text style={styles.rowSub}>until payday</Text>
                                            </View>
                                        </View>
                                        <Text translate={false} style={styles.rowAmount} testID="sts-why-held">{money(heldShown)}</Text>
                                    </View>
                                ) : null}
                                {heldShown != null && billShown ? <View style={styles.divider} /> : null}
                                {billShown && billLabel ? (
                                    <View style={[rowStyle, styles.listRow]}>
                                        <View style={styles.labelWrap}>
                                            <View style={[styles.dot, { backgroundColor: DOT.bills }]} />
                                            <Text translate={false} style={styles.rowLabel} numberOfLines={3}>{billLabel}</Text>
                                        </View>
                                        <Text translate={false} style={styles.rowAmount} testID="sts-why-upcoming">{money(billShown.amount)}</Text>
                                    </View>
                                ) : null}
                            </View>
                        ) : null}

                        {hintShown ? <Text translate={false} style={styles.hint} testID="sts-why-hint">{hintShown}</Text> : null}

                        {tomorrowLine ? <Text translate={false} style={styles.tomorrow}>{tomorrowLine}</Text> : null}

                        {/* Everyone can keep money aside: with no bills there is no bills sheet,
                            so the row lives here (docs/design/bills-reserve-buffer/BUILD-PLAN.md). */}
                        {onChangeKeptAside && !rows.some(r => r.key === 'bills' && r.amount !== 0) ? (
                            <KeptAsideRow
                                keptAside={keptAside}
                                keptAsideCovered={keptAsideCovered}
                                currencyCode={currencyCode}
                                onPress={() => { onClose(); onChangeKeptAside(); }}
                                style={styles.cardAfterFirst}
                                testID="sts-why-kept-aside"
                                coveredTestID="sts-why-kept-covered"
                            />
                        ) : null}

                        {/* A quiet way to talk the number through, above the one action. */}
                        <Pressable
                            onPress={askAtlas}
                            style={styles.atlasLink}
                            testID="sts-why-atlas"
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Ask Atlas about this')}
                        >
                            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={accent.light} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
                            </Svg>
                            <Text style={styles.atlasLinkText}>Ask Atlas about this</Text>
                            <Svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke={accent.light} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M6 3l5 5-5 5" />
                            </Svg>
                        </Pressable>

                        {/* One action. With plans it is "Plan a bigger day"; otherwise a quiet Close. */}
                        {plansSupported ? (
                            <Pressable
                                onPress={() => { onClose(); requestPlanDaySheet({ source: 'manual' }); }}
                                style={styles.primaryWrap}
                                testID="sts-why-plan-link"
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Plan a bigger day')}
                            >
                                <View style={styles.primary}>
                                    <Text style={styles.primaryText}>Plan a bigger day</Text>
                                    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none" stroke={accent.onAccent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                        <Path d="M6 3l5 5-5 5" />
                                    </Svg>
                                </View>
                            </Pressable>
                        ) : (
                            <Pressable onPress={onClose} style={styles.closeBtn} testID="sts-why-close" accessibilityRole="button">
                                <Text style={styles.closeText}>Close</Text>
                            </Pressable>
                        )}
                    </ScrollView>
                ) : null}
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    // The dim covers the whole overlay (behind the sheet's rounded corners too).
    dim: { backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    backdrop: { flex: 1 },
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: border.accent,
        paddingHorizontal: 16,
        paddingBottom: 28,
        // Never taller than the area the overlay covers (the status bar and header stay clear);
        // the content scrolls inside. No effect while it all fits.
        maxHeight: '100%',
        overflow: 'hidden',
    },
    glow: { position: 'absolute', top: 0, left: 0 },
    handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10 },
    // flexGrow 0: the scroller is exactly as tall as its content up to the sheet's maxHeight.
    scroll: { flexGrow: 0 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingLeft: 4 },
    title: { flexShrink: 1, color: text.primary, fontSize: 17, lineHeight: 22, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    closeX: { width: 44, height: 44, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
    closeXDisc: { width: 32, height: 32, borderRadius: 16, backgroundColor: surface.subtle, alignItems: 'center', justifyContent: 'center' },
    hero: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4, paddingTop: 2, paddingBottom: 20 },
    heroAmount: { flexShrink: 1, color: text.bright, fontSize: 56, lineHeight: 64, fontFamily: moneyFont, letterSpacing: -2 },
    heroUnit: { color: text.secondary, fontSize: 16, fontFamily: 'Inter_500Medium' },
    callout: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 16 },
    calloutSky: { backgroundColor: 'rgba(56,189,248,0.09)', borderColor: 'rgba(56,189,248,0.22)' },
    calloutSkyText: { color: '#bae6fd', fontSize: 14, lineHeight: 19, fontFamily: 'Inter_500Medium' },
    calloutAmber: { backgroundColor: 'rgba(245,158,11,0.09)', borderColor: 'rgba(245,158,11,0.26)' },
    calloutAmberText: { color: '#fde68a', fontSize: 14, lineHeight: 19, fontFamily: 'Inter_500Medium' },
    card: { borderRadius: radius.panel, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline, overflow: 'hidden' },
    cardAfterFirst: { marginTop: 12 },
    sourceBlock: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 },
    sourceLabel: { flexShrink: 1, color: text.secondary, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular' },
    sourceAmount: { color: text.bright, fontSize: 20, fontFamily: moneyFont, letterSpacing: -0.4 },
    // Rounded ends come from the clip; the 2px gaps separate the colours.
    bar: { flexDirection: 'row', gap: 2, height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: border.divider, marginHorizontal: 16 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 44,
    },
    rowStacked: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2, paddingVertical: 6 },
    listRow: { paddingHorizontal: 16 },
    labelWrap: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    weekAverage: { color: text.secondary, fontSize: 13, fontFamily: 'Inter_500Medium', marginTop: 8 },
    sectionHeading: { color: text.primary, fontSize: 15, fontFamily: 'Inter_700Bold', marginTop: 22, marginBottom: 8 },
    rowLabel: { flexShrink: 1, color: text.secondary, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular' },
    rowAmount: { color: text.primary, fontSize: 14, fontFamily: moneyFont, letterSpacing: -0.2 },
    // The line each card adds up to: a green wash across the full card width.
    strip: {
        minHeight: 48,
        paddingHorizontal: 16,
        backgroundColor: accent.wash,
        borderTopWidth: 1,
        borderTopColor: border.accent,
    },
    stripLabel: { flexShrink: 1, color: text.primary, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_600SemiBold' },
    stripAmount: { color: accent.light, fontSize: 16, fontFamily: moneyFont, letterSpacing: -0.2 },
    heldLabels: { flexShrink: 1 },
    rowSub: { color: text.secondary, fontSize: 12, lineHeight: 16, fontFamily: 'Inter_400Regular', opacity: 0.8 },
    hint: { color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular', textAlign: 'center', marginTop: 14 },
    tomorrow: { color: SKY, fontSize: 13, fontFamily: 'Inter_500Medium', textAlign: 'center', marginTop: 14 },
    atlasLink: { marginTop: 12, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    atlasLinkText: { flexShrink: 1, color: accent.light, fontSize: 15, lineHeight: 20, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
    primaryWrap: { marginTop: 8 },
    primary: { minHeight: 52, borderRadius: radius.control, backgroundColor: accent.base, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    primaryText: { color: accent.onAccent, fontSize: 17, lineHeight: 22, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.1 },
    closeBtn: {
        marginTop: 8, minHeight: 52, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center',
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: 'rgba(148,163,184,0.16)',
    },
    closeText: { color: text.primary, fontSize: 17, lineHeight: 22, fontFamily: 'Inter_600SemiBold' },
});
