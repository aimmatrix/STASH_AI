import type { LanguageCode } from '../constants/i18n/languages';
import { formatMoneyAnyCurrency } from '../constants/Currencies';

export interface HypotheticalProjection {
    purchase_amount: number;
    hypothetical_income?: number;
    scenario_label?: string;
    bills_reserved?: number;
    /** Spendable cash before income and the purchase. */
    baseline_cash?: number;
    /** 'YYYY-MM-DD' (local) end of the bill-reserve horizon. */
    bills_through?: string;
    /** 'YYYY-MM-DD' (local) date the purchase is assumed on. */
    scenario_date?: string;
    wallet_after_purchase: number;
    safe_to_spend_after_purchase: number;
    /** Cash the user would need to find to make the purchase today. */
    unfunded_amount: number;
    /** Gap after also reserving for obligations due in the next 30 days. */
    obligation_shortfall: number;
}

export const MAX_HYPOTHETICAL_AMOUNT = 100_000_000;

export type SimulationStatus = 'yes' | 'yes_but' | 'no';

export interface VerifiedPurchaseVerdict {
    is_affordable: boolean;
    impact_summary: string;
    impact_amount: number;
}

/** Structured verdict wins; model wording can only soften an affordable result. */
export function deriveSimulationStatus(isAffordable: boolean, aiWhisper: string): SimulationStatus {
    if (!isAffordable) return 'no';
    const whisper = aiWhisper.trim().toLowerCase();
    return whisper.startsWith('yes, but') || whisper.startsWith('yes but') ? 'yes_but' : 'yes';
}

const ENGLISH_PURCHASE_INTENT = /\b(?:spend(?:ing)?|pay(?:ing)?|paid|buy(?:ing)?|bought|purchase|purchasing|rent(?:ing)?|book(?:ing)?|order(?:ing)?|cost(?:s|ing)?|afford(?:ing)?)\b/i;

/**
 * "Can I afford / should I buy" wording in the other app languages. Whole-word
 * matches only (JS `\b` is ASCII-only, so the text is split on non-letters
 * instead); nouns that also describe a PAST spend ("dépense", "pago", "uitgave")
 * are deliberately left out, so a question about something already bought is
 * never read as a plan to buy.
 */
const FOREIGN_PURCHASE_INTENT = new Set<string>([
    // nl
    'kopen', 'koop', 'koopt', 'aanschaffen', 'uitgeven', 'besteden', 'betalen', 'betaal', 'veroorloven', 'bestellen', 'boeken', 'kosten',
    // de
    'kaufen', 'kaufe', 'kauf', 'anschaffen', 'ausgeben', 'bezahlen', 'zahlen', 'leisten', 'buchen', 'kostet',
    // fr
    'acheter', 'achète', 'achete', 'dépenser', 'depenser', 'payer', 'permettre', 'réserver', 'reserver', 'commander', 'coûte', 'coute', 'coûter',
    // es
    'comprar', 'compro', 'gastar', 'pagar', 'permitirme', 'reservar', 'cuesta', 'cuestan',
    // it
    'comprare', 'acquistare', 'spendere', 'pagare', 'permettermi', 'prenotare', 'ordinare', 'costa', 'costano',
    // tr
    'almalı', 'almalıyım', 'almayı', 'almak', 'alsam', 'alayım', 'alabilir', 'alabilirim', 'satın', 'harcamak', 'harcasam', 'harcayabilir', 'ödemek', 'ödesem', 'ödeyebilir', 'karşılayabilir', 'karşılayabilirim', 'sipariş',
    // ar
    'شراء', 'اشتري', 'أشتري', 'أشتريه', 'اشتريه', 'أتحمل', 'تحمل', 'أدفع', 'ادفع', 'أنفق', 'انفق',
]);

/** Lower-cased words of `question`, split on anything that is not a letter or digit (any script, ASCII `\b` not needed). */
function wordsOf(question: string): string[] {
    return question
        .toLowerCase()
        .split(/[^a-z0-9\u00c0-\u024f\u0300-\u036f\u0400-\u04ff\u0600-\u06ff]+/)
        .filter(Boolean);
}

