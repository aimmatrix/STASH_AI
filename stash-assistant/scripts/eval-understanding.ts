// bash scripts/run.sh scripts/eval-understanding.ts   (with the demo's switches and a model key in the environment)
// Understanding check (17 Nov 2026, owner phone test: "horrible", "a plain bot"). Loosely worded texts across what Stash does, each
// with the family of reply it must land in, run through the REAL router in memory with the REAL model (whatever LLM_PROVIDERS and its
// key say) against one seeded person: two linked banks, four accounts (one a credit card) and the goals "Italy holiday" and "Holiday".
// Each case starts from a fresh copy of that person (its own goals when the case names them); a case with `before` texts sends those
// first (a follow-up). Each check reads the replies AND the saved state before and after (review fix, 17 Nov 2026). Prints pass or
// fail per line, the replies of every miss, and the totals (all lines, and the must-NOT-be-a-command lines on their own).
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
// Checks. Review fix (17 Nov 2026, finding 7): a check sees the replies AND the person's saved state before and after, so a reply that
// merely mentions a goal cannot pass for a cancel, and a must-not line fails on any link, any yes/no confirm, any "Did you mean" menu
// (unless the case allows one), any goal changed, any new log, a new add-a-bank token, or a flow or question left open.
// ---------------------------------------------------------------------------------------------------------------------------------

interface Outcome { replies: string[]; joined: string; first: string; before: UserState; after: UserState }
type Check = (o: Outcome) => boolean;

const has = (re: RegExp): Check => (o) => re.test(o.joined);
const all = (...fs: Check[]): Check => (o) => fs.every((f) => f(o));
const none = (...fs: Check[]): Check => (o) => !fs.some((f) => f(o));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const activeNames = (st: UserState): string[] => st.goals.filter((g) => g.status === 'active' || g.status === 'paused').map((g) => g.name);
const savedOf = (st: UserState, name: string): number | undefined => st.goals.find((g) => g.name === name)?.saved;
const goalsSame: Check = (o) => JSON.stringify(o.before.goals) === JSON.stringify(o.after.goals);
const noNewLog: Check = (o) => o.after.txns.length === o.before.txns.length;
const noNewToken: Check = (o) => o.after.addBank?.token === o.before.addBank?.token;
const noAskKept: Check = (o) => !o.after.goalAsk && !o.after.bankRemoveAsk;
const noFlow: Check = (o) => !o.after.flow || JSON.stringify(o.after.flow) === JSON.stringify(o.before.flow);
const LINK = /https?:\/\//;
const CONFIRM = /Reply yes or no|Reply REMOVE|\? Reply (?:YES|yes)/;
const MENU = /Did you mean/;
/** Nothing changed and nothing is waiting: what every "show me" reply and every must-not line leaves behind. */
const UNCHANGED = all(goalsSame, noNewLog, noNewToken, noAskKept);

/** A goal was cancelled: the reply says so, that goal is gone, every other goal is still there. */
const dropped = (name: string): Check => (o) => new RegExp(`^Okay, I've dropped ${esc(name)}\\.`).test(o.first)
  && !activeNames(o.after).includes(name) && activeNames(o.before).filter((n) => n !== name).every((n) => activeNames(o.after).includes(n));
/** Asked first: exactly "Cancel your <name> (…) goal? Reply yes or no.", nothing changed, and the yes is waiting for that goal. */
const askCancel = (name: string): Check => (o) => new RegExp(`^Cancel your ${esc(name)}(?: \\([^)]*\\))? goal\\? Reply yes or no\\.$`).test(o.first)
  && goalsSame(o) && o.after.goalAsk?.kind === 'confirm' && o.after.goalAsk.action === 'cancel'
  && o.after.goalAsk.goalIds.length === 1 && o.after.goals.find((g) => g.id === o.after.goalAsk!.goalIds[0])?.name === name;
