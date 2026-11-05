/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 *
 * Catch-up check-in facts end to end against a stand-in server that enforces the
 * migration's rules (unique operation id per owner, column GRANTs, RLS owner,
 * ON CONFLICT DO NOTHING only, monotone undo/supersede). Covers the §9 data
 * invariants: idempotent retry, double tap, lost acknowledgement, crash after
 * local persistence, undo before and after sync, partial batch, no-spend
 * supersession, one credit per day, a different login, midnight, DST, travel
 * and offline replay keeping the captured day.
 */
import {
    getCatchUpSnapshot,
    recordCatchUp,
    supersedeNoSpendForDate,
    syncCatchUp,
    undoCatchUp,
} from '../lib/catchUp/controller';
import { catchUpStorageKey, loadState } from '../lib/catchUp/storage';
import { CATCHUP_INSERT_COLUMNS, flushCatchUpQueue } from '../lib/catchUp/sync';
import { noteSignedOut } from '../lib/signOutEpoch';
import { createHarness, memoryStorage, signInAs, type Harness } from './helpers/catchUpFakes';

declare const __TEST_TZ__: string;

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';
const ALL_TRACKED = { v: 1 as const, all_tracked: true };
const NETWORK = { code: '', message: 'TypeError: Network request failed' };

let h: Harness;
beforeEach(() => {
    h = createHarness(A);
});

const offlineOnce = (times = 1) => { for (let i = 0; i < times; i++) h.server.failNext.push(NETWORK); };
const inserts = () => h.server.calls.filter(c => c.op === 'insert');

it('runs in the pinned zone', () => {
    expect(__TEST_TZ__).toBe('Europe/London');
});

describe('recording', () => {
    it('writes the fact once, with exactly the granted columns, on the sync path', async () => {
        const r = await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-0001', linkedOperationId: 'local:txn-1' }, h.deps);
        expect(r).toMatchObject({ ok: true, duplicate: false, synced: true, operationId: 'catchup:op-0001' });
        expect(h.server.rows).toHaveLength(1);
        expect(h.server.rows[0]).toMatchObject({
            user_id: A, operation_id: 'catchup:op-0001', kind: 'expense_save', local_day: '2026-11-04',
            time_zone: 'Europe/London', no_spend_date: null, scope: null, linked_operation_id: 'local:txn-1',
        });
        expect(Object.keys(inserts()[0].payload as object).sort()).toEqual([...CATCHUP_INSERT_COLUMNS].sort());
    });

    it('mints an operation id when none is given', async () => {
        const r = await recordCatchUp(A, { kind: 'up_to_date' }, h.deps);
        expect(r.ok && r.operationId.startsWith('catchup:')).toBe(true);
    });

    it('idempotent retry: the same operation id is one row and no second write', async () => {
        const input = { kind: 'expense_save' as const, operationId: 'catchup:op-retry-1' };
        const first = await recordCatchUp(A, input, h.deps);
        const second = await recordCatchUp(A, input, h.deps);
        expect(first).toMatchObject({ ok: true, duplicate: false });
        expect(second).toMatchObject({ ok: true, duplicate: true, synced: true });
        expect(h.server.rows).toHaveLength(1);
        expect(inserts()).toHaveLength(1);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(1);
    });

    it('double tap (two overlapping taps with one id) is one fact and one row', async () => {
        const input = { kind: 'reviewed_import' as const, operationId: 'catchup:op-double-1' };
        const [x, y] = await Promise.all([recordCatchUp(A, input, h.deps), recordCatchUp(A, input, h.deps)]);
        expect(x.ok && y.ok).toBe(true);
        expect([x, y].filter(r => r.ok && r.duplicate)).toHaveLength(1);
        expect(h.server.rows).toHaveLength(1);
        const state = await loadState(A, h.storage);
        expect(state.facts).toHaveLength(1);
        expect(state.ops).toHaveLength(0);
    });

    it('a second "Nothing today" for the same date is the existing claim, not a second one', async () => {
        const a = await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED }, h.deps);
        const b = await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED }, h.deps);
        expect(a).toMatchObject({ ok: true, duplicate: false });
        expect(b).toMatchObject({ ok: true, duplicate: true });
        expect(h.server.rows.filter(r => r.kind === 'no_spend')).toHaveLength(1);
    });

    it('refuses things that are not check-ins: a balance check or an automatic import cannot be recorded', async () => {
        for (const kind of ['balance_check', 'automatic_import', 'bank_sync', '', undefined, null]) {
            const r = await recordCatchUp(A, { kind: kind as never }, h.deps);
            expect(r).toMatchObject({ ok: false, reason: 'invalid_kind' });
        }
        expect(h.server.calls).toHaveLength(0);
        expect((await loadState(A, h.storage)).facts).toHaveLength(0);
    });

    it('validates no-spend shape and never lets a future day or a stray scope through', async () => {
        const bad = [
            { kind: 'no_spend' as const },                                                         // no scope
            { kind: 'no_spend' as const, scope: ALL_TRACKED, noSpendDate: '2026-11-05' },          // tomorrow
            { kind: 'no_spend' as const, scope: ALL_TRACKED, noSpendDate: '2026-02-30' },          // not a date
            { kind: 'expense_save' as const, scope: ALL_TRACKED },                                 // scope on a spend kind
            { kind: 'expense_save' as const, noSpendDate: '2026-11-04' },
            { kind: 'expense_save' as const, operationId: 'short' },
        ];
        for (const input of bad) {
            expect(await recordCatchUp(A, input, h.deps)).toMatchObject({ ok: false, reason: 'invalid_input' });
        }
        expect(h.server.calls).toHaveLength(0);
    });

    it('a no-spend is its own fact: no transaction table is touched, nothing moves a balance', async () => {
        await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED }, h.deps);
        // The stand-in server throws on any table but catchup_checkins, so reaching here proves it.
        expect(h.server.rows[0]).toMatchObject({ kind: 'no_spend', no_spend_date: '2026-11-04', linked_operation_id: null });
    });

    it('a historical no-spend names one date and credits the day of the review only', async () => {
        const r = await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED, noSpendDate: '2026-11-02' }, h.deps);
        expect(r.ok).toBe(true);
        const snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.declaredNoSpendDates).toEqual(['2026-11-02']);
        expect(snap.week.completedDays).toEqual(['2026-11-04']);
    });
});

