// Hardening phase B: the send-money world of test/sendMoney.spec.ts (the real router, a fake Plaid fetch, nothing on the network), shared
// by the phase B specs. A copy, so the older specs stay exactly as they were.
import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import { createStore } from '../../src/store/store';
import { createClock, localAt } from '../../src/clock';
import { createRecordingSender } from '../../src/transport/outbox';
import { onboardUser } from '../../src/brain/onboard';
import { completeLink } from '../../src/brain/linking';
import { handleInbound } from '../../src/brain/router';
import { FakeLlm } from '../../src/brain/llm';
import { createProviders } from '../../src/bank';
import { createVault, KEY_ENV } from '../../src/bank/vault';
import type { Deps, UserState } from '../../src/types';
import { TEST_KEY } from './fakeBank';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`../fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));

export const TODAY = '2026-11-16';
export const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
export const ACCOUNT = '31927729';
export const SORT = '404784';
export const DETAILS = `40-47-84 ${ACCOUNT} Jay Smith`;
export const LINK_URL = 'https://secure.plaid.com/hl/pay-0001';
export const RECIPIENT = 'recipient-id-sandbox-0001';

export interface Call { path: string; body: Record<string, unknown> }

export interface World {
  deps: Deps; userId: string; calls: Call[]; logs: string[]; llm: FakeLlm; statuses: string[];
  /** Every text handed to the sender, even for a person deleted since. */
  everySent: string[];
  s(): UserState;
  say(text: string): Promise<string>;
  flush(): Promise<void>;
  /** Every message Stash sent, in order. */
  sent(): string[];
  paths(prefix?: string): string[];
  at(day: string, hhmm?: string): void;
}

export async function world(o: {  env?: Record<string, string>; link?: 'plaid' | 'none'; statuses?: string[]; failAt?: string; sleep?: () => Promise<void> } = {}): Promise<World> {
  const env: Record<string, string> = { ...KEYS, BANK_PROVIDER_GB: 'plaid', SEND_MONEY_ENABLED: '1', ...(o.env ?? {}) };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const calls: Call[] = [];
  const logs: string[] = [];
  const statuses = [...(o.statuses ?? ['PAYMENT_STATUS_INPUT_NEEDED', 'PAYMENT_STATUS_EXECUTED'])];
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  let payments = 0;
  let identityUpdated = false; // Existing Link user: create returns its id but leaves identity empty.
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') throw new Error(`not Plaid: ${url.host}`);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: url.pathname, body });
    if (o.failAt === url.pathname) return new Response(JSON.stringify({ error_type: 'INVALID_REQUEST', error_code: 'INVALID_FIELD', error_message: `bad ${ACCOUNT}` }), { status: 400 });
    switch (url.pathname) {
      case '/link/token/get': return json(fx('link_token_get'));
      case '/item/public_token/exchange': return json(fx('item_public_token_exchange'));
      case '/accounts/balance/get': case '/accounts/get': return json({ accounts: [{ account_id: 'chk', name: 'Current Account', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' } }], item: { institution_name: 'Royal Bank of Plaid' } });
      case '/auth/get': return json({ numbers: { bacs: [] } });
      case '/transactions/sync': return json({ added: [], modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' });
      case '/user/update': identityUpdated = true; return json({ request_id: 'r' });
      case '/user/create': return json({ user_id: 'usr_sandbox1', request_id: 'r' });
      case '/payment_initiation/recipient/create': return json({ recipient_id: RECIPIENT, request_id: 'r' });
      case '/payment_initiation/payment/create':
        if (!identityUpdated) return new Response(JSON.stringify({ error_code: 'INVALID_FIELD', error_message: 'the user must have a name' }), { status: 400 });
        payments += 1; return json({ payment_id: `payment-id-sandbox-${payments}`, status: 'PAYMENT_STATUS_INPUT_NEEDED', request_id: 'r' });
      case '/link/token/create': return json({ link_token: 'link-sandbox-pay-0001', hosted_link_url: LINK_URL, expiration: '2026-11-16T13:00:00Z', request_id: 'r' });
      case '/payment_initiation/payment/get': {
        const status = statuses.length > 1 ? statuses.shift()! : statuses[0];
        return json({ payment_id: body.payment_id, status, amount: { currency: 'GBP', value: 20 }, request_id: 'r' });
      }
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  const llm = new FakeLlm({ reply: null, classify: null });
  const background: Promise<void>[] = [];
  const record = createRecordingSender(store, clock);
  const everySent: string[] = [];
  const deps: Deps = {
    store, clock, llm, send: async (id, kind, text, opts) => { everySent.push(text); return record(id, kind, text, opts); }, baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
    bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
    payments: { fetch: f, sleep: o.sleep ?? (async () => {}), onBackground: (p) => { background.push(p); } },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam Test', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  if ((o.link ?? 'plaid') === 'plaid') {
    const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
    await completeLink(deps, store.require(userId), linked);
  }
  const st = store.require(userId);
  if (st.onboarding) st.onboarding.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
  store.put(st);
  const linkCalls = calls.length;
  const w: World = {
    deps, userId, calls, logs, llm, statuses, everySent,
    s: () => store.require(userId),
    say: async (text) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n'),
    flush: async () => { while (background.length) await background.shift(); },
    sent: () => store.require(userId).outbox.map((m) => m.text),
    paths: (prefix = '/') => calls.slice(linkCalls).map((c) => c.path).filter((p) => p.startsWith(prefix) && (p.startsWith('/payment_initiation') || p === '/link/token/create' || p === '/user/create' || p === '/user/update')),
    at: (day, hhmm = '13:00') => clock.set(localAt(day, hhmm).toISOString()),
  };
  w.at(TODAY, '12:00');
  return w;
}

/** The whole happy path for one amount; returns what each step said. */
export async function sendJay(w: World, words = 'send £20 to Jay for dinner'): Promise<string[]> {
  const out = [await w.say(words)];
  if (out[0].startsWith("What's Jay's sort code")) out.push(await w.say(DETAILS));
  out.push(await w.say('YES'));
  await w.flush();
  return out;
}

export const say = async (w: World, text: string): Promise<string[]> => (await handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' })).map((m) => m.text);
