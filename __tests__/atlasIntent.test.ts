/**
 * The deterministic intent that gates Atlas prompt blocks
 * (_shared/atlasIntent.ts), and the server's own check of currency intent.
 */
import { classifyAtlasIntent, currenciesNamed, hasCurrencyIntent } from '../supabase/functions/_shared/atlasIntent';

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
