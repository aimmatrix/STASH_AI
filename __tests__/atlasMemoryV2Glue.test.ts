/**
 * Atlas memory V2 glue (supabase/functions/_shared/atlasMemoryV2.ts): the row
 * mapping, the V1 projection, the verified recent-message window, the V2
 * read's V1 fallback and the capture call. The extraction and recall modules
 * are mocked here (they have their own suites); this file pins the plumbing.
 */
jest.mock('../supabase/functions/_shared/atlasMemoryExtract.ts', () => ({
    memoryCaptureRulesV2: () => 'CAPTURE_RULES_V2',
    renderContextWindow: (recent: unknown[]) => (recent.length ? 'RECENT_WINDOW' : ''),
}));
jest.mock('../supabase/functions/_shared/atlasMemoryRecall.ts', () => ({
    MEMORY_RULES_V2: 'RULES_V2',
    renderMemoryBlockV2: () => 'BLOCK_V2',
}));

import {
    attachMemoryToEnvelopeV2, contextWindowFrom, loadMemoryContextV2, projectV1, renderMemoryPromptSectionV2,
    runMemoryCaptureV2, toRowV2, toV1Envelope,
} from '../supabase/functions/_shared/atlasMemoryV2';
import type { MemoryEnvelopeV2, SanitizedMemoryOpsV2, SaveOpV2 } from '../supabase/functions/_shared/atlasMemoryV2Types';

const ID = '11111111-1111-4111-8111-111111111111';
const CONV = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';

const v1Record = {
    id: ID, kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition', amount: '2000', currency_code: 'GBP',
    due_date: '2026-11-15', due_text: '15 November', due_precision: 'exact', recurrence: null, certainty: 'stated',
    status: 'active', revision: 2, linked_record_kind: null, linked_record_id: null, suggestion_dismissed_at: null,
    created_at: '2026-10-08T10:00:00Z', updated_at: '2026-10-09T10:00:00Z',
};

describe('toRowV2', () => {
    it('reads a V1 row without inventing strength or provenance', () => {
        const r = toRowV2(v1Record);
        expect(r.schema_version).toBe(1);
        expect(r.intent_strength).toBeNull();
        expect(r.asserted_at).toBeNull();
        expect(r.evidence).toEqual([]);
        expect(r.entity_key).toBe('tuition');
        expect(r.amount).toBe(2000);
        expect(r.time).toEqual({ precision: 'exact', due_date: '2026-11-15', window_start: null, window_end: null, text: '15 November', anchor_date: null, time_zone: null });
    });

    it('reads a V2 intention with an anchored month window', () => {
        const r = toRowV2({
            ...v1Record, schema_version: 2, kind: 'intention', fact: 'Considering a console', subject: 'console', entity_key: 'console',
            aliases: ['ps5', 'playstation', 42], intent_strength: 'considering', amount: null, currency_code: null,
            due_date: null, due_text: 'next month', due_precision: 'month', time_precision: 'month',
            window_start: '2026-11-01', window_end: '2026-11-30', time_anchor_date: '2026-10-10', time_zone: 'Europe/London',
            evidence: [{ source: 'turn', ref: 'turn-abc-123', at: '2026-10-10T12:00:00Z' }, { source: 'quote', ref: 'x', at: 'y' }],
            reason_codes: ['future_plan', 'not_a_code'],
        });
        expect(r.kind).toBe('intention');
        expect(r.aliases).toEqual(['ps5', 'playstation']);
        expect(r.time.window_start).toBe('2026-11-01');
        expect(r.time.anchor_date).toBe('2026-10-10');
        expect(r.evidence).toEqual([{ source: 'turn', ref: 'turn-abc-123', at: '2026-10-10T12:00:00Z' }]);
        expect(r.reason_codes).toEqual(['future_plan']);
    });
});

describe('projectV1', () => {
    it('maps V2-only kinds to a kind that never yields a proposal, and interval to approximate', () => {
        const r = toRowV2({ ...v1Record, schema_version: 2, kind: 'intention', due_date: null, due_precision: 'approximate', time_precision: 'interval', due_text: 'next year', window_start: '2027-01-01', window_end: '2027-12-31' });
        const p = projectV1(r);
        expect(p.kind).toBe('circumstance');
        expect(p.due_precision).toBe('approximate');
        expect(p.due_date).toBeNull();
        expect(p.due_text).toBe('next year');
    });

    it('keeps a V1 commitment as it was', () => {
        const p = projectV1(toRowV2(v1Record));
        expect(p).toMatchObject({ kind: 'commitment', due_precision: 'exact', due_date: '2026-11-15', amount: 2000 });
    });
});

