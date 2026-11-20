// Open items (19 Nov 2026): every item AHR-MERGE.md still listed as left open after PR #347, rules only.
import { describe, expect, it } from 'vitest';
import { person, setUpQuestion } from './support/reviewX4';
import { readReply } from '../src/brain/replyRead';
import type { UserState } from '../src/types';

type W = Awaited<ReturnType<typeof person>>;
const later = (w: W, ms: number) => w.clock.set(new Date(w.clock.now().getTime() + ms).toISOString());
const own = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual').map((t) => `${-t.amount}:${t.description}`);
const all = (r: string[]) => r.join('\n');

describe('plain yeses the reader did not know', () => {
  for (const t of ['happy with that', "i'm happy with that", 'deal', 'sounds like a plan', "let's do that", 'go for it then']) {
    it(`"${t}" is a plain yes`, () => expect(readReply(t)).toEqual({ lead: 'confirm', kind: 'plain' }));
  }
  for (const t of ['deal?', 'deal 🤔', 'happy with that?']) {
    it(`"${t}" is no plain yes`, () => { const r = readReply(t); expect(r.lead === 'confirm' && r.kind === 'plain').toBe(false); });
  }
});

describe('a split read-back: option words, "1?" twice, a joined spend', () => {
  for (const t of ['one', 'first', 'the first one', 'option one']) {
    it(`"${t}" at "Shall I save it?" saves nothing and asks again`, async () => {
      const w = await person();
      await w.asks('split £48 dinner with jay');
      const out = all(await w.asks(t));
      expect((w.s().splits ?? []).length).toBe(0);
      expect(w.s().flow?.type).toBe('split');
      expect(out).toMatch(/Shall I save it\?/);
    }, 60_000);
  }
  it('"1?" then "1?" lets the split go in its line, nothing saved', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    await w.asks('1?');
    const out = all(await w.asks('1?'));
    expect(out).toMatch(/let the split question go/);
    expect(w.s().flow).toBeUndefined();
    expect((w.s().splits ?? []).length).toBe(0);
  }, 60_000);
  it('"yes and £15 on pizza" says to send a separate spend on its own', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    const out = all(await w.asks('yes and £15 on pizza'));
    expect(out).toMatch(/If that was a separate spend, send it on its own/);
    expect(out).not.toMatch(/To change the amount/);
  }, 60_000);
  it('a new split over an open one names the old one let go', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    const out = await w.asks('split £30 taxi with sam');
    expect(out[0]).toBe("I've let the £48 dinner split go, so it isn't saved.");
  }, 60_000);
  it('"no it was £60" after a split was saved says how a split is changed', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    await w.asks('yes');
    const out = all(await w.asks('no it was £60'));
    expect(out).toMatch(/split with Jay/);
    expect(out).not.toMatch(/was food/);
  }, 60_000);
});

