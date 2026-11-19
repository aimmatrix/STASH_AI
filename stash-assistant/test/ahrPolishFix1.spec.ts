// Polish run, fix round 1 (17 Nov 2026, feat/ahr-polish-fix1): the independent review's findings on feat/ahr-polish.
// Principle: anything that removes or changes a record acts at once only when there is no doubt what the person means; otherwise it
// asks one yes/no naming exactly what it will do, and a "yes" only ever answers the last thing Stash asked.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { person } from './support/understandPerson';
import { chat } from './support/chat';

afterEach(() => { vi.unstubAllEnvs(); });

const TWO = ['Italy holiday', 'Holiday'];
const cash = (s: { txns: { id: string }[] }) => s.txns.filter((t) => t.id.startsWith('cash_'));
const activeNotes = (s: { memories?: { status: string }[] }) => (s.memories ?? []).filter((m) => m.status === 'active').length;

/** A person with two notes and "Reply yes to forget all of it." just asked. */
async function forgetAsked() {
  const p = await person({ goals: TWO });
  await p.run('remember that I get paid on the 25th');
  await p.run('remember that my flatmate pays half the rent');
  expect((await p.run('forget everything')).out).toMatch(/Reply yes to forget all of it\.$/);
  return p;
}

describe('fix 1: a "yes" meant for another question never forgets everything', () => {
  it('forget everything -> recap that asks something -> yes: nothing is forgotten', async () => {
    const p = await person({ goals: TWO });
    p.clock.advanceMinutes(-120);
    await p.run('spent £5 on coffee');
    await p.run('how is my week going?');
    p.clock.advanceMinutes(120);
    await p.run('remember that I get paid on the 25th');
    await p.run('remember that my flatmate pays half the rent');
    expect((await p.run('forget everything')).out).toMatch(/Reply yes to forget all of it\.$/);
    const recap = await p.run('what did we talk about today?');
    expect(recap.out).toMatch(/\?\s*$/); // the recap asks its own question
    const r = await p.run('yes');
    expect(r.out).not.toMatch(/forgotten all of it/);
    expect(activeNotes(r.now)).toBe(2);
  });
  it('forget everything -> "can I afford a £30 jacket?" -> yes: nothing is forgotten', async () => {
    const p = await forgetAsked();
    await p.run('can I afford a £30 jacket?');
    const r = await p.run('yes');
    expect(r.out).not.toMatch(/forgotten all of it/);
    expect(activeNotes(r.now)).toBe(2);
  });
  it('forget everything -> "what do you remember about me" (asks nothing) -> yes: forgets (the ask was still the last one)', async () => {
    const p = await forgetAsked();
    await p.run('what do you remember about me');
    const r = await p.run('yes');
    expect(r.out).toMatch(/forgotten all of it/);
    expect(activeNotes(r.now)).toBe(0);
  });
  it('forget everything -> "what do you remember" -> a Stash message of its own in between -> yes: nothing is forgotten', async () => {
    const p = await forgetAsked();
    await p.run('what do you remember about me');
    await p.deps.send(p.userId, 'daily_reminder', 'Morning! You have £38 to spend today.');
    const r = await p.run('yes');
    expect(r.out).not.toMatch(/forgotten all of it/);
    expect(activeNotes(r.now)).toBe(2);
  });
});