describe('contextWindowFrom', () => {
    const now = '2026-10-10T12:00:00Z';
    const rows = [ // newest first, as the query returns them
        { id: 'm6', role: 'user', content: 'Probably a PS5, next month.', created_at: '2026-10-10T11:59:59Z' },
        { id: 'm5', role: 'assistant', content: JSON.stringify({ text_reply: 'Any idea which one?' }), created_at: '2026-10-10T11:59:00Z' },
        { id: 'm4', role: 'user', content: "I'm thinking of buying a console.", created_at: '2026-10-10T11:58:00Z' },
        { id: 'm3', role: 'assistant', content: 'Hello', created_at: '2026-10-10T09:00:00Z' },
        { id: 'm2', role: 'user', content: 'Old message before the floor', created_at: '2026-10-01T09:00:00Z' },
    ];

    it('skips the stored copy of the current message, labels oldest first and marks only user rows as evidence', () => {
        const w = contextWindowFrom(rows, { currentMessage: 'probably a PS5,  next month.', floorAt: '2026-10-05T00:00:00Z', nowIso: now });
        expect(w.map((m) => [m.label, m.id, m.verified])).toEqual([['a1', 'm3', false], ['u1', 'm4', true], ['a2', 'm5', false]]);
        expect(w[2].text).toBe('Any idea which one?');
    });

    it('never includes a message from before the context floor (forget / clear / re-enable)', () => {
        const w = contextWindowFrom(rows, { currentMessage: 'something else', floorAt: '2026-10-10T11:58:30Z', nowIso: now });
        expect(w.map((m) => m.id)).toEqual(['m5', 'm6']);
    });

    it('drops rows dated in the future and caps the window at six', () => {
        const many = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, role: 'user', content: `msg ${i}`, created_at: `2026-10-10T11:${String(50 - i).padStart(2, '0')}:00Z` }));
        const w = contextWindowFrom([{ id: 'future', role: 'user', content: 'from the future', created_at: '2026-10-11T12:00:00Z' }, ...many], { currentMessage: 'now', floorAt: null, nowIso: now });
        expect(w).toHaveLength(6);
        expect(w.some((m) => m.id === 'future')).toBe(false);
    });
});

/** A chainable fake of the Supabase builder: each table resolves to a canned result. */
function fakeDb(tables: Record<string, { data: unknown; error: unknown }>, rpc?: jest.Mock) {
    const calls: string[] = [];
    const builder = (table: string) => {
        const res = tables[table] ?? { data: null, error: null };
        const b: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'order', 'limit', 'in']) b[m] = () => b;
        b.maybeSingle = () => Promise.resolve(res);
        b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(res).then(ok, bad);
        return b;
    };
    return {
        calls,
        from: (t: string) => { calls.push(t); return builder(t); },
        rpc: rpc ?? jest.fn(async () => ({ data: true, error: null })),
    };
}

describe('loadMemoryContextV2', () => {
    const args = { userId: USER, conversationId: CONV, focusMemoryId: null, currentMessage: 'hi', nowIso: '2026-10-10T12:00:00Z' };

    it('returns null when the V2 columns are not in the database (V1 path runs)', async () => {
        const db = fakeDb({ atlas_memory_settings: { data: null, error: { code: '42703' } } });
        await expect(loadMemoryContextV2(db, args)).resolves.toBeNull();
    });

    it('never reads memories or messages for an undecided or off user', async () => {
        const db = fakeDb({ atlas_memory_settings: { data: { enabled: false, generation: 3 }, error: null } });
        const ctx = await loadMemoryContextV2(db, args);
        expect(ctx?.state).toBe('off');
        expect(db.calls).toEqual(['atlas_memory_settings']);
    });

    it('degrades to the current-message path when the history read fails, not to unavailable', async () => {
        const db = fakeDb({
            atlas_memory_settings: { data: { enabled: true, generation: 1, context_floor_at: null }, error: null },
            conversations: { data: { id: CONV }, error: null },
            atlas_memory_conversation_optouts: { data: null, error: null },
            atlas_memories: { data: [v1Record], error: null },
            chat_history: { data: null, error: { code: 'XX000' } },
            goals: { data: [], error: null }, planned_cashflows: { data: [], error: null },
            obligations: { data: [], error: null }, subscriptions: { data: [], error: null },
        });
        const ctx = await loadMemoryContextV2(db, args);
        expect(ctx?.state).toBe('on');
        expect(ctx?.recent).toEqual([]);
        expect(ctx?.rows).toHaveLength(1);
    });

    it('a conversation that is not the caller\'s gives no window and no conversation id', async () => {
        const db = fakeDb({
            atlas_memory_settings: { data: { enabled: true, generation: 1 }, error: null },
            conversations: { data: null, error: null },
            atlas_memory_conversation_optouts: { data: null, error: null },
            atlas_memories: { data: [], error: null },
            chat_history: { data: [{ id: 'm1', role: 'user', content: 'someone else', created_at: '2026-10-10T11:00:00Z' }], error: null },
        });
        const ctx = await loadMemoryContextV2(db, args);
        expect(ctx?.conversationId).toBeNull();
        expect(ctx?.recent).toEqual([]);
    });
});

