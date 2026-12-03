// Conversation push, review fix 2 (18 Nov 2026). A second independent review reproduced nine findings on the code answers
// (brain/askAnswers.ts), the router step that sends them (router.ts 4-ask) and the model's facts (brain/openChat.ts). Each test here was
// written first and failed on feat/ahr-conversation-fix1 (1546ea48). The rule for a code answer: its figures are the SAME figures,
// rounded the SAME way, that the fixed replies give for the same thing, and it answers only when the WHOLE text is that question.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { buildChatContext, refresh } from '../src/brain/context';
import { moneyFacts } from '../src/brain/openChat';
import { contextForPrompt } from '../src/brain/prompt';
import { money, moneyLeft } from '../src/copy/format';
import type { IsoDay, Txn, UserState } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];

async function person(o: { env?: Record<string, string>; private?: boolean; seed?: boolean; persona?: string; keepQuestions?: boolean } = {}) {
  const w = await chat({ switches: SWITCHES, llm: null, ...(o.env ? { env: o.env } : {}), ...(o.persona ? { persona: o.persona } : {}), ...(o.keepQuestions ? { keepQuestions: true } : {}) });
  w.deps.baseUrl = 'https://stash.test';
  const st = w.s();
  if (o.seed !== false) seedTwoBanksAndGoals(st, w.clock.now());
  if (o.private) st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() };
  refresh(st, w.clock.now());
  w.store.put(st);
  const step = () => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  const ask = async (text: string) => { step(); return (await w.say(text)).join('\n//\n'); };
  const snap = () => refresh(w.s(), w.clock.now());
  const edit = (f: (st: UserState) => void) => { const s = w.s(); f(s); refresh(s, w.clock.now()); w.store.put(s); };
  return { ...w, ask, snap, edit };
}

/** Every figure a reply gives for each subject, as written (bold marks dropped). */
function figuresBySubject(text: string): Record<'todayLeft' | 'weekLeft' | 'todaySpent' | 'weekSpent', string[]> {
  const t = text.replace(/[*_]/g, '');
  const all = (re: RegExp) => [...t.matchAll(re)].map((m) => m.slice(1).find(Boolean)!);
  return {
    todayLeft: all(/(£[\d,.]+) (?:still )?left (?:for|to spend) today|(£[\d,.]+) to spend today|To spend: (£[\d,.]+) left for today|(£[\d,.]+) left today/g),
    weekLeft: all(/(£[\d,.]+) (?:still )?left this week|(£[\d,.]+) for the rest of the week|(£[\d,.]+) left, about|(£[\d,.]+) still left\.|\((£[\d,.]+) left this week\)|this week\. (£[\d,.]+) left\./g),
    todaySpent: all(/(£[\d,.]+) spent today/g),
    weekSpent: all(/(£[\d,.]+) of £[\d,.]+ spent/g),
  };
}

describe('1. one figure per thing in one conversation: what is left rounds down, spent is the house format, everywhere', () => {
  it('after a pennies spend, every "left" and "spent" question (fixed replies and code answers) says each figure identically', async () => {
    const w = await person();
    // £11.25 spent: money() says £11 where the exact figure is £11.25; the week's £218.75 left is £218 (down), never £219.
    const said: string[] = [await w.ask('spent 11.25 on lunch')];
    for (const q of ['what can i spend today', 'how am i doing', 'how much have i spent today', 'is that bad?', 'how much is left this week', 'is that bad?',
      'how much have i even got', "what's left for today", 'money left this week?', 'left today?', 'how much have i spent this week', 'how much did i spend today',
      'how much can i still spend this week', 'how much can i spend today']) said.push(await w.ask(q));
    const d = w.snap().day;
    const want = {
      todayLeft: moneyLeft(d.allowanceToday - d.spentToday), weekLeft: moneyLeft(d.remainingWeek),
      todaySpent: money(d.spentToday), weekSpent: money(d.spentBeforeToday + d.spentToday),
    };
    expect(want.weekLeft).not.toBe(money(d.remainingWeek)); // (the fixture is one where the two roundings differ)
    const seen: Record<string, Set<string>> = { todayLeft: new Set(), weekLeft: new Set(), todaySpent: new Set(), weekSpent: new Set() };
    for (const s of said) for (const [k, v] of Object.entries(figuresBySubject(s))) for (const f of v) seen[k].add(f);
    for (const k of Object.keys(want) as (keyof typeof want)[]) {
      expect([...seen[k]], `${k} in:\n${said.join('\n---\n')}`).toEqual([want[k]]);
    }
  });
});

