// The pages behind Stash's links: bank link, return from the bank, payment.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { createProviders } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createVault } from '../src/bank/vault';
import type { Deps } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';

const BASE = 'https://stash.test';

async function boot(env: Record<string, string | undefined> = {}, f?: typeof fetch, stripeFetch?: typeof fetch) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  // The demo bank is built only when SIMULATOR=1 (task 3.2), so the providers see the same env as the routes.
  const providers = createProviders({ ...ADMIN_ENV, ...env }, f ?? (globalThis.fetch as typeof fetch), () => clock.now());
  // (Production readiness R6-2, Builder F: a server always has a vault; with none, a real bank's credential is not kept and the link is
  // refused. A test vault keeps it, as the simulator does.)
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE, bank: { providers, vault: createVault({ VITEST: '1' }) } };
  const pending: Promise<void>[] = [];
  const app: FastifyInstance = asAdmin(fastify());
  await app.register(formbody);
  registerLinkRoutes(app, {
    deps, providers, env: { ...ADMIN_ENV, ...env }, baseUrl: BASE,
    onBackground: (p) => { pending.push(p); }, stripeFetch,
  });
  return { store, deps, app, pending };
}

describe('link pages', () => {
  it('a UK user with TrueLayer not set up gets a plain "not switched on yet" page', async () => {
    const { store, deps, app } = await boot();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const token = store.require(userId).onboarding!.linkToken;
    const r = await app.inject({ method: 'GET', url: `/link/${token}` });
    expect(r.statusCode).toBe(503);
    expect(r.body).toContain('Not switched on yet');
  });

  it('the demo bank: pick a persona, come back, and Stash texts the approval and digest', async () => {
    const { store, deps, app, pending } = await boot();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const token = store.require(userId).onboarding!.linkToken;
    const pick = await app.inject({ method: 'GET', url: `/link/${token}?demo=1` });
    expect(pick.statusCode).toBe(200);
    expect(pick.body).toContain(`/link/${token}/back?persona=sam`);

    const back = await app.inject({ method: 'GET', url: `/link/${token}/back?persona=sam` });
    expect(back.body).toContain('Bank linked');
    await Promise.all(pending);
    const state = store.require(userId);
    expect(state.outbox.map((m) => m.kind)).toEqual(['intro', 'link', 'bank_linked', 'digest']);
    expect(state.profile.personaId).toBe('sam');

    // The used link can't be replayed.
    const again = await app.inject({ method: 'GET', url: `/link/${token}/back?persona=sam` });
    expect(again.statusCode).toBe(404);
  });

  it('a Nigerian user is sent to Mono, and Mono sending them back as linked works', async () => {
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    let initBody: unknown = null;
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/v2/accounts/initiate')) { initBody = JSON.parse(String(init?.body)); return json({ data: { mono_url: 'https://link.mono.co/XYZ', customer: 'c1' } }); }
      if (url.endsWith('/v2/accounts')) return json({ data: [{ id: '6af1000000000000000000aa', customer: { id: 'c1' } }] });
      if (url.endsWith('/v2/accounts/6af1000000000000000000aa')) return json({ data: { meta: { data_status: 'AVAILABLE' }, account: { name: 'ADA', currency: 'NGN', balance: 100, institution: { name: 'Kuda Bank' } } } });
      if (url.includes('/transactions')) return json({ data: [] });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    const { store, deps, app, pending } = await boot({ MONO_SECRET_KEY: 'test_sk_x' }, f);
    const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+2348012345678', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const token = store.require(userId).onboarding!.linkToken;
    const go = await app.inject({ method: 'GET', url: `/link/${token}` });
    expect(go.statusCode).toBe(302);
    expect(go.headers.location).toBe('https://link.mono.co/XYZ');
    expect(store.require(userId).onboarding!.linkMeta).toEqual({ customer: 'c1' });
    expect(initBody).toMatchObject({ customer: { name: 'Ada', email: 'test.user@example.com' } });

    const back = await app.inject({ method: 'GET', url: `/link/${token}/back?status=linked&reason=account_linked` });
    expect(back.body).toContain('Bank linked');
    await Promise.all(pending);
    const msgs = store.require(userId).outbox;
    expect(msgs.at(-2)!.text).toContain('Kuda Bank approved the link');
  });

  it('a cancelled link shows why and texts a fresh link', async () => {
    const { store, deps, app } = await boot({ MONO_SECRET_KEY: 'test_sk_x' }, (async () => new Response(JSON.stringify({ data: { mono_url: 'https://link.mono.co/1' } }))) as typeof fetch);
    const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+2348012345678', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const token = store.require(userId).onboarding!.linkToken;
    await app.inject({ method: 'GET', url: `/link/${token}` });
    const back = await app.inject({ method: 'GET', url: `/link/${token}/back?status=failed&reason=user_cancelled` });
    expect(back.body).toContain('user cancelled');
    const last = store.require(userId).outbox.at(-1)!;
    expect(last.text).toContain("That didn't link");
    expect(store.require(userId).onboarding!.linkToken).not.toBe(token);
  });

  it('TrueLayer comes back on its registered redirect, with the token as state', async () => {
    const { store, deps, app } = await boot({ TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's', TRUELAYER_REDIRECT_URI: 'http://localhost:3000/callback' });
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const token = store.require(userId).onboarding!.linkToken;
    const go = await app.inject({ method: 'GET', url: `/link/${token}` });
    expect(go.statusCode).toBe(302);
    expect(String(go.headers.location)).toContain(`state=${token}`);
    const back = await app.inject({ method: 'GET', url: `/callback?error=access_denied&state=${token}` });
    expect(back.body).toContain('You cancelled at your bank.');
  });
});

