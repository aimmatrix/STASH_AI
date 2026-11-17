// Owner decision of 11 Nov 2026 (question 106): in waitlist holding mode (WAITLIST_MODE=1) "delete my data" is ACTIONED.
//   - A number with an account (made before holding mode, or by hand): the normal delete flow works exactly as outside it: the ask,
//     DELETE inside the confirm window, the bank link ended, the subscription cancelled, removeUser, the one confirmation. Still no model
//     call and never the rest of the brain. A plain STOP keeps its holding-mode behaviour.
//   - A number with no account: everything the holding ledger holds about it goes except the hashed key and `optedOutAt`; ONE short
//     confirmation goes as free text, claimed before the provider is asked (two texts at once: one confirmation); after that every text
//     from the number gets nothing, as after STOP.
//   - Safe direction: never a second holding reply or welcome to a number that asked for deletion; never a model call in this mode.
// No network: both apps, the bank and Stripe are fakes.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { setFounderList } from '../src/billing/founders';
import { createBilling } from '../src/billing/portal';
import { DELETE_CONFIRM_WINDOW_MS } from '../src/brain/stop';
import { deleteAskSubscribed, deleteBillingLine } from '../src/copy/billing';
import { checkMessage } from '../src/copy/format';
import { deleteAsk, deleteCancelled, deleteDone, optedOutHolding } from '../src/copy/replies';
import { WAITLIST_DELETED, WAITLIST_HOLDING } from '../src/copy/waitlist';
import { receiveHoldingDelete, receiveInbound } from '../src/server/inbound';
import { buildServer, type AppHandlers } from '../src/server/routes';
import type { Buyer } from '../src/server/earlyAccessBuyers';
import { createWaitlist } from '../src/server/waitlist';
import { createStore, newUserState } from '../src/store/store';
import { createSender } from '../src/transport';
import { computeSignature } from '../src/transport/twilio';
import { numberKey, runWelcome, waitlistEntry, waitlistOptedOut } from '../src/waitlist/holding';
import type { Deps, LlmClient, Store, SubscriptionRecord, UserState, UserView } from '../src/types';
import { DELETE_BACKUPS_LINE } from '../src/copy/privacy';

const BASE = 'https://stash.example.test';
const TWILIO_TOKEN = 'twilio-test-token';
const LOOP_SECRET = 'loop-test-secret';
const NOW = '2026-11-11T12:00:00.000Z';
const STRANGER = '+447700900222';
const OTHER = '+447700900333';
const MEMBER = '+447700900444';
const SID_GB = `HX${'a'.repeat(32)}`;

const PROVIDERS = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TWILIO_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, PUBLIC_BASE_URL: BASE,
};
/** Holding mode on; the allow-lists are left unset (holding mode does not read them). */
const HOLD = { ...PROVIDERS, WAITLIST_MODE: '1' };

const webDir = mkdtempSync(join(tmpdir(), 'stash-holding-delete-'));
writeFileSync(join(webDir, 'waitlist.html'), '<h1>waitlist</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));
afterEach(() => setFounderList(null));

type Env = Record<string, string | undefined>;
interface Call { url: string; method: string; body: string }

/** One fake fetch for both apps and Stripe: every call recorded. `answer` decides each messaging response (default: accepted). */
function fakeFetch(answer: (n: number) => Response | Promise<Response> = () => new Response(JSON.stringify({ sid: 'SM1', message_id: 'lm1', success: true }), { status: 201 })) {
  const calls: Call[] = [];
  let messages = 0;
  const f = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, method: init?.method ?? 'GET', body: String(init?.body ?? '') });
    if (u.includes('api.stripe.com')) return new Response(JSON.stringify({ id: 'sub_live_1', status: 'canceled' }), { status: 200 });
    messages += 1;
    return answer(messages);
  }) as typeof fetch;
  return { f, calls };
}

