// lib/heroPlanLine.ts
//
// The ONE line under the hero number about plans and comebacks (spec:
// docs/design/sts-plans-2026-10-01.md, "What the user sees" 3). Pure: it takes what
// the dashboard already derived (buildPlanState via hooks/useDashboardData) and
// returns the text, where a tap goes, and nothing else. components/BalanceHeader.tsx
// only draws it, in the slot the "From tomorrow" note and the zero reasons use, and
// a plan line WINS over both (heroZeroState is plan-unaware: a day whose plans took
// everything would otherwise read "Budget used up").
//
// PRIORITY, highest first. The first that applies is the only line:
//   0. plans are more than the money left   "Your plans are more than you have left…" › plan sheet
//   1. a comeback started today             "Comeback starts tomorrow: £8.85 a day" › tracker
//   2. over today, no plan on today         "£15 over today. See your comeback plan" › offer
//      ...while a comeback is RUNNING       "£15 over today · Comeback: day 3 of 13" › tracker
//                                           (going over again never offers a second comeback)
//   3. a plan on today                      "Night out: £30 planned for today" › plan sheet
//   4. the day after a planned day          the result (not tappable) or "how much did it cost?" › check-in
//   5. a comeback is running                "Comeback: day 3 of 13 · 2 kept" › tracker
//      (no "· 2 kept" when the replay lacked days: tally withheld)
//      the morning after it ends            "Comeback done: 11 of 13 days kept." (not tappable;
//                                           nothing when the tally is withheld)
//   6. a plan is coming                     "Saving £1.54 a day for Fri: Night out" › plan sheet
//   else null: the existing zero reason / "From tomorrow" note, unchanged.
//
// Why shortfall is first: when the plans ask for more than the cycle holds, every
// other day reads £0 and "today is over" is merely today's spend against that £0 —
// not an overspend a comeback could mend. The same reason gates the comeback offer
// (isMeaningfulComebackOffer): no offer while the plans themselves are the problem,
// and none for a few pence that would not change what a day reads.
//
// Light imports only (types are erased): BalanceHeader imports the TYPE from here
// and must not drag the safe-to-spend engine into every test that renders the hero.

import { currencyMinorUnitFactor } from '../constants/Currencies';
import {
    formatPlanMoney,
    planDayLabel,
    planLabelText,
    planTf,
} from './planCopy';
import { translateUiString } from './i18n/translationStore';
import type { BigDayResult, ComebackOffer, ComebackProgress, PlannedDay, SpendPlanRow } from './spendPlans';

export type HeroPlanTarget = 'comeback' | 'plan' | 'checkin';

export type HeroPlanLineKind =
    | 'shortfall'
    | 'comeback_pending'
    | 'comeback_offer'
    | 'comeback_over'
    | 'planned_today'
    | 'day_after_result'
    | 'day_after_ask'
    | 'comeback_active'
    | 'comeback_done'
    | 'saving_for';

export interface HeroPlanLine {
    /** Finished, translated, bidi-isolated copy: render with translate={false}. */
    text: string;
    /** What a tap opens; null = a plain statement (no chevron, not pressable). */
    target: HeroPlanTarget | null;
    /** Which rule produced the line (tests, analytics). */
    kind: HeroPlanLineKind;
    /** 'plan': the big day to open. 'checkin': the day being asked about. */
    planId?: string;
    /** 'comeback': which state of the sheet the line is about. */
    view?: 'offer' | 'tracker';
    /** 'checkin': the plan's own words, the note Quick Expense is opened with. */
    label?: string | null;
}

/** The slice of the dashboard's `planDetail` this reads (see PlanState in lib/spendPlans.ts). */
export interface HeroPlanDetail {
    supported: boolean;
    plannedToday: PlannedDay | null;
    plansAhead: PlannedDay[];
    planAdjustment: number;
    planShortfall: number;
    comebackProgress: ComebackProgress | null;
    yesterdayBigDayResult: BigDayResult | null;
    comebackOffer: Pick<ComebackOffer, 'over' | 'unplannedDaily' | 'normalDaily'> | null;
}

export interface HeroPlanLineInput {
    planDetail: HeroPlanDetail | null | undefined;
    /** The latest active comeback row (the deal: `daily_amount`). */
    activeComeback?: Pick<SpendPlanRow, 'id' | 'daily_amount'> | null;
    /** The active big day dated yesterday (its label and planned amount). */
    yesterdayBigDay?: Pick<SpendPlanRow, 'id' | 'label' | 'amount'> | null;
    /** The home currency the figures are in. */
    currencyCode: string;
    /** The instant the engine result was derived at (day labels read from it). */
    now: Date;
}

