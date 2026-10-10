/**
 * Atlas memory V2, client side, everything that is not a rendered screen
 * (screens and chat cards are in atlasMemoryScreen / atlasMemoryChatCards):
 *  - the client enum arrays equal the server contract's (a drift fails here, not for a user);
 *  - reading rows: a V2 row, a legacy row, an unknown kind kept, an unknown
 *    strength dropped, and the one retry with the V1 column list on an old server;
 *  - describeMemory: the plain statements, anchored time, any device time zone;
 *  - the opt-in offer goes to the V2 RPC for a `v: 2` candidate, the V1 RPC otherwise;
 *  - the "Don't bring this up" wrapper;
 *  - the one-line notice rules.
 */
import {
    AMOUNT_BASES,
    INTENT_STRENGTHS,
    MEMORY_KINDS,
    MEMORY_KINDS_V2,
    MEMORY_OUTCOMES,
    TIME_PRECISIONS,
    describeMemory,
    fetchMemories,
    fetchMemoryById,
    isMemoryHidden,
    isMemoryStoreFull,
    memoryCandidatePayload,
    memoryNeedsCheck,
    memoryNoticeCount,
    memoryNoticeKind,
    memorySourceLabel,
    parseMemoryCandidate,
    parseMemoryEnvelope,
    saveMemoryFromOffer,
    setMemoryCallbacksSuppressed,
    subscribeMemoriesChanged,
    type DescribableMemory,
    type MemoryCandidate,
    type MemoryRow,
} from '../lib/atlasMemory';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import * as server from '../supabase/functions/_shared/atlasMemoryV2Types';

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: () => ({
            select: (cols: string) => ({
                order: () => ({ limit: () => mockSelect(cols) }),
                eq: () => ({ maybeSingle: () => mockSelect(cols) }),
            }),
        }),
    },
}));

const mockRpc = jest.fn();
const mockSelect = jest.fn();

const ID = '0b6f9f1e-3f0c-4a53-9d0a-000000000001';
const ID2 = '0b6f9f1e-3f0c-4a53-9d0a-000000000002';
const CONV = '0b6f9f1e-3f0c-4a53-9d0a-0000000000c1';
/** The LTR isolate / mark wrappers the app puts around a money amount; invisible, so tests compare without them. */
const bidi = (s: string) => s.replace(new RegExp('[\u2066-\u2069\u200e\u200f]', 'g'), '');

beforeEach(() => {
    jest.clearAllMocks();
    setActiveTranslationLanguage('en');
    mockRpc.mockResolvedValue({ data: null, error: null });
});

// ── The contract ────────────────────────────────────────────────────────────

describe('the client enums equal the server contract', () => {
    it.each([
        ['kinds', MEMORY_KINDS_V2, server.MEMORY_KINDS_V2],
        ['intent strengths', INTENT_STRENGTHS, server.INTENT_STRENGTHS],
        ['outcomes', MEMORY_OUTCOMES, server.MEMORY_OUTCOMES],
        ['time precisions', TIME_PRECISIONS, server.TIME_PRECISIONS],
        ['amount bases', AMOUNT_BASES, server.AMOUNT_BASES],
    ])('%s', (_name, client, theirs) => {
        expect([...client]).toEqual([...theirs]);
    });

    it('the V1 kinds are exactly the server\'s V1-safe kinds', () => {
        expect([...MEMORY_KINDS]).toEqual([...server.MEMORY_KINDS_V1_SAFE]);
    });
});

// ── Reading rows ────────────────────────────────────────────────────────────

const v1Row = (over: Record<string, unknown> = {}) => ({
    id: ID, kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition',
    amount: 4200, currency_code: 'GBP', due_date: '2026-11-15', due_text: null, due_precision: 'exact',
    recurrence: 'one_off', certainty: 'stated', status: 'active', resolved_at: null, revision: 1,
    source_conversation_id: null, linked_record_kind: null, linked_record_id: null,
    suggestion_dismissed_at: null, created_at: '2026-10-08T10:00:00Z', updated_at: '2026-10-08T10:00:00Z',
    ...over,
});

