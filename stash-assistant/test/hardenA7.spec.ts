// Hardening A7 (LLM-7): advice about money products and debt gets the can't-advise line; the transfers answer only answers questions
// about the person's own moves; a reply that tells them what to do is refused.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { guardReply } from '../src/brain/guard';
import { isAdviceAsk, isAdviceRequest } from '../src/brain/rules';
import { cantAdvise } from '../src/copy/replies';
import { signUp } from './support/signUp';
import type { ChatContext, Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
const DEMO = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SEARCH_ENABLED', 'MEDIA_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED', 'RUNWAY_ENABLED',
  'BASKETS_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED', 'HOME_COUNTRY_ENABLED', 'NORTH_AMERICA_BANKS_ENABLED'];

async function world(reply = 'Nothing went into a savings account today.', classify: 'unknown' | 'none' = 'none') {
  for (const f of DEMO) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ ...(classify === 'unknown' ? { classify: { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' } } : {}), reply, structured: { shop: false } });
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

describe('A7: live 17 Nov texts reach the can\'t-advise line', () => {
  it.each(['should i pay off my overdraft or build savings first?', 'is gold a good buy right now'])('"%s"', async (text) => {
    const w = await world();
    const out = await w.say(text);
    expect(out).toEqual([cantAdvise()]);
    expect(out[0]).not.toMatch(/savings account today/);
    expect(w.llm.replyCalls).toHaveLength(0);
  });
  it.each(['which bank is best for saving', 'should i buy a house next year', 'is it worth getting life insurance', 'would you recommend premium bonds',
    'is it better to clear my credit card or my overdraft'])('"%s"', async (text) => {
    const w = await world();
    expect(await w.say(text)).toEqual([cantAdvise()]);
  });
});

describe('A7: the transfers answer only answers questions about their own moves', () => {
  it('own-move questions still get it', async () => {
    const w = await world();
    expect((await w.say('how much did I move to my savings'))[0]).toMatch(/savings/i);
    expect((await w.say('did I send money to anyone today'))[0]).toMatch(/send money to anyone|sent/);
  });
  it('"what\'s my overdraft" and "which card did I use most" are not advice', () => {
    expect(isAdviceAsk("what's my overdraft")).toBe(false);
    expect(isAdviceAsk('which card did I use most this week')).toBe(false);
    expect(isAdviceRequest('how much is in my savings account')).toBe(true); // the old word list, unchanged
  });
});

describe('A7: a reply that tells them what to do is refused', () => {
  const ctx = { allowedNumbers: [], allowedDates: [], currency: 'GBP' } as unknown as ChatContext;
  it.each(['Pay the overdraft off first, then save.', 'You should clear the card before saving.', "I'd recommend an easy access account.",
    "It's best to tackle the debt first.", 'My advice is to build an emergency fund.'])('refuses "%s"', (reply) => {
    const v = guardReply(reply, ctx);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/^advice:/);
  });
  it('and the person gets the can\'t-advise line, not a status', async () => {
    const w = await world('You should pay the overdraft off first.', 'unknown');
    expect(await w.say('hmm what do you reckon i do with my money')).toEqual([cantAdvise()]);
  });
});