describe('offline, retries and lost acknowledgements', () => {
    it('offline: saved on this phone, queued, replayed with the same id on reconnect', async () => {
        offlineOnce();
        const r = await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-off-1' }, h.deps);
        expect(r).toMatchObject({ ok: true, synced: false });
        expect(h.server.rows).toHaveLength(0);
        let snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.today.status).toBe('queued');
        expect(snap.pendingCount).toBe(1);
        expect(snap.week.completedCount).toBe(1); // provisional local credit

        const flush = await flushCatchUpQueue(A, h.deps, { force: true });
        expect(flush).toMatchObject({ sent: 1, remaining: 0 });
        expect(h.server.rows).toHaveLength(1);
        expect(h.server.rows[0].operation_id).toBe('catchup:op-off-1');
        snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.today.status).toBe('checked_in');
        expect(snap.pendingCount).toBe(0);
    });

    it('lost server acknowledgement: the row landed, the client retries, still exactly one row', async () => {
        h.server.loseAckNext = 1;
        const r = await recordCatchUp(A, { kind: 'reviewed_import', operationId: 'catchup:op-lost-1' }, h.deps);
        expect(r).toMatchObject({ ok: true, synced: false });
        expect(h.server.rows).toHaveLength(1); // it DID land
        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows).toHaveLength(1);
        expect(inserts()).toHaveLength(2);
        expect((await getCatchUpSnapshot(A, h.deps)).today.status).toBe('checked_in');
    });

    it('crash after local persistence: a fresh process finds the queued fact and credit, then sends it once', async () => {
        offlineOnce();
        await recordCatchUp(A, { kind: 'up_to_date', operationId: 'catchup:op-crash-1' }, h.deps);
        // "Restart": same storage, brand-new deps object, nothing in memory.
        const restarted = { ...h.deps };
        const snap = await getCatchUpSnapshot(A, restarted);
        expect(snap.today).toMatchObject({ status: 'queued', kind: 'up_to_date' });
        await syncCatchUp(A, restarted);
        await flushCatchUpQueue(A, restarted, { force: true });
        expect(h.server.rows.map(r => r.operation_id)).toEqual(['catchup:op-crash-1']);
    });

    it('the replay keeps the captured local day, zone and time, not the day it finally syncs', async () => {
        h.clock.now = new Date('2026-11-04T23:50:00Z'); // 23:50 GMT on the 4th
        offlineOnce();
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-late-1' }, h.deps);
        h.clock.now = new Date('2026-11-06T10:00:00Z'); // two days later, back online
        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows[0]).toMatchObject({
            local_day: '2026-11-04', time_zone: 'Europe/London', captured_at: '2026-11-04T23:50:00.000Z',
        });
        const snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.week.completedDays).toEqual(['2026-11-04']); // credited on the 4th it was captured, not Friday the 6th it synced
        expect(snap.facts.map(f => f.local_day)).toEqual(['2026-11-04']);
        expect(snap.creditedDayCount).toBe(1);
    });

    it('midnight: 23:59 and 00:01 are two days, and each is credited on its own day', async () => {
        h.clock.now = new Date('2026-11-04T23:59:00Z');
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-mid-1' }, h.deps);
        h.clock.now = new Date('2026-11-05T00:01:00Z');
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-mid-2' }, h.deps);
        expect(h.server.rows.map(r => r.local_day)).toEqual(['2026-11-04', '2026-11-05']);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(2);
    });

    it('DST: both sides of the 25-hour autumn day are one local day and one credit', async () => {
        h.clock.now = new Date('2026-10-24T23:30:00Z'); // 00:30 BST on 25 Oct
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-dst-1' }, h.deps);
        h.clock.now = new Date('2026-10-25T01:30:00Z'); // 01:30 GMT, the SECOND 01:30 that morning
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-dst-2' }, h.deps);
        expect(h.server.rows.map(r => r.local_day)).toEqual(['2026-10-25', '2026-10-25']);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(1);
    });

    it('travel: a fact captured in Auckland keeps its Auckland day after the phone is back in London', async () => {
        h.zone.tz = 'Pacific/Auckland';
        h.clock.now = new Date('2026-11-04T22:00:00Z'); // the 5th in Auckland
        offlineOnce();
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-trip-1' }, h.deps);
        h.zone.tz = 'Europe/London';
        h.clock.now = new Date('2026-11-05T09:00:00Z');
        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows[0]).toMatchObject({ local_day: '2026-11-05', time_zone: 'Pacific/Auckland' });
        // London today is the 5th too, so it is today's credit; earlier in the day (London 4th) it would not be.
        h.clock.now = new Date('2026-11-04T23:00:00Z'); // London: still the 4th
        const snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.today.status).toBe('none');
        expect(snap.week.completedDays).toEqual(['2026-11-05']);
    });

    it('a committed expense stays saved when the fact write fails; the fact reconciles by operation id', async () => {
        const expenseSubmits: string[] = [];
        const commitExpense = (externalId: string) => { expenseSubmits.push(externalId); };
        commitExpense('local:txn-9'); // the caller commits the expense FIRST …
        offlineOnce();
        const r = await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-recon-1', linkedOperationId: 'local:txn-9' }, h.deps);
        expect(r).toMatchObject({ ok: true, synced: false }); // … and the failed fact write does not undo it
        await flushCatchUpQueue(A, h.deps, { force: true });
        // reconciled with the SAME operation id and link; the expense was never submitted again
        expect(h.server.rows).toHaveLength(1);
        expect(h.server.rows[0]).toMatchObject({ operation_id: 'catchup:op-recon-1', linked_operation_id: 'local:txn-9' });
        expect(expenseSubmits).toEqual(['local:txn-9']);
    });

    it('local storage failing is reported, and nothing is claimed or sent', async () => {
        const broken = { getItem: async () => null, setItem: async () => { throw new Error('disk full'); } };
        const r = await recordCatchUp(A, { kind: 'expense_save' }, { ...h.deps, storage: broken });
        expect(r).toMatchObject({ ok: false, reason: 'persist_failed' });
        expect(h.server.calls).toHaveLength(0);
    });
});

