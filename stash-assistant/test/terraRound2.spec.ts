// Terra stress test, round 2 (20 Nov 2026, live retest of fix/assistant-terra-combined @48983396, FINDINGS-ROUND2 R1-R7). No model in any
// of these (the fake model answers nothing): the rules and the code answer every one. R4 (shopping) is in test/findTurn.spec.ts.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { isAdviceAsk, weeklySaveAsk } from '../src/brain/rules';
import { dontCountWording, splitWording } from '../src/brain/plainWords';
import { smallTalkReply } from '../src/brain/worryTurn';
import type { Txn } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
async function world(o: { keepQuestions?: boolean } = {}) {
  const w = await chat({ switches: SWITCHES, ...o });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const cash = () => w.s().txns.filter((t) => t.id.startsWith('cash_')).map((t) => ({ date: t.date, amount: -t.amount, what: t.description }));
  return { ...w, say, cash };
}

describe('R1. how much to put away each week, with a goal read-back open', () => {
  it('the read-back\'s weekly figure and what to reply, never the can\'t-advise line; 1 then starts it', async () => {
    const w = await world();
    await w.say('i want to save 500 for a trip to barcelona by june');
    await w.say('actually make it 600');
    const out = await w.say('how much do i need to put away each week for that');
    expect(out).toMatch(/^£\d+ a week gets you £600 by 1 Jun\. Reply 1 to start it\.$/);
    expect(out).not.toMatch(/regulated|MoneyHelper/);
    expect(await w.say('1')).toMatch(/^Done, Trip to barcelona is on/);
  });

  it.each(['how much do i need to put away each week for that', 'how much should i put aside each week', 'how much do i need to save each week',
    'how much do i set aside each week', 'how much should i put in savings each week', 'how much a week is that'])('"%s" is saving, not advice', (t) => {
    expect(weeklySaveAsk(t)).toBe(true);
    expect(isAdviceAsk(t)).toBe(false);
  });

  it('advice is still advice', () => {
    for (const t of ['should i invest in bitcoin', 'should i put my savings in an isa', 'is it worth getting a credit card']) expect(isAdviceAsk(t), t).toBe(true);
    for (const t of ['how much do i need to save £20 a week', 'save £500 for a trip by june']) expect(weeklySaveAsk(t), t).toBe(false);
  });
});

describe('R2. a feeling, an apology or small talk: one kind line, nothing else', () => {
  it.each(['dont judge me', 'sorry, long day', 'sorry', 'my bad', 'lol oops', 'ugh', 'rough day', 'im tired', 'thanks for listening'])('"%s"', async (t) => {
    const w = await world();
    const out = await w.say(t);
    expect(out).toBe(smallTalkReply(t));
    expect(out).not.toMatch(/£|\n/);
  });

  it('with a goal read-back open: the kind line, and no figures', async () => {
    const w = await world();
    await w.say('i want to save 500 for a trip to barcelona by june');
    const out = await w.say('dont judge me');
    expect(out).toMatch(/^No judging here/);
    expect(out).not.toMatch(/spent|£\d+ on|weekly plan/);
  });

  it('not small talk: a question, a figure, a worry or a correction', () => {
    for (const t of ['sorry?', 'sorry i meant 20', 'im tired of being broke', 'ugh spent 40 on a taxi', 'thanks for listening, how much is left', 'oops that was 25 not 20']) {
      expect(smallTalkReply(t), t).toBeNull();
    }
  });
});

describe('R3. a bill they paid for several people is a split', () => {
  it.each([
    ['dinner was 84 split between 4 of us, i paid', 'split £84 dinner 4 ways'],
    ['split the bill 4 ways, 84 total', 'split £84 4 ways'],
    ['we were 4, i paid 84 for dinner', 'split £84 dinner 4 ways'],
    ['i covered dinner for 3 mates, 60 total', 'split £60 dinner 4 ways'],
    ['i paid 84 for dinner for 4 of us', 'split £84 dinner 4 ways'],
  ])('"%s" reads as "%s"', (text, plain) => { expect(splitWording(text)).toBe(plain); });

  it('the shares first, then who; the names finish it and nothing is logged before the yes', async () => {
    const w = await world();
    expect(await w.say('dinner was 84 split between 4 of us, i paid'))
      .toBe('£84 for dinner split 4 ways is £21 each, so the other 3 owe you £63. Who are they? Just the names is fine, like "Jay and Priya".');
    expect(w.cash()).toEqual([]);
    expect(await w.say('Jay, Priya and Sam')).toMatch(/£21 each for you, Jay, Priya and Sam/);
  });

  it('not a split: a spend, or a bill with no count', () => {
    for (const t of ['spent 84 on dinner', 'dinner was 84', 'split £84 dinner 4 ways', 'we were late, i paid 84 for dinner']) expect(splitWording(t), t).toBeNull();
  });
});