describe('fix 1: every yes/no question held across other messages: A open -> Stash asks B -> "yes" never acts on A', () => {
  it('forget ask (A) -> undo question (B) -> yes undoes B only; nothing forgotten', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that I get paid on the 25th');
    await p.run('remember that my flatmate pays half the rent');
    await p.run('spent £12 on lunch');
    p.clock.advanceMinutes(40);
    await p.run('forget everything');
    // (Merge M4, MR2b N7, expectation changed: the forget ask let go by "undo" says its one line BEFORE the newer question, never in
    // silence and never after it.)
    expect((await p.run('undo')).out).toBe("I haven't forgotten anything.\nUndo the £12 on lunch? Reply yes or no.");
    const r = await p.run('yes');
    expect(r.out).toMatch(/^Removed: £12 on lunch/);
    expect(activeNotes(r.now)).toBe(2);
  });
  it('goal question "Cancel your Holiday goal?" / "Which goal?" (A) -> forget ask (B) -> yes: the goals are untouched', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that I get paid on the 25th');
    await p.run('remember that my flatmate pays half the rent');
    const a = await p.run('cancel my goal');
    expect(a.out).toMatch(/\?|Reply/);
    await p.run('forget everything');
    const r = await p.run('yes');
    expect(r.now.goals.every((g) => g.status === 'active')).toBe(true);
  });
  it('undo question (A) -> forget ask (B) -> yes: the undo is not done', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that I get paid on the 25th');
    await p.run('remember that my flatmate pays half the rent');
    await p.run('spent £12 on lunch');
    p.clock.advanceMinutes(40);
    await p.run('what can I spend today?');
    expect((await p.run('undo')).out).toBe('Undo the £12 on lunch? Reply yes or no.');
    await p.run('forget everything');
    const r = await p.run('yes');
    expect(cash(r.now)).toHaveLength(1);
  });
  it('split read-back (A) -> forget ask (B) -> yes: the split is never saved', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that I get paid on the 25th');
    await p.run('remember that my flatmate pays half the rent');
    expect((await p.run('split £30 dinner with Jay')).out).toMatch(/Shall I save it\?/);
    await p.run('forget everything');
    const r = await p.run('yes');
    expect(r.now.splits ?? []).toHaveLength(0);
    expect(cash(r.now)).toHaveLength(0);
    const again = await p.run('yes');
    expect(again.now.splits ?? []).toHaveLength(0);
    expect(cash(again.now)).toHaveLength(0);
  });
  it('split read-back (A) -> undo question (B) -> yes undoes B; the split is never saved by that yes', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    p.clock.advanceMinutes(40);
    await p.run('split £30 dinner with Jay');
    expect((await p.run('undo')).out).toBe('Undo the £12 on lunch? Reply yes or no.');
    const r = await p.run('yes');
    expect(r.out).toMatch(/Removed: £12 on lunch/);
    expect(r.now.splits ?? []).toHaveLength(0);
    expect(cash(r.now)).toHaveLength(0);
  });
  it('goal being set up (A) -> forget ask (B) -> yes: no goal is made', async () => {
    const p = await person({ goals: [] });
    await p.run('remember that I get paid on the 25th');
    await p.run('remember that my flatmate pays half the rent');
    await p.run('I want to save £500 for a bike');
    await p.run('skip');
    await p.run('forget everything');
    const r = await p.run('yes');
    expect(r.now.goals).toHaveLength(0);
  });
  it('set-up question (A) -> undo question (B) -> yes: undoes B; the set-up question keeps no yes', async () => {
    const w = await chat({ keepQuestions: true });
    await w.say('spent £40 on dinner');
    w.clock.advanceMinutes(40);
    await w.say('what can I spend today?');
    const before = JSON.stringify(w.s().questions.map((q) => [q.id, q.status]));
    await w.say('undo');
    expect((await w.say('yes')).join(' ')).toMatch(/Removed: £40 on dinner/);
    expect(JSON.stringify(w.s().questions.map((q) => [q.id, q.status]))).toBe(before);
  });
});

