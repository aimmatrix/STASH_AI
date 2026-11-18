// Merge M4, Part 2: review B of the merged branch (MR2b): N3, N4, N5, N6, N7, N8, N11, F12. The correction ask (N1, N2, N9, N10, N12) is
// ahrMergeM4Corrections.spec.ts; the sweep (correction ask kind, no "help" or "asked newer" exemptions) is ahrMergeM2Sweep.spec.ts.
import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';
import type { Txn, UserState } from '../src/types';

const cashOf = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual').map((t) => `${-t.amount}:${t.description}`).sort();
const saved = (s: UserState, id: string) => s.goals.find((g) => g.id === id)!.saved;

describe('N3: a yes to the leftover offer moves at most what is left now', () => {
  async function offered() {
    const w = await person();
    const snap = w.snap();
    const g = w.s().goals[0];
    w.edit((st) => { st.flow = { type: 'leftover', amount: 2000, goalId: g.id, weekStart: snap.plan.weekStart, left: snap.day.remainingWeek, at: w.clock.now().toISOString() }; });
    await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 Keep it`);
    return { w, g };
  }
  it('the week\'s left unchanged: the yes moves the offer', async () => {
    const { w, g } = await offered();
    const before = saved(w.s(), g.id);
    expect((await w.asks('1')).join('\n')).toMatch(/moved into/);
    expect(saved(w.s(), g.id)).toBe(before + 2000);
  });
  it('spent since the offer (not by a text, e.g. a bank payment): said again with today\'s figures, nothing moves on the old ones', async () => {
    const { w, g } = await offered();
    const before = saved(w.s(), g.id);
    w.edit((st) => { st.txns.push({ id: 'tl_x', date: w.snap().today, amount: -(w.snap().day.remainingWeek - 1000), description: 'BIG SHOP', type: 'card', category: 'Shopping', account: 'acc_chase_cur' } as Txn); });
    const out = await w.asks('1');
    expect(out.join('\n')).toMatch(/You've spent since I asked, so this week has £10 left now\. Move it into/);
    expect(saved(w.s(), g.id)).toBe(before);
    await w.asks('yes');
    expect(saved(w.s(), g.id)).toBe(before + 1000);
  });
  it('an offer from a week that has ended moves nothing and says so', async () => {
    const { w, g } = await offered();
    const before = saved(w.s(), g.id);
    // (The offer still open by its own clock, a few minutes before the week ended; the yes comes just after.)
    const end = w.snap().plan.weekEnd;
    const next = new Date(`${end}T00:00:00Z`).getTime() + 86_400_000 + 4 * 60_000;
    w.clock.set(new Date(next).toISOString());
    w.edit((st) => { if (st.flow?.type === 'leftover') st.flow.at = new Date(next - 6 * 60_000).toISOString(); });
    expect((await w.asks('yes')).join('\n')).toMatch(/That week has ended, so I haven't moved anything\./);
    expect(saved(w.s(), g.id)).toBe(before);
  });
  it('F12: a spend said under the offer lets it go with the amount-free line; a later "1" moves nothing', async () => {
    const { w, g } = await offered();
    const before = saved(w.s(), g.id);
    const out = await w.asks('spent £30 on dinner');
    expect(out.at(-1)).toBe("I've let the earlier question go, so nothing was saved from it.");
    await w.asks('1');
    expect(saved(w.s(), g.id)).toBe(before);
  });
});

describe('N4, N5, N7: an item let go by a text whose reply asks something says its line first', () => {
  for (const [ctx, steps, line] of [
    ['split read-back', ['split £48 dinner with jay'], /^I've let the split question go/],
    ['undo question', ['spent £9 on lunch', '+40', 'what can i spend today', 'undo'], /^OK, I've left it as it is\.$/],
  ] as [string, string[], RegExp][]) {
    it(`${ctx} + two spends, one matching a bank payment`, async () => {
      const w = await person();
      const s0 = w.snap();
      w.edit((st) => { st.txns.push({ id: 'r_uber', date: s0.today, amount: -1275, description: 'UBER TRIP', type: 'card', account: 'acc_chase_cur', category: 'Transport' } as Txn); });
      for (const s of steps) { if (s === '+40') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; } await w.asks(s); }
      // (Merge M6, the decided rule: "ok £12 lunch and £3 bus" is no clear yes now, nothing logged and the item asked again; the two spends
      // said on their own still let it go with its line first.)
      const out = await w.asks('£12 lunch and £3 bus');
      expect(out[0]).toMatch(line);
      expect(out.at(-1)).toMatch(/\?$/);
    });
    it(`${ctx} + "it should have been £15 but they charged £18"`, async () => {
      const w = await person();
      for (const s of steps) { if (s === '+40') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; } await w.asks(s); }
      const out = await w.asks('it should have been £15 but they charged £18');
      expect(out[0]).toMatch(line);
      expect(out.join('\n')).not.toMatch(/£33|Log £15/);
    });
    it(`${ctx} + "save £300 for a bike by march": the line before the goal read-back`, async () => {
      const w = await person();
      for (const s of steps) { if (s === '+40') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; } await w.asks(s); }
      const out = await w.asks('save £300 for a bike by march');
      expect(out[0]).toMatch(line);
      expect(out.at(-1)).toMatch(/1 Yes, start it/);
    });
  }
});

describe('N6: a spend at "Which goal should the £100 go into?" is no pick', () => {
  for (const text of ['spent £30 on lunch', '£15 coffee', 'spent £15 on a taxi']) {
    it(text, async () => {
      const w = await person();
      await w.asks('add £100 to my goal');
      const goals = JSON.stringify(w.s().goals.map((g) => g.saved));
      const before = cashOf(w.s()).length;
      const out = await w.asks(text);
      expect(JSON.stringify(w.s().goals.map((g) => g.saved))).toBe(goals);
      expect(cashOf(w.s()).length).toBe(before + 1);
      expect(out.at(-1)).toMatch(/Which goal should the £100 go into\?/);
    });
  }
  it('"split £30 taxi with sam": the pick is let go in its line first, then the split read-back', async () => {
    const w = await person();
    await w.asks('add £100 to my goal');
    const out = await w.asks('split £30 taxi with sam');
    expect(out[0]).toBe('OK, I\'ve left your goals as they are.');
    expect(out.at(-1)).toMatch(/Shall I save it\?$/);
  });
});

describe('N8: a past named day with its year is never told it has not happened yet', () => {
  for (const text of ['how much did i spend on christmas 2025', 'how much did i spend on boxing day last year']) {
    it(text, async () => {
      const w = await person();
      w.clock.set('2026-12-18T12:00:00Z');
      expect((await w.asks(text)).join('\n')).not.toMatch(/hasn't happened yet/);
    });
  }
  it('christmas this year, asked on 18 Dec, still gets the honest future line', async () => {
    const w = await person();
    w.clock.set('2026-12-18T12:00:00Z');
    expect((await w.asks('how much will i spend on christmas')).join('\n')).toMatch(/hasn't happened yet/);
  });
});

describe('N11: two spends at the "did you mean" menu and the bank-duplicate question are both logged', () => {
  it('menu', async () => {
    const w = await person();
    await w.asks("couldn't resist £8 on sweets at tesco");
    expect(w.s().flow?.type).toBe('clarify');
    // (Merge M6, findings 3 and 5, expectation changed: "ok £12 lunch and £3 bus" is no clear yes and a yes is never the menu's answer:
    // nothing logged, the menu asked again. The two spends alone are logged as before.)
    const before = cashOf(w.s());
    const ok = await w.asks('ok £12 lunch and £3 bus');
    expect(cashOf(w.s())).toEqual(before);
    expect(ok.join('\n')).toMatch(/^I didn't catch that\./);
    const out = await w.asks('£12 lunch and £3 bus');
    expect(cashOf(w.s())).toEqual(expect.arrayContaining(['1200:LUNCH', '300:BUS']));
    expect(out.at(-1)).toMatch(/Did you mean one of these\?/);
  });
  it('bank duplicate', async () => {
    const w = await person();
    w.edit((st) => { st.txns.push({ id: 'tl_pret', date: w.snap().today, amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' } as Txn); });
    await w.asks('spent £12 on lunch');
    expect(w.s().flow?.type).toBe('same_payment');
    await w.asks('£5 coffee and £3 bus');
    expect(cashOf(w.s())).toEqual(expect.arrayContaining(['500:COFFEE', '300:BUS']));
  });
});

describe('N13, N14: narrow lows', () => {
  it('N13: a payee step let go by a spend says its amount-free line', async () => {
    const w = await person();
    await w.asks('add my bank details');
    expect(w.s().flow?.type).toBe('payee');
    const out = await w.asks('spent £7 on lunch');
    expect(w.s().flow?.type).not.toBe('payee');
    expect(out.join('\n')).toMatch(/£7 on lunch/);
    expect(out.at(-1)).toBe("I've let the earlier question go, so nothing was saved from it.");
  });
  it('N14 a: "spent £5 on no" at a split read-back logs nothing', async () => {
    const w = await person();
    await w.asks('split £48 dinner with jay');
    const before = cashOf(w.s()).length;
    const out = await w.asks('spent £5 on no');
    expect(cashOf(w.s()).length).toBe(before);
    expect(out.join('\n')).toMatch(/what was it on\?/);
  });
  it('N14 c: the leftover offer × "no wait it was £15": its no, and no "send it again" advice', async () => {
    const w = await person();
    const g = w.s().goals[0];
    w.edit((st) => { st.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
    await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 Keep it`);
    const out = await w.asks('no wait it was £15');
    expect(out.join('\n')).not.toMatch(/send it again/);
  });
});