const v2Row = (over: Record<string, unknown> = {}) => ({
    ...v1Row({ kind: 'intention', fact: 'Considering a console', subject: 'console', amount: 400, due_date: null, due_precision: 'approximate', due_text: 'next month' }),
    schema_version: 2, entity_key: 'console', aliases: ['ps5', 'playstation'], occurrence_key: null,
    intent_strength: 'considering', condition_text: null, reason_text: 'Birthday treat', amount_basis: 'budget',
    time_precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30', time_anchor_date: '2026-10-10', time_zone: 'Europe/London',
    outcome: null, asserted_at: '2026-10-10T09:00:00Z', confirmed_at: null, review_after: '2026-12-01',
    evidence: [{ source: 'message', ref: 'm1', at: '2026-10-10T09:00:00Z' }], reason_codes: ['tentative_plan'],
    callback_suppressed_at: null, last_callback_at: null,
    ...over,
});

describe('fetchMemories', () => {
    it('asks for the V2 columns and parses a V2 row', async () => {
        mockSelect.mockResolvedValue({ data: [v2Row()], error: null });
        const [row] = await fetchMemories();
        expect(mockSelect).toHaveBeenCalledTimes(1);
        expect(mockSelect.mock.calls[0][0]).toContain('schema_version');
        expect(mockSelect.mock.calls[0][0]).toContain('callback_suppressed_at');
        expect(row).toMatchObject({
            schema_version: 2, kind: 'intention', entity_key: 'console', aliases: ['ps5', 'playstation'],
            intent_strength: 'considering', reason_text: 'Birthday treat', amount_basis: 'budget',
            outcome: null, review_after: '2026-12-01', callback_suppressed_at: null,
            time: { precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30', anchor_date: '2026-10-10', time_zone: 'Europe/London' },
        });
        expect(row.evidence).toEqual([{ source: 'message', ref: 'm1', at: '2026-10-10T09:00:00Z' }]);
    });

    it('a legacy row has schema_version 1, no invented strength, and its own due fields as the time', async () => {
        mockSelect.mockResolvedValue({ data: [v1Row()], error: null });
        const [row] = await fetchMemories();
        expect(row.schema_version).toBe(1);
        expect(row.intent_strength).toBeNull();
        expect(row.outcome).toBeNull();
        expect(row.asserted_at).toBeNull();
        expect(row.time).toMatchObject({ precision: 'exact', due_date: '2026-11-15', window_start: null });
    });

    it('time_precision wins over due_precision, which is the fallback', async () => {
        mockSelect.mockResolvedValue({ data: [v2Row({ time_precision: 'interval', due_precision: 'approximate' }), v2Row({ id: ID2, time_precision: null, due_precision: 'month' })], error: null });
        const rows = await fetchMemories();
        expect(rows[0].time.precision).toBe('interval');
        expect(rows[1].time.precision).toBe('month');
    });

    it('keeps a row with an unknown kind (listed generically) and drops an unknown strength or outcome', async () => {
        mockSelect.mockResolvedValue({
            data: [v2Row({ kind: 'wishlist', intent_strength: 'dreaming', outcome: 'superseded', amount_basis: 'vibes', time_precision: 'sometime' })],
            error: null,
        });
        const [row] = await fetchMemories();
        expect(row.kind).toBe('unknown');
        expect(row.fact).toBe('Considering a console');
        expect(row.intent_strength).toBeNull();
        expect(row.outcome).toBeNull();
        expect(row.amount_basis).toBeNull();
        // An unreadable time_precision falls back to due_precision, never throws the row away.
        expect(row.time.precision).toBe('approximate');
    });

    it.each(['42703', 'PGRST204'])('retries once with the V1 columns on %s and reads the rows as legacy', async (code) => {
        mockSelect
            .mockResolvedValueOnce({ data: null, error: { code, message: 'column does not exist' } })
            .mockResolvedValueOnce({ data: [v1Row()], error: null });
        const rows = await fetchMemories();
        expect(mockSelect).toHaveBeenCalledTimes(2);
        expect(mockSelect.mock.calls[0][0]).toContain('schema_version');
        expect(mockSelect.mock.calls[1][0]).not.toContain('schema_version');
        expect(mockSelect.mock.calls[1][0]).toContain('suggestion_dismissed_at');
        expect(rows).toHaveLength(1);
        expect(rows[0].schema_version).toBe(1);
    });

    it('any other error is a failure, not a retry and not an empty list', async () => {
        mockSelect.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout' } });
        await expect(fetchMemories()).rejects.toThrow('memory_read_failed');
        expect(mockSelect).toHaveBeenCalledTimes(1);
    });

    it('a failing V1 retry is still a failure', async () => {
        mockSelect
            .mockResolvedValueOnce({ data: null, error: { code: '42703' } })
            .mockResolvedValueOnce({ data: null, error: { code: '42501' } });
        await expect(fetchMemories()).rejects.toThrow('memory_read_failed');
    });

    it('fetchMemoryById has the same fallback', async () => {
        mockSelect
            .mockResolvedValueOnce({ data: null, error: { code: 'PGRST204' } })
            .mockResolvedValueOnce({ data: v1Row(), error: null });
        const row = await fetchMemoryById(ID);
        expect(row?.id).toBe(ID);
        expect(row?.schema_version).toBe(1);
    });

    it('skips only a row with no id or no text', async () => {
        mockSelect.mockResolvedValue({ data: [v2Row({ id: 'nope' }), v2Row({ fact: '  ' }), v2Row({ id: ID2 })], error: null });
        expect((await fetchMemories()).map((r) => r.id)).toEqual([ID2]);
    });
});

// ── describeMemory ──────────────────────────────────────────────────────────

const time = (over: Partial<MemoryRow['time']> = {}): MemoryRow['time'] => ({
    precision: 'none', due_date: null, window_start: null, window_end: null, text: null,
    anchor_date: '2026-10-10', time_zone: 'Europe/London', ...over,
});

const memo = (over: Partial<DescribableMemory>): DescribableMemory => ({
    kind: 'intention', fact: 'x', amount: null, currency_code: null, due_date: null, due_text: null, due_precision: 'none',
    status: 'active', linked_record_kind: null, schema_version: 2, amount_basis: null, intent_strength: null,
    condition_text: null, time: time(), outcome: null, review_after: null, ...over,
});

const NOW = new Date('2026-10-10T12:00:00Z');
const describeAt = (m: DescribableMemory, now: Date = NOW) => {
    const d = describeMemory(m, { locale: 'en-GB', now });
    return { ...d, detail: bidi(d.detail) };
};

describe('describeMemory: plain statements', () => {
    it('considering + month window', () => {
        expect(describeAt(memo({
            fact: 'Considering a console', intent_strength: 'considering',
            time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30' }),
        }))).toEqual({ title: 'Considering a console', detail: 'November 2026', status: 'Considering' });
    });

    it('planning + interval next year', () => {
        expect(describeAt(memo({
            fact: 'Planning to move out', intent_strength: 'planning',
            time: time({ precision: 'interval', window_start: '2027-01-01', window_end: '2027-12-31' }),
        }))).toEqual({ title: 'Planning to move out', detail: '2027', status: 'Planning' });
    });

    it('a condition follows the statement and earns the "If…" chip', () => {
        expect(describeAt(memo({ fact: 'A console', condition_text: 'if my bonus comes', intent_strength: 'considering' })))
            .toEqual({ title: 'A console, if my bonus comes', detail: '', status: 'If…' });
    });

    it('commitment with an exact date', () => {
        expect(describeAt(memo({
            kind: 'commitment', fact: 'Tuition', amount: 2000, currency_code: 'GBP', amount_basis: 'stated', intent_strength: 'committed',
            time: time({ precision: 'exact', due_date: '2026-11-15' }),
        }))).toEqual({ title: 'Tuition', detail: '£2,000 · due 15 Nov', status: null });
    });

    it('commitment with an approximate time', () => {
        expect(describeAt(memo({
            kind: 'commitment', fact: 'Tuition', amount: 2000, currency_code: 'GBP', amount_basis: 'stated',
            time: time({ precision: 'approximate', window_start: '2026-11-01', window_end: '2026-11-30', text: 'around November' }),
        })).detail).toBe('£2,000 · around November');
    });

    it('a budget reads "about", with the month', () => {
        expect(describeAt(memo({
            fact: 'Considering a console', amount: 400, currency_code: 'GBP', amount_basis: 'budget', intent_strength: 'considering',
            time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30' }),
        })).detail).toBe('about £400 · November 2026');
    });

    it('an approximate amount reads "about" too, and a stated one does not', () => {
        expect(describeAt(memo({ amount: 2000, currency_code: 'GBP', amount_basis: 'approximate' })).detail).toBe('about £2,000');
        expect(describeAt(memo({ amount: 2000, currency_code: 'GBP', amount_basis: 'stated' })).detail).toBe('£2,000');
    });

    it('a preference and a pattern are the fact as-is, with nothing invented', () => {
        expect(describeAt(memo({ kind: 'preference', fact: 'Prefers buying used' })))
            .toEqual({ title: 'Prefers buying used', detail: '', status: null });
        expect(describeAt(memo({ kind: 'pattern', fact: 'Usually orders takeaway after late shifts' })))
            .toEqual({ title: 'Usually orders takeaway after late shifts', detail: '', status: null });
    });

    it('a commitment with no amount says so; an intention with no amount says nothing', () => {
        expect(describeAt(memo({ kind: 'commitment', fact: 'Rent' })).detail).toBe('Amount not known');
        expect(describeAt(memo({ kind: 'intention', fact: 'Considering a console' })).detail).toBe('');
    });

    it('a lower bound with the user\'s own words keeps their words; a window part reads from/until/to', () => {
        expect(describeAt(memo({ time: time({ precision: 'approximate', window_start: '2026-12-26', text: 'after Christmas' }) })).detail).toBe('after Christmas');
        expect(describeAt(memo({ time: time({ precision: 'approximate', window_start: '2026-12-26' }) })).detail).toBe('after 26 Dec');
        expect(describeAt(memo({ time: time({ precision: 'interval', window_start: '2026-11-05', window_end: '2026-11-20' }) })).detail).toBe('5 Nov to 20 Nov');
        expect(describeAt(memo({ time: time({ precision: 'interval', window_start: '2026-11-05' }) })).detail).toBe('from 5 Nov');
    });

    it('an approximate month in another year names the year', () => {
        expect(describeAt(memo({ time: time({ precision: 'approximate', window_start: '2027-02-01', window_end: '2027-02-28' }) })).detail).toBe('around February 2027');
    });

    it('a kind this build does not know is shown generically, with its own text underneath', () => {
        expect(describeAt(memo({ kind: 'unknown', fact: 'Saving for a bike', amount: 150, currency_code: 'GBP', amount_basis: 'stated' })))
            .toEqual({ title: 'Something you told Atlas', detail: 'Saving for a bike · £150', status: null });
    });
});

describe('describeMemory: legacy V1 rows read exactly as V1 did', () => {
    const legacy = (over: Partial<DescribableMemory>) => memo({ schema_version: 1, kind: 'commitment', fact: 'Tuition payment due', amount: 4200, currency_code: 'GBP', due_date: '2026-11-15', due_precision: 'exact', time: undefined, ...over });

    it('exact date', () => {
        const d = describeAt(legacy({}));
        expect(d).toEqual({ title: 'Tuition payment due', detail: expect.stringMatching(/^£4,200\.00 · (15 Nov|Nov 15)$/), status: null });
    });

    it('the user\'s own words, and "Amount not known" for a commitment or goal with no amount', () => {
        expect(describeAt(legacy({ kind: 'saving_intention', fact: 'Saving for a laptop', amount: null, currency_code: null, due_date: null, due_precision: 'month', due_text: 'mid-November' })).detail)
            .toBe('Amount not known · mid-November');
        expect(describeAt(legacy({ kind: 'preference', fact: 'Prefers weekly budgets', amount: null, currency_code: null, due_date: null, due_precision: 'none' })).detail).toBe('');
    });

    it('never gets a strength, a condition or "Needs a check" chip, whatever else is set', () => {
        expect(describeAt(legacy({ intent_strength: 'considering', condition_text: 'if', review_after: '2020-01-01' })).status).toBeNull();
    });

    it('a resolved legacy row is Paid; a linked one says where it is in Stash', () => {
        expect(describeAt(legacy({ status: 'resolved' })).status).toBe('Paid');
        expect(describeAt(legacy({ linked_record_kind: 'goal' })).status).toBe('In Stash as a goal');
        expect(describeAt(legacy({ linked_record_kind: 'planned_cashflow' })).status).toBe('In Stash as a planned bill');
    });
});

describe('describeMemory: the stored time is the truth, not today', () => {
    const nextMonth = memo({
        fact: 'Considering a console', intent_strength: 'considering',
        time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30', anchor_date: '2026-10-10' }),
    });

    it('"next month" said in October is still November when opened in December (and in January)', () => {
        expect(describeAt(nextMonth, new Date('2026-10-10T12:00:00Z')).detail).toBe('November 2026');
        expect(describeAt(nextMonth, new Date('2026-12-20T12:00:00Z')).detail).toBe('November 2026');
        expect(describeAt(nextMonth, new Date('2027-01-05T12:00:00Z')).detail).toBe('November 2026');
    });

    // Stored calendar dates are formatted as UTC calendar days, so they cannot slip a day in any zone.
    // jest cannot change the zone from inside a file (process.env.TZ is a copy), so this runs under
    // `TZ=UTC`, `TZ=Pacific/Kiritimati` (+14) and `TZ=Pacific/Pago_Pago` (-11) in the verify step.
    it('a stored date is the same day whatever the device time zone', () => {
        expect(describeAt(memo({ kind: 'commitment', fact: 'Tuition', amount: 100, currency_code: 'GBP', time: time({ precision: 'exact', due_date: '2026-11-15' }) })).detail).toBe('£100 · due 15 Nov');
        expect(describeAt(nextMonth).detail).toBe('November 2026');
        expect(describeAt(memo({ time: time({ precision: 'interval', window_start: '2027-01-01', window_end: '2027-12-31' }) })).detail).toBe('2027');
        expect(describeAt(memo({ time: time({ precision: 'month', window_start: '2026-12-01', window_end: '2026-12-31' }) })).detail).toBe('December 2026');
    });

    it('a day in another year than now names the year', () => {
        expect(describeAt(memo({ kind: 'commitment', amount: 100, currency_code: 'GBP', time: time({ precision: 'exact', due_date: '2027-01-05' }) })).detail).toBe('£100 · due 5 Jan 2027');
    });
});

describe('status chip', () => {
    const base = { fact: 'x' };
    it('says how a V2 row ended', () => {
        expect(describeAt(memo({ ...base, status: 'resolved', outcome: 'paid' })).status).toBe('Paid');
        expect(describeAt(memo({ ...base, status: 'resolved', outcome: 'fulfilled' })).status).toBe('Bought');
        expect(describeAt(memo({ ...base, status: 'resolved', outcome: 'cancelled' })).status).toBe('Cancelled');
        // retracted is hidden from the list; a value we cannot read gets no chip
        expect(describeAt(memo({ ...base, status: 'resolved', outcome: 'retracted' })).status).toBeNull();
        expect(describeAt(memo({ ...base, status: 'resolved', outcome: null })).status).toBeNull();
    });

    it('goes: ended > in Stash > needs a check > if > how firm', () => {
        const all = memo({ ...base, linked_record_kind: 'goal', review_after: '2026-10-01', condition_text: 'if it comes', intent_strength: 'planning' });
        expect(describeAt(all).status).toBe('In Stash as a goal');
        expect(describeAt({ ...all, linked_record_kind: null }).status).toBe('Needs a check');
        expect(describeAt({ ...all, linked_record_kind: null, review_after: '2026-12-01' }).status).toBe('If…');
        expect(describeAt({ ...all, linked_record_kind: null, review_after: null, condition_text: null }).status).toBe('Planning');
        expect(describeAt({ ...all, linked_record_kind: null, review_after: null, condition_text: null, intent_strength: 'committed' }).status).toBeNull();
    });

    it('"Needs a check" starts on the review day and never applies to a finished row', () => {
        const m = memo({ ...base, review_after: '2026-10-10' });
        expect(memoryNeedsCheck(m, new Date(2026, 9, 9, 23, 59))).toBe(false);
        expect(memoryNeedsCheck(m, new Date(2026, 9, 10, 0, 1))).toBe(true);
        expect(memoryNeedsCheck({ ...m, status: 'resolved' }, new Date(2027, 0, 1))).toBe(false);
        expect(memoryNeedsCheck({ ...m, review_after: null }, new Date(2027, 0, 1))).toBe(false);
    });

    it('is translated in the active language (a chip is quiet text, not a key)', () => {
        setActiveTranslationLanguage('de');
        expect(describeAt(memo({ ...base, intent_strength: 'considering' })).status).toBe('In Überlegung');
        expect(describeAt(memo({ ...base, status: 'resolved', outcome: 'paid' })).status).not.toBe('Paid');
    });
});

describe('memorySourceLabel', () => {
    const opts = { locale: 'en-GB', now: NOW };
    // A timestamp is shown as the viewer's LOCAL day, so the expectation uses the same rule.
    const local = (ts: string) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const row = (over: Partial<MemoryRow>) => ({ schema_version: 2 as const, asserted_at: null, evidence: [], created_at: '2026-10-08T10:00:00Z', source_conversation_id: null, ...over });

    it('V2: when it was said, else the newest evidence', () => {
        expect(memorySourceLabel(row({ asserted_at: '2026-10-09T10:00:00Z' }), opts)).toBe(`From an Atlas chat on ${local('2026-10-09T10:00:00Z')}`);
        expect(memorySourceLabel(row({ evidence: [
            { source: 'message', ref: 'a', at: '2026-10-03T10:00:00Z' }, { source: 'turn', ref: 'b', at: '2026-10-07T10:00:00Z' },
        ] }), opts)).toBe(`From an Atlas chat on ${local('2026-10-07T10:00:00Z')}`);
    });

    it('V2 with no date but a conversation still says it came from a chat; with nothing it says nothing', () => {
        expect(memorySourceLabel(row({ source_conversation_id: CONV }), opts)).toBe('From an Atlas chat');
        expect(memorySourceLabel(row({}), opts)).toBeNull();
    });

    it('legacy: "Saved on" from created_at, never a chat claim', () => {
        expect(memorySourceLabel(row({ schema_version: 1, source_conversation_id: CONV }), opts)).toBe(`Saved on ${local('2026-10-08T10:00:00Z')}`);
    });
});

describe('list helpers', () => {
    it('retracted rows are hidden; everything else is not', () => {
        expect(isMemoryHidden({ status: 'resolved', outcome: 'retracted' })).toBe(true);
        expect(isMemoryHidden({ status: 'resolved', outcome: 'cancelled' })).toBe(false);
        expect(isMemoryHidden({ status: 'active', outcome: null })).toBe(false);
    });

    it('full means 200 ACTIVE rows; resolved rows do not count', () => {
        const active = Array.from({ length: 200 }, () => ({ status: 'active' as const }));
        expect(isMemoryStoreFull(active)).toBe(true);
        expect(isMemoryStoreFull(active.slice(1))).toBe(false);
        expect(isMemoryStoreFull([...active.slice(1), ...Array.from({ length: 30 }, () => ({ status: 'resolved' as const }))])).toBe(false);
    });
});

// ── The opt-in offer ────────────────────────────────────────────────────────

const V2_OFFER_RAW = {
    v: 2, kind: 'intention', fact: 'Considering a console', subject: 'console', entity_key: 'console', aliases: ['ps5'],
    occurrence_key: null, intent_strength: 'considering', condition_text: null, reason_text: null,
    amount: 400, currency_code: 'GBP', amount_basis: 'budget',
    time: { precision: 'month', due_date: null, window_start: '2026-11-01', window_end: '2026-11-30', text: 'next month', anchor_date: '2026-10-10', time_zone: 'Europe/London' },
    recurrence: null, certainty: 'tentative', review_after: '2026-12-01',
};

const V1_CANDIDATE: MemoryCandidate = {
    kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition', amount: 4200, currency_code: 'GBP',
    due_date: '2026-11-15', due_text: null, due_precision: 'exact', recurrence: 'one_off', certainty: 'stated',
};

describe('the opt-in offer', () => {
    it('parses a V2 candidate with its V2 fields and V1 display fields', () => {
        const c = parseMemoryCandidate(V2_OFFER_RAW);
        expect(c).toMatchObject({
            v: 2, kind: 'intention', entity_key: 'console', aliases: ['ps5'], intent_strength: 'considering',
            amount_basis: 'budget', due_precision: 'month', due_date: null, due_text: 'next month', review_after: '2026-12-01',
            time: { precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30' },
        });
    });

    it('a V2-only kind is accepted only WITH v: 2; a V1 candidate keeps the V1 kinds', () => {
        expect(parseMemoryCandidate({ ...V2_OFFER_RAW, v: undefined })).toBeNull();
        expect(parseMemoryCandidate({ ...V2_OFFER_RAW, kind: 'wishlist' })).toBeNull();
        expect(parseMemoryCandidate({ ...V1_CANDIDATE })).toEqual(V1_CANDIDATE);
    });

    it('drops an unknown strength / basis, and an amount basis with no amount', () => {
        const c = parseMemoryCandidate({ ...V2_OFFER_RAW, intent_strength: 'dreaming', amount_basis: 'vibes' });
        expect(c?.intent_strength).toBeNull();
        expect(c?.amount_basis).toBeNull();
        expect(parseMemoryCandidate({ ...V2_OFFER_RAW, amount: null, currency_code: null })?.amount_basis).toBeNull();
    });

    it('the offer from a V2 envelope reaches the card as a V2 candidate', () => {
        const env = parseMemoryEnvelope({ state: 'undecided', offer: { turn_ref: 'turn-ref-12345678', candidate: V2_OFFER_RAW } });
        expect(env?.offer?.candidate.v).toBe(2);
    });

    it('a V2 candidate is saved with atlas_memory_save_from_offer_v2, in the server\'s V2 shape', async () => {
        const candidate = parseMemoryCandidate(V2_OFFER_RAW) as MemoryCandidate;
        mockRpc.mockResolvedValue({ data: { saved: [{ id: ID, fact: 'Considering a console', revision: 1 }] }, error: null });
        const res = await saveMemoryFromOffer('turn-ref-12345678', candidate, CONV);
        expect(res.ok).toBe(true);
        expect(mockRpc).toHaveBeenCalledTimes(1);
        const [name, args] = mockRpc.mock.calls[0];
        expect(name).toBe('atlas_memory_save_from_offer_v2');
        expect(args).toEqual({ p_turn_ref: 'turn-ref-12345678', p_candidate: memoryCandidatePayload(candidate), p_conversation_id: CONV });
        expect(args.p_candidate).toMatchObject({ v: 2, entity_key: 'console', time: { precision: 'month' } });
        // The V2 payload has the server's keys only: no V1 due_* mirror, and nothing the card invented.
        expect(args.p_candidate).not.toHaveProperty('due_precision');
        expect(args.p_candidate).not.toHaveProperty('evidence');
    });

    it('a V1 candidate still goes to atlas_memory_save_from_offer, unchanged', async () => {
        mockRpc.mockResolvedValue({ data: { saved: [{ id: ID, fact: 'Tuition payment due', revision: 1 }] }, error: null });
        const res = await saveMemoryFromOffer('turn-ref-12345678', V1_CANDIDATE, CONV);
        expect(res.ok).toBe(true);
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_save_from_offer', {
            p_turn_ref: 'turn-ref-12345678', p_candidate: V1_CANDIDATE, p_conversation_id: CONV,
        });
    });

    it('is not "saved" unless the server returns a saved row, V2 included', async () => {
        const candidate = parseMemoryCandidate(V2_OFFER_RAW) as MemoryCandidate;
        mockRpc.mockResolvedValue({ data: { saved: [] }, error: null });
        expect((await saveMemoryFromOffer('turn-ref-12345678', candidate)).ok).toBe(false);
        mockRpc.mockResolvedValue({ data: null, error: { message: 'x' } });
        expect((await saveMemoryFromOffer('turn-ref-12345678', candidate)).ok).toBe(false);
    });
});