const save: SaveOpV2 = {
    op: 'save', kind: 'intention', fact: 'Considering a console', subject: 'console', entity_key: 'console', aliases: ['ps5'],
    occurrence_key: null, intent_strength: 'considering', condition_text: null, reason_text: null, amount: null, currency_code: null,
    amount_basis: null, time: { precision: 'month', due_date: null, window_start: '2026-11-01', window_end: '2026-11-30', text: 'next month', anchor_date: '2026-10-10', time_zone: 'Europe/London' },
    recurrence: null, certainty: 'tentative', review_after: '2026-12-01', evidence: [{ source: 'turn', ref: 'turn-1234', at: '2026-10-10T12:00:00Z' }], reason_codes: ['tentative_plan'],
};
const sanitized = (ops: SanitizedMemoryOpsV2['ops']): SanitizedMemoryOpsV2 => ({ ops, forget: null, noSaveRequested: false, rejected: [], accepted: [] });
const base = { userId: USER, turnRef: 'turn-1234', generation: 1, conversationId: CONV, offerDismissed: false, turnStartedAt: '2026-10-10T12:00:00Z' };

describe('runMemoryCaptureV2', () => {
    it('writes through apply_turn_v2 with the turn start time and reports saves', async () => {
        const rpc = jest.fn(async () => ({ data: { saved: [{ id: ID, fact: 'Considering a console', revision: 1, kind: 'intention' }], updated: [], resolved: [], conflicts: [], paused: false, full: false }, error: null }));
        const env = await runMemoryCaptureV2(fakeDb({}, rpc), { ...base, state: 'on', sanitized: sanitized([save]) });
        expect(rpc).toHaveBeenCalledWith('atlas_memory_apply_turn_v2', expect.objectContaining({ p_user_id: USER, p_turn_started_at: base.turnStartedAt, p_ops: [save] }));
        expect(env.saved).toEqual([{ id: ID, fact: 'Considering a console', revision: 1, kind: 'intention' }]);
        expect(env.write_failed).toBe(false);
    });

    it('an undecided user gets an offer and nothing is written', async () => {
        const rpc = jest.fn();
        const env = await runMemoryCaptureV2(fakeDb({}, rpc), { ...base, state: 'undecided', sanitized: sanitized([save]) });
        expect(rpc).not.toHaveBeenCalled();
        expect(env.offer?.candidate).toMatchObject({ kind: 'intention', v: 2 });
        expect(env.offer?.candidate).not.toHaveProperty('evidence');
    });

    it('full store is reported honestly', async () => {
        const rpc = jest.fn(async () => ({ data: { saved: [], updated: [], resolved: [], conflicts: [], paused: false, full: true }, error: null }));
        const env = await runMemoryCaptureV2(fakeDb({}, rpc), { ...base, state: 'on', sanitized: sanitized([save]) });
        expect(env.full).toBe(true);
        expect(env.write_failed).toBe(true);
    });

    it('a failed callback bookkeeping write is not a failed save', async () => {
        const rpc = jest.fn(async () => ({ data: null, error: { message: 'boom' } }));
        const env = await runMemoryCaptureV2(fakeDb({}, rpc), { ...base, state: 'on', sanitized: sanitized([{ op: 'note_callback', memory_id: ID }]) });
        expect(env.write_failed).toBe(false);
    });

    it('stale (forgotten / cleared while the reply was running) writes nothing and claims nothing', async () => {
        const rpc = jest.fn(async () => ({ data: { saved: [], updated: [], resolved: [], conflicts: [], paused: false, full: false, rejected: 'stale' }, error: null }));
        const env = await runMemoryCaptureV2(fakeDb({}, rpc), { ...base, state: 'on', sanitized: sanitized([save]) });
        expect(env.saved).toEqual([]);
        expect(env.write_failed).toBe(false);
    });
});

