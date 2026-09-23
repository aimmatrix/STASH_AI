import { currencyMinorUnitFactor, SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { CATEGORY_NAMES } from '../constants/Categories';
import { inferCategoryFromMerchant } from './transactionEmoji';

export class SiriInputError extends Error {}

/** One spoken purchase, ready for `log_siri_expense`. `via` says whether the
 * name is the shop ("at Tesco") or the thing bought ("for parking"). */
export interface SpokenExpense { amount: number; merchant: string; currency: string; category: string; via: 'place' | 'item' }

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const NUMBER_WORD = '(?:a|an|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)';

// Spoken currency words. "pounds" and "dollars" are resolved against the wallet
// (an EGP wallet's pounds are Egyptian; "$" is CAD for a CAD wallet).
const CURRENCY_WORD = '(?:pounds?|quid|sterling|euros?|us dollars|dollars?|bucks?|naira|rupees?|dirhams?|liras?|rials?|dalasi|yen|francs?|GBP|EUR|USD|CAD|AUD|NZD|JPY|INR|NGN|CHF|AED|TRY|OMR|EGP|GMD)';
const CURRENCY_CODES: Record<string, string> = {
    '£': 'GBP', gbp: 'GBP', quid: 'GBP', sterling: 'GBP',
    '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR',
    '₦': 'NGN', ngn: 'NGN', naira: 'NGN',
    '₹': 'INR', inr: 'INR', rupee: 'INR', rupees: 'INR',
    '¥': 'JPY', jpy: 'JPY', yen: 'JPY',
    '₺': 'TRY', try: 'TRY', lira: 'TRY', liras: 'TRY',
    aed: 'AED', dirham: 'AED', dirhams: 'AED',
    omr: 'OMR', rial: 'OMR', rials: 'OMR',
    gmd: 'GMD', dalasi: 'GMD',
    chf: 'CHF', franc: 'CHF', francs: 'CHF',
    egp: 'EGP', usd: 'USD', 'us dollars': 'USD', cad: 'CAD', aud: 'AUD', nzd: 'NZD',
};
// Symbols in any position before the number; spoken codes only when upper-case and
// followed by an amount, so "Try Thai" is a restaurant, not Turkish lira.
const PREFIX = new RegExp(`^(?:([£€$₦₹¥₺])\\s*|(GBP|EUR|USD|CAD|AUD|NZD|JPY|INR|NGN|CHF|AED|TRY|OMR|EGP|GMD)\\s*(?=\\d|${NUMBER_WORD}\\b))`);
const DOLLAR_WALLETS = ['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD'];
const CENT_WALLETS = [...DOLLAR_WALLETS, 'EUR'];
// The RPC's own allowlist: Savings is a transfer, never a spoken purchase.
const EXPENSE_CATEGORIES = CATEGORY_NAMES.filter(name => name !== 'Savings');
const LEDGER_DECIMALS = 2; // transactions.amount is numeric(12,2)
const MAX_AMOUNT = 1_000_000; // mirrors log_siri_expense

const EXAMPLES: Record<string, string> = {
    GBP: '£15 at Tesco', EUR: '€15 at Lidl', USD: '$15 at Target', CAD: '$15 at Loblaws',
    AUD: '$15 at Woolworths', NGN: '5,000 naira at Shoprite', AED: '50 dirhams at Carrefour',
};
const example = (currency: string) => `“${EXAMPLES[currency] ?? '15 at the shop'}”`;
const askAgain = (currency: string) => `Say the amount and where, like ${example(currency)}.`;

// A connector alone is not enough: merchants such as Five Guys and Marks and
// Spencer are valid. The following phrase must also look like another amount
// followed by its currency or a second shop delimiter.
const SECONDARY_AMOUNT = `(?:(?:(?:[£€$₦₹¥₺]|${CURRENCY_WORD})\\s*)?\\d+(?:\\.\\d+)?k?|${NUMBER_WORD})(?:[\\s-]+(?:${NUMBER_WORD}|and|k))*`;
const SECOND_PURCHASE = new RegExp(
    `(?:\\b(?:and|then|plus|also|with|but)\\s+(?:(?:i\\s+)?(?:just\\s+)?(?:spent|paid)\\s+)?(?:another\\s+)?${SECONDARY_AMOUNT}(?:\\s+(?:${CURRENCY_WORD}|at|to|in|on|for)\\b|\\s*$)|[,;]\\s*(?:i\\s+)?(?:just\\s+)?(?:spent|paid)\\s+)`,
    'i',
);
// Any amount inside the shop or item text means a second purchase or a range
// ("20 to 25 pounds at Tesco"): never guess which one was meant.
// "2k" and "two k" are amounts too ("suya 2k and keke 1k"), though a 4K TV is not.
// So is a bare price no shop is named after ("suya 2000 keke", "2k suya 500
// keke"): three or more digits, thousands commas or pence. "Studio 54" and
// "iPhone 15" keep their numbers.
const MONEY_INSIDE = new RegExp(`[£€$₦₹¥₺]\\s*\\d|\\d\\s*(?:${CURRENCY_WORD}|p|pence)\\b|\\b${NUMBER_WORD}(?:[\\s-]+${NUMBER_WORD})*\\s+(?:${CURRENCY_WORD}|k)\\b|\\b\\d+(?:\\.\\d+)?\\s?k\\b(?!\\s*(?:tv|monitor|screen|display|video)\\b)|(?:^|\\s)(?:\\d{3,}|\\d{1,3}(?:,\\d{3})+|\\d+\\.\\d{1,2})(?=\\s|$)|[,;]\\s*\\d|[\\r\\n]`, 'i');
// An amount beside a connector is a second purchase: "suya 2000 and keke",
// "Greggs and 3 Costa", "suya and five hundred keke". Names like "Marks and
// Spencer" and "coffee and a croissant" have no amount there.
const AMOUNT_BY_CONNECTOR = new RegExp(`(?:\\d\\s*k?|\\b(?:hundred|thousand|million|grand|k))\\b\\s*(?:[,;&]|\\s(?:and|plus|then)\\s)|\\b(?:and|plus|then)\\s+[£€$₦₹¥₺]?\\s*\\d|(?:[,;&]|\\b(?:and|plus|then)\\b)\\s*(?:${NUMBER_WORD}[\\s-]+)*(?:hundred|thousand|million|grand|k)\\b`, 'i');
const WEEKDAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const NON_TODAY_REFERENCE = new RegExp(`\\b(?:yesterday|tomorrow|last\\s+(?:night|week|month|year|${WEEKDAY})|(?:on|this\\s+past)\\s+${WEEKDAY}|\\d{4}-\\d{2}-\\d{2}|(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|a\\s+few|a\\s+couple\\s+of)\\s+(?:days?|weeks?|months?)\\s+ago|on\\s+(?:the\\s+)?(?:(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?)?${MONTH}(?:\\s+\\d{1,2}(?:st|nd|rd|th)?)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}))\\b`, 'i');
const NOT_A_PURCHASE = /\b(?:do not|don't|did not|didn't|never|not|refund(?:ed)?|return(?:ed)?|owes?|owed|lent|borrow(?:ed)?)\b/i;
const INCOME = /\b(?:got paid|get paid|been paid|was paid|received|earned|income|salary|wages|cashback)\b/i;

// Spoken framing around the purchase itself.
const LEADING_FILLER = /^(?:(?:hey|hi|ok|okay|so|um+|uh+|erm?)\b[,.]?\s*)+/i;
const LEADING_APP_NAME = /^stash(?:\s+ai)?(?:\s+(?:it|this|that))?\b[,.:]?\s*/i;
const POLITE_SUFFIX = /[,.]?\s*\b(?:please|thanks|thank you|cheers|ta)\b\s*[.!]*$/i;
const LOGGING_PREFIX = /^(?:(?:please\s+)?(?:log|record|add|save)(?:\s+(?:this|that|it))?[:,]?\s+)/i;
const CONFIRMATION_SUFFIX = /[.!?]\s*(?:log(?:\s+(?:that|it))?|record(?:\s+(?:that|it))?|save(?:\s+(?:that|it))?|add(?:\s+(?:that|it))?|easy)\s*[.!?]*$/i;
const TRAILING_COMMAND = /\s+(?:log|record|save|add)\s+(?:that|it)\s*[.!?]*$/i;
const PAYMENT_METHOD = /\s+(?:(?:on|with|using|by|via)\s+(?:my\s+|the\s+|a\s+)?(?:(?:debit|credit|bank)\s+)?card|(?:in|with)\s+cash|(?:on|with|using|via)\s+(?:apple|google|samsung)\s+pay|contactless)\b/gi;
const TODAY_SUFFIX = /\s+(?:today|just now|right now|this (?:morning|afternoon|evening|lunchtime)|earlier(?: today| on)?|tonight|a (?:minute|moment|second) ago|(?:a few|\d+|an?|one|two|three|five|ten|twenty|thirty) (?:minutes?|mins?|hours?) ago)$/i;

const SUBJECT = "(?:(?:i|we)\\s+|(?:i|we)['’]?ve\\s+)?";
const ADVERB = '(?:(?:have|had)\\s+)?(?:just\\s+|also\\s+|already\\s+)?';
const SPEND_VERB = new RegExp(`^${SUBJECT}${ADVERB}(?:spent|spend|paid|pay|dropped|blew)\\s+`, 'i');
const BUY_VERB = new RegExp(`^${SUBJECT}${ADVERB}(?:bought|buy|got|grabbed|picked up|had)\\s+`, 'i');
const PLACE = '(?:at|in|from|to|@)';
const ITEM = '(?:on|for|of)';
// "£15 (on groceries) at Tesco"
const MONEY_ITEM_PLACE = new RegExp(`^(.+?)\\s+(?:${ITEM}\\s+(.+?)\\s+)?${PLACE}\\s+(.+)$`, 'i');
// "£3 for parking", "£4.20 on a coffee", "£20 of petrol"
const MONEY_ITEM = new RegExp(`^(.+?)\\s+${ITEM}\\s+(.+)$`, 'i');
// after "bought": "groceries at Tesco for £15", "lunch for £8 (at Pret)"
const ITEM_PLACE_MONEY = new RegExp(`^(.+?)\\s+(?:at|in|from)\\s+(.+?)\\s+for\\s+(.+)$`, 'i');
const ITEM_MONEY_PLACE = new RegExp(`^(.+?)\\s+for\\s+(.+?)(?:\\s+(?:at|in|from)\\s+(.+))?$`, 'i');
// Money first with no preposition needs a digit, a currency or a scale word.
const MONEY_MARKER = new RegExp(`\\d|[£€$₦₹¥₺]|\\b(?:${CURRENCY_WORD}|hundred|thousand|million|grand|k|fiver|tenner)\\b`, 'i');
// ...and the name after it must not start with the rest of the amount ("naira",
// "k", "50p", "one HUNDRED pence") or a preposition, which the readings above
// already handle.
const UNIT_OR_CONNECTOR = /^(?:pounds?|quid|sterling|euros?|us dollars|dollars?|bucks?|naira|rupees?|dirhams?|liras?|rials?|dalasi|yen|francs?|k|p|pence|cents?|hundred|thousand|million|grand|and|at|in|from|to|@|on|for|of)(?:\s|$)/i;
const CODE_FIRST = /^(?:GBP|EUR|USD|CAD|AUD|NZD|JPY|INR|NGN|CHF|AED|TRY|OMR|EGP|GMD)\b/;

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
    // English speech: commas group thousands; never reinterpret an ambiguous 10,50.
    // Two decimals at most: the ledger stores pence, and "1.500" is not £1.50.
    if (/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) return Number(value.replace(/,/g, ''));
    // Thousands the way Nigerian prices are written and said: "3.5k", "2K", "two k".
    const thousands = value.match(/^(.+?)\s*k$/i);
    if (thousands) {
        const base = /\d/.test(thousands[1])
            ? (/^\d+(?:\.\d{1,3})?$/.test(thousands[1]) ? Number(thousands[1]) : null)
            : spokenInteger(thousands[1]);
        return base !== null && base > 0 && base < 1000 ? Math.round(base * 1000) : null;
    }
    return spokenInteger(value);
}

