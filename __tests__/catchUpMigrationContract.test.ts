/**
 * The client and the staged migration must agree, and the foundation must stay
 * additive and inside its lane. These read the migration SQL and the lib/catchUp
 * source as text, so a drift (a new column the client writes but the grant lacks,
 * a DO UPDATE upsert, a delete, a transaction write) fails here, not in production
 * with a 42501.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATCHUP_KINDS } from '../lib/catchUp/types';
import { isValidCatchUpOperationId } from '../lib/catchUp/ids';
import {
    CATCHUP_INSERT_COLUMNS,
    CATCHUP_SELECT_COLUMNS,
    CATCHUP_TABLE,
    CATCHUP_UPDATE_COLUMNS,
} from '../lib/catchUp/sync';

const root = join(__dirname, '..');
const MIGRATION_NAME = '20261104120000_catchup_checkins.sql';
const sql = readFileSync(join(root, 'supabase/migrations', MIGRATION_NAME), 'utf8');
const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');

const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);
const grantCols = (verb: 'INSERT' | 'UPDATE') => {
    const m = new RegExp(`GRANT ${verb}\\s*\\(([^)]*)\\)\\s*ON public\\.${CATCHUP_TABLE} TO authenticated`, 'i').exec(code);
    return m ? list(m[1].replace(/\s+/g, ' ')) : null;
};

describe('migration ↔ client agreement', () => {
    it('INSERT grant is exactly the columns the client writes', () => {
        expect(grantCols('INSERT')?.sort()).toEqual([...CATCHUP_INSERT_COLUMNS].sort());
    });

    it('UPDATE grant is exactly undone_at and superseded_at', () => {
        expect(grantCols('UPDATE')?.sort()).toEqual([...CATCHUP_UPDATE_COLUMNS].sort());
        expect([...CATCHUP_UPDATE_COLUMNS].sort()).toEqual(['superseded_at', 'undone_at']);
    });

    it('every column the client reads or writes exists in the table', () => {
        const body = /CREATE TABLE IF NOT EXISTS public\.catchup_checkins \(([\s\S]*?)\n\);/.exec(code)?.[1] ?? '';
        const columns = body.split('\n').map(l => /^\s{4}([a-z_]+)\s+(uuid|text|date|jsonb|timestamptz)\b/.exec(l)?.[1]).filter(Boolean) as string[];
        for (const c of [...CATCHUP_INSERT_COLUMNS, ...CATCHUP_UPDATE_COLUMNS, ...CATCHUP_SELECT_COLUMNS.split(',')]) {
            expect(columns).toContain(c);
        }
        // id, created_at, undone_at, superseded_at are never insertable.
        for (const c of ['id', 'created_at', 'undone_at', 'superseded_at']) {
            expect(CATCHUP_INSERT_COLUMNS as readonly string[]).not.toContain(c);
        }
    });

    it('the kind CHECK is exactly the client’s closed list', () => {
        const m = /kind\s+text\s+NOT NULL CHECK \(kind IN \(([^)]*)\)\)/.exec(code);
        expect(m).not.toBeNull();
        const kinds = list(m![1]).map(k => k.replace(/'/g, ''));
        expect(kinds.sort()).toEqual([...CATCHUP_KINDS].sort());
    });

    it('operation id length CHECK (8..80) matches the client validator', () => {
        expect(code).toMatch(/char_length\(operation_id\) BETWEEN 8 AND 80/);
        expect(isValidCatchUpOperationId('x'.repeat(7))).toBe(false);
        expect(isValidCatchUpOperationId('x'.repeat(8))).toBe(true);
        expect(isValidCatchUpOperationId('x'.repeat(80))).toBe(true);
        expect(isValidCatchUpOperationId('x'.repeat(81))).toBe(false);
    });

    it('one fact per owner and operation (the ON CONFLICT target the client names)', () => {
        expect(code).toMatch(/UNIQUE \(user_id, operation_id\)/);
    });
});

describe('migration safety', () => {
    it('says NOT APPLIED, how to apply by name, and carries rollback SQL', () => {
        expect(sql.split('\n').slice(0, 12).join('\n')).toMatch(/NOT APPLIED/);
        expect(sql).toMatch(/by name/i);
        expect(sql).toMatch(/ROLLBACK/);
        expect(sql).toMatch(/DROP TABLE IF EXISTS public\.catchup_checkins/);
        expect(sql).toMatch(/never|not run `supabase db push`|Do not run `supabase db push`/i);
    });

    it('is purely additive: no ALTER, no DROP of existing objects, no change to other tables', () => {
        // The only ALTER is enabling RLS on the new table itself.
        const alters = [...code.matchAll(/\bALTER TABLE\s+(\S+)/gi)].map(m => m[1]);
        expect(alters).toEqual(['public.catchup_checkins']);
        expect(code).not.toMatch(/\bDROP (TABLE|COLUMN|POLICY ON (?!public\.catchup_checkins))/i);
        const touched = [...code.matchAll(/(?:ON|TABLE|INTO|FROM|UPDATE)\s+public\.([a-z_]+)/gi)].map(m => m[1]);
        for (const t of touched) expect(t).toMatch(/^catchup_checkins(_keep_state)?$/);
        expect(code).not.toMatch(/auth\.users\s*\(\s*id\s*\)\s*ON DELETE (SET|NO)/i);
    });

    it('RLS is on; own-row select/insert/update only; no delete anywhere; anon gets nothing', () => {
        expect(code).toMatch(/ALTER TABLE public\.catchup_checkins ENABLE ROW LEVEL SECURITY/);
        const policies = [...code.matchAll(/CREATE POLICY (\w+) ON public\.catchup_checkins\s+FOR (\w+)/g)].map(m => m[2]).sort();
        expect(policies).toEqual(['INSERT', 'SELECT', 'UPDATE']);
        expect(code).toMatch(/REVOKE ALL ON public\.catchup_checkins FROM anon/);
        expect(code).toMatch(/REVOKE ALL ON public\.catchup_checkins FROM authenticated/);
        expect(code).not.toMatch(/GRANT[^;]*\bDELETE\b/i);
        expect(code).not.toMatch(/GRANT[^;]*\bTO anon\b/i);
        expect(code).not.toMatch(/GRANT (ALL|UPDATE|INSERT)\s+ON public\.catchup_checkins TO authenticated/i);
        for (const p of ['select_own', 'insert_own', 'update_own']) {
            expect(code).toMatch(new RegExp(`catchup_checkins_${p}[\\s\\S]*?user_id = auth\\.uid\\(\\)`));
        }
    });

    it('a new fact must be born live, and undo/supersede can never be reversed', () => {
        expect(code).toMatch(/WITH CHECK \(user_id = auth\.uid\(\) AND undone_at IS NULL AND superseded_at IS NULL\)/);
        expect(code).toMatch(/NEW\.undone_at := COALESCE\(OLD\.undone_at, NEW\.undone_at\)/);
        expect(code).toMatch(/NEW\.superseded_at := COALESCE\(OLD\.superseded_at, NEW\.superseded_at\)/);
    });

    it('no-spend carries a date and scope; nothing else may', () => {
        expect(code).toMatch(/kind = 'no_spend' AND no_spend_date IS NOT NULL AND scope IS NOT NULL/);
        expect(code).toMatch(/kind <> 'no_spend' AND no_spend_date IS NULL AND scope IS NULL/);
    });

    it('is the only migration that creates the table, and sorts after every migration it was written against', () => {
        const all = readdirSync(join(root, 'supabase/migrations'));
        const creators = all.filter(f => /CREATE TABLE[^;]*catchup_checkins/i.test(readFileSync(join(root, 'supabase/migrations', f), 'utf8')));
        expect(creators).toEqual([MIGRATION_NAME]);
        // Later migrations are fine; "newest forever" would fail on the next one anyone adds.
        const stamps = all.map(f => f.slice(0, 14)).filter(s => /^\d{14}$/.test(s)).sort();
        const own = stamps.indexOf(MIGRATION_NAME.slice(0, 14));
        expect(stamps[own - 1]).toBe('20261103120000');
    });
});

describe('lib/catchUp stays inside its lane', () => {
    const dir = join(root, 'lib/catchUp');
    const files = readdirSync(dir).filter(f => /\.tsx?$/.test(f));
    const sources = files.map(f => ({ f, text: readFileSync(join(dir, f), 'utf8') }));
    const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');

    it('has the expected modules', () => {
        expect(files.sort()).toEqual([
            'controller.ts', 'days.ts', 'derive.ts', 'ids.ts', 'index.ts', 'retry.ts',
            'runtime.ts', 'storage.ts', 'storeModel.ts', 'sync.ts', 'types.ts', 'useCatchUpStatus.ts',
        ]);
    });

    it('never deletes, and only upserts as INSERT … DO NOTHING (a DO UPDATE upsert is 42501 under column grants)', () => {
        for (const { f, text } of sources) {
            const t = stripComments(text);
            expect({ f, deletes: /\.delete\s*\(/.test(t) }).toEqual({ f, deletes: false });
            for (const m of t.matchAll(/\.upsert\s*\(/g)) {
                const call = t.slice(m.index, m.index + 400);
                expect({ f, ignoreDuplicates: /ignoreDuplicates:\s*true/.test(call) }).toEqual({ f, ignoreDuplicates: true });
            }
        }
    });

    it('never writes transactions, profiles or balances, and never uses the expense queue', () => {
        for (const { f, text } of sources) {
            const t = stripComments(text);
            expect({ f, bad: /from\(\s*['"](transactions|profiles|bank_accounts|wallets?)['"]/.test(t) }).toEqual({ f, bad: false });
            expect({ f, bad: /\.rpc\(/.test(t) }).toEqual({ f, bad: false });
            expect({ f, bad: /from ['"]\.\.\/offlineQueue['"]/.test(t) }).toEqual({ f, bad: false });
            expect({ f, bad: /OfflineTransaction|adjust_wallet_balance/.test(t) }).toEqual({ f, bad: false });
        }
    });

    it('does not touch the legacy streak, and the streak does not know about check-ins', () => {
        for (const { f, text } of sources) {
            expect({ f, bad: /loggingStreak/.test(stripComments(text)) }).toEqual({ f, bad: false });
        }
        expect(readFileSync(join(root, 'lib/loggingStreak.ts'), 'utf8')).not.toMatch(/catchUp/i);
    });

    it('does no millisecond day maths (DST) and no template-literal labels', () => {
        for (const { f, text } of sources) {
            const t = stripComments(text);
            expect({ f, bad: /Math\.ceil/.test(t) }).toEqual({ f, bad: false });
            expect({ f, bad: /translateUiString|accessibilityLabel|placeholder=/.test(t) }).toEqual({ f, bad: false });
        }
    });
});
