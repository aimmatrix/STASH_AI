// lib/sharedGoalPlan/planning.ts
//
// Deterministic planning for a SHARED goal: what each member has agreed to put
// in, whether the agreed amounts reach the target by the date, and what the
// viewer's own next step is. Pure — no clock, no network: callers pass today's
// LOCAL calendar key. The model never computes any of this; it only explains it.
//
// Four quantities are kept apart everywhere and never added together:
//   • saved      — goals.current_amount (recorded, confirmed money)
//   • remaining  — target − saved, floored at 0
//   • committed  — what members have AGREED to put in on future dates (a
//                  promise, never added to the saved balance)
//   • recorded   — contributions actually recorded since a commitment was
//                  accepted (used only to tell which planned dates are covered)
//
// FULFILMENT RULE (documented here, tested in __tests__/sharedGoalPlanning.test.ts)
//   A commitment is "amount per occurrence on a schedule" from its first date.
//   The member's NET recorded contributions to the goal since the commitment's
//   acceptance instant (contributions positive, withdrawals negative, in the
//   GOAL currency as the server stored them at the rate of the day) form a
//   pool. Occurrences are covered in date order: occurrence k (0-based) is
//   covered when pool ≥ (k + 1) × amount. So:
//     • partial  — a smaller contribution covers part of the earliest open
//                  occurrence; the rest of that occurrence stays open.
//     • extra    — anything above the open occurrence covers the next ones
//                  early, so the next date moves on only because money was
//                  recorded, never because a screen opened.
//     • early    — counts, as long as it was recorded after acceptance.
//     • late     — counts toward the earliest open occurrence.
//     • withdrawn— reduces the pool; a previously covered date can reopen.
//     • cross-currency — the goal-currency amount recorded on the row is used;
//                  no fixed future rate is ever promised.
//     • revised  — a revision resets acceptance, so counting starts again from
//                  the revision. History is kept on the goal; nothing is lost.
//   An open occurrence whose date has passed is "no contribution recorded",
//   never debt: it is not projected and not piled onto the next date.
//
// PROJECTION RULE
//   Only FUTURE occurrences (today included) that are not yet covered are
//   projected. A recorded contribution is therefore never counted again as an
//   outstanding occurrence, and a missed one is never assumed to happen.
//   "When money comes in" commitments have no dates and are never projected.
//   Every projection is conditional on those future contributions being
//   recorded; copy must say so.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import {
    isScheduledCadence,
    nthContributionDate,
    requiredPace,
    storedDateToKey,
    toMinor,
    type PlanCadence,
} from '../goalCoach/schedule';

// ── Inputs ───────────────────────────────────────────────────────────────────

export interface SharedCommitment {
    userId: string;
    /** Per occurrence, major units, in `currency` (the goal's at save time). */
    amount: number;
    currency: string;
    cadence: PlanCadence;
    /** 'YYYY-MM-DD'; null for 'when_paid'. */
    firstDueDate: string | null;
    revision: number;
    /** ISO instant the commitment (or its latest revision) was accepted. */
    acceptedAt: string;
    updatedAt?: string | null;
}

/** One recorded goal-ledger row: positive = contribution, negative = withdrawal. */
export interface MemberActivity {
    userId: string;
    /** Signed, GOAL currency, major units. */
    amount: number;
    /** ISO instant. */
    createdAt: string;
}

export interface RosterEntry {
    userId: string;
    isOwner: boolean;
}

// ── Roster ───────────────────────────────────────────────────────────────────

/**
 * The group's real headcount: verified membership only (owner + contributor
 * rows), each person once, owner first. Never derived from who has spoken in
 * chat. A duplicate owner row (the detail RPC UNIONs the creator with
 * goal_contributors without DISTINCT) is collapsed, keeping isOwner.
 */
export function dedupeRoster(entries: readonly { user_id?: string | null; userId?: string | null; is_creator?: boolean | null; isOwner?: boolean | null }[]): RosterEntry[] {
    const byId = new Map<string, RosterEntry>();
    for (const e of entries) {
        const id = (e.userId ?? e.user_id ?? '').trim();
        if (!id) continue;
        const owner = e.isOwner === true || e.is_creator === true;
        const prev = byId.get(id);
        byId.set(id, { userId: id, isOwner: owner || (prev?.isOwner ?? false) });
    }
    const all = [...byId.values()];
    return [...all.filter((r) => r.isOwner), ...all.filter((r) => !r.isOwner)];
}

