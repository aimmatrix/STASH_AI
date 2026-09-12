/**
 * Guard: lib/transactionSource.ts must match the LATEST migration that
 * (re)creates transactions_source_check, and every literal `source:` written to
 * the transactions table in app code must be in that list.
 *
 * Why: the screenshot scanner wrote source = 'statement_scan' from 2026-09-05
 * while the live CHECK constraint still only allowed manual/statement_import.
 * Every scanned row failed with 23514 for a week and the client swallowed the
 * error as "N rows couldn't be saved". A new source value now needs a
 * migration in the same change or this test fails.
 */
import fs from 'fs';
import path from 'path';
import { TRANSACTION_SOURCES } from '../lib/transactionSource';

const ROOT = path.resolve(__dirname, '..');
const MIGRATIONS = path.join(ROOT, 'supabase', 'migrations');

function latestSourceCheckMigration(): { file: string; values: string[] } {
    const files = fs.readdirSync(MIGRATIONS)
        .filter((f) => f.endsWith('.sql'))
        .sort();
    let found: { file: string; values: string[] } | null = null;
    for (const file of files) {
        const sql = fs.readFileSync(path.join(MIGRATIONS, file), 'utf8');
        if (!sql.includes('transactions_source_check')) continue;
        // ADD CONSTRAINT transactions_source_check CHECK (source IN ('a', 'b'))
        const m = /transactions_source_check\s+CHECK\s*\(\s*source\s+IN\s*\(([^)]*)\)/i.exec(sql);
        if (!m) continue;
        const values = Array.from(m[1].matchAll(/'([^']+)'/g)).map((x) => x[1]);
        found = { file, values }; // files are sorted → last match wins
    }
    if (!found) throw new Error('No migration defines transactions_source_check');
    return found;
}

describe('transactions.source allow-list', () => {
    it('lib/transactionSource.ts matches the latest transactions_source_check migration', () => {
        const { file, values } = latestSourceCheckMigration();
        expect({ file, values: [...values].sort() })
            .toEqual({ file, values: [...TRANSACTION_SOURCES].sort() });
    });

    it('every literal source written to transactions in app code is allowed', () => {
        // Files that insert into transactions with an explicit source. Keep this
        // list in step with `grep -rn "source: '" lib app components` filtered to
        // transactions inserts — a new writer must be added here.
        const writers = [
            'lib/scanTransactions.ts',
            'lib/offlineQueue.ts',
            'components/BankImportScreen.tsx',
        ];
        const allowed = new Set<string>(TRANSACTION_SOURCES);
        let checked = 0;
        for (const rel of writers) {
            const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
            // Only literals inside a transactions write: from the
            // `.from('transactions')` call up to the next `.from(`. A typed
            // `source: STATEMENT_SCAN_SOURCE` is checked by the const itself.
            const marker = ".from('transactions')";
            let at = src.indexOf(marker);
            while (at !== -1) {
                const next = src.indexOf('.from(', at + marker.length);
                const chunk = src.slice(at, next === -1 ? undefined : next);
                for (const m of chunk.matchAll(/^\s*source:\s*'([^']+)'/gm)) {
                    checked += 1;
                    expect({ file: rel, source: m[1], allowed: allowed.has(m[1]) })
                        .toEqual({ file: rel, source: m[1], allowed: true });
                }
                at = next === -1 ? -1 : src.indexOf(marker, next);
            }
        }
        // The statement importer writes a literal; if this drops to 0 the
        // scan above stopped seeing real writers and the guard is hollow.
        expect(checked).toBeGreaterThan(0);
    });
});
