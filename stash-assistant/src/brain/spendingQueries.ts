// Read-only transaction questions. Figures and dates come from the analysed bank/cash
// records, never from a model's recollection of the conversation.
import type { Snapshot, UserState } from '../types';
import { inBank, namedBank } from './bankScope';
import { addDays, formatDayShort, weekStartOf } from '../clock';
import { formatExact } from '../money';
import { isPersonToPerson, merchantName } from '../engine/normalise';
import { obligationTxnIds } from '../engine/analyse';
import { normaliseText } from './rules';
import { periodIn, periodRange } from './askAnswers';
import { periodOf } from './askRead';

/** The name as the bank wrote it ("Costco") when it is the same name the records keep in capitals ("COSTCO"). */
function nameOf(x: Snapshot['analysis']['txns'][number]): string {
  const m = merchantName(x);
  const cp = x.counterparty?.trim();
  return cp && cp.toUpperCase().replace(/\s+/g, ' ') === m.toUpperCase().replace(/\s+/g, ' ').trim() ? cp : m;
}

/** "what was the biggest one", "which was the biggest", "and the biggest": no period of its own. */
const BIGGEST_FOLLOW = /^(?:and |so |ok |okay )?(?:(?:what(?:'s|s| was| is)|which was|which is|which one was) )?(?:my |the )?(?:biggest|largest|highest|most expensive)(?: single)?(?: one| thing| spend| payment| purchase)?(?: (?:in|of|from) (?:that|those|them|there|it)| then)?$/;
/** How far back (in their own texts, and in time) a follow-up may reach for the period it is about. */
const FOLLOW_TEXTS = 3;
const FOLLOW_MS = 15 * 60 * 1000;

/**
 * Live test, 3 Dec 2026: "what did i spend last month", "and the month before" (October), then "what was the biggest one" answered for
 * November. The period of the last question they asked that had one (read as it was read then, so "the month before" is October), when
 * it was one of their last FOLLOW_TEXTS texts and at most FOLLOW_MS ago. Null: none, so the follow-up is not answered here.
 */
function lastAskedRange(state: UserState, raw: string, snap: Snapshot): { from: string; to: string; words: string } | null {
  const inbox = [...(state.inbox ?? [])];
  if (String(inbox.at(-1)?.text ?? '').trim() === String(raw).trim()) inbox.pop();
  const newest = Date.parse(String(inbox.at(-1)?.at ?? ''));
  for (let i = inbox.length - 1; i >= Math.max(0, inbox.length - FOLLOW_TEXTS); i--) {
    const text = String(inbox[i].text ?? '');
    if (!periodOf(text)) continue;
    const at = Date.parse(String(inbox[i].at ?? ''));
    if (Number.isFinite(newest) && Number.isFinite(at) && newest - at > FOLLOW_MS) return null;
    const p = periodIn(text, { ...state, inbox: inbox.slice(0, i + 1) });
    if (!p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay'))) return null;
    const r = periodRange(p, snap);
    return r ? { from: r.from, to: r.to < snap.today ? r.to : snap.today, words: r.words } : null;
  }
  return null;
}

/**
 * Live check on the owner's account, 3 Dec 2026: with a model on, "what was the biggest one" was read by the model first (a follow-up
 * shape), which made it "my biggest spend last month" again. True when the text is that follow-up and the period it is about is known,
 * so the router answers it by code before any model reads it.
 */
export function biggestFollowUp(raw: string, snap: Snapshot, state: UserState): boolean {
  const t = normaliseText(raw).replace(/^(?:(?:please|stash|hey|hi)\s+|(?:can|could) you\s+|tell me\s+|show me\s+)+/, '').replace(/[?!.]+$/, '');
  return BIGGEST_FOLLOW.test(t) && !!lastAskedRange(state, raw, snap);
}

export function spendingQuery(raw: string, snap: Snapshot, state?: UserState): string | null {
  // Sol's live test, 30 Nov 2026: "what's the biggest thing I bought on chase this month" missed the shape and the model answered from one
  // week. A named bank is taken out of the question and only its payments count (brain/bankScope.ts).
  const scope = state ? namedBank(raw, state) : null;
  const fits = scope && state ? inBank(state, scope.bank) : () => true;
  const t = normaliseText(scope ? scope.rest : raw).replace(/^(?:(?:please|stash|hey|hi)\s+|(?:can|could) you\s+|tell me\s+|show me\s+)+/, '');
  const PERIOD = String.raw`(today|yesterday|this week|last week|this month|last month|ever|of all time|(?:in |over )?(?:the )?(?:last|past) \d{1,2} days)`;
  // (Gemini replies, 19 Nov 2026: "and the biggest thing that wasnt a bill?", "biggest spend apart from bills": the everyday biggest, which
  // this reply already is. Before, "bill" made it the bills due this week.)
  const NOT_BILL = String.raw`(?: (?:that|which) (?:wasn'?t|was not|isn'?t|is not|wasnt|isnt) (?:a )?bills?| (?:not counting|excluding|apart from|other than|besides|except|that's not|thats not) (?:the |my )?bills?| (?:that|which) (?:wasn'?t|wasnt|isn'?t|isnt) (?:rent|a bill or rent))?`;
  const match = t.replace(/[?!.]+$/, '').match(new RegExp(String.raw`^(?:and |so |ok |okay )?(?:(?:what(?:'s|s| was| is)|which was|which is) (?:my |the )?|my |the )?(?:biggest|largest|highest|most expensive)(?: single)? (?:expense|purchase|payment|transaction|spend|thing(?: i (?:bought|paid for|spent on))?)${NOT_BILL}(?: ${PERIOD})?${NOT_BILL}$`));
  // Second review (17 Nov 2026, finding 6d): "what were my top 5 spends this month", "my 5 biggest spends in the last 30 days".
  const top = match ? null : t.match(new RegExp(String.raw`^(?:what (?:were|are|was) )?(?:my |the )?(?:top (\d{1,2})|(\d{1,2}) (?:biggest|largest))(?: biggest| largest)? (?:spends|expenses|purchases|payments|transactions)(?: ${PERIOD})?$`));
  const kept = !match && !top && state && BIGGEST_FOLLOW.test(t.replace(/[?!.]+$/, '')) ? lastAskedRange(state, raw, snap) : null;
  if (!match && !top && !kept) return null;
  if (match && /\bthing$/.test(t.replace(/[?!.]+$/, ''))) return null; // ("biggest thing" alone says nothing about spending)
  const count = top ? Number(top[1] ?? top[2]) : 1;
  if (top && (count < 2 || count > 10)) return null;
  const rawPeriod = (match ? match[1] : top ? top[3] : undefined) ?? 'this month';
  const days = /(\d{1,2}) days$/.exec(rawPeriod);
  if (days && (Number(days[1]) < 1 || Number(days[1]) > 90)) return null;
  const period = kept ? kept.words : days ? `in the last ${Number(days[1])} days` : rawPeriod;
  const today = snap.today;
  let from = '0000-01-01';
  let until = today;
  if (days) from = addDays(today, -(Number(days[1]) - 1));
  if (period === 'today') from = today;
  if (period === 'yesterday') from = until = addDays(today, -1);
  if (period === 'this week') from = weekStartOf(today);
  if (period === 'last week') { until = addDays(weekStartOf(today), -1); from = addDays(until, -6); }
  if (period === 'this month') from = `${today.slice(0, 7)}-01`;
  if (period === 'last month') { until = addDays(`${today.slice(0, 7)}-01`, -1); from = `${until.slice(0, 7)}-01`; }
  if (kept) { from = kept.from; until = kept.to; }
  // Everyday spending only: bills (rent, council tax, subscriptions), savings and transfers between own accounts are left out, so the
  // answer is the Uber or the ASOS order, not the rent everyone already knows about. The biggest bill is said after it.
  const bills = obligationTxnIds(snap.analysis);
  const spend = snap.analysis.txns.filter((x) => fits(x) && x.date >= from && x.date <= until
    && x.amount < 0 && x.type !== 'transfer_own' && x.category !== 'Savings');
  // (Sol round 4: "my 3 biggest purchases" listed two £50 transfers to people. Purchases and things bought are never money sent to someone.)
  const bought = /\b(?:purchases?|bought|buy|buys|shopping)\b/.test(t);
  const rows = spend.filter((x) => !bills.has(x.id) && !(bought && isPersonToPerson(x)));
  const billRows = spend.filter((x) => bills.has(x.id)).sort((a, b) => a.amount - b.amount);
  rows.sort((a, b) => a.amount - b.amount || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const when = `${period === 'ever' || period === 'of all time' ? 'in your recorded history' : period}${scope ? ` on ${scope.label}` : ''}`;
  const biggest = rows[0];
  if (!biggest) return `I can't see any everyday spending ${when}.`;
  if (top) {
    const shown = rows.slice(0, count);
    const lines = shown.map((x, i) => `${i + 1}. ${formatExact(-x.amount)} ${isPersonToPerson(x) ? 'bank transfer' : 'at'}${isPersonToPerson(x) ? '' : ' '}${isPersonToPerson(x) ? '' : nameOf(x).replace(/[\r\n*_*`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'an unnamed payment'}, ${formatDayShort(x.date)}${x.pending ? ' (pending)' : ''}`);
    const head = shown.length < count ? `Your ${shown.length === 1 ? 'only spend' : `${shown.length} spends`} ${when} (bills not counted):` : `Your top ${count} spends ${when} (bills not counted):`;
    return `${head}\n${lines.join('\n')}`;
  }
  const name = nameOf(biggest).replace(/[\r\n*_*`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'an unnamed payment';
  const bill = billRows[0];
  const billLine = bill ? `\n\nBills aren't counted there. Your biggest bill was ${formatExact(-bill.amount)} to ${(nameOf(bill).replace(/[\r\n*_*`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70)) || 'a bill'}.` : '';
  return `Your biggest spend ${when} was ${formatExact(-biggest.amount)} at ${name} on ${formatDayShort(biggest.date)}${biggest.pending ? ' (pending)' : ''}.${billLine}`;
}
