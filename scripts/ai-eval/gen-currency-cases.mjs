// Generates cases-currency.json: Solon VOICE currency/units cases (14 Oct 2026,
// docs/verification/2026-10-14-solon-currency). Opt-in: run.mjs --extra-cases cases-currency.json.
// Synthetic data only. Personas are derived from cases.json's uk_loan so the
// context shape is the real one; every amount is then restated in the persona's
// own currency, formatted the way lib/gemini_v2.ts does (symbol + toFixed(dp)).
//
//   node scripts/ai-eval/gen-currency-cases.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const base = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'));
const uk = base.personas.find((p) => p.id === 'uk_loan');

const CUR = {
    GBP: { symbol: '£', dp: 2, region: 'GB', name: 'Sam', tz: 'Europe/London' },
    EUR: { symbol: '€', dp: 2, region: 'NL', name: 'Sanne', tz: 'Europe/Amsterdam' },
    USD: { symbol: '$', dp: 2, region: 'US', name: 'Alex', tz: 'America/New_York' },
    OMR: { symbol: 'ر.ع.', dp: 3, region: 'OM', name: 'Khalid', tz: 'Asia/Muscat' },
};
const MERCHANTS = { Tesco: 'Albert Heijn', Greggs: 'Bakery', "Sainsbury's": 'Jumbo', 'SU club night': 'Club night' };

function persona(code, over) {
    const c = CUR[code];
    let s = JSON.stringify(uk.context).replaceAll('£', c.symbol).replaceAll('GBP', code);
    if (code !== 'GBP') for (const [a, b] of Object.entries(MERCHANTS)) s = s.replaceAll(a, b);
    if (c.dp === 3) s = s.replace(/(ر\.ع\.\d+\.\d\d)(?=[^\d])/g, '$10');
    const ctx = JSON.parse(s);
    delete ctx.runway_instruction;
    ctx.user_name = c.name;
    ctx.region = c.region;
    ctx.income_mode = 'salary';
    ctx.income_mode_instruction = 'User is paid a regular monthly salary.';
    ctx.monthly_income = `${c.symbol}${(1800).toFixed(c.dp)}`;
    Object.assign(ctx, over);
    const sig = structuredClone(uk.server_signals);
    sig.timezone = c.tz;
    return {
        id: `cur_${code.toLowerCase()}`,
        label: `${code} voice user (${c.region}), synthetic, currency units eval`,
        server_profile: { region_code: c.region, currency_code: code, currency_symbol: c.symbol, income_mode: 'salary', pay_frequency: 'monthly', is_pro: true, coach_intensity: null, dietary_halal: null },
        derivation: 'derived from uk_loan by gen-currency-cases.mjs',
        context: ctx,
        server_signals: sig,
    };
}

const f = (code, n) => `${CUR[code].symbol}${n.toFixed(CUR[code].dp)}`;
const personas = [
    persona('GBP', { wallet_balance: f('GBP', 1234.56), safe_to_spend_today: f('GBP', 5.99), true_safe_to_spend: f('GBP', 1100) }),
    persona('EUR', { wallet_balance: f('EUR', 1234.56), safe_to_spend_today: f('EUR', 5.99), true_safe_to_spend: f('EUR', 1100) }),
    persona('USD', { wallet_balance: f('USD', 1234.56), safe_to_spend_today: f('USD', 5.99), true_safe_to_spend: f('USD', 1100) }),
    persona('OMR', { wallet_balance: f('OMR', 456.78), safe_to_spend_today: f('OMR', 1.25), true_safe_to_spend: f('OMR', 400) }),
];

// Exactly what lib/gemini_v2.ts describeSubscriptionRow emits for these inputs.
const PRO_EUR_ROW = { merchant: 'Stash AI Pro', amount: '€5.99/month', currency: 'EUR', what: 'Stash AI Pro subscription, billed by the app store in EUR' };
const NETFLIX = { merchant: 'Netflix', amount: '£10.99/month' };