// ── Per-member fulfilment ────────────────────────────────────────────────────

export type MemberStatus =
    /** Scheduled, and the earliest open occurrence is today. */
    | { kind: 'due_today'; dueKey: string; dueMinor: number }
    /** Scheduled, and the earliest open occurrence's date has passed. Not debt. */
    | { kind: 'not_recorded'; sinceKey: string; dueMinor: number; nextFutureKey: string }
    /** Scheduled, nothing open until a future date. */
    | { kind: 'upcoming'; nextKey: string; nextMinor: number }
    /** "When money comes in": no dates, no finish estimate. */
    | { kind: 'when_paid' }
    /** Bad data (unparseable date, non-positive amount). Shown, never projected. */
    | { kind: 'invalid' };

export interface MemberProgress {
    commitment: SharedCommitment;
    amountMinor: number;
    /** Net recorded since acceptance, floored at 0 for coverage. */
    recordedMinor: number;
    coveredCount: number;
    /** Part of the earliest open occurrence already covered. */
    partialMinor: number;
    status: MemberStatus;
}

function instantMs(iso: string | null | undefined): number | null {
    if (!iso) return null;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
}

/** Net recorded minor units for one member since an instant (inclusive). */
export function recordedSince(
    activity: readonly MemberActivity[],
    userId: string,
    sinceIso: string,
    currency: string,
): number {
    const since = instantMs(sinceIso);
    if (since === null) return 0;
    let net = 0;
    for (const row of activity) {
        if (row.userId !== userId) continue;
        const at = instantMs(row.createdAt);
        if (at === null || at < since) continue;
        const amt = Number(row.amount);
        if (!Number.isFinite(amt)) continue;
        net += toMinor(amt, currency);
    }
    return net;
}

/** Bound on schedule walks: no plan here legitimately needs more occurrences. */
const MAX_OCCURRENCES = 2000;

export function memberProgress(
    commitment: SharedCommitment,
    activity: readonly MemberActivity[],
    todayKey: string,
    opts: { snoozedThroughKey?: string | null } = {},
): MemberProgress {
    const cur = commitment.currency;
    const amountMinor = toMinor(commitment.amount, cur);
    const net = recordedSince(activity, commitment.userId, commitment.acceptedAt, cur);
    const recordedMinor = Math.max(0, net);
    const base = { commitment, amountMinor, recordedMinor };

    if (!isScheduledCadence(commitment.cadence)) {
        return { ...base, coveredCount: 0, partialMinor: 0, status: { kind: 'when_paid' } };
    }
    const today = dayNumberFromKey(todayKey);
    const first = commitment.firstDueDate ? dayNumberFromKey(commitment.firstDueDate) : null;
    if (amountMinor <= 0 || today === null || first === null) {
        return { ...base, coveredCount: 0, partialMinor: 0, status: { kind: 'invalid' } };
    }

    const coveredCount = Math.min(MAX_OCCURRENCES, Math.floor(recordedMinor / amountMinor));
    const partialMinor = recordedMinor - coveredCount * amountMinor;
    const openKey = nthContributionDate(commitment.firstDueDate as string, commitment.cadence, coveredCount);
    const open = dayNumberFromKey(openKey) as number;
    const dueMinor = amountMinor - partialMinor;

    // "Not this time" hides the prompt through a day; it changes no dates.
    const snoozed = opts.snoozedThroughKey ? dayNumberFromKey(opts.snoozedThroughKey) : null;
    const promptHidden = snoozed !== null && snoozed >= today;

    let status: MemberStatus;
    if (open > today || promptHidden) {
        const nextKey = open > today ? openKey : firstFutureKey(commitment, coveredCount, today + 1);
        const nextMinor = nextKey === openKey ? dueMinor : amountMinor;
        status = { kind: 'upcoming', nextKey, nextMinor };
    } else if (open === today) {
        status = { kind: 'due_today', dueKey: openKey, dueMinor };
    } else {
        status = {
            kind: 'not_recorded',
            sinceKey: openKey,
            dueMinor,
            nextFutureKey: firstFutureKey(commitment, coveredCount, today),
        };
    }
    return { ...base, coveredCount, partialMinor, status };
}

