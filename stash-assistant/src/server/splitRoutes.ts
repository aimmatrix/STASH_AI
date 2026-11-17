// The request page behind a split (task 11.3), only with SPLIT_ENABLED=1:
//   GET  /s/:token             -> what it is for, who asked (first name), each person and what they owe
//   GET  /s/:token/:ref        -> how that one person pays (bank details with copy buttons and their reference, or their pay link)
//   POST /s/:token/:key/paid   -> "I've paid": that person becomes 'claimed' (once; a second tap changes nothing), then back to the GET
// Hardening R6 (SRV-7): `:ref` is either the person's STASH-XXXX reference (the shared list links with it: readable by the group, no
// "I've paid") or their OWN 128-bit key (sent to them alone: the only page with "I've paid", and the only path a tap is accepted on).
// A tap on a STASH-XXXX path, or on a split made before keys, gets the generic dead-link page.
// Registered from registerLinkRoutes (server/linkRoutes.ts), so it sits wherever the other link pages are.
//
// Run 7 rule C: Stash never moves or holds money. The page only shows how to pay the person who asked.
//
// FAIL-SAFE, in order:
// - SPLIT_ENABLED not exactly '1': no route at all (the usual 404 for an unknown path) and the page's own script and styles under
//   /assets/ are 404 too, so nothing about the page is served.
// - A wrong, malformed, expired, cancelled or finished token, or an unknown ref, gets ONE page with ONE status (404): the same bytes
//   whatever the reason, so the page says nothing about anyone. The lookup scans every split the same way for each of them.
// - Run 8 (owner question 139): after STOP every page of that person is that same page. brain/stop.ts endSplitPages ends each token
//   for good (START does not bring them back); a person who is stopped right now gets the same page here as well.
// - "I've paid" needs the token in the form body as well as the path, and a request from another site (Origin or Sec-Fetch-Site) is
//   refused, so no other page can make someone's browser tap it.
// - Per-IP rate limit on every /s/ request. Never logs a token, a name, an amount or a payee detail.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Deps, SplitBill, SplitPerson, UserState } from '../types';
import { featureOn } from '../features';
import { errorName } from '../log';
import { cleanToken } from '../brain/identity';
import { createRateLimiter } from './rateLimit';
import { splitPageHeaders } from './pageHeaders';
import { sendDeadLink } from './deadLink';
import { securityCounters } from './securityCounters';
import { findSplitByToken, markClaimed, personByKey, personByRef } from '../split/token';
import { buildSplitView, renderSplitBusy, renderSplitList, renderSplitPerson, renderSplitRefused } from '../split/page';

const MINUTE = 60 * 1000;
/** Request-page hits (views and taps together) from one address. A person opening the page and tapping "I've paid" uses about four. */
export const SPLIT_PAGE_PER_IP = { limit: 30, windowMs: MINUTE };
/** The page's own assets in web/: served only with SPLIT_ENABLED=1. */
export const SPLIT_ASSETS = ['split.js', 'split.css'];

/**
 * Every /s/ response carries these, the generic page included. Security run S5.3: the set comes from the shared helper
 * (server/pageHeaders.ts splitPageHeaders), unchanged from the split page's own: our own script and styles only, nothing may frame it,
 * and Referrer-Policy no-referrer (hardening round 3: the token never leaves in a Referer; the "I've paid" POST then says Origin: null, and
 * the check below takes that only with Sec-Fetch-Site: same-origin). Strict-Transport-Security is added per server when its public address is https (sendHeaders below).
 */
export const SPLIT_HEADERS: Record<string, string> = {
  'Content-Type': 'text/html; charset=utf-8',
  ...splitPageHeaders(),
};

export interface SplitRoutesOptions {
  deps: Deps;
  env: Record<string, string | undefined>;
  /** The public base URL ('https://stash.example'); a POST from any other origin is refused. */
  baseUrl: string;
  /** Wall-clock ms for the rate limit (tests pass a fake). Default Date.now. Token ages use deps.clock. */
  now?: () => number;
  log?: (line: string) => void;
  /** Called once when a person first becomes 'claimed' (task 11.4 can queue "Jay says they've paid"). Never for a repeat tap. */
  onClaimed?: (state: UserState, split: SplitBill, person: SplitPerson) => void;
}

function send(reply: FastifyReply, status: number, html: string, headers: Record<string, string> = SPLIT_HEADERS): FastifyReply {
  return reply.code(status).headers(headers).send(html);
}

/** The /assets/ request is for one of the page's own files (decoded and normalised by the static router). */
function isSplitAsset(req: FastifyRequest): boolean {
  if (req.routeOptions?.url !== '/assets/*') return false;
  const p = String((req.params as Record<string, unknown> | undefined)?.['*'] ?? '').replace(/^\/+/, '').toLowerCase();
  return SPLIT_ASSETS.includes(p);
}

function originOf(url: string): string | null {
  try { return new URL(url).origin; } catch { return null; }
}

