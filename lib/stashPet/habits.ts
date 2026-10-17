// Stash wears your spending habits.
//
// The server (stash_pet_habits in supabase/migrations/20261016140000_stash_pet_habits.sql)
// counts the last 14 days of the user's own spending. This file turns those counts
// into how Stash looks and behaves, and into the plain words the screen shows, so
// the thresholds can be tuned without a migration. Everything rolls: a habit shows
// while it lasts and fades once it stops.

export interface StashHabits {
    /** Eating out and takeaways in the last 14 days. */
    mealsOut: number;
    coffees: number;
    shopping: number;
    goingOut: number;
    /** Distinct subscriptions in the last five weeks. */
    subs: number;
    /** Days with a goal deposit, plus Savings rows, in the last 14 days. */
    saves: number;
    /** Gym sessions in the last 7 days; each works off some eating out. */
    gymWeek: number;
    gymToday: boolean;
    weekSpent: number;
    weekBudget: number;
    /** Days into this Mon-Sun week, 1-7. */
    weekDays: number;
}

/** 0-1 dials for the 3D scene (stash-pet/scene.js, message type 'body'). */
export interface StashBody {
    /** Rounder body and slower bounce: eating out. */
    round: number;
    /** Shakes and wide eyes: coffee runs. */
    jitter: number;
    /** 0-3 shopping bags at its feet. */
    bags: number;
    /** 0-5 notification bubbles buzzing round its head: subscriptions. */
    pings: number;
    /** Party lights and more dancing: nights out. */
    party: number;
    /** Stronger arms and a gold heart light: saving. */
    buff: number;
}

export type StashBudgetMood = 'none' | 'under' | 'close' | 'over';

export const GYM_COST = 25;
/** Each gym session works off this many meals out (for the week it counts). */
export const GYM_BURNS_MEALS = 1.5;
// The workouts Stash can do at the gym. `secs` is how long each one lasts in
// stash-pet/scene.js (its `dur`), so the screen can wait for the end before it says
// how it went (__tests__/stashPetScene.test.ts keeps the two in step).
export const WORKOUTS = [
    { id: 'gym', track: 'weights', emoji: '💪', label: 'Weights', secs: 9.4 },
    { id: 'bench', track: 'bench', emoji: '🏋️', label: 'Bench press', secs: 9.6 },
    { id: 'pilates', track: 'pilates', emoji: '🧘', label: 'Pilates', secs: 11.5 },
    { id: 'treadmill', track: 'treadmill', emoji: '🏃', label: 'Treadmill', secs: 8.6 },
    { id: 'jacks', track: 'star_jumps', emoji: '⭐', label: 'Star jumps', secs: 6.4 },
] as const;
export type StashWorkout = (typeof WORKOUTS)[number];

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);

export function parseHabits(raw: unknown): StashHabits | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    return {
        mealsOut: n(r.meals_out), coffees: n(r.coffees), shopping: n(r.shopping), goingOut: n(r.going_out),
        subs: n(r.subs), saves: n(r.saves), gymWeek: n(r.gym_week), gymToday: r.gym_today === true,
        weekSpent: n(r.week_spent), weekBudget: n(r.week_budget), weekDays: Math.min(7, Math.max(1, n(r.week_days) || 1)),
    };
}

export const NO_HABITS: StashHabits = { mealsOut: 0, coffees: 0, shopping: 0, goingOut: 0, subs: 0, saves: 0, gymWeek: 0, gymToday: false, weekSpent: 0, weekBudget: 0, weekDays: 1 };

/** Meals out that still show, after the gym has worked some off. */
export function mealsShowing(h: StashHabits): number {
    return Math.max(0, h.mealsOut - h.gymWeek * GYM_BURNS_MEALS);
}

export function bodyFromHabits(h: StashHabits | null): StashBody {
    if (!h) return { round: 0, jitter: 0, bags: 0, pings: 0, party: 0, buff: 0 };
    return {
        // two meals out a fortnight is nothing; ten more and Stash is as round as it gets
        round: clamp01((mealsShowing(h) - 2) / 10),
        jitter: clamp01((h.coffees - 3) / 6),
        bags: Math.min(3, Math.floor(h.shopping / 3)),
        pings: Math.min(5, Math.max(0, h.subs - 2)),
        party: clamp01((h.goingOut - 1) / 4),
        buff: clamp01(h.saves / 4),
    };
}

export function budgetMood(h: StashHabits | null): StashBudgetMood {
    if (!h || h.weekBudget <= 0) return 'none';
    const used = h.weekSpent / h.weekBudget;
    if (used > 1) return 'over';
    // close: most of the week's money gone, ahead of where the week is
    if (used >= 0.85 || (used >= 0.6 && used > (h.weekDays / 7) * 1.25)) return 'close';
    return 'under';
}

/** Stash's mood from the budget: cross when over, worried when close. */
export function moodFromHabits(h: StashHabits | null): 'angry' | 'worried' | 'happy' {
    const b = budgetMood(h);
    return b === 'over' ? 'angry' : b === 'close' ? 'worried' : 'happy';
}

