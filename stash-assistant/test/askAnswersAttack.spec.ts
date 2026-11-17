// Review fix 1 (17 Nov 2026): the code answers (brain/askAnswers.ts) attacked the way the reviewer did. For EACH answer: what it claims
// to answer, then texts that use the same words but ask something else (each must get no code answer: null, so the text goes on to the
// model or the rules), then the data edge cases (no bank, balances off, no goals, one goal, a brand-new person, someone who joined
// mid-week, more than one currency, private mode) through the real router. Kept as a table so a new phrasing is one line.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import {
  accountCompareReply, billsBeforePayReply, breakdownReply, goalReply, gotLead, inVsOutReply, judgeReply, kindPeriodReply, todaySpentReply, weekLeftReply,
  heldFrom, _test,
} from '../src/brain/askAnswers';
import type { Snapshot, UserState } from '../src/types';
import * as askCopy from '../src/copy/ask';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];

async function world(o: { switches?: string[]; seed?: boolean; env?: Record<string, string> } = {}) {
  const w = await chat({ switches: o.switches ?? SWITCHES, ...(o.env ? { env: o.env } : {}) });
  w.deps.baseUrl = 'https://stash.test';
  const st = w.s();
  if (o.seed !== false) seedTwoBanksAndGoals(st, w.clock.now());
  refresh(st, w.clock.now());
  w.store.put(st);
  const step = () => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  const ask = async (text: string) => { step(); return (await w.say(text)).join('\n//\n'); };
  const edit = (f: (s: UserState) => void) => { const s = w.s(); f(s); refresh(s, w.clock.now()); w.store.put(s); };
  return { ...w, ask, edit, snap: () => refresh(w.s(), w.clock.now()) };
}

type Fn = (raw: string, st: UserState, snap: Snapshot, now: Date) => unknown;
interface Row { fn: string; run: Fn; claims: string[]; others: string[] }

const TABLE: Row[] = [
  {
    fn: 'kindPeriodReply', run: (r, st, sn) => kindPeriodReply(r, st, sn),
    claims: ['how much on food this month', 'what did i spend on transport last week?', 'what did i blow on eating out this month', 'shopping in october?'],
    others: ['set a food budget this month', 'should i spend less on food this month?', 'is my food spending this month normal?', 'can i afford food shopping this week?',
      'spent 20 on food this month', 'i spent loads on food last month lol', "what's my food limit this month", 'how much should i save on food this month',
      'food this month vs last month?', 'why is food so high this month?', 'what do i usually spend on food a month?', 'spent twenty quid on food yesterday?'],
  },
  {
    fn: 'breakdownReply', run: (r, st, sn) => breakdownReply(r, st, sn),
    claims: ['where is my money actually going', 'what are my biggest spending categories this month', 'where did my money go last week', 'where does most of my money go'],
    others: ['my money is going nowhere', 'where should my money go each week', 'where does my money usually go', 'where did my money go compared to last month',
      'why does my money go so fast', 'where is my money? did my pay land', 'i spend most of my money on rent', 'cut my biggest spending categories',
      'where am i spending too much, should i stop', 'where does my money normally go on average'],
  },
  {
    fn: 'todaySpentReply', run: (r, st, sn) => todaySpentReply(r, st, sn),
    claims: ['how much have i spent today', 'how much have i spent today then'],
    others: ['how much have i spent on food today', 'how much have i spent this week', 'how much have i spent today compared to yesterday', 'spent 5 today',
      'how much should i have spent today', "i've spent too much today", 'how much have i spent today on coffee', 'can i afford what ive spent today',
      'how much did i spend yesterday', 'is how much i have spent today normal?'],
  },
  {
    fn: 'weekLeftReply', run: (r, st, sn) => weekLeftReply(r, st, sn),
    claims: ['how much is left this week', 'how much can i still spend this week', "what's left of my weekly budget"],
    others: ['how much is left on my italy goal', 'how much is left today', 'how much was left last week', 'how much is left to save this week',
      'how much will be left after rent this week', 'i have nothing left this week', 'how much left in my chase account', 'how much is left this month',
      "what's left of my budget for food this week", 'how much left this week if i spend twenty quid'],
  },
  {
    fn: 'goalReply', run: (r, st, sn) => goalReply(r, st, sn),
    claims: ['how much have i saved for italy', 'am i on track for italy', 'how much left on my holiday goal', 'how is my holiday goal doing'],
    others: ['how much did i spend on my holiday last month?', 'how much did the holiday cost me?', 'can i afford to save more for italy?', 'change my italy goal to 1500',
      'add 20 to holiday', 'should i pause the italy goal?', 'i saved loads for italy', 'how much are flights to italy?', "what's the weather in italy",
      'how much did i put on my card in italy', 'how much is the italy holiday going to cost'],
  },
  {
    fn: 'billsBeforePayReply', run: (r, st, sn) => billsBeforePayReply(r, st, sn),
    claims: ["what's due before payday?", 'any bills before payday'],
    others: ['can i afford rent before payday?', 'how much can i spend before payday?', 'will i have enough left before payday?', 'paid my bills before payday',
      'any bills before then?', "what's due in december", 'what bills are due this week', 'should i pay the bill before payday?',
      'how much will be left after bills before payday', 'i get paid before the bills go out'],
  },
  {
    fn: 'gotLead', run: (r, st, sn) => gotLead(r, st, sn),
    claims: ['how much have i even got', 'how much money have i got'],
    others: ['how much money have i got in chase', 'how much money have i got left this week', 'how much money have i got saved for italy', 'how much have i got',
      'how much money did i get last month', 'i have got no money', 'how much money have i got to pay back sam', 'how much money have i got coming in',
      'how much have i even spent', 'how much money have i got after rent'],
  },
  {
    fn: 'accountCompareReply', run: (r, st, _sn, now) => accountCompareReply(r, st, now),
    claims: ['which account has the most', 'which account has the least money', "where's the most money"],
    others: ['which account has the most transactions', 'which account should i use', 'which bank has the best rates', 'which account has the most money going out',
      'which account has more than 100', "where's the most money spent", 'which of my accounts has the most fees', 'which account has the most, chase or plaid?',
      'which card has the most owed', 'which one has less'],
  },
  {
    fn: 'inVsOutReply', run: (r, st, sn) => inVsOutReply(r, st, sn),
    claims: ['am i spending more than i earn', 'why am i always broke', 'am i living beyond my means?'],
    others: ['i broke my phone', 'skint again lol', 'broke af', 'my wages went in', 'how much did i earn last month', "i'm spending more than i should",
      'am i earning enough', 'why is my phone broke', 'living beyond my means is stressful', 'feeling skint today'],
  },
];

