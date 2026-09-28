#!/usr/bin/env node
// scripts/finexer-sandbox-smoke.mjs
//
// End-to-end Finexer sandbox check from the terminal, no app needed.
// Node 18+, no dependencies. The key is read from the environment and never
// printed. Use the SANDBOX key (dashboard → "Stash AI Sandbox" → Settings →
// API keys); a production key would touch real banks.
//
//   export FINEXER_SECRET_KEY=…            # sandbox key
//   node scripts/finexer-sandbox-smoke.mjs providers
//   node scripts/finexer-sandbox-smoke.mjs start          # prints a consent URL
//     → open it, pick Orion (or Lloyds/NatWest/Amex), log in with the test
//       credentials from Settings → App → Sandbox Banks, approve.
//       The final redirect goes to stashai://finexer-callback?fx_consent=bc_…
//       (your browser will say it cannot open it — copy the bc_… id from the
//       address bar, or just use the consent id printed by `start`).
//   node scripts/finexer-sandbox-smoke.mjs consent bc_…
//   node scripts/finexer-sandbox-smoke.mjs accounts bc_…
//   node scripts/finexer-sandbox-smoke.mjs balance ba_…
//   node scripts/finexer-sandbox-smoke.mjs transactions ba_…
//   node scripts/finexer-sandbox-smoke.mjs sync ba_…

const BASE = (process.env.FINEXER_API_BASE ?? 'https://api.finexer.com').replace(/\/+$/, '');
const KEY = process.env.FINEXER_SECRET_KEY;
if (!KEY) {
    console.error('Set FINEXER_SECRET_KEY to the Finexer SANDBOX secret key first.');
    process.exit(1);
}
const AUTH = `Basic ${Buffer.from(`${KEY}:`).toString('base64')}`;

function form(body) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(body)) {
        if (v == null) continue;
        if (Array.isArray(v)) v.forEach((x) => p.append(`${k}[]`, String(x)));
        else if (typeof v === 'object') Object.entries(v).forEach(([kk, vv]) => p.append(`${k}[${kk}]`, String(vv)));
        else p.append(k, String(v));
    }
    return p.toString();
}

async function call(method, path, { query, body } = {}) {
    const url = new URL(BASE + path);
    Object.entries(query ?? {}).forEach(([k, v]) => url.searchParams.set(k, String(v)));
    const headers = { Authorization: AUTH, Accept: 'application/json' };
    if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const res = await fetch(url, { method, headers, body: body ? form(body) : undefined });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = text; }
    if (!res.ok) {
        console.error(`${method} ${path} → HTTP ${res.status}`);
        console.error(typeof json === 'string' ? json.slice(0, 500) : JSON.stringify(json, null, 2));
        process.exit(2);
    }
    return json;
}

const [cmd, arg] = process.argv.slice(2);
const need = (what) => {
    if (!arg) { console.error(`Usage: ${cmd} <${what}>`); process.exit(1); }
    return arg;
};

switch (cmd) {
    case 'providers': {
        const r = await call('GET', '/providers', { query: { limit: 100 } });
        for (const p of r.data ?? []) console.log(`${p.id.padEnd(28)} ${p.name}  [${(p.roles ?? []).join(',')}] ${p.health_status ?? ''}`);
        console.log(`(${r.paging?.total ?? r.count ?? '?'} providers)`);
        break;
    }
    case 'start': {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const customer = await call('POST', '/customers', {
            body: { name: 'Stash AI smoke test', email: `smoke-${stamp}@customers.stashai.co.uk`, currency: 'gbp' },
        });
        const expiry = new Date(Date.now() + 89 * 86400_000).toISOString().slice(0, 10);
        const consent = await call('POST', '/consents', {
            body: {
                customer: customer.id,
                return_url: 'stashai://finexer-callback',
                expiry_date: expiry,
                scopes: ['accounts', 'balance', 'transactions'],
            },
        });
        console.log(`customer : ${customer.id}`);
        console.log(`consent  : ${consent.id} (${consent.status})`);
        console.log(`open this: ${consent.redirect?.consent_url}`);
        console.log(`then run : node scripts/finexer-sandbox-smoke.mjs accounts ${consent.id}`);
        break;
    }
    case 'consent': {
        const c = await call('GET', `/consents/${need('consent id')}`);
        console.log(JSON.stringify({ id: c.id, status: c.status, provider: c.provider, customer: c.customer, expiry_date: c.expiry_date, scopes: c.scopes, failure_code: c.failure_code }, null, 2));
        break;
    }
    case 'accounts': {
        const r = await call('GET', '/bank_accounts', { query: { consent: need('consent id'), limit: 100 } });
        for (const a of r.data ?? []) {
            const acct = (a.identification?.account_number ?? a.identification?.pan ?? '').slice(-4);
            console.log(`${a.id}  ${a.class ?? '?'}  ${a.currency}  ${a.nickname ?? a.holder_name ?? ''}  ****${acct}  (${a.provider})`);
        }
        console.log(`(${r.count ?? (r.data ?? []).length} accounts)`);
        break;
    }
    case 'balance': {
        const r = await call('GET', `/bank_accounts/${need('bank account id')}/balance`);
        for (const b of r.data ?? []) console.log(`${b.type.padEnd(8)} current=${b.current} available=${b.available} ${b.currency} synced_at=${b.synced_at}`);
        break;
    }
    case 'transactions': {
        const r = await call('GET', `/bank_accounts/${need('bank account id')}/transactions`, { query: { limit: 20 } });
        for (const t of r.data ?? []) console.log(`${t.timestamp.slice(0, 10)}  ${String(t.amount).padStart(10)} ${t.currency}  ${t.type.padEnd(6)} ${t.status}  ${t.merchant ?? t.description ?? ''}`);
        console.log(`(${r.paging?.total ?? r.count ?? '?'} booked transactions in total)`);
        break;
    }
    case 'sync': {
        const r = await call('POST', `/bank_accounts/${need('bank account id')}/sync`);
        console.log(JSON.stringify(r, null, 2));
        break;
    }
    default:
        console.error('Commands: providers | start | consent <bc_> | accounts <bc_> | balance <ba_> | transactions <ba_> | sync <ba_>');
        process.exit(1);
}
