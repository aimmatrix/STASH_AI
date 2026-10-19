// Stash Bot goals: one goal a day that changes every day, and goals for the week.
//
// The server decides and pays (supabase/migrations/20261019160000_stash_pet_goals.sql,
// stash_pet_goals): it knows which goal is today's, reads logs, goal deposits and gym
// sessions from the user's own rows, and pays each goal once. A pat and a new outfit
// only happen on the phone, so the app claims those; a claim counts only when that is
// today's goal. This file only shapes what the server returns for the screen.

export const DAILY_GOALS = ['pat', 'log', 'dress', 'gym', 'goal'] as const;
export type DailyGoal = (typeof DAILY_GOALS)[number];
export const WEEKLY_GOALS = ['daily4', 'log3', 'gym3', 'goal1'] as const;
export type WeeklyGoal = (typeof WEEKLY_GOALS)[number];
/** Goals only the phone can see happen. */
export type ClaimableGoal = Extract<DailyGoal, 'pat' | 'dress'>;

export interface StashGoals {
    today: { day: string; goal: DailyGoal; points: number; done: boolean };
    week: { start: string; goals: { goal: WeeklyGoal; progress: number; target: number; points: number; done: boolean }[] };
    /** Paid on this call, with why (for the celebration). */
    earned: number;
    events: { reason: 'daily_goal' | 'weekly_goal'; points: number; goal: string }[];
}

/** English sources (constants/i18n/stashPetStrings.ts translates them). */
export const DAILY_GOAL_LABELS: Record<DailyGoal, { label: string; note: string }> = {
    pat: { label: 'Give Stash Bot a pat', note: 'Stroke its head on the screen' },
    log: { label: 'Log something you spent', note: 'Any purchase counts' },
    dress: { label: 'Change Stash Bot’s outfit', note: 'Try something new in Dress up' },
    gym: { label: 'Take Stash Bot to the gym', note: 'One workout is enough' },
    goal: { label: 'Put money in a savings goal', note: 'Any amount counts' },
};
export const WEEKLY_GOAL_LABELS: Record<WeeklyGoal, string> = {
    daily4: 'Finish 4 daily goals',
    log3: 'Log spending on 3 days',
    gym3: 'Go to the gym on 3 days',
    goal1: 'Add to a savings goal',
};

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

export function parseGoals(raw: unknown): StashGoals | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (r.ok !== true) return null;
    const t = (r.today && typeof r.today === 'object' ? r.today : {}) as Record<string, unknown>;
    if (!DAILY_GOALS.includes(t.goal as DailyGoal)) return null;
    const w = (r.week && typeof r.week === 'object' ? r.week : {}) as Record<string, unknown>;
    const goals = (Array.isArray(w.goals) ? w.goals : [])
        .map((g) => (g && typeof g === 'object' ? (g as Record<string, unknown>) : null))
        .filter((g): g is Record<string, unknown> => !!g && WEEKLY_GOALS.includes(g.goal as WeeklyGoal))
        .map((g) => {
            const target = Math.max(1, num(g.target, 1));
            return { goal: g.goal as WeeklyGoal, progress: Math.max(0, Math.min(target, num(g.progress))), target, points: Math.max(0, num(g.points)), done: g.done === true };
        });
    const events = (Array.isArray(r.events) ? r.events : [])
        .map((e) => (e && typeof e === 'object' ? (e as Record<string, unknown>) : null))
        .filter((e): e is Record<string, unknown> => !!e && (e.reason === 'daily_goal' || e.reason === 'weekly_goal'))
        .map((e) => ({ reason: e.reason as 'daily_goal' | 'weekly_goal', points: Math.max(0, num(e.points)), goal: String(e.goal ?? '') }));
    return {
        today: { day: day(t.day), goal: t.goal as DailyGoal, points: Math.max(0, num(t.points, 15)), done: t.done === true },
        week: { start: day(w.start), goals },
        earned: Math.max(0, num(r.earned)),
        events,
    };
}

/** Today's goal and the week, by the server's rotation (the demo uses this; the server has its own copy). */
export function dailyGoalFor(isoDay: string, stage: string): DailyGoal {
    const n = Math.round((Date.parse(`${isoDay}T00:00:00Z`) - Date.parse('2026-01-05T00:00:00Z')) / 86400000);
    const g = DAILY_GOALS[((n % 5) + 5) % 5];
    return g === 'gym' && stage === 'baby' ? 'pat' : g;
}
export function weekGoalsFor(weekStart: string, stage: string): WeeklyGoal[] {
    const n = Math.floor(Math.round((Date.parse(`${weekStart}T00:00:00Z`) - Date.parse('2026-01-05T00:00:00Z')) / 86400000) / 7);
    const g = (['log3', 'gym3', 'goal1'] as const)[((n % 3) + 3) % 3];
    return ['daily4', g === 'gym3' && stage === 'baby' ? 'log3' : g];
}