/** A model that counts every call: holding mode must never reach it. */
function countingLlm() {
  const n = { calls: 0 };
  const llm: LlmClient = {
    classify: async () => { n.calls += 1; return null; },
    reply: async () => { n.calls += 1; return 'model reply'; },
    categorise: async () => { n.calls += 1; return null; },
  };
  return { llm, n };
}

/** The server wired the way server/index.ts wires it, holdingDelete included. `wired: false` leaves that handler out (an older server). */
async function boot(env: Env, o: { store?: Store; answer?: Parameters<typeof fakeFetch>[0]; wired?: boolean; stripe?: boolean } = {}) {
  const store = o.store ?? createStore();
  let nowMs = new Date(NOW).getTime();
  const clock = createClock(NOW);
  const { f, calls } = fakeFetch(o.answer);
  const { llm, n } = countingLlm();
  const send = createSender({ store, clock, env, fetchImpl: f });
  const revoked: string[] = [];
  const logs: string[] = [];
  const deps: Deps = { store, clock, llm, send, baseUrl: BASE, log: (l) => { logs.push(l); } };
  deps.bank = {
    providers: { truelayer: { revoke: async (credential: string) => { revoked.push(credential); } } },
    vault: { open: (sealed: string) => sealed.replace(/^sealed:/, '') },
  } as unknown as Deps['bank'];
  if (o.stripe !== false) deps.billing = createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: f });
  const counts = { inbound: 0 };
  const no = () => { throw new Error('not used here'); };
  const handlers: AppHandlers = {
    onboard: async () => no(),
    inbound: (i) => { counts.inbound += 1; return receiveInbound(deps, send, i); },
    view: () => ({}) as UserView,
    scenario: async () => no(), setClock: async () => no(), advanceClock: async () => no(), reset: async () => no(),
    setWhatsApp: () => no(), setIMessage: () => no(),
    ...(o.wired === false ? {} : { holdingDelete: (i: { phone: string; text: string; channel: 'whatsapp' | 'imessage' }) => receiveHoldingDelete(deps, { env, fetchImpl: f }, i) }),
  };
  const app = await buildServer({ store, clock, handlers, env, webDir, waitlist: createWaitlist(), now: () => 1_800_000_000_000, providerFetch: f, log: (l) => { logs.push(l); } });
  return {
    app, store, calls, counts, llm: n, revoked, logs,
    /** Moves the (virtual) clock on by `ms`. */
    later: async (ms: number) => { nowMs += ms; await clock.set(new Date(nowMs).toISOString()); },
  };
}
type World = Awaited<ReturnType<typeof boot>>;

let sidSeq = 0;
const twilio = (t: World, from: string, body: string) => {
  sidSeq += 1;
  const params = { From: `whatsapp:${from}`, Body: body, MessageSid: `SM_del_${sidSeq}` };
  return t.app.inject({
    method: 'POST', url: '/webhooks/twilio',
    headers: { 'x-twilio-signature': computeSignature(TWILIO_TOKEN, `${BASE}/webhooks/twilio`, params) },
    payload: params,
  });
};
const loop = (t: World, from: string, text: string) => {
  sidSeq += 1;
  return t.app.inject({
    method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET },
    payload: { event: 'message_inbound', webhook_id: `wh_del_${sidSeq}`, message_id: `m_del_${sidSeq}`, contact: from, text },
  });
};
/** The holding path works after the 200 has gone: let it finish. */
const settled = () => new Promise((r) => setTimeout(r, 25));
const say = async (t: World, from: string, body: string) => { await twilio(t, from, body); await settled(); };

const whatsapps = (t: World) => t.calls.filter((c) => c.url.includes('api.twilio.com')).map((c) => { const p = new URLSearchParams(c.body); return [p.get('To'), p.get('Body')]; });
const imessages = (t: World) => t.calls.filter((c) => c.url.includes('loopmessage.com')).map((c) => JSON.parse(c.body) as { contact: string; text: string });
// Hardening B9: a delete also deletes the Stripe customer (DELETE /v1/customers/…), so a cancel is a DELETE of a subscription only.
const stripeCancels = (t: World) => t.calls.filter((c) => c.url.includes('api.stripe.com/v1/subscriptions/') && c.method === 'DELETE').map((c) => c.url);
/** Hardening B9 (DAT-6): the delete confirmation ends with how long backups keep a copy. */
const withBackups = (text: string): string => `${text} ${DELETE_BACKUPS_LINE}`;

