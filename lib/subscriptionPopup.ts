// lib/subscriptionPopup.ts
//
// Pure helpers and fixed English source strings for the "subscription
// detected" banner (components/SubscriptionToast.tsx) and its confirm sheet
// (components/SubscriptionConfirmModal.tsx).
//
// Every string here is a literal so the i18n module
// (constants/i18n/subscriptionPopupStrings.ts) can key on it; a template
// literal never translates. Tokens keep their braces and are filled AFTER
// translation with fillTokens.

import { fillTokens, translateUiString } from './i18n/translationStore';

export type SubscriptionCycle = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export const SUBSCRIPTION_CYCLES: SubscriptionCycle[] = ['weekly', 'biweekly', 'monthly', 'yearly'];

/** "Netflix · £10.99 a month" — the banner's headline, one source per cycle. */
export const TOAST_TITLE_BY_CYCLE: Record<SubscriptionCycle, string> = {
    weekly: '{merchant} · {amount} a week',
    biweekly: '{merchant} · {amount} every 2 weeks',
    monthly: '{merchant} · {amount} a month',
    yearly: '{merchant} · {amount} a year',
};

/** Under the big price on the confirm sheet. */
export const CYCLE_PHRASE_BY_CYCLE: Record<SubscriptionCycle, string> = {
    weekly: 'every week',
    biweekly: 'every 2 weeks',
    monthly: 'every month',
    yearly: 'every year',
};

/** Under "Free" when the free-trial switch is on. */
export const TRIAL_PHRASE_BY_CYCLE: Record<SubscriptionCycle, string> = {
    weekly: 'until {date}, then {amount} a week',
    biweekly: 'until {date}, then {amount} every 2 weeks',
    monthly: 'until {date}, then {amount} a month',
    yearly: 'until {date}, then {amount} a year',
};

/** The "Repeats" row value and the cycle picker's options. */
export const CYCLE_LABEL_BY_CYCLE: Record<SubscriptionCycle, string> = {
    weekly: 'Weekly',
    biweekly: 'Every 2 weeks',
    monthly: 'Monthly',
    yearly: 'Yearly',
};

/** Translate a fixed English template, then fill its {tokens}. */
export function tf(template: string, vars: Record<string, string> = {}): string {
    return fillTokens(translateUiString(template), vars);
}

/** "14 Oct" — the app's en-GB day-month form used on this card. */
export function formatDayMonth(date: Date): string {
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