/** Half a minor unit of the currency: below this a figure is "nothing". */
const halfUnit = (currencyCode: string): number => 0.5 / currencyMinorUnitFactor(currencyCode);

/**
 * Whether a comeback is worth offering: today is over, there is money to spread,
 * and spreading it would actually change what a day reads (a few pence over is not
 * a comeback). `planShortfall` > 0 means the plans themselves are the problem, so
 * there is nothing to "get back on track" to.
 */
export function isMeaningfulComebackOffer(
    offer: Pick<ComebackOffer, 'unplannedDaily' | 'normalDaily'> | null | undefined,
    planShortfall: number | null | undefined,
    currencyCode: string,
): boolean {
    if (!offer) return false;
    const eps = halfUnit(currencyCode);
    if ((planShortfall ?? 0) > eps) return false;
    if (!(offer.unplannedDaily > eps)) return false;
    // A day must read at least one minor unit lower for the offer to mean anything.
    return offer.normalDaily - offer.unplannedDaily >= 2 * eps - 1e-9;
}

/** The slice of a plan-sheet snapshot (lib/planSheetState.ts) the offer check reads. */
export interface ComebackOfferCheck {
    supported: boolean;
    currencyCode: string;
    state: {
        plannedToday: unknown;
        planShortfall: number;
        comebackOffer: Pick<ComebackOffer, 'unplannedDaily' | 'normalDaily'> | null;
        activeComeback: unknown;
        comebackProgress: Pick<ComebackProgress, 'started' | 'finished'> | null;
    };
}

/** A comeback that has begun and not yet ended: today is one of its days. */
function comebackIsRunning(state: ComebackOfferCheck['state']): boolean {
    return !!state.activeComeback && !!state.comebackProgress
        && state.comebackProgress.started && !state.comebackProgress.finished;
}

/**
 * What going over today means for the comeback, the one rule the hero line, the comeback
 * sheet and the logged-expense toast share, so they can never disagree:
 *   'offer'    today is over and worth a comeback, plans are available, no plan on today (a
 *              planned day over its amount raises the amount in the plan sheet instead) and no
 *              comeback is in flight: offer one.
 *   'running'  the same, but a comeback is RUNNING (started, not finished): going over again
 *              never offers a second one. Say so and show the tracker, where today reads 'over'.
 *   null       nothing to say: not over, not worth it, plans unavailable, a plan on today, or a
 *              comeback was started TODAY (it begins tomorrow: the hero says so, and nothing
 *              re-offers what the user just accepted).
 */
export function comebackOverState(snapshot: ComebackOfferCheck): 'offer' | 'running' | null {
    const { state } = snapshot;
    if (!snapshot.supported || !state.comebackOffer || state.plannedToday) return null;
    const pending = !!state.activeComeback && !!state.comebackProgress
        && !state.comebackProgress.started && !state.comebackProgress.finished;
    if (pending) return null;
    if (!isMeaningfulComebackOffer(state.comebackOffer, state.planShortfall, snapshot.currencyCode)) return null;
    return comebackIsRunning(state) ? 'running' : 'offer';
}

/** Whether a NEW comeback can be offered right now (see comebackOverState: never while one is running). */
export function comebackOfferAvailable(snapshot: ComebackOfferCheck): boolean {
    return comebackOverState(snapshot) === 'offer';
}

function planLine(
    kind: HeroPlanLineKind,
    text: string,
    target: HeroPlanTarget | null,
    extra: Partial<Pick<HeroPlanLine, 'planId' | 'view' | 'label'>> = {},
): HeroPlanLine {
    return { kind, text, target, ...extra };
}

