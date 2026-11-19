// Task 4.2: undo and correct. People can take back or fix what Stash just did, in plain words, and each says in one line what changed.
//
// Everything goes through the router (handleInbound) with no model. FAIL-SAFE under test: when it is not certain what "that" is, nothing
// changes; a bank payment's amount and day are never changed; nothing older than UNDO_WINDOW_MS or from before the last Sunday review is
// touched; "undo" twice never removes a second item; an undo or correction never answers an open question.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { handleInbound, OPEN_QUESTION_MS, UNDO_WINDOW_MS } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { parseCorrection } from '../src/brain/rules';
import { refresh } from '../src/brain/context';
import { obligationTxnIds } from '../src/engine/analyse';
import { formatExact } from '../src/money';
import type { Deps, OutboundMessage, Txn } from '../src/types';

const START = '2026-11-09T10:00:00Z'; // a Monday, London = UTC in November
const TODAY = '2026-11-09';

async function world(opts: { keepQuestions?: boolean } = {}) {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  if (!opts.keepQuestions) for (const q of state.questions) q.status = 'skipped';
  const say = async (text: string): Promise<OutboundMessage[]> => {
    const out = await handleInbound(deps, { userId, text, channel: 'simulator' });
    for (const m of out) {
      expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
      expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
    }
    return out;
  };
  const one = async (text: string): Promise<string> => {
    const out = await say(text);
    expect(out, `${text} -> ${out.map((m) => m.text).join(' | ')}`).toHaveLength(1);
    return out[0].text;
  };
  const day = () => refresh(state, clock.now()).day;
  const cash = () => state.txns.filter((t) => t.type === 'cash_manual' || t.id.startsWith('cash_'));
  /** A payment that came from the bank (not the person's own log). */
  const bankPayment = (amount: number, date = TODAY, description = 'PRET A MANGER 4821'): Txn => {
    const t: Txn = { id: `tl_${state.txns.length}`, date, amount: -amount, description, type: 'card', account: 'acc1' };
    state.txns.push(t);
    return t;
  };
  return { store, clock, deps, userId, state, say, one, day, cash, bankPayment };
}
type World = Awaited<ReturnType<typeof world>>;

// ---------------------------------------------------------------------------
// The sentences
// ---------------------------------------------------------------------------

describe('undo and correct: reading the sentences', () => {
  const T = TODAY;
  const undo = ['undo', 'Undo', 'undo that', 'undo it', 'take that back', 'Take that back!', 'delete that', 'remove the last one', 'remove that', 'that was a mistake', 'undo the last one'];
  it.each(undo)('%s is an undo', (s) => expect(parseCorrection(s, T)).toEqual({ type: 'undo', older: false }));

  it.each(['undo the one before', 'undo the one before that', 'undo the previous one'])('%s goes one further back', (s) => {
    expect(parseCorrection(s, T)).toEqual({ type: 'undo', older: true });
  });

  it.each(["that's wrong", 'no that is wrong', "that's not right", 'No, that was not right', "it's wrong", 'wrong', 'that isn\'t right'])('%s is "that\'s wrong"', (s) => {
    expect(parseCorrection(s, T)).toEqual({ type: 'wrong' });
  });

  it('"that\'s wrong" that says what it should be carries the fix', () => {
    expect(parseCorrection("no that's wrong, it was £15", T)).toEqual({ type: 'wrong', fix: { type: 'amount', to: 1500, explicit: true } });
    expect(parseCorrection("that's wrong it should be £15 not £12", T)).toEqual({ type: 'wrong', fix: { type: 'amount', to: 1500, from: 1200, explicit: true } });
  });

  it.each([
    ['that was rent, not spending', { kind: 'rent' }],
    ['it was a bill', { kind: 'bill' }],
    ["that's income not spending", { kind: 'income' }],
    ['that was a transfer to my savings', { kind: 'savings' }],
    ['it was a transfer', { kind: 'own' }],
    ["that wasn't spending", { kind: 'other' }],
    ['the £12 was rent, not spending', { kind: 'rent', amount: 1200 }],
  ])('%s says what it really was', (s, want) => {
    expect(parseCorrection(s, T)).toMatchObject({ type: 'kind', ...want });
  });

  it.each([
    ['make that £15', 1500, undefined, true],
    ['make it 15', 1500, undefined, true],
    ['it was £15 not £12', 1500, 1200, true],
    ["it's £15 not £12", 1500, 1200, true],
    ['it should be £15', 1500, undefined, true],
    ['the £12 should be £15', 1500, 1200, true],
    ['it was £15', 1500, undefined, false],
    ['it was £12.50', 1250, undefined, false],
  ])('%s is a new amount (%i, was %s)', (s, to, from, explicit) => {
    expect(parseCorrection(s, T)).toEqual({ type: 'amount', to, ...(from ? { from } : {}), explicit });
  });

  it('a category correction names the amount or says what it was not', () => {
    expect(parseCorrection('the £12 was for food, not transport', T)).toEqual({ type: 'category', to: 'Food', from: 'Transport', amount: 1200, explicit: true });
    expect(parseCorrection('that was food not transport', T)).toEqual({ type: 'category', to: 'Food', from: 'Transport', explicit: true });
    expect(parseCorrection('make that shopping', T)).toEqual({ type: 'category', to: 'Shopping', explicit: true });
    expect(parseCorrection('it was for a taxi', T)).toEqual({ type: 'category', to: 'Transport', explicit: false });
  });

  it('a day is yesterday, today or a weekday up to today, never one to come', () => {
    expect(parseCorrection('that was yesterday', T)).toMatchObject({ type: 'day', day: '2026-11-08', word: 'yesterday' });
    expect(parseCorrection('it was today', T)).toMatchObject({ type: 'day', day: T });
    expect(parseCorrection('that was on friday', T)).toMatchObject({ type: 'day', day: '2026-11-06' });
    expect(parseCorrection('that was monday', T)).toMatchObject({ type: 'day', day: T });
  });

  // FAIL-SAFE: only a WHOLE sentence of this shape is a correction. Anything else is routed as it always was.
  it.each([
    'what can I spend today', 'I spent £12 on lunch', "it's my mum paying me back", 'undo the damage somehow later', 'that was a lovely lunch',
    "that's wrong of him", "it's wrong to spend so much", "that's wrong because I never went", 'wrong number', 'delete my account', 'remove all my data please now', 'that was a bill I paid yesterday for the flat', 'rent', 'yes', 'no', '2',
    '£650 is my rent', '£12 was lunch', '£12 is rent', 'it was for gifts and stuff', 'make that goal bigger', 'it was food', 'that was yesterday I spent £12 on lunch', 'the £12 was for qwertyuiop', 'my mistake',
  ])('%s is not a correction', (s) => expect(parseCorrection(s, T)).toBeNull());
});

