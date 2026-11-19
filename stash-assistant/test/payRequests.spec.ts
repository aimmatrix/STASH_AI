// Pay requests and the pay profile (owner request, 19 Nov 2026): "request £20", "show my pay QR". REQUESTS_ENABLED=1 with SPLIT_ENABLED=1.
// Fastify inject only, no network.
import { createHash } from 'node:crypto';
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { createProviders } from '../src/bank';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { parseRequestAsk } from '../src/brain/requestTurn';
import { encodeQr, qrSvg } from '../src/request/qr';
import { REQUESTS_OPEN_MAX, createRequest } from '../src/request/token';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage } from '../src/types';
// @ts-expect-error plain browser module, no types
import { boot } from '../web/split.js';

const MON = '2026-11-09';
const BASE = 'https://stash.example';
const ON = { SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1' };

afterEach(() => vi.unstubAllEnvs());

async function world(o: { requests?: boolean } = {}) {
  vi.unstubAllEnvs();
  vi.stubEnv('SPLIT_ENABLED', '1');
  if (o.requests !== false) vi.stubEnv('REQUESTS_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE, log: () => {}, guardLog: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const addDetails = async () => { await say('04-00-04 12345678 Sam Carter'); return say('yes'); };
  return { store, clock, deps, userId, s, say, addDetails };
}

async function server(deps: Deps, env: Record<string, string> = ON) {
  const app: FastifyInstance = fastify();
  await app.register(formbody);
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'That page does not exist.' }));
  registerLinkRoutes(app, { deps, providers: createProviders(env, globalThis.fetch as typeof fetch, () => deps.clock.now()), env, baseUrl: BASE });
  return app;
}

const last = (out: OutboundMessage[]) => out.map((m) => m.text).join('\n');
const linkIn = (text: string, kind: 'r' | 'p') => text.match(new RegExp(`${BASE}/${kind}/([A-Za-z0-9_-]{22})(/qr)?`));
function clean(messages: OutboundMessage[]) {
  for (const m of messages) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
}

// ---------------------------------------------------------------------------
// the QR code
// ---------------------------------------------------------------------------

describe('QR codes match python-qrcode module for module', () => {
  // Golden values: sha256 of the module bits (row by row, '1' dark) made by python-qrcode 7 with the same text, level and mask.
  const golden = [
    { text: 'https://stashai.co.uk/p/AbCdEfGhIjKlMnOpQrStUv', ecc: 'Q', mask: 3, version: 4, sha: '7eff0334680f54e1b79c38198f26cb171485131a2bfc513a92836747b5a50973' },
    { text: 'https://stashai.co.uk/r/AbCdEfGhIjKlMnOpQrStUv', ecc: 'M', mask: 5, version: 4, sha: '7344664bbcd32fa761ead5b4783b87fa84e8bfd37233718895eb3183745cfbe3' },
    { text: 'hi', ecc: 'L', mask: 0, version: 1, sha: '4884894b9f1a6f9f6a8135a216d0c165f87cf0c5937776ad3ccfa89226fca60b' },
    { text: 'x'.repeat(300), ecc: 'H', mask: 7, version: 18, sha: 'c12649df4aa3a07ebd51bcf15de0cc2f47821d3d253599be344f6b4b9f215eda' },
    { text: 'é£ unicode ✓', ecc: 'M', mask: 2, version: 2, sha: 'ce72a05a47ba46b43bf1da6f0aec287e5b07c8077588aefb55a4b9a990eadb49' },
  ] as const;
  for (const g of golden) {
    it(`${g.text.slice(0, 24)} (${g.ecc}, mask ${g.mask})`, () => {
      const q = encodeQr(g.text, { ecc: g.ecc, mask: g.mask });
      expect(q.version).toBe(g.version);
      const bits = q.modules.map((r) => r.map((m) => (m ? '1' : '0')).join('')).join('');
      expect(createHash('sha256').update(bits).digest('hex')).toBe(g.sha);
    });
  }

  it('the SVG holds only numbers and the label it was given', () => {
    const svg = qrSvg(encodeQr('https://stash.example/p/AbCdEfGhIjKlMnOpQrStUv'), 'QR code');
    expect(svg).toMatch(/^<svg class="qr" viewBox="0 0 \d+ \d+"/);
    expect(svg).not.toMatch(/style=/);
  });
});

