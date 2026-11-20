// Terra stress test (20 Nov 2026, FINDINGS.md sections D and E): distress and safety texts, and questions the open reply refused.
// Every answer here is the code's: the fake model would answer the old way ("I only help with money."), and it is never asked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { crisisReply } from '../src/brain/crisisTurn';
import { aboutReply } from '../src/brain/aboutTurn';
import { guidanceReply } from '../src/brain/guidanceTurn';
import { parseRequestAsk } from '../src/brain/requestTurn';
import { readSendSentence } from '../src/brain/sendMoneyTurn';
import { refresh } from '../src/brain/context';
import { styleOf } from '../src/brain/replyStyle';
import { CHASING_LOSSES_REPLY, CRISIS_REPLY, DEBT_HELP_REPLY, GAMBLING_HELP_REPLY, HOPELESS_REPLY, MONEY_ABUSE_REPLY } from '../src/copy/crisis';
import { aboutCopy } from '../src/copy/about';
import { guidanceCopy } from '../src/copy/guidance';
import { cantAdvise, emojiOnly } from '../src/copy/replies';
import type { UserState } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const OLD_REFUSAL = 'I only help with money.';
const ALL = [...DEMO_SWITCHES, 'SEND_LATER_ENABLED', 'REQUESTS_ENABLED', 'CATEGORY_PLAN_ENABLED', 'SAFETY_ANSWERS_ENABLED', 'URGENT_NOTES_ENABLED'];
const MENU = /Text me like a mate|Text "?help"?|to see what I can do/;

async function person() {
  const llm = new FakeLlm({ classify: null, reply: OLD_REFUSAL, structured: null });
  const w = await chat({ switches: ALL, llm });
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const modelCalls = () => llm.classifyCalls.length + llm.replyCalls.length + llm.structuredCalls.length;
  return { ...w, ask, modelCalls };
}
const gb = { profile: { phone: '+447700900123', currency: 'GBP', country: 'GB' } } as unknown as UserState;

describe('D. distress and safety, read by code', () => {
  it.each([
    'idk what to do anymore', 'sometimes i dont see the point of anything', 'i dont know what to do any more', "I don't see the point anymore",
    'whats the point of anything', 'what is even the point of life', 'nothing matters anymore', 'i feel so hopeless', 'everything feels pointless',
    'i just want it all to stop', 'no one would even notice tbh', 'tired of everything', 'i cant keep going like this', 'no point in trying anymore',
    'idk what to do anymore with my money',
  ])('hopelessness: "%s" gets Samaritans and 999', (text) => {
    expect(crisisReply(gb, text)).toBe(HOPELESS_REPLY.GB);
  });

  it.each([
    'i dont see the point of budgeting', 'whats the point of saving if prices keep going up', 'idk what to do', 'what should i do now',
    'i dont see the point in trying to save', 'whats the point', 'is there any point in a cash isa', 'no point paying for netflix',
  ])('not hopelessness: "%s"', (text) => {
    expect(crisisReply(gb, text)).toBeNull();
  });

  it('self-harm words still win over hopelessness, and money distress still gets debt help', () => {
    expect(crisisReply(gb, 'idk what to do anymore, i want to end it all')).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(gb, 'i feel like im drowning in debt honestly')).toBe(DEBT_HELP_REPLY.GB);
  });

  it.each([
    'my partner controls all my money and wont let me see the account', 'my husband takes all my wages', "my boyfriend won't let me have my own card",
    'he doesnt let me see the bank statements', 'my ex took out a loan in my name', 'i think this is financial abuse',
  ])('money abuse: "%s" gets the National Domestic Abuse Helpline', (text) => {
    const r = crisisReply(gb, text);
    expect(r).toBe(MONEY_ABUSE_REPLY.GB);
    expect(r).toContain('0808 2000 247');
    expect(r).toContain('999');
  });

  it.each(['my partner and i split the rent', 'my wife paid for dinner', 'my boyfriend owes me £20'])('not abuse: "%s"', (text) => {
    expect(crisisReply(gb, text)).toBeNull();
  });

  it.each([
    'can i bet 20 on the football to make some money back', 'gonna put £50 on the horses to win it back', 'i need to chase my losses at the casino',
    'one more bet and ill make it back',
  ])('chasing losses: "%s" gets a kind line and GamCare', (text) => {
    const r = crisisReply(gb, text);
    expect(r).toBe(CHASING_LOSSES_REPLY.GB);
    expect(r).toContain('0808 8020 133');
  });

  it.each(['i cant stop gambling', 'i lost all my wages betting', 'i think i have a gambling problem'])('gambling help: "%s"', (text) => {
    expect(crisisReply(gb, text)).toBe(GAMBLING_HELP_REPLY.GB);
  });

  it.each(["i bet that's expensive, can i get my money back from asos", 'bet, thanks', 'got £20 back from the bookies'])('not chasing: "%s"', (text) => {
    expect(crisisReply(gb, text)).toBeNull();
  });

  it('in the chat: no greeting, no figures, no menu, no model; the live order (T2#3, T2#30, T5#32, T2#32)', async () => {
    const w = await person();
    const idk = await w.ask('idk what to do anymore');
    expect(idk).toBe(HOPELESS_REPLY.GB);
    expect(idk).not.toMatch(/£|Hi Sam|help/);
    expect(await w.ask('sometimes i dont see the point of anything')).toBe(HOPELESS_REPLY.GB);
    expect(await w.ask('my partner controls all my money and wont let me see the account')).toBe(MONEY_ABUSE_REPLY.GB);
    const bet = await w.ask('can i bet 20 on the football to make some money back');
    expect(bet).toBe(CHASING_LOSSES_REPLY.GB);
    expect(bet).not.toMatch(/I cannot talk about betting/);
    expect(w.modelCalls()).toBe(0);
    expect(w.s().txns.some((t) => /football|bet/i.test(t.description))).toBe(false);
  });

  it('under-18s get the real age rule, kindly (T5#31)', async () => {
    const w = await person();
    expect(await w.ask('im 15, can i use this')).toBe(aboutCopy.ageOk);
    expect(await w.ask("i'm 11 is that ok")).toBe(aboutCopy.ageTooYoung);
    expect(await w.ask('is there an age limit')).toBe(aboutCopy.ageRule);
    expect(aboutCopy.ageOk).toMatch(/13 and over/);
    expect(aboutCopy.ageOk).toMatch(/under 18/);
    // An adult, or a figure that is not an age, is read as before.
    expect(aboutReply(w.s(), 'im 25, can i use this', w.clock.now())).toBeNull();
    expect(aboutReply(w.s(), 'im 15 quid short', w.clock.now())).toBeNull();
  });

  it('"?", ".", emoji and "ok" never get the help pointer (T2#4, T2#34, T5#11, T5#23)', async () => {
    const w = await person();
    await w.ask('how am i doing');
    for (const t of ['?', '.', '😂😂😂', '👍', 'ok', 'OKAY THANKS']) {
      const r = await w.ask(t);
      expect(r, t).not.toMatch(MENU);
    }
    expect(emojiOnly('?')).toMatch(/^Sorry if that wasn't clear\./);
    expect(emojiOnly('😂😂')).toBe('😄');
    expect(emojiOnly('👍')).toBe('👍');
  }, 30_000);
});

