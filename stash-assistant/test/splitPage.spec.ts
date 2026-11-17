// Task 11.3: the split request page (/s/<token>). Fastify inject only; no network, no real server.
// Acceptance: a wrong, expired or cancelled token shows nothing about anyone; "I've paid" twice changes nothing; the page's script runs
// with no errors (test/splitPageScript.spec.ts); a per-IP rate limit; nothing at all without SPLIT_ENABLED=1.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterAll, describe, expect, it } from 'vitest';
import { createStore, newUserState } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { createProviders } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createWaitlist } from '../src/server/waitlist';
import { SPLIT_PAGE_PER_IP } from '../src/server/splitRoutes';
import { newSplitToken, SPLIT_LINK_DAYS } from '../src/split/token';
import { firstName, pageAmount, SAFETY_LINE } from '../src/split/page';
import type { Deps, PayeeDetails, SplitBill, SplitPerson, Store, UserState, UserView } from '../src/types';

const BASE = 'https://stash.test';
const NOW = '2026-11-12T12:00:00.000Z';
const ON = { SPLIT_ENABLED: '1' };
type Env = Record<string, string | undefined>;

function wall(start = 1_800_000_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

/** Hardening R6 (SRV-7): each person's own page key (22 url-safe characters, like a token), fixed per reference for the tests. */
const keyOf = (ref: string): string => `K${ref.replace(/[^A-Za-z0-9]/g, '')}${'x'.repeat(22)}`.slice(0, 22);
const JAY_KEY = keyOf('STASH-AB2C');
const PRIYA_KEY = keyOf('STASH-DE3F');

function person(name: string, ref: string, owedMinor: number, extra: Partial<SplitPerson> = {}): SplitPerson {
  return { name, owedMinor, status: 'open', ref, key: keyOf(ref), ...extra };
}

function split(o: Partial<SplitBill> = {}): SplitBill {
  return {
    id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000,
    people: [person('Jay', 'STASH-AB2C', 2000), person('Priya', 'STASH-DE3F', 2000)],
    token: newSplitToken(), tokenAt: NOW, createdDay: '2026-11-12', createdAt: NOW, ...o,
  };
}

const GB_PAYEE: PayeeDetails = { kind: 'gb_bank', accountName: 'Sam Carter', sortCode: '040004', accountNumber: '12345678', source: 'typed', savedAt: NOW, confirmedAt: NOW };

function owner(o: { name?: string; splits?: SplitBill[]; payee?: PayeeDetails; userId?: string; phone?: string; email?: string } = {}): UserState {
  const s = newUserState({
    userId: o.userId ?? 'u_sam', name: o.name ?? 'Sam Carter', phone: o.phone ?? '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '', ...(o.email ? { email: o.email } : {}),
  }, []);
  s.splits = o.splits ?? [split()];
  if (o.payee) s.payee = o.payee;
  return s;
}

async function boot(env: Env = ON, o: { store?: Store; now?: () => number; onSplitClaimed?: (s: UserState, sp: SplitBill, p: SplitPerson) => void } = {}) {
  const store = o.store ?? createStore();
  const clock = createClock(NOW);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE };
  const app: FastifyInstance = fastify();
  await app.register(formbody);
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'That page does not exist.' })); // as routes.ts
  registerLinkRoutes(app, {
    deps, providers: createProviders(env, globalThis.fetch as typeof fetch, () => clock.now()), env, baseUrl: BASE,
    ...(o.now ? { now: o.now } : {}), ...(o.onSplitClaimed ? { onSplitClaimed: o.onSplitClaimed } : {}),
  });
  return { app, store, clock, deps };
}

const tap = (app: FastifyInstance, token: string, ref: string, o: { t?: string; headers?: Record<string, string> } = {}) =>
  app.inject({
    method: 'POST', url: `/s/${token}/${ref}/paid`,
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(o.headers ?? {}) },
    payload: new URLSearchParams({ t: o.t ?? token }).toString(),
  });

