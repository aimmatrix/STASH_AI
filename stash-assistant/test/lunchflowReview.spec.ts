// Lunch Flow review, 2 Dec 2026: the owner's Chase (via Lunch Flow) read on a local rig. What it found, held here:
//   - "To Junaid Dikko" was keyed "TO JUNAID DIKKO" (two keys for one person, three-word names not people), a card bill paid by transfer
//     ("To AMERICAN EXP 3773") read as a person;
//   - payments to people were "Bank transfer" with no name, and "when did I last pay Junaid" was answered "I cannot see a payment";
//   - "how much did I send to people last month" was answered about today; the latest list's hint asked for the 20 it had just shown;
//   - "did I pay Costco" on the 2nd opened with "I can't see a payment this month"; two-word shops were masked as people for a model.
// A person's name is shown to the person only: the privacy tests at the end hold that no name reaches a model.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapLunchFlowTxn } from '../src/bank/lunchflow';
import { isPersonToPerson, looksLikePerson, merchantName, normaliseKey } from '../src/engine/normalise';
import { paidReply, personOf, personPaymentsReply, spendListReply, transferReply } from '../src/brain/openChat';
import { freshnessReply } from '../src/brain/balanceTurn';
import { namesToRedact } from '../src/brain/context';
import { buildClassifySystemPrompt, buildReplySystemPrompt, classifyContextForPrompt, contextForPrompt, maskForModel, replyUserText, userTextForModel } from '../src/brain/prompt';
import { FakeLlm } from '../src/brain/llm';
import { chat } from './support/chat';
import type { Txn, UserState } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const ACCOUNT = { id: '53594', card: false, name: 'Ammad' };
let n = 0;
/** One Lunch Flow row as Chase UK (GoCardless) sends it, mapped as the provider maps it. */
const lf = (date: string, amount: number, merchant: string, description: string): Txn => mapLunchFlowTxn({ id: `t${++n}`, amount, date, merchant, description }, ACCOUNT, []);

const TODAY = '2026-12-02';
const txns: Txn[] = [
  lf('2026-12-01', -13.15, 'Tesco', 'Tesco'),
  lf('2026-11-30', -10, 'PB108803168052418', 'To AMERICAN EXP 3773'),
  lf('2026-11-29', -30.03, 'Costco', 'Costco'),
  lf('2026-11-29', -9.99, 'HBO Max', 'HBO Max'),
  lf('2026-11-28', -50, 'Chase', 'To Junaid Dikko'),
  lf('2026-11-28', -50, 'Chase', 'To Abubakar Ibrahim'),
  lf('2026-11-27', 400, 'Part P Money', 'From Abba Usman'),
  lf('2026-11-21', 50, 'Thanks', 'From Junaid Dikko'),
  lf('2026-11-18', 100, 'PART P MONEY', 'From A Usman'),
  lf('2026-11-05', -25, 'Chase', 'To Asma Yahaya Sani'),
  lf('2026-10-14', -20, 'Chase', 'To Junaid Dikko'),
  lf('2026-09-02', -30, 'Chase', 'To Junaid Dikko'),
  lf('2026-11-12', -8.99, 'Amazon Prime', 'Amazon Prime'),
];
const state = { txns, goals: [], outbox: [], owes: [], profile: { userId: 'u', phone: '+447700900123', name: 'Ammad', country: 'GB', currency: 'GBP' },
  bank: { id: 'b1', institution: 'Chase Bank', accounts: [{ id: '53594', name: 'Ammad', type: 'TRANSACTION', balance: 4452, currency: 'GBP' }], status: 'ok', balanceAt: '2026-12-02T23:14:00Z' } } as unknown as UserState;
const snap = { today: TODAY, plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [], incomes: [] } } as never;

describe('a transfer as Chase writes it: "To <name>" with the same name as the counterparty', () => {
  it('is keyed by the name alone, the same key for money out and money in', () => {
    const out = txns.find((t) => t.description === 'To Junaid Dikko')!;
    const inn = txns.find((t) => t.description === 'From Junaid Dikko')!;
    expect(merchantName(out)).toBe('JUNAID DIKKO');
    expect(normaliseKey(out)).toBe(normaliseKey(inn));
    // A wording that is not "To/From <the counterparty>" is left as the bank wrote it.
    expect(merchantName({ description: 'TO SELF', counterparty: 'Monzo' })).toBe('TO SELF');
    expect(merchantName({ description: 'Tesco', counterparty: 'Tesco' })).toBe('TESCO');
  });

  it('a three-word name is a person (it was "TO ASMA YAHAYA SANI", four words, so not one)', () => {
    expect(isPersonToPerson(txns.find((t) => t.description === 'To Asma Yahaya Sani')!)).toBe(true);
  });

  it('a card bill paid by bank transfer is not a person', () => {
    const amex = txns.find((t) => t.description === 'To AMERICAN EXP 3773')!;
    expect(isPersonToPerson(amex)).toBe(false);
    expect(looksLikePerson(amex)).toBe(false);
    expect(personOf(amex)).toBeNull();
    for (const name of ['CAPITAL ONE', 'AMERICAN EXPRESS', 'BARCLAYCARD']) expect(looksLikePerson({ description: name }), name).toBe(false);
    for (const name of ['JUNAID DIKKO', 'A USMAN', 'AMERICA FERRERA']) expect(looksLikePerson({ description: name }), name).toBe(true);
  });
});

