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
 * So every function that writes a transaction, moves a balance (an RPC, a
 * server function, a direct wallet column write) or changes a bank account
 * must call emitDashboardInvalidate() after it succeeds, or be listed below
 * with the reason the dashboard is already told some other way. The check is
 * per function, read from the TypeScript syntax tree, so a comment or an emit
 * in some other function of the same file doesn't count.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';

const ROOT = join(__dirname, '..');
const DIRS = ['app', 'components', 'context', 'hooks', 'lib'];

/** Tables whose writes move money or what safe-to-spend reads. */
const MONEY_TABLES = new Set(['transactions', 'bank_accounts']);
/**
 * Tables whose rows the safe-to-spend figure reads (2026-09-29 audit B8): a
 * goal's target/date/priority sets the goal hold, a subscription's amount and
 * billing date set the bill reserve. Adding, editing or deleting one moves
 * today's number, so the same rule applies as for a transaction. A planned day
 * (spend_plans, 2026-10-01) moves it the same way: it re-spreads the cycle's days.
 */
const FIGURE_TABLES = new Set(['goals', 'subscriptions', 'goal_member_prefs', 'spend_plans']);
/**
 * RPCs that add or remove a goal for this user (joining a shared goal, accepting
 * an invite): they change the goal hold, so the same emit rule applies. So does
 * starting a comeback (2026-10-01): it re-spreads the cycle's days, and it is an RPC
 * (one transaction: close the older comeback, insert the new one), not a table write.
 */
const FIGURE_RPCS = new Set(['join_shared_goal', 'respond_to_goal_invite', 'start_spend_comeback']);
const WRITE_METHODS = new Set(['insert', 'update', 'delete', 'upsert']);
/** RPCs that move a wallet, account, pot or goal balance. */
const BALANCE_RPCS = new Set([
    'adjust_wallet_balance', 'apply_transaction_to_account', 'add_income_to_account', 'transfer_to_pot',
    'withdraw_from_pot', 'pay_debt_from_source', 'add_personal_goal_savings', 'add_shared_goal_contribution',
    'withdraw_personal_goal', 'withdraw_shared_goal_contribution', 'set_manual_wallet_balance_with_adjustment',
    'reverse_split_payments', 'log_manual_transaction', 'log_siri_expense', 'atlas_apply_plan_action', 'bill_subscription',
]);
/** Server functions that write transactions or move a wallet. */
const MONEY_EDGE_FUNCTIONS = new Set(['splitbill-mark-paid']);
/** Direct writes to the wallet columns, e.g. profiles.update({ manual_wallet_balance }). */
const WALLET_COLUMNS = new Set(['manual_wallet_balance', 'wallet_balance']);
/** Pots hold locked money the dashboard shows: deleting one, or setting what it holds. */
const POT_AMOUNT_COLUMNS = new Set(['amount_locked']);

/** Whole files the dashboard hears about another way, and how. */
const COVERED_FILES: Record<string, string> = {
    'lib/debtPayments.ts': 'callers refetch through onUpdate or notifyDebtsChanged, which the dashboard subscribes to',
    'lib/plan/planPersist.ts': 'runs in onboarding, before the dashboard mounts and does its initial fetch',
    'lib/solonTrigger.ts': 'only writes the solon_* flag columns, which safe-to-spend never reads',
    'components/SolonFlagsCard.tsx': 'only writes solon_status, which safe-to-spend never reads',
    'context/CurrencyContext.tsx': 'a conversion bumps conversionVersion, which the dashboard turns into refetch()',
    'lib/subscriptionBilling.ts': 'bill_subscription runs only from the dashboard focus effect, which refetches when anything billed',
    'lib/onboardingSeed.ts': 'first-run sample subscriptions (is_sample) never count toward the bill reserve, and seeding runs before the dashboard mounts',
};

/** Single functions (`file:function`) the dashboard hears about another way. */
const COVERED_FUNCTIONS: Record<string, string> = {
    'lib/splitBill.ts:rejectParticipantProof': 'reject_proof only resets the participant\'s proof status on the server; no transaction or wallet moves',
    'lib/transactionEdit.ts:applyBalanceStep': 'a step of editTransactionAmount (incl. moving wallets), which emits once the whole edit has landed',
    'lib/transactionEdit.ts:editTransactionAmount > rollbackRow': 'puts the row back after a failed balance step, so nothing the dashboard shows has changed',
    'lib/wallet.ts:insertAuditTransactionWithFallback > attempt': 'the audit row of moveMoneyToPot and withdrawFromPot, which emit after it',
    'components/PotBottomSheet.tsx:PotBottomSheet > handleSubmit': 'creates the pot empty; the money moves through moveMoneyToPot, which emits, and the delete only removes that empty pot if the move fails',
    'components/DebtBottomSheet.tsx:DebtBottomSheet > handleSubmit': 'onDebtAdded: the dashboard passes a refetch, the debts screen passes refresh, which calls notifyDebtsChanged (the dashboard subscribes)',
    'components/EditDebtModal.tsx:EditDebtModal > handleSave': 'onSaved reaches DebtsList onUpdate: a dashboard refetch, or the debts screen refresh (notifyDebtsChanged)',
    'components/EditDebtModal.tsx:EditDebtModal > handleDelete > onPress': 'onDeleted reaches DebtsList onUpdate, like handleSave',
    'hooks/useGoals.tsx:useGoalsStore > setTopGoal': 'only flips is_top_goal, which safe-to-spend never reads (priority and target changes go through setGoalPriority / deleteGoal, which emit)',
};

