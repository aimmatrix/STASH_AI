// Terra stress test, round 7 (20 Nov 2026, FINDINGS-ROUND7 @ff4fb294): general money questions never reached the open answer. The live
// transcripts (retest-zX, retest-zY) showed each one diverted: "direct debit" read as this week's bills, the card menu, the week's
// figures, "I can't work that one out", the "Try ..." line and the can't-advise line. Most of those were the router's fallbacks after the
// guard refused the model's GENERAL answer (it named a credit card, gave a rule of thumb's percentages or "three to six months", said
// "credit score" (read as a score, £20), or "it's best to pay on time"). Proved here with the fake model: a 34-row paraphrase table that
// must reach the open answer and nothing else, whatever the model's classify read; the guard's general mode; the fallback; and near
// misses that must stay with code. No live model.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { buildChatContext, refresh } from '../src/brain/context';
import { guardReply } from '../src/brain/guard';
import { CLASSIFY_PROMPT, QUESTION_PROMPT, retryAsk } from '../src/brain/prompt';
import { dropClosingOffer, generalMoneyAsk, typedNumbers } from '../src/brain/generalAsk';
import { GENERAL_MISS } from '../src/copy/openChat';
import type { ChatContext, IntentResult } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
const GENERAL = 'Here is how that works for most people, in plain words.';

/** What the model's two reads may say (none; "other" then week_status; the card command; "other" then help): none may divert it. */
const READS: Record<string, { question: IntentResult | null; classify: IntentResult | null }> = {
  'no read': { question: null, classify: null },
  'other, then week_status': { question: { intent: { type: 'unknown' }, confidence: 0.8, source: 'llm', other: true }, classify: { intent: { type: 'week_status' }, confidence: 0.9, source: 'llm' } },
  'the card command': { question: { intent: { type: 'unknown' }, confidence: 0.9, source: 'llm', command: 'what do i owe on my credit card' }, classify: { intent: { type: 'unknown' }, confidence: 0.9, source: 'llm', command: 'what do i owe on my credit card' } },
  'other, then upcoming_bills': { question: { intent: { type: 'unknown' }, confidence: 0.8, source: 'llm', other: true }, classify: { intent: { type: 'upcoming_bills' }, confidence: 0.9, source: 'llm' } },
};

/** A person (sam unless named) and a fake model: its reads as scripted, its replies a function of the call number (or one reply). */
async function world(o: { persona?: string; read?: keyof typeof READS; reply?: string | null | ((call: number) => string | null) } = {}) {
  let calls = 0;
  const read = READS[o.read ?? 'no read'];
  const llm = new FakeLlm({
    classify: (_t: string, ctx: ChatContext) => ((ctx as { ai?: { topic?: string } }).ai?.topic === 'question' ? read.question : read.classify),
    reply: () => { calls += 1; return typeof o.reply === 'function' ? o.reply(calls) : o.reply === undefined ? GENERAL : o.reply; },
    structured: null,
  });
  const w = await chat({ switches: SWITCHES, llm, ...(o.persona ? { persona: o.persona } : {}) });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, llm, say };
}

// The tester's ten (retest-zX, retest-zY), then 24 of our own.
const TESTER = [
  'what happens if i go past my overdraft limit', 'what happens if i miss a direct debit', 'is klarna worse than a credit card',
  'whats the catch with 0% credit cards', 'how does interest on an overdraft work', 'can a late payment hurt my credit score',
  'whats a good amount to have in an emergency fund', 'whats the 50 30 20 rule',
];
/** The tester's other two, which were answered live and are about their own money: still the open answer, read as before. */
const TESTER_OWN = ['is it ok to dip into my savings for christmas presents', 'should i be worried about my spending'];
const OURS = [
  'what happens if i miss a credit card payment', 'what happens if my direct debit bounces', 'what would happen if i went overdrawn',
  'how does compound interest work', 'how do credit scores work', 'how is apr worked out', 'whats the difference between a credit score and a credit report',
  'is buy now pay later bad for your credit', 'are 0% balance transfers worth it', 'does klarna affect your credit score',
  'will checking my credit score lower it', 'how long does a missed payment stay on your credit file', 'how much should i keep in an emergency fund',
  'how many months of savings should i have for emergencies', 'whats the catch with buy now pay later', 'why do banks charge interest on overdrafts',
  'what are the pros and cons of a credit card', 'what does the minimum payment on a credit card mean', 'how does inflation affect savings',
  'can paying rent late hurt my credit rating', 'quick question, what happens if i miss a council tax payment', 'ok so what happens if i only pay the minimum on my card',
  'is clearpay the same as klarna', 'whats the point of a direct debit', 'how much savings should i have in an emergency fund',
];