const SUB = (over: Partial<SubscriptionRecord> = {}): SubscriptionRecord => ({
  customerId: 'cus_1', subscriptionId: 'sub_live_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 0,
  currentPeriodEnd: '2026-12-09T09:00:00.000Z', lastInvoiceId: 'in_1', ...over,
});

/** An account made before holding mode: it has texted before, has transactions-free state, optionally a bank link and a subscription. */
function account(store: Store, phone: string, o: { bank?: boolean; sub?: SubscriptionRecord; stopped?: boolean } = {}): UserState {
  const s = newUserState({
    userId: `u_${phone.slice(-3)}`, name: 'Pat', phone, email: 'pat@example.com', personaId: 'sam', tz: 'Europe/London', dailyReminders: false,
    paused: Boolean(o.stopped), consentAt: '2026-11-01T09:00:00.000Z', joinedAt: '2026-11-01T09:00:00.000Z',
    ...(o.stopped ? { stopped: true, stoppedAt: '2026-11-05T09:00:00.000Z' } : {}),
    ...(o.sub ? { subscription: o.sub, paidAt: '2026-11-02T09:00:00.000Z' } : {}),
  }, []);
  s.flags.sendToWhatsApp = true;
  s.flags.channel = 'whatsapp';
  s.flags.lastInboundAt = '2026-11-10T09:00:00.000Z';
  if (o.bank) s.bank = { provider: 'truelayer', credential: 'sealed:refresh-token-1', accounts: [], ownNames: [], status: 'ok' } as unknown as UserState['bank'];
  store.put(s);
  return s;
}

function buyer(phone: string): Buyer {
  return { sessionId: 'cs_test_1', paidAt: '2026-11-01T10:00:00.000Z', email: 'buyer@example.com', phone, app: 'whatsapp', amount: 499, currency: 'gbp', refunded: false };
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the confirmation for a number with no account', () => {
  it('is one short line within the copy rules, with no figure and no question', () => {
    expect(WAITLIST_DELETED).toBe("I've cleared your messaging history and won't message you again. For payment or waitlist records, email support@stashai.co.uk.");
    for (const kind of ['reply', 'system'] as const) expect(checkMessage(WAITLIST_DELETED, kind)).toEqual([]);
    expect(WAITLIST_DELETED).not.toContain('?');
    expect(WAITLIST_DELETED.length).toBeLessThan(160);
  });
});

