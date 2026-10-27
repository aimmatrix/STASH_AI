/**
 * __tests__/accessReminderQuietHours.test.ts
 *
 * The free-Pro reminders never arrive at night (F13; lib/access/accessNotifications.ts):
 *  · quiet hours are 21:00 to 09:00 on the device's clock;
 *  · "ends in 3 days" (end - 72 h) that would fall inside them moves LATER, to the next 09:00 (R2): the price only
 *    appears at end - 72 h, so an earlier move would open /access before there is a price to see;
 *  · "ends in 24 hours" (end - 24 h) that would fall inside them moves EARLIER, to 19:00 on the evening the quiet
 *    period began (always before the original time, so always before the end);
 *  · "has ended" moves LATER, to the next 09:00 (still after the end, so it stays true);
 *  · a moved-earlier reminder whose new time has passed while its original is still ahead falls forward to the next
 *    waking minute instead of being dropped (R4);
 *  · the copy names the weekday and the clock time of the end and no relative word, because the move can
 *    shift a reminder by many hours and a "tomorrow" would then be wrong; no notification names an amount.
 *
 * Europe/London on purpose: the clocks go back at 02:00 on 25 Oct 2026, so a grant that starts before it
 * ends on a different offset, and that local day is 25 hours long. Local calendar parts, never N hours.
 */
process.env.TZ = 'Europe/London';

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    QUIET_END_HOUR,
    QUIET_START_HOUR,
    accessReminderCopy,
    advanceFireAt,
    cancelAccessReminders,
    endedFireAt,
    endingFireAt,
    inQuietHours,
    planAccessReminders,
    scheduleAccessReminders,
} from '../lib/access/accessNotifications';
import { ACCESS_ENDING_SOON_MS, resolveAccessPhase, type AccessServerState } from '../lib/access/accessPolicy';

const mockSchedule = jest.fn(async (..._a: unknown[]) => 'id');
jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    cancelScheduledNotificationAsync: jest.fn(async () => {}),
    getAllScheduledNotificationsAsync: jest.fn(async () => []),
    scheduleNotificationAsync: (...a: unknown[]) => mockSchedule(...a),
}));
let mockCanDeliver = true;
jest.mock('../lib/notificationPermission', () => ({ canDeliver: () => mockCanDeliver, getNotificationPermissionState: async () => 'full' }));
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

