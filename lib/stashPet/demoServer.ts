// DEV ONLY. An in-memory stand-in for the stash_pet_* server functions, so the
// Stash screen can be designed and checked on a simulator without writing to the
// real database. Used only when __DEV__ and EXPO_PUBLIC_STASH_PET_DEMO is set
// (lib/stashPet/api.ts); a release build never reaches it. The real rules live
// in supabase/migrations/20261016120000_stash_pet.sql and its smoke test.
//
// EXPO_PUBLIC_STASH_PET_DEMO = 1 | baby | low | glitch | critical | dead | new | foodie | saver | founder
//   foodie: eats out a lot, buys coffee, over budget; saver: saving, under budget
//   founder: owns and wears the founder's set (the grant in 20261016150000_stash_pet_founder.sql)

import { dailyGoalFor, weekGoalsFor } from './goals';
import { bodySizeDay, workoutEffort } from './habits';
import { ALL_ITEMS, itemKey, stageForLifetime, type StashStage } from './catalog';

type Row = Record<string, unknown>;

const scenario = (process.env.EXPO_PUBLIC_STASH_PET_DEMO || '').toLowerCase();
const days = { low: 2, glitch: 4, critical: 6, dead: 7 }[scenario as 'low'] ?? 0;
const pet = {
    balance: scenario === 'new' ? 0 : scenario === 'baby' ? 130 : 640,
    lifetime: scenario === 'new' ? 0 : scenario === 'baby' ? 130 : 1240,
    look: { shell: 'cloud', led: 'green', face: scenario === 'founder' ? 'matrix' : 'dots', wear: scenario === 'baby' || scenario === 'new' ? {} : scenario === 'founder' ? { hat: 'foundercap', top: 'founderjacket', glasses: 'foundershades' } : { hat: 'bow', hand: 'matcha' } } as Row,
    owned: scenario === 'new' ? [] as string[] : ['hat:bow', 'hand:matcha', 'top:tee', ...(scenario === 'founder' ? ['top:founderjacket', 'hat:foundercap', 'glasses:foundershades', 'face:matrix'] : [])],
    dead: days >= 7,
    days,
    reboots: 0,
    created: scenario === 'new',
    loggedToday: days === 0 && scenario !== 'new',
    name: null as string | null,
};
const price = (key: string) => ALL_ITEMS.find((i) => itemKey(i) === key)?.price;
const minStage = (key: string) => ALL_ITEMS.find((i) => itemKey(i) === key)?.minStage ?? 'baby';
const rank = (s: StashStage) => ['baby', 'kid', 'teen', 'grown'].indexOf(s);

function state(extra: Row = {}): Row {
    return {
        balance: pet.balance, lifetime: pet.lifetime, stage: stageForLifetime(pet.lifetime), look: pet.look,
        dead: pet.dead, days_since_log: pet.days, reboots: pet.reboots, owned: [...pet.owned],
        today: bodySizeDay(), logged_today: pet.loggedToday, goal_today: false, habits: { ...habits, ...fitness() }, name: pet.name, asleep: false, ...extra,
    };
}

// Spending habits (stash_pet_habits in 20261016140000_stash_pet_habits.sql), per scenario.
const habits = scenario === 'foodie'
    ? { meals_out: 12, coffees: 8, shopping: 4, going_out: 3, subs: 5, saves: 0, gym_week: 0, gym_today: false, week_spent: 164, week_budget: 120, week_days: 5 }
    : scenario === 'saver'
        ? { meals_out: 1, coffees: 1, shopping: 0, going_out: 1, subs: 2, saves: 5, gym_week: 0, gym_today: false, week_spent: 38, week_budget: 120, week_days: 5 }
        : { meals_out: 6, coffees: 4, shopping: 3, going_out: 2, subs: 4, saves: 2, gym_week: 0, gym_today: false, week_spent: 88, week_budget: 120, week_days: 5 };

const workouts = new Map<string, number>();
const requests = new Set<string>();
function fitness() {
    const today = bodySizeDay();
    let effort = 0, streak = 0;
    const dayBefore = (day: string) => new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
    for (let day = today, i = 0; i < 14; i++, day = dayBefore(day)) effort += workoutEffort(workouts.get(day) ?? 0, workouts.has(dayBefore(day)));
    let day = workouts.has(today) ? today : dayBefore(today);
    while (workouts.has(day) && streak < 14) { streak++; day = dayBefore(day); }
    return { gym_effort: effort, gym_sessions_today: workouts.get(today) ?? 0, gym_streak: streak, gym_today: workouts.has(today) };
}

