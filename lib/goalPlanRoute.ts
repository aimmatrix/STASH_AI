/**
 * Where "Let's plan" / "Work out a plan with Atlas" on a goal card should go.
 *
 * A personal goal is a conversation between one person and Atlas, so it opens
 * the 1:1 chat with a first-person question. A SHARED goal is everybody's
 * problem: the question is posted into the goal's group chat as an @atlas
 * summon, so every member sees the ask and Atlas's answer lands once, for the
 * whole group, with the per-member split worked out from the real headcount
 * (see lib/groupChatAiContext.ts). Routing a shared goal to the 1:1 chat was
 * the bug: Atlas planned against the tapper's solo finances and nobody else
 * ever saw it.
 *
 * Pure so both cards share one source of truth and the routing is testable.
 */
import { formatMoney, type CurrencyCode } from '../constants/Currencies';

export interface GoalPlanSeed {
    goal: {
        id: string;
        name: string;
        target_amount: number;
        current_amount: number;
        target_date?: string | null;
        is_shared?: boolean | null;
    };
    currency: CurrencyCode;
    /** Weekly amount needed from today to land on the date. 0 when passed/funded. */
    perWeek: number;
    /** The target date is already behind us. */
    passed?: boolean;
    /** Extra per week the current pace is short by (pace-risk card only). */
    shortfallPerWeek?: number | null;
}

export type GoalPlanRoute =
    | { pathname: '/assistant/atlas'; params: { ask: string } }
    | { pathname: '/goal-chat/[id]'; params: { id: string; ask: string } };

export function isSharedGoalPlan(seed: Pick<GoalPlanSeed, 'goal'>): boolean {
    return seed.goal.is_shared === true;
}

/** First-person prompt for the 1:1 Atlas chat. */
export function personalGoalPlanAsk(seed: GoalPlanSeed): string {
    const { goal, currency } = seed;
    const saved = formatMoney(goal.current_amount, currency);
    const target = formatMoney(goal.target_amount, currency);
    const due = goal.target_date ? `, with target date ${goal.target_date}` : '';
    const pace = seed.passed
        ? 'The date has passed; help me choose a new date or retire the goal without losing my savings.'
        : `It needs ${formatMoney(seed.perWeek, currency)} per week now.`;
    const shortfall = !seed.passed && seed.shortfallPerWeek && seed.shortfallPerWeek > 0
        ? ` The current pace is short by ${formatMoney(seed.shortfallPerWeek, currency)} per week.`
        : '';
    return `Help me make a realistic plan for my goal ${goal.name}. I have saved ${saved} of ${target}${due}. ${pace}${shortfall} Compare that with what I can afford after bills and other goals. Suggest a specific weekly amount and an alternative date if needed; explain the trade-off and ask before changing anything.`;
}

/**
 * Group-framed @atlas summon posted into the shared goal's chat. Written in
 * "we", never "I": it is sent as a real message every member reads, and the
 * reply is for the group. It deliberately never mentions the asker's own bills
 * or income (M4 privacy: nothing private may enter a group reply).
 */
export function sharedGoalPlanAsk(seed: GoalPlanSeed): string {
    const { goal, currency } = seed;
    const saved = formatMoney(goal.current_amount, currency);
    const target = formatMoney(goal.target_amount, currency);
    const due = goal.target_date ? `, due ${goal.target_date}` : '';
    const pace = seed.passed
        ? 'The date has passed — help us pick a new date without losing what we have saved.'
        : `It needs ${formatMoney(seed.perWeek, currency)} per week from here.`;
    const shortfall = !seed.passed && seed.shortfallPerWeek && seed.shortfallPerWeek > 0
        ? ` At our current pace we are short by ${formatMoney(seed.shortfallPerWeek, currency)} a week.`
        : '';
    return `@atlas Let's make a plan for ${goal.name}. We have saved ${saved} of ${target}${due}. ${pace}${shortfall} Work out what each of us should put in per week to reach it on time, and offer a later date if that is more realistic.`;
}

export function goalPlanRoute(seed: GoalPlanSeed): GoalPlanRoute {
    if (isSharedGoalPlan(seed)) {
        return {
            pathname: '/goal-chat/[id]',
            params: { id: seed.goal.id, ask: sharedGoalPlanAsk(seed) },
        };
    }
    return { pathname: '/assistant/atlas', params: { ask: personalGoalPlanAsk(seed) } };
}