describe('each code answer: what it claims, and the same words asking something else', () => {
  for (const row of TABLE) {
    it(`${row.fn}: answers its own questions, and none of ${row.others.length} look-alikes`, async () => {
      const w = await world();
      const st = w.s(); const snap = w.snap(); const now = w.clock.now();
      for (const t of row.claims) expect(row.run(t, st, snap, now), `${row.fn} should answer "${t}"`).not.toBeNull();
      for (const t of row.others) expect(row.run(t, st, snap, now), `${row.fn} must not answer "${t}"`).toBeNull();
    });
  }

  it('judgeReply: only a today or week figure is judged; anything else gets the plain "can\'t tell" line', async () => {
    const w = await world();
    const { lastFigureOf } = _test;
    const cases: [string, 'today' | 'week' | null][] = [
      ['£330 on food last month (October).', null], ['*£200 saved for Italy holiday so far, of £1,200.*', null], ['Your Chase Saver has £90.00 (as of 9:45pm).', null],
      ['Got it, £5 on coffee. £33 left for today.', 'today'], ['*£197 left this week*, about £32 a day.', 'week'], ['*£0 of £197 spent* since you joined this week.', 'week'],
      ['£12 on food today.', null], ['Where your money went this month so far:\n\n• Food £50', null], ['*£38 to spend today.* £230 left this week.', 'today'],
      ["You've spent £40 today, £2 over today's £38. You've got *£190 for the rest of the week*.", 'today'], ['Nothing on food today.', null],
    ];
    for (const [text, want] of cases) expect(lastFigureOf(text), text).toBe(want);
    // No Stash message in the last 30 minutes: not a follow-up at all.
    const st = w.s(); st.outbox = []; expect(judgeReply('is that bad', st, w.snap(), w.clock.now())).toBeNull();
    for (const t of ['is that bad for my credit score', "that's bad", 'is it bad to spend on food']) expect(judgeReply(t, w.s(), w.snap(), w.clock.now()), t).toBeNull();
    await w.ask('how much have i saved for italy');
    expect(await w.ask('is that bad?')).toBe(askCopy.CANT_JUDGE);
  });
});

describe('a judgement says today to the penny, as the today answer does', () => {
  it('£4.50 and £8 logged: "is that bad" says £12.50, never £13', async () => {
    const w = await world();
    await w.ask('spent 4.50 on a coffee');
    await w.ask('and 8 quid for lunch');
    const out = await w.ask('is that bad');
    expect(out).toMatch(/£12\.50 spent today/);
  });
});