// ---------------------------------------------------------------------------
// Undo
// ---------------------------------------------------------------------------

describe('undo the last thing', () => {
  it.each(['undo', 'undo that', 'take that back', 'delete that', 'remove the last one', 'that was a mistake'])('"%s" removes the spend and says what went', async (phrase) => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    expect(w.day().spentToday).toBe(1200);
    const reply = await w.one(phrase);
    expect(reply).toMatch(/^Removed: £12 on lunch\./);
    expect(w.cash()).toHaveLength(0);
    expect(w.day().spentToday).toBe(0);
  });

  it('removes only the newest, and only one level', async () => {
    const w = await world();
    await w.say('I spent £5 on coffee');
    await w.say('I spent £12 on lunch');
    expect(await w.one('undo')).toMatch(/^Removed: £12 on lunch\./);
    expect(w.cash().map((t) => t.amount)).toEqual([-500]);
    // (Rehearsal fix 2, 19 Nov: a plain "undo" straight after an undo means the one before, as "undo the one before" does. With
    // anything in between it still takes nothing more.)
    await w.say('how much can I spend today?');
    const again = await w.one('undo');
    expect(again).toMatch(/already undone/);
    expect(w.cash().map((t) => t.amount)).toEqual([-500]);
    expect(w.day().spentToday).toBe(500);
  });

  it('only "the one before" goes further back, one at a time', async () => {
    const w = await world();
    await w.say('I spent £5 on coffee');
    await w.say('I spent £12 on lunch');
    await w.say('undo');
    expect(await w.one('undo the one before')).toMatch(/^Removed: £5 on coffee\./);
    expect(w.cash()).toHaveLength(0);
    expect(await w.one('undo the one before')).toMatch(/nothing before that/i);
  });

  it('with nothing to undo it says so in one line and changes nothing', async () => {
    const w = await world();
    const before = JSON.stringify(w.state.txns);
    expect(await w.one('undo')).toBe("I haven't changed anything for you lately, so there's nothing to undo.");
    expect(JSON.stringify(w.state.txns)).toBe(before);
  });

  it('puts money back out of a goal', async () => {
    const w = await world();
    await w.say('I want to save £400 for a holiday');
    for (let i = 0; i < 4 && w.state.flow; i++) await w.say(w.state.flow.type === 'goal' && w.state.flow.awaiting === 'date' ? 'skip' : '1');
    expect(w.state.goals).toHaveLength(1);
    await w.say('put £20 in holiday');
    expect(w.state.goals[0].saved).toBeGreaterThanOrEqual(2000);
    const saved = w.state.goals[0].saved;
    const reply = await w.one('undo');
    expect(reply).toMatch(/^Took £20 back out of /);
    expect(w.state.goals[0].saved).toBe(saved - 2000);
  });

  it('takes back a goal that was just started', async () => {
    const w = await world();
    await w.say('I want to save £400 for a holiday');
    for (let i = 0; i < 4 && w.state.flow; i++) await w.say(w.state.flow.type === 'goal' && w.state.flow.awaiting === 'date' ? 'skip' : '1');
    expect(w.state.goals).toHaveLength(1);
    expect(await w.one('undo')).toMatch(/^Removed your .* goal\./);
    expect(w.state.goals).toHaveLength(0);
  });

  it('takes back an answer to a question: the rules go back and the question is open again', async () => {
    const w = await world({ keepQuestions: true });
    const q = w.state.questions.find((x) => x.status === 'asked');
    expect(q).toBeDefined();
    const rulesBefore = JSON.stringify(w.state.rules);
    await w.say('1');
    expect(w.state.questions.find((x) => x.id === q!.id)?.status).toBe('answered');
    const reply = await w.one('undo');
    expect(reply).toMatch(/^Undone: your answer ".+"\. Your week/);
    expect(JSON.stringify(w.state.rules)).toBe(rulesBefore);
    expect(w.state.questions.find((x) => x.id === q!.id)?.status).toBe('asked');
  });
});

describe('"undo the one before" touches only that one change', () => {
  it('an older answer is taken back without wiping the rules of a newer answer', async () => {
    const w = await world({ keepQuestions: true });
    const r0 = w.state.rules.map((r) => JSON.stringify(r));
    await w.say('1');
    const afterA = w.state.rules.map((r) => JSON.stringify(r));
    const addedA = afterA.filter((r) => !r0.includes(r));
    expect(addedA.length, 'the first answer made a rule').toBeGreaterThan(0);
    expect(w.state.questions.some((q) => q.status === 'asked'), 'a second question was asked').toBe(true);
    await w.say('1');
    const afterB = w.state.rules.map((r) => JSON.stringify(r));
    const addedB = afterB.filter((r) => !afterA.includes(r));
    expect(addedB.length, 'the second answer made a rule').toBeGreaterThan(0);
    expect(await w.one('undo the one before')).toMatch(/^Undone: your answer/);
    const now = w.state.rules.map((r) => JSON.stringify(r));
    for (const r of addedA) expect(now).not.toContain(r);
    for (const r of addedB) expect(now).toContain(r); // the newer answer is untouched
  });

  it('an older edit puts back only its own field', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('make that £15'); // older edit
    await w.say('that was rent, not spending'); // newer edit
    expect(await w.one('undo the one before')).toMatch(/^Put the old amount back: £12 on lunch\./);
    const t = w.cash()[0];
    expect(t.amount).toBe(-1200); // amount back
    expect(t.type).toBe('transfer_own'); // the newer change stays
    expect(w.day().spentToday).toBe(0);
  });
});