describe('the leftover offer after a nudge', () => {
  for (const t of ['move it', 'yes']) {
    it(`"${t}" with a nudge sent after the offer: the same closed line, nothing moved`, async () => {
      const w = await person();
      const g = w.s().goals[0];
      const saved = (g as { saved?: number }).saved;
      w.edit((x) => { x.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
      await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 No`);
      later(w, 60_000);
      await w.deps.send(w.userId, 'reply', 'Heads up: payday is on Friday.');
      const out = all(await w.asks(t));
      expect(out).toMatch(/That question has closed/);
      expect((w.s().goals[0] as { saved?: number }).saved).toBe(saved);
    }, 60_000);
  }
});

describe('set-up questions', () => {
  for (const [t, key] of [['yes it was a refund', '1'], ['yes a refund', '1'], ["no it's income", '2'], ['a refund', '1']] as const) {
    it(`"${t}" answers "Was it a refund?" with ${key}`, async () => {
      const { w, q } = await setUpQuestion('jay', 'maybe_refund');
      await w.asks(t);
      expect(w.s().questions.find((x) => x.id === q.id)!.answer).toBe(key);
    }, 60_000);
  }
  for (const t of ['no a refund', 'yes a refund 🤔', 'a refund?', 'yes it was income']) {
    it(`"${t}" answers nothing`, async () => {
      const { w, q } = await setUpQuestion('jay', 'maybe_refund');
      await w.asks(t);
      expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
    }, 60_000);
  }
  it('with a split read-back under a newer set-up question, "1?" then "1": the split\'s line, then the answer', async () => {
    const { w, q } = await setUpQuestion('jay', 'maybe_refund');
    w.edit((st) => { const x = st.questions.find((y) => y.id === q.id)!; x.status = 'queued'; delete (x as { askedAt?: string }).askedAt; });
    await w.asks('split £48 dinner with jay');
    later(w, 60_000);
    w.edit((st) => { const x = st.questions.find((y) => y.id === q.id)!; x.status = 'asked'; x.askedAt = w.clock.now().toISOString(); });
    await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
    const first = all(await w.asks('1?'));
    expect(first).toMatch(/let the split question go/);
    expect(first).toMatch(/Was it a refund\?/);
    await w.asks('1');
    expect(w.s().questions.find((x) => x.id === q.id)!.answer).toBe('1');
    expect((w.s().splits ?? []).length).toBe(0);
  }, 60_000);
});

describe('the "use my bank account?" offer', () => {
  async function offer() {
    const w = await person();
    w.edit((st) => { st.bank = { ...(st.bank ?? { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok' }), payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4821', sealed: 'x' } } as UserState['bank']; st.flow = { type: 'payee', awaiting: 'use_bank', at: w.clock.now().toISOString() } as UserState['flow']; });
    await w.deps.send(w.userId, 'question', 'Use your Monzo account ending 4821 for people to pay you back?');
    return w;
  }
  for (const t of ['yes, and £48 dinner', '👍 but no', '✅ ❌']) {
    it(`"${t}": asked again once, nothing saved or logged`, async () => {
      const w = await offer();
      const n = own(w.s()).length;
      const out = all(await w.asks(t));
      expect(out).toMatch(/Use your Monzo account ending 4821/);
      expect(w.s().flow?.type).toBe('payee');
      expect(own(w.s()).length).toBe(n);
    }, 60_000);
  }
});

describe('corrections said as their own message', () => {
  it('"log it as £15" changes the last spend, never "£15 on as"', async () => {
    const w = await person();
    await w.asks('spent £12 on lunch');
    await w.asks('log it as £15');
    expect(own(w.s())).toEqual(['1500:LUNCH']);
  }, 60_000);
  it('"that\'s £20 on shoes" is shoes', async () => {
    const w = await person();
    await w.asks("that's £20 on shoes");
    expect(own(w.s())).toEqual(['2000:SHOES']);
  }, 60_000);
  it('"make the dinner £20" with no dinner logs nothing', async () => {
    const w = await person();
    const out = all(await w.asks('make the dinner £20'));
    expect(own(w.s())).toEqual([]);
    expect(out).toMatch(/can't see a dinner/);
  }, 60_000);
  it('"the holiday was £15" just after £20 into Holiday logs nothing', async () => {
    const w = await person();
    await w.asks('add £20 to holiday');
    const out = all(await w.asks('the holiday was £15'));
    expect(own(w.s())).toEqual([]);
    expect(out).toMatch(/went into Holiday/);
  }, 60_000);
  it('"actually lunch was £15, and £3 bus" changes the lunch and logs the bus', async () => {
    const w = await person();
    await w.asks('spent £12 on lunch');
    await w.asks('actually lunch was £15, and £3 bus');
    expect(own(w.s()).sort()).toEqual(['1500:LUNCH', '300:BUS']);
  }, 60_000);
  it('"lunch was £15 and £3 bus" with nothing logged logs both, no menu', async () => {
    const w = await person();
    const out = all(await w.asks('lunch was £15 and £3 bus'));
    expect(own(w.s()).sort()).toEqual(['1500:LUNCH', '300:BUS']);
    expect(out).not.toMatch(/Did you mean one of these/);
  }, 60_000);
  it('the undo question names which £12 lunch when there are two', async () => {
    const w = await person();
    await w.asks('spent £12 on lunch');
    later(w, 40 * 60_000);
    await w.asks('what can i spend today');
    await w.asks('undo');
    const out = all(await w.asks('spent £12 on lunch and £3 on bus'));
    expect(out).toMatch(/Undo the £12 on lunch you logged at \d\d:\d\d\?/);
  }, 60_000);
});

describe('named days and dates', () => {
  for (const [t, re] of [
    ['how much did i spend last christmas', /spent on Christmas 2025/], ['what did i spend on christmas 2025', /spent on Christmas 2025/],
    ['what did i spend on 5 march 2026', /spent on Thu 5 Mar 2026/], ['what did i spend on the 3rd of november', /spent on Tue 3 Nov/],
    ['what did i spend on nov 8th', /spent on Sun 8 Nov/], ['what did i spend on nye', /New Year's Eve/],
    // (Terra round 3, S6 T#14: Christmas is projected from the weekly amount and the bills now, brain/moreAnswers.ts christmasReply.)
    ['how much will i have by next christmas', /shouldn't run out before Christmas|could be tight/], ['how much will i have by 1st jan', /can't tell what you'll have by 1 January/],
    ['what did i spend this christmas', /hasn't happened yet/],
  ] as const) {
    it(`"${t}"`, async () => {
      const w = await person();
      expect(all(await w.asks(t))).toMatch(re);
    }, 60_000);
  }
});
