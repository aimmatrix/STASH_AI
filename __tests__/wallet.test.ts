/**
 * __tests__/wallet.test.ts
 *
 * Unit tests for the critical wallet transfer logic.
 * Both moveMoneyToPot and withdrawFromPot use an atomic Supabase RPC
 * (transfer_to_pot / withdraw_from_pot) — the wallet deduction and pot
 * update happen in a single DB transaction, so there is no two-step
 * rollback risk at the JS layer. Tests verify the observable contract:
 * success path returns correct balances; error paths return { success: false }
 * and never reach the audit-log insert.
 */

import { DeviceEventEmitter } from 'react-native';

import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { moveMoneyToPot, withdrawFromPot } from '../lib/wallet';

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    auth: { getUser: jest.fn() },
  },
}));

// wallet.ts's audit-log fallback enqueues via lib/offlineQueue on repeated
// insert failure — mock just the one export it uses so we don't have to
// pull in AsyncStorage/NetInfo for this test file.
jest.mock('../lib/offlineQueue', () => ({
  enqueue: jest.fn().mockResolvedValue(undefined),
}));

// Import the mocked module so we can configure it per-test
const { supabase } = require('../lib/supabase') as {
  supabase: {
    from: jest.MockedFunction<any>;
    rpc: jest.MockedFunction<any>;
    auth: { getUser: jest.MockedFunction<any> };
  };
};

const { enqueue } = require('../lib/offlineQueue') as {
  enqueue: jest.MockedFunction<any>;
};

/** Listens for the home dashboard's refetch signal for the life of one test. */
function listenForDashboardInvalidate() {
  const invalidated = jest.fn();
  const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
  return { invalidated, stop: () => sub.remove() };
}

/** Configures supabase.from() to return a chainable that resolves insert(). */
function mockFromInsert(error: any = null) {
  supabase.from.mockReturnValue({
    insert: jest.fn().mockResolvedValue({ error }),
  });
}

// ---------------------------------------------------------------------------
// moveMoneyToPot
// ---------------------------------------------------------------------------

