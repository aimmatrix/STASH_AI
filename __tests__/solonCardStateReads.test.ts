// Code review of the card-state fix (29 Oct): the history read must not re-read every card's receipts
// on every send, a write the server refused leaves nothing outstanding, and a refused write is not
// reported as "unknown" for ever.
import {
    __resetAppliedProposalsForTests,
    appliedProposalKey,
    beginProposalWrite,
    clearProposalWrite,
    isProposalApplied,
    markProposalApplied,
    proposalAttempt,
    settleProposalWrite,
} from '../lib/appliedProposals';
import { solonCardStatesForHistory } from '../lib/solonCardPersistence';
import type { ActionProposal } from '../lib/api/geminiWrapper';

const mockReceiptRead = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => ({ select: () => ({ eq: () => ({ in: (...a: unknown[]) => mockReceiptRead(...a) }) }) }),
    },
}));

const USER = 'user-1';
const LOG: ActionProposal = { kind: 'log_transactions', items: [
    { amount: 4, type: 'expense', category: 'Food', description: 'coffee' },
    { amount: 9, type: 'expense', category: 'Food', description: 'lunch' },
] } as unknown as ActionProposal;
const PLAN: ActionProposal = { kind: 'plan_day', date: '2026-10-30', amount: 40, label: 'Birthday' } as unknown as ActionProposal;

beforeEach(() => {
    __resetAppliedProposalsForTests();
    mockReceiptRead.mockReset();
    mockReceiptRead.mockResolvedValue({ data: [], error: null });
});

it('a restored, unconfirmed card is read once a minute, not on every send', async () => {
    const card = { ref: 'msg-a', proposal: LOG, restored: true };
    const first = await solonCardStatesForHistory(USER, [card]);
    const second = await solonCardStatesForHistory(USER, [card]);
    expect(first.get('msg-a')).toEqual({ state: 'unconfirmed' });
    expect(second.get('msg-a')).toEqual({ state: 'unconfirmed' });
    expect(mockReceiptRead).toHaveBeenCalledTimes(1);
});

it('a write on this device since the last read forces a fresh read', async () => {
    const card = { ref: 'msg-b', proposal: LOG, restored: true };
    await solonCardStatesForHistory(USER, [card]);
    const key = appliedProposalKey(USER, 'msg-b');
    await beginProposalWrite(key);
    settleProposalWrite(key, [0]);
    mockReceiptRead.mockResolvedValue({ data: [{ external_id: 'local:msg-b:0' }], error: null });
    const after = await solonCardStatesForHistory(USER, [card]);
    expect(mockReceiptRead).toHaveBeenCalledTimes(2);
    expect(after.get('msg-b')).toEqual({ state: 'partial', items: ['saved', 'not_saved'] });
});

it('a failed read is never reused: the next send reads again', async () => {
    const card = { ref: 'msg-c', proposal: LOG, restored: true };
    mockReceiptRead.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    expect((await solonCardStatesForHistory(USER, [card])).get('msg-c')).toEqual({ state: 'unknown' });
    expect((await solonCardStatesForHistory(USER, [card])).get('msg-c')).toEqual({ state: 'unconfirmed' });
    expect(mockReceiptRead).toHaveBeenCalledTimes(2);
});

it('a plan the server refused before writing is "not confirmed", not "unknown"', async () => {
    const key = appliedProposalKey(USER, 'msg-d');
    await beginProposalWrite(key);
    // Without the refusal, a plan_day (no receipt) with a started write is honestly unknown...
    expect((await solonCardStatesForHistory(USER, [{ ref: 'msg-d', proposal: PLAN, restored: false }])).get('msg-d')).toEqual({ state: 'in_flight' });
    settleProposalWrite(key);
    expect((await solonCardStatesForHistory(USER, [{ ref: 'msg-d', proposal: PLAN, restored: false }])).get('msg-d')).toEqual({ state: 'unknown' });
    // ...and once the server said nothing was written, nothing is outstanding.
    clearProposalWrite(key);
    expect(proposalAttempt(key)).toBeNull();
    expect((await solonCardStatesForHistory(USER, [{ ref: 'msg-d', proposal: PLAN, restored: false }])).get('msg-d')).toEqual({ state: 'unconfirmed' });
});

