// Task 8.9: waitlist holding mode. One welcome to every paid-waitlist buyer, one holding reply to anyone who texts, then silence.
//   - WAITLIST_MODE=1: every inbound text goes through the holding path only (no brain, no model, no account). The first text from a number
//     gets WAITLIST_HOLDING; later texts get nothing. Two texts at once get one reply. STOP marks the number opted out and (hardening R6)
//     gets the one opt-out confirmation normal mode sends.
//     A buyer and a non-buyer get the same line. The signature check and the repeat-drop still apply. Mode off: unchanged.
//   - runWelcome (npm run waitlist:welcome): a dry run by default; --send is idempotent; refunded / no-number / opted-out buyers skipped;
//     WhatsApp only as the approved template (no SID: no_template); iMessage only with LOOPMESSAGE_CAN_INITIATE=1 (else cannot_initiate);
//     a provider no is retryable, a timeout is never retried; the CSV of buyers not reached holds emails, never a number.
// No network: both apps are fake fetches.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { setFounderList } from '../src/billing/founders';
import { checkMessage } from '../src/copy/format';
import { WAITLIST_DELETED, WAITLIST_HOLDING, WAITLIST_WELCOME } from '../src/copy/waitlist';
import { optedOutHolding, stopSplitLinksLine } from '../src/copy/replies';
import { newSplitToken } from '../src/split/token';
import { admitInbound, receiveInbound } from '../src/server/inbound';
import { buildServer, type AppHandlers } from '../src/server/routes';
import type { Buyer } from '../src/server/earlyAccessBuyers';
import { createWaitlist } from '../src/server/waitlist';
import { createStore, newUserState } from '../src/store/store';
import { createSender, IMESSAGE_COLD_GAP_MS } from '../src/transport';
import { createPacer } from '../src/transport/loopmessage';
import { computeSignature } from '../src/transport/twilio';
import { WAITLIST_WELCOME_TEMPLATE } from '../src/transport/templates';
import { numberKey, runWelcome, unreachedCsv, waitlistEntry, waitlistMode, waitlistOptedOut, welcomeReport } from '../src/waitlist/holding';
import type { Deps, LlmClient, Store, UserView } from '../src/types';

const BASE = 'https://stash.example.test';
const TWILIO_TOKEN = 'twilio-test-token';
const LOOP_SECRET = 'loop-test-secret';
const NOW = '2026-11-11T12:00:00.000Z';
const BUYER = '+447700900111';
const STRANGER = '+447700900222';
const OTHER = '+447700900333';
const NG = '+2348031234567';
const SID_GB = `HX${'a'.repeat(32)}`;
const SID_EN = `HX${'b'.repeat(32)}`;

const PROVIDERS = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TWILIO_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, PUBLIC_BASE_URL: BASE,
};
/** Holding mode on; the allow-lists are deliberately left unset (holding mode does not read them). */
const HOLD = { ...PROVIDERS, WAITLIST_MODE: '1' };

const webDir = mkdtempSync(join(tmpdir(), 'stash-holding-'));
writeFileSync(join(webDir, 'waitlist.html'), '<h1>waitlist</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));
afterEach(() => setFounderList(null));

type Env = Record<string, string | undefined>;
interface Call { url: string; body: string; at: number }

/** A provider fetch that records every call. `answer` decides each response (default: accepted). */
function fakeFetch(answer: (n: number) => Response | Promise<Response> = () => new Response(JSON.stringify({ sid: 'SM1', message_id: 'lm1', success: true }), { status: 201 })) {
  const calls: Call[] = [];
  const f = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: String(init?.body ?? ''), at: Date.now() });
    return answer(calls.length);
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

/** The server wired the way server/index.ts wires it (real sender, real inbound lane), every provider call into a fake fetch. */
async function boot(env: Env, o: { store?: Store; answer?: Parameters<typeof fakeFetch>[0] } = {}) {
  const store = o.store ?? createStore();
  const clock = createClock(NOW);
  const { f, calls } = fakeFetch(o.answer);
  const { llm, n } = countingLlm();
  const send = createSender({ store, clock, env, fetchImpl: f });
  const deps: Deps = { store, clock, llm, send, baseUrl: BASE };
  const counts = { inbound: 0 };
  const no = () => { throw new Error('not used here'); };
  const handlers: AppHandlers = {
    onboard: async () => no(),
    inbound: (i) => { counts.inbound += 1; return receiveInbound(deps, send, i); },
    view: () => ({}) as UserView,
    scenario: async () => no(), setClock: async () => no(), advanceClock: async () => no(), reset: async () => no(),
    setWhatsApp: () => no(), setIMessage: () => no(),
  };
  let t = 1_800_000_000_000;
  const app = await buildServer({ store, clock, handlers, env, webDir, waitlist: createWaitlist(), now: () => t, providerFetch: f });
  return { app, store, calls, counts, llm: n, advance: (ms: number) => { t += ms; } };
}
type App = Awaited<ReturnType<typeof boot>>['app'];

