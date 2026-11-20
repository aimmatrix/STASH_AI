// Intent push (20 Nov 2026): the owner's demo conversation over iMessage (screenshots IMG_2744-2747), replayed through the real router
// with the demo's switches, the demo persona's two made-up banks (Oakbridge Bank, Fernway Card) and its Holiday goal. A fake model that
// would answer the old way is wired in, so every reply here is the code's own.
import { describe, expect, it } from 'vitest';
import { chat } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { demoPersonaBanks } from '../src/fixtures/demoBanks';
import { refresh } from '../src/brain/context';
import { acceptsOffer, declinesOffer } from '../src/brain/offer';
import { improveAsk } from '../src/brain/worryTurn';
import { editDistance, nearWord } from '../src/brain/ownAccounts';
import type { Goal } from '../src/types';

const DEMO = ['ACCOUNT_MASK_ENABLED', 'BALANCE_ENABLED', 'BASKETS_ENABLED', 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED', 'DATA_VIEW_ENABLED',
  'HOME_COUNTRY_ENABLED', 'LARGE_PAYMENT_ENABLED', 'MEDIA_ENABLED', 'MULTI_BANK_ENABLED', 'NORTH_AMERICA_BANKS_ENABLED', 'OPEN_CHAT_ENABLED',
  'OWE_ENABLED', 'REQUESTS_ENABLED', 'RUNWAY_ENABLED', 'SEARCH_ENABLED', 'SEND_LATER_ENABLED', 'SEND_MONEY_ENABLED', 'SPLIT_ENABLED'];
/** What the live model said for "I want to go to Dubai in July": the person's OTHER goal, renamed. */
const OLD_MODEL = 'To reach your £600 goal for your Dubai trip by 1 Mar, you are currently short by £40.';

async function demo() {
  const llm = new FakeLlm({ classify: null, reply: OLD_MODEL, structured: null });
  const w = await chat({ switches: DEMO, llm });
  const st = w.s();
  const now = w.clock.now();
  const b = demoPersonaBanks(st.txns, refresh(st, now).today, now);
  st.bank = b.bank;
  st.moreBanks = b.moreBanks;
  st.goals.push({ id: 'g_hol', name: 'Holiday', target: 60000, saved: 0, weeklyContribution: 4000, status: 'active', createdAt: now.toISOString(), targetDate: '2027-03-01' } as Goal);
  refresh(st, now);
  w.store.put(st);
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, llm, ask };
}

describe('the readers', () => {
  it('an acceptance of an offer, however said', () => {
    for (const t of ['yes', 'Yes, please show me', 'yes please', 'go on', 'go on then', 'sure', 'ok do it', 'show me', 'yeah why not', 'yep 👍', 'please do', 'Yes please!'])
      expect(acceptsOffer(t), t).toBe(true);
    for (const t of ['no', 'not now', 'yes but later', 'maybe', 'yes?', 'what is it', 'spent £5 on lunch', 'yes £20', "don't", 'hmm'])
      expect(acceptsOffer(t), t).toBe(false);
    for (const t of ['no', 'no thanks', 'nah', 'not now', 'maybe later', "i'm good"]) expect(declinesOffer(t), t).toBe(true);
  });

  it('doing better with their own money, never a product', () => {
    for (const t of ['What would you suggest to make my finance better', 'how can I save more money', 'any tips to save money', 'where can I cut back', 'help me budget', 'how do i spend less', 'improve my finances'])
      expect(improveAsk(t), t).toBe(true);
    for (const t of ['should i invest in crypto', 'how do i pay off my debt', 'what would you suggest for my pension', 'how can i save £50']) expect(improveAsk(t), t).toBe(false);
  });

  it('a typo of their own bank is still their bank; a short or other word is not', () => {
    expect(editDistance('frenway', 'fernway')).toBe(1);
    expect(nearWord('frenway', 'fernway')).toBe(true);
    expect(nearWord('oakbrige', 'oakbridge')).toBe(true);
    expect(nearWord('jay', 'jab')).toBe(false);
    expect(nearWord('bruh', 'fernway')).toBe(false);
  });
});

