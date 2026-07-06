/**
 * lib/bnpl.ts — PURE utilities for Buy Now, Pay Later (BNPL) rows.
 *
 * No IO, no React, no side-effects. Testable in isolation.
 * Added 2026-06-23 (Feature H-B).
 */

import { roundMoney } from '../constants/Currencies';

/**
 * Returns true if a BNPL payment is due within `days` calendar days of `nowISO`.
 *
 * @param nextBillingISO  ISO-8601 date string of next due date (e.g. "2026-07-01")
 * @param nowISO          ISO-8601 date string representing "now" (e.g. "2026-06-23")
 * @param days            Lookahead window in days (default 7)
 */
export function isBnplDueSoon(
  nextBillingISO: string,
  nowISO: string,
  days = 7,
): boolean {
  const due = new Date(nextBillingISO);
  const now = new Date(nowISO);

  // Normalise both to midnight UTC to avoid off-by-one from time components.
  due.setUTCHours(0, 0, 0, 0);
  now.setUTCHours(0, 0, 0, 0);

  const diffMs = due.getTime() - now.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  // Due today (diffDays === 0) through `days` days ahead; overdue excluded
  // (diffDays < 0) — callers can render overdue rows separately if needed.
  return diffDays >= 0 && diffDays <= days;
}

/**
 * Formats a human-readable BNPL badge label.
 *
 * Examples:
 *   formatBnplBadge("Klarna")    → "BNPL · Klarna"
 *   formatBnplBadge("")          → "BNPL"
 *   formatBnplBadge(null)        → "BNPL"
 *   formatBnplBadge(undefined)   → "BNPL"
 */
export function formatBnplBadge(provider?: string | null): string {
  const trimmed = provider?.trim();
  return trimmed ? `BNPL · ${trimmed}` : 'BNPL';
}

// ─── Installment plans ────────────────────────────────────────────────────────
// A BNPL subscription is a FINITE plan: `count` installments of `perInstallment`
// charged every `cycle`. Progress is tracked by `paid` (0..count). When paid
// reaches count the plan is complete and the caller deactivates the row
// (is_active=false) so it leaves the active subscriptions list.

export type BnplCycle = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

/** Per-installment amount for a total spread over `count` payments (currency minor-unit rounded, never negative). */
export function installmentAmount(total: number, count: number, currencyCode = 'GBP'): number {
  const n = Math.floor(count || 0);
  if (n <= 0) return 0;
  return roundMoney(Math.max(0, total || 0) / n, currencyCode);
}

/** Total cost of a plan of `count` payments of `perInstallment` (currency minor-unit rounded). */
export function planTotal(perInstallment: number, count: number, currencyCode = 'GBP'): number {
  return roundMoney(Math.max(0, perInstallment || 0) * Math.max(0, Math.floor(count || 0)), currencyCode);
}

/**
 * Resolve the total a BNPL plan will actually repay.
 *
 * Interest-bearing plans don't reduce to a clean `perInstallment × count`
 * (a £200 buy at 4 × £55 repays £220), so the user can type the real total
 * their provider quoted. When `totalOverride` is a positive number that figure
 * wins; otherwise the total is the simple per-installment sum. NaN/blank/≤0
 * overrides fall back to the sum, so callers can pass a raw parse result.
 */
export function resolveBnplTotal(
  perInstallment: number,
  count: number,
  totalOverride?: number | null,
  currencyCode = 'GBP',
): number {
  const override =
    totalOverride != null && Number.isFinite(totalOverride) && totalOverride > 0
      ? roundMoney(totalOverride, currencyCode)
      : 0;
  return override > 0 ? override : planTotal(perInstallment, count, currencyCode);
}

/**
 * How much `total` exceeds the plain `perInstallment × count` sum — i.e. the
 * interest/fees a user surfaces by entering a higher total than the bare
 * installments imply. Never negative (a promo total below the sum reports 0).
 */
export function bnplExtraOverSimpleSum(
  perInstallment: number,
  count: number,
  total: number,
  currencyCode = 'GBP',
): number {
  return roundMoney(Math.max(0, (total || 0) - planTotal(perInstallment, count, currencyCode)), currencyCode);
}

export interface BnplProgress {
  paidCount: number;
  totalCount: number;
  remainingCount: number;
  perInstallment: number;
  paidAmount: number;
  totalAmount: number;
  remainingAmount: number;
  /** 0..1 share of installments paid. */
  fraction: number;
  isComplete: boolean;
}

/**
 * Derive display progress for a BNPL plan. `total` overrides the derived
 * perInstallment * count when supplied (e.g. a stored total with rounding).
 */
