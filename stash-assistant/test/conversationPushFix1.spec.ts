// Conversation push, review fix 1 (17 Nov 2026). An independent reviewer reproduced 14 findings on the code answers (brain/askAnswers.ts)
// and the router step that sends them (router.ts 4-ask). Each test here failed before its fix. The governing rule: a code-written answer
// has figures no guard checks, so it is held to the standard of the existing fixed replies: the engine's figures (net of refunds, own
// moves and card payments left out), the same private-mode locks, its period and its "as of" said, and only the question asked.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { spendingBetween } from '../src/brain/openChat';
import { codeAnswer, kindPeriodReply } from '../src/brain/askAnswers';
import { periodOf } from '../src/brain/askRead';
import { formatSpent } from '../src/money';
import type { IntentResult, IsoDay, Txn } from '../src/types';
import * as askCopy from '../src/copy/ask';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];

async function person(o: { llm?: FakeLlm | null; env?: Record<string, string>; keepQuestions?: boolean; private?: boolean } = {}) {
  const w = await chat({ switches: SWITCHES, llm: o.llm ?? null, ...(o.env ? { env: o.env } : {}), ...(o.keepQuestions ? { keepQuestions: true } : {}) });
  w.deps.baseUrl = 'https://stash.test';
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  if (o.private) st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() };
  refresh(st, w.clock.now());
  w.store.put(st);
  const step = () => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  const ask = async (text: string) => { step(); return (await w.say(text)).join('\n//\n'); };
  const snap = () => refresh(w.s(), w.clock.now());
  const edit = (f: (st: ReturnType<typeof w.s>) => void) => { const s = w.s(); f(s); refresh(s, w.clock.now()); w.store.put(s); };
  return { ...w, ask, snap, edit };
}

const PRIVATE = { PASSKEY_ENABLED: '1' };
const LOCKED = /^That's private/;
const read = (answer: 'command' | 'facts', say?: string): IntentResult => ({
  intent: { type: 'unknown' }, confidence: 0.9, source: 'llm', ...(answer === 'command' ? { command: say } : { facts: true as const }),
});

describe('1. private mode: no code answer shows a locked topic', () => {
  it('"how much have i even got" in private mode: what is left to spend in chat, the accounts behind the link', async () => {
    const w = await person({ env: PRIVATE, private: true });
    const out = await w.ask('how much have i even got');
    expect(out).toMatch(/To spend: £[\d,.]+ left for today/);
    expect(out).not.toMatch(/£454\.34|£18\.00|£90\.00|Chase|Plaid|Your accounts/);
    expect(out.split('\n//\n').at(-1)).toMatch(LOCKED);
  });

  it('the model\'s catalogue sentence "how much money have I got" reaches the same lock', async () => {
    const llm = new FakeLlm({ classify: read('command', 'how much money have I got'), reply: null });
    const w = await person({ llm, env: PRIVATE, private: true });
    const out = await w.ask('so how much do i actually have across everything, roughly?');
    expect(out).not.toMatch(/£454\.34|£18\.00|£90\.00|Your accounts/);
  });

  it('"which account has the most" in private mode is one locked line', async () => {
    const w = await person({ env: PRIVATE, private: true });
    expect(await w.ask('which account has the most')).toMatch(LOCKED);
  });

  it('"any bills before payday" names the pay day (income): locked in private mode, as the money-in breakdown is', async () => {
    const w = await person({ env: PRIVATE, private: true });
    const out = await w.ask("what's due before payday?");
    expect(out).toMatch(LOCKED);
    expect(out).not.toMatch(/30 Nov/);
  });
});

describe('2. money in vs spending: locked in private mode, and only for that question', () => {
  it('"am i spending more than i earn" in private mode never shows money in', async () => {
    const w = await person({ env: PRIVATE, private: true });
    const out = await w.ask('am i spending more than i earn');
    expect(out).not.toMatch(/ in, £/);
    expect(out).toMatch(LOCKED);
  });

  it('"i broke my phone" and "skint again lol" are not questions about money in vs out', async () => {
    const w = await person();
    for (const t of ['i broke my phone', 'skint again lol', 'broke af', 'feeling skint']) {
      expect(await w.ask(t), t).not.toMatch(/Money in and spending/);
    }
    expect(await w.ask('am i spending more than i earn?')).toMatch(/Money in and spending/);
  });
});

