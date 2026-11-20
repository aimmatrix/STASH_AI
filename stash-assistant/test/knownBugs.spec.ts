// Known-bugs fix (20 Nov 2026): the three reply bugs the launch sweep listed.
//  1. Money paid in or saved ("deposited £50", "paid £50 into savings") and an invoice were logged as spending; "yday" and "last nite"
//     filed a spend under today.
//  2. "what is my weekly budget now" went to the model, which could give the full week's figure in the week a person joined.
//  3. An iMessage whose send timed out was lost (test/knownBugsLoopTimeout.spec.ts).
import { describe, expect, it } from 'vitest';
import { parseRules, spendDayIn, normaliseText } from '../src/brain/rules';
import { weekBudgetReply, codeAnswer } from '../src/brain/askAnswers';
import { refresh } from '../src/brain/context';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { money, moneyLeft } from '../src/copy/format';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import type { IsoDay, UserState } from '../src/types';

const TODAY = '2026-11-20' as IsoDay;
const YESTERDAY = '2026-11-19' as IsoDay;
const read = (text: string) => parseRules(text, { today: TODAY });

describe('1a. money paid in or saved is never logged as spending', () => {
  const NOT_COUNTED = [
    'deposited £50', 'Deposited £50 today', 'i deposited £120', 'paid in £50', 'paid £50 in', 'just paid in £50', 'paid £50 into my account',
    'paid 50 into my account', 'paid £50 into the bank', 'paid £50 in at the bank', 'paid £50 into my monzo', 'i paid £50 into my account today', 'banked £50',
  ];
  it.each(NOT_COUNTED)('"%s": nothing logged, the plain not-counted line', (text) => {
    const r = read(text);
    expect(r.intent.type).toBe('unknown');
    expect(r.notSpend?.kind).toBe('answer');
    expect(r.notSpend?.amount).toBe(text.includes('120') ? 12000 : 5000);
  });

  const SAVED: [string, number, string | undefined][] = [
    ['paid £50 into savings', 5000, undefined], ['paid 50 into savings', 5000, undefined], ['paid £50 into my ISA', 5000, 'Isa'],
    ['deposited £100 into my savings account', 10000, 'Savings account'], ['paid £40 into my holiday pot', 4000, 'Holiday'],
    ['put £50 into savings', 5000, undefined],
  ];
  it.each(SAVED)('"%s": money for a goal, as "put £50 into savings" is', (text, amount, goalName) => {
    const r = read(text);
    expect(r.intent).toMatchObject({ type: 'goal_add_money', amount });
    expect((r.intent as { goalName?: string }).goalName).toBe(goalName);
  });

  const STILL_SPENDS: [string, number][] = [
    ['paid £200 deposit on the flat', 20000], ['£30 deposit for the venue', 3000], ['deposit £200 for the flat', 20000], ['paid £5 in tesco', 500],
    ['paid £5 in cash', 500], ['paid £12 in town', 1200], ['paid £20 into the kitty', 2000], ['paid £3 into the parking meter', 300],
    ['spent £12 on lunch', 1200], ['paid £15 into the bank for the fees', 1500], ['paid the £200 invoice', 20000], ['paid invoice £200', 20000],
  ];
  it.each(STILL_SPENDS)('"%s" is still a spend', (text, amount) => {
    expect(read(text).intent).toMatchObject({ type: 'log_spend', amount });
  });

  it('two amounts, one paid in: asked about, never one dropped quietly', () => {
    const r = read('paid in £50 and spent £10 on lunch');
    expect(r.intent.type).toBe('unknown');
    expect(r.notSpend).toBeUndefined();
  });

  it.each(['deposited £50 for the flat', 'paid in £20 at the pub', 'deposited £100 on the venue'])('"%s" could be a payment for something: asked, nothing logged', (text) => {
    const r = read(text);
    expect(r.intent.type).toBe('unknown');
    expect(r.unsure).toBe(true);
  });

  it('"deposit £50" alone does not say which it is: asked, nothing logged', () => {
    const r = read('deposit £50');
    expect(r.intent.type).toBe('unknown');
    expect(r.unsure).toBe(true);
  });
});