describe('fix 2: a bare "undo" acts at once only when there is no doubt', () => {
  const asks = 'Undo the £12 on lunch? Reply yes or no.';
  it.each([
    ['remove Jay, YES', ['remove Jay', 'YES']],
    ['daily off (already off)', ['daily off']],
    ['daily on', ['daily on']],
    ['stop changing my budget', ['stop changing my budget']],
    ['an unknown text', ['blah blah']],
    ['a thank-you then a change', ['thanks', 'daily on']],
  ])('%s in between: asks, never removes on a guess', async (_n, between) => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    for (const b of between) await w.say(b);
    expect(await w.say('undo')).toEqual([asks]);
    expect(cash(w.s())).toHaveLength(1);
  });
  it('with a "did you mean" menu open: asks, never removes', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    const st = w.s();
    st.flow = { type: 'clarify', options: [{ type: 'log_spend', amount: 600, label: 'coffee' }, { type: 'spend_today' }], originalText: '6 coffee?', at: w.clock.now().toISOString() } as never;
    w.store.put(st);
    await w.deps.send(w.userId, 'question', 'Did you mean:\n1 Log £6 on coffee\n2 What you can spend today\n3 Neither');
    const out = await w.say('undo');
    expect(out.join('\n')).toMatch(/Undo the £12 on lunch\? Reply yes or no\./);
    expect(cash(w.s())).toHaveLength(1);
  });
  it('read-only questions only, within 30 minutes: undone at once', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    await w.say('what can I spend today?');
    await w.say('how is my week going?');
    await w.say('thanks');
    expect((await w.say('undo')).join('\n')).toMatch(/^Removed: £12 on lunch\./);
  });
  it('a goal half set up: "undo" cancels the half-made goal, says so, and never reaches back to the lunch', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    await w.say('I want to save £500 for a bike');
    expect(w.s().flow?.type).toBe('goal');
    const out = (await w.say('undo')).join('\n');
    expect(out).toMatch(/Bike/);
    expect(out).toMatch(/stopped|won't set|not set up|left/i);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().goals).toHaveLength(0);
    expect(cash(w.s())).toHaveLength(1);
  });
});

describe('fix 4: a question held under the undo question never comes back to life', () => {
  it('split -> 25 min -> undo -> 25 min -> yes -> 20 min -> yes: the split is never saved', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    p.clock.advanceMinutes(31);
    await p.run('split £30 dinner with Jay');
    p.clock.advanceMinutes(25);
    expect((await p.run('undo')).out).toBe('Undo the £12 on lunch? Reply yes or no.');
    p.clock.advanceMinutes(25);
    const y1 = await p.run('yes');
    expect(y1.out).toMatch(/Removed: £12 on lunch/);
    expect(y1.out).toMatch(/split/i); // one line says the split question was left
    p.clock.advanceMinutes(20);
    const y2 = await p.run('yes');
    expect(y2.now.splits ?? []).toHaveLength(0);
    expect(cash(y2.now)).toHaveLength(0);
    expect(y2.out).not.toMatch(/Split saved|Pay me here/);
  });
  it('a live held question is asked again in the same message, with its own clock', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    p.clock.advanceMinutes(31);
    const ask = await p.run('split £30 dinner with Jay');
    const splitAt = (ask.now.flow as { at?: string }).at;
    await p.run('undo');
    const y = await p.run('yes');
    expect(y.out).toMatch(/Removed: £12 on lunch/);
    expect(y.out).toMatch(/Shall I save it\?\s*$/);
    expect((y.now.flow as { at?: string }).at).toBe(splitAt);
    const s = await p.run('yes');
    expect(s.now.splits ?? []).toHaveLength(1);
  });
  it('"undo" said again while the undo question is open never drops the held flow silently', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    p.clock.advanceMinutes(31);
    await p.run('split £30 dinner with Jay');
    await p.run('undo');
    const again = await p.run('undo');
    expect(again.now.flow?.type).toBe('undo_confirm');
    expect((again.now.flow as { held?: { type: string } }).held?.type).toBe('split');
    const y = await p.run('yes');
    expect(y.out).toMatch(/Removed: £12 on lunch/);
    expect(y.out).toMatch(/Shall I save it\?\s*$/);
  });
  it('several changes with one time: yes removes exactly the change the question named', async () => {
    const w = await chat();
    const t0 = w.clock.now().toISOString();
    await w.say('spent £12 on lunch');
    w.clock.set(t0);
    await w.say('spent £12 on lunch');
    w.clock.set(t0);
    const st = w.s();
    // Both records carry the same time and the same words; the question names the newest.
    expect(st.undo?.filter((r) => r.at === t0)).toHaveLength(2);
    w.clock.advanceMinutes(40);
    await w.say('what can I spend today?');
    const ask = await w.say('undo');
    expect(ask).toEqual(['Undo the £12 on lunch? Reply yes or no.']);
    const named = (w.s().flow as { recId?: string }).recId;
    expect(named).toBeTruthy();
    await w.say('yes');
    const undone = (w.s().undo ?? []).filter((r) => r.undone);
    expect(undone).toHaveLength(1);
    expect((undone[0] as { id?: string }).id).toBe(named);
  });
});

