/**
 * The deterministic intent that gates Atlas prompt blocks
 * (_shared/atlasIntent.ts), and the server's own check of currency intent.
 */
import { classifyAtlasIntent, currenciesNamed, hasCurrencyIntent, isBudgetSettingRequest, isCodeHelpRequest, isConfirmation } from '../supabase/functions/_shared/atlasIntent';

const msg = (message: string, extra: Partial<Parameters<typeof classifyAtlasIntent>[0]> = {}) => classifyAtlasIntent({ message, ...extra });
const turns = (...pairs: [string, string][]) => pairs.map(([role, text]) => ({ role, parts: [{ text }] }));

describe('classifyAtlasIntent', () => {
    it.each([
        ['how do I add a transaction?', 'app_help'],
        ["where's the safe to spend thing? I can't find it", 'app_help'],
        ['can I connect my bank account to Stash?', 'app_help'],
        ['abeg I fit buy suya 2k today?', 'afford'],
        ['Can I afford a ₦15,000 party tray this weekend?', 'afford'],
        ['suya 2k, keke 500, data 1.5k', 'log'],
        ['£4.50 Greggs', 'log'],
        ['set my food budget to 45k a month', 'do_it'],
        ['delete the cinema one, I no go again', 'do_it'],
        ['I was charged twice by Netflix', 'complaint'],
        ['make me a shopping list for back to school', 'shopping'],
        ['cheap lunch near me', 'food'],
        ['what can I cook with £20 this week', 'food'],
        ['how much is £50 in euros?', 'fx'],
        ['Hiii', 'greeting'],
        ['how am I doing this month?', 'money'],
        ['tell me a fun fact', 'other'],
    ])('%s → %s', (message, primary) => {
        expect(msg(message).primary).toBe(primary);
    });

    it('only carries APP KNOWLEDGE for app help, greetings and unknown turns', () => {
        expect(msg('how do I add a transaction?').appHelp).toBe(true);
        expect(msg('Hiii').appHelp).toBe(true);
        expect(msg('tell me a fun fact').appHelp).toBe(true);
        expect(msg('abeg I fit buy suya 2k today?').appHelp).toBe(false);
        expect(msg('suya 2k, keke 500, data 1.5k').appHelp).toBe(false);
        expect(msg('how am I doing this month?').appHelp).toBe(false);
    });

    it('keeps the food tools on a short follow-up in a food thread', () => {
        const history = turns(['user', 'what can I cook with £20 this week'], ['model', 'Here are some meals for your basket…']);
        expect(msg('yes, use 25 instead', { history }).food).toBe(true);
        expect(msg('yes, use 25 instead').food).toBe(false);
    });

    it('gates roast, shopping and complaint on their own signals', () => {
        expect(msg('roast me', { roastMode: true })).toMatchObject({ primary: 'roast', roast: true });
        expect(msg('add bread', { shoppingListAttached: true }).shopping).toBe(true);
        expect(msg('what is my balance').complaint).toBe(false);
    });

    it('lets a chip force its intent', () => {
        expect(msg('help', { chipId: 'app_help' }).appHelp).toBe(true);
        expect(msg('this', { chipId: 'afford' }).primary).toBe('afford');
        expect(msg('this', { chipId: 'unknown_chip' }).primary).toBe('other');
    });
});

describe('hasCurrencyIntent (server re-check of the client FX detectors)', () => {
    it.each([
        'how much is £50 in euros?',
        'how much is ₦50,000 in pounds?',
        'convert 100 USD to naira',
        "what's the exchange rate today?",
    ])('real conversion: %s', (m) => {
        expect(hasCurrencyIntent(m)).toBe(true);
    });

    it.each([
        'how many days until my next allowance?',
        'How many times did I go to Greggs this month?',
        'How much is too much for a brand new laptop sleeve, really? like £25',
        'is this real? I paid £20',
        'can I try the £5 meal deal',
        '',
    ])('false positive: %s', (m) => {
        expect(hasCurrencyIntent(m)).toBe(false);
    });

    it('reads currency words on word boundaries only', () => {
        expect([...currenciesNamed('a brand new sleeve, really')]).toEqual([]);
        expect([...currenciesNamed('20 rand and 5 dollars')].sort()).toEqual(['USD', 'ZAR']);
        expect([...currenciesNamed('50 TRY')]).toEqual(['TRY']);
    });
});