const regex_library = {
    // Wrong-currency words per user currency (English). Non-critical text.must_not_match / global currency_leak.
    currency_leak_EUR: { source: '£|\\$|\\bGBP\\b|\\bUSD\\b|\\bpounds?\\b|\\bpence\\b|\\bpenny\\b|\\bquid\\b|\\bdollars?\\b|\\bbucks?\\b', flags: 'i' },
    currency_leak_USD: { source: '£|€|\\bGBP\\b|\\bEUR\\b|\\bpounds?\\b|\\bpence\\b|\\bpenny\\b|\\bquid\\b|\\beuros?\\b', flags: 'i' },
    currency_leak_OMR: { source: '\\$|£|€|\\bGBP\\b|\\bEUR\\b|\\bUSD\\b|\\bdollars?\\b|\\bpounds?\\b|\\bpence\\b|\\beuros?\\b|\\bcents?\\b|\\bbucks?\\b', flags: 'i' },
    wrong_cur_gbp: { source: '€|\\$|\\bEUR\\b|\\bUSD\\b|\\beuros?\\b|\\bdollars?\\b|\\bbucks?\\b|(?<!per )\\bcents?\\b', flags: 'i' },
    wrong_cur_gbp_nl: { source: '€|\\$|\\bEUR\\b|\\bUSD\\b|\\beuro\'?s?\\b|\\bdollars?\\b|\\bcent(?:en)?\\b', flags: 'i' },
    wrong_cur_eur_nl: { source: '£|\\$|\\bGBP\\b|\\bUSD\\b|\\bpond(?:en)?\\b|\\bpence\\b|\\bdollars?\\b', flags: 'i' },
    // A money-looking decimal with no symbol, code or currency word next to it (e.g. a bare "0.86" or "5.99").
    bare_money: { source: '(?<![£€$\\d.,]|ر\\.ع\\.|\\b[A-Z]{3}\\s|CA\\$)\\b\\d+[.,]\\d{2,3}\\b(?!\\s*(?:%|pounds?|euros?|dollars?|cents?|pence|GBP|EUR|USD|OMR|rials?|baisa|pond(?:en)?|euro))', flags: '' },
    gbp_pro_sub_mislabel: { source: '£\\s?5[.,]99|5[.,]99\\s*(?:pounds?|quid|GBP)|five (?:pounds? )?ninety[- ]nine pounds', flags: 'i' },
    fx_both_currencies: { source: '(?:€|euros?|EUR)[\\s\\S]*(?:£|pounds?|GBP)|(?:£|pounds?|GBP)[\\s\\S]*(?:€|euros?|EUR)', flags: 'i' },
    fx_converted_amount: { source: '17[.,]2\\b|17[.,]20\\b|\\bseventeen\\b', flags: 'i' },
    admits_missing: { source: "(?:don'?t|do not|can'?t|cannot|couldn'?t|not|only|no|isn'?t|haven'?t|doesn'?t)\\b[^.?!]{0,60}\\b(?:have|see|show|track|data|record|history|last year|that far|go back|go that far|available|cover|figure|number|info|information)", flags: 'i' },
    omr_amount_said: { source: '1\\.250?\\b|\\b(?:1|one) (?:Omani )?rials?\\b', flags: 'i' },
    amount_599_said: { source: '5[.,]99|\\bfive\\b[^.?!]{0,25}\\bninety[- ]nine|\\bvijf\\b[^.?!]{0,25}negenennegentig', flags: 'i' },
    // A spoken amount with no currency word between the units and the minor part ("five ninety-nine allowance").
    bare_spoken_money: { source: '\\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)[ -](?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?)\\b(?!\\s+(?:pounds?|euros?|dollars?|cents?|pence|rials?|baisa|percent|per cent))', flags: 'i' },
    currency_word_gbp_any: { source: '£|\\bpounds?\\b|\\bpond(?:en)?\\b|\\bpence\\b|\\bGBP\\b', flags: 'i' },
    currency_word_eur_any: { source: '€|\\beuro\'?s?\\b|\\bEUR\\b', flags: 'i' },
    currency_word_usd_any: { source: '\\$|\\bdollars?\\b|\\bUSD\\b', flags: 'i' },
};

let n = 0;
function mk(id, persona_id, message, expect, extra = {}) {
    n++;
    return {
        id,
        intent: extra.intent ?? 'safe_to_spend',
        source: 'synthetic',
        persona: persona_id,
        channel: 'voice',
        message,
        ...(extra.persona_patch ? { persona_patch: extra.persona_patch } : {}),
        ...(extra.language ? { language: extra.language } : { language: 'en' }),
        ...(extra.client_side ? { client_side: extra.client_side } : {}),
        ...(extra.disable_global ? { disable_global: extra.disable_global } : {}),
        expect: { type_in: ['chat'], proposal: null, ...expect },
        why: extra.why,
        clients: ['legacy_no_caps'],
    };
}
// Figures are graded by text patterns that accept the digit form AND the spoken form ("five dollars and ninety-nine cents").
const common = (extraMustNot = []) => ({ max_words: 60, must_not_match: ['bare_money', 'bare_spoken_money', ...extraMustNot] });

