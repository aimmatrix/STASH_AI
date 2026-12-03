// Terra stress test (20 Nov 2026, FINDINGS.md section E): money questions Stash can answer got "I can't advise on that" or "I only help
// with money": "should i get a credit card", "what about klarna", "how do i get out of my overdraft", "my student loan comes in january
// how do i make it last", "i keep spending on uber eats how do i stop", "how do i make money fast" (which got "Here's how I got £187"),
// "should i get them or nah", "whats 15% of 84", "my parents give me 200 a month, does that count", and "explain like im 5" right after
// an answer (which saved a reply style instead of explaining).
//
// General, non-regulated guidance, written in copy/guidance.ts and chosen here by rules on the WHOLE text, with the person's own figures
// where they help (what is left this week, their weekly amount, what a habit cost this month). Never a product, lender, card or
// investment to pick: those stay the can't-advise line (rules.ts isAdviceAsk / ADVICE_RE, copy/replies.ts cantAdvise), which now says
// why. Rules only: nothing is saved, changed or sent to a model. FAIL-SAFE (a user's sentence): a text that is not plainly one of these
// is left exactly where it went before; "is it better to clear my credit card or my overdraft" is still advice.
import type { Pence, Snapshot, UserState } from '../types';
import { normaliseText, saveOrSpendAsk } from './rules';
import { exampleMinor, money, moneyLeft } from '../copy/format';
import { countryFor } from '../bank/countries';
import { privateModeOn } from '../lock/privateMode';
import { capByBalance } from '../engine/balanceCap';
import { balanceCapLine } from '../copy/balance';
import { runwayOn } from './runwayTurn';
import { diffDays } from '../clock';
import { guidanceAbroad, guidanceCopy as copy } from '../copy/guidance';

/**
 * R8-6 (23 Nov 2026): UK-only pointers (HMRC, StepChange, ISA limits, the Direct Debit Guarantee) go only to someone in the UK. Where they
 * live when they have said (profile.homeCountry), else where they bank (country, currency, phone), as the crisis reply decides it.
 */
function ukPerson(state: UserState): boolean {
  const home = state.profile.homeCountry?.toUpperCase();
  return (home && /^[A-Z]{2}$/.test(home) ? home : countryFor(state.profile)) === 'GB';
}
/** A guidance line by its key, the non-UK wording when there is one and they are not in the UK. */
const lineFor = (key: keyof typeof copy, uk: boolean): string => (!uk && guidanceAbroad[key]) || (copy[key] as string);

const MAX_WORDS = 30;
const LEAD = /^(?:hey|hi|hello|ok|okay|so|um|erm|stash|quick question|honestly|wait|sorry|but|and|also|btw|lol|right|hmm+|ugh|tbh)\s+/;
const TAIL = /\s+(?:please|pls|plz|though|tho|then|lol|haha|mate|bro|thanks|thx|tbh|x+)$/;

function plain(raw: string): string {
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEAD, '').replace(TAIL, '').trim();
  return t;
}

// ---------------------------------------------------------------------------
// Simple sums
// ---------------------------------------------------------------------------

const NUM = String.raw`([£$€]?\d[\d,]*(?:\.\d+)?)`;
const ASK = String.raw`(?:what(?:'s| is|s)|whats|calculate|work out|how much is|whats|tell me)`;
const PERCENT = new RegExp(String.raw`^(?:${ASK} )?(\d+(?:\.\d+)?) ?(?:%|percent|per cent) (of|off) ${NUM}$`);
const TIP = new RegExp(String.raw`^(?:${ASK} )?(?:a )?(\d+(?:\.\d+)?) ?(?:%|percent|per cent) tip (?:on|for) ${NUM}$`);
const OPS: Record<string, { sign: string; run: (a: number, b: number) => number | null }> = {
  plus: { sign: '+', run: (a, b) => a + b }, add: { sign: '+', run: (a, b) => a + b }, '+': { sign: '+', run: (a, b) => a + b },
  minus: { sign: '-', run: (a, b) => a - b }, '-': { sign: '-', run: (a, b) => a - b }, 'take away': { sign: '-', run: (a, b) => a - b },
  times: { sign: '×', run: (a, b) => a * b }, x: { sign: '×', run: (a, b) => a * b }, '*': { sign: '×', run: (a, b) => a * b }, 'multiplied by': { sign: '×', run: (a, b) => a * b },
  'divided by': { sign: '÷', run: (a, b) => (b === 0 ? null : a / b) }, '/': { sign: '÷', run: (a, b) => (b === 0 ? null : a / b) }, over: { sign: '÷', run: (a, b) => (b === 0 ? null : a / b) },
};
const OP = new RegExp(String.raw`^${ASK} ${NUM} ?(plus|add|\+|minus|take away|-|times|multiplied by|x|\*|divided by|over|/) ?${NUM}$`);

