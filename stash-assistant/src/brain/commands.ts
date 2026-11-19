// "What did they mean?" (owner phone test, 17 Nov 2026: "a plain bot that does not understand what is being said"). The classifier
// knows 18 intents; most of what Stash can show has no intent (accounts, banks, cancelling a goal, spending by category, who owes
// them, what Stash remembers). Instead of a new intent for each, the classifier may answer, for a text the rules did not understand,
//     {"intent": {"type": "command", "say": "<one sentence from COMMANDS>"}}
// and the router runs that sentence through the rules ONCE (router.ts runCommand), using it only when a fixed handler takes it. The
// engine, never the model, supplies every figure: a command carries no figure of its own.
//
// SAFETY (each has a test, test/understandCommands.spec.ts):
//  1. COMMANDS is an allow-list in code: a sentence that is not one of its shapes, word for word, is ignored (checkCommand).
//  2. Nothing that moves money, pays, saves bank details, deletes data, stops the service, changes billing or answers a waiting yes/no
//     is in it (those stay rules-only, exactly as before); FORBIDDEN is checked again on every sentence, belt and braces.
//  3. The one change it holds (cancel a goal) goes through a yes/no first (router.ts goalCancelTurn, c.rewritten), and its {goal} must
//     be one of the person's real goals, by its whole name.
//  3b. Review fix (17 Nov 2026, finding 4): every entry is 'show' or 'offer' (commandList.ts `run`). Only a 'show' command (a pure
//     "show me": no flow, no question kept, no link or token) is run on the model's word. An 'offer' command ("add a bank", "cancel my
//     {goal} goal") is only offered in "Did you mean…?" and runs when the person picks it (then still with its own yes/no or link).
//  3c. Review fix (finding 5): a command never replaces a text that carries something else: an amount, a request the rules read, or a
//     second request ("coffee 3.20 and what about my goals"). That text is handled as before this step existed (router.ts carriesMore).
//  4. A text the prompt-attack screen flagged never reaches a model (router.ts handleInbound gives it no model), so never this step.
//  5. A figure in a command must be one the person typed (none of the shapes takes one today; the check stays for any added later).
//  6. One rewrite per message: the rewritten text is routed with no model at all (no second classify, no model answer), so it cannot loop.
import type { Goal, UserState } from '../types';
import { normaliseText } from './rules';
import { banksOf, bankLabel } from '../bank/banks';
import { CATEGORY_WORDS, planOn } from './planTurn';
import { openChatOn } from './openChat';
import { splitOn } from './splitTurn';
import { balanceOn } from '../features';
import { multiBankOn } from '../bank/banks';
import { notARequest } from './speechAct';
import { bankNamedIn } from '../bank/payeeBank';
import { safeAccountName } from '../copy/balance';

import { COMMANDS } from './commandList';
export { COMMANDS, COMMANDS_FOR_PROMPT, QUESTION_COMMANDS_FOR_PROMPT } from './commandList';

/** What a command may never be, whatever the catalogue says (safety rule 2). The goal cancel shape is the one change allowed. */
const FORBIDDEN = /\b(?:send|pay|paid|transfer|move|withdraw|sort code|account number|iban|remove|disconnect|unlink|delete|forget|erase|stop|pause|resume|start|unsubscribe|billing|subscription|subscribe|refund|trial|yes|no|confirm|decline|reply|link)\b/;

const PERIODS = ['today', 'yesterday', 'this week', 'last week', 'this month', 'last month', 'ever'] as const;

/** Lower case, one space, no end punctuation, "what's" for "whats". The form both the shape and the model's sentence are compared in. */
function tidy(s: string): string {
  return normaliseText(String(s ?? '')).replace(/[?!.]+$/, '').replace(/\bwhats\b/g, "what's").replace(/\s+/g, ' ').trim();
}