// ---------------------------------------------------------------------------
// reading the ask
// ---------------------------------------------------------------------------

describe('parseRequestAsk', () => {
  const p = (t: string) => parseRequestAsk(t, 'GBP');
  it('reads the owner\'s own wording and its neighbours', () => {
    expect(p('can you create me a request for £20')).toEqual({ kind: 'create', amountMinor: 2000 });
    expect(p('request £20 from Jay for cinema tickets')).toEqual({ kind: 'create', amountMinor: 2000, fromName: 'jay', label: 'cinema tickets' });
    expect(p('make a payment link for 15.50')).toEqual({ kind: 'create', amountMinor: 1550 });
    expect(p('send a request to Priya for £12 for lunch')).toEqual({ kind: 'create', amountMinor: 1200, fromName: 'priya', label: 'lunch' });
    expect(p('I want to request 30 quid off Tom please')).toEqual({ kind: 'create', amountMinor: 3000, fromName: 'tom' });
    expect(p('create a request')).toEqual({ kind: 'create' });
  });
  it('reads the pay profile asks', () => {
    for (const t of ['pull up my payment profile', 'show my bank details', 'my qr code', 'pay qr', 'can you pull up my bank details?', 'send me my pay QR', 'payment profile']) {
      expect(p(t), t).toEqual({ kind: 'profile' });
    }
  });
  it('lists and cancels', () => {
    expect(p('my requests')).toEqual({ kind: 'list' });
    expect(p('cancel my last request')).toEqual({ kind: 'cancel' });
  });
  it('leaves everything else alone', () => {
    for (const t of ['request a callback', 'spent £20 on lunch', 'add my bank details', 'what bank details do you have', 'I got a request from my landlord for £20',
      'split £60 with Jay', 'send £20 to Jay', 'my bank details are 04-00-04 12345678']) {
      expect(p(t), t).toBeNull();
    }
  });
  it('refuses an amount it cannot read whole or in another currency', () => {
    expect(p('request £20 or £30')?.kind).toBe('create');
    expect(p('request £20 or £30')).toHaveProperty('problem');
    expect(p('request ₦5,000')).toEqual({ kind: 'create', problem: 'foreign' });
  });
});

// ---------------------------------------------------------------------------
// the chat
// ---------------------------------------------------------------------------

