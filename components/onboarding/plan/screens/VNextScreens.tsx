// components/onboarding/plan/screens/VNextScreens.tsx
//
// The vNext onboarding (docs/verification/onboarding-vnext/DESIGN.md):
// Welcome → Money → Date → Bills (VNextBillsScreen) → Your plan → Save.
//
// Presentational: PlanOnboardingFlow owns the draft and hands every value and
// callback in. Numbers come from lib/plan/planBills.vnextOutcome — the same
// computePlan the save and Home use — never from arithmetic in a screen.
//
// Shared rules on every screen here:
//  · One filled button per state, in a safe-area footer that stays above the
//    keyboard. A refusal is `off` (pressable, explains), never a dead button.
//  · Errors appear after interaction or an attempted continue, next to the
//    field, and say the one thing to do.
//  · Inputs never sit inside anything that animates or toggles a shadow (the
//    iOS Fabric keyboard-drop class).
//  · The heading takes screen-reader focus when a screen appears.

import * as Haptics from 'expo-haptics';
import { ArrowRight, ChevronDown, ChevronRight } from 'lucide-react-native';
import React from 'react';
import {
    AccessibilityInfo,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    View,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, border, moneyFont, surface, text as textToken } from '../../../../constants/designTokens';
import { balanceProblem, billIdOfRow, parseReserve, PLAN_MAX_DAYS, type PlanOutcome } from '../../../../lib/plan/planBills';
import { computePlan, daysBetweenIso, formatDayMonth } from '../../../../lib/plan/planMath';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { Disclosure } from '../../../ui/Disclosure';
import { AMBER_TEXT, DANGER_TEXT } from '../ui/Alert';
import { PlanCalendar, formatPlanDate } from '../ui/PlanCalendar';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { PlanShape } from '../ui/PlanShape';
import { Rise, riseDelay } from '../ui/Rise';
import { StageHeader, useFocusOnMount, type PlanStage } from '../ui/StageHeader';
import { StashBrand } from '../ui/StashBrand';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';
import { useIsRtl } from '../ui/useIsRtl';

/* ---------------------------------------------------------------- frame */

