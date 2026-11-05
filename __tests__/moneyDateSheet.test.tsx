/**
 * "When does your next money come in?": nothing preselected (we never invent a date),
 * the chips, a local YYYY-MM-DD saved with update().eq('id') (never an upsert), past dates
 * rejected with one named fix, the selection kept through a failed save, offline.
 */
// A zone far ahead of UTC: a local midnight is the PREVIOUS day in UTC, so a toISOString slip would show.
process.env.TZ = 'Pacific/Auckland';

import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { MoneyDateSheet } from '../components/moneyStretch/MoneyDateSheet';

const mockEq = jest.fn();
const mockUpdate = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: { from: jest.fn(() => ({ update: (...a: unknown[]) => mockUpdate(...a) })) },
}));
const mockNotifyProfileChanged = jest.fn();
jest.mock('../lib/profileEvents', () => ({ notifyProfileChanged: () => mockNotifyProfileChanged() }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()), selectionAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));
jest.mock('react-native-safe-area-context', () => ({
    ...jest.requireActual('react-native-safe-area-context'),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockNetwork = { isOnline: true };
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => mockNetwork }));
// The native wheel is not renderable here: a stand-in whose button "spins" to the date in `mockPickTo`.
let mockPickTo = new Date(2026, 10, 25);
jest.mock('@react-native-community/datetimepicker', () => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: ({ onChange }: { onChange: (e: unknown, d?: Date) => void }) => (
            <Pressable testID="mock-picker" onPress={() => onChange({}, mockPickTo)}><Text>wheel</Text></Pressable>
        ),
    };
});

// Thursday 5 November 2026, local.
const NOW = new Date(2026, 10, 5, 12, 0);

function setup(over: Partial<React.ComponentProps<typeof MoneyDateSheet>> = {}) {
    const onClose = jest.fn();
    const onSaved = jest.fn();
    const ui = render(<MoneyDateSheet visible onClose={onClose} onSaved={onSaved} userId="u1" now={NOW} {...over} />);
    return { ui, onClose, onSaved };
}

beforeEach(() => {
    jest.useFakeTimers();
    mockEq.mockReset().mockResolvedValue({ error: null });
    mockUpdate.mockReset().mockImplementation(() => ({ eq: mockEq }));
    mockNotifyProfileChanged.mockReset();
    mockNetwork.isOnline = true;
    mockPickTo = new Date(2026, 10, 25);
});
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

