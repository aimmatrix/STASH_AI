/**
 * __tests__/accessStartScreen.test.tsx
 *
 * S01 after D15/D16/D20 (app/access/start.tsx): opening the screen joins the
 * cohort and starts free Pro with no tap and no "Not now"; it says how many
 * days and when it ends on a dated timeline, asks for notification permission
 * on "Let's go" and schedules the reminders, and never shows a price. Starting
 * has an 8 s deadline. An ineligible account is told why and nothing starts; a
 * transient refusal and a failed start keep a retry.
 *
 * G-a: the reminder line also promises the evening check-in (the daily logging reminder at 20:30) BEFORE the tap,
 * and "Let's go" keeps the promise once notifications can be delivered; a reminder the person already has is never
 * overwritten, and a refusal sets nothing.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockDismiss = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ source: 'home_first_visit' }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: () => mockDismiss() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockEvents: [string, Record<string, unknown>][] = [];
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: (e: string, p: Record<string, unknown>) => mockEvents.push([e, p]) }));
const mockHaptic = jest.fn();
jest.mock('../lib/haptics', () => ({ hapticSuccess: () => mockHaptic() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
// The person's own logging reminder (lib/loggingReminder) and the call that sets the evening check-in.
let mockStoredReminder: unknown = null;
let mockLoadThrows = false;
const mockEnable = jest.fn();
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: async () => { if (mockLoadThrows) throw new Error('storage unreadable'); return mockStoredReminder; },
    enableReminderFromPrompt: (...a: unknown[]) => mockEnable(...a),
    reminderWords: () => ({ title: '', body: '' }),
}));

let mockPermission = 'none';
// When set, the permission read waits for it (a read that has not come back yet).
let mockPermissionGate: Promise<void> | null = null;
const mockRequest = jest.fn();
const mockSyncProfile = jest.fn();
jest.mock('../lib/notificationPermission', () => ({
    getNotificationPermissionState: async () => { if (mockPermissionGate) await mockPermissionGate; return mockPermission; },
    requestFullPermission: (...a: unknown[]) => mockRequest(...a),
    syncNotificationStateToProfile: (...a: unknown[]) => mockSyncProfile(...a),
    canDeliver: (s: string) => s === 'full' || s === 'quiet',
}));

const START = Date.parse('2026-10-23T12:00:00Z');
const END = START + 336 * 3_600_000;
const grant = { id: 'g1', startedAt: START, endsAt: END };
const member = { member: true, eligibility: 'member', grant: null, experiment: { arm: 'A' } };
const mockPrepare = jest.fn();
const mockStart = jest.fn();
const mockSync = jest.fn();
const mockNoteFailed = jest.fn();
let mockGrant: { id: string; startedAt: number; endsAt: number } | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        grant: mockGrant,
        state: null,
        prepareOffer: mockPrepare,
        start: mockStart,
        syncReminders: mockSync,
        noteStartFailed: mockNoteFailed,
        serverNow: () => Date.now(),
    }),
}));

import StartAccessScreen, { CHECK_IN_DEADLINE_MS } from '../app/access/start';
import { formatReminderTime } from '../components/NotificationPrePrompt';

/** "8:30 pm" as the first-use card words it (the phone's own clock format). */
const CHECK_IN = formatReminderTime(20, 30);
const WITH_CHECK_IN = {
    undecided: `Tap Let's go to get a reminder on Tue 3 Nov and a daily check-in at ${CHECK_IN}.`,
    granted: `We'll remind you on Tue 3 Nov, and check in each evening at ${CHECK_IN}.`,
};

beforeEach(() => {
    mockDismiss.mockReset();
    mockPrepare.mockReset();
    mockStart.mockReset();
    mockSync.mockReset();
    mockNoteFailed.mockReset();
    mockHaptic.mockReset();
    mockRequest.mockReset();
    mockSyncProfile.mockReset();
    mockEvents.length = 0;
    mockGrant = null;
    mockPermission = 'none';
    mockPermissionGate = null;
    mockStoredReminder = null;
    mockLoadThrows = false;
    mockEnable.mockReset();
    mockEnable.mockResolvedValue(true);
});

/** The confirmation is up and the permission read behind it has landed. */
const started = async () => {
    await screen.findByTestId('access-start-started');
    await act(async () => {});
};

const startOk = () => {
    mockPrepare.mockResolvedValue(member);
    mockStart.mockResolvedValue({ ok: true, status: 'started', state: { ...member, grant } });
};