describe('undo', () => {
    it('before sync: credit drops at once, and the server ends with the row undone (record, then undo)', async () => {
        offlineOnce(2);
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-undo-1' }, h.deps);
        const u = await undoCatchUp(A, 'catchup:op-undo-1', h.deps);
        expect(u).toMatchObject({ ok: true, found: true, synced: false });
        let snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.creditedDayCount).toBe(0);
        expect(snap.today.status).toBe('none');
        expect(snap.pendingCount).toBe(2);

        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows).toHaveLength(1);
        expect(h.server.rows[0].undone_at).not.toBeNull();
        snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.pendingCount).toBe(0);
        expect(snap.creditedDayCount).toBe(0);
    });

    it('after sync: undo reaches the server and credit drops', async () => {
        await recordCatchUp(A, { kind: 'reviewed_import', operationId: 'catchup:op-undo-2' }, h.deps);
        const u = await undoCatchUp(A, 'catchup:op-undo-2', h.deps);
        expect(u).toMatchObject({ ok: true, found: true, synced: true });
        expect(h.server.rows[0].undone_at).not.toBeNull();
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(0);
    });

    it('after sync but offline: the undo waits and is delivered later', async () => {
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-undo-3' }, h.deps);
        offlineOnce();
        const u = await undoCatchUp(A, 'catchup:op-undo-3', h.deps);
        expect(u.synced).toBe(false);
        expect(h.server.rows[0].undone_at).toBeNull();
        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows[0].undone_at).not.toBeNull();
    });

    it('lost ack on the record, then undo: still one row and it ends undone', async () => {
        h.server.loseAckNext = 1;
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-undo-4' }, h.deps);
        await undoCatchUp(A, 'catchup:op-undo-4', h.deps);
        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows).toHaveLength(1);
        expect(h.server.rows[0].undone_at).not.toBeNull();
    });

    it('undoing one of two same-day check-ins keeps the day; undoing the last removes it', async () => {
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-two-a' }, h.deps);
        await recordCatchUp(A, { kind: 'up_to_date', operationId: 'catchup:op-two-b' }, h.deps);
        await undoCatchUp(A, 'catchup:op-two-a', h.deps);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(1);
        await undoCatchUp(A, 'catchup:op-two-b', h.deps);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(0);
    });

    it('undo twice is one queued op; an unknown id (made on another device) is still sent', async () => {
        offlineOnce(2);
        await undoCatchUp(A, 'catchup:op-else-1', h.deps);
        await undoCatchUp(A, 'catchup:op-else-1', h.deps);
        expect((await loadState(A, h.storage)).ops).toHaveLength(1);
        const u = await undoCatchUp(A, 'catchup:op-else-1', h.deps);
        expect(u.found).toBe(false);
    });

    it('an undone claim lets the person declare that date again', async () => {
        const first = await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED, operationId: 'catchup:op-ns-1' }, h.deps);
        await undoCatchUp(A, 'catchup:op-ns-1', h.deps);
        const again = await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED, operationId: 'catchup:op-ns-2' }, h.deps);
        expect(first.ok && again.ok && !again.duplicate).toBe(true);
        expect((await getCatchUpSnapshot(A, h.deps)).declaredNoSpendDates).toEqual(['2026-11-04']);
    });
});