it('clearing keeps rows an earlier try saved', async () => {
    const key = appliedProposalKey(USER, 'msg-e');
    await beginProposalWrite(key);
    settleProposalWrite(key, [1]);
    clearProposalWrite(key);
    expect(proposalAttempt(key)?.saved).toEqual([1]);
});

// Code review, 1 Nov (P2): a receipt read that started before this device's write finished is an older
// snapshot. Its "no rows" must never replace what the device learned since.
describe('a receipt read overtaken by a write on this device', () => {
    const ONE: ActionProposal = { kind: 'log_transaction', amount: 12, type: 'expense', category: 'Food', description: 'Lunch' } as unknown as ActionProposal;

    function heldRead() {
        let release!: (v: unknown) => void;
        let began!: () => void;
        const started = new Promise<void>((r) => { began = r; });
        mockReceiptRead.mockImplementationOnce(() => { began(); return new Promise((r) => { release = r; }); });
        return { started, release: (v: unknown) => release(v) };
    }

    it('a save that completes during the read stays confirmed when the older read finds nothing', async () => {
        const key = appliedProposalKey(USER, 'race-1');
        const read = heldRead();
        const history = solonCardStatesForHistory(USER, [{ ref: 'race-1', proposal: ONE, restored: true }], { timeoutMs: 60_000 });
        await read.started;
        await beginProposalWrite(key);
        settleProposalWrite(key, [0]);
        markProposalApplied(key);
        read.release({ data: [], error: null });
        expect((await history).get('race-1')).toEqual({ state: 'confirmed' });
        expect(isProposalApplied(key)).toBe(true);
    });

    it('a write that starts during the read is still in flight, not "nothing saved"', async () => {
        const key = appliedProposalKey(USER, 'race-2');
        const read = heldRead();
        const history = solonCardStatesForHistory(USER, [{ ref: 'race-2', proposal: ONE, restored: true }], { timeoutMs: 60_000 });
        await read.started;
        await beginProposalWrite(key);
        read.release({ data: [], error: null });
        expect((await history).get('race-2')).toEqual({ state: 'in_flight' });
    });

    it('a write whose response was lost during the read is unknown, and the stale read is not reused', async () => {
        const key = appliedProposalKey(USER, 'race-3');
        const read = heldRead();
        const card = { ref: 'race-3', proposal: ONE, restored: true };
        const history = solonCardStatesForHistory(USER, [card], { timeoutMs: 60_000 });
        await read.started;
        await beginProposalWrite(key);
        settleProposalWrite(key, []);
        read.release({ data: [], error: null });
        expect((await history).get('race-3')).toEqual({ state: 'unknown' });
        expect(proposalAttempt(key)).not.toBeNull();
        // The next send reads again, after the write: now the receipts can be believed.
        expect((await solonCardStatesForHistory(USER, [card])).get('race-3')).toEqual({ state: 'unconfirmed' });
        expect(mockReceiptRead).toHaveBeenCalledTimes(2);
    });

    it('rows an overtaken read did find still count', async () => {
        const key = appliedProposalKey(USER, 'race-4');
        const read = heldRead();
        const history = solonCardStatesForHistory(USER, [{ ref: 'race-4', proposal: LOG, restored: true }], { timeoutMs: 60_000 });
        await read.started;
        await beginProposalWrite(key);
        settleProposalWrite(key, []);
        read.release({ data: [{ external_id: 'local:race-4:0' }], error: null });
        expect((await history).get('race-4')).toEqual({ state: 'partial', items: ['saved', 'unknown'] });
    });

    it('a read with no write since is unchanged: no rows is still "not confirmed"', async () => {
        const read = heldRead();
        const history = solonCardStatesForHistory(USER, [{ ref: 'race-5', proposal: ONE, restored: true }], { timeoutMs: 60_000 });
        await read.started;
        read.release({ data: [], error: null });
        expect((await history).get('race-5')).toEqual({ state: 'unconfirmed' });
    });
});