describe('data edge cases, through the router', () => {
  const LOCKED_FIGURES = /£454\.34|£18\.00|£90\.00|£54\.20|Your accounts| in, £/;

  it('no bank linked: never "Nothing" for a month before what Stash holds; no account comparison', async () => {
    const w = await world({ seed: false });
    const held = heldFrom(w.s(), w.snap());
    const march = await w.ask('how much did i spend on food in march?');
    if (held > '2026-03-31') expect(march).toMatch(/only have your payments from/);
    expect(await w.ask('which account has the most')).not.toMatch(/has the most:/);
  });

  it('balances off: the accounts are never added to "how much have i even got"; no comparison', async () => {
    const w = await world({ switches: SWITCHES.filter((s) => s !== 'BALANCE_ENABLED') });
    const out = await w.ask('how much have i even got');
    expect(out).toMatch(/To spend:/);
    expect(out).not.toMatch(/Your accounts|£454\.34/);
    expect(await w.ask('which account has the most')).not.toMatch(/has the most:/);
  });

  it('no goals: a goal question gets no goal answer; one goal: "how is my goal doing" is that goal', async () => {
    const w = await world();
    w.edit((s) => { s.goals = []; });
    expect(goalReply('am i on track for italy', w.s(), w.snap())).toBeNull();
    expect(await w.ask('am i on track for italy')).not.toMatch(/Italy holiday:|still to save/);
    w.edit((s) => { s.goals = [{ id: 'g1', name: 'Car', target: 100000, saved: 20000, weeklyContribution: 2000, status: 'active', createdAt: w.clock.now().toISOString(), targetDate: '2027-03-01' }]; });
    expect(await w.ask('how is my car goal doing')).toMatch(/Car/);
    expect(await w.ask('how much more do i need for the goal')).toMatch(/£800 still to save for Car/);
  });

  it('a goal already reached, and one with no date', async () => {
    const w = await world();
    w.edit((s) => { const g = s.goals.find((x) => x.id === 'g_hol')!; g.saved = g.target; });
    expect(await w.ask('am i on track for holiday?')).toMatch(/Holiday is done/);
    w.edit((s) => { const g = s.goals.find((x) => x.id === 'g_italy')!; delete g.targetDate; });
    expect(await w.ask('am i on track for italy?')).toMatch(/no end date/);
  });

  it('a brand-new person with two days of payments: earlier periods say what Stash holds, never a bare "Nothing"', async () => {
    const w = await world();
    const today = w.snap().today;
    // (The demo bank is read again when a code answer fits, router.ts currentSnapshot, and gives back its last 7 days: so Stash then
    // holds about a week. Every answer about a period before that says so; a "Nothing" is only ever beside "I only have … from".)
    const yesterday = _test.periodRange({ key: 'yesterday' }, w.snap())!.from;
    w.edit((s) => { s.txns = s.txns.filter((t) => t.date >= yesterday || t.date >= today); });
    for (const t of ['how much did i spend on food last month', 'how much on shopping last week', 'where did my money go last month']) {
      const out = await w.ask(t);
      expect(out, t).toMatch(/only have your payments from/);
    }
    expect(await w.ask('how much did i spend on food last month')).toMatch(/^I only have your payments from \d{1,2} Nov, so I can't tell you about last month/);
    const inOut = await w.ask('am i spending more than i earn?');
    expect(inOut).not.toMatch(/October|September/);
  });

  it('joined mid-week: what is left says "since you joined"', async () => {
    const w = await world();
    if (!w.snap().plan.prorated) w.edit((s) => { s.profile.joinedAt = w.clock.now().toISOString(); });
    if (w.snap().plan.prorated) expect(await w.ask('how much is left this week')).toMatch(/since you joined/);
  });

  it('two currencies: the dollar account is named in dollars, never ranked as pounds or added in', async () => {
    const w = await world();
    w.edit((s) => { s.moreBanks![0].accounts.push({ id: 'acc_usd', type: 'TRANSACTION', name: 'Dollar account', balance: 500000, currency: 'USD' }); });
    const out = await w.ask('which account has the most');
    expect(out).toMatch(/^\*Chase Current account has the most/);
    expect(out).toMatch(/Not counting your USD account: Royal Bank of Plaid Dollar account USD 5000\.00/);
  });

  it('private mode: no claimed question shows a balance, money in or the pay day in chat', async () => {
    const w = await world({ env: { PASSKEY_ENABLED: '1' } });
    w.edit((s) => { s.lock = { privateSince: w.clock.now().toISOString() }; });
    for (const row of TABLE) {
      for (const t of row.claims) {
        const out = await w.ask(t);
        expect(out, t).not.toMatch(LOCKED_FIGURES);
        if (row.fn === 'billsBeforePayReply') expect(out, t).not.toMatch(/Mon 30 Nov|30 Nov/);
      }
    }
  });
});