describe('page helpers', () => {
  it('amounts to the penny (people type them into a bank app), naira to the kobo', () => {
    expect(pageAmount(2000, 'GBP')).toBe('£20');
    expect(pageAmount(667, 'GBP')).toBe('£6.67');
    expect(pageAmount(123_456_78, 'GBP')).toBe('£123,456.78');
    expect(pageAmount(500_000, 'NGN')).toBe('₦5,000');
    expect(pageAmount(666_667, 'NGN')).toBe('₦6,666.67');
  });
  it('the asker by first name only', () => {
    expect(firstName('sam carter')).toBe('Sam');
    expect(firstName('  Ada   Obi ')).toBe('Ada');
    expect(firstName('')).toBe('your friend');
    expect(firstName(undefined)).toBe('your friend');
  });
});

describe('the request page: what it shows', () => {
  it('lists what it is for, the asker by first name, and each person with what they owe; never a phone, email, surname or another split', async () => {
    const other = split({ id: 'sp_2', label: 'the gig', people: [person('Zed', 'STASH-ZZ9Z', 4321)] });
    const { app, store } = await boot();
    const s = owner({ splits: [split(), other], payee: GB_PAYEE, email: 'sam.carter@example.com' });
    store.put(s);
    const r = await app.inject({ method: 'GET', url: `/s/${s.splits![0].token}` });
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('<h1>Dinner</h1>');
    expect(r.body).toContain('Sam asked you to split');
    expect(r.body).toContain('Jay');
    expect(r.body).toContain('Priya');
    expect(r.body).toContain('£20');
    expect(r.body).toContain(SAFETY_LINE);
    expect(r.body).toContain(`href="/s/${s.splits![0].token}/STASH-AB2C"`);
    for (const absent of ['Carter', '7700', '+44', 'example.com', 'Zed', 'gig', '43.21', other.token, '12345678', '040004', 'u_sam']) {
      expect(r.body, absent).not.toContain(absent);
    }
  });

  it('a person page shows the account name, sort code and number with copy buttons, the amount and their own reference, and one "I\'ve paid" button', async () => {
    const { app, store } = await boot();
    const s = owner({ payee: GB_PAYEE });
    store.put(s);
    const token = s.splits![0].token;
    const r = await app.inject({ method: 'GET', url: `/s/${token}/${JAY_KEY}` }); // R6 SRV-7: Jay's own page
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('Jay, you owe</span> <span class="owe-amount">£20</span>');
    expect(r.body).toContain('Sam Carter'); // typed as the account name: shown
    expect(r.body).toContain('04-00-04');
    expect(r.body).toContain('data-copy="040004"');
    expect(r.body).toContain('data-copy="12345678"');
    expect(r.body).toContain('data-copy="STASH-AB2C"');
    expect(r.body).not.toContain('STASH-DE3F'); // not Priya's reference
    expect(r.body.match(/class="btn"/g)).toHaveLength(1);
    expect(r.body).toContain(`action="/s/${token}/${JAY_KEY}/paid"`);
    expect(r.body).toContain(`name="t" value="${token}"`);
    expect(r.body).toContain(SAFETY_LINE);
  });

  it('a Nigerian payee: bank name, account name and NUBAN, naira to the kobo', async () => {
    const { app, store } = await boot();
    const s = owner({
      name: 'Ada', payee: { kind: 'ng_bank', accountName: 'Ada Obi', bankName: 'GTBank', nuban: '0123456789', source: 'typed', savedAt: NOW, confirmedAt: NOW },
      splits: [split({ currency: 'NGN', people: [person('Tunde', 'STASH-NG2A', 666_667)] })],
    });
    store.put(s);
    const r = await app.inject({ method: 'GET', url: `/s/${s.splits![0].token}/STASH-NG2A` });
    expect(r.body).toContain('₦6,666.67');
    expect(r.body).toContain('GTBank');
    expect(r.body).toContain('data-copy="0123456789"');
  });

  it('a pay link: one outlined button with the amount filled in where the rail allows (Monzo), and the reference', async () => {
    const { app, store } = await boot();
    const s = owner({ payee: { kind: 'link', url: 'https://monzo.me/samc', savedAt: NOW, confirmedAt: NOW } });
    store.put(s);
    const r = await app.inject({ method: 'GET', url: `/s/${s.splits![0].token}/${JAY_KEY}` });
    expect(r.body).toContain('href="https://monzo.me/samc?amount=20&amp;description=STASH-AB2C"');
    expect(r.body).toContain('Pay £20 with Monzo');
    expect(r.body).toContain('rel="noopener noreferrer"');
    expect(r.body.match(/class="btn"/g)).toHaveLength(1);
  });

  it('a Revolut link cannot carry the amount: "Open Revolut" and the amount to type', async () => {
    const { app, store } = await boot();
    const s = owner({ payee: { kind: 'link', url: 'https://revolut.me/samc', savedAt: NOW, confirmedAt: NOW } });
    store.put(s);
    const r = await app.inject({ method: 'GET', url: `/s/${s.splits![0].token}/STASH-AB2C` });
    expect(r.body).toContain('href="https://revolut.me/samc"');
    expect(r.body).toContain('Open Revolut');
    expect(r.body).toContain('Enter £20.');
  });

  // Run 8 (task 17.2, owner question 141): naira is bank transfer only, so a naira split shows no pay link at all (it used to open the
  // bare Monzo link with the amount to type).
  it('a Monzo link on a naira split: no link at all, the page says to ask how to pay', async () => {
    const { app, store } = await boot();
    const s = owner({
      name: 'Ada', payee: { kind: 'link', url: 'https://monzo.me/sam', savedAt: NOW, confirmedAt: NOW },
      splits: [split({ currency: 'NGN', people: [person('Tunde', 'STASH-NG2A', 500_000)] })],
    });
    store.put(s);
    const r = await app.inject({ method: 'GET', url: `/s/${s.splits![0].token}/STASH-NG2A` });
    expect(r.body).not.toContain('monzo.me');
    expect(r.body).not.toContain('Open Monzo');
    expect(r.body).toContain("Ask Ada how they'd like to be paid");
  });

  it('details not yet confirmed (no yes) and a link off the allow-list are never shown', async () => {
    const { app, store } = await boot();
    const unconfirmed = owner({ userId: 'u_a', payee: { ...GB_PAYEE, confirmedAt: undefined } });
    const offList = owner({ userId: 'u_b', phone: '+447700900999', payee: { kind: 'link', url: 'https://evil.example/pay', savedAt: NOW, confirmedAt: NOW } });
    store.put(unconfirmed);
    store.put(offList);
    const a = await app.inject({ method: 'GET', url: `/s/${unconfirmed.splits![0].token}/${JAY_KEY}` });
    expect(a.body).not.toContain('12345678');
    expect(a.body).toContain("Ask Sam how they'd like to be paid.");
    const b = await app.inject({ method: 'GET', url: `/s/${offList.splits![0].token}/${JAY_KEY}` });
    expect(b.body).not.toContain('evil.example');
    expect(b.body.match(/class="btn"/g)).toHaveLength(1); // still "I've paid"
  });

  it('escapes every typed string: an HTML or script injection in a name, the label or the account name is shown as text', async () => {
    const { app, store } = await boot();
    const evil = '<script>alert(1)</script><img src=x onerror=alert(2)>"\'';
    const s = owner({
      name: `${evil} Smith`,
      payee: { ...GB_PAYEE, accountName: evil },
      splits: [split({ label: evil, people: [person(evil, 'STASH-AB2C', 2000)] })],
    });
    store.put(s);
    const token = s.splits![0].token;
    for (const url of [`/s/${token}`, `/s/${token}/STASH-AB2C`]) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.statusCode).toBe(200);
      expect(r.body).not.toContain('<script>alert');
      expect(r.body).not.toContain('<img');
      expect(r.body).not.toContain('"\'"'); // the quotes are escaped too, so no attribute can be broken out of
      expect(r.body).toContain('&quot;&#39;');
      expect(r.body).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      // The only script tag is our own module.
      expect(r.body.match(/<script/g)).toHaveLength(1);
      expect(r.body).toContain('<script type="module" src="/assets/split.js"></script>');
    }
  });

  it('noindex, no-store, no referrer, and a CSP that allows only our own script and styles', async () => {
    const { app, store } = await boot();
    const s = owner();
    store.put(s);
    // D2: a dead token gets the shared dead-link page (tested in hardenD2.spec.ts), so only the live page is checked here.
    for (const url of [`/s/${s.splits![0].token}`]) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.headers['x-robots-tag']).toBe('noindex, nofollow');
      expect(r.headers['cache-control']).toBe('no-store');
      // Hardening round 3 (rig T2 SECPAGE-4) changed these lines: the token never leaves in a Referer, not even to our own origin.
      expect(r.headers['referrer-policy']).toBe('no-referrer');
      expect(r.body).toContain('<meta name="referrer" content="no-referrer">');
      expect(r.body).not.toContain('content="same-origin"');
      expect(String(r.headers['content-security-policy'])).toContain("script-src 'self'");
      expect(String(r.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
      expect(r.body).toContain('<meta name="robots" content="noindex,nofollow">');
      expect(r.body).not.toMatch(/https?:\/\/[^"]*\.(js|css)/); // no third-party script or style
    }
  });
});