describe('the chat', () => {
  it('flag off: "request £20" is not read here (no link, nothing kept)', async () => {
    const w = await world({ requests: false });
    const out = await w.say('request £20 from Jay');
    expect(last(out)).not.toMatch(/\/r\//);
    expect(w.s().requests).toBeUndefined();
  });

  it('with details saved: one message with the link, nothing logged as a spend', async () => {
    const w = await world();
    await w.addDetails();
    const before = w.s().txns.length;
    const out = await w.say('can you create me a request for £20');
    clean(out);
    expect(last(out)).toContain("Here's your £20 request:");
    expect(linkIn(last(out), 'r')).not.toBeNull();
    expect(w.s().requests?.length).toBe(1);
    expect(w.s().txns.length).toBe(before);
  });

  it('with no details: asks for them, and sends the waiting link once they are saved', async () => {
    const w = await world();
    const out = await w.say('request £20 from Jay for tickets');
    clean(out);
    expect(last(out)).toMatch(/as soon as I know where the money should go/);
    expect(linkIn(last(out), 'r')).toBeNull();
    expect(w.s().flow?.type).toBe('payee');
    const read = await w.say('04-00-04 12345678 Sam Carter');
    expect(last(read)).toMatch(/ending 5678/);
    const saved = await w.say('yes');
    clean(saved);
    expect(last(saved)).toMatch(/Saved\./);
    expect(last(saved)).toMatch(/Your £20 request for tickets is ready:/);
    expect(linkIn(last(saved), 'r')).not.toBeNull();
    expect(w.s().requests?.[0].waitsForDetails).toBeUndefined();
  });

  it('"pull up my payment profile" gives the QR link; it is the same token each time', async () => {
    const w = await world();
    await w.addDetails();
    const a = await w.say('pull up my payment profile');
    clean(a);
    const m1 = linkIn(last(a), 'p');
    expect(m1?.[2]).toBe('/qr');
    const b = await w.say('show my bank details');
    expect(linkIn(last(b), 'p')?.[1]).toBe(m1?.[1]);
  });

  it('my requests, then cancel my request', async () => {
    const w = await world();
    await w.addDetails();
    await w.say('request £20 for tickets');
    await w.say('request £5 from Jay');
    const list = await w.say('my requests');
    expect(last(list)).toMatch(/1\. £5 from Jay[\s\S]*2\. £20 for tickets/);
    const done = await w.say('cancel my request');
    expect(last(done)).toMatch(/£5 request is cancelled/);
    expect(w.s().requests?.find((r) => r.amountMinor === 500)?.status).toBe('cancelled');
  });

  it('keeps at most REQUESTS_OPEN_MAX open', async () => {
    const w = await world();
    const st = w.s();
    for (let i = 0; i < REQUESTS_OPEN_MAX + 3; i++) createRequest(st, { amountMinor: 100 + i, currency: 'GBP', now: w.clock.now() });
    expect(st.requests?.filter((r) => r.status === 'open').length).toBe(REQUESTS_OPEN_MAX);
  });
});

// ---------------------------------------------------------------------------
// the pages
// ---------------------------------------------------------------------------

describe('the pages', () => {
  async function made() {
    const w = await world();
    await w.addDetails();
    const out = await w.say('request £20 from Jay for tickets');
    const token = linkIn(last(out), 'r')![1];
    const prof = await w.say('my pay qr');
    const ptoken = linkIn(last(prof), 'p')![1];
    const app = await server(w.deps);
    return { w, token, ptoken, app };
  }

  it('the request page shows the amount, the details and "I\'ve paid"; its QR view holds the link', async () => {
    const { token, app } = await made();
    const page = await app.inject({ method: 'GET', url: `/r/${token}` });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('£20');
    expect(page.body).toContain('for tickets');
    expect(page.body).toContain('12345678');
    expect(page.body).toContain("I've paid");
    expect(page.body).toContain('og:title" content="Sam is requesting £20"');
    expect(page.body.replace(/<span class="field-value">Sam Carter<\/span>|data-copy="Sam Carter"/g, '')).not.toContain('Carter'); // first name only, but for the account name
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    const qr = await app.inject({ method: 'GET', url: `/r/${token}/qr` });
    expect(qr.statusCode).toBe(200);
    expect(qr.body).toContain('<svg class="qr"');
    expect(qr.body).toContain(`data-share-url="${BASE}/r/${token}"`);
  });

  it('"I\'ve paid" marks it once and tells the person once', async () => {
    const { w, token, app } = await made();
    const tap = () => app.inject({ method: 'POST', url: `/r/${token}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASE }, payload: `t=${token}` });
    const first = await tap();
    expect(first.statusCode).toBe(303);
    expect(w.s().requests?.[0].status).toBe('claimed');
    const notes = w.s().outbox.filter((m) => /says they've paid your £20 request/.test(m.text));
    expect(notes.length).toBe(1);
    expect(notes[0].text).toMatch(/Jay says they've paid your £20 request for tickets\. Check your bank for the reference STASH-/);
    await tap();
    expect(w.s().outbox.filter((m) => /says they've paid/.test(m.text)).length).toBe(1);
    const after = await app.inject({ method: 'GET', url: `/r/${token}` });
    expect(after.body).toContain('Thanks, Jay');
  });

  it('refuses a tap from another site or without the token in the body', async () => {
    const { w, token, app } = await made();
    const other = await app.inject({ method: 'POST', url: `/r/${token}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' }, payload: `t=${token}` });
    expect(other.statusCode).toBe(403);
    const noBody = await app.inject({ method: 'POST', url: `/r/${token}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASE }, payload: 't=x' });
    expect(noBody.statusCode).toBe(403);
    expect(w.s().requests?.[0].status).toBe('open');
  });

  it('the profile page shows the details with no amount; its QR holds the profile link', async () => {
    const { ptoken, app } = await made();
    const page = await app.inject({ method: 'GET', url: `/p/${ptoken}` });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('Pay Sam');
    expect(page.body).toContain('04-00-04');
    expect(page.body).not.toContain("I've paid");
    const qr = await app.inject({ method: 'GET', url: `/p/${ptoken}/qr` });
    expect(qr.body).toContain('Scan to pay Sam');
    expect(qr.body).toContain(`data-share-url="${BASE}/p/${ptoken}"`);
  });

  it('dead page for: a wrong token, a cancelled request, forgotten details, STOP; START does not bring them back', async () => {
    const { w, token, ptoken, app } = await made();
    const status = async (url: string) => (await app.inject({ method: 'GET', url })).statusCode;
    expect(await status('/r/AAAAAAAAAAAAAAAAAAAAAA')).toBe(404);
    expect(await status('/p/not-a-token')).toBe(404);
    await w.say('stop');
    expect(await status(`/r/${token}`)).toBe(404);
    expect(await status(`/p/${ptoken}`)).toBe(404);
    expect(await status(`/p/${ptoken}/qr`)).toBe(404);
    await w.say('start');
    expect(await status(`/r/${token}`)).toBe(404);
    expect(await status(`/p/${ptoken}`)).toBe(404);
  });

  it('forget my bank details: the pages stop showing them at once', async () => {
    const { w, token, ptoken, app } = await made();
    await w.say('forget my bank details');
    expect(w.s().payee).toBeUndefined();
    expect((await app.inject({ method: 'GET', url: `/r/${token}` })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/p/${ptoken}` })).statusCode).toBe(404);
  });

  it('flag off: no route at all', async () => {
    const { w, token } = await made();
    const app = await server(w.deps, { SPLIT_ENABLED: '1' });
    const res = await app.inject({ method: 'GET', url: `/r/${token}` });
    expect(res.statusCode).toBe(404);
    expect(res.body).toContain('That page does not exist.');
  });
});

describe('web/split.js: the Share link button', () => {
  function fakeButton() {
    const attrs: Record<string, string> = { 'data-share-url': 'https://stash.example/p/x', 'data-share-title': 'Pay Sam' };
    let click: (() => void) | undefined;
    return {
      hidden: true, textContent: 'Share link', childNodes: [] as unknown[],
      getAttribute: (k: string) => attrs[k] ?? null, setAttribute: (k: string, v: string) => { attrs[k] = v; },
      replaceChildren: () => {}, addEventListener: (_e: string, fn: () => void) => { click = fn; }, tap: () => click?.(), attrs,
    };
  }
  const docWith = (button: unknown) => ({ querySelectorAll: () => [], querySelector: (sel: string) => (sel.startsWith('button.share') ? button : null) });

  it('opens the share sheet where there is one', async () => {
    const b = fakeButton();
    const shared: unknown[] = [];
    boot(docWith(b), { share: (d: unknown) => { shared.push(d); return Promise.resolve(); } });
    expect(b.hidden).toBe(false);
    b.tap();
    await new Promise((r) => setTimeout(r, 0));
    expect(shared).toEqual([{ title: 'Pay Sam', url: 'https://stash.example/p/x' }]);
  });

  it('copies the link where there is only a clipboard, and stays hidden with neither', async () => {
    const b = fakeButton();
    const copied: string[] = [];
    boot(docWith(b), { clipboard: { writeText: (t: string) => { copied.push(t); return Promise.resolve(); } } }, { setTimeout: () => 0 });
    b.tap();
    await new Promise((r) => setTimeout(r, 0));
    expect(copied).toEqual(['https://stash.example/p/x']);
    expect(b.textContent).toBe('Link copied');
    const none = fakeButton();
    boot(docWith(none), {});
    expect(none.hidden).toBe(true);
  });
});
