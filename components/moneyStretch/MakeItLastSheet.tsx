// components/moneyStretch/MakeItLastSheet.tsx
//
// "Make your money last to {date}" (docs/plans/money-stretch-plan-2026-11-05.md, section 3).
// Two layouts from one model (lib/moneyStretch/evaluate.ts OfferSheetModel):
//
//   plan       the affordable per-day figure, the three numbers behind it (available, bills,
//              kept aside: a zero part is left out), what their recent pace would do, and at
//              most ONE believable adjustment. One filled button: Start my {perDay}-a-day plan.
//   shortfall  the money cannot cover the bills before the date. No daily figure, no plan
//              button: the primary action reviews what causes the gap (bills, or kept-aside
//              money), and a quiet MoneyHelper link for GBP users.
//
// Everything is spoken the way it is shown: each line carries an accessibilityLabel with
// plain currency (no bidi marks), the title takes screen-reader focus on open, the content
// scrolls above a pinned footer (at accessibility text sizes the footer scrolls with it, so the
// figures stay readable), and rows mirror in Arabic. Risk is stated in
// words, never by colour alone. The tone never blames.
//
// Mounted by Home only while an offer is up (ScreenOverlay: never a transparent Modal).

import { useCallback, useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ScreenOverlay, useScreenOverlaySafeInsets } from '../ScreenOverlay';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { accent, border, control, moneyFont, radius, surface, text, type as typeToken } from '../../constants/designTokens';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { formatOfferDate } from '../../lib/moneyStretch/dates';
import type { AdjustmentSuggestion, OfferSheetModel } from '../../lib/moneyStretch';
import type { OfferNotice, OfferOutcome } from '../../hooks/useMoneyStretchOffer';
import { useFocusOnMount } from './useSheetFocus';

export const MONEYHELPER_URL = 'https://www.moneyhelper.org.uk/en/everyday-money/budgeting/budget-planner';

interface Props {
    model: OfferSheetModel;
    currencyCode: string;
    isOnline: boolean;
    accepting: boolean;
    notice: OfferNotice;
    /** Set once Start has settled the offer: the sheet shows the result and one button. */
    outcome?: OfferOutcome;
    /** The plan's date as Home will show it ('YYYY-MM-DD'). Defaults to the day the money lands. */
    planDate?: string;
    onAccept: () => void;
    onNotNow: () => void;
    onReviewBills: () => void;
    onReviewKeptAside: () => void;
}

/** iOS's accessibility text sizes start above this. A pinned footer there fills the sheet and hides the figures. */
const LARGE_TEXT_SCALE = 1.5;

const ITEM_SOURCE: Record<AdjustmentSuggestion['group'], string> = {
    eating_out: 'meal out',
    entertainment: 'outing',
    shopping: 'shopping trip',
};

