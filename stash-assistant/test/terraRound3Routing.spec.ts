// Terra stress test, round 3 (20 Nov 2026, FINDINGS-ROUND3 S1-S3, fresh wordings on fix/assistant-terra-combined @60fe6864). Each class is
// fixed in its mechanism and proved here with the Terra wording plus paraphrases, and the near misses that must NOT match. No live model:
// the fake model answers nothing, or what a test scripts it to answer (the wrong reads the live model gave).
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { needsAdvice, saveOrSpendAsk } from '../src/brain/rules';
import { modelReadFits, ownMessage } from '../src/brain/router';
import { smallTalkReply } from '../src/brain/worryTurn';
import { smallTalkCopy } from '../src/copy/worry';
import { deniesCapability } from '../src/brain/guard';
import { spendNet } from '../src/brain/spendNet';
import { goalDateWords } from '../src/brain/setupAnswer';
import type { ChatContext, IntentResult } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
const TODAY = '2026-11-10' as never;

/** A person, and a fake model that reads and answers only what the test scripts (the live model's wrong reads). */
async function world(o: { classify?: Record<string, IntentResult['intent']>; reply?: Record<string, string> } = {}) {
  const llm = new FakeLlm({
    classify: (t: string, _ctx: ChatContext) => (o.classify?.[t] ? ({ intent: o.classify[t], confidence: 0.9 } as IntentResult) : null),
    reply: (t: string) => o.reply?.[t] ?? null,
    structured: null,
  });
  const w = await chat({ switches: SWITCHES, llm });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const cash = () => w.s().txns.filter((t) => t.id.startsWith('cash_')).map((t) => ({ amount: -t.amount, what: t.description.toLowerCase() }));
  return { ...w, llm, say, cash };
}

const ADVICE_LINE = /regulated financial advice/;
const WEEK_SUM = /Here's how I got/;

// ---------------------------------------------------------------------------------------------------------------------------------
// S1. Over-broad matchers
// ---------------------------------------------------------------------------------------------------------------------------------

