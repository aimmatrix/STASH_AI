// Terra stress test, round 3 (20 Nov 2026, FINDINGS-ROUND3 S6): answers about the wrong period or scope, sums that did not add up,
// what-ifs, Christmas, exact pence, a bank double charge, a bill worry, and questions about Stash itself. Each table holds the Terra
// wording first, then paraphrases of our own (slang, formal, typos, word order), then the near misses that must NOT get the answer.
// No model in any of these (the fake model answers nothing): the code answers every one, as it must before any model in the live app.
// People: Leah = 'sam', Tom = 'priya', Dev = 'jay', Ruth = 'alex' (the personas the tester's chats were set up with), joined 20 Nov 2026.
import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { signUp } from './support/signUp';
import { DEMO_SWITCHES } from './support/chat';
import { productReply } from '../src/brain/productTurn';
import { _test as more } from '../src/brain/moreAnswers';
import type { Deps, Txn } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'PHOTO_SPLIT_ENABLED', 'CONVO_TOPIC_ENABLED', 'DATA_VIEW_ENABLED', 'CATEGORY_PLAN_ENABLED'];

/** A person who joined on Fri 20 Nov 2026 at 08:00, set-up questions answered, texting from 09:00 (as the tester's chats were). */
async function person(persona: 'sam' | 'priya' | 'jay' | 'alex') {
  vi.unstubAllEnvs();
  for (const f of SWITCHES) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock(londonAt('2026-11-20', '08:00').toISOString());
  const deps: Deps = { store, clock, llm: new FakeLlm({ classify: null, reply: null, structured: null }), send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: persona as never, consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-20', '09:00').toISOString());
  const say = async (text: string) => {
    clock.set(new Date(clock.now().getTime() + 60_000).toISOString());
    return (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n//\n');
  };
  const cash = () => store.require(userId).txns.filter((t) => t.id.startsWith('cash_'));
  return { store, clock, userId, say, cash, s: () => store.require(userId) };
}

/** Each text, said to a fresh person, gets a reply matching `want`. */
async function eachTo(persona: 'sam' | 'priya' | 'jay' | 'alex', texts: string[], want: RegExp, notWant?: RegExp) {
  for (const t of texts) {
    const w = await person(persona);
    const out = await w.say(t);
    expect(out, t).toMatch(want);
    if (notWant) expect(out, t).not.toMatch(notWant);
    expect(w.cash(), t).toEqual([]);
  }
}

describe('S6 bills: the week asked about, the complete list, one bill by name', () => {
  it('L#16 bills NEXT week, in any wording (never this week\'s)', async () => {
    await eachTo('priya', [
      'whats coming out of my account next week',
      "what's leaving my bank next week?",
      'anything going out next week',
      'which direct debits come out next week',
      'what payments are due next week pls',
      'what am i paying next week',
      'what comes out of my acc next week',
      'bills for next week?',
    ], /next week/, /Coming out this week/);
  });

  it('near misses: spending next week, this week\'s bills, last week', async () => {
    const w = await person('priya');
    expect(await w.say('how much can i spend next week')).not.toMatch(/due next week|Nothing due/);
    expect(await w.say("what's coming out this week")).toMatch(/this week/);
  });

  it('D#18, R#11, R#12: "list my bills" in any wording is the SAME complete list every time', async () => {
    const texts = ['list my bills', 'What are my regular bills?', 'what bills do i have', 'show me all my bills', 'what direct debits have i got',
      'which bills do i pay every month', 'my bills?', 'can you list all my regular payments please', 'how much are my bills', 'wot r my bills',
      'Kindly list all of my direct debits.', 'how much do my bills come to a month', 'my outgoings?'];
    const replies = new Set<string>();
    for (const t of texts) {
      const w = await person('alex');
      const out = await w.say(t);
      // (Production readiness R4-8: Disney+ is not counted in alex's week, so it is listed but not in the total: 4 bills, not 5.)
      expect(out, t).toMatch(/^Your 4 regular bills come to about £[\d,]+ a month\./);
      replies.add(out);
    }
    expect(replies.size).toBe(1);
    const only = [...replies][0];
    for (const bill of ['Mortgage', 'R Jones', 'Energy', 'Broadband', 'Disney+']) expect(only).toContain(bill);
    // Owner, 22 Nov 2026: a calendar, soonest first, one short line each with the day first; dates are never 'Tue 1 Dec' on a line.
    expect(only).toContain('December\n• 1st: Mortgage £1,120\n• 2nd: R Jones £650\n• 9th: Broadband £32\n• 14th: Energy £110');
    expect(only).toContain('No date yet\n• Disney+ £7.99');
    expect(only).not.toMatch(/a month,|next (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)/);
  });

  it('the bill list: other cadences said on the line, and two bills with one name told apart by who is paid', () => {
    const today = '2026-11-22' as never;
    const ob = (key: string, label: string, amount: number, nextDue: string, cadence = 'monthly') =>
      ({ id: key, key, label, kind: 'bill', category: 'Bills', cadence, amount, weeklyEquivalent: Math.round(cadence === 'yearly' ? amount / 52 : amount * 12 / 52), nextDue, txnIds: [], confidence: 1, status: 'assumed', counted: true, reasons: [] });
    const snap = { today, analysis: { obligations: [
      ob('AVIVA', 'Insurance', 7_900, '2026-12-10'), ob('DIRECT LINE', 'Insurance', 3_900, '2026-12-12'), ob('PUREGYM', 'PureGym', 2_500, '2026-12-03'),
      ob('TV LICENCE', 'TV Licence', 16_950, '2027-03-01', 'yearly'),
    ] } } as never;
    const out = more.allBillsReply('list my bills', {} as never, snap)!.text;
    expect(out).toBe([
      'Your 4 regular bills come to about £157 a month.',
      'December\n• 3rd: PureGym £25\n• 10th: Insurance (Aviva) £79\n• 12th: Insurance (Direct Line) £39',
      'March 2027\n• 1st: TV Licence £170 a year',
      'All set aside before your weekly amount.',
    ].join('\n\n'));
  });

  it('near misses for the list: one bill, the biggest, this week, a change', async () => {
    const w = await person('jay');
    for (const t of ["what's my biggest bill", 'bills this week', 'any bills coming up', 'can i afford my bills', 'cancel my bills', 'split the bills with jay']) {
      expect(await w.say(t), t).not.toMatch(/^Your regular bills/);
    }
  });

  it('D#14 "when is my tax bill": that bill (none seen), never this week\'s bills', async () => {
    await eachTo('jay', ['when is my tax bill', "when's my tax bill due", 'when do i pay my tax bill', 'when is the hmrc payment', "when's my self assessment due",
      'when is my next tax payment'], /^I can't see a tax bill going out of your bank\./);
  });

  it('one bill they DO have, by name and bill word', async () => {
    await eachTo('jay', ['when is my car insurance payment', "when's the car insurance bill", 'when is my next car insurance payment'], /Car insurance is £68, next due/);
  });

  it('near miss: putting money aside for tax is not the tax bill', async () => {
    const w = await person('jay');
    expect(await w.say('how much should i put aside for tax')).not.toMatch(/tax bill going out/);
  });
});

describe('S6 money in: a period with its payers adding up, the average month, one income by name', () => {
  it('D#3 "how much have i made this week" in any wording: what came in, never the weekly estimate', async () => {
    await eachTo('jay', ['how much have i made this week', 'what did i earn this week', 'how much came in this week?', 'how much money have i got in this week',
      'what have i earned so far this week', 'income this week?', 'how much ive made this wk', 'what did i bring in this week'], /came in this week/, /You have made/);
  });

  it('a period with several payers: the lines add up to the total said', async () => {
    const w = await person('jay');
    const out = await w.say('how much did i make last month');
    const total = Number(/\*£([\d,.]+) came in/.exec(out)![1].replace(/,/g, ''));
    const lines = [...out.matchAll(/^• .+: £([\d,.]+)$/gm)].map((m) => Number(m[1].replace(/,/g, '')));
    expect(lines.length).toBeGreaterThan(1);
    expect(Math.abs(lines.reduce((s, v) => s + v, 0) - total)).toBeLessThan(0.005);
  });

  it('near misses: spending, what is needed, tax', async () => {
    const w = await person('jay');
    for (const t of ['how much have i spent this week', 'how much do i need to make this week', 'how much tax on what i made this week']) {
      expect(await w.say(t), t).not.toMatch(/came in this week/);
    }
  });

  it('D#12 the average month of income, with the months it comes from', async () => {
    await eachTo('jay', ['whats my average month income', "what's my average monthly income", 'how much do i usually earn a month', 'on average how much comes in a month',
      'typical monthly income?', 'whats my avg income per month', 'how much do i normally make a month'], /^\*On average about £[\d,]+ a month came in over the last 3 full months\.\*\n\n• August: £/);
    await eachTo('jay', ['how much do i earn a week on average'], /a week came in \(£[\d,]+ a month\)/);
  });

  it('near misses for the average: spending, a kind', async () => {
    const w = await person('jay');
    for (const t of ["what's my average spend", 'average food spending']) expect(await w.say(t), t).not.toMatch(/came in over/);
  });

  it('T#E5 / R#6 / R#5 / R#E4: an income by its own name (loan, pension), never the can\'t-advise line', async () => {
    await eachTo('priya', ['when does my loan come in again', "when's my next student loan payment", 'when do i get my student finance', 'when does the loan land',
      'When will my student loan arrive?', 'next loan payment when?'], /^Your next student loan \(Student loan\) should land on Wed 6 Jan, usually about £2,900\.$/, /regulated/);
    await eachTo('alex', ['When will my next pension payment arrive?', 'when does my pension come in', "when's my state pension due"],
      /^I can't see a pension coming into your bank, so I can't say when it lands\./, /regulated/);
    await eachTo('alex', ['Could you tell me what my pension payment was last month?', 'what was my state pension last month', 'how much was my last pension payment',
      'Can you tell me when my pension was last paid, not advice about investing it?'], /^I can't see a pension coming into your bank/, /regulated/);
  });

  it('near misses for a named income: advice, repaying, paying in', async () => {
    const w = await person('priya');
    for (const t of ['should i put more into my pension', 'how do i pay back my student loan', 'should i take out a loan']) {
      expect(await w.say(t), t).not.toMatch(/should land on|coming into your bank/);
    }
  });
});

describe('S6 spending: last week in any wording, too much on a kind, a follow-up keeps its kind', () => {
  it('D#23 "total spent on food last week" and its paraphrases: last week, never this week', async () => {
    await eachTo('jay', ['total spent on food last week', 'food total last week', 'what was my food spend last week', 'how much went on food last week',
      "last week's food spending", 'spent on food last week?', 'what did food cost me last week', 'wots my food spend for last wk'], /^£\d+(?:\.\d\d)? on food last week\.|^Nothing on food last week\./, /this week/);
  });

  it('a total for last week, no kind, in any wording', async () => {
    await eachTo('jay', ["last week's total", 'total spent last week', 'what did i spend in total last week', 'what was the damage last week', 'total last week?'], /last week/, /this week so far/);
  });

  it('near misses: a spend with an amount is logged; a comparison is another question', async () => {
    const w = await person('jay');
    // (A spend with an amount is never this answer: the rules' own reply for a spend, logged or asked about.)
    expect(await w.say('spent 20 on food last week')).not.toMatch(/^£\d+ on food last week\.|^Nothing on food last week/);
    const v = await person('jay');
    expect(await v.say('food last week vs this week')).not.toMatch(/^£\d+ on food last week\.$/);
  });

  it('T#21 "am i spending too much on food": that kind this month, against last month', async () => {
    await eachTo('priya', ['am i spending too much on food', 'do i spend a lot on food', 'is my food spending too high', 'have i been spending loads on food',
      'am i overspending on food', 'am i spending more than i should on food', 'is food too much'], /^£\d+(?:\.\d\d)? on food this month so far\./);
    await eachTo('priya', ['am i spending too much on takeaways'], /on eating out and takeaways this month so far/);
  });

  it('R#8 "Is that more or less than October?" after groceries: groceries in both, never all food', async () => {
    for (const t of ['Is that more or less than October?', 'how does that compare to october', 'is it higher than october?', 'was that more than in october', 'and compared to october?']) {
      const w = await person('alex');
      expect(await w.say('How much have I spent on groceries in November so far?')).toMatch(/on groceries this month so far/);
      const out = await w.say(t);
      expect(out, t).toMatch(/^(?:More|Less|About the same): £\d+ on groceries this month so far, against £\d+ in October/);
      expect(out, t).not.toMatch(/on food/);
    }
  });
});

describe('S6 what-ifs: an amount against today or the week, nothing logged', () => {
  it('T#E4 "if i spend a tenner now what is left today" and its paraphrases', async () => {
    await eachTo('priya', ['if i spend a tenner now what is left today', 'if i spent 10 now how much would i have left today', "say i spend £10 now, what's left for today?",
      'what would be left today if i buy a 10 quid lunch', 'if i get a £10 lunch now whats left for today', 'what if i spend a tenner today'],
    /^If you spend £10 now, you'd have \*£16 left for today\* and £70 for the rest of the week\. I haven't logged anything\.$/);
  });

  it('L#18 "can i afford to go out saturday, probably about 60" and its paraphrases: the week, with the £60', async () => {
    await eachTo('sam', ['can i afford to go out saturday, probably about 60', 'could i afford about 60 on saturday', 'can i do 60 quid on a night out saturday',
      'is it ok if i spend 60 on saturday', 'have i got enough for a 60 night out saturday', 'can i afford like 60 for drinks on saturday'], /£60/, /^\*£\d+ to spend today/);
  });

  it('an afford question said another way, then "what about" a new amount: the same day', async () => {
    const w = await person('priya');
    expect(await w.say('could i manage 50 for a meal out on sunday')).toMatch(/^For Sunday: spending £50 would leave you \*£30\* for the rest of the week/);
    expect(await w.say('hmm what about 30')).toMatch(/^For Sunday: spending £30 would leave you \*£50\*/);
    expect(w.cash()).toEqual([]);
  });

  it('L#19 "what if i only spend 40" straight after: the same day, the new amount', async () => {
    for (const t of ['what if i only spend 40', 'what about 40', 'and if i only spend 40?', 'ok what if i just do 40', 'just 40 then']) {
      const w = await person('sam');
      await w.say('can i afford to go out saturday, probably about 60');
      const out = await w.say(t);
      expect(out, t).toMatch(/^For Saturday: a £40 night out would leave you \*£58\* for the rest of the week/);
      expect(w.cash(), t).toEqual([]);
    }
  });

  it('near misses: a spend is logged; the rules\' own afford answer stays; no amount is no what-if', async () => {
    const w = await person('priya');
    expect(await w.say('spent a tenner on lunch')).toMatch(/^Got it, £10/);
    const v = await person('priya');
    expect(await v.say('can i afford a £60 jacket')).toMatch(/jacket/);
    const u = await person('priya');
    expect(await u.say('if i spend less will i save more')).not.toMatch(/I haven't logged anything/);
  });
});

describe('S6 Christmas: a projection from the weekly amount and the bills', () => {
  it('T#13 / T#14 and paraphrases', async () => {
    await eachTo('priya', ['how much will i have at christmas', 'im gonna run out of money before christmas arent i', 'will i have enough money to last till christmas',
      'am i going to be skint by xmas', 'will my money last until christmas?', 'how much will i have left by christmas'],
    /^If you keep to your weekly amount you shouldn't run out before Christmas\. Your bills before then come to £[\d,]+.*\n\nBetween now and 25 Dec you've got about \*£[\d,]+\* to spend: £80 left this week, then £187 a week\.$/s);
  });

  it('near misses: Christmas spending past, a Christmas goal, a Christmas spend', async () => {
    const w = await person('priya');
    for (const t of ['how much did i spend last christmas', 'save 200 for christmas presents', 'christmas shopping 40']) {
      expect(await w.say(t), t).not.toMatch(/shouldn't run out before Christmas/);
    }
  });
});

describe('S6 exact pence when asked', () => {
  it('R#E2 and paraphrases: £14.20, never £14', async () => {
    for (const t of ['How much exactly have I spent today, in pounds and pence?', 'exactly how much have i spent today', 'what have i spent today to the penny',
      'how much have i spent today exactly?', 'precisely how much did i spend today', "today's spending in pounds and pence please"]) {
      const w = await person('alex');
      await w.say('I spent £14.20 at the butcher this morning.');
      expect(await w.say(t), t).toMatch(/^\*£14\.20 spent today\*, to the penny\./);
    }
  });

  it('near miss: without "exactly" the usual reply', async () => {
    const w = await person('alex');
    await w.say('I spent £14.20 at the butcher this morning.');
    expect(await w.say('how much have i spent today')).not.toMatch(/to the penny/);
  });
});

describe('S6 R#13 charged twice: the bank\'s payments, not only what was logged', () => {
  const variants = ['I think I may have been charged twice by Tesco on Tuesday. Could you check please?', 'did tesco charge me twice on tuesday', 'tesco took money twice tuesday',
    'have i been double charged at tesco on tuesday?', 'tesco charged me twice tuesday can u check', 'Has Tesco taken two payments from me on Tuesday?'];

  it('a logged spend asked about twice is still the logged check, never the bank\'s', async () => {
    const w = await person('alex');
    await w.say('spent 4 on a coffee');
    expect(await w.say('did you log the coffee twice')).toMatch(/^No, the £4 on a coffee is in once/);
  });

  it('one payment that day, or none: said plainly from the bank', async () => {
    for (const t of variants) {
      const w = await person('alex');
      expect(await w.say(t), t).toMatch(/Tesco Stores payment|Tesco Stores payments/);
    }
  });

  it('two of the same amount that day: yes, and what to do', async () => {
    for (const t of variants) {
      const w = await person('alex');
      const st = w.s();
      const base = { id: 'dup_a', date: '2026-11-17', amount: -2340, description: 'TESCO STORES 3021', type: 'card' } as unknown as Txn;
      st.txns.push(base, { ...base, id: 'dup_b' } as Txn);
      refresh(st, w.clock.now());
      w.store.put(st);
      expect(await w.say(t), t).toMatch(/^Yes, I can see 2 payments of £23\.40 to Tesco Stores on Tue 17 Nov\./);
    }
  });
});

describe('S6 R#14 a worry about one bill: kind, the bill, whether it is covered', () => {
  it('the Terra wording and paraphrases', async () => {
    await eachTo('alex', ['I am worried about the energy bills this winter. Will I be able to manage?', 'im scared i cant pay my gas bill', 'will i manage the heating bills this winter',
      'stressing about my electric bill', 'how will i cope with energy bills', 'anxious about the energy bill going up'],
    /^It makes sense to think ahead\. Your energy bill is £110 a month, and it's already set aside before your weekly amount/);
  });

  it('a bill they do not have; a worry with no bill is the worry line, not this', async () => {
    const w = await person('alex');
    expect(await w.say('worried about my water bill')).toMatch(/^I can't see a water bill going out of your bank/);
    const v = await person('alex');
    expect(await v.say("i'm worried about money")).not.toMatch(/It makes sense to think ahead/);
  });
});

describe('S6 questions about Stash itself, from the repo\'s own facts', () => {
  const said = (t: string) => productReply({} as never, t);

  it('R#16 private', () => {
    for (const t of ['Is my information kept private?', 'is this chat confidential', 'Is our conversation confidential?', 'do you keep my info private?', 'are my details kept private', 'is what i tell you private',
      'is my spending kept private']) {
      expect(said(t), t).toMatch(/^Yes\. Your bank payments and our chat are private to you/);
    }
  });

  it('R#17 / R#E5 who sees the chat (staff included)', () => {
    for (const t of ['Who else can see my messages?', 'Would you please tell me whether a member of your staff can read this conversation?', 'can anyone at stash read this',
      'do your staff read my texts', 'is a real person reading this chat', 'can the stash team see my messages', 'Does anybody at your company read what I write?']) {
      expect(said(t), t).toMatch(/^Nobody else using Stash can see your chat, and the replies come from Stash itself, not a person\. It isn't end-to-end encrypted/);
    }
  });

  it('R#18 sharing with family', () => {
    for (const t of ['My son would like to see my spending too. Can he?', 'can my wife see my budget', 'can i share this with my partner', 'can my husband have access to my account',
      'could my daughter look at my spending too?']) {
      expect(said(t), t).toMatch(/^Not through Stash/);
    }
  });

  it('R#19 pausing for a holiday', () => {
    for (const t of ['How do I stop the messages if I go on holiday?', "can you pause while i'm away", 'stop texting me for a week im on holiday', 'how do i mute you while im abroad',
      'can i turn off the texts when im away', 'I am going away for a fortnight. Can I pause the messages?']) {
      expect(said(t), t).toMatch(/^Text PAUSE and I won't message you at all until you text RESUME\./);
    }
  });

  it('D#29 what Stash cannot do', () => {
    for (const t of ['what can you not do', "what can't you do", 'what are your limits', "is there anything you can't do", 'what cant stash do', 'What are you unable to help with?']) {
      expect(said(t), t).toMatch(/^Here's what I can't do:/);
    }
  });

  it('T#2 how it works', () => {
    for (const t of ['how does this even work', 'how does this work', 'how do you work', 'Could you explain how this service works in simple terms?', 'how does stash work exactly',
      'Good morning. I am not entirely sure how this service works. Could you explain it to me in simple terms please?', 'What exactly does this service do?']) {
      expect(said(t), t).toMatch(/^I read the payments your bank shares with me\./);
    }
  });

  it('near misses: none of these is a product answer', () => {
    for (const t of ['private mode on', 'stop', 'pause my holiday goal', 'can my son pay me back', 'how does the split work', 'how does it work', 'is it safe to buy from this site',
      'who paid me', 'can jay see the split page', 'stop spending so much', 'what can i spend today', 'how much is left', 'my son owes me 20']) {
      expect(said(t), t).toBeNull();
    }
  });

  it('end to end: answered before the trust data line and the week\'s status', async () => {
    const w = await person('alex');
    expect(await w.say('Who else can see my messages?')).toMatch(/^Nobody else using Stash can see your chat/);
    expect(await w.say('My son would like to see my spending too. Can he?')).toMatch(/^Not through Stash/);
    expect(await w.say('How do I stop the messages if I go on holiday?')).toMatch(/^Text PAUSE/);
    const v = await person('priya');
    expect(await v.say('how does this even work')).toMatch(/Right now that's \*£187 a week\* \(£80 this week, as you joined part way through\)\./);
  });
});

describe('S6 readers, pure', () => {
  it('amounts in a what-if', () => {
    expect(more.amountIn('if i spend a tenner now')).toBe(1000);
    expect(more.amountIn('probably about 60')).toBe(6000);
    expect(more.amountIn('what if i only spend 40')).toBe(4000);
    expect(more.amountIn('could i do 60 quid on saturday')).toBe(6000);
    expect(more.amountIn('at 3pm on saturday')).toBeNull();
  });
});