describe('supersession by later spending', () => {
    it('ends the zero-spend claim, keeps the honest credit, and never discards anything', async () => {
        await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED, operationId: 'catchup:op-sup-1' }, h.deps);
        const r = await supersedeNoSpendForDate(A, '2026-11-04', h.deps);
        expect(r).toEqual({ ok: true, affectedLocally: 1 });
        expect(h.server.rows[0].superseded_at).not.toBeNull();
        expect(h.server.rows[0].undone_at).toBeNull();
        const snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.declaredNoSpendDates).toEqual([]);
        expect(snap.creditedDayCount).toBe(1);
        expect(snap.today).toMatchObject({ status: 'checked_in', kind: 'no_spend', noSpendSuperseded: true });
    });

    it('works across devices: the claim exists only on the server, the supersede still lands', async () => {
        h.server.rows.push({
            id: 'row-x', user_id: A, operation_id: 'catchup:other-device', kind: 'no_spend', local_day: '2026-11-04',
            time_zone: 'Europe/London', no_spend_date: '2026-11-04', scope: ALL_TRACKED, linked_operation_id: null,
            captured_at: '2026-11-04T08:00:00Z', undone_at: null, superseded_at: null,
        });
        const r = await supersedeNoSpendForDate(A, '2026-11-04', h.deps);
        expect(r).toEqual({ ok: true, affectedLocally: 0 });
        expect(h.server.rows[0].superseded_at).not.toBeNull();
    });

    it('offline: the local claim ends now, the server catches up later', async () => {
        await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED, operationId: 'catchup:op-sup-2' }, h.deps);
        offlineOnce();
        await supersedeNoSpendForDate(A, '2026-11-04', h.deps);
        expect(h.server.rows[0].superseded_at).toBeNull();
        expect((await getCatchUpSnapshot(A, h.deps)).declaredNoSpendDates).toEqual([]);
        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows[0].superseded_at).not.toBeNull();
    });

    it('spending on another date leaves the claim alone', async () => {
        await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED }, h.deps);
        await supersedeNoSpendForDate(A, '2026-11-03', h.deps);
        expect((await getCatchUpSnapshot(A, h.deps)).declaredNoSpendDates).toEqual(['2026-11-04']);
        expect(h.server.rows[0].superseded_at).toBeNull();
    });

    it('a later superseded-then-undone claim is gone completely', async () => {
        await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED, operationId: 'catchup:op-sup-3' }, h.deps);
        await supersedeNoSpendForDate(A, '2026-11-04', h.deps);
        await undoCatchUp(A, 'catchup:op-sup-3', h.deps);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(0);
    });
});

