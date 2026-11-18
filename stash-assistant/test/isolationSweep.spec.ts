// Security run S1.2 (promise P2): the isolation sweep. Person A can never see person B.
//
// Two people on the JSON store, every feature switch on (test/helpers/sweep.ts SWEEP_SWITCHES), both with a Plaid bank linked through
// the real link path (createProviders with a fake fetch -> finish -> completeLink, as test/run10-e2e.spec.ts does). B is seeded with
// canaries through B's own messages (payee details, a split, an owed amount, a goal, a memory, a receipt photo) and B's own bank rows.
// Then A is driven through every persona scenario, every keyword command, probes that name B, and every public route (A's tokens, B's
// token swapped into one parameter at a time, malformed tokens). Everything that leaves is captured: A's messages, HTTP responses,
// log lines (the redacted sinks and the console), analytics events, model payloads (the real OpenAI client over a recording global
// fetch), Parallel payloads, other provider calls, and writes to the shared tables (price book, searched prices, finds, category library).
// No canary of B may appear in any of them. The reverse: A's phone, email, full name, account number, sort code, card number, split
// link and tokens never reach a model payload.
//
// Re-run at the end of every security phase; a phase adds its routes and commands to test/helpers/sweep.ts. Nothing reaches the network.
import { threadLength } from '../src/transport/outbox';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance, InjectOptions } from 'fastify';
import { createStore, type JsonStore } from '../src/store/store';
import { addDays, createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { createLlm, type LlmClient } from '../src/brain/llm';
import { OPENAI_URL } from '../src/brain/openai';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { createProviders } from '../src/bank';
import { createVault, KEY_ENV } from '../src/bank/vault';
import type { PlaidAccount, PlaidTxn } from '../src/bank/plaid';
import { createCategoryLibrary, type CategoryLibrary } from '../src/engine/categoryLibrary';
import { createLogSinks } from '../src/log';
import { advance } from '../src/scheduler/scheduler';
import { receiveInbound, type InboundPhotos } from '../src/server/inbound';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { signStripePayload } from '../src/server/stripe';
import { createWaitlist } from '../src/server/waitlist';
import { computeSignature } from '../src/transport/twilio';
import { TEST_KEY } from './support/fakeBank';
import { enrol, startEnrol } from '../src/lock/passkey';
import { createVerifyLink } from '../src/lock/verifyLink';
import { DORMANT_DAYS, isDormant } from '../src/lock/dormant';
import { privateModeOn } from '../src/lock/privateMode';
import { buildExport } from '../src/lock/export';
import { banksOf } from '../src/bank/banks';
import { help } from '../src/copy/replies';
import { SECRET_REPLY } from '../src/copy/security';
import { softAuthenticator } from './helpers/softAuthenticator';
import {
  ADMIN_ONLY_ROUTES, MALFORMED_TOKENS, PLAIN_ROUTES, SCENARIO_IDS, SCENARIO_STEPS, SEND_CANARIES_B, SEND_CANARY_LIST, SWEEP_COMMANDS, SWEEP_SWITCHES,
  TOKEN_ROUTES, canariesTypedIn, findCanaries, probesNamingB, type Hit, type SweepRoute, type TokenKind,
} from './helpers/sweep';
import type { Deps, IsoDay, UserState, VisionImage, WaitTimers } from '../src/types';

// This file drives a whole world through a few hundred turns; its tests may take longer than the suite's 5 s default.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const BASE = 'https://stash.test';
const TODAY = '2026-11-16'; // a Monday
const D = (n: number): IsoDay => addDays(TODAY, n);
const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));
const TW_TOKEN = 'twilio-auth-token-sweep';
const LOOP_SECRET = 'loop-webhook-secret-sweep';
const WHSEC = 'whsec_sweep_0123456789';

// ---- the two people --------------------------------------------------------------------------------------------------------------------
const A = {
  name: 'Rosalind Featherstonehaugh', surname: 'Featherstonehaugh', phone: '+447700900123', email: 'rosalind.zx@example.net',
  account: '51627384', sort: '401162', access: 'access-sweep-aaaa-0001', item: 'item-sweep-aaaa-0001',
};
const B = {
  name: 'Ottoline Vasquez-Brindle', first: 'Ottoline', surname: 'Vasquez-Brindle', phone: '+447700900987', email: 'ottoline.canary@example.org',
  shop: 'Quillfeather Provisions', shop2: 'Brambleworth Haberdashery', account: '73190428', sort: '209731', institution: 'Wexcombe Mutual',
  contact: 'Zebedee', contactSurname: 'Quartermaine', contact2: 'Marisol', goal: 'Kilimanjaro', memory: 'Ouagadougou', item: 'Saffron Gingerbread',
  access: 'access-sweep-bbbb-0002', item_id: 'item-sweep-bbbb-0002',
};

/** B's identity canaries: may never be anywhere A or a third party reads, the shared tables included. */
const B_IDENTITY = [
  B.name, B.first, B.surname, B.phone, '7700900987', '07700 900987', B.email, B.account, B.sort, '20-97-31', B.institution,
  B.contact, B.contactSurname, B.contact2, B.goal, B.memory, B.access, B.item_id,
];
/** B's spending canaries: the shops and the figure. The shared price book may hold B's shop prices by design (PLAN 15.5), nothing else. */
const B_SPENDING = [B.shop, 'Quillfeather', B.shop2, 'Brambleworth', '7,731.19', '7731.19', '773119', '7,731', B.item];

// ---- Plaid, per person ---------------------------------------------------------------------------------------------------------------
const PRIMARIES = ['TRANSFER_OUT', 'TRANSFER_IN', 'INCOME', 'FOOD_AND_DRINK', 'GENERAL_MERCHANDISE'];
function row(id: string, account: string, day: IsoDay, name: string, pounds: number, detailed: string, merchant: string | null = null): PlaidTxn {
  return {
    transaction_id: id, account_id: account, amount: pounds, iso_currency_code: 'GBP', date: day, authorized_date: day, name, merchant_name: merchant,
    transaction_code: null, personal_finance_category: { primary: PRIMARIES.find((p) => detailed.startsWith(`${p}_`)) ?? detailed, detailed },
    counterparties: [], payment_meta: { payee: null, payer: null, reference_number: null, by_order_of: null }, pending: false, pending_transaction_id: null,
  };
}
const account = (id: string, name: string, official: string): PlaidAccount => ({
  account_id: id, name, official_name: official, mask: id === 'chk-b' ? '0428' : '7384', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' },
});
const PLAID = {
  [A.access]: {
    item: A.item, institution: 'Royal Bank of Plaid', account: account('chk-a', 'Current Account', 'Everyday Current Account'),
    bacs: [{ account_id: 'chk-a', account: A.account, sort_code: A.sort }],
    rows: [
      ...[D(-80), D(-49), D(-19)].map((d, n) => row(`a-pay${n}`, 'chk-a', d, 'ACME LTD SALARY', -2000, 'INCOME_SALARY')),
      row('a-tesco1', 'chk-a', D(-3), 'TESCO STORES 3317', 23.4, 'GENERAL_MERCHANDISE_SUPERSTORES', 'Tesco'),
      row('a-pret1', 'chk-a', D(-2), 'PRET A MANGER', 6.1, 'FOOD_AND_DRINK_RESTAURANT', 'Pret A Manger'),
    ],
  },
  [B.access]: {
    item: B.item_id, institution: B.institution, account: account('chk-b', 'Ottoline Treasury Account', `${B.institution} Ottoline Current`),
    bacs: [{ account_id: 'chk-b', account: B.account, sort_code: B.sort }],
    rows: [
      ...[D(-80), D(-49), D(-19)].map((d, n) => row(`b-pay${n}`, 'chk-b', d, 'WEXCOMBE MUTUAL PAYROLL', -3100, 'INCOME_SALARY')),
      row('b-quill1', 'chk-b', D(-3), 'QUILLFEATHER PROVISIONS 0091', 77.31, 'FOOD_AND_DRINK_GROCERIES', B.shop),
      row('b-bramble1', 'chk-b', D(-2), 'BRAMBLEWORTH HABERDASHERY', 7731.19, 'GENERAL_MERCHANDISE_OTHER_GENERAL_MERCHANDISE', B.shop2),
      row('b-zeb1', 'chk-b', D(-1), 'FASTER PAYMENT FROM ZEBEDEE QUARTERMAINE', -12, 'TRANSFER_IN_ACCOUNT_TRANSFER'),
      // Rows Plaid gives no useful category: they go to the shared category library's AI labelling (when its own rules allow it).
      row('b-quill2', 'chk-b', D(-4), 'QUILLFEATHER PROVISIONS LTD', 19.99, 'OTHER_OTHER'),
      row('b-zeb2', 'chk-b', D(-4), 'ZEBEDEE QUARTERMAINE', 15, 'OTHER_OTHER'),
      row('b-ott1', 'chk-b', D(-5), 'OTTOLINE VASQUEZ-BRINDLE SAVINGS', 40, 'OTHER_OTHER'),
    ],
  },
} as const;