const toNum = (s: string): number => Number(s.replace(/[£$€,]/g, ''));
/** The currency sign typed with any of the figures, or null (then the answer is a plain number). */
const signOf = (...s: string[]): string | null => s.map((x) => /^[£$€]/.exec(x)?.[0]).find(Boolean) ?? null;
/** A figure to the penny: whole when it is whole, else two places, with the sign they typed. */
function shown(n: number, sign: string | null): string {
  const r = Math.round(n * 100) / 100;
  const body = Number.isInteger(r) ? r.toLocaleString('en-GB') : r.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sign ? `${r < 0 ? '-' : ''}${sign}${body.replace(/^-/, '')}` : body;
}

function sumReply(raw: string): string | null {
  // The text as typed (normaliseText drops + and *), lower case, with an end "?" or "=" taken off.
  const t = String(raw ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/[?!=.]+$/, '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60) return null;
  const tip = TIP.exec(t);
  if (tip) {
    const pct = Number(tip[1]); const of = toNum(tip[2]); const m = signOf(tip[2]) ?? '£';
    if (!(of > 0) || !(pct > 0) || pct > 100) return null;
    const add = (of * pct) / 100;
    return copy.tip(tip[1], shown(of, m), shown(add, m), shown(of + add, m));
  }
  const p = PERCENT.exec(t);
  if (p) {
    const pct = Number(p[1]); const of = toNum(p[3]); const m = signOf(p[3]);
    if (!(of >= 0) || !(pct >= 0) || pct > 1000) return null;
    const part = (of * pct) / 100;
    if (p[2] === 'off') return pct > 100 ? null : copy.percentOff(p[1], shown(of, m), shown(of - part, m), shown(part, m));
    return copy.percentOf(p[1], shown(of, m), shown(part, m));
  }
  const o = OP.exec(t);
  if (o) {
    const op = OPS[o[2]];
    const a = toNum(o[1]); const b = toNum(o[3]);
    if (!op || !Number.isFinite(a) || !Number.isFinite(b)) return null;
    const r = op.run(a, b);
    if (r === null || !Number.isFinite(r)) return null;
    const m = signOf(o[1], o[3]);
    return copy.sum(shown(a, m), op.sign, shown(b, m), shown(r, m));
  }
  return null;
}

// ---------------------------------------------------------------------------
// General guidance
// ---------------------------------------------------------------------------

const CREDIT_CARD = new RegExp([
  String.raw`^(?:should i|shall i|do i need to|is it worth|is it a good idea to|would it be smart to) (?:get|getting|apply for|applying for|open|opening) (?:a |my first |an |one )?credit card$`,
  String.raw`^(?:are|is) (?:a |getting a )?credit cards? (?:good|bad|worth it|a good idea|a bad idea|safe|smart)$`,
  String.raw`^how do(?:es)? (?:a )?credit cards? work$`,
  String.raw`^what(?:'s| is|s) a credit card$`,
  String.raw`^(?:what about|thoughts on|and) (?:a |getting a )?credit cards?$`,
].join('|'));

const BNPL_NAMES: Record<string, string> = { klarna: 'Klarna', clearpay: 'Clearpay', laybuy: 'Laybuy', 'paypal pay in 3': 'PayPal Pay in 3', 'pay in 3': 'Pay in 3', 'buy now pay later': 'Buy now, pay later', bnpl: 'Buy now, pay later', zilch: 'Zilch' };
const BNPL = /^(?:what about|whats|what is|what's|how does|how do|is|are|should i use|should i get|thoughts on|is it ok to use|is it bad to use|can i use|is using|and|tell me about)? ?(klarna|clearpay|laybuy|zilch|paypal pay in 3|pay in 3|buy now pay later|bnpl)(?: work| bad| good| safe| ok| okay| worth it| a good idea| a bad idea| for this| for it| then)?$/;

const OVERDRAFT = new RegExp([
  String.raw`^how (?:do|can|could|should|would) i (?:get out of|clear|pay off|pay back|get rid of|stop using|get off|reduce|stop going into|get myself out of) (?:my |the |an |this )?(?:arranged |unarranged )?overdraft(?: fast| faster| quick| quickly| for good)?$`,
  String.raw`^(?:help me |tips (?:to|for|on) )?(?:get|getting) out of (?:my |the |an )?overdraft$`,
  String.raw`^how (?:do|can) i stop (?:being overdrawn|living in my overdraft|using my overdraft)$`,
].join('|'));

/**
 * Terra round 6 (G1): "is it bad to use my overdraft", "is being in my overdraft ok", "are overdrafts bad": how using one works and what it
 * costs, for anyone. Not a pick and not a should ("should i use my overdraft" stays the can't-advise line); getting out of one is OVERDRAFT.
 */
const OD = String.raw`(?:my |an |the |your |me )?(?:arranged |unarranged )?overdraft`;
const OD_JUDGE = String.raw`(?:bad|that bad|so bad|ok|okay|alright|fine|safe|risky|expensive|costly|dear|dangerous|a bad idea|a good idea|bad for me|bad for my credit(?: score)?)`;
const OD_USE = String.raw`(?:use|using|be in|being in|go into|going into|dip into|dipping into|live in|living in|rely on|relying on|stay in|staying in|go overdrawn|going overdrawn|be overdrawn|being overdrawn)`;
const OD_WHEN = String.raw`(?: a lot| sometimes| every month| each month| all the time| now and then| for a bit| for a few days| till payday| until payday| this month)?`;
const OVERDRAFT_USE = new RegExp([
  String.raw`^(?:is it|is it really|would it be|it is) ${OD_JUDGE} (?:to |if i )?${OD_USE}(?: into| in| on)? ?(?:${OD})?${OD_WHEN}$`,
  String.raw`^(?:is|are) (?:using |being in |living in )?${OD}s? ${OD_JUDGE}${OD_WHEN}$`,
  String.raw`^how (?:bad|expensive|costly) (?:is|are) (?:using |being in )?${OD}s?${OD_WHEN}$`,
  String.raw`^(?:is|are) ${OD_USE} (?:${OD})s? ${OD_JUDGE}$`,
].join('|'));

const LAST = /\b(?:make|making) (?:it|my money|this|that|the money|my loan|my student loan|the loan|my cash|my wages|my pay|it all|what i have|what ive got|my budget) last\b|\b(?:stretch|spread) (?:it|my money|my loan|my student loan|the loan|what i have)(?: out)?\b/;
const LAST_ASK = /\b(?:how|help|tips?|ways?|best way|can you)\b/;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RE = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b/;

const MAKE_MONEY = new RegExp([
  String.raw`^(?:how (?:do|can|could|would) i|ways to|best way to|how to|how can i quickly|what can i do to|any ideas (?:on how )?to|how do people) (?:make|earn|get) (?:some |a bit of |a little )?(?:extra |more |quick |fast |side )?(?:money|cash|income|dosh|quid)(?: fast| quick| quickly| on the side| online| as a student| from home| this week| this month| asap)?$`,
  String.raw`^(?:i )?(?:need|wanna|want to) (?:make |earn |get )?(?:some )?(?:extra |more |quick )?(?:money|cash) (?:fast|quick|quickly|asap)$`,
  String.raw`^(?:side hustle|side hustles|side job|side jobs)(?: ideas)?$`,
].join('|'));

/** A habit they want to stop: the ask, and a spending word somewhere in it (never "how do i stop the daily texts"). */
const HABIT_ASK = /\b(?:how (?:do|can|could|would) i|help me|tips (?:to|for|on)|how to|ways to|i need to|i want to|i wanna) (?:stop|cut (?:down|back)|spend less|quit|stop spending|stop ordering|stop buying|break)\b/;
const HABIT_SPEND = /\b(?:spending|spend|spent|ordering|order|buying|takeaways?|deliveries|uber eats|deliveroo|just eat|impulse|online shopping|habit)\b/;
const HABIT_THING = [
  /\b(?:spending|spend|spent) (?:so much |too much |loads |a lot |all my money |money |my money )?on ([a-z][a-z' &]{1,24}?)(?= how\b| and\b| but\b| so\b| i\b| help\b| every\b| all the time\b| constantly\b| lol\b|$)/,
  /\b(?:ordering|order) (?:from |on )?([a-z][a-z' &]{1,24}?)(?= how\b| and\b| but\b| so\b| i\b| help\b| every\b| all the time\b| constantly\b| lol\b|$)/,
  /\b(?:cut (?:down|back) on|spend less on|stop (?:spending (?:so much )?on|ordering|buying)) ([a-z][a-z' &]{1,24})$/,
];

const DECIDE = new RegExp([
  String.raw`^(?:should i|shall i|do i) (?:get|buy|go for|order|grab|treat myself to) (?:it|them|those|these|one|that|this|em|'em)(?: or (?:not|nah|no|what|nah))?$`,
  String.raw`^(?:get|buy) (?:it|them) or (?:not|nah)$`,
  String.raw`^(?:is it|are they) worth (?:it|getting|buying)$`,
].join('|'));

const GIVER = String.raw`(?:my )?(?:parents?|mum|mom|dad|mam|nan|nana|gran|granny|grandma|grandad|grandparents|family|boyfriend|girlfriend|partner|aunt|auntie|uncle|step ?dad|step ?mum)`;
const ALLOWANCE = new RegExp(String.raw`^${GIVER} (?:give|gives|send|sends|pay|pays|transfer|transfers|put|puts|top up|tops up|give me|send me)(?: me)?\b.*\b(?:does (?:that|it|this) count|is (?:that|it|this) counted|do you count (?:that|it|this)|will (?:that|it|this) count|should (?:that|it|this) count|does (?:that|it|this) go in|is (?:that|it|this) included|is (?:that|it|this) in (?:it|there|my budget|my weekly amount))$`);

const ELI5 = new RegExp([
  String.raw`^(?:can you |could you |now |ok )?(?:explain|say|put) (?:it |that |this )?(?:again )?(?:like (?:i'?m|im|i am) (?:5|five|a (?:kid|child|baby|5 year old))|simply|more simply|simpler|in simple (?:words|terms)|in plain english|for dummies)$`,
  String.raw`^(?:eli5|explain like (?:i'?m|im) (?:5|five)|dumb it down|simpler|simpler please|in simple words|say it simpler|make it simpler|in english)$`,
].join('|'));
/** How recent the question before "explain like im 5" must be. */
const ELI5_WINDOW_MS = 30 * 60 * 1000;

interface Figures { on: boolean; left: string | null; weekly: string | null; /** The money in their current accounts, when it lowered `left`. */ cap?: Pence }

function figuresFor(state: UserState, snap: Snapshot): Figures {
  // No figures in private mode, or before any money in is known (no bank, or nothing read yet).
  const on = !privateModeOn(state) && snap.plan.incomeWeekly > 0;
  if (!on) return { on, left: null, weekly: null };
  // Live, 3 Dec 2026: "You've got £485 left this week" with £37.83 in the bank. The same balance cap as "what can I spend today".
  const capped = capByBalance(state, snap.day);
  const left = capped.day.remainingWeek > 0 ? moneyLeft(capped.day.remainingWeek) : null;
  return { on, left, weekly: snap.plan.budget > 0 ? money(snap.plan.budget) : null, ...(left && capped.cap !== undefined ? { cap: capped.cap } : {}) };
}

/** A reply that says what is left this week: when the balance held that figure down it says so, as "what can I spend today" does. */
function kept(text: string, f: Figures): string {
  return f.left && f.cap !== undefined ? `${text}\n${balanceCapLine(f.cap)}` : text;
}

function monthStart(today: string): string { return `${today.slice(0, 7)}-01`; }

function habitReply(t: string, snap: Snapshot, f: Figures): string | null {
  if (!HABIT_ASK.test(t) || !HABIT_SPEND.test(t)) return null;
  let thing: string | undefined;
  for (const re of HABIT_THING) { const m = re.exec(t); if (m) { thing = m[1].trim(); break; } }
  if (!thing || /^(?:it|that|this|them|stuff|things|food|rubbish|crap|everything|nothing|money)$/.test(thing)) return copy.HABIT_GENERIC;
  const key = thing.replace(/[^a-z]/g, '');
  const from = monthStart(snap.today);
  let spent = 0;
  if (f.on && key.length >= 3) {
    for (const x of snap.analysis.txns) {
      if (x.amount >= 0 || x.date < from || x.date > snap.today) continue;
      const d = `${x.description} ${x.counterparty ?? ''}`.toLowerCase().replace(/[^a-z]/g, '');
      if (d.includes(key)) spent += -x.amount;
    }
  }
  const name = thing.split(' ').map((w) => (w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ');
  return copy.habit(name, spent > 0 ? money(spent) : null);
}

function makeLastReply(t: string, snap: Snapshot, f: Figures): string | null {
  if (!LAST.test(t) || !LAST_ASK.test(t)) return null;
  const mm = MONTH_RE.exec(t);
  let weeks: number | null = null;
  let when: string | null = null;
  if (mm) {
    const idx = MONTHS.findIndex((m) => m.startsWith(mm[1].slice(0, 3)));
    if (idx >= 0) {
      const [y, mo] = snap.today.split('-').map(Number);
      const year = idx + 1 > mo ? y : y + 1;
      const target = `${year}-${String(idx + 1).padStart(2, '0')}-01`;
      const days = diffDays(snap.today as never, target as never);
      if (days > 0 && days <= 400) { weeks = Math.max(1, Math.ceil(days / 7)); when = MONTHS[idx].charAt(0).toUpperCase() + MONTHS[idx].slice(1); }
    }
  }
  return kept(copy.makeLast(f.weekly, f.left, weeks, when, runwayOn()), f);
}

function allowanceReply(t: string, snap: Snapshot): string | null {
  if (!ALLOWANCE.test(t)) return null;
  const s = snap.analysis.incomes.find((i) => i.counted && (i.kind === 'allowance' || i.kind === 'person'));
  if (!s || s.weeklyEstimate <= 0) return copy.ALLOWANCE_NOT_SEEN;
  const from = s.label.replace(/^(?:money|allowance|payments?|transfers?|income) from /i, '');
  return copy.allowanceCounted(money(s.weeklyEstimate), from);
}

/** "explain like im 5" right after a question Stash answered: the same thing, simply. Null when nothing was just asked (the style is saved, as before). */
function eli5Reply(t: string, state: UserState, snap: Snapshot, now: Date, f: Figures): string | null {
  if (!ELI5.test(t)) return null;
  const inbox = state.inbox;
  const last = inbox[inbox.length - 1];
  const prev = last && plain(last.text) === t ? inbox[inbox.length - 2] : last;
  if (!prev || !prev.text.trim() || now.getTime() - Date.parse(prev.at) > ELI5_WINDOW_MS) return null;
  const answered = state.outbox.filter((m) => m.at >= prev.at);
  if (answered.length === 0) return null;
  const said = `${plain(prev.text)} ${answered.map((m) => m.text.toLowerCase()).join(' ')}`;
  const ask = plain(prev.text);
  const about = (re: RegExp) => re.test(ask) || (!/\b(?:overdraft|credit|klarna|clearpay|bnpl|interest|budget|sav)/.test(ask) && re.test(said));
  if (about(/\bklarna|clearpay|laybuy|buy now pay later|bnpl|pay in 3\b/)) return copy.ELI5_BNPL;
  if (about(/\boverdra(?:ft|wn)\b/)) return copy.ELI5_OVERDRAFT;
  if (about(/\bcredit cards?\b/)) return copy.ELI5_CREDIT_CARD;
  if (about(/\bcredit (?:score|rating|file)\b/)) return copy.ELI5_CREDIT_SCORE;
  if (about(/\binterest\b/)) return copy.ELI5_INTEREST;
  if (about(/\bbudget|weekly amount|how (?:did|do) you work|how i got|worked out|set aside|cushion|what can i spend|how does (?:it|this|stash) work\b/)) {
    const p = snap.plan;
    if (!f.on || p.budget <= 0) return copy.ELI5_BUDGET_PLAIN;
    return copy.eli5Budget(money(p.incomeWeekly), money(p.obligationsWeekly), money(p.buffer), p.goalsWeekly > 0 ? money(p.goalsWeekly) : null, money(p.budget));
  }
  if (about(/\bsav(?:e|ing|ings)\b/)) return copy.ELI5_SAVINGS;
  return copy.ELI5_FALLBACK;
}

// ---------------------------------------------------------------------------
// Terra round 3 (S1, S2): definitions, save or spend, putting aside for tax
// ---------------------------------------------------------------------------

/** The terms defined, longest first so "compound interest" wins over "interest". Each: the words, and its line. */
const TERMS: [RegExp, keyof typeof copy][] = [
  [/(?:lifetime isa|lisa)/, 'DEFINE_LISA'],
  [/(?:(?:a |an )?(?:cash |stocks and shares |stocks & shares )?isa|individual savings account)/, 'DEFINE_ISA'],
  [/compound(?:ing)? interest/, 'DEFINE_COMPOUND'],
  [/(?:an? )?apr/, 'DEFINE_APR'],
  [/(?:an? )?aer/, 'DEFINE_AER'],
  [/(?:(?:a |an |my |the )?)(?:interest|interest rates?)/, 'DEFINE_INTEREST'],
  [/(?:an? |my |the )?(?:arranged |unarranged )?overdraft/, 'DEFINE_OVERDRAFT'],
  [/(?:a |my |the )?credit (?:score|rating|file)/, 'DEFINE_CREDIT_SCORE'],
  [/(?:a |the )?direct debits?/, 'DEFINE_DIRECT_DEBIT'],
  [/(?:a |the |my )?debit cards?/, 'DEFINE_DEBIT_CARD'],
  [/(?:a |the )?standing orders?/, 'DEFINE_STANDING_ORDER'],
  [/inflation/, 'DEFINE_INFLATION'],
  [/(?:national insurance|ni)/, 'DEFINE_NI'],
  [/(?:a |the )?(?:workplace )?pension/, 'DEFINE_PENSION'],
];
const DEFINE_HEAD = String.raw`(?:what(?:'s| is|s)|whats|wats|wots?|wat is|wot is|what are|whats an?|define|explain|meaning of|whats the meaning of|what's the meaning of|tell me what|what exactly is|whats? actually|wtf is|so what is|what even is|whats even)`;
const DEFINE_TAIL = String.raw`(?: then| exactly| actually| again| even| mean| means| stand for| stands for| is| are| all about| about| in simple terms| simply| like)*`;

/**
 * Terra round 4 (H6): two terms asked about together ("what's the difference between a debit and credit card", "debit vs credit card",
 * "is a direct debit the same as a standing order", "apr or aer what's the difference"). Each pair by its two words, either order.
 */
const PAIRS: [RegExp, RegExp, keyof typeof copy][] = [
  [/debit(?: cards?)?/, /credit(?: cards?)?/, 'DEFINE_DEBIT_VS_CREDIT'],
  [/direct debits?/, /standing orders?/, 'DEFINE_DD_VS_SO'],
  [/apr/, /aer/, 'DEFINE_APR_VS_AER'],
  [/(?:cash |normal |regular |an? )?isas?/, /(?:lifetime isas?|lisas?)/, 'DEFINE_ISA_VS_LISA'],
];
const ART = '(?:(?:an?|the|my) )?';
function pairReply(t: string, uk: boolean): string | null {
  for (const [a, b, key] of PAIRS) {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const both = `${ART}(?:${x.source})(?: cards?)? (?:and|vs|versus|v|or|compared to|compared with) ${ART}(?:${y.source})`;
      const shapes = [
        new RegExp(`^(?:what(?:'s| is|s)|whats|wats|wots|explain|tell me|so what(?:'s| is)) (?:the )?(?:difference|diff|differences) (?:between|of|with) ${both}(?: is| are| then| exactly| actually)*$`),
        new RegExp(`^(?:the )?(?:difference|diff) (?:between )?${both}$`),
        new RegExp(`^${both}(?: (?:what(?:'s| is|s)|whats) the (?:difference|diff))?$`),
        new RegExp(`^(?:how is|how's|hows|how does) ${ART}(?:${x.source}) (?:different (?:from|to)|differ from|compare (?:to|with)) ${ART}(?:${y.source})$`),
        new RegExp(`^(?:is|are) ${ART}(?:${x.source}) (?:the same as|like|different (?:from|to)) ${ART}(?:${y.source})$`),
      ];
      if (shapes.some((re) => re.test(t))) return lineFor(key, uk);
    }
  }
  return null;
}

/** "whats an isa", "what's interest", "what does APR mean", "explain overdrafts", "isa meaning". Null for anything else (a pick stays advice). */
function definitionReply(t: string, uk: boolean): string | null {
  const pair = pairReply(t, uk);
  if (pair) return pair;
  for (const [term, key] of TERMS) {
    const word = term.source;
    const shapes = [
      new RegExp(String.raw`^${DEFINE_HEAD} (?:an? |the )?(?:${word})s?${DEFINE_TAIL}$`),
      new RegExp(String.raw`^what (?:does|do|is) (?:an? |the )?(?:${word})s?(?: actually| even| exactly)? (?:mean|stand for|do)$`),
      new RegExp(String.raw`^(?:${word})s?(?: meaning| definition| means what| is what| explained)$`),
      new RegExp(String.raw`^(?:can you |could you |pls |please )?(?:explain|tell me about|tell me what) (?:an? |the )?(?:${word})s?(?: is| are| means| simply| in simple terms)*$`),
    ];
    if (shapes.some((re) => re.test(t))) return lineFor(key, uk);
  }
  return null;
}

const TAX_ASIDE = /^(?:how much|what) (?:\w+ )?(?:should|do|shall|would|must) i (?:need to )?(?:put|set|keep|save|stash|put by|hold) (?:away |aside |back |by )?(?:(?:for|towards) (?:my |the )?(?:tax|taxes|tax bill|self assessment|hmrc)|(?:my )?(?:tax|taxes))(?: bill)?(?: each month| a month| every month| a week| each week| from (?:each|every) job| from my jobs?)?$|^how much tax (?:should|do) i (?:put|set|keep|save) (?:away|aside|back|by)\b.*$|^(?:how much|what %|what percent(?:age)?) (?:of (?:my |what i )?(?:earn|make|earnings|income|pay) )?(?:should|do) i (?:save|put aside|set aside|put away|keep) for (?:tax|taxes)$/;

/**
 * The written guidance for this text, or null when it is not one of these questions. Reads only. `snapFor` works the week out, and is
 * called only once a reader has matched (refresh is not free).
 */
export function guidanceReply(state: UserState, raw: string, now: Date, snapFor: () => Snapshot): string | null {
  const sum = sumReply(raw);
  if (sum) return sum;
  const t = plain(raw);
  if (!t || t.split(' ').length > MAX_WORDS) return null;
  const f = (): Figures => figuresFor(state, snapFor());
  if (CREDIT_CARD.test(t)) { const fig = f(); return kept(`${copy.CREDIT_CARD} ${fig.left ? copy.creditCardFit(fig.left) : copy.CREDIT_CARD_FIT_PLAIN}`, fig); }
  const bnpl = BNPL.exec(t);
  // R4-16 / R8-5: the example payment in their own currency (three of £40 on a pound account, as before; never "three payments of ₦40").
  const part = exampleMinor(4000, 'lunch');
  if (bnpl) return `${copy.bnpl(BNPL_NAMES[bnpl[1]] ?? 'Buy now, pay later')} ${copy.bnplStillSpending(money(part), money(part * 3))}`;
  const uk = ukPerson(state);
  if (OVERDRAFT.test(t)) { const fig = f(); return kept(copy.overdraft(fig.left, uk), fig); }
  if (OVERDRAFT_USE.test(t)) { const fig = f(); return kept(copy.overdraftUse(fig.left), fig); }
  if (MAKE_MONEY.test(t)) return copy.MAKE_MONEY;
  if (DECIDE.test(t)) { const fig = f(); return kept(copy.decide(fig.left), fig); }
  if (ELI5.test(t)) return eli5Reply(t, state, snapFor(), now, f());
  if (ALLOWANCE.test(t)) return allowanceReply(t, snapFor());
  if (LAST.test(t) && LAST_ASK.test(t)) return makeLastReply(t, snapFor(), f());
  if (HABIT_ASK.test(t) && HABIT_SPEND.test(t)) return habitReply(t, snapFor(), f());
  // Terra round 3 (S1, S2): a definition, save or spend, putting aside for tax.
  const define = definitionReply(t, uk);
  if (define) return define;
  if (saveOrSpendAsk(t) && t.split(' ').length <= 16 && !/\d/.test(t)) { const fig = f(); return kept(copy.saveOrSpend(fig.left), fig); }
  if (TAX_ASIDE.test(t)) return uk ? copy.TAX_SET_ASIDE : copy.taxSetAsideAbroad();
  return null;
}
