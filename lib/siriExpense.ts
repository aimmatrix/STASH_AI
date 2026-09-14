import { currencyMinorUnitFactor, SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { CATEGORY_NAMES } from '../constants/Categories';
import { inferCategoryFromMerchant } from './transactionEmoji';

export class SiriInputError extends Error {}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function spokenInteger(text: string): number | null {
    const words = text.trim().toLowerCase().split(/[\s-]+/);
    if (words.length === 1 && ONES.includes(words[0])) return ONES.indexOf(words[0]);
    if (words.length <= 2 && TENS.includes(words[0])) {
        const units = words.length === 1 ? 0 : ONES.indexOf(words[1]);
        if (units >= 0 && units < 10) return (TENS.indexOf(words[0]) + 2) * 10 + units;
    }
    return null;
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

/** Strict single-purchase grammar: ambiguous input never becomes a guessed debit. */
export function parseSiriExpense(input: string, homeCurrency: string) {
    if (!(homeCurrency.toUpperCase() in SUPPORTED_CURRENCIES)) throw new SiriInputError('Please check your wallet currency in Stash AI.');
    const match = input.trim().replace(/[.!?]+$/, '').match(/^(?:(?:i\s+)?(?:just\s+)?(?:spent|paid)\s+)?(.+?)\s+(?:at|to)\s+(.+)$/i);
    if (!match) throw new SiriInputError("Say an amount and a shop, for example: I just spent ten pounds at McDonald's.");
    let money = match[1].trim();
    const merchant = match[2].trim().replace(/\s+(?:today|just now)$/i, '');
    if (!merchant || merchant.length > 120 || /\b(?:and (?:then |i )?(?:spent|paid)|yesterday|last (?:night|week)|tomorrow)\b|\b(?:and|then|plus)\s+(?:then\s+)?(?:[£€$]?\d|one |two |three |four |five |six |seven |eight |nine |ten )|[£€$]\s*\d|[,;]\s*\d|[\r\n]/i.test(merchant)) {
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