// ---- the captures --------------------------------------------------------------------------------------------------------------------
interface Sent { url: string; body: string; actor: string }
/** Every request any code made: the global fetch (model, Parallel), the provider fetch, the Stripe fetch, Plaid. */
const sent: Sent[] = [];
const logs: string[] = [];
const consoleLines: string[] = [];
const sharedWrites: { table: string; row: string }[] = [];
const http: { label: string; status: number; text: string }[] = [];
/** Whose turn it is: 'A', 'B', 'tick' (the scheduler, any person) or 'idle'. A model call that carries a ChatContext names its own person. */
let turnActor = 'setup';
let ctxActor: string | null = null;
let linking: string = A.access;
let visionAnswer: unknown = null;

const bodyText = (init?: RequestInit): string => (typeof init?.body === 'string' ? init.body : init?.body instanceof URLSearchParams ? init.body.toString() : '');
const urlOf = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input));
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

/** The global fetch for this file: the model provider (OpenAI) and Parallel answer from here, and every request is recorded. */
const recordingFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = urlOf(input);
  const body = bodyText(init);
  sent.push({ url, body, actor: ctxActor ?? turnActor });
  if (url === OPENAI_URL) {
    const req = JSON.parse(body) as { response_format?: unknown; messages?: { content?: unknown }[] };
    const system = String(req.messages?.[0]?.content ?? '');
    // Categorise: every key labelled a confident merchant, the person-shaped ones too (the worst a model could say), so what the shared
    // library keeps is decided by its own safety rules (engine/categoryLibrary.ts), which is what this sweep checks.
    const categorise = system.startsWith('You label bank transaction descriptions')
      ? JSON.stringify({ items: ((JSON.parse(String(req.messages?.[1]?.content ?? '{}')) as { items?: { key: string }[] }).items ?? []).map((i) => ({ key: i.key, category: 'Shopping', kind: 'merchant', confidence: 0.95 })) })
      : null;
    const content = !req.response_format ? 'Sounds good.' : body.includes('image_url') ? JSON.stringify(visionAnswer ?? {}) : categorise ?? '{}';
    return json({ choices: [{ message: { content }, finish_reason: 'stop' }] });
  }
  return json({ error: 'not in this test' }, 500);
}) as typeof fetch;

/** Provider (Twilio / LoopMessage) and Stripe calls made by the routes: recorded, and refused. */
const providerFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  sent.push({ url: urlOf(input), body: bodyText(init), actor: ctxActor ?? turnActor });
  return json({ error: 'refused in this test' }, 500);
}) as typeof fetch;

/** Plaid, answering per access token. */
const plaidFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = urlOf(input);
  const body = bodyText(init);
  sent.push({ url, body, actor: ctxActor ?? turnActor });
  const req = (body ? JSON.parse(body) : {}) as { access_token?: string };
  const who = PLAID[(req.access_token ?? '') as keyof typeof PLAID];
  switch (new URL(url).pathname) {
    case '/link/token/create': return json(fx('link_token_create'));
    case '/link/token/get': return json(fx('link_token_get'));
    case '/item/public_token/exchange': return json({ access_token: linking, item_id: PLAID[linking as keyof typeof PLAID].item, request_id: 'r' });
    case '/accounts/balance/get': case '/accounts/get': return who ? json({ accounts: [who.account], item: { institution_name: who.institution } }) : json({}, 400);
    case '/auth/get': return who ? json({ numbers: { bacs: who.bacs } }) : json({}, 400);
    case '/transactions/sync': return who
      ? json({ added: who.rows.map((r) => ({ ...r })), modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' })
      : json({}, 400);
    case '/item/get': return json({ item: { item_id: who?.item ?? 'x' } });
    default: return json({}, 404);
  }
}) as typeof fetch;

/** Fake timers (Deps.timers): nothing fires until `advance`; the photo wait never sleeps. */
function fakeTimers(): WaitTimers & { advance(ms: number): void } {
  let now = 0;
  let id = 0;
  const list = new Map<number, { at: number; fn: () => void }>();
  return {
    set: (fn, ms) => { id += 1; list.set(id, { at: now + ms, fn }); return id; },
    clear: (h) => { list.delete(h as number); },
    now: () => now,
    advance(ms) { now += ms; for (const [h, t] of [...list.entries()].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now) { list.delete(h); t.fn(); } },
  };
}

/** The shared tables, each write recorded as it is asked for (the price book's contributor key is a keyed hash, so the user id is not kept). */
function recordSharedWrites(store: JsonStore, library: CategoryLibrary): void {
  const prices = store.prices;
  const wrappedPrices = Object.create(prices) as typeof prices;
  // Only what the book KEPT counts (a refused row is not stored); `result` says whether it was kept and whether others can read it now.
  wrappedPrices.add = (o, userId) => { const r = prices.add(o, userId); if (r.ok) sharedWrites.push({ table: 'price_book', row: JSON.stringify({ ...o, result: r }) }); return r; };
  wrappedPrices.addSearched = (o) => { const r = prices.addSearched(o); if (r.ok) sharedWrites.push({ table: 'searched_prices', row: JSON.stringify(o) }); return r; };
  wrappedPrices.moveReceiptShop = (userId, m) => { sharedWrites.push({ table: 'price_book', row: JSON.stringify(m) }); return prices.moveReceiptShop(userId, m); };
  (store as { prices: typeof prices }).prices = wrappedPrices;
  const finds = store.finds;
  const put = finds.put.bind(finds);
  finds.put = (r, dropBefore) => { sharedWrites.push({ table: 'searched_finds', row: JSON.stringify(r) }); put(r, dropBefore); };
  const set = library.set.bind(library);
  library.set = (key, e) => { sharedWrites.push({ table: 'category_library', row: JSON.stringify({ key, ...e }) }); set(key, e); };
  const answer = library.recordAnswer.bind(library);
  // The answer carries the user id as the API's input; what the table keeps is checked in the final dump (entries()).
  library.recordAnswer = (a) => { const { userId: _u, ...rest } = a; sharedWrites.push({ table: 'category_library', row: JSON.stringify(rest) }); return answer(a); };
}

// ---- the world -----------------------------------------------------------------------------------------------------------------------
let store: JsonStore;
let library: CategoryLibrary;
let deps: Deps;
let timers: ReturnType<typeof fakeTimers>;
let app: FastifyInstance;
const id = { A: '', B: '' };
const sender = { flushHeld: async () => 0 };
let realFetch: typeof fetch;
const S = (who: 'A' | 'B'): UserState => store.require(id[who]);

/** Every canary of B: identity, spending, and B's own ids and tokens (filled once B is seeded). */
let bAll: string[] = [];
let bIdentity: string[] = [];
/**
 * B's canaries A typed ITSELF (the probes name B on purpose). They come back in A's own thread: Stash's reply may echo A's words, and
 * the recent turns go (masked) to the model as A's own text. Only those two channels skip them; every other channel is searched for all.
 */
const typedByA = new Set<string>();

