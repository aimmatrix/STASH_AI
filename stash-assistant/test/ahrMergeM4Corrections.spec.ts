// Merge M4 (MR2b N1, N2, N9, N10, N12; the owner's decisions): the reviewer's 102 correction texts (mr2b-scratch/b2_cur.spec.ts, its rows
// unchanged) as a kept test. At "Do you mean the £12 on lunch? Reply yes to make it £15, or no to leave it." only three things count: a
// plain yes (the offered amount, once), a text naming nothing but that spend with one amount (that amount, once; above zero and not the
// same), a plain no. Anything else lets the ask go with its one line FIRST, nothing about that spend changes, and the text is read as
// normal. A "the £X was £Y" text is never a summed spend; a correction never logs a second spend; when two spends could be meant, it asks.
import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';
import type { Txn, UserState } from '../src/types';

type W = Awaited<ReturnType<typeof person>>;
const go = async (w: W, steps: string[]) => {
  for (const s of steps) {
    if (s.startsWith('@+')) { const h = Number(s.slice(2, -1)); w.clock.set(new Date(w.clock.now().getTime() + h * 3600_000).toISOString()); continue; }
    if (s.startsWith('@')) { w.clock.set(s.slice(1)); continue; }
    if (s.startsWith('!pret')) { w.edit((st) => { st.txns.push({ id: 'tl_pret', date: w.snap().today, amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' } as Txn); }); continue; }
    await w.asks(s);
  }
};
const cash = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual').map((t) => `${-t.amount}:${t.description}`).sort();
const Q = 'how much is left this week';
const ASK = ['spent £12 on lunch', Q, 'no it was £15'];
const ASKC = ['spent £4 on coffee', 'spent £12 on lunch', Q, 'no it was £15'];
const STAYS = /^Okay, it stays at £12\.$/;

/** [text, the cash spends after (sorted "pence:LABEL"), the first reply, the flow left] */
interface Want { cash?: string[]; first?: RegExp; flow?: string; never?: RegExp }
const L12 = '1200:LUNCH';
const A: [string, Want][] = [
  ['yes', { cash: ['1500:LUNCH'] }], ['no', { cash: [L12], first: STAYS }], ['yes it was £16', { cash: ['1600:LUNCH'] }], ['yes please', { cash: ['1500:LUNCH'] }],
  ['yep', { cash: ['1500:LUNCH'] }], ['ok', { cash: ['1500:LUNCH'] }], ['sure', { cash: ['1500:LUNCH'] }], ['nope', { cash: [L12], first: STAYS }], ['nah', { cash: [L12], first: STAYS }],
  ['yes £15', { cash: ['1500:LUNCH'] }], ['yes it was £12', { cash: [L12], first: STAYS }], ['make it £16', { cash: ['1600:LUNCH'] }], ['lunch was £16', { cash: ['1600:LUNCH'] }],
  ['no it was £18', { cash: ['1800:LUNCH'] }], ['no it was £15', { cash: ['1500:LUNCH'] }],
  // (Terra round 4, H7, expectation changed: a message of its own with no yes or no in front, "spent £5 on coffee", "the bus was £3", a
  // question, is done as typed FIRST and the correction ask is put again after it, once (it stays open). Was: "Okay, it stays at £12."
  // first and the ask gone, which read "scrap the drink" as the no.)
  ['spent £5 on coffee', { cash: ['500:COFFEE', L12], first: /^Got it, £5 on coffee/, flow: 'redo' }], ['£5 coffee', { cash: ['500:COFFEE', L12], first: /^Got it, £5 on coffee/, flow: 'redo' }],
  ['coffee £5', { cash: ['500:COFFEE', L12], first: /^Got it, £5 on coffee/, flow: 'redo' }],
  ['the bus was £3', { cash: [L12, '300:BUS'], first: /^Got it, £3 on bus/, flow: 'redo' }], ['it was £5 on coffee', { cash: ['500:COFFEE', L12], first: /^Got it, £5 on coffee/, flow: 'redo' }],
  ["that's £20 on shoes", { first: /^Got it, £20 on shoes/, flow: 'redo' }],
  ['the £12 was food', { cash: [L12], first: /already under Food/, flow: 'redo' }], ['it was food', { cash: [L12], flow: 'redo' }], ['yes and £3 bus', { cash: [L12, '300:BUS'], first: STAYS }],
  // (Merge M7, MR4a finding 7, expectation changed: a yes that is no clear reply, "yes but £3 bus", logs NOTHING at the correction ask;
  // the ask is put again once with the take-back line.)
  ['yes but £3 bus', { cash: [L12], first: /^Okay, I haven't done anything yet\./, flow: 'redo' }], [Q, { cash: [L12], first: /left this week/, flow: 'redo' }],
  // (Merge M6, MR3a finding 8, expectation changed: a lone "👍" is a yes at the correction question too: the offered £15, once.)
  ['👍', { cash: ['1500:LUNCH'] }], ['undo', { cash: [L12], first: STAYS, flow: 'undo_confirm' }],
  ['no £15', { cash: ['1500:LUNCH'] }], ['yes the lunch', { cash: ['1500:LUNCH'] }], ['make it £0', { cash: [L12], first: /^I haven't changed it/ }], ['it was £0', { cash: [L12], first: /^I haven't changed it/ }],
  ['yes it was £0', { cash: [L12], first: /^I haven't changed it/ }], ['1', { cash: [L12], first: STAYS }], ['2', { cash: [L12], first: STAYS }], ['YES', { cash: ['1500:LUNCH'] }],
  ['yes lunch was £15', { cash: ['1500:LUNCH'] }], ['it was £15', { cash: ['1500:LUNCH'] }], ['no it was £15 not £12', { cash: ['1500:LUNCH'] }], ['make it £5000', { cash: ['500000:LUNCH'] }],
  ['split it with jay', { cash: [L12], first: STAYS, flow: 'split' }], ['the taxi was £15', { cash: [L12, '1500:TAXI'], first: /^Got it, £15 on taxi/, flow: 'redo' }],
  ['no, the dinner was £15', { cash: ['1500:DINNER', L12], first: STAYS }], ['make the dinner £20', { first: /can't see a dinner/, flow: 'redo' }], ['no I meant yesterday', { cash: [L12], first: STAYS }],
  ['yes, and how much is left today?', { cash: [L12], first: STAYS }], ['no and how much is left today?', { cash: [L12], first: STAYS }], ['it was £15.50', { cash: ['1550:LUNCH'] }],
  ['yes £16 actually', { cash: ['1600:LUNCH'] }],
];
const COFFEE: [string, Want][] = [
  ['no the coffee', { cash: ['400:COFFEE', L12], first: STAYS }], ['the coffee was £15', { cash: ['400:COFFEE', L12], first: STAYS, flow: 'redo' }],
  ['change the coffee to £6', { cash: ['400:COFFEE', L12], first: STAYS, flow: 'redo' }], ['no, the £4 was £6', { cash: ['400:COFFEE', L12], first: STAYS, flow: 'redo' }],
  ['coffee was £6 not £4', { cash: ['400:COFFEE', L12], first: STAYS, flow: 'redo' }],
];
const SUM = /Log £(?:27|54|17|19)\b/;
// [label, setup, texts, the cash spends after the last text, the last reply]
const OTHER: [string, string[], string[], string[], RegExp?][] = [
  ...[[Q], ['spent £5 on coffee'], ['@+3h'], ['split £48 dinner with jay'], ['what can i spend today'], ['👍'], ['save £300 for a bike by march']]
    .map((mid): [string, string[], string[], string[]] => [`ask, then ${mid.join(',')}, then yes`, [...ASK, ...mid], ['yes'],
      // (Merge M6, finding 8: "👍" is the ask's yes now: the lunch becomes £15, and the later "yes" finds nothing open.)
      // (Terra round 4, H7: a message of its own that asks nothing newer, "how much is left this week", "spent £5 on coffee", "what can i
      // spend today", has the ask put again after it, so the later "yes" is its yes: the lunch becomes £15.)
      mid[0] === 'spent £5 on coffee' ? ['500:COFFEE', '1500:LUNCH'] : mid[0] === 'split £48 dinner with jay' ? ['4800:DINNER', L12] : mid[0] === '👍' || mid[0] === Q || mid[0] === 'what can i spend today' ? ['1500:LUNCH'] : [L12]]),
  ['B yes', ['spent £12 on lunch', 'spent £12 on taxi', Q, 'no it was £15'], ['yes'], [L12, '1500:TAXI']],
  ['B lunch was £15 not £12', ['spent £12 on lunch', 'spent £12 on taxi', Q, 'no it was £15'], ['lunch was £15 not £12'], [L12, '1200:TAXI'], /Do you mean the £12 on lunch\?/],
  ['B the lunch was £15', ['spent £12 on lunch', 'spent £12 on taxi', Q, 'no it was £15'], ['the lunch was £15'], [L12, '1200:TAXI'], /Do you mean the £12 on lunch\?/],
  ['B no the lunch', ['spent £12 on lunch', 'spent £12 on taxi', Q, 'no it was £15'], ['no the lunch'], [L12, '1200:TAXI']],
  ['B the taxi was £15', ['spent £12 on lunch', 'spent £12 on taxi', Q, 'no it was £15'], ['the taxi was £15'], [L12, '1500:TAXI']],
  ['B change the lunch to £15', ['spent £12 on lunch', 'spent £12 on taxi', Q, 'no it was £15'], ['change the lunch to £15'], [L12, '1200:TAXI'], /Do you mean the £12 on lunch\?/],
  ['B2 two £12: which one', ['spent £12 on lunch', 'spent £12 on taxi', Q], ['the £12 was £15'], [L12, '1200:TAXI'], /^Which one: the £12 on taxi or the £12 on lunch\?/],
  ['B3', ['spent £12 on lunch', 'spent £12 on taxi', Q], ['lunch was £15 not £12'], [L12, '1200:TAXI'], /Do you mean the £12 on lunch\?/],
  ['C lunch yesterday', ['@2026-11-09T13:00:00Z', 'spent £12 on lunch', '@2026-11-10T12:00:00Z', Q], ['no it was £15', 'yes'], [L12]],
  // (Decision kept from ahrPolishFix5: a bare "the lunch was £15" the next day is today's lunch; yesterday's stays.)
  ['C2 lunch yesterday', ['@2026-11-09T13:00:00Z', 'spent £12 on lunch', '@2026-11-10T12:00:00Z'], ['the lunch was £15'], [L12, '1500:LUNCH']],
  ['D last change a top-up: no yes / no ask', ['spent £12 on lunch', 'add £20 to holiday', 'no it was £15'], ['yes'], [L12]],
  ['D no', ['spent £12 on lunch', 'add £20 to holiday', 'no it was £15'], ['no'], [L12]],
  ['D no the holiday', ['spent £12 on lunch', 'add £20 to holiday', 'no it was £15'], ['no the holiday'], [L12]],
  // ("the holiday was £15" after a top-up. Open items, 19 Nov: fixed: the £20 went into a goal, so nothing is logged and one line says how
  // to change it. Was: logged as a £15 "holiday" spend.)
  ['D the holiday was £15', ['spent £12 on lunch', 'add £20 to holiday', 'no it was £15'], ['the holiday was £15'], [L12], /went into Holiday, so it isn't a spend/],
  ['E2 bank £12 + coffee: the ask names the coffee, a yes changes it', ['!pret', 'spent £4 on coffee', Q], ['no it was £15', 'yes'], ['1500:COFFEE']],
  ['F2 split £24 → £30: asked, nothing changed', ['split £24 lunch with jay', 'yes', Q], ['the £24 was £30'], ['2400:LUNCH'], /Do you mean the £24 on lunch\?/],
  ['I4 the ask names the £9 lunch', ['spent £12 on lunch', 'spent £9 on lunch', Q, 'no it was £15'], ['the lunch was £15'], [L12, '1500:LUNCH']],
  ['E bank £12 only', ['!pret', 'spent £4 on coffee', Q], ['the £12 was £15', 'yes'], ['400:COFFEE']],
  ['F split share', ['split £24 lunch with jay', 'yes', Q], ['no it was £30', 'yes'], ['2400:LUNCH']],
  ['F3 split, £12', ['split £24 lunch with jay', 'yes', Q], ['the £12 was £15'], ['2400:LUNCH'], /^I can't find a £12 payment/],
  ['G top-up only', ['add £20 to holiday', Q], ['no it was £15', 'yes'], []],
  ['G2 coffee then top-up', ['spent £4 on coffee', 'add £20 to holiday', Q], ['no it was £15', 'yes'], ['400:COFFEE']],
  ['H zero', ['spent £12 on lunch', Q], ['the £12 was £0'], [L12], /^I haven't changed it/],
  ['H2 negative', ['spent £12 on lunch', Q], ['the £12 was -£5'], [L12], /^I haven't changed it/],
  ['I two lunches, direct', ['spent £12 on lunch', 'spent £9 on lunch', Q], ['lunch was £15 not £12'], [L12, '900:LUNCH'], /Do you mean the £12 on lunch\?/],
  ['I2', ['spent £12 on lunch', 'spent £9 on lunch', Q, 'no it was £15'], ['yes'], [L12, '1500:LUNCH']],
  ['I3', ['spent £12 on lunch', 'spent £9 on lunch', Q, 'no it was £15'], ['lunch was £15 not £12'], [L12, '900:LUNCH'], /Do you mean the £12 on lunch\?/],
  ['J lunch last week', ['@2026-11-02T13:00:00Z', 'spent £12 on lunch', '@2026-11-10T12:00:00Z', 'spent £4 on coffee', Q], ['change the lunch to £15', 'yes'], ['400:COFFEE', L12]],
  ['J2 lunch last week only', ['@2026-11-02T13:00:00Z', 'spent £12 on lunch', '@2026-11-10T12:00:00Z', Q], ['change the lunch to £15', 'yes'], [L12]],
  ['K owe £12', ['spent £4 on coffee', 'Sam owes me £12', 'yes', Q], ['the £12 was £15', 'yes'], ['400:COFFEE']],
  ['K2 owe £12, ask', ['spent £4 on coffee', 'Sam owes me £12', 'yes', Q], ['no it was £15', 'yes'], ['400:COFFEE']],
];

describe('MR2b corrections: the ask and "the £X was £Y"', () => {
  it('the ask (lunch £12 → £15) × 49 replies, and with a coffee too × 5', async () => {
    const wrong: string[] = [];
    for (const [setup, rows] of [[ASK, A], [ASKC, COFFEE]] as const) {
      for (const [text, want] of rows) {
        const w = await person();
        await go(w, setup);
        expect(w.s().flow?.type, text).toBe('redo');
        const out = await w.asks(text);
        const s = w.s();
        const got = cash(s);
        if (want.cash && JSON.stringify(got) !== JSON.stringify([...want.cash].sort())) wrong.push(`${text}: cash ${JSON.stringify(got)}`);
        if (!want.cash && got.filter((x) => x.endsWith(':LUNCH')).join() !== L12) wrong.push(`${text}: lunch changed ${JSON.stringify(got)}`);
        if (want.first && !want.first.test(out[0] ?? '')) wrong.push(`${text}: first ${JSON.stringify(out[0])}`);
        if ((s.flow?.type ?? '-') !== (want.flow ?? '-')) wrong.push(`${text}: flow ${s.flow?.type}`);
        if (out.some((m) => SUM.test(m))) wrong.push(`${text}: a summed amount offered`);
        if (out.length === 0) wrong.push(`${text}: no reply`);
      }
    }
    expect(wrong).toEqual([]);
  }, 600_000);
  it('later yes, two spends of one amount, a spend yesterday or last week, a top-up, a bank payment, a split, zero, an owe', async () => {
    const wrong: string[] = [];
    for (const [label, setup, texts, want, last] of OTHER) {
      const w = await person();
      await go(w, setup);
      let out: string[] = [];
      const all: string[] = [];
      for (const t of texts) { out = await w.asks(t); all.push(...out); }
      const got = cash(w.s());
      if (JSON.stringify(got) !== JSON.stringify([...want].sort())) wrong.push(`${label}: cash ${JSON.stringify(got)} :: ${all.join(' // ')}`);
      if (last && !out.some((m) => last.test(m))) wrong.push(`${label}: reply ${JSON.stringify(out)}`);
      if (all.some((m) => SUM.test(m))) wrong.push(`${label}: a summed amount offered`);
    }
    expect(wrong).toEqual([]);
  }, 600_000);
});