describe('credit rules end to end', () => {
    it('many rows on one day are one credit; different days add up; a week is Monday to Sunday', async () => {
        for (let i = 0; i < 4; i++) {
            await recordCatchUp(A, { kind: 'expense_save', operationId: `catchup:op-many-${i}` }, h.deps);
        }
        h.clock.now = new Date('2026-11-03T10:00:00Z');
        await recordCatchUp(A, { kind: 'reviewed_import', operationId: 'catchup:op-many-m' }, h.deps);
        h.clock.now = new Date('2026-11-04T10:00:00Z');
        const snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.creditedDayCount).toBe(2);
        expect(snap.week.completedDays).toEqual(['2026-11-03', '2026-11-04']);
        expect(snap.week.habitMet).toBe(true);
    });

    it('partial batch: one credit for what was saved; unresolved rows write nothing here', async () => {
        // 6 of 10 rows saved, 4 unresolved: the flow records ONE reviewed_import for the day.
        await recordCatchUp(A, { kind: 'reviewed_import', operationId: 'catchup:op-part-1' }, h.deps);
        expect(h.server.rows).toHaveLength(1);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(1);
    });
});

describe('a different login never replays this account’s work', () => {
    it('logout then login as someone else: A’s queued fact is not sent under B, and returns for A', async () => {
        offlineOnce();
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-own-a' }, h.deps);
        expect(h.server.rows).toHaveLength(0);

        signInAs(h, B);
        const callsBefore = h.server.calls.length;
        expect(await flushCatchUpQueue(A, h.deps, { force: true })).toMatchObject({ skipped: 'wrong_account' });
        expect(h.server.calls.length).toBe(callsBefore);

        await recordCatchUp(B, { kind: 'up_to_date', operationId: 'catchup:op-own-b' }, h.deps);
        expect(h.server.rows.map(r => `${r.user_id}:${r.operation_id}`)).toEqual([`${B}:catchup:op-own-b`]);
        const snapB = await getCatchUpSnapshot(B, h.deps);
        expect(snapB.facts.map(f => f.operation_id)).toEqual(['catchup:op-own-b']); // none of A's facts

        signInAs(h, A);
        const snapA = await getCatchUpSnapshot(A, h.deps);
        expect(snapA.today.status).toBe('queued');
        await flushCatchUpQueue(A, h.deps, { force: true });
        expect(h.server.rows.map(r => `${r.user_id}:${r.operation_id}`).sort())
            .toEqual([`${A}:catchup:op-own-a`, `${B}:catchup:op-own-b`].sort());
    });

    it('an op that somehow sits in another account’s store is refused, not rewritten', async () => {
        offlineOnce();
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-leak-a' }, h.deps);
        const aState = JSON.parse(h.storage.store.get(catchUpStorageKey(A)) as string);
        // Tamper: A's queued op placed inside B's own store.
        h.storage.store.set(catchUpStorageKey(B), JSON.stringify({ v: 1, user_id: B, facts: [], ops: aState.ops, rejected: [], fetched_at: null }));

        signInAs(h, B);
        const callsBefore = h.server.calls.length;
        const r = await flushCatchUpQueue(B, h.deps, { force: true });
        expect(r.sent).toBe(0);
        expect(h.server.calls.length).toBe(callsBefore); // nothing was even attempted
        expect(h.server.rows).toHaveLength(0);
    });

    it('another account’s blob under my key is ignored as empty', async () => {
        h.storage.store.set(catchUpStorageKey(A), JSON.stringify({ v: 1, user_id: B, facts: [], ops: [], rejected: [], fetched_at: null }));
        const state = await loadState(A, h.storage);
        expect(state.user_id).toBe(A);
        expect(state.ops).toHaveLength(0);
    });

    it('signed out entirely: nothing is sent', async () => {
        offlineOnce();
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-out-1' }, h.deps);
        signInAs(h, null);
        expect(await flushCatchUpQueue(A, h.deps, { force: true })).toMatchObject({ skipped: 'signed_out' });
        expect(h.server.rows).toHaveLength(0);
    });

    it('a sign-out in the middle of a send writes nothing back for the old account', async () => {
        offlineOnce();
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-fence-1' }, h.deps);
        const before = h.storage.store.get(catchUpStorageKey(A));
        const fenced = {
            ...h.deps,
            client: {
                from: () => ({
                    upsert: async () => { noteSignedOut(); return { error: null }; },
                }),
            },
        };
        await flushCatchUpQueue(A, fenced, { force: true });
        expect(h.storage.store.get(catchUpStorageKey(A))).toBe(before);
    });

    it('reinstall: synced history comes back from the server for the same account only', async () => {
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-re-1' }, h.deps);
        h.server.rows.push({ ...h.server.rows[0], id: 'row-b', user_id: B, operation_id: 'catchup:op-re-b' });
        const fresh = { ...h.deps, storage: memoryStorage() }; // empty phone
        await syncCatchUp(A, fresh);
        const snap = await getCatchUpSnapshot(A, fresh);
        expect(snap.facts.map(f => f.operation_id)).toEqual(['catchup:op-re-1']);
        expect(snap.today.status).toBe('checked_in');
    });
});

