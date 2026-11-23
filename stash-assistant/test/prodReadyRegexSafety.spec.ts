// Production readiness (23 Nov 2026), R1-1 / R4-1 / R1-5: no text can make a reader regex try an exponential number of ways to match.
// Each matcher below once froze the process on a short text ("im im im ...", "its its its ...", "lets lets lets ...", "on a new a new
// ...", "what can i spend in in in ... x y z w v"). Every case runs the real exported reader, or the real router, with a hard time limit.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dontKnow, plainAnswer, wayOutWord } from '../src/brain/setupAnswer';
import { matchFreeText } from '../src/engine/answers';
import { focusSpend } from '../src/brain/spendFocus';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { signUp } from './support/signUp';
import type { Deps, IsoDay, Question } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

/** Milliseconds `fn` takes. */
function ms(fn: () => unknown): number {
  const t0 = performance.now();
  fn();
  return performance.now() - t0;
}

const TODAY = '2026-11-10' as IsoDay;
const LIMIT_MS = 200;
const REPEATS = [60, 120, 200];
/** Every token that one of the fixed readers could once match two ways, plus its neighbours. */
const TOKENS = ['im', "i'm", 'i', 'its', "it's", 'lets', "let's", 'id', "i'd", 'thats', "that's", 'a new', 'a', 'new', 'in', 'at the', 'out on', 'out', 'say', 'lets say', 'id say', 'it is'];
const TAILS = ['', '?', ' x', ' 1 x!', ' x y z w v', ' not sure?', ' 40 quid?!'];

function hostile(): string[] {
  const out: string[] = [];
  for (const tok of TOKENS) for (const n of REPEATS) for (const tail of TAILS) out.push(`${`${tok} `.repeat(n)}${tail}`.slice(0, 4000));
  out.push('x'.repeat(4000), ' '.repeat(4000), `x${' '.repeat(3998)}y`, 'im '.repeat(1333), 'its '.repeat(1000), `on ${'a new '.repeat(660)}?`);
  return out;
}

const setupQ = { id: 'q', kind: 'p2p_in', prompt: 'What is it?', options: [1, 2, 3].map((k) => ({ key: String(k), label: `o${k}`, effect: {} })) } as unknown as Question;

describe('R1-1 / R4-1: the fixed readers stay fast on hostile text', () => {
  const cases = hostile();
  it(`dontKnow, wayOutWord, matchFreeText, plainAnswer and focusSpend take under ${LIMIT_MS} ms on each of ${cases.length} hostile texts`, () => {
    for (const text of cases) {
      const took = ms(() => {
        dontKnow(text);
        wayOutWord(text);
        matchFreeText(setupQ, text);
        for (const awaiting of ['name', 'target', 'date', 'confirm'] as const) plainAnswer(text, { kind: 'goal', awaiting }, TODAY);
        plainAnswer(text, { kind: 'setup', q: setupQ, amountAsked: true }, TODAY);
        focusSpend(`${text} but spent 5`);
      });
      expect(took, JSON.stringify(text.slice(0, 40))).toBeLessThan(LIMIT_MS);
    }
  });

  it('the readers changed in this build (crisis, afford, resume, trust, goal dates, afford labels) stay fast too', async () => {
    const { crisisReply } = await import('../src/brain/crisisTurn');
    const { trustAnswer } = await import('../src/brain/trustTurn');
    const { parseRules, detectTopic, parseTargetDate } = await import('../src/brain/rules');
    const gb = { profile: { phone: '+447700900123', currency: 'GBP', country: 'GB' } } as never;
    const words = ['so ', 'really ', 'im ', 'i feel like im ', 'falling apart ', 'desperate ', 'drowning ', 'my partner has ', 'all my money ', 'end it ',
      'cant go on ', 'turn it back on ', 'resume ', 'can i afford ', 'got 50 quid ', 'to spend ', 'is that enough ', 'by 2030 ', 'tickets are 80 quid '];
    for (const w of words) for (const n of [60, 200]) for (const tail of ['', '?', ' x!']) {
      const text = `${w.repeat(n)}${tail}`.slice(0, 4000);
      const took = ms(() => { crisisReply(gb, text); trustAnswer(text); parseRules(text, { today: TODAY }); detectTopic(text); parseTargetDate(text, TODAY); });
      expect(took, JSON.stringify(text.slice(0, 40))).toBeLessThan(LIMIT_MS * 2);
    }
  });

  it('three more loops found by the sweep (yesWithOwnFigure, spendVerdict, the send-amount reader) stay fast', async () => {
    const { yesWithOwnFigure } = await import('../src/brain/setupAnswer');
    const { spendVerdict } = await import('../src/brain/spendClause');
    for (const n of [60, 200]) {
      expect(ms(() => yesWithOwnFigure(`yes ${'its '.repeat(n)}x`, setupQ)), 'yesWithOwnFigure').toBeLessThan(LIMIT_MS);
      expect(ms(() => yesWithOwnFigure(`yes ${'thats right '.repeat(n)}x`, setupQ)), 'yesWithOwnFigure').toBeLessThan(LIMIT_MS);
      expect(ms(() => spendVerdict(`spent 5 on tea, ${'im glad '.repeat(n)}x`)), 'spendVerdict').toBeLessThan(LIMIT_MS);
    }
  });

  it('the readers still read their ordinary texts the same way', () => {
    for (const t of ["i'm not sure", 'im not sure', 'i dunno', 'honestly no idea', 'not sure tbh', 'i not sure']) expect(dontKnow(t), t).toBe(true);
    for (const t of ['im im', 'its 40', 'dinner']) expect(dontKnow(t), t).toBe(false);
    for (const t of ["im not sure", "i'm not sure lol"]) expect(matchFreeText(setupQ, t), t).toBeNull();
    for (const t of ["its £600", "it's 600", 'lets say 600', "let's say 600", 'id say 600', "i'd say about 600", 'about 1k', 'a grand', '£1,200 total'])
      expect(plainAnswer(t, { kind: 'goal', awaiting: 'target' }, TODAY), t).toBe(true);
    expect(focusSpend('lovely day, but spent £5 on tea')).toBe('spent £5 on tea');
    expect(focusSpend('weather was grim but £5 on tea')).toBe('£5 on tea');
    expect(focusSpend('ok   but £4 on tea')).toBe('£4 on tea');
  });
});

