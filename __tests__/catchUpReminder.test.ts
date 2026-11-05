/**
 * lib/catchUpReminder.ts (slice R): the pure slot rules. Zone pinned to
 * Europe/London so the late-March and late-October clock changes are real.
 */
import {
    CATCH_UP_CONTENT_VERSION,
    CATCH_UP_DAILY_WINDOW_DAYS,
    CATCH_UP_REMINDER_ACTION,
    CATCH_UP_WEEKLY_WINDOW,
    catchUpReminderWords,
    catchUpSlots,
    isoWeekdayOf,
    slotIsCurrent,
    type CatchUpSlotInput,
} from '../lib/catchUpReminder';
import { weekDayKeys } from '../lib/catchUp/days';

process.env.TZ = 'Europe/London';

const keysOf = (now: Date) => weekDayKeys(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
const base = (now: Date, over: Partial<CatchUpSlotInput> = {}): CatchUpSlotInput => ({
    cadence: 'daily', hour: 20, minute: 30, now, creditedToday: false, creditedThisWeek: false, thisWeekKeys: keysOf(now), ...over,
});

describe('process zone', () => {
    it('is Europe/London (the DST cases below mean nothing otherwise)', () => {
        expect(new Date(2027, 2, 28, 12).getTimezoneOffset()).toBe(-60);
        expect(new Date(2027, 0, 15, 12).getTimezoneOffset()).toBe(0);
    });
});

describe('daily slots', () => {
    const now = new Date(2026, 9, 20, 12, 0); // Tue 20 Oct 2026

    it('schedules today and the next 13 days at the chosen time', () => {
        const slots = catchUpSlots(base(now));
        expect(slots).toHaveLength(CATCH_UP_DAILY_WINDOW_DAYS);
        expect(slots[0].dayKey).toBe('2026-10-20');
        expect(slots.every(s => s.date.getHours() === 20 && s.date.getMinutes() === 30)).toBe(true);
    });

    it('leaves today out once today is credited, keeps tomorrow on', () => {
        const slots = catchUpSlots(base(now, { creditedToday: true }));
        expect(slots[0].dayKey).toBe('2026-10-21');
        expect(slots).toHaveLength(CATCH_UP_DAILY_WINDOW_DAYS - 1);
    });

    it('never schedules a slot whose time has passed (no burst after the fact)', () => {
        const late = new Date(2026, 9, 20, 21, 0);
        expect(catchUpSlots(base(late))[0].dayKey).toBe('2026-10-21');
        const exactly = new Date(2026, 9, 20, 20, 30, 0, 0);
        expect(catchUpSlots(base(exactly))[0].dayKey).toBe('2026-10-21');
    });

    it('keeps the wall-clock time across the autumn clock change (Sun 25 Oct 2026)', () => {
        const slots = catchUpSlots(base(new Date(2026, 9, 22, 12, 0)));
        const days = slots.map(s => s.dayKey);
        expect(days).toContain('2026-10-25');
        expect(days).toContain('2026-10-26');
        expect(slots.every(s => s.date.getHours() === 20 && s.date.getMinutes() === 30)).toBe(true);
        const sat = slots.find(s => s.dayKey === '2026-10-24')!;
        const mon = slots.find(s => s.dayKey === '2026-10-26')!;
        // 48 calendar hours + the extra hour the clocks went back.
        expect((mon.date.getTime() - sat.date.getTime()) / 3_600_000).toBe(49);
    });

    it('keeps the wall-clock time across the spring clock change (Sun 28 Mar 2027)', () => {
        const slots = catchUpSlots(base(new Date(2027, 2, 26, 12, 0)));
        expect(slots.every(s => s.date.getHours() === 20 && s.date.getMinutes() === 30)).toBe(true);
        const sat = slots.find(s => s.dayKey === '2027-03-27')!;
        const mon = slots.find(s => s.dayKey === '2027-03-29')!;
        expect((mon.date.getTime() - sat.date.getTime()) / 3_600_000).toBe(47);
    });
});

describe('weekly slots', () => {
    // Wednesday 21 October 2026, noon.
    const now = new Date(2026, 9, 21, 12, 0);

    it('picks the chosen weekday: the next occurrence, then every 7 days', () => {
        const slots = catchUpSlots(base(now, { cadence: 'weekly', weekday: 5 })); // Friday
        expect(slots).toHaveLength(CATCH_UP_WEEKLY_WINDOW);
        expect(slots[0].dayKey).toBe('2026-10-23');
        expect(slots.every(s => isoWeekdayOf(s.date) === 5)).toBe(true);
        expect(slots.every(s => s.date.getHours() === 20 && s.date.getMinutes() === 30)).toBe(true);
    });

    it('today counts when the slot is still to come, and rolls a week when it has passed', () => {
        expect(catchUpSlots(base(now, { cadence: 'weekly', weekday: 3 }))[0].dayKey).toBe('2026-10-21');
        const late = new Date(2026, 9, 21, 22, 0);
        expect(catchUpSlots(base(late, { cadence: 'weekly', weekday: 3 }))[0].dayKey).toBe('2026-10-28');
    });

    it('a credited week leaves out this week’s slot only', () => {
        const slots = catchUpSlots(base(now, { cadence: 'weekly', weekday: 5, creditedThisWeek: true }));
        expect(slots[0].dayKey).toBe('2026-10-30');
        expect(slots).toHaveLength(CATCH_UP_WEEKLY_WINDOW - 1);
    });

    it('a Sunday reminder is in the same Monday-Sunday week as a Monday check-in, so it is suppressed; the next Sunday is not', () => {
        // Monday 19 Oct credited; reminder Sunday 25 Oct is the SAME Monday-Sunday week: suppressed.
        const monday = new Date(2026, 9, 19, 9, 0);
        const slots = catchUpSlots(base(monday, { cadence: 'weekly', weekday: 7, creditedThisWeek: true }));
        expect(slots[0].dayKey).toBe('2026-11-01');
        // Uncredited: the Sunday slot is on.
        expect(catchUpSlots(base(monday, { cadence: 'weekly', weekday: 7 }))[0].dayKey).toBe('2026-10-25');
    });

    it('keeps the chosen wall-clock time across both clock changes (Saturday 20:30)', () => {
        const autumn = catchUpSlots(base(new Date(2026, 9, 21, 12, 0), { cadence: 'weekly', weekday: 6 }));
        expect(autumn.map(s => s.dayKey).slice(0, 3)).toEqual(['2026-10-24', '2026-10-31', '2026-11-07']);
        expect(autumn.every(s => s.date.getHours() === 20 && s.date.getMinutes() === 30)).toBe(true);
        // 24 Oct 20:30 BST -> 31 Oct 20:30 GMT is 7 days + 1 hour.
        expect((autumn[1].date.getTime() - autumn[0].date.getTime()) / 3_600_000).toBe(169);

        const spring = catchUpSlots(base(new Date(2027, 2, 22, 12, 0), { cadence: 'weekly', weekday: 6 }));
        expect(spring.map(s => s.dayKey).slice(0, 2)).toEqual(['2027-03-27', '2027-04-03']);
        expect(spring.every(s => s.date.getHours() === 20 && s.date.getMinutes() === 30)).toBe(true);
        expect((spring[1].date.getTime() - spring[0].date.getTime()) / 3_600_000).toBe(167);
    });

    it('a time inside the spring gap still lands on its own day', () => {
        const slots = catchUpSlots(base(new Date(2027, 2, 22, 12, 0), { cadence: 'weekly', weekday: 7, hour: 1, minute: 30 }));
        expect(slots[0].dayKey).toBe('2027-03-28');
    });
});

describe('words', () => {
    it('are generic: no money amount, no currency symbol, no digits', () => {
        for (const cadence of ['daily', 'weekly'] as const) {
            const { title, body } = catchUpReminderWords(cadence);
            expect(`${title} ${body}`).not.toMatch(/[0-9£$€]/);
        }
    });
    it('are not the balance reminder’s', () => {
        expect(catchUpReminderWords('daily').title).not.toBe('What’s in your account now?');
    });
});

describe('slotIsCurrent', () => {
    const date = new Date(2026, 9, 21, 20, 30);
    const words = catchUpReminderWords('daily');
    const entry = (over: object = {}) => ({
        identifier: 'x',
        content: { title: words.title, body: words.body, data: { action: CATCH_UP_REMINDER_ACTION, v: CATCH_UP_CONTENT_VERSION, cadence: 'daily' } },
        trigger: { type: 'date', value: date.getTime() },
        ...over,
    });
    const want = { cadence: 'daily' as const, words, date };

    it('accepts a matching slot', () => expect(slotIsCurrent(entry(), want)).toBe(true));
    it('rejects the balance reminder’s payload', () => {
        expect(slotIsCurrent(entry({ content: { title: 'What’s in your account now?', body: 'Update it in 5 seconds.', data: { action: 'scan_expenses', v: 3 } } }), want)).toBe(false);
    });
    it('rejects another cadence or version', () => {
        expect(slotIsCurrent(entry({ content: { ...entry().content, data: { action: 'catch_up', v: 4, cadence: 'weekly' } } }), want)).toBe(false);
        expect(slotIsCurrent(entry({ content: { ...entry().content, data: { action: 'catch_up', v: 3, cadence: 'daily' } } }), want)).toBe(false);
    });
    it('rejects a fire time that moved (travel, or a changed time)', () => {
        expect(slotIsCurrent(entry({ trigger: { type: 'date', value: date.getTime() + 3_600_000 } }), want)).toBe(false);
    });
    it('does not treat an unreadable trigger, title or body as a mismatch', () => {
        expect(slotIsCurrent(entry({ trigger: undefined }), want)).toBe(true);
        expect(slotIsCurrent(entry({ content: { data: entry().content.data } }), want)).toBe(true);
    });
});
