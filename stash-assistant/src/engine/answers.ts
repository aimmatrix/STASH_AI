// Turn an answer to a question into rules (PLAN.md section 2, "Questions": "Answers are
// stored as rules so the same thing is never asked twice"), and read free-text
// answers ("it's my rent", "mate paying me back", "£150 a week").
// Pure: no I/O, no clock reads (the answer time is passed in).
import { QUESTION_OPTION_KEYS } from '../types';
import type { Analysis, AnswerRule, Category, IncomeStream, IsoTime, Pence, Question, QuestionKind, Txn } from '../types';
import { formatExact, formatMoney, parseMoney } from '../money';
import { normaliseKey, slugKey } from './normalise';
import { transferKey } from './moves';
import { peopleMoneyMonthly } from './income';
import { saysOwnMove } from '../bank/own';
import { bankName, joinList } from './questions';
import { basketNoted } from '../copy/basket';
import { answerNote as splitAnswerNote } from '../copy/splitPaid';
import { decodeSplitAsk } from './splitMatch';

export type AnswerResult =
  | { ok: true; question: Question; rules: AnswerRule[]; note: string }   // rules = FULL new rule list (old + new)
  | { ok: false; reason: 'unknown_option' | 'need_amount' | 'unclear'; question: Question };

// ---------------------------------------------------------------------------
// Free text
// ---------------------------------------------------------------------------

