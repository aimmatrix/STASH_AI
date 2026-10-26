// lib/access/accessAllowance.ts
//
// The words of the free weekly allowance (DECISIONS D26, ALLOWANCE-SPEC-2026-10-25.md): after the free Pro ends an
// expired member may still add a few manual expenses a week. One module so every surface says the same thing, with
// the number from the server and nothing promised unless the server's switch is on (accessPolicy.allowancePromise).
//
// Plural-safe the way the recap's counts are (accessRecap.ts): a count of 1 has its own English source ("1 expense")
// and every other count uses the "{count} expenses" source, because source-keyed translation cannot inflect a noun.
// No line here is a scheduled notification: the "has ended" reminder never mentions the allowance (the operator's switch
// can change between scheduling and showing), so these are only ever drawn by live screens that read the server's switch.
//
// Every source is also in constants/i18n/accessPilotStrings.ts (all eight languages), and every line a screen shows is
// built here from a fixed English source: a template literal would never match its translation. Callers render the
// result with `translate={false}`; it has been translated already.

import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../i18n/translationStore';
import { formatAccessWeekday } from './accessPolicy';

const locale = () => {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
};

/** The weekday the free expenses come back, in the viewer's own words and time zone ("Monday"). */
export function allowanceResetWeekday(resetsAt: number): string {
    return formatAccessWeekday(resetsAt, locale());
}

/** One English source for a count of 1, another for the rest; translated, {count} filled. */
function counted(plural: string, singular: string, count: number): string {
    return count === 1 ? t(singular) : fillTokens(t(plural), { '{count}': String(count) });
}

/** The start notice's closing sentence when the allowance is on. */
export function allowanceAfterLine(perWeek: number): string {
    return counted(
        'After that, you can still see and export everything and add {count} expenses a week. Everything else new needs Stash Pro.',
        'After that, you can still see and export everything and add 1 expense a week. Everything else new needs Stash Pro.',
        perWeek,
    );
}

/**
 * The expired banner's body on Home when the allowance is on: what is still free, or, once this week's are gone,
 * when they come back. `usedUp` is only true for a member the allowance applies to.
 */
export function allowanceBannerLine(perWeek: number, usedUp: boolean, resetsAt: number | null): string {
    if (usedUp && resetsAt !== null) {
        return fillTokens(t("You've used this week's free expenses. More on {weekday}."), { '{weekday}': allowanceResetWeekday(resetsAt) });
    }
    return counted(
        'No payment was taken. You can still add {count} expenses a week for free.',
        'No payment was taken. You can still add 1 expense a week for free.',
        perWeek,
    );
}

/** The quiet line above the amount in Quick Expense: how many of the week's free expenses are left. */
export function allowanceQuietLine(perWeek: number, remaining: number, resetsAt: number): string {
    if (remaining <= 0) {
        return fillTokens(t("You've used this week's free expenses. More on {weekday}."), { '{weekday}': allowanceResetWeekday(resetsAt) });
    }
    if (perWeek === 1) return t('1 free expense left this week');
    return fillTokens(t('{remaining} of {count} free expenses left this week'), {
        '{remaining}': String(remaining),
        '{count}': String(perWeek),
    });
}

/** The toast after a free expense is saved: the amount, and how many free ones are left. `amount` is already formatted. */
export function allowanceToastTitle(amount: string, remaining: number): string {
    if (remaining <= 0) return fillTokens(t("{amount} logged · that was this week's last free expense"), { '{amount}': amount });
    if (remaining === 1) return fillTokens(t('{amount} logged · 1 free expense left this week'), { '{amount}': amount });
    return fillTokens(t('{amount} logged · {remaining} free expenses left this week'), {
        '{amount}': amount,
        '{remaining}': String(remaining),
    });
}

/** The "Always free" row on the membership screen. */
export function allowanceFreeRow(perWeek: number): string {
    return counted('Add up to {count} expenses a week', 'Add 1 expense a week', perWeek);
}

/** The "Needs Stash Pro" row that replaces "Add expenses and scans" while the allowance is on. */
export function allowanceProRow(): string {
    return t('Unlimited expenses, and scans');
}

/** The line at the top of the membership screen after a refusal because the week's free expenses are gone. */
export function allowanceUsedNotice(perWeek: number, resetsAt: number): string {
    const weekday = allowanceResetWeekday(resetsAt);
    return perWeek === 1
        ? fillTokens(t("You've used this week's free expense. It comes back on {weekday}."), { '{weekday}': weekday })
        : fillTokens(t("You've used this week's {count} free expenses. They come back on {weekday}."), {
            '{count}': String(perWeek),
            '{weekday}': weekday,
        });
}

/** The alert after the server refused an expense because the week's free ones are gone; the row is kept on the phone. */
export function allowanceKeptBody(merchant: string, resetsAt: number): string {
    return fillTokens(
        t('{merchant} is saved on this phone. It will be added when your free expenses come back on {weekday}.'),
        { '{merchant}': merchant, '{weekday}': allowanceResetWeekday(resetsAt) },
    );
}

/**
 * The alert after the server refused to save an edit of an expense that took a free slot (DECISIONS D26): while the free
 * Pro has ended such a row stays a manual expense, so it cannot be changed into income, a transfer, an import or a
 * positive amount. The row is left exactly as it was. One fixed line, no count and no weekday, so it needs no state.
 */
export function allowanceEditRefused(): string {
    return t("This expense was added with your free weekly allowance, so it can't be changed into money in while your free Pro has ended.");
}
