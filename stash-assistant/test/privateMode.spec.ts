// Security run S4.4: private mode (PASSKEY_ENABLED=1, opt-in). Through the real router, scheduler and verify routes, with a fake bank
// linked through the real link path (test/support/fakeBank.ts) and the software authenticator making real ES256 answers.
//
// The base for "identical" is a twin world: the same person, bank and clock, built the same way, with private mode off. Nothing reaches
// the network (test/setup.ts makes global fetch throw; the bank is a fake fetch).
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, PROACTIVE_KINDS, refresh } from '../src/brain/context';
import { moneyFacts } from '../src/brain/openChat';
import { buildReplySystemPrompt } from '../src/brain/prompt';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { advanceTo } from '../src/scheduler/scheduler';
import { londonAt } from '../src/clock';
import { clearVerifiedHooks } from '../src/lock/verifyLink';
import { enrol, startEnrol } from '../src/lock/passkey';
import { HIDDEN_GENERAL, HIDDEN_LINES, HIDDEN_TEMPLATE_FOR, HIDDEN_TEMPLATES, hiddenFormText } from '../src/lock/hiddenForm';
import {
  HIDDEN_REPLY_WINDOW_MS, LOCKED_KINDS, LOCKED_TOPICS, heldOfKind, privateModeOn, privateProactive,
} from '../src/lock/privateMode';
import { KIND_RULES, TEMPLATES } from '../src/transport/templates';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import * as sec from '../src/copy/security';
import { bankWorld, type BankItem } from './support/fakeBank';
import { softAuthenticator, type SoftAuthenticator } from './helpers/softAuthenticator';
import type { ChatContext, LlmClient, OutboundKind, OutboundMessage, SendFn, SendOptions } from '../src/types';

const BASE = 'https://stash.test';
const MON = '2026-11-16';
const START = londonAt(MON, '09:00').toISOString();
const HOUR = 60 * 60 * 1000;

afterEach(() => { vi.unstubAllEnvs(); clearVerifiedHooks(); });

type Env = Record<string, string>;
const ON: Env = { PASSKEY_ENABLED: '1', BALANCE_ENABLED: '1', MULTI_BANK_ENABLED: '1', OPEN_CHAT_ENABLED: '1' };
/** The balance the fake bank's accounts report (pence): a canary for the locked balance. */
const BALANCE = 123456;

const LINK_LINE = /^That's private\. See it here: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/;
const tokenIn = (text: string): string => /\/verify\/([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';
const texts = (out: OutboundMessage[]) => out.map((m) => m.text);

/** One person (Sam) with a linked fake bank, the verify routes, and a passkey. `priv`: private mode on from the start. */
async function world(env: Env = ON, o: { priv?: boolean; passkey?: boolean; llm?: LlmClient } = {}) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const w = await bankWorld({ clock: 'virtual', start: START });
  if (o.llm) w.deps.llm = o.llm;
  const st = w.store.require(w.userId);
  for (const a of st.bank!.accounts) a.balance = BALANCE;
  st.bank!.balanceAt = START;
  w.store.put(st);
  const app: FastifyInstance = fastify();
  await app.register(formbody);
  registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...w.env, ...env, PUBLIC_BASE_URL: BASE } as Record<string, string>, baseUrl: BASE });
  const s = () => w.store.require(w.userId);
  let auth: SoftAuthenticator | undefined;
  if (o.passkey !== false) {
    auth = softAuthenticator();
    const p = s();
    const opts = { baseUrl: BASE, env: { PASSKEY_ENABLED: '1' } };
    const started = startEnrol(p, opts, 'test-enrol', w.clock.now());
    if (!started.ok) throw new Error(started.why);
    const added = enrol(p, opts, auth.create({ challenge: started.options.challenge, rpId: started.options.rp.id, origin: BASE, userHandle: started.options.user.id }), 'test-enrol', w.clock.now());
    if (!added.ok) throw new Error(added.why);
    // Final-review rework (lock/strength.ts): the person's Face ID was added a day ago, so it can pass a strong check (export, reveal, off).
    for (const c of p.passkey!.creds) c.addedAt = new Date(w.clock.now().getTime() - 24 * 60 * 60 * 1000).toISOString() as never;
    w.store.put(p);
  }
  if (o.priv) {
    const p = s();
    p.lock = { ...(p.lock ?? {}), privateSince: w.clock.now().toISOString() };
    w.store.put(p);
  }
  const say = (text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'whatsapp' });
  const post = (token: string, step: 'options' | 'result', body: unknown = {}) =>
    app.inject({ method: 'POST', url: `/verify/${token}/${step}`, headers: { 'content-type': 'application/json', origin: BASE }, payload: JSON.stringify(body) });
  /** One whole Face ID check through HTTP: options, the authenticator, result. */
  const check = async (token: string, a: SoftAuthenticator = auth ?? softAuthenticator()) => {
    const opt = await post(token, 'options');
    if (opt.statusCode !== 200) return { mode: 'dead', status: opt.statusCode, body: {} as { ok?: boolean; reveal?: string } };
    const o2 = opt.json() as { mode: string; publicKey: { challenge: string; rp?: { id: string }; rpId?: string; user?: { id: string } } };
    const pk = o2.publicKey;
    const answer = o2.mode === 'create'
      ? a.create({ challenge: pk.challenge, rpId: pk.rp!.id, origin: BASE, userHandle: pk.user!.id })
      : a.get({ challenge: pk.challenge, rpId: pk.rpId!, origin: BASE });
    const res = await post(token, 'result', answer);
    return { mode: o2.mode, status: res.statusCode, body: res.json() as { ok?: boolean; reveal?: string } };
  };
  return { ...w, app, s, say, check, auth };
}
type World = Awaited<ReturnType<typeof world>>;