describe('two devices', () => {
    it('another device’s facts and undo arrive by refresh; concurrent same-day check-ins earn one day', async () => {
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-dev1' }, h.deps);
        h.server.rows.push({
            id: 'row-d2', user_id: A, operation_id: 'catchup:op-dev2', kind: 'up_to_date', local_day: '2026-11-04',
            time_zone: 'Europe/London', no_spend_date: null, scope: null, linked_operation_id: null,
            captured_at: '2026-11-04T09:00:00Z', undone_at: null, superseded_at: null,
        });
        await syncCatchUp(A, h.deps);
        let snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.facts).toHaveLength(2);
        expect(snap.creditedDayCount).toBe(1);

        // the other device undoes its fact
        h.server.rows.find(r => r.operation_id === 'catchup:op-dev2')!.undone_at = '2026-11-04T09:30:00Z';
        await syncCatchUp(A, h.deps);
        snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.facts.find(f => f.operation_id === 'catchup:op-dev2')?.undone_at).not.toBeNull();
        expect(snap.creditedDayCount).toBe(1); // dev1's fact still earns the day
    });

    it('a server row never un-does a local undo that has not synced yet (monotone)', async () => {
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-mono-1' }, h.deps);
        offlineOnce();
        await undoCatchUp(A, 'catchup:op-mono-1', h.deps);
        h.server.failNext.push(NETWORK); // the undo cannot go out again; the refresh then reads the STALE server row (undone_at null)
        await syncCatchUp(A, h.deps);
        const snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.creditedDayCount).toBe(0);
    });
});

