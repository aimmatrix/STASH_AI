/**
 * __tests__/accessReminderQuietHours.test.ts
 *
 * The free-Pro reminders never arrive at night (F13; lib/access/accessNotifications.ts):
 *  · quiet hours are 21:00 to 09:00 on the device's clock;
 *  · "ends in 3 days" and "ends in 24 hours" that would fall inside them move EARLIER, to 19:00 on the
 *    evening the quiet period began (always before the original time, so always before the end);
 *  · "has ended" moves LATER, to the next 09:00 (still after the end, so it stays true);
 *  · the copy names the weekday and the clock time of the end and no relative word, because the move can
 *    shift a reminder by many hours and a "tomorrow" would then be wrong; no notification names an amount.
 *
 * Europe/London on purpose: the clocks go back at 02:00 on 25 Oct 2026, so a grant that starts before it
 * ends on a different offset, and that local day is 25 hours long. Local calendar parts, never N hours.
 */
process.env.TZ = 'Europe/London';

import {
    QUIET_END_HOUR,
    QUIET_START_HOUR,
    accessReminderCopy,
    advanceFireAt,
    endedFireAt,
    inQuietHours,
    planAccessReminders,
    scheduleAccessReminders,
} from '../lib/access/accessNotifications';

const mockSchedule = jest.fn(async (..._a: unknown[]) => 'id');
jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    cancelScheduledNotificationAsync: jest.fn(async () => {}),
    scheduleNotificationAsync: (...a: unknown[]) => mockSchedule(...a),
}));
jest.mock('../lib/notificationPermission', () => ({ canDeliver: () => true, getNotificationPermissionState: async () => 'full' }));
jest.mock('../lib/notificationService', () => ({ supportsLocalNotifications: () => true }));

const H = 3_600_000;
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const parts = (ms: number) => { const d = new Date(ms); return { day: d.getDate(), month: d.getMonth() + 1, hour: d.getHours(), minute: d.getMinutes() }; };
const grantEndingAt = (endsAt: number) => ({ id: 'g1', startedAt: endsAt - 336 * H, endsAt });

describe('the clock these tests rely on', () => {
    it('is Europe/London: BST before 25 Oct 2026, GMT after, and the 25th is 25 hours long', () => {
        expect(new Date('2026-10-24T12:00:00Z').getTimezoneOffset()).toBe(-60);
        expect(new Date('2026-10-26T12:00:00Z').getTimezoneOffset() + 0).toBe(0);
        expect((local(2026, 10, 26) - local(2026, 10, 25)) / H).toBe(25);
    });
});

describe('inQuietHours: 21:00 inclusive to 09:00 exclusive', () => {
    it('has the documented bounds', () => {
        expect(QUIET_START_HOUR).toBe(21);
        expect(QUIET_END_HOUR).toBe(9);
    });

    it.each([
        [20, 59, false], [21, 0, true], [23, 59, true], [0, 0, true], [0, 45, true], [8, 59, true], [9, 0, false], [12, 0, false],
    ])('%i:%i is quiet: %s', (h, m, quiet) => {
        expect(inQuietHours(local(2026, 11, 3, h, m))).toBe(quiet);
    });
});

describe('advanceFireAt: an advance reminder never wakes anyone, and never lands after the end', () => {
    it('keeps a daytime time exactly', () => {
        const noon = local(2026, 11, 3, 12, 0);
        expect(advanceFireAt(noon)).toBe(noon);
        expect(advanceFireAt(local(2026, 11, 3, 9, 0))).toBe(local(2026, 11, 3, 9, 0));
        expect(advanceFireAt(local(2026, 11, 3, 20, 59))).toBe(local(2026, 11, 3, 20, 59));
    });

    it.each([
        ['21:00 sharp', local(2026, 11, 3, 21, 0), 3],
        ['23:59', local(2026, 11, 3, 23, 59), 3],
        ['00:45', local(2026, 11, 3, 0, 45), 2],
        ['08:59', local(2026, 11, 3, 8, 59), 2],
    ])('%s moves to 19:00 on the evening the quiet period began, which is earlier', (_name, from, expectedDay) => {
        const to = advanceFireAt(from);
        expect(parts(to)).toEqual({ day: expectedDay, month: 11, hour: 19, minute: 0 });
        expect(to).toBeLessThan(from);
    });

    it('uses the evening on the clock, across the change: 19:00 on the 25-hour day is 19:00, not 18:00 or 20:00', () => {
        // 01:30 GMT on the 25th (the second 01:30) -> 19:00 BST on the 24th.
        expect(new Date(advanceFireAt(Date.parse('2026-10-25T01:30:00Z'))).toISOString()).toBe('2026-10-24T18:00:00.000Z');
        // 01:30 BST on the 25th (the first 01:30) -> the same evening.
        expect(new Date(advanceFireAt(Date.parse('2026-10-25T00:30:00Z'))).toISOString()).toBe('2026-10-24T18:00:00.000Z');
        // 01:30 GMT on the 26th -> 19:00 GMT on the 25th.
        expect(new Date(advanceFireAt(Date.parse('2026-10-26T01:30:00Z'))).toISOString()).toBe('2026-10-25T19:00:00.000Z');
        // 23:30 GMT on the 25th -> 19:00 GMT the same evening.
        expect(new Date(advanceFireAt(Date.parse('2026-10-25T23:30:00Z'))).toISOString()).toBe('2026-10-25T19:00:00.000Z');
    });
});

