// Owner, 3 Dec 2026 (their own account, live): the only money coming in was from family, at no fixed time. Every payer was held as
// uncertain, so the week was planned at £0, "when do i get paid" said "I can't see a regular pay coming in yet", and sign-up asked "Is
// there money I'm missing?", whose yes changed nothing. With PEOPLE_MONEY_ENABLED=1 there is ONE question about the money people send,
// and a yes plans the week on a quiet month of it (engine/income.ts PEOPLE_MONEY_RULE, brain/peopleMoney.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { advanceTo } from '../src/scheduler/scheduler';
import { analyse } from '../src/engine/analyse';
import { matchFreeText } from '../src/engine/answers';
import { PEOPLE_MONEY_KEY, peopleMoneyMonthly } from '../src/engine/income';
import type { AnswerRule, Deps, OutboundMessage, Question, Txn } from '../src/types';
import type { LinkedBank } from '../src/bank/types';

afterEach(() => vi.unstubAllEnvs());

const TODAY = '2026-12-03';
let n = 0;
const tx = (date: string, pounds: number, description: string, type: Txn['type'] = 'card'): Txn =>
  ({ id: `t${++n}`, date, amount: Math.round(pounds * 100), description, type, account: 'a1' } as Txn);
const from = (date: string, pounds: number, who: string) => tx(date, pounds, who, 'faster_payment');

/** Everyday spending and a few subscriptions over September to November. */
function spending(): Txn[] {
  const t: Txn[] = [];
  for (const m of ['09', '10', '11']) {
    t.push(tx(`2026-${m}-28`, -90, 'ANTHROPIC CLAUDE SUBSCRIPTION'), tx(`2026-${m}-29`, -9.99, 'HBO MAX'), tx(`2026-${m}-29`, -8, 'LYCA MOBILE'));
    for (let d = 1; d <= 28; d++) t.push(tx(`2026-${m}-${String(d).padStart(2, '0')}`, -(8 + ((d * 7) % 30)), d % 3 ? 'TESCO STORES' : 'COSTCO'));
    t.push(tx(`2026-${m}-15`, -50, 'JUNAID DIKKO', 'faster_payment'));
  }
  t.push(tx('2026-12-01', -12, 'TESCO STORES'), tx('2026-12-02', -22, 'COSTCO'));
  return t;
}
/**
 * Money from people only: family at no fixed time (£750 in September, £700 in October and November), one gift of £300 in October, and a
 * friend who is paid £50 a month and sends some of it back. Their quiet month from people who only send is £700.
 */
function history(): Txn[] {
  return [
    from('2026-09-10', 500, 'A USMAN'), from('2026-09-25', 250, 'A USMAN'),
    from('2026-10-05', 400, 'A USMAN'), from('2026-10-27', 300, 'A USMAN'), from('2026-10-21', 300, 'C HUA'),
    from('2026-11-09', 300, 'A USMAN'), from('2026-11-27', 400, 'ABBA USMAN'),
    from('2026-10-22', 70, 'JUNAID DIKKO'), from('2026-11-14', 35, 'JUNAID DIKKO'), from('2026-11-21', 30, 'JUNAID DIKKO'),
    ...spending(),
  ];
}
const YES: AnswerRule = { key: PEOPLE_MONEY_KEY, meaning: 'income', direction: 'in' };
const NO: AnswerRule = { key: PEOPLE_MONEY_KEY, meaning: 'ignore', direction: 'in' };
const read = (txns: Txn[], rules: AnswerRule[] = [], on = true, prior: Question[] = []) =>
  analyse({ txns, asOf: TODAY, rules, prior, ...(on ? { peopleMoney: true } : {}) });
const people = (a: ReturnType<typeof read>) => a.questions.find((q) => q.kind === 'people_in');
const askedAbout = (a: ReturnType<typeof read>) => a.questions.filter((q) => q.kind === 'p2p_in' && q.status === 'queued').map((q) => q.subjectId).sort();

