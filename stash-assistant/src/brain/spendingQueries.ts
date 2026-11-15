// Read-only transaction questions. Figures and dates come from the analysed bank/cash
// records, never from a model's recollection of the conversation.
import type { Snapshot } from '../types';
import { addDays, formatDayShort, weekStartOf } from '../clock';
import { formatExact } from '../money';
import { merchantName } from '../engine/normalise';
import { normaliseText } from './rules';

export function spendingQuery(raw: string, snap: Snapshot): string | null {
  const t = normaliseText(raw).replace(/^(?:(?:please|stash|hey|hi)\s+|(?:can|could) you\s+|tell me\s+|show me\s+)+/, '');
  const match = t.match(/^(?:(?:what(?:'s| was| is)|which was|which is) (?:my |the )?|my |the )?(?:biggest|largest|highest|most expensive)(?: single)? (?:expense|purchase|payment|transaction|spend)(?: (today|yesterday|this week|last week|this month|last month|ever|of all time))?$/);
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
  // Bills count as expenses here. Transfers between own accounts and savings don't.
  const rows = snap.analysis.txns.filter((x) => x.date >= from && x.date <= until
    && x.amount < 0 && x.type !== 'transfer_own' && x.category !== 'Savings');
  rows.sort((a, b) => a.amount - b.amount || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const when = period === 'ever' || period === 'of all time' ? 'in your recorded history' : period;
  const biggest = rows[0];
  if (!biggest) return `I can't see any expenses ${when}.`;
  const name = merchantName(biggest).replace(/[\r\n*_*`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'an unnamed payment';
  return `Your biggest expense ${when} was ${formatExact(-biggest.amount)} at ${name} on ${formatDayShort(biggest.date)}${biggest.pending ? ' (pending)' : ''}. This includes bills; savings and transfers between your own accounts are excluded.`;
}