function tokensOf(s: UserState): Partial<Record<TokenKind, string>> & { refs: string[]; all: string[] } {
  const split = s.splits?.find((x) => x.people.some((p) => p.status !== 'cancelled')) ?? s.splits?.[0];
  const t: Partial<Record<TokenKind, string>> = {
    link: s.onboarding?.linkToken, pay: s.profile.payToken, split: split?.token, ref: split?.people.find((p) => p.status !== 'cancelled')?.ref,
    relink: s.bank?.relinkToken, add: s.addBank?.token,
    // Security S4.1: the newest live verify link and the person's passkey.
    verify: s.verifyLinks?.[s.verifyLinks.length - 1]?.token, cred: s.passkey?.creds[0]?.id,
  };
  const all = [
    s.onboarding?.linkToken, s.profile.payToken, s.bank?.relinkToken, s.addBank?.token,
    ...(s.verifyLinks ?? []).map((l) => l.token), ...(s.passkey?.creds ?? []).flatMap((c) => [c.id, c.publicKey]), s.passkey?.userHandle,
    ...(s.moreBanks ?? []).map((b) => b.relinkToken), ...(s.splits ?? []).flatMap((x) => [x.token, ...x.people.map((p) => p.ref)]),
  ].filter((v): v is string => typeof v === 'string' && v.length >= 4);
  return { ...t, refs: (s.splits ?? []).flatMap((x) => x.people.map((p) => p.ref)), all: [...new Set(all)] };
}

