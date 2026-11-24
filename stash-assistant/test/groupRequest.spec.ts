// Group links (owner request, 23 Nov 2026): "request £5 each for football" makes ONE link many people pay and say so on.
// GROUP_REQUEST_ENABLED=1 with REQUESTS_ENABLED=1 and SPLIT_ENABLED=1. Fastify inject only, no network, no model.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender, recordInbound } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, namesToRedact, refresh } from '../src/brain/context';
import { buildClassifySystemPrompt, buildReplySystemPrompt, contextForPrompt, userTextForModel } from '../src/brain/prompt';
import { createProviders } from '../src/bank';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { registerRequestRoutes } from '../src/server/requestRoutes';
import { groupListFollowUp, parseGroupAsk, parseGroupList } from '../src/brain/groupRequestTurn';
import { parseRequestAsk } from '../src/brain/requestTurn';
import { addPayer, cleanPayerName, endRequestPages, groupCap, REQUEST_LINK_DAYS } from '../src/request/token';
import { groupRequestsOn } from '../src/features';
import { buildExport } from '../src/lock/export';
import { dataSummaryOf } from '../src/brain/dataTurn';
import { hiddenFormText } from '../src/lock/hiddenForm';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, PayRequest } from '../src/types';

const MON = '2026-11-09';
const BASE = 'https://stash.example';
const ON = { SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1', GROUP_REQUEST_ENABLED: '1' };

afterEach(() => vi.unstubAllEnvs());

async function world(o: { group?: boolean; details?: boolean } = {}) {
  vi.unstubAllEnvs();
  vi.stubEnv('SPLIT_ENABLED', '1');
  vi.stubEnv('REQUESTS_ENABLED', '1');
  if (o.group !== false) vi.stubEnv('GROUP_REQUEST_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  // (`sent`: what the person gets. The outbox is the thread's copy: a line with a payer's name is kept there without the name.)
  const sent: OutboundMessage[] = [];
  const record = createRecordingSender(store, clock);
  const send: Deps['send'] = async (...a) => { const m = await record(...a); sent.push(m); return m; };
  const deps: Deps = { store, clock, llm: null, send, baseUrl: BASE, log: () => {}, guardLog: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  if (o.details !== false) { await say('04-00-04 12345678 Sam Carter'); await say('yes'); }
  return { store, clock, deps, userId, s, say, sent };
}

async function server(deps: Deps, env: Record<string, string> = ON) {
  const app: FastifyInstance = fastify();
  await app.register(formbody);
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'That page does not exist.' }));
  registerLinkRoutes(app, { deps, providers: createProviders(env, globalThis.fetch as typeof fetch, () => deps.clock.now()), env, baseUrl: BASE });
  return app;
}

