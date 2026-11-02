/**
 * cashflow-summary's spend/income predicates must agree with the client's
 * (lib/transactionFilters.ts) row for row. The server used to count balance
 * check-in 'Adjustment' rows, rows kept out of budgets and linked card
 * repayments, so Atlas was handed a cycle spend several times the user's
 * income next to the dashboard's correct figure (2 Nov 2026 audit).
 */
import * as fs from 'fs';
import * as path from 'path';
import { transformSync } from '@babel/core';
import { isCountableIncome, isCountableSpend } from '../lib/transactionFilters';

const SERVER_PATH = path.join(__dirname, '..', 'supabase', 'functions', 'cashflow-summary', 'index.ts');

type Row = {
    amount: number;
    category: string | null;
    merchant?: string | null;
    description?: string | null;
    bank_account_id?: string | null;
    exclude_from_budget?: boolean | null;
};

interface ServerModule {
    isCountableSpend: (tx: Row) => boolean;
    isCountableIncome: (tx: Row) => boolean;
}

function loadServer(): ServerModule {
    const source = fs
        .readFileSync(SERVER_PATH, 'utf8')
        // The edge function's only imports are Deno-runtime auth helpers.
        .replace(/import\s*\{[^}]*\}\s*from\s*'\.\.\/_shared\/auth\.ts';/, 'const AuthError = class {}; const authErrorResponse = () => null; const requireAuthenticatedUser = () => null;');
    const compiled = transformSync(source, {
        filename: 'cashflow-summary.ts',
        presets: [[require.resolve('@babel/preset-typescript'), { onlyRemoveTypeImports: false }]],
        plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
        configFile: false,
        babelrc: false,
    })!.code!;
    return new Function(
        'Deno',
        'exports',
        `${compiled}\nreturn { isCountableSpend, isCountableIncome };`,
    )({ serve: () => undefined, env: { get: () => undefined } }, {}) as ServerModule;
}

const server = loadServer();

const ROWS: [string, Row][] = [
    ['plain spend', { amount: -12.5, category: 'Food', merchant: 'Tesco' }],
    ['plain income', { amount: 1800, category: 'Income', merchant: 'Employer' }],
    ['downward balance check-in', { amount: -111752.06, category: 'Adjustment' }],
    ['upward balance check-in', { amount: 400, category: 'Adjustment' }],
    ['pot move', { amount: -50, category: 'Manual Stash' }],
    ['goal saving', { amount: -25, category: 'Goal' }],
    ['goal withdrawal', { amount: 25, category: 'Goal' }],
    ['kept out of budgets (spend)', { amount: -60, category: 'Shopping', exclude_from_budget: true }],
    ['kept out of budgets (income)', { amount: 60, category: 'Income', exclude_from_budget: true }],
    ['linked card repayment out', { amount: -300, category: 'Bills', description: 'Credit card payment', bank_account_id: 'acc-1' }],
    ['linked card repayment in', { amount: 300, category: 'Income', merchant: 'Card repayment', bank_account_id: 'acc-2' }],
    ['unlinked "card repayment" wording', { amount: -300, category: 'Bills', description: 'Credit card payment', bank_account_id: null }],
    ['zero', { amount: 0, category: 'Food' }],
    ['null category spend', { amount: -9, category: null }],
];

describe('cashflow-summary countable predicates match the client', () => {
    it.each(ROWS)('%s', (_label, row) => {
        expect(server.isCountableSpend(row)).toBe(isCountableSpend(row));
        expect(server.isCountableIncome(row)).toBe(isCountableIncome(row));
    });

    it('never counts a balance check-in as spending or income', () => {
        expect(server.isCountableSpend({ amount: -111752.06, category: 'Adjustment' })).toBe(false);
        expect(server.isCountableIncome({ amount: 400, category: 'Adjustment' })).toBe(false);
    });
});
