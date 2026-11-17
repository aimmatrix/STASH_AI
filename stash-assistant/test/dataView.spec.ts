// Security run S6.1: "what data do you have" and "export my data" (DATA_VIEW_ENABLED=1), and the S6.4 notices for an export, a bank
// added and a bank removed (PASSKEY_ENABLED=1). Through the real router and the real verify routes, with a fake bank linked through the
// real link path (test/support/fakeBank.ts) and the software authenticator making real ES256 answers. Nothing reaches the network.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { dataSummaryOf, dataTurn } from '../src/brain/dataTurn';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { renderVerifyPage } from '../src/server/verifyRoutes';
import { londonAt } from '../src/clock';
import { clearVerifiedHooks } from '../src/lock/verifyLink';
import { enrol, startEnrol } from '../src/lock/passkey';
import { EXPORTS_PER_DAY, EXPORT_REMOVED, buildExport, secretsOf } from '../src/lock/export';
import { RISKY_ACTIONS } from '../src/lock/risky';
import { banksTurn } from '../src/brain/banksTurn';
import { landBank } from '../src/bank/sync';
import { checkMessage } from '../src/copy/format';
import * as sec from '../src/copy/security';
import { addBankUser, bankWorld } from './support/fakeBank';
import { findCanaries } from './helpers/sweep';
import { softAuthenticator, type SoftAuthenticator } from './helpers/softAuthenticator';
import type { OutboundMessage, UserState } from '../src/types';

const BASE = 'https://stash.test';
const START = londonAt('2026-11-16', '09:00').toISOString();
const HOUR = 60 * 60 * 1000;
type Env = Record<string, string>;
const ON: Env = { PASSKEY_ENABLED: '1', DATA_VIEW_ENABLED: '1' };

afterEach(() => { vi.unstubAllEnvs(); clearVerifiedHooks(); });

const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
const tokenIn = (text: string): string => /\/verify\/([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';
/** A currency amount anywhere: £12, £1,234.50, ₦5,000, $3, €4, 12.50 (a figure with pence). */
const AMOUNT = /[£₦$€]\s?\d|\b\d+\.\d{2}\b/;

/** B's canaries: things only B said or has. */
const B_CANARIES = ['Ottoline', 'Kilimanjaro', 'Ouagadougou', 'Zebedee', '73190428', 'Quillfeather'];

async function world(env: Env = ON) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const w = await bankWorld({ clock: 'virtual', start: START });
  const app: FastifyInstance = fastify();
  await app.register(formbody);
  const routeEnv = { ...w.env, ...env, PUBLIC_BASE_URL: BASE } as Record<string, string>;
  registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: routeEnv, baseUrl: BASE });
  const s = () => w.store.require(w.userId);
  const auth = softAuthenticator();
  const p = s();
  const opts = { baseUrl: BASE, env: { PASSKEY_ENABLED: '1' } };
  const started = startEnrol(p, opts, 'test-enrol', w.clock.now());
  if (!started.ok) throw new Error(started.why);
  const added = enrol(p, opts, auth.create({ challenge: started.options.challenge, rpId: started.options.rp.id, origin: BASE, userHandle: started.options.user.id }), 'test-enrol', w.clock.now());
  if (!added.ok) throw new Error(added.why);
  // Final-review rework (lock/strength.ts): the person's Face ID was added a day ago, so it can pass a strong check (export, reveal, off).
  for (const c of p.passkey!.creds) c.addedAt = new Date(w.clock.now().getTime() - 24 * 60 * 60 * 1000).toISOString() as never;
  w.store.put(p);
  const say = (text: string, userId = w.userId) => handleInbound(w.deps, { userId, text, channel: 'whatsapp' });
  const post = (token: string, step: 'options' | 'result', body: unknown = {}) =>
    app.inject({ method: 'POST', url: `/verify/${token}/${step}`, headers: { 'content-type': 'application/json', origin: BASE }, payload: JSON.stringify(body) });
  const check = async (token: string, a: SoftAuthenticator = auth) => {
    const opt = await post(token, 'options');
    if (opt.statusCode !== 200) return { status: opt.statusCode, headers: opt.headers, body: {} as Record<string, unknown> };
    const o2 = opt.json() as { mode: string; publicKey: { challenge: string; rp?: { id: string }; rpId?: string; user?: { id: string } } };
    const pk = o2.publicKey;
    const answer = o2.mode === 'create'
      ? a.create({ challenge: pk.challenge, rpId: pk.rp!.id, origin: BASE, userHandle: pk.user!.id })
      : a.get({ challenge: pk.challenge, rpId: pk.rpId!, origin: BASE });
    const res = await post(token, 'result', answer);
    return { status: res.statusCode, headers: res.headers, body: res.json() as Record<string, unknown> };
  };
  return { ...w, app, s, say, check, auth };
}