describe('fix 3: "can\'t / won\'t / shouldn\'t …" sentences never log a spend that did not happen', () => {
  const T = '2026-11-10' as never;
  /** Thirty sentences with a negative before the amount: none is a spend. */
  const NOT_SPENT = [
    "can't I afford a £30 jacket", "can't afford £50 trainers", "can't spend £20 today", "can't wait to spend £100 on the trip",
    "can't justify £60 on shoes", "can't i spend £20 on shoes", "can't I just spend £15 on lunch", 'cant afford £50 trainers',
    'cant spend £20 today', 'cannot afford £40 on a gym', 'cannot spend £25 on takeaway this week', "i can't spend £30 on a dress",
    'i cant justify £60 on shoes', "couldn't afford £80 boots", "couldn't spend £20 at the pub", "i couldn't pay £45 for that",
    "won't spend £20 on shoes", 'wont buy the £30 jacket', "i won't pay £50 for a haircut", "wouldn't spend £100 on trainers",
    'i wouldnt pay £12 for lunch', "shouldn't spend £40 on dinner", 'shouldnt buy £25 of sweets', "mustn't spend £30 today",
    "can't believe she spent £50 on me", 'cant even spend £10 without feeling bad', "can't really afford £70 on a coat rn",
    "i can't go over £40 on food this week", "we cannot pay £300 for a hotel", "you can't spend £5 on a coffee every day",
    "can't believe how they charge £8 for a pint", "couldn't find anything under £20",
  ];
  /** Reports of a spend already made: logged, with the amount and the thing. */
  const SPENT: [string, number, string][] = [
    ["can't believe I spent £40 on dinner", 4000, 'dinner'],
    ['cant believe i just spent £12 on a sandwich', 1200, 'sandwich'],
    ['cannot believe we paid £90 for the tickets', 9000, 'tickets'],
    ["couldn't believe i actually spent £200 on clothes", 20000, 'clothes'],
    ["can't believe i just paid £25 for parking", 2500, 'parking'],
    ['cannot believe i spent £18 on a takeaway', 1800, 'takeaway'],
    ["i shouldn't have spent £60 on shoes", 6000, 'shoes'],
    ["couldn't resist, £15 on cake", 1500, 'cake'],
  ];
  // (Fix round 3, item 10: "blew" and "dropped £X" are spending words now, so these reports of a spend log their own figure, once.
  // "forked out" still is not one: never logged, and never with another figure.)
  it.each([["couldn't believe i actually blew £200 on clothes", 20000], ["can't believe I dropped £35 at the pub", 3500], ["can't believe I forked out £60 for a haircut", null]] as const)('"%s" is never logged wrongly', async (text, amount) => {
    const w = await chat();
    await w.say(text);
    expect(w.s().txns.filter((t) => t.type === 'cash_manual').map((t) => -t.amount)).toEqual(amount === null ? [] : [amount]);
  });
  it('there are at least thirty of them', () => { expect(NOT_SPENT.length).toBeGreaterThanOrEqual(30); });
  it.each(NOT_SPENT)('"%s": the rules never read a spend', async (text) => {
    const { parseRules } = await import('../src/brain/rules');
    expect(parseRules(text, { today: T }).intent.type).not.toBe('log_spend');
  });
  it.each(NOT_SPENT)('"%s": nothing is logged, with no model', async (text) => {
    const w = await chat();
    await w.say(text);
    expect(cash(w.s())).toHaveLength(0);
  });
  it.each(NOT_SPENT)('"%s": a model reading it as a spend still logs nothing', async (text) => {
    const { spendNegated } = await import('../src/brain/speechAct');
    const { parseRules } = await import('../src/brain/rules');
    // (The router's net for a model's log_spend: a negative before a spending word, or the rules not reading it as a spend at all.)
    expect(spendNegated(text) || parseRules(text, { today: T }).intent.type !== 'log_spend').toBe(true);
  });
  it.each(SPENT)('"%s" is logged: %d, %s', async (text, amount, label) => {
    const { parseRules } = await import('../src/brain/rules');
    const r = parseRules(text, { today: T });
    expect(r.intent.type).toBe('log_spend');
    expect((r.intent as { amount: number }).amount).toBe(amount);
    expect((r.intent as { label?: string }).label).toBe(label);
    const w = await chat();
    await w.say(text);
    expect(cash(w.s()).map((t) => -(t as unknown as { amount: number }).amount)).toEqual([amount]);
  });
});

