/**
 * createIouBill shapes the three IOU cases onto splitbill-create:
 *   they owe me            → owed_to_me, friend as the (linked) debtor row
 *   I owe an off-app name  → i_owe_them, caller is the is_self debtor
 *   I owe a FRIEND         → mirrored: iouCreditorUserId set, owed_to_me,
 *                            caller is the sole is_self row, creditor-side title
 */
const mockInvoke = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));
jest.mock('expo-linking', () => ({}));
jest.mock('expo-web-browser', () => ({}));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('../lib/chatAttachments', () => ({ pickChatImage: jest.fn() }));

import { createIouBill } from '../lib/splitBill';

beforeEach(() => {
    mockInvoke.mockReset();
    mockInvoke.mockResolvedValue({ data: { billId: 'b1', inviteCode: 'ABC123' }, error: null });
});

function lastBody() {
    const [fn, opts] = mockInvoke.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(fn).toBe('splitbill-create');
    return opts.body;
}

test('they owe me → linked debtor row, no mirror', async () => {
    await createIouBill({ friendName: 'Dan', friendUserId: 'u-dan', amount: 20, currency: 'GBP', direction: 'owed_to_me' });
    const b = lastBody();
    expect(b.direction).toBe('owed_to_me');
    expect(b.iouCreditorUserId).toBeUndefined();
    expect(b.participants).toEqual([{ contactName: 'Dan', amountOwed: 20, isSelf: false, userId: 'u-dan' }]);
    expect(b.title).toBe('IOU · Dan');
});

test('I owe an off-app name → i_owe_them with the payee name', async () => {
    await createIouBill({ friendName: 'Dan', friendUserId: null, amount: 20, currency: 'GBP', direction: 'i_owe_them' });
    const b = lastBody();
    expect(b.direction).toBe('i_owe_them');
    expect(b.payeeContactName).toBe('Dan');
    expect(b.iouCreditorUserId).toBeUndefined();
    expect(b.participants).toEqual([{ contactName: 'You', amountOwed: 20, isSelf: true }]);
});

test('I owe a friend → mirrored into the creditor account', async () => {
    await createIouBill({ friendName: 'Dan', friendUserId: 'u-dan', amount: 20, currency: 'GBP', direction: 'i_owe_them', note: 'Taxi' });
    const b = lastBody();
    expect(b.iouCreditorUserId).toBe('u-dan');
    expect(b.direction).toBe('owed_to_me');
    expect(b.payeeContactName).toBeUndefined();
    expect(b.participants).toEqual([{ contactName: 'You', amountOwed: 20, isSelf: true }]);
    // Creditor-side title: the row already names the debtor.
    expect(b.title).toBe('Taxi');
});

test('I owe a friend, no note → bare "IOU" title', async () => {
    await createIouBill({ friendName: 'Dan', friendUserId: 'u-dan', amount: 5, currency: 'GBP', direction: 'i_owe_them' });
    expect(lastBody().title).toBe('IOU');
});

test('mirror body carries nothing the server would reject', async () => {
    await createIouBill({ friendName: 'Dan', friendUserId: 'u-dan', amount: 20, currency: 'GBP', direction: 'i_owe_them', title: 'Concert' });
    const b = lastBody();
    expect(b.title).toBe('Concert');
    expect(b.payeeBankAccountId).toBeNull();
    expect(b.lineItems).toBeUndefined();
    expect(b.claims).toBeUndefined();
    expect(b.claimMode).toBeUndefined();
});