const twilio = (app: App, from: string, body: string, sid: string, token = TWILIO_TOKEN) => {
  const params = { From: `whatsapp:${from}`, Body: body, MessageSid: sid };
  return app.inject({
    method: 'POST', url: '/webhooks/twilio',
    headers: { 'x-twilio-signature': computeSignature(token, `${BASE}/webhooks/twilio`, params) },
    payload: params,
  });
};
const loop = (app: App, from: string, text: string, id: string) => app.inject({
  method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET },
  payload: { event: 'message_inbound', webhook_id: `wh_${id}`, message_id: `m_${id}`, contact: from, text },
});
/** The holding reply is sent after the 200 has gone: let it finish. */
const settled = () => new Promise((r) => setTimeout(r, 20));

const twilioBodies = (calls: Call[]) => calls.filter((c) => c.url.includes('api.twilio.com')).map((c) => new URLSearchParams(c.body));
const loopBodies = (calls: Call[]) => calls.filter((c) => c.url.includes('loopmessage.com')).map((c) => JSON.parse(c.body) as { contact: string; text: string });

function account(store: Store, phone: string, extra: Partial<{ stopped: boolean }> = {}) {
  const s = newUserState({
    userId: `u_${phone.slice(-3)}`, name: 'Pat', phone, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false,
    consentAt: '2026-11-01T09:00:00.000Z', joinedAt: '2026-11-01T09:00:00.000Z', ...extra,
  }, []);
  s.flags.sendToWhatsApp = true;
  s.flags.channel = 'whatsapp';
  store.put(s);
  return s;
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the copy: the owner\'s words, word for word, within the copy rules', () => {
  it('the welcome and the holding line are exactly the brief\'s', () => {
    expect(WAITLIST_WELCOME).toBe(
      "Hi, it's Stash 👋 Thank you for joining the Stash Assistant waitlist. You're in. We'll keep you posted as we build and message you here as soon as the beta is ready for you. When it's live, Stash tells you what you can safely spend this week and each day, answers quick questions like 'can I afford this?' or 'spent £12 on lunch', warns you when a day goes over, and sends a short recap every Sunday. Nothing to do for now. Speak soon!",
    );
    expect(WAITLIST_HOLDING).toBe(
      "Thanks for your message! Stash isn't live yet, so I can't chat just now, sorry. We'll let you know as soon as it's up and running.",
    );
  });

  it('both pass checkMessage (length, one question mark at most, no banned word) even at the shortest limit', () => {
    for (const kind of ['welcome', 'reply', 'system'] as const) {
      expect(checkMessage(WAITLIST_WELCOME, kind), kind).toEqual([]);
      expect(checkMessage(WAITLIST_HOLDING, kind), kind).toEqual([]);
    }
  });

  it('the template is the welcome word for word: UTILITY, no variables, under WhatsApp\'s 1,024 characters', () => {
    expect(WAITLIST_WELCOME_TEMPLATE.name).toBe('waitlist_welcome');
    expect(WAITLIST_WELCOME_TEMPLATE.body).toBe(WAITLIST_WELCOME);
    expect(WAITLIST_WELCOME_TEMPLATE.category).toBe('UTILITY');
    expect(WAITLIST_WELCOME_TEMPLATE.vars).toEqual([]);
    expect(WAITLIST_WELCOME_TEMPLATE.body).not.toMatch(/\{\{/);
    expect(WAITLIST_WELCOME_TEMPLATE.body.length).toBeLessThanOrEqual(1024);
    expect(WAITLIST_WELCOME_TEMPLATE.envName('en_GB')).toBe('WA_TEMPLATE_WAITLIST_WELCOME_EN_GB');
    expect(WAITLIST_WELCOME_TEMPLATE.envName('en')).toBe('WA_TEMPLATE_WAITLIST_WELCOME_EN');
  });

  it('docs/whatsapp-templates.md records it for submission, and .env.example lists its SIDs and switches with no value', () => {
    const doc = readFileSync(new URL('../docs/whatsapp-templates.md', import.meta.url), 'utf8');
    const part = doc.split(/^#### /m).find((p) => p.startsWith('waitlist_welcome\n'));
    expect(part).toBeDefined();
    expect(/\*\*Body:\*\* `([^`]+)`/.exec(part!)?.[1]).toBe(WAITLIST_WELCOME);
    expect(/\*\*Category:\*\* (UTILITY|MARKETING)/.exec(part!)?.[1]).toBe('UTILITY');
    for (const lang of ['en_GB', 'en'] as const) expect(part).toContain(`\`${WAITLIST_WELCOME_TEMPLATE.envName(lang)}\``);
    const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
    for (const v of ['WA_TEMPLATE_WAITLIST_WELCOME_EN_GB', 'WA_TEMPLATE_WAITLIST_WELCOME_EN', 'WAITLIST_MODE', 'LOOPMESSAGE_CAN_INITIATE']) {
      expect(example).toMatch(new RegExp(`^${v}=$`, 'm'));
    }
  });

  it('a value that is not a Content SID counts as none', () => {
    expect(WAITLIST_WELCOME_TEMPLATE.sid({ WA_TEMPLATE_WAITLIST_WELCOME_EN_GB: 'not-a-sid' }, 'en_GB')).toBeNull();
    expect(WAITLIST_WELCOME_TEMPLATE.sid({ WA_TEMPLATE_WAITLIST_WELCOME_EN_GB: ` ${SID_GB} ` }, 'en_GB')).toBe(SID_GB);
    expect(WAITLIST_WELCOME_TEMPLATE.sid({ WA_TEMPLATE_WAITLIST_WELCOME_EN_GB: SID_GB }, 'en')).toBeNull();
  });

  it('the npm script exists and the CSV it writes is gitignored', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['waitlist:welcome']).toBe('bash scripts/run.sh scripts/waitlist-welcome.ts');
    expect(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8')).toMatch(/^data\/waitlist-unreached\.csv$/m);
  });
});

