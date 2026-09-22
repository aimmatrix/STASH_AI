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
        create table transactions(id uuid primary key default gen_random_uuid(),user_id uuid,amount numeric,merchant text,category text,type text,created_at timestamptz,external_id text,currency_code text default 'GBP');
        create unique index idx_transactions_user_external_id on transactions(user_id,external_id) where external_id is not null;
        insert into profiles values ('${user}',100,100,'GBP'),('${other}',200,200,'GBP');
    `);
    // Apply both the original rollout and its forward-only correction, exactly
    // as an existing deployment does. New databases run both migrations too.
    await db.exec(await readFile(new URL('../../supabase/migrations/20260914020000_log_siri_expense.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../../supabase/migrations/20260921010000_fix_siri_expense_legacy_wallet_sync.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../../supabase/migrations/20260922210000_log_siri_expense_currency_code.sql', import.meta.url), 'utf8'));
    await db.exec(`set request.jwt.claim.sub='${user}'; set role authenticated;`);
    const first = await save();
    const again = await save();
    assert.equal(first.rows[0].id, again.rows[0].id);
    // Retry pressure from Siri/HTTP must be a no-op after the first commit.
    const replays = await Promise.all(Array.from({ length: 24 }, () => save()));
    assert.ok(replays.every(({ rows }) => rows[0].id === first.rows[0].id));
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
    // Some legacy profiles have only one of the two mirrored wallet columns.
    // Logging through Siri must use that value, then restore the invariant.
    await db.exec(`insert into profiles values ('00000000-0000-4000-8000-000000000003', null, 75, 'GBP');
      set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003'; set role authenticated;`);
    await db.query('select log_siri_expense($1,$2,$3,$4,$5,$6)', [
        '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000003', 10, 'Legacy wallet', 'Other', 'GBP',
    ]);
    await db.exec('reset role');
    const legacy = (await db.query(`select manual_wallet_balance::float as manual, wallet_balance::float as wallet
      from profiles where id='00000000-0000-4000-8000-000000000003'`)).rows[0];
    assert.deepEqual(legacy, { manual: 65, wallet: 65 });
    const reverseLegacyUser = '00000000-0000-4000-8000-000000000005';
    await db.exec(`insert into profiles values ('${reverseLegacyUser}', 75, null, 'GBP');
      set request.jwt.claim.sub='${reverseLegacyUser}'; set role authenticated;`);
    await db.query('select log_siri_expense($1,$2,$3,$4,$5,$6)', [
        '00000000-0000-4000-8000-000000000013', reverseLegacyUser, 10, 'Reverse legacy wallet', 'Other', 'GBP',
    ]);
    await db.exec('reset role');
    const reverseLegacy = (await db.query(`select manual_wallet_balance::float as manual, wallet_balance::float as wallet
      from profiles where id='${reverseLegacyUser}'`)).rows[0];
    assert.deepEqual(reverseLegacy, { manual: 65, wallet: 65 });
    // A burst of distinct IDs must create exactly one debit per request. PGlite
    // serializes this connection, so this checks the idempotency invariant but
    // does not substitute for a multi-connection PostgreSQL lock test.
    const burstUser = '00000000-0000-4000-8000-000000000004';
    await db.exec(`insert into profiles values ('${burstUser}', 500, 500, 'GBP');
      set request.jwt.claim.sub='${burstUser}'; set role authenticated;`);
    const burst = await Promise.all(Array.from({ length: 32 }, (_, index) => db.query(
        'select log_siri_expense($1,$2,$3,$4,$5,$6) as id', [
            `00000000-0000-4000-8000-${String(index + 20).padStart(12, '0')}`,
            burstUser, 1, `Burst ${index}`, 'Other', 'GBP',
        ],
    )));
    assert.equal(new Set(burst.map(({ rows }) => rows[0].id)).size, 32);
    await db.exec('reset role');
    assert.deepEqual((await db.query(`select count(*)::int as transactions,
      manual_wallet_balance::float as manual, wallet_balance::float as wallet
      from transactions join profiles on profiles.id=transactions.user_id
      where transactions.user_id='${burstUser}' group by manual_wallet_balance,wallet_balance`)).rows[0],
    { transactions: 32, manual: 468, wallet: 468 });
    // A wallet constraint failure must roll back the inserted transaction too.
    await db.exec(`alter table profiles add constraint test_wallet_limit check (manual_wallet_balance >= 0);
      set request.jwt.claim.sub='${user}'; set role authenticated;`);
    await assert.rejects(save('00000000-0000-4000-8000-000000000011', 100), /test_wallet_limit/);
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as n from transactions')).rows[0].n, 35);
    // Every row carries its wallet's currency, not the column's GBP default,
    // and never more decimals than the two the ledger keeps.
    assert.equal((await db.query(`select count(*)::int as n from transactions where currency_code <> 'GBP'`)).rows[0].n, 0);
    const naira = '00000000-0000-4000-8000-000000000006';
    const rial = '00000000-0000-4000-8000-000000000007';
    await db.exec(`insert into profiles values ('${naira}', 50000, 50000, 'NGN'), ('${rial}', 100, 100, 'OMR');
      set request.jwt.claim.sub='${naira}'; set role authenticated;`);
    const nairaRow = await db.query('select log_siri_expense($1,$2,$3,$4,$5,$6) as id', [
        '00000000-0000-4000-8000-000000000014', naira, 5000, 'Shoprite', 'Food', 'NGN']);
    await db.exec(`reset role; set request.jwt.claim.sub='${rial}'; set role authenticated;`);
    await assert.rejects(db.query('select log_siri_expense($1,$2,$3,$4,$5,$6)', [
        '00000000-0000-4000-8000-000000000015', rial, 1.234, 'Lulu', 'Food', 'OMR']), /precision/);
    await db.exec('reset role');
    assert.equal((await db.query('select currency_code from transactions where id=$1', [nairaRow.rows[0].id])).rows[0].currency_code, 'NGN');
    assert.equal((await db.query('select manual_wallet_balance::float as n from profiles where id=$1', [rial])).rows[0].n, 100);
    await db.exec(`set role anon;`);
    await assert.rejects(save(), /permission denied/);
    await db.exec(`reset role; set request.jwt.claim.sub=''; set role authenticated;`);
    await assert.rejects(save(), /Authentication required/);
    console.log('PASS: Siri expense atomicity, replay deduplication, currency precision, wallet currency on the row, identity checks, legacy-wallet sync, and role permissions.');
} finally { await db.close(); }
