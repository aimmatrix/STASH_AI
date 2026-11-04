/**
 * hooks/useCatchUpReminderSync + lib/plan/firstUseReminder (slice R): the
 * reminder slots follow the check-in facts, the hook is inert with the flag off,
 * is keyed on the user id, and an "off" pick from the sheet asks for no permission.
 */
import { act, renderHook } from '@testing-library/react-native';

const mockPilot = { on: true };
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockPilot.on }));
let mockUser: { id: string } | null = { id: 'u1' };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));

const listeners: Array<{ event: string; fn: (e?: unknown) => void; remove: jest.Mock }> = [];
const appListeners: Array<{ fn: (s: string) => void; remove: jest.Mock }> = [];
jest.mock('react-native', () => ({
    Platform: { OS: 'ios' },
    DeviceEventEmitter: {
        emit: (event: string, payload?: unknown) => listeners.filter(l => l.event === event).forEach(l => l.fn(payload)),
        addListener: (event: string, fn: (e?: unknown) => void) => { const l = { event, fn, remove: jest.fn() }; listeners.push(l); return l; },
    },
    AppState: { addEventListener: (_e: string, fn: (s: string) => void) => { const l = { fn, remove: jest.fn() }; appListeners.push(l); return l; } },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn() } }));

const mockSync = jest.fn(async (_id: string) => undefined);
const mockSave = jest.fn(async (..._a: unknown[]) => undefined);
const mockEnable = jest.fn(async (..._a: unknown[]) => true);
jest.mock('../lib/loggingReminder', () => ({
    syncCatchUpReminderSlots: (id: string) => mockSync(id),
    saveLoggingReminder: (...a: unknown[]) => mockSave(...a),
    enableReminderFromPrompt: (...a: unknown[]) => mockEnable(...a),
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));
const mockPermission = { state: 'full' as string };
jest.mock('../lib/notificationPermission', () => ({
    canDeliver: (s: string) => s === 'full' || s === 'quiet',
    getNotificationPermissionState: jest.fn(async () => mockPermission.state),
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));
jest.mock('../lib/notificationPrePromptState', () => ({ recordPrepromptShown: jest.fn(async () => undefined) }));
const mockRequest = jest.fn(async () => 'granted');
jest.mock('../lib/notificationService', () => ({ requestPermissionsInteractively: () => mockRequest(), registerPushToken: jest.fn(async () => undefined) }));

import { DeviceEventEmitter } from 'react-native';
import { CATCHUP_CHANGED_EVENT } from '../lib/catchUp/storage';
import { useCatchUpReminderSync } from '../hooks/useCatchUpReminderSync';
import { setFirstUseReminder } from '../lib/plan/firstUseReminder';
import { stagePilotReminderSchedule } from '../lib/plan/pilotReminderStage';

beforeEach(() => {
    mockPilot.on = true;
    mockUser = { id: 'u1' };
    listeners.length = 0;
    appListeners.length = 0;
    mockSync.mockClear();
    mockSave.mockClear();
    mockEnable.mockClear();
    mockRequest.mockClear();
    mockPermission.state = 'full';
});

describe('useCatchUpReminderSync', () => {
    it('flag off: inert, no listener, no read', () => {
        mockPilot.on = false;
        renderHook(() => useCatchUpReminderSync());
        expect(listeners).toHaveLength(0);
        expect(appListeners).toHaveLength(0);
        expect(mockSync).not.toHaveBeenCalled();
    });

    it('signed out: inert', () => {
        mockUser = null;
        renderHook(() => useCatchUpReminderSync());
        expect(listeners).toHaveLength(0);
        expect(mockSync).not.toHaveBeenCalled();
    });

    it('syncs on mount, on this account’s check-in change, and on foreground; ignores another account’s', () => {
        renderHook(() => useCatchUpReminderSync());
        expect(mockSync).toHaveBeenCalledTimes(1);
        act(() => { DeviceEventEmitter.emit(CATCHUP_CHANGED_EVENT, { userId: 'u1' }); });
        expect(mockSync).toHaveBeenCalledTimes(2);
        act(() => { DeviceEventEmitter.emit(CATCHUP_CHANGED_EVENT, { userId: 'someone-else' }); });
        expect(mockSync).toHaveBeenCalledTimes(2);
        act(() => { appListeners[0].fn('background'); });
        expect(mockSync).toHaveBeenCalledTimes(2);
        act(() => { appListeners[0].fn('active'); });
        expect(mockSync).toHaveBeenCalledTimes(3);
        expect(mockSync).toHaveBeenLastCalledWith('u1');
    });

    it('is keyed on the user id: a new user OBJECT with the same id does not re-subscribe; a different id does', () => {
        const { rerender, unmount } = renderHook(() => useCatchUpReminderSync());
        mockUser = { id: 'u1' };
        rerender({});
        expect(listeners).toHaveLength(1);
        mockUser = { id: 'u2' };
        rerender({});
        expect(listeners[0].remove).toHaveBeenCalled();
        expect(listeners).toHaveLength(2);
        expect(mockSync).toHaveBeenLastCalledWith('u2');
        unmount();
        expect(listeners[1].remove).toHaveBeenCalled();
        expect(appListeners[1].remove).toHaveBeenCalled();
    });
});

describe('setFirstUseReminder (pilot pick)', () => {
    const time = { hour: 20, minute: 30 };

    it('Off: asks for no permission, schedules nothing, stores an explicit off', async () => {
        const result = await setFirstUseReminder('u1', time, { cadence: 'off' });
        expect(result.outcome).toBe('off');
        expect(mockRequest).not.toHaveBeenCalled();
        expect(mockEnable).not.toHaveBeenCalled();
        expect(mockSave).toHaveBeenCalledWith('u1', expect.objectContaining({ enabled: false, hour: 20, minute: 30 }), { prompt: false });
    });

    it('a weekly pick reaches the scheduler', async () => {
        const result = await setFirstUseReminder('u1', time, { cadence: 'weekly', weekday: 3 });
        expect(result.outcome).toBe('set');
        expect(mockEnable).toHaveBeenCalledWith('u1', time, { schedule: { cadence: 'weekly', weekday: 3 } });
    });

    it('the sheet’s staged pick reaches the scheduler when Home calls with the time alone, once', async () => {
        stagePilotReminderSchedule({ cadence: 'weekly', weekday: 6 });
        await setFirstUseReminder('u1', time);
        expect(mockEnable).toHaveBeenLastCalledWith('u1', time, { schedule: { cadence: 'weekly', weekday: 6 } });
        await setFirstUseReminder('u1', time);
        expect(mockEnable).toHaveBeenLastCalledWith('u1', time, undefined);
    });

    it('flag-off call: exactly enableReminderFromPrompt(userId, time), no third argument', async () => {
        await setFirstUseReminder('u1', time);
        expect(mockEnable).toHaveBeenCalledWith('u1', time, undefined);
    });

    it('denied permission is a denied outcome and never blocks anything else', async () => {
        mockPermission.state = 'denied';
        const result = await setFirstUseReminder('u1', time, { cadence: 'daily' });
        expect(result.outcome).toBe('denied');
        expect(mockEnable).not.toHaveBeenCalled();
    });
});
