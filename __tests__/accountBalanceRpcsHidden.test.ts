/**
 * Hiding an account ("Hide from totals") froze its spends: both balance RPCs
 * refused a hidden account, and they are also how an edit or delete of a
 * spend reverses it (lib/transactionEdit.ts) and how a queued offline spend
 * settles (lib/offlineQueue.ts). Migration 20260928150000 drops that filter.
 * This reads the LATEST definition of each function among the migrations.
 */
import fs from 'fs';
import path from 'path';

const dir = path.join(__dirname, '..', 'supabase', 'migrations');

function latestDefinition(name: string): string {
    const files = fs.readdirSync(dir).filter(f => /^\d{14}_.*\.sql$/.test(f)).sort();
    const header = new RegExp(`CREATE OR REPLACE FUNCTION (public\\.)?${name}\\(`, 'i');
    for (const file of [...files].reverse()) {
        const sql = fs.readFileSync(path.join(dir, file), 'utf8');
        const match = header.exec(sql);
        if (!match) continue;
        const start = match.index;
        const end = sql.indexOf('$function$;', start);
        return sql.slice(start, end === -1 ? undefined : end);
    }
    throw new Error(`no migration defines ${name}`);
}

it.each(['apply_transaction_to_account', 'add_income_to_account'])(
    '%s accepts a hidden account and still checks the owner',
    name => {
        const body = latestDefinition(name);
        expect(body).not.toMatch(/is_hidden/);
        expect(body).toMatch(/v_owner_id <> auth\.uid\(\)/);
    },
);
