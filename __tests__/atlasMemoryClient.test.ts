/**
 * Atlas memory V1, client side, pure parts (lib/atlasMemoryParse.ts via
 * lib/atlasMemory.ts): the defensive parser for the server's `memory` block,
 * what earns a "Saved" line, the opt-in gate, turn-ref reuse across a retry,
 * the payload fields, and that memory text never reaches chat_history.
 */
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

import {
    createTurnRefStore,
    memoryEnvelopeHasUi,
    memoryNoticeKind,
    memoryOfferToShow,
    memoryPayloadFields,
    parseMemoryCandidate,
    parseMemoryEnvelope,
    withoutMemory,
} from '../lib/atlasMemory';
import { chatHistoryContentFor, parseActionProposal } from '../lib/api/geminiWrapper';
import { localDayKey } from '../lib/localDay';

const ID_A = '0b6f9f1e-3f0c-4a53-9d0a-111111111111';
const ID_B = '0b6f9f1e-3f0c-4a53-9d0a-222222222222';

const candidate = {
    kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition',
    amount: 4200, currency_code: 'GBP', due_date: '2026-11-15', due_text: null,
    due_precision: 'exact', recurrence: 'one_off', certainty: 'stated',
};

describe('parseMemoryEnvelope', () => {
    it('ignores anything that is not an object', () => {
        for (const raw of [null, undefined, 'on', 5, [], true]) expect(parseMemoryEnvelope(raw)).toBeNull();
    });

    it('reads a confirmed save', () => {
        const env = parseMemoryEnvelope({
            state: 'on', saved: [{ id: ID_A, fact: 'Tuition payment due', revision: 1 }],
            updated: [], resolved: [], conflicts: [], paused: false, offer: null, forget_request: null, write_failed: false,
        });
        expect(env?.saved).toEqual([{ id: ID_A, fact: 'Tuition payment due', revision: 1 }]);
        expect(memoryNoticeKind(env)).toBe('saved');
    });

    it('drops malformed saved rows instead of trusting them', () => {
        const env = parseMemoryEnvelope({
            state: 'on',
            saved: [{ id: 'not-a-uuid', fact: 'x', revision: 1 }, { id: ID_A }, { id: ID_B, fact: '', revision: 1 }, 'junk', null],
        });
        expect(env?.saved).toEqual([]);
        expect(memoryNoticeKind(env)).toBeNull();
    });

    it('never reports saved when the saved array is empty', () => {
        for (const state of ['on', 'off', 'undecided', 'paused', 'unavailable']) {
            const env = parseMemoryEnvelope({ state, saved: [], updated: [], resolved: [], write_failed: false });
            expect(memoryNoticeKind(env)).toBeNull();
        }
    });

    it('does not claim a save when memory is not on, even with a receipt-shaped array', () => {
        for (const state of ['off', 'undecided', 'unavailable']) {
            const env = parseMemoryEnvelope({ state, saved: [{ id: ID_A, fact: 'Rent', revision: 1 }] });
            expect(memoryNoticeKind(env)).toBeNull();
        }
    });

    it('honours write_failed, and it wins over a receipt', () => {
        expect(memoryNoticeKind(parseMemoryEnvelope({ state: 'on', write_failed: true }))).toBe('failed');
        expect(memoryNoticeKind(parseMemoryEnvelope({
            state: 'on', write_failed: true, saved: [{ id: ID_A, fact: 'Rent', revision: 1 }],
        }))).toBe('failed');
    });

    it('maps updated and resolved to their own lines', () => {
        const ref = [{ id: ID_A, fact: 'Rent', revision: 2 }];
        expect(memoryNoticeKind(parseMemoryEnvelope({ state: 'on', updated: ref }))).toBe('updated');
        expect(memoryNoticeKind(parseMemoryEnvelope({ state: 'on', resolved: ref }))).toBe('paid');
    });

    it('an unknown state degrades to unavailable and says nothing', () => {
        const env = parseMemoryEnvelope({ state: 'banana', saved: [{ id: ID_A, fact: 'Rent', revision: 1 }] });
        expect(env?.state).toBe('unavailable');
        expect(memoryNoticeKind(env)).toBeNull();
    });

    it('reports a paused chat', () => {
        expect(memoryNoticeKind(parseMemoryEnvelope({ state: 'paused', paused: true }))).toBe('paused');
    });
});

const offer = { turn_ref: 'turn-ref-12345678', candidate };