/** Everything said to the person since `n` messages. */
const since = (w: World, n: number) => w.s().outbox.slice(n);

// The locked topics, each with a probe whose normal answer states it (lock/privateMode.ts LOCKED_TOPICS). payee_details: verify-first
// finding, no chat answer shows stored pay-back details in full (payeeTurn and "what do you know" show the last four digits only).
const LOCKED_PROBES: [topic: string, probe: string][] = [
  ['balance', "what's my balance"],
  ['bank_list', 'my banks'],
  ['income', 'how did you work that out'],
  ['payments', 'what was my biggest purchase this month'],
  ['payments', 'list everything I spent this week'],
];
/** Still answered in chat: left to spend, week and category totals, goals, logging a spend (and help, bills, an afford question). */
const OPEN_PROBES = [
  'what can I spend today', "how's my week going", 'how much have I got left this week', 'what bills are coming up', 'my goals',
  'I want to save £300 for a new laptop by June', '1', 'spent £12 on lunch', 'help', 'can I afford a £60 jacket this week?',
  'what can I spend today',
];

describe('S4.4 private mode: turning it on and off', () => {
  it('"private mode on" needs one glance; it is on only after the check, with one S6.4 notice', async () => {
    const w = await world();
    const out = await w.say('private mode on');
    expect(texts(out)).toHaveLength(1);
    expect(out[0]!.text).toMatch(/^To turn on private mode, confirm it's you: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/);
    expect(privateModeOn(w.s())).toBe(false); // nothing changes before the check
    const r = await w.check(tokenIn(out[0]!.text));
    expect(r).toMatchObject({ mode: 'get', status: 200, body: { ok: true } });
    expect(r.body.reveal).toBeUndefined();
    expect(privateModeOn(w.s())).toBe(true);
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_PRIVATE_ON);
    expect(texts(await w.say('private mode on'))).toEqual([sec.PRIVATE_ALREADY_ON]);
    await w.app.close();
  });

  it('with no Face ID yet, the page adds one on the spot and that counts as the check', async () => {
    const w = await world(ON, { passkey: false });
    const out = await w.say('turn on private mode');
    const r = await w.check(tokenIn(out[0]!.text), softAuthenticator());
    expect(r).toMatchObject({ mode: 'create', body: { ok: true } });
    expect(privateModeOn(w.s())).toBe(true);
    expect(w.s().passkey?.creds).toHaveLength(1);
    await w.app.close();
  });

  it('"private mode off" is a risky action: still on until the check passes, then off with one notice', async () => {
    const w = await world(ON, { priv: true });
    const out = await w.say('private mode off');
    expect(out[0]!.text).toMatch(/^To turn off private mode, confirm it's you: https:\/\/stash\.test\/verify\//);
    expect(privateModeOn(w.s())).toBe(true);
    // A wrong answer (another phone's passkey) changes nothing.
    const bad = await w.check(tokenIn(out[0]!.text), softAuthenticator());
    expect(bad.body.ok).not.toBe(true);
    expect(privateModeOn(w.s())).toBe(true);
    const r = await w.check(tokenIn(out[0]!.text));
    expect(r.body.ok).toBe(true);
    expect(privateModeOn(w.s())).toBe(false);
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_PRIVATE_OFF);
    expect(texts(await w.say('private mode off'))).toEqual([sec.PRIVATE_ALREADY_OFF]);
    await w.app.close();
  });

  it('switch off (PASSKEY_ENABLED unset): "private mode on" is read as before, nothing is written, and a stored private mode does nothing', async () => {
    const env: Env = { BALANCE_ENABLED: '1', MULTI_BANK_ENABLED: '1', OPEN_CHAT_ENABLED: '1' };
    const base = await world(env, { passkey: false });
    const w = await world(env, { passkey: false });
    const a = await base.say('private mode on');
    const b = await w.say('private mode on');
    expect(texts(b)).toEqual(texts(a));
    expect(b[0]!.text).not.toMatch(/verify/);
    expect(w.s().lock).toBeUndefined();
    // A record that says private mode (written while the switch was on) is ignored with the switch off: the page does not exist.
    const st = w.s();
    st.lock = { privateSince: w.clock.now().toISOString() };
    w.store.put(st);
    expect(privateModeOn(w.s())).toBe(false);
    for (const [, p] of LOCKED_PROBES) expect(texts(await w.say(p)), p).toEqual(texts(await base.say(p)));
    await base.app.close();
    await w.app.close();
  });
});