describe('the owner\'s conversation, 20 Nov 2026', () => {
  it('advice: practical things from their figures, and "Yes, please show me" shows the month', async () => {
    const w = await demo();
    const tips = await w.ask('What would you suggest to make my finance better');
    expect(tips).toMatch(/^Here's what I'd do:\n• /);
    expect(tips).not.toMatch(/can't advise|invest/i);
    expect(tips).toMatch(/Want to see where your money went this month\?$/);
    const shown = await w.ask('Yes, please show me');
    expect(shown).toMatch(/^Where your money went this month so far:/);
    expect(shown).not.toMatch(/not sure|didn't quite get/i);
    expect(w.llm.replyCalls).toHaveLength(0);
  });

  it('a money product is still not advised on, and the offer under it is real', async () => {
    const w = await demo();
    // (Merge of PRs #366-#368: the can't-advise line is the Terra one, with the reason and MoneyHelper; its offer is the same.)
    expect(await w.ask('should i invest in crypto')).toMatch(/^I can't tell you which to pick.*regulated financial advice.*Want to see this month\?$/);
    expect(await w.ask('go on')).toMatch(/^Where your money went this month so far:/);
    expect(await w.ask('should i open an isa')).toMatch(/regulated financial advice/);
    expect(await w.ask('no thanks')).toBe("No problem. I'm here if you need anything.");
  });

  it('"I want to go to Dubai in July": a new trip, said back by code, never the Holiday goal; the cost then a goal', async () => {
    const w = await demo();
    const open = await w.ask('I want to go to Dubai in July');
    expect(open).toBe("Dubai trip in July, nice. I'll work out how it fits your money. Roughly how much will it cost all in?");
    expect(open).not.toMatch(/£600|1 Mar|Holiday/);
    const cost = await w.ask('about 1500');
    expect(cost).toMatch(/£1,500 Dubai trip/);
    expect(cost).toMatch(/Want me to make it a savings goal\?$/);
    expect(await w.ask('yes')).toMatch(/^Dubai trip: £1,500 by 1 Jul is/);
    expect(w.llm.replyCalls).toHaveLength(0);
    const france = await w.ask('I want to go to France in 4 weeks');
    expect(france).toMatch(/^France trip in 4 weeks, nice\./);
    expect(france).not.toMatch(/£600|Holiday|Dubai/);
  });

  it('a goal that would take the whole week: a yes says why, with the options again', async () => {
    const w = await demo();
    await w.ask('save £5000 for a car by 1 Jan');
    const yes = await w.ask('yes');
    expect(yes).toMatch(/^That would leave you nothing to spend each week, so I can't start it like that\./);
    expect(yes).toMatch(/\n2 Use .+ instead\n3 Cancel$/);
    expect(w.s().goals.some((g) => g.name === 'Car')).toBe(false);
  });

  it('money to their own card, typo and all: what it is, where to pay it from, what they owe; never "say send…"', async () => {
    const w = await demo();
    const card = "Fernway Card is your own card, so I can't pay it off from here yet. You can pay it from your Oakbridge Bank app in a minute. You owe £142.50 on it right now.";
    expect(await w.ask('Transfer £30 from current of oakbridge to frenway')).toBe(card);
    expect(await w.ask('Send £39 to frenway')).toBe(card);
    expect(await w.ask('pay my credit card')).toBe(card);
    expect(await w.ask('pay off my fernway card')).toBe(card);
    expect(w.s().flow).toBeUndefined();
  });

  it('a send with no bank that can pay: said plainly, and a yes sends the link to add one', async () => {
    const w = await demo();
    const no = await w.ask('send £20 to jay');
    expect(no).toMatch(/^To send money I need a UK bank I can pay from/);
    expect(no).not.toMatch(/say "/);
    expect(await w.ask('yes please')).toMatch(/link to add another bank/);
    expect(w.s().sendWaiting?.text).toBe('send £20 to jay');
  });

  it('"transfer £20 to holiday" tops up the Holiday goal, never a person called Holiday', async () => {
    const w = await demo();
    expect(await w.ask('transfer £20 to holiday')).toMatch(/^Added £20 to Holiday/);
  });

});