describe('"that\'s wrong"', () => {
  it('undoes a logged spend and asks the one question that gets it right', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    const reply = await w.one("that's wrong");
    expect(reply).toMatch(/^Removed: £12 on lunch\./);
    expect(reply).toMatch(/What should it be\?$/);
    expect(w.cash()).toHaveLength(0);
  });

  it('applies the fix instead when the sentence already says what it should be', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    const reply = await w.one("no that's wrong, it was £15");
    expect(reply).toMatch(/^Changed lunch from £12 to £15\./);
    expect(w.cash().map((t) => t.amount)).toEqual([-1500]);
  });

  it('with nothing changed it asks what looks wrong and changes nothing', async () => {
    const w = await world();
    const reply = await w.one('that\'s not right');
    expect(reply).toBe("Sorry about that. I haven't changed anything lately. What looks wrong?");
    expect(w.cash()).toHaveLength(0);
  });

  it('puts an answer back and asks the question again', async () => {
    const w = await world({ keepQuestions: true });
    const q = w.state.questions.find((x) => x.status === 'asked')!;
    await w.say('1');
    const out = await w.say("that's wrong");
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('question');
    expect(out[0].text).toContain(q.prompt.replace(/\?/g, '').slice(0, 20));
    expect(w.state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
  });
});

// ---------------------------------------------------------------------------
// Correct
// ---------------------------------------------------------------------------

describe('"that was rent, not spending"', () => {
  it.each([
    ['that was rent, not spending', /^Done: the £12 on lunch is rent now, not spending\./],
    ['it was a bill', /^Done: the £12 on lunch is a bill now, not spending\./],
    ["that's income not spending", /^Done: the £12 on lunch is out of your spending\. I haven't counted it as income\./],
    ['that was a transfer to my savings', /^Done: the £12 on lunch is savings now, not spending\./],
  ])('"%s" moves the figure out of spending and says so', async (phrase, want) => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    const reply = await w.one(phrase);
    expect(reply).toMatch(want);
    expect(w.day().spentToday).toBe(0);
    expect(w.cash()).toHaveLength(1); // the item is kept, only no longer spending
  });

  it('can be undone', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('that was rent, not spending');
    expect(await w.one('undo')).toMatch(/^Put it back as spending: £12 on lunch\./);
    expect(w.day().spentToday).toBe(1200);
  });

  it('names the item by its amount (the newest one with that amount)', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('I spent £5 on coffee');
    expect(await w.one('the £12 was rent, not spending')).toMatch(/^Done: the £12 on lunch is rent now/);
    expect(w.day().spentToday).toBe(500);
  });

  it('never re-types a bill Stash already sets aside (that would make the week look bigger)', async () => {
    const w = await world();
    const rent = w.state.analysis!.obligations.find((o) => o.kind === 'housing')!;
    // The latest rent payment is made to fall inside the window, so the only thing that can stop the change is the bill rule.
    const t = w.state.txns.filter((x) => rent.txnIds.includes(x.id)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    t.date = TODAY;
    const seen = refresh(w.state, w.clock.now());
    expect(obligationTxnIds(seen.analysis).has(t.id), 'precondition: the payment is still set aside as a bill').toBe(true);
    const before = JSON.stringify(t);
    const reply = await w.one(`the ${formatExact(-t.amount)} was rent, not spending`);
    expect(reply).toMatch(/is already set aside as a bill, not counted as spending, so I've left it\.$/);
    expect(JSON.stringify(w.state.txns.find((x) => x.id === t.id))).toBe(before);
    expect(w.state.undo ?? []).toHaveLength(0);
  });
});

