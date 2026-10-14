/**
 * lib/atlasHandoffSeeds.ts
 *
 * Decodes the `solonImpulse` / `solonFlag` route params that the assistant
 * screen receives from the Solon impulse modal and the dashboard Solon flags,
 * and builds ONE localized seed question from them. Templates are translated
 * first, values are filled in afterwards, so user text is never run through
 * the translator or re-expanded as a placeholder. The reason text, ids and
 * dates are deliberately never part of the question.
 *
 * Pure and tolerant: any malformed input returns null instead of throwing.
 */

import { SUPPORTED_CURRENCIES, currencyFractionDigits } from '../constants/Currencies';
import { getActiveTranslationLanguage, translateUiString } from './i18n/translationStore';

export type HandoffIntentId = 'handoff.solon_impulse' | 'handoff.solon_flag';

export const HANDOFF_TEMPLATES = {
    impulseItem: "I'm thinking of buying {item} for {amount}. What do you reckon?",
    impulseCategory: "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?",
    flag: 'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?',
} as const;

const TEXT_MAX = 80;
const CONTROL_CHARS = new RegExp('[\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029]+', 'g');

/** Strip control chars, collapse whitespace, cap length (on a code point boundary). */
function cleanText(v: unknown): string {
    if (typeof v !== 'string') return '';
    const flat = v.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim();
    const chars = Array.from(flat);
    return chars.length > TEXT_MAX ? `${chars.slice(0, TEXT_MAX - 1).join('').trimEnd()}…` : flat;
}

/** Accepts an object, a JSON string, a double-encoded JSON string, or an array of those (router repeats). */
function parseParam(raw: unknown): Record<string, unknown> | null {
    let v: unknown = Array.isArray(raw) ? raw[0] : raw;
    for (let i = 0; i < 3; i++) {
        if (typeof v === 'string') {
            const str = v.trim();
            if (!str || str.length > 20000) return null;
            try {
                v = JSON.parse(str);
            } catch {
                try {
                    v = JSON.parse(decodeURIComponent(str));
                } catch {
                    return null;
                }
            }
        } else break;
    }
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** Minor-unit digits for any ISO 4217 code: the app registry first (OMR keeps 3), then the engine's own table (JPY 0, KWD 3), else 2. */
function fractionDigitsFor(code: string | null | undefined): number {
    const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!c) return 2;
    if (Object.prototype.hasOwnProperty.call(SUPPORTED_CURRENCIES, c)) return currencyFractionDigits(c);
    try {
        const digits = new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits;
        return typeof digits === 'number' && digits >= 0 && digits <= 4 ? digits : 2;
    } catch {
        return 2;
    }
}

/** UI languages whose decimal mark is a comma. Arabic keeps the dot form chat text has always used. */
const COMMA_DECIMAL_LANGUAGES: ReadonlySet<string> = new Set(['nl', 'de', 'fr', 'es', 'it', 'tr']);

/**
 * `n` with a fixed number of decimals, using the ACTIVE UI language's decimal
 * mark (read synchronously from the translation store). No thousands
 * separators. Display-only: it does not touch the app-wide money formatter.
 */
export function formatPlainNumber(n: number, digits: number): string {
    const fixed = (Number.isFinite(n) ? n : 0).toFixed(digits);
    return COMMA_DECIMAL_LANGUAGES.has(getActiveTranslationLanguage()) ? fixed.replace('.', ',') : fixed;
}

/**
 * Plain "symbol + number" amount in the currency's own minor unit, for chat
 * text. An unknown currency (no symbol, no code) is spoken as a bare number:
 * it is never defaulted to a dollar. A code with no symbol is appended.
 */
export function formatPlainAmount(n: number, currency: { symbol?: string | null; code?: string | null }): string {
    const num = formatPlainNumber(n, fractionDigitsFor(currency.code));
    const symbol = currency.symbol ?? '';
    if (symbol) return `${symbol}${num}`;
    const code = typeof currency.code === 'string' ? currency.code.trim().toUpperCase() : '';
    return code ? `${num} ${code}` : num;
}

function fill(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}

function toAmount(v: unknown): number | null {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
    return Number.isFinite(n) && Math.abs(n) < 1e12 ? Math.abs(n) : null;
}

export function seedFromHandoffParams(
    params: { solonImpulse?: unknown; solonFlag?: unknown },
    opts: { currencySymbol: string; currencyCode?: string | null; translate?: (en: string) => string; formatAmount?: (n: number) => string },
): { intentId: HandoffIntentId; text: string } | null {
    try {
        const translate = opts.translate ?? translateUiString;
        const tr = (en: string) => {
            const out = translate(en);
            return typeof out === 'string' && out.trim() ? out : en;
        };
        const fmt = opts.formatAmount ?? ((n: number) => formatPlainAmount(n, { symbol: opts.currencySymbol, code: opts.currencyCode }));

        const impulse = parseParam(params?.solonImpulse);
        if (impulse) {
            const amount = toAmount(impulse.amount);
            if (amount === null || amount <= 0) return null;
            const item = cleanText(impulse.item);
            const amountText = fmt(amount);
            if (item) {
                return {
                    intentId: 'handoff.solon_impulse',
                    text: fill(tr(HANDOFF_TEMPLATES.impulseItem), { item, amount: amountText }),
                };
            }
            const rawCategory = cleanText(impulse.category) || 'Other';
            const category = tr(rawCategory).toLowerCase();
            return {
                intentId: 'handoff.solon_impulse',
                text: fill(tr(HANDOFF_TEMPLATES.impulseCategory), { amount: amountText, category }),
            };
        }

        const flag = parseParam(params?.solonFlag);
        if (flag) {
            const amount = toAmount(flag.amount);
            const merchant = cleanText(flag.merchant);
            if (amount === null || amount <= 0 || !merchant) return null;
            return {
                intentId: 'handoff.solon_flag',
                text: fill(tr(HANDOFF_TEMPLATES.flag), { merchant, amount: fmt(amount) }),
            };
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * A Solon FLAG hand-off asks about a purchase the user ALREADY made, so it must
 * never grow a "can I afford it" card or a what-if projection. The IMPULSE
 * hand-off ("I'm thinking of buying") and everything else may. Decided by the
 * stable intent id, never by the (localized) question text.
 */
export function affordabilityAllowedForIntent(intentId?: string | null): boolean {
    return intentId !== 'handoff.solon_flag';
}

/**
 * For a send whose intent forbids it, turn an affordability / simulation reply
 * into a plain chat reply (the text stays; every card payload is dropped, so no
 * verdict is computed or shown). Any other reply, intent or error shape comes
 * back untouched (same object). Never mutates its input.
 */
export function suppressAffordabilityForIntent<T>(reply: T, intentId?: string | null): T {
    if (affordabilityAllowedForIntent(intentId) || !reply || typeof reply !== 'object') return reply;
    const r = reply as unknown as { type?: unknown; affordability_result?: unknown };
    const carriesCard = r.type === 'affordability' || r.type === 'simulation' || r.affordability_result != null;
    if (!carriesCard) return reply;
    return { ...reply, type: 'chat', simulation_data: null, affordability_data: null, affordability_result: null } as T;
}
