/**
 * G-a, library level (lib/plan/firstUseCheckIn.ts): the evening check-in the start notice sets. It is the same daily
 * logging reminder the first-use card sets (lib/loggingReminder.enableReminderFromPrompt), at 20:30, and a reminder
 * the person already has is never touched.
 */

let mockStored: unknown = null;
let mockLoadThrows = false;
const mockEnable = jest.fn();
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: async () => { if (mockLoadThrows) throw new Error('storage unreadable'); return mockStored; },
    enableReminderFromPrompt: (...a: unknown[]) => mockEnable(...a),
}));

import { hasLoggingReminder, NOTICE_CHECK_IN, setNoticeCheckIn } from '../lib/plan/firstUseCheckIn';

beforeEach(() => {
    mockStored = null;
    mockLoadThrows = false;
    mockEnable.mockReset();
    mockEnable.mockResolvedValue(true);
});

it('is 20:30 local, the app\'s one default evening time', () => {
    expect(NOTICE_CHECK_IN).toEqual({ hour: 20, minute: 30 });
});

describe('setNoticeCheckIn', () => {
    it('sets the daily reminder at 20:30 for an account with none', async () => {
        await expect(setNoticeCheckIn('u1')).resolves.toBe('set');
        expect(mockEnable).toHaveBeenCalledTimes(1);
        // Its own source: logging_reminder_set must not count the notice's default as a reminder CHOICE ('settings').
        expect(mockEnable).toHaveBeenCalledWith('u1', { hour: 20, minute: 30 }, { source: 'access_notice_default' });
    });

    it.each([
        ['one that is on', { enabled: true, hour: 7, minute: 15, source: 'settings' }],
        ['the sign-up default', { enabled: true, hour: 20, minute: 30, source: 'default' }],
        ['one turned off on purpose', { enabled: false, hour: 20, minute: 30 }],
    ])('never overwrites %s', async (_name, stored) => {
        mockStored = stored;
        await expect(setNoticeCheckIn('u1')).resolves.toBe('kept');
        expect(mockEnable).not.toHaveBeenCalled();
    });

    it('an unreadable record counts as "has one": nothing is guessed over it', async () => {
        mockLoadThrows = true;
        await expect(hasLoggingReminder('u1')).resolves.toBe(true);
        await expect(setNoticeCheckIn('u1')).resolves.toBe('kept');
        expect(mockEnable).not.toHaveBeenCalled();
    });

    it('a device that cannot deliver (or a failed schedule) is "not set", not an error', async () => {
        mockEnable.mockResolvedValue(false);
        await expect(setNoticeCheckIn('u1')).resolves.toBe('not_set');
        mockEnable.mockRejectedValue(new Error('no notification module'));
        await expect(setNoticeCheckIn('u1')).resolves.toBe('not_set');
    });

    it('no account id sets nothing', async () => {
        await expect(setNoticeCheckIn('')).resolves.toBe('kept');
        expect(mockEnable).not.toHaveBeenCalled();
    });
});

describe('hasLoggingReminder', () => {
    it('false only when nothing is stored', async () => {
        await expect(hasLoggingReminder('u1')).resolves.toBe(false);
        mockStored = { enabled: false, hour: 9, minute: 0 };
        await expect(hasLoggingReminder('u1')).resolves.toBe(true);
    });
});
