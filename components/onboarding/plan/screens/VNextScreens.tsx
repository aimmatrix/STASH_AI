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
//  · One surface (surface.flow), one number (PlanAmount: big whole units, small
//    pence), and the colour ledger: green fills only the primary button, the
//    chosen day and the free-to-spend segment; green text is for things you can
//    tap and for success; amber is bills, estimates and anything unsure.

import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Info } from 'lucide-react-native';
import React from 'react';
import {
    AccessibilityInfo,
    KeyboardAvoidingView,
    type LayoutChangeEvent,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    View,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, border, moneyFont, surface, text as textToken } from '../../../../constants/designTokens';
import { hapticSuccess, hapticWarning } from '../../../../lib/haptics';
import {
    balanceProblem,
    parseReserve,
    PLAN_MAX_DAYS,
    typicalEstimateLines,
    undatedLines,
    type PlanOutcome,
} from '../../../../lib/plan/planBills';
import { daysBetweenIso, formatDayMonth, planSpendingAmount } from '../../../../lib/plan/planMath';
import { welcomeExample } from '../../../../lib/plan/welcomeExample';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { Disclosure } from '../../../ui/Disclosure';
import { AMBER_TEXT, DANGER_TEXT } from '../ui/Alert';
import { amountBoxHeight, amountFontSize, MONEY_MAX_FONT_MULTIPLIER, symbolFontSize } from '../ui/amountFit';
import { PlanAmount } from '../ui/PlanAmount';
import { formatPlanDate, formatPlanDateShort } from '../ui/planDate';
import { PlanCalendar } from '../ui/PlanCalendar';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { PlanShape } from '../ui/PlanShape';
import { Rise, riseDelay } from '../ui/Rise';
import { Settle } from '../ui/Settle';
import { StageHeader, useFocusOnMount, type PlanStage } from '../ui/StageHeader';
import { BotMeetControls, BotMeetStage } from '../ui/BotMeet';
import { ScrollLockContext } from '../ui/scrollLock';
import type { BotLine } from '../../../../lib/stashBot/onboardingLines';
import { StashBrand } from '../ui/StashBrand';
import { formatMoney, groupMoneyInput, t, tf } from '../ui/format';
import { SAVE_COMPACT_HEIGHT, planStyles as p } from '../ui/planStyles';
import { useIsRtl } from '../ui/useIsRtl';
// The pad owns the bottom while it is up, so the footer drops its home-indicator inset.
import { useKeyboardUp } from '../ui/useKeyboardUp';
import { useWideLayout } from '../../../../hooks/useWideLayout';

/** Lead paragraphs stop growing here, so the heading is never pushed off a screen at the largest text size. */
export const LEAD_MAX_FONT_MULTIPLIER = 1.5;
/** Small supporting lines (captions, ticks) grow a little less than body copy. */
const CAPTION_MAX_FONT_MULTIPLIER = 1.4;
/** The Money screen's frame: VFrame's maxWidth, and the body's side padding (both in `s` below). */
const FRAME_MAX_WIDTH = 520;
const BODY_SIDE_PADDING = 24;
/** The gap between the parts of the amount row (minus, symbol, amount, currency chip). */
const MONEY_FIELD_GAP = 10;
/** The currency chip before it is measured (about 70pt: a three-letter code, a chevron, 12pt of padding each side). */
const CURRENCY_CHIP_ESTIMATE = 74;

/** The flow's "Your plan so far" card (ui/PlanSoFar). VFrame shows it beside the step on a wide screen. */
export const WideAsideContext = React.createContext<React.ReactNode>(null);

/* ---------------------------------------------------------------- frame */

