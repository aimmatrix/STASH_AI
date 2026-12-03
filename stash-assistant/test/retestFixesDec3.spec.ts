// Live retest by Sol, 3 Dec 2026 (the owner's own two banks: Chase through Lunch Flow, Monzo through Fena): the five answers that
// failed, and the owner's "have it be smart enough to understand mistakes": slips of the keyboard, text-speak, a misspelt person or
// shop, and "no i mean on chase". Each is answered by code here: the model is never asked (classify and reply stay at 0).
import { describe, expect, it } from 'vitest';
import { fixSlips, nearWord, ownWords } from '../src/brain/slips';
import { REAL_WORDS } from '../src/fixtures/realWords';
import { mapLunchFlowTxn } from '../src/bank/lunchflow';
import { mapFenaTxn } from '../src/bank/fena';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { londonAt } from '../src/clock';
import { chat } from './support/chat';
import type { Txn } from '../src/types';

const FLAGS = ['ACCOUNT_MASK_ENABLED','BALANCE_ENABLED','BANK_REQUIRED','BASKETS_ENABLED','CATEGORY_PLAN_ENABLED','CONVO_MEMORY_ENABLED','CONVO_TOPIC_ENABLED','CORE_THREE_ENABLED','DATA_VIEW_ENABLED','GROUP_REQUEST_ENABLED','HOME_COUNTRY_ENABLED','LARGE_PAYMENT_ENABLED','MEDIA_ENABLED','MULTI_BANK_ENABLED','OPEN_CHAT_ENABLED','OWE_ENABLED','PAY_WITH_STASH_ENABLED','REQUESTS_ENABLED','RUNWAY_ENABLED','SEARCH_ENABLED','SEND_LATER_ENABLED','SEND_MONEY_ENABLED','SEND_QUICK_ENABLED','SPLIT_ENABLED','STOP_BANK_ENABLED'];
const CH = { id: '53594', card: false, name: 'Ammad' };
const MZ = { id: 'mz1', card: false, name: 'Muhammad Tukur Musa Usman' };
let n = 0;
const lf = (date: string, amount: number, merchant: string, description: string): Txn => ({ ...mapLunchFlowTxn({ id: `t${++n}`, amount, date, merchant, description }, CH, []), bankId: 'b1' });
const fn = (date: string, amount: number, cd: 'Credit' | 'Debit', description: string, merchantName?: string, status = 'Booked'): Txn => ({ ...mapFenaTxn({ externalId: `f${++n}`, bookingDateTime: `${date}T12:00:00Z`, amount: String(amount), creditDebit: cd, status, description, merchantName } as never, MZ, (process.env.PROBE_OWN ?? '').split(',').filter(Boolean)), bankId: 'b2' });

async function owner(llm = new FakeLlm({ classify: null, reply: null, structured: null })) {
  const w = await chat({ switches: FLAGS, llm });
  const st = w.s();
  st.txns = [
    lf('2026-12-01', -13.15, 'Tesco', 'Tesco'), lf('2026-12-01', -6.10, 'Tesco', 'Tesco'),
    lf('2026-11-30', -10, 'PB108803168052418', 'To AMERICAN EXP 3773'),
    lf('2026-11-29', -30.03, 'Costco', 'Costco'),
    lf('2026-11-28', -50, 'Chase', 'To Junaid Dikko'), lf('2026-11-28', -50, 'Chase', 'To Abubakar Ibrahim'),
    lf('2026-11-27', 400, 'Part P Money', 'From Abba Usman'),
    lf('2026-11-18', 100, 'PART P MONEY', 'From A Usman'),
    lf('2026-11-01', -527, 'Costco', 'COSTCO'), lf('2026-11-02', -13, 'Tesco', 'Tesco'),
    lf('2026-10-01', -74, 'Chase', 'To Muhammad Usman'),
    fn('2026-11-29', 3.80, 'Debit', 'Transport for London'),
    fn('2026-11-27', 2.99, 'Debit', 'Klarna', 'Klarna'),
    fn('2026-11-27', 0.10, 'Credit', 'Transport for London'),
    // (Read at the door with no own names, so a person. On the live account that name is the holder's own, and a sync makes it a move
    // between their accounts: test/ownNameMoves.spec.ts.)
    fn('2026-11-26', 3.21, 'Debit', 'Muhammad Usman'),
    fn('2026-11-26', 3, 'Debit', 'Klarna', 'Klarna', 'Pending'),
  ];
  st.bank = { id: 'b1', provider: 'lunchflow', institution: 'Chase Bank', accounts: [{ id: '53594', name: 'Ammad', type: 'TRANSACTION', balance: 4452, currency: 'GBP' }], ownNames: ['Ammad'], status: 'ok', balanceAt: '2026-12-03T00:38:00Z', lastSyncAt: '2026-12-03T00:38:00Z', lastSyncDay: '2026-12-03' } as never;
  st.moreBanks = [{ id: 'b2', provider: 'fena', institution: 'Monzo', accounts: [{ id: 'mz1', name: 'Muhammad Tukur Musa Usman', type: 'TRANSACTION', balance: -669, currency: 'GBP' }], ownNames: ['Muhammad Tukur Musa Usman'], status: 'ok', balanceAt: '2026-12-03T00:38:00Z', lastSyncAt: '2026-12-03T00:38:00Z', lastSyncDay: '2026-12-03' }] as never;
  st.profile.name = 'Ammad';
  w.clock.set(londonAt('2026-12-03', '00:38').toISOString());
  refresh(st, w.clock.now());
  w.store.put(st);
  return w;
}