/** The line to show under the hero number, or null when no plan line applies. */
export function heroPlanLine(input: HeroPlanLineInput): HeroPlanLine | null {
    const { planDetail: detail, activeComeback, yesterdayBigDay, currencyCode, now } = input;
    if (!detail || !detail.supported) return null;

    const eps = halfUnit(currencyCode);
    const money = (n: number) => formatPlanMoney(n, currencyCode);
    const progress = detail.comebackProgress;
    const firstPlanId = detail.plannedToday?.id ?? detail.plansAhead[0]?.id;

    // 0. The plans ask for more than the cycle holds.
    if (detail.planShortfall > eps) {
        return planLine('shortfall', translateUiString('Your plans are more than you have left. Tap to change them'),
            firstPlanId ? 'plan' : null, firstPlanId ? { planId: firstPlanId } : {});
    }

    // 1. A comeback was started today: it begins tomorrow.
    if (activeComeback && progress && !progress.started && !progress.finished) {
        return planLine('comeback_pending',
            planTf('Comeback starts tomorrow: {amount} a day', { '{amount}': money(activeComeback.daily_amount ?? 0) }),
            'comeback', { view: 'tracker' });
    }

    // 2. Over today with no plan on today (a plan day over its amount is line 3: the
    //    sheet it opens is where the amount is raised).
    if (!detail.plannedToday && detail.comebackOffer
        && isMeaningfulComebackOffer(detail.comebackOffer, detail.planShortfall, currencyCode)) {
        // A comeback is already RUNNING: never a second offer. Say where they are in it
        // (today reads 'over' there) and open the tracker.
        if (activeComeback && progress && progress.started && !progress.finished) {
            return planLine('comeback_over',
                planTf('{amount} over today · Comeback: day {day} of {total}', {
                    '{amount}': money(detail.comebackOffer.over),
                    '{day}': String(progress.dayIndex),
                    '{total}': String(progress.totalDays),
                }),
                'comeback', { view: 'tracker' });
        }
        return planLine('comeback_offer',
            planTf('{amount} over today. See your comeback plan', { '{amount}': money(detail.comebackOffer.over) }),
            'comeback', { view: 'offer' });
    }

    // 3. Today is a planned day.
    if (detail.plannedToday) {
        const plan = detail.plannedToday;
        const label = planLabelText(plan.label);
        return planLine('planned_today',
            label
                ? planTf('{label}: {amount} planned for today', { '{label}': label, '{amount}': money(plan.amount) })
                : planTf('{amount} planned for today', { '{amount}': money(plan.amount) }),
            plan.id ? 'plan' : null, plan.id ? { planId: plan.id } : {});
    }

    // 4. The day after a planned day: how it went, or the one question.
    const result = detail.yesterdayBigDayResult;
    if (yesterdayBigDay && result) {
        const name = planLabelText(yesterdayBigDay.label) || translateUiString('Yesterday');
        if (result.kind === 'ask') {
            return planLine('day_after_ask',
                planTf('{label}: how much did it cost?', { '{label}': name }),
                'checkin', { planId: yesterdayBigDay.id, label: yesterdayBigDay.label });
        }
        const vars = {
            '{label}': name,
            '{spent}': money(result.spent),
            '{planned}': money(yesterdayBigDay.amount),
            '{diff}': money(result.diff),
        };
        const template = result.kind === 'under'
            ? '{label}: {spent} of {planned}. {diff} went back into your days.'
            : result.kind === 'over'
                ? '{label}: {spent}, {diff} over. Your other days cover it.'
                : '{label}: {spent} of {planned}. Right on plan.';
        return planLine('day_after_result', planTf(template, vars), null);
    }

    // 5. A comeback: running, or finished yesterday (the one morning it says so).
    if (progress && activeComeback) {
        if (progress.finished) {
            // Past its one morning it says nothing (the dashboard closes it) and
            // must not hide an unrelated plan line below.
            // (A withheld tally says nothing: "11 of 13 kept" over missing days would be a guess.)
            if (progress.finishedYesterday && progress.tallyKnown !== false) {
                return planLine('comeback_done',
                    planTf('Comeback done: {kept} of {total} days kept.', {
                        '{kept}': String(progress.kept),
                        '{total}': String(progress.totalDays),
                    }), null);
            }
        } else if (progress.started) {
            const vars = { '{day}': String(progress.dayIndex), '{total}': String(progress.totalDays), '{kept}': String(progress.kept) };
            // "0 kept" on day one would read as a failure: say it once a day has passed. And
            // not at all when the replay lacked days (tally withheld): the day count only.
            const template = progress.tallyKnown !== false && progress.kept + progress.missed > 0
                ? 'Comeback: day {day} of {total} · {kept} kept'
                : 'Comeback: day {day} of {total}';
            return planLine('comeback_active', planTf(template, vars), 'comeback', { view: 'tracker' });
        }
    }

    // 6. A planned day is coming: what the other days give up for it.
    const next = detail.plansAhead[0];
    if (next && detail.planAdjustment < -eps) {
        const saving = money(-detail.planAdjustment);
        const label = detail.plansAhead.length === 1 ? planLabelText(next.label) : '';
        const vars = {
            '{amount}': saving,
            '{day}': planDayLabel(next.date, now),
            '{label}': label,
            '{count}': String(detail.plansAhead.length),
        };
        const template = detail.plansAhead.length > 1
            ? 'Saving {amount} a day for {count} planned days'
            : label ? 'Saving {amount} a day for {day}: {label}' : 'Saving {amount} a day for {day}';
        return planLine('saving_for', planTf(template, vars),
            next.id ? 'plan' : null, next.id ? { planId: next.id } : {});
    }

    return null;
}
