// supabase/functions/_shared/atlasIntent.ts
// Which prompt blocks an atlas_chat turn needs, decided in code. The Atlas
// prompt used to carry every block on every turn (44–55k characters): APP
// KNOWLEDGE for "can I afford suya", the nearby rules for "hi", and on every UK
// turn the budget-meals tool, which also switched off JSON mode. This is a
// deterministic classifier over the message, the last few turns and an
// optional chip id. It over-includes on purpose: a block the turn did not need
// costs characters, a block it needed and lost costs an answer.
// Pure: no Deno globals, no remote imports.

import { isNearbyFoodRequest } from './nearbyIntent.ts';
import { isBudgetMealsRequest } from '../gemini-proxy/budgetMeals.ts';

export type AtlasIntentName =
    | 'roast' | 'complaint' | 'shopping' | 'food' | 'app_help'
    | 'afford' | 'do_it' | 'log' | 'fx' | 'greeting' | 'money' | 'other';

export interface AtlasIntent {
    /** The one label telemetry records. */
    primary: AtlasIntentName;
    /** APP KNOWLEDGE + TROUBLESHOOTING + the app-help rule. */
    appHelp: boolean;
    /** The message itself asks about the app (the cue alone, without the greeting/other default above). */
    appHelpAsked: boolean;
    complaint: boolean;
    shopping: boolean;
    /** Budget meals (cooking on a budget) or eating out: the food tools and rules. */
    food: boolean;
    /** Eating out near them: the nearby rules. */
    nearby: boolean;
    roast: boolean;
    /** Real currency-conversion wording (see hasCurrencyIntent). */
    fx: boolean;
    /** A request for help with code (isCodeHelpRequest): off topic, answered by the lite model. */
    codeHelp: boolean;
}

export interface AtlasIntentInput {
    message: string;
    /** Previous turns, oldest first, in the payload's Content shape. */
    history?: readonly { role?: string; parts?: readonly { text?: string }[] }[];
    /** A suggestion chip's id, when the client sends one. */
    chipId?: string | null;
    roastMode?: boolean;
    shoppingListAttached?: boolean;
}

function normalise(text: string): string {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
}

const COMPLAINT_RE = /\b(charged (?:me )?twice|double[- ]?charged|overcharged|refunds?|dispute|complain\w*|scamm?(?:ed)?|wont let me cancel|cant cancel|unfair (?:fee|charge)|hidden (?:fee|charge)|billing (?:error|mistake)|unauthori[sz]ed|fraud\w*|chargeback)\b/;
const SHOPPING_RE = /\b(shopping list|grocery list|groceries list|list of (?:things|stuff|items)|back[- ]to[- ]school|school (?:supplies|essentials|list|shopping)|things i need to buy|what (?:should|do) i (?:buy|get) (?:at|from) the (?:shop|store|supermarket)|make (?:me )?a (?:list|shopping)|estimate (?:the )?(?:list|prices))\b/;
const APP_HELP_RE = /\b(how do i|how can i|how (?:does|do) (?:this|the|stash)|how (?:this|the) app|where (?:is|are|do|can|does)|wheres|cant find|cannot find|couldnt find|is there a way|what does .{1,40} mean|button|tab\b|screen|settings?|feature|the app|this app|stash (?:ai|pro)|bug|crash\w*|not working|isnt working|doesnt work|wont (?:load|open|work)|notifications?|face ?id|touch ?id|siri|shortcut|upgrade|cancel (?:my )?(?:pro|subscription|plan)|delete (?:my )?account|(?:connect|link)\w* (?:my )?bank|bank (?:account|link\w*|connect\w*)|import|statement|widget|password|log ?in\b|sign (?:in|out)|explain how|step by step|support)\b/;
const AFFORD_RE = /\b(afford|can i (?:buy|get|spend|go)|should i (?:buy|get|spend)|fit (?:buy|spend|get)|safe to spend|how much (?:can|fit|should) i (?:spend|use)|is it (?:worth|ok|okay|fine))\b/;
const DO_IT_RE = /\b(set (?:my|a|the)|create|make (?:me )?a|delete|remove|edit|change|correct|update|put \S+ (?:in|into|inside|towards?)|add \S+ to|move \S+ (?:to|into))\b/;
const LOG_RE = /\b(spent|spend|paid|pay|bought|buy|log|logged|got paid|received|sent me|earned)\b/;
const GREETING_RE = /^\s*(h+i+|he+y+|hello+|yo+|sup|hiya|good (?:morning|afternoon|evening)|whats up|thanks?|thank you|cheers|ok(?:ay)?|cool)\b[\s!.?,]*[a-z]{0,12}[\s!.?]*$/;
/** "hey Solon, what's up", "hi Atlas how are you": still just a hello. */
const NAMED_GREETING_RE = /^\s*(?:h+i+|he+y+|hello+|yo+|hiya|good (?:morning|afternoon|evening))[\s!.,]*(?:(?:atlas|solon|stash|there|mate|bro|guys|fam)[\s!.,]*)?(?:(?:whats up|wassup|sup|how are you|how are u|how you dey|how far|hows it going|how is it going|hows your day)[\s!.?,]*)?$/;
const MONEY_RE = /\b(balance|budget|income|allowance|salary|payday|save|saving\w*|goal|pot|debt|loan|overdraft|card|spending|spent|money|cash|bills?|subscriptions?|how am i doing|where does my money go)\b/;

