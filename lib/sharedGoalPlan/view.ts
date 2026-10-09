// lib/sharedGoalPlan/view.ts
//
// What the shared goal screen says, and which ONE action is primary, for each
// state of a group plan. Pure: give it a built GroupPlan and the viewer, get
// back plain sentences and action ids. Every number comes from
// lib/sharedGoalPlan/planning.ts; nothing here estimates anything.
//
// Copy rules (docs/design/PRINCIPLES.md + the shared planning brief):
//   • A projection is always conditional on future contributions being recorded.
//   • "N of M members have chosen a contribution" — never "M − N declined".
//   • An equal split is labelled an example, never a suggestion of affordability.
//   • A date with nothing recorded is "No contribution recorded", never debt.
//   • Nobody is ranked or named as the cause of a gap.

import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { fillTokens, translateUiString as t } from '../i18n/translationStore';
import { pickedDateLabel } from '../planCopy';
import { toMajor, type PlanCadence } from '../goalCoach/schedule';
import { equalSplitExample, viewerProgress, type GroupPlan, type MemberProgress } from './planning';

export type SharedPlanAvailability = 'loading' | 'ready' | 'unavailable' | 'error';

export type SharedPlanActionId =
    | 'choose_contribution'   // no commitment yet → open the commitment editor
    | 'review_contribution'   // a planned date is due / not recorded → the existing add sheet, prefilled
    | 'add_contribution';     // nothing due → the existing add sheet

export interface SharedPlanView {
    /** The headline: what's true about the goal right now. */
    headline: string;
    /** What the agreed amounts mean for the date (null when nothing to say). */
    outcome: string | null;
    /** "2 of 3 members have chosen a contribution · Together: £30.00 a week". */
    commitments: string | null;
    /** The viewer's own commitment and timing. */
    mine: string | null;
    /** Shown under projections. */
    conditionalNote: string | null;
    /** An explanation when the plan could not be read; manual flows still work. */
    notice: string | null;
    /** The one primary action for this state, or null (completed / archived). */
    primary: { id: SharedPlanActionId; label: string } | null;
    /** A quiet secondary action ("Add a contribution without a plan"). */
    secondary: { id: SharedPlanActionId; label: string } | null;
    /** The amount to prefill in the add sheet (goal currency, major units). */
    prefillAmount: number | null;
    /** The date/target needs another look: say so, offer the owner a review. */
    needsRevision: boolean;
}

const money = (minor: number, cur: string) => formatMoneyAnyCurrency(toMajor(minor, cur), cur);

export function cadencePhrase(cadence: PlanCadence): string {
    switch (cadence) {
        case 'weekly': return t('a week');
        case 'fortnightly': return t('a fortnight');
        case 'monthly': return t('a month');
        case 'when_paid': return t('when money comes in');
    }
}

function contributionsWord(cadence: Exclude<PlanCadence, 'when_paid'>, n: number): string {
    if (cadence === 'weekly') return n === 1 ? t('weekly contribution') : t('weekly contributions');
    if (cadence === 'fortnightly') return n === 1 ? t('fortnightly contribution') : t('fortnightly contributions');
    return n === 1 ? t('monthly contribution') : t('monthly contributions');
}

/** "£30.00 a week" / "£20.00 a week + £100.00 a month" — agreed, scheduled only. */
export function combinedLine(plan: GroupPlan): string | null {
    if (plan.perCadence.length === 0) return null;
    return plan.perCadence.map((p) => `${money(p.minor, plan.currency)} ${cadencePhrase(p.cadence)}`).join(' + ');
}

export function commitmentCountLine(plan: GroupPlan): string {
    if (plan.committedCount === 0) return t('No one has chosen a contribution yet.');
    if (plan.committedCount >= plan.memberCount && plan.memberCount > 0) return t('Everyone has chosen a contribution.');
    return fillTokens(t('{n} of {m} members have chosen a contribution so far.'), {
        '{n}': String(plan.committedCount),
        '{m}': String(plan.memberCount),
    });
}

