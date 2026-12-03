// Owner request, 3 Dec 2026 (NOTIFY_PREFS_ENABLED=1): "can we have it so that you can customize the notifications you want to
// receive": the person says which messages Stash sends by itself.
//
//   - "I want a notification every time money comes in": a note for each payment in, as its own message, hours behind at most (the
//     bank is read at 08:00, 18:00 and 20:30 as well as 13:00 while it is on);
//   - "I don't want weekly updates about my safe to spend, I want daily ones": the Monday message off, the morning figure on;
//   - the Sunday recap, the over-the-day note, the bill heads-up and the subscription reminder each go off and on;
//   - "my notifications": what is on and off.
//
// With the switch off every message, slot, bank read and stored field is exactly as before (the rest of the suite runs with it off).
// Every bank call goes through the fake bank; clocks are the virtual clock.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { advanceTo, tickUser } from '../src/scheduler/scheduler';
import { syncBank } from '../src/bank/sync';
import { checkMessage } from '../src/copy/format';
import { notifyPrefsOn } from '../src/features';
import { kindsFor, wants } from '../src/brain/notifyPrefs';
import { notifyTurn, parseNotifyAsk } from '../src/brain/notifyTurn';
import { MONEY_IN_PER_DAY } from '../src/brain/moneyInNote';
import { KIND_RULES } from '../src/transport/templates';
import type { OutboundKind, OutboundMessage, SendOptions, SendRoute, UserState } from '../src/types';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const TUE = addDays(MON, 1);
const SUN = addDays(MON, 6);
const NEXT_MON = addDays(MON, 7);
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const TOUCHED = ['NOTIFY_PREFS_ENABLED', 'SAFE_TO_SPEND_ENABLED', 'LARGE_PAYMENT_ENABLED', 'URGENT_NOTES_ENABLED', 'BALANCE_ENABLED'];
let saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};
beforeEach(() => {
  saved = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]]));
  setEnv(Object.fromEntries(TOUCHED.map((k) => [k, undefined])));
});
afterEach(() => setEnv(saved));
const on = (more: Record<string, string> = {}) => setEnv({ NOTIFY_PREFS_ENABLED: '1', ...more });

const credit = (id: string, day: string, desc: string, pounds: number, hhmm = '10:00', more: Partial<BankItem> = {}): BankItem =>
  ({ id, at: `${day}T${hhmm}:00Z`, desc, amount: pounds, type: 'CREDIT', category: 'TRANSFER', ...more });