describe('advanceFireAt: the last-day reminder never wakes anyone, and never lands after the end', () => {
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

describe('endingFireAt: "ends in 3 days" never moves EARLIER, so it never lands before the price appears (R2)', () => {
    it('keeps a daytime time exactly', () => {
        const noon = local(2026, 11, 3, 12, 0);
        expect(endingFireAt(noon)).toBe(noon);
        expect(endingFireAt(local(2026, 11, 3, 9, 0))).toBe(local(2026, 11, 3, 9, 0));
        expect(endingFireAt(local(2026, 11, 3, 20, 59))).toBe(local(2026, 11, 3, 20, 59));
    });

    it.each([
        ['00:45', local(2026, 11, 3, 0, 45), 3],
        ['01:30', local(2026, 11, 3, 1, 30), 3],
        ['08:59', local(2026, 11, 3, 8, 59), 3],
        ['21:00 sharp', local(2026, 11, 3, 21, 0), 4],
        ['23:59', local(2026, 11, 3, 23, 59), 4],
    ])('%s moves to the next 09:00, which is later and at most 12 hours on', (_name, from, expectedDay) => {
        const to = endingFireAt(from);
        expect(parts(to)).toEqual({ day: expectedDay, month: 11, hour: 9, minute: 0 });
        expect(to).toBeGreaterThanOrEqual(from);
        expect(to - from).toBeLessThanOrEqual(12 * H);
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

/** The server's answer for a member whose grant is `grant`, for resolveAccessPhase. */
const memberState = (grant: { id: string; startedAt: number; endsAt: number }): AccessServerState => ({
    serverNow: grant.startedAt, policyVersion: 'fourteen_day_v1', member: true, existingAccount: false, eligibility: 'member', startsEnabled: true,
    enforcementEnabled: true, grantHours: 336, grant, experiment: null, entitled: true, independentEntitlement: false, coreEnforced: false, expiredAllowance: null,
});
const phaseAt = (grant: { id: string; startedAt: number; endsAt: number }, now: number) =>
    resolveAccessPhase({ state: memberState(grant), now, storePro: false, loading: false });

describe('planAccessReminders with quiet hours', () => {
    it('a grant that ends at 00:45: ending waits for 09:00 that morning, last day goes to the evening before, the end waits for 09:00', () => {
        const end = local(2026, 11, 5, 0, 45);
        const plans = planAccessReminders(grantEndingAt(end), end - 13 * 24 * H);
        const at = (kind: string) => plans.find(p => p.kind === kind)!.fireAt;
        // End - 72 h = 00:45 on the 2nd -> LATER, 09:00 on the 2nd; end - 24 h = 00:45 on the 4th -> EARLIER, 19:00 on the 3rd.
        expect(parts(at('ending'))).toEqual({ day: 2, month: 11, hour: 9, minute: 0 });
        expect(parts(at('lastday'))).toEqual({ day: 3, month: 11, hour: 19, minute: 0 });
        expect(parts(at('ended'))).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        expect(at('ending')).toBeGreaterThan(end - 72 * H);
        expect(at('ending')).toBeLessThan(end - 48 * H);
        expect(at('lastday')).toBeLessThan(end);
        expect(at('ended')).toBeGreaterThan(end);
        expect(plans.map(p => p.kind)).toEqual(['recap', 'ending', 'lastday', 'ended']);
        expect(at('ending')).toBeLessThan(at('lastday'));
        for (const p of plans) expect(inQuietHours(p.fireAt)).toBe(false);
    });

    it('a late-night sign-up (the grant ends at 01:30): "ends in 3 days" fires at 09:00, inside the window where the price is shown', () => {
        // Starts Sat 31 Oct at 01:30, so it ends Sat 14 Nov at 01:30 (both GMT).
        const end = local(2026, 11, 14, 1, 30);
        const grant = grantEndingAt(end);
        const plans = planAccessReminders(grant, grant.startedAt);
        const at = (kind: string) => plans.find(p => p.kind === kind)!.fireAt;
        // End - 72 h is 01:30 on the 11th: quiet. It moves to 09:00 the same morning (7.5 h later), not to 19:00 the evening before.
        expect(parts(at('ending'))).toEqual({ day: 11, month: 11, hour: 9, minute: 0 });
        expect(end - at('ending')).toBeLessThanOrEqual(ACCESS_ENDING_SOON_MS);
        expect(end - at('ending')).toBeGreaterThan(48 * H);
        // What "See what it costs" opens: the screen is in its last-3-days state, so the price is there.
        expect(phaseAt(grant, at('ending'))).toBe('ending_soon');
        // The old move (19:00 on the 10th) would have opened it before the price showed.
        expect(phaseAt(grant, local(2026, 11, 10, 19, 0))).toBe('active');
        // And the rest keep their rules: last day to the evening before (13th 01:30 -> 12th 19:00), the end to 09:00.
        expect(parts(at('lastday'))).toEqual({ day: 12, month: 11, hour: 19, minute: 0 });
        expect(parts(at('ended'))).toEqual({ day: 14, month: 11, hour: 9, minute: 0 });
        expect(at('ending')).toBeLessThan(at('lastday'));
    });

    it.each([
        ['21:00', 21, 0],
        ['23:30', 23, 30],
    ])('a grant that ends at %s: "ends in 3 days" fires at the next 09:00, still inside the window and more than 2 days early', (_name, h, min) => {
        const end = local(2026, 11, 7, h, min);
        const grant = grantEndingAt(end);
        const ending = planAccessReminders(grant, grant.startedAt).find(p => p.kind === 'ending')!.fireAt;
        // End - 72 h is 21:00 / 23:30 on the 4th: the next 09:00 is on the 5th.
        expect(parts(ending)).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        expect(end - ending).toBeLessThan(ACCESS_ENDING_SOON_MS);
        expect(end - ending).toBeGreaterThan(48 * H);
        expect(phaseAt(grant, ending)).toBe('ending_soon');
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
        // End - 72 h and end - 24 h are 21:30 on the 3rd and the 5th (GMT): quiet. The first goes LATER to 09:00 on
        // the 4th, the second EARLIER to 19:00 on the 5th.
        expect(parts(at('ending'))).toEqual({ day: 4, month: 11, hour: 9, minute: 0 });
        expect(parts(at('lastday'))).toEqual({ day: 5, month: 11, hour: 19, minute: 0 });
        // The end itself is 21:30 on the 6th: "has ended" waits for 09:00 on the 7th.
        expect(parts(at('ended'))).toEqual({ day: 7, month: 11, hour: 9, minute: 0 });
        // The first-week note keeps its own rule (waking hours, day 7).
        const recap = plans.find(p => p.kind === 'recap')!;
        expect(recap.fireAt).toBeGreaterThanOrEqual(start + 7 * 24 * H);
        expect(inQuietHours(recap.fireAt)).toBe(false);
    });

    it('a grant that ENDS just after the 25 Oct change (07:00 GMT on Mon 26 Oct): every time is read on the clock of its own day', () => {
        // Starts 08:00 BST on Mon 12 Oct; 336 elapsed hours later it is 07:00 GMT on the 26th (the 25th is 25 hours long).
        const start = local(2026, 10, 12, 8, 0);
        const end = start + 336 * H;
        expect(new Date(start).getTimezoneOffset()).toBe(-60);
        expect(new Date(end).getTimezoneOffset()).toBe(0);
        expect(new Date(end).toISOString()).toBe('2026-10-26T07:00:00.000Z');
        const plans = planAccessReminders({ id: 'g1', startedAt: start, endsAt: end }, start);
        const at = (kind: string) => new Date(plans.find(p => p.kind === kind)!.fireAt);
        // End - 72 h = 08:00 BST on Fri 23 Oct (quiet, before 09:00): LATER, 09:00 BST the same morning = 08:00 UTC.
        expect(at('ending').toISOString()).toBe('2026-10-23T08:00:00.000Z');
        expect(at('ending').getTimezoneOffset()).toBe(-60);
        // End - 24 h = 07:00 GMT on Sun 25 Oct (quiet): EARLIER, 19:00 BST on Sat 24 Oct = 18:00 UTC.
        expect(at('lastday').toISOString()).toBe('2026-10-24T18:00:00.000Z');
        // The end, 07:00 GMT on Mon 26 Oct: 09:00 GMT the same morning.
        expect(at('ended').toISOString()).toBe('2026-10-26T09:00:00.000Z');
        expect(at('ended').getTimezoneOffset()).toBe(0);
        expect(end - at('ending').getTime()).toBeLessThan(ACCESS_ENDING_SOON_MS);
        expect(phaseAt({ id: 'g1', startedAt: start, endsAt: end }, at('ending').getTime())).toBe('ending_soon');
    });

    it('a grant spanning the 28 Mar 2027 change, ending on Mon 29 Mar: same rules on the 23-hour day', () => {
        // Starts 22:30 GMT on Mon 15 Mar; 336 elapsed hours later the clocks read 23:30 (BST): an hour later.
        const start = local(2027, 3, 15, 22, 30);
        const end = start + 336 * H;
        expect((local(2027, 3, 29) - local(2027, 3, 28)) / H).toBe(23);
        expect(new Date(start).getTimezoneOffset()).toBe(0);
        expect(new Date(end).getTimezoneOffset()).toBe(-60);
        expect(parts(end)).toEqual({ day: 29, month: 3, hour: 23, minute: 30 });
        const plans = planAccessReminders({ id: 'g1', startedAt: start, endsAt: end }, start);
        const at = (kind: string) => new Date(plans.find(p => p.kind === kind)!.fireAt);
        // End - 72 h = 22:30 GMT on Fri 26 Mar (quiet): LATER, 09:00 GMT on Sat 27 Mar.
        expect(at('ending').toISOString()).toBe('2027-03-27T09:00:00.000Z');
        expect(at('ending').getTimezoneOffset()).toBe(0);
        // End - 24 h = 23:30 BST on Sun 28 Mar (quiet): EARLIER, 19:00 BST the same evening = 18:00 UTC.
        expect(at('lastday').toISOString()).toBe('2027-03-28T18:00:00.000Z');
        expect(at('lastday').getTimezoneOffset()).toBe(-60);
        // The end, 23:30 BST on Mon 29 Mar: 09:00 BST on Tue 30 Mar = 08:00 UTC.
        expect(at('ended').toISOString()).toBe('2027-03-30T08:00:00.000Z');
        expect(phaseAt({ id: 'g1', startedAt: start, endsAt: end }, at('ending').getTime())).toBe('ending_soon');
        for (const p of plans) expect(inQuietHours(p.fireAt)).toBe(false);
    });

    it('a last-day reminder moved into the past while its original time is still ahead falls forward to a minute from now (R4)', () => {
        // Ends Fri 6 Nov 08:00; the last-day reminder is Thu 5 Nov 08:00 -> moved to Wed 4 Nov 19:00.
        const end = local(2026, 11, 6, 8, 0);
        const lastdayOriginal = end - 24 * H;
        const now = local(2026, 11, 4, 20, 0); // Wed 20:00: the moved time (19:00) has passed, 08:00 Thursday has not
        expect(now).toBeLessThan(lastdayOriginal);
        const plans = planAccessReminders(grantEndingAt(end), now);
        const at = (kind: string) => plans.find(p => p.kind === kind)?.fireAt;
        // "Ends in 3 days" (Tue 3 Nov, 09:00) is gone: its original time has passed too, so it is not sent late.
        expect(at('ending')).toBeUndefined();
        // Last day: 20:01 tonight, outside quiet hours, before the end.
        expect(at('lastday')).toBe(now + 60_000);
        expect(inQuietHours(now + 60_000)).toBe(false);
        expect(at('lastday')!).toBeLessThan(end);
        expect(parts(at('ended')!)).toEqual({ day: 6, month: 11, hour: 9, minute: 0 });
        expect(plans.map(p => p.kind)).toEqual(['lastday', 'ended']);
    });

    it('...and to the next 09:00 when that minute is itself in quiet hours', () => {
        const end = local(2026, 11, 6, 8, 0);
        const now = local(2026, 11, 4, 23, 10); // Wed 23:10: 23:11 is quiet
        const lastday = planAccessReminders(grantEndingAt(end), now).find(p => p.kind === 'lastday')!.fireAt;
        expect(parts(lastday)).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        expect(lastday).toBeLessThan(end);
        expect(inQuietHours(lastday)).toBe(false);
    });

    it('a last-day reminder whose original time has passed too is skipped, never sent late', () => {
        const end = local(2026, 11, 6, 8, 0);
        // Thu 5 Nov 08:30: the last-day time (Thu 08:00) is gone.
        const now = local(2026, 11, 5, 8, 30);
        const kinds = planAccessReminders(grantEndingAt(end), now).map(p => p.kind);
        expect(kinds).toEqual(['ended']);
        // Exactly on the one-minute slack it still counts as gone.
        expect(planAccessReminders(grantEndingAt(end), end - 24 * H - 60_000).map(p => p.kind)).toEqual(['ended']);
    });

    it('a signup right now (nothing passed) is unchanged: every reminder sits at its own moved time', () => {
        const end = local(2026, 11, 5, 0, 45);
        const plans = planAccessReminders(grantEndingAt(end), end - 14 * 24 * H);
        expect(plans.map(p => p.kind)).toEqual(['recap', 'ending', 'lastday', 'ended']);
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

    it('the day-7 "first week" note stays generic: it names no amount and no number (the daily number is money, and would be a week old)', () => {
        expect(accessReminderCopy('recap', noon)).toEqual({
            title: 'Your first week with Stash',
            body: "See what you've set up so far.",
        });
    });

    it.each(['recap', 'ending', 'lastday', 'ended'] as const)('%s: no relative word, no amount, a title that fits a lock screen', kind => {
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
        expect(parts(byKind('ending').trigger.date.getTime())).toEqual({ day: 2, month: 11, hour: 9, minute: 0 });
        expect(parts(byKind('lastday').trigger.date.getTime())).toEqual({ day: 3, month: 11, hour: 19, minute: 0 });
        expect(parts(byKind('ended').trigger.date.getTime())).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        expect(byKind('ending').content.title).toBe('Your free Stash Pro ends Thursday');
        expect(byKind('lastday').content.title).toBe('Free Stash Pro ends Thursday at 00:45');
        expect(byKind('ended').content.title).toBe('Your free Stash Pro has ended');
    });
});

describe('R4 a fall-forward reminder is decided once: re-runs never send it again', () => {
    type Call = { identifier: string; trigger: { date: Date } };
    // Ends Fri 6 Nov 08:00; the last-day note (Thu 08:00) was moved to Wed 4 Nov 19:00, which has passed at Wed 20:00.
    const end = local(2026, 11, 6, 8, 0);
    const grant = grantEndingAt(end);
    const t0 = local(2026, 11, 4, 20, 0);
    const lastdayCalls = () =>
        (mockSchedule.mock.calls as unknown as [Call][]).map(c => c[0]).filter(c => c.identifier.endsWith(':lastday'));

    beforeEach(async () => {
        mockSchedule.mockClear();
        mockCanDeliver = true;
        await AsyncStorage.clear();
    });

    it('the first run schedules it a minute from now; opening the app later schedules no second one', async () => {
        expect(await scheduleAccessReminders(grant, t0)).toBe('scheduled');
        expect(lastdayCalls()).toHaveLength(1);
        expect(lastdayCalls()[0].trigger.date.getTime()).toBe(t0 + 60_000);

        mockSchedule.mockClear();
        // Half an hour on, the reminder has been sent. A foreground run must not plan it again (and again, and again...).
        await scheduleAccessReminders(grant, t0 + 30 * 60_000);
        expect(lastdayCalls()).toHaveLength(0);
        // Nor on any later run before its own time (Thu 08:00).
        await scheduleAccessReminders(grant, local(2026, 11, 5, 7, 0));
        expect(lastdayCalls()).toHaveLength(0);
        // The end note is unaffected.
        const ended = (mockSchedule.mock.calls as unknown as [Call][]).map(c => c[0]).filter(c => c.identifier.endsWith(':ended'));
        expect(ended.length).toBeGreaterThan(0);
    });

    it('a re-run seconds later leaves the one already scheduled alone: it does not slide forward with the clock', async () => {
        await scheduleAccessReminders(grant, t0);
        mockSchedule.mockClear();
        await scheduleAccessReminders(grant, t0 + 20_000);
        expect(lastdayCalls()).toHaveLength(0);
    });

    it('decided in quiet hours (to the next 09:00), it keeps that 09:00 on a re-run and is not planned again after it', async () => {
        const night = local(2026, 11, 4, 23, 10);
        await scheduleAccessReminders(grant, night);
        expect(parts(lastdayCalls()[0].trigger.date.getTime())).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        mockSchedule.mockClear();
        await scheduleAccessReminders(grant, local(2026, 11, 5, 0, 30));
        expect(parts(lastdayCalls()[0].trigger.date.getTime())).toEqual({ day: 5, month: 11, hour: 9, minute: 0 });
        mockSchedule.mockClear();
        await scheduleAccessReminders(grant, local(2026, 11, 5, 9, 30));
        expect(lastdayCalls()).toHaveLength(0);
    });

    it('nothing is decided without permission: the run that finally has it plans from its own clock', async () => {
        mockCanDeliver = false;
        expect(await scheduleAccessReminders(grant, t0)).toBe('no_permission');
        expect(mockSchedule).not.toHaveBeenCalled();
        mockCanDeliver = true;
        await scheduleAccessReminders(grant, t0 + 10 * 60_000);
        expect(lastdayCalls()[0].trigger.date.getTime()).toBe(t0 + 10 * 60_000 + 60_000);
    });

    it('a reminder with its own time ahead is never recorded: a normal run is exactly as before', async () => {
        await scheduleAccessReminders(grant, end - 13 * 24 * H);
        await scheduleAccessReminders(grant, end - 12 * 24 * H);
        const all = (mockSchedule.mock.calls as unknown as [Call][]).map(c => c[0]);
        expect(all.filter(c => c.identifier.endsWith(':lastday'))).toHaveLength(2);
        expect(await AsyncStorage.getAllKeys()).toEqual([]);
    });

    it('cancelling the reminders (sign-out, a purchase) forgets the record too', async () => {
        await scheduleAccessReminders(grant, t0);
        expect((await AsyncStorage.getAllKeys()).length).toBe(1);
        await cancelAccessReminders();
        expect(await AsyncStorage.getAllKeys()).toEqual([]);
    });
});