/** One member's chosen amount and timing, for the group plan sheet. */
export function memberCommitmentLine(m: MemberProgress, currency: string, formatDay = pickedDateLabel): string {
    const c = m.commitment;
    const amount = formatMoneyAnyCurrency(c.amount, currency);
    if (c.cadence === 'when_paid') return fillTokens(t('{amount} when money comes in'), { '{amount}': amount });
    const base = fillTokens(t('{amount} {cadence}'), { '{amount}': amount, '{cadence}': cadencePhrase(c.cadence) });
    return c.firstDueDate
        ? `${base} · ${fillTokens(t('from {date}'), { '{date}': formatDay(c.firstDueDate) })}`
        : base;
}

function mineLine(mine: MemberProgress | null, currency: string, formatDay: (k: string) => string): string | null {
    if (!mine) return t('You haven’t chosen a contribution.');
    const c = mine.commitment;
    const amount = formatMoneyAnyCurrency(c.amount, currency);
    const s = mine.status;
    switch (s.kind) {
        case 'when_paid':
            return fillTokens(t('You: {amount} when money comes in'), { '{amount}': amount });
        case 'due_today':
            return fillTokens(t('You: {amount} planned for today'), { '{amount}': money(s.dueMinor, currency) });
        case 'not_recorded':
            return fillTokens(t('No contribution recorded since {date}'), { '{date}': formatDay(s.sinceKey) });
        case 'upcoming':
            return `${fillTokens(t('You: {amount} {cadence}'), { '{amount}': amount, '{cadence}': cadencePhrase(c.cadence) })} · ${fillTokens(t('next {date}'), { '{date}': formatDay(s.nextKey) })}`;
        case 'invalid':
            return t('Your contribution needs a new date.');
    }
}

