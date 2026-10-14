// lib/subscriptionRows.ts
// Turns raw `subscriptions` rows into the values the calendar screen's
// Subscriptions card renders. Pure — no React, no react-native — so the
// billing-date maths and urgency thresholds are unit-testable on their own.

import { STASH_PRO_NAME } from './proFeatures';
import type { Subscription } from './subscriptionDetector';
import { parseLocalDate } from '../utils/paydayLogic';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** At or below this many days out, the countdown is highlighted. */
export const URGENT_DAYS = 3;

export interface SubscriptionRow {
    id: string;
    merchant: string;
    /** "Jul 22", or "Day 22" when the row has no concrete next billing date. */
    dateLabel: string;
    /** "2d" / "Due today", or null when there is no date to count down to. */
    daysLabel: string | null;
    urgent: boolean;
    amount: number;
    currency: string;
    /** "/wk" | "/2wk" | "/mo" | "/yr" */
    cycleSuffix: string;
    /** True for the user's own Stash Pro plan, which is billed by the store. */
    isPro: boolean;
    /** Paying account, e.g. "Monzo", when the sub was imported from a statement. */
    accountName: string | null;
}

function cycleSuffixFor(cycle: Subscription['cycle']): string {
    switch (cycle) {
        case 'weekly':
            return '/wk';
        case 'biweekly':
            return '/2wk';
        case 'yearly':
            return '/yr';
        default:
            return '/mo';
    }
}

/**
 * Build display rows for active subscriptions, soonest bill first.
 *
 * Rows without a `next_billing_date` keep their place (falling back to the
 * billing day of the month) rather than being dropped — the user still tracks
 * them, we just cannot count down to them. They sort last.
 */
export function buildSubscriptionRows(
    subscriptions: Subscription[],
    fallbackCurrency: string,
    now: Date = new Date(),
    locale = 'en-US',
): SubscriptionRow[] {
    return subscriptions
        .map((sub, index) => {
            const nextDate = sub.next_billing_date ? parseLocalDate(sub.next_billing_date) : null;
            const daysLeft = nextDate
                ? Math.ceil((nextDate.getTime() - now.getTime()) / MS_PER_DAY)
                : null;

            return {
                row: {
                    id: sub.id || `sub-${index}`,
                    merchant: sub.merchant,
                    dateLabel: nextDate
                        ? nextDate.toLocaleDateString(locale, { month: 'short', day: 'numeric' })
                        : `Day ${sub.billing_day}`,
                    daysLabel:
                        daysLeft === null ? null : daysLeft <= 0 ? 'Due today' : locale === 'en-US' ? `${daysLeft}d` : new Intl.NumberFormat(locale, { style: 'unit', unit: 'day', unitDisplay: 'short' }).format(daysLeft),
                    urgent: daysLeft !== null && daysLeft <= URGENT_DAYS,
                    amount: Number(sub.amount),
                    // Store-billed rows carry their own currency — show it,
                    // don't relabel it in the user's display currency.
                    currency: sub.currency_code || fallbackCurrency,
                    cycleSuffix: cycleSuffixFor(sub.cycle),
                    isPro: sub.merchant === STASH_PRO_NAME,
                    accountName: sub.source_account_name?.trim() || null,
                } as SubscriptionRow,
                // Undated rows sort last rather than to the epoch.
                sortKey: nextDate ? nextDate.getTime() : Number.POSITIVE_INFINITY,
            };
        })
        .sort((a, b) => a.sortKey - b.sortKey)
        .map((entry) => entry.row);
}