describe('server refusals and an unapplied migration', () => {
    it('a permanently refused fact earns nothing, is parked, and never blocks the next one', async () => {
        h.server.failNext.push({ code: '23514', message: 'violates check constraint' });
        const bad = await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-bad-1' }, h.deps);
        expect(bad).toMatchObject({ ok: true, synced: false });
        const good = await recordCatchUp(A, { kind: 'up_to_date', operationId: 'catchup:op-good-1' }, h.deps);
        expect(good).toMatchObject({ ok: true, synced: true });
        const state = await loadState(A, h.storage);
        expect(state.rejected.map(o => o.id)).toEqual(['record:catchup:op-bad-1']);
        expect(state.ops).toHaveLength(0);
        expect(state.facts.find(f => f.operation_id === 'catchup:op-bad-1')?.sync).toBe('rejected');
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(1);
    });

    it('migration not applied yet (missing table): the fact is kept, no attempt burned, nothing parked', async () => {
        h.server.failNext.push({ code: 'PGRST205', message: "Could not find the table 'public.catchup_checkins' in the schema cache" });
        const r = await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-nomig-1' }, h.deps);
        expect(r).toMatchObject({ ok: true, synced: false });
        let state = await loadState(A, h.storage);
        expect(state.ops).toHaveLength(1);
        expect(state.ops[0].attempts ?? 0).toBe(0);
        expect(state.rejected).toHaveLength(0);
        // not retried again straight away without force (it backs off) …
        const calls = h.server.calls.length;
        await flushCatchUpQueue(A, h.deps);
        expect(h.server.calls.length).toBe(calls);
        // … and goes through once the table is live.
        await flushCatchUpQueue(A, h.deps, { force: true });
        state = await loadState(A, h.storage);
        expect(state.ops).toHaveLength(0);
        expect(h.server.rows).toHaveLength(1);
    });

    it('transient server errors back off, then park after the attempt budget (never loop forever)', async () => {
        for (let i = 0; i < 6; i++) h.server.failNext.push({ code: 'PGRST301', message: 'JWT expired' });
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-jwt-1' }, h.deps);
        let state = await loadState(A, h.storage);
        expect(state.ops[0].attempts).toBe(1);
        // Each try comes after its own backoff has passed (30m is the cap): the budget is spent by real retries.
        for (let i = 0; i < 4; i++) {
            h.clock.now = new Date(h.clock.now.getTime() + 31 * 60 * 1000);
            await flushCatchUpQueue(A, h.deps);
        }
        state = await loadState(A, h.storage);
        expect(state.ops).toHaveLength(0);
        expect(state.rejected).toHaveLength(1);
        expect(h.server.rows).toHaveLength(0);
    });

    it('forced sends during a short outage never burn the attempt budget (the check-in is not parked)', async () => {
        for (let i = 0; i < 12; i++) h.server.failNext.push({ code: 'PGRST301', message: 'JWT expired' });
        await recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:op-force-1' }, h.deps);
        // Ten quick foregrounds / saves inside the first backoff window, all forced.
        for (let i = 0; i < 10; i++) await flushCatchUpQueue(A, h.deps, { force: true });
        let state = await loadState(A, h.storage);
        expect(state.rejected).toHaveLength(0);
        expect(state.ops).toHaveLength(1);
        expect(state.ops[0].attempts).toBe(1);
        // The server comes back: it goes through.
        h.server.failNext.length = 0;
        await flushCatchUpQueue(A, h.deps, { force: true });
        state = await loadState(A, h.storage);
        expect(state.ops).toHaveLength(0);
        expect(h.server.rows).toHaveLength(1);
    });

    it('the client cannot form a write the database would refuse (shape is checked by the stand-in)', async () => {
        await recordCatchUp(A, { kind: 'no_spend', scope: ALL_TRACKED, operationId: 'catchup:op-shape-1' }, h.deps);
        await undoCatchUp(A, 'catchup:op-shape-1', h.deps);
        // Any 42501 / 42P10 from a wrong column list or a DO UPDATE upsert would have parked or retried something.
        const state = await loadState(A, h.storage);
        expect(state.rejected).toHaveLength(0);
        expect(state.ops).toHaveLength(0);
    });
});
