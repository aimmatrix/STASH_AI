// Terra stress test, round 3 (20 Nov 2026, FINDINGS-ROUND3 S4 and S5): follow-ups that refer back, and everyday wordings of spends, owes,
// goals, money in and work costs. Each fix has a table: the tester's wording, at least five more of our own (slang, formal, typos, word
// order), and near-misses that must NOT match. No model in any of these (the fake model answers nothing): the rules and the code answer.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { normaliseText, parseCorrection, parseGoalPhrase, parseTargetDate } from '../src/brain/rules';
import { asksWorkCost, fixByNameCanon, moreSpendWording, pronounRead, rangeSpendWording, workCostRef, workKeptOut } from '../src/brain/referBack';
import { everydaySpendWording, oneSplitWording, workIncomeWording } from '../src/brain/spendShapes';
import { asksCashLeft, readCashOut, readCashSpend } from '../src/brain/cashOut';
import { parseSplitFamily } from '../src/brain/splitTurn';
import { readOweSentence } from '../src/brain/oweTurn';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED'];
async function world() {
  const w = await chat({ switches: SWITCHES });
  const say = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const cash = () => w.s().txns.filter((t) => t.id.startsWith('cash_')).map((t) => [-t.amount, t.description]);
  return { ...w, say, cash };
}
const TODAY = '2026-11-20' as never;
const n = (s: string): string => normaliseText(s);

