// lib/siriSafeToSpend.ts
//
// What Siri says for "what's my safe to spend". The home hero headlines the WEEK
// (lib/weeklySafeToSpend.ts), so the spoken answer is the week's figure with the daily
// average it works out to. A runway hero is still a per-day figure and keeps its daily
// sentence. Pure, so the sentences are pinned without Siri or a dashboard.

import type { WeeklySafeToSpend } from './weeklySafeToSpend';

/** `money` turns an amount into spoken words in the right currency (spokenMoney). */
export function weeklySafeToSpendReply(week: WeeklySafeToSpend, money: (amount: number) => string): string {
    if (week.noAllowance) return 'You have no weekly safe to spend left.';
    if (week.left < 0) {
        const over = `You are ${money(-week.left)} over your weekly safe to spend.`;
        return week.nextWeek != null ? `${over} Next week starts at ${money(week.nextWeek)}.` : over;
    }
    if (week.left === 0) return 'You have nothing left to spend this week.';
    const left = `You have ${money(week.left)} left to spend this week`;
    if (week.daysLeft <= 1) return `${left}. Today is the last day${week.endsAtPayday ? ' before payday' : ' of the week'}.`;
    return `${left}, about ${money(week.perDay)} a day until ${week.endsAtPayday ? 'payday' : 'Sunday'}.`;
}

/** The daily sentence: a runway (or any hero with no weekly figure). */
export function dailySafeToSpendReply(remaining: number, money: (amount: number) => string): string {
    return remaining > 0
        ? `You have ${money(remaining)} left in your daily safe to spend today.`
        : 'You have no daily safe to spend left today.';
}