describe('holding mode, a number with NO account: "delete my data" is actioned', () => {
  it('everything the ledger held goes except the hashed key and optedOutAt; ONE confirmation goes; no account, no model, no brain', async () => {
    const t = await boot(HOLD);
    await say(t, STRANGER, 'Hi Stash'); // the one holding reply: the ledger now holds holdingRepliedAt and its result
    t.store.setMeta({ waitlist: { ...t.store.getMeta().waitlist, [numberKey(STRANGER)]: { ...waitlistEntry(t.store, STRANGER), welcomedAt: NOW, welcome: 'sent' } } });
    expect(Object.keys(waitlistEntry(t.store, STRANGER)!).sort()).toEqual(['holding', 'holdingRepliedAt', 'welcome', 'welcomedAt']);

    await say(t, STRANGER, 'delete my data');
    expect(waitlistEntry(t.store, STRANGER)).toEqual({ optedOutAt: NOW });
    expect(Object.keys(t.store.getMeta().waitlist ?? {})).toEqual([numberKey(STRANGER)]); // the hashed key, never the number
    expect(whatsapps(t)).toEqual([[`whatsapp:${STRANGER}`, WAITLIST_HOLDING], [`whatsapp:${STRANGER}`, WAITLIST_DELETED]]);
    expect(t.store.list()).toHaveLength(0);
    expect(t.llm.calls).toBe(0);
    expect(t.counts.inbound).toBe(0);
    await t.app.close();
  });

  it('after that every text from the number gets nothing, as after STOP: hello, START, and "delete my data" again', async () => {
    const t = await boot(HOLD);
    await say(t, STRANGER, 'delete my data');
    expect(whatsapps(t)).toEqual([[`whatsapp:${STRANGER}`, WAITLIST_DELETED]]);
    for (const text of ['hello', 'START', 'delete my data', 'DELETE', 'Hi Stash', 'erase my data']) await say(t, STRANGER, text);
    expect(whatsapps(t)).toHaveLength(1); // never a holding reply, never a second confirmation
    expect(waitlistEntry(t.store, STRANGER)).toEqual({ optedOutAt: NOW });
    expect(waitlistOptedOut(t.store, STRANGER)).toBe(true);
    expect(t.llm.calls).toBe(0);
    await t.app.close();
  });

  it('a number that asks before it ever said anything else gets the confirmation and never a holding reply; the welcome skips it', async () => {
    const t = await boot(HOLD);
    await say(t, OTHER, 'Delete my data please');
    await say(t, OTHER, 'hi');
    expect(whatsapps(t)).toEqual([[`whatsapp:${OTHER}`, WAITLIST_DELETED]]);
    const run = await runWelcome({
      buyers: [buyer(OTHER)], store: t.store, clock: createClock(NOW), env: { ...PROVIDERS, WA_TEMPLATE_WAITLIST_WELCOME_EN_GB: SID_GB },
      send: true, fetchImpl: fakeFetch().f,
    });
    expect(run.rows[0]).toMatchObject({ outcome: 'skipped', why: 'opted out' });
    expect(waitlistEntry(t.store, OTHER)).toEqual({ optedOutAt: NOW }); // the welcome wrote nothing back
    await t.app.close();
  });

  it('two "delete my data" at once get ONE confirmation, and the cut-down entry is saved before the provider is asked', async () => {
    const store = createStore();
    let seen: unknown;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const t = await boot(HOLD, {
      store,
      answer: async () => { seen = seen ?? waitlistEntry(store, STRANGER); await gate; return new Response(JSON.stringify({ sid: 'SM9' }), { status: 201 }); },
    });
    const both = await Promise.all([twilio(t, STRANGER, 'delete my data'), twilio(t, STRANGER, 'delete my data')]);
    expect(both.map((r) => r.statusCode)).toEqual([200, 200]); // answered at once, while the provider has not answered yet
    await settled();
    expect(seen).toEqual({ optedOutAt: NOW });
    release();
    await settled();
    expect(whatsapps(t)).toEqual([[`whatsapp:${STRANGER}`, WAITLIST_DELETED]]);
    await t.app.close();
  });

  it('iMessage: the same, as free text to the number that just texted', async () => {
    const t = await boot(HOLD);
    await loop(t, STRANGER, 'delete my account');
    await settled();
    await loop(t, STRANGER, 'hello');
    await settled();
    expect(imessages(t)).toEqual([{ contact: STRANGER, text: WAITLIST_DELETED }]);
    expect(waitlistEntry(t.store, STRANGER)).toEqual({ optedOutAt: NOW });
    await t.app.close();
  });

  it.each([
    ['says no (4xx)', () => new Response(JSON.stringify({ code: 63015, message: 'no' }), { status: 400 })],
    ['does not answer', () => { throw new Error('socket hang up'); }],
  ])('when the provider %s the data is still gone and the confirmation is never tried again', async (_n, answer) => {
    const t = await boot(HOLD, { answer: answer as () => Response });
    await say(t, STRANGER, 'delete my data');
    await say(t, STRANGER, 'delete my data');
    await say(t, STRANGER, 'hi');
    expect(whatsapps(t)).toHaveLength(1);
    expect(waitlistEntry(t.store, STRANGER)).toEqual({ optedOutAt: NOW });
    await t.app.close();
  });

  it('a number that had texted STOP: a later "delete my data" removes what is still held, confirms once, and keeps the first opt-out time', async () => {
    const t = await boot(HOLD);
    await say(t, STRANGER, 'hi');
    await say(t, STRANGER, 'STOP');
    await t.later(60_000);
    await say(t, STRANGER, 'delete my data');
    expect(waitlistEntry(t.store, STRANGER)).toEqual({ optedOutAt: NOW }); // the STOP's time, not the later one
    // Hardening R6: the STOP now gets its one opt-out confirmation, as in normal mode.
    expect(whatsapps(t)).toEqual([[`whatsapp:${STRANGER}`, WAITLIST_HOLDING], [`whatsapp:${STRANGER}`, optedOutHolding()], [`whatsapp:${STRANGER}`, WAITLIST_DELETED]]);
    await t.app.close();
  });

  it('a number whose entry is already only the opt-out (STOP and nothing else) has nothing left to delete: nothing is sent for the delete', async () => {
    const t = await boot(HOLD);
    await say(t, OTHER, 'STOP');
    await say(t, OTHER, 'delete my data');
    expect(whatsapps(t)).toEqual([[`whatsapp:${OTHER}`, optedOutHolding()]]); // hardening R6: the STOP's own confirmation only
    expect(waitlistEntry(t.store, OTHER)).toEqual({ optedOutAt: NOW });
    await t.app.close();
  });

  it('a holding reply still at the provider when the delete arrives writes nothing back into the cut-down entry', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const t = await boot(HOLD, { answer: async (n) => { if (n === 1) await gate; return new Response(JSON.stringify({ sid: `SM${n}` }), { status: 201 }); } });
    await twilio(t, STRANGER, 'hi'); // claimed, the provider has not answered
    await settled();
    await say(t, STRANGER, 'delete my data');
    release();
    await settled();
    expect(waitlistEntry(t.store, STRANGER)).toEqual({ optedOutAt: NOW });
    await t.app.close();
  });

  it('a ledger that cannot be saved: nothing is confirmed (never a confirmation of a deletion that did not happen)', async () => {
    const t = await boot(HOLD);
    const real = t.store.setMeta.bind(t.store);
    t.store.setMeta = () => { throw new Error('disk full'); };
    await say(t, STRANGER, 'delete my data');
    t.store.setMeta = real;
    expect(t.calls).toHaveLength(0);
    await t.app.close();
  });
});

