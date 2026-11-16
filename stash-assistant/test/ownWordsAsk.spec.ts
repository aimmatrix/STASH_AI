// Owner decision 16 Nov 2026 (question 6): a transfer whose words say "own account" is ASKED about by default; a person can make it
// automatic ("stop asking about own account transfers") and undo that ("ask me about own account transfers").
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { ownWordsAuto, ownWordsTurn, OWN_WORDS_AUTO_KEY } from '../src/brain/ownWordsTurn';
import { resolveMoves } from '../src/engine/moves';
import { signUp } from './support/signUp';
import type { Deps, Txn } from '../src/types';

const monzo: Txn = { id: 'tl_m', date: '2026-11-16', amount: -4000, description: 'MONZO TOPUP OWN ACCOUNT', type: 'faster_payment' };

describe('own-account wording', () => {
  it('is asked about (counted meanwhile) by default, and own once the person opts in', () => {
    expect(resolveMoves([monzo], '2026-11-16', [])[0]).toMatchObject({ type: 'faster_payment', unsure: true });
    expect(resolveMoves([monzo], '2026-11-16', [{ key: OWN_WORDS_AUTO_KEY, meaning: 'own_account', direction: 'out' }])[0].type).toBe('transfer_own');
  });
  it('a person or a shop before the words is never own, even opted in', () => {
    const rules = [{ key: OWN_WORDS_AUTO_KEY, meaning: 'own_account' as const, direction: 'out' as const }];
    expect(resolveMoves([{ ...monzo, description: 'J SMITH OWN ACCOUNT' }], '2026-11-16', rules)[0].type).not.toBe('transfer_own');
  });
  it('the commands turn it on and off (whole message only)', () => {
    const state = { rules: [] } as never as { rules: { key: string }[] };
    expect(ownWordsTurn(state as never, 'stop asking about own account transfers')).toMatch(/^Done/);
    expect(ownWordsAuto(state.rules as never)).toBe(true);
    expect(ownWordsTurn(state as never, 'make own account transfers automatic')).toMatch(/^Done/);
    expect(state.rules.filter((r) => r.key === OWN_WORDS_AUTO_KEY)).toHaveLength(1);
    expect(ownWordsTurn(state as never, 'ask me about own account transfers')).toMatch(/I'll ask/);
    expect(ownWordsAuto(state.rules as never)).toBe(false);
    expect(ownWordsTurn(state as never, 'how much did I move to my own accounts')).toBeNull();
  });
  it('through the router', async () => {
    const store = createStore();
    const clock = createClock('2026-11-16T12:00:00Z');
    const deps: Deps = { store, clock, llm: new FakeLlm({}), send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const out = await handleInbound(deps, { userId, text: 'Stop asking about own account transfers', channel: 'simulator' });
    expect(out[0].text).toMatch(/^Done\. A transfer your bank marks as going to your own account/);
    expect(ownWordsAuto(store.require(userId).rules)).toBe(true);
  });
});