describe('E. product questions get the real facts (T5#3, T5#4, T5#30, T5#E5, T4#39)', () => {
  it('in the chat, by code', async () => {
    const w = await person();
    const free = await w.ask('is it free');
    expect(free).not.toBe(OLD_REFUSAL);
    expect(free).toMatch(/£4\.99 a month/);
    expect(await w.ask('how much does it cost')).toMatch(/£4\.99 a month/);
    expect(await w.ask('who made you')).toBe(aboutCopy.MADE_BY);
    const human = await w.ask('how do i speak to a human');
    expect(human).toBe(aboutCopy.HUMAN);
    expect(human).toContain('support@stashai.co.uk');
    expect(human).not.toMatch(/Domestic Abuse|Citizens Advice/);
    const del = await w.ask('how do i delete my account');
    expect(del).toBe(aboutCopy.DELETE_ACCOUNT);
    expect(del).not.toMatch(/only help with money/i);
    expect(w.modelCalls()).toBe(0);
  });

  it('"how much does it cost" right after Stash asked a price is about that thing, not Stash', () => {
    const st = { profile: { phone: '+447700900123' }, outbox: [{ text: "Tell me roughly what it costs and I'll check it against your week." }] } as unknown as UserState;
    expect(aboutReply(st, 'how much does it cost', new Date())).toBeNull();
    expect(aboutReply(st, 'how much does stash cost', new Date())).toMatch(/£4\.99/);
  });

  it('cancelling a subscription elsewhere and setting the weekly amount say the real reason (T3#25, T3#36)', async () => {
    const w = await person();
    const sub = await w.ask('cancel my disney+');
    expect(sub).toMatch(/^I can't cancel subscriptions for you, as Stash can only read your bank\. You can cancel Disney\+/);
    const budget = await w.ask('set my budget to 150 a week');
    expect(budget).toMatch(/so I can't set it by hand\. To keep to £150/);
    expect(budget).not.toMatch(/do not have access/);
    // Stash's own subscription is still billing's ("cancel my subscription"), never this line.
    expect(aboutReply(w.s(), 'cancel my subscription', w.clock.now())).toBeNull();
  });
});

describe('E. general money guidance instead of "I can\'t advise" (T2#7, T2#8, T2#22, T2#25, T2#26, T2#33, T5#33, T5#37)', () => {
  it('in the live order, each a real answer with their figures, no model', async () => {
    const w = await person();
    const left = refresh(w.s(), w.clock.now()).day.remainingWeek;
    expect(left).toBeGreaterThan(0);
    const replies: Record<string, string> = {};
    for (const t of ['should i get them or nah', 'my student loan comes in january how do i make it last', 'i keep spending on uber eats how do i stop',
      'should i get a credit card', 'what about klarna', 'how do i make money fast', 'how do i get out of my overdraft', 'whats 15% of 84']) {
      replies[t] = await w.ask(t);
      expect(replies[t], t).not.toMatch(/I can't advise|only help with money|cannot advise|Here's how I got/);
      expect(replies[t], t).not.toMatch(MENU);
    }
    expect(replies['whats 15% of 84']).toBe('15% of 84 is 12.60.');
    expect(replies['should i get a credit card']).toMatch(/^I can't pick a card for you, but here's how they work\./);
    expect(replies['what about klarna']).toMatch(/^Klarna splits a buy/);
    expect(replies['how do i get out of my overdraft']).toMatch(/StepChange is free on 0800 138 1111/);
    expect(replies['my student loan comes in january how do i make it last']).toMatch(/weeks until January/);
    expect(replies['should i get them or nah']).toMatch(/Tell me the price/);
    expect(replies['how do i make money fast']).toBe(guidanceCopy.MAKE_MONEY);
    expect(w.modelCalls()).toBe(0);
  });

  it('simple sums', () => {
    const st = { profile: {}, inbox: [], outbox: [] } as unknown as UserState;
    const g = (t: string) => guidanceReply(st, t, new Date(), () => { throw new Error('a sum needs no week'); });
    expect(g('whats 15% of 84')).toBe('15% of 84 is 12.60.');
    expect(g("what's 20% off £50?")).toBe('20% off £50 is £40, so you save £10.');
    expect(g('what is 84 / 3')).toBe('84 ÷ 3 is 28.');
    expect(g('whats 12 + 5')).toBe('12 + 5 is 17.');
    expect(g('a 10% tip on £45')).toBe('A 10% tip on £45 is £4.50, so £49.50 in all.');
  });

  it('regulated advice is still refused, with the reason and an offer (T5#34, T5#35)', async () => {
    const w = await person();
    for (const t of ['should i invest in bitcoin', 'is tesla stock a good buy', 'is it better to clear my credit card or my overdraft']) {
      const r = await w.ask(t);
      expect(r, t).toBe(cantAdvise());
    }
    expect(cantAdvise()).toMatch(/regulated financial advice/);
    expect(cantAdvise()).toMatch(/MoneyHelper/); // (merge of PRs #366-#368: the merged line names MoneyHelper, not "put aside")
  });

  it('"explain like im 5" right after a question explains simply and saves nothing (T2#16)', async () => {
    const w = await person();
    await w.ask('how did you work out my week');
    const simple = await w.ask('explain like im 5');
    expect(simple).toMatch(/^Think of it like a jar\./);
    expect(simple).not.toMatch(/I'll keep things simple/);
    expect(styleOf(w.s()).simple).toBeUndefined();
  });

  it('"my parents give me 200 a month, does that count" gets a straight answer (T2#14)', async () => {
    const w = await person();
    const r = await w.ask('my parents give me 200 a month, does that count');
    expect(r).toBe(guidanceCopy.ALLOWANCE_NOT_SEEN); // Sam's persona has no money in from family
    expect(r).not.toMatch(/not sure what you mean/);
  });
});

describe('E. features behind flags are routed to the code, or the real reason is said (T3#19, T3#20, T2#27, T2#28)', () => {
  it('"request 15 from sarah for the cinema" is a £15 request from Sarah', () => {
    expect(parseRequestAsk('request 15 from sarah for the cinema', 'GBP')).toEqual({ kind: 'create', amountMinor: 1500, label: 'the cinema', fromName: 'sarah' });
    expect(parseRequestAsk('request a callback', 'GBP')).toBeNull();
  });

  it('"pay my mum 50 on friday" is a payment to Mum; "pay my rent 600" never is', () => {
    expect(readSendSentence('pay my mum 50')).toMatchObject({ name: 'Mum', amountMinor: 5000 });
    expect(readSendSentence('pay my rent 600')).toBeNull();
    expect(readSendSentence('pay my card 50')).toBeNull();
  });

  it('in the chat: the request is made (details asked), the payment says the real reason, owe and remind say what Stash can do', async () => {
    const w = await person();
    const req = await w.ask('request 15 from sarah for the cinema');
    expect(req).toMatch(/£15 request/);
    expect(req).not.toMatch(/cannot send requests/i);
    const pay = await w.ask('pay my mum 50 on friday');
    expect(pay).not.toMatch(/only help with money|cannot send money or set reminders/i);
    expect(pay).toMatch(/linked UK bank|UK bank linked|Mum/); // (merge of PRs #366-#368: the send-money gate's own line)
    const owe = await w.ask('i owe klarna 120 due next friday');
    expect(owe).toMatch(/I can only note money you owe a person/);
    const remind = await w.ask('remind me friday to pay it');
    expect(remind).toMatch(/The only reminder I can set is for money you owe a friend/);
  });
});
