import { isCountableSpend } from './transactionFilters';
export interface ReviewTransaction { amount: number; category: string | null; merchant?: string | null; description?: string | null; created_at: string; currency_code?: string | null; bank_account_id?: string | null; exclude_from_budget?: boolean | null }
export function buildSpendingReview(rows: ReviewTransaction[], currency: string, now = new Date(), calendarMonths?: 3) {
    const start = new Date(now);
    if (calendarMonths) { start.setMonth(start.getMonth() - calendarMonths + 1, 1); start.setHours(0, 0, 0, 0); }
    else start.setDate(start.getDate() - 30);
    const categories = new Map<string, { total: number; count: number; merchants: Map<string, number> }>();
    let excludedForeignCount = 0;
    for (const row of rows) {
        const date = new Date(row.created_at);
        if (!Number.isFinite(date.getTime()) || date < start || date > now || !isCountableSpend(row)) continue;
        if (row.currency_code && row.currency_code.toUpperCase() !== currency.toUpperCase()) { excludedForeignCount++; continue; }
        const category = row.category?.trim() || 'Other';
        const entry = categories.get(category) ?? { total: 0, count: 0, merchants: new Map<string, number>() };
        const amount = Math.abs(Number(row.amount));
        entry.total += amount; entry.count++;
        const merchant = row.merchant?.trim() || row.description?.trim() || 'Unlabelled';
        entry.merchants.set(merchant, (entry.merchants.get(merchant) ?? 0) + amount);
        categories.set(category, entry);
    }
    const total = [...categories.values()].reduce((sum, item) => sum + item.total, 0);
    return { period: calendarMonths ? 'last 3 calendar months (current month so far)' : 'trailing 30 days', start: start.toISOString(), end: now.toISOString(), currency, total, excludedForeignCount,
        categories: [...categories.entries()].map(([category, entry]) => ({ category, total: entry.total, transactionCount: entry.count, sharePercent: total ? entry.total / total * 100 : 0, merchants: [...entry.merchants.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([merchant, total]) => ({ merchant, total })) })).sort((a, b) => b.total - a.total) };
}
export type SpendingReview = ReturnType<typeof buildSpendingReview>;

/** Keep an incomplete model introduction from standing in for the requested figures. */
export function completeSpendingBreakdown(reply: string, question: string, review?: SpendingReview): string {
    if (!review || !/break\s*down|breakdown|each category|categor(?:y|ies).{0,30}(?:amount|share)/i.test(question)) return reply;
    // Only complete periods covered by the supplied report.
    if (/(?:last|past)\s+(?:6|six|12|twelve)\s+months|last year|last week/i.test(question)) return reply;
    if (/(?:last|past)\s+(?:3|three)\s+months/i.test(question) && !review.period.startsWith('last 3')) return reply;
    const numeric = reply.replace(/,/g, '');
    const complete = review.categories.length > 0 && review.categories.every(row =>
        reply.toLowerCase().includes(row.category.toLowerCase()) && numeric.includes(row.total.toFixed(2)),
    ) && review.categories.filter(row => row.category.toLowerCase() === 'other').every(row =>
        row.merchants.every(merchant => reply.includes(merchant.merchant) && numeric.includes(merchant.total.toFixed(2))),
    ) && /(?:next|try|week|choose|reduce|swap|cut)/i.test(reply) && !/:\s*$/.test(reply);
    if (complete) return reply;
    const money = (amount: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: review.currency }).format(amount);
    if (!review.categories.length) return `There are no recorded expenses in your home currency over ${review.period} to break down. Log or scan your transactions, then ask me again.`;
    const lines = [
        `Your recorded spending over ${review.period} totals ${money(review.total)}.`,
        ...review.categories.map(row => `${row.category}: ${money(row.total)} (${row.sharePercent.toFixed(1)}%) · ${row.transactionCount} transaction${row.transactionCount === 1 ? '' : 's'}`),
    ];
    const other = review.categories.find(row => row.category.toLowerCase() === 'other');
    if (other) {
        lines.push(`Inside Other (${money(other.total)}), the largest recorded merchants/descriptions are:`,
            ...other.merchants.map(row => `${row.merchant}: ${money(row.total)}`));
        const uncovered = other.total - other.merchants.reduce((sum, row) => sum + row.total, 0);
        if (uncovered > 0.005) lines.push(`Remaining Other entries: ${money(uncovered)}.`);
        lines.push('Merchant names alone do not establish what was essential. Check these entries first; recategorising improves the picture but does not itself save money.');
    }
    const adjustable = review.categories.find(row => /^(dining|eating out|takeaway|takeaways|entertainment|shopping|coffee|restaurants)$/i.test(row.category));
    if (adjustable) {
        lines.push(`One option to discuss: reduce ${adjustable.category} by 10%. Based on this recorded period, that is about ${money(adjustable.total * 0.1 * 7 / Math.max(1, (Date.parse(review.end) - Date.parse(review.start)) / 86400000))} a week (an estimate, not a guaranteed saving). Pick one optional purchase to skip or swap this week; keep essential purchases protected.`);
    } else {
        lines.push('Next step: choose one optional purchase from your largest category and tell me which it is. I can then work out a weekly saving from its amount and frequency. These labels alone do not justify a reliable saving target.');
    }
    if (review.excludedForeignCount) lines.push(`${review.excludedForeignCount} foreign-currency transaction(s) are excluded; no exchange rate was assumed.`);
    lines.push('This covers logged transactions only. Your budget has not been changed.');
    return lines.join('\n\n');
}

/** Use the same dated report in the prompt and the incomplete-answer fallback. */
export function selectSpendingReview(question: string, recent?: SpendingReview, threeMonths?: SpendingReview) {
    return /(?:last|past)\s+(?:3|three)\s+months/i.test(question) ? threeMonths : recent;
}