/**
 * True when the text reads as a PLAN to spend ("can I afford", "should I buy",
 * "what if I spend"). Keyword-based and intentionally blind to amounts: a
 * message is not hypothetical just because it contains a figure, and a PAST
 * spend ("I spent £23.50", a Solon flag) is never one.
 */
export function isHypotheticalSpendQuestion(question: string): boolean {
    if (ENGLISH_PURCHASE_INTENT.test(question)) return true;
    return wordsOf(question).some(word => FOREIGN_PURCHASE_INTENT.has(word));
}

/**
 * Produces the app-owned verdict used to cross-check Atlas simulation cards.
 * With income on file, it mirrors Atlas's 50%-of-income safety rule; without
 * income, it uses the prompt's 30%-of-wallet one-off cap.
 */
export function buildVerifiedPurchaseVerdict(
    projection: HypotheticalProjection,
    walletBalance: number,
    monthlyIncome: number,
    currencyCode: string,
): VerifiedPurchaseVerdict {
    const incomeCap = monthlyIncome > 0 ? monthlyIncome * 0.5 : Math.max(0, walletBalance) * 0.3;
    const isAffordable = projection.safe_to_spend_after_purchase >= 0
        && projection.purchase_amount <= incomeCap;
    const purchase = formatMoneyAnyCurrency(projection.purchase_amount, currencyCode);
    const cashAfter = formatMoneyAnyCurrency(projection.wallet_after_purchase, currencyCode);
    const safeAfter = formatMoneyAnyCurrency(projection.safe_to_spend_after_purchase, currencyCode);
    const unfunded = formatMoneyAnyCurrency(projection.unfunded_amount, currencyCode);
    const obligationGap = formatMoneyAnyCurrency(projection.obligation_shortfall, currencyCode);

    let impactSummary: string;
    if (projection.unfunded_amount > 0) {
        impactSummary = projection.obligation_shortfall === projection.unfunded_amount
            ? `Verified forecast: a ${purchase} purchase today leaves ${cashAfter} in cash, a ${obligationGap} shortfall after upcoming bills.`
            : `Verified forecast: a ${purchase} purchase today leaves ${cashAfter} in cash (${unfunded} not available yet) and a ${obligationGap} shortfall after upcoming bills.`;
    } else if (projection.obligation_shortfall > 0) {
        impactSummary = `Verified forecast: cash falls to ${cashAfter}, leaving a ${obligationGap} shortfall after upcoming bills.`;
    } else {
        impactSummary = `Verified forecast: cash falls to ${cashAfter}, with ${safeAfter} remaining after upcoming bills.`;
    }

    return {
        is_affordable: isAffordable,
        impact_summary: impactSummary,
        impact_amount: projection.purchase_amount,
    };
}

const parseAmount = (raw: string, suffix?: string, language: LanguageCode = 'en'): number | null => {
    let normalized = raw.replace(/[\s\u00a0\u202f]/g, '').replace(/\u066b/g, '.').replace(/\u066c/g, ',');
    // "85,50" is a European decimal (a thousands comma is always followed by
    // exactly three digits), never eight thousand five hundred and fifty.
    if (/^\d+,\d{1,2}$/.test(normalized)) normalized = normalized.replace(',', '.');
    // The shipped Hermes runtime implements format(), but not formatToParts().
    const decimal = new Intl.NumberFormat(language).format(1.5).includes(',') ? ',' : '.';
    if (normalized.includes(',') && normalized.includes('.')) {
        if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(normalized)) normalized = normalized.replace(/,/g, '');
        else if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(normalized)) normalized = normalized.replace(/\./g, '').replace(',', '.');
        else return null;
    } else if (decimal === ',') {
        normalized = normalized.includes(',') ? normalized.replace(',', '.') : /^\d{1,3}(?:\.\d{3})+$/.test(normalized) ? normalized.replace(/\./g, '') : normalized;
    } else if (normalized.includes(',')) {
        if (!/^\d{1,3}(?:,\d{3})+$/.test(normalized)) return null;
        normalized = normalized.replace(/,/g, '');
    }
    const value = Number(normalized);
    const scaled = suffix?.toLowerCase() === 'k' ? value * 1_000 : value;
    if (!Number.isFinite(scaled) || scaled <= 0 || scaled > MAX_HYPOTHETICAL_AMOUNT) return null;
    return scaled;
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface AmountCandidate {
    amount: number;
    index: number;
    score: number;
}

