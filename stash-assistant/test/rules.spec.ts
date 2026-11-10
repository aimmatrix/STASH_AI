import { describe, expect, it } from 'vitest';
import {
  cleanGoalName, detectTopic, isAdviceRequest, parseBareAmount, parseGoalPhrase, parseRules, parseTargetDate, splitLeadingReply,
} from '../src/brain/rules';
import type { Intent, Question } from '../src/types';

const today = '2026-11-09'; // a Monday

const pending: Question = {
  id: 'q_p2p_in_j_smith', kind: 'p2p_in', subjectId: 'J SMITH', prompt: 'You get about £200 from J SMITH most months. What is it?',
  options: [
    { key: '1', label: 'Part of my income', effect: { type: 'none' } },
    { key: '2', label: 'Someone paying me back', effect: { type: 'none' } },
    { key: '3', label: 'Something else', effect: { type: 'none' } },
  ],
  allowFreeText: true, impactWeekly: 4600, status: 'asked',
};

function parse(text: string, withQuestion = false) {
  return parseRules(text, { today, ...(withQuestion ? { pendingQuestion: pending } : {}) });
}

type Row = [text: string, type: Intent['type'], check?: Partial<Record<string, unknown>>];

const TABLE: Row[] = [
  // numbers and yes/no
  ['1', 'answer', { optionKey: '1' }],
  ['2', 'answer', { optionKey: '2' }],
  ['3', 'answer', { optionKey: '3' }],
  ['option 2', 'answer', { optionKey: '2' }],
  ['2.', 'answer', { optionKey: '2' }],
  ['yes', 'confirm'],
  ['Yes please', 'confirm'],
  ['yeah', 'confirm'],
  ['yep', 'confirm'],
  ['sure', 'confirm'],
  ['ok', 'confirm'],
  ['go ahead', 'confirm'],
  ['no', 'decline'],
  ['nope', 'decline'],
  ['nah', 'decline'],
  ['no thanks', 'decline'],
  ['cancel', 'decline'],
  ['never mind', 'decline'],
  // daily on / off
  ['daily on', 'daily_on'],
  ['Daily off', 'daily_off'],
  ['turn on daily reminders', 'daily_on'],
  ['turn off the daily reminders', 'daily_off'],
  ['stop the daily texts', 'daily_off'],
  ['morning texts on please', 'daily_on'],
  ['no more morning reminders', 'daily_off'],
  // stop / pause / resume / start
  ['stop', 'pause'],
  ['STOP', 'pause'],
  ['pause', 'pause'],
  ['pause messages', 'pause'],
  ['stop texting me', 'pause'],
  ['resume', 'resume'],
  ['RESUME', 'resume'],
  ['start', 'resume'],
  ['unpause', 'resume'],
  // what can I spend
  ['what can I spend today?', 'spend_today'],
  ['what can i spend', 'spend_today'],
  ['How much can I spend today', 'spend_today'],
  ["what's my daily amount", 'spend_today'],
  ['hey stash what can i spend today please', 'spend_today'],
  ['how much do I have today', 'spend_today'],
  ['today', 'spend_today'],
  // how am I doing
  ['how am I doing', 'week_status'],
  ["how's my week", 'week_status'],
  ['How is it going?', 'week_status'],
  ['how much have I spent', 'week_status'],
  ['how much is left', 'week_status'],
  ["what's left this week", 'week_status'],
  ['how much can I spend this week', 'week_status'],
  ['status', 'week_status'],
  // bills
  ['bills', 'upcoming_bills'],
  ["what's coming out", 'upcoming_bills'],
  ["what's coming out this week?", 'upcoming_bills'],
  ['any bills due', 'upcoming_bills'],
  ['what bills do I have', 'upcoming_bills'],
  ["what's due this week", 'upcoming_bills'],
  // logging spends
  ['spent £12 on lunch', 'log_spend', { amount: 1200, label: 'lunch', category: 'Food' }],
  ['I spent £12 on lunch', 'log_spend', { amount: 1200, label: 'lunch' }],
  ['£4.50 coffee', 'log_spend', { amount: 450, label: 'coffee', category: 'Food' }],
  ['12 quid on a taxi', 'log_spend', { amount: 1200, label: 'taxi', category: 'Transport' }],
  ['spent £8 cash on a haircut', 'log_spend', { amount: 800, label: 'haircut', category: 'Health' }],
  ['paid £30 for shoes', 'log_spend', { amount: 3000, label: 'shoes', category: 'Shopping' }],
  ['bought a coffee for £3', 'log_spend', { amount: 300, label: 'coffee' }],
  ['spent 15 on lunch', 'log_spend', { amount: 1500 }],
  ['lunch £9.50', 'log_spend', { amount: 950, label: 'lunch' }],
  // goals
  ['save £400 for a holiday by march', 'set_goal', { name: 'Holiday', target: 40000, targetDate: '2027-03-01' }],
  ['I want to save £400 for a holiday by March', 'set_goal', { name: 'Holiday', target: 40000, targetDate: '2027-03-01' }],
  ['saving up for a new laptop', 'set_goal', { name: 'New laptop' }],
  ['new goal', 'set_goal'],
  ['put aside £50 for christmas', 'set_goal', { name: 'Christmas', target: 5000, targetDate: '2026-12-25' }],
  ['put £20 in holiday', 'goal_add_money', { goalName: 'Holiday', amount: 2000 }],
  ['add £15 to my holiday pot', 'goal_add_money', { goalName: 'Holiday', amount: 1500 }],
  ['move £10 into my savings goal', 'goal_add_money', { amount: 1000 }],
  ['my goals', 'goals_list'],
  ['goals', 'goals_list'],
  ['how much have I saved', 'goals_list'],
  // help / explain
  ['help', 'help'],
  ['what can you do', 'help'],
  ['why', 'explain'],
  ['why is it £230', 'explain'],
  ['how did you work that out', 'explain'],
  ['explain', 'explain'],
  // small talk
  ['hi', 'smalltalk'],
  ['Hello!', 'smalltalk'],
  ['hey stash', 'smalltalk'],
  ['good morning', 'smalltalk'],
  ['thanks', 'smalltalk'],
  ['thank you', 'smalltalk'],
  ['cheers', 'smalltalk'],
];

