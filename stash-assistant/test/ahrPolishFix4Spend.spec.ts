// Fix round 4 (18 Nov 2026): spends read end to end (the real router, no model). Items 3 (H-3, two spends in one text), 7 (M-2, two spends
// and the bank's own payment), 5 (H-5, corrections), 8 (M-3, a correction to a split's spend), 10 (spends lost or wrong) and 11 (undo by
// label, gibberish, labels). Each row says what is logged (pence, in order) or that nothing is. Hand-back: docs/stash-assistant/AHR-POLISH-FIX4.md.
import { describe, it, expect } from 'vitest';
import { person } from './support/understandPerson';
import { TWO } from './support/consentPlay';
import { toLocalIsoDay } from '../src/clock';
import { timeZoneFor } from '../src/bank/countries';
import type { Txn, UserState } from '../src/types';

const added = (was: UserState, now: UserState) => now.txns.filter((t) => t.id.startsWith('cash_') && !was.txns.some((x) => x.id === t.id));
async function said(text: string, before: string[] = []) {
  const p = await person({ goals: TWO });
  const r = await p.run(text, before);
  return { out: r.out, logged: added(r.was, r.now).map((t) => -t.amount), labels: added(r.was, r.now).map((t) => t.description), r, p };
}

/**
 * Item 3 (H-3): 40 two-spend texts. [text, pence logged in order]; [] = nothing logged (the menu or a question). Two spends log together
 * only when every part is plainly a spend of its own; a second part that is part of the first, for someone else, on another day or not
 * meant never adds to the first.
 */
export const TWO_SPENDS: [string, number[]][] = [
  // Both plainly spends: both logged.
  ['bought a £7 book and a £4 card', [700, 400]], ['spent £8 on lunch and £3 on a drink', [800, 300]],
  ['paid £40 for petrol and £2 for a coffee', [4000, 200]], ['bought a £10 book plus a £3 bookmark', [1000, 300]],
  ['£6 breakfast then £9 lunch', [600, 900]], ['got a £7 sandwich and another £2 coffee', [700, 200]],
  ['spent £5 on a coffee and then £6 on cake', [500, 600]], ['£9 pizza and £3 drinks', [900, 300]],
  ['had a £6 breakfast and a £4 latte', [600, 400]], ['£4 coffee and £4.50 cake', [400, 450]],
  ['grabbed a £3 coffee and £2.50 croissant', [300, 250]], ['spent £15 at boots and £4 at greggs', [1500, 400]],
  ['paid £12 for a cab, £20 for dinner', [1200, 2000]], ['£2 parking and £18 cinema', [200, 1800]],
  ['spent £30 on a dress and £30 on shoes', [3000, 3000]], ['£11 on a takeaway + £2 on a drink', [1100, 200]],
  ['spent £6 on stamps and £9 on a card', [600, 900]], ['£5 sandwich, £2 crisps', [500, 200]],
  ['£4 bus, £12 lunch and £3 coffee', [400, 1200, 300]], ['paid £30 for tickets & £8 for parking', [3000, 800]],
  // Not plainly separate: nothing logged without a question.
  ['spent £40 at tesco and £12 of it was wine', []], ['spent £20 on drinks and £15 of that on shots', []],
  ["£40 dinner and £10 of it was jay's", []], ['spent £60 on shopping and £20 was for jay', []],
  ['spent £50 this week and £10 today', []], ['£9 cinema and £9 for jay', []], ['spent £5 on coffee and £3', []],
  ['spent £10 on lunch and £5 on coffee lol jk', []], ['spent £12 on lunch and £5 on coffee for sam', []],
  ['spent £30 on dinner and £30 on dinner yesterday', []], ['spent £100 and £50', []], ['£3 coffee + £2', []],
  ['spent £20 on petrol, then £10', []], ['spent £30 on food and £10 of those were snacks', []],
  ['spent £45 on clothes and £15 was a gift for mum', []], ['spent £25 at asda and £5 was cashback', []],
  ['paid £40 for a meal and £20 of it was mine', []], ['spent £15 on lunch and £6 of that was dessert', []],
  ['spent £30 on drinks and £10 yesterday', []], ["paid £18 for lunch and £9 was sam's half", []],
];