export type HabitTone = 'good' | 'warn' | 'bad' | 'neutral';
/** One thing Stash picked up from your spending, in plain words (English source, translated by the screen). */
export interface HabitLine { id: string; emoji: string; text: string; count: number; tone: HabitTone }

/** What Stash has picked up, most noticeable first. Empty when nothing shows yet. */
export function habitLines(h: StashHabits | null): HabitLine[] {
    if (!h) return [];
    const b = bodyFromHabits(h); const out: HabitLine[] = [];
    if (budgetMood(h) === 'over') out.push({ id: 'over', emoji: '😤', text: 'You’re over this week’s budget, so Stash is cross.', count: 0, tone: 'bad' });
    else if (budgetMood(h) === 'close') out.push({ id: 'close', emoji: '😬', text: 'Most of this week’s budget is gone. Stash is nervous.', count: 0, tone: 'warn' });
    if (b.round > 0) out.push({ id: 'meals', emoji: '🍔', text: b.round >= 0.6 ? '{n} meals out in 2 weeks. Stash is stuffed.' : '{n} meals out in 2 weeks. Stash is getting round.', count: h.mealsOut, tone: 'warn' });
    if (b.jitter > 0) out.push({ id: 'coffee', emoji: '☕', text: '{n} coffees in 2 weeks. Stash is buzzing.', count: h.coffees, tone: 'warn' });
    if (b.bags > 0) out.push({ id: 'shopping', emoji: '🛍️', text: '{n} shopping trips in 2 weeks. The bags are piling up.', count: h.shopping, tone: 'warn' });
    if (b.pings > 0) out.push({ id: 'subs', emoji: '🔔', text: '{n} subscriptions. Stash keeps getting pinged.', count: h.subs, tone: 'warn' });
    if (b.party > 0) out.push({ id: 'out', emoji: '🪩', text: '{n} nights out in 2 weeks. Stash is partying.', count: h.goingOut, tone: 'neutral' });
    if (b.buff > 0) out.push({ id: 'saves', emoji: '💪', text: 'You saved {n} times in 2 weeks. Stash is getting strong.', count: h.saves, tone: 'good' });
    if (budgetMood(h) === 'under' && h.weekDays >= 3) out.push({ id: 'under', emoji: '😊', text: 'You’re under budget this week. Stash is proud.', count: 0, tone: 'good' });
    return out;
}

/** What changed since the last sync, for a one-off reaction in the scene. */
export function habitReaction(prev: StashHabits | null, next: StashHabits | null): 'cross' | 'munch' | 'buzz' | 'flex' | 'bags' | null {
    if (!prev || !next) return null;
    if (budgetMood(next) === 'over' && budgetMood(prev) !== 'over') return 'cross';
    if (next.mealsOut > prev.mealsOut) return 'munch';
    if (next.saves > prev.saves) return 'flex';
    if (next.coffees > prev.coffees) return 'buzz';
    if (Math.floor(next.shopping / 3) > Math.floor(prev.shopping / 3)) return 'bags';
    return null;
}

// Mirror of public.stash_pet_spend_kind (keep the two in step; a test checks the cases).
const COFFEE = /(starbucks|costa|caff[eè] nero|cafe nero|black sheep|coffee|espresso|latte|cappuccino|flat white)/;
const MEAL_OUT = /(deliveroo|uber ?eats|just ?eat|mcdonald|kfc|burger|nando|greggs|pret|subway|domino|pizza|papa john|five guys|wagamama|wingstop|chipotle|taco|kebab|restaurant|takeaway|take ?away|dining|diner|bistro|sushi|noodle|wetherspoon|chippy|fish (and|&) chips)/;
const GROCERIES = /(tesco|sainsbury|asda|aldi|lidl|morrisons|waitrose|co-?op|iceland|ocado|m ?& ?s|marks|spar|budgens|whole ?foods|grocer|supermarket|farmfoods|costco|booths|big shop|weekly shop|groceries)/;
export type SpendKind = 'coffee' | 'meal_out' | 'groceries' | 'shopping' | 'going_out' | 'subscription' | 'saving' | null;
export function spendKind(category: string | null, merchant: string | null, description: string | null, amount: number): SpendKind {
    const t = `${merchant ?? ''} ${description ?? ''}`.toLowerCase(), c = category ?? '', a = Math.abs(amount || 0);
    if (COFFEE.test(t) && a < 10) return 'coffee';
    if (MEAL_OUT.test(t)) return 'meal_out';
    if (c === 'Food' && GROCERIES.test(t)) return 'groceries';
    if (c === 'Food') return a < 30 ? 'meal_out' : 'groceries';
    return ({ Shopping: 'shopping', Entertainment: 'going_out', Subscriptions: 'subscription', Savings: 'saving' } as Record<string, SpendKind>)[c] ?? null;
}