let synced = false;
const proDays = new Set<string>();
// Goals (stash_pet_goals in 20261019160000_stash_pet_goals.sql): two daily goals already done earlier this week.
const claims = new Set<string>();
const goalPaid = new Set<string>();
const weekStart = (day: string) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const earlierDailyGoals = 2;
export async function demoRpc(fn: string, args?: Row): Promise<Row> {
    await new Promise((r) => setTimeout(r, 250));
    if (fn === 'stash_pet_sync') {
        if (pet.created && !synced) { synced = true; pet.balance += 100; pet.lifetime += 100; return state({ earned: 100, events: [{ reason: 'welcome', points: 100 }], created: true }); }
        synced = true;
        return state({ earned: 0, events: [], created: false });
    }
    if (fn === 'stash_pet_buy') {
        const key = String(args?.p_item_key ?? '');
        const p = price(key);
        const granted = ALL_ITEMS.find((i) => itemKey(i) === key);
        if (p === undefined || granted?.founder || granted?.invite) return { ok: false, error: 'unknown_item' }; // never sold
        if (pet.dead) return { ok: false, error: 'shut_down' };
        if (pet.owned.includes(key)) return { ok: true, already_owned: true, ...state() };
        if (rank(stageForLifetime(pet.lifetime)) < rank(minStage(key))) return { ok: false, error: 'too_young', needs: minStage(key) };
        if (pet.balance < p) return { ok: false, error: 'not_enough_points', short_by: p - pet.balance };
        pet.balance -= p; pet.owned.push(key);
        return { ok: true, price: p, ...state() };
    }
    if (fn === 'stash_pet_sleep') return state({ asleep: true });
    if (fn === 'stash_pet_set_name') { pet.name = String(args?.p_name ?? '').trim().slice(0, 16) || null; return { ok: true, ...state() }; }
    if (fn === 'stash_pet_set_look') { pet.look = (args?.p_look as Row) ?? pet.look; return { ok: true, ...state() }; }
    if (fn === 'stash_pet_gym' || fn === 'stash_pet_workout') {
        if (pet.dead) return { ok: false, error: 'shut_down' };
        if (stageForLifetime(pet.lifetime) === 'baby') return { ok: false, error: 'too_young', needs: 'kid' };
        const key = String(args?.p_request_id ?? '');
        if (key && requests.has(key)) return { ok: true, price: 0, ...state() };
        const day = bodySizeDay(), sessions = workouts.get(day) ?? 0;
        if (sessions >= 9) return { ok: false, error: 'daily_limit' };
        const cost = sessions === 0 ? 25 : 0;
        if (pet.balance < cost) return { ok: false, error: 'not_enough_points', short_by: cost - pet.balance };
        pet.balance -= cost; workouts.set(day, sessions + 1);
        habits.gym_week += sessions === 0 ? 1 : 0; habits.gym_today = true;
        if (key) requests.add(key);
        return { ok: true, price: cost, ...state() };
    }
    if (fn === 'stash_pet_pro_daily') {
        // The demo account is Pro (it skips the Pro gate), so it gets the daily +5 once per day.
        if (pet.dead) return { ok: false, error: 'shut_down' };
        const day = bodySizeDay(), claimed = !proDays.has(day);
        proDays.add(day);
        if (claimed) { pet.balance += 5; pet.lifetime += 5; }
        return { ok: true, claimed, points: claimed ? 5 : 0, pro_today: true, ...state() };
    }
    if (fn === 'stash_pet_goals') {
        if (pet.dead) return { ok: false, error: 'shut_down' };
        const day = bodySizeDay(), stage = stageForLifetime(pet.lifetime), goal = dailyGoalFor(day, stage), start = weekStart(day);
        const claim = typeof args?.p_claim === 'string' ? args.p_claim : null;
        if (claim && claim === goal && (claim === 'pat' || claim === 'dress')) claims.add(`${day}:${claim}`);
        const doneToday = goal === 'log' ? pet.loggedToday : goal === 'gym' ? workouts.has(day) : goal === 'goal' ? false : claims.has(`${day}:${goal}`);
        const events: Row[] = [];
        let earned = 0;
        const pay = (key: string, points: number, reason: string, g: string) => { if (goalPaid.has(key)) return; goalPaid.add(key); earned += points; events.push({ reason, points, goal: g }); };
        if (doneToday) pay(`d:${day}`, 15, 'daily_goal', goal);
        const dailyDone = earlierDailyGoals + (goalPaid.has(`d:${day}`) ? 1 : 0);
        const week = weekGoalsFor(start, stage).map((g) => {
            const target = g === 'daily4' ? 4 : g === 'goal1' ? 1 : 3, points = g === 'daily4' ? 40 : 30;
            const progress = Math.min(target, g === 'daily4' ? dailyDone : g === 'log3' ? habits.week_days : g === 'gym3' ? [...workouts.keys()].filter((d) => d >= start).length : 0);
            if (progress >= target) pay(`w:${start}:${g}`, points, 'weekly_goal', g);
            return { goal: g, progress, target, points, done: progress >= target };
        });
        pet.balance += earned; pet.lifetime += earned;
        return { ok: true, earned, events, today: { day, goal, points: 15, done: doneToday }, week: { start, goals: week } };
    }
    if (fn === 'stash_pet_reboot') {
        if (!pet.dead) return { ok: false, error: 'not_shut_down', ...state() };
        // Gone for good (20261017150000_stash_bot_soul.sql): every bought thing and the look go too.
        const lost = pet.balance, kept = pet.owned.filter((k) => { const i = ALL_ITEMS.find((x) => itemKey(x) === k); return i?.founder || i?.invite; });
        const itemsLost = pet.owned.length - kept.length;
        pet.balance = 0; pet.lifetime = 0; pet.dead = false; pet.days = 0; pet.reboots += 1; pet.owned = kept; pet.look = { wear: {} };
        workouts.clear();
        return { ok: true, points_lost: lost, items_lost: itemsLost, ...state() };
    }
    return { ok: false, error: 'unknown' };
}

export const STASH_PET_DEMO = __DEV__ && scenario !== '';
