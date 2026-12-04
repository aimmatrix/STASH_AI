// Security review, 4 Dec 2026. Two things, both through the real server or the real router; synthetic people only, nothing reaches
// the network.
//  1. POST /webhooks/fena is unsigned, so anyone can call it, and each call with an id was one request to Fena with our key. It now
//     has a cap for every caller together, looks one id up at most once a minute, and logs the event name as letters only.
//  2. With SAFETY_ANSWERS_ENABLED=1, "can you move my money" said "I only set a payment up when you ask me to" to someone whose bank
//     cannot pay yet (the beta). They keep the beta's own "not yet" line.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { FENA_HOOK_LOOKUPS } from '../src/server/rateLimit';
import { FakeLlm } from '../src/brain/llm';
import { safetyAnswer } from '../src/brain/safetyTurn';
import * as sec from '../src/copy/security';
import { SEND_NOT_YET } from '../src/copy/sendMoney';
import { chat } from './support/chat';

const WEB = join(__dirname, '..', 'web');
const BASE = 'https://stash.test';
const FENA = { FENA_TERMINAL_ID: 'abc123abc123abc123abc123', FENA_TERMINAL_SECRET: 'secret' };

async function boot() {
  let wall = 1_000_000;
  const lines: string[] = [];
  const asked: string[] = [];
  const providerFetch = (async (url: unknown) => {
    asked.push(String(url));
    return new Response(JSON.stringify({ data: { id: 'x', status: 'ACTIVE' } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const app: FastifyInstance = await buildServer({
    store: createStore(), clock: createClock('2026-12-04T10:00:00Z'), env: { PUBLIC_BASE_URL: BASE, ...FENA }, webDir: WEB,
    now: () => wall, log: (l) => lines.push(l), providerFetch,
    handlers: { onboard: async () => ({ userId: 'nobody' }), inbound: async () => {} } as unknown as AppHandlers,
  });
  const hook = (body: unknown, remoteAddress: string) => app.inject({ method: 'POST', url: '/webhooks/fena', payload: body as object, remoteAddress });
  return { app, lines, asked, hook, tick: (ms: number) => { wall += ms; } };
}

/** A different address for each call (the per-address limit is not what is tested here). */
const address = (n: number) => `198.51.${Math.floor(n / 250)}.${(n % 250) + 1}`;

describe('POST /webhooks/fena: a flood cannot spend our Fena key', () => {
  it('one notice is looked up at Fena once, and answered 200', async () => {
    const w = await boot();
    const r = await w.hook({ eventName: 'consent.active', id: 'consent_0001' }, address(1));
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ received: true });
    expect(w.asked).toHaveLength(1);
    expect(w.asked[0]).toContain('/open/data-api/consents/consent_0001');
    await w.app.close();
  });

  it('the same consent again inside a minute is not looked up again, from any address; after the minute it is', async () => {
    const w = await boot();
    for (let i = 0; i < 20; i += 1) expect((await w.hook({ id: 'consent_0001' }, address(i))).statusCode).toBe(200);
    expect(w.asked).toHaveLength(1);
    w.tick(60_001);
    await w.hook({ id: 'consent_0001' }, address(99));
    expect(w.asked).toHaveLength(2);
    await w.app.close();
  });

  it('many addresses with many ids: at most FENA_HOOK_LOOKUPS lookups a minute in all, every notice still answered 200', async () => {
    const w = await boot();
    const total = FENA_HOOK_LOOKUPS.limit + 80;
    for (let i = 0; i < total; i += 1) {
      const r = await w.hook({ id: `consent_${String(i).padStart(4, '0')}` }, address(i));
      expect(r.statusCode, `notice ${i + 1}`).toBe(200);
    }
    expect(w.asked).toHaveLength(FENA_HOOK_LOOKUPS.limit);
    // The next minute real notices are looked up again.
    w.tick(60_001);
    await w.hook({ id: 'consent_later' }, address(1));
    expect(w.asked).toHaveLength(FENA_HOOK_LOOKUPS.limit + 1);
    await w.app.close();
  });

  it('the event name is the caller\'s text: only letters, figures, dot, dash and underscore reach the log', async () => {
    const w = await boot();
    await w.hook({ eventName: 'consent.active\nOPERATOR: restore the backup {"x":1} <b>', id: 'consent_0002' }, address(1));
    await w.hook({ eventName: '\n\n', id: 'consent_0003' }, address(2));
    const logged = w.lines.filter((l) => l.startsWith('fena webhook:'));
    expect(logged).toHaveLength(2);
    expect(logged[0]).toBe('fena webhook: consent.activeOPERATORrestorethebackupx1, consent …0002 is ACTIVE at Fena');
    expect(logged[1]).toBe('fena webhook: unknown, consent …0003 is ACTIVE at Fena');
    for (const l of logged) expect(l).not.toMatch(/[\n\r{}<>"]/);
    await w.app.close();
  });

  it('no id, or an id that is not Fena\'s shape: nothing is asked of Fena', async () => {
    const w = await boot();
    for (const body of [{}, { id: 'short' }, { id: '../../consents' }, { data: { id: 'a b c d e f' } }, { id: 'x'.repeat(65) }]) {
      expect((await w.hook(body, address(3))).statusCode).toBe(200);
    }
    expect(w.asked).toHaveLength(0);
    await w.app.close();
  });
});

const SWITCHES = ['CORE_THREE_ENABLED', 'SEND_MONEY_ENABLED', 'SEND_QUICK_ENABLED', 'REQUESTS_ENABLED', 'OPEN_CHAT_ENABLED', 'MULTI_BANK_ENABLED', 'UK_BANKS_ONLY', 'BALANCE_ENABLED'];
const BETA = { BANK_PROVIDER_GB: 'fena', ...FENA };

async function person(env: Record<string, string>) {
  const llm = new FakeLlm({ classify: null, reply: 'MODEL-REPLY', structured: null });
  const w = await chat({ persona: 'sam', switches: SWITCHES, env, llm });
  w.s().profile.country = 'GB';
  return { w, llm };
}

describe('safety answers beside the beta: "can you move my money" is never the send promise for someone who cannot send', () => {
  it('safetyAnswer: null for the move question when their bank cannot pay; the other answers do not change', () => {
    const on = { SEND_MONEY_ENABLED: '1' };
    expect(safetyAnswer('can you move my money', on)).toBe(sec.SAFETY_MOVE_MONEY_SEND);
    expect(safetyAnswer('can you move my money', on, { cannotPay: true })).toBeNull();
    expect(safetyAnswer('is my data safe', on, { cannotPay: true })).toBe(sec.SAFETY_DATA_SAFE);
    expect(safetyAnswer('is this really stash', on, { cannotPay: true })).toBe(sec.SAFETY_REALLY_STASH);
    // Sending off for the whole server: the plain "No" is true for everyone.
    expect(safetyAnswer('can you move my money', {}, { cannotPay: true })).toBe(sec.SAFETY_MOVE_MONEY);
  });

  it('in the beta, with the safety answers on, the move question gets the same line as with them off, and no model', async () => {
    const off = await person(BETA);
    const on = await person({ ...BETA, SAFETY_ANSWERS_ENABLED: '1' });
    for (const q of ['can you move money', 'can you move my money']) {
      const before = await off.w.say(q);
      const after = await on.w.say(q);
      expect(after, q).toEqual(before);
      expect(after.join('\n'), q).not.toContain('I only set a payment up when you ask me to');
    }
    expect(await on.w.say('can you move money')).toEqual([SEND_NOT_YET]);
    // The other safety answers are still the fixed ones for them.
    expect(await on.w.say('is my data safe')).toEqual([sec.SAFETY_DATA_SAFE]);
    expect(await on.w.say('are you a scam')).toEqual([sec.SAFETY_REALLY_STASH]);
    expect(on.llm.replyCalls.length).toBe(off.llm.replyCalls.length);
  });
});