describe('2. a breakdown adds up: money back is a line of its own', () => {
  const refunds = (today: IsoDay): Txn[] => [
    { id: 'x_asos', date: '2026-10-12', amount: -10000, description: 'ASOS.COM', type: 'card' },
    { id: 'x_asos_r', date: today, amount: 10000, description: 'ASOS.COM REFUND', type: 'refund' },
    { id: 'x_zara', date: today, amount: -6000, description: 'ZARA LONDON', type: 'card' },
    { id: 'x_zara_r', date: today, amount: 6000, description: 'ZARA LONDON REFUND', type: 'refund' },
    { id: 'x_pret', date: today, amount: -2200, description: 'PRET A MANGER', type: 'card' },
    { id: 'x_argos', date: today, amount: -5400, description: 'ARGOS', type: 'card' },
  ];
  const pounds = (s: string) => Number(s.replace(/[£,]/g, ''));
  /** The breakdown's lines (Money back negative: R8-16, it is written with no minus sign now) and the total it states. */
  const readBreakdown = (out: string) => {
    const lines = [...out.matchAll(/^• (.*?) (-?)£([\d,.]+)$/gm)].map((m) => (m[2] || m[1] === 'Money back' ? -1 : 1) * pounds(m[3]));
    const net = /: £([\d,.]+) in all\.|^£([\d,.]+) in all\./m.exec(out);
    const more = /: £([\d,.]+) more came back than went out/.exec(out);
    return { sum: Math.round(lines.reduce((s, v) => s + v, 0) * 100) / 100, total: net ? pounds(net[1] ?? net[2]) : more ? -pounds(more[1]) : NaN };
  };

  it('the code answer: today and this week, the lines (money back included) sum to the total it states', async () => {
    const w = await person();
    w.edit((st) => { st.txns.push(...refunds(w.snap().today)); });
    for (const q of ['where did my money go today', 'where did my money go this week', 'where did my money go this month']) {
      const out = await w.ask(q);
      expect(out, q).toMatch(/^• Money back £100$/m); // (R8-16: no minus sign in a text)
      const r = readBreakdown(out);
      expect(r.sum, `${q}\n${out}`).toBe(r.total);
    }
    // Today's total says why it is £0, never a bare "£0 spent today" beside £76 of lines.
    expect(await w.ask('how much have i spent today')).toMatch(/£0 spent today\* \(£76 spent, £100 back for things bought before\)/);
    expect(await w.ask('how much on shopping today')).toMatch(/^£54 on shopping today\. £100 came back for shopping bought before then\./);
  });

  it("the model's facts: byCategory less moneyBack is the total; a fully refunded purchase is no biggest spend", () => {
    return person().then((w) => {
      w.edit((st) => { st.txns.push(...refunds(w.snap().today)); });
      const facts = moneyFacts(w.s(), w.snap()).prompt as { spending: Record<string, { total: string; byCategory: Record<string, string>; moneyBack?: string; moreCameBackThanWentOut?: string }>; biggestPayments: Record<string, { what: string; amount: string }[]> };
      for (const period of ['thisWeek', 'thisMonth']) {
        const p = facts.spending[period];
        expect(p.moneyBack, period).toBe('£100');
        const sum = Object.values(p.byCategory).reduce((s, v) => s + pounds(v), 0) - pounds(p.moneyBack!);
        // (3 Dec 2026: a kind under £100 is shown to the penny beside a total in whole pounds, so the sum is within the rounding.)
        expect(Math.abs(sum - (p.moreCameBackThanWentOut ? -pounds(p.moreCameBackThanWentOut) : pounds(p.total))), `${period} ${JSON.stringify(p)}`).toBeLessThanOrEqual(0.5);
      }
      for (const list of Object.values(facts.biggestPayments)) expect(list.map((x) => x.what).join(' '), JSON.stringify(list)).not.toMatch(/ZARA/i);
    });
  });

  it('a part-refunded purchase shows its net among the biggest spends', async () => {
    const w = await person();
    const today = w.snap().today;
    w.edit((st) => { st.txns.push({ id: 'x_tv', date: today, amount: -40000, description: 'CURRYS PC WORLD', type: 'card' }, { id: 'x_tv_r', date: today, amount: 15000, description: 'CURRYS PC WORLD REFUND', type: 'refund' }); });
    const facts = moneyFacts(w.s(), w.snap()).prompt as { biggestPayments: Record<string, { what: string; amount: string }[]> };
    const tv = facts.biggestPayments.thisWeek.find((x) => /currys/i.test(x.what));
    expect(tv?.amount).toBe('£250');
  });
});