describe('change an item', () => {
  it('"make that £15" changes the amount and says old and new', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    const reply = await w.one('make that £15');
    expect(reply).toMatch(/^Changed lunch from £12 to £15\. /);
    expect(w.cash().map((t) => t.amount)).toEqual([-1500]);
    expect(w.day().spentToday).toBe(1500);
  });

  // Fix round 5 (H1): a new amount changes only a spend in the last thing logged today. The £12 lunch is not the last thing (the coffee
  // came since), so nothing changes and one line names it.
  it('"it was £15 not £12" with the coffee logged since: nothing changes, the lunch is named', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('I spent £5 on coffee');
    const reply = await w.one('it was £15 not £12');
    expect(reply).toBe("That £12 on lunch isn't the last thing you logged today, so I haven't changed anything.");
    expect(w.cash().map((t) => t.amount).sort()).toEqual([-1200, -500]);
  });

  it('a correction can be undone (one level back to the old figure)', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('make that £15');
    expect(await w.one('undo')).toMatch(/^Put the old amount back: £12 on lunch\./);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
    // and the spend itself is still there for "the one before"
    expect(await w.one('undo the one before')).toMatch(/^Removed: £12 on lunch\./);
  });

  it('"the £12 was for food, not transport" recategorises the £12', async () => {
    const w = await world();
    await w.say('I spent £12 on a taxi');
    expect(w.cash()[0].category).toBe('Transport');
    const reply = await w.one('the £12 was for food, not transport');
    expect(reply).toBe('Moved the £12 on a taxi from Transport to Food.');
    expect(w.state.analysis!.txns.find((t) => t.id === w.cash()[0].id)!.category).toBe('Food');
    expect(w.day().spentToday).toBe(1200); // a category does not change the figure
  });

  it('"make that savings" is a not-spending change and says so (it is never a quiet drop)', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    expect(await w.one('make that savings')).toMatch(/is savings now, not spending/);
    expect(w.day().spentToday).toBe(0);
  });

  it('"that was yesterday" moves the day (when the store has the day)', async () => {
    const w = await world();
    w.clock.set('2026-11-11T10:00:00Z'); // a Wednesday: yesterday is still this week
    await w.say('I spent £12 on lunch');
    const reply = await w.one('that was yesterday');
    expect(reply).toMatch(/^Moved the £12 on lunch to yesterday\./);
    expect(w.cash()[0].date).toBe('2026-11-10');
    expect(w.day().spentToday).toBe(0);
  });

  it('"that was yesterday" on a Monday is refused: Sunday was last week, and nothing moves', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    expect(await w.one('that was yesterday')).toBe("I can only move it to a day this week that I'm counting, so I've left it.");
    expect(w.cash()[0].date).toBe(TODAY);
    expect(w.day().spentToday).toBe(1200);
  });

  it('a leftover "did you mean" menu does not stop a correction that names its amount', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('qwertyuiop asdfgh'); // not understood: Stash offers a menu (a clarify flow stays open)
    expect(await w.one('the £12 should be £15')).toMatch(/^Changed lunch from £12 to £15\./);
  });

  it('a naira user is answered in naira', async () => {
    const w = await world();
    w.state.profile.currency = 'NGN';
    await w.say('I spent ₦5,000 on lunch');
    expect(await w.one('make that ₦6,500')).toMatch(/^Changed lunch from ₦5,000 to ₦6,500\./);
    expect(await w.one('undo')).toMatch(/^Put the old amount back: ₦5,000 on lunch\./);
  });

  it('never invents a figure: an amount it cannot read for certain changes nothing', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('make that £1,5,0');
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
  });

  it('a statement about an amount that matches no recent payment is routed as it always was, not "I can\'t find"', async () => {
    const w = await world();
    const reply = await w.one('the £650 is my rent');
    expect(reply).toMatch(/^That sounds like a regular bill, not spending, so I haven't counted /);
  });

  it('"the £12 should be £15" with no £12 payment says it can\'t find one, and changes nothing', async () => {
    const w = await world();
    await w.say('I spent £5 on coffee');
    expect(await w.one('the £12 should be £15')).toBe("I can't find a £12 payment from the last day, so I haven't changed anything.");
    expect(w.cash().map((t) => t.amount)).toEqual([-500]);
  });

  it('an amount over the cap is refused, nothing changes', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    expect(await w.one('make that £99999999999')).toMatch(/more than I can log/);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
  });

  it('a new amount in the other currency is not read (the account\'s currency decides)', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    expect(await w.one('make that ₦500')).toMatch(/^Your Stash is in /);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
  });

  it('with nothing recent, an explicit correction says so, a bare one is routed as before', async () => {
    const w = await world();
    expect(await w.one('make that £15')).toBe("I haven't logged anything lately, so there's nothing to change.");
    const bare = await w.say('it was a bill');
    expect(bare.map((m) => m.text).join(' ')).not.toMatch(/Done:|Changed|Moved/);
  });

  it('when "that" is not one payment (the last thing was an answer) nothing changes and the likely one is named', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('I spent £12 on lunch');
    await w.say('1'); // answers the question that is waiting
    const reply = await w.one('that was rent, not spending');
    expect(reply).toBe('Do you mean the £12 on lunch? Say it with the amount, like "the £12 was food".');
    expect(w.day().spentToday).toBe(1200);
  });
});

// ---------------------------------------------------------------------------
// Safety
// ---------------------------------------------------------------------------