describe('fix 6: a payer is named back only when one line fits exactly one payer; other lines stay exactly as written', () => {
  const setup = async () => {
    const { refresh } = await import('../src/brain/context');
    const { formatMoney } = await import('../src/money');
    const p = await person({ goals: TWO });
    const snap = refresh(p.s(), p.clock.now());
    const payer = snap.analysis.incomes.find((s) => s.label === 'J Smith');
    expect(payer).toBeTruthy();
    return { p, snap, payer: payer!, money: formatMoney(payer!.typicalAmount) };
  };
  it('an amount is matched whole: £200 never matches inside £2000', async () => {
    const { payerNamesBack } = await import('../src/brain/context');
    const { p, snap, money } = await setup();
    const bigger = `${money}0`; // e.g. £200 -> £2000
    const line = `Someone pays you ${bigger} on Friday.`;
    expect(payerNamesBack(line, p.s(), snap)).toBe(line);
    expect(payerNamesBack(`Someone pays you ${money}.50 on Friday.`, p.s(), snap)).toBe(`Someone pays you ${money}.50 on Friday.`);
  });
  it('the payer\'s own amount names them', async () => {
    const { payerNamesBack } = await import('../src/brain/context');
    const { p, snap, money } = await setup();
    expect(payerNamesBack(`Someone pays you ${money} next.`, p.s(), snap)).toBe(`J Smith pays you ${money} next.`);
  });
  it('lines that fit no payer are kept exactly, never deleted', async () => {
    const { payerNamesBack } = await import('../src/brain/context');
    const { p, snap } = await setup();
    const text = 'You get paid soon.\nIf someone pays you back, tell me.\nSomeone owes you £20.\nsomeone pays you most months.';
    expect(payerNamesBack(text, p.s(), snap)).toBe(text);
  });
});