/** First schedule date on or after `fromDay` with index ≥ `fromIndex`. */
function firstFutureKey(c: SharedCommitment, fromIndex: number, fromDay: number): string {
    for (let k = fromIndex; k < fromIndex + MAX_OCCURRENCES; k++) {
        const key = nthContributionDate(c.firstDueDate as string, c.cadence as Exclude<PlanCadence, 'when_paid'>, k);
        if ((dayNumberFromKey(key) as number) >= fromDay) return key;
    }
    return dayKeyFromNumber(fromDay);
}

// ── Group projection ─────────────────────────────────────────────────────────

export interface ProjectedContribution {
    userId: string;
    dateKey: string;
    minor: number;
}

export type GroupPlanStatus =
    | 'funded'           // nothing left to save
    | 'no_commitments'   // nobody has chosen a contribution
    | 'flexible_only'    // only "when money comes in" commitments: no dates to project
    | 'on_track'         // dated goal; agreed amounts reach the target by the date
    | 'gap'              // dated goal; agreed amounts leave a gap at the date
    | 'date_passed'      // dated goal whose date is behind us, still short
    | 'undated';         // no date; completion (if any) is the only projection

export interface CadenceTotal {
    cadence: Exclude<PlanCadence, 'when_paid'>;
    minor: number;
}

export interface GroupPlan {
    status: GroupPlanStatus;
    currency: string;
    savedMinor: number;
    targetMinor: number;
    remainingMinor: number;
    deadlineKey: string | null;
    deadlinePassed: boolean;
    /** Verified roster, deduped. */
    memberCount: number;
    /** Members (in the roster) with an active commitment in the goal currency. */
    committedCount: number;
    members: MemberProgress[];
    /** Committed by members who have left, or in another currency: not counted. */
    excluded: { userId: string; reason: 'not_a_member' | 'currency_mismatch' }[];
    /** Agreed amounts per cadence (scheduled commitments only). */
    perCadence: CadenceTotal[];
    flexibleCount: number;
    /** Future, uncovered, agreed contributions on or before the deadline (capped at remaining). */
    projectedByDeadlineMinor: number | null;
    /** remaining − projectedByDeadline; null when undated. */
    gapMinor: number | null;
    /** Date the agreed schedule would reach the target, or null if it never does in range. */
    completionKey: string | null;
    /** Contribution dates to completion, when every schedule shares one set of dates. */
    roundsToFinish: number | null;
    /** The shared cadence when every scheduled commitment shares one. */
    uniformCadence: Exclude<PlanCadence, 'when_paid'> | null;
    /** Contribution dates left on or before the deadline at that shared cadence. */
    roundsByDeadline: number | null;
}

export interface GroupPlanInput {
    goal: {
        target_amount: number | null;
        current_amount: number | null;
        target_date?: string | null;
        currency: string;
    };
    roster: RosterEntry[];
    commitments: readonly SharedCommitment[];
    activity: readonly MemberActivity[];
    todayKey: string;
    /** The VIEWER's own snooze (private; only ever applied to their row). */
    viewer?: { userId: string; snoozedThroughKey?: string | null } | null;
}

/** All future, uncovered occurrences of one member, oldest first, until `needMinor` is met. */
function futureContributions(p: MemberProgress, todayDay: number, needMinor: number, untilDay: number | null): ProjectedContribution[] {
    const c = p.commitment;
    if (!isScheduledCadence(c.cadence) || p.status.kind === 'invalid' || p.status.kind === 'when_paid') return [];
    const out: ProjectedContribution[] = [];
    let total = 0;
    for (let k = p.coveredCount; k < p.coveredCount + MAX_OCCURRENCES; k++) {
        const key = nthContributionDate(c.firstDueDate as string, c.cadence, k);
        const day = dayNumberFromKey(key) as number;
        if (untilDay !== null && day > untilDay) break;
        if (day < todayDay) continue; // missed: never assumed to happen
        const minor = k === p.coveredCount ? p.amountMinor - p.partialMinor : p.amountMinor;
        out.push({ userId: c.userId, dateKey: key, minor });
        total += minor;
        if (total >= needMinor) break;
    }
    return out;
}