describe('MoneyDateSheet', () => {
    it('asks the one question, offers four chips and one primary button', () => {
        const { ui } = setup();
        expect(ui.getByText('When does your next money come in?')).toBeTruthy();
        for (const label of ['1 week', '2 weeks', 'End of month', 'Pick a date']) expect(ui.getByText(label)).toBeTruthy();
        expect(ui.getByText('Save date')).toBeTruthy();
        expect(ui.getByText("I'm not sure")).toBeTruthy();
        // Nothing is chosen for them.
        for (const c of ['one_week', 'two_weeks', 'end_of_month', 'custom']) {
            expect(ui.getByTestId(`money-date-chip-${c}`).props.accessibilityState.selected).toBe(false);
        }
    });

    it('Save with nothing chosen names the one thing to fix and writes nothing', async () => {
        const { ui, onSaved } = setup();
        fireEvent.press(ui.getByTestId('money-date-save'));
        expect(ui.getByText('Choose a date first.')).toBeTruthy();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(onSaved).not.toHaveBeenCalled();
    });

    it('saves a local date via update().eq("id"), tells Home to refetch, and closes', async () => {
        const { ui, onSaved, onClose } = setup();
        fireEvent.press(ui.getByTestId('money-date-chip-two_weeks'));
        fireEvent.press(ui.getByTestId('money-date-save'));
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        // 5 Nov + 14 days, as the LOCAL calendar day: Auckland midnight is the 18th in UTC, so a toISOString slip would write that.
        expect(mockUpdate).toHaveBeenCalledWith({ next_payday: '2026-11-19' });
        expect(mockEq).toHaveBeenCalledWith('id', 'u1');
        expect(onSaved).toHaveBeenCalledWith('2026-11-19');
        expect(mockNotifyProfileChanged).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('end of month and a picked date resolve to the right local day', async () => {
        const a = setup();
        fireEvent.press(a.ui.getByTestId('money-date-chip-end_of_month'));
        fireEvent.press(a.ui.getByTestId('money-date-save'));
        await waitFor(() => expect(a.onSaved).toHaveBeenCalledWith('2026-11-30'));
        a.ui.unmount();

        const b = setup();
        fireEvent.press(b.ui.getByTestId('money-date-chip-custom'));
        fireEvent.press(b.ui.getByTestId('mock-picker'));
        fireEvent.press(b.ui.getByTestId('money-date-save'));
        await waitFor(() => expect(b.onSaved).toHaveBeenCalledWith('2026-11-25'));
    });

    it('rejects today and past dates with one named fix, and writes nothing', async () => {
        for (const past of [new Date(2026, 10, 3), new Date(2026, 10, 5)]) {
            mockPickTo = past;
            const { ui, onSaved } = setup();
            fireEvent.press(ui.getByTestId('money-date-chip-custom'));
            fireEvent.press(ui.getByTestId('mock-picker'));
            fireEvent.press(ui.getByTestId('money-date-save'));
            expect(ui.getByText('Choose a day after today.')).toBeTruthy();
            expect(mockUpdate).not.toHaveBeenCalled();
            expect(onSaved).not.toHaveBeenCalled();
            ui.unmount();
        }
    });

    it('allows a date up to a year out and no further, with one named fix', async () => {
        mockPickTo = new Date(2027, 10, 5); // exactly 365 days
        const ok = setup();
        fireEvent.press(ok.ui.getByTestId('money-date-chip-custom'));
        fireEvent.press(ok.ui.getByTestId('mock-picker'));
        fireEvent.press(ok.ui.getByTestId('money-date-save'));
        await waitFor(() => expect(ok.onSaved).toHaveBeenCalledWith('2027-11-05'));
        ok.ui.unmount();
        mockUpdate.mockClear();

        mockPickTo = new Date(2027, 10, 6); // 366 days
        const far = setup();
        fireEvent.press(far.ui.getByTestId('money-date-chip-custom'));
        fireEvent.press(far.ui.getByTestId('mock-picker'));
        fireEvent.press(far.ui.getByTestId('money-date-save'));
        expect(far.ui.getByText('Choose a date within a year.')).toBeTruthy();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(far.onSaved).not.toHaveBeenCalled();
    });

    it('tells the native wheel the same maximum', () => {
        const sheet = fs.readFileSync(path.join(__dirname, '..', 'components/moneyStretch/MoneyDateSheet.tsx'), 'utf8');
        expect(sheet).toContain('maximumDate={addDays(today, MAX_MONEY_DATE_DAYS)}');
    });

    it('keeps the selection when the save fails and offers one retry that then works', async () => {
        mockEq.mockResolvedValueOnce({ error: { message: 'boom' } });
        const { ui, onSaved, onClose } = setup();
        fireEvent.press(ui.getByTestId('money-date-chip-one_week'));
        fireEvent.press(ui.getByTestId('money-date-save'));
        await waitFor(() => expect(ui.getByTestId('money-date-error')).toBeTruthy());
        expect(ui.getByText('Couldn’t save the date. Your choice is still here.')).toBeTruthy();
        expect(ui.getByTestId('money-date-chip-one_week').props.accessibilityState.selected).toBe(true);
        expect(ui.getByText('Try again')).toBeTruthy();
        expect(onSaved).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.press(ui.getByTestId('money-date-save'));
        await waitFor(() => expect(onSaved).toHaveBeenCalledWith('2026-11-12'));
        expect(mockEq).toHaveBeenCalledTimes(2);
    });

    it('offline: Save is disabled with a one-line reason', () => {
        mockNetwork.isOnline = false;
        const { ui } = setup();
        expect(ui.getByText('You’re offline. Connect to the internet to save.')).toBeTruthy();
        fireEvent.press(ui.getByTestId('money-date-chip-one_week'));
        fireEvent.press(ui.getByTestId('money-date-save'));
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('"I\'m not sure" closes and does nothing', () => {
        const { ui, onClose, onSaved } = setup();
        fireEvent.press(ui.getByTestId('money-date-not-sure'));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onSaved).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('a double tap on Save writes once', async () => {
        const { ui, onSaved } = setup();
        fireEvent.press(ui.getByTestId('money-date-chip-one_week'));
        fireEvent.press(ui.getByTestId('money-date-save'));
        fireEvent.press(ui.getByTestId('money-date-save'));
        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        expect(mockEq).toHaveBeenCalledTimes(1);
    });

    it('renders nothing while not visible', () => {
        const { ui } = setup({ visible: false });
        expect(ui.toJSON()).toBeNull();
    });

    it('is wired from Home for stretch users without a date, and is not behind the offer flag', () => {
        const home = fs.readFileSync(path.join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
        expect(home).toContain('onChooseStretchDate={handleChooseStretchDate}');
        expect(home).toMatch(/moneyDateOpen \? <MoneyDateSheet/);
        const sheet = fs.readFileSync(path.join(__dirname, '..', 'components/moneyStretch/MoneyDateSheet.tsx'), 'utf8');
        expect(sheet).not.toContain('isMoneyStretchOfferEnabled');
        expect(sheet).not.toMatch(/\.upsert\(/);
    });
});
