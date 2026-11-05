// lib/goalCoach/coach.ts
//
// The goal coach's brain, minus the AI: from a goal, its accepted plan (if
// any), the capacity estimate and recent confirmed activity, decide which of a
// small set of states the goal is in, and say ONE useful thing with ONE
// dominant action. Every number on screen comes from here (or from
// ./schedule and ./capacity), never from a language model.
//
// Four quantities are kept apart on purpose, in names, copy and the AI facts:
//   required   what the requested date needs        (requiredPace)
//   affordable what the known cash flow supports    (affordableContributionMinor)
//   agreed     what the user accepted               (plan.amount)
//   recorded   confirmed contributions/withdrawals  (goal.current_amount, activity)
//
// Tone rules baked into the copy: no shame, no "only £5", no streaks, no
// guilt for a missed week ("No contribution recorded", never "you didn't
// save"), no demand for more straight after a contribution, and hardship or
// unknown affordability always beats upbeat copy.

import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import { fillTokens, translateUiString } from '../i18n/translationStore';
import { pickedDateLabel, pickedDateWithYearLabel } from '../planCopy';
import {
    affordableContributionMinor,
    planFits,
    type Capacity,
} from './capacity';
import {
    contributionDates,
    isScheduledCadence,
    nextDueOnOrAfter,
    projectFinish,
    requiredPace,
    storedDateToKey,
    toMajor,
    toMinor,
    type PlanCadence,
} from './schedule';
import type { GoalPlan } from './types';

export type CoachState =
    | 'completed'
    | 'archived'
    | 'deadline_passed'
    | 'just_recorded'
    | 'no_plan_ready'
    | 'no_plan_no_room'
    | 'no_plan_unknown'
    | 'plan_due'
    | 'plan_not_recorded'
    | 'plan_on_track'
    | 'plan_when_paid'
    | 'plan_tight';

export type CoachActionId =
    | 'review_plan'
    | 'set_amount'
    | 'update_money'
    | 'review_contribution'
    | 'add_savings'
    | 'adjust_plan'
    | 'review_goal'
    | 'snooze';

export interface CoachAction {
    id: CoachActionId;
    label: string;
}

export interface CoachGoal {
    id: string;
    target_amount: number;
    current_amount: number;
    target_date?: string | null;
    currency: string;
    completed_at?: string | null;
    archived_at?: string | null;
    is_shared?: boolean | null;
}

/** One confirmed own contribution (goal currency, major units). */
export interface CoachActivity {
    amount: number;
    created_at: string;
    /** goal_contributions.id, when known: lets a just-recorded saving that the
     *  list already holds be counted once, not twice. */
    id?: string;
}

/**
 * Contribution rows as the coach should see them: net of withdrawals, with
 * fully withdrawn (undone) rows dropped, so a saving that was taken back never
 * counts as "paid" for the due prompt, the next date or the projection.
 */
export function coachActivityFrom(rows: {
    id?: string;
    amount: number;
    withdrawn_amount?: number | null;
    fully_withdrawn_at?: string | null;
    created_at: string;
}[]): CoachActivity[] {
    return rows
        .filter((c) => !c.fully_withdrawn_at)
        .map((c) => ({ id: c.id, amount: Math.max(0, (Number(c.amount) || 0) - (Number(c.withdrawn_amount) || 0)), created_at: c.created_at }))
        .filter((c) => c.amount > 0);
}

export interface JustRecorded {
    amount: number;
    /** current_amount BEFORE the contribution (goal currency). */
    previousTotal: number;
    /** goal_contributions.id of the saving, when the save reported it. */
    contributionId?: string;
}

