// Read-only transaction questions. Figures and dates come from the analysed bank/cash
// records, never from a model's recollection of the conversation.
import type { Snapshot } from '../types';
import { addDays, formatDayShort, weekStartOf } from '../clock';
import { formatExact } from '../money';
import { merchantName } from '../engine/normalise';
import { obligationTxnIds } from '../engine/analyse';
import { normaliseText } from './rules';

export function spendingQuery(raw: string, snap: Snapshot): string | null {
  const t = normaliseText(raw).replace(/^(?:(?:please|stash|hey|hi)\s+|(?:can|could) you\s+|tell me\s+|show me\s+)+/, '');
  const match = t.match(/^(?:(?:what(?:'s|s| was| is)|which was|which is) (?:my |the )?|my |the )?(?:biggest|largest|highest|most expensive)(?: single)? (?:expense|purchase|payment|transaction|spend)(?: (today|yesterday|this week|last week|this month|last month|ever|of all time))?$/);
  if (!match) return null;
  const period = match[1] ?? 'this month';
  const today = snap.today;
  let from = '0000-01-01';
  let until = today;
  if (period === 'today') from = today;
  if (period === 'yesterday') from = until = addDays(today, -1);
  if (period === 'this week') from = weekStartOf(today);
  if (period === 'last week') { until = addDays(weekStartOf(today), -1); from = addDays(until, -6); }
  if (period === 'this month') from = `${today.slice(0, 7)}-01`;
  if (period === 'last month') { until = addDays(`${today.slice(0, 7)}-01`, -1); from = `${until.slice(0, 7)}-01`; }
  // Everyday spending only: bills (rent, council tax, subscriptions), savings and transfers between own accounts are left out, so the
  // answer is the Uber or the ASOS order, not the rent everyone already knows about. The biggest bill is said after it.
  const bills = obligationTxnIds(snap.analysis);
  const spend = snap.analysis.txns.filter((x) => x.date >= from && x.date <= until
    && x.amount < 0 && x.type !== 'transfer_own' && x.category !== 'Savings');
  const rows = spend.filter((x) => !bills.has(x.id));
  const billRows = spend.filter((x) => bills.has(x.id)).sort((a, b) => a.amount - b.amount);
  rows.sort((a, b) => a.amount - b.amount || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const when = period === 'ever' || period === 'of all time' ? 'in your recorded history' : period;
  const biggest = rows[0];
  if (!biggest) return `I can't see any everyday spending ${when}.`;
  const name = merchantName(biggest).replace(/[\r\n*_*`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'an unnamed payment';
  const bill = billRows[0];
  const billLine = bill ? `\n\nBills aren't counted there. Your biggest bill was ${formatExact(-bill.amount)} to ${(merchantName(bill).replace(/[\r\n*_*`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70)) || 'a bill'}.` : '';
  return `Your biggest spend ${when} was ${formatExact(-biggest.amount)} at ${name} on ${formatDayShort(biggest.date)}${biggest.pending ? ' (pending)' : ''}.${billLine}`;
}