describe('endedFireAt: "has ended" waits for the morning, never fires before the end', () => {
    it('keeps a daytime end exactly', () => {
        const noon = local(2026, 11, 6, 12, 0);
        expect(endedFireAt(noon)).toBe(noon);
    });

    it.each([
        ['00:45', local(2026, 11, 6, 0, 45), 6],
        ['08:59', local(2026, 11, 6, 8, 59), 6],
        ['21:00 sharp', local(2026, 11, 6, 21, 0), 7],
        ['23:30', local(2026, 11, 6, 23, 30), 7],
    ])('%s moves to the next 09:00, which is later', (_name, from, expectedDay) => {
        const to = endedFireAt(from);
        expect(parts(to)).toEqual({ day: expectedDay, month: 11, hour: 9, minute: 0 });
        expect(to).toBeGreaterThan(from);
    });

    it('uses 09:00 on the clock across the change', () => {
        // 23:30 BST on the 24th -> 09:00 GMT on the 25th (10.5 elapsed hours, not 9.5).
        expect(new Date(endedFireAt(Date.parse('2026-10-24T22:30:00Z'))).toISOString()).toBe('2026-10-25T09:00:00.000Z');
    });
});

describe('planAccessReminders with quiet hours', () => {
    it('a grant that ends at 00:45: both advance reminders go to the evening before, the end waits for 09:00', () => {
        const end = local(2026, 11, 5, 0, 45);
        const plans = planAccessReminders(grantEndingAt(end), end - 13 * 24 * H);
        const at = (kind: string) => plans.find(p => p.kind === kind)!.fireAt;
        // End - 72 h = 00:45 on the 2nd -> 19:00 on the 1st; end - 24 h = 00:45 on the 4th -> 19:00 on the 3rd.
        expect(parts(at('ending'))).toEqual({ day: 1, month: 11, hour: 19, minute: 0 });
        expect(parts(at('lastday'))).toEqual({ day: 3, month: 11, hour: 19, minute: 0 });
        expect(parts(at('ended'))).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        expect(at('ending')).toBeLessThan(end);
        expect(at('lastday')).toBeLessThan(end);
        expect(at('ended')).toBeGreaterThan(end);
        expect(plans.map(p => p.kind)).toEqual(['recap', 'ending', 'lastday', 'ended']);
        expect(at('ending')).toBeLessThan(at('lastday'));
        for (const p of plans) expect(inQuietHours(p.fireAt)).toBe(false);
    });

    it('a grant spanning the 25 Oct clock change: the end moves with the OFFSET, and the reminders follow the end on the clock', () => {
        // Starts 22:30 BST on Fri 23 Oct. 336 elapsed hours later the clocks read 21:30 (GMT): an hour earlier.
        const start = local(2026, 10, 23, 22, 30);
        const end = start + 336 * H;
        expect(new Date(start).getTimezoneOffset()).toBe(-60);
        expect(new Date(end).getTimezoneOffset() + 0).toBe(0);
        expect(parts(end)).toEqual({ day: 6, month: 11, hour: 21, minute: 30 });
        const plans = planAccessReminders({ id: 'g1', startedAt: start, endsAt: end }, start);
        const at = (kind: string) => plans.find(p => p.kind === kind)!.fireAt;
        // End - 72 h and end - 24 h are 21:30 on the 3rd and the 5th (GMT): quiet -> 19:00 the same evenings.
        expect(parts(at('ending'))).toEqual({ day: 3, month: 11, hour: 19, minute: 0 });
        expect(parts(at('lastday'))).toEqual({ day: 5, month: 11, hour: 19, minute: 0 });
        // The end itself is 21:30 on the 6th: "has ended" waits for 09:00 on the 7th.
        expect(parts(at('ended'))).toEqual({ day: 7, month: 11, hour: 9, minute: 0 });
        // The first-week note keeps its own rule (waking hours, day 7).
        const recap = plans.find(p => p.kind === 'recap')!;
        expect(recap.fireAt).toBeGreaterThanOrEqual(start + 7 * 24 * H);
        expect(inQuietHours(recap.fireAt)).toBe(false);
    });

    it('an advance reminder moved into the past is skipped, never sent late (and never at night instead)', () => {
        const end = local(2026, 11, 5, 0, 45);
        const lastdayOriginal = end - 24 * H; // 00:45 on the 4th -> moved to 19:00 on the 3rd
        // 23:00 on the 3rd: the moved time has passed, the original (00:45) is still ahead.
        const now = local(2026, 11, 3, 23, 0);
        expect(now).toBeLessThan(lastdayOriginal);
        const kinds = planAccessReminders(grantEndingAt(end), now).map(p => p.kind);
        expect(kinds).toEqual(['ended']);
    });

    it('a daytime grant is untouched by the quiet-hours rule', () => {
        const end = local(2026, 11, 6, 12, 0);
        const plans = planAccessReminders(grantEndingAt(end), end - 13 * 24 * H);
        expect(plans.find(p => p.kind === 'ending')!.fireAt).toBe(end - 72 * H);
        expect(plans.find(p => p.kind === 'lastday')!.fireAt).toBe(end - 24 * H);
        expect(plans.find(p => p.kind === 'ended')!.fireAt).toBe(end);
    });
});