describe('item 3 (H-3): two spends in one text log together only when each is plainly a spend of its own', () => {
  it('holds 40, both kinds', () => {
    expect(TWO_SPENDS).toHaveLength(40);
    expect(TWO_SPENDS.filter(([, w]) => w.length > 0)).toHaveLength(20);
  });
  it.each(TWO_SPENDS)('"%s"', async (text, want) => {
    const { logged, out } = await said(text);
    expect(logged).toEqual(want);
    if (want.length === 0) expect(out).not.toMatch(/^(?:Logged|Got it)/);
    else expect(out).toMatch(/^Logged /);
  });
  // The reviewer's five: never the sum.
  it.each([
    ['spent £40 at tesco and £12 of it was wine', 5200], ['spent £20 on drinks and £15 of that on shots', 3500],
    ["£40 dinner and £10 of it was jay's", 5000], ['spent £60 on shopping and £20 was for jay', 8000], ['spent £50 this week and £10 today', 6000],
  ] as [string, number][])('"%s" never logs the sum', async (text, sum) => {
    const { logged } = await said(text);
    expect(logged).not.toContain(sum);
    expect(logged.reduce((n, x) => n + x, 0)).toBeLessThan(sum);
  });
});

/** A bank payment the person's linked bank already has today. */
function bankPayment(p: Awaited<ReturnType<typeof person>>, amount: number, what: string, id = 'tl_pret'): void {
  const st = p.s();
  const today = toLocalIsoDay(p.clock.now(), timeZoneFor(st.profile));
  const t: Txn = { id, date: today, amount: -amount, description: what.toUpperCase(), counterparty: what, type: 'card', category: 'Food' };
  st.txns.push(t);
  p.store.put(st);
}

describe('item 7 (M-2): two spends never skip the bank-duplicate question', () => {
  it('£12 Pret in the bank, "spent £12 on lunch and £5 on coffee": the coffee is logged, the lunch is asked about', async () => {
    const p = await person({ goals: TWO });
    bankPayment(p, 1200, 'Pret A Manger');
    const r = await p.run('spent £12 on lunch and £5 on coffee');
    const got = added(r.was, r.now).map((t) => -t.amount);
    expect(got).toEqual([500, 1200]); // until they answer both count, as for one spend
    expect(r.out).toMatch(/^Logged £5 coffee\. /);
    expect(r.out).toMatch(/Is that the £12 Pret A Manger from your bank\?/);
    expect(r.now.flow).toMatchObject({ type: 'same_payment', bankId: 'tl_pret' });
    // "yes": one payment for the lunch (the bank's), the coffee stays.
    const y = await p.run('yes');
    const cash = y.now.txns.filter((t) => t.id.startsWith('cash_')).map((t) => -t.amount);
    expect(cash).toEqual([500]);
    expect(y.now.txns.some((t) => t.id === 'tl_pret')).toBe(true);
  });

  it('both parts look like bank payments: never two questions at once, nothing logged without a question', async () => {
    const p = await person({ goals: TWO });
    bankPayment(p, 1200, 'Pret A Manger');
    bankPayment(p, 500, 'Costa Coffee', 'tl_costa');
    const r = await p.run('spent £12 on lunch and £5 on coffee');
    expect(added(r.was, r.now)).toEqual([]);
  });

  it('no bank payment like either: both logged, no question (unchanged)', async () => {
    const p = await person({ goals: TWO });
    bankPayment(p, 4400, 'Tesco');
    const r = await p.run('spent £12 on lunch and £5 on coffee');
    expect(added(r.was, r.now).map((t) => -t.amount)).toEqual([1200, 500]);
    expect(r.now.flow).toBeUndefined();
  });
});

