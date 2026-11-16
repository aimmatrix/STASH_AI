// Run 10 (found by the Part B builder): a split's candidate payments are read the way the ENGINE reads them, not by the type the bank
// adapter saved. A move the engine reads as the person's own (savings words "TO SAVINGS POT", an own pair, a card payoff waiting for its
// card's credit, a remembered "my own account" answer) is never offered as a split's spend ("Is this the £60 To Savings Pot payment…?").
// Always on (a bug fix). TrueLayer and Plaid ids alike. A payment the engine still reads as spending (a person, a shop) stays a candidate.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { linkFor, splitTurn, type SplitTurnCtx } from '../src/brain/splitTurn';
import { refresh } from '../src/brain/context';
import { resolveMoves, transferKey } from '../src/engine/moves';
import { newUserState } from '../src/store/store';
import type { Txn, UserState } from '../src/types';

const TODAY = '2026-11-16';
const NOW = new Date('2026-11-16T12:00:00Z');
afterEach(() => vi.unstubAllEnvs());

function person(txns: Partial<Txn>[], rules: UserState['rules'] = []): UserState {
  const state = newUserState({ userId: 'u', name: 'Sam', tz: 'Europe/London', country: 'GB', currency: 'GBP' } as never, []);
  state.txns = txns.map((t) => ({ date: TODAY, account: 'cur', ...t })) as Txn[];
  state.rules = rules;
  return state;
}
const engineType = (state: UserState, id: string) => resolveMoves(state.txns, TODAY, state.rules).find((t) => t.id === id)!.type;
const link = (state: UserState) => linkFor(state, 6000, 'dinner', { now: NOW, today: TODAY });

describe('linkFor skips a payment the engine reads as the person\'s own (saved as a plain transfer)', () => {
  for (const prefix of ['tl_', 'plaid_']) {
    it(`${prefix}: savings words ("TO SAVINGS POT") are never the split's £60`, () => {
      const s = person([{ id: `${prefix}pot`, amount: -6000, description: 'TO SAVINGS POT', type: 'faster_payment' }]);
      expect(s.txns[0].type).toBe('faster_payment');
      expect(engineType(s, `${prefix}pot`)).toBe('transfer_own');
      expect(link(s)).toEqual({ logOnYes: true });
    });

    it(`${prefix}: a remembered "my own account" answer is honoured`, () => {
      const t = { id: `${prefix}hfx`, amount: -6000, description: 'TO HALIFAX 12345678', type: 'faster_payment' as const };
      const asked = person([t]);
      // Without the answer the engine asks about it (and counts it meanwhile): it is still a candidate, asked about.
      expect(engineType(asked, t.id)).toBe('faster_payment');
      expect(link(asked)).toMatchObject({ askTxnId: t.id });
      const answered = person([t], [{ key: transferKey(t), meaning: 'own_account', direction: 'out' }]);
      expect(engineType(answered, t.id)).toBe('transfer_own');
      expect(link(answered)).toEqual({ logOnYes: true });
    });
  }

  it('an own pair between two linked accounts (out of one, into the other) is not a candidate', () => {
    const s = person([
      { id: 'tl_out', amount: -6000, description: 'TRANSFER TO 20-00-00 12345678', type: 'faster_payment', account: 'cur' },
      { id: 'tl_in', amount: 6000, description: 'TRANSFER FROM 30-00-00 87654321', type: 'faster_payment', account: 'two' },
    ]);
    expect(engineType(s, 'tl_out')).toBe('transfer_own');
    expect(link(s)).toEqual({ logOnYes: true });
  });

  it('a card payoff waiting for its linked card\'s credit is not a candidate', () => {
    const s = person([
      { id: 'tl_amex', amount: -6000, description: 'AMEX PAYMENT', type: 'faster_payment', account: 'cur' },
      { id: 'tl_buy', amount: -1200, description: 'TESCO STORES', type: 'card', account: 'amexcard', onCard: true, cardName: 'American Express', date: '2026-11-10' },
    ]);
    expect(engineType(s, 'tl_amex')).toBe('transfer_own');
    expect(link(s)).toEqual({ logOnYes: true });
  });

  it('a payment to a person stays a candidate (asked about), as before', () => {
    const s = person([{ id: 'plaid_jamie', amount: -6000, description: 'FASTER PAYMENT TO JAMIE SMITH', type: 'faster_payment' }]);
    expect(engineType(s, 'plaid_jamie')).toBe('faster_payment');
    expect(link(s)).toMatchObject({ askTxnId: 'plaid_jamie' });
  });
});

describe('through splitTurn: "split £60 dinner with Jay" with a £60 move to savings today', () => {
  it('reads back a new spend, never "Is this the £60 To Savings Pot payment…?"', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const s = person([{ id: 'tl_pot', amount: -6000, description: 'TO SAVINGS POT', type: 'faster_payment' }]);
    s.profile.joinedAt = '2026-11-01T09:00:00Z';
    const said: string[] = [];
    const c: SplitTurnCtx = { deps: {} as never, userId: 'u', snap: refresh(s, NOW), now: NOW, say: async (_k, t) => { said.push(t); }, remember: () => {} };
    expect(await splitTurn(s, 'split £60 dinner with Jay', c)).toBe(true);
    expect(said).toEqual(['Split £60 for dinner: £30 each for you and Jay. Shall I save it?']);
    expect(s.flow).toMatchObject({ type: 'split', draft: { logOnYes: true } });
  });

  it('"Jay owes me 30 for the savings pot" never links to the move to savings (byLabel)', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const s = person([{ id: 'tl_pot', amount: -6000, description: 'TO SAVINGS POT', type: 'faster_payment' }]);
    s.profile.joinedAt = '2026-11-01T09:00:00Z';
    const said: string[] = [];
    const c: SplitTurnCtx = { deps: {} as never, userId: 'u', snap: refresh(s, NOW), now: NOW, say: async (_k, t) => { said.push(t); }, remember: () => {} };
    expect(await splitTurn(s, 'Jay owes me 30 for the savings pot', c)).toBe(true);
    expect(s.flow?.type === 'split' && s.flow.draft.spendTxnId).toBeFalsy();
  });
});