test('starts free Pro on arrival: no tap, no "Not now", the days, the date card and the dated timeline, no price', async () => {
    startOk();
    render(<StartAccessScreen />);
    await started();
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(screen.getByText('14 days of Stash Pro, free')).toBeTruthy();
    expect(screen.getByText('Friday 6 November')).toBeTruthy();
    expect(screen.getByText('at 12:00')).toBeTruthy();
    // Three dated rows: today, the day the price shows, the end.
    expect(screen.getByTestId('access-timeline-today')).toBeTruthy();
    expect(screen.getByText('Tue 3 Nov')).toBeTruthy();
    // Notifications have not been asked about yet: nothing promises a reminder (F4).
    expect(screen.getByText('We show the price on Home')).toBeTruthy();
    expect(screen.queryByText('We remind you and show the price')).toBeNull();
    expect(screen.getByText('Pro ends. Nothing is charged. Your records stay.')).toBeTruthy();
    // G-a: the evening check-in is on the line BEFORE the tap, with its time.
    expect(screen.getByTestId('access-start-reminder').props.children).toBe(WITH_CHECK_IN.undecided);
    // Calm (owner, 25 Oct): the dated timeline is the story; what Pro includes lives on the membership screen.
    expect(screen.queryByText('Ask Stash AI about your money, by chat or call, and get a weekly recap')).toBeNull();
    expect(screen.queryByText('Screenshot your bank app to log spending')).toBeNull();
    expect(screen.queryByText(/Atlas|Solon/)).toBeNull();
    expect(screen.queryByText('Not now')).toBeNull();
    expect(screen.queryByText(/£/)).toBeNull();
    // The fair-use line and the boxed "When it ends" panel moved off this screen.
    expect(screen.queryByText(/Fair use/)).toBeNull();
    expect(screen.queryByText('When it ends')).toBeNull();
    // A confirmation is not a place to leave by a second door: no close X.
    expect(screen.queryByTestId('access-close')).toBeNull();
    expect(mockEvents).toContainEqual(['access_start_result', expect.objectContaining({ result: 'started', arm: 'A' })]);
    expect(mockEvents).toContainEqual(['access_offer_viewed', expect.objectContaining({ offer_status: 'ready', terms_kind: 'none' })]);
});

test('one success haptic when the start succeeded here, none when the grant already existed', async () => {
    startOk();
    const first = render(<StartAccessScreen />);
    await started();
    expect(mockHaptic).toHaveBeenCalledTimes(1);
    first.unmount();
    mockHaptic.mockReset();
    mockGrant = grant;
    render(<StartAccessScreen />);
    await started();
    expect(mockHaptic).not.toHaveBeenCalled();
});

test('"Let\'s go" asks the OS when permission is undecided, schedules the reminders, then leaves', async () => {
    startOk();
    mockRequest.mockResolvedValue('full');
    render(<StartAccessScreen />);
    await started();
    fireEvent.press(screen.getByText("Let's go"));
    await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockSync).toHaveBeenCalledTimes(1);
    expect(mockSyncProfile).toHaveBeenCalledWith('user-1');
    // The prompt comes before the reminders are scheduled.
    expect(mockRequest.mock.invocationCallOrder[0]).toBeLessThan(mockSync.mock.invocationCallOrder[0]);
});

test('permission already granted: no second prompt, the reminders are still scheduled', async () => {
    startOk();
    mockPermission = 'full';
    render(<StartAccessScreen />);
    await started();
    fireEvent.press(screen.getByText("Let's go"));
    await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockSync).toHaveBeenCalledTimes(1);
});

