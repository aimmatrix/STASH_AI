// Terra stress test, round 5 (20 Nov 2026, FINDINGS-ROUND5 F1-F4: a second hidden paraphrase set on fix/assistant-terra-combined @ee53a6de).
// Each item is fixed in its mechanism (referBack.ts, plainWords.ts, splitTurn.ts, the goal parser) and proved here with the tester's
// wording, our own paraphrases, and the near misses that must NOT match. No live model: the fake model answers nothing, or what a test
// scripts.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { eachFixRead, lentWording, ordinalRemovalRead, partPaidRead, pronounRead, sameAgainRead } from '../src/brain/referBack';
import { removalWording, spendWording } from '../src/brain/plainWords';
import { parseSplitFamily } from '../src/brain/splitTurn';
import { goalPaceChange, goalPaceOf, normaliseText } from '../src/brain/rules';
import type { ChatContext, IntentResult } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
const n = (t: string): string => normaliseText(t);

/** A person (sam unless named), and a fake model that classifies and answers only what a test scripts. */
async function world(o: { persona?: string; reply?: string | Record<string, string>; classify?: Record<string, IntentResult['intent']> } = {}) {
  const llm = new FakeLlm({
    classify: (t: string, _ctx: ChatContext) => (o.classify?.[t] ? ({ intent: o.classify[t], confidence: 0.9 } as IntentResult) : null),
    reply: (t: string) => (typeof o.reply === 'string' ? o.reply : o.reply?.[t] ?? null),
    structured: null,
  });
  const w = await chat({ switches: SWITCHES, llm, ...(o.persona ? { persona: o.persona } : {}) });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const cash = () => w.s().txns.filter((t) => t.id.startsWith('cash_')).map((t) => [-t.amount, t.description] as const);
  return { ...w, llm, say, cash };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// F1. Lending and owes said without "owes me" up front; a part paid back
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F1a. money lent, in the everyday words, is the owed sentence', () => {
  it.each([
    // Terra
    ['lent my cousin 50', 'my cousin owes me £50'],
    ['paid 6 for a cinema ticket for my mate, he owes me', 'my mate owes me £6 for cinema ticket'],
    // the finding's paraphrases
    ['loaned my mate 20', 'my mate owes me £20'], ['my brother borrowed 40 off me', 'my brother owes me £40'],
    ["covered my sister's bus fare 5", 'my sister owes me £5 for bus fare'], ['spotted my mate a tenner', 'my mate owes me £10'],
    // ours
    ['lent 50 to my cousin', 'my cousin owes me £50'], ['i lent jay 30 for the train', 'jay owes me £30 for train'],
    ['just loaned my uncle 100 quid', 'my uncle owes me £100'], ['my colleague borrowed 15 from me for lunch', 'my colleague owes me £15 for lunch'],
    ['subbed my mate a fiver', 'my mate owes me £5'], ['lent my auntie £60 yesterday', 'my auntie owes me £60'],
    ['bought my mate a pint 5 he owes me', 'my mate owes me £5 for pint'], ['got a ticket for my sister 12, she\'ll pay me back', 'my sister owes me £12 for ticket'],
    ["paid for my boss's lunch 14 and he said he'd pay me back", 'my boss owes me £14 for lunch'], ['covered my mate 12 for lunch', 'my mate owes me £12 for lunch'],
    ['lent my little brother 20', 'my brother owes me £20'], ['spotted jay 20', 'jay owes me £20'],
  ])('"%s" -> "%s"', (t, want) => { expect(lentWording(n(t))).toBe(want); });

  it.each([
    'cheers mate', 'lent mate 20', 'lent him 50', 'lent it out', 'bought my mum flowers 20', 'paid 6 for a cinema ticket', 'paid 6 for a cinema ticket for my mate',
    'my brother lent me 40', 'borrowed 40 off my brother', 'i owe my cousin 50', 'my cousin owes me 50', 'lent my cousin some money', 'got my mate a pint',
    'gave my brother 20 cash', 'how much did i lend my cousin',
  ])('near miss: "%s" is not', (t) => { expect(lentWording(n(t))).toBeNull(); });

  it.each([
    ['my mate owes me £6 for cinema ticket', 'Mate', 600], ['my friend owes me £20', 'Friend', 2000], ['my cousin owes me £50', 'Cousin', 5000],
    ['my niece owes me £5', 'Niece', 500], ['jay owes me £30 for train', 'Jay', 3000],
  ])('the owed sentence "%s" names %s', (t, name, amount) => {
    const s = parseSplitFamily(t);
    expect(s).toMatchObject({ kind: 'owed', name, amountMinor: amount });
  });
  it.each(['cheers mate owes me 20', 'split £20 with my mate', 'my mates owe me 20', 'thanks mate'])('near miss: "%s" names no Mate', (t) => {
    const s = parseSplitFamily(t);
    expect(s && 'name' in s ? s.name : undefined).not.toBe('Mate');
  });
  it('"split £20 with my mate Jay" still names Jay', () => {
    expect(parseSplitFamily('split £20 with my mate Jay')).toMatchObject({ kind: 'new', names: ['Jay'] });
  });
});

