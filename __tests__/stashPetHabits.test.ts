import { readFileSync } from 'fs';
import { join } from 'path';
import {
    workoutEffort,
    bodyFromHabits,
    BODY_SIZES,
    bodySizeTarget,
    advanceBodySize,
    bodySizeDay,
    readBodySize,
    budgetMood,
    habitLines,
    habitReaction,
    mealsShowing,
    moodFromHabits,
    NO_HABITS,
    parseHabits,
    spendKind,
    type StashHabits,
} from '../lib/stashPet/habits';

const h = (o: Partial<StashHabits>): StashHabits => ({ ...NO_HABITS, ...o });

describe('Stash wears your spending habits', () => {
    it('reads the server counts, and nothing for an old server', () => {
        expect(parseHabits(null)).toBeNull();
        expect(parseHabits({ meals_out: 7, coffees: 'x', gym_today: true, week_days: 9 })).toMatchObject({ mealsOut: 7, coffees: 0, gymToday: true, weekDays: 7 });
    });

    it('gets rounder with eating out, and the gym works it off', () => {
        expect(bodyFromHabits(h({ mealsOut: 2 })).round).toBe(0);
        expect(bodyFromHabits(h({ mealsOut: 7 })).round).toBeCloseTo(0.18);
        expect(bodyFromHabits(h({ mealsOut: 30 })).round).toBe(0.78);
        expect(mealsShowing(h({ mealsOut: 7, gymWeek: 2 }))).toBe(4);
        expect(bodyFromHabits(h({ mealsOut: 9, gymWeek: 2 })).round).toBeLessThan(bodyFromHabits(h({ mealsOut: 9 })).round);
        expect(bodyFromHabits(h({ mealsOut: 3, gymWeek: 5 })).round).toBe(0);
    });

    it('has four distinct size bands with a gentle first step', () => {
        const counts = [0, 3, 4, 8, 9, 14, 15, 100];
        expect(counts.map(mealsOut => bodySizeTarget(h({ mealsOut })))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
        expect(new Set(BODY_SIZES.map(s => s.round)).size).toBe(4);
        expect(bodyFromHabits(h({ mealsOut: 6 })).round).toBe(0.18);
        expect(bodyFromHabits(h({ mealsOut: 100 }), 1).round).toBe(0.18);
        expect(habitLines(h({ mealsOut: 100 }), 1).find(l => l.id === 'meals')?.text).not.toContain('stuffed');
    });

    it('cannot skip sizes after an import, repeated syncs, or a long absence', () => {
        const first = advanceBodySize(undefined, 3, '2026-10-17');
        expect(first.stage).toBe(1);
        expect(advanceBodySize(first, 3, '2026-10-17')).toEqual(first);
        const next = advanceBodySize(first, 3, '2026-10-18');
        expect(next.stage).toBe(2);
        expect(advanceBodySize(next, 3, '2026-10-18')).toEqual(next);
        expect(advanceBodySize(first, 3, '2026-11-25').stage).toBe(2);
        expect(advanceBodySize(next, 3, '2026-10-19').stage).toBe(3);
        expect(advanceBodySize(next, 3, '2026-10-16')).toEqual(next);
    });

    it('shrinks one step as habits fade, and a successful workout can help today', () => {
        const large = { stage: 3 as const, changedOn: '2026-10-17' };
        expect(advanceBodySize(large, 0, '2026-10-17')).toEqual(large);
        expect(advanceBodySize(large, 0, '2026-10-18').stage).toBe(2);
        expect(advanceBodySize(large, 1, '2026-10-17', true).stage).toBe(2);
        expect(advanceBodySize(large, 3, '2026-10-17', true)).toEqual(large);
    });

    it('rejects corrupt size caches and uses the server-local day', () => {
        expect(readBodySize({ stage: 88, changedOn: '2026-10-17' })).toBeUndefined();
        expect(readBodySize({ stage: 2, changedOn: 'broken' })).toBeUndefined();
        expect(bodySizeDay('2026-10-18')).toBe('2026-10-18');
    });

    it('maps the other habits to their dials, within range', () => {
        const b = bodyFromHabits(h({ coffees: 9, shopping: 20, subs: 9, goingOut: 5, saves: 4 }));
        expect(b).toEqual({ round: 0, jitter: 1, bags: 3, pings: 5, party: 1, buff: 1 });
        expect(bodyFromHabits(null)).toEqual({ round: 0, jitter: 0, bags: 0, pings: 0, party: 0, buff: 0 });
    });

    it('is cross over budget, nervous close to it, proud under it', () => {
        expect(budgetMood(h({ weekBudget: 0, weekSpent: 500 }))).toBe('none');
        expect(budgetMood(h({ weekBudget: 100, weekSpent: 120 }))).toBe('over');
        expect(moodFromHabits(h({ weekBudget: 100, weekSpent: 120 }))).toBe('angry');
        expect(budgetMood(h({ weekBudget: 100, weekSpent: 90, weekDays: 6 }))).toBe('close');
        expect(budgetMood(h({ weekBudget: 100, weekSpent: 65, weekDays: 2 }))).toBe('close'); // well ahead of the week
        expect(budgetMood(h({ weekBudget: 100, weekSpent: 65, weekDays: 6 }))).toBe('under');
        expect(moodFromHabits(null)).toBe('happy');
    });

    it('says what it picked up, budget first, in plain words', () => {
        const lines = habitLines(h({ mealsOut: 15, coffees: 8, weekBudget: 100, weekSpent: 140, saves: 2 }));
        expect(lines.map((l) => l.id)).toEqual(['over', 'meals', 'coffee', 'saves']);
        expect(lines[1].text).toContain('stuffed');
        expect(habitLines(h({}))).toEqual([]);
        for (const l of lines) expect(l.text).not.toMatch(/\bfat\b/i); // round, full, stuffed: never "fat"
    });

    it('reacts to what changed since the last look', () => {
        expect(habitReaction(h({ weekBudget: 100, weekSpent: 90 }), h({ weekBudget: 100, weekSpent: 110 }))).toBe('cross');
        expect(habitReaction(h({ mealsOut: 3 }), h({ mealsOut: 4 }))).toBe('munch');
        expect(habitReaction(h({ saves: 1 }), h({ saves: 2 }))).toBe('flex');
        expect(habitReaction(h({}), h({}))).toBeNull();
        expect(habitReaction(null, h({ mealsOut: 9 }))).toBeNull();
    });

    // Same cases as scripts/audit/stash-pet-habits-smoke.mjs runs against public.stash_pet_spend_kind.
    it('sorts spending the same way the server does', () => {
        expect(spendKind('Food', 'Deliveroo', null, 24)).toBe('meal_out');
        expect(spendKind('Other', "McDonald's", null, 7)).toBe('meal_out');
        expect(spendKind('Food', 'Tesco', null, 12)).toBe('groceries');
        expect(spendKind('Food', null, 'lunch', 9)).toBe('meal_out');
        expect(spendKind('Food', null, null, 64)).toBe('groceries');
        expect(spendKind('Food', 'Costa', null, 3.4)).toBe('coffee');
        expect(spendKind('Food', 'Pret', 'coffee', 3.1)).toBe('coffee');
        expect(spendKind('Shopping', 'ASOS', null, 40)).toBe('shopping');
        expect(spendKind('Subscriptions', 'Netflix', null, 11)).toBe('subscription');
        expect(spendKind('Bills', 'EDF', null, 80)).toBeNull();
    });

    it('uses the same keyword lists as the migration', () => {
        const sql = readFileSync(join(__dirname, '../supabase/migrations/20261016140000_stash_pet_habits.sql'), 'utf8');
        const ts = readFileSync(join(__dirname, '../lib/stashPet/habits.ts'), 'utf8');
        const lists = (src: string) => [/starbucks[^)]*/, /deliveroo.*?chips/, /tesco[^)]*/].map((re) => src.match(re)?.[0]);
        expect(lists(ts)).toEqual(lists(sql));
        expect(lists(ts).every(Boolean)).toBe(true);
    });
});


describe('consistent fitness progress', () => {
    it('needs several workouts, but rewards returning on consecutive days', () => {
        expect(workoutEffort(1, false)).toBe(4);
        expect(workoutEffort(1, true)).toBe(6);
        expect(workoutEffort(8, false)).toBe(11);
        expect(workoutEffort(9, false)).toBe(12);
        expect(workoutEffort(100, true)).toBe(12);
        expect(workoutEffort(0, true)).toBe(0);
        const daily = [4, 10, 16];
        expect(daily.map(gymEffort => bodySizeTarget(h({ mealsOut: 15, gymEffort })))).toEqual([3, 3, 2]);
        expect(bodySizeTarget(h({ mealsOut: 15, gymEffort: 36 }))).toBe(0);
        expect(bodySizeTarget(h({ mealsOut: 4, gymEffort: 36 }))).toBe(0);
    });
    it('distinguishes a new server with zero effort from the legacy rules', () => {
        expect(parseHabits({ gym_week: 4 })?.gymEffort).toBeUndefined();
        expect(parseHabits({ gym_effort: 0, gym_sessions_today: 1, gym_streak: 2 })).toMatchObject({ gymEffort: 0, gymSessionsToday: 1, gymStreak: 2 });
    });
});