describe('the request page: a link that does not work says nothing about anyone', () => {
  it('wrong, malformed, expired, cancelled, finished, and an unknown ref all get the same page and the same status', async () => {
    const { app, store, clock } = await boot();
    const live = split({ id: 'sp_live' });
    const old = split({ id: 'sp_old', tokenAt: '2026-09-01T00:00:00.000Z' }); // over 60 days before NOW
    const cancelled = split({ id: 'sp_c', cancelledAt: NOW });
    const finished = split({ id: 'sp_f', people: [person('Jay', 'STASH-AB2C', 2000, { status: 'paid' }), person('Priya', 'STASH-DE3F', 2000, { status: 'cancelled' })] });
    const noTime = split({ id: 'sp_t', tokenAt: '' });
    const s = owner({ splits: [live, old, cancelled, finished, noTime], payee: GB_PAYEE });
    store.put(s);
    const bodies = new Set<string>();
    const statuses = new Set<number>();
    const urls = [
      '/s/AAAAAAAAAAAAAAAAAAAAAA', '/s/short', `/s/${'x'.repeat(90)}`, `/s/${live.token}x`, `/s/${live.token.slice(0, -1)}`,
      `/s/${old.token}`, `/s/${cancelled.token}`, `/s/${finished.token}`, `/s/${noTime.token}`,
      `/s/${old.token}/STASH-AB2C`, `/s/${cancelled.token}/STASH-AB2C`, `/s/${live.token}/STASH-NOPE`, `/s/${live.token}/stash-ab2c`,
    ];
    for (const url of urls) {
      const r = await app.inject({ method: 'GET', url });
      statuses.add(r.statusCode);
      bodies.add(r.body);
      for (const absent of ['Jay', 'Priya', 'Sam', 'Dinner', 'dinner', '£', 'STASH-', '12345678']) expect(r.body, `${url} ${absent}`).not.toContain(absent);
    }
    expect([...statuses]).toEqual([404]);
    expect(bodies.size).toBe(1);
    // The live one works, and stops working the moment it passes SPLIT_LINK_DAYS.
    expect((await app.inject({ method: 'GET', url: `/s/${live.token}` })).statusCode).toBe(200);
    clock.set(new Date(Date.parse(NOW) + SPLIT_LINK_DAYS * 86_400_000 + 1000).toISOString());
    const after = await app.inject({ method: 'GET', url: `/s/${live.token}` });
    expect(after.statusCode).toBe(404);
    expect(bodies.has(after.body)).toBe(true);
    // A token longer than the router takes (100 characters) is refused by fastify itself (414), still nothing about anyone.
    const long = await app.inject({ method: 'GET', url: `/s/${'x'.repeat(300)}` });
    expect(long.statusCode).toBe(414);
    expect(long.body).not.toContain('Jay');
  });

  it('a cancelled person is not listed and their page is the generic one', async () => {
    const { app, store } = await boot();
    const s = owner({ splits: [split({ people: [person('Jay', 'STASH-AB2C', 2000), person('Priya', 'STASH-DE3F', 2000, { status: 'cancelled' })] })] });
    store.put(s);
    const token = s.splits![0].token;
    const list = await app.inject({ method: 'GET', url: `/s/${token}` });
    expect(list.body).toContain('Jay');
    expect(list.body).not.toContain('Priya');
    expect((await app.inject({ method: 'GET', url: `/s/${token}/STASH-DE3F` })).statusCode).toBe(404);
  });

  it('a POST on a dead link changes nothing and gets the same generic page', async () => {
    const { app, store } = await boot();
    const sp = split({ cancelledAt: NOW });
    const s = owner({ splits: [sp] });
    store.put(s);
    const r = await tap(app, sp.token, JAY_KEY);
    expect(r.statusCode).toBe(404);
    expect(store.require('u_sam').splits![0].people[0].status).toBe('open');
  });
});