describe('rules parser: phrasing table', () => {
  it('has at least 60 phrasings', () => {
    expect(TABLE.length).toBeGreaterThanOrEqual(60);
  });

  it.each(TABLE)('%s -> %s', (text, type, check) => {
    const r = parse(text);
    expect(r.intent.type).toBe(type);
    expect(r.source).toBe('rules');
    expect(r.confidence).toBeGreaterThanOrEqual(0.7);
    for (const [k, v] of Object.entries(check ?? {})) {
      expect((r.intent as Record<string, unknown>)[k]).toEqual(v);
    }
  });
});

describe('rules parser: unsure and unknown', () => {
  it.each(['asdfgh', 'qwerty zxcv', '???', 'blah blah', 'lorem ipsum dolor'])('gibberish %s is unknown with low confidence', (text) => {
    const r = parse(text);
    expect(r.intent.type).toBe('unknown');
    expect(r.confidence).toBeLessThan(0.6);
  });

  it('an empty message is unknown', () => {
    expect(parse('   ').intent.type).toBe('unknown');
  });

  it('a lone amount is a guess: low confidence with alternatives to offer', () => {
    const r = parse('£12');
    expect(r.intent).toMatchObject({ type: 'log_spend', amount: 1200 });
    expect(r.confidence).toBeLessThan(0.6);
    expect((r.alternatives ?? []).length).toBeGreaterThanOrEqual(1);
  });

  it('"daily" alone does not pick on or off', () => {
    const r = parse('daily');
    expect(r.intent.type).toBe('unknown');
    expect(r.alternatives?.map((a) => a.type)).toEqual(['daily_on', 'daily_off']);
  });

  it('a question about buying something is not logged as spending', () => {
    const r = parse('can I afford a £60 jacket this week?');
    expect(r.intent.type).toBe('unknown');
    expect(r.confidence).toBeLessThan(0.6);
  });

  it('income stories are not logged as spending', () => {
    expect(parse('my mum paid me £50').confidence).toBeLessThan(0.6);
  });

  it('"I had 2 coffees" does not turn the 2 into £2', () => {
    expect(parse('I had 2 coffees').intent.type).toBe('unknown');
  });

  it('a question about saving is not a new goal', () => {
    expect(parse('how much should I save each month?').intent.type).not.toBe('set_goal');
  });
});