describe('S4.4 private mode: what is answered in chat', () => {
  it('every locked topic returns the link line and no figure; the page shows exactly what the normal reply would; every other topic is identical', async () => {
    expect([...LOCKED_TOPICS].sort()).toEqual(['balance', 'bank_list', 'income', 'payee_details', 'payments']);
    const base = await world(ON);
    const w = await world(ON, { priv: true });
    // Other topics: identical to the base, word for word.
    for (const p of OPEN_PROBES) expect(texts(await w.say(p)), p).toEqual(texts(await base.say(p)));
    for (const [topic, p] of LOCKED_PROBES) {
      const normal = texts(await base.say(p));
      expect(normal, p).toHaveLength(1);
      if (topic !== 'bank_list') expect(normal[0], `${p}: the normal reply states a figure`).toMatch(/£\d/);
      const before = w.s().outbox.length;
      const locked = texts(await w.say(p));
      expect(locked, p).toHaveLength(1);
      expect(locked[0], p).toMatch(LINK_LINE);
      // The answer is not in the chat, the thread or the logs: only sealed in the link.
      for (const m of since(w, before)) expect(m.text).not.toContain(normal[0]);
      expect(w.logs.join('\n')).not.toContain(normal[0]);
      const r = await w.check(tokenIn(locked[0]!));
      expect(r.body, p).toEqual({ ok: true, reveal: normal[0] });
      // Single use: the link is gone once shown.
      expect((await w.check(tokenIn(locked[0]!))).status).toBe(404);
    }
    expect(w.s().outbox.some((m) => m.text.includes('1,234.56'))).toBe(false);
    await base.app.close();
    await w.app.close();
  });

  it('a reveal link lives no longer than any verify link (expired: the same dead page, nothing shown)', async () => {
    const w = await world(ON, { priv: true });
    const line = texts(await w.say("what's my balance"))[0]!;
    w.clock.set(new Date(w.clock.now().getTime() + 11 * 60 * 1000).toISOString());
    const r = await w.check(tokenIn(line));
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.body)).not.toContain('1,234');
    await w.app.close();
  });

  it('for everyone not in private mode, every probe is answered exactly as with the switch unset', async () => {
    const off = await world({ BALANCE_ENABLED: '1', MULTI_BANK_ENABLED: '1', OPEN_CHAT_ENABLED: '1' }, { passkey: false });
    const on = await world(ON, { passkey: false });
    for (const p of [...OPEN_PROBES, ...LOCKED_PROBES.map(([, x]) => x)]) expect(texts(await on.say(p)), p).toEqual(texts(await off.say(p)));
    expect(on.s().verifyLinks).toBeUndefined();
    await off.app.close();
    await on.app.close();
  });

  it('a model reply is built from a context with the locked topics left out, and is said in chat', async () => {
    const seen: ChatContext[] = [];
    const llm: LlmClient = { classify: async () => null, reply: async (_t, ctx) => { seen.push(ctx); return 'Sounds good.'; } };
    const w = await world(ON, { priv: true, llm });
    const out = await w.say('is it worth getting a coffee machine?');
    expect(seen.length).toBeGreaterThan(0);
    expect(texts(out)).toEqual(['Sounds good.']);
    for (const ctx of seen) expect((ctx as { ai?: { privateMode?: boolean } }).ai?.privateMode).toBe(true);
    await w.app.close();
  });

  it('the model payload: no money in, no balance, no single payment, no money moved; the number guard loses the income figures', async () => {
    const w = await world(ON);
    const st = w.s();
    const snap = refresh(st, w.clock.now());
    const facts = moneyFacts(st, snap);
    const build = () => {
      const ctx = buildChatContext(st, snap, facts.figures, 'open');
      ctx.ai = { ...(ctx.ai ?? {}), facts: facts.prompt };
      return { ctx, prompt: buildReplySystemPrompt(ctx) };
    };
    const normal = build();
    for (const k of ['"income"', 'bankBalancesAsLastRead', 'moneyMovedLastSevenDays', '"items"', 'biggestEverydaySpends', 'moneyInPerWeek']) {
      expect(normal.prompt, `the base payload has ${k}`).toContain(k);
    }
    st.lock = { privateSince: w.clock.now().toISOString() };
    const priv = build();
    expect(priv.ctx.ai?.privateMode).toBe(true);
    for (const k of ['"income"', 'bankBalancesAsLastRead', 'moneyMovedLastSevenDays', '"items"', 'biggestEverydaySpends', 'moneyInPerWeek']) {
      expect(priv.prompt, k).not.toContain(k);
    }
    expect(priv.prompt).not.toContain('1,234.56');
    expect(priv.ctx.figureMeanings?.some((m) => m.endsWith(' earned'))).toBe(false);
    expect(normal.ctx.figureMeanings?.some((m) => m.endsWith(' earned'))).toBe(true);
    // The thread a model sees starts when private mode went on (older messages may hold a balance or a payment).
    expect(priv.ctx.recent).toEqual([]);
    // What stays: totals, categories, bills, goals.
    expect(priv.prompt).toContain('canSpendThisWeek');
    expect(priv.prompt).toContain('byCategory');
    await w.app.close();
  });
});