const GENERIC_YES = /^(?:yes|yeah|yea|yep|yup|ya|y|sure|ok|okay|correct|right|definitely|absolutely|of course|fine|that'?s (?:right|fine|ok|okay|correct)|sounds good|go ahead|please do)\b/;
const GENERIC_NO = /^(?:no|nope|nah|n|not really|not quite|negative)\b/;
/** Merge M7 (T3, MR4a finding 3): "absolutely not", "of course not", "definitely not" are never the generic yes (it ignored the "not"). */
const YES_TURNED = /^\S+(?: \S+)?\s+(?:not|never)\b/;
/**
 * Merge M7 (T3): the generic yes / no words read in a free-text answer. The router (answerPending) lets a yes / no question take one only
 * when the one reader (brain/replyRead.ts) calls the text a plain yes or no in the same direction.
 */
export function genericYesNo(text: string): 'yes' | 'no' | null {
  const t = normaliseText(text);
  if (GENERIC_NO.test(t)) return 'no';
  if (GENERIC_YES.test(t)) return YES_TURNED.test(t) ? null : 'yes';
  return null;
}
/** Kinds whose prompt is a yes/no question (the open "what is it?" ones are not). */
export const YES_NO_KINDS = new Set<QuestionKind>([
  'amount_changed', 'maybe_refund', 'variable_income', 'few_sightings', 'missing_payment', 'duplicate_sub', 'large_one_off',
  // Task 11.4 ("Is that Jay's £20 for dinner?", "Has Jay paid the £20?"): none exists with SPLIT_ENABLED unset.
  'split_paid',
  // PEOPLE_MONEY_ENABLED=1 ("... Want me to plan your week on about £700 a month from them?"): none exists unset.
  'people_in',
]);

function keyFor(kind: QuestionKind, meaning: string): string | undefined {
  return QUESTION_OPTION_KEYS[kind].find((o) => o.meaning === meaning)?.key;
}

function normaliseText(text: string): string {
  return text.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
}

const PAYBACK = /\b(?:pay(?:ing|s)?|paid|repay(?:ing|s)?|owe[sd]?|lent|loan(?:ed)?|return(?:ing|s)?)\b.{0,25}\bback\b|\bback\b.{0,12}\b(?:pay|paying|paid)\b|\bpay ?back\b|\brepay|\b(?:i|they|he|she) owes? (?:me|them|him|her)\b|\bowes? me\b|\bi owe\b|\bdebt\b/;
const INCOME_WORDS = /\b(?:salary|salaries|wages?|income|my pay|pay ?check|paycheque|earnings?|earned|my job|work|working|freelance|invoice|allowance|stipend|pocket money|part of my income)\b|^pay$/;
const NEG_INCOME = /\b(?:not|isn'?t|aint|ain't|n'?t)\b.{0,15}\b(?:income|salary|wages?|pay|earnings?)\b/;
const GIFT = /\b(?:gift|gifts|present|birthday|christmas|xmas|wedding|donation)\b/;
// Fix round 5 (H4): a don't-know ("dunno", "not sure", "no idea") is never an option: it changed the week by picking "something else".
const DONT_KNOW_ANSWER = /^(?:(?:i|i'?m|honestly|tbh|um|erm|hmm|oh)\s+)*(?:not sure|unsure|dunno|idk|dont know|don'?t know|do not know|no idea|no clue|not a clue|cant remember|can'?t remember|can'?t say|cant say)(?: (?:lol|lmao|haha|mate|tbh|really|sorry|yet|either|to be honest))*$/
const SOMETHING_ELSE = /\b(?:something else|other|else|misc|miscellaneous)\b/;
const RENT = /\b(?:rent|rents|landlord|landlady|housing|mortgage|bills?|council tax|utilit(?:y|ies)|household|flat|room|lodging)\b/;
const SAVINGS = /\b(?:saving|savings|saved|save|pot|isa|nest egg|(?:put|putting|set|setting)\b.{0,15}\baside|rainy day)\b/;

/** A money amount as pence PER WEEK from words like '£150', '150 a week', '£600 a month', '1,000 monthly'. */
function weeklyAmountFrom(text: string): Pence | null {
  const t = normaliseText(text);
  let amount = parseMoney(t);
  if (amount === null) {
    const bare = t.match(/(?:^|[^\w.])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?=$|[^\w.]|\s)/);
    if (!bare) return null;
    const whole = Number(bare[1].replace(/,/g, ''));
    const frac = bare[2] ? Number(bare[2].padEnd(2, '0')) : 0;
    amount = whole * 100 + frac;
    const hasUnit = /\b(?:week|weekly|wk|fortnight|fortnightly|month|monthly|year|yearly|annual)\b|\/\s?(?:w|wk|m|mo)\b|\ba (?:week|month)\b/.test(t);
    // A lone digit is an option key, and a bare number with no unit needs at least 2 digits.
    if (!hasUnit && bare[1].replace(/,/g, '').length < 2) return null;
  }
  if (!(amount > 0)) return null;
  if (/\b(?:fortnight|fortnightly|2 weeks|two weeks|every other week|biweekly|bi-weekly)\b/.test(t)) return Math.round((amount * 26) / 52);
  if (/\b(?:four weeks|4 weeks|4 weekly|4-weekly)\b/.test(t)) return Math.round((amount * 13) / 52);
  if (/\b(?:month|monthly|mo|pcm)\b|\/\s?m\b/.test(t)) return Math.round((amount * 12) / 52);
  if (/\b(?:year|yearly|annual|annually|pa)\b/.test(t)) return Math.round(amount / 52);
  return amount;
}

/**
 * Read a free-text reply to a question. Returns an option key, a weekly amount
 * (only for variable_income, 'use a different amount'), or null when unclear.
 */
export function matchFreeText(q: Question, text: string): { optionKey: string } | { amount: Pence } | null {
  const t = normaliseText(text);
  if (!t) return null;
  const kind = q.kind;
  const keys = q.options.map((o) => o.key);
  const pick = (meaning: string): { optionKey: string } | null => {
    const k = keyFor(kind, meaning);
    return k && keys.includes(k) ? { optionKey: k } : null;
  };
  const has = (re: RegExp): boolean => re.test(t);
  // Fix round 5 (H4): "no idea", "not sure", "dunno" is never an option ("no idea" read as a "no"): asked again, never picked.
  if (DONT_KNOW_ANSWER.test(t.replace(/[.!?]+$/, ''))) return null;

  // A bare option number: '2', '2.', '2)', 'option 2', 'number 2', '#2'.
  const num = t.match(/^(?:option |number |no\.? |#)?(\d)\s*[.)!]?$/);
  if (num && keys.includes(num[1])) return { optionKey: num[1] };

  const yes = genericYesNo(t) === 'yes';
  const no = genericYesNo(t) === 'no';

  switch (kind) {
    case 'p2p_in': {
      if (has(PAYBACK) || has(/\bsplit(?:ting)?\b/) || has(/\brefund(?:ed)?\b|\bmoney back\b/)) return pick('payback');
      if (has(NEG_INCOME) || has(GIFT)) return pick('something_else');
      if (has(INCOME_WORDS)) return pick('income');
      if (has(SOMETHING_ELSE)) return pick('something_else');
      return null;
    }
    case 'p2p_out': {
      if (has(PAYBACK)) return pick('payback');
      if (has(SAVINGS)) return pick('savings');
      if (has(RENT)) return pick('rent_or_bills');
      if (has(SOMETHING_ELSE) || has(GIFT)) return pick('something_else');
      return null;
    }
    case 'amount_changed': {
      if (no || has(/\b(?:something else|different|another|two|second|new plan|upgrade[d]?|extra|add-?on|not the price)\b/)) return pick('something_else');
      if (has(/\b(?:price|gone up|went up|go(?:ing)? up|increase[d]?|rise|risen|more expensive|dearer|cost(?:s)? more|hike[d]?|up)\b/) || yes) return pick('price_went_up');
      if (has(/\b(?:gone down|went down|cheaper|reduced|decrease[d]?|lower|drop(?:ped)?)\b/)) return pick('price_went_up');
      return null;
    }
    case 'maybe_refund': {
      if (has(/\bnot (?:a )?refund\b/) || no) return pick('income');
      if (has(/\b(?:refund(?:ed)?|returned?|sent (?:it )?back|money back|credit note|cancell?ed order|reimburse[d]?)\b/) || yes) return pick('refund');
      if (has(INCOME_WORDS) || has(/\bpaid me\b|\bgift\b/)) return pick('income');
      return null;
    }
    case 'variable_income': {
      const amount = weeklyAmountFrom(t);
      if (amount !== null) return { amount };
      if (no || has(/\b(?:different|another|change|higher|lower|more|less|other amount|not (?:ok|okay|right|enough))\b/)) return pick('different_amount');
      if (yes || has(/\b(?:fine|works|good|ok|okay|sounds good|go ahead|that's fine|happy)\b/)) return pick('accept_estimate');
      return null;
    }
    case 'few_sightings': {
      if (has(/\bnot (?:a )?(?:regular|recurring|repeat)\b/) || has(/\b(?:one[- ]?off|once|just once|single|never again|one time|one-time)\b/) || no) return pick('one_off');
      if (has(/\b(?:regular|regularly|recurring|repeat|every (?:month|week|year|quarter|term)|monthly|weekly|yearly|quarterly|subscription|bill|rent)\b/) || yes) return pick('regular');
      return null;
    }
    case 'missing_payment': {
      if (has(/\b(?:not|haven'?t|hasn'?t|never|didn'?t|did not|have not)\b.{0,12}\b(?:cancel(?:l?ed)?|stop(?:ped)?|end(?:ed)?)\b/) || has(/\b(?:still|going|active|carr(?:y|ies)|continu\w*|renew\w*|just late|paused)\b/)) return pick('still_going');
      if (has(/\b(?:cancel(?:l?ed|l?ing)?|stop(?:ped)?|ended|finished|closed|no longer|gave up|got rid)\b/) || yes) return pick('cancelled');
      if (no) return pick('still_going');
      return null;
    }
    case 'duplicate_sub': {
      if (has(/\b(?:not|don'?t|no)\b.{0,12}\bboth\b/) || has(/\b(?:cancel(?:l?ed|l?ing)?|drop(?:ping)?|ditch(?:ing)?|just one|only one|one of them|stop(?:ping)?|get rid)\b/) || no) return pick('cancelling_one');
      if (has(/\b(?:both|keep (?:them|it all)|all of them|use them)\b/) || yes) return pick('keep_both');
      return null;
    }
    case 'unknown_merchant': {
      if (has(/\b(?:food|eat(?:ing)?|lunch|dinner|breakfast|restaurant|takeaway|take-away|coffee|groceries|grocery|snacks?|drinks?)\b/)) return pick('Food');
      if (has(/\b(?:shopping|shop|shops|clothes|clothing|retail|online order|amazon|gifts?)\b/)) return pick('Shopping');
      if (has(/\b(?:bills?|utilit(?:y|ies)|phone|insurance|energy|broadband|subscription)\b/)) return pick('Bills');
      if (has(SOMETHING_ELSE)) return pick('Other');
      return null;
    }
    case 'own_or_spend': {
      if (has(/\bnot (?:for )?(?:spend|spending|spent)\b|\bmy own\b|\bmy (?:account|savings|pot|isa)\b/)) return pick('own');
      if (has(/\b(?:spend|spent|spending|bought|paid|paying|someone else|somebody else|not (?:mine|my own))\b/)) return pick('spending');
      if (has(/\b(?:own|mine|savings?|saving|pot|isa|moved)\b/)) return pick('own');
      return null;
    }
    case 'basket': {
      // Only the "Same as usual?" question has options to pick (a yes or a no). Anything else is no option: applyAnswer then takes
      // the words as the person's list (basketWords below).
      const usualKey = keyFor('basket', 'same_as_usual');
      if (usualKey && keys.includes(usualKey)) {
        if (no || has(/\b(?:different|something else|not (?:the )?same|not (?:the )?usual|other stuff)\b/)) return pick('something_else');
        if (yes || has(/\b(?:same|usual|as always|the lot|everything)\b/)) return { optionKey: usualKey };
      }
      return null;
    }
    case 'split_paid': {
      // FAIL-SAFE (a user's sentence, and money in): only a plain yes marks a share paid. A no, "not yet", "hasn't", "something else"
      // leaves it open; anything else is not understood (asked once more, then let go), so it never marks anything paid.
      if (no || has(/\b(?:not yet|not (?:that|them|him|her|it|paid|arrived|in)|hasn'?t|haven'?t|didn'?t|isn'?t|wasn'?t|never|nothing|someone else|something else|no sign|still waiting)\b/)) return pick('not_repayment');
      // Rework round 1: a yes with a part word or an amount ("yes half of it", "yes 10", "yeah most of it") is NOT a plain yes: it never
      // closes the whole share here (brain/splitPaid.ts readSplitPaidReply records the part, or asks how much, before this is reached).
      if (/\d/.test(t) || /\b(?:half|some|part|partly|partially|most|bit|little|only)\b|\bnot all\b/.test(t)) return null;
      if (yes || has(/^(?:it has|they have|(?:he|she|they)(?:'s|'ve| has| have) paid|paid|it'?s (?:arrived|in|there)|arrived|came in|yes it is|that'?s (?:them|him|her|it))\b/)) return pick('repayment');
      return null;
    }
    case 'people_in': {
      // FAIL-SAFE (money in): a no, a gift, or money being paid back never plans the week on it; only a yes or their own word for it does.
      if (no || has(NEG_INCOME) || has(PAYBACK) || has(GIFT) || has(/\b(?:don'?t|do not|not regular|one[- ]?off|can'?t rely|can'?t count)\b/)) return pick('not_regular');
      if (yes || has(INCOME_WORDS) || has(/\b(?:plan (?:with|on) (?:it|that|them)|count (?:it|that|them)|use (?:it|that)|live on|(?:that'?s|it'?s) what i (?:live|get by) on|my (?:mum|dad|parents|family))\b/)) return pick('plan_with_it');
      return null;
    }
    case 'large_one_off': {
      if (has(/\bnot (?:a )?one[- ]?off\b/) || has(/\b(?:regular|regularly|often|every (?:month|week)|monthly|weekly|keep (?:buying|paying)|usual|normal)\b/) || no) return pick('regular');
      if (has(/\b(?:one[- ]?off|once|just once|single|one time|one-time|treat|special|never again)\b/) || yes) return pick('one_off');
      return null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Skip
// ---------------------------------------------------------------------------

/** Mark a question skipped. `answeredAt` records when it was dealt with. */
export function skipQuestion(q: Question, at: IsoTime): Question {
  return { ...q, status: 'skipped', answeredAt: at };
}

// ---------------------------------------------------------------------------
// Answer -> rules
// ---------------------------------------------------------------------------

function addRules(old: AnswerRule[], add: AnswerRule[]): AnswerRule[] {
  const kept = old.filter((r) => !add.some((a) => a.meaning === r.meaning && slugKey(a.key) === slugKey(r.key)));
  return [...kept, ...add];
}

function categoryOf(meaning: string): Category {
  return meaning as Category;
}

function debitsFor(a: Analysis, key: string): Txn[] {
  const slug = slugKey(key);
  return a.txns.filter((t) => t.amount < 0 && slugKey(normaliseKey(t)) === slug);
}

interface Outcome { rules: AnswerRule[]; note: string }

export function applyAnswer(i: {
  analysis: Analysis; questionId: string; optionKey?: string; freeText?: string; at: IsoTime;
}): AnswerResult {
  const { analysis } = i;
  const q = analysis.questions.find((x) => x.id === i.questionId);
  if (!q) throw new Error(`applyAnswer: no question with id ${i.questionId}`);

  // Pick the option: an explicit key wins, otherwise read the free text.
  let optionKey = i.optionKey?.trim();
  let amount: Pence | null = null;
  const fromText = optionKey === undefined || optionKey === '';
  if (optionKey === undefined || optionKey === '') {
    if (!i.freeText) return { ok: false, reason: 'unclear', question: q };
    // FAIL-SAFE (a user's sentence): a basket answer only keeps the person's own words on the question (answerText below); it adds
    // no rule and changes no figure, so words that pick no option are taken as their list (the open "What did you get?" has none).
    const m = matchFreeText(q, i.freeText)
      ?? (q.kind === 'basket' && i.freeText.trim() ? { optionKey: keyFor('basket', 'something_else') ?? '2' } : null);
    if (!m) return { ok: false, reason: 'unclear', question: q };
    if ('amount' in m) {
      optionKey = keyFor(q.kind, 'different_amount');
      amount = m.amount;
    } else optionKey = m.optionKey;
  }
  // A basket question's own words answer it even when it shows no options (the open "What did you get?").
  const basketWords = q.kind === 'basket' && fromText && QUESTION_OPTION_KEYS.basket.some((o) => o.key === optionKey);
  if (!optionKey || (!q.options.some((o) => o.key === optionKey) && !basketWords)) return { ok: false, reason: 'unknown_option', question: q };
  const meaning = QUESTION_OPTION_KEYS[q.kind].find((o) => o.key === optionKey)?.meaning ?? '';
  const answerText = q.kind === 'basket' ? basketAnswerText(q, meaning, fromText ? i.freeText : undefined) : undefined;

  // A merged question (several payers, engine/questions.ts) takes no amount: its second option asks about them one by one.
  if (q.kind === 'variable_income' && meaning === 'different_amount' && amount === null && mergedStreams(analysis, q).length < 2) {
    amount = i.freeText ? weeklyAmountFrom(i.freeText) : null;
    if (amount === null) return { ok: false, reason: 'need_amount', question: q };
  }

  const outcome = outcomeFor(analysis, q, meaning, amount, answerText);
  return {
    ok: true,
    question: { ...q, status: 'answered', answer: optionKey, answeredAt: i.at, ...(answerText ? { answerText } : {}) },
    rules: addRules(analysis.rules, outcome.rules),
    note: outcome.note,
  };
}

const IN_KINDS = new Set<QuestionKind>(['p2p_in', 'maybe_refund', 'variable_income', 'people_in']);

/**
 * The pay streams a MERGED variable_income question is about (subjectId 'ROOFOODS LTD+UBER BV'), or [] for an ordinary one. A subject that
 * is exactly one stream's key is never split, even if that key has a '+' in it. FAIL-SAFE: when the parts do not name at least two known
 * streams, nothing is treated as merged and the ordinary single-stream path runs (one pinned figure, never a guess for another payer).
 */
function mergedStreams(a: Analysis, q: Question): IncomeStream[] {
  if (q.kind !== 'variable_income' || a.incomes.some((s) => s.key === q.subjectId)) return [];
  const keys = q.subjectId.split('+');
  const streams = keys.map((k) => a.incomes.find((s) => s.key === k));
  return streams.length >= 2 && streams.every((s): s is IncomeStream => s !== undefined) ? streams : [];
}

/** The longest basket answer kept (task 10.4 reads it as a list). */
export const BASKET_ANSWER_MAX = 300;
/** A reply that says nothing about what they got ("no", "nothing", "dunno"): kept as no list. */
const NO_LIST = /^(?:no|nope|nah|n|nothing|nothing much|not much|dunno|don'?t know|not sure|no idea|can'?t remember|forgot|skip|pass|ok|okay|yes|yeah|yep)$/;
/** "stop asking about Tesco", "don't ask me that": an instruction, never a list (brain/knowledge.ts keeps the stop itself). */
const STOP_ASKING = /^(?:(?:please|pls|plz|ok|okay|can you|could you) )*(?:stop|quit|don'?t|do not|never|no more)\b.*\b(?:ask|asking|questions?)\b/;

/**
 * What a basket answer keeps for task 10.4: the usual items for "same as usual", the person's own words for anything else
 * (whitespace tidied, at most BASKET_ANSWER_MAX characters), or undefined when the words name nothing (no letters, or only
 * "no" / "nothing" / "dunno").
 */
function basketAnswerText(q: Question, meaning: string, text: string | undefined): string | undefined {
  if (meaning === 'same_as_usual') return q.basket?.usual?.length ? q.basket.usual.join(', ') : undefined;
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!/\p{L}/u.test(t)) return undefined;
  const said = normaliseText(t).replace(/[.!?,\s]+$/g, '');
  if (NO_LIST.test(said) || STOP_ASKING.test(said)) return undefined;
  return t.slice(0, BASKET_ANSWER_MAX);
}

function outcomeFor(a: Analysis, q: Question, meaning: string, amount: Pence | null, text?: string): Outcome {
  const key = q.subjectId;
  const obligation = a.obligations.find((o) => o.key === key);
  const income = a.incomes.find((s) => s.key === key);
  const direction: 'in' | 'out' = IN_KINDS.has(q.kind) || (q.kind === 'few_sightings' && income && !obligation) ? 'in' : 'out';
  const rule = (m: AnswerRule['meaning'], extra: Partial<AnswerRule> = {}, k = key): AnswerRule => ({ key: k, meaning: m, direction, ...extra });
  const name = obligation?.label ?? income?.label ?? key;

  switch (q.kind) {
    case 'p2p_in':
      if (meaning === 'income') return { rules: [rule('income')], note: `I'll count ${key} as income.` };
      if (meaning === 'payback') return { rules: [rule('payback')], note: `I won't count ${key} as income.` };
      return { rules: [rule('ignore')], note: `I won't count ${key} as income.` };

    case 'people_in': {
      // PEOPLE_MONEY_RULE (engine/income.ts): one rule under PEOPLE_MONEY_KEY; a yes plans on a quiet month of all of it together.
      const monthly = peopleMoneyMonthly(a.txns, a.incomes, a.asOf);
      return meaning === 'plan_with_it'
        ? { rules: [rule('income')], note: `I'll plan on about ${formatMoney(monthly)} a month from people.` }
        : { rules: [rule('ignore')], note: `I won't plan on money from people.` };
    }

    case 'p2p_out': {
      const amt = obligation ? formatMoney(obligation.amount) : 'that money';
      if (meaning === 'rent_or_bills') return { rules: [rule('rent')], note: `I'll keep setting ${amt} aside for ${key}.` };
      if (meaning === 'savings') return { rules: [rule('savings')], note: `I'll treat the ${amt} to ${key} as savings and keep it set aside.` };
      return { rules: [rule('bill')], note: `I'll keep setting ${amt} aside for ${key}.` };
    }

    case 'amount_changed': {
      const latest = obligation ? formatExact(obligation.amount) : 'the new price';
      return meaning === 'price_went_up'
        ? { rules: [rule('bill')], note: `I'll plan on ${name} at ${latest} from now on.` }
        : { rules: [rule('bill')], note: `I'll keep setting ${latest} aside for ${name} to be safe.` };
    }

    case 'maybe_refund': {
      const credit = a.txns.filter((t) => t.amount > 0 && t.type === 'card' && slugKey(normaliseKey(t)) === slugKey(key)).pop();
      const amt = credit ? formatMoney(credit.amount) : 'that credit';
      return meaning === 'refund'
        ? { rules: [rule('ignore')], note: `I won't count the ${amt} as income.` }
        : { rules: [rule('income')], note: `I'll count it, but one payment on its own won't change your week.` };
    }

    case 'variable_income': {
      const many = mergedStreams(a, q);
      if (many.length >= 2) {
        if (meaning !== 'accept_estimate') return { rules: [], note: `I'll ask about them one by one.` };
        // "Yes": each stream is pinned at the figure the question showed for it (the same pin as the single question), and only its own key.
        const said = many.map((s, n) => `${formatMoney(s.weeklyEstimate)}${n === 0 ? ' a week' : ''} from ${s.label.replace(/^(?:salary|wages|pay|money|payouts?) from /i, '')}`);
        return { rules: many.map((s) => rule('income', { weeklyEstimate: s.weeklyEstimate }, s.key)), note: `I'll plan on ${joinList(said)}.` };
      }
      const label = (income?.label ?? key).replace(/^(?:salary|wages|pay|money|payouts?) from /i, "");
      if (meaning === 'accept_estimate') {
        const w = income ? formatMoney(income.weeklyEstimate) : 'the quieter weeks';
        // Pin the figure they agreed to, so later re-estimates never move it silently.
        return { rules: [rule('income', income ? { weeklyEstimate: income.weeklyEstimate } : {})], note: `I'll plan on ${w} a week from ${label}.` };
      }
      const w = amount ?? 0;
      return { rules: [rule('income', { weeklyEstimate: w })], note: `I'll plan on ${formatMoney(w)} a week from ${label}.` };
    }

    case 'few_sightings': {
      if (meaning === 'regular') {
        return income && !obligation
          ? { rules: [rule('income')], note: `I'll treat ${key} as regular income.` }
          : { rules: [rule('bill')], note: `I'll treat ${name} as a regular payment and set it aside.` };
      }
      return { rules: [rule('one_off', { txnIds: oneOffIds(q) })], note: `I'll treat ${name} as a one-off and leave it out.` };
    }

    case 'missing_payment':
      return meaning === 'cancelled'
        ? { rules: [rule('ignore')], note: `I've stopped setting money aside for ${name}.` }
        : { rules: [rule('bill')], note: `I'll keep setting ${obligation ? formatExact(obligation.amount) : 'money'} aside for ${name}.` };

    case 'duplicate_sub': {
      const keys = q.subjectId.split('+');
      if (meaning === 'keep_both') {
        return { rules: keys.map((k) => rule('bill', {}, k)), note: `I'll keep counting both.` };
      }
      return { rules: [], note: `I'll keep setting money aside for both until a payment stops showing up.` };
    }

    case 'unknown_merchant': {
      const category = categoryOf(meaning);
      const t = debitsFor(a, key).reduce<Txn | undefined>((m, x) => (!m || x.date >= m.date ? x : m), undefined);
      return { rules: [rule('category', { category })], note: `I'll put ${t ? bankName(t) : key} under ${category}.` };
    }

    case 'own_or_spend': {
      // Only the transfers this question is about: payments out under the same TRANSFER_ANSWER_KEY (engine/moves.ts), never a
      // card purchase at a shop of a similar name ('TESCO STORES' is not 'TESCO BANK'). The answer's meaning ('own_account' or
      // 'spending') is read by engine/moves.ts alone, so it never turns a shop into a bill or savings.
      const latest = a.txns.filter((t) => t.amount < 0 && t.type !== 'card' && slugKey(transferKey(t)) === slugKey(key))
        .reduce<Txn | undefined>((m, x) => (!m || x.date >= m.date ? x : m), undefined);
      const what = latest ? `the ${formatMoney(-latest.amount)} to ${bankName(latest).replace(/^(?:TO|FROM)\s+/, '')}` : `the ${key} payment`;
      // Owner question 6: after "my own account" for a transfer the bank marks as own, say how to make these automatic.
      const tip = meaning === 'own' && latest && saysOwnMove(latest.description, latest.counterparty, true) && !a.rules?.some((r) => r.key === '__own_account_words__')
        ? ' Say "stop asking about own account transfers" and I\'ll count these as yours automatically.' : '';
      return meaning === 'own'
        ? { rules: [rule('own_account')], note: `I won't count ${what} as spending.${tip}` }
        : { rules: [rule('spending')], note: `I'll count ${what} as spending.` };
    }

    case 'large_one_off': {
      const big = debitsFor(a, key).reduce<Txn | undefined>((m, x) => (!m || x.amount < m.amount ? x : m), undefined);
      const what = big ? `the ${formatMoney(-big.amount)} ${big.type === 'card' ? 'at' : 'to'} ${bankName(big)}` : `the ${key} payment`;
      return meaning === 'one_off'
        ? { rules: [rule('one_off', { txnIds: oneOffIds(q, big) })], note: `I'll leave ${what} out of your usual spending.` }
        : { rules: [], note: `I'll treat ${big ? bankName(big) : key} as part of your usual spending.` };
    }

    // Task 10.2: a basket answer adds no rule and changes no figure (a habit is never a bill); the words are kept on the question
    // (answerText) for task 10.4 to price.
    case 'basket': {
      const shop = q.basket?.shop ?? 'the shop';
      const how = meaning === 'same_as_usual' && text ? 'usual' : text ? 'list' : 'nothing';
      return { rules: [], note: basketNoted({ shop, how }) };
    }

    // Task 11.4: the answer is kept on the question itself, for that one credit (or claim, or nudge): it adds NO rule, so it never
    // applies to another credit from the same payer. brain/splitPaid.ts settleSplits applies it to the share (and the figures) when the
    // plan is worked out again straight after this answer. A question whose record cannot be read marks nothing.
    case 'split_paid': {
      const ask = decodeSplitAsk(q.subjectId);
      return { rules: [], note: ask ? splitAnswerNote(ask, meaning === 'repayment') : '' };
    }
  }
}

/** The txns a one-off answer is about: the option's mark_one_off effect, else the biggest debit. */
function oneOffIds(q: Question, fallback?: Txn): string[] | undefined {
  for (const o of q.options) if (o.effect.type === 'mark_one_off' && o.effect.txnIds.length) return o.effect.txnIds;
  return fallback ? [fallback.id] : undefined;
}
