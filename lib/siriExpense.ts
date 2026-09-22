import { currencyMinorUnitFactor, SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { CATEGORY_NAMES } from '../constants/Categories';
import { inferCategoryFromMerchant } from './transactionEmoji';

export class SiriInputError extends Error {}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const NUMBER_WORD = '(?:a|an|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)';

// A connector alone is not enough: merchants such as Five Guys and Marks and
// Spencer are valid. The following phrase must also look like another amount
// followed by its currency or a second shop delimiter.
const SECONDARY_CURRENCY = '(?:pounds?|quid|euros?|us dollars|dollars?|GBP|EUR|USD|CAD|AUD|NZD|JPY|INR|NGN|CHF|AED|TRY|OMR|EGP|GMD)';
const SECONDARY_AMOUNT = `(?:(?:(?:[£€$]|${SECONDARY_CURRENCY})\\s*)?\\d+(?:\\.\\d+)?|${NUMBER_WORD})(?:[\\s-]+(?:${NUMBER_WORD}|and))*`;
const SECOND_PURCHASE = new RegExp(
    `(?:\\b(?:and|then|plus)\\s+(?:(?:i\\s+)?(?:just\\s+)?(?:spent|paid)\\s+)?${SECONDARY_AMOUNT}(?:\\s+(?:${SECONDARY_CURRENCY}|at|to)\\b|\\s*$)|[,;]\\s*(?:i\\s+)?(?:just\\s+)?(?:spent|paid)\\s+)`,
    'i',
);
const NON_TODAY_REFERENCE = /\b(?:yesterday|tomorrow|last\s+(?:night|week|month|year)|(?:on\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d{2}-\d{2}|(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+days?\s+ago|on\s+(?:(?:\d{1,2}\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+\d{1,2})?|\d{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)))\b/i;

function spokenInteger(text: string): number | null {
    const words = text.trim().toLowerCase().split(/[\s-]+/);
    if (!words.length || words.some(word => !word)) return null;
    let total = 0;
    let current = 0;
    let lastLargeScale = Number.POSITIVE_INFINITY;
    let canUseAnd = false;
    let previousWasTens = false;
    let endedWithAnd = false;

    for (const word of words) {
        if (word === 'and') {
            if (!canUseAnd) return null;
            canUseAnd = false;
            previousWasTens = false;
            endedWithAnd = true;
            continue;
        }
        if (word === 'a' || word === 'an') {
            if (current !== 0 || previousWasTens) return null;
            current = 1;
            canUseAnd = false;
            endedWithAnd = false;
            continue;
        }
        const one = ONES.indexOf(word);
        if (one >= 0) {
            if ((previousWasTens && one > 0 && one < 10) || current === 0 || current % 100 === 0) current += one;
            else return null;
            canUseAnd = false;
            previousWasTens = false;
            endedWithAnd = false;
            continue;
        }
        const tens = TENS.indexOf(word);
        if (tens >= 0) {
            if ((current !== 0 && current % 100 !== 0) || previousWasTens) return null;
            current += (tens + 2) * 10;
            canUseAnd = false;
            previousWasTens = true;
            endedWithAnd = false;
            continue;
        }
        if (word === 'hundred') {
            if (current < 1 || current > 9 || previousWasTens) return null;
            current *= 100;
            canUseAnd = true;
            previousWasTens = false;
            endedWithAnd = false;
            continue;
        }
        const scale = word === 'thousand' ? 1_000 : word === 'million' ? 1_000_000 : 0;
        if (!scale || current < 1 || scale >= lastLargeScale) return null;
        total += current * scale;
        current = 0;
        lastLargeScale = scale;
        canUseAnd = true;
        previousWasTens = false;
        endedWithAnd = false;
    }
    return endedWithAnd ? null : total + current;
}

function numericAmount(text: string): number | null {
    const value = text.trim();
    // English Siri: commas group thousands; never reinterpret an ambiguous 10,50.
    if (/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,3})?$/.test(value)) return Number(value.replace(/,/g, ''));
    return spokenInteger(value);
}

const CURRENCY_CODES: Record<string, string> = {
    '£': 'GBP', gbp: 'GBP', pound: 'GBP', pounds: 'GBP', quid: 'GBP',
    '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR',
    usd: 'USD', 'us dollars': 'USD', cad: 'CAD', aud: 'AUD',
    aed: 'AED', try: 'TRY', omr: 'OMR', egp: 'EGP', gmd: 'GMD', nzd: 'NZD', jpy: 'JPY', inr: 'INR', ngn: 'NGN', chf: 'CHF',
};

const SPEND_ACTION = '(?:(?:i\\s+)?(?:(?:have\\s+)?just\\s+|have\\s+)?(?:spent|paid)\\s+)?';
const REQUIRED_SPEND_ACTION = '(?:i\\s+)?(?:(?:have\\s+)?just\\s+|have\\s+)?(?:spent|paid)\\s+';
const CURRENCY_LEAD = '(?:£|€|\\$|GBP|EUR|USD|CAD|AUD|NZD|JPY|INR|NGN|CHF|AED|TRY|OMR|EGP|GMD)';
const AMOUNT_FIRST = new RegExp(`^${SPEND_ACTION}(.+?)\\s+(?:at|to)\\s+(.+)$`, 'i');
const MERCHANT_FIRST_WITH_ACTION_FOR = new RegExp(`^${REQUIRED_SPEND_ACTION}at\\s+(.+?)\\s+for\\s+(.+)$`, 'i');
const MERCHANT_FIRST_WITH_ACTION_CURRENCY = new RegExp(`^${REQUIRED_SPEND_ACTION}at\\s+(.+?)\\s+(${CURRENCY_LEAD}\\s*.+)$`, 'i');
const MERCHANT_FIRST_FOR = new RegExp(`^(?:at\\s+)?(.+?)\\s+for\\s+(.+)$`, 'i');
const MERCHANT_FIRST_CURRENCY = new RegExp(`^(?:at\\s+)?(.+?)\\s+(${CURRENCY_LEAD}\\s*.+)$`, 'i');
const LOGGING_PREFIX = /^(?:(?:please\s+)?(?:log|record|add)(?:\s+(?:this|that|it))?[:,]?\s+)/i;
const CONFIRMATION_SUFFIX = /[.!?]\s*(?:log(?:\s+(?:that|it))?|record(?:\s+(?:that|it))?|save(?:\s+(?:that|it))?|add(?:\s+(?:that|it))?|easy)\s*[.!?]*$/i;
const TRAILING_COMMAND = /\s+(?:log|record|save|add)\s+(?:that|it)\s*[.!?]*$/i;
const UNSAFE_INTENT = /\b(?:do not|don't|did not|didn't|never|not|refund(?:ed)?|return(?:ed)?)\b/i;

function normaliseSiriExpensePhrase(input: string): string {
    let phrase = input.trim();
    phrase = phrase.replace(CONFIRMATION_SUFFIX, '').trim();
    phrase = phrase.replace(TRAILING_COMMAND, '').trim();
    phrase = phrase.replace(LOGGING_PREFIX, '').trim();
    return phrase.replace(/[.!?]+$/, '').trim();
}

/** Strict single-purchase grammar: ambiguous input never becomes a guessed debit. */
export function parseSiriExpense(input: string, homeCurrency: string) {
    if (!(homeCurrency.toUpperCase() in SUPPORTED_CURRENCIES)) throw new SiriInputError('Please check your wallet currency in Stash AI.');
    if (/\?/.test(input) || UNSAFE_INTENT.test(input)) throw new SiriInputError('Please say one purchase you made today, with the amount and shop.');
    const phrase = normaliseSiriExpensePhrase(input);
    const merchantFirstWithAction = phrase.match(MERCHANT_FIRST_WITH_ACTION_FOR) || phrase.match(MERCHANT_FIRST_WITH_ACTION_CURRENCY);
    const amountFirst = phrase.match(AMOUNT_FIRST);
    const merchantFirst = merchantFirstWithAction || (!amountFirst && (phrase.match(MERCHANT_FIRST_FOR) || phrase.match(MERCHANT_FIRST_CURRENCY)));
    const match = merchantFirst || amountFirst;
    if (!match) throw new SiriInputError("Say an amount and a shop, for example: I just spent ten pounds at McDonald's.");
    const isMerchantFirst = !!merchantFirst;
    let money = match[isMerchantFirst ? 2 : 1].trim();
    const merchant = match[isMerchantFirst ? 1 : 2].trim().replace(/\s+(?:today|just now|this morning|this afternoon|this evening|earlier today)$/i, '');
    if (!merchant || merchant.length > 120 || NON_TODAY_REFERENCE.test(merchant) || SECOND_PURCHASE.test(merchant) || /[£€$]\s*\d|[,;]\s*\d|[\r\n]/.test(merchant)) {
        throw new SiriInputError('Please describe one purchase made today, with just the shop name after the amount.');
    }
    let currency = homeCurrency.toUpperCase();
    const currencies: string[] = [];
    const resolveCurrency = (token: string) => {
        if (token === '$' || /^dollars?$/i.test(token)) {
            if (!['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD'].includes(currency)) {
                throw new SiriInputError('Please use a currency code, such as USD, for that amount.');
            }
            return currency;
        }
        return CURRENCY_CODES[token.toLowerCase()];
    };
    const prefix = money.match(/^(£|€|\$|GBP|EUR|USD|CAD|AUD|NZD|JPY|INR|NGN|CHF|AED|TRY|OMR|EGP|GMD)\s*/i);
    if (prefix) { currencies.push(resolveCurrency(prefix[1])); money = money.slice(prefix[0].length); }
    // Includes "ten pounds and fifty pence" as well as dictated "10 pounds 50".
    const suffix = money.match(/^(.+?)\s+(pounds?|quid|euros?|us dollars|dollars?|GBP|EUR|USD|CAD|AUD|NZD|JPY|INR|NGN|CHF|AED|TRY|OMR|EGP|GMD)(?:\s+(?:and\s+)?(.+?)(?:\s+(?:pence|penny|pennies|cents?))?)?$/i);
    let fraction = 0;
    if (suffix) {
        currencies.push(resolveCurrency(suffix[2]));
        money = suffix[1];
        if (suffix[3]) {
            const minor = numericAmount(suffix[3]);
            if (minor === null || !Number.isInteger(minor) || minor < 0 || minor > 99 || /\./.test(money)
                || currencyMinorUnitFactor(currencies[currencies.length - 1]) !== 100) {
                throw new SiriInputError('Please say the amount again, for example ten pounds and fifty pence.');
            }
            fraction = minor / 100;
        }
    }
    if (currencies.some(c => c !== currencies[0])) throw new SiriInputError('Please use one currency for the purchase.');
    currency = currencies[0] || currency;
    if (currency !== homeCurrency.toUpperCase()) {
        throw new SiriInputError(`Your manual wallet uses ${homeCurrency}. Please add purchases in another currency in Stash AI.`);
    }
    const base = numericAmount(money);
    const amount = (base ?? NaN) + fraction;
    const factor = currencyMinorUnitFactor(currency);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000 || Math.abs(amount * factor - Math.round(amount * factor)) > 0.00001) {
        throw new SiriInputError('Please say a positive amount with the correct currency precision, for example ten pounds.');
    }
    const inferred = inferCategoryFromMerchant(merchant);
    return { amount: Math.round(amount * factor) / factor, merchant, currency, category: inferred && CATEGORY_NAMES.includes(inferred) ? inferred : 'Other' };
}
