// Stash Bot's dashboard nudge picker (lib/stashBot/nudges.ts): priorities, caps, the late
// night, a dead bot, a missing route, and the UK clock change on 25 October 2026.
import * as fs from 'fs';
import * as path from 'path';
import { stripIsolates } from '../lib/currencyBidi';
import {
    NUDGE_LINES,
    NUDGE_REPEAT_GAP_MS,
    NUDGE_STREAK_MILESTONES,
    STASH_BOT_NUDGE_KINDS,
    STASH_BOT_NUDGE_ROUTES,
    isKnownNudgeRoute,
    moodFamily,
    pickStashBotNudge,
    type NudgeHistory,
    type NudgeMoodFamily,
    type StashBotNudgeInput,
} from '../lib/stashBot/nudges';
import { STASH_BOT_NUDGES, STASH_BOT_REACTIONS } from '../lib/analyticsCatalogue';

// Node re-reads TZ when it changes, so this applies to every Date below (checked in the DST block).
process.env.TZ = 'Europe/London';

const HOUR = 3600_000;
/** Tuesday 20 October 2026, 12:00 London (BST). */
const NOON = new Date(2026, 9, 20, 12, 0);
const at = (h: number, m = 0, day = 20) => new Date(2026, 9, day, h, m);

const base = (over: Partial<StashBotNudgeInput> = {}): StashBotNudgeInput => ({
    now: NOON,
    alive: true,
    seed: 42,
    mood: 'happy',
    loggedToday: true,
    battery: 'ok',
    daysSinceLog: 0,
    streakDays: 0,
    ...over,
});

const BILL = { id: 'b1', name: 'Netflix', due: '2026-10-21' };
const BUDGET = { category: 'Groceries', spent: 120, limit: 100 };
const GOAL = { id: 'g1', name: 'Holiday', current: 950, target: 1000 };
const history = (shown: [string, number][] = [], tapped: [string, number][] = []): NudgeHistory => ({
    shown: shown.map(([id, ms]) => ({ id, at: ms })),
    tapped: tapped.map(([id, ms]) => ({ id, at: ms })),
});

/** Every line a kind can say for a family, names filled the way the picker fills them. */
function linesFor(kind: keyof typeof NUDGE_LINES, family: NudgeMoodFamily, vars: Record<string, string> = {}): string[] {
    return NUDGE_LINES[kind][family].map((l) => Object.entries(vars).reduce((s, [k, v]) => s.split(k).join(v), l));
}

describe('priority', () => {
    const everything = { loggedToday: false, battery: 'low' as const, daysSinceLog: 3, bills: [BILL], budgets: [BUDGET], goals: [GOAL] };
    const logged = { loggedToday: true, battery: 'ok' as const, bills: [BILL], budgets: [BUDGET], goals: [GOAL], streakDays: 7 };
    it.each([
        ['log_today', 'nudge', '/scan-expenses?from=log', 'Log a spend', base(everything), {}],
        ['hungry', 'worried', '/scan-expenses?from=log', 'Log to feed me', base({ ...everything, history: history([['log_today', NOON.getTime() - HOUR]]) }), { '{n}': '3' }],
        ['bill_tomorrow', 'point', '/billing', 'See bills', base(logged), { '{bill}': 'Netflix' }],
        ['over_budget', 'worried', '/audit', 'See where it went', base({ ...logged, bills: [] }), { '{category}': 'Groceries' }],
        ['goal_close', 'celebrate', '/goals/g1', 'Open goal', base({ ...logged, bills: [], budgets: [] }), { '{goal}': 'Holiday' }],
        ['streak', 'celebrate', undefined, undefined, base({ ...logged, bills: [], budgets: [], goals: [] }), { '{n}': '7' }],
        ['late_night', 'sleepy', undefined, undefined, base({ now: at(23, 30) }), {}],
        ['hello', 'wave', undefined, undefined, base(), {}],
    ] as const)('%s → %s', (kind, reaction, route, label, input, vars) => {
        const n = pickStashBotNudge(input)!;
        expect(n.analyticsKey).toBe(kind);
        expect(n.reaction).toBe(reaction);
        expect(n.cta?.route).toBe(route);
        expect(n.cta?.label).toBe(label);
        expect(linesFor(kind, 'warm', vars)).toContain(stripIsolates(n.line));
    });

    it('a critical battery says it plainly, with its own lines', () => {
        const n = pickStashBotNudge(base({ loggedToday: false, battery: 'critical', daysSinceLog: 6, history: history([['log_today', NOON.getTime() - HOUR]]) }))!;
        expect(n.analyticsKey).toBe('hungry');
        expect(linesFor('hungry_critical', 'warm')).toContain(n.line);
    });

    it('only one nudge at a time, with a stable id per subject', () => {
        expect(pickStashBotNudge(base({ bills: [BILL] }))!.id).toBe('bill_tomorrow:b1');
        expect(pickStashBotNudge(base({ budgets: [BUDGET] }))!.id).toBe('over_budget:Groceries');
        expect(pickStashBotNudge(base({ goals: [GOAL] }))!.id).toBe('goal_close:g1');
        expect(pickStashBotNudge(base({ streakDays: 30 }))!.id).toBe('streak:30');
    });
});