describe('3. "which account has the most": own currency only, cards and overdrawn apart, with the "as of"', () => {
  it('a USD account is never ranked as pounds; the reply carries when the bank last gave the figures', async () => {
    const w = await person();
    w.edit((st) => {
      st.moreBanks![0].accounts.push({ id: 'acc_usd', type: 'TRANSACTION', name: 'Dollar account', balance: 100000, currency: 'USD' });
      st.bank!.balanceAt = new Date(w.clock.now().getTime() - 6 * 86_400_000).toISOString();
    });
    const out = await w.ask('which account has the most');
    expect(out).not.toMatch(/£1,000/);
    expect(out).toMatch(/^\*Chase Current account has the most: £454\.34/);
    expect(out).toMatch(/USD 1000\.00/);
    expect(out).toMatch(/as of /);
  });

  it('an overdrawn account is said apart, never "the least" as a balance', async () => {
    const w = await person();
    w.edit((st) => { st.moreBanks![0].accounts[0].balance = -2500; });
    const out = await w.ask('which account has the least');
    expect(out).not.toMatch(/has the least: -?£25/);
    expect(out).toMatch(/overdrawn by £25\.00/);
  });
});

describe('4. never "Nothing" for a period Stash cannot see', () => {
  it('history from 1 Sep: food in March says what it holds; a part-covered period says what it covers', async () => {
    const w = await person();
    w.edit((st) => { st.txns = st.txns.filter((t) => t.date >= '2026-09-01'); });
    const march = await w.ask('how much did i spend on food in march?');
    expect(march).not.toMatch(/Nothing on food|£0/);
    expect(march).toMatch(/only have your payments from (?:Tue )?1 Sep/);
    w.edit((st) => { st.txns = st.txns.filter((t) => t.date >= '2026-09-12'); });
    const sep = await w.ask('how much did i spend on food in september?');
    expect(sep).toMatch(/from 12 Sep/);
  });
});

describe('5. the code answers count spending as the engine does', () => {
  const extra = (today: IsoDay): Txn[] => [
    { id: 'plaid_zara', date: today, amount: -8000, description: 'ZARA LONDON', type: 'card', account: 'acc_plaid_chk' },
    { id: 'plaid_zara_r', date: today, amount: 8000, description: 'ZARA LONDON REFUND', type: 'refund', account: 'acc_plaid_chk' },
    { id: 'plaid_own', date: today, amount: -10000, description: 'TO SAVER', type: 'transfer_own', account: 'acc_plaid_chk' },
    { id: 'plaid_cardbuy', date: today, amount: -1200, description: 'AMAZON', type: 'card', account: 'acc_plaid_cc', onCard: true },
    { id: 'plaid_cardpay', date: today, amount: -5000, description: 'BARCLAYCARD PAYMENT', type: 'direct_debit', account: 'acc_plaid_chk' },
  ];

  it('an £80 purchase and its refund leave "shopping this month" where it was', async () => {
    const w = await person();
    const before = await w.ask('how much on shopping this month');
    w.edit((st) => { st.txns.push(...extra(w.snap().today).filter((t) => t.id.startsWith('plaid_zara'))); });
    expect(await w.ask('how much on shopping this month')).toBe(before);
  });

  it('the week and the day agree with the engine (refund, own move, card payment in the data)', async () => {
    const w = await person();
    w.edit((st) => { st.txns.push(...extra(w.snap().today)); });
    const snap = w.snap();
    const st = w.s();
    expect(spendingBetween(st, snap, snap.today, snap.today).everyday).toBe(snap.day.spentToday);
    expect(spendingBetween(st, snap, snap.plan.countFrom, snap.today).everyday).toBe(snap.day.spentBeforeToday + snap.day.spentToday);
  });
});

describe('6. a leading yes or no to an open question is applied, then the rest answered', () => {
  it('"no where did my money go last week" with the Netflix question open', async () => {
    const w = await person({ keepQuestions: true });
    w.edit((st) => { for (const q of st.questions) { if (q.id === 'q_amount_changed_netflix') { q.status = 'asked'; q.askedAt = w.clock.now().toISOString(); } else q.status = 'answered'; } });
    await w.deps.send(w.userId, 'question', 'Netflix went from £10.99 to £12.99. Has the price gone up?\n1 Yes, the price went up\n2 Something else');
    const out = await w.ask('no where did my money go last week');
    expect(w.s().questions.find((q) => q.id === 'q_amount_changed_netflix')?.status).toBe('answered');
    expect(out).toMatch(/Netflix/);
    expect(out).toMatch(/Where your money went last week/);
  });
});

