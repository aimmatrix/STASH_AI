/**
 * The vNext screens one by one (25 Oct 2026 polish pass): what each says, which
 * haptic it earns, and what it must NOT do. The journey itself is in
 * onboardingVNextFlow.test.tsx; this file renders the screens directly.
 */

import React from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput as RNTextInput, View } from 'react-native';
import { Check, Sparkles } from 'lucide-react-native';
import { fireEvent, render, within } from '@testing-library/react-native';

import { accent, border, radius, spacing, surface, text as textToken } from '../constants/designTokens';
import { SAVE_CODE_LINK_SLOP, SAVE_COMPACT_HEIGHT, SavePlanScreen, type SavePlanScreenProps } from '../components/onboarding/plan/screens/SavePlanScreen';
import { ROW_NAME_MAX_SCALE, VNextBillsScreen } from '../components/onboarding/plan/screens/VNextBillsScreen';
import { VNextHowSheet } from '../components/onboarding/plan/sheets/VNextHowSheet';
import { VNextDate, VNextMoney, VNextReveal, VNextSaveSummary, VNextWelcome, WideAsideContext } from '../components/onboarding/plan/screens/VNextScreens';
import { PlanSoFar } from '../components/onboarding/plan/ui/PlanSoFar';
import { AMBER_TEXT, DANGER_TEXT } from '../components/onboarding/plan/ui/Alert';
import { MonthGrid } from '../components/onboarding/plan/ui/MonthGrid';
import { PlanCalendar } from '../components/onboarding/plan/ui/PlanCalendar';
import { amountBoxHeight, amountFontSize, symbolFontSize } from '../components/onboarding/plan/ui/amountFit';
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
/** WCAG contrast ratio of two #rrggbb colours. */
const contrast = (a: string, b: string): number => {
    const lum = (hex: string) => {
        const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
            .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

/** A #rrggbb or rgba(r,g,b,a) colour as the #rrggbb it shows once painted over an opaque #rrggbb background. */
const paintedOver = (color: string, background: string): string => {
    const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(color);
    if (!m) return color;
    const alpha = Number(m[4]);
    const mixed = [1, 3, 5].map((i, k) => Math.round(Number(m[k + 1]) * alpha + parseInt(background.slice(i, i + 2), 16) * (1 - alpha)));
    return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

beforeEach(() => { jest.clearAllMocks(); });

/* -------------------------------------------------------------------- Welcome */

describe('Welcome', () => {
    const welcome = (over: Partial<React.ComponentProps<typeof VNextWelcome>> = {}) => render(
        <VNextWelcome localeLabel="EN · £" onOpenLocale={jest.fn()} onStart={jest.fn()} onLogIn={jest.fn()} currencySymbol="£" currencyCode="GBP" language="en" {...over} />,
    );

    it('shows a labelled example number, never an unlabelled picture', () => {
        const ui = welcome();
        expect(ui.getByText('An example')).toBeTruthy();
        // The app says the week (owner, 25 Oct): the example is a week of the £33.28 day, with the day as the quiet line.
        expect(ui.getByTestId('vnext-welcome-example').props.accessibilityLabel).toBe(`${money(232.96)} a week`);
        expect(ui.getByText(`About ${money(33.28)} a day`)).toBeTruthy();
        expect(ui.queryByTestId('vnext-welcome-shape')).toBeNull();
    });

    it('says the daily average once, under the example number; the lead does not repeat it', () => {
        const ui = welcome();
        expect(ui.getAllByText(/a day/)).toHaveLength(1);
        expect(ui.queryByText(/payday/)).toBeNull();
        expect(ui.getByText('A simple plan for your pay, loan or allowance.')).toBeTruthy();
        expect(ui.queryByText(/A simple plan until/)).toBeNull();
    });

    it('draws a whole-unit example, with no pence, for a currency that has none', () => {
        const ui = welcome({ currencyCode: 'JPY', currencySymbol: '¥' });
        expect(ui.getByTestId('vnext-welcome-example').props.accessibilityLabel).toBe(`${formatMoney(23100, '¥', 'en')} a week`);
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
        // The caption, the number and the daily line are all inside the one card.
        expect(within(card).getByText('An example')).toBeTruthy();
        expect(within(card).getByTestId('vnext-welcome-example')).toBeTruthy();
        expect(within(card).getByText(/a day$/)).toBeTruthy();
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

    describe('on a wide screen (an unfolded foldable or an iPad)', () => {
        const onWindow = (width: number, fontScale = 1) => jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 1133, scale: 2, fontScale });
        afterEach(() => jest.restoreAllMocks());

        it('puts the card beside the words, with the one button under the words', () => {
            onWindow(744);
            const ui = welcome();
            const row = ui.getByTestId('vnext-welcome-wide');
            expect(flat(row.props.style).flexDirection).toBe('row');
            expect(within(row).getByTestId('vnext-welcome-card')).toBeTruthy();
            expect(within(row).getByText('Know what you can spend.')).toBeTruthy();
            expect(within(row).getAllByRole('button', { name: 'Build my plan' })).toHaveLength(1);
        });

        it('keeps the stacked phone layout on a phone, and at large text sizes on a wide screen', () => {
            onWindow(430);
            expect(welcome().queryByTestId('vnext-welcome-wide')).toBeNull();
            jest.restoreAllMocks();
            onWindow(744, 2);
            expect(welcome().queryByTestId('vnext-welcome-wide')).toBeNull();
        });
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

    /** Run `body` with the window at `width` and the system text size at `fontScale`, then put the window back. */
    const onPhone = (width: number, fontScale: number, body: () => void) => {
        const window = jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 2, fontScale });
        try { body(); } finally { window.mockRestore(); }
    };
    const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 82 } } });
    const sizeOf = (ui: ReturnType<typeof money_>) => flat(ui.getByTestId('vnext-balance').props.style).fontSize as number;
    /** What the device reports once laid out: the row is the window less the body's 24pt sides; the chip is about 72pt. */
    const measured = (ui: ReturnType<typeof money_>, windowWidth: number) => {
        fireEvent(ui.getByTestId('vnext-balance-field'), 'layout', layout(windowWidth - 48));
        fireEvent(ui.getByLabelText('Change currency: GBP'), 'layout', layout(72));
    };

    it('keeps the whole of "1,340.50" on one line at 375pt: the amount steps down from 56 to 40 instead of scrolling its first digit away', () => {
        onPhone(375, 1, () => {
            const ui = money_({ balanceText: '1340.50' });
            measured(ui, 375);
            expect(ui.getByTestId('vnext-balance').props.value).toBe('1,340.50');
            expect(sizeOf(ui)).toBe(40);
            expect(sizeOf(ui)).toBeLessThan(56);
            // The symbol follows (it is never bigger than the digits beside it past 40pt).
            expect(flat(within(ui.getByTestId('vnext-balance-field')).getByText('£').props.style).fontSize).toBe(40);
        });
    });

    it('sizes the first frame from the window, before the row and the chip have been measured', () => {
        onPhone(375, 1, () => {
            expect(sizeOf(money_({ balanceText: '1340.50' }))).toBe(40);
            expect(sizeOf(money_({ balanceText: '250' }))).toBe(56);
            expect(sizeOf(money_({ balanceText: '' }))).toBe(56);
        });
    });

    it('steps down as digits are added and back up as they are removed, at 375pt', () => {
        onPhone(375, 1, () => {
            const ui = money_({ balanceText: '' });
            measured(ui, 375);
            const sizes: number[] = [];
            for (const typed of ['1', '12', '123', '1234', '12345', '123456', '1234567', '12345678', '123456789', '1234567890']) {
                ui.rerender(
                    <VNextMoney currencySymbol="£" currencyCode="GBP" language="en" balanceText={typed} reserveText="" onChangeBalance={jest.fn()} onChangeReserve={jest.fn()}
                        onOpenLocale={jest.fn()} onOpenAddUp={jest.fn()} onBack={jest.fn()} onNext={jest.fn()} />,
                );
                sizes.push(sizeOf(ui));
            }
            // 1, 2, 3, "1,234", "12,345", "123,456", "1,234,567" ...: the grouping counts, so it is sized for what it will read.
            expect(sizes).toEqual([56, 56, 56, 56, 56, 48, 34, 34, 28, 27]);
            for (let i = 1; i < sizes.length; i += 1) expect(sizes[i]).toBeLessThanOrEqual(sizes[i - 1]);
        });
    });

    it('does not change size when the field takes or loses focus (sized from the grouped text, the longer form)', () => {
        onPhone(375, 1, () => {
            const ui = money_({ balanceText: '1340.50' });
            measured(ui, 375);
            const resting = sizeOf(ui);
            fireEvent(ui.getByTestId('vnext-balance'), 'focus');
            expect(ui.getByTestId('vnext-balance').props.value).toBe('1340.50');
            expect(sizeOf(ui)).toBe(resting);
            fireEvent(ui.getByTestId('vnext-balance'), 'blur');
            expect(sizeOf(ui)).toBe(resting);
        });
    });

    it('keeps one row height whichever size the number needs: the input never gets shorter than the 56pt line, and has no lineHeight', () => {
        onPhone(375, 1, () => {
            const small = money_({ balanceText: '1234567890' });
            const big = money_({ balanceText: '5' });
            for (const ui of [small, big]) measured(ui, 375);
            expect(sizeOf(small)).toBeLessThan(sizeOf(big));
            for (const ui of [small, big]) {
                const style = flat(ui.getByTestId('vnext-balance').props.style);
                expect(style.minHeight).toBe(amountBoxHeight(1));
                expect(style.lineHeight).toBeUndefined();
                expect(style.alignSelf).toBe('stretch');
                // The row holds the 2px underline and a 6pt gap under that line, whatever the size.
                expect(flat(ui.getByTestId('vnext-balance-field').props.style)).toMatchObject({ minHeight: 80, paddingBottom: 6, borderBottomWidth: 2 });
            }
        });
    });

    it('changes only the font size: no scale, shadow or dim on the row or the input at any step (the iOS keyboard-drop class)', () => {
        onPhone(375, 1, () => {
            const ui = money_({ balanceText: '1234567890' });
            measured(ui, 375);
            fireEvent(ui.getByTestId('vnext-balance'), 'focus');
            for (const testID of ['vnext-balance-field', 'vnext-balance']) {
                const style = flat(ui.getByTestId(testID).props.style);
                expect(style.transform).toBeUndefined();
                expect(style.opacity).toBeUndefined();
                expect(Object.keys(style).filter((key) => /^shadow|^elevation/.test(key))).toEqual([]);
            }
        });
    });

    it('counts the minus when overdrawn, and sizes it and the symbol together', () => {
        onPhone(375, 1, () => {
            const ui = money_({ balanceText: '-1234567' });
            measured(ui, 375);
            // Overdrawn has one more gap and one more glyph in the row than the same digits do not.
            expect(sizeOf(ui)).toBe(amountFontSize(375 - 48 - 72 - 30, '1,234,567', '−£'));
            expect(sizeOf(ui)).toBeLessThan(amountFontSize(375 - 48 - 72 - 20, '1,234,567', '£'));
            const row = within(ui.getByTestId('vnext-balance-field'));
            expect(flat(row.getByText('−').props.style).fontSize).toBe(symbolFontSize(sizeOf(ui)));
            expect(flat(row.getByText('£').props.style).fontSize).toBe(symbolFontSize(sizeOf(ui)));
        });
    });

    it('is roomier on a wider phone and capped at the frame on a tablet', () => {
        const at = (width: number) => {
            let size = 0;
            onPhone(width, 1, () => { const ui = money_({ balanceText: '12345.67' }); measured(ui, Math.min(width, 520)); size = sizeOf(ui); });
            return size;
        };
        expect(at(375)).toBeLessThan(at(430));
        expect(at(820)).toBe(at(520));
    });

    it('leaves a small-text phone at 56 for a short number, and shrinks for a big text size', () => {
        onPhone(375, 1, () => { const ui = money_({ balanceText: '1340.50' }); measured(ui, 375); expect(sizeOf(ui)).toBe(40); });
        onPhone(375, 1.6, () => {
            const ui = money_({ balanceText: '1340.50' });
            measured(ui, 375);
            // The symbol and the digits both grow with the text size (up to 1.6), so the same number needs a smaller step.
            expect(sizeOf(ui)).toBeLessThan(28);
            expect(ui.getByTestId('vnext-balance').props.maxFontSizeMultiplier).toBe(1.6);
            expect(flat(ui.getByTestId('vnext-balance').props.style).minHeight).toBe(amountBoxHeight(1.6));
        });
    });

    it('leaves the reserve field alone: its own 18pt style, never sized from the balance', () => {
        onPhone(375, 1, () => {
            const ui = money_({ balanceText: '1234567890', reserveText: '250' });
            expect(flat(ui.getByTestId('vnext-reserve').props.style).fontSize).toBe(18);
        });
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

    it('centres one hero: a neutral eyebrow, the week as the split number, the two-tone daily line and the bar', () => {
        const ui = reveal([rent()]);
        const eyebrow = ui.getByText('You can spend');
        expect(flat(eyebrow.props.style)).toMatchObject({ fontSize: 15, fontWeight: '500', color: textToken.secondary });
        // £300 over 10 days is £30 a day, £210 a week (owner, 25 Oct: the app says the week).
        expect(ui.getByTestId('vnext-hero-amount').props.accessibilityLabel).toBe(`${money(210)} a week`);
        expect(JSON.stringify(ui.toJSON())).toContain(JSON.stringify(`About ${money(30)} a day`));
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

    describe('the bar legend', () => {
        const legendOf = (ui: ReturnType<typeof render>) => within(ui.getByTestId('vnext-reveal-shape'));
        // The legend is hidden from screen readers on purpose (the bar reads it as one image), so look past that.
        const hidden = { includeHiddenElements: true } as const;

        it('"Nothing due": no "Bills £0" legend row and no zero-width Bills segment; the note says it instead', () => {
            const ui = reveal([], { billsAnswer: 'none' });
            expect(ui.getByText('You said nothing is due')).toBeTruthy();
            expect(legendOf(ui).queryByText(/^Bills /, hidden)).toBeNull();
            expect(ui.queryByText(/^Bills /, hidden)).toBeNull();
            expect(ui.queryByTestId('plan-shape-bills')).toBeNull();
            // The rest of the bar is intact: what is left to spend is still the green segment and its row.
            expect(ui.getByTestId('plan-shape-left')).toBeTruthy();
            expect(legendOf(ui).getByText(`Left to spend ${money(500)}`, hidden)).toBeTruthy();
            // The bar is one image whose spoken label reads the legend: no "Bills" in it either.
            expect(ui.getByTestId('vnext-reveal-shape').props.accessibilityLabel).toBe(`Left to spend ${money(500)}`);
        });

        it('"Nothing due" with money kept outside the plan: Kept and Left to spend, still no Bills', () => {
            const ui = reveal([], { billsAnswer: 'none', reserveText: '100' });
            expect(legendOf(ui).getByText(`Kept outside ${money(100)}`, hidden)).toBeTruthy();
            expect(legendOf(ui).getByText(`Left to spend ${money(400)}`, hidden)).toBeTruthy();
            expect(legendOf(ui).queryByText(/^Bills /, hidden)).toBeNull();
            expect(ui.queryByTestId('plan-shape-bills')).toBeNull();
            expect(ui.getByTestId('plan-shape-kept')).toBeTruthy();
        });

        it('a plan with bills still draws the amber segment and the "Bills" row', () => {
            const ui = reveal([rent()]);
            expect(ui.getByTestId('plan-shape-bills')).toBeTruthy();
            expect(legendOf(ui).getByText(`Bills ${money(200)}`, hidden)).toBeTruthy();
            expect(ui.getByTestId('vnext-reveal-shape').props.accessibilityLabel).toBe(`Bills ${money(200)}. Left to spend ${money(300)}`);
        });

        it('bills not asked yet ("later"): no Bills row either, and it never says "Left to spend"', () => {
            const ui = reveal([], { billsAnswer: 'later', reserveText: '100' });
            expect(legendOf(ui).queryByText(/^Bills /, hidden)).toBeNull();
            expect(ui.queryByTestId('plan-shape-bills')).toBeNull();
            expect(legendOf(ui).queryByText(/^Left to spend/, hidden)).toBeNull();
        });
    });

    it('never says the daily amount twice: one hero amount (the week), the daily average once, no day count', () => {
        const ui = reveal([rent()]);
        const json = JSON.stringify(ui.toJSON());
        expect(json.match(/About/g)).toHaveLength(1);
        expect(json).not.toMatch(/10 days/);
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
        expect(plan.getByText(/^About /).props.maxFontSizeMultiplier).toBe(1.6);
    });
});

describe('Save summary', () => {
    const onWindow = (height: number, fontScale = 1) => jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width: 402, height, scale: 3, fontScale });

    it('on a roomy phone, lays the plan out as three tiles: a day, days to go, when money comes in', () => {
        const window = onWindow(874);
        try {
            const outcome = vnextOutcome(draftOf([], { billsAnswer: 'none', endDate: addDaysIso(TODAY, 28) }), TODAY);
            const ui = render(<VNextSaveSummary outcome={outcome} endDate="2026-11-06" today={TODAY} language="en" currencySymbol="£" />);
            const tiles = ui.getByTestId('vnext-save-tiles');
            expect(within(tiles).getByText('a day')).toBeTruthy();
            expect(within(tiles).getByText('28')).toBeTruthy();
            expect(within(tiles).getByText('days to go')).toBeTruthy();
            expect(within(tiles).getByText('6 Nov')).toBeTruthy();
            expect(within(tiles).getByText('money in')).toBeTruthy();
            expect(ui.queryByTestId('vnext-save-daily')).toBeNull();
        } finally { window.mockRestore(); }
    });

    it.each([['a short screen', 667, 1], ['large text', 874, 1.5]])('keeps the one line on %s', (_name, height, fontScale) => {
        const window = onWindow(height, fontScale);
        try {
            const outcome = vnextOutcome(draftOf([], { billsAnswer: 'none', endDate: addDaysIso(TODAY, 28) }), TODAY);
            const ui = render(<VNextSaveSummary outcome={outcome} endDate="2026-11-06" today={TODAY} language="en" currencySymbol="£" />);
            expect(ui.queryByTestId('vnext-save-tiles')).toBeNull();
            expect(ui.getByTestId('vnext-save-daily')).toBeTruthy();
        } finally { window.mockRestore(); }
    });

    it('draws the week the same way as the plan (big pounds, small pence), with the daily average under it', () => {
        const outcome = vnextOutcome(draftOf([], { billsAnswer: 'none', endDate: addDaysIso(TODAY, 28) }), TODAY);
        const ui = render(<VNextSaveSummary outcome={outcome} endDate={addDaysIso(TODAY, 28)} today={TODAY} language="en" currencySymbol="£" />);
        const label = ui.getByTestId('vnext-save-summary').findByProps({ accessible: true }).props.accessibilityLabel as string;
        // £500 over 28 days: £125 a week, about £17.85 a day.
        expect(label).toContain(money(125));
        expect(label).toMatch(/a week$/);
        expect(ui.getByTestId('vnext-save-daily').props.children).toMatch(/^About .* a day · until /);
    });

    it('writes the date short, "6 Nov", as the Date and Bills screens do, so the unit stays beside the figure', () => {
        const outcome = vnextOutcome(draftOf([], { billsAnswer: 'none', endDate: addDaysIso(TODAY, 28) }), TODAY);
        const ui = render(<VNextSaveSummary outcome={outcome} endDate="2026-11-06" today={TODAY} language="en" currencySymbol="£" />);
        expect(ui.getByTestId('vnext-save-daily').props.children).toMatch(/until 6 Nov$/);
        expect(ui.queryByText(/November/)).toBeNull();
    });

    it('uses the same short date in every state that names one (short by, left until, nothing left)', () => {
        const units = (bills: PlanBill[], over: Partial<ReturnType<typeof emptyDraft>> = {}) => {
            const outcome = vnextOutcome(draftOf(bills, over), TODAY);
            const ui = render(<VNextSaveSummary outcome={outcome} endDate="2026-12-04" today={TODAY} language="en" currencySymbol="£" />);
            return { kind: outcome.kind, text: JSON.stringify(ui.toJSON()) };
        };
        const short = units([rent({ amount: 5000 })]);
        expect(short.kind).toBe('shortfall');
        expect(short.text).toContain('short by 4 Dec');
        const thin = units([rent({ amount: 499.9 })], { balanceText: '500', endDate: addDaysIso(TODAY, 28) });
        expect(thin.kind).toBe('thin');
        expect(thin.text).toContain('left until 4 Dec');
        const none = units([rent({ amount: 500 })], { balanceText: '500', endDate: addDaysIso(TODAY, 28) });
        expect(none.kind).toBe('zero');
        expect(none.text).toContain('Nothing left after the bills included · until 4 Dec');
        for (const { text } of [short, thin, none]) expect(text).not.toMatch(/December|Dec\./);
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

    it('on a wide screen, keeps the summary card beside the sign-in choices; a phone keeps one column', () => {
        const window = jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width: 744, height: 1133, scale: 2, fontScale: 1 });
        const wide = render(<SavePlanScreen {...props()} />);
        const split = wide.getByTestId('save-wide-split');
        expect(within(split).getByTestId('save-summary-card')).toBeTruthy();
        expect(within(split).getByText('Continue with Google')).toBeTruthy();
        window.mockReturnValue({ width: 402, height: 874, scale: 3, fontScale: 1 });
        expect(render(<SavePlanScreen {...props()} />).queryByTestId('save-wide-split')).toBeNull();
        window.mockRestore();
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

    it('provider mode: the perk sits 16pt under the title and the providers follow it, with no hole in between', () => {
        const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
        const content = flat(ui.UNSAFE_getByType(ScrollView).props.contentContainerStyle);
        const perk = flat(ui.getByTestId('save-signup-access').props.style);
        // The perk is never what takes the free space (no marginTop: 'auto'); it sits content gap 12 + 4 under the title.
        expect(perk.marginTop).toBe(4);
        expect((content.gap as number) + (perk.marginTop as number)).toBe(16);
        // Nothing is pinned low: a free-space gap between the title and the ways in read as a broken,
        // empty page on a tall phone, and pinning the legal line low put it below the fold once the
        // "How did you hear" chips arrived.
        const pinned = ui.UNSAFE_getAllByType(View).filter((node) => (flat(node.props.style) ?? {}).marginTop === 'auto');
        expect(pinned).toHaveLength(0);
        // Order down the page: title, perk, providers, legal line.
        const json = texts(ui);
        expect(json.indexOf('Keep your plan.')).toBeLessThan(json.indexOf('New accounts get 14 days'));
        expect(json.indexOf('New accounts get 14 days')).toBeLessThan(json.indexOf('Continue with Google'));
        expect(json.indexOf('Continue with Google')).toBeLessThan(json.indexOf('By continuing'));
    });

    it('provider mode: the legal line sits in the providers group, before the source chips and code link', () => {
        for (const signupAccessDays of [14, null]) {
            const ui = render(<SavePlanScreen {...props({ signupAccessDays })} />);
            // Same stack as the buttons, so it is read with them.
            const email = ui.getByRole('button', { name: 'Continue with email' });
            const group = ui.UNSAFE_getAllByType(View).find((node) => (
                (flat(node.props.style) ?? {}).gap === 12
                && within(node).queryByText(/By continuing you confirm/) !== null
                && within(node).queryByRole('button', { name: 'Continue with email' }) !== null
                && within(node).queryByTestId('save-source') === null
            ));
            expect(group).toBeTruthy();
            expect(email).toBeTruthy();
            const json = texts(ui);
            expect(json.indexOf('Continue with email')).toBeLessThan(json.indexOf('By continuing'));
            expect(json.indexOf('By continuing')).toBeLessThan(json.indexOf('Have a code?'));
            // "Have a code?" sits above the chips, so it is never the half-visible line under the footer.
            expect(json.indexOf('Have a code?')).toBeLessThan(json.indexOf('How did you hear about Stash?'));
            ui.unmount();
        }
    });

    it('names the plan and shows "Not saved yet" as a badge on the summary card', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        const card = ui.getByTestId('save-summary-card');
        expect(within(card).getByText('Your plan')).toBeTruthy();
        expect(within(ui.getByTestId('save-unsaved-pill')).getByText('Not saved yet')).toBeTruthy();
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

    /**
     * The vNext Save stack from the REAL rendered styles, top of the scroll content to the bottom of the legal line.
     * Text is assumed (the native text engine is not here): the title is one line, the perk promise is two lines, and
     * the legal line (12/16) is `legalLines` lines. `summaryText` is the amount block: 50 when the unit stays beside
     * the figure, 70 when it drops under it (the tallest it gets in English). Apple's 52pt is added by hand: the
     * native button is mocked out here.
     */
    const saveStack = (ui: ReturnType<typeof render>, { summaryText = 50, legalLines }: { summaryText?: number; legalLines: number }) => {
        const content = flat(ui.UNSAFE_getByType(ScrollView).props.contentContainerStyle);
        const card = flat(ui.getByTestId('save-summary-card').props.style);
        const perk = flat(ui.getByTestId('save-signup-access').props.style);
        const google = flat(ui.getByLabelText('Continue with Google').props.style);
        const email = flat(ui.getByRole('button', { name: 'Continue with email' }).props.style);
        const link = flat(ui.getByLabelText('Have a code?').props.style);
        const legal = flat(ui.getByText(/By continuing you confirm/).props.style);
        const quiet = ui.queryByText('After that, everything you added stays yours to see and export.') !== null;
        const gap = content.gap as number;
        const summary = 2 * (card.borderWidth as number) + 2 * (card.paddingVertical as number) + 18 + (card.gap as number) + summaryText;
        const perkBox = 2 * (perk.borderWidth as number) + 2 * (perk.paddingVertical as number) + 2 * 22 + (quiet ? 4 + 2 * 20 : 0);
        const providers = 52 + spacing.social + (google.height as number) + 12 + (email.minHeight as number);
        const perkGap = gap + (perk.marginTop as number);
        const emailBottom = (content.paddingTop as number) + summary + gap + 36 + perkGap + perkBox + gap + providers;
        // The legal line is in the providers' 12pt stack, directly under the email button.
        const legalBottom = emailBottom + 12 + legalLines * (legal.lineHeight as number);
        return { content, gap, perkGap, summary, perkBox, providers, emailBottom, legalBottom, quiet, link, legal };
    };
    /** Scroll viewport = window − status inset − 44 header − footer (12 top + 44 "Log in" + max(bottom inset, 34)). */
    const viewportOf = (height: number, top: number, bottom: number) => height - Math.max(top, 20) - 44 - (12 + 44 + Math.max(bottom, FOOTER_BOTTOM));
    const onWindow = (width: number, height: number) => jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width, height, scale: 2, fontScale: 1 });
    const QUIET_PERK = 'After that, everything you added stays yours to see and export.';

    it('iPhone SE (375 x 667, default text size): the sign-in choices AND the legal line are above the fold with the perk showing', () => {
        const window = onWindow(375, 667);
        try {
            const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
            // The legal line is three lines at 375pt (about 107 characters at 12pt in a 311pt column).
            const stack = saveStack(ui, { legalLines: 3 });
            const viewport = viewportOf(667, 20, 0);
            expect(viewport).toBe(513);
            // Compact: the perk keeps its promise and drops the quiet second line.
            expect(ui.getByText('New accounts get 14 days of Stash Pro, free. No card needed.')).toBeTruthy();
            expect(ui.queryByText(QUIET_PERK)).toBeNull();
            expect(stack.quiet).toBe(false);
            // Tighter gaps: 8 between blocks, the perk 12 under the title, 66pt of panel, 92pt of summary.
            expect(stack.gap).toBe(8);
            expect(stack.perkGap).toBe(12);
            expect(stack.perkBox).toBe(66);
            expect(stack.summary).toBe(92);
            // The summary's head (name + "Not saved yet" badge) is still one 18pt line here: no pill padding, no gap.
            expect(flat(ui.getByTestId('save-unsaved-pill').props.style).paddingVertical).toBe(0);
            expect(stack.providers).toBe(180);
            expect(stack.emailBottom).toBe(4 + 92 + 8 + 36 + 12 + 66 + 8 + 180);
            // Apple, Google and email end at 406; the legal line, right under them, ends at 466 of 513.
            expect(stack.emailBottom).toBe(406);
            expect(stack.legalBottom).toBe(466);
            // 8pt of slack for rounding in text measurement: a loosened gap or padding must fail here.
            expect(stack.legalBottom + 8).toBeLessThanOrEqual(viewport);
            expect(stack.content.paddingBottom).toBe(8);
        } finally { window.mockRestore(); }
    });

    it('iPhone SE, worst case (the summary unit drops under a long figure): the legal line is still above the fold', () => {
        const window = onWindow(375, 667);
        try {
            const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
            const stack = saveStack(ui, { summaryText: 70, legalLines: 3 });
            const viewport = viewportOf(667, 20, 0);
            expect(stack.emailBottom).toBe(426);
            expect(stack.legalBottom).toBe(486);
            expect(stack.legalBottom).toBeLessThanOrEqual(viewport);
        } finally { window.mockRestore(); }
    });

    it('iPhone SE: "Have a code?" is 32pt of layout but still a 44pt touch target', () => {
        const window = onWindow(375, 667);
        try {
            const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
            const link = ui.getByLabelText('Have a code?');
            const slop = link.props.hitSlop as { top: number; bottom: number };
            expect(flat(link.props.style).minHeight).toBe(32);
            expect(slop).toEqual(SAVE_CODE_LINK_SLOP);
            expect((flat(link.props.style).minHeight as number) + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
            // The slop stays inside the 8pt gaps either side, so it never overlaps the email button or the legal line.
            expect(slop.top).toBeLessThan(8);
            expect(slop.bottom).toBeLessThan(8);
            fireEvent.press(link);
            expect(ui.getByPlaceholderText('Friend or creator code')).toBeTruthy();
        } finally { window.mockRestore(); }
    });

    it('iPhone 17 (402 x 874): the roomy layout stays, with the perk\'s quiet second line, and the legal line is well above the fold', () => {
        const window = onWindow(402, 874);
        try {
            const ui = render(<SavePlanScreen {...props({ signupAccessDays: 14 })} />);
            // Three lines is the conservative assumption; at 402pt it is probably two.
            const stack = saveStack(ui, { legalLines: 3 });
            const viewport = viewportOf(874, 62, 34);
            expect(viewport).toBe(678);
            expect(ui.getByText(QUIET_PERK)).toBeTruthy();
            expect(stack.quiet).toBe(true);
            expect(stack.gap).toBe(12);
            expect(stack.perkGap).toBe(16);
            expect(stack.perkBox).toBe(114);
            expect(stack.summary).toBe(96);
            expect(stack.emailBottom).toBe(470);
            expect(stack.legalBottom).toBe(530);
            expect(stack.content.paddingBottom).toBe(16);
            expect(flat(ui.getByLabelText('Have a code?').props.style).minHeight).toBe(44);
            expect(ui.getByLabelText('Have a code?').props.hitSlop).toBeUndefined();
            // The worst-case summary (+20) still leaves the legal line well above the fold.
            expect(stack.legalBottom + 20).toBeLessThanOrEqual(viewport);
        } finally { window.mockRestore(); }
    });

    it('goes compact under SAVE_COMPACT_HEIGHT (700) and not at it, and only for the vNext layout', () => {
        expect(SAVE_COMPACT_HEIGHT).toBe(700);
        const quietShown = (height: number, over: Partial<SavePlanScreenProps> = {}) => {
            const window = onWindow(390, height);
            try { return render(<SavePlanScreen {...props({ signupAccessDays: 14, ...over })} />).queryByText(QUIET_PERK) !== null; }
            finally { window.mockRestore(); }
        };
        expect(quietShown(SAVE_COMPACT_HEIGHT - 1)).toBe(false);
        expect(quietShown(SAVE_COMPACT_HEIGHT)).toBe(true);
        expect(quietShown(844)).toBe(true);
        // The other flows keep the layout they were approved with, whatever the screen.
        const window = onWindow(375, 667);
        try {
            const ui = render(<SavePlanScreen {...props({ vnext: false, title: undefined, summary: undefined })} />);
            expect(flat(ui.UNSAFE_getByType(ScrollView).props.contentContainerStyle).paddingBottom).toBe(16);
            expect(flat(ui.getByTestId('save-summary-card').props.style).paddingVertical).toBe(14);
        } finally { window.mockRestore(); }
    });

    it('lists Apple/Google, then email, then the legal line, then a quiet code link', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        const json = texts(ui);
        const order = ['Continue with Google', 'Continue with email', 'By continuing you confirm', 'Have a code?'].map((s) => json.indexOf(s));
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

    it('caps row names and "Add" at 1.5x so "Subscriptions" never breaks mid-word at the largest text size', () => {
        expect(ROW_NAME_MAX_SCALE).toBe(1.5);
        const ui = screen(bills());
        // The un-added kinds are "<name> / Add" rows.
        for (const word of ['Subscriptions', 'Bills', 'Other payment']) {
            expect(ui.getByText(word).props.maxFontSizeMultiplier).toBe(ROW_NAME_MAX_SCALE);
        }
        for (const add of ui.getAllByText('Add')) expect(add.props.maxFontSizeMultiplier).toBe(ROW_NAME_MAX_SCALE);
        // An added bill's name gets the same cap.
        expect(ui.getByText('Rent').props.maxFontSizeMultiplier).toBe(ROW_NAME_MAX_SCALE);
    });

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
        // text.weekday, not the hairline: the empty ring has to be seen on the card (3:1 is the floor for a control's edge).
        expect(ring).toMatchObject({ width: 22, height: 22, borderRadius: 11, borderColor: textToken.weekday });
        expect(ring.borderColor).not.toBe(border.hairline);
        expect(textToken.weekday).toBe('#66748c');
        expect(contrast(textToken.weekday, surface.flowCard)).toBeGreaterThanOrEqual(3);
        expect(contrast(textToken.weekday, surface.flowCard)).toBeCloseTo(3.42, 1);
        expect(ring.backgroundColor).toBeUndefined();
        expect(within(off.getByTestId('vnext-nothing-due-check')).UNSAFE_queryAllByType(Check)).toHaveLength(0);
        fireEvent.press(row);
        expect(onNothingDue).toHaveBeenCalledTimes(1);

        const on = screen([], { billsAnswer: 'none', outcome: vnextOutcome(draftOf([], { billsAnswer: 'none' }), TODAY) });
        expect(on.getByTestId('vnext-nothing-due').props.accessibilityState).toMatchObject({ checked: true });
        const filled = flat(on.getByTestId('vnext-nothing-due-check').props.style);
        // The filled state is unchanged: green ring and fill.
        expect(filled).toMatchObject({ width: 22, height: 22, borderRadius: 11, backgroundColor: accent.base, borderColor: accent.base });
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

    it('due-date sheet: today is a 1.5pt green ring when it is not the chosen day, and nothing else is ringed', () => {
        const ui = grid();
        const today = flat(ui.getByTestId(`plan-day-disc-${TODAY_ISO}`).props.style);
        expect(today).toMatchObject({ borderWidth: 1.5, borderColor: accent.deep, borderRadius: 20 });
        expect(today.backgroundColor).toBeUndefined();
        for (const iso of ['2026-10-16', PICKED, '2026-10-14']) {
            expect(flat(ui.getByTestId(`plan-day-disc-${iso}`).props.style).borderColor).not.toBe(accent.deep);
        }
        // Every disc reserves the same ring width, so the ring never nudges a number off-centre.
        expect(flat(ui.getByTestId('plan-day-disc-2026-10-16').props.style).borderWidth).toBe(1.5);
        // When today IS the chosen day it is the green circle, with no ring on top.
        const chosenToday = flat(grid({ selected: TODAY_ISO }).getByTestId(`plan-day-disc-${TODAY_ISO}`).props.style);
        expect(chosenToday).toMatchObject({ backgroundColor: accent.base });
        expect(chosenToday.borderColor).not.toBe(accent.deep);
    });

    // R9: the ring was border.accent (a 16% green wash, about 1.3:1), so on screen today was effectively unmarked.
    it('today\'s ring is seen: at least 3:1 against the date sheet and against the payday calendar\'s card, on both calendars', () => {
        const dueDateRing = flat(grid().getByTestId(`plan-day-disc-${TODAY_ISO}`).props.style).borderColor as string;
        const paydayRing = flat(render(<PlanCalendar today={TODAY} selected={END} maxDays={60} language="en" onPick={jest.fn()} />).getByTestId('plan-today-ring').props.style).borderColor as string;
        for (const [ring, canvas] of [[dueDateRing, surface.panel], [paydayRing, surface.flowCard]] as const) {
            expect(contrast(paintedOver(ring, canvas), canvas)).toBeGreaterThanOrEqual(3);
        }
        // The two calendars draw the same ring, and it is no longer the near-invisible wash.
        expect(dueDateRing).toBe(paydayRing);
        expect(contrast(paintedOver(border.accent, surface.flowCard), surface.flowCard)).toBeLessThan(2);
        expect(contrast(accent.deep, surface.flowCard)).toBeGreaterThan(4.5);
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

    it('payday calendar: today has a 1.5pt ring (accent.deep) when it is not the chosen day, and stays disabled', () => {
        const onPick = jest.fn();
        const ui = render(<PlanCalendar today={TODAY} selected={END} maxDays={60} language="en" onPick={onPick} />);
        const ring = ui.getByTestId('plan-today-ring');
        expect(flat(ring.props.style)).toMatchObject({ borderWidth: 1.5, borderColor: accent.deep, borderRadius: 22 });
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

    // Every Arabic day name starts with "ال", so the first letter of each was "ا": seven identical bars.
    it('payday calendar: weekday initials are the locale\'s own narrow names, distinct in Arabic', () => {
        // The row is hidden from screen readers (each day button says its whole date), so query it as such.
        const HIDDEN = { includeHiddenElements: true };
        const en = render(<PlanCalendar today={TODAY} selected={END} maxDays={60} language="en" onPick={jest.fn()} />);
        expect(en.getAllByText('M', HIDDEN)).toHaveLength(1);
        expect(en.getAllByText('T', HIDDEN)).toHaveLength(2);
        expect(en.getAllByText('S', HIDDEN)).toHaveLength(2);
        const ar = render(<PlanCalendar today={TODAY} selected={END} maxDays={60} language="ar" onPick={jest.fn()} />);
        const initials = ['ن', 'ث', 'ر', 'خ', 'ج', 'س', 'ح'];
        for (const initial of initials) expect(ar.getAllByText(initial, HIDDEN)).toHaveLength(1);
        expect(ar.queryByText('ا', HIDDEN)).toBeNull();
    });
});

/* ------------------------------------------------- wide screens (foldable, iPad) */

describe('Wide screens: the plan beside each step', () => {
    const onWindow = (width: number, fontScale = 1) => jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 1133, scale: 2, fontScale });
    afterEach(() => jest.restoreAllMocks());
    const soFar = (over: Partial<ReturnType<typeof emptyDraft>> = {}, bills: PlanBill[] = []) => {
        const draft = draftOf(bills, over);
        return render(<PlanSoFar outcome={vnextOutcome(draft, TODAY)} endDate={draft.endDate} dateAnswered={draft.dateAnswered === true} today={TODAY} language="en" currencySymbol="£" />);
    };
    const moneyStep = (aside: React.ReactNode) => (
        <WideAsideContext.Provider value={aside}>
            <VNextMoney currencySymbol="£" currencyCode="GBP" language="en" balanceText="" reserveText="" onChangeBalance={jest.fn()} onChangeReserve={jest.fn()}
                onOpenLocale={jest.fn()} onOpenAddUp={jest.fn()} onBack={jest.fn()} onNext={jest.fn()} />
        </WideAsideContext.Provider>
    );

    it('puts the flow\'s card beside the step, with the step\'s one button in the step column', () => {
        onWindow(744);
        const ui = render(moneyStep(<View testID="side-card" />));
        const split = ui.getByTestId('vnext-wide-split');
        expect(flat(split.props.style).flexDirection).toBe('row');
        expect(within(split).getByTestId('side-card')).toBeTruthy();
        expect(within(split).getAllByRole('button', { name: 'Choose my date' })).toHaveLength(1);
    });

    it('keeps one column on a phone, and at large text sizes on a wide screen', () => {
        onWindow(402);
        expect(render(moneyStep(<View testID="side-card" />)).queryByTestId('side-card')).toBeNull();
        jest.restoreAllMocks();
        onWindow(744, 2);
        expect(render(moneyStep(<View testID="side-card" />)).queryByTestId('side-card')).toBeNull();
    });

    it('says "Still to come" for every answer not given yet, never a zero', () => {
        const ui = soFar({ balanceText: '', dateAnswered: false, billsAnswer: null });
        expect(ui.getAllByText('Still to come')).toHaveLength(4);
        expect(ui.queryByText(money0())).toBeNull();
    });

    it('fills in as the steps are answered: balance, date, bills in amber, then what is left', () => {
        const ui = soFar({}, [rent()]);
        expect(ui.getByText(formatMoney(500, '£', 'en'))).toBeTruthy();
        expect(ui.getByText(formatMoney(200, '£', 'en'))).toBeTruthy();
        expect(flat(ui.getByText(formatMoney(200, '£', 'en')).props.style).color).toBe(AMBER_TEXT);
        expect(ui.getByText(formatMoney(300, '£', 'en'))).toBeTruthy();
        expect(ui.queryByText('Still to come')).toBeNull();
    });

    it('says "Nothing due" when the person said so, and still works out what is left', () => {
        const ui = soFar({ billsAnswer: 'none' });
        expect(ui.getByText('Nothing due')).toBeTruthy();
        // Available now and Left to spend are the same £500.
        expect(ui.getAllByText(formatMoney(500, '£', 'en'))).toHaveLength(2);
    });

    it('on Your plan, moves the number into the card beside the bar and the one button', () => {
        onWindow(744);
        const ui = render(
            <VNextReveal outcome={vnextOutcome(draftOf([rent()]), TODAY)} today={TODAY} endDate={END} language="en" currencySymbol="£"
                play={false} onSave={jest.fn()} onEditMoney={jest.fn()} onEditDate={jest.fn()} onEditBills={jest.fn()} onHow={jest.fn()} onBack={jest.fn()} />,
        );
        const split = ui.getByTestId('vnext-wide-split');
        expect(within(split).getByTestId('vnext-hero-amount')).toBeTruthy();
        expect(within(split).getByTestId('vnext-reveal-shape')).toBeTruthy();
        expect(within(split).getAllByRole('button', { name: 'Save my plan' })).toHaveLength(1);
    });
});

const money0 = () => formatMoney(0, '£', 'en');

describe('How it\'s worked out (vNext sheet)', () => {
    const open = (bills: PlanBill[] = [rent()]) => {
        const handlers = { onClose: jest.fn(), onEditMoney: jest.fn(), onEditDate: jest.fn(), onEditBills: jest.fn() };
        const outcome = vnextOutcome(draftOf(bills), TODAY);
        const ui = render(<VNextHowSheet visible outcome={outcome} endDate={END} language="en" currencySymbol="£" {...handlers} />);
        return { ui, handlers };
    };

    it('edits from the sum itself: balance, bills and date rows are buttons; no separate Edit buttons', () => {
        const { ui, handlers } = open();
        fireEvent.press(ui.getByLabelText(/^Edit balance: Available now/));
        fireEvent.press(ui.getByLabelText(/^Edit bills: Bills before/));
        fireEvent.press(ui.getByLabelText(/^Edit date: ÷ \d+ days/));
        expect(handlers.onEditMoney).toHaveBeenCalledTimes(1);
        expect(handlers.onEditBills).toHaveBeenCalledTimes(1);
        expect(handlers.onEditDate).toHaveBeenCalledTimes(1);
        expect(ui.queryByText('Edit balance')).toBeNull();
        expect(ui.queryByText('Edit date')).toBeNull();
        expect(ui.queryByText('Edit bills')).toBeNull();
    });

    it('with no number yet, still offers every edit (balance, bills, date) as a row', () => {
        const handlers = { onClose: jest.fn(), onEditMoney: jest.fn(), onEditDate: jest.fn(), onEditBills: jest.fn() };
        const outcome = vnextOutcome(draftOf([rent()], { balanceText: '' }), TODAY);
        expect(outcome.kind).toBe('missing');
        const ui = render(<VNextHowSheet visible outcome={outcome} endDate={END} language="en" currencySymbol="£" {...handlers} />);
        fireEvent.press(ui.getByLabelText('Edit balance'));
        fireEvent.press(ui.getByLabelText('Edit bills'));
        fireEvent.press(ui.getByLabelText('Edit date'));
        expect(handlers.onEditMoney).toHaveBeenCalledTimes(1);
        expect(handlers.onEditBills).toHaveBeenCalledTimes(1);
        expect(handlers.onEditDate).toHaveBeenCalledTimes(1);
    });

    it('says the rules in three short notes and closes with one "Got it"', () => {
        const { ui, handlers } = open();
        expect(ui.getByText(/^Spending days run from today/)).toBeTruthy();
        expect(ui.getByText(/^The daily amount is rounded down.*A bill without a date/)).toBeTruthy();
        expect(ui.getByText(/^Nothing moves in your bank.*isn’t a guarantee\.$/)).toBeTruthy();
        expect(ui.queryByText(/come out of the money you have now/)).toBeNull();
        fireEvent.press(ui.getByRole('button', { name: 'Got it' }));
        expect(handlers.onClose).toHaveBeenCalled();
    });
});
