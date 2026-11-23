// Task 4.1: what counts as a spend. The assistant stops logging ordinary sentences as spending.
//
// 1. THE SENTENCE TABLE: everyday sentences, each said to a real user through the router (no model), checked for what was logged
//    (the exact amount and a sensible label) or, when nothing should be logged, which kind of reply came back instead.
// 2. The meaning-based rules behind it (a bill, money in, money owed, a plan, another day, a time), beyond the table's sentences.
// 3. A bare "1", "yes" or "£650" only answers a question that is still open and recent, and only the latest one.
// 4. With no model, unparsed text gets a useful short line; the rules being unsure never logs.
// 5. The shortfall question (PLAN.md 8.2) is asked once, straight after the welcome.
//
// FAIL-SAFE: a user's sentence that might not be a spend logs NOTHING and gets one short line. Every no-log row also checks that the
// transaction list did not change.
import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { advanceTo } from '../src/scheduler/scheduler';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { handleInbound, OPEN_QUESTION_MS } from '../src/brain/router';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { FakeLlm } from '../src/brain/llm';
import { PERSONAS } from '../src/fixtures/personas';
import { detectTopic, parseRules } from '../src/brain/rules';
import { buildChatContext, refresh } from '../src/brain/context';
import { splitMeaning } from '../src/brain/guard';
import { formatMoney, moneyMentions, parseMoney } from '../src/money';
import * as copy from '../src/copy/messages';
import * as affordCopy from '../src/copy/afford';
import { TIMED_OUT } from '../src/copy/interrupt';
// Hardening C7 (UX-1): a bare "yes" or number after Stash's question has timed out now says so; a plain "no" is still just noted.
const lateLine = (text: string): string => (text === 'no' ? 'Okay 👍' : TIMED_OUT); // (Terra stress test, 20 Nov 2026: no help pointer)
import type { CurrencyCode, Deps, OutboundMessage } from '../src/types';

const START = '2026-11-09T10:00:00Z'; // a Monday

async function world(currency: CurrencyCode = 'GBP', opts: { llm?: Deps['llm']; keepQuestions?: boolean } = {}) {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: opts.llm ?? null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  state.profile.currency = currency;
  if (!opts.keepQuestions) for (const q of state.questions) q.status = 'skipped';
  const say = async (text: string): Promise<OutboundMessage[]> => {
    const out = await handleInbound(deps, { userId, text, channel: 'simulator' });
    for (const m of out) {
      expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
      expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
    }
    return out;
  };
  /** Stash says something itself (a question), now. */
  const ask = (text: string) => deps.send(userId, 'reply', text);
  return { store, clock, deps, userId, state, say, ask };
}

/** What the reply to a sentence that is not a spend must look like, by kind. */
const REPLY: Record<string, RegExp> = {
  regular: /^That sounds like a regular bill, not spending, so I haven't counted /,
  money_in: /^That's money coming in, not spending, so I haven't counted /,
  owed: /^That's money between you and someone else, so I haven't counted /,
  plan: /^That sounds like a plan, so I haven't counted /,
  other_day: /^That doesn't sound like today, so I haven't counted /,
  answer: /^Thanks\. I haven't counted /,
  not_sure: /^I'm not sure what you mean\. Try "I spent £12 on lunch" or "what can I spend today"\.$/,
  not_sure_ngn: /^I'm not sure what you mean\. Try "I spent ₦5,000 on lunch" or "what can I spend today"\.$/,
  afford: /would leave you|would use up|more than the|already used/,
  goal: /You don't have a goal yet/,
  currency: /^Your Stash is in /,
};

// ---------------------------------------------------------------------------
// 1. The sentence table
// ---------------------------------------------------------------------------

type LogRow = [text: string, amount: number, label: string | undefined, currency?: CurrencyCode];
/** Sentences that SHOULD log a spend: the exact amount (minor units) and the label. */
const SHOULD_LOG: LogRow[] = [
  ['I spent £12 on lunch', 1200, 'lunch'],
  ['spent 4.50 on coffee', 450, 'coffee'],
  ['paid £35 for a taxi', 3500, 'taxi'],
  ['coffee £3.50', 350, 'coffee'],
  ['£8 haircut', 800, 'haircut'],
  ['lunch was £9', 900, 'lunch'],
  ['that cost me £25', 2500, undefined],
  ['bought shoes for £60', 6000, 'shoes'],
  ['treated myself to a £14 takeaway', 1400, 'takeaway'],
  ['grabbed a sandwich for £4', 400, 'sandwich'],
  ['uber home £18', 1800, 'uber home'],
  ['just spent £20 on petrol', 2000, 'petrol'],
  ['I paid 12 quid for a haircut', 1200, 'haircut'],
  ['£45 on groceries today', 4500, 'groceries'],
  ['2 coffees £7', 700, 'coffees'],
  ['3 pints cost me £16.50', 1650, 'pints'],
  ['cinema tickets were £22', 2200, 'cinema tickets'],
  ['bus fare £2.80', 280, 'bus fare'],
  ['spent 20 on 3 coffees', 2000, 'coffees'],
  ['had a £6.50 breakfast', 650, 'breakfast'],
  ['£3 coffee', 300, 'coffee'],
  ['spent £5 on a bus', 500, 'bus'],
  ['paid £12.99 for netflix', 1299, 'netflix'],
  ['£30 dinner out', 3000, 'dinner out'],
  ['spent £1,200 on a laptop', 120_000, 'laptop'],
  ['bought lunch for £7.50', 750, 'lunch'],
  ['caught the 7.45 train, cost me £12', 1200, 'train'], // (fix round 2, N6: a verb is never part of the label)
  ['paid £8 for parking till 6.30', 800, 'parking till'],
  ['spent 12.50 on lunch, only £20 left', 1250, 'lunch'],
  ['spent 25.00 on dinner plus a £5 tip', 2500, 'dinner plus tip'],
  ['I spent £20 on what might be the worst pizza', 2000, 'what might be worst pizza'],
  ['paid £12 for lunch, will do better tomorrow', 1200, 'lunch'],
  ['bought a £30 top I may return', 3000, 'top may return'],
  ['spent £8 on lunch, could have been worse', 800, 'lunch'],
  // task 4.1 fixer: the doing word's own number, a price beside a count, a plan word after a past spend, and a spend before a plan
  ['spent 20 on lunch', 2000, 'lunch'],
  ['paid 15 for lunch', 1500, 'lunch'],
  ['bought 2 coffees for £7', 700, 'coffees'],
  ['spent £15 on the best burger I could find', 1500, 'best burger could find'],
  ['paid £40 for petrol, will last the week', 4000, 'petrol'],
  ['spent £25 on a gift she will love', 2500, 'gift she will love'],
  ['bought a £5 coffee, fancy one', 500, 'coffee'],
  ['got a £6 sandwich, might get a drink later', 600, 'sandwich'],
  ['bought lunch for £8, will spend £30 tonight', 800, 'lunch'],
  ['got a £3 coffee, going to spend £20 on dinner later', 300, 'coffee'],
  // ...and ten of the fixer's own, mixing counts, prices, plans and past spends
  ['spent ₦2,000 on suya, will spend ₦5,000 tomorrow', 200_000, 'suya', 'NGN'],
  ['got a ₦1,500 shawarma, might get drinks later', 150_000, 'shawarma', 'NGN'],
  ['bought 2 pints for £9, going to get 2 more', 900, 'pints'],
  ['paid £12, will pay 20 tomorrow', 1200, undefined],
  ['had a £10 pizza, might get dessert', 1000, 'pizza'],
  ['paid £4 for 3 coffees', 400, 'coffees'],
  // a naira user: ₦ amounts, a bare number after "spent", and the word "naira"
  ['spent ₦2,500 on lunch', 250_000, 'lunch', 'NGN'],
  ['₦1,500 on transport', 150_000, 'transport', 'NGN'],
  ['paid 3000 naira for data', 300_000, 'data', 'NGN'],
  ['spent 3000 on suya', 300_000, 'suya', 'NGN'],
  // task 8.6: a figure is read WHOLE: spaced thousands, thousand / grand / billion (never the £1 of £1 500 or the ₦5 of ₦5 thousand)
  ['spent £1 500 on rent', 150_000, 'rent'],
  ['spent £5 000 on a car', 500_000, 'car'],
  ['paid 2 500 quid for the car', 250_000, 'car'],
  ['spent £3 grand on a car', 300_000, 'car'],
  ['spent ₦5 thousand on food', 500_000, 'food', 'NGN'],
  ['paid 5 thousand naira for data', 500_000, 'data', 'NGN'],
  ['paid ₦2 billion for land', 200_000_000_000, 'land', 'NGN'],
  // ...and what is still today, or still one spend
  ['spent £20 on lunch this morning', 2000, 'lunch'],
  ['saved £5 and spent £12 on lunch', 1200, 'lunch'],
  // 8.6 rework round 1: a first word that is a thing, not a person, did not pay for someone else; the speaker's spend is counted
  ['lunch paid £12', 1200, 'lunch'],
  ['petrol paid £40', 4000, 'petrol'],
  ['rent paid £1,250', 125_000, 'rent'],
  ['uber paid £20', 2000, 'uber'],
  ['card paid £30 for petrol', 3000, 'petrol'],
  ['me and Sam paid £30 for dinner', 3000, 'dinner'],
  ['he paid for drinks and I paid £20 for food', 2000, 'food'],
  // ...a tip, an item found in a sale, a payment, a donation and a trip are spends, not money in
  ['spent £5 in tips', 500, 'tips'],
  ['paid £10 in tips', 1000, 'tips'],
  ['found a £15 top in the sale', 1500, 'top'],
  ['made a £50 payment on my credit card', 5000, 'payment'],
  ['made a £20 donation to charity', 2000, 'donation'],
  ['landed at Heathrow, taxi £60', 6000, 'taxi'],
  ['returned to work, lunch £8', 800, 'lunch'],
  ['came in on the train, £12', 1200, 'train'], // (fix round 2, N6)
  // ...cash taken out is not spent, but the spend beside it is (and a withdrawal fee is a spend)
  ['took out £50 and spent £30 on drinks', 3000, 'drinks'],
  ['got £20 cash out and bought lunch £8', 800, 'lunch'],
  ['cash withdrawal fee £2', 200, 'withdrawal fee'],
  // 8.6 fixer follow-up, THE SPEND SIGNAL: a not-spend word (back, sent, sold, won, balance, got) beside money the person spent never says
  // "haven't counted"; the amount spent is logged. Findings 1-5 from the review:
  ['taxi £12 back home', 1200, 'taxi'],
  ['train £30 back to leeds', 3000, 'train'],
  ['bolt ₦3,500 back home', 350000, 'bolt', 'NGN'],
  ['got sent a £60 parking fine', 6000, 'parking fine'],
  ['was sent a £40 bill for the repair', 4000, 'bill'],
  ['got sent a ₦20,000 bill', 2000000, 'bill', 'NGN'],
  ['the shop sold me a charger for £15', 1500, 'charger'],
  ['they sold me a £30 ticket', 3000, 'ticket'],
  ['topped up my oyster balance £20', 2000, 'oyster balance'], // (fix round 2, N6)
  ['topped up my phone balance ₦2,000', 200000, 'phone balance', 'NGN'], // (fix round 2, N6)
  ['balance bike £40', 4000, 'balance bike'],
  ['only got £10 of petrol', 1000, 'petrol'],
  ["I've got £40 of shopping", 4000, 'shopping'],
  ['lunch £15 on me', 1500, 'lunch'],
  ['window cleaner £15 cash in hand', 1500, 'window cleaner'],
  ['won £5 but spent £10 on tickets', 1000, 'tickets'],
  // ...and the fixer's own: money in beside a spend logs only the spend; a balance beside a spend logs only the spend
  ['got £20 from mum and spent £8 on lunch', 800, 'lunch'],
  ['got £20 from mum, lunch £8', 800, 'lunch'],
  ['got ₦10,000 from my aunt and spent ₦3,000 on suya', 300000, 'suya', 'NGN'],
  ['won £50 at bingo then spent £20 on drinks', 2000, 'drinks'],
  ['sold my bike for £100 and bought a £30 helmet', 3000, 'helmet'],
  ['sold my old phone for ₦50,000, spent ₦5,000 on data', 500000, 'data', 'NGN'],
  ['got paid £1200 and spent £40 on a takeaway', 4000, 'takeaway'],
  ['my bonus came in so bought £60 trainers', 6000, 'trainers'],
  ['cab £25 back to the hotel', 2500, 'cab'],
  ['mum sent me £50, petrol £30', 3000, 'petrol'],
  ['found £10 and bought a £4 coffee', 400, 'coffee'],
  ['made £40 in tips, spent £15 on food', 1500, 'food'],
  ['my salary landed, paid ₦15,000 for transport', 1500000, 'transport', 'NGN'],
  ['balance top up £10', 1000, 'balance top'],
  ["I've got £20 left after spending £15 on lunch", 1500, 'lunch'],
  ['only got ₦2,000 of airtime', 200000, 'airtime', 'NGN'],
  ['I have £30 on me, spent £12 on lunch', 1200, 'lunch'],
  ['saved £20 and spent £15 on a top', 1500, 'top'],
  ['drinks were £24, won £10 on the quiz', 2400, 'drinks'],
  ['drinks were ₦8,000, won ₦2,000 on the quiz', 800000, 'drinks', 'NGN'],
  ['chops ₦4,000 on me', 400000, 'chops', 'NGN'],
  ['the cashier sold me a £3 bag', 300, 'bag'],
  ['they sold me a ₦6,000 ticket', 600000, 'ticket', 'NGN'],
  ['pocket money £10, spent £6 on sweets', 600, 'sweets'],
  ['£500 bonus and bought a £200 tv', 20000, 'tv'],
  ['my salary of ₦150,000 came in, paid ₦20,000 for rent', 2000000, 'rent', 'NGN'],
  ['got sent ₦5,000 by my brother, bolt ₦2,500', 250000, 'bolt', 'NGN'],
  ['won the raffle, keke ₦500', 50000, 'keke', 'NGN'],
];