// F4: the reminder line says only what the permission, as read, supports.
describe('the reminder line follows the notification permission', () => {
    test('not asked yet: it offers one, and promises nothing', async () => {
        startOk();
        mockPermission = 'none';
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(WITH_CHECK_IN.undecided);
        expect(screen.queryByText(/We'll remind you/)).toBeNull();
    });

    test.each(['full', 'quiet'])('notifications on (%s): "We\'ll remind you on <date>, and check in each evening at <time>." and the timeline says so', async permission => {
        startOk();
        mockPermission = permission;
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(WITH_CHECK_IN.granted);
        expect(screen.getByText('We remind you and show the price')).toBeTruthy();
    });

    test('refused: the banner on Home is the fallback and the line says so', async () => {
        startOk();
        mockPermission = 'denied';
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe("We'll show a reminder on Home on Tue 3 Nov.");
        expect(screen.getByText('We show the price on Home')).toBeTruthy();
    });

    test('before the permission has been read there is no reminder line at all (and no promise in the timeline)', async () => {
        startOk();
        let release: () => void = () => {};
        mockPermissionGate = new Promise<void>(resolve => { release = resolve; });
        mockPermission = 'full';
        render(<StartAccessScreen />);
        await screen.findByTestId('access-start-started');
        await act(async () => {});
        expect(screen.queryByTestId('access-start-reminder')).toBeNull();
        expect(screen.queryByText('We remind you and show the price')).toBeNull();
        await act(async () => { release(); });
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(WITH_CHECK_IN.granted);
    });
});

// F4: swiping the notice down is not "Let's go", but a permission that is already granted still gets its reminders.
describe('leaving the confirmation without "Let\'s go"', () => {
    test('re-syncs the reminders on the way out (no OS prompt)', async () => {
        startOk();
        mockPermission = 'full';
        const view = render(<StartAccessScreen />);
        await started();
        expect(mockSync).not.toHaveBeenCalled();
        view.unmount(); // the swipe-down
        expect(mockSync).toHaveBeenCalledTimes(1);
        expect(mockRequest).not.toHaveBeenCalled();
    });

    test('also when the permission has not been asked: syncing never raises the OS dialog', async () => {
        startOk();
        mockPermission = 'none';
        const view = render(<StartAccessScreen />);
        await started();
        view.unmount();
        expect(mockSync).toHaveBeenCalledTimes(1);
        expect(mockRequest).not.toHaveBeenCalled();
    });

    test('"Let\'s go" schedules once; the screen closing afterwards does not schedule a second time', async () => {
        startOk();
        mockPermission = 'full';
        const view = render(<StartAccessScreen />);
        await started();
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockSync).toHaveBeenCalledTimes(1);
        view.unmount();
        expect(mockSync).toHaveBeenCalledTimes(1);
    });

    test('leaving before there is a confirmation (starting, failed) schedules nothing', async () => {
        jest.useFakeTimers(); // the 8 s start deadline must not outlive the test
        try {
            mockPrepare.mockReturnValue(new Promise(() => {}));
            const view = render(<StartAccessScreen />);
            view.unmount();
            expect(mockSync).not.toHaveBeenCalled();
        } finally {
            jest.clearAllTimers();
            jest.useRealTimers();
        }
    });

    test('a failing re-sync never breaks the close', async () => {
        startOk();
        mockPermission = 'full';
        mockSync.mockRejectedValue(new Error('no notification module'));
        const view = render(<StartAccessScreen />);
        await started();
        expect(() => view.unmount()).not.toThrow();
    });
});

test('permission refused: the notice never promises a reminder and says where the price will show', async () => {
    startOk();
    mockPermission = 'denied';
    render(<StartAccessScreen />);
    await started();
    await waitFor(() => expect(screen.queryByText('We show the price on Home')).toBeTruthy());
    expect(screen.queryByText('We remind you and show the price')).toBeNull();
    expect(screen.getByTestId('access-start-reminder').props.children).toBe("We'll show a reminder on Home on Tue 3 Nov.");
    fireEvent.press(screen.getByText("Let's go"));
    await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
    expect(mockRequest).not.toHaveBeenCalled();
});

test('a three-day grant has no separate price step and no reminder line', async () => {
    mockPrepare.mockResolvedValue(member);
    const short = { id: 'g3', startedAt: START, endsAt: START + 72 * 3_600_000 };
    mockStart.mockResolvedValue({ ok: true, status: 'started', state: { ...member, grant: short } });
    render(<StartAccessScreen />);
    await started();
    expect(screen.getByText('3 days of Stash Pro, free')).toBeTruthy();
    expect(screen.queryByText('We remind you and show the price')).toBeNull();
    expect(screen.queryByTestId('access-start-reminder')).toBeNull();
    expect(screen.getByTestId('access-timeline-end')).toBeTruthy();
});

test('an account that already has its grant is shown it and nothing is requested again', async () => {
    mockGrant = grant;
    render(<StartAccessScreen />);
    await started();
    expect(mockPrepare).not.toHaveBeenCalled();
    expect(mockStart).not.toHaveBeenCalled();
});

test('ineligible for good: says why, starts nothing, no retry offered', async () => {
    mockPrepare.mockResolvedValue({ member: false, eligibility: 'already_used', grant: null, experiment: null });
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-ineligible');
    expect(screen.getByText('This account has already had its free Pro.')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(mockStart).not.toHaveBeenCalled();
});

test.each(['storefront_unknown', 'enrollment_closed', 'full'])('P-G07 a transient refusal (%s) offers Try again, and it asks again', async eligibility => {
    mockPrepare.mockResolvedValueOnce({ member: false, eligibility, grant: null, experiment: null });
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-ineligible');
    expect(screen.getByText('Try again')).toBeTruthy();
    startOk();
    fireEvent.press(screen.getByText('Try again'));
    await started();
    expect(mockPrepare).toHaveBeenCalledTimes(2);
});

test('a failed start offers one retry, which starts it', async () => {
    mockPrepare.mockResolvedValue(member);
    mockStart.mockResolvedValueOnce({ ok: false, status: 'offline', state: null });
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-failed');
    expect(screen.getByText(/You're offline, so your free Pro hasn't started/)).toBeTruthy();
    // A real choice here: the failed view keeps its close.
    expect(screen.getByTestId('access-close')).toBeTruthy();
    mockStart.mockResolvedValueOnce({ ok: true, status: 'started', state: { ...member, grant } });
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(screen.getByTestId('access-start-started')).toBeTruthy());
    expect(mockStart).toHaveBeenCalledTimes(2);
});

test('an unexpected throw is a failed start with a retry, never a spinner without an end', async () => {
    mockPrepare.mockRejectedValue(new Error('boom'));
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-failed');
    expect(mockNoteFailed).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Try again')).toBeTruthy();
});

describe('the 8 s deadline', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('a start that never answers ends in the failed view, reported to the fallback card, never a spinner without an end', async () => {
        mockPrepare.mockReturnValue(new Promise(() => {}));
        render(<StartAccessScreen />);
        expect(screen.getByTestId('access-start-preparing')).toBeTruthy();
        await act(async () => { jest.advanceTimersByTime(7_900); });
        expect(screen.getByTestId('access-start-preparing')).toBeTruthy();
        await act(async () => { jest.advanceTimersByTime(200); });
        expect(screen.getByTestId('access-start-failed')).toBeTruthy();
        expect(mockNoteFailed).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Try again')).toBeTruthy();
    });

    test('if the start lands after the deadline, the confirmation replaces the failed view', async () => {
        mockPrepare.mockReturnValue(new Promise(() => {}));
        const view = render(<StartAccessScreen />);
        await act(async () => { jest.advanceTimersByTime(8_100); });
        expect(screen.getByTestId('access-start-failed')).toBeTruthy();
        mockGrant = grant;
        view.rerender(<StartAccessScreen />);
        await act(async () => {});
        expect(screen.getByTestId('access-start-started')).toBeTruthy();
    });
});

