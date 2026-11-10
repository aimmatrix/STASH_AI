// The pages behind the links Stash texts:
//   GET /link/:token          -> the country's bank provider (or the demo bank list)
//   GET /link/:token/back     -> the provider sends them back here; Stash takes over in the chat
//   GET <TrueLayer redirect>  -> same as /back (TrueLayer only allows its registered redirect URI)
//   GET /pay/:token           -> Stripe Checkout at the price for their country (billing/price.ts; a test button without Stripe;
//                                a country with no price set gets a "coming soon" page and no checkout)
//   GET /billing/:token       -> a fresh Stripe customer-portal session (update the card, cancel), for the link in a billing text
//   GET /billing/back         -> where the portal sends them back to: "head back to the chat"
// Small server-rendered pages: one message, one action, nothing to fill in.
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Deps, UserState } from '../types';
import type { Providers } from '../bank';
import { demoChoices, providerForCountry } from '../bank';
import { describeFailure, LinkError } from '../bank/types';
import { COUNTRIES, countryFor, timeZoneFor } from '../bank/countries';
import { errorName } from '../log';
import { completeLink, failLink, findByLinkToken, findByPayToken, findByRelinkToken } from '../brain/linking';
import { cleanToken, newToken } from '../brain/identity';
import { completeRelink } from '../bank/sync';
import { markPaid } from '../brain/trial';
import { stillThere } from '../brain/stop';
import { priceForUser, GB_MONTHLY_PENCE, type Price } from '../billing/price';
import { accessOf, simulatedSubscription } from '../billing/subscription';
import { applyCheckoutSession } from '../billing/stripeEvents';
import { createBilling } from '../billing/portal';
import { channelOf } from '../transport';
import { stripeConfig, StripeError, stripeWhy, type Fetch } from './stripe';
import { adminSecretProblem, createAdminAuth, simulatorOn } from './adminAuth';

