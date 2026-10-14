/**
 * 20261014180000_nickname_first_set_no_cooldown.sql is STAGED, never applied
 * from this repo. The text guards always run; the PGlite smoke executes the
 * real function when PGLITE_MODULE points at an install (otherwise it skips
 * with a message, like freeTriesMigration.test.ts):
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/identityNicknameMigration.test.ts
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

const MIGRATION_PATH = join(__dirname, '../supabase/migrations/20261014180000_nickname_first_set_no_cooldown.sql');
const ORIGINAL_PATH = join(__dirname, '../supabase/migrations/20260516000010_nickname.sql');
const raw = readFileSync(MIGRATION_PATH, 'utf8');
const sql = raw.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');

describe('nickname first-set migration (text guards)', () => {
    it('replaces set_nickname only, SECURITY DEFINER, with the same grants', () => {
        expect(sql).toMatch(/CREATE OR REPLACE FUNCTION set_nickname\(p_nickname TEXT\)/);
        expect(sql).toMatch(/SECURITY DEFINER\s+SET search_path = public/);
        expect(sql).toContain('REVOKE ALL ON FUNCTION set_nickname(TEXT) FROM PUBLIC;');
        expect(sql).toContain('GRANT EXECUTE ON FUNCTION set_nickname(TEXT) TO authenticated;');
        expect(sql.match(/CREATE OR REPLACE FUNCTION/g)).toHaveLength(1);
        expect(sql).not.toMatch(/ALTER TABLE|DROP |CREATE TABLE/);
    });

    it('does not stamp the cooldown on the first-ever set, and still stamps later ones', () => {
        expect(sql).toMatch(/nickname_last_changed_at = CASE\s+WHEN v_existing IS NULL AND v_last_changed IS NULL THEN NULL\s+ELSE NOW\(\)\s+END/);
        // Clearing still burns the cooldown, exactly as before.
        expect(sql).toMatch(/SET nickname = NULL,\s+nickname_last_changed_at = NOW\(\)/);
    });

    it('keeps every other branch of the original function', () => {
        const original = readFileSync(ORIGINAL_PATH, 'utf8');
        for (const piece of [
            "'code', 'unauthenticated'", "'code', 'invalid_length'", "'code', 'invalid_chars'",
            "'code', 'inappropriate'", "'code', 'cooldown'", "'unchanged', true", "INTERVAL '7 days'",
            "v_clean ~ '[\\x00-\\x1F]'", "ILIKE '%' || term::text || '%'",
        ]) {
            expect({ piece, original: original.includes(piece), staged: sql.includes(piece) })
                .toEqual({ piece, original: true, staged: true });
        }
        expect(sql).toContain("'Nicknames must be 2-30 characters.'");
    });
});

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const describeDb = PGLITE_MODULE ? describe : describe.skip;
if (!PGLITE_MODULE) {
    console.warn('identityNicknameMigration: PGLITE_MODULE not set, so the PGlite smoke is SKIPPED (text guards ran).');
}

const STUB_SQL = `
    create extension if not exists citext;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table profiles(id uuid primary key references auth.users(id), nickname text, nickname_last_changed_at timestamptz);
    create table nickname_blocklist(term citext primary key);
    insert into nickname_blocklist(term) values ('badword');
`;

const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const { citext } = await import(process.env.PGLITE_URL.replace('index.js', '') + 'contrib/citext.js').catch(() => ({}));
const db = new PGlite({ extensions: citext ? { citext } : {} });
const U = '00000000-0000-4000-8000-00000000000a';
const q = async (t, p) => (await db.query(t, p)).rows.map((r) => ({ ...r }));
const as = (id) => db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
const call = async (name) => (await q('select set_nickname($1) as r', [name]))[0].r;
const row = async () => (await q('select nickname, nickname_last_changed_at as at from profiles where id = $1', [U]))[0];
try {
    await db.exec(process.env.STUB_SQL);
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    await db.query('insert into auth.users(id) values ($1)', [U]);
    await db.query('insert into profiles(id) values ($1)', [U]);

    await as(null);
    assert.equal((await call('Zoë')).code, 'unauthenticated');
    await as(U);

    // Validation unchanged.
    assert.equal((await call('J')).code, 'invalid_length');
    assert.equal((await call('x'.repeat(31))).code, 'invalid_length');
    assert.equal((await call('has' + String.fromCharCode(1) + 'ctl')).code, 'invalid_chars');
    assert.equal((await call('a BadWord here')).code, 'inappropriate');
    assert.equal((await row()).nickname, null);

    // First-ever set: written, cooldown NOT started.
    assert.deepEqual(await call('  Zoë   Ann '), { ok: true, nickname: 'Zoë Ann' });
    assert.deepEqual(await row(), { nickname: 'Zoë Ann', at: null });

    // Same value: unchanged. A typo fix right away is allowed, and THAT starts the cooldown.
    assert.deepEqual(await call('Zoë Ann'), { ok: true, unchanged: true });
    assert.equal((await call('Zoe Ann')).ok, true);
    const second = await row();
    assert.equal(second.nickname, 'Zoe Ann');
    assert.ok(second.at, 'second change stamps the cooldown');
    assert.equal((await call('Another')).code, 'cooldown');

    // After a clear, the next set stamps (a nickname existed before).
    await db.query("update profiles set nickname_last_changed_at = now() - interval '8 days'");
    assert.deepEqual(await call(''), { ok: true, cleared: true });
    await db.query("update profiles set nickname_last_changed_at = now() - interval '8 days'");
    assert.equal((await call('Third')).ok, true);
    assert.ok((await row()).at);
    console.log('PASS nickname first-set smoke');
} finally {
    await db.close();
}
`;

describeDb('nickname first-set migration (PGlite smoke)', () => {
    it('behaves as specified', () => {
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 90_000,
            env: { ...process.env, PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href, MIGRATION_PATH, STUB_SQL },
        });
        if (res.status !== 0) throw new Error(`${res.stdout}\n${res.stderr}`);
        expect(res.stdout).toContain('PASS nickname first-set smoke');
    });
});