export function VFrame({ header, children, footer, stickyFooter = false, aside }: {
    header: React.ReactNode;
    children: React.ReactNode;
    footer: React.ReactNode;
    /** Keep the footer pinned even at the largest text sizes (screens with a keyboard). */
    stickyFooter?: boolean;
    /** Wide screens only: what sits beside the step. Defaults to the flow's WideAsideContext. */
    aside?: React.ReactNode;
}) {
    const insets = useSafeAreaInsets();
    const { fontScale } = useWindowDimensions();
    const keyboardUp = useKeyboardUp();
    const flowAside = React.useContext(WideAsideContext);
    const side = useWideLayout() ? aside ?? flowAside : null;
    const inScroll = fontScale > 1.5 && !stickyFooter;
    // The bot stage holds the page still while it is being spun (ui/scrollLock).
    const [scrollLocked, setScrollLocked] = React.useState(false);
    if (side) {
        // An unfolded foldable or an iPad: the plan on one side, the step and its one button on the
        // other. The step column is the phone screen, so unfolding mid-flow keeps the person's place.
        return (
            <KeyboardAvoidingView key={fontScale} style={[p.screen, s.frame, s.wideFrame]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <View style={{ height: Math.max(insets.top, 20) }} />
                {header}
                <View style={s.wideSplit} testID="vnext-wide-split">
                    <View style={s.wideAside}>{side}</View>
                    <View style={s.wideMain}>
                        <ScrollView style={p.scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEnabled={!scrollLocked}>
                            <ScrollLockContext.Provider value={setScrollLocked}>{children}</ScrollLockContext.Provider>
                        </ScrollView>
                        {footer ? <PlanFooter compact={keyboardUp}>{footer}</PlanFooter> : null}
                    </View>
                </View>
            </KeyboardAvoidingView>
        );
    }
    return (
        // Re-measure native text when Dynamic Type changes while the app is open.
        <KeyboardAvoidingView key={fontScale} style={[p.screen, s.frame]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            {header}
            <ScrollView style={p.scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEnabled={!scrollLocked}>
                <ScrollLockContext.Provider value={setScrollLocked}>{children}</ScrollLockContext.Provider>
                {inScroll && footer ? <PlanFooter>{footer}</PlanFooter> : null}
            </ScrollView>
            {!inScroll && footer ? <PlanFooter compact={keyboardUp}>{footer}</PlanFooter> : null}
        </KeyboardAvoidingView>
    );
}


function Header({ stage, step, onBack }: { stage: PlanStage; step?: 1 | 2 | 3; onBack: () => void }) {
    return <StageHeader stage={stage} step={step} onBack={onBack} />;
}

function Heading({ children, raw = false, focusKey, center = false }: { children: string; raw?: boolean; focusKey?: unknown; center?: boolean }) {
    const ref = React.useRef<React.ElementRef<typeof Text>>(null);
    useFocusOnMount(ref, focusKey);
    return <Text ref={ref} accessibilityRole="header" style={[s.title, center && p.center]} translate={!raw} maxFontSizeMultiplier={1.8}>{children}</Text>;
}

/** The one sentence under a heading. Capped, so it never fills the first screen at the largest text size. */
export function Lead({ children, raw = false, center = false }: { children: string; raw?: boolean; center?: boolean }) {
    return <Text style={[s.lead, center && p.center]} translate={!raw} maxFontSizeMultiplier={LEAD_MAX_FONT_MULTIPLIER}>{children}</Text>;
}

/* -------------------------------------------------------------- welcome */

export function VNextWelcome({
    localeLabel, onOpenLocale, onStart, onLogIn, devPicker, currencySymbol = '£', currencyCode = 'GBP', language = 'en', signupAccessDays = null, bot,
}: {
    localeLabel: string;
    onOpenLocale: () => void;
    onStart: () => void;
    onLogIn: () => void;
    /** Development builds only (ui/DevFlowPicker); undefined everywhere else. */
    devPicker?: React.ReactNode;
    /** The example number is drawn in the person's own currency. */
    currencySymbol?: string;
    currencyCode?: string;
    language?: string;
    /**
     * Days of Pro a NEW account gets, when the server says the offer is open for this device's
     * region (null = say nothing). The region decides whether the line shows; the grant itself is
     * decided later, per account, so the line says "new accounts", never "you".
     */
    signupAccessDays?: number | null;
    /**
     * botOnboarding: the screen becomes "Meet your Stash Bot". The bot on its stage takes
     * the example card's place, and its colour and name sit under the words. Undefined =
     * today's Welcome, unchanged.
     */
    bot?: {
        colour: string;
        name: string;
        line: BotLine;
        onColour: (id: string, colourName: string) => void;
        onName: (raw: string) => void;
        onShuffle: () => void;
    };
}) {
    const example = welcomeExample(currencyCode);
    // The app says the week (lib/weeklySafeToSpend.ts), so the example does too: a week of the daily example.
    const weekExample = Math.round(example.amount * 7 * 100) / 100;
    // Short phones (iPhone SE, 667 pt) can't fit the full card, heading, lead and footer at once:
    // the card tightens and drops its daily line so the lead isn't cut off behind the footer.
    const { height, fontScale } = useWindowDimensions();
    const compact = height < 700;
    // An unfolded foldable or an iPad: the card sits beside the words instead of a tall phone
    // column with empty gaps.
    const wide = useWideLayout();
    const insets = useSafeAreaInsets();
    // Forward points the way the text reads: left in Arabic.
    const Forward = useIsRtl() ? ArrowLeft : ArrowRight;
    const header = (
        <View style={[s.introHeader, wide && s.wideHeader]}>
            <StashBrand />
            <Pressable onPress={onOpenLocale} style={s.locale} accessibilityRole="button" accessibilityLabel="Language and currency">
                <Text translate={false} style={[p.labelPrimary, s.chipText]} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>{localeLabel}</Text>
                <ChevronDown size={14} color={textToken.secondary} />
            </Pressable>
        </View>
    );
    // A labelled example, not a picture of nothing: the promise is a number. It sits in a card,
    // centred in the room above the heading, so the screen reads as a preview of the product.
    const card = bot ? (
        <Settle style={wide ? s.wideCol : undefined}>
            <BotMeetStage colour={bot.colour} name={bot.name} line={bot.line} compact={compact || fontScale > 1.3} />
        </Settle>
    ) : (
        <Settle style={wide ? s.wideCol : [s.welcomeArt, compact && s.welcomeArtCompact]}>
            <View style={[p.flowCard, s.exampleCard, wide && s.wideCard, compact && s.exampleCardCompact]} testID="vnext-welcome-card">
                <Text style={s.exampleCaption} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>An example</Text>
                <PlanAmount
                    amount={weekExample}
                    symbol={currencySymbol}
                    language={language}
                    zeroDecimal={example.zeroDecimal}
                    unit="a week"
                    style={s.centered}
                    testID="vnext-welcome-example"
                />
                {compact ? null : (
                    <Text style={s.exampleUntil} translate={false} maxFontSizeMultiplier={LEAD_MAX_FONT_MULTIPLIER}>
                        {tf('About {amount} a day', { '{amount}': formatMoney(example.amount, currencySymbol, language) })}
                    </Text>
                )}
            </View>
        </Settle>
    );
    const words = bot ? (
        <View style={p.stack16}>
            <View style={p.stack10}>
                <Rise delay={riseDelay(1)}><Heading>Meet your Stash Bot</Heading></Rise>
                <Rise delay={riseDelay(2)}><Lead>It builds your plan with you, then cheers you on every day you log.</Lead></Rise>
            </View>
            <Rise delay={riseDelay(2)}>
                <BotMeetControls colour={bot.colour} name={bot.name} onColour={bot.onColour} onName={bot.onName} onShuffle={bot.onShuffle} />
            </Rise>
        </View>
    ) : (
        <View style={p.stack12}>
            <Rise delay={riseDelay(1)}><Heading>Know what you can spend.</Heading></Rise>
            <Rise delay={riseDelay(2)}><Lead>A simple plan for your pay, loan or allowance.</Lead></Rise>
        </View>
    );
    const actions = (
        <>
            {devPicker}
            <Rise delay={riseDelay(3)} style={s.footerStack}>
                {bot ? (
                    <PlanButton
                        title={tf('Build my plan with {name}', { '{name}': bot.name.trim() || 'Bix' })}
                        rawTitle
                        onPress={onStart}
                        trailing={<Forward size={19} color={accent.onAccent} />}
                    />
                ) : (
                    <PlanButton title="Build my plan" onPress={onStart} trailing={<Forward size={19} color={accent.onAccent} />} />
                )}
                <View style={[s.reassureStack, wide && s.wideStart]}>
                    <View style={s.reassureRow}>
                        <Check size={16} color={accent.light} strokeWidth={2.6} />
                        <Text style={s.reassure} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>No bank connection needed.</Text>
                    </View>
                    {signupAccessDays ? (
                        <View style={s.reassureRow} testID="vnext-welcome-offer">
                            <Check size={16} color={accent.light} strokeWidth={2.6} />
                            <Text style={s.reassure} translate={false} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>
                                {tf('New accounts: {days} days of Pro free, no card.', { '{days}': String(signupAccessDays) })}
                            </Text>
                        </View>
                    ) : null}
                </View>
                <Pressable style={[s.loginRow, wide && s.wideStart]} onPress={onLogIn} accessibilityRole="link" accessibilityLabel="Log in">
                    <Text style={p.label}>Already have an account?</Text>
                    <Text style={p.quietLink}>Log in</Text>
                </Pressable>
            </Rise>
        </>
    );
    if (wide) {
        // Card on one side, words and the one button on the other, the pair centred on the screen.
        // The button stays the last thing in reading order, under the words it acts on.
        return (
            <View key={fontScale} style={[p.screen, s.frame, s.wideFrame]}>
                <View style={{ height: Math.max(insets.top, 20) }} />
                {header}
                <ScrollView style={p.scroll} contentContainerStyle={[s.wideBody, { paddingBottom: Math.max(insets.bottom, 34) }]} showsVerticalScrollIndicator={false}>
                    <View style={s.wideRow} testID="vnext-welcome-wide">
                        {card}
                        <View style={[s.wideCol, s.wideWords]}>
                            {words}
                            {actions}
                        </View>
                    </View>
                </ScrollView>
            </View>
        );
    }
    return (
        <VFrame header={header} footer={actions}>
            {card}
            {words}
        </VFrame>
    );
}

/* ---------------------------------------------------------------- money */

export interface VNextMoneyProps {
    /** botOnboarding: Stash Bot and its line for this step, above the question. Undefined = no bot. */
    host?: React.ReactNode;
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
    onChangeBalance, onChangeReserve, onOpenLocale, onOpenAddUp, onBack, onNext, host,
}: VNextMoneyProps) {
    const [attempted, setAttempted] = React.useState(false);
    const [focused, setFocused] = React.useState(false);
    // The keyboard is up on arrival when there is nothing to show yet; coming back to a number leaves it be.
    const [autoFocusAmount] = React.useState(() => balanceText.trim() === '');
    const amountRef = React.useRef<TextInput>(null);
    // One warning tick per visit, however many times the refused button is tapped.
    const warned = React.useRef(false);
    const [overdrawn, setOverdrawn] = React.useState(() => balanceText.trim().startsWith('-'));
    // The less common cases live behind one row; a resumed draft that uses them opens it.
    const [moreOpen, setMoreOpen] = React.useState(() => balanceText.trim().startsWith('-') || reserveText.trim() !== '');
    const digits = balanceText.trim().replace(/^-/, '');
    const problem = balanceProblem(balanceText, currencyCode);
    const balance = problem === null ? parseMoneyInput(balanceText, currencyCode) : null;
    const reserve = parseReserve(reserveText, balance, currencyCode);
    const money = (n: number) => formatMoney(n, currencySymbol, language);

    // The amount is sized from the room its row has, so the whole number (grouping and pence) shows
    // on one line instead of scrolling its first digit out of sight (see ui/amountFit). Font size is
    // the only thing that changes: the row and the input are never scaled or shadowed. The row and
    // the chip are measured; until then the window stands in, so a resumed number is sized right
    // on the first frame. Sized from the grouped text, which is the longest form the field takes
    // (resting "1,340.50" vs typing "1340.50"), so the size never jumps when the field loses focus.
    const { width: windowWidth, fontScale } = useWindowDimensions();
    const [rowWidth, setRowWidth] = React.useState<number | null>(null);
    const [chipWidth, setChipWidth] = React.useState<number | null>(null);
    const textScale = Math.min(fontScale, MONEY_MAX_FONT_MULTIPLIER);
    const amountRoom = (rowWidth ?? Math.min(windowWidth, FRAME_MAX_WIDTH) - 2 * BODY_SIDE_PADDING)
        - (chipWidth ?? CURRENCY_CHIP_ESTIMATE)
        - (overdrawn ? 3 : 2) * MONEY_FIELD_GAP;
    const amountSize = amountFontSize(amountRoom, groupMoneyInput(digits), `${overdrawn ? '−' : ''}${currencySymbol}`, textScale);
    const symbolSize = symbolFontSize(amountSize);
    const measure = (set: (width: number) => void) => (event: LayoutChangeEvent) => set(Math.floor(event.nativeEvent.layout.width));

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

    const moreSummary = reserve.problem ? t('Check this amount')
        : reserve.amount > 0 && balance !== null
            ? tf('{kept} kept outside · {planned} in your plan', { '{kept}': money(reserve.amount), '{planned}': money(Math.max(0, balance - reserve.amount)) })
            : overdrawn ? t('My account is overdrawn')
                : t('Overdrawn, several accounts, or savings to leave out');

    return (
        <VFrame
            stickyFooter
            header={<Header stage="money" step={1} onBack={onBack} />}
            footer={(
                <>
                {/* In the footer, just above the button: the keyboard is up on arrival, and the
                    only room that stays in sight above it is the footer (checked on the simulator:
                    at the top of the screen or under the field, the bot was cut off). */}
                {host}
                <PlanButton
                    title="Choose my date"
                    off={problem !== null || reserve.problem !== null}
                    onPress={() => {
                        if (problem !== null || reserve.problem !== null) {
                            setAttempted(true);
                            if (reserve.problem) setMoreOpen(true);
                            if (!warned.current) { warned.current = true; hapticWarning(); }
                            AccessibilityInfo.announceForAccessibility(t(problem !== null ? balanceError : reserveError ?? ''));
                            return;
                        }
                        onNext();
                    }}
                    labelMaxFontSizeMultiplier={2}
                />
                </>
            )}
        >
            <View style={p.stack10}>
                <Heading>How much do you have available now?</Heading>
                <Lead>A rough number is fine. Leave out any overdraft.</Lead>
            </View>

            <View style={[p.stack10, s.moneyBlock]}>
                {/* The heading already says "available now"; only the overdrawn case needs a label. */}
                {overdrawn ? <Text style={p.label}>Overdrawn by</Text> : null}
                {/* The 2px underline is the field: grey at rest, green while typing, red when it needs fixing.
                    The whole row is the target (symbol, empty space, underline), not just the digits. It is not a
                    separate screen-reader stop (the input inside is), and a function style keeps the app Pressable
                    from dimming a view that holds a TextInput. */}
                <Pressable
                    onPress={() => amountRef.current?.focus()}
                    accessible={false}
                    style={() => [s.moneyField, focused && s.moneyFieldFocus, showBalanceError && s.moneyFieldError]}
                    onLayout={measure(setRowWidth)}
                    testID="vnext-balance-field"
                >
                    {overdrawn ? <Text style={[s.minus, { fontSize: symbolSize }]} translate={false} maxFontSizeMultiplier={MONEY_MAX_FONT_MULTIPLIER}>−</Text> : null}
                    <Text style={[s.symbol, { fontSize: symbolSize }]} translate={false} maxFontSizeMultiplier={MONEY_MAX_FONT_MULTIPLIER}>{currencySymbol}</Text>
                    <TextInput
                        ref={amountRef}
                        style={[s.input, { fontSize: amountSize, minHeight: amountBoxHeight(textScale) }]}
                        autoFocus={autoFocusAmount}
                        // Digits with separators ("1,200") while resting, plain ("1200") while typing.
                        value={focused ? digits : groupMoneyInput(digits)}
                        onChangeText={(raw: string) => setBalance(raw)}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        keyboardType="decimal-pad"
                        // The footer's Done row hides the pad; 'done' here would also add
                        // React Native's own toolbar above a number pad (a second Done).
                        returnKeyType="default"
                        placeholder="0"
                        placeholderTextColor={textToken.muted}
                        selectionColor={accent.base}
                        cursorColor={accent.base}
                        accessibilityLabel={overdrawn ? 'Overdrawn by' : 'Money available now'}
                        maxFontSizeMultiplier={MONEY_MAX_FONT_MULTIPLIER}
                        maxLength={16}
                        doneAccessory={false}
                        testID="vnext-balance"
                    />
                    <Pressable onPress={onOpenLocale} onLayout={measure(setChipWidth)} hitSlop={10} style={s.currencyChip} accessibilityRole="button" accessibilityLabel={tf('Change currency: {currency}', { '{currency}': currencyCode })}>
                        {/* A chip, not content: capped so it never competes with the amount it sits beside. */}
                        <Text style={[p.labelPrimary, s.chipText]} translate={false} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>{currencyCode}</Text>
                        <ChevronDown size={14} color={textToken.primary} />
                    </Pressable>
                </Pressable>
                {showBalanceError ? <Text style={s.error} accessibilityLiveRegion="polite">{balanceError}</Text> : null}
            </View>

            <View style={s.grow} />

            <Disclosure
                title={t('More options')}
                summary={moreSummary}
                expanded={moreOpen}
                onExpandedChange={setMoreOpen}
            >
                <View style={p.stack12}>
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
                        <Text style={p.quietLink}>Add up my accounts</Text>
                    </Pressable>
                    <Text style={p.labelPrimary}>Keep money outside this plan</Text>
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
                            placeholderTextColor={textToken.muted}
                            selectionColor={accent.base}
                            cursorColor={accent.base}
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
    /** botOnboarding: Stash Bot and its line for this step, above the question. Undefined = no bot. */
    host?: React.ReactNode;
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
    today, endDate, dateMode, answered, language,
    onPick, onPlanPeriod, onBack, onNext, host,
}: VNextDateProps) {
    // No "before bills" daily preview here: one number, once, on the plan screen.
    const [attempted, setAttempted] = React.useState(false);
    const days = daysBetweenIso(today, endDate);
    const valid = answered && days > 0 && days <= PLAN_MAX_DAYS;
    const expired = answered && days <= 0;
    const dateLabel = formatPlanDate(endDate, language, today);
    const period = dateMode === 'target';
    return (
        <VFrame
            header={<Header stage="money" step={2} onBack={onBack} />}
            footer={(
                <>
                    {/* Pinned above the button, so the chosen day and "I don't know yet" never fall below the fold. */}
                    <View style={s.dateSummary} accessibilityLiveRegion="polite">
                        {!answered ? (
                            <Text style={[p.label, p.center]}>Pick the day it arrives.</Text>
                        ) : expired ? (
                            <Text style={[s.error, p.center]}>That date has passed. Choose when you next get money.</Text>
                        ) : period ? (
                            <>
                                <Text style={[s.dateLine, p.center]} translate={false}>{tf('A 4-week plan, until {date}', { '{date}': dateLabel })}</Text>
                                <Text style={[p.label, p.center]}>A period you chose, not a payday.</Text>
                            </>
                        ) : (
                            // Two tones in one line: the day you picked, then how far away it is.
                            <Text style={[s.dateLine, p.center]} translate={false} testID="vnext-date-summary">
                                {formatPlanDateShort(endDate, language)}
                                <Text style={s.dateDays} translate={false}>
                                    {` · ${tf(days === 1 ? 'in 1 day' : 'in {days} days', { '{days}': String(days) })}`}
                                </Text>
                            </Text>
                        )}
                        {!period || !answered ? (
                            <Pressable onPress={onPlanPeriod} style={s.quietButton} accessibilityRole="button" accessibilityLabel="I don't know yet" testID="vnext-date-unknown">
                                <Text style={p.quietLink}>I don&apos;t know yet</Text>
                            </Pressable>
                        ) : null}
                    </View>
                    {attempted && !valid ? <Text style={[s.error, p.center]}>Choose a date, or tap I don&apos;t know yet.</Text> : null}
                    <PlanButton title="Add upcoming bills" off={!valid} onPress={() => { if (valid) onNext(); else setAttempted(true); }} labelMaxFontSizeMultiplier={2} />
                </>
            )}
        >
            {host}
            <View style={p.stack10}>
                <Heading>When do you next get money?</Heading>
                <Lead>Your pay, loan or allowance.</Lead>
            </View>

            <PlanCalendar today={today} selected={answered && !period ? endDate : null} maxDays={PLAN_MAX_DAYS} language={language} onPick={onPick} />
        </VFrame>
    );
}

/* --------------------------------------------------------------- reveal */

export interface VNextRevealProps {
    /** botOnboarding: Stash Bot and its line for this step, above the question. Undefined = no bot. */
    host?: React.ReactNode;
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
            // "Estimated" only when a typical amount stands in for a real one. A bill the
            // person typed but gave no date is counted conservatively, and says so below.
            return t(outcome.billsState === 'estimated' && typicalEstimateLines(outcome.lines).length > 0 ? 'Estimated weekly spending'
                : outcome.billsState === 'partial' || outcome.billsState === 'unknown' ? 'Before remaining bills'
                    : 'You can spend');
    }
}

export function VNextReveal({
    outcome, today, endDate, language, currencySymbol, play,
    onSave, onEditMoney, onEditDate, onEditBills, onHow, onBack, host,
}: VNextRevealProps) {
    const isRtl = useIsRtl();
    const wide = useWideLayout();
    const HowChevron = isRtl ? ChevronLeft : ChevronRight;
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    const dateLabel = formatPlanDate(endDate, language, today);
    const endShort = formatDayMonth(endDate, language);
    const heading = revealHeading(outcome, money);
    const untilDate = tf('until {date}', { '{date}': dateLabel });
    const untilDays = tf(outcome.days === 1 ? '{count} day' : '{count} days', { '{count}': String(outcome.days) });
    // The plan stated by the week, with the daily average as the quiet line under it.
    const week = revealWeek(outcome);
    const aboutDaily = week ? tf('About {amount} a day', { '{amount}': money(week.perDay) }) : null;
    const positive = outcome.kind === 'positive' || outcome.kind === 'thin';
    const uncertain = outcome.billsState === 'partial' || outcome.billsState === 'unknown';
    const nameOf = (line: PlanOutcome['lines'][number]) => line.bill.name.trim() || t(kindLabel(line.bill.kind));
    const estimatedNames = typicalEstimateLines(outcome.lines).map(nameOf);
    const undated = undatedLines(outcome.lines);
    const unknownNames = outcome.lines.filter((line) => line.total === null).map(nameOf);
    // A number worth a buzz is a plain positive plan: not an estimate, not before the bills, not thin.
    const celebrate = outcome.kind === 'positive' && !uncertain && estimatedNames.length === 0;
    // The final value is announced once, never each frame.
    const announced = React.useRef(false);
    React.useEffect(() => {
        if (!play || announced.current) return;
        announced.current = true;
        const spoken = week && aboutDaily
            ? `${heading}. ${money(week.amount)} ${t(week.untilPayday ? 'until payday' : 'a week')}. ${aboutDaily}, ${untilDate}`
            : heading;
        AccessibilityInfo.announceForAccessibility(spoken);
        if (celebrate) hapticSuccess();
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

    // The number, its date line and any notes. On a wide screen it is the card beside the step.
    const hero = outcome.kind === 'missing' ? null : (
        <Settle play={play} style={wide ? [s.hero, p.flowCard, s.wideHero] : s.hero}>
            {positive ? (
                <>
                    <Text style={s.eyebrow} translate={false} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{heading}</Text>
                    <PlanAmount
                        amount={week ? week.amount : outcome.left ?? 0}
                        symbol={currencySymbol}
                        language={language}
                        size={week ? 'hero' : 'large'}
                        unit={week ? (week.untilPayday ? 'until payday' : 'a week') : 'left in total'}
                        style={s.centered}
                        testID="vnext-hero-amount"
                    />
                </>
            ) : (
                <Heading raw focusKey={heading} center>{heading}</Heading>
            )}
            {/* Two tones in one line: the daily average (what a day comes to), then the date the plan
                runs to. Without a week (very little left, a shortfall) the date and its length. */}
            <Text style={[s.untilLine, p.center]} translate={false} maxFontSizeMultiplier={1.6}>
                {aboutDaily ?? untilDate}
                <Text style={s.untilDays} translate={false}>{` · ${aboutDaily ? untilDate : untilDays}`}</Text>
            </Text>
            {outcome.billsState === 'none_due' ? <Text style={[p.label, p.center]}>You said nothing is due</Text> : null}
            {estimatedNames.length > 0 ? (
                <View style={s.noteRow}>
                    <Info size={16} color={AMBER_TEXT} />
                    <Text style={[s.amberLine, p.rowFill]} translate={false} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>{tf('Includes estimated amounts: {names}', { '{names}': estimatedNames.join(', ') })}</Text>
                </View>
            ) : null}
            {undated.length > 0 ? (
                <View style={s.noteRow} testID="vnext-undated-note">
                    <Info size={16} color={AMBER_TEXT} />
                    <Text style={[s.amberLine, p.rowFill]} translate={false} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>
                        {tf(undated.every((line) => line.count === 1)
                            ? 'Counts {names} once, before {date} (no date set)'
                            : 'Counts {names} before {date} (no date set)',
                        { '{names}': undated.map(nameOf).join(', '), '{date}': endShort })}
                    </Text>
                </View>
            ) : null}
            {uncertain ? (
                <View style={s.noteRow}>
                    <Info size={16} color={AMBER_TEXT} />
                    <Text style={[s.amberLine, p.rowFill]} translate={false} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>
                        {unknownNames.length > 0 && outcome.billsState === 'partial'
                            ? tf('Not included yet: {names}. Add the amount when you know it.', { '{names}': unknownNames.join(', ') })
                            : t('Bills aren’t included yet. Your plan is before them.')}
                    </Text>
                </View>
            ) : null}
        </Settle>
    );

    return (
        <VFrame
            header={<Header stage="plan" onBack={onBack} />}
            aside={wide ? hero : undefined}
            footer={(
                <>
                    <PlanButton title={primary.title} onPress={primary.onPress} labelMaxFontSizeMultiplier={2} />
                    {secondary ? <PlanButton title={secondary.title} onPress={secondary.onPress} variant="quiet" /> : null}
                </>
            )}
        >
            {host}
            {outcome.kind === 'missing' ? (
                <View style={[p.stack10, s.grow]}>
                    <Heading raw focusKey={heading}>{heading}</Heading>
                    <Lead>We only show a number once it can be worked out from what you entered.</Lead>
                </View>
            ) : (
                // The hero cluster sits in the middle of the room between header and footer;
                // "How it's worked out" stays pinned just above the footer.
                <View style={s.revealBody}>
                    {wide ? null : hero}

                    {/* The full sum, the "not a guarantee" line and the edits live in How it's worked out. */}
                    <View style={s.revealBar}>
                        <PlanShape
                            balance={outcome.balance}
                            reserve={outcome.reserve}
                            // Same rule as the Bills screen: no "Bills £0" unless nothing is due.
                            bills={outcome.billsCounted > 0 || outcome.billsState === 'none_due' ? outcome.billsCounted : null}
                            currencySymbol={currencySymbol}
                            language={language}
                            animate={play}
                            testID="vnext-reveal-shape"
                        />
                    </View>
                </View>
            )}

            <Pressable onPress={onHow} style={[s.howLink, s.centerSelf]} accessibilityRole="button" accessibilityLabel="How it's worked out">
                <Text style={s.howText} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>How it&apos;s worked out</Text>
                <HowChevron size={16} color={accent.light} />
            </Pressable>
        </VFrame>
    );
}

/* ----------------------------------------------------------------- save */

/**
 * The save screen's summary: the same number/state, unit, date and qualifier as
 * the reveal, with the number drawn the same way (PlanAmount, large).
 */
export function VNextSaveSummary({ outcome, endDate, today, language, currencySymbol }: {
    outcome: PlanOutcome; endDate: string; today: string; language: string; currencySymbol: string;
}) {
    // "6 Nov", as on the Date and Bills screens: the long month ("6 November") wrapped the unit
    // under the figure on a small screen, and a three-digit daily wrapped it further.
    const end = formatPlanDateShort(endDate, language, false);
    void today;
    const uncertain = outcome.billsState === 'partial' || outcome.billsState === 'unknown';
    let amount: number | null = null;
    let unit: string;
    const week = revealWeek(outcome);
    // Tiles need room: a short screen (the SE's sign-in page is measured to the point) and large text keep the one line.
    const { height: windowHeight, fontScale } = useWindowDimensions();
    const tiles = windowHeight >= SAVE_COMPACT_HEIGHT && fontScale <= 1.3;
    switch (outcome.kind) {
        case 'positive':
            if (week) {
                amount = week.amount;
                unit = t(week.untilPayday ? 'until payday' : 'a week');
            } else {
                amount = outcome.daily ?? 0;
                unit = tf('a day until {date}', { '{date}': end });
            }
            break;
        case 'thin':
            amount = outcome.left ?? 0;
            unit = tf('left until {date}', { '{date}': end });
            break;
        case 'shortfall':
            amount = outcome.shortBy;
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
            {amount !== null ? (
                <PlanAmount amount={amount} symbol={currencySymbol} language={language} size="large" unit={unit} />
            ) : (
                <Text style={p.label} translate={false}>{unit}</Text>
            )}
            {week && outcome.kind === 'positive' && tiles ? (
                // The plan in three facts, each its own small tile: what a day is, how long it runs, when money
                // comes in. Same facts as the one-line form below, laid out so the card reads at a glance.
                <View style={s.saveTiles} testID="vnext-save-tiles">
                    {([
                        [formatMoney(week.perDay, currencySymbol, language), t('a day')],
                        [String(outcome.days), t(outcome.days === 1 ? 'day to go' : 'days to go')],
                        [end, t('money in')],
                    ] as const).map(([value, caption]) => (
                        <View key={caption} style={s.saveTile}>
                            <Text style={s.saveTileValue} translate={false} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
                            <Text style={s.saveTileCaption} translate={false} numberOfLines={2}>{caption}</Text>
                        </View>
                    ))}
                </View>
            ) : week && outcome.kind === 'positive' ? (
                <Text style={p.label} translate={false} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER} testID="vnext-save-daily">
                    {`${tf('About {amount} a day', { '{amount}': formatMoney(week.perDay, currencySymbol, language) })} · ${tf('until {date}', { '{date}': end })}`}
                </Text>
            ) : null}
            {typicalEstimateLines(outcome.lines).length > 0 ? <Text style={p.labelAmber} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Includes estimated bills</Text> : null}
            {uncertain ? <Text style={p.labelAmber} maxFontSizeMultiplier={CAPTION_MAX_FONT_MULTIPLIER}>Before remaining bills</Text> : null}
        </View>
    );
}

/**
 * The plan stated by the week, as the reveal and the save screen say it: its daily rate over seven days,
 * or every day left when the date is closer than that ("until payday"), floored to the penny
 * (lib/plan/planMath.planSpendingAmount), with the daily figure as the quiet line. Home then shows how much
 * of the current week is left: on a Sunday that is one day, which is why the plan itself is stated by the
 * week and not by what is left of this one. null unless the plan has money to spread (a positive outcome).
 */
export function revealWeek(outcome: PlanOutcome): { amount: number; perDay: number; untilPayday: boolean } | null {
    if (outcome.kind !== 'positive' || outcome.left == null || outcome.daily == null) return null;
    return { amount: planSpendingAmount(outcome.left, outcome.days), perDay: outcome.daily, untilPayday: outcome.days < 7 };
}

function kindLabel(kind: string): string {
    return kind === 'rent' ? 'Rent' : kind === 'bills' ? 'Bills' : kind === 'subscriptions' ? 'Subscriptions' : 'Other payment';
}

/* --------------------------------------------------------------- styles */

export const vnextStyles = StyleSheet.create({
    title: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6, color: textToken.primary },
    lead: { fontSize: 16, lineHeight: 24, color: textToken.secondary },
    error: { fontSize: 14, lineHeight: 20, color: DANGER_TEXT },
});

const s = StyleSheet.create({
    saveTiles: { flexDirection: 'row', gap: 8, marginTop: 6 },
    saveTile: { flex: 1, minWidth: 0, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: surface.subtle },
    saveTileValue: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: textToken.primary },
    saveTileCaption: { fontSize: 12, lineHeight: 16, color: textToken.secondary },
    // One flat navy for the whole journey (surface.flow), no ambient glow: the
    // screens stay quiet so the one number and one button lead.
    frame: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: surface.flow },
    body: { flexGrow: 1, padding: 24, gap: 20 },
    grow: { flexGrow: 1 },
    centerSelf: { alignSelf: 'center' },
    centered: { justifyContent: 'center' },
    introHeader: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, gap: 10 },
    locale: {
        flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 12,
        backgroundColor: surface.flowCard, borderWidth: 1, borderColor: border.hairline,
    },
    loginRow: { minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    footerStack: { gap: 6 },
    // The example card, centred vertically in the room above the heading.
    welcomeArt: { flexGrow: 1, justifyContent: 'center', paddingVertical: 16, minHeight: 200 },
    welcomeArtCompact: { paddingVertical: 0, minHeight: 0 },
    exampleCard: { padding: 20, alignItems: 'center', gap: 6 },
    exampleCardCompact: { paddingVertical: 12, gap: 2 },
    exampleCaption: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: textToken.muted, textAlign: 'center' },
    exampleUntil: { fontSize: 15, lineHeight: 22, color: textToken.secondary, textAlign: 'center' },
    title: vnextStyles.title,
    lead: vnextStyles.lead,
    reassureStack: { gap: 6, alignItems: 'center' },
    reassureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' },
    reassure: { fontSize: 14, lineHeight: 20, color: textToken.secondary },
    // The wide welcome: two equal columns, centred as a pair in the window.
    wideFrame: { maxWidth: 980 },
    wideHeader: { paddingHorizontal: 40 },
    wideBody: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 40, paddingTop: 24 },
    wideRow: { flexDirection: 'row', alignItems: 'center', gap: 48 },
    wideCol: { flex: 1 },
    wideWords: { gap: 28 },
    wideCard: { paddingVertical: 40 },
    wideStart: { alignItems: 'flex-start', justifyContent: 'flex-start' },
    // Every other wide step: the plan card beside the step column (VFrame).
    wideSplit: { flex: 1, flexDirection: 'row', gap: 24, paddingStart: 24 },
    wideAside: { width: 340, paddingTop: 24 },
    wideMain: { flex: 1 },
    wideHero: { paddingVertical: 32, paddingHorizontal: 20 },
    error: vnextStyles.error,
    moneyBlock: { marginTop: 20 },
    // One underlined amount, no box: colour changes only (never a shadow) so the input keeps focus.
    // Idle grey (3.8:1), green while typing, red when it needs fixing.
    moneyField: {
        flexDirection: 'row', alignItems: 'center', gap: MONEY_FIELD_GAP, minHeight: 80, paddingBottom: 6,
        borderBottomWidth: 2, borderBottomColor: textToken.weekday,
    },
    moneyFieldFocus: { borderBottomColor: accent.base },
    moneyFieldError: { borderBottomColor: DANGER_TEXT },
    minus: { fontFamily: moneyFont, fontSize: 40, color: AMBER_TEXT },
    symbol: { fontFamily: moneyFont, fontSize: 40, color: textToken.secondary },
    // Fills the field's height so a tap anywhere on it focuses the input. No lineHeight:
    // it shifts iOS input text (planStyles.fieldText). The font size (56 down to 28, from
    // ui/amountFit) and the minimum height (the 56pt line) are set where it is drawn, so the row
    // keeps one height whichever size the number needs.
    input: { flex: 1, minWidth: 0, alignSelf: 'stretch', fontFamily: moneyFont, fontSize: 56, color: textToken.bright },
    // No fixed lineHeight: past the cap it would stretch the chip taller than its text.
    chipText: { lineHeight: undefined },
    currencyChip: {
        flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 12,
        borderRadius: 18, borderWidth: 1, borderColor: border.hairline,
    },
    smallSymbol: { fontFamily: moneyFont, fontSize: 16, color: textToken.secondary },
    smallInput: { alignSelf: 'stretch', fontFamily: moneyFont, fontSize: 18 },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
    quietLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    quietButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    dateSummary: { gap: 4, alignItems: 'center' },
    dateLine: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: textToken.primary },
    dateDays: { fontSize: 17, lineHeight: 24, fontWeight: '400', color: textToken.secondary },
    // The reveal: a centred cluster, the bar beneath it, the "how" link pinned low.
    revealBody: { flexGrow: 1, justifyContent: 'center', gap: 24 },
    hero: { alignItems: 'stretch', gap: 10 },
    // Neutral, not green: green text on this screen means "you can tap this".
    eyebrow: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: textToken.secondary, textAlign: 'center' },
    untilLine: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: textToken.primary },
    untilDays: { fontSize: 17, lineHeight: 24, fontWeight: '400', color: textToken.secondary },
    revealBar: { marginTop: 4 },
    // Notes wrap in full (never clamped with "…"): their size is capped at 1.4× instead.
    noteRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 8 },
    amberLine: { fontSize: 14, lineHeight: 20, color: AMBER_TEXT },
    howLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
    // No fixed lineHeight: past the font cap it would push the chevron off the text's line.
    howText: { fontSize: 15, fontWeight: '600', color: accent.light },
});