describe('payments to people are named in the lists the person reads', () => {
  it('"show my latest transactions": "to Junaid Dikko", money in from a person by name, the card bill by its own name', () => {
    const out = spendListReply('show my latest transactions', state, snap)!;
    expect(out).toContain('£50 to Junaid Dikko');
    expect(out).toContain('£50 to Abubakar Ibrahim');
    expect(out).toContain('+£400 in: Abba Usman');
    expect(out).toContain('£10 American Exp');
    expect(out).not.toMatch(/Bank transfer|someone/);
    expect(out).toMatch(/Ask for "last 20 transactions" to see more\.$/);
  });

  it('the hint after a list never asks for what was just shown', () => {
    const many = Array.from({ length: 40 }, (_, i) => lf(`2026-11-${String(1 + (i % 28)).padStart(2, '0')}`, -(i + 1), 'Tesco', 'Tesco'));
    const s2 = { ...state, txns: many } as UserState;
    const snap2 = { today: TODAY, plan: { weekStart: '2026-11-30' }, analysis: { txns: many, obligations: [], incomes: [] } } as never;
    expect(spendListReply('last 20 transactions', s2, snap2)).toMatch(/Ask for "last 30 transactions" to see more\.$/);
    expect(spendListReply('last 30 transactions', s2, snap2)).toMatch(/For older ones, ask for a time, like "my transactions last month"\.$/);
    expect(spendListReply('last 30 transactions', s2, snap2)).not.toContain('last 20 transactions');
  });

  it('"my transactions last week" names who the money went to', () => {
    const out = spendListReply('my transactions last week', state, snap)!;
    expect(out).toMatch(/^£50 to Junaid Dikko$/m);
    expect(out).toContain('£100 of it sent to people');
  });

  it('PEOPLE_NAMES_OFF=1: every list says "Bank transfer" again, and one person by name is not answered here', () => {
    vi.stubEnv('PEOPLE_NAMES_OFF', '1');
    const out = spendListReply('show my latest transactions', state, snap)!;
    expect(out).toContain('£50 Bank transfer');
    expect(out).not.toMatch(/Junaid|Dikko|Abubakar|Usman/);
    expect(personPaymentsReply('did I pay Junaid', state, snap)).toBeNull();
    expect(transferReply('who did I pay last week', state, snap)).toMatch(/^You sent £100 to other people last week \(2 payments: £50, £50\)\./);
  });
});

