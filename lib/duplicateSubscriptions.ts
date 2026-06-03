// lib/duplicateSubscriptions.ts
//
// Detects when a user appears to be paying for the SAME subscription more than
// once (two accounts, a forgotten duplicate sign-up, family + individual plan,
// etc.) so the app can flag the waste — "You're paying for Netflix twice".
//
// Works over any subscription-like list: the detected subscriptions from a bank
// import, or the user's saved recurring_payments / subscriptions rows. Pure +
// unit-tested. The bank-statement analyzer also does a transaction-level version
// (catching duplicates even when they'd otherwise be merged into one row).

export interface SubLike {
  name?: string | null;
  merchant?: string | null;
  amount: number; // per-charge amount (sign ignored)
  frequency?: string | null; // weekly | biweekly | monthly | yearly
}

export interface DuplicateSubscriptionGroup {
  service: string;
  count: number; // how many concurrent copies detected
  eachAmount: number; // representative per-charge amount
  monthlyWaste: number; // monthly cost of the redundant copies
  message: string;
}

const FREQ_TO_MONTHLY: Record<string, number> = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  monthly: 1,
  yearly: 1 / 12,
};

const STOP = /\b(ltd|inc|llc|limited|payment|subscription|recurring|autopay|auto|dd|gbp|usd|eur|com|co|uk|io|net|app|store)\b/g;

/** Reduce a merchant/subscription label to a stable brand key for grouping. */
export function normalizeService(label: string): string {
  return (label || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(STOP, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 2) // first ~2 tokens capture the brand ("netflix premium" -> "netflix premium")
    .join(' ')
    .trim();
}

function monthlyAmount(amount: number, frequency?: string | null): number {
  const f = (frequency || 'monthly').toLowerCase();
  return Math.abs(Number(amount) || 0) * (FREQ_TO_MONTHLY[f] ?? 1);
}

/**
 * Flag services with 2+ subscriptions of a similar amount (within 15%) — a
 * likely double subscription. Sorted by how much they'd save by cancelling.
 */
export function detectDuplicateSubscriptions(subs: SubLike[]): DuplicateSubscriptionGroup[] {
  const groups = new Map<string, SubLike[]>();
  for (const s of subs ?? []) {
    const label = (s?.name || s?.merchant || '').trim();
    const key = normalizeService(label);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(s);
    groups.set(key, list);
  }

  const out: DuplicateSubscriptionGroup[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    // Only a true "double" when copies look like the same plan (similar amount).
    const top = Math.max(...list.map((s) => Math.abs(Number(s.amount) || 0)));
    if (top <= 0) continue;
    const similar = list.filter((s) => Math.abs(Math.abs(Number(s.amount) || 0) - top) <= top * 0.15);
    if (similar.length < 2) continue;

    const service = (similar[0].name || similar[0].merchant || 'this service').trim();
    const each = Math.abs(Number(similar[0].amount) || 0);
    const monthlyWaste = Math.round(monthlyAmount(each, similar[0].frequency) * (similar.length - 1));
    out.push({
      service,
      count: similar.length,
      eachAmount: each,
      monthlyWaste,
      message: `You appear to be paying for ${service} ${similar.length}× — ${similar.length} separate charges of a similar amount. Cancelling the extra could save about ${monthlyWaste}/mo.`,
    });
  }
  return out.sort((a, b) => b.monthlyWaste - a.monthlyWaste);
}