describe('R7a. the paraphrase table: a general money question is the open answer\'s, and nothing else answers', () => {
  it('has 30+ rows', () => expect(TESTER.length + TESTER_OWN.length + OURS.length).toBeGreaterThanOrEqual(30));

  it.each([...TESTER, ...OURS])('"%s" is a general question (generalMoneyAsk)', (t) => {
    expect(generalMoneyAsk(t)).toBe(true);
  });

  for (const read of Object.keys(READS) as (keyof typeof READS)[]) {
    it.each([...TESTER, ...OURS])(`"%s" (${read}): the open answer, once, before any model read`, async (t) => {
      const w = await world({ read });
      const out = await w.say(t);
      expect(out).toBe(GENERAL);
      expect(w.llm.replyCalls.length).toBe(1);
      expect(w.llm.replyCalls[0].text).toContain(t.split(' ').pop()!); // (masked: "50 30 20" reaches the model as "[number]")
      expect(w.llm.replyCalls[0].ctx.general).toEqual({ typed: typedNumbers(t) });
      expect(w.llm.classifyCalls.length).toBe(0); // (no read, so no read can send it elsewhere)
    });
  }

  it.each(TESTER_OWN)('"%s": still the open answer (their own money, read as before)', async (t) => {
    const w = await world();
    expect(await w.say(t)).toBe(GENERAL);
    expect(w.llm.replyCalls.length).toBe(1);
  });

  it('priya (the second transcript\'s person) gets the same', async () => {
    const w = await world({ persona: 'priya' });
    expect(await w.say('can a late payment hurt my credit score')).toBe(GENERAL);
  });
});

describe('R7b. the replies the guard refused live now pass as general answers, and still only as general ones', () => {
  async function ctxFor(question: string): Promise<ChatContext> {
    const w = await world();
    const st = w.s();
    const ctx = buildChatContext(st, refresh(st, w.clock.now()), [], 'open');
    return generalMoneyAsk(question) ? { ...ctx, general: { typed: typedNumbers(question) } } : ctx;
  }
  const PASS: [string, string][] = [
    ['is klarna worse than a credit card', "Klarna splits a payment into parts with no interest if you pay on time, while a credit card charges interest on what you don't clear each month, often over 20% a year."],
    ['whats the catch with 0% credit cards', 'The 0% only lasts a set time, often 12 to 24 months, and a missed payment can end it early. After that the normal rate applies to what is left.'],
    ['whats the 50 30 20 rule', 'The 50/30/20 rule puts 50% of your pay on needs, 30% on wants and 20% on savings or paying off debt.'],
    ['whats a good amount to have in an emergency fund', 'Most people aim for three to six months of essential costs, but even a small pot helps with surprises.'],
    ['whats a good amount to have in an emergency fund', 'A common aim is 3 to 6 months of essential costs.'],
    ['can a late payment hurt my credit score', 'Yes, a late payment can lower your credit score, and a missed one stays on your credit file for 6 years.'],
    ['how does interest on an overdraft work', 'Overdraft interest is charged on what you borrow, worked out daily and added monthly, often around 35% to 40% a year.'],
    ['what happens if i miss a direct debit', 'The payment bounces, your bank may charge a fee, and the company may charge one too. Missing several can show on your credit file.'],
  ];
  it.each(PASS)('"%s": passes', async (q, reply) => {
    expect(guardReply(reply, await ctxFor(q))).toEqual({ ok: true, text: reply });
  });

  it.each(PASS.slice(0, 4))('"%s": the same reply to a question about their own money is refused as before', async (_q, reply) => {
    expect(guardReply(reply, await ctxFor('how much have i spent this week')).ok).toBe(false);
  });

  it.each([
    ['is klarna worse than a credit card', 'Klarna is worse, so you should use a credit card instead.', /^advice/],
    ['is klarna worse than a credit card', "It's best to stick to your debit card.", /^advice/],
    ['whats a good amount to have in an emergency fund', 'Aim for £5,000 in an emergency fund.', /number not in context/],
    ['whats the 50 30 20 rule', 'It puts 50% on needs, so £115 of your £230 week.', /number not in context/],
    ['whats the 50 30 20 rule', 'You have three bills this week.', /spelled-out count/],
    ['whats the catch with 0% credit cards', 'See www.example.com for card deals.', /^unsafe/],
  ])('"%s": still refused: "%s"', async (q, reply, why) => {
    const v = guardReply(reply, await ctxFor(q));
    expect(v.ok).toBe(false);
    expect(v.ok ? '' : v.reason).toMatch(why);
  });

  it('a "credit score" is never read as a score (£20), in any answer', async () => {
    const w = await world();
    const st = w.s();
    const ctx = buildChatContext(st, refresh(st, w.clock.now()), [], 'open');
    expect(guardReply('Paying on time helps your credit score over time.', ctx).ok).toBe(true);
    expect(guardReply('That cost a score.', ctx).ok).toBe(false);
  });
});

