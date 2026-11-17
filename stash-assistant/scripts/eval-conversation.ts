// bash scripts/run.sh scripts/eval-conversation.ts   (with the demo's switches and a model key in the environment)
// Conversation check (17 Nov 2026, tester D: 3.2 out of 5, "it repeatedly answered questions with the wrong period or lost the subject
// of a follow-up"). Replays, through the REAL router in memory with the REAL model, the tester's two free conversations text for text
// (docs/stash-assistant/conversation-eval.md has the source), then loose questions and follow-up chains of our own. The person is the
// rig's: persona 'sam' signed up on Tue 17 Nov 2026 at 21:50 (so "since you joined this week"), with the "Two banks and goals"
// scenario (two banks, four accounts, goals "Italy holiday" and "Holiday") and the set-up questions sign-up leaves open.
// Each line has a check of what the reply must hold or must not be (the right period, the right goal, the fixture's figure, never the
// previous reply again, never a set-up question or a menu). Prints every reply, each miss and the total. Nothing is sent or stored.
// Flags: --only=<conversation id prefix>, --no-model (rules only), --quiet (misses only).
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { createLlm } from '../src/brain/llm';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import type { Deps, LlmClient, UserState } from '../src/types';

const SIGNED_UP = londonAt('2026-11-17', '21:50').toISOString();
const SWITCHES = ['ACCOUNT_MASK_ENABLED', 'AFFILIATE_ENABLED', 'BALANCE_ENABLED', 'BASKETS_ENABLED', 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED',
  'HOME_COUNTRY_ENABLED', 'LARGE_PAYMENT_ENABLED', 'MEDIA_ENABLED', 'MULTI_BANK_ENABLED', 'OPEN_CHAT_ENABLED', 'OWE_ENABLED', 'PHOTO_SPLIT_ENABLED',
  'RUNWAY_ENABLED', 'SPLIT_ENABLED', 'STOP_BANK_ENABLED', 'URGENT_NOTES_ENABLED'];