describe('moveMoneyToPot', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFromInsert(); // audit-log insert succeeds by default
  });

  it('returns error when amount is 0', async () => {
    const result = await moveMoneyToPot('user-1', 0, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/greater than zero/i);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('returns error when amount is negative', async () => {
    const result = await moveMoneyToPot('user-1', -50, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/greater than zero/i);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('returns error when wallet balance is insufficient', async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: 'Insufficient funds: wallet balance too low' },
    });

    const result = await moveMoneyToPot('user-1', 500, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toBe('Insufficient funds in wallet');
  });

  it('returns error when pot is not found', async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: 'Pot not found' },
    });

    const result = await moveMoneyToPot('user-1', 50, 'nonexistent-pot');

    expect(result.success).toBe(false);
    expect(result.error).toBe('Pot not found');
  });

  it('successfully transfers funds when balance is sufficient', async () => {
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 50, new_pot_amount: 150 },
      error: null,
    });

    const result = await moveMoneyToPot('user-1', 100, 'pot-1', 'Savings');

    expect(result.success).toBe(true);
    expect(supabase.rpc).toHaveBeenCalledWith('transfer_to_pot', {
      p_user_id: 'user-1',
      p_pot_id: 'pot-1',
      p_amount: 100,
    });
  });

  it('returns correct newWalletBalance and newPotAmount on success', async () => {
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 75.50, new_pot_amount: 224.50 },
      error: null,
    });

    const result = await moveMoneyToPot('user-1', 100, 'pot-1');

    expect(result.success).toBe(true);
    expect(result.newWalletBalance).toBe(75.50);
    expect(result.newPotAmount).toBe(224.50);
  });

  it('returns error with no partial state when RPC transfer fails (rollback behaviour)', async () => {
    // Simulates any mid-transaction failure in the DB.
    // Because the RPC is atomic, the wallet deduction is automatically
    // rolled back — no separate rollback step is needed at the JS layer.
    // Observable guarantee: the function returns an error AND the
    // audit-log insert (supabase.from) is never called.
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: 'unexpected database error' },
    });

    const result = await moveMoneyToPot('user-1', 50, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Transfer failed');
    // No audit log on transfer failure. (The wallet-currency lookup that
    // precedes the transfer may read profiles; it writes nothing.)
    expect(supabase.from).not.toHaveBeenCalledWith('transactions');
  });

  it('still succeeds even if the audit-log transaction insert fails', async () => {
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 50, new_pot_amount: 100 },
      error: null,
    });
    // Insert fails, but that's a non-fatal warning
    mockFromInsert({ message: 'DB write error' });

    const result = await moveMoneyToPot('user-1', 50, 'pot-1');

    expect(result.success).toBe(true);
    expect(result.newWalletBalance).toBe(50);
    expect(result.newPotAmount).toBe(100);
  });

  it('retries the audit-log insert once, then enqueues for offline replay if it still fails', async () => {
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 50, new_pot_amount: 100 },
      error: null,
    });
    const insert = jest.fn().mockResolvedValue({ error: { message: 'DB write error' } });
    supabase.from.mockReturnValue({ insert });

    const result = await moveMoneyToPot('user-1', 50, 'pot-1', 'Savings');

    // Money already moved via RPC — result must stay success regardless.
    expect(result.success).toBe(true);
    // Tried twice (original + one retry) before giving up.
    expect(insert).toHaveBeenCalledTimes(2);
    // Handed to the offline queue for replay, marked so it won't double-adjust the wallet.
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0][0]).toMatchObject({
      user_id: 'user-1',
      amount: -50,
      category: 'Manual Stash',
      type: 'transfer',
      skipWalletAdjust: true,
    });
  });

  it('does not enqueue when the audit-log insert succeeds on the retry', async () => {
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 50, new_pot_amount: 100 },
      error: null,
    });
    const insert = jest.fn()
      .mockResolvedValueOnce({ error: { message: 'transient error' } })
      .mockResolvedValueOnce({ error: null });
    supabase.from.mockReturnValue({ insert });

    const result = await moveMoneyToPot('user-1', 50, 'pot-1');

    expect(result.success).toBe(true);
    expect(insert).toHaveBeenCalledTimes(2);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('tells the home dashboard to refetch after a successful stash, and not after a failed one', async () => {
    const { invalidated, stop } = listenForDashboardInvalidate();
    try {
      supabase.rpc.mockResolvedValueOnce({
        data: null,
        error: { message: 'Insufficient funds: wallet balance too low' },
      });
      expect((await moveMoneyToPot('user-1', 500, 'pot-1')).success).toBe(false);
      expect(invalidated).not.toHaveBeenCalled();

      supabase.rpc.mockResolvedValueOnce({
        data: { new_wallet_balance: 50, new_pot_amount: 150 },
        error: null,
      });
      expect((await moveMoneyToPot('user-1', 100, 'pot-1')).success).toBe(true);
      expect(invalidated).toHaveBeenCalledTimes(1);
      expect(invalidated).toHaveBeenCalledWith({ reason: 'pot-stash' });
    } finally {
      stop();
    }
  });
});

// ---------------------------------------------------------------------------
// withdrawFromPot
// ---------------------------------------------------------------------------

