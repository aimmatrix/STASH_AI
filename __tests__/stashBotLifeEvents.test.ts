/**
 * lib/stashBot/lifeEvents.ts: confirmed outcomes from the rest of the app reach Stash Bot's life,
 * per account, for ten minutes, and nothing unconfirmed or targetless does.
 */
import { DeviceEventEmitter } from 'react-native';
import { EXPENSE_LOGGED_EVENT } from '../lib/expenseLoggedEvents';
import { forgetLifeEvents, LIFE_APP_EVENT, noteGoalProgress, recentLifeEvents } from '../lib/stashBot/lifeEvents';

const T0 = Date.UTC(2026, 9, 19, 12);
beforeEach(() => forgetLifeEvents());

describe('Stash Bot life events from the app', () => {
    it('turns a confirmed goal contribution into fractions of the target', () => {
        noteGoalProgress({ userId: 'alice', goalId: 'g1', before: 40, after: 55, target: 100, at: T0 });
        expect(recentLifeEvents('alice', T0 + 1000)).toEqual([{ kind: 'goal_progress', id: 'goal:g1:5500', at: T0, goalId: 'g1', before: 0.4, after: 0.55 }]);
    });

    it('ignores a goal with no target, a withdrawal, and nonsense', () => {
        noteGoalProgress({ userId: 'alice', goalId: 'g', before: 0, after: 10, target: 0, at: T0 });
        noteGoalProgress({ userId: 'alice', goalId: 'g', before: 50, after: 40, target: 100, at: T0 });
        noteGoalProgress({ userId: 'alice', goalId: 'g', before: NaN, after: 40, target: 100, at: T0 });
        expect(recentLifeEvents('alice', T0)).toEqual([]);
    });

    it('keeps each account’s events to itself, for ten minutes', () => {
        noteGoalProgress({ userId: 'alice', goalId: 'g1', before: 40, after: 55, target: 100, at: T0 });
        expect(recentLifeEvents('bob', T0)).toEqual([]);
        expect(recentLifeEvents('alice', T0 + 11 * 60_000)).toEqual([]);
    });

    it('hears committed expenses and tells a listening screen at once', () => {
        const heard: unknown[] = [];
        const sub = DeviceEventEmitter.addListener(LIFE_APP_EVENT, (m) => heard.push(m));
        DeviceEventEmitter.emit(EXPENSE_LOGGED_EVENT, { id: 'tx1', userId: 'alice', amount: 3.2, currencySymbol: '£', entry: 'home' });
        sub.remove();
        expect(heard).toEqual([{ owner: 'alice', e: expect.objectContaining({ kind: 'expense_saved', id: 'expense:tx1', source: 'live' }) }]);
        expect(recentLifeEvents('alice', Date.now())).toHaveLength(1);
    });
});