const DURATION_AFTER_AMOUNT = /^\s*(?:days?|weeks?|months?|years?|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|instalments?|installments?|payments?|times?|people|members?)\b/i;
const KNOWN_CURRENCY_SYMBOLS = ['د.إ', 'ر.ع.', 'CA$', 'A$', '£', '$', '€', '¥', '₹', '₦', '₺'];

function hasMismatchedCurrencyMarker(
    question: string,
    amountStart: number,
    amountEnd: number,
    currencySymbol: string,
    currencyCode: string,
): boolean {
    if (!currencySymbol && !currencyCode) return false;
    const before = question.slice(Math.max(0, amountStart - 8), amountStart).trimEnd();
    const after = question.slice(amountEnd, amountEnd + 8).trimStart();
    const beforeCode = before.match(/([A-Z]{3})\s*$/i)?.[1]?.toUpperCase();
    const afterCode = after.match(/^([A-Z]{3})\b/i)?.[1]?.toUpperCase();
    const configuredCode = currencyCode.toUpperCase();
    const knownCodes = new Set(['GBP', 'USD', 'EUR', 'JPY', 'INR', 'AUD', 'CAD', 'NZD', 'NGN', 'AED', 'TRY', 'OMR', 'EGP', 'GMD']);
    if ((beforeCode && knownCodes.has(beforeCode) && beforeCode !== configuredCode)
        || (afterCode && knownCodes.has(afterCode) && afterCode !== configuredCode)) return true;

    const precedingSymbol = KNOWN_CURRENCY_SYMBOLS.find(symbol => before.endsWith(symbol));
    return Boolean(precedingSymbol && precedingSymbol !== currencySymbol);
}

/**
 * Pulls the purchase amount from a natural-language what-if scenario.
 * Intent-adjacent figures win over incidental context ("I have £500, spend
 * £900" → £900), and duration counts are explicitly excluded.
 */
export function extractHypotheticalAmount(
    question: string,
    currencySymbol = '',
    currencyCode = '',
    language: LanguageCode = 'en',
): number | null {
    question = question.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, digit => String(digit.charCodeAt(0) - (digit.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)));
    const amount = String.raw`([0-9][0-9,.\u066b\u066c\u00a0\u202f]*)\s*([kK])?`;
    const allIsoCodes = 'GBP|USD|EUR|JPY|INR|AUD|CAD|NZD|NGN|AED|TRY|OMR|EGP|GMD';
    const localMarkers = [currencySymbol, currencyCode]
        .map(marker => marker.trim())
        .filter(Boolean)
        .map(escapeRegExp);
    // With a configured currency, only that currency's markers are accepted;
    // treating "$500" as £500 would be a confident but incorrect forecast.
    const markers = [...new Set(localMarkers.length > 0
        ? localMarkers
        : ['£', '\\$', '€', '¥', '₹', '₦', '₺'])].join('|');
    const isoCodes = currencyCode.trim() ? escapeRegExp(currencyCode.trim()) : allIsoCodes;
    const candidates: AmountCandidate[] = [];

    const collect = (pattern: RegExp, score: number) => {
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(question)) !== null) {
            const rawAmount = match[1];
            const parsed = parseAmount(rawAmount, match[2], language);
            const amountOffset = match[0].indexOf(rawAmount);
            const amountStart = match.index + amountOffset;
            const amountEnd = match.index + amountOffset + rawAmount.length + (match[2]?.length ?? 0);
            if (parsed !== null
                && !DURATION_AFTER_AMOUNT.test(question.slice(amountEnd))
                && !/^-\d{2}-\d{2}/.test(question.slice(amountEnd))
                && !hasMismatchedCurrencyMarker(question, amountStart, amountEnd, currencySymbol, currencyCode)) {
                candidates.push({ amount: parsed, index: amountStart, score });
            }
            if (pattern.lastIndex === match.index) pattern.lastIndex++;
        }
    };

    // Strongest signal: an amount grammatically attached to spending intent.
    collect(new RegExp(
        String.raw`\b(?:spend(?:ing)?|pay(?:ing)?|paid|budget(?:ing)?|cost(?:s|ing)?)\b(?:\s+me)?\s+(?:about\s+|roughly\s+|up\s+to\s+|for\s+)?(?:(?:${markers})\s*)?${amount}`,
        'gi',
    ), 120);

    // Purchase verbs may have an object between the verb and price.
    collect(new RegExp(
        String.raw`\b(?:buy(?:ing)?|bought|purchase|purchasing|rent(?:ing)?|book(?:ing)?|order(?:ing)?)\b[^.!?\n]{0,60}?(?:(?:for|at|costing)\s+)?(?:(?:${markers})\s*)?${amount}`,
        'gi',
    ), 110);

    // Explicit currency figures are safe fallbacks. When several are present,
    // the later one wins unless a higher-scored intent match exists.
    collect(new RegExp(String.raw`(?:${markers}|\b(?:${isoCodes})\b)\s*${amount}`, 'gi'), 20);
    collect(new RegExp(String.raw`\b${amount}\s*(?:${isoCodes})\b`, 'gi'), 20);

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score || b.index - a.index);
    return candidates[0].amount;
}

