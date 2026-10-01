/**
 * Saving an income mode with no paydays ('none' = no regular income, 'irregular')
 * cancels the scheduled payday push and the hourly hours reminder, so the account
 * is not told "Payday! Your £X has landed" for a payday it no longer has. A
 * salary keeps its alert: for a real paycheck the bank credit IS landing that day.
 *
 * hooks/useIncomeMode.ts setIncomeSources -> lib/notificationService.ts
 * cancelPaydayNotification (ID.PAYDAY) + cancelHourlyHoursNotification (ID.HOURLY_HOURS).
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

type Session = { user: { id: string } } | null;

const mockAuth: { session: Session } = { session: { user: { id: 'owner' } } };
const mockSave: { error: unknown } = { error: null };
const mockCancelPayday = jest.fn();
const mockCancelHourly = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: jest.fn(async () => ({ data: { session: mockAuth.session } })),
            onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
        },
        from: jest.fn(() => {
            const builder: any = {
                select: jest.fn(() => builder),
                update: jest.fn(() => ({ eq: jest.fn(() => Promise.resolve({ error: mockSave.error })) })),
                eq: jest.fn(() => builder),
                single: jest.fn(() => Promise.resolve({ data: { income_mode: 'salary', income_sources: ['job'] }, error: null })),
            };
            return builder;
        }),
    },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { copyModeActive: jest.fn(), incomeModeChanged: jest.fn() },
    setIncomeModeProperty: jest.fn(),
}));
jest.mock('../lib/notificationService', () => ({
    cancelPaydayNotification: (...args: unknown[]) => mockCancelPayday(...args),
    cancelHourlyHoursNotification: (...args: unknown[]) => mockCancelHourly(...args),
}));

import { IncomeModeProvider, useIncomeMode, type IncomeSource } from '../hooks/useIncomeMode';

let ctx: ReturnType<typeof useIncomeMode>;
const Probe = () => {
    ctx = useIncomeMode();
    return <Text testID="mode">{ctx.incomeMode}</Text>;
};

async function mountSignedIn() {
    const ui = render(
        <IncomeModeProvider>
            <Probe />
        </IncomeModeProvider>,
    );
    await waitFor(() => expect(ui.getByTestId('mode').props.children).toBe('salary'));
    return ui;
}

const save = async (sources: IncomeSource[]) => {
    let saved = false;
    await act(async () => { saved = await ctx.setIncomeSources(sources, 'profile'); });
    return saved;
};
/** The cancels are fire-and-forget promises: let them settle. */
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });

beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.session = { user: { id: 'owner' } };
    mockSave.error = null;
    mockCancelPayday.mockResolvedValue(undefined);
    mockCancelHourly.mockResolvedValue(undefined);
});

describe('a mode with no paydays cancels the payday alerts', () => {
    it.each([
        ['nothing regular (none)', ['nothing_regular'] as IncomeSource[]],
        ['side hustle (irregular)', ['side_hustle'] as IncomeSource[]],
        ['gifts and benefits (irregular)', ['gifts', 'benefits'] as IncomeSource[]],
    ])('saving %s cancels the payday push and the hours reminder', async (_label, sources) => {
        await mountSignedIn();
        expect(await save(sources)).toBe(true);
        await settle();
        expect(mockCancelPayday).toHaveBeenCalledTimes(1);
        expect(mockCancelHourly).toHaveBeenCalledTimes(1);
    });
});

describe('a mode that keeps paydays leaves the alerts alone', () => {
    it.each([
        ['a job (salary)', ['job'] as IncomeSource[]],
        ['a student loan (student)', ['student_loan'] as IncomeSource[]],
        ['pocket money (allowance)', ['pocket_money'] as IncomeSource[]],
    ])('saving %s cancels nothing', async (_label, sources) => {
        await mountSignedIn();
        expect(await save(sources)).toBe(true);
        await settle();
        expect(mockCancelPayday).not.toHaveBeenCalled();
        expect(mockCancelHourly).not.toHaveBeenCalled();
    });

    it('merely loading an account does not cancel anything', async () => {
        await mountSignedIn();
        await settle();
        expect(mockCancelPayday).not.toHaveBeenCalled();
        expect(mockCancelHourly).not.toHaveBeenCalled();
    });
});

describe('the cancel is best effort', () => {
    it('a save that fails cancels nothing (the mode did not change)', async () => {
        await mountSignedIn();
        mockSave.error = { message: 'permission denied' };
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        expect(await save(['nothing_regular'])).toBe(false);
        await settle();
        errorSpy.mockRestore();
        expect(mockCancelPayday).not.toHaveBeenCalled();
        expect(mockCancelHourly).not.toHaveBeenCalled();
    });

    it('a notification module that fails does not fail the save', async () => {
        await mountSignedIn();
        mockCancelPayday.mockRejectedValue(new Error('native module missing'));
        expect(await save(['nothing_regular'])).toBe(true);
        await settle();
        expect(ctx.incomeMode).toBe('none');
    });
});