describe('withdrawFromPot', () => {
  // withdrawFromPot now runs a lock guard BEFORE the RPC:
  //   supabase.from('pots').select('lock_until').eq().eq().maybeSingle()
  // and inserts the audit log on success via from('transactions').insert().
  // This mock routes by table name so both paths resolve.
  function setupWithdrawMocks({ lockUntil = null as string | null, insertError = null as any } = {}) {
    supabase.from.mockImplementation((table: string) => {
      if (table === 'pots') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: { lock_until: lockUntil }, error: null }),
              }),
            }),
          }),
        } as any;
      }
      // 'transactions' audit-log insert
      return { insert: jest.fn().mockResolvedValue({ error: insertError }) } as any;
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    setupWithdrawMocks(); // unlocked pot + audit insert succeeds by default
  });

  it('returns error when amount is 0', async () => {
    const result = await withdrawFromPot('user-1', 0, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/greater than zero/i);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('returns error when amount is negative', async () => {
    const result = await withdrawFromPot('user-1', -10, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/greater than zero/i);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('returns error when pot is empty', async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: 'Pot is empty' },
    });

    const result = await withdrawFromPot('user-1', 50, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toBe('Pot is empty');
  });

  it('successfully withdraws when pot has sufficient funds', async () => {
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 150, new_pot_amount: 50, actual_amount: 100 },
      error: null,
    });

    const result = await withdrawFromPot('user-1', 100, 'pot-1', 'Savings');

    expect(result.success).toBe(true);
    expect(result.newWalletBalance).toBe(150);
    expect(result.newPotAmount).toBe(50);
    expect(supabase.rpc).toHaveBeenCalledWith('withdraw_from_pot', {
      p_user_id: 'user-1',
      p_pot_id: 'pot-1',
      p_amount: 100,
      p_force: false,
    });
  });

  it('falls back to the legacy 3-arg RPC when the server lacks p_force', async () => {
    // Pre-migration prod rejects the named p_force param with a schema-cache
    // resolution error; the client must retry the legacy signature.
    supabase.rpc
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.withdraw_from_pot(p_amount, p_force, p_pot_id, p_user_id) in the schema cache' },
      })
      .mockResolvedValueOnce({
        data: { new_wallet_balance: 150, new_pot_amount: 50, actual_amount: 100 },
        error: null,
      });

    const result = await withdrawFromPot('user-1', 100, 'pot-1', 'Savings');

    expect(result.success).toBe(true);
    expect(supabase.rpc).toHaveBeenNthCalledWith(2, 'withdraw_from_pot', {
      p_user_id: 'user-1',
      p_pot_id: 'pot-1',
      p_amount: 100,
    });
  });

  it('returns locked (no withdrawal) when the server rejects with pot_locked', async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'pot_locked' },
    });

    const result = await withdrawFromPot('user-1', 100, 'pot-1', 'Savings');

    expect(result.success).toBe(false);
    expect(result.locked).toBe(true);
  });

  it('clamps withdrawal to available pot amount — never over-withdraws', async () => {
    // The RPC clamps: pot only had £30, user requested £100.
    // actual_amount reflects the real amount moved.
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 130, new_pot_amount: 0, actual_amount: 30 },
      error: null,
    });

    const result = await withdrawFromPot('user-1', 100, 'pot-1');

    expect(result.success).toBe(true);
    expect(result.newPotAmount).toBe(0);        // pot fully drained
    expect(result.newWalletBalance).toBe(130);  // only the clamped £30 was returned
  });

  it('retries the audit-log insert once, then enqueues for offline replay if it still fails', async () => {
    setupWithdrawMocks({ insertError: { message: 'DB write error' } });
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 150, new_pot_amount: 50, actual_amount: 100 },
      error: null,
    });

    const result = await withdrawFromPot('user-1', 100, 'pot-1', 'Savings');

    expect(result.success).toBe(true);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0][0]).toMatchObject({
      user_id: 'user-1',
      amount: 100,
      category: 'Manual Stash',
      type: 'transfer',
      skipWalletAdjust: true,
    });
  });

  it('returns error with no partial state when RPC withdrawal fails (rollback behaviour)', async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: 'connection timeout' },
    });

    const result = await withdrawFromPot('user-1', 50, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Withdrawal failed');
    // The lock guard reads from('pots'), but NO audit-log insert on failure.
    expect(supabase.from).not.toHaveBeenCalledWith('transactions');
  });

  it('blocks withdrawal when the pot is locked and force is not set', async () => {
    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    setupWithdrawMocks({ lockUntil: future });

    const result = await withdrawFromPot('user-1', 50, 'pot-1');

    expect(result.success).toBe(false);
    expect(result.locked).toBe(true);
    expect(result.lockUntil).toBe(future);
    expect(supabase.rpc).not.toHaveBeenCalled(); // never reaches the RPC while locked
  });

  it('allows withdrawal from a locked pot when force is set', async () => {
    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    setupWithdrawMocks({ lockUntil: future });
    supabase.rpc.mockResolvedValue({
      data: { new_wallet_balance: 150, new_pot_amount: 50, actual_amount: 100 },
      error: null,
    });

    const result = await withdrawFromPot('user-1', 100, 'pot-1', 'Savings', { force: true });

    expect(result.success).toBe(true);
    expect(supabase.rpc).toHaveBeenCalled();
  });

  it('tells the home dashboard to refetch after a successful withdrawal, and not after a failed one', async () => {
    const { invalidated, stop } = listenForDashboardInvalidate();
    try {
      supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Pot is empty' } });
      expect((await withdrawFromPot('user-1', 50, 'pot-1')).success).toBe(false);
      expect(invalidated).not.toHaveBeenCalled();

      supabase.rpc.mockResolvedValueOnce({
        data: { new_wallet_balance: 150, new_pot_amount: 50, actual_amount: 100 },
        error: null,
      });
      expect((await withdrawFromPot('user-1', 100, 'pot-1')).success).toBe(true);
      expect(invalidated).toHaveBeenCalledTimes(1);
      expect(invalidated).toHaveBeenCalledWith({ reason: 'pot-withdraw' });
    } finally {
      stop();
    }
  });
});