describe('safety', () => {
  it('a bank payment\'s amount and day are the bank\'s: they are not changed', async () => {
    const w = await world();
    const t = w.bankPayment(1200);
    expect(await w.one('the £12 should be £15')).toBe("The £12 came from your bank, so its amount is the bank's. I've left it.");
    expect(await w.one('the £12 was yesterday')).toBe("The £12 came from your bank, so its day is the bank's. I've left it.");
    expect(w.state.txns.find((x) => x.id === t.id)).toEqual(t);
  });

  it('a bank payment can be re-categorised', async () => {
    const w = await world();
    const t = w.bankPayment(1200, TODAY, 'TFL TRAVEL CH 4821');
    expect(w.state.analysis ? refresh(w.state, w.clock.now()).analysis.txns.find((x) => x.id === t.id)!.category : '').toBe('Transport');
    const reply = await w.one('the £12 was for food, not transport');
    expect(reply).toBe('Moved the £12 on Tfl Travel Ch from Transport to Food.');
    expect(w.state.analysis!.txns.find((x) => x.id === t.id)!.category).toBe('Food');
  });

  it('a bank payment can be marked as not spending, and the figure moves; undo puts it back', async () => {
    const w = await world();
    const t = w.bankPayment(1200);
    expect(w.day().spentToday).toBe(1200);
    expect(await w.one('the £12 was a transfer to my savings')).toMatch(/^Done: the £12 on Pret A Manger is savings now, not spending\./);
    expect(w.day().spentToday).toBe(0);
    expect(w.state.txns.find((x) => x.id === t.id)!.amount).toBe(-1200); // its amount is still the bank's
    await w.say('undo');
    expect(w.day().spentToday).toBe(1200);
    expect(w.state.txns.find((x) => x.id === t.id)).toEqual(t);
  });

  it('undo never removes a bank payment, even when it is the newest thing there', async () => {
    const w = await world();
    const t = w.bankPayment(1200);
    expect(await w.one('undo')).toMatch(/nothing to undo/);
    expect(w.state.txns.find((x) => x.id === t.id)).toBeDefined();
  });

  it('nothing older than the window is undone or corrected', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    w.clock.advanceMinutes(UNDO_WINDOW_MS / 60_000 + 5);
    expect(await w.one('undo')).toMatch(/nothing to undo/);
    expect(await w.one('make that £15')).toMatch(/nothing to change/);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
  });

  it('just inside the window it still works', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    w.clock.advanceMinutes(UNDO_WINDOW_MS / 60_000 - 5);
    expect(await w.one('undo')).toMatch(/^Removed: £12 on lunch/);
  });

  it('nothing from before the last Sunday review is touched', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    w.clock.advanceMinutes(60);
    await w.deps.send(w.userId, 'weekly_review', 'Your week in review.');
    expect(await w.one('undo')).toBe("That was before your Sunday review, so I've left it as it is.");
    expect(await w.one('the £12 was for food')).toMatch(/Sunday review|nothing to change|can't find/);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
    // a spend after the review is fine
    await w.say('I spent £8 on a haircut');
    expect(await w.one('undo')).toMatch(/^Removed: £8 on a haircut/);
  });

  it('a payment dated in a reviewed week is not changed, and a day cannot be moved into one', async () => {
    const w = await world();
    w.clock.set('2026-11-16T10:00:00Z'); // the next Monday
    const old = w.bankPayment(1200, '2026-11-15'); // Sunday of last week
    await w.deps.send(w.userId, 'weekly_review', 'Your week in review.'); // sent "now": Monday
    await w.say('I spent £12 on lunch');
    // review sent before the lunch (same instant ordering): lunch is after it
    expect(await w.one('that was yesterday')).toBe("I can only move it to a day this week that I'm counting, so I've left it.");
    expect(w.cash()[0].date).toBe('2026-11-16');
    expect(w.state.txns.find((x) => x.id === old.id)).toEqual(old);
  });

  it('never deletes more than one item per message', async () => {
    const w = await world();
    for (const s of ['I spent £5 on coffee', 'I spent £6 on a sandwich', 'I spent £7 on a taxi']) await w.say(s);
    await w.say('delete that');
    expect(w.cash()).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// With a flow or a question open
// ---------------------------------------------------------------------------

describe('with a flow or a question open', () => {
  it('undo applies to what was just changed and does not answer the open question', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('I spent £12 on lunch');
    const q = w.state.questions.find((x) => x.status === 'asked')!;
    const reply = await w.one('undo');
    expect(reply).toMatch(/^Removed: £12 on lunch/);
    expect(w.state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(w.state.questions.find((x) => x.id === q.id)?.answer).toBeUndefined();
  });

  it('"that\'s wrong" with a question waiting still applies to the spend, and "no that\'s wrong" is not a "no" to the question', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('I spent £12 on lunch');
    const q = w.state.questions.find((x) => x.status === 'asked')!;
    expect(await w.one("no that's wrong")).toMatch(/^Removed: £12 on lunch\./);
    expect(w.state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
  });

  it('a correction that says what it is does not answer the question either', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('I spent £12 on lunch');
    const q = w.state.questions.find((x) => x.status === 'asked')!;
    expect(await w.one('that was rent, not spending')).toMatch(/^Done: the £12 on lunch is rent now/);
    expect(w.state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
  });

  it('a bare "it was a bill" with a question waiting is left for the question, nothing is changed', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('I spent £12 on lunch');
    const before = JSON.stringify(w.cash());
    await w.say('it was a bill');
    expect(JSON.stringify(w.cash())).toBe(before);
  });

  it('a goal being set up keeps its sentence: "make that £1500" is the target, not the lunch', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('I want to save for a holiday');
    expect(w.state.flow?.type).toBe('goal');
    await w.say('make that £1500');
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
    expect(w.state.flow?.type).toBe('goal');
  });

  it('undo with a goal flow open stops setting up the goal and says so; it never reaches back to the spend; saying it in full takes it back', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('I want to save for a holiday');
    expect(await w.one('undo')).toMatch(/^Okay, I've stopped setting up (?:the \w+ |that )goal\. Nothing was saved\.$/);
    expect(w.cash()).toHaveLength(1);
    expect(w.state.flow).toBeUndefined();
    expect(w.state.goals).toHaveLength(0);
    expect(await w.one('undo the £12 on lunch')).toMatch(/^Removed: £12 on lunch/);
    expect(w.cash()).toHaveLength(0);
  });

  it('undo with a goal flow open after a while: the same (the goal being set up is what "undo" means)', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    w.clock.advanceMinutes(45);
    await w.say('I want to save £500 for a bike');
    expect(await w.one('undo')).toBe("Okay, I've stopped setting up the Bike goal. Nothing was saved.");
    expect(w.cash()).toHaveLength(1);
    expect(w.state.flow).toBeUndefined();
  });

  it('undoing a log that a "same payment" question is about drops the question', async () => {
    const w = await world();
    // A real bank is linked and the same payment is already there.
    w.state.bank = { provider: 'truelayer', accounts: [{ id: 'acc1', type: 'TRANSACTION', name: 'Current' }], ownNames: [], status: 'ok' };
    w.bankPayment(1200);
    const first = await w.say('I spent £12 on Pret A Manger');
    expect(first.map((m) => m.text).join(' ')).toMatch(/same|Pret/i);
    expect(w.state.flow?.type).toBe('same_payment');
    await w.say('undo');
    expect(w.state.flow).toBeUndefined();
    expect(w.cash()).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Rework round 1
// ---------------------------------------------------------------------------

const NAMES_LUNCH = 'Undo the £12 on lunch? Reply yes or no.';

describe('"that\'s wrong" is only a correction on its own or with a fix', () => {
  it.each(["that's wrong of him", "it's wrong to spend so much"])('"%s" is not a correction and the lunch stays', async (s) => {
    expect(parseCorrection(s, TODAY)).toBeNull();
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say(s);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
  });

  it('"that\'s wrong, sorry" is still "that\'s wrong"', () => {
    expect(parseCorrection("that's wrong, sorry", TODAY)).toEqual({ type: 'wrong' });
  });
});

describe('only the last thing that happened is undone or corrected without being named', () => {
  /** The lunch is logged, then `between` happens; then `then` is said: the lunch must be unchanged and named. */
  const sequence = async (between: (w: World) => Promise<void>, then: string, expectLine = NAMES_LUNCH, opts: { keepQuestions?: boolean } = {}) => {
    const w = await world(opts);
    await w.say('I spent £12 on lunch');
    await between(w);
    const after = JSON.stringify(w.cash());
    const spent = w.day().spentToday;
    const out = await w.say(then);
    expect(out.map((m) => m.text)).toEqual([expectLine]);
    expect(JSON.stringify(w.cash())).toBe(after);
    expect(w.day().spentToday).toBe(spent);
    return w;
  };

  // (Fix round 2: the plan is the newest change and undo does not cover plans: it says so, never offering the older lunch.)
  it('a plan told to Stash in between', async () => { await sequence(async (w) => { await w.say("I'm going out for drinks on Friday"); }, 'undo', 'I can\'t undo a plan you told me: say "forget night out" to remove it.'); });
  it('a setting changed in between', async () => { await sequence(async (w) => { await w.say('daily off'); }, 'undo'); });
  it('a setting turned on in between', async () => { await sequence(async (w) => { await w.say('daily on'); }, 'undo'); });
  it('a skipped question in between', async () => {
    await sequence(async (w) => { expect(w.state.questions.some((q) => q.status === 'asked')).toBe(true); await w.say('skip'); }, 'undo', NAMES_LUNCH, { keepQuestions: true });
  });
  it('"that\'s wrong" three hours later after another question', async () => {
    await sequence(async (w) => { w.clock.advanceMinutes(180); await w.say('what can I spend today?'); }, "that's wrong", 'Do you mean the £12 on lunch? Reply yes or no.');
  });
  it('"make that £15" after a question about the week', async () => {
    // (Merge M3, MR1b F3: the ask is a real yes / no now, whose yes changes that spend; nothing changes until then.)
    await sequence(async (w) => { await w.say('how is my week going?'); }, 'make that £15', 'Do you mean the £12 on lunch? Reply yes to make it £15, or no to leave it.');
  });
  it('"that was rent" after a bank payment and the alert it brought', async () => {
    const w = await sequence(async (w) => {
      const before = w.state.outbox.length;
      await afterNewTxns(w.deps, w.userId, [{ id: 'tl_rent', date: TODAY, amount: -65000, description: 'LANDLORD', type: 'faster_payment', account: 'acc1' }], { source: 'bank' });
      expect(w.state.outbox.length, 'Stash said something about it').toBeGreaterThan(before);
    }, 'that was rent', 'Do you mean the £12 on lunch? Say it with the amount, like "the £12 was food".');
    expect(w.state.txns.find((t) => t.id === 'tl_rent')!.type).toBe('faster_payment');
  });

  it('a message from Stash of any kind counts (a proactive text)', async () => {
    await sequence(async (w) => { await w.deps.send(w.userId, 'reply', 'Quick reminder.'); }, 'delete that');
  });

  it('a read-only question in between and more than 30 minutes: asked (polish run: within 30 minutes it is undone at once)', async () => {
    await sequence(async (w) => { w.clock.advanceMinutes(31); await w.say('how is my week going?'); }, 'undo');
  });

  it('naming it in full works however much has happened since', async () => {
    const w = await sequence(async (w) => { await w.say('daily on'); }, 'undo');
    expect(await w.one('undo the £12 on lunch')).toMatch(/^Removed: £12 on lunch\./);
    expect(w.cash()).toHaveLength(0);
  });

  it('"undo the £12 lunch" (without "on") names it too, and a different amount does not match', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('how is my week going?');
    expect(await w.one('undo the £13 lunch')).toBe("I can't find that to undo, so I haven't changed anything.");
    expect(await w.one('undo the £12 lunch')).toMatch(/^Removed: £12 on lunch\./);
  });

  it('a correction that names its amount works after other things happened', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('how is my week going?');
    expect(await w.one('the £12 was rent, not spending')).toMatch(/^Done: the £12 on lunch is rent now/);
  });

  it('"delete my savings goal" is not an undo of anything: it is routed as it always was', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    const out = await w.say('delete my savings goal');
    expect(out.map((m) => m.text).join(' ')).not.toMatch(/undo|Removed/);
    expect(w.cash()).toHaveLength(1);
  });

  it('a goal top-up and an answer can be named too', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('1'); // an answer
    await w.say('I want to save £400 for a holiday');
    for (let i = 0; i < 4 && w.state.flow; i++) await w.say(w.state.flow.type === 'goal' && w.state.flow.awaiting === 'date' ? 'skip' : '1');
    await w.say('put £20 in holiday');
    w.clock.advanceMinutes(31);
    await w.say('how is my week going?');
    expect(await w.one('undo')).toBe('Undo the £20 you put in Holiday? Reply yes or no.');
    expect(await w.one('undo the £20 in holiday')).toMatch(/^Took £20 back out of /);
    expect(await w.one('undo my answer')).toMatch(/^Undone: your answer/);
  });

  it('"undo" right after an undo goes one further back (rehearsal fix 2), one at a time, then says there is nothing before', async () => {
    const w = await world();
    await w.say('I spent £5 on coffee');
    await w.say('I spent £12 on lunch');
    await w.say('undo');
    expect(await w.one('undo')).toMatch(/^Removed: £5 on coffee\./);
    expect(w.cash()).toHaveLength(0);
    expect(await w.one('undo')).toMatch(/nothing before that/i);
  });
});

