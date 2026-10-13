/**
 * Where "Let's plan" / "Work out a plan with Atlas" on a goal card should go.
 *
 * A personal goal is a conversation between one person and Atlas, so it opens
 * the 1:1 chat with a first-person question.
 *
 * A SHARED goal opens its own screen with the group plan sheet up
 * (`plan=1`): the persisted group plan, each member's chosen contribution, and
 * "Choose my contribution". Navigation never publishes anything. (Until
 * 2026-10-09 this posted an @atlas message into the group chat on a single
 * tap whose label didn't say so.) Asking Atlas in the group is now an explicit
 * choice on the plan sheet, which opens the chat with sharedGoalPlanAsk as a
 * DRAFT the member reviews and sends with "Send to group".
 *
 * Pure so both cards share one source of truth and the routing is testable.
 */
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { parseLocalDate } from '../utils/paydayLogic';

/**
 * "1 Dec 2026" — never the raw column value.
 *
 * `goals.target_date` is a timestamptz, so a real goal hands us a full ISO
 * string ("2026-12-01T00:00:00+00:00"). Interpolating that straight into the
 * ask put a machine timestamp in front of every member of the group chat
 * (caught on a live device, not by tests — the fixtures used a bare
 * "2026-12-20", which reads fine and hid the bug). parseLocalDate keeps a bare
 * YYYY-MM-DD on its own calendar day instead of shifting it over the UTC line.
 */
function formatDue(targetDate: string | null | undefined): string | null {
    if (!targetDate) return null;
    const parsed = parseLocalDate(String(targetDate));
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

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
    | { pathname: '/(tabs)/goals/[id]'; params: { id: string; plan: '1' } };

/** The group chat, with a reviewable draft in the composer. Never auto-sent. */
export function sharedGoalChatDraftRoute(goalId: string, draft: string): {
    pathname: '/goal-chat/[id]';
    params: { id: string; draft: string };
} {
    return { pathname: '/goal-chat/[id]', params: { id: goalId, draft } };
}

export function isSharedGoalPlan(seed: Pick<GoalPlanSeed, 'goal'>): boolean {
    return seed.goal.is_shared === true;
}

/** First-person prompt for the 1:1 Atlas chat. */
export function personalGoalPlanAsk(seed: GoalPlanSeed): string {
    const { goal, currency } = seed;
    const saved = formatMoney(goal.current_amount, currency);
    const target = formatMoney(goal.target_amount, currency);
    const dueLabel = formatDue(goal.target_date);
    const due = dueLabel ? `, with target date ${dueLabel}` : '';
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
    const dueLabel = formatDue(goal.target_date);
    const due = dueLabel ? `, due ${dueLabel}` : '';
    const pace = seed.passed
        ? 'The date has passed — help us pick a new date without losing what we have saved.'
        : `It needs ${formatMoney(seed.perWeek, currency)} per week from here.`;
    const shortfall = !seed.passed && seed.shortfallPerWeek && seed.shortfallPerWeek > 0
        ? ` At our current pace we are short by ${formatMoney(seed.shortfallPerWeek, currency)} a week.`
        : '';
    // An equal split is an illustration, never an assumption that every member
    // can afford it or has agreed to it — each member chooses their own amount
    // (and can plan it privately with Atlas on their own goal screen).
    return `@atlas Let's make a plan for ${goal.name}. We have saved ${saved} of ${target}${due}. ${pace}${shortfall} Show what each of us would put in per week if we split it equally, as an example only, and offer a later date if that is more realistic. Each of us can choose what works for them.`;
}

export function goalPlanRoute(seed: GoalPlanSeed): GoalPlanRoute {
    if (isSharedGoalPlan(seed)) {
        return { pathname: '/(tabs)/goals/[id]', params: { id: seed.goal.id, plan: '1' } };
    }
    return { pathname: '/assistant/atlas', params: { ask: personalGoalPlanAsk(seed) } };
}

/**
 * The draft the group plan sheet hands to the chat ("Ask Atlas in group").
 * No figures: Atlas reads the persisted plan itself, so a number frozen into
 * the draft can never go stale before the member sends it.
 */
export function sharedGoalPlanReviewAsk(goalName: string): string {
    return `@atlas Where does our plan for ${goalName} stand, and what's one useful next step for the group?`;
}

/**
 * "Help me choose privately": the 1:1 Atlas chat, which may use the member's
 * own private money context. Only shared goal facts go INTO this ask; nothing
 * from the private conversation ever flows back into the group. Written in
 * the first person because it is the member's own private question.
 */
export function privateSharedContributionAsk(input: {
    goalName: string;
    currency: CurrencyCode;
    remaining: number;
    targetDate?: string | null;
}): string {
    const due = formatDue(input.targetDate ?? null);
    const by = due ? ` by ${due}` : '';
    return `Help me choose, privately, what I could put into our shared goal ${input.goalName}. The group still needs ${formatMoney(input.remaining, input.currency)}${by}. Check it against my bills, income and other goals and suggest an amount and how often I could keep it up. Tell me plainly if you can't check whether it fits. This is just for me: don't share anything with the group.`;
}
