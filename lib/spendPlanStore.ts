// lib/spendPlanStore.ts
//
// Every WRITE to `spend_plans` goes through here (the one read is
// lib/spendPlansLoader.ts). One module so the rules live in one place:
//
//   • one ACTIVE big day per date — planning a date that already has a plan
//     CHANGES that row, it never adds a second one (the table has a partial unique
//     index on (user_id, day) where kind='big_day' and status='active');
//   • cancelling is status 'cancelled', finishing is 'done' — rows are never
//     deleted, so what happened stays readable;
//   • starting a comeback is ONE database call (public.start_spend_comeback): it
//     closes every older active comeback ('done') and inserts the new one in a
//     single transaction, so "the" comeback is always the one active row (the table
//     has a partial unique index on (user_id) where kind='comeback' and
//     status='active'); retrying the same start returns the row that exists. A comeback
//     that is already RUNNING is never closed by a late start: the call hands that row
//     back and the result says `alreadyRunning`, so the sheet shows its tracker instead
//     of claiming a start that did not happen;
//   • re-planning a date after a home-currency change moves the row to the new currency
//     (the engine ignores plans in any other currency, so a row left behind would be
//     saved "successfully" and then do nothing);
//   • the write boundary holds the invariants a stale or hostile caller could break:
//     a big day can't be dated before the user's local today, an amount is finite,
//     above zero and within its CURRENCY's cap (the Atlas proposal cap: 1,000,000,
//     NGN 100,000,000), and every money value is rounded to the currency's minor unit
//     (OMR keeps its 3rd decimal; the columns are NUMERIC(16,3));
//   • a change can be CONDITIONAL on the row being unchanged since it was read
//     (updateBigDay's `expectedUpdatedAt`): a plan edited, cancelled or closed on another
//     device since is refused as 'stale' rather than overwritten (no lost update);
//   • cancelling can be conditional the same way (cancelPlan's `expectedUpdatedAt`): a plan
//     edited elsewhere since it was read is refused as 'stale', never cancelled blind;
//   • cancelling refuses a big day that is already over ('past'): the query only matches a
//     big day dated the local today or later, so a sheet left open across midnight can't;
//   • planning a NEW date never overwrites a plan another device made for it first: when the
//     insert loses that race (23505) the call returns 'stale' and the caller redraws from
//     fresh state, so the user sees the winner's numbers before choosing to replace them;
//   • after a successful write this device notes WHEN the plans changed
//     (lib/planChangedMarker: a failed Home refresh must not restore an older cached
//     snapshot as current) and the dashboard is told to refetch (emitDashboardInvalidate,
//     the same signal logging an expense uses), so the number on the hero moves
//     straight away.
//
// NO upsert. PostgREST's onConflict sends `ON CONFLICT (user_id, day)` without the
// partial index's WHERE clause, so Postgres cannot infer the index and errors. A
// plain select-then-update/insert is used instead, and a unique-violation (23505)
// from a second tab racing us is refused as 'stale' (never turned into an update).
//
// This is a NEW table, so plain insert/update from the client is fine: the
// profiles upsert 42501 trap (column grants) does not apply (migration
// 20261001120000_spend_plans.sql grants insert/update to `authenticated`).
//
// Writes report through a result object, never a throw, so a sheet can show one
// quiet line ("Couldn't save that. Try again.") and keep what the user typed.

import { roundMoney } from '../constants/Currencies';
import { dayNumberFromKey, localDayNumber } from '../utils/calendarDays';
import { Analytics } from './analytics';
import { proposalAmountCap } from './api/geminiWrapper';
import { localDayKey } from './localDay';
import { emitDashboardInvalidate } from './offlineEvents';
import { recordPlanChanged } from './planChangedMarker';
import {
    PLAN_WRITE_PAST,
    PLAN_WRITE_STALE,
    SPEND_PLAN_COLUMNS,
    cleanPlanLabel,
    normalizeSpendPlanRow,
    type SpendPlanRow,
    type SpendPlanSource,
} from './spendPlans';
import { supabase } from './supabase';

