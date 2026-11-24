// Pay request and pay profile pages (owner request, 19 Nov 2026), only with REQUESTS_ENABLED=1 and SPLIT_ENABLED=1 (features.ts requestsOn):
//   GET  /r/:token         a request: the amount, how to pay, "I've paid"
//   GET  /r/:token/qr      the same request as a QR code
//   POST /r/:token/paid    "I've paid": the request becomes 'claimed' (once), the person is told in the chat, then back to the GET
//   GET  /p/:token         the pay profile: how to pay the person, no amount
//   GET  /p/:token/qr      the pay profile's QR code (it holds the /p/:token link)
// Registered from registerLinkRoutes (server/linkRoutes.ts) beside the split pages, with the same headers, rate limit and dead page.
//
// Run 7 rule C: Stash never moves or holds money. The pages only show how to pay the person who asked.
//
// FAIL-SAFE (as server/splitRoutes.ts):
// - The flag off: no route at all (the usual 404).
// - A wrong, malformed, expired, cancelled, paid or duplicated token, a stopped person, or a person with no confirmed details left (they
//   said "forget my bank details") gets the ONE dead-link page (404). Nothing tells a prober which it was.
// - "I've paid" needs the token in the form body as well as the path, and a request from another site is refused (Origin / Sec-Fetch-Site).
// - Per-IP rate limit on every /r/ and /p/ request. Never logs a token, a name, an amount or a payee detail.
//
// Group links (owner request, 23 Nov 2026; GROUP_REQUEST_ENABLED=1 only, features.ts groupRequestsOn): POST /r/:token/paid on a group
// link takes the payer's first name too (the same Origin / Sec-Fetch-Site / body-token / rate-limit checks first). The name is cleaned
// here (request/token.ts cleanPayerName); a name that is not letters, the same name again (any case) or a full list saves NOTHING and
// sends NO chat line: the page comes back with one plain line by the field. A name added: one line to the person, by the same road as a
// claim (notify below), then back to the GET with ?paid=<its place in the list> for the short "Thanks, Jay" (no cookie; the name shown
// is read from the list, never from the address). With the switch off, a group link's page is the dead-link page.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Deps, PayRequest, UserState } from '../types';
import { groupRequestsOn, requestsOn } from '../features';
import { errorName } from '../log';
import { cleanToken } from '../brain/identity';
import { createRateLimiter } from './rateLimit';
import { splitPageHeaders } from './pageHeaders';
import { sendDeadLink } from './deadLink';
import { securityCounters } from './securityCounters';
import { SPLIT_PAGE_PER_IP } from './splitRoutes';
import { capital, renderSplitBusy, renderSplitRefused } from '../split/page';
import { payWithCard } from '../request/payWith';
import { addPayer, claimRequest, cleanPayerName, findProfileByToken, findRequestByToken, profileLinkFor, requestLinkFor } from '../request/token';
import { buildProfileView, buildRequestView, hasPayWay, renderProfile, renderProfileQr, renderRequest, renderRequestQr } from '../request/page';
import { requestClaimedLine } from '../copy/request';
import { groupPaidLine } from '../copy/groupRequest';
import { isDormant } from '../lock/dormant';
import { hiddenFormText } from '../lock/hiddenForm';
import { privateProactive } from '../lock/privateMode';
import { deliveryNotSent } from '../transport/templates';

export interface RequestRoutesOptions {
  deps: Deps;
  env: Record<string, string | undefined>;
  /** The public base URL ('https://stash.example'); a POST from any other origin is refused. */
  baseUrl: string;
  now?: () => number;
  log?: (line: string) => void;
  /** Called once when a request is first marked paid on its page. Default: the person is told in the chat (requestClaimedLine). */
  onClaimed?: (state: UserState, request: PayRequest) => void | Promise<void>;
  /** Called once per name added to a group link. Default: the person is told in the chat (groupPaidLine), by the same road as onClaimed. */
  onGroupPaid?: (state: UserState, request: PayRequest, name: string) => void | Promise<void>;
}

function originOf(url: string): string | null {
  try { return new URL(url).origin; } catch { return null; }
}

/**
 * Live test (Terra, 23 Nov 2026): 13 players tapping one after another from ONE address got "Too many tries" from the fourth on
 * (SPLIT_PAGE_PER_IP is 30 a minute, about four hits a person). A group link is opened by a whole team at once, often on one Wi-Fi or
 * one mobile network address, so with GROUP_REQUEST_ENABLED=1 the request pages take this many hits a minute from one address. A page
 * token is 128 bits, and a group link's list has its own cap (request/token.ts groupCap), so this is not what keeps a prober out.
 */