export interface CoachInput {
    goal: CoachGoal;
    plan: GoalPlan | null;
    capacity: Capacity;
    /** The user's LOCAL calendar day, 'YYYY-MM-DD'. */
    todayKey: string;
    /** The viewer's own confirmed contributions; null = the read failed. */
    activity: CoachActivity[] | null;
    /** Set for one render cycle after a confirmed contribution. */
    justRecorded?: JustRecorded | null;
    /** Highest checkpoint already celebrated for this goal (no repeat after undo + redeposit). */
    celebratedCheckpoint?: number | null;
    /** Formats a 'YYYY-MM-DD' key for display. Injected so tests are locale-free. */
    formatDay?: (key: string) => string;
}

export interface CoachFacts {
    state: CoachState;
    currency: string;
    savedMinor: number;
    targetMinor: number;
    remainingMinor: number;
    deadlineKey: string | null;
    /** Required per contribution on the plan's (or a weekly) schedule; null undated. */
    requiredMinor: number | null;
    requiredCadence: PlanCadence | null;
    affordableMinor: number | null;
    capacityStatus: Capacity['status'];
    plan: null | {
        amountMinor: number;
        cadence: PlanCadence;
        nextDueKey: string | null;
        revision: number;
        finishKey: string | null;
        checkpointMinor: number | null;
    };
}

export interface CoachView {
    state: CoachState;
    headline: string;
    detail: string | null;
    primary: CoachAction | null;
    secondary: CoachAction[];
    facts: CoachFacts;
    /** For the success state: a checkpoint was crossed (and not celebrated before). */
    checkpointReached?: number | null;
}

const t = translateUiString;

/** "Fri 24 Oct" in the app's language (lib/planCopy). */
export function defaultFormatDay(key: string): string {
    // A finish can be years away; "Thu 28 Dec" alone reads as next month.
    return key.startsWith(String(new Date().getFullYear())) ? pickedDateLabel(key) : pickedDateWithYearLabel(key);
}

function money(minor: number, currency: string): string {
    return formatMoneyAnyCurrency(toMajor(minor, currency), currency);
}

function cadenceWord(cadence: PlanCadence): string {
    switch (cadence) {
        case 'weekly': return t('a week');
        case 'fortnightly': return t('a fortnight');
        case 'monthly': return t('a month');
        case 'when_paid': return t('when money comes in');
    }
}

const ACTION_LABELS: Record<CoachActionId, string> = {
    review_plan: 'Review plan',
    set_amount: 'Set my amount',
    update_money: 'Update money details',
    review_contribution: 'Review contribution',
    add_savings: 'Add savings',
    adjust_plan: 'Adjust plan',
    review_goal: 'Review goal',
    snooze: 'Not this time',
};

export function coachAction(id: CoachActionId): CoachAction {
    return { id, label: t(ACTION_LABELS[id]) };
}

/** The latest scheduled day on or before today, on or after the plan's acceptance. */
export function lastDueKey(plan: Pick<GoalPlan, 'firstDueDate' | 'cadence' | 'acceptedAt'>, todayKey: string): string | null {
    if (!plan.firstDueDate || !isScheduledCadence(plan.cadence)) return null;
    const dates = contributionDates(plan.firstDueDate, plan.cadence, todayKey);
    if (dates.length === 0) return null;
    return dates[dates.length - 1];
}

function contributedSince(activity: CoachActivity[], sinceKey: string): number {
    const since = dayNumberFromKey(sinceKey);
    if (since === null) return 0;
    let total = 0;
    for (const a of activity) {
        const key = storedDateToKey(a.created_at);
        const n = key ? dayNumberFromKey(key) : null;
        if (n !== null && n >= since) total += Number(a.amount) || 0;
    }
    return total;
}

/**
 * A suggested next checkpoint: a round saved TOTAL reachable in about two of
 * the planned contributions. Null when the target itself is that close (the
 * target is the next milestone) or there is no amount to step by.
 */
export function suggestCheckpoint(input: {
    savedMinor: number;
    targetMinor: number;
    amountMinor: number;
    currency: string;
}): number | null {
    const { savedMinor, targetMinor, amountMinor, currency } = input;
    if (amountMinor <= 0 || targetMinor <= 0) return null;
    const unit = toMinor(1, currency);
    const raw = savedMinor + amountMinor * 2;
    const major = raw / unit;
    const step = major < 50 ? 5 : major < 500 ? 10 : major < 5000 ? 50 : 100;
    const rounded = Math.ceil(major / step) * step * unit;
    return rounded >= targetMinor ? null : rounded;
}

