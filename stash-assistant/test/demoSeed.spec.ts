// The demo account reset (src/fixtures/demoSeed.ts, scripts/seed-demo-persona.ts). The person here is shaped like the demo's owner: a TrueLayer bank
// with a stored credential, goals, a payee, notes, an open flow, iMessage, a subscription and a reply style.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addBankUser, bankWorld } from './support/fakeBank';
import { alreadySeeded, planDemoSeed, seedDemoPersona, type DemoSeedInput } from '../src/fixtures/demoSeed';
import { demoBanksOnly } from '../src/fixtures/demoBanks';
import { hasHeld } from '../src/transport';
import { balancesOf } from '../src/bank/balances';
import { banksOf } from '../src/bank/banks';
import type { UserState } from '../src/types';

const PHONE = '+447700900123';
const SANDBOX = { PLAID_ENV: 'sandbox', TRUELAYER_ENV: 'sandbox' };
const input = (o: Partial<DemoSeedInput> = {}): DemoSeedInput => ({ phone: PHONE, persona: 'sam', confirm: '1', env: SANDBOX, ...o });
const snapshot = (w: { store: { list(): UserState[] } }) => JSON.stringify(w.store.list());

afterEach(() => { vi.unstubAllEnvs(); });

/** The owner-shaped account, plus a second person who must never be touched. */
async function ownerWorld() {
  vi.stubEnv('MULTI_BANK_ENABLED', '1');
  vi.stubEnv('BALANCE_ENABLED', '1');
  const w = await bankWorld({ clock: 'real', start: '2026-11-18T09:00:00Z' });
  const other = await addBankUser(w, '+447700900999');
  const st = w.store.require(w.userId);
  st.flags.channel = 'imessage';
  st.flags.sendToIMessage = true;
  st.flags.lastIMessageAt = '2026-11-18T08:59:00Z';
  st.profile.trialEndsAt = '2026-11-25T12:00:00.000Z';
  st.profile.subscription = { subscriptionId: 'sub_test_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: '2026-12-18T09:00:00.000Z' };
  st.profile.currency = 'USD';
  st.replyStyle = { emoji: false } as never;
  st.goals.push({ id: 'g1', name: 'Italy holiday', target: 120000, saved: 20000, weeklyContribution: 3000, status: 'active', createdAt: '2026-11-01T00:00:00Z', targetDate: '2027-06-01' });
  st.payee = { kind: 'link', url: 'https://monzo.me/someone', confirmedAt: '2026-11-17T00:00:00Z' } as never;
  st.memories = [{ id: 'm1', text: 'gym on tuesdays', at: '2026-11-17T00:00:00Z' } as never];
  st.flow = { type: 'goal', awaiting: 'name', draft: {}, at: '2026-11-18T08:00:00Z' };
  st.moreBanks = [{ provider: 'plaid', id: 'bplaid', institution: 'Royal Bank of Plaid', status: 'ok', ownNames: [], credential: 'sealed-x', accounts: [{ id: 'p1', type: 'TRANSACTION', name: 'Plaid Checking', balance: 11000, currency: 'USD' }] }];
  w.store.put(st);
  return { ...w, other };
}

describe('the demo seed: refusals (nothing written)', () => {
  it.each([
    ['PLAID_ENV production', { PLAID_ENV: 'production' }, 'live_bank'],
    ['TRUELAYER_ENV live', { TRUELAYER_ENV: 'live' }, 'live_bank'],
    ['PLAID_ENV development (not sandbox)', { PLAID_ENV: 'development' }, 'live_bank'],
    ['MONO live key', { MONO_SECRET_KEY: 'live_sk_x' }, 'live_bank'],
  ])('%s', async (_n, env, reason) => {
    const w = await ownerWorld();
    const before = snapshot(w);
    const r = await seedDemoPersona(w.deps, input({ env: { ...SANDBOX, ...env } }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe(reason);
    expect(!r.ok && r.message).toMatch(/Nothing was written/);
    expect(snapshot(w)).toBe(before);
  });

  it('unset bank settings are sandbox (allowed); a live Stripe key alone is not a bank', async () => {
    const w = await ownerWorld();
    const r = planDemoSeed(w.store.list(), input({ env: { STRIPE_SECRET_KEY: 'sk_live_x' }, confirm: undefined }));
    expect(r.ok && r.done).toBe('dry_run');
  });

  it.each([
    ['no number', { phone: undefined }, 'bad_phone'],
    ['not E.164', { phone: '12345' }, 'bad_phone'],
    ['unknown persona', { persona: 'bob' }, 'bad_persona'],
    ['no user with that number', { phone: '+447700900555' }, 'no_user'],
  ])('%s', async (_n, o, reason) => {
    const w = await ownerWorld();
    const before = snapshot(w);
    const r = await seedDemoPersona(w.deps, input(o));
    expect(!r.ok && r.reason).toBe(reason);
    expect(snapshot(w)).toBe(before);
  });

  it('two users with that number: refused, nothing written', async () => {
    const w = await ownerWorld();
    const twin = w.store.require(w.other);
    twin.profile.phone = PHONE;
    w.store.put(twin);
    const before = snapshot(w);
    const r = await seedDemoPersona(w.deps, input());
    expect(!r.ok && r.reason).toBe('many_users');
    expect(snapshot(w)).toBe(before);
  });

  it.each([undefined, '', '0', 'yes', 'true', '1 ', ' 1'])('DEMO_SEED_CONFIRM=%j is a dry run: nothing written', async (confirm) => {
    const w = await ownerWorld();
    const before = snapshot(w);
    const r = await seedDemoPersona(w.deps, input({ confirm }));
    expect(r.ok && r.done).toBe('dry_run');
    expect(r.ok && r.lines[0]).toMatch(/^DRY RUN: nothing was written/);
    expect(snapshot(w)).toBe(before);
  });
});

describe('the demo seed: the reset', () => {
  it('keeps identity and standing, drops the money data, seeds the persona and two demo banks; nobody else touched', async () => {
    const w = await ownerWorld();
    const old = structuredClone(w.store.require(w.userId));
    const otherBefore = JSON.stringify(w.store.require(w.other));
    const r = await seedDemoPersona(w.deps, input());
    expect(r.ok && r.done).toBe('seeded');
    const st = w.store.require(w.userId);
    // identity and standing
    expect(st.profile.userId).toBe(old.profile.userId);
    expect(st.profile.name).toBe(old.profile.name);
    expect(st.profile.phone).toBe(old.profile.phone);
    expect(st.profile.email).toBe(old.profile.email);
    expect(st.profile.consentAt).toBe(old.profile.consentAt);
    expect(st.profile.trialEndsAt).toBe(old.profile.trialEndsAt);
    expect(st.profile.paidAt).toBe(old.profile.paidAt);
    expect(st.profile.subscription).toEqual(old.profile.subscription);
    expect(st.flags.channel).toBe('imessage');
    expect(st.flags.sendToIMessage).toBe(true);
    expect(st.flags.lastIMessageAt).toBe(old.flags.lastIMessageAt);
    expect(st.replyStyle).toEqual(old.replyStyle);
    expect(st.profile.personaId).toBe('sam');
    expect(st.profile.currency).toBe('GBP');
    // dropped
    expect(st.goals).toEqual([]);
    expect(st.payee).toBeUndefined();
    expect(st.memories).toBeUndefined();
    expect(st.flow).toBeUndefined();
    expect(st.onboarding).toBeUndefined();
    expect(st.inbox).toEqual([]);
    expect(st.txns.some((t) => old.txns.some((o) => o.id === t.id))).toBe(false);
    // the persona and the demo banks, no credential anywhere
    expect(st.txns.length).toBeGreaterThan(300);
    expect(banksOf(st).map((b) => `${b.provider}:${b.institution}`)).toEqual(['demo:Oakbridge Bank', 'demo:Fernway Card']);
    expect(banksOf(st).every((b) => !b.credential)).toBe(true);
    expect(demoBanksOnly(st)).toBe(true);
    const bal = balancesOf(st);
    expect(bal.rows.map((x) => x.account)).toEqual(['Current Account', 'Easy Saver', 'Fernway Credit Card']);
    expect(bal.rows.every((x) => x.currency === 'GBP')).toBe(true);
    expect(bal.rows[2].balance).toBeLessThan(0);
    // the welcome and first question wait for the next text; nothing was sent
    expect(st.outbox.map((m) => m.kind)).toEqual(['welcome', 'question']);
    expect(st.outbox.every((m) => m.delivery?.status === 'held' && m.delivery.channel === 'imessage')).toBe(true);
    expect(hasHeld(st)).toBe(true);
    expect(st.outbox[0].text).toMatch(/^Hey Sam 👋 I'm Stash:|^Hey Sam I'm Stash:/);
    // the other person, byte for byte
    expect(JSON.stringify(w.store.require(w.other))).toBe(otherBefore);
    // what it printed: counts and a masked id only
    const text = r.ok ? r.lines.join('\n') : '';
    for (const secret of [PHONE, '7700900123', old.profile.name, old.profile.email ?? '@', 'sealed-x', w.userId]) expect(text).not.toContain(secret);
    expect(text).toMatch(/Dropped: 2 bank link\(s\) \(2 with a stored credential\)/);
  });

  it('idempotent: a second run writes nothing and says so (a forgotten RUN_BEFORE_START never resets the demo again)', async () => {
    const w = await ownerWorld();
    await seedDemoPersona(w.deps, input());
    const once = snapshot(w);
    w.setNow('2026-11-18T10:00:00Z');
    const r = await seedDemoPersona(w.deps, input());
    expect(r.ok && r.done).toBe('already');
    expect(r.ok && r.lines[0]).toMatch(/^Already seeded: u_•••.{4} is persona sam with the demo banks only\. Nothing was written/);
    expect(snapshot(w)).toBe(once);
    expect(alreadySeeded(w.store.require(w.userId), 'sam')).toBe(true);
    // the dry run reads the same
    expect(planDemoSeed(w.store.list(), input({ confirm: undefined })).ok && (planDemoSeed(w.store.list(), input({ confirm: undefined })) as { done: string }).done).toBe('already');
  });

  it('a sign-up check that fails puts the person back exactly as they were', async () => {
    const w = await ownerWorld();
    const st = w.store.require(w.userId);
    st.profile.email = 'not an email';
    w.store.put(st);
    const before = JSON.stringify(w.store.require(w.userId));
    await expect(seedDemoPersona(w.deps, input())).rejects.toThrow();
    expect(JSON.stringify(w.store.require(w.userId))).toBe(before);
  });
});
