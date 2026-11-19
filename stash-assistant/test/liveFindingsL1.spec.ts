// Live findings L1 (19 Nov 2026, real iMessage on the demo): a person in distress or being vague got a calculation dump or the help menu.
// "im so stressed about money" -> arithmetic; "idk what to do" and "just tell me what to do with my money" -> the help menu twice;
// "hmm ok" -> the long arithmetic again. Pinned here with a fake model that would answer the old way (the help intent, the arithmetic),
// so the code's reading holds whatever the model says.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { moneyWorry, plainAck, vagueFollowUp } from '../src/brain/worryTurn';
import { nearRepeat } from '../src/brain/router';
import { WORRY_LEADS } from '../src/copy/worry';
import { CRISIS_REPLY, DEBT_HELP_REPLY } from '../src/copy/crisis';
import type { IntentResult, UserState } from '../src/types';

const ARITHMETIC = 'I understand it is a lot. You are currently £230 over this week\'s amount.\n\nThis is worked out by taking your weekly income of £494, then setting aside £239 for bills and £25 as a small cushion, which leaves £197 for the week.';
const HELP: IntentResult = { intent: { type: 'help' }, confidence: 0.9, source: 'llm' };

async function person(o: { over?: boolean; llm?: FakeLlm } = {}) {
  const llm = o.llm ?? new FakeLlm({ classify: HELP, reply: ARITHMETIC });
  const w = await chat({ switches: [...DEMO_SWITCHES, 'SPLIT_ENABLED', 'OWE_ENABLED'], llm });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  if (o.over) st.txns.push({ id: 'big', date: refresh(st, w.clock.now()).today, amount: -90_000, description: 'CURRYS PC WORLD', type: 'card', account: 'acc_chase_cur', category: 'Shopping' } as UserState['txns'][number]);
  refresh(st, w.clock.now());
  w.store.put(st);
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, llm, ask };
}
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
const MENU = /Text me like a mate/;

describe('the readers', () => {
  it('a money worry said as a feeling', () => {
    for (const t of ['im so stressed about money', "I'm really worried about money", 'money is stressing me out', "i'm skint", 'im broke again',
      'feeling so anxious about my finances', 'im struggling with bills', 'honestly overwhelmed with money right now', 'money is so tight', 'im scared about rent'])
      expect(moneyWorry(t), t).toBe(true);
    for (const t of ['why am i always skint by the end of the month', 'am i broke', 'how do i stop being broke', "i'm stressed about work",
      'my mum is stressed about money', 'im broke, can i afford a £20 top', 'skint, find me a cheap kettle', 'stressed, spent £12 on lunch',
      'what did i spend on food', 'im so stressed', '']) expect(moneyWorry(t), t).toBe(false);
  });

  it('a vague follow-up, and one that names their money', () => {
    for (const t of ['idk what to do', 'i dont know what to do', 'what do i do', 'what should i do now', 'so what now', 'now what', 'what now?'])
      expect(vagueFollowUp(t), t).toEqual({ money: false });
    for (const t of ['just tell me what to do with my money', 'what should i do with my money', 'tell me what to do with my money'])
      expect(vagueFollowUp(t), t).toEqual({ money: true });
    for (const t of ['what can i do about it', 'what do i do about that', 'what should i spend today', 'what do i owe', 'what now for my goal'])
      expect(vagueFollowUp(t), t).toBeNull();
  });

  it('an acknowledgement that is no yes', () => {
    for (const t of ['hmm ok', 'Hmm okay', 'fair enough', 'makes sense', 'i see', 'ah right', 'oh ok', 'ok fair enough', 'gotcha']) expect(plainAck(t), t).toBe(true);
    for (const t of ['ok', 'okay', 'right', 'yes', 'hmm', 'hmmm', 'oh', 'hmm ok?', 'fair enough, spent £5', 'ok but why']) expect(plainAck(t), t).toBe(false);
  });

  it('a near repeat: the same long body behind a new first sentence, or a long paragraph said again', () => {
    const st = { outbox: [{ kind: 'reply', text: `I understand, and I can see why you feel that way. ${ARITHMETIC.split('. ').slice(1).join('. ')}` }] } as unknown as UserState;
    expect(nearRepeat(st, ARITHMETIC)).toBe(true);
    expect(nearRepeat(st, 'You have £189 left this week.')).toBe(false);
    expect(nearRepeat(st, 'Food is your biggest spend this month at £143, ahead of transport at £105 and going out at £40, so far this month.')).toBe(false);
  });
});

