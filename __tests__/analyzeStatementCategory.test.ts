/**
 * analyze-bank-statement's CSV path files each row with its own UK-only
 * categorizeMerchant. Anything those rules missed (every Nigerian merchant)
 * used to land in 'Other'; now the app's shared keyword rules
 * (_shared/merchantCategoryRules.ts) get a say first.
 *
 * index.ts is a Deno entry (remote imports), so Jest cannot import it. This
 * test lifts the REAL function out of the source with the TypeScript parser and
 * runs it against the real shared rules, so it breaks if either drifts.
 */
import fs from 'fs';
import path from 'path';
import { inferMerchantCategory } from '../supabase/functions/_shared/merchantCategoryRules';

const ts = require('typescript') as typeof import('typescript');

const SOURCE_FILE = path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'index.ts');

type Categorize = (merchant: string, amount: number) => string;

function loadCategorizeMerchant(shared: (text: string) => string | null): Categorize {
    const source = fs.readFileSync(SOURCE_FILE, 'utf8');
    const root = ts.createSourceFile(SOURCE_FILE, source, ts.ScriptTarget.Latest, true);
    const fn = root.statements.find(
        (s): s is import('typescript').FunctionDeclaration =>
            ts.isFunctionDeclaration(s) && s.name?.text === 'categorizeMerchant',
    );
    if (!fn) throw new Error('categorizeMerchant not found in analyze-bank-statement/index.ts');
    const js = ts.transpileModule(fn.getText(root), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
    return new Function('inferMerchantCategory', `${js}\nreturn categorizeMerchant;`)(shared);
}

const categorizeMerchant = loadCategorizeMerchant(inferMerchantCategory);
// The same function with the shared rules switched off: the old UK-only answer.
const ukOnly = loadCategorizeMerchant(() => null);

describe('analyze-bank-statement categorizeMerchant', () => {
    it('imports the shared rules from _shared', () => {
        const source = fs.readFileSync(SOURCE_FILE, 'utf8');
        expect(source).toMatch(/import \{ inferMerchantCategory \} from '\.\.\/_shared\/merchantCategoryRules\.ts';/);
    });

    it.each([
        ['POS SHOPRITE LEKKI', 'Food'],
        ['CHICKEN REPUBLIC IKEJA', 'Food'],
        ['MTN AIRTIME RECHARGE', 'Bills'],
        ['IKEDC PREPAID', 'Bills'],
        ['KEKE NAPEP', 'Transport'],
        ['JUMIA NG', 'Shopping'],
        ['DANFO FARE', 'Transport'],
        ['SUYA SPOT', 'Food'],
    ])('files %s under %s instead of Other', (merchant, category) => {
        expect(ukOnly(merchant, -2500)).toBe('Other');
        expect(categorizeMerchant(merchant, -2500)).toBe(category);
    });

    it('keeps its own UK answers first', () => {
        expect(categorizeMerchant('TESCO STORES 3021', -12.5)).toBe('Food');
        expect(categorizeMerchant('TFL TRAVEL CHARGE', -2.8)).toBe('Transport');
        expect(categorizeMerchant('ACME LTD SALARY', 2100)).toBe('Income');
        expect(categorizeMerchant('VANGUARD ISA', -100)).toBe('Savings');
        // "trainline" has no word boundary after "train", and "ticket" would
        // otherwise file the season ticket under Entertainment.
        expect(categorizeMerchant('TRAINLINE SEASON TICKET', -186.2)).toBe('Transport');
        // A supplier, not a petrol station - but the fuel rule must still work.
        expect(categorizeMerchant('SHELL ENERGY', -54)).toBe('Bills');
        expect(categorizeMerchant('SHELL PETROL STATION', -62.4)).toBe('Transport');
    });

    it('still falls back to Other when nothing knows the merchant', () => {
        expect(inferMerchantCategory('ZXQV HOLDINGS')).toBeNull();
        expect(categorizeMerchant('ZXQV HOLDINGS', -40)).toBe('Other');
    });
});