describe('opt-in offer', () => {
    it('is shown only while the user has never decided', () => {
        for (const state of ['on', 'off', 'paused', 'unavailable']) {
            expect(memoryOfferToShow(parseMemoryEnvelope({ state, offer }))).toBeNull();
        }
        expect(memoryOfferToShow(parseMemoryEnvelope({ state: 'undecided', offer }))?.candidate.fact).toBe('Tuition payment due');
        expect(memoryOfferToShow(parseMemoryEnvelope({ state: 'undecided', offer }))?.turn_ref).toBe('turn-ref-12345678');
    });

    it('needs a well-formed turn_ref and candidate', () => {
        for (const bad of [{ candidate }, { turn_ref: 'short', candidate }, { turn_ref: 'bad ref!!!!', candidate }, { turn_ref: 'turn-ref-12345678' }, { turn_ref: 'turn-ref-12345678', candidate: { kind: 'x' } }, 'offer']) {
            expect(parseMemoryEnvelope({ state: 'undecided', offer: bad })?.offer).toBeNull();
        }
    });

    it('validates every candidate field; a bad one means no card', () => {
        expect(parseMemoryCandidate(candidate)).toMatchObject({ amount: 4200, currency_code: 'GBP', due_date: '2026-11-15' });
        for (const bad of [
            { ...candidate, kind: 'wish' },
            { ...candidate, fact: 'x' },
            { ...candidate, subject: '' },
            { ...candidate, amount: -5 },
            { ...candidate, amount: '4200' },
            { ...candidate, currency_code: 'gbp' },
            null, 'text', [],
        ]) expect(parseMemoryCandidate(bad)).toBeNull();
    });

    it('keeps due fields consistent: exact needs a real date, anything else carries none', () => {
        expect(parseMemoryCandidate({ ...candidate, due_date: '2026-02-31' })?.due_precision).toBe('none');
        expect(parseMemoryCandidate({ ...candidate, due_precision: 'month', due_text: 'mid-November' }))
            .toMatchObject({ due_date: null, due_precision: 'month', due_text: 'mid-November' });
        expect(parseMemoryCandidate({ ...candidate, amount: null, currency_code: 'GBP' })?.currency_code).toBeNull();
    });
});

describe('forget_request', () => {
    const forget = (fr: unknown) => parseMemoryEnvelope({ state: 'on', forget_request: fr })?.forget_request;

    it('reads the server shapes and nothing else', () => {
        expect(forget({ scope: 'one', memory_id: ID_A, fact: 'Rent due' })).toEqual({ ids: [ID_A], facts: ['Rent due'], all: false });
        expect(forget({ scope: 'all' })).toEqual({ ids: [], facts: [], all: true });
        for (const bad of [{ scope: 'one', memory_id: 'nope', fact: 'x' }, { scope: 'one' }, { scope: 'some' }, { ids: [ID_A], facts: ['x'], all: false }, null, 'all']) {
            expect(forget(bad)).toBeNull();
        }
    });

    it('is shown even when memory is off, and counts as something to render', () => {
        const env = parseMemoryEnvelope({ state: 'off', forget_request: { scope: 'all' } });
        expect(memoryEnvelopeHasUi(env)).toBe(true);
        expect(memoryEnvelopeHasUi(parseMemoryEnvelope({ state: 'on' }))).toBe(false);
    });

    it('a same-subject save comes back as updated and reads as updated', () => {
        expect(memoryNoticeKind(parseMemoryEnvelope({ state: 'on', updated: [{ id: ID_A, fact: 'Rent', revision: 2 }] }))).toBe('updated');
    });
});

describe('turn refs', () => {
    it('mints once per message and reuses the same ref on a retry', () => {
        let n = 0;
        const store = createTurnRefStore(() => `ref-${++n}-00000000`);
        const first = store.refFor('I owe tuition');
        expect(store.refFor('I owe tuition')).toBe(first);
        expect(store.refFor('  I owe   tuition ')).toBe(first);
        expect(store.refFor('something else')).not.toBe(first);
    });

    it('never reuses a ref across conversations', () => {
        let n = 0;
        const store = createTurnRefStore(() => `ref-${++n}-00000000`);
        const a = store.refFor('Same words', 'conv-a');
        const b = store.refFor('Same words', 'conv-b');
        expect(b).not.toBe(a);
        expect(store.refFor('Same words', 'conv-a')).toBe(a);
        store.settle('Same words', 'conv-a');
        expect(store.refFor('Same words', 'conv-a')).not.toBe(a);
        expect(store.refFor('Same words', 'conv-b')).toBe(b);
    });

    it('a settled message gets a fresh ref next time', () => {
        let n = 0;
        const store = createTurnRefStore(() => `ref-${++n}-00000000`);
        const first = store.refFor('hello');
        store.settle('hello');
        expect(store.refFor('hello')).not.toBe(first);
    });

    it('stays bounded', () => {
        const store = createTurnRefStore(() => Math.random().toString(36).padEnd(12, '0'));
        const first = store.refFor('m0');
        for (let i = 1; i < 100; i++) store.refFor(`m${i}`);
        expect(store.refFor('m0')).not.toBe(first);
    });
});