/** Pure projection math used to show the effect even when cash is insufficient. */
export function calculateHypotheticalProjection(
    walletBalance: number,
    trueSafeToSpend: number,
    purchaseAmount: number,
): HypotheticalProjection {
    const walletAfterPurchase = walletBalance - purchaseAmount;
    const safeAfterPurchase = trueSafeToSpend - purchaseAmount;

    return {
        purchase_amount: purchaseAmount,
        wallet_after_purchase: walletAfterPurchase,
        safe_to_spend_after_purchase: safeAfterPurchase,
        unfunded_amount: Math.max(0, -walletAfterPurchase),
        obligation_shortfall: Math.max(0, -safeAfterPurchase),
    };
}

/** Explicit income is hypothetical; never inferred from the salary on file. */
export function extractHypotheticalIncome(question: string, symbol: string, code: string, language: LanguageCode = 'en'): number {
    question = question.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, digit => String(digit.charCodeAt(0) - (digit.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)));
    const marker = [symbol, code].filter(Boolean).map(escapeRegExp).join('|');
    const pattern = new RegExp(String.raw`\b(?:get(?:\s+paid)?|receive[d]?|earn(?:ed)?|(?:am|was|be)\s+(?:paid|given))\s+(?:an?\s+extra\s+|another\s+|about\s+|an?\s+)?(?:(?:${marker})\s*)?([0-9][0-9,.\u066b\u066c\u00a0\u202f]*)\s*([kK])?`, 'gi');
    let total = 0;
    for (const match of question.matchAll(pattern)) {
        const amount = parseAmount(match[1], match[2], language);
        const start = match.index! + match[0].indexOf(match[1]);
        if (amount && !DURATION_AFTER_AMOUNT.test(question.slice(start + match[1].length))
            && !hasMismatchedCurrencyMarker(question, start, start + match[1].length, symbol, code)) total += amount;
    }
    return Math.min(total, MAX_HYPOTHETICAL_AMOUNT);
}

/** Recognized relative date phrases only; this is not a general language parser. */
export function normalizeSimulationDates(question: string): string {
    const phrases: [string, string][] = [
        ['volgende week', 'next week'], ['nächste Woche', 'next week'], ['la semaine prochaine', 'next week'], ['la próxima semana', 'next week'], ['la settimana prossima', 'next week'], ['gelecek hafta', 'next week'], ['الأسبوع القادم', 'next week'],
        ['volgende maand', 'next month'], ['nächsten Monat', 'next month'], ['le mois prochain', 'next month'], ['el próximo mes', 'next month'], ['il mese prossimo', 'next month'], ['gelecek ay', 'next month'], ['الشهر القادم', 'next month'],
        ['morgen', 'tomorrow'], ['demain', 'tomorrow'], ['mañana', 'tomorrow'], ['domani', 'tomorrow'], ['yarın', 'tomorrow'], ['غدًا', 'tomorrow'], ['غدا', 'tomorrow'],
    ];
    let result = question;
    for (const [phrase, canonical] of phrases) result = result.replace(new RegExp(`(^|[^\\p{L}])${escapeRegExp(phrase)}(?=$|[^\\p{L}])`, 'giu'), (_, before) => before + canonical);
    return result;
}