describe('envelopes', () => {
    const v2env: MemoryEnvelopeV2 = {
        state: 'on', saved: [{ id: ID, fact: 'Considering a console', revision: 1, kind: 'intention' }], updated: [], resolved: [],
        conflicts: [], paused: false, offer: null, forget_request: null, write_failed: false, full: false,
    };

    it('a memory.v1 client gets exactly the V1 keys', () => {
        const v1 = toV1Envelope(v2env);
        expect(Object.keys(v1).sort()).toEqual(['conflicts', 'forget_request', 'offer', 'paused', 'resolved', 'saved', 'state', 'updated', 'write_failed']);
        expect(v1.saved[0]).toEqual({ id: ID, fact: 'Considering a console', revision: 1 });
    });

    it('a V2-only offer is not shown to a memory.v1 client; a V1-safe one is reshaped for the V1 RPC', () => {
        const { op: _o, evidence: _e, reason_codes: _r, ...cand } = save;
        expect(toV1Envelope({ ...v2env, offer: { turn_ref: 't', candidate: cand } }).offer).toBeNull();
        const tuition = { ...cand, kind: 'commitment', fact: 'Tuition payment', subject: 'tuition', amount: 2000, currency_code: 'GBP',
            time: { precision: 'exact', due_date: '2026-11-15', window_start: null, window_end: null, text: '15 November', anchor_date: '2026-10-10', time_zone: null } };
        expect(toV1Envelope({ ...v2env, offer: { turn_ref: 't', candidate: tuition } }).offer?.candidate).toEqual({
            kind: 'commitment', fact: 'Tuition payment', subject: 'tuition', amount: 2000, currency_code: 'GBP',
            due_date: '2026-11-15', due_text: '15 November', due_precision: 'exact', recurrence: null, certainty: 'tentative',
        });
    });

    it('strips the model-only memory fields from the envelope', () => {
        const out = JSON.parse(attachMemoryToEnvelopeV2(JSON.stringify({ text_reply: 'Sure.', memory_ops: [1], memory_no_save: false, memory_callback_id: ID }), v2env, true));
        expect(out).not.toHaveProperty('memory_ops');
        expect(out).not.toHaveProperty('memory_no_save');
        expect(out).not.toHaveProperty('memory_callback_id');
        expect(out.memory.saved[0].kind).toBe('intention');
    });
});

describe('renderMemoryPromptSectionV2', () => {
    const v2 = { selection: { selected: [], omittedCritical: 0 }, recent: [], timeZone: 'Europe/London', nowIso: '2026-10-10T12:00:00Z', v2Client: true };
    it('adds capture rules only when capture is on, and the window only when there is one', () => {
        expect(renderMemoryPromptSectionV2(v2, 'off', '2026-10-10')).toBe('\n\nRULES_V2\n\nBLOCK_V2');
        expect(renderMemoryPromptSectionV2(v2, 'on', '2026-10-10')).toBe('\n\nRULES_V2\n\nBLOCK_V2\n\nCAPTURE_RULES_V2');
        const withWindow = { ...v2, recent: [{ label: 'u1', role: 'user' as const, id: 'm1', text: 'x', at: null, verified: true }] };
        expect(renderMemoryPromptSectionV2(withWindow, 'on', '2026-10-10')).toContain('RECENT_WINDOW\n\nCAPTURE_RULES_V2');
    });
});

describe('atlasMemoryV2.ts boundaries (source)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/_shared/atlasMemoryV2.ts'), 'utf8');

    it('touches no Deno globals, remote imports or logs, and copies no Postgres message', () => {
        expect(src).not.toMatch(/\bDeno\./);
        expect(src).not.toMatch(/from 'https?:|npm:/);
        expect(src).not.toMatch(/console\./);
        expect(src).not.toMatch(/error\.message|\.message\b/);
    });

    it('filters every table read by the verified user id', () => {
        // Each read up to the end of its chain (a chain may wrap onto the next line).
        const reads = src.split('db.from(').slice(1).map((chunk) => chunk.slice(0, chunk.search(/maybeSingle\(\)|\.limit\(/) + 1));
        expect(reads.length).toBeGreaterThanOrEqual(6);
        for (const r of reads) expect(r).toMatch(/eq\('user_id', a\.userId\)/);
        expect(src).toMatch(/p_user_id: a\.userId,/);
    });
});