describe('questions about one person by name are answered by code', () => {
  const ask = (q: string) => personPaymentsReply(q, state, snap);

  it('"when did I last pay Junaid": the last one (it was "I cannot see a payment to Junaid in your records")', () => {
    expect(ask('when did I last pay Junaid')).toBe('Your last payment to Junaid Dikko was £50 on Sat 28 Nov.');
    expect(ask('When was my last payment to junaid dikko?')).toBe('Your last payment to Junaid Dikko was £50 on Sat 28 Nov.');
  });

  it('"did I pay Junaid": the last one first when nothing went this month; a named time is answered for that time', () => {
    expect(ask('did I pay Junaid Dikko')).toBe('Your last payment to Junaid Dikko was £50 on Sat 28 Nov. Nothing to them yet this month.');
    expect(ask('did I pay junaid last month')).toBe('Yes: you sent Junaid Dikko £50 on Sat 28 Nov.');
    expect(ask('have I sent Junaid money this week')).toBe("I can't see a payment to Junaid Dikko this week. The last one was £50 on Sat 28 Nov.");
  });

  it('"how much have I sent Junaid": the total, how many, the last one, and what came back', () => {
    expect(ask('how much have I sent Junaid this year')).toBe('You sent Junaid Dikko £100 this year, in 3 payments. The last was £50 on Sat 28 Nov. They sent you £50 in the same time.');
    expect(ask('how much did I send junaid last month')).toBe('You sent Junaid Dikko £50 last month: one payment, on Sat 28 Nov. They sent you £50 in the same time.');
    expect(ask('how much have I sent Junaid')).toMatch(/^You sent Junaid Dikko £100 since Wed 2 Sep, in 3 payments\./);
  });

  it('money in from a person: "did Abba pay me", "how much has Junaid sent me", "when did Junaid last pay me"', () => {
    expect(ask('did abba usman pay me last month')).toBe('Yes: Abba Usman sent you £400 on Fri 27 Nov.');
    expect(ask('how much has Junaid sent me this year')).toBe('Junaid Dikko sent you £50 this year: one payment, on Sat 21 Nov. You sent them £100 in the same time.');
    expect(ask('when did Junaid last pay me')).toBe('Junaid Dikko last sent you £50 on Sat 21 Nov.');
  });

  it('a name that fits several people gives each one, so the person can ask again by full name', () => {
    const out = ask('how much has Usman sent me this year')!;
    expect(out).toMatch(/^More than one person fits that name\. What each sent you this year:/);
    expect(out).toContain('• Abba Usman: £400, last on Fri 27 Nov');
    expect(out).toContain('• A Usman: £100, last on Wed 18 Nov');
  });

  it('a name part is matched from the start of a word; nobody, a shop and the everyone-questions are left to other answers', () => {
    expect(ask('did I pay jun last month')).toMatch(/^Yes: you sent Junaid Dikko/);
    expect(ask('did I pay naid last month')).toBeNull();
    expect(ask('did I pay Costco')).toBeNull();
    expect(ask('did I pay Priya')).toBeNull();
    expect(ask('did I send money to anyone today')).toBeNull();
    expect(ask('did I pay my rent')).toBeNull();
    expect(ask('how much did I send to people last month')).toBeNull();
  });

  it('the name is in the records only the other way round', () => {
    expect(ask('did I pay Abba Usman')).toBe("I can't see a payment from you to Abba Usman. They last sent you £400 on Fri 27 Nov.");
  });
});

describe('payments to people in a month or a year', () => {
  it('"how much did I send to people last month" is about last month (it was answered about today)', () => {
    const out = transferReply('how much did I send to people last month', state, snap)!;
    expect(out).toMatch(/^You sent £125 to other people last month \(3 payments\):/);
    expect(out).toContain('• £50 to Junaid Dikko, Sat 28 Nov');
    expect(out).toContain('• £25 to Asma Yahaya Sani, Thu 5 Nov');
    expect(out).not.toContain('American');
    expect(out).toMatch(/Moves to your own accounts aren't counted here\.$/);
  });

  it('more than six payments: one line a person with their total', () => {
    const out = transferReply('how much did I send to people this year', { ...state, txns: [...txns, lf('2026-08-01', -5, 'Chase', 'To Junaid Dikko'), lf('2026-07-01', -5, 'Chase', 'To Junaid Dikko')] } as UserState,
      { today: TODAY, plan: { weekStart: '2026-11-30' }, analysis: { txns: [...txns, lf('2026-08-01', -5, 'Chase', 'To Junaid Dikko'), lf('2026-07-01', -5, 'Chase', 'To Junaid Dikko')], obligations: [], incomes: [] } } as never)!;
    expect(out).toMatch(/^You sent £185 to other people this year \(7 payments\):/);
    expect(out).toContain('• Junaid Dikko: £110 (5 payments)');
    expect(out).toContain('• Abubakar Ibrahim: £50');
  });

  it('"did I send money to anyone today" with nothing today still says so', () => {
    expect(transferReply('did I send money to anyone today', state, snap)).toBe("You didn't send money to anyone today.");
  });
});

describe('"did I pay Costco" with no time named', () => {
  it('says the last one first when nothing went this month', () => {
    expect(paidReply('did I pay Costco', state, snap)).toBe('Your last payment to Costco was £30.03 on Sun 29 Nov. Nothing to them yet this month.');
    expect(paidReply('did I pay Costco this month', state, snap)).toBe("I can't see a payment to Costco this month. The last one was £30.03 to Costco on Sun 29 Nov.");
    expect(paidReply('did I pay Tesco', state, snap)).toBe('Yes: £13.15 to Tesco on Tue 1 Dec.');
  });
});

describe('"is my balance up to date?" asked on its own', () => {
  it('says when the bank was last read and the day of the newest payment', () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const out = freshnessReply(state, 'Is my balance up to date?', { now: new Date('2026-12-02T23:30:00Z') })!;
    expect(out).toMatch(/^I last read Chase Bank at /);
    expect(out).toContain('The newest payment I can see is from Tue 1 Dec; banks can take a day to show new ones.');
    expect(freshnessReply(state, 'how up to date are my transactions', { now: new Date('2026-12-02T23:30:00Z') })).not.toBeNull();
    expect(freshnessReply(state, 'is it up to me?', { now: new Date('2026-12-02T23:30:00Z') })).toBeNull();
    expect(freshnessReply(state, "what's my balance", { now: new Date('2026-12-02T23:30:00Z') })).toBeNull();
  });
});