describe('"I\'ve paid" from a no-referrer page (hardening round 3, rig T2 SECPAGE-4)', () => {
  it('Origin: null with Sec-Fetch-Site: same-origin (the real form on a no-referrer page) is taken', async () => {
    const { app, store } = await boot(ON);
    const s = owner({ payee: GB_PAYEE });
    store.put(s);
    const r = await tap(app, s.splits![0].token, JAY_KEY, { headers: { origin: 'null', 'sec-fetch-site': 'same-origin' } });
    expect(r.statusCode).toBe(303);
    expect(store.require('u_sam').splits![0].people[0].status).toBe('claimed');
  });
  it.each([[{ origin: 'null' }], [{ origin: 'null', 'sec-fetch-site': 'cross-site' }], [{ origin: 'https://evil.example', 'sec-fetch-site': 'same-origin' }]])('%o is refused', async (headers) => {
    const { app, store } = await boot(ON);
    const s = owner({ payee: GB_PAYEE });
    store.put(s);
    const r = await tap(app, s.splits![0].token, JAY_KEY, { headers });
    expect(r.statusCode).toBe(403);
    expect(store.require('u_sam').splits![0].people[0].status).toBe('open');
  });
});

describe('"I\'ve paid"', () => {
  it('marks that one person claimed, once: a second tap changes nothing, and the hook fires once', async () => {
    const seen: string[] = [];
    const { app, store, clock } = await boot(ON, { onSplitClaimed: (_s, sp, p) => seen.push(`${sp.id}:${p.ref}`) });
    const s = owner({ payee: GB_PAYEE });
    store.put(s);
    const token = s.splits![0].token;
    const first = await tap(app, token, JAY_KEY, { headers: { origin: BASE, 'sec-fetch-site': 'same-origin' } });
    expect(first.statusCode).toBe(303);
    expect(first.headers.location).toBe(`/s/${token}/${JAY_KEY}`);
    const after1 = structuredClone(store.require('u_sam').splits);
    expect(after1![0].people[0]).toMatchObject({ status: 'claimed', claimedAt: NOW });
    expect(after1![0].people[1].status).toBe('open'); // Priya untouched

    clock.advanceMinutes(5);
    const second = await tap(app, token, JAY_KEY);
    expect(second.statusCode).toBe(303);
    expect(store.require('u_sam').splits).toEqual(after1); // byte-for-byte the same (claimedAt not moved)
    expect(seen).toEqual(['sp_1:STASH-AB2C']);

    const page = await app.inject({ method: 'GET', url: `/s/${token}/${JAY_KEY}` });
    expect(page.body).toContain('Thanks, Jay');
    expect(page.body).toContain('Sam will check it has arrived.');
    expect(page.body).toContain('<details class="again">'); // the details stay one tap away
    expect(page.body).not.toContain('class="btn"');
    const list = await app.inject({ method: 'GET', url: `/s/${token}` });
    expect(list.body).toContain('Marked as paid');
  });

  it('a paid or part-paid person: paid has no button; part-paid shows what is left', async () => {
    const { app, store } = await boot();
    const s = owner({ splits: [split({ people: [person('Jay', 'STASH-AB2C', 2000, { status: 'paid' }), person('Priya', 'STASH-DE3F', 2000, { paidMinor: 1000 })] })] });
    store.put(s);
    const token = s.splits![0].token;
    const jay = await app.inject({ method: 'GET', url: `/s/${token}/STASH-AB2C` });
    expect(jay.body).not.toContain('class="btn"');
    expect((await tap(app, token, JAY_KEY)).statusCode).toBe(303);
    expect(store.require('u_sam').splits![0].people[0].status).toBe('paid'); // never turned back into 'claimed'
    const priya = await app.inject({ method: 'GET', url: `/s/${token}/${PRIYA_KEY}` });
    expect(priya.body).toContain('Priya, you owe</span> <span class="owe-amount">£10</span>');
    expect(priya.body).toContain('already paid £10 of £20');
    const list = await app.inject({ method: 'GET', url: `/s/${token}` });
    expect(list.body).toMatch(/Jay<\/span><span class="row-state"><svg[^>]*>.*?<\/svg>Paid<\/span><\/div>/); // a paid row is not a link
  });

  it('refuses a tap from another site, or without this token in the body, and changes nothing', async () => {
    const { app, store } = await boot();
    const s = owner();
    const other = owner({ userId: 'u_other', phone: '+447700900456' });
    store.put(s);
    store.put(other);
    const token = s.splits![0].token;
    const cases: { t?: string; headers?: Record<string, string> }[] = [
      { headers: { origin: 'https://evil.example' } },
      { headers: { origin: 'null' } },
      { headers: { 'sec-fetch-site': 'cross-site' } },
      { t: '' },
      { t: other.splits![0].token },
    ];
    for (const c of cases) {
      const r = await tap(app, token, JAY_KEY, c);
      expect(r.statusCode, JSON.stringify(c)).toBe(403);
    }
    const json = await app.inject({ method: 'POST', url: `/s/${token}/${JAY_KEY}/paid`, headers: { 'content-type': 'application/json' }, payload: '{}' });
    expect(json.statusCode).toBe(403);
    expect(store.require('u_sam').splits![0].people.every((p) => p.status === 'open')).toBe(true);
    // A GET never changes anything.
    await app.inject({ method: 'GET', url: `/s/${token}/${JAY_KEY}/paid` });
    expect(store.require('u_sam').splits![0].people[0].status).toBe('open');
  });

  it('one person\'s token never reaches another person\'s split', async () => {
    const { app, store } = await boot();
    const a = owner();
    const b = owner({ userId: 'u_b', phone: '+447700900456', name: 'Bea' });
    store.put(a);
    store.put(b);
    const r = await tap(app, a.splits![0].token, JAY_KEY);
    expect(r.statusCode).toBe(303);
    expect(store.require('u_sam').splits![0].people[0].status).toBe('claimed');
    expect(store.require('u_b').splits![0].people[0].status).toBe('open');
  });
});

