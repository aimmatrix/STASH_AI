/**
 * __tests__/accessAllowanceEntryPoints.test.ts
 *
 * Where a person types a plain expense, the free weekly allowance (DECISIONS D26) must work, and nowhere else may it
 * leak. Every launcher of the expense form (Home, Activity's add, the Siri / quick-expense route, the plan check-in,
 * the balance check-in's "Log one spend instead", the Atlas whisper, the pet) opens the ONE form, Quick Expense, so
 * that one Save asks requireAccess('manualExpense') and does the allowance accounting (tagging the queued copy,
 * noteAllowanceUsed, the refusal hint). This guard keeps that true:
 *
 *   1. the 'manualExpense' door is asked in exactly one place, and the expense form has exactly one home;
 *   2. every file that writes a transaction row by hand, queues one, or calls an expense-logging RPC is listed below with
 *      the reason it needs no allowance handling of its own. A new writer fails this test until someone decides, here,
 *      whether it is a typed plain expense (use the door and the accounting) or one of the Pro / non-expense kinds.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..');
const DIRS = ['app', 'components', 'context', 'hooks', 'lib'];

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) {
            if (name === '__tests__' || name === 'node_modules') continue;
            walk(full, out);
        } else if (/\.(ts|tsx)$/.test(name) && !/\.generated\.|\.d\.ts$/.test(name)) {
            out.push(full);
        }
    }
    return out;
}

/** Code only: a comment that names the door or the tag is not a use of it. */
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const SOURCES = DIRS.flatMap(d => walk(join(ROOT, d))).map(f => ({
    file: relative(ROOT, f).split('\\').join('/'),
    text: withoutComments(readFileSync(f, 'utf8')),
}));
const filesWith = (pattern: RegExp) => SOURCES.filter(s => pattern.test(s.text)).map(s => s.file).sort();

/** A hand-written insert into transactions, an expense-logging RPC, or a row put on the offline queue. */
const WRITES_A_TRANSACTION = [
    /\.from\('transactions'\)\s*\.insert\(/,
    /\.rpc\(\s*'(?:log_manual_transaction|log_siri_expense)'/,
    /import\s*\{[^}]*\benqueue\b[^}]*\}\s*from\s*'[^']*offlineQueue'/,
];

/** Files that write a transaction, and why none of them needs the allowance accounting of its own. */
const WRITERS: Record<string, string> = {
    'components/QuickExpenseModal.tsx': 'THE typed expense: asks the manualExpense door and does the allowance accounting (tag, noteAllowanceUsed, the refusal hint, Undo / rollback re-read)',
    'lib/offlineQueue.ts': 'the queue itself: sends the tagged rows the form queued, counts them (countQueuedAllowanceUses) and reports the ones the server took',
    'components/AddCashModal.tsx': 'Add money: income, stays Pro (asks coreWrite)',
    'components/BankImportScreen.tsx': 'statement import (source statement_import): stays Pro',
    'lib/scanTransactions.ts': 'screenshot scans (source statement_scan): stay Pro (premium door)',
    'lib/siriActions.ts': 'voice / Siri (log_siri_expense): stays Pro by the product rule; the server cannot tell a spoken row from a typed one, so one that passes is counted in the ledger like any manual expense',
    'components/chat/ActionProposalCard.tsx': 'Atlas proposals (log_manual_transaction), also the affordability card\'s "Log" button which calls it: AI, inside the Pro chat; reachable only from history once the free ones are used',
    'app/assistant/[id].tsx': 'Atlas "Add as planned expense": AI, same as the proposal card',
    'app/(tabs)/goals/[id].tsx': 'shared-goal contribution mirror row: written only after the contribution (a core table) was accepted, which an expired member is refused first',
    'hooks/useGoals.tsx': 'goal saving mirror row: written only after the goal contribution (a core table) was accepted',
    'hooks/useGoalWithdrawals.ts': 'goal withdraw / save mirror rows: gated by accessRefusalSource(coreWrite) before anything is written',
    'lib/debtPayments.ts': 'debt payment audit row: DebtPaymentSheet asks coreWrite before it opens, and the debt update is gated first',
    'lib/wallet.ts': 'pot transfer audit rows (type transfer): gated by accessRefusalSource(coreWrite)',
    'lib/paydayTrigger.ts': 'payday income rows: not an expense',
    'lib/plan/planPersist.ts': 'onboarding plan save: runs before any grant exists',
};

describe('the free weekly allowance reaches every place a person types an expense', () => {
    it('the manualExpense door is asked in exactly one place: the expense form\'s Save', () => {
        expect(filesWith(/requireAccess\(\s*'manualExpense'/)).toEqual(['components/QuickExpenseModal.tsx']);
    });

    it('the expense form has exactly one home, so every launcher reaches that Save', () => {
        expect(filesWith(/from\s+'(?:\.\/|\.\.\/components\/)ExpenseEntry'/)).toEqual(['components/QuickExpenseModal.tsx']);
        // And the launchers go through its event, not a second copy of the form.
        const launchers = filesWith(/requestQuickExpenseOpen\(/);
        expect(launchers).toEqual(expect.arrayContaining([
            'app/(tabs)/index.tsx', 'app/(tabs)/audit.tsx', 'app/quick-expense.tsx', 'components/BalanceCheckInModal.tsx', 'components/AIWhisper.tsx',
        ]));
    });

    it('every file that writes a transaction or queues one is accounted for', () => {
        const found = SOURCES
            .filter(s => WRITES_A_TRANSACTION.some(p => p.test(s.text)))
            .map(s => s.file)
            .sort();
        expect(found).toEqual(Object.keys(WRITERS).sort());
    });

    it('only the typed expense and the queue talk about the allowance tag', () => {
        expect(filesWith(/\ballowance_save\b/)).toEqual(['components/QuickExpenseModal.tsx', 'lib/offlineQueue.ts']);
    });

    it('the typed expense does its accounting on every way a free expense can end', () => {
        const form = SOURCES.find(s => s.file === 'components/QuickExpenseModal.tsx')!.text;
        // Queued offline, as the write-ahead copy, and by the network-failure fallback: all three are tagged.
        expect(form.match(/allowance_save: true/g)).toHaveLength(3);
        // Confirmed by the server: counted once; refused for the week: passed on with the hint; taken back: read again.
        expect(form.match(/access\.noteAllowanceUsed\(\)/g)).toHaveLength(1);
        expect(form).toMatch(/handleServerRefusal\('quick_expense_refused', \{ allowanceUsed: true \}\)/);
        expect(form).toMatch(/access\.refreshAfterChange\(\)/);
    });
});
