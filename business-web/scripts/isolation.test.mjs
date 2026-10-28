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
const recordIds = [randomUUID(), randomUUID()];
const moneyRecord = (id, over = {}) => ({ id, business_id: businessId, record_date: '2026-10-20', label: 'Sally Beauty supplies', amount_pence: 4599, direction: 'out', kind: 'expense', category: 'Stock and supplies', source: 'statement', is_cash: false, ...over });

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
    const recs = await a.c.from('money_records').insert([moneyRecord(recordIds[0]), moneyRecord(recordIds[1], { label: 'Card takings', amount_pence: 64000, direction: 'in', kind: 'sale', category: 'Sales', is_cash: true })]);
    assert.ifError(recs.error);
    const details = await a.c.from('businesses').update({ legal_name: 'Fade and Co Ltd', year_end: '04-05', vat_status: 'registered', vat_number: 'GB123456789', accountant_name: 'Sam Patel', accountant_email: 'sam@example.test' }).eq('id', businessId).select('id');
    assert.ifError(details.error);
    assert.equal(details.data.length, 1, 'the owner can update their own business details');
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
    assert.deepEqual(exp.data.money_records.map((r) => r.id).sort(), [...recordIds].sort());
    assert.equal(exp.data.business.vat_number, 'GB123456789');
    const recs = await a.c.from('money_records').select('id').eq('business_id', businessId);
    assert.ifError(recs.error);
    assert.equal(recs.data.length, 2, 'money_records visible to owner');
});

