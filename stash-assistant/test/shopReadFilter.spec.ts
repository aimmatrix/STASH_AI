// Wasted calls (19 Nov 2026): SHOP_HINT matched texts about the person's OWN money ("show me what I spent on coffee"), and each one
// cost a SHOP_PROMPT `structured` call whose answer was always "not a search". worthShopRead keeps the call for real buying asks only.
// Every text below has a SHOP_HINT word, so each row tests the new filter and not the old one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHOP_PROMPT, mayBeShopping, worthShopRead } from '../src/brain/openChat';
import { FakeLlm } from '../src/brain/llm';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import type { Deps } from '../src/types';

const OWN_MONEY = [
  'show me what I spent on coffee',
  'why is my budget so low this week',
  'where do I get paid next',
  'show me my bills',
  'what bills do I need to pay this month',
  'how much have I got left to spend this week? show me',
  'show me my spending this month',
  'find my biggest payments last month',
  "what's the best way to hit my savings goal",
  'do I need to move money to my savings pot',
  'show me my balance',
  'I need to know my balance',
  'can I get a breakdown of my spending',
  'show me where my money went last week',
  'show me how much I spent on food last month',
  'why have I spent so much on takeaways, I need to cut back',
  'show me what I paid for netflix',
  "what's my budget for groceries",
  'I want to know when my next payday is',
  'I want to see my transactions',
  'show me my goals',
  'how much do I need to save each month for my holiday goal',
  'get me my weekly summary',
  "show me what I'm spending most on",
  'need to check what I owe on my credit card',
  'show me all my subscriptions',
  'do I need to pay my rent this week',
  "what's left in my budget under food",
  "why is my balance lower than I'd want",
  'show me my direct debits',
  'show me my salary for october',
  'I want to save more, show me where I overspent',
];

const SHOPPING = [
  'what is a good kettle to get',
  'best cheap headphones',
  'where can I buy a standing desk',
  'find me running shoes under £60',
  'show me watches',
  'I need a new laptop for uni',
  'looking for a birthday present for my mum',
  'gift ideas for my sister',
  'recommend a decent air fryer',
  'I want some wireless earbuds',
  'cheapest flights to Spain',
  'any deals on TVs',
  "what's the best phone under £300",
  'need a winter coat under £100',
  'show me options for a cheap sofa',
  'I want to buy a PS5',
  'best budget phone',
  'find a good blender between £30 and £50',
  'what should I get my dad for christmas',
  'looking for a cheap phone case',
  'where do I get a cheap mattress',
  'suggest some trainers for running',
  'I need new headphones, my budget is £50',
  'best laptop for my budget',
  'can you find a good gift for my boss under £40',
  "my phone broke, what's a good replacement to buy",
  'any good deals on Nike trainers this week?',
  "I need a new laptop for my course, can't spend more than £400",
  'show me trainers I could buy with £50',
  'I need a present for my sister, around £40',
  'where can I get cheap AirPods',
  'I’m looking for a new kettle',
];

describe('worthShopRead: no SHOP_PROMPT call for a text about their own money', () => {
  it.each(OWN_MONEY)('own money, no call: %s', (t) => {
    expect(mayBeShopping(t)).toBe(true); // the old filter would have made the call
    expect(worthShopRead(t)).toBe(false);
  });

  it.each(SHOPPING)('shopping, still read: %s', (t) => {
    expect(mayBeShopping(t)).toBe(true);
    expect(worthShopRead(t)).toBe(true);
  });

  it('no buying or browsing word: never a call, as before', () => {
    for (const t of ['hi', 'how am I doing', 'what can I spend today', '']) expect(worthShopRead(t)).toBe(false);
  });

  it('the lists are big enough to mean something', () => {
    expect(OWN_MONEY.length).toBeGreaterThanOrEqual(25);
    expect(SHOPPING.length).toBeGreaterThanOrEqual(25);
  });
});

describe('through the router (OPEN_CHAT_ENABLED, SEARCH_ENABLED)', () => {
  afterEach(() => vi.unstubAllEnvs());

  async function shopReadings(text: string): Promise<{ shop: number; replies: number }> {
    vi.stubEnv('OPEN_CHAT_ENABLED', '1');
    vi.stubEnv('SEARCH_ENABLED', '1');
    const store = createStore();
    const clock = createClock('2026-11-10T10:00:00Z');
    const fake = new FakeLlm({ classify: null, reply: null, structured: { shop: false, item: '', min: null, max: null } });
    const deps: Deps = { store, clock, llm: fake, send: createRecordingSender(store, clock), library: createCategoryLibrary() };
    const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
    for (const q of store.require(userId).questions) q.status = 'answered';
    store.put(store.require(userId));
    await handleInbound(deps, { userId, text, channel: 'simulator' });
    return { shop: fake.structuredCalls.filter((c) => c.system === SHOP_PROMPT).length, replies: fake.replyCalls.length };
  }

  it('"show me what I spent on coffee" makes no shop reading', async () => {
    expect((await shopReadings('show me what I spent on coffee')).shop).toBe(0);
  });

  it('"why is my budget so low this week" makes no shop reading', async () => {
    expect((await shopReadings('why is my budget so low this week')).shop).toBe(0);
  });

  it('"best cheap headphones" and "I need a present for my sister, around £40" still do', async () => {
    expect((await shopReadings('best cheap headphones')).shop).toBe(1);
    expect((await shopReadings('I need a present for my sister, around £40')).shop).toBe(1);
  });
});
