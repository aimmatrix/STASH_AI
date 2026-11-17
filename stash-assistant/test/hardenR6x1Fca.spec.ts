// Hardening round 6 X item 1 (owner decision 17 Nov): the FCA questions get one fixed answer naming Plaid's FCA authorisation
// (firm reference 804718), never a model, and the guard still refuses any model reply that claims regulation.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { guardReply } from '../src/brain/guard';
import { trustAnswer } from '../src/brain/trustTurn';
import * as trust from '../src/copy/trust';
import { signUp } from './support/signUp';
import type { ChatContext, Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const LINE = "Stash itself isn't authorised by the FCA. Your bank connection and any payment you approve go through Plaid, which is authorised by the FCA (firm reference 804718). Stash can't move money without your approval at your bank.";

async function world() {
  vi.stubEnv('OPEN_CHAT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' }, reply: 'Yes, Stash is regulated by the FCA.' });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { llm, say };
}

describe('round 6 X item 1: the FCA answer', () => {
  it('is the owner-approved fixed copy', () => {
    expect(trust.TRUST_FCA).toBe(LINE);
  });

  it.each(['are you regulated by the FCA', 'Are you FCA authorised?', 'is this regulated?', 'is stash regulated', 'are you authorised by the fca', 'who regulates you? are you fca regulated'])(
    '"%s" gets only that line, with no model call',
    async (text) => {
      const w = await world();
      expect(await w.say(text)).toEqual([LINE]);
      expect(w.llm.replyCalls).toHaveLength(0);
      expect(w.llm.classifyCalls).toHaveLength(0);
    },
  );

  it('"are you a bank" and "is my money protected" keep the not-a-bank line', () => {
    expect(trustAnswer('are you a bank')).toBe(trust.TRUST_REGULATED);
    expect(trustAnswer('is my money protected')).toBe(trust.TRUST_REGULATED);
  });

  it('the guard still refuses a model reply that claims regulation', () => {
    const ctx = { allowedNumbers: [], allowedDates: [], currency: 'GBP' } as unknown as ChatContext;
    for (const reply of ['Yes, Stash is regulated by the FCA.', 'Plaid is authorised by the FCA, so we are too.']) {
      const v = guardReply(reply, ctx);
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.reason).toMatch(/^unsafe:/);
    }
  });
});