/** Plants every kind of secret the record can hold on A, so the export can be shown to leave each one out. */
function plantSecrets(st: UserState): Record<string, string> {
  const secrets = {
    payToken: 'paytoken-SECRET-0001-abcdef', relink: 'relink-SECRET-0002-abcdef', addBank: 'addbank-SECRET-0003-abcdef',
    split: 'splittoken-SECRET-0004-abc', ref: 'STASH-ZQX9', reveal: 'Your balance is £9,876.54 in Monzo (SEALED-REVEAL)',
    held: 'Your pay of £2,345.67 from ACME landed (HELD-PRIVATE)', base: 'payeebasehash-SECRET-0005-abcdef', userHandle: st.passkey!.userHandle,
    credential: st.bank!.credential!, accountId: st.bank!.accounts[0]!.id,
  };
  st.profile.payToken = secrets.payToken;
  st.bank!.relinkToken = secrets.relink;
  st.addBank = { token: secrets.addBank, at: START };
  st.splits = [{
    id: 'split-id-0001', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 3000, token: secrets.split, tokenAt: START,
    createdDay: '2026-11-16', createdAt: START, people: [{ name: 'Jay', owedMinor: 3000, status: 'open', ref: secrets.ref } as never],
  }];
  st.verifyLinks = [...(st.verifyLinks ?? []), { token: 'reveal-token-SECRET-0006-abc', action: 'reveal', at: START, payload: { text: secrets.reveal } }];
  st.lock = { ...(st.lock ?? {}), privateHeld: [{ at: START, kind: 'income_landed', locked: secrets.held }] };
  st.payeeChange = { id: 'chg-0001', at: START, base: secrets.base };
  st.payee = { kind: 'gb_bank', accountName: 'Sam Smith', sortCode: '401162', accountNumber: '51627384', source: 'typed', savedAt: START, confirmedAt: START };
  // A message Stash sent that carries a token (the split page link): the export must not hand the token over.
  st.outbox.push({ id: 'm-split', userId: st.profile.userId, kind: 'reply', text: `Here's the link for Jay: ${BASE}/s/${secrets.split}`, at: START });
  return secrets;
}

function plantB(st: UserState): void {
  st.goals.push({ id: 'g-b', name: 'Kilimanjaro', target: 773119, saved: 0, weeklyContribution: 1000, status: 'active', createdAt: START });
  st.memories = [{ id: 'm-b', kind: 'event', key: 'event:x', label: 'Ouagadougou marathon', at: START, status: 'active' } as never];
  st.payee = { kind: 'gb_bank', accountName: 'Ottoline Vasquez', sortCode: '209731', accountNumber: '73190428', source: 'typed', savedAt: START, confirmedAt: START };
  st.inbox.push({ id: 'in-b', userId: st.profile.userId, text: 'split £60 at Quillfeather with Zebedee', at: START, channel: 'whatsapp' });
}