export function registerSplitRoutes(app: FastifyInstance, o: SplitRoutesOptions): void {
  if (!featureOn(o.env, 'SPLIT_ENABLED')) {
    // The page's files sit in web/ beside the public ones; with the feature off they answer like any file that is not there.
    app.addHook('onRequest', async (req, reply) => {
      if (isSplitAsset(req)) return reply.callNotFound();
    });
    return;
  }
  const { deps } = o;
  const log = o.log ?? (() => {});
  const byIp = createRateLimiter({ ...SPLIT_PAGE_PER_IP, now: o.now ?? Date.now, byAddress: true });
  const ownOrigin = originOf(o.baseUrl);
  // The forwarding site's origin (SPLIT_LINK_BASE_URL): a form on the page people opened there posts from it.
  const linkOrigin = o.env?.SPLIT_LINK_BASE_URL?.trim() ? originOf(o.env.SPLIT_LINK_BASE_URL.trim()) : null;
  // S5.3: the split set, plus HSTS when this server's public address is https.
  const headers: Record<string, string> = { 'Content-Type': 'text/html; charset=utf-8', ...splitPageHeaders(o.baseUrl) };
  const gone = (reply: FastifyReply, ip: string) => {
    securityCounters().deadToken(ip); // S5.4: counted in memory per address, never logged with the address or the token
    return sendDeadLink(reply, o.baseUrl); // hardening D2: the one dead-link page every token route shares
  };

  /** The live split and the one person (when a ref is given), or nothing. */
  const lookup = (rawToken: unknown, rawRef?: unknown) => {
    const found = findSplitByToken(deps.store, cleanToken(rawToken), deps.clock.now());
    if (!found || found.state.profile.stopped) return undefined;
    if (rawRef === undefined) return { ...found, person: undefined, byKey: false };
    const ref = cleanToken(rawRef);
    const own = personByKey(found.split, ref); // SRV-7: the person's own key first; a STASH-XXXX ref never matches a key
    const person = own ?? personByRef(found.split, ref);
    if (!person || person.status === 'cancelled') return undefined;
    return { ...found, person, byKey: !!own };
  };

  // Every /s/ route: the limit first, so a flood is turned away before any lookup.
  const limited = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!byIp.take(req.ip).ok) return send(reply, 429, renderSplitBusy(), headers);
  };

  app.get<{ Params: { token: string } }>('/s/:token', { onRequest: limited }, async (req, reply) => {
    const hit = lookup(req.params.token);
    if (!hit) return gone(reply, req.ip);
    return send(reply, 200, renderSplitList(buildSplitView(hit.state, hit.split, deps.clock.now())), headers);
  });

  app.get<{ Params: { token: string; ref: string } }>('/s/:token/:ref', { onRequest: limited }, async (req, reply) => {
    const hit = lookup(req.params.token, req.params.ref);
    if (!hit?.person) return gone(reply, req.ip);
    const view = buildSplitView(hit.state, hit.split, deps.clock.now()); // S4.3: the details in force now (split/payback.ts)
    const shown = view.people.find((p) => p.ref === hit.person.ref);
    if (!shown) return gone(reply, req.ip);
    return send(reply, 200, renderSplitPerson(view, hit.byKey && hit.person.key ? { ...shown, claimKey: hit.person.key } : shown), headers);
  });

  app.post<{ Params: { token: string; ref: string }; Body: unknown }>('/s/:token/:ref/paid', { onRequest: limited }, async (req, reply) => {
    // Same-origin only: a browser says where a form came from. No header at all is allowed (the token in the body is the real check).
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    // Hardening round 3: the page is no-referrer now, so the real "I've paid" form says Origin: null. 'null' is taken only when the browser
    // also says the form was on this site (Sec-Fetch-Site: same-origin); a sandboxed or other-site form with 'null' is still refused.
    const nullOrigin = origin === 'null';
    const crossOrigin = typeof origin === 'string' && origin !== '' && !nullOrigin && origin !== ownOrigin && origin !== linkOrigin;
    const crossSite = typeof site === 'string' && site !== 'same-origin' && site !== 'none';
    if (crossOrigin || crossSite || (nullOrigin && site !== 'same-origin')) {
      return send(reply, 403, renderSplitRefused(), headers);
    }
    const hit = lookup(req.params.token, req.params.ref);
    // SRV-7: only the person's own key may mark them paid. Their STASH-XXXX ref (printed on the shared list) gets the generic page.
    if (!hit?.person || !hit.byKey || !hit.person.key) return gone(reply, req.ip);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (cleanToken(body.t) !== hit.split.token) return send(reply, 403, renderSplitRefused(), headers);
    const done = markClaimed(hit.state, hit.split.id, hit.person.ref, deps.clock.now());
    if (done.outcome === 'claimed') {
      deps.store.put(hit.state);
      if (o.onClaimed && done.split && done.person) {
        try { o.onClaimed(hit.state, done.split, done.person); } catch (err) { log(`split claim hook failed (${errorName(err)})`); }
      }
    }
    // Back to the person's page (POST, then GET), so a refresh never sends the tap again.
    return reply.code(303).headers(headers).header('Location', `/s/${encodeURIComponent(hit.split.token)}/${encodeURIComponent(hit.person.key)}`).send('');
  });
}