export function MakeItLastSheet({
    model, currencyCode, isOnline, accepting, notice, outcome = null, planDate, onAccept, onNotNow, onReviewBills, onReviewKeptAside,
}: Props) {
    const insets = useScreenOverlaySafeInsets();
    const { fontScale } = useWindowDimensions();
    const pinFooter = fontScale < LARGE_TEXT_SCALE;
    const titleRef = useFocusOnMount(outcome);
    const cc = currencyCode as CurrencyCode;
    const language = getActiveTranslationLanguage();

    // Shown (bidi-isolated so an Arabic-script symbol cannot reorder digits) and spoken (plain).
    const shown = (n: number) => formatIsolatedAmount('', formatMoney(n, cc));
    const spoken = (n: number) => formatMoney(n, cc);
    const say = (source: string, vars: Record<string, string>) => fillTokens(translateUiString(source), vars);
    const dateText = formatOfferDate(model.moneyArrives, language);

    const openHelp = useCallback(() => { void Linking.openURL(MONEYHELPER_URL).catch(() => {}); }, []);

    const isPlan = model.kind === 'plan';
    const shortfall = model.kind === 'shortfall' ? model : null;
    const plan = model.kind === 'plan' ? model : null;

    const title = isPlan
        ? say('Make your money last to {date}', { '{date}': formatOfferDate(planDate ?? model.moneyArrives, language) })
        : say('Your money won’t cover your bills before {date}', { '{date}': dateText });

    // Start settled it: one line saying what happened, then back to Home.
    const resultTitle = outcome === 'plan_on' ? translateUiString('Your plan is on')
        : outcome === 'on_track' ? translateUiString('You’re on track')
        : null;
    const resultSource = '{perDay} a day until your money comes in on {date}.';
    const resultShown = outcome === 'on_track'
        ? translateUiString('Your money should last until it comes in, so you don’t need a plan.')
        : plan ? say(resultSource, { '{perDay}': shown(plan.perDay), '{date}': dateText }) : '';
    const resultSpoken = outcome === 'on_track' || !plan
        ? resultShown
        : say(resultSource, { '{perDay}': spoken(plan.perDay), '{date}': dateText });
    useEffect(() => {
        if (resultTitle) AccessibilityInfo.announceForAccessibility(`${resultTitle}. ${resultSpoken}`);
    }, [resultTitle, resultSpoken]);

    // Hero line.
    let heroShown = '';
    let heroSpoken = '';
    if (plan) {
        const one = plan.days === 1;
        const source = one ? '{perDay} for 1 day' : '{perDay} a day for {days} days';
        heroShown = say(source, { '{perDay}': shown(plan.perDay), '{days}': String(plan.days) });
        heroSpoken = say(source, { '{perDay}': spoken(plan.perDay), '{days}': String(plan.days) });
    } else if (shortfall) {
        heroShown = say('{gap} short', { '{gap}': shown(shortfall.gap) });
        heroSpoken = say('{gap} short', { '{gap}': spoken(shortfall.gap) });
    }

    const subShown = plan ? say('{amount} for everyday spending', { '{amount}': shown(plan.spendable) }) : null;
    const subSpoken = plan ? say('{amount} for everyday spending', { '{amount}': spoken(plan.spendable) }) : null;
    const keptAsideShown = shortfall?.keptAsideCausesGap
        ? say('The {gap} gap comes from the money you kept aside.', { '{gap}': shown(shortfall.gap) })
        : null;
    const keptAsideSpoken = shortfall?.keptAsideCausesGap
        ? say('The {gap} gap comes from the money you kept aside.', { '{gap}': spoken(shortfall.gap) })
        : null;

    // The three numbers behind it; a zero part is left out.
    const rows: { key: string; label: string; amount: number; sign: '' | '−' }[] = [
        { key: 'available', label: 'Available', amount: model.available, sign: '' },
        ...(model.bills > 0 ? [{ key: 'bills', label: 'Bills', amount: model.bills, sign: '−' as const }] : []),
        ...(model.keptAside > 0 ? [{ key: 'kept', label: 'Kept aside', amount: model.keptAside, sign: '−' as const }] : []),
        ...(model.kind === 'plan' && model.goalHold > 0 ? [{ key: 'goals', label: 'Set aside for goals', amount: model.goalHold, sign: '−' as const }] : []),
    ];

    // Pace line, only when the pace is known (the model carries it only then).
    let paceShown: string | null = null;
    let paceSpoken: string | null = null;
    if (plan?.pace) {
        const covered = plan.pace.coveredDays;
        const source = covered >= 1
            ? 'At your recent {pace}/day pace, that covers about {coveredDays} days.'
            : 'At your recent {pace}/day pace, that would not cover a full day.';
        paceShown = say(source, { '{pace}': shown(plan.pace.perDay), '{coveredDays}': String(covered) });
        paceSpoken = say(source, { '{pace}': spoken(plan.pace.perDay), '{coveredDays}': String(covered) });
    }

    // At most one adjustment. "Close the gap" only when the arithmetic says it covers it all.
    let adjShown: string | null = null;
    let adjSpoken: string | null = null;
    if (plan?.adjustment) {
        const adj = plan.adjustment;
        const item = translateUiString(ITEM_SOURCE[adj.group]);
        const source = adj.covers === 'full'
            ? 'One fewer {typical} {item} a week would close the gap.'
            : 'One fewer {typical} {item} a week would close {covered} of the weekly gap.';
        adjShown = say(source, { '{typical}': shown(adj.typicalAmount), '{item}': item, '{covered}': shown(adj.coveredAmount) });
        adjSpoken = say(source, { '{typical}': spoken(adj.typicalAmount), '{item}': item, '{covered}': spoken(adj.coveredAmount) });
    }

    const noticeText = notice === 'changed'
        ? translateUiString(isPlan ? 'Your numbers changed. Check them, then start.' : 'Your numbers changed.')
        : notice === 'failed' ? translateUiString('Couldn’t start your plan. Nothing was changed.')
        : notice === 'unverified' ? translateUiString('Couldn’t check your latest numbers. Try again.')
        : isPlan && !isOnline ? translateUiString('You’re offline. Connect to the internet to start your plan.')
        : null;
    const noticeIsError = notice === 'failed' || notice === 'unverified';

    // Primary action.
    let primaryLabel = '';
    let primaryAction = onAccept;
    if (plan) {
        primaryLabel = notice === 'failed' || notice === 'unverified'
            ? translateUiString('Try again')
            : say('Start my {perDay}-a-day plan', { '{perDay}': shown(plan.perDay) });
    } else if (shortfall) {
        primaryLabel = translateUiString(shortfall.keptAsideCausesGap ? 'Review kept-aside money' : 'Review bills');
        primaryAction = shortfall.keptAsideCausesGap ? onReviewKeptAside : onReviewBills;
    }
    const primarySpoken = plan && notice !== 'failed' && notice !== 'unverified'
        ? say('Start my {perDay}-a-day plan', { '{perDay}': spoken(plan.perDay) })
        : primaryLabel;
    const primaryDisabled = accepting || (isPlan && !isOnline);
    const restingBottom = Math.max(insets.bottom, Platform.OS === 'ios' ? 34 : 20);
    const showHelp = !!shortfall && currencyCode.toUpperCase() === 'GBP';

    if (resultTitle) {
        const gotIt = (
            <View style={[styles.footer, { paddingBottom: restingBottom }]}>
                <Pressable
                    style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed]}
                    onPress={onNotNow}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Got it')}
                    testID="make-it-last-got-it"
                >
                    <Text style={styles.primaryText} translate={false}>{translateUiString('Got it')}</Text>
                </Pressable>
            </View>
        );
        return (
            <ScreenOverlay visible animationType="slide" onRequestClose={onNotNow} testID="make-it-last-overlay">
                <Pressable
                    style={() => styles.backdrop}
                    onPress={onNotNow}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Close')}
                    testID="make-it-last-backdrop"
                />
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    {/* Its own key: reusing the offer's ScrollView would open this part-way down, title cut off. */}
                    <ScrollView key="result" style={styles.scroll}>
                        <View style={styles.content}>
                            <Text ref={titleRef} style={styles.title} translate={false} accessibilityRole="header" testID="make-it-last-result-title">{resultTitle}</Text>
                            <Text style={styles.body} translate={false} accessibilityLabel={resultSpoken} testID="make-it-last-result-body">{resultShown}</Text>
                        </View>
                        {pinFooter ? null : gotIt}
                    </ScrollView>
                    {pinFooter ? gotIt : null}
                </View>
            </ScreenOverlay>
        );
    }

    const footer = (
        <View style={[styles.footer, { paddingBottom: restingBottom }]}>
            {noticeText ? (
                <Text
                    style={[styles.notice, noticeIsError ? styles.noticeError : styles.noticeAmber]}
                    translate={false}
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                    testID="make-it-last-notice"
                >
                    {noticeText}
                </Text>
            ) : null}
            <Pressable
                style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, primaryDisabled && styles.primaryDisabled]}
                onPress={primaryAction}
                disabled={primaryDisabled}
                accessibilityRole="button"
                accessibilityLabel={primarySpoken}
                accessibilityState={{ disabled: primaryDisabled, busy: accepting }}
                testID="make-it-last-primary"
            >
                {accepting
                    ? <ActivityIndicator color={accent.onAccent} />
                    : <Text style={styles.primaryText} translate={false} testID="make-it-last-primary-label">{primaryLabel}</Text>}
            </Pressable>
            {/* Stays usable while starting: if the re-read hangs, "Not now" is the way out. */}
            <Pressable style={styles.quiet} onPress={onNotNow} accessibilityRole="button" testID="make-it-last-not-now">
                <Text style={styles.quietText}>Not now</Text>
            </Pressable>
            {showHelp && !accepting ? (
                <Pressable style={styles.quiet} onPress={openHelp} accessibilityRole="link" testID="make-it-last-help">
                    <Text style={styles.helpText}>Free budgeting help from MoneyHelper</Text>
                </Pressable>
            ) : null}
        </View>
    );

    return (
        <ScreenOverlay visible animationType="slide" onRequestClose={onNotNow} testID="make-it-last-overlay">
            <Pressable
                style={() => styles.backdrop}
                onPress={onNotNow}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
                testID="make-it-last-backdrop"
            />
            <View style={styles.sheet}>
                <View style={styles.handle} />
                <ScrollView style={styles.scroll}>
                  <View style={styles.content}>
                    <Text ref={titleRef} style={styles.title} translate={false} accessibilityRole="header" testID="make-it-last-title">{title}</Text>

                    <Text style={styles.hero} translate={false} accessibilityLabel={heroSpoken} testID="make-it-last-hero">{heroShown}</Text>
                    {subShown ? (
                        <Text style={styles.sub} translate={false} accessibilityLabel={subSpoken ?? undefined} testID="make-it-last-sub">{subShown}</Text>
                    ) : null}
                    {keptAsideShown ? (
                        <Text style={styles.sub} translate={false} accessibilityLabel={keptAsideSpoken ?? undefined} testID="make-it-last-kept-aside-cause">{keptAsideShown}</Text>
                    ) : null}

                    <View style={styles.rows}>
                        {rows.map((r, i) => (
                            <View
                                key={r.key}
                                style={[styles.row, i > 0 && styles.rowDivider, !pinFooter && styles.rowWrap]}
                                accessible
                                accessibilityLabel={`${translateUiString(r.label)}, ${spoken(r.amount)}`}
                                testID={`make-it-last-row-${r.key}`}
                            >
                                <Text style={styles.rowLabel}>{r.label}</Text>
                                <Text style={styles.rowAmount} translate={false}>{r.sign}{shown(r.amount)}</Text>
                            </View>
                        ))}
                    </View>

                    {paceShown ? (
                        <Text style={styles.body} translate={false} accessibilityLabel={paceSpoken ?? undefined} testID="make-it-last-pace">{paceShown}</Text>
                    ) : null}
                    {adjShown ? (
                        <Text style={styles.body} translate={false} accessibilityLabel={adjSpoken ?? undefined} testID="make-it-last-adjustment">{adjShown}</Text>
                    ) : null}
                  </View>
                  {pinFooter ? null : footer}
                </ScrollView>

                {pinFooter ? footer : null}
            </View>
        </ScreenOverlay>
    );
}

