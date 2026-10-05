/**
 * The immediate payday notification (schedulePaydayNotification, fired once per
 * open by checkAndProcessPayday) must not tell a caught-up payday it "has landed".
 *
 * Live, 1 Oct 2026 at 00:36: opening the app credited the missed 25 Sep payday
 * and the toast said "Your £800 has landed". Same meaning as the payday modal
 * (lib/paydayCatchUp.ts): one missed payday -> "from {date}", several -> "of
 * earlier pay"; pay due today keeps its copy.
 */
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date', WEEKLY: 'weekly' },
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
jest.mock('../lib/weeklyRecap', () => ({ computeWeeklyPushSummary: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));

import * as Notifications from 'expo-notifications';
import { stripIsolates } from '../lib/currencyBidi';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { schedulePaydayNotification } from '../lib/notificationService';

const getPerms = Notifications.getPermissionsAsync as jest.Mock;
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const FULL = { status: 'granted', granted: true, ios: { status: 2 } };
const QUIET = { status: 'undetermined', granted: false, ios: { status: 3 } };

const body = () => {
    expect(schedule).toHaveBeenCalledTimes(1);
    return stripIsolates(String(schedule.mock.calls[0][0].content.body));
};

beforeEach(() => {
    jest.clearAllMocks();
    getPerms.mockResolvedValue(FULL);
});
afterEach(() => setActiveTranslationLanguage('en'));

describe('pay that is due today keeps its copy', () => {
    it('no credit info (every older caller): "has landed"', async () => {
        await schedulePaydayNotification(1200, '£');
        expect(body()).toBe('💰 Your £1,200 has landed. Time to stash it smart.');
    });

    it('a same-day credit: "has landed"', async () => {
        await schedulePaydayNotification(800, '£', { paidOn: '2026-10-25', catchUp: false, cycles: 1 });
        expect(body()).toBe('💰 Your £800 has landed. Time to stash it smart.');
    });
});

describe('a catch-up says which pay was added, never "landed"', () => {
    it('one missed payday: "Your £800 from 25 Sep has been added"', async () => {
        await schedulePaydayNotification(800, '£', { paidOn: '2026-09-25', catchUp: true, cycles: 1 });
        expect(body()).toMatch(/^💰 Your £800 from 25 Sep\w* has been added$/);
        expect(body()).not.toMatch(/landed/);
    });

    it('several at once: "Your £2,400 of earlier pay has been added", no single day', async () => {
        await schedulePaydayNotification(2400, '£', { paidOn: '2026-09-25', catchUp: true, cycles: 3 });
        expect(body()).toBe('💰 Your £2,400 of earlier pay has been added');
    });

    it('is still ONE notification, with the payday identifier (it replaces, never stacks)', async () => {
        await schedulePaydayNotification(800, '£', { paidOn: '2026-09-25', catchUp: true, cycles: 1 });
        expect(schedule).toHaveBeenCalledTimes(1);
        expect(schedule.mock.calls[0][0].identifier).toBeTruthy();
        expect(schedule.mock.calls[0][0].trigger).toBeNull();
    });

    it('is translated like the modal line (German)', async () => {
        setActiveTranslationLanguage('de');
        await schedulePaydayNotification(800, '£', { paidOn: '2026-09-25', catchUp: true, cycles: 1 });
        expect(body()).toMatch(/^💰 Deine £800 vom 25\. Sep\w*\.? wurden hinzugefügt$/);
    });

    it('still waits for full permission (an amount under quiet permission is never sent)', async () => {
        getPerms.mockResolvedValue(QUIET);
        await schedulePaydayNotification(800, '£', { paidOn: '2026-09-25', catchUp: true, cycles: 1 });
        expect(schedule).not.toHaveBeenCalled();
    });
});