/** One chat with the owner-shaped account: each text's reply, and that no model was asked at all. */
async function says(...texts: string[]): Promise<string[]> {
  const w = await owner();
  const out: string[] = [];
  for (const t of texts) out.push((await w.say(t)).join('\n'));
  expect((w.llm as FakeLlm).classifyCalls.length + (w.llm as FakeLlm).replyCalls.length, texts.join(' / ')).toBe(0);
  return out;
}

describe('the five answers that failed live', () => {
  it('1. money in from one person, by name', async () => {
    expect((await says('has Abba Usman sent me anything'))[0]).toBe('Yes: Abba Usman sent you £400 on Fri 27 Nov (Chase Bank).');
    expect((await says('did abba send me money'))[0]).toMatch(/^Abba Usman last sent you £400 on Fri 27 Nov \(Chase Bank\)/);
  });
  it('2. money sent to one person counts the linked bank\'s own records (a bare name from Fena)', async () => {
    expect((await says('How much did I send Muhammad Usman on Monzo in November'))[0]).toBe('You sent Muhammad Usman £3.21 in November on Monzo: one payment, on Thu 26 Nov.');
    expect((await says('show my transactions on monzo'))[0]).toMatch(/£3\.21 to Muhammad Usman/);
  });
  it('3. a range of dates is that range: a total, a kind, a list', async () => {
    expect((await says('what did i spend from 1 to 3 november'))[0]).toMatch(/^\*£540 spent from 1 Nov to 3 Nov\.\*/);
    expect((await says('how much did i spend on food from 1 to 3 november'))[0]).toMatch(/^£540 on food from 1 Nov to 3 Nov\./);
    expect((await says('what did i spend between nov 26 and nov 30'))[0]).toMatch(/^\*£153\.03 spent from 26 Nov to 30 Nov\.\*/);
    const list = (await says('show my food transactions from 1 to 3 november'))[0];
    expect(list).toMatch(/^£540 spent on food from 1 Nov to 3 Nov:/);
    expect(list).toMatch(/£527 Costco \(Chase Bank\)/);
    expect(list).not.toMatch(/Dec/);
  });
  it('4. a total under £100 keeps its pence', async () => {
    expect((await says('how much did i spend this month'))[0]).toMatch(/^\*£19\.25 spent this month so far\.\* The most went on food \(£19\.25\)\./);
    expect((await says('where did my money go this month'))[0]).toMatch(/• Food £19\.25\n+£19\.25 in all\./);
    expect((await says('how much did i spend at tesco'))[0]).toBe('*£19.25 at Tesco this month so far.*');
    expect((await says('whats my spending on groceries this month'))[0]).toMatch(/^£19\.25 on groceries this month so far\./);
  });
  it('5. "Transport for London" is said in full', async () => {
    const out = (await says('show my transactions on monzo'))[0];
    expect(out).toMatch(/£3\.80 Transport for London$/m);
    expect(out).not.toMatch(/Transport For\b(?! London)/i);
  });
});