/** Resolve common relative horizons using local calendar dates. */
export function simulationHorizon(question: string, now = new Date()): { date: Date; label: string } {
    question = normalizeSimulationDates(question);
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let days = 0;
    const iso = question.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
    const named = question.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(20\d{2}))?\b/i);
    if (iso || named) {
        const month = iso ? Number(iso[2]) - 1 : ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(named![2].slice(0, 3).toLowerCase());
        const day = Number(iso?.[3] ?? named![1]);
        let year = Number(iso?.[1] ?? named?.[3] ?? now.getFullYear());
        let target = new Date(year, month, day);
        if (named && !named[3] && target < date) target = new Date(++year, month, day);
        if (target.getMonth() !== month || target.getDate() !== day || target < date) throw new Error('Choose a valid future date for this scenario.');
        return { date: target, label: `by ${target.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}` };
    }
    if (/\b(?:this |the |next )?weekend\b/i.test(question)) {
        days = (7 - date.getDay()) % 7;
        if (/\bnext weekend\b/i.test(question) && days < 2) days += 7;
    } else if (/\btomorrow\b/i.test(question)) days = 1;
    else if (/\bnext week\b/i.test(question)) days = 7;
    else if (/\bnext month\b/i.test(question)) {
        const lastDay = new Date(date.getFullYear(), date.getMonth() + 2, 0).getDate();
        date.setMonth(date.getMonth() + 1, Math.min(date.getDate(), lastDay));
    }
    else {
        const weekday = question.match(/\b(?:(next|this|on)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
        if (weekday) {
            const day = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(weekday[2].toLowerCase());
            days = (day - date.getDay() + 7) % 7;
            if (weekday[1]?.toLowerCase() === 'next' && days === 0) days = 7;
        }
        const normalized = question.replace(/\b(one|two|three|four|a)\b/gi, word => ({ one: '1', two: '2', three: '3', four: '4', a: '1' }[word.toLowerCase()]!));
        const relative = normalized.match(/\bin\s+(\d+)\s+(days?|weeks?|months?)\b/i);
        if (relative) days = Math.min(365, Number(relative[1]) * (/week/i.test(relative[2]) ? 7 : /month/i.test(relative[2]) ? 30 : 1));
    }
    date.setDate(date.getDate() + days);
    const today = date.toDateString() === now.toDateString();
    return { date, label: today ? 'today' : `by ${date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}` };
}

const HAS_SCENARIO_DATE = /\b(?:today|tomorrow|weekend|next week|next month|sunday|monday|tuesday|wednesday|thursday|friday|saturday|in \w+ (?:days?|weeks?|months?)|20\d{2}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b/i;

/** Keep income arriving after the proposed purchase out of its available cash. */
export function resolveSimulationScenario(question: string, symbol: string, code: string, now = new Date(), language: LanguageCode = 'en') {
    question = normalizeSimulationDates(question);
    const clauses = question.split(/\b(?:and|then|but)\b/i);
    const purchaseClause = clauses.find(clause => isHypotheticalSpendQuestion(clause));
    const horizon = simulationHorizon(purchaseClause && HAS_SCENARIO_DATE.test(purchaseClause) ? purchaseClause : question, now);
    let incomeBeforeSpend = 0;
    let incomeAfterSpend = 0;
    for (const clause of clauses) {
        const amount = extractHypotheticalIncome(clause, symbol, code, language);
        const incomeDate = HAS_SCENARIO_DATE.test(clause) ? simulationHorizon(clause, now).date : horizon.date;
        if (incomeDate <= horizon.date) incomeBeforeSpend += amount;
        else incomeAfterSpend += amount;
    }
    return { ...horizon, incomeBeforeSpend, incomeAfterSpend };
}