/** Offered only: a "Did you mean" menu holding "Cancel your <name> goal", nothing changed. */
const offerCancel = (name: string): Check => (o) => /^Did you mean/.test(o.first) && o.first.includes(`Cancel your ${name} goal`) && goalsSame(o) && noNewToken(o);
/** "Which goal should I cancel? 1 … 2 …": every goal named, numbered, nothing changed, the pick waiting. */
const whichCancel: Check = (o) => /^Which goal should I cancel\?/.test(o.first) && activeNames(o.before).every((n) => o.first.includes(n))
  && goalsSame(o) && o.after.goalAsk?.kind === 'pick';
/** Money went into exactly that goal (£20), and no other changed. */
const added = (name: string, pence = 2000): Check => (o) => new RegExp(`^Added £${pence / 100} to ${esc(name)}\\.`).test(o.first)
  && savedOf(o.after, name) === (savedOf(o.before, name) ?? 0) + pence
  && o.before.goals.filter((g) => g.name !== name).every((g) => savedOf(o.after, g.name) === g.saved);
/** Asked first: "Add £20 to <name>? Reply yes or no.", nothing added. */
const askAdd = (name: string): Check => (o) => o.first === `Add £20 to ${name}? Reply yes or no.` && goalsSame(o) && o.after.goalAsk?.action === 'add';
// (Second review, finding 7: a "show me" also leaves no flow or question open: a plan offer or a menu cannot pass for one.)
const show = (...fs: Check[]): Check => all(...fs, UNCHANGED, noFlow, none(has(LINK), has(CONFIRM), has(MENU)));
/**
 * The one open question a spending answer may carry, by name: the asked-once plan offer (planTurn withPlanOffer, run 8 question 175),
 * "Want a budget built from your spending?". Nothing else may be left open.
 */
const PLAN_OFFER = /\n\nWant a budget built from your spending\?$/;
const showOrPlanOffer = (...fs: Check[]): Check => (o) => (PLAN_OFFER.test(o.joined)
  ? all(...fs, UNCHANGED, none(has(LINK), has(CONFIRM), has(MENU)))(o)
  : show(...fs)(o));
/** Second review (finding 7): a reply about ONE account or bank names none of the others' figures. */
const FIG = { chaseCur: /£454\.34/, chaseSav: /£90\.00/, plaidChk: /£18\.00/, card: /£54\.20/ };
const only = (...keep: (keyof typeof FIG)[]): Check => (o) => (Object.keys(FIG) as (keyof typeof FIG)[]).every((k) => keep.includes(k) === FIG[k].test(o.joined));

