// Conversation push, review fix 4 (18 Nov 2026). A fourth review reproduced ten findings on feat/ahr-conversation-fix3 (e201f0a9). Each
// test here was written to fail on e201f0a9 and pass after. The principles: a locked topic (lock/privateMode.ts LOCKED_TOPICS: shop names
// and single payments, balances, income, the bank list) never goes out in plain chat in private mode; a person is never told two different
// figures for the same thing; a shop total holds only that shop's own spending in that period; nothing is saved or started on a yes the
// person takes back; a yes's own result is sent before anything that follows it.
//
// The fixture is the reviewer's (their scratch tests): refunds of an earlier and an in-week purchase, an unmatched credit, own-account and
// card transfers, two banks, Tesco Bank, Uber Eats / Trip, Amazon / Prime, Boots / Boots Opticians. "Today" is Tue 10 Nov 2026.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { cantLine } from '../src/brain/askAnswers';
import { FakeLlm } from '../src/brain/llm';
import type { IsoDay, Txn, UserState } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];

export async function person(o: { env?: Record<string, string>; private?: boolean; switches?: string[]; persona?: string; keepQuestions?: boolean; llm?: FakeLlm | null; seed?: boolean } = {}) {
  const w = await chat({ switches: o.switches ?? SWITCHES, llm: o.llm ?? null, ...(o.env || o.private ? { env: { ...(o.private ? { PASSKEY_ENABLED: '1' } : {}), ...(o.env ?? {}) } } : {}),
    ...(o.persona ? { persona: o.persona } : {}), ...(o.keepQuestions ? { keepQuestions: true } : {}) });
  w.deps.baseUrl = 'https://stash.test';
  const st = w.s();
  if (o.seed !== false) seedTwoBanksAndGoals(st, w.clock.now());
  if (o.private) st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() };
  refresh(st, w.clock.now());
  w.store.put(st);
  const step = () => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  const ask = async (text: string) => { step(); return (await w.say(text)).join('\n//\n'); };
  const asks = async (text: string) => { step(); return w.say(text); };
  const snap = () => refresh(w.s(), w.clock.now());
  const edit = (f: (st: UserState) => void) => { const s = w.s(); f(s); refresh(s, w.clock.now()); w.store.put(s); };
  return { ...w, ask, asks, snap, edit };
}

const t = (id: string, date: IsoDay, amount: number, description: string, more: Partial<Txn> = {}): Txn => ({ id, date, amount, description, type: 'card', account: 'acc_chase_cur', ...more });

/** The reviewer's fixture: `mon` is the week's first counted day, `tue` today. */
export function fixture(st: UserState, mon: IsoDay, tue: IsoDay): void {
  st.txns.push(
    t('r_zara', '2026-10-20', -4500, 'ZARA UK', { category: 'Shopping' }),
    t('r_zara_r', mon, 4500, 'ZARA REFUND', { type: 'refund', category: 'Shopping' }),
    t('r_hm', mon, -6000, 'H&M', { category: 'Shopping' }),
    t('r_hm_r', tue, 2000, 'H&M REFUND', { type: 'refund', category: 'Shopping' }),
    t('r_unm', mon, 1500, 'WHSMITH REFUND', { type: 'refund', category: 'Shopping' }),
    t('r_so', mon, -10000, 'TO SAVER', { type: 'transfer_own' }),
    t('r_si', mon, 10000, 'FROM CURRENT', { type: 'transfer_own', account: 'acc_chase_sav' }),
    t('r_cc_o', tue, -5000, 'PLAID CREDIT CARD PAYMENT', { type: 'transfer_own', account: 'acc_plaid_chk' }),
    t('r_cc_i', tue, 5000, 'PAYMENT RECEIVED THANK YOU', { type: 'transfer_own', account: 'acc_plaid_cc', onCard: true }),
    t('r_tesco', mon, -3249, 'TESCO STORES 3317', { category: 'Food' }),
    t('r_tbank', mon, -15000, 'TESCO BANK LOAN', { category: 'Bills' }),
    t('r_ubereats', mon, -2350, 'UBER EATS', { category: 'Food' }),
    t('r_ubertrip', tue, -1275, 'UBER TRIP', { category: 'Transport' }),
    t('r_amz', mon, -1999, 'AMAZON.CO.UK*2H7', { category: 'Shopping' }),
    t('r_prime', mon, -899, 'AMAZON PRIME', { category: 'Subscriptions' }),
    t('r_boots', tue, -650, 'BOOTS', { category: 'Health' }),
    t('r_bootsopt', tue, -12000, 'BOOTS OPTICIANS', { category: 'Health' }),
    t('r_pret', tue, -890, 'PRET A MANGER', { category: 'Food', account: 'acc_plaid_chk' }),
  );
}

/** A person with the reviewer's fixture in place of this week's seeded payments. */
export async function reviewed(o: Parameters<typeof person>[0] = {}) {
  const w = await person(o);
  const s0 = w.snap();
  w.edit((st) => { st.txns = st.txns.filter((x) => x.date < s0.plan.countFrom); fixture(st, s0.plan.countFrom, s0.today); });
  return w;
}