export type SpendPlanWriteResult =
    | { ok: true; row: SpendPlanRow }
    | { ok: false; error: string };

const UNIQUE_VIOLATION = '23505';
/** PostgREST: `.single()` matched no row (or more than one). */
const NO_ROW = 'PGRST116';

const fail = (error: string): SpendPlanWriteResult => ({ ok: false, error });

/**
 * After EVERY successful write, BEFORE the dashboard is told to refetch (each writer
 * calls this and then emitDashboardInvalidate itself, which __tests__/
 * dashboardWritersInvalidate.test.ts pins per function): remember on this device that
 * the plans just changed (lib/planChangedMarker), so a failed Home refresh never
 * restores an older cached snapshot as current. The marker goes first so it is already
 * there if that refetch fails. Never throws; costs two local reads.
 */
async function notePlanChanged(): Promise<void> {
    try {
        const { data } = await supabase.auth.getSession();
        await recordPlanChanged(data?.session?.user?.id);
    } catch {
        // best effort
    }
}

/**
 * Amount as the column stores it: finite, MORE than zero, within the currency's cap
 * (proposalAmountCap: the same ceiling Atlas's plan_day uses on the server and in the
 * client parser), rounded to the currency's minor unit (OMR to the baisa).
 */
function cleanAmount(
    value: number,
    currencyCode: string,
    label = 'amount',
): { ok: true; amount: number } | { ok: false; error: string } {
    const n = Number(value);
    if (!Number.isFinite(n)) return { ok: false, error: `${label} is not a number` };
    const amount = roundMoney(n, currencyCode);
    if (!(amount > 0)) return { ok: false, error: `${label} must be more than zero` };
    if (amount > proposalAmountCap(currencyCode)) return { ok: false, error: `${label} is out of range` };
    return { ok: true, amount };
}

/** A nullable money copy-field: finite and in range, else null (copies never block a save). */
function cleanCopy(value: number | null | undefined, currencyCode: string): number | null {
    if (value == null) return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return null;
    const amount = roundMoney(n, currencyCode);
    return amount <= proposalAmountCap(currencyCode) ? amount : null;
}

/** The user's local today as a calendar-day number (the clock is read per call). */
const todayNumber = (): number => localDayNumber(new Date());

/** Two currency codes name the same currency (case and padding never decide it). */
const sameCurrency = (a: string | null | undefined, b: string | null | undefined): boolean =>
    String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase();

export interface PlanBigDayInput {
    /** 'YYYY-MM-DD' local calendar day. The caller keeps it inside today … payday − 1. */
    day: string;
    /** What they can spend that day (already checked against previewPlannedDay.maxAmount). */
    amount: number;
    label?: string | null;
    /** Home currency (profiles.currency_code): plans in another currency are ignored by the engine. */
    currencyCode: string;
    /** Copy fields for display only: the other days' number and the day's usual number. */
    dailyAmount?: number | null;
    normalDaily?: number | null;
    source: SpendPlanSource;
    /** The row the caller confirmed, or null for a date confirmed as empty. */
    expectedPlan?: Pick<SpendPlanRow, 'id' | 'updated_at'> | null;
}

/**
 * Plan a bigger day. If the date already has an ACTIVE plan this updates that row
 * (amount, label, copies, and its currency when the home currency has changed since —
 * and keeps its original source) rather than adding one.
 * Fires `plan_day_created` only for a genuinely new plan. When another device planned
 * the same date between our read and our insert (23505), nothing is written and the
 * result is `{ ok: false, error: 'stale' }`: that plan is not ours to overwrite blind.
 */
