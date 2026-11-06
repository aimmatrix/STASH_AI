/**
 * Static guard for the expense save paths (final_design.md §D.3, RULE 4):
 * analytics must never throw into, block or change a save. In the files below,
 * every line that calls `track(` / `emit(` / `Analytics.` is either inside
 * `safeEmit(` on that same line or a one-line `try { … } catch` — so a product
 * `catch` is never the only guard. Lines already in source before schema 2 are
 * allowlisted by their trimmed text. Journey-tracker calls (`journey.end()`,
 * `saveTry.result(…)`) never throw by contract and are not matched.
 *
 * It also pins that no product path awaits analytics, and that the modules on
 * the save path load analytics / PostHog / expo-crypto lazily (a static import
 * would load native modules at import time, in the app and in every suite).
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const GUARDED_FILES = [
    'lib/offlineQueue.ts',
    'components/QuickExpenseModal.tsx',
    'lib/afterExpenseLogged.ts',
    'lib/transactionEdit.ts',
    'lib/balanceCheckInSave.ts',
];

/** Pre-existing analytics lines (trimmed), left exactly as they were. */
const ALLOWLIST = new Set([
    // A state updater's own event (EXP-18): moving it is a behaviour change, out of scope.
    'Analytics.quickExpenseCategorySuggested({ source: suggestion.source });',
    'Analytics.quickExpenseRecentChipTapped({ filled_amount: !amount.trim() && !!lastAmount });',
]);

const ANALYTICS_CALL = /\b(track|emit)\(|\bAnalytics\./;
const ONE_LINE_TRY = /^try \{.*\} catch( \([^)]*\))? \{.*\}$/;

function codeLines(source: string): { line: number; text: string }[] {
    return source.split('\n').map((text, i) => ({ line: i + 1, text: text.trim() }))
        .filter(({ text }) => !text.startsWith('//') && !text.startsWith('*') && !text.startsWith('/*'));
}

describe('analytics on the expense save paths', () => {
    it.each(GUARDED_FILES)('%s: every analytics call is safeEmit-wrapped or a one-line try', (file) => {
        const offenders = codeLines(read(file))
            .filter(({ text }) => ANALYTICS_CALL.test(text))
            .filter(({ text }) => !text.includes('safeEmit(') && !ONE_LINE_TRY.test(text) && !ALLOWLIST.has(text))
            .map(({ line, text }) => `${file}:${line}: ${text}`);
        expect(offenders).toEqual([]);
    });

    it('the allowlist only names lines that still exist (no stale entries)', () => {
        const all = GUARDED_FILES.flatMap((file) => codeLines(read(file)).map(({ text }) => text));
        for (const entry of ALLOWLIST) expect(all).toContain(entry);
    });

    it.each([
        ...GUARDED_FILES,
        'lib/expenseJourney.ts',
        'lib/catchUpAnalytics.ts',
        'lib/wallet.ts',
        'lib/voiceExpenseEffects.ts',
        'lib/siriActions.ts',
        'app/voice-expense.tsx',
        'app/siri-action.tsx',
        'app/_layout.tsx',
        'components/BalanceCheckInModal.tsx',
        'components/ExpenseLoggedToast.tsx',
        'components/chat/ActionProposalCard.tsx',
        'components/chat/AffordabilityResultCard.tsx',
    ])('%s never awaits analytics', (file) => {
        const source = read(file);
        expect(source).not.toMatch(/await\s+(track|emit|safeEmit)\(/);
        expect(source).not.toMatch(/await\s+Analytics\./);
        expect(source).not.toMatch(/await\s+(recoverInterruptedExpenseJourneys|measureOfflineDiscard)\(/);
    });

    it.each(['lib/expenseJourney.ts', 'lib/catchUpAnalytics.ts', 'lib/offlineQueue.ts', 'lib/transactionEdit.ts', 'lib/wallet.ts'])(
        '%s loads analytics, PostHog and expo-crypto lazily (never a static import)',
        (file) => {
            const imports = read(file).split('\n').filter((line) => /^import\s/.test(line) && !/^import type\s/.test(line));
            for (const line of imports) {
                expect(line).not.toMatch(/from '\.\/(analytics|posthog)'/);
                expect(line).not.toMatch(/from 'expo-crypto'/);
            }
        },
    );

    it('the queue row\'s analytics meta is never part of the insert payload', () => {
        const queue = read('lib/offlineQueue.ts');
        const payload = queue.slice(queue.indexOf('const insertPayload'), queue.indexOf("await supabase.from('transactions').insert(insertPayload)"));
        expect(payload.length).toBeGreaterThan(0);
        expect(payload).not.toMatch(/analytics/);
        expect(payload).not.toMatch(/\.\.\.txn\b/);
    });
});