describe('S4.4 private mode: proactive messages', () => {
  it('every proactive kind has a hidden form with no currency amount and no bank description; outside the window its hidden template', () => {
    for (const kind of PROACTIVE_KINDS) {
      const line = hiddenFormText(kind);
      expect(line, kind).not.toMatch(/[£₦$€]|\d/);
      expect(line, kind).not.toMatch(/\bbank\b|account|sort code/i);
      expect(checkMessage(line, 'reply'), kind).toEqual([]);
      const rule = KIND_RULES[kind];
      if (rule.outside === 'template') {
        const name = HIDDEN_TEMPLATE_FOR[kind]!;
        expect(name, kind).toBeTruthy();
        expect(rule.templates as readonly string[], kind).toContain(name);
        expect(TEMPLATES[name].body).toBe(HIDDEN_TEMPLATES[name]);
        expect(TEMPLATES[name].vars).toEqual([]);
      }
    }
    expect(Object.values(HIDDEN_TEMPLATES).sort()).toEqual([...new Set([HIDDEN_GENERAL, ...Object.values(HIDDEN_LINES)])].sort());
  });

  it('the day goes in the hidden form, one a day as before; the next text releases what would have been sent, as a reply', async () => {
    const base = await world(ON);
    const w = await world(ON, { priv: true });
    for (const x of [base, w]) { const st = x.s(); st.profile.dailyReminders = true; x.store.put(st); }
    const until = londonAt(MON, '21:00');
    const sentBase = await advanceTo(base.deps, until);
    const sentPriv = await advanceTo(w.deps, until);
    expect(sentBase.length).toBeGreaterThan(0);
    // One a day and the kinds are unchanged: the hidden form IS the message.
    expect(sentPriv.map((m) => m.kind)).toEqual(sentBase.map((m) => m.kind));
    expect(w.s().flags.lastProactiveDay).toBe(base.s().flags.lastProactiveDay);
    for (const m of sentPriv) {
      expect(m.text).toBe(hiddenFormText(m.kind));
      expect(m.text).not.toMatch(/[£₦$€]|\d/);
    }
    // The reply: everything that would have been sent (no locked kind among them here), as replies, in order. Then nothing more.
    const n = w.s().outbox.length;
    await w.say('ok');
    const released = since(w, n);
    expect(released.every((m) => m.kind === 'reply')).toBe(true);
    // (3 Dec 2026: the base's evening note is worked from the money in their account when that is under the week, and says so
    // (engine/balanceCap.ts sentDay). In private mode a figure worked from the balance is a locked topic, so the note is the plan's own.)
    const BY = " I'm going by what's in your account right now.";
    const baseTexts = sentBase.filter((m) => !LOCKED_KINDS[m.kind]).map((m) => m.text);
    expect(baseTexts.some((t) => t.includes(BY))).toBe(true);
    expect(released.map((m) => m.text)).toEqual(baseTexts.map((t) => (t.includes(BY) ? 'Today: £0. Your new daily amount is *£38* for the next 6 days.' : t)));
    expect(w.s().lock?.privateHeld).toBeUndefined();
    expect(w.s().flags.lastProactiveDay).toBe(base.s().flags.lastProactiveDay); // a reply is not a proactive message
    // The next "ok" is answered as the base answers it.
    expect(texts(await w.say('ok'))).toEqual(texts(await base.say('ok')));
    await base.app.close();
    await w.app.close();
  });

  it('a text that asks something else gets the release first, then its own answer', async () => {
    const w = await world(ON, { priv: true });
    const st = w.s();
    const hidden = privateProactive(st, w.clock.now(), 'eod_rebalance', heldOfKind('eod_rebalance', 'Today: £14 spent. You have £60 left.'));
    hidden!.hold();
    w.store.put(st);
    const out = await w.say('what can I spend today');
    expect(out).toHaveLength(2);
    expect(out[0]!.text).toBe('Today: £14 spent. You have £60 left.');
    expect(out[1]!.text).toMatch(/today/i);
    await w.app.close();
  });

  it('a locked part is released as one link line; the page shows it', async () => {
    const w = await world(ON, { priv: true });
    const st = w.s();
    const note = '£240 went to Currys today. That leaves you £31 for today.';
    const hidden = privateProactive(st, w.clock.now(), 'large_payment', heldOfKind('large_payment', note));
    expect(hidden!.text).toBe(hiddenFormText('large_payment'));
    hidden!.hold();
    w.store.put(st);
    const out = await w.say('send it');
    expect(texts(out)).toHaveLength(1);
    expect(out[0]!.text).toMatch(LINK_LINE);
    expect((await w.check(tokenIn(out[0]!.text))).body).toEqual({ ok: true, reveal: note });
    await w.app.close();
  });

  it(`a held message older than HIDDEN_REPLY_WINDOW_MS (${HIDDEN_REPLY_WINDOW_MS / HOUR}h) is dropped, never released`, async () => {
    const w = await world(ON, { priv: true });
    const st = w.s();
    privateProactive(st, w.clock.now(), 'eod_rebalance', { open: 'Today: £14 spent.' })!.hold();
    w.store.put(st);
    w.clock.set(new Date(w.clock.now().getTime() + HIDDEN_REPLY_WINDOW_MS + 60_000).toISOString());
    const out = await w.say('ok');
    expect(texts(out).join('\n')).not.toContain('£14');
    expect(w.s().lock?.privateHeld).toBeUndefined();
    await w.app.close();
  });

  it('a dormant number gets the verify line, never the release (S4.5 kept)', async () => {
    const w = await world({ ...ON, DORMANT_GUARD: '1' }, { priv: true });
    const st = w.s();
    privateProactive(st, w.clock.now(), 'eod_rebalance', { open: 'Today: £14 spent.' })!.hold();
    st.lock = { ...(st.lock ?? {}), dormantSince: w.clock.now().toISOString() };
    w.store.put(st);
    const out = await w.say('ok');
    expect(texts(out)).toHaveLength(1);
    expect(out[0]!.text).toMatch(/^It's been a while\. Confirm it's you to carry on: /);
    await w.app.close();
  });

  it('WhatsApp outside the window: the hidden template, which with no SID follows the no_template rule (not sent, nothing held, the day kept)', async () => {
    const w = await world(ON, { priv: true });
    const used: string[] = [];
    let ready = (_name: string) => false;
    const rec = createRecordingSender(w.store, w.clock);
    const send = Object.assign(async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions) => {
      const m = await rec(userId, kind, text);
      if (opts?.template) used.push(opts.template.name);
      m.delivery = !opts?.template ? { channel: 'whatsapp', ok: false, status: 'no_window' }
        : ready(opts.template.name) ? { channel: 'whatsapp', ok: true } : { channel: 'whatsapp', ok: false, status: 'no_template' };
      return m;
    }, { route: () => ({ via: 'template' as const, lang: 'en_GB' as const, usedToday: false, ready: (n: string) => ready(n) }) }) as SendFn;
    w.deps.send = send;
    const st = w.s();
    st.profile.dailyReminders = true;
    w.store.put(st);
    await advanceTo(w.deps, londonAt('2026-11-17', '09:00'));
    expect(used.length).toBeGreaterThan(0);
    expect(used.every((n) => n.startsWith('stash_hidden_'))).toBe(true);
    expect(w.s().lock?.privateHeld).toBeUndefined();
    // With a SID set, the hidden template goes and the real message is held for the reply.
    ready = (n) => n.startsWith('stash_hidden_');
    used.length = 0;
    await advanceTo(w.deps, londonAt('2026-11-18', '09:00'));
    expect(used.length).toBeGreaterThan(0);
    expect(used.every((n) => n.startsWith('stash_hidden_'))).toBe(true);
    const held = w.s().lock?.privateHeld ?? [];
    expect(held.length).toBeGreaterThan(0);
    for (const h of held) expect(`${h.open ?? ''}${h.locked ?? ''}`).not.toBe('');
    await w.app.close();
  });
});

