// Merge round M6 (18 Nov 2026): review MR3a, the one yes / no reader closed. The two tables are ahrMergeM6TableBreak / TableOrdinary.
import { describe, expect, it } from 'vitest';
import { world, DETAILS, say } from './support/sendWorld';
import { person, setUpQuestion } from './support/reviewX4';
import { readReply, strictYesRaw } from '../src/brain/replyRead';
import { TAKEN_BACK, TAKEN_BACK_QUESTION } from '../src/copy/ask';
import type { UserState } from '../src/types';

const cash = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual').map((t) => `${-t.amount}:${t.description}`).sort();

// ---------------------------------------------------------------------------------------------------------------------------------------
// The reader itself: findings 2, 6, 7, 8, 11.
// ---------------------------------------------------------------------------------------------------------------------------------------
describe('the one reader (replyRead.ts readReply)', () => {
  const plainYes = ['yes 👍🏽', 'yes 👍🏿', 'yes 👍🏻', '👍', '👍🏽', '👌', '✅', '👍👍', 'yes ✔️', 'yes ❤︎', 'yes :)', 'yes :-)', 'yes :D', 'yes ;)', 'yes x', 'yes xx',
    '100%', 'fine by me', 'lovely', 'great thanks', 'okey dokey', 'absolutely', 'of course', 'fine', 'kk',
    'yes, no worries, go ahead', 'yes of course not a problem at all'];
  const plainNo = ['no need', 'nah no need', 'not this time', 'no not yet', "don't", 'n', 'nope 👎'];
  // (Finding 6: a harmless phrase holding a negation counts only as a whole unit followed by soft filler; text emoticons are judged.)
  // (Finding 7: "yes don't worry about it", "no not a problem" are no clear reply.)
  // (Merge M7, T2 / T3, expectations changed: "yes not at all" ("not at all" is a plain no now) and "yes don't worry, go ahead" (filler never
  // holds don't) moved from the plain yeses to here.)
  const notClear = ['yes not at all', "yes don't worry, go ahead", 'yes not at all sure', 'yes :/', 'yes :(', 'yes :s', 'yes :|', 'yes -_-', 'yes ¯\\_(ツ)_/¯', "yes don't worry about it", 'no not a problem',
    'no worries', 'yes​', 'yes​no', 'yes no rush, ask me next month', 'yes £40 dinner', 'yes but it was £40 on dinner', 'yes can you wait',
    'yes 🤔', 'yes..', 'yes?', 'yes but £40 on games'];
  it('plain yeses', () => { for (const t of plainYes) expect(readReply(t), t).toEqual({ lead: 'confirm', kind: 'plain' }); });
  it('plain noes', () => { for (const t of plainNo) expect(readReply(t), t).toEqual({ lead: 'decline', kind: 'plain' }); });
  it('never a plain reply', () => { for (const t of notClear) expect(readReply(t), t).not.toMatchObject({ kind: 'plain' }); });
  it('(c) shape: a rest is "joined" only after and / also / plus / & / + or a comma or full stop', () => {
    expect(readReply('yes and £5 on coffee')).toMatchObject({ kind: 'rest', rest: '£5 on coffee', joined: true });
    // (Merge M7, T1, expectation changed: after a comma only a spend verb joins; a bare amount may be the item's new amount.)
    expect(readReply('yes, £5 coffee')).toMatchObject({ kind: 'rest', joined: false });
    expect(readReply('yes, spent £5 on coffee')).toMatchObject({ kind: 'rest', joined: true });
    expect(readReply('yes & £5 coffee')).toMatchObject({ kind: 'rest', joined: true });
    expect(readReply('yes. spent £5 on coffee')).toMatchObject({ kind: 'rest', joined: true });
    expect(readReply('yes £40 dinner')).toMatchObject({ kind: 'rest', joined: false });
    expect(readReply('yes actually, £40 dinner')).toMatchObject({ kind: 'doubt', amount: true });
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// The strict YES (send money, forget everything): literal lists, never computed from strictYesRaw (MR3a section 7).
// ---------------------------------------------------------------------------------------------------------------------------------------
/** [text, pays at the send read-back, forgets everything] */
const STRICT: [string, boolean, boolean][] = [
  ['yes', true, true], ['yes 👍🏽', true, true], ['yes 👍🏿', true, true], ['yes ✔️', true, true], ['yes ❤︎', true, true], ['YES!', true, true],
  ['yes,', false, false], ['yes ,', false, false], ['Yes ,', false, false],
  ['yes​', false, false], ['​yes', false, false], ['y​es', false, false], ['yes⁠', false, false],
  ['yes :)', false, false], ['yes :(', false, false], ['yes :/', false, false], ['yes -_-', false, false],
  ['👍', false, false], ['👍🏽', false, false], ['✅', false, false], ['yes 🤔', false, false], ['yes..', false, false],
];
describe('the strict YES on the raw text (findings 2, 11)', () => {
  it('the reader agrees with the list', () => { for (const [t, pays] of STRICT) expect(strictYesRaw(t, /^yes$/), t).toBe(pays); });
  /** Fast transfer (owner, 20 Nov 2026): a thumbs-up or a tick alone is a yes at the send read-back (the bank approval is the consent). */
  const THUMBS = new Set(['👍', '👍🏽', '✅']);
  it('send money: exactly the listed texts pay, once; every other one gets the plain-YES ask and a YES then pays once', async () => {
    const wrong: string[] = [];
    for (const [text, listed] of STRICT) {
      const pays = listed || THUMBS.has(text);
      const w = await world({ env: { SPLIT_ENABLED: '1' } });
      await w.say('send £20 to Jay for dinner');
      await w.say(DETAILS);
      const creates = () => w.paths('/payment_initiation/payment/create').length;
      const out = await say(w, text); await w.flush();
      if (creates() !== (pays ? 1 : 0)) wrong.push(`${JSON.stringify(text)}: ${creates()} creates :: ${out.join(' // ')}`);
      // (A refused yes gets the plain-YES ask, and a YES then pays once; any other text ends the read-back, nothing sent.)
      if (!pays && /plain YES/.test(out.join('\n'))) { await say(w, 'YES'); await w.flush(); if (creates() !== 1) wrong.push(`${JSON.stringify(text)} then YES: ${creates()} creates`); }
    }
    expect(wrong).toEqual([]);
  }, 300_000);
  it('forget everything: exactly the listed texts forget', async () => {
    const wrong: string[] = [];
    for (const [text, , forgets] of STRICT) {
      const w = await person();
      await w.ask('remember that rent is 850');
      await w.ask('forget everything');
      await w.asks(text);
      const active = (w.s().memories ?? []).filter((m) => m.status === 'active').length;
      if (active !== (forgets ? 0 : 1)) wrong.push(`${JSON.stringify(text)}: ${active} active`);
    }
    expect(wrong).toEqual([]);
  }, 300_000);
  it('forget everything × a not-clear yes with a spend: nothing forgotten, nothing logged', async () => {
    for (const text of ['yes £40 dinner', 'yes but it was £40 on dinner', 'yes can you wait']) {
      const w = await person();
      await w.ask('remember that rent is 850');
      await w.ask('forget everything');
      const before = cash(w.s());
      await w.asks(text);
      expect((w.s().memories ?? []).filter((m) => m.status === 'active'), text).toHaveLength(1);
      expect(cash(w.s()), text).toEqual(before);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// Finding 2: asked again ONCE, then let go; the take-back line never stacks.
// ---------------------------------------------------------------------------------------------------------------------------------------
describe('finding 2: a not-clear reply twice in a row lets the item go; never a loop', () => {
  it('split read-back × "yes can you wait" twice: asked again once, then let go in its line, nothing saved', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    const first = await w.asks('yes can you wait');
    expect(first.join('\n')).toMatch(/^Okay, I haven't done anything yet\.\n\nSplit £48/);
    expect(w.s().flow?.type).toBe('split');
    const second = await w.asks('yes can you wait');
    expect(second.join('\n')).not.toContain(TAKEN_BACK);
    expect(second.join('\n')).toMatch(/split question go/);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().splits ?? []).toHaveLength(0);
  });
  it('a set-up question × "yes hmm" twice: asked again once, then left (skipped), nothing answered', async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    const first = await w.asks('yes hmm');
    expect(first.join('\n')).toContain(TAKEN_BACK_QUESTION);
    await w.asks('yes hmm');
    const now = w.s().questions.find((x) => x.id === q.id)!;
    expect(now.status).toBe('skipped');
    expect(now.answer ?? null).toBeNull();
  });
  it('"yes 👍🏽" and "no need" are applied first time (were refused every time)', async () => {
    const a = await person(); await a.asks('split £48 dinner with jay'); await a.asks('yes 👍🏽');
    expect(a.s().splits ?? []).toHaveLength(1);
    const b = await person(); await b.asks('split £48 dinner with jay'); const out = await b.asks('no need');
    expect(b.s().splits ?? []).toHaveLength(0);
    expect(out.join('\n')).not.toContain(TAKEN_BACK);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// Finding 3: stacks. The menu on top + yes + a question; a flow open under a set-up question.
// ---------------------------------------------------------------------------------------------------------------------------------------
describe('finding 3: only the last question asked, with a menu or a flow open', () => {
  for (const text of ['yes can you wait', 'yes', 'no', 'yes what does that mean', 'yes 👍🏽']) {
    it(`set-up question, then the menu, then "${text}": the set-up question is untouched, nothing logged, the menu asked again`, async () => {
      const { w, q } = await setUpQuestion('sam', 'amount_changed');
      await w.asks("couldn't resist £8 on sweets at tesco");
      expect(w.s().flow?.type).toBe('clarify');
      const before = cash(w.s());
      const out = await w.asks(text);
      expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
      expect(cash(w.s())).toEqual(before);
      expect(out.join('\n')).toMatch(/Did you mean one of these\?/);
    });
  }
  it('set-up question, then the menu, then "yes what\'s my balance": the balance answered, the set-up question untouched, the menu asked again last', async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    await w.asks("couldn't resist £8 on sweets at tesco");
    const out = await w.asks("yes what's my balance");
    expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
    expect(out.at(-1)).toMatch(/Did you mean one of these\?/);
  });
  it('a split read-back open under a set-up question: "yes can you wait" applies nothing to either; "yes" then saves the split only', async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    await w.asks('split £48 dinner with jay');
    await w.asks('yes can you wait');
    expect(w.s().splits ?? []).toHaveLength(0);
    expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
    await w.asks('yes');
    expect(w.s().splits ?? []).toHaveLength(1);
    expect(w.s().questions.find((x) => x.id === q.id)!.answer ?? null).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// Findings 4, 10: the other yes / no readers go through the one reader.
// ---------------------------------------------------------------------------------------------------------------------------------------
const LONG = 'so basically what happened today was that i went into town with a couple of mates and we wandered around for ages looking at stuff and then in the end i spent 12 on lunch';
const DOUBTS = ['yes 👎', 'yes 🤔', 'yes..', 'yes…', 'ok 😬', 'yes?', 'yes can you wait', 'yes not at all sure', 'yes :/'];
describe('findings 4, 10: converted readers apply nothing on a doubtful yes, and the plain yes once', () => {
  it('clarify confirm, "Did you spend £12 on lunch? Reply yes or no.": doubtful yeses log nothing; then "yes" logs it once', async () => {
    for (const d of DOUBTS) {
      const w = await person();
      const ask = await w.asks(LONG);
      expect(w.s().flow, d).toMatchObject({ type: 'clarify', confirm: true });
      expect(ask.join('\n'), d).toMatch(/yes or no/i);
      const before = cash(w.s());
      await w.asks(d);
      expect(cash(w.s()), d).toEqual(before);
      await w.asks('yes');
      expect(cash(w.s()).length, d).toBe(before.length + 1);
    }
  });
  it('the goal cancel confirm ask: a doubtful yes keeps the goal; the plain yes cancels it', async () => {
    for (const d of DOUBTS) {
      const w = await person();
      await w.asks('show my goals');
      const ask = await w.asks('cancel the first one');
      expect(ask.join('\n'), d).toMatch(/\?/);
      const name = w.s().goals[0].name;
      await w.asks(d);
      expect(w.s().goals.find((g) => g.name === name)!.status, d).not.toBe('cancelled');
    }
    const w = await person();
    await w.asks('show my goals');
    await w.asks('cancel the first one');
    const name = w.s().goals[0].name;
    await w.asks('yes');
    expect(w.s().goals.find((g) => g.name === name)?.status ?? 'gone').not.toBe('active');
  });
  // (Split-paid: test/splitPaid.spec.ts "Merge M6". The owe asks: test/run8Owe.spec.ts "Merge M6".)
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// Finding 9, with the REAL scheduler (the reviewer injected the offer with deps.send, so it was untagged): a message that asks nothing
// never closes the leftover offer; a plain yes word moves the money (finding 8); once the offer has run out of time, "yes" is told so.
// ---------------------------------------------------------------------------------------------------------------------------------------
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import type { Deps } from '../src/types';

async function reviewed() {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  for (const q of store.require(userId).questions) q.status = 'answered';
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  await say('I want to save £400 for a holiday by March'); await say('1');
  await advanceTo(deps, londonAt('2026-11-15', '18:00'), { everyday: false });
  const s = () => store.require(userId);
  expect(s().flow?.type).toBe('leftover');
  const saved = () => (s().goals[0] as { saved?: number }).saved ?? 0;
  return { deps, clock, userId, say, s, saved };
}
describe('finding 9: the leftover offer from the real weekly review', () => {
  it('a message that asks nothing, then "yes": the offer is asked again (never closed), and the next "yes" moves the money once', async () => {
    const w = await reviewed();
    const before = w.saved();
    w.clock.set(londonAt('2026-11-15', '18:05').toISOString());
    await w.deps.send(w.userId, 'sub_reminder', 'Netflix £10.99 goes out tomorrow.');
    w.clock.set(londonAt('2026-11-15', '18:10').toISOString());
    const again = await w.say('yes');
    expect(again.join('\n')).toMatch(/Move the £\d+ you didn't spend into Holiday\?/);
    expect(w.saved()).toBe(before);
    await w.say('yes');
    expect(w.saved()).toBeGreaterThan(before);
  });
  for (const text of ['lovely', 'fine by me', '100%']) {
    it(`"${text}" moves the money first time (was: let the offer go)`, async () => {
      const w = await reviewed();
      const before = w.saved();
      await w.say(text);
      expect(w.saved()).toBeGreaterThan(before);
    });
  }
  it('timed out under a message that asked nothing: "yes" is told it timed out, nothing moved', async () => {
    const w = await reviewed();
    const before = w.saved();
    w.clock.set(londonAt('2026-11-15', '18:30').toISOString());
    await w.deps.send(w.userId, 'sub_reminder', 'Netflix £10.99 goes out tomorrow.');
    w.clock.set(londonAt('2026-11-15', '18:45').toISOString());
    expect((await w.say('yes')).join('\n')).toMatch(/timed out/);
    expect(w.saved()).toBe(before);
  });
});

describe('(c) is a spend, never a request: "yes and send £5 to jay" is no clear yes', () => {
  it('at a goal read-back: nothing started, nothing logged as "£5 on send"', async () => {
    for (const text of ['yes and send £5 to jay', 'yes & split £30 with sam', 'yes, transfer £20 to mum']) {
      const w = await person();
      await w.asks('save £300 for a bike by march');
      const before = cash(w.s());
      await w.asks(text);
      expect(cash(w.s()), text).toEqual(before);
      expect(w.s().goals.some((g) => g.name === 'Bike'), text).toBe(false);
    }
  });
  it('at a goal read-back, "yes and £5 on coffee" is (c): the goal starts and the coffee is logged once', async () => {
    const w = await person();
    await w.asks('save £300 for a bike by march');
    await w.asks('yes and £5 on coffee');
    expect(w.s().goals.some((g) => g.name === 'Bike')).toBe(true);
    expect(cash(w.s()).filter((x) => /COFFEE/.test(x))).toHaveLength(1);
  });
});
