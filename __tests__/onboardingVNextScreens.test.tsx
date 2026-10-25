/**
 * The vNext screens one by one (25 Oct 2026 polish pass): what each says, which
 * haptic it earns, and what it must NOT do. The journey itself is in
 * onboardingVNextFlow.test.tsx; this file renders the screens directly.
 */

import React from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput as RNTextInput, View } from 'react-native';
import { Check, Sparkles } from 'lucide-react-native';
import { fireEvent, render, within } from '@testing-library/react-native';

import { accent, border, radius, surface, text as textToken } from '../constants/designTokens';
import { SavePlanScreen, type SavePlanScreenProps } from '../components/onboarding/plan/screens/SavePlanScreen';
import { VNextBillsScreen } from '../components/onboarding/plan/screens/VNextBillsScreen';
import { VNextDate, VNextMoney, VNextReveal, VNextSaveSummary, VNextWelcome } from '../components/onboarding/plan/screens/VNextScreens';
import { DANGER_TEXT } from '../components/onboarding/plan/ui/Alert';
import { MonthGrid } from '../components/onboarding/plan/ui/MonthGrid';
import { PlanCalendar } from '../components/onboarding/plan/ui/PlanCalendar';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import { FOOTER_BOTTOM, PlanButton } from '../components/onboarding/plan/ui/PlanFooter';
import { emptyBill, vnextOutcome, type PlanBill } from '../lib/plan/planBills';
import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, todayIso } from '../lib/plan/planMath';

// Hoisted above the imports by babel-jest; written here so the imports stay first.
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({ AppleAuthenticationButton: () => null, AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' }, AppleAuthenticationButtonStyle: { WHITE: 'WHITE' } }));
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));
const mockHaptic = { selection: jest.fn(), success: jest.fn(), warning: jest.fn() };
jest.mock('../lib/haptics', () => ({
    hapticSelection: () => mockHaptic.selection(),
    hapticSuccess: () => mockHaptic.success(),
    hapticWarning: () => mockHaptic.warning(),
}));
jest.mock('../lib/referral', () => ({ getPendingReferralCode: async () => null, capturePendingReferralCode: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: { signupMethodSelected: jest.fn() }, markSignUpOnce: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { resend: jest.fn() } } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ signUp: jest.fn(), signInWithApple: jest.fn(), signInWithGoogle: jest.fn() }) }));

const TODAY = todayIso();
const END = addDaysIso(TODAY, 10);
const money = (n: number) => formatMoney(n, '£', 'en');
const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

beforeEach(() => { jest.clearAllMocks(); });

/* -------------------------------------------------------------------- Welcome */

describe('Welcome', () => {
    const welcome = (over: Partial<React.ComponentProps<typeof VNextWelcome>> = {}) => render(
        <VNextWelcome localeLabel="EN · £" onOpenLocale={jest.fn()} onStart={jest.fn()} onLogIn={jest.fn()} currencySymbol="£" currencyCode="GBP" language="en" {...over} />,
    );

    it('shows a labelled example number, never an unlabelled picture', () => {
        const ui = welcome();
        expect(ui.getByText('An example')).toBeTruthy();
        expect(ui.getByTestId('vnext-welcome-example').props.accessibilityLabel).toBe(`${money(33.28)} a day`);
        expect(ui.getByText('until your next payday')).toBeTruthy();
        expect(ui.queryByTestId('vnext-welcome-shape')).toBeNull();
    });

    it('says "until your next payday" once, under the example number; the lead does not repeat it', () => {
        const ui = welcome();
        expect(ui.getAllByText(/payday/)).toHaveLength(1);
        expect(ui.getByText('A simple plan for your pay, loan or allowance.')).toBeTruthy();
        expect(ui.queryByText(/A simple plan until/)).toBeNull();
    });

    it('draws a whole-unit example, with no pence, for a currency that has none', () => {
        const ui = welcome({ currencyCode: 'JPY', currencySymbol: '¥' });
        expect(ui.getByTestId('vnext-welcome-example').props.accessibilityLabel).toBe(`${formatMoney(3300, '¥', 'en')} a day`);
    });

    it('says the bank is optional always, and the 14-day tick only when the offer is open (days from the server)', () => {
        const closed = welcome();
        expect(closed.getByText('No bank connection needed.')).toBeTruthy();
        expect(closed.queryByTestId('vnext-welcome-offer')).toBeNull();
        closed.unmount();
        const open = welcome({ signupAccessDays: 14 });
        expect(open.getByText('No bank connection needed.')).toBeTruthy();
        expect(open.getByText('New accounts: 14 days of Pro free, no card.')).toBeTruthy();
        // No price anywhere on Welcome.
        expect(open.queryByText(/£3\.99|£6\.99|a month/)).toBeNull();
    });

    it('hedges the promise: it comes from the device region, the grant is decided later per account, so it says "new accounts", never "you"', () => {
        const ui = welcome({ signupAccessDays: 14 });
        const line = ui.getByTestId('vnext-welcome-offer');
        expect(within(line).getByText('New accounts: 14 days of Pro free, no card.')).toBeTruthy();
        expect(within(line).queryByText(/\byou/i)).toBeNull();
        expect(ui.queryByText(/^No card\./)).toBeNull();
    });

    it('puts the example in a raised card centred in the room above the heading, so the screen reads as a product preview', () => {
        const ui = welcome();
        const card = ui.getByTestId('vnext-welcome-card');
        expect(flat(card.props.style)).toMatchObject({
            backgroundColor: surface.flowCard, borderWidth: 1, borderColor: border.hairline, borderRadius: radius.panel,
            padding: 20, alignItems: 'center',
        });
        expect(radius.panel).toBe(20);
        // The caption, the number and the "until" line are all inside the one card.
        expect(within(card).getByText('An example')).toBeTruthy();
        expect(within(card).getByTestId('vnext-welcome-example')).toBeTruthy();
        expect(within(card).getByText('until your next payday')).toBeTruthy();
        // The card's parent is the art area, which centres it vertically (not a bare number floating at the top).
        expect(flat(card.parent!.parent!.props.style)).toMatchObject({ flexGrow: 1, justifyContent: 'center' });
        // The heading and lead stay outside the card.
        expect(within(card).queryByText('Know what you can spend.')).toBeNull();
    });

    it('sits on the flow navy (surface.flow), the same canvas as every other screen of the journey', () => {
        const ui = welcome();
        expect(flat(ui.UNSAFE_getByType(KeyboardAvoidingView).props.style).backgroundColor).toBe(surface.flow);
        expect(surface.flow).toBe('#0D1923');
    });

    it('keeps one filled button and a 44pt Log in', () => {
        const onLogIn = jest.fn();
        const ui = welcome({ onLogIn });
        expect(ui.getAllByRole('button', { name: 'Build my plan' })).toHaveLength(1);
        const login = ui.getByLabelText('Log in');
        expect(flat(login.props.style).minHeight).toBeGreaterThanOrEqual(44);
        fireEvent.press(login);
        expect(onLogIn).toHaveBeenCalledTimes(1);
    });
});