describe('rate limit and the flag', () => {
  it('turns an address away after SPLIT_PAGE_PER_IP hits a minute, before any lookup, then lets it back', async () => {
    const w = wall();
    const { app, store } = await boot(ON, { now: w.now });
    const s = owner();
    store.put(s);
    const url = `/s/${s.splits![0].token}`;
    for (let i = 0; i < SPLIT_PAGE_PER_IP.limit; i++) expect((await app.inject({ method: 'GET', url })).statusCode).toBe(200);
    const busy = await app.inject({ method: 'GET', url });
    expect(busy.statusCode).toBe(429);
    expect(busy.body).not.toContain('Jay');
    expect((await tap(app, s.splits![0].token, JAY_KEY)).statusCode).toBe(429);
    expect(store.require('u_sam').splits![0].people[0].status).toBe('open');
    // Another address is not affected.
    expect((await app.inject({ method: 'GET', url, remoteAddress: '10.0.0.9' })).statusCode).toBe(200);
    w.advance(SPLIT_PAGE_PER_IP.windowMs + 1);
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(200);
  });

  for (const value of [undefined, '0', 'true', ' 1', '']) {
    it(`SPLIT_ENABLED=${JSON.stringify(value)}: no route at all, the usual 404 for an unknown path`, async () => {
      const env: Env = value === undefined ? {} : { SPLIT_ENABLED: value };
      const { app, store } = await boot(env);
      const s = owner({ payee: GB_PAYEE });
      store.put(s);
      const token = s.splits![0].token;
      const unknown = await app.inject({ method: 'GET', url: '/no-such-page' });
      for (const r of [
        await app.inject({ method: 'GET', url: `/s/${token}` }),
        await app.inject({ method: 'GET', url: `/s/${token}/STASH-AB2C` }),
        await tap(app, token, JAY_KEY),
      ]) {
        expect(r.statusCode).toBe(404);
        expect(r.body).toBe(unknown.body);
        expect(r.body).not.toContain('Jay');
      }
      expect(store.require('u_sam').splits![0].people[0].status).toBe('open');
    });
  }
});

