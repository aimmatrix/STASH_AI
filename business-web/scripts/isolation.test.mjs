// Organisation isolation test (plan §8, §14): a second user cannot read, write or
// export another business's rows. Runs against a LOCAL Supabase stack only:
//
//   cd business-web && supabase start --workdir .
//   npm run test:isolation
//
// Uses node:test (built in), no extra dependencies.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function localStack() {
    if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY };
    const out = execFileSync('supabase', ['status', '--workdir', '.', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const env = Object.fromEntries(out.split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')]; }));
    return { url: env.API_URL, key: env.ANON_KEY };
}

const { url, key } = localStack();
// Hard rule: never the personal-app production project, never a remote host.
assert.ok(!url.includes('inilmwnucqhxdnznlidt'), 'refusing to run against production');
assert.match(url, /^http:\/\/(127\.0\.0\.1|localhost):/, `isolation test runs against a local stack only, got ${url}`);

const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
async function signUp(label) {
    const c = client();
    const email = `${label}-${randomUUID().slice(0, 8)}@example.test`;
    const { data, error } = await c.auth.signUp({ email, password: `pw-${randomUUID()}` });
    assert.ifError(error);
    assert.ok(data.session, 'local stack must not require email confirmation');
    return { c, userId: data.user.id };
}

const a = {};
const b = {};
let businessId;
const balanceInputs = (id) => ({
    currency: 'GBP',
    balance: { id: randomUUID(), amountPence: 800000, currency: 'GBP', asOf: '2026-10-28' },
    billsState: 'entered',
    obligations: [{ id, direction: 'payment', label: 'Shop rent', amountPence: 120000, currency: 'GBP', dueDate: '2026-11-01', repeat: 'none', nature: 'trading', confirmed: true, status: 'expected', reserveId: null, duplicateOf: null, distinctFrom: [] }],
    reservesState: 'entered',
    reserves: [{ id: randomUUID(), label: 'Tax reserve', amountPence: 200000, currency: 'GBP' }],
    bufferPence: 100000,
});
const rentId = randomUUID();

before(async () => {
    Object.assign(a, await signUp('owner-a'));
    Object.assign(b, await signUp('intruder-b'));
    const { data, error } = await a.c.rpc('create_business', { p_trading_name: 'Fade & Co. Barbers', p_entity_type: 'sole_trader' });
    assert.ifError(error);
    businessId = data;
    const saved = await a.c.rpc('save_business_inputs', { p_business_id: businessId, p_inputs: balanceInputs(rentId) });
    assert.ifError(saved.error);
    const dec = await a.c.from('decisions').insert({ business_id: businessId, label: 'Chair', amount_pence: 180000, decision_date: '2026-11-04', repeat: 'none', fits: true, headroom_after_pence: 40000, calculated_on: '2026-10-28', calc_version: 'business-cash/1.0.0', inputs_fingerprint: 'x', explanation: [] });
    assert.ifError(dec.error);
    const rev = await a.c.from('weekly_reviews').insert({ business_id: businessId, reviewed_on: '2026-10-28', uncommitted_pence: 220000, action_kind: 'confirm_receipts', action_title: 'Confirm money you might receive', outcome: 'done', calc_version: 'business-cash/1.0.0', inputs_fingerprint: 'x' });
    assert.ifError(rev.error);
});

test('the owner sees their own business and records', async () => {
    const { data } = await a.c.from('businesses').select('id');
    assert.deepEqual(data.map((r) => r.id), [businessId]);
    for (const table of ['balance_snapshots', 'reserves', 'obligations', 'decisions', 'weekly_reviews']) {
        const r = await a.c.from(table).select('id').eq('business_id', businessId);
        assert.ifError(r.error);
        assert.equal(r.data.length, 1, `${table} visible to owner`);
    }
    const exp = await a.c.rpc('export_business', { p_business_id: businessId });
    assert.ifError(exp.error);
    assert.equal(exp.data.obligations.length, 1);
    assert.equal(exp.data.weekly_reviews.length, 1);
});

test('a second user cannot READ another business', async () => {
    for (const table of ['businesses', 'business_members', 'balance_snapshots', 'reserves', 'obligations', 'decisions', 'weekly_reviews']) {
        const r = await b.c.from(table).select('*');
        assert.ifError(r.error);
        assert.equal(r.data.length, 0, `${table} leaked ${r.data.length} rows`);
    }
});

test('a second user cannot WRITE to another business', async () => {
    const ins = await b.c.from('obligations').insert({ business_id: businessId, direction: 'payment', label: 'Fake bill', amount_pence: 100, due_date: '2026-11-02' });
    assert.ok(ins.error, 'insert into another business must fail');
    const dec = await b.c.from('decisions').insert({ business_id: businessId, label: 'x', amount_pence: 1, decision_date: '2026-11-02', repeat: 'none', fits: true, headroom_after_pence: 0, calculated_on: '2026-10-28', calc_version: 'v', inputs_fingerprint: 'x' });
    assert.ok(dec.error, 'decision insert into another business must fail');
    const rev = await b.c.from('weekly_reviews').insert({ business_id: businessId, reviewed_on: '2026-10-28', action_kind: 'check_purchase', action_title: 'x', outcome: 'done', calc_version: 'v', inputs_fingerprint: 'x' });
    assert.ok(rev.error, 'weekly review insert into another business must fail');
    const upd = await b.c.from('obligations').update({ amount_pence: 1 }).eq('id', rentId).select();
    assert.equal(upd.data?.length ?? 0, 0, 'update must touch no rows');
    const del = await b.c.from('obligations').delete().eq('id', rentId).select();
    assert.equal(del.data?.length ?? 0, 0, 'delete must touch no rows');
    const biz = await b.c.from('businesses').update({ buffer_pence: 0 }).eq('id', businessId).select();
    assert.equal(biz.data?.length ?? 0, 0, 'business update must touch no rows');
    const save = await b.c.rpc('save_business_inputs', { p_business_id: businessId, p_inputs: balanceInputs(randomUUID()) });
    assert.ok(save.error, 'saving another business through the RPC must fail');
    const join = await b.c.from('business_members').insert({ business_id: businessId, user_id: b.userId, role: 'owner' });
    assert.ok(join.error, 'a user must not be able to add themselves to another business');

    // Nothing changed for the owner.
    const { data } = await a.c.from('obligations').select('amount_pence,status').eq('id', rentId).single();
    assert.deepEqual(data, { amount_pence: 120000, status: 'expected' });
    const count = await a.c.from('obligations').select('id').eq('business_id', businessId);
    assert.equal(count.data.length, 1);
    const biz2 = await a.c.from('businesses').select('buffer_pence').eq('id', businessId).single();
    assert.equal(biz2.data.buffer_pence, 100000);
});

test('a second user cannot EXPORT another business', async () => {
    const exp = await b.c.rpc('export_business', { p_business_id: businessId });
    assert.ok(exp.error, 'export of another business must fail');
    assert.equal(exp.data, null);
});

test('signed-out visitors get nothing', async () => {
    const anon = client();
    for (const table of ['businesses', 'obligations', 'decisions', 'weekly_reviews']) {
        const r = await anon.from(table).select('*');
        assert.ok(r.error || r.data.length === 0, `${table} visible to anon`);
    }
    const create = await anon.rpc('create_business', { p_trading_name: 'x', p_entity_type: 'sole_trader' });
    assert.ok(create.error);
});