export const GROUP_PAGE_PER_IP = { limit: 150, windowMs: 60 * 1000 };

export function registerRequestRoutes(app: FastifyInstance, o: RequestRoutesOptions): void {
  if (!requestsOn(o.env)) return;
  const { deps } = o;
  const log = o.log ?? (() => {});
  const groupsOn = groupRequestsOn(o.env);
  const byIp = createRateLimiter({ ...(groupsOn ? GROUP_PAGE_PER_IP : SPLIT_PAGE_PER_IP), now: o.now ?? Date.now, byAddress: true });
  const ownOrigin = originOf(o.baseUrl);
  const linkBase = o.env?.SPLIT_LINK_BASE_URL?.trim() || '';
  const linkOrigin = linkBase ? originOf(linkBase) : null;
  const headers: Record<string, string> = { 'Content-Type': 'text/html; charset=utf-8', ...splitPageHeaders(o.baseUrl) };
  const send = (reply: FastifyReply, status: number, html: string) => reply.code(status).headers(headers).send(html);
  const gone = (reply: FastifyReply, ip: string) => {
    securityCounters().deadToken(ip);
    return sendDeadLink(reply, o.baseUrl);
  };
  const limited = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!byIp.take(req.ip).ok) return send(reply, 429, renderSplitBusy());
  };
  // Production readiness R2-10: the note is sent unprompted (a payer tapped a page), so it goes the way every other unprompted message
  // does (brain/sendMoneyTurn.ts tell): a quiet number (DORMANT_GUARD=1) gets the hidden form only; a person in private mode
  // (PASSKEY_ENABLED=1) gets the hidden form and the real line (amount, payer, reference) is held, released on their next text. Neither
  // switch on: exactly the line, as before.
  // (Group links, 23 Nov 2026: a payer's line goes by exactly this road too, `tell`, with the same kind: no new template, no new rule.)
  // (`kept`: the thread's copy of a line that names a payer: the same line with no name, SendOptions.threadMask.)
  const tell = async (state: UserState, text: string, kept?: string) => {
    const userId = state.profile.userId;
    const at = deps.clock.now();
    if (isDormant(state, at, {}, o.env)) { await deps.send(userId, 'reply', hiddenFormText('reply')); return; }
    const hidden = privateProactive(state, at, 'reply', { locked: text }, undefined, o.env);
    if (!hidden) { await deps.send(userId, 'reply', text, kept && kept !== text ? { threadMask: { full: text, kept } } : undefined); return; }
    const m = await deps.send(userId, 'reply', hidden.text);
    if (deliveryNotSent(m) || deps.store.get(userId) !== state) return; // kept only when the hidden form really went
    hidden.hold();
    deps.store.put(state);
  };
  const notify = o.onClaimed ?? ((state: UserState, request: PayRequest) => tell(state, requestClaimedLine(request)));
  const notifyGroup = o.onGroupPaid
    ?? ((state: UserState, request: PayRequest, name: string) => {
      const count = (request.payers ?? []).length;
      return tell(state, groupPaidLine(request, name, count), groupPaidLine(request, 'Someone', count));
    });

  /** A live request whose person can still be paid, or nothing. */
  const requestHit = (raw: unknown) => {
    const found = findRequestByToken(deps.store, cleanToken(raw), deps.clock.now());
    if (!found || found.state.profile.stopped) return undefined;
    if (found.request.group && !groupsOn) return undefined; // (a group link made while the switch was on: dead with it off)
    const view = buildRequestView(found.state, found.request, deps.clock.now());
    return hasPayWay(view) ? { ...found, view } : undefined;
  };
  const profileHit = (raw: unknown) => {
    const token = cleanToken(raw);
    const state = findProfileByToken(deps.store, token);
    if (!state || state.profile.stopped) return undefined;
    const view = buildProfileView(state, token, deps.clock.now());
    return hasPayWay(view) ? { state, view } : undefined;
  };

  app.get<{ Params: { token: string }; Querystring: { paid?: unknown; who?: unknown } }>('/r/:token', { onRequest: limited }, async (req, reply) => {
    const hit = requestHit(req.params.token);
    if (!hit) return gone(reply, req.ip);
    // A group link just tapped: ?paid=<place in the list> shows "Thanks, <that name>". Anything else in it shows nothing extra.
    const place = hit.view.group && typeof req.query?.paid === 'string' && /^[1-9]\d{0,2}$/.test(req.query.paid) ? Number(req.query.paid) : 0;
    const done = place ? hit.view.group?.payers[place - 1] : undefined;
    // A roster link: ?who=<place on the list> is that person's page (a name already paid, or no such place: the list).
    const who = hit.view.group?.roster && typeof req.query?.who === 'string' && /^[1-9]\d{0,2}$/.test(req.query.who) ? Number(req.query.who) : 0;
    // "Pay with Stash" (PAY_WITH_STASH_ENABLED=1): a page a person pays from (a request, one name on a roster link, a group link without a
    // roster) ends with the ready message. The roster's list itself has none: the payer picks their name first.
    const picked = who ? hit.view.group?.roster?.[who - 1] : undefined;
    const payable = !hit.view.group || (hit.view.group.roster?.length ? !!picked && !picked.paid : true);
    const payWith = payable && !(hit.view.status === 'claimed' && !hit.view.group)
      ? payWithCard(o.env, {
        asker: capital(hit.view.asker), amountMinor: hit.view.amountMinor, currency: hit.view.currency, label: hit.view.label, payee: hit.view.payee,
        link: `${requestLinkFor(o.baseUrl, hit.request.token)}${picked ? `?who=${who}` : ''}`,
      })
      : null;
    return send(reply, 200, renderRequest(hit.view, o.baseUrl, { ...(done ? { done } : {}), ...(who ? { who } : {}), ...(payWith ? { payWith } : {}) }));
  });

  app.get<{ Params: { token: string } }>('/r/:token/qr', { onRequest: limited }, async (req, reply) => {
    const hit = requestHit(req.params.token);
    if (!hit) return gone(reply, req.ip);
    return send(reply, 200, renderRequestQr(hit.view, requestLinkFor(o.baseUrl, hit.request.token), o.baseUrl));
  });

  app.post<{ Params: { token: string }; Body: unknown }>('/r/:token/paid', { onRequest: limited }, async (req, reply) => {
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    const nullOrigin = origin === 'null';
    const crossOrigin = typeof origin === 'string' && origin !== '' && !nullOrigin && origin !== ownOrigin && origin !== linkOrigin;
    const crossSite = typeof site === 'string' && site !== 'same-origin' && site !== 'none';
    if (crossOrigin || crossSite || (nullOrigin && site !== 'same-origin')) return send(reply, 403, renderSplitRefused());
    const hit = requestHit(req.params.token);
    if (!hit) return gone(reply, req.ip);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (cleanToken(body.t) !== hit.request.token) return send(reply, 403, renderSplitRefused());
    if (hit.request.group) {
      const typed = typeof body.name === 'string' ? body.name : '';
      const name = cleanPayerName(body.name);
      if (!name) return send(reply, 400, renderRequest(hit.view, o.baseUrl, { problem: 'bad_name', typed }));
      const added = addPayer(hit.request, name, deps.clock.now());
      if (added === 'duplicate') return send(reply, 409, renderRequest(hit.view, o.baseUrl, { problem: 'duplicate', typed: name }));
      if (added === 'full') return send(reply, 409, renderRequest(hit.view, o.baseUrl, { problem: 'full' }));
      deps.store.put(hit.state);
      const place = (hit.request.payers ?? []).length; // (read before the note is sent: another name can be added while it goes)
      try { await notifyGroup(hit.state, hit.request, name); } catch (err) { log(`group request note failed (${errorName(err)})`); }
      return reply.code(303).headers(headers).header('Location', `/r/${encodeURIComponent(hit.request.token)}?paid=${place}`).send('');
    }
    if (claimRequest(hit.request, deps.clock.now()) === 'claimed') {
      deps.store.put(hit.state);
      try { await notify(hit.state, hit.request); } catch (err) { log(`request claim note failed (${errorName(err)})`); }
    }
    return reply.code(303).headers(headers).header('Location', `/r/${encodeURIComponent(hit.request.token)}`).send('');
  });

  app.get<{ Params: { token: string } }>('/p/:token', { onRequest: limited }, async (req, reply) => {
    const hit = profileHit(req.params.token);
    if (!hit) return gone(reply, req.ip);
    return send(reply, 200, renderProfile(hit.view, o.baseUrl));
  });

  app.get<{ Params: { token: string } }>('/p/:token/qr', { onRequest: limited }, async (req, reply) => {
    const hit = profileHit(req.params.token);
    if (!hit) return gone(reply, req.ip);
    return send(reply, 200, renderProfileQr(hit.view, profileLinkFor(o.baseUrl, hit.view.token), o.baseUrl));
  });
}
