// Reply edges (19 Nov 2026): the five open items left after PR #346 (docs/stash-assistant/AHR-MERGE.md, round M11 and earlier).
// 1. A set-up question past its 30 minutes: "yes 100%", "no sorry" are a yes / no like the bare word: the timed-out line, nothing answered.
// 2. "1 yes" at "Has Jay paid the £20?" is option 1, never a £1 part payment.
// 3. "yes and £40 on tapas" at a £48 dinner split: a meal word no list knew is no second spend.
// 4. Private mode: "forget everything" can be finished with the exact yes; the ask names nothing private.
// 5. Ordinary replies with extra words ("ok that's fine by me", "yes he has", "no never mind") are read the first time.
import { describe, expect, it, vi } from 'vitest';
import { person, setUpQuestion } from './support/reviewX4';
import { createClock, londonAt } from '../src/clock';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { settleSplits } from '../src/brain/splitPaid';
import { newSplitToken } from '../src/split/token';
import { readReply } from '../src/brain/replyRead';
import { signUp } from './support/signUp';
import type { Deps, UserState } from '../src/types';

type W = Awaited<ReturnType<typeof person>>;
const later = (w: W, ms: number) => w.clock.set(new Date(w.clock.now().getTime() + ms).toISOString());
const active = (s: UserState) => (s.memories ?? []).filter((m) => m.status === 'active').length;

describe('1. a set-up question past its window', () => {
  for (const text of ['yes 100%', 'yeah no worries', 'yes of course', 'no sorry', 'nah im alright', 'no thanks mate']) {
    it(`"${text}" 40 minutes later answers nothing`, async () => {
      const { w, q } = await setUpQuestion('jay', 'maybe_refund');
      later(w, 40 * 60_000);
      const out = (await w.asks(text)).join('\n');
      const x = w.s().questions.find((y) => y.id === q.id)!;
      expect(x.status).toBe('asked');
      expect(x.answer ?? null).toBeNull();
      // (Production readiness R1-2: was "timed out", after which the next reply was lost; the question is now shown again.)
      if (/^(?:yes|yeah)/.test(text)) expect(out).toMatch(/here's the question again/);
    }, 60_000);
  }
  for (const [text, key] of [['yes 100%', '1'], ['no sorry', '2'], ['yeah no worries', '1']] as const) {
    it(`"${text}" inside the window still answers it`, async () => {
      const { w, q } = await setUpQuestion('jay', 'maybe_refund');
      later(w, 10 * 60_000);
      await w.asks(text);
      const x = w.s().questions.find((y) => y.id === q.id)!;
      expect(x.status).toBe('answered');
      expect(x.answer).toBe(key);
    }, 60_000);
  }
  it('a sentence of their own is still taken after the window', async () => {
    const { w, q } = await setUpQuestion('jay', 'maybe_refund');
    later(w, 40 * 60_000);
    await w.asks('it was a refund');
    expect(w.s().questions.find((y) => y.id === q.id)!.status).toBe('answered');
  }, 60_000);
});

async function jayPaidAsk() {
  vi.stubEnv('SPLIT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const at = clock.now().toISOString();
  st.txns.push({ id: 'din_1', date: '2026-11-09', amount: -6000, description: 'DISHOOM LONDON', type: 'card', category: 'Food' } as UserState['txns'][number]);
  st.splits = [{ id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000,
    people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: 'STASH-AB2C' }, { name: 'Priya', owedMinor: 2000, status: 'open', ref: 'STASH-DE3F' }],
    token: newSplitToken(), tokenAt: at, createdDay: '2026-11-09', createdAt: at, spendTxnId: 'din_1' } as NonNullable<UserState['splits']>[number]];
  refresh(st, clock.now()); store.put(st);
  clock.set(londonAt('2026-11-12', '12:00').toISOString());
  const s2 = store.require(userId);
  settleSplits(s2, clock.now());
  const q = s2.questions.filter((x) => x.kind === 'split_paid' && (x.status === 'queued' || x.status === 'asked'))[0];
  q.status = 'asked'; q.askedAt = clock.now().toISOString();
  store.put(s2);
  await deps.send(userId, 'question', q.prompt);
  const say = async (t: string) => { clock.set(new Date(clock.now().getTime() + 60_000).toISOString()); return (await handleInbound(deps, { userId, text: t, channel: 'simulator' })).map((m) => m.text).join('\n'); };
  const jay = () => store.require(userId).splits![0].people.find((p) => p.name === 'Jay')!;
  return { say, jay, q };
}

describe('2. "Has Jay paid?" with an option number and a yes', () => {
  for (const text of ['1 yes', 'yes 1', '1 yes he has', '1, yes', '1. yes']) {
    it(`"${text}" never records £1`, async () => {
      const { say, jay } = await jayPaidAsk();
      const out = await say(text);
      expect(out).not.toMatch(/£1\b/);
      expect(jay().paidMinor ?? 0).not.toBe(100);
    }, 60_000);
  }
  for (const text of ['1 yes', 'yes 1', '1. yes', '1 yes please']) {
    it(`"${text}" is option 1: Jay marked paid in full`, async () => {
      const { say, jay } = await jayPaidAsk();
      await say(text);
      expect(jay().status).toBe('paid');
    }, 60_000);
  }
  for (const text of ['1 no', '2 yes', '1 yes?', '1 yes he has']) {
    it(`"${text}" (disagreeing, a doubt, or more words) records nothing`, async () => {
      const { say, jay } = await jayPaidAsk();
      await say(text);
      expect(jay().status).toBe('open');
      expect(jay().paidMinor ?? 0).toBe(0);
    }, 60_000);
  }
  for (const text of ['2 no', 'no 2']) {
    it(`"${text}" records nothing paid`, async () => {
      const { say, jay } = await jayPaidAsk();
      await say(text);
      expect(jay().status).toBe('open');
      expect(jay().paidMinor ?? 0).toBe(0);
    }, 60_000);
  }
  it('"1" still marks Jay paid, "he paid £10" still records £10', async () => {
    const a = await jayPaidAsk();
    await a.say('1');
    expect(a.jay().status).toBe('paid');
    const b = await jayPaidAsk();
    await b.say('he paid £10');
    expect(b.jay().paidMinor).toBe(1000);
  }, 60_000);
});

