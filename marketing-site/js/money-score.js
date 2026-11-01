/*
 * GENERATED FILE. DO NOT EDIT.
 * Regenerate with: node scripts/site/build-site-bundles.js
 *
 * The Stash app's own money score for the website: window.StashMoneyScore.
 * It is the app's TypeScript (same lib files the Money Scan screen uses),
 * transpiled with no changes to the maths, so the site and the app score the
 * same statement identically. Edit the lib files, then regenerate.
 *
 * Sources:
 *   constants/Categories.ts
 *   constants/Currencies.ts
 *   lib/budgetCategories.ts
 *   lib/currencyBidi.ts
 *   lib/i18n/translationStore (stub: identity, site is English-only)
 *   lib/nameSeparators.ts
 *   lib/scoreBands.ts
 *   lib/spendingAudit.ts
 *   lib/statementAnalysis.ts
 *   lib/statementScore.ts
 *   lib/subscriptionMath.ts
 *   lib/transactionFilters.ts
 */
(function (root) {
"use strict";
var defs = {
"constants/Categories": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CATEGORY_COLORS = exports.CATEGORY_EMOJIS = exports.CATEGORY_NAMES = exports.CATEGORIES = void 0;
exports.CATEGORIES = [
    { name: 'Food', emoji: '\ud83c\udf54', color: '#F59E0B' },
    { name: 'Transport', emoji: '\ud83d\ude86', color: '#3B82F6' },
    { name: 'Housing', emoji: '\ud83c\udfe0', color: '#06B6D4' },
    { name: 'Bills', emoji: '\ud83d\udca1', color: '#EF4444' },
    { name: 'Shopping', emoji: '\ud83d\udecd\ufe0f', color: '#EC4899' },
    { name: 'Entertainment', emoji: '\ud83c\udfac', color: '#8B5CF6' },
    { name: 'Health', emoji: '\ud83d\udc8a', color: '#14B8A6' },
    { name: 'Subscriptions', emoji: '\ud83d\udd01', color: '#6366F1' },
    { name: 'Savings', emoji: '\ud83d\udcb0', color: '#10B981' },
    { name: 'Other', emoji: '\ud83d\udce6', color: '#64748B' },
];
exports.CATEGORY_NAMES = exports.CATEGORIES.map(c => c.name);
exports.CATEGORY_EMOJIS = Object.fromEntries(exports.CATEGORIES.map(c => [c.name, c.emoji]));
exports.CATEGORY_COLORS = Object.fromEntries(exports.CATEGORIES.map(c => [c.name, c.color]));
},
"constants/Currencies": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatMoneyAnyCurrency = exports.formatMoneyWholeAnyCurrency = exports.formatMoneyWhole = exports.formatMoney = exports.roundMoney = exports.toAccountMinor = exports.currencyMinorUnitFactor = exports.currencyFractionDigits = exports.CURRENCY_TO_REGION_CODE = exports.REGIONS = exports.COUNTRIES = exports.CURRENCY_LIST = exports.SUPPORTED_CURRENCIES = void 0;
exports.isBankLinkSupported = isBankLinkSupported;
exports.countryByValue = countryByValue;
exports.getReviewCurrencyCode = getReviewCurrencyCode;
exports.regionCodeForCurrency = regionCodeForCurrency;
exports.SUPPORTED_CURRENCIES = {
    GBP: {
        code: 'GBP',
        symbol: '\u00a3',
        locale: 'en-GB',
        name: 'British Pound',
    },
    EUR: {
        code: 'EUR',
        symbol: '\u20ac',
        locale: 'de-DE',
        name: 'Euro',
    },
    USD: {
        code: 'USD',
        symbol: '$',
        locale: 'en-US',
        name: 'US Dollar',
    },
    CAD: {
        code: 'CAD',
        symbol: 'CA$',
        locale: 'en-CA',
        name: 'Canadian Dollar',
    },
    AUD: {
        code: 'AUD',
        symbol: 'A$',
        locale: 'en-AU',
        name: 'Australian Dollar',
    },
    NGN: {
        code: 'NGN',
        symbol: '\u20a6',
        locale: 'en-NG',
        name: 'Nigerian Naira',
    },
    AED: {
        code: 'AED',
        symbol: '\u062f.\u0625',
        locale: 'en-AE',
        name: 'UAE Dirham',
    },
    TRY: {
        code: 'TRY',
        symbol: '\u20ba',
        locale: 'tr-TR',
        name: 'Turkish Lira',
    },
    OMR: {
        code: 'OMR',
        symbol: '\u0631.\u0639.',
        locale: 'en-OM',
        name: 'Omani Rial',
    },
    EGP: {
        code: 'EGP',
        symbol: 'E\u00a3',
        locale: 'en-EG',
        name: 'Egyptian Pound',
    },
    GMD: {
        code: 'GMD',
        symbol: 'D',
        locale: 'en-GM',
        name: 'Gambian Dalasi',
    },
};
exports.CURRENCY_LIST = Object.values(exports.SUPPORTED_CURRENCIES);
const BANK_LINK_CURRENCIES = new Set(['GBP', 'EUR']);
function isBankLinkSupported(code) {
    return BANK_LINK_CURRENCIES.has(code);
}
exports.COUNTRIES = [
    { label: '\ud83c\uddec\ud83c\udde7  United Kingdom', value: 'United Kingdom', code: 'GB', currency: exports.SUPPORTED_CURRENCIES.GBP },
    { label: '\ud83c\uddfa\ud83c\uddf8  United States', value: 'United States', code: 'US', currency: exports.SUPPORTED_CURRENCIES.USD },
    { label: '\ud83c\udde8\ud83c\udde6  Canada', value: 'Canada', code: 'CA', currency: exports.SUPPORTED_CURRENCIES.CAD },
    { label: '\ud83c\udde6\ud83c\uddfa  Australia', value: 'Australia', code: 'AU', currency: exports.SUPPORTED_CURRENCIES.AUD },
    { label: '\ud83c\udde9\ud83c\uddea  Germany', value: 'Germany', code: 'DE', currency: exports.SUPPORTED_CURRENCIES.EUR },
    { label: '\ud83c\uddeb\ud83c\uddf7  France', value: 'France', code: 'FR', currency: exports.SUPPORTED_CURRENCIES.EUR },
    { label: '\ud83c\uddee\ud83c\uddea  Ireland', value: 'Ireland', code: 'IE', currency: exports.SUPPORTED_CURRENCIES.EUR },
    { label: '\ud83c\uddea\ud83c\uddf8  Spain', value: 'Spain', code: 'ES', currency: exports.SUPPORTED_CURRENCIES.EUR },
    { label: '\ud83c\uddf3\ud83c\uddf1  Netherlands', value: 'Netherlands', code: 'NL', currency: exports.SUPPORTED_CURRENCIES.EUR },
    { label: '\ud83c\uddee\ud83c\uddf9  Italy', value: 'Italy', code: 'IT', currency: exports.SUPPORTED_CURRENCIES.EUR },
    { label: '\ud83c\uddf3\ud83c\uddec  Nigeria', value: 'Nigeria', code: 'NG', currency: exports.SUPPORTED_CURRENCIES.NGN },
    { label: '\ud83c\udde6\ud83c\uddea  UAE', value: 'UAE', code: 'AE', currency: exports.SUPPORTED_CURRENCIES.AED },
    { label: '\ud83c\uddf9\ud83c\uddf7  Turkey', value: 'Turkey', code: 'TR', currency: exports.SUPPORTED_CURRENCIES.TRY },
    { label: '\ud83c\uddf4\ud83c\uddf2  Oman', value: 'Oman', code: 'OM', currency: exports.SUPPORTED_CURRENCIES.OMR },
    { label: '\ud83c\uddea\ud83c\uddec  Egypt', value: 'Egypt', code: 'EG', currency: exports.SUPPORTED_CURRENCIES.EGP },
    { label: '\ud83c\uddec\ud83c\uddf2  Gambia', value: 'Gambia', code: 'GM', currency: exports.SUPPORTED_CURRENCIES.GMD },
];
exports.REGIONS = exports.COUNTRIES;
function countryByValue(value) {
    if (!value)
        return undefined;
    return exports.COUNTRIES.find((c) => c.value === value);
}
function getReviewCurrencyCode(walletCurrency, isUk) {
    return isUk && walletCurrency === 'GBP' ? 'GBP' : walletCurrency;
}
exports.CURRENCY_TO_REGION_CODE = {
    GBP: 'GB',
    EUR: 'EU',
    USD: 'US',
    CAD: 'CA',
    AUD: 'AU',
    NGN: 'NG',
    AED: 'AE',
    TRY: 'TR',
    OMR: 'OM',
    EGP: 'EG',
    GMD: 'GM',
};
function regionCodeForCurrency(code) {
    var _a;
    if (!code)
        return null;
    return (_a = exports.CURRENCY_TO_REGION_CODE[code]) !== null && _a !== void 0 ? _a : null;
}
const currencyFractionDigits = (code) => (code === 'OMR' ? 3 : 2);
exports.currencyFractionDigits = currencyFractionDigits;
const currencyMinorUnitFactor = (code) => 10 ** (0, exports.currencyFractionDigits)(code);
exports.currencyMinorUnitFactor = currencyMinorUnitFactor;
const toAccountMinor = (major, accountCurrency) => {
    const code = typeof accountCurrency === 'string' ? accountCurrency.trim().toUpperCase() : '';
    return Math.round(major * (0, exports.currencyMinorUnitFactor)(code));
};
exports.toAccountMinor = toAccountMinor;
const roundMoney = (n, code) => {
    const f = (0, exports.currencyMinorUnitFactor)(code);
    return Math.round((n + Number.EPSILON) * f) / f;
};
exports.roundMoney = roundMoney;
const _formatterCache = new Map();
const getCurrencyFormatter = (locale, currency) => {
    const key = `${locale}|${currency}`;
    let formatter = _formatterCache.get(key);
    if (!formatter) {
        const digits = (0, exports.currencyFractionDigits)(currency);
        formatter = new Intl.NumberFormat(locale, {
            style: 'currency',
            currency,
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
        });
        _formatterCache.set(key, formatter);
    }
    return formatter;
};
const formatMoney = (amount, currencyCode) => {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const config = exports.SUPPORTED_CURRENCIES[currencyCode];
    if (!config) {
        return getCurrencyFormatter('en-US', 'USD').format(safeAmount);
    }
    return getCurrencyFormatter(config.locale, config.code).format(safeAmount);
};
exports.formatMoney = formatMoney;
const formatMoneyWhole = (amount, currencyCode) => {
    var _a, _b;
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const config = exports.SUPPORTED_CURRENCIES[currencyCode];
    const locale = (_a = config === null || config === void 0 ? void 0 : config.locale) !== null && _a !== void 0 ? _a : 'en-US';
    const code = (_b = config === null || config === void 0 ? void 0 : config.code) !== null && _b !== void 0 ? _b : 'USD';
    const key = `${locale}|${code}|whole`;
    let formatter = _formatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: code,
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        });
        _formatterCache.set(key, formatter);
    }
    return formatter.format(safeAmount);
};
exports.formatMoneyWhole = formatMoneyWhole;
const formatMoneyWholeAnyCurrency = (amount, code) => {
    const safeAmount = Number.isFinite(amount) ? Math.trunc(amount) : 0;
    const normalized = (code || '').toUpperCase();
    const config = exports.SUPPORTED_CURRENCIES[normalized];
    const locale = config ? config.locale : 'en';
    const key = `${locale}|${normalized}|whole`;
    let formatter = _formatterCache.get(key);
    if (!formatter) {
        try {
            formatter = new Intl.NumberFormat(locale, {
                style: 'currency',
                currency: normalized,
                minimumFractionDigits: 0,
                maximumFractionDigits: 0,
            });
        }
        catch {
            return `${safeAmount} ${normalized}`;
        }
        _formatterCache.set(key, formatter);
    }
    return formatter.format(safeAmount);
};
exports.formatMoneyWholeAnyCurrency = formatMoneyWholeAnyCurrency;
const formatMoneyAnyCurrency = (amount, code) => {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const normalized = (code || '').toUpperCase();
    const config = exports.SUPPORTED_CURRENCIES[normalized];
    if (config)
        return getCurrencyFormatter(config.locale, config.code).format(safeAmount);
    try {
        return getCurrencyFormatter('en', normalized).format(safeAmount);
    }
    catch {
        return `${safeAmount.toFixed(2)} ${normalized}`;
    }
};
exports.formatMoneyAnyCurrency = formatMoneyAnyCurrency;
},
"lib/budgetCategories": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SAVINGS_CATEGORY = void 0;
exports.canonicalizeBudgetCategory = canonicalizeBudgetCategory;
exports.canonicalizeTransactionCategory = canonicalizeTransactionCategory;
exports.isCanonicalBudgetCategory = isCanonicalBudgetCategory;
exports.isSavingsCategory = isSavingsCategory;
exports.splitBudgetBySpendable = splitBudgetBySpendable;
exports.foldBudgetLinesToCanonical = foldBudgetLinesToCanonical;
const Categories_1 = require("../constants/Categories");
const Currencies_1 = require("../constants/Currencies");
const CANONICAL_BY_LOWER = Object.fromEntries(Categories_1.CATEGORY_NAMES.map(name => [name.toLowerCase(), name]));
const KEYWORD_RULES = [
    [/\b(sav(e|ing)|invest|pension|retir|emergen|sinking|rainy|deposit|portfolio|nest egg)|\b(isa|lisa|funds?)\b/, 'Savings'],
    [/subscript|streaming/, 'Subscriptions'],
    [/health|medical|dental|gym|fitness|wellness|pharmacy|doctor|therapy/, 'Health'],
    [/\bdebt\b|loan repayment|credit card payment|minimum payment/, 'Bills'],
    [/\bbills?\b|utilit|insurance|electric|\bgas\b|water|internet|broadband|phone|mobile|energy|council tax|wifi/, 'Bills'],
    [/rent|mortgage|housing|\bhome\b|property|\bboard\b|accommodation/, 'Housing'],
    [/food|grocer|dining|restaurant|takeaway|takeout|take-out|coffee|cafe|caf\u00e9|eating|meal|supermarket|snack/, 'Food'],
    [/transport|commut|fuel|petrol|gasoline|\bcar\b|uber|taxi|train|\bbus\b|parking|vehicle|toll/, 'Transport'],
    [/shop|cloth|grooming|personal care|beauty|apparel|wardrobe|luxury good|cosmetic/, 'Shopping'],
    [/entertain|hobb|leisure|social|going out|night|cinema|movie|music|sport|recreation|holiday|vacation|travel|experience|event|\bfun\b/, 'Entertainment'],
];
function canonicalizeBudgetCategory(name) {
    const trimmed = String(name !== null && name !== void 0 ? name : '').trim();
    if (!trimmed)
        return 'Other';
    const lower = trimmed.toLowerCase();
    const exact = Object.prototype.hasOwnProperty.call(CANONICAL_BY_LOWER, lower) ? CANONICAL_BY_LOWER[lower] : undefined;
    if (exact)
        return exact;
    for (const [pattern, canonical] of KEYWORD_RULES) {
        if (pattern.test(lower))
            return canonical;
    }
    return 'Other';
}
function canonicalizeTransactionCategory(name) {
    const trimmed = String(name !== null && name !== void 0 ? name : '').trim();
    if (!trimmed)
        return 'Other';
    const exact = Object.prototype.hasOwnProperty.call(CANONICAL_BY_LOWER, trimmed.toLowerCase())
        ? CANONICAL_BY_LOWER[trimmed.toLowerCase()] : undefined;
    if (exact)
        return exact;
    const lower = trimmed.toLowerCase().replace(/[_-]+/g, ' ');
    const rules = [
        [/\bdebt payment\b|loan repayment/, 'Bills'],
        [/subscript|streaming/, 'Subscriptions'],
        [/health|medical|dental|gym|fitness|wellness|pharmacy|doctor|therapy/, 'Health'],
        [/\bbills?\b|utilit|insurance|electric|\bgas\b|water|internet|broadband|phone|mobile|energy|council tax|wifi/, 'Bills'],
        [/security deposit|rent|mortgage|housing|\bhome\b|property|\bboard\b|accommodation/, 'Housing'],
        [/food|grocer|dining|restaurant|takeaway|takeout|take-out|coffee|cafe|caf\u00e9|eating|meal|supermarket|snack/, 'Food'],
        [/transport|commut|fuel|petrol|gasoline|\bcar\b|uber|taxi|train|\bbus\b|parking|vehicle|toll/, 'Transport'],
        [/shop|cloth|grooming|personal care|beauty|apparel|wardrobe|luxury good|cosmetic/, 'Shopping'],
        [/entertain|hobb|leisure|social|going out|night|cinema|movie|music|sport|recreation|holiday|vacation|travel|experience|event|\bfun\b/, 'Entertainment'],
    ];
    for (const [pattern, canonical] of rules) {
        if (pattern.test(lower))
            return canonical;
    }
    return 'Other';
}
function isCanonicalBudgetCategory(name) {
    return Categories_1.CATEGORY_NAMES.includes(name);
}
exports.SAVINGS_CATEGORY = 'Savings';
function isSavingsCategory(name) {
    return canonicalizeBudgetCategory(name) === exports.SAVINGS_CATEGORY;
}
function splitBudgetBySpendable(limits) {
    let spendable = 0;
    let savings = 0;
    for (const [category, amount] of Object.entries(limits !== null && limits !== void 0 ? limits : {})) {
        const value = Number(amount) || 0;
        if (value <= 0)
            continue;
        if (canonicalizeBudgetCategory(category) === exports.SAVINGS_CATEGORY)
            savings += value;
        else
            spendable += value;
    }
    return { spendable, savings, total: spendable + savings };
}
function foldBudgetLinesToCanonical(lines, opts = {}) {
    const folded = {};
    for (const line of lines !== null && lines !== void 0 ? lines : []) {
        const raw = Number(line === null || line === void 0 ? void 0 : line.amount) || 0;
        const amount = opts.currencyCode ? (0, Currencies_1.roundMoney)(raw, opts.currencyCode) : Math.round(raw);
        if (amount <= 0)
            continue;
        const canonical = canonicalizeBudgetCategory(line.category);
        if (opts.excludeSavings && canonical === 'Savings')
            continue;
        folded[canonical] = (folded[canonical] || 0) + amount;
    }
    return folded;
}
},
"lib/currencyBidi": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatIsolatedAmount = formatIsolatedAmount;
exports.isolateName = isolateName;
exports.stripIsolates = stripIsolates;
const LRI = '\u2066';
const PDI = '\u2069';
const LRM = '\u200e';
const FSI = '\u2068';
function formatIsolatedAmount(symbol, amount) {
    if (!amount)
        return '';
    if (!symbol)
        return `${LRI}${amount}${PDI}`;
    return `${LRI}${symbol}${LRM}${amount}${PDI}`;
}
function isolateName(s) {
    return s ? `${FSI}${s}${PDI}` : '';
}
function stripIsolates(s) {
    return s.split(LRI).join('').split(FSI).join('').split(PDI).join('').split(LRM).join('');
}
},
"lib/i18n/translationStore": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Identity: the site is English-only, where the app's translateUiString(text) returns text.
exports.translateUiString = function translateUiString(text) { return text; };
},
"lib/nameSeparators": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NAME_SEPARATOR = void 0;
exports.NAME_SEPARATOR = '(?:[\\s!-/:-@[-`{-~\\u00a0-\\u00bf\\u2000-\\u2bff\\ufe0f\\u200d]|[\\ud800-\\udbff][\\udc00-\\udfff])';
},
"lib/scoreBands": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCORE_BAND_COLORS = void 0;
exports.scoreBand = scoreBand;
exports.scoreBandWord = scoreBandWord;
exports.scoreBandColor = scoreBandColor;
exports.scoreColor = scoreColor;
exports.scoreWord = scoreWord;
exports.pillarColor = pillarColor;
function scoreBand(score) {
    if (score >= 80)
        return 'excellent';
    if (score >= 65)
        return 'solid';
    if (score >= 45)
        return 'mixed';
    return 'rebuild';
}
function scoreBandWord(band) {
    switch (band) {
        case 'excellent':
            return 'Excellent';
        case 'solid':
            return 'Solid';
        case 'mixed':
            return 'Needs attention';
        case 'rebuild':
            return 'Under pressure';
    }
}
exports.SCORE_BAND_COLORS = {
    excellent: '#34d399',
    solid: '#10b981',
    mixed: '#fbbf24',
    rebuild: '#f59e0b',
    rebuildRed: '#ef4444',
};
function scoreBandColor(band, allowRed = false) {
    if (band === 'rebuild') {
        return allowRed ? exports.SCORE_BAND_COLORS.rebuildRed : exports.SCORE_BAND_COLORS.rebuild;
    }
    return exports.SCORE_BAND_COLORS[band];
}
function scoreColor(score, allowRed = false) {
    return scoreBandColor(scoreBand(score), allowRed);
}
function scoreWord(score) {
    return scoreBandWord(scoreBand(score));
}
function pillarColor(pillarScore) {
    return scoreBandColor(scoreBand(pillarScore), false);
}
},
"lib/spendingAudit": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUILD_CONFIDENCE_LABELS = exports.BUILD_FROM_SPENDING_NOTES = exports.transactionMerchantKey = void 0;
exports.bucketForCategory = bucketForCategory;
exports.committedMonthlyByCategory = committedMonthlyByCategory;
exports.commitmentCategoryFromName = commitmentCategoryFromName;
exports.moneyText = moneyText;
exports.budgetObligationFloors = budgetObligationFloors;
exports.auditSpending = auditSpending;
exports.fillBuildNote = fillBuildNote;
exports.buildBudgetFromAudit = buildBudgetFromAudit;
exports.budgetToCategoryLimits = budgetToCategoryLimits;
exports.recentSpendingFromAudit = recentSpendingFromAudit;
exports.auditFromCategoryAverages = auditFromCategoryAverages;
const Currencies_1 = require("../constants/Currencies");
const budgetCategories_1 = require("./budgetCategories");
const transactionFilters_1 = require("./transactionFilters");
const subscriptionMath_1 = require("./subscriptionMath");
const nameSeparators_1 = require("./nameSeparators");
const NEEDS_CATEGORIES = ['Housing', 'Bills', 'Transport', 'Health', 'Food'];
const SAVINGS_CATEGORIES = ['Savings'];
function bucketForCategory(category) {
    if (SAVINGS_CATEGORIES.includes(category))
        return 'savings';
    if (NEEDS_CATEGORIES.includes(category))
        return 'needs';
    return 'wants';
}
const WANTS_CAP_PCT = 0.30;
const MAX_GRADUAL_CUT_PCT = 0.25;
const SAVINGS_FLOOR_PCT = 0.15;
const SINGLE_CATEGORY_FLAG_PCT = 0.12;
function committedMonthlyByCategory(subs, homeCurrency) {
    var _a, _b, _c, _d;
    const out = {};
    for (const sub of subs !== null && subs !== void 0 ? subs : []) {
        if (sub.is_active === false || sub.is_sample === true)
            continue;
        if ((0, subscriptionMath_1.isForeignCurrencyRow)(sub, homeCurrency))
            continue;
        if (sub.is_bnpl && ((_a = sub.bnpl_installment_count) !== null && _a !== void 0 ? _a : 0) > 0
            && ((_b = sub.bnpl_installment_count) !== null && _b !== void 0 ? _b : 0) - ((_c = sub.bnpl_installments_paid) !== null && _c !== void 0 ? _c : 0) <= 0)
            continue;
        const monthly = (0, subscriptionMath_1.monthlyAmountOf)(sub);
        if (!(monthly > 0))
            continue;
        const category = (0, budgetCategories_1.canonicalizeTransactionCategory)(sub.category || 'Subscriptions');
        if (category === 'Savings')
            continue;
        out[category] = (0, Currencies_1.roundMoney)(((_d = out[category]) !== null && _d !== void 0 ? _d : 0) + monthly, homeCurrency);
    }
    return out;
}
const ESSENTIAL_FIXED_CATEGORIES = new Set(['Housing', 'Bills', 'Health']);
function commitmentCategoryFromName(name) {
    const text = name !== null && name !== void 0 ? name : '';
    if (/\b(car|van|vehicle|bike|scooter|equipment|tools?|tv|television)\b/i.test(text))
        return 'Bills';
    if (/\b(rent|mortgage)\b/i.test(text))
        return 'Housing';
    return (0, budgetCategories_1.canonicalizeBudgetCategory)(text) === 'Housing'
        && /\b(rents?|rental|housing|home|property|board|accommodation|landlord|lettings?|lodging)\b/i.test(text)
        ? 'Housing' : 'Bills';
}
function moneyText(amount, currencyCode) {
    const rounded = (0, Currencies_1.roundMoney)(amount, currencyCode);
    if (Number.isInteger(rounded))
        return rounded.toLocaleString();
    const digits = (0, Currencies_1.currencyFractionDigits)(currencyCode);
    return rounded.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function budgetObligationFloors(rows) {
    const floors = { Housing: 0, Bills: 0 };
    for (const row of rows) {
        if (!Number.isFinite(row.amount) || row.amount < 0)
            throw new Error('Invalid obligation amount');
        floors[commitmentCategoryFromName(row.name)] += row.amount;
    }
    return floors;
}
const INCOME_CATEGORY_RE = /\b(income|salary|wage|payroll|pay cheque|paycheck|benefit|pension income)\b/i;
const isExpense = (t) => t.type !== 'transfer' && t.type !== 'income' &&
    (0, transactionFilters_1.isCountableSpend)(t);
const MERCHANT_SEPARATORS = new RegExp(`${nameSeparators_1.NAME_SEPARATOR}+`, 'g');
const merchantKey = (t) => String(t.merchant || t.description || '').toLowerCase().replace(MERCHANT_SEPARATORS, ' ').trim();
exports.transactionMerchantKey = merchantKey;
const matchingExpenseCategory = (t, expenseMerchantKeys) => {
    const key = merchantKey(t);
    if (!key)
        return null;
    const matches = new Set([...expenseMerchantKeys]
        .filter((candidate) => candidate.endsWith(`:${key}`))
        .map((candidate) => candidate.slice(0, candidate.indexOf(':'))));
    return matches.size === 1 ? [...matches][0] : null;
};
const isLikelyRefund = (t, expenseMerchantKeys) => {
    var _a, _b, _c;
    if (t.type === 'transfer' || t.type === 'expense' || Number(t.amount) <= 0)
        return false;
    const raw = String((_a = t.category) !== null && _a !== void 0 ? _a : '').trim();
    const text = `${(_b = t.merchant) !== null && _b !== void 0 ? _b : ''} ${(_c = t.description) !== null && _c !== void 0 ? _c : ''}`;
    if (/\b(refund|reversal|chargeback|returned)\b/i.test(text))
        return true;
    if (!raw || INCOME_CATEGORY_RE.test(raw) || raw === 'Adjustment' || (0, transactionFilters_1.isInternalTransfer)(raw))
        return false;
    const canonical = (0, budgetCategories_1.canonicalizeTransactionCategory)(raw);
    if (canonical === 'Other' || canonical === 'Savings')
        return false;
    const key = merchantKey(t);
    return !!key && expenseMerchantKeys.has(`${canonical}:${key}`);
};
const isIncome = (t) => t.type !== 'transfer' && t.type !== 'expense' &&
    (0, transactionFilters_1.isCountableIncome)(t);
const monthKey = (iso) => {
    const m = /^(\d{4})-(\d{2})/.exec(iso !== null && iso !== void 0 ? iso : '');
    if (!m)
        return 'unknown';
    if (/[+-](?!00:?00$)\d\d:?\d\d$/.test(iso)) {
        const d = new Date(iso);
        if (Number.isFinite(d.getTime()))
            return d.toISOString().slice(0, 7);
    }
    return `${m[1]}-${m[2]}`;
};
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const minOf = (values) => values.reduce((m, n) => (n < m ? n : m), Infinity);
const maxOf = (values) => values.reduce((m, n) => (n > m ? n : m), -Infinity);
const median = (values) => {
    if (values.length === 0)
        return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};
const robustMonthly = (values) => {
    if (values.length === 0)
        return 0;
    if (values.length < 3)
        return values.reduce((s, n) => s + n, 0) / values.length;
    return median(values);
};
const MAX_PARTIAL_SCALE = 2.5;
const MIN_FIRST_MONTH_DAYS = 10;
const SPIKE_MIN_MONTHS = 2;
const SPIKE_SHARE = 0.8;
const SPIKE_TYPICAL_MULTIPLE = 3;
const CONFIRM_BEFORE_ANNUALIZING = new Set(['Housing']);
const ASK_ABOUT_SPIKES = new Set(['Housing', 'Bills']);
const STALE_AFTER_DAYS = 45;
const REGULAR_INCOME_SHARE = 0.75;
const REGULAR_INCOME_MEDIAN_SHARE = 0.8;
const daysInUtcMonth = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
function auditSpending(transactions, opts = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3;
    const seenIds = new Set();
    const txns = (Array.isArray(transactions) ? transactions : []).filter((t) => {
        if (t.id != null) {
            const id = String(t.id);
            if (seenIds.has(id))
                return false;
            seenIds.add(id);
        }
        if (!Number.isFinite(Number(t.amount)) || t.exclude_from_budget === true ||
            (0, transactionFilters_1.isForeignLinkedTxn)(t, opts.currencyCode))
            return false;
        const when = new Date(t.created_at).getTime();
        if (!Number.isFinite(when))
            return false;
        const start = opts.analysisStart ? new Date(opts.analysisStart).getTime() : null;
        const end = opts.analysisEnd ? new Date(opts.analysisEnd).getTime() : null;
        return (start === null || when >= start) && (end === null || when <= end);
    });
    const allExpenses = txns.filter(isExpense);
    const chargeIds = opts.commitmentChargeIds;
    const isCommitmentCharge = (t) => !!chargeIds && !!t.id && chargeIds.has(t.id);
    const expenses = allExpenses.filter((t) => !isCommitmentCharge(t));
    const expenseMerchantKeys = new Set();
    const oneOffMerchantKeys = new Set();
    const commitmentChargeMax = new Map();
    for (const t of allExpenses) {
        const key = merchantKey(t);
        if (!key)
            continue;
        const category = (0, budgetCategories_1.canonicalizeTransactionCategory)(t.category || 'Other');
        expenseMerchantKeys.add(`${category}:${key}`);
        if (isCommitmentCharge(t)) {
            const payee = `${category}:${key}`;
            commitmentChargeMax.set(payee, Math.max((_a = commitmentChargeMax.get(payee)) !== null && _a !== void 0 ? _a : 0, Math.abs(Number(t.amount) || 0)));
        }
        else if (t.is_one_off === true)
            oneOffMerchantKeys.add(`${category}:${key}`);
    }
    const refunds = txns.filter((t) => isLikelyRefund(t, expenseMerchantKeys));
    const refundRows = new Set(refunds);
    const transactionCount = expenses.length;
    const byCategoryMonth = new Map();
    const refundsByCategoryMonth = new Map();
    const regularRefunds = [];
    const oneOffTotals = new Map();
    const spendMonthKeys = new Set();
    const regularEntries = [];
    const entriesByPayee = new Map();
    const addMonthly = (target, category, key, delta) => {
        var _a;
        let months = target.get(category);
        if (!months) {
            months = new Map();
            target.set(category, months);
        }
        months.set(key, ((_a = months.get(key)) !== null && _a !== void 0 ? _a : 0) + delta);
    };
    for (const t of expenses) {
        const category = (0, budgetCategories_1.canonicalizeTransactionCategory)(t.category || 'Other');
        const amount = Math.abs(Number(t.amount) || 0);
        if (amount <= 0)
            continue;
        if (t.is_one_off === true) {
            oneOffTotals.set(category, ((_b = oneOffTotals.get(category)) !== null && _b !== void 0 ? _b : 0) + amount);
            continue;
        }
        const key = monthKey(t.created_at);
        if (key === 'unknown')
            continue;
        addMonthly(byCategoryMonth, category, key, amount);
        spendMonthKeys.add(key);
        const entry = { id: regularEntries.length, category, amount, left: amount, key, time: new Date(t.created_at).getTime(), merchant: merchantKey(t), row: t };
        regularEntries.push(entry);
        if (entry.merchant) {
            const payee = `${category}:${entry.merchant}`;
            const list = entriesByPayee.get(payee);
            if (list)
                list.push(entry);
            else
                entriesByPayee.set(payee, [entry]);
        }
    }
    const orderedRefunds = [...refunds].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    for (const t of orderedRefunds) {
        const canonical = (0, budgetCategories_1.canonicalizeTransactionCategory)(t.category || 'Other');
        const category = canonical === 'Other'
            ? (_c = matchingExpenseCategory(t, expenseMerchantKeys)) !== null && _c !== void 0 ? _c : canonical
            : canonical;
        const amount = Math.abs(Number(t.amount) || 0);
        const key = merchantKey(t);
        const billCharge = key ? commitmentChargeMax.get(`${category}:${key}`) : undefined;
        if (billCharge !== undefined && amount <= billCharge * 1.05 + 1e-9)
            continue;
        if (key && oneOffMerchantKeys.has(`${category}:${key}`)) {
            oneOffTotals.set(category, Math.max(0, ((_d = oneOffTotals.get(category)) !== null && _d !== void 0 ? _d : 0) - amount));
        }
        else {
            let unallocated = amount;
            if (key) {
                const refundTime = new Date(t.created_at).getTime();
                const purchases = ((_e = entriesByPayee.get(`${category}:${key}`)) !== null && _e !== void 0 ? _e : [])
                    .filter((e) => e.left > 0 && e.time <= refundTime)
                    .sort((a, b) => b.time - a.time || b.id - a.id);
                const apply = (purchase) => {
                    var _a;
                    const take = Math.min(purchase.left, unallocated);
                    const months = byCategoryMonth.get(category);
                    months === null || months === void 0 ? void 0 : months.set(purchase.key, Math.max(0, ((_a = months.get(purchase.key)) !== null && _a !== void 0 ? _a : 0) - take));
                    purchase.left -= take;
                    unallocated -= take;
                };
                const minorUnit = 1 / (0, Currencies_1.currencyMinorUnitFactor)((_f = opts.currencyCode) !== null && _f !== void 0 ? _f : 'GBP');
                const exact = purchases.find((e) => Math.abs(e.left - unallocated) <= minorUnit + 1e-9);
                if (exact) {
                    apply(exact);
                    if (unallocated <= minorUnit + 1e-9)
                        unallocated = 0;
                }
                for (const purchase of purchases) {
                    if (unallocated <= 0)
                        break;
                    if (purchase.left > 0)
                        apply(purchase);
                }
            }
            const refundMonth = monthKey(t.created_at);
            if (unallocated > 0 && refundMonth !== 'unknown') {
                addMonthly(refundsByCategoryMonth, category, refundMonth, unallocated);
                regularRefunds.push({ category, merchant: key, month: refundMonth, amount: unallocated });
            }
        }
    }
    const recurringByCategoryMonth = new Map();
    {
        const perPayee = new Map();
        for (const e of regularEntries) {
            if (e.left <= 0.005)
                continue;
            const merchant = e.merchant;
            if (!merchant)
                continue;
            const payee = `${e.category}:${merchant}`;
            let months = perPayee.get(payee);
            if (!months) {
                months = new Map();
                perPayee.set(payee, months);
            }
            const cell = (_g = months.get(e.key)) !== null && _g !== void 0 ? _g : { count: 0, amount: 0 };
            cell.count += 1;
            cell.amount += e.left;
            months.set(e.key, cell);
        }
        for (const [payee, months] of perPayee) {
            if (months.size < 2 || [...months.values()].some((cell) => cell.count > 1))
                continue;
            const category = payee.slice(0, payee.indexOf(':'));
            for (const [key, cell] of months)
                addMonthly(recurringByCategoryMonth, category, key, cell.amount);
        }
    }
    const analysisEnd = opts.analysisEnd ? new Date(opts.analysisEnd) : null;
    const currentMonthKey = analysisEnd && Number.isFinite(analysisEnd.getTime())
        ? monthKey(analysisEnd.toISOString())
        : null;
    const useCalendarBaselines = !!analysisEnd && Number.isFinite(analysisEnd.getTime());
    const completeMonthKeys = [];
    const baselineMonthKeys = [];
    let firstMonth = null;
    let trackedStart = null;
    if (useCalendarBaselines && analysisEnd) {
        const configuredStart = opts.analysisStart ? new Date(opts.analysisStart) : null;
        const observedTimes = txns
            .map((t) => new Date(t.created_at).getTime())
            .filter((n) => Number.isFinite(n));
        const firstObserved = observedTimes.length > 0 ? new Date(minOf(observedTimes)) : analysisEnd;
        const start = configuredStart && Number.isFinite(configuredStart.getTime())
            ? configuredStart
            : firstObserved;
        const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
        if (start.getTime() > cursor.getTime())
            cursor.setUTCMonth(cursor.getUTCMonth() + 1);
        const endMonth = new Date(Date.UTC(analysisEnd.getUTCFullYear(), analysisEnd.getUTCMonth(), 1));
        while (cursor < endMonth) {
            completeMonthKeys.push(monthKey(cursor.toISOString()));
            cursor.setUTCMonth(cursor.getUTCMonth() + 1);
        }
        const regularTimes = regularEntries.map((e) => new Date(e.row.created_at).getTime());
        const firstRegular = regularTimes.length > 0 ? minOf(regularTimes) : null;
        trackedStart = firstRegular !== null && firstRegular > start.getTime()
            ? new Date(firstRegular)
            : start;
        const baseCursor = new Date(Date.UTC(trackedStart.getUTCFullYear(), trackedStart.getUTCMonth(), 1));
        if (trackedStart.getUTCDate() > 1) {
            const observedDays = daysInUtcMonth(trackedStart) - trackedStart.getUTCDate() + 1;
            if (baseCursor < endMonth && observedDays >= MIN_FIRST_MONTH_DAYS) {
                const key = monthKey(baseCursor.toISOString());
                baselineMonthKeys.push(key);
                firstMonth = { key, scale: clamp(daysInUtcMonth(trackedStart) / observedDays, 1, MAX_PARTIAL_SCALE) };
            }
            baseCursor.setUTCMonth(baseCursor.getUTCMonth() + 1);
        }
        while (baseCursor < endMonth) {
            baselineMonthKeys.push(monthKey(baseCursor.toISOString()));
            baseCursor.setUTCMonth(baseCursor.getUTCMonth() + 1);
        }
    }
    const completeMonthSet = new Set(completeMonthKeys);
    const baselineMonthSet = new Set(baselineMonthKeys);
    const recordMonthSet = new Set(txns.filter((t) => (isExpense(t) && !isCommitmentCharge(t)) || isIncome(t)).map((t) => monthKey(t.created_at)));
    const expenseMonthSet = new Set(expenses.map((t) => monthKey(t.created_at)));
    const sampleMonthKeys = baselineMonthKeys.filter((key) => expenseMonthSet.has(key));
    const lastRecordTime = expenses.reduce((latest, t) => Math.max(latest, new Date(t.created_at).getTime()), -Infinity);
    const lastRecordAt = Number.isFinite(lastRecordTime) ? new Date(lastRecordTime).toISOString() : null;
    const stale = !!analysisEnd && (lastRecordAt === null
        || analysisEnd.getTime() - lastRecordTime > STALE_AFTER_DAYS * 86400000);
    const currentRegularCount = currentMonthKey
        ? expenses.filter((t) => t.is_one_off !== true && monthKey(t.created_at) === currentMonthKey).length
        : 0;
    const currentObservedDays = analysisEnd
        ? analysisEnd.getUTCDate() - (trackedStart && monthKey(trackedStart.toISOString()) === currentMonthKey
            ? trackedStart.getUTCDate() - 1
            : 0)
        : 0;
    const canProjectCurrent = !!analysisEnd && currentRegularCount >= 12 && currentObservedDays >= 7;
    const usedPartialMonth = useCalendarBaselines && canProjectCurrent;
    const currentScale = analysisEnd
        ? clamp(daysInUtcMonth(analysisEnd) / Math.max(1, currentObservedDays), 1, MAX_PARTIAL_SCALE)
        : 1;
    const movedEntries = new Set();
    const provisionalByCategory = new Map();
    const provisionalCharges = [];
    if (useCalendarBaselines) {
        const sampledKeys = (key) => (baselineMonthKeys.length > 0
            ? baselineMonthSet.has(key) || (usedPartialMonth && key === currentMonthKey)
            : usedPartialMonth && key === currentMonthKey);
        const live = regularEntries.filter((e) => e.left > 0.005);
        const sampled = live.filter((e) => sampledKeys(e.key));
        const typical = median(sampled.map((e) => e.left));
        const perCategory = new Map();
        for (const e of sampled) {
            const list = perCategory.get(e.category);
            if (list)
                list.push(e);
            else
                perCategory.set(e.category, [e]);
        }
        const monthsWithSpend = new Map();
        for (const e of live) {
            const set = monthsWithSpend.get(e.category);
            if (set)
                set.add(e.key);
            else
                monthsWithSpend.set(e.category, new Set([e.key]));
        }
        for (const [category, entries] of perCategory) {
            if (((_j = (_h = monthsWithSpend.get(category)) === null || _h === void 0 ? void 0 : _h.size) !== null && _j !== void 0 ? _j : 0) >= SPIKE_MIN_MONTHS)
                continue;
            const total = entries.reduce((s, e) => s + e.left, 0);
            const biggest = entries.reduce((a, b) => (b.left > a.left ? b : a));
            if (biggest.left < total * SPIKE_SHARE || biggest.left < typical * SPIKE_TYPICAL_MULTIPLE)
                continue;
            const months = byCategoryMonth.get(category);
            if (!months)
                continue;
            months.set(biggest.key, Math.max(0, ((_k = months.get(biggest.key)) !== null && _k !== void 0 ? _k : 0) - biggest.left));
            let unrefunded = biggest.left;
            const merchant = merchantKey(biggest.row);
            if (merchant) {
                for (const refund of regularRefunds) {
                    if (unrefunded <= 0)
                        break;
                    if (refund.category !== category || refund.merchant !== merchant || refund.amount <= 0)
                        continue;
                    const take = Math.min(refund.amount, unrefunded);
                    const refundMonths = refundsByCategoryMonth.get(category);
                    refundMonths === null || refundMonths === void 0 ? void 0 : refundMonths.set(refund.month, Math.max(0, ((_l = refundMonths.get(refund.month)) !== null && _l !== void 0 ? _l : 0) - take));
                    refund.amount -= take;
                    unrefunded -= take;
                }
            }
            const keepMonthly = CONFIRM_BEFORE_ANNUALIZING.has(category);
            if (keepMonthly) {
                provisionalByCategory.set(category, ((_m = provisionalByCategory.get(category)) !== null && _m !== void 0 ? _m : 0) + unrefunded);
            }
            else {
                oneOffTotals.set(category, ((_o = oneOffTotals.get(category)) !== null && _o !== void 0 ? _o : 0) + unrefunded);
            }
            if (ASK_ABOUT_SPIKES.has(category) && unrefunded > 0) {
                provisionalCharges.push({
                    category,
                    name: String(biggest.row.merchant || biggest.row.description || '').trim(),
                    amount: unrefunded,
                    date: biggest.row.created_at,
                    treatment: keepMonthly ? 'monthly' : 'spread',
                });
            }
            movedEntries.add(biggest.row);
        }
        spendMonthKeys.clear();
        for (const months of byCategoryMonth.values()) {
            for (const [key, amount] of months)
                if (amount > 0)
                    spendMonthKeys.add(key);
        }
    }
    const expenseDates = expenses
        .map((t) => new Date(t.created_at).getTime())
        .filter((n) => Number.isFinite(n));
    const spanDays = expenseDates.length > 0
        ? (maxOf(expenseDates) - minOf(expenseDates)) / 86400000
        : 0;
    const durationMonths = Math.max(1, Math.round(spanDays / 30.44));
    const monthsCovered = useCalendarBaselines
        ? Math.max(1, sampleMonthKeys.length + (usedPartialMonth ? 1 : 0))
        : durationMonths;
    let income = Math.max(0, Number(opts.monthlyIncome) || 0);
    let incomeWasEstimated = false;
    let incomeBasis = { source: income > 0 ? 'profile' : 'none', monthsWithIncome: 0, observedMonths: 0, unknownMonths: 0 };
    if (income <= 0) {
        const incomeByMonth = new Map();
        for (const t of txns.filter((row) => isIncome(row) && !refundRows.has(row))) {
            const key = monthKey(t.created_at);
            if (key === 'unknown')
                continue;
            if (useCalendarBaselines && !completeMonthSet.has(key))
                continue;
            if (!useCalendarBaselines && currentMonthKey && key === currentMonthKey)
                continue;
            incomeByMonth.set(key, ((_p = incomeByMonth.get(key)) !== null && _p !== void 0 ? _p : 0) + Math.abs(Number(t.amount) || 0));
        }
        const incomeMonths = [...incomeByMonth.values()].filter((n) => n > 0);
        if (useCalendarBaselines) {
            const firstRecordMonth = [...recordMonthSet].filter((k) => k !== 'unknown').sort()[0];
            const incomeWindow = completeMonthKeys.filter((k) => !firstRecordMonth || k >= firstRecordMonth);
            const observed = incomeWindow.filter((k) => recordMonthSet.has(k));
            incomeBasis = {
                source: 'none',
                monthsWithIncome: incomeMonths.length,
                observedMonths: observed.length,
                unknownMonths: incomeWindow.length - observed.length,
            };
            if (incomeMonths.length >= 2) {
                incomeWasEstimated = true;
                const average = incomeMonths.reduce((s, n) => s + n, 0) / Math.max(1, observed.length);
                if (incomeMonths.length >= observed.length * REGULAR_INCOME_SHARE && median(incomeMonths) >= average * REGULAR_INCOME_MEDIAN_SHARE) {
                    income = median(incomeMonths);
                    incomeBasis.source = 'history';
                }
                else {
                    income = average;
                    incomeBasis.source = 'history_irregular';
                }
            }
        }
        else if (incomeMonths.length >= 2) {
            income = median(incomeMonths);
            incomeWasEstimated = true;
            incomeBasis = { source: 'history', monthsWithIncome: incomeMonths.length, observedMonths: incomeMonths.length, unknownMonths: 0 };
        }
    }
    const oneOffWindowMonths = useCalendarBaselines
        ? Math.max(1, baselineMonthKeys.length + (currentMonthKey ? 1 : 0))
        : monthsCovered;
    let oneOffMonthlyReserve = 0;
    const categories = new Set([
        ...byCategoryMonth.keys(),
        ...oneOffTotals.keys(),
        ...refundsByCategoryMonth.keys(),
        ...provisionalByCategory.keys(),
    ]);
    const byCategory = [];
    for (const category of categories) {
        const monthMap = (_q = byCategoryMonth.get(category)) !== null && _q !== void 0 ? _q : new Map();
        const refundMonthMap = (_r = refundsByCategoryMonth.get(category)) !== null && _r !== void 0 ? _r : new Map();
        let regularAverage = 0;
        let sampleMonths = 0;
        if (useCalendarBaselines && sampleMonthKeys.length > 0) {
            const nets = sampleMonthKeys.map((key) => { var _a, _b; return ((_a = monthMap.get(key)) !== null && _a !== void 0 ? _a : 0) - ((_b = refundMonthMap.get(key)) !== null && _b !== void 0 ? _b : 0); });
            if (usedPartialMonth && currentMonthKey) {
                nets.push(((_s = monthMap.get(currentMonthKey)) !== null && _s !== void 0 ? _s : 0) - ((_t = refundMonthMap.get(currentMonthKey)) !== null && _t !== void 0 ? _t : 0));
            }
            for (let i = nets.length - 1; i >= 1; i--) {
                if (nets[i] < 0) {
                    nets[i - 1] += nets[i];
                    nets[i] = 0;
                }
            }
            nets[0] = Math.max(0, nets[0]);
            const recurring = recurringByCategoryMonth.get(category);
            const scaleMonth = (net, key, scale) => {
                var _a;
                const face = Math.min(Math.max(0, net), (_a = recurring === null || recurring === void 0 ? void 0 : recurring.get(key)) !== null && _a !== void 0 ? _a : 0);
                return face + (net - face) * scale;
            };
            const samples = nets.map((net, i) => {
                if (usedPartialMonth && currentMonthKey && i === nets.length - 1) {
                    return scaleMonth(net, currentMonthKey, currentScale);
                }
                return firstMonth && sampleMonthKeys[i] === firstMonth.key ? scaleMonth(net, firstMonth.key, firstMonth.scale) : net;
            });
            regularAverage = robustMonthly(samples);
            sampleMonths = samples.length;
        }
        else if (usedPartialMonth && currentMonthKey && analysisEnd) {
            const current = ((_u = monthMap.get(currentMonthKey)) !== null && _u !== void 0 ? _u : 0) - ((_v = refundMonthMap.get(currentMonthKey)) !== null && _v !== void 0 ? _v : 0);
            const face = Math.min(Math.max(0, current), (_x = (_w = recurringByCategoryMonth.get(category)) === null || _w === void 0 ? void 0 : _w.get(currentMonthKey)) !== null && _x !== void 0 ? _x : 0);
            regularAverage = face + (current - face) * currentScale;
            sampleMonths = 1;
        }
        else if (useCalendarBaselines) {
            regularAverage = 0;
            sampleMonths = 0;
        }
        else {
            const gross = [...monthMap.values()].reduce((s, n) => s + n, 0);
            const refunded = [...refundMonthMap.values()].reduce((s, n) => s + n, 0);
            regularAverage = (gross - refunded) / monthsCovered;
            sampleMonths = monthsCovered;
        }
        regularAverage = Math.max(0, regularAverage);
        const oneOffTotal = (_y = oneOffTotals.get(category)) !== null && _y !== void 0 ? _y : 0;
        const oneOffReserve = bucketForCategory(category) === 'needs'
            ? oneOffTotal / Math.max(12, oneOffWindowMonths)
            : 0;
        oneOffMonthlyReserve += oneOffReserve;
        const monthlyAvg = regularAverage + oneOffReserve + ((_z = provisionalByCategory.get(category)) !== null && _z !== void 0 ? _z : 0);
        if (monthlyAvg <= 0)
            continue;
        byCategory.push({
            category,
            bucket: bucketForCategory(category),
            monthlyAvg,
            pctOfIncome: income > 0 ? monthlyAvg / income : 0,
            sampleMonths,
        });
    }
    byCategory.sort((a, b) => b.monthlyAvg - a.monthlyAvg || a.category.localeCompare(b.category));
    const completeSpendMonths = useCalendarBaselines
        ? [...spendMonthKeys].filter((key) => baselineMonthSet.has(key)).length
        : spendMonthKeys.size;
    const confidenceTransactions = useCalendarBaselines
        ? expenses.filter((t) => {
            if (movedEntries.has(t))
                return false;
            const key = monthKey(t.created_at);
            return baselineMonthSet.has(key) || (usedPartialMonth && key === currentMonthKey);
        }).length
        : transactionCount;
    const confidenceMonths = useCalendarBaselines
        ? completeSpendMonths + (usedPartialMonth ? 1 : 0)
        : durationMonths;
    const coverage = useCalendarBaselines
        ? {
            windowMonths: baselineMonthKeys.length,
            observedMonths: sampleMonthKeys.length,
            unknownMonths: baselineMonthKeys.length - sampleMonthKeys.length,
            lastRecordAt,
            stale,
        }
        : undefined;
    const wellCovered = !coverage || coverage.windowMonths === 0
        || coverage.observedMonths >= coverage.windowMonths * 0.75;
    const recent = !coverage || !coverage.stale;
    const confidence = recent && wellCovered && confidenceMonths >= 3 && confidenceTransactions >= 24
        ? 'high'
        : recent && ((confidenceMonths >= 2 && confidenceTransactions >= 12) || usedPartialMonth)
            ? 'medium'
            : 'low';
    const hasSufficientData = confidence !== 'low';
    const buckets = { needs: 0, wants: 0, savings: 0 };
    for (const c of byCategory)
        buckets[c.bucket] += c.monthlyAvg;
    const totalMonthlySpend = buckets.needs + buckets.wants;
    const savingsRate = income > 0 ? clamp((income - totalMonthlySpend) / income, -1, 1) : 0;
    const subscriptionsMonthly = (_1 = (_0 = byCategory.find((c) => c.category === 'Subscriptions')) === null || _0 === void 0 ? void 0 : _0.monthlyAvg) !== null && _1 !== void 0 ? _1 : 0;
    const recurringMonthly = byCategory
        .filter((c) => c.category === 'Subscriptions' || c.bucket === 'needs')
        .reduce((sum, c) => sum + c.monthlyAvg, 0);
    const flags = [];
    if (income > 0) {
        for (const c of byCategory) {
            if (c.bucket === 'wants' && c.pctOfIncome > SINGLE_CATEGORY_FLAG_PCT) {
                flags.push({
                    category: c.category,
                    monthlyAvg: c.monthlyAvg,
                    reason: `${Math.round(c.pctOfIncome * 100)}% of your money goes to ${c.category}`,
                });
            }
        }
        if (buckets.wants > income * WANTS_CAP_PCT) {
            flags.push({
                category: 'Discretionary',
                monthlyAvg: buckets.wants,
                reason: `Discretionary spending is ${Math.round((buckets.wants / income) * 100)}% of your money (aim for under 30%)`,
            });
        }
    }
    const sym = (_2 = opts.currencySymbol) !== null && _2 !== void 0 ? _2 : '';
    const ccy = (_3 = opts.currencyCode) !== null && _3 !== void 0 ? _3 : 'GBP';
    const fmt = (n) => `${sym}${moneyText(Math.max(0, n), ccy)}`;
    const insights = [];
    if (byCategory.length > 0) {
        const top = byCategory[0];
        insights.push(income > 0
            ? `Your biggest spend is ${top.category} \u2014 ${fmt(top.monthlyAvg)}/mo (${Math.round(top.pctOfIncome * 100)}% of your money).`
            : `Your biggest spend is ${top.category} \u2014 ${fmt(top.monthlyAvg)}/mo.`);
    }
    if (income > 0) {
        const pct = Math.round(savingsRate * 100);
        if (savingsRate < 0) {
            insights.push(`You're spending more than comes in \u2014 about ${fmt(totalMonthlySpend - income)} over each month.`);
        }
        else if (savingsRate < SAVINGS_FLOOR_PCT) {
            insights.push(`You're keeping ${pct}% of what comes in. Nudging that toward 15\u201320% builds a real cushion.`);
        }
        else {
            insights.push(`Nice \u2014 you're keeping ${pct}% of what comes in. Let's lock that in.`);
        }
    }
    if (subscriptionsMonthly > 0) {
        insights.push(`Subscriptions are costing you ${fmt(subscriptionsMonthly)}/mo \u2014 worth a quick audit.`);
    }
    return {
        monthsCovered,
        transactionCount,
        confidence,
        hasSufficientData,
        usedPartialMonth,
        income,
        incomeWasEstimated,
        totalMonthlySpend,
        savingsRate,
        byCategory,
        buckets,
        recurringMonthly,
        discretionaryMonthly: buckets.wants,
        oneOffMonthlyReserve,
        flags,
        insights,
        hasData: allExpenses.length > 0,
        ...(coverage ? { coverage } : {}),
        incomeBasis,
        provisionalCharges,
    };
}
exports.BUILD_FROM_SPENDING_NOTES = {
    noHistory: 'No spending history yet. Log or import some transactions, then try again.',
    needMoreHistoryOne: 'I need a little more history before replacing your budget safely. You have 1 tracked purchase; keep logging and try again after a few weeks.',
    needMoreHistory: 'I need a little more history before replacing your budget safely. You have {count} tracked purchases; keep logging and try again after a few weeks.',
    failed: 'Could not analyse your spending right now. Please try again.',
    builtFromOneMonth: 'Built from 1 month and {count} purchases ({confidence}).',
    builtFromMonths: 'Built from {months} months and {count} purchases ({confidence}).',
    overIncome: "Your essentials and the bills you've signed up for come to about {amount} more than comes in, so this needs a manual review before saving.",
    noIncome: 'Add a rough monthly figure for what comes in to get a safe savings target; for now this keeps the spending pattern only.',
    essentialsAndCommittedStay: "Essentials and the {amount} you've signed up for each month stay as they are.",
    essentialsStay: 'Essentials stay as they are.',
    committedStays: "The {amount} you've signed up for each month stays as it is.",
    trimToSave: 'To save {amount} a month ({pct}%), this plans about {trimmed} less spending; the biggest change is {category} {from} \u2192 {to}.',
    trimOverspend: "Spending is more than what's left after essentials, so this plans about {trimmed} less; the biggest change is {category} {from} \u2192 {to}.",
    firstStep: 'That is a first step toward saving {amount} a month.',
    fits: 'Your spending already fits with {amount} saved ({pct}%).',
    spare: 'That leaves {amount} a month spare: keep it as a buffer or move it to a goal.',
    raisedBySubscriptions: "{category} goes up from {from} to {to} to cover the subscriptions you're signed up for.",
    raisedByPayments: "{category} goes up from {from} to {to} to cover the payments you're signed up for.",
    raisedToMatchSpend: '{category} goes up from {from} to {to} to match what you actually spend.',
    keptLimits: 'Kept the limits you set.',
    goalGap: 'Your dated goals need {amount} a month more than this savings allocation; review their amounts or dates.',
    deepCut: 'To fund your goals and savings, {category} drops by {pct}% ({from} \u2192 {to}). If that is not realistic, move a goal date or lower a target.',
    savingsAim: 'Saving {pct}% is a starting aim, not a rule. Set your own Savings limit to change it.',
};
exports.BUILD_CONFIDENCE_LABELS = {
    high: 'high confidence',
    medium: 'growing confidence',
    low: 'early estimate',
};
function fillBuildNote(parts, translate = (s) => s) {
    return parts.map((part) => {
        var _a;
        const values = { ...part.tokens };
        for (const [token, source] of Object.entries((_a = part.sourceTokens) !== null && _a !== void 0 ? _a : {}))
            values[token] = translate(source);
        return Object.entries(values).reduce((text, [token, value]) => text.split(token).join(value), translate(part.text));
    }).join(' ');
}
function buildBudgetFromAudit(audit, opts = {}) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u;
    const sym = (_a = opts.currencySymbol) !== null && _a !== void 0 ? _a : '';
    const ccy = (_b = opts.currencyCode) !== null && _b !== void 0 ? _b : 'GBP';
    const minorFactor = (0, Currencies_1.currencyMinorUnitFactor)(ccy);
    const money = (n) => Math.max(0, (0, Currencies_1.roundMoney)(n, ccy));
    const income = audit.income;
    const current = {};
    for (const [category, amount] of Object.entries((_c = opts.currentBudgets) !== null && _c !== void 0 ? _c : {})) {
        const canonical = (0, budgetCategories_1.canonicalizeBudgetCategory)(category);
        current[canonical] = ((_d = current[canonical]) !== null && _d !== void 0 ? _d : 0) + Math.max(0, Number(amount) || 0);
    }
    const committed = {};
    for (const [category, amount] of Object.entries((_e = opts.committedMonthly) !== null && _e !== void 0 ? _e : {})) {
        const floor = Math.max(0, Number(amount) || 0);
        const canonical = (0, budgetCategories_1.canonicalizeBudgetCategory)(category);
        if (floor <= 0 || canonical === 'Savings')
            continue;
        committed[canonical] = ((_f = committed[canonical]) !== null && _f !== void 0 ? _f : 0) + floor;
    }
    const proposed = new Map();
    for (const c of audit.byCategory)
        proposed.set(c.category, Math.max(0, c.monthlyAvg));
    if (opts.commitmentsSeparateFromSpending) {
        for (const [category, amount] of Object.entries(committed)) {
            proposed.set(category, ((_g = proposed.get(category)) !== null && _g !== void 0 ? _g : 0) + amount);
        }
    }
    const tracked = new Map(proposed);
    const proposedBefore = (category) => { var _a; return (_a = proposed.get(category)) !== null && _a !== void 0 ? _a : 0; };
    for (const category of ESSENTIAL_FIXED_CATEGORIES) {
        const saved = (_h = current[category]) !== null && _h !== void 0 ? _h : 0;
        if (saved > 0)
            proposed.set(category, Math.max(saved, (_j = proposed.get(category)) !== null && _j !== void 0 ? _j : 0));
    }
    if (audit.confidence === 'low') {
        for (const [category, saved] of Object.entries(current)) {
            if (category === 'Savings')
                continue;
            if (ESSENTIAL_FIXED_CATEGORIES.has(category))
                continue;
            if (saved <= 0)
                continue;
            const observed = proposed.get(category);
            proposed.set(category, observed == null ? saved : saved * 0.75 + observed * 0.25);
        }
    }
    for (const [category, saved] of Object.entries(current)) {
        if (category === 'Savings' || saved <= 0)
            continue;
        const planned = proposed.get(category);
        if (planned == null || (opts.keepSavedLimits && saved > planned))
            proposed.set(category, saved);
    }
    const billsFloor = Math.max(0, Number(opts.monthlyBillsNeed) || 0);
    if (billsFloor > 0)
        proposed.set('Bills', Math.max(billsFloor, (_k = proposed.get('Bills')) !== null && _k !== void 0 ? _k : 0));
    for (const category of ['Housing', 'Bills']) {
        const floor = Number((_l = opts.monthlyObligationFloors) === null || _l === void 0 ? void 0 : _l[category]);
        if (Number.isFinite(floor) && floor > 0) {
            proposed.set(category, Math.max(floor, (_m = proposed.get(category)) !== null && _m !== void 0 ? _m : 0));
        }
    }
    for (const [category, floor] of Object.entries(committed)) {
        proposed.set(category, Math.max(floor, (_o = proposed.get(category)) !== null && _o !== void 0 ? _o : 0));
    }
    const needsCats = [];
    const wantsCats = [];
    for (const [category, monthlyAvg] of proposed) {
        if (category === 'Savings' || monthlyAvg <= 0)
            continue;
        const item = {
            category,
            monthlyAvg,
            bucket: bucketForCategory(category),
            pctOfIncome: income > 0 ? monthlyAvg / income : 0,
            sampleMonths: audit.monthsCovered,
        };
        (item.bucket === 'needs' ? needsCats : wantsCats).push(item);
    }
    let needsTotal = needsCats.reduce((s, c) => s + c.monthlyAvg, 0);
    const observedWants = wantsCats.reduce((s, c) => s + c.monthlyAvg, 0);
    const observedSavings = Math.max(audit.buckets.savings, (_p = current.Savings) !== null && _p !== void 0 ? _p : 0);
    let wantsTotal = observedWants;
    let savingsTotal = observedSavings;
    let trimmed = 0;
    let savingsTarget = 0;
    let aimDrivesSavings = false;
    let deepCut = null;
    const aimPct = ((_q = current.Savings) !== null && _q !== void 0 ? _q : 0) > 0 ? 0 : clamp(Number((_r = opts.savingsAimPct) !== null && _r !== void 0 ? _r : SAVINGS_FLOOR_PCT) || 0, 0, 0.9);
    if (income > 0) {
        const remainingAfterNeeds = Math.max(0, income - needsTotal);
        const goalNeed = Math.max(0, Number(opts.monthlyGoalsNeed) || 0);
        savingsTarget = Math.min(Math.max(income * aimPct, goalNeed, observedSavings), remainingAfterNeeds);
        aimDrivesSavings = income * aimPct > Math.max(goalNeed, observedSavings) && savingsTarget > 0;
        const promisedSavings = Math.min(Math.max(goalNeed, observedSavings), remainingAfterNeeds);
        const wantsFlex = wantsCats.map((c) => { var _a; return Math.max(0, c.monthlyAvg - ((_a = committed[c.category]) !== null && _a !== void 0 ? _a : 0)); });
        const incomeCut = Math.max(0, observedWants - remainingAfterNeeds);
        const mustCut = Math.max(0, observedWants + promisedSavings - remainingAfterNeeds);
        const wantedCut = Math.max(0, observedWants + savingsTarget - remainingAfterNeeds);
        const before = new Map(wantsCats.map((c) => [c.category, c.monthlyAvg]));
        const trimPool = (pool, amount) => {
            const total = pool.reduce((s, p) => s + p.share, 0);
            const take = Math.min(Math.max(0, amount), total);
            if (take > 0)
                pool.forEach((p) => { p.c.monthlyAvg -= take * (p.share / total); });
            return take;
        };
        if (opts.keepSavedLimits) {
            const wantsLogged = wantsCats.map((c, i) => {
                var _a, _b;
                return Math.min(wantsFlex[i], Math.max(0, ((_a = tracked.get(c.category)) !== null && _a !== void 0 ? _a : 0) - ((_b = committed[c.category]) !== null && _b !== void 0 ? _b : 0)));
            });
            const unlogged = wantsCats.map((c, i) => ({ c, share: wantsFlex[i] - wantsLogged[i] }));
            const fromUnlogged = trimPool(unlogged, mustCut);
            const loggedTotal = wantsLogged.reduce((s, n) => s + n, 0);
            const fromLogged = trimPool(wantsCats.map((c, i) => ({ c, share: wantsLogged[i] })), Math.min(wantedCut - fromUnlogged, Math.max(mustCut - fromUnlogged, loggedTotal * MAX_GRADUAL_CUT_PCT)));
            trimmed = fromUnlogged + fromLogged;
        }
        else {
            const flexibleTotal = wantsFlex.reduce((s, n) => s + n, 0);
            trimmed = trimPool(wantsCats.map((c, i) => ({ c, share: wantsFlex[i] })), Math.min(wantedCut, Math.max(mustCut, flexibleTotal * MAX_GRADUAL_CUT_PCT)));
        }
        if (trimmed - incomeCut > 0.5) {
            const goalShare = clamp((trimmed - incomeCut) / trimmed, 0, 1);
            for (const c of wantsCats) {
                const original = (_s = before.get(c.category)) !== null && _s !== void 0 ? _s : 0;
                const from = original - (original - c.monthlyAvg) * (1 - goalShare);
                if (from <= 0 || from - c.monthlyAvg <= from * MAX_GRADUAL_CUT_PCT + 1 / minorFactor + 1e-9)
                    continue;
                if (!deepCut || (from - c.monthlyAvg) / from > (deepCut.from - deepCut.to) / deepCut.from) {
                    deepCut = { category: c.category, from, to: c.monthlyAvg };
                }
            }
        }
        needsTotal = needsCats.reduce((s, c) => s + c.monthlyAvg, 0);
        wantsTotal = wantsCats.reduce((s, c) => s + c.monthlyAvg, 0);
        savingsTotal = Math.min(savingsTarget, Math.max(0, income - needsTotal - wantsTotal));
    }
    else {
        savingsTotal = observedSavings;
    }
    const scaleBucket = (cats, target) => {
        const actual = cats.reduce((s, c) => s + c.monthlyAvg, 0);
        if (actual <= 0 || target <= 0)
            return [];
        const targetMinor = Math.round(money(target) * minorFactor);
        const allocations = cats.map((c) => {
            const raw = targetMinor * (c.monthlyAvg / actual);
            const base = Math.floor(raw);
            return { category: c.category, minor: base, fraction: raw - base };
        });
        let remainder = targetMinor - allocations.reduce((s, line) => s + line.minor, 0);
        allocations.sort((a, b) => b.fraction - a.fraction);
        for (let i = 0; remainder > 0 && allocations.length > 0; i = (i + 1) % allocations.length) {
            allocations[i].minor += 1;
            remainder -= 1;
        }
        return allocations
            .filter((line) => line.minor > 0)
            .map((line) => ({ category: line.category, amount: line.minor / minorFactor }));
    };
    needsTotal = money(needsTotal);
    wantsTotal = money(wantsTotal);
    savingsTotal = money(savingsTotal);
    if (income > 0) {
        let overflow = money(needsTotal + wantsTotal + savingsTotal - money(income));
        if (overflow > 0) {
            const fromSavings = Math.min(savingsTotal, overflow);
            savingsTotal = money(savingsTotal - fromSavings);
            overflow = money(overflow - fromSavings);
        }
        if (overflow > 0 && overflow <= 0.05)
            wantsTotal = money(Math.max(0, wantsTotal - overflow));
    }
    const needsBreakdown = scaleBucket(needsCats, needsTotal);
    const wantsBreakdown = scaleBucket(wantsCats, wantsTotal);
    const savingsBreakdown = savingsTotal > 0 ? [{ category: 'Savings', amount: savingsTotal }] : [];
    const denom = income > 0 ? income : needsTotal + wantsTotal + savingsTotal || 1;
    const pct = (n) => Math.round((n / denom) * 100);
    const fmt = (n) => `${sym}${moneyText(money(n), ccy)}`;
    const N = exports.BUILD_FROM_SPENDING_NOTES;
    const parts = [{
            text: audit.monthsCovered === 1 ? N.builtFromOneMonth : N.builtFromMonths,
            tokens: { '{months}': String(audit.monthsCovered), '{count}': String(audit.transactionCount) },
            sourceTokens: { '{confidence}': exports.BUILD_CONFIDENCE_LABELS[audit.confidence] },
        }];
    const committedTotal = Object.values(committed).reduce((sum, n) => sum + n, 0);
    const leftOver = income > 0 ? money(income - needsTotal - wantsTotal - savingsTotal) : 0;
    const finalLine = new Map();
    for (const line of [...needsBreakdown, ...wantsBreakdown]) {
        finalLine.set(line.category, ((_t = finalLine.get(line.category)) !== null && _t !== void 0 ? _t : 0) + line.amount);
    }
    const raises = Object.entries(current)
        .filter(([category, saved]) => category !== 'Savings' && saved > 0)
        .map(([category, saved]) => { var _a; return ({ category, saved, now: (_a = finalLine.get(category)) !== null && _a !== void 0 ? _a : 0 }); })
        .filter((r) => r.now - r.saved >= 1)
        .sort((a, b) => (b.now - b.saved) - (a.now - a.saved));
    const hasSavedPlan = Object.entries(current).some(([category, saved]) => category !== 'Savings' && saved > 0);
    const raisedBySubscriptions = raises.find((r) => { var _a; return ((_a = committed[r.category]) !== null && _a !== void 0 ? _a : 0) > r.saved + 0.5; });
    const raise = raisedBySubscriptions !== null && raisedBySubscriptions !== void 0 ? raisedBySubscriptions : raises[0];
    const changeNote = raise
        ? {
            text: raisedBySubscriptions
                ? (raise.category === 'Subscriptions' ? N.raisedBySubscriptions : N.raisedByPayments)
                : N.raisedToMatchSpend,
            tokens: { '{from}': fmt(raise.saved), '{to}': fmt(raise.now) },
            sourceTokens: { '{category}': raise.category },
        }
        : null;
    if (income > 0 && needsTotal + wantsTotal > income + 0.01) {
        parts.push({ text: N.overIncome, tokens: { '{amount}': fmt(needsTotal + wantsTotal - income) } });
    }
    else if (income <= 0) {
        parts.push({ text: N.noIncome });
    }
    else {
        if (changeNote)
            parts.push(changeNote);
        const needsMoved = needsCats.some((c) => proposedBefore(c.category) - c.monthlyAvg > 0.5);
        if (!needsMoved) {
            if (!changeNote && !(hasSavedPlan && trimmed <= 0.5)) {
                parts.push(committedTotal > 0
                    ? { text: N.essentialsAndCommittedStay, tokens: { '{amount}': fmt(committedTotal) } }
                    : { text: N.essentialsStay });
            }
        }
        else if (committedTotal > 0) {
            parts.push({ text: N.committedStays, tokens: { '{amount}': fmt(committedTotal) } });
        }
        if (trimmed > 0.5) {
            const biggest = [...needsCats, ...wantsCats]
                .map((c) => ({ c, cut: proposedBefore(c.category) - c.monthlyAvg }))
                .sort((a, b) => b.cut - a.cut)[0];
            const change = {
                tokens: { '{trimmed}': fmt(trimmed), '{from}': fmt(proposedBefore(biggest.c.category)), '{to}': fmt(biggest.c.monthlyAvg) },
                sourceTokens: { '{category}': biggest.c.category },
            };
            parts.push(savingsTotal > 0.5
                ? { text: N.trimToSave, ...change, tokens: { ...change.tokens, '{amount}': fmt(savingsTotal), '{pct}': String(pct(savingsTotal)) } }
                : { text: N.trimOverspend, ...change });
            if (savingsTotal + 0.5 < savingsTarget) {
                parts.push({ text: N.firstStep, tokens: { '{amount}': fmt(savingsTarget) } });
            }
            if (aimDrivesSavings)
                parts.push({ text: N.savingsAim, tokens: { '{pct}': String(Math.round(aimPct * 100)) } });
            if (deepCut) {
                const cut = deepCut;
                parts.push({
                    text: N.deepCut,
                    tokens: { '{pct}': String(Math.round(((cut.from - cut.to) / cut.from) * 100)), '{from}': fmt(cut.from), '{to}': fmt(cut.to) },
                    sourceTokens: { '{category}': cut.category },
                });
            }
        }
        else {
            const savedSavings = (_u = current.Savings) !== null && _u !== void 0 ? _u : 0;
            const savingsKept = savedSavings <= 0 || Math.abs(savingsTotal - savedSavings) < 0.5;
            if (hasSavedPlan && !changeNote && savingsKept)
                parts.push({ text: N.keptLimits });
            parts.push({ text: N.fits, tokens: { '{amount}': fmt(savingsTotal), '{pct}': String(pct(savingsTotal)) } });
            if (leftOver >= 1)
                parts.push({ text: N.spare, tokens: { '{amount}': fmt(leftOver) } });
        }
    }
    if (income > 0 && needsTotal <= income) {
        const goalGap = money(Math.max(0, Number(opts.monthlyGoalsNeed) || 0) - savingsTotal);
        if (goalGap > 0.5)
            parts.push({ text: N.goalGap, tokens: { '{amount}': fmt(goalGap) } });
    }
    return {
        needs: { amount: needsTotal, percentage: pct(needsTotal), breakdown: needsBreakdown },
        wants: { amount: wantsTotal, percentage: pct(wantsTotal), breakdown: wantsBreakdown },
        savings: { amount: savingsTotal, percentage: pct(savingsTotal), breakdown: savingsBreakdown },
        advice: fillBuildNote(parts),
        adviceParts: parts,
    };
}
function budgetToCategoryLimits(budget) {
    var _a;
    const limits = {};
    for (const section of [budget.needs, budget.wants, budget.savings]) {
        for (const line of (_a = section.breakdown) !== null && _a !== void 0 ? _a : []) {
            const category = (0, budgetCategories_1.canonicalizeBudgetCategory)(line.category);
            limits[category] = (limits[category] || 0) + (Number(line.amount) || 0);
        }
    }
    return limits;
}
function recentSpendingFromAudit(audit) {
    return audit.byCategory.map((c) => ({ category: c.category, monthly_average: Math.round(c.monthlyAvg) }));
}
function auditFromCategoryAverages(averages, opts = {}) {
    var _a;
    const txns = (averages !== null && averages !== void 0 ? averages : [])
        .filter((a) => Number(a.monthly_average) > 0)
        .map((a) => ({ amount: -Math.abs(Number(a.monthly_average)), category: a.category, created_at: '2026-01-15' }));
    const audit = auditSpending(txns, { monthlyIncome: opts.income, currencySymbol: opts.currencySymbol });
    const monthsCovered = Math.max(1, (_a = opts.monthsCovered) !== null && _a !== void 0 ? _a : audit.monthsCovered);
    return {
        ...audit,
        monthsCovered,
        confidence: monthsCovered >= 3 ? 'high' : 'medium',
        hasSufficientData: true,
    };
}
},
"lib/statementAnalysis": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.monthlySubscriptionCost = monthlySubscriptionCost;
exports.subscriptionsMonthlyTotal = subscriptionsMonthlyTotal;
exports.statementDuplicateGroupCount = statementDuplicateGroupCount;
exports.observedSpendingFromAnalysis = observedSpendingFromAnalysis;
exports.scoringIncomeForAnalysis = scoringIncomeForAnalysis;
exports.monthsCoveredFromAnalysis = monthsCoveredFromAnalysis;
exports.auditFromAnalysis = auditFromAnalysis;
exports.statementScoreFromAnalysis = statementScoreFromAnalysis;
const Currencies_1 = require("../constants/Currencies");
const budgetCategories_1 = require("./budgetCategories");
const spendingAudit_1 = require("./spendingAudit");
const statementScore_1 = require("./statementScore");
function monthlySubscriptionCost(amount, frequency) {
    const value = Math.abs(Number(amount) || 0);
    if (!(value > 0))
        return 0;
    switch (String(frequency !== null && frequency !== void 0 ? frequency : 'monthly').toLowerCase()) {
        case 'weekly':
            return value * (52 / 12);
        case 'biweekly':
        case 'fortnightly':
            return value * (26 / 12);
        case 'quarterly':
            return value / 3;
        case 'yearly':
        case 'annual':
        case 'annually':
            return value / 12;
        default:
            return value;
    }
}
function subscriptionsMonthlyTotal(subs) {
    return (subs !== null && subs !== void 0 ? subs : []).reduce((sum, sub) => {
        const serverMonthly = Number(sub === null || sub === void 0 ? void 0 : sub.monthly_amount);
        const monthly = Number.isFinite(serverMonthly) && serverMonthly > 0
            ? serverMonthly
            : monthlySubscriptionCost(sub === null || sub === void 0 ? void 0 : sub.amount, sub === null || sub === void 0 ? void 0 : sub.frequency);
        return sum + monthly;
    }, 0);
}
function statementDuplicateGroupCount(subs) {
    return (subs !== null && subs !== void 0 ? subs : []).filter((sub) => { var _a; return Number((_a = sub === null || sub === void 0 ? void 0 : sub.duplicate_count) !== null && _a !== void 0 ? _a : 0) >= 2; }).length;
}
function observedSpendingFromAnalysis(analysis, currencyCode = 'GBP') {
    var _a, _b, _c, _d, _e;
    const rows = [];
    if (Array.isArray(analysis === null || analysis === void 0 ? void 0 : analysis.observed_spending) && analysis.observed_spending.length > 0) {
        rows.push(...analysis.observed_spending);
    }
    else if (analysis === null || analysis === void 0 ? void 0 : analysis.suggested_budget) {
        for (const bucket of ['needs', 'wants', 'savings']) {
            const categories = (_c = (_b = (_a = analysis.suggested_budget) === null || _a === void 0 ? void 0 : _a[bucket]) === null || _b === void 0 ? void 0 : _b.categories) !== null && _c !== void 0 ? _c : {};
            for (const [category, amount] of Object.entries(categories)) {
                rows.push({ category, monthly_average: Number(amount) || 0 });
            }
        }
    }
    const totals = new Map();
    for (const row of rows) {
        const category = (0, budgetCategories_1.canonicalizeTransactionCategory)(String((_d = row === null || row === void 0 ? void 0 : row.category) !== null && _d !== void 0 ? _d : '') || 'Other');
        const amount = Math.abs(Number(row === null || row === void 0 ? void 0 : row.monthly_average) || 0);
        if (!(amount > 0))
            continue;
        totals.set(category, ((_e = totals.get(category)) !== null && _e !== void 0 ? _e : 0) + amount);
    }
    return [...totals.entries()]
        .map(([category, total]) => ({ category, monthly_average: (0, Currencies_1.roundMoney)(total, currencyCode) }))
        .filter((row) => row.monthly_average > 0)
        .sort((a, b) => a.category.localeCompare(b.category));
}
function scoringIncomeForAnalysis(analysis, userIncome) {
    const own = Math.max(0, Number(userIncome) || 0);
    if (own > 0)
        return own;
    return Math.max(0, Number(analysis === null || analysis === void 0 ? void 0 : analysis.monthly_income_estimate) || 0);
}
function monthsCoveredFromAnalysis(analysis) {
    const months = Number(analysis === null || analysis === void 0 ? void 0 : analysis.months_covered);
    return Number.isFinite(months) && months > 1 ? months : 1;
}
function auditFromAnalysis(analysis, opts) {
    var _a;
    const currencyCode = (_a = opts.currencyCode) !== null && _a !== void 0 ? _a : 'GBP';
    return (0, spendingAudit_1.auditFromCategoryAverages)(observedSpendingFromAnalysis(analysis, currencyCode), {
        income: scoringIncomeForAnalysis(analysis, opts.income),
        monthsCovered: monthsCoveredFromAnalysis(analysis),
        currencySymbol: opts.currencySymbol,
    });
}
function statementScoreFromAnalysis(analysis, opts) {
    var _a, _b;
    const observed = observedSpendingFromAnalysis(analysis, (_a = opts.currencyCode) !== null && _a !== void 0 ? _a : 'GBP');
    if (observed.length === 0)
        return null;
    const subs = (_b = analysis === null || analysis === void 0 ? void 0 : analysis.subscriptions) !== null && _b !== void 0 ? _b : [];
    const audit = auditFromAnalysis(analysis, opts);
    if (audit.totalMonthlySpend <= 0 && audit.income <= 0)
        return null;
    return (0, statementScore_1.computeStatementScore)({
        studentContext: opts.studentContext,
        audit,
        subscriptionsMonthly: subscriptionsMonthlyTotal(subs),
        subscriptionCount: subs.length,
        duplicateGroupCount: statementDuplicateGroupCount(subs),
        currencySymbol: opts.currencySymbol,
    });
}
},
"lib/statementScore": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeStatementScore = computeStatementScore;
const scoreBands_1 = require("./scoreBands");
const currencyBidi_1 = require("./currencyBidi");
const translationStore_1 = require("./i18n/translationStore");
const CATEGORY_GUIDELINE_PCT = {
    Housing: 0.35,
    Bills: 0.1,
    Food: 0.15,
    Transport: 0.1,
    Health: 0.08,
    Shopping: 0.08,
    Entertainment: 0.07,
    Subscriptions: 0.05,
    Other: 0.05,
};
const clamp01 = (n) => Math.min(1, Math.max(0, n));
function fmt(symbol, n) {
    return (0, currencyBidi_1.formatIsolatedAmount)(symbol, Math.round(Math.abs(n)).toLocaleString());
}
function tpl(template, tokens) {
    let out = (0, translationStore_1.translateUiString)(template);
    for (const [k, v] of Object.entries(tokens))
        out = out.split(`{${k}}`).join(String(v));
    return out;
}
function computeStatementScore(input) {
    const { audit, currencySymbol } = input;
    const income = audit.income > 0 ? audit.income : 0;
    const spend = Math.max(audit.totalMonthlySpend, 0);
    const denominator = income > 0 ? income : spend;
    const savingsComponent = income > 0 && !input.studentContext ? Math.round(clamp01(audit.savingsRate / 0.2) * 100) : null;
    const wantsShare = denominator > 0 ? audit.buckets.wants / denominator : 0;
    const wantsGuideline = income > 0 ? 0.3 : 0.4;
    const balanceComponent = Math.round(clamp01(1 - Math.max(0, wantsShare - wantsGuideline) / wantsGuideline) * 100);
    const subsShare = denominator > 0 ? input.subscriptionsMonthly / denominator : 0;
    let subsComponent = Math.round(clamp01(1 - Math.max(0, subsShare - 0.05) / 0.1) * 100);
    subsComponent = Math.max(0, subsComponent - input.duplicateGroupCount * 12);
    const parts = [];
    if (savingsComponent !== null)
        parts.push({ value: savingsComponent, weight: 40 });
    parts.push({ value: balanceComponent, weight: 35 });
    parts.push({ value: subsComponent, weight: 25 });
    const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
    const raw = parts.reduce((s, p) => s + p.value * (p.weight / totalWeight), 0);
    const score = Math.min(98, Math.max(5, Math.round(raw)));
    const band = (0, scoreBands_1.scoreBand)(score);
    const weightPct = (w) => Math.round((w / totalWeight) * 100);
    const doingWell = [];
    const watchOut = [];
    if (!input.studentContext && income > 0 && audit.savingsRate >= 0.15) {
        doingWell.push({
            text: tpl('You keep {n}% of your income \u2014 genuinely strong.', {
                n: Math.round(audit.savingsRate * 100),
            }),
        });
    }
    else if (!input.studentContext && income > 0 && audit.savingsRate < 0.05) {
        watchOut.push({
            text: audit.savingsRate <= 0
                ? (0, translationStore_1.translateUiString)(`You're spending everything that comes in \u2014 there's no buffer yet.`)
                : tpl('Only {n}% of income is being saved.', {
                    n: Math.max(1, Math.round(audit.savingsRate * 100)),
                }),
        });
    }
    if (subsShare > 0 && subsShare <= 0.05 && input.subscriptionCount > 0) {
        doingWell.push({
            category: 'Subscriptions',
            text: tpl('Subscriptions are under control at {amount}/mo.', {
                amount: fmt(currencySymbol, input.subscriptionsMonthly),
            }),
        });
    }
    else if (subsShare > 0.1) {
        watchOut.push({
            category: 'Subscriptions',
            text: tpl(income > 0
                ? '{n} subscriptions cost {amount}/mo \u2014 {pct}% of your income.'
                : '{n} subscriptions cost {amount}/mo \u2014 {pct}% of your spending.', {
                n: input.subscriptionCount,
                amount: fmt(currencySymbol, input.subscriptionsMonthly),
                pct: Math.round(subsShare * 100),
            }),
        });
    }
    if (input.duplicateGroupCount > 0) {
        watchOut.push({
            category: 'Subscriptions',
            text: input.duplicateGroupCount === 1
                ? (0, translationStore_1.translateUiString)('1 duplicate subscription detected \u2014 you may be paying twice for the same thing.')
                : tpl('{n} duplicate subscriptions detected \u2014 you may be paying twice for the same thing.', {
                    n: input.duplicateGroupCount,
                }),
        });
    }
    const overs = [];
    for (const cat of audit.byCategory) {
        if (input.studentContext || cat.category === 'Savings' || cat.monthlyAvg <= 0 || denominator <= 0)
            continue;
        const guideline = CATEGORY_GUIDELINE_PCT[cat.category];
        if (!guideline)
            continue;
        const share = cat.monthlyAvg / denominator;
        const adjusted = income > 0 ? guideline : guideline / 0.8;
        if (share > adjusted * 1.25) {
            overs.push({
                category: cat.category,
                monthlyAvg: cat.monthlyAvg,
                excess: (share - adjusted) * denominator,
            });
        }
        else if (share > 0 && share <= adjusted * 0.6 && cat.bucket !== 'savings') {
            if (doingWell.length < 3) {
                doingWell.push({
                    category: cat.category,
                    text: tpl('{category} is well inside a healthy range at {amount}/mo.', {
                        category: (0, translationStore_1.translateUiString)(cat.category),
                        amount: fmt(currencySymbol, cat.monthlyAvg),
                    }),
                });
            }
        }
    }
    overs.sort((a, b) => b.excess - a.excess);
    for (const over of overs) {
        if (watchOut.length >= 3)
            break;
        watchOut.push({
            category: over.category,
            text: tpl('{category} runs hot at {amount}/mo \u2014 roughly {excess} above a comfortable level.', {
                category: (0, translationStore_1.translateUiString)(over.category),
                amount: fmt(currencySymbol, over.monthlyAvg),
                excess: fmt(currencySymbol, over.excess),
            }),
        });
    }
    const steps = [];
    if (input.studentContext)
        steps.push((0, translationStore_1.translateUiString)('Check your funding dates and reserve rent and bills before setting your weekly spending amount.'));
    if (input.duplicateGroupCount > 0) {
        steps.push((0, translationStore_1.translateUiString)('Cancel the duplicate subscriptions \u2014 instant monthly saving.'));
    }
    if (overs.length > 0) {
        steps.push(tpl('Trim {category} toward its new budget \u2014 that alone frees ~{amount}/mo.', {
            category: (0, translationStore_1.translateUiString)(overs[0].category),
            amount: fmt(currencySymbol, overs[0].excess),
        }));
    }
    if (!input.studentContext && income > 0 && audit.savingsRate < 0.1) {
        steps.push((0, translationStore_1.translateUiString)('Automate a small transfer to savings right after payday, before spending starts.'));
    }
    steps.push((0, translationStore_1.translateUiString)('Apply the custom Stash Plan \u2014 it protects essentials and builds in savings headroom.'));
    return {
        score,
        band,
        studentContext: input.studentContext,
        components: {
            savings: savingsComponent,
            balance: balanceComponent,
            subscriptions: subsComponent,
        },
        pillars: {
            savings: {
                score: savingsComponent,
                keptPct: income > 0 && !input.studentContext ? Math.round(audit.savingsRate * 100) : null,
                targetPct: 20,
            },
            balance: { score: balanceComponent, wantsSharePct: Math.round(wantsShare * 100), basis: income > 0 ? 'income' : 'spend' },
            subscriptions: {
                score: subsComponent,
                count: input.subscriptionCount,
                duplicateGroups: input.duplicateGroupCount,
                monthly: input.subscriptionsMonthly,
            },
        },
        weights: {
            savings: savingsComponent === null ? 0 : weightPct(40),
            balance: weightPct(35),
            subscriptions: weightPct(25),
        },
        doingWell: doingWell.slice(0, 3),
        watchOut: watchOut.slice(0, 3),
        steps: steps.slice(0, 3),
    };
}
},
"lib/subscriptionMath": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.monthlyAmountOf = monthlyAmountOf;
exports.isForeignCurrencyRow = isForeignCurrencyRow;
exports.monthlyTotalInDisplayCurrency = monthlyTotalInDisplayCurrency;
function monthlyAmountOf(sub) {
    const amt = Number(sub.amount) || 0;
    switch (sub.cycle) {
        case 'weekly': return amt * 4.33;
        case 'biweekly': return amt * 2.17;
        case 'yearly': return amt / 12;
        default: return amt;
    }
}
function isForeignCurrencyRow(sub, displayCurrency) {
    return !!sub.currency_code && sub.currency_code.toUpperCase() !== displayCurrency.toUpperCase();
}
function monthlyTotalInDisplayCurrency(subs, displayCurrency) {
    return subs
        .filter(s => !isForeignCurrencyRow(s, displayCurrency))
        .reduce((sum, s) => sum + monthlyAmountOf(s), 0);
}
},
"lib/transactionFilters": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.INTERNAL_TRANSFER_CATEGORIES = void 0;
exports.isInternalTransfer = isInternalTransfer;
exports.isLinkedCreditCardRepayment = isLinkedCreditCardRepayment;
exports.isCountableSpend = isCountableSpend;
exports.isCountableIncome = isCountableIncome;
exports.isForeignLinkedTxn = isForeignLinkedTxn;
exports.INTERNAL_TRANSFER_CATEGORIES = new Set([
    'Manual Stash',
    'Goal',
]);
function isInternalTransfer(category) {
    if (!category)
        return false;
    return exports.INTERNAL_TRANSFER_CATEGORIES.has(category);
}
function isLinkedCreditCardRepayment(tx) {
    var _a, _b, _c;
    if (!tx.bank_account_id)
        return false;
    const text = `${(_a = tx.category) !== null && _a !== void 0 ? _a : ''} ${(_b = tx.merchant) !== null && _b !== void 0 ? _b : ''} ${(_c = tx.description) !== null && _c !== void 0 ? _c : ''}`;
    return /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i.test(text);
}
function isCountableSpend(tx) {
    var _a;
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0)
        return false;
    if (tx.exclude_from_budget === true)
        return false;
    if (tx.category === 'Adjustment')
        return false;
    return !isInternalTransfer((_a = tx.category) !== null && _a !== void 0 ? _a : null) && !isLinkedCreditCardRepayment(tx);
}
function isCountableIncome(tx) {
    var _a;
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0)
        return false;
    if (tx.exclude_from_budget === true)
        return false;
    if (isInternalTransfer((_a = tx.category) !== null && _a !== void 0 ? _a : null))
        return false;
    if (isLinkedCreditCardRepayment(tx))
        return false;
    if (tx.category === 'Adjustment')
        return false;
    return true;
}
function isForeignLinkedTxn(tx, homeCurrency) {
    if (!homeCurrency)
        return false;
    if (!tx.bank_account_id)
        return false;
    if (!tx.currency_code)
        return false;
    return tx.currency_code.toUpperCase() !== homeCurrency.toUpperCase();
}
}
};
var cache = {};
function resolve(fromId, spec) {
    if (spec.charAt(0) !== ".") throw new Error("Only relative requires are bundled: " + spec);
    var parts = fromId.split("/");
    parts.pop();
    spec.split("/").forEach(function (seg) {
        if (seg === "" || seg === ".") return;
        if (seg === "..") parts.pop(); else parts.push(seg);
    });
    return parts.join("/");
}
function load(id) {
    var hit = cache[id];
    if (hit) return hit.exports;
    var def = defs[id];
    if (!def) throw new Error("Module not bundled: " + id);
    var mod = { exports: {} };
    cache[id] = mod;
    def.call(mod.exports, mod, mod.exports, function (spec) { return load(resolve(id, spec)); });
    return mod.exports;
}
var analysis = load("lib/statementAnalysis");
var bands = load("lib/scoreBands");