/** Item 5 (H-5): corrections after "spent £12 on lunch": [text, the lunch's amount after]. Never a new spend. */
export const CORRECTIONS: [string, number][] = [
  ['no wait it was £15', 1500], ['sorry £15 not £12', 1500], ['£15 actually', 1500], ['oops it was £14', 1400],
  ['it was £18 not £12 sorry', 1800], ['correction: £16', 1600], ['my bad, £13 not £12', 1300], ['the lunch was £14 not £12', 1400],
  ['wait it was £15', 1500], ['it was £15 my bad', 1500], ['£15 sorry', 1500], ['actually it was £15', 1500], ['£15 not £12', 1500],
  ['the lunch was £14', 1400], ['Oops, it was £14!', 1400], ['no wait, sorry, it was £15', 1500],
  // (already held: guards)
  ['make that £20', 2000], ['should have been £10', 1000], ['actually £11', 1100], ['change that to £9', 900],
];
describe('item 5 (H-5): a correction in any common form corrects the last spend, never logs a new one', () => {
  it.each(CORRECTIONS)('"%s"', async (text, want) => {
    const { r, logged } = await said(text, ['spent £12 on lunch']);
    expect(logged).toEqual([]);
    expect(r.now.txns.filter((t) => t.description === 'LUNCH').map((t) => -t.amount)).toEqual([want]);
    expect(r.out).toMatch(/^Changed lunch from £12 to /);
  });
  it.each(['no wait it was £15', 'sorry £15 not £12', 'the lunch was £14 not £12', '£15 actually'])('"%s" a day later: nothing changes, nothing logged, one line', async (text) => {
    const p = await person({ goals: TWO });
    const r = await p.run(text, ['spent £12 on lunch'], 25 * 3600 * 1000);
    expect(added(r.was, r.now)).toEqual([]);
    expect(r.now.txns.filter((t) => t.description === 'LUNCH').map((t) => -t.amount)).toEqual([1200]);
    expect(r.out).toMatch(/haven't changed anything|nothing to change/);
  });
  it('"the taxi was £22" with no recent taxi is a spend as before (a label names only a recent spend of that name)', async () => {
    const { logged } = await said('the taxi was £22', ['spent £12 on lunch']);
    expect(logged).toEqual([2200]);
  });
});

describe('item 8 (M-3): a correction to a split\'s spend never changes one without the other', () => {
  it.each(['actually it was £40 not £30', 'the £30 should be £40', 'the dinner was £40', 'no wait it was £40', 'make that £40'])('"%s"', async (text) => {
    const p = await person({ goals: TWO });
    const r = await p.run(text, ['split £30 dinner with Jay', 'yes']);
    const split = (r.now.splits ?? [])[0];
    expect(split?.totalMinor).toBe(3000);
    expect(r.now.txns.filter((t) => t.description === 'DINNER').map((t) => -t.amount)).toEqual([3000]);
    expect(added(r.was, r.now)).toEqual([]);
    expect(JSON.stringify(r.now.splits)).toBe(JSON.stringify(r.was.splits));
  });
  it('the line says how to change both', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('actually it was £40 not £30', ['split £30 dinner with Jay', 'yes']);
    expect(r.out).toBe('That £30 is split with Jay, so I\'ve left it as it is. To change it, say "cancel the dinner split", then split the new amount.');
  });
  // Fix round 5 (H1): a new amount changes only the last thing logged today. The cancel is a change since, so nothing changes (the line
  // says which spend it found); the split's own line says to split the new amount instead.
  it('once the split is cancelled, the spend is not the last thing: nothing changes, one line names it', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('the £30 should be £40', ['split £30 dinner with Jay', 'yes', 'cancel the dinner split']);
    expect(r.now.txns.filter((t) => t.description === 'DINNER').map((t) => -t.amount)).toEqual([3000]);
    expect(r.out).toMatch(/isn't the last thing you logged today/);
  });
});

