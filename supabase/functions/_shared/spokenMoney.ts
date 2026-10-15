// supabase/functions/_shared/spokenMoney.ts
//
// The money rule appended to the Solon VOICE prompt. Names the user's currency
// (ISO code, spoken unit words, precision) independent of the reply language,
// and tells the model how to make every figure understandable on a call.
//
// Pure: no IO, no Deno globals, no remote imports (jest imports it directly).

import { minorUnitFactor } from './minorUnits.ts';

export interface SpokenCurrencyUnits {
    code: string;
    /** Written symbol as the app shows it, used only for the worked example. */
    symbol: string;
    /** Full spoken name of the currency, e.g. "British pounds". */
    name: string;
    major: string;
    majorPlural: string;
    minor: string;
    minorPlural: string;
    /** Minor units per major unit (100, or 1000 for OMR). */
    perMajor: number;
}

// code → [symbol, name, major, majorPlural, minor, minorPlural]
const UNITS: Record<string, [string, string, string, string, string, string]> = {
    GBP: ['£', 'British pounds', 'pound', 'pounds', 'penny', 'pence'],
    EUR: ['€', 'euros', 'euro', 'euros', 'cent', 'cents'],
    USD: ['$', 'US dollars', 'dollar', 'dollars', 'cent', 'cents'],
    CAD: ['CA$', 'Canadian dollars', 'Canadian dollar', 'Canadian dollars', 'cent', 'cents'],
    AUD: ['A$', 'Australian dollars', 'Australian dollar', 'Australian dollars', 'cent', 'cents'],
    NGN: ['₦', 'Nigerian naira', 'naira', 'naira', 'kobo', 'kobo'],
    AED: ['AED', 'UAE dirhams', 'UAE dirham', 'UAE dirhams', 'fils', 'fils'],
    TRY: ['₺', 'Turkish lira', 'Turkish lira', 'Turkish lira', 'kuruş', 'kuruş'],
    OMR: ['OMR', 'Omani rials', 'Omani rial', 'Omani rials', 'baisa', 'baisa'],
    EGP: ['E£', 'Egyptian pounds', 'Egyptian pound', 'Egyptian pounds', 'piastre', 'piastres'],
    GMD: ['D', 'Gambian dalasi', 'Gambian dalasi', 'Gambian dalasi', 'butut', 'bututs'],
};

export function spokenCurrencyUnits(code: string | null | undefined): SpokenCurrencyUnits | null {
    const c = (code ?? '').trim().toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(UNITS, c)) return null;
    const [symbol, name, major, majorPlural, minor, minorPlural] = UNITS[c];
    return { code: c, symbol, name, major, majorPlural, minor, minorPlural, perMajor: minorUnitFactor(c) };
}

const CLARITY = `Make every figure clear: answer the question asked first. For each figure say what it is and its period (today, this week, per month, per year). Use only figures from the context or a PURCHASE CHECK / USER SIGNALS block; never compute new totals across currencies or invent a number. If the figure needed is missing, say so plainly or ask one short question. End with at most one useful next step.`;

const STORE_SUB = `A store subscription (such as Stash AI Pro) is billed by the app store in its own currency; never present it as charged in the budgeting currency.`;

/** A worked example at the currency's real precision: "£5.99", "OMR 1.250", "₦2,500". */
function exampleAmount(u: SpokenCurrencyUnits): string {
    // Naira is shown in whole naira (moneyFormat WHOLE_UNIT_DISPLAY); nobody prices in kobo.
    const digits = u.code === 'NGN' ? '2,500' : u.perMajor === 1000 ? '1.250' : u.perMajor === 1 ? '599' : '5.99';
    return /^[A-Z]{2,3}$/.test(u.symbol) ? `${u.symbol} ${digits}` : `${u.symbol}${digits}`;
}

/** Slang that belongs to another currency ("a tenner" to a euro user). */
function slangLine(code: string): string {
    const banned = [
        ...(code === 'GBP' ? [] : ['quid', 'tenner', 'fiver']),
        ...(['USD', 'CAD', 'AUD'].includes(code) ? [] : ['bucks']),
    ];
    return ` Never use money slang that is not ${code} (${banned.map((w) => `"${w}"`).join(', ')}).`;
}

export function spokenMoneyRule(code: string | null | undefined): string {
    const u = spokenCurrencyUnits(code);
    if (!u) {
        return [
            'MONEY ON THIS CALL:',
            `The user's currency is not known. Do not name any currency or say a currency word (no "dollars", "pounds", "euros", "cents" or similar). Keep every amount exactly as written in LIVE FINANCIAL CONTEXT, digits with the symbol or code shown there, and if the currency matters to the answer, ask which currency they use.`,
            `Never convert between currencies unless a LIVE_EXCHANGE_RATE is given in context, and never quote a bare exchange rate.`,
            CLARITY,
            STORE_SUB,
        ].join('\n');
    }
    return [
        'MONEY ON THIS CALL:',
        `The user's money is ${u.code} (${u.name}; ${u.perMajor} ${u.minorPlural} to one ${u.major}). Every amount in LIVE FINANCIAL CONTEXT is in ${u.code} unless that row names its own currency.`,
        `Write every amount as digits WITH its currency symbol or code exactly as the context shows it (for example "${exampleAmount(u)}"); never a bare number for money. An amount in ${u.code} is only ever ${u.majorPlural} and ${u.minorPlural}: never call it by any other currency's name or units.`,
        `A row in another currency keeps its own currency; never add it into ${u.code} totals or relabel it. Convert only with a LIVE_EXCHANGE_RATE given in context, then say both amounts with their currencies; never quote a bare exchange rate.`,
        `The reply language never changes the currency.${slangLine(u.code)}`,
        CLARITY,
        STORE_SUB,
    ].join('\n');
}
