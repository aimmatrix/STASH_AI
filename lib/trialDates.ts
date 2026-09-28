// lib/trialDates.ts
//
// Day labels for the onboarding offer's trial timeline and the reminder
// step's "Free until" line. Dependency-light on purpose: ReminderStep imports
// it, and must not pull in the RevenueCat catalogue code to format a date.

import { getActiveTranslationLanguage } from './i18n/translationStore';
import { formatDayMonth } from './plan/planMath';

/** "5 October" for a moment, on the viewer's calendar, in the app's language. */
export function dayMonthLabel(date: Date, language: string = getActiveTranslationLanguage()): string {
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return formatDayMonth(iso, language);
}

/** The day the first payment is taken after a trial that starts now. */
export function trialEndLabel(trialDays: number, now: Date = new Date(), language?: string): string {
    return dayMonthLabel(new Date(now.getFullYear(), now.getMonth(), now.getDate() + trialDays), language);
}
