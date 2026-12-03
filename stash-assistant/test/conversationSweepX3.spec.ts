// Review fix 3 (18 Nov 2026), the sweep: 40 NEW loose questions (none from an earlier test set: typos, slang, "and X?" follow-ups, periods
// of every shape, shops, places, purposes), asked in order in one rules-only conversation (no model) by a person with two banks. Each gets
// a useful answer (by code, for the period, subject and account asked) or the honest line; never a wrong one. Before the fixes of this
// round 26 were useful, 12 the honest line and 2 wrong ("how much have i blown this mnth" got this week's status; "what bills are coming
// out in jan" got this week's bills). After: 37 useful, 3 the honest line, 0 wrong. Then 40 more statements and jokes of our own that use
// the answers' words: none gets a code answer (the reviewer's 66 are in askAnswersAttack.spec.ts).
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { accountCompareReply, codeAnswer, gotLead } from '../src/brain/askAnswers';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];
/** The honest line, or "not sure" for a text the rules cannot read at all: never a figure for something else. */
const CANT_OR_UNSURE = /^(?:I can't work that one out without my assistant model right now\.|I'm not sure what you mean\.)/;
const WRONG = /of £[\d,]+ spent\*? this week|here's your week|Coming out this week/;

const SWEEP: [string, RegExp][] = [
  ['how much have i blown this mnth', /^\*£[\d,.]+ spent this month so far/],
  ['wat did i spend yday', /^Your bank hasn't sent any payments for yesterday yet/], // (3 Dec 2026: text-speak is read as the words, brain/slips.ts)
  ['and the day before?', /spent on Sun 8 Nov|Nothing spent on Sun 8 Nov/],
  ['how much did i spend last weekend lol', /spent last weekend \(7 Nov to 8 Nov\)/],
  ['and this weekend?', CANT_OR_UNSURE],
  ['hw much did i spend on food in septmber', /on food in September/],
  ['and in august?', /on food in August/],
  ['how much did i spend 3 weeks ago', /spent the week of 19 Oct \(3 weeks ago\)/],
  ['how much did i spend a month ago', /spent last month \(October\)/],
  ['whats gone out this year so far', /spent this year so far/],
  ['how much did i spend last year', /spent last year \(2025\).*I only have your payments from 9 Nov/s],
  ['what did i spend at tesco this week', /at Tesco this week/],
  ['how much have i spent at pret this month', /at Pret this month/],
  ['how much on deliveroo last month', CANT_OR_UNSURE],
  ['what did amazon cost me in october', /at Amazon in October/],
  ['how much did netflix cost me this year', /at Netflix this year/],
  ['how much can i spend down the pub tonight', /to spend today/],
  ['what can i spend at the market today', /to spend today/],
  ['how much have i got for the weekend away', /what's left of your week/],
  ['what can i spend this week on the kids', /left this week/],
  ['how much money have i got left for lunch', /to spend today/],
  ['anything due next week?', /^(?:Due next week|\*Nothing due next week)/],
  ['what bills are coming out in jan', /^Due in January:/],
  ['when do i get paid next', /next pay is due Mon 30 Nov/],
  ['when am i paid in january', /Pay due in January:\n\n• Sat 9 Jan \(J Smith\)\n• Sat 30 Jan \(ACME LTD\)/],
  ['who pays me money', /ACME LTD: about £2,140 a month/],
  ['whats coming in this month', /Your pay is due Mon 30 Nov \(ACME LTD\)/],
  ['how much came in in october', /came in in October/],
  ['and last month?', /came in last month \(October\)/],
  ['am i spending more than i make', /Money in and spending, month by month/],
  ['where did my money go last month', /Where your money went last month \(October\)/],
  ['and the month before?', /Where your money went in September/],
  ['how much on transport the past fortnight', /on transport in the last 14 days/],
  // (Terra test, 20 Nov 2026: eating out is its own payments, never all food said as it.)
  ['how much did i spend on eating out over the weekend', /on eating out and takeaways last weekend \(7 Nov to 8 Nov\)/],
  ['how close am i to my holiday', /still to save for Holiday/],
  ['how much is left this week tbh', /left this week/],
  ['how much did i spend the week before last', /spent the week of 26 Oct \(2 weeks ago\)/],
  ['yeah how much did i spend in september', /spent in September/],
  ['nah what did last week cost me', /spent last week/],
  ['how much did i spend 2 days ago', /spent on Sun 8 Nov/],
];

const STATEMENTS = [
  'uber was a nightmare last night',
  'tesco had no bread this morning',
  'my mate pays me in pints',
  'who pays me compliments these days',
  'what\'s coming in the post this week',
  'money coming in would be nice lol',
  'i spent the weekend at my mum\'s',
  'the weekend went too fast',
  '2 weeks ago i was in spain',
  'a month ago i started the new job',
  'this year has been mad',
  'last year i saved nothing',
  'what can i spend my time on this weekend',
  'how much do i have to do for the weekend',
  'what have i got left to do today',
  'netflix cost me my sleep',
  'what did amazon deliver today',
  'how much did uber eats get wrong this time',
  'who pays me back for the taxi, jay or sam',
  'is there anything due at the library',
  'when do i get paid in compliments',
  'what went out of fashion this year',
  'what\'s gone out of the fridge',
  'how much did the weekend away cost my parents',
  'the week before last was rough',
  'and the week before that was worse',
  'yes i know how much i spent',
  'no idea where my money went',
  'ok so what did october cost me in sleep',
  'how much have i blown on my mates this year',
  'what can i spend if i win the lottery',
  'how much can i spend on a car with my bonus',
  'how much do i have for the deposit on the flat',
  'i spent 2 days ago crying at work',
  'the shops were rammed today',
  'who pays me more, tesco or aldi',
  'what money is coming in for the charity',
  'how much came in through the door last night',
  'the pub at the weekend was fun',
  'yeah tesco is cheaper than aldi',
];

async function person() {
  const w = await chat({ switches: SWITCHES, llm: null });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  refresh(st, w.clock.now());
  w.store.put(st);
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, ask };
}

describe('review fix 3 sweep: 40 new loose questions, rules only, two banks', () => {
  it('each gets a useful answer or the honest line, never another period, subject or account', async () => {
    expect(SWEEP).toHaveLength(40);
    const w = await person();
    let useful = 0;
    for (const [q, want] of SWEEP) {
      const out = await w.ask(q);
      expect(out, q).toMatch(want);
      expect(out, q).not.toMatch(WRONG);
      if (want !== CANT_OR_UNSURE) useful++;
    }
    expect(useful).toBe(38);
  }, 60_000);
});

describe('review fix 3: 40 more statements and jokes in the answers\' words get no code answer', () => {
  it('none of them, with or without a model', async () => {
    expect(STATEMENTS).toHaveLength(40);
    const w = await person();
    const st = w.s(); const snap = refresh(st, w.clock.now()); const now = w.clock.now();
    for (const t of STATEMENTS) {
      for (const m of [true, false]) expect(codeAnswer(t, st, snap, now, m)?.text ?? null, `${t} (model ${m})`).toBeNull();
      expect(gotLead(t, st, snap), t).toBeNull();
      expect(accountCompareReply(t, st, now), t).toBeNull();
    }
  });
});