/** "twelve ninety nine" → 12.99, the everyday way to read a price aloud. */
function spokenPrice(text: string): number | null {
    const words = text.trim().toLowerCase().split(/[\s-]+/);
    let price: number | null = null;
    for (let split = 1; split < words.length; split++) {
        const major = spokenInteger(words.slice(0, split).join(' '));
        const minor = spokenInteger(words.slice(split).join(' '));
        if (major === null || minor === null || minor < 10 || minor > 99) continue;
        if (price !== null) return null;
        price = major + minor / 100;
    }
    return price;
}

function resolveCurrency(token: string, home: string): string {
    const word = token.toLowerCase();
    if (word === '$' || /^(?:dollars?|bucks?)$/.test(word)) {
        if (!DOLLAR_WALLETS.includes(home)) throw new SiriInputError('Please use a currency code, such as USD, for that amount.');
        return home;
    }
    if (/^pounds?$/.test(word)) return home === 'EGP' ? 'EGP' : 'GBP';
    return CURRENCY_CODES[word] ?? token.toUpperCase();
}

/**
 * Parses just the amount ("£15", "fifteen pounds fifty", "a fiver", "80p").
 * Returns null when the text is not an amount at all, so the caller can try
 * another reading; throws only for a real amount that cannot be logged.
 */
