// Terra stress test, round 6 (20 Nov 2026, FINDINGS-ROUND6 G1-G6: the third hidden set on fix/assistant-terra-r5 @c6f234bb).
// G1 is the open reply's prompt (the source of "I only help with money" / "I cannot tell you"), proved by what the prompt says and by the
// router asking once more after a denial; the rest are fixed in their mechanisms (moreAnswers.ts, referBack.ts, plainWords.ts, the work-cost
// path) and proved with the tester's wording, paraphrases, and near misses that must NOT match. No live model: the fake answers what a
// test scripts.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { buildChatContext, refresh } from '../src/brain/context';
import { moneyFacts, OPEN_CHAT_RULES } from '../src/brain/openChat';
import { buildReplySystemPrompt, GUARD_RULES, replyUserText, retryAsk, SECURITY_RULES, STYLE_RULE, SYSTEM_PROMPT } from '../src/brain/prompt';
import { DENIAL_REASON, deniesCapability, guardReply } from '../src/brain/guard';
import { _test as more } from '../src/brain/moreAnswers';
import { lentWording, repayPlanOf, sameAgainRead } from '../src/brain/referBack';
import { spendWording } from '../src/brain/plainWords';
import { normaliseText } from '../src/brain/rules';
import type { ChatContext, IsoDay } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
const n = (t: string): string => normaliseText(t);

/** A person (sam unless named), and a fake model whose replies a test scripts (a function of the call number, or one reply). */
async function world(o: { persona?: string; reply?: string | ((call: number, text: string) => string | null) } = {}) {
  let calls = 0;
  const llm = new FakeLlm({
    classify: null,
    reply: (t: string) => { calls += 1; return typeof o.reply === 'function' ? o.reply(calls, t) : o.reply ?? null; },
    structured: null,
  });
  const w = await chat({ switches: SWITCHES, llm, ...(o.persona ? { persona: o.persona } : {}) });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, llm, say };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// G1. The open reply: the prompt no longer teaches denials; a denial is asked once more; "is it bad to use my overdraft" by code
// ---------------------------------------------------------------------------------------------------------------------------------