export async function planBigDay(input: PlanBigDayInput): Promise<SpendPlanWriteResult> {
    const dayNum = dayNumberFromKey(input.day);
    if (dayNum == null) return fail('day is not a date');
    // A plan for a day that is already over can only be a stale sheet or card.
    if (dayNum < todayNumber()) return fail('day is in the past');
    if (!input.currencyCode) return fail('currency is missing');
    const amount = cleanAmount(input.amount, input.currencyCode);
    if (!amount.ok) return fail(amount.error);
    const label = cleanPlanLabel(input.label);
    const copies = {
        daily_amount: cleanCopy(input.dailyAmount, input.currencyCode),
        normal_daily: cleanCopy(input.normalDaily, input.currencyCode),
    };

    // What re-planning an existing date changes. The row keeps its original source, but it
    // moves to the requested currency when that differs from its own (copies come from this
    // request too, so they are never left in the old currency).
    const changesFor = (current: SpendPlanRow): Record<string, unknown> => ({
        amount: amount.amount,
        label,
        ...copies,
        ...(sameCurrency(current.currency_code, input.currencyCode) ? {} : { currency_code: input.currencyCode }),
    });

    try {
        const existing = await findActiveBigDay(input.day);
        if (existing.error) return fail(existing.error);
        if (input.expectedPlan !== undefined) {
            const expected = input.expectedPlan;
            const current = existing.row;
            if (expected === null ? current !== null : !current
                || current.id !== expected.id
                || (current.updated_at ?? null) !== (expected.updated_at ?? null)) {
                return fail(PLAN_WRITE_STALE);
            }
        }
        if (existing.row) {
            // Protect the store's own read-to-write gap too, including older callers.
            return await changeRow(existing.row.id, changesFor(existing.row), 'plan-changed', 'big_day', existing.row.updated_at);
        }

        const inserted = await supabase
            .from('spend_plans')
            .insert({
                kind: 'big_day',
                day: input.day,
                ends_on: null,
                amount: amount.amount,
                label,
                currency_code: input.currencyCode,
                source: input.source,
                status: 'active',
                ...copies,
            })
            .select(SPEND_PLAN_COLUMNS)
            .single();

        if (inserted.error) {
            // Another tab/device planned the same date between our read and insert: the partial
            // unique index refused our row. Do NOT change theirs (the user has not seen it):
            // report 'stale' so the caller reloads and asks for another tap.
            if (inserted.error.code === UNIQUE_VIOLATION) return fail(PLAN_WRITE_STALE);
            return fail(inserted.error.message ?? 'could not save the plan');
        }
        const row = normalizeSpendPlanRow(inserted.data);
        if (!row) return fail('the saved plan could not be read back');
        Analytics.planDayCreated({ source: input.source });
        await notePlanChanged();
        emitDashboardInvalidate('plan-created');
        return { ok: true, row };
    } catch (err) {
        return fail(err instanceof Error ? err.message : 'could not save the plan');
    }
}

export interface UpdateBigDayInput {
    amount?: number;
    label?: string | null;
    dailyAmount?: number | null;
    normalDaily?: number | null;
    /** The currency the money in this patch is in: the user's HOME currency (what the sheet
     *  prints). Money is capped and rounded by it, and the row is saved in it (a plan left
     *  in an older home currency is ignored by the engine). Needed whenever money changes. */
    currencyCode: string;
    /** The row's `updated_at` exactly as the caller read it (the string the database gave,
     *  never re-formatted: it carries microseconds). When set, the write only lands on a row
     *  still carrying it; a row edited, cancelled or closed since matches nothing and the
     *  call returns `{ ok: false, error: 'stale' }` with nothing written. */
    expectedUpdatedAt?: string | null;
}

/**
 * Change an existing big day's amount and/or label (the date never moves: plan a
 * new date and cancel the old one). A day that is already over cannot be changed:
 * the update only matches a row dated today or later, so a stale sheet gets
 * `{ ok: false }` rather than rewriting history. A change to any money field also
 * writes `currency_code`, so the saved row is in the currency its figures are in.
 * With `expectedUpdatedAt` the write is conditional on the row being unchanged since
 * it was read (no lost update when two devices edit one plan): see UpdateBigDayInput.
 */
