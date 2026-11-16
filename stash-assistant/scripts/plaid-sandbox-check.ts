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

// Transfers mode (run 10 task 27.2): `npm run check:plaid -- transfers [--out <file>]`. Makes an Item for the dynamic test user, adds
// the six chat test payments (brain/sandboxTransfers.ts) plus six more (cash machine, card payoff, salary, ISA move, standing order to a
// person, refund), refreshes, polls /transactions/sync and prints, for each row, only the fields Stash maps: description, sign,
// transaction_code, personal_finance_category, counterparties, payment_meta, pending. Ids, tokens and account numbers are replaced or
// never printed. With --out it also writes that shape as JSON (the test fixture). Then removes the Item.
async function transfers(outFile?: string): Promise<void> {
  const cfg = plaidConfig(process.env);
  if (!cfg) throw new Error('Set PLAID_CLIENT_ID and PLAID_SECRET (the Sandbox secret).');
  if (cfg.production) throw new Error('PLAID_ENV=production: this check only runs against the sandbox.');
  const headers = { 'content-type': 'application/json', 'PLAID-CLIENT-ID': cfg.clientId, 'PLAID-SECRET': cfg.secret };
  const post = async <T>(path: string, body: Record<string, unknown>): Promise<T> => {
    const r = await fetch(`${SANDBOX}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
    const j = (await r.json()) as T & { error_code?: string; error_message?: string };
    if (!r.ok) throw new Error(`${path} ${r.status} ${j.error_code ?? ''} ${(j.error_message ?? '').slice(0, 160)}`);
    return j;
  };
  const made = await post<{ public_token: string }>('/sandbox/public_token/create', {
    institution_id: UK_TEST_BANK.id, initial_products: ['transactions'],
    options: { override_username: 'user_transactions_dynamic', override_password: 'pass_good', transactions: { days_requested: 30 } },
  });
  const access = (await post<{ access_token: string }>('/item/public_token/exchange', { public_token: made.public_token })).access_token;
  try {
    const accts = (await post<{ accounts: { account_id: string; name: string; official_name?: string | null; mask?: string | null; type: string; subtype?: string | null }[] }>('/accounts/get', { access_token: access })).accounts;
    const today = new Date().toISOString().slice(0, 10);
    const own = accts.find((a) => /sav|isa/i.test(a.name))?.name ?? 'Savings';
    const rows = [
      { amount: 50, description: `TRANSFER TO ${own}` },
      { amount: -50, description: `TRANSFER FROM ${own}` },
      { amount: 25, description: 'FASTER PAYMENT TO JAMIE SMITH' },
      { amount: -30, description: 'FASTER PAYMENT FROM ALEX JONES' },
      { amount: 40, description: 'MONZO TOPUP OWN ACCOUNT' },
      { amount: 12.5, description: 'TESCO STORES 3492' },
      { amount: 60, description: 'CASH WITHDRAWAL LINK ATM 12NOV' },
      { amount: 210.4, description: 'AMEX PAYMENT THANK YOU' },
      { amount: -1850, description: 'ACME LTD SALARY NOV' },
      { amount: 100, description: 'TRANSFER TO ISA' },
      { amount: 400, description: 'STANDING ORDER TO J SMITH RENT' },
      { amount: -19.99, description: 'REFUND ASOS.COM' },
    ].map((p) => ({ ...p, date_transacted: today, date_posted: today, iso_currency_code: 'GBP' }));
    type Row = { description: string; plaidName: string; amountSign: string; transaction_code: unknown; personal_finance_category: unknown; counterparties: unknown; payment_meta: unknown; pending: unknown; merchant_name: unknown; account: string };
    const found: Row[] = [];
    const BATCH = Number(process.env.PLAID_CHECK_BATCH ?? 4);
    const wantedAll = new Set(rows.map((r) => r.description));
    // Plaid takes at most 10 rows per create call, and (seen 16 Nov 2026) a later create call replaces the earlier custom rows, so
    // each batch is created, refreshed and read before the next.
    // On a fresh Item, rows created before Plaid's first history pull never land (seen 16 Nov 2026): wait for the history first.
    for (let i = 0; i < 20; i++) {
      const first = await post<{ added: unknown[] }>('/transactions/sync', { access_token: access, count: 1 }).catch(() => null);
      if (first && first.added.length > 0) break;
      await new Promise((r) => setTimeout(r, 5000));
    }
    for (let b = 0; b < rows.length; b += BATCH) {
      const batch = rows.slice(b, b + BATCH);
      const wanted = new Set(batch.map((r) => r.description));
      await post('/sandbox/transactions/create', { access_token: access, transactions: batch });
      await post('/transactions/refresh', { access_token: access }).catch(() => undefined);
      let got: Row[] = [];
      let all_count = 0;
      for (let i = 0; i < 30 && got.length < wanted.size; i++) {
        await new Promise((r) => setTimeout(r, 6000));
        if (i % 3 === 2) await post('/transactions/refresh', { access_token: access }).catch(() => undefined);
        const all: Record<string, unknown>[] = [];
        let cursor: string | undefined;
        for (let p = 0; p < 20; p++) {
          // A sandbox 500 now and then: try again on the next poll.
          const page = await post<{ added: Record<string, unknown>[]; modified: Record<string, unknown>[]; has_more: boolean; next_cursor: string }>('/transactions/sync', { access_token: access, count: 500, ...(cursor ? { cursor } : {}) }).catch(() => null);
          if (!page) { all.length = 0; break; }
          all.push(...page.added, ...page.modified);
          cursor = page.next_cursor;
          if (!page.has_more) break;
        }
        if (all.length === 0) continue;
        all_count = all.length;
        // Plaid may tidy `name`; match the row we sent by its original description.
        const sent = (t: Record<string, unknown>) => batch.find((r) => r.description === t.original_description || r.description === t.name);
        got = all.filter((t) => sent(t)).map((t) => ({
          description: sent(t)!.description,
          plaidName: String(t.name ?? ''),
          amountSign: Number(t.amount) > 0 ? 'out (+)' : 'in (-)',
          transaction_code: t.transaction_code ?? null,
          personal_finance_category: t.personal_finance_category ?? null,
          counterparties: Array.isArray(t.counterparties) ? (t.counterparties as Record<string, unknown>[]).map((c) => ({ name: c.name, type: c.type, confidence_level: c.confidence_level })) : null,
          payment_meta: t.payment_meta ?? null,
          pending: t.pending ?? null,
          merchant_name: t.merchant_name ?? null,
          account: String(accts.find((a) => a.account_id === t.account_id)?.subtype ?? 'unknown'),
        }));
      }
      console.log(`batch ${b / BATCH + 1}: ${got.length} of ${wanted.size} landed (${all_count} rows in the feed)`);
      found.push(...got);
    }
    const wanted = wantedAll;
    console.log(`accounts: ${accts.map((a) => `${a.type}/${a.subtype ?? '-'} name="${a.name}" official_name=${a.official_name ? 'yes' : 'no'} mask=${a.mask ? `${a.mask.length} digits` : 'none'}`).join('; ')}`);
    console.log(`rows found: ${found.length} of ${wanted.size}`);
    for (const r of found) console.log(JSON.stringify(r));
    if (outFile) {
      const { writeFileSync } = await import('node:fs');
      writeFileSync(outFile, `${JSON.stringify({ capturedOn: today, institution: UK_TEST_BANK.name, user: 'user_transactions_dynamic', accounts: accts.map((a) => ({ type: a.type, subtype: a.subtype ?? null, name: a.name, hasOfficialName: !!a.official_name, maskDigits: a.mask?.length ?? 0 })), rows: found }, null, 2)}\n`);
      console.log(`wrote ${outFile}`);
    }
  } finally {
    await post('/item/remove', { access_token: access }).catch(() => undefined);
    console.log('revoke: test Item removed at Plaid');
  }
}

const args = process.argv.slice(2);
const run = args[0] === 'transfers' ? () => transfers(args[args.indexOf('--out') + 1] && args.includes('--out') ? args[args.indexOf('--out') + 1] : undefined) : main;
run().then(() => console.log('PLAID SANDBOX CHECK PASSED'), (err: unknown) => {
  console.error(`PLAID SANDBOX CHECK FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
