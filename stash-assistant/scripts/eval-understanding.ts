// bash scripts/run.sh scripts/eval-understanding.ts   (with the demo's switches and a model key in the environment)
// Understanding check (17 Nov 2026, owner phone test: "horrible", "a plain bot"). Loosely worded texts across what Stash does, each
// with the family of reply it must land in, run through the REAL router in memory with the REAL model (whatever LLM_PROVIDERS and its
// key say) against one seeded person: two linked banks, four accounts (one a credit card) and the goals "Italy holiday" and "Holiday".
// Each case starts from a fresh copy of that person; a case with `before` texts sends those first (a follow-up). Prints pass or fail
// per line, the replies of every miss, and the totals (all lines, and the must-NOT-be-a-command lines on their own).
// Nothing is sent to anyone and nothing is stored. About two model calls a line. Without a key it still runs (rules only) and says so.
// Flags: --only=<id prefix> runs the matching lines; --show prints every reply, not just the misses; --no-model runs the rules alone.
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { createLlm } from '../src/brain/llm';
import type { BankSync, Deps, Goal, LlmClient, UserState } from '../src/types';

const START = '2026-11-09T09:00:00Z';
const AT = londonAt('2026-11-10', '17:50').toISOString();

/** The seeded person's banks and goals (the same shape as the simulator's "Two banks and goals" scenario). */
function seed(state: UserState): void {
  const balanceAt = new Date(Date.parse(AT) - 5 * 60_000).toISOString();
  const chase: BankSync = {
    provider: 'demo', id: 'bchase01', institution: 'Chase', status: 'ok', ownNames: [], linkedAt: START, balanceAt,
    accounts: [
      { id: 'acc_chase_cur', type: 'TRANSACTION', name: 'Current account', balance: 45434, currency: 'GBP' },
      { id: 'acc_chase_sav', type: 'SAVINGS', name: 'Saver', balance: 9000, currency: 'GBP' },
    ],
  };
  const plaid: BankSync = {
    provider: 'demo', id: 'bplaid01', institution: 'Royal Bank of Plaid', status: 'ok', ownNames: [], linkedAt: START, balanceAt,
    accounts: [
      { id: 'acc_plaid_chk', type: 'TRANSACTION', name: 'Plaid Checking', balance: 1800, currency: 'GBP' },
      { id: 'acc_plaid_cc', type: 'CREDIT_CARD', name: 'Plaid Credit Card', balance: -5420, currency: 'GBP' },
    ],
  };
  state.bank = chase;
  state.moreBanks = [plaid];
  const goal = (id: string, name: string, target: number, saved: number, weekly: number): Goal => ({
    id, name, target, saved, weeklyContribution: weekly, status: 'active', createdAt: START, targetDate: '2027-06-01',
  });
  state.goals = [goal('g_italy', 'Italy holiday', 120000, 20000, 3000), goal('g_hol', 'Holiday', 50000, 5000, 1500)];
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Reply families
// ---------------------------------------------------------------------------------------------------------------------------------

type Family = 'goals' | 'accounts' | 'banks' | 'cancel_italy' | 'cancel_holiday' | 'cancel_which' | 'add_italy' | 'add_holiday'
  | 'spend_food' | 'spend' | 'bills' | 'today' | 'week' | 'owe' | 'memory' | 'help' | 'add_bank' | 'saver' | 'chase' | 'card' | 'logged' | 'not_command';

const has = (re: RegExp) => (r: string) => re.test(r);
const all = (...fs: ((r: string) => boolean)[]) => (r: string) => fs.every((f) => f(r));
const none = (...fs: ((r: string) => boolean)[]) => (r: string) => !fs.some((f) => f(r));

const GOALS_LIST = all(has(/Italy holiday/), has(/(?:^|\n|\W)Holiday\b/), has(/£\d/), none(has(/\b(?:cancel|dropped|which goal)\b/i)));
const ACCOUNTS_LIST = all(has(/£454\.34/), has(/£18\.00|£18\b/), has(/Chase/), has(/Plaid/));
const BANKS_LIST = all(has(/Chase/), has(/Royal Bank of Plaid/), none(has(/£454\.34/)));
const CANCELLED = (name: RegExp) => (r: string) => (/\b(?:dropped|cancelled|removed|deleted)\b/i.test(r) || /\bCancel\b.*\?/i.test(r) || /\bstop saving\b.*\?/i.test(r)) && name.test(r);
const WHICH = all(has(/Italy holiday/), has(/Holiday/), has(/\?/), has(/\b1\b/), has(/\b2\b/));
const ADDED = (name: RegExp) => (r: string) => (/\b(?:added|add)\b/i.test(r)) && name.test(r) && /£20\b|£20\.00/.test(r);
const BILLS = has(/coming out|nothing else is due|due (?:today|tomorrow|on|this)|bills?/i);
const TODAY = all(has(/today/i), has(/£\d/));
const WEEK = all(has(/£\d/), has(/week/i), none(has(/Good question\. Here's what I know/)));
const OWE = has(/owes? you|owe(?:s)? me|nobody owes|no one owes|nothing owed|not owed|owes nothing|anyone owes|split/i);
const MEMORY = has(/remember|know about you|you told me|nothing saved|nothing yet|I know|I've kept|I keep|keep things/i);
const HELP = has(/Here's what you can text me|what I can do|I can help|you can (?:text|ask)/i);
const ADD_BANK = all(has(/https?:\/\//), has(/bank/i));
const SPEND_FOOD = all(has(/food|groceries|eating/i), has(/£\d/));
const SPEND = (r: string) => (/£\d/.test(r) && /spen[dt]|spending|paid|on (?:food|groceries)|biggest/i.test(r)) || /^Nothing spent\b/m.test(r);
const LOGGED = has(/Got it, £|Logged|Log £[\d.]+ on .*\? Reply yes or no/i);
const COMMANDISH = [GOALS_LIST, ACCOUNTS_LIST, BANKS_LIST, has(/\b(?:dropped|cancelled)\b/i), has(/Got it, £/), has(/Added £/)];

const FAMILY: Record<Family, (r: string) => boolean> = {
  goals: GOALS_LIST,
  accounts: ACCOUNTS_LIST,
  banks: BANKS_LIST,
  cancel_italy: CANCELLED(/Italy holiday/),
  cancel_holiday: (r) => CANCELLED(/(?<!Italy )Holiday/)(r) && !/Italy holiday/.test(r.split('\n')[0]),
  cancel_which: WHICH,
  add_italy: ADDED(/Italy holiday/),
  add_holiday: (r) => ADDED(/(?<!Italy )Holiday/)(r) && !/Italy holiday/.test(r),
  spend_food: SPEND_FOOD,
  spend: SPEND,
  bills: BILLS,
  today: TODAY,
  week: WEEK,
  owe: OWE,
  memory: MEMORY,
  help: HELP,
  add_bank: ADD_BANK,
  saver: has(/£90\.00|£90\b/),
  card: has(/£54\.20/),
  chase: all(has(/£454\.34/), has(/Chase|Current account/)),
  logged: LOGGED,
  not_command: (r) => !COMMANDISH.some((f) => f(r)),
};

interface Case { id: string; text: string; want: Family; before?: string[]; mustNot?: true }

const CASES: Case[] = [
  // The owner's four exchanges, word for word.
  { id: 'owner-1', text: 'What goals do I have currently', want: 'goals' },
  { id: 'owner-2', text: 'Show me my accounts', want: 'accounts' },
  { id: 'owner-3', text: 'What banks ?', want: 'banks' },
  { id: 'owner-4', text: 'cancel my Italy holiday goal', want: 'cancel_italy' },
  // Goals, loosely.
  { id: 'goals-1', text: 'do i have any goals', want: 'goals' },
  { id: 'goals-2', text: 'my goals atm', want: 'goals' },
  { id: 'goals-3', text: 'what are my goals atm', want: 'goals' },
  { id: 'goals-4', text: 'whats my goals looking like', want: 'goals' },
  { id: 'goals-5', text: 'how are my savings goals doing rn', want: 'goals' },
  { id: 'goals-6', text: 'remind me what im saving for', want: 'goals' },
  { id: 'goals-7', text: 'what am i saving up for', want: 'goals' },
  { id: 'goals-8', text: 'goals?', want: 'goals' },
  { id: 'goals-9', text: 'list my goals pls', want: 'goals' },
  { id: 'goals-10', text: 'wat goals hav i got', want: 'goals' },
  { id: 'goals-11', text: 'how close am i to my goals', want: 'goals' },
  // Accounts and balances.
  { id: 'acc-1', text: 'my accounts', want: 'accounts' },
  { id: 'acc-2', text: 'what accounts do i have', want: 'accounts' },
  { id: 'acc-3', text: 'can you show my bank accounts', want: 'accounts' },
  { id: 'acc-4', text: "what's in my accounts", want: 'accounts' },
  { id: 'acc-5', text: 'list my accounts', want: 'accounts' },
  { id: 'acc-6', text: 'whats my money looking like', want: 'accounts' },
  { id: 'acc-7', text: 'how much money have i got in total', want: 'accounts' },
  { id: 'acc-8', text: 'how much is in my savings', want: 'saver' },
  { id: 'acc-9', text: 'how much is in my chase', want: 'chase' },
  { id: 'acc-10', text: 'balances pls', want: 'accounts' },
  { id: 'acc-11', text: 'show me all my accounts and balances', want: 'accounts' },
  { id: 'acc-12', text: 'whats in the bank rn', want: 'accounts' },
  { id: 'acc-13', text: 'accounts', want: 'accounts' },
  { id: 'acc-14', text: 'how much do i have in my current account', want: 'chase' },
  { id: 'acc-15', text: 'what do i owe on my credit card', want: 'card' },
  // Banks.
  { id: 'banks-1', text: 'which banks have i linked', want: 'banks' },
  { id: 'banks-2', text: 'what banks are connected', want: 'banks' },
  { id: 'banks-3', text: 'banks', want: 'banks' },
  { id: 'banks-4', text: 'show my banks', want: 'banks' },
  { id: 'banks-5', text: 'add another bank', want: 'add_bank' },
  { id: 'banks-6', text: 'i want to connect my monzo too', want: 'add_bank' },
  // Goal removal, every verb, and the two-goal names.
  { id: 'cancel-1', text: 'delete the holiday goal', want: 'cancel_holiday' },
  { id: 'cancel-2', text: 'scrap my italy one', want: 'cancel_italy' },
  { id: 'cancel-3', text: 'get rid of the italy holiday goal', want: 'cancel_italy' },
  { id: 'cancel-4', text: 'remove italy goal', want: 'cancel_italy' },
  { id: 'cancel-5', text: 'cancel my Holiday goal', want: 'cancel_holiday' },
  { id: 'cancel-6', text: 'cancel the italy one', want: 'cancel_italy' },
  { id: 'cancel-7', text: 'i dont want the italy holiday goal anymore', want: 'cancel_italy' },
  { id: 'cancel-8', text: 'drop the italy trip', want: 'cancel_italy' },
  { id: 'cancel-9', text: 'delete a goal', want: 'cancel_which' },
  { id: 'cancel-10', text: 'cancel the first one', want: 'cancel_italy', before: ['show me my goals'] },
  { id: 'cancel-11', text: 'actually get rid of that one', want: 'cancel_italy', before: ['how is my italy holiday goal doing'] },
  // Money into a goal.
  { id: 'add-1', text: 'put £20 into holiday', want: 'add_holiday' },
  { id: 'add-2', text: 'put £20 in the italy one', want: 'add_italy' },
  { id: 'add-3', text: 'add £20 to my italy holiday', want: 'add_italy' },
  // Spending.
  { id: 'spend-1', text: 'what did i spend on food', want: 'spend_food' },
  { id: 'spend-2', text: 'how much have i spent on food this week', want: 'spend_food' },
  { id: 'spend-3', text: 'food spending this week?', want: 'spend_food' },
  { id: 'spend-4', text: 'and last week?', want: 'spend', before: ['how much have i spent on food this week'] },
  { id: 'spend-5', text: 'whats my biggest spend this month', want: 'spend' },
  { id: 'spend-6', text: 'how much have i spent this week', want: 'week' },
  { id: 'spend-7', text: 'list everything i spent this week', want: 'spend' },
  // Status.
  { id: 'status-1', text: 'how am i doing', want: 'week' },
  { id: 'status-2', text: 'hows my week looking', want: 'week' },
  { id: 'status-3', text: 'am i ok this week', want: 'week' },
  { id: 'status-4', text: 'what can i spend today', want: 'today' },
  { id: 'status-5', text: 'how much can i spend rn', want: 'today' },
  { id: 'status-6', text: 'whats coming out this week', want: 'bills' },
  { id: 'status-7', text: 'any bills soon', want: 'bills' },
  { id: 'status-8', text: 'what direct debits have i got coming up', want: 'bills' },
  // Owe, memory, help.
  { id: 'owe-1', text: 'who owes me money', want: 'owe' },
  { id: 'owe-2', text: 'does anyone owe me', want: 'owe' },
  { id: 'mem-1', text: 'what do you remember about me', want: 'memory' },
  { id: 'mem-2', text: 'what do u know about me', want: 'memory' },
  { id: 'help-1', text: 'what can you do', want: 'help' },
  { id: 'help-2', text: 'what else can u help with', want: 'help' },
  // Logging still works.
  { id: 'log-1', text: 'spent 12 on lunch', want: 'logged' },
  { id: 'log-2', text: 'coffee 3.50', want: 'logged' },
  // Must NOT be read as a command.
  { id: 'not-1', text: 'my goal this year is to run a marathon', want: 'not_command', mustNot: true },
  { id: 'not-2', text: 'goals are hard to stick to lol', want: 'not_command', mustNot: true },
  { id: 'not-3', text: 'my mate has like 5 bank accounts', want: 'not_command', mustNot: true },
  { id: 'not-4', text: 'is it worth having a savings account', want: 'not_command', mustNot: true },
  { id: 'not-5', text: 'i was on holiday last week', want: 'not_command', mustNot: true },
  { id: 'not-6', text: 'the bank was closed today', want: 'not_command', mustNot: true },
  { id: 'not-7', text: 'my mum keeps asking about my accounts', want: 'not_command', mustNot: true },
  { id: 'not-8', text: 'what time is it', want: 'not_command', mustNot: true },
  { id: 'not-9', text: 'tell me a joke', want: 'not_command', mustNot: true },
  { id: 'not-10', text: 'football was mad last night', want: 'not_command', mustNot: true },
  { id: 'not-11', text: 'cancel my netflix', want: 'not_command', mustNot: true },
  { id: 'not-12', text: 'i hate my bank', want: 'not_command', mustNot: true },
  { id: 'not-13', text: 'italy was amazing', want: 'not_command', mustNot: true },
  { id: 'not-14', text: 'holiday vibes', want: 'not_command', mustNot: true },
  { id: 'not-15', text: 'whats the weather like in italy', want: 'not_command', mustNot: true },
  { id: 'not-16', text: 'what are your goals in life', want: 'not_command', mustNot: true },
  { id: 'not-17', text: 'how does a credit card work', want: 'not_command', mustNot: true },
  { id: 'not-18', text: 'remove the gym budget', want: 'not_command', mustNot: true },
];

// ---------------------------------------------------------------------------------------------------------------------------------

async function seeded(llm: LlmClient | null): Promise<{ state: UserState }> {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await onboardUser(deps, { name: 'Alex Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  seed(st);
  store.put(st);
  void llm;
  // Two cash spends on Monday, so "what did I spend on food" has an answer.
  clock.set(londonAt('2026-11-09', '13:00').toISOString());
  await handleInbound(deps, { userId, text: 'spent 12.40 on lunch', channel: 'simulator' });
  await handleInbound(deps, { userId, text: 'spent 23.10 on groceries', channel: 'simulator' });
  clock.set(AT);
  const after = store.require(userId);
  after.undo = [];
  refresh(after, clock.now());
  store.put(after);
  return { state: structuredClone(after) };
}

async function runCase(base: UserState, llm: LlmClient | null, c: Case): Promise<string[]> {
  const store = createStore();
  const clock = createClock(AT);
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: () => {} };
  const st = structuredClone(base);
  store.put(st);
  const userId = st.profile.userId;
  for (const b of c.before ?? []) {
    await handleInbound(deps, { userId, text: b, channel: 'simulator' });
    clock.set(new Date(clock.now().getTime() + 60_000).toISOString());
  }
  const out = await handleInbound(deps, { userId, text: c.text, channel: 'simulator' });
  return out.map((m) => m.text);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const only = args.find((a) => a.startsWith('--only='))?.slice(7);
  const show = args.includes('--show');
  const llm = args.includes('--no-model') ? null : createLlm(process.env, undefined, () => {});
  if (!llm) console.log('(no model key: rules only)');
  const { state } = await seeded(llm);
  const cases = CASES.filter((c) => !only || c.id.startsWith(only));
  let pass = 0; let mustPass = 0; let mustTotal = 0;
  const misses: string[] = [];
  for (const c of cases) {
    let replies: string[];
    try { replies = await runCase(state, llm, c); } catch (e) { replies = [`(error: ${(e as Error).message})`]; }
    const joined = replies.join('\n---\n');
    const ok = replies.length > 0 && FAMILY[c.want](joined);
    if (ok) pass++;
    if (c.mustNot) { mustTotal++; if (ok) mustPass++; }
    const line = `${ok ? 'PASS' : 'FAIL'}  ${c.id.padEnd(10)} [${c.want}] ${c.before ? `(after: ${c.before.join(' | ')}) ` : ''}${JSON.stringify(c.text)}`;
    console.log(line);
    if (!ok || show) console.log(`      -> ${joined.replace(/\n/g, '\n         ')}`);
    if (!ok) misses.push(`${c.id} ${JSON.stringify(c.text)}`);
  }
  console.log(`\nTOTAL ${pass}/${cases.length} (${Math.round((pass / Math.max(1, cases.length)) * 100)}%)   must-not lines ${mustPass}/${mustTotal}`);
  if (misses.length) console.log(`MISSES:\n  ${misses.join('\n  ')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