describe('fix 7: one-bill answers, gibberish and first names', () => {
  it.each([
    ['how much is my energy bill', /^I can't see an energy bill going out of your bank\./],
    ['when is my electric bill due', /^I can't see an energy bill going out of your bank\./],
    ['how much is my insurance', /^I can't see an insurance payment going out of your bank\./],
  ])('"%s": a / an right', async (text, want) => {
    const p = await person({ goals: TWO });
    expect((await p.run(text)).out).toMatch(want);
  });
  it('rent with no rent: no article', async () => {
    const { billReply } = await import('../src/brain/billTurn');
    const { refresh } = await import('../src/brain/context');
    const p = await person({ goals: TWO });
    const snap = refresh(p.s(), p.clock.now());
    snap.analysis.obligations = snap.analysis.obligations.filter((o) => o.kind !== 'housing');
    const st = { ...p.s(), txns: p.s().txns.filter((t) => !/rent/i.test(t.description)) };
    expect(billReply('when is rent due', p.s(), snap)).toBeNull(); // (they do pay rent: never "can't see")
    expect(billReply('when is rent due', st, snap)).toMatch(/^I can't see rent going out of your bank\./);
  });
  it('"how much does spotify cost" with a Spotify payment the engine found (even one set aside) is not "can\'t see"', async () => {
    const { billReply } = await import('../src/brain/billTurn');
    const { refresh } = await import('../src/brain/context');
    const p = await person({ goals: TWO });
    const snap = refresh(p.s(), p.clock.now());
    const nf = snap.analysis.obligations.find((o) => o.label === 'Netflix')!;
    snap.analysis.obligations.push({ ...nf, key: 'SPOTIFY', label: 'Spotify', status: 'excluded' });
    expect(billReply('how much does spotify cost', p.s(), snap) ?? '').not.toMatch(/can't see/);
    const bare = refresh(p.s(), p.clock.now());
    expect(billReply('how much does spotify cost', p.s(), bare)).toBe("I can't see Spotify going out of your bank.");
  });
  it('"how much does spotify cost" with Spotify payments in their spending lets the question go on', async () => {
    const { billReply } = await import('../src/brain/billTurn');
    const { refresh } = await import('../src/brain/context');
    const p = await person({ goals: TWO });
    const st = p.s();
    st.txns.push({ ...st.txns.find((t) => t.amount < 0)!, id: 'sp1', description: 'SPOTIFY P1234', counterparty: 'Spotify', amount: -1199 } as never);
    expect(billReply('how much does spotify cost', st, refresh(st, p.clock.now()))).toBeNull();
  });
  it.each(['how much is my phone', 'how much is three', 'how much is my phone worth'])('"%s" is not answered as the Three bill', async (text) => {
    const { billReply } = await import('../src/brain/billTurn');
    const { refresh } = await import('../src/brain/context');
    const p = await person({ goals: TWO });
    expect(billReply(text, p.s(), refresh(p.s(), p.clock.now()))).toBeNull();
  });
  it.each(['how much is my phone bill', 'how much is my phone contract', 'how much is my three bill', 'how much is three mobile'])('"%s" is the Three bill', async (text) => {
    const { billReply } = await import('../src/brain/billTurn');
    const { refresh } = await import('../src/brain/context');
    const p = await person({ goals: TWO });
    expect(billReply(text, p.s(), refresh(p.s(), p.clock.now()))).toMatch(/^Three is £18/);
  });
  it('a person with only "phone insurance" is never told it is their phone bill', async () => {
    const { billReply } = await import('../src/brain/billTurn');
    const { refresh } = await import('../src/brain/context');
    const p = await person({ goals: TWO });
    const snap = refresh(p.s(), p.clock.now());
    const three = snap.analysis.obligations.find((o) => o.label === 'Three')!;
    Object.assign(three, { label: 'Phone insurance', key: 'PHONE INSURANCE LTD' });
    const out = billReply('how much is my phone bill', p.s(), snap) ?? '';
    expect(out).not.toMatch(/Phone insurance is/);
  });
  it.each(['property', 'liberty', 'hmmm', 'hmm', 'Krzysztof', 'Nguyen', 'Siobhan', 'przyjaciel', 'schwarz', 'merci beaucoup', 'qwerty123'])('"%s" is not gibberish', async (text) => {
    const { gibberish } = await import('../src/brain/deflect');
    expect(gibberish(text)).toBe(false);
  });
  // (Fix round 2, N7: a vowel-less word of five letters or fewer is never mashing, so the five-letter 'xkcdq' became six-letter 'xkcdqz'.)
  it.each(['asdfgh', 'jjjjj', 'xkcdqz', 'sdfghj', 'qwertyuiop', 'zxcvb', 'asdf ghjk'])('"%s" is gibberish', async (text) => {
    const { gibberish } = await import('../src/brain/deflect');
    expect(gibberish(text)).toBe(true);
  });
  it.each([['Dr John Smith', 'John'], ['Mr. Alex Carter', 'Alex'], ['Prof Jane Doe', 'Jane'], ['Dr Smith', 'Dr Smith'], ['Alex Carter', 'Alex'], ['Sir Elton', 'Sir Elton'], ['Ms', 'Ms']])('first name of "%s" is "%s"', async (full, first) => {
    const { firstNameOf } = await import('../src/brain/prompt');
    expect(firstNameOf(full)).toBe(first);
  });
  it('Stash greets "Dr John Smith" as John', async () => {
    const { addressName } = await import('../src/brain/replyStyle');
    const w = await chat();
    const st = w.s();
    st.profile.name = 'Dr John Smith';
    expect(addressName(st)).toBe('John');
  });
});