// G-a: between day 1 and day 11 a person who logged nothing has no reason to reopen the app, so "Let's go" also sets
// the daily logging reminder at 20:30. The line above the button promises it first; nothing is set that was not promised.
describe('G-a the evening check-in', () => {
    const NO_CHECK_IN = { undecided: "Tap Let's go to get a reminder on Tue 3 Nov.", granted: "We'll remind you on Tue 3 Nov." };

    test('undecided: the line promises it, "Let\'s go" asks the OS, then sets the daily reminder at 20:30 and schedules the rest', async () => {
        startOk();
        mockRequest.mockResolvedValue('full');
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(WITH_CHECK_IN.undecided);
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockEnable).toHaveBeenCalledTimes(1);
        expect(mockEnable).toHaveBeenCalledWith('user-1', { hour: 20, minute: 30 }, { source: 'access_notice_default' });
        // The OS question comes first, the check-in after it, the dated reminders last.
        expect(mockRequest.mock.invocationCallOrder[0]).toBeLessThan(mockEnable.mock.invocationCallOrder[0]);
        expect(mockEnable.mock.invocationCallOrder[0]).toBeLessThan(mockSync.mock.invocationCallOrder[0]);
    });

    test.each(['full', 'quiet'])('already granted (%s): no second prompt, the check-in is set', async permission => {
        startOk();
        mockPermission = permission;
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(WITH_CHECK_IN.granted);
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockRequest).not.toHaveBeenCalled();
        expect(mockEnable).toHaveBeenCalledTimes(1);
        expect(mockEnable).toHaveBeenCalledWith('user-1', { hour: 20, minute: 30 }, { source: 'access_notice_default' });
    });

    test('the OS answer is no: nothing is set, the person still leaves, the Home fallback line is the one that was shown', async () => {
        startOk();
        mockRequest.mockResolvedValue('denied');
        render(<StartAccessScreen />);
        await started();
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockEnable).not.toHaveBeenCalled();
        expect(mockSync).toHaveBeenCalledTimes(1);
    });

    test('permission already refused: the copy is the old one, and nothing is set', async () => {
        startOk();
        mockPermission = 'denied';
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe("We'll show a reminder on Home on Tue 3 Nov.");
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockEnable).not.toHaveBeenCalled();
    });

    test.each([
        ['on', { enabled: true, hour: 7, minute: 15 }],
        ['turned off on purpose', { enabled: false, hour: 20, minute: 30 }],
    ])('a reminder the person already has (%s) is never overwritten, and the line makes no check-in promise', async (_name, stored) => {
        mockStoredReminder = stored;
        startOk();
        mockPermission = 'none';
        mockRequest.mockResolvedValue('full');
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(NO_CHECK_IN.undecided);
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockRequest).toHaveBeenCalledTimes(1);
        expect(mockEnable).not.toHaveBeenCalled();
        expect(mockSync).toHaveBeenCalledTimes(1);
    });

    test('with notifications already on and a reminder of their own, the line is the old one and leaving by swipe-down sets nothing', async () => {
        mockStoredReminder = { enabled: true, hour: 7, minute: 15 };
        startOk();
        mockPermission = 'full';
        const view = render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(NO_CHECK_IN.granted);
        view.unmount();
        expect(mockEnable).not.toHaveBeenCalled();
    });

    test('an unreadable reminder record counts as "has one": no check-in is promised or set, and the person still leaves', async () => {
        mockLoadThrows = true;
        startOk();
        mockPermission = 'none';
        mockRequest.mockResolvedValue('full');
        render(<StartAccessScreen />);
        await started();
        expect(screen.getByTestId('access-start-reminder').props.children).toBe(NO_CHECK_IN.undecided);
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockEnable).not.toHaveBeenCalled();
    });

    test('leaving by swipe-down with permission already granted still sets the promised check-in (once, without asking the OS)', async () => {
        startOk();
        mockPermission = 'full';
        const view = render(<StartAccessScreen />);
        await started();
        view.unmount();
        await waitFor(() => expect(mockEnable).toHaveBeenCalledTimes(1));
        expect(mockEnable).toHaveBeenCalledWith('user-1', { hour: 20, minute: 30 }, { source: 'access_notice_default' });
        expect(mockRequest).not.toHaveBeenCalled();
    });

    test('leaving by swipe-down while the permission is undecided sets nothing (leaving never asks)', async () => {
        startOk();
        mockPermission = 'none';
        const view = render(<StartAccessScreen />);
        await started();
        view.unmount();
        expect(mockEnable).not.toHaveBeenCalled();
        expect(mockRequest).not.toHaveBeenCalled();
    });

    test('"Let\'s go" sets it once; the screen closing afterwards does not set it a second time', async () => {
        startOk();
        mockPermission = 'full';
        const view = render(<StartAccessScreen />);
        await started();
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        view.unmount();
        expect(mockEnable).toHaveBeenCalledTimes(1);
    });

    test('a grant too short for a dated price step has no reminder line, so no check-in is promised or set', async () => {
        mockPrepare.mockResolvedValue(member);
        mockStart.mockResolvedValue({ ok: true, status: 'started', state: { ...member, grant: { id: 'g3', startedAt: START, endsAt: START + 72 * 3_600_000 } } });
        mockPermission = 'full';
        render(<StartAccessScreen />);
        await started();
        expect(screen.queryByTestId('access-start-reminder')).toBeNull();
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockEnable).not.toHaveBeenCalled();
    });

    test('a check-in that cannot be scheduled never traps the person: they leave, and the Pro reminders still sync', async () => {
        startOk();
        mockPermission = 'full';
        mockEnable.mockRejectedValue(new Error('no notification module'));
        render(<StartAccessScreen />);
        await started();
        fireEvent.press(screen.getByText("Let's go"));
        await waitFor(() => expect(mockDismiss).toHaveBeenCalled());
        expect(mockSync).toHaveBeenCalledTimes(1);
    });

    test(`a check-in that never answers is waited for ${CHECK_IN_DEADLINE_MS} ms, then "Let's go" leaves anyway`, async () => {
        startOk();
        mockPermission = 'full';
        mockEnable.mockReturnValue(new Promise(() => {}));
        render(<StartAccessScreen />);
        await started();
        jest.useFakeTimers();
        try {
            fireEvent.press(screen.getByText("Let's go"));
            await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
            expect(mockDismiss).not.toHaveBeenCalled();
            await act(async () => { jest.advanceTimersByTime(CHECK_IN_DEADLINE_MS + 50); await Promise.resolve(); await Promise.resolve(); });
            await act(async () => { await Promise.resolve(); await Promise.resolve(); });
            expect(mockDismiss).toHaveBeenCalled();
            expect(mockSync).toHaveBeenCalledTimes(1);
        } finally {
            jest.clearAllTimers();
            jest.useRealTimers();
        }
    });
});