// Final review finding: a question Stash asks about one payment ("ZED QUARTERMAINE has sent you about £778 once. What is it?", "Was the
// £612 at CURRYS ONLINE a one-off?") names a single bank row, and so does the acknowledgement of its answer. In private mode both stay out
// of the chat: the question is a link line it can still be answered from, the acknowledgement has no name.
describe('S4.4 private mode: questions about a payment', () => {
  // (£612 alone is not one: it is also the day's spending total, which stays in chat; "£612 at CURRYS" is caught by the shop's name.)
  const ROW_CANARIES = ['ZED', 'QUARTERMAINE', 'CURRYS', '777', '778'];
  const ZED = { id: 'zed1', at: `${MON}T10:00:00Z`, desc: 'ZED QUARTERMAINE', amount: 777.77, type: 'CREDIT' as const };
  const CURRYS = { id: 'cur1', at: `${MON}T10:30:00Z`, desc: 'CURRYS ONLINE', amount: 612.34, type: 'DEBIT' as const, category: 'PURCHASE' };
  async function probe(priv: boolean, items: BankItem[]) {
    const w = await world(ON, { priv });
    const st = w.s();
    st.profile.dailyReminders = true;
    w.store.put(st);
    w.bank.items.push(...items);
    const n = w.s().outbox.length;
    const asked: string[] = [];
    // After each of the day's messages: reply to whatever came, then answer the question Stash asked (a bare "1"), as a person would.
    for (const [day, at] of [MON, '2026-11-17', '2026-11-18'].flatMap((d) => ['08:35', '13:05', '18:05', '20:35'].map((t) => [d, t] as const))) {
      if (londonAt(day, at).getTime() <= w.clock.now().getTime()) continue;
      await advanceTo(w.deps, londonAt(day, at));
      const before = w.s().questions.find((x) => x.status === 'asked');
      if (before) asked.push(before.id);
      await w.say('ok'); // the base reads it as "yes" to a yes/no question; private mode releases what the hidden form held
      if (w.s().questions.some((x) => x.status === 'asked')) await w.say('1');
    }
    return { w, out: since(w, n), asked };
  }

  it.each([
    ['a credit from a person: "ZED QUARTERMAINE has sent you about £778 once. What is it?"', [ZED], /QUARTERMAINE has sent you about £778/],
    ['a big debit: "Was the £612 at CURRYS ONLINE a one-off?"', [CURRYS], /£612 at CURRYS ONLINE/],
  ] as [string, BankItem[], RegExp][])('%s: the payer, the shop and the amount never reach the chat; the question is still answered there', async (_n, items, asked) => {
    const base = await probe(false, items);
    const all = base.out.map((m) => m.text).join('\n');
    // The probe is real: without private mode the chat names the payer or shop with the amount, in the question and in the ack.
    expect(all).toMatch(asked);
    expect(all).toMatch(/Got it, I'll .*(?:QUARTERMAINE|CURRYS)/);
    expect(base.asked.length).toBeGreaterThan(0);
    const priv = await probe(true, items);
    for (const m of priv.out) for (const c of ROW_CANARIES) expect(m.text, `${m.kind}: ${m.text}`).not.toContain(c);
    // The same questions were asked and answered (status answered, not skipped) through the chat.
    expect(priv.asked).toEqual(base.asked);
    for (const id of priv.asked) expect(priv.w.s().questions.find((q) => q.id === id)?.status, id).toBe('answered');
    expect(base.w.s().rules).toEqual(priv.w.s().rules); // the answer did the same thing
    const line = priv.out.map((m) => m.text).find((t) => t.startsWith('Quick one about one of your payments. See it here, then reply in this chat: '));
    expect(line).toBeTruthy();
    await base.w.app.close();
    await priv.w.app.close();
  });

  it('a question asked straight in a reply (the next onboarding question, asked again more simply) is a link line too; the page shows it', async () => {
    const w = await world(ON, { priv: true });
    w.bank.items.push({ id: 'zed1', at: `${MON}T10:00:00Z`, desc: 'ZED QUARTERMAINE', amount: 777.77, type: 'CREDIT' });
    await advanceTo(w.deps, londonAt(MON, '14:00'));
    const st = w.s();
    const q = st.questions.find((x) => x.status === 'queued' || x.status === 'asked');
    expect(q).toBeTruthy();
    q!.status = 'asked';
    q!.askedAt = w.clock.now().toISOString();
    delete st.lock!.privateHeld;
    w.store.put(st);
    const out = await w.say('banana'); // not an answer: asked again in simpler words
    for (const m of out) for (const c of ROW_CANARIES) expect(m.text).not.toContain(c);
    const line = out.map((m) => m.text).find((t) => t.startsWith('Quick one about one of your payments'));
    expect(line).toBeTruthy();
    const r = await w.check(tokenIn(line!));
    expect(r.body.reveal).toMatch(/QUARTERMAINE/);
    await w.app.close();
  });
});

describe('S4.4 copy', () => {
  it('every chat line is short, plain, asks at most one thing and holds no figure', () => {
    const url = `${BASE}/verify/${'A'.repeat(22)}`;
    const lines = [
      sec.privateOnLink(url), sec.privateOffLink(url), sec.PRIVATE_ALREADY_ON, sec.PRIVATE_ALREADY_OFF, sec.privateLocked(url),
      sec.privateLockedRest(url), sec.PRIVATE_LOCKED_LATER, sec.NOTICE_PRIVATE_ON, sec.NOTICE_PRIVATE_OFF, sec.privateQuestion(url),
      sec.PRIVATE_AFTER_SETUP,
    ];
    for (const l of lines) {
      expect(checkMessage(l, 'reply'), l).toEqual([]);
      expect((l.match(/\?/g) ?? []).length, l).toBeLessThanOrEqual(1);
      expect(l.replace(url, ''), l).not.toMatch(/[£₦$€]|\d/);
    }
    for (const l of [sec.NOTICE_PRIVATE_ON, sec.NOTICE_PRIVATE_OFF]) expect(l).toMatch(/Not you\? Reply NOT ME\.$/); // P4 audit: the NOT ME reply
  });
});

