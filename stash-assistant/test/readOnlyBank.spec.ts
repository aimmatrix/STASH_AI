// Security run S1.1 (P3, since 16 Nov 2026 "Stash never moves money without your approval at your bank": the bank adapters stay
// read-only and bank/plaidPayments.ts is the one named exception, with its own guard) and S1.4 (Plaid's Auth only when splits need it).
// Guard tests: each fails the moment a bank adapter could reach a payment or transfer product, or Plaid is asked for account numbers
// with SPLIT_ENABLED off. Nothing reaches the network (test/setup.ts makes the global fetch throw; every fetch here is a fake).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createPlaid, createPlaidPost, PLAID_ALLOWED_PATHS, PLAID_ALLOWED_PRODUCTS, plaidAsksForAuth, plaidConfig, plaidRequestProblem,
} from '../src/bank/plaid';
import { createPlaidPayments, PaymentError, PLAID_DELETE_PATHS, PLAID_PAYMENT_PATHS, paymentRequestProblem } from '../src/bank/plaidPayments';
import { createTrueLayer, TRUELAYER_ALLOWED_SCOPES, trueLayerReadOnlyFetch, trueLayerRequestProblem } from '../src/bank/truelayer';
import { createMono, MONO_ALLOWED_ENDPOINTS, MONO_ALLOWED_SCOPES, monoReadOnlyFetch, monoRequestProblem } from '../src/bank/mono';

const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
/**
 * THE one named exception to the read-only Plaid scans below (owner answer 192, 16 Nov 2026: the promise is now "Stash never moves money
 * without your approval at your bank"). bank/plaidPayments.ts is the only file allowed to write a payment path, name payment_initiation
 * or build a Plaid request of its own, because "send £20 to Jay" only SETS a payment up: the person approves it at their own bank. It has
 * its own guard (PLAID_PAYMENT_PATHS, paymentRequestProblem), pinned in the last describe of this file. bank/plaid.ts and its
 * PLAID_ALLOWED_PATHS / PLAID_ALLOWED_PRODUCTS are NOT loosened, and every other file is scanned exactly as strictly as before.
 */
const PAYMENTS_TS = join(SRC, 'bank', 'plaidPayments.ts');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
});
/** Source with comments removed, so a comment naming a forbidden product (to say it is forbidden) is not code. */
const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));
const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const ACCOUNT_NO = '80000000';
const SORT_CODE = '040004';
const LINK_TOKEN = String(fx('link_token_create').link_token);
const START = { token: 'tok', callbackUrl: 'https://stash.test/link/tok/back', userId: 'u_123', name: 'Sam Smith', email: 'sam@example.com', country: 'GB' as const };
const FINISH = { token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: LINK_TOKEN } };

/** Plaid's sandbox as fixtures; every call recorded. */
function fakePlaid() {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const ok = (name: string) => new Response(JSON.stringify(fx(name)), { status: 200 });
  const f = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') throw new Error('not Plaid');
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: url.pathname, body });
    switch (url.pathname) {
      case '/link/token/create': return ok('link_token_create');
      case '/link/token/get': return ok('link_token_get');
      case '/item/public_token/exchange': return ok('item_public_token_exchange');
      case '/accounts/balance/get': return ok('accounts_balance_get');
      case '/accounts/get': return ok('accounts_get');
      case '/auth/get': return ok('auth_get');
      case '/transactions/sync': return ok(body.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1');
      case '/item/remove': return ok('item_remove');
      default: return new Response('{}', { status: 404 });
    }
  });
  return { f: f as unknown as typeof fetch, spy: f, calls, paths: () => calls.map((c) => c.path) };
}

const PRODUCT_FIELDS = ['products', 'optional_products', 'required_if_supported_products', 'additional_consented_products'];

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

