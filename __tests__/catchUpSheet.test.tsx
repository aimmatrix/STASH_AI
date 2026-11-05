// components/CatchUpSheet.tsx (logging habit plan, sections 2 and 3). Pins the states the sheet
// must render: default (one filled "Scan a screenshot" + quiet text actions), spending already
// logged (All spending added, never a zero claim), offline (Type a spend leads, Nothing today still
// works and says it is saved on the phone), completed with Undo / Add more, a failed write, and the
// flag-off guarantee that it renders nothing at all.

process.env.TZ = 'Europe/London';

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { CatchUpSheet, completionTitle, type CatchUpSheetProps } from '../components/CatchUpSheet';
import { localDayKey } from '../lib/firstDaysGate';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockFlag = { on: true };
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => mockFlag.on) }));
const mockRecordCheckIn = jest.fn();
const mockUndoCheckIn = jest.fn();
jest.mock('../lib/checkIns', () => ({
    recordCheckIn: (...a: unknown[]) => mockRecordCheckIn(...a),
    undoCheckIn: (...a: unknown[]) => mockUndoCheckIn(...a),
}));
const mockCancelReminder = jest.fn(async () => undefined);
jest.mock('../lib/loggingReminder', () => ({ cancelTodaysLoggingReminder: (...a: unknown[]) => mockCancelReminder(...(a as [])) }));
const mockAnalytics = {
    catchUpShown: jest.fn(),
    catchUpMethodSelected: jest.fn(),
    catchUpCompleted: jest.fn(),
    catchUpUndone: jest.fn(),
};
jest.mock('../lib/analytics', () => ({
    Analytics: {
        catchUpShown: (...a: unknown[]) => mockAnalytics.catchUpShown(...a),
        catchUpMethodSelected: (...a: unknown[]) => mockAnalytics.catchUpMethodSelected(...a),
        catchUpCompleted: (...a: unknown[]) => mockAnalytics.catchUpCompleted(...a),
        catchUpUndone: (...a: unknown[]) => mockAnalytics.catchUpUndone(...a),
    },
}));

const TODAY = localDayKey(new Date());

function fact(over: Partial<Record<string, unknown>> = {}) {
    return {
        opId: 'op-1',
        userId: 'u1',
        kind: 'no_spend',
        creditDay: TODAY,
        targetDay: TODAY,
        timeZone: 'Europe/London',
        capturedAt: new Date().toISOString(),
        undoneAt: null,
        syncState: 'synced',
        ...over,
    };
}

function setup(over: Partial<CatchUpSheetProps> = {}) {
    const props: CatchUpSheetProps = {
        visible: true,
        userId: 'u1',
        day: TODAY,
        entry: 'home_row',
        hasSpending: false,
        isOnline: true,
        onClose: jest.fn(),
        onScan: jest.fn(),
        onTypeSpend: jest.fn(),
        onUpdateBalance: jest.fn(),
        ...over,
    };
    return { props, ...render(<CatchUpSheet {...props} />) };
}

beforeEach(() => {
    mockFlag.on = true;
    jest.clearAllMocks();
    mockRecordCheckIn.mockImplementation(async (input: { kind: string; targetDay?: string | null; opId?: string }) =>
        fact({ kind: input.kind, targetDay: input.kind === 'no_spend' ? input.targetDay : null }));
    mockUndoCheckIn.mockImplementation(async () => fact({ undoneAt: new Date().toISOString() }));
});