type WriteSite = { file: string; unit: string; what: string; unitNode: ts.Node; figure: boolean };

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === '__tests__' || name === 'node_modules' ? [] : sourceFiles(path);
        return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
}

const stringArg = (call: ts.CallExpression): string | null => {
    const arg = call.arguments[0];
    return arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) ? arg.text : null;
};

const calleeName = (call: ts.CallExpression): string | null => {
    const callee = call.expression;
    if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
    if (ts.isIdentifier(callee)) return callee.text;
    return null;
};

/** The `from('<table>')` a query chain starts from, if any. */
function tableOf(expr: ts.Expression): string | null {
    let node: ts.Node = expr;
    while (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node)) {
        if (ts.isCallExpression(node) && calleeName(node) === 'from') return stringArg(node);
        node = node.expression;
    }
    return null;
}

/** What money this call writes, or null. */
function moneyWrite(call: ts.CallExpression): string | null {
    const name = calleeName(call);
    if (!name) return null;
    if (name === 'rpc') {
        const rpc = stringArg(call);
        return rpc && (BALANCE_RPCS.has(rpc) || FIGURE_RPCS.has(rpc)) ? `rpc ${rpc}` : null;
    }
    if (name === 'invoke') {
        const fn = stringArg(call);
        return fn && MONEY_EDGE_FUNCTIONS.has(fn) ? `server ${fn}` : null;
    }
    if (WRITE_METHODS.has(name) && ts.isPropertyAccessExpression(call.expression)) {
        const table = tableOf(call.expression.expression);
        if (table && (MONEY_TABLES.has(table) || FIGURE_TABLES.has(table))) return `${name} ${table}`;
        const payload = call.arguments[0];
        if (table === 'pots') {
            if (name === 'delete') return 'delete pots';
            const sets = payload && ts.isObjectLiteralExpression(payload)
                && payload.properties.some(p => p.name && ts.isIdentifier(p.name) && POT_AMOUNT_COLUMNS.has(p.name.text));
            if (sets) return `${name} pots amount_locked`;
        }
        if ((name === 'update' || name === 'upsert') && payload && ts.isObjectLiteralExpression(payload)) {
            const walletColumn = payload.properties.find(p => p.name && ts.isIdentifier(p.name) && WALLET_COLUMNS.has(p.name.text));
            if (walletColumn) return `${name} ${(walletColumn.name as ts.Identifier).text}`;
        }
    }
    return null;
}

/** The name a function-like node is known by, or null when it is anonymous. */
function functionName(fn: ts.Node): string | null {
    if ((ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) && fn.name) return fn.name.getText();
    let parent = fn.parent;
    // const x = useCallback(async () => {...}, deps)
    if (parent && ts.isCallExpression(parent)) parent = parent.parent;
    if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) return parent.name.text;
    if (parent && ts.isPropertyAssignment(parent)) return parent.name.getText();
    return null;
}

/** The innermost named function containing a node, qualified by the named functions around it. */
function enclosingUnit(node: ts.Node): { name: string; node: ts.Node } {
    const names: string[] = [];
    let unit: ts.Node | null = null;
    for (let cur: ts.Node | undefined = node.parent; cur; cur = cur.parent) {
        if (ts.isFunctionLike(cur)) {
            const name = functionName(cur);
            if (name) {
                names.unshift(name);
                unit ??= cur;
            }
        }
    }
    return { name: names.join(' > ') || '(module)', node: unit ?? node.getSourceFile() };
}

function emits(node: ts.Node): boolean {
    let found = false;
    const visit = (n: ts.Node) => {
        if (found) return;
        if (ts.isCallExpression(n) && calleeName(n) === 'emitDashboardInvalidate') found = true;
        else ts.forEachChild(n, visit);
    };
    visit(node);
    return found;
}

const files = DIRS.flatMap(dir => sourceFiles(join(ROOT, dir))).map(path => {
    const src = readFileSync(path, 'utf8');
    const file = relative(ROOT, path);
    return { file, src, sf: ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS) };
});

const sites: WriteSite[] = files.flatMap(({ file, sf }) => {
    const found: WriteSite[] = [];
    const visit = (n: ts.Node) => {
        if (ts.isCallExpression(n)) {
            const what = moneyWrite(n);
            if (what) {
                const unit = enclosingUnit(n);
                const table = what.split(' ')[1];
                found.push({ file, unit: unit.name, what, unitNode: unit.node, figure: FIGURE_TABLES.has(table) || FIGURE_RPCS.has(table) });
            }
        }
        ts.forEachChild(n, visit);
    };
    visit(sf);
    return found;
});

