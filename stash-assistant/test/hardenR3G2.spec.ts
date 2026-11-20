// Hardening round 3, group 2 (rig retest R2, exact texts): the other retest failures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';

afterEach(() => vi.unstubAllEnvs());

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED'];
const MONEY_ONLY = 'I only help with money. Try "what can I spend today?"';
/** The rig's model answered these with replies the guard refused; whatever it says, a money text never gets the off-money line. */
const refusedModels = () => [
  new FakeLlm({ classify: null, reply: "Done, I've logged that for you." }),
  new FakeLlm({ classify: null, reply: 'Here is a little poem about lunch, once upon a time.' }),
];

describe('R3 G2.1: the off-money line never answers a money text (T1 SPEND-8/9, T4 LEAVE-T5, T5 EDGE-18/26)', () => {
  const TEXTS = ['lunch 12', 'spent £12 on lunch and £5 on coffee', 'stop the reminders', 'Bill paid me', 'spent 12.505', 'spent 2,50'];
  for (const [k, make] of [['no model', () => null], ['a refused model reply (action claim)', () => refusedModels()[0]], ['a refused model reply (not money)', () => refusedModels()[1]]] as const) {
    it.each(TEXTS)(`${k}: "%s"`, async (text) => {
      const w = await chat({ switches: SWITCHES, llm: make() });
      const out = await w.say(text);
      expect(out).not.toContain(MONEY_ONLY);
      expect(out.length).toBeGreaterThan(0);
    });
  }

  // Terra fix (20 Nov 2026, T1#2, T1#4, T3#10): "lunch 12" is a thing and a figure, plainly a spend: logged at once (it is undoable), never
  // "Log £12 on lunch? Reply yes or no.".
  it('"lunch 12" is logged at once', async () => {
    const w = await chat({ switches: SWITCHES, llm: refusedModels()[0] });
    const before = w.s().txns.length;
    expect((await w.say('lunch 12'))[0]).toMatch(/^Got it, £12 on lunch/);
    expect(w.s().txns.length).toBe(before + 1);
  });

  // Fix round 3 (item 10): two spends the rules are sure of are both logged, in one reply (never lost, never a guess).
  it('two spends in one text are never lost: both are logged in one reply', async () => {
    const w = await chat({ switches: SWITCHES, llm: refusedModels()[0] });
    const before = w.s().txns.length;
    expect((await w.say('spent £12 on lunch and £5 on coffee'))[0]).toMatch(/^Logged £12 lunch and £5 coffee\./);
    expect(w.s().txns.length).toBe(before + 2);
  });

  it.each(['stop the reminders', 'turn off reminders', 'no more reminders'])('"%s" turns reminders off by rule', async (text) => {
    const w = await chat({ switches: SWITCHES, llm: refusedModels()[0] });
    await w.say('reminders on');
    expect(w.s().flags.subReminders).toBe(true);
    expect(await w.say(text)).toEqual(['No problem. Reply "reminders on" anytime if you change your mind.']);
    expect(w.s().flags.subReminders).toBe(false);
  });

  it('"Bill paid me" asks how much; nothing is saved', async () => {
    const w = await chat({ switches: SWITCHES, llm: refusedModels()[0] });
    const before = JSON.stringify(w.s().txns);
    expect(await w.say('Bill paid me')).toEqual(['How much did Bill pay you? Say "Bill paid me back £10".']);
    expect(JSON.stringify(w.s().txns)).toBe(before);
  });

  // (Terra fix, 20 Nov 2026, T5#15: "spent 12.505" asks about £12.51, logging nothing until the yes.)
  it('"spent 12.505" asks about the figure to the penny and logs nothing yet', async () => {
    const w = await chat({ switches: SWITCHES, llm: refusedModels()[0] });
    const before = w.s().txns.length;
    expect(await w.say('spent 12.505')).toEqual(['Did you mean £12.51? Reply yes or no.']);
    expect(w.s().txns.length).toBe(before);
    expect((await w.say('yes'))[0]).toMatch(/^Got it, £12\.51\./);
  });
  it.each(['spent 2,50'])('"%s" gets the unclear-amount line and logs nothing', async (text) => {
    const w = await chat({ switches: SWITCHES, llm: refusedModels()[0] });
    const before = w.s().txns.length;
    expect(await w.say(text)).toEqual(['I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".']);
    expect(w.s().txns.length).toBe(before);
  });
});

