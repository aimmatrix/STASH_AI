// Hardening round 3, group 1 (rig retest R2, exact texts): a set-up question ("One thing so I get this right") takes a text only when
// it plainly answers that question. Everything else is handled as itself and the question is offered again in one line. Personas
// priya and jay, as on the rig: their varying pay opens "I'll plan on £83 a week … OK?" and its "How much a week should I plan on?".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { question } from '../src/copy/messages';
import { refresh } from '../src/brain/context';
import { plainSetupAnswer } from '../src/brain/setupAnswer';
import type { Question } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED'];
/** The rig's model read every text as an answer; this one does the same, so only the rules can stop it. */
const greedyModel = () => new FakeLlm({ classify: (text: string) => ({ intent: { type: 'answer', freeText: text }, confidence: 0.95, source: 'llm' }), reply: null });

/** A person whose set-up question was shown just now (as on the rig, where the question was always fresh). */
async function fresh(persona: 'priya' | 'jay', o: { model?: boolean } = {}) {
  const w = await chat({ persona, keepQuestions: true, switches: SWITCHES, ...(o.model ? { llm: greedyModel() } : {}) });
  const st = w.s();
  refresh(st, w.clock.now()); // (the day moved on since sign-up: the questions are worked out again first, as the next text would)
  const q = st.questions.find((x) => x.status === 'asked') ?? st.questions.find((x) => x.kind === 'variable_income')!;
  q.status = 'asked';
  q.askedAt = w.clock.now().toISOString();
  w.store.put(st);
  await w.deps.send(w.userId, 'question', question(q, 1, 2));
  const snapshot = () => ({ rules: JSON.stringify(w.s().rules), budget: w.s().plan!.budget, status: w.s().questions.find((x) => x.id === q.id)?.status });
  return { ...w, qid: q.id, snapshot };
}

const SWALLOWED = /ask that another way|leave that out|I'll plan on £\d+ a week from|I've stopped setting money aside/;

const OTHER_TEXTS = ['lunch 12', 'Jay', 'buy a new phone', 'info', 'link', 'build my budget from my spending', 'I split a pizza', 'we split the bill', '12', 'a'.repeat(1600)];