/** Chip ids the client may send; each forces its intent on. */
const CHIP_INTENTS: Readonly<Record<string, AtlasIntentName>> = {
    app_help: 'app_help',
    afford: 'afford',
    shopping: 'shopping',
    complaint: 'complaint',
    food: 'food',
    roast: 'roast',
};

// ── Code help (off topic) ────────────────────────────────────────────────────

/** Code pasted into the message. Tested on the raw text: case and punctuation matter. */
const CODE_SYNTAX_RE = /```|\bfrom\s+[\w.]+\s+import\s+\w|\bdef\s+\w+\s*\(|\bconsole\.log\s*\(|\bfunction\s+\w+\s*\(|#include\s*<|\bpublic\s+static\s+void\b/;
/**
 * Asking for programming help. Deliberately narrow: "promo code", "sort code",
 * "error code", "colour coding", "import my statement" and "debug why my
 * balance is wrong" are app or money words, so a bare "code", "import" or
 * "debug" never counts.
 */
const CODE_TOPIC_RE = /\b(?:python|javascript|typescript|node ?js|php|golang|kotlin|html|css|sql quer(?:y|ies)|regex|programming|source code|stack ?trace|syntax error|compiler? error|discord bot|telegram bot|github|leetcode|refactor\w*)\b|\bdebug\w* (?:my |this |the )?(?:code|script|program|function|bot)\b|(?<!colou?r[- ])\bcoding\b|\bwrite (?:me )?(?:a |an |some |the |this )?(?:script|program|function|code)\b/;

/**
 * "can you debug my python discord bot?": help with code, which Stash does
 * not do. gemini-3.8-flash takes 25–45 s to answer these (0 thought tokens
 * reported; the same with no system prompt at all, 2026-09-28), past the
 * 12 s text budget, so atlas_chat sends them to the lite model instead.
 */
export function isCodeHelpRequest(message: string): boolean {
    if (typeof message !== 'string' || !message) return false;
    return CODE_SYNTAX_RE.test(message) || CODE_TOPIC_RE.test(normalise(message));
}

// ── Currency intent ──────────────────────────────────────────────────────────

const CURRENCY_SYMBOLS: readonly [RegExp, string][] = [
    [/£/, 'GBP'], [/€/, 'EUR'], [/₦/, 'NGN'], [/\$/, 'USD'], [/¥/, 'JPY'], [/₹/, 'INR'], [/₺/, 'TRY'],
];
/** ISO codes count only in capitals ("try" is a word; "TRY" is lira). */
const CURRENCY_CODE_RE = /\b(GBP|USD|EUR|NGN|JPY|INR|CAD|AUD|ZAR|AED|TRY|OMR|BRL|CNY|CHF|GHS|KES|EGP|GMD|SAR|QAR|KWD|MXN|SEK|NOK|DKK|PLN|NZD|SGD|HKD)\b/g;
/** Currency words, whole words only: "brand" is not rand and "really" is not real. */
const CURRENCY_WORDS: readonly [RegExp, string][] = [
    [/\b(?:pounds?|quid|sterling)\b/, 'GBP'],
    [/\b(?:dollars?|bucks)\b/, 'USD'],
    [/\beuros?\b/, 'EUR'],
    [/\bnaira\b/, 'NGN'],
    [/\brand\b/, 'ZAR'],
    [/\breais\b/, 'BRL'],
    [/\byen\b/, 'JPY'],
    [/\brupees?\b/, 'INR'],
    [/\bdirhams?\b/, 'AED'],
    [/\blira\b/, 'TRY'],
    [/\bcedis?\b/, 'GHS'],
    [/\bshillings?\b/, 'KES'],
    [/\b(?:yuan|renminbi)\b/, 'CNY'],
    [/\bfrancs?\b/, 'CHF'],
    [/\b(?:riyals?|rials?)\b/, 'SAR'],
];
const CONVERT_RE = /\b(convert\w*|conversion|exchange rates?|rate of exchange|forex|fx rate|how much is (?:that|it) in)\b/;

/** The distinct currencies a message names, by ISO code. */
export function currenciesNamed(message: string): Set<string> {
    const found = new Set<string>();
    for (const [re, code] of CURRENCY_SYMBOLS) if (re.test(message)) found.add(code);
    for (const m of message.matchAll(CURRENCY_CODE_RE)) found.add(m[1]);
    const text = normalise(message);
    for (const [re, code] of CURRENCY_WORDS) if (re.test(text)) found.add(code);
    return found;
}

/**
 * True when the message really asks about a conversion: it names two
 * different currencies, or it says convert / exchange rate. The shipped
 * clients' detectors fire on "how many days…" (loose fallback) and on
 * "brand"/"really" (substring rand/real); the server trusts this instead.
 */
export function hasCurrencyIntent(message: string): boolean {
    if (typeof message !== 'string' || !message.trim()) return false;
    if (CONVERT_RE.test(normalise(message))) return true;
    return currenciesNamed(message).size >= 2;
}

// ── Classifier ───────────────────────────────────────────────────────────────

function recentTexts(history: AtlasIntentInput['history'], role: 'user' | 'model', count: number): string[] {
    const texts: string[] = [];
    for (let i = (history?.length ?? 0) - 1; i >= 0 && texts.length < count; i--) {
        const turn = history![i];
        if ((turn?.role ?? 'user') !== role) continue;
        const text = (turn?.parts ?? []).map((p) => (typeof p?.text === 'string' ? p.text : '')).join(' ').trim();
        if (text) texts.push(text.slice(0, 2000));
    }
    return texts;
}

const FOOD_FOLLOWUP_RE = /\b(meals?|basket|cook\w*|groceries|grocery|food shop|recipes?|restaurants?|cafes?|venues?|places to eat|spots?|lunch|dinner|breakfast)\b/;

/**
 * "Set / make / change my grocery budget": a budget to SET, not a meal plan.
 * The budget-meals detector reads "grocery" + "budget" as "what can I cook on
 * £25", which sent "make me a grocery budget of £25 a week" (and every "yes"
 * after it) to the meal planner instead of a category budget.
 */
const BUDGET_SETTING_RE = /\b(?:set|make|create|start|change|update|raise|lower|cap|put|give)\b(?:\s+\w+){0,4}?\s+(?:a\s+|an\s+|my\s+|the\s+)?(?:weekly\s+|monthly\s+)?(?:grocery|groceries|food|shopping|transport|eating out|takeaway)?\s*budget\b|\bbudget\s+(?:of|to|at)\s+(?:[£$€₦]|\d)/;

export function isBudgetSettingRequest(message: string): boolean {
    return typeof message === 'string' && BUDGET_SETTING_RE.test(normalise(message));
}

/**
 * A reply that only says yes to what came before: "yes", "yes go on", "ok do
 * it", "sure, please", "abeg do am". It carries no topic of its own, so the
 * topic is whatever the assistant just offered.
 */
const CONFIRM_WORDS = new Set([
    'yes', 'yeah', 'yea', 'yep', 'yup', 'ya', 'yh', 'y', 'sure', 'ok', 'okay', 'k', 'kk', 'alright', 'aight', 'fine',
    'go', 'on', 'ahead', 'do', 'it', 'that', 'this', 'please', 'pls', 'plz', 'abeg', 'oya', 'am', 'na', 'sounds', 'good',
    'great', 'perfect', 'cool', 'lets', 'let', 'us', 'set', 'thanks', 'thank', 'you', 'then', 'correct', 'right', 'exactly',
    'mate', 'bro', 'sis', 'for', 'works', 'deal', 'agreed', 'absolutely', 'definitely', 'why', 'not',
]);
const CONFIRM_START = new Set(['yes', 'yeah', 'yea', 'yep', 'yup', 'ya', 'yh', 'y', 'sure', 'ok', 'okay', 'k', 'kk', 'alright', 'aight', 'go', 'do', 'please', 'pls', 'plz', 'abeg', 'oya', 'sounds', 'great', 'perfect', 'cool', 'lets', 'let', 'set', 'correct', 'exactly', 'deal', 'agreed', 'absolutely', 'definitely', 'fine', 'why']);

export function isConfirmation(message: string): boolean {
    const words = normalise(message).replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
    if (words.length === 0 || words.length > 6 || /\d/.test(message)) return false;
    return CONFIRM_START.has(words[0]) && words.every((w) => CONFIRM_WORDS.has(w));
}

/** The assistant's last turn offered to do something ("Want me to set groceries to that?"). */
const ACTION_OFFER_RE = /\b(?:want me to|shall i|should i|do you want me to|would you like me to|like me to|happy for me to|i can|i could|ready to|want to)\b[^?]{0,80}\b(?:set|create|start|log|add|put|move|delete|remove|change|edit|update|make|cap|lower|raise|record|correct|fix)\b[^?]*\?/;

/**
 * "How do I make it last", "how can I save", "how should I budget": a money
 * question, not an app how-to, even though it opens like one.
 */
const MONEY_HOWTO_RE = /\bhow (?:do|can|should|will|would|go|fit)?\s*(?:i|we)\s+(?:go\s+)?(?:take\s+)?(?:\w+\s+){0,2}?(?:save|saving|budget\w*|make (?:it|this|that|my money|the money|them|[\w£$€₦.,]+) last|last (?:till|until|to|through)|stretch|afford|spend less|cut (?:back|down)|pay (?:off|back)|clear (?:my )?debt|survive|manage (?:my )?money|cope)\b/;

export function classifyAtlasIntent(input: AtlasIntentInput): AtlasIntent {
    const message = typeof input.message === 'string' ? input.message : '';
    const text = normalise(message);
    const lastUser = recentTexts(input.history, 'user', 2);
    const lastModel = recentTexts(input.history, 'model', 1);
    // A short follow-up ("yes", "use twenty", "and cheaper?") keeps the thread's topic.
    const followUp = text.split(/\s+/).filter(Boolean).length <= 6;
    const threadUser = lastUser.map(normalise);
    const threadModel = lastModel.map(normalise);
    // "yes go on" after "Want me to set groceries to £108?" is a yes to THAT
    // offer: it inherits the action, never the food words around it.
    const confirmsOffer = isConfirmation(message) && threadModel.some((t) => ACTION_OFFER_RE.test(t));
    // Earlier user turns that asked to SET a budget do not make the thread about meals.
    const mealThreadUser = threadUser.filter((t) => !BUDGET_SETTING_RE.test(t));

    const chip = typeof input.chipId === 'string' ? CHIP_INTENTS[input.chipId.trim().toLowerCase()] ?? null : null;

    const roast = input.roastMode === true || chip === 'roast';
    const nearby = isNearbyFoodRequest(message) || (followUp && !confirmsOffer && threadUser.some((t) => isNearbyFoodRequest(t)));
    const budgetSetting = BUDGET_SETTING_RE.test(text);
    const food = chip === 'food' || nearby
        || (!confirmsOffer && !budgetSetting && (
            isBudgetMealsRequest(message)
            || mealThreadUser.some((t) => isBudgetMealsRequest(t) || isNearbyFoodRequest(t))
            || (followUp && threadModel.some((t) => FOOD_FOLLOWUP_RE.test(t)) && mealThreadUser.some((t) => FOOD_FOLLOWUP_RE.test(t)))
        ));
    const complaint = chip === 'complaint' || COMPLAINT_RE.test(text) || (followUp && !confirmsOffer && threadUser.some((t) => COMPLAINT_RE.test(t)));
    const shopping = chip === 'shopping' || input.shoppingListAttached === true || SHOPPING_RE.test(text)
        || threadUser.some((t) => SHOPPING_RE.test(t)) || threadModel.some((t) => /\bshopping list\b/.test(t));
    const fx = hasCurrencyIntent(message);
    const afford = chip === 'afford' || AFFORD_RE.test(text);
    const doIt = DO_IT_RE.test(text) || confirmsOffer;
    const log = LOG_RE.test(text) || /^\s*(?:[£$€₦]|n(?=\d))\s?\d/.test(text) || /\b\d+(?:[.,]\d+)?\s?k\b/.test(text);
    const greeting = GREETING_RE.test(text) || NAMED_GREETING_RE.test(text);
    const moneyHowTo = MONEY_HOWTO_RE.test(text);
    const appHelpCue = chip === 'app_help' || (APP_HELP_RE.test(text) && !moneyHowTo)
        || (followUp && !confirmsOffer && threadUser.some((t) => APP_HELP_RE.test(t) && !MONEY_HOWTO_RE.test(t)) && !afford && !log);

    const primary: AtlasIntentName = roast ? 'roast'
        : complaint ? 'complaint'
        : shopping ? 'shopping'
        : food ? 'food'
        : appHelpCue ? 'app_help'
        : fx ? 'fx'
        : afford ? 'afford'
        : doIt ? 'do_it'
        : moneyHowTo ? 'money'
        : log ? 'log'
        : greeting ? 'greeting'
        : MONEY_RE.test(text) ? 'money'
        : 'other';

    return {
        primary,
        // App knowledge rides on anything that is not clearly a money, food,
        // shopping, complaint or roast turn: greetings often become "how does
        // this work", and an unrecognised question is cheaper answered right.
        appHelp: appHelpCue || primary === 'greeting' || primary === 'other',
        appHelpAsked: appHelpCue,
        complaint,
        shopping,
        food,
        nearby,
        roast,
        fx,
        // "spent 20 on a python course" is a spend to log, not a code question.
        codeHelp: isCodeHelpRequest(message) && !(log && /\d/.test(text)),
    };
}