/** A literal piece of a shape in the tidy form, keeping its edge spaces ("how much is in my " stays with its space). */
const literal = (p: string): string => {
  const lead = /^\s/.test(p) ? ' ' : '';
  const trail = /\s$/.test(p) ? ' ' : '';
  const core = tidy(p);
  return core ? `${lead}${core}${trail}` : p.replace(/\s+/g, ' ');
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SLOT_ONE = /^\{(?:goal|account|category|period|count)\}$/;
type Slot = 'goal' | 'account' | 'category' | 'period' | 'count';

/** Each shape as a whole-sentence pattern, with its slots in order. */
const COMPILED = COMMANDS.map((c) => {
  const slots: Slot[] = [];
  const parts = c.shape.split(/(\{(?:goal|account|category|period|count)\})/);
  const source = parts.map((p) => {
    const m = /^\{(goal|account|category|period|count)\}$/.exec(p);
    // (Conversation push: a period is one of the fixed periods, so "spent on {category} {period}" splits "eating out this month" right.)
    if (m) { slots.push(m[1] as Slot); return m[1] === 'period' ? '(today|yesterday|this week|last week|this month|last month|ever|in the last \\d{1,2} days|\\{period\\})' : '(.{1,40}?)'; }
    return escapeRe(literal(p));
  }).join('');
  return { command: c, slots, re: new RegExp(`^${source}$`) };
});

/** The names the classifier may use for {account}: each bank's name and each account's own name, never a figure or a number. */
export function accountNamesOf(state: UserState): string[] {
  const names = new Set<string>();
  for (const rec of banksOf(state)) {
    const label = bankLabel(state, rec);
    if (label !== 'your bank') names.add(label);
    for (const a of rec.accounts) names.add(safeAccountName(a.name || '').replace(/…\d{4}/g, '').trim());
  }
  return [...names].filter((n) => n && !/\d/.test(n)).slice(0, 12);
}

const KIND_ACCOUNT = /^(?:savings?|saver|current account|current|checking|credit card|card|isa)$/;

/** Second review (finding 6d): "in the last 30 days" (1 to 90 days) as a period, only with the number they typed. */
const LAST_DAYS = /^in the last (\d{1,2}) days$/;

function slotFits(slot: Slot, value: string, state: UserState, goals: readonly Goal[]): string | null {
  const v = value.trim();
  if (!v) return null;
  if (slot === 'count') return /^\d{1,2}$/.test(v) && Number(v) >= 2 && Number(v) <= 10 ? String(Number(v)) : null;
  if (slot === 'period') { const d = LAST_DAYS.exec(v); if (d) return Number(d[1]) >= 1 && Number(d[1]) <= 90 ? `in the last ${Number(d[1])} days` : null; }
  if (/\d/.test(v)) return null;
  switch (slot) {
    case 'goal': {
      // Safety rule 3: one of their real goals, by its whole name (any case). The sentence is then rebuilt with the goal's own name.
      const g = goals.find((x) => tidy(x.name) === v);
      return g ? g.name : null;
    }
    case 'account': {
      if (KIND_ACCOUNT.test(v)) return v;
      return accountNamesOf(state).some((n) => tidy(n) === v || tidy(n).split(' ').includes(v)) ? v : null;
    }
    case 'category':
      return CATEGORY_WORDS.some(([w]) => w === v) ? v : null;
    case 'period':
      return (PERIODS as readonly string[]).includes(v) ? v : null;
  }
}

/** The goals named (whole name, any case) in the last few messages of the thread, the text being read left out. */
function goalsInThread(state: UserState, goals: readonly Goal[]): Goal[] {
  const inbox = state.inbox ?? [];
  let texts = [...inbox.slice(-3, -1), ...(state.outbox ?? []).slice(-2)].map((m) => ` ${tidy(String(m.text ?? '')).replace(/[^\p{L}\p{N}' ]+/gu, ' ')} `);
  // Longest names first, each found one blanked out, so "Holiday" counts only where it is said on its own (not inside "Italy holiday").
  const found: Goal[] = [];
  for (const g of [...goals].sort((a, b) => b.name.length - a.name.length)) {
    const source = `(?<=\\s)${escapeRe(tidy(g.name))}(?=\\s)`;
    if (texts.some((t) => new RegExp(source).test(t))) found.push(g);
    texts = texts.map((t) => t.replace(new RegExp(source, 'g'), ' '));
  }
  return found;
}

/** What an unfilled slot becomes: a value, a whole sentence instead, or null (not used). */
function unfilled(slot: Slot, state: UserState, goals: readonly Goal[]): { value?: string; whole?: string } | null {
  switch (slot) {
    case 'goal': {
      const said = goalsInThread(state, goals);
      return said.length === 1 ? { value: said[0].name } : { whole: 'cancel my goal' };
    }
    case 'account': return { whole: 'show my accounts' };
    case 'period': return { value: 'this week' };
    case 'category': case 'count': return null;
  }
}

/**
 * A shape whose fixed handler is switched off would be read by a different rule (with CATEGORY_PLAN_ENABLED unset, "how much have I
 * spent on food" is the week's status): it is not used, and the text is answered as it was before. The spend list knows four periods.
 */
function usable(shape: string, values: string[]): boolean {
  if (shape === 'who owes me') return splitOn();
  // (Conversation push: a kind of spending in a period is answered by code, brain/askAnswers.ts, plan or no plan.)
  if (shape === 'how much have I spent on {category} {period}') return values[1] !== 'ever';
  if (shape === 'where did my money go {period}') return values[0] !== 'ever' && !LAST_DAYS.test(values[0]);
  if (shape.includes('{category}')) return planOn();
  if (shape.startsWith('list everything')) return openChatOn() && (['today', 'yesterday', 'this week', 'last week'].includes(values[0]) || LAST_DAYS.test(values[0]));
  if (shape.startsWith('what were my top')) return !['ever'].includes(values[1]);
  if (shape.includes('{account}') || shape === 'show my accounts' || shape === 'what do I owe on my credit card') return balanceOn() || (multiBankOn() && shape === 'show my accounts');
  if (shape === 'show my banks' || shape === 'add a bank') return multiBankOn();
  return true;
}

/**
 * The model's sentence checked against the catalogue: the tidied sentence when it is exactly one of the shapes with every slot one of
 * the person's own (goal, account) or one of the fixed lists (category, period), and nothing forbidden; null otherwise (ignored).
 * `typed` is the person's own text (safety rule 5: any figure in the sentence must be in it).
 */
export function checkCommand(said: unknown, typed: string, state: UserState): string | null {
  if (typeof said !== 'string' || said.length === 0 || said.length > 120) return null;
  const t = tidy(said);
  const digits = t.match(/\d+(?:\.\d+)?/g) ?? [];
  // (Safety rule 5: each number in the sentence is a whole number the person typed: "5" is not in "15".)
  const typedNumbers: string[] = normaliseText(typed).match(/\d+(?:\.\d+)?/g) ?? [];
  if (digits.some((d) => !typedNumbers.includes(d))) return null;
  const goals = state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  for (const { command, slots, re } of COMPILED) {
    const m = re.exec(t);
    if (!m) continue;
    const values: string[] = [];
    for (let i = 0; i < slots.length; i++) {
      // A slot the model left as it was ("cancel my {goal} goal"): the one goal the last few messages named, else the shape without it
      // ("cancel my goal" asks which, by number; "how much is in my {account}" is every account; a period is this week).
      if (m[i + 1].trim() === slots[i]) {
        const filled = unfilled(slots[i], state, goals);
        if (filled === null) return null;
        if (filled.whole) return filled.whole === 'cancel my goal' ? filled.whole : checkCommand(filled.whole, typed, state);
        values.push(filled.value!);
        continue;
      }
      const fit = slotFits(slots[i], m[i + 1], state, goals);
      if (fit === null) return null;
      values.push(fit);
    }
    let k = 0;
    const sentence = command.shape.split(/(\{(?:goal|account|category|period|count)\})/).map((p) => (SLOT_ONE.test(p) ? values[k++] : literal(p))).join('');
    if (!usable(command.shape, values)) return null;
    // Safety rule 2, again: only the goal cancel shape may hold a change word, and only with a real goal in it.
    const check = slots.includes('goal') ? sentence.replace(/^cancel my .+ goal$/, 'goal') : sentence;
    if (FORBIDDEN.test(check)) return null;
    return sentence;
  }
  return null;
}

/** 'show' (may run on the model's word) or 'offer' (only offered, runs when picked) for a sentence checkCommand passed; 'offer' if unknown. */
export function commandRun(sentence: string): 'show' | 'offer' {
  const t = tidy(sentence);
  return COMPILED.find(({ re }) => re.test(t))?.command.run ?? 'offer';
}

const CANCEL_WORD = /\b(?:cancel|delete|remove|drop|scrap|stop|end|bin|ditch|get rid|forget|close|kill|quit|give up|done with|goal|goals)\b/;

/**
 * Review fix (17 Nov 2026, live eval): may a sure 'offer' command be offered BEFORE the open-chat answer? The live model reads "stop
 * the car", "remove the kids", "end gym" as "cancel my <goal> goal" when a goal has that everyday name, so only when the words point at
 * the thing loosely and plainly:
 *   - "cancel my <goal> goal": the goal was named in the last few messages ("actually get rid of that one"), or the text holds a word
 *     of the goal's name but never its whole name ("drop the italy trip" for Italy holiday) next to a cancelling word. A text holding
 *     the goal's whole name as an everyday word ("stop the car" for Car) is not: the open answer goes first, as before.
 *   - "cancel my goal" (no goal named): the text says "goal".
 *   - "add a bank": the text says bank or account.
 * Otherwise the command is still offered if nothing else answers (clarify / notUnderstood), never ahead of the open answer.
 */
export function offerFirstFits(sentence: string, raw: string, state: UserState): boolean {
  const t = ` ${tidy(raw).replace(/[^\p{L}\p{N}' ]+/gu, ' ')} `;
  const s = tidy(sentence);
  if (s === 'add a bank') return /\b(?:banks?|accounts?)\b/.test(t);
  if (s === 'cancel my goal') return /\bgoals?\b/.test(t);
  const m = /^cancel my (.+) goal$/.exec(s);
  if (!m) return false;
  const goals = state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  const goal = goals.find((g) => tidy(g.name) === m[1]);
  if (!goal) return false;
  if (goalsInThread(state, goals).some((g) => g.id === goal.id)) return true;
  const name = tidy(goal.name);
  if (new RegExp(`(?<=\\s)${escapeRe(name)}s?(?=\\s)`).test(t)) return false;
  const words = name.split(' ').filter((w) => w.length > 2);
  return CANCEL_WORD.test(t) && words.some((w) => new RegExp(`(?<=\\s)${escapeRe(w)}s?(?=\\s)`).test(t));
}

/** A cancelling word as typed, typos included ("cancle", "delte"). */
const CANCEL_ISH = String.raw`(?:canc\w*|cansel\w*|delet\w*|delt\w*|remov\w*|drop\w*|scrap\w*|stop\w*|end|bin(?: off)?|ditch\w*|get rid of|forget(?: about)?|close|kill|quit|give up(?: on)?|done with|axe|pack in)`;
const LINK_ISH = /\b(?:add|ad|link|lnk|connect|conect|hook up|another|new|second|other)\b/;

/**
 * Second review (17 Nov 2026, the 80-sentence sweep): may the model's 'offer' command go in a "Did you mean…?" menu at all? Only when
 * the person's own words ground it, and the text is a plain request (never negated, taken back, someone else's words or a hypothetical):
 *   - "cancel my <goal> goal": a cancelling word, then at most a "my"/"the", then a word of that goal's name ("cancle my holiday goal?",
 *     "done with the gym"); or the goal was named in the last few messages and the text has a cancelling word. "phone died", "bike got
 *     nicked", "kill me now, the car broke down", "drop it", "is the gym goal worth keeping?" are not.
 *   - "cancel my goal": a cancelling word and the word goal.
 *   - "add a bank": a linking word and a bank or account ("ad another bank?", "lnk my monzo").
 */
export function offerGrounded(sentence: string, raw: string, state: UserState): boolean {
  if (notARequest(raw)) return false;
  const t = ` ${tidy(raw).replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ')} `;
  const s = tidy(sentence);
  if (s === 'add a bank') return LINK_ISH.test(t) && (/\b(?:banks?|accounts?)\b/.test(t) || t.trim().split(' ').some((w) => isBankName(w)));
  if (s === 'cancel my goal') return new RegExp(`\\b${CANCEL_ISH}\\b`).test(t) && /\bgoals?\b/.test(t);
  const m = /^cancel my (.+) goal$/.exec(s);
  if (!m) return false;
  const goals = state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  const goal = goals.find((g) => tidy(g.name) === m[1]);
  if (!goal) return false;
  // ("cancel the first one" is a place on the goals list: the rules read it, only straight after the list (router.ts). A model never
  // turns a stale list into a named goal.)
  const ordinal = /\b(?:first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|last|top|bottom)\b/.test(t);
  if (!ordinal && goalsInThread(state, goals).some((g) => g.id === goal.id) && new RegExp(`\\b${CANCEL_ISH}\\b`).test(t)) return true;
  const words = tidy(goal.name).split(' ').filter((w) => w.length > 2).map(escapeRe);
  if (words.length === 0) return false;
  return new RegExp(`\\b${CANCEL_ISH}\\s+(?:(?:my|the|our|that|this|a|an)\\s+)?(?:(?:my|the|our|that|this|a|an|\\w+ing|\\w+)\\s+)?(?:${words.join('|')})s?\\b`).test(t);
}

/** A real bank's name the code knows ("monzo", "barclays"). */
function isBankName(w: string): boolean {
  return w.length > 2 && bankNamedIn(w) !== undefined;
}

/** The plain words a "Did you mean…?" menu shows for a catalogue sentence (already checked by checkCommand). */
export function commandLabel(sentence: string): string {
  const t = tidy(sentence);
  const m = (re: RegExp): RegExpExecArray | null => re.exec(t);
  let x: RegExpExecArray | null;
  if (t === 'show my goals') return 'See your goals';
  if (t === 'show my accounts') return 'See your accounts and balances';
  if ((x = m(/^how much is in my (.+)$/))) return `See what's in your ${x[1]}`;
  if (t === 'what do i owe on my credit card') return 'See what you owe on your card';
  if (t === 'show my banks') return 'See your linked banks';
  if (t === 'add a bank') return 'Link another bank';
  if (t === 'cancel my goal') return 'Cancel one of your goals';
  if ((x = /^cancel my (.+) goal$/i.exec(sentence.trim()))) return `Cancel your ${x[1]} goal`;
  if ((x = m(/^how much have i spent on (.+?) (today|yesterday|this week|last week|this month|last month)$/))) return `What you've spent on ${x[1]} ${x[2]}`;
  if ((x = m(/^how much have i spent on (.+)$/))) return `What you've spent on ${x[1]}`;
  if ((x = m(/^where did my money go (.+)$/))) return `Where your money went ${x[1]}`;
  if (t === 'how much have i spent today') return "What you've spent today";
  if (t === 'how much is left this week') return "What's left this week";
  if ((x = /^how is my (.+) goal doing$/i.exec(sentence.trim()))) return `How your ${x[1]} goal is doing`;
  if ((x = /^is my (.+) goal on track$/i.exec(sentence.trim()))) return `Whether your ${x[1]} goal is on track`;
  if (t === 'what bills are due before payday') return "Bills due before payday";
  if (t === 'how much money have i got') return "What you've got";
  if ((x = m(/^what was my biggest spend (.+)$/))) return `Your biggest spend ${x[1]}`;
  if ((x = m(/^list everything i spent (.+)$/))) return `Everything you spent ${x[1]}`;
  if ((x = m(/^what were my top (\d+) spends (.+)$/))) return `Your top ${x[1]} spends ${x[2]}`;
  if (t === "what's coming out this week") return "What's coming out this week";
  if (t === 'what can i spend today') return 'What you can spend today';
  if (t === 'how am i doing this week') return 'How your week is going';
  if (t === 'how did you work that out') return 'How I worked your week out';
  if (t === 'who owes me') return 'Who owes you';
  if (t === 'what do you remember about me') return 'What I remember about you';
  if (t === 'help') return 'What I can do';
  return sentence;
}

/**
 * Owner phone test, 17 Nov 2026 (no more "Good question. Here's what I know: <this week>"): catalogue sentences that the person's own
 * words point at, most likely first, for a "Did you mean…?" when nothing else understood the text. Only sentences checkCommand would
 * pass (so only those whose fixed handler is on). At most `max`.
 */
export function suggestFor(raw: string, state: UserState, max = 3, o: { strongOnly?: boolean } = {}): string[] {
  const t = normaliseText(String(raw ?? ''));
  const out: string[] = [];
  // Review fix (17 Nov 2026, finding 9): "my account got hacked", "my card was stolen" is a worry, never a menu of things to look at.
  // (Second review, finding 6c: "my account got locked", "my card is frozen", "locked out of my bank" are the same kind of worry.)
  if (/\b(?:hack|hacked|hacking|hacker|stolen|steal|stole|fraud|fraudulent|scam|scammed|compromised|breach|breached|phish|phished|phishing|cloned|someone (?:used|took|got into)|locked|lock(?:ed)? out|frozen|freeze|blocked|suspended|closed down|can'?t (?:log|get|sign) in|cant (?:log|get|sign) in)\b/.test(t)) return [];
  // Review fix (finding 7's stricter eval): a plain statement ("my goal this year is to run a marathon", "i hate my bank", "the bank was
  // closed today", "my mate has like 5 bank accounts") or a question about Stash itself ("what are your goals in life") is ordinary
  // English, never a menu. Only a question, or a few words naming a thing ("my accounts thing", "anyone owe me"), is offered one.
  const asked = /\?/.test(String(raw ?? '')) || /^(?:who|what|whats|what's|which|where|when|why|does|do|did|is|are|am|any|anyone|anybody|how|can|could|show|list|tell|see|give|check)\b/.test(t);
  if (/\b(?:your|ur|yours)\b/.test(t)) return [];
  if (!asked && /\b(?:is|was|were|are|been|has|had|have|keeps?|kept|hate|hates|love|loves|like|likes|went|gets|said|says|told|asking|asked|closed|opened)\b/.test(t)) return [];
  // (strongOnly: only a thing the words NAME, goals, accounts, banks, who owes, a card, a kind of spending, bills, memory; never the
  // week, today or help, which almost any money sentence could be read as: "I worked 20 hours last week" is not "how is my week".)
  const WEAK = new Set(['how am i doing this week', 'what can i spend today', 'help', 'what was my biggest spend this month']);
  const add = (s: string) => { const ok = checkCommand(s, s, state); if (ok && !out.includes(ok) && !(o.strongOnly && WEAK.has(ok))) out.push(ok); };
  const category = CATEGORY_WORDS.find(([w]) => new RegExp(`\\b${w}\\b`).test(t))?.[0];
  if (/\b(?:goals?|saving for|save up|savings? goals?|pots?)\b/.test(t)) add('show my goals');
  if (/\b(?:accounts?|balances?|saver|isa|current account|in the bank|my money)\b/.test(t)) add('show my accounts');
  // (Second review, finding 4: "don't add another bank", "my mate said link a bank", "what if I link another bank": never offered a link.)
  if (/\b(?:banks?|linked|connected)\b/.test(t)) add(/\b(?:add|link|connect|another|new)\b/.test(t) && !notARequest(String(raw ?? '')) ? 'add a bank' : 'show my banks');
  // (Only asked: "Jay owes me" is a statement about Jay, the split feature's own sentence, never a menu.)
  const asks = /\?/.test(String(raw ?? '')) || /^(?:who|what|whats|what's|which|does|do|is|are|any|anyone|anybody|how|can|could|show|list|tell)\b/.test(t);
  if (asks && /\b(?:owes? me|owed|owing me|paid me back|pay me back|my splits|open splits)\b/.test(t)) add('who owes me');
  if (/\b(?:credit card|card)\b/.test(t)) add('what do I owe on my credit card');
  if (category && /\b(?:spen[dt]|spending|cost|much)\b/.test(t)) add(`how much have I spent on ${category}`);
  if (/\b(?:bills?|due|direct debits?|standing orders?|coming out|subscriptions?|rent)\b/.test(t)) add("what's coming out this week");
  if (/\b(?:biggest|largest|most expensive)\b/.test(t)) add('what was my biggest spend this month');
  if (/\b(?:today|tonight|right now|rn)\b/.test(t) && /\b(?:spend|afford|left|have|got)\b/.test(t)) add('what can I spend today');
  if (/\b(?:week|doing|track|spent|spending|budget|left)\b/.test(t)) add('how am I doing this week');
  if (/\b(?:remember|know about me|told you)\b/.test(t)) add('what do you remember about me');
  if (/\b(?:help|what can you|what else|how does this work|options)\b/.test(t)) add('help');
  return out.slice(0, max);
}