describe('R3 group 1: texts that are not the answer are handled as themselves', () => {
  for (const persona of ['priya', 'jay'] as const) {
    for (const model of [false, true]) {
      it.each(OTHER_TEXTS.map((t) => [t.length > 40 ? '1,600 a characters' : t, t]))(`${persona}${model ? ' (model reads it as an answer)' : ''}: "%s" never answers the set-up question`, async (_name, text) => {
        const w = await fresh(persona, { model });
        const before = w.snapshot();
        const out = (await w.say(text)).join('\n');
        expect(out).not.toMatch(SWALLOWED);
        expect(w.snapshot()).toEqual(before);
      });
    }
  }

  it('T1 GOAL-10: "I want a new phone, around £600" while "How much a week should I plan on?" waits never raises the week', async () => {
    const w = await fresh('priya', { model: true });
    expect((await w.say('2')).join('\n')).toBe('How much a week should I plan on?');
    const before = w.snapshot();
    const out = await w.say('I want a new phone, around £600');
    expect(out.join('\n')).not.toMatch(/£600 a week/);
    expect(w.snapshot()).toEqual(before);
    // (Round 5, rig R4-T1 GOAL-10 and R4-T3 MEM-2: the wish is answered with its own question, "Want to save for it?", so the older
    // question is not offered again in the same reply; it waits, unchanged, and a plain amount after the next turn answers it.)
    expect(out).toEqual(['Want to save for it? Say "save £600 for a phone".']);
    await w.say('what can I spend today');
    expect((await w.say('£150')).join('\n')).toMatch(/^Got it, I'll plan on £150 a week from BEAN THERE CAFE LTD/);
  });

  it('T2 PAYEE-5: "12-34 1234567" (pay-back details) while "How much a week…?" waits is never £12 a week', async () => {
    const w = await fresh('jay', { model: true });
    await w.say('2');
    await w.say('2'); // jay's merged question: "ask me one by one", then the Deliveroo one
    const before = w.snapshot();
    const out = (await w.say('12-34 1234567')).join('\n');
    expect(out).not.toMatch(/£12 a week/);
    expect(w.snapshot().rules).toBe(before.rules);
    expect(w.snapshot().budget).toBe(before.budget);
  });

  it('the question is offered again at most once per message, and a bare "1" then answers it', async () => {
    const w = await fresh('priya');
    const out = await w.say('Jay');
    expect(out.filter((m) => m.startsWith('Still open:'))).toEqual([
      'Still open: Your pay from BEAN THERE CAFE LTD changes a lot, so I\'ll plan on £83 a week (your quieter weeks). OK? Reply 1 for yes, that works or 2 for use a different amount, or SKIP.',
    ]);
    expect((await w.say('1')).join('\n')).toMatch(/^Got it, I'll plan on £83 a week from BEAN THERE CAFE LTD/);
  });
});

describe('R3 group 1: bare replies and ways out', () => {
  // (Production readiness R1-2, 23 Nov 2026: this pinned the lost answer. A late bare reply still changes nothing, but the question is now
  // shown again instead of "timed out", so the person's next reply answers it.)
  it.each(['1', 'yes'])('T5 EDGE-6: a stray "%s" more than 30 minutes after the question was shown changes nothing and asks the question again', async (text) => {
    const w = await fresh('priya');
    w.clock.advanceMinutes(31);
    const before = w.snapshot();
    const out = await w.say(text);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^That was a while ago, so here's the question again\. Nothing's saved yet\.\n\n/);
    expect(out[0]).toContain('BEAN THERE CAFE LTD');
    expect(w.snapshot()).toEqual(before);
    expect((await w.say('1')).join('\n')).toMatch(/^Got it, I'll plan on £\d+ a week from BEAN THERE CAFE LTD/);
  });

  it.each(['cancel', 'never mind'])('T2 SPLIT-5/SPLIT-7: "%s" skips the set-up question; it never answers it or opens billing', async (text) => {
    const w = await fresh('jay');
    const before = w.snapshot();
    expect(await w.say(text)).toEqual(["OK, I'll leave that one."]);
    expect(w.snapshot().status).toBe('skipped');
    expect(w.snapshot().rules).toBe(before.rules);
    expect(w.s().flow).toBeUndefined();
  });

  it('"cancel" while its "How much a week…?" waits skips it too', async () => {
    const w = await fresh('priya');
    await w.say('2');
    expect(await w.say('cancel')).toEqual(["OK, I'll leave that one."]);
    expect(w.s().flow).toBeUndefined();
  });

  it('T3 PLAN-1/PLAN-2: "build my budget from my spending" is answered; the "no" after it is the plan\'s, never the set-up question\'s', async () => {
    const w = await fresh('priya');
    const before = w.snapshot();
    const built = (await w.say('build my budget from my spending')).join('\n');
    expect(built).toMatch(/Use this\?$/);
    await w.say('no');
    expect(w.snapshot().rules).toBe(before.rules);
    expect(w.snapshot().status).toBe('asked');
  });

  it('a plain answer in words is still taken', async () => {
    const w = await fresh('priya');
    expect((await w.say('£150 a week')).join('\n')).toMatch(/^Got it, I'll plan on £150 a week/);
  });
});

describe('plainSetupAnswer', () => {
  const variable: Question = { id: 'q', kind: 'variable_income', subjectId: 'X', prompt: "Your pay from X changes a lot, so I'll plan on £83 a week. OK?", options: [{ key: '1', label: 'Yes, that works' }, { key: '2', label: 'Use a different amount' }], status: 'asked' } as unknown as Question;
  const p2p: Question = { id: 'p', kind: 'p2p_out', subjectId: 'R JONES', prompt: "What's the £650 to R JONES each month?", options: [{ key: '1', label: 'Rent or bills' }, { key: '2', label: 'Paying someone back' }, { key: '3', label: 'Savings' }, { key: '4', label: 'Something else' }], status: 'asked' } as unknown as Question;
  it.each([['1', variable], ['yes', variable], ['skip', variable], ['£150 a week', variable], ['2', p2p], ["it's my rent", p2p], ["it's my rent, the £650", p2p]])('"%s" answers', (text, q) => {
    expect(plainSetupAnswer(text, q)).toBe(true);
  });
  it.each([['12', variable], ['lunch 12', variable], ['I want a new phone, around £600', variable], ['Jay', p2p], ['info', p2p], ['I split a pizza', p2p], ['rent was £700 this month', p2p], ['what is this?', p2p]])('"%s" does not', (text, q) => {
    expect(plainSetupAnswer(text, q)).toBe(false);
  });
  it('with "How much a week…?" asked: an amount answers, a figure inside words does not', () => {
    expect(plainSetupAnswer('150', variable, { amountAsked: true })).toBe(true);
    expect(plainSetupAnswer('12-34 1234567', variable, { amountAsked: true })).toBe(false);
    expect(plainSetupAnswer('Jay', variable, { amountAsked: true })).toBe(false);
  });
});