type NoLogRow = [text: string, reply: keyof typeof REPLY, shows?: string, currency?: CurrencyCode];
/** Sentences that must NOT log a spend, and which kind of reply they get instead. `shows`: the amount the reply must name. */
const SHOULD_NOT_LOG: NoLogRow[] = [
  // the five from the task
  ['£650 is my rent', 'regular', '£650'],
  ['my bonus is £500', 'money_in', '£500'],
  ['my rent went up to £700', 'regular', '£700'],
  ['see you at 8.30', 'not_sure'],
  ['I worked 20 hours last week', 'not_sure'],
  // a regular amount described, not paid
  ['rent is £650 a month', 'regular', '£650'],
  ['£650 for my rent', 'regular', '£650'],
  ['the broadband is £30', 'regular', '£30'],
  ['netflix went up to £12.99', 'regular', '£12.99'],
  ['£50 a week', 'regular', '£50'],
  // money in
  ['got paid £1200', 'money_in', '£1,200'],
  ['got £20 from mum', 'money_in', '£20'],
  ["I'm paid £1500 a month", 'money_in', '£1,500'],
  ['mum sent me £50', 'money_in', '£50'],
  ['got £15 back from Amazon', 'money_in', '£15'],
  ['my salary is £2000 a month', 'money_in', '£2,000'],
  ['I earned £80 today', 'money_in', '£80'],
  // money owed, lent or paid back
  ['Sam owes me £20', 'owed', '£20'],
  ['I lent Jo £50', 'owed', '£50'],
  ['I paid Sam back £20', 'owed', '£20'],
  ['I owe my mum £100', 'owed', '£100'],
  // plans, said about the future
  ['going to spend £40 on a jacket', 'plan', '£40'],
  ['might buy a £50 jacket', 'plan', '£50'],
  ["I'll pay £30 tomorrow", 'plan', '£30'],
  ['I want to buy a £50 jacket', 'plan', '£50'],
  ['might go for a £20 meal', 'plan', '£20'],
  ['might go to the cinema, £12', 'plan', '£12'],
  ['thinking of getting a £40 haircut', 'plan', '£40'],
  ['planning to treat myself to a £30 dinner', 'plan', '£30'],
  ["maybe I'll grab a £5 coffee", 'plan', '£5'],
  ["I'd like to try the £25 tasting menu", 'plan', '£25'],
  // task 4.1 fixer: the amount comes after a plan word, or sits beside "tomorrow" / "next week": a plan, even after a past spend
  ['got a haircut, might buy a £60 jacket', 'plan', '£60'],
  ['paid for lunch, going to spend £25 on drinks', 'plan', '£25'],
  ['spent the morning shopping, will pay £80 for shoes later', 'plan', '£80'],
  ['bought tickets, £40 hotel next week', 'plan', '£40'],
  // ...and the fixer's own
  ['bought 4, will pay £12 later', 'plan', '£12'],
  ['spend ₦10,000 on drinks tonight', 'plan', '₦10,000', 'NGN'],
  ['got a coffee, ₦8,000 dinner next week', 'plan', '₦8,000', 'NGN'],
  // not today
  ['holiday in june cost me 900', 'other_day', '£900'],
  ['it cost me £20 in march', 'other_day', '£20'],
  // questions are asked about, never logged
  ['can I afford £40?', 'afford'],
  ['is £12 ok for lunch?', 'afford'],
  ['should I buy a £60 jacket?', 'afford'],
  // numbers that are not money: quantities, phone numbers, ages, percentages, counts, times, dates, distances
  ['I had 2 coffees', 'not_sure'],
  ['3 pints', 'not_sure'],
  ['my number is 07700 900123', 'not_sure'],
  ["I'm 25", 'not_sure'],
  ['20% off at Zara', 'not_sure'],
  ["I'm there for 5 days", 'not_sure'],
  ['the meeting is at 4.30', 'not_sure'],
  ['my birthday is 12.05', 'not_sure'],
  ['I did a 5k run', 'not_sure'],
  // savings go to a goal, never to spending
  ['put £100 in savings', 'goal'],
  ['moved £100 into savings', 'goal'],
  // a naira user typing pounds: one short line, nothing logged
  ['spent £20 on lunch', 'currency', '£20', 'NGN'],
  ['spent £1 500 on lunch', 'currency', '£1,500', 'NGN'],
  // task 8.6. A figure that cannot be read whole: nothing logged, and no line names a part of it (FAIL-SAFE)
  ['spent £ 1 500 on rent', 'not_sure'],
  ["spent £1'500 on rent", 'not_sure'],
  ['spent £1.5 m on a house', 'not_sure'],
  ['£1.5 m', 'not_sure'],
  ['spent ₦5 m on rent', 'not_sure_ngn', undefined, 'NGN'],
  ['paid ₦50 thousands for rent', 'not_sure_ngn', undefined, 'NGN'],
  // ...a range or a choice of two figures
  ['spent £10-15 on lunch', 'not_sure'],
  ['£10-15 on lunch', 'not_sure'],
  ['spent £10 to £15 on lunch', 'not_sure'],
  ['spent about £10–15 on lunch', 'not_sure'],
  ['spent between £10 and £15 on lunch', 'not_sure'],
  ['lunch was 10-15 quid', 'not_sure'],
  ['spent £10 or £15 on lunch', 'not_sure'],
  ['spent ₦5k-7k on suya', 'not_sure_ngn', undefined, 'NGN'],
  // ...a price each with no clear total, and change after paying
  ['paid £10 per person', 'not_sure'],
  ['spent £5 each on 3 coffees for me and 2 mates', 'not_sure'],
  ['tickets ₦4,000 each', 'not_sure_ngn', undefined, 'NGN'],
  ['paid £20 and got £5 change', 'not_sure'],
  // 8.6 rework round 1: digits after a space that a reader could take as thousands, whatever word follows: ask, never the £1 or £5
  ['£1 500 rent', 'not_sure'],
  ['paid £1 500 rent', 'not_sure'],
  ['£5 000 car', 'not_sure'],
  ['£2 500 laptop', 'not_sure'],
  // ...a range of bare numbers: ask, never the lower figure
  ['spent 10 to 15 on lunch', 'not_sure'],
  ['paid 20 to 25 for a taxi', 'not_sure'],
  ['spent 1000 to 1500 on suya', 'not_sure_ngn', undefined, 'NGN'],
  ['paid 5000 to 7000 for rent', 'not_sure_ngn', undefined, 'NGN'],
  // ...two days in one sentence: which amount is which day is not said
  ['spent £10 yesterday and £5 today', 'not_sure'],
  ['£5 today and £10 yesterday', 'not_sure'],
  // 8.6 rework round 2: "got £X for my …" that could be a spend asks, never the money-in line
  ["got £30 for my mum's present", 'not_sure'],
  ['got £8 for my lunch', 'not_sure'],
  ['got £12 for my train', 'not_sure'],
  ['got ₦3,000 for my data', 'not_sure_ngn', undefined, 'NGN'],
  ['got £30 for my birthday', 'money_in', '£30'],
  ['got £50 for my bike', 'money_in', '£50'],
  // ...fixer: the occasion or the thing must END the phrase. A word after it ("phone bill", "christmas shopping") is a thing paid for: ask
  ['got £30 for my phone bill', 'not_sure'],
  ['got £15 for my phone case', 'not_sure'],
  ['got ₦1,500 for my phone credit', 'not_sure_ngn', undefined, 'NGN'],
  ["got £40 for my car's MOT", 'not_sure'],
  ['got £60 for my car insurance', 'not_sure'],
  ['got £20 for my laptop charger', 'not_sure'],
  ['got £45 for my watch strap', 'not_sure'],
  ['got £25 for my clothes shopping', 'not_sure'],
  ['got £30 for my christmas shopping', 'not_sure'],
  ['got £10 for my xmas jumper', 'not_sure'],
  ['got £20 for her birthday present', 'not_sure'],
  ['got £20 for my birthday meal', 'not_sure'],
  ['got £35 for my birthday card and cake', 'not_sure'],
  ['got £12 for my tv licence', 'not_sure'],
  ['got £200 for my car repair', 'not_sure'],
  ['got £15 for my bike lock', 'not_sure'],
  ['got £18 for my xmas tree', 'not_sure'],
  ['got £40 for my eid clothes', 'not_sure'],
  ['got ₦8,000 for my phone screen', 'not_sure_ngn', undefined, 'NGN'],
  ['got ₦25,000 for my anniversary dinner', 'not_sure_ngn', undefined, 'NGN'],
  ['got ₦4,000 for my laptop bag', 'not_sure_ngn', undefined, 'NGN'],
  // 8.6 fixer follow-up, THE SPEND SIGNAL: a not-spend word beside a spend, where the amount spent is not clear: ask, never "haven't counted"
  ['took £5 out of my wallet for a coffee', 'not_sure'],
  ['took out £40 cash for the taxi', 'not_sure'],
  ['took out ₦10,000 for fuel', 'not_sure_ngn', undefined, 'NGN'],
  ['spent £10 on lunch and got £5 back', 'not_sure'],
  ['spent £20, got £5 back', 'not_sure'],
  ['got £15 back from Amazon and spent £20 on lunch', 'not_sure'],
  ['spent ₦2,000 on food and got ₦500 back', 'not_sure_ngn', undefined, 'NGN'],
  ['got £30 for my birthday and spent £10 on lunch', 'not_sure'],
  ['£5 on me for the bus', 'not_sure'],
  ['₦1,000 on me for keke', 'not_sure_ngn', undefined, 'NGN'],
  ['£50 on me', 'not_sure'],
  ['£15 cash in hand', 'not_sure'],
  // ...a "yesterday" that is not the time of the spend, or not clear: ask (finding 6)
  ['spent £30 since yesterday', 'not_sure'],
  ['spent £10 more than yesterday', 'not_sure'],
  ['spent ₦3,000 since yesterday', 'not_sure_ngn', undefined, 'NGN'],
  // ...and with no spend signal at all, the reason's own line stays
  ["I've got £50 on me", 'answer', '£50'],
  ['got paid £100 cash in hand', 'money_in', '£100'],
  // ...someone else's occasion, "our" occasion, a person, or a thing not on the list: ask
  ['got £50 for his birthday', 'not_sure'],
  ['got £30 for our anniversary', 'not_sure'],
  ['got £20 for my old man', 'not_sure'],
  ['got £100 for my old fridge', 'not_sure'],
  // ...still money in: the word ends the phrase, or only filler, a person ("from nan") or a selling site follows
  ['got £30 for my bday', 'money_in', '£30'],
  ['got ₦20,000 for my old phone', 'money_in', '₦20,000', 'NGN'],
  ['got £20 as a gift', 'money_in', '£20'],
  ['got £30 for my birthday from nan', 'money_in', '£30'],
  ['got £40 for my 18th birthday', 'money_in', '£40'],
  ['got £60 for my bike on ebay', 'money_in', '£60'],
  ['got £150 for our old sofa', 'money_in', '£150'],
  ['got £25 for my christmas today lol', 'money_in', '£25'],
  ['got £20 as a present from my aunt', 'money_in', '£20'],
  ['got £30 for my bday from my mates', 'money_in', '£30'],
  ['got ₦50,000 for my graduation', 'money_in', '₦50,000', 'NGN'],
  ['got ₦15,000 for my old ps4', 'money_in', '₦15,000', 'NGN'],
  ['got ₦10,000 for my birthday from mum', 'money_in', '₦10,000', 'NGN'],
  // task 8.6: money in, by meaning: selling, winning, finding, a return, someone else sending it
  ['returned the jacket, £50 back', 'money_in', '£50'],
  ['Sam sent £15 for the pizza', 'money_in', '£15'],
  ['sold my bike for £100', 'money_in', '£100'],
  ['won £50', 'money_in', '£50'],
  ['found £10', 'money_in', '£10'],
  ['took the shoes back, got £60', 'money_in', '£60'],
  ['made £40 in tips tonight', 'money_in', '£40'],
  ['my mate transferred £30 for the tickets', 'money_in', '£30'],
  ['got sent ₦20,000 by my aunt', 'money_in', '₦20,000', 'NGN'],
  ['sold my old phone for ₦80,000', 'money_in', '₦80,000', 'NGN'],
  ['got £100 for my old phone', 'money_in', '£100'],
  ['flogged my bike for £60', 'money_in', '£60'],
  // ...someone else paid
  ['Jo paid £12 for my lunch', 'owed', '£12'],
  ['my brother bought the drinks, ₦6,000', 'owed', '₦6,000', 'NGN'],
  // ...savings, money the person has, cash taken out, a price quoted: not counted, one line
  ['I saved £50', 'answer', '£50'],
  ['put £20 aside', 'answer', '£20'],
  ['saved up £200', 'answer', '£200'],
  ['stashed ₦5,000 for christmas', 'answer', '₦5,000', 'NGN'],
  ['my balance is £340', 'answer', '£340'],
  ["I've got £50 in cash", 'answer', '£50'],
  ['I have £20 left', 'answer', '£20'],
  ['took out £50 cash', 'answer', '£50'],
  ['withdrew ₦10,000', 'answer', '₦10,000', 'NGN'],
  ['the tickets are £40 each', 'answer', '£40'],
  ['a pint is £6 here', 'answer', '£6'],
  // ...another day: never filed under today
  // (Terra fix, 20 Nov 2026, T1#6, T1#7: yesterday, before they joined, is logged on that day and leaves this week's figures as they are:
  // asserted below.)
  ['spent £15 on food the night before', 'other_day', '£15'],
  // ...and a question about a price each is asked about as its total, never the price alone
  ['can I afford 3 at £5 each?', 'afford', '£15'],
];

