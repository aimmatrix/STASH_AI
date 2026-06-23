/**
 * lib/bnpl.ts — PURE utilities for Buy Now, Pay Later (BNPL) rows.
 *
 * No IO, no React, no side-effects. Testable in isolation.
 * Added 2026-06-23 (Feature H-B).
 */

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
