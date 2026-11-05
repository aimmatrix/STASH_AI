// lib/planCopy.ts
//
// The words around "plan a bigger day" and "my comeback" that more than one
// surface prints (the hero line, the two sheets, the logged toast, the Why-this-
// number rows). Pure and tiny on purpose: no engine, no IO, so the hero's pure
// line builder (lib/heroPlanLine.ts) and the sheets share one voice and one set of
// formats.
//
// Rules this file keeps (see the Arabic and template-literal gotchas in memory):
//   • Every template is an English SOURCE string (constants/i18n/spendPlanStrings.ts)
//     run through translateUiString and THEN filled with fillPlanTokens. A finished
//     sentence never reaches translateUiString: it would never match a key.
//   • Every amount is bidi-isolated (formatIsolatedAmount); a user-typed label is
//     isolated by its own direction (isolateName), so "Night out" and "نزهة"
//     both keep their order inside a sentence of the other script.
//   • Money prints whole when it IS whole ("£30") and with its minor units
//     otherwise ("£8.85"): these are figures the user typed or the engine derived,
//     never a balance, so dropping ".00" never misstates anything.
//   • Days are LOCAL calendar days from 'YYYY-MM-DD' keys (utils/calendarDays),
//     never ms arithmetic: the UK clock changes on 25 Oct 2026.

import {
    currencyFractionDigits,
    currencyMinorUnitFactor,
    formatMoney,
    formatMoneyWhole,
    type CurrencyCode,
} from '../constants/Currencies';
import { dayNumberFromKey, localDayNumber } from '../utils/calendarDays';
import { formatIsolatedAmount, isolateName } from './currencyBidi';
import { getActiveTranslationLanguage, translateUiString } from './i18n/translationStore';

/**
 * Fill {tokens} in ONE pass. A value is never re-scanned: the shared fillTokens replaces
 * token after token, so a label the user typed as "{amount}" (filled first, as {label})
 * was expanded by the next token and printed "£30: £30 planned for today". Here every
 * token in the TEMPLATE is replaced once, and a function replacer keeps `$&`, `$1` and
 * `$$` in a label literal.
 */
export function fillPlanTokens(template: string, vars: Record<string, string>): string {
    const tokens = Object.keys(vars);
    if (tokens.length === 0) return template;
    const pattern = new RegExp(tokens.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    return template.replace(pattern, token => vars[token]);
}

/** Translate an English template, then fill its {tokens} (the caller renders with translate={false}). */
export function planTf(template: string, vars: Record<string, string> = {}): string {
    return fillPlanTokens(translateUiString(template), vars);
}

/** One amount for a sentence: "£30" when whole, "£8.85" otherwise, bidi-isolated. */
export function formatPlanMoney(amount: number, currencyCode: string): string {
    const factor = currencyMinorUnitFactor(currencyCode);
    const n = Number.isFinite(amount) ? amount : 0;
    const whole = Math.abs(n - Math.round(n)) < 0.5 / factor;
    const text = whole
        ? formatMoneyWhole(Math.round(n), currencyCode as CurrencyCode)
        : formatMoney(n, currencyCode as CurrencyCode);
    return formatIsolatedAmount('', text);
}

/**
 * An amount as a plan field shows it: "30" when whole, otherwise at the currency's OWN
 * decimals ("8.85"; an OMR plan "12.345"). A fixed two decimals dropped the baisa: Atlas's
 * "Change amount" on OMR 12.345 opened the field at 12.35, and Save wrote that.
 */
export function planAmountFieldText(amount: number, currencyCode: string): string {
    if (!Number.isFinite(amount) || amount <= 0) return '';
    return Number.isInteger(amount) ? String(amount) : amount.toFixed(currencyFractionDigits(currencyCode));
}

/** A user-typed plan label inside a sentence: trimmed, direction-isolated. */
export function planLabelText(label: string | null | undefined): string {
    const trimmed = (label ?? '').trim();
    return trimmed ? isolateName(trimmed) : '';
}

/** BCP-47 locale for the active app language (English reads UK: the app's home market). */
function activeLocale(): string {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
}

/** A 'YYYY-MM-DD' key as a Date at local noon (never a midnight that a DST shift could move a day). */
function dateAtLocalNoon(dateKey: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey);
    if (!m || dayNumberFromKey(dateKey) == null) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
}

function formatKey(dateKey: string, options: Intl.DateTimeFormatOptions): string {
    const date = dateAtLocalNoon(dateKey);
    if (!date) return dateKey;
    try {
        return new Intl.DateTimeFormat(activeLocale(), options).format(date);
    } catch {
        return dateKey;
    }
}

/** "28 Oct": a day and a short month, in the app language. */
export function shortDayMonth(dateKey: string): string {
    return formatKey(dateKey, { day: 'numeric', month: 'short' });
}

/** "Fri 24 Oct": the date chip once a date is picked. */
export function pickedDateLabel(dateKey: string): string {
    return formatKey(dateKey, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Fri 24 Oct 2028": the same chip for a day that isn't this year. */
export function pickedDateWithYearLabel(dateKey: string): string {
    return formatKey(dateKey, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * The {day} of "Saving for {day}": the weekday ("Fri") when the day is within the
 * coming week, where a weekday is unambiguous, and the date ("7 Nov") beyond it.
 */
export function planDayLabel(dateKey: string, now: Date): string {
    const target = dayNumberFromKey(dateKey);
    if (target == null) return dateKey;
    const ahead = target - localDayNumber(now);
    return ahead >= 0 && ahead <= 6
        ? formatKey(dateKey, { weekday: 'short' })
        : shortDayMonth(dateKey);
}

/** The day AFTER a 'YYYY-MM-DD' key, as the same kind of key. */
export function dayAfterKey(dateKey: string): string | null {
    const n = dayNumberFromKey(dateKey);
    return n == null ? null : new Date((n + 1) * 86_400_000).toISOString().slice(0, 10);
}

// ── The "easiest way" tip ────────────────────────────────────────────────────

/** An easiestCut result, minimal: the category and how many fewer purchases cover the overspend. */
export interface CutTip {
    category: string;
    count: number;
    typical: number;
}

// One whole sentence per category and number, never "{count} fewer {noun}": a
// noun's gender, article and plural change the words around it in French,
// Spanish, Italian, German and Arabic, so the translator gets the full sentence.
const CUT_SENTENCES: Record<string, { one: string; many: string }> = {
    Food: {
        one: 'Easiest way: 1 fewer takeaway. You usually spend {amount} there.',
        many: 'Easiest way: {count} fewer takeaways. You usually spend {amount} there.',
    },
    Shopping: {
        one: 'Easiest way: 1 fewer shopping trip. You usually spend {amount} there.',
        many: 'Easiest way: {count} fewer shopping trips. You usually spend {amount} there.',
    },
    Entertainment: {
        one: 'Easiest way: 1 fewer night out. You usually spend {amount} there.',
        many: 'Easiest way: {count} fewer nights out. You usually spend {amount} there.',
    },
};

/** The one tip line on the comeback sheet, or null for a category with no wording. */
export function easiestCutLine(cut: CutTip | null | undefined, currencyCode: string): string | null {
    if (!cut) return null;
    const sentences = CUT_SENTENCES[cut.category];
    if (!sentences) return null;
    return planTf(cut.count <= 1 ? sentences.one : sentences.many, {
        '{count}': String(cut.count),
        '{amount}': formatPlanMoney(cut.typical, currencyCode),
    });
}