export function deriveSharedPlanView(input: {
    plan: GroupPlan | null;
    viewerId: string | null | undefined;
    availability: SharedPlanAvailability;
    archived?: boolean;
    /** The last refresh failed and this is the last good read. */
    stale?: boolean;
    todayKey: string;
    formatDay?: (key: string) => string;
}): SharedPlanView {
    const formatDay = input.formatDay ?? pickedDateLabel;
    const plan = input.plan;
    const add = { id: 'add_contribution' as const, label: t('Add contribution') };

    // Unreadable plan: keep the manual path, never pretend there is no plan.
    if (!plan || input.availability !== 'ready') {
        return {
            headline: '',
            outcome: null,
            commitments: null,
            mine: null,
            conditionalNote: null,
            notice: input.availability === 'loading'
                ? null
                : input.availability === 'unavailable'
                    ? t('Group plans aren’t switched on yet. You can still add contributions.')
                    : t('Couldn’t load the group plan. You can still add contributions.'),
            primary: input.archived ? null : add,
            secondary: null,
            prefillAmount: null,
            needsRevision: false,
        };
    }

    const cur = plan.currency;
    const remaining = money(plan.remainingMinor, cur);
    const mine = viewerProgress(plan, input.viewerId);

    if (plan.status === 'funded' || input.archived) {
        return {
            headline: plan.status === 'funded'
                ? fillTokens(t('Goal reached: {saved} saved together.'), { '{saved}': money(plan.savedMinor, cur) })
                : t('This goal is archived. Your savings and history are kept.'),
            outcome: null,
            commitments: null,
            mine: null,
            conditionalNote: null,
            notice: null,
            primary: null, // no further contribution requests
            secondary: null,
            prefillAmount: null,
            needsRevision: false,
        };
    }

    const headline = plan.deadlineKey && !plan.deadlinePassed
        ? fillTokens(t('{remaining} left to save by {date}.'), { '{remaining}': remaining, '{date}': formatDay(plan.deadlineKey) })
        : fillTokens(t('{remaining} left to save.'), { '{remaining}': remaining });

    let outcome: string | null = null;
    let needsRevision = false;
    const finish = (): string | null => {
        if (!plan.completionKey) return null;
        if (plan.roundsToFinish && plan.uniformCadence) {
            return fillTokens(t('Funding the remaining {remaining} would take {n} {contributions}, finishing {date}.'), {
                '{remaining}': remaining,
                '{n}': String(plan.roundsToFinish),
                '{contributions}': contributionsWord(plan.uniformCadence, plan.roundsToFinish),
                '{date}': formatDay(plan.completionKey),
            });
        }
        return fillTokens(t('At the agreed amounts, the target would be reached on {date}.'), { '{date}': formatDay(plan.completionKey) });
    };
    switch (plan.status) {
        case 'on_track':
            outcome = plan.completionKey
                ? fillTokens(t('At the agreed amounts, the target would be reached by {date}.'), { '{date}': formatDay(plan.completionKey) })
                : null;
            break;
        case 'gap': {
            needsRevision = true;
            const by = fillTokens(t('At the agreed amounts, {projected} would be added by {date}, leaving {gap}.'), {
                '{projected}': money(plan.projectedByDeadlineMinor ?? 0, cur),
                '{date}': formatDay(plan.deadlineKey as string),
                '{gap}': money(plan.gapMinor ?? 0, cur),
            });
            const f = finish();
            outcome = f ? `${by} ${f}` : by;
            break;
        }
        case 'date_passed': {
            needsRevision = true;
            const f = finish();
            outcome = f ? `${t('The date has passed.')} ${f}` : t('The date has passed.');
            break;
        }
        case 'undated':
            outcome = finish();
            break;
        case 'flexible_only':
            outcome = t('Contributions are added when money comes in, so there’s no finish date yet.');
            break;
        case 'no_commitments':
            outcome = plan.deadlineKey ? null : t('No date set. Choose a contribution to see when you’d finish.');
            break;
    }

    const combined = combinedLine(plan);
    const flexible = plan.flexibleCount > 0
        ? fillTokens(t('{n} adding when money comes in'), { '{n}': String(plan.flexibleCount) })
        : null;
    const together = [combined, flexible].filter(Boolean).join(' + ');
    const commitments = together
        ? `${commitmentCountLine(plan)} ${fillTokens(t('Together: {amounts}'), { '{amounts}': together })}`
        : commitmentCountLine(plan);

    // One primary action, from the VIEWER's own commitment state.
    let primary: SharedPlanView['primary'];
    let secondary: SharedPlanView['secondary'] = null;
    let prefillAmount: number | null = null;
    if (!mine) {
        primary = { id: 'choose_contribution', label: t('Choose my contribution') };
        secondary = { id: 'add_contribution', label: t('Add a contribution without a plan') };
    } else if (mine.status.kind === 'due_today' || mine.status.kind === 'not_recorded') {
        primary = { id: 'review_contribution', label: t('Review contribution') };
        prefillAmount = toMajor(mine.status.dueMinor, cur);
    } else {
        primary = add;
    }

    const hasProjection = plan.status === 'on_track' || plan.status === 'gap' || plan.status === 'undated'
        || (plan.status === 'date_passed' && !!plan.completionKey);

    return {
        headline,
        outcome,
        commitments,
        mine: mineLine(mine, cur, formatDay),
        conditionalNote: hasProjection ? t('Projections assume each planned contribution is recorded.') : null,
        notice: input.stale
            ? t('Showing the last saved plan. Couldn’t refresh it just now.')
            : plan.excluded.some((e) => e.reason === 'currency_mismatch')
                ? t('A contribution in another currency isn’t counted until it’s updated.')
                : null,
        primary,
        secondary,
        prefillAmount,
        needsRevision,
    };
}

/** "Example only: …" — an equal split to help someone start. Never advice. */
export function equalSplitLine(plan: GroupPlan, todayKey: string): string | null {
    const ex = equalSplitExample({
        remainingMinor: plan.remainingMinor,
        deadlineKey: plan.deadlinePassed ? null : plan.deadlineKey,
        todayKey,
        memberCount: plan.memberCount,
    });
    if (!ex) return null;
    return fillTokens(t('Example only: split equally, that’s {amount} a week each for {n} weeks. Each person chooses their own amount.'), {
        '{amount}': money(ex.perMemberMinor, plan.currency),
        '{n}': String(ex.weeks),
    });
}