type AskRow = [text: string, first: string, second: string, currency?: CurrencyCode];
/**
 * Sentences with a COUNT straight after the doing word and a different price (task 4.1 fixer): never the count. Nothing is logged and
 * the two-option "Did you mean" menu offers the price first and the bare number second. Task 8.6 adds a price each (the total first)
 * and two amounts spent (the sum first): nothing is logged until the person picks.
 */
const SHOULD_ASK: AskRow[] = [
  ['bought 4 for £12', '£12', '£4'],
  ['bought 2 for £5', '£5', '£2'],
  ['pay 4 for the cinema, £36', '£36', '£4'],
  ['bought 2 on offer for £6', '£6', '£2'],
  ['paid 2 for the bus, £4 total', '£4', '£2'],
  ['bought 3 for 2 at £10', '£10', '£3'],
  ['bought 10 for ₦5,000', '₦5,000', '₦10', 'NGN'],
  ['spent 20 on lunch, £5 left', '£5', '£20'],
  // the fixer's own
  ['bought 6 for ₦3,000', '₦3,000', '₦6', 'NGN'],
  ['paid 3 for parking, ₦1,500', '₦1,500', '₦3', 'NGN'],
  ['spent 20 on lunch, paid £5 for parking', '£5', '£20'],
  // task 8.6: a price each with one clear count: never the price alone; the total first, the price second
  // (Terra fix, 20 Nov 2026, T3#28: "3 coffees at £2.50 each" and "four beers at £5 each" say their total plainly: logged as it, below.)
  ['£3 coffee x2', '£6', '£3'],
  ['bought 2 tickets at £20 per ticket', '£40', '£20'],
  ['bought 4 suya at ₦1,500 each', '₦6,000', '₦1,500', 'NGN'],
  // ...two amounts spent: never only the first; the sum first, the first second
  // (Fix round 3, item 10: "a £2 coffee and a £3 cake", "spent £2 on coffee and £3 on cake" and "£12 lunch and £12 drinks" are two
  // spends the rules are sure of: both are logged in one reply now. Asserted in test/ahrPolishFix3Spend.spec.ts.)
  ['spent ₦2,000 on suya and ₦500 on water', '₦2,500', '₦2,000', 'NGN'],
  // 8.6 rework round 1: two plain figures spent: never only the first (the menu shows the exact figure it would log)
  // (Terra fix, 20 Nov 2026, T1#3, T1#28: "spent 12 on lunch and 5 on coffee", "lunch 8.99 and coffee 3.50" are two plain spends: each is
  // logged, below.)
  ['paid 1500 for transport and 700 for data', '₦2,200', '₦1,500', 'NGN'],
  // 8.6 fixer follow-up: "back" beside a trip is not money in; the second figure is the one the doing word owns, never a price alone (finding 5)
  ['£6 bus there and £6 back', '£12', '£6'],
  ['bus ₦500 there and ₦500 back', '₦1,000', '₦500', 'NGN'],
  ['£50 jacket, paid £30 in the sale', '£80', '£30'],
];