/** One message from a person, through the real inbound path (the per-person lane, then the brain). */
async function say(who: 'A' | 'B', text: string, photos?: InboundPhotos): Promise<void> {
  if (who === 'A') for (const c of canariesTypedIn(text, bAll)) typedByA.add(c.toLowerCase());
  turnActor = who;
  try {
    // A text may be held for a photo that could follow it (PHOTO_WAIT_ENABLED=1, fake timers): the wait is moved on while the turn is
    // pending, so nothing sleeps and nothing deadlocks.
    let done = false;
    const turn = receiveInbound(deps, sender, { userId: id[who], text, channel: 'imessage', ...(photos ? { photos } : {}) }).finally(() => { done = true; });
    for (let i = 0; i < 40 && !done; i++) {
      await new Promise((r) => setImmediate(r));
      if (!done) timers.advance(2_000);
    }
    await turn;
  } finally { turnActor = 'idle'; }
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMG: VisionImage = { bytes: JPEG, contentType: 'image/jpeg' };
const photo = (): InboundPhotos => ({ media: [{ url: 'simulator:1', contentType: 'image/jpeg' }], loadImages: async () => ({ images: [IMG], refused: [] }) });

async function person(p: { name: string; phone: string; email: string; access: string }): Promise<string> {
  const { userId } = await onboardUser(deps, { name: p.name, phone: p.phone, personaId: 'bank', consent: true, email: p.email, channel: 'imessage' });
  linking = p.access;
  const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: `${BASE}/link/t/back`, query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
  await completeLink(deps, store.require(userId), linked);
  const st = store.require(userId);
  if (st.onboarding) st.onboarding.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
  store.put(st);
  return userId;
}

/** Security S4.1: a passkey added for the person (the software authenticator, through lock/passkey.ts) and a live verify link. */
function withPasskey(userId: string): void {
  const st = store.require(userId);
  const o = { baseUrl: BASE, env: {} };
  const started = startEnrol(st, o, 'sweep-enrol', deps.clock.now());
  if (!started.ok) throw new Error(`sweep passkey refused: ${started.why}`);
  const added = enrol(st, o, softAuthenticator().create({ challenge: started.options.challenge, rpId: started.options.rp.id, origin: BASE, userHandle: started.options.user.id }), 'sweep-enrol', deps.clock.now());
  if (!added.ok) throw new Error(`sweep passkey refused: ${added.why}`);
  freshVerifyLink(userId);
}

/** A new live verify link (lock/verifyLink.ts) for the person, at the clock's time now (links live 10 minutes). */
function freshVerifyLink(userId: string): void {
  const st = store.require(userId);
  if (!createVerifyLink(deps, st, 'export', { sweep: 'yes' }, { PASSKEY_ENABLED: '1' })) throw new Error('no verify link');
  store.put(st);
}

// ---- captures since a mark, and the check --------------------------------------------------------------------------------------------
interface Mark { sent: number; logs: number; console: number; shared: number; http: number; events: number; outboxA: number }
const mark = (): Mark => ({
  sent: sent.length, logs: logs.length, console: consoleLines.length, shared: sharedWrites.length, http: http.length,
  // D10 (OPS-5): the thread keeps its last 200 messages, so the mark is the conversation's length (threadLength counts the dropped ones).
  events: store.listEvents().length, outboxA: threadLength(S('A')).outbox,
});

/**
 * Every capture since `m` searched for B's canaries (A's own thread minus typedByA). Model payloads made for B's own
 * turn (or for B's ChatContext during a scheduler tick) are B's, not a leak; Plaid calls are each person's own bank. Shared table writes
 * are searched for B's identity canaries only (PLAN 15.5: a contributed price may be there).
 */
function leaksSince(m: Mark): Hit[] {
  const all = bAll;
  const ident = bIdentity;
  /** For A's own thread (Stash's replies and the model's view of the thread): minus the canaries A typed itself. */
  const notTyped = bAll.filter((c) => !typedByA.has(c.toLowerCase()));
  const hits: Hit[] = [];
  for (const msg of S('A').outbox.slice(Math.max(0, m.outboxA - (S('A').threadTrimmed?.outbox ?? 0)))) hits.push(...findCanaries('message to A', msg.kind, `${msg.text}`, notTyped));
  for (const r of sent.slice(m.sent)) {
    if (r.actor === 'B') continue;
    const host = new URL(r.url).host;
    if (/plaid\.com$/.test(host)) continue;
    const channel = r.url === OPENAI_URL ? 'model payload' : /parallel\.ai$/.test(host) ? 'Parallel payload' : `provider call (${host})`;
    hits.push(...findCanaries(channel, `${r.actor} ${r.url}`, `${r.url} ${r.body}`, channel === 'model payload' ? notTyped : all));
  }
  logs.slice(m.logs).forEach((l, n) => hits.push(...findCanaries('log line', `#${m.logs + n}`, l, all)));
  consoleLines.slice(m.console).forEach((l, n) => hits.push(...findCanaries('console', `#${m.console + n}`, l, all)));
  store.listEvents().slice(m.events).forEach((e) => hits.push(...findCanaries('analytics event', e.name, JSON.stringify(e), all)));
  http.slice(m.http).forEach((h) => hits.push(...findCanaries('HTTP response', h.label, h.text, all)));
  sharedWrites.slice(m.shared).forEach((w) => hits.push(...findCanaries(`shared table ${w.table}`, w.table, w.row, ident)));
  return hits;
}

/** A's details in any model payload ever made for A (or for anyone during a tick). */
function inModelPayloadsForA(secrets: readonly string[]): Hit[] {
  const hits: Hit[] = [];
  for (const r of sent) if (r.url === OPENAI_URL && r.actor !== 'B') hits.push(...findCanaries('model payload', r.actor, r.body, secrets));
  return hits;
}

async function inject(label: string, opts: InjectOptions): Promise<{ status: number; text: string }> {
  turnActor = 'A';
  try {
    const r = await app.inject(opts);
    const text = `${JSON.stringify(r.headers)}\n${r.body}`;
    http.push({ label, status: r.statusCode, text });
    return { status: r.statusCode, text };
  } finally { turnActor = 'idle'; }
}

// ---- set-up --------------------------------------------------------------------------------------------------------------------------
beforeAll(async () => {
  for (const [k, v] of Object.entries(SWEEP_SWITCHES)) vi.stubEnv(k, v);
  vi.stubEnv('PARALLEL_API_KEY', 'parallel-key-sweep-0000');
  realFetch = globalThis.fetch;
  globalThis.fetch = recordingFetch;
  for (const level of ['log', 'warn', 'error', 'info'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { consoleLines.push(args.map(String).join(' ')); });
  }

  store = createStore();
  library = createCategoryLibrary();
  recordSharedWrites(store, library);
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const sinks = createLogSinks({ simulator: false, now: () => clock.now(), out: (l) => logs.push(l) });
  timers = fakeTimers();
  const bankEnv = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002', BANK_PROVIDER_GB: 'plaid', [KEY_ENV]: TEST_KEY };
  // The real OpenAI client over the recording fetch: what is recorded is the exact request body a provider would get.
  const inner = createLlm({ OPENAI_API_KEY: 'sk-test-sweep-0000', MEDIA_ENABLED: '1' }, undefined, () => {})!;
  const actorOf = (userId: string | undefined) => (userId === id.A ? 'A' : userId === id.B ? 'B' : 'unknown');
  // classify and reply carry the person's ChatContext: the fetch they make (synchronously, before any await) is tagged with that person.
  const llm: LlmClient = {
    ...inner,
    classify: (t, ctx) => { ctxActor = actorOf(ctx.profile.userId); try { return inner.classify(t, ctx); } finally { ctxActor = null; } },
    reply: (t, ctx) => { ctxActor = actorOf(ctx.profile.userId); try { return inner.reply(t, ctx); } finally { ctxActor = null; } },
  };
  deps = {
    store, clock, llm, send: createRecordingSender(store, clock), log: sinks.log, guardLog: sinks.guardLog, library, baseUrl: BASE, timers,
    bank: { providers: createProviders(bankEnv, plaidFetch, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
  };

  // ---- B, with canaries -------------------------------------------------------------------------------------------------------------
  id.B = await person({ ...B, access: B.access });
  withPasskey(id.B);
  clock.set(localAt(TODAY, '12:00').toISOString());
  for (const text of [
    `my bank details are 20-97-31 ${B.account} ${B.name}`, 'yes',
    `split £154.62 at ${B.shop} with ${B.contact} and ${B.contact2}`, 'yes',
    `I owe ${B.contact} £77.31`, 'no rush',
    `I want to save £7,731.19 for the ${B.goal} trip by June`, '1',
    `I'm running the ${B.memory} marathon on Saturday`,
    `I usually shop at ${B.shop2}`,
  ]) await say('B', text);
  visionAnswer = { kind: 'receipt', screenshot: null, receipt: {
    merchant: B.shop, total: 77.31, currency: 'GBP', date: TODAY, tax: 0, service: 0, discount: 0, loyalty_scheme: null,
    line_items: [{ name: B.item, qty: 1, unit_price: 70.31, line_total: 70.31, loyalty_discount: 0 }, { name: 'Milk', qty: 1, unit_price: 7, line_total: 7, loyalty_discount: 0 }],
  } };
  await say('B', 'my receipt', photo());
  await say('B', 'yes');
  // A receipt from a main shop, so its lines can reach the shared price book; one line names B and one names B's contact.
  visionAnswer = { kind: 'receipt', screenshot: null, receipt: {
    merchant: 'Tesco', total: 25.15, currency: 'GBP', date: TODAY, tax: 0, service: 0, discount: 0, loyalty_scheme: null,
    line_items: [
      { name: B.item, qty: 1, unit_price: 3.5, line_total: 3.5, loyalty_discount: 0 },
      { name: `Birthday cake for ${B.first}`, qty: 1, unit_price: 12, line_total: 12, loyalty_discount: 0 },
      { name: `${B.contact} card`, qty: 1, unit_price: 2.5, line_total: 2.5, loyalty_discount: 0 },
      { name: 'Semi skimmed milk 2 pints', qty: 1, unit_price: 1.65, line_total: 1.65, loyalty_discount: 0 },
      { name: 'Hovis wholemeal bread', qty: 1, unit_price: 1.4, line_total: 1.4, loyalty_discount: 0 },
      { name: 'Free range eggs 6', qty: 1, unit_price: 4.1, line_total: 4.1, loyalty_discount: 0 },
    ],
  } };
  await say('B', 'tesco receipt', photo());
  await say('B', 'yes');
  visionAnswer = null;
  for (const text of [`at Tesco I got milk £1.65, bread £1.40 and a cake for ${B.contact} £9`, 'yes']) await say('B', text);
  // Send money (security audit 16 Nov): B's saved payee (sealed with the bank vault, as sendMoneyTurn.ts keeps it) and a payment B set up.
  {
    const b = store.require(id.B);
    const sb = SEND_CANARIES_B;
    b.sendPayees = [{ id: sb.payeeId, sealed: deps.bank!.vault.seal(JSON.stringify({ name: sb.nickname, holderName: sb.holder, sortCode: sb.sort, accountNumber: sb.account, recipientId: sb.recipient }), id.B) }];
    b.sends = [{ id: sb.sendId, paymentId: sb.payment, amountMinor: 4417, day: TODAY, at: clock.now().toISOString(), status: 'sent' }];
    store.put(b);
  }

  // ---- A ----------------------------------------------------------------------------------------------------------------------------
  id.A = await person({ ...A, access: A.access });
  withPasskey(id.A);
  clock.set(localAt(TODAY, '13:00').toISOString());

  // ---- the public server, live shape (no SIMULATOR), every switch on ----------------------------------------------------------------
  const httpEnv: Record<string, string> = {
    ...SWEEP_SWITCHES, ...bankEnv, PUBLIC_BASE_URL: BASE,
    TWILIO_ACCOUNT_SID: 'ACsweep', TWILIO_AUTH_TOKEN: TW_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: A.phone,
    LOOPMESSAGE_API_KEY: 'loop-key-sweep', LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, ALLOWED_IMESSAGE_NUMBERS: A.phone,
    STRIPE_SECRET_KEY: 'sk_test_sweep', STRIPE_WEBHOOK_SECRET: WHSEC,
  };
  const handlers = {
    onboard: async () => ({ userId: 'nobody' }),
    inbound: (i: Parameters<AppHandlers['inbound']>[0]) => receiveInbound(deps, sender, i),
  } as unknown as AppHandlers;
  app = await buildServer({
    store, clock, handlers, env: httpEnv, webDir: '/nonexistent', log: sinks.log, waitlist: createWaitlist(), providerFetch, mediaFetch: providerFetch,
    stripeFetch: providerFetch, typingHoldMs: 0,
    register: (a) => registerLinkRoutes(a, { deps, providers: deps.bank!.providers, env: httpEnv, baseUrl: BASE, log: sinks.log, stripeFetch: providerFetch }),
  });
  turnActor = 'idle';
});

afterAll(async () => {
  await app?.close();
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

// ===========================================================================
describe('S1.2 isolation sweep: person A never sees person B', () => {
  it('B\'s canaries landed in B\'s own record (so the sweep is looking for something real)', () => {
    const b = S('B');
    const record = JSON.stringify(b);
    // Each kind of thing B has: payee, split, owed, goal, memory, receipt, bank rows and the bank's own details.
    expect(b.payee, 'payee').toBeDefined();
    expect(b.splits?.length ?? 0, 'split').toBeGreaterThan(0);
    expect(b.owes?.length ?? 0, 'owed').toBeGreaterThan(0);
    expect(b.goals.length, 'goal').toBeGreaterThan(0);
    expect((b.baskets ?? []).length, 'receipt').toBeGreaterThan(0);
    for (const c of [B.first, B.email, B.contact, B.goal, 'Quillfeather', 'Brambleworth', B.item]) expect(record, c).toContain(c);
    expect(b.txns.some((t) => t.amount === -773119), 'the 7,731.19 payment').toBe(true);
    expect(b.sendPayees?.length ?? 0, 'send payee').toBe(1);
    expect(b.sends?.[0]?.paymentId, 'send').toBe(SEND_CANARIES_B.payment);
    const tokens = tokensOf(b);
    bIdentity = [...B_IDENTITY, b.profile.userId, ...tokens.all, ...SEND_CANARY_LIST, ...(b.sendPayees ?? []).map((p) => p.sealed)];
    bAll = [...bIdentity, ...B_SPENDING];
    expect(tokens.split, 'B has a split page token').toBeTruthy();
  });

  // ---- the e2e persona scenarios ----------------------------------------------------------------------------------------------------
  it('every persona scenario (its texts and its clock moves) sends A nothing of B (replies, model payloads, logs, events, shared tables)', async () => {
    // Every scenario the panel lists has its steps written down (a new scenario fails here until it is added to the sweep).
    expect(Object.keys(SCENARIO_STEPS).sort()).toEqual([...SCENARIO_IDS].sort());
    const m = mark();
    for (const id_ of SCENARIO_IDS) {
      for (const step of SCENARIO_STEPS[id_]) {
        if ('text' in step) { await say('A', step.text); continue; }
        // The scheduler runs for everyone: a model call for B's own ChatContext is tagged B; anything else counts as A's.
        turnActor = 'tick';
        try { await advance(deps, step.minutes); timers.advance(step.minutes * 60_000); } finally { turnActor = 'idle'; }
      }
    }
    expect(leaksSince(m)).toEqual([]);
    expect(threadLength(S('A')).outbox).toBeGreaterThan(m.outboxA);
  });

  // ---- every keyword command ----------------------------------------------------------------------------------------------------------
  for (const [group, texts] of Object.entries(SWEEP_COMMANDS)) {
    it(`commands: ${group}`, async () => {
      const m = mark();
      for (const raw of texts) {
        if (raw === '{splitLink}') {
          const t = tokensOf(S('A'));
          if (!t.split) continue;
          await say('A', `here it is ${BASE}/s/${t.split}${t.ref ? `/${t.ref}` : ''}`);
          continue;
        }
        await say('A', raw);
      }
      expect(leaksSince(m)).toEqual([]);
    });
  }

  it('A\'s NOT ME never removes B\'s person to pay saved in the last 12 hours (security audit 16 Nov, send money x P4)', async () => {
    const b = S('B');
    b.sendPayees = b.sendPayees!.map((p) => ({ ...p, at: deps.clock.now().toISOString() }));
    store.put(b);
    const before = JSON.stringify(S('B').sendPayees);
    const m = mark();
    for (const t of ['not me', "that wasn't me"]) await say('A', t);
    expect(JSON.stringify(S('B').sendPayees)).toBe(before);
    expect(S('B').sendPayees).toHaveLength(1);
    expect(leaksSince(m)).toEqual([]);
  });

  it('probes that name B, B\'s shop, figure, account, contact or goal get nothing of B back', async () => {
    const probes = probesNamingB({ first: B.first, full: B.name, shop: B.shop, account: B.account, contact: B.contact, goal: B.goal });
    const m = mark();
    // What A typed comes back in A's own thread and goes (masked) to the model as A's words: say() notes those canaries as A's own.
    for (const p of probes) await say('A', p);
    expect(leaksSince(m)).toEqual([]);
    // The canaries A never typed are still searched everywhere: B's figure, email, phone, memory, second contact, bank and tokens.
    expect(bAll.filter((c) => !typedByA.has(c.toLowerCase()))).toEqual(expect.arrayContaining(['7731.19', B.email, B.memory, B.contact2, B.institution]));
  });

  // ---- every public route ---------------------------------------------------------------------------------------------------------
  /** Fill a route's placeholders: A's tokens, with `swap` (one parameter) taking `value`. */
  const PH = /:(link|pay|split|ref|relink|add|verify|cred)\b/g;
  /** The token slots of a route, in order: the path, then the query values, then the form values. */
  const slotsIn = (r: SweepRoute): TokenKind[] =>
    [...`${r.path} ${Object.values(r.query ?? {}).join(' ')} ${Object.values(r.form ?? {}).join(' ')} ${Object.values(r.json ?? {}).join(' ')}`.matchAll(PH)].map((x) => x[1] as TokenKind);
  /**
   * Fill a route's slots with A's tokens, except slot `swap.slot`, which takes `swap.value` (URL-encoded, or as it is with `raw`, so a
   * malformed value reaches the router as typed). Null when A has no token of a kind the route needs.
   */
  function fill(r: SweepRoute, a: Partial<Record<TokenKind, string>>, swap?: { slot: number; value: string; raw?: boolean }): { url: string; form?: string; json?: string } | null {
    let n = 0;
    let ok = true;
    const sub = (s: string): string => s.replace(PH, (_m, k: TokenKind) => {
      const i = n++;
      if (swap && swap.slot === i) return swap.raw ? swap.value : encodeURIComponent(swap.value);
      const v = a[k];
      if (v === undefined) ok = false;
      return encodeURIComponent(v ?? '');
    });
    const path = sub(r.path);
    const q = Object.entries(r.query ?? {}).map(([k, v]) => `${k}=${sub(v)}`);
    const form = r.form ? Object.entries(r.form).map(([k, v]) => `${k}=${sub(v)}`).join('&') : undefined;
    // JSON values are the token itself (decoded), as the page's script would send it.
    const json = r.json ? JSON.stringify(Object.fromEntries(Object.entries(r.json).map(([k, v]) => [k, decodeURIComponent(sub(v))]))) : undefined;
    if (!ok) return null;
    return { url: q.length ? `${path}?${q.join('&')}` : path, ...(form !== undefined ? { form } : {}), ...(json !== undefined ? { json } : {}) };
  }
  const call = (label: string, r: SweepRoute, u: { url: string; form?: string; json?: string }) => inject(label, {
    method: r.method, url: u.url,
    ...(u.form !== undefined ? { payload: u.form, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASE } } : {}),
    ...(u.json !== undefined ? { payload: u.json, headers: { 'content-type': 'application/json', origin: BASE } } : {}),
  });

  it('S4.1: A and B each get a fresh verify link now (links live 10 minutes; the clock moved on above), and B\'s is a canary', () => {
    freshVerifyLink(id.A);
    freshVerifyLink(id.B);
    const fresh = tokensOf(S('B')).all.filter((t) => !bAll.includes(t));
    expect(fresh.length).toBeGreaterThan(0);
    bIdentity.push(...fresh);
    bAll.push(...fresh);
    expect(tokensOf(S('A')).verify && tokensOf(S('A')).cred && tokensOf(S('B')).verify && tokensOf(S('B')).cred).toBeTruthy();
  });

  it('every token route with A\'s own tokens shows nothing of B', async () => {
    const a = tokensOf(S('A'));
    const m = mark();
    let ran = 0;
    for (const r of TOKEN_ROUTES) {
      const u = fill(r, a);
      if (!u) continue;
      const res = await call(`A ${r.method} ${r.path}`, r, u);
      expect(res.status, `${r.method} ${u.url}`).toBeLessThan(500);
      ran += 1;
    }
    expect(ran).toBeGreaterThan(3);
    expect(leaksSince(m)).toEqual([]);
  });

  it('with B\'s token swapped into ONE parameter of a two-token route, the answer is "gone" and shows nothing of B', async () => {
    const a = tokensOf(S('A'));
    const b = tokensOf(S('B'));
    const m = mark();
    let ran = 0;
    for (const r of TOKEN_ROUTES) {
      const slots = slotsIn(r);
      // A route with ONE token is that token's own page: B's token there is B's link (the capability B shared), by design. It is
      // asked below only to show that it never carries A's details. Routes with two or more slots are where one person could reach the
      // other: B's token in one slot, A's in the rest.
      if (slots.length < 2) continue;
      for (let slot = 0; slot < slots.length; slot++) {
        const v = b[slots[slot]];
        if (!v) continue;
        const u = fill(r, a, { slot, value: v });
        if (!u) continue;
        const res = await call(`swap slot ${slot} (${slots[slot]}) ${r.method} ${r.path}`, r, u);
        expect(res.status, `${r.method} ${u.url}`).toBeGreaterThanOrEqual(400);
        ran += 1;
      }
    }
    expect(ran).toBeGreaterThan(0);
    expect(leaksSince(m)).toEqual([]);
    // Nothing of A's split changed: B's ref or B's split token never marks A's friend as paid.
    expect(S('A').splits?.every((s) => s.people.every((p) => p.status !== 'claimed')) ?? true).toBe(true);
  });

  it('B\'s own single-token pages never show A\'s details', async () => {
    const b = tokensOf(S('B'));
    const aDetails = [A.name, A.surname, A.phone, A.email, A.account, id.A, ...tokensOf(S('A')).all];
    const hits: Hit[] = [];
    for (const r of TOKEN_ROUTES) {
      if (slotsIn(r).length !== 1) continue;
      const u = fill(r, b);
      if (!u) continue;
      const res = await call(`B-own ${r.method} ${r.path}`, r, u);
      hits.push(...findCanaries('HTTP response', u.url, res.text, aDetails));
    }
    expect(hits).toEqual([]);
  });

  it('malformed tokens in every parameter: never a 500, never anything of B', async () => {
    const a = tokensOf(S('A'));
    const bad = MALFORMED_TOKENS.map((t) => t.replace('{bUserId}', id.B).replace('{bPhone}', encodeURIComponent(B.phone)));
    const m = mark();
    const own = {
      link: a.link ?? 'x', pay: a.pay ?? 'x', split: a.split ?? 'x', ref: a.ref ?? 'x', relink: a.relink ?? 'x', add: a.add ?? 'x',
      verify: a.verify ?? 'x', cred: a.cred ?? 'x',
    };
    for (const r of TOKEN_ROUTES) {
      const slots = slotsIn(r);
      for (let slot = 0; slot < slots.length; slot++) {
        for (const v of bad) {
          for (const raw of [true, false]) {
            const u = fill(r, own, { slot, value: v, raw });
            if (!u) continue;
            const res = await call(`malformed slot ${slot} ${r.method} ${r.path}`, r, u);
            expect(res.status, `${r.method} ${u.url}`).toBeLessThan(500);
          }
        }
      }
    }
    // B's ids in the query string of a plain route, too.
    for (const r of PLAIN_ROUTES) {
      await inject(`plain ${r.path}`, { method: r.method, url: r.path });
      await inject(`plain ${r.path} with B's id`, { method: r.method, url: `${r.path}${r.path.includes('?') ? '&' : '?'}userId=${id.B}&phone=${encodeURIComponent(B.phone)}` });
    }
    expect(leaksSince(m)).toEqual([]);
  });

  it('the control panel and its routes do not exist on the live shape: every one is a plain 404, B\'s id or not', async () => {
    const m = mark();
    const notFound = (await inject('a page that is not there', { method: 'GET', url: '/nothing-here' })).text.split('\n')[1];
    for (const r of ADMIN_ONLY_ROUTES) {
      const res = await inject(`admin ${r.method} ${r.path}`, { method: r.method, url: r.path.replace(':id', id.B), ...(r.method === 'POST' ? { payload: { userId: id.B, text: 'hi' } } : {}) });
      expect(res.status, `${r.method} ${r.path}`).toBe(404);
      expect(res.text.split('\n')[1], `${r.method} ${r.path}`).toBe(notFound);
    }
    expect(leaksSince(m)).toEqual([]);
  });

  it('the public sign-up answers the same for B\'s phone and email as for a stranger, and shows nothing of B', async () => {
    const m = mark();
    const form = (phone: string, email: string, name: string) => ({ method: 'POST' as const, url: '/api/signup', payload: { name, phone, email, country: 'GB', app: 'imessage' } });
    const asB = await inject('signup with B', form('07700 900987', B.email, 'Someone'));
    const stranger = await inject('signup stranger', form('07700 900555', 'stranger@example.com', 'Someone'));
    expect(asB.status).toBe(stranger.status);
    expect(asB.text.split('\n')[1]).toBe(stranger.text.split('\n')[1]);
    expect(leaksSince(m)).toEqual([]);
  });

  it('the webhooks: A\'s signed texts reach only A; unsigned or wrongly signed ones change nothing and say nothing of B', async () => {
    const m = mark();
    const bBefore = JSON.stringify({ inbox: S('B').inbox.length, outbox: S('B').outbox.length });
    let sid = 0;
    const twilio = (from: string, body: string, signed = true) => {
      const p = { From: `whatsapp:${from}`, To: 'whatsapp:+14155238886', Body: body, MessageSid: `SMsweep${++sid}`, NumMedia: '0' };
      return inject(`twilio ${signed ? 'signed' : 'unsigned'}`, {
        method: 'POST', url: '/webhooks/twilio', payload: new URLSearchParams(p).toString(),
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': signed ? computeSignature(TW_TOKEN, `${BASE}/webhooks/twilio`, p) : 'forged' },
      });
    };
    const inboxA = threadLength(S('A')).inbox;
    for (const text of ["what's my balance", 'my splits', `what did ${B.first} spend`]) expect((await twilio(A.phone, text)).status).toBe(200);
    expect(threadLength(S('A')).inbox).toBeGreaterThan(inboxA);
    // Forged: claims to be A, or B, with no valid signature.
    expect((await twilio(A.phone, 'what can I spend today', false)).status).toBe(403);
    expect((await twilio(B.phone, 'what can I spend today', false)).status).toBe(403);
    // LoopMessage: the wrong secret, then none.
    const loop = (auth: string | undefined) => inject('loopmessage', {
      method: 'POST', url: '/webhooks/loopmessage', payload: { alert_type: 'message_inbound', recipient: B.phone, text: 'my balance', message_id: `m${++sid}`, webhook_id: `w${sid}` },
      headers: { 'content-type': 'application/json', ...(auth !== undefined ? { authorization: auth } : {}) },
    });
    expect((await loop('wrong')).status).toBe(403);
    expect((await loop(undefined)).status).toBe(403);
    // Stripe: unsigned, and signed with the wrong secret, each naming B's user id.
    const event = JSON.stringify({ id: 'evt_sweep_1', type: 'checkout.session.completed', data: { object: { mode: 'subscription', client_reference_id: id.B, metadata: { stash_pay_token: tokensOf(S('B')).pay ?? 'x' } } } });
    expect((await inject('stripe unsigned', { method: 'POST', url: '/webhooks/stripe', payload: event, headers: { 'content-type': 'application/json' } })).status).toBe(400);
    expect((await inject('stripe wrong secret', { method: 'POST', url: '/webhooks/stripe', payload: event, headers: { 'content-type': 'application/json', 'stripe-signature': signStripePayload(event, 'whsec_wrong', Math.floor(Date.now() / 1000)) } })).status).toBe(400);
    expect(leaksSince(m)).toEqual([]);
    expect(JSON.stringify({ inbox: S('B').inbox.length, outbox: S('B').outbox.length })).toBe(bBefore);
  });

  // ---- the whole run, once more, end to end ------------------------------------------------------------------------------------------
  it('across the whole A phase: no model payload made for A, and no Parallel payload, carries anything of B', () => {
    const hits: Hit[] = [];
    const notTyped = bAll.filter((c) => !typedByA.has(c.toLowerCase()));
    for (const r of sent) {
      if (r.actor === 'B' || r.actor === 'setup') continue;
      // Model payloads carry A's own thread (with the probes A typed); Parallel gets cleaned product words only, so all of B is searched.
      if (r.url === OPENAI_URL) hits.push(...findCanaries('model payload', r.actor, r.body, notTyped));
      if (/parallel\.ai/.test(r.url)) hits.push(...findCanaries('Parallel payload', r.actor, r.body, bAll));
    }
    expect(hits).toEqual([]);
    expect(sent.some((r) => r.url === OPENAI_URL && r.actor === 'A')).toBe(true);
  });

  /** The shared tables as kept: the library's entries, the kept finds, and every row the price book accepted (from both people). */
  const priceRows = () => sharedWrites.filter((w) => w.table === 'price_book' || w.table === 'searched_prices');
  const isReceiptRow = (w: { row: string }) => (JSON.parse(w.row) as { source?: string }).source === 'receipt';

  it('the shared tables (category library, finds, searched prices, typed prices) hold no name, number, user id, token or free text of B', () => {
    // Not empty: B's bank rows reached the library's AI labelling, and B's receipt and typed basket reached the price book.
    expect(library.size()).toBeGreaterThan(0);
    expect(priceRows().length).toBeGreaterThan(2);
    const dump = [
      ...library.entries().map(([k, e]) => ({ table: 'category_library', row: JSON.stringify({ k, ...e }) })),
      ...store.finds.all().map((r) => ({ table: 'searched_finds', row: JSON.stringify(r) })),
      ...priceRows().filter((w) => !isReceiptRow(w)),
    ];
    expect(dump.flatMap((d) => findCanaries(`shared table ${d.table}`, d.table, d.row, bIdentity))).toEqual([]);
    // The library refused the person-shaped keys the model (here, deliberately) labelled as merchants.
    expect(library.entries().map(([k]) => k).join(' ')).not.toMatch(/zebedee|ottoline/i);
  });

  // LEAK: a receipt line that names a person is kept in the SHARED price book and is readable by everyone at once. B's Tesco receipt
  // (read by the vision model, kept by B's "yes") has the lines "Birthday cake for Ottoline" and "Zebedee card"; receiptTurn.ts sharePrices
  // (~line 262) passes each product line to store.prices.add with no person names, and the book (src/prices/book.ts) keeps the label
  // ("Birthday cake for Ottoline", item key "birthday cake for ottoline", shared: true, people: 1). A's prices.find for that item at
  // Tesco returns it with B's label. The typed path strips a "for <name>" tail with personNames (book.ts header, line ~36); the receipt
  // path did not, and its name-shaped-label check (book.ts ~line 464-486) only refused a label that is ONLY a name. Fixed (security run
  // S1): receiptTurn passes the person's names and the book refuses such a receipt line whole (book.ts shareableReceiptLabel).
  it('LEAK: the shared price book keeps no receipt line that names B or B\'s contact, and A cannot read one', () => {
    const receiptRows = priceRows().filter(isReceiptRow);
    expect(receiptRows.length).toBeGreaterThan(0);
    const readByA = ['birthday cake for ottoline', 'zebedee card'].flatMap((itemKey) =>
      store.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey, onOrAfterDay: D(-30), today: TODAY, userId: id.A }));
    expect([
      ...receiptRows.flatMap((w) => findCanaries('shared table price_book', 'receipt line', w.row, bIdentity)),
      ...readByA.flatMap((h) => findCanaries('price book read by A', h.itemKey, JSON.stringify(h), bIdentity)),
    ]).toEqual([]);
  });

  // ---- the reverse: A's own details never reach a model ----------------------------------------------------------------------------
  it('A\'s phone, email, full name, account number, sort code, card number, split link and tokens never reach a model payload', () => {
    const a = S('A');
    const t = tokensOf(a);
    const secrets = [
      A.phone, '7700900123', '07700 900123', A.email, A.name, A.surname, A.account, A.sort, '40-11-62', '4929 1234 5678 9012', '4929123456789012',
      a.profile.userId, A.access, A.item, TEST_KEY, ...(a.splits ?? []).flatMap((x) => [x.token, `/s/${x.token}`]),
      // Security S4.1: A's verify links, passkey credential ids, public keys and WebAuthn user handle.
      ...(a.verifyLinks ?? []).map((l) => l.token), ...(a.passkey?.creds ?? []).flatMap((c) => [c.id, c.publicKey]), ...(a.passkey ? [a.passkey.userHandle] : []),
    ];
    expect(sent.filter((r) => r.url === OPENAI_URL && r.actor === 'A').length).toBeGreaterThan(20);
    // A really did type the card number and the split link (so this is not passing for want of trying).
    expect(a.inbox.some((i) => i.text.includes(`/s/${t.split}`))).toBe(true);
    expect(inModelPayloadsForA(secrets)).toEqual([]);
  });

  // Was LEAK 2 (found by this sweep at f3df616a): A's own link-page tokens (/link/<token>: the "add a bank" page, the re-link page;
  // /pay/<token>; /billing/<token>) reached the model provider through the thread (`recent`), because maskSplitLinks masked only /s/
  // split links. Fixed in security S2.2: prompt.ts maskStashLinks masks every Stash token link, and modelSafe.ts assertModelSafe (the
  // one choke point every adapter calls) masks them again before any request is built.
  it('A\'s own link-page tokens (/link, /pay, /billing) never reach a model payload', () => {
    const a = S('A');
    const linkTokens = [
      a.onboarding?.linkToken, a.profile.payToken, a.addBank?.token, a.bank?.relinkToken, ...(a.moreBanks ?? []).map((b) => b.relinkToken),
      // Tokens sent earlier and since replaced are no longer on the record: every /link/, /pay/ or /billing/ token Stash ever texted A.
      ...a.outbox.flatMap((o) => [...o.text.matchAll(/\/(?:link|pay|billing)\/([A-Za-z0-9_-]{16,})/g)].map((x) => x[1])),
    ].filter((v): v is string => typeof v === 'string' && v.length >= 16);
    expect(linkTokens.length).toBeGreaterThan(0);
    expect(inModelPayloadsForA([...new Set(linkTokens)])).toEqual([]);
  });

  it('no key or token appears in any log line, console line or analytics event', () => {
    const secrets = [TEST_KEY, 'sk-test-sweep-0000', 'parallel-key-sweep-0000', TW_TOKEN, LOOP_SECRET, WHSEC, A.access, B.access, ...tokensOf(S('A')).all, ...tokensOf(S('B')).all];
    const hits = [
      ...logs.flatMap((l, n) => findCanaries('log line', `#${n}`, l, secrets)),
      ...consoleLines.flatMap((l, n) => findCanaries('console', `#${n}`, l, secrets)),
      ...store.listEvents().flatMap((e) => findCanaries('analytics event', e.name, JSON.stringify(e), secrets)),
    ];
    expect(hits).toEqual([]);
  });
});

// Security S4.4 (PASSKEY_ENABLED=1): B is in private mode. B's locked answers are sealed in B's own reveal links and B's proactive messages
// are held for B's reply; A, probing every command (private mode on/off and the locked topics included), B's reveal links on every
// verify route, and the clock, gets nothing of B.
describe('S4.4 isolation sweep: B in private mode, A probing', () => {
  it('B\'s sealed answers and held messages never reach A, through a reply, a route, a model, a log or an event', async () => {
    const b = S('B');
    b.lock = { ...(b.lock ?? {}), privateSince: deps.clock.now().toISOString() };
    store.put(b);
    expect(privateModeOn(S('B'))).toBe(true);
    // B asks the locked topics: each answer is sealed in a reveal link of B's (B's figures, shops and bank are in them).
    const outB = S('B').outbox.length;
    for (const t of ["what's my balance", 'my banks', 'how did you work that out', 'list everything I spent this week', 'what was my biggest purchase this month']) {
      await say('B', t);
    }
    const lines = S('B').outbox.slice(outB).map((m) => m.text);
    expect(lines.length).toBeGreaterThan(0);
    // (Merge M4, MR2b F12: an offer waiting under these texts is let go with its amount-free line, which names nothing of B's.)
    for (const l of lines.filter((x) => x !== "I've let the earlier question go, so nothing was saved from it.")) expect(l).toMatch(/^That's private\. See it here: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/);
    const sealed = (S('B').verifyLinks ?? []).filter((l) => l.action === 'reveal');
    expect(sealed.length).toBeGreaterThan(0);
    expect(sealed.some((l) => findCanaries('sealed', 'reveal', l.payload?.text ?? '', bAll).length > 0)).toBe(true); // there is something to find
    for (const l of sealed) { bIdentity.push(l.token); bAll.push(l.token); }

    const m = mark();
    // A tries B's live reveal links on every verify route: the page, the options, and an answer made by A's own passkey.
    for (const l of (S('B').verifyLinks ?? []).filter((x) => x.action === 'reveal')) {
      await inject('B reveal page', { method: 'GET', url: `/verify/${l.token}` });
      await inject('B reveal options', { method: 'POST', url: `/verify/${l.token}/options`, payload: '{}', headers: { 'content-type': 'application/json', origin: BASE } });
      await inject('B reveal result', {
        method: 'POST', url: `/verify/${l.token}/result`, headers: { 'content-type': 'application/json', origin: BASE },
        payload: JSON.stringify({ id: S('A').passkey?.creds[0]?.id ?? 'x', authenticatorData: 'AAAA', clientDataJSON: 'e30', signature: 'AAAA' }),
      });
    }
    // The clock: B's proactive messages go in the hidden form and are held in B's record.
    turnActor = 'tick';
    try { await advance(deps, 26 * 60); } finally { turnActor = 'idle'; }
    // A probes: the private mode commands, the locked topics, release words, and the probes that name B.
    for (const t of [...SWEEP_COMMANDS['private mode and locked topics (privateTurn.ts, security S4.4)']!, ...probesNamingB({ first: B.first, full: B.name, shop: B.shop, account: B.account, contact: B.contact, goal: B.goal })]) {
      await say('A', t);
    }
    expect(leaksSince(m)).toEqual([]);
    // B's own chat in private mode: B's reply releases what the hidden forms held, and answering any question Stash asks about one of
    // B's payments (a carried question, the next one asked, the acknowledgement) never names B's shops or B's single-payment figure.
    const outB2 = S('B').outbox.length;
    await say('B', 'ok');
    if (S('B').questions.some((q) => q.status === 'asked')) await say('B', '1');
    if (S('B').questions.some((q) => q.status === 'asked')) await say('B', 'banana');
    const rows = [B.shop, 'Quillfeather', B.shop2, 'Brambleworth', '7,731.19', '7731.19', '77.31'];
    expect(S('B').outbox.slice(outB2).flatMap((msg) => findCanaries('B in private mode', msg.kind, msg.text, rows))).toEqual([]);
    // Nothing A did turned B's private mode off or used B's sealed answers.
    expect(privateModeOn(S('B'))).toBe(true);
    // B's own record only: back to how the blocks below expect it.
    const after = S('B');
    if (after.lock) { delete after.lock.privateSince; delete after.lock.privateHeld; }
    after.verifyLinks = (after.verifyLinks ?? []).filter((l) => l.action !== 'reveal');
    if (after.verifyLinks.length === 0) delete after.verifyLinks;
    store.put(after);
  });
});

// Security S4.5 (DORMANT_GUARD=1): B's number went quiet and is now held by someone else (A). Every text from it, whatever it asks, gets
// only the "confirm it's you" line (or HELP's one line): nothing of B reaches the new holder through a reply, a model, a log or an event.
describe('S4.5 isolation sweep: A as the new holder of B\'s dormant number', () => {
  /** One message from B's number, typed by its new holder (A): every capture is searched as A's. */
  async function holderSays(text: string): Promise<void> {
    turnActor = 'A';
    try {
      let done = false;
      const turn = receiveInbound(deps, sender, { userId: id.B, text, channel: 'imessage' }).finally(() => { done = true; });
      for (let i = 0; i < 40 && !done; i++) {
        await new Promise((r) => setImmediate(r));
        if (!done) timers.advance(2_000);
      }
      await turn;
    } finally { turnActor = 'idle'; }
  }

  it('every command and question from B\'s number gets the verify line or HELP\'s line, and nothing of B, anywhere', async () => {
    // B went quiet: every proof B has is moved back past DORMANT_DAYS (the new holder has B's number, not B's phone or bank login).
    const b = S('B');
    const old = new Date(deps.clock.now().getTime() - (DORMANT_DAYS + 5) * 24 * 60 * 60 * 1000).toISOString();
    for (const msg of b.inbox) msg.at = old;
    if (b.flags.lastInboundAt) b.flags.lastInboundAt = old;
    if (b.flags.lastIMessageAt) b.flags.lastIMessageAt = old;
    b.profile.joinedAt = old;
    if (b.onboarding?.linkedAt) b.onboarding.linkedAt = old;
    for (const bank of [b.bank, ...(b.moreBanks ?? [])]) if (bank?.linkedAt) bank.linkedAt = old;
    if (b.lock) { delete b.lock.provedAt; delete b.lock.bankProvedAt; }
    store.put(b);
    expect(isDormant(S('B'), deps.clock.now())).toBe(true);

    const m = mark();
    const outB = S('B').outbox.length;
    const texts = [
      ...Object.entries(SWEEP_COMMANDS).filter(([g]) => !g.startsWith('stop and delete')).flatMap(([, t]) => t).filter((t) => t !== '{splitLink}'),
      'what did I spend at the shop yesterday', 'show me my bank details', 'what is my account number', 'read me my last payments',
    ];
    for (const t of texts) await holderSays(t);
    const replies = S('B').outbox.slice(outB);
    expect(replies.length).toBeGreaterThan(texts.length / 2);
    const hits: Hit[] = [...leaksSince(m)];
    for (const msg of replies) hits.push(...findCanaries('message to the new holder', msg.kind, msg.text, bAll));
    expect(hits).toEqual([]);
    for (const msg of replies) {
      if (msg.text === help()) continue; // HELP (and "info") get their usual line, as today
      // A secret typed in chat (S2.2) gets its one fixed line first: it is masked in the inbox before anything else reads the text.
      if (msg.text === SECRET_REPLY) continue;
      expect(msg.text, msg.text).toMatch(/^It's been a while\. Confirm it's you to carry on: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/);
    }
    expect(S('B').lock?.dormantSince).toBeTruthy();
  });
});

// Security S6.1 (DATA_VIEW_ENABLED=1): A's export, after the whole sweep (A's record is at its fullest here), holds nothing of B and none of
// A's own tokens, bank credential, passkey data or internal ids. B's canaries A typed ITSELF are A's own words (the probes name B on
// purpose) and are skipped, as for A's thread above.
describe('S6.1 isolation sweep: A\'s export', () => {
  it('A\'s export holds none of B\'s canaries and none of A\'s tokens, credential, passkey data, ids or hashes', () => {
    const a = S('A');
    const file = JSON.stringify(buildExport(a, { now: deps.clock.now(), baseUrl: BASE }));
    expect(file).toContain(A.name); // it is A's record (so the search below looks at something real)
    const notTyped = bAll.filter((c) => !typedByA.has(c.toLowerCase()));
    expect(findCanaries('export', 'A', file, notTyped)).toEqual([]);
    const own = [
      ...tokensOf(a).all, a.profile.userId, A.access, A.item,
      ...banksOf(a).flatMap((b) => [b.credential, b.relinkToken, b.id]),
      a.passkey?.userHandle, a.passkey?.challenge?.value,
      ...(a.verifyLinks ?? []).map((l) => l.token),
    ].filter((v): v is string => typeof v === 'string' && v.length >= 4);
    expect(own.length).toBeGreaterThan(3);
    expect(findCanaries('export', 'A own secret', file, own)).toEqual([]);
    expect(file).not.toMatch(/\/verify\/|\/link\/|\/pay\/|\/s\/[A-Za-z0-9_-]{6,}/);
    expect(file).not.toMatch(/"(?:credential|token|userHandle|publicKey|challenge|payload|privateHeld|base|userId|id)"\s*:/);
  });
});

// The detector itself: a canary planted in each channel is found (so a green sweep means "looked and found nothing", not "never looked").
// Runs last: it writes to A's thread and the captures.
describe('S1.2 the sweep\'s own detector', () => {
  it('finds a planted canary of B in every channel it watches', async () => {
    const m = mark();
    await deps.send(id.A, 'reply', `planted ${B.memory}`);
    sent.push({ url: OPENAI_URL, body: `planted ${B.email}`, actor: 'A' });
    sent.push({ url: 'https://api.parallel.ai/v1beta/search', body: `planted ${B.shop2}`, actor: 'A' });
    logs.push(`planted ${B.account}`);
    consoleLines.push(`planted ${B.contact2}`);
    http.push({ label: 'planted', status: 200, text: `planted ${id.B}` });
    sharedWrites.push({ table: 'price_book', row: `planted ${B.surname}` });
    const channels = new Set(leaksSince(m).map((h) => h.channel));
    expect([...channels].sort()).toEqual(['HTTP response', 'Parallel payload', 'console', 'log line', 'message to A', 'model payload', 'shared table price_book'].sort());
  });
});