const all = (out: OutboundMessage[]) => out.map((m) => m.text).join('\n');
const tokenIn = (text: string) => text.match(new RegExp(`${BASE}/r/([A-Za-z0-9_-]{22})`))?.[1];
function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect(m.text, m.text).not.toMatch(/[—–]/); // no dashes standing in for punctuation
  }
}
const group = (w: { s: () => { requests?: PayRequest[] } }) => (w.s().requests ?? []).filter((r) => r.group);
const form = (token: string, name: string, extra: Record<string, string> = {}) => ({
  method: 'POST' as const, url: `/r/${token}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASE, ...extra },
  payload: `t=${encodeURIComponent(token)}&name=${encodeURIComponent(name)}`,
});

/** A group link made in the chat, the page server, and a tap helper. */
async function made(text = 'request £5 each from 14 people for football') {
  const w = await world();
  const out = await w.say(text);
  const token = tokenIn(all(out))!;
  expect(token).toBeTruthy();
  const app = await server(w.deps);
  const tap = (name: string, extra: Record<string, string> = {}) => app.inject(form(token, name, extra));
  return { w, out, token, app, tap };
}

// ---------------------------------------------------------------------------
// the switch
// ---------------------------------------------------------------------------

describe('GROUP_REQUEST_ENABLED', () => {
  it('on only when exactly "1", and only with requests on', () => {
    expect(groupRequestsOn(ON)).toBe(true);
    for (const v of ['0', 'true', '', ' 1', 'yes']) expect(groupRequestsOn({ ...ON, GROUP_REQUEST_ENABLED: v }), v).toBe(false);
    expect(groupRequestsOn({ GROUP_REQUEST_ENABLED: '1', SPLIT_ENABLED: '1' })).toBe(false);
    expect(groupRequestsOn({ GROUP_REQUEST_ENABLED: '1', REQUESTS_ENABLED: '1' })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// reading the ask
// ---------------------------------------------------------------------------

describe('parseGroupAsk', () => {
  const p = (t: string) => parseGroupAsk(t, 'GBP');
  const football = { kind: 'create', amountMinor: 500, label: 'football' };
  it('reads every group wording', () => {
    for (const t of [
      'request £5 each for football', 'request 5 each for football', 'collect £5 each for football', 'collect a fiver each for football',
      'create a group request for £5 for football', 'make a group link for £5 each for football', 'group request £5 football',
      'can you request £5 each for football please', 'request £5 a head for football', 'request £5 per person for football',
      'request £5 per head for football', 'request £5 pp for football', 'request £5 apiece for football', 'make a request for £5 each for football',
      'collect £5 each for football and send it to the group', 'Request £5 each for football!',
    ]) expect(p(t), t).toEqual(football);
  });
  it('reads a head count when one is said, and never needs one', () => {
    for (const t of ['request £5 each from 14 for football', 'request £5 each from 14 people for football', '£5 each from the 14 of us for football',
      'request £5 each for 14 players for football']) {
      expect(p(t), t).toEqual({ ...football, expected: 14 });
    }
    expect(p('request £5 each from 60 for football')).toEqual({ kind: 'create', problem: 'count' });
    expect(p('request £5 each from 1 for football')).toEqual({ kind: 'create', problem: 'count' });
    expect(p('request £5 each')).toEqual({ kind: 'create', amountMinor: 500 });
    expect(p('request £5 each from everyone for football')).toEqual(football);
    expect(p('request £5 a head for 5-a-side football')).toEqual({ ...football, label: '5-a-side football' });
  });
  it('no amount: a group ask with nothing to read (the amount is asked for)', () => {
    expect(p('make a group link for football')).toEqual({ kind: 'create', label: 'football' });
    expect(p('create a group request')).toEqual({ kind: 'create' });
    expect(p('request £5 or £6 each for football')).toMatchObject({ kind: 'create', problem: expect.any(String) });
    expect(p('request ₦500 each for football')).toEqual({ kind: 'create', problem: 'foreign' });
  });
  it('near misses are not group asks, and the request reader reads them as it always did', () => {
    for (const t of ['request £20 from Jay for tickets', 'split £60 dinner with Jay and Priya', 'I spent £5 each on coffees', '£5 each way bet',
      'they cost £5 each', 'request £5 each from Jay', 'send a request to Jay for £5 each', '£5 each for football', 'the cocktails were 9 each',
      'request a callback', 'my requests', 'cancel my request', 'cancel my last request', 'show my bank details', 'who owes me', 'who paid me',
      "who hasn't paid me", "Jay hasn't paid me", 'pay Jay £5 each week']) {
      expect(p(t), t).toBeNull();
    }
    expect(parseRequestAsk('request £20 from Jay for tickets', 'GBP')).toEqual({ kind: 'create', amountMinor: 2000, fromName: 'jay', label: 'tickets' });
  });
  it('reads the tally, take-off, again and cancel wordings', () => {
    expect(p("who's paid")).toEqual({ kind: 'tally' });
    expect(p('who has paid')).toEqual({ kind: 'tally' });
    expect(p('how many have paid')).toEqual({ kind: 'tally' });
    expect(p('who paid for football')).toEqual({ kind: 'tally', label: 'football' });
    expect(p("who's paid football")).toEqual({ kind: 'tally', label: 'football' });
    expect(p("who hasn't paid")).toEqual({ kind: 'tally', unpaid: true });
    expect(p("who hasn't paid for football yet")).toEqual({ kind: 'tally', unpaid: true, label: 'football' });
    expect(p('take Jay off football')).toEqual({ kind: 'remove', name: 'jay', via: 'take', label: 'football' });
    expect(p('remove Jay from football')).toEqual({ kind: 'remove', name: 'jay', via: 'take', label: 'football' });
    expect(p('take Jay S off the football list')).toEqual({ kind: 'remove', name: 'jay s', via: 'take', label: 'football' });
    expect(p("Jay hasn't paid football")).toEqual({ kind: 'remove', name: 'jay', via: 'not_paid', label: 'football' });
    expect(p("Jay didn't pay")).toEqual({ kind: 'remove', name: 'jay', via: 'not_paid' });
    expect(p('football again')).toEqual({ kind: 'again', label: 'football' });
    expect(p('same again for football')).toEqual({ kind: 'again', label: 'football' });
    expect(p('request football again')).toEqual({ kind: 'again', label: 'football' });
    expect(p('same again')).toEqual({ kind: 'again' });
    expect(p('cancel the football request')).toEqual({ kind: 'cancel', label: 'football' });
    expect(p('close the football link')).toEqual({ kind: 'cancel', label: 'football' });
    expect(p('cancel the football link')).toEqual({ kind: 'cancel', label: 'football' });
  });
});

describe('cleanPayerName', () => {
  it('keeps letters (any language), spaces, hyphens and apostrophes; refuses anything else whole', () => {
    expect(cleanPayerName("  O'Neil ")).toBe("O'Neil");
    expect(cleanPayerName('O’Neil')).toBe("O'Neil");
    expect(cleanPayerName('Anne-Marie')).toBe('Anne-Marie');
    expect(cleanPayerName('Zoë')).toBe('Zoë');
    expect(cleanPayerName('Zoë')).toBe('Zoë'); // decomposed: made whole
    expect(cleanPayerName('Jay   S')).toBe('Jay S');
    for (const bad of ['<script>', '', '   ', 'Jay1', '-Jay', "'Jay", 'Jay!', 'https://x.example', 'a'.repeat(25), 'Jay 😀', 'Jay<b>', null, 5, undefined]) {
      expect(cleanPayerName(bad), String(bad)).toBeNull();
    }
    expect(cleanPayerName('a'.repeat(24))).toBe('a'.repeat(24));
  });
  it('the list holds the head count plus 5, else 30, never above 55', () => {
    expect(groupCap({ expected: 14 })).toBe(19);
    expect(groupCap({})).toBe(30);
    expect(groupCap({ expected: 50 })).toBe(55);
  });
});

// ---------------------------------------------------------------------------
// the chat
// ---------------------------------------------------------------------------

describe('making a group link in the chat', () => {
  it('one message, the link on its own line; the request is a group one with its head count', async () => {
    const { w, out, token } = await made();
    clean(out);
    expect(all(out)).toBe(`Here's your £5 each link for football:\n${BASE}/r/${token}\n` +
      'Drop it in your group chat. Each person adds their name and taps "I\'ve paid", and I\'ll tell you who has.');
    expect(group(w)).toHaveLength(1);
    expect(group(w)[0]).toMatchObject({ group: true, expected: 14, amountMinor: 500, label: 'football', status: 'open' });
  });

  it('every wording makes one; nothing is logged as a spend', async () => {
    for (const t of ['request 5 each for football', 'collect a fiver each for football', 'create a group request for £5 for football',
      'make a group link for £5 each for football', 'group request £5 football', '£5 each from the 14 of us for football']) {
      const w = await world();
      const before = w.s().txns.length;
      const out = await w.say(t);
      expect(all(out), t).toMatch(/^Here's your £5 each link for football:\n/);
      expect(group(w), t).toHaveLength(1);
      expect(w.s().txns.length, t).toBe(before);
    }
  });

  it('no amount: one question in the usual style; a bad head count: one line; nothing made', async () => {
    const w = await world();
    const q = await w.say('make a group link for football');
    clean(q);
    expect(all(q)).toBe('How much should each person pay? Say something like "request £5 each for football".');
    const c = await w.say('request £5 each from 70 for football');
    expect(all(c)).toMatch(/A group link can count 2 to 50 people/);
    expect(w.s().requests ?? []).toHaveLength(0);
  });

  it('no pay-back details yet: it waits, and comes once they are saved', async () => {
    const w = await world({ details: false });
    const out = await w.say('request £5 each for football');
    clean(out);
    expect(all(out)).toMatch(/^I'll make your £5 each link for football as soon as I know where the money should go\./);
    expect(tokenIn(all(out))).toBeUndefined();
    await w.say('04-00-04 12345678 Sam Carter');
    const saved = await w.say('yes');
    clean(saved);
    expect(all(saved)).toMatch(/Your £5 each link for football is ready:\n/);
    expect(tokenIn(all(saved))).toBeTruthy();
  });

  it('flag off: "request £5 each for football" is today\'s single £5 request, no group', async () => {
    const w = await world({ group: false });
    const out = await w.say('request £5 each for football');
    expect(all(out)).toMatch(/^Here's your £5 request for football:/);
    expect(w.s().requests?.[0].group).toBeUndefined();
    expect(all(await w.say("who's paid"))).not.toMatch(/each/);
  });

  it('near misses read the same with the flag on as off', async () => {
    const mask = (t: string) => t.replace(/\/r\/[A-Za-z0-9_-]{22}/g, '/r/T').replace(/STASH-[A-Z0-9]+/g, 'STASH-X');
    for (const t of ['request £20 from Jay for tickets', 'split £60 dinner with Jay and Priya', 'I spent £5 each on coffees', '£5 each way bet',
      'they cost £5 each', "who's paid", 'who owes me', "Jay hasn't paid", 'same again', 'cancel my request', 'my requests']) {
      const off = await world({ group: false });
      const on = await world();
      const a = mask(all(await off.say(t)));
      const b = mask(all(await on.say(t)));
      expect(b, t).toBe(a);
      expect((on.s().requests ?? []).length, t).toBe((off.s().requests ?? []).length);
    }
  });
});

describe('who has paid, in the chat', () => {
  it('with a head count, without, and nobody yet; "who owes me" stays the split answer with the tally after it', async () => {
    const { w, tap } = await made();
    expect(all(await w.say("who's paid"))).toBe('Nobody has marked football as paid yet.');
    for (const n of ['Jay', 'Sam', 'priya']) expect((await tap(n)).statusCode).toBe(303);
    const out = await w.say("who's paid");
    clean(out);
    expect(all(out)).toBe('Football, £5 each: 3 of 14 have paid. Jay, Sam and Priya. 11 still to pay.');
    expect(all(await w.say('who paid for football'))).toBe(all(out));
    expect(all(await w.say('how many have paid'))).toBe(all(out));
    expect(all(await w.say("who hasn't paid"))).toBe('11 of 14 still to pay for football. I only know who has: Jay, Sam and Priya.');
    const owes = await w.say('who owes me');
    expect(all(owes)).toBe('Nobody owes you anything right now.\n\nFootball, £5 each: 3 of 14 have paid. 11 still to pay. Say "who\'s paid" for the names.');
    const list = await w.say('my requests');
    expect(all(list)).toMatch(/1\. £5 each for football \(3 of 14 paid\)\nhttps:\/\/stash\.example\/r\//);
  });

  it('no head count; names past 20 are counted', async () => {
    const { w, tap } = await made('request £5 each for football');
    expect((await tap('Jay')).statusCode).toBe(303);
    expect(all(await w.say("who's paid"))).toBe('Football, £5 each: 1 has paid. Jay.');
    expect(all(await w.say("who hasn't paid"))).toBe('I only know who has paid for football: Jay.');
    const names = 'Ann Ben Cat Dan Eve Fay Gus Hal Ivy Joe Kim Lou Max Ned Oli Pam Quin Ray Sue Tom Una Vic Wes'.split(' ');
    for (const n of names) expect((await tap(n)).statusCode).toBe(303);
    const out = all(await w.say("who's paid"));
    expect(out).toMatch(/^Football, £5 each: 24 have paid\. Jay, Ann, .* and 4 more\.$/);
    expect(out).not.toMatch(/Tom|Wes/);
  });

  it('with no group link the wording goes where it always went (the split list)', async () => {
    const w = await world();
    expect(all(await w.say("who's paid"))).toBe('Nobody owes you anything right now.');
  });

  it('a label that names no group link is left alone', async () => {
    const { w } = await made();
    expect(all(await w.say('who paid for tennis'))).not.toMatch(/football/i);
  });
});

describe('taking a name off', () => {
  it('"take Jay off football" and "Jay hasn\'t paid football" take the name off; a name not on it gets one line', async () => {
    const { w, tap } = await made();
    await tap('Jay'); await tap('Sam');
    const a = await w.say('take Jay off football');
    clean(a);
    expect(all(a)).toBe("OK, I've taken Jay off the football list.");
    expect(group(w)[0].payers?.map((p) => p.name)).toEqual(['Sam']);
    expect(all(await w.say("Sam hasn't paid football"))).toBe("OK, I've taken Sam off the football list.");
    expect(group(w)[0].payers).toEqual([]);
    expect(all(await w.say('remove Priya from football'))).toBe("Priya isn't on the football list, so nothing changed.");
  });

  it('"Jay didn\'t pay" is never taken from an open split that Jay owes on', async () => {
    const { w, tap } = await made();
    await tap('Jay');
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('yes');
    expect((w.s().splits ?? []).length).toBe(1);
    const out = all(await w.say("Jay didn't pay"));
    expect(out).not.toMatch(/taken Jay off/);
    expect(group(w)[0].payers?.map((p) => p.name)).toEqual(['Jay']);
  });

  it('"Jay didn\'t pay" for a name no group link lists is left alone', async () => {
    const { w } = await made();
    expect(all(await w.say("Jay didn't pay"))).not.toMatch(/football list/);
  });
});

describe('again', () => {
  it('"football again" makes a NEW link with the same amount, name and head count; the old one stays', async () => {
    const { w, token, tap } = await made();
    await tap('Jay');
    const out = await w.say('football again');
    const next = tokenIn(all(out))!;
    expect(next).toBeTruthy();
    expect(next).not.toBe(token);
    expect(all(out)).toMatch(/^Here's your £5 each link for football:\n/);
    const [old, fresh] = group(w);
    expect(old).toMatchObject({ status: 'open', token, payers: [expect.objectContaining({ name: 'Jay' })] });
    expect(fresh).toMatchObject({ status: 'open', expected: 14, amountMinor: 500, label: 'football' });
    expect(fresh.payers).toBeUndefined();
    expect(all(await w.say('same again for football'))).toMatch(/^Here's your £5 each link for football:/);
    expect(all(await w.say('request football again'))).toMatch(/^Here's your £5 each link for football:/);
    expect(all(await w.say('same again'))).toMatch(/^Here's your £5 each link for football:/);
    expect(group(w)).toHaveLength(5);
  });

  it('"same again" with no earlier group link, or after a spend was logged, is not read here', async () => {
    const w = await world();
    await w.say('same again');
    expect(w.s().requests ?? []).toHaveLength(0);
    await w.say('request £5 each for football');
    await w.say('coffee 3.20');
    await w.say('same again');
    expect(group(w)).toHaveLength(1);
  });
});

describe('cancelling', () => {
  it('"cancel the football link" closes a group link people have paid on; its page is the dead page', async () => {
    const { w, token, tap, app } = await made();
    await tap('Jay');
    const out = await w.say('cancel the football link');
    clean(out);
    expect(all(out)).toBe('Done. Your £5 each link for football is closed and no longer works. 1 person had said they\'ve paid.');
    expect(group(w)[0].status).toBe('cancelled');
    expect((await app.inject({ method: 'GET', url: `/r/${token}` })).statusCode).toBe(404);
  });

  it('bare "cancel my request" keeps a group link with payers (like a claimed request), cancels one with none', async () => {
    const { w, tap } = await made();
    await tap('Jay');
    expect(all(await w.say('cancel my request'))).toBe('Your £5 each link for football has people on it, so I haven\'t cancelled it. Say "cancel the football link" to close it.');
    expect(group(w)[0].status).toBe('open');
    await w.say('request £3 each for snacks');
    expect(all(await w.say('cancel my request'))).toBe('Done. Your £3 each link for snacks is closed and no longer works.');
  });

  it('"cancel the tickets request" closes a single request by its name; an unknown name gets one line', async () => {
    const w = await world();
    await w.say('request £20 from Jay for tickets');
    expect(all(await w.say('cancel the tickets request'))).toBe('Done. Your £20 request for tickets is cancelled and its link no longer works.');
    await w.say('request £5 each for football');
    expect(all(await w.say('cancel the tennis link'))).toBe('I can\'t find an open request or link for tennis. Say "my requests" to see them.');
    expect(group(w)[0].status).toBe('open');
  });
});

// ---------------------------------------------------------------------------
// the page
// ---------------------------------------------------------------------------

describe('the group page', () => {
  it('"£5 each", for football, to Sam; how to pay; one name field; one filled button; the empty state', async () => {
    const { token, app } = await made();
    const page = await app.inject({ method: 'GET', url: `/r/${token}` });
    expect(page.statusCode).toBe(200);
    const b = page.body;
    expect(b).toContain('£5 each</h1>');
    expect(b).toContain('for football');
    expect(b).toContain('To Sam');
    expect(b).toContain('12345678');
    expect(b).toMatch(/STASH-[A-Z0-9]+/);
    expect(b).toContain('<label class="name-label" for="payer-name">Your first name</label>');
    expect(b).toMatch(/<input class="name-input" id="payer-name" name="name" type="text" maxlength="24" autocomplete="given-name"[^>]* required>/);
    expect(b.match(/class="btn"/g)?.length).toBe(1);
    expect(b).toContain("I've paid");
    expect(b).toContain('Nobody has paid yet. Be the first.');
    expect(b).toContain('og:title" content="Sam is collecting £5 each"');
    const qr = await app.inject({ method: 'GET', url: `/r/${token}/qr` });
    expect(qr.statusCode).toBe(200);
    expect(qr.body).toContain('Scan to pay Sam £5 each');
    expect(qr.body).toContain(`data-share-url="${BASE}/r/${token}"`);
  });

  it('a tap adds the name, goes back to the page with a short thanks, and lists who has paid in order', async () => {
    const { w, tap, app, token } = await made();
    const first = await tap('Jay');
    expect(first.statusCode).toBe(303);
    expect(first.headers.location).toBe(`/r/${token}?paid=1`);
    expect(first.headers['set-cookie']).toBeUndefined();
    await tap("O'Neil"); await tap('Anne-Marie'); await tap('Zoë');
    const page = await app.inject({ method: 'GET', url: `/r/${token}?paid=1` });
    expect(page.body).toContain('Thanks, Jay. Sam has been told.');
    expect(page.body).toContain('4 of 14 paid');
    expect(page.body).toContain('<ol class="payer-list"><li>Jay</li><li>O&#39;Neil</li><li>Anne-Marie</li><li>Zoë</li></ol>');
    expect(group(w)[0].status).toBe('open');
    // The address never decides the name shown: a place not on the list shows no thanks at all.
    for (const q of ['?paid=9', '?paid=<script>', '?paid=0', '?paid=Mallory']) {
      expect((await app.inject({ method: 'GET', url: `/r/${token}${q}` })).body, q).not.toContain('Thanks,');
    }
  });

  it('a name that is not letters is refused: the page again with one line, nothing saved, no chat line', async () => {
    const { w, tap } = await made();
    const before = w.s().outbox.length;
    for (const bad of ['<script>alert(1)</script>', '', 'Jay2', '😀']) {
      const r = await tap(bad);
      expect(r.statusCode, bad).toBe(400);
      expect(r.body).toContain('Type your first name, letters only.');
      expect(r.body).not.toContain('<script>alert');
      expect(r.body).toContain('aria-invalid="true"');
    }
    expect(group(w)[0].payers ?? []).toEqual([]);
    expect(w.s().outbox.length).toBe(before);
  });

  it('the same name again (any case): nothing saved, no chat line, the page says to add an initial', async () => {
    const { w, tap } = await made();
    await tap('Jay');
    const before = w.s().outbox.length;
    const again = await tap('jay');
    expect(again.statusCode).toBe(409);
    expect(again.body).toContain('Jay is already on the list. If you&#39;re a different Jay, add your initial, like &quot;Jay S&quot;.');
    expect(group(w)[0].payers).toHaveLength(1);
    expect(w.s().outbox.length).toBe(before);
    expect((await tap('Jay S')).statusCode).toBe(303);
  });

  it('a full list: nothing saved, the page says so and shows no form', async () => {
    const { w, tap, app, token } = await made('request £5 each from 2 for football');
    for (const n of ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus']) expect((await tap(n)).statusCode, n).toBe(303);
    const before = w.s().outbox.length;
    const full = await tap('Hal');
    expect(full.statusCode).toBe(409);
    expect(full.body).toContain('This list is full. Ask Sam to check.');
    expect(full.body).not.toContain('name="name"');
    expect(group(w)[0].payers).toHaveLength(7);
    expect(w.s().outbox.length).toBe(before);
    expect((await app.inject({ method: 'GET', url: `/r/${token}` })).body).toContain('This list is full.');
  });

  it('with no head count the list takes 30', async () => {
    const { w } = await made('request £5 each for football');
    const r = group(w)[0];
    for (let i = 0; i < 30; i++) expect(addPayer(r, `N${'abcdefghijklmnopqrstuvwxyzabcd'[i]}${i < 26 ? '' : 'x'}`, w.clock.now())).toBe('added');
    expect(addPayer(r, 'Late', w.clock.now())).toBe('full');
  });

  it('refuses a tap from another site, or without the token in the body', async () => {
    const { w, token, app, tap } = await made();
    expect((await tap('Jay', { origin: 'https://evil.example' })).statusCode).toBe(403);
    expect((await tap('Jay', { 'sec-fetch-site': 'cross-site' })).statusCode).toBe(403);
    const wrong = await app.inject({ ...form(token, 'Jay'), payload: 't=AAAAAAAAAAAAAAAAAAAAAA&name=Jay' });
    expect(wrong.statusCode).toBe(403);
    expect(group(w)[0].payers ?? []).toEqual([]);
  });

  it('a single request keeps today\'s page and tap exactly (no name field)', async () => {
    const w = await world();
    const out = await w.say('request £20 from Jay for tickets');
    const token = tokenIn(all(out))!;
    const app = await server(w.deps);
    const page = await app.inject({ method: 'GET', url: `/r/${token}` });
    expect(page.body).not.toContain('name="name"');
    expect(page.body).toContain('Jay, Sam asked you for');
    const tap = await app.inject({ method: 'POST', url: `/r/${token}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASE }, payload: `t=${token}` });
    expect(tap.statusCode).toBe(303);
    expect(tap.headers.location).toBe(`/r/${token}`);
    expect(w.s().requests?.[0].status).toBe('claimed');
    expect(w.s().outbox.at(-1)?.text).toMatch(/^Jay says they've paid your £20 request for tickets\. Check your bank for the reference STASH-/);
  });

  it('flag off: a group link made while it was on is the dead page; single requests still work', async () => {
    const { w, token } = await made();
    const single = tokenIn(all(await w.say('request £20 for tickets')))!;
    const app = await server(w.deps, { SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1' });
    expect((await app.inject({ method: 'GET', url: `/r/${token}` })).statusCode).toBe(404);
    expect((await app.inject(form(token, 'Jay'))).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/r/${single}` })).statusCode).toBe(200);
  });

  it('STOP ends the page for good; so does the link getting old', async () => {
    const a = await made();
    endRequestPages(a.w.s(), a.w.clock.now());
    expect((await a.app.inject({ method: 'GET', url: `/r/${a.token}` })).statusCode).toBe(404);
    const b = await made();
    await b.w.say('stop');
    expect((await b.app.inject({ method: 'GET', url: `/r/${b.token}` })).statusCode).toBe(404);
    const c = await made();
    c.w.clock.set(new Date(c.w.clock.now().getTime() + (REQUEST_LINK_DAYS + 1) * 86_400_000).toISOString());
    expect((await c.app.inject({ method: 'GET', url: `/r/${c.token}` })).statusCode).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// telling the person
// ---------------------------------------------------------------------------

describe('the note to the person', () => {
  it('one line per new name, the count, the check-your-bank line; "That\'s all 2." when the count is reached', async () => {
    const { w, tap } = await made('request £5 each from 2 for football');
    await tap('Jay');
    const note = w.sent.at(-1)!;
    expect(note.kind).toBe('reply');
    expect(w.s().outbox.at(-1)!.text).toMatch(/^Someone says they've paid £5 for football\. That's 1 of 2\. /); // the thread's copy
    expect(note.text).toMatch(/^Jay says they've paid £5 for football\. That's 1 of 2\. Check your bank for the reference STASH-[A-Z0-9]+\.$/);
    expect(checkMessage(note.text, note.kind)).toEqual([]);
    await tap('sam');
    expect(w.sent.at(-1)!.text).toMatch(/^Sam says they've paid £5 for football\. That's all 2\. /);
    await tap('Priya');
    expect(w.sent.at(-1)!.text).toMatch(/That's 3, more than the 2 you said\./);
  });

  it('no head count: "That\'s 1 so far."', async () => {
    const { w, tap } = await made('request £5 each for football');
    await tap('Jay');
    expect(w.sent.at(-1)!.text).toMatch(/^Jay says they've paid £5 for football\. That's 1 so far\. Check your bank/);
  });

  async function routed(env: Record<string, string>) {
    const w = await world();
    const token = tokenIn(all(await w.say('request £5 each for football')))!;
    const app: FastifyInstance = fastify();
    await app.register(formbody);
    registerRequestRoutes(app, { deps: w.deps, env: { ...ON, ...env }, baseUrl: BASE });
    return { w, tap: (name: string) => app.inject(form(token, name)) };
  }
  const NOTE = /says they've paid £5 for football/;

  it('a quiet number (DORMANT_GUARD=1) gets only the hidden form', async () => {
    const { w, tap } = await routed({ DORMANT_GUARD: '1' });
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), dormantSince: '2026-11-01T00:00:00.000Z' };
    w.store.put(st);
    expect((await tap('Jay')).statusCode).toBe(303);
    expect(w.s().outbox.at(-1)!.text).toBe(hiddenFormText('reply'));
    expect(w.s().outbox.some((m) => NOTE.test(m.text))).toBe(false);
  });

  it('private mode (PASSKEY_ENABLED=1): the hidden form goes and the real line is held', async () => {
    const { w, tap } = await routed({ PASSKEY_ENABLED: '1' });
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), privateSince: '2026-11-01T00:00:00.000Z' };
    w.store.put(st);
    await tap('Jay');
    expect(w.s().outbox.at(-1)!.text).toBe(hiddenFormText('reply'));
    expect(w.s().outbox.some((m) => NOTE.test(m.text))).toBe(false);
    expect(JSON.stringify(w.s().lock?.privateHeld ?? [])).toMatch(NOTE);
  });
});

// ---------------------------------------------------------------------------
// their data, and the model
// ---------------------------------------------------------------------------

describe('data', () => {
  it('older stored requests (no group fields) still read; the export lists each request with its payers; delete removes it all', async () => {
    const { w, tap } = await made();
    await tap('Jay');
    await w.say('request £20 for tickets');
    const file = buildExport(w.s(), { now: w.clock.now(), baseUrl: BASE }) as { payRequests: Record<string, unknown>[] };
    expect(file.payRequests).toHaveLength(2);
    expect(file.payRequests[0]).toMatchObject({ amount: 5, what: 'football', groupLink: true, expectedPeople: 14, status: 'open', saidTheyPaid: [{ name: 'Jay', at: expect.any(String) }] });
    expect(file.payRequests[1]).toMatchObject({ amount: 20, what: 'tickets', status: 'open' });
    expect(file.payRequests[1]).not.toHaveProperty('saidTheyPaid');
    const text = JSON.stringify(file);
    for (const r of w.s().requests ?? []) { expect(text).not.toContain(r.token); expect(text).not.toContain(r.ref); }
    expect(dataSummaryOf(w.s(), w.clock.now())).toMatch(/2 pay requests/);
    await w.say('delete my data');
    await w.say('DELETE');
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(JSON.stringify(w.store.list())).not.toContain('"Jay"');
  });

  it('an export with no requests has no payRequests section (as before)', async () => {
    const w = await world();
    expect(buildExport(w.s(), { now: w.clock.now() })).not.toHaveProperty('payRequests');
  });
});

describe('payer names never reach a model', () => {
  it('the person is told the names; the thread a model may read keeps the same lines with no names', async () => {
    const { w, tap } = await made();
    await tap('Zebedee'); await tap('Quentin Q');
    const sentBefore = w.s().outbox.length;
    const told = [...(await w.say("who's paid")), ...(await w.say("who hasn't paid")), ...(await w.say('take Zebedee off football'))];
    expect(all(told)).toMatch(/Zebedee and Quentin Q/); // what the person gets
    expect(all(told)).toContain("OK, I've taken Zebedee off the football list.");
    const st = w.s();
    expect(st.outbox.length).toBeGreaterThan(sentBefore);
    // The kept thread: the two payer notes, the tally, the unpaid line and the take-off line, none with a payer's name.
    const kept = st.outbox.map((m) => m.text).join('\n');
    expect(kept).not.toMatch(/zebedee|quentin/i);
    expect(kept).toContain("Someone says they've paid £5 for football. That's 1 of 14.");
    expect(kept).toContain('Football, £5 each: 2 of 14 have paid. 12 still to pay.');
    expect(kept).toContain('12 of 14 still to pay for football.');
    expect(kept).toContain("OK, I've taken Someone off the football list.");
    const ctx = buildChatContext(w.s(), refresh(w.s(), w.clock.now()));
    for (const text of [buildReplySystemPrompt(ctx), buildClassifySystemPrompt(ctx), JSON.stringify(contextForPrompt(ctx))]) {
      expect(text).not.toMatch(/quentin/i); // (the person's own "take Zebedee off football" is their words, kept as any text of theirs)
    }
  });

  it('a payer called Will or Bill does not blank "will" and "bill" out of what a model sees', async () => {
    const { w, tap } = await made();
    await tap('Will'); await tap('Bill');
    const names = namesToRedact(w.s()).map(([from]) => from);
    expect(names).not.toContain('WILL');
    expect(names).not.toContain('BILL');
    recordInbound(w.store, w.clock, w.userId, 'will my bill go out before payday?', 'simulator');
    const ctx = buildChatContext(w.s(), refresh(w.s(), w.clock.now()));
    expect(userTextForModel('will my bill go out before payday?', ctx)).toBe('will my bill go out before payday?');
  });
});

// ---------------------------------------------------------------------------
// live test fixes (Terra, 23 Nov 2026)
// ---------------------------------------------------------------------------

describe('live test fixes', () => {
  it('an ask that names everyone as the payer is a group link', () => {
    const rows: [string, number, string][] = [
      ['get everyone to pay me £6 for footy', 600, 'footy'],
      ['need £4 off each of the lads for the pitch', 400, 'pitch'],
      ['I need £4 from everyone for the pitch', 400, 'pitch'],
      ['collect £4 from everyone for the pitch', 400, 'pitch'],
      ['ask everyone for £6 for footy', 600, 'footy'],
      ['ask the lads to send £4 each for the pitch', 400, 'pitch'],
      ['request £5 from everyone for football', 500, 'football'],
      ['can you get the team to pay a fiver for kit please', 500, 'kit'],
      // (Terra's second run, 23 Nov 2026: eight wordings of its own that got no link.)
      ['collect 7 quid each from the football lads for the pitch', 700, 'pitch'],
      ['can everyone chip in a tenner for Jess birthday meal', 1000, 'jess birthday meal'],
      ['get the office to chip in £5 each for the leaving gift', 500, 'leaving gift'],
      ['ask all the parents for 12 quid each for the kids party', 1200, 'kids party'],
      ['everyone owes me a fiver for the birthday dinner', 500, 'birthday dinner'],
      ['sort a link so the boys can pay 30 quid each for the stag weekend', 3000, 'stag weekend'],
      ['could we all chip in a tenner for Sarah leaving present', 1000, 'sarah leaving present'],
      ['get the parents to pay £8 each for the kids party', 800, 'kids party'],
      ['I need a link for everyone to pay £5 for football', 500, 'football'],
    ];
    for (const [text, amountMinor, label] of rows) {
      expect(parseGroupAsk(text, 'GBP'), text).toEqual({ kind: 'create', amountMinor, label });
    }
    expect(parseGroupAsk('need 6 from the 8 of us for football', 'GBP')).toEqual({ kind: 'create', amountMinor: 600, label: 'football', expected: 8 });
    expect(parseGroupAsk('get the 8 of us to pay £6 for football', 'GBP')).toEqual({ kind: 'create', amountMinor: 600, label: 'football', expected: 8 });
  });

  it('near misses of those are not read here', () => {
    for (const text of ['£20 from everyone for my birthday', 'I got £20 from everyone for my birthday', 'get everyone to pay me back',
      "take £5 off everyone's bill", 'everyone paid me £5', 'request £20 from Jay for tickets', 'get Jay to pay me £6 for footy',
      'the kids pay £3 for lunch', 'ask the office for 2 days off', 'can everyone pay me back', 'could we all chip in for a present',
      'everyone owes me', 'we all paid £5 for parking', 'get the team to send me their details', 'the lads owe me a pint']) {
      expect(parseGroupAsk(text, 'GBP'), text).toBeNull();
    }
  });

  it('"get everyone to pay me £6 for footy" makes the link in the chat', async () => {
    const w = await world();
    const out = all(await w.say('get everyone to pay me £6 for footy'));
    expect(out).toMatch(/^Here's your £6 each link for footy:\n/);
    expect(group(w)).toHaveLength(1);
    expect(w.s().goals.length).toBe(0);
  });

  it('"who\'s paid for <a name no link has>" with a group link open: one plain line', async () => {
    const { w } = await made();
    expect(all(await w.say("who's paid for underwater chess"))).toBe('I can\'t find a group link for underwater chess. Say "my requests" to see them.');
  });

  it('a name typed in lower case shows with its capital on the page, as in the chat', async () => {
    const { tap, app, token } = await made();
    expect((await tap('priya')).statusCode).toBe(303);
    const page = (await app.inject({ method: 'GET', url: `/r/${token}?paid=1` })).body;
    expect(page).toContain('<li>Priya</li>');
    expect(page).toContain('Thanks, Priya.');
    const again = await tap('PRIYA');
    expect(again.statusCode).toBe(409);
    expect(again.body).toContain('Priya is already on the list. If you&#39;re a different Priya, add your initial, like &quot;Priya S&quot;.');
  });

  it('a whole team on one address is not turned away; with the switch off the limit is as before', async () => {
    const { app, token, w } = await made();
    for (let i = 0; i < 60; i++) expect((await app.inject({ method: 'GET', url: `/r/${token}` })).statusCode, String(i)).toBe(200);
    const single = tokenIn(all(await w.say('request £20 for tickets')))!;
    const off = await server(w.deps, { SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1' });
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await off.inject({ method: 'GET', url: `/r/${single}` })).statusCode);
    expect(codes.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(codes[30]).toBe(429);
  });
});

// ---------------------------------------------------------------------------
// a pasted sign-up list (owner live test, 24 Nov 2026: the football list with "split £90 ... remove me" got no link)
// ---------------------------------------------------------------------------

const FOOTBALL_LIST = `Here’s a list of the people we played football with can you split £90 equally amongst everyone and remove me (Ibrahim from the list)

Ins for Monday 23rd @ Watford PL 9:15pm.

Add your name to the list.
capped at 18. Pitch fee will be split equally.

1. Ibrahim
2. Husam
3. Saqib
4. Bilal
5. Abdelrahman
6. Muddaser
7. Masood
8. Shahz
9. mirko
10. akram
11. marwane
12. Ayaan
13. Zeeshan
14. musa
15.Aziz
16. Isa
17. sami
18. Wafi`;

describe('a pasted list of names', () => {
  it('the owner\'s football message: £90 over 18 is £5 each, Ibrahim left off, 17 pay', () => {
    expect(parseGroupList(FOOTBALL_LIST, 'GBP', 'Sam Carter')).toEqual({
      kind: 'list', amountMinor: 500, totalMinor: 9000, ways: 18, payers: 17, selfOff: true, selfNotFound: false, label: 'football',
      names: ['Husam', 'Saqib', 'Bilal', 'Abdelrahman', 'Muddaser', 'Masood', 'Shahz', 'mirko', 'akram', 'marwane', 'Ayaan', 'Zeeshan', 'musa',
        'Aziz', 'Isa', 'sami', 'Wafi'],
    });
  });

  it('a total that does not divide is rounded up to the penny; "£5 each" is what each pays; their own first name counts as them', () => {
    const list = (top: string, names = ['Jay', 'Priya', 'Tom']) => `${top}\n${names.map((n, i) => `${i + 1}. ${n}`).join('\n')}`;
    expect(parseGroupList(list('split £20 between these for padel'), 'GBP')).toMatchObject({ amountMinor: 667, totalMinor: 2000, ways: 3, payers: 3, selfOff: false, label: 'padel' });
    expect(parseGroupList(list('request £5 each from this lot'), 'GBP')).toMatchObject({ amountMinor: 500, payers: 3, selfOff: false });
    expect(parseGroupList(list('split £40 between us, not me', ['Sam', 'Jay', 'Priya', 'Tom']), 'GBP', 'Sam Carter'))
      .toMatchObject({ amountMinor: 1000, ways: 4, payers: 3, selfOff: true });
    expect(parseGroupList(list('split £30 between everyone except me'), 'GBP', 'Sam Carter'))
      .toMatchObject({ amountMinor: 1000, payers: 3, selfOff: false, selfNotFound: true });
    expect(parseGroupList('split £30 with:\n- Jay ✅\n- Priya\n- Tom (GK)\n- ', 'GBP')).toMatchObject({ amountMinor: 1000, payers: 3 });
  });

  it('near misses are read as before: no ask, a list that is not names, one line, two amounts asked about', () => {
    expect(parseGroupList('Ins for Monday\n1. Jay\n2. Priya\n3. Tom', 'GBP')).toBeNull();
    expect(parseGroupList('split £90 between\n1. 2 pizzas\n2. drinks', 'GBP')).toBeNull();
    expect(parseGroupList('shopping list\n1. milk and bread\n2. eggs', 'GBP')).toBeNull();
    expect(parseGroupList('split £90 between Jay, Priya and Tom', 'GBP')).toBeNull();
    expect(parseGroupList('1. Jay\n2. Priya', 'GBP')).toBeNull();
    expect(parseGroupList('split £90 and £10 for balls\n1. Jay\n2. Priya', 'GBP')).toMatchObject({ problem: 'two' });
  });

  it('in the chat: one message with the sum, who pays and the link; one group request expecting 17; nothing logged', async () => {
    const w = await world();
    const before = w.s().txns.length;
    const out = await w.say(FOOTBALL_LIST);
    clean(out);
    const token = tokenIn(all(out))!;
    expect(all(out)).toBe(`£90 split 18 ways is £5 each. I've left you off, so 17 people pay.\nHere's your £5 each link for football:\n${BASE}/r/${token}\n` +
      'Drop it in your group chat. Everyone\'s name is on it: each taps their name, pays and taps "I\'ve paid", and I\'ll tell you who has.');
    expect(group(w)).toHaveLength(1);
    expect(group(w)[0]).toMatchObject({ amountMinor: 500, expected: 17, label: 'football', status: 'open' });
    expect(group(w)[0].roster).toHaveLength(17);
    expect(group(w)[0].roster?.[0]).toBe('Husam');
    expect(w.s().txns.length).toBe(before);
    // No player's name is kept in the thread.
    expect(JSON.stringify(w.s().outbox)).not.toMatch(/Husam|Abdelrahman/);
  });

  it('flag off: the list is not read here', async () => {
    const w = await world({ group: false });
    await w.say(FOOTBALL_LIST);
    expect(group(w)).toHaveLength(0);
  });
});

describe('a roster link (everyone\'s name on the page)', () => {
  async function roster() {
    const w = await world();
    const out = await w.say(FOOTBALL_LIST);
    const token = tokenIn(all(out))!;
    const app = await server(w.deps);
    return { w, token, app };
  }

  it('the page lists every name with its amount; a name leads to that person\'s page with their own "I\'ve paid"', async () => {
    const { token, app } = await roster();
    const list = await app.inject({ method: 'GET', url: `/r/${token}` });
    expect(list.statusCode).toBe(200);
    expect(list.body).toContain('Tap your name to see how to pay. 0 of 17 paid.');
    expect(list.body).toContain(`href="/r/${token}?who=1"`);
    expect(list.body).toContain('<span class="row-name">Husam</span>');
    expect(list.body).toContain('<span class="row-name">Mirko</span>');
    expect(list.body).not.toContain('Ibrahim');
    expect(list.body).toContain('<summary>Not on the list?</summary>');
    const me = await app.inject({ method: 'GET', url: `/r/${token}?who=2` });
    expect(me.body).toContain('Saqib, you owe</span> <span class="owe-amount">£5</span>');
    expect(me.body).toContain('<input type="hidden" name="name" value="Saqib">');
    expect(me.body).toContain('For football, to Sam.');
    // A place that is not on the list: the list.
    const none = await app.inject({ method: 'GET', url: `/r/${token}?who=40` });
    expect(none.body).toContain('Tap your name to see how to pay.');
  });

  it('tapping "I\'ve paid" ticks that name, the person is told, and "who hasn\'t paid" names the rest', async () => {
    const { w, token, app } = await roster();
    const res = await app.inject(form(token, 'Saqib'));
    expect(res.statusCode).toBe(303);
    const after = await app.inject({ method: 'GET', url: `/r/${token}?paid=1` });
    expect(after.body).toContain('Thanks, Saqib.');
    expect(after.body).toContain('1 of 17 paid.');
    expect(after.body).toMatch(/row-done">[^]*?Saqib<\/span><span class="row-state">/);
    expect(after.body).not.toContain(`href="/r/${token}?who=2"`);
    // Tapped again: told, not added twice.
    expect((await app.inject(form(token, 'saqib'))).statusCode).toBe(409);
    const tally = await w.say("who hasn't paid");
    clean(tally);
    expect(all(tally)).toMatch(/^16 of 17 still to pay for football: Husam, Bilal, Abdelrahman, .* and Wafi\.$/);
    expect(all(tally)).not.toContain('Saqib');
    // The thread keeps it without names.
    expect(JSON.stringify(w.s().outbox)).not.toMatch(/Husam|Saqib/);
  });

  it('"football again" makes a new link with the same names', async () => {
    const { w } = await roster();
    await w.say('football again');
    expect(group(w)).toHaveLength(2);
    expect(group(w)[1].roster).toEqual(group(w)[0].roster);
  });
});

describe('"split it equally amongst them" after a list', () => {
  const at = (min: number) => new Date(Date.parse('2026-11-24T14:00:00Z') + min * 60_000).toISOString();
  const NOW = new Date('2026-11-24T14:10:00Z');
  const LIST_ONLY = 'football tonight, remove me (Ibrahim)\n1. Ibrahim\n2. Husam\n3. Saqib\n4. Bilal';

  it('reads the newest list from the last hour, with its amount or this one', () => {
    expect(groupListFollowUp("I've spent it I want you to split it equally amongst them", [{ text: FOOTBALL_LIST, at: at(5) }], NOW, 'GBP'))
      .toMatchObject({ amountMinor: 500, payers: 17, selfOff: true, label: 'football' });
    expect(groupListFollowUp('split £40 between them', [{ text: LIST_ONLY, at: at(5) }], NOW, 'GBP'))
      .toMatchObject({ amountMinor: 1000, ways: 4, payers: 3, names: ['Husam', 'Saqib', 'Bilal'] });
  });

  it('nothing recent, no list, or no pointer: null (read as before)', () => {
    expect(groupListFollowUp('split it equally amongst them', [{ text: FOOTBALL_LIST, at: at(-90) }], NOW, 'GBP')).toBeNull();
    expect(groupListFollowUp('split it equally amongst them', [{ text: 'hi', at: at(5) }], NOW, 'GBP')).toBeNull();
    expect(groupListFollowUp('how much have I spent', [{ text: FOOTBALL_LIST, at: at(5) }], NOW, 'GBP')).toBeNull();
  });

  it('in the chat, the owner\'s second message makes the link', async () => {
    const w = await world();
    await w.say('1. Husam\n2. Saqib\n3. Bilal\nplayed football tonight, pitch was £60');
    const out = await w.say("I've spent it I want you to split it equally amongst them");
    clean(out);
    expect(all(out)).toMatch(/^£60 split 3 ways is £20 each\. 3 people on your list pay\.\nHere's your £20 each link for football:/);
    expect(group(w)[0].roster).toEqual(['Husam', 'Saqib', 'Bilal']);
  });
});