describe('"not <category>" decides which payment', () => {
  it('moves the taxi, never the book with the same amount', async () => {
    const w = await world();
    await w.say('I spent £12 on a taxi');
    await w.say('I spent £12 on a book');
    const book = w.cash()[1];
    expect(w.state.analysis ? refresh(w.state, w.clock.now()).analysis.txns.find((t) => t.id === book.id)!.category : '').toBe('Shopping');
    expect(await w.one('the £12 was for food, not transport')).toBe('Moved the £12 on a taxi from Transport to Food.');
    const cats = refresh(w.state, w.clock.now()).analysis.txns.filter((t) => t.id.startsWith('cash_')).map((t) => `${t.description}:${t.category}`);
    expect(cats).toEqual(['A TAXI:Food', 'A BOOK:Shopping'].map((x) => x.replace('A ', '')));
  });

  it('with none in that category nothing changes and it asks', async () => {
    const w = await world();
    await w.say('I spent £12 on a book');
    expect(await w.one('the £12 was for food, not transport')).toBe("I can't find a £12 payment under Transport. Which one do you mean?");
    expect(refresh(w.state, w.clock.now()).analysis.txns.find((t) => t.id.startsWith('cash_'))!.category).toBe('Shopping');
  });

  it('with several in that category the newest moves', async () => {
    const w = await world();
    await w.say('I spent £12 on a taxi');
    await w.say('I spent £12 on a bus');
    await w.one('the £12 was for food, not transport');
    const cats = refresh(w.state, w.clock.now()).analysis.txns.filter((t) => t.id.startsWith('cash_')).map((t) => t.category);
    expect(cats).toEqual(['Transport', 'Food']);
  });
});

