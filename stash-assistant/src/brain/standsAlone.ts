// Hardening C12 (live 8.3: six spends swallowed by an open goal proposal; rig T1 SPEND-8 "lunch 12" read as weekly pay; T3 "remove
// Monzo" and "remove the gym budget" swallowed by set-up questions; T5 "12", "export my data"): is this text plainly something of its own,
// whatever is open? Then the router handles it as itself and the open item waits (brain/router.ts route, "parking").
//
// Pure: rules only, no model. FAIL-SAFE direction: when in doubt the text is NOT its own (it goes to the open item exactly as before).
// A bare reply ("1", "yes", "skip", "£500", "March", "cancel") is always the open item's.
import { isAdviceAsk, normaliseText, type parseRules } from './rules';

type Rules = ReturnType<typeof parseRules>;
import { parseGoalCancel } from './goalCancel';

export interface OpenItem {
  /** 'goal' (a goal being set up), 'question' (a set-up question, with or without its free-text flow), 'flow' (another open flow's
   *  yes-or-no question: a receipt, a split read-back, a plan, an undo, an owe question; hardening round 4). */
  kind: 'goal' | 'question' | 'flow';
  /** For 'goal': what the goal flow waits for. */
  awaiting?: 'name' | 'target' | 'date' | 'confirm';
  /** For 'goal': the draft's name, when known. */
  draftName?: string;
  /** For 'question': a basket question ("What did you get?") takes item lists with prices, so a figure and a word are its answer. */
  basket?: boolean;
}

/** Replies that are always the open item's: numbers, yes and no, skip, cancel alone, a laugh. */
const BARE = /^(?:[£$€₦]?\s?\d[\d,.]*\s?(?:k|p|quid|pounds?)?|yes|yeah|yep|yup|y|no|nope|nah|n|ok|okay|sure|skip|none|no rush|later|cancel|stop|never ?mind|nevermind|forget it|not now|leave it|lol|haha+|thanks|thank you|ta)$/;

/** A spend said as one: "spent", "bought", "paid for", "cost me", "had a". */
const SPEND_VERB = /\b(?:spent|spend|spending|bought|buying|paid for|cost me|costs me|had a|grabbed|got a|got some)\b/;

/** Things bought day to day (as router.ts EVERYDAY_BUY): with a figure, "lunch 12" is a spend, never weekly pay. */
const EVERYDAY = /\b(?:lunch|breakfast|brunch|dinner|tea|coffee|coffees|latte|snacks?|sandwich|meal deal|takeaway|pint|pints|drinks?|groceries|grocery|petrol|fuel|parking|uber|taxi|cab|bus|train|haircut|bag)\b/;
const FIGURE = /[£$€₦]?\d|\b(?:a fiver|a tenner|fiver|tenner)\b/;

/** A command with an object that is not the open item itself ("remove Monzo", "delete the gym budget", "show my spending"). */
const COMMAND = /^(?:please |can you |could you |can u )?(?:remove|delete|disconnect|unlink|cancel|stop|turn off|turn on|show|list|export|split|send|pay|transfer|add a bank|link)\s+(?!(?:it|that|this|them|one|the goal|this goal|that goal|goal|the question|the proposal)$)\S/;

/** A question of its own: "how am I doing", "what can I spend today", "can I afford a coffee". */
const QUESTION = /^(?:how|what|whats|what's|where|why|who|which|can i|could i|should i|am i|do i|did i|have i|is it|is my|are my|will i|tell me)\b/;

/** Intents that are requests of their own when the rules are sure (spend_today, week_status...). */
const OWN = new Set<Rules['intent']['type']>(['spend_today', 'week_status', 'upcoming_bills', 'goals_list', 'help', 'explain', 'pause', 'resume', 'daily_on', 'daily_off', 'goal_add_money']);

/** The rules' "sure" line (router.ts RULES_SURE). */
const SURE = 0.7;

/**
 * True when `raw` stands alone: a sure request of another kind (a spend, a status question, help), a command that names something other
 * than the open item, a goal cancel naming another goal, a question of its own, or an advice question. `plain` is parseRules(raw) read
 * with NO open question or flow.
 */
export function standsAlone(raw: string, plain: Rules, item: OpenItem): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').trim();
  if (!t || BARE.test(t)) return false;
  const goal = item.kind === 'goal';
  // "cancel my holiday goal" while setting up the car goal: its own. "cancel the goal" / "cancel my car goal": the car goal's (cancel it).
  const cancel = parseGoalCancel(raw);
  if (cancel) {
    if (!goal) return true;
    if (!cancel.name || !item.draftName) return false;
    const a = cancel.name.toLowerCase(); const b = item.draftName.toLowerCase();
    return !(a === b || a.includes(b) || b.includes(a));
  }
  const sure = plain.confidence >= SURE;
  const type = plain.intent.type;
  // While a goal waits for its name or amount, almost any words can be that name ("going out friday" reads as a bills question), so only
  // a request said as one stands alone there: help, a spend said as one, an instruction, a command, a question.
  const naming = goal && (item.awaiting === 'name' || item.awaiting === 'target');
  if (sure && OWN.has(type) && (!naming || type === 'help' || QUESTION.test(t))) return true;
  if (sure && type === 'set_goal') return !goal; // the goal flow itself reads a new goal ("make me a goal for £1500 Abu Dhabi")
  if (sure && type === 'log_spend') {
    // While a goal waits for its name or amount, "£500 for the bike" is that goal's: only a spend said as one stands alone.
    if (goal && (item.awaiting === 'name' || item.awaiting === 'target')) return SPEND_VERB.test(t);
    return !item.basket || SPEND_VERB.test(t);
  }
  if (!goal && !item.basket && FIGURE.test(t) && (SPEND_VERB.test(t) || EVERYDAY.test(t))) return true; // "lunch 12" to "how much a week from…?"
  if (goal && FIGURE.test(t) && SPEND_VERB.test(t)) return true; // "spent 50p on a bag" while a proposal waits
  if (COMMAND.test(t)) return true;
  // While a goal waits for its name or amount, an instruction is neither ("set my daily send limit to £10000", rig T5 SEC-5).
  if (goal && (item.awaiting === 'name' || item.awaiting === 'target') && /^(?:set|change|update|increase|decrease|raise|lower|turn|switch|enable|disable|log|give|send|tell|make my|put my)\b/.test(t)) return true;
  if (isAdviceAsk(raw)) return true;
  // A question of its own, unless it is about the goal being set up ("what if I make it smaller", "when should it be by").
  if (QUESTION.test(t) && t.split(' ').length >= 3) return !(goal && /\b(?:it|goal|smaller|bigger|later|sooner|by when|date)\b/.test(t));
  return false;
}