describe('F1b. a part paid back', () => {
  it.each([
    ['he gave me 20 of it back', { amount: '£20' }], ['she paid me back 20', { amount: '£20' }], ['he paid back half', { half: true }],
    ['he paid 20 back', { amount: '£20' }], ["she's paid me 15 so far", { amount: '£15' }], ['they sent me half of it', { half: true }],
    ['got 20 of it back', { amount: '£20' }], ['got 20 back from him', { amount: '£20' }], ['he gave me a tenner back', { amount: '£10' }],
    ['my cousin sent me 20 of it', { amount: '£20' }],
  ])('"%s"', (t, want) => { expect(partPaidRead(n(t), 'Cousin')).toEqual(want); });
  it.each(['she sent 20', 'he paid me back', 'he owes me 20', 'paid him 20', 'i gave him 20 back', 'he gave me 20 for my birthday', 'my sister sent me 20 of it'])(
    'near miss: "%s"', (t) => { expect(partPaidRead(n(t), 'Cousin')).toBeNull(); });
  it.each(['how much is he still owing me', 'how much does he still owe', "what's she still owing me"])('"%s" is who owes me', (t) => {
    expect(pronounRead(n(t))).toEqual({ kind: 'owed_list' });
  });
});

describe('F1 through the router', () => {
  it('hJ: lent, a part back, and how much is left, before it is saved', async () => {
    const w = await world();
    expect(await w.say('lent my cousin 50')).toBe('Cousin owes you £50. Shall I save it?');
    expect(await w.say('he gave me 20 of it back')).toBe('Got it, £20 back, so Cousin owes you £30. Shall I save it?');
    expect(await w.say('how much does he still owe')).toBe('Cousin owes you £30, not saved yet. Reply yes to save it.');
    expect(await w.say('yes')).toMatch(/Cousin owes you £30/);
    expect(w.cash()).toEqual([]);
  });
  it('saved first: the part ticked off, then who owes what', async () => {
    const w = await world();
    await w.say('loaned my mate 20');
    expect(await w.say('yes')).toMatch(/^Split saved: Mate owes you £20\./);
    expect(await w.say('he paid back half')).toBe('Got it, Mate paid £10. £10 left.');
    expect(await w.say('how much is he still owing me')).toBe('Owed to you: Mate £10.');
  });
  it('the whole lot back before it is saved: nothing to save', async () => {
    const w = await world();
    await w.say('my brother borrowed 40 off me');
    expect(await w.say('he gave me 40 back')).toBe("Nice, so nothing to save. I've left it.");
    expect(w.s().flow).toBeUndefined();
  });
  it.each([
    ['paid 6 for a cinema ticket for my mate, he owes me', 'Mate owes you £6 for the cinema ticket. Shall I save it?'],
    ["covered my sister's bus fare 5", 'Sister owes you £5 for the bus fare. Shall I save it?'],
    ['spotted my mate a tenner', 'Mate owes you £10. Shall I save it?'],
  ])('hM: "%s" is the owe, never "money between you and someone else"', async (t, want) => {
    const w = await world();
    expect(await w.say(t)).toBe(want);
    expect(w.cash()).toEqual([]);
  });
  it('"lent my cousin 50?" (a question) is never read back as an owe', async () => {
    const w = await world();
    expect(await w.say('lent my cousin 50?')).not.toMatch(/Shall I save it/);
  });
  it('"cheers mate" after it is thanks, never a person', async () => {
    const w = await world();
    await w.say('spotted my mate a tenner');
    expect(await w.say('cheers mate')).not.toMatch(/Mate owes|owes you/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F2. Follow-ups that refer to the last spend(s)
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F2a. one more of the spend just logged', () => {
  it.each([
    ['and another 8 lol', { amount: '£8' }], ['another one', {}], ['same again', {}], ['and one more', {}], ['x2', {}], ['again', {}],
    ['had another', {}], ['oh and another one lol', {}], ['another 9', { amount: '£9' }], ['same again please', {}], ['one more of those', {}],
  ])('"%s"', (t, want) => { expect(sameAgainRead(n(t))).toEqual(want); });
  it.each(['another day', 'once again thanks', 'another thing', 'and another 8 on chips', 'again tomorrow', 'one more question', 'another week gone'])(
    'near miss: "%s"', (t) => { expect(sameAgainRead(n(t))).toBeNull(); });

  it('hI: "and another 8 lol" logs another cocktail at once', async () => {
    const w = await world();
    expect(await w.say('dropped 8 quid on a cocktail')).toMatch(/^Got it, £8 on a cocktail\./);
    expect(await w.say('and another 8 lol')).toMatch(/^Got it, £8 on a cocktail\./);
    const [a, b] = w.cash();
    expect([a?.[0], b?.[0]]).toEqual([800, 800]);
    expect(b?.[1]).toBe(a?.[1]);
  });
  it.each(['another one', 'same again', 'and one more', 'x2'])('"%s" after a coffee: one more coffee', async (t) => {
    const w = await world();
    await w.say('coffee 3.50');
    expect(await w.say(t)).toMatch(/^Got it, £3\.50 on coffee\./);
    expect(w.cash().map((x) => x[0])).toEqual([350, 350]);
  });
  it('with something else said in between, "another one" logs nothing', async () => {
    const w = await world();
    await w.say('coffee 3.50');
    await w.say('what can i spend today');
    await w.say('another one');
    expect(w.cash().map((x) => x[0])).toEqual([350]);
  });
  it('"again?" (a question) logs nothing', async () => {
    const w = await world();
    await w.say('coffee 3.50');
    await w.say('again?');
    expect(w.cash().map((x) => x[0])).toEqual([350]);
  });
});

describe('F2b. a new amount for each of them', () => {
  it.each([
    ['the cocktails were actually 9 each', { label: 'cocktails', amount: '£9' }], ['they were 9 each', { amount: '£9' }],
    ['both were 9', { amount: '£9' }], ['each cocktail was 9', { label: 'cocktail', amount: '£9' }], ['the pints were 5.50 each not 5', { label: 'pints', amount: '£5.50' }],
    ['oh the coffees cost 3.20 each', { label: 'coffees', amount: '£3.20' }], ['both of them were £9 not £8', { amount: '£9' }],
  ])('"%s"', (t, want) => { expect(eachFixRead(n(t))).toEqual(want); });
  it.each(['the cocktail was 9', '2 coffees 3.40 each', 'they were nice', 'the cocktails were great', 'spent 9 each on cocktails'])('near miss: "%s"', (t) => {
    expect(eachFixRead(n(t))).toBeNull();
  });

  it('hI: both cocktails changed, never the week figures', async () => {
    const w = await world();
    await w.say('dropped 8 quid on a cocktail');
    await w.say('and another 8 lol');
    expect(await w.say('the cocktails were actually 9 each')).toMatch(/^Changed both cocktails from £8 to £9 each\./);
    expect(w.cash().map((x) => x[0])).toEqual([900, 900]);
  });
  it('"they were 9 each" names the thing just logged', async () => {
    const w = await world();
    await w.say('pint 5');
    await w.say('same again');
    expect(await w.say('they were 5.50 each')).toMatch(/^Changed both pints from £5 to £5\.50 each\./);
  });
  it('one of them only: an ordinary fix, as before', async () => {
    const w = await world();
    await w.say('dropped 8 quid on a cocktail');
    expect(await w.say('the cocktails were actually 9 each')).not.toMatch(/^Changed both/);
  });
});

describe('F2c. one of them by its place', () => {
  it.each([
    ['forget the second one', { nth: 2 }], ['delete the first cocktail', { nth: 1, label: 'cocktail' }], ['scrap the 2nd one', { nth: 2 }],
    ["the second one didn't happen", { nth: 2 }], ['remove the last cocktail', { nth: 'last', label: 'cocktail' }], ['undo the first one please', { nth: 1 }],
    ['the first one was a mistake', { nth: 1 }],
  ])('"%s"', (t, want) => { expect(ordinalRemovalRead(n(t))).toEqual(want); });
  it.each(['forget it', 'the second week was hard', 'delete the second goal', 'first one', 'second', 'what was the first one'])('near miss: "%s"', (t) => {
    const r = ordinalRemovalRead(n(t));
    expect(r === null || (r.label !== undefined && /week|goal/.test(r.label))).toBe(true);
  });

  it('hI: "forget the second one" takes the newer cocktail off', async () => {
    const w = await world();
    await w.say('dropped 8 quid on a cocktail');
    await w.say('and another 8 lol');
    expect(await w.say('forget the second one')).toMatch(/^Removed: £8 on a cocktail\./);
    expect(w.cash().map((x) => x[0])).toEqual([800]);
  });
  it('"delete the first one" among today\'s lunch and coffee: the lunch', async () => {
    const w = await world();
    await w.say('lunch 12.50');
    await w.say('coffee 3.20');
    expect(await w.say('delete the first one')).toMatch(/^Removed: £12\.50 on lunch\./);
    expect(w.cash().map((x) => x[1])).toEqual(['COFFEE']);
  });
  it('one spend only: nothing to count among, read as before', async () => {
    const w = await world();
    await w.say('lunch 12.50');
    expect(await w.say('forget the second one')).not.toMatch(/^Removed/);
    expect(w.cash().length).toBe(1);
  });
});

describe('F2d. "nah dont log that, it was a gift card": the spend just logged comes off', () => {
  it.each([
    'nah dont log that, it was a gift card', "don't count that", 'take that off', 'that one doesnt count', 'paid with a voucher', 'no dont log it',
    'oops take that off', 'i used a gift card', 'it was on a gift card', "don't log that cos i returned it", 'nah that one doesnt count',
  ])('"%s" -> undo that', (t) => { expect(removalWording(t)).toBe('undo that'); });
  it.each(['it was a gift card', 'bought a gift card 20', 'dont log my lunch tomorrow', 'take off', 'nah', 'dont', 'dont count my savings'])('near miss: "%s"', (t) => {
    expect(removalWording(t)).not.toBe('undo that');
  });

  it.each(['nah dont log that, it was a gift card', 'paid with a voucher', 'take that off', "that one doesn't count"])('hJ: "%s" after the phone case', async (t) => {
    const w = await world();
    expect(await w.say('bought a phone case 12')).toMatch(/^Got it, £12 on phone case\./);
    expect(await w.say(t)).toMatch(/^Removed: £12 on phone case\./);
    expect(w.cash()).toEqual([]);
  });
});

describe('F2e. "parts for the boiler 43.20 innit" is a spend, logged; "scrap it" then takes the boiler, never the tyres', () => {
  it.each([
    ['parts for the boiler 43.20 innit', 'spent £43.20 on parts for the boiler'], ['parts for the boiler 43.20 lol', 'spent £43.20 on parts for the boiler'],
    ['new hoover 89.99 tbh', 'spent £89.99 on new hoover'], ['lunch 12.50 innit', 'spent £12.50 on lunch'], ['taxi 14.50 ngl', 'spent £14.50 on taxi'],
  ])('"%s" -> "%s"', (t, want) => { expect(spendWording(t)).toBe(want); });
  it.each(['parts for the boiler innit', 'lol', 'innit', 'whats left innit'])('near miss: "%s"', (t) => { expect(spendWording(t)).toBeNull(); });

  it('hN through the router', async () => {
    const w = await world({ persona: 'jay' });
    await w.say('bought tyres for the car 180 yesterday');
    await w.say('that was for work tbh');
    expect(await w.say('parts for the boiler 43.20 innit')).toMatch(/^Got it, £43\.20 on parts for the boiler\./);
    expect(await w.say('scrap it')).toMatch(/^Removed: £43\.20 on parts for the boiler\./);
    expect(w.cash()).toEqual([[18000, 'TYRES FOR THE CAR']]);
  });
  it('a whole number with a filler word: read back, never the open answer\'s afford line', async () => {
    const t = 'parts for the boiler 43 innit';
    const w = await world({ reply: { [t]: "Spending £43 is more than the £32 you've got left today, but it fits this week." } });
    expect(await w.say(t)).toBe('Log £43 on parts for the boiler? Reply yes or no.');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F3. A goal said only as a pace
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F3. a pace alone starts a goal (3 months, said so); "make it 30 a week" changes the pace', () => {
  it.each([
    ['want to save 25 a week for festival tickets', { each: 2500, unit: 'week' }], ['put away 40 a month for a car', { each: 4000, unit: 'month' }],
    ['save £15 every week for a new bike', { each: 1500, unit: 'week' }], ['i want to save 20 quid a fortnight for a holiday', { each: 2000, unit: 'fortnight' }],
    ['saving 50 monthly for a wedding', { each: 5000, unit: 'month' }], ['save £10 per week towards a ps5', { each: 1000, unit: 'week' }],
  ])('pace of "%s"', (t, want) => { expect(goalPaceOf(t)).toEqual(want); });
  it.each(['save 500 for a holiday', 'save for a holiday', 'gym is 25 a month?'])('no pace: "%s"', (t) => {
    if (t.endsWith('?')) { expect(goalPaceChange(t)).toBeNull(); return; }
    expect(goalPaceOf(t)).toBeNull();
  });
  it.each([
    ['make it 30 a week', 3000], ['30 a week instead', 3000], ['can we do 30 a week', 3000], ['actually 40 a month', 4000], ['up it to £30 weekly', 3000],
    ['change it to 35 a week', 3500], ['lets do 20 a fortnight', 2000],
  ])('change "%s" -> %i', (t, each) => { expect(goalPaceChange(t)?.each).toBe(each); });
  it.each(['make it 30', '30', 'make it smaller', 'make it august', 'spent 30 a week on lunch', 'my rent is 30 a week', 'save 30 a week for a car'])(
    'near miss: "%s" is no pace change', (t) => { expect(goalPaceChange(t)).toBeNull(); });

  it('hK through the router: started from the pace, the pace changed, then yes', async () => {
    const w = await world({ persona: 'priya' });
    const first = await w.say('want to save 25 a week for festival tickets');
    expect(first).toMatch(/^Festival tickets: £325 by .* is \*£25 a week\*\./);
    expect(first).toContain("I've set it for 3 months at £25 a week. Say a date or a total if you want it different.");
    const second = await w.say('make it 30 a week');
    expect(second).toMatch(/^Festival tickets: £390 by .* is \*£30 a week\*\./);
    expect(second).not.toMatch(/left the Festival tickets goal|Did you mean/);
    expect(await w.say('yes')).toMatch(/^Done, Festival tickets is on with \*£30 a week\* set aside/);
  });
  it.each(['put away 40 a month for a car', 'save £15 every week for a new bike', 'i want to save 20 quid a fortnight for a holiday'])('"%s": read back, no amount asked', async (t) => {
    const w = await world();
    const out = await w.say(t);
    expect(out).toMatch(/I've set it for 3 months at £\d+ a (?:week|month|fortnight)\./);
    expect(out).not.toMatch(/How much do you want to save/);
  });
  it('a pace with a date keeps the date, and "make it 30 a week" keeps it too', async () => {
    const w = await world();
    const out = await w.say('save 25 a week for a holiday by march');
    expect(out).not.toContain("I've set it for 3 months");
    const day = w.s().flow?.type === 'goal' ? (w.s().flow as { draft: { targetDate?: string } }).draft.targetDate : undefined;
    await w.say('make it 30 a week');
    expect((w.s().flow as { draft: { targetDate?: string } }).draft.targetDate).toBe(day);
  });
  it('a total said: "save 500 for a holiday" still asks by when', async () => {
    const w = await world();
    expect(await w.say('save 500 for a holiday')).toMatch(/By when\?/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// F4. A plain "Did you mean" menu let go: no "nothing was saved" line
// ---------------------------------------------------------------------------------------------------------------------------------

describe('F4. a menu that offered nothing to save is let go quietly', () => {
  const menu = (w: Awaited<ReturnType<typeof world>>, options: unknown[]) => {
    w.store.require(w.userId).flow = { type: 'clarify', originalText: 'card thing', options, attempts: 0, at: w.clock.now().toISOString() } as never;
  };
  it.each(['when does my student loan land', "when's my student loan due in", 'what can i spend today'])('"%s" after "Did you mean…": answered, no let-go line', async (t) => {
    const w = await world({ persona: 'priya' });
    menu(w, [{ type: 'week_status' }, { type: 'spend_today' }]);
    const out = await w.say(t);
    expect(out).not.toMatch(/let the earlier question go|nothing was saved/);
  });
  it('near miss: a menu offering to log a spend still says it was not logged', async () => {
    const w = await world();
    menu(w, [{ type: 'log_spend', amount: 1200, label: 'lunch' }, { type: 'goal_add_money', amount: 1200 }]);
    expect(await w.say('what can i spend today')).toMatch(/I haven't logged the £12/);
  });
});