describe('holding mode, a number WITH an account: the normal delete flow, and only that', () => {
  it('the ask, then DELETE: the bank link is ended, the subscription cancelled, the person removed, one confirmation; no model, no brain', async () => {
    const t = await boot(HOLD);
    account(t.store, MEMBER, { bank: true, sub: SUB() });
    await say(t, MEMBER, 'delete my data');
    expect(whatsapps(t)).toEqual([[`whatsapp:${MEMBER}`, deleteAskSubscribed()]]);
    expect(t.store.findByPhone(MEMBER)?.flags.deleteAskedAt).toBe(NOW);
    expect(t.store.findByPhone(MEMBER)?.inbox.map((m) => m.text)).toEqual(['delete my data']); // in their thread, like any text

    await say(t, MEMBER, 'DELETE');
    expect(t.store.findByPhone(MEMBER)).toBeUndefined();
    expect(t.store.list()).toHaveLength(0);
    expect(t.revoked).toEqual(['refresh-token-1']);
    expect(stripeCancels(t)).toEqual(['https://api.stripe.com/v1/subscriptions/sub_live_1']);
    expect(whatsapps(t)).toEqual([
      [`whatsapp:${MEMBER}`, deleteAskSubscribed()],
      [`whatsapp:${MEMBER}`, withBackups(`${deleteDone({ paid: false, bank: 'done' })} ${deleteBillingLine('done')}`)],
    ]);
    expect(t.llm.calls).toBe(0);
    expect(t.counts.inbound).toBe(0); // the brain's own entry was never used
    expect(waitlistEntry(t.store, MEMBER)).toEqual({ optedOutAt: NOW }); // the ledger keeps only what stops any later text

    for (const text of ['hi', 'delete my data', 'START']) await say(t, MEMBER, text);
    expect(whatsapps(t)).toHaveLength(2); // never a holding reply to a number that asked for deletion
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();
  });

  it('works whatever the allow-lists say and for an account with no subscription or bank (the plain ask and the plain confirmation)', async () => {
    const t = await boot({ ...HOLD, ALLOWED_WHATSAPP_NUMBERS: OTHER });
    account(t.store, MEMBER);
    await say(t, MEMBER, 'erase my data');
    await say(t, MEMBER, 'delete');
    expect(whatsapps(t)).toEqual([[`whatsapp:${MEMBER}`, deleteAsk({ paid: false })], [`whatsapp:${MEMBER}`, withBackups(deleteDone({ paid: false, bank: 'none' }))]]);
    expect(t.store.findByPhone(MEMBER)).toBeUndefined();
    expect(stripeCancels(t)).toHaveLength(0);
    await t.app.close();
  });

  it('a plain no keeps everything: one line, nothing deleted, and nothing more from holding mode', async () => {
    const t = await boot(HOLD);
    account(t.store, MEMBER, { bank: true });
    await say(t, MEMBER, 'delete my data');
    await say(t, MEMBER, 'no');
    expect(whatsapps(t).map((m) => m[1])).toEqual([deleteAsk({ paid: false }), deleteCancelled()]);
    expect(t.store.findByPhone(MEMBER)).toBeDefined();
    expect(t.store.findByPhone(MEMBER)?.flags.deleteAskedAt).toBeUndefined();
    expect(t.revoked).toEqual([]);
    await say(t, MEMBER, 'DELETE'); // the request is over: a bare DELETE is just a word
    await say(t, MEMBER, 'hi');
    expect(whatsapps(t)).toHaveLength(2);
    expect(t.store.findByPhone(MEMBER)).toBeDefined();
    await t.app.close();
  });

  it('DELETE after the confirm window deletes nothing; it is told the request timed out (hardening C7)', async () => {
    const t = await boot(HOLD);
    account(t.store, MEMBER, { bank: true, sub: SUB() });
    await say(t, MEMBER, 'delete my data');
    await t.later(DELETE_CONFIRM_WINDOW_MS + 1_000);
    await say(t, MEMBER, 'DELETE');
    expect(t.store.findByPhone(MEMBER)).toBeDefined();
    expect(t.revoked).toEqual([]);
    expect(stripeCancels(t)).toHaveLength(0);
    // Hardening C7 (UX-15): was "sends nothing"; the late DELETE now gets the one timed-out line.
    expect(whatsapps(t)).toHaveLength(2);
    expect(whatsapps(t)[1][1]).toBe('That request timed out. Say "delete my data" to start again.');
    await t.app.close();
  });

  it('any other text while the answer is awaited ends the request and gets nothing: no model, no brain, no holding reply', async () => {
    const t = await boot(HOLD);
    account(t.store, MEMBER, { bank: true });
    await say(t, MEMBER, 'delete my data');
    await say(t, MEMBER, 'can I afford a £60 jacket?');
    expect(t.store.findByPhone(MEMBER)?.flags.deleteAskedAt).toBeUndefined();
    await say(t, MEMBER, 'DELETE');
    expect(t.store.findByPhone(MEMBER)).toBeDefined();
    expect(whatsapps(t)).toHaveLength(1); // only the ask
    expect(t.llm.calls).toBe(0);
    expect(t.counts.inbound).toBe(0);
    await t.app.close();
  });

  it('STOP keeps its holding-mode behaviour (stopped, no confirmation) and ends a waiting delete request: a later DELETE deletes nothing', async () => {
    const t = await boot(HOLD);
    account(t.store, MEMBER, { bank: true });
    await say(t, MEMBER, 'delete my data');
    await say(t, MEMBER, 'STOP');
    expect(t.store.findByPhone(MEMBER)?.profile.stopped).toBe(true);
    expect(t.store.findByPhone(MEMBER)?.flags.deleteAskedAt).toBeUndefined();
    await say(t, MEMBER, 'DELETE');
    expect(t.store.findByPhone(MEMBER)).toBeDefined();
    expect(whatsapps(t)).toHaveLength(1); // only the ask: STOP got nothing, DELETE got nothing
    await t.app.close();
  });

  it('a stopped account can still delete (it is the person\'s own request)', async () => {
    const t = await boot(HOLD);
    account(t.store, MEMBER, { stopped: true });
    await say(t, MEMBER, 'hi'); // a stopped person's other texts get nothing
    expect(t.calls).toHaveLength(0);
    await say(t, MEMBER, 'delete my data');
    await say(t, MEMBER, 'DELETE');
    expect(whatsapps(t).map((m) => m[1])).toEqual([deleteAsk({ paid: false }), withBackups(deleteDone({ paid: false, bank: 'none' }))]);
    expect(t.store.findByPhone(MEMBER)).toBeUndefined();
    await t.app.close();
  });

  it('a subscription that cannot be cancelled never stops the delete: the person is removed and ONE operator line names the subscription', async () => {
    const t = await boot(HOLD, { stripe: false });
    account(t.store, MEMBER, { sub: SUB() });
    await say(t, MEMBER, 'delete my data');
    await say(t, MEMBER, 'DELETE');
    expect(t.store.findByPhone(MEMBER)).toBeUndefined();
    expect(t.logs.filter((l) => l.includes('billing needs a manual cancel'))).toEqual(['billing needs a manual cancel: delete, subscription sub_live_1, payments not set up']);
    expect(whatsapps(t).at(-1)?.[1]).toBe(withBackups(`${deleteDone({ paid: false, bank: 'none' })} ${deleteBillingLine('failed')}`));
    await t.app.close();
  });

  it('on iMessage the flow answers on iMessage', async () => {
    const t = await boot(HOLD);
    account(t.store, MEMBER);
    await loop(t, MEMBER, 'delete my data');
    await settled();
    await loop(t, MEMBER, 'DELETE');
    await settled();
    expect(imessages(t)).toEqual([{ contact: MEMBER, text: deleteAsk({ paid: false }) }, { contact: MEMBER, text: withBackups(deleteDone({ paid: false, bank: 'none' })) }]);
    expect(whatsapps(t)).toHaveLength(0);
    expect(t.store.findByPhone(MEMBER)).toBeUndefined();
    await t.app.close();
  });

  it('a server without the delete handler never confirms anything: the number is opted out and the account is untouched', async () => {
    const t = await boot(HOLD, { wired: false });
    account(t.store, MEMBER, { bank: true });
    await say(t, MEMBER, 'delete my data');
    await say(t, MEMBER, 'DELETE');
    expect(t.calls).toHaveLength(0);
    expect(t.store.findByPhone(MEMBER)).toBeDefined();
    expect(waitlistOptedOut(t.store, MEMBER)).toBe(true);
    await t.app.close();
  });
});

describe('WAITLIST_MODE off: nothing here runs', () => {
  it('a listed account\'s "delete my data" goes to the brain as before, and no ledger is written', async () => {
    const t = await boot({ ...PROVIDERS, ALLOWED_WHATSAPP_NUMBERS: MEMBER });
    account(t.store, MEMBER);
    await say(t, MEMBER, 'delete my data');
    expect(t.counts.inbound).toBe(1);
    expect(whatsapps(t)).toEqual([[`whatsapp:${MEMBER}`, deleteAsk({ paid: false })]]);
    expect(t.store.getMeta().waitlist).toBeUndefined();
    await t.app.close();
  });
});