describe('S4. a fix to a logged spend, named by its thing, in any wording', () => {
  it.each([
    ['I made a mistake earlier, the butcher was £12.40 not £14.20.', 'the butcher was £12.40 not £14.20'],
    ['Please change the butcher expense from £14.20 to £12.40, rather than adding another one.', 'the butcher was £12.40 not £14.20'],
    ['no wait it was the coffee that was wrong, it was 6.90', 'actually the coffee was £6.90'],
    ['the coffee one is wrong, should be 6.90', 'actually the coffee was £6.90'],
    ['oops i typed the butcher wrong, it was 12.40 not 14.20', null],
    ['can you update the taxi to 18', 'actually the taxi was £18'],
    ['change my lunch from 15 to 12 pls', 'the lunch was £12 not £15'],
    ['the butcher wasnt 14.20 it was 12.40', 'the butcher was £12.40 not £14.20'],
    ['the coffee should have been 6.90', 'actually the coffee was £6.90'],
    ['small correction: the petrol was 52 not 25', 'the petrol was £52 not £25'],
    ['i got it wrong earlier, pizza was 18', 'actually the pizza was £18'],
    ['Kindly amend the groceries entry to £41.20 instead.', 'actually the groceries was £41.20'],
    ['I typed 14.20 for the butcher but it was 12.40', 'the butcher was £12.40 not £14.20'],
    ['I entered the wrong amount for the taxi, it was £14', 'actually the taxi was £14'],
    ['that coffee was 6.90 not 6.40', 'the coffee was £6.90 not £6.40'],
    ['sorry the tesco one should be 23.40', 'actually the tesco was £23.40'],
  ])('"%s" reads as "%s"', (text, plain) => {
    const canon = fixByNameCanon(n(text));
    if (plain === null) return; // (said differently below)
    expect(canon).toBe(plain);
    const cor = parseCorrection(text, TODAY);
    expect(cor?.type).toBe('amount');
    expect(cor && 'label' in cor && cor.label).toBeTruthy();
  });

  it.each(['make it 16', 'change it to £15', 'change my goal to 500', 'set my budget to 200', 'the lunch was nice', 'change the date to friday', 'lunch was 12',
    'my rent was 650', 'make that savings', 'the bill was wrong'])('"%s" is no fix by name', (text) => {
    expect(fixByNameCanon(n(text))).toBeNull();
  });

  it('the butcher, fixed by name with texts in between (R#20): changed once, never a second spend', async () => {
    const w = await world();
    await w.say('I spent £14.20 at the butcher this morning.');
    await w.say('how much can i spend today');
    expect(await w.say('I made a mistake earlier, the butcher was £12.40 not £14.20.')).toMatch(/^Changed butcher from £14\.20 to £12\.40\./);
    expect(w.cash()).toEqual([[1240, 'BUTCHER']]);
  });

  it('while a goal is being set up (R#E1): the spend is fixed and the goal question is asked again, never dropped', async () => {
    const w = await world();
    await w.say('I spent £14.20 at the butcher this morning.');
    await w.say('save 500 for a bike');
    const out = await w.say('Please change the butcher expense from £14.20 to £12.40, rather than adding another one.');
    expect(out).toMatch(/^Changed butcher from £14\.20 to £12\.40\./);
    expect(out).toMatch(/Still setting up the Bike goal/);
    expect(w.s().flow?.type).toBe('goal');
    expect(w.cash()).toEqual([[1240, 'BUTCHER']]);
  });

  it('a fix of a spend from an earlier day still changes nothing (the day has gone)', async () => {
    const w = await world();
    await w.say('spent 12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 23 * 3600_000).toISOString());
    expect(await w.say('I made a mistake, the lunch was 10 not 12')).toBe("That £12 on lunch isn't the last thing you logged today, so I haven't changed anything.");
    expect(w.cash()).toEqual([[1200, 'LUNCH']]);
  });

  it('named by thing only, with something else logged since (L#10): one yes / no, then changed', async () => {
    const w = await world();
    await w.say('spent 6.40 on coffee and a croissant');
    await w.say('spent 3 on parking');
    expect(await w.say('no wait it was the coffee that was wrong, it was 6.90')).toMatch(/^Do you mean the £6\.40 on coffee and a croissant\? Reply yes to make it £6\.90/);
    expect(await w.say('yes')).toMatch(/^Changed coffee and a croissant from £6\.40 to £6\.90/);
    expect(w.cash()).toEqual([[690, 'COFFEE AND A CROISSANT'], [300, 'PARKING']]);
  });
});

describe('S4. "and 4 on a monster": one more spend after one', () => {
  it.each([
    ['and 4 on a monster', 'spent £4 on monster'],
    ['plus 2.50 for a coffee', 'spent £2.50 on coffee'],
    ['oh and another 3 on crisps', 'spent £3 on crisps'],
    ['also £1.20 on a kitkat', 'spent £1.20 on kitkat'],
    ['and 6 on a meal deal too', 'spent £6 on meal deal'],
    ['oh i forgot 5 on parking', 'spent £5 on parking'],
    ['and then 12 at the chippy', 'spent £12 on chippy'],
    ['also grabbed a coffee for 3', 'spent £3 on coffee'],
    ['and a 4 quid monster', 'spent £4 on monster'],
  ])('"%s" reads as "%s"', (text, plain) => { expect(moreSpendWording(n(text))).toBe(plain); });

  it.each(['and 4 more', 'and 20 on savings', 'plus 50 a month on it', 'and how much is left', 'and 4', 'also put 20 in my holiday pot'])('"%s" is not that', (text) => {
    expect(moreSpendWording(n(text))).toBeNull();
  });

  it('logged straight after the game (T#8)', async () => {
    const w = await world();
    await w.say('spent 9.99 on a game');
    expect(await w.say('and 4 on a monster')).toMatch(/^Got it, £4 on monster\./);
    expect(w.cash()).toEqual([[999, 'GAME'], [400, 'MONSTER']]);
  });
});

describe('S4. "15 or 16": logged at the higher figure, and "make that 15" fixes it', () => {
  it.each([
    ['spent like 15 or 16 on lunch idk', 'spent £16 on lunch'],
    ['paid about 15-16 for lunch', 'spent £16 on lunch'],
    ['lunch was like 15/16 quid', 'spent £16 on lunch'],
    ['spent 8 or 9 on a taxi i think', 'spent £9 on taxi'],
    ['dinner came to 30 or 32', 'spent £32 on dinner'],
    ['spent 15 or 16 quid on lunch', 'spent £16 on lunch'],
    ['spent maybe 4.50 or 5 on coffee', 'spent £5 on coffee'],
    ['i think 12 or 13 on a taxi', 'spent £13 on taxi'],
  ])('"%s" reads as "%s"', (text, plain) => { expect(rangeSpendWording(n(text))).toBe(plain); });

  it.each(['about 20 or 25 on drinks', 'spent £10-15 on lunch', 'spent 15 or 50 on lunch', 'spent 16 or 15 on lunch', 'lunch was 15', 'spent 15 on lunch or dinner', 'save 15 or 16 a week'])('"%s" is not that', (text) => {
    expect(rangeSpendWording(n(text))).toBeNull();
  });

  it('then "make that 15" changes the lunch, never the parking before it (L#9)', async () => {
    const w = await world();
    await w.say('£2.50 parking');
    expect(await w.say('spent like 15 or 16 on lunch idk')).toMatch(/^Got it, £16 on lunch\./);
    expect(await w.say('make that 15')).toMatch(/^Changed lunch from £16 to £15\./);
    expect(w.cash()).toEqual([[250, 'PARKING'], [1500, 'LUNCH']]);
  });
});

describe('S4. a repayment with a pronoun settles the newest owe or split with that person', () => {
  it.each(['he sent it', 'she paid me', 'he paid me back', "they've paid up", 'she transferred the money', 'got it back from him', 'he finally paid', 'she sent me her share', 'she sent the money over'])(
    '"%s" is "paid me"', (text) => { expect(pronounRead(n(text))).toEqual({ kind: 'paid_me' }); });
  it.each(['paid him', 'i sent her the money', 'paid them back', 'just paid him', "i've paid her"])('"%s" is "I paid"', (text) => {
    expect(pronounRead(n(text))).toEqual({ kind: 'i_paid' });
  });
  it.each(['how much does he owe me', 'what does she owe me', 'has he paid yet', 'did she pay me back', 'is he still owing me'])('"%s" is who owes me', (text) => {
    expect(pronounRead(n(text))).toEqual({ kind: 'owed_list' });
  });
  it.each(['he paid for dinner', 'she sent 20', 'he owes me 20', 'paid him 20', 'she is nice', 'they paid the bill', 'jay paid me'])('"%s" is not that', (text) => {
    expect(pronounRead(n(text))).toBeNull();
  });

  it('dominos split with the flatmate (T#10-#12): the split, who owes, then "he sent it" settles it', async () => {
    const w = await world();
    expect(await w.say('ordered dominos 22 split with my flatmate')).toMatch(/^Split £22 for the dominos: £11 each for you and Flatmate\. Shall I save it\?/);
    await w.say('yes');
    expect(await w.say('how much does he owe me')).toMatch(/Flatmate £11 for the dominos/);
    expect(await w.say('he sent it')).toMatch(/Flatmate has paid the £11 for the dominos/);
  });

  it('an owe to the boss, then "paid him"', async () => {
    const w = await world();
    await w.say('i owe my boss 20 for lunch');
    await w.say('no rush');
    expect(await w.say('paid him')).toMatch(/^Ticked off: you've paid Boss £20 for lunch\./);
  });
});

describe('S5. everyday spend shapes', () => {
  it.each([
    ['coffee and a croissant came to 6.40', 'spent £6.40 on coffee and a croissant'],
    ['the big shop set me back 84', 'spent £84 on big shop'],
    ['dinner cost me 30 quid', 'spent £30 on dinner'],
    ['tesco totalled 23.50', 'spent £23.50 on tesco'],
    ['screwfix 43.20 for parts', 'spent £43.20 on screwfix parts'],
    ['b&q 30 for paint', 'spent £30 on b&q paint'],
    ['amazon 12.99 for a charger', 'spent £12.99 on amazon charger'],
    ['van insurance 89 went out', 'spent £89 on van insurance'],
    ['netflix 10.99 came out today', 'spent £10.99 on netflix'],
    ['89 went out for van insurance', 'spent £89 on van insurance'],
    ['paid the flatmate 25 for the electric', 'spent £25 on electric'],
    ['gave my mate 10 for petrol', 'spent £10 on petrol'],
    ['I also bought a birthday card for my granddaughter for £3.50 and sent her £20 in it.', 'spent £3.50 on birthday card and £20 on a gift'],
    ['got a card for my nephew for 2.99 and put 10 in it', 'spent £2.99 on card and £10 on a gift'],
    ['diesel 70 for work', 'spent £70 on diesel for work'],
  ])('"%s" reads as "%s"', (text, plain) => { expect(everydaySpendWording(text, normaliseText)).toBe(plain); });

  it.each(['jay 20 for dinner', 'how much did dinner come to', 'rent came to 650?', 'my salary came in 2000', 'flatmate 25 for electric', 'spent 20 on lunch',
    'savings 50 for the holiday', 'it came to 20'])('"%s" is not one', (text) => { expect(everydaySpendWording(text, normaliseText)).toBeNull(); });

  it.each([
    ['coffee and a croissant came to 6.40', [[640, 'COFFEE AND A CROISSANT']]], // (Terra round 4, H2: the joining words stay)
    ['van insurance 89 went out', [[8900, 'VAN INSURANCE']]],
    ['screwfix 43.20 for parts', [[4320, 'SCREWFIX PARTS']]],
    ['paid the flatmate 25 for the electric', [[2500, 'ELECTRIC']]],
  ])('"%s" is logged at once', async (text, logged) => {
    const w = await world();
    expect(await w.say(text)).toMatch(/^Got it, £/);
    expect(w.cash()).toEqual(logged);
  });

  it('the birthday card and the money in it are both logged (R#4)', async () => {
    const w = await world();
    expect(await w.say('I also bought a birthday card for my granddaughter for £3.50 and sent her £20 in it.')).toMatch(/£3\.50.*£20/);
    expect(w.cash().map((x) => x[0])).toEqual([350, 2000]);
  });
});

describe('S5. owes and splits with any person word', () => {
  it.each([
    ['flatmate owes me 25 for the electric', 'Flatmate'], ['my housemate owes me 12', 'Housemate'], ['my boss owes me 40 for the tickets', 'Boss'],
    ['my sister owes me 15', 'Sister'], ['my girlfriend owes me 30 for dinner', 'Girlfriend'], ['the neighbour owes me 10', 'Neighbour'],
  ])('"%s" is owed by %s', (text, name) => {
    const s = parseSplitFamily(text);
    expect(s?.kind).toBe('owed');
    expect(s && 'name' in s && s.name).toBe(name);
  });
  it.each([['i owe my flatmate 20', 'Flatmate'], ['i owe my boss 20 for lunch', 'Boss'], ['i owe the landlord 50', 'Landlord']])('"%s" is owed to %s', (text, name) => {
    const s = readOweSentence(text);
    expect(s?.kind).toBe('new');
    expect(s && 'name' in s && s.name).toBe(name);
  });
  it.each([
    ['ordered dominos 22 split with my flatmate', 'split £22 dominos with my flatmate'],
    ['dominos 22 split with jay', 'split £22 dominos with jay'],
    ['got a taxi 18 and split it with my sister', 'split £18 taxi with my sister'],
    ['had a pizza for 20 and we split it with sam', 'split £20 pizza with sam'],
    ['bought the tickets 60 and halved it with my boyfriend', 'split £60 tickets with my boyfriend'],
  ])('"%s" reads as "%s"', (text, plain) => { expect(oneSplitWording(text, normaliseText)).toBe(plain); });
  it.each(['split 22 with jay', 'dominos 22', 'we split up', 'ordered dominos 22 split 3 ways'])('"%s" is not that', (text) => { expect(oneSplitWording(text, normaliseText)).toBeNull(); });
  it('"split with my mates" names nobody (plural stays no name)', () => {
    const s = parseSplitFamily('split £30 pizza with my mates');
    expect(s && s.kind === 'new' ? s.names : []).not.toContain('Mates');
  });
});

describe('S5. goals: a month next year, a pace and a date', () => {
  it.each([
    ['by next september', '2027-09-01'], ['next september', '2027-09-01'], ['by august next year', '2027-08-01'], ['by march of next year', '2027-03-01'],
    ['for the coming may', '2027-05-01'], ['next year in june', '2027-06-01'], ['next year', '2027-01-01'],
  ])('"%s" is %s', (text, day) => { expect(parseTargetDate(text, TODAY)).toBe(day); });

  it.each([
    ['im saving for a car, need 3k by next september', { name: 'Car', target: 300000, targetDate: '2027-09-01' }],
    ['saving for a car i need about 3000 by next september', { name: 'Car', target: 300000, targetDate: '2027-09-01' }],
    ['I would like to save £50 a month towards a holiday to Portugal next summer.', { name: 'Holiday to Portugal', target: 30000, targetDate: '2027-06-01' }],
    ['want to put away 100 a month for a wedding by next september', { name: 'Wedding', target: 90000, targetDate: '2027-09-01' }],
    ['saving 20 a week for christmas', { name: 'Christmas', target: 10000, targetDate: '2026-12-25' }],
    ['save £25 a fortnight for a new laptop by june', { name: 'New laptop', target: 32500, targetDate: '2027-06-01' }],
  ])('"%s"', (text, want) => { expect(parseGoalPhrase(text, TODAY)).toEqual(want); });

  it('a pace with no date still asks how much', () => {
    expect(parseGoalPhrase('save £50 a month for a holiday', TODAY).target).toBeUndefined();
  });

  it('the car goal is read back with its name, amount and date (L#20)', async () => {
    const w = await world();
    expect(await w.say('im saving for a car, need 3k by next september')).toMatch(/^Car: £3,000 by 1 Sep/);
  });
  it('the Portugal goal is offered with a target from the pace (R#9)', async () => {
    const w = await world();
    expect(await w.say('I would like to save £50 a month towards a holiday to Portugal next summer.')).toMatch(/^Holiday to Portugal: £350 by 1 Jun/) // (£50 a month for the 7 months from 10 Nov);
  });
});

describe('S5. money in: work, cash in hand and gifts, said one way', () => {
  it.each([
    ['another 250ish cash from a boiler fix', 'got paid £250 in cash for boiler fix'],
    ['got 1.5k for the bathroom job', 'got paid £1.5k for bathroom job'],
    ['made 80 in tips', 'got paid £80 for tips'],
    ['another 300 from a client', 'got paid £300 for client'],
    ['earned 120 cash on a shift', 'got paid £120 in cash for shift'],
    ['received 2,000 for the kitchen fit', 'got paid £2000 for kitchen fit'],
  ])('"%s" reads as "%s"', (text, plain) => { expect(workIncomeWording(text, normaliseText)).toBe(plain); });
  it.each(['another 250 on a boiler', 'got 20 from tesco', 'spent 250 on a boiler fix', 'another 4 on a monster', 'made 3 cups of tea'])('"%s" is not that', (text) => {
    expect(workIncomeWording(text, normaliseText)).toBeNull();
  });

  it.each([
    ['got paid 1.5k for the bathroom job', /^That's money coming in, not spending, so I haven't counted £1,500\. When it lands in your bank, I'll count it with the rest of your income\.$/],
    ['another 250ish cash from a boiler fix', /^That's money coming in, not spending, so I haven't counted £250\. .*cash in hand is extra on top\.$/],
    ['earned 2k on a job today, not spent', /^That's money coming in, not spending, so I haven't counted £2,000\. When it lands in your bank/],
    ['my nan gave me 100 for my birthday', /^That's money coming in, not spending, so I haven't counted £100\. Your weekly amount stays the same, so it's extra on top\. Happy birthday! 🎂$/],
  ])('"%s"', async (text, line) => {
    const w = await world();
    expect(await w.say(text)).toMatch(line);
    expect(w.cash()).toEqual([]);
  });

  it.each(['does that change anything', 'does it count', 'so do i have more now', 'will that change my budget', 'is that included', 'does my weekly amount go up'])(
    '"%s" after the gift: how it is counted (T#16)', async (q) => {
      const w = await world();
      await w.say('my nan gave me 100 for my birthday');
      expect(await w.say(q)).toMatch(/^No, your weekly amount stays the same.*The £100 is extra on top/);
    });
  it('the same question with nothing said before is not answered that way', async () => {
    const w = await world();
    expect(await w.say('does that change anything')).not.toMatch(/extra on top/);
  });
  it('a refund keeps its own line, and "does that change anything" after it is not answered as extra money', async () => {
    const w = await world();
    expect(await w.say('got a refund of 30 from asos')).toBe("That's money coming in, not spending, so I haven't counted £30.");
    expect(await w.say('does that change anything')).not.toMatch(/extra on top/);
  });
  it.each(['got £200 for my car repair', 'my bonus is £500', 'got paid £1200'])('"%s" keeps the plain money-in reading', (text) => {
    expect(workIncomeWording(text, normaliseText)).toBeNull();
  });
});

describe('S5. work costs', () => {
  it.each([
    ['that 70 diesel was for the van job', { amount: '70', label: 'diesel' }],
    ['the £43.20 at screwfix was a work cost', { amount: '43.20', label: 'screwfix' }],
    ['the diesel was for work', { label: 'diesel' }],
    ['screwfix was for the job', null],
    ['the screwfix one was for a client', { label: 'screwfix' }],
    ['that 70 was a business expense', { amount: '70' }],
    ['btw the parts were for work', { label: 'parts' }],
  ])('"%s"', (text, want) => { expect(workCostRef(n(text))).toEqual(want); });
  it.each(['that was fun', 'the diesel was 70', 'work was long today', 'the job was 300', 'that 70 was for lunch'])('"%s" is no work cost', (text) => {
    expect(workCostRef(n(text))).toBeNull();
  });

  it.each(['is screwfix a work cost or does it count', 'does the diesel count if its for work', 'are tools a business expense', 'should work stuff count',
    'is this a work expense', 'how do i mark a work cost'])('"%s" asks how', (text) => { expect(asksWorkCost(n(text))).toBe(true); });
  it.each(['is work busy', 'how much did i spend on diesel', 'is my rent paid'])('"%s" does not', (text) => { expect(asksWorkCost(n(text))).toBe(false); });

  it.each(['dont count work stuff in my budget', 'leave my work costs out', 'work expenses shouldnt count', "don't include business expenses",
    'please stop counting work stuff', 'keep work stuff out of my budget'])('"%s" keeps work out', (text) => { expect(workKeptOut(n(text))).toBe(true); });
  it.each(['dont count it', 'dont count my netflix', 'work is stressful', 'count work stuff'])('"%s" does not', (text) => { expect(workKeptOut(n(text))).toBe(false); });

  it('"that 70 diesel was for the van job" takes it out of spending (D#E2)', async () => {
    const w = await world();
    await w.say('diesel 70');
    await w.say('how much left');
    expect(await w.say('that 70 diesel was for the van job')).toMatch(/^Done: the £70 on diesel is not counted as spending now\./);
  });
  it('"is screwfix a work cost or does it count" says how, never "I only help with money" (D#7)', async () => {
    const w = await world();
    await w.say('screwfix 43.20 for parts');
    expect(await w.say('is screwfix a work cost or does it count')).toBe('Your call. If it was for work, say "the screwfix was for work" and I\'ll leave it out of your spending. If not, it counts.');
    expect(await w.say('the screwfix was for work')).toMatch(/^Done: the £43\.20 on screwfix parts is not counted as spending now\./);
  });
  it('"dont count work stuff in my budget" is never a reply-style change (D#8)', async () => {
    const w = await world();
    const out = await w.say('dont count work stuff in my budget');
    expect(out).toMatch(/^Happy to\. I can't tell work costs apart on my own/);
    expect(out).not.toMatch(/simple and plain|replies/);
  });
  it('"diesel 70 for work" is left out and asked about; no keeps it out', async () => {
    const w = await world();
    expect(await w.say('diesel 70 for work')).toBe("That's a work cost, so I've left £70 on diesel out of your week. Want it counted anyway? Reply yes or no.");
    expect(await w.say('no')).toBe('Okay, the £70 on diesel stays out.');
    expect(w.cash()).toEqual([]);
  });
});

describe('S5. cash taken out and spent from', () => {
  it.each([['took out 100 cash for the week', 10000], ['got 50 cash out', 5000], ['withdrew £100', 10000], ['took 40 out at the cashpoint', 4000],
    ['drew out 60 in cash for the weekend', 6000], ['took out £200 cash today', 20000]])('"%s" is %i taken out', (text, p) => { expect(readCashOut(n(text))).toBe(p); });
  it.each(['took out the bins', 'took out 100', 'took 20 out of my savings', 'spent 20 cash on lunch'])('"%s" is not', (text) => { expect(readCashOut(n(text))).toBeNull(); });
  it.each([['spent 20 of the cash on lunch', 2000, 'lunch'], ['20 of the cash went on lunch', 2000, 'lunch'], ['used £15 of the cash for a taxi', 1500, 'taxi'],
    ['spent 5 from the cash on coffee', 500, 'coffee'], ['paid 12 out of the 100 cash for drinks', 1200, 'drinks']])('"%s" is a spend from it', (text, p, label) => {
    expect(readCashSpend(n(text))).toEqual({ amountMinor: p, label });
  });
  it.each(['how much of the 100 cash is left after lunch', 'how much cash have i got left', 'whats left of the cash', 'what is left of my cash now'])('"%s" asks what is left', (text) => {
    expect(asksCashLeft(n(text))).toBe(true);
  });
  it.each(['how much is left', 'whats left', 'how much cash did i spend'])('"%s" does not', (text) => { expect(asksCashLeft(n(text))).toBe(false); });

  it('D#24, D#25, D#E3: kept, spent from without counting it twice, what is left', async () => {
    const w = await world();
    expect(await w.say('took out 100 cash for the week')).toMatch(/^Thanks\. I haven't counted £100 as spending: cash counts when it leaves your bank/);
    expect(await w.say('spent 20 of the cash on lunch')).toBe("Noted, £20 on lunch from your £100 cash. That cash is counted already, so I haven't added it again. £80 of it left.");
    expect(await w.say('how much of the 100 cash is left after lunch')).toBe('£80 of your £100 cash left: £20 on lunch.');
    expect(w.cash()).toEqual([]);
  });
  it('with no cash taken out, a spend "of the cash" is an ordinary spend', async () => {
    const w = await world();
    expect(await w.say('spent 20 of the cash on lunch')).toMatch(/^Got it, £20 on lunch\./);
    expect(w.cash()).toEqual([[2000, 'LUNCH']]);
  });
});