describe('when each nudge applies', () => {
    it.each([
        ['bill due today', { bills: [{ ...BILL, due: '2026-10-20' }] }, 'hello'],
        ['bill due in two days', { bills: [{ ...BILL, due: '2026-10-22' }] }, 'hello'],
        ['bill with a timestamp, due tomorrow', { bills: [{ ...BILL, due: '2026-10-21T00:00:00Z' }] }, 'bill_tomorrow'],
        ['budget exactly at its limit', { budgets: [{ ...BUDGET, spent: 100 }] }, 'hello'],
        ['budget with no limit', { budgets: [{ ...BUDGET, limit: 0 }] }, 'hello'],
        ['goal at exactly 90%', { goals: [{ ...GOAL, current: 900 }] }, 'goal_close'],
        ['goal just under 90%', { goals: [{ ...GOAL, current: 899 }] }, 'hello'],
        ['goal already reached', { goals: [{ ...GOAL, current: 1000 }] }, 'hello'],
        ['streak that is not a milestone', { streakDays: 8 }, 'hello'],
        ['streak milestone without a log today', { streakDays: 7, loggedToday: false, history: history([['log_today', NOON.getTime() - HOUR]]) }, 'hello'],
        ['battery ok but nothing logged at 3am', { now: at(3), loggedToday: false }, 'late_night'],
        ['nothing logged at 06:00', { now: at(6), loggedToday: false }, 'log_today'],
        ['22:59 is still daytime', { now: at(22, 59) }, 'hello'],
        ['05:59 is still bedtime', { now: at(5, 59) }, 'late_night'],
    ] as const)('%s', (_label, over, kind) => {
        expect(pickStashBotNudge(base(over as Partial<StashBotNudgeInput>))?.analyticsKey).toBe(kind);
    });

    it('picks the category furthest over and the goal nearest done', () => {
        const n = pickStashBotNudge(base({ budgets: [BUDGET, { category: 'Eating out', spent: 90, limit: 50 }] }))!;
        expect(stripIsolates(n.line)).toContain('Eating out');
        const g = pickStashBotNudge(base({ goals: [GOAL, { id: 'g2', name: 'Car', current: 990, target: 1000 }] }))!;
        expect(g.cta?.route).toBe('/goals/g2');
    });

    it('wraps user names in bidi isolates so they read right in Arabic', () => {
        const n = pickStashBotNudge(base({ goals: [GOAL] }))!;
        expect(n.line).toContain('⁨Holiday⁩');
    });
});

describe('a dead bot, or no bot', () => {
    it.each([
        ['dead', { alive: false }],
        ['battery dead', { battery: 'dead' as const }],
        ['dead even with everything else to say', { alive: false, loggedToday: false, bills: [BILL], goals: [GOAL] }],
    ])('%s → null', (_label, over) => {
        expect(pickStashBotNudge(base(over))).toBeNull();
    });
});