// Mirrors how components/BankImportScreen.tsx calls the score for a user with no
// profile: studentContext is false, and the income is the statement's own estimate
// (effectiveIncome = aiIncomeEstimate) or undefined when that is 0. The currency is
// the caller's (the site is GBP).
function scoringOptions(response, opts) {
    var options = opts || {};
    var estimate = Number(response.analysis.monthly_income_estimate) || 0;
    return {
        studentContext: false,
        income: estimate > 0 ? estimate : undefined,
        currencySymbol: options.currencySymbol || "\u00a3",
        currencyCode: options.currencyCode || "GBP"
    };
}

function hasAnalysis(response) {
    return !!response && !!response.analysis && typeof response.analysis === "object";
}

// Wraps a computation over an analyze-bank-statement response. A response that is
// missing or malformed means "nothing scorable", never an exception in the page.
function fromResponse(compute, makeEmpty) {
    return function (response, opts) {
        if (!hasAnalysis(response)) return makeEmpty();
        try {
            return compute(response, opts);
        } catch (error) {
            return makeEmpty();
        }
    };
}

root.StashMoneyScore = {
    // The app's StatementScore for an analyze-bank-statement response, or null.
    scoreFromResponse: fromResponse(function (response, opts) {
        return analysis.statementScoreFromAnalysis(response.analysis, scoringOptions(response, opts));
    }, function () { return null; }),
    // The grounded SpendingAudit the score reads from (totals, savings rate, per-category rows).
    auditFromResponse: fromResponse(function (response, opts) {
        return analysis.auditFromAnalysis(response.analysis, scoringOptions(response, opts));
    }, function () { return null; }),
    // Average monthly spend per canonical category, one row each, sorted by name.
    observedSpendingFromResponse: fromResponse(function (response, opts) {
        var options = opts || {};
        return analysis.observedSpendingFromAnalysis(response.analysis, options.currencyCode || "GBP");
    }, function () { return []; }),
    // Band helpers, exactly the app's (lib/scoreBands.ts). The app shows the word
    // and colour with allowRed = true.
    scoreBand: bands.scoreBand,
    scoreBandWord: bands.scoreBandWord,
    scoreBandColor: bands.scoreBandColor,
    scoreWord: bands.scoreWord,
    scoreColor: bands.scoreColor
};
})(typeof window !== "undefined" ? window : globalThis);
