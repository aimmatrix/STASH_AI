// Merge round M5 (review MR3b, findings 1 and 2), rules only.
// 1. At "Which goal should the £100 go into?" only the goal's own name (with pick filler) is an answer. A text with a figure or a word of
//    its own, "add £20 to holiday", "spent £20 on holiday", "take £20 out of holiday", is a message of its own: the asked £100 never moves.
// 2. At the bank-duplicate question, "ok £12 lunch and £3 bus" says the asked spend again: it is never logged a second time.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { toLocalIsoDay } from '../src/clock';
import { timeZoneFor } from '../src/bank/countries';
import type { UserState } from '../src/types';

async function person() {
  const w = await chat({ switches: [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'], llm: null, env: {} });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  refresh(st, w.clock.now());
  w.store.put(st);
  const asks = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return w.say(text); };
  const edit = (f: (s: UserState) => void) => { const s = w.s(); f(s); refresh(s, w.clock.now()); w.store.put(s); };
  return { ...w, asks, edit };
}
const saved = (s: UserState) => Object.fromEntries(s.goals.map((g) => [g.name, g.saved]));
const spends = (s: UserState, before: Set<string>) => s.txns.filter((x) => !before.has(x.id)).map((x) => `${x.description} ${(x.amount / 100).toFixed(2)}`).sort();

describe('M5 (MR3b 1): the goal pick takes only a goal\'s own name', () => {
  // [text, what the asked £100 does, the goal figures that may change (pence added), spends logged]
  const ROWS: [string, Record<string, number>, string[]][] = [
    ['holiday', { Holiday: 10000 }, []],
    ['the italy one', { 'Italy holiday': 10000 }, []],
    ['the holiday one please', { Holiday: 10000 }, []],
    ['put it in holiday', { Holiday: 10000 }, []],
    ['add £20 to holiday', { Holiday: 2000 }, []],
    ['£20 into holiday', { Holiday: 2000 }, []],
    ['add £20 to holiday please', { Holiday: 2000 }, []],
    ['move £30 to italy holiday', { 'Italy holiday': 3000 }, []],
    ['spent £20 on holiday', {}, ['HOLIDAY -20.00']],
    ['holiday £20', {}, ['HOLIDAY -20.00']],
    ['£12 holiday snacks', {}, ['HOLIDAY SNACKS -12.00']],
    ['spent £8 on holiday stuff', {}, ['HOLIDAY STUFF -8.00']],
    ['spent £40 on italy flights', {}, ['ITALY FLIGHTS -40.00']],
    ['take £20 out of holiday', {}, []],
    ['how much is in holiday', {}, []],
    ['holiday stuff', {}, []],
  ];
  for (const [text, moved, logged] of ROWS) {
    it(`"${text}": ${Object.keys(moved).length ? JSON.stringify(moved) : 'nothing goes into a goal'}${logged.length ? `, logs ${logged.join(', ')}` : ''}`, async () => {
      const w = await person();
      const out = await w.asks('add £100 to my goal');
      expect(out.join('\n')).toMatch(/Which goal should the £100 go into\?/);
      const b = saved(w.s());
      const ids = new Set(w.s().txns.map((x) => x.id));
      await w.asks(text);
      const a = saved(w.s());
      const diff = Object.fromEntries(Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => [k, a[k] - b[k]]));
      expect(diff).toEqual(moved);
      expect(spends(w.s(), ids)).toEqual(logged);
    });
  }
});

describe('M5 (MR3b 2): the asked spend said again at the bank-duplicate question is not a second spend', () => {
  const pret = (w: Awaited<ReturnType<typeof person>>) => w.edit((st) => {
    st.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(st.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' } as UserState['txns'][number]);
  });
  // (Merge M6, MR3a finding 5, the decided rule, expectation changed: "ok £12 lunch and £3 bus", "yes …", "ok £5 coffee and £3 bus" are no
  // clear yes, the spends following the "ok" with no joiner: nothing is logged and the question is asked again. Without the "ok" they
  // are spends of their own, read as before.)
  for (const [text, logged] of [
    ['ok £12 lunch and £3 bus', []],
    ['yes £12 lunch and £3 bus', []],
    ['£12 lunch and £3 bus', ['BUS -3.00']],
    ['£12 lunch, £3 bus and £5 coffee', ['BUS -3.00', 'COFFEE -5.00']],
    ['ok £5 coffee and £3 bus', []],
    ['£5 coffee and £3 bus', ['BUS -3.00', 'COFFEE -5.00']],
  ] as [string, string[]][]) {
    it(`"${text}": logs ${logged.join(', ')}, never a second lunch; the question is asked again last`, async () => {
      const w = await person();
      pret(w);
      const first = await w.asks('spent £12 on lunch');
      expect(first[first.length - 1]).toMatch(/Is that the £12 Pret A Manger from your bank\?/);
      const ids = new Set(w.s().txns.map((x) => x.id));
      const out = await w.asks(text);
      expect(spends(w.s(), ids)).toEqual(logged);
      expect(w.s().txns.filter((x) => x.description === 'LUNCH')).toHaveLength(1);
      expect(w.s().flow?.type).toBe('same_payment');
      expect(out[out.length - 1]).toMatch(/Is that the £12 Pret A Manger from your bank\?$/);
    });
  }
  it('then "yes" counts the lunch once', async () => {
    const w = await person();
    pret(w);
    await w.asks('spent £12 on lunch');
    await w.asks('£12 lunch and £3 bus'); // (Merge M6: without the "ok", which made it no clear yes)
    await w.asks('yes');
    expect(w.s().txns.filter((x) => x.description === 'LUNCH')).toHaveLength(0);
    const today = await w.asks('how much did i spend today');
    expect(today[0]).toMatch(/^\*£15 spent today\.\*/);
  });
});