describe('CatchUpSheet: default state', () => {
    it('asks "Anything to add from today?" with the date visible and ONE filled button', () => {
        const { getByTestId, queryByTestId, getByText } = setup();
        expect(getByText('Anything to add from today?')).toBeTruthy();
        expect(getByTestId('catch-up-date').props.children).toEqual(expect.stringMatching(/\w/));
        expect(getByTestId('catch-up-scan')).toBeTruthy();
        // The quiet actions: Type a spend, Nothing today (+ scope) and Update balance.
        expect(getByTestId('catch-up-type')).toBeTruthy();
        expect(getByTestId('catch-up-nothing')).toBeTruthy();
        expect(getByTestId('catch-up-scope').props.children).toBe("No spending today in Stash's tracked accounts and cash");
        expect(getByTestId('catch-up-balance')).toBeTruthy();
        expect(queryByTestId('catch-up-all-added')).toBeNull();
        expect(queryByTestId('catch-up-offline-note')).toBeNull();
    });

    it('never labels a button exactly Done', () => {
        const { toJSON } = setup();
        expect(JSON.stringify(toJSON())).not.toMatch(/"accessibilityLabel":"Done"/);
    });

    it('reports the opening with the entry, enums only', () => {
        setup({ entry: 'reminder' });
        expect(mockAnalytics.catchUpShown).toHaveBeenCalledWith({ entry: 'reminder' });
    });

    it('scan closes the sheet, then hands over to the existing scanner', () => {
        const { getByTestId, props } = setup();
        fireEvent.press(getByTestId('catch-up-scan'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(props.onScan).toHaveBeenCalledTimes(1);
        expect(mockAnalytics.catchUpMethodSelected).toHaveBeenCalledWith({ method: 'scan' });
    });

    it('Type a spend and Update balance close the sheet and open the existing flows', () => {
        const { getByTestId, props } = setup();
        fireEvent.press(getByTestId('catch-up-type'));
        expect(props.onTypeSpend).toHaveBeenCalledTimes(1);
        fireEvent.press(getByTestId('catch-up-balance'));
        expect(props.onUpdateBalance).toHaveBeenCalledTimes(1);
        expect(props.onClose).toHaveBeenCalledTimes(2);
        expect(mockAnalytics.catchUpMethodSelected).toHaveBeenCalledWith({ method: 'type' });
        expect(mockAnalytics.catchUpMethodSelected).toHaveBeenCalledWith({ method: 'balance' });
    });

    it('a late reminder names its own day and Nothing that day, never relabelling today', () => {
        const { getByText, getByTestId } = setup({ day: '2026-11-02', entry: 'reminder' });
        expect(getByTestId('catch-up-title').props.children).toMatch(/^Anything to add from .*2.*November.*\?$/);
        expect(getByText('Nothing that day')).toBeTruthy();
    });
});

describe('CatchUpSheet: Nothing today', () => {
    it('records a no_spend for exactly this date, then says so factually with Undo and Add more', async () => {
        const { getByTestId, queryByTestId } = setup();
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        expect(mockRecordCheckIn).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', kind: 'no_spend', targetDay: TODAY }));
        expect(getByTestId('catch-up-done-title').props.children).toBe('No spending today, noted');
        expect(getByTestId('catch-up-undo')).toBeTruthy();
        expect(getByTestId('catch-up-add-more')).toBeTruthy();
        expect(queryByTestId('catch-up-sync-note')).toBeNull();
        expect(mockAnalytics.catchUpCompleted).toHaveBeenCalledWith({ kind: 'no_spend', sync: 'synced' });
        // Today's reminder has nothing left to ask.
        expect(mockCancelReminder).toHaveBeenCalledWith('u1');
    });

    it('Undo takes it back and returns to the default state', async () => {
        const { getByTestId, queryByTestId } = setup();
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        await act(async () => { fireEvent.press(getByTestId('catch-up-undo')); });
        expect(mockUndoCheckIn).toHaveBeenCalledWith('u1', 'op-1');
        expect(mockAnalytics.catchUpUndone).toHaveBeenCalledWith({ kind: 'no_spend' });
        expect(queryByTestId('catch-up-done-title')).toBeNull();
        expect(getByTestId('catch-up-scan')).toBeTruthy();
    });

    it('Add more goes back to the default state without undoing anything', async () => {
        const { getByTestId } = setup();
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        fireEvent.press(getByTestId('catch-up-add-more'));
        expect(getByTestId('catch-up-scan')).toBeTruthy();
        expect(mockUndoCheckIn).not.toHaveBeenCalled();
    });

    it('a failed write is an inline error, not a success, and the offer stays', async () => {
        mockRecordCheckIn.mockRejectedValueOnce(new Error('boom'));
        const { getByTestId, queryByTestId } = setup();
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        expect(getByTestId('catch-up-error')).toBeTruthy();
        expect(queryByTestId('catch-up-done-title')).toBeNull();
        expect(mockAnalytics.catchUpCompleted).not.toHaveBeenCalled();
        expect(getByTestId('catch-up-nothing')).toBeTruthy();
    });

    it('tapping Nothing today when it is already recorded shows that fact and writes no second one', async () => {
        const declared = { kind: 'no_spend' as const, opId: 'op-existing', sync: 'local' as const };
        const { getByTestId } = setup({ declared });
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        expect(mockRecordCheckIn).not.toHaveBeenCalled();
        expect(getByTestId('catch-up-done-title').props.children).toBe('No spending today, noted');
        // Undo takes back the one real declaration, so a single Undo clears the day.
        await act(async () => { fireEvent.press(getByTestId('catch-up-undo')); });
        expect(mockUndoCheckIn).toHaveBeenCalledWith('u1', 'op-existing');
    });

    it('an earlier up_to_date does not stand in for Nothing today', async () => {
        const declared = { kind: 'up_to_date' as const, opId: 'op-existing', sync: 'synced' as const };
        const { getByTestId } = setup({ declared });
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        expect(mockRecordCheckIn).toHaveBeenCalledWith(expect.objectContaining({ kind: 'no_spend' }));
    });

    it('the open sheet has a visible Close control that closes it', () => {
        const { getByTestId, props } = setup();
        fireEvent.press(getByTestId('catch-up-close-x'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('waits (disabled) until Home has loaded today\'s spending, rather than guess', () => {
        const { getByTestId } = setup({ spendingKnown: false });
        expect(getByTestId('catch-up-nothing').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    });

    it('an analytics failure never blocks the save', async () => {
        mockAnalytics.catchUpCompleted.mockImplementationOnce(() => { throw new Error('posthog down'); });
        const { getByTestId } = setup();
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        expect(getByTestId('catch-up-done-title')).toBeTruthy();
    });
});

describe('CatchUpSheet: spending already logged', () => {
    it('offers All spending added, not Nothing today, and records up_to_date', async () => {
        const { getByTestId, queryByTestId } = setup({ hasSpending: true });
        expect(queryByTestId('catch-up-nothing')).toBeNull();
        expect(queryByTestId('catch-up-scope')).toBeNull();
        await act(async () => { fireEvent.press(getByTestId('catch-up-all-added')); });
        expect(mockRecordCheckIn).toHaveBeenCalledWith(expect.objectContaining({ kind: 'up_to_date', targetDay: null }));
        expect(getByTestId('catch-up-done-title').props.children).toBe('All spending added, noted');
        expect(mockAnalytics.catchUpCompleted).toHaveBeenCalledWith({ kind: 'up_to_date', sync: 'synced' });
    });
});

describe('CatchUpSheet: offline', () => {
    it('Type a spend leads, scanning says it needs internet, and Nothing today still works locally', async () => {
        mockRecordCheckIn.mockImplementationOnce(async (input: { kind: string; targetDay?: string | null }) =>
            fact({ kind: input.kind, targetDay: input.targetDay, syncState: 'local' }));
        const { getByTestId, queryByTestId, getAllByTestId } = setup({ isOnline: false });
        expect(queryByTestId('catch-up-scan')).toBeNull();
        expect(getAllByTestId('catch-up-type')).toHaveLength(1);
        expect(getByTestId('catch-up-offline-note').props.children).toBe('Scanning needs internet.');
        await act(async () => { fireEvent.press(getByTestId('catch-up-nothing')); });
        expect(getByTestId('catch-up-done-title').props.children).toBe('No spending today, noted');
        expect(getByTestId('catch-up-sync-note').props.children).toBe('Saved on this phone, will sync');
        expect(mockAnalytics.catchUpCompleted).toHaveBeenCalledWith({ kind: 'no_spend', sync: 'local' });
    });
});

describe('CatchUpSheet: completed on open', () => {
    it('a late reminder after the catch-up was done reads what was done, factually', () => {
        const { getByTestId, queryByTestId } = setup({
            entry: 'reminder',
            initialCompletion: { kind: 'expense_saved', count: 3, sync: 'synced' },
        });
        expect(getByTestId('catch-up-done-title').props.children).toBe('3 expenses saved');
        // Undo for a saved expense is the toast's job, not this sheet's.
        expect(queryByTestId('catch-up-undo')).toBeNull();
        expect(getByTestId('catch-up-add-more')).toBeTruthy();
        expect(getByTestId('catch-up-close')).toBeTruthy();
    });

    it('completionTitle is factual for every kind', () => {
        expect(completionTitle({ kind: 'expense_saved', count: 1, sync: 'synced' }, true)).toBe('1 expense saved');
        expect(completionTitle({ kind: 'expense_saved', count: 3, sync: 'synced' }, true)).toBe('3 expenses saved');
        expect(completionTitle({ kind: 'scan_reviewed', sync: 'synced' }, true)).toBe('Screenshot reviewed');
        expect(completionTitle({ kind: 'import_reviewed', sync: 'synced' }, true)).toBe('Statement reviewed');
        expect(completionTitle({ kind: 'no_spend', sync: 'synced' }, false)).toBe('No spending that day, noted');
    });
});

describe('CatchUpSheet: flag and visibility', () => {
    it('flag off renders nothing at all and reports nothing', () => {
        mockFlag.on = false;
        const { toJSON } = setup();
        expect(toJSON()).toBeNull();
        expect(mockAnalytics.catchUpShown).not.toHaveBeenCalled();
        expect(mockRecordCheckIn).not.toHaveBeenCalled();
    });

    it('not visible renders nothing', () => {
        const { toJSON } = setup({ visible: false });
        expect(toJSON()).toBeNull();
    });
});