const buy = (id: string, day: string, desc: string, pounds: number, hhmm = '11:00'): BankItem =>
  ({ id, at: `${day}T${hhmm}:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE' });
const pay = (m: string): BankItem => ({ id: `p${m}`, at: `2026-${m}-28T09:00:00Z`, desc: 'BIGCORP LTD SALARY', amount: 9000, type: 'CREDIT', category: 'OTHER' });
const world = (o: { setup?: (b: BankWorld['bank']) => void; start?: string } = {}) => bankWorld({
  clock: 'virtual', start: o.start ?? at(MON, '09:30'),
  setup: (b) => { b.items.push(...['04', '05', '06', '07', '08', '09', '10'].map(pay)); o.setup?.(b); },
});
const state = (w: BankWorld) => w.store.require(w.userId);
const edit = (w: BankWorld, f: (s: UserState) => void) => { const s = state(w); f(s); w.store.put(s); };
const say = async (w: BankWorld, text: string) => (await handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' })).map((m) => m.text);
const sent = (w: BankWorld, kind: OutboundKind): OutboundMessage[] => state(w).outbox.filter((m) => m.kind === kind);
const notes = (w: BankWorld) => sent(w, 'money_in').map((m) => m.text);
const clean = (kind: OutboundKind, text: string) => { expect(checkMessage(text, kind), text).toEqual([]); expect(text).not.toMatch(/[—–]/); };

// ---------------------------------------------------------------------------
describe('the switch', () => {
  it('NOTIFY_PREFS_ENABLED is on only for exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', ' 1', '1 ', 'yes']) expect(notifyPrefsOn({ NOTIFY_PREFS_ENABLED: v }), String(v)).toBe(false);
    expect(notifyPrefsOn({ NOTIFY_PREFS_ENABLED: '1' })).toBe(true);
  });

  it('off: the sentences are not read, nothing is stored, no extra bank read, no note, and every message is wanted as before', async () => {
    const w = await world();
    expect(notifyTurn(state(w), 'I want a notification every time money comes in', { linking: false })).toBeNull();
    expect(notifyTurn(state(w), 'my notifications', { linking: false })).toBeNull();
    // (Even with a choice stored from a time the switch was on: nothing is switched off, and money in is never told.)
    edit(w, (s) => { s.flags.notify = { week: false, recap: false, over: false, bills: false, moneyIn: true }; });
    for (const k of ['week', 'recap', 'over', 'bills'] as const) expect(wants(state(w), k), k).toBe(true);
    expect(wants(state(w), 'money_in')).toBe(false);
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50), credit('k2', MON, 'FROM SAM LEE', 20, '15:00', { appearsAt: at(MON, '15:00') }));
    const before = w.bank.calls.length;
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(notes(w)).toEqual([]);
    expect(state(w).flags.moneyInFresh).toBeUndefined();
    // One read (13:00): the payment the bank showed from 15:00 is not in yet.
    expect(state(w).txns.some((t) => t.id === 'tl_k1')).toBe(true);
    expect(state(w).txns.some((t) => t.id === 'tl_k2')).toBe(false);
    expect(w.bank.calls.length).toBeGreaterThan(before);
  });

  it('the money-in note has its own template on WhatsApp outside the window (owner, 3 Dec 2026), and every kind has a rule', () => {
    expect(KIND_RULES.money_in).toMatchObject({ outside: 'template', templates: ['stash_money_in', 'stash_hidden_update'] });
  });
});

// ---------------------------------------------------------------------------
describe('how a sentence is read', () => {
  const read = (t: string): string => {
    const a = parseNotifyAsk(t);
    if (!a) return 'no';
    if (a.type === 'change') return a.changes.map((c) => `${c.kind} ${c.on ? 'on' : 'off'}`).join(', ');
    return a.type === 'all' ? `all ${a.on ? 'on' : 'off'}` : a.type;
  };

  it("the owner's own words", () => {
    expect(read('I want a notification every time money comes in')).toBe('money_in on');
    expect(read("I don't want to receive weekly updates about my safe to spend. I want daily updates about my safe to spend.")).toBe('week off, daily on');
    // (dictated, with no full stop)
    expect(read('i dont want to receive weekly updates about my safe to spend i want daily updates about my safe to spend')).toBe('week off, daily on');
  });

  it.each([
    ['text me when money comes in', 'money_in on'],
    ['can you text me whenever I get paid', 'money_in on'],
    ['notify me every time someone pays me', 'money_in on'],
    ['let me know when money lands', 'money_in on'],
    ['alert me when a payment comes in', 'money_in on'],
    ['I want a text each time I receive money', 'money_in on'],
    ['turn on money in notifications', 'money_in on'],
    ['tell me every time money comes in', 'money_in on'],
    ['ping me when my wages land', 'money_in on'],
    ['stop telling me when money comes in', 'money_in off'],
    ['no more money in texts', 'money_in off'],
    ["i don't want a text every time money comes in", 'money_in off'],
    ['turn off the incoming payment alerts', 'money_in off'],
    ['stop the weekly updates', 'week off'],
    ['turn off the monday message', 'week off'],
    ['bring back the monday text', 'week on'],
    ['I want daily updates', 'daily on'],
    ['can you send me my safe to spend every morning', 'daily on'],
    ['no more morning texts', 'daily off'],
    ['daily on', 'daily on'],
    ['daily off', 'daily off'],
    ['daily updates instead of weekly', 'daily on, week off'],
    ['i want daily updates not weekly', 'daily on, week off'],
    ['i would rather get my safe to spend daily than weekly', 'daily on, week off'],
    ['switch my safe to spend updates from weekly to daily', 'week off, daily on'],
    ['stop the safe to spend updates', 'week off, daily off'],
    ['stop the sunday recap', 'recap off'],
    ["don't send me the weekly summary", 'recap off'],
    ['turn the sunday recap back on', 'recap on'],
    ['stop telling me when I go over', 'over off'],
    ['over budget alerts off', 'over off'],
    ['no more bill reminders', 'bills off'],
    ['turn off subscription reminders', 'subs off'],
    ['stop asking me questions', 'ask off'],
    ['remind me before each subscription', 'subs on'],
    ['reminders off', 'subs off'],
    ['reminders on', 'subs on'],
    ['turn off all notifications', 'all off'],
    ['stop the notifications', 'all off'],
    ['mute everything', 'all off'],
    ['turn all notifications back on', 'all on'],
    ['my notifications', 'list'],
    ['notification settings', 'list'],
    ['what notifications do i get', 'list'],
    ['what do you text me', 'list'],
    ['can I customise my notifications', 'menu'],
    ['how do i change my notifications', 'menu'],
    ['you text me too much', 'menu'],
    ['text me every time i spend', 'no_spend'],
    ['notify me when money goes out', 'no_spend'],
  ])('"%s" is read as: %s', (text, want) => { expect(read(text)).toBe(want); });

  it.each([
    'when do i get paid', 'tell me when i get paid', 'did any money come in', 'how much money came in this week', 'tell me my weekly spending',
    'what is my daily amount', 'send me the link', 'send £20 to jay every week', 'stop sending money to jay every week', 'stop the weekly payment to jay',
    'what did i spend this week', 'give me a summary of my spending', 'give me a recap', 'week recap', 'remind me to pay my bills on friday',
    'remind jay to pay me', 'stop', 'stop texting me', 'i got paid today', 'someone sent me £50', 'how am i doing', 'can i afford a £60 jacket',
    'what bills are coming out', 'cancel my netflix subscription', 'i want to save £200 every week', 'i get paid weekly', 'my pay comes in on fridays',
    'what subscriptions do i have', 'i want to know my weekly spending', 'pay my bills', 'split the bill with jay', 'i went over today',
    'send me my balance', 'whats my safe to spend', 'i have a question', 'can i ask a question', 'how much can i spend daily', 'make it daily', 'cancel the football link', 'text me',
  ])('FAIL-SAFE: "%s" is not read here', (text) => { expect(read(text)).toBe('no'); });

  it('nothing is read while a flow is open, linking, paused or stopped', async () => {
    on();
    const w = await world();
    const s = state(w);
    expect(notifyTurn(s, 'my notifications', { linking: true })).toBeNull();
    expect(notifyTurn({ ...s, flow: { type: 'leftover', amount: 100, goalId: 'g', at: at(MON, '09:00') } }, 'my notifications', { linking: false })).toBeNull();
    expect(notifyTurn({ ...s, profile: { ...s.profile, paused: true } }, 'my notifications', { linking: false })).toBeNull();
    expect(notifyTurn({ ...s, profile: { ...s.profile, stopped: true } }, 'my notifications', { linking: false })).toBeNull();
    expect(notifyTurn(s, 'my notifications', { linking: false })).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('"I want a notification every time money comes in"', () => {
  it('turns it on with one line that says how soon, and a payment in the next read gets its note', async () => {
    on();
    const w = await world();
    const reply = await say(w, 'I want a notification every time money comes in');
    expect(reply).toEqual([
      'Done. I\'ll text you each time money comes in. I check your bank a few times a day, so it can be a few hours after it lands. Say "my notifications" to see everything I send.',
    ]);
    clean('reply', reply[0]);
    expect(state(w).flags.notify).toEqual({ moneyIn: true });
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50));
    await advanceTo(w.deps, localAt(MON, '13:05'));
    expect(notes(w)).toEqual(['£50 came in from Junaid Dikko.']);
    clean('money_in', notes(w)[0]);
    // Never said twice.
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toHaveLength(1);
    expect(state(w).flags.moneyInFresh).toBeUndefined();
  });

  it('while it is on the bank is read at 08:00, 18:00 and 20:30 too, so a payment at 15:00 is told at 18:00', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    w.bank.items.push(credit('k2', MON, 'FROM SAM LEE', 20, '15:00', { appearsAt: at(MON, '15:00') }));
    await advanceTo(w.deps, localAt(MON, '13:05'));
    expect(notes(w)).toEqual([]);
    await advanceTo(w.deps, localAt(MON, '18:05'));
    expect(notes(w)).toEqual(['£20 came in from Sam Lee.']);
    expect(sent(w, 'money_in')[0].at).toBe(at(MON, '18:00'));
    // 20:30 and the next morning at 08:00 read again.
    w.bank.items.push(credit('k3', MON, 'ACME LTD', 300, '19:30', { appearsAt: at(MON, '19:30') }));
    await advanceTo(w.deps, localAt(MON, '20:35'));
    expect(notes(w)[1]).toBe('£300 came in from Acme Ltd.');
    w.bank.items.push(credit('k4', MON, 'FROM SAM LEE', 5, '23:00', { appearsAt: at(MON, '23:00') }));
    await advanceTo(w.deps, localAt(TUE, '08:05'));
    expect(notes(w)[2]).toBe('£5 came in from Sam Lee yesterday.');
  });

  it('the note comes before the question about the same payment; "stop asking me questions" leaves the note alone', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50));
    await advanceTo(w.deps, localAt(MON, '13:05'));
    const after = state(w).outbox.filter((m) => m.at === at(MON, '13:00')).map((m) => m.kind);
    expect(after).toEqual(['money_in', 'question']);
    const quiet = await world();
    await say(quiet, 'text me when money comes in');
    expect(await say(quiet, 'stop asking me questions')).toEqual(['Done. I won\'t text you questions about new payments. Say "my notifications" to see everything I send.']);
    quiet.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50));
    await advanceTo(quiet.deps, localAt(MON, '13:05'));
    expect(quiet.store.require(quiet.userId).outbox.filter((m) => m.at === at(MON, '13:00')).map((m) => m.kind)).toEqual(['money_in']);
  });

  it('several since the last note are said together, largest first, a refund as a refund', async () => {
    on();
    const w = await world();
    await say(w, 'notify me every time someone pays me');
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50), credit('k2', MON, 'TRAINLINE', 22.75, '10:30', { category: 'PURCHASE' }), credit('k3', MON, 'FROM SAM LEE', 120.5, '10:40'));
    await advanceTo(w.deps, localAt(MON, '13:05'));
    expect(notes(w)).toEqual(['3 payments came in, £193.25 in all:\n£120.50 from Sam Lee\n£50 from Junaid Dikko\n£22.75 refund from Trainline']);
    clean('money_in', notes(w)[0]);
  });

  it('a move between their own accounts, the history read at link, and a payment out: no note', async () => {
    on();
    const w = await world({ setup: (b) => { b.savings.push({ id: 'sav', name: 'Easy Access Saver' }); b.items.push(credit('h1', MON, 'JUNAID DIKKO', 500, '08:00')); } });
    await say(w, 'text me when money comes in');
    w.bank.items.push(
      { id: 'o1', at: `${MON}T10:00:00Z`, desc: 'TO EASY ACCESS SAVER', amount: 200, type: 'DEBIT', category: 'TRANSFER' },
      { id: 'o2', at: `${MON}T10:00:00Z`, desc: 'FROM CURRENT ACCOUNT', amount: 200, type: 'CREDIT', category: 'TRANSFER', account: 'sav' },
      buy('b1', MON, 'TESCO', 12),
    );
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(state(w).txns.some((t) => t.id === 'tl_h1')).toBe(true);
    expect(notes(w)).toEqual([]);
  });

  it('it goes even when the day\'s one message has gone, but not in quiet hours, and at most a few a day', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    edit(w, (s) => { s.flags.lastProactiveDay = MON; });
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50));
    w.setNow(at(MON, '13:00'));
    const out = await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' });
    expect(out.messages.map((m) => [m.kind, m.text])).toEqual([['money_in', '£50 came in from Junaid Dikko.']]);
    // 22:30: a payment a read brings in waits for the morning.
    w.bank.items.push(credit('k2', MON, 'FROM SAM LEE', 20, '22:10'));
    w.setNow(at(MON, '22:30'));
    expect((await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' })).messages).toEqual([]);
    expect(state(w).flags.moneyInFresh).toEqual(['tl_k2']);
    await advanceTo(w.deps, localAt(TUE, '08:05'));
    expect(notes(w)[1]).toBe('£20 came in from Sam Lee yesterday.');
    // The day's cap: what waits is said together later, never dropped.
    edit(w, (s) => { s.flags.moneyInDay = TUE; s.flags.moneyInCount = MONEY_IN_PER_DAY; });
    w.bank.items.push(credit('k3', TUE, 'JUNAID DIKKO', 7, '09:00'));
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toHaveLength(2);
    expect(state(w).flags.moneyInFresh).toEqual(['tl_k3']);
    await advanceTo(w.deps, localAt(addDays(TUE, 1), '08:05'));
    expect(notes(w)[2]).toBe('£7 came in from Junaid Dikko yesterday.');
  });

  it('the minute ticker: a note held by quiet hours costs no write a minute, and goes when they end', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50, '22:10'));
    w.setNow(at(MON, '22:30'));
    await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' });
    await tickUser(w.deps, w.userId, new Date(at(MON, '22:31')));
    const put = w.store.put.bind(w.store);
    let writes = 0;
    w.store.put = (st) => { writes += 1; return put(st); };
    expect(await tickUser(w.deps, w.userId, new Date(at(MON, '22:32')))).toEqual([]);
    expect(await tickUser(w.deps, w.userId, new Date(at(MON, '22:33')))).toEqual([]);
    expect(writes).toBe(0);
    expect(state(w).flags.moneyInFresh).toEqual(['tl_k1']);
    w.store.put = put;
    const out = await tickUser(w.deps, w.userId, new Date(at(TUE, '08:01')));
    expect(out.filter((m) => m.kind === 'money_in').map((m) => m.text)).toEqual(['£50 came in from Junaid Dikko yesterday.']);
  });

  it('pay that Stash already texted about ("your pay landed") is not said again by the note', async () => {
    on();
    const PAY_DAY = '2026-11-27';
    const amounts: Record<string, number> = { '04': 9000, '05': 11500, '06': 7000, '07': 10500, '08': 7500, '09': 11000, '10': 9000 };
    const w = await bankWorld({
      clock: 'virtual', start: at('2026-11-26', '09:30'),
      setup: (b) => { b.items.push(...Object.entries(amounts).map(([m, a]) => ({ ...pay(m), amount: a }))); },
    });
    await say(w, 'text me when money comes in');
    w.bank.items.push({ id: 'p11', at: `${PAY_DAY}T09:00:00Z`, desc: 'BIGCORP LTD SALARY', amount: 15000, type: 'CREDIT', category: 'OTHER' });
    await advanceTo(w.deps, localAt(PAY_DAY, '21:00'));
    expect(sent(w, 'income_landed')).toHaveLength(1);
    expect(notes(w)).toEqual([]);
    expect(state(w).flags.moneyInFresh).toBeUndefined();
  });

  it('the read made when they text brings a payment in: it is told at the next slot, not lost', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    await advanceTo(w.deps, localAt(MON, '13:05'));
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50, '14:00'));
    w.setNow(at(MON, '14:30'));
    await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'on_demand', silent: true });
    expect(state(w).flags.moneyInFresh).toEqual(['tl_k1']);
    expect(notes(w)).toEqual([]);
    await advanceTo(w.deps, localAt(MON, '18:05'));
    expect(notes(w)).toEqual(['£50 came in from Junaid Dikko.']);
  });

  it('paused or stopped: nothing is sent; WhatsApp outside the window: it waits, then goes', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    edit(w, (s) => { s.profile.paused = true; });
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50));
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(notes(w)).toEqual([]);
    // Outside the 24-hour window with no approved template id for it: not tried, kept.
    edit(w, (s) => { s.profile.paused = false; });
    w.deps.send.route = () => ({ via: 'template', lang: 'en', usedToday: false, ready: () => false });
    w.bank.items.push(credit('k2', TUE, 'FROM SAM LEE', 20));
    await advanceTo(w.deps, localAt(TUE, '13:05'));
    expect(notes(w)).toEqual([]);
    expect(state(w).flags.moneyInFresh).toContain('tl_k2');
    w.deps.send.route = () => ({ via: 'free' });
    await advanceTo(w.deps, localAt(TUE, '18:05'));
    expect(notes(w)).toHaveLength(1);
    expect(notes(w)[0]).toContain('£20 from Sam Lee');
  });

  it('owner, 3 Dec 2026: WhatsApp outside the window with its template approved: it goes as the template, even after the day\'s one has gone', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    const real = w.deps.send;
    const seen: (SendOptions | undefined)[] = [];
    w.deps.send = Object.assign((async (...a: Parameters<typeof real>) => { if (a[1] === 'money_in') seen.push(a[3]); return real(...a); }) as typeof real, {
      route: (): SendRoute => ({ via: 'template', lang: 'en_GB', usedToday: true, ready: (n: string) => n === 'stash_money_in' }),
    });
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50));
    await advanceTo(w.deps, localAt(MON, '13:05'));
    expect(seen).toHaveLength(1);
    expect(seen[0]?.template).toEqual({ name: 'stash_money_in', vars: ['£50 from Junaid Dikko'] });
    expect(state(w).flags.moneyInFresh).toBeUndefined(); // told: never again
    // Two at once: counted, with the total, in the one template.
    w.bank.items.push(credit('k2', TUE, 'FROM SAM LEE', 20), credit('k3', TUE, 'BIGCORP LTD', 300));
    await advanceTo(w.deps, localAt(TUE, '13:05'));
    expect(seen.at(-1)?.template).toEqual({ name: 'stash_money_in', vars: ['2 payments, £320 in all'] });
  });

  it('"stop telling me when money comes in" turns it off: no note, no extra read, and what waited is forgotten', async () => {
    on();
    const w = await world();
    await say(w, 'text me when money comes in');
    edit(w, (s) => { s.flags.moneyInFresh = ['tl_old']; });
    expect(await say(w, 'stop telling me when money comes in')).toEqual(['Done. No more texts when money comes in. Say "my notifications" to see everything I send.']);
    expect(state(w).flags.moneyInFresh).toBeUndefined();
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50), credit('k2', MON, 'FROM SAM LEE', 20, '15:00', { appearsAt: at(MON, '15:00') }));
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(notes(w)).toEqual([]);
    expect(state(w).txns.some((t) => t.id === 'tl_k2')).toBe(false); // (no 18:00 or 20:30 read)
    expect(await say(w, 'no more money in texts')).toEqual(['Texts when money comes in are already off. Say "my notifications" to see everything I send.']);
  });
});

// ---------------------------------------------------------------------------
describe('"I don\'t want weekly updates about my safe to spend. I want daily updates"', () => {
  const ASK = "I don't want to receive weekly updates about my safe to spend. I want daily updates about my safe to spend.";

  it('the Monday message stops and the morning figure starts', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1' });
    const w = await world();
    const reply = await say(w, ASK);
    expect(reply).toEqual(['Done.\n\nNo more Monday text with your week\'s amount.\nI\'ll text you each morning at about 8:30 with what you can spend that day.\n\nSay "my notifications" to see everything I send.']);
    clean('reply', reply[0]);
    expect(state(w).profile.dailyReminders).toBe(true);
    expect(state(w).flags.notify).toEqual({ week: false });
    await advanceTo(w.deps, localAt(NEXT_MON, '10:00'));
    const monday = state(w).outbox.filter((m) => m.at.startsWith(NEXT_MON));
    // Monday: the 08:30 figure as on any other day, and no 09:00 week message.
    expect(monday.map((m) => [m.kind, m.at])).toEqual([['daily_reminder', at(NEXT_MON, '08:30')]]);
    expect(monday[0].text).toMatch(/^Morning Sam ☀️ \*£[\d,]+ to spend today\.\*/);
    expect(state(w).flags.weekStartSentWeek).toBeUndefined();
    // A morning text every day in between.
    expect(sent(w, 'daily_reminder').filter((m) => m.at.endsWith('T08:30:00.000Z')).length).toBeGreaterThanOrEqual(6);
  });

  it('without the ask, the Monday 09:00 message goes as before; "bring back the monday text" turns it on again', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1' });
    const w = await world();
    await advanceTo(w.deps, localAt(NEXT_MON, '10:00'));
    expect(state(w).outbox.filter((m) => m.at.startsWith(NEXT_MON)).map((m) => [m.kind, m.at])).toEqual([['daily_reminder', at(NEXT_MON, '09:00')]]);
    const off = await world();
    await say(off, 'stop the weekly updates');
    expect(await say(off, 'bring back the monday text')).toEqual(['Done. I\'ll text you every Monday morning with your amount for the week. Say "my notifications" to see everything I send.']);
    await advanceTo(off.deps, localAt(NEXT_MON, '10:00'));
    expect(off.store.require(off.userId).flags.weekStartSentWeek).toBe(NEXT_MON);
  });

  it('"stop the weekly updates" says the Sunday recap still comes, and how to stop that too', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1' });
    const w = await world();
    expect(await say(w, 'stop the weekly updates')).toEqual([
      'Done. No more Monday text with your week\'s amount. Your Sunday recap still comes. Say "stop the Sunday recap" to turn that off too. Say "my notifications" to see everything I send.',
    ]);
  });
});

// ---------------------------------------------------------------------------
describe('the other messages', () => {
  it('"stop the sunday recap": no recap on Sunday, the week is still settled; without it the recap goes', async () => {
    on();
    const w = await world();
    expect(await say(w, 'stop the sunday recap')).toEqual(['Done. No more Sunday recap. Say "my notifications" to see everything I send.']);
    await advanceTo(w.deps, localAt(SUN, '21:00'));
    expect(sent(w, 'weekly_review')).toEqual([]);
    expect(state(w).flags.reviewSentWeek).toBe(MON);
    expect(state(w).flags.heldReview).toBeUndefined();
    expect(state(w).flow).toBeUndefined();
    const as = await world();
    await advanceTo(as.deps, localAt(SUN, '21:00'));
    expect(as.store.require(as.userId).outbox.filter((m) => m.kind === 'weekly_review')).toHaveLength(1);
  });

  it('"stop telling me when I go over": no over-the-day note and no evening note; without it both rules are as before', async () => {
    on();
    const big = (w: BankWorld) => w.bank.items.push(buy('c1', MON, 'CURRYS', 2400));
    const w = await world();
    expect(await say(w, 'stop telling me when I go over')).toEqual(['Done. I won\'t text you when you go over a day\'s amount. Say "my notifications" to see everything I send.']);
    big(w);
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(sent(w, 'over_alert')).toEqual([]);
    expect(sent(w, 'eod_rebalance')).toEqual([]);
    expect(state(w).flags.heldOverAlert).toBeFalsy();
    const as = await world();
    big(as);
    await advanceTo(as.deps, localAt(MON, '21:00'));
    expect(as.store.require(as.userId).outbox.filter((m) => m.kind === 'over_alert')).toHaveLength(1);
  });

  it('"turn off all notifications": every one off, said in one line; "turn all notifications back on" brings the usual ones back', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1' });
    const w = await world();
    await say(w, 'daily on');
    await say(w, 'text me when money comes in');
    const off = await say(w, 'turn off all notifications');
    expect(off).toEqual(['Done, all of those are off. I\'ll still answer when you text me, and I\'ll still tell you if your bank link ends, a payment has a problem, or something you asked me to remind you about comes up. Say "my notifications" to see everything I send.']);
    clean('reply', off[0]);
    for (const k of kindsFor()) expect(wants(state(w), k), k).toBe(false);
    w.bank.items.push(credit('k1', MON, 'JUNAID DIKKO', 50), buy('c1', MON, 'CURRYS', 2400));
    await advanceTo(w.deps, localAt(NEXT_MON, '21:00'));
    expect(state(w).outbox.filter((m) => m.at > at(MON, '09:31')).map((m) => m.kind)).toEqual([]);
    expect(await say(w, 'turn all notifications back on')).toEqual(['Done, the usual texts are back on. Say "my notifications" to see everything I send.']);
    expect(kindsFor().filter((k) => wants(state(w), k))).toEqual(['week', 'recap', 'over', 'bills', 'ask']);
  });

  it('"my notifications": what is on and what is off, and how to change one', async () => {
    on({ SAFE_TO_SPEND_ENABLED: '1' });
    const w = await world();
    const list = await say(w, 'my notifications');
    expect(list).toEqual([[
      "Here's what I text you without being asked.",
      "On:\n• Monday morning: your amount for the week\n• Sunday evening: your week's recap\n• When you go over a day's amount\n• Two days before a big bill\n• A question when I spot a payment I can't place",
      'Off:\n• Each time money comes in\n• Each morning: what you can spend that day\n• The day before each subscription',
      'To change one, just tell me, like "text me when money comes in" or "stop the Sunday recap". I\'ll always tell you if your bank link ends or a payment has a problem.',
    ].join('\n\n')]);
    clean('reply', list[0]);
    // Without SAFE_TO_SPEND_ENABLED there is no Monday message to list or switch.
    setEnv({ SAFE_TO_SPEND_ENABLED: undefined });
    expect((await say(w, 'what notifications do i get'))[0]).not.toContain('Monday');
    expect((await say(w, 'stop the weekly updates'))[0]).toMatch(/^You can pick which texts I send you\./);
    // A text Stash cannot send yet is said so, with what it can.
    expect((await say(w, 'text me every time i spend'))[0]).toMatch(/^I can't text you each time you spend yet\. Here's what I can send\.\n\nOn:/);
  });

  it('"reminders off" and "daily on" keep their old stored fields, so the older commands and these agree', async () => {
    on();
    const w = await world();
    expect(await say(w, 'remind me before each subscription')).toEqual(['Done. I\'ll text you the day before each subscription comes out. Say "my notifications" to see everything I send.']);
    expect(state(w).flags.subReminders).toBe(true);
    // ("reminders off" is answered by the older command, brain/linking.ts reminderToggle: the same field.)
    await say(w, 'reminders off');
    expect(state(w).flags.subReminders).toBe(false);
    expect(wants(state(w), 'subs')).toBe(false);
    await say(w, 'I want daily updates');
    expect(state(w).profile.dailyReminders).toBe(true);
    expect(await say(w, 'no more morning texts')).toEqual(['Done. No more morning texts. Say "my notifications" to see everything I send.']);
    expect(state(w).profile.dailyReminders).toBe(false);
  });
});