// The half-write guard below is about ORPHANED MONEY (a bill deleted but its
// wallet credit not reversed). A goal's date or a subscription's amount can't be
// orphaned that way, so files that write only those are out of its scope — they
// are covered by the emit rule above.
const writers = files.filter(({ file }) => sites.some(s => s.file === file && !s.figure));

describe('money writers and the home dashboard', () => {
    it('finds the writers it is meant to guard', () => {
        const units = sites.map(s => `${s.file}:${s.unit}`);
        expect(units).toEqual(expect.arrayContaining([
            'components/QuickExpenseModal.tsx:QuickExpenseModal > finishOnlineSave',
            'lib/wallet.ts:moveMoneyToPot',
            'hooks/useGoalWithdrawals.ts:useGoalWithdrawals > withdrawFree',
            'lib/splitBill.ts:markParticipantPaid',
            // 2026-09-29 (audit B8): goal and subscription writes move the hold / reserve.
            'lib/goals.ts:setGoalPriority',
            'lib/subscriptionEdit.ts:saveSubscriptionEdit',
            'lib/subscriptionEdit.ts:removeSubscription',
            'hooks/useGoals.tsx:useGoalsStore > deleteGoal',
            'app/(tabs)/goals/new.tsx:NewGoalScreen > handleCreate > insertGoal',
            // Joining a shared goal / accepting an invite adds a goal hold.
            'hooks/useGoalInvites.ts:respondToGoalInvite',
            'components/JoinGoalSheet.tsx:JoinGoalSheet > handleJoin',
            'app/join-goal/[code].tsx:JoinGoalScreen > handleJoin',
            // 2026-10-01: planned days and the comeback re-spread the cycle's days.
            'lib/spendPlanStore.ts:planBigDay',
            'lib/spendPlanStore.ts:startComeback',
            'lib/spendPlanStore.ts:cancelPlan',
            'lib/spendPlanStore.ts:markDone',
        ]));
    });

    it('tell the dashboard to refetch after a successful write, in the same function', () => {
        const silent = [...new Set(sites
            .filter(s => !(s.file in COVERED_FILES) && !(`${s.file}:${s.unit}` in COVERED_FUNCTIONS) && !emits(s.unitNode))
            .map(s => `${s.file}:${s.unit} (${s.what})`))];
        expect(silent).toEqual([]);
    });

    it('lists only files and functions that still write', () => {
        const writerFiles = new Set(sites.map(s => s.file));
        const writerUnits = new Set(sites.map(s => `${s.file}:${s.unit}`));
        expect([
            ...Object.keys(COVERED_FILES).filter(file => !writerFiles.has(file)),
            ...Object.keys(COVERED_FUNCTIONS).filter(unit => !writerUnits.has(unit)),
        ]).toEqual([]);
    });
});

// 2026-09-24: split-bill delete read the viewer with auth.getUser(), a network
// call that resolves to no user on any failure. It then skipped reversing the
// bill's transactions and wallet credit but still deleted the bill, orphaning
// the money with nothing left to retry from. In a file that moves money, a
// getUser() must be followed straight away by an early exit, so a missing
// user stops the whole action instead of half of it.
describe('money writers without a user', () => {
    it('stop before writing anything', () => {
        // After getUser()/getSession(), optionally one line that unpacks the
        // user (`const user = authData.user;`), then an `if (!…)` guard that
        // actually leaves: return or throw, on the line or inside its block.
        const unpack = /^\s*const\s+\w+\s*=\s*[\w.?]+;\s*$/;
        const guard = /^(\s*)if\s*\(\s*!/;
        const exits = (lines: string[], at: number): boolean => {
            const m = guard.exec(lines[at] ?? '');
            if (!m) return false;
            if (/\b(return|throw)\b/.test(lines[at])) return true;
            if (!/\{\s*$/.test(lines[at])) return false;
            for (let k = at + 1; k < lines.length; k += 1) {
                if (new RegExp(`^${m[1]}\\}`).test(lines[k])) return false;
                if (/\b(return|throw)\b/.test(lines[k])) return true;
            }
            return false;
        };
        const halfWrites = writers.flatMap(({ file, src }) => {
            const lines = src.split('\n');
            return lines.flatMap((line, i) => {
                // `.then(...)` reads (a display id) don't gate a write.
                if (!/auth\.(getUser|getSession)\(\)/.test(line) || /auth\.(getUser|getSession)\(\)\.then\(/.test(line)) return [];
                // Skip blank lines and up to a few `const` lines to reach the guard.
                let at = i + 1;
                for (let consts = 0; at < lines.length; at += 1) {
                    if (!lines[at].trim()) continue;
                    if (unpack.test(lines[at]) || (/^\s*const\s/.test(lines[at]) && consts < 3)) { consts += 1; continue; }
                    break;
                }
                return exits(lines, at) ? [] : [`${file}:${i + 1}: ${(lines[at] ?? '').trim()}`];
            });
        });
        expect(halfWrites).toEqual([]);
    });
});