export default MakeItLastSheet;

const AMBER = '#F59E0B';

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,10,0.72)' },
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
        maxHeight: '92%',
    },
    handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10 },
    // flexShrink, never flex:1 on the content container (that kills scrolling).
    scroll: { flexShrink: 1 },
    content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12, gap: 10 },
    title: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    hero: { fontFamily: moneyFont, fontSize: 24, lineHeight: 32, color: accent.light },
    sub: { ...typeToken.body, color: text.primary },
    rows: {
        marginTop: 4, borderRadius: radius.control, backgroundColor: surface.card,
        borderWidth: 1, borderColor: border.hairline, paddingHorizontal: 14,
    },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, paddingVertical: 8 },
    // At accessibility sizes the amount drops to its own line, or the label breaks mid-word.
    rowWrap: { flexWrap: 'wrap' },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border.divider },
    rowLabel: { ...typeToken.body, color: text.secondary, flexShrink: 1 },
    rowAmount: { fontFamily: moneyFont, fontSize: 16, color: text.bright },
    body: { ...typeToken.body, color: text.secondary },
    footer: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
    notice: { ...typeToken.body },
    noticeAmber: { color: AMBER },
    noticeError: { color: '#fca5a5' },
    // minHeight + padding, not a fixed height: large text grows the button instead of slicing it.
    primary: {
        minHeight: control.height, borderRadius: radius.control, backgroundColor: accent.base,
        paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center',
    },
    primaryPressed: { backgroundColor: accent.deep },
    primaryDisabled: { opacity: 0.4 },
    primaryText: { ...typeToken.button, fontSize: 17, color: accent.onAccent, textAlign: 'center' },
    // Quiet text links, never a second button (docs/design/PRINCIPLES.md rule 2). 44pt targets.
    quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    quietText: { ...typeToken.button, fontWeight: '500', color: text.secondary },
    helpText: { ...typeToken.label, fontSize: 14, color: accent.light, textDecorationLine: 'underline', textAlign: 'center' },
});
