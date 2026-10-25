/**
 * __tests__/firstUseAha.test.ts
 *
 * The day-1 aha's "before" figure (F6): lib/plan/firstUseAha.ts says nothing unless the figure was taken
 * on the same LOCAL calendar day as the first action (the plan's number drifts as days pass), and
 * lib/plan/firstUse.ts snapshotDailyBefore re-takes it until a first action exists.
 *
 * Europe/London on purpose: the UK clocks go back at 02:00 on 25 Oct 2026, so that local day is 25 hours long
 * and a UTC day is not a local day on either side of it. The offsets are asserted, not assumed.
 */
process.env.TZ = 'Europe/London';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { readFirstUse, snapshotDailyBefore, updateFirstUse } from '../lib/plan/firstUse';
import { ahaNumbers, type AhaInput } from '../lib/plan/firstUseAha';

const MIN = 60_000;
const at = (iso: string) => Date.parse(iso);
const input = (before: string | null | undefined, actionAt: string, over: Partial<AhaInput> = {}): AhaInput => ({
    dailyBefore: 33.28,
    dailyBeforeAt: before,
    dailyAfter: 30.1,
    kind: 'estimate',
    action: { count: 3, alreadyCounted: 0, at: actionAt },
    now: at(actionAt) + 10 * MIN,
    ...over,
});

describe('the clock these tests rely on', () => {
    it('is Europe/London, with a 25-hour day on 25 Oct 2026', () => {
        const offsetMinutes = (iso: string) => 0 - new Date(iso).getTimezoneOffset();
        expect(offsetMinutes('2026-10-24T12:00:00Z')).toBe(60);  // BST
        expect(offsetMinutes('2026-10-26T12:00:00Z') + 0).toBe(0);   // GMT
        const day = (y: number, m: number, d: number) => new Date(y, m, d + 1).getTime() - new Date(y, m, d).getTime();
        expect(day(2026, 9, 25) / 3_600_000).toBe(25);
        expect(day(2026, 9, 24) / 3_600_000).toBe(24);
    });
});

describe('ahaNumbers: the "before" must be from the action\'s own local day', () => {
    it('a figure taken earlier the same local day is the before', () => {
        expect(ahaNumbers(input('2026-10-23T09:00:00.000Z', '2026-10-23T11:30:00.000Z'))).toEqual({ before: 33.28, after: 30.1 });
    });

    it('a figure from the day before says nothing, even only hours earlier', () => {
        // 23:30 BST on the 23rd, 00:30 BST on the 24th: one hour apart, two local days (and a single UTC day).
        expect(ahaNumbers(input('2026-10-23T22:30:00.000Z', '2026-10-23T23:30:00.000Z'))).toBeNull();
    });

    it('is judged in local days, not UTC days: 00:15 BST is the 24th locally but the 23rd in UTC', () => {
        expect(ahaNumbers(input('2026-10-23T23:05:00.000Z', '2026-10-23T23:15:00.000Z'))).toEqual({ before: 33.28, after: 30.1 });
        expect(ahaNumbers(input('2026-10-23T22:50:00.000Z', '2026-10-23T23:15:00.000Z'))).toBeNull();
    });

    it('holds across the clock change: both ends on the 25-hour day are the same day', () => {
        // 00:30 UTC is 01:30 BST (first pass); 23:00 UTC is 23:00 GMT. Both are the 25th, 22.5 hours apart in the clock.
        expect(ahaNumbers(input('2026-10-25T00:30:00.000Z', '2026-10-25T23:00:00.000Z', { now: at('2026-10-25T23:10:00.000Z') })))
            .toEqual({ before: 33.28, after: 30.1 });
    });

    it('and the day after it is a different day, wherever the offset changed', () => {
        // 23:30 GMT on the 25th vs 00:10 GMT on the 26th.
        expect(ahaNumbers(input('2026-10-25T23:30:00.000Z', '2026-10-26T00:10:00.000Z'))).toBeNull();
        // 23:30 BST on the 24th (22:30Z) vs 00:10 on the 25th (23:10Z): the clock-change night itself.
        expect(ahaNumbers(input('2026-10-24T22:30:00.000Z', '2026-10-24T23:10:00.000Z'))).toBeNull();
    });

    it.each([
        ['no time recorded for the before (it cannot be checked)', undefined],
        ['a null time', null],
        ['an unreadable time', 'not a date'],
        ['an empty time', ''],
    ])('says nothing with %s', (_name, before) => {
        expect(ahaNumbers(input(before as string | null | undefined, '2026-10-23T11:30:00.000Z'))).toBeNull();
    });

    it('keeps every earlier rule: history only, no figure, a fall of under a penny, an old action', () => {
        const same = '2026-10-23T09:00:00.000Z';
        const act = '2026-10-23T11:30:00.000Z';
        expect(ahaNumbers(input(same, act, { action: { count: 2, alreadyCounted: 2, at: act } }))).toBeNull();
        expect(ahaNumbers(input(same, act, { dailyAfter: null, kind: 'shortfall' }))).toBeNull();
        expect(ahaNumbers(input(same, act, { dailyAfter: 33.279 }))).toBeNull();
        expect(ahaNumbers(input(same, act, { now: at(act) + 25 * 60 * MIN }))).toBeNull();
    });
});