describe('rules parser: context', () => {
  it('free text while a question is waiting is an answer to it', () => {
    const r = parse('that is my mum paying me back', true);
    expect(r.intent).toMatchObject({ type: 'answer', questionId: pending.id, freeText: 'that is my mum paying me back' });
    expect(r.confidence).toBeGreaterThanOrEqual(0.7);
  });

  it('the same text with nothing waiting is not an answer', () => {
    expect(parse('that is my mum paying me back').intent.type).toBe('unknown');
  });

  it('a clear other request is still that request while a question waits', () => {
    expect(parse('what can I spend today?', true).intent.type).toBe('spend_today');
    expect(parse('bills', true).intent.type).toBe('upcoming_bills');
    expect(parse('stop', true).intent.type).toBe('pause');
  });

  it('a numbered reply carries the pending question id', () => {
    expect(parse('2', true).intent).toMatchObject({ type: 'answer', questionId: pending.id, optionKey: '2' });
  });

  it('a bare amount while a question waits answers it', () => {
    expect(parse('£150', true).intent).toMatchObject({ type: 'answer', freeText: '£150' });
  });

  it('skip answers with skip', () => {
    expect(parse('skip', true).intent).toMatchObject({ type: 'answer', freeText: 'skip' });
  });

  it('a question while a question waits is not swallowed as an answer', () => {
    expect(parse('should I buy a laptop?', true).intent.type).toBe('unknown');
  });

  it('free text in a goal flow reads as an answer', () => {
    const r = parseRules('holiday', { today, flow: { type: 'goal', awaiting: 'name', draft: {} } });
    expect(r.intent.type).toBe('answer');
  });
});

describe('goal dates', () => {
  it.each([
    ['by march', '2027-03-01'],
    ['by March', '2027-03-01'],
    ['14 march', '2027-03-14'],
    ['march 14th', '2027-03-14'],
    ['by 14th March 2028', '2028-03-14'],
    ['christmas', '2026-12-25'],
    ['in 3 months', '2027-02-09'],
    ['in 6 weeks', '2026-12-21'],
    ['in a year', '2027-11-09'],
    ['summer', '2027-06-01'],
    ['next year', '2027-01-01'],
    ['by november', '2027-11-01'],
    ['march 2027', '2027-03-01'],
    ['end of the year', '2026-12-31'],
  ])('%s -> %s', (text, expected) => {
    expect(parseTargetDate(text, today)).toBe(expected);
  });

  it('is undefined when there is no date', () => {
    expect(parseTargetDate('a holiday', today)).toBeUndefined();
    expect(parseTargetDate('£400', today)).toBeUndefined();
  });

  it('christmas on Christmas Day means next year', () => {
    expect(parseTargetDate('christmas', '2026-12-25')).toBe('2027-12-25');
  });

  it('a month name inside another word is not a date', () => {
    expect(parseTargetDate('for my marriage', today)).toBeUndefined();
  });

  it('clamps month arithmetic', () => {
    expect(parseTargetDate('in 1 month', '2026-01-31')).toBe('2026-02-28');
  });
});

describe('goal phrases and amounts', () => {
  it('pulls name, target and date out of one sentence', () => {
    expect(parseGoalPhrase('save £400 for a holiday by March', today)).toEqual({ name: 'Holiday', target: 40000, targetDate: '2027-03-01' });
  });

  it('leaves missing parts out', () => {
    expect(parseGoalPhrase('save £400', today)).toEqual({ target: 40000 });
    expect(parseGoalPhrase('save for a holiday', today)).toEqual({ name: 'Holiday' });
  });

  it('reads a bare amount reply', () => {
    expect(parseBareAmount('400')).toBe(40000);
    expect(parseBareAmount('£1,200')).toBe(120000);
    expect(parseBareAmount('£12.50')).toBe(1250);
    expect(parseBareAmount('about £150 a week')).toBe(15000);
    expect(parseBareAmount('holiday')).toBeNull();
  });
});