function sameDates(a: SharedCommitment, b: SharedCommitment): boolean {
    if (a.cadence !== b.cadence || !a.firstDueDate || !b.firstDueDate) return false;
    const da = dayNumberFromKey(a.firstDueDate);
    const db = dayNumberFromKey(b.firstDueDate);
    if (da === null || db === null) return false;
    if (a.cadence === 'monthly') return a.firstDueDate.slice(8) === b.firstDueDate.slice(8);
    const step = a.cadence === 'weekly' ? 7 : 14;
    return ((da - db) % step + step) % step === 0;
}

export function buildGroupPlan(input: GroupPlanInput): GroupPlan {
    const currency = input.goal.currency;
    const targetMinor = Math.max(0, toMinor(Number(input.goal.target_amount ?? 0), currency));
    const savedMinor = toMinor(Number(input.goal.current_amount ?? 0), currency);
    const remainingMinor = Math.max(0, targetMinor - savedMinor);
    const deadlineKey = storedDateToKey(input.goal.target_date ?? null);
    const todayDay = dayNumberFromKey(input.todayKey) as number;
    const deadlineDay = deadlineKey ? dayNumberFromKey(deadlineKey) : null;
    const deadlinePassed = deadlineDay !== null && deadlineDay < todayDay;

    const rosterIds = new Set(input.roster.map((r) => r.userId));
    const excluded: GroupPlan['excluded'] = [];
    const seen = new Set<string>();
    const members: MemberProgress[] = [];
    for (const c of input.commitments) {
        if (seen.has(c.userId)) continue; // one commitment per member
        seen.add(c.userId);
        if (!rosterIds.has(c.userId)) { excluded.push({ userId: c.userId, reason: 'not_a_member' }); continue; }
        if ((c.currency ?? '').toUpperCase() !== currency.toUpperCase()) {
            excluded.push({ userId: c.userId, reason: 'currency_mismatch' });
            continue;
        }
        const snooze = input.viewer && input.viewer.userId === c.userId ? input.viewer.snoozedThroughKey ?? null : null;
        members.push(memberProgress(c, input.activity, input.todayKey, { snoozedThroughKey: snooze }));
    }

    const scheduled = members.filter((m) => m.status.kind !== 'when_paid' && m.status.kind !== 'invalid');
    const flexibleCount = members.filter((m) => m.status.kind === 'when_paid').length;

    const perCadenceMap = new Map<Exclude<PlanCadence, 'when_paid'>, number>();
    for (const m of scheduled) {
        const cad = m.commitment.cadence as Exclude<PlanCadence, 'when_paid'>;
        perCadenceMap.set(cad, (perCadenceMap.get(cad) ?? 0) + m.amountMinor);
    }
    const order: Exclude<PlanCadence, 'when_paid'>[] = ['weekly', 'fortnightly', 'monthly'];
    const perCadence = order.filter((c) => perCadenceMap.has(c)).map((c) => ({ cadence: c, minor: perCadenceMap.get(c) as number }));
    const uniformCadence = perCadence.length === 1 ? perCadence[0].cadence : null;
    const aligned = scheduled.length > 0 && scheduled.every((m) => sameDates(m.commitment, scheduled[0].commitment));

    // Every future occurrence up to whatever finishes the goal (bounded).
    const events: ProjectedContribution[] = [];
    if (remainingMinor > 0) {
        for (const m of scheduled) events.push(...futureContributions(m, todayDay, remainingMinor, null));
        events.sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : a.userId.localeCompare(b.userId)));
    }

    let completionKey: string | null = null;
    let running = 0;
    const datesToFinish = new Set<string>();
    for (const e of events) {
        running += e.minor;
        datesToFinish.add(e.dateKey);
        if (running >= remainingMinor) { completionKey = e.dateKey; break; }
    }

    let projectedByDeadlineMinor: number | null = null;
    if (deadlineDay !== null) {
        const sum = events
            .filter((e) => (dayNumberFromKey(e.dateKey) as number) <= deadlineDay)
            .reduce((s, e) => s + e.minor, 0);
        projectedByDeadlineMinor = Math.min(remainingMinor, sum);
    }
    const gapMinor = projectedByDeadlineMinor === null ? null : remainingMinor - projectedByDeadlineMinor;

    let roundsByDeadline: number | null = null;
    if (uniformCadence && aligned && deadlineKey && !deadlinePassed) {
        const anchor = scheduled[0].commitment.firstDueDate as string;
        let n = 0;
        for (let k = 0; k < MAX_OCCURRENCES; k++) {
            const day = dayNumberFromKey(nthContributionDate(anchor, uniformCadence, k)) as number;
            if (day > (deadlineDay as number)) break;
            if (day >= todayDay) n++;
        }
        roundsByDeadline = n;
    }

    let status: GroupPlanStatus;
    if (remainingMinor <= 0) status = 'funded';
    else if (members.length === 0) status = 'no_commitments';
    else if (scheduled.length === 0) status = 'flexible_only';
    else if (deadlineKey === null) status = 'undated';
    else if (deadlinePassed) status = 'date_passed';
    else status = (gapMinor ?? 0) > 0 ? 'gap' : 'on_track';

    return {
        status,
        currency,
        savedMinor,
        targetMinor,
        remainingMinor,
        deadlineKey,
        deadlinePassed,
        memberCount: input.roster.length,
        committedCount: members.length,
        members,
        excluded,
        perCadence,
        flexibleCount,
        projectedByDeadlineMinor,
        gapMinor,
        completionKey,
        roundsToFinish: completionKey && uniformCadence && aligned ? datesToFinish.size : null,
        uniformCadence,
        roundsByDeadline,
    };
}

