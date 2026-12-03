// 3 Dec 2026 (owner): the 90-day Fena renewal is the person's own yes, never automatic. RENEW_ASK_DAYS before the end Stash asks once
// ("Reply YES to keep it going"); a yes renews it at Fena (POST /consents/{id}/renew) and keeps the new end; a failed renew gives the
// re-link link. Other providers keep their 7-day re-approval link exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { world, TODAY } from './support/sendWorld';
import { addDays, localAt, toLocalIsoDay } from '../src/clock';
import { createFena } from '../src/bank/fena';
import { RENEW_ASK_DAYS, renewsInPlace } from '../src/bank/consent';
import { bankRequiredRelinkText, bankRequiredTick, REAPPROVE_WARN_DAYS } from '../src/brain/bankRequired';
import { saysRenew } from '../src/brain/fenaRenew';
import * as lc from '../src/copy/linking';
import type { BankSync, IsoTime, OutboundMessage, UserState } from '../src/types';

const FENA = { FENA_TERMINAL_ID: 'abc123abc123abc123abc123', FENA_TERMINAL_SECRET: 'secret' };
afterEach(() => { vi.unstubAllEnvs(); });

describe('Fena renew (mocked HTTP)', () => {
  const cfg = { terminalId: 'tid', terminalSecret: 'sec', base: 'https://fena.test', phones: [] };
  it('POSTs /consents/{id}/renew with our key and returns the new end', async () => {
    const seen: { url: string; method?: string; headers?: Record<string, string> }[] = [];
    const f = (async (u: string, init?: RequestInit) => {
      seen.push({ url: String(u), method: init?.method, headers: init?.headers as Record<string, string> });
      return new Response(JSON.stringify({ data: { id: 'c1', status: 'ACTIVE', consentExpiresAt: '2027-06-01T10:00:00.000Z' } }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await createFena(cfg, f).renew!('c1');
    expect(r).toEqual({ consentExpiresAt: '2027-06-01T10:00:00.000Z' });
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe('https://fena.test/open/data-api/consents/c1/renew');
    expect(seen[0].method).toBe('POST');
    expect(seen[0].headers?.['integration-id']).toBe('tid');
  });
  it('rejects when Fena refuses or leaves the consent ended', async () => {
    const refuse = (async () => new Response(JSON.stringify({ error: 'bad' }), { status: 400 })) as unknown as typeof fetch;
    await expect(createFena(cfg, refuse).renew!('c1')).rejects.toThrow();
    const ended = (async () => new Response(JSON.stringify({ data: { id: 'c1', status: 'EXPIRED' } }), { status: 200 })) as unknown as typeof fetch;
    await expect(createFena(cfg, ended).renew!('c1')).rejects.toThrow();
  });
});

describe('when Stash asks', () => {
  const rec = (provider: 'fena' | 'truelayer', end: string): BankSync => ({ provider, institution: 'Monzo', status: 'ok', accounts: [], ownNames: [], consentExpiresAt: end as IsoTime });
  const st = (b: BankSync) => ({ profile: { tz: 'Europe/London' }, txns: [], bank: b } as unknown as UserState);
  it('Fena: RENEW_ASK_DAYS ahead, once, with the reply ask (no link); TrueLayer still at REAPPROVE_WARN_DAYS', () => {
    vi.stubEnv('BANK_REQUIRED', '1');
    expect(renewsInPlace('fena')).toBe(true);
    expect(renewsInPlace('truelayer')).toBe(false);
    const now = localAt('2026-12-01', '13:00');
    const endDay = addDays('2026-12-01', RENEW_ASK_DAYS);
    const fena = st(rec('fena', localAt(endDay, '12:00').toISOString()));
    expect(bankRequiredTick(fena, now)).toBe(true);
    expect(bankRequiredRelinkText(fena, now, 'https://x/link/t', process.env)).toBe(lc.renewAsk('Monzo', endDay));
    expect(lc.renewAsk('Monzo', endDay)).not.toContain('http');
    expect(bankRequiredTick(fena, localAt('2026-12-02', '13:00'))).toBe(false); // asked once
    const tl = st(rec('truelayer', localAt(endDay, '12:00').toISOString()));
    expect(bankRequiredTick(tl, now)).toBe(false);
    expect(bankRequiredTick(tl, localAt(addDays(endDay, -REAPPROVE_WARN_DAYS), '13:00'))).toBe(true);
  });
});

describe('the reply', () => {
  const ask = (text: string): OutboundMessage => ({ id: 'o', userId: 'u', kind: 'link', text, at: new Date().toISOString() as IsoTime });
  it('a bare yes only right after the ask; "keep it" / "renew" any time; doubts are not a yes', () => {
    const last = ask(lc.renewAsk('Monzo', '2026-12-15' as never));
    for (const t of ['yes', 'Yes please', 'yep', 'ok']) expect(saysRenew(t, last), t).toBe(true);
    expect(saysRenew('yes', ask('Something else'))).toBe(false);
    for (const t of ['keep it', 'Keep Monzo linked', 'keep my monzo', 'renew', 'renew it please', 'keep it going']) expect(saysRenew(t, undefined, ['Monzo']), t).toBe(true);
    for (const t of ['keep going', 'keep the change', 'keep barclays']) expect(saysRenew(t, undefined, ['Monzo']), t).toBe(false);
    for (const t of ['yes but not now', 'maybe', 'no', 'keep £20 aside for rent this month please now']) expect(saysRenew(t, last), t).toBe(false);
  });

  async function fenaWorld(renew: () => Promise<{ consentExpiresAt?: string }>) {
    const w = await world({ env: { BANK_REQUIRED: '1', MULTI_BANK_ENABLED: '1', ...FENA } });
    const s = w.s();
    const now = w.deps.clock.now();
    const end = localAt(addDays(TODAY, 10), '12:00').toISOString() as IsoTime;
    Object.assign(s.bank!, { provider: 'fena', institution: 'Monzo', credential: w.deps.bank!.vault.seal('consent-1', w.userId), consentExpiresAt: end, status: 'ok' });
    expect(bankRequiredTick(s, now)).toBe(true);
    s.outbox.push({ id: 'ask1', userId: w.userId, kind: 'link', text: lc.renewAsk('Monzo', addDays(TODAY, 10)), at: now.toISOString() as IsoTime });
    w.deps.store.put(s);
    const spy = vi.fn(async (_c: string) => renew());
    w.deps.bank!.providers.fena.renew = spy;
    return { w, spy };
  }

  it('yes renews at Fena with the consent id and keeps the new end; the ask is closed', async () => {
    const { w, spy } = await fenaWorld(async () => ({ consentExpiresAt: '2027-03-20T12:00:00.000Z' }));
    const reply = await w.say('yes');
    expect(spy).toHaveBeenCalledWith('consent-1');
    expect(reply).toBe(lc.renewDone('Monzo', toLocalIsoDay(new Date('2027-03-20T12:00:00.000Z'), 'Europe/London')));
    const b = w.s().bank!;
    expect(b.consentExpiresAt).toBe('2027-03-20T12:00:00.000Z');
    expect(b.reapproveAskedAt).toBeUndefined();
    expect(b.relinkOwed).toBe(false);
    // Nothing open any more: a later yes is read as usual, never renews again.
    await w.say('yes');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('Fena refuses: the re-link link instead, and the ask stays open', async () => {
    const { w, spy } = await fenaWorld(async () => { throw new Error('400'); });
    const reply = await w.say('keep it');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(reply).toContain("I couldn't renew Monzo from here");
    expect(reply).toContain('/link/');
    expect(w.s().bank!.reapproveAskedAt).toBeDefined();
  });
});