describe('S6.1 "what data do you have": the summary', () => {
  it('names the kinds of data and since when, counts and dates only: no amount, no bank name, no shop', async () => {
    const w = await world();
    const st = w.s();
    st.goals.push({ id: 'g1', name: 'Holiday', target: 40000, saved: 5000, weeklyContribution: 1000, status: 'active', createdAt: START });
    w.store.put(st);
    const out = await w.say('what data do you have');
    expect(out).toHaveLength(1);
    const text = out[0]!.text;
    expect(text).toMatch(/^Here's what I keep: your name and number, \d+ messages since \d{1,2} \w{3}, \d+ bank payments from \d{1,2} \w{3}( \d{4})?, your goal/);
    expect(text).toContain('a bank linked');
    expect(text).toContain('To delete it all, text DELETE MY DATA.');
    expect(text).toContain('To disconnect your bank, remove Stash in your banking app.');
    expect(text).toContain('For a copy, text EXPORT MY DATA.');
    expect(text).not.toMatch(AMOUNT);
    // No figure, bank, shop or account of theirs.
    const s2 = w.s();
    const institution = s2.onboarding?.institution ?? '';
    for (const c of [institution, ...s2.txns.slice(0, 20).map((t) => t.description), 'Holiday', s2.profile.phone, s2.profile.email ?? '']) {
      if (c.length >= 4) expect(text, c).not.toContain(c);
    }
    expect(checkMessage(text, 'reply').filter((p) => !p.startsWith('too long'))).toEqual([]);
  });

  it('with MULTI_BANK_ENABLED=1 it says REMOVE BANK; the same summary for each close whole-message form; a sentence is not read', async () => {
    const w = await world({ ...ON, MULTI_BANK_ENABLED: '1' });
    const first = texts(await w.say('what data do you have'))[0]!;
    expect(first).toContain('To disconnect your bank, text REMOVE BANK.');
    for (const t of ['What data do you have on me?', 'what information do you hold about me', 'which data does Stash keep', 'what data have you got on me']) {
      const got = texts(await w.say(t));
      expect(got, t).toHaveLength(1);
      // The same summary as dataSummaryOf gives for the record as it stood when the answer was made (this text in, the answer not yet out).
      const st = w.s();
      const before = { ...st, outbox: st.outbox.slice(0, -1) };
      expect(got[0], t).toBe(dataSummaryOf(before, w.clock.now()));
    }
    const out = await w.say('I wonder what data do you have and why');
    expect(out.every((m) => !m.text.startsWith("Here's what I keep"))).toBe(true);
  });

  it('switch off (unset, 0, true): dataTurn reads nothing and the router answers exactly as without it', async () => {
    for (const v of [undefined, '0', 'true']) {
      const env: Env = { PASSKEY_ENABLED: '1', ...(v !== undefined ? { DATA_VIEW_ENABLED: v } : {}) };
      const w = await world(env);
      let said = 0;
      expect(await dataTurn(w.s(), 'what data do you have', { deps: w.deps, now: w.clock.now(), say: async () => { said += 1; } }, env), String(v)).toBe(false);
      expect(await dataTurn(w.s(), 'export my data', { deps: w.deps, now: w.clock.now(), say: async () => { said += 1; } }, env)).toBe(false);
      expect(said).toBe(0);
      const out = await w.say('export my data');
      expect(out.some((m) => /\/verify\//.test(m.text)), String(v)).toBe(false);
      expect(w.s().verifyLinks?.some((l) => l.action === 'export') ?? false).toBe(false);
    }
  });
});

describe('S6.1 "export my data": a risky action, then one JSON download', () => {
  it('the link, the check, the file (A\'s data, none of B\'s, no credential, token, passkey data, id or hash), the notice', async () => {
    const w = await world();
    const bId = await addBankUser(w, '+447700900987');
    const b = w.store.require(bId);
    plantB(b);
    w.store.put(b);
    const out = await w.say('export my data');
    // Planted after the ask (a held private message would be released by the ask itself): the export reads the record at delivery.
    const a = w.s();
    const secrets = plantSecrets(a);
    w.store.put(a);
    expect(texts(out)).toHaveLength(1);
    expect(out[0]!.text).toMatch(/^To get a copy of your data, confirm it's you: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/);
    expect(w.s().lock?.exportsAt).toBeUndefined(); // nothing handed over before the check
    const n = w.s().outbox.length;

    const r = await w.check(tokenIn(out[0]!.text));
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const dl = r.body.download as { name: string; json: string };
    expect(r.body.ok).toBe(true);
    expect(dl.name).toBe('stash-data-2026-11-16.json');
    const file = JSON.parse(dl.json) as Record<string, unknown>;
    // It is A's record.
    expect((file.profile as Record<string, unknown>).name).toBe('Sam');
    expect((file.payments as unknown[]).length).toBe(w.s().txns.length);
    expect(JSON.stringify(file.paybackDetails)).toContain('51627384'); // their own pay-back details, theirs to have
    // None of B's canaries.
    expect(findCanaries('export', 'A', dl.json, B_CANARIES)).toEqual([]);
    // No credential, token, passkey data, internal id, hash, sealed reveal answer or held private message.
    const forbidden = [
      secrets.payToken, secrets.relink, secrets.addBank, secrets.split, secrets.ref, secrets.reveal, secrets.held, secrets.base,
      secrets.userHandle, secrets.credential, secrets.accountId, w.userId, 'reveal-token-SECRET-0006-abc', 'split-id-0001',
      ...w.s().passkey!.creds.flatMap((c) => [c.id, c.publicKey]), tokenIn(out[0]!.text),
    ];
    // (A value under 6 characters, like the fake bank's account id 'cur', is not searched for: it would match ordinary words. No field
    // that holds one is exported: the key check below.)
    for (const f of forbidden.filter((x) => x.length >= 6)) expect(dl.json, f).not.toContain(f);
    expect(dl.json).not.toMatch(/"(?:credential|token|userHandle|publicKey|challenge|payload|privateHeld|base|userId|id|ref)"\s*:/);
    expect(dl.json).not.toMatch(/\/verify\/|\/s\/[A-Za-z0-9_-]{6}/);
    expect(dl.json).toContain(`Here's the link for Jay: ${EXPORT_REMOVED}`);
    // The S6.4 notice: one line, as a reply.
    const after = w.s().outbox.slice(n);
    expect(after.map((m) => [m.kind, m.text])).toEqual([['reply', sec.NOTICE_EXPORTED]]);
    expect(w.s().lock?.exportsAt).toHaveLength(1);
  });

  it(`EXPORTS_PER_DAY (${EXPORTS_PER_DAY}): asked again past it, no link; a link made earlier is refused at delivery; the next day it works`, async () => {
    const w = await world();
    const links = [];
    for (let i = 0; i < EXPORTS_PER_DAY + 1; i++) links.push(tokenIn(texts(await w.say('export my data'))[0]!));
    for (let i = 0; i < EXPORTS_PER_DAY; i++) expect((await w.check(links[i]!)).body.ok, String(i)).toBe(true);
    const over = await w.check(links[EXPORTS_PER_DAY]!);
    expect(over.body).toEqual({ ok: false, error: 'limit' });
    expect(texts(await w.say('export my data'))).toEqual([sec.EXPORT_LIMIT]);
    w.setNow(new Date(w.clock.now().getTime() + 25 * HOUR).toISOString());
    expect(texts(await w.say('export my data'))[0]).toMatch(/^To get a copy of your data/);
  });

  it('a failed check hands nothing over', async () => {
    const w = await world();
    const tok = tokenIn(texts(await w.say('export my data'))[0]!);
    const r = await w.check(tok, softAuthenticator()); // another phone's passkey: not theirs
    expect(r.body.download).toBeUndefined();
    expect(w.s().lock?.exportsAt).toBeUndefined();
  });

  // Hardening R6: without PASSKEY_ENABLED there is no Face ID to check, so the data comes on a one-time 10-minute page instead
  // (test/exportPage.spec.ts covers the page). Never a verify link, and nothing is handed over in the chat itself.
  it('without PASSKEY_ENABLED: a one-time export page link (no verify link), and nothing of the data in the chat', async () => {
    const w = await world({ DATA_VIEW_ENABLED: '1' });
    const out = texts(await w.say('export my data'));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^Here's your data\. The link works once, for 10 minutes: https:\/\/stash\.test\/export\/[A-Za-z0-9_-]{22}$/);
    expect(w.s().verifyLinks?.some((l) => l.action === 'export') ?? false).toBe(false);
  });

  it('the export is on the risky list; the page carries the hidden download block only with DATA_VIEW_ENABLED=1, and its script offers it', () => {
    expect(RISKY_ACTIONS).toContain('export');
    expect(renderVerifyPage()).not.toContain('msg-export');
    expect(renderVerifyPage(true)).toContain('id="msg-export"');
    expect(renderVerifyPage(true)).toContain('id="export-link"');
    const js = readFileSync(join(__dirname, '..', 'web', 'verify.js'), 'utf8');
    expect(js).toContain('createObjectURL');
    expect(js).toContain("'msg-export'");
  });

  it('secretsOf lists every planted secret (the scrub is a second net under the allow-list)', async () => {
    const w = await world();
    const a = w.s();
    const s = plantSecrets(a);
    const list = secretsOf(a);
    for (const v of [s.payToken, s.relink, s.addBank, s.split, s.reveal, s.held, s.base, s.userHandle, s.credential, a.profile.userId]) expect(list, v).toContain(v);
    // And a token that slipped into any text is removed.
    a.inbox.push({ id: 'x', userId: a.profile.userId, text: `copied ${s.payToken} here`, at: START, channel: 'whatsapp' });
    expect(JSON.stringify(buildExport(a, { now: w.clock.now(), baseUrl: BASE }))).not.toContain(s.payToken);
  });
});

describe('S6.4 notices: a bank removed, a bank added (PASSKEY_ENABLED=1), on the action\'s own reply', () => {
  const MB: Env = { PASSKEY_ENABLED: '1', MULTI_BANK_ENABLED: '1' };

  it('removing a bank: the confirmation gains "Not you? Reply NOT ME." as its last line; off, exactly as before', async () => {
    for (const env of [MB, { MULTI_BANK_ENABLED: '1' }]) {
      const w = await world(env);
      const ask = texts(await w.say('remove bank'))[0]!;
      expect(ask).toMatch(/REMOVE/);
      const done = await w.say('remove');
      expect(done).toHaveLength(1);
      if (env.PASSKEY_ENABLED) expect(done[0]!.text.endsWith(`\n${sec.NOTICE_NOT_YOU}`)).toBe(true);
      else expect(done[0]!.text).not.toContain(sec.NOTICE_NOT_YOU);
      expect(done[0]!.text).toMatch(/is disconnected/);
    }
  });

  it('adding a bank: the "linked too" confirmation gains the line; off, exactly as before; no second message', async () => {
    for (const env of [MB, { MULTI_BANK_ENABLED: '1' }]) {
      const w = await world(env);
      const st = w.s();
      const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
      const n = st.outbox.length;
      await landBank(w.deps, st, { ...linked, institution: 'Second Bank', accounts: linked.accounts.map((x) => ({ ...x, id: `${x.id}-2` })) }, { kind: 'add' });
      const sent = w.s().outbox.slice(n).filter((m) => m.kind === 'bank_linked');
      expect(sent).toHaveLength(1);
      if (env.PASSKEY_ENABLED) expect(sent[0]!.text.endsWith(`\n${sec.NOTICE_NOT_YOU}`)).toBe(true);
      else expect(sent[0]!.text).not.toContain(sec.NOTICE_NOT_YOU);
    }
  });

  it('banksTurn is unchanged with MULTI_BANK_ENABLED unset (null)', async () => {
    const w = await world(ON);
    expect(await banksTurn(w.s(), 'remove bank', { deps: w.deps, now: w.clock.now() })).toBeNull();
  });
});