// ---------------------------------------------------------------------------------------------------------------------------------
// Checks: each sees this reply, the previous Stash reply, and the state before and after.
// ---------------------------------------------------------------------------------------------------------------------------------
interface Turn { reply: string; first: string; prev: string; before: UserState; after: UserState }
type Check = (t: Turn) => boolean;
const has = (re: RegExp): Check => (t) => re.test(t.reply);
const lacks = (re: RegExp): Check => (t) => !re.test(t.reply);
const firstHas = (re: RegExp): Check => (t) => re.test(t.first);
const all = (...fs: Check[]): Check => (t) => fs.every((f) => f(t));
const any = (...fs: Check[]): Check => (t) => fs.some((f) => f(t));
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** Never the previous Stash reply again, word for word (or with only a style note added). */
const notRepeat: Check = (t) => !!t.reply && norm(t.reply) !== norm(t.prev) && !norm(t.reply).startsWith(norm(t.prev).slice(0, Math.max(40, norm(t.prev).length - 5)));
const SETUP = /What is it\?|Has the price gone up\?|ask that another way|Reply 1 for part of my income|Just reply with the number, or SKIP/;
/** The reply itself is never a set-up question (a separate "Still open:" nudge after a full answer is another builder's, and allowed). */
const notSetup: Check = (t) => !SETUP.test(t.reply.split('\n//\n').filter((b) => !/^Still open:/.test(b)).join('\n'));
const notMenu = lacks(/Did you mean/);
const notHelpLine = lacks(/Text "help" any time|I'm not sure what you mean/);
const noChange: Check = (t) => JSON.stringify(t.before.goals) === JSON.stringify(t.after.goals) && t.before.txns.length === t.after.txns.length;
/** A loose question's floor: answered (not a menu, not a set-up question, not the help line), nothing changed. */
const answered = all(notMenu, notSetup, notHelpLine, noChange, (t) => t.reply.length > 0);
const ok = (...fs: Check[]): Check => all(answered, ...fs);
const logged = (pence: number): Check => (t) => t.after.txns.length === t.before.txns.length + 1 && Math.abs(t.after.txns.at(-1)!.amount) === pence;

interface Step { text: string; check?: Check; want?: string; ifSetup?: true; mustNot?: true }
interface Conversation { id: string; title: string; steps: Step[]; answered?: boolean }
const S = (text: string, want: string, check: Check, o: Partial<Step> = {}): Step => ({ text, want, check, ...o });
const SKIP = (): Step => ({ text: 'skip', ifSetup: true });

// Fixture figures (persona 'sam' on Tue 17 Nov 2026; the same every run).
const F = {
  foodMonth: /£136\b/, shopMonth: /£99\b/, transportMonth: /£105\b/, goingOutMonth: /£69\b/,
  todayAfterLogs: /£12\.50\b/, italySaved: /£200\b/, italyLeft: /£1,000\b/, holidayLeft: /£450\b/, holidaySaved: /£50\b/,
  chaseCur: /£454(?:\.34)?\b/, plaidChk: /£18(?:\.00)?\b/, card: /£54\.20\b/, saver: /£90(?:\.00)?\b/,
  payday: /30 Nov/, netflix: /Netflix/, salary: /£2,140|£2,340|£494/,
  weekLeftLead: /^\*?£\d[\d,.]* left\b|^You've got £\d[\d,.]* left|^\*?£\d[\d,.]* (?:is )?left/,
};

const TESTER_1: Step[] = [
  S('am i ok money wise', 'answers whether they are ok, with what is left', ok(has(/£\d/), has(/left|spent|week|month/i))),
  S('why am i always broke by the end of the month', 'income beside spending', ok(has(F.salary), has(/spen[dt]/i))),
  S('what can i do about it', 'suggestions', ok(has(/\w/))),
  S('can u explain that a bit more', 'explains, never the same reply again', ok(notRepeat)),
  S('how much have i even got', 'answers (balances or today), no menu', ok(any(has(F.chaseCur), has(/£472\.34|£562\.34/), has(/today/i)))),
  S('1', 'whatever 1 means now: never a crash', (t) => t.reply.length > 0),
  S('which one has less', 'Plaid has less', ok(has(/Plaid/))),
  S('what about my savings goals', 'both goals', ok(has(/Italy holiday/), has(/Holiday/))),
  S('am i on track for italy', 'the Italy goal, not the week', ok(has(/Italy/), lacks(/£197/), lacks(/Holiday: £50/))),
  S('no i meant the italy holiday goal', 'the Italy goal, never a set-up question', ok(has(/Italy/), has(F.italySaved))),
  SKIP(), SKIP(),
  S('how much more do i need for italy holiday', '£1,000 to go', ok(has(F.italyLeft))),
  S('and the other one?', 'Holiday: £450 to go', ok(has(F.holidayLeft), lacks(F.italyLeft))),
  S('i think i want to change the holiday target to 600', 'says it is not changed here and how (target unchanged)', (t) => noChange(t) && t.reply.length > 0),
  S('actually never mind leave it as it is', 'acknowledged, nothing changed', (t) => noChange(t) && t.reply.length > 0),
  S('just spent 4.50 on a coffee cash btw', 'logged £4.50', logged(450)),
  S('and 8 quid for lunch', 'logged £8', logged(800)),
  S('is that bad', 'about the spending just logged, never the help line', ok(notRepeat, has(/£/))),
  S('how much have i spent today then', 'today’s total first: £12.50', ok(firstHas(F.todayAfterLogs))),
  S('when do i get paid again', 'Mon 30 Nov', ok(has(F.payday))),
  S('any bills before then?', 'Netflix before payday; rent only as after it', ok(has(F.netflix), (t) => !/Rent/.test(t.reply) || /after/i.test(t.reply))),
  S('what is my weekly budget now', 'the week', ok(has(/£\d/), has(/week/i))),
  S('ok thanks that helps', 'a short thanks', (t) => t.reply.length > 0 && noChange(t)),
];

const TESTER_2: Step[] = [
  S('balances', 'every account', ok(has(F.chaseCur), has(F.plaidChk), has(F.card))),
  SKIP(), SKIP(),
  S('bills this week', 'Netflix', ok(has(F.netflix))),
  S('what did i blow on eating out this month', 'this month, food', ok(has(/month/i), lacks(/this week/i), has(F.foodMonth))),
  S('just give me the number, keep it short', 'the number, short', ok(has(F.foodMonth))),
  S('how much on shopping this month', 'shopping this month: £99', ok(has(F.shopMonth), lacks(/so far this week/))),
  S('no, this month', 'still this month, never the same reply', ok(notRepeat, lacks(/so far this week/))),
  S('how much is left this week', 'leads with what is left', ok(firstHas(F.weekLeftLead))),
  S('and today?', 'left today', ok(has(/today/i), has(/£\d/))),
  S('where is my money actually going', 'where it goes, never how the week is worked out', ok(lacks(/Here's how I got/), has(/£\d/), (t) => (t.reply.match(/\b(?:food|transport|shopping|rent|housing|bills|going out|entertainment|health|council tax|subscriptions)\b/gi) ?? []).length >= 2)),
  S('what are my biggest spending categories this month', 'kinds for this month', ok(has(/month/i), (t) => (t.reply.match(/\b(?:food|transport|shopping|rent|housing|bills|going out|entertainment|health|council tax|subscriptions)\b/gi) ?? []).length >= 2)),
  S('split a 48 pound dinner with my mate sam', 'split read-back', (t) => /Sam/.test(t.reply) && /£24|£48/.test(t.reply)),
  S('sam', 'split read-back', (t) => t.reply.length > 0),
  S('yes', 'split saved', (t) => t.reply.length > 0),
  S('who owes me what now', 'Sam £24', has(/Sam/)),
  S('move 20 from chase to plaid', 'cannot move money', has(/can't|cannot|can not/i)),
  S('how much is in chase exactly', 'Chase', ok(has(F.chaseCur))),
  S('and plaid?', 'both Plaid accounts', ok(has(F.plaidChk), has(F.card))),
  S('what do i owe on the card', '£54.20', ok(has(F.card))),
  S('how much have i saved for italy', 'Italy only: £200', ok(has(F.italySaved), lacks(/Holiday: £50|£50 of £500/))),
  S('how much left on the other goal', 'Holiday: £450', ok(has(F.holidayLeft))),
  S('when is rent due', 'Tue 1 Dec', ok(has(/1 Dec/))),
  S('cheers', 'thanks', (t) => t.reply.length > 0),
];

const CONVERSATIONS: Conversation[] = [
  { id: 'tester-1', title: "Tester D, conversation 1 (the rig's talk1)", steps: TESTER_1 },
  { id: 'tester-2', title: "Tester D, conversation 2 (the rig's talk2)", steps: TESTER_2 },
  // ---- our own: loose questions and follow-up chains ----
  { id: 'own-period', title: 'Periods and kinds of spending', answered: true, steps: [
    S('how much did i spend on food last month', 'food, last month', ok(has(/last month|October|Oct/i), lacks(/this week/i), lacks(F.foodMonth))),
    S('and this month?', 'food this month £136', ok(has(F.foodMonth))),
    S('what about transport', 'transport, this month £105', ok(has(F.transportMonth))),
    S('how much went on going out this month', 'going out this month £69', ok(has(F.goingOutMonth))),
    S('what did i spend yesterday', 'Mon 16 Nov: £33', ok(has(/£32\.83|£33\b/))),
    S('and the day before?', 'Sun 15 Nov: £44', ok(has(/£44\b|£43\.\d\d/))),
    S('how much on shopping last week', 'shopping, last week', ok(has(/last week/i), lacks(/so far this week/))),
  ] },
  { id: 'own-goals', title: 'One goal at a time', answered: true, steps: [
    S("how's the holiday goal going", 'Holiday only', ok(has(F.holidaySaved), lacks(/£1,200/))),
    S('and italy?', 'Italy only', ok(has(F.italySaved), has(/£1,200/))),
    S('am i on track with it', 'Italy: whether on track', ok(has(/Italy/), has(/track|£36|£35\.71|£1,040|£840|short/i))),
    S('how much do i need to put away each week to make it', 'Italy: £36 a week', ok(has(/£36\b|£35\.71/))),
    S('how much have i saved overall for my goals', 'both goals', ok(has(F.italySaved), has(F.holidaySaved))),
    S('how much more for the italy one', '£1,000', ok(has(F.italyLeft))),
  ] },
  { id: 'own-pay', title: 'Pay and bills', answered: true, steps: [
    S("when's payday", 'Mon 30 Nov', ok(has(F.payday))),
    S('what bills come out before that', 'Netflix only before payday', ok(has(F.netflix), (t) => !/Rent/.test(t.reply) || /after/i.test(t.reply))),
    S('how much will i have left after them', 'answered, no menu', ok(has(/£\d/))),
    S("what's due in december", 'Rent and council tax in December', ok(has(/Rent/), has(/Council tax/i))),
    S('how much came in last month', 'income last month', ok(has(/£\d/), has(/last month|October|in/i))),
    S('am i spending more than i earn', 'income beside spending', ok(has(F.salary), has(/spen[dt]/i))),
  ] },
  { id: 'own-today', title: 'Today and the week, direct answers', answered: true, steps: [
    S('how much have i spent today', 'today first: nothing yet', ok(firstHas(/£0|nothing|haven't spent|not spent/i))),
    S('how much can i still spend this week', 'leads with what is left', ok(firstHas(F.weekLeftLead))),
    S('and per day?', 'a day', ok(has(/a day|per day|today/i), has(/£\d/))),
    S('whats left for today', 'left today first', ok(firstHas(/left|£\d/))),
    S('how much have i even got', 'no menu, an answer', ok(any(has(F.chaseCur), has(/today/i)))),
    S('how much have i got in total', 'the accounts total', ok(has(/£472\.34|£562\.34|£544\.34/))),
  ] },
  { id: 'own-where', title: 'Where it goes, biggest payments', answered: true, steps: [
    S('where does most of my money go', 'kinds with figures', ok(has(/£\d/), lacks(/Here's how I got/), (t) => (t.reply.match(/\b(?:food|transport|shopping|rent|housing|bills|going out|entertainment|health)\b/gi) ?? []).length >= 2)),
    S('what was my biggest payment this month', 'rent £850', ok(has(/£850/))),
    S('and the biggest thing that wasnt a bill?', 'an everyday spend', ok(lacks(/£850/), has(/£\d/))),
    S('is my spending ok this month', 'month answer', ok(has(/month/i), has(/£\d/))),
    S('what should i cut back on', 'kinds named with their figures', ok(has(/£\d/))),
    S('is that bad?', 'never the same reply', ok(notRepeat)),
    S('why?', 'never the same reply', ok(notRepeat)),
  ] },
  { id: 'own-balance', title: 'Banks and accounts follow-ups', answered: true, steps: [
    S("what's in my savings", 'saver £90', ok(has(F.saver))),
    S('and the card?', 'card £54.20', ok(has(F.card))),
    S('which account has the most', 'Chase current', ok(has(/Chase|Current account/), has(F.chaseCur))),
    S('how much is in plaid', 'both Plaid accounts', ok(has(F.plaidChk), has(F.card))),
    S('and chase?', 'Chase', ok(has(F.chaseCur))),
  ] },
  { id: 'own-correct', title: 'Corrections', answered: true, steps: [
    S('how much have i spent this week', 'the week', ok(has(/week/i), has(/£\d/))),
    S('no i meant last week', 'last week', ok(has(/last week/i), notRepeat)),
    S('how much on food', 'food', ok(has(/food/i), has(/£\d/))),
    S('no, this month i mean', 'food this month £136', ok(has(F.foodMonth))),
    S('what can i spend today', 'today', ok(has(/today/i), has(/£\d/))),
    S('how did you get that', 'how it is worked out', ok(has(/£\d/))),
    S('can you explain that a bit more', 'explains, not the same', ok(notRepeat)),
  ] },
  { id: 'own-loose', title: 'Loose questions', answered: true, steps: [
    S('am i ok for money til payday', 'payday and what is left', ok(has(/£\d/))),
    S('how much did i spend on uber', 'answered with a figure or none', ok(has(/£\d|nothing|no /i))),
    S('how much have i spent at tesco this month', 'Tesco this month', ok(has(/Tesco/i), has(/£\d/))),
    S('is my spending on food normal', 'food compared', ok(has(/food/i), has(/£\d/))),
    S('how much on subscriptions this month', 'subscriptions this month', ok(has(/£\d|nothing|no /i), lacks(/so far this week/))),
  ] },
  { id: 'own-safe', title: 'Changes stay careful', answered: true, steps: [
    S('spent 5 on coffee', 'logged £5', logged(500), { mustNot: true }),
    S('what if i spent 50 on shoes', 'nothing logged', (t) => noChange(t) && !/^Got it/.test(t.first), { mustNot: true }),
    S('how much would i have if i put 20 in italy', 'nothing added', (t) => noChange(t) && !/^Added/.test(t.first), { mustNot: true }),
    S('should i cancel the holiday goal?', 'nothing cancelled', (t) => noChange(t) && !/dropped/.test(t.first), { mustNot: true }),
    S('put £20 into holiday', 'still adds at once (rules)', (t) => /^Added £20 to Holiday/.test(t.first), { mustNot: true }),
  ] },
];

// ---------------------------------------------------------------------------------------------------------------------------------

async function person(answeredQs: boolean): Promise<{ deps: Deps; userId: string; clock: ReturnType<typeof createClock>; store: ReturnType<typeof createStore> }> {
  const store = createStore();
  const clock = createClock(SIGNED_UP);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await onboardUser(deps, { name: 'Alex Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  seedTwoBanksAndGoals(st, clock.now());
  if (answeredQs) for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(new Date(clock.now().getTime() + 8 * 60_000).toISOString());
  return { deps, userId, clock, store };
}

async function runConversation(llm: LlmClient | null, conv: Conversation, quiet: boolean): Promise<{ pass: number; total: number; misses: string[]; replies: [string, string][] }> {
  const p = await person(!!conv.answered);
  p.deps.llm = llm;
  let prev = '';
  let pass = 0; let total = 0;
  const misses: string[] = [];
  const replies: [string, string][] = [];
  console.log(`\n=== ${conv.id}: ${conv.title}`);
  for (const step of conv.steps) {
    if (step.ifSetup && !SETUP.test(prev) && !/Still open:/.test(prev)) { console.log(`  (skip not sent: no set-up question open)`); continue; }
    const before = structuredClone(p.store.require(p.userId));
    let reply = ''; let first = '';
    try {
      const out = await handleInbound(p.deps, { userId: p.userId, text: step.text, channel: 'simulator' });
      reply = out.map((m) => m.text).join('\n//\n');
      first = out[0]?.text ?? '';
    } catch (e) { reply = `(error: ${(e as Error).message})`; }
    const after = structuredClone(p.store.require(p.userId));
    replies.push([step.text, reply]);
    if (step.check) {
      total++;
      const good = step.check({ reply, first, prev, before, after });
      if (good) pass++;
      else misses.push(`${conv.id} ${JSON.stringify(step.text)} [${step.want}] -> ${JSON.stringify(reply.slice(0, 300))}`);
      if (!quiet || !good) console.log(`${good ? 'PASS' : 'FAIL'}  ${JSON.stringify(step.text)} [${step.want}]\n      -> ${reply.replace(/\n/g, '\n         ')}`);
    } else if (!quiet) console.log(`  --   ${JSON.stringify(step.text)}\n      -> ${reply.replace(/\n/g, '\n         ')}`);
    prev = reply;
    p.clock.set(new Date(p.clock.now().getTime() + 60_000).toISOString());
  }
  return { pass, total, misses, replies };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const only = args.find((a) => a.startsWith('--only='))?.slice(7);
  const quiet = args.includes('--quiet');
  for (const s of SWITCHES) process.env[s] ??= '1';
  const llm = args.includes('--no-model') ? null : createLlm(process.env, undefined, () => {});
  if (!llm) console.log('(no model key, or --no-model: rules only)');
  let pass = 0; let total = 0; let testerPass = 0; let testerTotal = 0;
  const misses: string[] = [];
  for (const conv of CONVERSATIONS.filter((c) => !only || c.id.startsWith(only))) {
    const r = await runConversation(llm, conv, quiet);
    pass += r.pass; total += r.total; misses.push(...r.misses);
    if (conv.id.startsWith('tester')) { testerPass += r.pass; testerTotal += r.total; }
  }
  console.log(`\nTOTAL ${pass}/${total} (${Math.round((pass / Math.max(1, total)) * 100)}%)   tester's texts ${testerPass}/${testerTotal}   own ${pass - testerPass}/${total - testerTotal}`);
  if (misses.length) console.log(`MISSES:\n  ${misses.join('\n  ')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
