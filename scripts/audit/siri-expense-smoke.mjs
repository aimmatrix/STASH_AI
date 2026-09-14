// Exercise the migration in an isolated PostgreSQL engine; never touches a server.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const user = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const request = '00000000-0000-4000-8000-000000000010';
const save = (id = request, amount = 10, expected = user, currency = 'GBP') => db.query(
    'select log_siri_expense($1,$2,$3,$4,$5,$6) as id', [id, expected, amount, "McDonald's", 'Food', currency]);
try {
    await db.exec(`
        create role authenticated; create role anon;
        create schema auth;
        create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
        create table profiles(id uuid primary key,manual_wallet_balance numeric,wallet_balance numeric,currency_code text);
        create table transactions(id uuid primary key default gen_random_uuid(),user_id uuid,amount numeric,merchant text,category text,type text,created_at timestamptz,external_id text);
        create unique index idx_transactions_user_external_id on transactions(user_id,external_id) where external_id is not null;
        insert into profiles values ('${user}',100,100,'GBP'),('${other}',200,200,'GBP');
    `);
    await db.exec(await readFile(new URL('../../supabase/migrations/20260914020000_log_siri_expense.sql', import.meta.url), 'utf8'));
    await db.exec(`set request.jwt.claim.sub='${user}'; set role authenticated;`);
    const first = await save();
    const again = await save();
    assert.equal(first.rows[0].id, again.rows[0].id);
    await assert.rejects(save(request, 10, other), /Authentication required/);
    await assert.rejects(save(request, -1), /Invalid expense/);
    await assert.rejects(save(request, 'NaN'), /Invalid expense/);
    await assert.rejects(save(request, 'Infinity'), /Invalid expense/);
    await assert.rejects(save(request, 0.001), /precision/);
    await assert.rejects(save(request, 10, user, 'EUR'), /currency changed/);
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as n from transactions')).rows[0].n, 1);
    assert.equal((await db.query('select manual_wallet_balance::float as n from profiles where id=$1', [user])).rows[0].n, 90);
    assert.equal((await db.query('select wallet_balance::float as n from profiles where id=$1', [other])).rows[0].n, 200);
    // A wallet constraint failure must roll back the inserted transaction too.
    await db.exec('alter table profiles add constraint test_wallet_limit check (manual_wallet_balance >= 0); set role authenticated;');
    await assert.rejects(save('00000000-0000-4000-8000-000000000011', 100), /test_wallet_limit/);
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as n from transactions')).rows[0].n, 1);
    await db.exec(`set role anon;`);
    await assert.rejects(save(), /permission denied/);
    await db.exec(`reset role; set request.jwt.claim.sub=''; set role authenticated;`);
    await assert.rejects(save(), /Authentication required/);
    console.log('PASS: Siri expense atomicity, replay deduplication, currency precision, identity checks, and role permissions.');
} finally { await db.close(); }