describe('item 10: a spend is never lost because something else was in the same text', () => {
  // A spend and a question: the spend is logged with its usual reply, then the question is answered as its own message.
  it.each([
    ['spent £12 on lunch, how much is left today?', [1200], /left to spend today/],
    ['just paid £20 for a haircut, am I still on track?', [2000], /of £\d+ spent\* this week/],
    ["spent £9 on lunch. what's my week looking like?", [900], /of £\d+ spent\* this week/],
    ['bought trainers for £65 - can I afford a meal out too?', [6500], /spent £65 today|this week/],
  ] as [string, number[], RegExp][])('"%s"', async (text, want, answer) => {
    const p = await person({ goals: TWO });
    const w = p.s().outbox.length;
    const r = await p.run(text);
    expect(added(r.was, r.now).map((t) => -t.amount)).toEqual(want);
    const msgs = r.now.outbox.slice(w).map((m) => m.text);
    expect(msgs).toHaveLength(2);
    expect(msgs[0]).toMatch(/^Got it, /);
    expect(msgs[1]).toMatch(answer);
  });

  // Three spends and "&": all logged when every part is plainly a spend.
  it.each([
    ['£4 bus, £12 lunch and £3 coffee', [400, 1200, 300]],
    ['spent £20 on drinks and £15 on food and £10 on a taxi', [2000, 1500, 1000]],
    ['paid £30 for tickets & £8 for parking', [3000, 800]],
  ] as [string, number[]][])('"%s"', async (text, want) => {
    expect((await said(text)).logged).toEqual(want);
  });

  // A spend and a top-up: the spend is logged, the top-up is done as its own message; the menu never sums them.
  it.each([
    ['put £50 in my holiday pot and spent £8 on lunch', 800, 'Holiday', 5000, 'LUNCH'],
    ['bought a £15 shirt, also add £30 to holiday', 1500, 'Holiday', 3000, 'SHIRT'],
    ['spent £10 on lunch and saved £20 to holiday', 1000, 'Holiday', 2000, 'LUNCH'],
    ['spent £5 on coffee and put £10 in my italy holiday pot', 500, 'Italy holiday', 1000, 'COFFEE'],
  ] as [string, number, string, number, string][])('"%s"', async (text, spend, goal, top, label) => {
    const { r, logged, labels } = await said(text);
    expect(logged).toEqual([spend]);
    expect(labels).toEqual([label]);
    const was = r.was.goals.find((g) => g.name === goal)!.saved;
    expect(r.now.goals.find((g) => g.name === goal)!.saved).toBe(was + top);
    expect(r.out).not.toMatch(/Did you mean/);
  });

  it('"was going to cost £50, ended up paying £42" logs £42 (no label from "ended")', async () => {
    const { logged, labels } = await said('was going to cost £50, ended up paying £42');
    expect(logged).toEqual([4200]);
    expect(labels).toEqual(['CASH SPEND']);
  });

  // Never logged: someone else paid, or it was only seen.
  it.each([
    ['saw a £40 jumper I liked', /only looked/], ['my mate spent £50 on drinks', /someone else paid/],
    ['jay paid £30 for dinner', /someone else paid/], ['dinner was £60 but jay paid for it', /someone else paid/],
    ['my sister bought £20 of snacks', /someone else paid|between you and someone else/], ['spotted a £90 coat', /only looked/],
  ] as [string, RegExp][])('"%s" logs nothing, one line', async (text, line) => {
    const { logged, out } = await said(text);
    expect(logged).toEqual([]);
    expect(out).toMatch(line);
  });
  // Guards: the speaker's own spends with a word in front stay spends.
  it.each([
    ['oops spent £20 on snacks', [2000]], ["we'd paid £80 for the hotel", [8000]], ['finally paid £30 for the gym', [3000]],
    ['literally spent £12 on chips', [1200]], ['found a £15 top in the sale', [1500]], ['ugh paid £9 for parking', [900]],
  ] as [string, number[]][])('"%s" still logs', async (text, want) => {
    expect((await said(text)).logged).toEqual(want);
  });
});

