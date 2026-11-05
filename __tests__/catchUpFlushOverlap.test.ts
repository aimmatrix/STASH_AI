/**
 * lib/catchUp/sync.ts: a flush requested while another is running is not dropped. The running flush makes one more pass,
 * so an op written mid-flush is sent now, not at the next foreground; order holds; and nothing is written once the
 * account has signed out.
 */
import { recordCatchUp, supersedeNoSpendForDate, undoCatchUp } from '../lib/catchUp/controller';
import { flushCatchUpQueue } from '../lib/catchUp/sync';
import { noteSignedOut } from '../lib/signOutEpoch';
import { createHarness, type Harness } from './helpers/catchUpFakes';

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const SCOPE = { v: 1 as const, all_tracked: true };

function deferred() {
    let release!: () => void;
    const promise = new Promise<void>((r) => { release = r; });
    return { promise, release };
}
const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

/** Block the first write on the wire until released; later writes pass straight through. */
function gateFirstWrite(h: Harness) {
    const gate = deferred();
    let started!: () => void;
    const firstStarted = new Promise<void>((r) => { started = r; });
    const original = h.server.client.from.bind(h.server.client);
    let blocked = false;
    h.deps.client = {
        from: (table: string) => {
            const table_ = original(table);
            return {
                ...table_,
                upsert: async (...a: Parameters<typeof table_.upsert>) => {
                    if (!blocked) { blocked = true; started(); await gate.promise; }
                    return table_.upsert(...a);
                },
            } as ReturnType<typeof original>;
        },
    };
    return { gate, firstStarted };
}

let h: Harness;
beforeEach(() => { h = createHarness(A); });

it('an op written while a flush is on the wire is sent by that flush\'s extra pass, not left for the next foreground', async () => {
    const { gate, firstStarted } = gateFirstWrite(h);
    const first = recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:flush-0001' }, h.deps);
    await firstStarted;
    // The first record is stuck mid-send. A second, different record arrives now.
    const second = recordCatchUp(A, { kind: 'no_spend', operationId: 'catchup:flush-0002', scope: SCOPE }, h.deps);
    await flush();
    gate.release();
    const [a, b] = await Promise.all([first, second]);
    expect(h.server.rows.map((r) => r.operation_id).sort()).toEqual(['catchup:flush-0001', 'catchup:flush-0002']);
    expect(a).toMatchObject({ ok: true, synced: true });
    expect(b).toMatchObject({ ok: true, synced: true });
});

it('requests made during a flush are merged into ONE extra pass, and every caller gets an answer', async () => {
    const { gate, firstStarted } = gateFirstWrite(h);
    const first = recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:flush-0001' }, h.deps);
    await firstStarted;
    const seen: unknown[] = [];
    const waiting = [1, 2, 3].map(() => flushCatchUpQueue(A, h.deps).then((r) => seen.push(r)));
    gate.release();
    await Promise.all([first, ...waiting]);
    expect(seen).toHaveLength(3);
    // Not reported as "skipped: in_flight": each caller's request was served by a real pass.
    expect(seen.every((r) => (r as { skipped?: string }).skipped !== 'in_flight')).toBe(true);
});

it('keeps order: an undo asked for mid-flush follows the record it undoes', async () => {
    const { gate, firstStarted } = gateFirstWrite(h);
    const first = recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:flush-0001' }, h.deps);
    await firstStarted;
    const undone = undoCatchUp(A, 'catchup:flush-0001', h.deps);
    await flush();
    gate.release();
    await Promise.all([first, undone]);
    const ops = h.server.calls.filter((c) => c.op !== 'select').map((c) => c.op);
    expect(ops).toEqual(['insert', 'update']);
    expect(h.server.rows[0].undone_at).not.toBeNull();
});

it('a supersede asked for mid-flush is sent too', async () => {
    const { gate, firstStarted } = gateFirstWrite(h);
    const first = recordCatchUp(A, { kind: 'no_spend', operationId: 'catchup:flush-0001', scope: SCOPE }, h.deps);
    await firstStarted;
    const ended = supersedeNoSpendForDate(A, '2026-11-04', h.deps);
    await flush();
    gate.release();
    await Promise.all([first, ended]);
    expect(h.server.rows[0].superseded_at).not.toBeNull();
});

it('nothing is written after sign-out: the extra pass sees the signed-out session and sends nothing', async () => {
    const { gate, firstStarted } = gateFirstWrite(h);
    const first = recordCatchUp(A, { kind: 'expense_save', operationId: 'catchup:flush-0001' }, h.deps);
    await firstStarted;
    const second = recordCatchUp(A, { kind: 'no_spend', operationId: 'catchup:flush-0002', scope: SCOPE }, h.deps);
    await flush();
    // The person signs out while both are waiting.
    h.session.userId = null;
    h.server.uid = null;
    noteSignedOut();
    gate.release();
    await Promise.all([first, second]);
    expect(h.server.rows.filter((r) => r.operation_id === 'catchup:flush-0002')).toHaveLength(0);
    expect(h.server.calls.filter((c) => c.op === 'insert')).toHaveLength(1); // only the one that was already on the wire
});

it.each(Array.from({ length: 12 }, (_, d) => d))('a save landing %i microtasks after a flush began is still sent (no gap where its flush is dropped)', async (depth) => {
    const running = flushCatchUpQueue(A, h.deps, { force: true });
    let late: ReturnType<typeof recordCatchUp> | undefined;
    let p: Promise<void> = Promise.resolve();
    for (let i = 0; i < depth; i += 1) p = p.then(() => undefined);
    await p.then(() => { late = recordCatchUp(A, { kind: 'expense_save', operationId: `catchup:flush-gap-${depth}` }, h.deps); });
    const result = await (late as ReturnType<typeof recordCatchUp>);
    await running;
    expect(result).toMatchObject({ ok: true, synced: true });
    expect(h.server.rows).toHaveLength(1);
});