describe('payload fields', () => {
    it('sends the ref, and only valid ids', () => {
        expect(memoryPayloadFields({ turnRef: 'abc-12345678', conversationId: ID_A, focusMemoryId: ID_B })).toEqual({
            memory_turn_ref: 'abc-12345678', conversation_id: ID_A, focus_memory_id: ID_B,
        });
        expect(memoryPayloadFields({ turnRef: 'abc-12345678', conversationId: 'temp-1', focusMemoryId: null })).toEqual({
            memory_turn_ref: 'abc-12345678',
        });
    });
});

describe('memory never reaches chat_history', () => {
    it('strips the block from a stored envelope', () => {
        const stored = chatHistoryContentFor({
            type: 'chat', text_reply: 'Sure', action_proposal: { kind: 'update_budget', monthly_budget: 100 },
            memory: { state: 'on', offer, forget_request: { scope: 'one', memory_id: ID_A, fact: 'Tuition payment due' } },
            memory_turn_ref: 'abc-12345678',
        });
        expect(stored).not.toContain('Tuition');
        expect(stored).not.toContain('memory');
        expect(JSON.parse(stored).text_reply).toBe('Sure');
    });

    it('a plain reply is stored as plain text', () => {
        expect(chatHistoryContentFor({ type: 'chat', text_reply: 'Sure', memory: { state: 'on' } })).toBe('Sure');
    });

    it('withoutMemory leaves the rest alone', () => {
        expect(withoutMemory({ a: 1, memory: { x: 1 }, memory_turn_ref: 'r' })).toEqual({ a: 1 });
    });
});

describe('parseActionProposal: add_planned_bill', () => {
    const future = (() => { const d = new Date(); d.setDate(d.getDate() + 20); return localDayKey(d); })();
    const bill = { kind: 'add_planned_bill', label: 'Tuition payment', amount: 4200, due_date: future };

    it('accepts a valid bill, with or without a memory link', () => {
        expect(parseActionProposal(bill, 'GBP')).toEqual(bill);
        expect(parseActionProposal({ ...bill, memory_id: ID_A }, 'GBP')).toEqual({ ...bill, memory_id: ID_A });
    });

    it('drops a memory_id that is not a uuid but keeps the bill', () => {
        expect(parseActionProposal({ ...bill, memory_id: 'nope' }, 'GBP')).toEqual(bill);
        expect(parseActionProposal({ ...bill, memory_id: 12 }, 'GBP')).toEqual(bill);
    });

    it('rejects a missing or impossible amount', () => {
        for (const amount of [undefined, null, 0, -5, '', 'lots', Infinity, 1_000_001]) {
            expect(parseActionProposal({ ...bill, amount }, 'GBP')).toBeNull();
        }
    });

    it('rejects a bad, missing or past date', () => {
        for (const due_date of [undefined, null, '', 'next friday', '2026-02-31', '2020-01-01', '12/11/2026']) {
            expect(parseActionProposal({ ...bill, due_date }, 'GBP')).toBeNull();
        }
        expect(parseActionProposal({ ...bill, due_date: localDayKey(new Date()) }, 'GBP')).not.toBeNull();
    });

    it('rejects a missing or over-long label', () => {
        expect(parseActionProposal({ ...bill, label: '' }, 'GBP')).toBeNull();
        expect(parseActionProposal({ ...bill, label: 'x'.repeat(81) }, 'GBP')).toBeNull();
    });
});

describe('parseActionProposal: create_goal memory_id', () => {
    const goal = { kind: 'create_goal', name: 'Tuition', target_amount: 4200, target_date: '2027-05-01' };
    it('keeps a uuid memory_id and drops anything else', () => {
        expect(parseActionProposal({ ...goal, memory_id: ID_A })).toEqual({ ...goal, memory_id: ID_A });
        expect(parseActionProposal({ ...goal, memory_id: 'x' })).toEqual(goal);
        expect(parseActionProposal({ ...goal, memory_id: null })).toEqual(goal);
        expect(parseActionProposal(goal)).toEqual(goal);
    });
});