describe('R7c. through the router: the live drafts, the advice retry, the fallback and the stray offer', () => {
  it.each([
    ['whats the 50 30 20 rule', 'The 50/30/20 rule puts 50% of your pay on needs, 30% on wants and 20% on savings or paying off debt.'],
    ['is klarna worse than a credit card', "Klarna splits a payment into parts with no interest if you pay on time, while a credit card charges interest on what you don't clear."],
    ['whats a good amount to have in an emergency fund', 'Most people aim for three to six months of essential costs.'],
    ['can a late payment hurt my credit score', 'Yes, a late payment can lower your credit score, and a missed one stays on your credit file for 6 years.'],
  ])('"%s": the model\'s general answer is sent, first time', async (q, reply) => {
    const w = await world({ reply });
    expect(await w.say(q)).toBe(reply);
    expect(w.llm.replyCalls.length).toBe(1);
  });

  it('a reply that tells them what to do is asked once more for how it works; the second answer is sent', async () => {
    const good = 'A late payment can lower your credit score, and it can stay on your file for 6 years.';
    const w = await world({ reply: (n) => (n === 1 ? "It's best to always pay on time, as a late payment can lower your score." : good) });
    const out = await w.say('can a late payment hurt my credit score');
    expect(out).toBe(good);
    expect(w.llm.replyCalls.length).toBe(2);
    expect(w.llm.replyCalls[1].text).toContain('Explain how it works in plain general words; never say what they should do or what is best.');
    expect(retryAsk('q', 'advice: tells them what to do', 'normal')).toContain('never say what they should do');
  });

  it('two replies that tell them what to do: the plain miss line, never the can\'t-advise line', async () => {
    const w = await world({ reply: 'You should always pay on time.' });
    const out = await w.say('can a late payment hurt my credit score');
    expect(out).toBe(GENERAL_MISS);
    expect(out).not.toMatch(/regulated financial advice/);
  });

  it.each([...TESTER, 'how does compound interest work'])('"%s" with no usable model reply: the plain miss line, never the week, a menu, "Try" or bills', async (t) => {
    for (const reply of [null, 'See www.example.com.']) {
      const w = await world({ reply });
      const out = await w.say(t);
      expect(out).toBe(GENERAL_MISS);
      expect(out).not.toMatch(/here's your week|Did you mean|Try "|Coming out this week|can't work that one out|regulated/);
    }
  });

  it('the stray closing offer after a general answer is dropped (live: "Do you want to see your spending for this month?")', async () => {
    const answer = 'An overdraft is a way to borrow money through your current account. You pay interest on what you borrow, worked out daily.';
    const w = await world({ reply: `${answer} Do you want to see your spending for this month?` });
    const out = await w.say('how does interest on an overdraft work');
    expect(out).toContain('You pay interest on what you borrow');
    expect(out).not.toMatch(/Do you want to see/);
  });

  it('dropClosingOffer: only a closing offer, and never the whole answer', () => {
    expect(dropClosingOffer('Interest is charged daily. Want me to show your bills?')).toBe('Interest is charged daily.');
    expect(dropClosingOffer('Interest is charged daily on what you borrow. Would you like to see this month?')).toBe('Interest is charged daily on what you borrow.');
    expect(dropClosingOffer('Interest is charged daily on what you borrow.')).toBeNull();
    expect(dropClosingOffer('Do you want to see your spending?')).toBeNull();
  });

  it('an answer about their own money keeps its closing question (only a general answer drops it)', async () => {
    const w = await world({ reply: 'Your spending looks steady, with nothing out of line so far. Do you want to see where it went?' });
    const out = await w.say('should i be worried about my spending');
    expect(w.llm.replyCalls[0].ctx.general).toBeUndefined();
    expect(out).toMatch(/Do you want to see where it went\?$/);
  });
});