describe('topics', () => {
  it('advice topics', () => {
    for (const t of ['should I invest my leftover?', 'is bitcoin a good idea', 'can I get a loan', 'which credit card is best',
      'what should I do about my pension', 'how do I save tax', 'should I open an ISA', 'are stocks worth it']) {
      expect(isAdviceRequest(t), t).toBe(true);
      expect(detectTopic(t)?.kind, t).toBe('advice');
    }
  });

  it('council tax and student loan are bills, not advice', () => {
    expect(isAdviceRequest('when is my council tax due')).toBe(false);
    expect(isAdviceRequest('when does my student loan land')).toBe(false);
  });

  it('afford questions carry the amount and what it is', () => {
    expect(detectTopic('can I afford a £60 jacket this week?')).toEqual({ kind: 'afford', amount: 6000, label: 'jacket' });
    expect(detectTopic('could I spend £45 on shoes')).toEqual({ kind: 'afford', amount: 4500, label: 'shoes' });
    expect(detectTopic('can I afford £60 this week')).toEqual({ kind: 'afford', amount: 6000 });
  });

  it('other open questions', () => {
    expect(detectTopic('is it normal to spend this much on food?')?.kind).toBe('open');
    expect(detectTopic('asdfgh')).toBeNull();
  });
});

describe('goal phrases and yes-plus-more (iMessage test, 9 Nov)', () => {
  const today = '2026-11-09';
  it('finds the goal name in "so I can go to…" and "to buy…"', () => {
    expect(parseGoalPhrase('save £500 so I can go to Italy', today)).toEqual({ name: 'Italy', target: 50000 });
    expect(parseGoalPhrase('save £300 so we can buy a car', today)).toMatchObject({ name: 'Car' });
    expect(parseGoalPhrase('goal for £500 next summer to go Italy', today)).toEqual({ name: 'Italy', target: 50000, targetDate: '2027-06-01' });
    expect(parseGoalPhrase('£500 for a holiday so I can relax', today)).toMatchObject({ name: 'Holiday' });
  });
  it('reads "next summary" as next summer only after a time word', () => {
    expect(parseTargetDate('next summary', today)).toBe('2027-06-01');
    expect(parseTargetDate('send me a summary', today)).toBeUndefined();
  });
  it('"set a goal" anywhere in the text starts one', () => {
    expect(parseRules('I want set a goal for £500 to go Italy', { today }).intent).toMatchObject({ type: 'set_goal', name: 'Italy', target: 50000 });
  });
  it('splits a leading yes or no from the rest', () => {
    expect(splitLeadingReply('Yeah that works I want set a goal')).toEqual({ reply: 'confirm', rest: 'I want set a goal' });
    expect(splitLeadingReply('no, and show my goals please')).toEqual({ reply: 'decline', rest: 'show my goals please' });
    expect(splitLeadingReply('yes please')).toBeNull();
    expect(splitLeadingReply('yesterday I spent £5 on lunch')).toBeNull();
  });
});

describe('goal names with naira amounts', () => {
  it('drops a ₦ amount from a goal name, like a £ one', () => {
    expect(cleanGoalName('£500 lagos')).toBe('Lagos');
    expect(cleanGoalName('₦500,000 lagos')).toBe('Lagos');
    expect(cleanGoalName('₦500k lagos')).toBe('Lagos');
  });
  it('drops "naira" and "ngn" amounts from a goal name', () => {
    expect(cleanGoalName('500000 naira lagos')).toBe('Lagos');
    expect(cleanGoalName('500000 ngn lagos')).toBe('Lagos');
  });
  it('leaves existing £ and word cases as they were', () => {
    expect(cleanGoalName('500 quid holiday')).toBe('Holiday');
    expect(cleanGoalName('a holiday fund')).toBe('Holiday');
  });
});