const LINK_LINE = /^That's private\. See it here: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/;

// ---------------------------------------------------------------------------------------------------------------------------------
describe('1 (C1). private mode: every code answer under its topic\'s lock', () => {
  it('the reviewer\'s two: a shop\'s total and its merchant lines go behind the link', async () => {
    const w = await reviewed({ private: true });
    for (const q of ['how much did i spend on uber this week', 'how much did i spend at tesco this week']) {
      const out = await w.asks(q);
      expect(out, q).toHaveLength(1);
      expect(out[0], q).toMatch(LINK_LINE);
      expect(out.join(' '), q).not.toMatch(/UBER|TESCO|£/);
    }
  });

  // Each answer kind, private mode on: locked (behind the link) or plain, as its topic says. `base`: what the branch's base (6328dd37, before
  // any code answer) sent for the same text in private mode, from a run of these texts on it: never a shop, income or balance in plain
  // chat, because it answered none of them (mostly the week's status instead).
  const TABLE: { kind: string; ask: string; before?: string; lock: 'locked' | 'plain'; base: string }[] = [
    { kind: 'shop, with a total', ask: 'how much did i spend on uber this week', lock: 'locked', base: `the week's status (plain)` },
    { kind: 'shop, nothing in the period', ask: 'how much did i spend at argos this week', lock: 'locked', base: `the week's status (plain)` },
    { kind: 'shop, a month', ask: 'what did amazon cost me in october', lock: 'locked', base: `"can't answer exactly" + the week's status (plain)` },
    { kind: 'a kind in a period', ask: 'how much did i spend on food last month', lock: 'plain', base: `the week's status (plain)` },
    { kind: 'where it went', ask: 'where did my money go last month', lock: 'plain', base: `"did you mean" the accounts` },
    { kind: 'all spending in a period', ask: 'how much did i spend last week', lock: 'plain', base: `the week's status (plain)` },
    { kind: 'today\'s total', ask: 'how much have i spent today', lock: 'plain', base: `today's amount (plain)` },
    { kind: 'what is left this week', ask: 'how much is left for the rest of the week', lock: 'plain', base: `the week's status (plain)` },
    { kind: 'what is left today', ask: 'what is left for tonight', lock: 'plain', base: `"can't answer exactly" + the week's status (plain)` },
    { kind: 'room for a place', ask: 'what can i spend at the shops today', lock: 'plain', base: `today's amount (plain)` },
    { kind: 'one goal', ask: 'how close am i to italy holiday', lock: 'plain', base: `not understood` },
    { kind: 'bills in a period', ask: 'what bills are due next week', lock: 'plain', base: `this week's bills (plain)` },
    { kind: 'bills before pay', ask: 'what bills are due before payday', lock: 'locked', base: `this week's bills (plain)` },
    { kind: 'pay days in a month', ask: 'when do i get paid in december', lock: 'locked', base: `"can't answer exactly" + the week's status (plain)` },
    { kind: 'pay day', ask: 'when do i get paid', lock: 'locked', base: `"can't answer exactly" + the week's status (plain)` },
    { kind: 'who pays me', ask: 'who pays me', lock: 'locked', base: `"can't answer exactly" + the week's status (plain)` },
    { kind: 'money in', ask: 'how much came in last month', lock: 'locked', base: `"can't answer exactly" + the week's status (plain)` },
    { kind: 'in vs out', ask: 'am i spending more than i earn', lock: 'locked', base: `"can't answer exactly" + the week's status (plain)` },
    { kind: 'which account has most', ask: 'which account has the most money', lock: 'locked', base: `"did you mean" the accounts` },
    { kind: 'a kind follow-up of a period', before: 'how much did i spend on food last month', ask: 'and the month before?', lock: 'plain', base: `not understood` },
  ];
  for (const row of TABLE) {
    it(`${row.kind}: "${row.ask}" -> ${row.lock} (base: ${row.base})`, async () => {
      const w = await reviewed({ private: true });
      if (row.before) await w.ask(row.before);
      const out = await w.asks(row.ask);
      expect(out.length, row.ask).toBeGreaterThan(0);
      if (row.lock === 'locked') for (const m of out) expect(m, row.ask).toMatch(LINK_LINE);
      else {
        expect(out[0], row.ask).not.toMatch(LINK_LINE);
        expect(out[0], row.ask).toMatch(/£\d|Nothing|on track|saved/);
        // (No shop or bank name in plain chat: the bank list is a locked topic too.)
        expect(out.join('\n'), row.ask).not.toMatch(/\b(?:Chase|Plaid|TESCO|UBER|BOOTS|AMAZON)\b/);
      }
    });
  }

  it('a figure for a period only one bank reaches back to: the note names no bank in private mode (and does outside it)', async () => {
    for (const priv of [true, false]) {
      const w = await reviewed({ private: priv });
      const out = await w.ask('where did my money go this month');
      expect(out, `private ${priv}`).toMatch(/That only covers what I can see: before 3 Nov/);
      if (priv) { expect(out).not.toMatch(/Chase|Plaid/); expect(out).toMatch(/from one of your banks only/); } else expect(out).toMatch(/from Chase only/);
    }
  });

  it('the honest line never suggests a bank by name in private mode', async () => {
    const w = await reviewed({ private: true });
    const line = cantLine('how much did i have in chase on my birthday', w.s(), w.snap(), false);
    expect(line).not.toMatch(/Chase/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
/** Twenty texts that say yes and then take it back (a no, a wait, a don't, a correction, a decline). None is a yes. */
const TAKE_BACKS = ['yes no wait', 'yes actually dont', 'yes actually no', 'yes hang on', 'yes hold on a sec', 'yes wait', 'yeah no',
  'yes nah', 'yes nope', 'yes dont', "yes don't do that", 'yes not yet', 'yes but no', 'yep actually wait', 'yes on second thoughts no',
  'yes no hold on', 'yeah erm no', 'ok actually not now', 'yes actually make it £40', 'yes sorry no'];
/** Clear cancels: a flow lets go (nothing saved); a set-up question stays open. */
const CANCELS = ['yes no cancel', 'yes actually cancel that', 'yes never mind', 'yes scrap that', 'yes forget it'];

/** A yes/no set-up question asked of a persona (the reviewer's f7 set-up), as the last message they got. */
async function setUpQuestion(persona: string, kind: string) {
  const w = await person({ persona, keepQuestions: true, seed: false });
  const st = w.s();
  for (const q of st.questions) if (q.status === 'asked') q.status = 'queued';
  const q = st.questions.find((x) => x.kind === kind)!;
  q.status = 'asked'; q.askedAt = w.clock.now().toISOString();
  w.store.put(st);
  await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
  return { w, q };
}
const counts = (st: UserState) => JSON.stringify({ t: st.txns.length, g: st.goals.length, s: (st.splits ?? []).length, r: (st.analysis?.rules ?? []).length, rules: (st.rules ?? []).length });

describe('2 (H1). a yes taken back in the same text is never applied', () => {
  for (const text of TAKE_BACKS) {
    it(`split read-back, "${text}": nothing saved or logged, no pay link, the read-back asked again`, async () => {
      const w = await person();
      await w.ask('split £48 dinner with jay');
      const before = counts(w.s());
      const out = await w.asks(text);
      expect(counts(w.s()), text).toBe(before);
      expect(out.join('\n'), text).not.toMatch(/Split saved|Pay me here|Got it, £48/);
      expect(out.at(-1), text).toMatch(/Shall I save it\?$/);
      expect(w.s().flow?.type, text).toBe('split');
    });
    it(`goal read-back, "${text}": the goal is not started, the read-back asked again`, async () => {
      const w = await person();
      await w.ask('save £300 for a bike by march');
      const goals = w.s().goals.length;
      const out = await w.asks(text);
      expect(w.s().goals.length, text).toBe(goals);
      expect(out.join('\n'), text).not.toMatch(/Bike is on/);
      expect(out.at(-1), text).toMatch(/Bike: £300 by 1 Mar[\s\S]*1 Yes, start it/);
      expect(w.s().flow?.type, text).toBe('goal');
    });
  }
  for (const text of CANCELS) {
    it(`a clear cancel, "${text}": the split and the goal let go, nothing saved`, async () => {
      const a = await person();
      await a.ask('split £48 dinner with jay');
      const before = counts(a.s());
      expect(await a.ask(text)).not.toMatch(/Split saved|Pay me here/);
      expect(counts(a.s())).toBe(before);
      expect(a.s().flow).toBeUndefined();
      const b = await person();
      await b.ask('save £300 for a bike by march');
      expect(await b.ask(text)).not.toMatch(/Bike is on/);
      expect(b.s().goals.some((g) => g.name === 'Bike')).toBe(false);
      expect(b.s().flow).toBeUndefined();
    });
  }
  const KINDS: [string, string][] = [['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'],
    ['alex', 'missing_payment'], ['jay', 'maybe_refund']];
  for (const [persona, kind] of KINDS) {
    it(`a yes/no set-up question (${kind}): none of the ${TAKE_BACKS.length + CANCELS.length} texts answers it; it is asked again, last`, async () => {
      for (const text of [...TAKE_BACKS, ...CANCELS]) {
        const { w, q } = await setUpQuestion(persona, kind);
        const before = counts(w.s());
        const out = await w.asks(text);
        const now = w.s().questions.find((x) => x.id === q.id)!;
        expect(now.status, `${kind} "${text}"`).toBe('asked');
        expect(counts(w.s()), `${kind} "${text}"`).toBe(before);
        expect(out.at(-1), `${kind} "${text}"`).toContain(q.prompt.split('\n')[0]);
      }
    });
  }
  it('a yes that stays a yes is still a yes ("yes please", "yes no problem", "yes actually yes")', async () => {
    for (const text of ['yes please', 'yes no problem', 'yes actually yes']) {
      const w = await person();
      await w.ask('split £48 dinner with jay');
      expect(await w.ask(text), text).toMatch(/Split saved/);
    }
  });
  it('a question after the take-back is answered, then the read-back asked again, last', async () => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const out = await w.asks('yes wait how much is left this week');
    expect(out[0]).toMatch(/left this week/);
    expect(out.at(-1)).toMatch(/Shall I save it\?$/);
    expect(w.s().splits ?? []).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('3 (H2). a shop\'s total is that shop only: no other business with its name, no bills, every part listed', () => {
  it('"tesco" is Tesco the shop: never the £150 Tesco Bank loan', async () => {
    const w = await reviewed();
    const out = await w.ask('how much did i spend at tesco this week');
    expect(out).toMatch(/^\*£32(?:\.49)? at Tesco this week so far\.\*/);
    expect(out).not.toMatch(/BANK|LOAN|£182/);
  });
  it('"boots" is Boots the chemist: never Boots Opticians; asked by name, Boots Opticians is its own', async () => {
    const w = await reviewed();
    const boots = await w.ask('how much at boots this week');
    expect(boots).toMatch(/^\*£6\.50 at Boots this week so far\.\*$/);
    expect(await w.ask('how much at boots opticians this week')).toMatch(/^\*£120 at Boots Opticians this week so far\.\*$/);
  });
  it('a word that names only a regular payment is that payment ("netflix")', async () => {
    const w = await person();
    expect(await w.ask('how much did netflix cost me this year')).toMatch(/at Netflix this year/);
  });
  it('a phone bill under the shop\'s name (TESCO MOBILE) and a pharmacy of the shop (BOOTS PHARMACY): the bill left out, the pharmacy listed', async () => {
    const w = await reviewed();
    const s0 = w.snap();
    w.edit((st) => st.txns.push(t('x_tm', s0.today, -1800, 'TESCO MOBILE', { category: 'Bills' }), t('x_bp', s0.today, -420, 'BOOTS PHARMACY', { category: 'Health' })));
    expect(await w.ask('how much at tesco this week')).not.toMatch(/MOBILE|£50|£182/);
    const boots = await w.ask('how much at boots this week');
    expect(boots).toMatch(/^\*£10\.70 at Boots this week so far\.\*/);
    expect(boots).toMatch(/• BOOTS £6\.50/);
    expect(boots).toMatch(/• BOOTS PHARMACY £4\.20/);
  });
  it('more than one merchant name in a total: the parts always listed, and they add up to it', async () => {
    const w = await reviewed();
    for (const q of ['how much did i spend on uber this week', 'how much at amazon this week']) {
      const out = await w.ask(q);
      const total = Number(/^\*£([\d.]+) at/.exec(out)![1]);
      const parts = [...out.matchAll(/• .+ £([\d.]+)$/gm)].map((m) => Number(m[1]));
      expect(parts.length, q).toBe(2);
      expect(Math.abs(parts.reduce((a, b) => a + b, 0) - total), q).toBeLessThan(0.005);
    }
  });
  it('a transfer or a payment to a person under the word is never the shop', async () => {
    const w = await reviewed();
    const s0 = w.snap();
    w.edit((st) => st.txns.push(t('x_tr', s0.today, -5000, 'TESCO SAVER', { type: 'transfer_own' })));
    expect(await w.ask('how much at tesco this week')).toMatch(/^\*£32(?:\.49)? at Tesco/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('4 (H3). a shop\'s total: its purchases in the period, less only the refunds of THOSE purchases that landed in it', () => {
  async function argos() {
    const w = await reviewed();
    const s0 = w.snap();
    w.edit((st) => st.txns.push(t('c_argos', '2026-10-20', -4500, 'ARGOS', { category: 'Shopping' }), t('c_argos_r', s0.plan.countFrom, 4500, 'ARGOS REFUND', { type: 'refund', category: 'Shopping' })));
    return w;
  }
  it('"argos in october": the £45 bought in October, though it came back in November', async () => {
    const w = await argos();
    expect(await w.ask('how much did i spend at argos in october')).toMatch(/^\*£45 at Argos in October\.\*/);
  });
  it('"argos this week": nothing bought, and the money back for October\'s purchase said on its own line', async () => {
    const w = await argos();
    const out = await w.ask('how much did i spend at argos this week');
    expect(out).toMatch(/^\*Nothing at Argos this week/);
    expect(out).toMatch(/Money back £45 for something bought there before\./);
  });
  it('H&M this week: £60 bought less its own £20 back = £40 (never Zara\'s refund)', async () => {
    const w = await reviewed();
    const out = await w.ask('how much did i spend at h&m this week');
    expect(out).toMatch(/^\*£40 at H&M this week so far\.\*/);
    expect(out).not.toMatch(/Money back/);
  });
  it('Zara in October: the £45 bought then (its refund landed in November); Zara this week: nothing bought, £45 back', async () => {
    const w = await reviewed();
    expect(await w.ask('how much did i spend at zara in october')).toMatch(/^\*£45 at Zara in October\.\*/);
    const wk = await w.ask('how much did i spend at zara this week');
    expect(wk).toMatch(/^\*Nothing at Zara this week/);
    expect(wk).toMatch(/Money back £45/);
  });
  it('a refund in the period of a purchase in the period nets into the shop\'s own line; a later refund does not', async () => {
    const w = await reviewed();
    const s0 = w.snap();
    w.edit((st) => st.txns.push(t('x_ar', s0.plan.countFrom, -3000, 'ARGOS', { category: 'Shopping' }), t('x_ar_r', s0.today, 1000, 'ARGOS REFUND', { type: 'refund', category: 'Shopping' })));
    expect(await w.ask('how much at argos this week')).toMatch(/^\*£20 at Argos this week so far\.\*$/);
  });
});

describe('8 (M1). a refund is matched to its own shop\'s purchase, never another shop sharing a kind', () => {
  it('Zara\'s refund is Zara\'s purchase, H&M\'s is H&M\'s', async () => {
    const w = await reviewed();
    const txns = w.snap().analysis.txns;
    expect(txns.find((x) => x.id === 'r_zara_r')?.refundOf).toBe('r_zara');
    expect(txns.find((x) => x.id === 'r_hm_r')?.refundOf).toBe('r_hm');
  });
  it('a refund from a shop never bought from is left unmatched, not netted into another shop of the kind', async () => {
    const { matchRefunds } = await import('../src/engine/refunds');
    const out = matchRefunds([t('p', '2026-11-01', -6000, 'H&M', { category: 'Shopping' }), t('r', '2026-11-03', 2000, 'ZARA REFUND', { type: 'refund', category: 'Shopping' })]);
    expect(out.find((x) => x.id === 'r')?.refundOf).toBeUndefined();
  });
  it('one brand under two names still matches ("AMZN MKTP UK" refund of an "AMAZON.CO.UK*2H7" purchase); same own name beats same first word', async () => {
    const { matchRefunds } = await import('../src/engine/refunds');
    const a = matchRefunds([t('p', '2026-11-01', -1999, 'AMAZON.CO.UK*2H7'), t('r', '2026-11-03', 1999, 'AMZN MKTP UK', { type: 'refund' })]);
    expect(a.find((x) => x.id === 'r')?.refundOf).toBe('p');
    const b = matchRefunds([t('p1', '2026-11-02', -12000, 'BOOTS OPTICIANS'), t('p2', '2026-11-01', -650, 'BOOTS'), t('r', '2026-11-03', 650, 'BOOTS REFUND', { type: 'refund' })]);
    expect(b.find((x) => x.id === 'r')?.refundOf).toBe('p2');
  });
  it('the breakdown: Zara\'s £45 is money back for October, H&M netted to £40 (+ Amazon £19.99 = Shopping £59.99)', async () => {
    const w = await reviewed();
    const out = await w.ask('where did my money go this week');
    expect(out).toMatch(/• Shopping £59\.99/);
    expect(out).toMatch(/• Money back -£45/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('5 (H4). a relative day is read as itself, cold and after every kind of answer, with or without a model', () => {
  // (Today is Tue 10 Nov.)
  const DAYS: [string, RegExp][] = [
    ['the day before yesterday', /Sun 8 Nov/], ['2 days ago', /Sun 8 Nov/], ['two days ago', /Sun 8 Nov/], ['a couple of days ago', /Sun 8 Nov/],
    ['three days ago', /Sat 7 Nov/], ['4 days ago', /Fri 6 Nov/], ['yesterday', /yesterday|Mon 9 Nov/], ['today', /today/],
  ];
  const BEFORE = ['', 'how much did i spend today', 'how much did i spend yesterday', 'how much did i spend this week', 'how much did i spend last month',
    'how much did i spend on food last month', 'where did my money go this week', 'how much did i spend 3 days ago', 'how close am i to italy holiday'];
  for (const llm of [false, true]) {
    for (const before of BEFORE) {
      it(`${llm ? 'with a model' : 'rules only'}, after "${before || '(nothing)'}"`, async () => {
        for (const [phrase, want] of DAYS) {
          const w = await reviewed(llm ? { llm: new FakeLlm({ classify: null, reply: 'MODEL' }) } : {});
          if (before) await w.ask(before);
          const out = await w.ask(`how much did i spend ${phrase}`);
          expect(out, `${before} -> ${phrase}`).toMatch(want);
          if (!/yesterday|today/.test(phrase)) expect(out, `${before} -> ${phrase}`).not.toMatch(/yesterday|today|MODEL/);
        }
      });
    }
  }
  it('"and the day before?" still steps back from the last day asked about', async () => {
    const w = await reviewed();
    await w.ask('how much did i spend 3 days ago');
    expect(await w.ask('and the day before?')).toMatch(/Fri 6 Nov/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('6 (H5). a kind\'s figure is the breakdown\'s, on every path, plan switch on (with and without a saved plan) and off', () => {
  const KINDS: [string, string][] = [['shopping', 'Shopping'], ['food', 'Food'], ['transport', 'Transport'], ['health', 'Health']];
  const PATHS = (k: string) => [`how much did i spend on ${k} this week`, `how's ${k}`, `how much have i spent on ${k} so far this week`, `what have i spent on ${k} this week`];
  const pounds = (s: string) => Number(s.replace(/[£,]/g, ''));
  for (const mode of ['plan switch off', 'plan switch on, no plan', 'plan switch on, plan saved'] as const) {
    it(`${mode}: every kind, every path`, async () => {
      const w = await reviewed(mode === 'plan switch off' ? { switches: DEMO_SWITCHES } : {});
      if (mode === 'plan switch on, plan saved') { await w.ask('build my budget from my spending'); await w.ask('yes'); expect(w.s().categoryPlan).toBeTruthy(); }
      const breakdown = await w.ask('where did my money go this week');
      const back = pounds(/• Money back -(£[\d.,]+)/.exec(breakdown)![1]);
      expect(back).toBe(45);
      const own = new Set((w.s().categoryPlan?.targets ?? []).map((x) => x.category as string));
      let checked = 0;
      for (const [k, cat] of KINDS) {
        const line = new RegExp(`• ${cat} (£[\\d.,]+)`).exec(breakdown);
        const want = line ? Math.round(pounds(line[1])) : 0;
        for (const q of PATHS(k)) {
          const out = await w.ask(q);
          if (mode === 'plan switch on, plan saved' && !own.has(cat)) continue; // (a kind counted with others in "everything else": that group's figure)
          if (/^I'm not sure|^I can't answer/.test(out)) continue; // (a path this mode does not answer: never a figure, so never a second one)
          const got = /£([\d,]+(?:\.\d\d)?)/.exec(out);
          expect(got, `${mode}: "${q}" -> ${out}`).toBeTruthy();
          expect(Math.round(pounds(got![1])), `${mode}: "${q}" -> ${out}`).toBe(want);
          checked++;
          // (Shopping's £45 money back is for Zara bought in October: said beside the figure, never netted into it.)
          if (cat === 'Shopping') expect(out, `${mode}: "${q}"`).toMatch(/£45 came back/);
          else expect(out, `${mode}: "${q}"`).not.toMatch(/came back/);
        }
      }
      expect(checked, mode).toBeGreaterThanOrEqual(mode === 'plan switch on, plan saved' ? 2 : 8);
    });
  }
  it('spentByPlanCategory keeps a refund of an earlier purchase out of the kind, and gives it as money back', async () => {
    const { spentAndBackByPlanCategory } = await import('../src/engine/categoryPlan');
    const txns = [t('a', '2026-10-20', -4500, 'ARGOS', { category: 'Shopping' }), t('ar', '2026-11-09', 4500, 'ARGOS REFUND', { type: 'refund', category: 'Shopping', refundOf: 'a' }),
      t('b', '2026-11-09', -6000, 'JOHN LEWIS', { category: 'Shopping' }), t('br', '2026-11-10', 2000, 'JOHN LEWIS REFUND', { type: 'refund', category: 'Shopping', refundOf: 'b' })];
    const r = spentAndBackByPlanCategory({ targets: [{ category: 'Shopping', weeklyMinor: 0 }] }, txns, new Set(), '2026-11-09', '2026-11-10');
    expect(r.spent.get('Shopping')).toBe(4000);
    expect(r.back.get('Shopping')).toBe(4500);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('7 (H6). a yes\'s own result goes first; only the question that follows it waits, asked last', () => {
  const RESTS: [string, RegExp][] = [['and £12 lunch', /£12 on lunch/], ['who pays me', /coming in|That's private/], ['how much is left this week', /left this week/],
    ['spent 5 on coffee', /£5 on coffee/], ['what did october cost me', /spent in October/]];
  for (const priv of [false, true]) {
    for (const [rest, want] of RESTS) {
      it(`${priv ? 'private mode, ' : ''}split read-back + "yes ${rest}": saved, the forward message next, the rest, then the pay-back question last`, async () => {
        const w = await person({ private: priv });
        await w.ask('split £48 dinner with jay');
        const out = await w.asks(`yes ${rest}`);
        const label = out.join('\n//\n');
        expect(out[0], label).toMatch(/^Got it, £48 on dinner\. .*Split saved: Jay owes you £24\. Forward the next message to Jay\.$/);
        expect(out[1], label).toMatch(/^Dinner, £24\. Pay me here: /);
        expect(out.slice(2, -1).join('\n'), label).toMatch(want);
        expect(out.at(-1), label).toMatch(/^How should people pay you back\?/);
        expect(out.filter((m) => /How should people pay you back/.test(m)), label).toHaveLength(1);
        expect(w.s().splits ?? [], label).toHaveLength(1);
      });
    }
  }
  it('figures in a later message include everything done before it: the lunch after the dinner says the day as it now is', async () => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const out = await w.asks('yes and £12 lunch');
    const overs = out.map((m) => /£(\d+) over today's/.exec(m)?.[1]).filter(Boolean).map(Number);
    expect(overs).toEqual([10, 22]); // (the dinner, then the lunch on top of it: the last figure said is the day as it is)
  });
  it('a goal read-back + "yes and £12 lunch": the goal\'s result first, then the lunch', async () => {
    const w = await person();
    await w.ask('save £300 for a bike by march');
    const out = await w.asks('yes and £12 lunch');
    expect(out[0]).toMatch(/Bike is on/);
    expect(out[1]).toMatch(/£12 on lunch/);
  });
  it('a plain yes is unchanged: one message saved + question, then the forward message', async () => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    const out = await w.asks('yes');
    expect(out).toHaveLength(2);
    expect(out[0]).toMatch(/Split saved: .* How should people pay you back\?/);
    expect(out[1]).toMatch(/^Dinner, £24\. Pay me here/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('9 (M2). a leading yes / no is dropped only before a plain question, never from a statement', () => {
  const STATEMENTS = ['no money left this week lol', 'no money left this month', 'nah money left this week is gone', 'no left this week', 'yes money left this week haha',
    'nope spent this week', 'no spent today lol'];
  const QUESTIONS: [string, RegExp][] = [['yes how much did i spend in october', /spent in October/], ['no how much is left this week', /left this week|over/],
    ['yeah what did october cost me', /spent in October/], ['no money left this week?', /left this week|over/], ['ok how much did i spend last week', /spent last week|£\d/]];
  it('statements: no figure read from what is left after the no', async () => {
    for (const s of STATEMENTS) {
      const w = await reviewed();
      const out = await w.ask(s);
      expect(out, s).not.toMatch(/£\d+(?:\.\d\d)? left this (?:week|month)|left this week|over\.\*|spent this week\*|spent today\*|\*£\d+ of £\d+ spent\*/);
    }
  });
  it('questions after a yes / no / ok are still answered', async () => {
    for (const [q, want] of QUESTIONS) {
      const w = await reviewed();
      expect(await w.ask(q), q).toMatch(want);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('10 (L1). the review\'s spent and left add up to the week\'s amount', () => {
  const review = async (budget: number, spent: number) => {
    const { weeklyReview } = await import('../src/copy/messages');
    return weeklyReview({ weekStart: '2026-11-02', weekEnd: '2026-11-08', budget, spent, left: budget - spent, underBudget: spent <= budget, streak: spent <= budget ? 1 : 0,
      next: { weekStart: '2026-11-09', weekEnd: '2026-11-15', available: 16200, income: 0, bills: 0, goals: 0 } as never, billsNextWeek: [], goalProgress: [] });
  };
  it('£112.40 of £162: said to the penny, £112.40 and £49.60, which add up (never "£112 of £162 🎉 £49 left")', async () => {
    const out = await review(16200, 11240);
    expect(out).toMatch(/\*£112\.40 of £162\* 🎉 £49\.60 left/);
  });
  it('whole figures that add up stay whole: £112 of £162, £50 left', async () => {
    expect(await review(16200, 11200)).toMatch(/\*£112 of £162\* 🎉 £50 left/);
  });
  it('over: spent less the week is the over figure said', async () => {
    expect(await review(16200, 17050)).toMatch(/\*£170\.50 of £162\*\. £8\.50 over/);
    expect(await review(16200, 17200)).toMatch(/\*£172 of £162\*\. £10 over/);
  });
});

describe('10 (L2, L3). periods the week\'s status was given for: answered by code, or the honest line; never this week\'s status', () => {
  // (Today is Tue 10 Nov 2026; the week runs from Mon 9 Nov.)
  const WEEK_STATUS = /of £\d+ spent\* this week|spent\* this week/;
  const ANSWERED: [string, RegExp][] = [
    ['how much did i spend this fortnight', /spent in the last 14 days/],
    ['how much did i spend this tax year', /spent this tax year so far \(from 6 Apr 2026\)/],
    ['how much did i spend last tax year', /spent last tax year \(6 Apr 2025 to 5 Apr 2026\)/],
    ['how much have i spent since christmas', /spent since Christmas \(25 Dec 2025\)/],
    ['how much did i spend in q3', /spent in Q3 \(Jul to Sep\)/],
    ['how much did i spend in q4', /spent in Q4 \(Oct to Dec\) so far/],
    ['how much did i spend over halloween', /spent on Halloween \(Sat 31 Oct\)/],
    ['how much did i spend in 2025', /spent in 2025/],
    ['how much did i spend the week before christmas', /spent the week before Christmas \(18 Dec to 24 Dec 2025\)/],
    ['what bills are due the week after next', /the week after next \(23 Nov to 29 Nov\)/],
    ['where did my money go in q3', /Where your money went in Q3/],
    ['how much did i spend on food this fortnight', /on food in the last 14 days/],
  ];
  for (const [q, want] of ANSWERED) {
    it(`"${q}"`, async () => {
      const w = await reviewed();
      const out = await w.ask(q);
      expect(out, q).toMatch(want);
      expect(out, q).not.toMatch(WEEK_STATUS);
    });
  }
  it('the week after next (spending): Stash can\'t see future spending, and offers the bills due then', async () => {
    const w = await reviewed();
    const out = await w.ask('how much will i spend the week after next');
    expect(out).toMatch(/^I can't see spending that hasn't happened yet/);
    expect(out).toMatch(/ask "what bills are due the week after next"/);
    expect(out).not.toMatch(WEEK_STATUS);
  });
  it('L3: "the week before christmas" after another question is that week, never one worked out from the last question', async () => {
    const w = await reviewed();
    await w.ask('how much did i spend last week');
    const out = await w.ask('how much did i spend the week before christmas');
    expect(out).toMatch(/18 Dec to 24 Dec 2025/);
    expect(out).not.toMatch(/weeks ago|last week/);
  });
  it('"this tax year" is a period, never a tax-advice refusal; tax advice is still refused', async () => {
    const w = await reviewed();
    expect(await w.ask('how much did i spend this tax year')).not.toMatch(/can't advise/);
    expect(await w.ask('should i pay less tax this tax year')).toMatch(/can't advise/);
  });
});

describe('10 (L4). "and before that?" steps back; a shop answer can be followed by a period', () => {
  it('"and before that?" / "and the one before?" after a week, a month and a day', async () => {
    const w = await reviewed();
    await w.ask('how much did i spend last week');
    expect(await w.ask('and before that?')).toMatch(/the week of 26 Oct \(2 weeks ago\)/);
    expect(await w.ask('and the one before?')).toMatch(/the week of 19 Oct \(3 weeks ago\)/);
    await w.ask('how much did i spend last month');
    expect(await w.ask('and before that?')).toMatch(/in September/);
    await w.ask('how much did i spend yesterday');
    expect(await w.ask('and the one before?')).toMatch(/Sun 8 Nov/);
  });
  it('a shop answer then "and the month before?" / "and last week?": the same shop for that period', async () => {
    const w = await reviewed();
    await w.ask('how much did i spend on uber this month');
    expect(await w.ask('and the month before?')).toMatch(/at Uber last month \(October\)/);
    await w.ask('how much did i spend at tesco this week');
    expect(await w.ask('and last week?')).toMatch(/at Tesco last week/);
  });
});

describe('10 (L5, L6). "no yes" asks again; "no £30" is a no, never "£30 on no"', () => {
  it('"no yes" to a "What is it?" question and to a goal read-back: asked again, nothing applied', async () => {
    const { w, q } = await setUpQuestion('sam', 'p2p_in');
    const out = await w.asks('no yes');
    expect(w.s().questions.find((x) => x.id === q.id)!.status).toBe('asked');
    expect(out.at(-1)).toContain(q.prompt.split('\n')[0]);
    const g = await person();
    await g.ask('save £300 for a bike by march');
    const out2 = await g.asks('no yes');
    expect(out2.at(-1)).toMatch(/1 Yes, start it/);
    expect(g.s().goals.some((x) => x.name === 'Bike')).toBe(false);
    expect(g.s().flow?.type).toBe('goal');
  });
  it('"no £30" after a split read-back, a goal read-back and a yes/no question: declined, nothing logged', async () => {
    for (const setup of ['split £48 dinner with jay', 'save £300 for a bike by march']) {
      const w = await person();
      await w.ask(setup);
      const n = w.s().txns.length;
      const out = await w.ask('no £30');
      expect(out, setup).not.toMatch(/£30 on no|Got it, £30/);
      expect(w.s().txns.length, setup).toBe(n);
      expect(w.s().flow, setup).toBeUndefined();
    }
    const { w } = await setUpQuestion('alex', 'large_one_off');
    const n = w.s().txns.length;
    expect(await w.ask('no £30')).not.toMatch(/£30 on no/);
    expect(w.s().txns.length).toBe(n);
  });
  it('"no £30" to a "What is it?" question: no answer, asked again, nothing logged', async () => {
    const { w, q } = await setUpQuestion('sam', 'p2p_in');
    const n = w.s().txns.length;
    const out = await w.asks('no £30');
    expect(w.s().txns.length).toBe(n);
    expect(out.at(-1)).toContain(q.prompt.split('\n')[0]);
  });
  it('"no spent £30 on lunch" is still the no, then the spend', async () => {
    const w = await person();
    await w.ask('split £48 dinner with jay');
    expect(await w.ask('no spent £30 on lunch')).toMatch(/haven't split it[\s\S]*£30 on lunch/);
  });
});