describe('the page\'s own assets', () => {
  const webDir = mkdtempSync(join(tmpdir(), 'stash-split-'));
  writeFileSync(join(webDir, 'split.js'), '// split.js');
  writeFileSync(join(webDir, 'split.css'), '/* split.css */');
  writeFileSync(join(webDir, 'waitlist.js'), '// waitlist.js');
  writeFileSync(join(webDir, 'waitlist.html'), '<h1>waitlist</h1>');
  afterAll(() => rmSync(webDir, { recursive: true, force: true }));

  const handlers = {
    onboard: async () => ({ userId: 'u9' }), inbound: async () => {}, view: () => ({} as UserView), scenario: async () => {},
    setClock: async () => {}, advanceClock: async () => {}, reset: async () => {}, setWhatsApp: () => {}, setIMessage: () => {},
  } as AppHandlers;

  async function server(env: Env) {
    const store = createStore();
    const clock = createClock(NOW);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE };
    const app = await buildServer({
      store, clock, handlers, env, webDir, waitlist: createWaitlist(),
      register: (a) => registerLinkRoutes(a, { deps, providers: createProviders(env, globalThis.fetch as typeof fetch, () => clock.now()), env, baseUrl: BASE }),
    });
    return { app, store };
  }

  it('without SPLIT_ENABLED, split.js and split.css answer like a file that is not there (every spelling); other assets are untouched', async () => {
    const { app } = await server({});
    const missing = await app.inject({ method: 'GET', url: '/assets/nothing-here.js' });
    for (const url of ['/assets/split.js', '/assets/split.css', '/assets/SPLIT.JS', '/assets/%73plit.js', '/assets/./split.js', '/assets//split.css']) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.statusCode, url).toBe(404);
      expect(r.body, url).toBe(missing.body);
    }
    expect((await app.inject({ method: 'GET', url: '/assets/waitlist.js' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/waitlist' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/s/AAAAAAAAAAAAAAAAAAAAAA' })).statusCode).toBe(404);
  });

  it('with SPLIT_ENABLED=1 they are served, and the page works through the full server (form body parsed)', async () => {
    const { app, store } = await server(ON);
    expect((await app.inject({ method: 'GET', url: '/assets/split.js' })).body).toBe('// split.js');
    expect((await app.inject({ method: 'GET', url: '/assets/split.css' })).statusCode).toBe(200);
    const s = owner();
    store.put(s);
    const token = s.splits![0].token;
    expect((await app.inject({ method: 'GET', url: `/s/${token}` })).statusCode).toBe(200);
    expect((await tap(app, token, JAY_KEY, { headers: { origin: BASE } })).statusCode).toBe(303);
    expect(store.require('u_sam').splits![0].people[0].status).toBe('claimed');
  });
});

