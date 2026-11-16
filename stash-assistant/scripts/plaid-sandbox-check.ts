// Plaid sandbox check: runs the real Plaid provider (src/bank/plaid.ts) against Plaid's SANDBOX with the keys in the environment.
// Run: PLAID_CLIENT_ID=... PLAID_SECRET=... npm run check:plaid   (or `railway run -s STASH_AI npm run check:plaid`)
//
// It starts a Hosted Link (GB, as the chat link does), makes a test Item at Royal Bank of Plaid (ins_117650, Plaid's UK test bank,
// non-OAuth), finishes the link (exchange, accounts, sort code, history), syncs and then removes the Item. The one call it cannot make
// for real is /link/token/get: nobody clicks through Hosted Link here, so that answer is a finished session holding the sandbox
// public token. Prints counts only, never a key, token or account number. Refuses PLAID_ENV=production.
import { createPlaid, plaidConfig } from '../src/bank/plaid';

const SANDBOX = 'https://sandbox.plaid.com';
const UK_TEST_BANK = { id: 'ins_117650', name: 'Royal Bank of Plaid' };

async function main(): Promise<void> {
  const cfg = plaidConfig(process.env);
  if (!cfg) throw new Error('Set PLAID_CLIENT_ID and PLAID_SECRET (the Sandbox secret).');
  if (cfg.production) throw new Error('PLAID_ENV=production: this check only runs against the sandbox.');

  const headers = { 'content-type': 'application/json', 'PLAID-CLIENT-ID': cfg.clientId, 'PLAID-SECRET': cfg.secret };
  let publicToken = '';
  const f: typeof fetch = async (input, init) => {
    if (String(input) === `${SANDBOX}/link/token/get`) {
      const session = { finished_at: new Date().toISOString(), results: { item_add_results: [{ public_token: publicToken, institution: { name: UK_TEST_BANK.name } }] } };
      return new Response(JSON.stringify({ link_sessions: [session] }), { status: 200 });
    }
    return fetch(input, init);
  };
  const plaid = createPlaid(cfg, f, { sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 4000))), pollTries: 8 });

  const base = process.env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || 'https://stash.example.test';
  const started = await plaid.start({ token: 'check', callbackUrl: `${base}/link/check/back`, userId: 'plaid-sandbox-check', name: 'Check', country: 'GB' });
  console.log(`start: hosted link ${started.url.startsWith('https://') ? 'ok' : 'MISSING'}, link_token ${started.meta?.link_token ? 'kept' : 'MISSING'}`);

  const made = await fetch(`${SANDBOX}/sandbox/public_token/create`, {
    method: 'POST', headers,
    body: JSON.stringify({ institution_id: UK_TEST_BANK.id, initial_products: ['transactions'], options: { transactions: { days_requested: 365 } } }),
  });
  const madeBody = (await made.json()) as { public_token?: string; error_code?: string };
  if (!made.ok || !madeBody.public_token) throw new Error(`sandbox item not made (${made.status} ${madeBody.error_code ?? ''})`);
  publicToken = madeBody.public_token;

  const linked = await plaid.finish({ token: 'check', callbackUrl: `${base}/link/check/back`, query: {}, meta: started.meta, tz: 'Europe/London' });
  const credential = linked.credential;
  if (!credential || !plaid.sync || !plaid.revoke) throw new Error('finish gave no access token, or the provider cannot sync or revoke');
  const { sync, revoke } = plaid;
  try {
    const used = linked.accounts.filter((a) => a.used);
    console.log(`finish: ${linked.institution}, ${linked.accounts.length} accounts (${used.length} feed the budget, ${linked.accounts.filter((a) => a.own).length} with a sort code), ${linked.txns.length} payments`);
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
    const synced = await sync({ credential, accounts: linked.accounts, ownNames: linked.ownNames ?? [], from, to, tz: 'Europe/London' });
    console.log(`sync: ${synced.txns.length} payments in the last 90 days, pending list complete: ${synced.pendingComplete}`);
  } finally {
    await revoke(credential);
    console.log('revoke: test Item removed at Plaid');
  }
}

main().then(() => console.log('PLAID SANDBOX CHECK PASSED'), (err: unknown) => {
  console.error(`PLAID SANDBOX CHECK FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