describe('item 11: undo by label, the re-asked undo figure, gibberish, labels', () => {
  const cashOf = (s: UserState) => s.txns.filter((t) => t.id.startsWith('cash_')).map((t) => `${-t.amount}:${t.description}`);
  it.each([
    ['undo the coffee', ['spent £12 on lunch and £5 on coffee'], ['1200:LUNCH']],
    ['remove the lunch', ['spent £12 on lunch and £5 on coffee'], ['500:COFFEE']],
    ['undo the lunch', ['spent £12 on lunch', 'spent £3 on coffee'], ['300:COFFEE']],
    ['undo the coffee', ['spent £5 on coffee'], []],
  ] as [string, string[], string[]][])('"%s" after %j', async (text, before, left) => {
    const p = await person({ goals: TWO });
    const r = await p.run(text, before);
    expect(cashOf(r.now)).toEqual(left);
    expect(r.out).toMatch(/^Removed: /);
  });
  it('two coffees: nothing changes, one line asks which by amount; "undo the £4 coffee" then takes that one', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('undo the coffee', ['spent £3 on coffee', 'spent £4 on coffee']);
    expect(cashOf(r.now)).toEqual(['300:COFFEE', '400:COFFEE']);
    expect(r.out).toMatch(/^Which one: the £4 on coffee or the £3 on coffee\?/);
    const y = await p.run('undo the £4 coffee');
    expect(cashOf(y.now)).toEqual(['300:COFFEE']);
  });
  it('after "undo the coffee", a bare "undo" takes back the rest of that two-spend log', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('undo', ['spent £12 on lunch and £5 on coffee', 'undo the coffee']);
    expect(cashOf(r.now)).toEqual([]);
  });
  it('"undo the tea" with no tea: nothing changes, one line; "delete my account" is still the deletion request', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('undo the tea', ['spent £5 on coffee']);
    expect(cashOf(r.now)).toEqual(['500:COFFEE']);
    expect(r.out).toMatch(/can't find that to undo/);
    expect((await p.run('delete my account')).out).toMatch(/Reply DELETE/);
  });
  it('a re-asked undo question quotes the figure as it stands after a correction', async () => {
    const p = await person({ goals: TWO });
    await p.say('spent £12 on lunch');
    p.step(3600_000);
    await p.say('what can I spend today?');
    await p.say('undo');
    await p.say('actually it was £18 not £12');
    const r = await p.run('yes');
    expect(r.out).toContain('Undo the £18 on lunch?');
    expect(r.out).not.toContain('£12');
  });
  it('gibberish: w is a vowel only in a Welsh-looking word', async () => {
    const { gibberish } = await import('../src/brain/deflect');
    for (const g of ['sdfwkjhg', 'wkjhgfd', 'qwkjhgfw', 'jkwhdfgx']) expect(gibberish(g), g).toBe(true);
    for (const w of ['Llwchwr', 'cwmbran', 'Pwllheli', 'crwth', 'cwtch', 'rhythm', 'hmm', 'gwrych']) expect(gibberish(w), w).toBe(false);
  });
  it.each([
    ['lunch was £11 innit', 1100, 'LUNCH'], ['bout £7 on a kebab', 700, 'KEBAB'], ['spnet £14 on a takeaway', 1400, 'TAKEAWAY'],
    ['sepnt £9 on lunch', 900, 'LUNCH'], ["we'd spent £100 by lunchtime", 10000, 'CASH SPEND'], ['spent £5 on coffee too', 500, 'COFFEE'],
  ] as [string, number, string][])('"%s" never takes a filler as the label', async (text, amount, label) => {
    const { logged, labels } = await said(text);
    expect(logged).toEqual([amount]);
    expect(labels).toEqual([label]);
  });
  it('"£3 on a lottery ticket" is Entertainment, never Transport', async () => {
    const { r } = await said('£3 on a lottery ticket');
    expect(added(r.was, r.now)[0]?.category).toBe('Entertainment');
  });
});
