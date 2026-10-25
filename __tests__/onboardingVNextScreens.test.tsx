/**
 * The vNext screens one by one (25 Oct 2026 polish pass): what each says, which
 * haptic it earns, and what it must NOT do. The journey itself is in
 * onboardingVNextFlow.test.tsx; this file renders the screens directly.
 */

import React from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import { accent, surface, text as textToken } from '../constants/designTokens';
import { SavePlanScreen, type SavePlanScreenProps } from '../components/onboarding/plan/screens/SavePlanScreen';
import { VNextDate, VNextMoney, VNextReveal, VNextSaveSummary, VNextWelcome } from '../components/onboarding/plan/screens/VNextScreens';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import { PlanButton } from '../components/onboarding/plan/ui/PlanFooter';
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
        expect(open.getByText('No card. 14 days of Pro free.')).toBeTruthy();
        // No price anywhere on Welcome.
        expect(open.queryByText(/£3\.99|£6\.99|a month/)).toBeNull();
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

    it('centres one hero: a neutral eyebrow, the split number, the two-tone until-line and one sentence', () => {
        const ui = reveal([rent()]);
        const eyebrow = ui.getByText('Your daily spending plan');
        expect(flat(eyebrow.props.style)).toMatchObject({ fontSize: 15, fontWeight: '500', color: textToken.secondary });
        expect(ui.getByTestId('vnext-hero-amount').props.accessibilityLabel).toBe(`${money(30)} a day`);
        expect(ui.getByTestId('vnext-support-line').props.children).toBe(`About ${money(30)} a day for 10 days, with ${money(200)} set aside for bills.`);
        expect(ui.getByTestId('vnext-reveal-shape')).toBeTruthy();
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

    it('lets text grow, but not without limit, on the lead and the sentence under the number', () => {
        const missing = reveal([], { billsAnswer: null });
        expect(missing.getByText('We only show a number once it can be worked out from what you entered.').props.maxFontSizeMultiplier).toBe(1.5);
        const plan = reveal([rent()]);
        expect(plan.getByTestId('vnext-support-line').props.maxFontSizeMultiplier).toBe(1.5);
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
        expect(ui.getByText('14 days of Stash Pro, free. No card needed.')).toBeTruthy();
        expect(ui.getByText('After that, everything you added stays yours to see and export.')).toBeTruthy();
        const json = texts(ui);
        expect(json.indexOf('14 days of Stash Pro, free.')).toBeLessThan(json.indexOf('Continue with Google'));
        // The old wording and the old gift glyph are gone.
        expect(ui.queryByText(/New accounts get/)).toBeNull();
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
