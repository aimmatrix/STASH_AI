import { translateUiString } from './i18n/translationStore';
// lib/calendarMarks.ts
// Pure layout and marker logic for the payday calendar's month grid.
//
// Kept free of React and react-native imports so it can be unit-tested
// directly — the day maths (month padding, dot priority, screen-reader labels)
// is where the bugs live, not in the JSX.

import { parseLocalDate } from '../utils/paydayLogic';

/**
 * The kinds of event a single day can carry. `today` is rendered as a ring
 * around the date number rather than a dot, and `default` is a no-op kept for
 * callers that want to say "nothing here" explicitly.
 */
export type MarkKind = 'payday' | 'intended' | 'goal' | 'event' | 'subscription' | 'today' | 'default';

/** Marks keyed by `YYYY-MM-DD`, as produced by `toDateString`. */
export type MarkMap = Record<string, MarkKind[]>;

export interface MonthCell {
    date: Date;
    /** True for the leading/trailing days borrowed from the adjacent months. */
    outside: boolean;
}

/**
 * Dots are drawn in this order and capped at MAX_DOTS, so a crowded day shows
 * its most consequential events first. Money arriving outranks money leaving.
 */
// Events rank above plain goal deadlines: an event is a fixed date in the real
// world (the festival happens whether you saved or not), a goal deadline is a
// target the user set and can move.
export const DOT_PRIORITY: MarkKind[] = ['payday', 'event', 'goal', 'subscription', 'intended'];

export const MAX_DOTS = 3;

/**
 * Lay out a calendar month as whole weeks, Sunday-first.
 *
 * The grid is padded at both ends with days from the neighbouring months so
 * every row holds exactly seven cells; those padding days are flagged
 * `outside` and rendered dimmed.
 */
export function buildMonthCells(viewMonth: Date): MonthCell[] {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const cells: MonthCell[] = [];

    // Leading padding: back up to the Sunday on or before the 1st.
    const leading = new Date(year, month, 1).getDay();
    for (let i = leading; i > 0; i--) {
        cells.push({ date: new Date(year, month, 1 - i), outside: true });
    }

    // Day 0 of the following month is the last day of this one.
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
        cells.push({ date: new Date(year, month, d), outside: false });
    }

    // Trailing padding: fill out the final week.
    let trailing = 1;
    while (cells.length % 7 !== 0) {
        cells.push({ date: new Date(year, month + 1, trailing++), outside: true });
    }

    return cells;
}

/**
 * Pick the dots to draw for a day, in priority order and capped.
 *
 * `today` and `default` never become dots — today is shown as a ring, and
 * default means nothing happened.
 */
export function selectDots(kinds: MarkKind[] | undefined): MarkKind[] {
    if (!kinds || kinds.length === 0) return [];
    const present = new Set(kinds);
    return DOT_PRIORITY.filter((k) => present.has(k)).slice(0, MAX_DOTS);
}

/**
 * Build the VoiceOver label for a day: the date, then everything happening on
 * it. Without this a screen reader reads a bare number and the dots are
 * invisible.
 */
export function describeDay(dateStr: string, kinds: MarkKind[], language = 'en-GB'): string {
    const label = parseLocalDate(dateStr).toLocaleDateString(language, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    });
    const unique = Array.from(new Set(kinds.filter((k) => k !== 'default')));
    if (unique.length === 0) return label;
    const parts = unique
        .map((kind) => {
            switch (kind) {
                case 'payday':
                    return 'payday';
                case 'intended':
                    return 'intended payday';
                case 'goal':
                    return 'goal deadline';
                case 'event':
                    return 'event';
                case 'subscription':
                    return 'subscription billing';
                case 'today':
                    return 'today';
                default:
                    return '';
            }
        })
        .filter(Boolean).map(part => {
            if (language.startsWith('en')) return part;
            const source: Record<string, string> = { payday: 'Payday', 'intended payday': 'Intended', 'goal deadline': 'Goal deadline', event: 'Event', 'subscription billing': 'Subscription', today: 'Today' };
            return translateUiString(source[part] ?? part);
        });
    return `${label}, ${parts.join(', ')}`;
}
