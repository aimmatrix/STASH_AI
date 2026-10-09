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
//
// Rows known only by the store that billed them ("APPLE.COM/BILL") are left
// out: four Apple charges are usually four different apps. Once the user says
// which app it is, that name is what gets compared (lib/storeBilledSubscription.ts).

import { serviceLabel } from './storeBilledSubscription';

export interface SubLike {
  name?: string | null;
  merchant?: string | null;
  amount: number; // per-charge amount (sign ignored)
  frequency?: string | null; // weekly | biweekly | monthly | yearly
  /**
   * Server-detected count of same-merchant charges that were merged into this
   * single row (analyze-bank-statement sets `duplicate_count`). When >= 2 the
   * user is paying for this service that many times even though it collapses to
   * one detected row, so detectDuplicateSubscriptions on the list alone can't
   * see it — collectImportDuplicates folds it back in.
   */
  duplicateCount?: number | null;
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
    const key = normalizeService(serviceLabel(s));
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

    const service = serviceLabel(similar[0]) || 'this service';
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

/** Upper bound on how many copies a single server duplicate_count can expand
 *  into — guards against a pathological value blowing up the pool. */
const MAX_DUPLICATE_COPIES = 24;

/**
 * Detect duplicate subscriptions for the bank-statement IMPORT flow, combining
 * three signals:
 *
 *   1. Two or more distinct rows of the same brand inside the imported batch
 *      (e.g. Gemini returns "Netflix" and "Netflix.com" separately).
 *   2. A row the server merged but flagged with duplicate_count >= 2 (the same
 *      merchant charged twice in one month collapses into one row). We expand
 *      such a row into that many pool entries so it is counted alongside any
 *      separate same-brand rows — a merged 2× plus a distinct 3rd row correctly
 *      reports 3×, not 2×.
 *   3. An imported service that the user ALREADY tracks as a separately-named
 *      subscription (so applying the import leaves them paying twice).
 *
 * `existing` rows that share an exact name/merchant with an imported row are
 * excluded — those MERGE on apply (the subscriptions write updates by merchant)
 * rather than creating a second copy, so flagging them would false-positive on
 * a re-import of the same statement.
 */
export function collectImportDuplicates(
  imported: SubLike[],
  existing: SubLike[] = [],
): DuplicateSubscriptionGroup[] {
  const importedKeys = new Set(
    (imported ?? [])
      .map((s) => (s?.name || s?.merchant || '').trim().toLowerCase())
      .filter(Boolean),
  );

  const pool: SubLike[] = [];
  // Expand each imported row by its server duplicate_count so merged
  // same-merchant copies are counted alongside any distinct same-brand rows.
  for (const s of imported ?? []) {
    const copies = Math.min(Math.max(1, Math.round(Number(s?.duplicateCount) || 1)), MAX_DUPLICATE_COPIES);
    for (let i = 0; i < copies; i++) pool.push(s);
  }
  for (const e of existing ?? []) {
    const exactKey = (e?.merchant || e?.name || '').trim().toLowerCase();
    if (exactKey && importedKeys.has(exactKey)) continue; // merges on apply
    pool.push(e);
  }

  return detectDuplicateSubscriptions(pool);
}
