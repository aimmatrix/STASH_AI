/**
 * Changing the time of a weekly reminder keeps it weekly: Home gives the reminder sheet the stored cadence, day and
 * time (hooks/useStoredReminderSchedule), so a plain "Set reminder" does not silently turn it daily.
 */
import React from 'react';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('../components/onboarding/plan/ui/PlanSheet', () => ({
    PlanSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <>{children}</> : null),
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }), track: jest.fn(), setPersonProps: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const mockPilot = { on: true };
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockPilot.on }));
const mockStored: { value: unknown } = { value: null };
const mockLoad = jest.fn(async (_id: string) => mockStored.value);
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: (id: string) => mockLoad(id),
}));

import { ReminderChoiceSheet } from '../components/plan/ReminderChoiceSheet';
import { useStoredReminderSchedule } from '../hooks/useStoredReminderSchedule';
import { takeStagedPilotSchedule } from '../lib/plan/pilotReminderStage';

const WEEKLY = { enabled: true, hour: 7, minute: 15, cadence: 'weekly', weekday: 3 };

beforeEach(() => { mockPilot.on = true; mockStored.value = WEEKLY; mockLoad.mockClear(); takeStagedPilotSchedule(); });

describe('useStoredReminderSchedule', () => {
    it('hands back the stored time, cadence and day once the sheet opens', async () => {
        const { result } = renderHook(() => useStoredReminderSchedule('u1', true));
        await waitFor(() => expect(result.current).not.toBeNull());
        expect(result.current).toEqual({ time: { hour: 7, minute: 15 }, schedule: { cadence: 'weekly', weekday: 3 } });
    });

    it('a reminder stored before the pilot (no cadence) is daily', async () => {
        mockStored.value = { enabled: true, hour: 20, minute: 30 };
        const { result } = renderHook(() => useStoredReminderSchedule('u1', true));
        await waitFor(() => expect(result.current?.schedule).toEqual({ cadence: 'daily' }));
    });

    it('reads nothing while the sheet is closed, with the flag off, or with no reminder on', async () => {
        renderHook(() => useStoredReminderSchedule('u1', false));
        mockPilot.on = false;
        const off = renderHook(() => useStoredReminderSchedule('u1', true));
        expect(mockLoad).not.toHaveBeenCalled();
        expect(off.result.current).toBeNull();
        mockPilot.on = true;
        mockStored.value = { ...WEEKLY, enabled: false };
        const none = renderHook(() => useStoredReminderSchedule('u1', true));
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(none.result.current).toBeNull();
    });

    it('another account\'s reminder is never shown after a login switch', async () => {
        const { result, rerender } = renderHook(({ id }: { id: string }) => useStoredReminderSchedule(id, true), { initialProps: { id: 'u1' } });
        await waitFor(() => expect(result.current).not.toBeNull());
        mockStored.value = null;
        rerender({ id: 'u2' });
        expect(result.current).toBeNull();
    });
});

describe('through the sheet', () => {
    it('Set reminder on a stored weekly reminder (only the time changed) stages weekly on the same day, not daily', async () => {
        const { result } = renderHook(() => useStoredReminderSchedule('u1', true));
        await waitFor(() => expect(result.current).not.toBeNull());
        const onSet = jest.fn();
        const ui = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={onSet} initialTime={result.current!.time} initialSchedule={result.current!.schedule} />);
        fireEvent.press(ui.getByText('Set reminder'));
        expect(onSet).toHaveBeenCalledWith({ hour: 7, minute: 15 }, { cadence: 'weekly', weekday: 3 });
        expect(takeStagedPilotSchedule()).toEqual({ cadence: 'weekly', weekday: 3 });
    });

    it('control: without the stored schedule the sheet opens daily (the bug)', () => {
        const ui = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={jest.fn()} initialTime={{ hour: 7, minute: 15 }} />);
        fireEvent.press(ui.getByText('Set reminder'));
        expect(takeStagedPilotSchedule()).toEqual({ cadence: 'daily', weekday: expect.any(Number) });
    });
});

it('Home passes the stored schedule and time to the sheet', () => {
    const home = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
    expect(home).toContain('useStoredReminderSchedule(user?.id, firstUseReminderOpen)');
    expect(home).toContain('initialSchedule={storedReminder?.schedule ?? null}');
    expect(home).toContain('initialTime={firstUse.existingReminder ?? storedReminder?.time ?? null}');
});
