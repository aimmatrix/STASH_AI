/**
 * Stand-ins for the catch-up tests: an in-memory AsyncStorage, a clock, and a fake
 * Supabase table that enforces what the migration enforces (unique operation id
 * per owner, kind CHECK, column GRANTs, RLS owner match, monotone undone_at /
 * superseded_at) so a write the real database would refuse is refused here too.
 */
import { CATCHUP_INSERT_COLUMNS, CATCHUP_UPDATE_COLUMNS, type CatchUpClient } from '../../lib/catchUp/sync';
import type { CatchUpDeps } from '../../lib/catchUp/controller';

export function memoryStorage() {
    const store = new Map<string, string>();
    return {
        store,
        getItem: async (k: string) => store.get(k) ?? null,
        setItem: async (k: string, v: string) => { store.set(k, v); },
    };
}

export interface Row {
    id: string;
    user_id: string;
    operation_id: string;
    kind: string;
    local_day: string;
    time_zone: string;
    no_spend_date: string | null;
    scope: unknown;
    linked_operation_id: string | null;
    captured_at: string;
    undone_at: string | null;
    superseded_at: string | null;
}

type Failure = { code?: string; message: string };

export interface FakeServer {
    rows: Row[];
    /** Every call, in order: 'insert' | 'update' | 'select'. */
    calls: { op: string; payload?: unknown }[];
    /** The next write fails before reaching the table. */
    failNext: Failure[];
    /** The next write LANDS but its answer is lost (network error back to the client). */
    loseAckNext: number;
    /** Signed-in database role identity (auth.uid()). */
    uid: string | null;
    client: CatchUpClient;
}

const KINDS = ['expense_save', 'reviewed_import', 'up_to_date', 'no_spend'];

export function createFakeServer(uid: string | null): FakeServer {
    const server: FakeServer = {
        rows: [], calls: [], failNext: [], loseAckNext: 0, uid,
        client: { from: () => { throw new Error('unset'); } },
    };
    const NETWORK = { code: '', message: 'TypeError: Network request failed' };

    const insert = async (payload: Record<string, unknown>, opts: { onConflict?: string; ignoreDuplicates?: boolean } | undefined) => {
        server.calls.push({ op: 'insert', payload });
        const fail = server.failNext.shift();
        if (fail) return { error: fail };
        // The write shape the migration allows: ON CONFLICT DO NOTHING only.
        if (!opts || opts.ignoreDuplicates !== true) return { error: { code: '42501', message: 'permission denied for table catchup_checkins' } };
        if (opts.onConflict !== 'user_id,operation_id') return { error: { code: '42P10', message: 'no unique constraint matching ON CONFLICT' } };
        // Column-level GRANT INSERT.
        const bad = Object.keys(payload).filter(k => !(CATCHUP_INSERT_COLUMNS as readonly string[]).includes(k));
        if (bad.length) return { error: { code: '42501', message: `permission denied for table catchup_checkins (${bad.join(',')})` } };
        if (payload.user_id !== server.uid) return { error: { code: '42501', message: 'new row violates row-level security policy' } };
        if (!KINDS.includes(String(payload.kind))) return { error: { code: '23514', message: 'violates check constraint' } };
        const isNoSpend = payload.kind === 'no_spend';
        if (isNoSpend !== (payload.no_spend_date != null) || isNoSpend !== (payload.scope != null)) {
            return { error: { code: '23514', message: 'violates check constraint catchup_checkins_no_spend_shape' } };
        }
        const dup = server.rows.some(r => r.user_id === payload.user_id && r.operation_id === payload.operation_id);
        if (!dup) {
            server.rows.push({
                id: `row-${server.rows.length + 1}`, undone_at: null, superseded_at: null,
                ...(payload as Omit<Row, 'id' | 'undone_at' | 'superseded_at'>),
            });
        }
        if (server.loseAckNext > 0) { server.loseAckNext--; return { error: NETWORK }; }
        return { error: null };
    };

    const update = (patch: Record<string, unknown>) => {
        const filters: ((r: Row) => boolean)[] = [];
        const chain = {
            eq: (c: string, v: unknown) => { filters.push(r => (r as unknown as Record<string, unknown>)[c] === v); return chain; },
            is: (c: string, v: unknown) => { filters.push(r => (r as unknown as Record<string, unknown>)[c] === v); return chain; },
            then: (resolve: (v: { error: Failure | null }) => unknown) => resolve(run()),
        };
        const run = (): { error: Failure | null } => {
            server.calls.push({ op: 'update', payload: patch });
            const fail = server.failNext.shift();
            if (fail) return { error: fail };
            const bad = Object.keys(patch).filter(k => !(CATCHUP_UPDATE_COLUMNS as readonly string[]).includes(k));
            if (bad.length) return { error: { code: '42501', message: `permission denied for table catchup_checkins (${bad.join(',')})` } };
            for (const r of server.rows) {
                // RLS: the owner's rows only.
                if (r.user_id !== server.uid) continue;
                if (!filters.every(f => f(r))) continue;
                // Monotone: once set, stays as first set.
                if (patch.undone_at && !r.undone_at) r.undone_at = patch.undone_at as string;
                if (patch.superseded_at && !r.superseded_at) r.superseded_at = patch.superseded_at as string;
            }
            if (server.loseAckNext > 0) { server.loseAckNext--; return { error: NETWORK }; }
            return { error: null };
        };
        return chain;
    };

    const select = () => {
        const filters: ((r: Row) => boolean)[] = [];
        let limit = Infinity;
        const chain = {
            eq: (c: string, v: unknown) => { filters.push(r => (r as unknown as Record<string, unknown>)[c] === v); return chain; },
            gte: (c: string, v: string) => { filters.push(r => String((r as unknown as Record<string, unknown>)[c]) >= v); return chain; },
            order: () => chain,
            limit: (n: number) => { limit = n; return chain; },
            then: (resolve: (v: { data: Row[] | null; error: Failure | null }) => unknown) => {
                server.calls.push({ op: 'select' });
                const fail = server.failNext.shift();
                if (fail) return resolve({ data: null, error: fail });
                // RLS: only the signed-in owner's rows come back.
                const data = server.rows.filter(r => r.user_id === server.uid).filter(r => filters.every(f => f(r))).slice(0, limit);
                return resolve({ data, error: null });
            },
        };
        return chain;
    };

    server.client = {
        from: (table: string) => {
            if (table !== 'catchup_checkins') throw new Error(`unexpected table ${table}`);
            return {
                upsert: (payload: Record<string, unknown>, opts?: { onConflict?: string; ignoreDuplicates?: boolean }) => insert(payload, opts),
                update,
                select: (_cols: string) => select(),
            };
        },
    };
    return server;
}

export interface Harness {
    server: FakeServer;
    storage: ReturnType<typeof memoryStorage>;
    clock: { now: Date };
    session: { userId: string | null };
    zone: { tz: string };
    deps: CatchUpDeps;
}

export function createHarness(userId: string, start = '2026-11-04T10:00:00Z', tz = 'Europe/London'): Harness {
    const storage = memoryStorage();
    const clock = { now: new Date(start) };
    const session: { userId: string | null } = { userId };
    const zone = { tz };
    const server = createFakeServer(userId);
    const h: Harness = {
        server, storage, clock, session, zone,
        deps: {
            client: server.client,
            getSessionUserId: async () => session.userId,
            now: () => clock.now,
            timeZone: () => zone.tz,
            storage,
        },
    };
    return h;
}

/** Sign in as someone else: the session AND the database role move together. */
export function signInAs(h: Harness, userId: string | null) {
    h.session.userId = userId;
    h.server.uid = userId;
}