describe('payment page', () => {
  it('without Stripe: a test button marks them paid and Stash says thanks', async () => {
    const { store, deps, app } = await boot();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const token = store.require(userId).profile.payToken!;
    const page = await app.inject({ method: 'GET', url: `/pay/${token}` });
    expect(page.body).toContain('£4.99 a month');
    const paid = await app.inject({ method: 'POST', url: `/pay/${token}/test` });
    expect(paid.statusCode).toBe(200);
    expect(store.require(userId).profile.paidAt).toBeDefined();
    expect(store.require(userId).outbox.at(-1)!.text).toContain("you're all set");
  });

  it('with Stripe: redirects to a £4.99 monthly subscription checkout', async () => {
    let form = '';
    const f = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      form = String(init?.body ?? '');
      return new Response(JSON.stringify({ id: 'cs_test_abcdefghijkl', url: 'https://checkout.stripe.com/x' }), { status: 200 });
    }) as typeof fetch;
    const { store, deps, app } = await boot({ STRIPE_SECRET_KEY: 'sk_test_x' }, undefined, f);
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'Test.User@Example.com ' });
    const token = store.require(userId).profile.payToken!;
    const r = await app.inject({ method: 'GET', url: `/pay/${token}` });
    expect(r.statusCode).toBe(303);
    expect(r.headers.location).toBe('https://checkout.stripe.com/x');
    const p = new URLSearchParams(form);
    expect(p.get('mode')).toBe('subscription');
    expect(p.get('line_items[0][price_data][unit_amount]')).toBe('499');
    expect(p.get('line_items[0][price_data][recurring][interval]')).toBe('month');
    expect(p.get('metadata[stash_pay_token]')).toBe(token);
    // Security review 4 Dec 2026: the sign-up email is never verified, so it is not given to Stripe (Stripe asks for its own).
    expect(p.has('customer_email')).toBe(false);
  });

  it('an unknown token finds nothing', async () => {
    const { app } = await boot();
    const r = await app.inject({ method: 'GET', url: '/pay/nope' });
    expect(r.statusCode).toBe(404);
  });
});