describe('7. the goal answer is only for questions about the goal', () => {
  it('spend, cost and afford questions that name a goal are not answered with the goal', async () => {
    const w = await person();
    for (const t of ['how much did i spend on my holiday last month?', 'how much did the holiday cost me?', 'can i afford to save more for italy?']) {
      const out = await w.ask(t);
      expect(out, t).not.toMatch(/Holiday: £50 of £500|still to save for Italy|saved for Italy/);
    }
  });

  it('with a model, "can i afford to save more for italy?" never gets a code answer first', async () => {
    const llm = new FakeLlm({ classify: read('facts'), reply: 'You could add a little more each week.' });
    const w = await person({ llm });
    expect(await w.ask('can i afford to save more for italy?')).not.toMatch(/still to save for Italy/);
  });
});

describe('8. "is that bad?" judges only a today or this-week figure', () => {
  it('after a month\'s food figure it does not judge today', async () => {
    const w = await person();
    await w.ask('how much did i spend on food last month');
    const out = await w.ask('is that bad?');
    expect(out).not.toMatch(/you're fine|spent today/);
    expect(out).toBe(askCopy.CANT_JUDGE);
  });

  it('after the week\'s figure it judges the week', async () => {
    const w = await person();
    await w.ask('how much is left this week');
    expect(await w.ask('is that bad?')).toMatch(/week/);
  });
});

describe('9. loosely named periods', () => {
  it('"a month", "monthly", "usually" are not this month; "past week" is the last 7 days', async () => {
    expect(periodOf('what do i spend on food a month?')).toEqual({ key: 'typical' });
    expect(periodOf('my monthly spend on food')).toEqual({ key: 'typical' });
    expect(periodOf('what do i usually spend on food')).toEqual({ key: 'typical' });
    expect(periodOf('food in the past week')).toEqual({ key: 'last_7_days' });
    const w = await person();
    expect(await w.ask('what do i spend on food a month?')).not.toMatch(/this month so far/);
    expect(await w.ask('how much on food in the past week?')).toMatch(/in the last 7 days/);
  });
});

describe('10. goals whose date has passed, reached, paused, no date', () => {
  it('a passed date says so and what is still to save', async () => {
    const w = await person();
    w.edit((st) => { const g = st.goals.find((x) => x.id === 'g_hol')!; g.targetDate = '2026-11-01'; });
    const out = await w.ask('am i on track for holiday?');
    expect(out).toMatch(/date, 1 Nov, has passed/);
    expect(out).toMatch(/£450 still to save/);
    expect(out).not.toMatch(/short/);
  });

  it('a paused goal is said to be paused, with no pace', async () => {
    const w = await person();
    w.edit((st) => { st.goals.find((x) => x.id === 'g_hol')!.status = 'paused'; });
    const out = await w.ask('am i on track for holiday?');
    expect(out).toMatch(/paused/);
    expect(out).not.toMatch(/a week/);
  });
});

describe('11. the repeat rule is for model answers only', () => {
  it('the same question twice gets its figure twice', async () => {
    const w = await person();
    const a = await w.ask('what can i spend today');
    const b = await w.ask('and what can i spend today?');
    expect(b).not.toBe(askCopy.NOTHING_MORE);
    expect(b).toMatch(/£\d/);
    expect(a).toMatch(/£\d/);
  });
});

describe('12. a reported spend is never answered as a spending question', () => {
  it('"spent twenty quid on food today?" is not "Nothing on food today."', async () => {
    const w = await person();
    expect(await w.ask('spent twenty quid on food today?')).not.toMatch(/Nothing on food today/);
    const snap = w.snap();
    expect(kindPeriodReply('spent a fiver on food today?', w.s(), snap)).toBeNull();
    expect(codeAnswer('paid forty pounds for transport this week', w.s(), snap, w.clock.now(), false)).toBeNull();
  });
});

describe('formatting kept honest', () => {
  it('a kind in a period quotes the engine figure for that period', async () => {
    const w = await person();
    const snap = w.snap();
    const ms = `${snap.today.slice(0, 8)}01` as IsoDay;
    const shop = spendingBetween(w.s(), snap, ms, snap.today).byCat.get('Shopping') ?? 0;
    expect(await w.ask('how much on shopping this month')).toContain(shop > 0 ? formatSpent(shop) : 'Nothing on shopping'); // (3 Dec 2026: to the penny under £100)
  });
});
