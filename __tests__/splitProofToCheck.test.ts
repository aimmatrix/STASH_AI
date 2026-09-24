/* eslint-disable import/first */
/**
 * __tests__/splitProofToCheck.test.ts
 *
 * "Amira says they paid — tap to check": the nudge on the dashboard card and
 * the bills list that stands in for a push the organiser's phone never showed.
 * A false negative leaves a payment nobody looks at; a false positive nags
 * about something that isn't waiting on them. Plus the figure the Confirm
 * button names (claimAmountBill), which must match what splitbill-mark-paid
 * applies.
 *
 * Coverage:
 *  1. no userId → nothing
 *  2. a submitted, unpaid claim on my open bill is listed with its name
 *  3. someone else's bill is never mine to check
 *  4. closed bills, paid rows, and non-submitted proof states drop out
 *  5. my own row and the organiser's is_self row are skipped
 *  6. several claims across bills are all listed
 *  7. a self-claim bill waits for finalize (Confirm is hidden until then)
 *  8. claimAmountBill: a declared part payment wins, capped at what is left
 *  9. claimAmountBill: otherwise everything still outstanding, never negative
 * 10. visibleProofPath: a cash claim never shows a left-over screenshot
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: jest.fn(), getUser: jest.fn() },
        from: jest.fn(),
        channel: jest.fn(),
        removeChannel: jest.fn(),
        functions: { invoke: jest.fn() },
    },
}));
// lib/splitBill pulls in native modules at import; none of them run here.
jest.mock('expo-linking', () => ({}));
jest.mock('expo-web-browser', () => ({}));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('../lib/chatAttachments', () => ({ pickChatImage: jest.fn() }));

import { claimAmountBill, visibleProofPath, type SplitBillParticipant } from '../lib/splitBill';
import { listProofsToCheck, type DebtBill } from '../hooks/useSplitBills';

const ME = 'me-1';
const AMIRA = 'amira-1';
const ZED = 'zed-1';

function bill(over: Partial<DebtBill> & { id: string }): DebtBill {
    return {
        creator_id: ME,
        title: 'Dinner',
        currency: 'GBP',
        status: 'open',
        direction: 'owed_to_me',
        payee_contact_name: null,
        ...over,
    } as DebtBill;
}

function part(billId: string, over: Partial<SplitBillParticipant>): SplitBillParticipant {
    return {
        id: `${billId}-${over.user_id ?? over.contact_name ?? 'p'}`,
        split_bill_id: billId,
        user_id: null,
        contact_name: 'Someone',
        amount_owed: 0,
        amount_paid: 0,
        pending_amount: null,
        status: 'accepted',
        proof_status: 'none',
        is_self: false,
        ...over,
    } as unknown as SplitBillParticipant;
}

describe('listProofsToCheck', () => {
    it('returns nothing without a signed-in user', () => {
        const b = bill({ id: 'b1' });
        const parts = { b1: [part('b1', { user_id: AMIRA, proof_status: 'submitted' })] };
        expect(listProofsToCheck([b], parts, undefined)).toEqual([]);
    });

    it('lists a submitted, unpaid claim on my open bill with the name I gave them', () => {
        const b = bill({ id: 'b1' });
        const amira = part('b1', { user_id: AMIRA, contact_name: 'Amira', proof_status: 'submitted' });
        expect(listProofsToCheck([b], { b1: [amira] }, ME)).toEqual([
            { billId: 'b1', participantId: amira.id, name: 'Amira' },
        ]);
    });

    it('never lists a claim on a bill someone else organised', () => {
        const b = bill({ id: 'b1', creator_id: ZED });
        const parts = { b1: [part('b1', { user_id: AMIRA, proof_status: 'submitted' })] };
        expect(listProofsToCheck([b], parts, ME)).toEqual([]);
    });

    it('drops closed bills, settled rows, and anything not waiting on a decision', () => {
        const closed = bill({ id: 'closed', status: 'completed' });
        const open = bill({ id: 'open' });
        const parts = {
            closed: [part('closed', { user_id: AMIRA, proof_status: 'submitted' })],
            open: [
                part('open', { user_id: AMIRA, proof_status: 'submitted', status: 'paid' }),
                part('open', { user_id: ZED, proof_status: 'rejected' }),
                part('open', { contact_name: 'Offline', proof_status: 'none' }),
                part('open', { contact_name: 'Verified', proof_status: 'verified', status: 'paid' }),
            ],
        };
        expect(listProofsToCheck([closed, open], parts, ME)).toEqual([]);
    });

    it("skips the organiser's own row", () => {
        const b = bill({ id: 'b1' });
        const parts = {
            b1: [
                part('b1', { user_id: ME, is_self: true, proof_status: 'submitted' }),
                part('b1', { contact_name: 'Me again', is_self: true, proof_status: 'submitted' }),
            ],
        };
        expect(listProofsToCheck([b], parts, ME)).toEqual([]);
    });

    it('waits for a self-claim bill to be finalized, like every Confirm does', () => {
        const parts = { b1: [part('b1', { user_id: AMIRA, contact_name: 'Amira', proof_status: 'submitted' })] };
        const draft = { ...bill({ id: 'b1' }), claim_mode: 'self', finalized_at: null };
        const done = { ...draft, finalized_at: '2026-09-24T10:00:00.000Z' };
        expect(listProofsToCheck([draft], parts, ME)).toEqual([]);
        expect(listProofsToCheck([done], parts, ME).map((p) => p.name)).toEqual(['Amira']);
    });

    it('lists every waiting claim across bills', () => {
        const b1 = bill({ id: 'b1' });
        const b2 = bill({ id: 'b2' });
        const parts = {
            b1: [part('b1', { user_id: AMIRA, contact_name: 'Amira', proof_status: 'submitted' })],
            b2: [part('b2', { user_id: ZED, contact_name: 'Zed', proof_status: 'submitted' })],
        };
        expect(listProofsToCheck([b1, b2], parts, ME).map((p) => p.name)).toEqual(['Amira', 'Zed']);
    });
});

describe('claimAmountBill', () => {
    it('names the declared part payment when there is one', () => {
        expect(claimAmountBill({ pending_amount: 20, amount_owed: 62.75, amount_paid: 0 })).toBe(20);
    });

    it('never names more than is left, if the share was cut after the claim', () => {
        expect(claimAmountBill({ pending_amount: 20, amount_owed: 15, amount_paid: 0 })).toBe(15);
    });

    it('otherwise names everything still outstanding, never below zero', () => {
        expect(claimAmountBill({ pending_amount: null, amount_owed: 62.75, amount_paid: 12.75 })).toBe(50);
        expect(claimAmountBill({ pending_amount: 0, amount_owed: 10, amount_paid: 15 })).toBe(0);
    });
});

describe('visibleProofPath', () => {
    it('shows the screenshot that came with a claim', () => {
        expect(visibleProofPath({ proof_url: 'b/p/1.png', settle_rail: 'monzo' })).toBe('b/p/1.png');
        expect(visibleProofPath({ proof_url: 'b/p/1.png', settle_rail: null })).toBe('b/p/1.png');
    });

    it('hides a left-over screenshot behind a cash claim, and nothing is nothing', () => {
        expect(visibleProofPath({ proof_url: 'b/p/old.png', settle_rail: 'cash' })).toBeNull();
        expect(visibleProofPath({ proof_url: null, settle_rail: 'bank' })).toBeNull();
    });
});
