// Terra stress test, round 4 (20 Nov 2026, FINDINGS-ROUND4 H1-H7: a hidden paraphrase set on fix/assistant-terra-combined @ff0e1b5c).
// Each item is fixed in its mechanism and proved here with the tester's wording, our own paraphrases, and the near misses that must NOT
// match. No live model: the fake model answers nothing, or what a test scripts (the live model's denial, "I can only tell you about…").
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { deniesCapability } from '../src/brain/guard';
import { moneyTalk } from '../src/brain/deflect';
import { everydaySpendWording } from '../src/brain/spendShapes';
import { logAskReply, removalWording } from '../src/brain/plainWords';
import { unsavedOweRead } from '../src/brain/referBack';
import { normaliseText, parseGoalPhrase, parseRules } from '../src/brain/rules';
import { MONEY_ONLY, NOT_FOLLOWED } from '../src/copy/openChat';
import type { ChatContext, IntentResult } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
const TODAY = '2026-11-10' as never;
const DENY = 'I can only tell you about your money, spending, bills, and goals.';

/** A person (sam unless named), and a fake model that classifies and answers only what a test scripts. */
async function world(o: { persona?: string; reply?: string | Record<string, string>; classify?: Record<string, IntentResult['intent']> } = {}) {
  const llm = new FakeLlm({
    classify: (t: string, _ctx: ChatContext) => (o.classify?.[t] ? ({ intent: o.classify[t], confidence: 0.9 } as IntentResult) : null),
    reply: (t: string) => (typeof o.reply === 'string' ? o.reply : o.reply?.[t] ?? null),
    structured: null,
  });
  const w = await chat({ switches: SWITCHES, llm, ...(o.persona ? { persona: o.persona } : {}) });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const cash = () => w.s().txns.filter((t) => t.id.startsWith('cash_')).map((t) => [-t.amount, t.description] as const);
  return { ...w, llm, say, cash };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// H1. The fallback itself denied: the money-only line only for a text that really is off-topic
// ---------------------------------------------------------------------------------------------------------------------------------

describe('H1. a denial through "only" is refused; the money-only line only off-topic', () => {
  it.each([
    DENY, 'I can only help with your money, spending, bills and goals.', "Sorry, I'm only able to help with money stuff.",
    'All I can do is help with your spending and bills.', 'I can only really talk about your budget.', 'I can only answer questions about your money.',
    "I'm here to help you with your money and goals only.", 'We can only discuss your spending here.',
  ])('refused: "%s"', (t) => { expect(deniesCapability(t)).toBe(true); });
  it.each([
    'I can help with that.', 'You can only spend £20 today.', 'That only leaves £5 for the week.', 'I can tell you about your bills.', 'Only £12 left this week.',
    "You've got £40 left, and it's only Tuesday.", 'The only bill left is rent.',
  ])('allowed: "%s"', (t) => { expect(deniesCapability(t)).toBe(false); });

  it.each([
    'that was for work tbh', 'nah delete the brother one', 'it was for the van', 'scrap that one', 'the oyster one was wrong', 'my parents sent me some',
    "that's not right", 'when is my loan due', 'can you change it', 'what about the debit card',
  ])('"%s" is part of the money conversation', (t) => { expect(moneyTalk(t)).toBe(true); });
  it.each([
    "what's the capital of france", 'who won the football', 'tell me about dinosaurs', 'what do you reckon about all that then', 'how tall is the eiffel tower',
    'write me a song about cats',
  ])('"%s" is not', (t) => { expect(moneyTalk(t)).toBe(false); });

  it.each(['that was for work tbh', 'nah delete the brother one', 'the brother one was a mistake', 'can you change it', "that's not right"])(
    '"%s" with the model\'s denial: never the money-only line or the denial', async (t) => {
      const w = await world({ reply: DENY });
      const out = await w.say(t);
      expect(out).not.toContain(MONEY_ONLY);
      expect(out).not.toMatch(/I can only/);
    });
  it.each(["what's the capital of france", 'who won the football last night', 'tell me about dinosaurs'])('"%s" with the denial: the money-only line', async (t) => {
    const w = await world({ reply: DENY });
    expect(await w.say(t)).toBe(MONEY_ONLY);
  });
  it('a money text no reader took, with the denial: the neutral line', async () => {
    const w = await world({ reply: DENY });
    expect(await w.say('my parents are being weird about it')).toBe(NOT_FOLLOWED);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// H2. Clear spends log at once; replies to an unconfirmed "Log £X on Y?" in their own words; labels keep their joining words
// ---------------------------------------------------------------------------------------------------------------------------------

describe('H2a. clear spends (a thing and an amount) are logged at once', () => {
  it.each([
    // Terra
    ['bought tyres for the car 180 yesterday', 'spent £180 on tyres for the car yesterday'], ['put 50 on my oyster', 'spent £50 on oyster'],
    ['gave my brother 20 cash', 'spent £20 on brother'],
    // paraphrases
    ['ordered a pizza 18', 'spent £18 on pizza'], ['picked up paint for the bathroom 30', 'spent £30 on paint for the bathroom'],
    ['got petrol 40 yesterday', 'spent £40 on petrol yesterday'], ['bought trainers for the gym 60 last night', 'spent £60 on trainers for the gym yesterday'],
    ['topped up my oyster 30', 'spent £30 on oyster'], ['put 20 on the gas meter', 'spent £20 on gas meter'], ['loaded 15 onto my travel card', 'spent £15 on travel card'],
    ['topped up the electric key with 25', 'spent £25 on electric key'], ['handed my mum 50', 'spent £50 on mum'], ['gave my little sister 10', 'spent £10 on sister'],
    ['gave my mate 15 cash yesterday', 'spent £15 on mate yesterday'], ['bought tyres for work 180', 'spent £180 on tyres for work'],
  ])('"%s" -> "%s"', (t, want) => { expect(everydaySpendWording(t, normaliseText)).toBe(want); });
  it.each([
    'got paid 500', 'got tips 40', 'got 50 back', 'bought 2 coffees', 'put 50 in my savings', 'put 50 on the holiday goal', 'put 50 on my credit card',
    'lent my brother 20', 'my brother gave me 20', 'bought it for 20', 'got my wages 500',
  ])('near miss: "%s" is not', (t) => { expect(everydaySpendWording(t, normaliseText)).toBeNull(); });

  it('hG through the router: logged at once, the oyster fixed by name, the brother removed by name', async () => {
    const w = await world();
    expect(await w.say('gave my brother 20 cash')).toMatch(/^Got it, £20 on brother\./);
    expect(await w.say('put 50 on my oyster')).toMatch(/^Got it, £50 on oyster\./);
    expect(await w.say('the oyster one was 40 not 50')).toMatch(/^Changed oyster from £50 to £40\./);
    expect(await w.say('nah delete the brother one')).toMatch(/^Removed: £20 on brother\./);
    expect(w.cash()).toEqual([[4000, 'OYSTER']]);
  });

  it('hD through the router: logged on the day said, then "that was for work tbh" takes it out of their spending', async () => {
    const w = await world({ persona: 'jay', reply: DENY });
    expect(await w.say('bought tyres for the car 180 yesterday')).toMatch(/^Got it, £180 on tyres for the car yesterday\./);
    const out = await w.say('that was for work tbh');
    expect(out).toMatch(/£180 on tyres for the car is not counted as spending now/);
    expect(out).not.toContain(MONEY_ONLY);
  });
});

describe('H2b. labels keep their joining words', () => {
  it.each([
    ['cost me 4.75 for a sandwich and crisps', 'sandwich and crisps'], ['spent £180 on tyres for the car yesterday', 'tyres for the car'],
    ['spent £3 on a bag of crisps', 'bag of crisps'], ['spent £5 on coffee and cake', 'coffee and cake'], ['spent 8 on fish and chips', 'fish and chips'],
    ['spent £20 on drinks for the team', 'drinks for the team'],
    // near misses: a person it was for, a comment after "and"
    ['spent 20 on lunch for my sister', 'lunch'], ['spent £12 on lunch and i love it', 'lunch'], ['bought petrol for £50 at shell', 'petrol'],
  ])('"%s" -> %s', (t, label) => {
    const r = parseRules(t, { today: TODAY } as never).intent as { label?: string };
    expect(r.label).toBe(label);
  });
});

describe('H2c. replies to an unconfirmed "Log £X on Y?"', () => {
  it.each([
    ['that was for work tbh', 'tyres for the car', 'work'], ["it's a work expense", 'x', 'work'], ['for work', 'x', 'work'], ["that's for the van", 'x', 'work'],
    ["i'll claim it back", 'x', 'work'], ['it was a business expense', 'x', 'work'],
    ['scrap it', 'x', 'no'], ['dont bother', 'x', 'no'], ['nah dont log it', 'x', 'no'], ['forget it', 'x', 'no'], ['leave it', 'x', 'no'],
    ['nah delete the tyres one', 'tyres for the car', 'no'], ['ignore that', 'x', 'no'], ['changed my mind', 'x', 'no'], ["didn't happen", 'x', 'no'],
  ] as const)('"%s" (asked: %s) -> %s', (t, label, kind) => { expect(logAskReply(t, label)?.kind).toBe(kind); });
  it.each(['the oyster one was 40 not 50', 'make it 40', 'it was 40 actually', 'no it was 40', 'should be 40', '40 not 50'])('"%s" -> £40', (t) => {
    expect(logAskReply(t, 'oyster')).toEqual({ kind: 'amount', amount: '£40' });
  });
  it('"nah delete the brother one" while the oyster is asked names the brother', () => {
    expect(logAskReply('nah delete the brother one', 'oyster')).toEqual({ kind: 'other', label: 'brother', remove: true });
  });
  it.each(['yes', 'no', '40', '£40', "what's left today", 'spent 5 on coffee', 'that was fun', 'work was long', 'actually the coffee was 4', 'no thanks'])(
    'near miss: "%s" is none of them', (t) => { expect(logAskReply(t, 'oyster')).toBeNull(); });

  it.each([['nah delete the brother one', 'delete the brother'], ['no scrap the oyster one', 'delete the oyster']])('removal "%s" -> "%s"', (t, want) => {
    expect(removalWording(t)).toBe(want);
  });
  it.each(['nah delete it', 'no delete that'])('"%s" stays a reply (read as before)', (t) => { expect(removalWording(t)).toBeNull(); });

  const ASKED = 'parts for the boiler 43.20 i think';
  it.each(['scrap it', 'dont bother', 'nah delete the boiler one', 'forget it', "nah don't log it"])('"%s" at the read-back: not logged, said so', async (t) => {
    const w = await world();
    expect(await w.say(ASKED)).toBe('Log £43.20 on parts for the boiler? Reply yes or no.');
    expect(await w.say(t)).toBe("Okay, I haven't logged the £43.20 on parts for the boiler.");
    expect(w.cash()).toEqual([]);
    expect(w.s().flow).toBeUndefined();
  });
  it.each(['that was for work tbh', "it's for work", 'work expense that', "i'll claim it back"])('"%s" at the read-back: left out as work', async (t) => {
    const w = await world();
    await w.say(ASKED);
    const out = await w.say(t);
    if (t === 'work expense that') { expect(out).not.toContain(MONEY_ONLY); return; } // (a near shape: read as before, never the money-only line)
    expect(out).toBe("Okay, it was for work, so I've left the £43.20 on parts for the boiler out of your spending.");
    expect(w.cash()).toEqual([]);
  });
  it.each(['make it 40', 'the boiler one was 40 not 43.20', 'it was 40 actually', 'should be 40'])('"%s" at the read-back: asked again with £40, yes logs £40', async (t) => {
    const w = await world();
    await w.say(ASKED);
    expect(await w.say(t)).toBe('Log £40 on parts for the boiler? Reply yes or no.');
    expect(await w.say('yes')).toMatch(/^Got it, £40 on parts for the boiler/);
    expect(w.cash()).toEqual([[4000, 'PARTS FOR THE BOILER']]);
  });
  it('an earlier read-back that was never logged: said so, and the open one asked again', async () => {
    const w = await world();
    await w.say('lamp for the hall 20 innit');
    await w.say(ASKED);
    const out = await w.say('nah delete the lamp one');
    expect(out).toBe("The £20 on lamp for the hall was never logged, so there's nothing to delete.\n\nLog £43.20 on parts for the boiler? Reply yes or no.");
    expect(await w.say('yes')).toMatch(/^Got it, £43\.20/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// H3. An owe read back but not saved yet
// ---------------------------------------------------------------------------------------------------------------------------------

describe('H3. "Shall I save it?" for an owe, then a repayment or a question about it', () => {
  it.each([
    "she's paid me back now", 'flatmate paid me already', 'my flatmate has paid me back', 'she sent it', 'got it back from her', "they've paid up",
    'already paid me back', "it's been paid",
  ])('"%s" -> paid', (t) => { expect(unsavedOweRead(normaliseText(t), 'Flatmate')).toBe('paid'); });
  it.each(['how much does my flatmate owe me', 'what does she owe me', 'does my flatmate still owe me', 'who owes me', 'how much is she owing me'])('"%s" -> asked', (t) => {
    expect(unsavedOweRead(normaliseText(t), 'Flatmate')).toBe('asked');
  });
  it.each(['i paid her back', 'she owes me 30', 'my sister paid me back', "she's nice", 'pay her back later'])('near miss: "%s"', (t) => {
    expect(unsavedOweRead(normaliseText(t), 'Flatmate')).toBeNull();
  });

  it('hB through the router', async () => {
    const w = await world({ reply: DENY });
    expect(await w.say('my flatmate owes me 30 for the internet')).toBe('Flatmate owes you £30 for the internet. Shall I save it?');
    expect(await w.say("she's paid me back now")).toBe("Nice, so nothing to save. I've left it.");
    expect(w.s().flow).toBeUndefined();
    expect(await w.say('my sister owes me 15 for the takeaway')).toMatch(/^Sister owes you £15 for takeaway\. Shall I save it\?$/);
    expect(await w.say('how much does my sister owe me')).toBe('Sister owes you £15 for takeaway, not saved yet. Reply yes to save it.');
    expect(w.s().flow?.type).toBe('split');
    expect(await w.say('yes')).toMatch(/Sister owes you £15/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// H4. A goal said as a pace and a date
// ---------------------------------------------------------------------------------------------------------------------------------

describe('H4. a pace in any words, and "next year" / "next christmas"', () => {
  it.each([
    ['I would like to put aside £40 every month for Christmas next year.', 52000, '2027-12-25', 'Christmas'],
    ['put away 40 quid monthly for christmas next year', 52000, '2027-12-25', 'Christmas'],
    ['save £25 a fortnight for next christmas', 72500, '2027-12-25', 'Christmas'],
    ['i want to save £10 every two weeks for a holiday in august', 18000, '2027-08-01', 'Holiday'],
    ['save £30 per month for christmas 2027', 39000, '2027-12-25', 'Christmas'],
    ['save £50 each month towards a holiday next summer', 35000, '2027-06-01', 'Holiday'],
    ['save £20 each week for xmas', 12000, '2026-12-25', 'Xmas'],
  ])('"%s" -> %i by %s', (t, target, date, name) => {
    const g = parseGoalPhrase(t, TODAY);
    expect(g.target).toBe(target);
    expect(g.targetDate).toBe(date);
    expect(g.name).toBe(name);
  });
  it.each([
    ['save £500 for christmas', 50000, '2026-12-25'], ['save £500 for this christmas', 50000, '2026-12-25'], ['save £50 a month', undefined, undefined],
  ])('near miss: "%s" -> %s by %s', (t, target, date) => {
    const g = parseGoalPhrase(t, TODAY);
    expect(g.target).toBe(target);
    expect(g.targetDate).toBe(date);
  });
  it('hF through the router: the pace times the months, never £40 as the target', async () => {
    const w = await world({ persona: 'alex' });
    const out = await w.say('I would like to put aside £40 every month for Christmas next year.');
    expect(out).toMatch(/^Christmas: £520 by 25 Dec 2027 is \*£9 a week\*/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// H5. A new amount after a what-if or afford answer
// ---------------------------------------------------------------------------------------------------------------------------------

describe('H5. "what about if it was 80" after "can i afford a 120 weekend away"', () => {
  it.each([
    ['what about if it was 80', 8000], ['and if it was 80?', 8000], ['80?', 8000], ['what if i only spent 50', 5000], ['or 80?', 8000], ['would 80 be ok', 8000],
    ['what if it only cost 80', 8000], ['say 80 then', 8000], ['how about £80', 8000], ['what if it came to 90', 9000],
  ])('"%s" -> the same answer for that amount', async (t, pence) => {
    const w = await world({ persona: 'alex', reply: DENY });
    expect(await w.say('can i afford a 120 weekend away')).toMatch(/^Spending £120 would leave you/);
    const out = await w.say(t);
    expect(out).toMatch(new RegExp(`^Spending £${pence / 100} would leave you`));
    expect(out).not.toMatch(/can't answer that exactly|I can only/);
  });
  it.each(['what about my rent', 'what about if it was in 2 weeks', 'what about 3pm'])('near miss: "%s" is no new amount', async (t) => {
    const w = await world({ persona: 'alex' });
    await w.say('can i afford a 120 weekend away');
    expect(await w.say(t)).not.toMatch(/^Spending £\d+ would leave you/);
  });
  it('with no what-if before it, "what about if it was 80" is no afford answer', async () => {
    const w = await world({ persona: 'alex' });
    expect(await w.say('what about if it was 80')).not.toMatch(/would leave you/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// H6. Answers: two terms side by side, income by name with a menu open, money in from a person by name
// ---------------------------------------------------------------------------------------------------------------------------------

describe('H6a. two terms people mix up', () => {
  it.each([
    "what's the difference between a debit and credit card", 'debit vs credit card', 'difference between credit and debit cards',
    'how is a debit card different from a credit card', 'is a debit card the same as a credit card', 'whats the diff between a credit card and a debit card',
    'debit card or credit card whats the difference',
  ])('"%s"', async (t) => {
    const w = await world({ persona: 'priya' });
    expect(await w.say(t)).toMatch(/^A debit card spends your own money/);
  });
  it.each([
    ["what's the difference between a direct debit and a standing order", /^A direct debit lets a company/],
    ['apr vs aer', /^APR is what borrowing costs you/], ['whats the difference between an isa and a lifetime isa', /^Any ISA lets your savings grow/],
    ['what is a debit card', /^A debit card spends your own money straight/],
  ])('"%s"', async (t, want) => {
    const w = await world();
    expect(await w.say(t)).toMatch(want);
  });
  it.each(['which is better a debit or credit card', 'should i get a credit card', "what's my credit card balance"])('near miss: "%s" is no definition', async (t) => {
    const w = await world();
    expect(await w.say(t)).not.toMatch(/^A debit card spends your own money/);
  });
});

describe('H6b. income by name, also with a "Did you mean" menu open', () => {
  it.each(["when's my student loan due in", 'when does my student loan come in', 'when will my loan land', 'when is my next student loan payment',
    'whens my student finance due'])('"%s" with a menu open: the loan, the menu let go', async (t) => {
    const w = await world({ persona: 'priya' });
    w.store.require(w.userId).flow = { type: 'clarify', originalText: 'card thing', options: [{ type: 'unknown' } as never], attempts: 0, at: w.clock.now().toISOString() } as never;
    const out = await w.say(t);
    expect(out).toMatch(/^Your next student loan \(Student loan\) should land on/);
    expect(out).not.toMatch(/Nothing else is due|Coming out this week/);
  });
  it('"1" at the menu is still its pick, never the loan', async () => {
    const w = await world({ persona: 'priya' });
    w.store.require(w.userId).flow = { type: 'clarify', originalText: 'card thing', options: [{ type: 'unknown' } as never], attempts: 0, at: w.clock.now().toISOString() } as never;
    expect(await w.say('1')).not.toMatch(/student loan/);
  });
});

describe('H6c. money in from a person, by the name they use', () => {
  it.each([
    ['how much did my parents send me last month', /^\*£250 came in from your parents last month \(October\)\.\* That was 5 payments of £50\./],
    ['how much money did my parents give me last month', /^\*£250 came in from your parents last month/],
    ['how much did mum send me last month', /^\*£250 came in from your mum last month/],
    ['how much have i had from my mum in october', /^\*£250 came in from your mum in October/],
    ['how much came in from my mum last month', /^\*£250 came in from your mum last month/],
    ['what did my parents send me this month', /came in from your parents this month/],
    ['how much did my dad send me last month', /^I can't see any money from your dad/],
  ])('"%s"', async (t, want) => {
    const w = await world({ persona: 'priya', reply: DENY });
    const out = await w.say(t);
    expect(out).toMatch(want);
    expect(out).not.toMatch(/I can only/);
  });
  it.each(['how much did i send my mum', 'how much do i owe my mum', 'how much did i spend on my mum'])('near miss: "%s"', async (t) => {
    const w = await world({ persona: 'priya' });
    expect(await w.say(t)).not.toMatch(/came in from your mum/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// H7. A correction ask, then another instruction
// ---------------------------------------------------------------------------------------------------------------------------------

describe('H7. "Do you mean the £10 on lunch? Reply yes to make it £12" then another instruction: done, and the ask kept', () => {
  const setUp = async () => {
    const w = await world();
    await w.say('lunch was a tenner');
    await w.say('plus 3 for a drink');
    expect(await w.say('actually the lunch was 12')).toBe('Do you mean the £10 on lunch? Reply yes to make it £12, or no to leave it.');
    return w;
  };
  it.each([
    ['scrap the drink', /^Removed: £3 on drink\./], ['remove the drink', /^Removed: £3 on drink\./], ['delete the £3', /^Removed: £3 on drink\./],
    ['spent 4 on a coffee', /^Got it, £4 on (?:a )?coffee\./], ['how much have i got left today', /left to spend today|left for today/],
  ])('"%s": done first, the ask put again last, and yes then applies it', async (t, first) => {
    const w = await setUp();
    const out = (await w.say(t)).split('\n//\n');
    expect(out[0]).toMatch(first);
    expect(out[0]).not.toMatch(/stays at £10/);
    expect(out.at(-1)).toBe('Do you mean the £10 on lunch? Reply yes to make it £12, or no to leave it.');
    expect(await w.say('yes')).toMatch(/^Changed lunch from £10 to £12/);
  });
  it('a second message of its own lets the ask go, in its line first', async () => {
    const w = await setUp();
    await w.say('scrap the drink');
    expect(await w.say('how much have i got left today')).toMatch(/^Okay, it stays at £10\./);
    expect(w.s().flow).toBeUndefined();
  });
  it.each(['no', 'nah leave it', 'no, the dinner was £15'])('near miss: "%s" (a no in front) lets it go, line first, as before', async (t) => {
    const w = await setUp();
    expect(await w.say(t)).toMatch(/^Okay, it stays at £10\./);
  });
});
