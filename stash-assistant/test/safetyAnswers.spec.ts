// Security run S6.2: straight answers about safety (SAFETY_ANSWERS_ENABLED=1). Written replies chosen by rules on the whole question,
// never by a model. The AI-training line only while it is true: PROVIDER_GUARD=1 and every provider that could be called confirmed.
// Through the real router with a fake bank (test/support/fakeBank.ts); the model is absent (llm null), so nothing reaches the network.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { safetyAnswer, safetyTurn, trainingLineTrue } from '../src/brain/safetyTurn';
import { londonAt } from '../src/clock';
import { checkMessage } from '../src/copy/format';
import * as sec from '../src/copy/security';
import { bankWorld } from './support/fakeBank';

const START = londonAt('2026-11-16', '09:00').toISOString();
type Env = Record<string, string>;
afterEach(() => { vi.unstubAllEnvs(); });

/** Each question form and the one answer it gets (the AI-training ones need the guard: see below). */
const CASES: [string, string][] = [
  ['can you move my money', sec.SAFETY_MOVE_MONEY],
  ['Can you move my money?', sec.SAFETY_MOVE_MONEY],
  ['can you make payments', sec.SAFETY_MOVE_MONEY],
  ['can Stash transfer money from my account', sec.SAFETY_MOVE_MONEY],
  ['will you ever send my money', sec.SAFETY_MOVE_MONEY],
  ['is my data safe', sec.SAFETY_DATA_SAFE],
  ['Is my data safe with you?', sec.SAFETY_DATA_SAFE],
  ['who can see my data', sec.SAFETY_DATA_SAFE],
  ['who can see my transactions?', sec.SAFETY_DATA_SAFE],
  ['can anyone else see my data', sec.SAFETY_DATA_SAFE],
  ['is this really stash', sec.SAFETY_REALLY_STASH],
  ['are you a scam?', sec.SAFETY_REALLY_STASH],
  ['is stash legit', sec.SAFETY_REALLY_STASH],
  ['is this app a scam', sec.SAFETY_REALLY_STASH],
];
const TRAINING = ['do you train ai on my data', 'is my data used for ai', 'Do you use my data to train AI?', 'is my data used to train ai', 'will my data be used for training'];

/** Sentences that only contain the words: read as today (whole-question matches only). */
const NOT_WHOLE = [
  'can you move my money goal to next month', 'I wonder if my data is safe', 'is my data safe and can I afford a £60 jacket',
  'my mate says this is a scam lol',
  // "is this a scam" may be about a text someone else sent them: answering "Yes, this is Stash" there would mislead.
  // "take my money" may be about the subscription charge: "No" would mislead a paying person (review of S6).
  'will you take my money', 'does stash take money from my account',
  'is this a scam', 'is this legit', 'can you make payments to Jay easier to track', 'who can see my data if I split a bill with Jay',
];

const GUARD_OK: Env = { PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'xai', XAI_API_KEY: 'xai-test-key' };

async function world(env: Env) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const w = await bankWorld({ clock: 'virtual', start: START });
  /** Each world answers under its own switches (process.env is shared: set them again before every turn). */
    const say = async (text: string) => {
      vi.unstubAllEnvs();
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
      return (await handleInbound(w.deps, { userId: w.userId, text, channel: 'whatsapp' })).map((m) => m.text);
    };
  return { ...w, say };
}

describe('S6.2 safety answers: switch on', () => {
  it('each question gets its fixed answer, one message, and nothing else', async () => {
    const w = await world({ SAFETY_ANSWERS_ENABLED: '1' });
    for (const [q, a] of CASES) expect(await w.say(q), q).toEqual([a]);
  });

  it('each answer is plain: one short message, no question mark, no banned word', () => {
    for (const a of [sec.SAFETY_MOVE_MONEY, sec.SAFETY_DATA_SAFE, sec.SAFETY_AI_TRAINING, sec.SAFETY_REALLY_STASH, sec.SECRET_REPLY]) {
      expect(checkMessage(a, 'reply'), a).toEqual([]);
      expect(a).not.toContain('?');
    }
  });

  it('a sentence that only contains the words is read as today', async () => {
    for (const t of NOT_WHOLE) expect(safetyAnswer(t, GUARD_OK), t).toBeNull();
  });
});

describe('S6.2 the AI-training line: only while it is true', () => {
  it('trainingLineTrue: guard off -> no; guard on, every keyed provider confirmed -> yes; one unconfirmed -> no', () => {
    expect(trainingLineTrue({})).toBe(false);
    expect(trainingLineTrue({ XAI_API_KEY: 'k', CONFIRMED_PROVIDERS: 'xai' })).toBe(false); // the guard is off
    expect(trainingLineTrue({ PROVIDER_GUARD: '1' })).toBe(true); // no provider can be called at all
    expect(trainingLineTrue(GUARD_OK)).toBe(true);
    expect(trainingLineTrue({ ...GUARD_OK, OPENAI_API_KEY: 'sk-test' })).toBe(false); // a keyed provider not confirmed
    expect(trainingLineTrue({ ...GUARD_OK, OPENAI_API_KEY: 'sk-test', CONFIRMED_PROVIDERS: 'xai,openai' })).toBe(true);
    expect(trainingLineTrue({ ...GUARD_OK, SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'p' })).toBe(false); // search can run, Parallel unconfirmed
    expect(trainingLineTrue({ ...GUARD_OK, SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'p', CONFIRMED_PROVIDERS: 'xai,parallel' })).toBe(true);
    expect(trainingLineTrue({ ...GUARD_OK, PARALLEL_API_KEY: 'p' })).toBe(true); // a Parallel key, but search is off: it cannot be called
    expect(trainingLineTrue({ ...GUARD_OK, PROVIDER_GUARD: 'true' })).toBe(false);
  });

  it('through the router: sent only with the guard on and all confirmed; otherwise the question is read as today', async () => {
    const on = await world({ SAFETY_ANSWERS_ENABLED: '1', ...GUARD_OK });
    for (const q of TRAINING) expect(await on.say(q), q).toEqual([sec.SAFETY_AI_TRAINING]);
    for (const env of [{ SAFETY_ANSWERS_ENABLED: '1' }, { SAFETY_ANSWERS_ENABLED: '1', ...GUARD_OK, OPENAI_API_KEY: 'sk-test' }]) {
      const w = await world(env);
      const base = await world({});
      for (const q of TRAINING) {
        const got = await w.say(q);
        expect(got, q).not.toContain(sec.SAFETY_AI_TRAINING);
        expect(got, q).toEqual(await base.say(q));
      }
    }
  });
});

describe('S6.2 switch off: identical to the base', () => {
  it('unset, 0, true: safetyTurn reads nothing, and every question gets exactly what the base gives', async () => {
    let said = 0;
    for (const v of ['0', 'true', ' 1']) {
      expect(await safetyTurn('can you move my money', async () => { said += 1; }, { SAFETY_ANSWERS_ENABLED: v })).toBe(false);
    }
    expect(said).toBe(0);
    const base = await world({});
    const off = await world({ SAFETY_ANSWERS_ENABLED: '0' });
    for (const [q, a] of CASES) {
      const b = await base.say(q);
      expect(b, q).not.toEqual([a]);
      expect(await off.say(q), q).toEqual(b);
    }
  });
});
