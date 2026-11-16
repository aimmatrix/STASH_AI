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
    for (const a of [sec.SAFETY_MOVE_MONEY, sec.SAFETY_MOVE_MONEY_SEND, sec.SAFETY_DATA_SAFE, sec.SAFETY_AI_TRAINING, sec.SAFETY_REALLY_STASH, sec.SECRET_REPLY]) {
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

// Owner answer 192 (16 Nov 2026): sending money is allowed, and P3 is now "Stash never moves money without your approval at your bank".
// The straight answer must be true for THIS server's switch: with SEND_MONEY_ENABLED unset there is no payment request at all, so the
// old answer stays, byte for byte; with it exactly '1' Stash can set a payment up, so the answer says the person approves it at their bank.
describe('S6.2 "can you move my money" follows SEND_MONEY_ENABLED (P3)', () => {
  const MOVE_QS = CASES.filter(([, a]) => a === sec.SAFETY_MOVE_MONEY).map(([q]) => q);
  const OLD = "No. I can only read your bank, never move money. Your bank's own consent screen says the same.";

  it('sending off (unset, "0", "true", " 1", ""): the answer is byte-identical to the one before send money existed', async () => {
    expect(MOVE_QS.length).toBeGreaterThanOrEqual(5);
    expect(sec.SAFETY_MOVE_MONEY).toBe(OLD);
    for (const env of [{}, { SEND_MONEY_ENABLED: '0' }, { SEND_MONEY_ENABLED: 'true' }, { SEND_MONEY_ENABLED: ' 1' }, { SEND_MONEY_ENABLED: '' }]) {
      for (const q of MOVE_QS) expect(safetyAnswer(q, env), `${q} ${JSON.stringify(env)}`).toBe(OLD);
    }
    const w = await world({ SAFETY_ANSWERS_ENABLED: '1', SEND_MONEY_ENABLED: '0' });
    for (const q of MOVE_QS) expect(await w.say(q), q).toEqual([OLD]);
  });

  it('sending on ("1"): the answer says the new promise, one plain message, through the router too', async () => {
    const on = { SEND_MONEY_ENABLED: '1' };
    for (const q of MOVE_QS) expect(safetyAnswer(q, on), q).toBe(sec.SAFETY_MOVE_MONEY_SEND);
    const w = await world({ SAFETY_ANSWERS_ENABLED: '1', ...on });
    for (const q of MOVE_QS) expect(await w.say(q), q).toEqual([sec.SAFETY_MOVE_MONEY_SEND]);
    const a = sec.SAFETY_MOVE_MONEY_SEND;
    expect(a).toMatch(/^Not without your approval\./);
    expect(a).toMatch(/approve every payment yourself in your bank's app/);
    expect(a).toMatch(/I can't approve one/);
    // The old promise would be false while sending is on.
    expect(a).not.toMatch(/can only read|never move money|cannot move|can't move/i);
    expect(checkMessage(a, 'reply')).toEqual([]);
    expect(a).not.toContain('?');
  });

  it('the other answers do not change with the send switch', () => {
    for (const [q, a] of CASES) if (a !== sec.SAFETY_MOVE_MONEY) expect(safetyAnswer(q, { SEND_MONEY_ENABLED: '1' }), q).toBe(a);
  });

  it('SAFETY_ANSWERS_ENABLED off with sending on: nothing is read, the question goes where it always went', async () => {
    let said = 0;
    expect(await safetyTurn('can you move my money', async () => { said += 1; }, { SEND_MONEY_ENABLED: '1' })).toBe(false);
    expect(said).toBe(0);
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
