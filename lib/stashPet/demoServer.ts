// DEV ONLY. An in-memory stand-in for the stash_pet_* server functions, so the
// Stash screen can be designed and checked on a simulator without writing to the
// real database. Used only when __DEV__ and EXPO_PUBLIC_STASH_PET_DEMO is set
// (lib/stashPet/api.ts); a release build never reaches it. The real rules live
// in supabase/migrations/20261016120000_stash_pet.sql and its smoke test.
//
// EXPO_PUBLIC_STASH_PET_DEMO = 1 | baby | low | glitch | critical | dead | new | foodie | saver | founder
//   foodie: eats out a lot, buys coffee, over budget; saver: saving, under budget
//   founder: owns and wears the founder's set (the grant in 20261016150000_stash_pet_founder.sql)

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
};
const price = (key: string) => ALL_ITEMS.find((i) => itemKey(i) === key)?.price;
const minStage = (key: string) => ALL_ITEMS.find((i) => itemKey(i) === key)?.minStage ?? 'baby';
const rank = (s: StashStage) => ['baby', 'kid', 'teen', 'grown'].indexOf(s);

function state(extra: Row = {}): Row {
    return {
        balance: pet.balance, lifetime: pet.lifetime, stage: stageForLifetime(pet.lifetime), look: pet.look,
        dead: pet.dead, days_since_log: pet.days, reboots: pet.reboots, owned: [...pet.owned],
        logged_today: pet.loggedToday, goal_today: false, habits: { ...habits }, ...extra,
    };
}

// Spending habits (stash_pet_habits in 20261016140000_stash_pet_habits.sql), per scenario.
const habits = scenario === 'foodie'
    ? { meals_out: 12, coffees: 8, shopping: 4, going_out: 3, subs: 5, saves: 0, gym_week: 0, gym_today: false, week_spent: 164, week_budget: 120, week_days: 5 }
    : scenario === 'saver'
        ? { meals_out: 1, coffees: 1, shopping: 0, going_out: 1, subs: 2, saves: 5, gym_week: 0, gym_today: false, week_spent: 38, week_budget: 120, week_days: 5 }
        : { meals_out: 6, coffees: 4, shopping: 3, going_out: 2, subs: 4, saves: 2, gym_week: 0, gym_today: false, week_spent: 88, week_budget: 120, week_days: 5 };

let synced = false;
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
        if (p === undefined || ALL_ITEMS.find((i) => itemKey(i) === key)?.founder) return { ok: false, error: 'unknown_item' }; // never sold
        if (pet.dead) return { ok: false, error: 'shut_down' };
        if (pet.owned.includes(key)) return { ok: true, already_owned: true, ...state() };
        if (rank(stageForLifetime(pet.lifetime)) < rank(minStage(key))) return { ok: false, error: 'too_young', needs: minStage(key) };
        if (pet.balance < p) return { ok: false, error: 'not_enough_points', short_by: p - pet.balance };
        pet.balance -= p; pet.owned.push(key);
        return { ok: true, price: p, ...state() };
    }
    if (fn === 'stash_pet_set_look') { pet.look = (args?.p_look as Row) ?? pet.look; return { ok: true, ...state() }; }
    if (fn === 'stash_pet_gym') {
        if (pet.dead) return { ok: false, error: 'shut_down' };
        if (stageForLifetime(pet.lifetime) === 'baby') return { ok: false, error: 'too_young', needs: 'kid' };
        if (habits.gym_today) return { ok: false, error: 'already_today', ...state() };
        if (pet.balance < 25) return { ok: false, error: 'not_enough_points', short_by: 25 - pet.balance };
        pet.balance -= 25; habits.gym_week += 1; habits.gym_today = true;
        return { ok: true, price: 25, ...state() };
    }
    if (fn === 'stash_pet_reboot') {
        if (!pet.dead) return { ok: false, error: 'not_shut_down', ...state() };
        const lost = pet.balance;
        pet.balance = 0; pet.lifetime = 0; pet.dead = false; pet.days = 0; pet.reboots += 1;
        return { ok: true, points_lost: lost, ...state() };
    }
    return { ok: false, error: 'unknown' };
}

export const STASH_PET_DEMO = __DEV__ && scenario !== '';
