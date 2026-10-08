// lib/goalCoach/noteContract.ts
//
// The device side of the goal_coach_note contract. The validator is the SAME
// file the edge function runs (supabase/functions/_shared/goalCoachNote.ts has
// no Deno APIs or imports), so the two can never drift. The device re-checks
// every reply anyway: a note that fails validation is dropped and the
// deterministic copy stands.

import {
    COACH_NOTE_VERSION,
    validateCoachNote,
    type CoachNoteIntent,
    type CoachNoteRequest,
} from '../../supabase/functions/_shared/goalCoachNote';
import type { CoachView } from './coach';
import type { GoalPlan } from './types';

export { validateCoachNote, COACH_NOTE_VERSION };
export type { CoachNoteIntent };

const INTENTS_BY_STATE: Partial<Record<CoachView['state'], CoachNoteIntent[]>> = {
    no_plan_ready: ['encourage'],
    plan_on_track: ['encourage'],
    plan_when_paid: ['encourage'],
    plan_due: ['encourage'],
    plan_tight: ['reassure'],
    no_plan_no_room: ['reassure'],
    plan_not_recorded: ['recover', 'reassure'],
    deadline_passed: ['recover', 'reassure'],
};

/**
 * Should we ask Atlas for a line at all? Only when it can add something the
 * deterministic copy cannot: the user's own reason, or warmth in a hard moment.
 * Never after a contribution (no follow-up ask), never for completed goals.
 */
export function noteWorthFetching(view: CoachView, plan: GoalPlan | null, isShared: boolean): boolean {
    if (!INTENTS_BY_STATE[view.state]) return false;
    if (plan?.reason && !isShared) return true;
    return view.state === 'plan_tight' || view.state === 'plan_not_recorded' || view.state === 'deadline_passed' || view.state === 'no_plan_no_room';
}

function progressBand(view: CoachView): CoachNoteRequest['progress_band'] {
    const { savedMinor, targetMinor } = view.facts;
    const pct = targetMinor > 0 ? (savedMinor / targetMinor) * 100 : 0;
    return pct < 25 ? '0-25' : pct < 50 ? '25-50' : pct < 75 ? '50-75' : '75-100';
}

export function buildCoachNoteRequest(view: CoachView, plan: GoalPlan | null, isShared: boolean): CoachNoteRequest | null {
    const intents = INTENTS_BY_STATE[view.state];
    if (!intents) return null;
    return {
        version: COACH_NOTE_VERSION,
        state: view.state,
        has_plan: !!plan,
        cadence: plan?.cadence ?? null,
        capacity: view.facts.capacityStatus,
        progress_band: progressBand(view),
        is_shared: isShared,
        allowed_intents: intents,
        reason: isShared ? null : plan?.reason ?? null,
    };
}

/** Cache key: a note is reused only while every fact it was written for still holds. */
export function coachNoteKey(req: CoachNoteRequest, planRevision: number | null): string {
    return JSON.stringify([req.version, req.state, req.has_plan, req.cadence, req.capacity, req.progress_band, req.reason, planRevision]);
}