describe('the switch', () => {
  it('only WAITLIST_MODE=1 is on', () => {
    expect(waitlistMode({ WAITLIST_MODE: '1' })).toBe(true);
    expect(waitlistMode({ WAITLIST_MODE: ' 1 ' })).toBe(true);
    for (const v of [undefined, '', '0', 'true', 'yes', 'on']) expect(waitlistMode({ WAITLIST_MODE: v }), String(v)).toBe(false);
  });

  it('on: every whole number gets the holding door (listed, unlisted, account or not); not a whole number is still ignored', () => {
    const store = createStore();
    account(store, OTHER);
    const now = new Date(NOW);
    for (const env of [HOLD, { ...HOLD, ALLOWED_WHATSAPP_NUMBERS: BUYER }, { ...HOLD, ALLOWED_WHATSAPP_NUMBERS: '*', LAUNCH_DATE: '2026-12-01' }]) {
      for (const phone of [BUYER, STRANGER, OTHER]) {
        expect(admitInbound({ env, store, now, app: 'whatsapp', phone, text: 'hi' })).toBe('holding');
        expect(admitInbound({ env, store, now, app: 'imessage', phone, text: 'hi' })).toBe('holding');
      }
    }
    expect(admitInbound({ env: HOLD, store, now, app: 'whatsapp', phone: '12345', text: 'hi' })).toBe('ignore');
  });

  it('off: the doors are exactly as before (listed: the brain; not listed: ignored)', () => {
    const store = createStore();
    const now = new Date(NOW);
    const env = { ...PROVIDERS, ALLOWED_WHATSAPP_NUMBERS: BUYER };
    expect(admitInbound({ env, store, now, app: 'whatsapp', phone: BUYER, text: 'hi' })).toBe('brain');
    expect(admitInbound({ env, store, now, app: 'whatsapp', phone: STRANGER, text: 'hi' })).toBe('ignore');
    expect(admitInbound({ env: { ...env, WAITLIST_MODE: '0' }, store, now, app: 'whatsapp', phone: STRANGER, text: 'hi' })).toBe('ignore');
  });

  it('off: a listed number\'s text still reaches the brain and no holding line goes', async () => {
    const t = await boot({ ...PROVIDERS, ALLOWED_WHATSAPP_NUMBERS: BUYER });
    account(t.store, BUYER);
    await twilio(t.app, BUYER, 'hi', 'SM_off1');
    await settled();
    expect(t.counts.inbound).toBe(1);
    expect(twilioBodies(t.calls).map((p) => p.get('Body'))).not.toContain(WAITLIST_HOLDING);
    expect(t.store.getMeta().waitlist).toBeUndefined();
    await t.app.close();
  });
});