export function deriveCoachView(input: CoachInput): CoachView {
    const { goal, plan, capacity, todayKey } = input;
    const cur = goal.currency;
    const fmtDay = input.formatDay ?? defaultFormatDay;
    const savedMinor = toMinor(goal.current_amount, cur);
    const targetMinor = toMinor(goal.target_amount, cur);
    const remainingMinor = Math.max(0, targetMinor - savedMinor);
    const deadlineKey = storedDateToKey(goal.target_date ?? null);
    const today = dayNumberFromKey(todayKey) as number;
    const deadlinePassed = deadlineKey != null && (dayNumberFromKey(deadlineKey) as number) < today;

    const reqCadence: PlanCadence | null = deadlineKey
        ? (plan && isScheduledCadence(plan.cadence) ? plan.cadence : 'weekly')
        : null;
    const reqFirst = plan && reqCadence && plan.firstDueDate
        ? nextDueOnOrAfter(plan.firstDueDate, reqCadence, todayKey) ?? todayKey
        : todayKey;
    const required = deadlineKey && reqCadence && !deadlinePassed
        ? requiredPace({ remainingMinor, firstDueKey: reqFirst, cadence: reqCadence, deadlineKey })
        : null;
    const requiredMinor = required && !required.deadlinePassed ? required.perContributionMinor : null;

    const affordCadence: PlanCadence = plan?.cadence && isScheduledCadence(plan.cadence) ? plan.cadence : 'weekly';
    const affordableMinor = affordableContributionMinor({
        capacity,
        cadence: affordCadence,
        currency: cur,
        remainingMinor,
        requiredPerContributionMinor: requiredMinor,
    });

    const planAmountMinor = plan ? toMinor(plan.amount, cur) : 0;
    // The next date still asking for money: today's date counts only until
    // something is recorded today (including the contribution just made).
    // The just-recorded saving counts once: skip adding it when the activity
    // list was refreshed before markRecorded and already holds that row.
    const justId = input.justRecorded?.contributionId;
    const justInActivity = !!justId && !!input.activity?.some((a) => a.id === justId);
    const recordedToday = (input.activity ? contributedSince(input.activity, todayKey) : 0)
        + (justInActivity ? 0 : (input.justRecorded?.amount ?? 0));
    // "Not this time" skips the dates up to snoozedUntil, so the next date (and
    // the finish projected from it) starts after the snooze, never on a date
    // the user just said no to.
    const snoozedThrough = plan?.snoozedUntil != null ? dayNumberFromKey(plan.snoozedUntil) : null;
    const nextDueFor = (paidToday: boolean) => {
        if (!plan) return null;
        let from = paidToday ? today + 1 : today;
        if (snoozedThrough != null && snoozedThrough >= today) from = Math.max(from, snoozedThrough + 1);
        return nextDueOnOrAfter(plan.firstDueDate, plan.cadence, dayKeyFromNumber(from));
    };
    const nextDue = nextDueFor(recordedToday > 0);
    const projection = plan
        ? projectFinish({ remainingMinor, amountMinor: planAmountMinor, firstDueKey: nextDue, cadence: plan.cadence })
        : null;
    const checkpointMinor = plan?.checkpointAmount != null ? toMinor(plan.checkpointAmount, cur) : null;

    const facts: CoachFacts = {
        state: 'no_plan_unknown',
        currency: cur,
        savedMinor,
        targetMinor,
        remainingMinor,
        deadlineKey,
        requiredMinor,
        requiredCadence: reqCadence,
        affordableMinor,
        capacityStatus: capacity.status,
        plan: plan
            ? {
                amountMinor: planAmountMinor,
                cadence: plan.cadence,
                nextDueKey: nextDue,
                revision: plan.revision,
                finishKey: projection?.finishKey ?? null,
                checkpointMinor,
            }
            : null,
    };

    const view = (state: CoachState, headline: string, detail: string | null, primary: CoachAction | null, secondary: CoachAction[] = [], extra: Partial<CoachView> = {}): CoachView => ({
        state, headline, detail, primary, secondary, facts: { ...facts, state }, ...extra,
    });

    const savedOfTarget = fillTokens(t('{saved} of {target} saved'), {
        '{saved}': money(savedMinor, cur),
        '{target}': money(targetMinor, cur),
    });

    // ── Terminal states ──────────────────────────────────────────────────────
    if (goal.archived_at) {
        return view('archived', savedOfTarget, t('This goal is archived. Your savings and history are kept.'), null);
    }
    if (targetMinor > 0 && savedMinor >= targetMinor) {
        return view('completed', t('Goal reached'), savedOfTarget, null);
    }

    // ── Just recorded: acknowledge in place, ask for nothing ────────────────
    if (input.justRecorded && input.justRecorded.amount > 0) {
        const amtMinor = toMinor(input.justRecorded.amount, cur);
        const pct = targetMinor > 0 ? Math.floor((savedMinor / targetMinor) * 100) : 0;
        const headline = fillTokens(t('{amount} recorded. You’re at {saved} of {target}.'), {
            '{amount}': money(amtMinor, cur),
            '{saved}': money(savedMinor, cur),
            '{target}': money(targetMinor, cur),
        });
        const prevMinor = toMinor(input.justRecorded.previousTotal, cur);
        let detail = fillTokens(t('That’s {pct}%.'), { '{pct}': String(pct) });
        let reached: number | null = null;
        const celebrated = input.celebratedCheckpoint != null ? toMinor(input.celebratedCheckpoint, cur) : -1;
        if (checkpointMinor != null && prevMinor < checkpointMinor && savedMinor >= checkpointMinor && checkpointMinor > celebrated) {
            reached = toMajor(checkpointMinor, cur);
            detail = fillTokens(t('Checkpoint reached: {amount}.'), { '{amount}': money(checkpointMinor, cur) });
        } else if (plan && projection) {
            // Same schedule before and after: only claim an earlier finish when
            // the date really moved.
            const paidBefore = recordedToday - input.justRecorded.amount > 0;
            const before = projectFinish({ remainingMinor: Math.max(0, targetMinor - prevMinor), amountMinor: planAmountMinor, firstDueKey: nextDueFor(paidBefore), cadence: plan.cadence });
            if (before && (dayNumberFromKey(projection.finishKey) as number) < (dayNumberFromKey(before.finishKey) as number)) {
                detail = fillTokens(t('At your plan’s pace, that moves your finish to {date}.'), { '{date}': fmtDay(projection.finishKey) });
            } else {
                detail = projection.contributions === 1
                    ? t('One more planned contribution would finish it.')
                    : fillTokens(t('{n} planned contributions to go.'), { '{n}': String(projection.contributions) });
            }
        }
        return view('just_recorded', headline, detail, null, [], { checkpointReached: reached });
    }

    // ── Date passed: keep savings, make a revision easy ─────────────────────
    if (deadlinePassed) {
        return view(
            'deadline_passed',
            fillTokens(t('The date has passed. {saved} is still saved.'), { '{saved}': money(savedMinor, cur) }),
            t('Pick a pace that works now and see when you’d finish.'),
            coachAction('review_goal'),
        );
    }

    // ── A plan exists ────────────────────────────────────────────────────────
    if (plan) {
        const amount = money(planAmountMinor, cur);
        const planLine = fillTokens(t('Your plan: {amount} {cadence}'), { '{amount}': amount, '{cadence}': cadenceWord(plan.cadence) });

        if (plan.cadence === 'when_paid') {
            return view('plan_when_paid', planLine, t('Add it when money comes in. No set dates.'), coachAction('add_savings'), [coachAction('adjust_plan')]);
        }

        // Hardship beats everything upbeat.
        const fit = planFits({ capacity, cadence: plan.cadence, amountMinor: planAmountMinor });
        if (fit === 'too_much') {
            return view(
                'plan_tight',
                planLine,
                capacity.status === 'none'
                    ? t('Money looks tight this cycle. Keep essentials covered; we can make the next step smaller or later.')
                    : t('This plan looks bigger than this cycle has room for. You can make it smaller.'),
                coachAction('adjust_plan'),
                [coachAction('add_savings')],
            );
        }

        const lastDue = lastDueKey(plan, todayKey);
        const acceptedKey = storedDateToKey(plan.acceptedAt);
        const snoozed = plan.snoozedUntil != null
            && (dayNumberFromKey(plan.snoozedUntil) ?? -Infinity) >= today;
        const remindersOn = plan.reminders === 'in_app' && !snoozed;
        const dueApplies = lastDue != null
            && acceptedKey != null
            && (dayNumberFromKey(lastDue) as number) >= (dayNumberFromKey(acceptedKey) as number);

        if (remindersOn && dueApplies && input.activity != null && contributedSince(input.activity, lastDue as string) <= 0) {
            const dueMinor = Math.min(planAmountMinor, remainingMinor);
            const isToday = lastDue === todayKey;
            return view(
                isToday ? 'plan_due' : 'plan_not_recorded',
                isToday
                    ? fillTokens(t('{amount} planned for today'), { '{amount}': money(dueMinor, cur) })
                    : fillTokens(t('No contribution recorded since {date}'), { '{date}': fmtDay(lastDue as string) }),
                isToday
                    ? (projection
                        ? fillTokens(t('At this pace you’d finish by {date}.'), { '{date}': fmtDay(projection.finishKey) })
                        : null)
                    : t('That’s fine. Add it now, or make the next step smaller.'),
                coachAction('review_contribution'),
                [coachAction('adjust_plan'), coachAction('snooze')],
            );
        }

        const detailParts: string[] = [];
        if (nextDue) detailParts.push(fillTokens(t('Next: {date}'), { '{date}': fmtDay(nextDue) }));
        if (projection) detailParts.push(fillTokens(t('finish by {date}'), { '{date}': fmtDay(projection.finishKey) }));
        if (checkpointMinor != null && savedMinor < checkpointMinor) {
            detailParts.push(fillTokens(t('next checkpoint {amount}'), { '{amount}': money(checkpointMinor, cur) }));
        }
        return view('plan_on_track', planLine, detailParts.join(' · ') || null, coachAction('add_savings'), [coachAction('adjust_plan')]);
    }

    // ── No plan yet ──────────────────────────────────────────────────────────
    if (capacity.status === 'unknown') {
        const needsMoneyDetails = capacity.reason === 'no_income_or_budget';
        const detail = capacity.reason === 'irregular_income'
            ? t('Your income varies, so pick an amount to add when money comes in.')
            : capacity.reason === 'foreign_currency'
                ? t('This goal is in another currency, so I can’t check it against your money yet. Pick an amount that works for you.')
                : t('I can work out a timeline from an amount you choose, but I need up-to-date bills and income to check whether it fits.');
        const headline = requiredMinor != null && reqCadence
            ? fillTokens(t('{remaining} left. That date needs {amount} {cadence}.'), {
                '{remaining}': money(remainingMinor, cur),
                '{amount}': money(requiredMinor, cur),
                '{cadence}': cadenceWord(reqCadence),
            })
            : fillTokens(t('{remaining} left to save'), { '{remaining}': money(remainingMinor, cur) });
        return view(
            'no_plan_unknown',
            headline,
            detail,
            coachAction('set_amount'),
            needsMoneyDetails ? [coachAction('update_money')] : [],
        );
    }

    if (capacity.status === 'none' || affordableMinor == null) {
        return view(
            'no_plan_no_room',
            fillTokens(t('{remaining} left to save'), { '{remaining}': money(remainingMinor, cur) }),
            t('Your current plan leaves no room for another contribution. Keep essentials covered; we can revisit the date.'),
            null,
            [coachAction('set_amount')],
        );
    }

    // Known room: propose one manageable plan and explain why.
    const affordable = money(affordableMinor, cur);
    let headline: string;
    if (requiredMinor != null && requiredMinor > affordableMinor && reqCadence) {
        const proj = projectFinish({ remainingMinor, amountMinor: affordableMinor, firstDueKey: todayKey, cadence: affordCadence });
        headline = fillTokens(t('There’s {remaining} left. That date needs {required} {cadence}; your money has room for {affordable}.'), {
            '{remaining}': money(remainingMinor, cur),
            '{required}': money(requiredMinor, cur),
            '{cadence}': cadenceWord(reqCadence),
            '{affordable}': affordable,
        });
        return view(
            'no_plan_ready',
            headline,
            proj ? fillTokens(t('At {affordable} {cadence}, that’s {n} contributions.'), {
                '{affordable}': affordable,
                '{cadence}': cadenceWord(affordCadence),
                '{n}': String(proj.contributions),
            }) : null,
            coachAction('review_plan'),
        );
    }
    const proj = projectFinish({ remainingMinor, amountMinor: affordableMinor, firstDueKey: todayKey, cadence: affordCadence });
    headline = fillTokens(t('{affordable} {cadence} fits your money'), { '{affordable}': affordable, '{cadence}': cadenceWord(affordCadence) });
    return view(
        'no_plan_ready',
        headline,
        proj ? fillTokens(t('You’d finish by {date}.'), { '{date}': fmtDay(proj.finishKey) }) : null,
        coachAction('review_plan'),
    );
}

