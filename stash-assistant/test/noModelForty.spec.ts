// Review fix 2 (18 Nov 2026, finding 8): with the assistant model down (the state today), 40 loosely worded ordinary questions of our
// own (none of them a phrasing the code answers' own tests use), asked in one conversation with no model. Each gets a useful answer (the
// right figure for the right thing and period), an honest "can't" (it says it cannot, and offers what it can), or it is a wrong or
// confident miss (an answer about another period or thing). Target: no wrong or confident miss; at least 30 useful.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];

/** [question, what a useful answer holds]. */
const FORTY: [string, RegExp][] = [
  ['how much did i spend in september', /^\*£[\d,.]+ spent in September/],
  ['what did i spend over the past fortnight', /spent in the last 14 days/],
  ['total spending last month?', /spent last month \(October\)/],
  ['how much money went out yesterday', /spent yesterday|Nothing spent yesterday/],
  ['hows my week looking', /of £[\d,]+ spent/],
  ['whats left to spend today', /to spend today|left for today/],
  ['cash left for the week?', /left this week/],
  ["when's my next pay", /Your next pay is due/],
  ['when does my salary come in', /Your next pay is due/],
  ['how many days till payday', /Your next pay is due .* \(\d+ days?\)/],
  ['any bills coming out next week', /Due next week|Nothing due next week/],
  ['what direct debits go out in december', /Due in December/],
  ['how much did i get paid last month', /came in last month \(October\)/],
  ['what did i earn in october', /came in in October/],
  ['how close is my italy holiday', /still to save for Italy holiday/],
  ['how far am i from the holiday goal', /still to save for Holiday/],
  ['how much have i put away for italy', /Italy holiday/],
  ['am i on course for the holiday', /Holiday/],
  ["what's in my saver", /Saver(?: has|:) £90\.00/],
  ['how much in chase rn', /Current account: £454\.34/],
  ["where's my money been going this month", /Where your money went this month/],
  ['what am i spending most on', /Where your money went this month/],
  ['breakdown for last month', /Where your money went last month/],
  ['how much on groceries this month', /on food this month so far/],
  ['how much have i spent on transport in october', /on transport in October/],
  ['what did takeaways cost me last month', /on food last month \(October\)/],
  ['how much did i spend in the last 10 days', /spent in the last 10 days/],
  ['spending yesterday?', /spent yesterday|Nothing spent yesterday/],
  ['how much have i spent so far this month', /spent this month so far/],
  ['money in last month?', /came in last month \(October\)/],
  ['how much have i spent today', /spent today/],
  ['is that a lot', /today/],
  ['what can i still spend this week', /left this week|of £[\d,]+ spent/],
  ['how am i doing for money', /of £[\d,]+ spent|left this week/],
  ["how's the italy goal looking", /Italy holiday/],
  ['when will i hit my holiday target', /Holiday/],
  ["what's due before i get paid", /before your pay|Due before|before payday|Mon 30 Nov/],
  ['how much did i spend on eating out last week', /on food last week/],
  ['show me where my money went last week', /Where your money went last week/],
  ['how much is in plaid?', /Plaid Checking: £18\.00/],
];
/** 20 more, written after the first fixes and run blind (14 useful, 6 honest, 0 wrong on first run); kept as a check of no wrong answer. */
const TWENTY_MORE: [string, RegExp][] = [
  ['what did i spend in august', /spent in August/], ['how much did i blow last week', /spent last week/], ['spent much this month?', /spent this month/],
  ['whens my wages due', /Your next pay is due/], ['when am i getting paid next', /Your next pay is due/], ['bills due this month', /Due for the rest of this month|Nothing due/],
  ['anything due in january', /Due in January|Nothing due in January/], ['how much did i make last month', /came in last month/], ['income in september?', /came in in September/],
  ['how much left in plaid', /Plaid Checking/], ["how's my holiday fund doing", /Holiday/], ['how much more to save for italy', /still to save for Italy/],
  ['where did all my money go in october', /Where your money went in October/], ['what are my top categories', /Where your money went this month/],
  ['how much on travel last month', /on transport last month/], ['how much went on subscriptions in october', /on subscriptions in October|Nothing on subscriptions in October/],
  ['how much have i got left for the rest of the week', /left this week/], ['anything left for today?', /to spend today|left for today/],
  ['how much did i spend over the last 3 days', /spent in the last 3 days/], ['what did i spend on food the week before last', /food/],
];
const HONEST = /^I can't work that one out|^I can't see|I only have your payments from/;
/** A confident answer about the wrong thing: the week's status, or a code answer's figure, given for another period or subject. */
const CONFIDENT = /of £[\d,]+ spent|spent (?:today|yesterday|this|last|in)|Where your money went|still to save|Your next pay is due|^Due |came in|left this week|to spend today|Your accounts|: £[\d,.]+/;

async function run(set: [string, RegExp][]) {
  {
    const w = await chat({ switches: SWITCHES, llm: null });
    const st = w.s();
    seedTwoBanksAndGoals(st, w.clock.now());
    for (const q of st.questions) q.status = 'answered';
    refresh(st, w.clock.now());
    w.store.put(st);
    const rows: { q: string; verdict: 'useful' | 'honest' | 'wrong'; out: string }[] = [];
    for (const [q, want] of set) {
      w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
      const out = (await w.say(q)).join('\n//\n');
      // (An honest line first: it may name the very figure it offers, "I can tell you how much you spent yesterday".)
      const verdict = HONEST.test(out) ? 'honest' : want.test(out) ? 'useful' : CONFIDENT.test(out) ? 'wrong' : 'honest';
      rows.push({ q, verdict, out });
    }
    const count = (v: string) => rows.filter((r) => r.verdict === v).length;
    const report = `useful ${count('useful')}, honest ${count('honest')}, wrong ${count('wrong')}\n${rows.filter((r) => r.verdict !== 'useful').map((r) => `${r.verdict.toUpperCase()} ${JSON.stringify(r.q)} -> ${JSON.stringify(r.out.slice(0, 200))}`).join('\n')}`;
    if (process.env.FORTY_REPORT) writeFileSync(`${process.env.FORTY_REPORT}.${set.length}`, `${report}\n\nALL:\n${rows.map((r) => `${r.verdict} ${JSON.stringify(r.q)} -> ${JSON.stringify(r.out.slice(0, 160))}`).join('\n')}\n`);
    return { count, report };
  }
}

describe('no model: ordinary questions', () => {
  it('40: none is a wrong or confident miss; at least 30 are useful', async () => {
    expect(FORTY).toHaveLength(40);
    const { count, report } = await run(FORTY);
    expect(count('wrong'), report).toBe(0);
    expect(count('useful'), report).toBeGreaterThanOrEqual(30);
  });

  it('20 more: none is a wrong or confident miss', async () => {
    const { count, report } = await run(TWENTY_MORE);
    expect(count('wrong'), report).toBe(0);
    expect(count('useful'), report).toBeGreaterThanOrEqual(15);
  });
});
