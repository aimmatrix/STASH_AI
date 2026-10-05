/**
 * Saving an income mode with no paydays ('none' = no regular income, 'irregular')
 * cancels the scheduled payday push and the hourly hours reminder, so the account
 * is not told "Payday! Your £X has landed" for a payday it no longer has. Saving a
 * mode that has paydays rebuilds them from the saved profile, so switching back
 * from 'none' to a salary brings the alert back. A salary keeps its wording: for a
 * real paycheck the bank credit IS landing that day.
 *
 * hooks/useIncomeMode.ts setIncomeSources -> lib/notificationService.ts
 * cancelPaydayNotification (ID.PAYDAY) + cancelHourlyHoursNotification
 * (ID.HOURLY_HOURS), or rescheduleSavedIncomeNotification. The updates run one at
 * a time in save order, so a late cancel can never remove a newer alert.
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

type Session = { user: { id: string } } | null;

const mockAuth: { session: Session } = { session: { user: { id: 'owner' } } };
const mockSave: { error: unknown } = { error: null };
const mockCancelPayday = jest.fn();
const mockCancelHourly = jest.fn();
const mockReschedule = jest.fn();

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
    rescheduleSavedIncomeNotification: (...args: unknown[]) => mockReschedule(...args),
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
    mockReschedule.mockResolvedValue(undefined);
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

describe('a mode that keeps paydays rebuilds the alerts, never cancels them', () => {
    it.each([
        ['a job (salary)', ['job'] as IncomeSource[]],
        ['a student loan (student)', ['student_loan'] as IncomeSource[]],
        ['pocket money (allowance)', ['pocket_money'] as IncomeSource[]],
    ])('saving %s reschedules from the saved profile and cancels nothing', async (_label, sources) => {
        await mountSignedIn();
        expect(await save(sources)).toBe(true);
        await settle();
        expect(mockCancelPayday).not.toHaveBeenCalled();
        expect(mockCancelHourly).not.toHaveBeenCalled();
        expect(mockReschedule).toHaveBeenCalledTimes(1);
        expect(mockReschedule).toHaveBeenCalledWith('owner');
    });

    it('merely loading an account touches no alert', async () => {
        await mountSignedIn();
        await settle();
        expect(mockCancelPayday).not.toHaveBeenCalled();
        expect(mockCancelHourly).not.toHaveBeenCalled();
        expect(mockReschedule).not.toHaveBeenCalled();
    });
});

describe('switching back restores the alert', () => {
    it('none -> salary: the cancel on none, then a reschedule on salary', async () => {
        await mountSignedIn();
        expect(await save(['nothing_regular'])).toBe(true);
        await settle();
        expect(mockCancelPayday).toHaveBeenCalledTimes(1);
        expect(mockReschedule).not.toHaveBeenCalled();

        expect(await save(['job'])).toBe(true);
        await settle();
        expect(mockReschedule).toHaveBeenCalledTimes(1);
        expect(mockReschedule).toHaveBeenCalledWith('owner');
        expect(mockCancelPayday).toHaveBeenCalledTimes(1); // no further cancel
    });

    it.each([['irregular', ['side_hustle']], ['none', ['nothing_regular']]] as [string, IncomeSource[]][])(
        '%s -> student and %s -> allowance both restore it', async (_label, away) => {
            for (const back of [['student_loan'], ['pocket_money']] as IncomeSource[][]) {
                mockReschedule.mockClear();
                await mountSignedIn();
                await save(away);
                await save(back);
                await settle();
                expect(mockReschedule).toHaveBeenCalledTimes(1);
            }
        },
    );

    it('salary -> salary asks for a rebuild each time; the rebuild replaces, so nothing is cancelled or stacked here', async () => {
        await mountSignedIn();
        await save(['job']);
        await save(['job']);
        await settle();
        expect(mockReschedule).toHaveBeenCalledTimes(2);
        expect(mockCancelPayday).not.toHaveBeenCalled();
        expect(mockCancelHourly).not.toHaveBeenCalled();
    });
});

describe('the updates are serialised in save order', () => {
    /** A tiny model of the OS: cancel clears the alert, reschedule sets it. */
    const wire = (cancelMs: number) => {
        const log: string[] = [];
        const os = { scheduled: true };
        const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        mockCancelPayday.mockImplementation(async () => {
            log.push('cancel:start');
            await pause(cancelMs);
            os.scheduled = false;
            log.push('cancel:end');
        });
        mockCancelHourly.mockResolvedValue(undefined);
        mockReschedule.mockImplementation(async () => {
            log.push('reschedule:start');
            os.scheduled = true;
            log.push('reschedule:end');
        });
        return { log, os, drain: () => act(async () => { await pause(cancelMs * 3 + 30); }) };
    };

    it('a slow cancel from none cannot land after the reschedule from the quick salary save', async () => {
        const { log, os, drain } = wire(40);
        await mountSignedIn();
        await act(async () => {
            await Promise.all([ctx.setIncomeSources(['nothing_regular'], 'profile')]);
            await ctx.setIncomeSources(['job'], 'profile'); // straight away, the cancel still in flight
        });
        await drain();
        expect(log).toEqual(['cancel:start', 'cancel:end', 'reschedule:start', 'reschedule:end']);
        expect(os.scheduled).toBe(true); // the alert exists at the end
    });

    it('salary -> none -> salary ends scheduled, and none -> salary -> none ends cancelled', async () => {
        const first = wire(25);
        await mountSignedIn();
        await act(async () => {
            await ctx.setIncomeSources(['job'], 'profile');
            await ctx.setIncomeSources(['nothing_regular'], 'profile');
            await ctx.setIncomeSources(['job'], 'profile');
        });
        await first.drain();
        expect(first.os.scheduled).toBe(true);

        const second = wire(25);
        second.os.scheduled = true;
        await act(async () => {
            await ctx.setIncomeSources(['nothing_regular'], 'profile');
            await ctx.setIncomeSources(['job'], 'profile');
            await ctx.setIncomeSources(['side_hustle'], 'profile');
        });
        await second.drain();
        expect(second.os.scheduled).toBe(false);
    });

    it('an update that fails does not stall the ones behind it', async () => {
        await mountSignedIn();
        mockCancelPayday.mockRejectedValueOnce(new Error('native module missing'));
        await save(['nothing_regular']);
        await save(['job']);
        await settle();
        expect(mockReschedule).toHaveBeenCalledTimes(1);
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
        expect(mockReschedule).not.toHaveBeenCalled();
    });

    it('a failed save to a payday mode reschedules nothing either', async () => {
        await mountSignedIn();
        mockSave.error = { message: 'permission denied' };
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        expect(await save(['job'])).toBe(false);
        await settle();
        errorSpy.mockRestore();
        expect(mockReschedule).not.toHaveBeenCalled();
        expect(mockCancelPayday).not.toHaveBeenCalled();
    });

    it('a reschedule that fails does not fail the save', async () => {
        await mountSignedIn();
        mockReschedule.mockRejectedValue(new Error('offline'));
        expect(await save(['job'])).toBe(true);
        await settle();
        expect(ctx.incomeMode).toBe('salary');
    });

    it('a notification module that fails does not fail the save', async () => {
        await mountSignedIn();
        mockCancelPayday.mockRejectedValue(new Error('native module missing'));
        expect(await save(['nothing_regular'])).toBe(true);
        await settle();
        expect(ctx.incomeMode).toBe('none');
    });
});
