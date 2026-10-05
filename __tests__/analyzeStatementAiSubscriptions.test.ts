/** Exercise the actual Gemini acceptance callback without evaluating Deno imports. */
import fs from 'fs';
import path from 'path';
import * as subscriptionDetection from '../supabase/functions/_shared/subscriptionDetection';
import { inferMerchantCategory } from '../supabase/functions/_shared/merchantCategoryRules';

const ts = require('typescript') as typeof import('typescript');
const sourceFile = path.join(__dirname, '..', 'supabase/functions/analyze-bank-statement/index.ts');
const source = fs.readFileSync(sourceFile, 'utf8');
const root = ts.createSourceFile(sourceFile, source, ts.ScriptTarget.Latest, true);
const categorize = root.statements.find(
    (node): node is import('typescript').FunctionDeclaration =>
        ts.isFunctionDeclaration(node) && node.name?.text === 'categorizeMerchant',
);
let callback: import('typescript').ArrowFunction | undefined;
function visit(node: import('typescript').Node) {
    if (ts.isBinaryExpression(node)
        && node.left.getText(root) === 'analysis.subscriptions'
        && ts.isCallExpression(node.right)
        && node.right.expression.getText(root) === 'analysis.subscriptions.filter') {
        const candidate = node.right.arguments[0];
        if (ts.isArrowFunction(candidate)) callback = candidate;
    }
    ts.forEachChild(node, visit);
}
visit(root);
if (!categorize || !callback) throw new Error('Gemini subscription filter or categoriser not found');
const js = ts.transpileModule(
    `${categorize.getText(root)}\nconst accept = ${callback.getText(root)};`,
    { compilerOptions: { target: ts.ScriptTarget.ES2020 } },
).outputText;

type Row = subscriptionDetection.ChargeRow & { category?: string };
type Claim = { name: string; amount: number; category?: string };
function filterResponse(subscriptions: Claim[], matched: Record<string, Row[]> = {}) {
    const accept = new Function(
        'shouldKeepAiSubscription', 'inferMerchantCategory', 'parsedTransactions', 'findMerchantRows',
        `${js}\nreturn accept;`,
    )(
        subscriptionDetection.shouldKeepAiSubscription,
        inferMerchantCategory,
        Object.values(matched).flat(),
        (name: string) => matched[name] ?? null,
    ) as (sub: Claim) => boolean;
    return subscriptions.filter(accept).map((sub) => sub.name);
}
const response: Claim[] = [
    { name: 'Rent - landlord', amount: 750 },
    { name: 'TfL travel charge', amount: 38.4 },
    { name: 'Tesco stores', amount: 42.18 },
    { name: 'Netflix', amount: 10.99 },
    { name: 'O2', amount: 35.8 },
];
const monthly = (amounts: number[], category?: string): Row[] => amounts.map((amount, index) => ({
    date: new Date(`2026-${index === 0 ? '08' : '09'}-02T12:00:00Z`), amount: -amount, category,
}));

describe('Gemini subscription acceptance for PDF and screenshot analysis', () => {
    it('infers missing categories on a PDF-only response and keeps Netflix and O2', () => {
        expect(filterResponse(response)).toEqual(['Netflix', 'O2']);
    });

    it.each([true, false])('drops recurring spending with matched row categories present: %s', (categorized) => {
        const category = (value: string) => categorized ? value : undefined;
        expect(filterResponse(response, {
            'Rent - landlord': monthly([750, 750], category('Housing')),
            'TfL travel charge': monthly([38.4, 38.4], category('Transport')),
            'Tesco stores': monthly([42.18, 42.18], category('Food')),
            Netflix: monthly([10.99, 10.99], category('Subscriptions')),
            // Variable usage bill must survive even when it exceeds fixed-price tolerances.
            O2: monthly([32.5, 49.8], category('Bills')),
        })).toEqual(['Netflix', 'O2']);
    });

    it.each(['Housing', 'Food', 'Transport', 'Shopping', 'Savings'])('honours an explicit model category %s', (category) => {
        expect(filterResponse([{ name: 'ACME', amount: 50, category }])).toEqual([]);
    });

    it('uses the matched statement category before the model category', () => {
        expect(filterResponse([{ name: 'ACME', amount: 750, category: 'Subscriptions' }], {
            ACME: monthly([750, 750], 'Housing'),
        })).toEqual([]);
    });

    it('keeps named products and memberships even in a spending category', () => {
        expect(filterResponse([
            { name: 'Netflix', amount: 10.99, category: 'Shopping' },
            { name: 'O2', amount: 35.8, category: 'Transport' },
            { name: 'Tesco Clubcard Plus', amount: 7.99, category: 'Food' },
            { name: 'Uber One', amount: 5.99, category: 'Transport' },
        ])).toEqual(['Netflix', 'O2', 'Tesco Clubcard Plus', 'Uber One']);
    });
});