describe('4. "partly seen" is per linked bank', () => {
  it("one bank's history starts 1 Oct, the other's earlier: September's figure says it is from the other bank only", async () => {
    const w = await person();
    w.edit((st) => {
      let i = 0;
      for (const t of st.txns) t.account = t.date >= '2026-10-01' && i++ % 2 === 0 ? 'acc_plaid_chk' : 'acc_chase_cur';
    });
    const out = await w.ask('how much did i spend on food in september?');
    expect(out).toMatch(/on food in September/);
    expect(out).toMatch(/That only covers what I can see: before \d{1,2} Oct, from Chase only\./);
    // (October, after both banks start, says nothing of the kind.)
    expect(await w.ask('how much did i spend on food in october?')).not.toMatch(/only covers/);
  });
});

describe('5. no bank linked: money in is never said as "£0 in"', () => {
  it('"am i spending more than i earn" with no bank leaves money in out and says why', async () => {
    const w = await person({ seed: false });
    // (Terra test, 20 Nov 2026: a launch-flow person, personaId 'bank'; a demo persona's own history shows its money in, seesMoneyIn.)
    w.edit((st) => { delete st.bank; st.moreBanks = []; st.profile.personaId = 'bank'; });
    const out = await w.ask('am i spending more than i earn?');
    expect(out).not.toMatch(/£[\d,.]+ in,|£0 in/);
    expect(out).toMatch(/can't see money coming in without a bank linked/);
    expect(await w.ask('how much came in last month')).toMatch(/can't see money coming in without a bank linked/);
  });
});

describe('6. "no <question>" to a question the no does not close: the rest is answered, the open question asked last', () => {
  it('a variable income question: "no where did my money go last week"', async () => {
    const w = await chat({ persona: 'priya', keepQuestions: true, llm: null, switches: SWITCHES });
    const st = w.s();
    const q = st.questions.find((x) => x.kind === 'variable_income')!;
    q.askedAt = w.clock.now().toISOString();
    w.store.put(st);
    await w.deps.send(w.userId, 'question', 'Your pay from BEAN THERE CAFE LTD changes week to week. I\'ll plan on £86 a week. OK?\n1 Yes, that works\n2 Use a different amount');
    const out = await w.say('no where did my money go last week');
    expect(out.join('\n//\n')).toMatch(/Where your money went last week/);
    expect(out.at(-1)).toBe('How much a week should I plan on?');
    expect(out.findIndex((m) => /Where your money went last week/.test(m))).toBeLessThan(out.length - 1);
    // The question is still open and still takes its answer.
    expect((await w.say('150')).join(' ')).toMatch(/plan on £150 a week/);
  });

  it('the rest a fixed read-only reply answers: "no what can i spend today"', async () => {
    const w = await chat({ persona: 'priya', keepQuestions: true, llm: null, switches: SWITCHES });
    const st = w.s();
    st.questions.find((x) => x.kind === 'variable_income')!.askedAt = w.clock.now().toISOString();
    w.store.put(st);
    const out = await w.say('no what can i spend today');
    expect(out.join('\n//\n')).toMatch(/to spend today/);
    expect(out.at(-1)).toBe('How much a week should I plan on?');
  });
});

describe("7. the model's today and week are capped by the balance, as the fixed replies are", () => {
  const lowBalance = (st: UserState) => { st.bank!.accounts[0].balance = 1000; st.bank!.accounts[1].balance = 0; st.moreBanks![0].accounts[0].balance = 0; };

  it('facts and context carry the capped figures, never "£230 left"', async () => {
    const w = await person();
    w.edit(lowBalance);
    const facts = moneyFacts(w.s(), w.snap()).prompt as { todayAndWeek: Record<string, unknown> };
    expect(facts.todayAndWeek.leftToday).toBe('£10');
    const ctx = buildChatContext(w.s(), w.snap(), [], 'open');
    expect(ctx.day.remainingWeek).toBe(1000);
    const today = (contextForPrompt(ctx) as { today: Record<string, unknown> }).today;
    expect(today.leftThisWeek).toBe('£10');
    expect(ctx.figureMeanings).toContain('£10 left');
    expect(ctx.figureMeanings).not.toContain('£230 left');
    // The fixed reply says the same £10.
    expect(await w.ask('what can i spend today')).toMatch(/£10/);
  });

  it('private mode: what is left (a balance once capped) is not in the facts, the prompt or the allowed figures', async () => {
    const w = await person({ env: { PASSKEY_ENABLED: '1' }, private: true });
    w.edit(lowBalance);
    const facts = moneyFacts(w.s(), w.snap()).prompt as { todayAndWeek: Record<string, unknown> };
    expect(facts.todayAndWeek.leftToday).toBeUndefined();
    expect(facts.todayAndWeek.leftIsPrivate).toBeTruthy();
    const ctx = buildChatContext(w.s(), w.snap(), [], 'open');
    const today = (contextForPrompt(ctx) as { today: Record<string, unknown> }).today;
    expect(today.leftThisWeek).toBeUndefined();
    expect(today.todaysAmount).toBeUndefined();
    expect(ctx.allowedNumbers).not.toContain('£10');
    expect(ctx.figureMeanings?.some((m) => /^£10(?:\.00)? /.test(m))).toBe(false);
  });
});

describe('8. useful with no model: the ordinary questions get a code answer, never another period\'s figure', () => {
  it('each new answer, and the honest line for what none covers', async () => {
    const w = await person();
    const cases: [string, RegExp, RegExp?][] = [
      ['how much did i spend yesterday', /spent yesterday|Nothing spent yesterday/, /of £[\d,]+ spent/],
      ['how much did i spend in october', /^\*£[\d,.]+ spent in October/, /of £[\d,]+ spent/],
      ['how much did i spend last week', /spent last week/],
      ['how much have i spent this month', /spent this month so far/],
      ['how much did i spend in the last 14 days', /spent in the last 14 days/],
      ['when do i get paid', /^\*Your next pay is due Mon 30 Nov\*/],
      ["when's payday", /^\*Your next pay is due Mon 30 Nov\*/],
      ['money left this week?', /^\*£[\d,]+ left this week/],
      ['left today?', /to spend today/],
      ['how close am i to italy', /still to save for Italy holiday/],
      ['how far off is the holiday', /still to save for Holiday/],
      ['how much is in chase exactly', /Chase\n• Current account: £454\.34/],
      ['how much in plaid', /Plaid Checking: £18\.00/],
      ["what's due in december", /^Due in December:\n\n• Rent £850/],
      ['bills next week', /^(?:Due next week|\*Nothing due next week)/],
      ['how much came in last month', /came in last month \(October\)/],
    ];
    for (const [q, want, never] of cases) {
      const out = await w.ask(q);
      expect(out, q).toMatch(want);
      if (never) expect(out, q).not.toMatch(never);
      expect(out, q).not.toMatch(/here's your week/);
    }
    // (Review fix 3, finding 3: "how much did i spend at tesco last month" now gets Tesco's own payments: conversationPushFix3.spec.ts.)
    for (const q of ['how was last week', 'did i save the holiday photos', 'how much have i spent today on my essay']) {
      const out = await w.ask(q);
      expect(out, q).toMatch(/^I can't work that one out without my assistant model right now\. I can tell you /);
    }
  });
});