describe('S1a. the can\'t-advise line only for a pick, an investment, credit or cutting tax', () => {
  const notAdvice = [
    // Terra
    'Could you tell me what my pension payment was last month?', 'When will my next pension payment arrive?',
    'Can you tell me when my pension was last paid, not advice about investing it?', 'whats an isa', 'how much should i put aside for tax',
    'when does my loan come in again', 'should i put it in savings or spend it',
    // paraphrases
    'when does my student loan land', 'whens my pension due', 'how much was my pension in october', 'did my loan payment come in yet',
    'what is an ISA?', 'wots an isa', 'what does apr mean', 'whats interest', 'explain overdrafts', 'what is a lifetime isa',
    'How much should I set aside for my tax bill?', 'how much do i need to save for tax each month', 'save it or spend it?',
    'should i spend it or save it', 'is my pension in yet', 'when is my tax bill', 'how much interest did i pay last month',
    'I just want to know when my pension arrives, not any advice', 'what loans have i got coming out',
  ];
  it.each(notAdvice)('"%s" is not advice', (t) => { expect(needsAdvice(t)).toBe(false); });

  const advice = [
    'which isa should i get', 'should i invest in bitcoin', 'is bitcoin going up', 'best savings account', 'what fund should i put my money in',
    'should i put my savings in an isa', 'can I get a loan', 'how do I pay less tax', 'which bank is best for students', 'should i buy shares in tesco',
    'recommend me a credit card', 'is it worth getting a pension', 'should i take out a loan for a car', 'what stocks should i buy',
    'which energy tariff is cheapest', 'should i pay off my overdraft or build savings first',
  ];
  it.each(advice)('"%s" is still advice', (t) => { expect(needsAdvice(t)).toBe(true); });

  it.each([
    'Could you tell me what my pension payment was last month?', 'When will my next pension payment arrive?', 'when does my loan come in again',
    'Can you tell me when my pension was last paid, not advice about investing it?', 'whens my pension due',
  ])('"%s" never gets the can\'t-advise line or the week\'s sum', async (t) => {
    const w = await world();
    const out = await w.say(t);
    expect(out).not.toMatch(ADVICE_LINE);
    expect(out).not.toMatch(WEEK_SUM);
  });

  it.each([
    ['whats an isa', /^An ISA is a savings or investing account/], ['what is an ISA?', /^An ISA is/], ['isa meaning', /^An ISA is/],
    ["what's interest", /^Interest is the price of borrowing/], ['whats interest then', /^Interest is/], ['what does interest mean', /^Interest is/],
    ['what does APR mean', /^APR is the yearly cost/], ['explain apr', /^APR is/], ['what is an overdraft', /^An overdraft lets you/],
    ['whats compound interest', /^Compound interest is interest on your interest/], ['what is a credit score', /^A credit score is/],
    ['what is a lifetime isa', /^A Lifetime ISA is/], ['wats a direct debit', /^A direct debit/], ['whats AER', /^AER is/],
  ])('"%s" gets the definition', async (t, want) => {
    const w = await world();
    const out = await w.say(t);
    expect(out).toMatch(want);
    expect(out).not.toMatch(/cannot explain|can't explain|only help/);
  });

  it.each(['should i put it in savings or spend it', 'save it or spend it?', 'should i spend it or save it', 'should i keep it or spend it',
    'do i put it away or spend it'])('"%s": save or spend, with their week', async (t) => {
    expect(saveOrSpendAsk(t)).toBe(true);
    const w = await world();
    expect(await w.say(t)).toMatch(/^That's your call, but a simple rule: keep what your week needs \(£\d+ left this week\)/);
  });
  it('save or spend with a product named is not this', () => {
    for (const t of ['should i put it in an isa or spend it', 'should i invest it or spend it']) expect(saveOrSpendAsk(t), t).toBe(false);
  });

  it.each(['how much should i put aside for tax', 'How much should I set aside for my tax bill?', 'how much do i need to save for tax',
    'how much should i put away for tax each month', 'what should i keep back for tax', 'how much tax should i put aside'])('"%s": the set-aside rule of thumb', async (t) => {
    const w = await world();
    expect(await w.say(t)).toMatch(/^A simple rule many self-employed people use: put aside about 25 to 30% of your profit/);
  });
});

describe('S1b. a model\'s explain, reply-style or help read needs words for it', () => {
  it.each([
    // Terra (the live model read these as explain)
    ['explain', 'wait did u log the monster or nah', false], ['explain', 'Would you please tell me whether a member of your staff can read this conversation?', false],
    ['explain', 'how does this even work', false], ['explain', 'Can you tell me when my pension was last paid?', false],
    ['explain', 'did you add the coffee', false], ['explain', 'can my son see this', false], ['explain', 'is this chat private', false],
    // ones that are explain
    ['explain', 'why is it so low', true], ['explain', 'how did you get 230', true], ['explain', 'how come my budget is so small', true],
    ['explain', 'break it down for me', true], ['explain', 'how was that worked out', true], ['explain', 'where does that figure come from', true],
    // reply style
    ['style_pref', 'dont count work stuff in my budget', false], ['style_pref', 'leave the van stuff out', false], ['style_pref', 'keep my food separate', false],
    ['style_pref', 'keep your replies short', true], ['style_pref', 'less waffle please', true], ['style_pref', 'no emojis', true], ['style_pref', 'talk to me like a mate', true],
    // help
    ['help', 'How do I stop the messages if I go on holiday?', false], ['help', 'when does my loan come in', false],
    ['help', 'what can you do', true], ['help', 'help', true], ['help', 'im confused', true], ['help', 'how does this even work', true],
  ] as const)('%s for "%s": %s', (type, t, fits) => { expect(modelReadFits(type, t)).toBe(fits); });

  it('a model\'s explain for "wait did u log the monster or nah" is not used: never the week\'s sum', async () => {
    const t = 'wait did u log the monster or nah';
    const w = await world({ classify: { [t]: { type: 'explain' } } });
    await w.say('spent 4 on a monster');
    expect(await w.say(t)).not.toMatch(WEEK_SUM);
  });

  it.each(['Would you please tell me whether a member of your staff can read this conversation?', 'how does this even work'])('a model\'s explain for "%s" is not used', async (t) => {
    const w = await world({ classify: { [t]: { type: 'explain' } } });
    expect(await w.say(t)).not.toMatch(WEEK_SUM);
  });

  it.each(['dont count work stuff in my budget', 'dont put work things in my budget', 'leave work costs out of my spending'])('a model\'s reply style for "%s" saves nothing', async (t) => {
    const w = await world({ classify: { [t]: { type: 'style_pref', simple: true } as never } });
    const out = await w.say(t);
    expect(out).not.toMatch(/keep things simple|forget how I like replies/);
    expect(w.s().replyStyle?.simple).not.toBe(true);
  });

  it('a model\'s help for "How do I stop the messages if I go on holiday?" is not the menu', async () => {
    const t = 'How do I stop the messages if I go on holiday?';
    const w = await world({ classify: { [t]: { type: 'help' } } });
    expect(await w.say(t)).not.toMatch(/Text me like a mate/);
  });

  it('a refused answer about a pension date is never the week\'s sum', async () => {
    const w = await world();
    for (const t of ['when was my pension last paid', 'when did my salary last come in', 'when was i last paid']) expect(await w.say(t), t).not.toMatch(WEEK_SUM);
  });
});

describe('S1c. small talk: goodnight, a UK ok, just a moan, a sigh at the amount', () => {
  it.each([
    ['gn', 'NIGHT'], ['gn x', 'NIGHT'], ['night night', 'NIGHT'], ['goodnight', 'NIGHT'], ['ok night all', 'NIGHT'], ['im off to bed', 'NIGHT'], ['nite', 'NIGHT'],
    ['sound', 'ACK'], ['sound mate', 'ACK'], ['safe bro', 'ACK'], ['bet', 'ACK'], ['say less', 'ACK'], ['nice one', 'ACK'], ['ok cool', 'ACK'],
    ['nah im fine just moaning', 'JUST_MOANING'], ['just venting lol', 'JUST_MOANING'], ['ignore me im just ranting', 'JUST_MOANING'], ['im fine, just having a moan', 'JUST_MOANING'], ['honestly just whinging', 'JUST_MOANING'],
    ['bruh thats not much', 'NOT_MUCH'], ['thats not a lot', 'NOT_MUCH'], ['wow thats tiny', 'NOT_MUCH'], ['not much is it', 'NOT_MUCH'], ['ffs thats so little', 'NOT_MUCH'],
    ['cheers love', 'THANKS'], ['thanks hun', 'THANKS'], ['ta very much', 'THANKS'],
  ] as const)('"%s" gets one kind line', async (t, key) => {
    expect(smallTalkReply(t)).toBe(smallTalkCopy[key]);
    const w = await world();
    const out = await w.say(t);
    expect(out).toBe(smallTalkCopy[key]);
    expect(out).not.toMatch(/£\d/);
  });

  it('near misses are not small talk', () => {
    for (const t of ['gn spent 5 on chips', 'is that not much?', 'not much left is there', 'sound system 40', 'i was just saying i spent 20', 'night out 40', 'bet 10 on the football']) {
      expect(smallTalkReply(t), t).toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// S2. The model reply denies real capabilities
// ---------------------------------------------------------------------------------------------------------------------------------

describe('S2a. a model reply that says Stash cannot do what it does is never sent', () => {
  it.each([
    // Terra (live replies)
    "I can't log that amount for you, but I can tell you that after today's spending, you have £26 left for the rest of this week.",
    'I cannot log that cash spend for you, as I only track spending that goes through your linked bank account.',
    'I cannot change or remove any spending from your history. I can only show you the information I have.',
    'I cannot help with sending money, as I only help with your personal money, spending, bills, and goals.',
    'I cannot log that payment for you. I only help with your money, spending, bills and goals.',
    'I only help with your money, bills, and spending. I cannot explain financial terms like interest.', 'I only help with money.',
    'I only help with your personal money, so I cannot tell you if that is a work cost.',
    // paraphrases
    "I'm not able to add that for you.", "I'm unable to split bills.", "Sorry, I can't set up a goal like that.", 'I am not able to undo that.',
    "I don't log cash spends.", "I won't be able to send money for you.", "That's not something I can do.", "I'm only able to show your spending.",
    'Stash cannot request money from friends.', "I can't remind you about that.", "I can't pause the messages.",
  ])('refused: "%s"', (reply) => { expect(deniesCapability(reply)).toBe(true); });

  it.each([
    "You've got £26 left this week.", "I don't count transfers between your own accounts.", "I can't see a pension coming in yet.",
    'Your rent is £650 on Tue 1 Dec.', 'I can show you where your money went this month.', "Only money that lands in your bank can count.",
    "I can't find a gym bill in your list.", "You can't go over your limit without a fee.",
  ])('kept: "%s"', (reply) => { expect(deniesCapability(reply)).toBe(false); });

  it('the live "she paid me" denial is not sent', async () => {
    const t = 'she paid me';
    const w = await world({ reply: { [t]: 'I cannot log that payment for you. I only help with your money, spending, bills and goals.' } });
    expect(await w.say(t)).not.toMatch(/cannot log|only help/);
  });
});

describe('S2b. one amount and a thing nothing else took: read back, never refused', () => {
  it.each([
    // Terra
    ['screwfix 43.20 for parts', 4320, 'parts at Screwfix'], ['spent 20 of the cash on lunch', 2000, 'lunch'],
    ['van insurance 89 went out', 8900, 'van insurance'],
    // paraphrases
    ['wickes 12.50 for screws', 1250, 'screws at Wickes'], ['b&q 30 for paint', 3000, 'paint at b&q'], ['toolstation 18.99 for fittings', 1899, 'fittings at toolstation'],
    ['parking 4.40 ugh', 440, 'parking'], ['gym membership 25 came out', 2500, 'gym membership'], ['used 15 of my cash for a haircut', 1500, 'haircut'],
    ['window cleaner 10 cash', 1000, 'window cleaner'],
  ])('"%s" -> £%s on %s', (t, amount, label) => {
    const net = spendNet(t, TODAY);
    expect(net?.amount).toBe(amount);
    expect(net?.label?.toLowerCase()).toBe(label.toLowerCase());
  });

  it.each([
    'got paid 1.5k for the bathroom job', 'flatmate owes me 25 for the electric', 'my nan gave me 100 for my birthday', 'is 40 too much for parts',
    'dinner at 7.30 with jay', 'need 3k by september', 'ordered dominos 22 split with my flatmate', 'took out 100 cash for the week',
    'i didnt spend 20 on lunch', 'if i spend 20 on lunch', 'got 25 back from my flatmate today', 'save 50 a month for a holiday', 'gym is 25 a month',
    '2 pints at the union 7.80 total', 'earned 2k on a job today', 'sold my bike for 80', 'want to buy trainers for 60', 'moved 50 to savings',
    'lunch', '20', 'running 5k tomorrow',
  ])('not a spend: "%s"', (t) => { expect(spendNet(t, TODAY)).toBeNull(); });

  // (Terra round 5, F2: the tester's "parts for the boiler 43.20 innit" is now logged at once, as "parts for the boiler 43.20" always was:
  // "innit" said for its sound changes nothing. The read-back is shown with a guess word, "i think", which still asks first.)
  // (Terra round 4: these two were red on fix/assistant-terra-combined @ff0e1b5c, the round 3 merge. "screwfix 43.20 for parts" is now
  // logged at once by the S5 shop shape (spendShapes.ts), and "spent 20 of the cash on lunch" with no cash kept is an ordinary spend (S5
  // cashOut.ts): least friction, both. The read-back is shown with a wording no shape reads.)
  it('"parts for the boiler 43.20 i think" with the live model\'s refusal: the read-back, and yes logs it', async () => {
    const t = 'parts for the boiler 43.20 i think';
    const w = await world({ reply: { [t]: "I can't log that amount for you, but you have £26 left." } });
    expect(await w.say(t)).toBe('Log £43.20 on parts for the boiler? Reply yes or no.');
    expect(w.cash()).toEqual([]);
    expect(await w.say('yes')).toMatch(/^Got it, £43\.20 on parts for the boiler\./);
    expect(w.cash()).toEqual([{ amount: 4320, what: 'parts for the boiler' }]);
  });

  it('"spent 20 of the cash on lunch" with no cash kept: logged at once, never refused', async () => {
    const w = await world({ reply: { 'spent 20 of the cash on lunch': 'I cannot log that cash spend for you.' } });
    expect(await w.say('spent 20 of the cash on lunch')).toMatch(/^Got it, £20 on lunch\./);
    expect(w.cash()).toEqual([{ amount: 2000, what: 'lunch' }]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// S3. An open question captures unrelated texts
// ---------------------------------------------------------------------------------------------------------------------------------

describe('S3a. a yes or no ask only takes a yes or no; a message of its own lets it go in one line', () => {
  it.each([
    'ordered dominos 22 split with my flatmate', 'flatmate owes me 25 for the electric', 'what do i need to do to send money',
    'the weather is rubbish today honestly', 'can you remind me what my rent is',
  ])('"%s" after "Log £43.20…?": answered as itself, never "I didn\'t catch that" and the ask again', async (t) => {
    const w = await world();
    await w.say('parts for the boiler 43.20 i think');
    const out = await w.say(t);
    expect(out).not.toMatch(/I didn't catch that/);
    expect(out).not.toMatch(/Log £43\.20 on parts for the boiler\? Reply yes or no\.$/);
  });

  it('the let-go line keeps the pence', async () => {
    const w = await world();
    await w.say('parts for the boiler 43.20 i think');
    // (Red at @ff0e1b5c: the line was never said. It goes BEFORE the split's newer question, as every let-go line does (Merge M4 N7).)
    expect(await w.say('ordered dominos 22 split with my flatmate')).toMatch(/^I haven't logged the £43\.20\.\n\/\/\nSplit £22/);
  });

  it.each(['hmm', 'wdym', 'eh'])('"%s" is a try at it: asked again once', async (t) => {
    const w = await world();
    await w.say('parts for the boiler 43.20 i think');
    expect(await w.say(t)).toBe("I didn't catch that.\n\nLog £43.20 on parts for the boiler? Reply yes or no.");
    expect(await w.say('yes')).toMatch(/^Got it, £43\.20/);
  });

  it('ownMessage', () => {
    for (const t of ['ordered dominos 22 split with my flatmate', 'how much have i spent', 'the weather is rubbish today honestly', 'spent 5 on chips']) expect(ownMessage(t), t).toBe(true);
    for (const t of ['hmm', 'wdym', 'what?', 'eh', 'not sure', 'yes', '']) expect(ownMessage(t), t).toBe(false);
  });
});

describe('S3b. the goal being set up: its date in any words, its CANCEL in any case, thanks is never its answer', () => {
  it.each([
    ['make it august instead', 'august'], ['how about march then', 'march'], ['lets say june please', 'june'], ['august then', 'august'],
    ['can we do september', 'september'], ['actually make it christmas', 'christmas'], ['maybe next summer', 'next summer'], ['by may at the latest', 'by may'],
    ['no wait, end of march', 'end of march'], ['change it to april', 'april'],
  ])('"%s" is the date "%s"', (t, core) => { expect(goalDateWords(t, TODAY)).toBe(core); });

  it.each(['make it 500 instead', 'make it smaller', 'cheers love', 'spent 5 on lunch in august', 'how much is that a week', 'yes go'])('"%s" is no date', (t) => {
    expect(goalDateWords(t, TODAY)).toBeNull();
  });

  it.each(['make it august instead', 'how about august then', 'lets say august please', 'august then', 'can we do august'])('"%s" at "By when?" sets the date', async (t) => {
    const w = await world();
    await w.say('save 3000 for a car');
    expect(await w.say(t)).toMatch(/^Car: £3,000 by 1 Aug is \*£\d+ a week\*/);
  });

  it.each(['cancel', 'CANCEL', 'Cancel', 'cancel it'])('"%s" cancels after the goal asked again (L#E1)', async (t) => {
    const w = await world();
    await w.say('save 3000 for a car');
    await w.say('whats the most i spend money on');
    await w.say('yes go'); // "I didn't catch a date…": the goal's own question again
    expect(await w.say(t)).toBe("Okay, I've dropped Car.");
    expect(w.s().flow).toBeUndefined();
  });

  it.each(['cheers love', 'thanks mate', 'nice one', 'lol'])('"%s" at "By when?" is not read as a date', async (t) => {
    const w = await world();
    await w.say('save 3000 for a car');
    expect(await w.say(t)).not.toMatch(/didn't catch a date/);
    expect(w.s().flow?.type).toBe('goal');
  });

  it.each(['Yes please.', 'yes', 'yeah go on', 'sure'])('"%s" at "How much do you want to save?" asks for the amount plainly, once', async (t) => {
    const w = await world();
    await w.say('I would like to save for a holiday to Portugal');
    const out = await w.say(t);
    expect(out).toMatch(/^I need an amount, like £\d+\. How much do you want to save\?$/);
    expect(out).not.toMatch(/Okay 👍|Still setting up/);
    expect(await w.say('600')).toMatch(/^£600 for Holiday to Portugal, got it\. By when\?/);
  });
});

describe('S2c. how to do what Stash does: the words to text, never a no', () => {
  it.each([
    // Terra
    ['what do i need to do to send money', /^Just text it, like "send £20 to Jay"/], ['How do I stop the messages if I go on holiday?', /^Text PAUSE/],
    ['I need to write a letter to my bank', /^I can't write letters, but I can give you the facts for one/],
    // paraphrases
    ['how do i send money to someone', /^Just text it, like "send £20 to Jay"/], ['how can i transfer money to my mate', /^Just text it/],
    ['can i send money with this', /^Just text it/], ['is it possible to send money', /^Just text it/],
    ['how do i pause the texts while im away', /^Text PAUSE/], ['how can i mute the messages for a week', /^Text PAUSE/], ['how do i turn off notifications', /^Text PAUSE/],
    ['can i split bills with you', /^Text it like "split £60 dinner/], ['how do i split a bill', /^Text it like "split/],
    ['how do i add a cash spend', /^Just text what you spent/], ['how do i log my spending', /^Just text what you spent/],
    ['how do i set up a goal', /^Text it like "save £400/], ['how can i remove a spend', /^Name it and say what to do/],
    ['how do i request money from someone', /^Text it like "request £20 from Jay/], ['Could you help me write a complaint to my energy company?', /^I can't write letters/],
  ])('"%s"', async (t, want) => {
    const w = await world();
    const out = await w.say(t);
    expect(out).toMatch(want);
    expect(out).not.toMatch(/cannot|only help/);
  });

  it.each([
    ['can you stop texting me every morning', /^Done, no more morning texts/], ['send £20 to Jay', /./], ['split £60 dinner with Jay and Sam', /./],
  ])('a request is its own step\'s, never a how-to: "%s"', async (t, want) => {
    const w = await world();
    const out = await w.say(t);
    expect(out).toMatch(want);
    expect(out).not.toMatch(/^Just text it|^Text it like|^Text PAUSE/);
  });

  it('every line it names works as written', async () => {
    const w = await world();
    await w.say('spent 12 on lunch');
    expect(await w.say('remove the £12 lunch')).toMatch(/^Removed: £12 on lunch\./);
    await w.say('spent 4 on coffee');
    expect(await w.say('the coffee was £3.50 not £4')).toMatch(/^Changed coffee from £4 to £3\.50\./);
    expect(await w.say('lunch 12')).toMatch(/^Got it, £12 on lunch\./);
  });
});

describe('S2d. a removal with its reason after it is the removal', () => {
  it.each([
    ['undo that lunch i didnt buy it', 'lunch', 'spent a fiver on lunch btw'], ['remove the coffee, it was a mistake', 'coffee', 'spent 4 on coffee'],
    ['delete that coffee i never bought it lol', 'coffee', 'spent 4 on coffee'], ['get rid of the coffee i didnt buy it', 'coffee', 'spent 4 on coffee'],
    ['undo the taxi cos it never happened', 'taxi', 'spent 9 on a taxi'], ['remove the lunch, wrong one', 'lunch', 'spent 6 on lunch'],
    ['take off the coffee, got refunded', 'coffee', 'spent 4 on coffee'],
  ])('"%s"', async (t, thing, first) => {
    const w = await world();
    await w.say(first);
    expect(await w.say(t)).toMatch(new RegExp(`^Removed: £\\d+ on (?:a )?${thing}\\.`));
    expect(w.cash()).toEqual([]);
  });
});