/** One line for the compact goal list card, or null when there is nothing worth saying. */
export function planSummaryLine(plan: GoalPlan | null, goal: CoachGoal, todayKey: string, formatDay: (key: string) => string = defaultFormatDay, recordedToday = false): string | null {
    if (!plan) return null;
    if (goal.target_amount > 0 && goal.current_amount >= goal.target_amount) return null;
    const cur = goal.currency;
    const amount = formatMoneyAnyCurrency(plan.amount, cur);
    const base = fillTokens(t('Plan: {amount} {cadence}'), { '{amount}': amount, '{cadence}': cadenceWord(plan.cadence) });
    // Same rule as the goal screen: a snoozed date is skipped, not "next".
    const today = dayNumberFromKey(todayKey);
    const snoozedThrough = plan.snoozedUntil != null ? dayNumberFromKey(plan.snoozedUntil) : null;
    // And a day that already has its saving is done, so "next" is the date after it.
    let fromKey = todayKey;
    if (today != null) {
        let from = recordedToday ? today + 1 : today;
        if (snoozedThrough != null && snoozedThrough >= today) from = Math.max(from, snoozedThrough + 1);
        fromKey = dayKeyFromNumber(from);
    }
    const next = nextDueOnOrAfter(plan.firstDueDate, plan.cadence, fromKey);
    return next ? `${base} · ${fillTokens(t('next {date}'), { '{date}': formatDay(next) })}` : base;
}

/**
 * "Not this time": hide the due prompt until the day before the NEXT scheduled
 * contribution, so it comes back on that day. Only the prompt is hidden; the
 * plan, the balance and the daily number are untouched.
 */
export function snoozeUntilKey(plan: Pick<GoalPlan, 'firstDueDate' | 'cadence'>, todayKey: string): string | null {
    if (!plan.firstDueDate || !isScheduledCadence(plan.cadence)) return null;
    const today = dayNumberFromKey(todayKey);
    if (today === null) return null;
    const next = nextDueOnOrAfter(plan.firstDueDate, plan.cadence, dayKeyFromNumber(today + 1));
    if (!next) return todayKey;
    return dayKeyFromNumber((dayNumberFromKey(next) as number) - 1);
}
