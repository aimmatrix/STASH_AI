/**
 * ensure_manual_bank_connection returned the user's OLDEST manual connection
 * of any bank, so a new manual card could be filed under a named bank
 * ("Barclays") and hidden or emptied with it. Migration 20260928170000 looks
 * the "Manual cards" sentinel up by its own provider_connection_id.
 * This reads the LATEST definition among the migrations.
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

it('ensure_manual_bank_connection only returns the Manual cards sentinel', () => {
    const body = latestDefinition('ensure_manual_bank_connection');
    const lookup = body.slice(body.indexOf('SELECT id'), body.indexOf('INSERT INTO'));
    expect(lookup).toMatch(/provider_connection_id = 'manual:' \|\| p_user_id::TEXT/);
    expect(lookup).not.toMatch(/ORDER BY created_at/);
    expect(body).toMatch(/ON CONFLICT \(provider, provider_connection_id\)/);
    expect(body).toMatch(/v_caller <> p_user_id/);
});
