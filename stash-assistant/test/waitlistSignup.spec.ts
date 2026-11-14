// Owner decision of 11 Nov 2026 (question 105): in waitlist holding mode (WAITLIST_MODE=1) the public sign-up makes no accounts.
//   - POST /api/signup creates nothing and sends nothing, for anyone: a founder, a number written in the list by hand, a number that
//     already has an account, after launch too.
//   - The answer keeps its shape for everyone who passes the request-only checks: { ok, textFirst, chat } plus ONE fixed note in `beta`
//     (the field the beta note uses): Stash is not open yet, and people on the waitlist will hear when it opens.
//   - It never shows whether a number or an email has an account or is on the waitlist; the rate limits, the body cap and the origin
//     check stay.
//   - WAITLIST_MODE off: nothing changes (the beta note, the account for a founder).
// No network: every provider call goes to a fake fetch.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { onboardUser } from '../src/brain/onboard';
import { setFounderList } from '../src/billing/founders';
import { checkMessage } from '../src/copy/format';
import { TEXT_FIRST_LINE } from '../src/copy/linking';
import { betaSignupNote } from '../src/copy/replies';
import { waitlistSignupNote } from '../src/copy/waitlist';
import { receiveInbound } from '../src/server/inbound';
import { SIGNUP_BODY_LIMIT, SIGNUP_PER_IP, SIGNUP_PER_PHONE } from '../src/server/rateLimit';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createWaitlist } from '../src/server/waitlist';
import { createStore, newUserState, normalisePhone } from '../src/store/store';
import { createSender } from '../src/transport';
import { imessageAllowList, loopConfig } from '../src/transport/loopmessage';
import { allowList, twilioConfig } from '../src/transport/twilio';
import type { Deps, Store, UserView } from '../src/types';

const BASE = 'https://stash.example.test';
const SITE = 'https://stashai.example';
const WAITLIST_URL = 'https://stashai.example/waitlist';
const FOUNDER = '+447700900111';
const STRANGER = '+447700900222';
const LISTED = '+447700900333';
const KNOWN = '+447700900555';
const NOW = '2026-11-11T12:00:00.000Z';
const AFTER_LAUNCH = '2026-12-02T12:00:00.000Z';

const PROVIDERS = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio-test-token', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: 'loop-test-secret', LOOPMESSAGE_HANDLE: '+14155550199',
  PUBLIC_BASE_URL: BASE, SIGNUP_ALLOWED_ORIGINS: SITE, SIGNUP_PAGE_URL: 'https://stashai.example/assistant', WAITLIST_PAGE_URL: WAITLIST_URL,
};
/** The open allow-list, the beta on, a number listed by hand too. */
const OPEN = { ...PROVIDERS, ALLOWED_WHATSAPP_NUMBERS: `*,${LISTED}`, ALLOWED_IMESSAGE_NUMBERS: '*', LAUNCH_DATE: '2026-12-01' };
const HOLD = { ...OPEN, WAITLIST_MODE: '1' };

const webDir = mkdtempSync(join(tmpdir(), 'stash-waitlist-signup-'));
writeFileSync(join(webDir, 'waitlist.html'), '<h1>waitlist</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));
afterEach(() => setFounderList(null));
const founders = () => setFounderList({ phones: new Set([FOUNDER]), emails: new Set(['founder@example.com']) });

type Env = Record<string, string | undefined>;

/** The server wired the way server/index.ts wires it: real onboarding, the real sender, every provider call into `calls`. */
async function boot(env: Env, o: { at?: string; store?: Store; logs?: string[] } = {}) {
  const store = o.store ?? createStore();
  const clock = createClock(o.at ?? NOW);
  const calls: string[] = [];
  const fetchImpl = (async (url: string | URL) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ sid: 'SM1', message_id: 'lm1', success: true }), { status: 201 });
  }) as typeof fetch;
  const send = createSender({ store, clock, env, fetchImpl });
  const deps: Deps = { store, clock, llm: null, send, baseUrl: BASE };
  const counts = { onboard: 0 };
  const no = () => { throw new Error('not used here'); };
  const handlers: AppHandlers = {
    onboard: (i) => {
      counts.onboard += 1;
      return onboardUser(deps, {
        ...i,
        sendToWhatsApp: i.channel === 'whatsapp' && i.consent && allowList(env).includes(normalisePhone(i.phone)) && twilioConfig(env) !== null,
        sendToIMessage: i.channel === 'imessage' && i.consent && imessageAllowList(env).includes(normalisePhone(i.phone)) && loopConfig(env) !== null,
      });
    },
    inbound: (i) => receiveInbound(deps, send, i),
    view: () => ({}) as UserView,
    scenario: async () => no(), setClock: async () => no(), advanceClock: async () => no(), reset: async () => no(),
    setWhatsApp: () => no(), setIMessage: () => no(),
  };
  let t = 1_800_000_000_000;
  const app = await buildServer({ store, clock, handlers, env, webDir, waitlist: createWaitlist(), now: () => t, providerFetch: fetchImpl, log: (l) => o.logs?.push(l) });
  return { app, store, calls, counts, advance: (ms: number) => { t += ms; } };
}
type App = Awaited<ReturnType<typeof boot>>['app'];