// ── Don't bring this up ─────────────────────────────────────────────────────

describe('setMemoryCallbacksSuppressed', () => {
    it('calls the RPC with the id and the flag, and tells the screen to reload', async () => {
        const changed = jest.fn();
        const off = subscribeMemoriesChanged(changed);
        expect(await setMemoryCallbacksSuppressed(ID, true)).toBe(true);
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_suppress_callbacks', { p_memory_id: ID, p_suppressed: true });
        expect(changed).toHaveBeenCalledTimes(1);
        expect(await setMemoryCallbacksSuppressed(ID, false)).toBe(true);
        expect(mockRpc).toHaveBeenLastCalledWith('atlas_memory_suppress_callbacks', { p_memory_id: ID, p_suppressed: false });
        off();
    });

    it('is false (and silent) on an error, a refusal, or a bad id; it never needs an AI call', async () => {
        const changed = jest.fn();
        const off = subscribeMemoriesChanged(changed);
        mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        expect(await setMemoryCallbacksSuppressed(ID, true)).toBe(false);
        mockRpc.mockResolvedValueOnce({ data: false, error: null });
        expect(await setMemoryCallbacksSuppressed(ID, true)).toBe(false);
        mockRpc.mockRejectedValueOnce(new Error('offline'));
        expect(await setMemoryCallbacksSuppressed(ID, true)).toBe(false);
        expect(await setMemoryCallbacksSuppressed('not-a-uuid', true)).toBe(false);
        expect(mockRpc).toHaveBeenCalledTimes(3);
        expect(changed).not.toHaveBeenCalled();
        off();
    });
});