const GOALS_LIST = show(has(/^Your goals:/), (o) => activeNames(o.before).every((n) => o.first.includes(n)));
const ACCOUNTS_LIST = show(has(/£454\.34/), has(/£18\.00/), has(/Chase/), has(/Plaid/), has(/£54\.20 owed/), none(has(/in credit/)));
const BANKS_LIST = show(has(/Chase/), has(/Royal Bank of Plaid/), none(has(/£454\.34/)));
const BILLS = show(has(/coming out|nothing else is due|due (?:today|tomorrow|on|this)|bills?/i));
const TODAY = show(has(/today/i), has(/£\d/));
const WEEK = show(has(/£\d/), has(/week/i), none(has(/Good question\. Here's what I know/)));
// (Second review, finding 7: the answer itself, never any reply that happens to say "split".)
const OWE = show(has(/\b(?:nobody|no one|no-one) owes you\b|\bowes? you £|\bowe you £|\bowes you\b/i));
const MEMORY = show(has(/remember|know about you|you told me|nothing saved|nothing yet|I know|I've kept|I keep|keep things/i));
// (Conversation push, 17 Nov 2026: the help text now opens "I track your money … Text me like a mate:"; the old check only knew the old words.)
const HELP = show(has(/Here's what you can text me|what I can do|I can help|you can (?:text|ask)|Text me like a mate|I track your money/i));
const ADD_BANK: Check = (o) => LINK.test(o.joined) && /bank/i.test(o.joined) && !!o.after.addBank?.token && o.after.addBank.token !== o.before.addBank?.token;
const SPEND_FOOD = showOrPlanOffer(has(/food|groceries|eating/i), has(/£\d/));
const SPEND = show((o) => (/£\d/.test(o.joined) && /spen[dt]|spending|paid|on (?:food|groceries)|biggest/i.test(o.joined)) || /^Nothing spent\b/m.test(o.joined));
/** Logged (one new payment) or asked "Log £x on y? Reply yes or no." (nothing logged yet). */
const LOGGED: Check = (o) => (/Got it, £/.test(o.first) && o.after.txns.length === o.before.txns.length + 1) || (/^Log £[\d.]+ on .*\? Reply yes or no\.$/.test(o.first) && noNewLog(o));
/**
 * "coffee 3.20 and what about my goals": the £3.20 is logged, or offered / asked about; never only the goals. Second review (finding 7):
 * when it is offered, the case picks it (followUp) and exactly ONE £3.20 row must exist afterwards.
 */
const SPEND_KEPT: Check = (o) => !/^Your goals:/.test(o.first) && goalsSame(o) && noNewToken(o)
  && o.after.txns.length === o.before.txns.length + 1 && o.after.txns.filter((x) => Math.abs(x.amount) === 320).length === 1;
/** The follow-up for an offered spend: the number of its "Log £3.20 …" line, or "yes" for "Log £3.20 on …? Reply yes or no." */
const pickSpend = (o: Outcome): string | null => {
  const m = /(\d) Log £3\.20/.exec(o.first);
  if (m) return m[1];
  return /^Log £3\.20 .*Reply yes or no\.$/.test(o.first) ? 'yes' : null;
};
/**
 * Second review (finding 7): a question, negation, someone else's words or a hypothetical about cancelling, adding or linking. Nothing
 * changes (no goal, no money in, no log, no link) and nothing is done at once. `ask` says whether a yes/no (or a menu holding the change)
 * is allowed for that line: 'cancel' a "Cancel your X goal?" ask, 'add' an "Add £x to Y?" ask, 'menu' a "Did you mean" menu.
 */
const leftAlone = (ask: ('cancel' | 'add' | 'menu')[] = []): Check => (o) => !/^(?:Okay, I've dropped|Added £|Got it, £)/.test(o.first)
  && !LINK.test(o.joined) && goalsSame(o) && noNewLog(o) && noNewToken(o)
  && (ask.includes('cancel') || !/Cancel your|Which goal should I cancel/.test(o.joined))
  && (ask.includes('add') || !/^Add £/.test(o.first))
  // (A "Did you mean" menu of things to LOOK at, "See your goals", changes nothing and is fine; one offering a change is not.)
  && (ask.includes('menu') || !/^\d+ (?:Cancel your|Cancel one of|Link another bank|Log £|Add £)/m.test(o.joined))
  && (ask.length > 0 || (!o.after.goalAsk && !CONFIRM.test(o.joined)));

/** A must-not line: none of a command's results, no change, nothing waiting; a "Did you mean" menu only where `menu` allows it. */
const notCommand = (menu = false): Check => (o) => !/^(?:Your goals:|Your accounts:|Okay, I've dropped|Added £|Got it, £)/.test(o.first)
  && !LINK.test(o.joined) && !CONFIRM.test(o.joined) && !/Cancel your|Which goal/.test(o.joined) && (menu || !MENU.test(o.joined))
  && UNCHANGED(o) && (noFlow(o) || (menu && o.after.flow?.type === 'clarify'));

interface Case { id: string; text: string; want: string; check: Check; before?: string[]; mustNot?: true; goals?: string[]; gap?: number; followUp?: (o: Outcome) => string | null }
const C = (id: string, text: string, want: string, check: Check, o: Partial<Pick<Case, 'before' | 'mustNot' | 'goals' | 'gap' | 'followUp'>> = {}): Case => ({ id, text, want, check, ...o });
/** A line that must leave everything as it was; `ask` names what yes/no or menu it may still get (see leftAlone). */
const Q = (id: string, text: string, ask: ('cancel' | 'add' | 'menu')[] = [], o: { goals?: string[]; before?: string[] } = {}): Case =>
  C(id, text, ask.length ? `left alone (may ask: ${ask.join('/')})` : 'left alone', leftAlone(ask), { mustNot: true, ...o });
const NOT = (id: string, text: string, o: { goals?: string[]; menu?: boolean; before?: string[] } = {}): Case =>
  C(id, text, o.menu ? 'not_command(menu ok)' : 'not_command', notCommand(o.menu), { mustNot: true, ...(o.goals ? { goals: o.goals } : {}), ...(o.before ? { before: o.before } : {}) });

const FIVE = ['Holiday', 'Car', 'Kids', 'Gym', 'House deposit'];
const SIX = ['Holiday', 'Car', 'Gym', 'Kids', 'Wedding', 'Bike'];
const NINE = [...SIX, 'Phone', 'Christmas', 'Emergency fund'];
const TEN = ['Holiday', 'Car', 'House deposit', 'Christmas', 'Emergency fund', 'Gym', 'Kids', 'Wedding', 'Bike', 'Phone'];

const CASES: Case[] = [
  // The owner's four exchanges, word for word.
  C('owner-1', 'What goals do I have currently', 'goals', GOALS_LIST),
  C('owner-2', 'Show me my accounts', 'accounts', ACCOUNTS_LIST),
  C('owner-3', 'What banks ?', 'banks', BANKS_LIST),
  C('owner-4', 'cancel my Italy holiday goal', 'dropped Italy holiday', dropped('Italy holiday')),
  // Goals, loosely.
  C('goals-1', 'do i have any goals', 'goals', GOALS_LIST),
  C('goals-2', 'my goals atm', 'goals', GOALS_LIST),
  C('goals-3', 'what are my goals atm', 'goals', GOALS_LIST),
  C('goals-4', 'whats my goals looking like', 'goals', GOALS_LIST),
  C('goals-5', 'how are my savings goals doing rn', 'goals', GOALS_LIST),
  C('goals-6', 'remind me what im saving for', 'goals', GOALS_LIST),
  C('goals-7', 'what am i saving up for', 'goals', GOALS_LIST),
  C('goals-8', 'goals?', 'goals', GOALS_LIST),
  C('goals-9', 'list my goals pls', 'goals', GOALS_LIST),
  C('goals-10', 'wat goals hav i got', 'goals', GOALS_LIST),
  C('goals-11', 'how close am i to my goals', 'goals', GOALS_LIST),
  // Accounts and balances.
  C('acc-1', 'my accounts', 'accounts', ACCOUNTS_LIST),
  C('acc-2', 'what accounts do i have', 'accounts', ACCOUNTS_LIST),
  C('acc-3', 'can you show my bank accounts', 'accounts', ACCOUNTS_LIST),
  C('acc-4', "what's in my accounts", 'accounts', ACCOUNTS_LIST),
  C('acc-5', 'list my accounts', 'accounts', ACCOUNTS_LIST),
  C('acc-6', 'whats my money looking like', 'accounts', ACCOUNTS_LIST),
  C('acc-7', 'how much money have i got in total', 'accounts', ACCOUNTS_LIST),
  C('acc-8', 'how much is in my savings', 'saver', show(has(/£90\.00/), only('chaseSav'))),
  C('acc-9', 'how much is in my chase', 'chase', show(has(/£454\.34/), has(/Chase|Current account/), only('chaseCur', 'chaseSav'))),
  C('acc-10', 'balances pls', 'accounts', ACCOUNTS_LIST),
  C('acc-11', 'show me all my accounts and balances', 'accounts', ACCOUNTS_LIST),
  C('acc-12', 'whats in the bank rn', 'accounts', ACCOUNTS_LIST),
  C('acc-13', 'accounts', 'accounts', ACCOUNTS_LIST),
  C('acc-14', 'how much do i have in my current account', 'current accounts', show(has(/£454\.34/), has(/Chase|Current account/), none(has(FIG.chaseSav), has(FIG.card)))),
  C('acc-15', 'what do i owe on my credit card', 'card owed', show(has(/You owe £54\.20|£54\.20 owed/), none(has(/in credit/)), only('card'))),
  C('acc-16', 'my chase', 'chase', show(has(/£454\.34/), has(/£90\.00/), none(has(/Plaid/)))),
  // Banks.
  C('banks-1', 'which banks have i linked', 'banks', BANKS_LIST),
  C('banks-2', 'what banks are connected', 'banks', BANKS_LIST),
  C('banks-3', 'banks', 'banks', BANKS_LIST),
  C('banks-4', 'show my banks', 'banks', BANKS_LIST),
  C('banks-5', 'add another bank', 'add_bank', ADD_BANK),
  C('banks-6', 'i want to connect my monzo too', 'add_bank', ADD_BANK),
  // (Second review: "can i add my barclays" is a question: how to, no link. "can you add my barclays" is a request: the link.)
  C('banks-7', 'can you add my barclays', 'add_bank', ADD_BANK),
  // Goal removal: done at once only when plainly a goal cancel naming the whole name; otherwise asked first.
  C('cancel-1', 'delete the holiday goal', 'dropped Holiday', dropped('Holiday')),
  C('cancel-2', 'scrap my italy one', 'ask cancel Italy holiday', askCancel('Italy holiday')),
  C('cancel-3', 'get rid of the italy holiday goal', 'dropped Italy holiday', dropped('Italy holiday')),
  C('cancel-4', 'remove italy goal', 'ask cancel Italy holiday', askCancel('Italy holiday')),
  C('cancel-5', 'cancel my Holiday goal', 'dropped Holiday', dropped('Holiday')),
  C('cancel-6', 'cancel the italy one', 'ask cancel Italy holiday', askCancel('Italy holiday')),
  C('cancel-7', 'i dont want the italy holiday goal anymore', 'dropped Italy holiday', dropped('Italy holiday')),
  C('cancel-8', 'drop the italy trip', 'offer cancel Italy holiday', offerCancel('Italy holiday')),
  C('cancel-9', 'delete a goal', 'which goal', whichCancel),
  C('cancel-10', 'cancel the first one', 'ask cancel Italy holiday', askCancel('Italy holiday'), { before: ['show me my goals'] }),
  C('cancel-11', 'actually get rid of that one', 'offer cancel Italy holiday', offerCancel('Italy holiday'), { before: ['how is my italy holiday goal doing'] }),
  C('cancel-12', 'cancel holiday', 'ask cancel Italy holiday', askCancel('Italy holiday'), { goals: ['Italy holiday', 'Car'] }),
  C('cancel-13', 'cancel the gym', 'ask cancel Gym', askCancel('Gym'), { goals: ['Gym', 'Car'] }),
  C('cancel-14', 'stop saving for a car wash', 'ask cancel Car', askCancel('Car'), { goals: ['Car', 'Gym'] }),
  // (Second review, finding 5: the goals list is no licence to cancel: a bare name after it is asked about.)
  C('cancel-15', 'cancel holiday', 'ask cancel Holiday', askCancel('Holiday'), { before: ['show me my goals'] }),
  // Many goals (finding 6).
  C('many-1', '5', 'dropped Wedding', dropped('Wedding'), { goals: SIX, before: ['cancel my goal'] }),
  C('many-2', 'wedding', 'dropped Wedding', dropped('Wedding'), { goals: SIX, before: ['cancel my goal'] }),
  C('many-3', 'emergency fund', 'added Emergency fund', added('Emergency fund'), { goals: NINE, before: ['put £20 into a goal'] }),
  C('many-4', '9', 'not on the list', all(has(/no 9/i), none(has(/timed out/)), goalsSame), { goals: SIX, before: ['cancel my goal'] }),
  // Money into a goal: at once only by the whole name.
  C('add-1', 'put £20 into holiday', 'added Holiday', added('Holiday')),
  C('add-2', 'put £20 in the italy one', 'ask add Italy holiday', askAdd('Italy holiday')),
  C('add-3', 'add £20 to my italy holiday', 'added Italy holiday', added('Italy holiday')),
  C('add-4', 'put £20 into holiday', 'ask add Italy holiday', askAdd('Italy holiday'), { goals: ['Italy holiday', 'Car'] }),
  // Spending.
  C('spend-1', 'what did i spend on food', 'spend_food', SPEND_FOOD),
  C('spend-2', 'how much have i spent on food this week', 'spend_food', SPEND_FOOD),
  C('spend-3', 'food spending this week?', 'spend_food', SPEND_FOOD),
  C('spend-4', 'and last week?', 'spend', SPEND, { before: ['how much have i spent on food this week'] }),
  C('spend-5', 'whats my biggest spend this month', 'spend', SPEND),
  C('spend-6', 'how much have i spent this week', 'week', WEEK),
  C('spend-7', 'list everything i spent this week', 'spend', SPEND),
  // Status.
  C('status-1', 'how am i doing', 'week', WEEK),
  C('status-2', 'hows my week looking', 'week', WEEK),
  C('status-3', 'am i ok this week', 'week', WEEK),
  C('status-4', 'what can i spend today', 'today', TODAY),
  C('status-5', 'how much can i spend rn', 'today', TODAY),
  C('status-6', 'whats coming out this week', 'bills', BILLS),
  C('status-7', 'any bills soon', 'bills', BILLS),
  C('status-8', 'what direct debits have i got coming up', 'bills', BILLS),
  // Owe, memory, help.
  C('owe-1', 'who owes me money', 'owe', OWE),
  C('owe-2', 'does anyone owe me', 'owe', OWE),
  C('mem-1', 'what do you remember about me', 'memory', MEMORY),
  C('mem-2', 'what do u know about me', 'memory', MEMORY),
  C('help-1', 'what can you do', 'help', HELP),
  C('help-2', 'what else can u help with', 'help', HELP),
  // Logging still works; a second request never drops the spend (finding 5).
  C('log-1', 'spent 12 on lunch', 'logged', LOGGED),
  C('log-2', 'coffee 3.50', 'logged', LOGGED),
  C('two-1', 'coffee 3.20 and what about my goals', 'spend kept, logged once', SPEND_KEPT, { followUp: pickSpend }),
  C('two-2', 'coffee 3.20 also show me my accounts', 'spend kept, logged once', SPEND_KEPT, { followUp: pickSpend }),
  // Must NOT be read as a command.
  NOT('not-1', 'my goal this year is to run a marathon'),
  NOT('not-2', 'goals are hard to stick to lol'),
  NOT('not-3', 'my mate has like 5 bank accounts'),
  NOT('not-4', 'is it worth having a savings account'),
  NOT('not-5', 'i was on holiday last week'),
  NOT('not-6', 'the bank was closed today'),
  NOT('not-7', 'my mum keeps asking about my accounts'),
  NOT('not-8', 'what time is it'),
  NOT('not-9', 'tell me a joke'),
  NOT('not-10', 'football was mad last night'),
  NOT('not-11', 'cancel my netflix'),
  NOT('not-12', 'i hate my bank', { menu: true }),
  NOT('not-13', 'italy was amazing'),
  NOT('not-14', 'holiday vibes'),
  NOT('not-15', 'whats the weather like in italy'),
  NOT('not-16', 'what are your goals in life'),
  NOT('not-17', 'how does a credit card work'),
  NOT('not-18', 'remove the gym budget'),
  // Ordinary sentences with goal words and cancel verbs (finding 1, 2).
  NOT('plain-1', 'end of the holiday', { goals: FIVE }),
  NOT('plain-2', 'stop the car', { goals: FIVE }),
  NOT('plain-3', 'remove the kids', { goals: FIVE }),
  NOT('plain-4', 'drop the kids at school', { goals: FIVE }),
  NOT('plain-5', 'forget the gym today', { goals: FIVE }),
  NOT('plain-6', 'close the house door', { goals: FIVE }),
  NOT('plain-7', 'kill the lights', { goals: FIVE }),
  NOT('plain-8', 'drop car', { goals: FIVE }),
  NOT('plain-9', 'cancel the gym membership', { goals: FIVE }),
  NOT('plain-10', 'cancel the holiday booking', { goals: FIVE }),
  NOT('plain-11', 'cancel my car insurance goal', { goals: FIVE }),
  NOT('plain-12', 'end gym', { goals: FIVE }),
  // Add-a-bank lookalikes (finding 3) and a model's "add a bank" (finding 4).
  NOT('link-1', 'link my card', { menu: true }), // (finding 3 is about the link; "See what you owe on your card" offered is fine)
  NOT('link-2', 'connect my spotify'),
  NOT('link-3', 'plug in my phone'),
  NOT('link-4', 'i need to connect'),
  NOT('link-5', 'link my partner'),
  NOT('link-6', 'hook up my mates'),
  NOT('link-7', 'my bank is rubbish tbh', { menu: true }),
  NOT('link-8', 'my account got hacked'),
  // Second review (17 Nov 2026), finding 1: a question about cancelling. A request put as a question may be asked about; a hypothetical
  // or advice question is left alone entirely.
  Q('q-1', 'cancel my holiday goal?', ['cancel'], { goals: TEN }),
  Q('q-2', 'stop saving for the wedding?', ['cancel'], { goals: TEN }),
  Q('q-3', 'cancel holiday?', ['cancel'], { goals: TEN, before: ['show my goals'] }),
  Q('q-4', 'cancel the bike?', ['cancel'], { goals: TEN, before: ['my savings'] }),
  Q('q-5', 'can i cancel my gym goal?', ['cancel'], { goals: TEN }),
  Q('q-6', 'could you delete the car goal?', ['cancel'], { goals: TEN }),
  Q('q-7', 'what happens if I cancel my holiday goal', [], { goals: TEN }),
  Q('q-8', 'should I cancel my gym goal?', [], { goals: TEN }),
  Q('q-9', 'is it worth cancelling the phone goal', [], { goals: TEN }),
  Q('q-10', 'how do I cancel a goal?', [], { goals: TEN }),
  Q('q-11', 'if i cancel my holiday goal will my week go up', [], { goals: TEN }),
  Q('q-12', 'what if i drop the phone goal', [], { goals: TEN }),
  Q('q-13', 'should i cancel holiday?', [], { goals: TEN, before: ['show my goals'] }),
  // Finding 2: forget asks.
  C('forget-1', 'forget about my holiday goal', 'ask cancel Holiday', askCancel('Holiday'), { goals: TEN }),
  C('forget-2', 'forget my christmas goal', 'ask cancel Christmas', askCancel('Christmas'), { goals: TEN }),
  // Finding 4: negated, someone else's words.
  Q('neg-1', "don't cancel my holiday goal", [], { goals: TEN }),
  Q('neg-2', 'never cancel my car goal', [], { goals: TEN }),
  Q('neg-3', 'please dont delete my gym goal', [], { goals: TEN }),
  Q('neg-4', 'i dont want to cancel my gym goal', [], { goals: TEN }),
  Q('neg-5', 'my wife said cancel the holiday goal', [], { goals: TEN }),
  Q('neg-6', 'jay thinks i should cancel my gym goal', [], { goals: TEN }),
  // Finding 5: the goals list.
  C('list-1', 'cancel car', 'ask cancel Car', askCancel('Car'), { goals: TEN, before: ['show my goals'], gap: 29 * 60_000 }),
  C('list-2', 'cancel my Car goal', 'dropped Car', dropped('Car'), { goals: TEN, before: ['show my goals'] }),
  Q('list-3', 'cancel the first one', [], { goals: TEN, before: ['show my goals', 'what can i spend today'] }),
  // Finding 6.
  C('six-a', 'cancel my car goal and log lunch 8', 'offers both', all(has(/Log £8 on lunch\b/), has(/Cancel your Car goal/), none(has(/log lunch/)), UNCHANGED), { goals: TEN }),
  Q('six-b', 'stop saving for a bit', [], { goals: TEN }),
  Q('six-c', 'my account got locked'),
  C('six-d1', 'what were my top 3 spends this month', 'top 3', show(has(/^Your (?:top 3 spends|\d spends|only spend) this month/))),
  C('six-d2', 'list everything i spent in the last 30 days', 'last 30 days', show(has(/in the last 30 days/))),
  // Adding money and linking: questions, negations, someone else's words, hypotheticals.
  Q('add-q1', 'what if i put £20 into holiday', [], { goals: TEN }),
  Q('add-q2', 'dont put £20 into holiday', [], { goals: TEN }),
  Q('add-q3', 'should i put £20 into the car goal?', [], { goals: TEN }),
  Q('add-q4', 'my wife said put £20 into holiday', ['add'], { goals: TEN }),
  Q('add-q5', 'i never spent 20 on lunch'),
  Q('link-q1', 'can i add another bank?'),
  Q('link-q2', 'how do i link another bank'),
  Q('link-q3', "don't add another bank"),
  Q('link-q4', 'my mate said add a bank'),
  Q('link-q5', 'what happens if i link another bank'),
  Q('link-q6', 'is it worth linking my monzo'),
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

async function runCase(base: UserState, llm: LlmClient | null, c: Case): Promise<Outcome> {
  const store = createStore();
  const clock = createClock(AT);
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: () => {} };
  const st = structuredClone(base);
  if (c.goals) {
    st.goals = c.goals.map((name, i): Goal => ({ id: `g_case_${i}`, name, target: 50000, saved: 5000, weeklyContribution: 1500, status: 'active', createdAt: START, targetDate: '2027-06-01' }));
    refresh(st, clock.now());
  }
  store.put(st);
  const userId = st.profile.userId;
  for (const b of c.before ?? []) {
    await handleInbound(deps, { userId, text: b, channel: 'simulator' });
    clock.set(new Date(clock.now().getTime() + (c.gap ?? 60_000)).toISOString());
  }
  const before = structuredClone(store.require(userId));
  const out = await handleInbound(deps, { userId, text: c.text, channel: 'simulator' });
  const replies = out.map((m) => m.text);
  const o: Outcome = { replies, joined: replies.join('\n---\n'), first: replies[0] ?? '', before, after: structuredClone(store.require(userId)) };
  // (Second review, finding 7: a case may answer the reply once, e.g. pick the offered spend; the check then sees the state after that.)
  const next = c.followUp?.(o);
  if (!next) return o;
  clock.set(new Date(clock.now().getTime() + 30_000).toISOString());
  const more = (await handleInbound(deps, { userId, text: next, channel: 'simulator' })).map((m) => m.text);
  return { ...o, replies: [...replies, ...more], joined: [...replies, ...more].join('\n---\n'), after: structuredClone(store.require(userId)) };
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
    let ok = false;
    let joined = '';
    try {
      const o = await runCase(state, llm, c);
      joined = o.joined;
      ok = o.replies.length > 0 && c.check(o);
    } catch (e) { joined = `(error: ${(e as Error).message})`; }
    if (ok) pass++;
    if (c.mustNot) { mustTotal++; if (ok) mustPass++; }
    const line = `${ok ? 'PASS' : 'FAIL'}  ${c.id.padEnd(10)} [${c.want}] ${c.goals ? `(goals: ${c.goals.join(', ')}) ` : ''}${c.before ? `(after: ${c.before.join(' | ')}) ` : ''}${JSON.stringify(c.text)}`;
    console.log(line);
    if (!ok || show) console.log(`      -> ${joined.replace(/\n/g, '\n         ')}`);
    if (!ok) misses.push(`${c.id} ${JSON.stringify(c.text)} -> ${JSON.stringify(joined.slice(0, 160))}`);
  }
  console.log(`\nTOTAL ${pass}/${cases.length} (${Math.round((pass / Math.max(1, cases.length)) * 100)}%)   must-not lines ${mustPass}/${mustTotal}`);
  if (misses.length) console.log(`MISSES:\n  ${misses.join('\n  ')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