describe('the holding reply (WAITLIST_MODE=1)', () => {
  it('WhatsApp: the first text gets the line once; the second and third get nothing; no model, no brain, no account', async () => {
    const t = await boot(HOLD);
    const first = await twilio(t.app, STRANGER, 'Hi Stash', 'SM_1');
    expect(first.statusCode).toBe(200);
    expect(first.body).toContain('<Response></Response>');
    await settled();
    await twilio(t.app, STRANGER, 'hello?', 'SM_2');
    await twilio(t.app, STRANGER, 'can I afford a £60 jacket?', 'SM_3');
    await settled();
    const sent = twilioBodies(t.calls);
    expect(sent).toHaveLength(1);
    expect(sent[0].get('Body')).toBe(WAITLIST_HOLDING);
    expect(sent[0].get('To')).toBe(`whatsapp:${STRANGER}`);
    expect(t.llm.calls).toBe(0);
    expect(t.counts.inbound).toBe(0);
    expect(t.store.list()).toHaveLength(0);
    expect(waitlistEntry(t.store, STRANGER)?.holding).toBe('sent');
    expect(waitlistEntry(t.store, STRANGER)?.holdingRepliedAt).toBe(NOW);
    await t.app.close();
  });

  it('iMessage: the same, as free text to the number that just texted', async () => {
    const t = await boot(HOLD);
    await loop(t.app, STRANGER, 'Hi Stash', 'a');
    await settled();
    await loop(t.app, STRANGER, 'anyone there', 'b');
    await loop(t.app, STRANGER, 'hello', 'c');
    await settled();
    expect(loopBodies(t.calls)).toEqual([{ contact: STRANGER, text: WAITLIST_HOLDING }]);
    expect(t.llm.calls).toBe(0);
    expect(t.counts.inbound).toBe(0);
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();
  });

  it('one reply per number, ever, across both apps (the ledger is per number)', async () => {
    const t = await boot(HOLD);
    await twilio(t.app, STRANGER, 'hi', 'SM_x1');
    await settled();
    await loop(t.app, STRANGER, 'hi again', 'x2');
    await settled();
    expect(t.calls).toHaveLength(1);
    await t.app.close();
  });

  it('two texts at once get one reply (the claim is saved before the provider is asked)', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const t = await boot(HOLD, { answer: async () => { await gate; return new Response(JSON.stringify({ sid: 'SM9' }), { status: 201 }); } });
    const both = await Promise.all([twilio(t.app, STRANGER, 'hi', 'SM_c1'), twilio(t.app, STRANGER, 'Stash', 'SM_c2')]);
    expect(both.map((r) => r.statusCode)).toEqual([200, 200]); // answered at once, while the provider has not answered yet
    expect(waitlistEntry(t.store, STRANGER)?.holding).toBe('claimed');
    release();
    await settled();
    expect(twilioBodies(t.calls)).toHaveLength(1);
    await t.app.close();
  });

  it('the claim is in the ledger by the time the provider is asked', async () => {
    const store = createStore();
    let seen: string | undefined;
    const t = await boot(HOLD, { store, answer: () => { seen = waitlistEntry(store, STRANGER)?.holdingRepliedAt; return new Response('{}', { status: 201 }); } });
    await twilio(t.app, STRANGER, 'hi', 'SM_k1');
    await settled();
    expect(seen).toBe(NOW);
    await t.app.close();
  });

  it('a buyer and a non-buyer get the same line (the reply never shows who is on the waitlist), whatever the allow-list says', async () => {
    setFounderList({ phones: new Set([BUYER]), emails: new Set() });
    const t = await boot({ ...HOLD, ALLOWED_WHATSAPP_NUMBERS: '*', LAUNCH_DATE: '2026-12-01', WAITLIST_PAGE_URL: 'https://stashai.example/waitlist' });
    await twilio(t.app, BUYER, 'hi', 'SM_b1');
    await twilio(t.app, STRANGER, 'hi', 'SM_s1');
    await settled();
    const sent = twilioBodies(t.calls);
    expect(sent.map((p) => p.get('To')).sort()).toEqual([`whatsapp:${BUYER}`, `whatsapp:${STRANGER}`]);
    expect(new Set(sent.map((p) => p.get('Body')))).toEqual(new Set([WAITLIST_HOLDING]));
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();
  });

  // Hardening R6: STOP used to get nothing in holding mode; it now gets the same one-line confirmation as normal mode (carrier rules).
  it('STOP gets the one opt-out confirmation and marks the number opted out; nothing goes to it after, and the broadcast skips it', async () => {
    const t = await boot(HOLD);
    await twilio(t.app, STRANGER, 'STOP', 'SM_st1');
    await settled();
    await twilio(t.app, STRANGER, 'hi', 'SM_st2');
    await twilio(t.app, STRANGER, 'STOP', 'SM_st3'); // a second STOP: no second confirmation (as normal mode)
    await settled();
    expect(twilioBodies(t.calls).map((p) => [p.get('To'), p.get('Body')])).toEqual([[`whatsapp:${STRANGER}`, optedOutHolding()]]);
    expect(waitlistOptedOut(t.store, STRANGER)).toBe(true);
    const run = await runWelcome({
      buyers: [buyer({ phone: STRANGER })], store: t.store, clock: createClock(NOW), env: { ...PROVIDERS, WA_TEMPLATE_WAITLIST_WELCOME_EN_GB: SID_GB },
      send: true, fetchImpl: fakeFetch().f,
    });
    expect(run.rows[0]).toMatchObject({ outcome: 'skipped', why: 'opted out' });
    await t.app.close();
  });

  // Changed on 11 Nov 2026 (owner decision, question 106): "delete my data" used to get nothing and only opt the number out. It is now
  // actioned: a number with no account gets ONE confirmation and is opted out (test/waitlistDelete.spec.ts has the rest). STOP is as before.
  it('STOP after the holding reply: the opt-out confirmation only; "delete my data" gets its one confirmation, never a holding reply, and opts the number out', async () => {
    const t = await boot(HOLD);
    await twilio(t.app, STRANGER, 'hi', 'SM_d1');
    await settled();
    await twilio(t.app, STRANGER, 'stop', 'SM_d2');
    await twilio(t.app, OTHER, 'delete my data', 'SM_d3');
    await settled();
    const sent = twilioBodies(t.calls);
    expect(sent.map((p) => [p.get('To'), p.get('Body')]).sort()).toEqual([
      [`whatsapp:${STRANGER}`, WAITLIST_HOLDING],
      [`whatsapp:${STRANGER}`, optedOutHolding()], // hardening R6
      [`whatsapp:${OTHER}`, WAITLIST_DELETED],
    ].sort());
    expect(waitlistOptedOut(t.store, STRANGER)).toBe(true);
    expect(waitlistOptedOut(t.store, OTHER)).toBe(true);
    await t.app.close();
  });

  it('STOP from an account made before holding mode stops that account with the one confirmation; a stopped account gets nothing', async () => {
    const t = await boot(HOLD);
    account(t.store, OTHER);
    account(t.store, BUYER, { stopped: true });
    await twilio(t.app, OTHER, 'STOP', 'SM_a1');
    await twilio(t.app, BUYER, 'hi', 'SM_a2');
    await settled();
    expect(twilioBodies(t.calls).map((p) => [p.get('To'), p.get('Body')])).toEqual([[`whatsapp:${OTHER}`, optedOutHolding()]]); // hardening R6
    expect(t.store.findByPhone(OTHER)?.profile.stopped).toBe(true);
    expect(t.store.findByPhone(OTHER)?.outbox).toHaveLength(0);
    await t.app.close();
  });

  // Hardening R6 (found in round 2): the split-link warning rides on the STOP confirmation in holding mode too.
  it('STOP from an account with a working split link: the confirmation says the links ended; the page is dead after', async () => {
    const t = await boot(HOLD);
    const s = account(t.store, OTHER);
    s.splits = [{
      id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 4000, ownShareMinor: 2000, token: newSplitToken(), tokenAt: NOW,
      createdDay: '2026-11-09', createdAt: NOW, people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: 'STASH-AB2C' }],
    }];
    t.store.put(s);
    await twilio(t.app, OTHER, 'stop', 'SM_x1');
    await settled();
    const [only] = twilioBodies(t.calls).map((p) => p.get('Body'));
    expect(twilioBodies(t.calls)).toHaveLength(1);
    expect(only).toBe(`${optedOutHolding()} ${stopSplitLinksLine()}`);
    expect(checkMessage(only!, 'optout')).toEqual([]);
    expect(t.store.findByPhone(OTHER)?.profile.stopped).toBe(true);
    expect(Date.parse(t.store.findByPhone(OTHER)!.splits![0].tokenAt)).toBeLessThan(Date.parse('2000-01-01'));
    await t.app.close();
  });

  it('the signature check and the repeat-drop still apply', async () => {
    const t = await boot(HOLD);
    expect((await twilio(t.app, STRANGER, 'hi', 'SM_r1', 'wrong-token')).statusCode).toBe(403);
    await settled();
    expect(t.calls).toHaveLength(0);
    expect(waitlistEntry(t.store, STRANGER)).toBeUndefined();
    // The repeat-drop runs before the holding path: with the ledger wiped by hand, a provider's retry (same MessageSid) still sends nothing.
    await twilio(t.app, STRANGER, 'hi', 'SM_r2');
    await settled();
    expect(t.calls).toHaveLength(1);
    t.store.setMeta({ waitlist: {} });
    await twilio(t.app, STRANGER, 'hi', 'SM_r2');
    await settled();
    expect(t.calls).toHaveLength(1);
    expect(t.store.getMeta().waitlist).toEqual({});
    await t.app.close();
  });

  it('a definite refusal (4xx) gives the claim back, so the next text may get the line; no answer keeps it (never a second try)', async () => {
    const refused = await boot(HOLD, { answer: (n) => new Response(JSON.stringify({ code: 63015, message: 'no' }), { status: n === 1 ? 400 : 201 }) });
    await twilio(refused.app, STRANGER, 'hi', 'SM_f1');
    await settled();
    expect(waitlistEntry(refused.store, STRANGER)).toMatchObject({ holding: 'refused' });
    expect(waitlistEntry(refused.store, STRANGER)?.holdingRepliedAt).toBeUndefined();
    await twilio(refused.app, STRANGER, 'hi?', 'SM_f2');
    await settled();
    expect(twilioBodies(refused.calls)).toHaveLength(2);
    expect(waitlistEntry(refused.store, STRANGER)?.holding).toBe('sent');
    await refused.app.close();

    const lost = await boot(HOLD, { answer: () => { throw new Error('socket hang up'); } });
    await twilio(lost.app, STRANGER, 'hi', 'SM_u1');
    await settled();
    await twilio(lost.app, STRANGER, 'hi?', 'SM_u2');
    await settled();
    expect(twilioBodies(lost.calls)).toHaveLength(1);
    expect(waitlistEntry(lost.store, STRANGER)).toMatchObject({ holding: 'unsure', holdingRepliedAt: NOW });
    await lost.app.close();
  });

  it('the ledger is keyed by a hash of the number, never the number itself', async () => {
    const t = await boot(HOLD);
    await twilio(t.app, STRANGER, 'hi', 'SM_h1');
    await settled();
    const json = JSON.stringify(t.store.getMeta().waitlist);
    expect(json).not.toContain(STRANGER.slice(1));
    expect(Object.keys(t.store.getMeta().waitlist ?? {})).toEqual([numberKey(STRANGER)]);
    expect(numberKey('07700 900222')).toBe(numberKey(STRANGER));
    await t.app.close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

let seq = 0;
function buyer(over: Partial<Buyer> = {}): Buyer {
  seq += 1;
  return {
    sessionId: `cs_test_${seq}`, paidAt: '2026-11-01T10:00:00.000Z', email: `buyer${seq}@example.com`, phone: BUYER, app: 'whatsapp',
    amount: 100, currency: 'gbp', refunded: false, ...over,
  };
}

/** A pacer whose waits are recorded, not slept. */
function fakePacer() {
  let t = 0;
  const waits: number[] = [];
  const pacer = createPacer(IMESSAGE_COLD_GAP_MS, { now: () => t, sleep: async (ms) => { waits.push(ms); t += ms; } });
  return { pacer, waits };
}

const WA_SIDS = { WA_TEMPLATE_WAITLIST_WELCOME_EN_GB: SID_GB, WA_TEMPLATE_WAITLIST_WELCOME_EN: SID_EN };

describe('the welcome broadcast (npm run waitlist:welcome)', () => {
  const run = (o: { buyers: Buyer[]; store?: Store; env?: Env; send?: boolean; answer?: Parameters<typeof fakeFetch>[0]; at?: string }) => {
    const store = o.store ?? createStore();
    const { f, calls } = fakeFetch(o.answer);
    const p = fakePacer();
    return runWelcome({ buyers: o.buyers, store, clock: createClock(o.at ?? NOW), env: o.env ?? { ...PROVIDERS, ...WA_SIDS }, send: o.send ?? true, fetchImpl: f, pacer: p.pacer })
      .then((r) => ({ r, store, calls, waits: p.waits }));
  };

  it('the dry run sends nothing and saves nothing, and says who would get what with numbers masked', async () => {
    const { r, store, calls } = await run({ buyers: [buyer(), buyer({ phone: STRANGER, app: 'imessage' })], send: false });
    expect(calls).toHaveLength(0);
    expect(store.getMeta().waitlist).toBeUndefined();
    expect(r.rows.map((x) => x.outcome)).toEqual(['sent', 'cannot_initiate']);
    const report = welcomeReport(r);
    expect(report).toContain('DRY RUN');
    expect(report).toContain('would send');
    expect(report).not.toContain(BUYER);
    expect(report).not.toContain(STRANGER);
    expect(report).not.toContain('@example.com');
  });

  it('WhatsApp goes as the approved template (ContentSid, no Body, no variables); a re-run sends nothing more', async () => {
    const store = createStore();
    const first = await run({ buyers: [buyer()], store });
    expect(first.r.counts.sent).toBe(1);
    const p = twilioBodies(first.calls);
    expect(p).toHaveLength(1);
    expect(p[0].get('ContentSid')).toBe(SID_GB);
    expect(p[0].get('Body')).toBeNull();
    expect(p[0].get('ContentVariables')).toBeNull();
    expect(p[0].get('To')).toBe(`whatsapp:${BUYER}`);
    expect(waitlistEntry(store, BUYER)).toMatchObject({ welcome: 'sent', welcomedAt: NOW });
    const again = await run({ buyers: [buyer()], store });
    expect(again.calls).toHaveLength(0);
    expect(again.r.counts.already).toBe(1);
  });

  it('a Nigerian number uses the en SID; with only en_GB set it is no_template', async () => {
    const both = await run({ buyers: [buyer({ phone: NG })], at: '2026-11-11T11:00:00.000Z' });
    expect(twilioBodies(both.calls)[0].get('ContentSid')).toBe(SID_EN);
    const gbOnly = await run({ buyers: [buyer({ phone: NG })], env: { ...PROVIDERS, WA_TEMPLATE_WAITLIST_WELCOME_EN_GB: SID_GB } });
    expect(gbOnly.r.rows[0].outcome).toBe('no_template');
  });

  it('refunded buyers, buyers with no number and opted-out numbers are skipped; the same number twice gets one welcome', async () => {
    const store = createStore();
    account(store, OTHER, { stopped: true });
    const { r, calls } = await run({
      store,
      buyers: [buyer({ refunded: true, phone: STRANGER }), buyer({ phone: null }), buyer({ phone: OTHER }), buyer(), buyer()],
    });
    expect(r.rows.map((x) => [x.outcome, x.why])).toEqual([
      ['skipped', 'refunded'], ['skipped', 'no phone'], ['skipped', 'opted out'], ['sent', undefined], ['already', 'listed twice'],
    ]);
    expect(twilioBodies(calls).map((x) => x.get('To'))).toEqual([`whatsapp:${BUYER}`]);
    expect(waitlistEntry(store, STRANGER)).toBeUndefined();
  });

  it('WhatsApp with no SID: nothing is sent, no_template is recorded, and a re-run with the SID set sends it', async () => {
    const store = createStore();
    const none = await run({ buyers: [buyer()], store, env: { ...PROVIDERS } });
    expect(none.calls).toHaveLength(0);
    expect(none.r.counts.no_template).toBe(1);
    expect(waitlistEntry(store, BUYER)).toEqual({ welcome: 'no_template' });
    const later = await run({ buyers: [buyer()], store });
    expect(later.r.counts.sent).toBe(1);
  });

  it('iMessage without LOOPMESSAGE_CAN_INITIATE: cannot_initiate, nothing sent, and the buyer is in the CSV', async () => {
    const b = buyer({ phone: STRANGER, app: 'imessage', email: 'imsg@example.com' });
    const { r, calls, store } = await run({ buyers: [b] });
    expect(calls).toHaveLength(0);
    expect(r.counts.cannot_initiate).toBe(1);
    expect(waitlistEntry(store, STRANGER)).toEqual({ welcome: 'cannot_initiate' });
    expect(unreachedCsv(r)).toBe('email,reason\nimsg@example.com,cannot_initiate\n');
  });

  it('iMessage with LOOPMESSAGE_CAN_INITIATE=1: the welcome text, through the 2-minute pacer, once', async () => {
    const env = { ...PROVIDERS, ...WA_SIDS, LOOPMESSAGE_CAN_INITIATE: '1' };
    const store = createStore();
    const { r, calls, waits } = await run({ env, store, buyers: [buyer({ phone: STRANGER, app: 'imessage' }), buyer({ phone: OTHER, app: 'imessage' })] });
    expect(r.counts.sent).toBe(2);
    expect(loopBodies(calls)).toEqual([{ contact: STRANGER, text: WAITLIST_WELCOME }, { contact: OTHER, text: WAITLIST_WELCOME }]);
    expect(waits).toEqual([IMESSAGE_COLD_GAP_MS]);
    const again = await run({ env, store, buyers: [buyer({ phone: STRANGER, app: 'imessage' })] });
    expect(again.calls).toHaveLength(0);
  });

  it('the welcome is claimed before the provider is asked', async () => {
    const store = createStore();
    let seen: string | undefined;
    await run({ store, buyers: [buyer()], answer: () => { seen = waitlistEntry(store, BUYER)?.welcomedAt; return new Response('{}', { status: 201 }); } });
    expect(seen).toBe(NOW);
  });

  it('a provider no (4xx) records failed and stays retryable; a timeout or no answer is never retried (it may have arrived)', async () => {
    const store = createStore();
    const no = await run({ store, buyers: [buyer()], answer: () => new Response(JSON.stringify({ code: 21211 }), { status: 400 }) });
    expect(no.r.rows[0]).toMatchObject({ outcome: 'failed', why: 'Twilio 21211' });
    expect(waitlistEntry(store, BUYER)).toEqual({ welcome: 'failed' });
    expect(unreachedCsv(no.r)).toContain(',failed');
    const retry = await run({ store, buyers: [buyer()] });
    expect(retry.r.counts.sent).toBe(1);

    const lostStore = createStore();
    const lost = await run({ store: lostStore, buyers: [buyer()], answer: () => { throw new Error('socket hang up'); } });
    expect(lost.r.counts.unsure).toBe(1);
    expect(waitlistEntry(lostStore, BUYER)).toMatchObject({ welcome: 'unsure', welcomedAt: NOW });
    expect(unreachedCsv(lost.r)).toBe('email,reason\n');
    const after = await run({ store: lostStore, buyers: [buyer()] });
    expect(after.calls).toHaveLength(0);
    expect(after.r.counts.already).toBe(1);
  });

  it('nothing goes in the buyer\'s quiet hours (21:30 to 08:00 their time), and nothing is saved, so a day-time re-run sends it', async () => {
    const store = createStore();
    const night = await run({ store, buyers: [buyer()], at: '2026-11-11T22:00:00.000Z' });
    expect(night.calls).toHaveLength(0);
    expect(night.r.counts.quiet_hours).toBe(1);
    expect(store.getMeta().waitlist).toBeUndefined();
    const day = await run({ store, buyers: [buyer()] });
    expect(day.r.counts.sent).toBe(1);
  });

  it('ends with a count per result, and the CSV of buyers not reached holds emails and reasons, never a number', async () => {
    const env = { ...PROVIDERS }; // no SID
    const { r } = await run({
      env,
      buyers: [
        buyer({ email: 'a@example.com' }), buyer({ phone: STRANGER, app: 'imessage', email: 'b@example.com' }),
        buyer({ phone: null, email: 'c@example.com' }), buyer({ phone: OTHER, refunded: true, email: 'd@example.com' }),
      ],
    });
    expect(r.counts).toEqual({ sent: 0, already: 0, no_template: 1, cannot_initiate: 1, failed: 0, unsure: 0, quiet_hours: 0, skipped: 2 });
    const csv = unreachedCsv(r);
    expect(csv).toBe('email,reason\na@example.com,no_template\nb@example.com,cannot_initiate\nc@example.com,no phone\n');
    expect(csv).not.toMatch(/\d{6,}/);
    expect(welcomeReport(r)).toMatch(/sent 0, already 0, no_template 1, cannot_initiate 1, failed 0, unsure 0, quiet_hours 0, skipped 2$/);
  });

  it('makes no model call and reads no allow-list (the buyer list is the allow-list)', async () => {
    const { r } = await run({ buyers: [buyer({ phone: STRANGER })], env: { ...PROVIDERS, ...WA_SIDS, ALLOWED_WHATSAPP_NUMBERS: BUYER } });
    expect(r.counts.sent).toBe(1);
  });
});