export async function updateBigDay(id: string, patch: UpdateBigDayInput): Promise<SpendPlanWriteResult> {
    if (!id) return fail('plan id is missing');
    const fields: Record<string, unknown> = {};
    const touchesMoney = patch.amount !== undefined || patch.dailyAmount !== undefined || patch.normalDaily !== undefined;
    if (touchesMoney && !patch.currencyCode) return fail('currency is missing');
    if (patch.amount !== undefined) {
        const amount = cleanAmount(patch.amount, patch.currencyCode);
        if (!amount.ok) return fail(amount.error);
        fields.amount = amount.amount;
    }
    if (patch.label !== undefined) fields.label = cleanPlanLabel(patch.label);
    if (patch.dailyAmount !== undefined) fields.daily_amount = cleanCopy(patch.dailyAmount, patch.currencyCode);
    if (patch.normalDaily !== undefined) fields.normal_daily = cleanCopy(patch.normalDaily, patch.currencyCode);
    if (touchesMoney) fields.currency_code = patch.currencyCode;
    if (Object.keys(fields).length === 0) return fail('nothing to change');
    try {
        return await changeRow(id, fields, 'plan-changed', 'big_day', patch.expectedUpdatedAt);
    } catch (err) {
        return fail(err instanceof Error ? err.message : 'could not change the plan');
    }
}

/** Cancel a plan (status 'cancelled'; the row stays). A cancelled big day fires
 *  `plan_day_cancelled`; cancelling a comeback is just closing it. A big day whose day
 *  is before the user's local today is history and is refused (`{ ok: false, error: 'past' }`):
 *  the query itself only matches a big day dated today or later (a sheet left open across
 *  midnight can't cancel what already happened); a comeback has no such rule.
 *  With `expectedUpdatedAt` (the row's `updated_at` exactly as the caller read it) the cancel
 *  only lands on a row still carrying it: a plan edited, cancelled or closed elsewhere since
 *  matches nothing and returns `{ ok: false, error: 'stale' }` with nothing written. */
export async function cancelPlan(id: string, expectedUpdatedAt?: string | null): Promise<SpendPlanWriteResult> {
    if (!id) return fail('plan id is missing');
    try {
        const today = localDayKey(new Date());
        let query = supabase
            .from('spend_plans')
            .update({ status: 'cancelled' })
            .eq('id', id)
            .eq('status', 'active')
            .or(`kind.neq.big_day,day.gte.${today}`);
        if (expectedUpdatedAt) query = query.eq('updated_at', expectedUpdatedAt);
        const res = await query.select(SPEND_PLAN_COLUMNS).single();
        if (res.error) {
            if (res.error.code === NO_ROW) {
                // No row matched. Say WHY when it was the day (one cheap read, only on this path)...
                if (await isPastBigDay(id, today)) return fail(PLAN_WRITE_PAST);
                // ...else a guarded cancel found the row changed, cancelled or closed since it was read.
                if (expectedUpdatedAt) return fail(PLAN_WRITE_STALE);
            }
            return fail(res.error.message ?? 'could not cancel the plan');
        }
        const row = normalizeSpendPlanRow(res.data);
        if (!row) return fail('the cancelled plan could not be read back');
        if (row.kind === 'big_day') Analytics.planDayCancelled();
        await notePlanChanged();
        emitDashboardInvalidate('plan-cancelled');
        return { ok: true, row };
    } catch (err) {
        return fail(err instanceof Error ? err.message : 'could not cancel the plan');
    }
}

/**
 * What startComeback reports. `alreadyRunning` is set when the row handed back is a
 * DIFFERENT comeback from the one asked for (one already running, or one a concurrent start
 * made): nothing was started by this call, so the caller shows that comeback's tracker and
 * must not claim "started".
 */
export type StartComebackResult =
    | { ok: true; row: SpendPlanRow; alreadyRunning?: boolean }
    | { ok: false; error: string };