describe('understanding mistakes', () => {
  it('a slipped money word in a question is read as the word', async () => {
    expect((await says('wats my balence'))[0]).toMatch(/£37\.83 in total/);
    expect((await says('show my trasnactions'))[0]).toMatch(/^Your latest 10 payments:/);
    expect((await says('how much did i spnd in novmber'))[0]).toMatch(/spent in November\.\*/);
    expect((await says('whats my spening on grocries this mnth'))[0]).toMatch(/^£19\.25 on groceries this month so far\./);
    expect((await says('hw much is in my monzo acount'))[0]).toMatch(/^Your Monzo Current account has -£6\.69/);
    expect((await says('can i aford a 20 quid tshirt'))[0]).toMatch(/£20 tshirt/);
    expect((await says('can i aford a 20 quid tshirt'))[0]).not.toMatch(/I can't answer that exactly/);
  });
  it('a misspelt person or shop is the one in their records; never a guess between two', async () => {
    expect((await says('how much have i sent juniad'))[0]).toMatch(/^You sent Junaid Dikko £50/);
    expect((await says('when did i last pay abubakr'))[0]).toBe('Your last payment to Abubakar Ibrahim was £50 on Sat 28 Nov (Chase Bank).');
    expect((await says('how much hav i recieved from abba'))[0]).toMatch(/Abba Usman/);
    expect((await says('how much did i spend at tesko'))[0]).toBe('*£19.25 at Tesco this month so far.*');
    expect((await says('what did i spend at cosco last month'))[0]).toMatch(/^\*£557\.03 at Costco last month \(November\)\.\*/);
    expect(nearWord('tesko', ['tesco', 'costco'])).toBe('tesco');
    expect(nearWord('tesla', ['tesco', 'costco'])).toBeNull(); // two slips in five letters: not that shop
    expect(nearWord('lidle', ['lidl', 'aldi'])).toBe('lidl');
    expect(nearWord('boots', ['boost', 'bouts'])).toBeNull(); // as near to two: no guess
  });
  it('"no i mean on chase": the question before, asked again for that bank', async () => {
    const out = await says('what did i spend last month', 'no i mean on chase', 'i meant monzo');
    expect(out[1]).toMatch(/^£680\.03 spent on Chase Bank last month/);
    expect(out[2]).toMatch(/^£13 spent on Monzo last month/);
    const person = await says('how much have i sent junaid', 'and on monzo?');
    expect(person[1]).toMatch(/^I can't see any payments with Junaid Dikko on Monzo\./);
    // (After balances, "and chase?" is still that bank's balance.)
    expect((await says('whats my balance', 'and chase?'))[1]).toMatch(/^Your Chase Bank Current account has £44\.52/);
  });
  it('a correction never repeats an action: a send or a spend before it is not run again', async () => {
    const w = await owner();
    await w.say('i spent 12 on lunch');
    const logged = w.s().txns.length;
    const out = (await w.say('i meant monzo')).join('\n');
    expect(w.s().txns.length).toBe(logged);
    expect(out).not.toMatch(/Got it, £12/);
    const v = await owner();
    await v.say('send 5 to junaid');
    expect((await v.say('no i mean on chase')).join('\n')).not.toMatch(/send|Reply YES/i);
  });
  it('second live retest: one payment needs no "since"; "in the same time" is the same time; "any cash from"; totals over £100 keep their pence', async () => {
    expect((await says('how much have i sent junaid'))[0]).toBe('You sent Junaid Dikko £50: one payment, on Sat 28 Nov (Chase Bank).');
    expect((await says('any cash from ABBa last mnth?'))[0]).toBe('Yes: Abba Usman sent you £400 on Fri 27 Nov (Chase Bank).');
    expect((await says('what did i spend last month'))[0]).toMatch(/^\*£693\.03 spent last month \(November\)\.\*/);
    expect((await says('how much on food last month'))[0]).toMatch(/^£570\.03 on food last month \(November\)\./);
    expect((await says('where did my money go last month'))[0]).toMatch(/• Food £570\.03\n• Other things £113\.21\n• Bills £5\.99\n• Transport £3\.80\n+£693\.03 in all\./);
    // (A bare name from Fena, "Muhammad Usman" on Monzo, is counted in what was sent to people.)
    expect((await says('show my transactions last month'))[0]).toMatch(/^£693\.03 spent last month \(£3 of it still pending; £103\.21 of it sent to people\)/);
  });
  it('who sent money: the people, each with their total', async () => {
    expect((await says('has anyone sent me money'))[0]).toBe('2 people sent you £500 in the last 30 days:\nAbba Usman: £400, Fri 27 Nov\nA Usman: £100, Wed 18 Nov');
    expect((await says('who paid me last month'))[0]).toMatch(/^2 people sent you £500 last month:/);
    expect((await says('who sent me money this month'))[0]).toBe('Nobody sent you money this month, from what your bank shows.');
    expect((await says('did anyone send me money on monzo'))[0]).toBe('Nobody sent you money on Monzo in the last 30 days, from what your bank shows.');
  });
});

describe('fixSlips: what it never touches', () => {
  it('fixes a slip, text-speak and a long word with two slips', () => {
    expect(fixSlips('can i aford a jacket')).toBe('can i afford a jacket');
    expect(fixSlips('show my trasnactions')).toBe('show my transactions');
    expect(fixSlips('wat did i spnd this mnth')).toBe('what did i spend this month');
    expect(fixSlips('my subscritpions')).toBe('my subscriptions');
    expect(fixSlips('can i aford a 20 quid tshirt')).toBe('can i afford a 20 quid tshirt');
  });
  it('leaves an action exactly as typed, and a figure that asks nothing', () => {
    for (const t of ['send 5 to mony', 'pay balanc 10', 'remove my acount', 'please send totl 5', '12.50 monzy', 'spent 20 at trasnport cafe', 'lunch 8 groceris']) expect(fixSlips(t), t).toBe(t);
  });
  it('leaves a real word, a short word and their own words', () => {
    for (const t of ['honey', 'i love my mouth', 'spend spent month', 'totals', 'incoming', 'a weak week', 'the bills are paid']) expect(fixSlips(t), t).toBe(t);
    expect(fixSlips('how much at monzy', new Set(['monzy']))).toBe('how much at monzy');
    expect(fixSlips('how much at monzy')).toBe('how much at money');
    expect(ownWords([{ description: 'MONZY CAFE 123', nested: { name: 'Totel Fuel' } }, ['Balanc Ltd']])).toEqual(new Set(['monzy', 'totel', 'balanc']));
  });
  it('every word the fixer leaves alone as real is lower case and long enough to matter', () => {
    expect(REAL_WORDS.size).toBeGreaterThan(300);
    for (const w of REAL_WORDS) expect(w, w).toMatch(/^[a-z]{5,}$/);
  });
});