describe('1b. invoices', () => {
  it('"invoice £200": paid or sent is not said, so it is asked', () => {
    const r = read('invoice £200');
    expect(r.intent.type).toBe('unknown');
    expect(r.unsure).toBe(true);
  });
  it.each(['invoiced £200', 'sent an invoice for £200', 'raised a £200 invoice'])('"%s": money coming in', (text) => {
    const r = read(text);
    expect(r.intent.type).toBe('unknown');
    expect(r.notSpend?.kind).toBe('money_in');
  });
});

describe('1c. "yday" and "last nite" are yesterday, never today', () => {
  const DATED: [string, number, string][] = [
    ['spent £12 on lunch yday', 1200, 'lunch'], ['spent 20 on drinks last nite', 2000, 'drinks'], ['spent 8 on lunch yest', 800, 'lunch'],
    ["spent £6 on a pint y'day", 600, 'pint'], ['spent £15 on a taxi last nyt', 1500, 'taxi'], ['spent £9 on pizza yesterdy', 900, 'pizza'],
  ];
  it.each(DATED)('"%s" is dated yesterday, and the short form is not in the label', (text, amount, label) => {
    const r = read(text);
    expect(r.intent).toMatchObject({ type: 'log_spend', amount, day: YESTERDAY });
    expect((r.intent as { label?: string }).label).toContain(label);
    expect((r.intent as { label?: string }).label).not.toMatch(/yday|yest\b|nite|nyt|y'day|yesterd/);
  });
  it('a model log for one of them is checked against yesterday too', () => {
    expect(spendDayIn('spent £12 on lunch yday', TODAY)).toEqual({ day: YESTERDAY });
    expect(spendDayIn('spent £12 on lunch last nite', TODAY)).toEqual({ day: YESTERDAY });
  });
  it('"tonite" is tonight (today), and word counts are unchanged', () => {
    expect(read('spent £9 tonite on pizza').intent).toMatchObject({ type: 'log_spend', amount: 900 });
    expect((read('spent £9 tonite on pizza').intent as { day?: string }).day).toBeUndefined();
    for (const t of ['spent 5 yday on tea', 'out last nite spent 20', 'pizza tonite']) expect(normaliseText(t).split(' ')).toHaveLength(t.split(' ').length);
  });
  it('words that only look like them are left alone', () => {
    expect(normaliseText('yesterday was fine')).toBe('yesterday was fine');
    expect(normaliseText('the yeast was £2')).toBe('the yeast was £2');
    expect(normaliseText('last night out')).toBe('last night out');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

async function world(o: { model?: boolean } = {}) {
  const llm = new FakeLlm({ classify: null, reply: 'Your weekly budget is £999.', structured: null });
  const w = await chat({ switches: [...DEMO_SWITCHES], ...(o.model ? { llm } : {}) });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  refresh(st, w.clock.now());
  w.store.put(st);
  const step = () => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  const ask = async (text: string) => { step(); return (await w.say(text)).join('\n//\n'); };
  const edit = (f: (s: UserState) => void) => { const s = w.s(); f(s); refresh(s, w.clock.now()); w.store.put(s); };
  return { ...w, ask, edit, snap: () => refresh(w.s(), w.clock.now()), llm };
}

describe('2. "what is my weekly budget now" is answered by code', () => {
  const CLAIMS = [
    'what is my weekly budget now', "what's my weekly budget", 'whats my budget', 'what is my budget this week', 'how much is my weekly budget',
    "what's my budget now", 'what is my weekly amount', 'my weekly budget', 'what is my weekly budget now?', "ok so what's my weekly budget now",
    'what is my allowance for the week', "what's this week's budget", 'remind me my weekly budget',
    "what's my weekly limit", "what's my amount for this week", 'weekly allowance', "what's the weekly budget", "what's the budget for this week", "what's my spending money this week",
  ];
  const OTHERS = [
    'what is my food budget', 'what is my weekly budget for food', 'what was my weekly budget last week', "what's my daily budget", 'set my weekly budget to 200',
    'change my weekly budget', 'why is my weekly budget so low', 'is my weekly budget enough', 'what should my weekly budget be', 'what is my monthly budget',
    'my weekly budget is too tight', 'how is my weekly budget worked out', "what's my budget for the holiday", 'what is my budget by category',
    'can i raise my weekly budget', 'what is my weekly budget if i save more', 'what is my weekly shop', 'i blew my weekly budget', 'how much do i get a week',
    "what's my limit", "what's my amount", "what's my allowance", 'what is my limit now', "what's my daily amount", "what's my allowance today",
  ];

  it('answers each plain way of asking, and nothing that only shares the words', async () => {
    const w = await world();
    for (const text of CLAIMS) expect(weekBudgetReply(text, w.s(), w.snap()), text).not.toBeNull();
    for (const text of OTHERS) expect(weekBudgetReply(text, w.s(), w.snap()), text).toBeNull();
  });

  it("leads with the week's amount, then what is spent and left, the engine's figures", async () => {
    const w = await world();
    w.edit((s) => { s.profile.joinedAt = new Date(w.clock.now().getTime() - 30 * 86_400_000).toISOString(); });
    const snap = w.snap();
    expect(snap.plan.prorated).toBe(false);
    const reply = await w.ask('what is my weekly budget now');
    const spent = snap.day.spentBeforeToday + snap.day.spentToday;
    expect(reply.replace(/[*_]/g, '')).toContain(`Your weekly amount is ${money(snap.plan.available)}.`);
    expect(reply).toContain(`${money(spent)} of it spent so far`);
    if (snap.day.remainingWeek >= 0) expect(reply).toContain(`${moneyLeft(snap.day.remainingWeek)} left`);
    expect(reply).not.toMatch(/since|joined/);
  });

  it("in the week they joined: this week's own amount first, the full week beside it", async () => {
    const w = await world();
    w.edit((s) => { s.profile.joinedAt = w.clock.now().toISOString(); });
    const snap = w.snap();
    if (!snap.plan.prorated || snap.plan.budget === snap.plan.available) return; // (joined on the week's first day: nothing to tell apart)
    const reply = (await w.ask('what is my weekly budget now')).replace(/[*_]/g, '');
    expect(reply).toContain(`Your amount for this week is ${money(snap.plan.available)}, counted from the day you joined.`);
    expect(reply).toContain(`A full week is ${money(snap.plan.budget)}.`);
    // The first figure in the reply is this week's amount, never the full week's (the eval's check, scripts/eval-conversation.ts).
    expect(reply.match(/£[\d,]+(?:\.\d{2})?/)?.[0]).toBe(money(snap.plan.available));
  });

  it('with a model switched on, the code still answers it (the model is not asked for the figure)', async () => {
    const w = await world({ model: true });
    const reply = await w.ask('what is my weekly budget now');
    expect(reply).not.toContain('£999');
    expect(reply.replace(/[*_]/g, '')).toMatch(/Your (?:weekly amount is|amount for this week is) £/);
  });

  it('a week over its amount says by how much; a £0 week is explained', async () => {
    const w = await world();
    w.edit((s) => { s.profile.joinedAt = new Date(w.clock.now().getTime() - 30 * 86_400_000).toISOString(); });
    const snap = w.snap();
    const over = { ...snap, day: { ...snap.day, remainingWeek: -1500, overWeek: true } };
    expect(weekBudgetReply('what is my weekly budget', w.s(), over)?.text).toContain("so you're £15 over");
    const none = { ...snap, plan: { ...snap.plan, available: 0, budget: 0 }, day: { ...snap.day, spentBeforeToday: 0, spentToday: 0, remainingWeek: 0 } };
    expect(weekBudgetReply('what is my weekly budget', w.s(), none)?.text).toMatch(/Your week is £0 for now/);
  });

  it('is reached through the one code-answer entry, model or not', async () => {
    const w = await world();
    expect(codeAnswer('what is my weekly budget now', w.s(), w.snap(), w.clock.now(), true)).not.toBeNull();
    expect(codeAnswer('what is my weekly budget now', w.s(), w.snap(), w.clock.now(), false)).not.toBeNull();
  });
});