export interface StartComebackInput {
    /** The comeback's first day: tomorrow ('YYYY-MM-DD'), from comebackOffer().startDay. */
    startDay: string;
    /** Its last day: the day before payday, from comebackOffer().endsOn. */
    endsOn: string;
    /** How far over today's number the user went (comebackOffer().over). */
    over: number;
    /** THE DEAL: the plan-less per-day pace (comebackOffer().dailyAmount). */
    dailyAmount: number;
    /** What an unplanned day read before the overspend (comebackOffer().normalDaily). */
    normalDaily?: number | null;
    currencyCode: string;
    source: SpendPlanSource;
}

/**
 * Start the comeback the user accepted: ONE call to public.start_spend_comeback, which
 * closes every older active comeback and inserts the new one in a single transaction
 * (so a lost second call can never leave two active, and a failed start leaves the
 * previous comeback exactly as it was). Retrying the same start returns the row that
 * already exists. The function never closes a comeback that is RUNNING: it returns that
 * row, and when its `day` is not the one asked for the result carries `alreadyRunning`
 * (nothing was started, so no `comeback_started`). If a concurrent start (another tab or
 * device) wins the partial unique index, this one gets a 23505: the active comeback is
 * read back and returned as ok, because "a comeback is running" is what the user asked for.
 */
export async function startComeback(input: StartComebackInput): Promise<StartComebackResult> {
    const start = dayNumberFromKey(input.startDay);
    const end = dayNumberFromKey(input.endsOn);
    if (start == null || end == null || end < start) return fail('the comeback days are not a valid range');
    if (!input.currencyCode) return fail('currency is missing');
    const over = cleanAmount(input.over, input.currencyCode, 'overspend');
    if (!over.ok) return fail(over.error);
    const daily = cleanAmount(input.dailyAmount, input.currencyCode, 'daily amount');
    if (!daily.ok) return fail(daily.error);

    try {
        const started = await supabase.rpc('start_spend_comeback', {
            p_day: input.startDay,
            p_ends_on: input.endsOn,
            p_amount: over.amount,
            p_daily_amount: daily.amount,
            p_normal_daily: cleanCopy(input.normalDaily, input.currencyCode),
            p_currency_code: input.currencyCode,
            p_source: input.source,
        });
        if (started.error) {
            if (started.error.code === UNIQUE_VIOLATION) {
                const active = await findActiveComeback();
                if (active.row) {
                    await notePlanChanged();
                    emitDashboardInvalidate('comeback-started');
                    return active.row.day === input.startDay
                        ? { ok: true, row: active.row }
                        : { ok: true, row: active.row, alreadyRunning: true };
                }
            }
            return fail(started.error.message ?? 'could not start the comeback');
        }
        // A composite return is one object; tolerate a one-element array too.
        const row = normalizeSpendPlanRow(Array.isArray(started.data) ? started.data[0] : started.data);
        if (!row) return fail('the comeback could not be read back');

        // A different day came back: the database kept a comeback that is already running
        // and started nothing. No `comeback_started`; the dashboard still refetches (the
        // caller's view of the comeback was behind).
        if (row.day !== input.startDay) {
            await notePlanChanged();
            emitDashboardInvalidate('comeback-started');
            return { ok: true, row, alreadyRunning: true };
        }

        Analytics.comebackStarted();
        await notePlanChanged();
        emitDashboardInvalidate('comeback-started');
        return { ok: true, row };
    } catch (err) {
        return fail(err instanceof Error ? err.message : 'could not start the comeback');
    }
}

/**
 * Close a plan as done (status 'done'). For a comeback pass the final tally
 * (`comebackProgress`'s kept / totalDays) and `comeback_finished` fires with it.
 * Do NOT call this before the morning-after line has shown: the loader reads
 * ACTIVE rows only, so a closed comeback no longer reaches "Comeback done: 11 of 13
 * days kept." the day after it ends.
 */
