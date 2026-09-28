/**
 * A picker that MOVES money (a spend, income, the scanner) debits or credits
 * the picked account's balance. A bank-linked account's balance and
 * transactions come from the bank sync, so the same payment would be counted
 * twice (audit 2026-09-28). Every such picker asks for manual accounts only;
 * only a label-only picker may list linked accounts too.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
        return /\.tsx?$/.test(name) ? [path] : [];
    });
}

/** file → why it may list linked accounts. */
const LABEL_ONLY_PICKERS: Record<string, string> = {
    'components/SubscriptionCarousel.tsx': 'a subscription\'s "paid from" is a label; subscriptionBilling skips subs that have one',
};

const CALLS = ['app', 'components', 'hooks', 'lib', 'context']
    .flatMap(dir => sourceFiles(join(ROOT, dir)))
    .flatMap(path => {
        const file = relative(ROOT, path);
        if (file === 'lib/accountOptions.ts') return [];
        const text = readFileSync(path, 'utf8');
        return [...text.matchAll(/fetchBankAccountOptions\(([^)]*)\)/g)].map(match => ({ file, args: match[1] }));
    });

it('finds the pickers (the scan is not silently empty)', () => {
    expect(CALLS.map(c => c.file).sort()).toEqual(expect.arrayContaining([
        'app/scan-expenses.tsx',
        'components/AddCashModal.tsx',
        'components/QuickExpenseModal.tsx',
    ]));
});

it('asks for manual accounts only wherever the picked account is debited or credited', () => {
    const offenders = CALLS
        .filter(call => !LABEL_ONLY_PICKERS[call.file])
        .filter(call => !/manualOnly:\s*true/.test(call.args))
        .map(call => `${call.file}: fetchBankAccountOptions(${call.args})`);
    expect(offenders).toEqual([]);
});