const form = (over: Record<string, unknown> = {}) => ({
  name: 'Sam', phone: '07700 900111', email: 'founder@example.com', app: 'whatsapp', country: 'GB', consent: true, ...over,
});
const signup = (app: App, payload: object | string, headers: Record<string, string> = {}, ip = '203.0.113.9') =>
  app.inject({ method: 'POST', url: '/api/signup', remoteAddress: ip, headers: { 'content-type': 'application/json', ...headers }, payload });
/** Anything the sign-up would do after its answer has gone has finished by now. */
const settled = () => new Promise((r) => setTimeout(r, 20));

/** An account that has texted Stash (so outside holding mode a second sign-up may send it "You're already set up"). */
function trustedAccount(store: Store, phone: string) {
  const s = newUserState({
    userId: `u_${phone.slice(-3)}`, name: 'Pat', phone, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false,
    consentAt: '2026-11-01T09:00:00.000Z', joinedAt: '2026-11-01T09:00:00.000Z',
  }, []);
  s.flags.sendToWhatsApp = true;
  s.flags.channel = 'whatsapp';
  s.flags.lastInboundAt = '2026-11-11T11:00:00.000Z';
  store.put(s);
  return s;
}

describe('the note', () => {
  it('says Stash is not open yet and that people on the waitlist will hear when it opens, within the copy rules', () => {
    expect(waitlistSignupNote(null)).toBe("Stash isn't open yet. If you're on the waitlist, we'll message you as soon as it opens.");
    expect(waitlistSignupNote(WAITLIST_URL)).toBe(
      `Stash isn't open yet. If you're on the waitlist, we'll message you as soon as it opens. Not on it yet? Join the waitlist: ${WAITLIST_URL}`,
    );
    for (const note of [waitlistSignupNote(null), waitlistSignupNote(WAITLIST_URL)]) expect(checkMessage(note, 'reply')).toEqual([]);
  });
});