export async function markDone(id: string, outcome?: { kept: number; total: number }): Promise<SpendPlanWriteResult> {
    if (!id) return fail('plan id is missing');
    try {
        const res = await supabase
            .from('spend_plans')
            .update({ status: 'done' })
            .eq('id', id)
            .eq('status', 'active')
            .select(SPEND_PLAN_COLUMNS)
            .single();
        if (res.error) return fail(res.error.message ?? 'could not close the plan');
        const row = normalizeSpendPlanRow(res.data);
        if (!row) return fail('the closed plan could not be read back');
        if (row.kind === 'comeback' && outcome) {
            Analytics.comebackFinished({ kept: Math.max(0, Math.floor(outcome.kept)), total: Math.max(0, Math.floor(outcome.total)) });
        }
        await notePlanChanged();
        emitDashboardInvalidate('plan-done');
        return { ok: true, row };
    } catch (err) {
        return fail(err instanceof Error ? err.message : 'could not close the plan');
    }
}

// ── internals ────────────────────────────────────────────────────────────────

/** The user's active big day on `day`, if any (RLS scopes the read to their own rows). */
async function findActiveBigDay(day: string): Promise<{ row: SpendPlanRow | null; error: string | null }> {
    const res = await supabase
        .from('spend_plans')
        .select(SPEND_PLAN_COLUMNS)
        .eq('kind', 'big_day')
        .eq('status', 'active')
        .eq('day', day)
        .limit(1);
    if (res.error) return { row: null, error: res.error.message ?? 'could not read your plans' };
    const first = Array.isArray(res.data) ? res.data[0] : null;
    return { row: first ? normalizeSpendPlanRow(first) : null, error: null };
}

/** The user's active comeback, if any (the loser of a concurrent start reads the winner's). */
async function findActiveComeback(): Promise<{ row: SpendPlanRow | null; error: string | null }> {
    const res = await supabase
        .from('spend_plans')
        .select(SPEND_PLAN_COLUMNS)
        .eq('kind', 'comeback')
        .eq('status', 'active')
        .order('day', { ascending: false })
        .limit(1);
    if (res.error) return { row: null, error: res.error.message ?? 'could not read your plans' };
    const first = Array.isArray(res.data) ? res.data[0] : null;
    return { row: first ? normalizeSpendPlanRow(first) : null, error: null };
}

/** The plan is an ACTIVE big day dated before `today`: the one reason a cancel matched nothing
 *  that the caller words differently. A failed read says nothing (false), never throws. */
async function isPastBigDay(id: string, today: string): Promise<boolean> {
    try {
        const res = await supabase
            .from('spend_plans')
            .select('kind, day')
            .eq('id', id)
            .eq('status', 'active')
            .limit(1);
        const first = !res.error && Array.isArray(res.data) ? (res.data[0] as { kind?: unknown; day?: unknown } | undefined) : undefined;
        return first?.kind === 'big_day' && typeof first.day === 'string' && first.day.slice(0, 10) < today;
    } catch {
        return false;
    }
}

/**
 * Update an ACTIVE big day's fields and read it back; one place for the dashboard
 * signal. Only a row dated today or later matches (a day that is over is history).
 * With `expectedUpdatedAt` the row must also still carry that `updated_at`; matching
 * nothing then reads as 'stale' (changed, cancelled or closed elsewhere since it was read).
 */
async function changeRow(
    id: string,
    fields: Record<string, unknown>,
    reason: string,
    kind: 'big_day' | 'comeback',
    expectedUpdatedAt?: string | null,
): Promise<SpendPlanWriteResult> {
    let query = supabase.from('spend_plans').update(fields).eq('id', id).eq('status', 'active').eq('kind', kind);
    if (kind === 'big_day') query = query.gte('day', localDayKey(new Date()));
    if (expectedUpdatedAt) query = query.eq('updated_at', expectedUpdatedAt);
    const res = await query.select(SPEND_PLAN_COLUMNS).single();
    if (res.error) {
        if (expectedUpdatedAt && res.error.code === NO_ROW) return fail(PLAN_WRITE_STALE);
        return fail(res.error.message ?? 'could not change the plan');
    }
    const row = normalizeSpendPlanRow(res.data);
    if (!row) return fail('the changed plan could not be read back');
    await notePlanChanged();
    emitDashboardInvalidate(reason);
    return { ok: true, row };
}