export interface LinkRoutesOptions {
  deps: Deps;
  providers: Providers;
  env: Record<string, string | undefined>;
  baseUrl: string;
  stripeFetch?: Fetch;
  /** Wall-clock ms for the admin-failure limit (tests pass a fake). Default Date.now. */
  now?: () => number;
  log?: (line: string) => void;
  /** Tests await the background work (categorising + digest) instead of racing it. */
  onBackground?: (p: Promise<void>) => void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

function page(reply: FastifyReply, status: number, title: string, body: string): FastifyReply {
  return reply.code(status).header('Content-Type', 'text/html; charset=utf-8').header('Cache-Control', 'no-store').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#101211;--card:#181b1a;--ink:#eef0ef;--muted:#9aa19e;--line:#2a2f2d;--brand:#3fb594;--brand-ink:#06261d}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:440px;margin:0 auto;padding:48px 16px}.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:24px}
h1{font-size:24px;margin:0 0 8px}p{margin:8px 0;color:var(--muted)}
.btn{display:block;width:100%;text-align:center;margin-top:16px;background:var(--brand);color:var(--brand-ink);padding:14px;border-radius:12px;border:0;font:600 17px/1.2 inherit;text-decoration:none;cursor:pointer}
.choice{display:block;margin-top:10px;padding:14px;border:1px solid var(--line);border-radius:12px;color:var(--ink);text-decoration:none}.choice span{display:block;color:var(--muted);font-size:15px}
</style></head><body><main><div class="card">${body}</div></main></body></html>`);
}

const appName = (state: UserState) => (channelOf(state) === 'imessage' ? 'iMessage' : 'WhatsApp');

export function registerLinkRoutes(app: FastifyInstance, o: LinkRoutesOptions): void {
  const { deps, providers, env } = o;
  const log = o.log ?? (() => {});
  // "Pretend I paid" exists only with SIMULATOR=1 (and ALLOW_TEST_PAY not 0), and then needs the admin secret.
  // With the simulator off the route is not registered at all (404), and the button is not drawn.
  const simulator = simulatorOn(env);
  if (simulator) {
    const problem = adminSecretProblem(env);
    if (problem) throw new Error(problem);
  }
  const admin = simulator && env.ALLOW_TEST_PAY !== '0' ? createAdminAuth(env, { now: o.now ?? Date.now }) : null;
  const background = (p: Promise<void>) => {
    const safe = p.catch((err) => log(`link background failed (${errorName(err)})`));
    o.onBackground?.(safe);
  };
  const backUrl = (token: string) => `${o.baseUrl}/link/${token}/back`;
  const expired = (reply: FastifyReply) => page(reply, 404, 'Link expired', '<h1>This link has expired</h1><p>Go back to the chat and reply LINK for a new one.</p>');

  /** The page behind the one re-link text: the bank's own login again, for a user whose consent ended. */
  async function relinkStart(state: UserState, reply: FastifyReply): Promise<FastifyReply> {
    const bank = state.bank!;
    const provider = providers[bank.provider];
    if (!provider.configured || provider.id === 'demo') {
      return page(reply, 503, 'Not ready yet', `<h1>Not switched on yet</h1><p>Linking banks here isn't set up yet. Stash will text you when it is.</p>`);
    }
    try {
      const started = await provider.start({
        token: bank.relinkToken!, callbackUrl: backUrl(bank.relinkToken!), userId: state.profile.userId, name: state.profile.name,
        ...(state.profile.email ? { email: state.profile.email } : {}), country: state.profile.country ?? 'GB',
      });
      // Deleted (or replaced) while the bank was being asked (task 5.2): nothing is saved and nobody is sent on to the bank. The old record
      // put back would bring the person back with their phone and email. FAIL-SAFE: a link that goes nowhere is worse than one more link.
      if (!stillThere(deps, state)) return expired(reply);
      bank.relinkMeta = started.meta;
      deps.store.put(state);
      return reply.redirect(started.url, 302);
    } catch (err) {
      log(`relink start failed, ${describeFailure(provider.id, err)}`);
      const msg = err instanceof LinkError ? err.message : "The bank link didn't open. Try again in a minute.";
      return page(reply, 502, 'Try again', `<h1>That didn't open</h1><p>${esc(msg)}</p><a class="btn" href="/link/${esc(bank.relinkToken!)}">Try again</a>`);
    }
  }

  /**
   * The user is back from the bank after the re-link: their cash logs stay, nothing is counted twice. The token is CLAIMED first
   * (replaced by a new one before the bank is asked), so a second callback with the same link, even one that arrives while this
   * one is still reading, finds nothing and changes nothing.
   */
  async function relinkBack(state: UserState, query: Record<string, string>, reply: FastifyReply): Promise<FastifyReply> {
    const bank = state.bank!;
    const token = bank.relinkToken!;
    const meta = bank.relinkMeta;
    const provider = providers[bank.provider];
    bank.relinkToken = newToken();
    bank.relinkTokenAt = deps.clock.now().toISOString();
    bank.relinkMeta = undefined;
    deps.store.put(state);
    try {
      const linked = await provider.finish({ token, callbackUrl: backUrl(token), query, meta, tz: timeZoneFor(state.profile) });
      await completeRelink(deps, state, linked);
      return page(reply, 200, 'Linked', `<h1>✅ Bank linked again</h1><p>Head back to ${appName(state)}. Stash is up to date.</p>`);
    } catch (err) {
      const reason = err instanceof LinkError ? err.message : 'Something went wrong on our side.';
      log(`relink finish failed, ${describeFailure(provider.id, err)}`);
      const again = deps.store.get(state.profile.userId)?.bank?.relinkToken;
      return page(reply, 200, "Didn't link", `<h1>That didn't link</h1><p>${esc(reason)}</p>${again ? `<a class="btn" href="/link/${esc(again)}">Try again</a>` : ''}`);
    }
  }

  app.get<{ Params: { token: string }; Querystring: Record<string, string> }>('/link/:token', async (req, reply) => {
    const renew = findByRelinkToken(deps, req.params.token);
    if (renew) return relinkStart(renew, reply);
    const state = findByLinkToken(deps, req.params.token);
    if (!state?.onboarding) return expired(reply);
    const ob = state.onboarding;
    if (ob.step !== 'link' && ob.step !== 'country') {
      return page(reply, 200, 'Already linked', `<h1>You're already linked</h1><p>Head back to ${appName(state)}, Stash is there.</p>`);
    }
    // The demo bank (?demo=1, or no country yet) exists only with SIMULATOR=1. Anywhere else the provider follows the user's country,
    // whatever the query says.
    if (!simulator && !ob.country) {
      return page(reply, 200, 'One more step', "<h1>One more step</h1><p>Tell Stash which country you bank in. Reply in the chat and you'll get a new link.</p>");
    }
    const provider = simulator && (req.query.demo === '1' || !ob.country) ? providers.demo : providerForCountry(providers, ob.country!, env);
    if (provider.id === 'demo') {
      const list = demoChoices().map((p) => `<a class="choice" href="${esc(backUrl(ob.linkToken))}?persona=${esc(p.id)}">${esc(p.name)}<span>${esc(p.blurb)}</span></a>`).join('');
      return page(reply, 200, 'Pick a demo bank', `<h1>Pick a demo bank</h1><p>Test accounts with made-up money.</p>${list}`);
    }
    if (!provider.configured) {
      return page(reply, 503, 'Not ready yet', `<h1>Not switched on yet</h1><p>Linking banks here isn't set up yet. Stash will text you when it is.</p>`);
    }
    try {
      const started = await provider.start({
        token: ob.linkToken, callbackUrl: backUrl(ob.linkToken), userId: state.profile.userId, name: state.profile.name,
        ...(state.profile.email ? { email: state.profile.email } : {}), country: ob.country ?? 'GB',
      });
      if (!stillThere(deps, state)) return expired(reply); // deleted (or replaced) while the bank was being asked: same guard as relinkStart
      ob.provider = provider.id;
      ob.linkMeta = started.meta;
      deps.store.put(state);
      return reply.redirect(started.url, 302);
    } catch (err) {
      log(`link start failed, ${describeFailure(provider.id, err)}`);
      const msg = err instanceof LinkError ? err.message : "The bank link didn't open. Try again in a minute.";
      return page(reply, 502, 'Try again', `<h1>That didn't open</h1><p>${esc(msg)}</p><a class="btn" href="/link/${esc(ob.linkToken)}">Try again</a>`);
    }
  });

  /**
   * The way back from the bank. It writes only to the one user whose link this is: the token must be an exact match for the one
   * texted to them, not expired, and not used. It is CLAIMED (replaced by a new one) before the bank is asked, so a second
   * callback with it, even a simultaneous one, finds nothing. A wrong, missing or old token changes nothing.
   */
  async function back(rawToken: unknown, query: Record<string, string>, reply: FastifyReply): Promise<FastifyReply> {
    const token = cleanToken(rawToken);
    // A provider that echoes `state` must echo THIS link's token: a callback carrying another link's state is not this link's.
    if (typeof query.state === 'string' && query.state !== '' && query.state !== token) return expired(reply);
    const renew = findByRelinkToken(deps, token);
    if (renew) return relinkBack(renew, query, reply);
    const state = findByLinkToken(deps, token);
    if (!state?.onboarding) return expired(reply);
    const ob = state.onboarding;
    if (ob.step !== 'link' && ob.step !== 'country') {
      return page(reply, 200, 'Already linked', `<h1>You're already linked</h1><p>Head back to ${appName(state)}.</p>`);
    }
    // The demo bank (?persona=) exists only with SIMULATOR=1. Outside it the provider is the one this link was started with
    // (which followed their country): a link that was never started cannot be finished.
    const provider = simulator && query.persona ? providers.demo : ob.provider ? providers[ob.provider] : simulator ? providers.demo : null;
    if (!provider || (provider.id === 'demo' && !simulator)) return expired(reply);
    const meta = ob.linkMeta;
    ob.linkToken = newToken();
    ob.linkTokenAt = deps.clock.now().toISOString();
    ob.linkMeta = undefined;
    deps.store.put(state);
    try {
      const linked = await provider.finish({ token, callbackUrl: backUrl(token), query, meta, tz: timeZoneFor(state.profile) });
      background(completeLink(deps, state, linked, provider.id === 'demo' ? { personaId: query.persona } : {}));
      return page(reply, 200, 'Linked', `<h1>✅ Bank linked</h1><p>Head back to ${appName(state)}. Stash is reading your transactions and will text you in a moment.</p>`);
    } catch (err) {
      const reason = err instanceof LinkError ? err.message : "Something went wrong on our side.";
      log(`link finish failed, ${describeFailure(provider.id, err)}`);
      await failLink(deps, state, reason);
      return page(reply, 200, "Didn't link", `<h1>That didn't link</h1><p>${esc(reason)}</p><p>Stash has texted you a fresh link in ${appName(state)}.</p>`);
    }
  }

  app.get<{ Params: { token: string }; Querystring: Record<string, string> }>('/link/:token/back', async (req, reply) => back(req.params.token, req.query, reply));

  // TrueLayer only redirects to its registered URI; `state` carries the token.
  const tlRedirect = env.TRUELAYER_REDIRECT_URI?.trim();
  if (tlRedirect) {
    let path = '';
    try { path = new URL(tlRedirect).pathname; } catch { /* not a URL: skip */ }
    if (path && path !== '/' && !path.startsWith('/link/') && !path.startsWith('/api/') && !path.startsWith('/pay/')) {
      app.get<{ Querystring: Record<string, string> }>(path, async (req, reply) => back(req.query.state ?? '', req.query, reply));
    }
  }

  // ---- payment ---------------------------------------------------------------
  const stripeFetch = o.stripeFetch ?? fetch;

  app.get<{ Params: { token: string }; Querystring: Record<string, string> }>('/pay/:token', async (req, reply) => {
    // A pay link expires (PAY_TOKEN_TTL_MS). The one exception is the way back from Stripe: a customer who opened the page in time
    // may finish paying after it, and Stripe itself (not the token) vouches for that session below.
    const returning = typeof req.query.session_id === 'string' && req.query.session_id !== '';
    const live = findByPayToken(deps, req.params.token);
    const state = live ?? (returning ? findByPayToken(deps, req.params.token, { anyAge: true }) : undefined);
    if (!state) return page(reply, 404, 'Not found', "<h1>We couldn't find that</h1><p>Use the link Stash texted you. If it has expired, text Stash and I'll send you a new one.</p>");
    // Access follows the subscription (billing/subscription.ts): someone whose paid period is over can start again here.
    if (accessOf(state.profile, deps.clock.now()).access) return page(reply, 200, 'All set', `<h1>You're all set</h1><p>Head back to ${appName(state)}.</p>`);
    const cfg = stripeConfig(env);

    if (req.query.session_id && cfg) {
      try {
        const s = await stripeGet(cfg.secretKey, stripeFetch, req.query.session_id);
        if (s.status === 'complete' && s.metadata?.stash_pay_token === req.params.token) {
          // The same checks as the webhook (paid, our price, this person), then the grant. The person is looked up again AFTER Stripe
          // answered, so someone who deleted their data meanwhile is not brought back (and markPaid checks again before it saves).
          const done = await applyCheckoutSession(deps, env, s, 0);
          if (done.outcome === 'applied' && done.state && done.state.profile.userId === state.profile.userId && stillThere(deps, done.state)) {
            return page(reply, 200, 'All set', `<h1>✅ You're all set</h1><p>Head back to ${appName(done.state)}.</p>`);
          }
          log(`stripe pay check: ${done.outcome}`);
        }
      } catch (err) { log(`stripe pay check failed: ${errorName(err)}${stripeWhy(err)}`); }
    }
    if (!live) return page(reply, 404, 'Not found', "<h1>This link has expired</h1><p>Text Stash and I'll send you a new one.</p>");

    // The one price for this person's country. None (Nigeria before PRICE_NG_MONTHLY is set): no price on the page, no checkout.
    const price = priceForUser(state.profile, env);
    if (!price) return page(reply, 503, 'Price coming soon', `<h1>The price is coming soon</h1><p>Stash's price for ${esc(COUNTRIES[countryFor(state.profile)].name)} isn't set yet, so there is nothing to pay. You can keep using Stash for now.</p>`);

    if (!cfg) {
      const testPay = admin !== null;
      return page(reply, 503, 'Payments', `<h1>Keep Stash for ${esc(price.line)}</h1><p>Payments aren't switched on in this test build.</p>${
        testPay ? `<form method="post" action="/pay/${esc(req.params.token)}/test"><button class="btn">Pretend I paid (test only)</button></form>` : ''}`);
    }
    try {
      const session = await stripeSubscription(cfg.secretKey, stripeFetch, {
        token: req.params.token, userId: state.profile.userId, baseUrl: o.baseUrl, email: state.profile.email, price,
      });
      if (!session.url) throw new StripeError('no url');
      return reply.redirect(session.url, 303);
    } catch (err) {
      log(`stripe subscription failed: ${errorName(err)}${stripeWhy(err)}`);
      return page(reply, 502, 'Try again', `<h1>Payments aren't working right now</h1><p>Try again in a minute.</p><a class="btn" href="/pay/${esc(req.params.token)}">Try again</a>`);
    }
  });

  // Not behind Stripe (a real key turns it off) and not on a live server: see the comment where `admin` is made.
  if (admin) {
    app.post<{ Params: { token: string } }>('/pay/:token/test', { onRequest: admin.guard }, async (req, reply) => {
      if (stripeConfig(env)) return page(reply, 404, 'Not found', '<h1>Not available</h1>');
      const state = findByPayToken(deps, req.params.token);
      if (!state) return page(reply, 404, 'Not found', "<h1>We couldn't find that</h1>");
      // Sets the same subscription fields the webhook would (customer, subscription, status, period end), so the rest of Stash cannot tell.
      await markPaid(deps, state, simulatedSubscription(deps.clock.now()));
      return page(reply, 200, 'All set', `<h1>✅ Marked as paid (test)</h1><p>Head back to ${appName(state)}.</p>`);
    });
  }

  // ---- billing: the link in a billing text ------------------------------------------------------------------------------
  const billing = createBilling({ env, baseUrl: o.baseUrl, fetch: stripeFetch });
  app.get('/billing/back', async (_req, reply) => page(reply, 200, 'Done', '<h1>All done</h1><p>Head back to your chat with Stash.</p>'));
  app.get<{ Params: { token: string } }>('/billing/:token', async (req, reply) => {
    const state = findByPayToken(deps, req.params.token);
    if (!state) return page(reply, 404, 'Not found', "<h1>This link has expired</h1><p>Text BILLING to Stash and I'll send you a new one.</p>");
    const customerId = state.profile.subscription?.customerId;
    if (!customerId) return page(reply, 404, 'Nothing to manage', "<h1>There's nothing to manage yet</h1><p>You haven't subscribed to Stash.</p>");
    if (!billing) return page(reply, 503, 'Billing', "<h1>Billing isn't switched on in this test build</h1>");
    try {
      return reply.redirect(await billing.portalUrl(customerId), 303);
    } catch (err) {
      log(`stripe portal failed: ${errorName(err)}${stripeWhy(err)}`);
      return page(reply, 502, 'Try again', `<h1>That didn't open</h1><p>Try again in a minute.</p><a class="btn" href="/billing/${esc(req.params.token)}">Try again</a>`);
    }
  });
}