describe('privacy: a person named to the person never reaches a model', () => {
  const NAMES = /junaid|dikko|abubakar|ibrahim|abba|usman|asma|yahaya|sani/i;

  it('every reply that names a person is clean once masked as a model is sent it (namesToRedact)', () => {
    const replies = [
      spendListReply('show my latest transactions', state, snap)!,
      spendListReply('my transactions last week', state, snap)!,
      spendListReply('last 30 transactions', state, snap)!,
      transferReply('how much did I send to people this year', state, snap)!,
      personPaymentsReply('how much have I sent Junaid this year', state, snap)!,
      personPaymentsReply('how much has Usman sent me this year', state, snap)!,
      personPaymentsReply('did I pay Asma Yahaya Sani last month', state, snap)!,
    ];
    for (const r of replies) {
      expect(r, r).toMatch(NAMES);
      expect(maskForModel(r, namesToRedact(state)), r).not.toMatch(NAMES);
    }
    // Every name personOf gives is one the mask holds, whole.
    const masked = new Set(namesToRedact(state).map(([name]) => name));
    for (const t of txns) { const who = personOf(t); if (who) expect(masked.has(who.toUpperCase()), who).toBe(true); }
  });

  it('a shop the library knows, paid by a card the provider could not prove, is not masked as a person', () => {
    const masked = namesToRedact(state).map(([name]) => name);
    expect(masked).not.toContain('AMAZON PRIME');
    expect(masked).not.toContain('HBO MAX');
    expect(masked).toContain('JUNAID DIKKO');
    // A shop the library does not know that reads like a name is still masked (the safe direction).
    const unknown = { ...state, txns: [lf('2026-11-29', -9.96, 'Mirpa Centre', 'Mirpa Centre')] } as UserState;
    expect(namesToRedact(unknown).map(([name]) => name)).toContain('MIRPA CENTRE');
  });

  it('through the real path: after a list that names a person, nothing a model is sent holds the name', async () => {
    const llm = new FakeLlm({ classify: null, reply: null, structured: null });
    const w = await chat({ switches: ['OPEN_CHAT_ENABLED', 'BALANCE_ENABLED', 'CORE_THREE_ENABLED', 'CONVO_MEMORY_ENABLED'], llm });
    const st = w.s();
    st.txns.push({ id: 'p1', date: '2026-11-10', amount: -2500, description: 'To Jamie Okafor', counterparty: 'Jamie Okafor', type: 'faster_payment', account: st.bank?.accounts[0]?.id ?? 'a' } as Txn);
    w.store.put(st);
    const list = (await w.say('what did I spend today')).join('\n');
    expect(list).toContain('£25 to Jamie Okafor');
    expect((await w.say('did I pay Jamie')).join('\n')).toMatch(/^Yes: you sent Jamie Okafor £25 on Tue 10 Nov\.$/);
    // Turns that go to a model, with the named list and answer in the chat behind them.
    await w.say('hmm what do you make of all that then');
    await w.say('tell me something interesting about how I use my money');
    const sent: string[] = [];
    for (const c of llm.classifyCalls) sent.push(buildClassifySystemPrompt(c.ctx), JSON.stringify(classifyContextForPrompt(c.ctx)), userTextForModel(c.text, c.ctx));
    for (const c of llm.replyCalls) sent.push(buildReplySystemPrompt(c.ctx), JSON.stringify(contextForPrompt(c.ctx)), replyUserText(c.text, c.ctx));
    for (const c of llm.structuredCalls ?? []) sent.push(c.system, c.user);
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBeGreaterThan(0);
    // (The one place a name may stand: the person's own typed words, "did I pay Jamie", as before this change. Never Stash's replies.)
    for (const text of sent) expect(text.replace(/"from":"user","text":"did I pay Jamie"/g, ''), text.slice(0, 200)).not.toMatch(/jamie|okafor/i);
    // The chat a model is given does hold those replies, with the person masked: the test is reading the right thing.
    expect(sent.join('\n')).toMatch(/£25 to someone|you sent someone £25/i);
  });
});