describe('R5. "dont count it" at the claim-back question, an undo, an emoji', () => {
  const claim = 'spent 30 on petrol at shell at 7am this morning using my credit card for work which ill claim back';
  it('"its a work expense, dont count it" is the no: it stays out, nothing undone', async () => {
    const w = await world();
    await w.say(claim);
    expect(await w.say('its a work expense, dont count it')).toBe('Okay, the £30 on petrol at shell stays out.');
    expect(w.cash()).toEqual([]);
  });

  it('an emoji is never the yes or no: the question stays open for the real answer', async () => {
    const w = await world();
    await w.say(claim);
    expect(await w.say('😂😂😂')).toBe('😄');
    expect(w.s().flow?.type).toBe('clarify');
    expect(await w.say('no')).toBe('Okay, the £30 on petrol at shell stays out.');
    expect(w.cash()).toEqual([]);
  });

  it('a spend removal ("dont count it") targets the newest spend, never a set-up answer given since', async () => {
    const w = await world();
    await w.say('spent 12 on lunch');
    // A set-up answer recorded after the spend (the live case: "Yes, the price went up" minutes before).
    const s = w.s();
    s.undo = [...(s.undo ?? []), { at: w.clock.now().toISOString(), change: { kind: 'answer', question: { id: 'q_x', kind: 'amount_changed', status: 'answered' } as never, added: [], displaced: [], label: 'Yes, the price went up' } } as never];
    w.store.put(s);
    const out = await w.say('its a work expense, dont count it');
    expect(out).toBe('Undo the £12 on lunch? Reply yes or no.');
    expect(out).not.toMatch(/price went up/);
    expect(await w.say('yes')).toMatch(/^Removed: £12 on lunch\./);
  });

  it.each(['its a work expense, dont count it', 'dont count it', 'leave it out', 'no dont count that'])('"%s" says not to count it', (t) => {
    expect(dontCountWording(t)).toBe(true);
  });
  it.each(['count it anyway', 'please count it', 'dont count my netflix', 'dont count 30'])('"%s" is not that', (t) => { expect(dontCountWording(t)).toBe(false); });
});

describe('R6. the same spend said twice is found; a bank row twins only by shop', () => {
  it('typo mended, shop kept, and the two £40 grocery logs are the same thing twice', async () => {
    const w = await world();
    expect(await w.say('spent fourty on groceries')).toMatch(/^Got it, £40 on groceries\./);
    expect(await w.say('spent 40 on grocceries at sainsburys')).toMatch(/^Got it, £40 on groceries at sainsbury's\./);
    expect(w.cash().map((c) => c.what)).toEqual(['GROCERIES', "GROCERIES AT SAINSBURY'S"]);
    expect(await w.say('was that 40 quid at sainsburys counted twice?')).toBe("Yes, the £40 on groceries at sainsbury's is in twice on Tue 10 Nov. Remove one? Reply yes or no.");
    expect(await w.say('yes')).toMatch(/^Removed: £40 on groceries at sainsbury's\./);
    expect(w.cash()).toHaveLength(1);
  });

  it('a cash withdrawal of the same amount is not the Sainsbury\'s shop; a Sainsbury\'s payment is', async () => {
    const w = await world();
    await w.say('spent 40 on grocceries at sainsburys');
    const s = w.s();
    const bank = (id: string, description: string, category: Txn['category']): Txn => ({ id, date: '2026-11-10', amount: -4000, description, type: 'card', category } as Txn);
    s.txns.push(bank('b_cash', 'CASH WITHDRAWAL', 'Other'));
    w.store.put(s);
    expect(await w.say('was that 40 quid at sainsburys counted twice?')).toMatch(/^No, the £40 on groceries at sainsbury's is in once/);
    const s2 = w.s();
    s2.txns.push(bank('b_sains', "SAINSBURY'S S/MKTS", 'Food'));
    w.store.put(s2);
    expect(await w.say('was that 40 quid at sainsburys counted twice?')).toMatch(/your bank has £40 at Sainsbury's s\/mkts too|your bank has £40 at .*sainsbury/i);
  });

  it('a time or a place after the thing is never kept as a shop', async () => {
    const w = await world();
    expect(await w.say('spent 12 on lunch at work')).toMatch(/^Got it, £12 on lunch\./);
  });
});

describe('R7. small wording', () => {
  it('a goal date in another year says the year', async () => {
    const w = await world();
    expect(await w.say('set a goal: emergency fund 2000 by end of next year')).toMatch(/^Emergency fund: £2,000 by 31 Dec 2027 is/);
    const w2 = await world();
    expect(await w2.say('i want to save 500 for a trip by june')).toMatch(/by 1 Jun is/);
  });

  it('a split read-back: "how much was that one" in pence, "was it added twice?" answered and the read-back kept', async () => {
    const w = await world();
    await w.say('split £36.30 nandos with tom');
    expect(await w.say('how much was that one')).toMatch(/^That one was £36\.30 \(nandos\)\.\n\nSplit £36\.30/);
    const twice = await w.say('wait was the nandos one added twice?');
    expect(twice).toMatch(/^No, the £36\.30 for nandos isn't in your spending yet\. Saving the split adds it once\.\n\nSplit £36\.30/);
    expect(twice).not.toMatch(/let the split question go/);
    expect(w.s().flow?.type).toBe('split');
    expect(await w.say('yes')).toMatch(/^Got it, £36\.30 on nandos/);
  });

  it('a refund of something logged with Stash is offered off it; with nothing logged it is the money-in line', async () => {
    const w = await world();
    await w.say('spent 45 at asos');
    expect(await w.say('got a refund of 30 from asos')).toBe("That's money coming in, not spending, so I haven't counted £30. Take £30 off the £45 on asos you logged? Reply yes or no.");
    expect(await w.say('yes')).toMatch(/^Changed asos from £45 to £15\./);
    expect(w.cash()).toEqual([{ date: '2026-11-10', amount: 1500, what: 'ASOS' }]);
    const w2 = await world();
    await w2.say('spent 30 on asos');
    expect(await w2.say('got a refund of 30 from asos')).toBe("That's money coming in, not spending, so I haven't counted £30. You logged £30 on asos: remove it? Reply yes or no.");
    expect(await w2.say('no')).not.toMatch(/Removed/);
    expect(w2.cash()).toHaveLength(1);
    const w3 = await world();
    expect(await w3.say('got a refund of 30 from asos')).toBe("That's money coming in, not spending, so I haven't counted £30.");
    expect(await w3.say('my mum sent me 50')).toBe("That's money coming in, not spending, so I haven't counted £50.");
  });
});