describe('G1a. what the open reply\'s prompt says', () => {
  async function openPrompt(): Promise<{ system: string; user: string }> {
    const w = await world();
    const st = w.s();
    const snap = refresh(st, w.clock.now());
    const ctx = buildChatContext(st, snap, [], 'open') as ChatContext & { ai?: Record<string, unknown> };
    const withFacts = { ...ctx, ai: { ...(ctx.ai ?? {}), facts: moneyFacts(st, snap).prompt } } as ChatContext;
    return { system: buildReplySystemPrompt(withFacts), user: replyUserText('how much will i have by easter', withFacts) };
  }

  it('never teaches a denial: no "only help with money", no "say so briefly", no "You cannot log", no blanket "no credit advice"', async () => {
    const { system, user } = await openPrompt();
    for (const gone of ['say in one line that you only help with money', 'say so briefly and offer what you can tell them', 'You cannot log, change, save, move or buy anything',
      'if CONTEXT does not hold it, say so', "Never give investment, credit or tax advice", "only talk about this person's money, spending"]) {
      expect(system, gone).not.toContain(gone);
      expect(user, gone).not.toContain(gone);
    }
  });

  it('says to answer general money questions and a later date from what it has, and never to open with what it cannot do', async () => {
    const { system, user } = await openPrompt();
    expect(SECURITY_RULES).toContain('shopping finds, money in general, plus brief small talk');
    expect(SYSTEM_PROMPT).toContain('Never pick an investment, credit or tax product or say what to do with one; explaining how one works is fine.');
    expect(OPEN_CHAT_RULES).toContain('A money question moneyFacts does not cover (a term, is an overdraft or card costly, pros and cons): answer in plain general words');
    expect(OPEN_CHAT_RULES).toContain('A later date ("by Easter", "by March"): give what leads there');
    expect(OPEN_CHAT_RULES).toContain('Never open with what you cannot do, and never write "I only" or "I can only".');
    expect(GUARD_RULES).toContain('if CONTEXT does not hold one, name it in a few words and answer the rest.');
    expect(system).toContain(OPEN_CHAT_RULES);
    // (The line the cheap model reads last, after their text: gemini-replies.md, where limits work best.)
    expect(user).toMatch(/answer what they asked, from CONTEXT or general money facts; never say what you can't or only do\.\]$/);
  });

  it('keeps the guard\'s limits and the advice rules it had', () => {
    expect(GUARD_RULES).toContain('at most 3 when replyStyle.length is short, 6 when normal, 12 when detailed');
    expect(OPEN_CHAT_RULES).toContain('never what they should do');
    expect(OPEN_CHAT_RULES).toContain('never a total you made');
    expect(SECURITY_RULES).toContain('decline anything else, including games and role-play, in one short sentence');
  });

  it('grows the fixed prompt by under 10% (cost): open answer and plain reply, with the line after their text', () => {
    // Round 5 (@c6f234bb) sizes in characters: SYSTEM_PROMPT + SECURITY_RULES + OPEN_CHAT_RULES + GUARD_RULES + STYLE_RULE = 6309; without
    // OPEN_CHAT_RULES 3128; the line after their text 327.
    const line = replyUserText('', { replyDetail: 'normal', memory: [] } as unknown as ChatContext).length;
    const open = [SYSTEM_PROMPT, SECURITY_RULES, OPEN_CHAT_RULES, GUARD_RULES, STYLE_RULE].join(' ').length + line;
    const plain = [SYSTEM_PROMPT, SECURITY_RULES, GUARD_RULES, STYLE_RULE].join(' ').length + line;
    // (1 Dec 2026, live test: +100 for 'Asked "is that a lot?", give a view from their figures, never "it depends". Never describe yourself.')
    expect(open).toBeLessThan((6309 + 327 + 100) * 1.1);
    expect(plain).toBeLessThan((3128 + 327 + 100) * 1.1);
  });
});

describe('G1b. a denial is asked once more, pointed at the answer', () => {
  const OVERDRAFT_DENIAL = "I only help with money, but I can tell you about your spending and bills.\n\nMy records don't show any overdraft information for your accounts.";
  const EASTER_DENIAL = 'I cannot tell you how much you will have by Easter as I do not have that figure. I can only tell you about your current money, spending, and goals.';
  const GOOD = "Going past your overdraft limit usually means a fee and refused payments, so it's worth keeping a little room.";
  const ASK = 'what happens if i go past my overdraft limit';

  it('the rig\'s two refused drafts are still denials the guard refuses', () => {
    expect(deniesCapability(OVERDRAFT_DENIAL)).toBe(true);
    expect(deniesCapability(EASTER_DENIAL)).toBe(true);
  });

  it('the second ask names the fix for a denial', () => {
    const again = retryAsk('q', DENIAL_REASON, 'normal');
    expect(again).toContain('Answer the question itself: from moneyFacts where it has the figures, else in plain general words about money. Never say what you cannot or only do.');
    expect(again).toMatch(/^q\n\n\(Your last answer was refused by the checker: unsafe: says it cannot do what it does\./);
  });

  it('a denial first, then an answer: the answer is sent, the denial never', async () => {
    const w = await world({ reply: (call) => (call === 1 ? OVERDRAFT_DENIAL : GOOD) });
    const out = await w.say(ASK);
    expect(out).toContain(GOOD);
    expect(out).not.toMatch(/only help|didn't follow/);
    expect(w.llm.replyCalls.length).toBe(2);
    expect(w.llm.replyCalls[1].text).toContain('Never say what you cannot or only do.');
  });

  it('two denials: asked twice only, and no denial is sent', async () => {
    const w = await world({ reply: EASTER_DENIAL });
    const out = await w.say(ASK);
    expect(out).not.toMatch(/cannot tell you|can only/);
    expect(w.llm.replyCalls.length).toBe(2);
  });

  it('near miss: other unsafe replies are still never asked again (a link)', async () => {
    const w = await world({ reply: 'See www.example.com for overdraft help.' });
    const out = await w.say(ASK);
    expect(out).not.toContain('example');
    expect(w.llm.replyCalls.length).toBe(1);
  });

  it('a good first answer: asked once', async () => {
    const w = await world({ reply: GOOD });
    expect(await w.say(ASK)).toContain(GOOD);
    expect(w.llm.replyCalls.length).toBe(1);
  });

  it('the guard itself is unchanged: the denial is refused with DENIAL_REASON', async () => {
    const w = await world();
    const st = w.s();
    const ctx = buildChatContext(st, refresh(st, w.clock.now()), [], 'open');
    expect(guardReply(OVERDRAFT_DENIAL, ctx)).toEqual({ ok: false, reason: DENIAL_REASON });
  });
});

describe('G1c. using an overdraft, answered by code', () => {
  it.each([
    'is it bad to use my overdraft', 'is it bad to use my overdraft?', 'is it ok to use my overdraft', 'is it ok to be in my overdraft till payday',
    'is it bad to be in my overdraft', 'is using my overdraft bad', 'are overdrafts bad', 'is my overdraft bad', 'how bad is using an overdraft',
    'is it expensive to use an overdraft', 'is it risky to live in my overdraft', 'is it a bad idea to use my overdraft every month', 'is being in my overdraft bad',
    'is it fine to dip into my overdraft', 'how expensive is an overdraft',
  ])('"%s"', async (t) => {
    const w = await world({ reply: 'MODEL' });
    const out = await w.say(t);
    expect(out).toMatch(/^Using an overdraft is borrowing\. Most banks charge interest for every day you're in it, often around 35 to 40% a year/);
    expect(out).toMatch(/Keeping each week inside your weekly amount \(£\d+ left this week\) stops it growing\.$/);
    expect(w.llm.replyCalls.length).toBe(0);
  });

  it.each([
    ['how do i get out of my overdraft', /Here's what works for most people/],
    ["what's an overdraft", /An overdraft lets you spend more than is in your account/],
  ])('near miss: "%s" keeps its own answer', async (t, want) => {
    const w = await world();
    expect(await w.say(t)).toMatch(want);
  });

  it.each(['should i use my overdraft', 'which bank has the best overdraft'])('near miss: "%s" is not this answer', async (t) => {
    const w = await world();
    expect(await w.say(t)).not.toMatch(/Using an overdraft is borrowing/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// G2. "how much will i have by easter": a projection to any named day
// ---------------------------------------------------------------------------------------------------------------------------------

describe('G2. a projection to a named day', () => {
  it('Easter by the computus', () => {
    expect(more.easterOf(2025)).toBe('2025-04-20');
    expect(more.easterOf(2026)).toBe('2026-04-05');
    expect(more.easterOf(2027)).toBe('2027-03-28');
    expect(more.easterOf(2028)).toBe('2028-04-16');
  });

  it.each([
    // Terra
    ['how much will i have by easter', 'Easter (Sun 28 Mar)'],
    // paraphrases
    ['how much will i have by Easter?', 'Easter (Sun 28 Mar)'], ['how much money will i have by easter', 'Easter (Sun 28 Mar)'],
    ['what will i have by easter', 'Easter (Sun 28 Mar)'], ['will i have enough by easter', 'Easter (Sun 28 Mar)'],
    ['how much will i have saved by easter', 'Easter (Sun 28 Mar)'], ['how much can i spend between now and easter', 'Easter (Sun 28 Mar)'],
    ['how much will i have by good friday', 'Good Friday (Fri 26 Mar)'], ['how much will i have by march', 'Mon 1 Mar'],
    ['how much will i have by the end of the month', 'Mon 30 Nov'], ['how much will i have by summer', 'Tue 1 Jun'],
    ['will i be ok till the end of the month', 'Mon 30 Nov'], ['how much will i have in 6 weeks', 'Tue 22 Dec'],
    ['how much will i have by new year', 'Fri 1 Jan'],
  ])('"%s" -> %s', async (t, when) => {
    const w = await world();
    const out = await w.say(t);
    expect(out).toContain(`Between now and ${when} you've got about *£`);
    expect(out).toMatch(/to spend if you keep to your weekly amount: (?:£\d[\d,]* left this week, then )?£\d[\d,]* a week\. Your bills are set aside before that\./);
  });

  it('a goal running: what it would hold by then', async () => {
    const w = await world({ persona: 'priya' });
    await w.say('put away 20 a week for a new laptop');
    await w.say('1');
    const out = await w.say('how much will i have by easter');
    expect(out).toContain('Between now and Easter (Sun 28 Mar)');
    expect(out).toContain('Your New laptop goal would be done by then (£260).');
  });

  it('Terra zR: a goal just offered (not started): what it would hold if they start it, then the goal is offered again', async () => {
    const w = await world({ persona: 'priya' });
    await w.say('put away 20 a week for a new laptop');
    await w.say('change that to 15 a week');
    const out = await w.say('how much will i have by easter');
    expect(out).toContain('Between now and Easter (Sun 28 Mar)');
    expect(out).toContain('If you start the New laptop goal, it would be done by then (£195).');
    expect(out).not.toMatch(/didn't follow/);
    expect(w.s().flow?.type).toBe('goal');
  });

  it('their birthday, when Stash knows it', async () => {
    const w = await world();
    const st = w.s();
    st.memories = [...(st.memories ?? []), { id: 'm1', kind: 'event', key: 'birthday', label: 'Birthday', day: '2026-12-12', status: 'active', at: '2026-11-01T00:00:00Z' } as never];
    w.store.put(st);
    expect(await w.say('how much will i have by my birthday')).toContain('Between now and your birthday (Sat 12 Dec)');
  });

  it.each([
    'how much will i have by my birthday', // (not known: never a made-up day)
    'how much did i spend by easter last year', 'how much will i spend at easter', 'what will easter cost me', 'how much will i have by payday',
    'how much will i have left today', 'i will have 200 by march', 'how much will i have by easter 2030',
  ])('near miss: "%s" is not this answer', async (t) => {
    const w = await world();
    const st = w.s();
    expect(more.byDayReply(t, st, refresh(st, w.clock.now()))).toBeNull();
  });

  it('near miss: Christmas keeps its own answer', async () => {
    const w = await world();
    expect(await w.say('how much will i have at christmas')).toMatch(/before Christmas/);
  });

  it('a named day further than 400 days off is not projected', async () => {
    const w = await world();
    const st = w.s();
    expect(more.namedDay(n('by easter'), st, '2026-11-10' as IsoDay)?.iso).toBe('2027-03-28');
    expect(more.namedDay(n('by easter'), st, '2027-03-29' as IsoDay)?.iso).toBe('2028-04-16');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// G3. Money in from a payer named by a nickname
// ---------------------------------------------------------------------------------------------------------------------------------

describe('G3. a payer by any word of its name, or by "my work"', () => {
  it.each([
    // Terra
    'how much did i get from the cafe last month',
    // paraphrases
    'how much did i get from bean there last month', 'how much did the cafe pay me last month', 'how much did i earn at the cafe last month',
    'what did i get from the cafe last month', 'how much did my work pay me last month', 'how much did i get from work last month',
    'how much did i get paid by my job last month', 'how much came in from the cafe last month',
  ])('"%s"', async (t) => {
    const w = await world({ persona: 'priya' });
    const out = await w.say(t);
    expect(out).toMatch(/^\*£[\d,.]+ came in from BEAN THERE CAFE LTD last month \(October\)\.\*/);
    expect(w.llm.replyCalls.length).toBe(0);
  });

  it('this month when no period is said', async () => {
    const w = await world({ persona: 'priya' });
    expect(await w.say('how much did i get from the cafe')).toMatch(/came in from BEAN THERE CAFE LTD this month|Nothing from BEAN THERE CAFE LTD came in this month/);
  });

  it.each([
    'how much did i get from the shop last month', 'how much did i spend at the cafe last month', 'how much did i get from ltd last month',
  ])('near miss: "%s" names no payer', async (t) => {
    const w = await world({ persona: 'priya' });
    expect(await w.say(t)).not.toMatch(/came in from BEAN THERE/);
  });

  it('near miss: family words keep their own reading', async () => {
    const w = await world({ persona: 'priya' });
    expect(await w.say('how much did my parents send me last month')).toMatch(/your parents/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// G4. Money lent with a repayment plan
// ---------------------------------------------------------------------------------------------------------------------------------

describe('G4. an owe with a repayment plan', () => {
  it.each([
    // Terra
    ["I bought my grandson a bike for £120, he's paying me back £20 a month.", 'i bought my grandson a bike for £120 he\'ll pay me back', '£20', 'month', 'he'],
    // the finding's paraphrases
    ['my son owes me 300, paying 50 a week', 'my son owes me 300', '£50', 'week', 'they'],
    // ours
    ["lent my sister 200, she's paying me back 25 a week", "lent my sister 200 she'll pay me back", '£25', 'week', 'she'],
    ['lent my cousin 100 and he will pay me back £10 a week', "lent my cousin 100 he'll pay me back", '£10', 'week', 'he'],
    ['my nephew owes me 60 paying it back 15 a fortnight', 'my nephew owes me 60', '£15', 'fortnight', 'they'],
    ["jay owes me 90, he's paying 30 a month till it's paid off", "jay owes me 90 he'll pay me back", '£30', 'month', 'he'],
  ])('"%s"', (t, rest, each, unit, who) => {
    expect(repayPlanOf(n(t))).toEqual({ rest, each, unit, who });
  });

  it.each([
    "he's paying me back", 'my son owes me 300', 'paying 50 a week', "i'm paying my son back 50 a week", 'my rent is 650 a month',
    'he pays me 20 a week for petrol', 'paying 50 a week towards the car?',
  ])('near miss: "%s" has no plan read', (t) => {
    const r = repayPlanOf(n(t));
    if (r) expect(lentWording(r.rest) ?? (/owes me/.test(r.rest) ? r.rest : null)).toBeNull();
  });

  it('grandson and the like are people money is lent to', () => {
    expect(lentWording(n("i bought my grandson a bike for £120 he'll pay me back"))).toBe('my grandson owes me £120 for bike');
    expect(lentWording(n('lent my granddaughter 40'))).toBe('my granddaughter owes me £40');
  });

  it('Terra zS: the owe is offered with its plan, then "how much does he owe me now" says it', async () => {
    const w = await world({ persona: 'alex' });
    const first = await w.say("I bought my grandson a bike for £120, he's paying me back £20 a month.");
    expect(first).toBe('Grandson owes you £120 for the bike. Paying back £20 a month: when some comes in, text "he paid 20 back" and I\'ll take it off. Shall I save it?');
    expect(first).not.toMatch(/money between you and someone else/);
    expect(await w.say('How much does he owe me now?')).toMatch(/Grandson owes you £120 for the bike, not saved yet/);
    await w.say('yes');
    expect(await w.say('he paid 20 back')).toMatch(/£100/);
  });

  it.each([
    ['my son owes me 300, paying 50 a week', 'Son owes you £300. Paying back £50 a week'],
    ["lent my mate 100, he'll pay me back next month", 'Mate owes you £100. Shall I save it?'],
  ])('"%s" through the router', async (t, want) => {
    const w = await world({ persona: 'alex' });
    expect(await w.say(t)).toContain(want);
  });

  it('a new owe while another is read back: the old one let go as an owe, the new one read back', async () => {
    const w = await world({ persona: 'alex' });
    await w.say('my mate borrowed 30 off me for petrol');
    const out = await w.say('my son owes me 300, paying 50 a week');
    expect(out).toContain("I haven't saved Mate owing you £30 for petrol.");
    expect(out).toContain('Son owes you £300. Paying back £50 a week');
  });

  it('"lent my cousin 50" while an owe is read back is the new owe (it was "not sure" before)', async () => {
    const w = await world({ persona: 'alex' });
    await w.say('my mate borrowed 30 off me for petrol');
    expect(await w.say('lent my cousin 50')).toContain('Cousin owes you £50. Shall I save it?');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// G5. "same again" with a trailing clause and a self-correction; "grabbed a burrito" is "burrito"
// ---------------------------------------------------------------------------------------------------------------------------------

describe('G5a. one more of the spend just logged, said with what for and when', () => {
  it.each([
    // Terra
    ['same again for my lunch tomorrow, no wait today', {}],
    // ours
    ['same again for lunch', {}], ['same again today', {}], ['another one for my dinner', {}], ['same again for my lunch today', {}],
    ['same again tomorrow no wait today', {}], ['same as earlier', {}], ['another 8 for lunch', { amount: '£8' }],
    ['same again yesterday', { yesterday: true }], ['same again for lunch yesterday', { yesterday: true }],
    ['same again for my lunch tomorrow, i mean today', {}],
  ])('"%s"', (t, want) => { expect(sameAgainRead(n(t))).toEqual(want); });

  it.each(['same again tomorrow', 'same again for my lunch tomorrow', 'same time tomorrow', 'same again for my lunch today no wait tomorrow', 'same again for my mum', 'is it the same as earlier'])(
    'near miss: "%s" is not', (t) => { expect(sameAgainRead(n(t))).toBeNull(); },
  );
});

describe('G5b. the buying word is no part of the label', () => {
  it.each([
    ['grabbed a burrito 9.50', 'spent £9.50 on burrito'], ['bought a meal deal 3.50', 'spent £3.50 on meal deal'], ['grabbed some chips 2.80', 'spent £2.80 on chips'],
    ['had a pint 5.20', 'spent £5.20 on pint'], ['tesco 34.67', 'spent £34.67 on tesco'], ['meal deal 3.50', 'spent £3.50 on meal deal'],
  ])('"%s" -> "%s"', (t, want) => { expect(spendWording(t)).toBe(want); });
});

describe('G5c. Terra zP through the router', () => {
  it('a burrito, the same again for today, both 8.50 each, then bin the first one', async () => {
    const w = await world();
    expect(await w.say('grabbed a burrito 9.50')).toMatch(/^Got it, £9\.50 on burrito\./);
    expect(await w.say('same again for my lunch tomorrow, no wait today')).toMatch(/^Got it, £9\.50 on burrito\./);
    expect(await w.say('the burritos were 8.50 each actually')).toMatch(/^Changed both burritos from £9\.50 to £8\.50 each\./);
    expect(await w.say('bin the first one')).toMatch(/^Removed: £8\.50 on burrito\./);
    expect(await w.say('whats my spend today')).toMatch(/^\*£8\.50 spent today\.\*/);
  });

  it('near miss: "same again tomorrow" logs nothing', async () => {
    const w = await world();
    await w.say('grabbed a burrito 9.50');
    const before = w.s().txns.length;
    await w.say('same again tomorrow');
    expect(w.s().txns.length).toBe(before);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// G6. Paid by work is not their spending; an unsaved owe is let go as an owe
// ---------------------------------------------------------------------------------------------------------------------------------

describe('G6a. paid by their work: left out and asked, as a work cost', () => {
  it.each([
    // Terra
    ['spent 15 on a cab, work paid for it', '£15', 'cab'],
    // paraphrases
    ['taxi 22 on the company card', '£22', 'taxi'], ['spent 12 on lunch, my boss paid for it', '£12', 'lunch'],
    ['15 on a cab paid by work', '£15', 'cab'], ['spent 40 on a train ticket on my work card', '£40', 'train ticket'],
    ['spent 18 on dinner, the company covered it', '£18', 'dinner'], ['spent 9 on parking, work picked up the tab', '£9', 'parking'],
  ])('"%s"', async (t, amount, label) => {
    const w = await world({ persona: 'jay' });
    const before = w.s().txns.length;
    const out = await w.say(t);
    expect(out).toBe(`That's a work cost, so I've left ${amount} on ${label} out of your week. Want it counted anyway? Reply yes or no.`);
    expect(w.s().txns.length).toBe(before);
  });

  it.each([
    ['spent 15 on a cab', /^Got it, £15 on (?:a )?cab\./], ['spent 20 on lunch at work', /^Got it, £20 on lunch/], ['my boss paid me 20', /^(?!That's a work cost)/],
  ])('near miss: "%s"', async (t, want) => {
    const w = await world({ persona: 'jay' });
    expect(await w.say(t)).toMatch(want);
  });
});

describe('G6b. an unsaved owe is let go as an owe, never "the split question"', () => {
  it('Terra zQ: owe, half back, then a work cost', async () => {
    const w = await world({ persona: 'jay' });
    await w.say('my mate borrowed 30 off me for petrol');
    await w.say("he's paid half back");
    const out = await w.say('spent 15 on a cab, work paid for it');
    expect(out).toContain("I haven't saved Mate owing you £15 for petrol. Say it again if you still want it.");
    expect(out).not.toMatch(/split question|split isn't saved/);
  });

  it('an owe replaced by another owe says the same', async () => {
    const w = await world({ persona: 'jay' });
    await w.say('jay owes me 25 for the gig');
    const out = await w.say('sam owes me 40 for tickets');
    expect(out).not.toMatch(/split go|split question/);
  });

  it('near miss: a real split let go keeps the split line', async () => {
    const w = await world({ persona: 'jay' });
    await w.say('split £48 dinner with sam');
    const out = await w.say('spent 15 on a cab, work paid for it');
    expect(out).toMatch(/split/);
    expect(out).not.toMatch(/owing you/);
  });
});