export function VFrame({ header, children, footer, stickyFooter = false }: {
    header: React.ReactNode;
    children: React.ReactNode;
    footer: React.ReactNode;
    /** Keep the footer pinned even at the largest text sizes (screens with a keyboard). */
    stickyFooter?: boolean;
}) {
    const insets = useSafeAreaInsets();
    const { fontScale } = useWindowDimensions();
    const keyboardUp = useKeyboardUp();
    const inScroll = fontScale > 1.5 && !stickyFooter;
    return (
        // Re-measure native text when Dynamic Type changes while the app is open.
        <KeyboardAvoidingView key={fontScale} style={[p.screen, s.frame]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View pointerEvents="none" style={s.ambient} />
            <View style={{ height: Math.max(insets.top, 20) }} />
            {header}
            <ScrollView style={p.scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {children}
                {inScroll && footer ? <PlanFooter>{footer}</PlanFooter> : null}
            </ScrollView>
            {!inScroll && footer ? <PlanFooter compact={keyboardUp}>{footer}</PlanFooter> : null}
        </KeyboardAvoidingView>
    );
}

/** The pad owns the bottom while it is up, so the footer drops its home-indicator inset. */
function useKeyboardUp(): boolean {
    const [up, setUp] = React.useState(() => Keyboard.isVisible());
    React.useEffect(() => {
        const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
        const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
        return () => { show.remove(); hide.remove(); };
    }, []);
    return up;
}

function Header({ stage, step, onBack }: { stage: PlanStage; step?: 1 | 2 | 3; onBack: () => void }) {
    return <StageHeader stage={stage} step={step} onBack={onBack} />;
}

function Heading({ children, raw = false, focusKey }: { children: string; raw?: boolean; focusKey?: unknown }) {
    const ref = React.useRef<React.ElementRef<typeof Text>>(null);
    useFocusOnMount(ref, focusKey);
    return <Text ref={ref} accessibilityRole="header" style={s.title} translate={!raw} maxFontSizeMultiplier={1.8}>{children}</Text>;
}

/* -------------------------------------------------------------- welcome */

export function VNextWelcome({ localeLabel, onOpenLocale, onStart, onLogIn, devPicker }: {
    localeLabel: string;
    onOpenLocale: () => void;
    onStart: () => void;
    onLogIn: () => void;
    /** Development builds only (ui/DevFlowPicker); undefined everywhere else. */
    devPicker?: React.ReactNode;
}) {
    return (
        <VFrame
            header={(
                <View style={s.introHeader}>
                    <StashBrand />
                    <Pressable onPress={onOpenLocale} style={s.locale} accessibilityRole="button" accessibilityLabel="Language and currency">
                        <Text translate={false} style={p.labelPrimary}>{localeLabel}</Text>
                        <ChevronDown size={14} color={textToken.secondary} />
                    </Pressable>
                </View>
            )}
            footer={(
                <>
                    {devPicker}
                    <PlanButton title="Build my plan" onPress={onStart} trailing={<ArrowRight size={19} color={accent.onAccent} />} />
                    <Pressable style={s.loginRow} onPress={onLogIn} accessibilityRole="link" accessibilityLabel="Log in">
                        <Text style={p.label}>Already have an account?</Text>
                        <Text style={p.labelAccent}>Log in</Text>
                    </Pressable>
                </>
            )}
        >
            <View style={s.welcomeArt}>
                <PlanShape variant="forming" testID="vnext-welcome-shape" />
            </View>
            <Rise>
                <View style={p.stack12}>
                    <Heading>Know what you can spend.</Heading>
                    <Text style={s.lead}>A simple plan until your next payday, loan or allowance.</Text>
                    <Text style={s.reassure}>No bank connection needed.</Text>
                </View>
            </Rise>
        </VFrame>
    );
}

/* ---------------------------------------------------------------- money */

export interface VNextMoneyProps {
    currencySymbol: string;
    currencyCode: string;
    language: string;
    balanceText: string;
    reserveText: string;
    onChangeBalance: (raw: string) => void;
    onChangeReserve: (raw: string) => void;
    onOpenLocale: () => void;
    onOpenAddUp: () => void;
    onBack: () => void;
    onNext: () => void;
}

export function VNextMoney({
    currencySymbol, currencyCode, language, balanceText, reserveText,
    onChangeBalance, onChangeReserve, onOpenLocale, onOpenAddUp, onBack, onNext,
}: VNextMoneyProps) {
    const [attempted, setAttempted] = React.useState(false);
    const [focused, setFocused] = React.useState(false);
    const [overdrawn, setOverdrawn] = React.useState(() => balanceText.trim().startsWith('-'));
    const [reserveOpen, setReserveOpen] = React.useState(false);
    const digits = balanceText.trim().replace(/^-/, '');
    const problem = balanceProblem(balanceText, currencyCode);
    const balance = problem === null ? parseMoneyInput(balanceText, currencyCode) : null;
    const reserve = parseReserve(reserveText, balance, currencyCode);
    const money = (n: number) => formatMoney(n, currencySymbol, language);

    // An untouched empty field is not a mistake; unreadable text says so at once.
    const showBalanceError = problem !== null && (attempted || (problem !== 'blank' && digits !== ''));
    const balanceError = problem === 'blank' ? 'Enter how much you have. 0 is fine.'
        : problem === 'too_large' ? 'Enter an amount up to 10,000,000.'
            : 'Enter the amount as a number, like 250.50';
    const reserveError = reserve.problem === 'over_balance' && balance !== null
        ? tf('You can keep up to {amount} outside this plan.', { '{amount}': money(Math.max(0, balance)) })
        : reserve.problem ? t('Enter the amount as a number, like 50') : null;

    const setBalance = (raw: string, negative = overdrawn) => {
        const clean = raw.replace(/-/g, '');
        onChangeBalance(clean.trim() === '' ? '' : `${negative ? '-' : ''}${clean}`);
    };

    const reserveSummary = reserve.problem ? t('Check this amount')
        : reserve.amount > 0 && balance !== null
            ? tf('{kept} kept outside · {planned} in your plan', { '{kept}': money(reserve.amount), '{planned}': money(Math.max(0, balance - reserve.amount)) })
            : t('Nothing kept outside');

    return (
        <VFrame
            stickyFooter
            header={<Header stage="money" step={1} onBack={onBack} />}
            footer={(
                <PlanButton
                    title="Choose my date"
                    off={problem !== null || reserve.problem !== null}
                    onPress={() => {
                        if (problem !== null || reserve.problem !== null) {
                            setAttempted(true);
                            if (reserve.problem) setReserveOpen(true);
                            AccessibilityInfo.announceForAccessibility(t(problem !== null ? balanceError : reserveError ?? ''));
                            return;
                        }
                        onNext();
                    }}
                    labelMaxFontSizeMultiplier={2}
                />
            )}
        >
            <View style={p.stack10}>
                <Heading>How much do you have available now?</Heading>
                <Text style={s.lead}>The money this plan covers. Leave out unused overdraft or credit.</Text>
            </View>

            <View style={p.stack10}>
                <View style={[s.moneyField, focused && !showBalanceError && p.fieldFocus, showBalanceError && p.fieldError]}>
                    {overdrawn ? <Text style={s.minus} translate={false}>−</Text> : null}
                    <Text style={s.symbol} translate={false} maxFontSizeMultiplier={1.6}>{currencySymbol}</Text>
                    <TextInput
                        style={s.input}
                        value={digits}
                        onChangeText={(raw: string) => setBalance(raw)}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        keyboardType="decimal-pad"
                        // The footer's Done row hides the pad; 'done' here would also add
                        // React Native's own toolbar above a number pad (a second Done).
                        returnKeyType="default"
                        placeholder="0"
                        placeholderTextColor={textToken.weekday}
                        accessibilityLabel={overdrawn ? 'Overdrawn by' : 'Money available now'}
                        maxFontSizeMultiplier={1.6}
                        maxLength={16}
                        doneAccessory={false}
                        testID="vnext-balance"
                    />
                    <Pressable onPress={onOpenLocale} hitSlop={10} style={s.currencyChip} accessibilityRole="button" accessibilityLabel={tf('Change currency: {currency}', { '{currency}': currencyCode })}>
                        <Text style={p.labelPrimary} translate={false}>{currencyCode}</Text>
                        <ChevronDown size={14} color={textToken.primary} />
                    </Pressable>
                </View>
                {showBalanceError ? <Text style={s.error} accessibilityLiveRegion="polite">{balanceError}</Text> : (
                    <Text style={p.label}>Spending that has already left this balance won&apos;t be counted again.</Text>
                )}
                <View style={s.switchRow}>
                    <Text style={[p.labelPrimary, p.rowFill]}>My account is overdrawn</Text>
                    <Switch
                        value={overdrawn}
                        onValueChange={(on) => { setOverdrawn(on); if (digits !== '') setBalance(digits, on); }}
                        accessibilityLabel="My account is overdrawn"
                        trackColor={{ true: accent.base, false: surface.track }}
                        testID="vnext-overdrawn"
                    />
                </View>
                {overdrawn ? <Text style={p.label}>Your plan will show how far short you are, without guessing.</Text> : null}
                <Pressable onPress={onOpenAddUp} hitSlop={8} style={s.quietLink} accessibilityRole="button" accessibilityLabel="Add up my accounts">
                    <Text style={p.labelAccent}>Add up my accounts</Text>
                </Pressable>
            </View>

            {balance !== null && digits !== '' ? (
                <PlanShape variant="plan" balance={balance} reserve={reserve.problem ? 0 : reserve.amount} currencySymbol={currencySymbol} language={language} testID="vnext-money-shape" />
            ) : null}

            <Disclosure
                title={t('Keep money outside this plan')}
                summary={reserveSummary}
                expanded={reserveOpen}
                onExpandedChange={setReserveOpen}
            >
                <View style={p.stack8}>
                    {/* Above the field: below it, the footer covers it on a small screen. */}
                    {reserveError ? <Text style={s.error} translate={false} accessibilityLiveRegion="polite">{reserveError}</Text> : null}
                    <View style={[p.field, reserve.problem && p.fieldError]}>
                        <Text style={s.smallSymbol} translate={false}>{currencySymbol}</Text>
                        <TextInput
                            style={[p.fieldInput, s.smallInput]}
                            value={reserveText}
                            onChangeText={onChangeReserve}
                            keyboardType="decimal-pad"
                            returnKeyType="default"
                            placeholder="0"
                            placeholderTextColor={textToken.weekday}
                            accessibilityLabel="Money to keep outside this plan"
                            maxLength={16}
                            doneAccessory={false}
                            testID="vnext-reserve"
                        />
                    </View>
                    <Text style={p.label}>This changes your plan; it doesn&apos;t move money.</Text>
                </View>
            </Disclosure>
        </VFrame>
    );
}

/* ----------------------------------------------------------------- date */

export interface VNextDateProps {
    today: string;
    endDate: string;
    dateMode: 'date' | 'target';
    answered: boolean;
    language: string;
    currencySymbol: string;
    currencyCode: string;
    balance: number | null;
    reserve: number;
    onPick: (iso: string) => void;
    onPlanPeriod: () => void;
    onBack: () => void;
    onNext: () => void;
}

export function VNextDate({
    today, endDate, dateMode, answered, language, currencySymbol, currencyCode, balance, reserve,
    onPick, onPlanPeriod, onBack, onNext,
}: VNextDateProps) {
    const [attempted, setAttempted] = React.useState(false);
    const days = daysBetweenIso(today, endDate);
    const valid = answered && days > 0 && days <= PLAN_MAX_DAYS;
    const expired = answered && days <= 0;
    const dateLabel = formatPlanDate(endDate, language, today);
    const period = dateMode === 'target';
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    // "Before bills" uses the same computePlan as the reveal, with no bills.
    const preview = valid && balance !== null
        ? computePlan({ today, balance, protectedAmount: reserve, endDate, dateMode, payments: [], paymentsMode: 'none', currencyCode })
        : null;
    const previewDaily = preview && preview.kind === 'estimate' && (preview.daily ?? 0) > 0 ? preview.daily ?? null : null;
    const ticks: number[] = [];
    return (
        <VFrame
            header={<Header stage="money" step={2} onBack={onBack} />}
            footer={(
                <>
                    {attempted && !valid ? <Text style={[s.error, p.center]}>Choose a date, or tap I don&apos;t know yet.</Text> : null}
                    <PlanButton title="Add upcoming bills" off={!valid} onPress={() => { if (valid) onNext(); else setAttempted(true); }} labelMaxFontSizeMultiplier={2} />
                </>
            )}
        >
            <View style={p.stack10}>
                <Heading>When do you next get money?</Heading>
                <Text style={s.lead}>Your pay, loan or allowance.</Text>
            </View>

            <View style={[p.panel, s.datePanel]} accessibilityLiveRegion="polite">
                {!answered ? (
                    <Text style={p.label}>Pick the day it arrives.</Text>
                ) : expired ? (
                    <Text style={s.error}>That date has passed. Choose when you next get money.</Text>
                ) : period ? (
                    <>
                        <Text style={p.bodyStrong} translate={false}>{tf('A 4-week plan, until {date}', { '{date}': dateLabel })}</Text>
                        <Text style={p.label}>A period you chose, not a payday.</Text>
                    </>
                ) : (
                    <Text style={p.bodyStrong} translate={false}>
                        {tf(days === 1 ? '{date} · in 1 day' : '{date} · in {days} days', { '{date}': dateLabel, '{days}': String(days) })}
                    </Text>
                )}
                {previewDaily !== null ? (
                    <Text style={p.labelAccent} translate={false}>{tf('Before bills: about {amount} a day', { '{amount}': money(previewDaily) })}</Text>
                ) : null}
            </View>

            <PlanCalendar today={today} selected={answered && !period ? endDate : null} maxDays={PLAN_MAX_DAYS} language={language} onPick={onPick} />

            {!period || !answered ? (
                <Pressable onPress={onPlanPeriod} style={s.quietButton} accessibilityRole="button" accessibilityLabel="I don't know yet" testID="vnext-date-unknown">
                    <Text style={p.labelAccent}>I don&apos;t know yet</Text>
                    <Text style={p.label}>Plan for 4 weeks instead</Text>
                </Pressable>
            ) : null}

            {/* Under the calendar: picking the day comes first on a small screen. */}
            {balance !== null ? (
                <PlanShape
                    variant="plan"
                    balance={balance}
                    reserve={reserve}
                    currencySymbol={currencySymbol}
                    language={language}
                    timeline={{ startLabel: t('Today'), endLabel: valid ? dateLabel : t('Next money'), hasEnd: valid, ticks, endLabelMuted: !valid }}
                />
            ) : null}
        </VFrame>
    );
}

/* --------------------------------------------------------------- reveal */

export interface VNextRevealProps {
    outcome: PlanOutcome;
    today: string;
    endDate: string;
    language: string;
    currencySymbol: string;
    /** Play the one composition transition (first arrival only). */
    play: boolean;
    onSave: () => void;
    onEditMoney: () => void;
    onEditDate: () => void;
    onEditBills: () => void;
    onHow: () => void;
    onBack: () => void;
}

/** The outcome's lead line, in the closed-enum vocabulary DESIGN.md lists. */
export function revealHeading(outcome: PlanOutcome, money: (n: number) => string): string {
    switch (outcome.kind) {
        case 'missing':
            return t(outcome.missing === 'date' ? 'Choose a date to see your plan'
                : outcome.missing === 'reserve' ? 'Fix the money kept aside to see your plan'
                    : outcome.missing === 'bills' ? 'Add upcoming bills to see your plan'
                        : 'Add your balance to see your plan');
        case 'shortfall': {
            const amount = { '{amount}': money(outcome.shortBy) };
            switch (outcome.shortfallCause) {
                case 'reserve': return tf('{amount} short after the money you’re keeping aside', amount);
                case 'bills_and_reserve': return tf('{amount} short for the bills and money kept aside', amount);
                case 'overdrawn': return tf('{amount} short: your account is overdrawn', amount);
                default: return tf('{amount} short for the bills included', amount);
            }
        }
        case 'zero':
            return t('Nothing left after the bills included');
        case 'thin':
            return t('Very little left after bills');
        default:
            return t(outcome.billsState === 'estimated' ? 'Estimated daily spending'
                : outcome.billsState === 'partial' || outcome.billsState === 'unknown' ? 'Before remaining bills'
                    : 'Your daily spending plan');
    }
}

export function VNextReveal({
    outcome, today, endDate, language, currencySymbol, play,
    onSave, onEditMoney, onEditDate, onEditBills, onHow, onBack,
}: VNextRevealProps) {
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    const dateLabel = formatPlanDate(endDate, language, today);
    const heading = revealHeading(outcome, money);
    const until = tf(outcome.days === 1 ? 'until {date} · 1 day' : 'until {date} · {days} days', { '{date}': dateLabel, '{days}': String(outcome.days) });
    const positive = outcome.kind === 'positive' || outcome.kind === 'thin';
    const uncertain = outcome.billsState === 'partial' || outcome.billsState === 'unknown';
    const estimatedNames = outcome.lines.filter((line) => line.estimated && line.count > 0).map((line) => line.bill.name.trim() || t(kindLabel(line.bill.kind)));
    const unknownNames = outcome.lines.filter((line) => line.total === null).map((line) => line.bill.name.trim() || t(kindLabel(line.bill.kind)));
    // Only dated bills get a tick: an undated bill has no day to point at.
    const assumed = new Set(outcome.lines.filter((line) => line.assumedDate).map((line) => line.bill.id));
    const ticks = outcome.payments
        .filter((row) => !assumed.has(billIdOfRow(row) ?? ''))
        .map((row) => (outcome.days > 0 ? Math.max(0, daysBetweenIso(today, row.due)) / outcome.days : 0));

    // The final value is announced once, never each frame; success haptics only for a positive plan.
    const announced = React.useRef(false);
    React.useEffect(() => {
        if (!play || announced.current) return;
        announced.current = true;
        const spoken = outcome.kind === 'positive' && outcome.daily !== null
            ? `${heading}. ${tf('{amount} a day', { '{amount}': money(outcome.daily) })}, ${until}`
            : heading;
        AccessibilityInfo.announceForAccessibility(spoken);
        if (outcome.kind === 'positive') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { /* optional */ });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [play]);

    const primary = (() => {
        switch (outcome.kind) {
            case 'missing':
                return outcome.missing === 'date' ? { title: 'Choose my date', onPress: onEditDate }
                    : outcome.missing === 'bills' ? { title: 'Add upcoming bills', onPress: onEditBills }
                        : outcome.missing === 'reserve' ? { title: 'Fix money kept aside', onPress: onEditMoney }
                            : { title: 'Add my balance', onPress: onEditMoney };
            case 'zero':
                return { title: 'Review my plan', onPress: onEditBills };
            case 'shortfall':
                return outcome.shortfallCause === 'reserve' ? { title: 'Change money kept aside', onPress: onEditMoney }
                    : outcome.shortfallCause === 'overdrawn' ? { title: 'Review my plan', onPress: onEditMoney }
                        : { title: 'Review bills', onPress: onEditBills };
            default:
                return { title: uncertain ? 'Save my estimate' : 'Save my plan', onPress: onSave };
        }
    })();
    const secondary = outcome.kind === 'zero' || outcome.kind === 'shortfall'
        ? { title: 'Save current picture', onPress: onSave }
        : positive && uncertain ? { title: 'Add bills', onPress: onEditBills } : null;

    return (
        <VFrame
            header={<Header stage="plan" onBack={onBack} />}
            footer={(
                <>
                    <PlanButton title={primary.title} onPress={primary.onPress} labelMaxFontSizeMultiplier={2} />
                    {secondary ? <PlanButton title={secondary.title} onPress={secondary.onPress} variant="quiet" /> : null}
                </>
            )}
        >
            {outcome.kind === 'missing' ? (
                <View style={p.stack10}>
                    <Heading raw focusKey={heading}>{heading}</Heading>
                    <Text style={s.lead}>We only show a number once it can be worked out from what you entered.</Text>
                </View>
            ) : (
                <Settle play={play} style={p.stack12}>
                    {positive ? (
                        <>
                            <Text style={s.eyebrow} translate={false} accessibilityRole="header">{heading}</Text>
                            <View style={s.heroRow}>
                                <Text style={[s.heroAmount, outcome.kind === 'thin' && s.heroThin]} translate={false} maxFontSizeMultiplier={1.6} testID="vnext-hero-amount">
                                    {money(outcome.kind === 'thin' ? outcome.left ?? 0 : outcome.daily ?? 0)}
                                </Text>
                                <Text style={s.heroUnit} maxFontSizeMultiplier={1.8}>{outcome.kind === 'thin' ? 'left in total' : 'a day'}</Text>
                            </View>
                        </>
                    ) : (
                        <Heading raw focusKey={heading}>{heading}</Heading>
                    )}
                    <Text style={p.bodyStrong} translate={false}>{until}</Text>
                    {outcome.billsState === 'estimated' && estimatedNames.length > 0 ? (
                        <View style={[p.pill, p.pillAmber, s.pillWrap]}>
                            <Text style={[p.pillText, p.pillAmberText]} translate={false}>{tf('Includes estimated bills: {names}', { '{names}': estimatedNames.join(', ') })}</Text>
                        </View>
                    ) : null}
                    {uncertain ? (
                        <Text style={s.amberLine} translate={false}>
                            {unknownNames.length > 0 && outcome.billsState === 'partial'
                                ? tf('Not included yet: {names}. Add the amount when you know it.', { '{names}': unknownNames.join(', ') })
                                : t('Bills aren’t included yet. Your plan is before them.')}
                        </Text>
                    ) : null}
                    {positive ? <Text style={p.label}>Based on what you entered. It isn’t a guarantee.</Text> : null}
                </Settle>
            )}

            {outcome.kind !== 'missing' ? (
                <Settle play={play} delay={riseDelay(1)}>
                    <View style={[p.card, s.sumCard]}>
                        <SumRow label={t('Available now')} value={money(outcome.balance ?? 0)} first />
                        {outcome.reserve > 0 ? <SumRow label={t('Kept outside your plan')} value={money(-outcome.reserve)} /> : null}
                        <SumRow
                            label={tf('Bills before {date}', { '{date}': formatDayMonth(endDate, language) })}
                            value={money(-outcome.billsCounted)}
                            note={outcome.billsState === 'none_due' ? t('You said nothing is due')
                                : outcome.billsState === 'unknown' ? t('None included yet')
                                    : outcome.estimatedCount > 0 ? t('Includes estimates') : null}
                        />
                        {outcome.kind === 'shortfall' ? (
                            <SumRow label={t('Short by')} value={money(outcome.shortBy)} amber strong />
                        ) : (
                            <SumRow label={t('Left for spending')} value={money(outcome.left ?? 0)} strong />
                        )}
                        {outcome.kind === 'positive' && outcome.daily !== null ? (
                            <SumRow
                                label={tf(outcome.days === 1 ? 'Over 1 day' : 'Over {days} days', { '{days}': String(outcome.days) })}
                                value={tf('{amount} a day', { '{amount}': money(outcome.daily) })}
                            />
                        ) : null}
                    </View>
                </Settle>
            ) : null}

            {outcome.kind !== 'missing' ? (
                <PlanShape
                    variant="plan"
                    balance={outcome.balance}
                    reserve={outcome.reserve}
                    // Same rule as the Bills screen: no "Bills £0" unless nothing is due.
                    bills={outcome.billsCounted > 0 || outcome.billsState === 'none_due' ? outcome.billsCounted : null}
                    currencySymbol={currencySymbol}
                    language={language}
                    animate={play}
                    timeline={{ startLabel: t('Today'), endLabel: dateLabel, hasEnd: true, ticks, amber: outcome.kind === 'shortfall' }}
                    testID="vnext-reveal-shape"
                />
            ) : null}

            <View style={s.editList}>
                <EditRow label="Edit balance" onPress={onEditMoney} />
                <EditRow label="Edit date" onPress={onEditDate} />
                <EditRow label="Edit bills" onPress={onEditBills} />
            </View>
            <Pressable onPress={onHow} style={s.quietLink} accessibilityRole="button" accessibilityLabel="How it's worked out">
                <Text style={p.labelAccent}>How it&apos;s worked out</Text>
            </Pressable>
        </VFrame>
    );
}

/* ----------------------------------------------------------------- save */

/** The save screen's summary: the same number/state, unit, date and qualifier as the reveal. */
export function VNextSaveSummary({ outcome, endDate, today, language, currencySymbol }: {
    outcome: PlanOutcome; endDate: string; today: string; language: string; currencySymbol: string;
}) {
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    const end = formatDayMonth(endDate, language);
    void today;
    const uncertain = outcome.billsState === 'partial' || outcome.billsState === 'unknown';
    let amount: string | null = null;
    let unit: string;
    switch (outcome.kind) {
        case 'positive':
            amount = money(outcome.daily ?? 0);
            unit = tf('a day until {date}', { '{date}': end });
            break;
        case 'thin':
            amount = money(outcome.left ?? 0);
            unit = tf('left until {date}', { '{date}': end });
            break;
        case 'shortfall':
            amount = money(outcome.shortBy);
            unit = tf('short by {date}', { '{date}': end });
            break;
        case 'zero':
            unit = tf('Nothing left after the bills included · until {date}', { '{date}': end });
            break;
        default:
            unit = t('Your plan isn’t complete yet');
    }
    return (
        <View style={p.stack8} testID="vnext-save-summary">
            <View style={[p.rowBaseline, s.wrap]}>
                {amount ? <Text style={p.moneyMedium} translate={false}>{amount}</Text> : null}
                <Text style={[p.label, amount ? s.unitGap : null]} translate={false}>{unit}</Text>
            </View>
            {outcome.billsState === 'estimated' ? <Text style={p.labelAmber}>Includes estimated bills</Text> : null}
            {uncertain ? <Text style={p.labelAmber}>Before remaining bills</Text> : null}
        </View>
    );
}

/** The reveal's one entrance, only on its first arrival: Back and edits show it settled. */
function Settle({ play, delay = 0, style, children }: { play: boolean; delay?: number; style?: React.ComponentProps<typeof View>['style']; children: React.ReactNode }) {
    return play ? <Rise delay={delay} style={style}>{children}</Rise> : <View style={style}>{children}</View>;
}

function kindLabel(kind: string): string {
    return kind === 'rent' ? 'Rent' : kind === 'bills' ? 'Bills' : kind === 'subscriptions' ? 'Subscriptions' : 'Other payment';
}

function SumRow({ label, value, note, first = false, amber = false, strong = false }: {
    label: string; value: string; note?: string | null; first?: boolean; amber?: boolean; strong?: boolean;
}) {
    return (
        <View style={[s.sumRow, first && s.sumRowFirst]}>
            <View style={p.rowFill}>
                <Text style={[p.label, strong && p.labelPrimary, amber && { color: AMBER_TEXT }]} translate={false}>{label}</Text>
                {note ? <Text style={p.meta} translate={false}>{note}</Text> : null}
            </View>
            <Text style={[s.sumValue, strong && s.sumStrong, amber && { color: AMBER_TEXT }]} translate={false}>{value}</Text>
        </View>
    );
}

function EditRow({ label, onPress }: { label: string; onPress: () => void }) {
    const isRtl = useIsRtl();
    return (
        <Pressable onPress={onPress} style={s.editRow} accessibilityRole="button" accessibilityLabel={label}>
            <Text style={[p.labelPrimary, p.rowFill]}>{label}</Text>
            <ChevronRight size={16} color={textToken.secondary} style={isRtl ? { transform: [{ scaleX: -1 }] } : undefined} />
        </Pressable>
    );
}

/* --------------------------------------------------------------- styles */

export const vnextStyles = StyleSheet.create({
    title: { fontSize: 30, lineHeight: 37, fontWeight: '800', letterSpacing: -0.5, color: textToken.primary },
    lead: { fontSize: 17, lineHeight: 24, color: textToken.secondary },
    error: { fontSize: 14, lineHeight: 20, color: DANGER_TEXT },
});

const s = StyleSheet.create({
    frame: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: '#0D1923' },
    ambient: { position: 'absolute', top: -220, left: -120, width: 600, height: 520, borderRadius: 300, backgroundColor: '#173A32', opacity: 0.35 },
    body: { flexGrow: 1, padding: 24, gap: 20 },
    introHeader: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, gap: 10 },
    locale: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: surface.card },
    loginRow: { minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    welcomeArt: { flexGrow: 1, justifyContent: 'center', paddingVertical: 24, minHeight: 160 },
    title: vnextStyles.title,
    lead: vnextStyles.lead,
    reassure: { fontSize: 15, lineHeight: 22, color: accent.light, fontWeight: '600' },
    error: vnextStyles.error,
    moneyField: {
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, minHeight: 80,
        borderWidth: 1, borderColor: border.accentStrong, borderRadius: 20, backgroundColor: surface.card,
    },
    minus: { fontFamily: moneyFont, fontSize: 30, color: AMBER_TEXT },
    symbol: { fontFamily: moneyFont, fontSize: 30, color: textToken.secondary },
    // Fills the field's height so a tap anywhere on it focuses the input.
    input: { flex: 1, minWidth: 0, alignSelf: 'stretch', fontFamily: moneyFont, fontSize: 32, color: textToken.bright },
    currencyChip: {
        flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 10,
        borderRadius: 10, backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline,
    },
    smallSymbol: { fontFamily: moneyFont, fontSize: 16, color: textToken.secondary },
    smallInput: { alignSelf: 'stretch', fontFamily: moneyFont, fontSize: 18 },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
    quietLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    quietButton: { minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
    datePanel: { padding: 16, gap: 6 },
    eyebrow: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: accent.light },
    heroRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 },
    heroAmount: { fontFamily: moneyFont, fontSize: 56, lineHeight: 64, color: textToken.bright, letterSpacing: -1.5, flexShrink: 1 },
    heroThin: { fontSize: 44, lineHeight: 52 },
    heroUnit: { fontSize: 17, lineHeight: 24, color: textToken.secondary },
    pillWrap: { height: 'auto', minHeight: 24, paddingVertical: 4, alignSelf: 'flex-start' },
    amberLine: { fontSize: 15, lineHeight: 22, color: AMBER_TEXT },
    sumCard: { paddingHorizontal: 16, paddingVertical: 4 },
    sumRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: border.divider },
    sumRowFirst: { borderTopWidth: 0 },
    sumValue: { fontFamily: moneyFont, fontSize: 16, color: textToken.bright },
    sumStrong: { fontSize: 18, color: accent.light },
    editList: { borderTopWidth: 1, borderTopColor: border.hairline },
    editRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: border.hairline },
    wrap: { flexWrap: 'wrap' },
    unitGap: { marginLeft: 6 },
});