/* ----------------------------------------------------------------- the button */

describe('PlanButton press feel', () => {
    const button = (props: Partial<React.ComponentProps<typeof PlanButton>> = {}) => render(<PlanButton title="Build my plan" onPress={jest.fn()} {...props} />);

    it('dims a little and shrinks a hair while pressed, then returns', () => {
        const ui = button();
        const key = ui.getByRole('button', { name: 'Build my plan' });
        expect(flat(key.props.style).opacity).toBeUndefined();
        fireEvent(key, 'pressIn');
        expect(flat(ui.getByRole('button', { name: 'Build my plan' }).props.style)).toMatchObject({ opacity: 0.85, transform: [{ scale: 0.985 }] });
        fireEvent(ui.getByRole('button', { name: 'Build my plan' }), 'pressOut');
        expect(flat(ui.getByRole('button', { name: 'Build my plan' }).props.style).opacity).toBeUndefined();
    });

    it('a button that is off keeps its resting look when touched (it only explains)', () => {
        const ui = button({ off: true });
        fireEvent(ui.getByRole('button', { name: 'Build my plan' }), 'pressIn');
        expect(flat(ui.getByRole('button', { name: 'Build my plan' }).props.style)).toMatchObject({ opacity: 0.45 });
    });
});

/* ---------------------------------------------------------------------- Money */

describe('Money', () => {
    const money_ = (over: Partial<React.ComponentProps<typeof VNextMoney>> = {}) => render(
        <VNextMoney currencySymbol="£" currencyCode="GBP" language="en" balanceText="" reserveText="" onChangeBalance={jest.fn()} onChangeReserve={jest.fn()}
            onOpenLocale={jest.fn()} onOpenAddUp={jest.fn()} onBack={jest.fn()} onNext={jest.fn()} {...over} />,
    );

    it('asks for a rough number in one short line', () => {
        const ui = money_();
        expect(ui.getByText('A rough number is fine. Leave out any overdraft.')).toBeTruthy();
        expect(ui.queryByText(/The money this plan covers/)).toBeNull();
    });

    it('shows thousands separators while resting and the plain digits while typing; the draft keeps what was typed', () => {
        const onChangeBalance = jest.fn();
        const ui = money_({ balanceText: '1200', onChangeBalance });
        const input = ui.getByTestId('vnext-balance');
        expect(input.props.value).toBe('1,200');
        fireEvent(input, 'focus');
        expect(ui.getByTestId('vnext-balance').props.value).toBe('1200');
        fireEvent.changeText(ui.getByTestId('vnext-balance'), '12000');
        expect(onChangeBalance).toHaveBeenLastCalledWith('12000');
        fireEvent(ui.getByTestId('vnext-balance'), 'blur');
        expect(ui.getByTestId('vnext-balance').props.value).toBe('1,200');
    });

    it('draws a visible underline: grey at rest, green while typing, red when it needs fixing', () => {
        const ui = money_({ balanceText: '' });
        expect(flat(ui.getByTestId('vnext-balance-field').props.style)).toMatchObject({ borderBottomWidth: 2, borderBottomColor: textToken.weekday });
        fireEvent(ui.getByTestId('vnext-balance'), 'focus');
        expect(flat(ui.getByTestId('vnext-balance-field').props.style).borderBottomColor).toBe(accent.base);
        fireEvent(ui.getByTestId('vnext-balance'), 'blur');
        fireEvent.press(ui.getByText('Choose my date'));
        expect(flat(ui.getByTestId('vnext-balance-field').props.style).borderBottomColor).toBe('#f87171');
    });

    it('puts the keyboard up on arrival when there is no amount yet, and leaves it down when coming back to one', () => {
        expect(money_({ balanceText: '' }).getByTestId('vnext-balance').props.autoFocus).toBe(true);
        expect(money_({ balanceText: '250' }).getByTestId('vnext-balance').props.autoFocus).toBe(false);
    });

    it('does not re-open the keyboard when the amount is cleared later (autofocus is a property of arriving)', () => {
        const ui = money_({ balanceText: '250' });
        ui.rerender(
            <VNextMoney currencySymbol="£" currencyCode="GBP" language="en" balanceText="" reserveText="" onChangeBalance={jest.fn()} onChangeReserve={jest.fn()}
                onOpenLocale={jest.fn()} onOpenAddUp={jest.fn()} onBack={jest.fn()} onNext={jest.fn()} />,
        );
        expect(ui.getByTestId('vnext-balance').props.autoFocus).toBe(false);
    });

    it('focuses the amount when any part of the row is tapped (symbol, empty space, underline), not just the digits', () => {
        const focus = (RNTextInput as unknown as { prototype: { focus: jest.Mock } }).prototype.focus;
        const ui = money_({ balanceText: '' });
        focus.mockClear();
        const row = ui.getByTestId('vnext-balance-field');
        fireEvent.press(row);
        expect(focus).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByText('£'));
        expect(focus).toHaveBeenCalledTimes(2);
        // The row is one target for a finger, not a second screen-reader stop: the input inside is the stop.
        expect(row.props.accessible).toBe(false);
        expect(ui.getByTestId('vnext-balance').props.accessibilityLabel).toBe('Money available now');
    });

    it('keeps the currency chip its own button: tapping it opens the currency sheet and does not focus the amount', () => {
        const focus = (RNTextInput as unknown as { prototype: { focus: jest.Mock } }).prototype.focus;
        const onOpenLocale = jest.fn();
        const ui = money_({ onOpenLocale });
        focus.mockClear();
        fireEvent.press(ui.getByLabelText('Change currency: GBP'));
        expect(onOpenLocale).toHaveBeenCalledTimes(1);
        expect(focus).not.toHaveBeenCalled();
    });

    it('never puts a shadow, a scale or a dim on the row that holds the input (the iOS keyboard-drop class)', () => {
        const ui = money_({ balanceText: '' });
        const row = ui.getByTestId('vnext-balance-field');
        fireEvent(row, 'pressIn');
        for (const state of ['rest', 'pressed', 'focused']) {
            if (state === 'focused') fireEvent(ui.getByTestId('vnext-balance'), 'focus');
            const style = flat(ui.getByTestId('vnext-balance-field').props.style);
            expect(style.opacity).toBeUndefined();
            expect(style.transform).toBeUndefined();
            expect(Object.keys(style).filter((key) => /^shadow|^elevation/.test(key))).toEqual([]);
        }
    });

    it('uses a readable placeholder and a green caret', () => {
        const input = money_().getByTestId('vnext-balance');
        expect(input.props.placeholderTextColor).toBe(textToken.muted);
        expect(input.props.selectionColor).toBe(accent.base);
        expect(flat(input.props.style).fontSize).toBe(56);
    });

    it('buzzes a warning once per visit when the refused button is tapped, and explains', () => {
        const onNext = jest.fn();
        const ui = money_({ onNext });
        fireEvent.press(ui.getByText('Choose my date'));
        fireEvent.press(ui.getByText('Choose my date'));
        expect(mockHaptic.warning).toHaveBeenCalledTimes(1);
        expect(ui.getByText('Enter how much you have. 0 is fine.')).toBeTruthy();
        expect(onNext).not.toHaveBeenCalled();
    });

    it('goes on, without a buzz, once the number is readable', () => {
        const onNext = jest.fn();
        const ui = money_({ balanceText: '500', onNext });
        fireEvent.press(ui.getByText('Choose my date'));
        expect(onNext).toHaveBeenCalledTimes(1);
        expect(mockHaptic.warning).not.toHaveBeenCalled();
    });
});