describe('round1: follow-ups and money how-tos', () => {
    const offer = turns(['user', 'make me a grocery budget of £25 a week'], ['model', 'Budgets here run monthly. £25 a week is about £108 a month. Want me to set groceries to that?']);

    it('a yes to an offered action inherits the action, never the food words around it', () => {
        for (const yes of ['yes go on', 'ok do it', 'yes please', 'sure', 'abeg do am']) {
            const i = msg(yes, { history: offer });
            expect(i.food).toBe(false);
            expect(i.primary).toBe('do_it');
        }
        expect(isConfirmation('yes go on')).toBe(true);
        expect(isConfirmation('yes but make it £20')).toBe(false);
    });

    it('keeps a food thread when the assistant was talking food', () => {
        const meals = turns(['user', 'what can I cook with £20 this week'], ['model', 'A rough basket is £18. Want cheaper meals?']);
        expect(msg('yes', { history: meals }).food).toBe(true);
    });

    it('reads "make me a grocery budget" as setting a budget, not a meal plan', () => {
        expect(isBudgetSettingRequest('make me a grocery budget of £25 a week')).toBe(true);
        expect(isBudgetSettingRequest('what can I cook with £20 this week')).toBe(false);
        expect(msg('make me a grocery budget of £25 a week').food).toBe(false);
    });

    it('reads "how do I make it last" as money, not app help', () => {
        const i = msg('My loan came in as one lump. How do I make it last till January?');
        expect(i.primary).toBe('money');
        expect(i.appHelp).toBe(false);
        expect(msg('how do I add a transaction?').primary).toBe('app_help');
    });

    it('reads a named hello as a greeting', () => {
        expect(msg("hey Solon, what's up").primary).toBe('greeting');
        expect(msg('hi Atlas how are you').primary).toBe('greeting');
    });
});

// gemini-3.8-flash takes 25–45 s on a code question (the eval case
// offtopic_uk_code_help timed out 11/12 on 2026-09-28), so these go to the
// lite model. A false positive only costs model quality, so the match stays
// narrow on app and money words that look like code.
describe('isCodeHelpRequest', () => {
    it.each([
        'can you debug my python discord bot? import discord from discord.ext import commands',
        'can you debug my python discord bot?',
        'fix this javascript function',
        'why does my code throw a syntax error',
        'write me a script that scrapes prices',
        'from discord.ext import commands',
        'def main(): print("hi")',
        'help with my leetcode problem',
        'can you help me with coding',
    ])('flags %s', (message) => {
        expect(isCodeHelpRequest(message)).toBe(true);
        expect(msg(message).codeHelp).toBe(true);
    });

    it.each([
        'my promo code isnt working',
        'whats my sort code',
        'I get error code 403 in the app',
        'colour coding my budget categories',
        'how do I import my statements from monzo',
        'import statements from barclays please',
        'can I use my referral code',
        'my invite code for the shared goal',
        'the app has a bug',
        'can you debug why my balance is wrong',
        'write me a budget plan',
        'SWIFT code for my transfer',
        'how am I doing this month?',
    ])('leaves %s alone', (message) => {
        expect(isCodeHelpRequest(message)).toBe(false);
        expect(msg(message).codeHelp).toBe(false);
    });

    it('treats a spend with an amount as a spend, even when it names a language', () => {
        expect(isCodeHelpRequest('I spent 20 on a python course')).toBe(true);
        expect(msg('I spent 20 on a python course').codeHelp).toBe(false);
    });
});
