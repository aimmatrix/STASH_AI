// __tests__/goalEvents.test.ts
//
// The event card leads with one number — "£15/week to make it" — and the user
// acts on it. These tests pin that number and the two rules around it: the
// creation default (HIGH inside 8 weeks) and the behind-pace flag that switches
// the copy to "£22/week now — or trim the target?".

// computeEventPace reaches paydayLogic for date parsing, which imports
// expo-calendar and blows up loading expo-modules-core under jest.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { computeEventPace } from '../lib/goalDeadlines';
import {
    coerceGoalKind,
    eventCountdownParts,
    EVENT_HIGH_PRIORITY_WEEKS,
    defaultPriorityForEvent,
    EVENT_TEMPLATES,
    getEventTemplate,
    isEventGoal,
    isGoalKind,
    isMissingEventColumn,
    isUnsupportedGoalKind,
    isWishlistGoal,
    isWishlistKindUnavailable,
    nextChristmas,
    resetEventColumnAvailability,
    weeksOutBand,
} from '../lib/goalEvents';

const DAY = 24 * 60 * 60 * 1000;

/** Local `YYYY-MM-DD` for a date `days` from `from` — target_date is a DATE column. */
function dateStr(days: number, from: Date = new Date('2026-07-28T09:00:00')): string {
    const d = new Date(from.getTime() + days * DAY);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const NOW = new Date('2026-07-28T09:00:00');

describe('computeEventPace — the weekly number', () => {
    it('divides what is left by the weeks left', () => {
        // Reading Fest: 24 days out, £180 of £240 saved → £60 over 4 weeks.
        const pace = computeEventPace(
            {
                target_amount: 240,
                current_amount: 180,
                target_date: dateStr(24),
                currency_code: 'GBP',
            },
            NOW,
        );

        expect(pace.daysLeft).toBe(24);
        expect(pace.weeksLeft).toBe(4);
        expect(pace.remaining).toBe(60);
        expect(pace.perWeek).toBe(15);
        expect(pace.showWeekly).toBe(true);
        expect(pace.funded).toBe(false);
        expect(pace.passed).toBe(false);
    });

    it('drops the weekly number as contributions land', () => {
        const base = { target_amount: 240, target_date: dateStr(24), currency_code: 'GBP' };

        const before = computeEventPace({ ...base, current_amount: 180 }, NOW);
        const after = computeEventPace({ ...base, current_amount: 200 }, NOW);

        expect(after.perWeek).toBeLessThan(before.perWeek);
        expect(after.perWeek).toBe(10);
    });

    it('rounds to the currency minor unit rather than printing float noise', () => {
        const pace = computeEventPace(
            { target_amount: 100, current_amount: 0, target_date: dateStr(21), currency_code: 'GBP' },
            NOW,
        );
        // 100 / 3 weeks = 33.333… → 33.33, not 33.33333333333333.
        expect(pace.perWeek).toBe(33.33);
    });

    it('never divides by zero in the final week — floors the divisor at one week', () => {
        const pace = computeEventPace(
            { target_amount: 100, current_amount: 40, target_date: dateStr(3), currency_code: 'GBP' },
            NOW,
        );

        expect(pace.weeksLeft).toBe(1);
        expect(pace.perWeek).toBe(60);
        // Inside a week a per-week figure is misleading — the card shows the
        // flat remaining amount instead.
        expect(pace.showWeekly).toBe(false);
    });

    it('treats the event day itself as zero days left, not passed', () => {
        const pace = computeEventPace(
            { target_amount: 100, current_amount: 100, target_date: dateStr(0), currency_code: 'GBP' },
            NOW,
        );

        expect(pace.daysLeft).toBe(0);
        expect(pace.passed).toBe(false);
        expect(pace.funded).toBe(true);
    });

    it('reports passed once the date is behind us, with no weekly number', () => {
        const pace = computeEventPace(
            { target_amount: 100, current_amount: 60, target_date: dateStr(-2), currency_code: 'GBP' },
            NOW,
        );

        expect(pace.passed).toBe(true);
        expect(pace.perWeek).toBe(0);
        expect(pace.showWeekly).toBe(false);
        expect(pace.remaining).toBe(40);
    });

    it('asks for nothing more once the event is funded', () => {
        const pace = computeEventPace(
            { target_amount: 100, current_amount: 120, target_date: dateStr(14), currency_code: 'GBP' },
            NOW,
        );

        expect(pace.funded).toBe(true);
        expect(pace.remaining).toBe(0);
        expect(pace.perWeek).toBe(0);
        expect(pace.percentage).toBe(100);
    });

    it('renders a dateless or targetless event without throwing', () => {
        expect(computeEventPace({ target_amount: 100, current_amount: 0 }, NOW).weeksLeft).toBe(0);
        expect(
            computeEventPace({ target_amount: 0, current_amount: 0, target_date: dateStr(30) }, NOW).perWeek,
        ).toBe(0);
        expect(
            computeEventPace({ target_amount: 100, current_amount: 0, target_date: 'not-a-date' }, NOW).perWeek,
        ).toBe(0);
    });
});

describe('computeEventPace — behind pace', () => {
    const created = new Date(NOW.getTime() - 28 * DAY).toISOString(); // 4 weeks ago
    const target_date = dateStr(28); // 4 weeks ahead → halfway through

    it('flags an event saving below the line from creation to the date', () => {
        const pace = computeEventPace(
            { target_amount: 200, current_amount: 40, target_date, created_at: created, currency_code: 'GBP' },
            NOW,
        );
        // Halfway through, £100 expected, £40 saved.
        expect(pace.behind).toBe(true);
        expect(pace.perWeek).toBe(40);
    });

    it('does not flag an event that is on or ahead of the line', () => {
        const onTrack = computeEventPace(
            { target_amount: 200, current_amount: 100, target_date, created_at: created, currency_code: 'GBP' },
            NOW,
        );
        const ahead = computeEventPace(
            { target_amount: 200, current_amount: 160, target_date, created_at: created, currency_code: 'GBP' },
            NOW,
        );

        expect(onTrack.behind).toBe(false);
        expect(ahead.behind).toBe(false);
    });

    it('stays quiet when there is no creation date to compare against', () => {
        const pace = computeEventPace(
            { target_amount: 200, current_amount: 0, target_date, currency_code: 'GBP' },
            NOW,
        );
        expect(pace.behind).toBe(false);
    });

    it('never calls a funded event behind', () => {
        const pace = computeEventPace(
            { target_amount: 200, current_amount: 200, target_date, created_at: created, currency_code: 'GBP' },
            NOW,
        );
        expect(pace.behind).toBe(false);
    });
});

describe('defaultPriorityForEvent', () => {
    it('is HIGH inside eight weeks', () => {
        expect(defaultPriorityForEvent(dateStr(1), NOW)).toBe('high');
        expect(defaultPriorityForEvent(dateStr(EVENT_HIGH_PRIORITY_WEEKS * 7), NOW)).toBe('high');
    });

    it('is MEDIUM beyond eight weeks', () => {
        expect(defaultPriorityForEvent(dateStr(EVENT_HIGH_PRIORITY_WEEKS * 7 + 1), NOW)).toBe('medium');
        expect(defaultPriorityForEvent(dateStr(300), NOW)).toBe('medium');
    });

    it('is MEDIUM with no date, and HIGH for a date already past', () => {
        expect(defaultPriorityForEvent(null, NOW)).toBe('medium');
        expect(defaultPriorityForEvent(dateStr(-3), NOW)).toBe('high');
    });
});

describe('templates and kind', () => {
    it('offers the six templates, only custom without a pre-filled name', () => {
        expect(EVENT_TEMPLATES.map((t) => t.id)).toEqual([
            'festival', 'holiday', 'birthday', 'christmas', 'uni_move_in', 'custom',
        ]);
        EVENT_TEMPLATES.forEach((t) => {
            expect(t.emoji).toBeTruthy();
            if (t.id !== 'custom') expect(t.defaultName).toBeTruthy();
        });
        expect(getEventTemplate('festival').emoji).toBe('🎪');
    });

    it('falls back to custom for an unknown template id', () => {
        expect(getEventTemplate('nope' as never).id).toBe('custom');
    });

    it('points Christmas at the next 25 December', () => {
        expect(nextChristmas(new Date('2026-07-28T09:00:00')).toDateString())
            .toBe(new Date(2026, 11, 25).toDateString());
        expect(nextChristmas(new Date('2026-12-26T09:00:00')).toDateString())
            .toBe(new Date(2027, 11, 25).toDateString());
    });

    it('reads anything unrecognised as a plain goal', () => {
        expect(coerceGoalKind('event')).toBe('event');
        expect(coerceGoalKind(undefined)).toBe('goal');
        expect(coerceGoalKind('festival')).toBe('goal');
        expect(isEventGoal({ kind: 'event' })).toBe(true);
        expect(isEventGoal({})).toBe(false);
        expect(isEventGoal(null)).toBe(false);
    });

    it('bands weeks-out instead of shipping the exact date', () => {
        expect(weeksOutBand(dateStr(7), NOW)).toBe('0-2');
        expect(weeksOutBand(dateStr(30), NOW)).toBe('3-8');
        expect(weeksOutBand(dateStr(120), NOW)).toBe('9-26');
        expect(weeksOutBand(dateStr(400), NOW)).toBe('27+');
        expect(weeksOutBand(null, NOW)).toBe('none');
    });
});

describe('countdown copy', () => {
    it('never says "1 days" — the singular cases get their own words', () => {
        expect(eventCountdownParts(0)).toEqual({ text: 'Today', count: null });
        expect(eventCountdownParts(1)).toEqual({ text: 'Tomorrow', count: null });
        expect(eventCountdownParts(-1)).toEqual({ text: 'Yesterday', count: null });
    });

    it('counts plural days in both directions', () => {
        expect(eventCountdownParts(24)).toEqual({ text: 'days', count: 24 });
        expect(eventCountdownParts(-3)).toEqual({ text: 'days ago', count: 3 });
    });
});

describe('pre-migration tolerance', () => {
    beforeEach(resetEventColumnAvailability);

    it('recognises a missing kind/archived_at column', () => {
        expect(isMissingEventColumn({ code: '42703', message: 'column goals.kind does not exist' })).toBe(true);
        expect(isMissingEventColumn({ code: 'PGRST204', message: "Could not find the 'archived_at' column" })).toBe(true);
    });

    it('does not swallow unrelated errors', () => {
        expect(isMissingEventColumn(null)).toBe(false);
        expect(isMissingEventColumn({ code: '42703', message: 'column goals.priority does not exist' })).toBe(false);
        expect(isMissingEventColumn({ code: '23502', message: 'null value in column kind' })).toBe(false);
    });
});

// ── Wishlist kind (20260729150000) ───────────────────────────────────────────

describe('wishlist kind', () => {
    beforeEach(() => resetEventColumnAvailability());

    it('is a recognised kind', () => {
        expect(isGoalKind('wishlist')).toBe(true);
        expect(coerceGoalKind('wishlist')).toBe('wishlist');
        expect(isWishlistGoal({ kind: 'wishlist' })).toBe(true);
        expect(isWishlistGoal({ kind: 'event' })).toBe(false);
        expect(isWishlistGoal({ kind: 'goal' })).toBe(false);
        expect(isWishlistGoal(null)).toBe(false);
    });

    it('does not disturb the existing kinds', () => {
        expect(isEventGoal({ kind: 'event' })).toBe(true);
        expect(isEventGoal({ kind: 'wishlist' })).toBe(false);
        expect(coerceGoalKind('nonsense')).toBe('goal');
    });

    it('item_note rides the missing-column fallback', () => {
        // Arrives in the same user-applied migration, so it degrades the same way.
        expect(isMissingEventColumn({ code: 'PGRST204', message: "Could not find the 'item_note' column of 'goals'" })).toBe(true);
    });
});

describe('isUnsupportedGoalKind', () => {
    beforeEach(() => resetEventColumnAvailability());

    // THE case that actually ships: `kind` exists (20260728150000 applied) but
    // its CHECK predates 'wishlist'. Postgres raises 23514, not 42703, so the
    // missing-column path never fires — and unhandled this breaks goal creation
    // outright rather than merely losing the wishlist framing.
    it('recognises a check violation on kind', () => {
        expect(isUnsupportedGoalKind({
            code: '23514',
            message: 'new row for relation "goals" violates check constraint "goals_kind_check"',
        })).toBe(true);
    });

    it('latches so the retry happens once per process', () => {
        expect(isWishlistKindUnavailable()).toBe(false);
        isUnsupportedGoalKind({ code: '23514', message: 'violates check constraint "goals_kind_check"' });
        expect(isWishlistKindUnavailable()).toBe(true);
    });

    it('ignores unrelated check violations and other error codes', () => {
        // A check violation on some OTHER column must not silently rewrite kind.
        expect(isUnsupportedGoalKind({
            code: '23514',
            message: 'violates check constraint "goal_contributions_amount_check"',
        })).toBe(false);
        expect(isUnsupportedGoalKind({ code: '42703', message: 'column "kind" does not exist' })).toBe(false);
        expect(isUnsupportedGoalKind(null)).toBe(false);
        expect(isUnsupportedGoalKind(undefined)).toBe(false);
    });

    it('is distinct from the missing-column check', () => {
        const checkViolation = { code: '23514', message: 'violates check constraint "goals_kind_check"' };
        expect(isMissingEventColumn(checkViolation)).toBe(false);
        expect(isUnsupportedGoalKind(checkViolation)).toBe(true);
    });
});