describe('in the chat', () => {
  it('the live conversation: kind and short, one fact, never the menu twice, never the arithmetic again', async () => {
    const w = await person({ over: true });
    await w.ask('how am i doing this week');
    const worry = await w.ask('im so stressed about money');
    expect(worry.startsWith(WORRY_LEADS[0])).toBe(true);
    expect(sentences(worry)).toBeLessThanOrEqual(3);
    expect(worry).not.toMatch(/no stress|don't worry|worked out|income of/i);
    expect(worry).toMatch(/£/); // one fact from their own figures
    expect(worry).not.toContain('—');

    const idk = await w.ask('idk what to do');
    expect(idk).not.toMatch(MENU);
    expect(idk).toMatch(/^Here's where I'd start\./);
    expect(sentences(idk)).toBeLessThanOrEqual(3);

    const just = await w.ask('just tell me what to do with my money');
    expect(just).not.toMatch(MENU);
    expect(just).not.toBe(idk); // never the same reply twice in a row
    expect(just).not.toMatch(/invest|crypto|bitcoin|shares|isa/i);
    // (Live retest, 19 Nov 2026: asked again, it still gives something to act on: the next biggest kind and where to see the rest.)
    expect(just).toMatch(/^One more thing worth a look\. .+ is your next biggest everyday spend this month \(£[\d,]+\)\. Say "where did my money go this month" to see the rest\.$/);
    expect(sentences(just)).toBeLessThanOrEqual(3);

    const ack = await w.ask('hmm ok');
    expect(ack).toBe("Okay. I'm here whenever you want to go through it.");
    expect(w.llm.replyCalls).toHaveLength(0); // none of these four asked the model
    expect(w.llm.classifyCalls).toHaveLength(0);
  });

  it('with money left: the worry names what is left this week; "what now" gives a day amount and the biggest kind', async () => {
    const w = await person();
    const worry = await w.ask('im worried about money');
    expect(worry).toMatch(/You've still got £[\d,]+ left this week/);
    const now = await w.ask('what now');
    expect(now).toMatch(/Keep to about £[\d,]+ a day for the rest of this week/);
    expect(await w.ask('fair enough')).toBe("Okay. I'm here whenever you want to go through it.");
  });

  it('crisis words still get the crisis or debt-help reply, never this one', async () => {
    const w = await person();
    expect(await w.ask("im drowning in debt and can't cope")).toBe(DEBT_HELP_REPLY.GB);
    expect(await w.ask("i'm skint and i don't want to be here anymore")).toBe(CRISIS_REPLY.GB);
  });

  it('a vague "what do i do" with nothing going on is left to the router (the help menu); asked again, never the menu twice', async () => {
    const w = await person();
    w.clock.set(new Date(w.clock.now().getTime() + 3 * 3600_000).toISOString());
    expect(await w.ask('idk what to do')).toMatch(MENU);
    const again = await w.ask('help');
    expect(again).not.toMatch(MENU);
    expect(again).toMatch(/how am I doing/);
    // (After something else, the menu is the answer to "help" again.)
    await w.ask('how am i doing this week');
    expect(await w.ask('help')).toMatch(MENU);
  });

  it('an acknowledgement after a model answer is one short line, never that answer again', async () => {
    const w = await person({ llm: new FakeLlm({ classify: null, reply: ARITHMETIC }) });
    await w.ask('how is my week looking compared to my usual');
    const ack = await w.ask('hmm ok');
    expect(ack).toBe('Okay 👍');
    expect(ack.split('\n//\n')).toHaveLength(1);
  });

  it('nothing is changed, and an open question still takes its own reply ("fair enough" at a split read-back answers nothing here)', async () => {
    const w = await person();
    const before = JSON.stringify({ t: w.s().txns, g: w.s().goals, sp: w.s().splits ?? [] });
    for (const t of ['im so stressed about money', 'what now', 'hmm ok', 'i see']) await w.ask(t);
    expect(JSON.stringify({ t: w.s().txns, g: w.s().goals, sp: w.s().splits ?? [] })).toBe(before);
    expect(await w.ask('split £48 dinner with jay')).toMatch(/Shall I save it\?/);
    const r = await w.ask('fair enough');
    expect(r).not.toMatch(/^Okay 👍$|I'm here whenever/);
  });

  it('a worry straight after a worry reply moves on to the practical things', async () => {
    const w = await person();
    await w.ask('im so stressed about money');
    expect(await w.ask("i'm skint")).toMatch(/^Here's where I'd start\./);
  });
});