// ── Hypothetical scenarios ───────────────────────────────────────────────────

export interface EqualSplitExample {
    /** Per member, per week, rounded UP to a minor unit. ILLUSTRATIVE ONLY. */
    perMemberMinor: number;
    perGroupMinor: number;
    weeks: number;
    memberCount: number;
}

/**
 * "If everyone put in the same each week": an example to help someone start.
 * Never evidence that anyone can afford it or has agreed to it. Null when it
 * would be meaningless (no date, date passed, nothing left, under 2 members).
 */
export function equalSplitExample(input: {
    remainingMinor: number;
    deadlineKey: string | null;
    todayKey: string;
    memberCount: number;
}): EqualSplitExample | null {
    if (!input.deadlineKey || input.remainingMinor <= 0 || input.memberCount < 2) return null;
    const pace = requiredPace({
        remainingMinor: input.remainingMinor,
        firstDueKey: input.todayKey,
        cadence: 'weekly',
        deadlineKey: input.deadlineKey,
    });
    if (!pace || pace.deadlinePassed || pace.opportunities <= 0) return null;
    return {
        perGroupMinor: pace.perContributionMinor,
        perMemberMinor: Math.ceil(pace.perContributionMinor / input.memberCount),
        weeks: pace.opportunities,
        memberCount: input.memberCount,
    };
}

/** The viewer's own row in a built plan, if they have one. */
export function viewerProgress(plan: GroupPlan, viewerId: string | null | undefined): MemberProgress | null {
    if (!viewerId) return null;
    return plan.members.find((m) => m.commitment.userId === viewerId) ?? null;
}

/**
 * What changes if the viewer's commitment becomes `draft` (or ends, with null).
 * Others' commitments are untouched: a reduction is never silently
 * redistributed to anyone else.
 */
export function withViewerCommitment(
    input: GroupPlanInput,
    viewerId: string,
    draft: Omit<SharedCommitment, 'userId'> | null,
): GroupPlan {
    const others = input.commitments.filter((c) => c.userId !== viewerId);
    return buildGroupPlan({
        ...input,
        commitments: draft ? [...others, { ...draft, userId: viewerId }] : others,
    });
}
