import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { FinexerClient, normalizeAccount, verifyCallback } from './client.mjs';
const key = (await readFile(process.env.FINEXER_KEY_FILE || '/private/tmp/stash-finexer-sandbox-key', 'utf8')).trim();
if (!key.startsWith('sksb_')) throw new Error('Sandbox key required');
const client = new FinexerClient(key);
const customer = 'cus_6HNZRCQt7LKJJPXmzqSW';
const providers = await client.list('/providers?limit=100');
if (!providers.length || providers.some(p => !p.id.startsWith('sb_'))) throw new Error('Sandbox providers required');
const pending = new Map();
const imported = new Map();
let recentError = null;
const expiryDate = new Date(Date.now() + 86400000).toISOString().slice(0,10);
const history = new Date(); history.setUTCFullYear(history.getUTCFullYear() - 8);
const historyFrom = history.toISOString().slice(0,10);
async function importAccounts(consent) {
  const accounts = await client.list(`/bank_accounts?customer=${customer}&${consent ? `consent=${encodeURIComponent(consent)}&` : ''}limit=100`);
  const checked = new Map();
  for (const a of accounts) {
    const consentId = typeof a.consent === 'object' ? a.consent.id : a.consent;
    if (!checked.has(consentId)) checked.set(consentId, await client.request(`/consents/${consentId}`));
    if (checked.get(consentId).status !== 'authorized') { imported.delete(a.fingerprint || a.id); continue; }
    const [balance, booked, unbooked, sync] = await Promise.all([client.list(`/bank_accounts/${a.id}/balance`), client.list(`/bank_accounts/${a.id}/transactions?status=booked&limit=100`), client.list(`/bank_accounts/${a.id}/transactions?status=pending&limit=100`), client.request(`/bank_accounts/${a.id}/sync`)]);
    const item = normalizeAccount(a, balance, [...booked, ...unbooked]);
    item.sync = sync; item.consent = a.consent;
    // Stable fingerprint replaces a reconnect, rather than duplicating the same account.
    imported.set(a.fingerprint || a.id, item);
  }
  return [...imported.values()];
}
const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.headers.host !== '127.0.0.1:8787' && req.headers.host !== 'localhost:8787') throw new Error('Local test access only');
    if (req.headers.origin) throw new Error('Browser requests disallowed');
    const url = new URL(req.url, 'http://127.0.0.1:8787');
    let body = ''; for await (const chunk of req) { body += chunk; if (body.length > 16000) throw new Error('Request too large'); }
    const input = body ? JSON.parse(body) : {};
    let result;
    if (req.method === 'GET' && url.pathname === '/status') result = { sandbox: true, expiryDate, historyFrom, providers, accounts: [...imported.values()], pending: [...pending.values()].map(p=>({consent:p.consent,provider:p.provider,used:p.used})), recentError };
    else if (req.method === 'POST' && url.pathname === '/import') result = { accounts: await importAccounts() };
    else if (req.method === 'POST' && url.pathname === '/connect') {
      if (!providers.some(p=>p.id===input.provider)) throw new Error('Invalid sandbox bank');
      const state = randomBytes(24).toString('hex');
      const fields = [['customer',customer],['provider',input.provider],['return_url',`stashai://finexer-callback?state=${state}`],['expiry_date',expiryDate],['retro_date',historyFrom],['scopes[]','accounts'],['scopes[]','balance'],['scopes[]','transactions']];
      const consent = await client.request('/consents', fields);
      pending.set(state,{state,consent:consent.id,provider:input.provider,expiresAt:Date.now()+15*60000,used:false});
      result = { id:consent.id, url:consent.redirect?.consent_url };
      if (!result.url?.startsWith('https://finexer.com/')) throw new Error('Invalid hosted URL');
    } else if (req.method === 'POST' && url.pathname === '/callback') {
      const callback = new URL(input.url); const state = callback.searchParams.get('state'); const expected = pending.get(state);
      if (!expected) throw new Error('Unknown connection attempt');
      const consentId = verifyCallback(input.url, key, expected);
      if (expected.processing) throw new Error('Callback already being processed');
      expected.processing = true;
      let consent;
      try { consent = await client.request(`/consents/${consentId}`); } finally { expected.processing = false; }
      if (consent.status !== 'authorized' || (typeof consent.customer === 'object' ? consent.customer.id : consent.customer) !== customer) throw new Error('Consent not authorized for test customer');
      expected.used = true;
      result = { status: consent.status, accounts: await importAccounts(consentId) };
    } else if (req.method === 'POST' && url.pathname === '/sync') {
      const account = [...imported.values()].find(a=>a.id===input.account);
      if (!account) throw new Error('Unknown test account');
      const consent = await client.request(`/consents/${typeof account.consent === 'object' ? account.consent.id : account.consent}`);
      if (consent.status !== 'authorized') throw new Error(`Consent ${consent.status}; reconnect required`);
      result = await client.request(`/bank_accounts/${account.id}/sync`, []);
      await importAccounts();
    } else if (req.method === 'POST' && url.pathname === '/revoke') {
      // Only consents created by this lab may be revoked.
      const attempt = [...pending.values()].find(p=>p.consent===input.consent);
      if (!attempt) throw new Error('Only lab-created consent can be revoked');
      result = await client.request(`/consents/${attempt.consent}/revoke`, []);
      for (const [id,a] of imported) if (a.consent===attempt.consent) imported.delete(id);
    } else { res.statusCode=404; result={error:'Unknown test endpoint'}; }
    res.end(JSON.stringify(result));
  } catch (error) { res.statusCode = error.status || 400; recentError = {message:error.message,status:error.status,code:error.code,retryAfter:error.retryAfter}; res.end(JSON.stringify({error:recentError})); }
});
server.listen(8787,'127.0.0.1',()=>console.log('Finexer sandbox lab listening on 127.0.0.1:8787'));
process.on('SIGTERM',()=>server.close());