describe('POST /api/signup in waitlist holding mode (WAITLIST_MODE=1)', () => {
  it('a founder who would get an account in the beta gets none: nothing is created, nothing is sent, onboarding is never called', async () => {
    founders();
    const logs: string[] = [];
    const t = await boot(HOLD, { logs });
    const res = await signup(t.app, form());
    expect(res.statusCode).toBe(200);
    await settled();
    expect(t.counts.onboard).toBe(0);
    expect(t.store.list()).toHaveLength(0);
    expect(t.calls).toHaveLength(0);
    expect(t.store.getMeta().waitlist).toBeUndefined(); // nothing is written about the number either
    expect(logs.join('\n')).not.toContain(FOUNDER.slice(1));
    await t.app.close();
  });

  it('the answer includes a public holding state and waitlist link, alongside the compatible beta note', async () => {
    founders();
    const t = await boot(HOLD);
    const body = (await signup(t.app, form())).json();
    expect(body).toEqual({
      ok: true,
      holding: true,
      waitlist: WAITLIST_URL,
      textFirst: TEXT_FIRST_LINE,
      chat: { href: 'https://wa.me/14155238886?text=Hi%20Stash', to: '+14155238886', text: 'Hi Stash' },
      beta: waitlistSignupNote(WAITLIST_URL),
    });
    expect(body.beta).not.toBe(betaSignupNote(WAITLIST_URL));
    const im = (await signup(t.app, form({ app: 'imessage', phone: '+447700900444', email: 'x@example.com' }))).json();
    expect(im.chat).toEqual({ href: 'sms:+14155550199&body=Hi%20Stash', to: '+14155550199', text: 'Hi Stash' });
    expect(Object.keys(im).sort()).toEqual(['beta', 'chat', 'holding', 'ok', 'textFirst', 'waitlist']);
    expect(im.holding).toBe(true);
    expect(im.waitlist).toBe(WAITLIST_URL);
    await t.app.close();
  });

  it('with no waitlist address set, the note is the fixed sentence alone', async () => {
    const t = await boot({ ...HOLD, WAITLIST_PAGE_URL: undefined, PUBLIC_BASE_URL: undefined, SIGNUP_ALLOWED_ORIGINS: undefined });
    expect((await signup(t.app, form())).json().beta).toBe(waitlistSignupNote(null));
    await t.app.close();
  });

  it('the answer is the SAME for a founder, a stranger, a number listed by hand and a number that already has an account; none is changed', async () => {
    founders();
    const store = createStore();
    const known = trustedAccount(store, KNOWN);
    const before = JSON.stringify(known);
    const t = await boot(HOLD, { store });
    const answers: string[] = [];
    for (const [phone, email] of [[FOUNDER, 'founder@example.com'], [STRANGER, 'c@example.com'], [LISTED, 'l@example.com'], [KNOWN, 'k@example.com']]) {
      const res = await signup(t.app, form({ phone, email }), {}, `198.51.100.${answers.length + 1}`);
      expect(res.statusCode).toBe(200);
      answers.push(res.body);
      await settled();
    }
    expect(new Set(answers).size).toBe(1);
    expect(t.counts.onboard).toBe(0);
    expect(t.store.list()).toHaveLength(1); // only the account that was already there
    expect(JSON.stringify(t.store.findByPhone(KNOWN))).toBe(before); // not re-welcomed, no consent time moved, no "already set up" line
    expect(t.calls).toHaveLength(0);
    for (const a of answers) for (const leak of ['u_', FOUNDER.slice(1), 'founder@example.com', 'already']) expect(a).not.toContain(leak);
    await t.app.close();
  });

  it('after launch too: holding mode still makes nothing (the switch wins over the launch date)', async () => {
    const t = await boot(HOLD, { at: AFTER_LAUNCH });
    const res = await signup(t.app, form({ phone: STRANGER, email: 'c@example.com' }));
    await settled();
    expect(res.json().beta).toBe(waitlistSignupNote(WAITLIST_URL));
    expect(t.counts.onboard).toBe(0);
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();
  });

  it('the request-only checks stay: the form, the origin, the body cap and both rate limits', async () => {
    founders();
    const t = await boot(HOLD);
    expect((await signup(t.app, form({ consent: false }))).statusCode).toBe(400);
    expect((await signup(t.app, form({ phone: '12' }))).statusCode).toBe(400);
    expect((await signup(t.app, form({ email: 'not-an-email' }))).statusCode).toBe(400);
    expect((await signup(t.app, form(), { origin: 'https://evil.example' })).statusCode).toBe(403);
    const ok = await signup(t.app, form(), { origin: SITE });
    expect(ok.statusCode).toBe(200);
    expect(ok.headers['access-control-allow-origin']).toBe(SITE);
    expect((await signup(t.app, JSON.stringify({ ...form(), pad: 'x'.repeat(SIGNUP_BODY_LIMIT) }))).statusCode).toBe(413);
    await t.app.close();

    // Per phone: the limit per number, then 429 (each try from a new address, so the per-address limit is not what stops it).
    const p = await boot(HOLD);
    for (let n = 0; n < SIGNUP_PER_PHONE.limit; n++) expect((await signup(p.app, form(), {}, `198.51.100.${n + 1}`)).statusCode).toBe(200);
    expect((await signup(p.app, form(), {}, '198.51.100.99')).statusCode).toBe(429);
    await p.app.close();

    // Per address: the limit per address, then 429 (a new number each time).
    const a = await boot(HOLD);
    for (let n = 0; n < SIGNUP_PER_IP.limit; n++) {
      expect((await signup(a.app, form({ phone: `+4477009${String(10000 + n)}`, email: `p${n}@example.com` }))).statusCode).toBe(200);
    }
    expect((await signup(a.app, form({ phone: '+447700999999', email: 'last@example.com' }))).statusCode).toBe(429);
    expect(a.store.list()).toHaveLength(0);
    await a.app.close();
  });
});

describe('WAITLIST_MODE off: the sign-up is exactly as before', () => {
  it.each([[undefined], ['0'], ['true']])('WAITLIST_MODE=%s: a founder gets a pending account and the beta note', async (mode) => {
    founders();
    const t = await boot({ ...OPEN, WAITLIST_MODE: mode });
    const res = await signup(t.app, form());
    await settled();
    expect(res.json()).toEqual({
      ok: true, textFirst: TEXT_FIRST_LINE, chat: { href: 'https://wa.me/14155238886?text=Hi%20Stash', to: '+14155238886', text: 'Hi Stash' },
      beta: betaSignupNote(WAITLIST_URL),
    });
    expect(t.counts.onboard).toBe(1);
    expect(t.store.findByPhone(FOUNDER)?.outbox.map((m) => [m.kind, m.delivery?.status])).toEqual([['intro', 'held'], ['link', 'held']]);
    await t.app.close();
  });

  it('after launch: anyone signs up and the answer has no note at all', async () => {
    const t = await boot(OPEN, { at: AFTER_LAUNCH });
    const res = await signup(t.app, form({ phone: STRANGER, email: 'c@example.com' }));
    await settled();
    expect(Object.keys(res.json()).sort()).toEqual(['chat', 'ok', 'textFirst']);
    expect(t.store.findByPhone(STRANGER)).toBeDefined();
    await t.app.close();
  });
});