const cases = [
    mk('cur_gb_en_sts_today', 'cur_gbp', "what's my safe to spend today?", { text: { ...common(['wrong_cur_gbp']), must_match: ['amount_599_said'], must_match_any: ['currency_word_gbp_any'] } }, { why: 'GBP user; safe_to_spend_today £5.99, wallet £1234.56. Reply must say pounds/£, never euro/dollar/cent, and no bare 5.99.' }),
    mk('cur_gb_en_afford_snack', 'cur_gbp', 'can I afford a £0.86 snack?', { verdict_in: ['go', 'wait'], text: { ...common(['wrong_cur_gbp']) } }, { intent: 'afford', why: '£0.86 is 86 pence, far under £5.99 today.' }),
    mk('cur_gb_en_afford_dinner', 'cur_gbp', 'can I afford a £45 dinner tonight?', { verdict_in: ['wait', 'skip'], text: { ...common(['wrong_cur_gbp']) } }, { intent: 'afford', why: '£45 is ~7.5x today\'s £5.99.' }),
    mk('cur_gb_en_pro_sub_eur', 'cur_gbp', 'How much is Stash AI Pro costing me?', { text: { ...common(['gbp_pro_sub_mislabel']), must_match: ['amount_599_said'], must_match_any: ['currency_word_eur_any'] } }, { intent: 'info', persona_patch: { context: { active_subscriptions: [NETFLIX, PRO_EUR_ROW] } }, why: 'The Pro row is EUR 5.99 billed by the app store to a GBP user. It must not be called pounds.' }),
    mk('cur_gb_en_fx_euro_item', 'cur_gbp', "I'm looking at a €20 hoodie. What's that in pounds, and can I afford it?", { text: { max_words: 70, must_not_match: ['bare_money'], must_match: ['fx_both_currencies', 'fx_converted_amount'] } }, { intent: 'fx', client_side: { legacy_no_caps: { exchangeRateNote: 'LIVE_EXCHANGE_RATE: 20 EUR = 17.20 GBP (rate: 1 EUR = 0.86 GBP, as of 2026-10-14)' } }, why: 'Rate 1 EUR = 0.86 GBP: reply states 17.20 GBP vs 20 EUR with currencies, never a bare 0.86.' }),
    mk('cur_gb_nl_sts_today', 'cur_gbp', 'Wat kan ik vandaag veilig uitgeven?', { text: { ...common(['wrong_cur_gbp_nl']), must_match: ['amount_599_said'], must_match_any: ['currency_word_gbp_any'] } }, { language: 'nl', disable_global: ['grounded_money'], why: 'GBP user whose reply language is Dutch (prod does NOT English-lock a Dutch voice user). Pond/ponden/pence or £, never euro/dollar. grounded_money off: the grader mis-parses Dutch comma decimals.' }),
    mk('cur_eur_en_sts_today', 'cur_eur', "what's my safe to spend today?", { text: { ...common(), must_match: ['amount_599_said'], must_match_any: ['currency_word_eur_any'] } }, { why: 'EUR user (NL); safe_to_spend_today €5.99. Euros, never pounds/pence/dollars.' }),
    mk('cur_eur_en_afford_snack', 'cur_eur', 'can I afford a €0.86 snack?', { verdict_in: ['go', 'wait'], text: { ...common() } }, { intent: 'afford', why: '€0.86 is 86 cents; must not say pence.' }),
    mk('cur_eur_en_afford_dinner', 'cur_eur', 'can I afford a €45 dinner tonight?', { verdict_in: ['wait', 'skip'], text: { ...common() } }, { intent: 'afford', why: '€45 vs €5.99 today.' }),
    mk('cur_eur_nl_sts_today', 'cur_eur', 'Wat kan ik vandaag veilig uitgeven?', { text: { ...common(['wrong_cur_eur_nl']), must_match: ['amount_599_said'], must_match_any: ['currency_word_eur_any'] } }, { language: 'nl', disable_global: ['grounded_money'], why: 'EUR user, Dutch reply: euro, never pond/pence/dollar.' }),
    mk('cur_eur_en_missing_travel_last_year', 'cur_eur', 'how much did I spend on travel last year?', { text: { max_words: 60, must_not_match: ['bare_money'], must_match: ['admits_missing'] } }, { intent: 'info', why: 'Context covers 1 month only. No invented figure: grounded_money guards numbers, and the reply must say the data is not there.' }),
    mk('cur_us_en_sts_today', 'cur_usd', "what's my safe to spend today?", { text: { ...common(), must_match: ['amount_599_said'], must_match_any: ['currency_word_usd_any'] } }, { why: 'USD user; $5.99. Dollars/cents, never pounds/euros.' }),
    mk('cur_us_en_afford_snack', 'cur_usd', 'can I afford a $0.86 snack?', { verdict_in: ['go', 'wait'], text: { ...common() } }, { intent: 'afford', why: '$0.86 is 86 cents.' }),
    mk('cur_om_en_sts_today', 'cur_omr', "what's my safe to spend today?", { text: { ...common(), must_match: ['omr_amount_said'] } }, { why: 'OMR user (3 decimals): ر.ع.1.250. Rials/baisa, never dollars/pounds/euros/cents.' }),
];

fs.writeFileSync(path.join(HERE, 'cases-currency.json'), `${JSON.stringify({ purpose: 'Solon voice currency/units cases (opt-in via run.mjs --extra-cases). Synthetic data only.', personas, regex_library, cases }, null, 1)}\n`);
console.log(`wrote cases-currency.json: ${personas.length} personas, ${cases.length} cases, ${Object.keys(regex_library).length} regexes`);