describe('the sentence table', () => {
  it('is big enough: 5 from the task plus 40 more, half and half', () => {
    expect(SHOULD_LOG.length + SHOULD_NOT_LOG.length).toBeGreaterThanOrEqual(45);
    expect(SHOULD_LOG.length).toBeGreaterThanOrEqual(25);
    expect(SHOULD_NOT_LOG.length).toBeGreaterThanOrEqual(25);
    expect(new Set([...SHOULD_LOG.map((r) => r[0]), ...SHOULD_NOT_LOG.map((r) => r[0])]).size).toBe(SHOULD_LOG.length + SHOULD_NOT_LOG.length);
    // both currencies, in both halves
    expect(SHOULD_LOG.some((r) => r[3] === 'NGN')).toBe(true);
    expect(SHOULD_NOT_LOG.some((r) => r[3] === 'NGN')).toBe(true);
  });

  it.each(SHOULD_LOG)('logs "%s" as %i (%s)', async (text, amount, label, currency) => {
    const w = await world(currency ?? 'GBP');
    const before = w.state.txns.length;
    let out = await w.say(text);
    // (Terra fix, 20 Nov 2026, T5#14: a spend over ten full weeks' amount is asked about first; the yes logs it as typed.)
    if (/^That's a big one: /.test(out[0]?.text ?? '')) out = await w.say('yes');
    expect(out.length).toBeGreaterThanOrEqual(1);
    expect(out[0].text).toMatch(/^Got it, /);
    const txns = w.store.require(w.userId).txns;
    expect(txns).toHaveLength(before + 1);
    expect(txns.at(-1)).toMatchObject({ amount: -amount, type: 'cash_manual', description: (label ?? 'cash spend').toUpperCase() });
  });

  // Terra fix (20 Nov 2026, T3#28, T1#3, T1#28): a count with a price each, and two plain spends, are logged as said: the total, or each part.
  it.each([
    ['3 coffees at £2.50 each', [750]], ['bought 3 coffees at £2.50 each', [750]], ['four beers at £5 each', [2000]],
    ['spent 12 on lunch and 5 on coffee', [1200, 500]], ['paid 30 for petrol and 5 for parking', [3000, 500]], ['spent 12 on lunch, 5 on coffee', [1200, 500]],
    ['lunch 8.99 and coffee 3.50', [899, 350]],
  ] as [string, number[]][])('logs "%s" as said', async (text, amounts) => {
    const w = await world();
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out[0].text).toMatch(/^(?:Got it,|Logged) /);
    const txns = w.store.require(w.userId).txns;
    expect(txns.slice(before).map((t) => -t.amount)).toEqual(amounts);
  });

  // Terra fix (20 Nov 2026, T1#6, T1#7): yesterday, the day before they joined, is logged on that day; this week's amount does not move.
  it.each([
    ['spent £20 on lunch yesterday', 2000, 'GBP'], ['spent £20 on drinks last night', 2000, 'GBP'], ['had a ₦3,000 shawarma yesterday evening', 300000, 'NGN'],
  ] as [string, number, CurrencyCode][])('logs "%s" on yesterday, outside this week', async (text, amount, currency) => {
    const w = await world(currency);
    const before = refresh(w.state, w.clock.now());
    const out = await w.say(text);
    expect(out[0].text).toMatch(/^Got it, .* yesterday\. That was last week, so this week's amount stays as it is\.$/);
    const txns = w.store.require(w.userId).txns;
    expect(txns.at(-1)).toMatchObject({ amount: -amount, type: 'cash_manual', date: '2026-11-08' });
    expect(refresh(w.store.require(w.userId), w.clock.now()).day.remainingWeek).toBe(before.day.remainingWeek);
  });

  it.each(SHOULD_ASK)('does NOT log "%s": asks which, %s or %s (never the count on its own)', async (text, first, second, currency) => {
    const w = await world(currency ?? 'GBP');
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out, 'one reply').toHaveLength(1);
    expect(out[0].text).toMatch(/^Did you mean one of these\?/);
    expect(out[0].text).toContain(`1 Log ${first} you spent`);
    expect(out[0].text).toContain(`2 Log ${second} you spent`);
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it.each(SHOULD_NOT_LOG)('does NOT log "%s": reply kind %s', async (text, reply, shows, currency) => {
    const w = await world(currency ?? 'GBP');
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out, 'one reply').toHaveLength(1);
    expect(out[0].text).toMatch(REPLY[reply]);
    if (shows) expect(out[0].text).toContain(shows);
    expect(w.store.require(w.userId).txns).toHaveLength(before);
    expect(out[0].text).not.toMatch(/^Got it/);
  });
});

describe('8.6 fixer follow-up, THE SPEND SIGNAL: a not-spend word beside a spend never says "haven\'t counted"', () => {
  // A spend the rules cannot log at full confidence is offered (one "Log £X you spent" option), never dropped with the not-spend line.
  it.each([
    ['we won the pub quiz, drinks were £30', '£30', 'GBP'],
    ['won the raffle and the taxi home was £12', '£12', 'GBP'],
    ['refund came through, uber £14', '£14', 'GBP'],
    ['uber £18 back from the airport', '£18', 'GBP'],
    ['uber back from town £22', '£22', 'GBP'],
    ['won the lottery lol, kebab £8', '£8', 'GBP'],
    ['my balance is £300 after paying £50 for gas', '£50', 'GBP'],
    ['my balance is ₦45,000 after paying ₦5,000 for data', '₦5,000', 'NGN'],
  ] as [string, string, CurrencyCode][])('"%s" offers %s, logs nothing until picked, never the not-spend line', async (text, figure, currency) => {
    const w = await world(currency);
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out).toHaveLength(1);
    expect(out[0].text).not.toMatch(/haven't counted/);
    expect(out[0].text).toContain(`1 Log ${figure} you spent`);
    expect((out[0].text.match(/Log [£₦]/g) ?? []).length, 'the only figure offered').toBe(1);
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  // Finding 6: "yesterday" dates a spend only when it is the time of the spending. Signed up Monday 9 Nov; the clock moves to Wednesday.
  const WED = '2026-11-11T10:00:00Z';
  const cash = (w: Awaited<ReturnType<typeof world>>) => w.store.require(w.userId).txns.filter((t) => t.type === 'cash_manual');
  it.each([
    ['spent £20 on lunch, same as yesterday', 2000, '2026-11-11', 'LUNCH', 'GBP'],
    ['spent £15 on lunch like yesterday', 1500, '2026-11-11', 'LUNCH', 'GBP'],
    ['spent £9 on lunch, cheaper than yesterday', 900, '2026-11-11', 'LUNCH', 'GBP'],
    ['spent ₦30 on suya, same as yesterday', 3000, '2026-11-11', 'SUYA', 'NGN'], // (a small figure: the demo week is in pounds' size)
    ['yesterday spent £12 on a taxi', 1200, '2026-11-10', 'TAXI', 'GBP'],
  ] as [string, number, string, string, CurrencyCode][])('Wednesday: "%s" goes on the day of the spending', async (text, amount, date, desc, currency) => {
    const w = await world(currency);
    w.clock.set(WED);
    const out = await w.say(text);
    expect(out[0].text).toMatch(/^Got it, /);
    expect(cash(w)).toEqual([expect.objectContaining({ amount: -amount, date, description: desc })]);
    const snap = refresh(w.state, w.clock.now());
    expect(snap.day.spentToday).toBe(date === '2026-11-11' ? amount : 0);
    expect(out[0].text).toContain(`${formatMoney(Math.max(0, snap.day.allowanceToday - snap.day.spentToday)).slice(1)} left for today`);
  });

  it.each([['spent £30 since yesterday'], ['spent £10 more than yesterday'], ['spent £20 from yesterday']])('Wednesday: "%s" asks, nothing logged', async (text) => {
    const w = await world();
    w.clock.set(WED);
    expect((await w.say(text))[0].text).toMatch(REPLY.not_sure);
    expect(cash(w)).toHaveLength(0);
  });

  it('Monday: "spent £20 on lunch, same as yesterday" is today\'s spend (yesterday is last week, but the spend is not)', async () => {
    const w = await world();
    const out = await w.say('spent £20 on lunch, same as yesterday');
    expect(out[0].text).toMatch(/^Got it, £20 on lunch\. /);
    expect(cash(w)).toEqual([expect.objectContaining({ amount: -2000, date: '2026-11-09', description: 'LUNCH' })]);
  });
});

describe('task 8.6: a model never logs a figure the rules would not (amountOf is null for an unclear amount or a price each)', () => {
  // A "dumb" model that always logs the FIRST figure in the text, sure of itself. The rules' asks must still log nothing.
  const firstFigure = () => new FakeLlm({ classify: (t: string) => ({ intent: { type: 'log_spend', amount: parseMoney(t) ?? 100 }, confidence: 0.95, source: 'llm' }) });
  it.each([
    ['£10-15 on lunch'], ['spent £10 to £15 on lunch'], ['spent £ 1 500 on rent'], ['spent £1.5 m on a house'], ['paid £10 per person'],
    ['tickets £40 each'], ['paid £20 and got £5 change'], ["spent £1'500 on rent"], // (fix round 3: 'a £2 coffee and a £3 cake' is two sure spends now, ahrPolishFix3Spend)
    // (Terra fix, 20 Nov 2026: '3 coffees at £2.50 each' is the rules' own £7.50 now, never the model's first figure: 'logs "%s" as said' above.)
  ])('%s: nothing logged', async (text) => {
    const w = await world('GBP', { llm: firstFigure() });
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out).toHaveLength(1);
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });
  it('...and spent ₦5 m on rent (naira) logs nothing either', async () => {
    const w = await world('NGN', { llm: firstFigure() });
    const before = w.state.txns.length;
    await w.say('spent ₦5 m on rent');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });
});

describe('task 8.6 follow-up (DATED_SPEND): "yesterday" and "last night" go on yesterday when this week counts it, else ask; never today', () => {
  // Signed up on Monday 9 Nov (START); the clock moves to Wednesday 11 Nov, so yesterday (Tue 10) is a counted day of this week.
  const WED = '2026-11-11T10:00:00Z';
  const wednesday = async (currency: CurrencyCode = 'GBP') => { const w = await world(currency); w.clock.set(WED); return w; };
  const cash = (w: Awaited<ReturnType<typeof world>>) => w.store.require(w.userId).txns.filter((t) => t.type === 'cash_manual');

  it.each([
    ['spent £20 on lunch yesterday', 2000, 'LUNCH', /^Got it, £20 on lunch yesterday\. /, 'GBP'],
    ['spent £20 on drinks last night', 2000, 'DRINKS', /^Got it, £20 on drinks yesterday\. /, 'GBP'],
    ['spent £12 yesterday', 1200, 'CASH SPEND', /^Got it, £12 yesterday\. /, 'GBP'],
    ['had a £9 pizza yesterday evening', 900, 'PIZZA', /^Got it, £9 on pizza yesterday\. /, 'GBP'],
    ['spent ₦20 on suya yesterday', 2000, 'SUYA', /^Got it, ₦20 on suya yesterday\. /, 'NGN'],
  ] as [string, number, string, RegExp, CurrencyCode][])('%s: logged on Tue 10 Nov, today untouched', async (text, amount, desc, reply, currency) => {
    const w = await wednesday(currency);
    const out = await w.say(text);
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(reply);
    expect(cash(w)).toEqual([expect.objectContaining({ amount: -amount, date: '2026-11-10', description: desc })]);
    // the daily figure sees the right day: nothing spent today, yesterday's spend in the week so far, and the reply's figure is the engine's
    const snap = refresh(w.state, w.clock.now());
    expect(snap.day.spentToday).toBe(0);
    expect(snap.day.spentBeforeToday).toBeGreaterThanOrEqual(amount);
    expect(out[0].text).toContain(`${formatMoney(Math.max(0, snap.day.allowanceToday - snap.day.spentToday)).slice(1)} left for today`); // (sign is the user's)
  });

  it('a big spend yesterday: the reply carries the over-the-week line and marks it said; today is not called over', async () => {
    const w = await wednesday();
    const out = await w.say('spent £500 on rent yesterday');
    expect(out[0].text).toMatch(/^Got it, £500 on rent yesterday\. That puts you £\d+ past this week's amount\./);
    const snap = refresh(w.state, w.clock.now());
    expect(snap.day.overWeek).toBe(true);
    expect(w.state.flags.overWeekAlertWeek).toBe(snap.plan.weekStart);
    expect(w.state.flags.overAlertDay).toBeUndefined(); // nothing was spent today
    expect(cash(w)[0].date).toBe('2026-11-10');
  });

  it('undo takes the yesterday spend back, and "that\'s wrong" then "£15" puts it back on yesterday, not today', async () => {
    const w = await wednesday();
    await w.say('spent £20 on lunch yesterday');
    expect((await w.say('undo'))[0].text).toMatch(/^Removed: £20 on lunch\./);
    expect(cash(w)).toHaveLength(0);
    await w.say('spent £20 on lunch yesterday');
    await w.say("that's wrong");
    await w.say('£15');
    expect(cash(w)).toEqual([expect.objectContaining({ amount: -1500, date: '2026-11-10' })]);
  });

  it('a menu for two amounts said about yesterday logs the pick on yesterday', async () => {
    const w = await wednesday();
    expect((await w.say('a £2 coffee and a £3 cake yesterday'))[0].text).toContain('1 Log £5 you spent yesterday');
    await w.say('1');
    expect(cash(w)).toEqual([expect.objectContaining({ amount: -500, date: '2026-11-10' })]);
  });

  // Terra fix (20 Nov 2026, T1#6, T1#7): a day of the last week outside this week's counted days is logged on THAT day (never today), and
  // this week's figures stay as they are. (It used to be refused: "I only add what you spend today", a dead end.)
  it('yesterday not in this week (Monday: Sunday was last week), or before they joined: logged on that day, this week unchanged (never today)', async () => {
    const monday = await world(); // START is a Monday
    const left = refresh(monday.state, monday.clock.now()).day.remainingWeek;
    const a = await monday.say('spent £20 on lunch yesterday');
    expect(a[0].text).toBe("Got it, £20 on lunch yesterday. That was last week, so this week's amount stays as it is.");
    expect(cash(monday)).toEqual([expect.objectContaining({ amount: -2000, date: '2026-11-08' })]);
    expect(refresh(monday.store.require(monday.userId), monday.clock.now()).day.remainingWeek).toBe(left);
    const store = createStore();
    const clock = createClock(WED);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true }); // joined Wednesday
    for (const q of store.require(userId).questions) q.status = 'skipped';
    const out = await handleInbound(deps, { userId, text: 'spent £20 on drinks last night', channel: 'simulator' });
    expect(out[0].text).toBe("Got it, £20 on drinks yesterday. That was before you joined, so this week's amount stays as it is.");
    expect(store.require(userId).txns.filter((t) => t.type === 'cash_manual')).toEqual([expect.objectContaining({ amount: -2000, date: '2026-11-10' })]);
  });

  it('yesterday on or before the last Sunday review is not logged either', async () => {
    const w = await wednesday();
    await w.deps.send(w.userId, 'weekly_review', 'Your week in review.'); // a review sent now (Wednesday): yesterday is before it
    expect((await w.say('spent £20 on lunch yesterday'))[0].text).toMatch(/^That was in last week, which I've already wrapped up, so I haven't added £20\./);
    expect(cash(w)).toHaveLength(0);
  });

  it('"this morning" and "earlier today" are today; "the night before", "on Monday", "the other day", "at the weekend" ask', async () => {
    for (const text of ['spent £20 on lunch this morning', 'spent £20 on lunch earlier today']) {
      const w = await wednesday();
      await w.say(text);
      expect(cash(w), text).toEqual([expect.objectContaining({ amount: -2000, date: '2026-11-11' })]);
    }
    // (Terra fix, 20 Nov 2026, T1#10: "on monday" and "the day before yesterday" name one day of the last week: logged on it, Monday.)
    for (const text of ['spent £15 on lunch on monday', 'spent £15 on food the day before yesterday']) {
      const w = await wednesday();
      await w.say(text);
      expect(cash(w), text).toEqual([expect.objectContaining({ amount: -1500, date: '2026-11-09' })]);
    }
    for (const text of ['spent £15 on food the night before', 'spent £15 on lunch the other day', 'spent £15 at the weekend']) {
      const w = await wednesday();
      expect((await w.say(text))[0].text, text).toMatch(REPLY.other_day);
      expect(cash(w), text).toHaveLength(0);
    }
  });

  it('a model never dates a spend: its log has no day (the schema drops one), so it goes on today', async () => {
    const llm = new FakeLlm({ classify: () => ({ intent: { type: 'log_spend', amount: 700, day: '2026-11-10' } as never, confidence: 0.95, source: 'llm' }) });
    const w = await world('GBP', { llm });
    w.clock.set(WED);
    await w.say('coffee and cake seven quid');
    expect(cash(w).every((t) => t.date !== '2026-11-10')).toBe(true);
  });
});

describe('8.6 rework round 1: a model\'s log never picks a day or one of two figures (the rules read the day; another day refuses it)', () => {
  const WED = '2026-11-11T10:00:00Z'; // signed up Monday (START): yesterday (Tue 10) is a counted day
  const firstFigure = () => new FakeLlm({ classify: (t: string) => {
    const n = parseMoney(t) ?? Math.round(Number(t.match(/\d+(?:\.\d{1,2})?/)?.[0] ?? 1) * 100);
    return { intent: { type: 'log_spend', amount: n }, confidence: 0.95, source: 'llm' };
  } });
  const cash = (w: Awaited<ReturnType<typeof world>>) => w.store.require(w.userId).txns.filter((t) => t.type === 'cash_manual');
  it.each([
    ['lunch yesterday 8.99', 899], ['coffee 3.50 yesterday', 350], ['8.99 lunch yesterday', 899], ['yesterday groceries 45.20', 4520],
  ])('%s: the model\'s figure goes on yesterday, never today', async (text, amount) => {
    const w = await world('GBP', { llm: firstFigure() });
    w.clock.set(WED);
    // Hardening A4 (LLM-10): a log only the model read is asked about first; nothing is saved before the yes.
    expect((await w.say(text))[0].text).toMatch(/^Log £[\d.]+.*\? Reply yes or no\.$/);
    expect(cash(w)).toHaveLength(0);
    await w.say('yes');
    expect(cash(w)).toEqual([expect.objectContaining({ amount: -amount, date: '2026-11-10' })]);
  });
  it.each([['lunch 8.99 on monday'], ['8.99 yesterday and 3.50 today']])(
    '%s: no model log is taken', async (text) => {
      const w = await world('GBP', { llm: firstFigure() });
      w.clock.set(WED);
      await w.say(text);
      expect(cash(w)).toHaveLength(0);
    });
  // (Terra fix, 20 Nov 2026, T1#3: two plain spends are the rules' own: each part logged as typed, never the model's one figure.)
  it.each([['lunch 8.99 and coffee 3.50', [899, 350]], ['spent 12 on lunch and 5 on coffee', [1200, 500]]] as [string, number[]][])(
    '%s: the rules log each part, no model log is taken', async (text, amounts) => {
      const w = await world('GBP', { llm: firstFigure() });
      w.clock.set(WED);
      await w.say(text);
      expect(cash(w).map((t) => -t.amount)).toEqual(amounts);
    });
});

describe('task 8.6 follow-up: an unclear amount is never shown back as a part of it, and a model never sees it', () => {
  it('a naira person typing "£ 1 500": the not-sure line, never "£1"; "£1 500" (read whole) gets the currency line with £1,500', async () => {
    const w = await world('NGN');
    const out = await w.say('spent £ 1 500 on rent');
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(REPLY.not_sure_ngn);
    expect(out[0].text).not.toMatch(/£1\b(?!,)/);
    expect((await w.say('spent £1 500 on rent'))[0].text).toBe("Your Stash is in naira, so I can't add £1,500. Send it in ₦?");
    expect(w.store.require(w.userId).txns.filter((t) => t.type === 'cash_manual')).toHaveLength(0);
  });

  it.each([['£10-15 on lunch'], ['spent £ 1 500 on rent'], ['tickets £40 each'], ['paid £20 and got £5 change']])(
    'with a model on, %s gets the not-sure line and no model call', async (text) => {
      const llm = new FakeLlm({ classify: (t: string) => ({ intent: { type: 'log_spend', amount: parseMoney(t) ?? 100 }, confidence: 0.95, source: 'llm' }) });
      const w = await world('GBP', { llm });
      const out = await w.say(text);
      expect(out[0].text).toMatch(REPLY.not_sure);
      expect(llm.classifyCalls).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------
// 2. The meanings behind the table (sentences the table does not hold)
// ---------------------------------------------------------------------------

describe('a sentence about a bill, money in, a debt, a plan or another day is not a spend (by meaning)', () => {
  const NOT: [string, string][] = [
    ['my rent is £700 now', 'regular'], ['the mortgage went up to £900', 'regular'], ["rent's £650", 'regular'],
    ['my broadband costs £30', 'regular'], ['£650 a month is my rent', 'regular'], ['my council tax is £120', 'regular'],
    ['the gas bill was £60', 'regular'], ['my phone bill went up to £35', 'regular'],
    ['I earn £2000 a month', 'money_in'], ['my wages are £1200 a week', 'money_in'], ['my bonus came to £500', 'money_in'], ['I got a refund of £30', 'money_in'],
    ['dad paid me £100', 'money_in'], ['payday, £1,800 landed', 'money_in'], ['got my cashback, £4', 'money_in'],
    ['she owes me £30', 'owed'], ['I borrowed £20 from Jo', 'owed'], ['I lent my brother £40', 'owed'],
    ['thinking of buying a £200 jacket', 'plan'], ['I will spend £50 tomorrow', 'plan'], ['planning to pay £80 next week', 'plan'],
    ['gonna get a £15 haircut', 'plan'],
    ['dinner was £30 last week', 'other_day'],
  ];
  // Terra fix (20 Nov 2026, T1#10): one day of the last week named by its weekday is that day (the router logs it there, or says why not).
  it.each([['drinks were £25 last friday', 2500], ['spent £40 on friday', 4000]] as [string, number][])('%s -> a spend on Fri 6 Nov', (text, amount) => {
    expect(parseRules(text, { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount, day: '2026-11-06' });
  });
  it('"£12 was £12 three days ago" is still never logged as it stands', () => {
    expect(parseRules('£12 was £12 three days ago', { today: '2026-11-09' }).intent.type).toBe('unknown');
  });
  it.each(NOT)('%s -> %s, never log_spend', (text, kind) => {
    const r = parseRules(text, { today: '2026-11-09' });
    expect(r.notSpend?.kind).toBe(kind);
    expect(r.intent.type).toBe('unknown');
    expect(r.confidence).toBeLessThan(0.6);
  });

  // What is still a spend: the person says they did it, even about rent, and even with a time word in the sentence.
  const SPENDS: [string, number][] = [
    ['I spent £650 on rent', 65_000], ['paid £30 for my broadband', 3000], ['spent £12 on lunch, meeting at 8.30', 1200],
    ['bought a £25 gift for the party', 2500], ['paid a £50 deposit', 5000], ['spent £30 on a birthday present', 3000],
  ];
  it.each(SPENDS)('%s is still a spend of %i', (text, pence) => {
    const r = parseRules(text, { today: '2026-11-09' });
    expect(r.intent).toMatchObject({ type: 'log_spend', amount: pence });
    expect(r.notSpend).toBeUndefined();
  });

  it('the old behaviour for a label and an amount with no statement words is unchanged ("rent £600" is a log)', () => {
    expect(parseRules('rent £600', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 60_000, label: 'rent' });
  });

  it('a bare number with no sign or word is not a spend on its own: a time, a date or a distance ("8.30", "12.05", "5k")', () => {
    for (const text of ['coffee 8.30', 'run 5k', 'lunch 12.05']) {
      const r = parseRules(text, { today: '2026-11-09' });
      expect(r.intent.type, text).not.toBe('log_spend');
    }
    // ...but with a doing word it is the price
    expect(parseRules('spent 4.50 on coffee', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 450 });
    expect(parseRules('bought a car for 5k', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 500_000 });
  });

  it('"is £12 ok for lunch?" and "would £40 be too much?" are afford questions', () => {
    expect(detectTopic('is £12 ok for lunch?')).toEqual({ kind: 'afford', amount: 1200, label: 'lunch' });
    expect(detectTopic('would £40 be too much for a haircut?')).toMatchObject({ kind: 'afford', amount: 4000 });
  });

  it('a naira user: a bill, money in and a plan are not logged either', async () => {
    const w = await world('NGN');
    const before = w.state.txns.length;
    expect((await w.say('my rent is ₦150,000'))[0].text).toMatch(REPLY.regular);
    expect((await w.say('my salary is ₦400,000'))[0].text).toContain('₦400,000');
    expect((await w.say('going to spend ₦5,000 on shoes'))[0].text).toContain('₦5,000');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });
});

describe('money.ts reads a clock time as no amount, and a price as money', () => {
  it('"at 8.30", "by 5.15", "8.30 pm" are times', () => {
    for (const text of ['see you at 8.30', 'back by 5.15', 'at 7.45 tonight', 'about 6.00', 'there 8.30 pm', 'done 10.30am sharp', 'from 9.00']) {
      expect(parseMoney(text), text).toBeNull();
    }
  });
  it('a price is still a price (a minute cannot be 99; a sign or a doing word makes it money)', () => {
    expect(parseMoney('got it at 12.99')).toBe(1299);
    expect(parseMoney('spent 4.50 on coffee')).toBe(450);
    expect(parseMoney('coffee 4.50')).toBe(450);
    expect(parseMoney('at £8.30')).toBe(830);
    expect(moneyMentions('see you at 8.30, it cost £12')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// 3. An answer is not a spend; a bare reply only answers an open, recent question
// ---------------------------------------------------------------------------

describe('an answer to a question Stash just asked is not a spend', () => {
  it('"How much is your rent?" then "£650": nothing logged, one line', async () => {
    const w = await world();
    const before = w.state.txns.length;
    await w.ask('How much is your rent?');
    const out = await w.say('£650');
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("Thanks. I haven't counted £650 as spending.");
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('"650 rent" (an amount and a word) is the answer too', async () => {
    const w = await world();
    const before = w.state.txns.length;
    await w.ask('How much is your rent?');
    const out = await w.say('650 rent');
    expect(out[0].text).toBe("Thanks. I haven't counted that as spending.");
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('the same "£650" with no question just asked is read as before (a lone amount asks what it is)', async () => {
    const w = await world();
    const out = await w.say('£650');
    expect(out[0].text).toContain('Did you mean');
    expect(w.store.require(w.userId).txns).toHaveLength(w.state.txns.length);
  });

  it('...and so is "£650" to a question asked too long ago', async () => {
    const w = await world();
    await w.ask('How much is your rent?');
    w.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 + 1);
    expect((await w.say('£650'))[0].text).toContain('Did you mean');
  });

  it('a spend said right after a question is still a spend when it says so ("spent £12 on lunch")', async () => {
    const w = await world();
    await w.ask('How much is your rent?');
    const out = await w.say('spent £12 on lunch');
    expect(out[0].text).toMatch(/^Got it, £12 on lunch/);
  });

  it('"What\'s it for?" (the goal question) then "£650" or "650 rent": nothing is logged and the goal is not lost', async () => {
    const w = await world();
    const before = w.state.txns.length;
    const first = await w.say('new goal');
    expect(first[0].text).toBe("What's it for?");
    expect((await w.say('£650'))[0].text).toBe("What's it for?");
    expect(w.state.flow?.type).toBe('goal');
    await w.say('650 rent');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('a question that is waiting still takes the answer ("£150" to a "what is it?" question)', async () => {
    const w = await world('GBP', { keepQuestions: true });
    const q = w.state.questions.find((x) => x.status === 'asked');
    expect(q).toBeDefined();
    const before = w.state.txns.length;
    await w.say('2');
    expect(w.store.require(w.userId).questions.find((x) => x.id === q!.id)?.status).toBe('answered');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('a waiting question takes a sentence about a regular amount as its answer, not a "not spending" line', () => {
    // (Task 4.1 follow-up: the fixture's prompt was 'p?'. A real question always names its amount, and a figure now answers only the
    // question that names it, so the prompt is the real p2p_out wording. The assertion is unchanged.)
    const q = { id: 'q', kind: 'p2p_out' as const, subjectId: 'J SMITH', prompt: "What's the £650 to J SMITH every month?", options: [], allowFreeText: true, impactWeekly: 1, status: 'asked' as const };
    const r = parseRules("it's my rent, £650", { today: '2026-11-09', pendingQuestion: q });
    expect(r.intent).toMatchObject({ type: 'answer', questionId: 'q' });
    expect(r.notSpend).toBeUndefined();
    // a question that names no amount takes no figure: the sentence gets its own line (FAIL-SAFE: never the wrong payee)
    expect(parseRules("it's my rent, £650", { today: '2026-11-09', pendingQuestion: { ...q, prompt: 'Do you use both?' } }).notSpend?.kind).toBe('regular');
  });
});

describe('a sentence about OTHER money is never taken as the answer to the waiting question (task 4.1 follow-up)', () => {
  /** Sam straight after sign-up: the question that is waiting is about the money from J SMITH. */
  async function withJSmith() {
    const w = await world('GBP', { keepQuestions: true });
    const q = w.state.questions.find((x) => x.status === 'asked')!;
    expect(q.subjectId).toBe('J SMITH');
    const named = moneyMentions(q.prompt).map((m) => m.pence);
    expect(named.length).toBeGreaterThan(0);
    return { w, q, amount: named[0] };
  }
  const budget = (w: Awaited<ReturnType<typeof world>>) => refresh(w.store.require(w.userId), w.clock.now()).plan.available;

  it.each([
    ['my salary is £2000 a month', 'money_in'], ['I earned £80 today', 'money_in'], ['my wages are £1200 a week', 'money_in'],
    ['my pocket money is £20 a week', 'money_in'], ['she owes me £30', 'owed'], ['Sam owes me £20', 'owed'],
  ] as const)('"%s": its own %s line; no rule for J SMITH, the question stays asked, the week and the spending unchanged', async (text, kind) => {
    const { w, q } = await withJSmith();
    const week = budget(w);
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out, 'one line back').toHaveLength(1);
    expect(out[0].text).toMatch(REPLY[kind]);
    const after = w.store.require(w.userId);
    expect(after.rules.filter((r) => r.key === 'J SMITH')).toEqual([]);
    expect(after.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(budget(w)).toBe(week);
    expect(after.txns).toHaveLength(before);
  });

  it('...also hours after the question was asked', async () => {
    const { w, q } = await withJSmith();
    w.clock.advanceMinutes(180);
    const week = budget(w);
    await w.say('my salary is £2000 a month');
    expect(w.store.require(w.userId).rules.filter((r) => r.key === 'J SMITH')).toEqual([]);
    expect(w.store.require(w.userId).questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(budget(w)).toBe(week);
  });

  it('a sentence with no figure, or with the question\'s own amount, still answers it', () => {
    const q = { id: 'q', kind: 'p2p_in' as const, subjectId: 'J SMITH', prompt: 'J SMITH has sent you £200 twice. What is it?', options: [], allowFreeText: true, impactWeekly: 1, status: 'asked' as const };
    for (const t of ["that's my salary", "it's pay from work", 'that £200 was my wages', 'the £200 from J Smith is my wages']) {
      expect(parseRules(t, { today: '2026-11-09', pendingQuestion: q }).intent, t).toMatchObject({ type: 'answer', questionId: 'q' });
    }
    // ...but another figure, or another payee with the same figure, does not
    for (const t of ['my salary is £2000 a month', 'that £200 from Jo was my wages', 'that £200 from work was my wages', 'she owes me £30']) {
      const r = parseRules(t, { today: '2026-11-09', pendingQuestion: q });
      expect(r.intent.type, t).toBe('unknown');
      expect(r.notSpend, t).toBeDefined();
    }
  });

  // Reviewer-proven fix (task 4.1, stop rule step 2): a sentence that passes money between people answers the waiting question only
  // when it names nobody but the speaker and the question's own payee. A name first in the sentence, or in lowercase, is still a name.
  it.each([
    'Tesco pays me £200 wages', 'tesco pays me £200 wages', 'Sam pays my wages, £200', 'Sarah pays me £200 a month for work',
    'Nan gives me £200 a month, it is my allowance', 'Dad gives me £200 pocket money', 'Sam owes me £200', 'Jo pays me back £200',
    'my mate sam owes me £200', 'I owe Sam £200',
  ])('"%s" (the question\'s own figure, another payee) is not the answer: one line, no J SMITH rule, question still asked', async (text) => {
    const { w, q, amount } = await withJSmith();
    expect(amount).toBe(20_000);
    const week = budget(w);
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out, 'one line back').toHaveLength(1);
    expect(out[0].kind).toBe('reply');
    expect(out[0].text).toMatch(/haven't counted £200/);
    const after = w.store.require(w.userId);
    expect(after.rules.filter((r) => r.key === 'J SMITH')).toEqual([]);
    expect(after.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(budget(w)).toBe(week);
    expect(week).toBe(23_000);
    expect(after.txns).toHaveLength(before);
  });

  it('...while the question\'s own payee, the speaker and "my job" still answer it', () => {
    const q = { id: 'q', kind: 'p2p_in' as const, subjectId: 'J SMITH', prompt: 'You get about £200 from J SMITH most months. What is it?', options: [], allowFreeText: true, impactWeekly: 1, status: 'asked' as const };
    for (const t of ['That £200 was my wages', 'the £200 from J Smith is my wages', "that's my salary", 'J Smith pays me £200 for work', 'my job pays me £200', 'that £200 is my allowance']) {
      expect(parseRules(t, { today: '2026-11-09', pendingQuestion: q }).intent, t).toMatchObject({ type: 'answer', questionId: 'q' });
    }
    const out = { ...q, kind: 'p2p_out' as const, prompt: "What's the £650 to J SMITH every month?" };
    expect(parseRules("it's my rent, £650", { today: '2026-11-09', pendingQuestion: out }).intent).toMatchObject({ type: 'answer', questionId: 'q' });
  });

  it('through the router: "that £<the question\'s amount> was my wages" answers the J SMITH question; "that\'s my salary" does too', async () => {
    for (const text of [(a: string) => `that ${a} was my wages`, () => "that's my salary"]) {
      const { w, q, amount } = await withJSmith();
      await w.say(text(`£${amount / 100}`));
      expect(w.store.require(w.userId).questions.find((x) => x.id === q.id)?.status, text('£')).not.toBe('asked');
    }
  });
});

describe('"1", "2", "yes" and "no" only answer a question that is open and recent, and only the latest', () => {
  it(`the question is open for OPEN_QUESTION_MS (${OPEN_QUESTION_MS / 60_000} minutes): inside it, "1" answers it`, async () => {
    const w = await world('GBP', { keepQuestions: true });
    const q = w.state.questions.find((x) => x.status === 'asked')!;
    w.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 - 1);
    const out = await w.say('1');
    expect(out[0].kind).toBe('answer_ack');
    expect(w.store.require(w.userId).questions.find((x) => x.id === q.id)?.status).toBe('answered');
  });

  // (Production readiness R1-2, 23 Nov 2026: this pinned the lost answer ("timed out", then "Okay" to the second try). An old question
  // still never captures "1", but it is shown again so the next reply can answer it.)
  it('an old leftover question cannot capture "1": nothing changes and the question is asked again', async () => {
    const w = await world('GBP', { keepQuestions: true });
    const q = w.state.questions.find((x) => x.status === 'asked')!;
    const before = w.state.txns.length;
    w.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 + 1);
    const out = await w.say('1');
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(/^That was a while ago, so here's the question again\. Nothing's saved yet\.\n\n/);
    expect(out[0].text).not.toBe(TIMED_OUT);
    const after = w.store.require(w.userId);
    expect(after.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(after.rules).toEqual(w.state.rules);
    expect(after.txns).toHaveLength(before);
  });

  it('a sentence in the person\'s own words still answers the question hours later (only a bare number needs it to be recent)', async () => {
    const w = await world('GBP', { keepQuestions: true });
    const q = w.state.questions.find((x) => x.status === 'asked' && x.kind === 'p2p_in')!;
    expect(q).toBeDefined();
    w.clock.advanceMinutes(3 * 60);
    const out = await w.say("it's someone paying me back");
    expect(out[0].kind).toBe('answer_ack');
    expect(w.store.require(w.userId).questions.find((x) => x.id === q.id)?.status).toBe('answered');
  });

  // (Production readiness R1-2: each bare reply a day later is no answer; the question is shown again instead of being lost.)
  it.each(['yes', 'no', '2', '3'])('"%s" a day later does not answer the old question: it is asked again', async (text) => {
    const w = await world('GBP', { keepQuestions: true });
    w.clock.advanceMinutes(24 * 60);
    const out = await w.say(text);
    expect(out.map((m) => m.text)[0], text).toMatch(/^That was a while ago, so here's the question again\./);
    expect(w.store.require(w.userId).questions.some((q) => q.status === 'answered')).toBe(false);
  });

  it('only the LATEST question can take the reply', async () => {
    const w = await world();
    // (Merge M4: the two questions are asked AFTER sign-up, as in life; backdated before it, a question with texts answered since it
    // was asked is not the last thing asked, MR2a finding 5. Set-up only; the expectation is unchanged.)
    w.clock.advanceMinutes(15);
    const [first, second] = w.state.questions;
    first.status = 'asked';
    first.askedAt = new Date(w.clock.now().getTime() - 10 * 60_000).toISOString();
    second.status = 'asked';
    second.askedAt = new Date(w.clock.now().getTime() - 5 * 60_000).toISOString();
    await w.say('1');
    const after = w.store.require(w.userId).questions;
    expect(after.find((q) => q.id === second.id)?.status).toBe('answered');
    expect(after.find((q) => q.id === first.id)?.status).toBe('asked');
  });

  it('with no question open at all, "1" gets one short line and logs nothing (also "yes", "no", "2")', async () => {
    const w = await world();
    const before = w.state.txns.length;
    for (const text of ['1', '2', 'yes', 'no']) {
      const out = await w.say(text);
      expect(out.map((m) => m.text), text).toEqual([text === '1' ? lateLine(text) : lateLine('no')]); // (once said, it is not a question any more)
    }
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('an old "did you mean" menu cannot capture "1" later', async () => {
    const w = await world();
    const before = w.state.txns.length;
    expect((await w.say('£12'))[0].text).toContain('Did you mean');
    expect(w.state.flow?.type).toBe('clarify');
    w.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 + 1);
    const out = await w.say('1');
    expect(out[0].text).toBe(TIMED_OUT);
    expect(w.store.require(w.userId).flow).toBeUndefined();
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('...and the same menu still works while it is fresh', async () => {
    const w = await world();
    await w.say('£12');
    w.clock.advanceMinutes(5);
    expect((await w.say('1'))[0].text).toContain('Got it, £12.');
  });

  it('an old goal confirmation cannot be started by a "yes" later; a fresh one can', async () => {
    const stale = await world();
    await stale.say('save £400 for a holiday by march');
    expect(stale.state.flow).toMatchObject({ type: 'goal', awaiting: 'confirm' });
    // (Owner test, 21 Nov 2026, brain/shelf.ts: still the last thing said, so a late yes answers it up to a day; after that it timed out.)
    stale.clock.advanceMinutes(24 * 60 + 1);
    expect((await stale.say('yes'))[0].text).toBe(TIMED_OUT);
    expect(stale.store.require(stale.userId).goals).toHaveLength(0);

    const fresh = await world();
    await fresh.say('save £400 for a holiday by march');
    fresh.clock.advanceMinutes(5);
    await fresh.say('yes');
    expect(fresh.store.require(fresh.userId).goals).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// 4. No model: a useful line, and never a log on a guess
// ---------------------------------------------------------------------------

describe('with no model, text the rules cannot read gets a useful short reply', () => {
  const GIBBERISH = ['asdfgh', 'hmm', 'delete the usual stuff', 'the usual stuff', 'blah blah', 'lorem ipsum dolor'];
  it.each(GIBBERISH)('"%s" says what Stash can do, with an example, not "Did you mean"', async (text) => {
    const w = await world();
    const before = w.state.txns.length;
    const out = await w.say(text);
    expect(out.map((m) => m.text)).toEqual(['I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".']);
    expect(out[0].text).not.toContain('Did you mean');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
    expect(w.state.flow).toBeUndefined();
  });

  it('the example is in the user\'s currency (a naira user is never shown £)', async () => {
    const w = await world('NGN');
    const out = await w.say('asdfgh');
    expect(out[0].text).toBe('I\'m not sure what you mean. Try "I spent ₦5,000 on lunch" or "what can I spend today".');
    expect(out[0].text).not.toContain('£');
  });

  it('it is one or two short sentences', () => {
    const text = copy.notSure();
    expect(text.split(/(?<=\.)\s+/).length).toBeLessThanOrEqual(2);
    expect(text.length).toBeLessThan(120);
  });

  // The reading of an amount that really has two meanings is still offered, so the person picks (and nothing is logged until they do).
  it('a lone amount still offers what it could be, and logs nothing until they pick', async () => {
    const w = await world();
    const before = w.state.txns.length;
    const out = await w.say('£12');
    expect(out[0].text).toContain('Did you mean');
    expect(out[0].text).toContain('1 Log £12 you spent');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  it('the rules being unsure never log (a long, unclear sentence with an amount, and "daily" with no on/off)', async () => {
    const w = await world();
    const before = w.state.txns.length;
    for (const text of ['£12 for that thing with sam at the big pub', 'daily']) {
      const out = await w.say(text);
      expect(out[0].text, text).toContain('Did you mean');
    }
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });

  // Hardening C10 (UX-10): was "the menu is still the fallback"; gibberish no longer gets a menu of unrelated guesses.
  it('with a model that finds nothing, gibberish gets the one not-sure line, not a menu', async () => {
    const w = await world('GBP', { llm: new FakeLlm({ classify: null }) });
    expect((await w.say('asdfgh'))[0].text).toMatch(/^I'm not sure what you mean/);
  });

  it('a model is never asked about a sentence the rules know is not a spend, and its figure is not logged', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'log_spend', amount: 65_000 }, confidence: 0.95, source: 'llm' } });
    const w = await world('GBP', { llm });
    const before = w.state.txns.length;
    const out = await w.say('£650 is my rent');
    expect(out[0].text).toMatch(REPLY.regular);
    expect(llm.classifyCalls).toHaveLength(0);
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });
});

// ---------------------------------------------------------------------------
// 5. The shortfall question (PLAN.md 8.2)
// ---------------------------------------------------------------------------

describe('the shortfall question: bills and goals come to more than the money Stash can see', () => {
  // Sam without the pay coming in: the bills are there, the income is not.
  function withoutIncome() {
    const real = PERSONAS.sam.history.bind(PERSONAS.sam);
    return vi.spyOn(PERSONAS.sam, 'history').mockImplementation((end) => real(end).filter((t) => t.amount < 0));
  }

  async function signUpSam() {
    const store = createStore();
    const clock = createClock(START);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
    return { store, clock, deps, userId, say, state: () => store.require(userId) };
  }

  it('is sent straight after the welcome, as the first and only question, and waits for the answer', async () => {
    const spy = withoutIncome();
    try {
      const s = await signUpSam();
      const out = s.state().outbox;
      expect(out.map((m) => m.kind)).toEqual(['welcome', 'question']);
      expect(out[0].text).toContain("your bills come to more than I can see coming in, so I've set your week at *£0* for now.");
      expect(out[1].text).toBe(copy.shortfallQuestion());
      expect(out[1].text).toBe("Your bills come to more than I can see coming in. Is there money I'm missing?\n1 Yes\n2 No, it's tight right now");
      expect(s.state().flow).toMatchObject({ type: 'shortfall' });
      expect(s.state().questions.some((q) => q.status === 'asked')).toBe(false); // one question at a time: the others wait
      expect(s.state().flags.onboardingQuestionsAsked).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('"1" and "2" are answered, in one line, and the next waiting question follows as its own message', async () => {
    const spy = withoutIncome();
    try {
      const yes = await signUpSam();
      const a = await yes.say('1');
      expect(a[0].text).toBe(copy.shortfallYes());
      expect(yes.state().flow).toBeUndefined();
      expect(a.length).toBeLessThanOrEqual(2);
      for (const m of a) expect((m.text.match(/\?/g) ?? []).length).toBeLessThanOrEqual(1);
      if (a[1]) expect(a[1].kind).toBe('question');

      const no = await signUpSam();
      const b = await no.say('no');
      expect(b[0].text).toBe(copy.shortfallNo());
      expect(no.state().flow).toBeUndefined();
    } finally {
      spy.mockRestore();
    }
  });

  it('a different message lets the question go (it is not asked twice) and is handled normally', async () => {
    const spy = withoutIncome();
    try {
      const s = await signUpSam();
      const out = await s.say('what can I spend today?');
      // (Production readiness R4-4: with no income the week is £0 and nothing is spent: explained, not "£0 to spend today".)
      expect(out[0].text).toMatch(/to spend today|Your week is £0 for now/);
      expect(s.state().flow).toBeUndefined();
    } finally {
      spy.mockRestore();
    }
  });

  it('an old shortfall question cannot capture a later "1"', async () => {
    const spy = withoutIncome();
    try {
      const s = await signUpSam();
      s.clock.advanceMinutes(OPEN_QUESTION_MS / 60_000 + 1);
      const out = await s.say('1');
      expect(out[0].text).toBe(TIMED_OUT);
      expect(s.state().flow).toBeUndefined();
    } finally {
      spy.mockRestore();
    }
  });

  it('is not asked when the week is not a shortfall (Sam as he is)', async () => {
    const s = await signUpSam();
    expect(s.state().outbox.map((m) => m.kind)).toEqual(['welcome', 'question']);
    expect(s.state().outbox[1].text).not.toBe(copy.shortfallQuestion());
    expect(s.state().flow).toBeUndefined();
  });

  it('a user who linked a bank in the chat gets it where the first question would go', async () => {
    const store = createStore();
    const clock = createClock(START);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test' };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
    const linked = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
    await completeLink(deps, store.require(userId), { ...linked, txns: linked.txns.filter((t) => t.amount < 0) }, { personaId: 'sam' });
    const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
    const budget = await say('skip');
    expect(budget.map((m) => m.kind)).toContain('budget');
    expect(budget.find((m) => m.kind === 'budget')?.text).toContain("I've set your week at *£0* for now");
    let all = budget;
    if (store.require(userId).onboarding?.step === 'reminders') all = await say('yes');
    const question = all.find((m) => m.kind === 'question');
    expect(question?.text).toBe(copy.shortfallQuestion());
    expect(store.require(userId).flow).toMatchObject({ type: 'shortfall' });
    expect((await say('2'))[0].text).toBe(copy.shortfallNo());
    expect(store.require(userId).flow).toBeUndefined();
  });
});


// ---------------------------------------------------------------------------
// Rework round 1
// ---------------------------------------------------------------------------

describe('the amount is the one with a sign, never a time next to it', () => {
  it('"caught the 7.45 train, cost me £12" is £12; "paid £8 for parking till 6.30" is £8', () => {
    expect(parseRules('caught the 7.45 train, cost me £12', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 1200 });
    expect(parseRules('paid £8 for parking till 6.30', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 800 });
    expect(parseRules('my train was at 7.45 and it cost 12 quid', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 1200 });
  });
  it('a time with no amount next to it is never an amount: "bought 2 tickets for the 7.30 showing" logs nothing', async () => {
    expect(moneyMentions('bought 2 tickets for the 7.30 showing')).toHaveLength(0);
    const w = await world();
    const before = w.state.txns.length;
    const out = await w.say('bought 2 tickets for the 7.30 showing');
    expect(out[0].text).toMatch(REPLY.not_sure);
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });
  it('a signed amount still wins when it comes first, and a price is still a price', () => {
    expect(parseRules('£12 for the 7.45 train', { today: '2026-11-09' }).intent).toMatchObject({ type: 'log_spend', amount: 1200 });
    expect(parseMoney('got it at 12.99')).toBe(1299);
  });
});

describe('a plan is a plan whatever the verb (might, maybe, thinking of, planning to + any verb)', () => {
  it.each([
    'might go for a £20 meal', 'might go to the cinema, £12', 'maybe go out for a £15 pizza', 'thinking of heading to a £30 concert',
    'planning to go to a £25 gig', 'may take a £10 cab', 'I could do a £14 lunch', 'fancy a £6 pastry',
  ])('%s is not logged', (text) => {
    const r = parseRules(text, { today: '2026-11-09' });
    expect(r.notSpend?.kind).toBe('plan');
    expect(r.intent.type).toBe('unknown');
  });
});

describe('the answer to a newer question wins over an older flow (one open question at a time, the newest wins)', () => {
  const NO_FEED = { everyday: false } as const;
  const day = '2026-11-09';
  /** Sam, Netflix queued (the others answered), daily texts on, nothing else waiting. */
  async function samWithNetflixQueued() {
    const w = await world();
    for (const q of w.state.questions) q.status = q.kind === 'amount_changed' ? 'queued' : 'answered';
    w.state.flags.onboardingQuestionsAsked = 3;
    await w.say('daily on');
    return w;
  }
  const netflix = (w: Awaited<ReturnType<typeof world>>) => w.store.require(w.userId).questions.find((q) => q.kind === 'amount_changed')!;

  it('shortfall user, daily texts on: "2" at 20:35 answers the Netflix question the 20:30 message asked, not the shortfall question', async () => {
    const real = PERSONAS.sam.history.bind(PERSONAS.sam);
    const spy = vi.spyOn(PERSONAS.sam, 'history').mockImplementation((end) => real(end).filter((t) => t.amount < 0));
    try {
      const store = createStore();
      const clock = createClock(START);
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
      const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
      const st = () => store.require(userId);
      expect(st().flow).toMatchObject({ type: 'shortfall' });
      for (const q of st().questions) q.status = q.kind === 'amount_changed' ? 'queued' : 'answered';
      const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
      st().profile.dailyReminders = true; // daily texts are on, and the shortfall question is still open
      await advanceTo(deps, londonAt(day, '20:31'), NO_FEED);
      const withQuestion = st().outbox.filter((m) => m.at.startsWith(`${day}T20:30`) && m.text.includes('Quick one'));
      expect(withQuestion.length, 'the 20:30 text asked the Netflix question').toBe(1);
      expect(st().questions.find((q) => q.kind === 'amount_changed')?.status).toBe('asked');
      clock.set(londonAt(day, '20:35').toISOString());
      const out = await say('2');
      expect(out.map((m) => m.text).join('\n')).not.toContain("That's tough");
      expect(st().questions.find((q) => q.kind === 'amount_changed')?.status).toBe('answered');
      expect(st().flow).toBeUndefined();
    } finally {
      spy.mockRestore();
    }
  });

  it('A1: a "did you mean" menu from 17:00 cannot take "1" at 20:35; the newest question (Netflix) does, and nothing is logged', async () => {
    const w = await samWithNetflixQueued();
    await advanceTo(w.deps, londonAt(day, '17:00'), NO_FEED);
    expect((await w.say('£12'))[0].text).toContain('Did you mean');
    const txns = w.store.require(w.userId).txns.length;
    await advanceTo(w.deps, londonAt(day, '20:31'), NO_FEED);
    expect(netflix(w).status).toBe('asked');
    w.clock.set(londonAt(day, '20:35').toISOString());
    const out = await w.say('1');
    expect(out[0].kind).toBe('answer_ack');
    expect(netflix(w).status).toBe('answered');
    expect(w.store.require(w.userId).txns).toHaveLength(txns);
    expect(w.store.require(w.userId).flow).toBeUndefined();
  });

  it.each(['yes', '1'])('A2/A3: a goal confirmation from 17:00 cannot be started by "%s" at 20:35; Netflix is answered, no goal starts', async (reply) => {
    const w = await samWithNetflixQueued();
    await advanceTo(w.deps, londonAt(day, '17:00'), NO_FEED);
    await w.say('save £400 for a holiday by march');
    expect(w.store.require(w.userId).flow).toMatchObject({ type: 'goal', awaiting: 'confirm' });
    await advanceTo(w.deps, londonAt(day, '20:31'), NO_FEED);
    expect(netflix(w).status).toBe('asked');
    w.clock.set(londonAt(day, '20:35').toISOString());
    await w.say(reply);
    expect(w.store.require(w.userId).goals).toHaveLength(0);
    expect(netflix(w).status).toBe('answered');
  });

  it('a flow stamps when it asked: a goal question that is answered starts its own clock again', async () => {
    const w = await world();
    await w.say('save £400 for a holiday');
    const first = (w.store.require(w.userId).flow as { at?: string }).at;
    expect(first).toBeDefined();
    w.clock.advanceMinutes(10);
    await w.say('by march');
    expect((w.store.require(w.userId).flow as { at?: string }).at! > first!).toBe(true);
    w.clock.advanceMinutes(10);
    await w.say('yes'); // 10 minutes after the proposal, 20 after the start: still fresh
    expect(w.store.require(w.userId).goals).toHaveLength(1);
  });
});

describe('"can I afford it?": every figure goes to the guard with what it is', () => {
  it('an over-budget Sam asking about a £60 jacket: the model is not asked at all; the plain afford line goes out, nothing in the guard log', async () => {
    // Task 4.3 fixer round 2 (router afford branch): when the engine says the item does NOT fit, the one unsafe answer is a yes, so the
    // model is never asked and the rules' own afford line is sent. (Before that fix this test checked the "doesn't fit" tags reached
    // the model; it now checks the model is not called at all, which is stronger.)
    const llm = new FakeLlm({ reply: 'Yes, you can afford the £60 jacket.' });
    const w = await world('GBP', { llm });
    // Spend most of the week so the jacket does not fit.
    w.state.txns.push({ id: 'big', date: '2026-11-09', amount: -22_000, description: 'BIG SPEND', type: 'card', category: 'Shopping' });
    const snap = refresh(w.store.require(w.userId), w.clock.now());
    const remaining = snap.day.remainingWeek;
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThan(6000);
    const out = await w.say('can I afford a £60 jacket this week?');
    expect(llm.replyCalls).toHaveLength(0);
    expect(w.store.require(w.userId).guardLog).toEqual([]);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe(affordCopy.afford({ amount: 6000, label: 'jacket', remainingWeek: remaining, daysLeft: snap.day.daysLeftIncludingToday, leftToday: Math.max(0, snap.day.allowanceToday - snap.day.spentToday) }));
    // The plain line names what is LEFT (£10) as left, and says the £60 is more than that: never a yes, never the £60 or the £50 over as "left".
    expect(out[0].text).toBe(`That's more than the ${formatMoney(remaining)} you've got left this week. It's your call. Next week starts fresh on Monday.`);
    expect(out[0].text).not.toMatch(/\byes\b|can afford|£60 left|£50 left/i);
    // the tag splits into the figure and its meaning the way the guard reads it (unchanged)
    expect(splitMeaning("£60 doesn't fit")).toEqual({ figure: '£60', meaning: "£60 doesn't fit" });
  });

  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed this: a jacket that fits is no longer handed to the model at all ("Yes,
  // it fits." with no figure was the model's). The code says it, with the figures; nothing is tagged because nothing is asked.
  it('a jacket that fits is answered by the code with its figures; the model is never asked', async () => {
    const llm = new FakeLlm({ reply: 'Yes, it fits.' });
    const w = await world('GBP', { llm });
    const out = await w.say('can I afford a £60 jacket this week?');
    expect(llm.replyCalls).toHaveLength(0);
    expect(out[0].text).not.toBe('Yes, it fits.');
    expect(out[0].text).toMatch(/£60 jacket .*left today.*\*£[\d,]+\* for the rest of the week/);
    const ctx = buildChatContext(w.store.require(w.userId), refresh(w.store.require(w.userId), w.clock.now()));
    expect(ctx.figureMeanings).not.toContain('£60 fits');
  });
});


describe('rework round 2: two amounts in one sentence', () => {
  const P = (t: string) => parseRules(t, { today: '2026-11-09' });
  it('the amount straight after the doing word is the spend, whatever else has a sign', () => {
    expect(P('spent 12.50 on lunch, only £20 left').intent).toMatchObject({ type: 'log_spend', amount: 1250 });
    expect(P('spent 25.00 on dinner plus a £5 tip').intent).toMatchObject({ type: 'log_spend', amount: 2500 });
    // Task 4.1 fixer: a BARE whole number after the doing word no longer beats a different signed amount (it may be a count, as in
    // "bought 4 for £12"), so "spent 20 on lunch, £5 left" now asks which (nothing logged): the safe direction. See SHOULD_ASK below.
    expect(P('spent 20 on lunch, £5 left')).toMatchObject({ intent: { type: 'unknown' }, alternatives: [{ type: 'log_spend', amount: 500 }, { type: 'log_spend', amount: 2000 }] });
    expect(P('paid 3000 naira for data, ₦500 left').intent).toMatchObject({ type: 'log_spend', amount: 300_000 });
  });
  it('a time is still never the amount, with or without a signed one', () => {
    expect(P('caught the 7.45 train, cost me £12').intent).toMatchObject({ type: 'log_spend', amount: 1200 });
    expect(P('paid £8 for parking till 6.30').intent).toMatchObject({ type: 'log_spend', amount: 800 });
  });
  it('a bare and a signed amount that disagree, with no doing word to say which: nothing is logged and both are offered', async () => {
    const r = P('coffee 4.50 and a £3 muffin');
    expect(r.intent.type).toBe('unknown');
    expect(r.alternatives).toEqual([{ type: 'log_spend', amount: 300 }, { type: 'log_spend', amount: 450 }]);
    const w = await world();
    const before = w.state.txns.length;
    const out = await w.say('coffee 4.50 and a £3 muffin');
    expect(out[0].text).toContain('Did you mean');
    expect(out[0].text).toContain('1 Log £3 you spent');
    expect(out[0].text).toContain('2 Log £4.50 you spent');
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });
  it('"spent 12.50 on lunch, only £20 left" and "spent 25.00 on dinner plus a £5 tip" never log the other amount', async () => {
    for (const [text, pence] of [['spent 12.50 on lunch, only £20 left', 1250], ['spent 25.00 on dinner plus a £5 tip', 2500]] as const) {
      const w = await world();
      await w.say(text);
      expect(w.store.require(w.userId).txns.at(-1)).toMatchObject({ amount: -pence });
    }
  });
});

describe('task 4.1 fixer: which amount was spent (rules.ts readAmount, one decision)', () => {
  const P = (t: string) => parseRules(t, { today: '2026-11-09' });
  it('"got a coffee, £30 dinner tomorrow": £30 sits beside "tomorrow", so it is a plan; through the router nothing is logged', async () => {
    expect(P('got a coffee, £30 dinner tomorrow')).toMatchObject({ intent: { type: 'unknown' }, notSpend: { kind: 'plan', amount: 3000 } });
    const w = await world();
    const before = w.state.txns.length;
    const out = await w.say('got a coffee, £30 dinner tomorrow'); // (memory notes the dinner as an event: task 4.4's reply)
    expect(out[0].text).not.toMatch(/^Got it/);
    expect(w.store.require(w.userId).txns).toHaveLength(before);
  });
  it('a count straight after the doing word is never the amount: with a different price beside it, both are offered and nothing is chosen', () => {
    for (const [t, price, count] of [['bought 4 for £12', 1200, 400], ['pay 4 for the cinema, £36', 3600, 400], ['bought 3 for 2 at £10', 1000, 300]] as const) {
      const r = P(t);
      expect(r.intent.type, t).toBe('unknown');
      expect(r.alternatives, t).toEqual([{ type: 'log_spend', amount: price }, { type: 'log_spend', amount: count }]);
    }
  });
  it('a real money mention straight after the doing word still decides on its own (decimal, sign, k, currency word)', () => {
    expect(P('spent 12.50 on lunch, only £20 left').intent).toMatchObject({ type: 'log_spend', amount: 1250 });
    expect(P('spent 5k on a car, £200 left').intent).toMatchObject({ type: 'log_spend', amount: 500_000 });
    expect(P('paid 20 quid for lunch, £5 left').intent).toMatchObject({ type: 'log_spend', amount: 2000 });
    // ...and a bare number that agrees with the signed one is not a conflict
    expect(P('paid 20 for lunch, £20 total').intent).toMatchObject({ type: 'log_spend', amount: 2000 });
  });
  it('the plan\'s own verb is never the spend: with a spend before the plan word, the spend is logged; with none, it is a plan', () => {
    expect(P('bought lunch for £8, will spend £30 tonight').intent).toMatchObject({ type: 'log_spend', amount: 800 });
    expect(P('got a £3 coffee, going to spend £20 on dinner later').intent).toMatchObject({ type: 'log_spend', amount: 300 });
    for (const [t, pence] of [['got a haircut, might buy a £60 jacket', 6000], ['paid for lunch, going to spend £25 on drinks', 2500],
      ['spent the morning shopping, will pay £80 for shoes later', 8000], ['bought tickets, £40 hotel next week', 4000]] as const) {
      expect(P(t), t).toMatchObject({ intent: { type: 'unknown' }, notSpend: { kind: 'plan', amount: pence } });
    }
  });
  it('"tomorrow" in another part of the sentence, or a past doing word that owns the amount, leaves the spend alone', () => {
    expect(P('spent £12 on lunch, meeting tomorrow').intent).toMatchObject({ type: 'log_spend', amount: 1200 });
    expect(P('had a £30 dinner, back tomorrow').intent).toMatchObject({ type: 'log_spend', amount: 3000 });
    expect(P('ok, spent £5 on lunch, see you tomorrow').intent).toMatchObject({ type: 'log_spend', amount: 500 });
    // "maybe" straight after a past doing word is a guess at the price, not a plan
    expect(P('spent maybe £20 on lunch').intent).toMatchObject({ type: 'log_spend', amount: 2000 });
  });
});

describe('rework round 2: a plan word after a past spend is a comment, not a plan', () => {
  it('past spends with "might", "will", "may" and "could" after them are spends', () => {
    for (const t of ['I spent £20 on what might be the worst pizza', 'paid £12 for lunch, will do better tomorrow', 'bought a £30 top I may return', 'spent £8 on lunch, could have been worse']) {
      const r = parseRules(t, { today: '2026-11-09' });
      expect(r.notSpend, t).toBeUndefined();
      expect(r.intent.type, t).toBe('log_spend');
    }
  });
  it('a plan word BEFORE the spend word, or with no past spend, is still a plan', () => {
    for (const t of ["I've got to spend £40 tomorrow", 'might spend £20 on a pizza', "I'll pay £30 tomorrow", 'going to buy a £50 jacket']) {
      expect(parseRules(t, { today: '2026-11-09' }).notSpend?.kind, t).toBe('plan');
    }
  });
});

describe('8.6 confirmation review: a shop or noun beside money IN is no spend signal (never logged as spending, with or without a model)', () => {
  // A "dumb" model that always logs the first figure, sure of itself.
  const firstFigure = () => new FakeLlm({ classify: (t: string) => ({ intent: { type: 'log_spend', amount: parseMoney(t) ?? 100 }, confidence: 0.95, source: 'llm' }) });
  it.each([
    ['£12 uber refund', 'money_in'], ['£30 amazon refund came in', 'money_in'], ['£500 christmas bonus', 'money_in'], ['got a £10 tesco refund', 'money_in'],
    ['dad sent £30 lunch money', 'money_in'], ['sam sent £25 pizza money', 'money_in'], ["there's £80 in my account", 'answer'], ['my current balance £420', 'answer'], ['got £100 student bursary', 'money_in'],
  ])('%s: nothing logged, the %s line', async (text, kind) => {
    for (const llm of [undefined, firstFigure()]) {
      const w = await world('GBP', llm ? { llm } : {});
      const before = w.state.txns.length;
      const out = await w.say(text);
      expect(out, text).toHaveLength(1);
      expect(out[0].text, text).toMatch(REPLY[kind]);
      expect(w.store.require(w.userId).txns, text).toHaveLength(before);
    }
  });
  it.each([['spent my £20 birthday money on a game', 2000], ['taxi £12 back home', 1200], ['paid £15 into the bank for the fees', 1500]])(
    '%s is still the spend it was', async (text, pence) => {
      const w = await world();
      await w.say(text);
      expect(w.store.require(w.userId).txns.filter((t) => t.type === 'cash_manual').map((t) => -t.amount), text).toEqual([pence]);
    });
});