test('a second user cannot READ another business', async () => {
    for (const table of ['businesses', 'business_members', 'balance_snapshots', 'reserves', 'obligations', 'decisions', 'weekly_reviews', 'money_records']) {
        const r = await b.c.from(table).select('*');
        assert.ifError(r.error);
        assert.equal(r.data.length, 0, `${table} leaked ${r.data.length} rows`);
    }
    const byId = await b.c.from('money_records').select('*').in('id', recordIds);
    assert.ifError(byId.error);
    assert.equal(byId.data.length, 0, 'money_records readable by id');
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

test('a second user cannot WRITE another business\'s money records or details', async () => {
    const ins = await b.c.from('money_records').insert({ ...moneyRecord(randomUUID()), created_by: b.userId });
    assert.ok(ins.error, 'money record insert into another business must fail');
    const forged = await b.c.from('money_records').insert({ ...moneyRecord(randomUUID()), created_by: a.userId });
    assert.ok(forged.error, 'money record insert posing as the owner must fail');
    const upd = await b.c.from('money_records').update({ amount_pence: 1, category: 'Hacked' }).eq('id', recordIds[0]).select();
    assert.equal(upd.data?.length ?? 0, 0, 'money record update must touch no rows');
    const soft = await b.c.from('money_records').update({ status: 'removed' }).eq('business_id', businessId).select();
    assert.equal(soft.data?.length ?? 0, 0, 'money record soft delete must touch no rows');
    const del = await b.c.from('money_records').delete().in('id', recordIds).select();
    assert.equal(del.data?.length ?? 0, 0, 'money record delete must touch no rows');
    const details = await b.c.from('businesses').update({ legal_name: 'Intruder Ltd', vat_number: 'GB000000000', accountant_email: 'evil@example.test' }).eq('id', businessId).select();
    assert.equal(details.data?.length ?? 0, 0, 'business details update must touch no rows');

    // Nothing changed for the owner.
    const recs = await a.c.from('money_records').select('id,amount_pence,category,status').in('id', recordIds).order('amount_pence');
    assert.deepEqual(recs.data, [
        { id: recordIds[0], amount_pence: 4599, category: 'Stock and supplies', status: 'active' },
        { id: recordIds[1], amount_pence: 64000, category: 'Sales', status: 'active' },
    ]);
    const biz = await a.c.from('businesses').select('legal_name,vat_number,accountant_email').eq('id', businessId).single();
    assert.deepEqual(biz.data, { legal_name: 'Fade and Co Ltd', vat_number: 'GB123456789', accountant_email: 'sam@example.test' });
});

test('a second user cannot EXPORT another business', async () => {
    const exp = await b.c.rpc('export_business', { p_business_id: businessId });
    assert.ok(exp.error, 'export of another business must fail');
    assert.equal(exp.data, null);
});

test('a second user\'s own export does not carry the first business\'s records', async () => {
    const own = await b.c.rpc('create_business', { p_trading_name: 'Intruder Cuts', p_entity_type: 'limited_company' });
    assert.ifError(own.error);
    const exp = await b.c.rpc('export_business', { p_business_id: own.data });
    assert.ifError(exp.error);
    assert.equal(exp.data.business.id, own.data);
    assert.equal(exp.data.business.legal_name, null);
    for (const key of ['balance_snapshots', 'reserves', 'obligations', 'decisions', 'weekly_reviews', 'money_records']) {
        assert.equal(exp.data[key].length, 0, `${key} leaked into another export`);
    }
    const mine = await b.c.from('businesses').select('id');
    assert.deepEqual(mine.data.map((r) => r.id), [own.data], 'the intruder still sees only their own business');
});

test('signed-out visitors get nothing', async () => {
    const anon = client();
    for (const table of ['businesses', 'obligations', 'decisions', 'weekly_reviews', 'money_records']) {
        const r = await anon.from(table).select('*');
        assert.ok(r.error || r.data.length === 0, `${table} visible to anon`);
    }
    const create = await anon.rpc('create_business', { p_trading_name: 'x', p_entity_type: 'sole_trader' });
    assert.ok(create.error);
});

test('money records save all or none', async () => {
    const good = randomUUID();
    const bad = await a.c.from('money_records').insert([moneyRecord(good, { label: 'Should not land' }), moneyRecord(randomUUID(), { amount_pence: 0 })]);
    assert.ok(bad.error, 'a batch with one invalid row must fail');
    const r = await a.c.from('money_records').select('id').eq('id', good);
    assert.equal(r.data.length, 0, 'no row from a failed batch is saved');
});

test('details and invoices round-trip for the owner', async () => {
    const biz = await a.c.from('businesses').select('legal_name,year_end,vat_status,vat_number,accountant_name,accountant_email').eq('id', businessId).single();
    assert.deepEqual(biz.data, { legal_name: 'Fade and Co Ltd', year_end: '04-05', vat_status: 'registered', vat_number: 'GB123456789', accountant_name: 'Sam Patel', accountant_email: 'sam@example.test' });
    const badYearEnd = await a.c.from('businesses').update({ year_end: '02-30' }).eq('id', businessId).select();
    assert.ok(badYearEnd.error, 'an impossible year end is refused');

    const invoiceId = randomUUID();
    const inputs = balanceInputs(rentId);
    inputs.obligations.push({
        id: invoiceId, direction: 'receipt', label: 'Salon fit-out', amountPence: 90000, currency: 'GBP', dueDate: '2026-11-10', repeat: 'none', nature: 'trading', confirmed: true, status: 'expected', reserveId: null, duplicateOf: null, distinctFrom: [],
        invoice: { customer: 'Bloom Salon', number: 'INV-1042', issuedOn: '2026-10-10', dueOn: '2026-11-09', remindersSent: ['2026-10-25'], receivedOn: null },
    });
    const saved = await a.c.rpc('save_business_inputs', { p_business_id: businessId, p_inputs: inputs });
    assert.ifError(saved.error);
    const cols = 'invoice_customer,invoice_number,invoice_issued_on,invoice_due_on,invoice_reminders_sent,invoice_received_on';
    const read = await a.c.from('obligations').select(cols).eq('id', invoiceId).single();
    assert.deepEqual(read.data, { invoice_customer: 'Bloom Salon', invoice_number: 'INV-1042', invoice_issued_on: '2026-10-10', invoice_due_on: '2026-11-09', invoice_reminders_sent: ['2026-10-25'], invoice_received_on: null });
    const rent = await a.c.from('obligations').select('invoice_customer').eq('id', rentId).single();
    assert.equal(rent.data.invoice_customer, null, 'a bill without an invoice stores none');

    inputs.obligations[1].invoice = { ...inputs.obligations[1].invoice, remindersSent: ['2026-10-25', '2026-11-01'], receivedOn: '2026-11-03' };
    assert.ifError((await a.c.rpc('save_business_inputs', { p_business_id: businessId, p_inputs: inputs })).error);
    const marked = await a.c.from('obligations').select('invoice_reminders_sent,invoice_received_on').eq('id', invoiceId).single();
    assert.deepEqual(marked.data, { invoice_reminders_sent: ['2026-10-25', '2026-11-01'], invoice_received_on: '2026-11-03' });

    // The intruder cannot see the invoice either, directly or through the RPC.
    const peek = await b.c.from('obligations').select('*').eq('id', invoiceId);
    assert.equal(peek.data?.length ?? 0, 0, 'invoice leaked');

    inputs.obligations[1].invoice = null;
    assert.ifError((await a.c.rpc('save_business_inputs', { p_business_id: businessId, p_inputs: inputs })).error);
    const cleared = await a.c.from('obligations').select(cols).eq('id', invoiceId).single();
    assert.deepEqual(cleared.data, { invoice_customer: null, invoice_number: null, invoice_issued_on: null, invoice_due_on: null, invoice_reminders_sent: null, invoice_received_on: null });
});