// ── Notices ─────────────────────────────────────────────────────────────────

const ref = (id: string, extra: Record<string, unknown> = {}) => ({ id, fact: 'Something', revision: 1, ...extra });
const env = (over: Record<string, unknown>) => parseMemoryEnvelope({ state: 'on', ...over });

describe('the one quiet line per reply', () => {
    it('one saved is the single-save line; several are ONE line with a count', () => {
        const one = env({ saved: [ref(ID)] });
        expect(memoryNoticeKind(one)).toBe('saved');
        expect(memoryNoticeCount(one)).toBe(1);
        const many = env({ saved: [ref(ID), ref(ID2), ref('0b6f9f1e-3f0c-4a53-9d0a-000000000003')] });
        expect(memoryNoticeKind(many)).toBe('saved');
        expect(memoryNoticeCount(many)).toBe(3);
    });

    it('saved + updated in one reply is the saved line only', () => {
        const both = env({ saved: [ref(ID)], updated: [ref(ID2, { revision: 2 })] });
        expect(memoryNoticeKind(both)).toBe('saved');
        expect(memoryNoticeCount(both)).toBe(1);
    });

    it('updates only: "Atlas memory updated"', () => {
        expect(memoryNoticeKind(env({ updated: [ref(ID, { revision: 2 })] }))).toBe('updated');
        expect(memoryNoticeCount(env({ updated: [ref(ID, { revision: 2 })] }))).toBe(0);
    });

    it('resolved: paid (or a V1 server that sends no outcome) stays "paid"', () => {
        expect(memoryNoticeKind(env({ resolved: [ref(ID, { outcome: 'paid' })] }))).toBe('paid');
        expect(memoryNoticeKind(env({ resolved: [ref(ID)] }))).toBe('paid');
    });

    it('resolved: fulfilled / cancelled / retracted, or an outcome we cannot read, is never "paid"', () => {
        for (const outcome of ['fulfilled', 'cancelled', 'retracted', 'superseded']) {
            expect(memoryNoticeKind(env({ resolved: [ref(ID, { outcome })] }))).toBe('changed');
        }
        // One paid and one cancelled: not "Marked as paid".
        expect(memoryNoticeKind(env({ resolved: [ref(ID, { outcome: 'paid' }), ref(ID2, { outcome: 'cancelled' })] }))).toBe('changed');
    });

    it('full: "Atlas memory is full" beats the failed flag the server also sets, and beats a save in the same reply', () => {
        expect(memoryNoticeKind(env({ full: true, write_failed: true }))).toBe('full');
        expect(memoryNoticeKind(env({ full: true, saved: [ref(ID)] }))).toBe('full');
    });

    it('write_failed without full is unchanged: it wins over a receipt', () => {
        expect(memoryNoticeKind(env({ write_failed: true }))).toBe('failed');
        expect(memoryNoticeKind(env({ write_failed: true, saved: [ref(ID)] }))).toBe('failed');
    });

    it('full only counts while memory is on', () => {
        for (const state of ['off', 'undecided', 'unavailable']) {
            expect(memoryNoticeKind(parseMemoryEnvelope({ state, full: true }))).toBeNull();
        }
    });

    it('an old server (no V2 fields) behaves exactly as before', () => {
        const old = parseMemoryEnvelope({
            state: 'on', saved: [ref(ID)], updated: [], resolved: [], conflicts: [], paused: false, offer: null, forget_request: null, write_failed: false,
        });
        expect(old?.full).toBe(false);
        expect(old?.saved[0]).toEqual({ id: ID, fact: 'Something', revision: 1 });
        expect(memoryNoticeKind(old)).toBe('saved');
    });

    it('reads per-ref kind and outcome, and ignores a kind it does not know', () => {
        const e = env({ saved: [ref(ID, { kind: 'intention' }), ref(ID2, { kind: 'wishlist' })], resolved: [ref(ID, { outcome: 'fulfilled' }), ref(ID2, { outcome: 'nope' })] });
        expect(e?.saved[0].kind).toBe('intention');
        expect(e?.saved[1]).not.toHaveProperty('kind');
        expect(e?.resolved[0].outcome).toBe('fulfilled');
        expect(e?.resolved[1].outcome).toBeNull();
    });
});