describe('R3 G2.2: "split £90 dinner" keeps its "who with?" open (T2 SPLIT-4/5/7, T4 LEAVE-8)', () => {
  it.each([['Jay', /^Split £90 for dinner: £45 each for you and Jay\./], ['Jay and Sam', /^Split £90 for dinner: £30 each for you, Jay and Sam\./]])('"%s" next finishes the read-back', async (names, want) => {
    const w = await chat({ switches: SWITCHES });
    expect(await w.say('split £90 dinner')).toEqual(['Who are you splitting the £90 with? Say "split £90 dinner with Jay".']);
    expect((await w.say(names))[0]).toMatch(want);
  });
  it.each(['cancel', 'never mind'])('"%s" closes it, never billing', async (text) => {
    const w = await chat({ switches: SWITCHES });
    await w.say('split £90 dinner');
    expect(await w.say(text)).toEqual(['Okay, dropped that.']);
    expect(w.s().splitAsk).toBeUndefined();
  });
  it('with a set-up question waiting (jay), "Jay" still finishes the split, never the set-up question', async () => {
    const w = await chat({ persona: 'jay', keepQuestions: true, switches: SWITCHES });
    const rules = JSON.stringify(w.s().rules);
    await w.say('split £60 dinner');
    expect((await w.say('Jay'))[0]).toMatch(/^Split £60 for dinner: £30 each for you and Jay\./);
    expect(JSON.stringify(w.s().rules)).toBe(rules);
  });
});

describe('R3 G2.3: undo straight after a repayment takes the repayment back (T2 SPLIT-16)', () => {
  it.each(['Jay paid me', 'Jay paid me back £10'])('"%s" then "undo": what Jay owes is back, the lunch stays', async (paid) => {
    const w = await chat({ switches: SWITCHES });
    await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
    await w.say('spent £12 on lunch');
    const lunch = w.s().txns.length;
    await w.say(paid);
    expect(await w.say('undo')).toEqual(['Jay owes £20 for dinner again.']);
    expect(w.s().txns.length).toBe(lunch);
    expect(await w.say('who owes me')).toEqual(['Owed to you: Jay £20 for dinner, Priya £20 for dinner.']);
  });
});

describe('R3 G2.4: NOT ME and private mode with the passkey switch off (T5 SEC-5)', () => {
  it('"private mode on" gets one fixed line, never a claim it was done', async () => {
    const w = await chat({ switches: SWITCHES, llm: new FakeLlm({ classify: null, reply: "Private mode's on now. What about your money?" }) });
    expect(await w.say('private mode on')).toEqual(["Private mode isn't available yet, so nothing has changed. Text help to see what I can do."]);
  });
  it('then "NOT ME" gives the Phase B rule reply and undoes nothing', async () => {
    const w = await chat({ switches: SWITCHES.filter((f) => f !== 'SEND_MONEY_ENABLED') });
    await w.say('spent £12 on lunch');
    const n = w.s().txns.length;
    await w.say('private mode on');
    expect(await w.say('NOT ME')).toEqual(["There's nothing recent on your Stash to undo. Say HELP to see what I can do."]);
    expect(w.s().txns.length).toBe(n);
  });
});

describe('R3 G2.6: a long text ending in a spend (T5 EDGE-2)', () => {
  it('1,578 a characters then " spent 12 on lunch" is asked about, never logged with the filler as its label', async () => {
    const w = await chat({ switches: SWITCHES });
    const before = w.s().txns.length;
    expect(await w.say(`${'a'.repeat(1578)} spent 12 on lunch`)).toEqual(['Did you spend £12 on lunch? Reply yes or no.']);
    expect(w.s().txns.length).toBe(before);
    expect((await w.say('yes'))[0]).toMatch(/^Got it, £12 on lunch/);
    expect(w.s().txns.at(-1)!.amount).toBe(-1200);
    expect(JSON.stringify(w.s().txns.at(-1))).not.toMatch(/aaaa/);
  });
  it('"no" logs nothing', async () => {
    const w = await chat({ switches: SWITCHES });
    const before = w.s().txns.length;
    await w.say(`${'so anyway '.repeat(20)}and then I spent 12 on lunch`);
    expect(await w.say('no')).toEqual(["OK, I haven't saved anything."]);
    expect(w.s().txns.length).toBe(before);
  });
  it('a short spend is logged as before', async () => {
    const w = await chat({ switches: SWITCHES });
    expect((await w.say('spent 12 on lunch'))[0]).toMatch(/^Got it, £12 on lunch/);
  });
});

