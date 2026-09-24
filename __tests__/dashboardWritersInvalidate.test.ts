/**
 * __tests__/dashboardWritersInvalidate.test.ts
 *
 * The home dashboard (hooks/useDashboardData.ts) only redraws safe-to-spend and
 * the wallet balance when something tells it to. Its realtime channel is not
 * guaranteed on device (a backgrounded socket, a failed join), and its focus
 * refetch only runs when the data is over 90 seconds old, so a write that
 * relies on either leaves the ring where it was. On 2026-09-24 that was the
 * Log expense sheet: log £4.50 and the ring did not move.
 *
 * So every file that writes a transaction or moves a balance must call
 * emitDashboardInvalidate() after it succeeds, or be listed below with the
 * reason the dashboard is already told some other way.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..');
const DIRS = ['app', 'components', 'context', 'hooks', 'lib'];

/** A write to transactions, allowing the chain to wrap across lines. */
const TRANSACTION_WRITE = /from\(\s*['"]transactions['"]\s*\)\s*\.\s*(insert|update|delete|upsert)\s*\(/;
/** RPCs that move a wallet, account, pot or goal balance. */
const BALANCE_RPC = /rpc\(\s*['"](adjust_wallet_balance|apply_transaction_to_account|add_income_to_account|transfer_to_pot|withdraw_from_pot|pay_debt_from_source|add_personal_goal_savings|add_shared_goal_contribution|withdraw_personal_goal|withdraw_shared_goal_contribution|set_manual_wallet_balance_with_adjustment|reverse_split_payments|log_manual_transaction|log_siri_expense|atlas_apply_plan_action|bill_subscription)['"]/;
/** Edge functions that write transactions or move a wallet on the server. */
const MONEY_EDGE_FUNCTION = /invoke(?:<[^>]*>)?\(\s*['"](splitbill-mark-paid)['"]/;

/** Writers the dashboard hears about another way, and how. */
const COVERED: Record<string, string> = {
    'components/TransactionBottomSheet.tsx': 'the dashboard renders it with onTransactionAdded, which calls refetch()',
    'lib/debtPayments.ts': 'callers refetch through onUpdate or notifyDebtsChanged, which the dashboard subscribes to',
    'lib/plan/planPersist.ts': 'runs in onboarding, before the dashboard mounts and does its initial fetch',
    'lib/solonTrigger.ts': 'only writes the solon_* flag columns, which safe-to-spend never reads',
    'components/SolonFlagsCard.tsx': 'only writes solon_status, which safe-to-spend never reads',
    'lib/reviewQueue.ts': 'only sets is_verified (and a blank category to Other), neither of which changes counted spend',
    'components/SwipeQueue.tsx': 'writes only is_verified directly; its amount edits go through lib/transactionEdit, which emits',
    'context/CurrencyContext.tsx': 'a conversion bumps conversionVersion, which the dashboard turns into refetch()',
    'lib/subscriptionBilling.ts': 'bill_subscription runs only from the dashboard focus effect, which refetches when anything billed',
};

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === '__tests__' || name === 'node_modules' ? [] : sourceFiles(path);
        return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
}

const writers = DIRS.flatMap(dir => sourceFiles(join(ROOT, dir)))
    .map(path => ({ file: relative(ROOT, path), src: readFileSync(path, 'utf8') }))
    .filter(({ src }) => TRANSACTION_WRITE.test(src) || BALANCE_RPC.test(src) || MONEY_EDGE_FUNCTION.test(src));

describe('money writers and the home dashboard', () => {
    it('finds the writers it is meant to guard', () => {
        const files = writers.map(w => w.file);
        expect(files).toEqual(expect.arrayContaining(['components/QuickExpenseModal.tsx', 'lib/wallet.ts', 'hooks/useGoalWithdrawals.ts']));
    });

    it('tell the dashboard to refetch after a successful write', () => {
        const silent = writers
            .filter(({ file, src }) => !src.includes('emitDashboardInvalidate(') && !(file in COVERED))
            .map(({ file }) => file);
        expect(silent).toEqual([]);
    });

    it('lists only files that still write', () => {
        const writerFiles = new Set(writers.map(w => w.file));
        expect(Object.keys(COVERED).filter(file => !writerFiles.has(file))).toEqual([]);
    });
});
