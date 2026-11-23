// Conversation push, review fix 3 (18 Nov 2026). A third independent review reproduced nine findings on feat/ahr-conversation-fix2
// (45e84259). Each test here was written to fail on 45e84259 and pass after. The principle: a person is never told two different figures
// for the same thing, and never gets a confident answer about a different period, subject or account than they asked. When code can't
// answer, it says so honestly; it never replaces a right answer the base gave.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { buildChatContext, refresh } from '../src/brain/context';
import { moneyFacts, spendingBetween } from '../src/brain/openChat';
import { guardReply } from '../src/brain/guard';
import { FakeLlm } from '../src/brain/llm';
import { breakdownReply, codeAnswer, periodSpentReply } from '../src/brain/askAnswers';
import { CATEGORY_WORDS } from '../src/brain/planTurn';
import { merchantName } from '../src/engine/normalise';
import { obligationTxnIds } from '../src/engine/analyse';
import { weekReview } from '../src/engine/week';
import { planWeek } from '../src/engine/budget';
import { weeklyReview } from '../src/copy/messages';
import { money, moneyLeft } from '../src/copy/format';
import { formatExact, formatMoney } from '../src/money';
import { addDays } from '../src/clock';
import type { Category, IsoDay, Txn, UserState } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];

async function person(o: { env?: Record<string, string>; private?: boolean; seed?: boolean; persona?: string; keepQuestions?: boolean; llm?: FakeLlm | null } = {}) {
  const w = await chat({ switches: SWITCHES, llm: o.llm ?? null, ...(o.env ? { env: o.env } : {}), ...(o.persona ? { persona: o.persona } : {}), ...(o.keepQuestions ? { keepQuestions: true } : {}) });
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

const CANT = /^I can't work that one out without my assistant model right now\./;
const WEEK_STATUS = /of £[\d,]+ spent\*? this week|here's your week/;
const pence = (s: string) => Math.round(Number(s.replace(/[£,]/g, '')) * 100);
/** Both forms a reply may use for one figure: the house format (money) and pounds and pence. */
const either = (p: number) => new RegExp(`(?:${[money(p), formatExact(p)].map((x) => x.replace(/[.$]/g, '\\$&')).join('|')})(?![\\d.])`);

// ---------------------------------------------------------------------------------------------------------------------------------
describe('1. what is left: the model gets it rounded DOWN, and the guard allows only that form (and the exact one)', () => {
  // A balance whose capped figure has pence: £20.75 is "£20 left" (moneyLeft), never "£21 left".
  const capped = (st: UserState) => { st.bank!.accounts[0].balance = 2075; st.bank!.accounts[1].balance = 0; st.moreBanks![0].accounts[0].balance = 0; };
  // (The week with the reviewer's £25.50; today with £24.40, whose £13.60 left no other figure of the fixture (comparison differences, goal amounts) rounds to.)
  for (const [name, setUp] of [['normal', null], ['capped by the balance', capped]] as const) {
    for (const [what, spend] of [['the week', '25.50'], ['today', '24.40']] as const) {
      it(`£${spend} spent, ${name}: ${what}'s "left" passes rounded down (and exact), the half-up form is refused`, async () => {
        const w = await person();
        if (setUp) w.edit(setUp);
        await w.ask(`spent ${spend} on lunch`);
        const st = w.s(); const snap = w.snap();
        const ctx = buildChatContext(st, snap, moneyFacts(st, snap).figures, 'open');
        const d = ctx.day;
        const x = what === 'today' ? d.allowanceToday - d.spentToday : d.remainingWeek;
        const line = (f: string) => (what === 'today' ? `You've got ${f} left for today.` : `You've got ${f} left this week.`);
        const right = moneyLeft(x); const wrong = formatMoney(x);
        expect(right, `${name}: the fixture rounds two ways (${x}p)`).not.toBe(wrong);
        expect(guardReply(line(right), ctx), line(right)).toMatchObject({ ok: true });
        expect(guardReply(line(formatExact(x)), ctx), line(formatExact(x))).toMatchObject({ ok: true });
        expect(guardReply(line(wrong), ctx), line(wrong)).toMatchObject({ ok: false });
        // The fixed replies say the same figure the guard allows.
        const fixed = await w.ask(what === 'today' ? 'what can i spend today' : 'how much is left this week');
        expect(fixed).toContain(right);
        expect(fixed).not.toContain(`${wrong} left`);
      });
    }
  }

  it('a scripted model through the router: its "£204 left" is sent, its "£205 left" is not', async () => {
    for (const good of [true, false]) {
      const llm = new FakeLlm({ classify: null, reply: null, structured: null });
      const w = await person({ llm });
      await w.ask('spent 25.50 on lunch');
      const d = buildChatContext(w.s(), w.snap(), [], 'open').day;
      const said = good ? moneyLeft(d.remainingWeek) : formatMoney(d.remainingWeek);
      expect(moneyLeft(d.remainingWeek)).not.toBe(formatMoney(d.remainingWeek));
      llm.script.reply = `Honestly you're fine: ${said} left this week.`;
      const out = await w.ask('talk me through how my money is looking for the rest of the week mate');
      expect(llm.replyCalls.length, out).toBeGreaterThan(0);
      if (good) expect(out).toContain(`${said} left this week`);
      else expect(out).not.toContain(`${said} left`);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('2. one week, one set of figures: the review, the breakdown, kind totals, the status and the model facts agree', () => {
  /** This week: a refund of an October purchase, an in-week part refund, an unmatched credit, an own move, a card payment. (Shops whose
   *  refunds the merchant library keys to themselves: it keys H&M and Zara both CLOTHES, so their refunds match across the two.) */
  const week = (st: UserState, mon: IsoDay, tue: IsoDay): void => {
    const t = (id: string, date: IsoDay, amount: number, description: string, more: Partial<Txn> = {}): Txn => ({ id, date, amount, description, type: 'card', account: 'acc_chase_cur', ...more });
    st.txns.push(
      t('x3_argos', '2026-10-20', -4500, 'ARGOS', { category: 'Shopping' }),
      t('x3_argos_r', mon, 4500, 'ARGOS REFUND', { type: 'refund', category: 'Shopping' }),
      t('x3_jl', mon, -6000, 'JOHN LEWIS', { category: 'Shopping' }),
      t('x3_jl_r', tue, 2000, 'JOHN LEWIS REFUND', { type: 'refund', category: 'Shopping' }),
      t('x3_wh_r', mon, 1500, 'WHSMITH REFUND', { type: 'refund', category: 'Shopping' }),
      t('x3_save_out', mon, -10000, 'TO SAVER', { type: 'transfer_own' }),
      t('x3_save_in', mon, 10000, 'FROM CURRENT', { type: 'transfer_own', account: 'acc_chase_sav' }),
      t('x3_card_out', tue, -5000, 'PLAID CREDIT CARD PAYMENT', { type: 'transfer_own', account: 'acc_plaid_chk' }),
      t('x3_card_in', tue, 5000, 'PAYMENT RECEIVED THANK YOU', { type: 'transfer_own', account: 'acc_plaid_cc', onCard: true }),
      t('x3_tesco', mon, -3240, 'TESCO STORES 3317', { category: 'Food' }),
      t('x3_pret', tue, -890, 'PRET A MANGER', { category: 'Food' }),
    );
  };

  it('every figure for the same week is the same figure everywhere', async () => {
    const w = await person();
    const s0 = w.snap();
    w.edit((st) => { st.txns = st.txns.filter((x) => x.date < s0.plan.countFrom); week(st, s0.plan.countFrom, s0.today); });
    await w.ask('spent 12 cash on lunch');
    expect(await w.ask('split £48 dinner with jay')).toMatch(/Shall I save it\?/);
    expect(await w.ask('yes')).toMatch(/Split saved/);
    const st = w.s(); const snap = w.snap(); const a = snap.analysis; const d = snap.day;
    const spent = d.spentBeforeToday + d.spentToday;
    const sp = spendingBetween(st, snap, snap.plan.countFrom, snap.today);
    // (The engine's week figure and the breakdown's net are one figure.)
    expect(sp.net).toBe(spent);
    expect(sp.back).toBe(4500 + 0); // (the Argos refund of an October purchase; the in-week John Lewis part refund is netted into shopping)
    const review = weekReview({
      plan: snap.plan, txns: a.txns, obligationTxnIds: obligationTxnIds(a),
      usualByCategory: Object.fromEntries(a.spending.map((s) => [s.category, s.weeklyAverage])), priorStreak: 0,
      nextPlan: planWeek({ incomes: a.incomes, obligations: a.obligations, goals: st.goals, today: addDays(snap.plan.weekStart, 7), usualWeek: snap.usualWeek }), goals: st.goals,
    });
    expect(review.spent).toBe(spent);
    const top = [...sp.everydayByCat.entries()].sort((x, y) => y[1] - x[1])[0] as [Category, number];
    expect(review.topCategory?.category).toBe(top[0]);
    expect(review.topCategory?.spent).toBe(top[1]);
    const text = weeklyReview(review);
    // (Review fix 4, L1: when the rounded spent and left would not add up to the week, the review says both to the penny: the same figure.)
    expect([`${money(spent)} of`, `${formatExact(spent)} of`].some((x) => text.includes(x)), text).toBe(true);
    // The status, the breakdown, the kind total and the model's facts say the same.
    expect(await w.ask('how am i doing')).toContain(`${money(spent)} of`);
    const where = await w.ask('where did my money go this week');
    expect(where, where).toMatch(either(top[1]));
    // (Terra test, 20 Nov 2026: the biggest line is said plainly first; after bills or rent, the biggest everyday kind.)
    expect(where).toMatch(new RegExp(`(?:the most went on|leaving out bills and rent, it was) ${top[0] === 'Shopping' ? 'shopping' : top[0].toLowerCase()}`, 'i'));
    const kind = top[0] === 'Shopping' ? 'shopping' : top[0].toLowerCase();
    expect(await w.ask(`how much did i spend on ${kind} this week`)).toMatch(either(top[1]));
    const facts = moneyFacts(st, snap).prompt as { spending: Record<string, { byCategory: Record<string, string> }> };
    expect(facts.spending.thisWeek.byCategory[top[0]]).toMatch(either(top[1]));
    expect(await w.ask('how much is left this week')).toContain(`${moneyLeft(d.remainingWeek)} left this week`);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('3. a shop is never a kind: "uber" is Uber\'s own payments, never all transport', () => {
  const BRANDS = ['uber', 'ubers', 'tesco', 'amazon', 'netflix', 'deliveroo', 'spotify', 'starbucks', 'pret', 'asos', 'trainline', 'just eat', 'lidl', 'aldi'];
  it('no kind word is a shop or brand', () => {
    for (const [w] of CATEGORY_WORDS) expect(BRANDS, w).not.toContain(w);
  });

  it('"how much did i spend on uber in october" is the Uber payments in October, said with the period', async () => {
    const w = await person();
    const out = await w.ask('how much did i spend on uber in october');
    expect(out).not.toMatch(/on transport/);
    const oct = w.snap().analysis.txns.filter((t) => t.date >= '2026-10-01' && t.date <= '2026-10-31' && t.amount < 0 && /^UBER\b/i.test(merchantName(t)));
    expect(oct.length).toBeGreaterThan(0);
    const sum = oct.reduce((s, t) => s - t.amount, 0);
    expect(out).toMatch(either(sum));
    expect(out).toMatch(/Uber in October/);
    // Tesco the same way; a shop they never paid gets the honest line, never a kind's total.
    const tesco = w.snap().analysis.txns.filter((t) => t.date >= '2026-10-01' && t.date <= '2026-10-31' && t.amount < 0 && /^TESCO\b/i.test(merchantName(t)));
    expect(await w.ask('how much did i spend at tesco last month')).toMatch(either(tesco.reduce((s, t) => s - t.amount, 0)));
    expect(await w.ask('how much did i spend at harrods in october')).toMatch(CANT);
    expect(await w.ask('how much on ubers last month')).not.toMatch(/on transport/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('4. the period asked is the period answered: never this week for another one', () => {
  it('spending in other periods, by code or the honest line, never this week\'s status', async () => {
    const w = await person();
    const cases: [string, RegExp][] = [
      ['how much have i spent this year', /spent this year so far/],
      ['how much did i spend 2 weeks ago', /spent the week of 26 Oct \(2 weeks ago\)/],
      ['how much did i spend over the weekend', /spent last weekend \(7 Nov to 8 Nov\)/],
      ['yes how much did i spend in october', /spent in October/],
      ['yes how much did i spend yesterday', /spent yesterday|Nothing spent yesterday/],
      ['ok how much did i spend last month', /spent last month/],
    ];
    for (const [q, want] of cases) {
      const out = await w.ask(q);
      expect(out, q).toMatch(want);
      expect(out, q).not.toMatch(WEEK_STATUS);
    }
    // ("2 weeks ago" is exactly the Monday-to-Sunday week it names.)
    const s = w.snap(); const from = addDays(s.plan.weekStart, -14);
    const two = spendingBetween(w.s(), s, from, addDays(from, 6));
    expect(await w.ask('how much did i spend 2 weeks ago')).toMatch(either(two.total));
  });

  it('"and the week before?" after last week is the week before that', async () => {
    const w = await person();
    expect(await w.ask('how much did i spend last week')).toMatch(/spent last week/);
    const out = await w.ask('and the week before?');
    expect(out).toMatch(/26 Oct/);
    expect(out).not.toMatch(WEEK_STATUS);
  });

  it('bills in another month are that month\'s; a bill question it cannot answer gets the honest line, never this week\'s bills', async () => {
    const w = await person();
    const dec = await w.ask('what bills have i got coming up in december');
    expect(dec).toMatch(/^Due in December:/);
    expect(dec).not.toMatch(/Coming out this week/);
    const school = await w.ask('is there anything due this month at school');
    expect(school).toMatch(CANT);
    expect(school).not.toMatch(/Coming out this week/);
  });

  it('"who pays me", "what money is coming in": the income Stash knows, locked in private mode; never the week\'s status', async () => {
    const w = await person();
    for (const q of ['who pays me', 'what money is coming in']) {
      const out = await w.ask(q);
      expect(out, q).toMatch(/ACME LTD: about £2,140 a month, next due Mon 30 Nov/);
      expect(out, q).not.toMatch(WEEK_STATUS);
    }
    const p = await person({ env: { PASSKEY_ENABLED: '1' }, private: true });
    const locked = await p.ask('who pays me');
    expect(locked).not.toMatch(/ACME|£2,140/);
    expect(locked).toMatch(/stash\.test/);
    const none = await person({ seed: false });
    // (Terra test, 20 Nov 2026: a launch-flow person, personaId 'bank'; a demo persona's own history shows its money in, seesMoneyIn.)
    none.edit((st) => { delete st.bank; st.moreBanks = []; st.profile.personaId = 'bank'; });
    expect(await none.ask('who pays me')).toMatch(/can't see money coming in without a bank linked/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('5. the lines a person reads add up to the total they read', () => {
  /** A deterministic random number source (mulberry32). */
  const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const CATS: Category[] = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Health', 'Other'];
  const SHOPS: Record<string, string> = { Food: 'TESCO', Transport: 'TFL TRAVEL', Shopping: 'ZARA', Entertainment: 'VUE CINEMA', Health: 'BOOTS', Other: 'POUNDLAND' };
  /** Every bullet's figure (money back negative: R8-16, it is written with no minus sign now) and the total the breakdown states. */
  const read = (out: string) => {
    const lines = [...out.matchAll(/^• (.*?) (-?)£([\d,.]+)$/gm)].map((m) => (m[2] || m[1] === 'Money back' ? -1 : 1) * pence(m[3]));
    const net = /(?:: |^)£([\d,.]+) in all\./m.exec(out);
    const more = /: £([\d,.]+) more came back than went out/.exec(out);
    return { sum: lines.reduce((s, v) => s + v, 0), total: net ? pence(net[1]) : more ? -pence(more[1]) : NaN, lines };
  };

  it('the reviewer\'s two: today with money back, and a month whose rounded lines sum to £1,380', async () => {
    const w = await person();
    const today = w.snap().today;
    w.edit((st) => {
      st.txns.push(
        { id: 'r_old', date: '2026-10-02', amount: -8800, description: 'ARGOS', type: 'card', category: 'Shopping', account: 'acc_chase_cur' },
        { id: 'r_back', date: today, amount: 8800, description: 'ARGOS REFUND', type: 'refund', category: 'Shopping', account: 'acc_chase_cur' },
        { id: 'r_food', date: today, amount: -8095, description: 'TESCO STORES', type: 'card', category: 'Food', account: 'acc_chase_cur' },
        { id: 'r_tfl', date: today, amount: -1251, description: 'TFL TRAVEL', type: 'card', category: 'Transport', account: 'acc_chase_cur' },
      );
    });
    const out = await w.ask('where did my money go today');
    const r = read(out);
    expect(r.lines.length).toBeGreaterThanOrEqual(3);
    expect(r.sum, out).toBe(r.total);
  });

  it('property: over 300 random payment sets, every breakdown and total adds up as displayed', async () => {
    const w = await person();
    const base = w.s();
    const keep = base.txns.filter((t) => !(t.date >= '2026-10-01' && t.date <= '2026-10-31'));
    const next = rng(20261118);
    let checked = 0;
    for (let run = 0; run < 300; run++) {
      const st = structuredClone(base);
      const extra: Txn[] = [];
      const n = 1 + Math.floor(next() * 14);
      for (let i = 0; i < n; i++) {
        const c = CATS[Math.floor(next() * CATS.length)];
        const day = `2026-10-${String(1 + Math.floor(next() * 28)).padStart(2, '0')}` as IsoDay;
        const amt = 1 + Math.floor(next() * (next() < 0.2 ? 60000 : 9000));
        extra.push({ id: `p${run}_${i}`, date: day, amount: -amt, description: `${SHOPS[c]} ${i}`, type: 'card', category: c, account: 'acc_chase_cur' });
        if (next() < 0.15) extra.push({ id: `p${run}_${i}_r`, date: '2026-10-29', amount: Math.max(1, Math.floor(amt * next())), description: `${SHOPS[c]} ${i} REFUND`, type: 'refund', category: c, account: 'acc_chase_cur' });
      }
      if (next() < 0.4) {
        const amt = 1 + Math.floor(next() * 20000);
        extra.push({ id: `p${run}_old`, date: '2026-09-20', amount: -amt, description: 'OLD SHOP', type: 'card', category: 'Shopping', account: 'acc_chase_cur' });
        extra.push({ id: `p${run}_old_r`, date: '2026-10-15', amount: Math.max(1, Math.floor(amt * (0.3 + next() * 0.7))), description: 'OLD SHOP REFUND', type: 'refund', category: 'Shopping', account: 'acc_chase_cur' });
      }
      st.txns = [...keep, ...extra];
      const snap = refresh(st, w.clock.now());
      const out = breakdownReply('where did my money go in october', st, snap)?.text ?? '';
      const r = read(out);
      if (!Number.isFinite(r.total)) continue;
      expect(r.sum, `run ${run}:\n${out}`).toBe(r.total);
      // (The period total says the same: spent less back is the net, as displayed.)
      const total = periodSpentReply('how much did i spend in october', st, snap)?.text ?? '';
      const parts = /\*(£[\d,.]+) spent, (£[\d,.]+) back: (£[\d,.]+) in all/.exec(total);
      if (parts) expect(pence(parts[1]) - pence(parts[2]), `run ${run}: ${total}`).toBe(pence(parts[3]));
      checked++;
    }
    expect(checked).toBeGreaterThan(250);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('6. "what can I spend at the shops": a place or purpose is where the money goes, not something else asked about', () => {
  const REVIEWER = [
    'what can i spend today at the shops', 'what can i spend in the pub tonight', 'what have i got left to spend today on lunch',
    'what have i got left to spend in the sales', 'how much do i have for the weekend', 'how much do i have for the day at work',
    'how much do i have this week on a date',
  ];
  const OURS = [
    'what can i spend at the cinema tonight', 'how much can i spend on a gift today', 'what can i spend tonight at the bar',
    'how much have i got left to spend today at work', 'how much do i have for the rest of the week', 'how much do i have for tonight',
    'what can i spend this weekend at the market', 'how much can i still spend this week on the kids', 'what have i got left to spend on my lunch break',
    'what can i spend in town today',
  ];
  it('the reviewer\'s seven and ten of our own get what can be spent (today, the week, or the weekend as the week\'s)', async () => {
    const w = await person();
    const d = w.snap().day;
    for (const q of [...REVIEWER, ...OURS]) {
      const out = await w.ask(q);
      expect(out, q).not.toMatch(CANT);
      if (/weekend/.test(q)) {
        expect(out, q).toMatch(/what's left of your week, which runs to Sun 15 Nov/);
        expect(out, q).toContain(`${moneyLeft(d.remainingWeek)} left this week`);
      } else if (/week/.test(q)) expect(out, q).toContain(`${moneyLeft(d.remainingWeek)} left this week`);
      else expect(out, q).toMatch(/to spend today/);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('7. a leading yes or no is applied once, then the rest is answered, then any open question is asked last', () => {
  const KINDS: [string, string][] = [['sam', 'amount_changed'], ['sam', 'p2p_in'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'],
    ['alex', 'large_one_off'], ['alex', 'missing_payment'], ['alex', 'p2p_out'], ['jay', 'maybe_refund']];
  const RESTS: [string, (out: string, txnsBefore: number, txnsAfter: number) => void][] = [
    ['what did october cost me', (out) => expect(out).toMatch(/spent in October/)],
    ['how much did i spend on my essay', (out) => expect(out).toMatch(/I can't work that one out/)],
    ['spent 5 on coffee', (out, b, a) => { expect(out).toMatch(/£5 on coffee/); expect(a).toBe(b + 1); }],
    ['pizza', (out) => expect(out).toMatch(/I'm not sure what you mean|Sorry, I'll ask that another way/)],
  ];
  async function open(p: string, kind: string) {
    const w = await chat({ persona: p, keepQuestions: true, llm: null, switches: SWITCHES });
    const st = w.s();
    for (const q of st.questions) if (q.status === 'asked') q.status = 'queued';
    const q = st.questions.find((x) => x.kind === kind)!;
    q.status = 'asked'; q.askedAt = w.clock.now().toISOString();
    w.store.put(st);
    await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
    w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
    return { w, q };
  }
  for (const [p, kind] of KINDS) {
    it(`${kind}: yes / no × a code question, a can't question, a spend, a bare word`, async () => {
      for (const yn of ['yes', 'no']) for (const [rest, check] of RESTS) {
        const { w, q } = await open(p, kind);
        const before = w.s().txns.length;
        const out = await w.say(`${yn} ${rest}`);
        const all = out.join('\n//\n');
        const label = `${kind} | ${yn} ${rest}:\n${all}`;
        // Nothing sent twice.
        expect(new Set(out).size, label).toBe(out.length);
        const now = w.s().questions.find((x) => x.id === q.id)!;
        const yesNo = !['p2p_in', 'p2p_out'].includes(kind);
        // Merge M4 (the design change, expectation changed): "yes pizza" / "no pizza" to a yes / no question is no clear yes or no: "pizza"
        // is neither filler nor a message the code reads with confidence. Nothing is applied, nothing logged; the question is asked again.
        // Merge M6 (MR3a findings 1, 5, the decided rule, expectation changed): "yes how much did i spend on my essay" (a question no code
        // answers) and "yes spent 5 on coffee" (a spend with no joiner after the yes) are no clear yes or no either: nothing applied,
        // nothing logged, the question asked again. Only a code-answered question ("what did october cost me") or a joined spend is (c).
        if (yesNo && rest !== 'what did october cost me') {
          expect(now.status, label).toBe('asked');
          expect(w.s().txns.length, label).toBe(before);
          expect(out.at(-1), label).toContain(q.prompt.split('\n')[0]);
          continue;
        }
        // The rest is never dropped.
        check(all, before, w.s().txns.length);
        if (yesNo && !(kind === 'variable_income' && yn === 'no')) {
          // A valid yes / no is applied once: the question is answered, never asked again in the same turn.
          expect(now.status, label).toBe('answered');
          expect(out.some((m) => m.includes(q.prompt.split('\n')[0])), label).toBe(false);
        } else {
          // Still open ("What is it?", or the "no" that asks how much): asked again, and LAST.
          expect(now.status, label).toBe('asked');
          expect(out.at(-1), label).toMatch(kind === 'variable_income' ? /How much a week should I plan on\?/ : new RegExp(q.prompt.split('\n')[0].replace(/[.*+?^${}()|[\]\\£]/g, '\\$&')));
        }
      }
    }, 120_000);
  }

  it('a split read-back + "yes <question>": the split is SAVED and the question answered; "no <question>": not saved, answered', async () => {
    for (const [yn, saved] of [['yes', 1], ['no', 0]] as const) for (const rest of ['how much did i spend in october', 'what did october cost me']) {
      const w = await person();
      await w.ask('split £60 dinner with jay');
      const before = (w.s().splits ?? []).length;
      const out = await w.ask(`${yn} ${rest}`);
      expect((w.s().splits ?? []).length - before, out).toBe(saved);
      expect(out, out).toMatch(/spent in October/);
      expect(out).not.toMatch(WEEK_STATUS);
      expect(out).not.toMatch(/Shall I save it\?/);
    }
  });

  it('a goal read-back + "yes <question>" starts the goal, "no <question>" drops it; the question is answered, the read-back not re-sent', async () => {
    for (const [yn, made] of [['yes', 1], ['no', 0]] as const) {
      const w = await person();
      const goals = w.s().goals.length;
      expect(await w.ask('new goal bike £500 by june')).toMatch(/Yes, start it/);
      const out = await w.ask(`${yn} how much did i spend in october`);
      expect(w.s().goals.length - goals, out).toBe(made);
      expect(out).toMatch(/spent in October/);
      expect(out).not.toMatch(/Yes, start it/);
      expect(w.s().flow, out).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('8. the honest line never suggests something that would get the honest line again', () => {
  const ASKS = [
    'when do i get paid in december', 'how much did i spend in december 2025 on my car', 'is there anything due this month at school',
    'how much did i spend at harrods this year', 'how much did i spend on my essay', 'how much did i spend on food at the party last weekend',
    'how did my salary compare 2 weeks ago', 'when is my pay coming in from my second job', 'how close am i to italy by train',
    'how much is in chase for my rent', 'how much did i spend on my car last month', 'what bills are due at work next week',
    'how much went on transport for my holiday in october', 'how much money came in from ebay last month', 'how much did i spend this year on presents',
  ];
  it('every suggestion, sent back, gets a real answer (never the line again)', async () => {
    const w = await person();
    let suggestions = 0;
    for (const q of ASKS) {
      const out = await w.ask(q);
      for (const m of out.matchAll(/ask "([^"]+)"/g)) {
        suggestions++;
        const back = await w.ask(m[1]);
        expect(back, `${q} -> ${m[1]}`).not.toMatch(CANT);
        expect(back, `${q} -> ${m[1]}`).not.toMatch(/I can't answer that exactly/);
      }
    }
    expect(suggestions).toBeGreaterThan(5);
  });

  it('"when do i get paid in december" and "how much did I spend in December 2025" are answered', async () => {
    const w = await person();
    expect(await w.ask('when do i get paid in december')).toMatch(/Pay due in December|Your pay is due/);
    const d25 = await w.ask('how much did I spend in December 2025');
    expect(d25).toMatch(/spent in December 2025/);
    const st = w.s(); const s = w.snap();
    expect(d25).toMatch(either(spendingBetween(st, s, '2025-12-01', '2025-12-31').total));
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('9. coverage notes: said wherever a bank did not cover the days, and never "only" for days after a bank was linked', () => {
  /** Chase's history starts 1 Oct; Plaid's earlier. */
  const laterChase = (st: UserState) => { let i = 0; for (const t of st.txns) t.account = t.date >= '2026-10-01' && i++ % 2 === 0 ? 'acc_chase_cur' : 'acc_plaid_chk'; };

  it('"am i spending more than i earn" says a month one bank did not cover', async () => {
    const w = await person();
    w.edit(laterChase);
    const out = await w.ask('am i spending more than i earn');
    expect(out).toMatch(/September/);
    expect(out).toMatch(/before 1 Oct, from Royal Bank of Plaid only/);
  });

  it('the "same days last month" comparison is left out when a bank starts after last month began', async () => {
    const w = await person();
    w.edit((st) => { let i = 0; for (const t of st.txns) t.account = t.date >= '2026-10-20' && i++ % 2 === 0 ? 'acc_chase_cur' : 'acc_plaid_chk'; });
    const out = await w.ask('how much have i spent on food this month');
    expect(out).toMatch(/on food this month/);
    expect(out).not.toMatch(/than the same days last month/);
  });

  it('a quiet bank (no payment yet since its link) never makes this week "from one bank only"', async () => {
    const w = await person();
    // Plaid was linked 7 days ago (the fixture) and its first payment is today: every day since the link is seen.
    const today = w.snap().today;
    w.edit((st) => {
      for (const t of st.txns) t.account = 'acc_chase_cur';
      st.txns.push({ id: 'q_plaid', date: today, amount: -1500, description: 'BOOTS', type: 'card', category: 'Health', account: 'acc_plaid_chk' });
    });
    for (const q of ['how much did i spend this week', 'where did my money go this week', 'how much did i spend on health this week']) {
      expect(await w.ask(q), q).not.toMatch(/only covers|from Chase only/);
    }
    // (Before the link, the bank's history did not reach: still said.)
    expect(await w.ask('how much did i spend in october')).toMatch(/from Chase only/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('kept for the record: the code answers above read only (no figure is invented)', () => {
  it('each new answer is a code answer with no model and stays one with a model (no follow-up needed)', async () => {
    const w = await person();
    const st = w.s(); const snap = w.snap(); const now = w.clock.now();
    for (const q of ['how much did i spend on uber in october', 'who pays me', 'when do i get paid in december', 'how much have i spent this year', 'what can i spend today at the shops']) {
      for (const m of [true, false]) expect(codeAnswer(q, st, snap, now, m), `${q} ${m}`).not.toBeNull();
    }
  });
});