describe('the engine: money from people, asked about and planned together', () => {
  it('switch unset: one question per person, nothing counted, and no stream is marked', () => {
    const a = read(history(), [], false);
    expect(people(a)).toBeUndefined();
    expect(askedAbout(a)).toEqual(['A USMAN', 'ABBA USMAN', 'C HUA', 'JUNAID DIKKO']);
    expect(a.incomes.some((s) => s.counted || s.people)).toBe(false);
  });

  it('switch unset: an answer already given is not read', () => {
    const a = read(history(), [YES], false);
    expect(a.incomes.some((s) => s.counted)).toBe(false);
  });

  it('on: ONE question for the people who only send, with the quiet month; a friend they pay keeps their own question', () => {
    const a = read(history());
    const q = people(a)!;
    expect(q.prompt).toBe('People like A Usman send you money. Want me to plan your week on about £700 a month from them?');
    expect(q.options.map((o) => `${o.key} ${o.label}`)).toEqual(['1 Yes, plan with it', '2 No']);
    expect(askedAbout(a)).toEqual(['JUNAID DIKKO']);
    expect(a.questions.filter((x) => x.status === 'queued')[0].kind).toBe('people_in'); // it is asked before any other
    expect(a.incomes.filter((s) => s.people).map((s) => s.key).sort()).toEqual(['A USMAN', 'ABBA USMAN', 'C HUA']);
    expect(a.incomes.some((s) => s.counted)).toBe(false); // nothing is counted on seeing it: only on a yes
  });

  it('one person only: named as that person', () => {
    const a = read(history().filter((t) => !/ABBA|HUA/.test(t.description)));
    expect(people(a)!.prompt).toMatch(/^A Usman sends you money\. Want me to plan your week on about £\d+ a month from them\?$/);
  });

  it('a yes counts them on the quiet month together; a gift or a good month never lifts it', () => {
    const a = read(history(), [YES]);
    const counted = a.incomes.filter((s) => s.counted);
    expect(counted.map((s) => s.key).sort()).toEqual(['A USMAN', 'ABBA USMAN', 'C HUA']);
    const weekly = counted.reduce((sum, s) => sum + s.weeklyEstimate, 0);
    expect(Math.abs(weekly - Math.round((70000 * 12) / 52))).toBeLessThanOrEqual(2); // £700 a month, in pence a week
    expect(peopleMoneyMonthly(a.txns, a.incomes, TODAY)).toBe(70000);
    expect(people(a)).toBeUndefined();
    expect(a.incomes.find((s) => s.key === 'JUNAID DIKKO')).toMatchObject({ counted: false, status: 'needs_answer' });
    // A much better month changes nothing: the plan is the low month, not the average.
    const better = read([...history(), from('2026-10-28', 2000, 'A USMAN')], [YES]);
    expect(peopleMoneyMonthly(better.txns, better.incomes, TODAY)).toBe(70000);
  });

  it('the last three full months say it: an old quiet month does not hold the plan down (live, the owner: £18 and £280 in June and July)', () => {
    const older = [from('2026-06-25', 18, 'A USMAN'), from('2026-07-21', 280, 'A USMAN'), from('2026-08-28', 805, 'A USMAN'), tx('2026-06-01', -5, 'TESCO STORES')];
    const asked = read([...history(), ...older]);
    expect(people(asked)!.prompt).toContain('about £700 a month');
    const a = read([...history(), ...older], [YES]);
    expect(peopleMoneyMonthly(a.txns, a.incomes, TODAY)).toBe(70000);
    const weekly = a.incomes.filter((s) => s.counted).reduce((sum, s) => sum + s.weeklyEstimate, 0);
    expect(Math.abs(weekly - Math.round((70000 * 12) / 52))).toBeLessThanOrEqual(2);
  });

  it('only two full months to go by: half of the lower one', () => {
    const a = read(history().filter((t) => t.date >= '2026-10-01'));
    expect(people(a)!.prompt).toContain('about £350 a month');
  });

  it('an answer about one person wins over the answer about people together', () => {
    const a = read(history(), [YES, { key: 'C HUA', meaning: 'payback', direction: 'in' }]);
    expect(a.incomes.find((s) => s.key === 'C HUA')).toMatchObject({ counted: false, status: 'excluded' });
    expect(a.incomes.filter((s) => s.counted).map((s) => s.key).sort()).toEqual(['A USMAN', 'ABBA USMAN']);
  });

  it('a no: nothing is counted, it is not asked again, and the people are asked about one by one as before', () => {
    const a = read(history(), [NO]);
    expect(people(a)).toBeUndefined();
    expect(a.incomes.some((s) => s.counted)).toBe(false);
    expect(askedAbout(a)).toEqual(['A USMAN', 'ABBA USMAN', 'C HUA', 'JUNAID DIKKO']);
  });

  it('let go unanswered: the people are asked about one by one again', () => {
    const first = read(history());
    const a = read(history(), [], true, first.questions.map((q) => (q.kind === 'people_in' ? { ...q, status: 'skipped' as const } : q)));
    expect(a.questions.find((q) => q.kind === 'people_in')?.status).toBe('skipped');
    expect(askedAbout(a)).toEqual(['A USMAN', 'ABBA USMAN', 'C HUA', 'JUNAID DIKKO']);
  });

  it('not asked when counted pay is the bigger part: the usual question per person stays', () => {
    const salary = ['09', '10', '11'].map((m) => tx(`2026-${m}-25`, 2400, 'ACME LTD SALARY', 'bacs'));
    const a = read([...history(), ...salary]);
    expect(a.incomes.some((s) => s.counted && s.kind === 'salary')).toBe(true);
    expect(people(a)).toBeUndefined();
    expect(askedAbout(a)).toEqual(['A USMAN', 'ABBA USMAN', 'C HUA', 'JUNAID DIKKO']);
  });

  it('not asked with no full month to go by, or when a month had nothing', () => {
    expect(people(read(history().filter((t) => t.date >= '2026-11-10')))).toBeUndefined();
    expect(people(read(history().filter((t) => t.amount < 0 || !t.date.startsWith('2026-10'))))).toBeUndefined();
  });

  it('reads the answer in their own words; a gift, paying back or "dunno" never plans the week on it', () => {
    const q = people(read(history()))!;
    for (const yes of ['yes', 'yeah', '1', 'yes plan with it', "that's my allowance", 'its what i live on']) expect(matchFreeText(q, yes), yes).toEqual({ optionKey: '1' });
    for (const no of ['no', 'nah', '2', "it's a gift", 'they were paying me back', "don't count it", 'not regular']) expect(matchFreeText(q, no), no).toEqual({ optionKey: '2' });
    for (const unclear of ['dunno', 'not sure', 'maybe']) expect(matchFreeText(q, unclear), unclear).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The chat
// ---------------------------------------------------------------------------

function expectClean(m: { kind: OutboundMessage['kind']; text: string }): void {
  expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
  expect(m.text, m.kind).not.toMatch(/[—–]/);
  expect(m.text.split('?').length - 1, m.text).toBeLessThanOrEqual(1);
}

/** Someone links a bank on Thursday 3 Dec whose only money in is from people. `on`: PEOPLE_MONEY_ENABLED. */
async function signUp(on: boolean) {
  for (const [k, v] of Object.entries({ CORE_THREE_ENABLED: '1', SAFE_TO_SPEND_ENABLED: '1', ...(on ? { PEOPLE_MONEY_ENABLED: '1' } : {}) })) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock(`${TODAY}T12:00:00Z`);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const linked: LinkedBank = { provider: 'truelayer', institution: 'Chase', currency: 'GBP', accounts: [{ id: 'a1', type: 'TRANSACTION', name: 'Current', balance: 40000, currency: 'GBP' }] as never, txns: history(), ownNames: [] };
  await completeLink(deps, store.require(userId), linked, {});
  const s = () => store.require(userId);
  const reply = async (text: string) => {
    const k = s().outbox.length;
    await handleInbound(deps, { userId, text, channel: 'simulator' });
    return s().outbox.slice(k);
  };
  const to = async (day: string, hhmm: string) => {
    const k = s().outbox.length;
    await advanceTo(deps, londonAt(day, hhmm), { everyday: false });
    return s().outbox.slice(k);
  };
  return { s, reply, to, clock };
}
const ASK = 'People like A Usman send you money. Want me to plan your week on about £700 a month from them?\n1 Yes, plan with it\n2 No';

describe('the chat: the one question, and what a yes does', () => {
  it('switch unset: sign-up ends on "Is there money I\'m missing?" and its yes changes nothing, as before', async () => {
    const w = await signUp(false);
    const look = w.s().outbox[w.s().outbox.length - 1];
    expect(look.text).toContain("Is there money I'm missing?\n1 Yes\n2 No, it's tight right now");
    expect(look.text).not.toContain('send you money');
    expect((await w.reply('yes'))[0].text).toContain('your week stays at nothing for now');
    expect(w.s().plan!.available).toBe(0);
  });

  it('sign-up ends on the people question instead, as the one question of the message', async () => {
    const w = await signUp(true);
    const look = w.s().outbox[w.s().outbox.length - 1];
    expect(look.kind).toBe('digest');
    expect(look.text.endsWith(`I can't see regular money coming in yet, so I've set your week at *£0* for now. ${ASK}`)).toBe(true);
    expect(look.text).not.toContain("Is there money I'm missing");
    expectClean(look);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().questions.find((q) => q.kind === 'people_in')?.status).toBe('asked');
  });

  it('a yes sets the week at once, the Monday message goes, and "when do I get paid" says what it plans on', async () => {
    const w = await signUp(true);
    const ack = (await w.reply('yes'))[0];
    expect(ack.kind).toBe('answer_ack');
    expect(ack.text).toMatch(/^Got it, I'll plan on about £700 a month from people\. This week's amount, from the day you joined, is now \*£\d+\*, up £\d+\.$/);
    expectClean(ack);
    expect(w.s().plan!.incomeWeekly).toBeGreaterThan(15000);
    expect(w.s().plan!.available).toBeGreaterThan(0);
    await w.reply('skip'); // (the first chat's next question, about the friend they pay)
    const pay = (await w.reply('when do i get paid')).map((m) => m.text).join('\n');
    expect(pay).toContain("The money people send you comes at no fixed time, so I can't say when the next lands. I'm planning on about £700 a month from them.");
    const monday = (await w.to('2026-12-07', '09:30')).find((m) => m.kind === 'daily_reminder');
    expect(monday?.text).toMatch(/New week: \*£\d+\* to spend, about \*£\d+\* a day\./);
    expect(monday?.text).not.toContain('£0');
  });

  it('undo takes the yes back: the week is £0 again and the question is open', async () => {
    const w = await signUp(true);
    await w.reply('yes');
    await w.reply('skip');
    await w.reply('undo');
    const undone = (await w.reply('yes')).map((m) => m.text).join('\n');
    expect(undone).toContain('is now *£0*');
    expect(w.s().plan!.available).toBe(0);
    expect(w.s().rules.some((r) => r.key === PEOPLE_MONEY_KEY)).toBe(false);
  });

  it('a no keeps the week at £0, and it is never asked again', async () => {
    const w = await signUp(true);
    const ack = (await w.reply('no'))[0];
    expect(ack.text).toContain("Got it, I won't plan on money from people.");
    expect(w.s().plan!.available).toBe(0);
    await w.reply('skip');
    const pay = (await w.reply('when do i get paid')).map((m) => m.text).join('\n');
    expect(pay).not.toContain('Want me to plan your week');
  });

  it('let go at sign-up, then "when do i get paid": the question comes back, and a yes then sets the week', async () => {
    const w = await signUp(true);
    await w.reply('whats my balance'); // something else: the question is let go
    const again = await w.reply('when do i get paid');
    const q = again[again.length - 1];
    expect(q.kind).toBe('question');
    expect(q.text).toBe(`I can't see a regular pay coming in yet.\n\nQuick one: ${ASK}`);
    expectClean(q);
    expect((await w.reply('yes'))[0].text).toContain("Got it, I'll plan on about £700 a month from people.");
    expect(w.s().plan!.available).toBeGreaterThan(0);
  });

  it('someone already signed up when the switch goes on: the question rides the Sunday recap', async () => {
    const w = await signUp(false);
    await w.reply('no');
    vi.stubEnv('PEOPLE_MONEY_ENABLED', '1');
    const sunday = (await w.to('2026-12-06', '18:00')).find((m) => m.kind === 'weekly_review');
    expect(sunday?.text).toContain(`Quick one: ${ASK}`);
    expect(sunday?.at.slice(0, 16), 'the recap goes at 18:00, so the yes below is a reply to it').toBe('2026-12-06T18:00');
    expect((await w.reply('yes'))[0].text).toContain("Got it, I'll plan on about £700 a month from people.");
    const monday = (await w.to('2026-12-07', '09:30')).find((m) => m.kind === 'daily_reminder');
    expect(monday?.text).toMatch(/New week: \*£\d+\* to spend/);
  });
});