function parseMoney(span: string, home: string): { amount: number; currency: string } | null {
    let text = span.trim().replace(/\s+/g, ' ');
    if (!text || text.length > 60) return null;
    const slang = text.match(/^(?:a\s+)?(tenner|fiver)$/i);
    if (slang) text = slang[1].toLowerCase() === 'tenner' ? '10 pounds' : '5 pounds';
    text = text.replace(/^(.+?)\s+grand$/i, '$1 thousand');
    text = text.replace(/^(\d[\d,]*(?:\.\d+)?)\s*([£€$₦₹¥₺])$/, '$2$1');
    // Nigerians type naira as N: "N3,500", "n500". Only in a naira wallet, so N26 stays a name elsewhere.
    if (home === 'NGN') text = text.replace(/^(?:n|naira)\s*(?=\d)/i, '₦');

    const currencies: string[] = [];
    const prefix = text.match(PREFIX);
    if (prefix) {
        currencies.push(resolveCurrency(prefix[1] ?? prefix[2], home));
        text = text.slice(prefix[0].length).trim();
    }
    let major: string | null = text;
    let minor: string | null = null;
    // "15 pounds", "ten pounds and fifty pence", "10 pounds 50", "15 quid 50p"
    const suffix = text.match(new RegExp(`^(.+?)\\s+(${CURRENCY_WORD})(?:\\s+(?:and\\s+)?(.+?))?$`, 'i'));
    if (suffix) {
        currencies.push(resolveCurrency(suffix[2], home));
        major = suffix[1];
        minor = suffix[3]?.replace(/\s*(?:pence|penny|pennies|cents?|p)$/i, '') ?? null;
    } else {
        // "80p", "fifty pence", "50 cents", and "£15 and 50p" after a prefix
        // "p" must follow a digit or stand alone, so "Tesco shop" is never pence.
        const small = text.match(/^(.*\d)\s*(p|pence|pennies|cents?)$/i) ?? text.match(/^(.+?)\s+(p|pence|penny|pennies|cents?)$/i);
        if (small) {
            const cents = /^c/i.test(small[2]);
            if (cents && !CENT_WALLETS.includes(home)) throw new SiriInputError('Please use a currency code, such as USD, for that amount.');
            currencies.push(cents ? home : 'GBP');
            const whole = small[1].match(/^(.+?)\s+(?:and\s+)?(\S+(?:[\s-]\S+)?)$/);
            if (numericAmount(small[1]) === null && whole) { major = whole[1]; minor = whole[2]; }
            else { major = null; minor = small[1]; }
        }
    }
    const marked = currencies.length > 0;
    if (currencies.some(code => code !== currencies[0])) throw new SiriInputError('Please use one currency for the purchase.');
    const currency = currencies[0] ?? home;

    let amount: number | null = 0;
    if (major !== null) amount = numericAmount(major) ?? (!suffix && minor === null && currencyMinorUnitFactor(currency) === 100 ? spokenPrice(major) : null);
    if (amount === null) {
        if (marked) throw new SiriInputError(`I didn't catch the amount. ${askAgain(home)}`);
        return null;
    }
    if (minor !== null) {
        const small = numericAmount(minor);
        if (small === null || !Number.isInteger(small) || small < 0 || small > 99 || (major !== null && /\./.test(major))
            || currencyMinorUnitFactor(currency) !== 100) {
            throw new SiriInputError('Please say the amount again, for example ten pounds fifty.');
        }
        amount += small / 100;
    }
    if (currency !== home) throw new SiriInputError(`Your manual wallet uses ${home}. Add purchases in other currencies in the app.`);
    const factor = 10 ** LEDGER_DECIMALS;
    if (!Number.isFinite(amount) || amount <= 0) throw new SiriInputError(`Please say an amount above zero, like ${example(home)}.`);
    if (amount > MAX_AMOUNT) throw new SiriInputError('Voice logging handles amounts up to 1,000,000. Add bigger ones in the app.');
    if (Math.abs(amount * factor - Math.round(amount * factor)) > 0.00001) {
        throw new SiriInputError('Please say the amount to two decimal places, for example 4.20.');
    }
    return { amount: Math.round(amount * factor) / factor, currency };
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A shop or item name, cleaned for the ledger. Throws for a second purchase. */
function cleanName(raw: string | undefined, kind: 'place' | 'item'): string | null {
    if (!raw) return null;
    let name = raw.trim()
        .replace(/^(?:at|in|from|to|@)\s+/i, '')
        .replace(/[,;:]?\s*(?:(?:i|we)\s+)?(?:(?:have|just)\s+)*(?:spent|paid)$/i, '')
        .replace(/\s+(?:for|cost|costs|cost me|was)$/i, '')
        .trim();
    if (kind === 'item') name = name.replace(/^(?:a|an|the|some|my|our|a bit of|a couple of)\s+/i, '');
    else name = name.replace(/^the\s+(?=[a-z])/, '');
    if (!name) return null;
    if (MONEY_INSIDE.test(name) || SECOND_PURCHASE.test(name) || AMOUNT_BY_CONNECTOR.test(name)) {
        throw new SiriInputError('One purchase at a time, please: one amount and one shop.');
    }
    if (name.length > 120 || /^(?:i|i['’]m|i['’]ve|we|you|he|she|they|it['’]s)\b/i.test(name)) return null;
    return capitalise(name);
}

function categoryFor(...names: (string | null)[]): string {
    for (const name of names) {
        const inferred = name ? inferCategoryFromMerchant(name) : null;
        if (inferred && EXPENSE_CATEGORIES.includes(inferred)) return inferred;
    }
    return 'Other';
}

function normalise(input: string): string {
    let phrase = input.replace(/\s+/g, ' ').trim();
    phrase = phrase.replace(LEADING_FILLER, '').replace(LEADING_APP_NAME, '');
    phrase = phrase.replace(CONFIRMATION_SUFFIX, '').trim();
    phrase = phrase.replace(POLITE_SUFFIX, '').replace(/^please\b[,]?\s*/i, '');
    phrase = phrase.replace(TRAILING_COMMAND, '').trim();
    phrase = phrase.replace(LOGGING_PREFIX, '').trim();
    phrase = phrase.replace(/[.!]+$/, '').trim();
    phrase = phrase.replace(PAYMENT_METHOD, '').replace(TODAY_SUFFIX, '').trim();
    return phrase;
}

type Reading = { money: string; place?: string; item?: string };

/** Every way this sentence can be read, most specific first. */
function readings(phrase: string): Reading[] {
    const out: Reading[] = [];
    const bought = BUY_VERB.test(phrase);
    const body = phrase.replace(SPEND_VERB, '').replace(BUY_VERB, '');
    const moneyFirst = body.match(MONEY_ITEM_PLACE);
    if (moneyFirst) {
        // "£15 at Tesco for groceries": a lower-case tail is the item, while
        // "£20 at Fish for Thought" keeps its capitalised name whole.
        const tail = moneyFirst[3].match(/^(.+?)\s+(?:for|on)\s+([a-z][^A-Z]*)$/);
        out.push({ money: moneyFirst[1], item: moneyFirst[2] ?? tail?.[2], place: tail ? tail[1] : moneyFirst[3] });
    }
    const moneyItem = body.match(MONEY_ITEM);
    // "£3 for parking", "£9.99 for Netflix": the item names the purchase.
    if (moneyItem) out.push({ money: moneyItem[1], item: moneyItem[2] });
    if (bought) {
        const itemPlace = body.match(ITEM_PLACE_MONEY);
        if (itemPlace) out.push({ item: itemPlace[1], place: itemPlace[2], money: itemPlace[3] });
        const itemMoney = body.match(ITEM_MONEY_PLACE);
        if (itemMoney) out.push({ item: itemMoney[1], money: itemMoney[2], place: itemMoney[3] });
    }
    // Shop first: "Tesco £15", "Tesco for fifteen pounds", "lunch cost me £8".
    // The longest trailing amount wins, so "Five Guys twenty one pounds" keeps its name.
    const words = body.split(' ');
    for (let split = 1; split < words.length; split++) {
        const lead = words.slice(0, split).join(' ');
        const shop = lead.match(/^(.+?)\s+at\s+(.+)$/i);
        out.push(shop && !bought
            ? { money: words.slice(split).join(' '), item: shop[1], place: shop[2] }
            : { money: words.slice(split).join(' '), [bought ? 'item' : 'place']: lead });
    }
    // Money first with no preposition: "₦3,500 bolt ride", "£4.50 Greggs", "3.5k bolt".
    // The longest leading amount wins, so "200 naira pure water" keeps its naira.
    // It must look like money, so "Five Guys" and "One Stop" stay shop names.
    for (let split = words.length - 1; split >= 1; split--) {
        const money = words.slice(0, split).join(' ');
        const rest = words.slice(split).join(' ');
        if (MONEY_MARKER.test(money) && !UNIT_OR_CONNECTOR.test(rest) && !CODE_FIRST.test(rest)) out.push({ money, item: rest });
    }
    return out;
}

/** Strict single-purchase grammar: ambiguous input never becomes a guessed debit. */
export function parseSiriExpense(input: string, homeCurrency: string): SpokenExpense {
    const home = homeCurrency.toUpperCase();
    if (!(home in SUPPORTED_CURRENCIES)) throw new SiriInputError('Please check your wallet currency in Stash AI.');
    if (INCOME.test(input)) throw new SiriInputError('That sounds like money coming in. Add income in the app.');
    if (/\?|[\r\n]/.test(input.trim()) || NOT_A_PURCHASE.test(input)) throw new SiriInputError(`Please say one purchase you made today, like ${example(home)}.`);
    const phrase = normalise(input);
    if (NON_TODAY_REFERENCE.test(phrase)) throw new SiriInputError("Voice logging adds today's purchases. Add older ones in the app.");

    let firstError: SiriInputError | null = null;
    for (const reading of readings(phrase)) {
        let money: { amount: number; currency: string } | null;
        try {
            money = parseMoney(reading.money, home);
        } catch (error) {
            if (!(error instanceof SiriInputError)) throw error;
            firstError ??= error;
            continue;
        }
        if (!money) continue;
        // A second amount in the shop or item text is never a different reading.
        const place = cleanName(reading.place, 'place');
        const item = cleanName(reading.item, 'item');
        const merchant = place ?? item;
        if (!merchant) continue;
        return { amount: money.amount, merchant, currency: money.currency, category: categoryFor(place, item), via: place ? 'place' : 'item' };
    }
    if (firstError) throw firstError;
    // An amount with no shop ("I spent £15") gets a pointed question instead.
    const body = phrase.replace(SPEND_VERB, '').replace(BUY_VERB, '');
    let amountOnly = false;
    try { amountOnly = !!parseMoney(body, home); } catch { /* not an amount on its own */ }
    throw new SiriInputError(amountOnly ? `Where was that? Say the shop too, like ${example(home)}.` : askAgain(home));
}

/** Non-throwing preview for live transcripts. */
export function previewSpokenExpense(input: string, homeCurrency: string): SpokenExpense | null {
    try { return parseSiriExpense(input, homeCurrency); } catch { return null; }
}

/**
 * The figure is money beyond doubt: a currency symbol, code or word, a "k"
 * suffix, or the naira "N" prefix. A bare number is not: "Forever 21",
 * "7 Eleven", "2 coffees" and "99p Store" are names someone typed.
 */
const CLEAR_MONEY_RE = /[£$€₦]\s?\d|\b(?:gbp|ngn|usd|eur)\s?\d|\d\s?(?:gbp|ngn|usd|eur|naira|pounds?|quid|dollars?|euros?)\b|\b\d+(?:[.,]\d+)?\s?k\b/i;
/** The naira prefix is a capital N only ("N3500 suya"). */
const NAIRA_N_RE = /\bN\s?\d/;

/**
 * A typed name line ("3.5k bolt", "£4.50 Greggs") read as amount + name, only
 * when the amount is clearly money. The + sheet uses this, never the looser
 * spoken grammar, so a shop name with a number in it stays a name.
 */
export function previewTypedExpense(input: string, homeCurrency: string): SpokenExpense | null {
    const text = String(input ?? '');
    if (!CLEAR_MONEY_RE.test(text) && !NAIRA_N_RE.test(text)) return null;
    return previewSpokenExpense(input, homeCurrency);
}

export { EXPENSE_CATEGORIES };