describe('snapshotDailyBefore', () => {
    const NOW = '2026-10-23T09:00:00.000Z';
    beforeEach(async () => { await AsyncStorage.clear(); });

    it('writes the figure and when it was taken, and overwrites the earlier one', async () => {
        await snapshotDailyBefore('u1', 33.28, NOW);
        expect(await readFirstUse('u1')).toMatchObject({ dailyBefore: 33.28, dailyBeforeAt: NOW });
        await snapshotDailyBefore('u1', 35, '2026-10-23T14:00:00.000Z');
        expect(await readFirstUse('u1')).toMatchObject({ dailyBefore: 35, dailyBeforeAt: '2026-10-23T14:00:00.000Z' });
    });

    it('keeps the rest of the stored state', async () => {
        await updateFirstUse('u1', { homeSeenAt: NOW, reminder: 'not_now', dismissedAt: NOW });
        await snapshotDailyBefore('u1', 20, NOW);
        expect(await readFirstUse('u1')).toMatchObject({ homeSeenAt: NOW, reminder: 'not_now', dismissedAt: NOW, dailyBefore: 20 });
    });

    it('does nothing once a first action is on disk: the "after" can never become the "before"', async () => {
        await snapshotDailyBefore('u1', 33.28, NOW);
        await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 3, alreadyCounted: 0, balanceAfter: 400, at: '2026-10-23T11:00:00.000Z' } });
        const after = await snapshotDailyBefore('u1', 30.1, '2026-10-23T11:05:00.000Z');
        expect(after).toMatchObject({ dailyBefore: 33.28, dailyBeforeAt: NOW });
        expect(await readFirstUse('u1')).toMatchObject({ dailyBefore: 33.28, dailyBeforeAt: NOW });
    });

    it('a snapshot queued behind the scanner\'s write loses the race instead of overwriting it', async () => {
        await snapshotDailyBefore('u1', 33.28, NOW);
        // Both start in the same tick: the action goes first in the queue.
        const [, snap] = await Promise.all([
            updateFirstUse('u1', { firstAction: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: '2026-10-23T11:00:00.000Z' } }),
            snapshotDailyBefore('u1', 30.1, '2026-10-23T11:00:01.000Z'),
        ]);
        expect(snap.dailyBefore).toBe(33.28);
        expect((await readFirstUse('u1')).dailyBefore).toBe(33.28);
    });

    it.each([
        ['an unusable user', '', 10, NOW],
        ['a non-finite figure', 'u1', Number.NaN, NOW],
        ['a negative figure', 'u1', -1, NOW],
        ['an unreadable time', 'u1', 10, 'soon'],
    ])('stores nothing for %s', async (_name, userId, daily, atIso) => {
        await snapshotDailyBefore(userId as string, daily as number, atIso as string);
        expect(await readFirstUse('u1')).toEqual({});
    });

    it('reads back only a real timestamp', async () => {
        await AsyncStorage.setItem('first_use_v1:u1', JSON.stringify({ dailyBefore: 20, dailyBeforeAt: 'garbage' }));
        const state = await readFirstUse('u1');
        expect(state.dailyBefore).toBe(20);
        expect(state.dailyBeforeAt).toBeUndefined();
    });
});