describe('the copy names the weekday and the time, never a relative word or an amount', () => {
    const noon = grantEndingAt(Date.parse('2026-11-06T12:00:00Z')); // Friday 12:00
    const small = grantEndingAt(local(2026, 11, 6, 0, 45));         // Friday 00:45

    it('end - 3 days: "ends Friday", the records stay, see what it costs', () => {
        expect(accessReminderCopy('ending', noon)).toEqual({
            title: 'Your free Stash Pro ends Friday',
            body: 'Your records stay either way. See what it costs.',
        });
    });

    it('end - 24 hours: "ends Friday at 12:00", not "ends tomorrow"', () => {
        expect(accessReminderCopy('lastday', noon)).toEqual({
            title: 'Free Stash Pro ends Friday at 12:00',
            body: 'Your records stay free to view and export.',
        });
        // Still true when the quiet-hours move sends it a whole evening early.
        expect(accessReminderCopy('lastday', small).title).toBe('Free Stash Pro ends Friday at 00:45');
    });

    it('the end: "has ended", nothing was charged, the records are still here', () => {
        expect(accessReminderCopy('ended', noon)).toEqual({
            title: 'Your free Stash Pro has ended',
            body: 'Nothing was charged. Your records are still here.',
        });
    });

    it.each(['ending', 'lastday', 'ended'] as const)('%s: no relative word, no amount, a title that fits a lock screen', kind => {
        for (const grant of [noon, small]) {
            const { title, body } = accessReminderCopy(kind, grant);
            expect(`${title} ${body}`).not.toMatch(/\b(today|tomorrow|tonight|yesterday|last day|in \d+ (days?|hours?))\b/i);
            expect(`${title} ${body}`).not.toMatch(/[£$€]|\d+\.\d\d/);
            expect(title.length).toBeLessThanOrEqual(40);
        }
    });
});

describe('what is actually scheduled', () => {
    beforeEach(() => mockSchedule.mockClear());

    it('hands the OS the moved times and the weekday-and-time copy', async () => {
        const end = local(2026, 11, 5, 0, 45); // Thursday 00:45
        const outcome = await scheduleAccessReminders(grantEndingAt(end), end - 13 * 24 * H);
        expect(outcome).toBe('scheduled');
        const calls = mockSchedule.mock.calls.map(c => c[0] as { identifier: string; content: { title: string; body: string }; trigger: { date: Date } });
        const byKind = (kind: string) => calls.find(c => c.identifier.endsWith(`:${kind}`))!;
        expect(parts(byKind('ending').trigger.date.getTime())).toEqual({ day: 1, month: 11, hour: 19, minute: 0 });
        expect(parts(byKind('lastday').trigger.date.getTime())).toEqual({ day: 3, month: 11, hour: 19, minute: 0 });
        expect(parts(byKind('ended').trigger.date.getTime())).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        expect(byKind('ending').content.title).toBe('Your free Stash Pro ends Thursday');
        expect(byKind('lastday').content.title).toBe('Free Stash Pro ends Thursday at 00:45');
        expect(byKind('ended').content.title).toBe('Your free Stash Pro has ended');
    });
});
