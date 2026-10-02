import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { PlanHomeRow, PlanHomeDateSheet } from '../components/plan/PlanHomeRow';
import type { UsePlanWeek } from '../hooks/usePlanWeek';
import { StyleSheet } from 'react-native';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { HOME_ACTIVATION_TRANSLATIONS } from '../constants/i18n/homeActivationStrings';
import { addDaysIso, todayIso } from '../lib/plan/planMath';
const mockLanguage = { isRtl: false, language: 'en' };
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => mockLanguage }));

const mockPush = jest.fn();
const mockDateSheet = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../components/onboarding/plan/sheets/DateSheet', () => ({ DateSheet: (p: unknown) => { mockDateSheet(p); return null; } }));
const plan = (over: Partial<UsePlanWeek> = {}): UsePlanWeek => ({
    status: 'ready', daily: 20, weekly: 140, kind: 'estimate', shortBy: 0, beforeBills: false, shortfallCause: null,
    endDate: '2026-09-30', periodLabel: '4 weeks', nextPayment: null,
    supportLine: { template: '', vars: {} }, ticks: [], currencySymbol: '£',
    checkedInToday: false, checkInDaysThisWeek: 0, refresh: jest.fn(), setEndDate: jest.fn(async () => {}), ...over,
});
function HomePlanControls({ plan, onDateSaved }: { plan: UsePlanWeek; onDateSaved?: () => void }) {
    const [visible, setVisible] = React.useState(false);
    return <><PlanHomeRow plan={plan} onSetDate={() => setVisible(true)} />
        <PlanHomeDateSheet plan={plan} visible={visible} onClose={() => setVisible(false)} onDateSaved={onDateSaved} /></>;
}
const sheet = () => mockDateSheet.mock.calls.at(-1)![0];
beforeEach(() => { mockPush.mockClear(); mockDateSheet.mockClear(); });

test('ready plans have one quiet money-plan row, with no deleted card actions', () => {
    const ui = render(<HomePlanControls plan={plan()} />);
    fireEvent.press(ui.getByRole('button', { name: 'Improve your plan' }));
    expect(mockPush).toHaveBeenCalledWith('/money-plan');
    expect(ui.queryByText('Update balance')).toBeNull();
    expect(ui.queryByText('Add a spend')).toBeNull();
    expect(ui.queryByText('Next payment')).toBeNull();
});

test.each(['none', 'loading', 'error'] as const)('%s adds no row', status => {
    expect(render(<HomePlanControls plan={plan({ status })} />).queryByTestId('plan-home-row')).toBeNull();
});

test('expired plans replace Improve with one date row and save through the existing DateSheet', async () => {
    const setEndDate = jest.fn(async () => {});
    const onSaved = jest.fn();
    const ui = render(<HomePlanControls plan={plan({ status: 'expired', setEndDate })} onDateSaved={onSaved} />);
    expect(ui.queryByText('Improve your plan')).toBeNull();
    fireEvent.press(ui.getByTestId('plan-home-row'));
    expect(sheet().visible).toBe(true);
    const date = addDaysIso(todayIso(), 28);
    await act(async () => { sheet().onSave(date); });
    expect(setEndDate).toHaveBeenCalledWith(date);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(sheet().visible).toBe(false);
});

test('a failed date save keeps the selected-date sheet open with a visible retry error', async () => {
    const setEndDate = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const ui = render(<HomePlanControls plan={plan({ status: 'expired', setEndDate })} />);
    fireEvent.press(ui.getByTestId('plan-home-row'));
    const date = addDaysIso(todayIso(), 28);
    await act(async () => { sheet().onSave(date); });
    expect(sheet()).toMatchObject({ visible: true, saving: false, error: 'Could not save the new date. Please try again.' });
    await act(async () => { sheet().onSave(date); });
    expect(sheet().visible).toBe(false);
});

test('same-frame Save taps make one write and the sheet waits for it before closing', async () => {
    let finish: () => void = () => {};
    const setEndDate = jest.fn(() => new Promise<void>(r => { finish = r; }));
    const ui = render(<HomePlanControls plan={plan({ status: 'expired', setEndDate })} />);
    fireEvent.press(ui.getByTestId('plan-home-row'));
    act(() => { const p = sheet(); p.onSave(addDaysIso(todayIso(), 28)); p.onSave(addDaysIso(todayIso(), 28)); p.onClose(); });
    expect(setEndDate).toHaveBeenCalledTimes(1);
    expect(sheet()).toMatchObject({ saving: true, visible: true });
    await act(async () => { finish(); });
    await waitFor(() => expect(sheet().visible).toBe(false));
});