describe('3. a meal word no list knew, joined on at a £48 dinner split', () => {
  for (const text of ['yes and £40 on tapas', 'yes and £45 on ramen', 'yes and £40 on mezze', 'yes and £40 on gnocchi']) {
    it(`"${text}": nothing saved, nothing logged`, async () => {
      const w = await person();
      await w.asks('split £48 dinner with jay');
      const n = w.s().txns.length;
      await w.asks(text);
      expect((w.s().splits ?? []).length).toBe(0);
      expect(w.s().txns.length).toBe(n);
    }, 60_000);
  }
  it('"yes and £4 on a sandwich" (far from £48) is still its own spend', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    const n = w.s().txns.length;
    await w.asks('yes and £4 on a sandwich');
    expect(w.s().txns.length).toBeGreaterThan(n);
  }, 60_000);
});

describe('4. private mode: forget everything', () => {
  it('the ask names nothing, and the exact yes forgets', async () => {
    const w = await person({ private: true });
    await w.asks('remember that rent is 850');
    const ask = (await w.asks('forget everything')).join('\n');
    expect(ask).toMatch(/^This will forget everything I remember about you\. See the list here first: https:\/\/stash\.test\/verify\/\S+ Reply yes to forget all of it\.$/);
    expect(ask).not.toMatch(/rent|850/);
    expect(active(w.s())).toBe(1);
    const out = (await w.asks('yes')).join('\n');
    expect(active(w.s())).toBe(0);
    expect(out).toMatch(/forgotten/);
  }, 60_000);
  for (const text of ['yes please', 'yeah', 'ok', 'yes?', 'no']) {
    it(`"${text}" forgets nothing`, async () => {
      const w = await person({ private: true });
      await w.asks('remember that rent is 850');
      await w.asks('forget everything');
      await w.asks(text);
      expect(active(w.s())).toBe(1);
    }, 60_000);
  }
  it('not in private mode the ask still lists what goes', async () => {
    const w = await person();
    await w.asks('remember that rent is 850');
    const ask = (await w.asks('forget everything')).join('\n');
    expect(ask).toMatch(/rent/i);
    await w.asks('yes');
    expect(active(w.s())).toBe(0);
  }, 60_000);
});

describe('5. the one reader: ordinary replies with extra words', () => {
  const yes = ["ok that's fine by me", "yes that's fine with me", "yeah that's fine with me", 'that\'s great', "that's perfect", 'alright go on', 'yes it has'];
  const no = ['no never mind', 'no not quite', "no i don't think so", "no he hasn't yet", "no he hasn't paid", "no that's not right", "no jay hasn't paid yet"];
  for (const t of yes) it(`"${t}" is a plain yes`, () => expect(readReply(t)).toEqual({ lead: 'confirm', kind: 'plain' }));
  for (const t of no) it(`"${t}" is a plain no`, () => expect(readReply(t)).toEqual({ lead: 'decline', kind: 'plain' }));
  // Still not clear, by the earlier rounds' decisions (each can mean "no thanks, leave it", or names someone else).
  for (const t of ["ok that's fine", 'ok that is fine', "sure that's ok", "that's fine", 'yes priya has', 'yes nobody has', 'yes he has £10', 'yes he paid but',
    // (Said back with a pronoun: only "Has Jay paid?" reads these, below. Anywhere else, "Undo the £12 on lunch?", they mean nothing.)
    'yes she paid', 'yes he has', 'yes that was', 'yes they did']) {
    it(`"${t}" is still no plain yes`, () => { const r = readReply(t); expect(r.lead === 'confirm' && r.kind === 'plain').toBe(false); });
  }
  for (const t of ['no not quite, £40', "no he hasn't paid £10", "no that's not right, it was £40"]) {
    it(`"${t}" is no plain no`, () => { const r = readReply(t); expect(r.lead === 'decline' && r.kind === 'plain').toBe(false); });
  }
  for (const t of ['yes he has', 'yes jay has', 'yeah they did', 'yes he did']) {
    it(`"${t}" at "Has Jay paid?" marks Jay paid`, async () => {
      const { say, jay } = await jayPaidAsk();
      await say(t);
      expect(jay().status).toBe('paid');
    }, 60_000);
  }
  for (const t of ['yes priya has', 'yes she paid', 'yes that was']) {
    it(`"${t}" at "Undo the £12 on lunch?" undoes nothing`, async () => {
      const w = await person();
      await w.asks('spent £12 on lunch');
      later(w, 40 * 60_000);
      await w.asks('what can i spend today');
      await w.asks('undo');
      expect(w.s().flow?.type).toBe('undo_confirm');
      const n = w.s().txns.length;
      await w.asks(t);
      expect(w.s().txns.length).toBe(n);
    }, 60_000);
  }
});