// Hardening R6 (SRV-7): anyone holding the shared link could mark another person's share as paid. Each person now has their own 128-bit
// key; only a tap on it is taken. The shared list stays readable by the group and never shows a key.
describe('R6 SRV-7: only a person\'s own key marks them paid', () => {
  const same = { origin: BASE, 'sec-fetch-site': 'same-origin' };

  it('another person\'s reference (shown on the shared list) cannot mark them paid: the generic page, nothing changes, nobody is told', async () => {
    const seen: string[] = [];
    const { app, store } = await boot(ON, { onSplitClaimed: (_s, sp, p) => seen.push(`${sp.id}:${p.ref}`) });
    const s = owner();
    store.put(s);
    const token = s.splits![0].token;
    const list = await app.inject({ method: 'GET', url: `/s/${token}` });
    expect(list.body).toContain(`/s/${token}/STASH-AB2C`); // the group can still read Jay's row
    const r = await tap(app, token, 'STASH-AB2C', { headers: same });
    expect(r.statusCode).toBe(404);
    expect((await tap(app, token, 'STASH-AB2C')).statusCode).toBe(404);
    // Priya's own key marks Priya, never Jay.
    expect((await tap(app, token, PRIYA_KEY, { headers: same })).headers.location).toBe(`/s/${token}/${PRIYA_KEY}`);
    const people = store.get('u_sam')!.splits![0].people;
    expect(people.find((p) => p.name === 'Jay')?.status).toBe('open');
    expect(people.find((p) => p.name === 'Priya')?.status).toBe('claimed');
    expect(seen).toEqual(['sp_1:STASH-DE3F']);
  });

  it('the shared list and a page opened from it never show anyone\'s key; that page has no "I\'ve paid", just who to tell', async () => {
    const { app, store } = await boot();
    const s = owner({ payee: GB_PAYEE });
    store.put(s);
    const token = s.splits![0].token;
    const list = await app.inject({ method: 'GET', url: `/s/${token}` });
    const shared = await app.inject({ method: 'GET', url: `/s/${token}/STASH-AB2C` });
    for (const r of [list, shared]) for (const k of [JAY_KEY, PRIYA_KEY]) expect(r.body).not.toContain(k);
    expect(shared.statusCode).toBe(200);
    expect(shared.body).toContain('12345678'); // still says how to pay
    expect(shared.body).not.toContain('<form');
    expect(shared.body).toContain('Paid? Let Sam know, and they&#39;ll tick you off.');
    const own = await app.inject({ method: 'GET', url: `/s/${token}/${JAY_KEY}` });
    expect(own.body).toContain(`action="/s/${token}/${JAY_KEY}/paid"`);
    expect(own.body).not.toContain(PRIYA_KEY);
  });

  it('a split made before keys: still readable by reference, but a tap on it gets the generic page', async () => {
    const { app, store } = await boot();
    const old = split({ people: [person('Jay', 'STASH-AB2C', 2000, { key: undefined }), person('Priya', 'STASH-DE3F', 2000, { key: undefined })] });
    const s = owner({ splits: [old] });
    store.put(s);
    expect((await app.inject({ method: 'GET', url: `/s/${old.token}` })).statusCode).toBe(200);
    const page = await app.inject({ method: 'GET', url: `/s/${old.token}/STASH-AB2C` });
    expect(page.statusCode).toBe(200);
    expect(page.body).not.toContain('<form');
    const r = await tap(app, old.token, 'STASH-AB2C', { headers: same });
    expect(r.statusCode).toBe(404);
    expect(store.get('u_sam')!.splits![0].people[0].status).toBe('open');
  });

  it('a key from one split never works on another split', async () => {
    const { app, store } = await boot();
    const a = split();
    const b = split({ id: 'sp_2', people: [person('Zed', 'STASH-ZZ9Z', 1000)] });
    store.put(owner({ splits: [a, b] }));
    expect((await tap(app, b.token, JAY_KEY, { headers: same })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/s/${b.token}/${JAY_KEY}` })).statusCode).toBe(404);
  });
});
