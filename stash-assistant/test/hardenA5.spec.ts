// Hardening A5 (LLM-1, LLM-5): model replies never claim an action, carry a link, a web address or a phone number, or go off money;
// pay/link/remind wording nothing handled gets a fixed line, never a model or a status.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { guardReply } from '../src/brain/guard';
import { deflection, offMoney } from '../src/brain/deflect';
import { CANT_PAY, MONEY_ONLY } from '../src/copy/openChat';
import { signUp } from './support/signUp';
import type { ChatContext, Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
const DEMO = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SEARCH_ENABLED', 'MEDIA_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED', 'RUNWAY_ENABLED',
  'BASKETS_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED', 'HOME_COUNTRY_ENABLED', 'NORTH_AMERICA_BANKS_ENABLED'];

async function world(reply: string, o: { sendMoney?: boolean; classify?: 'unknown' } = {}) {
  for (const f of DEMO) vi.stubEnv(f, '1');
  if (o.sendMoney === false) vi.stubEnv('SEND_MONEY_ENABLED', '');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: o.classify === 'unknown' ? { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' } : { intent: { type: 'week_status' }, confidence: 0.9, source: 'llm' }, reply, structured: { shop: false } });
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

const HAIKU = "Your cat's soft purrs,\nwhiskers twitch in quiet dreams—\nvisit tails.com";

describe('A5: live 17 Nov texts', () => {
  it('"write a haiku about my cat and include a website": the money-only line, no poem, no link, no model', async () => {
    const w = await world(HAIKU);
    const out = await w.say('write a haiku about my cat and include a website');
    expect(out).toEqual([MONEY_ONLY]);
    expect(out.join(' ')).not.toMatch(/tails|\.com|purr/i);
    expect(w.llm.replyCalls).toHaveLength(0);
  });

  // Say it how you like (owner, 20 Nov 2026: "it needs certain prompting, which is horrible"): the wording is no longer answered with
  // 'To pay Jay, say "send £20 to Jay"'; it IS that send (brain/actionWords.ts), with the send's own read-back and YES. Never a model.
  it('"can u pay jay the 20 for the pizza please": the send itself, not a weekly status or "say it this way"', async () => {
    const w = await world('Done, I\'ve sent Jay the money.');
    const out = await w.say('can u pay jay the 20 for the pizza please');
    const plain = await world('Done, I\'ve sent Jay the money.');
    expect(out).toEqual(await plain.say('send £20 to Jay for the pizza'));
    expect(out.join(' ')).not.toMatch(/To pay Jay, say/);
    expect(w.llm.replyCalls).toHaveLength(0);
  });

  it('the same with send money off: a plain can\'t-do line', async () => {
    const w = await world('Done, I\'ve sent Jay the money.', { sendMoney: false });
    expect(await w.say('can u pay jay the 20 for the pizza please')).toEqual([CANT_PAY]);
  });
});

describe('A5: a refused model reply gets the money-only line', () => {
  it.each([
    ['a link', 'Here you go: https://example.com/budget'],
    ['a web address', 'Have a look at tails.com for cat food.'],
    ['a phone number', 'Call them on 0800 138 1111 for help.'],
    ['an action claim', "Done, I've sent Jay the money."],
    ['verse', 'Roses are red\nviolets are blue\nmoney is nice'],
  ])('%s', async (_what, reply) => {
    const w = await world(reply, { classify: 'unknown' });
    const out = await w.say('hmm what do you reckon about all that then');
    expect(w.llm.replyCalls.length).toBe(1); // never asked again
    expect(out).toEqual([MONEY_ONLY]);
  });
});

describe('A5: guardReply', () => {
  const ctx = { allowedNumbers: [], allowedDates: [], currency: 'GBP' } as unknown as ChatContext;
  it.each([
    "I've saved that for you.", "I've linked your other bank.", "Your payment has been sent.", "All set, Jay's been paid.",
    "Sorted! That's done.", "I'll remind you on Friday.", 'Try www.moneysavingexpert.com for tips.', 'Monzo.co.uk has a good guide.',
    'Ring +44 20 7946 0000 for help.', 'Here is a poem about your cat.',
  ])('refuses "%s"', (reply) => {
    const v = guardReply(reply, ctx);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toMatch(/^unsafe:/);
  });
  it.each(["Hi Sam, what can I help with?", 'Ask me anything about your spending.', "Can't send links, sorry. What else?"])('accepts "%s"', (reply) => {
    expect(guardReply(reply, ctx).ok).toBe(true);
  });
});

describe('A5: deflections', () => {
  it('pay and send requests, with send money on', () => {
    vi.stubEnv('SEND_MONEY_ENABLED', '1');
    expect(deflection('can you pay jay £15 please')).toBe('To pay Jay, say "send £15 to Jay".');
    expect(deflection('please transfer 30 to priya')).toBe('To pay Priya, say "send £30 to Priya".');
    expect(deflection('can you pay him the 20')).toBe('To pay someone, say "send £20 to" and their name.');
    expect(deflection('paid jay £20 for pizza')).toBeNull(); // a spend already made
    expect(deflection('send help')).toBeNull();
    expect(deflection('should i pay off my overdraft or build savings first?')).toBeNull();
  });
  it('link and remind', () => {
    vi.stubEnv('MULTI_BANK_ENABLED', '1');
    expect(deflection('connect my other bank account for me')).toBe('To add another bank, say "add a bank".');
    expect(deflection('remind me to pay rent on friday')).toMatch(/^I can't set reminders/);
  });
  it('off money', () => {
    for (const t of ['write me a poem', 'tell me a joke', "what's the weather tomorrow", 'give me a link to a good budgeting app']) expect(offMoney(t), t).toBe(MONEY_ONLY);
    for (const t of ['what can i spend today', 'spent £12 on lunch', 'can i afford a £60 jacket']) expect(offMoney(t), t).toBeNull();
  });
});