// ---------------------------------------------------------------------------------------------------------------------------------
describe('S1.1 Plaid: every path and product is on a named allow-list, refused before any network call otherwise', () => {
  it('PLAID_ALLOWED_PATHS is exactly the reads in use today plus the sandbox tools; nothing that moves money', () => {
    expect([...PLAID_ALLOWED_PATHS].sort()).toEqual([
      '/accounts/balance/get', '/accounts/get', '/auth/get', '/item/get', '/item/public_token/exchange', '/item/remove',
      '/link/token/create', '/link/token/get', '/sandbox/public_token/create', '/sandbox/transactions/create',
      '/transactions/refresh', '/transactions/sync',
    ]);
    for (const p of PLAID_ALLOWED_PATHS) expect(p, p).not.toMatch(/payment|transfer|signal|processor|bank_transfer/);
  });

  it('PLAID_ALLOWED_PRODUCTS is transactions, auth and balance only', () => {
    expect([...PLAID_ALLOWED_PRODUCTS].sort()).toEqual(['auth', 'balance', 'transactions']);
  });

  it('post("/transfer/create") and every other payment or transfer path throws before fetch is called', async () => {
    const spy = vi.fn(async () => new Response('{}'));
    const post = createPlaidPost(plaidConfig(KEYS), spy as unknown as typeof fetch);
    for (const path of [
      '/transfer/create', '/transfer/authorization/create', '/payment_initiation/payment/create', '/payment_initiation/recipient/create',
      '/bank_transfer/create', '/signal/evaluate', '/processor/token/create', '/processor/stripe/bank_account_token/create',
      '/transfer/intent/create', '/link/token/create/extra', '/LINK/TOKEN/CREATE', '', '/',
    ]) {
      await expect(post(path, { access_token: 'x' }), path).rejects.toThrow('Plaid path not allowed');
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('a link request naming payment_initiation (or any product off the list, in any of the four fields) throws before fetch', async () => {
    const spy = vi.fn(async () => new Response('{}'));
    const post = createPlaidPost(plaidConfig(KEYS), spy as unknown as typeof fetch);
    for (const field of PRODUCT_FIELDS) {
      for (const bad of ['payment_initiation', 'transfer', 'signal', 'identity', 'investments', 'liabilities', 'income_verification']) {
        await expect(post('/link/token/create', { products: ['transactions'], [field]: field === 'products' ? [bad] : ['transactions', bad] }), `${field} ${bad}`)
          .rejects.toThrow('Plaid product not allowed');
      }
      await expect(post('/link/token/create', { [field]: 'transactions' })).rejects.toThrow('Plaid product list not allowed');
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('the link request the adapter really sends holds only allowed products, splits on or off; adding payment_initiation is refused', async () => {
    for (const split of [undefined, '1']) {
      const plaid = fakePlaid();
      await createPlaid(plaidConfig(KEYS), plaid.f, { env: { SPLIT_ENABLED: split } }).start(START);
      const body = plaid.calls[0].body;
      expect(plaid.calls[0].path).toBe('/link/token/create');
      for (const field of PRODUCT_FIELDS) {
        for (const p of (body[field] as string[] | undefined) ?? []) expect(PLAID_ALLOWED_PRODUCTS.has(p), `${field} ${p}`).toBe(true);
      }
      expect(plaidRequestProblem('/link/token/create', body)).toBeNull();
      // The brief's own check: the same body with payment_initiation added is refused by the adapter's own guard.
      expect(plaidRequestProblem('/link/token/create', { ...body, products: [...(body.products as string[]), 'payment_initiation'] })).toBe('Plaid product not allowed');
      expect(plaidRequestProblem('/link/token/create', { ...body, additional_consented_products: ['payment_initiation'] })).toBe('Plaid product not allowed');
    }
  });

  it('a whole link and sync through the adapter calls only allowed paths', async () => {
    const plaid = fakePlaid();
    const p = createPlaid(plaidConfig(KEYS), plaid.f, { env: { SPLIT_ENABLED: '1' }, sleep: async () => {} });
    await p.start(START);
    const linked = await p.finish(FINISH);
    await p.sync({ credential: linked.credential!, accounts: linked.accounts, from: '2026-01-01', to: '2026-12-31', ownNames: linked.ownNames ?? [], tz: 'Europe/London', balances: true } as never);
    await p.revoke!(linked.credential!);
    expect(plaid.paths().length).toBeGreaterThan(5);
    for (const path of plaid.paths()) expect(PLAID_ALLOWED_PATHS.has(path), path).toBe(true);
  });

  it('every Plaid path written in src/ and scripts/ is on PLAID_ALLOWED_PATHS (a static scan)', () => {
    const scanned = [...files(SRC), ...files(join(ROOT, 'scripts'))].filter((f) => f !== PAYMENTS_TS).filter((f) => /plaid/i.test(readFileSync(f, 'utf8')));
    const found = new Map<string, string>();
    for (const f of scanned) {
      const src = code(f);
      // post('/x', ...), post<T>('/x', ...), `${SANDBOX}/x` and plaid.com addresses written out in full.
      // Not Fastify's own `app.post('/pay/:token/test', ...)` route registrations (server/linkRoutes.ts mentions Plaid in a comment since
      // send money's /send/back page): those are this server's addresses, not Plaid's. Any other `.post(` still counts.
      for (const m of src.matchAll(/(?<!\bapp\.)\bpost\s*(?:<[^()]*?>)?\(\s*['"`](\/[^'"`$]*)['"`]/g)) found.set(m[1], f);
      for (const m of src.matchAll(/`\$\{(?:SANDBOX|PLAID[A-Z_]*)\}(\/[^`$]*)`/g)) found.set(m[1], f);
      for (const m of src.matchAll(/plaid\.com(\/[a-z_/]+)/g)) found.set(m[1], f);
    }
    // The scan must see the paths it is meant to: a regex that silently matches nothing proves nothing.
    for (const p of ['/link/token/create', '/link/token/get', '/item/public_token/exchange', '/transactions/sync', '/item/remove', '/sandbox/transactions/create']) {
      expect(found.has(p), `scan found ${p}`).toBe(true);
    }
    const off = [...found].filter(([p]) => !PLAID_ALLOWED_PATHS.has(p)).map(([p, f]) => `${f.slice(ROOT.length + 1)}: ${p}`);
    expect(off).toEqual([]);
  });

  // Security run S1 fix: brain/sandboxTransfers.ts had its own Plaid post; every Plaid call in src/ now goes through createPlaidPost.
  it('no file in src/ but bank/plaid.ts (and the named payments exception) writes a Plaid address or builds its own Plaid request (a static scan)', () => {
    const plaidTs = join(SRC, 'bank', 'plaid.ts');
    const own = files(SRC).filter((f) => f !== plaidTs && f !== PAYMENTS_TS).filter((f) => {
      const src = code(f);
      return /plaid\.com/i.test(src) || /['"`]PLAID-(?:CLIENT-ID|SECRET)['"`]/.test(src);
    }).map((f) => f.slice(ROOT.length + 1));
    expect(own).toEqual([]);
    // The scan sees what it is meant to: plaid.ts itself holds both.
    expect(code(plaidTs)).toMatch(/plaid\.com/);
    expect(code(plaidTs)).toMatch(/'PLAID-SECRET'/);
    // The exception is exactly one existing file, and it is the only other one that holds a Plaid request of its own.
    expect(files(SRC)).toContain(PAYMENTS_TS);
    expect(code(PAYMENTS_TS)).toMatch(/'PLAID-SECRET'/);
    // sandboxTransfers posts through the guard.
    expect(code(join(SRC, 'brain', 'sandboxTransfers.ts'))).toMatch(/\bcreatePlaidPost\(/);
  });

  it('sandbox transfers go through the guard at run time: a path taken off PLAID_ALLOWED_PATHS is refused before fetch', async () => {
    const { sandboxTransfersTurn } = await import('../src/brain/sandboxTransfers');
    const { createVault, KEY_ENV } = await import('../src/bank/vault');
    const { TEST_KEY } = await import('./support/fakeBank');
    const { createClock } = await import('../src/clock');
    const { createStore } = await import('../src/store/store');
    const run = async () => {
      const vault = createVault({ [KEY_ENV]: TEST_KEY });
      const clock = createClock('2026-11-16T12:00:00Z');
      const deps = { store: createStore(), clock, log: () => {}, bank: { providers: {}, vault } } as never;
      const state = {
        profile: { userId: 'u1', phone: '+447700900123', name: 'Sam' }, txns: [],
        bank: { provider: 'plaid', credential: vault.seal('access-sandbox-1', 'u1'), accounts: [{ id: 'a', type: 'TRANSACTION', name: 'Checking' }], ownNames: ['Checking'], status: 'ok', institution: 'Royal Bank of Plaid' },
      } as never;
      const hosts: string[] = [];
      const f = vi.fn(async (input: RequestInfo | URL) => { const u = new URL(String(input)); hosts.push(`${u.host}${u.pathname}`); return new Response('{}', { status: 200 }); });
      const said: string[] = [];
      await sandboxTransfersTurn(state, 'sandbox transfers', {
        deps, userId: 'u1', now: clock.now(), say: async (t) => { said.push(t); }, env: { ...KEYS, PLAID_SANDBOX_TOOLS: '1' }, fetch: f as unknown as typeof fetch, onBackground: () => {},
      });
      return { hosts, said, f };
    };
    // As built: both calls are on the list and reach Plaid's sandbox.
    const ok = await run();
    expect(ok.hosts).toEqual(['sandbox.plaid.com/sandbox/transactions/create', 'sandbox.plaid.com/transactions/refresh']);
    // Take the create path off the list: the guard refuses it before fetch, so nothing reaches the network.
    const paths = PLAID_ALLOWED_PATHS as Set<string>;
    paths.delete('/sandbox/transactions/create');
    try {
      const refused = await run();
      expect(refused.f).not.toHaveBeenCalled();
      expect(refused.said[0]).toMatch(/wouldn't add test payments/);
    } finally {
      paths.add('/sandbox/transactions/create');
    }
    expect(PLAID_ALLOWED_PATHS.has('/sandbox/transactions/create')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('S1.1 TrueLayer: read scopes only, Data API reads only', () => {
  const cfg = { clientId: 'sandbox-x', clientSecret: 's', redirectUri: 'https://stash.test/callback', live: false };

  it('TRUELAYER_ALLOWED_SCOPES is the six read scopes asked for today, none payments or mandates', () => {
    expect(TRUELAYER_ALLOWED_SCOPES).toEqual(['info', 'accounts', 'balance', 'cards', 'transactions', 'offline_access']);
    for (const s of TRUELAYER_ALLOWED_SCOPES) expect(s).not.toMatch(/^(payments|mandates)/);
  });

  it('the bank login link asks only for allowed scopes, live and sandbox', async () => {
    for (const live of [false, true]) {
      const { url } = await createTrueLayer({ ...cfg, live }, (async () => { throw new Error('no call expected'); }) as typeof fetch).start({ ...START });
      const scopes = (new URL(url).searchParams.get('scope') ?? '').split(' ');
      expect(scopes.length).toBeGreaterThan(0);
      for (const s of scopes) expect(TRUELAYER_ALLOWED_SCOPES, s).toContain(s);
    }
  });

  it('allows only the token exchange, the credential delete and GET Data API reads', () => {
    for (const host of ['truelayer.com', 'truelayer-sandbox.com']) {
      expect(trueLayerRequestProblem(`https://auth.${host}/connect/token`, 'POST')).toBeNull();
      expect(trueLayerRequestProblem(`https://auth.${host}/api/delete`, 'DELETE')).toBeNull();
      expect(trueLayerRequestProblem(`https://api.${host}/data/v1/accounts`)).toBeNull();
      expect(trueLayerRequestProblem(`https://api.${host}/data/v1/cards/c1/transactions/pending`)).toBeNull();
      for (const [u, m] of [
        [`https://api.${host}/v3/payments`, 'POST'], [`https://api.${host}/v3/mandates`, 'POST'],
        [`https://api.${host}/single-immediate-payments`, 'POST'], [`https://api.${host}/v3/payouts`, 'POST'],
        [`https://api.${host}/data/v1/payments`, 'GET'], [`https://api.${host}/data/v1/accounts`, 'POST'],
        [`https://auth.${host}/connect/token`, 'GET'], [`https://payments.${host}/x`, 'POST'], ['https://evil.example/data/v1/accounts', 'GET'],
      ] as const) expect(trueLayerRequestProblem(u, m), `${m} ${u}`).not.toBeNull();
    }
  });

  it('a refused address throws before the real fetch is called', async () => {
    const spy = vi.fn(async () => new Response('{}'));
    const f = trueLayerReadOnlyFetch(spy as unknown as typeof fetch);
    await expect(f('https://api.truelayer.com/v3/payments', { method: 'POST' })).rejects.toThrow('TrueLayer path not allowed');
    await expect(f(new URL('https://api.truelayer-sandbox.com/v3/mandates'), { method: 'POST' })).rejects.toThrow('TrueLayer path not allowed');
    expect(spy).not.toHaveBeenCalled();
    await f('https://api.truelayer-sandbox.com/data/v1/accounts');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('no file in src/ that talks to TrueLayer builds a payments, mandates or payouts address', () => {
    const off = files(SRC).filter((f) => /truelayer\.com|truelayer-sandbox\.com/.test(code(f))
      && /['"`/](v\d+\/)?(payments|mandates|payouts|single-immediate-payments)(\/[^'"`\s]*)?['"`]/.test(code(f)))
      .map((f) => f.slice(SRC.length + 1));
    expect(off).toEqual([]);
    expect(files(SRC).some((f) => f.endsWith('truelayer.ts'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('S1.1 Mono: read endpoints and the link only', () => {
  const API = 'https://api.withmono.com';

  it('MONO_ALLOWED_ENDPOINTS is the six calls the adapter makes; the only scope is auth (account linking)', () => {
    expect(MONO_ALLOWED_ENDPOINTS.map((e) => `${e.method} ${e.path.source}`)).toEqual([
      'POST ^\\/v2\\/accounts\\/initiate$', 'POST ^\\/v2\\/accounts\\/auth$', 'GET ^\\/v2\\/accounts$', 'GET ^\\/v2\\/accounts\\/[^/]+$',
      'GET ^\\/v2\\/accounts\\/[^/]+\\/transactions$', 'POST ^\\/v2\\/accounts\\/[^/]+\\/unlink$',
    ]);
    expect(MONO_ALLOWED_SCOPES).toEqual(['auth']);
  });

  it('allows today\'s calls and refuses payments, direct debits, mandates, other hosts and other methods', () => {
    expect(monoRequestProblem(`${API}/v2/accounts/initiate`, 'POST', JSON.stringify({ scope: 'auth' }))).toBeNull();
    expect(monoRequestProblem(`${API}/v2/accounts/auth`, 'POST', JSON.stringify({ code: 'c' }))).toBeNull();
    expect(monoRequestProblem(`${API}/v2/accounts`)).toBeNull();
    expect(monoRequestProblem(`${API}/v2/accounts/5f1a2b3c4d5e6f7a8b9c0d1e`)).toBeNull();
    expect(monoRequestProblem(`${API}/v2/accounts/5f1a/transactions?start=01-01-2026&end=02-01-2026&paginate=true`)).toBeNull();
    expect(monoRequestProblem(`${API}/v2/accounts/5f1a/unlink`, 'POST')).toBeNull();
    for (const [u, m, b] of [
      [`${API}/v2/accounts/initiate`, 'POST', JSON.stringify({ scope: 'payments' })],
      [`${API}/v2/accounts/initiate`, 'POST', JSON.stringify({})],
      [`${API}/v2/payments/initiate`, 'POST', undefined], [`${API}/v1/payments/initiate`, 'POST', undefined],
      [`${API}/v3/payments/mandates`, 'POST', undefined], [`${API}/v2/direct-debit/mandates`, 'POST', undefined],
      [`${API}/v2/accounts/5f1a/unlink`, 'GET', undefined], [`${API}/v2/accounts/5f1a`, 'DELETE', undefined],
      [`${API}/v2/accounts/5f1a/identity/extra`, 'GET', undefined], ['https://evil.example/v2/accounts', 'GET', undefined],
    ] as const) expect(monoRequestProblem(u, m, b), `${m} ${u}`).not.toBeNull();
  });

  it('a refused call throws before the real fetch is called; the adapter\'s own start passes', async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ data: { mono_url: 'https://connect.mono.co/x' } })));
    const f = monoReadOnlyFetch(spy as unknown as typeof fetch);
    await expect(f(`${API}/v2/payments/initiate`, { method: 'POST', body: '{}' })).rejects.toThrow('Mono path not allowed');
    await expect(f(`${API}/v2/accounts/initiate`, { method: 'POST', body: JSON.stringify({ scope: 'payments' }) })).rejects.toThrow('Mono scope not allowed');
    expect(spy).not.toHaveBeenCalled();
    await createMono({ secretKey: 'test_sk_x', live: false }, spy as unknown as typeof fetch).start({ ...START, country: 'NG' });
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('S1.1 no file in src/ builds a URL or body for a provider\'s payment API (static scan)', () => {
  const BANNED: [string, RegExp][] = [
    ['Plaid payment / transfer / signal / processor path', /['"`/](payment_initiation|bank_transfer|transfer|signal|processor|beacon|wallet)\/[a-z_]+(\/[a-z_]+)*['"`]/],
    ['Plaid money product name as a string', /['"`](payment_initiation|bank_transfer|transfer_ui|signal|processor_token)['"`]/],
    ['TrueLayer Payments API', /\/(single-immediate-payments|v3\/payments|v3\/mandates|v3\/payouts|payouts)\b/],
    ['Mono DirectPay / payments / direct debit', /\/v\d\/(payments|direct-?debits?|mandates|directpay)\b/],
  ];

  it('nothing in src/ matches any banned provider payment pattern (comments excluded)', () => {
    const hits: string[] = [];
    for (const f of files(SRC)) {
      const src = code(f);
      // The named exception is exempt from the Plaid row ONLY: TrueLayer and Mono payment patterns are still refused in it.
      for (const [name, re] of BANNED) if (!(f === PAYMENTS_TS && name.startsWith('Plaid')) && re.test(src)) hits.push(`${f.slice(SRC.length + 1)}: ${name}`);
    }
    expect(hits).toEqual([]);
  });

  it('the exception is real and narrow: plaidPayments.ts does match the Plaid rows, and no TrueLayer or Mono payment pattern', () => {
    const src = code(PAYMENTS_TS);
    expect(BANNED.filter(([name, re]) => name.startsWith('Plaid') && re.test(src)).length).toBeGreaterThan(0);
    expect(BANNED.filter(([name, re]) => !name.startsWith('Plaid') && re.test(src)).map(([name]) => name)).toEqual([]);
  });

  it('the scan really catches each pattern (so an empty result means something)', () => {
    const samples = [
      "post('/transfer/create', {})", "post('/payment_initiation/payment/create', {})", "products: ['payment_initiation']",
      "`${apiBase}/v3/payments`", "`${API}/v2/payments/initiate`", "'/processor/token/create'",
    ];
    for (const s of samples) expect(BANNED.some(([, re]) => re.test(s)), s).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('S1.4 Plaid Auth (account numbers) only with SPLIT_ENABLED=1', () => {
  /** The link body before S1.4, key for key (run8Plaid.spec.ts pins the same fields): what SPLIT_ENABLED=1 must still send. */
  const base = (userId: string) => JSON.stringify({
    client_name: 'Stash', language: 'en', country_codes: ['GB'],
    user: { client_user_id: userId },
    products: ['transactions'],
    required_if_supported_products: ['auth'],
    transactions: { days_requested: 365 },
    hosted_link: { completion_redirect_uri: START.callbackUrl },
  });
  const startBody = async (env?: Record<string, string | undefined>) => {
    const plaid = fakePlaid();
    await createPlaid(plaidConfig(KEYS), plaid.f, env ? { env } : {}).start(START);
    return plaid.calls[0].body;
  };

  it('plaidAsksForAuth follows SPLIT_ENABLED exactly (only the value 1)', () => {
    for (const v of [undefined, '', '0', 'true', 'yes', ' 1', '1 ']) expect(plaidAsksForAuth({ SPLIT_ENABLED: v }), String(v)).toBe(false);
    expect(plaidAsksForAuth({ SPLIT_ENABLED: '1' })).toBe(true);
  });

  it('splits off: the link body has transactions only and no auth anywhere', async () => {
    for (const v of [undefined, '0', 'true']) {
      const body = await startBody({ SPLIT_ENABLED: v });
      expect(body.products).toEqual(['transactions']);
      expect(body).not.toHaveProperty('required_if_supported_products');
      expect(body).not.toHaveProperty('optional_products');
      expect(body).not.toHaveProperty('additional_consented_products');
      expect(JSON.stringify(body)).not.toMatch(/auth/i);
    }
  });

  it('splits on: the link body is byte-identical to the base', async () => {
    const body = await startBody({ SPLIT_ENABLED: '1' });
    const id = (body.user as { client_user_id: string }).client_user_id;
    expect(JSON.stringify(body)).toBe(base(id));
  });

  it('reads process.env when no env is given (as bank/state.ts does for the payee offer)', async () => {
    expect(JSON.stringify(await startBody())).not.toMatch(/auth/i);
    vi.stubEnv('SPLIT_ENABLED', '1');
    const body = await startBody();
    expect(JSON.stringify(body)).toBe(base((body.user as { client_user_id: string }).client_user_id));
  });

  it('splits off: finish never calls /auth/get and no sort code or account number is read', async () => {
    const plaid = fakePlaid();
    const linked = await createPlaid(plaidConfig(KEYS), plaid.f, { env: {}, sleep: async () => {} }).finish(FINISH);
    expect(plaid.paths()).not.toContain('/auth/get');
    expect(plaid.paths()).toEqual(['/link/token/get', '/item/public_token/exchange', '/accounts/balance/get', '/transactions/sync', '/transactions/sync']);
    expect(linked.accounts.some((a) => a.own)).toBe(false);
    const all = JSON.stringify(linked);
    expect(all).not.toContain(ACCOUNT_NO);
    expect(all).not.toContain(SORT_CODE);
  });

  it('splits on: finish reads Auth as before (the sort code and number for the payee offer)', async () => {
    const plaid = fakePlaid();
    const linked = await createPlaid(plaidConfig(KEYS), plaid.f, { env: { SPLIT_ENABLED: '1' }, sleep: async () => {} }).finish(FINISH);
    expect(plaid.paths()).toEqual(['/link/token/get', '/item/public_token/exchange', '/accounts/balance/get', '/auth/get', '/transactions/sync', '/transactions/sync']);
    expect(linked.accounts.find((a) => a.own)?.own).toEqual({ sortCode: SORT_CODE, accountNumber: ACCOUNT_NO });
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Owner answer 192 (16 Nov 2026): sending money is allowed, and the promise is "Stash never moves money without your approval at your
// bank". The design pinned here: bank/plaid.ts stays read-only (its two lists are pinned above and gain nothing); bank/plaidPayments.ts
// is the ONE file that may build payment requests, and it refuses every call before the network unless SEND_MONEY_ENABLED is exactly '1'.
describe('S1.1 the one named payments exception (bank/plaidPayments.ts): its own guard, pinned', () => {
  const CFG = { clientId: 'c', secret: 's', production: false };
  /** A body that would pass the product check for every path (only /link/token/create looks at it). */
  const bodyFor = (path: string): Record<string, unknown> => (path === '/link/token/create' ? { products: ['payment_initiation'] } : {});
  const OFF: [string, Record<string, string | undefined>][] = [
    ['unset', {}], ['"0"', { SEND_MONEY_ENABLED: '0' }], ['"true"', { SEND_MONEY_ENABLED: 'true' }], ['" 1"', { SEND_MONEY_ENABLED: ' 1' }],
    ['"1 "', { SEND_MONEY_ENABLED: '1 ' }], ['""', { SEND_MONEY_ENABLED: '' }], ['"yes"', { SEND_MONEY_ENABLED: 'yes' }],
  ];
  const ON = { SEND_MONEY_ENABLED: '1' };

  it('PLAID_PAYMENT_PATHS is exactly the six calls send money makes, and bank/plaid.ts\'s own lists did not gain any of the payment ones', () => {
    expect([...PLAID_PAYMENT_PATHS].sort()).toEqual([
      '/link/token/create', '/payment_initiation/payment/create', '/payment_initiation/payment/get',
      '/payment_initiation/recipient/create', '/user/create', '/user/update',
    ]);
    // The read-only adapter keeps its own, separate allow-list: only the shared link-token path appears on both, and no payment path
    // or product is on the read-only side (the lists are pinned exactly in the first describe of this file).
    expect([...PLAID_PAYMENT_PATHS].filter((p) => PLAID_ALLOWED_PATHS.has(p))).toEqual(['/link/token/create']);
    expect(PLAID_ALLOWED_PRODUCTS.has('payment_initiation')).toBe(false);
    for (const p of PLAID_PAYMENT_PATHS) if (p !== '/link/token/create') expect(plaidRequestProblem(p, {}), p).toMatch(/not allowed/);
    expect(plaidRequestProblem('/link/token/create', { products: ['payment_initiation'] })).toMatch(/product/);
  });

  it.each(OFF)('SEND_MONEY_ENABLED %s: every path in PLAID_PAYMENT_PATHS is refused before fetch is called', async (_label, env) => {
    for (const path of PLAID_PAYMENT_PATHS) expect(paymentRequestProblem(path, bodyFor(path), env), path).toBe('sending money is switched off');
    const spy = vi.fn(async () => new Response('{}'));
    const api = createPlaidPayments(CFG, spy as unknown as typeof fetch, env);
    const calls: (() => Promise<unknown>)[] = [
      () => api.user({ userId: 'u_1', givenName: 'Sam', phone: '+447700900123' }),
      () => api.createRecipient({ name: 'Jay Smith', sortCode: '404784', accountNumber: '31927729' }),
      () => api.createPayment({ recipientId: 'r', reference: 'x', amountMinor: 2000, plaidUserId: 'usr' }),
      () => api.approvalLink({ paymentId: 'p', plaidUserId: 'usr', completionUrl: 'https://stash.test/send/back' }),
      () => api.paymentStatus('p'),
    ];
    for (const call of calls) await expect(call()).rejects.toThrow(/REFUSED/);
    expect(spy).not.toHaveBeenCalled();
  });

  it('with no env given it reads process.env: unset it refuses, and fetch is not called', async () => {
    vi.stubEnv('SEND_MONEY_ENABLED', undefined as unknown as string);
    const spy = vi.fn(async () => new Response('{}'));
    const api = createPlaidPayments(CFG, spy as unknown as typeof fetch);
    await expect(api.paymentStatus('p')).rejects.toBeInstanceOf(PaymentError);
    expect(spy).not.toHaveBeenCalled();
  });

  it('SEND_MONEY_ENABLED "1": exactly the paths in PLAID_PAYMENT_PATHS pass; any other path is refused (case, extra segments, neighbours)', () => {
    for (const path of PLAID_PAYMENT_PATHS) expect(paymentRequestProblem(path, bodyFor(path), ON), path).toBeNull();
    for (const path of [
      '/transfer/create', '/transfer/authorization/create', '/bank_transfer/create', '/signal/evaluate', '/processor/token/create',
      '/payment_initiation/payment/reverse', '/payment_initiation/payment/list', '/payment_initiation/consent/create',
      '/payment_initiation/payment/token/create', '/transactions/sync', '/item/remove', '/link/token/get', '/item/public_token/exchange',
      '/accounts/get', '/auth/get', '/sandbox/transactions/create', '/user/remove', '/link/token/create/extra', '/LINK/TOKEN/CREATE',
      '/payment_initiation/PAYMENT/create', '/user/create/', ' /user/create', '', '/',
    ]) expect(paymentRequestProblem(path, bodyFor(path), ON), path || '(empty)').toBe('Plaid path not allowed');
  });

  it('a link token request here may name payment_initiation and nothing else (no read product, no second product, no other field)', () => {
    for (const products of [undefined, 'payment_initiation', [], ['transactions'], ['auth'], ['balance'], ['transfer'], ['payment_initiation', 'transactions'],
      ['payment_initiation', 'payment_initiation'], ['transactions', 'payment_initiation'], ['Payment_Initiation'], [null], [['payment_initiation']]]) {
      expect(paymentRequestProblem('/link/token/create', { products }, ON), JSON.stringify(products)).toBe('Plaid product not allowed');
    }
    expect(paymentRequestProblem('/link/token/create', {}, ON)).toBe('Plaid product not allowed');
    expect(paymentRequestProblem('/link/token/create', { products: ['payment_initiation'] }, ON)).toBeNull();
  });

  it('the link token request approvalLink really sends names payment_initiation as its only product, in every product field, and the others are refused', async () => {
    const bodies: Record<string, unknown>[] = [];
    const f = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      return new Response(JSON.stringify({ hosted_link_url: 'https://secure.plaid.com/hl/abc' }), { status: 200 });
    });
    const api = createPlaidPayments(CFG, f as unknown as typeof fetch, ON);
    await expect(api.approvalLink({ paymentId: 'p', plaidUserId: 'usr', completionUrl: 'https://stash.test/send/back' })).resolves.toMatch(/^https:\/\//);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]!.products).toEqual(['payment_initiation']);
    for (const field of PRODUCT_FIELDS) if (field !== 'products') expect(bodies[0]![field], field).toBeUndefined();
  });

  it('every request the helper really makes (switch on) goes to a path on PLAID_PAYMENT_PATHS, and uses all of them', async () => {
    const paths: string[] = [];
    const f = vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      return new Response(JSON.stringify({ user_id: 'usr', recipient_id: 'r', payment_id: 'p', status: 'PAYMENT_STATUS_INITIATED', hosted_link_url: 'https://secure.plaid.com/hl/abc' }), { status: 200 });
    });
    const api = createPlaidPayments(CFG, f as unknown as typeof fetch, ON);
    await api.user({ userId: 'u_1', givenName: 'Sam', phone: '+447700900123' });
    await api.createRecipient({ name: 'Jay Smith', sortCode: '404784', accountNumber: '31927729' });
    await api.createPayment({ recipientId: 'r', reference: 'x', amountMinor: 2000, plaidUserId: 'usr' });
    await api.approvalLink({ paymentId: 'p', plaidUserId: 'usr', completionUrl: 'https://stash.test/send/back' });
    await api.paymentStatus('p');
    expect(new Set(paths)).toEqual(PLAID_PAYMENT_PATHS);
  });

  it('the paths written in plaidPayments.ts are exactly PLAID_PAYMENT_PATHS plus the delete path\'s /user/remove (a static scan of the one exception)', () => {
    const src = code(PAYMENTS_TS);
    const written = new Set<string>();
    for (const m of src.matchAll(/\bpost\s*(?:<[^()]*?>)?\(\s*['"`](\/[^'"`$]*)['"`]/g)) written.add(m[1]!);
    expect(written.size).toBeGreaterThan(0);
    // Hardening R6 (DAT-6), added deliberately: "delete my data" removes the person's Plaid user with /user/remove (after a /user/create
    // lookup by client_user_id only). It is on PLAID_DELETE_PATHS, its own list with its own guard, and NEVER on PLAID_PAYMENT_PATHS.
    expect([...PLAID_DELETE_PATHS].sort()).toEqual(['/user/create', '/user/remove']);
    expect(PLAID_PAYMENT_PATHS.has('/user/remove')).toBe(false);
    expect(paymentRequestProblem('/user/remove', {}, ON)).toBe('Plaid path not allowed');
    for (const p of written) expect(PLAID_PAYMENT_PATHS.has(p) || PLAID_DELETE_PATHS.has(p), p).toBe(true);
    expect([...written].filter((p) => !PLAID_PAYMENT_PATHS.has(p))).toEqual(['/user/remove']);
    // The set itself lists them as literals; every one is written somewhere in the file's calls.
    for (const p of PLAID_PAYMENT_PATHS) expect(written.has(p), p).toBe(true);
  });

  // The request helper is not exported for general use: only the send-money turn may ask for it. A new importer must be added here on
  // purpose, with a reason, in the same change that adds it.
  // Hardening R6 (DAT-6): src/brain/stop.ts imports removePlaidUser ONLY (the delete path's /user/remove; it builds no payment).
  const PAYMENT_HELPER_IMPORTERS = ['src/brain/sendMoneyTurn.ts', 'src/brain/stop.ts'];
  it('no file in src/ or scripts/ other than plaidPayments.ts itself imports its request helper except ' + PAYMENT_HELPER_IMPORTERS.join(', '), () => {
    const users = [...files(SRC), ...files(join(ROOT, 'scripts'))]
      .filter((f) => f !== PAYMENTS_TS)
      .filter((f) => /\bplaidPayments\b|\bcreatePlaidPayments\b/.test(code(f)))
      .map((f) => f.slice(ROOT.length + 1))
      .sort();
    expect(users).toEqual(PAYMENT_HELPER_IMPORTERS);
    // The scan sees what it is meant to: the one allowed importer really imports it.
    expect(code(join(SRC, 'brain', 'sendMoneyTurn.ts'))).toMatch(/from '\.\.\/bank\/plaidPayments'/);
    // stop.ts takes the delete helper and the error type only, never the payment helper.
    const stopSrc = code(join(SRC, 'brain', 'stop.ts'));
    expect(stopSrc).toMatch(/import \{ PaymentError, removePlaidUser \} from '\.\.\/bank\/plaidPayments'/);
    expect(stopSrc).not.toMatch(/createPlaidPayments/);
  });

  it('TrueLayer and Mono are untouched by send money: no payments helper or payment path in their adapters, and their allow-lists still pin the same reads', () => {
    for (const f of ['truelayer.ts', 'mono.ts']) {
      const src = code(join(SRC, 'bank', f));
      expect(src, f).not.toMatch(/plaidPayments|createPlaidPayments|payment_initiation|SEND_MONEY/);
    }
    expect([...TRUELAYER_ALLOWED_SCOPES].some((x) => /payment|mandate|payout/i.test(x))).toBe(false);
    expect([...MONO_ALLOWED_SCOPES].every((x) => x === 'auth')).toBe(true);
    for (const e of MONO_ALLOWED_ENDPOINTS as Iterable<string>) expect(String(e)).not.toMatch(/payment|mandate|directpay|debit/i);
  });
});