describe('R3 G2.7: a bare "." or emoji (T5 EDGE-1)', () => {
  it.each(['.', '🙂', '...'])('"%s" gets one friendly line, never a budget figure from a model', async (text) => {
    const llm = new FakeLlm({ classify: null, reply: "£32 to spend today, £197 left this week. What's up?" });
    const w = await chat({ switches: SWITCHES, llm });
    // (Terra stress test, 20 Nov 2026: the help pointer is gone from these lines; the old wording was the finding.)
    expect(await w.say(text)).toEqual([text === '🙂' ? '👍' : "I'm here. Tell me what you need."]);
    expect(llm.replyCalls).toHaveLength(0);
  });
});

describe('R3 G2.8: the time zone for a person in a country with several zones (T3 HOME-3)', () => {
  const settled = async () => {
    const w = await chat({ switches: SWITCHES });
    await w.say('I live in Canada');
    await w.say('what can I spend today'); // the time question lapses: what follows is said any time, not as its answer
    return w;
  };
  it.each([['my time zone is Pacific', 'America/Vancouver'], ["I'm on Pacific time", 'America/Vancouver'], ["I'm in Vancouver", 'America/Vancouver'], ["I'm based in Toronto", 'America/Toronto']])('"%s" saves the zone', async (text, tz) => {
    const w = await settled();
    expect((await w.say(text))[0]).toMatch(/^Got it, I'll use \w+ time\.$/);
    expect(w.s().profile.homeTz).toBe(tz);
  });
  it.each(["I'm in a meeting", "I'm in debt", "I'm in London"])('"%s" is not a zone', async (text) => {
    const w = await settled();
    await w.say(text);
    expect(w.s().profile.homeTz).toBeUndefined();
  });
  it('a person in the UK (one zone) is told UK time stays', async () => {
    const w = await chat({ switches: SWITCHES });
    await w.say("I'm in Vancouver");
    expect(w.s().profile.homeTz).toBeUndefined();
  });
});

describe('R3 G2.9: "until" a day that has passed (T3 RUN-3)', () => {
  it.each(["I've got £120 until last Friday", "I've got £120 till last week"])('"%s" asks for a future day, never a past spend', async (text) => {
    const w = await chat({ switches: SWITCHES });
    const before = w.s().txns.length;
    const out = await w.say(text);
    expect(out).toEqual(['That day has already passed. Which day should the £120 last until? Say it like "I\'ve got £120 until the 15th".']);
    expect(w.s().txns.length).toBe(before);
  });
  it('"I spent £120 last Friday" is still not counted as today', async () => {
    const w = await chat({ switches: SWITCHES });
    expect((await w.say('I spent £120 last Friday'))[0]).not.toMatch(/last until/);
  });
});

describe('R3 G2.10: removing a budget that is not there (T3 BANK-4)', () => {
  it('"remove the gym budget" with no plan says so plainly, never a menu', async () => {
    const w = await chat({ switches: SWITCHES });
    expect(await w.say('remove the gym budget')).toEqual(['There\'s no gym budget. Text "build my budget from my spending" to make budgets.']);
  });
  it('with a plan saved, it names the budgets there are', async () => {
    const w = await chat({ switches: SWITCHES });
    await w.say('build my budget from my spending'); await w.say('yes');
    const names = w.s().categoryPlan!.targets.map((t) => t.category.toLowerCase());
    expect(await w.say('remove the gym budget')).toEqual([`There's no gym budget. Your budgets are ${names.join(', ')}. Text "how's ${names[0]}" to see one.`]);
    expect(await w.say(`delete the ${names[0]} budget`)).toEqual([`I can't remove just the ${names[0]} budget yet, so it stays. Text "how's ${names[0]}" to see it.`]);
    expect(w.s().categoryPlan!.targets.length).toBe(names.length);
  });
  it('with budgets off, it points to the week', async () => {
    const w = await chat({ switches: DEMO_SWITCHES });
    expect(await w.say('remove the gym budget')).toEqual(['There\'s no gym budget. I keep one amount for your week: text "how am I doing" to see it.']);
  });
});
