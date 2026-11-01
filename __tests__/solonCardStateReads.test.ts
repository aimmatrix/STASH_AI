// Code review of the card-state fix (29 Oct): the history read must not re-read every card's receipts
// on every send, a write the server refused leaves nothing outstanding, and a refused write is not
// reported as "unknown" for ever.
import {
    __resetAppliedProposalsForTests,
    appliedProposalKey,
    beginProposalWrite,
    clearProposalWrite,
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
