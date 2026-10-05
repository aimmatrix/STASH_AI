// What the payday modal says when the credit is NOT "today's pay".
//
// checkAndProcessPayday credits every payday that was missed while the app was
// closed, on the day the app is next opened (live, 1 Oct 2026 at 00:36: the 25
// Sep payday). The ledger row is dated the 25th, but the modal celebrated it as
// income that had just arrived. A catch-up says plainly which pay was added.
//
// Pure apart from the app-language lookup. The text lives in
// constants/i18n/paydayCatchUpStrings.ts (English-source-keyed): {amount} and
// {date} are filled AFTER translating, never with a template literal.

import { formatIsolatedAmount } from './currencyBidi';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from './i18n/translationStore';

/** The fields of a successful payday result this needs (see PaydayResult). */
export interface PaydayCreditInfo {
    amount: number;
    currencySymbol: string;
    paidOn?: string;
    catchUp?: boolean;
    cycles?: number;
}

/** A 'YYYY-MM-DD' day as a LOCAL date. Not new Date(text): that is UTC midnight,
 *  the previous day in every timezone behind UTC. (Inline rather than
 *  utils/paydayLogic parseLocalDate, which pulls in the calendar native module.) */
function parseDay(text: string | undefined): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? '').trim());
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** "25 Sep" in the app language (not the device locale: the rest of the modal is
 *  translated); the year only when it is not this year's. English reads
 *  day-first, like the rest of a UK app. */
function dayLabel(day: Date, now: Date): string {
    const lang = getActiveTranslationLanguage();
    return day.toLocaleDateString(lang === 'en' ? 'en-GB' : lang, {
        day: 'numeric',
        month: 'short',
        ...(day.getFullYear() !== now.getFullYear() ? { year: 'numeric' as const } : {}),
    });
}

/**
 * The line under the amount for a catch-up credit, or null for pay that landed
 * today (the modal then keeps its own "added to your Safe-to-Spend" line).
 *
 *   one missed payday  -> "Your £800 from 25 Sep has been added"
 *   several at once    -> "Your £2,400 of earlier pay has been added" (a total
 *                         dated by its last payday would read as one payday)
 */
export function paydayCatchUpLine(info: PaydayCreditInfo, now: Date = new Date()): string | null {
    if (info.catchUp !== true) return null;
    const amount = formatIsolatedAmount(
        info.currencySymbol,
        info.amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
    );
    const day = parseDay(info.paidOn);
    if ((info.cycles ?? 1) > 1 || !day) {
        return fillTokens(translateUiString('Your {amount} of earlier pay has been added'), { '{amount}': amount });
    }
    return fillTokens(translateUiString('Your {amount} from {date} has been added'), {
        '{amount}': amount,
        '{date}': dayLabel(day, now),
    });
}