// The demo's switches, so every rule that reads a text is live.
const DEMO = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SEARCH_ENABLED', 'MEDIA_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED', 'RUNWAY_ENABLED',
  'BASKETS_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED', 'HOME_COUNTRY_ENABLED', 'NORTH_AMERICA_BANKS_ENABLED'];

async function world() {
  for (const f of DEMO) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({});
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { say };
}

/** How long one router turn takes. */
async function turnMs(say: (t: string) => Promise<string[]>, text: string): Promise<number> {
  const t0 = performance.now();
  await say(text);
  return performance.now() - t0;
}

// A whole router turn does far more than one regex, so its limit is wider (and holds with the whole suite running beside it); a frozen
// reader took minutes to hours on these.
const TURN_LIMIT_MS = 4000;

describe('R1-1 / R4-1: the router answers hostile texts in time', () => {
  it.each([
    ['im', 40], ['im', 120], ['its', 120], ['lets', 120], ["that's", 120], ['a new', 120],
  ])('"%s" x %i, with and without a question mark, through handleInbound', async (tok, n) => {
    const w = await world();
    for (const text of [`${tok} `.repeat(n).trim(), `${`${tok} `.repeat(n)}?`, `on ${`${tok} `.repeat(n)}?`]) {
      expect(await turnMs(w.say, text), text.slice(0, 30)).toBeLessThan(TURN_LIMIT_MS);
    }
  });

  it('"what can i spend" + " in" x 60 + " x y z w v" (R4-1) is answered in time', async () => {
    const w = await world();
    for (const n of [40, 60, 200]) expect(await turnMs(w.say, `what can i spend${' in'.repeat(n)} x y z w v`), String(n)).toBeLessThan(TURN_LIMIT_MS);
  });

  it('"lets lets ..." while a goal waits for its yes (GOAL_EDIT) is answered in time', async () => {
    const w = await world();
    await w.say('save 500 for a holiday by june');
    expect(await turnMs(w.say, `${'lets '.repeat(120)}?`)).toBeLessThan(TURN_LIMIT_MS);
    expect(await turnMs(w.say, `${"let's ".repeat(120)}x`)).toBeLessThan(TURN_LIMIT_MS);
  });

  it('"its its ..." at a goal amount question (AMOUNT_REPLY) is answered in time', async () => {
    const w = await world();
    await w.say('i want to save for a car');
    expect(await turnMs(w.say, `${'its '.repeat(120)}?`)).toBeLessThan(TURN_LIMIT_MS);
    expect(await turnMs(w.say, `${'id say '.repeat(100)}x`)).toBeLessThan(TURN_LIMIT_MS);
  });

  it('"id like to" x 120 before a send (the send-amount reader) is answered in time', async () => {
    const w = await world();
    expect(await turnMs(w.say, `${'id like to '.repeat(120)}send £20?`)).toBeLessThan(TURN_LIMIT_MS);
  });

  it('a 4,000-character text of spaces, or of one word, is answered in time', async () => {
    const w = await world();
    for (const text of [`x${' '.repeat(3998)}y`, 'im '.repeat(1333), `spent 5 but ${'x '.repeat(1990)}`]) {
      expect(await turnMs(w.say, text), text.slice(0, 20)).toBeLessThan(TURN_LIMIT_MS);
    }
  });
});