describe('a plan refresh that moves off "expired" while the date sheet is open', () => {
    const sheetFor = (p: UsePlanWeek, onClose: () => void, visible = true) =>
        <PlanHomeDateSheet plan={p} visible={visible} onClose={onClose} />;

    it.each(['ready', 'error'] as const)('closes the sheet through onClose when the status becomes %s, exactly once', status => {
        const onClose = jest.fn();
        const ui = render(sheetFor(plan({ status: 'expired' }), onClose));
        expect(sheet().visible).toBe(true);
        expect(onClose).not.toHaveBeenCalled();
        ui.rerender(sheetFor(plan({ status }), onClose));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(sheet().visible).toBe(false);
        // Later renders (even with a fresh inline onClose) do not fire it again.
        const later = jest.fn();
        ui.rerender(sheetFor(plan({ status, daily: 21 }), later));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(later).not.toHaveBeenCalled();
    });

    it.each(['ready', 'error', 'none', 'loading', 'expired'] as const)('a sheet that is not open never calls onClose (%s)', status => {
        const onClose = jest.fn();
        const ui = render(sheetFor(plan({ status }), onClose, false));
        ui.rerender(sheetFor(plan({ status: status === 'ready' ? 'error' : 'ready' }), onClose, false));
        expect(onClose).not.toHaveBeenCalled();
        expect(sheet().visible).toBe(false);
    });

    it('still expired: the sheet stays open and nothing closes it', () => {
        const onClose = jest.fn();
        const ui = render(sheetFor(plan({ status: 'expired' }), onClose));
        ui.rerender(sheetFor(plan({ status: 'expired', endDate: '2026-09-29' }), onClose));
        expect(onClose).not.toHaveBeenCalled();
        expect(sheet().visible).toBe(true);
    });

    it('the owner\'s open flag is released, so Home is not left blocked, and a later expiry does not reopen it', () => {
        const ui = render(<HomePlanControls plan={plan({ status: 'expired' })} />);
        fireEvent.press(ui.getByTestId('plan-home-row'));
        expect(sheet().visible).toBe(true);
        ui.rerender(<HomePlanControls plan={plan({ status: 'ready' })} />);
        expect(sheet().visible).toBe(false);
        ui.rerender(<HomePlanControls plan={plan({ status: 'expired' })} />);
        expect(sheet().visible).toBe(false);
    });

    it('a successful save that itself moves the plan to ready still reports the save once and closes the sheet', async () => {
        const onSaved = jest.fn();
        let ui: ReturnType<typeof render>;
        const setEndDate = jest.fn(async () => {
            ui.rerender(<HomePlanControls plan={plan({ status: 'ready' })} onDateSaved={onSaved} />);
        });
        ui = render(<HomePlanControls plan={plan({ status: 'expired', setEndDate })} onDateSaved={onSaved} />);
        fireEvent.press(ui.getByTestId('plan-home-row'));
        await act(async () => { sheet().onSave(addDaysIso(todayIso(), 28)); });
        expect(setEndDate).toHaveBeenCalledTimes(1);
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(sheet().visible).toBe(false);
    });
});

const beforeBillsLabel = 'Before rent and bills — add upcoming payments to complete your plan.';
test.each(['en', 'ar'] as const)('before-bills ready plans qualify the circle with an untruncated, accessible money-plan row (%s)', language => {
    mockLanguage.language = language;
    mockLanguage.isRtl = language === 'ar';
    setActiveTranslationLanguage(language);
    try {
        // The flag, not the support template, decides which qualification to show.
        const ui = render(<HomePlanControls plan={plan({ beforeBills: true })} />);
        const label = language === 'en' ? beforeBillsLabel : HOME_ACTIVATION_TRANSLATIONS.ar![beforeBillsLabel];
        const row = ui.getByRole('button', { name: label });
        const text = ui.getByText(label);
        expect(row.props.accessibilityLabel).toBe(label);
        expect(StyleSheet.flatten(row.props.style)).toMatchObject({ minHeight: 44, flexDirection: language === 'ar' ? 'row-reverse' : 'row' });
        expect(StyleSheet.flatten(text.props.style)).toMatchObject({ flex: 1 });
        expect(text.props.numberOfLines).toBeUndefined();
        expect(text.props.allowFontScaling).not.toBe(false);
        expect(ui.queryByText('Improve your plan')).toBeNull();
        fireEvent.press(row);
        expect(mockPush).toHaveBeenCalledWith('/money-plan');
    } finally {
        mockLanguage.language = 'en'; mockLanguage.isRtl = false;
        setActiveTranslationLanguage('en');
    }
});

test('a ready plan without skipped bills keeps Improve and does not render its other support line', () => {
    const supportLine = { template: 'You said nothing needs paying before {date}.', vars: { '{date}': '30 September' } };
    const ui = render(<HomePlanControls plan={plan({ beforeBills: false, supportLine })} />);
    expect(ui.getByRole('button', { name: 'Improve your plan' })).toBeTruthy();
    expect(ui.queryByText(/nothing needs paying/)).toBeNull();
    expect(ui.queryByText(beforeBillsLabel)).toBeNull();
});

test('expiry takes priority over the before-bills flag and still opens the date sheet', () => {
    const ui = render(<HomePlanControls plan={plan({ status: 'expired', beforeBills: true })} />);
    expect(ui.getByRole('button', { name: /Your plan ended.*Set a new date/ })).toBeTruthy();
    expect(ui.queryByText(beforeBillsLabel)).toBeNull();
    fireEvent.press(ui.getByTestId('plan-home-row'));
    expect(sheet().visible).toBe(true);
    expect(mockPush).not.toHaveBeenCalled();
});