describe('R7d. near misses: their own figures stay with code, and a pick stays advice', () => {
  const OWN = [
    'when is my direct debit to EE', 'what do i owe on my credit card', 'how much is in my overdraft', 'how much have i spent this week',
    'what direct debits are coming out this week', 'when does my netflix direct debit come out', 'whats my overdraft limit', 'how much interest am i paying on my card',
    'whats the interest on my credit card', 'how much did i spend on food last month', 'whats my balance', 'which bills are due next week',
    'have i missed any payments', 'am i in my overdraft', 'can i afford a £40 dinner', 'how much is my emergency fund', 'what happens to my week if i spend £50',
  ];
  it.each(OWN)('"%s" is no general question', (t) => {
    expect(generalMoneyAsk(t)).toBe(false);
  });
  it.each(OWN)('"%s": never answered as a general question', async (t) => {
    const w = await world({ reply: GENERAL });
    const out = await w.say(t);
    expect(out).not.toBe(GENERAL_MISS);
    for (const call of w.llm.replyCalls) expect(call.ctx.general).toBeUndefined();
  });

  it('"what direct debits are coming out this week" is the bills list, by code', async () => {
    const w = await world({ reply: GENERAL });
    expect(await w.say('what direct debits are coming out this week')).toMatch(/Coming out this week|Three/);
    expect(w.llm.replyCalls.length).toBe(0);
  });

  it.each(['should i get a credit card', 'which isa should i get', 'what credit card should i get', 'is klarna or a credit card better for me to use', 'whats the best credit card'])('"%s": a pick is never general (read as before, with the strict guard)', async (t) => {
    expect(generalMoneyAsk(t)).toBe(false);
    const w = await world({ reply: GENERAL });
    await w.say(t);
    for (const call of w.llm.replyCalls) expect(call.ctx.general).toBeUndefined();
  });

  it.each(['which isa should i get', 'what credit card should i get'])('"%s": still the can\'t-advise line', async (t) => {
    const w = await world({ reply: GENERAL });
    expect(await w.say(t)).toMatch(/regulated financial advice/);
  });

  it.each([
    ["what's an overdraft", /An overdraft lets you spend more than is in your account/],
    ['is it bad to use my overdraft', /^Using an overdraft is borrowing/],
    ['how do i get out of my overdraft', /Here's what works for most people/],
  ])('"%s": the code\'s own written answer still wins', async (t, want) => {
    const w = await world({ reply: GENERAL });
    expect(await w.say(t)).toMatch(want);
    expect(w.llm.replyCalls.length).toBe(0);
  });

  it('with a set-up question open, a flow keeps first go (nothing general is forced on it)', async () => {
    const w = await world({ reply: GENERAL });
    const st = w.s();
    st.flow = { type: 'clarify', originalText: 'lunch', options: [{ type: 'log_spend', amount: 1200 }], attempts: 0, at: w.clock.now().toISOString(), confirm: true } as never;
    w.store.put(st);
    await w.say('what happens if i miss a direct debit');
    for (const call of w.llm.replyCalls) expect(call.ctx.general).toBeUndefined();
  });

  it('with no model, the router reads it as before (no miss line)', async () => {
    const w = await chat({ switches: SWITCHES, llm: null });
    expect((await w.say('what happens if i miss a direct debit')).join('\n')).not.toBe(GENERAL_MISS);
  });
});

describe('R7e. the model reads (cost: each prompt under +5%)', () => {
  it('classify: a general money question is unknown, never a command', () => {
    expect(CLASSIFY_PROMPT).toContain('A general money question (how X works, what if, X vs Y, a rule of thumb): unknown, not a command.');
    // (@ff4fb294: 3515 characters.)
    expect(CLASSIFY_PROMPT.length).toBeLessThan(3515 * 1.05);
  });
  it('question read: a general money question is facts (the open answer)', () => {
    expect(QUESTION_PROMPT).toContain('or a general money question (how X works, what happens if, a rule of thumb). Stash then answers');
    // (@ff4fb294: 4706 characters.)
    expect(QUESTION_PROMPT.length).toBeLessThan(4706 * 1.05);
  });
});