export function bnplProgress(input: {
  paid: number;
  count: number;
  perInstallment: number;
  total?: number | null;
  currencyCode?: string;
}): BnplProgress {
  const currencyCode = input.currencyCode ?? 'GBP';
  const totalCount = Math.max(0, Math.floor(input.count || 0));
  const paidCount = Math.max(0, Math.min(totalCount, Math.floor(input.paid || 0)));
  const perInstallment = Math.max(0, input.perInstallment || 0);
  const totalAmount = input.total != null && input.total > 0
    ? roundMoney(input.total, currencyCode)
    : planTotal(perInstallment, totalCount, currencyCode);
  const paidAmount = roundMoney(perInstallment * paidCount, currencyCode);
  return {
    paidCount,
    totalCount,
    remainingCount: Math.max(0, totalCount - paidCount),
    perInstallment,
    paidAmount,
    totalAmount,
    remainingAmount: roundMoney(Math.max(0, totalAmount - paidAmount), currencyCode),
    fraction: totalCount > 0 ? paidCount / totalCount : 0,
    isComplete: totalCount > 0 && paidCount >= totalCount,
  };
}

/** Human "k of n paid" label. */
export function bnplCountLabel(paid: number, count: number): string {
  const totalCount = Math.max(0, Math.floor(count || 0));
  const paidCount = Math.max(0, Math.min(totalCount, Math.floor(paid || 0)));
  return `${paidCount} of ${totalCount} paid`;
}

/**
 * Advance a due date by one billing cycle. Pure mirror of
 * subscriptionBilling.getNextCycleDate so this module stays IO-free (importing
 * that file would pull supabase into a unit-tested module).
 */
export function advanceCycle(fromISO: string, cycle: BnplCycle, billingDay: number): string {
  const next = new Date(fromISO);
  if (cycle === 'weekly') {
    next.setDate(next.getDate() + 7);
  } else if (cycle === 'biweekly') {
    next.setDate(next.getDate() + 14);
  } else if (cycle === 'yearly') {
    next.setFullYear(next.getFullYear() + 1);
  } else {
    const nextMonth = next.getMonth() + 1;
    const nextYear = nextMonth > 11 ? next.getFullYear() + 1 : next.getFullYear();
    const lastDayOfNextMonth = new Date(nextYear, (nextMonth % 12) + 1, 0).getDate();
    next.setFullYear(nextYear, nextMonth % 12, Math.min(billingDay, lastDayOfNextMonth));
  }
  return next.toISOString();
}

export interface BnplAdvance {
  /** New installments_paid value. */
  paid: number;
  /** Next due date (ISO). Held at the final installment date once complete. */
  nextBillingISO: string;
  /** false once the plan is complete — caller sets is_active to this. */
  isActive: boolean;
  isComplete: boolean;
}

/**
 * Record ONE installment as paid (the manual "Mark paid" action). Increments
 * paid, advances the due date by a cycle, and flags completion when paid
 * reaches count.
 */
export function applyBnplPayment(input: {
  paid: number;
  count: number;
  nextDueISO: string;
  cycle: BnplCycle;
  billingDay: number;
}): BnplAdvance {
  const count = Math.max(1, Math.floor(input.count || 1));
  const paid = Math.min(count, Math.max(0, Math.floor(input.paid || 0)) + 1);
  const isComplete = paid >= count;
  return {
    paid,
    nextBillingISO: isComplete ? input.nextDueISO : advanceCycle(input.nextDueISO, input.cycle, input.billingDay),
    isActive: !isComplete,
    isComplete,
  };
}

/**
 * Auto progression: count one installment paid for every due date that has
 * already arrived (catch-up after the app was closed for several cycles),
 * capped at `count`. Used by the on-app-open billing pass.
 */
export function catchUpBnpl(
  input: { paid: number; count: number; nextDueISO: string; cycle: BnplCycle; billingDay: number },
  nowISO: string,
): BnplAdvance & { installmentsBilled: number } {
  const count = Math.max(1, Math.floor(input.count || 1));
  let paid = Math.max(0, Math.floor(input.paid || 0));
  let dueISO = input.nextDueISO;
  const cutoff = new Date(nowISO);
  cutoff.setHours(23, 59, 59, 999); // an installment due today counts as arrived
  let installmentsBilled = 0;

  while (paid < count && new Date(dueISO).getTime() <= cutoff.getTime()) {
    paid += 1;
    installmentsBilled += 1;
    if (paid < count) dueISO = advanceCycle(dueISO, input.cycle, input.billingDay);
  }

  const isComplete = paid >= count;
  return { paid, nextBillingISO: dueISO, isActive: !isComplete, isComplete, installmentsBilled };
}