describe('the window is exact for corrections that name an amount', () => {
  it('a day past the window: undo, "the £12 was rent" and "the £12 should be £15" are all refused', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    w.clock.advanceMinutes(UNDO_WINDOW_MS / 60_000 + 1);
    expect(await w.one('undo')).toMatch(/nothing to undo/);
    expect(await w.one('the £12 was rent, not spending')).toBe("I can't find a £12 payment from the last day, so I haven't changed anything.");
    // (Fix round 5, L2: the £12 lunch is there, only older: it is named, never "I can't find one".)
    expect(await w.one('the £12 should be £15')).toBe("That £12 on lunch isn't the last thing you logged today, so I haven't changed anything.");
    expect(await w.one('the £12 was for food, not transport')).toMatch(/^I can't find a £12 payment/);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
    expect(w.day().spentToday).toBe(0); // (it is from yesterday's log, but still a spend on its day)
  });

  // Fix round 5 (H1): inside the window but on the next day, a new amount is refused (only the last thing logged TODAY changes); a kind
  // or category correction still has the whole window.
  it('a minute inside the window (the next day): a new amount is refused, a category is applied', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    w.clock.advanceMinutes(UNDO_WINDOW_MS / 60_000 - 1);
    expect(await w.one('the £12 should be £15')).toMatch(/isn't the last thing you logged today/);
    expect(w.cash().map((t) => t.amount)).toEqual([-1200]);
    expect(await w.one('the £12 was for transport, not food')).toMatch(/^Moved the £12/);
  });

  it('a bank payment is touched only when its whole day is after the day the window starts', async () => {
    const w = await world();
    w.clock.set('2026-11-10T09:00:00Z'); // Tuesday: the window starts Monday 09:00
    const monday = w.bankPayment(1200, '2026-11-09'); // may be up to 33 hours old: not touched
    const today = w.bankPayment(1300, '2026-11-10');
    expect(await w.one('the £12 was for food, not transport')).toMatch(/^I can't find a £12 payment/);
    expect(await w.one('the £13 was a transfer to my savings')).toMatch(/^Done: the £13/);
    expect(w.state.txns.find((x) => x.id === monday.id)).toEqual(monday);
    expect(w.state.txns.find((x) => x.id === today.id)!.type).toBe('transfer_own');
  });
});

describe('"that\'s wrong" then the amount', () => {
  it('"£15" logs £15 on lunch again', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    const ask = await w.one("that's wrong");
    expect(ask).toMatch(/What should it be\?$/);
    expect(w.state.flow?.type).toBe('redo');
    expect(await w.one('£15')).toMatch(/^Got it, £15 on lunch\./);
    expect(w.cash().map((t) => t.amount)).toEqual([-1500]);
    expect(w.state.flow).toBeUndefined();
    // and the new log can be undone like any other
    expect(await w.one('undo')).toMatch(/^Removed: £15 on lunch\./);
  });

  it('a goal top-up goes into the goal again', async () => {
    const w = await world();
    await w.say('I want to save £400 for a holiday');
    for (let i = 0; i < 4 && w.state.flow; i++) await w.say(w.state.flow.type === 'goal' && w.state.flow.awaiting === 'date' ? 'skip' : '1');
    await w.say('put £20 in holiday');
    const saved = w.state.goals[0].saved;
    expect(await w.one("that's wrong")).toMatch(/What should it be\?$/);
    expect(w.state.goals[0].saved).toBe(saved - 2000);
    expect(await w.one('£30')).toMatch(/Holiday/i);
    expect(w.state.goals[0].saved).toBe(saved - 2000 + 3000);
  });

  it('a corrected amount is set again on the same payment', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('make that £15');
    expect(await w.one("that's wrong")).toMatch(/^Put the old amount back: £12 on lunch\..*What should it be\?$/);
    expect(await w.one('£18')).toMatch(/^Changed lunch from £12 to £18\./);
    expect(w.cash().map((t) => t.amount)).toEqual([-1800]);
  });

  it('anything that is not an answer leaves it removed, in one line', async () => {
    for (const reply of ['thanks', 'no', 'it was rent', '1', 'blah blah']) {
      const w = await world();
      await w.say('I spent £12 on lunch');
      await w.say("that's wrong");
      expect(await w.one(reply), reply).toBe('Okay, the £12 on lunch stays removed.');
      expect(w.cash()).toHaveLength(0);
      expect(w.state.flow).toBeUndefined();
    }
  });

  it('a request of its own is handled as usual and the item stays removed', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say("that's wrong");
    expect(await w.one('what can I spend today?')).toMatch(/to spend today/);
    expect(w.cash()).toHaveLength(0);
    const w2 = await world();
    await w2.say('I spent £12 on lunch');
    await w2.say("that's wrong");
    expect(await w2.one('I spent £15 on dinner')).toMatch(/^Got it, £15 on dinner\./);
    expect(w2.cash().map((t) => t.amount)).toEqual([-1500]);
  });

  it('too late (after OPEN_QUESTION_MS) the amount is not taken, and the person is told', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say("that's wrong");
    w.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 + 1);
    expect(await w.one('£15')).toBe('Okay, the £12 on lunch stays removed.');
    expect(w.cash()).toHaveLength(0);
  });

  it('an over-the-cap amount is refused', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say("that's wrong");
    expect(await w.one('£99999999999')).toMatch(/more than I can log/);
    expect(w.cash()).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Rework round 2
// ---------------------------------------------------------------------------

async function holidayGoal(w: World) {
  await w.say('I want to save £400 for a holiday');
  for (let i = 0; i < 4 && w.state.flow; i++) await w.say(w.state.flow.type === 'goal' && w.state.flow.awaiting === 'date' ? 'skip' : '1');
  expect(w.state.goals).toHaveLength(1);
}

describe('"<name> goal" names a goal that was started, never a top-up', () => {
  // Hardening C13 changed this: "delete my holiday goal" / "remove the holiday goal" are now a cancel by rule (brain/goalCancel.ts), even
  // with money put in; nothing is lost, because undo puts the goal back exactly as it was, top-up included. ("undo the holiday goal",
  // the correction, still refuses while money is in it: the test below.)
  it.each(['delete my holiday goal', 'remove the holiday goal'])('"%s" after a top-up cancels it, and undo brings it back with its money', async (phrase) => {
    const w = await world();
    await holidayGoal(w);
    await w.say('put £20 in holiday');
    const goals = JSON.stringify(w.state.goals);
    const out = await w.say(phrase);
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(/^Okay, I've dropped Holiday\./);
    expect(w.state.goals).toEqual([]);
    expect(await w.one('undo')).toBe('Holiday is back, as it was.');
    expect(JSON.stringify(w.state.goals)).toBe(goals);
  });

  it('"undo the £20 in holiday" still takes the top-up out, with or without the word goal', async () => {
    const w = await world();
    await holidayGoal(w);
    await w.say('put £20 in holiday');
    const saved = w.state.goals[0].saved;
    expect(await w.one('undo the £20 in holiday goal')).toMatch(/^Took £20 back out of /);
    expect(w.state.goals[0].saved).toBe(saved - 2000);
  });

  it('with the top-up undone first, the goal can be taken back; while money is in it, it is refused', async () => {
    const w = await world();
    await holidayGoal(w);
    await w.say('put £20 in holiday');
    expect(await w.one('undo the holiday goal')).toMatch(/^You've put money in Holiday since/);
    expect(w.state.goals).toHaveLength(1);
    expect(await w.one('undo the one before')).toBe('Undo your Holiday goal? Reply yes or no.'); // (something was said since)
    expect(w.state.goals).toHaveLength(1);
    await w.say('undo the £20 in holiday');
    expect(await w.one('undo the holiday goal')).toMatch(/^Removed your .* goal\./);
    expect(w.state.goals).toHaveLength(0);
  });

  it('a goal that was just started is still named by "undo the holiday goal"', async () => {
    const w = await world();
    await holidayGoal(w);
    await w.say('how is my week going?');
    expect(await w.one('undo the holiday goal')).toMatch(/^Removed your .* goal\./);
    expect(w.state.goals).toHaveLength(0);
  });
});

describe('"that\'s wrong" then an amount correction', () => {
  it.each(['it was £15', 'it should be £15', 'make that £15', 'it was £15 not £12'])('"%s" logs £15 on lunch again', async (reply) => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say("that's wrong");
    expect(await w.one(reply)).toMatch(/^Got it, £15 on lunch\./);
    expect(w.cash().map((t) => t.amount)).toEqual([-1500]);
    expect(w.day().spentToday).toBe(1500);
    expect(w.state.flow).toBeUndefined();
  });

  it('a "not £9" that is not the amount taken back is not the answer', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say("that's wrong");
    expect(await w.one('it was £15 not £9')).toBe("I can't find a £9 payment from the last day, so I haven't changed anything.");
    expect(w.cash()).toHaveLength(0);
  });

  it('a goal top-up goes into the goal again', async () => {
    const w = await world();
    await holidayGoal(w);
    await w.say('put £20 in holiday');
    const saved = w.state.goals[0].saved;
    await w.say("that's wrong");
    expect(await w.one('make that £30')).toMatch(/Holiday/i);
    expect(w.state.goals[0].saved).toBe(saved - 2000 + 3000);
  });

  it('an amount edit is set again on the same payment', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say('make that £15');
    await w.say("that's wrong");
    expect(await w.one('it should be £18')).toMatch(/^Changed lunch from £12 to £18\./);
    expect(w.cash().map((t) => t.amount)).toEqual([-1800]);
  });

  it('too late, or with a kind, it stays as it is', async () => {
    const w = await world();
    await w.say('I spent £12 on lunch');
    await w.say("that's wrong");
    w.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 + 1);
    expect(await w.one('it was £15')).toBe('Okay, the £12 on lunch stays removed.');
    expect(w.cash()).toHaveLength(0);
  });
});

describe('owner test, 16 Nov 2026: a yes to "Do you mean the £12 on lunch?" undoes it', () => {
  it('yes removes that one spend; no leaves it; anything else is read as usual', async () => {
    const yes = await world();
    await yes.say('I spent £12 on lunch');
    yes.clock.advanceMinutes(31);
    await yes.say('what can I spend today?');
    expect(await yes.one('undo')).toBe('Undo the £12 on lunch? Reply yes or no.');
    expect(yes.cash()).toHaveLength(1);
    expect(await yes.one('yes')).toMatch(/^Removed: £12 on lunch\./);
    expect(yes.cash()).toHaveLength(0);

    const no = await world();
    await no.say('I spent £12 on lunch');
    no.clock.advanceMinutes(31);
    await no.say('what can I spend today?');
    await no.say('undo');
    expect(await no.one('no')).toBe("OK, I've left it as it is.");
    expect(no.cash()).toHaveLength(1);
    expect(no.state.flow).toBeUndefined();

    const other = await world();
    await other.say('I spent £12 on lunch');
    other.clock.advanceMinutes(31);
    await other.say('what can I spend today?');
    await other.say('undo');
    await other.say('I spent £3 on coffee');
    expect(other.cash()).toHaveLength(2);
  });
});
