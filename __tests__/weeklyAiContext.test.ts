/**
 * 2026-10-06 — the AI surfaces know the week. Atlas (text and voice), Solon, the chat
 * context and the Whisper card all describe the home hero's WEEKLY figure as the safe to
 * spend, and keep the daily figure as today's slice. Unknown is left OUT, never a fake £0.
 */
import fs from 'fs';
import path from 'path';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

import { buildStandardPrompt } from '../lib/aiWhisperPrompt';
import { buildWeeklyFigure, weeklyAiFigures, weeklyAiLine, weeklyPayload } from '../lib/weeklySafeToSpend';

const week = (today: number, over: Partial<Parameters<typeof buildWeeklyFigure>[0]> = {}) => buildWeeklyFigure({
    poolNow: 690, spreadDays: 21, elapsed: 3, todaySpending: today, spentBeforeToday: 30,
    window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 17 }, ...over,
});
const src = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const money = (n: number) => `£${n.toFixed(2)}`;

describe('weeklyAiFigures', () => {
    it('plain numbers, never negative: how far over is its own field', () => {
        expect(weeklyAiFigures(week(20))).toMatchObject({ left: 160, allowance: 210, spent: 50, daysLeft: 4, averagePerDay: 40, ends: 'sunday', status: 'left', over: 0, nextWeekStartsAt: null });
        const over = weeklyAiFigures(week(250))!;
        expect(over).toMatchObject({ left: 0, status: 'over', over: 70 });
        expect(over.nextWeekStartsAt).toBeGreaterThan(0);
        expect(weeklyAiFigures(week(180))).toMatchObject({ left: 0, status: 'nothing_left' });
    });

    it('no allowance (or no figure at all) is null, never a fake £0', () => {
        expect(weeklyAiFigures(null)).toBeNull();
        expect(weeklyAiFigures(undefined)).toBeNull();
        const none = buildWeeklyFigure({ poolNow: 0, spreadDays: 12, elapsed: 3, todaySpending: 0, spentBeforeToday: 80, window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 5 } });
        expect(weeklyAiFigures(none)).toBeNull();
    });

    it('a week cut short by payday says payday', () => {
        expect(weeklyAiFigures(week(20, { window: { daysLeft: 3, endsAtPayday: true, cycleDaysAfter: 0 } }))!.ends).toBe('payday');
    });
});

describe('weeklyAiLine (context text for the model)', () => {
    it('says what is left, of what, and a daily average; the last day does not', () => {
        expect(weeklyAiLine(weeklyAiFigures(week(20))!, money)).toBe("£160.00 left of this week's £210.00 allowance, about £40.00 a day until Sunday");
        const last = weeklyAiFigures(week(20, { window: { daysLeft: 1, endsAtPayday: false, cycleDaysAfter: 17 } }))!;
        expect(weeklyAiLine(last, money)).toMatch(/, and today is the last day of the week$/);
    });

    it('over says how far and what next week starts at; nothing left says so', () => {
        expect(weeklyAiLine(weeklyAiFigures(week(250))!, money)).toMatch(/^£70\.00 OVER this week's £210\.00 allowance; next week starts at £\d+\.\d{2}$/);
        expect(weeklyAiLine(weeklyAiFigures(week(180))!, money)).toBe("nothing left of this week's £210.00 allowance");
    });
});

describe('Atlas payload (weeklyPayload, spread into lib/gemini_v2.ts)', () => {
    it('formats the week like every other money field and names the status in words', () => {
        expect(weeklyPayload(weeklyAiFigures(week(20)), '£', 2)).toEqual({
            safe_to_spend_week: { left: '£160.00', of: '£210.00', spent: '£50.00', status: 'left', days_left: 4, ends: 'Sunday', average_per_day: '£40.00' },
        });
        const over = weeklyPayload(weeklyAiFigures(week(250)), '£', 2).safe_to_spend_week as Record<string, unknown>;
        expect(over).toMatchObject({ left: '£0.00', status: 'over', over_by: '£70.00' });
        expect(over.next_week_starts_at).toMatch(/^£\d+\.\d{2}$/);
        expect(over).not.toHaveProperty('average_per_day');
    });

    it('unknown is left OUT of the payload', () => {
        expect(weeklyPayload(null, '£', 2)).toEqual({});
        expect(weeklyPayload(undefined, '£', 2)).toEqual({});
    });

    it('every Atlas builder carries it and the call spreads it into the model payload', () => {
        expect(src('lib/gemini_v2.ts')).toContain('...weeklyPayload(context.safe_to_spend_week, cs, moneyDp),');
        expect(src('lib/atlasContext.ts')).toContain('safe_to_spend_week: weeklyAiFigures(derivedSafe?.weekly),');
        const assistant = src('app/assistant/[id].tsx');
        expect(assistant).toContain('const safeToSpendWeek = weeklyAiFigures(derivedSafe?.weekly);');
        expect(assistant).toContain('safe_to_spend_week: context!.safeToSpendWeek ?? null,');
        // null when the bills could not be read or converted (review R2): no week is invented.
        expect(src('hooks/useChatContext.ts')).toContain('setSafeWeek(derivedSafe ? weeklyAiFigures(derivedSafe.weekly) : null);');
    });

    it('the server prompt teaches the field: the home screen headline, today stays the purchase-check slice', () => {
        const prompt = src('supabase/functions/_shared/atlasPrompt.ts');
        expect(prompt).toContain('"safe_to_spend_week" — the user\'s WEEKLY safe to spend');
        expect(prompt).toContain('"over_by"');
        expect(prompt).toContain('and for any purchase check, COMPARE against this number');
    });

    it('the Whisper server prompt tells weekly from today, and an older client\'s label is still relabelled', () => {
        const whisper = src('supabase/functions/_shared/whisperPrompt.ts');
        expect(whisper).toContain('A "Weekly safe to spend" line is THIS WEEK');
        expect(whisper).toContain('/^(-?\\s*)Safe to spend this week:/i,');
    });

    it('the persona tells users where "Why this number" now is: the line under the number', () => {
        expect(src('supabase/functions/_shared/personaCore.ts')).toContain('tap the line under the safe-to-spend number on the Dashboard, open Why this number');
    });
});

describe('Whisper card', () => {
    const input = {
        weeklyAllowance: 100, weeklySpending: 40, weekProgress: 40, safeToSpend: 12, totalLocked: 0, dayOfWeek: 'Thursday',
        categoryBreakdown: 'Food: 10', goalsContext: '', recentTransactions: [], currencySymbol: '£', currencyCode: 'GBP',
    };

    it('carries the week as the safe to spend and the daily figure as today\'s slice', () => {
        const { context } = buildStandardPrompt({ ...input, weekly: weeklyAiFigures(week(20)) });
        expect(context).toContain("Weekly safe to spend (the figure on the home screen): £160.00 left of this week's £210.00 allowance, about £40.00 a day until Sunday");
        expect(context).toContain("Left of today's allowance: £12.00");
        // The legacy label an older server relabels as TODAY's money is NOT used for the weekly figure.
        expect(context).not.toMatch(/Safe to spend this week:/);
    });

    it('without a weekly figure (a runway hero) it is the message it always was', () => {
        const { context } = buildStandardPrompt(input);
        expect(context).toContain('Safe to spend this week: £12.00');
        expect(context).not.toContain('Weekly safe to spend');
    });
});