describe('missing routes', () => {
    it('skips a nudge whose button would go nowhere', () => {
        const n = pickStashBotNudge(base({ bills: [BILL], budgets: [BUDGET], routeExists: (r) => !r.startsWith('/billing') }))!;
        expect(n.analyticsKey).toBe('over_budget');
    });

    it('with no routes at all, only nudges without a button remain', () => {
        const none = () => false;
        expect(pickStashBotNudge(base({ loggedToday: false, battery: 'low', bills: [BILL], routeExists: none }))!.analyticsKey).toBe('hello');
        expect(pickStashBotNudge(base({ streakDays: 7, goals: [GOAL], routeExists: none }))!.analyticsKey).toBe('streak');
    });

    it('the default check knows exactly the verified routes', () => {
        expect(isKnownNudgeRoute('/scan-expenses?from=log')).toBe(true);
        expect(isKnownNudgeRoute('/goals/abc-123')).toBe(true);
        expect(isKnownNudgeRoute('/goals/')).toBe(false);
        expect(isKnownNudgeRoute('/goals/a/b')).toBe(false);
        expect(isKnownNudgeRoute('/budgets')).toBe(false);
    });

    it('every nudge route is a real screen under app/', () => {
        const app = path.join(__dirname, '..', 'app');
        const candidates = (route: string) => {
            const rel = route.replace(/^\//, '');
            return [`${rel}.tsx`, `(tabs)/${rel}.tsx`, `${rel}/index.tsx`, `(tabs)/${rel}/index.tsx`].map((f) => path.join(app, f));
        };
        for (const route of Object.values(STASH_BOT_NUDGE_ROUTES)) {
            expect({ route, exists: candidates(route).some((f) => fs.existsSync(f)) }).toEqual({ route, exists: true });
        }
    });
});

describe('caps', () => {
    const now = NOON.getTime();
    it.each([
        ['shown 5h59m ago: skipped', history([['goal_close:g1', now - NUDGE_REPEAT_GAP_MS + 60_000]]), 'hello'],
        ['shown exactly 6h ago: back', history([['goal_close:g1', now - NUDGE_REPEAT_GAP_MS]]), 'goal_close'],
        ['tapped this morning: not again today', history([], [['goal_close:g1', at(7).getTime()]]), 'hello'],
        ['tapped yesterday: back', history([], [['goal_close:g1', at(22, 0, 19).getTime()]]), 'goal_close'],
        ['tapped a different goal today: this one still shows', history([], [['goal_close:g2', at(9).getTime()]]), 'goal_close'],
        ['3 shown today: one more allowed', history([['a', at(7).getTime()], ['b', at(8).getTime()], ['c', at(9).getTime()]]), 'goal_close'],
        ['4 shown yesterday: a new day', history([['a', at(7, 0, 19).getTime()], ['b', at(8, 0, 19).getTime()], ['c', at(9, 0, 19).getTime()], ['d', at(10, 0, 19).getTime()]]), 'goal_close'],
    ] as const)('%s', (_label, h, kind) => {
        expect(pickStashBotNudge(base({ goals: [GOAL], history: h }))?.analyticsKey).toBe(kind);
    });

    it('4 shown today: nothing more today, not even a wave', () => {
        const h = history([['a', at(7).getTime()], ['b', at(8).getTime()], ['c', at(9).getTime()], ['d', at(10).getTime()]]);
        expect(pickStashBotNudge(base({ goals: [GOAL], history: h }))).toBeNull();
    });

    it('when the wave was just shown too, there is nothing left to say', () => {
        expect(pickStashBotNudge(base({ history: history([['hello', now - HOUR]]) }))).toBeNull();
    });
});

describe('the bot\'s own voice', () => {
    it('has at least two variants for every nudge in every mood family', () => {
        for (const byFamily of Object.values(NUDGE_LINES)) {
            for (const family of ['warm', 'sassy', 'sore'] as const) expect(byFamily[family].length).toBeGreaterThanOrEqual(2);
        }
    });

    it('the same bot always says the same line; other bots say the others', () => {
        const a = pickStashBotNudge(base({ seed: 7 }))!.line;
        expect(pickStashBotNudge(base({ seed: 7, now: at(15) }))!.line).toBe(a);
        const seen = new Set(Array.from({ length: 40 }, (_, i) => pickStashBotNudge(base({ seed: i }))!.line));
        expect([...seen].sort()).toEqual([...NUDGE_LINES.hello.warm].sort());
    });

    it.each([
        ['adoring', 'warm'], ['happy', 'warm'], ['clingy', 'warm'], ['chill', 'warm'],
        ['sassy', 'sassy'], ['dramatic', 'sassy'],
        ['sulking', 'sore'], ['hurt', 'sore'], ['cold', 'sore'], ['scared', 'sore'],
    ] as const)('mood %s speaks from the %s lines', (mood, family) => {
        expect(moodFamily(mood, 1)).toBe(family);
        expect(NUDGE_LINES.hello[family]).toContain(pickStashBotNudge(base({ mood }))!.line);
    });

    it('without a mood its soul decides, the same way every time', () => {
        expect(moodFamily(null, 123)).toBe(moodFamily(undefined, 123));
        expect(['warm', 'sassy']).toContain(moodFamily(null, 123));
    });
});

describe('the UK clock change (Sunday 25 October 2026, 02:00 BST → 01:00 GMT)', () => {
    it('this file really runs on London time', () => {
        expect(new Date(2026, 9, 24, 12).getTimezoneOffset()).toBe(-60);
        expect(new Date(2026, 9, 26, 12).getTimezoneOffset()).toBe(0);
    });

    it('the 25-hour day still counts as one day for the 4-a-day cap', () => {
        const day = (h: number, m = 0) => new Date(2026, 9, 25, h, m).getTime();
        const h = history([['a', day(0, 5)], ['b', day(9)], ['c', day(13)], ['d', day(18)]]);
        const now = new Date(2026, 9, 25, 23, 58);
        expect(now.getTime() - day(0, 5)).toBeGreaterThan(24 * HOUR); // a 24-hour window would let a fifth through
        expect(pickStashBotNudge(base({ now, history: h }))).toBeNull();
        expect(pickStashBotNudge(base({ now: new Date(2026, 9, 26, 0, 1), history: h }))?.analyticsKey).toBe('late_night');
    });

    it('a nudge tapped just after midnight stays tapped for the whole long day', () => {
        const tappedAt = new Date(2026, 9, 25, 0, 10).getTime();
        const h = history([], [['goal_close:g1', tappedAt]]);
        expect(pickStashBotNudge(base({ now: new Date(2026, 9, 25, 23, 50), goals: [GOAL], history: h }))?.analyticsKey).toBe('late_night');
        expect(pickStashBotNudge(base({ now: new Date(2026, 9, 26, 9), goals: [GOAL], history: h }))?.analyticsKey).toBe('goal_close');
    });

    it('the 6-hour gap is real time, not the wall clock', () => {
        // 00:30 BST to 05:45 GMT reads as 5h15m on the clock but is 6h15m.
        const shownAt = new Date(2026, 9, 25, 0, 30).getTime();
        const now = new Date(2026, 9, 25, 5, 45);
        expect(now.getTime() - shownAt).toBe(6.25 * HOUR);
        expect(pickStashBotNudge(base({ now, history: history([['late_night', shownAt]]) }))?.analyticsKey).toBe('late_night');
    });

    it('"tomorrow" is the next calendar day on both sides of the change', () => {
        expect(pickStashBotNudge(base({ now: new Date(2026, 9, 24, 21), bills: [{ ...BILL, due: '2026-10-25' }] }))?.analyticsKey).toBe('bill_tomorrow');
        expect(pickStashBotNudge(base({ now: new Date(2026, 9, 25, 0, 30), bills: [{ ...BILL, due: '2026-10-26' }] }))?.analyticsKey).toBe('bill_tomorrow');
        expect(pickStashBotNudge(base({ now: new Date(2026, 9, 25, 23, 30), bills: [{ ...BILL, due: '2026-10-26' }] }))?.analyticsKey).toBe('bill_tomorrow');
        expect(pickStashBotNudge(base({ now: new Date(2026, 9, 25, 0, 30), bills: [{ ...BILL, due: '2026-10-25' }] }))?.analyticsKey).toBe('late_night');
    });
});

describe('kept in step with the rest of the app', () => {
    it('streak milestones match lib/loggingStreak.ts', () => {
        // Read from source: importing lib/loggingStreak.ts pulls in the native notification stack.
        const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'loggingStreak.ts'), 'utf8');
        const m = /export const STREAK_MILESTONES = \[([\d,\s]+)\]/.exec(src);
        expect(m).not.toBeNull();
        expect([...NUDGE_STREAK_MILESTONES]).toEqual(m![1].split(',').map((n) => Number(n.trim())));
    });

    it('the analytics catalogue lists exactly these nudges and reactions', () => {
        expect([...STASH_BOT_NUDGES]).toEqual([...STASH_BOT_NUDGE_KINDS]);
        const reactions = ['peekIn', 'wave', 'point', 'celebrate', 'worried', 'sleepy', 'nudge'];
        expect([...STASH_BOT_REACTIONS]).toEqual(reactions);
    });
});