/* ----------------------------------------------------------------------- Date */

describe('Date', () => {
    const date = (over: Partial<React.ComponentProps<typeof VNextDate>> = {}) => render(
        <VNextDate today={TODAY} endDate={END} dateMode="date" answered language="en" currencySymbol="£" currencyCode="GBP" balance={500} reserve={0}
            onPick={jest.fn()} onPlanPeriod={jest.fn()} onBack={jest.fn()} onNext={jest.fn()} {...over} />,
    );

    it('pins the picked day in two tones: the date firm, how far away it is quiet', () => {
        const ui = date();
        const summary = ui.getByTestId('vnext-date-summary');
        const short = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${END}T12:00:00`));
        expect(summary.props.children[0]).toBe(short);
        expect(summary.props.children[1].props.children).toBe(' · in 10 days');
        expect(flat(summary.props.style)).toMatchObject({ fontWeight: '600', color: textToken.primary });
        expect(flat(summary.props.children[1].props.style)).toMatchObject({ fontWeight: '400', color: textToken.secondary });
    });

    it('says "in 1 day" for tomorrow', () => {
        const ui = date({ endDate: addDaysIso(TODAY, 1) });
        expect(ui.getByTestId('vnext-date-summary').props.children[1].props.children).toBe(' · in 1 day');
    });

    it('a picked day earns one selection tick and reaches the flow; a day that cannot be chosen does neither', () => {
        const onPick = jest.fn();
        const ui = date({ answered: false, onPick });
        const pick = addDaysIso(TODAY, 5);
        fireEvent.press(ui.getByTestId(`plan-day-${pick}`));
        expect(mockHaptic.selection).toHaveBeenCalledTimes(1);
        expect(onPick).toHaveBeenCalledWith(pick);
        fireEvent.press(ui.getByTestId(`plan-day-${TODAY}`));
        expect(onPick).toHaveBeenCalledTimes(1);
        expect(mockHaptic.selection).toHaveBeenCalledTimes(1);
    });

    it('marks the chosen day as selected for a screen reader', () => {
        const ui = date();
        expect(ui.getByTestId(`plan-day-${END}`).props.accessibilityState).toMatchObject({ selected: true });
    });
});

/* --------------------------------------------------------------------- Reveal */

const draftOf = (bills: PlanBill[], over: Partial<ReturnType<typeof emptyDraft>> = {}) => ({
    ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
    variant: 'vnext' as const, vnextVersion: 1 as const, balanceText: '500', reserveText: '', endDate: END,
    dateMode: 'date' as const, dateAnswered: true, bills, billsAnswer: 'listed' as const, ...over,
});
const rent = (over: Partial<PlanBill> = {}): PlanBill => ({ ...emptyBill('rent', 'bill-rent'), amount: 200, amountBasis: 'entered', due: addDaysIso(TODAY, 3), dueBasis: 'entered', ...over });

describe('Your plan', () => {
    const reveal = (bills: PlanBill[], over: Partial<ReturnType<typeof emptyDraft>> = {}, play = true) => render(
        <VNextReveal outcome={vnextOutcome(draftOf(bills, over), TODAY)} today={TODAY} endDate={(over.endDate as string) ?? END} language="en" currencySymbol="£"
            play={play} onSave={jest.fn()} onEditMoney={jest.fn()} onEditDate={jest.fn()} onEditBills={jest.fn()} onHow={jest.fn()} onBack={jest.fn()} />,
    );

    it('centres one hero: a neutral eyebrow, the split number, the two-tone until-line and the bar', () => {
        const ui = reveal([rent()]);
        const eyebrow = ui.getByText('Your daily spending plan');
        expect(flat(eyebrow.props.style)).toMatchObject({ fontSize: 15, fontWeight: '500', color: textToken.secondary });
        expect(ui.getByTestId('vnext-hero-amount').props.accessibilityLabel).toBe(`${money(30)} a day`);
        expect(ui.getByTestId('vnext-reveal-shape')).toBeTruthy();
    });

    it('says the bills figure once: in the bar legend, with no sentence above it repeating it', () => {
        const ui = reveal([rent()]);
        // The legend carries the figure ...
        // (The legend is hidden from screen readers on purpose: the bar reads it as one image.)
        expect(within(ui.getByTestId('vnext-reveal-shape')).getByText(`Bills ${money(200)}`, { includeHiddenElements: true })).toBeTruthy();
        // ... and nothing else on the screen says "set aside for bills" or repeats the figure.
        expect(ui.queryByText(/set aside for bills/i)).toBeNull();
        expect(ui.queryByTestId('vnext-support-line')).toBeNull();
        // (The money string carries bidi marks between the symbol and the digits, so match the digits.)
        expect(ui.queryAllByText(/200/, { includeHiddenElements: true })).toHaveLength(1);
    });

    it('draws no bills sentence for a rounded or a zero-bills plan either', () => {
        expect(reveal([rent({ amount: 199.6 })]).queryByText(/set aside for bills/i)).toBeNull();
        expect(reveal([], { billsAnswer: 'none' }).queryByText(/set aside for bills/i)).toBeNull();
        expect(reveal([], { billsAnswer: 'later' }).queryByText(/set aside for bills/i)).toBeNull();
    });

    it('never says the daily amount or the day count twice: one hero amount, one days figure', () => {
        const ui = reveal([rent()]);
        const json = JSON.stringify(ui.toJSON());
        // "10 days" appears once (the until-line), "About" never.
        expect(json.match(/10 days/g)).toHaveLength(1);
        expect(json).not.toContain('About');
        expect(json).not.toMatch(/a day for/);
    });

    it('buzzes success once for a plain positive plan', () => {
        reveal([rent()]);
        expect(mockHaptic.success).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['an estimate (typical amount)', [rent({ amountBasis: 'estimate' })], {}],
        ['a number before the bills', [], { billsAnswer: 'later' as const }],
        ['a shortfall', [rent({ amount: 900 })], {}],
        ['nothing left', [rent({ amount: 500 })], {}],
    ])('does not buzz for %s', (_name, bills, over) => {
        reveal(bills as PlanBill[], over);
        expect(mockHaptic.success).not.toHaveBeenCalled();
    });

    it('does not replay the buzz (or anything else) when the plan is shown again', () => {
        reveal([rent()], {}, false);
        expect(mockHaptic.success).not.toHaveBeenCalled();
    });

    it('keeps "How it\'s worked out" as a tappable row with a chevron', () => {
        const ui = reveal([rent()]);
        const how = ui.getByLabelText("How it's worked out");
        expect(how.props.accessibilityRole).toBe('button');
        expect(flat(how.props.style).minHeight).toBeGreaterThanOrEqual(44);
    });

    it('lets text grow, but not without limit, on the lead and the until-line under the number', () => {
        const missing = reveal([], { billsAnswer: null });
        expect(missing.getByText('We only show a number once it can be worked out from what you entered.').props.maxFontSizeMultiplier).toBe(1.5);
        const plan = reveal([rent()]);
        expect(plan.getByText(/^until /).props.maxFontSizeMultiplier).toBe(1.6);
    });
});

describe('Save summary', () => {
    it('draws the number the same way as the plan (big pounds, small pence) with the date in the unit', () => {
        const outcome = vnextOutcome(draftOf([], { billsAnswer: 'none', endDate: addDaysIso(TODAY, 28) }), TODAY);
        const ui = render(<VNextSaveSummary outcome={outcome} endDate={addDaysIso(TODAY, 28)} today={TODAY} language="en" currencySymbol="£" />);
        const label = ui.getByTestId('vnext-save-summary').findByProps({ accessible: true }).props.accessibilityLabel as string;
        expect(label).toContain(money(17.85));
        expect(label).toMatch(/a day until/);
    });

    it('only calls a typical amount an estimate', () => {
        const typical = vnextOutcome(draftOf([rent({ amountBasis: 'estimate' })]), TODAY);
        expect(render(<VNextSaveSummary outcome={typical} endDate={END} today={TODAY} language="en" currencySymbol="£" />).queryByText('Includes estimated bills')).toBeTruthy();
        const undated = vnextOutcome(draftOf([rent({ due: null })]), TODAY);
        expect(render(<VNextSaveSummary outcome={undated} endDate={END} today={TODAY} language="en" currencySymbol="£" />).queryByText('Includes estimated bills')).toBeNull();
    });
});

/* ----------------------------------------------------------------------- Save */

describe('Save (vNext layout)', () => {
    const props = (over: Partial<SavePlanScreenProps> = {}): SavePlanScreenProps => ({
        dailyLabel: '£12.50', endShort: '5 October', signedIn: false, signedInEmail: null,
        awaitingConfirm: false, onAwaitingConfirmChange: jest.fn(), signupEmail: '',
        onSignupEmailChange: jest.fn(), saving: false, saveFailed: false, onRetrySave: jest.fn(),
        onSaveDirect: jest.fn(), onBeforeAuth: jest.fn(async () => {}), onBack: jest.fn(),
        onViewPlan: jest.fn(), onLogIn: jest.fn(), title: 'Keep your plan.', askName: false, vnext: true,
        summary: <VNextSaveSummary outcome={vnextOutcome(draftOf([rent()]), TODAY)} endDate={END} today={TODAY} language="en" currencySymbol="£" />,
        ...over,
    });
    const texts = (ui: ReturnType<typeof render>) => (ui.toJSON() as unknown ? JSON.stringify(ui.toJSON()) : '');

    it('sits on the flow navy, with one raised summary card and a title that says it once', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        expect(flat(ui.getByTestId('save-screen').props.style).backgroundColor).toBe(surface.flow);
        expect(ui.getByText('Not saved yet')).toBeTruthy();
        expect(ui.getByText('Keep your plan.')).toBeTruthy();
        // The repeated sub-line is gone.
        expect(ui.queryByText('Create an account to keep your plan.')).toBeNull();
    });

    it('shows the perk as one panel above the sign-in choices, with one quiet line under it', () => {
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
        expect(ui.getByText('New accounts get 14 days of Stash Pro, free. No card needed.')).toBeTruthy();
        expect(ui.getByText('After that, everything you added stays yours to see and export.')).toBeTruthy();
        const json = texts(ui);
        expect(json.indexOf('New accounts get 14 days of Stash Pro, free.')).toBeLessThan(json.indexOf('Continue with Google'));
    });

    it('hedges the promise with "new accounts": the grant is decided per account later, so it is never worded as a certainty about "you"', () => {
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
        // The unhedged wording is gone.
        expect(ui.queryByText('14 days of Stash Pro, free. No card needed.')).toBeNull();
        expect(ui.queryByText(/^\d+ days of Stash Pro/)).toBeNull();
        const panel = ui.getByTestId('save-signup-access');
        // The promise line itself (not the quiet line under it) never says "you".
        const promise = within(panel).getByText(/^New accounts get 14 days/);
        expect(String(promise.props.children)).not.toMatch(/\byou\b/i);
    });

    it('says nothing about the offer when the server has not said it is open', () => {
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: null })} />);
        expect(ui.queryByTestId('save-signup-access')).toBeNull();
    });

    it('hides the perk the moment a code is typed (a code decides the offer)', () => {
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14, code: 'FRIEND' })} />);
        expect(ui.queryByTestId('save-signup-access')).toBeNull();
        expect(ui.queryByText(/days of Stash Pro, free/)).toBeNull();
    });

    it('provider mode: the perk sits 16pt under the title and the free space falls below it, above the pinned providers', () => {
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
        const content = flat(ui.UNSAFE_getByType(ScrollView).props.contentContainerStyle);
        const perk = flat(ui.getByTestId('save-signup-access').props.style);
        // The perk is never what takes the free space (no marginTop: 'auto'); it sits content gap 12 + 4 under the title.
        expect(perk.marginTop).toBe(4);
        expect((content.gap as number) + (perk.marginTop as number)).toBe(16);
        // The one thing pinned low is the provider group: it holds Apple/Google/email and not the perk.
        const pinned = ui.UNSAFE_getAllByType(View).filter((node) => (flat(node.props.style) ?? {}).marginTop === 'auto');
        expect(pinned).toHaveLength(1);
        expect(within(pinned[0]).getByLabelText('Continue with Google')).toBeTruthy();
        expect(within(pinned[0]).queryByTestId('save-signup-access')).toBeNull();
        // Order down the page: title, perk, providers.
        const json = texts(ui);
        expect(json.indexOf('Keep your plan.')).toBeLessThan(json.indexOf('New accounts get 14 days'));
        expect(json.indexOf('New accounts get 14 days')).toBeLessThan(json.indexOf('Continue with Google'));
    });

    it('provider mode without the offer: the providers are still the pinned group', () => {
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: null })} />);
        const pinned = ui.UNSAFE_getAllByType(View).filter((node) => (flat(node.props.style) ?? {}).marginTop === 'auto');
        expect(pinned).toHaveLength(1);
        expect(within(pinned[0]).getByLabelText('Continue with Google')).toBeTruthy();
    });

    describe('email mode', () => {
        const emailMode = (over: Partial<SavePlanScreenProps> = {}) => {
            const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14, ...over })} />);
            fireEvent.press(ui.getByRole('button', { name: 'Continue with email' }));
            return ui;
        };

        it('keeps the 14-day perk as one compact line directly under the title, with no panel', () => {
            const ui = emailMode();
            expect(ui.queryByTestId('save-signup-access')).toBeNull();
            const line = ui.getByTestId('save-signup-access-line');
            const sentence = within(line).getByText('New accounts get 14 days of Stash Pro, free. No card needed.');
            expect(flat(sentence.props.style)).toMatchObject({ fontSize: 14, lineHeight: 20, color: textToken.secondary });
            const icon = within(line).UNSAFE_getByType(Sparkles);
            expect(icon.props.size).toBe(14);
            expect(icon.props.color).toBe(accent.base);
            // The second, quiet line belongs to the panel; the compact line is just the promise.
            expect(ui.queryByText('After that, everything you added stays yours to see and export.')).toBeNull();
            // It is the title's neighbour, above the fields: title, perk, then the email field.
            const json = texts(ui);
            expect(json.indexOf('Keep your plan.')).toBeLessThan(json.indexOf('New accounts get 14 days'));
            expect(json.indexOf('New accounts get 14 days')).toBeLessThan(json.indexOf('"placeholder":"Email"'));
            expect(ui.getByPlaceholderText('Email')).toBeTruthy();
        });

        it('says nothing about the offer when it is not open, or once a code is typed', () => {
            expect(emailMode({ signupAccessDays: null }).queryByTestId('save-signup-access-line')).toBeNull();
            expect(emailMode({ code: 'FRIEND' }).queryByTestId('save-signup-access-line')).toBeNull();
        });

        it('shows the compact line only in email mode (provider mode has the panel)', () => {
            const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
            expect(ui.getByTestId('save-signup-access')).toBeTruthy();
            expect(ui.queryByTestId('save-signup-access-line')).toBeNull();
            fireEvent.press(ui.getByRole('button', { name: 'Continue with email' }));
            expect(ui.queryByTestId('save-signup-access')).toBeNull();
            expect(ui.getByTestId('save-signup-access-line')).toBeTruthy();
            fireEvent.press(ui.getByTestId('save-use-social'));
            expect(ui.getByTestId('save-signup-access')).toBeTruthy();
            expect(ui.queryByTestId('save-signup-access-line')).toBeNull();
        });

        it('draws "Use Apple or Google instead" as a quiet link: green, 15/22 semibold, a 44pt button target', () => {
            const ui = emailMode();
            const link = ui.getByTestId('save-use-social');
            expect(link.props.accessibilityRole).toBe('button');
            expect(link.props.accessibilityLabel).toBe('Use Apple or Google instead');
            expect(flat(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
            const label = flat(within(link).getByText('Use Apple or Google instead').props.style);
            expect(label).toMatchObject({ color: accent.light, fontSize: 15, lineHeight: 22, fontWeight: '600' });
            // Grey body text does not look tappable.
            expect(label.color).not.toBe(textToken.secondary);
            fireEvent.press(link);
            expect(ui.getByLabelText('Continue with Google')).toBeTruthy();
            expect(ui.queryByPlaceholderText('Email')).toBeNull();
        });

        it('other flows keep their approved grey "Use Apple or Google instead" button', () => {
            const ui = render(<SavePlanScreen {...props({ vnext: false, title: undefined, summary: undefined })} />);
            fireEvent.press(ui.getByRole('button', { name: 'Continue with email' }));
            expect(ui.queryByTestId('save-use-social')).toBeNull();
            expect(flat(within(ui.getByRole('button', { name: 'Use Apple or Google instead' })).getByText('Use Apple or Google instead').props.style).color).toBe(textToken.secondary);
        });
    });

    it('puts Google and email on the flow card colour with a hairline border; the other flows keep the translucent grey', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        const google = flat(ui.getByLabelText('Continue with Google').props.style);
        const email = flat(ui.getByRole('button', { name: 'Continue with email' }).props.style);
        for (const style of [google, email]) {
            expect(style).toMatchObject({ backgroundColor: surface.flowCard, borderColor: border.hairline, borderWidth: 1 });
        }
        ui.unmount();
        const other = render(<SavePlanScreen {...props({ vnext: false, title: undefined, summary: undefined })} />);
        expect(flat(other.getByLabelText('Continue with Google').props.style).backgroundColor).toBe(surface.subtle);
        expect(flat(other.getByRole('button', { name: 'Continue with email' }).props.style).backgroundColor).toBe(surface.subtle);
    });

    it('keeps Apple, Google and email above the fold on an iPhone SE (375 x 667, default text size)', () => {
        // Real styles, assumed text: the title is one line, the perk promise and its quiet line are two lines
        // each, and the summary's unit has dropped under a long figure (the tallest it gets in English).
        // Apple's 52pt is added by hand: the native button is mocked out here.
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
        const content = flat(ui.UNSAFE_getByType(ScrollView).props.contentContainerStyle);
        const card = flat(ui.getByTestId('save-summary-card').props.style);
        const perk = flat(ui.getByTestId('save-signup-access').props.style);
        const google = flat(ui.getByLabelText('Continue with Google').props.style);
        const email = flat(ui.getByRole('button', { name: 'Continue with email' }).props.style);
        const gap = content.gap as number;
        // The perk sits 16pt under the title: the content gap plus its own 4pt top margin.
        const perkGap = gap + (perk.marginTop as number);
        expect(perkGap).toBe(16);
        const summary = 2 * (card.borderWidth as number) + 2 * (card.paddingVertical as number) + 18 + (card.gap as number) + 70;
        const perkBox = 2 * (perk.borderWidth as number) + 2 * (perk.paddingVertical as number) + 2 * 22 + 4 + 2 * 20;
        const providers = 52 + 12 + (google.height as number) + 12 + (email.minHeight as number);
        const emailBottom = (content.paddingTop as number) + summary + gap + 36 + perkGap + perkBox + gap + providers;
        // 667 - 20 (status bar) - 44 (header) - footer (12 top + 44 "Log in" + 34 bottom, no home indicator on an SE).
        const viewport = 667 - 20 - 44 - (12 + 44 + FOOTER_BOTTOM);
        expect(viewport).toBe(513);
        expect(google.height).toBe(52);
        expect(email.minHeight).toBe(52);
        // Worst case, English: the email button ends at 490pt of the 513pt viewport (470pt when the unit stays beside the figure).
        expect(emailBottom).toBe(490);
        // 16pt of slack for rounding in text measurement: a loosened gap or padding must fail here.
        expect(emailBottom + 16).toBeLessThanOrEqual(viewport);
    });

    it('lists Apple/Google, then email, then a quiet code link, then the legal line', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        const json = texts(ui);
        const order = ['Continue with Google', 'Continue with email', 'Have a code?', 'By continuing you confirm'].map((s) => json.indexOf(s));
        expect(order.every((i) => i >= 0)).toBe(true);
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        const link = ui.getByLabelText('Have a code?');
        expect(link.props.accessibilityState).toMatchObject({ expanded: false });
        expect(flat(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
        // It is a text link, not a fourth button: no field-shaped box.
        expect(flat(link.props.style).borderWidth).toBeUndefined();
    });

    it('opens the existing field when the code link is tapped', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        expect(ui.queryByPlaceholderText('Friend or creator code')).toBeNull();
        fireEvent.press(ui.getByLabelText('Have a code?'));
        expect(ui.getByPlaceholderText('Friend or creator code')).toBeTruthy();
    });

    it('gives "Log in" a real 44pt target', () => {
        const onLogIn = jest.fn();
        const ui = render(<SavePlanScreen {...props({ onLogIn })} />);
        const login = ui.getByLabelText('Log in');
        expect(login.props.accessibilityRole).toBe('link');
        expect(flat(login.props.style).minHeight).toBeGreaterThanOrEqual(44);
        fireEvent.press(login);
        expect(onLogIn).toHaveBeenCalledTimes(1);
    });

    it('tells an under-13 the truth for vNext: the plan stays on the phone', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        fireEvent.press(ui.getByText('Under 13?'));
        expect(ui.getByText("You can't create an account yet. Your plan stays on this phone.")).toBeTruthy();
        expect(ui.queryByText(/for as long as you keep the app open/)).toBeNull();
    });

    it('keeps the legal line at least 12/16', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        const legal = ui.getByText(/By continuing you confirm/);
        expect(flat(legal.props.style)).toMatchObject({ fontSize: 12, lineHeight: 16 });
    });

    it('leaves the other flows exactly as approved: gift row above the buttons, no perk, old log-in line', () => {
        const ui = render(<SavePlanScreen {...props({ vnext: false, signupAccessDays: 14, title: undefined, summary: undefined })} />);
        expect(ui.queryByTestId('save-signup-access')).toBeNull();
        expect(ui.getByText('Create an account to keep your plan.')).toBeTruthy();
        const json = texts(ui);
        expect(json.indexOf('Have a code?')).toBeLessThan(json.indexOf('Continue with Google'));
        expect(flat(ui.getByTestId('save-screen').props.style).backgroundColor).toBe(surface.screen);
    });
});

/* ---------------------------------------------------------------------- Bills */

describe('Bills editor', () => {
    const DUE = addDaysIso(TODAY, 3);
    const bills = (over: Partial<PlanBill> = {}) => [rent({ due: DUE, ...over })];
    const screen = (list: PlanBill[], over: Partial<React.ComponentProps<typeof VNextBillsScreen>> = {}) => render(
        <VNextBillsScreen
            today={TODAY} endDate={END} language="en" currencySymbol="£" currencyCode="GBP"
            bills={list} billsAnswer="listed" outcome={vnextOutcome(draftOf(list), TODAY)}
            onChange={jest.fn()} onNothingDue={jest.fn()} onLater={jest.fn()} onPickDue={jest.fn()}
            onBack={jest.fn()} onNext={jest.fn()} {...over}
        />,
    );
    /** The Rent row, tapped open. */
    const opened = (list: PlanBill[], over: Partial<React.ComponentProps<typeof VNextBillsScreen>> = {}) => {
        const ui = screen(list, over);
        fireEvent.press(ui.getByLabelText(/^Rent,/));
        return ui;
    };

    it('draws "I\'m not sure of the date" as a quiet link: a labelled button, green, a 44pt target', () => {
        const onChange = jest.fn();
        const ui = opened(bills(), { onChange });
        const link = ui.getByTestId('vnext-clear-due');
        expect(link.props.accessibilityRole).toBe('button');
        expect(link.props.accessibilityLabel).toBe("I'm not sure of the date");
        expect(flat(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
        const label = flat(ui.getByText("I'm not sure of the date").props.style);
        // Green means "you can tap this" in this flow; grey caption text does not look tappable.
        expect(label.color).toBe(accent.light);
        expect(label.color).not.toBe(textToken.secondary);
        fireEvent.press(link);
        expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ id: 'bill-rent', due: null, dueBasis: null })], 'listed');
    });

    it('draws "Remove this bill" as a labelled button in the danger colour, a 44pt target', () => {
        const onChange = jest.fn();
        const ui = opened(bills(), { onChange });
        const remove = ui.getByTestId('vnext-remove-bill');
        expect(remove.props.accessibilityRole).toBe('button');
        expect(remove.props.accessibilityLabel).toBe('Remove Rent');
        expect(flat(remove.props.style).minHeight).toBeGreaterThanOrEqual(44);
        const label = flat(ui.getByText('Remove this bill').props.style);
        expect(label.color).toBe(DANGER_TEXT);
        expect(label.color).not.toBe(textToken.secondary);
        fireEvent.press(remove);
        expect(onChange).toHaveBeenCalledWith([], null);
    });

    it('only offers "I\'m not sure of the date" when a date is set', () => {
        const ui = opened(bills({ due: null }));
        expect(ui.queryByTestId('vnext-clear-due')).toBeNull();
        expect(ui.getByTestId('vnext-remove-bill')).toBeTruthy();
    });

    it('draws "Nothing due" as a checkbox: an empty ring until chosen, then a filled green circle with a dark check', () => {
        const onNothingDue = jest.fn();
        const off = screen([], { billsAnswer: null, outcome: vnextOutcome(draftOf([], { billsAnswer: null }), TODAY), onNothingDue });
        const row = off.getByTestId('vnext-nothing-due');
        expect(row.props.accessibilityRole).toBe('checkbox');
        expect(row.props.accessibilityState).toMatchObject({ checked: false });
        const ring = flat(off.getByTestId('vnext-nothing-due-check').props.style);
        expect(ring).toMatchObject({ width: 22, height: 22, borderRadius: 11, borderColor: border.hairline });
        expect(ring.backgroundColor).toBeUndefined();
        expect(within(off.getByTestId('vnext-nothing-due-check')).UNSAFE_queryAllByType(Check)).toHaveLength(0);
        fireEvent.press(row);
        expect(onNothingDue).toHaveBeenCalledTimes(1);

        const on = screen([], { billsAnswer: 'none', outcome: vnextOutcome(draftOf([], { billsAnswer: 'none' }), TODAY) });
        expect(on.getByTestId('vnext-nothing-due').props.accessibilityState).toMatchObject({ checked: true });
        const filled = flat(on.getByTestId('vnext-nothing-due-check').props.style);
        expect(filled).toMatchObject({ width: 22, height: 22, borderRadius: 11, backgroundColor: accent.base });
        const [mark] = within(on.getByTestId('vnext-nothing-due-check')).UNSAFE_getAllByType(Check);
        expect(mark.props.color).toBe(accent.onAccent);
    });

    it('offers a typical amount only while the amount field is empty', () => {
        const offered = (ui: ReturnType<typeof render>) => ui.queryByLabelText(/^Not sure\? Use a typical/) !== null;
        const empty = opened(bills({ amount: null, amountBasis: null }));
        expect(offered(empty)).toBe(true);
        // The person types their own number: the offer goes (it would only be noise next to a real amount).
        fireEvent.changeText(empty.getByTestId('vnext-bill-amount-bill-rent'), '120');
        expect(offered(empty)).toBe(false);
        // Clearing the field brings it back.
        fireEvent.changeText(empty.getByTestId('vnext-bill-amount-bill-rent'), '');
        expect(offered(empty)).toBe(true);
        // A bill that already has an amount never shows it.
        expect(offered(opened(bills()))).toBe(false);
    });

    it('keeps the fifth row "Find bills from a statement" (the picker takes CSV and PDF, not screenshots)', () => {
        const onFind = jest.fn();
        const ui = screen([], { billsAnswer: null, outcome: vnextOutcome(draftOf([], { billsAnswer: null }), TODAY), onFindFromStatement: onFind });
        const row = ui.getByLabelText('Find bills from a statement');
        expect(row.props.accessibilityRole).toBe('button');
        fireEvent.press(row);
        expect(onFind).toHaveBeenCalledTimes(1);
        expect(ui.queryByText(/screenshot/i)).toBeNull();
    });

    it('calls a typical amount "a typical UK cost" and never mentions students (the vNext draft records no student status)', () => {
        const ui = opened(bills({ amountBasis: 'estimate' }));
        expect(ui.getByText('Estimate: a typical UK cost. Type the real amount if you know it.')).toBeTruthy();
        expect(JSON.stringify(ui.toJSON())).not.toMatch(/student/i);
        // Nor does the offer to use a typical amount, before one is chosen.
        const offer = opened(bills({ amount: null, amountBasis: null }));
        expect(JSON.stringify(offer.toJSON())).not.toMatch(/student/i);
    });
});

/* ------------------------------------------------------------------ Calendars */

describe('Calendars match: the due-date sheet and the payday calendar draw days the same way', () => {
    const TODAY_ISO = '2026-10-15';
    const PICKED = '2026-10-20';
    const grid = (over: Partial<React.ComponentProps<typeof MonthGrid>> = {}) => render(
        <MonthGrid year={2026} month={10} onPrevMonth={jest.fn()} onNextMonth={jest.fn()} selected={PICKED} today={TODAY_ISO} onPick={jest.fn()} {...over} />,
    );

    it('due-date sheet: the chosen day is a green circle with a dark number, not a rounded square', () => {
        const disc = flat(grid().getByTestId(`plan-day-disc-${PICKED}`).props.style);
        expect(disc).toMatchObject({ width: 40, height: 40, borderRadius: 20, backgroundColor: accent.base });
        const label = flat(within(grid().getByTestId(`plan-day-${PICKED}`)).getByText('20').props.style);
        expect(label).toMatchObject({ color: accent.onAccent, fontWeight: '700' });
        // A circle: radius is exactly half the side.
        expect(disc.borderRadius).toBe((disc.width as number) / 2);
    });

    it('due-date sheet: today is a faint ring when it is not the chosen day, and nothing else is ringed', () => {
        const ui = grid();
        const today = flat(ui.getByTestId(`plan-day-disc-${TODAY_ISO}`).props.style);
        expect(today).toMatchObject({ borderWidth: 1.5, borderColor: border.accent, borderRadius: 20 });
        expect(today.backgroundColor).toBeUndefined();
        for (const iso of ['2026-10-16', PICKED, '2026-10-14']) {
            expect(flat(ui.getByTestId(`plan-day-disc-${iso}`).props.style).borderColor).not.toBe(border.accent);
        }
        // Every disc reserves the same ring width, so the ring never nudges a number off-centre.
        expect(flat(ui.getByTestId('plan-day-disc-2026-10-16').props.style).borderWidth).toBe(1.5);
        // When today IS the chosen day it is the green circle, with no ring on top.
        const chosenToday = flat(grid({ selected: TODAY_ISO }).getByTestId(`plan-day-disc-${TODAY_ISO}`).props.style);
        expect(chosenToday).toMatchObject({ backgroundColor: accent.base });
        expect(chosenToday.borderColor).not.toBe(border.accent);
    });

    it('due-date sheet: the compact grid (the payment sheet) draws the same circle, a little smaller', () => {
        const disc = flat(grid({ compact: true }).getByTestId(`plan-day-disc-${PICKED}`).props.style);
        expect(disc).toMatchObject({ width: 34, height: 34, borderRadius: 17, backgroundColor: accent.base });
    });

    it('due-date sheet: the cell keeps its testID, spoken date and selected state, and days before today stay inert', () => {
        const onPick = jest.fn();
        const ui = grid({ onPick });
        const cell = ui.getByTestId(`plan-day-${PICKED}`);
        expect(cell.props.accessibilityLabel).toBe('Tuesday 20 October');
        expect(cell.props.accessibilityState).toMatchObject({ selected: true, disabled: false });
        fireEvent.press(cell);
        expect(onPick).toHaveBeenCalledWith(PICKED);
        onPick.mockClear();
        const past = ui.getByTestId('plan-day-2026-10-14');
        expect(past.props.accessibilityState).toMatchObject({ disabled: true });
        fireEvent.press(past);
        expect(onPick).not.toHaveBeenCalled();
    });

    it('payday calendar: today has a 1.5pt ring (border.accent) when it is not the chosen day, and stays disabled', () => {
        const onPick = jest.fn();
        const ui = render(<PlanCalendar today={TODAY} selected={END} maxDays={60} language="en" onPick={onPick} />);
        const ring = ui.getByTestId('plan-today-ring');
        expect(flat(ring.props.style)).toMatchObject({ borderWidth: 1.5, borderColor: border.accent, borderRadius: 22 });
        expect(within(ui.getByTestId(`plan-day-${TODAY}`)).getByTestId('plan-today-ring')).toBeTruthy();
        // Only today is ringed; the chosen day is the green circle.
        expect(ui.getAllByTestId('plan-today-ring')).toHaveLength(1);
        expect(ui.getByTestId(`plan-day-${TODAY}`).props.accessibilityState).toMatchObject({ disabled: true });
        fireEvent.press(ui.getByTestId(`plan-day-${TODAY}`));
        expect(onPick).not.toHaveBeenCalled();
    });

    it('payday calendar: the ring never moves a number (every disc reserves the same ring width) and goes when today is the chosen day', () => {
        const ui = render(<PlanCalendar today={TODAY} selected={END} maxDays={60} language="en" onPick={jest.fn()} />);
        const tomorrow = within(ui.getByTestId(`plan-day-${addDaysIso(TODAY, 1)}`)).UNSAFE_getAllByType(View)[0];
        expect(flat(tomorrow.props.style)).toMatchObject({ borderWidth: 1.5, borderColor: 'transparent' });
        const chosenToday = render(<PlanCalendar today={TODAY} selected={TODAY} maxDays={60} language="en" onPick={jest.fn()} />);
        expect(chosenToday.queryByTestId('plan-today-ring')).toBeNull();
    });
});