/** A Checkout session as Stripe returns it (only the first four fields are read here; applyCheckoutSession reads the rest). */
type SubSession = { id: string; url?: string | null; status?: string | null; metadata?: Record<string, string> | null } & Record<string, unknown>;

async function stripeForm<T>(key: string, f: Fetch, method: 'GET' | 'POST', path: string, form?: Record<string, string>): Promise<T> {
  const res = await f(`https://api.stripe.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: string } } & T;
  if (!res.ok) throw new StripeError(body.error?.message ?? `Stripe answered ${res.status}`, res.status, body.error?.code);
  return body;
}

function stripeGet(key: string, f: Fetch, sessionId: string): Promise<SubSession> {
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sessionId)) return Promise.reject(new StripeError('bad session id'));
  return stripeForm<SubSession>(key, f, 'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
}

/** The monthly price (billing/price.ts, GB £4.99 unless given), billed by Stripe (no app store cut). */
export function stripeSubscription(key: string, f: Fetch, i: { token: string; userId: string; baseUrl: string; email?: string; price?: Pick<Price, 'currency' | 'amountMinor'> }): Promise<SubSession> {
  const price = i.price ?? { currency: 'GBP', amountMinor: GB_MONTHLY_PENCE };
  return stripeForm<SubSession>(key, f, 'POST', '/checkout/sessions', {
    // Pre-filled so they don't type it twice; Stripe sends the receipts there.
    ...(i.email ? { customer_email: i.email } : {}),
    mode: 'subscription',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': price.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(price.amountMinor),
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': 'Stash',
    client_reference_id: i.userId,
    'metadata[stash_pay_token]': i.token,
    'subscription_data[metadata][stash_pay_token]': i.token,
    // The subscription's own events (created, updated, deleted) carry no session, so they name the person themselves.
    'subscription_data[metadata][stash_user]': i.userId,
    locale: 'en-GB',
    success_url: `${i.baseUrl}/pay/${i.token}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${i.baseUrl}/pay/${i.token}`,
  });
}
